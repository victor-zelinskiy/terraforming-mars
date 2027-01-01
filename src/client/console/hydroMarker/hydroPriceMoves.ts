/*
 * @console-shared LIVE — console native stands on this file.
 */
import {CardResource} from '@/common/CardResource';
import {CARD_FOR_SPENDABLE_RESOURCE} from '@/common/inputs/Spendable';
import {verifyRowKey} from '@/client/console/resourceTransfer/railReward';
import {cardResourceKey, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';

/**
 * WHAT A MOVE'S PRICE TAKES, by the row it is taken from — what the marker's promise is checked beside. The steel of the
 * Modular Floodgates lives on the CARD: its counter falls, the stock does not. Read as the stock's it was wrong twice: a
 * copied «+1 steel on this card» paid for with one of that card's own steel reads «expected +1, applied +0» (#594), and a
 * stage that pays steel reads one more than it promised.
 */
export function hydroPriceMoves(price: {spend: number, steel?: number, cardSteel?: number}): Record<string, number> {
  const steel = price.steel ?? 0;
  const cardSteel = price.cardSteel ?? 0;
  const rows: ReadonlyArray<readonly [string, number]> = [
    [railRowKey({channel: 'stock', resource: 'energy'}), price.spend - steel - cardSteel],
    [railRowKey({channel: 'stock', resource: 'steel'}), steel],
    [verifyRowKey({
      channel: 'card-resource', resource: cardResourceKey(CardResource.STEEL), amount: cardSteel,
      targetCard: CARD_FOR_SPENDABLE_RESOURCE.floodgateSteel, direction: 'loss',
    }), cardSteel],
  ];
  return Object.fromEntries(rows.filter(([, spent]) => spent > 0).map(([row, spent]) => [row, -spent]));
}
