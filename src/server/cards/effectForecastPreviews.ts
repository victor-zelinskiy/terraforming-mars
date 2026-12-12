import {IPlayer} from '../IPlayer';
import {ICard} from './ICard';
import {isIProjectCard} from './IProjectCard';
import {SpendableCardResource} from '../../common/inputs/Spendable';
import {CardType} from '../../common/cards/CardType';
import {Tag} from '../../common/cards/Tag';
import {Message} from '../../common/logs/Message';
import {Priority} from '../deferredActions/Priority';
import {EventTrigger} from '../../common/events/GameEvent';
import {ActionEffect, ActionPreviewStep} from '../../common/models/ActionPreviewModel';
import {PlayerInput} from '../PlayerInput';
import {cardSource} from '../inputs/choiceContext';
import {
  EffectForecastAlternative,
  EffectForecastCertainty,
  EffectForecastCondition,
  EffectForecastFact,
  EffectForecastRecipient,
  EffectForecastSource,
  EffectForecastTiming,
} from '../../common/models/EffectForecastModel';
import {BASE_OCEAN_TILES} from '../../common/TileType';
import {EffectForecastTile} from './EffectForecastContext';

/**
 * Thin, stable BUILDERS for the co-located EFFECT FORECAST hooks
 * (`ICard.cardPlayedForecast` / `grantForecast` / `tilePlacedForecast`,
 * `MarsBotCorp.humanCardPlayedForecast`) — the analog of `placementPreviews.ts`
 * for «what will the table do when I play / activate this».
 *
 * WHY a card hook at all. The play preview knows the card's OWN result; it
 * cannot know that Carbon Nanosystems answers a science tag with a graphene,
 * that Olympus Conference will ASK (or silently add its first science), that
 * an opponent's Pharmacy Union takes a disease and loses 4 M€ off a microbe
 * tag. Those are card rules, so their forecast lives in the card — right
 * beside the live hook, reading the SAME predicates, so an upstream change to
 * the card lands in the same diff (the fork's co-location rule).
 *
 * EVERY builder here is READ-ONLY. A hook may look at the played card, the
 * reacting card's own state, the owner's stock and the context; it must never
 * defer, log, add, remove or mutate (guarded by the engine's purity spec).
 *
 * Reasons / conditions / notes are ENGLISH i18n keys (RU in
 * `src/locales/ru/effect_forecast.json`) or `Message`s. The chip vocabulary
 * is the shared `ActionEffect` — build chips with `actionPreviews.stockGain` /
 * `productionChange` / `cardGain` / `trGain` / `drawGain` / … against the
 * RECIPIENT (an opponent's pool is read from the opponent).
 */

/** WHO the fact pays out to — the viewer collapses to `you`. */
export function recipientOf(viewer: IPlayer, owner: IPlayer): EffectForecastRecipient {
  if (owner.id === viewer.id) {
    return {kind: 'you'};
  }
  return owner.isMarsBot ? {kind: 'bot', color: owner.color} : {kind: 'player', color: owner.color};
}

/** The reacting card as a forecast source — kind by the card's own type. */
export function sourceOf(card: ICard, owner: IPlayer, channel: EventTrigger): EffectForecastSource {
  return {
    kind: card.type === CardType.CORPORATION ? 'corporation' : 'card',
    name: card.name,
    owner: owner.color,
    channel,
  };
}

/** A tile the operation places is a PLAIN ocean (the survey / Arctic Algae
 *  mirror of `Board.isUncoveredOceanSpace` — a composite laid over an ocean
 *  does not re-trigger «an ocean was placed»). */
export function placesUncoveredOcean(tile: EffectForecastTile): boolean {
  return tile.tileType !== undefined && BASE_OCEAN_TILES.has(tile.tileType);
}

export type FactOptions = {
  /** Overrides the auto id suffix (`n`) — use when a hook emits several facts. */
  id?: string;
  /**
   * ONE ANSWER PER OPERATION (P63 · GD — «once per action you take»): the source pays at most once whatever the
   * operation grants, yet the engine asks a grant twin on EVERY chip (a card raising two productions) and again in
   * every cascade. Declared, the fact's `id` (required beside it — an auto id never repeats) carries the mark and the
   * engine's exit pass `oncePerOperation` keeps the FIRST such fact of the whole operation (an option of an `or`
   * step: the first of the play's facts + that option's). The twin never counts its own calls.
   */
  once?: true;
  /** Defaults to `you` (the card's owner IS the actor). A reaction on someone
   *  else's card passes `recipientOf(activePlayer, cardOwner)`. */
  recipient?: EffectForecastRecipient;
  /** Defaults per builder (`exact` → immediate, `asks` → after-card, …). */
  timing?: EffectForecastTiming;
  /** The live hook's declared deferred-queue priority (`Priority`). Only when
   *  the hook states it honestly — the «ПОРЯДОК» band renders on it. */
  sequence?: Priority;
  /** The tag the reason is about (rendered as its icon + name). */
  reasonTag?: Tag;
  condition?: EffectForecastCondition;
  note?: string | Message;
  /** An `asks` fact's question, PRE-COLLECTED — built by `tableQuestion` (see `EffectForecastFact.preselect`). */
  preselect?: ActionPreviewStep;
};

let autoId = 0;

/** The id mark of a `once` fact — the id is the fact's only field every copy (`addressed`, `asBranchFact`) keeps. */
const ONCE_PER_OPERATION = '#once';

/** The fact was declared `once` (one answer per operation). */
export function isOncePerOperation(fact: EffectForecastFact): boolean {
  return fact.id.endsWith(ONCE_PER_OPERATION);
}

/**
 * THE EXIT PASS of «one answer per operation»: keeps the FIRST `once` fact of each id and drops every repeat — and
 * every `once` fact whose id `stated` already holds (an option's list against the play's own facts). Every other fact
 * passes untouched, in order. Pure.
 */
export function oncePerOperation(facts: ReadonlyArray<EffectForecastFact>, stated: ReadonlySet<string> = new Set()): Array<EffectForecastFact> {
  const seen = new Set(stated);
  return facts.filter((fact) => {
    if (!isOncePerOperation(fact)) {
      return true;
    }
    if (seen.has(fact.id)) {
      return false;
    }
    seen.add(fact.id);
    return true;
  });
}

/** The ids of the `once` facts of a list — what an option's list is filtered against. */
export function onceIdsOf(facts: ReadonlyArray<EffectForecastFact>): Set<string> {
  return new Set(facts.filter(isOncePerOperation).map((f) => f.id));
}

function baseFact(
  source: EffectForecastSource,
  certainty: EffectForecastCertainty,
  effects: ReadonlyArray<ActionEffect>,
  reason: string | Message,
  timing: EffectForecastTiming,
  options?: FactOptions): EffectForecastFact {
  autoId = (autoId + 1) % 1_000_000;
  if (options?.once === true && options.id === undefined) {
    throw new Error(`a once-per-operation fact of ${source.name} needs its fixed id`);
  }
  const fact: EffectForecastFact = {
    id: `${source.owner}-${source.name}-${options?.id ?? autoId}${options?.once === true ? ONCE_PER_OPERATION : ''}`,
    source,
    certainty,
    recipient: options?.recipient ?? {kind: 'you'},
    timing: options?.timing ?? timing,
    effects,
    reason,
  };
  if (options?.sequence !== undefined) {
    fact.sequence = options.sequence;
  }
  if (options?.reasonTag !== undefined) {
    fact.reasonTag = options.reasonTag;
  }
  if (options?.condition !== undefined) {
    fact.condition = options.condition;
  }
  if (options?.note !== undefined) {
    fact.note = options.note;
  }
  if (options?.preselect !== undefined) {
    fact.preselect = options.preselect;
  }
  return fact;
}

/**
 * THE TABLE'S QUESTION AS A PREVIEW STEP (TR51 — «strictly pre-select», the player's own table included). A
 * reacting card hands its `asks` fact the SAME prompt its live hook defers (one builder in the card file, read by the
 * live `defer` and by the forecast — never a second description), addressed to the reacting card: the role is the
 * prompt's own (`or`), the source the one its `cardEffect` marker names. The composer collects the answer with the
 * card's own choices; the batch lands it when the queue reaches the question (`deferredInputBatch`).
 */
export function tableQuestion(card: ICard, player: IPlayer, question: PlayerInput): ActionPreviewStep {
  // The model carries the question's own `choiceContext` (the live prompt's, serialized centrally there) — its source,
  // and its place in a series (PC04 — `ChoiceContext.series`), so the composer reads a series row as the live one.
  const model = question.toModel(player);
  return {
    kind: 'input',
    input: question.choiceContext !== undefined ? {...model, choiceContext: question.choiceContext} : model,
    for: {role: question.type, source: cardSource(card)},
  };
}

/**
 * The effect FIRES and its result is determined: the chips are what the
 * recipient gets. Timing defaults to `immediate` (a synchronous hook); pass
 * `sequence` + `timing: 'after-card'` for a hook that defers its gain at
 * `Priority.DEFAULT` (after the card's own choices).
 */
export function exact(
  source: EffectForecastSource,
  effects: ReadonlyArray<ActionEffect>,
  reason: string | Message,
  options?: FactOptions): EffectForecastFact {
  return baseFact(source, 'exact', effects, reason, 'immediate', {
    condition: {text: reason, state: 'met'},
    ...options,
  });
}

/**
 * The effect FIRES and opens a QUESTION: `effects` is the FIRST outcome (the
 * one the compact row shows with its «?» badge), `alternatives` the others.
 * A hook that defers at a priority ahead of `Priority.DEFAULT` (Olympus
 * Conference, Pharmacy Union) passes it — the player is asked BEFORE the
 * card's own choices, and the «ПОРЯДОК» band says so.
 */
export function asks(
  source: EffectForecastSource,
  effects: ReadonlyArray<ActionEffect>,
  alternatives: ReadonlyArray<EffectForecastAlternative>,
  reason: string | Message,
  options?: FactOptions): EffectForecastFact {
  const sequence = options?.sequence;
  const timing: EffectForecastTiming = sequence !== undefined && sequence < Priority.DEFAULT ? 'before-card-choices' : 'after-card';
  const fact = baseFact(source, 'asks', effects, reason, timing, {
    condition: {text: reason, state: 'met'},
    note: 'Answer inside this play',
    ...options,
  });
  fact.alternatives = alternatives;
  return fact;
}

/**
 * The effect fires LATER — after the tile lands (`after-placement`), when the
 * cards are drawn (`on-draw`). Chips carry the exact numbers where they do not
 * depend on the cell; a cell-dependent hook passes no chips and a `note`
 * pointing at the cell dossier.
 */
export function deferred(
  source: EffectForecastSource,
  effects: ReadonlyArray<ActionEffect>,
  reason: string | Message,
  options?: FactOptions): EffectForecastFact {
  return baseFact(source, 'deferred', effects, reason, 'after-placement', {
    condition: {text: reason, state: 'met'},
    ...options,
  });
}

/**
 * The effect WOULD fire, but there is nowhere to apply it (Mars University
 * with no other card in hand, a Reds tax the owner cannot pay). The chips name
 * the magnitude that is lost; the reason says why.
 */
export function skipped(
  source: EffectForecastSource,
  effects: ReadonlyArray<ActionEffect>,
  reason: string | Message,
  options?: FactOptions): EffectForecastFact {
  return baseFact(source, 'skipped', effects, reason, 'immediate', {
    condition: {text: reason, state: 'unmet'},
    ...options,
  });
}

/**
 * An «ALMOST»: the tag matches but the condition does not (a space card that
 * is not an event for Optimal Aerobraking, a non-positive VP icon for Vitor),
 * or the non-firing sibling effect of a card that fires. Never emitted for a
 * card the play does not touch at all — the whole table is never enumerated.
 */
export function no(
  source: EffectForecastSource,
  reason: string | Message,
  options?: FactOptions): EffectForecastFact {
  return baseFact(source, 'no', [], reason, 'immediate', {
    condition: {text: reason, state: 'unmet'},
    ...options,
  });
}

/**
 * A fact that depends on WHICH branch the player picks in this composer
 * (emitted by the ENGINE into `byBranch`; a hook never decides the branch).
 */
export function conditional(
  source: EffectForecastSource,
  effects: ReadonlyArray<ActionEffect>,
  reason: string | Message,
  branchPos: number,
  options?: FactOptions): EffectForecastFact {
  return baseFact(source, 'conditional', effects, reason, 'immediate', {
    condition: {text: reason, state: 'depends', branchPos},
    ...options,
  });
}

/**
 * A card that HAS a live hook but no forecast for it — the honest «сработает,
 * результат не рассчитан». Emitted by the engine only; a card file never
 * says «unknown» about itself (it either forecasts or it does not exist).
 */
export function unknown(
  source: EffectForecastSource,
  reason: string | Message,
  options?: FactOptions): EffectForecastFact {
  return baseFact(source, 'unknown', [], reason, 'unknown', {
    note: 'Not calculated',
    ...options,
  });
}

/** «Sequence» convenience: the live hook deferred at `Priority.DEFAULT` after
 *  the card's own action — the fact lands AFTER the card's choices. */
export const AFTER_CARD: Pick<FactOptions, 'sequence' | 'timing'> = {sequence: Priority.DEFAULT, timing: 'after-card'};

/**
 * The priority a tile trigger's payout is deferred at: `Priority.OPPONENT_TRIGGER`
 * when it pays somebody OTHER than the acting player (the override every
 * tile hook passes to `game.defer`), else the deferred action's OWN priority —
 * `GainResourcesDeferred` / `GainProduction` / `AddResourcesToCard` all sit
 * at `Priority.GAIN_RESOURCE_OR_PRODUCTION`, so that is the default; a hook
 * that mutates synchronously passes `Priority.DEFAULT` (the placement's own
 * moment) itself.
 */
export function triggerSequence(cardOwner: IPlayer, activePlayer: IPlayer, own: Priority = Priority.GAIN_RESOURCE_OR_PRODUCTION): Priority {
  return cardOwner.id !== activePlayer.id ? Priority.OPPONENT_TRIGGER : own;
}

/** A gain deferred through `GainResourcesDeferred` — it lands after the card's
 *  own choices AND after every `Priority.DEFAULT` prompt of the same play. */
export const AFTER_CARD_GAIN: Pick<FactOptions, 'sequence' | 'timing'> = {sequence: Priority.GAIN_RESOURCE_OR_PRODUCTION, timing: 'after-card'};

/**
 * THE REASON A TAG HOOK GIVES — one i18n key PER TAG, in the player's own
 * grammar («Вы играете карту с меткой науки»), never the machine-built
 * «с меткой Наука» a `${0}` parameter produced. The twelve tags of the
 * premium scope are named; a tag outside it (wild, clone, the Moon / Mars /
 * crime families) keeps the parameterised sentence, filled from `reasonTag`
 * on the client, so nothing ever renders blank.
 */
const OWN_TAG_REASON: Partial<Record<Tag, string>> = {
  [Tag.BUILDING]: 'You play a card with a building tag',
  [Tag.SPACE]: 'You play a card with a space tag',
  [Tag.SCIENCE]: 'You play a card with a science tag',
  [Tag.POWER]: 'You play a card with a power tag',
  [Tag.EARTH]: 'You play a card with an Earth tag',
  [Tag.JOVIAN]: 'You play a card with a Jovian tag',
  [Tag.VENUS]: 'You play a card with a Venus tag',
  [Tag.PLANT]: 'You play a card with a plant tag',
  [Tag.MICROBE]: 'You play a card with a microbe tag',
  [Tag.ANIMAL]: 'You play a card with an animal tag',
  [Tag.CITY]: 'You play a card with a city tag',
  [Tag.EVENT]: 'You play a card with an event tag',
};
const ANY_TAG_REASON: Partial<Record<Tag, string>> = {
  [Tag.BUILDING]: 'Any player plays a card with a building tag',
  [Tag.SPACE]: 'Any player plays a card with a space tag',
  [Tag.SCIENCE]: 'Any player plays a card with a science tag',
  [Tag.POWER]: 'Any player plays a card with a power tag',
  [Tag.EARTH]: 'Any player plays a card with an Earth tag',
  [Tag.JOVIAN]: 'Any player plays a card with a Jovian tag',
  [Tag.VENUS]: 'Any player plays a card with a Venus tag',
  [Tag.PLANT]: 'Any player plays a card with a plant tag',
  [Tag.MICROBE]: 'Any player plays a card with a microbe tag',
  [Tag.ANIMAL]: 'Any player plays a card with an animal tag',
  [Tag.CITY]: 'Any player plays a card with a city tag',
  [Tag.EVENT]: 'Any player plays a card with an event tag',
};

/** «You play a card with a <tag> tag» — the OWNER's own play. */
export function tagReason(tag: Tag): string {
  return OWN_TAG_REASON[tag] ?? 'You play a card with a ${0} tag';
}

/** «Any player plays a card with a <tag> tag» — a `card-played-by-any` hook. */
export function anyPlayerTagReason(tag: Tag): string {
  return ANY_TAG_REASON[tag] ?? 'Any player plays a card with a ${0} tag';
}

/**
 * THE M€ A SEAT HOLDS ONCE IT HAS PAID FOR `card` — for an effect that takes «up to N M€» behind the play (Pharmacy Union).
 * Exact where M€ is all it can pay with; with steel, titanium or a card's store in hand the mix is the player's, and the
 * purse is read as it stands — the most the effect can take.
 */
export function purseAfterPlay(player: IPlayer, card: ICard): number {
  if (!isIProjectCard(card) || player.tableau.has(card.name)) {
    return player.megaCredits;
  }
  const options = player.paymentOptionsForCard(card);
  const other = (Object.keys(options) as Array<keyof typeof options>).some((unit) => options[unit] === true && holds(player, unit));
  return other ? player.megaCredits : Math.max(0, player.megaCredits - player.getCardCost(card));
}

const STANDARD_UNITS: ReadonlySet<string> = new Set(['steel', 'titanium', 'plants', 'heat', 'energy']);

function holds(player: IPlayer, unit: string): boolean {
  return STANDARD_UNITS.has(unit) ? player.stock[unit as 'steel'] > 0 :
    unit === 'lunaTradeFederationTitanium' ? player.titanium > 0 : player.getSpendable(unit as SpendableCardResource) > 0;
}
