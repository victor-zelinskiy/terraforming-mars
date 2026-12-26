import {PlayerId, SpaceId} from '../../common/Types';
import {PartyEffectBasis} from '../../common/events/EventImpact';
import {Color} from '../../common/Color';
import {PartyName} from '../../common/turmoil/PartyName';
import {CardName} from '../../common/cards/CardName';
import {Tag} from '../../common/cards/Tag';
import {CardResource} from '../../common/CardResource';
import {ColonyName} from '../../common/colonies/ColonyName';
import {Resource} from '../../common/Resource';
import {BotParliamentMode, ParliamentPhaseStep, QuestDefinition, ResolutionId, ResolutionInstanceId, AgendaAdvanceReason, AgendaAdvanceStep, StandardMoves} from '../../common/parliament/ParliamentTypes';
import {ParameterMoveId} from '../../common/parliament/parameterMove';
import {ColonyTrackMove} from '../../common/parliament/colonyTrackAdvance';
import {TileType} from '../../common/TileType';
import {ResolutionCountByCard, ResolutionCountByResource, ResolutionCountMetricModel} from '../../common/parliament/resolutionCounts';
import {CardResourceDestination} from '../../common/parliament/influenceScaling';
import type {EventTrigger} from '../../common/events/GameEvent';

/** Bump when the shape changes incompatibly; older saves are refused explicitly. */
export const PARLIAMENT_SAVE_VERSION = 1;

/** How many finished sittings the save keeps (`phaseHistory`) — the oldest leave past it, like `automa.turnHistory`. */
export const PARLIAMENT_PHASE_HISTORY_CAP = 24;

export type SerializedDelegateOwner = PlayerId | 'NEUTRAL';

export type SerializedVote = {
  owner: SerializedDelegateOwner;
  /** Global placement order — the tie-breaker among players (rulebook p.8). */
  seq: number;
};

/** One voting-area slot. Index 0 is the slot closest to ENACTED (wins ties among cards). */
export type SerializedSlot = {
  instance: ResolutionInstanceId;
  votes: Array<SerializedVote>;
};

export type SerializedQuest = {
  definition: QuestDefinition;
  /** 'starter' = the printed generation-1 quest of the empty ENACTED slot. */
  source: 'starter' | string;
  generation: number;
  progress: Record<PlayerId, number>;
  completedBy?: PlayerId;
};

/**
 * WHAT ONE STEP of the enacted resolution's effect ACTUALLY DID for one
 * player — recorded by the step itself at the moment it mutates (or decides
 * to skip), never recomputed later: the amount is the amount paid, not the
 * amount a later influence would give. The client's results scene and the
 * enactment stage read these; a `skipped` outcome names itself (no silent
 * loss — the reason is an English i18n key).
 */
export type SerializedEnactOutcome = {
  /**
   * THE SEAT the record belongs to — ABSENT on a WORLD record (a `world` part):
   * a move the enactment makes for the whole table (Gas Export lowers oxygen
   * and raises Venus) belongs to no player and is never attributed to one, so
   * every reading that filters by seat simply does not pick it up, and every
   * viewer reads the same line.
   */
  player?: PlayerId;
  /** The step key that produced it. */
  step: string;
  /**
   * WHICH PART of the resolution produced it — the effect every participant
   * receives, the WORLD's own part, or the winner's — stamped by the driver
   * from the list the step belongs to (absent on older saves).
   */
  part?: EnactOutcomePart;
  /** The scaled effect's id (`InfluenceScaledEffect.id`) when the amount came from influence. */
  effect?: string;
  /**
   * `cardResource` resources onto a card · `production` a production increase ·
   * `stock` standard resources into the player's supply · `cards` project
   * cards drawn for the player · `discard` a card the player threw away (the
   * second half of Pluto's colony bonus — see `colony`) · `colonyBonus` a
   * colony bonus the chip language does not speak, paid through its own
   * counter (a discount, a loss, a science tag — see `description`) ·
   * `ocean` / `greenery` the winner's tile · `colony` the winner's colony built
   * for free (Colony Contest — `colony` names the tile) · `city` a CITY TIER
   * built onto the seat's own city (Skyscrapers — `space` names the cell,
   * `stackHeight` the stack it became) · `globalParameter` a WORLD move of a
   * global parameter (Gas Export — see `parameter`, and `amount` = the steps
   * actually made, negative for a lowering) · `colonyTrack` a WORLD move of
   * EVERY colony track (Unity Budget — see `tracks`, and `amount` = the steps
   * declared) · `tileRemoved` a WORLD removal of a tile from the board (Water
   * Export — see `space`, `tile`, `actor`, and `parameter` = the ocean count
   * before and after, `amount` = −1) · `agenda` a seat's WALK of the Career
   * track a law granted (Reds Budget — see `walk`, `amount` = the steps taken)
   * · `skipped` nothing happened (see
   * `reason`) · `reaction` the RULING PARTY's answer to this step's own change
   * (see `party`).
   */
  kind: 'cardResource' | 'production' | 'stock' | 'cards' | 'discard' | 'colonyBonus' | 'ocean' | 'greenery' | 'colony' | 'city' | 'globalParameter' | 'colonyTrack' | 'tileRemoved' | 'agenda' | 'skipped' | 'reaction';
  /**
   * THE COLONY whose printed bonus this record pays (Colonial Affairs: «gain
   * all your colony bonuses k times») — the ledger row the record belongs to
   * on every surface; `multiplier` is how many times that bonus was paid in
   * this one record (the resolution's k, the scaled effect's own amount).
   * `cubes` is the seat's cubes on that tile when there is MORE THAN ONE —
   * every cube pays in full, so the record's amount is k × cubes × the
   * printed quantity (absent = one cube: the record a save always held).
   */
  colony?: ColonyName;
  multiplier?: number;
  cubes?: number;
  /** `colonyBonus`: the tile's printed description of the bonus (the colony's own English key). */
  description?: string;
  /**
   * `reaction`: the answering party and what it answered — DERIVED by the
   * driver from the recorder's own events inside the step (a `party`-sourced
   * production / supply change under the step's scope), never re-stated by
   * the resolution. Shares the `step` of the change it answered; `production`
   * / `stock` name the resource paid, `amount` the sum inside the step,
   * `before` / `after` the value around it.
   */
  party?: PartyName;
  trigger?: EventTrigger;
  /**
   * `cardResource` (and its skip): the ONE kind of the units. Absent when the
   * effect spans SEVERAL kinds and the landed units are not all of one — see
   * `resources` for the kinds and `cards[].resource` for each card's own.
   */
  resource?: CardResource;
  /**
   * `cardResource` (and its skip) of an effect over SEVERAL kinds (Medical
   * Database's «data or microbe»): the kinds in the declared order — what the
   * unit is named by where no single `resource` can.
   */
  resources?: Array<CardResource>;
  /** `production` (and its skip): the standard resource whose production the effect raises. */
  production?: Resource;
  /**
   * `stock` (and its skip): the standard resource the effect adds to the
   * supply — or TAKES from it: a LEVY (the Budgets' «lose 10 M€») is a `stock`
   * record with a NEGATIVE `amount` (what actually left), never a skip.
   */
  stock?: Resource;
  amount?: number;
  /**
   * A LEVY: what was OWED (the printed sum), beside `amount` (what was taken,
   * negative). Above `−amount` exactly when the seat could not pay it all —
   * the shortfall is then named in `reason` on the paying record itself; a
   * seat that held nothing records a `skipped` with `owed` and `amount: 0`.
   */
  owed?: number;
  /** `cardResource`: the ONE card the whole amount landed on (absent when it was spread over several — see `cards`). */
  card?: CardName;
  /**
   * `cardResource`: WHERE the units landed, card by card — the whole list,
   * every consumer's reading (the stage, the results, the journal); a single
   * recipient is the list of one. Absent on older saves (then `card`).
   * An `each-counted` payout (see `onto`) also freezes what each card held
   * BEFORE (`before`) and what the unit did to its victory points (`vp`) —
   * the receipt's «2 → 3» and «ПО 1 → 2», never re-read from a later tableau.
   */
  cards?: Array<{card: CardName; amount: number; resource?: CardResource; before?: number; vp?: {from: number; to: number}}>;
  /**
   * `cardResource` (and its skip): the payout ASKED NOBODY — `per` units onto
   * EVERY card the count counted, each of its own kind (Sponsored Projects).
   * The address reads it as a reward-stage receipt, never a pick's landing.
   */
  onto?: CardResourceDestination;
  space?: SpaceId;
  /** `city`: the cell's stack AFTER the tier landed («a stack of 2») — frozen with the record. */
  stackHeight?: number;
  /** `skipped`: why nothing happened (English i18n key). */
  reason?: string;
  /** The influence the amount was computed from (a scaled effect). */
  influence?: number;
  /** A scaled effect with a COUNT term: the counted items at the enactment (B)… */
  count?: number;
  /** …and which cards they were — frozen here, never re-read from a later tableau. */
  counted?: Array<CardName>;
  /**
   * …and what each of them contributed (aligned with `counted`) — a TAG count
   * only, where one card can be worth several (a two-power-tag card is 2).
   * Absent on a count where every card is worth exactly 1, and on older saves.
   */
  countedUnits?: Array<number>;
  /**
   * A count over SEVERAL tags (Cloud Development's Venus + Jovian): each
   * tag's own total at the enactment, in the term's order — the breakdown
   * the reading prints beside the sum. Absent on a single-tag count.
   */
  countedByTag?: Array<{tag: Tag; count: number}>;
  /**
   * A BOARD count (Colonization Funding's space cities): the CELLS counted at
   * the enactment — a tile has no card, so `counted` is empty and this list
   * explains the number. Frozen here, never re-read from a later board.
   */
  countedSpaces?: Array<SpaceId>;
  /**
   * A BOARD count of the `tiers` measure (Migration Funding's cities on Mars,
   * a tier apiece): what each cell of `countedSpaces` contributed — the height
   * of its stack (aligned with it, 1 for a single city). Frozen here; absent
   * on a count where every cell is worth 1, and on older saves.
   */
  countedTiers?: Array<number>;
  /**
   * A THRESHOLD count (Generous Funding's sets of 5 TR over 15): the
   * BREAKDOWN of the metric at the enactment — there is no list, so the value,
   * the threshold, the step and the sets explain the number. Frozen here,
   * never re-read from a later rating.
   */
  countedMetric?: ResolutionCountMetricModel;
  /**
   * A PRODUCTION count (Industrialist Budget's steel + titanium + energy
   * steps): each resource's own steps at the enactment, in the term's order —
   * the breakdown the reading prints beside the sum. Frozen here, never
   * re-read from a later production.
   */
  countedByResource?: Array<ResolutionCountByResource>;
  /**
   * A COLONIES count (Jovian Tax Rights's «each colony you have»): the tiles
   * the counted cubes stood on at the enactment — a name per cube, in the
   * table's order. `counted` is empty and this list explains the number.
   * Frozen here, never re-read from a later colony table.
   */
  countedColonies?: Array<ColonyName>;
  /**
   * A HOLDERS count (Sponsored Projects' «each of your cards that already has
   * a resource»): every counted card with the kind it held and how many, at
   * the enactment, in play order (aligned with `counted`). Frozen here.
   */
  countedByCard?: Array<ResolutionCountByCard>;
  /** The formula's sum before the cap (above `amount` exactly when the cap bit). */
  uncapped?: number;
  /** `production` / `stock`: the value before and after the change. */
  before?: number;
  after?: number;
  /**
   * A SEQUENTIAL amount (`InfluenceScaledEffect.sequel`): the player TOTAL the
   * amount was divided from, as the server read it BEFORE and AFTER the
   * earlier effect moved it — «heat production 4 → 6 → 2 cards». Frozen here:
   * a later production change never re-divides a payout already made.
   */
  total?: {before: number; after: number};
  /**
   * A LEVEL effect (Joint Research's «draw until you have 6 + influence in
   * hand»): the TARGET the formula brought the seat up to, beside `total`
   * (the hand before and after) and `amount` (the difference owed). Frozen
   * here: a reading never recomputes it from a later influence.
   */
  target?: number;
  /**
   * `cards`: how many actually left the deck. Below `amount` only when the
   * deck (and its reshuffled discard) could not supply the whole draw — the
   * difference is what the player did NOT get, and it is never silent.
   */
  drawn?: number;
  /**
   * A CARD DRAW handed over as a mandatory intake: the intake's id, so a
   * reload can tell «already drawn, still being taken» from «not drawn yet».
   */
  intake?: number;
  /**
   * A winner TILE (`ocean` / `greenery`) or a WORLD move (`globalParameter`):
   * the global parameter that moved, read before and after — equal when the
   * parameter was already at the limit (a greenery still lands and pays its
   * own TR; a world move that could not happen names itself in `reason`).
   */
  parameter?: {id: ParameterMoveId; before: number; after: number};
  /**
   * `colonyTrack` (and its skip): EVERY colony tile in play with its track
   * marker before and after the advance — equal for a tile whose track stood
   * at its end (named by the reading, never a silent early return). Frozen
   * here: a later trade never rewrites what the law moved.
   */
  tracks?: Array<ColonyTrackMove>;
  /**
   * `globalParameter`: NOBODY was credited with a terraform rating for this
   * move (the law's own «no one gets the TR for this») — recorded so the
   * reading never has to re-derive a rule from the card's text.
   */
  unrewarded?: boolean;
  /**
   * `globalParameter` of the WINNER's own step (Mohole Contest, RX23): the
   * terraform rating the step paid the winner, measured around the engine's
   * call (a card hook that adds to it counts). Absent on a world move and on
   * a skip — «the TR went to the winner» is a recorded fact, never a rule
   * re-derived from the declaration.
   */
  tr?: number;
  /**
   * `agenda` (Reds Budget, RX39 — «each player advances their Agenda marker 1
   * step»): the seat's OWN WALK of the Career track the law granted — where the
   * marker stood, where it stopped and every step it took with the bonus that
   * step paid, in order (`ChairmanSeat.walkAgenda`'s own record). Frozen with
   * the record: the sitting's scene plays THESE walks seat by seat, never the
   * one-per-game `lastAdvance` (a law walks several seats in one response).
   * `tr` is the rating the walk paid (measured around it), `drawn` the cards
   * a human's card step dealt, `megacredits` what a seat with no hand took
   * instead (MarsBot — the Automa FAQ: a card is 1 M€).
   */
  walk?: {from: number; to: number; steps: Array<AgendaAdvanceStep>};
  megacredits?: number;
  /**
   * `tileRemoved`: the tile that LEFT the cell named by `space` (an ocean —
   * the only tile the family removes today), frozen with the record so the
   * reading never re-reads a cell that may carry a new tile by now.
   */
  tile?: TileType;
  /**
   * `tileRemoved`: WHO CHOSE the cell — the executor the printed rule names
   * («the First Player»), or the nearest human when that seat was MarsBot.
   * NOT the record's owner: a world record belongs to no seat (`player`
   * stays absent, every viewer reads it); the chooser is a fact of the
   * choice. Published to the client as `actor` (a colour, like every seat on
   * the wire) — named differently here so a serialized record still spreads
   * into the model shape with only `player` re-coloured.
   */
  chosenBy?: PlayerId;
};

/**
 * `effect` — everyone's part (`immediateSteps`) · `world` — the part the
 * enactment does to the TABLE, once, for nobody (`worldSteps`) · `winner` —
 * the winner's (`winnerSteps`).
 */
export type EnactOutcomePart = 'effect' | 'world' | 'winner';

/**
 * ONE PHYSICAL EVENT OF THE VOTING AREA'S RENEWAL (rulebook p.11–12; spec
 * §1.3 step 5), in the order the server PRODUCED it. The three flat lists
 * (`discarded` / `refreshed` / `lobbyRefilled`) cannot say in which order the
 * losers left, whether the discard was reshuffled mid-deal, which revealed
 * cards were rejected, nor whose delegates came home off a loser — and the
 * client can only play honestly what the server wrote down. Every entry is
 * a card that moved, a pile that turned over, a cube that went somewhere:
 *  · `leave`     — a loser leaves its slot for the discard; its delegates
 *                  go home per owner (players → their reserve, neutral → the
 *                  supply) BEFORE the card goes (the returns are derived, so
 *                  the record is what lets the client fly them);
 *  · `reshuffle` — the deck was empty: the discard (`size` cards) became the
 *                  deck. It can happen mid-deal, and a card that left one
 *                  entry earlier can be dealt straight back after it;
 *  · `reject`    — a card was revealed for `slot` and does not fit (its
 *                  party is already in the area / is the enacted party): it
 *                  goes to the discard and the next is drawn;
 *  · `deal`      — a card lands in `slot`, off the deck as it was or off the
 *                  reshuffled one;
 *  · `support`   — the party's whole popular support becomes `count` neutral
 *                  votes on the card just dealt;
 *  · `empty`     — nothing of another party exists anywhere: `slot` stays empty;
 *  · `lobby`     — the lobby step put a free delegate into `player`'s lobby;
 *  · `card-effect` — a card of `player`'s tableau answered the `leave` just
 *                  before it (`ICard.onDelegatesDiscarded`, TR02 Political
 *                  Science): `count` `resource` landed on `card`. The record
 *                  is the DELTA the phase measured on the card, so a client
 *                  plays it where the cubes landed; a hook that changed
 *                  nothing writes no event, and the replay ignores it (the
 *                  table is untouched).
 */
export type SerializedRenewalEvent =
  | {kind: 'leave'; instance: ResolutionInstanceId; slot: number; returned: Array<{owner: SerializedDelegateOwner; count: number}>}
  | {kind: 'card-effect'; player: PlayerId; card: CardName; resource: CardResource; count: number; instance: ResolutionInstanceId}
  | {kind: 'reshuffle'; size: number}
  | {kind: 'reject'; instance: ResolutionInstanceId; slot: number; reason: 'party-in-area' | 'party-enacted'}
  | {kind: 'deal'; instance: ResolutionInstanceId; slot: number; source: 'deck' | 'reshuffled'}
  | {kind: 'support'; party: PartyName; instance: ResolutionInstanceId; count: number}
  | {kind: 'empty'; slot: number}
  | {kind: 'lobby'; player: PlayerId};

export type SerializedPhaseSummary = {
  generation: number;
  final: boolean;
  /** The sitting's monotonic number (`Parliament.phaseSeq`) — the client's «played once» key; absent on a save from before the sittings. */
  seq?: number;
  /** The journal group of the whole phase (`political-phase` root) — every line of the sitting, a gate's answer after a reload included, carries it; absent on older saves. */
  correlationId?: number;
  /** `slot` — the voting slot (0 = closest to ENACTED) the winner stood in; absent on older saves. */
  winner: {instance: ResolutionInstanceId; votes: number; player?: SerializedDelegateOwner; tieBreak?: 'slot-priority' | 'earlier-delegate'; slot?: number};
  /**
   * The winner's step of the Career. `answer` — what the TABLE paid back on it, measured by the walk (the ruling Greens'
   * 2 M€ for its rating; `AgendaAdvanceStep.answer`); absent when nothing answered and on a save from before this field.
   */
  agenda?: {player: PlayerId; from: number; to: number; bonus?: 'tr' | 'card'; vetoed?: true; answer?: StandardMoves};
  /** The enacted resolution's effect, step by step, as it was ACTUALLY applied (absent on older saves and on a resolution with no effect). */
  outcomes?: Array<SerializedEnactOutcome>;
  support: Array<{party: PartyName; gained: number; total: number; reason: 'absent' | 'lost' | 'lost-with-player-vote'}>;
  enacted: ResolutionInstanceId;
  discardedEnacted?: ResolutionInstanceId;
  /** The delegates that LEFT the enacted card at the enactment, per owner (absent on a save from before this field). */
  returned?: Array<{owner: SerializedDelegateOwner; count: number}>;
  refreshed: Array<{instance: ResolutionInstanceId; neutralVotes: number}>;
  /** The losers the refresh discarded, in their slot order (absent on a save from before this field, and before the refresh). */
  discarded?: Array<ResolutionInstanceId>;
  lobbyRefilled: Array<PlayerId>;
  /**
   * THE RENEWAL JOURNAL — every physical event of the refresh and the lobby
   * steps, in the server's order (`SerializedRenewalEvent`). The client's
   * renewal beat plays this and nothing else; the three lists above are kept
   * as derived summaries. Absent before the refresh, on the final sitting
   * (nothing is renewed) and on a save from before this field (the client
   * then shows the refreshed table without a beat).
   */
  renewal?: Array<SerializedRenewalEvent>;
  /**
   * THE CARDS' ANSWERS TO THE CHANGE OF POWER (`ICard.onRulingPartyChanged` —
   * TR62's card, TR63's rating), as the enactment MEASURED them around each
   * hook: whose card, the party that came to power, the rating it raised, the
   * cards it drew, and the standard stock the table paid back inside the same
   * call (the ruling Greens' M€ for that rating). A hook that changed nothing
   * writes nothing. The client presents them at the enactment's tail. Absent
   * when no card answered and on a save from before this field.
   */
  rulingAnswers?: Array<SerializedRulingAnswer>;
  /**
   * THE CUBES THE SITTING PUT ON BANNERS (`ICard.onResolutionWon` — Septem Tribus:redux): the winner's card,
   * the party of the won resolution, MEASURED around the hook — a grant of a banner source that was not there
   * before. A cube already standing writes nothing (the client's beat is skipped, nothing blinks). Absent when
   * no cube was placed and on a save from before this field.
   */
  bannerCubes?: Array<SerializedBannerCube>;
  /**
   * THE INFLUENCE THE LAW READ, per seat paid by it, and WHAT IT WAS MADE OF at that moment
   * (`ParliamentPhase.noteInfluenceRead`): the Career's level (`track`, at `agendaStep`) and every giver
   * beyond it — the terms sum to `total`, the number every record of the seat carries as `influence`. A
   * SNAPSHOT: the breakdown of a past sitting never reads the live sources. Absent on a save from before this
   * field (the breakdown then prints the number alone) and for a law with no seat step.
   */
  influenceRead?: Array<SerializedInfluenceRead>;
};

/** ONE seat's influence as a law read it (see `SerializedPhaseSummary.influenceRead`). */
export type SerializedInfluenceRead = {
  player: PlayerId;
  total: number;
  agendaStep: number;
  track: number;
  /** The givers beyond the Career, in the order the facade received them, then the tableau's own hooks — `source` a card's (or a colony's) name. */
  sources: Array<{amount: number; source?: string}>;
};

/** ONE cube a sitting put on a party's banner (see `SerializedPhaseSummary.bannerCubes`). */
export type SerializedBannerCube = {
  player: PlayerId;
  party: PartyName;
  card: CardName;
};

/** ONE card's measured answer to a change of power (see `SerializedPhaseSummary.rulingAnswers`). */
export type SerializedRulingAnswer = {
  player: PlayerId;
  card: CardName;
  party: PartyName;
  tr?: number;
  cards?: number;
  /** The standard-stock moves inside the same call, by resource (`megacredits: 2`). */
  stock?: Partial<Record<string, number>>;
  /** The production steps inside the same call, by resource (TR64 Promethean Alliance: `megacredits: 2`). */
  production?: Partial<Record<string, number>>;
};

/** The last WALK of an Agenda marker (see `ParliamentAdvanceModel`). */
export type SerializedAdvance = {
  seq: number;
  player: PlayerId;
  from: number;
  to: number;
  /** The LAST step's bonus — kept for readers of the one-step record; `steps` is the walk. */
  bonus?: 'tr' | 'card';
  /**
   * EVERY step of the walk in order, each with the bonus it paid (one entry for
   * a quest / phase step, up to N for a card). Absent on a save from before
   * TR04 — normalized to the one step `[{to, bonus}]` on load, so in memory it
   * is always present.
   */
  steps?: Array<AgendaAdvanceStep>;
  reason: AgendaAdvanceReason;
  /** The card that walked the marker (`reason: 'card'`). */
  card?: CardName;
  /** The law that walked the marker (`reason: 'resolution'` — Reds Budget). */
  resolution?: ResolutionId;
  generation: number;
};

export type SerializedPhaseProgress = {
  generation: number;
  final: boolean;
  step: ParliamentPhaseStep;
  /** Idempotency keys of every PHASE-WIDE operation already applied (support, enactment, refresh, lobby). */
  applied: Array<string>;
  /**
   * …and of every PER-SEAT operation (a winner's Agenda step, one step of one
   * player's effect), KEYED BY THE PLAYER. A record keyed by player id is
   * remapped structurally when a save is cloned or a fixture booted with fresh
   * ids (`Cloner.replacePlayerIds`); a key STRING embedding the id was not —
   * a game cloned mid-phase re-paid every seat's applied effect. Absent on
   * older saves, whose per-seat keys still read from `applied`.
   */
  appliedBySeat?: Record<PlayerId, Array<string>>;
  /**
   * The effects step's cursor: which player (generation-order index of the
   * participants) and which step key is pending. `scan` is the REACTION
   * window of the step last run — the ruling party's answers are read off the
   * recorder's events from `sinceEvent` (an event id, stable across a reload)
   * and folded into the step's outcome record; the window advances as it is
   * read, so nothing is counted twice. `pendingAction` — the pending step's own `action` event: a load asks the step
   * again UNDER it (`EventRecorder.reopenAction`), it never writes a second one. Absent on older saves.
   */
  effects?: {playerIndex: number; pending?: {player: PlayerId; key: string}; pendingAction?: number; scan?: {player: PlayerId; key: string; part: EnactOutcomePart; sinceEvent: number}};
  /** Free-form resumable state a resolution's multi-step effect keeps between its steps, per player. */
  effectState?: Record<PlayerId, Record<string, unknown>>;
  /** …and the same for the enactment's WORLD steps, which belong to no seat (`worldSteps`). */
  worldState?: Record<string, unknown>;
  /** The summary being assembled (copied to `lastPhase` when the phase completes). */
  summary?: SerializedPhaseSummary;
  /**
   * The seats that CLOSED the sitting EARLY (the early confirmation — `SittingAcks.offerEarly`): they owe no
   * confirmation at `done` and are admitted to the next generation the moment it begins. Absent on older saves.
   */
  closedEarly?: Array<PlayerId>;
};

/**
 * A political step that already COMMITTED (its irreversible half ran) and
 * still owes a mandatory input. Deferred actions are not serialized, so this
 * is what lets a reload rebuild the prompt instead of losing the step.
 */
export type SerializedPendingAction =
  /** The Reds' recycle: 2 cards were drawn, 2 must be discarded. */
  | {kind: 'reds-recycle'; player: PlayerId; countAction: boolean}
  /**
   * A quest was completed but the new chairman still has to pick which own
   * resolution gives up a delegate. `previous` is the player whose delegate
   * already LEFT the seat — carried here rather than in memory, because the
   * pick is routinely answered after a reload and it is what tells the other
   * players' notification apart from the one the previous holder gets.
   */
  | {kind: 'chairman-seat'; player: PlayerId; previous?: Color}
  /**
   * THE CHAIRMAN QUEST WAS COMPLETED and the player has NOT answered its gate
   * yet — so nothing of it is applied: no seat, no Agenda step, no TR, no
   * card. Unlike its two siblings this record stands BEFORE the irreversible
   * half, which is the whole point of it: the reward must not arrive while the
   * player is looking at the board (the presentation of the step lives in the
   * Parliament section, and a step played with the section off screen plays
   * into nothing). Deferred actions are not serialized, so this is also what
   * lets a reload re-raise the gate instead of losing the reward.
   */
  | {kind: 'chairman-quest'; player: PlayerId}
  /**
   * A WALK OF THE CAREER WAS TAKEN and a card of the seat's table answered it
   * with a QUESTION still unanswered (TR78 Arwind Inc.: «add 1 fighter to ANY
   * card» — N steps, N fighters, ONE question) — the steps and their bonuses
   * are paid, the card's reaction is owed. Written for every walk the
   * PARLIAMENT runs (the sitting's winner step `phase`, the chairman's quest
   * `quest`, a law's seat step `resolution`), where a save follows every
   * answer; a card's own walk (`card`) asks inside the one request that played
   * it and writes nothing. Deferred actions are not serialized: this is what
   * lets a reload re-ask the same question instead of losing the fighters
   * (`AgendaWalkReactions.rebuild`), and the answer drops it — never twice.
   * `from` / `to` say WHICH walk; `count` how many units it owes.
   */
  | {kind: 'card-reaction'; player: PlayerId; card: CardName; resource: CardResource; count: number;
      reason: 'quest' | 'phase' | 'resolution'; from: number; to: number; resolution?: string};

/**
 * ONE entry of a player's influence beyond the Agenda track: how much, and WHO
 * gave it. The source is a NAME (a card's, a colony's — the client translates
 * it), never a sentence: the Information zone lists the sources of a number
 * the player can otherwise only take on faith.
 */
export type SerializedInfluenceBonus = {amount: number; source?: string};

/**
 * THE SOFT GATES' RECORD — who has not closed sitting `generation` yet
 * (docs/claude/console/parliament-soft-gates.md). Written by the phase's
 * `finish()` (every seat of the aspect `prompts` — MarsBot never), a seat
 * leaves `pending` by ITS OWN answer to «Закрыть заседание», and the record
 * goes when nothing is owed. It outlives the phase on purpose: the next
 * generation already runs while a seat still reads its sitting, and every
 * publisher of that seat's first prompt of N+1 (the draft pick, the research
 * buy, the World Government's step) asks `Parliament.holdsSittingAck` first —
 * so a reload re-issues the confirmation FIRST and admits the seat on its
 * answer. Keyed by player id in a list (`Cloner.replacePlayerIds` remaps it).
 */
export type SerializedSittingAcks = {
  generation: number;
  /** The sitting's `SerializedPhaseSummary.seq` — the client's anchor of the walk the confirmation closes. */
  seq: number;
  /** The FINAL sitting: the confirmation is a barrier (the final greeneries wait for every seat). */
  final: boolean;
  /**
   * The game ENDS behind this sitting with no final greeneries (MarsBot's clock): a barrier too — the end waits for
   * every seat, because nothing is asked after it. Absent on every other sitting and on older saves.
   */
  endsGame?: boolean;
  /** The sitting's journal root — the confirmation's answer joins it. */
  correlationId?: number;
  pending: Array<PlayerId>;
  /** The World Government's step waits for the first player's confirmation (solar phase); cleared by the step's answer. */
  owedWorldStep?: boolean;
};

/** The road a seat holds a party's effect by (`SerializedParliament.partyEffectAccess`) — the event's own vocabulary. */
export type {PartyEffectBasis};

export type SerializedParliament = {
  version: number;
  slots: Array<SerializedSlot>;
  enacted?: ResolutionInstanceId;
  quest?: SerializedQuest;
  chairman?: PlayerId;
  /** Players whose free delegate is waiting in the lobby. */
  lobby: Array<PlayerId>;
  voteSeq: number;
  popularSupport: Partial<Record<PartyName, number>>;
  agenda: Record<PlayerId, number>;
  /**
   * INFLUENCE BEYOND THE TRACK, per player, WITH the source of each entry —
   * the twin of `grantedEffects`. An OLDER save carries the bare sum
   * (`Record<PlayerId, number>`); it is read as one entry of no name, which is
   * exactly what it was, and written back in the new shape.
   */
  influenceBonus: Record<PlayerId, number | Array<SerializedInfluenceBonus>>;
  grantedEffects: Record<PlayerId, Array<{party: PartyName; source: string}>>;
  partyActionUses: Record<PlayerId, Partial<Record<PartyName, number>>>;
  resolutionActionUses: Record<PlayerId, number>;
  deck: Array<ResolutionInstanceId>;
  discard: Array<ResolutionInstanceId>;
  phase?: SerializedPhaseProgress;
  lastPhase?: SerializedPhaseSummary;
  /** Sittings numbered so far (`SerializedPhaseSummary.seq` is monotonic across the game); absent on older saves = 0. */
  phaseSeq?: number;
  /** The finished sittings, oldest first, at most `PARLIAMENT_PHASE_HISTORY_CAP`; absent on older saves and until the first. */
  phaseHistory?: Array<SerializedPhaseSummary>;
  /** The seats that have not CLOSED the last sitting yet (the soft gates); absent when nobody owes it and on older saves. */
  sittingAcks?: SerializedSittingAcks;
  lastAdvance?: SerializedAdvance;
  pendingActions?: Array<SerializedPendingAction>;
  botMode: BotParliamentMode;
  /**
   * THE SNAPSHOT OF ACCESS (PL-112): per seat, the parties whose effect it held
   * at the last diff, each with the road it held it by. The next diff announces
   * only what changed against it — so a reload announces nothing twice, and a
   * save from before this field takes its snapshot silently on the first diff.
   */
  partyEffectAccess?: Record<PlayerId, Partial<Record<PartyName, PartyEffectBasis>>>;
};
