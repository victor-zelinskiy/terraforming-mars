/*
 * THE DRAFT WORKSPACE'S PURCHASE ARITHMETIC — the members of `ConsoleDraftWorkspace.vue` its unit spec runs against a
 * stub (`consoleBuyCost.spec.ts`: WHICH number each of them reads — the server's `cardCost`, never a card's play cost).
 *
 * Each function is the member's body with the workspace handed in as a PORT (`self`) — exactly the fields that body
 * reads (`Pick<DraftWorkspacePort, …>`). A body that reads another of these members reads it THROUGH the port, so a
 * stub may answer for it. The component builds the port once (accessors over its prop, its refs and its computeds) and
 * each member there is a one-line delegate; a spec hands a stub.
 *
 * `megacreditsAfterPurchase` lives here ALONE: nothing in the component reads it (the remainder the player sees is the
 * wallet plate's `after` — `draftReadingModel.draftWalletOf`), the spec still runs it beside the gate it must agree with.
 */
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {megacreditsAvailable} from '@/client/console/paymentPlan';

/** One workspace zone — what the staging area is showing right now. */
export type DraftZone = 'pick' | 'wait' | 'buy' | 'pay' | 'inspect' | 'done';

/** What the purchase's arithmetic reads of the workspace. */
export type DraftWorkspacePort = {
  readonly playerView: PlayerViewModel,
  /** Pick-stage picks (keep-2 rounds) and buy-stage picks — the purchase reads their count. */
  readonly picks: ReadonlyArray<CardName>,
  /** The one visible layer of the staging area. */
  readonly zone: DraftZone,
  readonly buyCostPerCard: number,
  readonly buyTotal: number,
  readonly megacreditsOnHand: number,
};

// ── purchase economics (server-identical: ChooseCards charges
//    selected.length × player.cardCost) ─────────────────────────────
/**
 * THE WAIT SAYS EACH THING ONCE (2026-12-05). The wait's lane names what is awaited and from whom («Следующий пакет —
 * от игрока …»); the reading row under the shelf used to say «Ждём остальных игроков» beside it — the same fact with
 * less in it, on a screen whose command bar and top strip already say «we wait» in the console's own voice. The row
 * is silent on the wait whenever the lane can name the giver; the generic line stands only when it cannot (a reload
 * into a wait whose neighbour is not known yet).
 */
export function draftWaitIdleLine(zone: DraftZone, laneNamesGiver: boolean): string {
  return zone === 'wait' && !laneNamesGiver ? 'Waiting for the other players' : '';
}

export function buyCostPerCard(self: Pick<DraftWorkspacePort, 'playerView'>): number {
  return self.playerView.thisPlayer.cardCost;
}

export function buyTotal(self: Pick<DraftWorkspacePort, 'picks' | 'buyCostPerCard'>): number {
  return self.picks.length * self.buyCostPerCard;
}

export function megacreditsOnHand(self: Pick<DraftWorkspacePort, 'playerView'>): number {
  return megacreditsAvailable(self.playerView.thisPlayer);
}

export function megacreditsAfterPurchase(self: Pick<DraftWorkspacePort, 'megacreditsOnHand' | 'buyTotal'>): number {
  return self.megacreditsOnHand - self.buyTotal;
}

export function buyAffordable(self: Pick<DraftWorkspacePort, 'zone' | 'buyTotal' | 'megacreditsOnHand'>): boolean {
  return self.zone !== 'buy' || self.buyTotal <= self.megacreditsOnHand;
}
