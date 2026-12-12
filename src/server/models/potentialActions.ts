import {IPlayer} from '../IPlayer';
import {PotentialActionsModel} from '../../common/models/PotentialActionsModel';
import {Phase} from '../../common/Phase';
import {DeltaProjectExpansion} from '../delta/DeltaProjectExpansion';
import {availablePartyActionCount, futilePartyActionCount} from '../parliament/ParliamentModel';
import {actionFutility} from './actionFutility';

/**
 * The TURN-INDEPENDENT availability projection of one player (see
 * {@link PotentialActionsModel}): what they could do if it were their action
 * window right now.
 *
 * Every number is delegated to the real domain validator — this module owns NO
 * rule of its own, and must never grow one. It exists so the four numbers are
 * computed in ONE place, from the same code the engine executes with, instead of
 * being re-derived per surface (which is how the client ended up guessing "you
 * cannot afford it" at a player holding 510 M€).
 *
 * READ-ONLY with respect to game state. `getPlayableCards` / `canPlay` refresh a
 * card's EPHEMERAL `warnings` / `additionalProjectCosts` exactly as the action
 * menu and `unplayableReasons` already do on every model build — no lasting
 * effect, and the serializer re-runs them afterwards anyway.
 */
export function potentialActions(player: IPlayer): PotentialActionsModel {
  // THE GAME ASKS ONE THING MORE — the last greeneries: no card, no action, no trade is ever possible again, whatever the
  // wallet says («ДЕЙСТВИЯ 5» and a lit «КАРТЫ 5/7» stood over «КОНЕЦ ПАРТИИ · Финальное озеленение»).
  // …AND SO IS THE GENERATION OF A PLAYER WHO HAS PASSED: «ДЕЙСТВИЯ 2» glowed green beside «СПАСОВАЛ», and nothing of it
  // could be done before the next one — whose income, cards and spent actions are other numbers.
  if (player.game.finalGreeneryInProgress() || player.game.phase === Phase.END || player.game.hasPassedThisActionPhase(player)) {
    return {
      playableCards: 0, cardActions: 0, futileCardActions: 0, hydroAdvance: 0, colonyTrades: 0,
      ...(player.game.parliament !== undefined ? {partyActions: 0, futilePartyActions: 0} : {}),
    };
  }
  const cardActions = player.getPlayableActionCards();
  const model: PotentialActionsModel = {
    playableCards: player.getPlayableCards().length,
    cardActions: cardActions.length,
    // Of those, the ones that would change NOTHING now (`actionFutility.ts` — the one verdict; still counted above).
    futileCardActions: cardActions.filter((card) => actionFutility(player, card)?.verdict !== undefined).length,
    hydroAdvance: potentialHydroAdvance(player) ? 1 : 0,
    colonyTrades: player.colonies.potentialTradeCount(),
  };
  // The Mars Parliament's party actions (Turmoil Redux) — the parliament's own
  // verdict per action, the very one the action menu lists them by.
  if (player.game.parliament !== undefined) {
    model.partyActions = availablePartyActionCount(player);
    model.futilePartyActions = futilePartyActionCount(player);
  }
  return model;
}

/**
 * A Hydronetwork («Гидросеть») advance is possible by the RULES: the expansion
 * is in this game, the player has track progress, they have not advanced this
 * generation, and at least one destination is legally reachable AND payable
 * (`maxSteps` folds energy, the per-position tag path incl. wilds, and VP-slot
 * occupancy into one authoritative answer).
 *
 * The player's action window is deliberately NOT part of this — it is the one
 * thing `PublicPlayerModel.canAdvanceDelta` adds on top.
 */
export function potentialHydroAdvance(player: IPlayer): boolean {
  return player.game.gameOptions.deltaProjectExpansion === true &&
    player.deltaProjectData !== undefined &&
    player.deltaProjectData.usedThisGeneration !== true &&
    DeltaProjectExpansion.maxSteps(player) > 0;
}
