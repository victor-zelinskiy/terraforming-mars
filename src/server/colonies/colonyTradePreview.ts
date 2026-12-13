import {roleOf} from '../../common/inputs/preselectAddress';
import {CardName} from '../../common/cards/CardName';
import {ColonyBenefit} from '../../common/colonies/ColonyBenefit';
import {buildBenefitAt, tradeBenefitAt, tradeFixedIncome, colonyCardResources, ColonyMetadata} from '../../common/colonies/ColonyMetadata';
import {Resource} from '../../common/Resource';
import {ActionEffect} from '../../common/models/ActionPreviewModel';
import {GlobalParameter} from '../../common/GlobalParameter';
import {Tag} from '../../common/cards/Tag';
import {CardResource} from '../../common/CardResource';
import {
  ColonyTradeFollowUpModel,
  ColonyTradeFollowUpRole,
  ColonyTradeNoteKind,
  ColonyTradePreviewModel,
  FleetDockPreviewModel,
  TradePaymentPreviewModel,
} from '../../common/models/ColonyTradePreviewModel';
import {FleetDockCard, fleetDockBlockedReason, fleetDockRewardTarget} from './FleetDock';
import {reactorGainsOf, TradeContext, tradeReactorFacts} from './tradePerformed';
import {AddResourcesToCard} from '../deferredActions/AddResourcesToCard';
import {cardResourceGain, distributionVictoryPoints, drawGain, globalGain, impliedRatingOf, oceanGain, productionChange, stockGain, trGain} from '../cards/actionPreviews';
import {SelectPaymentDeferred} from '../deferredActions/SelectPaymentDeferred';
import {StealResources} from '../deferredActions/StealResources';
import {TradeWithEnergy, TradeWithMegacredits} from '../player/Colonies';
import {DeltaWorks} from '../cards/delta/DeltaWorks';
import {IPlayer} from '../IPlayer';
import {IColony} from './IColony';
import {message} from '../logs/MessageBuilder';
import {colonySource} from '../inputs/choiceContext';
import {rewardReactionForecast, tradeReactionForecast} from '../models/effectForecast';
import {altVenusBonusFor} from '../../common/venus/altVenusBonus';
import {GrantVenusAltTrackBonusDeferred} from '../venusNext/GrantVenusAltTrackBonusDeferred';
import {EffectForecastFact} from '../../common/models/EffectForecastModel';
import {divertEffects, divertingLaw} from '../models/divertedTerraforming';
import {vetoEffects} from '../models/vetoedRating';
import {skipEffects} from '../models/skippedRating';
import {divertedDataPicker} from '../parliament/resolutions/DivertedTerraforming';

/**
 * READ-ONLY preview of trading with `colony` for `player` — the shared brain
 * behind the desktop trade modal and the console trade composer. It NEVER
 * mutates game state and NEVER re-implements rules: the track math mirrors
 * `Colony.trade`, the card-target candidates come from the REAL
 * `AddResourcesToCard` deferred (`getCards`/`previewSelectCard`), the M€
 * payment prompt from the REAL `SelectPaymentDeferred.previewPaymentModel`,
 * and the steal prompt predicate from `StealResources.previewOptions`.
 *
 * `followUps` lists the trading player's OWN post-submit prompts in live
 * deferred-queue order (guarded by tests/colonies/colonyTradePreview.spec.ts):
 *   [M€ payment — separate field] → trackChoice → own colony bonuses → trade reward.
 * (`GiveColonyBonus` defers at Priority.DEFAULT, the reward's
 * `AddResourcesToCard` at GAIN_RESOURCE_OR_PRODUCTION — so a player's own
 * colony-bonus pick prompts BEFORE the trade-reward pick.)
 */
/**
 * THE TRADE'S VENUS BONUS (P89 · ledger EL): a tile whose FIXED income steps Venus (`trade.fixed` —
 * `INCREASE_VENUS_SCALE`, the Redux «Venus») earns the alternative board's bonus whenever that step crosses a bonus cell
 * — the engine's ONE arithmetic (`altVenusBonusFor`) decides, its ONE builder (`GrantVenusAltTrackBonusDeferred.prompt`)
 * builds the prompt it will ask. The address carries no source: the trade's doors run under a card's, a party's or the
 * colony's scope — the role is the bonus's alone, and a trade earns one.
 */
function venusBonusFollowUp(player: IPlayer, metadata: ColonyMetadata): ColonyTradeFollowUpModel | undefined {
  const fixed = tradeFixedIncome(metadata);
  if (fixed?.type !== ColonyBenefit.INCREASE_VENUS_SCALE || player.game.gameOptions.altVenusBoard !== true || player.isMarsBot === true) {
    return undefined;
  }
  const bonus = altVenusBonusFor(player.game.getVenusScaleLevel(), fixed.quantity, player.game.max.venus);
  if (bonus === undefined) {
    return undefined;
  }
  const input = GrantVenusAltTrackBonusDeferred.prompt(player, bonus.standard, bonus.wild, {from: bonus.from, to: bonus.to}, undefined);
  const model = input.toModel(player);
  model.venusBonusPrompt = input.venusBonusPrompt;
  return {kind: 'venusBonus', input: model, for: {role: 'venusBonus'}};
}

export function buildColonyTradePreview(player: IPlayer, colony: IColony, pathOffset = 0): ColonyTradePreviewModel {
  const metadata = colony.metadata;

  // ── Track advance — THE SAME PLAN Colony.trade() executes (its reach, its
  //    refusals, its ask decision), read here without moving anything. The
  //    default preview = the farthest legal step, judged with the cheapest M€
  //    fee any usable path takes (the Redux Venus's «extra 4 M€» is over the
  //    fee). `pathOffset` is the CHOSEN payment path's own reach (the Unity
  //    action's «advance 1 step first» — `OptionMetadata.tradeOffset`): the
  //    stage re-asks with it, so the marker, the reward and the track-choice
  //    step it pre-collects all describe the trade that path will make. ─────
  const plan = colony.tradeTrackPlan(player, {feeMegacredits: player.colonies.bestTradeTerms().feeMegacredits, bonusTradeOffset: pathOffset});
  const steps = plan.steps;
  const effective = plan.current + steps;
  const willAsk = plan.ask;

  const followUps: Array<ColonyTradeFollowUpModel> = [];
  if (willAsk) {
    followUps.push({kind: 'trackChoice', steps, minSteps: plan.minSteps});
  }

  // ── THE VENUS BONUS the FIXED Venus step earns on the alternative board (the Redux «Venus» — P89 · ledger EL): the
  //    very prompt the engine will ask, pre-collected on the stage like a card target and answered in the same batch. ─
  const venusBonus = venusBonusFollowUp(player, metadata);
  if (venusBonus !== undefined) {
    followUps.push(venusBonus);
  }

  // ── The player's OWN colony bonuses on this tile (GiveColonyBonus prompts
  //    the trading player once per own colony, BEFORE the reward pick). A
  //    Each cube is its own step — the rules resolve them one at a time. ─────
  const ownColonies = colony.colonies.filter((id) => id === player.id).length;
  let colonyBonusLost = false;
  for (let i = 0; i < ownColonies; i++) {
    const followUp = benefitFollowUp(player, colony, 'colonyBonus', metadata.colony.type, metadata.colony.quantity ?? 1);
    if (followUp !== undefined) {
      followUps.push(followUp);
      colonyBonusLost = colonyBonusLost || isLostTarget(followUp);
    }
  }

  // ── The trade reward itself, read at the effective track position — kind,
  //    amount and resource resolved together (the Redux Pluto's data → cards). ─
  const reward = tradeBenefitAt(metadata, effective);
  const rewardQuantity = reward.quantity;
  const rewardFollowUp = benefitFollowUp(player, colony, 'tradeReward', reward.type, rewardQuantity);
  if (rewardFollowUp !== undefined) {
    followUps.push(rewardFollowUp);
  }

  // ── What the FEE will ask (the M€ path's payment prompt, the energy path's
  //    Delta Works mix) — the part every destination of a trade shares. ──────
  const payment = tradePaymentPreview(player);

  // ── The cards that ANSWER a trade (Venus Trade Hub's +3 M€) — their forecast
  //    twins, the very hooks the trade fires (`tradePerformed.ts`). ──────────
  const trade: TradeContext = {destination: {kind: 'colony', name: colony.name}};
  const tradeReactors = tradeReactorFacts(player, trade);
  const flatBonuses = flatBonusModels(tradeReactors);

  // ── What BUILDING here would ask this player (the NEXT free slot's
  //    placement bonus). Same shape as a trade follow-up, so the console
  //    pre-collects it with the SAME step and answers it in the SAME batch —
  //    a Titan build stops dropping «выберите карту» after the cube landed.
  const buildFollowUps = buildBonusFollowUps(player, colony);

  // ── WHAT THE TABLE ANSWERS — to the trade's income and to a build here (PL-066: the same answer the dock's
  //    stage reads; the stage's «⚡ сработает» line and its R3 «Эффекты» layer read these and nothing else). The
  //    grants are the income exactly as `Colony.trade` pays it — the fixed part, the marker's income, the player's
  //    own colony bonuses — as the preview builders' chips; a benefit no reactor answers (VP, influence, a delegate)
  //    is no grant. No card is the source: the reactors are the tableaux alone. The cards that answer the TRADE
  //    itself (Venus Trade Hub) are REACTORS, never grants — their own facts lead, what answers THEM follows
  //    (`tradeReactionForecast`). ────────────────────────────────────────────────────────────────────────────
  //    A card-resource income with NO card to land on is LOST (the follow-up says so) — the live engine adds nothing
  //    and no reactor fires, so it is no grant either.
  const grants = tradeGrantEffects(player, metadata, effective, ownColonies,
    {reward: isLostTarget(rewardFollowUp), colonyBonus: colonyBonusLost});
  const forecast = tradeReactionForecast(player, undefined, grants, tradeReactors);
  const scaleRating = scaleRatingOf(player, grants);
  const buildForecast = colony.hasFreeTrackCell() ?
    rewardReactionForecast(player, undefined, buildGrantEffects(player, colony, metadata, isLostTarget(buildFollowUps[0])), {coloniesBuilt: 1}) :
    undefined;

  return {
    colonyName: colony.name,
    track: {current: colony.trackPosition, effective, steps, willAsk},
    rewardQuantity,
    ...payment,
    followUps,
    ...(buildFollowUps.length > 0 ? {buildFollowUps} : {}),
    ...(flatBonuses.length > 0 ? {flatBonuses} : {}),
    ...(scaleRating !== undefined ? {scaleRating} : {}),
    ...(forecast !== undefined ? {forecast} : {}),
    ...(buildForecast !== undefined ? {buildForecast} : {}),
  };
}

/**
 * ONE colony benefit as the GRANTS the forecast engine reads — the preview
 * builders' own chips (`cards/actionPreviews`), never the stage's reading of
 * the reward (the client's package draws that). A benefit the table has no
 * reactor for (VP, influence, a delegate, a hazard) is no grant; a card
 * resource of SEVERAL kinds (the Redux Vesta) names no kind before the pick,
 * so it is no grant either — the honest absence, never a guess.
 */
function benefitGrantEffects(player: IPlayer, metadata: ColonyMetadata, type: ColonyBenefit, quantity: number, resource: Resource | undefined, lost = false): Array<ActionEffect> {
  if (quantity <= 0) {
    return [];
  }
  switch (type) {
  case ColonyBenefit.GAIN_RESOURCES:
    return resource !== undefined ? [stockGain(player, resource, quantity)] : [];
  case ColonyBenefit.GAIN_PRODUCTION:
    return resource !== undefined ? [productionChange(player, resource, quantity)] : [];
  case ColonyBenefit.ADD_RESOURCES_TO_CARD:
  case ColonyBenefit.ADD_RESOURCES_TO_VENUS_CARD: {
    const kinds = colonyCardResources(metadata);
    return kinds.length === 1 && !lost ? [cardResourceGain(kinds[0], quantity)] : [];
  }
  case ColonyBenefit.DRAW_CARDS:
  case ColonyBenefit.DRAW_CARDS_AND_BUY_ONE:
  case ColonyBenefit.DRAW_CARDS_AND_DISCARD_ONE:
  case ColonyBenefit.DRAW_CARDS_AND_KEEP_ONE:
  case ColonyBenefit.DRAW_EARTH_CARD:
    return [drawGain(quantity)];
  case ColonyBenefit.GAIN_TR:
    return [trGain(player, quantity)];
  case ColonyBenefit.INCREASE_VENUS_SCALE:
    return [globalGain(player, 'venus', quantity)];
  case ColonyBenefit.PLACE_OCEAN_TILE:
    return [oceanGain(player, quantity)];
  default:
    return [];
  }
}

/** The TRADE's income at `effective`, in the order `Colony.trade` pays it: the fixed part, the marker's income, the own colony bonuses. */
function tradeGrantEffects(
  player: IPlayer,
  metadata: ColonyMetadata,
  effective: number,
  ownColonies: number,
  lost: {reward: boolean, colonyBonus: boolean},
): Array<ActionEffect> {
  const effects: Array<ActionEffect> = [];
  const fixed = tradeFixedIncome(metadata);
  if (fixed !== undefined) {
    effects.push(...benefitGrantEffects(player, metadata, fixed.type, fixed.quantity, fixed.resource));
  }
  const income = tradeBenefitAt(metadata, effective);
  effects.push(...benefitGrantEffects(player, metadata, income.type, income.quantity, income.resource, lost.reward));
  for (let i = 0; i < ownColonies; i++) {
    effects.push(...benefitGrantEffects(player, metadata, metadata.colony.type, metadata.colony.quantity ?? 1, metadata.colony.resource, lost.colonyBonus));
  }
  return effects;
}

/**
 * THE RATING a scale step of the income pays («Terraform Venus 1 step» — the Redux «Venus»): the total said «+1» of the scale and
 * what the Greens answer to a rating step, and never the step itself. The rules' own reading of the raise (`impliedRatingOf`: a
 * step the ceiling cuts is none) through the family's exit passes — a rating a law or a card strikes is not promised.
 */
function scaleRatingOf(player: IPlayer, grants: ReadonlyArray<ActionEffect>): ActionEffect | undefined {
  const steps = grants.reduce((sum, effect) => sum + (impliedRatingOf(effect)?.amount ?? 0), 0);
  if (steps <= 0) {
    return undefined;
  }
  return skipEffects(player, vetoEffects(player, [trGain(player, steps)])).find((effect) => effect.icon === 'tr' && effect.vetoed === undefined);
}

/** A BUILD's bonus at the berth the cube would take — the ONE reading `Colony.addColony` pays by. */
function buildGrantEffects(player: IPlayer, colony: IColony, metadata: ColonyMetadata, lost: boolean): Array<ActionEffect> {
  const build = buildBenefitAt(metadata, colony.colonies.length);
  // The family's exit passes (RX35, then RX42): a replacing law strikes the bonus's ocean — the forecast then grants
  // nothing for it and states the law's own data instead; the rating veto strikes a rating bonus the seat will not gain.
  // A card's skip (P57) last: the first rating the law let through, not gained.
  return skipEffects(player, vetoEffects(player, divertEffects(player, benefitGrantEffects(player, metadata, build.type, build.quantity, build.resource, lost), []).effects));
}

/** A card-resource follow-up whose target does not exist — the live income adds nothing and no reactor fires. */
function isLostTarget(followUp: ColonyTradeFollowUpModel | undefined): boolean {
  return followUp?.kind === 'cardTarget' && followUp.lost === true;
}

/**
 * READ-ONLY preview of a trade whose destination is a fleet-dock CARD
 * (`FleetDock.ts`) — the dock twin of `buildColonyTradePreview`: the same
 * payment part (one builder), the dock's own verdict, and the reward exactly
 * as the card's co-located contract states it (`previewEffects` /
 * `previewFollowUps`). Nothing here re-states a rule and nothing mutates.
 *
 * `forecast` is the CLASS's part, never a card's: what the table answers to
 * the reward's grants (the ruling Greens' 2 M€ on the TR step, a card that
 * pays on a rating gain) — the forecast engine's own pass over the chips the
 * card stated (`rewardReactionForecast`), the same twins the composers'
 * «Сработает» row reads, as the ONE forecast object the stage's R3 «Эффекты»
 * layer opens.
 *
 * A reward with a CARD TARGET (TR27) leads the follow-ups with that target, in
 * the landing's own order (`dockFleet` queues it first): the very step the
 * landing will queue, read once (`fleetDockRewardTarget` →
 * `cardTargetFollowUpOf`), with each candidate's points per landed unit — the
 * dock's scene ticks them on the touchdowns.
 */
export function buildFleetDockPreview(player: IPlayer, card: FleetDockCard): FleetDockPreviewModel {
  const reason = fleetDockBlockedReason(player, card);
  const tradeReactors = tradeReactorFacts(player, {destination: {kind: 'card', card: card.name}});
  const flatBonuses = flatBonusModels(tradeReactors);
  const effects = card.fleetDock.previewEffects(player);
  const forecast = tradeReactionForecast(player, card, effects, tradeReactors);
  const target = fleetDockRewardTarget(player, card);
  return {
    card: card.name,
    available: reason === undefined,
    ...(reason !== undefined ? {reason} : {}),
    ...tradePaymentPreview(player),
    effects,
    followUps: [
      ...(target !== undefined ? [cardTargetFollowUpOf(target, 'tradeReward', {vpSteps: true})] : []),
      ...(card.fleetDock.previewFollowUps?.(player) ?? []),
    ],
    ...(flatBonuses.length > 0 ? {flatBonuses} : {}),
    ...(forecast !== undefined ? {forecast} : {}),
  };
}

/**
 * WHAT THE FEE OF A TRADE WILL ASK — destination-independent (a path takes the
 * same fee whatever it trades with), so the colony preview and the dock
 * preview both read it here and cannot drift:
 *  · the M€ path's payment prompt (`undefined` = M€ auto-pays), from the REAL
 *    `SelectPaymentDeferred.previewPaymentModel`;
 *  · the ENERGY path's source mix (Delta Works: 1 steel = 1 energy) — mirrors
 *    `TradeWithEnergy.trade` exactly: min = the energy deficit, max =
 *    min(stock, cost); min < max is when the server will ASK.
 */
export function tradePaymentPreview(player: IPlayer): TradePaymentPreviewModel {
  const mcTrader = new TradeWithMegacredits(player);
  const megacreditsPayment = mcTrader.canUse() ?
    new SelectPaymentDeferred(player, mcTrader.cost,
      {title: message('Select how to pay ${0} for colony trade', (b) => b.number(mcTrader.cost))})
      .previewPaymentModel() :
    undefined;

  const steelSubstitute = DeltaWorks.steelSubstituteAvailable(player);
  const energyTrader = new TradeWithEnergy(player);
  const energyMix = steelSubstitute > 0 ? {
    cost: energyTrader.cost,
    energyAvailable: player.energy,
    steelAvailable: steelSubstitute,
    minSteel: Math.max(0, energyTrader.cost - player.energy),
    maxSteel: Math.min(steelSubstitute, energyTrader.cost),
    card: CardName.DELTA_WORKS,
  } : undefined;

  return {
    ...(megacreditsPayment !== undefined ? {megacreditsPayment} : {}),
    ...(energyMix !== undefined ? {energyMix} : {}),
  };
}

/** The trade reactors' own stock gains in the previews' wire form — the «СОСТАВ НАГРАДЫ» row reads the same fact as «⚡ сработает». */
function flatBonusModels(reactors: ReadonlyArray<EffectForecastFact>): Array<{card: CardName, resource: string, amount: number}> {
  return reactorGainsOf(reactors);
}

/**
 * The follow-ups a NEW SETTLEMENT here would raise for this player — read at
 * the berth the cube would take, through the ONE reading `Colony.addColony`
 * pays by (`buildBenefitAt(metadata, colonies.length)`).
 *
 * WHO may build is the DOOR's question (`Colonies.buildBlockedReason`), never
 * this preview's: a tile at its printed limit still answers what the NEXT
 * cube would ask, because a door may lift that limit (Turmoil Redux TR25
 * Exclusive Colony) and its stage pre-collects the bonus's target from here.
 * Empty only where NO door builds — the track has no cell left for a cube —
 * and for every bonus that resolves without asking. It does NOT include the
 * trade's own follow-ups: building is not trading, and mixing the two lists
 * is how a build would answer a prompt the server never raised.
 */
function buildBonusFollowUps(player: IPlayer, colony: IColony): Array<ColonyTradeFollowUpModel> {
  if (!colony.hasFreeTrackCell()) {
    return [];
  }
  const build = buildBenefitAt(colony.metadata, colony.colonies.length);
  const followUp = benefitFollowUp(player, colony, 'buildBonus', build.type, build.quantity);
  return followUp !== undefined ? [followUp] : [];
}

/**
 * Map one colony benefit to the follow-up prompt it raises for the trading
 * player — or undefined when it resolves automatically (plain gains, VP, TR,
 * production, …). Mirrors `Colony.giveBonusImpl`'s interactive branches.
 */
function benefitFollowUp(
  player: IPlayer,
  colony: IColony,
  role: ColonyTradeFollowUpRole,
  type: ColonyBenefit,
  quantity: number,
): ColonyTradeFollowUpModel | undefined {
  const game = player.game;
  switch (type) {
  case ColonyBenefit.ADD_RESOURCES_TO_CARD:
    return cardTargetFollowUp(player, colony, role, colonyCardResources(colony.metadata), quantity);

  case ColonyBenefit.ADD_RESOURCES_TO_VENUS_CARD:
    return cardTargetFollowUp(player, colony, role, undefined, quantity, Tag.VENUS);

  case ColonyBenefit.STEAL_RESOURCES: {
    const resource = colony.metadata.trade.resource;
    if (resource === undefined || Array.isArray(resource)) {
      return note(role, 'steal');
    }
    // The live prompt only appears when a steal target exists (solo auto-gains).
    const preview = new StealResources(player, resource, quantity).previewOptions();
    return preview !== undefined ? note(role, 'steal') : undefined;
  }

  case ColonyBenefit.OPPONENT_DISCARD:
    if (game.isSoloMode() || !game.players.some((p) => p.cardsInHand.length > 0)) {
      return undefined;
    }
    return note(role, 'opponentDiscard');

  case ColonyBenefit.DRAW_CARDS_AND_KEEP_ONE:
    return note(role, 'drawAndKeep');

  case ColonyBenefit.DRAW_CARDS_AND_BUY_ONE:
    return note(role, 'drawAndBuy');

  case ColonyBenefit.DRAW_CARDS_AND_DISCARD_ONE:
    return note(role, 'drawAndDiscard');

  case ColonyBenefit.COPY_TRADE:
    return note(role, 'copyTrade');

  case ColonyBenefit.PLACE_OCEAN_TILE: {
    // Turmoil Redux (RX35): under a law that REPLACES the ocean the benefit asks no cell — its ONE question is the
    // law's «where» (the same picker the live landing presents, the law as its asker), pre-collected like any card
    // target of the family.
    const law = divertingLaw(player);
    if (law !== undefined) {
      return cardTargetFollowUpOf(divertedDataPicker(player, law.id, quantity), role);
    }
    return note(role, 'placeOcean');
  }

  case ColonyBenefit.PLACE_DELEGATES:
    return note(role, 'placeDelegates');

  case ColonyBenefit.PLACE_DELEGATES_ON_RESOLUTION:
    // Turmoil Redux: the Parliament's own step opens after the confirm (the
    // vote, hosted inside the colony workspace) — never pre-collected.
    return note(role, 'placeDelegatesOnResolution');

  case ColonyBenefit.PLACE_HAZARD_TILE:
    return note(role, 'placeHazard');

  case ColonyBenefit.WGT_RAISE_GLOBAL_PARAMETER:
    // Only the oceans branch prompts (a SelectSpace); temperature/oxygen apply directly.
    return [GlobalParameter.TEMPERATURE, GlobalParameter.OXYGEN, GlobalParameter.OCEANS][quantity] === GlobalParameter.OCEANS ?
      note(role, 'wgt') :
      undefined;

  default:
    return undefined;
  }
}

function note(role: ColonyTradeFollowUpRole, kind: ColonyTradeNoteKind): ColonyTradeFollowUpModel {
  return {kind: 'note', role, note: kind};
}

/**
 * The card-target follow-up for an "add N resources to a card" benefit —
 * built from the REAL `AddResourcesToCard` deferred so the candidate set (and
 * the ≥2-candidates → live-SelectCard rule) can never drift from the live path.
 */
function cardTargetFollowUp(
  player: IPlayer,
  colony: IColony,
  role: ColonyTradeFollowUpRole,
  /** The kinds the benefit adds — the tile's list (`colonyCardResources`), or undefined for «any resource». */
  kinds: ReadonlyArray<CardResource> | undefined,
  amount: number,
  restrictedTag?: Tag,
): ColonyTradeFollowUpModel {
  // The deferred takes the ONE kind for a list of one (the ordinary pick,
  // byte-identical for every one-kind tile), the list for several (the
  // holders of ANY — the Redux Vesta), `undefined` for any resource.
  const arg = kinds === undefined || kinds.length === 0 ? undefined : (kinds.length === 1 ? kinds[0] : kinds);
  const action = new AddResourcesToCard(player, arg, {
    count: amount,
    // THE SAME CAUSE the live bonus gives its step (`Colony.giveBonusImpl` → `bonusCause` = `colonySource(name)`): the
    // live prompt names the colony as its asker, so the pick's pre-collected answer must carry that address — built
    // without it, the answer went UNADDRESSED, met the colony owner's «draw 1, then discard 1» in front of it, was
    // dropped there as a stale pick and the reward was asked a second time (the Redux Venus trade, PL-172).
    cause: colonySource(colony.name),
    ...(restrictedTag !== undefined ? {
      restrictedTag,
      title: message('Select Venus card to add ${0} resource(s)', (b) => b.number(amount)),
    } : {}),
  });
  return cardTargetFollowUpOf(action, role);
}

/**
 * THE ONE READING OF A CARD TARGET — what a built «add N to a card» step will
 * do once it runs, read off the step ITSELF: no candidate → the resource is
 * `lost` (named, never silent); the live step will not ask (one candidate
 * under its own `autoSelect`) → `auto`, the card named; it will ask → `pick`,
 * the very `SelectCard` it will present. A colony's reward / bonus target and
 * a fleet dock's reward target (TR27) both go through here, so the follow-up
 * a stage pre-collects and the prompt the server raises are one object's two
 * answers.
 *
 * `vpSteps` (opt-in — a reader whose scene ticks the points per landed unit,
 * the dock's): each candidate's own victory points after k of the units have
 * landed, k = 1…amount (`actionPreviews.distributionVictoryPoints` — the
 * machine the distribution step's per-k reading runs). A card whose points
 * never respond is absent.
 */
export function cardTargetFollowUpOf(
  action: AddResourcesToCard,
  role: ColonyTradeFollowUpRole,
  options: {vpSteps?: boolean} = {},
): ColonyTradeFollowUpModel {
  const resource = action.resourceType;
  const kinds = action.resourceTypes;
  const several = kinds !== undefined && kinds.length > 1 ? {resources: kinds} : {};
  const amount = action.options.count ?? 1;
  const cards = action.getCards();
  if (cards.length === 0) {
    return {kind: 'cardTarget', role, resource, ...several, amount, lost: true};
  }
  const vp = options.vpSteps === true ? distributionVictoryPoints(action.player, cards, amount) : undefined;
  const vpSteps = vp !== undefined && Object.keys(vp).length > 0 ? {vpSteps: vp} : {};
  const pick = action.previewSelectCard();
  if (pick === undefined) {
    return {kind: 'cardTarget', role, resource, ...several, amount, auto: cards[0].name, ...vpSteps, lost: false};
  }
  // The address the live prompt will carry: the SAME action's cause (`markChoiceContext({source: cause})`) and role.
  const address = action.options.cause === undefined ? {} : {for: {role: roleOf(pick), source: action.options.cause}};
  return {kind: 'cardTarget', role, resource, ...several, amount, pick, ...vpSteps, lost: false, ...address};
}
