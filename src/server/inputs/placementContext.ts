import {PlacementContext, ChoiceContextSource} from '../../common/models/PlayerInputModel';
import {Message} from '../../common/logs/Message';
import {Payment} from '../../common/inputs/Payment';

/**
 * Factory helpers for the OPTIONAL {@link PlacementContext} attached to a
 * tile-placement `SelectSpace` (see `BasePlayerInput.markPlacementContext`).
 * They keep the deferred placement actions terse + co-located: the action
 * declares whether the placement can be taken back before it commits.
 *
 * - `cancellablePlacement` — nothing has been committed server-side yet (the
 *   player is constructing the response; the client can abandon it). The
 *   PlacementBanner shows "Отменить размещение".
 * - `committedPlacement` — payment / effects already applied; the placement is
 *   mandatory. The banner shows the honest `reason` instead of a cancel button.
 *
 * `reason` is an English i18n key (translated client-side).
 */
export function cancellablePlacement(source?: ChoiceContextSource, price?: PlacementContext['price']): PlacementContext {
  return {cancellable: true, source, ...(price === undefined ? {} : {price})};
}

/** What a payment chosen before the cell takes from the player's stock when the cell is picked (a card's own pool is no row of it). */
export function priceOfPayment(payment: Payment): PlacementContext['price'] {
  const price: PlacementContext['price'] = {};
  for (const unit of ['megacredits', 'steel', 'titanium', 'plants', 'heat'] as const) {
    if (payment[unit] > 0) {
      price[unit] = payment[unit];
    }
  }
  return Object.keys(price).length === 0 ? undefined : price;
}

export function committedPlacement(reason: string | Message, source?: ChoiceContextSource): PlacementContext {
  return {cancellable: false, reason, source};
}
