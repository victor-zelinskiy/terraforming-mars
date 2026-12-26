/**
 * P27 — the console MAIN-BOARD COMMAND MODEL: pure view-models behind the
 * RT / LT quick selectors and the premium Standard-Projects screen.
 * (The right rail's Milestones/Awards HUD projection lives in
 * consoleMaHudModel.ts.)
 *
 * Everything here is PURE derivation (no DOM, no Vue) so the whole state
 * matrix is unit-testable: entry availability + honest reasons, the
 * std-project rows (incl. Patent sale as a first-class basic action), the
 * M€ deficits, the claimed-by / leader summaries.
 *
 * The SHELL supplies the live signals (all read from `playerView.waitingFor`
 * via the turnIntents walkers — the server tree stays the ONLY source of
 * truth for "can act right now"); this module only shapes them for the UI.
 */
import {RatingRefusalSource, ratingRefusalNote} from '@/client/console/ratingRefusal';
import {SELL_PATENTS_EXHAUSTED_REASON, SELL_PATENTS_ONCE_PER_GENERATION_NOTE, SKIP_TURN_FAST_MODE_REASON} from '@/common/game/fastMode';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {PatentSaleModel} from '@/common/models/PatentSaleModel';
import {patentSaleRowForecast} from '@/client/console/patentSale/patentSaleAnswers';
import {GlyphControl} from '@/client/gamepad/glyphSets';
import {standardProjectVisual} from '@/client/components/overview/standardProjectVisuals';
import {offTurnReason} from '@/client/console/offTurnReason';
import {UnplayableReason} from '@/common/cards/UnplayableReason';
import {Warning} from '@/common/cards/Warning';
import {StandardProjectPreviewModel} from '@/common/models/CardModel';
import {getCard} from '@/client/cards/ClientCardManifest';

// ─── Quick selectors (RT = categories, LT = basic actions) ─────────────────

export type QuickSlot = 'center' | 'up' | 'right' | 'down' | 'left';

export type QuickEntry = {
  /** Stable action id the shell dispatches on. */
  id: string,
  slot: QuickSlot,
  /** English i18n key. */
  label: string,
  /** BarButtonIcon name (preferred) … */
  barIcon?: string,
  /** … or a resource/std icon class … */
  iconClass?: string,
  /** Availability count (playable cards / available actions). */
  badge?: number,
  /**
   * The count's register (`potentialAvailability.countTone`): `neutral` when every action it counts would change
   * nothing — still shown, never the mint «there is something to do».
   */
  badgeTone?: 'neutral',
  /**
   * The verb is AVAILABLE but would change nothing right now (the server's «no effect» verdict — a heat conversion at
   * the temperature's maximum): an English i18n key naming why. The tile stays activatable (a player may stall), its
   * content quiets and the reason stands where the meta would.
   */
  futile?: string,
  /** Secondary line (conversion cost etc.), already composed. */
  meta?: string,
  /**
   * The verb does what it says — and its RATING is refused (RX42 UNMI Veto: the seat is first by terraform rating): an
   * English i18n key in the quiet register, under the meta. Never a blocker, never «no effect» (the step moves).
   */
  note?: string,
  available: boolean,
  /** English i18n key naming the CONCRETE blocker ('' when available). */
  reason: string,
  /**
   * The blocker is TEMPORARY (an execution gate — not your turn, finish the
   * set-aside decision, first-action ordering), not a structural absence.
   * Presentation only: a soft-blocked tile keeps more presence than a
   * «not in this game» one — «НЕ СЕЙЧАС» is not «НИКОГДА».
   */
  soft?: boolean,
};

/** The glyph each slot answers to (shown on the slot AND in the bar). */
export const QUICK_SLOT_GLYPH: Record<QuickSlot, GlyphControl> = {
  center: 'confirm',
  up: 'dpadU',
  right: 'dpadR',
  down: 'dpadD',
  left: 'dpadL',
};

/**
 * The RT wheel's counts are POTENTIAL availability, uniformly: «how many of
 * these could I do in the current game state», deliberately NOT «what is the
 * server offering me on this frame». They therefore survive the turn passing to
 * an opponent — see `potentialAvailability.ts` (which produces all four) and
 * `src/common/availability/AvailabilityBlocker.ts` (which defines why the turn
 * gate does not count). Every number comes from a server-authoritative
 * validator; this model only places it on a slot.
 */
export type RtQuickContext = {
  /** Project cards potentially playable (hand + SRR-hosted). */
  cardsPlayable: number,
  cardsTotal: number,
  /** Card / corporation actions potentially performable. */
  actionsAvailable: number,
  /** Every one of those actions would change nothing (`countTone` → `neutral`): the badge loses its «go» register. */
  actionsFutile?: boolean,
  /** Remaining potential trade actions — min(open colonies, free fleets). */
  tradesAvailable: number,
  /** 0 or 1 — the once-per-generation Hydronetwork advance. */
  hydroAvailable: number,
  /** The game has colony tiles in play (Trading is a view too). */
  hasColonies: boolean,
  /** The Mars Parliament (Turmoil Redux) is part of this game — the Parliament is a view too. */
  hasParliament: boolean,
  /** 0 or 1 — a vote the viewer could cast right now (the free lobby delegate or a paid one). */
  votesAvailable: number,
  /**
   * The free lobby delegate is spent and only a paid vote (from the reserve) is left: the badge loses its «go»
   * register — information, never an invitation (the paid vote is rarely worth its price).
   */
  votesPaidOnly?: boolean,
  /** The Delta-Project (Hydronetwork) expansion is on. */
  hasHydro: boolean,
  /**
   * Phase.END — the post-game READ-ONLY inspection.
   *
   * The two PERSONAL screens close with the game: the hand no longer exists
   * (its dock and its cards leave the shell at the boundary — opening the
   * album would run a reveal over an empty pack), and the Action Center is a
   * turn instrument with nothing left to perform. The two BOARD screens are
   * unaffected: «Торговля» and «Гидросеть» are how the final colony and track
   * state is READ, and reading is the whole point of the post-game.
   */
  postGame?: boolean,
};

/** RT — the action-category selector: what KIND of action to take. */
export function buildRtQuickEntries(ctx: RtQuickContext): Array<QuickEntry> {
  const over = ctx.postGame === true;
  return [
    {
      // «КАРТЫ» — the same term everywhere: the dock reads «КАРТЫ n/m»
      // (state), this slot OPENS the cards screen (action), and the hand
      // dock below raises while this wheel is open (same axis).
      id: 'cards', slot: 'center', label: 'Cards', barIcon: 'cards',
      badge: ctx.cardsPlayable, available: !over, reason: over ? 'The game is over' : '',
    },
    {
      id: 'cardActions', slot: 'up', label: 'Card actions', barIcon: 'actions',
      badge: ctx.actionsAvailable, available: !over, reason: over ? 'The game is over' : '',
      ...(ctx.actionsFutile === true ? {badgeTone: 'neutral' as const} : {}),
    },
    {
      // The badge is the number of trades still POSSIBLE, not the number of
      // colonies on the board: a second open colony is worth nothing without a
      // second free fleet, and neither is worth anything with no way to pay.
      id: 'trading', slot: 'right', label: 'Trading', barIcon: 'colonies',
      badge: ctx.tradesAvailable,
      available: ctx.hasColonies, reason: 'No colonies in this game',
    },
    {
      // «ПАРЛАМЕНТ» — the Mars Parliament (Turmoil Redux): the vote, the
      // party effects and actions, the Agenda. A VIEW too (like Trading), so
      // it stays open post-game; the badge is whether a vote can be cast now —
      // mint for the free lobby delegate, white once only a paid vote is left.
      id: 'parliament', slot: 'down', label: 'Parliament', barIcon: 'parliament',
      badge: ctx.votesAvailable,
      ...(ctx.votesPaidOnly === true ? {badgeTone: 'neutral' as const} : {}),
      available: ctx.hasParliament, reason: 'Not in this game',
    },
    {
      // At most 1 — the track may be advanced once per generation.
      id: 'hydro', slot: 'left', label: 'Hydronetwork', barIcon: 'hydronetwork',
      badge: ctx.hydroAvailable,
      available: ctx.hasHydro, reason: 'Not in this game',
    },
  ];
}

export type LtQuickContext = {
  /**
   * A decision the player MINIMIZED is still owed ('' = nothing owed).
   *
   * It OUTRANKS every per-verb reason, and that is the point: while a mandatory
   * prompt is set aside, «недостаточно растений» / «сейчас недоступно» /
   * «доступно после первого действия» are all arithmetic about a turn the
   * player cannot take yet. Each was individually true and collectively a lie —
   * the one honest answer is «сначала завершите текущее действие».
   */
  blockedReason?: string,
  /** The free ACTION MENU is live (a top-level verb is offered right now). */
  myTurn: boolean,
  /** The server is waiting on the viewer at all (their turn — action menu OR a
   *  mandatory sub-decision mid-flight). Distinguishes «завершите действие» from
   *  «не ваш ход» when `myTurn` is false. */
  awaitingInput: boolean,
  /** The viewer has passed this generation — the off-turn reason says so (`offTurnReason`). */
  passed?: boolean,
  /** The action menu offers the Standard-projects submenu right now. */
  stdAvailable: boolean,
  /** «End Turn» is offered right now (after the 1st action of the round). */
  endTurnAvailable: boolean,
  /** «Pass for this generation» is offered right now. */
  passAvailable: boolean,
  /**
   * THE PASS ANSWERS THE VERY QUESTION THAT WAS SET ASIDE — it is not a way around it. The corporation's first action
   * is the seat's to take OR to pass over: the server's menu is «the first action | pass» for as long as it is owed
   * (any turn, any generation — a seat that passed over it meets the same plate next generation). The plate itself
   * offers only the action, so the pass lives on this wheel — and a player who OPENED the plate to read it and
   * minimized it found the pass withheld by «сначала завершите текущее действие»: the one legal answer left was the
   * one they had just declined to give (the autopilot's whole games, 2026-11-25 — game 780: the pass by the wheel
   * refused three times in generation 14; reproduced on `first-action-owed-late`). A parked decision still blocks
   * every verb that would go AROUND it; this one goes through it.
   */
  passAnswersParked?: boolean,
  /**
   * The TURN-CONTROL verbs («Пропустить ход» / «Пас») are withheld for a
   * reason of their OWN, which outranks their generic ones but — unlike
   * `blockedReason` — leaves every other verb alone.
   *
   * The case is a card-granted BONUS action (Head Start): the menu is live and
   * the player can play cards, build standard projects and convert resources,
   * but they cannot concede a generation that has not started. Saying
   * «сейчас недоступно» there is arithmetic about a state the player is not in;
   * this names the real rule. '' = no such reason (the ordinary gate applies).
   */
  turnControlReason?: string,
  /**
   * «Пропустить ход» does not exist in THIS PARTY (fast mode: a turn cannot
   * end after one action). A STRUCTURAL absence for the whole game — it
   * outranks the bonus-action and first-action reasons (they describe a turn
   * the verb will never get), and the tile takes the de-energized pose, never
   * the soft «не сейчас» one. Only a parked decision outranks it. '' = none.
   */
  skipTurnReason?: string,
  convertPlantsAvailable: boolean,
  convertHeatAvailable: boolean,
  /** The heat conversion is offered but would change nothing (the reason key) — the temperature's maximum. */
  convertHeatFutile?: string,
  /** The heat conversion's rating is refused by the standing law (RX42) — the step still moves. */
  convertHeatVetoed?: boolean,
  /** WHO refuses it — the law (RX42) or a card's standing skip (P57 Preservation Program); the note's words. */
  convertHeatRefusal?: RatingRefusalSource,
  plantsNeeded: number,
  heatNeeded: number,
};

/** A solo game: nobody waits for the turn, so it is never passed on (`Player.getActions` offers no «End Turn»). */
export const SKIP_TURN_SOLO_REASON = 'In a solo game the turn stays with you';
/** Everyone else has passed: the seat plays on until it passes too. */
export const SKIP_TURN_LAST_SEAT_REASON = 'Everyone else has passed: the turn stays with you';

/**
 * WHY «Пропустить ход» CANNOT BE HAD AT THIS TABLE — the words of the server's own condition for the option (it needs a
 * second seat, one that has not passed, and a party without the fast mode). '' = the turn can be passed on: the ordinary
 * gate speaks. A solo game answered «доступно после первого действия» at its second action (the stand of the maps, 2026-12-26).
 */
export function skipTurnReasonOf(table: {fastMode: boolean, seats: ReadonlyArray<Color>, passed: ReadonlyArray<Color>, viewer: Color}): string {
  if (table.fastMode) {
    return SKIP_TURN_FAST_MODE_REASON;
  }
  const others = table.seats.filter((color) => color !== table.viewer);
  if (others.length === 0) {
    return SKIP_TURN_SOLO_REASON;
  }
  return !table.passed.includes(table.viewer) && others.every((color) => table.passed.includes(color)) ? SKIP_TURN_LAST_SEAT_REASON : '';
}

/** LT — the basic-actions selector: standard projects / turn control / conversions. */
export function buildLtQuickEntries(ctx: LtQuickContext): Array<QuickEntry> {
  const turnGate = (available: boolean, reason: string): {available: boolean, reason: string, soft?: boolean} => {
    // A set-aside decision blocks EVERY basic action, whatever its own
    // arithmetic says — and it blocks even the ones the server still offers.
    // Every gate this function produces is TEMPORARY by construction (turn
    // order / a parked decision / resource arithmetic that a turn changes),
    // so the tile keeps its presence — `soft`, never the de-energized pose.
    if (ctx.blockedReason !== undefined && ctx.blockedReason !== '') {
      return {available: false, reason: ctx.blockedReason, soft: true};
    }
    if (available) {
      return {available: true, reason: ''};
    }
    // Menu live → the verb's own reason; else the shared off-turn reason
    // («завершите действие» while a mandatory decision is pending, «не ваш ход»
    // only on a genuine opponent turn).
    return {available: false, reason: ctx.myTurn ? reason : offTurnReason(ctx.awaitingInput, ctx.passed === true), soft: true};
  };
  /**
   * The TURN-CONTROL verbs («Пропустить ход» / «Пас») answer to their own
   * reason when one is set — before their generic gate, so «доступно после
   * первого действия» can never overrule «бонусные действия нельзя
   * пропустить».
   *
   * A SET-ASIDE decision still outranks it. Both can be true at once, and the
   * ordering is the same rule `turnGate` already follows: the one honest
   * answer to «why will the game not move» is the decision the player parked,
   * not a rule about a verb they were not going to press.
   */
  const turnControlGate = (available: boolean, reason: string): {available: boolean, reason: string, soft?: boolean} => {
    const parked = ctx.blockedReason !== undefined && ctx.blockedReason !== '';
    if (!parked && ctx.turnControlReason !== undefined && ctx.turnControlReason !== '') {
      return {available: false, reason: ctx.turnControlReason, soft: true};
    }
    return turnGate(available, reason);
  };
  /** The skip-turn verb: a parked decision first, then the party-wide absence (fast mode), then the turn-control gate. */
  const skipTurnGate = (): {available: boolean, reason: string, soft?: boolean} => {
    const parked = ctx.blockedReason !== undefined && ctx.blockedReason !== '';
    if (!parked && ctx.skipTurnReason !== undefined && ctx.skipTurnReason !== '') {
      return {available: false, reason: ctx.skipTurnReason};
    }
    return turnControlGate(ctx.endTurnAvailable, 'Available after your first action this round');
  };
  return [
    {
      id: 'standardProjects', slot: 'center', label: 'Standard Projects',
      barIcon: 'standard-projects',
      ...turnGate(ctx.stdAvailable, 'Unavailable right now'),
    },
    {
      // Dedicated line-icons (BarButtonIcon) so the slot matches the other
      // wheel icons instead of a colour emoji. Skip a turn = fast-forward;
      // Pass = concede the generation (a flag).
      id: 'skipTurn', slot: 'up', label: 'Skip turn', barIcon: 'skip-turn',
      ...skipTurnGate(),
    },
    {
      id: 'pass', slot: 'down', label: 'Pass', barIcon: 'pass',
      ...(ctx.passAnswersParked === true && ctx.passAvailable ? {available: true, reason: ''} : turnControlGate(ctx.passAvailable, 'Unavailable right now')),
    },
    {
      id: 'convertPlants', slot: 'left', label: 'Plant conversion',
      iconClass: 'resource_icon resource_icon--plants',
      meta: `−${ctx.plantsNeeded}`, // the PRICE: a bare «8» under the name read as a count
      ...turnGate(ctx.convertPlantsAvailable, 'Not enough plants'),
    },
    {
      id: 'convertHeat', slot: 'right', label: 'Heat conversion',
      iconClass: 'resource_icon resource_icon--heat',
      meta: `−${ctx.heatNeeded}`,
      ...turnGate(ctx.convertHeatAvailable, 'Not enough heat'),
      ...(ctx.convertHeatAvailable && ctx.convertHeatFutile !== undefined ? {futile: ctx.convertHeatFutile} : {}),
      ...(ctx.convertHeatAvailable && ctx.convertHeatFutile === undefined && ctx.convertHeatVetoed === true ?
        {note: ratingRefusalNote(ctx.convertHeatRefusal ?? 'law')} : {}),
    },
  ];
}

/** D-pad direction → the quick slot it activates. */
export function quickSlotForDirection(dir: 'up' | 'down' | 'left' | 'right'): QuickSlot {
  return dir;
}

// ─── Standard-Projects premium screen ───────────────────────────────────────

export type StdProjectItem = {
  key: string,
  /** The std-project CardName ('' for the Patent-sale entry). */
  cardName: CardName | undefined,
  /** English i18n key (the card name IS the key). */
  title: string,
  iconClass: string,
  /** English i18n key — the expected result line. */
  description: string,
  /** M€ price (undefined = the Patent-sale entry, which GAINS money). */
  cost?: number,
  /**
   * The saving already folded into `cost` (printed manifest price − the
   * server's calculatedCost, ≥ 1). The row renders it as the same compact
   * `−N` capsule the premium card face uses — generic, never a per-project
   * special case (Air Scrapping's Venus-tag discount, Standard Technology's
   * rebate and Excavator Leasing all arrive through this one number).
   */
  discount?: number,
  /** '+1 M€' style gain marker (Patent sale). */
  gain?: string,
  /**
   * A STANDING rule note under the description (English i18n key) — printed
   * while the row is live, never in place of a blocker: fast mode's «раз за
   * поколение» on the patent sale.
   */
  note?: string,
  /**
   * The server-computed GUARANTEED result chips (`current → resulting`) +
   * the pay-on-commit target marker — `CardModel.standardProjectPreview`,
   * passed through untouched (the client re-derives nothing).
   */
  preview?: StandardProjectPreviewModel,
  /** Server warnings (maxed global parameter etc.) — honest, never hidden. */
  warnings?: ReadonlyArray<Warning>,
  available: boolean,
  /** English i18n key ('' when available). May carry ${0} (deficit). */
  reason: string,
  reasonParams?: ReadonlyArray<string>,
};

export type StdProjectScreenContext = {
  /**
   * The server's std-project cards (already availability-filtered by isDisabled).
   * A disabled one carries `actionReasons` — the server-authoritative blocker
   * (`server/models/standardProjectReasons.ts`).
   */
  cards: ReadonlyArray<{
    name: CardName,
    calculatedCost?: number,
    isDisabled?: boolean,
    actionReasons?: ReadonlyArray<UnplayableReason>,
    warnings?: ReadonlyArray<Warning>,
    standardProjectPreview?: StandardProjectPreviewModel,
  }>,
  myTurn: boolean,
  /** The server is waiting on the viewer at all (see {@link LtQuickContext}). */
  awaitingInput: boolean,
  /** The viewer has passed this generation (see {@link LtQuickContext}). */
  passed?: boolean,
  /** A MINIMIZED decision is still owed — outranks every per-row reason
   *  (see {@link LtQuickContext.blockedReason}). */
  blockedReason?: string,
  myMegacredits: number,
  /** Patent sale is offered right now (the server's Sell patents SelectCard). */
  sellAvailable: boolean,
  /**
   * The sale prompt's RATE (`SelectCardModel.patentSale`) when the sale is in
   * the menu — the row's «+N» and its forecast door (what the table answers
   * per card — TR46) read it; absent when the sale is not offered.
   */
  sellModel?: PatentSaleModel,
  cardsInHand: number,
  /** Fast mode: the sale is capped at one per generation per player (the row carries the note). */
  sellOncePerGeneration?: boolean,
  /** Fast mode: this generation's one sale is already spent (the row's reason; the server withholds the prompt). */
  sellExhausted?: boolean,
};

/**
 * The premium screen's rows: PATENT SALE first (the canonical standard-projects
 * order — the free "sell cards" action heads the list), then every server std
 * project. A disabled row names a CONCRETE reason — the M€ deficit when that is
 * the blocker.
 */
export function buildStdProjectItems(ctx: StdProjectScreenContext): Array<StdProjectItem> {
  const projectRows: Array<StdProjectItem> = ctx.cards.map((c) => {
    const visual = standardProjectVisual(c.name);
    const cost = c.calculatedCost ?? 0;
    // The saving is GENERIC: printed manifest price − the server's adjusted
    // cost. Every discount source (Venus tags, Standard Technology's override,
    // Excavator Leasing) arrives through this one subtraction — no per-project
    // special case, and a zero difference renders nothing at all.
    const printed = getCard(c.name)?.cost;
    const discount = printed !== undefined && printed > cost ? printed - cost : undefined;
    const available = c.isDisabled !== true;
    let reason = '';
    let reasonParams: ReadonlyArray<string> | undefined;
    if (ctx.blockedReason !== undefined && ctx.blockedReason !== '') {
      // A MINIMIZED decision outranks the server's own per-card reason: none of
      // these rows can be started until the player finishes what they set aside.
      return {
        key: c.name, cardName: c.name, title: c.name,
        iconClass: visual.iconClass, description: visual.description, cost, discount,
        preview: c.standardProjectPreview, warnings: c.warnings,
        available: false, reason: ctx.blockedReason,
      };
    }
    if (!available) {
      // The SERVER names the blocker, and it is the only side that CAN: a std
      // project's gate is bespoke (a free tile space, an open colony slot,
      // corruption, cards in hand) and invisible to the player model. The
      // client fallbacks below are a guess and can only be right by accident —
      // they once told a player holding 510 M€ that Build Colony was merely
      // «сейчас недоступно» while every colony was full.
      const served = c.actionReasons?.[0];
      if (served !== undefined) {
        reason = served.message;
        reasonParams = served.params;
      } else if (!ctx.myTurn) {
        reason = offTurnReason(ctx.awaitingInput, ctx.passed === true);
      } else if (cost > ctx.myMegacredits) {
        reason = 'Need ${0} more M€';
        reasonParams = [String(cost - ctx.myMegacredits)];
      } else {
        reason = 'Unavailable right now';
      }
    }
    return {
      key: c.name,
      cardName: c.name,
      title: c.name,
      iconClass: visual.iconClass,
      description: visual.description,
      cost,
      discount,
      preview: c.standardProjectPreview,
      warnings: c.warnings,
      available,
      reason,
      reasonParams,
    };
  });
  // Patent sale leads the list (part of the basic-actions family, like the
  // Steam version — the free "sell patents" action always comes first).
  const sellVisual = standardProjectVisual(CardName.SELL_PATENTS_STANDARD_PROJECT);
  const blocked = ctx.blockedReason !== undefined && ctx.blockedReason !== '';
  const sellExhausted = ctx.sellOncePerGeneration === true && ctx.sellExhausted === true;
  const sellAvailable = !blocked && ctx.sellAvailable && ctx.cardsInHand > 0 && !sellExhausted;
  // What the table answers to ONE card sold (TR46 Research Startups, Martian Fiber after it) — the row's door.
  const sellForecast = patentSaleRowForecast(ctx.sellModel);
  const sellRow: StdProjectItem = {
    key: 'sell-patents',
    cardName: CardName.SELL_PATENTS_STANDARD_PROJECT,
    title: 'Patent sale',
    iconClass: sellVisual.iconClass,
    description: sellVisual.description,
    gain: `+${ctx.sellModel?.megacreditsPerCard ?? 1}`,
    ...(sellForecast !== undefined ? {preview: {effects: [], forecast: sellForecast}} : {}),
    ...(ctx.sellOncePerGeneration === true ? {note: SELL_PATENTS_ONCE_PER_GENERATION_NOTE} : {}),
    available: sellAvailable,
    // The spent sale is a RULE of this party, not turn arithmetic: it speaks
    // before the off-turn reason (the server withholds the prompt for the whole
    // generation — «не ваш ход» would be true and useless).
    reason: sellAvailable ? '' :
      blocked ? (ctx.blockedReason as string) :
        sellExhausted ? SELL_PATENTS_EXHAUSTED_REASON :
          (!ctx.sellAvailable ? offTurnReason(ctx.awaitingInput, ctx.passed === true) : 'No cards in hand'),
  };
  return [sellRow, ...projectRows];
}

// (The former right-home-panel Milestones/Awards summary moved to the
// dedicated STRATEGY RAIL projection — see consoleMaHudModel.ts.)
