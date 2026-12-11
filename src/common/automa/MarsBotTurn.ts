import {CardName} from '../cards/CardName';
import {CardResource} from '../CardResource';
import {Color} from '../Color';
import {Resource} from '../Resource';
import {Tag} from '../cards/Tag';
import {TileType} from '../TileType';
import {SpaceId} from '../Types';
import {LogMessage} from '../logs/LogMessage';
import {EventSource} from '../events/EventSource';
import {EventTrigger} from '../events/GameEvent';
import {BonusCardId, TrackAction} from './AutomaTypes';

/**
 * The ordered, typed script of ONE MarsBot turn — written authoritatively by
 * the server while the turn resolves (synchronously), then exposed on
 * `MarsBotModel.lastTurn` so the client can replay it with its own pacing
 * (the "turn theater"). The client NEVER re-derives bot rules from this; it
 * only presents what already happened.
 *
 * Privacy: every step carries exclusively OPEN information — the revealed
 * card, track movements, and the public log lines of the turn. Face-down deck
 * contents never appear here.
 */

/**
 * Why MarsBot took a Failed Action. Each maps to its own full log template so
 * the journal (and the theater) always explain the cause — never a vague
 * "failed".
 */
export type FailedActionReason =
  | 'no-tags'
  | 'track-maxed'
  | 'venus-maxed'
  | 'temperature-maxed'
  | 'oceans-complete'
  | 'no-tile-space'
  | 'no-colony-tile'
  | 'milestones-claimed'
  | 'no-milestone-criteria'
  | 'awards-funded'
  | 'not-ahead-any-award';

export type MarsBotRevealedCard =
  | {kind: 'project', name: CardName}
  | {kind: 'bonus', id: BonusCardId};

/**
 * WHY a step happened — the cause anchor the client groups a turn's steps into
 * (Phase B). The server stamps it authoritatively as the turn resolves, so the
 * review builds cause → effect chains from DATA, not from step ORDER
 * (the Phase-A fallback, kept for turns recorded before this field existed):
 *  - `tag`   the i-th printed tag of the PLAYED project card (0-based);
 *  - `bonus` the bonus card's own effect;
 *  - `colony` a colony trade (Shipping Lines);
 *  - `failed` the failed-action compensation;
 *  - `delta` the Hydronetwork (Delta Project) advance;
 *  - `corporation` the bot's own corporation effect (Rule Book B).
 */
export type MarsBotStepCause =
  | {kind: 'tag', index: number}
  | {kind: 'bonus'}
  /** A chained fallback bonus card's OWN effect (Corporate Competition draws
   *  another card) — the review nests it under the parent as ONE flow. */
  | {kind: 'secondary-bonus'}
  | {kind: 'colony'}
  | {kind: 'failed'}
  | {kind: 'delta'}
  | {kind: 'corporation'}
  /**
   * LOBBYING (Turmoil Redux, docs/TURMOIL_REDUX_MARSBOT.md §3.2): the played
   * project card's cost is divisible by 3, so the bot sends a paid delegate
   * from its reserve AFTER the card resolved — its own step of the turn,
   * beside the tags, never a tag's consequence.
   */
  | {kind: 'lobbying'};

/**
 * WHY the bot's delegate went WHERE it went — the rule of the priority list
 * that decided the card (`server/parliament/BotVoteChooser.ts`, §3.3 of the
 * project document): it becomes the winning player right now · it is the
 * card it is closest to winning · the tie-breaks — a winner's reward it can
 * execute, the fewest delegates of the players, the slot closest to ENACTED.
 */
export type MarsBotVoteRule = 'win-now' | 'closest' | 'star' | 'fewest-human' | 'nearest-slot';

/**
 * The bot KEPT a delegate it was ready to send (D15) — on a FACT about the vote: nobody else can still move a
 * delegate and the bot wins whatever the passed seats can still do (`vote-decided`), or can win under none of it
 * (`out-of-reach`).
 */
export type MarsBotVoteHold = 'vote-decided' | 'out-of-reach';

/** WHY a delegate was NOT sent — every refusal names itself (never a silent nothing); a hold is the bot's own call. */
export type MarsBotVoteRefusal = 'no-seat' | 'no-resolution' | 'no-delegate' | 'not-enough-mc' | MarsBotVoteHold;

/**
 * The SEMANTIC role of a public log line captured during the turn — stamped by
 * the server (AutomaTurnLog) from the EMITTING template, so the client review
 * classifies logs from DATA, never by re-matching the message template on the
 * client (a translatable string i18n may rewrite in place):
 *  - `tie-flip` / `colony-pick-flip` — a random card FLIP for a placement tie /
 *    a colony pick (internal bookkeeping the review filters out, and tells apart
 *    from a genuine reveal);
 *  - `resource-loss` — a "${0} lost ${1} ${2}" stock deduction (labelled the
 *    "Trade cost" when it is the bot's own loss inside a colony-trade chain).
 */
/** `bonus-fate` (TR59): the played bonus card's own fate line («… уничтожена» / «… замешана обратно») — the toast
 *  drops it when its cause line already names that card. */
export type MarsBotLogRole = 'tie-flip' | 'colony-pick-flip' | 'resource-loss' | 'bonus-fate';

/** What became of a bonus card THIS turn (Phase B — resolved, not the printed rule). */
export type MarsBotBonusFate = 'discarded' | 'destroyed' | 'recurring' | 'reshuffled';

/**
 * The RESOLVED outcome of the played bonus card this turn:
 *  - `fate` — where the card went (destroyed / discarded / recurring);
 *  - `branch` — the ONE branch a multi-branch card actually took (an English
 *    i18n template + params), so the review shows «сработавшая ветка» instead
 *    of the card's full if/else rule text;
 *  - `secondaryCard` — a chained fallback bonus card this one drew (Corporate
 *    Competition), so the review presents parent → secondary as ONE flow.
 */
export type MarsBotBonusResolution = {
  fate: MarsBotBonusFate;
  branch?: {key: string, params?: ReadonlyArray<string>};
  secondaryCard?: BonusCardId;
};

/**
 * One concrete BEFORE → AFTER change the turn caused for one participant.
 * `resource` is a standard resource; `scope` says whether the STOCK or the
 * PRODUCTION moved; 'tr' is the terraform rating. Derived on the server from
 * per-player snapshots taken around the whole turn, so ANY mechanic (bonus
 * cards, tile triggers, failed-action money) is covered without per-site
 * instrumentation — and it names the TARGET explicitly, which is exactly what
 * a future multi-human game needs.
 */
export type MarsBotImpactChange = {
  resource: Resource | 'tr';
  scope: 'stock' | 'production';
  before: number;
  after: number;
};

/**
 * WHY one slice of a participant's turn changes happened — the typed origin
 * joined from the turn's recorded event chain at `finish()` time (the events
 * carry `EventSource` + the effect trigger; the snapshot diff alone cannot say
 * WHY). One cause = one engine piece: the recipient's own corporation that
 * paid out (Tharsis Republic on the bot's city), a colony bonus, a bonus
 * card's direct effect. `changes` are the SIGNED per-resource deltas this
 * cause contributed — what lets the client keep a multi-source total honest.
 */
export type MarsBotImpactCause = {
  source: EventSource;
  /** What fired a passive source (the effect-triggered parent's trigger). */
  trigger?: EventTrigger;
  changes: ReadonlyArray<{resource: Resource | 'tr'; scope: 'stock' | 'production'; amount: number}>;
};

export type MarsBotImpact = {
  target: Color;
  targetIsBot: boolean;
  changes: ReadonlyArray<MarsBotImpactChange>;
  /**
   * Per-source attribution of a NON-BOT participant's changes (the viewer's
   * «почему»), joined from the turn's event chain. Absent for the bot's own
   * impact (its story is the script itself) and on turns recorded before this
   * field existed — the client then falls back to the turn's revealed card.
   */
  causes?: ReadonlyArray<MarsBotImpactCause>;
};

/**
 * What a direct attack actually achieved:
 *  - 'hit' — resources left the target's stock (before/after are the proof);
 *  - 'nothing-to-lose' — the target simply had nothing of the kind;
 *  - 'protected' — an effect (Protected Habitats) blocked the removal;
 *  - 'target-chooses' — the loss resolves via the TARGET's own follow-up pick
 *    (Invasive Species' highest-scoring cube with SEVERAL equal-rate holders),
 *    so no amount is known yet. A single candidate is no choice at all: the
 *    bot takes it on the spot and the step is an ordinary 'hit'.
 */
export type MarsBotAttackOutcome = 'hit' | 'nothing-to-lose' | 'protected' | 'target-chooses';

/**
 * A direct attack on one participant, recorded AT THE ATTACK SITE — the
 * resolver knows the intent, so the theater names WHO was hit and what came
 * of it even when NOTHING was actually lost (no plants to take / plants
 * protected), which the end-of-turn snapshot diff cannot see (a no-op leaves
 * no diff). `resource` is a standard resource, or 'cube' — the composite
 * "highest-scoring animal/microbe resource cube" demand of Invasive Species.
 */
export type MarsBotAttack = {
  /**
   * WHO the attack landed on. ABSENT for 'nothing-to-lose': there was no
   * target — nobody at the table held the resource — and naming a seat anyway
   * (the first human) reads in a multiplayer game as «that player was singled
   * out and got lucky», which is a different, false statement.
   */
  target?: Color;
  resource: Resource | 'cube';
  /**
   * WHICH cube actually left, for a resolved `resource: 'cube'` attack. The
   * composite demand names two resource types, so an unresolved one can only
   * draw both sprites — once a cube is gone the presentation must show the ONE
   * that went. Absent for every non-cube attack and for a cube demand still
   * waiting on its target's pick.
   */
  cardResource?: CardResource;
  /**
   * WHICH CARD the cube left, for a resolved `resource: 'cube'` attack: the client counts the loss on that card's own
   * counter when the viewer's reward lands on it in the same response. Absent wherever `cardResource` is.
   */
  card?: CardName;
  /** The printed demand ("loses up to N"). */
  demanded: number;
  /** What actually left the target's stock right now (0 when blocked / deferred). */
  removed: number;
  /**
   * Stock before/after — the CARD's own cube count for a resolved 'cube'
   * attack. Omitted when the loss resolves later ('target-chooses').
   */
  before?: number;
  after?: number;
  outcome: MarsBotAttackOutcome;
};

/**
 * HOME RULE (`common/automa/AutomaFlipTags.ts`): a tag with no track flipped the top project card(s) — `card` is
 * the one whose random tracked tag `tag` gave the step (`trackIndex` on the step); `skipped` cards were flipped
 * first and had no tracked tag. Read ONLY by the bot-turn review.
 */
export type MarsBotTagFlip = {card: CardName, tag: Tag, skipped?: number};

export type MarsBotTurnStep =
  /** Empty action deck — MarsBot passes for the round. */
  | {kind: 'pass', message?: LogMessage}
  /**
   * The action-deck card flipped this turn (open from this moment on).
   * `resolution` (Phase B, bonus cards only) carries the card's resolved fate.
   */
  | {kind: 'reveal', card: MarsBotRevealedCard, message?: LogMessage, resolution?: MarsBotBonusResolution}
  /**
   * One printed tag being processed (left to right). `trackIndex` is the
   * track it advances — resolved for Wild; undefined = an unused-expansion
   * icon that is ignored.
   */
  | {kind: 'tag', tag: Tag, trackIndex?: number, cause?: MarsBotStepCause, flip?: MarsBotTagFlip}
  /**
   * A tracker moved `from` → `to`; `action` is the landed-on icon, if any.
   * `depth` (Phase B) is the cascade depth — 0 for the tag's direct advance,
   * deeper for a track action that advances again — so the review nests the
   * chain reaction from DATA instead of guessing.
   */
  | {kind: 'advance', trackIndex: number, from: number, to: number, action?: TrackAction, cause?: MarsBotStepCause, depth?: number}
  /** A Failed Action: the cause + the M€ gained (5, or 3 on Easy). */
  | {kind: 'failed', reason: FailedActionReason, mc: number, message?: LogMessage}
  /**
   * A direct attack on a participant — always recorded, even for a zero
   * outcome, so the theater never leaves "did I lose anything?" unanswered.
   */
  | {kind: 'attack', attack: MarsBotAttack, message?: LogMessage, cause?: MarsBotStepCause}
  /**
   * Ares house rule: the tile the bot just placed sits next to a hazard —
   * ONE random tag track regressed one step (the bot's equivalent of the
   * printed production cost; the regression marker guarantees the crossed
   * bonus never fires a second time on re-advance). `trackIndex`/`from`/`to`
   * are absent when every track was already at the start (nothing to
   * regress). `message` is the consumed public log line of the consequence.
   */
  | {kind: 'hazard', trackIndex?: number, from?: number, to?: number, message?: LogMessage, cause?: MarsBotStepCause}
  /** Any other public log line emitted during the turn, in order. `role` is the
   *  server-stamped semantic (flip noise / a resource loss) the review reads. */
  | {kind: 'log', message: LogMessage, cause?: MarsBotStepCause, role?: MarsBotLogRole}
  /**
   * A DELEGATE OF THE BOT SENT to a resolution (Turmoil Redux): by Party
   * Politics or by Lobbying (the human's source — the lobby's delegate, else
   * one from the reserve; always free for the bot, D14, so `cost` is 0), or
   * by an effect's grant (the reserve, free). `rules` is the TRAIL of the
   * priority list — every rule that narrowed the choice, in order, the last
   * being the one that decided; `deficit` is how many delegates of the bot
   * (this one included) make it the winning player of that card, absent when
   * no number within its supply does; `winsNow` says the verdict after the
   * placement names the bot. `message` is the journal line of the move.
   */
  | {
      kind: 'vote', resolution: string, slot: number, source: 'lobby' | 'reserve', cost: number,
      rules: ReadonlyArray<MarsBotVoteRule>, deficit?: number, winsNow: boolean, message?: LogMessage, cause?: MarsBotStepCause,
    }
  /** A delegate the bot did NOT send — it could not, or it kept it (D15) — and why (the journal line names it too). */
  | {kind: 'vote-refused', reason: MarsBotVoteRefusal, message?: LogMessage, cause?: MarsBotStepCause}
  /**
   * THE BOT COMPLETED THE CHAIRMAN QUEST in this turn (Turmoil Redux) and took
   * the office: where the seat's delegate came from (`kept` — it already held
   * the seat), which resolution gave one up, whose delegate went home
   * (`previous`), and the Agenda step it was paid.
   */
  | {
      kind: 'chairman', source: 'kept' | 'reserve' | 'lobby' | 'resolution', resolution?: string, previous?: Color,
      agenda?: {from: number, to: number, bonus?: 'tr' | 'card'}, message?: LogMessage, cause?: MarsBotStepCause,
    }
  /**
   * The turn's NET effect on one participant — every stock/production/TR
   * value that changed, as explicit before → after pairs. Appended at the end
   * of the script (the "turn results" section), one step per affected player.
   */
  | {kind: 'impact', impact: MarsBotImpact};

/** A tile this ONE turn placed on the Mars board (snapshot-diffed). */
export type MarsBotTurnTile = {
  spaceId: SpaceId;
  tileType: TileType;
  color?: Color;
};

/**
 * A PLAYER MARKER this ONE turn put on the map — a claimed, tile-less cell
 * (C18 Arcadian Communities / B22 Settlers). Carried separately from `tiles`
 * because it is a COLOUR-ONLY diff: the client must drive the shared owner-cube
 * drop (`cubeDropState`), never the tile-entrance framework, which keys on a
 * tile appearing.
 */
export type MarsBotTurnMarker = {
  spaceId: SpaceId;
  color: Color;
};

export type MarsBotParamChange = {before: number, after: number};

/**
 * The turn's BOARD-VISIBLE footprint, snapshot-diffed around the whole turn
 * (like the per-player impacts): the tiles it placed + the global-parameter
 * changes it caused. This is what lets the client STAGE visual commits — the
 * presented board/HUD advances turn-by-turn in lockstep with the turn's
 * compact notification instead of jumping to the batch total.
 */
export type MarsBotTurnVisual = {
  tiles?: ReadonlyArray<MarsBotTurnTile>;
  /** Player markers it claimed (cube-only cells) — absent when it claimed none. */
  markers?: ReadonlyArray<MarsBotTurnMarker>;
  temperature?: MarsBotParamChange;
  oxygenLevel?: MarsBotParamChange;
  oceans?: MarsBotParamChange;
  venusScaleLevel?: MarsBotParamChange;
};

/**
 * The stable per-turn key shared by BOTH sides: the client uses it to dedup /
 * archive turn notifications, the server uses it to pace the NEXT bot turn on
 * a client "I've seen this turn" ack. ONE definition so the two can never
 * drift. Unique per game session: `<botColor>:<generation>:<turn id>`.
 */
export function botTurnKey(botColor: string, turn: {generation: number, id: number}): string {
  return `${botColor}:${turn.generation}:${turn.id}`;
}

export type MarsBotTurn = {
  /** Monotonic per-game turn number — the client's replay/dedup key. */
  id: number;
  generation: number;
  /**
   * The journal group id of this turn (the whole turn resolves inside ONE
   * `events.beginAction` scope, category 'automa-turn') — the shared key that
   * links the compact turn notification, the theater replay and the journal
   * entry to the SAME script. Absent on turns recorded before this field.
   */
  correlationId?: number;
  /** The board-visible footprint of the turn (absent = nothing visible moved). */
  visual?: MarsBotTurnVisual;
  steps: ReadonlyArray<MarsBotTurnStep>;
};
