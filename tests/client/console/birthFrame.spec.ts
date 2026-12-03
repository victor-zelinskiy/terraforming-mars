import {expect} from 'chai';
import {gsap} from 'gsap';
import {guarded} from '@/client/console/cardDeal/cardExitDirector';
import {BIRTH_FRAME_BOUND_MS, birthFrame} from '@/client/console/cardFlight/birthFrame';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {consoleSessionScope} from '@/client/console/session/consoleSession';

/*
 * A CARD'S COPY IS BORN, THEN FLOWN (`cardFlight/birthFrame.ts`) — on REAL GSAP: its global time advances only at a
 * tick, so a tween created in a long task has already spent that task at its first rendered frame (the picked card's
 * lift showed two thirds of itself at once — the motion-continuity witness, 2026-12-03). The law: the flight is built
 * in the continuation of the copy's birth frame, on that frame's clock.
 *
 * EVERY NUMBER BELOW IS A DIFFERENCE OF GSAP'S OWN CLOCK (`gsap.ticker.time` — its reading at the last tick), never
 * of the wall: «which interval of that clock a flight is charged» is the law, and it reads the same on a runner whose
 * frames take 16 ms and on one whose frames take 300.
 */
describe('a card\'s copy is born, then flown — the flight starts on its birth frame\'s clock', () => {
  /** GSAP's clock at its last tick (seconds). */
  const clock = (): number => gsap.ticker.time;
  /** The next tick of GSAP's ticker, after its own update of every tween — and the clock it left. */
  const nextTick = (): Promise<number> => new Promise((resolve) => {
    const tick = (): void => {
      gsap.ticker.remove(tick);
      resolve(clock());
    };
    gsap.ticker.add(tick);
  });
  /** A task that keeps the page busy for a while (the mount of a card's copy at 4K). How long is nobody's assertion:
   *  it only has to stand between two ticks. */
  const busyTask = (): void => {
    const until = performance.now() + 30;
    while (performance.now() < until) {
      // (busy on purpose: a long task is the subject)
    }
  };
  const LIFT_S = 0.15;
  const lift = () => gsap.to({y: 0}, {y: 100, duration: LIFT_S, ease: 'none'});
  /** What a flight has run after `seconds` of GSAP's clock (a flight never runs past its own length). */
  const ran = (seconds: number): number => Math.min(LIFT_S, seconds);

  beforeEach(async () => {
    // (A ticker that slept wakes at its own pace: every case starts on a live one.)
    gsap.ticker.wake();
    await nextTick();
    await nextTick();
  });

  it('CONTROL — the defect: a flight built in the task that made the copy is charged that task', async () => {
    const before = clock(); // the tick this task runs after
    const flight = lift();
    busyTask();
    const first = await nextTick(); // the flight's first rendered frame
    expect(first, 'the clock moved on over the task').to.be.greaterThan(before);
    expect(flight.time(), 'at its first frame it has run everything the clock moved since the tick BEFORE the task')
      .to.be.closeTo(ran(first - before), 1e-6);
  });

  it('built after the birth frame, the flight is charged ONE tick — the task before it is charged to nobody\'s motion', async () => {
    const before = clock();
    busyTask();
    await birthFrame();
    const born = clock(); // the birth tick: the task's cost is in `born - before`
    expect(born, 'the birth frame came after the task').to.be.greaterThan(before);
    const flight = lift();
    expect(flight.time(), 'not a moment of it has run yet').to.equal(0);
    const first = await nextTick();
    expect(flight.time(), 'at its first frame it has run the one tick after its birth — and nothing of the task')
      .to.be.closeTo(ran(first - born), 1e-6);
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

  it('an ASLEEP ticker is woken by the wait itself, and the flight still starts at zero on the clock it woke to', async () => {
    gsap.ticker.sleep();
    busyTask();
    await birthFrame();
    const born = clock();
    const flight = lift();
    expect(flight.time()).to.equal(0);
    const first = await nextTick();
    expect(flight.time(), 'one tick of the woken clock — not the sleep, not the task').to.be.closeTo(ran(first - born), 1e-6);
  });

  describe('BOUNDED, and owned — a page whose frames stopped still lets the flow go on', () => {
    let time: ManualFlowClock;
    const realAdd = gsap.ticker.add;
    beforeEach(() => {
      time = createManualClock();
      setFlowClock(time);
      // NO TICK EVER COMES (a hidden page: the ticker is awake, its frames are not delivered).
      gsap.ticker.add = (() => () => undefined) as unknown as typeof gsap.ticker.add;
    });
    afterEach(() => {
      gsap.ticker.add = realAdd;
      setFlowClock(undefined);
    });
    const turns = async (): Promise<void> => {
      for (let i = 0; i < 4; i++) {
        await Promise.resolve();
      }
    };

    it('with no tick delivered the wait ends at its own bound, once', async () => {
      let resolved = 0;
      void birthFrame().then(() => resolved++);
      await turns();
      expect(resolved, 'no tick, no bound yet').to.equal(0);
      time.advance(BIRTH_FRAME_BOUND_MS - 1);
      await turns();
      expect(resolved, 'still inside its bound').to.equal(0);
      time.advance(2);
      await turns();
      expect(resolved, 'let go by the bound').to.equal(1);
      time.advance(BIRTH_FRAME_BOUND_MS * 3);
      await turns();
      expect(resolved, 'never twice').to.equal(1);
    });

    it('the wait is its OWNER\'s: a component\'s scope that ends lets it go at once, long before the bound', async () => {
      const layer = consoleSessionScope().open('surface', 'a layer that waits for its own motion\'s birth');
      let resolved = 0;
      void birthFrame('the birth frame of a layer\'s motion', layer).then(() => resolved++);
      await turns();
      expect(resolved, 'no tick, the owner stands').to.equal(0);
      layer.end({how: 'cancelled', reason: 'the layer left'});
      await turns();
      expect(resolved, 'the owner ended — the wait is over with it').to.equal(1);
      time.advance(BIRTH_FRAME_BOUND_MS * 3);
      await turns();
      expect(resolved, 'and its bound has nothing left to release').to.equal(1);
    });

    it('an owner that is already gone is never asked to wait', async () => {
      const layer = consoleSessionScope().open('surface', 'a layer that has left');
      layer.end({how: 'cancelled', reason: 'the layer left'});
      let resolved = 0;
      void birthFrame('the birth frame of a layer\'s motion', layer).then(() => resolved++);
      await turns();
      expect(resolved).to.equal(1);
    });
  });

  describe('a beat of the cards\' exit is built on its birth frame — and a beat that throws there ends its exit at once', () => {
    it('the beat is built after the birth frame, and its `done` ends the exit', async () => {
      let built = false;
      const exit = guarded((done) => {
        built = true;
        done();
      }, 400);
      expect(built, 'nothing is built in the asking task').to.equal(false);
      await exit;
      expect(built).to.equal(true);
    });

    it('a beat that throws while it is built rejects its exit with that error — never an exit left to its safety', async () => {
      const broken = new Error('the beat could not be built');
      const outcome = await guarded(() => {
        throw broken;
      }, 400).then(() => 'resolved', (error: unknown) => error);
      expect(outcome, 'the exit ended with the beat\'s own error').to.equal(broken);
    });
  });
});
