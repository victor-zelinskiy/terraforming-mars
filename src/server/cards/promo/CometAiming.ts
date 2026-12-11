import {IProjectCard} from '../IProjectCard';
import {IActionCard} from '../ICard';
import {Card} from '../Card';
import {CardName} from '../../../common/cards/CardName';
import {CardType} from '../../../common/cards/CardType';
import {CardResource} from '../../../common/CardResource';
import {Tag} from '../../../common/cards/Tag';
import {IPlayer} from '../../IPlayer';
import {SelectCard} from '../../inputs/SelectCard';
import {SelectOption} from '../../inputs/SelectOption';
import {OrOptions} from '../../inputs/OrOptions';
import {effectChoice} from '../../inputs/choiceContext';
import {LogHelper} from '../../LogHelper';
import {PlaceOceanTile, SELECT_OCEAN_SPACE_TITLE} from '../../deferredActions/PlaceOceanTile';
import {CardRenderer} from '../render/CardRenderer';
import {Payment} from '../../../common/inputs/Payment';
import {Resource} from '../../../common/Resource';
import * as actionReason from '../actionReasons';
import * as actionPreviews from '../actionPreviews';
import {futilityOfBranches, parameterMaxed} from '../actionFutilities';
import {TileType} from '../../../common/TileType';

export class CometAiming extends Card implements IActionCard, IProjectCard {
  constructor() {
    super({
      type: CardType.ACTIVE,
      name: CardName.COMET_AIMING,
      tags: [Tag.SPACE],
      cost: 17,
      resourceType: CardResource.ASTEROID,

      metadata: {
        cardNumber: 'X16',
        infoText: [
          {kind: 'action-short', text: 'Add an asteroid to any card', tokens: ['titanium']},
          {kind: 'action-short', text: 'Spend an asteroid to place an ocean', tokens: ['oceans']},
        ],
        renderData: CardRenderer.builder((b) => {
          b.action('Spend 1 titanium to add 1 asteroid resource to ANY CARD.', (eb) => {
            eb.titanium(1).startAction.resource(CardResource.ASTEROID).asterix();
          }).br;
          b.or().br;
          b.action('Remove 1 asteroid here to place an ocean.', (eb) => {
            eb.resource(CardResource.ASTEROID).startAction.oceans(1);
          });
        }),
      },
    });
  }

  private canAffordOcean(player: IPlayer) {
    return player.canAfford({cost: 0, tr: {oceans: 1}});
  }

  public canAct(player: IPlayer): boolean {
    if (player.titanium > 0) {
      return true;
    }
    if (this.resourceCount > 0 && this.canAffordOcean(player)) {
      return true;
    }
    return false;
  }

  public actionUnavailableReason() {
    return actionReason.ruleReason('No titanium or asteroid resource to spend');
  }

  // Branch order MUST match action(): place-ocean pushed first (when an
  // asteroid is here and the ocean is affordable), add-asteroid second.
  public actionPreview(player: IPlayer) {
    const asteroidCards = player.getResourceCards(CardResource.ASTEROID);
    // action() ALWAYS builds a SelectCard for the target (even a single candidate),
    // so pre-collect it whenever there's a candidate — never auto-add silently.
    const pickTarget = asteroidCards.length >= 1;
    return actionPreviews.orBranches(this, [
      {
        // The ocean placement is STAGED (D5) on THIS branch only: the cell is
        // picked before the action batch submits. The payload mirrors the live
        // `PlaceOceanTile` this branch defers — default title, `'ocean'` spaces
        // derivation, silent skip at max oceans (→ no staged payload).
        available: this.resourceCount > 0 && this.canAffordOcean(player),
        title: 'Remove an asteroid resource to place an ocean',
        effects: [actionPreviews.cardCost(this, 1)],
        steps: [actionPreviews.boardPlacementStep('ocean', {
          tileType: TileType.OCEAN,
          staged: actionPreviews.stagedActionPlacement(player, {
            title: SELECT_OCEAN_SPACE_TITLE,
            spaces: player.game.canAddOcean() ? player.game.board.getAvailableSpacesForType(player, 'ocean') : [],
            placementType: 'ocean',
            tileType: TileType.OCEAN,
            sourceCard: this.name,
          }),
        })],
        unavailableReason: this.resourceCount === 0 ?
          actionReason.ruleReason('No asteroid on this card') :
          actionReason.ruleReason('Can\'t afford to place the ocean'),
      },
      {
        // Titanium is paid immediately in the action; only the target card needs
        // pre-collecting (when several candidates) via optionInput.
        available: player.titanium > 0,
        title: 'Spend 1 titanium to add 1 asteroid resource to a card',
        effects: [actionPreviews.stockCost(player, Resource.TITANIUM, 1), actionPreviews.cardResourceGain(CardResource.ASTEROID, 1)],
        optionInput: pickTarget ? actionPreviews.cardInput(player, 'Select card to add 1 asteroid', 'Add asteroid', asteroidCards) : undefined,
        // The asteroid is not only a resource: on a card that scores per
        // asteroid it moves VICTORY POINTS, and that is usually the reason one
        // target beats another. The reading is computed authoritatively beside
        // the effect that declares the delta.
        vpBox: actionPreviews.targetVictoryPoints(player, asteroidCards, 1),
        unavailableReason: actionReason.notEnoughTitanium(),
      },
    ]);
  }

  /** NO EFFECT, per `actionPreview` branch: an asteroid for an ocean; titanium adds an asteroid to a card. */
  public actionFutility(player: IPlayer) {
    return futilityOfBranches([
      {available: this.resourceCount > 0 && this.canAffordOcean(player), verdict: parameterMaxed(player, 'oceans')},
      {available: player.titanium > 0},
    ]);
  }

  public action(player: IPlayer) {
    const asteroidCards = player.getResourceCards(CardResource.ASTEROID);

    // ALWAYS a SelectCard — even a single candidate (this card itself) — so the
    // player SEES where the asteroid goes + its current → resulting (no silent
    // auto-add-to-self; fork-wide no-autoselect rule). SelectCard never auto-resolves.
    const addAsteroidToCard = new SelectCard(
      'Select card to add 1 asteroid',
      'Add asteroid',
      asteroidCards)
      .andThen(([card]) => {
        player.pay(Payment.of({titanium: 1}));
        player.addResourceTo(card, {log: true});
        return undefined;
      });

    const spendAsteroidResource = () => {
      player.removeResourceFrom(this, 1, {log: false});
      LogHelper.logRemoveResource(player, this, 1, 'place an ocean');
      // `sourceCard` = the staged tail's address (deferredInputBatch) + the
      // placement preview's key.
      player.game.defer(new PlaceOceanTile(player, {sourceCard: this.name}));
      return undefined;
    };

    if (this.resourceCount === 0) {
      return addAsteroidToCard;
    }

    if (player.titanium === 0) {
      return spendAsteroidResource();
    }

    const availableActions = [];

    if (this.canAffordOcean(player)) {
      const placeOceanOption = new SelectOption('Remove an asteroid resource to place an ocean', 'Remove asteroid').andThen(spendAsteroidResource);
      if (!player.game.canAddOcean()) {
        placeOceanOption.warnings = ['maxoceans'];
      }
      availableActions.push(placeOceanOption);
    }

    availableActions.push(addAsteroidToCard);

    if (availableActions.length === 1) {
      const action = availableActions[0];

      if (action instanceof SelectOption) {
        return action.cb(undefined);
      }
      return availableActions[0]; // SelectCard
    }

    return new OrOptions(...availableActions).markChoiceContext(effectChoice(this));
  }
}
