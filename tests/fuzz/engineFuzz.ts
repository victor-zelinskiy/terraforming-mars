/*
 * THE ENGINE FUZZ — «THE SERVER AS AN EQUAL» (FREEZE ZERO, stage 5 — docs/claude/console/freeze-zero/PLAN.md §8).
 *
 * Random LEGAL games on the real engine, in process, seeded: a real `Game.newInstance` over a random legal
 * combination of the in-scope expansions, a random board, 1–3 human seats, with or without MarsBot — and after
 * EVERY answered question the table is held to the server's own invariants:
 *
 *   I1  the table is alive — somebody is asked, or the bot is on its way, or the game is over
 *       (`liveness/TableLiveness.tableStandsDead`; and never «only optional questions stand»);
 *   I2  no seat holds a question nobody can answer — the engine's own judge (`UnanswerablePrompt.unanswerableInput`)
 *       over every seat, and at the seat that answers: the WIRE model has an answer the generator can produce and
 *       the engine takes one of them (K refusals in a row on one question is a violation);
 *   I3  the deferred queue is drained between answers — nothing is queued unless a standing question was raised BY
 *       the queue's own drain (its answer resumes it); nothing at all when the game is over or nobody is asked;
 *   I4  an answer is either taken or REFUSED (`InputError` / `AppError` — what the route answers 400 with, the
 *       same question restored); anything else thrown out of `process` is a CRASH, kept with its stack;
 *   I5  a refused answer left the table as it was — the facts a player can count (`I5-atomic`), and with the `atomic`
 *       hook the whole state a save holds (`I5-state`: a game with a refusal is played again for it, and must be the
 *       same game to its last answer, else `I5-replay`). A CRASH that had changed the table first is `I5-half`;
 *   P   WHAT A PAGE SHOWED IS WHAT WAS PAID (`P-shown`, `shownIsPaid.ts`): while a sitting pays its seats in turn, the
 *       reward page of a seat with no record yet reads «this payout» — the client's own readings over the model the
 *       server would send; the moment the record is written, the two numbers are one number;
 *   S   whatever the server SAID while answering (`reportServerError` — a bot turn that broke and was contained,
 *       a question refused as unanswerable) and a question written over a standing one are violations too: in the
 *       product they are a line in a log nobody reads.
 *
 * A fuzz COLLECTS: nothing is thrown out of the loop. Every violation carries what replays it — the whole config
 * (seeds included), the step, the seat, the prompt, the answer, the last steps of the trace — and a CLASS KEY
 * (invariant + prompt type + the card / source where there is one; no ids), which is what the baseline holds.
 *
 * DETERMINISM: one integer `seed` gives the config and three seeded streams — the engine's own rng (the deal),
 * the answers, and `Math.random` of the process for the game's duration (the game's name, anything the engine
 * rolls outside its rng). The same config gives the same trace digest (asserted by the spec), so
 * `replayFuzzGame(config, step)` stands a violation up again with its whole trace.
 *
 * MARSBOT'S TURN resolves synchronously inside the human's answer (the scheduler is disabled outside a running
 * server — `BotTurnScheduler.onBotTurnDue`), so «the bot is on its way» is honestly never true between two answers.
 *
 * NEXT STEP OF STAGE 5 (not here): RELOAD EQUIVALENCE — after an answer, serialize → deserialize the game and hold
 * the loaded table to the SAME question at every seat. `FuzzHooks.afterAnswer` is where that check joins the loop.
 */
import {createHash} from 'node:crypto';
import {AUTOMA_SUPPORTED_BOARDS} from '../../src/common/automa/automaCompatibility';
import {AutomaOptions, DifficultyLevel} from '../../src/common/automa/AutomaTypes';
import {BoardName} from '../../src/common/boards/BoardName';
import {Color} from '../../src/common/Color';
import {causeOf} from '../../src/common/diagnostics/cause';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {unanswerableReason} from '../../src/common/inputs/promptAnswerable';
import {RandomMAOptionType} from '../../src/common/ma/RandomMAOptionType';
import {PlayerInputModel} from '../../src/common/models/PlayerInputModel';
import {Phase} from '../../src/common/Phase';
import {Random, SeededRandom} from '../../src/common/utils/Random';
import {Game} from '../../src/server/Game';
import {GameLoader} from '../../src/server/database/GameLoader';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {PlayerInput} from '../../src/server/PlayerInput';
import {SerializedGame} from '../../src/server/SerializedGame';
import {BotTurnScheduler} from '../../src/server/automa/BotTurnScheduler';
import {IDeferredAction} from '../../src/server/deferredActions/DeferredAction';
import {GiveColonyBonus} from '../../src/server/deferredActions/GiveColonyBonus';
import {ServerDiagSignal, setServerDiagnosticsSink} from '../../src/server/diagnostics/serverDiagnostics';
import {GameOptions} from '../../src/server/game/GameOptions';
import {InputError} from '../../src/server/inputs/InputError';
import {applySeatAnswer} from '../../src/server/inputs/applySeatAnswer';
import {movedFacts, stateLine, tableFacts} from '../../src/server/inputs/tableFacts';
import {tableStandsDead} from '../../src/server/liveness/TableLiveness';
import {unanswerableInput} from '../../src/server/liveness/UnanswerablePrompt';
import {Server} from '../../src/server/models/ServerModel';
import {AppError} from '../../src/server/server/AppError';
import {TestPlayer} from '../TestPlayer';
import {dealFor, modulesOfOptions} from '../testing/autopilotDeal';
import {engineSeatFacts} from './engineSeatFacts';
import {READ_ROUTES, readTable} from './pageReads';
import type {BatchTwin} from './batchTwin';
import type {CampaignResult} from './campaignFuzz';
import type {ShrunkReport} from './shrink';
import {coverageOf, FUZZ_AXES, FuzzAxis, FuzzPlayed, GameContent, nothingPlayed} from './fuzzCoverage';
import {taskFor} from '../../src/client/console/consoleTaskRouter';
import {CellIsPaid, CellReader} from './cellIsPaid';
import {PickIsPaid} from './pickIsPaid';
import {ChipsArePaid, PreviewReader} from './chipsArePaid';
import {PageReader, ShownIsPaid} from './shownIsPaid';
import {cardNamedBy, DEFAULT_KNOBS, FuzzKnobs, MODEL_TYPES, NoLegalAnswer, randomAnswer} from './randomAnswer';

/** The option flags a fuzz game is created with — plain data, so a config prints and replays as JSON. */
export type FuzzGameOptions = Partial<Pick<GameOptions,
  'boardName' | 'corporateEra' | 'promoCardsOption' | 'venusNextExtension' | 'altVenusBoard' | 'coloniesExtension' |
  'preludeExtension' | 'prelude2Expansion' | 'aresExtension' | 'deltaProjectExpansion' | 'turmoilReduxExpansion' |
  'draftVariant' | 'initialDraftVariant' | 'preludeDraftVariant' | 'solarPhaseOption' | 'fastModeOption' |
  'randomMA' | 'shuffleMapOption' | 'showOtherPlayersVP' | 'testMode' |
  'customProjectCards' | 'customCorporationsList' | 'customPreludes'>> & {
  boardName: BoardName;
  automa?: AutomaOptions;
};

/**
 * THE CONFIG SPACE HAS VERSIONS, AND A SEED NAMES A TABLE IN ONE OF THEM. A new option drawn for every seed would turn
 * every seed ever held (the closed finds of `engineFuzz.spec`, the Autopilot's games) into another table, and its replay
 * would judge nothing. So a later version ADDS its draws from a stream of its own, over the same table of version 1.
 *  · 1 — the first one; what a seed means when nobody says otherwise.
 *  · 2 — THE TABLE THE PRODUCT DEALS: what the console's own creator can send (the ledger of its choices —
 *    `fuzzCreator.spec.ts`). Milestones and awards drawn at random and the board's tiles shuffled (both ON by
 *    default there), up to six seats (four beside MarsBot) and never one alone, a rating boost, the live points, the
 *    test switch; no draft before the game, and the Solar Phase with Venus and without MarsBot — never apart.
 *    …and one table in two deals the cards of the scope in turn (`autopilotDeal.ts`), or most of them would wait on
 *    chance: the creator sends such lists in test mode only, and the engine reads them on any table.
 */
export type FuzzSpace = 1 | 2;
export const FUZZ_SPACES: ReadonlyArray<FuzzSpace> = [1, 2];

export type FuzzConfig = {
  /** The one number everything below was derived from (`fuzzConfig`). */
  seed: number;
  /** The version of the config space the seed was read in. */
  space: FuzzSpace;
  /** Answered questions after which the game is left where it stands (a CAP — not a violation by itself). */
  maxSteps: number;
  /** Refusals in a row on ONE question after which «no generated answer is accepted» is called. */
  maxRefusals: number;
  /**
   * The seat's WHOLE view (`Server.getPlayerModel` — what every request of the page builds, three quarters of a
   * step's cost) is built before every `viewEvery`-th answer; before the others only the question's own model
   * (`Server.getWaitingFor`). 1 = always. The view is read-only, so the game is the same either way (asserted).
   */
  viewEvery: number;
  /** Human seats (1–3; version 2: up to 6); MarsBot, when the options carry it, is seated by the engine itself. */
  humans: number;
  /** The rating each human seat starts ahead with (the creator's «TR boost») — none when absent. */
  handicaps?: ReadonlyArray<number>;
  options: FuzzGameOptions;
  /** The engine's own rng seed — a FLOAT in [0, 1) (`SeededRandom` multiplies it up). */
  gameSeed: number;
  /** The answers' stream. */
  answerSeed: number;
  /** `Math.random` of the process while the game runs. */
  processSeed: number;
  knobs: FuzzKnobs;
};

export type TraceStep = {
  step: number;
  seat: Color;
  phase: Phase;
  generation: number;
  type: PlayerInputModel['type'];
  title: string;
  source?: string;
  answer: string;
  outcome: 'accepted' | 'refused' | 'crash';
  error?: string;
  /** The question was an action menu — its source is then what its answer did. */
  menu?: boolean;
};

export type Violation = {
  /** The class: invariant | prompt type | card / source (| the error, for a crash and for what the server said). */
  key: string;
  invariant: string;
  what: string;
  config: FuzzConfig;
  /** The answered-question index the violation was seen at (`replayFuzzGame(config, step)`). */
  step: number;
  seat?: Color;
  promptType?: string;
  title?: string;
  source?: string;
  answer?: InputResponse;
  error?: string;
  stack?: string;
  /** The prompt's wire model (cut) — where the violation is about the question itself. */
  model?: string;
  phase: Phase;
  generation: number;
  /** The last steps before it. */
  trace: Array<TraceStep>;
  /** How many times this class was seen in this game (the first one is kept). */
  count: number;
};

export type FuzzResult = {
  config: FuzzConfig;
  /** Answered questions. */
  steps: number;
  /** …the ones the seat's WHOLE view was built for. */
  views: number;
  /** Turns MarsBot took by itself, paced as the server paces them (none when it plays them inline). */
  botTurns: number;
  refused: number;
  /** How the game was left: over · at the step cap · stopped by a violation it cannot play past. */
  end: 'ended' | 'capped' | 'stuck';
  phase: Phase;
  generation: number;
  phases: Array<Phase>;
  /** sha1 over every attempt (seat, prompt, answer, outcome) and the final table — the determinism witness. */
  digest: string;
  /** Model types answered (nested ones included), accepted answers only. */
  answered: Partial<Record<PlayerInputModel['type'], number>>;
  /** Refusal classes: `type | subject | reason` → count (a generator hole shows here long before it reaches K). */
  refusals: Record<string, number>;
  /** The cards accepted answers NAMED (played from the hand, activated, a standard project) → times. */
  cards: Record<string, number>;
  /** What the game PLAYED, by coverage axis. */
  played: FuzzPlayed;
  violations: Array<Violation>;
  ms: number;
  /** The whole trace — only when asked for (`replayFuzzGame`). */
  trace?: Array<TraceStep>;
  /** The draws of every question, in order — only when asked for (`FuzzHooks.keepTape`). */
  tape?: Array<Array<number>>;
  /** The reload check's own counts — only when it ran (`FuzzHooks.reload`). */
  reload?: ReloadStats;
  /** The reward pages read while a sitting paid, and the numbers of them held to what was paid (`P-shown`). */
  shown?: {looks: number, compared: number};
  /** The placed tiles held to their cell's dossier (`P-cell`). */
  cells?: number;
  /** The cards picked for a gain, held to what their picker said of them (`P-pick`). */
  picks?: number;
  /** The plays and actions whose chips were taken before the press, and those held to what the card paid (`P-chip`). */
  chips?: {looks: number, compared: number, reactions: number};
  /** Loaded copies of some saves the check judged equal, and where — what `judgeReads` reads (`FuzzHooks.snapshots`). */
  snapshots?: Array<{step: number, copy: Game}>;
  /** Reads a page sends (`pageReads.ts`) that were sent to those copies, by route. */
  reads: Record<string, number>;
};

export type FuzzHooks = {
  /** Keep the whole trace in the result (a replay). */
  keepTrace?: boolean;
  /** Play THIS table (a campaign's mission — `campaignFuzz.ts`) instead of making one of `config`. */
  game?: () => IGame;
  /** MarsBot's turns are paced as the server paces them (default: on the tables of version 2 and up). */
  paced?: boolean;
  /**
   * THE DRAWS THE GAME IS PLAYED BY, one list per question answered — `keepTape` records them (`FuzzResult.tape`); with
   * `tape` the game is played by THESE instead, and ends where they end. A draw its list does not have is a 0: the
   * first choice of whatever is asked. What a shrunk case is made of (`shrink.ts`).
   */
  keepTape?: boolean;
  tape?: ReadonlyArray<ReadonlyArray<number>>;
  /** Keep up to so many loaded copies of the saves the reload check judged equal — drawn evenly over the game, and one
   *  more of its opening, where a corporation still owes its first action. */
  snapshots?: number;
  /**
   * Called after every ACCEPTED answer, before the invariants are read — with the game as the answer left it and
   * the index of that answer. The spec's controls plant a defect here (and prove each judge sees it); the reload-
   * equivalence check of the next step joins the loop at this very point.
   */
  afterAnswer?: (game: IGame, step: number) => void;
  /** How a seat's reward page reads before its record (`P-shown`) — the spec's control shows the judge a page that lies. */
  rewardPage?: PageReader;
  /** The preview a composer stands on (`P-chip`) — the spec's control shows the judge chips that lie. */
  preview?: PreviewReader;
  /** The dossier of the cell a tile is about to stand on (`P-cell`). */
  cell?: CellReader;
  /**
   * RELOAD EQUIVALENCE (stage 5, step 2 — «save → load → the SAME question»). After an answer during which the table
   * SAVED, and with nothing moved since that save, the save is loaded into a copy (`Game.deserialize` — the very
   * road a restarted server takes) and every seat of the copy must stand on the question its seat of the live table
   * stands on. `every`: judge one such answer in N (1 — every one).
   */
  reload?: {every: number};
  /**
   * THE WHOLE STATE BEFORE EACH ANSWER, so that a refused one is held to all of it (`I5-state`), beside the facts
   * `I5-atomic` always compares. A copy before every answer costs a game a lot and few answers are refused, so the long
   * run takes it only where a game HAD a refusal, by playing that game again (`judgeRefusals`).
   */
  atomic?: boolean;
};

/** What the reload check did in one game. */
export type ReloadStats = {
  /** Answers during which the table saved. */
  saved: number;
  /** …of them, the ones where the state moved AFTER the last save (an unsaved tail — a reload there goes back, by design). */
  moved: number;
  /** …and the ones a copy was loaded for and held against the live table. */
  judged: number;
  /** …of the `moved` ones: the saves a restart would come back to, loaded and found playable. */
  rolledBack: number;
  /** The saves taken with MarsBot's turn PENDING that were loaded and judged (`playPendingTurns`). */
  pending: number;
};

const TRACE_TAIL = 30;
const SLOW_STEP_MS = 5_000;
/** More turns of MarsBot in a row than its deck has cards: the table is going round on itself. */
const MAX_BOT_TURNS = 100;

/** The answers' generator, its draws kept question by question — or taken from a tape, question by question. */
class TapeRandom extends Random {
  public readonly kept: Array<Array<number>> = [];
  private at = 0;

  public constructor(private readonly source: Random, private readonly tape: ReadonlyArray<ReadonlyArray<number>> | undefined) {
    super();
  }

  /** The next question's draws begin here. */
  public nextQuestion(): void {
    this.kept.push([]);
    this.at = 0;
  }

  public next(): number {
    const question = this.kept.length - 1;
    const drawn = this.tape === undefined ? this.source.next() : this.tape[question]?.[this.at] ?? 0;
    this.at++;
    this.kept[question]?.push(drawn);
    return drawn;
  }
}

/** An integer seed as the FLOAT in [0, 1) `SeededRandom` wants (Knuth's multiplicative hash spreads neighbours). */
function seedFloat(seed: number): number {
  return (Math.imul(seed + 1, 2654435761) >>> 0) / 4294967296;
}

const DIFFICULTIES: ReadonlyArray<DifficultyLevel> = ['easy', 'normal', 'hard', 'brutal'];
const ALL_BOARDS: ReadonlyArray<BoardName> = Object.values(BoardName);

/**
 * THE CONFIG OF SEED `seed` — a random LEGAL table of the product: the in-scope expansions (CLAUDE.md § «Premium-
 * subsystem scope today») under the creator's own dependencies (Turmoil Redux requires Colonies and excludes the
 * classic Turmoil; Prelude 2 requires Prelude — `consoleCreateModel.EXPANSION_REQUIRES`, `Game.newInstance`) and
 * MarsBot's own (`automaCompatibility`: its boards, no Solar Phase).
 */
export function fuzzConfig(seed: number, overrides: Partial<Pick<FuzzConfig, 'space' | 'maxSteps' | 'maxRefusals' | 'viewEvery'>> & {knobs?: Partial<FuzzKnobs>} = {}): FuzzConfig {
  const rng = new SeededRandom(seedFloat(seed));
  const flip = (p: number) => rng.next() < p;
  // Solo against MarsBot is the product's main mode: about half of all games.
  const marsBot = flip(0.75);
  const seats = rng.next();
  let humans = marsBot ? (seats < 0.7 ? 1 : seats < 0.9 ? 2 : 3) : (seats < 0.2 ? 1 : seats < 0.7 ? 2 : 3);
  const boards = marsBot ? AUTOMA_SUPPORTED_BOARDS : ALL_BOARDS;
  const prelude = flip(0.6);
  const venus = flip(0.5);
  const redux = flip(0.4);
  const colonies = redux || flip(0.5);
  const options: FuzzGameOptions = {
    boardName: boards[rng.nextInt(boards.length)],
    corporateEra: flip(0.85),
    promoCardsOption: flip(0.5),
    venusNextExtension: venus,
    altVenusBoard: venus && flip(0.4),
    coloniesExtension: colonies,
    preludeExtension: prelude,
    prelude2Expansion: prelude && flip(0.5),
    aresExtension: flip(0.35),
    deltaProjectExpansion: flip(0.4),
    turmoilReduxExpansion: redux,
    draftVariant: flip(0.5),
    initialDraftVariant: humans > 1 && flip(0.3),
    preludeDraftVariant: humans > 1 && prelude && flip(0.3),
    solarPhaseOption: !marsBot && flip(0.3),
    fastModeOption: flip(0.15),
  };
  if (marsBot) {
    options.automa = {
      difficulty: DIFFICULTIES[rng.nextInt(DIFFICULTIES.length)],
      secondShift: flip(0.6),
      extraCorporations: flip(0.5),
    };
  }
  const space = overrides.space ?? 1;
  let handicaps: ReadonlyArray<number> | undefined;
  if (space >= 2) {
    // (A stream of its own: not one draw of version 1 moves, so the seed stays the table it was, with these on it.)
    const added = new SeededRandom(seedFloat(seed ^ 0x2d2b5e11));
    const addedFlip = (p: number) => added.next() < p;
    options.randomMA = addedFlip(0.65) ? RandomMAOptionType.ALL : RandomMAOptionType.NONE;
    options.shuffleMapOption = addedFlip(0.65);
    options.showOtherPlayersVP = addedFlip(0.3);
    options.testMode = addedFlip(0.08);
    options.initialDraftVariant = false;
    options.preludeDraftVariant = false;
    options.solarPhaseOption = venus && !marsBot;
    if (humans > 1 && addedFlip(0.3)) {
      humans = 2 + added.nextInt(marsBot ? 3 : 5);
    } else if (humans === 1 && !marsBot) {
      humans = 2;
    }
    handicaps = addedFlip(0.15) ? Array.from({length: humans}, () => added.nextInt(11)) : undefined;
    if (addedFlip(0.5)) {
      const dealt = dealFor(seed, modulesOfOptions(options as Record<string, unknown>), options.preludeExtension === true);
      options.customProjectCards = dealt.projects;
      options.customCorporationsList = dealt.corporations;
      options.customPreludes = dealt.preludes;
    }
  }
  // How long a seat keeps acting before it passes shapes the whole game (a short generation barely plays a card, a
  // long one runs the stock dry) — so it is a property of the game, drawn with it.
  const pass = [0.03, 0.06, 0.12, 0.2][rng.nextInt(4)];
  return {
    seed,
    space,
    maxSteps: overrides.maxSteps ?? 4000,
    maxRefusals: overrides.maxRefusals ?? 25,
    viewEvery: overrides.viewEvery ?? 1,
    humans,
    ...(handicaps === undefined ? {} : {handicaps}),
    options,
    gameSeed: rng.next(),
    answerSeed: rng.next(),
    processSeed: rng.next(),
    knobs: {...DEFAULT_KNOBS, pass, ...overrides.knobs},
  };
}

function titleOf(title: PlayerInputModel['title'] | PlayerInput['title'] | undefined): string {
  return title === undefined ? '' : typeof title === 'string' ? title : title.message;
}

/** Numbers and quoted names out of an error line, so one defect is one class. */
function normalize(message: string): string {
  return message.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().slice(0, 140);
}

/** The first frame of a stack inside the engine — `file:function`, no line (a class must survive an edit above it). */
function engineFrame(stack: string | undefined, skip?: RegExp): string | undefined {
  for (const line of (stack ?? '').split('\n')) {
    const at = /at (?:async )?(?:(\S+) \()?.*[\\/]src[\\/](?:server|common)[\\/]([^:)]+)/.exec(line);
    if (at !== null) {
      const file = at[2].replace(/\\/g, '/').replace(/\.ts$/, '');
      const frame = at[1] === undefined ? file : `${file}:${at[1]}`;
      if (skip === undefined || !skip.test(frame)) {
        return frame;
      }
    }
  }
  return undefined;
}

/** The doors every deferral passes — never the one that deferred. */
const DEFER_DOORS = /(^|[.:])(defer|push)$|DeferredActionsQueue/;

type Marked = {
  choiceContext?: {source?: {card?: string, party?: string, resolution?: string, kind?: string, name?: unknown}},
  sourceCard?: string,
  copiedActionSource?: string,
  deckPickPrompt?: {source?: {card?: string, kind?: string}},
  discardPrompt?: {source?: {card?: string, kind?: string}},
  botAttackPrompt?: {source?: {card?: string, kind?: string}},
  bonusActionPrompt?: {source?: string},
  agendaWalkPrompt?: {source?: string},
  deltaBonusPrompt?: {source?: string},
  projection?: {source?: string},
  partyActionPrompt?: {party: string, actionId: string},
  resolutionActionPrompt?: {resolution: string},
  startGamePrompt?: {kind: string},
  venusBonusPrompt?: {kind: string},
  finalGreeneryPrompt?: unknown,
  parliamentPhasePrompt?: {stage: string, early?: boolean},
  chairmanQuestPrompt?: unknown,
  draftPrompt?: {draftType: string},
  votePrompt?: {source: string},
  supportPrompt?: unknown,
  delegatePrompt?: {source: string},
  bannerPrompt?: unknown,
  worldGovernmentPrompt?: {source: string},
  colonyBonusPrompt?: {colonyName: string},
  awardFundingPrompt?: unknown,
  externalDrawPrompt?: unknown,
  placementOrderPrompt?: {source: string},
  tableTargetPrompt?: unknown,
  buyMode?: boolean,
  patentSale?: unknown,
};

/**
 * WHO ASKS — the card / the system behind a prompt, read off the model's own STRUCTURAL markers (never its title's
 * translation): the class key's third part. `undefined` when the model carries no such marker — the fuzz then names
 * the card the last answer played, else the title's template (which the server never rewrites).
 */
export function sourceOf(model: PlayerInputModel): string | undefined {
  const m = model as unknown as Marked;
  const context = m.choiceContext?.source;
  const card = context?.card ?? m.sourceCard ?? m.deckPickPrompt?.source?.card ?? m.discardPrompt?.source?.card ??
    m.botAttackPrompt?.source?.card ?? m.agendaWalkPrompt?.source ?? m.bonusActionPrompt?.source ??
    m.placementOrderPrompt?.source ?? m.projection?.source ?? m.deltaBonusPrompt?.source ?? m.copiedActionSource;
  if (typeof card === 'string') {
    return card;
  }
  if (context?.resolution !== undefined) {
    return `resolution:${context.resolution}`;
  }
  if (context?.party !== undefined) {
    return `party:${context.party}`;
  }
  if (m.partyActionPrompt !== undefined) {
    return `party-action:${m.partyActionPrompt.party}`;
  }
  if (m.resolutionActionPrompt !== undefined) {
    return `resolution-action:${m.resolutionActionPrompt.resolution}`;
  }
  if (m.startGamePrompt !== undefined) {
    return `start:${m.startGamePrompt.kind}`;
  }
  if (model.type === 'initialCards') {
    return 'start:initialCards';
  }
  if (m.parliamentPhasePrompt !== undefined) {
    return `sitting:${m.parliamentPhasePrompt.stage}${m.parliamentPhasePrompt.early === true ? ':early' : ''}`;
  }
  if (m.draftPrompt !== undefined) {
    return `draft:${m.draftPrompt.draftType}`;
  }
  if (m.votePrompt !== undefined) {
    return `vote:${m.votePrompt.source}`;
  }
  if (m.delegatePrompt !== undefined) {
    return `delegate:${m.delegatePrompt.source}`;
  }
  if (m.worldGovernmentPrompt !== undefined) {
    return `world-government:${m.worldGovernmentPrompt.source}`;
  }
  if (m.colonyBonusPrompt !== undefined) {
    return `colony-bonus:${m.colonyBonusPrompt.colonyName}`;
  }
  const flags: Array<[unknown, string]> = [
    [m.venusBonusPrompt, 'venus-bonus'], [m.finalGreeneryPrompt, 'final-greenery'], [m.chairmanQuestPrompt, 'chairman-quest'],
    [m.supportPrompt, 'support-area'], [m.bannerPrompt, 'banner'], [m.awardFundingPrompt, 'award-funding'],
    [m.externalDrawPrompt, 'external-draw'], [m.tableTargetPrompt, 'table-target'], [m.patentSale, 'patent-sale'],
    [m.deckPickPrompt, 'deck-pick'], [m.discardPrompt, 'discard'], [m.botAttackPrompt, 'bot-attack'],
    [m.buyMode === true ? true : undefined, 'buy'],
  ];
  for (const [marker, name] of flags) {
    if (marker !== undefined) {
      return name;
    }
  }
  if (context?.kind !== undefined) {
    return typeof context.name === 'string' ? `${context.kind}:${context.name}` : context.kind;
  }
  if (model.type === 'or' && model.options.some((option) => option.type === 'option' && option.warnings?.includes('pass') === true)) {
    return 'action-menu';
  }
  return undefined;
}

type QueueWatch = {
  /** The questions that carry the drain's continuation. */
  raisedByQueue: WeakSet<PlayerInput>;
  /** Who deferred this action — the first frame of the engine past the deferral's own doors. */
  deferredBy: (action: IDeferredAction | undefined) => string | undefined;
};

/**
 * THE QUEUE'S OWN QUESTIONS. A question raised while the deferred queue runs an action (`DeferredActionsQueue.run`)
 * carries the drain's continuation: answering it resumes the queue. So does a question raised while a
 * `GiveColonyBonus` has not yet handed back — the one action the queue itself runs by a door of its own: it asks its
 * recipients one after another from the previous answer's callback, outside `run`, and resumes the drain when the
 * last one answered. (Only that action: an open action of any kind would also mark the root questions asked after a
 * question of the queue was dropped unanswered, and the judge would go blind.)
 *
 * The engine keeps no such mark, so the fuzz watches the doors — the queue's `run` / `push` and each seat's
 * `setWaitingFor` — on THIS game's own objects. Nothing of the engine is changed, and nothing it does is altered.
 */
function watchQueue(game: IGame): QueueWatch {
  const raisedByQueue = new WeakSet<PlayerInput>();
  const born = new WeakMap<IDeferredAction, Error>();
  const open = new Set<IDeferredAction>();
  let depth = 0;
  const queue = game.deferredActions as unknown as {
    run: (action: IDeferredAction, cb: () => void) => void,
    push: (action: IDeferredAction) => void,
  };
  const run = queue.run.bind(game.deferredActions);
  queue.run = (action, cb) => {
    if (action instanceof GiveColonyBonus) {
      open.add(action);
    }
    depth++;
    try {
      run(action, () => {
        open.delete(action);
        cb();
      });
    } catch (err) {
      open.delete(action);
      throw err;
    } finally {
      depth--;
    }
  };
  const push = queue.push.bind(game.deferredActions);
  queue.push = (action) => {
    // (The stack is captured, not rendered: its text is asked for only when a violation names the action.)
    born.set(action, new Error('deferred here'));
    push(action);
  };
  for (const player of game.players) {
    const setWaitingFor = player.setWaitingFor.bind(player);
    player.setWaitingFor = (input, cb) => {
      setWaitingFor(input, cb);
      if (depth > 0 || open.size > 0) {
        raisedByQueue.add(input);
      }
    };
  }
  return {
    raisedByQueue,
    deferredBy: (action) => action === undefined ? undefined : engineFrame(born.get(action)?.stack, DEFER_DOORS),
  };
}

const HUMAN_COLORS: ReadonlyArray<Color> = ['blue', 'red', 'green', 'yellow', 'black', 'purple'];

/** The table of `config`, its opening asked — what every game of it starts from (`runFuzzGame`, the wired table's — `wireTable.ts`). */
export function newGame(config: FuzzConfig): IGame {
  const humans = HUMAN_COLORS.slice(0, config.humans).map((color, i) => new TestPlayer(color, {name: `fuzz${i + 1}`}));
  config.handicaps?.forEach((handicap, i) => {
    humans[i].handicap = handicap;
  });
  // (A copy: `Game.newInstance` writes `expansions` into the object it is given, and the config must replay as is.)
  const options: Partial<GameOptions> = {...config.options, ...(config.options.automa !== undefined ? {automa: {...config.options.automa}} : {})};
  return Game.newInstance('game-fuzz', humans, humans[0], 'spectator-fuzz', options, config.gameSeed);
}

/**
 * ONE GAME of `config`, played to its end, its step cap, or a violation it cannot play past. Never throws.
 */
/*
 * ── RELOAD EQUIVALENCE ────────────────────────────────────────────────────────────────────────────────────────────
 *
 * The deferred queue is never serialized, and a prompt is not either: what a loaded game ASKS is re-derived from its
 * phase by `Game.deserialize`'s own resolvers. So a save taken with work still queued, or in a state no resolver
 * knows, comes back asking something else — or nobody. The player sees it as «I reloaded and the game is somewhere
 * else»; the page as a question that is not the one it was serving.
 *
 * WHEN IT IS JUDGED: only at a SAVE (a reload restores the last save, never the live state — an action the engine
 * does not persist, the first of a turn's two with undo off, is lost by design), and only when NOTHING MOVED since
 * that save in the same answer (the save is then the live state, and its load must ask the live question).
 */
// The state as a save holds it (`stateLine`) and what a refused answer may not have touched (`tableFacts` /
// `movedFacts`) are the SERVER's own definitions since 2026-12-03 — its answer rollback decides «did this answer change
// the table?» by the same facts the fuzz judges (`src/server/inputs/tableFacts.ts`). Re-exported: the fuzz's specs and
// tools read them from here.
export {movedFacts, stateLine, tableFacts};

/** One seat's standing question as a reload must give it back: the wire model, without the number a process deals. */
export function questionLine(player: IPlayer): string {
  const input = player.getWaitingFor();
  if (input === undefined) {
    return '(nothing)';
  }
  return JSON.stringify(Server.getWaitingFor(player, input), (key, value: unknown) => {
    // (`warnings` are the marks of a card's last PLAY evaluation, written onto the card object — and a seat's view
    // makes hypothetical ones (a law's discount, a staged play). What a model carries of them is the HISTORY of the
    // process's evaluations, which a loaded process does not share: read apart, never as a reload's defect. The one
    // road by which they reached another QUESTION — a discarded card shuffled back — is closed in `Deck.discard`.)
    if (key === 'promptId' || key === 'warnings') {
      return undefined;
    }
    // (A forecast fact without a fixed id is numbered by a counter of the PROCESS — `effectForecastPreviews.baseFact`:
    // two builds of one model never agree on it, loaded or not.)
    return key === 'id' && typeof value === 'string' ? value.replace(/-[0-9]+(#once)?$/, '-N$1') : value;
  });
}

/** `type «title»` of a question line (the class key). */
function questionHead(line: string): string {
  if (line === '(nothing)') {
    return line;
  }
  const model = JSON.parse(line) as {type?: string, title?: string | {message?: string}};
  return `${model.type ?? '?'} «${titleOf(model.title as never)}»`;
}

/** Where two question lines first part: a short path (the class key) and what each side holds there. */
export function firstDifference(a: unknown, b: unknown, at = ''): {path: string, live: string, loaded: string} | undefined {
  if (a === b) {
    return undefined;
  }
  const here = () => ({path: at === '' ? '(root)' : at, live: JSON.stringify(a)?.slice(0, 200) ?? 'undefined', loaded: JSON.stringify(b)?.slice(0, 200) ?? 'undefined'});
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
    return here();
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) {
    return {...here(), path: `${at}.length`};
  }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const found = firstDifference((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], Array.isArray(a) ? `${at}[]` : `${at}.${key}`);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

/**
 * THE SAVE, LOADED — a copy of the table built from `saved` the way a restarted server builds it. The copy must not
 * reach the live game: it saves nowhere and announces nothing, and what its resolvers draw from `Math.random` is
 * its own stream (the live game's stays where it was — the determinism of the run is held by the spec).
 */
function loadedCopy(saved: SerializedGame): Game {
  const proto = Game.prototype as unknown as {save: () => void, notifyStateChange: () => void};
  const real = {save: proto.save, notify: proto.notifyStateChange, random: Math.random};
  const own = new SeededRandom(0.5);
  proto.save = () => {};
  proto.notifyStateChange = () => {};
  Math.random = () => own.next();
  try {
    return BotTurnScheduler.getInstance().unpacedForTesting(() => Game.deserialize(saved));
  } finally {
    proto.save = real.save;
    proto.notifyStateChange = real.notify;
    Math.random = real.random;
  }
}

export function runFuzzGame(config: FuzzConfig, hooks: FuzzHooks = {}): FuzzResult {
  const keepTrace = hooks.keepTrace === true;
  const started = Date.now();
  const rng = new TapeRandom(new SeededRandom(config.answerSeed), hooks.tape);
  const maxSteps = hooks.tape === undefined ? config.maxSteps : Math.min(config.maxSteps, hooks.tape.length);
  const processRng = new SeededRandom(config.processSeed);

  const content = new GameContent();
  const result: FuzzResult = {
    config, steps: 0, views: 0, botTurns: 0, refused: 0, end: 'capped', played: nothingPlayed(), reads: {}, phase: Phase.RESEARCH, generation: 0, phases: [], digest: '',
    answered: {}, refusals: {}, cards: {}, violations: [], ms: 0, ...(keepTrace ? {trace: []} : {}),
  };
  const digest = createHash('sha1');
  let unwatchSaves: () => void = () => {};
  // MARSBOT IS PACED AS THE SERVER PACES IT on the product's tables; version 1 plays its turns inline, as it always did.
  const paced = (hooks.paced ?? config.space >= 2) && config.options.automa !== undefined ? BotTurnScheduler.getInstance() : undefined;
  const tail: Array<TraceStep> = [];
  const byKey = new Map<string, Violation>();
  let game: IGame | undefined;
  // The card the last accepted answer named (played / activated) — the subject of the unmarked questions it raises.
  let lastCard: string | undefined;

  const violate = (invariant: string, keyParts: ReadonlyArray<string | undefined>, what: string, extra: Partial<Violation> = {}) => {
    const key = [invariant, ...keyParts.map((part) => part ?? '-')].join('|');
    const known = byKey.get(key);
    if (known !== undefined) {
      known.count++;
      return;
    }
    const violation: Violation = {
      key, invariant, what, config, step: result.steps,
      phase: game?.phase ?? Phase.RESEARCH, generation: game?.generation ?? 0,
      trace: [...tail], count: 1, ...extra,
    };
    byKey.set(key, violation);
    result.violations.push(violation);
  };

  // What the server SAYS while it answers (`reportServerError`), and what it warns of, is collected — the console
  // of a fuzz would otherwise be megabytes of the engine's own remarks.
  const said: Array<ServerDiagSignal> = [];
  const overwritten: Array<string> = [];
  const real = {random: Math.random, log: console.log, warn: console.warn, error: console.error, info: console.info};
  const hear = (...args: Array<unknown>) => {
    const line = String(args[0]);
    if (line.startsWith('Overwriting waitingFor')) {
      overwritten.push(line);
    }
  };
  if (paced !== undefined) {
    paced.resetForTesting();
    // (No timer ever fires: the loop takes each turn itself. Nobody is connected, so nothing waits for an ack.)
    paced.configureForTesting({setTimer: () => 0 as unknown as ReturnType<typeof setTimeout>, clearTimer: () => {}, connectedProvider: () => new Set()});
    paced.enableForTesting();
  }
  Math.random = () => processRng.next();
  console.log = console.info = () => {};
  console.warn = console.error = hear;
  setServerDiagnosticsSink((signal) => said.push(signal));

  /** What the server said / overwrote since the last look, as violations of the prompt it was answering. */
  const hearServer = (type: string | undefined, source: string | undefined) => {
    for (const signal of said.splice(0)) {
      // AN INTEGRITY LINE (`[illegal-state] …` — `reportServerIntegrity`) is filed by its CAUSE CLASS, the key the hub
      // fingerprints it by: its amounts, its game and its save are the occurrence's words, never a class.
      const cause = causeOf(signal.text, signal.level);
      if (cause !== undefined) {
        const line = signal.text.split('\n')[0];
        violate('S', [type, source, cause.cls], `the server said «${cause.cls}» — ${line}`, {error: line, stack: signal.text});
        continue;
      }
      const head = /^\[[^\]]*\] ([^:]*): (.*)$/m.exec(signal.text);
      const what = head === null ? signal.text.split('\n')[0] : head[1];
      const message = head === null ? '' : normalize(head[2]);
      violate('S', [type, source, `${what}: ${message}`], `the server said «${what}» — ${message}`,
        {error: signal.text.split('\n')[0], stack: signal.stack});
    }
    for (const line of overwritten.splice(0)) {
      violate('W', [normalize(line), source], `a standing question was written over — ${line}`);
    }
  };

  try {
    try {
      game = hooks.game === undefined ? newGame(config) : hooks.game();
    } catch (err) {
      const error = err as Error;
      violate('SETUP', [normalize(error.message)], `a legal config could not create a game — ${error.message}`, {error: error.message, stack: error.stack});
      result.end = 'stuck';
      return result;
    }
    const table = game;
    // (Drawn from a stream of its own: the game's draws stay where they were.)
    const snapshotRng = new SeededRandom(seedFloat(config.seed ^ 0x2f71c3a5));
    let snapshotsSeen = 0;
    let openingSnapshot: {step: number, copy: Game} | undefined;
    const keepSnapshot = (copy: Game) => {
      const most = hooks.snapshots ?? 0;
      if (most <= 0) {
        return;
      }
      result.snapshots ??= [];
      const snapshot = {step: result.steps - 1, copy};
      // (THE OPENING's OWN, once and beside the rest: a corporation's first action is owed only there.)
      if (openingSnapshot === undefined && copy.players.some((player) => player.pendingInitialActions.length > 0)) {
        openingSnapshot = snapshot;
        result.snapshots.push(snapshot);
        return;
      }
      if (result.snapshots.filter((kept) => kept !== openingSnapshot).length < most) {
        result.snapshots.push(snapshot);
      } else {
        // (Every copy of the game is as likely as any other to be kept, however long the game goes.)
        const at = snapshotRng.nextInt(++snapshotsSeen);
        const kept = result.snapshots.filter((one) => one !== openingSnapshot)[at];
        if (kept !== undefined) {
          result.snapshots[result.snapshots.indexOf(kept)] = snapshot;
        }
        return;
      }
      snapshotsSeen++;
    };
    const {raisedByQueue, deferredBy} = watchQueue(table);
    // THE TABLE'S SAVES (reload equivalence): the last save of the answer in flight, as the database got it.
    let savedInAnswer: string | undefined;
    let savesJudged = 0;
    // …and the last one taken with MarsBot's turn pending, whole: it is judged by its own road (`playPendingTurns`).
    let pendingSave: string | undefined;
    let pendingJudged = 0;
    // …and, of one save in four, the last one WHOLE: where the engine goes on after it, a restart comes back to it.
    let rolledBack: string | undefined;
    let savesSeen = 0;
    const reload: ReloadStats | undefined = hooks.reload === undefined ? undefined : {saved: 0, moved: 0, judged: 0, pending: 0, rolledBack: 0};
    if (reload !== undefined) {
      result.reload = reload;
      // (Read where a save REACHES the database — `Game.save` may decline one, and a save not taken is not judged.)
      const loader = GameLoader.getInstance();
      const persist = loader.saveGame.bind(loader);
      loader.saveGame = (saved: IGame) => {
        if (saved === table) {
          const serialized = table.serialize();
          savedInAnswer = stateLine(serialized);
          pendingSave = table.automa?.pendingTurn === true ? JSON.stringify(serialized) : undefined;
          rolledBack = pendingSave === undefined && savesSeen++ % 4 === 0 ? JSON.stringify(serialized) : undefined;
        }
        return persist(saved);
      };
      unwatchSaves = () => {
        loader.saveGame = persist;
      };
    }
    hearServer('setup', 'setup');
    const phases = new Set<Phase>();
    // (A function, so the compiler does not carry one look at the phase across an answer that moves it.)
    const isOver = () => table.phase === Phase.END;

    /**
     * AFTER EVERY ANSWER — and after every turn MarsBot takes by itself: the invariants. `by` is what moved the table
     * last (a violation is told of it); `saved` — the last save it made.
     */
    const shown = new ShownIsPaid(hooks.rewardPage);
    const chips = new ChipsArePaid(hooks.preview);
    const picks = new PickIsPaid();
    const cells = new CellIsPaid(hooks.cell, picks.told);
    const judgeTable = ({player, type, title, subject, answer}: {player: IPlayer, type: string, title: string, subject: string, answer?: InputResponse}, saved: string | undefined) => {
      hearServer(type, subject);
      const over = isOver();
      const seats = table.players.filter((seat) => seat.getWaitingFor() !== undefined);
      // I1 — somebody is asked, or the bot is on its way (its scheduler's own word), or the game is over.
      if (tableStandsDead(table)) {
        violate('I1', [type, subject], `the table stands dead after this answer — phase ${table.phase}, generation ${table.generation}, ` +
          `active: ${table.activePlayer.isMarsBot ? 'MarsBot' : 'a player'}, deferred: ${table.deferredActions.length}`,
        {seat: player.color, promptType: type, title, source: subject, answer});
      } else if (!over && seats.length > 0 && seats.every((seat) => seat.getWaitingFor()?.optional === true)) {
        violate('I1-optional', [type, subject], 'only optional questions stand — nobody is asked for the table to go on',
          {seat: player.color, promptType: type, title, source: subject, answer});
      }
      // P-shown — WHAT A SEAT'S REWARD PAGE SHOWED IS WHAT THE SITTING PAID IT (`shownIsPaid.ts`): the client's own readings.
      for (const finding of shown.judge(table)) {
        violate('P-shown', finding.parts, finding.what, {seat: finding.seat, promptType: type, title, source: subject, answer});
      }
      result.shown = {looks: shown.looks, compared: shown.compared};
      // P-chip — WHAT A CARD'S CHIPS SAID IS WHAT ITS PLAY OR ACTION PAID, by the event stream (`chipsArePaid.ts`).
      for (const finding of chips.judge(table)) {
        violate(finding.invariant, finding.parts, finding.what, {seat: finding.seat, promptType: type, title, source: subject, answer});
      }
      // P-pick — WHAT A PICKER SAID OF THE CARD PICKED IS WHAT IT GOT AND PAID (`pickIsPaid.ts`; before the cells, which leave its word to it).
      for (const finding of picks.judge(table)) {
        violate('P-pick', finding.parts, finding.what, {seat: finding.seat, promptType: type, title, source: subject, answer});
      }
      result.picks = picks.compared;
      // P-cell — WHAT THE CELL'S DOSSIER SAID IS WHAT THE TILE PAID, every seat (`cellIsPaid.ts`).
      for (const finding of cells.judge(table)) {
        violate('P-cell', finding.parts, finding.what, {seat: finding.seat, promptType: type, title, source: subject, answer});
      }
      result.cells = cells.compared;
      result.chips = {looks: chips.looks, compared: chips.compared, reactions: chips.reactions};
      // I2 — no seat holds a question nobody can answer; and MarsBot, whom no page serves, is asked nothing.
      for (const seat of seats) {
        const input = seat.getWaitingFor() as PlayerInput;
        const why = unanswerableInput(input);
        if (why !== undefined) {
          violate('I2', [input.type, titleOf(input.title), subject], `a seat holds a question nobody can answer — ${why}`,
            {seat: seat.color, promptType: input.type, title: titleOf(input.title), source: subject, answer});
        }
        // I2-end — NOTHING IS ASKED AFTER THE END: no page serves a finished game (the transport is over with it), and
        // the answer's save would write the game back as a running one (`markFinished` is the last word on its rows).
        if (over) {
          violate('I2-end', [input.type, titleOf(input.title)], `a seat is asked a question in a finished game — ${input.type} «${titleOf(input.title)}»`,
            {seat: seat.color, promptType: input.type, title: titleOf(input.title), source: subject, answer});
        }
        if (seat.isMarsBot && !over) {
          violate('I2-bot', [input.type, titleOf(input.title), subject], 'MarsBot is asked a question — no page will ever answer it',
            {seat: seat.color, promptType: input.type, title: titleOf(input.title), source: subject, answer});
        }
        // C — A QUESTION OF A PHASE STANDS UNDER NO CHAIN OF ANOTHER SEAT (`Player.setPhaseQuestion`): the research buy
        // and a draft pick are asked by the PHASE. Asked inside the action that ended the generation before them
        // (MarsBot's last turn draining its tail), they captured that action's journal chain: the seat's payment was
        // recorded in the bot's turn, and the turn's correlation stayed open for the whole draft.
        const phaseQuestion = (table.phase === Phase.RESEARCH && (input as {deckPickPrompt?: {mode?: string}}).deckPickPrompt?.mode === 'buy') ||
          (input as {draftPrompt?: unknown}).draftPrompt !== undefined;
        const chain = phaseQuestion ? seat.openWaitingForCorrelation() : undefined;
        const chainOf = chain === undefined ? undefined : table.events.events.find((event) => event.id === chain);
        if (chainOf !== undefined && chainOf.player !== undefined && chainOf.player !== seat.color) {
          violate('C-phase', [input.type, table.phase, chainOf.category ?? chainOf.type], `a question of the ${table.phase} phase stands under another seat's chain — ` +
            `${chainOf.category ?? chainOf.type} of ${chainOf.player}: its answer would be recorded there, and that chain stays open meanwhile`,
          {seat: seat.color, promptType: input.type, title: titleOf(input.title), source: subject, answer});
        }
      }
      // I3 — nothing is queued unless a standing question is the queue's own (its answer resumes the drain).
      // (THE RESEARCH PHASE DRAINS PER SEAT — `Game.playerIsFinishedWithResearchPhase` → `runAllFor`: a seat still
      // IN that phase runs its own queue on its way out of it, whatever it is asked meanwhile. Work queued for such a
      // seat — the setup's colony removal, MarsBot's research step waking its Arctic Algae — is OWED, not left; work
      // queued for a seat that is done, or for the bot, has nobody to run it.)
      const owedOnTheWayOut = (seat: IPlayer) => !over && table.phase === Phase.RESEARCH && !seat.isMarsBot && !table.hasResearched(seat);
      const left = table.players.flatMap((seat) => owedOnTheWayOut(seat) ? [] : table.deferredActions.queuedFor(seat));
      const queued = left.length;
      if (queued > 0 && (over || !seats.some((seat) => raisedByQueue.has(seat.getWaitingFor() as PlayerInput)))) {
        const next = left[0];
        // WHAT is left: the action, whose it is, and who deferred it (a `SimpleDeferredAction` alone names nothing).
        const by = deferredBy(next) ?? 'setup';
        const what = `${next?.constructor.name}@${next?.player.isMarsBot === true ? 'MarsBot' : 'seat'}`;
        const standingNow = seats.map((seat) => `${seat.getWaitingFor()?.type} «${titleOf(seat.getWaitingFor()?.title)}»`).join(', ') || 'nobody';
        // (Work left behind a FINISHED game is no property of the answer that happened to end it: its class is the
        // work itself. Work left under a standing question is the answer's — the prompt and its subject name it.)
        violate(over ? 'I3-end' : 'I3', over ? [what, by] : [type, subject, what, by],
          `${queued} deferred action(s) stand queued (next: ${what}, deferred by ${by}) and ${over ? 'the game is over' : `no standing question is the queue's own — standing: ${standingNow}`}`,
          {seat: player.color, promptType: type, title, source: subject, answer});
      }
      // R — RELOAD EQUIVALENCE: the save this answer made, loaded, asks every seat what the live table asks it.
      if (reload !== undefined && saved !== undefined && !over && table.automa?.pendingTurn !== true) {
        reload.saved++;
        const standing = table.serialize();
        if (saved !== stateLine(standing)) {
          // (The engine went on after its last save — a reload goes back to the save, by design. And that save
          // ALONE has to be a table somebody can play: one in four of them is loaded and looked at.)
          reload.moved++;
          if (rolledBack !== undefined) {
            reload.rolledBack++;
            // (Named by the SAVE's phase: the live table has gone on from it.)
            const kept = JSON.parse(rolledBack) as SerializedGame;
            const of = `the save was taken in phase ${kept.phase}${kept.parliament?.phase === undefined ? '' : ', the sitting in progress'}` +
              `${kept.parliament?.sittingAcks === undefined ? '' : `, its sitting's record ${JSON.stringify(kept.parliament.sittingAcks)}`}`;
            try {
              const copy = loadedCopy(kept);
              const asked = copy.players.filter((seat) => seat.getWaitingFor() !== undefined);
              const why = tableStandsDead(copy, false) ? 'nobody is asked and nothing is on its way' :
                asked.map((seat) => unanswerableInput(seat.getWaitingFor() as PlayerInput)).find((reason) => reason !== undefined);
              if (why !== undefined) {
                violate('R-alive', [kept.phase, asked.map((seat) => questionHead(questionLine(seat))).join(', ') || 'nobody'],
                  `the save a restart comes back to is a table nobody can play — ${why}; loaded: phase ${copy.phase}, generation ${copy.generation}; ${of}`,
                  {seat: player.color, promptType: type, title, source: subject, answer});
              }
            } catch (err) {
              const error = err as Error;
              violate('R-load', [kept.phase, 'rolled back', `${error.name}: ${normalize(error.message)}`, engineFrame(error.stack)],
                `the save a restart comes back to could not be loaded — ${error.name}: ${error.message}; ${of}`,
                {seat: player.color, promptType: type, title, source: subject, answer, error: error.message, stack: error.stack});
            }
          }
        } else if (savesJudged++ % Math.max(1, hooks.reload?.every ?? 1) === 0) {
          reload.judged++;
          let copy: Game | undefined;
          try {
            // (Nothing moved since the save, so what stands IS the save — with the number and the clocks it carries.)
            copy = loadedCopy(JSON.parse(JSON.stringify(standing)) as SerializedGame);
          } catch (err) {
            const error = err as Error;
            violate('R-load', [table.phase, `${error.name}: ${normalize(error.message)}`, engineFrame(error.stack)],
              `the save this answer made could not be loaded — ${error.name}: ${error.message}`,
              {seat: player.color, promptType: type, title, source: subject, answer, error: error.message, stack: error.stack});
          }
          hearServer('reload', subject);
          const before = result.violations.length;
          // …and THE SAVE, LOADED AND SAVED AGAIN, IS THE SAME SAVE — what a load loses, or writes, without changing a
          // question. (`gameAge` is the table's change-detector: the menu a load asks again bumps it, as every menu
          // does — `Player.takeAction` — so the pages that were open before the restart read the table anew.)
          const again = copy === undefined ? saved : stateLine({...copy.serialize(), gameAge: standing.gameAge});
          if (again !== saved) {
            const where = firstDifference(JSON.parse(saved), JSON.parse(again));
            violate('R-save', [table.phase, where?.path], `the save, loaded and saved again, is another save — it parts at «${where?.path}»: saved ${where?.live}, saved again ${where?.loaded}`,
              {seat: player.color, promptType: type, title, source: subject, answer});
          }
          for (const seat of copy === undefined ? [] : table.players) {
            const twin = copy?.players.find((candidate) => candidate.id === seat.id);
            const live = questionLine(seat);
            const loaded = twin === undefined ? '(no such seat)' : questionLine(twin);
            if (live === loaded) {
              continue;
            }
            const heads = [questionHead(live), loaded === '(no such seat)' ? loaded : questionHead(loaded)];
            const where = heads[0] === heads[1] ? firstDifference(JSON.parse(live), JSON.parse(loaded)) : undefined;
            violate(heads[0] === heads[1] ? 'R-model' : 'R', [table.phase, seat.isMarsBot ? 'MarsBot' : 'seat', heads[0], heads[0] === heads[1] ? where?.path : heads[1]],
              heads[0] === heads[1] ?
                `the save, loaded, asks the same question with another body — ${heads[0]} parts at «${where?.path}»: live ${where?.live}, loaded ${where?.loaded}` :
                `the save, loaded, asks ${seat.isMarsBot ? 'MarsBot' : 'the seat'} ${heads[1]} where the live table asks ${heads[0]}`,
              {seat: seat.color, promptType: type, title, source: subject, answer, model: `LIVE ${live.slice(0, 1800)}\nLOADED ${loaded.slice(0, 1800)}`});
          }
          if (copy !== undefined && result.violations.length === before) {
            keepSnapshot(copy);
          }
        }
      }
    };

    /**
     * MARSBOT'S TURN, PACED — as the server plays it (`BotTurnScheduler`): the answer before it returns with the turn
     * PENDING and saved so, and the turn is taken later, by its timer. The suite's engine takes it inline, inside the
     * answer: until 2026-11-30 no fuzz game had ever stood with a turn pending, and no save of one was ever loaded.
     * A PENDING SAVE, LOADED, TAKES THE TURN AT ONCE (`Game.resolveBotTurnOnLoad`): once the live turns are taken too,
     * both tables ask the same.
     */
    const playPendingTurns = () => {
      let first: {copy: Game, saved: string} | undefined;
      let turns = 0;
      const bot = table.players.find((seat) => seat.isMarsBot);
      while (paced !== undefined && bot !== undefined && paced.hasSessionForTesting(table.id) && !isOver()) {
        if (reload !== undefined && pendingSave !== undefined && first === undefined && pendingJudged++ % Math.max(1, hooks.reload?.every ?? 1) === 0) {
          first = loadPending(pendingSave, bot);
        }
        pendingSave = undefined;
        if (++turns > MAX_BOT_TURNS) {
          violate('I1-bot', [table.phase], `MarsBot took ${MAX_BOT_TURNS} turns in a row and another is pending — phase ${table.phase}, generation ${table.generation}`);
          break;
        }
        savedInAnswer = undefined;
        if (!paced.resolveDueForTesting(table) || (paced.hasSessionForTesting(table.id) && table.automa?.pendingTurn !== true)) {
          violate('I1-bot', [table.phase, 'session'], `a session of MarsBot's turn stands with no turn pending — phase ${table.phase}, generation ${table.generation}`);
          break;
        }
        result.botTurns++;
        content.look(table);
        const saved = savedInAnswer;
        savedInAnswer = undefined;
        judgeTable({player: bot, type: 'bot-turn', title: '', subject: 'MarsBot turn'}, saved);
      }
      if (first !== undefined && !isOver()) {
        reload!.pending++;
        for (const seat of table.players) {
          const twin = first.copy.players.find((candidate) => candidate.id === seat.id);
          const live = questionLine(seat);
          const loaded = twin === undefined ? '(no such seat)' : questionLine(twin);
          if (live !== loaded) {
            const heads = [questionHead(live), loaded === '(no such seat)' ? loaded : questionHead(loaded)];
            const where = heads[0] === heads[1] ? firstDifference(JSON.parse(live), JSON.parse(loaded)) : undefined;
            violate('R-pending', [table.phase, seat.isMarsBot ? 'MarsBot' : 'seat', heads[0], heads[0] === heads[1] ? where?.path : heads[1]],
              `a save taken with MarsBot's turn pending, loaded, asks ${heads[1]} where the live table asks ${heads[0]} once the turn is taken${where === undefined ? '' : ` — they part at «${where.path}»: live ${where.live}, loaded ${where.loaded}`}`,
              {seat: seat.color, model: `LIVE ${live.slice(0, 1800)}\nLOADED ${loaded.slice(0, 1800)}`});
          }
        }
      }
    };
    const loadPending = (saved: string, bot: IPlayer): {copy: Game, saved: string} | undefined => {
      try {
        return {copy: loadedCopy(JSON.parse(saved) as SerializedGame), saved};
      } catch (err) {
        const error = err as Error;
        violate('R-load', [table.phase, 'pending', `${error.name}: ${normalize(error.message)}`, engineFrame(error.stack)],
          `a save taken with MarsBot's turn pending could not be loaded — ${error.name}: ${error.message}`,
          {seat: bot.color, error: error.message, stack: error.stack});
        return undefined;
      }
    };
    playPendingTurns();

    while (result.steps < maxSteps) {
      rng.nextQuestion();
      phases.add(table.phase);
      if (isOver()) {
        break;
      }
      // ── WHO IS ASKED ────────────────────────────────────────────────────────────────────────────────────────────
      const asked = table.players.filter((player) => player.getWaitingFor() !== undefined);
      const humans = asked.filter((player) => !player.isMarsBot);
      if (humans.length === 0) {
        // (Reported by I1 / I2 below on the step that left the table so; here the game simply cannot go on.)
        if (result.steps === 0) {
          violate('I1', ['setup', table.phase], `the table asks nobody at its very start — phase ${table.phase}`);
        }
        result.end = 'stuck';
        break;
      }
      const optional = humans.filter((player) => player.getWaitingFor()?.optional === true);
      const mandatory = humans.filter((player) => !optional.includes(player));
      // An optional question (the draft's re-pick, a sitting's early close) is a legal answer too — taken sometimes.
      const pool = mandatory.length === 0 || (optional.length > 0 && rng.next() < 0.1) ? optional : mandatory;
      const player = pool[rng.nextInt(pool.length)];
      const standing = player.getWaitingFor() as PlayerInput;

      // ── THE WIRE MODEL — the whole view the seat's page gets, built the way the route builds it ──────────────────
      let model: PlayerInputModel | undefined;
      try {
        if (result.steps % Math.max(1, config.viewEvery) === 0) {
          const view = Server.getPlayerModel(player);
          model = view.waitingFor;
          result.views++;
          // P-home — THE CONSOLE KNOWS A SCREEN FOR EVERY QUESTION THE ENGINE ASKS (the client's own route, `taskFor`): one it calls unknown is a
          // plate «not available in console mode yet» over a live game, and nothing on it can be pressed. «Партийные санкции» asked its area
          // so, for a page opened on the question: the marker stood in every list of the Parliament's questions but the route's (2026-12-26).
          if (model !== undefined && taskFor(view)?.kind === 'unknown') {
            const markers = Object.keys(model).filter((name) => /Prompt$/.test(name) && (model as Record<string, unknown>)[name] !== undefined).sort();
            violate('P-home', [model.type, ...markers], `the console has no screen for this question — ${model.type} «${titleOf(model.title)}»` +
              (markers.length === 0 ? '' : ` (${markers.join(', ')})`), {seat: player.color, promptType: model.type, title: titleOf(model.title)});
          }
        } else {
          model = Server.getWaitingFor(player, standing);
        }
      } catch (err) {
        const error = err as Error;
        violate('V', [standing.type, titleOf(standing.title), `${error.name}: ${normalize(error.message)}`, engineFrame(error.stack)],
          `the seat's view could not be built — ${error.name}: ${error.message}`, {seat: player.color, promptType: standing.type, error: error.message, stack: error.stack});
        result.end = 'stuck';
        break;
      }
      if (model === undefined) {
        violate('V', [standing.type, 'no-model'], 'the seat is asked and its view carries no question', {seat: player.color, promptType: standing.type});
        result.end = 'stuck';
        break;
      }
      const type = model.type;
      const title = titleOf(model.title);
      const marker = sourceOf(model);
      const menu = marker === 'action-menu';
      let subject = marker ?? lastCard ?? (title.trim() || '(untitled)');
      hearServer(type, subject);

      // ── ANSWER IT: a generated answer is taken, or refused and another is drawn ─────────────────────────────────
      let accepted: InputResponse | undefined;
      let stop = false;
      const tried = new Set<string>();
      const reasons = new Map<string, number>();
      for (let attempt = 0; attempt < config.maxRefusals && accepted === undefined && !stop; attempt++) {
        const visited: Array<PlayerInputModel['type']> = [];
        let answer: InputResponse;
        try {
          answer = randomAnswer(model, {facts: engineSeatFacts(player, standing), top: true, knobs: config.knobs, visited}, rng);
        } catch (err) {
          const error = err as Error;
          if (error instanceof NoLegalAnswer) {
            const engineSays = unanswerableReason(model);
            violate('I2-none', [type, subject], `the wire model offers no answer — ${error.message}` +
              (engineSays !== undefined ? ` (the engine's own judge agrees: ${engineSays})` : ' (the judge of the engine sees nothing wrong: a dead question it does not know, or a hole in the generator)'),
            {seat: player.color, promptType: type, title, source: subject, model: JSON.stringify(model).slice(0, 4000)});
          } else {
            violate('GEN', [type, subject, `${error.name}: ${normalize(error.message)}`], `the generator itself threw — ${error.message}`,
              {seat: player.color, promptType: type, title, source: subject, error: error.message, stack: error.stack, model: JSON.stringify(model).slice(0, 4000)});
          }
          stop = true;
          break;
        }
        const answerText = JSON.stringify(answer);
        tried.add(answerText);
        if (menu) {
          // The menu's subject is what the answer does with it: the card it plays, else the menu itself.
          subject = cardNamedBy(answer) ?? 'action-menu';
        }
        const queuedBefore = table.deferredActions.length;
        const factsBefore = tableFacts(table);
        const stateBefore = hooks.atomic === true ? stateLine(table.serialize()) : undefined;
        const stepStarted = Date.now();
        const step: TraceStep = {
          step: result.steps, seat: player.color, phase: table.phase, generation: table.generation,
          type, title, source: subject, answer: answerText, outcome: 'accepted', ...(menu ? {menu: true} : {}),
        };
        try {
          // (What the routes do around `process`, by the function they do it with.)
          chips.look(player, answer);
          cells.look(player, answer);
          picks.look(player, answer);
          applySeatAnswer(player, answer);
          accepted = answer;
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          step.error = `${error.name}: ${error.message}`;
          // The route's own line between a refusal and a failure: `InputError` / `AppError` is the rules saying no.
          const refusal = error instanceof InputError || error instanceof AppError;
          step.outcome = refusal ? 'refused' : 'crash';
          result.refused++;
          const reason = normalize(error.message);
          reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
          const refusalKey = `${type} | ${subject} | ${refusal ? '' : 'THROWN '}${reason}`;
          result.refusals[refusalKey] = (result.refusals[refusalKey] ?? 0) + 1;
          if (!refusal) {
            violate('I4', [type, subject, `${error.name}: ${reason}`, engineFrame(error.stack)],
              `an answer made the engine throw (not a refusal) — ${error.name}: ${error.message}`,
              {seat: player.color, promptType: type, title, source: subject, answer, error: step.error, stack: error.stack});
            // …AND WHAT IT HAD DONE BEFORE IT THREW is a class of its own (`I5-half`): the engine puts the same question back
            // and undoes nothing, so a half-applied answer is kept, saved, and can be given again (seed 1400020255). The
            // game ends here either way: a table changed half-way is no longer one to judge.
            const done = movedFacts(factsBefore, tableFacts(table));
            if (done.length > 0) {
              violate('I5-half', [type, subject, `${error.name}: ${reason}`],
                `an answer that THREW had already changed the table${player.getWaitingFor() === standing ? ', and its question stands again' : ''} — ${done.join(' · ')}`,
                {seat: player.color, promptType: type, title, source: subject, answer, error: step.error, stack: error.stack});
            }
            stop = true;
          }
          if (player.getWaitingFor() !== standing) {
            violate('I4-restore', [type, subject], 'a refused answer did not put the same question back',
              {seat: player.color, promptType: type, title, source: subject, answer, error: step.error});
            stop = true;
          } else if (refusal && table.deferredActions.length > queuedBefore) {
            violate('I3-refusal', [type, subject, reason],
              `a refused answer left ${table.deferredActions.length - queuedBefore} deferred action(s) queued behind the restored question`,
              {seat: player.color, promptType: type, title, source: subject, answer, error: step.error});
          }
          if (refusal) {
            const moved = movedFacts(factsBefore, tableFacts(table));
            if (moved.length > 0) {
              violate('I5-atomic', [type, subject, reason],
                `a refused answer changed the table — ${moved.join(' · ')}`,
                {seat: player.color, promptType: type, title, source: subject, answer, error: step.error, stack: error.stack});
            }
            if (stateBefore !== undefined) {
              const stateAfter = stateLine(table.serialize());
              if (stateAfter !== stateBefore) {
                const where = firstDifference(JSON.parse(stateBefore), JSON.parse(stateAfter));
                violate('I5-state', [type, subject, reason, where?.path],
                  `a refused answer changed the saved state — it parts at «${where?.path}»: before ${where?.live}, after ${where?.loaded}`,
                  {seat: player.color, promptType: type, title, source: subject, answer, error: step.error, stack: error.stack});
              }
            }
          }
        }
        digest.update(`${step.seat}|${step.type}|${step.answer}|${step.outcome}\n`);
        tail.push(step);
        if (tail.length > TRACE_TAIL) {
          tail.shift();
        }
        result.trace?.push(step);
        if (Date.now() - stepStarted > SLOW_STEP_MS) {
          violate('SLOW', [type, subject], `one answer took ${Date.now() - stepStarted} ms of the engine`, {seat: player.color, promptType: type, title, source: subject, answer});
        }
        if (accepted !== undefined) {
          for (const visitedType of visited) {
            result.answered[visitedType] = (result.answered[visitedType] ?? 0) + 1;
          }
          const named = cardNamedBy(answer);
          if (named !== undefined && menu) {
            result.cards[named] = (result.cards[named] ?? 0) + 1;
          }
          lastCard = named ?? (menu ? undefined : lastCard);
        } else if (!stop) {
          // The same question stands (a refusal restores it); what it offers may have moved — read it again.
          model = Server.getWaitingFor(player, standing) ?? model;
        }
      }
      if (accepted === undefined) {
        if (!stop) {
          const [topReason, topCount] = [...reasons.entries()].sort((a, b) => b[1] - a[1])[0];
          // Few distinct answers, all refused: the question has no answer. Many: the generator misses its rule.
          const belief = tried.size <= Math.max(2, config.maxRefusals / 5) ?
            `an UNANSWERABLE question is believed: the model allows ${tried.size} distinct answer(s) and each was refused` :
            `a HOLE IN THE GENERATOR is believed: ${tried.size} distinct answers were refused, the model's rule is not known to it`;
          violate('I2-refused', [type, subject, topReason],
            `no generated answer is accepted — ${config.maxRefusals} refusals in a row, mostly «${topReason}» (${topCount}×); ${belief}`,
            {seat: player.color, promptType: type, title, source: subject, model: JSON.stringify(model).slice(0, 4000)});
        }
        hearServer(type, subject);
        result.end = 'stuck';
        break;
      }
      hooks.afterAnswer?.(table, result.steps);
      content.look(table);
      result.steps++;
      const saved = savedInAnswer;
      savedInAnswer = undefined;

      judgeTable({player, type, title, subject, answer: accepted}, saved);
      playPendingTurns();
    }
    if (isOver()) {
      result.end = 'ended';
    }
    phases.add(table.phase);
    result.phase = table.phase;
    result.generation = table.generation;
    result.phases = [...phases];
    result.played = content.of(table);
    digest.update(`${table.phase}|${table.generation}|${table.players.map((seat) => `${seat.color}:${seat.terraformRating}:${seat.megaCredits}:${seat.cardsInHand.length}`).join(',')}`);
  } catch (err) {
    // (The loop's own failure — the harness's, by construction of everything above.)
    const error = err as Error;
    violate('HARNESS', [normalize(error.message)], `the fuzz loop itself threw — ${error.message}`, {error: error.message, stack: error.stack});
    result.end = 'stuck';
  } finally {
    unwatchSaves();
    paced?.resetForTesting();
    Math.random = real.random;
    console.log = real.log;
    console.info = real.info;
    console.warn = real.warn;
    console.error = real.error;
    setServerDiagnosticsSink(undefined);
    result.digest = digest.digest('hex');
    if (hooks.keepTape === true) {
      result.tape = rng.kept;
    }
    result.ms = Date.now() - started;
  }
  return result;
}

/**
 * The engine notes every finished game's eviction on the console a tick AFTER the game returned (`Cache.mark`).
 * A run of many games drops that one line; the returned function puts the console back.
 */
export function silenceEvictionNotes(): () => void {
  const log = console.log;
  console.log = (...args: Array<unknown>) => {
    if (!(typeof args[0] === 'string' && args[0].startsWith('Marking game-fuzz'))) {
      log(...args);
    }
  };
  return () => {
    console.log = log;
  };
}

/**
 * WHAT A PAGE READS of the copies a game left (`FuzzHooks.snapshots`): for each seat of each — every read the console
 * sends, through the server's own handlers (`pageReads.ts`). What is wrong with any becomes a violation of the game, at
 * the step the copy was taken. Async: the handlers are.
 */
export async function judgeReads(result: FuzzResult): Promise<void> {
  const rng = new SeededRandom(seedFloat(result.config.seed ^ 0x6a09e667));
  for (const {step, copy} of result.snapshots ?? []) {
    for (const seat of copy.players.filter((player) => !player.isMarsBot)) {
      const {sent, findings} = await readTable(copy, seat, rng,
        (game) => stateLine(game.serialize()), (game) => game.players.map(questionLine).join('\n'));
      for (const [route, count] of Object.entries(sent)) {
        result.reads[route] = (result.reads[route] ?? 0) + count;
      }
      for (const finding of findings) {
        const key = [finding.invariant, finding.route, finding.what].join('|');
        const known = result.violations.find((violation) => violation.key === key);
        if (known !== undefined) {
          known.count++;
          continue;
        }
        result.violations.push({
          key, invariant: finding.invariant, count: 1, config: result.config, step, phase: copy.phase, generation: copy.generation,
          what: `a read of a page: ${finding.what} — ${finding.url.slice(0, 220)}`, trace: [], seat: seat.color,
          ...(finding.detail === undefined ? {} : {stack: finding.detail, error: finding.detail.split('\n')[0]}),
        });
      }
    }
  }
}

/** The same game again, up to and including answered question `uptoStep`, with its WHOLE trace. */
/**
 * EVERY REFUSAL OF A GAME, HELD TO THE WHOLE STATE A SAVE HOLDS (`I5-state`): the game is played AGAIN with that state
 * copied before each answer. The games are the same game only if their digests are: then what the second found is
 * the first's, and the copy changed nothing. Else `I5-replay` says so (the copy, or a game that is not a function of
 * its seed). Cheap where refusals are rare: no views and no reload check, which the digest has to be blind to.
 */
export function judgeRefusals(result: FuzzResult, hooks: Pick<FuzzHooks, 'afterAnswer'> = {}): void {
  if (result.refused === 0) {
    return;
  }
  const again = runFuzzGame({...result.config, viewEvery: 1_000_000}, {...hooks, atomic: true});
  const step: Pick<Violation, 'config' | 'step' | 'phase' | 'generation' | 'trace' | 'count'> = {
    config: result.config, step: result.steps, phase: result.phase, generation: result.generation, trace: [], count: 1,
  };
  if (again.digest !== result.digest) {
    result.violations.push({
      ...step, key: 'I5-replay|the game', invariant: 'I5-replay',
      what: `a game with a refusal, played again with the state copied before each answer, is another game (${result.steps} and ${again.steps} answers)`,
    });
    return;
  }
  result.violations.push(...again.violations.filter((violation) => violation.invariant === 'I5-state'));
}

export function replayFuzzGame(config: FuzzConfig, uptoStep: number): FuzzResult {
  return runFuzzGame({...config, maxSteps: Math.min(config.maxSteps, uptoStep + 1)}, {keepTrace: true});
}

// ── A RUN OF MANY GAMES ─────────────────────────────────────────────────────────────────────────────────────────────

export type ViolationClass = {
  key: string;
  invariant: string;
  /** Times seen, over all games. */
  count: number;
  /** Games it was seen in. */
  games: number;
  /** The first seed that named it — `runFuzzGame(fuzzConfig(seed, {maxSteps}))` stands it up again. */
  firstSeed: number;
  first: Violation;
  /** The class was named in a campaign (`campaignFuzz.ts`) — its seed plays a whole campaign, never one game. */
  campaign?: boolean;
  /** …and its smallest game (`shrink.ts`) — a long run shrinks what its baseline does not hold. */
  shrunk?: ShrunkReport;
};

export type FuzzReport = {
  games: number;
  steps: number;
  /** Answers the seat's WHOLE view was built for (the rest — its question alone). */
  views: number;
  /** Reads of the pages sent to loaded copies (`judgeReads`), by route. */
  reads: Record<string, number>;
  /** Reward pages read while a sitting paid its seats in turn, and the numbers of them held to what was paid (`P-shown`). */
  shown: {looks: number, compared: number};
  /** Tiles whose cell's dossier was read before the press and held to what the tile paid (`P-cell`). */
  cells: number;
  /** Cards picked for a gain, held to what their picker said of them (`P-pick`). */
  picks: number;
  /** Plays and actions whose chips were taken before the press, and those held to what the card paid (`P-chip`). */
  chips: {looks: number, compared: number, reactions: number};
  /** Whole campaigns (`campaignFuzz.ts`): played, finished, their missions, and what stood between them. */
  campaigns: {played: number, refused: number, finished: number, missions: number, bids: number, tenders: number, cards: number, preludes: number, restarts: number};
  /** Games played again in batches (`batchTwin.ts`), the pairs posted, and how each ended: landed whole, or waited. */
  batches: {games: number, pairs: number, landed: number, waited: number};
  /** MarsBot's turns taken by themselves, paced. */
  botTurns: number;
  /** Reload equivalence: the answers that saved, those the engine moved on from, and the saves loaded and judged. */
  reload: ReloadStats;
  refused: number;
  ended: number;
  capped: number;
  stuck: number;
  ms: number;
  stepsPerSecond: number;
  answered: Record<string, number>;
  /** Model types no accepted answer ever answered. */
  neverAnswered: Array<string>;
  coverage: {
    expansions: Record<string, number>;
    boards: Record<string, number>;
    modes: Record<string, number>;
    phases: Record<string, number>;
    endedAtGeneration: Record<string, number>;
    /** Distinct cards a menu answer named (played / activated / a standard project), and how often each. */
    distinctCards: number;
    cards: Record<string, number>;
    /** What the games PLAYED, by axis (`fuzzCoverage.ts`), and what of each axis nobody played. */
    played: FuzzPlayed;
    missing: Record<FuzzAxis, Array<string>>;
    /** …and what was played that is in no list: the list is wrong. */
    outside: Record<FuzzAxis, Array<string>>;
  };
  refusals: Record<string, number>;
  classes: Array<ViolationClass>;
};

/**
 * THE BATCH TWIN of a game (`batchTwin.ts`): counted, and — where the batches part from the single answers — a violation
 * of the game at the answer they part at. Its class is the two questions and the field: never the card of the moment.
 */
export function addTwin(report: FuzzReport, result: FuzzResult, twin: BatchTwin): void {
  report.batches.games++;
  report.batches.pairs += twin.pairs;
  report.batches.landed += twin.landed;
  report.batches.waited += twin.waited;
  if (twin.parted !== undefined) {
    const {step, first, second, what} = twin.parted;
    result.violations.push({
      key: ['B-parted', first.replace(/\[.*\]/, '').trim(), second.replace(/\[.*\]/, '').trim(), normalize(what.split(' — ').pop() ?? '').split(':')[0]].join('|'),
      invariant: 'B-parted', what: `${what} (answer ${step}: ${first} → ${second})`, config: result.config, step,
      phase: Phase.ACTION, generation: result.generation, trace: [], count: 1,
    });
  }
}

export function newReport(): FuzzReport {
  return {
    // (Every route, from the start: one that is never read shows as a zero — not as nothing at all.)
    games: 0, steps: 0, views: 0, reads: Object.fromEntries(Object.keys(READ_ROUTES).map((route) => [route, 0])), shown: {looks: 0, compared: 0}, chips: {looks: 0, compared: 0, reactions: 0}, cells: 0, picks: 0, batches: {games: 0, pairs: 0, landed: 0, waited: 0},
    campaigns: {played: 0, refused: 0, finished: 0, missions: 0, bids: 0, tenders: 0, cards: 0, preludes: 0, restarts: 0}, botTurns: 0, reload: {saved: 0, moved: 0, judged: 0, pending: 0, rolledBack: 0}, refused: 0, ended: 0, capped: 0, stuck: 0, ms: 0, stepsPerSecond: 0,
    answered: {}, neverAnswered: [], coverage: {expansions: {}, boards: {}, modes: {}, phases: {}, endedAtGeneration: {}, distinctCards: 0, cards: {},
      played: nothingPlayed(), ...listsOf(nothingPlayed())},
    refusals: {}, classes: [],
  };
}

function bump(record: Record<string, number>, key: string, by: number = 1): void {
  record[key] = (record[key] ?? 0) + by;
}

const EXPANSION_FLAGS: ReadonlyArray<keyof FuzzGameOptions> = [
  'corporateEra', 'promoCardsOption', 'venusNextExtension', 'altVenusBoard', 'coloniesExtension', 'preludeExtension',
  'prelude2Expansion', 'aresExtension', 'deltaProjectExpansion', 'turmoilReduxExpansion', 'draftVariant',
  'initialDraftVariant', 'preludeDraftVariant', 'solarPhaseOption', 'fastModeOption', 'shuffleMapOption',
  'showOtherPlayersVP', 'testMode',
];

function listsOf(played: FuzzPlayed): Pick<FuzzReport['coverage'], 'missing' | 'outside'> {
  const coverage = coverageOf(played);
  const list = (of: 'missing' | 'outside') =>
    Object.fromEntries(FUZZ_AXES.map((axis) => [axis, coverage[axis][of]])) as Record<FuzzAxis, Array<string>>;
  return {missing: list('missing'), outside: list('outside')};
}

/**
 * Fold a campaign into a run's report: each mission as the game it is, the campaign's own count — and its violations
 * as classes marked `campaign`, since their seed plays a whole campaign and not one game.
 */
export function addCampaign(report: FuzzReport, campaign: CampaignResult): void {
  const {choices} = campaign;
  report.campaigns.played += campaign.refused === true ? 0 : 1;
  report.campaigns.refused += campaign.refused === true ? 1 : 0;
  report.campaigns.finished += campaign.finished ? 1 : 0;
  report.campaigns.missions += campaign.missions.length;
  report.campaigns.restarts += choices.restarts;
  for (const key of ['bids', 'tenders', 'cards', 'preludes'] as const) {
    report.campaigns[key] += choices[key];
  }
  for (const [refusal, count] of Object.entries(campaign.refusals)) {
    bump(report.refusals, `campaign | ${refusal}`, count);
  }
  const known = new Set(report.classes.map((entry) => entry.key));
  for (const mission of campaign.missions) {
    addToReport(report, mission);
  }
  for (const violation of campaign.violations) {
    const seen = report.classes.find((entry) => entry.key === violation.key);
    if (seen !== undefined) {
      seen.count++;
      seen.games++;
    } else {
      const last = campaign.missions[campaign.missions.length - 1];
      report.classes.push({
        key: violation.key, invariant: violation.invariant, count: 1, games: 1, firstSeed: campaign.seed,
        first: {
          key: violation.key, invariant: violation.invariant, what: `${violation.what} (mission ${violation.mission + 1})`, count: 1,
          config: last?.config ?? {} as FuzzConfig, step: 0, phase: last?.phase ?? Phase.RESEARCH, generation: last?.generation ?? 0, trace: [],
        },
      });
    }
  }
  for (const entry of report.classes.filter((one) => !known.has(one.key))) {
    entry.campaign = true;
  }
}

/** Fold one game into a run's report. */
export function addToReport(report: FuzzReport, result: FuzzResult): void {
  report.games++;
  report.steps += result.steps;
  report.views += result.views;
  report.shown.looks += result.shown?.looks ?? 0;
  report.shown.compared += result.shown?.compared ?? 0;
  report.chips.looks += result.chips?.looks ?? 0;
  report.chips.compared += result.chips?.compared ?? 0;
  report.chips.reactions += result.chips?.reactions ?? 0;
  report.cells += result.cells ?? 0;
  report.picks += result.picks ?? 0;
  for (const [route, count] of Object.entries(result.reads)) {
    bump(report.reads, route, count);
  }
  report.botTurns += result.botTurns;
  if (result.reload !== undefined) {
    report.reload.saved += result.reload.saved;
    report.reload.moved += result.reload.moved;
    report.reload.judged += result.reload.judged;
    report.reload.pending += result.reload.pending;
    report.reload.rolledBack += result.reload.rolledBack;
  }
  for (const axis of FUZZ_AXES) {
    for (const [name, count] of Object.entries(result.played[axis])) {
      bump(report.coverage.played[axis], name, count);
    }
  }
  Object.assign(report.coverage, listsOf(report.coverage.played));
  report.refused += result.refused;
  report[result.end]++;
  report.ms += result.ms;
  report.stepsPerSecond = report.ms === 0 ? 0 : Math.round(report.steps / (report.ms / 1000));
  for (const [type, count] of Object.entries(result.answered)) {
    bump(report.answered, type, count);
  }
  report.neverAnswered = MODEL_TYPES.filter((type) => report.answered[type] === undefined);
  const options = result.config.options;
  for (const flag of EXPANSION_FLAGS) {
    if (options[flag] === true) {
      bump(report.coverage.expansions, flag);
    }
  }
  for (const [flag, on] of [
    ['randomMA', options.randomMA !== undefined && options.randomMA !== RandomMAOptionType.NONE],
    ['handicaps', result.config.handicaps !== undefined], ['dealt', options.customProjectCards !== undefined],
  ] as const) {
    if (on) {
      bump(report.coverage.expansions, flag);
    }
  }
  bump(report.coverage.boards, options.boardName);
  bump(report.coverage.modes, `${result.config.humans} human(s)${options.automa !== undefined ? ' + MarsBot' : ''}`);
  for (const phase of result.phases) {
    bump(report.coverage.phases, phase);
  }
  if (result.end === 'ended') {
    bump(report.coverage.endedAtGeneration, String(result.generation));
  }
  for (const [key, count] of Object.entries(result.refusals)) {
    bump(report.refusals, key, count);
  }
  for (const [card, count] of Object.entries(result.cards)) {
    bump(report.coverage.cards, card, count);
  }
  report.coverage.distinctCards = Object.keys(report.coverage.cards).length;
  for (const violation of result.violations) {
    const known = report.classes.find((entry) => entry.key === violation.key);
    if (known !== undefined) {
      known.count += violation.count;
      known.games++;
    } else {
      report.classes.push({key: violation.key, invariant: violation.invariant, count: violation.count, games: 1, firstSeed: result.config.seed, first: violation});
    }
  }
}
