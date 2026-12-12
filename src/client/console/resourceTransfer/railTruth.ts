/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE RAIL's TRUTH — «shown +N, paid +M» named by the page itself (the owner, 2026-12-11: such a lie is our passes' to
 * find, never a game of theirs).
 *
 * Every scene that flies a gain HOLDS its row first: the rail reads `committed − held` until the token lands, and the chip
 * born there says what was held. The amounts come from two dozen tellers, each with a reading of its own — a preview
 * pinned at the press, a record, a printed number. Some check it against the two views (`verifyRailReward`), others never
 * did, and a wrong one reads as a wrong payout: the row dips below what it stood at and a chip of the wrong size flies.
 *
 * ONE JUDGE FOR ALL OF THEM, at the one place they all pass: the apply block. The server counts every gain of every row
 * (`PlayerViewModel.railGains`), so the difference between two views is what the seat was really PAID between them, the
 * losses of the same answer aside; what the block's seeders hold together may never be more. Who lied is read off the
 * transfer trail beside the line. It names and cures nothing: the row still ends on the committed number.
 *
 * The other direction — a gain no scene tells — is the story book's (`untold`), not this one's.
 */
import {PlayerViewModel, PublicPlayerModel} from '@/common/models/PlayerModel';
import {Resource} from '@/common/Resource';
import {invariantBroken} from '@/client/diagnostics/invariant';
import {railRowKey, RATING_RAIL_KEY} from '@/client/console/resourceTransfer/resourceTransferModel';

export type RailLie = {row: string, held: number, paid: number};

const POOLS: ReadonlyArray<{row: string, of: (player: PublicPlayerModel) => number}> = [
  ...([
    [Resource.MEGACREDITS, 'megacredits', 'megacreditProduction'], [Resource.STEEL, 'steel', 'steelProduction'],
    [Resource.TITANIUM, 'titanium', 'titaniumProduction'], [Resource.PLANTS, 'plants', 'plantProduction'],
    [Resource.ENERGY, 'energy', 'energyProduction'], [Resource.HEAT, 'heat', 'heatProduction'],
  ] as const).flatMap(([resource, stock, production]) => [
    {row: railRowKey({channel: 'stock', resource}), of: (player: PublicPlayerModel) => player[stock]},
    {row: railRowKey({channel: 'production', resource}), of: (player: PublicPlayerModel) => player[production]},
  ]),
  {row: railRowKey({channel: 'stock', resource: RATING_RAIL_KEY}), of: (player) => player.terraformRating},
];

/** The rows the block's scenes hold more of than the server paid between the two views (pure). */
export function railLies(
  before: PlayerViewModel | undefined, after: PlayerViewModel | undefined,
  heldBefore: Readonly<Record<string, number>>, heldAfter: Readonly<Record<string, number>>): Array<RailLie> {
  const [was, now] = [before?.railGains, after?.railGains];
  if (before === undefined || after === undefined || was === undefined || now === undefined || before.id !== after.id) {
    return [];
  }
  // (A count that FELL is a server that loaded the game anew: nothing between the two views can be read off it.)
  if (POOLS.some(({row}) => (now[row] ?? 0) < (was[row] ?? 0))) {
    return [];
  }
  return POOLS.flatMap(({row, of}) => {
    const held = (heldAfter[row] ?? 0) - (heldBefore[row] ?? 0);
    // (A pool set outright — a loss and a gain in one write — is read by what it moved.)
    const paid = Math.max((now[row] ?? 0) - (was[row] ?? 0), of(after.thisPlayer) - of(before.thisPlayer));
    return held > paid ? [{row, held, paid}] : [];
  });
}

/** The apply block's last word — the transport's and the poll's alike. */
export function auditRailTruth(
  before: PlayerViewModel | undefined, after: PlayerViewModel | undefined,
  heldBefore: Readonly<Record<string, number>>, heldAfter: Readonly<Record<string, number>>): void {
  for (const lie of railLies(before, after, heldBefore, heldAfter)) {
    const channel = lie.row.startsWith('production:') ? 'production' : lie.row.endsWith(`:${RATING_RAIL_KEY}`) ? 'rating' : 'stock';
    invariantBroken(`rail-truth:${channel}`, `${lie.row}: the scenes of one answer hold +${lie.held}, the server paid +${lie.paid}`);
  }
}
