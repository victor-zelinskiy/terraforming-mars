/*
 * THE LID CLOSED, AND OPENED THREE HOURS LATER (FREEZE ZERO, 2026-12-27 — the census's way `lid`). On waking, every bound of every wait is
 * over in one instant. Closed in the middle of an answer's scene, the page abandoned the scene as one that never ended, expired its holds
 * as leaked and filed the lot over a healthy game (thirty-five such lines in the first forty-four questions of the atlas).
 *
 *  · asleep IN A SCENE: the page opens anew on the table as it is, once, before any net has spoken (`session/sessionSleep.ts`);
 *  · asleep AT REST: it goes on where it stood, the cursor on its cell;
 *  · asleep IN SOMEBODY ELSE'S TURN — the bot's, told card by card, with the player's own question held behind it: it goes on from the
 *    very card it stood at. The page's time stood still with the machine (`flowClock.pageNow`), so nobody finds the bot three hours late.
 *
 * On a question of the atlas with a cell to choose: its answer lands a tile, the longest scene an answer has. The bot's turn is a pilot's
 * game, walked to the first look at which the server asks the player and the page does not know it yet.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng} from './monkeyWalk';
import {autopilotGame} from './autopilot';

const NIGHT_MS = 3 * 3_600_000;

describe('replay · the lid closed and opened hours later', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  let live: ConsoleBottle;
  let seat = '';
  let asked: number | undefined;
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });
  async function atTheCell(): Promise<void> {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng('faults:5000000:124')());
    const table = bottleServer().bootQuestion(5_000_000, 124);
    const at = table.seats.findIndex((one) => bottleServer().seatTruth(one.id).waitingFor === 'space');
    seat = table.seats[at].id;
    live = await bootBottle(table, {seat: at, layout: 'synthetic'});
    await live.advance(4_000);
    for (let i = 0; i < 3 && document.querySelector('.con-mandatory') !== null; i++) {
      await live.press('Enter');
      await live.advance(2_600);
    }
    asked = bottleServer().seatTruth(seat).promptId;
  }
  /** The cell under the cursor, by what the panel beside the board says of it. */
  const cell = (): string => (document.querySelector('.con-context')?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const defects = (): Array<string> => live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-(?:glide|geometry|fit)/.test(cls));

  it('at rest: the question, the cursor and the page stand as they stood', async () => {
    await atTheCell();
    const first = cell();
    for (let i = 0; i < 6 && cell() === first; i++) {
      await live.press(i % 2 === 0 ? 'ArrowRight' : 'ArrowDown');
      await live.advance(1_000);
    }
    expect(cell(), 'the premise: the cursor has walked to another cell').to.not.equal(first);
    const before = {bar: live.bar(), at: cell()};
    await live.sleep(NIGHT_MS);
    await live.advance(8_000);
    expect({bar: live.bar(), at: cell()}).to.deep.equal(before);
    expect(live.view()?.waitingFor?.promptId, 'the same question').to.equal(asked);
    expect({left: live.navigationsAsked(), defects: defects()}).to.deep.equal({left: 0, defects: []});
  });

  it('in the middle of a scene: the page opens anew, once, and no net has said a word of the sleep', async () => {
    await atTheCell();
    // (The cursor walks to a cell that may be taken: A is lit there.)
    const way: ReadonlyArray<BottleKey> = ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowDown'];
    for (let i = 0; i < 60 && bottleServer().seatTruth(seat).promptId === asked; i++) {
      const lit = live.offered().some((verb) => verb.key === 'Enter');
      await live.press(lit ? 'Enter' : way[i % way.length]);
      await live.advance(lit ? 200 : 500);
    }
    expect(bottleServer().seatTruth(seat).promptId, 'the answer is taken').to.not.equal(asked);
    expect(live.ready().holds.some((hold) => hold.endsWith('[blocking]')), `…and its scene plays (${live.ready().holds.join(' ')})`).to.equal(true);
    await live.sleep(NIGHT_MS);
    await live.advance(4_000);
    expect(live.navigationsAsked(), 'it asked to open anew').to.equal(1);
    expect(live.lines().filter((line) => line.includes('[transport] reload — the machine slept 180 min')).length).to.equal(1);
    expect(defects(), 'nothing was counted against the scene').to.deep.equal([]);
    live = await live.reload();
    await live.advance(8_000);
    const truth = bottleServer().seatTruth(seat);
    expect(live.view()?.waitingFor?.promptId, 'the table as it is').to.equal(truth.promptId);
    expect({left: live.navigationsAsked(), defects: defects()}).to.deep.equal({left: 0, defects: []});
  });

  it('in the bot\'s turn, told card by card: it goes on from where it stood, and the player\'s question comes after it', async () => {
    const SEED = 600_102;
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng(`lid:${SEED}:world`)());
    const table = bottleServer().bootPilotTable(SEED, `-lid-${SEED}`);
    expect(table.config.marsBot, 'the premise: a table with the bot').to.equal(true);
    seat = table.seats[0].id;
    live = await bootBottle(table);
    await live.advance(3_000);
    /** The server asks the player, and the page has not been told: the bot's turns are told first. */
    const held = (): boolean => bottleServer().seatTruth(seat).waitingFor !== undefined && live.view()?.waitingFor === undefined &&
      live.wire.inFlight() === 0 && live.view()?.game.phase === 'action';
    await autopilotGame(live, table.seats, `lid:${SEED}`, {maxPresses: 400, done: held});
    expect(held(), `the premise: the player's question waits behind the bot (${live.frames().join('>')} · ${live.ready().holds.join(' ')})`).to.equal(true);
    const before = defects();
    await live.sleep(NIGHT_MS);
    await live.advance(4_000);
    expect(defects(), 'no net has found the bot three hours late').to.deep.equal(before);
    if (live.navigationsAsked() > 0) {
      live = await live.reload();
    }
    expect(await live.until(() => live.view()?.waitingFor?.promptId === bottleServer().seatTruth(seat).promptId, 90_000), 'and the question comes').to.equal(true);
    expect(defects()).to.deep.equal(before);
  });
});
