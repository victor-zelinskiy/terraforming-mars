import {expect} from 'chai';
import {gsap} from 'gsap';
import {flowClock} from '@/client/console/kernel/flowClock';
import {installMotionClock, MotionClock} from './motionClock';

/**
 * THE MOTION CLOCK — both of the client's clocks (the flow kernel's and GSAP's) under a unit spec's hand, moved
 * together frame by frame; the wall clock moves neither.
 */
describe('motionClock — the kernel\'s clock and GSAP\'s, under the spec\'s hand', () => {
  let motion: MotionClock;
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(() => {
    motion.uninstall();
  });

  it('a kernel timer and a GSAP call fire at their own time on ONE scale — never before', async () => {
    const fired: Array<string> = [];
    flowClock().setTimeout(() => fired.push(`kernel@${motion.now()}`), 100);
    gsap.delayedCall(0.2, () => fired.push(`gsap@${motion.now()}`));
    await motion.advance(96);
    expect(fired, 'neither is due').to.deep.eq([]);
    await motion.advance(16);
    expect(fired, 'the kernel\'s timer, in the frame it fell due').to.deep.eq(['kernel@100']);
    await motion.advance(96);
    expect(fired, 'GSAP\'s call, in the frame it fell due').to.deep.eq(['kernel@100', 'gsap@208']);
  });

  it('a tween follows the clock — half its duration is half its way', async () => {
    const target = {x: 0};
    gsap.to(target, {x: 100, duration: 0.32, ease: 'none'});
    await motion.advance(160);
    expect(target.x).to.be.closeTo(50, 0.01);
    await motion.advance(320);
    expect(target.x, 'ended').to.eq(100);
  });

  it('the WALL clock moves neither: a tick of GSAP\'s ticker 120 ms later renders nothing', async () => {
    const fired: Array<string> = [];
    flowClock().setTimeout(() => fired.push('kernel'), 50);
    gsap.delayedCall(0.05, () => fired.push('gsap'));
    const end = Date.now() + 120;
    while (Date.now() < end) {
      // (the machine's time passes — nothing of the clock's)
    }
    gsap.ticker.tick();
    await motion.advance(0);
    expect(fired).to.deep.eq([]);
    await motion.advance(64);
    expect(fired.sort()).to.deep.eq(['gsap', 'kernel']);
  });

  it('`pageNow`: the page\'s own performance.now() follows the clock — and is the page\'s own again after', async () => {
    motion.uninstall(); // (one clock at a time: this row installs its own)
    const own = Object.getOwnPropertyDescriptor(performance, 'now');
    const paged = installMotionClock({pageNow: true});
    try {
      const t0 = performance.now();
      await paged.advance(160);
      expect(performance.now() - t0, 'the page\'s now moved with the clock — 160 ms of it, whatever the wall did').to.eq(160);
    } finally {
      paged.uninstall();
    }
    expect(Object.getOwnPropertyDescriptor(performance, 'now'), 'the page\'s own descriptor, back').to.deep.eq(own);
  });

  it('a promise chain SETTLES between two frames: a kernel timer\'s promise arms a GSAP call one frame on', async () => {
    const fired: Array<string> = [];
    void new Promise<void>((resolve) => flowClock().setTimeout(resolve, 16)).then(() => {
      fired.push(`kernel@${motion.now()}`);
      gsap.delayedCall(0.01, () => fired.push(`gsap@${motion.now()}`));
    });
    await motion.advance(32);
    expect(fired).to.deep.eq(['kernel@16', 'gsap@32']);
  });

  it('`until` moves frame by frame to the state and says the time it took; a state that never comes is named', async () => {
    let ready = false;
    gsap.delayedCall(0.3, () => {
      ready = true;
    });
    expect(await motion.until(() => ready, 'the call')).to.eq(304);
    let error: unknown;
    try {
      await motion.until(() => false, 'a state nobody makes', 160);
    } catch (e) {
      error = e;
    }
    expect(String(error)).to.contain('never came within 160 ms of the motion clock: a state nobody makes');
  });

  it('`drive` moves the clocks until a phrase that waits on them settles — its value, or its rejection', async () => {
    const phrase = new Promise<string>((resolve) => flowClock().setTimeout(() => resolve('done'), 200));
    expect(await motion.drive(phrase, 'a 200 ms phrase')).to.eq('done');
    expect(motion.now(), 'the frame it fell due in').to.eq(208);
    const failing = new Promise<string>((_, reject) => gsap.delayedCall(0.1, () => reject(new Error('a refusal of its own'))));
    let error: unknown;
    try {
      await motion.drive(failing, 'a refused phrase');
    } catch (e) {
      error = e;
    }
    expect(String(error)).to.contain('a refusal of its own');
  });

  it('a root the spec PAUSED stays paused — the clock renders what the ticker would', async () => {
    const target = {x: 0};
    gsap.to(target, {x: 100, duration: 0.32, ease: 'none'});
    gsap.globalTimeline.pause();
    try {
      await motion.advance(160);
      expect(target.x).to.eq(0);
    } finally {
      gsap.globalTimeline.resume();
    }
  });

  it('given back: the kernel\'s clock is the real one again, and GSAP\'s root goes on from where the clock left it — never back', async () => {
    await motion.advance(5_000);
    const at = gsap.globalTimeline.rawTime();
    const manual = motion.flow;
    motion.uninstall();
    expect(flowClock()).to.not.eq(manual);
    gsap.ticker.tick();
    const after = gsap.globalTimeline.rawTime();
    expect(after, 'the root never jumps back over the advanced time').to.be.at.least(at);
    expect(after - at, 'nor forward').to.be.below(1);
    motion.uninstall();
    expect(gsap.globalTimeline.rawTime(), 'uninstall is idempotent').to.be.at.least(after);
  });

  // Every frame of the clock is a tick of GSAP's ticker, and a tick pushes the ticker's next-frame mark one gap ahead:
  // 20 s of the clock parked the real loop for ~5 s of the wall, and every later spec on GSAP's own clock stood.
  it('given back: GSAP\'s ticker runs on the wall again AT ONCE — its next frame is not parked by the clock\'s frames', async () => {
    await motion.advance(20_000);
    motion.uninstall();
    // (THE WAIT GSAP ASKS FOR ITS NEXT FRAME, never how long it took: milliseconds of the wall, then turns of the event
    // loop, both read the machine — CI's loop stood 573 ms inside one turn, then let 43 go by. A parked ticker asks
    // for the whole of what is left of its mark, whatever the machine does.)
    const asked: Array<number> = [];
    const real = globalThis.setTimeout;
    globalThis.setTimeout = ((run: () => void, ms?: number) => {
      asked.push(ms ?? 0);
      return real(run, ms);
    }) as typeof setTimeout;
    try {
      gsap.ticker.wake();
    } finally {
      globalThis.setTimeout = real;
    }
    expect(asked.length, 'the ticker asks for its next frame').to.be.greaterThan(0);
    expect(Math.max(...asked), 'in how many milliseconds').to.be.below(100);
  });

  // A suite that lends `requestAnimationFrame` while the clock stands (Vue's transitions reach for it) takes it back
  // after: GSAP may never have read it meanwhile — its `sleep()` would call the `cancelAnimationFrame` that is gone.
  it('given back: a requestAnimationFrame lent while the clock stood is never GSAP\'s after it', async () => {
    type Raf = {requestAnimationFrame?: (cb: (t: number) => void) => unknown, cancelAnimationFrame?: (id: unknown) => void};
    const g = globalThis as Raf;
    const lent = {raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame};
    g.requestAnimationFrame = (cb) => setTimeout(() => cb(0), 0);
    g.cancelAnimationFrame = (id) => clearTimeout(id as ReturnType<typeof setTimeout>);
    try {
      await motion.advance(4_000); // (past GSAP's own idle check, 120 frames)
      motion.uninstall();
    } finally {
      g.requestAnimationFrame = lent.raf;
      g.cancelAnimationFrame = lent.caf;
    }
    expect(() => gsap.ticker.sleep(), 'GSAP kept no frame request of the lent polyfill').to.not.throw();
    gsap.ticker.wake();
  });
});
