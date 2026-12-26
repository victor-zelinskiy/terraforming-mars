import {CanAffordOptions, IPlayer} from '../IPlayer';
import {ICard, IActionCard} from './ICard';
import {isIProjectCard} from './IProjectCard';
import {Space} from '../boards/Space';
import {PlacementType} from '../boards/PlacementType';
import {PlacementIllegalReason} from '../../common/inputs/PlacementIllegalReason';
import {stagedMarsSelectSpace} from '../boards/marsSelectSpaceHelper';
import type {TileMoveOffer} from '../boards/tileMove';
import {CardName} from '../../common/cards/CardName';
import {CardResource} from '../../common/CardResource';
import {CardType} from '../../common/cards/CardType';
import {Tag} from '../../common/cards/Tag';
import {Resource} from '../../common/Resource';
import {productionFloor} from '../player/productionFloor';
import {Message} from '../../common/logs/Message';
import {message} from '../logs/MessageBuilder';
import {TileType} from '../../common/TileType';
import {UnplayableReason} from '../../common/cards/UnplayableReason';
import {MIN_TEMPERATURE} from '../../common/constants';
import {crossesTrackBonus} from '../boards/GlobalParameterTracks';
import {venusLevelAfterSteps, venusStepsBetween} from '../venusNext/venusScale';
import {parameterRoom} from '../../common/parliament/parameterMove';
import {altVenusBonusFor} from '../../common/venus/altVenusBonus';
import {tileRemovalRoom} from '../../common/parliament/tileRemoval';
import {ActionPreview, ActionPreviewBranch, ActionPreviewStep, ActionEffect, ActionEffectBasis, ActionEffectBasisSetSide, ActionRevealDescriptor, ActionRevealSplitDescriptor, ActionRevealVerdictDescriptor, StagedPlacementModel, TableImpactRow, VictoryPointsDelta, AgendaWalkModel, NeutralRallyModel} from '../../common/models/ActionPreviewModel';
import {AllColonyBonusesModel} from '../../common/models/ColonyBonusLedgerModel';
import {DeltaAdvanceOffer} from '../../common/models/DeltaBonusPromptModel';
import {AmountConversionModel, AmountCostModel, AmountResultModel, DiscardPromptMeta, PlacementEffect, PlayerInputModel, SelectCardModel, SelectColonyModel} from '../../common/models/PlayerInputModel';
import {effectsForBehavior, copiedProductionUnits, resourceVictoryPoints, resourcesToNextVictoryPoint} from '../models/actionPreview';
import {Units} from '../../common/Units';
import {RemoveResourcesFromCard} from '../deferredActions/RemoveResourcesFromCard';
import {AddResourcesToCard, cardResourceKinds, holderResourceIcons, Options as AddResourceOptions} from '../deferredActions/AddResourcesToCard';
import type {SelectResourceTarget} from '../deferredActions/SelectResourceTarget';
import {SelectPaymentDeferred, Options as SelectPaymentOptions} from '../deferredActions/SelectPaymentDeferred';
import {PlaceDelegatesOnResolution} from '../parliament/PlaceDelegatesOnResolution';
import {DiscardPopularSupport, skippedSupportDiscard} from '../parliament/DiscardPopularSupport';
import {RemoveDelegate, skippedDelegateRemoval} from '../parliament/RemoveDelegate';
import {AGENDA_TRACK, DELEGATE_ICON, influenceAtAgenda, NEUTRAL_DELEGATE_ICON, PARLIAMENT_AGENDA_STEPS} from '../../common/parliament/ParliamentTypes';
import type {ResolutionCountMetricModel} from '../../common/parliament/resolutionCounts';
import {SelectAmount} from '../inputs/SelectAmount';
import {SelectCard} from '../inputs/SelectCard';
import {SelectPlayer} from '../inputs/SelectPlayer';
import {OrOptions} from '../inputs/OrOptions';
import type {TitledBehavior} from '../behavior/Behavior';
import type {Countable} from '../behavior/Countable';
import {asArray} from '../../common/utils/utils';
import type {PreselectAddress} from '../../common/inputs/preselectAddress';
import * as divertedGate from '../parliament/divertedTerraformingGate';

/** Icon key for a card resource (lowercase, spaces→hyphens — `iconClassFor`). */
export function cardResourceIcon(resource: CardResource): string {
  return String(resource).toLowerCase().replace(/\s+/g, '-');
}

/**
 * The icon keys of an addition's kind(s) — one, a LIST (Medical Database, TRP8 Aerospace Company's «mech or
 * fighter»), or none for «any resource». ONE normalisation (`cardResourceKinds`) for every reader of
 * `AddResource.type`; a reader that needs ONE kind asks `soleCardResource`.
 */
export function cardResourceIcons(resource: CardResource | ReadonlyArray<CardResource> | undefined): ReadonlyArray<string> {
  return (cardResourceKinds(resource) ?? []).map(cardResourceIcon);
}

/** The ONE kind an addition spans when it spans exactly one; undefined for a list of several or «any resource». */
export function soleCardResource(resource: CardResource | ReadonlyArray<CardResource> | undefined): CardResource | undefined {
  const kinds = cardResourceKinds(resource);
  return kinds !== undefined && kinds.length === 1 ? kinds[0] : undefined;
}

function clampValue(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// ── Effect-chip builders (icon + cost/gain + current → resulting) ───────────
// These are the bespoke counterpart of `effectsForBehavior` in actionPreview.ts:
// a hook declares its branch's costs/gains with these one-liners.

/**
 * Spend N of the card's OWN stored resource (e.g. 2 floaters from this card).
 * `from` — the count the spend starts from when an EARLIER move of the same
 * action lands on the card first (TR28 Earth Army Contract: «+1 here, then −2
 * here» — the spend reads `c + 1 → c − 1`, never a `c → c − 2` no frame shows).
 */
export function cardCost(card: ICard, amount: number, from: number = card.resourceCount): ActionEffect {
  return {
    direction: 'cost',
    icon: card.resourceType !== undefined ? cardResourceIcon(card.resourceType) : 'resources',
    amount,
    current: from,
    resulting: Math.max(0, from - amount),
    note: 'on this card',
  };
}
/** Add N of the card's OWN stored resource (e.g. add 2 floaters here). */
export function cardGain(card: ICard, amount: number): ActionEffect {
  return {
    direction: 'gain',
    icon: card.resourceType !== undefined ? cardResourceIcon(card.resourceType) : 'resources',
    amount,
    current: card.resourceCount,
    resulting: card.resourceCount + amount,
    note: 'on this card',
  };
}
/** Spend N of a standard resource from the player's stock (M€/steel/Ti/…). */
export function stockCost(player: IPlayer, resource: Resource, amount: number): ActionEffect {
  const cur = player.stock.get(resource);
  if (heatPaidBeyondStock(player, resource, amount)) {
    return {direction: 'cost', icon: resource, amount};
  }
  return {direction: 'cost', icon: resource, amount, current: cur, resulting: Math.max(0, cur - amount)};
}
/**
 * A DISCOUNTED price (P89 Venus Shuttles · the SP1a Air Scrapping variant — «N M€ minus 1 per Venus tag»): the stock
 * cost of what is PAID, the printed price beside it (`ActionEffect.printed` — the chip's `−N` capsule and the «Расчёт»
 * strip's «printed − N → paid») and the counted basis of the discount. ONE builder for a card action and a standard
 * project, so the two speak one grammar. No discount (paid === printed) → the plain `stockCost`, nothing added.
 */
export function discountedStockCost(
  player: IPlayer, resource: Resource, printed: number, paid: number, basis?: ReadonlyArray<ActionEffectBasis>): ActionEffect {
  const chip = stockCost(player, resource, paid);
  if (paid >= printed) {
    return chip;
  }
  return {...chip, printed, ...(basis !== undefined && basis.length > 0 ? {basis} : {})};
}
/**
 * The basis of a discount «1 per <tag> you have»: the player's counted tags of that kind — the SAME `tags.count` the
 * price reads — with the WILD share it includes named (the share the table does not show under that tag).
 */
export function ownTagBasis(player: IPlayer, tag: Tag): ActionEffectBasis {
  const count = player.tags.count(tag);
  const wild = count > 0 ? Math.min(count, player.tags.count(Tag.WILD, 'default')) : 0;
  return {count, label: 'Your tags', tag, ...(wild > 0 ? {wild} : {})};
}
/**
 * A HEAT price the stock alone cannot cover but Stormcraft's floaters can (TR58): the chip is the price, POOL-LESS
 * («−5») — never «1 / 5», which reads as a shortfall of an action the server offers. The sources (`1 → 0` heat, `−2`
 * floaters) are the heat-split step's own statement (`spendHeatStep`, asked before the commit).
 */
export function heatPaidBeyondStock(player: IPlayer, resource: Resource, amount: number): boolean {
  return resource === Resource.HEAT && player.heat < amount && player.availableHeat() >= amount;
}
/** Gain N of a standard resource into the player's stock. */
export function stockGain(player: IPlayer, resource: Resource, amount: number): ActionEffect {
  const cur = player.stock.get(resource);
  return {direction: 'gain', icon: resource, amount, current: cur, resulting: cur + amount};
}
/**
 * Lose/gain N of a standard production. A decrease stops at the production's
 * FLOOR exactly as the write does (M€ production may go negative, the others
 * stop at 0) — so «0 → −1 M€ production» reads as the legal move it is, while
 * a decrease past the floor keeps the clamped `resulting` the chip reads as a
 * shortfall.
 */
export function productionChange(player: IPlayer, resource: Resource, amount: number): ActionEffect {
  const cur = player.production.get(resource);
  const resulting = amount >= 0 ? cur + amount : Math.max(cur + amount, productionFloor(resource));
  return {direction: amount >= 0 ? 'gain' : 'cost', icon: resource, amount: Math.abs(amount), current: cur, resulting, note: 'production'};
}
/**
 * A chip COUNTED off the table — the builder's own chip plus the live BASIS of
 * its number (what was counted, `ActionEffect.basis`): the composer reads its
 * «ПОЧЕМУ» from it and the hand tile's forecast plate shows the same chip
 * (`ICard.countedPlayForecast`). The count is the entity's, never the amount
 * re-derived — «1 M€ production per different tag» counts the tags.
 */
export function counted(effect: ActionEffect, ...basis: ReadonlyArray<ActionEffectBasis>): ActionEffect {
  return {...effect, basis};
}
/**
 * The basis of a count of FULL SETS of tags (P69 — «per pair of Earth and Venus
 * tags», `ActionEffectBasis.set`): the card's own sides as it counted and dealt
 * them, the number of sets it counted, and its zero in words. Shares are kept
 * only when they are there.
 */
export function tagSetBasis(sides: ReadonlyArray<ActionEffectBasisSetSide>, sets: number, zero?: string): ActionEffectBasis {
  const set = sides.map((s) => ({
    tag: s.tag,
    count: s.count,
    ...(s.wild !== undefined && s.wild > 0 ? {wild: s.wild} : {}),
    ...(s.self !== undefined && s.self > 0 ? {self: s.self} : {}),
  }));
  return {count: sets, label: 'Your tag sets', set, ...(sets === 0 && zero !== undefined ? {zero} : {})};
}
/** Raise terraform rating by N. */
export function trGain(player: IPlayer, amount: number): ActionEffect {
  return {direction: 'gain', icon: 'tr', amount, current: player.terraformRating, resulting: player.terraformRating + amount};
}

// The maximum is the MAP's (`game.max` — Amazonis Planitia's tracks are longer), and Venus above 30 % moves 1 % per
// step there (`venusScale.ts`), so `step` is the size of a step BELOW that ceiling.
const GLOBAL_META = {
  oxygen: {step: 1, min: 0, max: (p: IPlayer) => p.game.max.oxygen, unit: '%', get: (p: IPlayer) => p.game.getOxygenLevel()},
  temperature: {step: 2, min: MIN_TEMPERATURE, max: (p: IPlayer) => p.game.max.temperature, unit: '°C', get: (p: IPlayer) => p.game.getTemperature()},
  venus: {step: 2, min: 0, max: (p: IPlayer) => p.game.max.venus, unit: '%', get: (p: IPlayer) => p.game.getVenusScaleLevel()},
} as const;

/**
 * The size of ONE STEP of a global parameter scale in its own units (oxygen
 * 1 %, temperature 2 °C, Venus 2 %) — the arithmetic `globalGain` writes its
 * chips with, read back by whoever must count STEPS from a chip's percent /
 * degree delta (the effect forecast's `global` grant).
 */
export function globalParameterStepSize(parameter: 'oxygen' | 'temperature' | 'venus'): number {
  return GLOBAL_META[parameter].step;
}

/** Raise a global parameter by `steps` increments (current → resulting, clamped). */
export function globalGain(player: IPlayer, parameter: 'oxygen' | 'temperature' | 'venus', steps: number): ActionEffect {
  const m = GLOBAL_META[parameter];
  const cur = m.get(player);
  const delta = parameter === 'venus' ? venusLevelAfterSteps(cur, steps) - cur : steps * m.step;
  const chip: ActionEffect = {direction: delta >= 0 ? 'gain' : 'cost', icon: parameter, amount: Math.abs(delta), current: cur, resulting: clampValue(cur + delta, m.min, m.max(player)), unit: m.unit};
  return parameter === 'venus' ? {...chip, ...altVenusBonusMark(player.game, steps)} : chip;
}
/**
 * The alternative Venus board's bonus a raise of `steps` earns (`ActionEffect.altVenusBonus`) — the engine's own
 * arithmetic (`altVenusBonusFor`), only on that board. Spread onto a Venus gain chip by EVERY builder of one (the
 * behaviour walker's `global.venus` and `globalGain`), so the claim and the door read one fact.
 */
export function altVenusBonusMark(game: IPlayer['game'], steps: number): {altVenusBonus?: {standard: number, wild: boolean, from: number, to: number}} {
  if (game.gameOptions.altVenusBoard !== true || steps <= 0) {
    return {};
  }
  const bonus = altVenusBonusFor(game.getVenusScaleLevel(), steps, game.max.venus);
  return bonus === undefined ? {} : {altVenusBonus: bonus};
}
/**
 * Place N ocean tiles — the oceans count their own tiles (`globalGain` covers
 * the three scales). Clamped exactly like the scales: a maxed board renders
 * the chip's own honest «no effect» (current === resulting).
 */
export function oceanGain(player: IPlayer, amount: number): ActionEffect {
  const current = player.game.board.getOceanSpaces().length;
  return {direction: 'gain', icon: 'oceans', amount, current, resulting: Math.min(player.game.max.oceans, current + amount)};
}
/** The chip's own word that a phase begins here — the printed «THEN» of a card whose formula has two halves (TR47). */
export const THEN_PHASE = 'Then';
/** …and the word of the formula's closing line — what the whole press leaves the player with (TR47's «ИТОГ»). */
export const NET_PHASE = 'Net';
/** The note of a chip whose parameter STAYS at its maximum through the fall — the card's own clause, named (TR47). */
export const STAYS_AT_MAXIMUM_NOTE = 'stays at maximum';
/** The note of the oceans' fall — the player picks the ocean on the board (TR47). */
export const REMOVE_ANY_OCEAN_NOTE = 'remove any ocean';
/** The «ДАЛЕЕ» row of the oceans' fall — the board step the play hands on (TR47). */
export const OCEAN_REMOVAL_NEXT_STEP = 'Then remove any ocean tile from the board';

export type ParameterSwingRaise = {
  /** The temperature steps the card's own raise makes (0 when it raises none). */
  temperature: number;
  /** The oxygen steps the card's own raise makes. */
  oxygen: number;
  /** The oceans the card's own raise places. */
  oceans: number;
};

export type ParameterSwingTail = {
  /** The chips of the fall — one per Mars parameter, in the card's printed order; the first opens the «THEN» phase. */
  effects: Array<ActionEffect>;
  /** The board step the fall hands on (the ocean to remove), when one is asked. */
  steps: Array<ActionPreviewStep>;
  /** Where the raise leaves the planet — the PEAK the fall is read from. */
  peak: {temperature: number, oxygenLevel: number, oceans: number};
  /** The rating the whole swing leaves with the mover (the raise's steps; the fall takes none back). */
  rating: number;
};

/**
 * «THEN DECREASE EACH MARS GLOBAL PARAMETER THAT ISN'T AT MAXIMUM» — the
 * composer's reading of a card's FALL (Turmoil Redux TR47 Ecological
 * Experiment), read from the PEAK the card's own raise reaches, with the
 * engine's own thresholds walked exactly as `effectForecast.scaleBonusPass`
 * walks them (8 % oxygen → a temperature step, 0 °C → a bonus ocean while one
 * is left) and the engine's own arithmetic of room (`parameterRoom`,
 * `tileRemovalRoom` — never a second «at maximum» of this file's own):
 *  · a parameter the raise left BELOW its maximum: a «−1» chip from the peak
 *    (`current → resulting` — the values the player will see, not today's);
 *  · a parameter AT its maximum after the raise: the same chip at rest
 *    (`current === resulting` — the chip's own honest «no effect») with the
 *    card's clause as its note («stays at maximum») — information, never a
 *    warning (nothing is lost: that is the point of the experiment);
 *  · the oceans: «−1 · remove any ocean» with a «ДАЛЕЕ» board step — the
 *    choice is made on the board AFTER the commit, honestly (which ocean
 *    depends on where the raise's ocean landed); at nine, at rest and named.
 * The FIRST chip of the fall opens the «THEN» phase (`ActionEffect.phase`),
 * so the composer draws the printed divider instead of one undivided row.
 */
export function parameterSwingTail(player: IPlayer, raise: ParameterSwingRaise): ParameterSwingTail {
  const game = player.game;
  // THE CURSOR: where the raise takes each scale, thresholds included.
  let temperature = game.getTemperature();
  let oxygenLevel = game.getOxygenLevel();
  let oceans = game.board.getOceanSpaces().length;
  let plainOceans = game.board.getOceanSpaces({upgradedOceans: false}).length;
  let rating = 0;
  const placeOcean = (): void => {
    if (oceans < game.max.oceans) {
      oceans++;
      plainOceans++;
      rating++;
    }
  };
  const raiseTemperature = (steps: number): void => {
    for (let i = 0; i < steps && temperature < game.max.temperature; i++) {
      const from = temperature;
      temperature += 2;
      rating++;
      if (crossesTrackBonus(game.globalParameterTracks, 'temperature', 'ocean', from, temperature)) {
        placeOcean();
      }
    }
  };
  raiseTemperature(raise.temperature);
  for (let i = 0; i < raise.oxygen && oxygenLevel < game.max.oxygen; i++) {
    const from = oxygenLevel;
    oxygenLevel++;
    rating++;
    if (crossesTrackBonus(game.globalParameterTracks, 'oxygen', 'temperature', from, oxygenLevel)) {
      raiseTemperature(1);
    }
  }
  for (let i = 0; i < raise.oceans; i++) {
    placeOcean();
  }
  const peak = {temperature, oxygenLevel, oceans};
  const table = {temperature, oxygenLevel, oceans, venusScaleLevel: game.getVenusScaleLevel()};

  const effects: Array<ActionEffect> = [];
  const scaleChip = (parameter: 'oxygen' | 'temperature'): ActionEffect => {
    const m = GLOBAL_META[parameter];
    const room = parameterRoom({parameter, steps: -1}, table);
    const atMax = room.current >= room.max;
    const resulting = atMax || !room.moves ? room.current : room.resulting;
    return {
      direction: 'cost', icon: parameter, amount: m.step, current: room.current, resulting, unit: m.unit,
      ...(atMax ? {note: STAYS_AT_MAXIMUM_NOTE} : {}),
    };
  };
  const oceanRoom = tileRemovalRoom({tile: 'ocean', executor: 'first-player'}, {oceans, removableOceans: plainOceans, maxOceans: game.max.oceans});
  const oceanChip: ActionEffect = oceanRoom.removes ?
    {direction: 'cost', icon: 'oceans', amount: 1, current: oceans, resulting: oceans - 1, note: REMOVE_ANY_OCEAN_NOTE} :
    {direction: 'cost', icon: 'oceans', amount: 1, current: oceans, resulting: oceans, ...(oceanRoom.atMax ? {note: STAYS_AT_MAXIMUM_NOTE} : {})};
  // The card's printed order — O₂ · t° · ocean.
  effects.push({...scaleChip('oxygen'), phase: THEN_PHASE}, scaleChip('temperature'), oceanChip);
  const steps: Array<ActionPreviewStep> = oceanRoom.removes ? [noteStep('board', OCEAN_REMOVAL_NEXT_STEP)] : [];
  return {effects, steps, peak, rating};
}

/** The scales whose STEP is a terraform-rating step for the raiser (and the oceans — a placed tile is one too), in the units `globalGain` / `oceanGain` write. */
const RATING_STEP_UNIT: Readonly<Record<string, number>> = {oxygen: 1, temperature: 2, venus: 2, oceans: 1};

/**
 * THE STEPS A SCALE CHIP MAKES, off the levels it states — the one arithmetic of every reader. A Venus step is 2 % up to
 * 30 and 1 % past it on a 33 % track (`venusStepsBetween`): divided by two, «30 % → 31 %» was no step, and the press paid
 * a rating, a Greens' reward and a threshold the composer had not named (the fuzz's chip judge, 2026-12-12).
 */
export function scaleStepsOfChip(effect: ActionEffect, unit: number): number {
  const {current, resulting} = effect;
  if (current === undefined || resulting === undefined) {
    return Math.floor(effect.amount / unit);
  }
  return effect.icon === 'venus' ? venusStepsBetween(current, resulting) : Math.floor((resulting - current) / unit);
}

/**
 * THE RATING A SCALE STEP CARRIES, as its own chip (PL-147). A temperature,
 * oxygen or Venus step — and an ocean tile — is a terraform-rating step for
 * the raiser by the engine's own rule, and the composer never printed it: the
 * formula read «8 → 0 heat · Venus 6 % → 8 %» and said nothing of the +1 TR
 * the press pays, while the Greens' «+2 M€» beside it stood without its
 * cause. This chip RESTATES that step (`implied`): a BARE «+N», never a
 * `current → resulting` (an explicit TR chip of the same card — the greenery
 * revision's second step — already reads the pool, and two readings of one
 * pool cannot both be right), counted by nobody (the forecast's grants, the
 * rail's specs and the commit's TR flight all skip `implied`), drawn quieter
 * than the scale it follows. Steps the ceiling cuts are not steps: a raise
 * read «30 % → 30 %» carries none.
 */
export function impliedRatingOf(effect: ActionEffect): ActionEffect | undefined {
  const unit = RATING_STEP_UNIT[effect.icon];
  // A struck chip (a law's replacement, RX35) pays no rating: the scale never moves. A World Government move (P67)
  // credits nobody: the scale moves, the rating does not.
  if (unit === undefined || effect.direction !== 'gain' || effect.implied === true || effect.diverted !== undefined || effect.world === true) {
    return undefined;
  }
  const steps = scaleStepsOfChip(effect, unit);
  return steps > 0 ? {direction: 'gain', icon: 'tr', amount: steps, implied: true} : undefined;
}

/**
 * The same chip list with every scale step's rating stated right AFTER the
 * scale that pays it — the ONE pass every door runs at its exit (the action
 * and play previews, the standard projects), so a bespoke hook and a
 * declaration print the same formula. A card that already restates the step
 * itself (Water Hauling's «[океан] · [РТ]») is left alone: an implied TR chip
 * that already follows the scale is not doubled. An EXPLICIT rating chip that
 * comes after an implied one (the greenery revision's tile TR beside the
 * oxygen, Nitrogen-Rich Asteroid's «+2 TR» beside its degree) reads the pool
 * where the implied steps have already left it — «+1 [РТ] · [РТ] 21 → 22» —
 * so the chain's last reading is the number the rail will show; it used to
 * read «20 → 21» for a press that lands on 22.
 */
export function withImpliedRating(effects: ReadonlyArray<ActionEffect>): Array<ActionEffect> {
  const out: Array<ActionEffect> = [];
  let ratingAhead = 0;
  effects.forEach((effect, i) => {
    if (effect.icon === 'tr' && effect.implied !== true && effect.direction === 'gain' && ratingAhead > 0 &&
        effect.current !== undefined && effect.resulting !== undefined) {
      out.push({...effect, current: effect.current + ratingAhead, resulting: effect.resulting + ratingAhead});
    } else {
      out.push(effect);
    }
    const implied = impliedRatingOf(effect);
    const next = effects[i + 1];
    if (implied === undefined) {
      return;
    }
    if (next !== undefined && next.icon === 'tr' && next.implied === true) {
      ratingAhead += next.amount;
      return;
    }
    out.push(implied);
    ratingAhead += implied.amount;
  });
  return out;
}

/**
 * A branch whose chips are a WORLD GOVERNMENT move (`ActionEffect.world` — P67 World Government Advisor): nobody is
 * credited, so the rating passes (RX35's replacement, RX42's veto, P57's skip) and the party / rating forecast leave
 * it alone — the engine's SOLAR gates, read by every door from the chips.
 */
export function isWorldGovernmentMove(effects: ReadonlyArray<ActionEffect>): boolean {
  return effects.some((effect) => effect.world === true);
}

/** Draw N cards (no single pool — shown as a "+N draw" chip). */
export function drawGain(amount: number): ActionEffect {
  return {direction: 'gain', icon: 'cards', amount, note: 'draw'};
}
/**
 * A draw that turns `revealed` cards over and keeps `keep` of them («X cards from
 * the deck, take 1, discard the rest» — TR46): the chip's amount is the card(s)
 * kept; the `look` names how many left the deck. `revealed <= keep` is a plain draw.
 */
export function deckLookGain(revealed: number, keep: number): ActionEffect {
  const chip = drawGain(Math.min(revealed, keep));
  return revealed > keep ? {...chip, look: {revealed, keep}} : chip;
}
/** Add a card resource to ANOTHER / ANY card (target chosen in a step) — no current. */
export function cardResourceGain(resource: CardResource, amount: number): ActionEffect {
  return {direction: 'gain', icon: cardResourceIcon(resource), amount, note: 'to a card'};
}
/** Spend N of a card resource taken from a chosen card (e.g. Air Raid's −1 floater). */
export function cardResourceCost(resource: CardResource, amount: number): ActionEffect {
  return {direction: 'cost', icon: cardResourceIcon(resource), amount};
}

// ── Interactive step builders (the choices a branch needs after activation) ──

/**
 * "Add N `resource` to a card" target picker, mirroring what `action()` defers
 * (`new AddResourcesToCard(player, resource, opts)`). Every caller is an "add to
 * ANY [tagged] card" choice (Jovian/animal/microbe), so per the fork's
 * no-autoselect principle it ALWAYS shows the picker — EVEN for a single candidate
 * (so the player always SEES which card receives the resource + its current count),
 * unless the caller explicitly opts back into auto-apply. Returns `undefined` only
 * when there's NO eligible card. The live `action()` MUST mirror this with
 * `autoSelect: false`, else the pre-collected pick has no live prompt to consume.
 */
export function addToCardStep(player: IPlayer, resource: CardResource | ReadonlyArray<CardResource> | undefined, opts: AddResourceOptions = {}): ActionPreviewStep | undefined {
  // ONE instance, asked twice: the candidate set the VP reading is computed over
  // is then the set the picker presents BY CONSTRUCTION.
  const target = new AddResourcesToCard(player, resource, {...opts, autoSelect: opts.autoSelect ?? false});
  const model = target.previewSelectCard();
  if (model === undefined) {
    return undefined;
  }
  // The live deferred action reads `count ?? 1`, so an OMITTED count means one —
  // not "no amount". Mirroring it is load-bearing: `amount: undefined` showed no
  // `N → N+1` on the candidates at all (Jupiter Floating Station / Titan Floating
  // Launch Pad shipped that way) and left the VP reading unreachable too.
  const count = opts.count ?? 1;
  // `amount` drives the per-candidate "N → N+count" impact; `cardResource` (the icon
  // key) makes the picker prompt name the resource.
  return {
    kind: 'input',
    input: model,
    amount: count,
    // A pick over SEVERAL kinds names no one kind here: its input's own marker carries the kinds and each candidate's.
    cardResource: cardResourceIcons(resource).length === 1 ? cardResourceIcons(resource)[0] : undefined,
    // AUTOMATIC, never opt-in — same rule as `selectCardStep` and the declarative
    // walker: a builder that moves a resource onto a card always knows what that
    // does to the card's points, so no caller can forget to ask.
    vpBox: targetVictoryPoints(player, target.getCards(), count),
  };
}

/**
 * The TARGET of a reward whose amount the CELL decides — the preview twin of
 * `SelectResourceTarget` (Arboretum's «1 data for each adjacent city»): the
 * SAME instance the play defers is asked for its read-only `SelectCard`, so
 * the pre-collected pick and the live prompt cannot read apart. NO `amount`
 * — the number does not exist before the cell; the input's own marker carries
 * `amountBasis`, and the candidate reads «+1 for each adjacent city». No `vpBox`
 * either: a VP reading needs the number. `undefined` when no card can hold the
 * resource (the caller states the loss instead).
 */
export function resourceTargetStep(step: SelectResourceTarget): ActionPreviewStep | undefined {
  const model = step.previewSelectCard();
  if (model === undefined) {
    return undefined;
  }
  return {kind: 'input', input: model, cardResource: cardResourceIcon(step.resource)};
}

/**
 * A PAYMENT step, mirroring a `SelectPaymentDeferred` the action defers (e.g.
 * "pay 12 M€, titanium usable" for Water Import From Europa). Returns the
 * `SelectPayment` model so the confirm modal hosts the SAME premium payment
 * widget the live follow-up would, and the chosen payment is collected into the
 * single batch submit. Returns `undefined` when the live path would NOT prompt —
 * the player can only pay in M€ (`SelectPaymentDeferred` auto-pays) or amount ≤ 0
 * — so NO step is shown (the caller falls back to a flat `stockCost` effect chip,
 * exactly matching the live behaviour). Drift-free: it asks the SAME deferred
 * (`previewPaymentModel`) that `execute` uses.
 */
export function paymentStep(player: IPlayer, amount: number, options?: SelectPaymentOptions): ActionPreviewStep | undefined {
  const model = new SelectPaymentDeferred(player, amount, options).previewPaymentModel();
  return model !== undefined ? {kind: 'input', input: model} : undefined;
}

/**
 * A "spend N heat" PRE-step (Stormcraft: stock heat + floaters-as-heat) hosted
 * INLINE by the premium SpendHeatContent. Returns `undefined` when the live
 * `spendHeat` would NOT prompt (no Stormcraft floaters → heat is deducted directly)
 * — so NO step, exactly matching the live behaviour. Built read-only via
 * `player.spendHeatPreview` (never deducts heat); the `spendHeatPrompt` marker is
 * re-attached to the model (toModel serializes markers centrally, so a directly-built
 * model lacks it) so SpendHeatContent can read the target amount. Use as a `preStep`
 * (it fires BEFORE the effect's own branch choice).
 */
export function spendHeatStep(player: IPlayer, amount: number): ActionPreviewStep | undefined {
  const input = player.spendHeatPreview(amount);
  if (input === undefined) {
    return undefined;
  }
  const model = input.toModel(player);
  model.spendHeatPrompt = input.spendHeatPrompt;
  // …and its ASKER: the split is Stormcraft's question (`markChoiceContext` on the live prompt), so the pre-select
  // address must name Stormcraft — stamped with the previewed card instead, the answer met the live prompt as
  // `foreign` and parked untried, and the split was asked again after the press (TR58).
  if (input.choiceContext !== undefined) {
    model.choiceContext = input.choiceContext;
  }
  return {kind: 'spendHeat', input: model};
}

/**
 * An honest "you will place a tile on the board after confirming" note (the
 * board placement is inherently interactive and can't be pre-chosen in the
 * modal — the leftover `SelectSpace` hands off to `PlacementBanner` after the
 * batch submit). `placementType` is informational (e.g. `'ocean'`, `'city'`).
 *
 * ALWAYS pass `opts.tileType` when a tile really is placed: it is what lets the
 * preview NAME the tile («особый тайл «Солнечная электростанция»») instead of a
 * mute "place a tile". `placementType` cannot stand in for it — it is a terrain
 * filter, so every special tile on land collapses to `'land'`.
 */
export function boardPlacementStep(
  placementType: string,
  opts: {
    tileType?: TileType,
    count?: number,
    constraint?: string | Message,
    /**
     * STAGED ACTION PLACEMENT (docs/TILE_PLAY_STAGED_COMMIT.md, D5): the board
     * data letting the console run this placement as the ACTION's last
     * reversible step — the composer parks the action batch, the board runs
     * the cell pick, and the confirm posts `[...actionBatch, {type:'space'}]`.
     * Built by {@link stagedActionPlacement} in the card's own `actionPreview`
     * hook. Absent → the placement stays a post-submit follow-up (today's flow).
     */
    staged?: StagedPlacementModel,
  } = {},
): ActionPreviewStep {
  return {kind: 'boardPlacement', placementType, tileType: opts.tileType, count: opts.count, constraint: opts.constraint, staged: opts.staged};
}

/**
 * The ACTION-side twin of `placementPreview({staged})`: the staged board data
 * for a blue-card ACTION whose commit ends in a Mars cell pick (Aquifer
 * Pumping's ocean, Mars Nomads' camp move, St. Joseph's cathedral marker).
 * Attach the result to the action's {@link boardPlacementStep} so the console
 * can park the action batch, run the cell pick as the LAST REVERSIBLE STEP and
 * submit `[...actionBatch, {type:'space'}]` in one POST.
 *
 * Deliberately takes NO `canAffordOptions` — the play-side's one nuance does
 * not apply here: a card PLAY folds its own unpaid cost into the legal set
 * (Ares cell costs compete with the card's price), but an ACTION's own cost is
 * spent BEFORE the placement resolves at runtime, and no in-scope action's
 * legal set reads money at all (the ocean/city/adjacency sets are pure
 * geometry; Mars Nomads' `cannot-afford-bonus` reads the live bank inside its
 * own reasoner, identically on both sides of the commit).
 *
 * MIRROR THE RUNTIME PROMPT EXACTLY — same title, same spaces derivation
 * (share the card's own method, never re-derive), same reasoner, same
 * `placementEffect`. Parity is guarded by
 * tests/boards/stagedPlacementParity.spec.ts.
 *
 * `undefined` means «this action would produce no placement prompt right now»
 * (oceans maxed → the live `PlaceOceanTile` silently skips): emit no staged
 * payload and the action flows exactly as today.
 */
export function stagedActionPlacement(player: IPlayer, opts: {
  /** The title the LIVE prompt carries (mirror the runtime source). */
  title: string | Message,
  /** Declarative eligibility kind — derive the legal set from the board. */
  on?: PlacementType,
  /** Bespoke pre-derived targets — the SAME method the runtime prompt feeds
   *  to `createMarsSelectSpace`. Empty → no staged payload. */
  spaces?: ReadonlyArray<Space>,
  /** The card whose action asks — the dossier source (the model requires it;
   *  the live ocean prompts may omit theirs, which the parity guard ignores). */
  sourceCard: CardName,
  tileType?: TileType,
  /** For illegal-reason derivation when `spaces` are bespoke — the runtime
   *  prompt's own `placementType`, when it declares one. */
  placementType?: PlacementType,
  /** The card's own per-cell reasoner — the same one the runtime prompt passes. */
  reasoner?: (space: Space) => PlacementIllegalReason | undefined,
  /** Mirror of the live prompt's declaration (`'bonus-only'` / `'marker'`). */
  placementEffect?: PlacementEffect,
  followUpPlacements?: ReadonlyArray<{tileType?: TileType}>,
  /**
   * The action's own price, not paid yet: the cell is picked BEFORE it, and the live prompt judges the cells by what it
   * leaves. Pass it to the `spaces` derivation too.
   */
  canAffordOptions?: CanAffordOptions,
}): StagedPlacementModel | undefined {
  return stagedMarsSelectSpace(player, {
    canAffordOptions: opts.canAffordOptions,
    title: opts.title,
    on: opts.on ?? opts.placementType,
    spaces: opts.spaces,
    tileType: opts.tileType,
    sourceCard: opts.sourceCard,
    customReasoner: opts.reasoner,
    placementEffect: opts.placementEffect,
    followUpPlacements: opts.followUpPlacements,
  });
}

/**
 * A generic "what happens next" CONTEXT note for a follow-up the modal can't
 * pre-collect and that isn't a standard tile placement — a colony pick, a special
 * board move (move the nomads), etc. `noteKind` picks the premium copy
 * (`colony`/`board`/`generic`); pass `text` (an i18n key/Message) to override it
 * with a card-specific line. So the player is NEVER left guessing what confirming
 * will require.
 */
export function noteStep(noteKind: 'colony' | 'board' | 'generic', text?: string | Message): ActionPreviewStep {
  return {kind: 'note', noteKind, text};
}

/**
 * THIS BRANCH IS THE COLONY TRADE — declared, not described.
 *
 * A card whose action reads «spend X here to trade for free» does not perform a
 * trade of its own: it is the SECOND ENTRY POINT into the one trade the server
 * already offers, and `card` is the payment path it enters through (its
 * `IColonyTrader` in `Colonies.tradeWithColony`). Declaring that lets the
 * console hand the player to the colony workspace instead of committing the
 * card action — so nothing is spent until the trade itself is confirmed.
 *
 * The prose note it replaced said the same thing to a human and nothing at all
 * to the client, which is why the card action grew a whole parallel trade.
 */
export function colonyTradeStep(card: ICard): ActionPreviewStep {
  return {kind: 'colonyTrade', card: card.name};
}

/**
 * THIS BRANCH IS A MOVE ON THE HYDRONETWORK — declared, not described.
 *
 * The sibling of {@link colonyTradeStep}, and it exists for the same reason: a
 * card whose action reads «spend 1 energy, advance 1 step» does not run a track
 * of its own — it enters the ONE Delta Project workspace, where the destination,
 * its requirements and its reward are studied and the move is confirmed. Saying
 * so structurally is what lets the console hand the player over instead of
 * committing the card action, so nothing is spent until that confirm.
 *
 * `offer` is the SERVER's whole verdict on the move (position, destination,
 * price, waiver) — the client renders it and re-derives no term of it.
 */
export function deltaAdvanceStep(offer: DeltaAdvanceOffer): ActionPreviewStep {
  return {kind: 'deltaAdvance', offer};
}

/**
 * THIS PLAY PLACES A DELEGATE ON A RESOLUTION — declared, not described.
 *
 * The third sibling of {@link colonyTradeStep} / {@link deltaAdvanceStep}: a
 * card that adds a delegate by being played does not ask «which resolution» in
 * the composer — it enters the ONE vote mode of the Parliament, hosted inside
 * the workspace the card is played from, and the play is committed THERE (a
 * staged vote: nothing is sent before that confirm). `grant` is the very step
 * the card's `bespokePlay` defers — asked here for the prompt it WOULD raise
 * (`previewSelectParty`), so the staged door shows the commit's own question.
 *
 * `undefined` when the step would ask nothing (no resolution up for a vote, an
 * empty reserve) — the card is unplayable there anyway, and no door is drawn.
 */
export function delegateGrantStep(card: ICard, grant: PlaceDelegatesOnResolution): ActionPreviewStep | undefined {
  const prompt = grant.previewSelectParty();
  return prompt === undefined ? undefined : {kind: 'delegateGrant', staged: {prompt, sourceCard: card.name}};
}

/**
 * THIS PLAY MOVES A CHOSEN COLONY TILE'S TRACK — declared, not described.
 *
 * The fourth sibling of {@link delegateGrantStep}: a card that sets a tile's
 * marker by being played (Turmoil Redux TR07 Colony Sponsors) does not ask
 * «which tile» in the composer — it enters the ONE colony grid, hosted inside
 * the workspace the card is played from, and the play is committed on the
 * tile's stage (a staged colony: nothing is sent before that confirm). `step`
 * is the very step the card's `bespokePlay` defers — asked here for the prompt
 * it WOULD raise (`previewSelectColony`, with its `trackMoves` projection).
 *
 * With no tile to move (every active track at its top) there is no door: the
 * branch carries the NAMED skip instead — the same label and cause the live
 * step records (`previewSkip()`), so the promise and the record cannot read
 * apart. The card stays playable (its requirement is a colony of one's own).
 *
 * ANY colony step enters by this door ({@link ColonyPickSource}): what the
 * pick DOES is said by the prompt's own marker (`trackMoves` → the track,
 * `rosterChange` → the roster — Turmoil Redux TR10 Fringe Colony,
 * `ReplaceColonyTile`), never by a second staged target.
 */
export function colonyPickStep(card: ICard, step: ColonyPickSource): ActionPreviewStep {
  const prompt = step.previewSelectColony();
  if (prompt === undefined) {
    const lost = step.previewSkip();
    return warningNote(lost.reason, {skipped: lost.skipped});
  }
  return {kind: 'colonyPick', staged: {prompt, sourceCard: card.name}};
}

/**
 * A step that asks «which colony tile» by being played, as the play preview
 * reads it: the prompt it WOULD raise (read-only, field for field the live
 * one) and, where it would raise none, the NAMED skip it would record.
 */
export interface ColonyPickSource {
  previewSelectColony(): SelectColonyModel | undefined;
  previewSkip(): {reason: string, skipped: SkippedEffect};
}

/**
 * THIS PLAY STRIPS A CHOSEN POPULAR SUPPORT AREA — declared, not described.
 *
 * The sibling of {@link delegateGrantStep} for an AREA instead of a
 * resolution (Turmoil Redux TR12 Party Sanctions): the card does not ask
 * «which party» in the composer — it enters the Parliament's SUPPORT-AREA
 * mode, hosted inside the workspace the card is played from, and the play is
 * committed there (nothing is sent before that confirm). `step` is the very
 * step the card's `bespokePlay` defers — asked here for the prompt it WOULD
 * raise (`previewSelectParty`, with the `supportPrompt` projection of all six
 * areas).
 *
 * With every area empty there is no door: the branch carries the NAMED skip
 * instead — the same label and cause the live step records
 * (`skippedSupportDiscard`), so the promise and the record cannot read apart.
 * The card stays playable (its requirement is the chair, not a stock).
 */
export function supportDiscardStep(card: ICard, step: DiscardPopularSupport): ActionPreviewStep {
  const prompt = step.previewSelectParty();
  if (prompt === undefined) {
    const lost = skippedSupportDiscard();
    return warningNote(lost.reason, {skipped: lost.skipped});
  }
  return {kind: 'supportDiscard', staged: {prompt, sourceCard: card.name}};
}

/**
 * THIS PLAY TAKES ONE DELEGATE OFF THE TABLE — declared, not described (Turmoil Redux TR72 Banned
 * Delegate:redux). The sibling of {@link supportDiscardStep} for ONE FIGURE: the card enters the
 * Parliament's DELEGATE mode, hosted inside the workspace the card is played from, and the play is committed
 * there. `step` is the very step the card's `bespokePlay` defers — asked here for the prompt it WOULD raise
 * (`previewSelectParty`, with the `delegatePrompt` projection of every figure).
 *
 * The same door serves the EXCHANGE (TR74 Recruitment — `{source: 'exchange'}`, the marker tells them apart).
 *
 * With no figure on the table the card is not playable (`bespokeCanPlay`), so the warning branch below is a
 * defence for a preview asked anyway: the same label and cause the live step would record.
 */
export function delegateRemovalStep(card: ICard, step: RemoveDelegate): ActionPreviewStep {
  const prompt = step.previewSelectParty();
  if (prompt === undefined) {
    const lost = step.previewSkip() ?? skippedDelegateRemoval();
    return warningNote(lost.reason, {skipped: lost.skipped});
  }
  return {kind: 'delegateRemoval', staged: {prompt, sourceCard: card.name}};
}

/** The pseudo-icons of the Agenda walk's chips (the client draws a styled badge, as for `tr` / `cards`). */
export const AGENDA_TRACK_ICON = 'agenda';
export const INFLUENCE_ICON = 'influence';

/**
 * THE WALK READ BEFORE THE PRESS (Turmoil Redux TR04): where the marker
 * stands, where `printed` steps would take it — cut at the end of the track —
 * every step with what it pays, and the WHOLE influence now → after. Pure:
 * the printed track and the position, nothing mutated, nothing the client
 * has to compute.
 *
 * `basis` — a card that COUNTS its steps instead of printing them (TR42
 * Green Allegiance: «1 step per set of 5 TR over 20») hands the threshold
 * breakdown it counted `printed` from; it rides the model untouched, so the
 * composer, the chip and the inspector explain the number with the server's
 * own reading. A zero `printed` is legal here: the walk takes no step and
 * the breakdown is the whole answer.
 */
export function agendaWalkModel(player: IPlayer, printed: number, basis?: ResolutionCountMetricModel): AgendaWalkModel {
  const parliament = player.game.parliament;
  const from = parliament?.agendaOf(player) ?? 0;
  const current = parliament?.influence(player) ?? 0;
  const to = Math.min(PARLIAMENT_AGENDA_STEPS, from + printed);
  const steps: Array<AgendaWalkModel['steps'][number]> = [];
  for (let step = from + 1; step <= to; step++) {
    const printedStep = AGENDA_TRACK[step - 1];
    steps.push(printedStep.kind === 'influence' ? {to: step, kind: 'influence', level: printedStep.influence} : {to: step, kind: printedStep.kind});
  }
  return {
    from, to, printed, walked: to - from, steps,
    influence: {current, resulting: current + influenceAtAgenda(to) - influenceAtAgenda(from)},
    ...(basis === undefined ? {} : {basis: {...basis}}),
  };
}

/** The Agenda chip's note for a COUNTED walk (TR42) — why it is this long: «2 sets of 5 TR over 20». */
export const AGENDA_SETS_NOTE = '${0} set(s) of ${1} TR over ${2}';

/**
 * The walk's chips, in the order the steps pay: the track chip («1 → 3», a
 * cut noted as «end of the track»), then one chip per bonus — the TR chip is
 * the one the effect forecast reads the ruling Greens' «+2 M€» from, so it is
 * never folded into the track chip; the influence chip states the level the
 * walk sets.
 *
 * A COUNTED walk (TR42, `walk.basis`) notes the chip with its sets («★ 1 → 3 ·
 * 2 sets of 5 TR over 20») — unless the track's end cut it, when the cut is
 * the chip's news and the breakdown stays in the «next» row (one chip, one
 * note). A walk of ZERO counted steps draws NO chip at all: «★ 1 → 1» would
 * promise a stage nobody enters (PL-118) — the breakdown row says why.
 */
export function agendaWalkEffects(player: IPlayer, walk: AgendaWalkModel): Array<ActionEffect> {
  if (walk.printed <= 0) {
    return [];
  }
  const cut = walk.walked < walk.printed;
  const basis = walk.basis;
  const effects: Array<ActionEffect> = [{
    direction: 'gain', icon: AGENDA_TRACK_ICON, amount: walk.walked, current: walk.from, resulting: walk.to,
    ...(cut ? {note: 'end of the track'} : basis === undefined ? {} :
      {note: AGENDA_SETS_NOTE, noteParams: [String(basis.sets), String(basis.step), String(basis.over)]}),
  }];
  const trSteps = walk.steps.filter((step) => step.kind === 'tr').length;
  const cardSteps = walk.steps.filter((step) => step.kind === 'card').length;
  const influenceGain = walk.influence.resulting - walk.influence.current;
  for (const step of walk.steps) {
    if (step.kind === 'tr' && !effects.some((e) => e.icon === 'tr')) {
      effects.push(trGain(player, trSteps));
    } else if (step.kind === 'card' && !effects.some((e) => e.icon === 'cards')) {
      effects.push(drawGain(cardSteps));
    } else if (step.kind === 'influence' && influenceGain > 0 && !effects.some((e) => e.icon === INFLUENCE_ICON)) {
      effects.push({direction: 'gain', icon: INFLUENCE_ICON, amount: influenceGain, current: walk.influence.current, resulting: walk.influence.resulting});
    }
  }
  return effects;
}

/** The SHOW step of the walk (see `ActionPreviewStep` — `agendaWalk`). */
export function agendaWalkStep(walk: AgendaWalkModel): ActionPreviewStep {
  return {kind: 'agendaWalk', walk};
}

/** The note of the rally's vote chip (TR31) — WHERE the neutral delegates go: onto the resolutions, as votes. */
export const NEUTRAL_VOTES_NOTE = 'on resolutions';
/** …and of its support chip — into the parties' Popular Support areas. */
export const NEUTRAL_SUPPORT_NOTE = 'to Popular Support';

/**
 * THE RALLY'S CHIPS (Turmoil Redux TR31), in the plan's order: the neutral
 * delegates placed as VOTES (one chip, the count), the ones that landed in
 * the AREAS (one chip, the count), and the M€ the recount pays — the chip
 * the hosted step delivers from the recount's own counter, never the landing
 * scene (`heroRewardEffectsOf`). The per-party reading — which resolution,
 * before → after, the winner, each area's room and its named zero — is the
 * SHOW step's (`rallyStep`): a chip has no party on it, and a bare «+0»
 * would read as nothing happening where something was judged.
 */
export function rallyEffects(player: IPlayer, plan: NeutralRallyModel): Array<ActionEffect> {
  const effects: Array<ActionEffect> = [];
  const placed = plan.votes.filter((v) => v.placed).length;
  if (placed > 0) {
    effects.push({direction: 'gain', icon: NEUTRAL_DELEGATE_ICON, amount: placed, note: NEUTRAL_VOTES_NOTE});
  }
  const supported = plan.support.reduce((sum, s) => sum + s.gained, 0);
  if (supported > 0) {
    effects.push({direction: 'gain', icon: NEUTRAL_DELEGATE_ICON, amount: supported, note: NEUTRAL_SUPPORT_NOTE});
  }
  if (plan.megacredits > 0) {
    effects.push(stockGain(player, Resource.MEGACREDITS, plan.megacredits));
  }
  return effects;
}

/** The SHOW step of the rally (see `ActionPreviewStep` — `neutralRally`): the whole plan, for the composer's rows and the crumb's coming stage. */
export function rallyStep(plan: NeutralRallyModel): ActionPreviewStep {
  return {kind: 'neutralRally', rally: plan};
}

/**
 * «N of your delegates leave the RESERVE» — the chip of a delegate placed by an
 * effect (the reserve's `current → resulting`). Target-independent on purpose:
 * WHERE the delegate lands, and what that does to the chosen resolution and
 * its party, is read in the Parliament once a target exists.
 */
export function delegateFromReserve(player: IPlayer, amount: number): ActionEffect {
  const reserve = player.game.parliament?.reserve(player) ?? 0;
  return {direction: 'cost', icon: DELEGATE_ICON, amount, current: reserve, resulting: Math.max(0, reserve - amount), note: 'from the reserve'};
}

/**
 * A `warning` note: an effect that WILL BE SKIPPED for lack of a valid target —
 * e.g. "add 2 microbes to a card" with no microbe-holding card in play. Mirrors
 * the systemic warning the DECLARATIVE preview builder emits, so a BESPOKE
 * `addResourcesToAnyCard` (EcologyResearch, …) never silently drops the resource
 * without telling the player.
 *
 * `opts.resource` (the icon key) names the lost card-resource; `opts.skipped`
 * NAMES the effect itself (heading + a muted chip) so a card with SEVERAL effects
 * never leaves the player guessing WHICH one is lost — always pass it.
 */
/**
 * SOLO: an attack whose one target is the neutral opponent, and nothing a player can see changes (Sabotage without
 * Mons Insurance, Virus — their live path in solo asks nothing and moves nothing). The sheet SAYS it: a sheet with no
 * row read «the card effect will be applied after confirming» over a play that does nothing, and the audit filed the
 * card as a preview gap in every solo game it was played (the box's count on `b9254000a8`, game 2169: «no computable
 * preview for Sabotage»). Not for a solo STEAL — that one gains from the neutral opponent, and says so by its chips.
 */
export function soloNeutralTargetNote(): ActionPreviewStep {
  return {kind: 'note', noteKind: 'generic', text: 'Solo game: the neutral opponent is the target — nothing changes'};
}

export function warningNote(
  text: string | Message,
  opts?: {resource?: CardResource, skipped?: SkippedEffect},
): ActionPreviewStep {
  return {
    kind: 'note',
    noteKind: 'warning',
    text,
    resource: opts?.resource !== undefined ? cardResourceIcon(opts.resource) : undefined,
    skipped: opts?.skipped,
  };
}

/**
 * The card's own `maxoceans` warning, in its words (the client's WARNING_TEXT key — one i18n key): the preview's
 * named note when a declared ocean cannot be placed at all (nine stand — TR67), never a silently dropped step.
 */
export const OCEANS_MAXED_NOTE = 'Note: all oceans are already on the board.';

/** A copied prelude adds nothing to the card itself (Double Down's ruling — the live warning's own sentence). */
export const DOUBLE_DOWN_NO_RESOURCES_NOTE = 'A copied prelude adds no resources to the card itself.';

/**
 * PL-595 (T15 · CD): a card printing TWO oceans with ONE left on the board places one — the second is lost before
 * the press and is NAMED, never dropped silently. A plain sentence: the lost COUNT rides the skipped chip beside it
 * («Размещение океана +1» — the warning surfaces translate the note as a bare key, never with params).
 */
export const OCEANS_PARTLY_PLACED_NOTE = 'The oceans are almost full: not every ocean of this card will be placed.';

/** Identifies WHICH effect a `warning` note is about — see
 *  `ActionPreviewStep`'s `skipped`. */
export type SkippedEffect = {label: string | Message, effect?: ActionEffect};

/** The generic "no valid target" warning text — a target-selecting effect that
 *  hits nobody (every attackable opponent is out of the resource / can't be hit).
 *  A short, premium sentence the play/action modal shows in place of the missing
 *  picker. It says only THAT an effect is skipped — ALWAYS pair it with a
 *  `SkippedEffect` naming WHICH one. */
export const NO_TARGET_WARNING = 'No valid target — this effect is skipped.';

/** The i18n headings naming a skipped effect. Shared so the wording of "which
 *  effect is lost" is identical across every card that can skip the same kind of
 *  attack (and so a typo can't silently produce an untranslated heading). */
export const SKIPPED_LABEL = {
  removePlants: 'Remove plants from another player',
  removeResources: 'Remove resources from another player',
  stealResources: 'Steal resources from another player',
  reduceProduction: 'Reduce another player\'s production',
  removeAnimalsOrPlants: 'Remove animals or plants from another player',
  addToCard: 'Add resources to a card',
  // An ocean the board has no room for (nine stand, or fewer left than printed — TR67 / PL-595, T15 · CD).
  placeOcean: 'Placing an ocean tile',
  // A discard FOR something (Strategic Shift's «cards with a requirement for M€ and cards»): skipped when the hand
  // holds no candidate — named before the press (the preview) and after it (the record).
  discardCards: 'Discard cards from hand',
  // Named only AFTER the fact (their cause cannot be known before the commit):
  drawCards: 'Draw cards',
  repeatAction: 'Repeat a used action',
  pushBack: 'Push another player back on the Hydronetwork',
} as const;

/**
 * WHY a skipped effect could not apply — the short CAUSE the after-the-fact
 * record states (`effect-skipped`: the journal row, the notification line).
 * The preview's warning sentences speak of the future («… will not be
 * added») and stay as they are; a record of what already happened names the
 * cause alone.
 */
export const SKIP_REASON = {
  noHolder: 'No eligible card',
  noTarget: 'No valid target available',
  plantsProtected: 'Plants are protected',
  deckEmpty: 'The deck is empty',
  noActionToRepeat: 'No used action to repeat',
  noRequirementCard: 'No card with a requirement in hand',
  // Nine oceans stand: a card's ocean is skipped (`PlaceOceanTile` at the ceiling, P58 Project Eden's own step).
  oceansMaxed: 'All oceans are on the board',
  // The ceiling is not reached and no cell is free (`PlaceOceanTile` — the floor under `MarsBoard.seaKeepsItsCells`).
  noOceanSpace: 'No free ocean space on the board',
  // Cells are free, and each costs its seat more than it has (Ares — a neighbour's charge).
  noPayableOceanSpace: 'No ocean space you can pay for',
} as const;

/**
 * WHAT an ocean the board has no room for loses — ONE description for the preview's named skip (the declaration's
 * `OCEANS_MAXED_NOTE` / `OCEANS_PARTLY_PLACED_NOTE`) and for the live record `PlaceOceanTile` writes at the ceiling, so
 * the promise before the commit and the record after it read alike («Размещение океана +N»).
 */
export function skippedOcean(amount: number): SkippedEffect {
  return {label: SKIPPED_LABEL.placeOcean, effect: {direction: 'gain', icon: 'oceans', amount}};
}

/**
 * ONE OCEAN OF A CARD THAT DESCRIBES ITS OWN STEPS — promised only where the runtime will ask for it, as a declared one is
 * (`stepsForBehavior`): with every ocean on the board `PlaceOceanTile` skips, so the step is the NAMED skip. Aquifer
 * Pumping and Water Import From Europa promised the cell and its rating on a full board, took the money and paid neither.
 * Under a law that REPLACES the ocean (RX35) the printed unit is promised whole: the exit pass strikes it.
 */
export function oceanPlacementStep(player: IPlayer, opts: Parameters<typeof boardPlacementStep>[1] = {}): ActionPreviewStep {
  return player.game.canAddOcean() || divertedGate.divertsTerraforming(player) ?
    boardPlacementStep('ocean', {tileType: TileType.OCEAN, ...opts}) :
    warningNote(OCEANS_MAXED_NOTE, {skipped: skippedOcean(1)});
}

/**
 * WHAT an «add N <resource> to a card» loses when no card can hold it — ONE
 * description the preview's warning and the live record share, so the
 * promise before the commit and the record after it can never read apart.
 * Several kinds (or any) draw the generic resource icon.
 */
export function skippedAddToCard(resource: CardResource | ReadonlyArray<CardResource> | undefined, amount: number): SkippedEffect {
  const kinds = resource === undefined ? [] : typeof resource === 'string' ? [resource] : resource;
  const icon = kinds.length === 1 ? cardResourceIcon(kinds[0]) : 'resources';
  return {label: SKIPPED_LABEL.addToCard, effect: {direction: 'gain', icon, amount, note: 'to a card'}};
}

/** The warning text of an «add to any card» branch with no holder — the one `stepsForBehavior` prints for the same loss. */
export const NO_HOLDER_WARNING = 'No eligible card — this resource is not added.';

/**
 * WHAT a branch of an OPTIONAL `or` loses when it cannot run
 * (`OrBehavior.optional` — Ichtiology Grant's «2 animals or 4 microbes to ANY
 * card» with no holder of either kind): ONE description for the preview's
 * warning (the general branch of a choice with nothing executable) and for
 * the live record `Executor.execute` writes, so the promise before the
 * commit and the record after it read alike. The branch's own TITLE names
 * the effect («Add 2 animals to ANY card»); an «add to any card» branch
 * carries its chip, the holder warning and the holder reason, anything else
 * the generic target reason.
 */
export function skippedOrBranch(
  sub: TitledBehavior,
  count: (countable: Countable) => number,
): {reason: string, warning: string, resource?: CardResource, skipped: SkippedEffect} {
  const add = asArray(sub.addResourcesToAnyCard ?? [])[0];
  if (add !== undefined) {
    return {
      reason: SKIP_REASON.noHolder,
      warning: NO_HOLDER_WARNING,
      resource: soleCardResource(add.type),
      skipped: {label: sub.title, effect: skippedAddToCard(add.type, count(add.count)).effect},
    };
  }
  return {reason: SKIP_REASON.noTarget, warning: NO_TARGET_WARNING, skipped: {label: sub.title}};
}

/** The muted chip for a skipped attack on ANOTHER player's pool: it changes
 *  nobody's value, so there is no `current → resulting` — just the magnitude
 *  (`−4 plants`) the player would have taken. `scope: 'production'` marks a
 *  production attack (the note reads "production"). */
export function skippedAttackChip(icon: string, amount: number, scope?: 'production'): ActionEffect {
  return {direction: 'cost', icon, amount, note: scope === 'production' ? 'production' : undefined};
}

/**
 * A TARGET-picker step, OR — when the picker is absent — an honest "no valid
 * target" WARNING so the play/action modal is NEVER mute about a skipped attack
 * (the fork rule: a target-selecting card ALWAYS shows a pre-select OR a warning;
 * only tile placement is exempt). The attack preview builders
 * (`RemoveAnyPlants.previewOptions` / `StealResources.previewOptions` /
 * `DecreaseAnyProduction.previewSelectPlayer`) return `undefined` both in SOLO
 * mode (where the neutral-opponent nuance means a warning would mislead) and when
 * there is genuinely nobody to hit (a multiplayer opponent out of the resource, or
 * a lone MarsBot whose M€-supply proxy is 0). We only convert the ABSENT picker
 * into a warning OUTSIDE solo mode, so true-solo previews are unchanged and every
 * multiplayer / MarsBot no-target attack becomes explicit instead of blank.
 *
 * `skipped` NAMES the effect the missing picker belonged to (heading + muted
 * chip) — pass it always, so the warning is never an anonymous "some effect
 * won't happen" on a card that has several.
 */
export function targetStepOrWarning(
  player: IPlayer,
  step: ActionPreviewStep | undefined,
  warning: string | Message = NO_TARGET_WARNING,
  skipped?: SkippedEffect,
): ActionPreviewStep | undefined {
  if (step !== undefined) {
    return step;
  }
  if (player.game.isSoloMode()) {
    return undefined;
  }
  return warningNote(warning, {skipped});
}

/**
 * A "choose an amount" step (e.g. spend X floaters) — hosts the modern stepper.
 *
 * ALWAYS give the dial a DIRECTION hint, or the surface can only render a bare
 * number and the player dials blind (the fork rule: maximum information before
 * submit). Pick the one that matches what the dial COUNTS:
 *   - `conversion` — it counts the resource SPENT, and X of it becomes X×ratio of
 *     another (heat production → M€ production).
 *   - `result`     — it counts the resource SPENT, and each unit PRODUCES
 *     something else (spend X energy → draw X cards).
 *   - `cost`       — it counts what is RECEIVED, each unit PAID for out of
 *     another pool (Energy Market: 2 M€ per energy gained).
 * Guarded by the "no bare amount dial" case in `actionPreviewCoverage.spec.ts`.
 */
export function amountStep(
  title: string | Message,
  label: string,
  min: number,
  max: number,
  opts?: {icon?: string, unit?: string, maxByDefault?: boolean, conversion?: AmountConversionModel, result?: AmountResultModel, cost?: AmountCostModel},
): ActionPreviewStep {
  return {kind: 'input', input: amountInput(title, label, min, max, opts)};
}

/**
 * A `SelectAmount` model to use as a branch's `optionInput` — when the card's
 * `OrOptions` option IS a `SelectAmount` directly (e.g. TitanShuttles "remove X
 * floaters"). The modal hosts it and NESTS the chosen amount into the branch pick.
 */
export function amountInput(
  title: string | Message,
  label: string,
  min: number,
  max: number,
  opts?: {icon?: string, unit?: string, maxByDefault?: boolean, conversion?: AmountConversionModel, result?: AmountResultModel, cost?: AmountCostModel},
): PlayerInputModel {
  return new SelectAmount(title, label, min, max, opts?.maxByDefault ?? true,
    {icon: opts?.icon, unit: opts?.unit, conversion: opts?.conversion, result: opts?.result, cost: opts?.cost}).toModel();
}

/**
 * A `SelectCard` model to use as a branch's `optionInput` — when the card's
 * `OrOptions` option IS a `SelectCard` DIRECTLY (e.g. AsteroidRights / CometAiming
 * "add 1 asteroid to ANY card" when several candidate cards exist). The modal
 * hosts the target picker and NESTS the `{type:'card', cards}` response into the
 * branch pick (or, when this is the lone auto-resolved branch and the action
 * returns the bare `SelectCard`, submits it directly). Mirror the exact title /
 * label / candidate set the card's `action()` builds.
 */
export function cardInput(
  player: IPlayer,
  title: string | Message,
  label: string,
  cards: ReadonlyArray<ICard>,
  opts?: {
    showOwner?: boolean,
    /** Display mode (e.g. `SELF_REPLICATING_ROBOTS` to show the discounted cost). */
    played?: boolean | CardName.SELF_REPLICATING_ROBOTS,
    /** Relevant-but-unselectable candidates shown greyed with a reason — the
     *  premium picker's Available/Unavailable filter (e.g. Self-Replicating
     *  Robots hand cards WITHOUT a building/space tag). */
    disabled?: ReadonlyArray<{card: ICard, reason: string | Message}>,
    /** Selection bounds — mirror the card's live `SelectCard` (default 1/1). A
     *  `max > 1` marks a MULTI-select pick (e.g. Public Plans "reveal any number"). */
    min?: number,
    max?: number,
    /** Offer a "Select all / Deselect all" toggle (multi-select prompts). */
    showSelectAll?: boolean,
    /** The live prompt's DISCARD marker — see `selectCardStep`'s `discard`. */
    discard?: DiscardPromptMeta,
  },
): PlayerInputModel {
  const select = new SelectCard(title, label, cards, {
    showOwner: opts?.showOwner,
    played: opts?.played,
    disabled: opts?.disabled,
    min: opts?.min,
    max: opts?.max,
    showSelectAll: opts?.showSelectAll,
  });
  if (opts?.discard !== undefined) {
    select.markDiscardPrompt(opts.discard);
  }
  return select.toModel(player);
}

/** A `SelectCard` target picker as a STEP (the modal hosts it + captures the
 *  `{type:'card', cards}` response into the batch). Mirror the exact title /
 *  label / candidate set the card's `bespokePlay()` builds. */
export function selectCardStep(
  player: IPlayer,
  title: string | Message,
  label: string,
  cards: ReadonlyArray<ICard>,
  opts?: {
    showOwner?: boolean,
    disabled?: ReadonlyArray<{card: ICard, reason: string | Message}>,
    amount?: number,
    dedupeFromSteps?: ReadonlyArray<number>,
    /** What may still be chosen once an earlier step is answered (`ActionPreviewStep.candidatesAfter`). */
    candidatesAfter?: {step: number, byCard: Partial<Record<CardName, ReadonlyArray<CardName>>>},
    copyProductionBox?: boolean,
    /** Selection bounds (default 1/1). `max > 1` + `multiSelect` → a multi-select
     *  pick hosted in the КАРТЫ В РУКЕ overlay's multi mode (Public Plans). */
    min?: number,
    max?: number,
    showSelectAll?: boolean,
    multiSelect?: {countLabel: string | Message, revealGain?: {resource: string, amount: number}, drawPerCard?: number},
    /** The candidates are ACTIONS to perform again (ProjectInspection / Viron) —
     *  the modal renders them as premium action cards + opens the action confirm.
     *  See `ActionPreviewStep.repeatAction`. */
    repeatAction?: boolean,
    /**
     * THE ADDRESS of the live prompt this step answers, when the step model
     * alone cannot say it — a hand pick that the play asks as a DISCARD
     * (Sponsored Academies: the live `DiscardCards` carries the
     * `discardPrompt` marker, the preview's plain pick does not). Absent →
     * the exit pass stamps the step's own role with the card as its source.
     */
    for?: PreselectAddress,
    /**
     * The live prompt's own DISCARD marker, when the step pre-collects a discard (the SAME meta the card's
     * `DiscardCards` builds): the console's hand album wears the discard's skin off it — copy, verb, what the discard
     * buys — exactly as on the live prompt. The owner's rule (2026-10-13): a card from the hand is chosen IN the hand,
     * and the pick reads the same before the press as after it.
     */
    discard?: DiscardPromptMeta,
  },
): ActionPreviewStep {
  // `amount` (the resource count added to the chosen card) drives the picker's
  // per-candidate "N → N+amount" impact preview. `dedupeFromSteps` removes cards
  // already chosen in those earlier steps (no-duplicate across linked picks).
  // `copyProductionBox` flags a copy-the-production step (Cyberia / RoboticWorkforce):
  // we precompute, per candidate, the production it would copy (AUTHORITATIVELY,
  // server-side) so the modal can fold the chosen card's production into the RESULT.
  let copyProductionBox: Partial<Record<CardName, Units>> | undefined;
  if (opts?.copyProductionBox === true) {
    copyProductionBox = {};
    for (const c of cards) {
      const units = copiedProductionUnits(player, c);
      if (units !== undefined) {
        copyProductionBox[c.name] = units;
      }
    }
  }
  const vpBox = targetVictoryPoints(player, cards, opts?.amount);
  const gained = gainedByPick(cards, opts);
  const input = cardInput(player, title, label, cards, {
    showOwner: opts?.showOwner,
    disabled: opts?.disabled,
    min: opts?.min,
    max: opts?.max,
    showSelectAll: opts?.showSelectAll,
    discard: opts?.discard,
  });
  return {
    kind: 'input',
    input: gained.byCard === undefined ? input : {...(input as SelectCardModel), resourceGainPrompt: {
      amount: opts?.amount,
      cardResourceByCard: gained.byCard,
      ...(vpBox !== undefined ? {vpBox} : {}),
    }},
    ...(gained.kind !== undefined ? {cardResource: gained.kind} : {}),
    amount: opts?.amount,
    dedupeFromSteps: opts?.dedupeFromSteps,
    ...(opts?.candidatesAfter !== undefined ? {candidatesAfter: opts.candidatesAfter} : {}),
    copyProductionBox,
    // AUTOMATIC, never opt-in: a step that moves a card resource ALWAYS knows
    // what that does to the card's victory points, so every card in this family
    // gets the reading for free — and none of them can forget to ask for it.
    vpBox,
    multiSelect: opts?.multiSelect,
    repeatAction: opts?.repeatAction,
    ...(opts?.for !== undefined ? {for: opts.for} : {}),
  };
}

/**
 * WHAT A GAINING PICK PUTS ON THE CHOSEN CARD — automatic like `vpBox`, never a caller's to remember. A step that said
 * «+3» and not «of what» left the console to guess: Air-Scrapping Expedition's floaters were promised to no card and
 * ticked unseen (the Autopilot of 2026-12-26, game 305000), and a pick over two kinds (Freyja Biodomes: microbes or
 * animals) was promised to nobody at all. One kind among the candidates → the step's own `cardResource`; several → the
 * marker's per-card map, the form the live «any resource» prompts carry. A copied production and a repeated action are
 * picks of another matter, and a removal states its price in the branch's own chip.
 */
function gainedByPick(cards: ReadonlyArray<ICard>, opts: {amount?: number, copyProductionBox?: boolean, repeatAction?: boolean} | undefined): {
  kind?: string, byCard?: Partial<Record<CardName, string>>,
} {
  if ((opts?.amount ?? 0) <= 0 || opts?.copyProductionBox === true || opts?.repeatAction === true) {
    return {};
  }
  const byCard = holderResourceIcons(cards);
  const kinds = new Set(Object.values(byCard));
  if (kinds.size === 0) {
    return {};
  }
  return kinds.size === 1 ? {kind: [...kinds][0]} : {byCard};
}

/**
 * The per-candidate VP reading a resource delta implies — `before → after`.
 *
 * Shared by the two shapes a card target takes: a pre-collected STEP (which
 * carries its own `amount` and gets this automatically above) and a branch
 * OPTION (`optionInput`, whose delta lives in the branch's effects — those
 * cards pass the delta here from their own hook, beside the effect that states
 * it). Returns `undefined` when NOTHING in the candidate set has a
 * resource-driven VP, so the field stays absent rather than shipping an empty
 * map on every card pick in the game.
 *
 * OWNER-AWARE. A picker may span tableaux (Predators / Ants take a resource
 * from ANY card), so each candidate's rule is evaluated through ITS OWNER's
 * `Counter` — «1 ПО за каждую метку Юпитера» read against the actor's tableau
 * would report a number that is simply false — and a foreign card carries the
 * owner so the client can say WHOSE points move.
 *
 * A card whose points RESPOND to the resource is reported even when the value
 * does not move: choosing between «1 ПО за каждую фишку» and «1 ПО за каждые
 * две, и там чётное число» is precisely the comparison this exists for, and
 * silence would make the second look like the first.
 */
export function targetVictoryPoints(
  player: IPlayer,
  cards: ReadonlyArray<ICard>,
  delta: number | undefined,
): Partial<Record<CardName, VictoryPointsDelta>> | undefined {
  if (delta === undefined || delta === 0) {
    return undefined;
  }
  let box: Partial<Record<CardName, VictoryPointsDelta>> | undefined;
  for (const c of cards) {
    const vp = targetVictoryPointsOf(player, c, delta);
    if (vp !== undefined) {
      box = box ?? {};
      box[c.name] = vp;
    }
  }
  return box;
}

/** ONE candidate's VP reading for `delta` — through ITS OWNER's counter, the owner named when it is not the actor. */
function targetVictoryPointsOf(player: IPlayer, card: ICard, delta: number): VictoryPointsDelta | undefined {
  // A card BEING PLAYED is on no tableau yet (Jovian Lanterns targets itself),
  // and an SRR-hosted card is unplayed — both are the actor's own.
  const owner = player.game.getCardPlayerOrUndefined(card.name) ?? player;
  const vp = resourceVictoryPoints(owner, card, delta);
  if (vp === undefined) {
    return undefined;
  }
  return owner.id === player.id ? vp : {...vp, owner: {color: owner.color, name: owner.name}};
}

/**
 * The per-candidate VP reading of EVERY amount a DISTRIBUTION could put on it
 * — k = 1…`max`, index k − 1 — for the shared distribution step
 * (`AddResourcesToCards`). The SAME machine as {@link targetVictoryPoints},
 * read once per k because a stepped rule («1 VP per 2 floaters») makes the
 * delta of one amount say nothing about another, and the client may derive
 * no rule of its own. A card whose points never respond is absent.
 */
export function distributionVictoryPoints(
  player: IPlayer,
  cards: ReadonlyArray<ICard>,
  max: number,
): Partial<Record<CardName, ReadonlyArray<VictoryPointsDelta>>> | undefined {
  if (max <= 0) {
    return undefined;
  }
  let box: Partial<Record<CardName, ReadonlyArray<VictoryPointsDelta>>> | undefined;
  for (const c of cards) {
    const table: Array<VictoryPointsDelta> = [];
    for (let k = 1; k <= max; k++) {
      const vp = targetVictoryPointsOf(player, c, k);
      if (vp === undefined) {
        break;
      }
      table.push(vp);
    }
    if (table.length === max) {
      box = box ?? {};
      box[c.name] = table;
    }
  }
  return box;
}

/** A single-target `SelectPlayer` as a STEP (the modal hosts the premium
 *  owner-aware picker + captures `{type:'player', player}`). Mirror the exact
 *  candidate set / icon / scope the card's `bespokePlay()` builds. */
export function selectPlayerStep(
  players: ReadonlyArray<IPlayer>,
  title: string | Message,
  buttonLabel: string,
  options?: {icon?: string, amount?: number, scope?: 'stock' | 'production', disabled?: ReadonlyArray<{player: IPlayer, reason: string | Message}>},
): ActionPreviewStep {
  return {kind: 'input', input: new SelectPlayer(players, title, buttonLabel, options).toModel()};
}

/**
 * The READ-ONLY step of a play that hits the OTHER SEATS without a choice (P59 Recession — `TableImpactStep`): every
 * seat a row of the server's own `current → resulting`, a spared part named on its row. No rows → no step (a table
 * with nobody to hit says so through its own note — the card's).
 */
export function tableImpactStep(title: string | Message, rows: ReadonlyArray<TableImpactRow>): ActionPreviewStep | undefined {
  return rows.length === 0 ? undefined : {kind: 'tableImpact', title, rows};
}

/** One declared branch of a bespoke `or` action. */
export type BranchSpec = {
  available: boolean;
  title: string | Message;
  effects?: ReadonlyArray<ActionEffect>;
  // Accepts the `actionReason.*` builders (an UnplayableReason) directly, or a
  // plain string / Message; `orBranches` keeps just the message for display.
  unavailableReason?: string | Message | UnplayableReason;
  /** The branch's `OrOptions` option is THIS direct input (a SelectAmount /
   *  SelectCard, NOT a SelectOption) — its response nests into the branch pick. */
  optionInput?: PlayerInputModel;
  /** Interactive steps (a target picker, etc.) — only used when available.
   *  `undefined` entries (an auto-resolved step) are dropped. */
  steps?: ReadonlyArray<ActionPreviewStep | undefined>;
  /** Ordinal of the printed render node for this branch (defaults to its position). */
  renderKey?: string;
  /**
   * The per-candidate VP a branch-level card target would move, from
   * `targetVictoryPoints(player, cards, delta)`.
   *
   * This family puts the target on the BRANCH (`optionInput`), so there is no
   * step to compute it automatically from — the card states its delta once,
   * beside the effect that already declares it.
   */
  vpBox?: Partial<Record<CardName, {from: number, to: number}>>;
};

function reasonMessage(r: string | Message | UnplayableReason | undefined): string | Message | undefined {
  if (r === undefined || typeof r === 'string') {
    return r;
  }
  // UnplayableReason carries a `type`; a Message carries `data`.
  return 'type' in r ? r.message : r;
}

function reasonParams(r: string | Message | UnplayableReason | undefined): ReadonlyArray<string> | undefined {
  return r !== undefined && typeof r !== 'string' && 'type' in r ? r.params : undefined;
}

/**
 * The TAG a refusal is about — carried structurally so the surface can NAME it
 * («не хватает метки: Здание») and draw its icon, instead of the player being
 * told only that a tag is missing. Never a param: a tag NAME is a translation,
 * and the server would have had to word it in its own language.
 */
function reasonTag(r: string | Message | UnplayableReason | undefined): Tag | undefined {
  return r !== undefined && typeof r !== 'string' && 'type' in r ? r.tag : undefined;
}

function definedSteps(steps: ReadonlyArray<ActionPreviewStep | undefined> | undefined): ReadonlyArray<ActionPreviewStep> {
  return (steps ?? []).filter((s): s is ActionPreviewStep => s !== undefined);
}

/*
 * Thin, stable builders for a BESPOKE action card's read-only preview (the
 * `ICard.actionPreview` hook). The hook lives IN the card file next to
 * `action()`/`canAct()` ON PURPOSE — same rationale as `actionReasons.ts`: when
 * a card's action logic changes (a refactor or an upstream merge) the preview is
 * in the same diff, so it can't silently drift. These builders only standardise
 * the COMMON preview shapes so the hook stays a one-liner; the per-card CHOICE
 * (which builder) is expressed in the card file. Consumed by
 * `src/server/models/actionPreview.ts`. NOTHING here mutates game state.
 */

type ActionCard = ICard & IActionCard;

function base(card: ICard) {
  return {
    card: card.name,
    isCorporation: card.type === CardType.CORPORATION,
    cardResource: card.resourceType !== undefined ? {type: card.resourceType, count: card.resourceCount} : undefined,
  };
}

/**
 * A single confirm-only branch with the given steps. `available` defaults to the
 * card's own `canAct`. Use for a bespoke action that presents at most one linear
 * choice after activation. `opts.reveal` marks a REVEAL / deck-check action so the
 * modal shows the premium reveal slot (SearchForLife / AsteroidDeflectionSystem).
 */
export function singleBranch(
  card: ActionCard,
  player: IPlayer,
  steps: ReadonlyArray<ActionPreviewStep> = [],
  effects: ReadonlyArray<ActionEffect> = [],
  opts: {reveal?: ActionRevealDescriptor, revealSplit?: ActionRevealSplitDescriptor, revealVerdict?: ActionRevealVerdictDescriptor, unavailableReason?: string | Message | UnplayableReason, colonyBonuses?: AllColonyBonusesModel} = {},
): ActionPreview {
  const available = card.canAct(player);
  // A blocked branch ALWAYS names its blocker. `opts.unavailableReason` wins when
  // the hook wants a branch-specific wording; otherwise fall back to the card's
  // own co-located `actionUnavailableReason` — the same fallback the `dynamic`
  // path in `models/actionPreview.ts` already makes. Doing it HERE instead of at
  // each call site is the point: 18 callers had a hook and simply never threaded
  // it, so their branch reached the client blank and the repeat picker / confirm
  // modal (which deliberately ignore the card-level reasons) printed «Сейчас
  // недоступно» or nothing at all. A future card cannot forget this.
  const reason = available ? undefined : (opts.unavailableReason ?? card.actionUnavailableReason?.(player));
  const branch: ActionPreviewBranch = {
    index: -1,
    title: '',
    available,
    unavailableReason: reasonMessage(reason),
    unavailableReasonParams: reasonParams(reason),
    unavailableReasonTag: reasonTag(reason),
    renderKeys: [],
    effects,
    steps: available ? steps : [],
    reveal: opts.reveal,
    ...(opts.revealSplit !== undefined ? {revealSplit: opts.revealSplit} : {}),
    ...(opts.revealVerdict !== undefined ? {revealVerdict: opts.revealVerdict} : {}),
    ...(opts.colonyBonuses !== undefined ? {colonyBonuses: opts.colonyBonuses} : {}),
  };
  return {...base(card), kind: 'bespoke', branches: [branch]};
}

/**
 * A single-branch PLAY preview (the on-play behavior is ONE branch, no pick) for
 * a bespoke `bespokePlay` card's `cardPlayPreview` hook. AUTO-includes the card's
 * declarative `behavior` effect chips (so the hook only declares the BESPOKE
 * extras on top — the venus/temperature/production the behavior already raises),
 * then the explicit `extraEffects` and `steps`. `available` is always true — the
 * route only previews cards already in `getPlayableCards()`. A `undefined` step
 * (an auto-resolved / no-candidate choice) is dropped, exactly like the live play.
 *
 * `opts.extrasFirst` puts the bespoke extras BEFORE the behavior's chips. The
 * composer reads the chips in list order, and a card whose bespoke half is
 * PRINTED first (Moss «lose 1 plant», X87 Shipment to Earth «lose 3 plants and
 * 3 steel» — a loss that runs in `bespokePlayBefore`, ahead of the behavior)
 * must read in its printed order, not the builder's. ONE option here, never a
 * hand-assembled branch at the hook: every consumer of the chips (the reward
 * extraction, the rail rule, the forecast's grants) is order-agnostic, so only
 * the reading changes.
 */
export function playPreview(
  card: ICard,
  player: IPlayer,
  extraEffects: ReadonlyArray<ActionEffect> = [],
  steps: ReadonlyArray<ActionPreviewStep | undefined> = [],
  opts: {mergeCardSteps?: {min: number, title?: string | Message, emptyWarning?: string | Message}, colonyBonuses?: AllColonyBonusesModel, extrasFirst?: boolean, passes?: boolean} = {},
): ActionPreview {
  const behaviorEffects = card.behavior !== undefined ? effectsForBehavior(player, card, card.behavior) : [];
  const branch: ActionPreviewBranch = {
    index: -1,
    title: '',
    available: true,
    renderKeys: [],
    effects: opts.extrasFirst === true ? [...extraEffects, ...behaviorEffects] : [...behaviorEffects, ...extraEffects],
    steps: definedSteps(steps),
    mergeCardSteps: opts.mergeCardSteps,
    ...(opts.colonyBonuses !== undefined ? {colonyBonuses: opts.colonyBonuses} : {}),
  };
  return {...base(card), kind: 'bespoke', branches: [branch], ...(opts.passes === true ? {passes: true} : {})};
}

/**
 * A bespoke on-play PLACEMENT preview: the card's declarative `behavior` chips (if
 * any) auto-included, PLUS an honest "after confirming, you'll place it on the
 * board" NOTE — so the play modal is NEVER mute about the board interaction that
 * follows confirming. Use for a bespoke `bespokePlay` card whose on-play effect is
 * (or includes) a board tile / ocean / city / greenery / colony placement that the
 * generic `behavior.tile` walker CAN'T see (the note is auto-derived for DECLARATIVE
 * placement, but a bespoke `SelectSpace`/`SelectColony` produces no `behavior.tile`
 * so it needs this hook). Mirrors the declarative placement note on both surfaces.
 * `opts.steps` (e.g. an attack picker that ALSO fires) come before the note.
 *
 * **Pass `opts.tile` (the `TileType`) whenever a tile is actually placed** — that
 * is what makes the preview NAME it. `opts.constraint` carries a short extra
 * restriction ("next to a city") the tile name alone doesn't imply. `opts.text`
 * stays for the few board steps that place NO tile (Land Claim reserves a space,
 * Mars Nomads moves a marker) — prose is the honest answer there, and it must
 * not be used to smuggle in a tile name. (Kaguya Tech converts a greenery but
 * DOES place a city, so it takes the structured step + `staged` like everyone.)
 */
export function placementPreview(
  card: ICard,
  player: IPlayer,
  opts: {
    kind?: 'board' | 'colony',
    tile?: TileType,
    count?: number,
    constraint?: string | Message,
    text?: string | Message,
    effects?: ReadonlyArray<ActionEffect>,
    steps?: ReadonlyArray<ActionPreviewStep | undefined>,
    /**
     * STAGED PLAY (docs/TILE_PLAY_STAGED_COMMIT.md): make this bespoke card's
     * Mars placement the play's LAST REVERSIBLE STEP. The hook passes the
     * card's OWN target derivation — the SAME method its `bespokePlay` feeds
     * to `PlaceTile`/`createMarsSelectSpace` — as a function of the affordability
     * plan, because at preview time the card is NOT paid yet and the derivation
     * must fold the card's cost in (the bespoke `getAvailableSpaces(player,
     * canAffordOptions)` methods already accept it for `bespokeCanPlay`).
     * Ignored for `kind: 'colony'` and for a prose (`text`) step.
     * Parity with the live prompt is guarded by
     * tests/boards/stagedPlacementParity.spec.ts.
     */
    staged?: {
      /** The live prompt's own title, when the card sets one (mirror it);
       *  defaults to the generic «Select space for ${card} tile». */
      title?: string | Message,
      spaces: (canAffordOptions: CanAffordOptions | undefined) => ReadonlyArray<Space>,
      /** The terrain kind the runtime prompt declares (generic per-cell reasons). */
      placementType?: PlacementType,
      /** The card's own per-cell reasoner — same one `bespokePlay` passes. */
      reasoner?: (space: Space) => PlacementIllegalReason | undefined,
      hideExistingTile?: boolean,
      /** Reserved on-grid cell (Noctis City): confirm-only, no space tail. */
      fixed?: boolean,
      /**
       * A MOVE (Turmoil Redux TR14 Re-settlement — a city of the player's own;
       * TR39 Canyon Carving — any plain ocean): the play lifts a tile and
       * lands it on an adjacent cell — the staged pick is TWO cells of one
       * decision. The hook passes the SAME offer the live step builds
       * (`MoveTile.offer` → the rule's own set, `boards/cityMove.ts` /
       * `boards/oceanMove.ts`) as a function of the unpaid card's
       * affordability plan; `spaces` must be that offer's destinations and
       * `placementType` the rule's own kind (`'city-move'` / `'ocean-move'`).
       * The staged model then carries the `tileMove` marker and declares
       * `placementEffect: 'move'`, exactly as the live prompt does.
       */
      move?: (canAffordOptions: CanAffordOptions | undefined) => TileMoveOffer,
      /** The live prompt's `printedBonusMultiplier` (P74 Frontier Town: 3) — the SAME number `bespokePlay` passes. */
      printedBonusMultiplier?: number,
    },
  } = {},
): ActionPreview {
  const kind = opts.kind ?? 'board';
  // PROSE is reserved for a board step that places NO tile (reserve a space,
  // move a marker, convert an existing tile) — everything else goes through the
  // structured placement step so one presenter owns the wording.
  const last = opts.text !== undefined ?
    noteStep(kind, opts.text) :
    // A MOVE names itself on the step by its rule's kind (`'city-move'` / `'ocean-move'`): the «ДАЛЕЕ» row then says
    // «move your city» / «move an ocean tile», never «place a … tile».
    boardPlacementStep(kind === 'colony' ? 'colony' : opts.staged?.move !== undefined ? (opts.staged.placementType ?? 'city-move') : placementTypeOf(opts.tile), {
      tileType: opts.tile,
      count: opts.count,
      constraint: opts.constraint,
    });
  if (opts.staged !== undefined && last.kind === 'boardPlacement' && kind !== 'colony') {
    const canAffordOptions = isIProjectCard(card) && card.type !== CardType.PRELUDE ?
      player.affordOptionsForCard(card) : undefined;
    const staged = stagedMarsSelectSpace(player, {
      title: opts.staged.title ?? message('Select space for ${0} tile', (b) => b.cardName(card.name)),
      spaces: opts.staged.spaces(canAffordOptions),
      on: opts.staged.placementType,
      tileType: opts.tile,
      sourceCard: card.name,
      customReasoner: opts.staged.reasoner,
      hideExistingTile: opts.staged.hideExistingTile,
      fixed: opts.staged.fixed,
      canAffordOptions,
      printedBonusMultiplier: opts.staged.printedBonusMultiplier,
      ...(opts.staged.move !== undefined ? {tileMove: opts.staged.move(canAffordOptions), placementEffect: 'move' as const} : {}),
    });
    if (staged !== undefined) {
      last.staged = staged;
    }
  }
  return playPreview(card, player, opts.effects ?? [], [...(opts.steps ?? []), last]);
}

/** The legacy informational `placementType` for a tile — kept in sync with what
 *  the declarative walker emits so both surfaces read the same vocabulary. */
function placementTypeOf(tile: TileType | undefined): string {
  switch (tile) {
  case TileType.OCEAN: return 'ocean';
  case TileType.CITY: return 'city';
  case TileType.GREENERY: return 'greenery';
  default: return 'land';
  }
}

/**
 * A corporation's MANDATORY first-action preview (the co-located
 * `ICorporationCard.firstActionPreview` hook — the first-action analog of
 * `cardPlayPreview`). ONE always-available confirm branch: the action is
 * mandatory, so there is no availability gate. Unlike `playPreview` it does
 * NOT auto-include the corp's on-play `behavior` chips — those were the
 * corporation's PLAY reward (already granted when it was played), not the
 * first action's result. Follow-ups the modal can't pre-collect get a
 * `noteStep`/`boardPlacementStep` so the confirm is never mute about what
 * comes next.
 */
export function firstActionBranch(
  card: ICard,
  effects: ReadonlyArray<ActionEffect> = [],
  steps: ReadonlyArray<ActionPreviewStep | undefined> = [],
): ActionPreview {
  return {
    ...base(card),
    kind: 'bespoke',
    branches: [{index: -1, title: '', available: true, renderKeys: [], effects, steps: definedSteps(steps)}],
  };
}

/**
 * The escape hatch for actions that resist a static description (Viron copies
 * another player's used action; SelfReplicatingRobots, etc.): a single
 * confirm-only branch with NO steps. The action's own prompts ride the existing
 * follow-up routing after submit. Honest — the modal shows no false promise.
 */
export function dynamic(card: ActionCard, player: IPlayer): ActionPreview {
  const available = card.canAct(player);
  // Even the escape hatch explains a refusal — same co-located hook, same
  // fallback as `singleBranch` and `models/actionPreview.ts`.
  const reason = available ? undefined : card.actionUnavailableReason?.(player);
  return {...base(card), kind: 'dynamic', branches: [{
    index: -1,
    title: '',
    available,
    unavailableReason: reasonMessage(reason),
    unavailableReasonParams: reasonParams(reason),
    unavailableReasonTag: reasonTag(reason),
    renderKeys: [], effects: [], steps: [],
  }]};
}

/**
 * Build a MULTI-BRANCH bespoke preview from explicitly declared branches. The
 * hook lists the branches in the SAME order the card's `action()` pushes its
 * `SelectOption`s; this assigns each AVAILABLE branch its runtime `OrOptions`
 * index in that order. Most bespoke `or` actions auto-resolve a lone executable
 * option (`if (opts.length === 1) return opts[0].cb()`), so a single available
 * branch gets index `-1` (no branch pick) — pass `autoResolveSingle: false` for
 * the rare card that always shows the OrOptions. Unavailable branches are shown
 * (disabled, with their reason + chips) but never submitted (index `-1`).
 */
export function orBranches(
  card: ICard,
  specs: ReadonlyArray<BranchSpec>,
  options?: {autoResolveSingle?: boolean},
): ActionPreview {
  const autoResolveSingle = options?.autoResolveSingle ?? true;
  const availableCount = specs.filter((s) => s.available).length;
  const autoResolve = autoResolveSingle && availableCount === 1;
  let runtimeIdx = 0;
  const branches: Array<ActionPreviewBranch> = specs.map((s, i) => {
    const index = (s.available && !autoResolve) ? runtimeIdx : -1;
    if (s.available) {
      runtimeIdx++;
    }
    return {
      index,
      title: s.title,
      available: s.available,
      unavailableReason: s.available ? undefined : reasonMessage(s.unavailableReason),
      unavailableReasonParams: s.available ? undefined : reasonParams(s.unavailableReason),
      unavailableReasonTag: s.available ? undefined : reasonTag(s.unavailableReason),
      renderKeys: [s.renderKey ?? String(i)],
      effects: s.effects ?? [],
      optionInput: s.available ? s.optionInput : undefined,
      vpBox: s.available ? s.vpBox : undefined,
      steps: s.available ? definedSteps(s.steps) : [],
    };
  });
  return {...base(card), kind: 'bespoke', branches};
}

/**
 * Host a read-only-built top-level `OrOptions` (an on-play CHOICE the card's
 * `bespokePlay` builds — e.g. an attack's "remove X from player A / Y from
 * player B / skip", or a "raise temperature OR venus" pick) as a STEP. The modal
 * renders it with the SAME premium `ModernOptionPicker` the live follow-up uses
 * (rich player-target cards, current→resulting previews, disabled targets, the
 * skip option, and nested player/card picks), and the chosen `{type:'or', index,
 * response}` is collected into the batch — byte-identical to the live OrOptions.
 *
 * The card MUST build the OrOptions via a SIDE-EFFECT-FREE method (the per-option
 * mutations live in `andThen`), shared with `bespokePlay`, so the preview and the
 * live prompt can't drift. Handles every OrOptions shape (flat SelectOptions AND
 * options that nest a SelectPlayer/SelectCard), unlike a flat branch mapping.
 */
export function orOptionsStep(player: IPlayer, orOptions: OrOptions): ActionPreviewStep {
  return {kind: 'input', input: orOptions.toModel(player)};
}

/** Wrap a pre-built input model (e.g. a deferred action's read-only
 *  `previewSelect*` output) as a step, or `undefined` when there's no model
 *  (the live path auto-resolves / offers no choice → no step). `amount` is the
 *  signed resource delta for a target step's `current → resulting` preview. */
export function inputStep(
  model: PlayerInputModel | undefined,
  amount?: number,
  /**
   * The CARD candidates this picker offers — supply them whenever the target is
   * a card, and the per-candidate VP reading comes with it. Taking a resource
   * OFF a scoring card lowers its points exactly as adding raises them, and that
   * is often the whole choice ("spend the floater from which card?"). Omit for a
   * player / production target, where there is no card VP to read.
   */
  vpTargets?: {player: IPlayer, cards: ReadonlyArray<ICard>},
): ActionPreviewStep | undefined {
  return model !== undefined ? {
    kind: 'input',
    input: model,
    amount,
    vpBox: vpTargets !== undefined ? targetVictoryPoints(vpTargets.player, vpTargets.cards, amount) : undefined,
  } : undefined;
}

/**
 * "Remove 1 `resource` from any card, then add it to this card" (Predators,
 * Ants). The target picker (a `SelectCard` over every card holding the resource,
 * with disabled twins) is hosted in the modal. Per the fork's no-autoselect
 * principle (`autoselect: false`) the picker ALWAYS shows — EVEN for a single
 * candidate — so the player always SEES which card the resource is taken from;
 * the live `action()` mirrors this with `autoselect: false`.
 */
export function removeAddCardResource(player: IPlayer, card: ActionCard, resource: CardResource): ActionPreview {
  // `previewRemovalModel` (NOT `previewSelectCard`) so a MarsBot card-resource
  // target is pre-collected too — the model is the SAME OrOptions the live action
  // builds, so the confirm-modal response replays byte-for-byte.
  // ONE removal, asked twice: the picker's candidates and the set the VP reading
  // is computed over are then the same set by construction.
  const removal = new RemoveResourcesFromCard(player, resource, 1, {log: true, autoselect: false});
  const model = removal.previewRemovalModel();
  // THE WHOLE DECISION: this picker spans OTHER players' tableaux, and taking the
  // resource off a card that scores per resource costs its OWNER points. Which
  // opponent card to hit — one that scores per resource over one that doesn't,
  // and one that scores per EACH over one that scores per two — is the choice,
  // and it is unreadable from the card faces alone. The delta is −1 (the resource
  // LEAVES the target); the +1 that lands on this card is constant across
  // candidates and is already stated as the effect below.
  const steps: ReadonlyArray<ActionPreviewStep> = model !== undefined ?
    [{
      kind: 'input',
      input: model,
      amount: -1,
      // `cardResource` NAMES what the -1 moves. Without it the picker's per-card
      // reading falls back to a generic «resource» badge and the `4 → 3` impact
      // is dropped entirely — on a removal that is the whole decision.
      cardResource: cardResourceIcon(resource),
      vpBox: targetVictoryPoints(player, removal.previewTargetCards(), -1),
    }] :
    [];
  // The gain: the removed resource lands on THIS card (current → resulting). The
  // cost — which card it's taken from — is the picker step above.
  const gain: ActionEffect = {
    direction: 'gain',
    icon: cardResourceIcon(resource),
    amount: 1,
    current: card.resourceCount,
    resulting: card.resourceCount + 1,
    note: 'on this card',
  };
  // …and what that resource is WORTH here. This half is CONSTANT across
  // candidates, so it belongs with the effects and not in the per-candidate rail
  // — a value that never changes, restated on every focus move, is what stops a
  // status line being glanceable. Stated even when it does not move: Ants score
  // 1 VP per TWO microbes, so whether this particular one pays is exactly the
  // thing the player cannot read off the card — and a resource that lands short of the next point is still a
  // resource on the card (never «no effect»): the chip says so in a neutral note (`victoryPointsReading`).
  const selfVp = victoryPointsReading(player, card, 1);
  const effects: ReadonlyArray<ActionEffect> = selfVp === undefined ? [gain] : [gain, selfVp];
  return singleBranch(card, player, steps, effects);
}

/**
 * What `delta` resources on `card` do to its points, as a chip: `from → to`, and — when the count lands SHORT of the
 * next point — a NEUTRAL note saying so and how many more buy it («ПО пока не изменятся · до следующего ещё 1»).
 * The resource still lands: a threshold not reached is a fact about the score, never a wasted action (the owner's
 * decision of 2026-10-15). `undefined` when the card's points do not read its resources.
 */
export function victoryPointsReading(player: IPlayer, card: ICard, delta: number): ActionEffect | undefined {
  const vp = resourceVictoryPoints(player, card, delta);
  if (vp === undefined) {
    return undefined;
  }
  const effect: ActionEffect = {direction: 'gain', icon: 'vp', amount: vp.to - vp.from, current: vp.from, resulting: vp.to};
  if (vp.to !== vp.from || delta <= 0) {
    return effect;
  }
  const toNext = resourcesToNextVictoryPoint(player, card, delta);
  return toNext !== undefined ?
    {...effect, note: VP_NOT_YET_NOTE, noteParams: [String(toNext)]} :
    {...effect, note: VP_UNCHANGED_NOTE, noteParams: []};
}

/** The neutral notes of a VP reading that does not move (English is the i18n key). */
export const VP_NOT_YET_NOTE = 'No new VP yet · ${0} more for the next';
export const VP_UNCHANGED_NOTE = 'VP unchanged';
