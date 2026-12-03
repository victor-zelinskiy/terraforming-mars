import {expect} from 'chai';
import {gsap} from 'gsap';
import {BIRTH_FRAME_BOUND_MS, birthFrame} from '@/client/console/cardFlight/birthFrame';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

/*
 * A CARD'S COPY IS BORN, THEN FLOWN (`cardFlight/birthFrame.ts`) — on REAL GSAP: its global time advances only at a
 * tick, so a tween created in a long task has already spent that task at its first rendered frame (the picked card's
 * lift showed two thirds of itself at once — the motion-continuity witness, 2026-12-03). The law: the flight is built
 * in the continuation of the copy's birth frame, on that frame's clock.
 */
describe('a card\'s copy is born, then flown — the flight starts on its birth frame\'s clock', () => {
  /** A task that costs `ms` of the wall clock (the mount of a card's copy at 4K). */
  const longTask = (ms: number): void => {
    const until = performance.now() + ms;
    while (performance.now() < until) {
      // (busy on purpose: a long task is the subject)
    }
  };
  /** The next tick of GSAP's ticker, after its own update of every tween. */
  const nextTick = (): Promise<void> => new Promise((resolve) => {
    const tick = (): void => {
      gsap.ticker.remove(tick);
      resolve();
    };
    gsap.ticker.add(tick);
  });
  const lift = () => gsap.to({y: 0}, {y: 100, duration: 0.15, ease: 'none'});

  beforeEach(async () => {
    // (A ticker that slept wakes at its own pace: every case starts on a live one.)
    gsap.ticker.wake();
    await nextTick();
    await nextTick();
  });

  it('CONTROL — the defect: a flight built in the task that made the copy has spent that task by its first frame', async () => {
    const flight = lift();
    longTask(60);
    await nextTick();
    expect(flight.time(), 'its first rendered frame is ≥ 50 ms into a 150 ms lift').to.be.at.least(0.05);
    flight.kill();
  });

  it('built after the birth frame, its first rendered frame is one frame\'s — whatever the task cost', async () => {
    longTask(60);
    await birthFrame();
    const flight = lift();
    expect(flight.time(), 'not a millisecond of it has run yet').to.equal(0);
    await nextTick();
    expect(flight.time(), 'one frame of the lift').to.be.lessThan(0.04);
    flight.kill();
  });

  it('called INSIDE a tick it resolves in that tick — a chained beat pays no extra frame', async () => {
    // (Inside a tick: in a listener of the ticker, as a timeline's own callback runs — never after an `await`,
    // whose continuation comes when the whole tick has been dispatched.)
    const [asked, born] = await new Promise<[number, number]>((resolve) => {
      const tick = (): void => {
        gsap.ticker.remove(tick);
        const frame = gsap.ticker.frame;
        void birthFrame().then(() => resolve([frame, gsap.ticker.frame]));
      };
      gsap.ticker.add(tick);
    });
    expect(born, 'the same tick').to.equal(asked);
  });

  it('an ASLEEP ticker is woken by the wait itself — its clock is brought to now at once, and the flight still starts at zero', async () => {
    gsap.ticker.sleep();
    longTask(60);
    await birthFrame();
    const flight = lift();
    await nextTick();
    expect(flight.time(), 'one frame of the lift, not the sleep and not the task').to.be.lessThan(0.04);
    flight.kill();
  });

  describe('BOUNDED — a page whose frames stopped still lets the flow go on', () => {
    let clock: ManualFlowClock;
    const realAdd = gsap.ticker.add;
    beforeEach(() => {
      clock = createManualClock();
      setFlowClock(clock);
      // NO TICK EVER COMES (a hidden page: the ticker is awake, its frames are not delivered).
      gsap.ticker.add = (() => () => undefined) as unknown as typeof gsap.ticker.add;
    });
    afterEach(() => {
      gsap.ticker.add = realAdd;
      setFlowClock(undefined);
    });

    it('with no tick delivered the wait ends at its own bound, once', async () => {
      let resolved = 0;
      void birthFrame().then(() => resolved++);
      await Promise.resolve();
      expect(resolved, 'no tick, no bound yet').to.equal(0);
      clock.advance(BIRTH_FRAME_BOUND_MS - 1);
      await Promise.resolve();
      expect(resolved, 'still inside its bound').to.equal(0);
      clock.advance(2);
      await Promise.resolve();
      await Promise.resolve();
      expect(resolved, 'let go by the bound').to.equal(1);
      clock.advance(BIRTH_FRAME_BOUND_MS * 3);
      await Promise.resolve();
      expect(resolved, 'never twice').to.equal(1);
    });
  });
});
