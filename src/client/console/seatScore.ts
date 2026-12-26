/*
 * WHOSE SCORE IS OPEN — the one answer for every console surface that shows a seat's victory points (the rail's cap, the dossier's panel,
 * the score explorer, the extras).
 *
 * Mine always; the bot's always (its state is open information — the server ships its real breakdown); a rival's where the game's option
 * says so — AND ONCE THE FINALE HAS TOLD IT. The option hides a score «until the end of the game», and four copies of this rule knew the
 * option and not the end: with the podium behind it, the information screen still said «the score opens at the final scoring» (2026-12-26).
 * Told, not merely over: while the ceremony still counts, a rival's total anywhere else would give the winner away.
 */
import type {PublicPlayerModel} from '@/common/models/PlayerModel';
import type {GameModel} from '@/common/models/GameModel';
import {Phase} from '@/common/Phase';
import {consoleEndgameUi} from '@/client/console/endgame/consoleEndgameState';

export function seatScoreOpen(game: Pick<GameModel, 'phase' | 'gameOptions'>, seat: Pick<PublicPlayerModel, 'color' | 'isMarsBot'>, viewer: Pick<PublicPlayerModel, 'color'>): boolean {
  return seat.color === viewer.color || seat.isMarsBot === true || game.gameOptions.showOtherPlayersVP === true ||
    (game.phase === Phase.END && consoleEndgameUi.phase === 'actions');
}
