import {IGame} from '../IGame';

/**
 * THE TABLE WAS TAKEN BACK TO AN OLDER SAVE, and the pages at it are to be told: `undoCount` is what tells them (`/api/waitingfor` asks «is there
 * anything newer than mine?», and an older save is not). Counted on from the LIVE table, never from the save: that one was written before the
 * table was ever taken back, so the second rollback to one place said the first one's number again and no open page heard of it.
 */
export function countTakenBack(game: IGame, live: Pick<IGame, 'undoCount'>): void {
  game.undoCount = Math.max(game.undoCount, live.undoCount) + 1;
}
