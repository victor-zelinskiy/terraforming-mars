/*
 * WHAT A PAGE READS OF A TABLE (FREEZE ZERO, stage 5). Between two answers a page asks the server a great deal — its
 * view, what a card would do, what a cell would give, what a trade pays, the journal, the statistics — and every one
 * of those is a READ: it answers, and it changes nothing. The fuzz judged only answers; a preview that threw on some
 * state no spec had stood up, or that moved something while it looked, was the page's finding.
 *
 * `readTable(table, seat, rng)` sends every read the console sends, the way the console spells it (each builder is
 * named), through the server's own handlers, and returns what is wrong with any of them:
 *   · `P-status` — an answer that is neither 200 nor 204 («no preview» — an expired subject, not an error). The preview
 *     handlers CATCH what their builders throw and answer 404, so this is where a throw shows; what was said is kept;
 *   · `P-throw` — the handler itself threw; `P-said` — the server reported an error while it answered;
 *   · `P-write` — the table is not the table it was (as a save holds it: `saved`), or a seat's question is another one.
 * The table is a LOADED COPY of a save (`engineFuzz.ts` keeps some of those it judged): what is read can't reach the
 * game being played, and is read whole, with nobody answering in between.
 */
import {BoardPlacementKind} from '../../src/common/boards/BoardInformationFacts';
import {CardName} from '../../src/common/cards/CardName';
import {CardType} from '../../src/common/cards/CardType';
import {paths} from '../../src/common/app/paths';
import {REDUX_PARTIES, resolutionIdOf} from '../../src/common/parliament/ParliamentTypes';
import {Random} from '../../src/common/utils/Random';
import {isIActionCard} from '../../src/server/cards/ICard';
import {setServerDiagnosticsSink, ServerDiagSignal} from '../../src/server/diagnostics/serverDiagnostics';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {ActionPreview} from '../../src/server/routes/ActionPreview';
import {ApiGameActionStats} from '../../src/server/routes/ApiGameActionStats';
import {ApiGameBoardCellPreview} from '../../src/server/routes/ApiGameBoardCellPreview';
import {ApiGameColonyTradePreview} from '../../src/server/routes/ApiGameColonyTradePreview';
import {ApiGameDeltaPreview} from '../../src/server/routes/ApiGameDeltaPreview';
import {ApiGameEffectStats} from '../../src/server/routes/ApiGameEffectStats';
import {ApiGameEndgameFacts} from '../../src/server/routes/ApiGameEndgameFacts';
import {ApiGameJournalEvents} from '../../src/server/routes/ApiGameJournalEvents';
import {ApiGameLogs} from '../../src/server/routes/ApiGameLogs';
import {ApiPlayer} from '../../src/server/routes/ApiPlayer';
import {ApiWaitingFor} from '../../src/server/routes/ApiWaitingFor';
import {CardPlayPreview} from '../../src/server/routes/CardPlayPreview';
import {CorpFirstActionPreview} from '../../src/server/routes/CorpFirstActionPreview';
import {Handler} from '../../src/server/routes/Handler';
import {FakeGameLoader} from '../routes/FakeGameLoader';
import {MockResponse} from '../routes/HttpMocks';
import {RouteTestScaffolding} from '../routes/RouteTestScaffolding';

export type ReadFinding = {invariant: 'P-status' | 'P-throw' | 'P-said' | 'P-write', route: string, url: string, what: string, detail?: string};

/** Every read of the console's game page — the route it goes to, and the addresses asked of it. */
export const READ_ROUTES: Readonly<Record<string, Handler>> = {
  [paths.API_PLAYER]: ApiPlayer.INSTANCE,
  [paths.API_WAITING_FOR]: ApiWaitingFor.INSTANCE,
  [paths.API_CARD_PLAY_PREVIEW]: CardPlayPreview.INSTANCE,
  [paths.API_ACTION_PREVIEW]: ActionPreview.INSTANCE,
  [paths.API_CORP_FIRST_ACTION_PREVIEW]: CorpFirstActionPreview.INSTANCE,
  [paths.API_GAME_BOARD_CELL_PREVIEW]: ApiGameBoardCellPreview.INSTANCE,
  [paths.API_GAME_COLONY_TRADE_PREVIEW]: ApiGameColonyTradePreview.INSTANCE,
  [paths.API_GAME_DELTA_PREVIEW]: ApiGameDeltaPreview.INSTANCE,
  [paths.API_GAME_EFFECT_STATS]: ApiGameEffectStats.INSTANCE,
  [paths.API_GAME_ACTION_STATS]: ApiGameActionStats.INSTANCE,
  [paths.API_GAME_ENDGAME_FACTS]: ApiGameEndgameFacts.INSTANCE,
  [paths.API_GAME_JOURNAL_EVENTS]: ApiGameJournalEvents.INSTANCE,
  [paths.API_GAME_LOGS]: ApiGameLogs.INSTANCE,
};

/** Up to `count` of `list`, drawn from `rng`. */
function some<T>(rng: Random, list: ReadonlyArray<T>, count: number): Array<T> {
  const rest = [...list];
  const out: Array<T> = [];
  while (rest.length > 0 && out.length < count) {
    out.push(...rest.splice(rng.nextInt(rest.length), 1));
  }
  return out;
}

const KINDS: ReadonlyArray<BoardPlacementKind> = ['land', 'ocean', 'greenery', 'city', 'isolated'];

/** The reads `seat`'s page sends of the table as it stands, each `[route, query]` (the ids of the query are escaped). */
export function readsOf(game: IGame, seat: IPlayer, rng: Random): Array<[string, Record<string, string>]> {
  const id = seat.id;
  const color = seat.color;
  const out: Array<[string, Record<string, string>]> = [
    [paths.API_PLAYER, {id}],
    // (`gameTransport` — the poll: the age and the prompt the page has.)
    [paths.API_WAITING_FOR, {id, gameAge: String(game.gameAge), undoCount: String(game.undoCount)}],
    // (`ConsoleCardActions` · `effectStatsStore` · `hydroNetworkState` — each by the seat looked at.)
    ...game.players.filter((player) => !player.isMarsBot).flatMap((player): Array<[string, Record<string, string>]> => [
      [paths.API_GAME_ACTION_STATS, {id, color: player.color}],
      [paths.API_GAME_EFFECT_STATS, {id, color: player.color}],
    ]),
    [paths.API_GAME_ENDGAME_FACTS, {id}],
    // (`journalDataSource` · `NotificationLayer`.)
    [paths.API_GAME_JOURNAL_EVENTS, {id, generation: String(game.generation), meta: '1'}],
    [paths.API_GAME_JOURNAL_EVENTS, {id, generation: String(game.generation)}],
    [paths.API_GAME_LOGS, {id, generation: String(game.generation)}],
  ];
  // (`consoleHandPlayPrewarm.playPreviewUrl`: the hand, warmed whole; the start's preludes and corporation.)
  // (What can be played NOW is previewed; a card that can't is «no preview» — `previewableCard` — and one of those is
  // asked too.)
  const playable = [...seat.getPlayableCards(), ...seat.preludeCardsInHand, ...(seat.pickedCorporationCard === undefined ? [] : [seat.pickedCorporationCard])];
  for (const card of [...some(rng, playable, 5), ...some(rng, seat.cardsInHand, 1)]) {
    out.push([paths.API_CARD_PLAY_PREVIEW, {id, card: card.name}]);
  }
  // (`actionPreviewStore`: every blue card and corporation with an action, and the Parliament's.)
  const actions = [...seat.tableau].filter((card) => isIActionCard(card));
  for (const card of some(rng, actions, 5)) {
    out.push([paths.API_ACTION_PREVIEW, {id, card: card.name}]);
  }
  if (game.parliament !== undefined) {
    for (const party of some(rng, REDUX_PARTIES, 2)) {
      out.push([paths.API_ACTION_PREVIEW, {id, source: `party:${party}`}]);
    }
    if (game.parliament.enacted !== undefined) {
      out.push([paths.API_ACTION_PREVIEW, {id, source: `law:${resolutionIdOf(game.parliament.enacted)}`}]);
    }
  }
  // (`ConsoleCorpFirstActionConfirm` · `ConsoleStartScene`.)
  for (const card of [...seat.tableau].filter((one) => one.type === CardType.CORPORATION)) {
    out.push([paths.API_CORP_FIRST_ACTION_PREVIEW, {id, corp: card.name}]);
  }
  // (`boardInfoState`: the cell looked at — by the kind of the standing placement, and with none, in browse. A card's
  // own placement names its card.)
  const standing = seat.getWaitingFor();
  const cells = standing instanceof SelectSpace ? standing.spaces : game.board.spaces;
  for (const space of some(rng, cells, 3)) {
    out.push([paths.API_GAME_BOARD_CELL_PREVIEW, {id, space: space.id, color}]);
    const kind = KINDS[rng.nextInt(KINDS.length)];
    const card = seat.cardsInHand.length > 0 && rng.next() < 0.5 ? seat.cardsInHand[rng.nextInt(seat.cardsInHand.length)].name : undefined;
    out.push([paths.API_GAME_BOARD_CELL_PREVIEW, {id, space: space.id, color, kind,
      ...(card === undefined ? {} : {card, ...(rng.next() < 0.5 ? {staged: '1'} : {})})}]);
  }
  // (`colonyTradePreviewFetch`: the tile, and the tile a step further along its track.)
  for (const colony of some(rng, game.colonies, 3)) {
    out.push([paths.API_GAME_COLONY_TRADE_PREVIEW, {id, colony: colony.name, ...(rng.next() < 0.3 ? {offset: '1'} : {})}]);
  }
  if (game.gameOptions.deltaProjectExpansion) {
    out.push([paths.API_GAME_DELTA_PREVIEW, {id, color}]);
  }
  return out;
}

/** Numbers and the names of cards out of what was said, so one defect is one class. */
function normalize(text: string): string {
  return text.replace(/\d+/g, '#').replace(/p-fuzz#?-id/g, '<seat>').replace(/\s+/g, ' ').trim().slice(0, 160);
}

/**
 * Sends every read of `seat`'s page of `game` — how many of each route's answers had a body, how many had none («no
 * preview») — and says what is wrong with any. `saved` is the table as a save holds it,
 * `question` — every seat's standing question, both read again after each request.
 */
export async function readTable(game: IGame, seat: IPlayer, rng: Random, saved: (game: IGame) => string, question: (game: IGame) => string): Promise<{sent: Record<string, number>, findings: Array<ReadFinding>}> {
  const findings: Array<ReadFinding> = [];
  const sent: Record<string, number> = {};
  const gameLoader = new FakeGameLoader();
  await gameLoader.add(game);
  const real = {log: console.log, warn: console.warn, error: console.error, random: Math.random};
  const said: Array<string> = [];
  const reported: Array<ServerDiagSignal> = [];
  const before = saved(game);
  const asked = question(game);
  console.log = () => {};
  console.warn = console.error = (...args: Array<unknown>) => {
    said.push(args.map((arg) => (arg instanceof Error ? `${arg.name}: ${arg.message}\n${arg.stack ?? ''}` : String(arg))).join(' '));
  };
  setServerDiagnosticsSink((signal) => reported.push(signal));
  // (A read that draws is a read that decides something: its draws come out of a stream of its own here.)
  Math.random = () => 0.5;
  try {
    for (const [route, query] of readsOf(game, seat, rng)) {
      const url = `/${route}?${new URLSearchParams(query).toString()}`;
      const response = new MockResponse();
      const scaffolding = new RouteTestScaffolding();
      scaffolding.ctx.gameLoader = gameLoader;
      scaffolding.url = url;
      said.length = 0;
      reported.length = 0;
      try {
        await scaffolding.get(READ_ROUTES[route], response);
      } catch (err) {
        const error = err as Error;
        findings.push({invariant: 'P-throw', route, url, what: `${error.name}: ${normalize(error.message)}`, detail: error.stack});
        continue;
      }
      // (An answer with a body, and «no preview»: a route that only ever says the second was never really read.)
      const answered = response.statusCode === 204 ? `${route} (no preview)` : route;
      sent[answered] = (sent[answered] ?? 0) + 1;
      if (response.statusCode !== 200 && response.statusCode !== 204) {
        const heard = said.find((line) => line.includes('Error')) ?? said[0] ?? response.content.slice(0, 200);
        findings.push({invariant: 'P-status', route, url, what: `${response.statusCode} — ${normalize(heard.split('\n')[0])}`, detail: heard.slice(0, 1600)});
      }
      for (const signal of reported) {
        findings.push({invariant: 'P-said', route, url, what: normalize(signal.text.split('\n')[0]), detail: signal.stack});
      }
      if (saved(game) !== before || question(game) !== asked) {
        findings.push({invariant: 'P-write', route, url, what: 'the table is not the table it was before the read'});
        // (Whatever it moved stays moved: the rest of the reads would be judged against a table nobody stands at.)
        break;
      }
    }
    return {sent, findings};
  } finally {
    console.log = real.log;
    console.warn = real.warn;
    console.error = real.error;
    Math.random = real.random;
    setServerDiagnosticsSink(undefined);
  }
}

/** A card's name out of a read's url, for a class that is about a card. */
export function cardOfRead(url: string): CardName | undefined {
  const query = new URLSearchParams(url.split('?')[1] ?? '');
  return (query.get('card') ?? query.get('corp') ?? undefined) as CardName | undefined;
}
