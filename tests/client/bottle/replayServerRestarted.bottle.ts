/*
 * THE SERVER CAME BACK ON ITS LAST SAVE (FREEZE ZERO, 2026-12-26 — found by reading, no field record yet). The console that hosts
 * the game is restarted while the other player's page stays open. The game stands a few moves BEHIND what that page shows, and the
 * page asked the server only one thing: «is there anything newer than mine?». There was not, for every move until the count caught
 * up. It showed a table that was no more, and learned the truth from its own refused press: «The server has restarted. Click OK to
 * refresh this page».
 *
 * Walked with the real thing: the game goes on by the server's doors, the page follows, and then the server's game is replaced by
 * the one read back from the save. The page must stand on the server's table again by itself, take the player's next press, and say
 * nothing of it.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer, nodeRequire} from './bottleNode';

type ServerGame = {serialize(): unknown, gameAge: number, id: string};
type Loader = {getGame(id: string): Promise<ServerGame | undefined>, add(game: ServerGame): Promise<void>};

describe('replay · the server came back on its last save while the page stayed open', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });
  const loader = (): Loader => (nodeRequire()('./src/server/database/GameLoader.ts') as {GameLoader: {getInstance(): Loader}}).GameLoader.getInstance();
  const readBack = (save: string): ServerGame =>
    (nodeRequire()('./src/server/Game.ts') as {Game: {deserialize(save: unknown): ServerGame}}).Game.deserialize(JSON.parse(save));

  for (const asked of [true, false]) {
    it(`${asked ? 'the viewer\'s own turn' : 'the rival\'s turn'}: the page stands on the server's table again by itself, and goes on`, async () => {
      const table = bottleServer().bootNewGame(2, {}, '-restart');
      const [viewer, rival] = table.seats.map((seat) => seat.id);
      const truth = (seat: string) => bottleServer().seatTruth(seat);
      let seed = 3;
      const answer = async (seat: string, passChance?: number): Promise<void> => {
        await bottleServer().seatAnswersRandomly(seat, seed++, passChance);
      };
      // The opening of both seats by the doors: the page is not there yet.
      const inTurn = (): boolean => [viewer, rival].every((seat) => bottleServer().seatPlayed(seat).length > 0) &&
        (asked ? truth(viewer) : truth(rival)).waitingFor === 'or';
      for (let i = 0; i < 400 && !inTurn(); i++) {
        for (const seat of [viewer, rival]) {
          if (!inTurn() && truth(seat).waitingFor !== undefined) {
            await answer(seat, 0);
          }
        }
      }
      expect(inTurn(), 'the turn the save is made on').to.equal(true);
      const live: ConsoleBottle = await bootBottle(table);
      await live.advance(8_000);
      const game = await loader().getGame(table.gameId) as ServerGame;
      const save = JSON.stringify(game.serialize());

      // The game goes on, and the page with it — to a moment when the page shows what the save's own turn shows: a question of the
      // viewer's, or none. (With a question on it the page is told by the question's number; with none it had nothing to be told by.)
      const goneOn = (): boolean => game.gameAge >= (JSON.parse(save) as {gameAge: number}).gameAge + 12 && (truth(viewer).waitingFor !== undefined) === asked;
      for (let i = 0; i < 60 && !goneOn(); i++) {
        for (const seat of [viewer, rival]) {
          if (!goneOn() && truth(seat).waitingFor !== undefined) {
            await answer(seat, 0);
            await live.advance(3_000);
          }
        }
      }
      await live.advance(20_000);
      const shown = () => live.view() as unknown as {runId: string, game: {gameAge: number}, waitingFor?: {type: string}, thisPlayer: {megacredits: number, tableau: Array<{name: string}>}};
      expect(shown().game.gameAge, 'the premise: the page followed').to.equal(game.gameAge);
      expect(shown().waitingFor !== undefined, 'the premise: whose turn the page shows').to.equal(asked);

      // THE RESTART: the save read back stands in the game's place — and the page was drawn from another run.
      const back = readBack(save);
      await loader().add(back);
      shown().runId = 'r-before';
      expect(back.gameAge, 'the premise: the server is behind the page').to.be.lessThan(shown().game.gameAge);
      await live.advance(8_000);
      const now = await loader().getGame(table.gameId) as ServerGame;
      expect(shown().game.gameAge, 'the page shows the table the server has').to.equal(now.gameAge);
      expect(shown().thisPlayer.tableau.map((card) => card.name).sort()).to.deep.equal([...bottleServer().seatPlayed(viewer)].sort());
      expect(shown().runId, 'drawn from this very run').to.not.equal('r-before');
      expect(shown().waitingFor?.type).to.equal(truth(viewer).waitingFor);

      // …and the game goes on: the rival's next moves reach the page, move by move.
      for (let i = 0; i < 6; i++) {
        const seat = truth(viewer).waitingFor !== undefined ? viewer : rival;
        await answer(seat, 0);
        await live.advance(8_000);
        expect(shown().game.gameAge, `move ${i + 1} after the restart`).to.equal((await loader().getGame(table.gameId) as ServerGame).gameAge);
      }
      expect({rebuilds: live.rebuildsAsked(), left: live.navigationsAsked()}, 'and the page was never replaced').to.deep.equal({rebuilds: 0, left: 0});
      expect(live.liveness().defects.map((defect) => defect.cls)).to.deep.equal([]);
    });
  }
});
