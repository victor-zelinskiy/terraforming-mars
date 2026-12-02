import {expect} from 'chai';
import {flushPromises} from '@vue/test-utils';
import {REWARD_QUIET_MAX_WAIT_MS, boardStoryProgress, waitConsoleQuiet} from '@/client/console/rewardPayoutQuiet';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

/*
 * A QUIET-WAIT OVER A STORY COUNTS FROM THE STORY'S LAST PROGRESS (FLAKE ZERO Ф4, class N). The city payout waits for
 * the scales' story, the board-beat drain for the field's cinematics — each with a cap counted from the call. On CI (a
 * 4K frame of ~300 ms) a story still moving outlasted it and the follower played INTO it (the city answering mid-story,
 * the scales draining over a tile still in the air). With `progress` the cap restarts on every change of what the story
 * is doing; the ceiling bounds one that keeps moving; a story that stands still ends on the cap as before.
 */
describe('waitConsoleQuiet — the cap counts from the story\'s last progress', () => {
  let clock: ManualFlowClock;
  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
  });
  afterEach(() => {
    setFlowClock(undefined);
  });
  const step = async (ms: number) => {
    for (let left = ms; left > 0; left -= 50) {
      clock.advance(Math.min(50, left));
      await flushPromises();
    }
  };

  it('a story that keeps moving is waited for past the cap — and followed the moment it is quiet', async () => {
    let phase = 'landing';
    let settling = true;
    let quiet = false;
    void waitConsoleQuiet(() => settling, {maxMs: 6_000, ceilingMs: 15_000, progress: () => phase, who: 'spec'}).then(() => quiet = true);
    await step(4_000);
    phase = 'focus-exit';
    await step(4_000);
    phase = 'scales-drain';
    await step(3_000);
    expect(quiet, 'the story is still being told — nobody plays into it').to.eq(false);
    settling = false;
    await step(100);
    expect(quiet).to.eq(true);
  });

  /*
   * THE PLAYER's TIME STOPS THE CLOCK (the landing law; the sixth count's game 1644 — the city's payout waited fifteen
   * seconds under a board the player kept covered, and its ceiling was filed). Behind the player's screen the wait
   * stands however long; back on its clock it has its whole cap again from where it stopped.
   */
  it('while the PLAYER holds it the clock stands still — no ceiling; back on its clock the cap goes on from where it stopped', async () => {
    let quiet = false;
    let covered = true;
    void waitConsoleQuiet(() => true, {maxMs: 6_000, heldByPlayer: () => covered ? 'the player keeps the board covered' : undefined, who: 'spec'})
      .then(() => quiet = true);
    await step(60_000);
    expect(quiet, 'a minute behind the player\'s screen: still waiting, nothing said').to.eq(false);
    covered = false;
    await step(5_900);
    expect(quiet, 'its own six seconds start from the uncover').to.eq(false);
    await step(200);
    expect(quiet, 'a story that never came on a board the player could see ends on the cap').to.eq(true);
  });

  it('a story that stands still ends on the cap, as before', async () => {
    let quiet = false;
    void waitConsoleQuiet(() => true, {maxMs: 6_000, ceilingMs: 15_000, progress: () => 'stuck', who: 'spec'}).then(() => quiet = true);
    await step(5_900);
    expect(quiet).to.eq(false);
    await step(200);
    expect(quiet).to.eq(true);
  });

  it('a story that keeps moving for ever is bounded by the ceiling', async () => {
    let tick = 0;
    let quiet = false;
    void waitConsoleQuiet(() => true, {maxMs: 6_000, ceilingMs: 15_000, progress: () => String(Math.floor(tick++ / 20)), who: 'spec'})
      .then(() => quiet = true);
    await step(14_900);
    expect(quiet).to.eq(false);
    await step(200);
    expect(quiet).to.eq(true);
  });

  /*
   * …AND ITS LINE SAYS WHICH OF THE TWO ENDED IT (#25, 2026-12-02): the cap from the story's last step, or the ceiling.
   * It named the ceiling either way: a story that stood still for six seconds read «did not come in 15000 ms».
   */
  describe('what its ceiling line says', () => {
    let said: Array<string> = [];
    let warn: typeof console.warn;
    beforeEach(() => {
      said = [];
      warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
    });
    afterEach(() => {
      console.warn = warn;
    });
    const line = (): string => said.filter((text) => text.startsWith('[wait-graph] ceiling quiet:spec ')).join(' | ');
    const saidMs = (): number => Number(/did not come in (\d+) ms/.exec(line())?.[1]);

    it('the story moved, then stood still: the cap ended it, with the time it really stood and the ceiling beside it', async () => {
      let phase = 'landing';
      void waitConsoleQuiet(() => true, {maxMs: 6_000, ceilingMs: 15_000, progress: () => phase, who: 'spec'});
      await step(4_000);
      phase = 'focus-exit';
      await step(6_300);
      expect(line(), line()).to.match(/the wait ended on its ceiling: its budget of 6000 ms from the last sign of it; its bound is 15000 ms$/);
      expect(saidMs(), line()).to.be.within(10_000, 10_300);
    });

    it('a minute of the PLAYER\'s time is not counted: the line says the wait\'s own six seconds', async () => {
      let covered = true;
      void waitConsoleQuiet(() => true, {
        maxMs: 6_000, ceilingMs: 15_000, progress: () => 'stuck', who: 'spec',
        heldByPlayer: () => covered ? 'the player keeps the board covered' : undefined,
      });
      await step(60_000);
      covered = false;
      await step(6_300);
      expect(line(), line()).to.match(/the wait ended on its ceiling: its budget of 6000 ms from the last sign of it; its bound is 15000 ms$/);
      expect(saidMs(), line()).to.be.within(6_000, 6_300);
    });

    it('the ceiling ended it, or there is only one limit: the line is the one it always was', async () => {
      let tick = 0;
      void waitConsoleQuiet(() => true, {maxMs: 6_000, ceilingMs: 15_000, progress: () => String(Math.floor(tick++ / 20)), who: 'spec'});
      await step(15_100);
      expect(line(), line()).to.match(/did not come in 15000 ms — the wait ended on its ceiling$/);
      said = [];
      void waitConsoleQuiet(() => true, {maxMs: 6_000, who: 'spec'});
      await step(6_100);
      expect(line(), line()).to.match(/did not come in 6000 ms — the wait ended on its ceiling$/);
    });
  });

  it('with no `progress` the cap counts from the call, unchanged', async () => {
    let quiet = false;
    void waitConsoleQuiet(() => true, {who: 'spec'}).then(() => quiet = true);
    await step(REWARD_QUIET_MAX_WAIT_MS - 100);
    expect(quiet).to.eq(false);
    await step(200);
    expect(quiet).to.eq(true);
  });

  it('the board story\'s reading is a stable string at rest', () => {
    expect(boardStoryProgress()).to.eq(boardStoryProgress());
    expect(boardStoryProgress()).to.match(/^[01]{9}\|/);
  });
});
