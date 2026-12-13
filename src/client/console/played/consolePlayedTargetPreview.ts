/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE CONTEXTUAL PREVIEW for a played-card target — the ONE builder, shared by
 * every host of the embedded selector.
 *
 * WHY IT LIVES HERE. The selector component contains no game knowledge by
 * design: it renders a model and reports focus. The knowledge of what CHOOSING
 * a candidate would do belongs to whoever raised the prompt — and there are now
 * two of those (the card-play composer and the blue-action composer), with a
 * third (any future workspace) already implied. Written twice, the two would
 * have drifted the first time a new step shape appeared, and the player would
 * have got a different explanation of the same mechanic depending on which
 * screen they came from.
 *
 * IT READS THE SERVER, IT DOES NOT DERIVE. Both shapes come straight off the
 * authoritative `ActionPreviewStep`:
 *
 *  · `copyProductionBox[card]` — what a copy-production step would copy
 *    (Robotic Workforce, Cyberia Systems, and anything that opts in);
 *  · the step's resource delta over the candidate's live count — what an
 *    add/remove-resource step would do TO the target, as the honest
 *    `current → resulting` this fork requires before any confirm.
 *
 * NOTHING KEYS ON A CARD NAME. A card the console has no data for yields no
 * sections, and the rail then shows the candidate's identity alone rather than
 * inventing a claim — which is also how a brand-new card is covered the day the
 * server starts sending its numbers.
 *
 * PURE: no DOM, no Vue, no i18n (labels are keys).
 */
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {SelectCardModel} from '@/common/models/PlayerInputModel';
import {AdjacencyAmountBasis} from '@/common/models/CardAdjacencyPayoutModel';
import {ActionEffect, ActionPreviewStep} from '@/common/models/ActionPreviewModel';
import {PlayedTargetImpact, PlayedTargetPreviewSection, PlayedTargetResourceContext, PlayedTargetTag} from './consolePlayedTargetModel';
import {
  HolderGainOutcome, holderGainOutcome, holderGainOutcomeIcon, holderGainOutcomeReading, holderLossOutcome, holderLossOutcomeReading,
  holderRoleIcon, holderRoleIcons, holderRoleIconSpread, holderRoleOf, holderRolePlate, holderRoleReading, holderGainOutcomeIcons,
} from '@/client/console/holderRoles';
import {RAIL_CONTEXT_TAG} from '@/client/console/railValueModel';

/**
 * The server's marker for «this amount lands ON THE CHOSEN CARD», set by
 * `actionPreviews.cardResourceGain` / `cardResourceCost`.
 *
 * Reading `note` as a discriminator is the established pattern here, not a text
 * sniff: it is a typed field the SERVER authors, and the copied-production fold
 * already keys on its sibling `note: 'production'`. What it buys is the whole
 * `optionInput` family — «Обстрел кометами», «Права на астероиды», AstroDrill,
 * «Биопечать» and the rest — which carry no per-step `amount` at all (the delta
 * lives in the BRANCH's effects, because the target is a branch option rather
 * than a step) and therefore had nothing to say in the status rail but a name.
 */
const ON_CARD_NOTE = 'to a card';

/** The per-candidate delta a branch's own effects imply, if any. */
function onCardDeltaOf(effects: ReadonlyArray<ActionEffect> | undefined): {icon: string, amount: number} | undefined {
  const hit = (effects ?? []).find((e) => e.note === ON_CARD_NOTE && e.amount !== 0);
  if (hit === undefined) {
    return undefined;
  }
  return {icon: hit.icon, amount: hit.direction === 'cost' ? -hit.amount : hit.amount};
}

/**
 * WHAT ONE UNIT IS WORTH when the amount is not known before the pick — the
 * server's `amountBasis`, read as a rate. One row per basis the server can
 * send; a new basis is a compile error here until it says its rate.
 */
const BASIS_RATE: Record<AdjacencyAmountBasis['per'], string> = {
  'adjacent-city': '+1 for each adjacent city',
};

/** The production resources a copy-production box can carry, in chip order. */
const STANDARD_PROD_KEYS = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'] as const;

/**
 * PRODUCTION labels, not bare resource names. The quick readings drop their
 * section titles (the rail is one line, the summary is one row), so «БУДЕТ
 * СКОПИРОВАНО» no longer supplies the word «производство» — the impact has to
 * carry its own meaning or it reads as a stock gain. The Result chip states the
 * same fact the other way round (`0 → 1 производство`, no resource name), so the
 * two are complements rather than two wordings of one line.
 */
const PROD_LABEL: Record<string, string> = {
  megacredits: 'M€ production', steel: 'Steel production', titanium: 'Titanium production',
  plants: 'Plant production', energy: 'Energy production', heat: 'Heat production',
};

/**
 * The step's per-target resource delta.
 *
 * IT RIDES THE STEP. The server puts no `amount` on a `SelectCardModel`, so
 * reading it off the input returned `undefined` for every pre-collected family
 * and the whole reading fell through to the branch's effect chip. That fallback
 * covers «добавьте N на карту» (a `to a card` gain), but NOT a step whose effect
 * is stated on the SOURCE card — Predators says «+1 животное НА ЭТОЙ КАРТЕ», so
 * nothing described the target at all, and the one screen whose entire job is
 * comparing targets showed each candidate's name and nothing else.
 *
 * The input is still consulted second: a host may pre-stamp the model, and
 * silently ignoring that would trade one dead path for another.
 */
function stepAmountOf(step: ActionPreviewStep | undefined, input: SelectCardModel): number | undefined {
  if (step !== undefined && step.kind === 'input' && step.amount !== undefined) {
    return step.amount;
  }
  // A LIVE/deferred pick has no step at all — the server stamps the same
  // reading onto the model itself (`resourceGainPrompt`, set by
  // `AddResourcesToCard.buildSelectCard`), so an Ares adjacency bonus or a
  // triggered gift explains its targets exactly as a pre-collected step does.
  return (input as SelectCardModel & {amount?: number}).amount ?? input.resourceGainPrompt?.amount;
}

/**
 * Build the contextual sections for ONE candidate.
 *
 * `step` is the authoritative `ActionPreviewStep` the choice came from (the
 * host knows which branch it is walking); `input` is that step's `SelectCard`
 * model, which carries the live per-candidate resource counts.
 */
export function playedTargetPreviewFor(
  step: ActionPreviewStep | undefined,
  input: SelectCardModel,
  name: CardName,
  /** The SELECTED branch's own effects — where an `optionInput` target's delta
   *  lives (there is no step to carry it). Omitted by callers that have none. */
  branchEffects?: ReadonlyArray<ActionEffect>,
  /** The branch's authoritative per-candidate VP reading, for the same family. */
  branchVpBox?: Partial<Record<CardName, {from: number, to: number}>>,
): ReadonlyArray<PlayedTargetPreviewSection> {
  const out: Array<PlayedTargetPreviewSection> = [];
  const box = step !== undefined && step.kind === 'input' ? step.copyProductionBox?.[name] : undefined;
  if (box !== undefined) {
    const impacts = STANDARD_PROD_KEYS
      .map((res) => ({res, amount: Number((box as Record<string, number | undefined>)[res] ?? 0)}))
      .filter((u) => u.amount !== 0)
      .map((u) => ({label: PROD_LABEL[u.res], icon: u.res, amount: u.amount}));
    if (impacts.length > 0) {
      out.push({key: 'copy', title: 'Will be copied', entity: 'player', impacts});
      out.push({key: 'src', title: '', entity: 'source', impacts: [], note: 'The source card stays unchanged'});
    }
  }
  // A resource change over the target's live count — `current → resulting`.
  //
  // TWO SOURCES, one reading. A pre-collected STEP carries its own `amount`
  // (Predators and the add-to-card family); a branch OPTION carries it in the
  // branch's effects instead, because there is no step to hang it on. Reading
  // both is what stopped the rail saying nothing but the card's name on every
  // «потратьте X, чтобы добавить Y на карту» action.
  const onCard = onCardDeltaOf(branchEffects);
  const amount = stepAmountOf(step, input) ?? onCard?.amount;
  const model = input.cards.find((c) => c.name === name);
  if (amount !== undefined && amount !== 0 && model !== undefined) {
    // A card with no counter yet reads as 0 — «0 → 1» is the honest statement
    // of what the press does, and it is the whole point of the preview.
    const from = model.resources ?? 0;
    const impacts: Array<PlayedTargetImpact> = [{
      label: 'Resources on this card',
      // A pick over SEVERAL kinds (or any) names the kind THIS candidate takes — the marker's per-card map —
      // before the pick's one kind: a data holder reads data, a microbe holder microbes. …And before the branch's own chip:
      // «any resource» has no sprite of its own, and Applied Science's candidates stood with an empty place before «1 → 2».
      icon: input.resourceGainPrompt?.cardResourceByCard?.[name] ??
        onCard?.icon ??
        (step !== undefined && step.kind === 'input' ? step.cardResource : undefined) ??
        input.resourceGainPrompt?.cardResource,
      from,
      to: Math.max(0, from + amount),
      // A GAIN's count is what the tag under the card leads with (TR56, П4) — the one-line readings leave it to it.
      ...(amount > 0 ? {inTag: true} : {}),
    }];
    /**
     * …and the VICTORY POINTS that resource moves.
     *
     * Authoritative and per-candidate: the server evaluated each card's own
     * `victoryPoints` descriptor against ITS OWNER's tableau, including the
     * `per` arithmetic that makes 2 → 3 asteroids often NOT a VP change.
     *
     * PRESENT IS THE CONDITION, movement is NOT. A card that scores per resource
     * earns the line even when this particular move leaves it where it was —
     * «1 ПО за каждую фишку» versus «1 ПО за каждые две, и там чётное число» is
     * the entire comparison when choosing what to take from whom, and dropping
     * the second would make it read exactly like a card that scores nothing.
     * The static reading is marked so it can be stated QUIETLY rather than
     * competing with the ones that move.
     */
    const vp = (step !== undefined && step.kind === 'input' ? step.vpBox?.[name] : undefined) ??
      branchVpBox?.[name] ??
      input.resourceGainPrompt?.vpBox?.[name];
    if (vp !== undefined) {
      // No icon: 'vp' resolves to no sprite in the shared vocabulary, and a
      // broken glyph beside a number is worse than the canonical «ПО» label.
      // No owner name either — the rail already states WHOSE card is focused one
      // segment to the left, and saying it twice on one line is what makes a
      // status line stop being glanceable.
      impacts.push({label: 'VP', from: vp.from, to: vp.to, static: vp.from === vp.to});
    }
    /**
     * …and WHAT A UNIT IS WORTH ON THIS HOLDER (PL-075 — the TR34 walk). The counter says how many; the VP line says
     * what they score; neither says that a mech on EVA Mechs is 5 M€ for a Space card and a mech on Mars Army Mechs
     * is a delegate on a resolution — the whole comparison when choosing where a mech goes. ONE vocabulary with the
     * satellite's split (`holderRoles.ts`): the role is read off the manifest (a payment unit, a declared delegate /
     * trade role, the card's own action's good — PL-135: «spend 1 from here: +1 plant production»), never off a
     * card's name; a VP role is already the line above; storage says nothing. A VALUE reading — it moves nothing and
     * still rides the rail: it IS the comparison.
     */
    const role = holderRoleOf(name);
    /**
     * …and WHAT THIS GAIN DOES THERE (К-T1, TR48 — the owner's decision 2026-10-12). On a «put N on ANY card» pick
     * the per-unit value answers «what is one worth», and the decision is «where do these N go»: the census's
     * 1 → 3 brings a delegate within reach, Supercomputer's 0 → 2 are +4 M€ for a Science card, Biological
     * Simulations' 0 → 2 open its action. For TENDER and a priced DELEGATE / TRADE the outcome SUPERSEDES the value
     * line and takes its slot (it states the rate's consequence, the price inside its fraction — one reading, not
     * two); for the card's own ACTION and a LOOK it COMPLEMENTS the value line (the line names the good, the outcome
     * the threshold / the count) and stands after it. A loss (Predators) has no outcome: the value line as before.
     */
    // A good that was within reach BEFORE the gain changes nothing the decision weighs — the value line stays.
    const reached = amount > 0 ? holderGainOutcome(role, from, from + amount) : undefined;
    const outcome = reached?.kind === 'reach' && reached.state === 'already' ? undefined : reached;
    /**
     * …and WHAT THIS LOSS COSTS THERE (PL-267, TR52 — «remove 2 data from ANY player's card»): the mirror for a
     * resource LEAVING the holder — a rival's census whose delegate was ready and no longer is, a Supercomputer's lost
     * Science payment. Same supersede rule as a gain: money and a priced delegate / trade take the value line's slot
     * (the price stands inside the fraction), the card's own action and a look stand after it.
     */
    const lost = amount < 0 ? holderLossOutcome(role, from, Math.max(0, from + amount)) : undefined;
    const supersedes = (outcome !== undefined && (outcome.kind === 'money' || (outcome.kind === 'reach' && outcome.good !== 'action'))) ||
      (lost !== undefined && (lost.kind === 'money' || (lost.kind === 'reach' && lost.good !== 'action')));
    const reading = supersedes ? undefined : holderRoleReading(role);
    if (reading !== undefined) {
      const plate = holderRolePlate(role);
      // A CHOICE of goods (PL-484) draws every good's icon, never the first for the set.
      const icons = holderRoleIcons(role);
      impacts.push({
        label: reading.label, params: reading.params, tail: reading.tail, value: true, icon: holderRoleIcon(role),
        ...(icons.length > 1 ? {icons, ...holderRoleIconSpread(role)} : {}),
        ...(reading.tailParams === undefined ? {} : {tailParams: reading.tailParams}),
        ...(plate === undefined ? {} : {plate}),
      });
    }
    if (outcome !== undefined) {
      const said = holderGainOutcomeReading(outcome);
      const plate = outcome.kind === 'reach' ? holderRolePlate(outcome.role) : undefined;
      const icons = holderGainOutcomeIcons(outcome);
      impacts.push({
        label: said.label, params: said.params, icon: holderGainOutcomeIcon(outcome),
        ...(icons.length > 1 ? {icons, ...(outcome.kind === 'reach' ? holderRoleIconSpread(outcome.role) : {})} : {}),
        outcome: outcome.kind === 'reach' ? outcome.state : 'gain',
        // Money and a look: the tag prints these numbers whole; a threshold's words are not under the card.
        ...(outcome.kind === 'reach' ? {} : {tagSays: true}),
        ...(said.tail === undefined ? {} : {tail: said.tail}),
        ...(plate === undefined ? {} : {plate}),
      });
    }
    if (lost !== undefined) {
      const said = holderLossOutcomeReading(lost);
      const plate = lost.kind === 'reach' ? holderRolePlate(lost.role) : undefined;
      const icons = holderGainOutcomeIcons(lost);
      impacts.push({
        label: said.label, params: said.params, icon: holderGainOutcomeIcon(lost),
        ...(icons.length > 1 ? {icons, ...(lost.kind === 'reach' ? holderRoleIconSpread(lost.role) : {})} : {}),
        outcome: lost.kind === 'reach' ? lost.state : 'loss',
        ...(said.tail === undefined ? {} : {tail: said.tail}),
        ...(plate === undefined ? {} : {plate}),
      });
    }
    /**
     * …and WHAT ELSE THIS CANDIDATE GIVES (TR53 — the server's per-candidate tail, `resourceGainPrompt.extraByCard`):
     * «also draws a card» on a microbe holder, the named «no draw: science» on a science one. The server decided it;
     * the rail says it in words, the tag under the card in a glyph and a digit.
     */
    const extra = input.resourceGainPrompt?.extraByCard?.[name] ?? [];
    for (const e of extra) {
      impacts.push(e.amount > 0 ?
        {label: e.icon === 'cards' ? 'Also draws a card' : 'Also gives', icon: e.icon, amount: e.amount, value: true, params: [], tagSays: true} :
        {label: e.note ?? 'Nothing more', icon: e.icon, value: true, static: true, params: [], tagSays: true});
    }
    const base = playedTargetTagOf({reached, vp, icon: impacts[0].icon, from, to: Math.max(0, from + amount)});
    // Moving VP are the tag's own answer when no role outranks them — then the tag prints them, the readings do not (П4).
    if (base?.word === 'VP') {
      const at = impacts.findIndex((imp) => imp.label === 'VP');
      if (at >= 0) {
        impacts[at] = {...impacts[at], inTag: true};
      }
    }
    const tag = base === undefined || extra.length === 0 ? base : {
      ...base,
      extra: extra.map((e) => e.amount > 0 ? {icon: e.icon, text: `+${e.amount}`} : {icon: e.icon, text: '', none: true as const}),
    };
    out.push({key: 'res', title: 'Target card', entity: 'target', impacts, ...(tag === undefined ? {} : {tag})});
  } else if (amount === undefined && input.resourceGainPrompt?.amountBasis !== undefined && model !== undefined) {
    // NO NUMBER YET — the cell chosen after this pick decides it (Arboretum).
    // The candidate reads its live count and the RATE, never a guessed «→».
    out.push({key: 'res', title: 'Target card', entity: 'target', impacts: [{
      label: 'Resources on this card',
      icon: (step !== undefined && step.kind === 'input' ? step.cardResource : undefined) ?? input.resourceGainPrompt.cardResource,
      from: model.resources ?? 0,
      per: BASIS_RATE[input.resourceGainPrompt.amountBasis.per],
    }]});
  }
  return out;
}

/**
 * THE OUTCOME TAG of one candidate (PL-219) — the rail's answer in glyphs and digits, from the SAME outcome
 * object the rail's reading is built from (`holderGainOutcome`, before the «already» filter: under the card a good
 * that was already within reach is a quiet ✓, while the rail keeps the value line for it). In the order of meaning:
 * money («[M€] +5 [Космос]»), a priced good («[делегат] 2/3» · «… 3/3 ✓» · «… ✓»), a look («[карты] 2 → 4»), the
 * points a VP holder scores («ПО 3 → 4»), and plain storage its own count («[мех] 1 → 2»). A gain only — a loss
 * (Predators) keeps the rail, nothing under the card.
 */
export function playedTargetTagOf(o: {
  reached: HolderGainOutcome | undefined,
  vp: {from: number, to: number} | undefined,
  icon: string | undefined,
  from: number,
  to: number,
}): PlayedTargetTag | undefined {
  if (o.to <= o.from) {
    return undefined;
  }
  // THE COUNT LEADS every answer that is not the count itself (TR56 «КУДА ЛЯЖЕТ», П4): «[мех] 0 → 3 · ПО 1 → 4» —
  // the shift the N make is the first thing a candidate says, its consequence after a dot.
  const lead = {...(o.icon === undefined ? {} : {icon: o.icon}), text: `${o.from} → ${o.to}`};
  const r = o.reached;
  if (r?.kind === 'money') {
    const payTag = RAIL_CONTEXT_TAG[r.context];
    return {lead, icon: 'megacredits', text: `+${r.amount}`, tone: 'gain', ...(payTag === undefined ? {} : {payTag})};
  }
  if (r?.kind === 'reach') {
    const plate = holderRolePlate(r.role);
    const icon = holderGainOutcomeIcon(r);
    const icons = holderGainOutcomeIcons(r);
    return {
      lead,
      ...(icon === undefined ? {} : {icon}),
      ...(icons.length > 1 ? {icons, ...holderRoleIconSpread(r.role)} : {}),
      ...(plate === undefined ? {} : {plate}),
      // Within reach after the gain (or before it): the ✓ says it — the leading count already says how many land, so a
      // fraction beside it («0 → 6 · 6/1») would read the same number twice. Still SHORT: the fraction is the news.
      text: r.state === 'short' ? `${r.have}/${r.need}` : '',
      ...(r.state === 'short' ? {} : {reached: true}),
      tone: r.state,
    };
  }
  if (r?.kind === 'look') {
    return {lead, icon: 'cards', text: `${r.from} → ${r.to}`, tone: 'gain'};
  }
  // A VP holder's POINTS are its answer only when they MOVE: «ПО 0 → 0» under Tardigrades (1 → 2 of 4) said nothing
  // the count does not say better — the count is what changes, so the tag reads it like any storage (TR53 iteration).
  if (o.vp !== undefined && o.vp.from !== o.vp.to) {
    return {lead, word: 'VP', text: `${o.vp.from} → ${o.vp.to}`, tone: 'gain'};
  }
  return {...(o.icon === undefined ? {} : {icon: o.icon}), text: `${o.from} → ${o.to}`, tone: 'static'};
}

/**
 * The resource badge a candidate face earns — EXPLICIT, and only when the card's
 * resource is what the step moves.
 *
 * The condition is deliberately the SAME one that produces the
 * `current → resulting` section above: a badge without that reading, or a
 * reading without that badge, would be two different claims about whether the
 * resource matters here. A copy-production step moves no resource, so there is
 * no badge — which is how a gold «0» stopped appearing on every building card
 * without a single card-specific rule.
 */
export function playedTargetResourceFor(
  /** The step's delta — passed EXPLICITLY. It used to be dug out of the input
   *  model, which never carries one, so the badge could not appear anywhere. */
  amount: number | undefined,
  cardResource: string | undefined,
  card: CardModel,
): PlayedTargetResourceContext | undefined {
  if (amount === undefined || amount === 0) {
    return undefined;
  }
  /**
   * ZERO IS A READING, NOT AN ABSENCE — and it is the whole reason `showZero`
   * exists. Once the step moves this resource, every candidate the SERVER
   * offered is by construction a card that can hold it, so «сколько там сейчас»
   * is part of the decision on all of them. An empty card answering with no chip
   * at all says something else entirely — «this card does not take floaters» —
   * which is the opposite of true and the one thing the player would act on.
   *
   * `card.resources` is omitted rather than sent as 0 for an untouched card, so
   * the absent field IS the zero.
   */
  return {icon: cardResource ?? 'resource', count: card.resources ?? 0, showZero: true};
}
