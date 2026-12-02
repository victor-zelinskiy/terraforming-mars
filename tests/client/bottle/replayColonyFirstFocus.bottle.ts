/*
 * A COLONY QUESTION'S CURSOR LANDS BY THE QUESTION — #253 (the autopilot's browser games 175053 and 175076, 2026-12-01: the
 * colony asked after the last final greenery opened on «Europa» / «Callisto», which its pick refuses, while it takes 4 and
 * 5 others: the first A on the screen was a dead press).
 *
 * TWO ADMISSIONS ANSWER FOR ONE QUESTION. The colonies' DOOR opens on `admits('followUp')`; the PICK itself stands only
 * once the section's task does (`admits('section')`). Here the door opens first: the frame stood for over a second with
 * no pick. The landing read that missing pick, found nothing it takes, and fell back to the rail's first tile, which the
 * question refuses. It lands by `colonyAsked` now: what the server asks, whether or not it may be shown yet. And it lands
 * ONCE a question: when the pick was admitted, the cursor was landed again, over whatever the player had walked to.
 *
 * The table is issue #216's (`bootFinaleColony`): Miranda holds a colony of this seat's own, so a build refuses it, and
 * it's the rail's first tile. This world has no layout; nothing here is measured.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {refusedFirstFocus} from '../../testing/autopilotHands';

describe('A COLONY QUESTION\'S CURSOR LANDS BY THE QUESTION (#253)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  /** The tile under the cursor (the grid's own class), and the tiles the standing question takes. */
  const focused = (): string => document.querySelector('.con-colonies__slot--focused .con-coltile')?.getAttribute('data-test')?.replace('con-colony-', '') ?? '';
  const takes = (live: ConsoleBottle): Array<string> => {
    const asked = live.view()?.waitingFor as {type?: string, coloniesModel?: Array<{name: string}>} | undefined;
    return asked?.type === 'colony' ? (asked.coloniesModel ?? []).map((colony) => colony.name) : [];
  };
  /** `pick` once the question's pick may be shown, `browse` while it may not (the grid's own word). */
  const gridMode = (): string => document.querySelector('[data-colony-mode]')?.getAttribute('data-colony-mode') ?? '';
  const standing = (live: ConsoleBottle): boolean => live.frames().some((frame) => frame.startsWith('colonies:')) && focused() !== '';
  const where = (live: ConsoleBottle): string => `${live.frames().join(' > ') || 'no frame'} · on «${focused()}» · ${gridMode()} · «${live.bar()}»`;

  /** The final greenery placed on a cell that asks for a colony: stopped at the first look in which the colonies stand. */
  async function theColoniesOpen(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFinaleColony(2));
    await live.advance(5_000);
    for (let i = 0; i < 12 && !/Select cell/.test(live.bar()); i++) {
      await live.press('Enter');
      await live.advance(1_200);
    }
    await live.press('Enter');
    await live.advance(800);
    expect(live.bar(), where(live)).to.match(/Confirm placement/);
    await live.press('Enter');
    expect(await live.until(() => takes(live).length > 0 && standing(live), 15_000, 16), `the colonies open on the question — ${where(live)}`).to.equal(true);
    expect(takes(live), 'the premise: the rail\'s first tile is refused, others are taken').to.not.include('Miranda');
    expect(takes(live).length, 'and it has others to land on').to.be.above(1);
    expect(gridMode(), 'the premise: the frame stands before its pick may be shown').to.equal('browse');
    return live;
  }

  it('the first cursor of the frame stands on a tile the question takes, and the product says so; it never leaves one', async () => {
    const live = await theColoniesOpen();
    const promptId = live.view()?.waitingFor?.promptId;
    const off: Array<string> = [];
    expect(takes(live), `the first look — ${where(live)}`).to.include(focused());
    const admitted = await live.until(() => {
      if (!takes(live).includes(focused())) {
        off.push(where(live));
      }
      return gridMode() === 'pick';
    }, 8_000, 16);
    expect(admitted, `the pick is admitted — ${where(live)}`).to.equal(true);
    expect(off, 'in no look did the cursor stand on a tile the question refuses').to.deep.equal([]);
    expect(takes(live), where(live)).to.include(focused());
    const first = live.ready().colonyFirstFocus;
    expect(first, 'the product says where the cursor first stood').to.include({promptId, taken: true, takes: takes(live).length});
    expect(takes(live)).to.include(first?.tile ?? '');
  });

  it('the player walked before the pick was admitted: the cursor is theirs, and the admission leaves it where it is', async () => {
    const live = await theColoniesOpen();
    const landed = focused();
    // (TWO tiles: one step from the old landing, Miranda, ended on Luna, where the second landing put it anyway.)
    for (let step = 0; step < 2; step++) {
      await live.press('ArrowRight');
      await live.advance(100);
    }
    const walked = focused();
    expect(walked, `the premise: the cursor walked — ${where(live)}`).to.not.equal(landed);
    expect(takes(live), 'the premise: onto a tile the question takes').to.include(walked);
    expect(gridMode(), 'the premise: the pick is not admitted yet').to.equal('browse');
    expect(await live.until(() => gridMode() === 'pick', 8_000, 16), `the pick is admitted — ${where(live)}`).to.equal(true);
    await live.advance(500);
    expect(focused(), 'the admission did not throw it back').to.equal(walked);
  });

  /**
   * THE DOOR OPENS AFTER THE PLANET HAS COME BACK — the order the field games met (#253, phase 2, 2026-12-02). In both
   * games the first look with the colonies already had the pick admitted («B Свернуть») and the first focus on a refused
   * tile, an order the road above never makes here: in this world the planet focus's EXIT hold rises right after the
   * door, the pick waits for it, and its end lands the cursor again.
   *
   * THE ORDER. The colonies' door and the foreground's falling edge (`consoleForegroundBusy`, the same `followUp`
   * admission) come on ONE edge. The foreground's reaction stands aside while the announce gate holds, and the gate holds
   * until the door's own frame serves the question. With nothing rising after the door, the frame's push lets the gate go
   * in the very flush of the landing: the pick is admitted at once, and no second edge lands the cursor again. A landing
   * that read the GATED pick (none yet) stood on the rail's first tile, and its record read the pick a moment later.
   *
   * THE LENT HOLD stands for a beat a browser plays after the placement that outlasts the planet's exit (the field's door
   * opened at least 1.6 s after the confirm; which beat it was is not known). Here it holds the door from the confirm until
   * the planet's exit hold has come and gone, and is let go: the door then opens with nothing behind it.
   */
  it('the door opens after the planet has come back: the pick stands at the frame\'s first look, on a tile it takes', async () => {
    const live = await bootBottle(await bottleServer().bootFinaleColony(2), {layout: 'synthetic'});
    await live.advance(5_000);
    for (let i = 0; i < 12 && !/Select cell/.test(live.bar()); i++) {
      await live.press('Enter');
      await live.advance(1_200);
    }
    await live.press('Enter');
    await live.advance(800);
    expect(live.bar(), where(live)).to.match(/Confirm placement/);
    await live.press('Enter');
    const beat = live.pageModules.animationHold.beginAnimationHold('replay:a beat after the placement still playing', {maxHoldMs: 20_000});
    const exiting = (): boolean => live.ready().holds.some((hold) => hold.startsWith('planet-focus'));
    try {
      expect(await live.until(exiting, 8_000, 16), `the premise: the planet's exit plays behind the held door — ${where(live)}`).to.equal(true);
      expect(await live.until(() => !exiting(), 8_000, 16), `…and ends — ${where(live)}`).to.equal(true);
      expect(live.frames().some((frame) => frame.startsWith('colonies:')), `the premise: the door is still shut — ${where(live)}`).to.equal(false);
    } finally {
      beat.release();
    }
    expect(await live.until(() => takes(live).length > 0 && standing(live), 8_000, 16), `the colonies open — ${where(live)}`).to.equal(true);
    expect(gridMode(), `the premise: the pick stands at the frame's first look, as in the field — ${where(live)}`).to.equal('pick');
    expect(takes(live), `the first look stands on a tile the question takes — ${where(live)}`).to.include(focused());
    await live.advance(100);
    const promptId = live.view()?.waitingFor?.promptId;
    const first = live.ready().colonyFirstFocus;
    expect(first, 'the product says where the cursor first stood').to.include({promptId, taken: true, takes: takes(live).length});
    expect(refusedFirstFocus(first, promptId), 'the pilots\' row').to.equal(undefined);
  });
});
