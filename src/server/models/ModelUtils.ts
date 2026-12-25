import {CardModel} from '../../common/models/CardModel';
import {ColonyModel, ColonyTileOnTileModel} from '../../common/models/ColonyModel';
import {Color} from '../../common/Color';
import {IGame} from '../IGame';
import {ICard, isIActionCard} from '../cards/ICard';
import {isIProjectCard} from '../cards/IProjectCard';
import {isICloneTagCard} from '../cards/pathfinders/ICloneTagCard';
import {IPlayer} from '../IPlayer';
import {PlayCardMetadata} from '../inputs/SelectCardToPlay';
import {IColony} from '../colonies/IColony';
import {CardName} from '../../common/cards/CardName';
import {Tag} from '../../common/cards/Tag';
import {asArray} from '../../common/utils/utils';
import {isIStandardProjectCard} from '../cards/IStandardProjectCard';
import {UnplayableReason} from '../../common/cards/UnplayableReason';
import {unplayableReasons as computeUnplayableReasons} from './unplayableReasons';
import {actionUnavailableReasons as computeActionUnavailableReasons} from './actionUnavailableReasons';
import {standardProjectUnavailableReasons} from './standardProjectReasons';
import {buildStandardProjectPreview} from './standardProjectPreview';
import {Message} from '../../common/logs/Message';
import {isFleetDocked} from '../colonies/FleetDock';
import {countedPlayEffects} from './actionPreview';
import {cardPlayPreview} from './cardPlayPreview';
import {refusedStepsOf, vetoedStepsOf} from './vetoedRating';
import {RATING_SKIP_CARD, ratingSkipArmed} from './skippedRating';
import {ratingVetoLaw} from '../parliament/ratingVetoGate';
import {requirementEasingOf} from './requirementEasing';
import {actionFutility} from './actionFutility';
import {ActionFutility} from '../../common/models/ActionFutilityModel';

export function cardsToModel(
  player: IPlayer,
  cards: ReadonlyArray<ICard>,
  options: {
    showResources?: boolean,
    showCalculatedCost?: boolean,
    extras?: Map<CardName, PlayCardMetadata>,
    enabled?: ReadonlyArray<boolean>, // If provided, then the cards with false in `enabled` are not selectable and grayed out
    // Per-card user-facing reason (parallel to `enabled`) for why a disabled
    // candidate can't be picked. Shown by the premium card picker as a badge.
    disabledReasons?: ReadonlyArray<string | Message | undefined>,
    unplayableReasons?: boolean, // If true, attach structured "why unplayable" reasons to each currently-unplayable project card (own hand only).
    actionReasons?: boolean, // If true, attach structured "why can't I act" reasons to each action card whose action is currently unavailable (own tableau only).
  } = {},
): ReadonlyArray<CardModel> {
  return cards.map((card, index) => {
    // Computed first so the canPlay it runs refreshes the card's ephemeral
    // additionalProjectCosts before we read them below.
    let unplayableReasonList: ReadonlyArray<UnplayableReason> | undefined;
    if (options.unplayableReasons === true && isIProjectCard(card)) {
      const reasons = computeUnplayableReasons(player, card);
      if (reasons.length > 0) {
        unplayableReasonList = reasons;
      }
    }

    // Structured "why can't I activate this action" reasons — only for action
    // cards whose action is currently unavailable AND not yet used this
    // generation (a used/disabled card is the "activated" state, not a rules
    // block, so it carries no reasons).
    let actionReasonList: ReadonlyArray<UnplayableReason> | undefined;
    let futility: ActionFutility | undefined;
    if (options.actionReasons === true &&
        isIActionCard(card) &&
        card.isDisabled !== true &&
        !player.actionsThisGeneration.has(card.name)) {
      const reasons = computeActionUnavailableReasons(player, card);
      if (reasons.length > 0) {
        actionReasonList = reasons;
      }
      // …and an AVAILABLE action that would change nothing right now — the one verdict, with the view (the action list
      // orders by it, so it may not wait for a preview).
      if (card.canAct(player)) {
        futility = actionFutility(player, card);
      }
    }

    let discount = card.cardDiscount === undefined ? undefined : asArray(card.cardDiscount);

    // Too bad this is hard-coded
    if (card.name === CardName.CRESCENT_RESEARCH_ASSOCIATION) {
      discount = [{tag: Tag.MOON, amount: player.tags.count(Tag.MOON)}];
    }
    if (card.name === CardName.MARS_DIRECT) {
      discount = [{tag: Tag.MARS, amount: player.tags.count(Tag.MARS)}];
    }

    let calculatedCost = card.cost;
    if (options.showCalculatedCost) {
      if (isIStandardProjectCard(card)) {
        calculatedCost = options.extras?.get(card.name)?.overriddenCost ?? card.getAdjustedCost(player);
      } else if (isIProjectCard(card) && card.cost !== undefined) {
        calculatedCost = player.getCardCost(card);
      }
    }

    const model: CardModel = {
      resources: options.showResources ? card.resourceCount : undefined,
      name: card.name,
      calculatedCost,
      bonusResource: isIProjectCard(card) ? card.bonusResource : undefined,
      discount: discount,
      cloneTag: isICloneTagCard(card) ? card.cloneTag : undefined,
    };
    if (isIStandardProjectCard(card)) {
      model.standardProjectCanPayWith = card.canPayWith(player);
      // The guaranteed-result chips + the pay-on-commit target marker (the
      // console's premium std-projects screen renders both). Same cost number
      // as the row's own price — overridden costs included.
      model.standardProjectPreview = buildStandardProjectPreview(player, card, calculatedCost ?? 0);
    }
    // The fleet standing on a fleet-dock card this generation — public state,
    // read off the card itself (never off who asks): the livery is the card
    // OWNER's, since a dock takes only its owner's fleet.
    if (isFleetDocked(card, player.game.generation)) {
      model.fleetDocked = (player.game.getCardPlayerOrUndefined(card.name) ?? player).color;
    }
    if (card.isDisabled) {
      model.isDisabled = true;
    } else if (options.enabled?.[index] === false) {
      model.isDisabled = true;
      const reason = options.disabledReasons?.[index];
      if (reason !== undefined) {
        model.disabledReason = reason;
      }
      // Standard projects are the ONE family listed while not actable, and their
      // gate is bespoke (free space, open colony slot, corruption, cards in
      // hand) — the client cannot derive it, so explain it authoritatively here.
      // No opt-in flag: `enabled` is only ever false for a std project in this
      // menu, and the check is cheap (it never re-runs `canAct`).
      if (isIStandardProjectCard(card)) {
        model.actionReasons = standardProjectUnavailableReasons(player, card);
      }
    }
    const playCardMetadata = options?.extras?.get(card.name);

    if (isIProjectCard(card) && card.additionalProjectCosts) {
      model.additionalProjectCosts = card.additionalProjectCosts;
    }

    const reserveUnits = playCardMetadata?.kept ?? playCardMetadata?.reserveUnits;
    if (reserveUnits !== undefined) {
      model.reserveUnits = reserveUnits;
    }
    const keptOnCards = playCardMetadata?.keptOnCards;
    if (keptOnCards !== undefined && Object.keys(keptOnCards).length > 0) {
      model.keptOnCards = keptOnCards;
    }
    const isSelfReplicatingRobotsCard = isIProjectCard(card) && player.getSelfReplicatingRobotsTargetCards().includes(card);
    if (isSelfReplicatingRobotsCard) {
      model.resources = card.resourceCount;
      model.isSelfReplicatingRobotsCard = true;
    }
    // The PRINTED protection of the resources stored on this card (Pets /
    // Bioengineering Enclosure) — a face-visible property, so it rides every
    // seat's tableau. The console rail uses it to tell a fully protected
    // card-resource chip from a partly protected one.
    if (card.protectedResources === true) {
      model.protectedResources = true;
    }
    if (card.warnings.size > 0) {
      model.warnings = Array.from(card.warnings);
    }
    if (unplayableReasonList !== undefined) {
      model.unplayableReasons = unplayableReasonList;
    }
    // The walk this play would make (a card that advances the Agenda marker) — the OWN hand only (the same opt-in
    // as the reasons), inside the Mars Parliament: the card's own reading, never a second one.
    if (options.unplayableReasons === true && card.agendaWalkForecast !== undefined && player.game.parliament !== undefined) {
      model.agendaWalk = card.agendaWalkForecast(player);
    }
    // A play COUNTED off the table (TR45's tiles on Mars, TR23's colonies, …) — the OWN hand only (the same opt-in),
    // the counted members of the declaration through the play preview's own chip builder: one reading, three surfaces.
    // A BESPOKE play has no declaration and still counts (Interplanetary Trade — its `countedPlayForecast`).
    // THE RATING THE LAW WOULD REFUSE (RX42) — the own hand only, and only while a vetoing law stands over this seat:
    // the play preview's exit pass, read once here so the hand tile warns BEFORE the composer opens.
    // …and the rating a CARD's standing skip would eat (P57 Preservation Program — the same exit family, the card named).
    if (options.unplayableReasons === true && isIProjectCard(card) && (ratingVetoLaw(player) !== undefined || ratingSkipArmed(player))) {
      try {
        const branches = cardPlayPreview(player, card).branches;
        const steps = Math.max(0, ...branches.map((b) => refusedStepsOf(b.effects)));
        const lawSteps = Math.max(0, ...branches.map((b) => vetoedStepsOf(b.effects)));
        if (steps > 0) {
          model.ratingVetoed = lawSteps > 0 ? {steps} : {steps, card: RATING_SKIP_CARD};
        }
      } catch {
        // A preview that cannot be built for this card leaves the plate silent — the composer's own reading stands.
      }
    }
    if (options.unplayableReasons === true && (card.behavior !== undefined || card.countedPlayForecast !== undefined)) {
      const counted = countedPlayEffects(player, card);
      if (counted.length > 0) {
        model.countedPlay = counted;
      }
    }
    // A play whose count is a CHOICE (TR54) — the plate's ceiling, the OWN hand only (the same opt-in).
    if (options.unplayableReasons === true && card.countedChoiceForecast !== undefined) {
      const choice = card.countedChoiceForecast(player);
      if (choice !== undefined) {
        model.countedChoice = choice;
      }
    }
    // The requirement under a modifier (TR49 class) — the OWN hand only (the same opt-in): one reading, every
    // surface that prints the card's requirement.
    if (options.unplayableReasons === true && isIProjectCard(card)) {
      const easing = requirementEasingOf(player, card);
      if (easing.length > 0) {
        model.requirementEasing = easing;
      }
    }
    if (actionReasonList !== undefined) {
      model.actionReasons = actionReasonList;
    }
    if (futility !== undefined) {
      model.actionFutility = futility;
    }
    return model;
  });
}

/**
 * No need for both isActive and showTitleOnly.
 */
export function coloniesToModel(game: IGame, colonies: Array<IColony>, showTileOnly: boolean, isActive: boolean = true) : Array<ColonyModel> {
  return colonies.map(
    (colony): ColonyModel => {
      const model: ColonyModel = {
        colonies: colony.colonies.map(
          (playerId): Color => game.getPlayerById(playerId).color,
        ),
        isActive: isActive && colony.isActive && showTileOnly === false,
        name: colony.name,
        trackPosition: colony.trackPosition,
        visitor:
          colony.visitor === undefined ?
            undefined :
            game.getPlayerById(colony.visitor).color,
      };
      const tiles = colonyTilesOnTile(game, colony);
      if (tiles.length > 0) {
        model.tiles = tiles;
      }
      return model;
    },
  );
}

/**
 * WHAT LIES ON A COLONY TILE, as the client draws it — read off the CELLS the
 * tile names (`IColony.tiles`): the tile's kind and its owner are the cell's
 * own (`space.tile`, `space.player`), never a copy kept on the colony. A cell
 * that no longer carries a tile is simply not listed.
 */
function colonyTilesOnTile(game: IGame, colony: IColony): Array<ColonyTileOnTileModel> {
  const out: Array<ColonyTileOnTileModel> = [];
  for (const spaceId of colony.tiles) {
    const space = game.board.spaces.find((s) => s.id === spaceId);
    if (space?.tile === undefined || space.player === undefined) {
      continue;
    }
    const entry: ColonyTileOnTileModel = {spaceId, tileType: space.tile.tileType, color: space.player.color};
    if (space.tile.card !== undefined) {
      entry.card = space.tile.card;
    }
    out.push(entry);
  }
  return out;
}
