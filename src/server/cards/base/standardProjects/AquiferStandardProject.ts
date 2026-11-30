import {CanAffordOptions, IPlayer} from '../../../IPlayer';
import {CardName} from '../../../../common/cards/CardName';
import {CardRenderer} from '../../render/CardRenderer';
import {PlaceOceanTile} from '../../../deferredActions/PlaceOceanTile';
import {StandardProjectPlacement} from '../../../deferredActions/StandardProjectPlacement';
import {Priority} from '../../../deferredActions/Priority';
import {StandardProjectCard} from '../../StandardProjectCard';
import {Payment} from '../../../../common/inputs/Payment';
import * as divertedGate from '../../../parliament/divertedTerraformingGate';
import {UnplayableReason} from '../../../../common/cards/UnplayableReason';
import * as actionReason from '../../actionReasons';

export class AquiferStandardProject extends StandardProjectCard {
  constructor() {
    super({
      name: CardName.AQUIFER_STANDARD_PROJECT,
      cost: 18,
      tr: {oceans: 1},
      metadata: {
        cardNumber: 'SP2',
        renderData: CardRenderer.builder((b) =>
          b.standardProject('Spend 18 M€ to place an ocean tile.', (eb) => {
            eb.megacredits(18).startAction.oceans(1);
          })),
      },
    });
  }

  public override canPayWith(player: IPlayer) {
    if (player.tableau.has(CardName.KUIPER_COOPERATIVE)) {
      return {kuiperAsteroids: true};
    } else {
      return {};
    }
  }

  public override canAct(player: IPlayer): boolean {
    // The ceiling wastes nothing under a law that REPLACES the ocean (RX35, decision Р5): no warning then.
    if (!player.game.canAddOcean() && !divertedGate.divertsTerraforming(player)) {
      this.addWarning('maxoceans');
    }
    return this.hasTarget(player, this.canPlayOptions(player)) && super.canAct(player);
  }

  /** A cell the ocean can be paid for (a neighbour's charge; never a hazard beside it) — where it asks for one at all. */
  protected override hasTarget(player: IPlayer, options: CanAffordOptions): boolean {
    const board = player.game.board;
    return this.standardProjectTarget(player) === undefined ||
      board.getAvailableSpacesForOcean(player).some((space) => board.canAfford(player, space, options, false));
  }

  // Co-located with canAct so the reason can't drift when the gate changes.
  public actionUnavailableReason(player: IPlayer): UnplayableReason | undefined {
    if (!this.hasTarget(player, this.canPlayOptions(player))) {
      return actionReason.placementReason('No ocean space you can pay for');
    }
    return undefined;
  }

  // Legacy committed path.
  actionEssence(player: IPlayer): void {
    player.game.defer(new PlaceOceanTile(player));
  }

  // Co-located with the pay-on-commit override below: the SAME maxed-oceans
  // condition that sends payAndExecute down the committed legacy path answers
  // «no target» here, so the client never promises a space pick that the
  // degenerate flow will not ask for.
  public standardProjectTarget(player: IPlayer): 'space' | undefined {
    return player.game.canAddOcean() && !divertedGate.divertsTerraforming(player) ? 'space' : undefined;
  }

  // Pay on commit: present a CANCELLABLE ocean placement FIRST; the cost + TR
  // apply only once a space is chosen. When oceans are maxed there is no
  // placement to cancel (a degenerate stall, possibly redirected to Whales) —
  // fall back to the committed legacy path which pays up front and lets
  // PlaceOceanTile resolve the Whales / no-op.
  public override payAndExecute(player: IPlayer, payment: Payment): void {
    // …and under a law that REPLACES the ocean (RX35) the submit is the commit: the price paid, the ocean step
    // diverting itself before any cell (`PlaceOceanTile`'s own first line).
    if (!player.game.canAddOcean() || divertedGate.divertsTerraforming(player)) {
      super.payAndExecute(player, payment);
      return;
    }
    const spaces = player.game.board.getAvailableSpacesForType(player, 'ocean');
    player.game.defer(new StandardProjectPlacement(player, {
      placementType: 'ocean',
      title: 'Select space for ocean tile',
      spaces,
      priority: Priority.PLACE_OCEAN_TILE,
      canAffordOptions: this.placementCanAffordOptions(player, payment),
      commit: (space) => this.commitInScope(player, () => {
        // Charge BEFORE placing — see CityStandardProject for why the order is
        // load-bearing. An ocean pays no hazard-removal cost, but it still pays
        // the Ares ADJACENCY cost of the tiles it lands next to.
        this.commitCost(player, payment);
        player.game.addOcean(player, space);
      }),
    }));
  }
}
