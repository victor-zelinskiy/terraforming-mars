/*
 * cardAvailability — the ONE presentation model for "how available is this
 * card in the current game", shared by the draft workspace's status block,
 * the hand's verdict bar and the fullscreen viewer's availability panel, so
 * the three surfaces can never disagree about severity, wording, order or
 * de-duplication (cross-cutting parity — the same input MUST render the same
 * reasons everywhere).
 *
 * It derives NO game rule. The input is the server's own `unplayableReasons`
 * (built from the real `CardRequirement.satisfies` / affordability / behavior
 * checks, with every requirement modifier already folded in), plus — in the
 * play context — the shell's already-decided turn reason. This module only
 * chooses the VOICE per context:
 *
 *   'draft' — the card is being taken FOR LATER (a draft pick, a research
 *     buy). Only PRINTED REQUIREMENTS speak (`requirement: true`); money,
 *     targets and placement are about THIS moment and will have changed.
 *     Severity is the requirement's own trajectory: still reachable →
 *     'pending' («Требование пока не выполнено», amber), provably lost →
 *     'missed' («Требование уже не выполнить», red — only when the server
 *     could PROVE it via `unattainable`). Never blocks the pick.
 *
 *   'play' — the player is deciding whether to play the card RIGHT NOW, so
 *     every real blocker is equally red under one «Нельзя разыграть»
 *     headline; the pending/missed split adds nothing to this decision. The
 *     turn window is NOT a defect of the card (AvailabilityBlocker semantics)
 *     — it stays a separate amber note and only becomes the headline when it
 *     is the ONLY thing in the way.
 *
 * Pure and unit-tested (tests/client/components/console/cardAvailability.spec.ts).
 */
import {UnplayableReason, UnplayableReasonType} from '@/common/cards/UnplayableReason';
import {blockerForReason} from '@/common/availability/AvailabilityBlocker';
import {translateText, translateTextWithParams} from '@/client/directives/i18n';
import {partyNameKey} from '@/client/console/parliament/partyNames';
import {reasonUnit, unplayableReasonCompact, unplayableReasonEmblem, unplayableReasonLine} from '@/client/components/handCards/unplayableReasonFormat';
import {RequirementEasingModel} from '@/common/models/ArmedPlayEffectModel';
import {dotsBound, easingCompact, easingLine, easingSourcesText, easingThanksText} from '@/client/console/requirementEasingText';

export type CardAvailabilityContext = 'draft' | 'play';

export type CardAvailabilitySeverity =
  /** Draft voice: the requirement is not met YET, but the game can still get there. */
  | 'pending'
  /** Draft voice: the server proved the requirement can never be met again. */
  | 'missed'
  /** Play voice: real rule blockers — the card cannot be played right now. */
  | 'blocked'
  /** Play voice: nothing wrong with the card, only the action window blocks. */
  | 'waiting'
  /**
   * Play voice: the card IS playable — but ONLY thanks to a named requirement
   * modifier (TR49 class: an armed Special Design, Cutting-Edge Design, …).
   * Not a blocker: the state an «undefined, nothing to say» used to hide.
   */
  | 'eased';

/** The visual register a severity paints (perf-safe colours, never the only signal). */
export type CardAvailabilityTone = 'warning' | 'danger' | 'eased';

export interface CardAvailabilityReasonView {
  /** Stable render/dedupe key. */
  key: string;
  /** The server reason's structural type ('turn' for the client-added window note). */
  type: UnplayableReasonType;
  /** The full translated line, e.g. «Требуется температура 0°C · Сейчас: -22°C». */
  text: string;
  /**
   * The COMPACT one-row form for the fixed-height status rails («Метки 1/3»,
   * «Кислород 2/9%») — the SAME semantic fact as `text`, second presentation
   * (`unplayableReasonCompact`). Falls back to `text` for reasons with no
   * counter shape. The fullscreen panel keeps `text`; a rail renders this.
   */
  compact: string;
  /**
   * The badge the COMPACT form is read with — a named PARTY requirement's
   * emblem (Turmoil Redux: «[emblem] 1/2»), the same badge the card's plate
   * prints (`unplayableReasonEmblem`). Absent for every other reason: their
   * compact form carries its own label.
   */
  emblem?: string;
  /** This individual reason's own voice (a turn note stays amber under a red headline). */
  severity: CardAvailabilitySeverity;
  tone: CardAvailabilityTone;
  /**
   * Translated modifier note when the player's requirement bonuses stretch
   * the printed bound but still fall short («С учётом ваших модификаторов: N»).
   */
  modifiers?: string;
  /**
   * The rules block this reason fully restates (`UnplayableReason.requirementKey`),
   * when it does. Collected into the view's `coveredRequirementIds`.
   */
  requirementKey?: string;
}

export interface CardAvailabilityView {
  context: CardAvailabilityContext;
  severity: CardAvailabilitySeverity;
  tone: CardAvailabilityTone;
  /** Translated headline («Требование пока не выполнено» / «Нельзя разыграть» / …). */
  title: string;
  /** The text marker that accompanies the colour (never colour alone). */
  icon: string;
  /** Every relevant reason, ordered: the decisive ones first, the turn note last. */
  reasons: ReadonlyArray<CardAvailabilityReasonView>;
  /** The one line a compact surface shows. */
  primary: CardAvailabilityReasonView | undefined;
  /** How many more reasons the compact surface is not showing. */
  extraCount: number;
  /**
   * `CardInfoBlock.id`s of the RULES blocks these reasons fully restate (the
   * server's `requirementKey`s — see UnplayableReason). A surface that shows
   * this view NEXT TO the rules panel passes them on, and that panel hides
   * exactly those blocks: the requirement then appears once, in the richer
   * voice that also carries the current value. Empty for every reason that
   * is situational, partial, or not a printed requirement at all — a blocked
   * EFFECT never hides the effect's own rule.
   */
  coveredRequirementIds: ReadonlyArray<string>;
}

const ICONS: Readonly<Record<CardAvailabilitySeverity, string>> = {
  pending: '◈',
  missed: '✕',
  blocked: '✕',
  waiting: '⏳',
  eased: '✓',
};

const TONES: Readonly<Record<CardAvailabilitySeverity, CardAvailabilityTone>> = {
  pending: 'warning',
  missed: 'danger',
  blocked: 'danger',
  waiting: 'warning',
  eased: 'eased',
};

/** English i18n keys (the text IS the key). */
const TITLES = {
  pendingOne: 'Requirement not met yet',
  pendingMany: 'Requirements not met yet',
  missedOne: 'Requirement can no longer be met',
  missedMany: 'Requirements can no longer be met',
  blocked: 'Unplayable now',
  eased: 'Playable now',
} as const;

function reasonKey(r: UnplayableReason): string {
  return `${r.type}|${r.message}|${r.tag ?? ''}|${r.resource ?? ''}`;
}

/**
 * The translated «with your modifiers the bound is N» note — only when the
 * server reported an effective bound different from the printed one (i.e. the
 * player HOLDS a requirement bonus and it still isn't enough).
 */
function modifierNote(r: UnplayableReason, easing?: RequirementEasingModel): string | undefined {
  if (r.effectiveCount === undefined) {
    return undefined;
  }
  const note = translateTextWithParams('With your modifiers: ${0}', [`${r.effectiveCount}${reasonUnit(r)}`]);
  // The modifiers NAMED (TR49 class) — the server's reading of the same requirement, by its address.
  // (In brackets: a dot between two facts stayed alone at the end of the line the second one fell from.)
  return easing === undefined ? note : `${note} (${dotsBound(easingSourcesText(easing))})`;
}

/** The server's reading of the requirement a reason restates (by the rules-block address). */
function easingFor(r: UnplayableReason, easings: ReadonlyArray<RequirementEasingModel> | undefined): RequirementEasingModel | undefined {
  if (r.requirementKey === undefined || easings === undefined) {
    return undefined;
  }
  return easings.find((e) => e.key === r.requirementKey);
}

/**
 * A requirement met ONLY thanks to a modifier, as a reason line in the
 * `eased` voice — «Температура ≥ 0°C — требование игнорируется» with the
 * modifier named beneath. Never a blocker; never covers a rules block (the
 * rule stays: it is still printed, and bent).
 */
function easedView(easing: RequirementEasingModel): CardAvailabilityReasonView {
  return {
    key: `eased|${easing.key}`,
    type: 'globalParameter',
    text: easingLine(easing),
    compact: easingCompact(easing),
    severity: 'eased',
    tone: TONES.eased,
    modifiers: dotsBound(easingSourcesText(easing)),
  };
}

function reasonView(r: UnplayableReason, severity: CardAvailabilitySeverity, easings?: ReadonlyArray<RequirementEasingModel>): CardAvailabilityReasonView {
  const view: CardAvailabilityReasonView = {
    key: reasonKey(r),
    type: r.type,
    text: unplayableReasonLine(r),
    // (A rail has the room for the PARTY's name: the Scientists' emblem alone read as two science tags.)
    compact: r.party === undefined ? unplayableReasonCompact(r) : `${translateText(partyNameKey(r.party))} ${unplayableReasonCompact(r)}`,
    severity,
    tone: TONES[severity],
  };
  const emblem = unplayableReasonEmblem(r);
  if (emblem !== undefined) {
    view.emblem = emblem;
  }
  const modifiers = modifierNote(r, easingFor(r, easings));
  if (modifiers !== undefined) {
    view.modifiers = modifiers;
  }
  if (r.requirementKey !== undefined) {
    view.requirementKey = r.requirementKey;
  }
  return view;
}

/** De-dupe by rendered text — the same requirement must never appear twice in two wordings. */
function dedupe(views: ReadonlyArray<CardAvailabilityReasonView>): Array<CardAvailabilityReasonView> {
  const seen = new Set<string>();
  const out: Array<CardAvailabilityReasonView> = [];
  for (const v of views) {
    const key = `${v.key}|${v.text}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

function assemble(
  context: CardAvailabilityContext,
  severity: CardAvailabilitySeverity,
  title: string,
  reasons: Array<CardAvailabilityReasonView>,
): CardAvailabilityView {
  return {
    context,
    severity,
    tone: TONES[severity],
    title,
    icon: ICONS[severity],
    reasons,
    primary: reasons[0],
    extraCount: Math.max(0, reasons.length - 1),
    // Only the reasons that ARE rendered can license hiding their rule — a
    // reason filtered out of this view (a situational block in the draft
    // voice) must never silence anything.
    coveredRequirementIds: reasons
      .map((r) => r.requirementKey)
      .filter((id): id is string => id !== undefined),
  };
}

export type CardAvailabilityInput = {
  /** The server's structured reasons (`CardModel.unplayableReasons`). */
  reasons: ReadonlyArray<UnplayableReason> | undefined;
  /**
   * The server's requirement-under-a-modifier reading (`CardModel.requirementEasing`,
   * TR49 class): names the modifiers of a still-short requirement, and turns
   * «nothing to say» into «playable THANKS TO …» when a requirement is met
   * only because of one.
   */
  easing?: ReadonlyArray<RequirementEasingModel>;
  /**
   * Play context only: the shell's already-decided action-window reason
   * (`offTurnReason` / `actionBlockedReason` — an English i18n key), present
   * exactly when the window is closed. The model never re-derives turn state
   * (console rule: a surface never computes a turn reason of its own).
   */
  turnReason?: string;
};

/**
 * Build the availability view for one card in one context.
 * `undefined` = nothing to say — the surface renders NO panel (a met
 * requirement set in draft, a playable card in an open window).
 */
export function buildCardAvailability(
  input: CardAvailabilityInput,
  context: CardAvailabilityContext,
): CardAvailabilityView | undefined {
  const all = input.reasons ?? [];
  if (context === 'draft') {
    // The card is being evaluated for LATER: only printed requirements speak.
    const requirements = all.filter((r) => r.requirement === true);
    if (requirements.length === 0) {
      return undefined;
    }
    const missed = requirements.filter((r) => r.unattainable === true);
    const pending = requirements.filter((r) => r.unattainable !== true);
    // The decisive verdict leads: a provably-lost requirement outranks a
    // still-open one, both in the headline and in the list order.
    const reasons = dedupe([
      ...missed.map((r) => reasonView(r, 'missed', input.easing)),
      ...pending.map((r) => reasonView(r, 'pending', input.easing)),
    ]);
    const severity: CardAvailabilitySeverity = missed.length > 0 ? 'missed' : 'pending';
    const title = severity === 'missed' ?
      translateText(missed.length > 1 ? TITLES.missedMany : TITLES.missedOne) :
      translateText(pending.length > 1 ? TITLES.pendingMany : TITLES.pendingOne);
    return assemble(context, severity, title, reasons);
  }

  // Play context. The server's list describes the CARD; turn/phase entries
  // (client-added, execution gates by AvailabilityBlocker semantics) are not
  // card defects — split them out so they can never masquerade as one.
  const domain = all.filter((r) => blockerForReason(r).affectsPotentialCount);
  const gates = all.filter((r) => !blockerForReason(r).affectsPotentialCount);
  const turnNotes: Array<CardAvailabilityReasonView> = dedupe([
    ...gates.map((r) => reasonView(r, 'waiting')),
    ...(input.turnReason !== undefined && input.turnReason !== '' ?
      [{key: `turn|${input.turnReason}`, type: 'turn' as const, text: translateText(input.turnReason), compact: translateText(input.turnReason), severity: 'waiting' as const, tone: TONES.waiting}] :
      []),
  ]);
  // The requirements met ONLY thanks to a modifier (TR49 class) — said, never hidden.
  const decisive = (input.easing ?? []).filter((e) => e.decisive);
  if (domain.length > 0) {
    // Real blockers make the verdict red; the turn note keeps its own amber
    // voice at the END of the list — context, not a reason.
    const reasons = [...dedupe(domain.map((r) => reasonView(r, 'blocked', input.easing))), ...decisive.map(easedView), ...turnNotes];
    return assemble(context, 'blocked', translateText(TITLES.blocked), reasons);
  }
  if (turnNotes.length > 0) {
    // Nothing wrong with the card — only the action window. The note IS the
    // headline; no reason list beneath repeats it (a decisive modifier is
    // context after it).
    return assemble(context, 'waiting', turnNotes[0].text, [...turnNotes.slice(1), ...decisive.map(easedView)]);
  }
  if (decisive.length > 0) {
    // PLAYABLE — and only because of a named modifier: «✓ Можно разыграть ·
    // благодаря …». The compact rail reads the thanks; the panel names each
    // requirement with its printed and effective bound.
    const reasons = decisive.map(easedView);
    const view = assemble(context, 'eased', translateText(TITLES.eased), reasons);
    view.primary = {...reasons[0], compact: easingThanksText(decisive)};
    return view;
  }
  return undefined;
}

// ── THE APPLICABILITY POLICY ────────────────────────────────────────────────
//
// «Where does availability speak at all?» used to be answered per call site
// (`isBuyMode || isDraftPick ? 'draft' : undefined`, a literal at the next one,
// nothing at the third) — which is how the patent sale and the deck pick ended
// up silent while carrying the exact decision this system exists for. The
// answer is a property of the SELECTION'S SEMANTICS, so it lives here, once.
//
// The product rule (the one honest test for an unlisted context): availability
// speaks exactly when the CURRENT player is deciding the fate of an UNPLAYED
// card of their own and «will I still get to play this?» informs that choice.

/**
 * The semantic intent of a card-viewing / card-selection context. DECISION
 * intents (the player decides an unplayed own card's fate) map to a voice;
 * INFORMATIONAL intents (history, other players, sources, reveals without a
 * choice) are listed explicitly so the exclusion is a documented decision —
 * they, and anything unknown, map to «say nothing».
 */
export type CardEvaluationIntent =
  // ── decision: the card is taken/kept FOR LATER — requirement voice ──
  /** The start-of-game project buy. */
  | 'start-pick'
  /** A between-generations draft pick. */
  | 'draft-pick'
  /** The research-phase buy (and any paying reveal). */
  | 'research-buy'
  /** «Посмотри N карт колоды, оставь K» (ConsoleDeckPick keep mode). */
  | 'deck-keep'
  /** Reviewing one's OWN already-drafted cards mid-draft. */
  | 'drafted-review'
  /** Selling a hand card (patent sale) — what still has practical value? */
  | 'hand-sell'
  /** Giving a hand card up (discard / reveal / place-under effects). */
  | 'hand-give'
  /**
   * TAKING DRAWN CARDS — the «Получены карты» reveal (standalone, embedded,
   * and its single-card fullscreen shape). The cards are the viewer's own
   * future projects arriving into the hand, browsed and taken one by one, so
   * «will I ever get to play this?» is exactly the decision the reveal
   * hosts. NOT `reveal-view`: that intent is the informational family (a
   * deck-check verdict, a discard pile, another player's public reveal).
   */
  | 'draw-take'
  // ── decision: the card is being played NOW — full-blocker voice ──
  /** The hand's play browse. */
  | 'hand-play'
  /** A server prompt offering to play a project card right now. */
  | 'project-play'
  // ── informational: availability must NOT appear ──
  /** A played card (own or foreign) — requirements are history. */
  | 'played-browse'
  /** Another player's card, wherever met. */
  | 'opponent-card'
  /** A journal / log / history / theater card link. */
  | 'journal-link'
  /** Endgame / score review. */
  | 'endgame-review'
  /** A reveal with no choice (draw cinematic, Search-for-Life verdict, discard pile). */
  | 'reveal-view'
  /** The source card of an effect / draw («L3 Источник»). */
  | 'source-inspect'
  /** A resource/effect TARGET pick over played cards. */
  | 'target-pick'
  /** MarsBot turn review / bot cards. */
  | 'bot-review';

/**
 * The ONE mapping intent → availability voice. `undefined` in, or any intent
 * that is not a listed DECISION, answers `undefined` — the safe default for an
 * unrecognized or ambiguous context is silence, never a player-specific
 * verdict painted where nobody is deciding anything.
 */
export function availabilityContextFor(intent: CardEvaluationIntent | undefined): CardAvailabilityContext | undefined {
  switch (intent) {
  // Taken FOR LATER (a sale/give-up is the same question from the other
  // side: «what will I still get to play?») — printed requirements only.
  case 'start-pick':
  case 'draft-pick':
  case 'research-buy':
  case 'deck-keep':
  case 'drafted-review':
  case 'hand-sell':
  case 'hand-give':
  case 'draw-take':
    return 'draft';
  // Played NOW — every real blocker speaks.
  case 'hand-play':
  case 'project-play':
    return 'play';
  default:
    return undefined;
  }
}

// ── THE FULLSCREEN VIEW — one pure builder for the zoom's panel ─────────────

export type ZoomAvailabilityInput = {
  /** The opener's explicit context (`consoleCardZoom.availability`). */
  context: CardAvailabilityContext | undefined,
  /**
   * The zoomed entry. Reasons are only ever read off a real `CardModel`; a
   * non-card zoom entry (an Automa bonus plate) simply carries none and the
   * builder answers `undefined` — never a panel over a non-card.
   */
  card: {name: string, unplayableReasons?: ReadonlyArray<UnplayableReason>, requirementEasing?: ReadonlyArray<RequirementEasingModel>} | undefined,
  /**
   * The live hand offer for this card, when the viewer's OWN hand carries it.
   * Play voice only: a playable offer wins over `unplayableReasons` (the offer
   * can be WIDER — a prompt-carried discount), mirroring the hand grid.
   */
  handEntry?: {playable?: boolean} | undefined,
  /**
   * The shell's one action-window reason (play voice). Attached ONLY when the
   * card IS a hand entry — the note is a statement about playing from the
   * viewer's hand, and painted onto any other card it would be a lie.
   */
  turnReason?: string,
};

/**
 * The fullscreen viewer's availability view. Pure — the same
 * `buildCardAvailability` the compact status rails call, over the same
 * inputs, so the fullscreen and a rail can never show two different verdicts
 * for one card.
 */
export function buildZoomAvailability(input: ZoomAvailabilityInput): CardAvailabilityView | undefined {
  const {context, card} = input;
  if (context === undefined || card === undefined) {
    return undefined;
  }
  if (context === 'play') {
    if (input.handEntry?.playable === true) {
      // A playable offer has nothing to BLOCK — but a card playable only thanks to a modifier says so
      // (the state is a panel, not an absence).
      return buildCardAvailability({reasons: undefined, easing: card.requirementEasing}, 'play');
    }
    return buildCardAvailability({
      reasons: card.unplayableReasons,
      easing: card.requirementEasing,
      turnReason: input.handEntry !== undefined ? input.turnReason : undefined,
    }, 'play');
  }
  return buildCardAvailability({reasons: card.unplayableReasons, easing: card.requirementEasing}, 'draft');
}
