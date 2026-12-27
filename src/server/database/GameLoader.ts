import prometheus from 'prom-client';
import {Database} from './Database';
import {Game} from '../Game';
import {IGame} from '../IGame';
import {PlayerId, GameId, SpectatorId, isGameId, ParticipantId} from '../../common/Types';
import {IGameLoader} from './IGameLoader';
import {GameIdLedger} from './IDatabase';
import {Cache} from './Cache';
import {MultiMap} from 'mnemonist';
import {timeAsync} from '../utils/timer';
import {durationToMilliseconds} from '../utils/durations';
import {CacheConfig} from './CacheConfig';
import {Clock} from '../../common/Timer';
import {RealtimeHub} from '../server/realtime/RealtimeHub';
import {LobbyIndex} from '../models/lobbyIndex';
import {reportServerError} from '../diagnostics/serverDiagnostics';
import {adoptLoadedBase, journalBaseOf, rebaseAnswerJournal, tableRebuildInProgress} from '../inputs/answerJournal';
import {countTakenBack} from './takenBack';

const metrics = {
  initialize: new prometheus.Gauge({
    name: 'gameloader_initialize',
    help: 'Time to load all games',
    registers: [prometheus.register],
  }),
  evictions: new prometheus.Counter({
    name: 'gameloader_evictions',
    help: 'Game evictions count',
    registers: [prometheus.register],
  }),
  logsTrimmed: new prometheus.Counter({
    name: 'game_log_trimmed',
    help: 'Number of resident game logs dropped from memory while idle',
    registers: [prometheus.register],
  }),
  logsRestored: new prometheus.Counter({
    name: 'game_log_restored',
    help: 'Number of resident game logs reloaded from the database on access',
    registers: [prometheus.register],
  }),
  gamesCreated: new prometheus.Counter({
    name: 'game_created',
    help: 'Number of games created',
    labelNames: ['players'],
    registers: [prometheus.register],
  }),
  gamesFinished: new prometheus.Counter({
    name: 'game_finished',
    help: 'Number of games finished',
    labelNames: ['players'],
    registers: [prometheus.register],
  }),
  gamesPurged: new prometheus.Counter({
    name: 'game_purged',
    help: 'Number of games deleted because they are too old',
    registers: [prometheus.register],
  }),
  expiredSessionsDeleted: new prometheus.Counter({
    name: 'expired_sessions_deleted',
    help: 'Number of expired sessions deleted from storage',
    registers: [prometheus.register],
  }),
  gamesInMemory: new prometheus.Gauge({
    name: 'games_in_memory',
    help: 'Number of games currently loaded in memory',
    labelNames: ['has_log'],
    registers: [prometheus.register],
    collect() {
      const counts = GameLoader.getLoadedGameCount();
      this.set({has_log: 'true'}, counts.untrimmed);
      this.set({has_log: 'false'}, counts.trimmed);
    },
  }),
  idleTime: new prometheus.Gauge({
    name: 'games_idle_time_seconds',
    help: 'Point-in-time distribution of idle time (seconds since last access) across games resident in memory, as cumulative histogram-style buckets. This is a snapshot gauge, not a cumulative histogram.',
    labelNames: ['le'],
    registers: [prometheus.register],
    collect() {
      GameLoader.collectIdleTimes(this);
    },
  }),
};

/**
 * Loads games from javascript memory or database
 * Loads games from database sequentially as needed
 */
export class GameLoader implements IGameLoader {
  private static instance: GameLoader;

  private cache: Cache;
  private readonly config: CacheConfig;
  private readonly clock: Clock;
  private purgedGames: Array<GameId>;
  /** Games whose save threw on load — each reported once (`getGame`). */
  private readonly unloadable = new Set<GameId>();

  private constructor(config: CacheConfig, clock: Clock) {
    this.config = config;
    this.clock = clock;
    this.cache = new Cache(config, clock);
    this.cache.on('evicted', (count: number) => metrics.evictions.inc(count));
    this.cache.on('trimmed', (count: number) => metrics.logsTrimmed.inc(count));
    this.purgedGames = [];
    timeAsync(this.cache.load())
      .then((v) => {
        metrics.initialize.set(v.duration);
      });
  }

  public static getInstance(): IGameLoader {
    if (!GameLoader.instance) {
      const config = parseConfigString(process.env.GAME_CACHE ?? '');
      GameLoader.instance = new GameLoader(config, new Clock());
    }
    return GameLoader.instance;
  }

  public static newTestInstance(config: CacheConfig, clock: Clock): GameLoader {
    return new GameLoader(config, clock);
  }

  public static getLoadedGameCount(): {trimmed: number, untrimmed: number} {
    return GameLoader.instance?.cache.countLoadedGames() ?? {trimmed: 0, untrimmed: 0};
  }

  public static getIdleTimes(): Array<number> {
    const loader = GameLoader.getInstance();
    return loader instanceof GameLoader ? loader.cache.idleTimes() : [];
  }

  // Populates `gauge` with the cumulative histogram-style distribution of
  // resident-game idle time (seconds since last access) across fixed buckets.
  public static collectIdleTimes(gauge: prometheus.Gauge<'le'>): void {
    const bucketBoundsSeconds = [60, 300, 900, 1800, 3600, 10800, 21600, 86400, Infinity];
    const idleSeconds = GameLoader.getIdleTimes().map((millis) => millis / 1000);
    for (const le of bucketBoundsSeconds) {
      const count = idleSeconds.filter((seconds) => seconds <= le).length;
      gauge.set({le: le === Infinity ? '+Inf' : String(le)}, count);
    }
  }

  public resetForTesting(): void {
    this.cache = new Cache(this.config, this.clock);
    this.cache.load();
  }

  /**
   * Returns the time in milliseconds since `gameId` was last accessed, or
   * undefined if the game is not resident in memory.
   */
  public idleTimeMillis(gameId: GameId): number | undefined {
    return this.cache.idleTimeMillis(gameId);
  }

  public async add(game: IGame): Promise<void> {
    const d = await this.cache.getGames();
    const isNew = !d.games.has(game.id);
    d.games.set(game.id, game);
    this.cache.touch(game.id);
    if (game.spectatorId !== undefined) {
      d.participantIds.set(game.spectatorId, game.id);
    }
    for (const player of game.players) {
      d.participantIds.set(player.id, game.id);
    }
    if (isNew) {
      metrics.gamesCreated.inc({players: String(game.players.length)});
    }
    // A CREATED game must reach the lobby immediately: this is the bump that
    // pushes «a new game appeared» to every menu sitting on the lobby channel.
    LobbyIndex.getInstance().recordGame(game);
  }

  public peek(gameId: GameId): IGame | undefined {
    return this.cache.peek(gameId);
  }

  public replaceResident(stale: IGame, rebuilt: IGame): boolean {
    return this.cache.replaceResident(stale, rebuilt);
  }

  public async getIds(): Promise<Array<GameIdLedger>> {
    const d = await this.cache.getGames();
    const map = new MultiMap<GameId, ParticipantId>();
    d.participantIds.forEach((gameId, participantId) => map.set(gameId, participantId));
    const arry: Array<[GameId, Array<PlayerId | SpectatorId>]> = Array.from(map.associations());
    return arry.map(([gameId, participantIds]) => ({gameId, participantIds}));
  }

  public async isCached(gameId: GameId): Promise<boolean> {
    const d = await this.cache.getGames();
    return d.games.get(gameId) !== undefined;
  }

  public async getGame(id: GameId | PlayerId | SpectatorId, forceLoad: boolean = false): Promise<IGame | undefined> {
    const d = await this.cache.getGames();
    const gameId = isGameId(id) ? id : d.participantIds.get(id);
    if (gameId === undefined) {
      return undefined;
    }

    // 1. Check the cache as long as forceLoad isn't true.
    const cached = d.games.get(gameId);
    if (forceLoad === false && cached !== undefined) {
      this.cache.touch(gameId);
      // An idle sweep may have dropped the log to save memory (see Cache.trimIdleLogs).
      // Reload it from the database before returning so callers never see or persist a
      // truncated log.
      if (cached.gameLog.length === 0) {
        await this.restoreGameLog(cached);
      }
      return cached;
    }

    // 2. The game isn't cached. If it's in the database, there will still be an entry
    // for it in the cache.
    if (d.games.has(gameId)) {
      try {
        const serializedGame = await Database.getInstance().getGame(gameId);
        if (serializedGame === undefined) {
          console.error(`GameLoader:loadGame: game ${gameId} not found`);
          return undefined;
        }
        // (The row is what the answer journal goes back to until the game saves — taken before `deserialize` makes the
        // row's arrays the game's own.)
        const base = journalBaseOf(serializedGame);
        const game = Game.deserialize(serializedGame);
        adoptLoadedBase(game, base);
        await this.add(game);
        console.log(`GameLoader loaded game ${gameId} into memory from database`);
        // Restart / eviction recovery: if this game was loaded while a MarsBot
        // turn was pending (its scheduler timer died with the previous process /
        // eviction), re-arm the deferred resolve so it can never stay stuck.
        this.recoverBotTurn(game);
        return game;
      } catch (e) {
        console.error('GameLoader:loadGame', e);
        // A SAVE THAT CANNOT BE LOADED is a table every page of which answers «cannot find game» for ever — said, once
        // per game (every poll of every page retries the load): until FREEZE ZERO this line was the only trace.
        if (!this.unloadable.has(gameId)) {
          this.unloadable.add(gameId);
          reportServerError('loading a game from its save', e);
        }
        return undefined;
      }
    }

    // Otherwise the game ID isn't valid.
    return undefined;
  }

  /**
   * Reloads the `gameLog` for a resident game whose log was dropped by an idle sweep.
   * The database copy always retains the full log; we read that copy and move its log
   * onto the live game object rather than deserializing the whole game.
   */
  private async restoreGameLog(game: IGame): Promise<void> {
    const serializedGame = await Database.getInstance().getGame(game.id);
    game.gameLog = serializedGame.gameLog;
    metrics.logsRestored.inc();
  }

  public async restoreGameAt(gameId: GameId, saveId: number): Promise<IGame> {
    const current = await this.getGame(gameId);
    if (current === undefined) {
      console.error('GameLoader cannot find game ' + gameId);
      throw new Error('Cannot find game');
    }
    const currentSaveId = current.lastSaveId;
    const deletes = (currentSaveId - saveId) - 1;
    if (deletes > 0) {
      await Database.getInstance().deleteGameNbrSaves(gameId, deletes);
    }
    const serializedGame = await Database.getInstance().getGame(gameId);
    const base = journalBaseOf(serializedGame);
    const game = Game.deserialize(serializedGame);
    adoptLoadedBase(game, base);
    await this.add(game);
    countTakenBack(game, current);
    this.notifyGameStateChanged(game);
    return game;
  }

  // Bot-turn pacing hooks. Lazy-required so GameLoader keeps NO static edge to
  // the automa turn resolver (avoids any module-init cycle) — both are
  // singletons resolved at call time. Best-effort: pacing must never break
  // loading / completion / deletion of a game.
  private recoverBotTurn(game: IGame): void {
    try {
      const {BotTurnScheduler} = require('../automa/BotTurnScheduler');
      BotTurnScheduler.getInstance().recoverIfNeeded(game);
    } catch (err) {
      console.error('bot-turn recovery failed', err);
    }
  }

  private forgetBotTurn(gameId: GameId): void {
    try {
      const {BotTurnScheduler} = require('../automa/BotTurnScheduler');
      BotTurnScheduler.getInstance().forget(gameId);
    } catch {
      // pacing cleanup is best-effort
    }
  }

  public mark(gameId: GameId) {
    this.cache.mark(gameId);
  }

  public sweep(): void {
    this.cache.sweep();
  }

  public async completeGame(game: IGame) {
    const database = Database.getInstance();
    await database.saveGame(game);
    // Game-end belt-and-braces: this path persists directly via the database
    // (bypassing saveGame), so broadcast the END state explicitly. The END is
    // usually already observable via the phase-transition saves + the final
    // action, so this is a redundant certainty hook (empty-room no-op).
    this.notifyGameStateChanged(game);
    this.forgetBotTurn(game.id);
    try {
      this.mark(game.id);
      await database.markFinished(game.id);
      metrics.gamesFinished.inc({players: String(game.players.length)});
      await this.maintenance();
    } catch (err) {
      console.error(err);
    }
  }

  public saveGame(game: IGame): Promise<void> {
    if (this.purgedGames.includes(game.id)) {
      throw new Error('This game no longer exists');
    }
    // A table being REBUILT (`inputs/answerRollback.ts`) writes nothing over the live one's saves — whichever road it
    // saved by (`Game.save` already declines; the game's end calls here directly).
    if (tableRebuildInProgress()) {
      return Promise.resolve();
    }
    // The save is the answer journal's new base (`inputs/answerJournal.ts`) — taken as the database is about to take it.
    rebaseAnswerJournal(game);
    return Database.getInstance().saveGame(game).then(() => {
      this.notifyGameStateChanged(game);
    });
  }

  /**
   * Realtime: broadcast a generic invalidation for the game's CURRENT observable
   * version — `gameAge` / `undoCount`, the exact signal `/api/waitingFor`
   * compares. Called from THREE places so every player-observable transition is
   * seen over WS without waiting on the fallback poll:
   *   1. after a save (saveGame) — player input, draft, phase transitions;
   *   2. after an undo (restoreGameAt);
   *   3. directly for a fully-resolved action that advanced `gameAge` but is
   *      NOT persisted — an intermediate action with undo disabled
   *      (Game.notifyStateChange, from Player.takeAction). Without (3) the first
   *      of a two-action turn (e.g. a tile placement) was invisible to opponents
   *      until the turn ended.
   * A broadcast failure must never break the caller; an empty room is a no-op.
   */
  public notifyGameStateChanged(game: IGame): void {
    // The lobby listing shows generation / phase / whose turn it is, so every
    // observable transition refreshes the index too. The index only bumps its
    // revision when something a LISTING shows actually moved, so an ordinary
    // in-turn save does not wake every menu on the network.
    LobbyIndex.getInstance().recordGame(game);
    try {
      RealtimeHub.getInstance().invalidate({
        gameId: game.id,
        gameAge: game.gameAge,
        undoCount: game.undoCount,
        phase: game.phase,
      });
    } catch (err) {
      console.error('realtime invalidate failed', err);
    }
  }

  public async deleteGame(gameId: GameId): Promise<void> {
    this.forgetBotTurn(gameId);
    await this.cache.deleteGame(gameId);
    // Guard against a concurrent save re-creating the game we just deleted.
    if (!this.purgedGames.includes(gameId)) {
      this.purgedGames.push(gameId);
    }
    LobbyIndex.getInstance().drop(gameId);
    await Database.getInstance().deleteGame(gameId);
  }

  public async maintenance() {
    const database = Database.getInstance();
    // Campaign mode (D11): missions of an unfinished campaign are exempt from
    // the age purge — a long interlude must not eat the active mission.
    // Lazily required (CampaignManager → Game → GameLoader would cycle).
    let protectedIds: ReadonlyArray<GameId> = [];
    try {
      const {CampaignManager} = require('../campaign/CampaignManager');
      protectedIds = await CampaignManager.getInstance().protectedGameIds();
    } catch (err) {
      // Fail open: purge proceeds without exemptions rather than crashing.
    }
    const purgedGames = await database.purgeUnfinishedGames(undefined, protectedIds);
    this.purgedGames.push(...purgedGames);
    for (const gameId of purgedGames) {
      LobbyIndex.getInstance().drop(gameId);
    }
    metrics.gamesPurged.inc(purgedGames.length);
    await database.compressCompletedGames();
    const prunedSessions = await database.deleteExpiredSessions();
    metrics.expiredSessionsDeleted.inc(prunedSessions);
  }
}

function parseConfigString(stringValue: string): CacheConfig {
  const options: CacheConfig = {
    sweep: 'manual', // default is manual
    evictMillis: durationToMilliseconds('15m'),
    sleepMillis: durationToMilliseconds('5m'),
    idleMillis: durationToMilliseconds('1h'),
  };
  const parsed = Object.fromEntries((stringValue ?? '').split(';').map((s) => s.split('=', 2)));
  if (parsed.sweep === 'auto' || parsed.sweep === 'manual') {
    options.sweep = parsed.sweep;
  } else if (parsed.sweep !== undefined) {
    throw new Error('invalid sweep option from GAME_CACHE: ' + parsed.sweep);
  }
  const evictMillis = durationToMilliseconds(parsed.eviction_age);
  if (!isNaN(evictMillis)) {
    options.evictMillis = evictMillis;
  }
  const sleepMillis = durationToMilliseconds(parsed.sweep_freq);
  if (!isNaN(sleepMillis)) {
    options.sleepMillis = sleepMillis;
  }
  // Set idle_age=0s to disable idle eviction; a bare 0 parses to NaN and is ignored.
  const idleMillis = durationToMilliseconds(parsed.idle_age);
  if (!isNaN(idleMillis)) {
    options.idleMillis = idleMillis;
  }
  return options;
}
