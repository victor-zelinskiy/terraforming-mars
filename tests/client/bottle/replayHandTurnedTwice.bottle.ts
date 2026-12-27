/*
 * THE HAND TURNED BACK TWICE (FREEZE ZERO, 2026-12-27 — the fault census's question 26, #525). A discard is asked inside «Действия карт», the
 * hand its step. B sets the flow aside and the cards fly home; A brings it back and the same flight turns out again; B once more, a fifth
 * of a second later, turns it home. That turn said «the hand leaves» at once, BEFORE the press set the flow aside: the park
 * held the card actions without their step, A brought back an empty workspace, B closed it for good, and the discard was asked of nobody:
 * no plate, no way back, until the wait graph re-opened it twenty-five seconds later.
 *
 * However the two buttons fall, what B sets aside is the whole flow, and A brings the whole of it back.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {monkeyRng} from './monkeyWalk';

describe('replay · the hand of a discard, set aside and brought back in quick turns', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  afterEach(async () => {
    restoreRandom?.();
    restoreRandom = undefined;
    await disposeLiveBottle();
    bottleServer().reset();
  });
  const WHOLE = /^card-actions:committed>hand:browse$/;

  it('B, A and B again at every beat of the flight: the discard is always one A away', async () => {
    restoreRandom = bottleServer().seedProcessRandom(monkeyRng('hand-turned-twice')());
    const table = bottleServer().bootQuestion(5_001_001, 150);
    const seat = table.seats.findIndex((one) => bottleServer().seatTruth(one.id).waitingFor === 'card');
    const live: ConsoleBottle = await bootBottle(table, {seat, layout: 'synthetic'});
    const stands = (): string => live.frames().join('>');
    const until = async (what: RegExp | '', ms: number): Promise<boolean> => live.until(() => what === '' ? live.frames().length === 0 : what.test(stands()), ms, 100);
    await live.advance(5_000);
    for (let i = 0; i < 6 && !WHOLE.test(stands()); i++) {
      await live.press('Enter');
      await live.advance(1_500);
    }
    expect(stands(), 'the premise: the discard is a step of the card actions').to.match(WHOLE);
    const lost: Array<string> = [];
    for (const [first, second] of [[100, 60], [100, 210], [200, 120], [200, 210], [200, 400], [350, 100], [350, 210], [350, 600], [900, 210]] as const) {
      await live.advance(2_500);
      await live.press('Escape');
      await live.advance(first);
      await live.press('Enter');
      await live.advance(second);
      await live.press('Escape');
      await live.advance(2_500);
      const aside = stands();
      if (aside === '') {
        await live.press('Enter');
      }
      if (!await until(WHOLE, 4_000)) {
        lost.push(`B, ${first} ms, A, ${second} ms, B: «${aside || 'the board'}», and A brought back «${stands() || 'nothing'}»`);
        break;
      }
    }
    expect(lost).to.deep.equal([]);
    // (The board's glide has no real transform to reach on the synthetic layout: its two lines are the stand's.)
    expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit/.test(cls))).to.deep.equal([]);
  });
});
