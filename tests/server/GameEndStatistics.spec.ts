import {expect} from 'chai';
import {GameOptions} from '../../src/server/game/GameOptions';
import {Score} from '../../src/server/IGame';
import {GameId} from '../../src/common/Types';
import {Phase} from '../../src/common/Phase';
import {ServerDiagSignal, setServerDiagnosticsSink} from '../../src/server/diagnostics/serverDiagnostics';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {restoreTestDatabase, setTestDatabase} from '../testing/setup';
import {testGame} from '../TestGame';

/*
 * A GAME IS OVER WHATEVER THE STATISTICS SAY. The end of a game wrote its results first — a file of the desktop's, a
 * row of a database — and only then became the end; a write that failed (a full disk, a file an antivirus holds)
 * threw out of `gotoEndGame`, and the game was never over: nobody asked, no final scoring, the table dead for ever
 * (found by the engine fuzz's campaigns, whose in-memory database could not keep results).
 */
class NoRoomDatabase extends InMemoryDatabase {
  public override saveGameResults(_gameId: GameId, _players: number, _generations: number, _gameOptions: GameOptions, _scores: Array<Score>): void {
    throw Object.assign(new Error('ENOSPC: no space left on device, write'), {code: 'ENOSPC'});
  }
}

describe('a game ends whatever becomes of its statistics', () => {
  const said: Array<ServerDiagSignal> = [];
  beforeEach(() => {
    said.length = 0;
    setServerDiagnosticsSink((signal) => said.push(signal));
  });
  afterEach(() => {
    setServerDiagnosticsSink(undefined);
    restoreTestDatabase();
  });

  it('the results that can\'t be written are said — and the game is over', async () => {
    setTestDatabase(new NoRoomDatabase());
    const [game] = testGame(2, {}, '-no-room');
    game.phase = Phase.PRODUCTION;
    const real = console.error;
    console.error = () => {};
    let failed: unknown;
    try {
      await (game as unknown as {gotoEndGame: () => Promise<void>}).gotoEndGame();
    } catch (err) {
      failed = err;
    } finally {
      console.error = real;
    }
    expect(failed, 'nothing came out of the end of the game').to.eq(undefined);
    expect(game.phase).to.eq(Phase.END);
    expect(said.map((signal) => signal.text).join('\n'), 'and what could not be written was reported').to.include('ENOSPC');
  });

  it('where the results are written, they still are', async () => {
    const kept: Array<{players: number, scores: number}> = [];
    class Database extends InMemoryDatabase {
      public override saveGameResults(_gameId: GameId, players: number, _generations: number, _gameOptions: GameOptions, scores: Array<Score>): void {
        kept.push({players, scores: scores.length});
      }
    }
    setTestDatabase(new Database());
    const [game] = testGame(2, {}, '-written');
    await (game as unknown as {gotoEndGame: () => Promise<void>}).gotoEndGame();
    expect(game.phase).to.eq(Phase.END);
    expect(kept).to.deep.eq([{players: 2, scores: 2}]);
    expect(said).to.deep.eq([]);
  });
});
