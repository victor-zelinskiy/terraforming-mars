/*
 * THE PLAYER'S OWN MOVE IS NOT THE BOT'S TO HOLD (the census of the asides, 2026-12-26 — question 44).
 *
 * A table of two humans and MarsBot. The viewer builds a city with the last action of their turn: the answer carries the bot's turn as well, and
 * hands control to the OTHER human. «No prompt for the viewer» was read as «they are waiting», so the whole answer was buffered behind the bot's
 * card, the result of their own move with it: the tile stood and its plants flew over a rail of the old numbers, everything ticked at once with
 * the bot's turn, and the points of the city had no token at all. (At a table of one human control comes straight back, and nothing was held.)
 *
 * THE PROPERTY: the rail shows the old number of what the cell paid until its token lands, and the city's points are told by their token.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The games of the atlas whose question of this kind is that one; it is found by its kind. */
const SEEDS = [5_000_000, 5_000_001, 5_000_002];
const CITY_BY_PROJECT = /^space\{illegalSpaces\[crowd:\{\}\],placementContext\{cancellable,price\{\},source\{\}\},placementType,sourceCard,spaces\[many:string\]/;

describe('replay · the viewer\'s move that ends their turn, at a table of two humans and the bot', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });

  it('what the cell paid ticks as its tokens land, and the city\'s points are told', async () => {
    const server = bottleServer();
    const page = server.questionPages(SEEDS).find((one) => CITY_BY_PROJECT.test(one.kind));
    expect(page, 'the premise: the game asks for the cell of a city built by the project').to.not.equal(undefined);
    const table = server.bootQuestion(page!.seed, page!.step);
    const live = await bootBottle(table, {seat: table.seats.findIndex((seat) => seat.id === page!.seat), query: 'coverage=1', layout: 'synthetic'});
    await live.advance(6_000);
    const plants = (): string => document.querySelector('.con-res__row--plants .con-res__digits')?.textContent?.trim() ?? '';
    const before = {plants: live.view()!.thisPlayer.plants, vp: live.view()!.thisPlayer.victoryPointsBreakdown.total, bot: live.view()!.game.automa?.lastTurn?.id};
    const asked = server.seatTruth(page!.seat).promptId;
    for (let i = 0; i < 6 && server.seatTruth(page!.seat).promptId === asked; i++) {
      await live.press('Enter');
      await live.advance(700);
    }
    let heldLooks = 0;
    for (let ms = 0; ms < 8_000; ms += 50) {
      await live.advance(50);
      heldLooks += live.view()!.thisPlayer.plants > before.plants && plants() === String(before.plants) ? 1 : 0;
    }
    const after = live.view()!;
    expect({
      humans: after.players.filter((player) => player.isMarsBot !== true).length, botPlayed: after.game.automa?.lastTurn?.id !== before.bot,
      cellPaid: after.thisPlayer.plants > before.plants, cityScores: after.thisPlayer.victoryPointsBreakdown.total > before.vp,
    }, 'the premise: two humans, the bot\'s turn in the same answer, plants off the cell and points of the city').to.deep.equal({humans: 2, botPlayed: true, cellPaid: true, cityScores: true});
    expect(heldLooks, 'the view had the plants, and the rail waited for their tokens').to.be.greaterThan(3);
    expect(plants()).to.equal(String(after.thisPlayer.plants));
    expect(live.lines().filter((line) => line.includes('[story] untold')).map((line) => line.slice(0, 200)), 'every token of the landing is told').to.deep.equal([]);
  });
});
