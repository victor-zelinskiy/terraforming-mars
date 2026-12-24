import {Color} from '../../common/Color';
import {Phase} from '../../common/Phase';
import {CardName} from '../../common/cards/CardName';
import {PartyName} from '../../common/turmoil/PartyName';
import {AgendaAdvanceReason, AgendaAdvanceStep} from '../../common/parliament/ParliamentTypes';
import {SpaceId} from '../../common/Types';
import {TileType} from '../../common/TileType';
import {Space} from '../boards/Space';
import {ColonyName} from '../../common/colonies/ColonyName';
import {ColonyRosterChange} from '../../common/colonies/ColonyRoster';
import {AdjacencyVpChange, TileMoveFact} from '../../common/boards/TileMove';
import {GlobalParameter} from '../../common/GlobalParameter';
import {Resource, StandardResource} from '../../common/Resource';
import {CardResource} from '../../common/CardResource';

const STANDARD_UNITS: ReadonlyArray<string> = Object.values(Resource);
const isStandardUnit = (unit: Resource | CardResource): unit is Resource => STANDARD_UNITS.includes(unit);
import {GameEvent, GameEventType, EventTrigger, EventVisibility, EventTag, JournalEntryRole, JournalActionCategory} from '../../common/events/GameEvent';
import {EventSource} from '../../common/events/EventSource';
import {CardReactionCause, CardReactionImpact, CardReactionRecord} from '../../common/models/CardReactionModel';
import {CardResourceBasis, DeckSearchFact, EventImpact, RequirementEasedFact, SkippedEffectFact} from '../../common/events/EventImpact';
import {From, isFromPlayer} from '../logs/From';
import {fromToEventSource} from './fromToEventSource';
import {IPlayer} from '../IPlayer';
import {ICard} from '../cards/ICard';

/**
 * WHAT A REACTION SCOPE'S SOURCE IS ON THE SCENE: a card or a corporation by name; an ENACTED RESOLUTION (Turmoil
 * Redux) by its catalog id in the face-key slot (`CardReactionRecord.card` — the premium face's own convention, a
 * ResolutionId never collides with a CardName); a PARTY by its name (the party's charter face). A colony, a rule: no
 * reactor — nothing rises for them.
 */
const REPLACEMENT_TRIGGERS: ReadonlySet<EventTrigger> = new Set<EventTrigger>(['terraforming-diverted', 'rating-vetoed']);

function reactionSourceOf(source: EventSource | undefined): {kind: CardReactionRecord['kind'], card: CardName} | undefined {
  if (source === undefined) {
    return undefined;
  }
  if (source.kind === 'card' || source.kind === 'corporation') {
    return {kind: source.kind, card: source.card};
  }
  if (source.kind === 'resolution') {
    return {kind: 'resolution', card: source.id as CardName};
  }
  // A PARTY's effect (Turmoil Redux, iteration 6 of «СРАБАТЫВАНИЕ КАРТЫ»): its charter face is the reactor.
  if (source.kind === 'party') {
    return {kind: 'party', card: source.name as unknown as CardName};
  }
  return undefined;
}
import {CardType} from '../../common/cards/CardType';
import type {DeltaMovementCause} from '../delta/deltaMovement';
import type {TradeDestinationSource} from '../colonies/ITradeDestination';

// Minimal structural view of the game (avoids a circular Game import). `publishCardReaction` is the card-reaction
// ring's one door (`IGame.publishCardReaction`); a clock without it (a bare recorder in a unit test) records no reaction.
type GameClock = {generation: number; phase: Phase; publishCardReaction?(record: Omit<CardReactionRecord, 'seq'>): CardReactionRecord};

// Type-only view of the ledger's cause union (the import above is erased at
// compile time, so the recorder gains no runtime dependency on the module).
type DeltaMovementCauseLike = DeltaMovementCause;

/**
 * A live correlation scope. NOT serialized. Captured by reference at
 * `game.defer()` time and restored when the deferred action runs, so an effect
 * deferred inside an action still links to that action's chain. `triggerEmitted`
 * is mutated in place (shared between the capturing deferred and the scope) so
 * a lazy `effect-triggered` marker is emitted exactly once, on first impact.
 */
type EventContext = {
  rootId: number | undefined; // correlationId; undefined until the first event resolves it
  parentId: number | undefined;
  source: EventSource | undefined;
  playerColor: Color | undefined;
  kind: 'action' | 'effect' | 'copied' | 'source';
  /**
   * THE CARD BEING COPIED, on a `'copied'` scope.
   *
   * `source` is the COPIER (Project Inspection, Viron, the Delta Project); the
   * card whose action is actually running was only ever in the emitted marker's
   * `target`, i.e. in history rather than in the live scope. Anything that needs
   * to ask «whose action is this, right now?» — and the console's stage gate
   * does — had no way to find out.
   */
  copiedCard?: CardName;
  trigger: EventTrigger | undefined;
  triggerEmitted: boolean;
  // Whether this action/copied scope has already produced its header log
  // (the first log → 'root-action', the rest → 'detail'). Unused for effects.
  rootLogEmitted: boolean;
  // The journal category stamped on this scope's root-action log.
  category: JournalActionCategory | undefined;
  /**
   * THE ROOT THIS SCOPE WAS OPENED UNDER, on a scope that is not a root itself
   * (a source override, a passive effect). A deferred action captures only the
   * TOP scope (`captureContext`), so a step queued inside `withSource` used to
   * run later with no root on the stack at all — and `currentRoot()` answered
   * «nobody's action» for a consequence of the player's own action (a colony
   * bonus's ocean, a fleet dock's reward: their TR never reached the chairman
   * quest, while the same gain made synchronously did). The scope remembers
   * its root so the question has one answer on both paths.
   */
  root?: {player: Color | undefined; category: JournalActionCategory | undefined};
  /**
   * WHAT WOKE a passive-effect scope — stated by the trigger site that knows it
   * (`Player.onCardPlayed` → the played card; `Game.addTile` → the tile and its
   * cell; a non-card tag; a scale step). Copied onto the scope's reaction record.
   */
  cause?: CardReactionCause;
  /**
   * THE REACTION RECORD of a passive-effect scope (`CardReactionRecord` — the
   * console's reaction scene), born on the scope's FIRST impact and appended
   * by every later one — a deferred gain restored under the same scope
   * (shared by reference, like `triggerEmitted`) lands after the birth.
   * `undefined` until an impact arrives: a hook that did nothing, or only
   * logged, leaves no record.
   */
  reaction?: CardReactionRecord;
};

/** Opaque handle a deferred action carries so its impact links to the live chain. */
export type CapturedEventContext = EventContext;

type RecordInput = {
  type: GameEventType;
  source?: EventSource;
  player?: Color;
  target?: {player?: Color; card?: CardName};
  trigger?: EventTrigger;
  impact: EventImpact;
  space?: SpaceId;
  tile?: TileType;
  visibility?: EventVisibility;
  tags?: ReadonlyArray<EventTag>;
  category?: JournalActionCategory;
};

/**
 * The impacts a reaction record carries, read off one event's factual impact —
 * the kinds the reaction scene can play (a stock, a production, a card
 * resource, a draw, a rating, a scale step), each addressed to `to`.
 */
function reactionImpactsOf(impact: EventImpact, to: Color, trigger?: EventTrigger): Array<CardReactionImpact> {
  const out: Array<CardReactionImpact> = [];
  // A CARD's standing skip (P57 — the channel `rating-skipped`): the refused rating step is the reaction's whole
  // impact. Any other skip stays out of the scene (a holderless resource is the journal's row, not a reaction).
  if (trigger === 'rating-skipped' && impact.skipped?.effect?.icon === 'tr' && impact.skipped.effect.amount > 0) {
    out.push({kind: 'skip', icon: 'tr', amount: impact.skipped.effect.amount, to});
  }
  for (const [resource, amount] of Object.entries(impact.stock ?? {})) {
    if (amount !== undefined && amount !== 0) {
      out.push({kind: 'stock', resource: resource as Resource, amount, to});
    }
  }
  for (const [resource, amount] of Object.entries(impact.production ?? {})) {
    if (amount !== undefined && amount !== 0) {
      out.push({kind: 'production', resource: resource as Resource, amount, to});
    }
  }
  for (const entry of impact.cardResources ?? []) {
    if (entry.amount !== 0 && entry.target !== undefined) {
      out.push({kind: 'card-resource', resource: entry.cardResource, amount: entry.amount, target: entry.target, to});
    }
  }
  if (impact.cardsDrawn !== undefined && impact.cardsDrawn !== 0) {
    out.push({kind: 'draw', amount: impact.cardsDrawn, to});
  }
  if (impact.tr !== undefined && impact.tr !== 0) {
    out.push({kind: 'tr', amount: impact.tr, to});
  }
  if (impact.globalParameter !== undefined && impact.globalParameter.steps !== 0) {
    out.push({kind: 'global', parameter: impact.globalParameter.parameter, amount: impact.globalParameter.steps, to});
  }
  return out;
}

export class EventRecorder {
  private seq = 0;
  public readonly events: Array<GameEvent> = [];
  private stack: Array<EventContext> = [];

  constructor(private game: GameClock) {}

  private get current(): EventContext | undefined {
    return this.stack[this.stack.length - 1];
  }

  // ───────────────────────── core record ─────────────────────────

  private emit(input: RecordInput, ctx: EventContext | undefined, correlationOverride?: number): GameEvent {
    const id = ++this.seq;
    const event: GameEvent = {
      id,
      generation: this.game.generation,
      phase: this.game.phase,
      type: input.type,
      impact: input.impact,
      correlationId: correlationOverride ?? ctx?.rootId ?? id,
      visibility: input.visibility ?? 'analytics',
    };
    const source = input.source ?? ctx?.source;
    if (source !== undefined) {
      event.source = source;
    }
    const player = input.player ?? ctx?.playerColor;
    if (player !== undefined) {
      event.player = player;
    }
    if (input.target !== undefined) {
      event.target = input.target;
    }
    if (input.space !== undefined) {
      event.space = input.space;
    }
    if (input.tile !== undefined) {
      event.tile = input.tile;
    }
    if (input.trigger !== undefined) {
      event.trigger = input.trigger;
    }
    if (input.tags !== undefined) {
      event.tags = input.tags;
    }
    if (input.category !== undefined) {
      event.category = input.category;
    }
    if (ctx?.parentId !== undefined) {
      event.parentId = ctx.parentId;
    }
    this.events.push(event);
    return event;
  }

  /**
   * Record an impact event under the current scope. If the scope is an effect
   * whose trigger marker hasn't been emitted yet, emit it first (lazily) so a
   * no-op hook leaves no trace while a firing hook gets a single
   * `effect-triggered` parent.
   */
  private record(input: RecordInput): GameEvent {
    const ctx = this.current;
    if (ctx !== undefined) {
      this.ensureTriggerMarker(ctx);
      this.recordReaction(input);
      // Mark impacts produced INSIDE a passive-effect scope, so the effects overlay
      // can aggregate per card EXCLUDING on-play / action gains (a card's immediate
      // `behavior` bonus runs under an 'action' scope, NOT 'effect').
      if (ctx.kind === 'effect' && input.tags?.includes('passive-effect') !== true) {
        input = {...input, tags: [...(input.tags ?? []), 'passive-effect']};
      }
    }
    return this.emit(input, this.current);
  }

  /**
   * THE REACTION RECORD (`CardReactionRecord` — the console's reaction scene):
   * an impact recorded under a passive-effect scope of a CARD (or corporation)
   * joins that scope's record — born on the first impact, appended by every
   * later one. The scope is found walking OUTWARD from the top (a nested
   * `withSource` inside the effect is transparent), stopping at an action /
   * copied-action boundary (a nested action is a different chain). An impact
   * kind the scene cannot play (a reveal, a discount, a skip) adds nothing —
   * except a CARD's own refused rating (P57, channel `rating-skipped`): that
   * skip IS the card's reaction (`skip` impact — a pulse, no token).
   */
  private recordReaction(input: RecordInput): void {
    const ctx = this.reactionScope();
    if (ctx === undefined) {
      return;
    }
    const reactor = reactionSourceOf(ctx.source);
    if (reactor === undefined || ctx.trigger === undefined || ctx.playerColor === undefined) {
      return;
    }
    // A law that REPLACES a unit (RX35 Diverted Research — the data instead of the rating) or REFUSES one (RX42 UNMI
    // Veto — the rating the seat first by rating does not gain) is told by the replaced unit's OWN scene: the struck
    // printed icon under the law's seal, the pick's receive, the named skip. A reactor rising for it would tell the
    // same moment twice (and fly the data a second time) — those gates leave no record.
    if (reactor.kind === 'resolution' && REPLACEMENT_TRIGGERS.has(ctx.trigger)) {
      return;
    }
    const to = input.player ?? ctx.playerColor;
    const impacts = reactionImpactsOf(input.impact, to, ctx.trigger);
    if (impacts.length === 0) {
      return;
    }
    if (ctx.reaction === undefined) {
      ctx.reaction = this.game.publishCardReaction?.({
        root: {
          ...(ctx.rootId === undefined ? {} : {actionId: ctx.rootId}),
          ...(ctx.root?.player === undefined ? {} : {player: ctx.root.player}),
          ...(ctx.root?.category === undefined ? {} : {category: ctx.root.category}),
        },
        owner: ctx.playerColor,
        kind: reactor.kind,
        card: reactor.card,
        channel: ctx.trigger,
        ...(ctx.cause === undefined ? {} : {cause: ctx.cause}),
        impacts: [],
      });
      if (ctx.reaction === undefined) {
        return;
      }
    }
    ctx.reaction.impacts.push(...impacts);
  }

  /** The innermost passive-effect scope the current record belongs to — `undefined` across an action boundary. */
  private reactionScope(): EventContext | undefined {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const ctx = this.stack[i];
      if (ctx.kind === 'effect') {
        return ctx;
      }
      if (ctx.kind === 'action' || ctx.kind === 'copied') {
        return undefined;
      }
    }
    return undefined;
  }

  /**
   * For an effect scope whose `effect-triggered` marker hasn't been emitted yet,
   * emit it now (lazily) so a no-op hook leaves no trace while a firing hook
   * gets exactly one marker — whether it fires via an impact event OR a log.
   */
  private ensureTriggerMarker(ctx: EventContext): void {
    if (ctx.kind === 'effect' && ctx.triggerEmitted === false) {
      const marker = this.emit(
        // (…and WHICH TILE woke it: an answer deferred behind the next tile — Lakefront Resorts', Arctic Algae's for an ocean — is
        //  still the first one's, and nothing else in the stream says so.)
        {type: 'effect-triggered', source: ctx.source, player: ctx.playerColor, trigger: ctx.trigger, impact: {}, tags: ['passive-effect'],
          ...(ctx.trigger === 'tile-placed' && ctx.cause?.space !== undefined ? {space: ctx.cause.space} : {})},
        {...ctx, triggerEmitted: true}); // emit the marker under the PARENT of the effect scope
      if (ctx.rootId === undefined) {
        ctx.rootId = marker.id;
        marker.correlationId = marker.id;
      }
      ctx.parentId = marker.id;
      ctx.triggerEmitted = true;
    }
  }

  /**
   * Bridge a {@link LogMessage} to the live correlation chain so the journal can
   * group "action → effect → result" by `correlationId` (a structured field),
   * NOT by parsing the message text. Stamps nothing for an ungrouped log (no
   * active scope) → it renders flat, exactly as today.
   */
  public stampJournal(log: {correlationId?: number; parentId?: number; role?: JournalEntryRole; category?: JournalActionCategory}): void {
    const ctx = this.current;
    if (ctx === undefined) {
      return;
    }
    this.ensureTriggerMarker(ctx);
    if (ctx.rootId !== undefined) {
      log.correlationId = ctx.rootId;
    }
    if (ctx.parentId !== undefined) {
      log.parentId = ctx.parentId;
    }
    if (ctx.kind === 'effect') {
      log.role = 'effect-result';
    } else if (ctx.rootLogEmitted === false) {
      log.role = 'root-action';
      log.category = ctx.category;
      ctx.rootLogEmitted = true;
    } else {
      log.role = 'detail';
    }
  }

  // ───────────────────────── scopes ─────────────────────────

  /**
   * True while a COALESCING scope is anywhere on the live stack — a MarsBot
   * turn (`automa-turn`) or the Mars Parliament's political phase
   * (`political-phase`): both are ONE journal entry by contract, whatever
   * nested actions they open.
   */
  private isInCoalescingScope(): boolean {
    return this.stack.some((c) => c.category === 'automa-turn' || c.category === 'political-phase');
  }

  /**
   * Begin a top-level player action (card play, blue-card action, standard
   * project). `player` is undefined for a scope nobody acts in — the Mars
   * Parliament's political phase, whose root is the sitting itself.
   */
  public beginAction(player: IPlayer | undefined, source: EventSource | undefined, opts?: {category?: JournalActionCategory; visibility?: EventVisibility}): void {
    const parent = this.current;
    /*
     * COALESCING (the strict "one journal entry per bot turn" rule, and the
     * same for a sitting of the parliament): EVERYTHING a bot turn does — a
     * milestone claim, an award funding, the Delta Project advance — must
     * group under the turn's single 'automa-turn' entry (the one with
     * «Осмотреть ход»), never root its own journal group; every step of the
     * political phase (the winner's Agenda, each seat's payout) likewise
     * groups under the sitting's 'political-phase' entry. A nested action
     * opened INSIDE such a scope therefore JOINS the chain: its 'action'
     * event keeps its own category (analytics / endgame facts unchanged) but
     * carries the ROOT's correlationId, and its scope stamps its logs as
     * details (`rootLogEmitted: true` — the root's own first log stays the
     * one root-action header). Human actions are never nested in either
     * scope, so their grouping is untouched.
     */
    if (parent !== undefined && parent.rootId !== undefined && this.isInCoalescingScope()) {
      const marker = this.emit(
        {type: 'action', source, player: player?.color, impact: {}, visibility: opts?.visibility ?? 'journal', tags: source?.kind === 'corporation' ? ['corporation'] : undefined, category: opts?.category},
        parent);
      this.stack.push({rootId: parent.rootId, parentId: marker.id, source, playerColor: player?.color, kind: 'action', trigger: undefined, triggerEmitted: true, rootLogEmitted: true, category: opts?.category});
      return;
    }
    const root = this.emit(
      {type: 'action', source, player: player?.color, impact: {}, visibility: opts?.visibility ?? 'journal', tags: source?.kind === 'corporation' ? ['corporation'] : undefined, category: opts?.category},
      this.current);
    // THE ROOT HEADS ITS OWN CHAIN. Opened inside another (non-coalescing) scope — an Ares planetary event inside the
    // card play that raised the temperature — `emit` stamped the PARENT's chain on it, while every log and event the
    // scope records below carries `root.id`: the journal then had a header whose chain held no event at all (a
    // planetary event writes one log line), and the notification feed held that header for its whole 90 s ceiling
    // («correlation 1172 stayed open … held by unknown», field 2026-10-25). The same shape `beginCopiedAction` and
    // `ensureTriggerMarker` already use.
    root.correlationId = root.id;
    this.stack.push({rootId: root.id, parentId: root.id, source, playerColor: player?.color, kind: 'action', trigger: undefined, triggerEmitted: true, rootLogEmitted: false, category: opts?.category});
  }

  /**
   * Begin a seat's PRODUCTION PHASE (TR61 — «ДОХОД — СОБЫТИЕ»): the ROOT of
   * the phase's chain — one `production-phase-income` event per player per
   * generation under the `production` category, with the phase itself as the
   * source. Everything the phase pays (the conversion, the rating's M€, the
   * production values, a card's `onProductionPhase`) is recorded under it, so
   * the journal groups the income as ONE entry, the aggregates read it per
   * generation and the console's scene plays the seat's own record. Returns
   * the root's id (the chain's correlationId — the view's record carries it).
   * Closed with `endScope()` like every action.
   */
  public beginProductionPhase(player: IPlayer): number {
    const source: EventSource = {kind: 'production'};
    const root = this.emit(
      {type: 'production-phase-income', source, player: player.color, impact: {}, visibility: 'journal', category: 'production'},
      this.current);
    this.stack.push({rootId: root.id, parentId: root.id, source, playerColor: player.color, kind: 'action', trigger: undefined, triggerEmitted: true, rootLogEmitted: false, category: 'production'});
    return root.id;
  }

  /**
   * A context that REJOINS a root recorded earlier — a resumable driver
   * continuing after an input boundary or a reload (the political phase: its
   * root is the convening, kept as `summary.correlationId`). Nothing is
   * emitted; run under `runWithContext`, every later record and log joins the
   * root's chain as a detail, and a nested `beginAction` coalesces into it.
   */
  public rejoinAction(rootId: number, source: EventSource | undefined, category: JournalActionCategory): CapturedEventContext {
    return {rootId, parentId: rootId, source, playerColor: undefined, kind: 'action', trigger: undefined, triggerEmitted: true, rootLogEmitted: true, category};
  }

  /**
   * RE-OPEN an action recorded earlier, by its event — a step that ASKED, asked again by a load. Nothing is emitted:
   * what follows is recorded under that event, in its chain. `false` (and nothing opened) when the stream holds no
   * such action — the caller begins one, as a save from before this was kept does. Closed with `endScope()`.
   */
  public reopenAction(actionId: number, player: IPlayer | undefined, source: EventSource | undefined, category: JournalActionCategory): boolean {
    const action = this.events.find((event) => event.id === actionId && event.type === 'action');
    if (action === undefined) {
      return false;
    }
    this.stack.push({
      rootId: action.correlationId ?? action.id, parentId: action.id, source, playerColor: player?.color,
      kind: 'action', trigger: undefined, triggerEmitted: true, rootLogEmitted: true, category,
    });
    return true;
  }

  /**
   * Begin a copied/repeated action (VIRON, Project Inspection). Emits an eager
   * `copied-action` marker (we know the corp is acting and which card it
   * copies) and roots the copied impact at it — so corp-impact aggregation
   * attributes the copied card's gains to the copying corporation even across
   * the card-pick input boundary.
   */
  public beginCopiedAction(player: IPlayer, source: EventSource, copiedCard: ICard): void {
    const ctx = this.current;
    const marker = this.emit(
      {type: 'copied-action', source, player: player.color, target: {card: copiedCard.name}, impact: {}, visibility: 'journal', tags: ['corporation', 'copy'], category: 'copied-action'},
      ctx);
    const rootId = ctx?.rootId ?? marker.id;
    if (ctx?.rootId === undefined) {
      marker.correlationId = marker.id;
    }
    this.stack.push({rootId, parentId: marker.id, source, playerColor: player.color, kind: 'copied', trigger: undefined, triggerEmitted: true, rootLogEmitted: false, category: 'copied-action', copiedCard: copiedCard.name});
  }

  /** Begin a passive-effect scope (lazy: nothing is emitted unless the hook acts). `cause` — what woke it, when the site knows. */
  public beginEffect(player: IPlayer, source: EventSource | undefined, trigger: EventTrigger, cause?: CardReactionCause): void {
    const parent = this.current;
    this.stack.push({rootId: parent?.rootId, parentId: parent?.parentId, source, playerColor: player.color, kind: 'effect', trigger, triggerEmitted: false, rootLogEmitted: true, category: undefined, root: this.currentRoot(), ...(cause === undefined ? {} : {cause})});
  }

  public endScope(): void {
    this.stack.pop();
  }

  /**
   * Run `fn` wrapped in a passive-effect scope. `cause` — what woke the hook, when the trigger site knows it (the
   * played card, the placed tile and its cell, the added tag, the raised scale): it rides the scope's reaction record.
   */
  public withEffect<T>(player: IPlayer, sourceCard: ICard, trigger: EventTrigger, fn: () => T, cause?: CardReactionCause): T {
    const kind = sourceCard.type === CardType.CORPORATION ? 'corporation' : 'card';
    return this.withEffectSource(player, {kind, card: sourceCard.name, owner: player.color}, trigger, fn, cause);
  }

  /**
   * `withEffect` for a passive effect whose source is NOT a card in a tableau
   * — a Turmoil Redux party effect, an enacted resolution's passive. Same
   * scope, same lazy `effect-triggered` marker, same attribution: the effect
   * framework (stats, journal, notifications, forecast) reads the source kind
   * and never needs a card name.
   */
  public withEffectSource<T>(player: IPlayer, source: EventSource, trigger: EventTrigger, fn: () => T, cause?: CardReactionCause): T {
    this.beginEffect(player, source, trigger, cause);
    try {
      return fn();
    } finally {
      this.endScope();
    }
  }

  /**
   * THE ROOT of the live chain: the outermost action / copied-action scope —
   * who is acting and under which journal category. `undefined` outside any
   * action (setup, a phase driver running scope-less). The Turmoil Redux quest
   * tracker asks this to decide whether a mutation was the player's OWN action.
   */
  public currentRoot(): {player: Color | undefined; category: JournalActionCategory | undefined} | undefined {
    for (const ctx of this.stack) {
      if (ctx.kind === 'action' || ctx.kind === 'copied') {
        return {player: ctx.playerColor, category: ctx.category};
      }
    }
    // A scope restored ALONE by a deferred action (see `EventContext.root`).
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const root = this.stack[i].root;
      if (root !== undefined) {
        return root;
      }
    }
    return undefined;
  }

  /** True while ANY scope on the live stack carries a source of `kind`. */
  public hasSourceOnStack(kind: EventSource['kind']): boolean {
    return this.stack.some((ctx) => ctx.source?.kind === kind);
  }

  /** True while a PASSIVE-EFFECT scope on the live stack fired on `trigger` (the channel the hook was asked on). */
  public hasEffectTriggerOnStack(trigger: EventTrigger): boolean {
    return this.stack.some((ctx) => ctx.kind === 'effect' && ctx.trigger === trigger);
  }

  /**
   * Run `fn` with an explicit source OVERRIDE for nested mutations that carry no
   * `from` of their own — e.g. space-bonus or ocean-adjacency resource gains,
   * which should read as "Бонус клетки" / "Бонус океанов" rather than be
   * attributed to the surrounding action. Same correlation chain; logs inside
   * stay 'detail'.
   */
  public withSource<T>(source: EventSource, fn: () => T): T {
    const parent = this.current;
    this.stack.push({
      rootId: parent?.rootId, parentId: parent?.parentId, source, playerColor: parent?.playerColor,
      kind: 'source', trigger: undefined, triggerEmitted: true, rootLogEmitted: true, category: undefined,
      root: this.currentRoot(),
    });
    try {
      return fn();
    } finally {
      this.endScope();
    }
  }

  /**
   * THE CHAIRMAN'S SEAT CHANGED HANDS (Turmoil Redux). `previous` is the
   * player whose delegate LEFT the seat and went back to their reserve —
   * absent when the office was empty or kept by the same player, which is
   * exactly the case where nobody has lost anything and no card says so.
   */
  public recordChairmanSeated(player: IPlayer, previous?: Color): void {
    this.record({
      type: 'chairman-seated',
      player: player.color,
      impact: {},
      ...(previous === undefined ? {} : {target: {player: previous}}),
    });
  }

  /**
   * THE AGENDA MARKER WALKED (Turmoil Redux) — one event per walk, written by
   * `ChairmanSeat.walkAgenda` after the last step, under the live scope: the
   * parliament's for the sitting and the quest, the CARD's for a card's walk
   * (so the journal row and the rival's notification name the card).
   */
  public recordAgendaAdvanced(player: IPlayer, walk: {from: number; to: number; steps: ReadonlyArray<AgendaAdvanceStep>; influence?: number}, reason: AgendaAdvanceReason): void {
    this.record({type: 'agenda-advanced', player: player.color, impact: {agenda: {
      from: walk.from, to: walk.to, steps: [...walk.steps], reason, ...(walk.influence === undefined ? {} : {influence: walk.influence}),
    }}, visibility: 'journal'});
  }

  /**
   * INFLUENCE BEYOND THE CAREER WAS GIVEN (Turmoil Redux, T05): the seat's whole influence before → after, under the
   * live scope (the card's play — the journal row and a rival's notification name the card). Written only by
   * `ReduxPoliticalOps.addInfluenceBonus`.
   */
  public recordInfluenceChanged(player: IPlayer, change: {before: number; after: number; amount: number}): void {
    this.record({type: 'influence-changed', player: player.color, impact: {influence: {...change}}, visibility: 'journal'});
  }

  /**
   * AN EFFECT PLACED DELEGATES ON A RESOLUTION (Turmoil Redux — a colony's
   * grant, a card's play): recorded under the live scope, so the fact joins
   * the chain of the action that caused it and names that action's source.
   * Written only by `parliament/PlaceDelegatesOnResolution`.
   */
  public recordDelegatesPlaced(player: IPlayer, count: number, resolution: string): void {
    this.record({type: 'delegates-placed', player: player.color, impact: {delegates: {count, resolution}}, visibility: 'journal'});
  }

  /**
   * A CARD PLACED NEUTRAL DELEGATES ON A RESOLUTION (Turmoil Redux TR31
   * Nationalist Movement): `player` is whose effect it was, the cubes are the
   * neutral player's (`impact.delegates.neutral`). Recorded under the live
   * scope — the card's play. Written only by `parliament/RallyNeutralDelegates`.
   */
  public recordNeutralDelegatesPlaced(player: IPlayer, count: number, resolution: string): void {
    this.record({type: 'neutral-delegates-placed', player: player.color, impact: {delegates: {count, resolution, neutral: true}}, visibility: 'journal'});
  }

  /**
   * AN EFFECT ADDED NEUTRAL DELEGATES TO A PARTY'S POPULAR SUPPORT (Turmoil
   * Redux TR03). `player` is the one whose effect it was — the support itself
   * is nobody's. Written only by `parliament/PlaceDelegatesOnResolution`'s
   * `payPopularSupport` — the one payout of a card's support (its own step and
   * TR31's rally both pay through it).
   */
  public recordPopularSupportGained(player: IPlayer, party: PartyName, gained: number, total: number): void {
    this.record({type: 'popular-support-gained', player: player.color, impact: {popularSupport: {party, gained, total}}, visibility: 'journal'});
  }

  /**
   * …AND ITS PAIR: AN EFFECT DISCARDED NEUTRAL DELEGATES FROM A PARTY'S
   * POPULAR SUPPORT (Turmoil Redux TR12 Party Sanctions) — `count` returned to
   * the common supply, the area holds `total` after it. The same impact, the
   * delta signed negative. Written only by `parliament/DiscardPopularSupport`.
   */
  public recordPopularSupportDiscarded(player: IPlayer, party: PartyName, count: number, total: number): void {
    this.record({type: 'popular-support-discarded', player: player.color, impact: {popularSupport: {party, gained: -count, total}}, visibility: 'journal'});
  }

  /**
   * A CARD TOOK ONE DELEGATE OFF THE TABLE (Turmoil Redux TR72 Banned Delegate:redux). `player` is whose effect it
   * was; `victim` the seat whose cube left — absent for a neutral cube and for the actor's own (nobody else lost
   * anything), so the event names a target exactly where a rival's notification has an addressee. Written only by
   * `parliament/RemoveDelegate`.
   */
  public recordDelegateRemoved(player: IPlayer, removed: NonNullable<EventImpact['delegateRemoved']>, victim?: Color): void {
    this.record({
      type: 'delegate-removed',
      player: player.color,
      impact: {delegateRemoved: removed},
      ...(victim === undefined ? {} : {target: {player: victim}}),
      visibility: 'journal',
    });
  }

  /**
   * THE SEAT PUT ITS CUBE ON A PARTY'S BANNER (Turmoil Redux Septem Tribus:redux). Written only where the cube's
   * grant is made (`parliament/PlaceBannerCube`, the card's `onResolutionWon`) — once per cube: a banner already
   * holding the seat's cube records nothing.
   */
  public recordBannerCube(player: IPlayer, party: PartyName): void {
    this.record({type: 'banner-cube-placed', player: player.color, impact: {bannerCube: {party}}, visibility: 'journal'});
  }

  /**
   * A SEAT GAINED / LOST A PARTY'S EFFECT (Turmoil Redux — PL-112). Written
   * only by `Parliament.announceAccessChanges` — the ONE diff of the law of
   * access against its snapshot — inside the root it opens for the line
   * («0 gains the 1 party effect …»), so the owner's notification and
   * the rival's journal entry stand on a group of their own.
   */
  public recordPartyEffectChanged(player: IPlayer, gained: boolean, partyEffect: NonNullable<EventImpact['partyEffect']>): void {
    this.record({type: gained ? 'party-effect-gained' : 'party-effect-lost', player: player.color, impact: {partyEffect}, visibility: 'journal'});
  }

  /**
   * THE SEATS UNDER A RATING VETO MOVED (Turmoil Redux RX42 UNMI Veto): a
   * rating rose or fell and the seats first by rating are not the seats they
   * were. `player` is the seat whose rating moved, `source` the standing law;
   * `ratingVeto` names who entered the veto, who left it and the whole set
   * now. Written only by the rating funnel's own watch
   * (`parliament/ratingVetoGate.withRatingVetoWatch`) — inside the live chain
   * when a chain stands (a card's play, a sitting's step), a root of its own
   * when none does. Journal-visible, never a delta.
   */
  public recordRatingVetoChanged(player: IPlayer, source: EventSource, ratingVeto: NonNullable<EventImpact['ratingVeto']>): void {
    this.record({type: 'rating-veto-changed', source, player: player.color, impact: {ratingVeto}, visibility: 'journal'});
  }

  /**
   * A TRADE FLEET LANDED ON A CARD (Turmoil Redux — a fleet dock: TR06 Water
   * Hauling and its sisters). Recorded under the card's own source inside the
   * trade's chain, so the journal's row and the rival's notification name the
   * card the fleet went to. Written only by `colonies/FleetDock.dockFleet`.
   */
  public recordFleetDocked(player: IPlayer, card: ICard): void {
    this.record({type: 'fleet-docked', player: player.color, target: {card: card.name}, impact: {}, visibility: 'journal'});
  }

  /**
   * A CARD EFFECT MOVED A COLONY TILE'S TRACK (Turmoil Redux TR07 Colony
   * Sponsors): recorded under the live scope, so the fact joins the chain of
   * the play that caused it and names that play's card. Two writers:
   * `deferredActions/MaximizeColonyTrack` (one chosen tile, to its top) and
   * Prelude 2 P48 Early Colonization (every active tile +2, one event per
   * tile that moved).
   */
  public recordColonyTrackMoved(player: IPlayer, colony: ColonyName, before: number, after: number): void {
    this.record({type: 'colony-track-moved', player: player.color, impact: {colonyTrackMove: {colony, before, after}}, visibility: 'journal'});
  }

  /**
   * THE COLONY ROSTER CHANGED — a tile entered the game, left it, or was
   * replaced in its slot. Recorded under the live scope (the card or the
   * corporation whose effect it was); `source` names the giver where no scope
   * is live (the solo setup trim is the game's own rule). `player` is absent
   * for a change nobody made. Written only by the roster's three writers
   * (`ColoniesHandler.seatColonyTile` / `retireColonyTile` / `replaceColonyTile`).
   */
  public recordColonyRosterChanged(player: IPlayer | undefined, change: ColonyRosterChange, source?: EventSource): void {
    this.record({type: 'colony-roster-changed', player: player?.color, source, impact: {colonyRoster: change}, visibility: 'journal'});
  }

  /**
   * NO SILENT LOSS, the live half: an effect of `player`'s that could not
   * apply (no holder, no target). Recorded under the live scope, so the fact
   * joins the play's own chain — the journal row and the notification name it
   * where the action is told. Journal-visible; nothing moved, so no delta.
   * Written only by `deferredActions/skippedEffect.recordSkippedEffect`.
   */
  public recordEffectSkipped(player: IPlayer, skipped: SkippedEffectFact): void {
    this.record({type: 'effect-skipped', player: player.color, impact: {skipped}, visibility: 'journal'});
  }

  /**
   * A CONDITIONAL DRAW SEARCH of `player`'s ran (PL-033): the rule, the
   * counts, the thrown-away cards by name, the exhaustion. Recorded under the
   * live scope, so it joins the play's / action's own chain — the journal
   * draws it as ONE row under the root, for the owner and the rivals alike
   * (the discards are public by the rules). Written only by
   * `DrawCards.keepAll` for a SEARCH — never for a plain private draw. No
   * scope → no root to stand under → nothing recorded (like a scope-less
   * draw). Journal-visible; nothing moved, so no delta.
   */
  public recordDeckSearched(player: IPlayer, deckSearch: DeckSearchFact): void {
    if (!this.hasContext() || (deckSearch.revealed === 0 && deckSearch.exhausted !== true)) {
      return;
    }
    this.record({type: 'deck-searched', player: player.color, impact: {deckSearch}, visibility: 'journal'});
  }

  /**
   * Record a tile placement (carries the space for "show on map" + the tile type).
   * `colonyTile` — the colony tile the tile was placed ON (Turmoil Redux TR22
   * Nova City; `Game.simpleAddTile` reads it off `IColony.tiles`): the cell is
   * then a hosted one and the readers name the colony tile, not the map.
   */
  public recordTilePlaced(player: IPlayer, space: Space, tile: TileType, colonyTile?: ColonyName, adjacencyVp?: ReadonlyArray<AdjacencyVpChange>): void {
    const impact: EventImpact = colonyTile === undefined ? {tilesPlaced: 1} : {tilesPlaced: 1, colonyTile};
    // THE CAPITALS' RECOUNT (PL-141): an ocean placed beside somebody's Capital — a fact of this placement.
    if (adjacencyVp !== undefined && adjacencyVp.length > 0) {
      impact.adjacencyVp = adjacencyVp;
    }
    this.record({type: 'tile-placed', player: player.color, impact, space: space.id, tile, tags: ['terraforming']});
  }

  /**
   * Record a tile REMOVAL (an ocean lifted off the board — the Reds' action,
   * RX33, Kaguya Tech): the cell it left and what stood there, journal-visible;
   * nothing was placed. `adjacencyVp` — the Capitals the removal recounted
   * (PL-141), the same fact a placement states.
   */
  public recordTileRemoved(player: IPlayer, space: Space, tile: TileType, adjacencyVp?: ReadonlyArray<AdjacencyVpChange>): void {
    const impact: EventImpact = adjacencyVp !== undefined && adjacencyVp.length > 0 ? {adjacencyVp} : {};
    this.record({type: 'tile-removed', player: player.color, impact, space: space.id, tile, visibility: 'journal', tags: ['terraforming']});
  }

  /**
   * A TILE MOVED from one cell to another (Turmoil Redux TR14 Re-settlement):
   * recorded IN PLACE OF `tile-placed`, under the live scope (the card whose
   * effect it was). `space` / `tile` are the destination's, so «show on map»
   * and the trigger attribution read the landing; `impact.tileMove` names both
   * cells. No `tilesPlaced` — a moved tile is not a new one. Journal-visible.
   * Written only by `Game.moveCityTile` (through `simpleAddTile`).
   */
  public recordTileMoved(player: IPlayer, move: TileMoveFact): void {
    this.record({type: 'tile-moved', player: player.color, impact: {tileMove: move}, space: move.to, tile: move.tileType, visibility: 'journal', tags: ['terraforming']});
  }

  /**
   * Run `fn` (the copied card's action) wrapped in a copied-action scope.
   *
   * ⚠️ THE SCOPE CLOSES WHEN `fn` RETURNS, and a copier that RETURNS its
   * prompt hands it to the queue afterwards — so that first prompt is raised
   * OUTSIDE the scope and `Player.setWaitingFor` cannot attribute it. A copier
   * that wants the attribution to survive later input boundaries too must
   * `player.defer(...)` INSIDE `fn` (the Hydronetwork's reuse does); for the
   * ones that return, the result is stamped here so at least the copy's own
   * first question always names the card it belongs to.
   */
  public withCopiedAction<T>(player: IPlayer, corp: ICard, copiedCard: ICard, fn: () => T): T {
    const kind = corp.type === CardType.CORPORATION ? 'corporation' : 'card';
    return this.withCopiedActionFrom(player, {kind, card: corp.name, owner: player.color}, copiedCard, fn);
  }

  /**
   * …and the same, for a copier that is NOT a card in anybody's tableau.
   *
   * The Hydronetwork's stage-7 reuse is a GLOBAL SUBSYSTEM action: the module's
   * own card is never played, so requiring an `ICard` made the copy silently
   * degrade to no scope at all — and with it went the `copiedActionSource` stamp
   * every prompt of that copy depends on. It cost a green unit spec that had
   * pushed the card into the tableau to make itself pass, and an e2e that read
   * `stamp=undefined` off the wire to catch it.
   */
  public withCopiedActionFrom<T>(player: IPlayer, source: EventSource, copiedCard: ICard, fn: () => T): T {
    this.beginCopiedAction(player, source, copiedCard);
    try {
      const out = fn();
      const asInput = out as unknown as {type?: unknown, copiedActionSource?: CardName, eventScope?: CapturedEventContext};
      if (asInput !== undefined && asInput !== null &&
          typeof asInput === 'object' && typeof asInput.type === 'string') {
        asInput.copiedActionSource ??= copiedCard.name;
        // …AND ITS ANSWER RUNS INSIDE THE COPY: the prompt is set after this scope has closed, and what the answer did — Veynon
        // Dynamics' mech, copied by Cargo Mechs, onto Cargo Mechs — was recorded as the copier's own, outside the copy.
        asInput.eventScope ??= this.captureContext();
      }
      return out;
    } finally {
      this.endScope();
    }
  }

  // ───────────────── deferred correlation propagation ─────────────────

  /** Snapshot the live scope (by reference) for a deferred action to carry. */
  public captureContext(): EventContext | undefined {
    return this.current;
  }

  /**
   * THE ROOT ID of the live chain — the `correlationId` every event recorded
   * right now carries: the MERGE KEY of the card-intake law («ОДНО ДЕЙСТВИЕ —
   * ОДИН ЗАБОР», `Player.enqueueCardDrawReveal`). Read off the innermost
   * scope that knows it (a passive-effect scope restored alone by a deferred
   * action still carries its parent's root); `undefined` outside any chain —
   * a draw made there merges with nothing.
   */
  public currentRootId(): number | undefined {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const rootId = this.stack[i].rootId;
      if (rootId !== undefined) {
        return rootId;
      }
    }
    return undefined;
  }

  /** Restore a captured scope around a deferred action's execution. */
  public runWithContext<T>(ctx: EventContext | undefined, fn: () => T): T {
    if (ctx === undefined) {
      return fn();
    }
    this.stack.push(ctx);
    try {
      return fn();
    } finally {
      this.stack.pop();
    }
  }

  // ───────────────────────── chokepoint helpers ─────────────────────────

  private hasContext(): boolean {
    return this.current !== undefined;
  }

  /** The source of the active action/effect scope, if any — used to attribute a
   *  TR gain to the card/corp/effect currently executing (for the score breakdown). */
  public currentSource(): EventSource | undefined {
    return this.current?.source;
  }

  /**
   * THE CARD WHOSE ACTION IS BEING COPIED RIGHT NOW, if any.
   *
   * Walks OUTWARD from the top: a copied action routinely opens scopes of its
   * own (a passive effect, a nested source), and the copy is then the parent —
   * asking only `this.current` would answer «none» for exactly the prompts that
   * are deepest inside it.
   *
   * This is what lets EVERY prompt a copied action raises name its card without
   * a single card marking anything: `Player.setWaitingFor` stamps it, so a card
   * that does not exist yet is covered the day it is written.
   */
  public currentCopiedCard(): CardName | undefined {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const ctx = this.stack[i];
      if (ctx.kind === 'copied') {
        return ctx.copiedCard;
      }
      // An ACTION scope below is a different action — the copy, if any, is not
      // this prompt's. (An `effect` / `source` scope is transparent: it runs
      // INSIDE whatever opened it.)
      if (ctx.kind === 'action') {
        return undefined;
      }
    }
    return undefined;
  }

  public recordResourceDelta(player: IPlayer, resource: Resource | StandardResource, amount: number, production: boolean, from?: From, stealing?: boolean, after?: number): void {
    if (amount === 0) {
      return;
    }
    const source = fromToEventSource(from, player.color);
    // A cross-player delta carrying another player's `from` is never loose
    // bookkeeping — a LOSS is an attack the VICTIM must be told about (the
    // "you were attacked" red card), and a GAIN handed over by a foreign
    // player is a payout its recipient must hear too. Never drop either even
    // if the active scope was lost across an input boundary (e.g. a deferred
    // attack resolved after a SelectPlayer) — for a steal the `target` below
    // still attributes the attacker.
    const crossPlayerTouch = isFromPlayer(from) && from.player.color !== player.color;
    // Loose internal bookkeeping (no source, no active action/effect) is not analytics-meaningful.
    if (source === undefined && !this.hasContext() && !crossPlayerTouch) {
      return;
    }
    const impact: EventImpact = production ?
      {production: {[resource]: amount}} :
      {stock: {[resource]: amount}};
    // Before/after snapshot, captured live (the chokepoint already mutated the value,
    // so `after` is the current value and `before = after − amount`). Lets a loss read
    // "plants 506 → 504", not just "−2".
    if (after !== undefined) {
      impact.snapshot = {resource, scope: production ? 'production' : 'stock', before: after - amount, after};
    }
    const target = stealing && from !== undefined && 'player' in from ? {player: from.player.color} : undefined;
    this.record({
      type: production ? 'production-changed' : 'resource-changed',
      source, player: player.color, target, impact,
      tags: production ? ['production'] : undefined,
    });
  }

  /**
   * Record a PUBLIC card reveal / show / search (PublicPlans shows hand, SearchForLife
   * / AsteroidDeflectionSystem reveal the deck top) — counts + semantics ONLY, never
   * card names (so nothing private leaks; the public names ride the log's CARD tokens).
   * Attributed to the source card under the active scope. Tagged `reveal` (analytics-
   * only — excluded from the journal route: it carries counts, no names, so it could
   * not name what was revealed). A CONDITIONAL DRAW SEARCH is NOT this event: it has
   * its own journal-visible fact, {@link recordDeckSearched} (PL-033).
   * NEVER called for a private draw, so a private draw can't become a public fact.
   */
  public recordCardReveal(player: IPlayer, source: ICard, reveal: {origin: 'deck' | 'hand' | 'prelude'; result: 'discarded' | 'shown' | 'kept' | 'revealed'; count: number; found?: boolean}): void {
    if (reveal.count <= 0) {
      return;
    }
    const kind = source.type === CardType.CORPORATION ? 'corporation' : 'card';
    this.emit({
      type: 'card-revealed',
      source: {kind, card: source.name, owner: player.color},
      player: player.color,
      impact: {reveal},
      tags: ['reveal'],
    }, this.current);
  }

  /**
   * A loss MarsBot pays in its ENGINE'S currency — its storage areas, its M€ supply standing in — recorded as what a
   * player at the table loses: the UNIT ATTACKED (the owner, 2026-10-30: the bot is one more player; how its engine pays
   * is never shown). A standard resource reads as that resource's stock (`resource-changed`, the attackable stock as its
   * before / after); a card resource as a card-resource loss on no card (the bot holds none). `lost` > 0.
   */
  public recordBotStandInLoss(bot: IPlayer, unit: Resource | CardResource, lost: number, before: number, from?: From, stealing?: boolean): void {
    if (lost <= 0) {
      return;
    }
    if (isStandardUnit(unit)) {
      this.recordResourceDelta(bot, unit, -lost, false, from, stealing, before - lost);
      return;
    }
    const source = fromToEventSource(from, bot.color);
    const crossPlayerTouch = isFromPlayer(from) && from.player.color !== bot.color;
    if (source === undefined && !this.hasContext() && !crossPlayerTouch) {
      return;
    }
    this.record({
      type: 'card-resource-changed',
      source, player: bot.color,
      impact: {cardResources: [{cardResource: unit as CardResource, amount: -lost}]},
      tags: ['card-impact'],
    });
  }

  public recordCardResourceDelta(player: IPlayer, card: ICard, amount: number, from?: From, basis?: CardResourceBasis): void {
    if (amount === 0 || card.resourceType === undefined) {
      return;
    }
    const source = fromToEventSource(from, player.color);
    // A cross-player card-resource delta carrying a foreign `from` is never
    // dropped, whatever its sign — mirrors recordResourceDelta's
    // crossPlayerTouch rescue (a loss is an attack the victim must hear; a
    // gain a foreign player handed over must reach its recipient too).
    const crossPlayerTouch = isFromPlayer(from) && from.player.color !== player.color;
    if (source === undefined && !this.hasContext() && !crossPlayerTouch) {
      return;
    }
    // Deliberately NO `target` here: in this pipeline `target.player` means
    // «the resource MOVED to that player» (steal/transfer semantics), which a
    // destroy-style removal is not. In the ordinary in-scope case the
    // attacker is attributable via the chain's source; the rescue only keeps
    // the loss RECORDED when the scope was lost.
    this.record({
      type: 'card-resource-changed',
      source, player: player.color,
      // `basis` — the count a rule paid by («for each adjacent city», TR21): the journal's «· for 3 adjacent cities».
      impact: {cardResources: [{cardResource: card.resourceType, target: card.name, amount, ...(basis !== undefined ? {basis} : {})}]},
      tags: ['card-impact'],
    });
  }

  public recordTrDelta(player: IPlayer, steps: number, from?: From): void {
    if (steps === 0) {
      return;
    }
    const source = fromToEventSource(from, player.color);
    if (source === undefined && !this.hasContext()) {
      return;
    }
    this.record({type: 'tr-changed', source, player: player.color, impact: {tr: steps}, tags: ['terraforming']});
  }

  /**
   * ONE committed movement on the Delta Project («Гидросеть») track — the
   * canonical machine-readable movement fact, emitted by the movement ledger
   * (`delta/deltaMovement.ts`) for BOTH directions. `steps` is SIGNED
   * (negative = a retreat). The mover is the event's `player`; for a
   * `card-attack` cause the ATTACKER rides `target.player` + `source.owner`,
   * so the victim's notification and a future journal read the whole story
   * structurally — never from a localized log line.
   */
  public recordDeltaPositionChange(player: IPlayer, movement: {from: number, to: number, steps: number, cause: DeltaMovementCauseLike}): void {
    const cause = movement.cause;
    const source: EventSource =
      cause.kind === 'card' ? {kind: 'card', card: cause.card, owner: player.color} :
        cause.kind === 'card-attack' ? {kind: 'card', card: cause.card, owner: cause.by} :
          {kind: 'card', card: CardName.DELTA_PROJECT, owner: player.color};
    this.record({
      type: 'delta-position-changed',
      source,
      player: player.color,
      target: cause.kind === 'card-attack' ? {player: cause.by} : undefined,
      impact: {deltaPosition: {from: movement.from, to: movement.to, steps: movement.steps}},
      tags: cause.kind === 'card-attack' ? ['attack'] : undefined,
      visibility: 'journal',
    });
  }

  /**
   * The canonical MODULAR FLOODGATES blockade fact (`delta-blockade-changed`).
   * Grammar mirrors {@link recordDeltaPositionChange}: the event's `player` is
   * the BLOCKED one; for a placement the deployer is the attacker
   * (`target.player` + `source.owner`, tag `attack`) — which is what routes
   * the victim's targeted negative notification with no card-specific wiring.
   * An expiration is the same fact in its quiet phase: journal-visible,
   * never an attack, never a notification.
   */
  public recordDeltaBlockade(player: IPlayer, opts: {phase: 'placed' | 'expired', by: Color, card: CardName, untilGeneration: number}): void {
    this.record({
      type: 'delta-blockade-changed',
      source: {kind: 'card', card: opts.card, owner: opts.by},
      player: player.color,
      target: opts.phase === 'placed' ? {player: opts.by} : undefined,
      impact: {deltaBlockade: {phase: opts.phase, untilGeneration: opts.untilGeneration}},
      tags: opts.phase === 'placed' ? ['attack'] : undefined,
      visibility: 'journal',
    });
  }

  public recordCardsDrawn(player: IPlayer, count: number, from?: From, opts?: {externalIntake?: boolean, revealed?: boolean}): void {
    if (count === 0) {
      return;
    }
    const source = fromToEventSource(from, player.color);
    if (source === undefined && !this.hasContext()) {
      return;
    }
    // An intake-delivered draw is presented by the mandatory take prompt, a kept-whole draw by the drawn-cards reveal
    // (P53 · FL) — the tags are what let the recipient's band builder skip the duplicate «+N cards» chip while the
    // journal keeps the event as usual.
    const tags: Array<EventTag> = [];
    if (opts?.externalIntake === true) {
      tags.push('external-intake');
    }
    if (opts?.revealed === true) {
      tags.push('revealed');
    }
    this.record({
      type: 'cards-drawn', source, player: player.color, impact: {cardsDrawn: count},
      tags: tags.length > 0 ? tags : undefined,
    });
  }

  /**
   * Cards left the player's hand by a RULE (`DiscardCards`) — the count, never the names (P53 · ledger FL, PL-186:
   * the impact field existed and nothing wrote it). `auto` — no question was asked; `revealed` — the discarded card
   * stood in the recipient's drawn-cards reveal, which names it «Сброшена» on screen.
   */
  public recordCardsDiscarded(player: IPlayer, count: number, opts: {auto: boolean, revealed: boolean}): void {
    if (count === 0 || !this.hasContext()) {
      return;
    }
    const tags: Array<EventTag> = [];
    if (opts.auto) {
      tags.push('auto-discard');
    }
    if (opts.revealed) {
      tags.push('revealed');
    }
    this.record({
      type: 'cards-discarded', player: player.color, impact: {cardsDiscarded: count},
      tags: tags.length > 0 ? tags : undefined,
    });
  }

  /** Record a discount (the M€ saving) applied to a played card / project. A
   *  discount is a passive CARD effect, so it carries the 'passive-effect' tag for
   *  the effects overlay (which excludes on-play / action gains). */
  public recordDiscount(player: IPlayer, source: EventSource, saved: number, target?: CardName): void {
    if (saved <= 0) {
      return;
    }
    this.record({
      type: 'discount-applied',
      source, player: player.color,
      target: target !== undefined ? {card: target} : undefined,
      impact: {megacreditsSaved: saved},
      tags: source.kind === 'corporation' ? ['discount', 'corporation', 'passive-effect'] : ['discount', 'passive-effect'],
    });
  }

  /**
   * A CARD WAS PLAYED THANKS TO A REQUIREMENT MODIFIER (TR49 class) — one
   * event per modifier `source`, its eased requirements in `fact`. Under the
   * play's own scope, so it joins the play's chain: the journal draws its row
   * under the root, a rival's notification names the modifier. A PASSIVE
   * effect of the modifier (like a discount), so the effects overlay counts
   * it as one of its triggers. Written only by `Player.playCard`.
   */
  public recordRequirementEased(player: IPlayer, source: EventSource, card: CardName, fact: RequirementEasedFact): void {
    if (fact.requirements.length === 0) {
      return;
    }
    this.record({
      type: 'requirement-eased',
      source, player: player.color,
      target: {card},
      impact: {requirementEased: fact},
      visibility: 'journal',
      tags: source.kind === 'corporation' ? ['corporation', 'passive-effect'] : ['passive-effect'],
    });
  }

  /**
   * Record a CARD RESOURCE spent as payment (Psychrophiles microbes @2 M€, Carbon
   * Nanosystems graphene @4 M€, Dirigibles floaters @3 M€, …) — a passive-effect
   * saving attributed to the SOURCE card. Tracked SEPARATELY from accumulation
   * (`cardResourcesSpentAsPayment`, not `cardResources`) so the effect overlay can
   * show "used as payment" + its M€ value distinctly from "added to the card".
   */
  public recordResourceAsPayment(player: IPlayer, card: ICard, amount: number, megacredits: number): void {
    if (amount <= 0 || card.resourceType === undefined) {
      return;
    }
    const kind = card.type === CardType.CORPORATION ? 'corporation' : 'card';
    this.emit({
      type: 'resource-changed',
      source: {kind, card: card.name, owner: player.color},
      player: player.color,
      impact: {
        megacreditsSaved: megacredits,
        cardResourcesSpentAsPayment: [{cardResource: card.resourceType, amount}],
      },
      tags: ['passive-effect', 'resource-payment'],
    }, this.current);
  }

  /**
   * Record HEAT spent as M€ via Helion's "use heat as M€" ability
   * (`canUseHeatAsMegaCredits`) — a passive-effect M€ saving attributed to the
   * granting card. Heat is a STOCK resource (not a CardResource), so only
   * `megacreditsSaved` is tracked (each heat = 1 M€ substituted); the effects
   * overlay then shows the corporation ability actually performed rather than
   * "hasn't triggered yet". Mirrors {@link recordResourceAsPayment} but for the
   * stock-resource case (which that method's `resourceType` guard excludes).
   */
  public recordHeatAsPayment(player: IPlayer, card: ICard, heat: number): void {
    if (heat <= 0) {
      return;
    }
    const kind = card.type === CardType.CORPORATION ? 'corporation' : 'card';
    this.emit({
      type: 'resource-changed',
      source: {kind, card: card.name, owner: player.color},
      player: player.color,
      impact: {megacreditsSaved: heat},
      tags: ['passive-effect', 'resource-payment'],
    }, this.current);
  }

  /**
   * Record the EXTRA M€ value a payment-VALUE modifier (Advanced Alloys +1 steel &
   * titanium, Rego Plastics +1 steel, PhoboLog +1 titanium, …) contributed to a
   * single payment — attributed to the OWNING card. `entries` are the per-resource
   * bonuses this ONE card gave in this payment (steel and/or titanium), so a card
   * that boosts both (Advanced Alloys) records ONE event = ONE "payment touched".
   * Overlay-analytics only (excluded from the journal route): the journal already
   * shows the actual spend; this is the HIDDEN value the modifier added.
   */
  public recordPaymentValueBonus(player: IPlayer, card: ICard, entries: ReadonlyArray<{resource: 'steel' | 'titanium'; amountSpent: number; bonusValue: number}>): void {
    const useful = entries.filter((e) => e.amountSpent > 0 && e.bonusValue > 0);
    if (useful.length === 0) {
      return;
    }
    const kind = card.type === CardType.CORPORATION ? 'corporation' : 'card';
    this.emit({
      type: 'resource-changed',
      source: {kind, card: card.name, owner: player.color},
      player: player.color,
      impact: {paymentValueBonus: useful},
      tags: ['passive-effect', 'payment-bonus'],
    }, this.current);
  }

  /**
   * Record a TRADE-OFFSET effect (Trading Colony) advancing a colony track by
   * `steps` before a trade — attributed to the OWNING card. `extraReward` is the
   * EXACT extra trade-reward units the bump produced (its M€ value is intentionally
   * not estimated). Emitted as an `effect-triggered` so the passive effect's
   * trigger count reflects it; overlay-analytics only (excluded from the journal,
   * which already logs the track increase as text).
   */
  public recordColonyTrackBonus(player: IPlayer, card: ICard, colony: ColonyName, steps: number, extraReward: number): void {
    if (steps <= 0) {
      return;
    }
    const kind = card.type === CardType.CORPORATION ? 'corporation' : 'card';
    this.emit({
      type: 'effect-triggered',
      source: {kind, card: card.name, owner: player.color},
      player: player.color,
      impact: {colonyTrackAdvanced: [{colony, steps, extraReward}]},
      tags: ['passive-effect', 'colony-track', 'engine'],
    }, this.current);
  }

  /**
   * Record a TRADE-DISCOUNT effect (Cryo-Sleep / Rim Freighters) saving trade
   * resources on a trade, attributed to the OWNING card. `amount` is the EXACT units
   * of `resource` saved. Overlay-analytics only (the trade fee is already logged).
   */
  public recordTradeDiscount(player: IPlayer, card: ICard, destination: TradeDestinationSource, resource: 'energy' | 'titanium' | 'megacredits', amount: number): void {
    if (amount <= 0) {
      return;
    }
    const kind = card.type === CardType.CORPORATION ? 'corporation' : 'card';
    // The trade's destination: a colony tile, or a fleet-dock card (the same
    // fee, so the same saving — see `EventImpact.tradeDiscountSaved`).
    const saved = destination.kind === 'colony' ?
      {colony: destination.name, resource, amount} :
      {dock: destination.card, resource, amount};
    this.emit({
      type: 'effect-triggered',
      source: {kind, card: card.name, owner: player.color},
      player: player.color,
      impact: {tradeDiscountSaved: [saved]},
      tags: ['passive-effect', 'trade-discount', 'engine'],
    }, this.current);
  }

  /**
   * Record a GREENERY-DISCOUNT effect (EcoLine — `behavior.greeneryDiscount`) saving
   * `plants` on ONE plants→greenery conversion (you pay fewer than the base 8),
   * attributed to the OWNING card. `plants` is EXACT (the card's per-conversion
   * discount); one event = one conversion under the effect. Overlay-analytics only
   * (excluded from the journal — the conversion itself is already logged).
   */
  public recordGreeneryDiscount(player: IPlayer, card: ICard, plants: number): void {
    if (plants <= 0) {
      return;
    }
    const kind = card.type === CardType.CORPORATION ? 'corporation' : 'card';
    this.emit({
      type: 'effect-triggered',
      source: {kind, card: card.name, owner: player.color},
      player: player.color,
      impact: {greeneryDiscountSaved: plants},
      tags: ['passive-effect', 'greenery-discount', 'engine'],
    }, this.current);
  }

  /**
   * Record a global-parameter CHANGE (oxygen / temperature / oceans / venus) under
   * the active scope, so the source card / action / standard project is attributed
   * the parameter steps it moved (the "who terraformed the planet" feed). The TR
   * itself is recorded separately by `recordTrDelta`. Tagged `global-parameter`
   * (analytics-only — excluded from the journal, which shows the TR + tile); the
   * `record()` chokepoint adds `passive-effect` automatically inside an effect scope.
   */
  public recordGlobalParameterChange(player: IPlayer | undefined, parameter: GlobalParameter, steps: number): void {
    if (steps === 0) {
      return;
    }
    // `player: undefined` = NOBODY moved it in their own name: an enacted
    // resolution that terraforms (or de-terraforms) the planet for the whole
    // table. The scope's source still names the law; the event carries no
    // player, so «who terraformed the planet» never credits a passer-by.
    this.record({
      type: 'global-parameter-changed',
      ...(player === undefined ? {} : {player: player.color}),
      impact: {globalParameter: {parameter, steps}},
      tags: ['global-parameter'],
    });
  }

  /** Record what was actually paid for a card / project. */
  public recordPayment(player: IPlayer, paid: number, target: CardName): void {
    this.record({type: 'payment', player: player.color, target: {card: target}, impact: {megacreditsPaid: paid}});
  }

  // ───────────────────────── serialization ─────────────────────────

  public get sequence(): number {
    return this.seq;
  }

  public serialize(): {events: Array<GameEvent>; seq: number} {
    return {events: this.events, seq: this.seq};
  }

  public restore(events: ReadonlyArray<GameEvent> | undefined, seq: number | undefined): void {
    // Copy first: `events` may alias `this.events` (serialize() returns the live
    // array), and clearing before copying would empty the input.
    const copy = events === undefined ? [] : [...events];
    this.events.length = 0;
    this.events.push(...copy);
    this.seq = seq ?? this.events.reduce((max, e) => Math.max(max, e.id), 0);
    this.stack = [];
  }
}
