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
 * (`PlayerViewModel.railGains`), so two views say what the seat was PAID between them and — by what the row moved — what it
 * LOST; what the block's seeders hold together on either side may never be more. The sides are judged apart: a price in the
 * same answer would otherwise cover a lie of its own size. A price that LEFT the row before the commit (a tile's, flown off
 * the digits) is no promise of a gain: its departure hold is taken off both readings. Who lied is read off the transfer
 * trail beside the line. It names and cures nothing: the row still ends on the committed number.
 *
 * THE CARDS' COUNTERS are judged with the rows: the satellite reads `total − held` by the kind of resource, so a token flown
 * to a card the server has not paid yet dips the cell and puts it back — and the count steps up later, with nothing to
 * explain it (#409: a trade's floaters, their target parked behind the settlement's discard).
 *
 * The other direction — a gain no scene tells — is the story book's (`untold`), not this one's.
 */
import {PlayerViewModel, PublicPlayerModel} from '@/common/models/PlayerModel';
import {Resource} from '@/common/Resource';
import {invariantBroken} from '@/client/diagnostics/invariant';
import {getCard} from '@/client/cards/ClientCardManifest';
import {cardResourceKey, railRowKey, RATING_RAIL_KEY, ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {openHoldWitness, panelRewardHold, takeHoldWitness} from '@/client/console/resourceTransfer/consoleResourceTransfer';

export type RailLie = {row: string, side: 'gain' | 'loss', held: number, paid: number};
/** What the scenes hold on each row of the rail right now: gains still to land, losses still to leave. */
export type RailSides = {gain: Readonly<Record<string, number>>, loss: Readonly<Record<string, number>>};

export function railSides(departed: ReadonlyArray<ResourceTransferSpec> = []): RailSides {
  const rows = (stock: Readonly<Record<string, number>>, production: Readonly<Record<string, number>>): Record<string, number> => Object.fromEntries([
    ...Object.entries(stock).map(([resource, n]) => [railRowKey({channel: 'stock', resource}), n]),
    ...Object.entries(production).map(([resource, n]) => [railRowKey({channel: 'production', resource}), n]),
  ]);
  const gain = rows(panelRewardHold.stock, panelRewardHold.production);
  for (const spec of departed) {
    gain[railRowKey(spec)] = (gain[railRowKey(spec)] ?? 0) - spec.amount;
  }
  const loss = rows(panelRewardHold.stockLoss, panelRewardHold.productionLoss);
  for (const [side, cards] of [[gain, panelRewardHold.cardRes], [loss, panelRewardHold.cardResLoss]] as const) {
    for (const [resource, n] of Object.entries(cards)) {
      side[railRowKey({channel: 'card-resource', resource})] = n;
    }
  }
  return {gain, loss};
}

const CARDS = 'card-resource:';

/** The cards' counters of one kind (`card-resource:<kind>`), together — the satellite's cell counts them so. */
export function cardsHold(player: PublicPlayerModel, row: string): number {
  return player.tableau.reduce((sum, card) => {
    const type = card.resources === undefined ? undefined : getCard(card.name)?.resourceType;
    return type !== undefined && CARDS + cardResourceKey(type) === row ? sum + (card.resources ?? 0) : sum;
  }, 0);
}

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

/**
 * WHAT THE SERVER PAID ONTO ONE ROW BETWEEN TWO VIEWS — for a teller that promises before it knows: a preview says what a
 * card gives, the server says WHEN. `undefined` — nothing can be read (a server that does not count, or one that loaded
 * the game anew; a row the rail does not count): the teller keeps its own reading.
 */
export function paidOnRow(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined, row: string): number | undefined {
  const [counted, counts] = [before?.railGains, after?.railGains];
  if (before === undefined || after === undefined || counted === undefined || counts === undefined || before.id !== after.id) {
    return undefined;
  }
  const pool = row.startsWith(CARDS) ? {of: (player: PublicPlayerModel) => cardsHold(player, row)} : POOLS.find((each) => each.row === row);
  const gained = (counts[row] ?? 0) - (counted[row] ?? 0);
  // (A pool set outright — a loss and a gain in one write — is read by what it moved.)
  return pool === undefined || gained < 0 ? undefined : Math.max(gained, pool.of(after.thisPlayer) - pool.of(before.thisPlayer));
}

/** The rows the block's scenes hold more of, on either side, than the two views say was paid (pure). */
export function railLies(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined, was: RailSides, now: RailSides): Array<RailLie> {
  const [counted, counts] = [before?.railGains, after?.railGains];
  if (before === undefined || after === undefined || counted === undefined || counts === undefined || before.id !== after.id) {
    return [];
  }
  // (A count that FELL is a server that loaded the game anew: nothing between the two views can be read off it.)
  const cards = [...new Set([now.gain, now.loss].flatMap((side) => Object.keys(side)))].filter((row) => row.startsWith(CARDS))
    .map((row) => ({row, of: (player: PublicPlayerModel) => cardsHold(player, row)}));
  const pools = [...POOLS, ...cards];
  if (pools.some(({row}) => (counts[row] ?? 0) < (counted[row] ?? 0))) {
    return [];
  }
  return pools.flatMap(({row, of}): Array<RailLie> => {
    const moved = of(after.thisPlayer) - of(before.thisPlayer);
    // (A pool set outright — a loss and a gain in one write — is read by what it moved.)
    const gained = Math.max((counts[row] ?? 0) - (counted[row] ?? 0), moved);
    const held = (side: 'gain' | 'loss'): number => (now[side][row] ?? 0) - (was[side][row] ?? 0);
    return [
      ...(held('gain') > gained ? [{row, side: 'gain' as const, held: held('gain'), paid: gained}] : []),
      ...(held('loss') > gained - moved ? [{row, side: 'loss' as const, held: held('loss'), paid: gained - moved}] : []),
    ];
  });
}

/** ` — held by +2 seedTilePlacementRewardHold@…, +2 seedCardReactionHolds@…` — the holds of one row in the block, in order. */
function tellersOf(holds: ReturnType<typeof takeHoldWitness>, row: string): string {
  const of = holds.filter((hold) => hold.row === row).map((hold) => `${hold.amount > 0 ? '+' : '−'}${Math.abs(hold.amount)} ${hold.by}`);
  return of.length === 0 ? '' : ` — held by ${of.join(', ')}`;
}

/** The block's first word: what the scenes hold as it opens — and from here on, who holds what is written down. */
export function openRailBlock(departed: ReadonlyArray<ResourceTransferSpec> = []): RailSides {
  openHoldWitness();
  return railSides(departed);
}

/** The apply block's last word — the transport's and the poll's alike. `was` — the sides as the block opened. */
export function auditRailTruth(before: PlayerViewModel | undefined, after: PlayerViewModel | undefined, was: RailSides, now: RailSides = railSides()): void {
  const holds = takeHoldWitness();
  for (const lie of railLies(before, after, was, now)) {
    (globalThis as unknown as {process?: {stderr?: {write?: (t: string) => void}}}).process?.stderr?.write?.(`[probe] lie ${JSON.stringify({lie, phase: [before?.game.phase, after?.game.phase], age: [before?.game.gameAge, after?.game.gameAge], plants: [before?.thisPlayer.plants, after?.thisPlayer.plants], gains: [before?.railGains, after?.railGains], placed: [before?.game.tilePlacements, after?.game.tilePlacements], grants: [before?.game.aresAdjacencyGrants, after?.game.aresAdjacencyGrants], holds: [was, now]})}\n`);
    const channel = lie.row.startsWith(CARDS) ? 'card' : lie.row.startsWith('production:') ? 'production' : lie.row.endsWith(`:${RATING_RAIL_KEY}`) ? 'rating' : 'stock';
    const sign = lie.side === 'gain' ? '+' : '−';
    invariantBroken(`rail-truth:${channel}`, `${lie.row}: the scenes of one answer hold ${sign}${lie.held}, the server ${lie.side === 'gain' ? 'paid' : 'took'} ${sign}${lie.paid}${tellersOf(holds, lie.row)}`);
  }
}
