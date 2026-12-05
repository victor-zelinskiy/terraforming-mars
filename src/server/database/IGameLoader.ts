import {IGame} from '../IGame';
import {PlayerId, GameId, SpectatorId} from '../../common/Types';
import {GameIdLedger} from './IDatabase';

/**
 * Loads games from javascript memory or database
 * Loads games from database sequentially as needed
 */
export interface IGameLoader {
  add(game: IGame): Promise<void>;
  getIds(): Promise<Array<GameIdLedger>>;
  /**
   * Fetches a game from the GameLoader cache.
   *
   * @param {GameId | PlayerId | SpectatorId} id the id of the game to retrieve, or
   * one of its player ids, or its spectator id.
   * @param {boolean} forceLoad (default is false.) When true always load from the database,
   * which refreshes the cache. This should never be true during an active game except when
   * doing an adminstrative rollback. Don't even make this true for normal game undos.
   * That's what `restoreGameAt` is for.
   */
  getGame(id: GameId | PlayerId | SpectatorId, forceLoad?: boolean): Promise<IGame | undefined>;
  /**
   * The RESIDENT instance of a game, or undefined when it is not in memory.
   *
   * Unlike {@link getGame} this never loads, never awaits and — deliberately —
   * never TOUCHES the cache: it is for bulk read-only sweeps (the lobby index)
   * that must not reset every game's idle clock and defeat idle eviction.
   */
  peek(gameId: GameId): IGame | undefined;
  /**
   * Put `rebuilt` in the place of the RESIDENT `stale` — synchronously, and only while `stale` is the instance the
   * loader serves (`false` otherwise, and nothing changes). The answer rollback's swap (`inputs/answerRollback.ts`):
   * a table rebuilt from its last save after an answer threw half-way. Optional — a loader without it has no swap,
   * and the rollback says so instead of rebuilding.
   */
  replaceResident?(stale: IGame, rebuilt: IGame): boolean;
  /**
   * Reload a game at a specific version, deleting all versions ahead of it.
   *
   * @param {GameId} gameId the id of the game to retrieve
   * @param {number} saveId the save id to load
   */
  restoreGameAt(gameId: GameId, saveId: number): Promise<IGame>;
  /**
   * Mark a game to be purged from the cache. It will be
   * purged a a future call to `sweep`.
   *
   * @param {GameId} gameId the game to be removed from the cache. Only call this for completed games.
   */
  mark(gameId: GameId): void;

  /**
   * Permanently deletes a game: removes it from the in-memory cache and from
   * the database. After this resolves the game no longer appears in `getIds()`
   * and is no longer loadable. Used by the administrative games-overview page.
   *
   * @param {GameId} gameId the game to delete.
   */
  deleteGame(gameId: GameId): Promise<void>;

  /**
   * Saves a game (but takes into account that the game might have already been purged.)
   *
   * Do not call IDatabase.saveGame directly in a running system.
   */
  saveGame(game: IGame): Promise<void>;
  completeGame(game: IGame): Promise<void>;
  maintenance(): Promise<void>;

  /**
   * Broadcast a realtime "game state advanced" invalidation for the game's
   * current observable version (gameAge/undoCount) without persisting. Used for
   * a fully-resolved action that bumped gameAge but is not being saved, so WS
   * clients see it immediately rather than on the fallback poll.
   */
  notifyGameStateChanged(game: IGame): void;
}
