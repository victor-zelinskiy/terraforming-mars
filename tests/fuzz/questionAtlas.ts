/*
 * THE ATLAS OF THE QUESTIONS — one real view for every KIND of question the server asks (the screen census's own source, beside the saved
 * games). A question the console composes before the press never stands alone in a played game, and the same question stands alone after a
 * reload, on another seat's screen, when a batch refused — so a game walked by a pilot does not draw it, and a fixture is a table somebody
 * thought of. The engine's own fuzz asks them all: random legal games answered at random, no client. Here the PLACE of the first question
 * of each kind is kept — a seed and an answer's number, for the same game played again stands on it — and the gallery of the questions
 * (`tests/e2e/console-question-gallery.spec.ts`, over `atlasServer.ts`) opens each on the couch's layout, the live table behind it.
 *
 * A KIND is what the question SHOWS, never what it says: its type, the markers and the readings it carries, the kinds its options are of,
 * and how many of them there are (one · a few · many). Its title, its amounts, its cards' names are not.
 *
 * Deterministic by the seeds: the atlas of a range is the same views every time.
 */
import {isActionMenuTitle} from '../../src/common/inputs/actionMenuTitles';
import {Phase} from '../../src/common/Phase';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {Server} from '../../src/server/models/ServerModel';
import {FuzzConfig, fuzzConfig, newGame, runFuzzGame} from './engineFuzz';

/** What of a question is its words, its amounts or its bookkeeping — not its kind. */
const WORDS: ReadonlySet<string> = new Set(['title', 'buttonLabel', 'promptId', 'warning', 'name', 'color', 'id', 'amount', 'cost', 'calculatedCost', 'current', 'resulting',
  'from', 'to', 'value', 'spaceId', 'instance', 'resources', 'index', 'count', 'max', 'min', 'generation', 'seq']);

/** One · a few · many: a list of three reads as a list of four, and not as a list of fourteen. */
function measure(length: number): string {
  return length === 0 ? '0' : length === 1 ? '1' : length <= 4 ? 'few' : length <= 9 ? 'many' : 'crowd';
}

function said(value: unknown): boolean {
  return value !== undefined && value !== null && value !== false && value !== '' && !(Array.isArray(value) && value.length === 0);
}

/** The members a reading carries — the names of what is there, a kind by its word, a list by what its items are of. */
export function skeleton(value: unknown, depth: number): string {
  if (Array.isArray(value)) {
    const items = [...new Set(value.map((item) => skeleton(item, depth - 1)))].sort();
    return `[${measure(value.length)}:${depth <= 0 ? '' : items.join('|')}]`;
  }
  if (typeof value !== 'object' || value === null) {
    return typeof value;
  }
  if (depth <= 0) {
    return '{}';
  }
  const record = value as Record<string, unknown>;
  // (A map keyed by cards says which cards they are — `cardResourceByCard{Pets, Fish}` — and that is a word, not a mark: one entry stands for all.)
  const members = [...new Set(Object.keys(record).filter((key) => !WORDS.has(key) && said(record[key])).sort().map((key) => {
    const member = record[key];
    if (/^[A-Z]/.test(key)) {
      return typeof member === 'object' ? `*${skeleton(member, depth - 1)}` : '*';
    }
    return key === 'type' || key === 'kind' || key === 'mode' || key === 'stage' || key === 'scope' ? `${key}=${String(member)}` :
      typeof member === 'object' ? `${key}${skeleton(member, depth - 1)}` : key;
  }))];
  return `{${members.join(',')}}`;
}

/** The turn's own menu: the board home, never a surface of its own — one kind, and the gallery passes it by. */
export const MENU_KIND = 'or:menu';

/**
 * The kind of a question (`or{…}`): two questions of one kind are drawn by the same marks. (A choice is read two levels deeper: what its
 * options carry IS what it shows. A list of cards read so deep would make a kind of every pair of cards.)
 */
export function questionKind(model: {type: string, title?: unknown}): string {
  const title = model.title as string | {message?: string} | undefined;
  if (model.type === 'or' && isActionMenuTitle(typeof title === 'object' ? title.message : title)) {
    return MENU_KIND;
  }
  return `${model.type}${skeleton(model, model.type === 'or' || model.type === 'and' ? 4 : 2)}`;
}

/** Where a kind stands: the game (its seed), the answer after which it is asked, and the seat that is asked — for a sheet the seat opens itself (`pressAtlas.ts`), its
 * card; for a screen of a campaign (`campaignAtlas.ts`), the moment's name and the seat's own. */
export type AtlasPage = {kind: string, seed: number, step: number, seat: string, card?: string, moment?: string, name?: string};

/** The table of an atlas's seed — the product's own (`fuzzConfig`, space 2). */
export function atlasConfig(seed: number): FuzzConfig {
  return fuzzConfig(seed, {space: 2, viewEvery: 1000});
}

/** The kind of what `player` is asked now — '' when nothing is, or when it is no question of a page. */
export function kindAsked(player: IPlayer): string {
  const asked = player.isMarsBot ? undefined : player.getWaitingFor();
  const model = asked === undefined ? undefined : Server.getWaitingFor(player, asked);
  return model === undefined ? '' : questionKind(model);
}

/**
 * …AND THE END OF A GAME is a page too, one for each make of table: a finale opened off a table arranged for it has no history behind it —
 * no generations to draw a line through, no moments to pin — and the overview's chronicle had never been looked at with one.
 */
function kindOfEnd(game: IGame): string {
  const humans = game.players.filter((player) => !player.isMarsBot).length;
  return game.phase !== Phase.END ? '' : `over{seats=${humans}${game.players.some((player) => player.isMarsBot) ? ',bot' : ''}}`;
}

/** The kind `player`'s page stands on: the question it is asked, or the end of the game. */
function kindOf(game: IGame, player: IPlayer): string {
  return kindOfEnd(game) || kindAsked(player);
}

/** The atlas of a range of games: the first page of each kind, in the order the games asked them. */
export function questionAtlas(seeds: ReadonlyArray<number>): Array<AtlasPage> {
  const pages = new Map<string, AtlasPage>();
  for (const seed of seeds) {
    const look = (game: IGame, step: number): void => {
      for (const player of game.players) {
        const kind = player.isMarsBot ? '' : kindOf(game, player);
        if (kind !== '' && !pages.has(kind)) {
          pages.set(kind, {kind, seed, step, seat: player.id});
        }
      }
    };
    runFuzzGame(atlasConfig(seed), {afterAnswer: look});
  }
  return [...pages.values()];
}

/**
 * THE CARDS OF THE PAST ARE TAKEN. A game played with no page has a batch standing for every draw it ever made, and a page opened on it hands
 * them over one by one before anything else — no player's page does: they were taken as they came. What the LAST answer dealt still waits.
 */
function takeThePast(game: IGame, before: ReadonlyMap<string, number>): void {
  for (const player of game.players) {
    const last = before.get(player.id) ?? 0;
    player.cardDrawReveals.filter((reveal) => reveal.id <= last).forEach((reveal) => player.acknowledgeCardDrawReveals(reveal.id));
  }
}

/** The live table of `seed` as answer number `step` left it — the same game played again (-1: nobody has answered yet). */
export function tableAfter(seed: number, step: number, untaken = 0): IGame {
  const config = atlasConfig(seed);
  const game = newGame(config);
  // (The last batch each seat had been dealt by the answer before.)
  const before = new Map<string, number>();
  runFuzzGame({...config, maxSteps: step + 1}, {game: () => game, afterAnswer: (played, at) => {
    if (at < step) {
      played.players.forEach((player) => before.set(player.id, Math.max(before.get(player.id) ?? 0, ...player.cardDrawReveals.map((reveal) => reveal.id))));
    }
  }});
  if (untaken === 0) {
    takeThePast(game, before);
  } else {
    // (A seat that went on elsewhere without its reveals: the last so many batches stand, whichever answers dealt them.)
    game.players.forEach((player) => player.cardDrawReveals.slice(0, -untaken).forEach((reveal) => player.acknowledgeCardDrawReveals(reveal.id)));
  }
  return game;
}

/** The live table standing on `page`'s question. */
export function standOn(page: AtlasPage): IGame {
  const game = tableAfter(page.seed, page.step);
  const seat = game.players.find((player) => player.id === page.seat);
  const kind = seat === undefined ? '' : kindOf(game, seat);
  if (kind !== page.kind) {
    throw new Error(`the atlas's page is not where it was: seed ${page.seed}, answer ${page.step}, seat ${page.seat} — «${page.kind}» became «${kind}»`);
  }
  return game;
}
