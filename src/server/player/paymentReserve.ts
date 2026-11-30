import {Payment} from '../../common/inputs/Payment';
import {Units} from '../../common/Units';

/**
 * What is out of the purse once `payment` is chosen: the units already `reserved`, and those the payment takes. A
 * question about what comes AFTER the payment (the tile's cell, the Reds' tax) is asked with exactly this reserved.
 */
export function reserveWithPayment(reserved: Units, payment: Payment): Units {
  return Units.of({
    megacredits: reserved.megacredits + payment.megacredits,
    steel: reserved.steel + payment.steel,
    titanium: reserved.titanium + payment.titanium,
    plants: reserved.plants + payment.plants,
    energy: reserved.energy,
    heat: reserved.heat + payment.heat,
  });
}
