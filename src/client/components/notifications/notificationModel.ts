import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {Message} from '@/common/logs/Message';
import {LogMessage} from '@/common/logs/LogMessage';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {GameEvent, JournalActionCategory} from '@/common/events/GameEvent';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {ACTION_MENU_TITLES} from '@/common/inputs/actionMenuTitles';
import {buildJournalView} from '@/client/components/journal/journalView';
import {buildEventChildren, impactChips, JournalChildVM, JournalImpactChip, skippedRowOf} from '@/client/components/journal/journalEventChild';
import {affectedPlayersOfChain} from './notificationFeedPolicy';
import {announcedElsewhere} from './notificationContentPolicy';
import {discardsOfToldDraws, importanceForRoot, lossCausesOf, viewerImpactOfChain, ViewerImpactMeta} from './notificationSemantics';
import {NotificationKind, NotificationVariant, NotificationModel, NotificationPillGroup, NotificationSkippedLine, NotificationEasedLine, NegativeScope, NotificationEffectSource, NOTIFICATION_PRIORITY, NOTIFICATION_TTL, COALESCE_THRESHOLD} from './notificationTypes';
import {LogMessageType} from '@/common/logs/LogMessageType';
import {consumeAccessToldOnStage} from '@/client/console/parliament/accessToldOnStage';
import {reactionTold} from '@/client/console/cardReaction/reactionToldOnStage';
import {CardReactionRecord} from '@/common/models/CardReactionModel';

/**
 * PURE notification mappers — turn the structured journal stream + the client's
 * `waitingFor` state into {@link NotificationModel}s. No Vue / DOM / i18n / clock
 * (the caller passes `createdAt`), so this is unit-testable under the server
 * runner (mirrors `journalView.ts` / `victoryPointsModel.ts`).
 *
 * The data SOURCE is exactly the journal's: root events are keyed by
 * `correlationId` (the universal stable id — a childful group OR a childless
 * single-message correlation), children come from the same `GameEvent`s, and
 * the headline impact pills are the merged net deltas. Nothing is parsed from
 * the UI or guessed from text.
 */

// The action-menu titles come from the ONE shared source of truth
// (`@/common/inputs/actionMenuTitles`) — the ONE inline `or` that is NOT a
// mandatory sub-prompt: when the action menu is the prompt it's the viewer's
// TURN; any other prompt is ACTION REQUIRED. Plain strings, never localised in
// waitingFor, so matching them is language-independent.

const UNIT_RANK = new Map<string, number>([
  ['tr', 0],
  ['cards', 1],
]);

// ── Actor / classification ──────────────────────────────────────────────────

/** The acting player of a root event — first PLAYER token, else the event's player. */
function rootActor(header: LogMessage, chain: ReadonlyArray<GameEvent>): Color | undefined {
  for (const tok of header.data) {
    if (tok.type === LogMessageDataType.PLAYER) {
      return tok.value;
    }
  }
  return chain.find((e) => e.player !== undefined)?.player;
}

function categoryTypeLabel(category: JournalActionCategory | undefined): string {
  switch (category) {
  case 'card-play': return 'Card played';
  case 'card-action': return 'Card action';
  case 'corporation-action': return 'Corporation action';
  case 'ceo-action': return 'CEO action';
  case 'standard-project': return 'Standard project';
  case 'colony': return 'Colony';
  case 'copied-action': return 'Copied action';
  case 'production': return 'Production phase';
  case 'solar-phase': return 'Solar phase';
  case 'parliament': return 'Parliament';
  case 'political-phase': return 'Mars Parliament';
  default: return 'Event';
  }
}

/**
 * The VISUAL variant of a journal root event — derived from its `category` (the
 * server stamps it on the root-action log) plus the chain's event types. This
 * is what gives a milestone, a colony trade and a card play DISTINCT looks.
 */
function headerHasCard(header: LogMessage, card: CardName): boolean {
  return header.data.some((tok) => tok.type === LogMessageDataType.CARD && tok.value === card);
}

function rootVariant(header: LogMessage, chain: ReadonlyArray<GameEvent>): NotificationVariant {
  // THE CHAIRMANSHIP (Turmoil Redux) rides its own event: the `parliament`
  // category is shared with every vote and party action, so only the record
  // can tell them apart — and it is what carries the previous holder too.
  if (chain.some((e) => e.type === 'chairman-seated')) {
    return 'chairman';
  }
  // A PARTY'S EFFECT GAINED / LOST (PL-112): the diff's own root — the line and the typed event, nothing else.
  if (partyEffectIn(chain)) {
    return 'party-effect';
  }
  if (header.category === 'milestone' || chain.some((e) => e.type === 'milestone-claimed')) {
    return 'milestone';
  }
  if (header.category === 'award' || chain.some((e) => e.type === 'award-funded')) {
    return 'award';
  }
  // Vermin DAMAGE — the server stamps a 'vp-pressure' root the moment the card
  // reaches 10 animals (every player now loses 1 VP per city at scoring).
  if (header.category === 'vp-pressure') {
    return 'vp-loss';
  }
  // Vermin WARNING — the card was just PLAYED (a known special VP-pressure card;
  // recognised by its CardName, NOT by parsing text). No damage yet → a threat.
  if (header.category === 'card-play' && headerHasCard(header, CardName.VERMIN)) {
    return 'threat';
  }
  switch (header.category) {
  case 'card-play': return 'play-card';
  case 'card-action':
  case 'corporation-action':
  case 'ceo-action':
  case 'copied-action': return 'blue-action';
  case 'standard-project': return 'standard-project';
  case 'colony': return 'colony';
  case 'delta-project': return 'hydronetwork';
  case 'planetary-event': return 'planetary-event';
  default: break;
  }
  // A passive effect that surfaced as its OWN root chain (its trigger marker is
  // the root) — distinct from an action that triggered it as a child.
  const rootEvent = chain.find((e) => e.id === header.correlationId);
  if (rootEvent?.type === 'effect-triggered') {
    return 'passive-effect';
  }
  return 'event';
}

/**
 * TWO TEXTS, ONE FACT (Turmoil Redux — «Председательство»). The event is the
 * same for everybody; what differs is what it MEANS to the reader:
 *  · everyone else — the office is taken and this generation's quest is
 *    closed (the group's own header says it);
 *  · the PREVIOUS chairman — their delegate is back in their RESERVE, which is
 *    practical information (it can be spent again), not a statement of loss.
 * The addressee is structural: the seating record's `target.player`. When the
 * office did not change hands there is no target and nobody is told they lost
 * anything.
 */
function chairmanHeaderFor(header: LogMessage, chain: ReadonlyArray<GameEvent>, viewerColor: Color | undefined): LogMessage {
  const seated = chain.find((e) => e.type === 'chairman-seated');
  if (viewerColor === undefined || seated?.target?.player !== viewerColor) {
    return header;
  }
  return {
    ...header,
    message: 'Your delegate left the chairmanship and returned to your reserve',
    data: [],
  } as LogMessage;
}

/** A chairmanship that is the REWARD of the chairman quest — the same root walks the Career with reason `quest`. */
function questCausedChairmanship(chain: ReadonlyArray<GameEvent>): boolean {
  return chain.some((e) => e.type === 'agenda-advanced' && e.impact?.agenda?.reason === 'quest');
}

/** WHAT fired, off an effect-triggered marker's source: a tableau card, or the enacted resolution. */
function effectSourceOfMarker(marker: GameEvent | undefined): NotificationEffectSource | undefined {
  const s = marker?.source;
  if (s === undefined) {
    return undefined;
  }
  if (s.kind === 'card' || s.kind === 'corporation') {
    return {kind: 'card', card: s.card};
  }
  if (s.kind === 'resolution') {
    return {kind: 'resolution', resolution: s.id};
  }
  return undefined;
}

/** The source behind a passive-effect ROOT (the effect-triggered marker IS the root). */
function effectSourceOf(chain: ReadonlyArray<GameEvent>, correlationId: number | undefined): NotificationEffectSource | undefined {
  return effectSourceOfMarker(chain.find((e) => e.id === correlationId && e.type === 'effect-triggered'));
}

/**
 * THE PARLIAMENT'S OUTCOME EVENTS a card's play or action can write (Turmoil
 * Redux): a delegate placed by an effect (TR03, TR15), a neutral vote placed
 * by a card (TR31), a party's support paid or stripped (TR03, TR12, TR31), the
 * Agenda marker walked by a card (TR04). A notification whose chain carries
 * one is ABOUT THE PARLIAMENT: its card opens the table, where the cubes, the
 * areas and the marker all read as they stand now (registry row PL-025 —
 * the chairmanship card's own law, extended to the whole family).
 */
const PARLIAMENT_OUTCOME_EVENTS: ReadonlySet<GameEvent['type']> = new Set([
  'delegates-placed', 'neutral-delegates-placed', 'popular-support-gained', 'popular-support-discarded', 'agenda-advanced',
  // T05 Event Analysts — influence beyond the Career: the table's numbers moved for every reading of that seat.
  'influence-changed',
  // TR72 Banned Delegate:redux — a delegate taken off a resolution or a support area.
  'delegate-removed',
  // Septem Tribus:redux — a cube put on a party's banner (the party's effect is the seat's while it stands).
  'banner-cube-placed',
]);

/** A party's effect gained / lost by the seat (PL-112) rides this chain. */
export function partyEffectIn(chain: ReadonlyArray<GameEvent>): boolean {
  return chain.some((e) => e.type === 'party-effect-gained' || e.type === 'party-effect-lost');
}

/** Does this chain carry a Parliament outcome a card produced (never the sitting's own steps — those ride the sitting)? */
export function parliamentOutcomeIn(chain: ReadonlyArray<GameEvent>): boolean {
  return chain.some((e) => PARLIAMENT_OUTCOME_EVENTS.has(e.type) && e.source?.kind !== 'parliament');
}

/** The one action a fired passive offers: a resolution opens its own inspector; a card's story is the journal's. */
function effectCta(source: NotificationEffectSource | undefined): NotificationModel['cta'] {
  return source?.kind === 'resolution' ?
    {labelKey: 'Inspect', action: 'inspect-resolution'} :
    {labelKey: 'To journal', action: 'open-journal'};
}

/**
 * THE LAW'S ANSWER TO THE VIEWER'S OWN ACTION (Turmoil Redux). The viewer's
 * ordinary actions are suppressed — they just did them — but an ENACTED
 * RESOLUTION's passive that paid the viewer INSIDE that action is not the
 * viewer's doing: the law fired on them (Development Craze pays a placement's
 * bonuses a second time), and without a card the doubling would read as
 * numbers that silently grew. So the chain's resolution-sourced
 * `effect-triggered` marker — with a non-empty payout — becomes ONE
 * `passive-effect` card of its own: the effect's own log line as the headline
 * (the marker's first child message, else the generic «Effect triggered»), the
 * effect's own chips, the resolution as the source, its inspector as the
 * action. A marker that paid nothing (a bare cell) makes no card.
 */
function lawAnswerNotification(input: RootBuildInput, actor: Color): NotificationModel | undefined {
  const {chain} = input;
  const marker = chain.find((e) => e.type === 'effect-triggered' && e.source?.kind === 'resolution' && e.player === actor);
  const source = effectSourceOfMarker(marker);
  if (marker === undefined || source?.kind !== 'resolution') {
    return undefined;
  }
  // TOLD BY THE SCENE («СРАБАТЫВАНИЕ КАРТЫ», iteration 4): the law rose — or reacted in its place — and its payout
  // left its own printed icons for the counters; a card on the board about the same chain would tell it twice.
  if (reactionTold(input.cardReactions, input.correlationId, actor, source.resolution)) {
    return undefined;
  }
  const chips = mergeChips(chain.filter((e) => e.parentId === marker.id && e.player === actor).flatMap((e) => impactChips(e.impact)));
  // A law that REFUSED something (RX42 UNMI Veto: the rating the seat first by rating does not gain) pays nothing —
  // its card is the NAMED LOSS under the law's own line, never silence.
  const skipped = chips.length === 0 ? skippedLinesOf(chain.filter((e) => e.parentId === marker.id), actor) : [];
  if (chips.length === 0 && skipped.length === 0) {
    return undefined;
  }
  const own = input.children.find((m) => m.parentId === marker.id);
  const header: LogMessage = own ?? new LogMessage(LogMessageType.DEFAULT, 'Effect triggered: ${0}', [{type: LogMessageDataType.RESOLUTION, value: source.resolution}]);
  // Event order, never salience (PL-076) — a law's price before what it pays.
  const pills = chips.slice(0, 3);
  return {
    id: `g${input.correlationId}:law`,
    kind: 'normal',
    variant: 'passive-effect',
    priority: NOTIFICATION_PRIORITY.normal,
    sign: 'neutral',
    importance: 'notable',
    typeLabelKey: 'Effect triggered',
    category: input.header.category,
    actor,
    affects: [actor],
    header,
    pills,
    pillGroups: pills.length > 0 ? [{scope: 'actor', chips: pills}] : [],
    detailCount: 0,
    ...skippedField(skipped),
    correlationId: input.correlationId,
    generation: input.generation,
    ttl: NOTIFICATION_TTL.normal,
    persistent: false,
    cta: effectCta(source),
    createdAt: input.createdAt,
    effectSource: source,
  };
}

/**
 * A CARD'S REFUSAL INSIDE THE VIEWER'S OWN ACTION (P57 Preservation Program — the twin of `lawAnswerNotification` with
 * a CARD as the source): the viewer's ordinary action is suppressed, but the step of rating their own card's standing
 * effect ATE inside it is no part of what they pressed — without a card the rating would read as a rise that silently
 * came one short (invariant 4). The chain's card-sourced `effect-triggered` marker on the `rating-skipped` channel
 * becomes ONE `passive-effect` card: the card's own log line, the NAMED loss («ПРОПУЩЕНО · [РТ] +1 · reason»), the
 * card as the source, the journal as the action. The reaction scene rose the card and marked its struck icon, but it
 * prints no magnitude in words — so this card is never «told twice» and is not suppressed by it.
 */
function cardSkipNotification(input: RootBuildInput, actor: Color): NotificationModel | undefined {
  const {chain} = input;
  const marker = chain.find((e) => e.type === 'effect-triggered' && e.trigger === 'rating-skipped' &&
    (e.source?.kind === 'card' || e.source?.kind === 'corporation') && e.player === actor);
  const source = effectSourceOfMarker(marker);
  if (marker === undefined || source?.kind !== 'card') {
    return undefined;
  }
  const skipped = skippedLinesOf(chain.filter((e) => e.parentId === marker.id), actor);
  if (skipped.length === 0) {
    return undefined;
  }
  const own = input.children.find((m) => m.parentId === marker.id);
  const header: LogMessage = own ?? new LogMessage(LogMessageType.DEFAULT, 'Effect triggered: ${0}', [{type: LogMessageDataType.CARD, value: source.card}]);
  return {
    id: `g${input.correlationId}:card-skip`,
    kind: 'normal',
    variant: 'passive-effect',
    priority: NOTIFICATION_PRIORITY.normal,
    sign: 'neutral',
    importance: 'notable',
    typeLabelKey: 'Effect triggered',
    category: input.header.category,
    actor,
    affects: [actor],
    header,
    pills: [],
    pillGroups: [],
    detailCount: 0,
    ...skippedField(skipped),
    correlationId: input.correlationId,
    generation: input.generation,
    ttl: NOTIFICATION_TTL.normal,
    persistent: false,
    cta: effectCta(source),
    createdAt: input.createdAt,
    effectSource: source,
  };
}

/** The status card's headline keys (RX42): the veto now binds the viewer / no longer does. */
export const VETO_BINDS_YOU = '${0} now binds you: your terraform rating is the highest (${1})';
export const VETO_RELEASES_YOU = '${0} no longer binds you — the highest terraform rating now: ${1} (${2})';

/**
 * THE VETO'S STATUS MOVED FOR THE VIEWER (Turmoil Redux RX42 UNMI Veto — `rating-veto-changed`): a rating rose or
 * fell and the viewer ENTERED the set of seats first by rating (the law now refuses their rating) or LEFT it. Told
 * to the seat it is about, whoever moved the rating — their own play included (the gain that made them first is the
 * one thing their own action's card would have said nothing about); the law is the source, its inspector the action.
 */
function ratingVetoNotification(input: RootBuildInput, viewerColor: Color): NotificationModel | undefined {
  const event = input.chain.find((e) => e.type === 'rating-veto-changed' && e.impact.ratingVeto !== undefined &&
    (e.impact.ratingVeto.entered.includes(viewerColor) || e.impact.ratingVeto.left.includes(viewerColor)));
  const fact = event?.impact.ratingVeto;
  if (event === undefined || fact === undefined || event.source?.kind !== 'resolution') {
    return undefined;
  }
  const law = event.source.id;
  const entered = fact.entered.includes(viewerColor);
  const mine = fact.leaders.find((l) => l.color === viewerColor);
  const first = fact.leaders[0];
  const header = entered ?
    new LogMessage(LogMessageType.DEFAULT, VETO_BINDS_YOU, [
      {type: LogMessageDataType.RESOLUTION, value: law}, {type: LogMessageDataType.STRING, value: String(mine?.tr ?? '')},
    ]) :
    new LogMessage(LogMessageType.DEFAULT, VETO_RELEASES_YOU, [
      {type: LogMessageDataType.RESOLUTION, value: law},
      {type: LogMessageDataType.PLAYER, value: first?.color ?? viewerColor}, {type: LogMessageDataType.STRING, value: String(first?.tr ?? '')},
    ]);
  const source: NotificationEffectSource = {kind: 'resolution', resolution: law};
  return {
    id: `g${input.correlationId}:veto`,
    kind: 'normal',
    variant: 'passive-effect',
    priority: NOTIFICATION_PRIORITY.normal,
    sign: 'neutral',
    importance: 'notable',
    typeLabelKey: 'Enacted resolution',
    category: input.header.category,
    actor: event.player,
    affects: [viewerColor],
    header,
    pills: [],
    detailCount: 0,
    correlationId: input.correlationId,
    generation: input.generation,
    ttl: NOTIFICATION_TTL.normal,
    persistent: false,
    cta: effectCta(source),
    createdAt: input.createdAt,
    effectSource: source,
  };
}

/** The behaviour KIND a variant implies (priority / TTL / persistence channel). */
function variantKind(variant: NotificationVariant): NotificationKind {
  switch (variant) {
  case 'vp-loss':
  case 'destroy':
  case 'steal':
  case 'production-reduction':
  case 'production-transfer':
    return 'negative';
  // …and the chairmanship: a generation's quest is closed and an office
  // changed hands — a fact of the table, not one player's routine action.
  // …and a party's effect that is now (or no longer) the viewer's: the law of access moved for THEM — never an
  // «own ordinary action» to suppress, however it was caused (their second cube, their card).
  case 'chairman':
  case 'party-effect':
  case 'milestone':
  case 'award':
  case 'threat':
  case 'planetary-event':
    return 'important';
  default:
    return 'normal';
  }
}

/**
 * The CARD the kicker names under its type label (PL-150) — a card action's
 * own card, from the root log's first CARD token («${0} used ${1} action»),
 * else the root event's card source. Only the blue-action family: a play
 * already names its card as the body's whole subject, a standard project has
 * no card the player recognises by art.
 */
function variantTypeCard(variant: NotificationVariant, header: LogMessage, chain: ReadonlyArray<GameEvent>, correlationId: number): CardName | undefined {
  if (variant !== 'blue-action') {
    return undefined;
  }
  const token = header.data.find((tok) => tok.type === LogMessageDataType.CARD);
  if (token !== undefined) {
    return token.value as CardName;
  }
  return rootSourceCard(chain, correlationId);
}

/** The header label for a variant. */
function variantTypeLabel(variant: NotificationVariant, category: JournalActionCategory | undefined): string {
  switch (variant) {
  case 'milestone': return 'Achievement';
  case 'award': return 'Award';
  case 'chairman': return 'Chairmanship';
  case 'party-effect': return 'Party effect';
  case 'passive-effect': return 'Effect triggered';
  case 'hydronetwork': return 'Hydronetwork';
  case 'planetary-event': return 'Planetary event';
  case 'threat': return 'VP threat';
  case 'vp-loss': return 'VP loss';
  case 'destroy': return 'Resource lost';
  case 'steal': return 'Stolen';
  case 'production-reduction': return 'Income reduced';
  case 'production-transfer': return 'Income redirected';
  default: return categoryTypeLabel(category);
  }
}

// ── Impact pill summary ─────────────────────────────────────────────────────

function signed(n: number): string {
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`;
}

/** Parse a pre-formatted chip amount ('+2' / '−2', with a real minus sign). */
function chipValue(text: string): number {
  const normalized = text.replace(/−/g, '-');
  const n = Number.parseInt(normalized, 10);
  return Number.isNaN(n) ? 0 : n;
}

/**
 * Merge chips that share icon + production + saved + SIGN, summing their amounts. A price and an income of one
 * resource are two statements, never one net (FK · PL-065 / PL-087: «+1 / −2» read as «−1», «−2 and +14» as «+12»).
 */
export function mergeChips(chips: ReadonlyArray<JournalImpactChip>): Array<JournalImpactChip> {
  const order: Array<string> = [];
  const byKey = new Map<string, JournalImpactChip & {sum: number}>();
  for (const c of chips) {
    // A COUNTED gain keeps its own pill (PL-195): its reason is part of its identity.
    const key = `${c.icon}|${c.production === true ? 1 : 0}|${c.saved === true ? 1 : 0}|${chipValue(c.text) < 0 ? '-' : '+'}|${c.basis === undefined ? '' : `${c.basis.unitKey}:${c.basis.count}`}`;
    const existing = byKey.get(key);
    if (existing === undefined) {
      byKey.set(key, {...c, sum: chipValue(c.text)});
      order.push(key);
    } else {
      existing.sum += chipValue(c.text);
    }
  }
  const out: Array<JournalImpactChip> = [];
  for (const key of order) {
    const m = byKey.get(key);
    if (m === undefined || m.sum === 0) {
      continue;
    }
    out.push({
      icon: m.icon,
      text: m.saved === true ? `−${Math.abs(m.sum)}` : signed(m.sum),
      // Conditional spread — an `undefined`-valued key is not the same object
      // as an absent key (deep-equality, JSON round-trips).
      ...(m.production === true ? {production: true} : {}),
      ...(m.saved === true ? {saved: true} : {}),
      ...(m.basis !== undefined ? {basis: m.basis} : {}),
    });
  }
  return out;
}

/**
 * Salience rank for the compact headline (lower = shown first). GAINS lead,
 * the cost trails — what the player GOT before what they paid:
 *   0–3 positive (TR, cards, resource gains, production gains),
 *   5–6 losses (stock loss / payment, production loss),
 *   7   a discount (a saving, but cost-related).
 */
function chipRank(chip: JournalImpactChip): number {
  if (chip.saved === true) {
    return 7;
  }
  const positive = chip.text.startsWith('+');
  if (positive) {
    const unit = UNIT_RANK.get(chip.icon);
    if (unit !== undefined) {
      return unit; // TR (0) / cards (1)
    }
    return chip.production === true ? 3 : 2;
  }
  // Negatives — losses / payment — last. The M€ PRICE is the move's context, never its effect: since a price and an
  // income stay two chips (FK · PL-087), it ranks LAST so a capped line drops it before a loss the card itself made
  // (Party Sanctions' «[neutral] −3» was pushed out by «M€ +2 · M€ −2» — FL).
  if (chip.icon === 'megacredits' && chip.production !== true) {
    return 6.5;
  }
  return chip.production === true ? 6 : 5;
}

/**
 * Split the CONTEXT rows into OWNERSHIP clusters — the structured answer to
 * «whose chips are these?». The viewer's rows are excluded by the CALLER
 * (they lead the card as the band); what remains is:
 *  - `planet`  — global-parameter rows / rows of purely neutral readouts
 *                (board outcomes, nobody's reward);
 *  - `others`  — rows credited to a player other than the actor (`vm.player`
 *                is set exactly then — see `buildEventChildren`);
 *  - `actor`   — everything else (the initiator's own costs and gains).
 * Cluster order: planet → actor → others (board fact, then the initiator's
 * story, then third parties). Chips merge to the net WITHIN a cluster and
 * keep the gains-first ranking.
 */
export function contextPillGroups(vms: ReadonlyArray<JournalChildVM>, maxPerGroup = 4): Array<NotificationPillGroup> {
  const planet: Array<JournalImpactChip> = [];
  const actor: Array<JournalImpactChip> = [];
  const othersByOwner = new Map<Color, Array<JournalImpactChip>>();
  const ownerOrder: Array<Color> = [];
  for (const vm of vms) {
    if (vm.chips.length === 0) {
      continue;
    }
    const allNeutral = vm.chips.every((c) => c.neutral === true);
    if (vm.bucket === 'globalParameter' || allNeutral) {
      planet.push(...vm.chips);
      continue;
    }
    if (vm.player !== undefined) {
      const arr = othersByOwner.get(vm.player);
      if (arr === undefined) {
        othersByOwner.set(vm.player, [...vm.chips]);
        ownerOrder.push(vm.player);
      } else {
        arr.push(...vm.chips);
      }
      continue;
    }
    actor.push(...vm.chips);
  }
  // A cluster's pills read in EVENT order too (PL-076): the actor's «−1 [mech] · +1 [plant production] · +1 [M€
  // production]» is the rival's whole reading of the action, and sorted by salience it read «+1 +1 −1» — the two
  // results ahead of the price that bought them.
  // …and when a cluster is OVER its cap, the chips that LEAVE are the least salient (`chipRank` — the M€ price last),
  // the kept ones still in event order: a cut by position dropped Party Sanctions' «[neutral] −3», the card's whole
  // point, behind «M€ +2 · M€ −2» once a price and an income stayed two chips (FL).
  const pack = (chips: Array<JournalImpactChip>): Array<JournalImpactChip> => {
    const merged = mergeChips(chips);
    if (merged.length <= maxPerGroup) {
      return merged;
    }
    const keep = new Set(merged.map((chip, i) => ({i, rank: chipRank(chip)}))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .slice(0, maxPerGroup)
      .map((entry) => entry.i));
    return merged.filter((_, i) => keep.has(i));
  };
  const groups: Array<NotificationPillGroup> = [];
  const packedPlanet = pack(planet);
  if (packedPlanet.length > 0) {
    groups.push({scope: 'planet', chips: packedPlanet});
  }
  const packedActor = pack(actor);
  if (packedActor.length > 0) {
    groups.push({scope: 'actor', chips: packedActor});
  }
  for (const owner of ownerOrder) {
    const packed = pack(othersByOwner.get(owner) ?? []);
    if (packed.length > 0) {
      groups.push({scope: 'others', owner, chips: packed});
    }
  }
  return groups;
}

/**
 * Reduce a chain's breakdown rows to the headline pills (top few merged net
 * deltas) + the count of breakdown rows behind "+N details".
 */
export function summarizeImpact(vms: ReadonlyArray<JournalChildVM>, maxPills = 3): {pills: Array<JournalImpactChip>; detailCount: number} {
  const all: Array<JournalImpactChip> = [];
  for (const vm of vms) {
    all.push(...vm.chips);
  }
  // THE PILLS READ IN EVENT ORDER (PL-076, the owner's decision 2026-10-10): the price first, then what it bought —
  // the order the printed row and the journal already speak («[fighter] → [mech]», «−1 → +1»). A salience sort
  // once put every gain ahead of the cost («+1 +1 −1» for a spend-then-gain action), which reversed cause and
  // consequence on the one card the rival reads. `mergeChips` keeps first appearance, so the chain's order is the
  // pills' order; the cut keeps the first few, never the «most salient».
  const merged = mergeChips(all);
  return {pills: merged.slice(0, maxPills), detailCount: vms.length};
}

/**
 * The chain WITHOUT what the drawn-cards reveal tells the viewer (P53 · ledger FL): the viewer's draw / discard tagged
 * `revealed` is presented by the reveal on THEIR screen, so the card's context lines never repeat it («● PLAYER1
 * получил +2 · заплатил −2» about the viewer's own Pluto bonus, in the third person). The SAME array when nothing is
 * dropped (callers reuse their rows then). The journal keeps every event.
 */
function withoutRevealedToViewer(chain: ReadonlyArray<GameEvent>, viewer: Color | undefined): ReadonlyArray<GameEvent> {
  if (viewer === undefined || !chain.some((e) => e.player === viewer && e.tags?.includes('revealed') === true)) {
    return chain;
  }
  const answered = discardsOfToldDraws(chain, viewer);
  return chain.filter((e) => !(e.player === viewer && e.tags?.includes('revealed') === true) && !answered.has(e.id));
}

/**
 * Re-derive a root event's IMPACT (pills + breakdown rows) from the LATEST
 * fetched events. Used to REFRESH a still-visible root notification when its
 * chain grows AFTER it was first shown — e.g. an opponent's colony trade whose
 * reward (a deferred "add floaters to a card" pick) resolved a moment after the
 * fee, so the first build saw only the fee. Keyed by the same correlationId, so
 * the visible card gains the missing gain chip without re-animating.
 */
export function recomputeRootImpact(
  events: ReadonlyArray<GameEvent>,
  correlationId: number,
  actor: Color | undefined,
  viewerColor?: Color,
): {pills: Array<JournalImpactChip>; pillGroups: Array<NotificationPillGroup>; detailCount: number; childVMs: Array<JournalChildVM>; viewerImpact: ViewerImpactMeta; skipped: Array<NotificationSkippedLine>} {
  const chain = events.filter((e) => e.correlationId === correlationId);
  const childVMs = buildEventChildren(chain, correlationId, actor);
  const viewerImpact = viewerImpactOfChain(chain, viewerColor, actor);
  const told = withoutRevealedToViewer(chain, viewerColor);
  const contextBase = told === chain ? childVMs : buildEventChildren(told, correlationId, actor);
  const contextVms = viewerImpact.sign === 'neutral' ? contextBase :
    contextBase.filter((vm) => vm.player !== viewerColor);
  const {pills} = summarizeImpact(contextVms);
  const withSource: ViewerImpactMeta = viewerImpact.sign === 'neutral' ? viewerImpact : {
    ...viewerImpact,
    sourceCard: viewerImpact.sourceCard ?? rootSourceCard(chain, correlationId),
  };
  return {pills, pillGroups: contextPillGroups(contextVms), detailCount: childVMs.length, childVMs, viewerImpact: withSource, skipped: skippedLinesOf(chain, actor)};
}

/**
 * NO SILENT LOSS, on the card: every effect of this chain that could NOT apply
 * (the server's own `effect-skipped` records), in chain order. The line names the
 * owner only when the lost effect was not the actor's.
 */
export function skippedLinesOf(chain: ReadonlyArray<GameEvent>, actor: Color | undefined): Array<NotificationSkippedLine> {
  const lines: Array<NotificationSkippedLine> = [];
  for (const e of chain) {
    if (e.type !== 'effect-skipped' || e.impact.skipped === undefined) {
      continue;
    }
    const row = skippedRowOf(e.impact.skipped);
    lines.push({...row, ...(e.player !== undefined && e.player !== actor ? {owner: e.player} : {})});
  }
  return lines;
}

/**
 * WHO LET THE PLAY THROUGH (TR49 class): every `requirement-eased` record of this chain whose modifier is a card —
 * or a LAW (RX36 Live Experiments: the paid waiver of an enacted resolution) — in chain order: the rival's line
 * «требование снято / ±2 ‹card›» / «требование снято · ‹закон›».
 */
export function easedLinesOf(chain: ReadonlyArray<GameEvent>): Array<NotificationEasedLine> {
  const lines: Array<NotificationEasedLine> = [];
  for (const e of chain) {
    const fact = e.type === 'requirement-eased' ? e.impact.requirementEased : undefined;
    if (fact === undefined) {
      continue;
    }
    const how = {kind: fact.kind, oneShot: fact.oneShot, ...(fact.steps !== undefined ? {steps: fact.steps} : {}), ...(fact.via !== undefined ? {via: fact.via} : {})};
    if (e.source?.kind === 'card' || e.source?.kind === 'corporation') {
      lines.push({source: e.source.card, ...how});
    } else if (e.source?.kind === 'resolution') {
      lines.push({law: e.source.id, ...how});
    }
  }
  return lines;
}

/** The optional field, absent when nobody helped the play through. */
function easedField(lines: Array<NotificationEasedLine>): {eased?: ReadonlyArray<NotificationEasedLine>} {
  return lines.length > 0 ? {eased: lines} : {};
}

/** The optional model field, absent (not an empty list) when nothing was skipped. */
function skippedField(lines: Array<NotificationSkippedLine>): {skipped?: ReadonlyArray<NotificationSkippedLine>} {
  return lines.length > 0 ? {skipped: lines} : {};
}

// ── Root-event notification ─────────────────────────────────────────────────

type RootBuildInput = {
  correlationId: number;
  header: LogMessage;
  children: ReadonlyArray<LogMessage>;
  chain: ReadonlyArray<GameEvent>;
  /** Reveal marker of a message in THIS chain (folds the reveal into the card). */
  reveal?: LogMessage;
  viewerColor: Color;
  generation: number;
  createdAt: number;
  /** The server's card-reaction ring as the applied view carries it (iteration 4 — `reactionTold`). */
  cardReactions?: ReadonlyArray<CardReactionRecord>;
};

/** The CARD heading a chain (its root action's card / corp / std project). */
function rootSourceCard(chain: ReadonlyArray<GameEvent>, correlationId: number): CardName | undefined {
  const root = chain.find((e) => e.id === correlationId);
  const s = root?.source;
  if (s !== undefined && (s.kind === 'card' || s.kind === 'corporation' || s.kind === 'standardProject')) {
    return s.card;
  }
  return undefined;
}

/**
 * Build the notification for ONE journal root event, or `undefined` when it
 * should be SUPPRESSED (the viewer's OWN ordinary action — they just did it).
 * Milestone / award highlights are shown regardless of actor.
 *
 * VIEWER-FIRST: the model carries the viewer's OWN deltas (`viewerImpact`) as
 * the primary layer whenever another player's action touched them — a loss the
 * viewer suffered upgrades the SAME card to the hostile kind (`negative`)
 * instead of spawning a second card beside the action's own one (the old
 * root + `neg<corr>` double). The initiator's story stays as the cause line +
 * context pills; the full chain lives in the journal.
 */
function buildRootNotification(input: RootBuildInput): NotificationModel | undefined {
  const {header, chain, viewerColor} = input;
  // A root the feed never carries (the content policy's list, with the surface that IS its telling): the
  // production phase's income is the console's generation scene / the desktop's «new generation» toast — a toast per
  // seat per generation would be the HUD's own numbers read back, and a rival's income is the journal's.
  if (announcedElsewhere(header.category)) {
    return undefined;
  }
  const actor = rootActor(header, chain);
  // THE VETO'S STATUS MOVED FOR THE VIEWER (RX42) — told first, to the seat it is about, unless the same chain hurt
  // the viewer (the loss leads; the journal keeps the status line).
  const vetoCard = ratingVetoNotification(input, viewerColor);
  if (vetoCard !== undefined && viewerImpactOfChain(chain, viewerColor, actor).losses.length === 0) {
    return vetoCard;
  }
  const variant = rootVariant(header, chain);
  let kind = variantKind(variant);

  // Suppress the viewer's own ordinary actions — no self-spam for a card you
  // just played. Highlights / threats / VP-pressure are worth a card even when
  // yours (kind !== 'normal'), so only ordinary actions are dropped.
  if (kind === 'normal' && actor !== undefined && actor === viewerColor) {
    // …except what the LAW did to them inside it (see lawAnswerNotification), and what their own CARD refused in it
    // (P57 — `cardSkipNotification`).
    return lawAnswerNotification(input, actor) ?? cardSkipNotification(input, actor);
  }
  // …and the CHAIRMANSHIP is suppressed for its own actor whatever its kind:
  // the player who completed the quest walked through the whole flow
  // («ПРЕДСЕДАТЕЛЬСТВО»), so a card announcing it to them is a second telling.
  if (variant === 'chairman' && actor !== undefined && actor === viewerColor) {
    return undefined;
  }
  // …and a chairmanship a rival took by COMPLETING THE QUEST was already told to every other seat by the quest's own
  // strip (`questCeremony.ts`, the milestone family's remote beat) — a second card about the same moment is noise. The
  // one seat it still reaches is the previous chairman: their delegate left the chair (no silent loss).
  if (variant === 'chairman' && questCausedChairmanship(chain) && chain.find((e) => e.type === 'chairman-seated')?.target?.player !== viewerColor) {
    return undefined;
  }
  // A PARTY'S EFFECT gained / lost is told to the seat it is about and to nobody else (the owner's default — a
  // rival reads another seat's access in the journal; the enactment, everyone's, is the sitting's own telling).
  if (variant === 'party-effect' && actor !== viewerColor) {
    return undefined;
  }
  // …and a GAIN the viewer's own vote won in the HALL was told there (the access scene — the seal travelled from the
  // delegate into «ВАШИ ЭФФЕКТЫ», `accessToldOnStage.ts`): a card on the board would tell the same moment twice.
  if (variant === 'party-effect') {
    const gained = chain.find((e) => e.type === 'party-effect-gained');
    // …and a gain the viewer's CUBE opened on a party's banner (Septem Tribus:redux — the `card` road): the banner mode
    // plays the same scene in the hall.
    const basis = gained?.impact?.partyEffect?.basis;
    if (gained !== undefined && (basis === 'delegates' || basis === 'card') && consumeAccessToldOnStage(gained.impact?.partyEffect?.party)) {
      return undefined;
    }
  }

  // The viewer's own typed deltas inside this chain (empty when they ARE the
  // actor — an own highlight presents action-first, not "you paid 8 M€").
  const viewerImpact = viewerImpactOfChain(chain, viewerColor, actor);
  const viewerLoss = viewerImpact.losses.length > 0;
  // A cross-player loss upgrades the card to the hostile behaviour family:
  // priority just under the turn prompts, the longer TTL, exempt from the
  // personal feed filter, shown even while the journal is open.
  if (viewerLoss && kind === 'normal') {
    kind = 'negative';
  }

  const vms = buildEventChildren(chain, input.correlationId, actor);
  // Context pills: the ACTION's own outcome. When the card leads with the
  // viewer band, the viewer's rows move INTO the band — repeating them below
  // as anonymous pills would read as a second, unrelated change. And what the
  // drawn-cards REVEAL tells the viewer on screen (FL) is not told here either.
  const told = withoutRevealedToViewer(chain, viewerColor);
  const contextBase = told === chain ? vms : buildEventChildren(told, input.correlationId, actor);
  const contextVms = viewerImpact.sign === 'neutral' ? contextBase :
    contextBase.filter((vm) => vm.player !== viewerColor);
  const {pills} = summarizeImpact(contextVms);
  // …and the same context SPLIT BY OWNER (planet / actor / third players), so
  // a chip can never masquerade as the viewer's reward.
  const pillGroups = contextPillGroups(contextVms);
  const sourceCard = rootSourceCard(chain, input.correlationId);
  const importance = importanceForRoot({
    viewerLoss,
    viewerGain: viewerImpact.gains.length > 0,
    prestige: variant === 'milestone' || variant === 'award',
    threat: variant === 'threat' || variant === 'planetary-event',
    vpPressure: variant === 'vp-loss',
  });

  const impact: ViewerImpactMeta | undefined = viewerImpact.sign === 'neutral' ? undefined : {
    ...viewerImpact,
    // The action's own card is the honest cause when the loss event carried
    // no source of its own (the root card is what the player recognises).
    sourceCard: viewerImpact.sourceCard ?? sourceCard,
  };

  return {
    id: `g${input.correlationId}`,
    kind,
    variant,
    priority: NOTIFICATION_PRIORITY[kind],
    sign: viewerImpact.sign,
    importance,
    viewerImpact: impact,
    // The legacy hostile meta rides along for the frozen desktop card — the
    // console shell reads `viewerImpact` only.
    negative: viewerLoss ? {
      attacker: impact?.attacker,
      sourceCard: impact?.sourceCard,
      scope: impact?.scope ?? 'stock',
      transfer: impact?.transfer === true,
      loss: viewerImpact.losses,
      gain: impact?.transfer === true ? viewerImpact.losses.map((c) => ({...c, text: c.text.replace('−', '+')})) : undefined,
    } : undefined,
    typeLabelKey: variantTypeLabel(variant, header.category),
    ...(variantTypeCard(variant, header, chain, input.correlationId) !== undefined ? {typeLabelCard: variantTypeCard(variant, header, chain, input.correlationId)} : {}),
    category: header.category,
    actor,
    // Structured feed-filter metadata: who the chain's typed deltas touch.
    affects: affectedPlayersOfChain(chain),
    header: variant === 'chairman' ? chairmanHeaderFor(header, chain, viewerColor) : header,
    childVMs: vms,
    pills,
    pillGroups: pillGroups.length > 0 ? pillGroups : undefined,
    detailCount: vms.length,
    ...skippedField(skippedLinesOf(chain, actor)),
    ...easedField(easedLinesOf(chain)),
    correlationId: input.correlationId,
    generation: input.generation,
    ttl: NOTIFICATION_TTL[kind],
    persistent: false,
    // THE OBJECT THE CARD IS ABOUT: a chairmanship card opens the Parliament,
    // where the office, the quest and the Agenda track all read as they stand
    // now (nothing is replayed — the beats belonged to the player who acted).
    cta: variant === 'chairman' || variant === 'party-effect' || parliamentOutcomeIn(chain) ?
      {labelKey: 'Open the Parliament', action: 'open-parliament'} :
      variant === 'passive-effect' ?
        effectCta(effectSourceOf(chain, input.correlationId)) :
        {labelKey: 'To journal', action: 'open-journal'},
    createdAt: input.createdAt,
    effectSource: variant === 'passive-effect' ? effectSourceOf(chain, input.correlationId) : undefined,
    reveal: input.reveal?.reveal !== undefined ? {
      origin: input.reveal.reveal.origin,
      result: input.reveal.reveal.result,
      source: input.reveal.reveal.source,
      actor,
      cards: revealedCardNames(input.reveal),
    } : undefined,
  };
}

function eventsByCorrelation(events: ReadonlyArray<GameEvent>): Map<number, Array<GameEvent>> {
  const map = new Map<number, Array<GameEvent>>();
  for (const e of events) {
    const arr = map.get(e.correlationId);
    if (arr === undefined) {
      map.set(e.correlationId, [e]);
    } else {
      arr.push(e);
    }
  }
  return map;
}

export type DiffInput = {
  messages: ReadonlyArray<LogMessage>;
  events: ReadonlyArray<GameEvent>;
  seen: ReadonlySet<number>;
  /**
   * Correlations currently held in the PREPARING stage — their models are
   * REBUILT from the fresh stream even though their ids are already seen, so
   * a released card always carries the latest (complete) chain. The caller
   * decides hold-vs-release; this diff only rebuilds.
   */
  rebuildIds?: ReadonlySet<number>;
  /** The server's card-reaction ring as the applied view carries it (iteration 4 — `reactionTold`). */
  cardReactions?: ReadonlyArray<CardReactionRecord>;
  viewerColor: Color;
  generation: number;
  createdAt: number;
};

/**
 * Diff the current generation's journal stream against the already-seen root
 * `correlationId`s. Returns the NEW notification models to show (own ordinary
 * actions filtered out) AND every correlationId encountered (the caller seeds
 * its seen-set with ALL of them, so suppressed events never pop later).
 *
 * ONE ACTION → ONE CARD: a chain that carries a viewer loss emits ONE hostile-
 * upgraded card (`hostileCoveredIds` — the caller seeds the negative seen-set
 * so the standalone hostile diff never doubles it), and a chain that carries a
 * public reveal folds the reveal INTO its card (`revealCoveredKeys` — same
 * contract for the standalone reveal diff). The standalone diffs stay as
 * fallbacks for what a root card cannot cover (a loss that recorded after the
 * root was seen; a reveal outside a correlation chain).
 */
export function diffRootNotifications(input: DiffInput): {
  models: Array<NotificationModel>;
  encounteredIds: Array<number>;
  hostileCoveredIds: Array<number>;
  revealCoveredKeys: Array<string>;
} {
  const byCorr = eventsByCorrelation(input.events);
  const revealByCorr = new Map<number, LogMessage>();
  for (const m of input.messages) {
    if (m.reveal !== undefined && m.correlationId !== undefined && !revealByCorr.has(m.correlationId)) {
      revealByCorr.set(m.correlationId, m);
    }
  }
  const models: Array<NotificationModel> = [];
  const encounteredIds: Array<number> = [];
  const hostileCoveredIds: Array<number> = [];
  const revealCoveredKeys: Array<string> = [];
  for (const node of buildJournalView(input.messages)) {
    const correlationId = node.kind === 'group' ? node.correlationId : node.message.correlationId;
    if (correlationId === undefined) {
      continue; // system line / generation divider / legacy log — not a root event
    }
    encounteredIds.push(correlationId);
    if (input.seen.has(correlationId) && input.rebuildIds?.has(correlationId) !== true) {
      continue;
    }
    const header = node.kind === 'group' ? node.header : node.message;
    const children = node.kind === 'group' ? node.children : [];
    const model = buildRootNotification({
      correlationId, header, children,
      chain: byCorr.get(correlationId) ?? [],
      reveal: revealByCorr.get(correlationId),
      viewerColor: input.viewerColor,
      generation: input.generation,
      createdAt: input.createdAt,
      cardReactions: input.cardReactions,
    });
    if (model !== undefined) {
      models.push(model);
      if (model.viewerImpact !== undefined && model.viewerImpact.losses.length > 0) {
        hostileCoveredIds.push(correlationId);
      }
      const revealMsg = revealByCorr.get(correlationId);
      if (model.reveal !== undefined && revealMsg !== undefined) {
        revealCoveredKeys.push(revealKeyOf(revealMsg, input.generation));
      }
    }
  }
  return {models, encounteredIds, hostileCoveredIds, revealCoveredKeys};
}

/**
 * Burst control: when a single diff yields more than {@link COALESCE_THRESHOLD}
 * fresh ORDINARY events (an opponent ran a whole turn while we were idle),
 * collapse the normal ones into ONE per-actor summary card. Highlights
 * (important) always stay individual — and so does ANY card whose sign is not
 * neutral for the viewer: a personal gain/loss must never be swallowed into an
 * anonymous «События: N» summary.
 */
export function coalesceBurst(models: ReadonlyArray<NotificationModel>): Array<NotificationModel> {
  const normal = models.filter((m) => m.kind === 'normal' && m.sign === 'neutral');
  const rest = models.filter((m) => m.kind !== 'normal' || m.sign !== 'neutral');
  if (normal.length <= COALESCE_THRESHOLD) {
    return [...models];
  }
  const byActor = new Map<string, Array<NotificationModel>>();
  const actorOrder: Array<string> = [];
  for (const m of normal) {
    const key = m.actor ?? '';
    const arr = byActor.get(key);
    if (arr === undefined) {
      byActor.set(key, [m]);
      actorOrder.push(key);
    } else {
      arr.push(m);
    }
  }
  const summaries: Array<NotificationModel> = [];
  for (const key of actorOrder) {
    const group = byActor.get(key) ?? [];
    if (group.length === 1) {
      summaries.push(group[0]);
      continue;
    }
    const last = group[group.length - 1];
    const pills = mergeChips(group.flatMap((m) => m.pills)).sort((a, b) => chipRank(a) - chipRank(b)).slice(0, 3);
    // The summary stands for its members — its `affects` is their UNION, so a
    // burst containing one viewer-involving event stays visible in the
    // personal feed mode (the filter sees the merged card, not the members).
    const affects: Array<Color> = [];
    for (const m of group) {
      for (const color of m.affects ?? []) {
        if (!affects.includes(color)) {
          affects.push(color);
        }
      }
    }
    summaries.push({
      ...last,
      id: `gsum:${last.generation}:${key}:${last.correlationId}`,
      variant: 'event',
      typeLabelKey: 'Multiple events',
      // A summary only ever merges sign-neutral ambient cards — restate both
      // axes AND the per-event payloads so a spread field can never smuggle a
      // member's semantics in (a folded reveal line on «События: N» would
      // attribute one member's reveal to the whole burst).
      sign: 'neutral',
      importance: 'ambient',
      viewerImpact: undefined,
      negative: undefined,
      reveal: undefined,
      effectSource: undefined,
      header: undefined,
      childVMs: undefined,
      affects,
      pills,
      detailCount: 0,
      correlationId: last.correlationId,
      groupCount: group.length,
      cta: {labelKey: 'To journal', action: 'open-journal'},
    });
  }
  return [...rest, ...summaries];
}

// ── Turn notification (your-turn / action-required) ─────────────────────────

function titleText(title: string | Message | undefined): string | undefined {
  if (title === undefined) {
    return undefined;
  }
  return typeof title === 'string' ? title : title.message;
}

/**
 * Derive the singleton "turn" notification from `waitingFor`:
 *  - undefined / optional → none (not the viewer's forced move);
 *  - the inline action menu → YOUR TURN, but ONLY on a real hand-off
 *    (`opts.freshTurn`): the turn just transitioned TO the player. NOT on a
 *    continuation of the same turn (the action menu reappears after a
 *    sub-prompt — still their two actions, the turn never left them) nor for
 *    the lone non-passed player repeating turns (control is never handed off);
 *  - anything else (a mandatory sub-prompt) → ACTION REQUIRED (always).
 */
export function buildTurnNotification(
  waitingFor: PlayerInputModel | undefined,
  opts: {generation: number; createdAt: number; freshTurn: boolean},
): NotificationModel | undefined {
  if (waitingFor === undefined || waitingFor.optional === true) {
    return undefined;
  }
  const title = titleText(waitingFor.title);
  const isActionMenu = waitingFor.type === 'or' && title !== undefined && ACTION_MENU_TITLES.has(title);

  if (isActionMenu) {
    if (!opts.freshTurn) {
      // Same turn continuing (after a sub-prompt) OR the lone player repeating
      // their turns — the turn was never handed off, so don't re-announce it.
      return undefined;
    }
    return {
      id: 'turn:your-turn',
      kind: 'your-turn',
      variant: 'your-turn',
      priority: NOTIFICATION_PRIORITY['your-turn'],
      sign: 'neutral',
      importance: 'attention',
      typeLabelKey: 'Your turn',
      pills: [],
      detailCount: 0,
      bodyKey: 'Choose an action',
      generation: opts.generation,
      ttl: NOTIFICATION_TTL['your-turn'],
      persistent: true,
      // YOUR TURN's button just acknowledges + closes the card — the action UI is
      // already in front of the player (the inline action menu / dedicated buttons).
      cta: {labelKey: 'Got it', action: 'dismiss'},
      createdAt: opts.createdAt,
    };
  }

  // A pending placement / colony build the server marked cancellable (pay-on-
  // commit standard projects) gets a calm "Cancel" affordance right in the
  // notification — the most visible signal that the game is waiting on input.
  const cancelCta = cancelCtaFor(waitingFor);
  return {
    id: 'turn:action-required',
    kind: 'action-required',
    variant: 'action-required',
    priority: NOTIFICATION_PRIORITY['action-required'],
    sign: 'neutral',
    importance: 'attention',
    typeLabelKey: 'Action required',
    pills: [],
    detailCount: 0,
    prompt: waitingFor.title,
    bodyKey: waitingFor.warning !== undefined ? undefined : undefined,
    generation: opts.generation,
    ttl: NOTIFICATION_TTL['action-required'],
    persistent: true,
    cta: {labelKey: 'Go to action', action: 'go-to-action'},
    cancelCta,
    createdAt: opts.createdAt,
  };
}

/** The contextual "Cancel" CTA for a cancellable pending placement, else undefined. */
function cancelCtaFor(waitingFor: PlayerInputModel): NotificationModel['cancelCta'] {
  if (waitingFor.placementContext?.cancellable !== true) {
    return undefined;
  }
  const labelKey = waitingFor.type === 'colony' ? 'Cancel construction' : 'Cancel placement';
  return {labelKey, action: 'cancel'};
}

/** A "new generation" highlight (driven by the game.generation diff). */
export function buildGenerationNotification(generation: number, createdAt: number): NotificationModel {
  return {
    id: `gen:${generation}`,
    kind: 'important',
    variant: 'generation',
    priority: NOTIFICATION_PRIORITY['important'],
    sign: 'neutral',
    importance: 'notable',
    typeLabelKey: 'New generation',
    pills: [],
    detailCount: 0,
    // The generation number itself reads as the body ("Поколение N") via the
    // card's metaLine — no redundant "a new generation begins" string.
    generation,
    ttl: NOTIFICATION_TTL['important'],
    persistent: false,
    cta: {labelKey: 'To journal', action: 'open-journal'},
    createdAt,
  };
}

/**
 * The one-shot "Terraforming complete" prestige highlight — Temperature +
 * Oxygen + Oceans first reached completion (Venus NEVER gates this; see
 * `terraformingCelebration.ts` for the trigger). `finalGeneration` controls
 * the honest subtitle: true (default multiplayer — completing the three
 * parameters IS the game-end condition, so this generation is the last) →
 * "This is the final generation"; false (solo mid-run / a Venus-required
 * game-end variant) → a neutral completion line instead of a false claim.
 */
export function buildTerraformingCompleteNotification(generation: number, finalGeneration: boolean, createdAt: number): NotificationModel {
  return {
    // Stable singleton id — `pushTransient` de-dups by id, so even a stray
    // double-detect could never show two cards.
    id: 'terraforming-complete',
    kind: 'important',
    variant: 'terraforming-complete',
    priority: NOTIFICATION_PRIORITY['important'],
    sign: 'neutral',
    importance: 'critical',
    typeLabelKey: 'Terraforming complete',
    bodyKey: finalGeneration ? 'This is the final generation' : 'Temperature, oxygen and oceans are complete',
    pills: [],
    detailCount: 0,
    generation,
    // The single biggest announcement of the game — lingers longer than an
    // ordinary important card (mirrors the hostile-card reasoning).
    ttl: 14_000,
    persistent: false,
    cta: {labelKey: 'To journal', action: 'open-journal'},
    createdAt,
  };
}

// ── Hostile / negative events (the VIEWER lost something to another player) ──

/** The attacker behind a viewer-loss event — the recipient (steal/transfer) or
 *  the source card's owner (destroy/reduction). `undefined` ⇒ not a player attack
 *  (a cost / global event / the viewer's own spend). */
function attackerOf(e: GameEvent, viewer: Color): Color | undefined {
  if (e.target?.player !== undefined && e.target.player !== viewer) {
    return e.target.player;
  }
  const s = e.source;
  if (s !== undefined && (s.kind === 'card' || s.kind === 'corporation') && s.owner !== undefined && s.owner !== viewer) {
    return s.owner;
  }
  return undefined;
}

/** The card / corp / standard project behind a loss event. */
function negativeSourceCard(e: GameEvent): CardName | undefined {
  const s = e.source;
  if (s !== undefined && (s.kind === 'card' || s.kind === 'corporation' || s.kind === 'standardProject')) {
    return s.card;
  }
  return undefined;
}

/** Only the LOSS chips of an event (negative; a discount saving is NOT a loss). */
function negativeChips(e: GameEvent): Array<JournalImpactChip> {
  return impactChips(e.impact).filter((c) => c.saved !== true && c.text.startsWith('−'));
}

/** A negative event the VIEWER suffered FROM ANOTHER PLAYER (not a cost/own-spend). */
function isViewerVictimEvent(e: GameEvent, viewer: Color): boolean {
  // A DELEGATE TAKEN OFF THE TABLE (TR72) is the ACTOR's event and its victim rides `target.player` — the reverse
  // of a steal's shape this diff reads (`player` the victim, `target` the thief). Its victim's band is the root
  // card's (`viewerImpactOfChain`); read here it made the ACTOR «robbed» by the seat they banished.
  if (e.type === 'delegate-removed') {
    return false;
  }
  if (e.player !== viewer) {
    return false;
  }
  if (negativeChips(e).length === 0) {
    return false;
  }
  return attackerOf(e, viewer) !== undefined;
}

function buildNegativeNotification(correlationId: number, chain: ReadonlyArray<GameEvent>, negs: ReadonlyArray<GameEvent>, viewer: Color, generation: number, createdAt: number): NotificationModel {
  const anyProduction = negs.some((e) => negativeChips(e).some((c) => c.production === true));
  const scope: NegativeScope = anyProduction ? 'production' : 'stock';
  // The resource MOVED to the attacker (a steal / production transfer) when the
  // victim event carries a `target.player` (set by the `stealing` flag).
  const transfer = negs.some((e) => e.target?.player !== undefined && e.target.player !== viewer);
  const attacker = attackerOf(negs[0], viewer);
  const sourceCard = negativeSourceCard(negs[0]);
  const variant: NotificationVariant = scope === 'production' ?
    (transfer ? 'production-transfer' : 'production-reduction') :
    (transfer ? 'steal' : 'destroy');
  const loss = mergeChips(negs.flatMap((e) => negativeChips(e)));
  const gain = transfer ? loss.map((c) => ({...c, text: c.text.replace('−', '+')})) : undefined;
  return {
    id: `neg${correlationId}`,
    kind: 'negative',
    variant,
    priority: NOTIFICATION_PRIORITY['negative'],
    sign: 'negative',
    importance: 'critical',
    viewerImpact: {
      sign: 'negative', gains: [], losses: loss, attacker, sourceCard, transfer,
      scope: scope === 'production' ? 'production' : 'stock',
      causes: lossCausesOf(chain, negs, viewer),
    },
    typeLabelKey: variantTypeLabel(variant, undefined),
    actor: attacker,
    // Exempt by kind (the viewer IS the victim); the list states it anyway.
    affects: [viewer],
    pills: [],
    detailCount: 0,
    correlationId,
    generation,
    ttl: NOTIFICATION_TTL['negative'],
    persistent: false,
    cta: {labelKey: 'To journal', action: 'open-journal'},
    createdAt,
    negative: {attacker, sourceCard, scope, transfer, loss, gain},
  };
}

/**
 * Detect cross-player losses the VIEWER suffered this generation and emit a
 * dedicated HOSTILE notification per attacking action (grouped by correlationId,
 * all of the viewer's losses in that action merged). Built ENTIRELY from the
 * structured victim events — never from text. Returns every encountered id so
 * the caller can seed the seen-set (no spam on load).
 *
 * This is the FALLBACK path — the primary presentation of a loss is the root
 * card itself (the hostile-upgraded model `diffRootNotifications` builds, whose
 * correlationId the layer seeds into the negative seen-set). What remains here:
 * a loss that RECORDED after its root card was already seen/dismissed (a
 * deferred victim pick), and a loss inside the viewer's OWN suppressed action.
 *
 * MarsBot turns are EXCLUDED: the bot pipeline presents its own turn card,
 * which leads with the viewer's typed impact — a second hostile card for the
 * same attack would double one event (the old bot-attack duplicate).
 */
export function diffNegativeNotifications(input: {
  events: ReadonlyArray<GameEvent>;
  seen: ReadonlySet<number>;
  viewerColor: Color;
  generation: number;
  createdAt: number;
}): {models: Array<NotificationModel>; encounteredIds: Array<number>} {
  const byCorr = eventsByCorrelation(input.events);
  const models: Array<NotificationModel> = [];
  const encounteredIds: Array<number> = [];
  for (const [correlationId, chain] of byCorr) {
    const negs = chain.filter((e) => isViewerVictimEvent(e, input.viewerColor));
    if (negs.length === 0) {
      continue;
    }
    const root = chain.find((e) => e.id === correlationId);
    if (root?.category === 'automa-turn') {
      continue; // the bot turn card owns this presentation (never re-encountered either)
    }
    encounteredIds.push(correlationId);
    if (input.seen.has(correlationId)) {
      continue;
    }
    models.push(buildNegativeNotification(correlationId, chain, negs, input.viewerColor, input.generation, input.createdAt));
  }
  return {models, encounteredIds};
}

// ── Public card reveals / shows ──────────────────────────────────────────────

function firstPlayerColor(m: LogMessage): Color | undefined {
  for (const tok of m.data) {
    if (tok.type === LogMessageDataType.PLAYER) {
      return tok.value;
    }
  }
  return undefined;
}

/** The card names a reveal log carries (CARD = one, CARDS = a list). */
function revealedCardNames(m: LogMessage): Array<CardName> {
  const names: Array<CardName> = [];
  for (const tok of m.data) {
    if (tok.type === LogMessageDataType.CARD) {
      names.push(tok.value);
    } else if (tok.type === LogMessageDataType.CARDS) {
      names.push(...tok.value);
    }
  }
  return names;
}

/** The stable de-dup key of one reveal-marked log line (shared by the root
 *  fold and the standalone diff — the two id spaces must agree byte-for-byte). */
export function revealKeyOf(m: LogMessage, generation: number): string {
  return `reveal:${m.correlationId ?? 'x'}:${generation}:${revealedCardNames(m).join('|')}`;
}

/**
 * Detect PUBLIC card reveals / shows (the server-stamped `reveal` marker) and
 * emit an info notification for players OTHER than the actor (the actor already
 * knows their own hand / has the self reveal-result overlay). Card names are
 * read from the public log tokens — no text parsing. De-duped by a string key
 * (a SEPARATE id space from the numeric root ids). Returns every encountered key
 * so the caller can seed the seen-set (no spam on load).
 *
 * FALLBACK path: a reveal riding a live root chain presents ON that chain's
 * card (`diffRootNotifications` folds it in and reports the covered key); this
 * diff covers reveals outside a fresh root card only.
 */
export function diffRevealNotifications(input: {
  messages: ReadonlyArray<LogMessage>;
  seen: ReadonlySet<string>;
  viewerColor: Color;
  generation: number;
  createdAt: number;
}): {models: Array<NotificationModel>; encounteredIds: Array<string>} {
  const models: Array<NotificationModel> = [];
  const encounteredIds: Array<string> = [];
  for (const m of input.messages) {
    const meta = m.reveal;
    if (meta === undefined) {
      continue;
    }
    const cards = revealedCardNames(m);
    if (cards.length === 0) {
      continue;
    }
    const actor = firstPlayerColor(m);
    const key = revealKeyOf(m, input.generation);
    encounteredIds.push(key);
    if (input.seen.has(key)) {
      continue;
    }
    if (actor !== undefined && actor === input.viewerColor) {
      continue; // the actor already knows these cards (their hand / their reveal overlay)
    }
    const variant: NotificationVariant = meta.origin === 'hand' ? 'reveal-hand' : 'reveal-deck';
    const kind: NotificationKind = meta.origin === 'hand' ? 'important' : 'normal';
    models.push({
      id: key,
      kind,
      variant,
      priority: NOTIFICATION_PRIORITY[kind],
      sign: 'neutral',
      importance: meta.origin === 'hand' ? 'notable' : 'ambient',
      typeLabelKey: meta.origin === 'hand' ? 'Cards shown' : (cards.length > 1 ? 'Cards revealed' : 'Card revealed'),
      actor,
      pills: [],
      detailCount: 0,
      correlationId: m.correlationId,
      generation: input.generation,
      ttl: NOTIFICATION_TTL[kind],
      persistent: false,
      cta: {labelKey: 'View', action: 'view-reveal'},
      createdAt: input.createdAt,
      reveal: {origin: meta.origin, result: meta.result, source: meta.source, actor, cards},
    });
  }
  return {models, encounteredIds};
}

/** A "player passed" highlight (driven by the game.passedPlayers diff). */
export function buildPassNotification(actor: Color, generation: number, createdAt: number): NotificationModel {
  return {
    id: `pass:${generation}:${actor}`,
    kind: 'important',
    variant: 'pass',
    priority: NOTIFICATION_PRIORITY['important'],
    sign: 'neutral',
    importance: 'ambient',
    typeLabelKey: 'Player passed',
    actor,
    pills: [],
    detailCount: 0,
    bodyKey: 'has passed for this generation',
    generation,
    ttl: NOTIFICATION_TTL['important'],
    persistent: false,
    createdAt,
  };
}

// (The standalone scale-bonus claim toast is GONE — a claim is logged inside
// the claiming action's own scope, so it rides that action's correlation and
// presents as part of the root/bot-turn card's story. The old builder diffed
// public game state, arrived late, spoke the zone's imperative rule text and
// — for MarsBot — misstated the reward outright: the bot takes +2 M€, never
// heat production. The board's claimed-zone marker stays the persistent record.)
