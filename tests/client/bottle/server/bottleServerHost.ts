/*
 * THE BOTTLE'S SERVER SIDE — the REAL game server, in the client runner's own process (FREEZE ZERO · B3, the spike).
 *
 * This file is NOT part of the webpack bundle: the client side of the bottle (`../bottleNode.ts`) loads it with Node's
 * own `require`, through tsx — exactly how the server runner (`mocha --import=tsx`) loads the engine. So the two sides
 * are two module graphs in one process, as they are two processes in the product: the client's `src/common` is the
 * bundle's, the server's is this graph's, and the only thing that crosses is JSON through `request()`.
 *
 * WHAT IS REAL: the `Game`, the routes — a request enters `processRequest` of `src/server/server/requestProcessor.ts`
 * (the router, the CORS door, the handler's own validation, `Server.getPlayerModel`'s serialisation) — and
 * `Game.deserialize` for a fixture (`bootFixtureGame`, the body of `/api/dev/load-game`).
 * WHAT IS NOT: the HTTP socket (a request object that hands its body over, a response that collects), the database
 * (the unit suite's fake of `tests/testing/setup.ts` — nothing is persisted, so UNDO is not served), the WebSocket
 * (`onInvalidate` hands the hub's wake to the bottle instead).
 */
import {campaignDraw, campaignGameConfig} from '../../../fuzz/campaignDraw';
import {AtlasPage, MENU_KIND, questionAtlas, tableAfter} from '../../../fuzz/questionAtlas';
import '../../../testing/setup';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {EventEmitter} from 'events';
import type * as http from 'http';
import {processRequest} from '../../../../src/server/server/requestProcessor';
import {setTestGameLoader} from '../../../testing/setup';
import {IGameLoader} from '../../../../src/server/database/IGameLoader';
import {GameIdLedger} from '../../../../src/server/database/IDatabase';
import {LogMessageDataType} from '../../../../src/common/logs/LogMessageDataType';
import {IGame} from '../../../../src/server/IGame';
import {Game} from '../../../../src/server/Game';
import {beginAnotherRunForTests} from '../../../../src/server/utils/server-ids';
import {BotTurnScheduler} from '../../../../src/server/automa/BotTurnScheduler';
import {GameOptions} from '../../../../src/server/game/GameOptions';
import {SerializedGame} from '../../../../src/server/SerializedGame';
import {bootFixtureGame} from '../../../../src/server/routes/devFixtureBoot';
import {GameId, isGameId, PlayerId, SpectatorId} from '../../../../src/common/Types';
import {InputResponse} from '../../../../src/common/inputs/InputResponse';
import {PlayerInputModel} from '../../../../src/common/models/PlayerInputModel';
import {Request} from '../../../../src/server/Request';
import {Response} from '../../../../src/server/Response';
import {testGame} from '../../../TestGame';
import {SeededRandom} from '../../../../src/common/utils/Random';
import {Payment} from '../../../../src/common/inputs/Payment';
import {CardName} from '../../../../src/common/cards/CardName';
import {Phase} from '../../../../src/common/Phase';
import {SpaceBonus} from '../../../../src/common/boards/SpaceBonus';
import {SpaceType} from '../../../../src/common/boards/SpaceType';
import {MAX_OXYGEN_LEVEL, MAX_TEMPERATURE} from '../../../../src/common/constants';
import {BuildColony} from '../../../../src/server/deferredActions/BuildColony';
import {DiscardCards} from '../../../../src/server/deferredActions/DiscardCards';
import {PlayProjectCard} from '../../../../src/server/deferredActions/PlayProjectCard';
import {maxOutOceans, setOxygenLevel, setTemperature} from '../../../TestingUtils';
import {DynamicOceanBarrier} from '../../../../src/server/cards/delta/DynamicOceanBarrier';
import {IceAsteroid} from '../../../../src/server/cards/base/IceAsteroid';
import type {PlayerInput} from '../../../../src/server/PlayerInput';
import {Server} from '../../../../src/server/models/ServerModel';
import {TestPlayer} from '../../../TestPlayer';
import {fuzzConfig} from '../../../fuzz/engineFuzz';
import {engineSeatFacts} from '../../../fuzz/engineSeatFacts';
import {DEFAULT_KNOBS, NoLegalAnswer, randomAnswer} from '../../../fuzz/randomAnswer';
import {dealFor, modulesOfOptions, DealSource} from '../../../testing/autopilotDeal';
import {CampaignManager} from '../../../../src/server/campaign/CampaignManager';
import {questionShape, QuestionModel} from '../../../testing/questionShape';
import {isTradeOffer} from '../../../testing/rivalSeat';

/** What the client side reads of a booted table — plain data only (nothing of the engine crosses). */
export type BottleTable = {
  gameId: string,
  /** The seats, in player order: the private id a page is opened with, and the colour. */
  seats: Array<{id: string, color: string, name: string}>,
};

export type BottleAnswer = {status: number, headers: Record<string, string>, body: string};

/** The loader the routes read (`GameLoader.getInstance()`): games in memory, every state change told to the bottle. */
class BottleGameLoader implements IGameLoader {
  public readonly games = new Map<GameId, IGame>();
  public readonly invalidations: Array<(gameId: string, gameAge: number) => void> = [];
  add(game: IGame): Promise<void> {
    this.games.set(game.id, game);
    return Promise.resolve();
  }
  getIds(): Promise<Array<GameIdLedger>> {
    return Promise.resolve([...this.games.keys()].map((gameId) => ({gameId, participantIds: []})));
  }
  peek(gameId: GameId): IGame | undefined {
    return this.games.get(gameId);
  }
  getGame(id: GameId | PlayerId | SpectatorId): Promise<IGame | undefined> {
    if (isGameId(id)) {
      return Promise.resolve(this.games.get(id));
    }
    for (const game of this.games.values()) {
      if (game.playersInGenerationOrder.some((player) => player.id === id) || game.spectatorId === id) {
        return Promise.resolve(game);
      }
    }
    return Promise.resolve(undefined);
  }
  restoreGameAt(): Promise<Game> {
    return Promise.reject(new Error('the bottle keeps no saves — undo is not served (the spike)'));
  }
  mark(): void {}
  completeGame(): Promise<void> {
    return Promise.resolve();
  }
  deleteGame(gameId: GameId): Promise<void> {
    this.games.delete(gameId);
    return Promise.resolve();
  }
  /** Each table's LAST SAVE, as the database would hold it (`keepSaves` — a save costs its serialization, and few walks go back to one). */
  public readonly saves = new Map<GameId, string>();
  public savesKept = false;
  saveGame(game: IGame): Promise<void> {
    if (this.savesKept) {
      this.saves.set(game.id, JSON.stringify(game.serialize()));
    }
    this.notifyGameStateChanged(game);
    return Promise.resolve();
  }
  maintenance(): Promise<void> {
    return Promise.resolve();
  }
  notifyGameStateChanged(game: IGame): void {
    for (const listener of [...this.invalidations]) {
      listener(game.id, game.gameAge);
    }
  }
}

const loader = new BottleGameLoader();
setTestGameLoader(loader);
// The field recorder's drop box (`/api/field-log`) APPENDS A FILE under `<cwd>/db` — the route's own override sends a
// bottle's posts to the OS temp folder (the route still runs; nothing is written into the repository).
process.env.TM_FIELD_LOG_DIR ??= path.join(os.tmpdir(), 'tm-bottle-field-log');

/** A request whose body is handed over the moment the handler asks for it (a route attaches `data` / `end` after an await). */
class BottleRequest implements Request {
  public headers: http.IncomingHttpHeaders = {host: 'bottle.local'};
  public socket = {address: () => '127.0.0.1'};
  private readonly emitter = new EventEmitter();
  constructor(public method: string, public url: string, private readonly body: string | undefined) {}
  on(type: 'data', cb: (dat: Buffer) => void): void {
    this.emitter.on(type, cb);
  }
  once(type: 'end', cb: () => void): void {
    this.emitter.once(type, cb);
    queueMicrotask(() => {
      if (this.body !== undefined) {
        this.emitter.emit('data', Buffer.from(this.body, 'utf8'));
      }
      this.emitter.emit('end');
    });
  }
}

class BottleResponse {
  public statusCode = 200;
  public readonly headers: Record<string, string> = {};
  public content = '';
  public readonly ended: Promise<void>;
  private finish: () => void = () => {};
  constructor() {
    this.ended = new Promise((resolve) => {
      this.finish = resolve;
    });
  }
  setHeader(key: string, value: string | number | ReadonlyArray<string>): this {
    this.headers[key.toLowerCase()] = String(value);
    return this;
  }
  write(content: string | Buffer): boolean {
    this.content += content.toString();
    return true;
  }
  writeHead(statusCode: number, headers?: unknown): this {
    this.statusCode = statusCode;
    if (headers !== undefined && typeof headers === 'object' && headers !== null) {
      for (const [key, value] of Object.entries(headers as Record<string, unknown>)) {
        this.headers[key.toLowerCase()] = String(value);
      }
    }
    return this;
  }
  end(content?: string | Buffer): void {
    if (content !== undefined) {
      this.content += content.toString();
    }
    this.finish();
  }
}

/** ONE REQUEST through the server's own door. `url` is what the page asked for (`api/player?id=…`, with or without the slash). */
export async function request(method: string, url: string, body?: string): Promise<BottleAnswer> {
  const req = new BottleRequest(method.toUpperCase(), url.startsWith('/') ? url : '/' + url, body);
  const res = new BottleResponse();
  processRequest(req, res as unknown as Response);
  await res.ended;
  return {status: res.statusCode, headers: res.headers, body: res.content};
}

function tableOf(game: IGame): BottleTable {
  return {
    gameId: game.id,
    seats: game.players.map((player) => ({id: player.id, color: player.color, name: player.name})),
  };
}

/** A fresh table through the engine's own start (`testGame`): the initial-cards prompt stands unless told otherwise. */
export function bootNewGame(seats: number, options: Partial<GameOptions> & {skipInitialCardSelection?: boolean}, idSuffix: string): BottleTable {
  const [game] = testGame(seats, {skipInitialCardSelection: false, ...options}, idSuffix);
  loader.games.set(game.id, game);
  return tableOf(game);
}

/**
 * An e2e fixture (`tests/e2e/fixtures/<name>.json`) through `Game.deserialize` — the body of `/api/dev/load-game`.
 * `edit` changes the read JSON first: a replay that needs one more card on a table needs no fixture of its own (each
 * fixture is one more table of the monkey's).
 */
export async function bootFixture(name: string, edit: (game: SerializedGame) => void = () => {}): Promise<BottleTable> {
  const file = path.resolve(process.cwd(), 'tests/e2e/fixtures', name.endsWith('.json') ? name : name + '.json');
  const serialized = JSON.parse(fs.readFileSync(file, 'utf8')) as SerializedGame;
  edit(serialized);
  const game = await bootFixtureGame(serialized, loader);
  return tableOf(game);
}

/**
 * A QUESTION OF THE GALLERY, IN THE BOTTLE — the live table of a game of the atlas standing on its question (`tests/fuzz/questionAtlas.ts`:
 * its page's `seed` and `step`; the gallery's report names both). What a gallery's picture shows a moment of can be pressed here.
 */
export function bootQuestion(seed: number, step: number, options: {untaken?: number} = {}): BottleTable {
  const game = tableAfter(seed, step, options.untaken);
  // (A game nobody looked at took none of its drawn cards: the page would open on every batch of the game, one after another. `untaken`: so many
  //  of the last ones are left standing, for a page that does open on them.)
  if (options.untaken === undefined) {
    game.players.forEach((player) => player.acknowledgeCardDrawReveals('all'));
  }
  loader.games.set(game.id, game);
  return tableOf(game);
}

/** From here on the server keeps every table's last save (asked BEFORE the table is stood up: a question's table saves as it is played). */
export function keepSaves(): void {
  loader.savesKept = true;
}

/**
 * THE SERVER IS RESTARTED: the table is what its last save says, by the loader's own road — whatever was answered since is gone, and the
 * questions are asked anew. Nothing is told to the page (a server that went down says no farewell).
 */
export function restart(gameId: string): void {
  const save = loader.saves.get(gameId as GameId);
  if (save === undefined) {
    throw new Error(`the bottle's server has no save of ${gameId} (keepSaves() before the table is stood up)`);
  }
  const game = Game.deserialize(JSON.parse(save) as SerializedGame);
  loader.games.set(game.id, game);
  // (Another process is another run: whatever the page holds, an answer still to be shown among it, is the one before's.)
  beginAnotherRunForTests();
  // (The bot's turn that was pending went with the process: the loader's own recovery.)
  BotTurnScheduler.getInstance().recoverIfNeeded(game);
  // (As in `bootQuestion`: the atlas's games were played with nobody looking at what they drew.)
  game.players.forEach((player) => player.acknowledgeCardDrawReveals('all'));
}

/** Is there a save to come back on? (A table stood up from a file has none before its first own.) */
export function hasSave(gameId: string): boolean {
  return loader.saves.has(gameId as GameId);
}

/** The questions `bootQuestion` can stand on: one page of every kind the games of `seeds` asked — the turn's own menu and the ends of games aside. */
export function questionPages(seeds: ReadonlyArray<number>): Array<AtlasPage> {
  return questionAtlas(seeds).filter((page) => page.kind !== MENU_KIND && !page.kind.startsWith('over{'));
}

export function fixtureNames(): Array<string> {
  return fs.readdirSync(path.resolve(process.cwd(), 'tests/e2e/fixtures'))
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort();
}

/** The hub's wake (what the WebSocket carries in the product): told to the bottle, which decides when the page hears it. */
export function onInvalidate(listener: (gameId: string, gameAge: number) => void): () => void {
  loader.invalidations.push(listener);
  return () => {
    const at = loader.invalidations.indexOf(listener);
    if (at >= 0) {
      loader.invalidations.splice(at, 1);
    }
  };
}

/**
 * THE CARDS A SEAT PLAYED (by name — the cards axis of the autopilot's coverage): its tableau, and every card its plays
 * LOGGED that left it (`${0} played ${1}`, `Player.playCard`'s own line): Law Suit lies in the sued player's tableau,
 * Astra Mechanica takes events back to the hand — the axis read off the tableau alone never counted them (the bottle's
 * scenario of the cities, 2026-11-28).
 */
export function seatPlayed(playerId: string): Array<string> {
  for (const game of loader.games.values()) {
    const player = game.players.find((candidate) => candidate.id === playerId);
    if (player !== undefined) {
      const names = new Set([...player.tableau].map((card) => card.name as string));
      for (const line of game.gameLog) {
        const [who, what] = line.data;
        if (line.message === '${0} played ${1}' && who?.type === LogMessageDataType.PLAYER && who.value === player.color &&
            what?.type === LogMessageDataType.CARD) {
          names.add(String(what.value));
        }
      }
      return [...names];
    }
  }
  return [];
}

/** THE SERVER'S TRUTH about a seat — read straight off the engine (never through the page). */
export function seatTruth(playerId: string): {waitingFor: string | undefined, promptId: number | undefined, gameAge: number, phase: string, generation: number} {
  for (const game of loader.games.values()) {
    const player = game.players.find((candidate) => candidate.id === playerId);
    if (player !== undefined) {
      const waitingFor = player.getWaitingFor();
      return {
        waitingFor: waitingFor?.type,
        promptId: waitingFor !== undefined ? player.waitingForSerial : undefined,
        gameAge: game.gameAge,
        phase: game.phase,
        generation: game.generation,
      };
    }
  }
  throw new Error(`no seat ${playerId} in the bottle`);
}

/** The question a seat is asked, in words, and the last lines of its game's log: what a record of the pilot's cannot be read without. */
export function seatStory(playerId: string, lines = 10): {title: string, answers: number, log: Array<string>} {
  for (const game of loader.games.values()) {
    const player = game.players.find((candidate) => candidate.id === playerId);
    if (player !== undefined) {
      const words = (message: string | {message: string, data?: ReadonlyArray<{value?: unknown}>} | undefined): string => message === undefined ? '' : typeof message === 'string' ? message :
        message.message.replace(/\$\{(\d+)\}/g, (_, i) => String(message.data?.[Number(i)]?.value ?? '?'));
      return {title: words(player.getWaitingFor()?.title), answers: player.answersTaken, log: game.gameLog.slice(-lines).map((line) => words(line as {message: string}))};
    }
  }
  throw new Error(`no seat ${playerId} in the bottle`);
}

/** ANOTHER SEAT'S MOVE, through the same door a page uses (`/player/input`) — the server's own validation runs. */
export async function answerAs(playerId: string, response: InputResponse): Promise<BottleAnswer> {
  const truth = seatTruth(playerId);
  return request('POST', `/player/input?id=${playerId}`, JSON.stringify({promptId: truth.promptId, ...response}));
}

/** The plainest legal answer to a question, read off the MODEL the seat's page would get (never off the engine's objects). */
function plainestAnswer(model: PlayerInputModel): InputResponse {
  switch (model.type) {
  case 'option':
    return {type: 'option'};
  case 'card':
    return {type: 'card', cards: model.cards.slice(0, model.min).map((card) => card.name)};
  case 'initialCards':
    return {type: 'initialCards', responses: model.options.map(plainestAnswer)};
  case 'and':
    return {type: 'and', responses: model.options.map(plainestAnswer)};
  case 'or':
    return {type: 'or', index: 0, response: plainestAnswer(model.options[0])};
  case 'amount':
    return {type: 'amount', amount: model.min};
  case 'space':
    return {type: 'space', spaceId: model.spaces[0]};
  case 'player':
    return {type: 'player', player: model.players[0]};
  default:
    throw new Error(`the bottle has no plain answer for a «${model.type}» question (the spike)`);
  }
}

/**
 * ANOTHER SEAT'S MOVE — the plainest one the server will take: PASS when the seat stands on its action menu (the
 * option the engine itself marks — `warnings: ['pass']`, never a title), otherwise the plainest legal answer to
 * whatever it is asked. Through `/player/input`, like a page. `undefined` when the seat is asked nothing.
 */
export async function otherSeatMoves(playerId: string): Promise<{did: string, answer: BottleAnswer} | undefined> {
  const view = await request('GET', `/api/player?id=${playerId}`);
  const model = (JSON.parse(view.body) as {waitingFor?: PlayerInputModel}).waitingFor;
  if (model === undefined) {
    return undefined;
  }
  if (model.type === 'or') {
    const pass = model.options.findIndex((option) => option.type === 'option' && option.warnings?.includes('pass') === true);
    if (pass >= 0) {
      return {did: 'pass', answer: await answerAs(playerId, {type: 'or', index: pass, response: {type: 'option'}})};
    }
  }
  return {did: model.type, answer: await answerAs(playerId, plainestAnswer(model))};
}

/**
 * A FRESH TABLE OF THE PRODUCT (FREEZE ZERO, stage 6 — the autopilot): the engine fuzz's own draw of a legal table
 * (`fuzzConfig(seed)` — the in-scope expansions under the creator's dependencies, MarsBot in three games of four, one
 * to three humans, every board), created the way the product creates one. The initial-cards question stands: a whole
 * game begins at its first press.
 *
 * …NARROWED TO WHAT THE PRODUCT's OWN CREATOR CAN MAKE (`create/premium/buildCreateGamePayload.ts`): the fuzz draws the
 * ENGINE's legal tables, and three of its rolls have no door in the console — the pre-game INITIAL DRAFT and the
 * prelude draft (no screen sets them: the payload's `initialDraft` / `preludeDraftVariant` are the defaults, false),
 * and a Solar Phase of its own (the creator sends it WITH Venus and without the bot, never apart). The first pass
 * of whole games (CI run 45258986188) said why it matters: three of twenty-four tables drafted before the game, the
 * console has no surface for that question at all («expected draft, on screen nothing» — a stranded prompt the
 * arbiter cured every few seconds), and every class they named was a class of a table no player can sit at.
 */
export function bootPilotTable(seed: number, idSuffix: string, deal: boolean = false, source: DealSource = 'scope'): BottleTable & {config: {humans: number, marsBot: boolean, options: Record<string, unknown>}} {
  const config = fuzzConfig(seed);
  const makers = [TestPlayer.BLUE, TestPlayer.RED, TestPlayer.YELLOW];
  const humans = makers.slice(0, config.humans).map((maker, index) => maker.newPlayer({name: `pilot${index + 1}`, idSuffix}));
  const marsBot = config.options.automa !== undefined;
  const options: Partial<GameOptions> = {
    ...config.options,
    ...(marsBot ? {automa: {...config.options.automa as NonNullable<typeof config.options.automa>}} : {}),
    initialDraftVariant: false,
    preludeDraftVariant: false,
    solarPhaseOption: config.options.venusNextExtension === true && !marsBot,
  };
  // THE DEAL (`tests/testing/autopilotDeal.ts` — the cards of the scope to the opening hand in turn, the browser
  // pilot's rotation): on the decks' tops, the first seat's deal.
  if (deal) {
    const dealt = dealFor(seed, modulesOfOptions(options as Record<string, unknown>), options.preludeExtension === true, source);
    Object.assign(options, {customProjectCards: dealt.projects, customCorporationsList: dealt.corporations, customPreludes: dealt.preludes});
  }
  const game = Game.newInstance(`game-id${idSuffix}` as GameId, humans, humans[0], `spectator-id${idSuffix}` as SpectatorId, {...options}, config.gameSeed);
  loader.games.set(game.id, game);
  return {...tableOf(game), config: {humans: config.humans, marsBot, options: {...options}}};
}

/**
 * THE QUESTION A SEAT STANDS ON, as the autopilot needs it: its type, its number, and whether it is the ACTION MENU
 * (the one question that carries the pass — the option the engine itself marks, never a title).
 */
export async function seatQuestion(playerId: string): Promise<{type: string, promptId: number | undefined, menu: boolean, bonus: boolean, shape: string} | undefined> {
  const truth = seatTruth(playerId);
  if (truth.waitingFor === undefined) {
    return undefined;
  }
  let menu = false;
  let bonus = false;
  if (truth.waitingFor === 'or') {
    const view = await request('GET', `/api/player?id=${playerId}`);
    const model = (JSON.parse(view.body) as {waitingFor?: PlayerInputModel}).waitingFor;
    // …AND NOT THE OPENING's: while the corporation's first action is owed the menu carries a pass the SCREEN does not
    // offer (the start stands on «Выполнить первое действие» and the wheel refuses the pass) — a pilot that took it
    // through the door skipped a step no player can skip, and the start it left behind covered the next question.
    // PILOT-RULE first-action-kept
    menu = model?.type === 'or' && model.startGamePrompt?.kind !== 'corporationInitialAction' &&
      model.options.some((option) => option.type === 'option' && option.warnings?.includes('pass') === true);
    // A BONUS ACTION's MENU (the server's marker — «Фора»'s two actions, a card's granted one): an action menu with NO
    // PASS — the player must act. It is a TURN for the thumb, never a question whose options the screen lists (the
    // browser's pilot learned it on the third hundred's game 906; this pilot thumbed the board through the budget of a
    // question and the door answered for it — CI's Autopilot 47630187851, game ap0:205002, Head Start's second action).
    bonus = model?.type === 'or' && !menu && model.bonusActionPrompt !== undefined;
  }
  return {type: truth.waitingFor, promptId: truth.promptId, menu, bonus, shape: seatQuestionShape(playerId, truth.waitingFor, menu)};
}

/**
 * THE QUESTION's SHAPE, as the browser's pilot names it (`tests/testing/questionShape.ts` — the input-type axis of the
 * coverage, stage M ⑥): its type and the server's markers, off the question's own model (never the whole view).
 */
function seatQuestionShape(playerId: string, type: string, menu: boolean): string {
  const player = [...loader.games.values()].flatMap((game) => game.players).find((candidate) => candidate.id === playerId);
  const input = player?.getWaitingFor();
  const model = player === undefined || input === undefined ? undefined : Server.getWaitingFor(player, input);
  return questionShape((model ?? {type}) as unknown as QuestionModel, menu);
}

/**
 * A SEAT's RANDOM LEGAL ANSWER — the engine fuzz's generator (`tests/fuzz/randomAnswer.ts`), through the same door a
 * page uses. `seed` is a float of the caller's own stream (one call, one generator: the call is a pure function of
 * the table and the number). An answer the server refuses is drawn again, a few times; then the plainest one.
 * `undefined` when the seat is asked nothing. `trades` — on its action menu the seat trades when it can (the browser
 * harness's rival — `rivalSeat.rivalSteering`); refused, the next draw is the whole menu's.
 */
export async function seatAnswersRandomly(playerId: string, seed: number, passChance = DEFAULT_KNOBS.pass, trades = false): Promise<{did: string, tries: number, answer: BottleAnswer} | undefined> {
  const rng = new SeededRandom(seed);
  for (let tries = 1; tries <= 12; tries++) {
    const player = [...loader.games.values()].flatMap((game) => game.players).find((candidate) => candidate.id === playerId);
    const input = player?.getWaitingFor();
    if (player === undefined || input === undefined) {
      return undefined;
    }
    const model = Server.getWaitingFor(player, input);
    if (model === undefined) {
      return undefined;
    }
    let response: InputResponse;
    try {
      const trade = trades && tries === 1 && model.type === 'or' ? model.options.findIndex(isTradeOffer) : -1;
      const drawn = (asked: PlayerInputModel, top: boolean) => randomAnswer(asked, {facts: engineSeatFacts(player, input), top, knobs: {...DEFAULT_KNOBS, pass: passChance}, visited: []}, rng);
      response = trade >= 0 && model.type === 'or' ? {type: 'or', index: trade, response: drawn(model.options[trade], false)} : drawn(model, true);
    } catch (err) {
      if (!(err instanceof NoLegalAnswer)) {
        throw err;
      }
      break;
    }
    const answer = await answerAs(playerId, response);
    if (answer.status === 200) {
      return {did: model.type, tries, answer};
    }
  }
  const plain = await otherSeatMoves(playerId);
  return plain === undefined ? undefined : {did: `${plain.did} (plain)`, tries: 13, answer: plain.answer};
}

/** The standard projects that TERRAFORM (the browser harness's rival — `console-autopilot.spec.ts` · TERRAFORMING_SP). */
const TERRAFORMING_SP: ReadonlyArray<string> = ['Asteroid:SP', 'Aquifer', 'Greenery', 'Air Scrapping'];

/**
 * A SEAT THAT CAN TERRAFORM MOSTLY DOES (the browser harness's rival, ported — the bottle's two-seat scenario tables ran
 * thirty to fifty generations: the other seat answered its menu at random and seldom raised a parameter, and one page
 * ran out of memory at generation 53). On the seat's action menu a standard project that terraforms and is not futile
 * is bought with its M€, the projects in an order of the seed's; the follow-up (the cell) is the random answerer's.
 * Returns the project bought, or undefined when none was offered or each was refused.
 */
export async function seatTerraforms(playerId: string, seed: number): Promise<string | undefined> {
  const rng = new SeededRandom(seed);
  const player = [...loader.games.values()].flatMap((game) => game.players).find((candidate) => candidate.id === playerId);
  const input = player?.getWaitingFor();
  if (player === undefined || input === undefined) {
    return undefined;
  }
  const model = Server.getWaitingFor(player, input);
  if (model?.type !== 'or') {
    return undefined;
  }
  type Offered = {name: string, isDisabled?: boolean, calculatedCost?: number, standardProjectPreview?: {futile?: unknown}};
  const terraforms = (c: Offered): boolean => TERRAFORMING_SP.includes(c.name) && c.isDisabled !== true && c.standardProjectPreview?.futile === undefined;
  const index = model.options.findIndex((o) => o.type === 'projectCard' && o.cards.some(terraforms));
  const grid = model.options[index];
  if (grid?.type !== 'projectCard') {
    return undefined;
  }
  const projects = grid.cards.filter(terraforms).sort(() => rng.next() - 0.5);
  for (const project of projects) {
    const cost = project.calculatedCost ?? 0;
    if (player.megaCredits < cost) {
      continue;
    }
    const payment = {...Payment.EMPTY, megacredits: cost};
    const answer = await answerAs(playerId, {type: 'or', index, response: {type: 'projectCard', card: project.name, payment}} as InputResponse);
    if (answer.status === 200) {
      return project.name;
    }
  }
  return undefined;
}

/**
 * A PLAY WHOSE QUESTIONS WERE NOT ANSWERED IN ADVANCE: the seat plays `card` off its menu for M€ alone — no composer's batch behind it — and the
 * server is left with the first question the card asks. Returns that question's type, or undefined when the menu did not take the play.
 */
export async function seatPlaysUnanswered(playerId: string, card: string, cost: number): Promise<string | undefined> {
  const player = [...loader.games.values()].flatMap((game) => game.players).find((candidate) => candidate.id === playerId);
  const model = player === undefined ? undefined : Server.getWaitingFor(player, player.getWaitingFor());
  if (player === undefined || model?.type !== 'or') {
    return undefined;
  }
  const index = model.options.findIndex((o) => o.type === 'projectCard' && o.cards.some((c) => c.name === card));
  const offer = model.options[index];
  if (offer?.type !== 'projectCard') {
    return undefined;
  }
  const megacredits = cost > 0 ? cost : offer.cards.find((c) => c.name === card)?.calculatedCost ?? 0;
  const played = await answerAs(playerId, {type: 'or', index, response: {type: 'projectCard', card, payment: {...Payment.EMPTY, megacredits}}} as InputResponse);
  return played.status === 200 ? seatTruth(playerId).waitingFor : undefined;
}

/**
 * A CARD-GRANTED HYDRONETWORK OFFER ON THE WIRE, by the game's own road: «Динамический океанский барьер» stands in the
 * seat's tableau, the seat buys «Водоносный слой» off its action menu and puts the ocean on the first cell it is
 * offered — the barrier's `onTilePlaced` queues the bonus move, and the server asks it (`deltaBonusPrompt`). Returns the
 * type of the question that stands after the ocean (`or` — the offer), or undefined when the road refused a step.
 *
 * `oceans: 2` — TWO OFFERS IN A ROW: the seat plays «Ледяной астероид» instead. Each of its oceans queues an offer at
 * the back of the line, so the second offer is asked as soon as the first one is answered.
 */
export async function seatAsksHydroBonus(playerId: string, oceans: 1 | 2 = 1): Promise<string | undefined> {
  const by = oceans === 1 ? {card: CardName.AQUIFER_STANDARD_PROJECT, cost: 18} : {card: CardName.ICE_ASTEROID, cost: 23};
  const player = [...loader.games.values()].flatMap((game) => game.players).find((candidate) => candidate.id === playerId);
  const menu = player?.getWaitingFor();
  if (player === undefined || menu === undefined || player.deltaProjectData === undefined) {
    return undefined;
  }
  player.playedCards.push(new DynamicOceanBarrier());
  player.megaCredits += 30;
  if (oceans === 2) {
    player.cardsInHand.push(new IceAsteroid());
  }
  const oceanIn = (input: PlayerInput): number => {
    const model = Server.getWaitingFor(player, input);
    return model?.type !== 'or' ? -1 :
      model.options.findIndex((o) => o.type === 'projectCard' && o.cards.some((c) => c.name === by.card));
  };
  // A corporation's first action stands before the menu (the fixture's Inventrix): taken first, as the seat would.
  if (oceanIn(menu) < 0 && player.pendingInitialActions.length > 0 &&
      (await answerAs(playerId, {type: 'or', index: 0, response: {type: 'option'}} as InputResponse)).status !== 200) {
    return undefined;
  }
  const actions = player.getWaitingFor();
  const index = actions === undefined ? -1 : oceanIn(actions);
  if (index < 0) {
    return undefined;
  }
  const payment = {...Payment.EMPTY, megacredits: by.cost};
  const bought = await answerAs(playerId, {type: 'or', index, response: {type: 'projectCard', card: by.card, payment}} as InputResponse);
  if (bought.status !== 200) {
    return undefined;
  }
  for (let placed = 0; placed < oceans; placed++) {
    const cells = Server.getWaitingFor(player, player.getWaitingFor());
    const spaceId = cells?.type === 'space' ? cells.spaces[0] : undefined;
    if (spaceId === undefined || (await answerAs(playerId, {type: 'space', spaceId} as InputResponse)).status !== 200) {
      return undefined;
    }
  }
  const asked = player.getWaitingFor();
  return Server.getWaitingFor(player, asked)?.type;
}

function seatOf(playerId: string): {game: IGame, player: IGame['players'][number]} {
  for (const game of loader.games.values()) {
    const player = game.players.find((candidate) => candidate.id === playerId);
    if (player !== undefined) {
      return {game, player};
    }
  }
  throw new Error(`no seat ${playerId} in the bottle`);
}

/**
 * THE FINALE WITH A COLONY UNDER ITS GREENERY — the road of issue #216 (the box's game 5022, Terra Cimmeria Nova), by the
 * game's own rules: a two-seat colonies table at its FINAL GREENERY placement, the first seat asked first with plants
 * for `greeneries` tiles, the other with none; every free cell prints Terra Cimmeria's «build a colony» (5 M€), so the
 * greenery the seat places on screen asks the free colony — outside anybody's action phase. The loop is the engine's own
 * (`takeNextFinalGreeneryAction`, the seam the fixture generator takes).
 */
export async function bootFinaleColony(greeneries: number): Promise<BottleTable> {
  const table = await bootFixture('miranda-remote-bonus');
  const {game, player} = seatOf(table.seats[0].id);
  for (const seat of game.players) {
    seat.clearWaitingFor();
    seat.plants = 0;
  }
  setTemperature(game, MAX_TEMPERATURE);
  setOxygenLevel(game, MAX_OXYGEN_LEVEL);
  maxOutOceans(game.players[1]);
  while (game.deferredActions.pop() !== undefined) {
    // What the oceans paid is not this table's.
  }
  game.generation = 12;
  for (const space of game.board.spaces) {
    if (space.tile === undefined && space.spaceType !== SpaceType.COLONY && space.spaceType !== SpaceType.OCEAN) {
      space.bonus = [SpaceBonus.COLONY];
    }
  }
  player.plants = 8 * greeneries;
  player.megaCredits = 40;
  game.phase = Phase.PRODUCTION;
  game.takeNextFinalGreeneryAction();
  return table;
}

/** THE SEAT's QUESTION IS OVER, however it ended (another device answered it, a rollback) — the engine's own seam. */
export function seatIsAskedNothing(playerId: string): void {
  const {game, player} = seatOf(playerId);
  player.clearWaitingFor();
  game.gameAge++;
  loader.notifyGameStateChanged(game);
}

/**
 * THE GAME IS OVER ON THE SERVER, and no page has been told (the engine's phase, set by hand): a page that left
 * before it is judged by what the game was as it asked (`consoleBottle.ts` `pageLeaves`).
 */
export function gameIsOver(playerId: string): void {
  seatOf(playerId).game.phase = Phase.END;
}

/** THE SEAT HAS PASSED the generation (the engine's own record) — the others play on. */
export function passSeat(playerId: string): void {
  const {game, player} = seatOf(playerId);
  game.playerHasPassed(player);
  loader.notifyGameStateChanged(game);
}

/**
 * A QUESTION RAISED FOR A SEAT OUTSIDE ITS OWN TURN — THE ENGINE's SEAM, not a rule: a deferred action of the engine
 * (`BuildColony`, `DiscardCards`, `PlayProjectCard`, the standard projects' own option) is queued for the seat and run,
 * the way a rival's move would queue it. What reaches the page is the real question — the engine's prompt, the server's
 * model, its own validation of the answer — only WHAT raised it is the bottle's. The rule roads of the scope reach one
 * of these kinds off-turn alone: the colony, inside the finale (`bootFinaleColony`). Returns the question's type.
 */
export function seatIsAskedOffTurn(playerId: string, what: 'colony' | 'discard' | 'play' | 'standardProject'): string | undefined {
  const {game, player} = seatOf(playerId);
  if (player.getWaitingFor() !== undefined) {
    throw new Error(`${playerId} is asked something already`);
  }
  if (what === 'colony') {
    game.defer(new BuildColony(player));
  } else if (what === 'discard') {
    game.defer(new DiscardCards(player, 1, 1));
  } else if (what === 'play') {
    game.defer(new PlayProjectCard(player));
  } else {
    player.defer(player.getStandardProjectOption());
  }
  game.deferredActions.runAll(() => {});
  loader.notifyGameStateChanged(game);
  return player.getWaitingFor()?.type;
}

/**
 * A TIMER OF THE SERVER'S OWN MODULE GRAPH (what `BotTurnScheduler` arms — `setTimeout` / `Date.now` read off the
 * global at the call): armed here, on this side; the returned reader says after how many ms OF `Date.now` it fired
 * (`undefined` while it has not).
 */
export function armServerTimer(ms: number): () => number | undefined {
  const armedAt = Date.now();
  let firedAfter: number | undefined;
  setTimeout(() => {
    firedAfter = Date.now() - armedAt;
  }, ms);
  return () => firedAfter;
}

/** Forget every table (between specs) — and every campaign (the manager keeps them in its own cache: the database is the fake). */
export function reset(): void {
  loader.games.clear();
  loader.saves.clear();
  loader.savesKept = false;
  loader.invalidations.length = 0;
  CampaignManager.resetForTesting();
}

/**
 * A table the SERVER created through its own door — a campaign's mission (`/api/campaign/launch` puts its game in this
 * loader): its seats as the engine holds them. Undefined when the loader has no such game.
 */
export function tableOfGame(gameId: string): BottleTable | undefined {
  const game = loader.games.get(gameId as GameId);
  return game === undefined ? undefined : tableOf(game);
}

/** What the creator sends for the campaign of a seed (`tests/fuzz/campaignDraw.ts` — the engine's fuzz plays the same one): the body of `/api/campaign/create`. */
export function campaignBody(seed: number): {config: object, options: object} {
  const {table, options} = campaignDraw(seed);
  return {config: campaignGameConfig(table), options};
}

/** `Math.random` of the whole process, seeded — ids, shuffles a spec did not seed, the client's cosmetic rolls. */
export function seedProcessRandom(seed: number): () => void {
  const real = Math.random;
  const rng = new SeededRandom(seed);
  Math.random = () => rng.next();
  return () => {
    Math.random = real;
  };
}
