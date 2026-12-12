/**
 * @console-shared LIVE — WHAT A TRADE MOVES ON THE VIEWER'S RAIL, by `railRowKey`: its fee, its printed loss, its income.
 *
 * A bonus picked before the press rides the trade's own batch, so ONE response carries the fee, the income and the bonus. The
 * bonus's check (`verifyRailReward`) reads a row's whole change: it has to know the rest of it. The play and the action
 * composers have said it since #389; the trade did not — a fee of 9 M€ beside a bonus of one would read «expected +1,
 * applied −8»: the row ticks, nothing flies off the cell, the story is filed untold.
 *
 * Read off the SAME outcome the stage prints («ОПЛАТА», «ВЫ ПОЛУЧИТЕ») — the trade is never counted a second time. Pure.
 */
import {Payment} from '@/common/inputs/Payment';
import {TradeOutcomeChip} from '@/client/components/colonies/colonyTradePlan';
import {PAYMENT_RAIL_ROWS} from '@/client/console/consoleActionCommit';
import {isStandardResource, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';

export function tradeKnownRailMoves(
  outcome: {cost: ReadonlyArray<TradeOutcomeChip>, gains: ReadonlyArray<TradeOutcomeChip>},
  /** The M€ fee as the player DIALLED it (Helion's heat…): it settles the fee's M€ chip in other rows. */
  dialled?: {fee: number, paid: Payment},
): Record<string, number> {
  const known: Record<string, number> = {};
  const add = (channel: 'stock' | 'production', resource: string, amount: number): void => {
    if (amount !== 0 && isStandardResource(resource)) {
      const row = railRowKey({channel, resource});
      known[row] = (known[row] ?? 0) + amount;
    }
  };
  for (const chip of [...outcome.cost, ...outcome.gains]) {
    if (chip.icon !== undefined) {
      add(chip.production === true ? 'production' : 'stock', chip.icon, chip.direction === 'cost' ? -chip.amount : chip.amount);
    }
  }
  if (dialled !== undefined) {
    add('stock', 'megacredits', dialled.fee);
    for (const resource of PAYMENT_RAIL_ROWS) {
      add('stock', resource, -(dialled.paid[resource] ?? 0));
    }
  }
  return Object.fromEntries(Object.entries(known).filter(([, amount]) => amount !== 0));
}
