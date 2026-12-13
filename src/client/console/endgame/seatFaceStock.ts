import {Color} from '@/common/Color';
import {CardModel} from '@/common/models/CardModel';
import {ViewModel} from '@/common/models/PlayerModel';
import type {ConsoleEndgameFace} from '@/client/console/endgame/consoleEndgameModel';

/**
 * WHAT LIES ON A SEAT'S CORPORATION — a face drawn without its card's own model prints the count a fresh card has: a
 * Celestic that closed the game with eight floaters stood on the final sheet with «0» on its capsule, two tabs away from
 * the podium where the same face said eight. Every face of a SEAT asks here.
 */
type SeatView = Pick<ViewModel, 'players' | 'game'>;

/** The seat's corporation card as it stands on the table (`undefined` — a bot's seat, a corpless one, no view at hand). */
export function seatFaceCard(view: SeatView | undefined, color: Color, face: ConsoleEndgameFace | undefined): CardModel | undefined {
  if (view === undefined || face?.kind !== 'card') {
    return undefined;
  }
  return view.players.find((p) => p.color === color)?.tableau.find((c) => c.name === face.name);
}

/** The bot corporation's live stock — the one MarsBot seat of a bot game. */
export function seatBotStock(view: SeatView | undefined): number {
  return view?.game.automa?.corporation?.resources ?? 0;
}
