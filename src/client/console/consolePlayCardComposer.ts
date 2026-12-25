/*
 * CONSOLE PLAY-CARD COMPOSER — the PURE batch builder behind
 * ConsolePlayCardConfirm.vue (the console-native replacement for the bare
 * play confirm).
 *
 * Desktop-parity contract (mirrors HandCardPaymentContent's PlayCardPayload +
 * PlayerHome.submitPlayCardBatch — audited, not guessed): the play modal
 * pre-collects EVERY interactive choice BEFORE the one final submit — the
 * card's PAYMENT, `preview.preSteps` (heat-source spend), the BRANCH pick
 * (an on-play `behavior.or` variant like Artificial Photosynthesis), the
 * branch's direct `optionInput`, and every `branch.steps` entry of
 * `kind:'input'` (card / player / amount / or). Board placements / notes /
 * reveals stay a post-submit native follow-up — exactly like desktop.
 *
 * The final batch is BYTE-IDENTICAL to `submitPlayCardBatch`:
 *   [wrapped {type:'projectCard', card, payment}, ...preResponses,
 *    <branch slot>, ...stepResponses]
 * where the branch slot is
 *   branchIndex >= 0 → {type:'or', index: branchIndex, response: optionResponse ?? {type:'option'}}
 *   branchIndex < 0 && optionResponse !== undefined → the BARE optionResponse
 *   else nothing.
 * The ONLY structural difference from `buildActionBatch` is the FIRST element
 * (the projectCard-play response, which also carries the payment) — everything
 * after is the same shared shape, so the choice/step model is reused verbatim
 * from `consoleActionComposer.ts`.
 *
 * No Vue / DOM / i18n. Unit-tested under the mochapack runner
 * (tests/client/components/console/consolePlayCardComposer.spec.ts).
 */

import {CountedWhy, countedWhyRow} from './countedPlay';
import {CardName} from '@/common/cards/CardName';
import {Payment} from '@/common/inputs/Payment';
import {CARD_FOR_SPENDABLE_RESOURCE, SPENDABLE_CARD_RESOURCES, SpendableCardResource, SpendableResource} from '@/common/inputs/Spendable';
import {PreselectAddress, addressed} from '@/common/inputs/preselectAddress';
import {ActionPreviewStep, ActionEffect, ActionPreviewBranch, AgendaWalkModel, StagedColonyModel, StagedPlacementModel, StagedVoteModel} from '@/common/models/ActionPreviewModel';
import type {SelectCardModel} from '@/common/models/PlayerInputModel';
import type {Units} from '@/common/Units';
import type {ComposerChoice, RepeatComposed} from '@/client/console/consoleActionComposer';
import {repeatActionResponses} from '@/client/console/consoleActionComposer';
import {isHandPick} from '@/client/console/handPickRouting';
import type {GlyphControl} from '@/client/gamepad/glyphSets';
import type {NavDirection} from '@/client/gamepad/gamepadPollModel';
import {countedMetricParts, metricLabelKeyOf} from '@/client/console/parliament/influenceYieldModel';
import type {CardAnnotation} from '@/client/components/cardAnnotations/annotationModel';

// The premium payment PRESENTATION model lives in the SHARED `paymentPlan`
// module so EVERY payment surface (card play, blue action, standalone
// SelectPayment task, colony trade) speaks one payment language — neither
// composer owns it, so they cannot drift. Re-exported here for the play
// composer + its spec, which import it from this module by history.
export {buildPaymentView, editableRows, quickAdjustRow, paymentUnitLabel} from '@/client/console/paymentPlan';
export type {PaymentSourceRow, PaymentStatus, PaymentStatusKind, PaymentView} from '@/client/console/paymentPlan';

export type PlayCardBatchArgs = {
  /**
   * The action-menu OR path to the `Play project card` option (root → the
   * projectCard SelectCard). EMPTY for the mandatory play-from-hand prompt
   * (EccentricSponsor / EcologyExperts), where the projectCard prompt is
   * top-level and the response is bare.
   */
  playPath: ReadonlyArray<number>;
  cardName: CardName;
  /** The full Payment mix (byte-parity: every spendable key present). */
  payment: Payment;
  /** The selected branch's server runtime index (-1 = no branch pick). */
  branchIndex: number;
  /** preSteps responses, in preSteps order (heat-source spend). */
  preResponses: ReadonlyArray<unknown>;
  /** The branch optionInput's RAW response (nested into the branch or-wrap). */
  optionResponse: unknown | undefined;
  /** Input-step responses, compacted, in branch.steps order. */
  stepResponses: ReadonlyArray<unknown>;
  /** The branch slot's pre-select address (`ActionPreviewBranch.for`) — stamped on the `{or, index}` pick / the bare optionInput answer. */
  branchFor?: PreselectAddress;
  /**
   * A REPEAT-ACTION source (ProjectInspection): after the play, the chosen
   * already-used action's card pick + its composed responses. Appended as the
   * batch TAIL so the whole submit reads `[play, {card:chosen}, ...composed]`.
   */
  repeat?: {chosenCard: CardName, composed: RepeatComposed};
};

export function buildPlayCardBatch(args: PlayCardBatchArgs): Array<unknown> {
  const responses: Array<unknown> = [];
  // The play pick itself, wrapped in the action-menu OR path (empty path → bare).
  let play: unknown = {type: 'projectCard' as const, card: args.cardName, payment: args.payment};
  for (let i = args.playPath.length - 1; i >= 0; i--) {
    play = {type: 'or' as const, index: args.playPath[i], response: play};
  }
  responses.push(play);
  // PRE-branch responses replay BEFORE the branch — the live play fires them
  // before the on-play effect's own choice (parity with the action composer).
  for (const r of args.preResponses) {
    responses.push(r);
  }
  // ADDRESSED: the branch pick lands only on the card's own choice — never on
  // an interloper's `or` the same play raised first (Olympus Conference).
  if (args.branchIndex >= 0) {
    const branchResponse = args.optionResponse ?? {type: 'option' as const};
    responses.push(addressed({type: 'or' as const, index: args.branchIndex, response: branchResponse}, args.branchFor));
  } else if (args.optionResponse !== undefined) {
    // The lone available branch auto-resolved WITHOUT an OrOptions wrapper —
    // the live prompt is the direct input itself (bare, top-level).
    responses.push(addressed(args.optionResponse, args.branchFor));
  }
  for (const r of args.stepResponses) {
    responses.push(r);
  }
  // Repeat-action tail (ProjectInspection): the chosen action's card pick +
  // its own composed responses, resolved by the repeat pick surface.
  if (args.repeat !== undefined) {
    responses.push(...repeatActionResponses(args.repeat.chosenCard, args.repeat.composed));
  }
  return responses;
}

// ── The «ИЛИ» row and what stands beside it ────────────────────────────────

/**
 * THE GENERAL BRANCH of an optional choice with nothing executable
 * (`OrBehavior.optional` — TR43 Ichtiology Grant with no holder of either
 * kind): the server sends ONE untitled, available branch at index −1 carrying
 * the play's other keys and the named skips, BESIDE its greyed variants. It is
 * the play itself, never an option — so it never stands in the «ИЛИ» row (a
 * third tile titled «Разыграть карту» between two greyed options reads as a
 * choice that is not one); it is the branch the composer selects and submits.
 */
export function isGeneralBranch(branch: ActionPreviewBranch, branches: ReadonlyArray<ActionPreviewBranch>): boolean {
  return branches.length > 1 && branch.index === -1 && branch.available && branch.title === '';
}

/**
 * THE CHIPS EVERY BRANCH SHARES AT ITS HEAD — the keys beside the choice (TR43's
 * «M€ production per ocean», which every branch states first — the server's
 * `deriveOrBranches`). Stated ONCE above the «ИЛИ» row, so each option tile
 * says only what differs («+2 животных» / «+4 микроба») and the production is
 * not read three times. Empty unless EVERY branch opens with the same chips
 * (a plain `or` — Lunar Exports' two productions — shares nothing).
 */
export function sharedLeadingEffects(branches: ReadonlyArray<ActionPreviewBranch>): ReadonlyArray<ActionEffect> {
  if (branches.length < 2) {
    return [];
  }
  const head = branches[0].effects;
  let k = head.length;
  for (const branch of branches.slice(1)) {
    let i = 0;
    while (i < k && i < branch.effects.length && JSON.stringify(branch.effects[i]) === JSON.stringify(head[i])) {
      i++;
    }
    k = i;
  }
  return head.slice(0, k);
}

/**
 * THE CANDIDATES OF A STEP THAT FOLLOWS ANOTHER — what the earlier picks leave of its list. A card an earlier step already
 * holds is not chosen twice (`dedupeFromSteps`), and one the server says cannot follow the pick made there is no
 * candidate either (`candidatesAfter` — Cyberia Systems: the first box takes the energy the second needs). An earlier step
 * not answered yet rules nothing out. PURE: the picker, a sole candidate's seed and an answered row's liveness read it.
 */
export function stepCandidatesAfterPicks<T extends {name: CardName}>(
  cards: ReadonlyArray<T>,
  step: ActionPreviewStep | undefined,
  chosenAt: (stepIndex: number) => CardName | undefined,
): ReadonlyArray<T> {
  if (step === undefined || step.kind !== 'input') {
    return cards;
  }
  const taken = new Set((step.dedupeFromSteps ?? []).map(chosenAt).filter((name) => name !== undefined));
  const first = step.candidatesAfter === undefined ? undefined : chosenAt(step.candidatesAfter.step);
  const allowed = first === undefined ? undefined : new Set(step.candidatesAfter?.byCard[first] ?? []);
  if (taken.size === 0 && allowed === undefined) {
    return cards;
  }
  return cards.filter((card) => !taken.has(card.name) && (allowed === undefined || allowed.has(card.name)));
}

/**
 * …AND WHAT THE PAYMENT LEAVES OF THEM (#484). The price is paid first, and the resources a card pays with may be the ones this
 * step takes: Dirigibles' floaters buy Stratospheric Birds and give it its floater. A holder the dialled payment leaves
 * with less than the step takes is no candidate; the server would find nothing on it and ask again. `heldBy` — what
 * the seat holds of the unit now. PURE.
 */
export function stepCandidatesAfterPayment<T extends {name: CardName}>(
  cards: ReadonlyArray<T>,
  step: ActionPreviewStep | undefined,
  paid: Readonly<Partial<Record<SpendableResource, number>>>,
  heldBy: (unit: SpendableCardResource) => number,
): ReadonlyArray<T> {
  const takes = step?.kind === 'input' ? -(step.amount ?? 0) : 0;
  if (takes <= 0) {
    return cards;
  }
  const spent = new Set(SPENDABLE_CARD_RESOURCES
    .filter((unit) => (paid[unit] ?? 0) > 0 && heldBy(unit) - (paid[unit] ?? 0) < takes)
    .map((unit): CardName => CARD_FOR_SPENDABLE_RESOURCE[unit]));
  return spent.size === 0 ? cards : cards.filter((card) => !spent.has(card.name));
}

// ── Choice classification (which surface hosts a pre-select choice) ──────────

/**
 * HOW the play composer serves one pre-select choice:
 *  - `inline`       — hosted in the composer itself (a sub-list / stepper);
 *  - `handPick`     — handed to the HAND SECTION's pick mode (every candidate
 *                     is a hand card — single AND multi-select, Public Plans);
 *  - `playedTarget` — the EMBEDDED played-card target step (every candidate is
 *                     already on SOME player's table): the single «point at one
 *                     card» ask, the server's merged up-to-N ask (Astra
 *                     Mechanica `mergeCardSteps`) and the deduped sequential
 *                     picks (Cyberia `dedupeFromSteps`) alike;
 *  - `repeat`       — a "repeat an already-used action" pick (ProjectInspection):
 *                     hosted by the ДЕЙСТВИЯ КАРТ list surface in repeat mode
 *                     (`consoleRepeatPick`), pre-collected as the chosen action +
 *                     its composed responses;
 *  - `followup`     — an honest post-submit follow-up (a candidate-less pick the
 *                     live play auto-resolves, a multi-select whose candidates
 *                     the console doesn't own).
 *
 * (`tableauPick` is GONE. It handed the pick to the «Разыграно» view, which
 * lifted the real table cards — physical, but it took the player out of the
 * workspace that asked the question and gave them a whole tableau to find two
 * legal targets in. Both composers now descend into the embedded step instead,
 * and «Разыграно» is a BROWSING surface only.)
 */
export type PlayChoiceMode = 'inline' | 'handPick' | 'playedTarget' | 'repeat' | 'followup';

/**
 * `playedNames` = every card on ANY player's table.
 *
 * THE BOUNDARY IS A CAPABILITY, NOT AN OWNER. A pick that points at a card
 * already on the table — whoever owns it — is what the EMBEDDED played-target
 * step exists for. Routing by owner instead was the bug this ordering fixed:
 * Robotic Workforce («Промышленные роботы») targets the viewer's OWN buildings,
 * so an own-table-first check sent the flagship case straight back to the old
 * lift-out-of-the-tableau surface and the new step never appeared.
 */
export function playChoiceMode(
  c: ComposerChoice,
  handNames: ReadonlySet<string>,
  playedNames: ReadonlySet<string>,
  /**
   * The card being PLAYED right now, when there is one.
   *
   * It is still sitting in `cardsInHand` while its play preview is open, which
   * is what made a card whose on-play effect legally targets ITSELF (Titan
   * Floating Launch-pad adds its own two floaters; Jovian Lanterns likewise)
   * read as «every candidate is in hand» and get sent to the HAND screen — which
   * then said «нет карт на руке», because the card being played is not offered
   * there. It cannot be a HAND target of its own on-play effect: by the time the
   * effect resolves the card is on the table, which is exactly where the player
   * must be pointed.
   */
  playedCardName?: string,
): PlayChoiceMode {
  if (c.repeatAction === true) {
    return 'repeat';
  }
  if (c.input.type === 'card') {
    const model = c.input as SelectCardModel;
    // Nothing selectable (e.g. Public Plans with an otherwise-empty hand) —
    // the live play auto-resolves; a dead un-answerable row would deadlock.
    if (model.cards.length === 0) {
      return 'followup';
    }
    const candidates = [...model.cards, ...(model.disabledCards ?? [])];
    // THE ONE hand test (`handPickRouting.isHandPick` — the owner's rule
    // 2026-10-13: a card from the hand is chosen IN the hand, at every depth).
    // SELECTABLE is the discriminator, not mere presence: Sponsored Academies
    // also lists the card being played — as a DISABLED row reading «эта карта
    // разыгрывается» — and that prompt really is about the hand. Only a card
    // being played that is genuinely CHOOSABLE is choosable as a table object.
    if (isHandPick(model, handNames, playedCardName)) {
      return 'handPick';
    }
    const selfTarget = playedCardName !== undefined &&
      model.cards.some((cd) => cd.name === playedCardName);
    const isSelf = (name: string) => selfTarget && name === playedCardName;
    // Cards already ON THE TABLE, whoever owns them → the embedded step. Not
    // limited to single selection: the step hosts the server's merged up-to-N
    // ask too. The card being played joins them: it is one press away from
    // being a table card, and it is the target the player is looking at.
    if (candidates.every((cd) => playedNames.has(cd.name) || isSelf(cd.name))) {
      return 'playedTarget';
    }
    // Candidates the console doesn't own a surface for (SRR-hosted cards):
    // a single pick stays an inline sub-list; a multi-select keeps the
    // honest follow-up.
    return model.max <= 1 ? 'inline' : 'followup';
  }
  if (c.kind === 'amount' || c.kind === 'player' || c.kind === 'or' || c.kind === 'spendHeat') {
    return 'inline';
  }
  // A LAYOUT (TR78 — a walk's units over the holders): an INLINE row of lanes, dialed in place (LB/RB per holder,
  // ←→ between the holders, RT pours the rest) — never a follow-up, never a list.
  if (c.kind === 'distribute') {
    return 'inline';
  }
  // THE VENUS BONUS, PRE-SELECTED (P89 · EL): the spread is the same inline layout row — never a follow-up (a follow-up
  // posts nothing, and the server would ask the bonus live after the press).
  if (c.kind === 'venusBonus') {
    return 'inline';
  }
  // The espionage ask (Corporate Espionage): an INLINE pre-select whose
  // picker is the Hydronetwork workspace's target-selection bridge — never a
  // follow-up (the target is mandatory before the CTA, and the projection is
  // exactly what the setup screen exists to show).
  if (c.input.type === 'deltaEspionage') {
    return 'inline';
  }
  return 'followup';
}

// ── THE DOOR — a step the composer does not answer but LEADS to ─────────────

/**
 * A branch step that is a DOOR rather than a choice: the composer collects
 * nothing for it — its commit becomes a NAVIGATION into the surface where the
 * decision is made, and the play itself is committed THERE (a STAGED play:
 * nothing is sent before that confirm).
 *  · `board`      — the first Mars placement carrying `staged` board data: the
 *                   cell is picked on the board (docs/TILE_PLAY_STAGED_COMMIT.md);
 *  · `parliament` — a `delegateGrant` step (Turmoil Redux TR03): the resolution
 *                   is picked in the Parliament's vote mode, hosted inside the
 *                   workspace the card is played from — or a `supportDiscard`
 *                   step (TR12): a party's POPULAR SUPPORT AREA is picked in the
 *                   Parliament's support-area mode — or a `delegateRemoval`
 *                   step (TR72): ONE FIGURE is picked in the Parliament's
 *                   delegate mode. ONE door kind: the Parliament is the place
 *                   either way, the MODE is a feature of it;
 *  · `colonies`   — a `colonyPick` step (Turmoil Redux TR07): the colony TILE is
 *                   picked in the colony grid, hosted inside the workspace the
 *                   card is played from, and confirmed on the tile's stage.
 * ONE classification, read by the CTA's words, the command bar's verb, the
 * «what happens next» row and the confirm payload alike.
 */
export type PlayDoor =
  | {kind: 'board', staged: StagedPlacementModel}
  | {kind: 'parliament', staged: StagedVoteModel, mode: 'vote' | 'support' | 'delegate'}
  | {kind: 'colonies', staged: StagedColonyModel};

/** The branch's door, if it has one — the FIRST such step (a multi-tile card commits on its first cell). */
export function playDoorOf(branch: ActionPreviewBranch | undefined): PlayDoor | undefined {
  for (const step of branch?.steps ?? []) {
    if (step.kind === 'delegateGrant') {
      return {kind: 'parliament', staged: step.staged, mode: 'vote'};
    }
    if (step.kind === 'supportDiscard') {
      return {kind: 'parliament', staged: step.staged, mode: 'support'};
    }
    if (step.kind === 'delegateRemoval') {
      return {kind: 'parliament', staged: step.staged, mode: 'delegate'};
    }
    if (step.kind === 'colonyPick') {
      return {kind: 'colonies', staged: step.staged};
    }
    if (step.kind === 'boardPlacement' && step.staged !== undefined) {
      return {kind: 'board', staged: step.staged};
    }
  }
  return undefined;
}

/**
 * THE EFFECTS THE LANDING SCENE DELIVERS ITSELF — the play's immediate gains,
 * minus what a WALK of the Agenda track pays on its own (Turmoil Redux TR04).
 * A branch that carries an `agendaWalk` step promised its TR / draw chips FROM
 * the walk (`agendaWalkEffects`): each is delivered by the step it belongs
 * to, off the track's own node, when the marker has landed there. Carried by
 * the hero scene as well, the rating ticked from the landed card two seconds
 * before the marker reached the step that pays it — one gain, shown twice.
 * The track and influence chips have no rail cell to fly to at all.
 */
export function heroRewardEffectsOf(branch: ActionPreviewBranch | undefined): ReadonlyArray<ActionEffect> {
  const effects = branch?.effects ?? [];
  if (branch === undefined) {
    return effects;
  }
  // THE ICONS A HOSTED STEP DELIVERS, by the step's kind: the walk's (TR04) and the rally's (TR31 — the
  // neutral delegates are cubes the Parliament flies, the M€ is the coin born from the recount's counter).
  const stepIcons = new Set<string>();
  for (const step of branch.steps) {
    if (step.kind === 'agendaWalk') {
      ['tr', 'cards', 'agenda', 'influence'].forEach((icon) => stepIcons.add(icon));
    } else if (step.kind === 'neutralRally') {
      // The coin is the RECOUNT's (TR31); a rally that pays none (a Prelude campaign) leaves the card's own M€ alone.
      (step.rally.recount ? ['megacredits', 'neutral-delegate'] : ['neutral-delegate']).forEach((icon) => stepIcons.add(icon));
    }
  }
  if (stepIcons.size === 0) {
    return effects;
  }
  return effects.filter((e) => !(e.direction === 'gain' && stepIcons.has(e.icon)));
}

/** «Разыграть карту» — or the door's own navigational verb: the press leads somewhere, it does not finish the play. */
export function playCommitVerb(door: PlayDoor | undefined, passes: boolean = false): string {
  // A play that counts as a pass (`ActionPreview.passes`, class CT) says so in its verb: the press gives the turn away.
  // A door outranks it — the press then opens the next step, it does not play yet.
  if (passes && door === undefined) {
    return 'Play and pass';
  }
  switch (door?.kind) {
  case 'board': return 'Play on the board';
  case 'parliament': return door.mode === 'support' ? 'Choose the party' : door.mode === 'delegate' ? 'Choose the delegate' : 'Choose the resolution';
  // The colony door's MODE is said by the staged prompt's own marker: a roster pick chooses a TILE (TR10).
  case 'colonies': return door.staged.prompt.rosterChange !== undefined ? 'Choose the tile' : 'Choose the colony';
  default: return 'Play card';
  }
}

/**
 * One «what happens next» row, as a key the host translates (with its params).
 * `parts` — a READING after the key, joined «a · b · c» (TR42: «Шаги Карьеры по
 * РТ: РТ 33 · порог 20 · 2 полных набора · до следующего 2»); the parts are
 * the Parliament's own vocabulary of a threshold count (`countedMetricParts`),
 * never a second dictionary.
 */
export type NextRowKey = {key: string, params?: ReadonlyArray<string>, parts?: ReadonlyArray<NextRowKey>};

/**
 * THE WALK'S OWN «next» ROWS (TR04 — the SHOW step of a card that advances the
 * Agenda marker): the name of the coming stage and what the marker will do
 * there, from the server's own reading of the walk, with the cut at the
 * track's end NAMED («1 из 2 · конец трека»). ONE step reads in its own words
 * (TR12: the plural key's RU line is written for 2+). At the END of the track
 * (`walked` 0 — TR37, playable from 12) only the cut speaks: a stage line
 * promising «the marker walks 0 steps» would announce a stage nobody enters
 * (К-R2) — the composer's chip already shows «0», and the flow lands as an
 * ordinary play.
 *
 * A COUNTED walk (TR42 — `walk.basis`) says WHY in the RESULT, never here
 * (PL-156, the owner's M1 2026-10-11: the why is a reading of the result, and
 * «ДАЛЕЕ: Маркер Карьеры не двинется» read a result as a next step) — these
 * rows are the stage and the cut only; a zero has neither (no stage is
 * promised — PL-118).
 */
export function agendaWalkNextRows(walk: AgendaWalkModel): Array<NextRowKey> {
  const rows: Array<NextRowKey> = [];
  if (walk.walked === 1) {
    rows.push({key: 'Agenda — the marker walks 1 step in the Parliament'});
  } else if (walk.walked > 1) {
    rows.push({key: 'Agenda — the marker walks ${0} step(s) in the Parliament', params: [String(walk.walked)]});
  }
  if (walk.walked < walk.printed) {
    rows.push({key: '${0} of ${1} · end of the track', params: [String(walk.walked), String(walk.printed)]});
  }
  return rows;
}

/**
 * THEN — A LIVE DELEGATE GRANT'S «next» ROW (T03 Cultural Metropolis — `delegateGrantFollowUp`): the play's other
 * door (the city's staged cell) is the reversible one, the vote comes AFTER the commit as the flow's next step. The
 * count is the step's own (what the reserve covers — the server's number), never parsed from a note; the resolution
 * is not guessed — it is chosen in the Parliament, where each card reads its own forecast.
 */
/**
 * THE GRANT'S DOOR OPENS WITH ITS FACES PAINTED (PL-1168 · P72, ledger CZ): a play whose preview carries a LIVE grant
 * (`delegateGrantFollowUp` — T03, P83, P72, P77…) opens the Parliament as its next step, and on a fresh profile the
 * voting area's art was still loading in the door's first frames (black faces). The staged doors warm it at their own
 * press; the live grant has no door of its own before the POST, so the play's composer warms it while it stands — ONE
 * point for every card, read off the preview, never a card list.
 */
export function playWarmsParliamentArt(branches: ReadonlyArray<{steps: ReadonlyArray<{kind: string}>}>): boolean {
  return branches.some((branch) => branch.steps.some((step) => step.kind === 'delegateGrantFollowUp'));
}

export function delegateGrantFollowUpRow(step: {count: number, separate?: true}, after: 'play' | 'confirm' = 'play'): NextRowKey {
  // A SERIES (P70 Colonial Envoys — `separate`): N decisions of one delegate each, each free to pick its own resolution.
  if (step.separate === true && step.count > 1 && after === 'play') {
    return {key: '${0} delegates one by one, after the play — you may add them to different resolutions', params: [String(step.count)]};
  }
  // A corporation's FIRST ACTION (TR83 The Deimos Group) has no play: the vote follows the confirm of «ПЕРВОЕ ДЕЙСТВИЕ».
  if (after === 'confirm') {
    return step.count === 1 ?
      {key: '1 delegate to a resolution, after confirming — chosen in the Parliament'} :
      {key: '${0} delegates to one resolution, after confirming — chosen in the Parliament', params: [String(step.count)]};
  }
  return step.count === 1 ?
    {key: '1 delegate to a resolution, after the play — chosen in the Parliament'} :
    {key: '${0} delegates to one resolution, after the play — chosen in the Parliament', params: [String(step.count)]};
}

/**
 * THE WHY OF A COUNTED WALK, as one row (TR42 — `walk.basis`): «Шаги Карьеры по
 * РТ: РТ 33 · порог 20 · 2 полных набора · до следующего 2», or the named zero
 * «Маркер Карьеры не двинется: РТ 23 · порог 20 · ни одного полного набора по
 * 5 · до первого 2» — the Parliament's own vocabulary (`countedMetricParts`).
 * The inspector's «ДЛЯ ВАС» leads with it; the composer reads the same basis
 * as a block of its own (`agendaWalkWhy`). `undefined` for a printed walk.
 */
export function agendaWalkWhyRow(walk: AgendaWalkModel): NextRowKey | undefined {
  const basis = walk.basis;
  if (basis === undefined) {
    return undefined;
  }
  if (basis.sets <= 0) {
    return {key: 'The Agenda marker stays:', parts: [
      {key: metricLabelKeyOf(basis.metric), params: [String(basis.value)]},
      {key: 'threshold ${0}', params: [String(basis.over)]},
      {key: 'no complete set of ${0}', params: [String(basis.step)]},
      {key: '${0} to the first set', params: [String(basis.toNext)]},
    ]};
  }
  return {key: 'Agenda steps by TR:', parts: countedMetricParts(basis)};
}

/**
 * THE COMPOSER'S «ПОЧЕМУ» (PL-156, M1): the counted walk's reading in the
 * RESULT cluster, at the chips' scale, under them — «ПОЧЕМУ 2 ШАГА · [РТ] 33
 * сверх 20 → 2 полных набора по 5 → [★] 2 · до следующего ещё 2 РТ»; a zero
 * leads with a muted «[★] маркер стоит» and reads «ПОЧЕМУ 0 ШАГОВ · [РТ] 23
 * сверх 20 → ни одного полного набора по 5 · до первого ещё 2 РТ». Every
 * number is the server's breakdown, read — nothing is divided here.
 */
export type AgendaWalkWhy = {zero: boolean, value: number, over: number, step: number, sets: number, toNext: number};

export function agendaWalkWhy(walk: AgendaWalkModel | undefined): AgendaWalkWhy | undefined {
  const basis = walk?.basis;
  if (basis === undefined) {
    return undefined;
  }
  return {zero: basis.sets <= 0, value: basis.value, over: basis.over, step: basis.step, sets: basis.sets, toNext: basis.toNext};
}

/**
 * THE PLAY WILL HOST A PARLIAMENT STEP (PL-127's warm mount reads it): the branch's SHOW step is a walk that MOVES
 * the marker (TR04 / TR12 / TR37 / TR42) or a rally (TR31). A walk of ZERO steps hosts nothing — TR42 under 25 TR,
 * TR37 at the track's end: the press promises no walk for it (`walked > 0`), so warming the Parliament for it mounted
 * a whole surface that never rises (PL-157).
 */
export function branchHostsParliamentStep(branch: ActionPreviewBranch | undefined): boolean {
  return branch !== undefined && (branch.steps.some((s) => (s.kind === 'agendaWalk' && s.walk.walked > 0) || s.kind === 'neutralRally') ||
    branchHostsLiveGrant(branch));
}

/**
 * …AND A LIVE DELEGATE GRANT THE HAND HOSTS (P72 · ledger CZ): a play whose only follow-up is the vote (P83, P72, P77 —
 * `delegateGrantFollowUp` with no board door before it) opens the Parliament inside the hand the moment its card has
 * docked, so the surface is WARMED while the composer stands (laid out, fitted, its art decoded) — mounted in the
 * seam, it froze the stage empty for ~0.4 s at 4K (PL-1167). A grant behind a staged CELL (T03) is met only after the
 * board's commit: nothing to warm in the composer's pause.
 */
export function branchHostsLiveGrant(branch: ActionPreviewBranch | undefined): boolean {
  return branch !== undefined && branch.steps.some((s) => s.kind === 'delegateGrantFollowUp') &&
    !branch.steps.some((s) => s.kind === 'boardPlacement');
}

/** The translator a host hands the pure row helpers (`translateText` / `translateTextWithParams`). */
export type RowTranslator = {text: (key: string) => string, params: (key: string, params: Array<string>) => string};

/** One «next» row, translated: the key, then its reading «a · b · c» when it has one. */
export function nextRowText(row: NextRowKey, t: RowTranslator): string {
  const head = row.params === undefined ? t.text(row.key) : t.params(row.key, [...row.params]);
  return row.parts === undefined || row.parts.length === 0 ? head : `${head} ${row.parts.map((part) => nextRowText(part, t)).join(' · ')}`;
}

/**
 * THE INSPECTOR'S «ДЛЯ ВАС» of a card that walks the Agenda (TR42 decision 5
 * (в)): the SAME rows the composer reads before the press — why, how far, a
 * cut, or the named zero — from the walk the server read for the viewer's own
 * hand card (`CardModel.agendaWalk`). The composer is where the play is
 * DECIDED, the inspector where it is READ; one function, so the two cannot
 * say two things. Last in the rules panel (it has no graphic anchor), the
 * resolution inspector's own «For you» block.
 */
export function agendaWalkForYouAnnotation(walk: AgendaWalkModel, t: RowTranslator): CardAnnotation {
  const why = agendaWalkWhyRow(walk);
  const rows = [...(why === undefined ? [] : [why]), ...agendaWalkNextRows(walk)].map((row, i) => ({
    id: `group:you:${i}`, text: '${0}', params: [nextRowText(row, t)], special: false, anyPlayer: false,
  }));
  return {id: 'group:you', kind: 'note', labelKey: 'For you', rows, special: false, anyPlayer: false, order: 99};
}

/**
 * THE INSPECTOR'S «ДЛЯ ВАС» of a COUNTED play (TR45 — «1 microbe per tile on
 * Mars»): the SAME reading the composer's «ПОЧЕМУ» block draws, as one line —
 * «Тайлы на Марсе 14 = 4 города + 5 озеленений + 4 океана + 1 спецтайл → +14
 * на эту карту · не считаются: 1 вне Марса» — off the server's own chips for the
 * viewer's hand card (`CardModel.countedPlay`). One function, so the composer
 * and the inspector cannot say two things.
 */
export function countedPlayForYouAnnotation(why: CountedWhy, t: RowTranslator): CardAnnotation {
  return {
    id: 'group:you', kind: 'note', labelKey: 'For you', special: false, anyPlayer: false, order: 99,
    rows: [{id: 'group:you:0', text: '${0}', params: [countedWhyRow(why, t)], special: false, anyPlayer: false}],
  };
}

/**
 * The «what happens next» row of a door whose decision is NOT a tile (the
 * board's own row is the placement presenter's): the name of the step, never
 * a guess about its result.
 */
export function playDoorNextStepKey(door: PlayDoor | undefined): string | undefined {
  switch (door?.kind) {
  case 'parliament': return door.mode === 'support' ? 'Popular support area — chosen in the Parliament' :
    door.mode === 'delegate' ? 'Delegate — chosen in the Parliament' : 'Resolution — chosen in the Parliament';
  // The colony door's step is named by the staged prompt's own MARKER: a roster pick replaces a tile (TR10), a
  // pick carrying `tileSite` lays a city on a tile (TR22), one carrying `buildSites` builds a colony (TR25), any
  // other moves a track (TR07).
  case 'colonies':
    if (door.staged.prompt.rosterChange !== undefined) {
      return 'Colony tile — replaced in the Colonies';
    }
    if (door.staged.prompt.tileSite !== undefined) {
      return 'City on a colony tile — chosen in the Colonies';
    }
    if (door.staged.prompt.buildSites !== undefined) {
      return 'Colony — the tile is chosen in the Colonies';
    }
    return 'Colony track — chosen in the Colonies';
  default: return undefined;
  }
}

// ── Copied-production fold (Cyberia Systems / Robotic Workforce) ─────────────

/** The six standard production resources, in chip order. */
const STANDARD_PROD_RESOURCES = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'] as const;

/**
 * Fold the production COPIED by the answered "copy production box" steps into
 * the branch's base effect chips — desktop `resultEffects` parity: ONE chip per
 * resource (`current → resulting`, base production effects + copied deltas
 * summed), non-production base chips passing through unchanged. So the RESULT
 * shows EXACTLY what the chosen cards copy and updates LIVE on a re-pick.
 * Returns `undefined` when NO copy step is answered yet — the caller keeps the
 * base effects (no behaviour change for every non-copy card).
 */
export function foldCopiedProductionEffects(
  branch: ActionPreviewBranch,
  capturedCardName: (stepIndex: number) => string | undefined,
  playerProduction: (res: string) => number,
): ReadonlyArray<ActionEffect> | undefined {
  const copied: Record<string, number> = {};
  let hasCopy = false;
  branch.steps.forEach((step, i) => {
    if (step.kind !== 'input' || step.copyProductionBox === undefined) {
      return;
    }
    const name = capturedCardName(i);
    const box: Partial<Units> | undefined = name !== undefined ? step.copyProductionBox[name as CardName] : undefined;
    if (box === undefined) {
      return;
    }
    hasCopy = true;
    for (const res of STANDARD_PROD_RESOURCES) {
      const v = box[res] ?? 0;
      if (v !== 0) {
        copied[res] = (copied[res] ?? 0) + v;
      }
    }
  });
  if (!hasCopy) {
    return undefined;
  }
  const totals: Record<string, number> = {...copied};
  const currentByRes: Record<string, number> = {};
  const passthrough: Array<ActionEffect> = [];
  for (const e of branch.effects) {
    if (e.note === 'production' && (STANDARD_PROD_RESOURCES as ReadonlyArray<string>).includes(e.icon)) {
      totals[e.icon] = (totals[e.icon] ?? 0) + (e.direction === 'gain' ? e.amount : -e.amount);
      if (e.current !== undefined) {
        currentByRes[e.icon] = e.current;
      }
    } else {
      passthrough.push(e);
    }
  }
  const prodChips: Array<ActionEffect> = [];
  for (const res of STANDARD_PROD_RESOURCES) {
    const delta = totals[res] ?? 0;
    // A resource the fold CANCELS to zero (the card's own −1 energy against the
    // copied +1) must stay on screen: its base chip was consumed into `totals`
    // and is not in `passthrough`, so dropping the folded row deletes the whole
    // energy story from the result — the player sees no trace that the pick
    // touched it. A resource this card never mentions is a different thing:
    // it was never in `totals`, and it stays absent.
    if (delta === 0 && totals[res] === undefined) {
      continue;
    }
    const current = currentByRes[res] ?? playerProduction(res);
    prodChips.push({
      direction: delta >= 0 ? 'gain' : 'cost',
      icon: res,
      amount: Math.abs(delta),
      current,
      resulting: current + delta,
      note: 'production',
    });
  }
  return [...prodChips, ...passthrough];
}

// ── Smart PRIMARY ACTION state machine (the A button, focus-independent) ─────

/**
 * The A button is the ONE smart primary action of the whole play-card screen —
 * its behaviour is derived from this explicit state, NOT from which DOM row
 * happens to be focused:
 *  - `ready`               → A PLAYS the card (all pre-select resolved, payment valid);
 *  - `need-preselect`      → A leads the player to the first UNRESOLVED choice
 *                            (`rowIndex` is the nav-row to focus + open);
 *  - `blocked-payment`     → A opens the payment lanes so the mix can be fixed;
 *  - `blocked-requirement` → A does nothing (the card can't be played) + a reason.
 * The CTA label, the footer A-verb and the disabled state all flow from here.
 */
export type PrimaryActionState =
  | {kind: 'ready'}
  /** The card's ИЛИ choice has not been MADE yet (see `variantPending`). */
  | {kind: 'need-variant', rowIndex: number}
  | {kind: 'need-preselect', rowIndex: number}
  | {kind: 'blocked-payment'}
  | {kind: 'blocked-requirement', reason: string};

export function computePrimaryAction(ctx: {
  /** A branch is selected AND available (or the implicit single-branch). */
  branchSelectable: boolean,
  paymentReady: boolean,
  /** The nav-row index of the first uncaptured pre-select step (undefined = all done). */
  firstUnresolvedStepRowIndex: number | undefined,
  /** i18n key for the `blocked-requirement` reason (default: a generic one). */
  requirementReason?: string,
  /**
   * The card offers a REAL ИЛИ choice (two or more branches the rules allow)
   * and the player has not made it — `rowIndex` is the first choosable variant.
   * A choice nobody made is not a blocked card and not a missing step: it is the
   * screen's own first question, and it outranks everything downstream because
   * NOTHING downstream is even defined until it is answered (which steps exist,
   * what the result is, what the card does).
   */
  variantPending?: {rowIndex: number},
}): PrimaryActionState {
  if (ctx.variantPending !== undefined) {
    return {kind: 'need-variant', rowIndex: ctx.variantPending.rowIndex};
  }
  if (!ctx.branchSelectable) {
    return {kind: 'blocked-requirement', reason: ctx.requirementReason ?? 'Unavailable right now'};
  }
  if (!ctx.paymentReady) {
    return {kind: 'blocked-payment'};
  }
  if (ctx.firstUnresolvedStepRowIndex !== undefined) {
    return {kind: 'need-preselect', rowIndex: ctx.firstUnresolvedStepRowIndex};
  }
  return {kind: 'ready'};
}

/**
 * WHICH variant the composer may pre-select when the preview lands — re-exported
 * from the shared composer base, where BOTH screens read it (the play card's
 * «ИЛИ» and the blue action's branch radiogroup are the same question).
 */
export {initialVariantSelection, keepPlayAnswers} from '@/client/console/consoleActionComposer';

// ── The «ИЛИ» radiogroup moves by its GEOMETRY ──────────────────────────────

/**
 * The live axis of the option cards: `row` — they stand side by side (the
 * same `offsetTop`), `column` — the container query has stacked them (the
 * Deck). MEASURED by the component, never derived from a duplicated
 * breakpoint; passed in here so the rule stays pure.
 */
export type VariantAxis = 'row' | 'column' | 'grid';

/**
 * THE D-PAD OVER THE «ИЛИ» GROUP. Players compared options that stand BESIDE
 * each other and had to switch them with ↑↓ — the group now moves the way it
 * looks:
 *  · `row`   — ←→ switch options (wrapping); ↑ leaves to the previous stop of
 *              the ring (none above the first option ⇒ stay); ↓ leaves to the
 *              next stop after the LAST option (a pick row, else the commit
 *              rail — bounded by `navMaxIndex`, so an unmade choice keeps the
 *              cursor in the group); ↑ from the row just below RE-ENTERS on
 *              `returnIdx`, the option the cursor left (↓ from just above
 *              likewise); everything else is not the group's business;
 *  · `column`— the group declines every press: the ordinary ±1 walk already
 *              moves ↑↓ through the stacked options, and ←→ stay inert;
 *  · `grid`  — a PALETTE folded into rows (TR54's six as 3 + 3 on a narrow
 *              column): ←→ walk the tile's own row (wrapping inside it), ↑↓
 *              step to the row above / below at the same column (clamped),
 *              and leave the group from its first / last row as `row` does.
 *              `rows` gives each option's row (measured, `offsetTop`).
 * Returns the new cursor index, or `undefined` when the caller's ordinary
 * walk applies. Selection is never touched — a choice is a PRESS.
 */
export function variantGroupNav(args: {
  dir: NavDirection,
  axis: VariantAxis,
  focusIdx: number,
  /** The nav-row indices of the option cards, in order. */
  variantIdx: ReadonlyArray<number>,
  /** The option the cursor last stood on (the group's memory). */
  returnIdx: number,
  /** The last cursor stop the commit gate allows right now. */
  navMaxIndex: number,
  /** `grid` only — each option's row (0-based, in `variantIdx` order). */
  rows?: ReadonlyArray<number>,
}): number | undefined {
  const {dir, axis, focusIdx, variantIdx, returnIdx, navMaxIndex} = args;
  if ((axis !== 'row' && axis !== 'grid') || variantIdx.length === 0) {
    return undefined;
  }
  const first = variantIdx[0];
  const last = variantIdx[variantIdx.length - 1];
  const at = variantIdx.indexOf(focusIdx);
  const rows = args.rows;
  if (axis === 'grid' && rows !== undefined && rows.length === variantIdx.length && at >= 0) {
    const row = rows[at];
    const lastRow = Math.max(...rows);
    const members = (r: number) => variantIdx.filter((_i, k) => rows[k] === r);
    const mine = members(row);
    const col = mine.indexOf(focusIdx);
    switch (dir) {
    case 'left':
      return mine[(col - 1 + mine.length) % mine.length];
    case 'right':
      return mine[(col + 1) % mine.length];
    case 'up': {
      if (row > 0) {
        const above = members(row - 1);
        return above[Math.min(col, above.length - 1)];
      }
      return first - 1 >= 0 ? first - 1 : focusIdx;
    }
    case 'down': {
      if (row < lastRow) {
        const below = members(row + 1);
        return below[Math.min(col, below.length - 1)];
      }
      return last + 1 <= navMaxIndex ? last + 1 : focusIdx;
    }
    default:
      return undefined;
    }
  }
  if (at >= 0) {
    switch (dir) {
    case 'left':
      return variantIdx[(at - 1 + variantIdx.length) % variantIdx.length];
    case 'right':
      return variantIdx[(at + 1) % variantIdx.length];
    case 'up':
      return first - 1 >= 0 ? first - 1 : focusIdx;
    case 'down':
      return last + 1 <= navMaxIndex ? last + 1 : focusIdx;
    default:
      return undefined;
    }
  }
  const remembered = variantIdx.includes(returnIdx) ? returnIdx : undefined;
  if (dir === 'up' && focusIdx === last + 1) {
    return remembered ?? last;
  }
  if (dir === 'down' && focusIdx === first - 1) {
    return remembered ?? first;
  }
  return undefined;
}

/** Which kind of row the cursor is on, as far as A is concerned. */
export type PlayFocusTarget = 'cta' | 'picker' | 'variant' | 'other' | 'none';

/**
 * THE A-BUTTON VERB for the FOCUSED row — one decision, in one place.
 *
 * A always acts on the focused row, so its verb has to be honest about what
 * will happen: «Разыграть» ONLY on the commit rail, «Выбрать»/«Изменить» on a
 * pick, «Далее» on a variant or a stepper. This lived inside the composer
 * component, where nothing could test it and where the ROW's own affordance was
 * free to disagree with the command bar — and did: an answered target row drew
 * a dimmed «Ⓐ Изменить выбор» while the cursor sat on the commit rail, so the
 * screen showed two Ⓐ verbs and only one of them was true. Dimming does not
 * make a promise smaller. Both readers now come from here.
 */
export function playPrimaryVerb(ctx: {
  focused: PlayFocusTarget,
  /** For a `picker` row: does it already hold an answer? */
  pickAnswered?: boolean,
  /**
   * For a `picker` row: a table question LEFT FOR AFTER THE DRAW (2026-10-15) — unanswered and valid as it is, so A
   * here is «Выбрать сейчас» (answer it before the draw), never a bare «Выбрать» that reads as owed.
   */
  pickDeferred?: boolean,
  primary: PrimaryActionState,
  /**
   * The READY commit is a DOOR whose verb the bar must repeat word for word
   * (one verb — one place): «Выбрать резолюцию» on the rail and «Разыграть» in
   * the bar were two promises about one press. Absent → the plain play verb.
   */
  doorVerb?: string,
  /**
   * The payment EDITOR exists (more than one source to shape). Without it a shortfall is mended by the bumpers on the
   * payment block itself and A does nothing: «Настроить оплату» lit over it took presses and answered none of them
   * (the bottle's game 251040, `unanswered-intent/configure-payment:or`).
   */
  paymentEditor?: boolean,
  /** «Next» on a stepper's row moves the cursor (the one rule's landing is another row). */
  nextLeads?: boolean,
}): {label: string, enabled: boolean} {
  if (ctx.focused === 'cta') {
    switch (ctx.primary.kind) {
    case 'ready': return {label: ctx.doorVerb ?? 'Play now', enabled: true};
    case 'blocked-payment':
      return ctx.paymentEditor === true ? {label: 'Configure payment', enabled: true} : {label: ctx.doorVerb ?? 'Play now', enabled: false};
    case 'need-preselect': return {label: 'Choose an option', enabled: true};
    // The ИЛИ choice is unmade: the rail states the instruction and refuses.
    // (The cursor cannot normally reach it here — the commit gate withholds it —
    // but a stale frame must not advertise a play either.)
    case 'need-variant': return {label: 'Choose the result first', enabled: false};
    // Unplayable: nothing A can do here — the CTA itself carries the reason.
    case 'blocked-requirement': return {label: 'Play now', enabled: false};
    }
  }
  if (ctx.focused === 'picker') {
    if (ctx.pickAnswered !== true && ctx.pickDeferred === true) {
      return {label: 'Choose now', enabled: true};
    }
    return {label: ctx.pickAnswered === true ? 'Change' : 'Select', enabled: true};
  }
  if (ctx.focused === 'variant') {
    // A on a variant SELECTS it — nothing else. «Далее» here was the ambiguity
    // this whole grammar removes: the same press then read as «advance», and a
    // second one (a repeat, a held button) reached the commit rail.
    return {label: 'Select', enabled: true};
  }
  // An amount / spend-heat row: A proceeds toward the play CTA — where the cursor has a row to go on to. With no row under it,
  // or nowhere to go, the press is taken for nothing, and the bar says so first (`unanswered-intent/next`, #430).
  return {label: 'Next', enabled: ctx.focused === 'other' && ctx.nextLeads !== false};
}

// ── A state-version refresh of an OPEN composer's preview ───────────────────

/**
 * May a freshly fetched preview replace the one an OPEN composer stands on
 * WITHOUT resetting the player's captures? Only when the two have the SAME
 * SHAPE — the same branches (count, index, availability), the same steps
 * (count and kind per branch), the same pre-steps: every capture is keyed by
 * a branch position / a step index, so a re-shaped preview would land the
 * old answers on the wrong questions. A same-shape refresh is how the effect
 * forecast (and every `current → resulting` number) stays true while an
 * opponent's move changes the table under an open composer; a re-shaped one
 * keeps the standing preview (the honest choice — the player's answers stand).
 */
export function samePreviewShape(
  a: {branches: ReadonlyArray<ActionPreviewBranch>, preSteps?: ReadonlyArray<{kind: string}>} | undefined,
  b: {branches: ReadonlyArray<ActionPreviewBranch>, preSteps?: ReadonlyArray<{kind: string}>} | undefined,
): boolean {
  if (a === undefined || b === undefined) {
    return false;
  }
  const pa = a.preSteps ?? [];
  const pb = b.preSteps ?? [];
  if (pa.length !== pb.length || pa.some((s, i) => s.kind !== pb[i].kind)) {
    return false;
  }
  if (a.branches.length !== b.branches.length) {
    return false;
  }
  return a.branches.every((x, i) => {
    const y = b.branches[i];
    return x.index === y.index && x.available === y.available &&
      x.steps.length === y.steps.length && x.steps.every((s, j) => s.kind === y.steps[j].kind);
  });
}

// ── Contextual footer command bar (the ONE bottom action bar) ───────────────

export type FootHint = {control: GlyphControl, control2?: GlyphControl, label: string, enabled?: boolean, spread?: boolean, badge?: number, highlight?: boolean, priority?: number};

/** The focused review row's KIND — drives which local verb the footer offers. */
export type PlayFocusKind = 'variant' | 'amount' | 'spendHeat' | 'distribute' | 'pick' | 'none';

export type PlayFootContext = {
  /** The active sub-state (a list pick / the payment lanes), or none = review. */
  sub: 'none' | 'list' | 'payment' | 'playedTarget';
  /** When `sub === 'list'`: the list is a CARD list (X = inspect the card). */
  subIsCardList: boolean;
  /** When `sub === 'playedTarget'`: the step is in TABBED owner mode, so LB/RB
   *  own the owner axis (in split view the d-pad crosses between groups). */
  targetOwnerTabs?: boolean;
  /** When `sub === 'playedTarget'` and the ask is the server's merged up-to-N:
   *  the live accumulation, so the bar can offer RT with an honest badge. */
  targetMulti?: {count: number, valid: boolean, verb: string};
  /** When `sub === 'playedTarget'`: the cursor stands on a SHOWN near miss (`PlayedTargetCandidate.blocked`) — A is
   *  refused there, so its verb dims (the rail reads why). */
  targetBlocked?: boolean;
  /** When `sub === 'playedTarget'`: the cursor stands on the BOT's stand-in tile — no card, X is not offered. */
  targetNoInspect?: boolean;
  /** There are navigable pre-select rows (show the Navigate hint). */
  hasRows: boolean;
  /** The focused review row's kind (only meaningful when `sub === 'none'`). */
  focusedKind: PlayFocusKind;
  /**
   * The payment offers TWO OR MORE alternative sources — LT opens the lane
   * editor. A single alternative is dialed inline (`quickAdjust` below), so the
   * editor would be the same block with an immobile cursor and the entry is not
   * offered at all (`PaymentView.editorEligible`).
   */
  paymentEditor: boolean;
  paymentReady: boolean;
  /**
   * The A-button verb + enabled for the FOCUSED row (the component decides it):
   * «Разыграть» on the play CTA, «Изменить»/«Выбрать» on a pick, «Далее» on a
   * variant/stepper. A always acts on the FOCUSED row — it only plays when the
   * player is on the explicit CTA — so A can never be mistaken for "change" and
   * silently play instead.
   */
  primaryLabel: string;
  primaryEnabled: boolean;
  /**
   * When set, the INLINE quick-adjust owns LB/RB **and RT МАКС.** in review (the
   * simple one-alt-resource payment) — split LB/RB hints with per-side enabled
   * so a dead button never appears. Absent when a focused stepper owns LB/RB, or
   * there's no quick-adjust (complex / auto payment).
   */
  quickAdjust?: {canDecrease: boolean, canIncrease: boolean};
  /** The focused LAYOUT row's units still to place (`focusedKind === 'distribute'`) — RT «Остаток сюда» dims at 0. */
  distributeLeft?: number;
  /**
   * The EFFECT FORECAST has something to show (a reaction, a discount, a
   * payment value) — R3 opens the «Эффекты» layer. Absent / false on an
   * empty forecast: R3 is then published nowhere (an empty layer is never
   * offered).
   */
  forecast?: boolean;
  /** L3 — «Показать на поле»: the counted play's cells can be shown on the board (TR45's census — the board peek). */
  boardPeek?: boolean;
  /** The board peek is OPEN: the bar is its way back, nothing else. */
  boardPeekOpen?: boolean;
  /**
   * The «ИЛИ» radiogroup's live axis while the cursor stands IN it
   * (`focusedKind === 'variant'`): `row` publishes «◄► Вариант» — the options
   * stand side by side and switch sideways. Absent / `column` publishes
   * nothing extra (the ordinary d-pad walk).
   */
  variantAxis?: VariantAxis;
  /** The «ИЛИ» group is a PALETTE of one kind of resource (TR54) — the row switch reads «Ресурс», not «Вариант». */
  variantPalette?: boolean;
  /**
   * The open sub-surface is an OPTIONAL CHOICE (`optionalChoice.ts`): RT is its DECLINE — the console's «finish this choice
   * with nothing», published with the refusal's own words (already translated). Never B: B stays one level back.
   */
  decline?: string;
};

/**
 * The footer is fully CONTEXTUAL: LB/RB (−1/+1) and RT (MAX) appear ONLY where a
 * value can actually be dialed — a focused amount stepper, the inline payment
 * quick-adjust, or inside the payment lanes. LT «Configure payment» appears ONLY
 * where the editor is a real second stage (two or more alternative sources —
 * never for pure-AUTO M€, and never for the single lane the bumpers already
 * drive). A is the ONE smart primary action. No dead LB/RB/RT/LT ever appears —
 * unit-tested, not eyeballed.
 */
export function playComposerFootHints(ctx: PlayFootContext): Array<FootHint> {
  if (ctx.boardPeekOpen === true) {
    // THE BOARD PEEK is a level INSIDE the composer: its only verbs are the way back — on the stick that opened it and
    // on B — so the peek is a toggle the player can never get stuck in (the payment editor's own grammar).
    return [{control: 'stickL', control2: 'back', label: 'Back to the play'}];
  }
  if (ctx.sub === 'payment') {
    // The EXPANDED payment editor — the same block, opened. The way back is
    // offered on BOTH the trigger that opened it and B, so the density switch
    // is a toggle the player can never get stuck inside.
    return [
      {control: 'dpad', label: 'Navigate'},
      {control: 'bumperL', control2: 'bumperR', label: '−1 / +1'},
      {control: 'triggerR', label: 'MAX'},
      {control: 'confirm', label: 'Done', enabled: ctx.paymentReady},
      {control: 'triggerL', label: 'Back to quick payment'},
      {control: 'back', label: 'Back'},
    ];
  }
  if (ctx.sub === 'playedTarget') {
    // The embedded played-target step. LB/RB appear ONLY in tabbed mode — in
    // split view both owner groups are on screen and the d-pad crosses between
    // them spatially, so advertising the bumpers there would offer a second
    // way to do what the stick already does.
    const hints: Array<FootHint> = [{control: 'dpad', label: 'Navigate'}];
    if (ctx.targetOwnerTabs === true) {
      hints.push({control: 'bumperL', control2: 'bumperR', label: 'Player', spread: true});
    }
    if (ctx.targetMulti !== undefined) {
      // The merged up-to-N ask: A accumulates, RT submits — the same grammar
      // the hand's multi pick and the patent sale already speak, so a stray A
      // can never send a half-built selection.
      hints.push({control: 'confirm', label: 'Select / Deselect', ...(ctx.targetBlocked === true ? {enabled: false} : {})});
      hints.push({control: 'triggerR', label: ctx.targetMulti.verb, enabled: ctx.targetMulti.valid, badge: ctx.targetMulti.count, highlight: ctx.targetMulti.count > 0});
    } else {
      hints.push({control: 'confirm', label: 'Select', ...(ctx.targetBlocked === true ? {enabled: false} : {})});
      if (ctx.decline !== undefined) {
        hints.push({control: 'triggerR', label: ctx.decline, priority: 1});
      }
    }
    if (ctx.targetNoInspect !== true) {
      hints.push({control: 'secondary', label: 'Inspect'});
    }
    hints.push({control: 'back', label: 'Back'});
    return hints;
  }
  if (ctx.sub === 'list') {
    const hints: Array<FootHint> = [{control: 'dpad', label: 'Navigate'}, {control: 'confirm', label: 'Select'}];
    if (ctx.decline !== undefined) {
      hints.push({control: 'triggerR', label: ctx.decline, priority: 1});
    }
    if (ctx.subIsCardList) {
      hints.push({control: 'secondary', label: 'Inspect'});
    }
    hints.push({control: 'back', label: 'Back'});
    return hints;
  }
  const hints: Array<FootHint> = [];
  if (ctx.hasRows) {
    hints.push({control: 'dpad', label: 'Navigate'});
  }
  // The side-by-side «ИЛИ» group: ←→ are the option switch — said in the bar
  // while the cursor stands in the group (the player who complained «they
  // stand beside each other but switch up and down» reads it here).
  if (ctx.focusedKind === 'variant' && (ctx.variantAxis === 'row' || ctx.variantAxis === 'grid')) {
    hints.push({control: 'dpadH', label: ctx.variantPalette === true ? 'Resource' : 'Option'});
  }
  if (ctx.focusedKind === 'amount') {
    hints.push({control: 'bumperL', control2: 'bumperR', label: '−1 / +1'}, {control: 'triggerR', label: 'MAX'});
  } else if (ctx.focusedKind === 'spendHeat') {
    hints.push({control: 'bumperL', control2: 'bumperR', label: '−1 / +1'});
  } else if (ctx.focusedKind === 'distribute') {
    // The LAYOUT's lanes: ←→ walk the holders, LB/RB move one unit on the focused one, RT pours what is LEFT there —
    // named «Раздача» / «Остаток сюда» (a bare «−1 / +1 · МАКС.» hid both what the bumpers do and what RT places),
    // and the last to drop from a crowded bar (the default bumper rank dropped them before Inspect).
    hints.push({control: 'dpadH', label: 'Card'});
    hints.push(
      {control: 'bumperL', control2: 'bumperR', label: 'Distribute −1 / +1', priority: 0},
      {control: 'triggerR', label: 'Rest here', priority: 0, ...(ctx.distributeLeft !== undefined ? {enabled: ctx.distributeLeft > 0} : {})},
    );
  } else if (ctx.quickAdjust !== undefined) {
    // Inline payment quick-adjust — split so each side reflects its own limit.
    hints.push({control: 'bumperL', label: '−1', enabled: ctx.quickAdjust.canDecrease});
    hints.push({control: 'bumperR', label: '+1', enabled: ctx.quickAdjust.canIncrease});
    // MAX belongs to the DIAL, not to the editor: the single alt lane is driven
    // in place, so «fill it up» has to be here or it exists nowhere.
    hints.push({control: 'triggerR', label: 'MAX', enabled: ctx.quickAdjust.canIncrease});
  }
  // A acts on the FOCUSED row (its verb is `primaryLabel`); it plays ONLY on the
  // explicit CTA row. Y is deliberately NOT used here — it is globally reserved
  // for the information panel.
  hints.push({control: 'confirm', label: ctx.primaryLabel, enabled: ctx.primaryEnabled});
  if (ctx.paymentEditor) {
    hints.push({control: 'triggerL', label: 'Configure payment'});
  }
  hints.push({control: 'secondary', label: 'Inspect'});
  // R3 — the «Эффекты» layer (what the TABLE answers to this play), only when
  // the forecast has something to show. The review level is the ONE place it
  // is offered: inside a pick / the payment editor R3 stays silent.
  if (ctx.forecast === true) {
    hints.push({control: 'stickR', label: 'Effects'});
  }
  // L3 — the SOURCE of the counted number on the board (TR45: the tiles the census counted), the grammar «L3 —
  // the source of what came out». Offered only when there is a cell to show.
  if (ctx.boardPeek === true) {
    hints.push({control: 'stickL', label: 'Show on the board'});
  }
  hints.push({control: 'back', label: 'Cancel'});
  return hints;
}
