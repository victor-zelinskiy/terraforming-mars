import {expect} from 'chai';
import {gsap} from 'gsap';
import {HeroStageEls, killHeroTweens, placeHeroProxy, playHeroLift} from '@/client/console/played/playedHeroDirector';

/*
 * THE PLAYED CARD'S LIFT IS BORN, THEN FLOWN (`playedHeroDirector.playHeroLift` on `cardFlight/birthFrame.ts`) — on
 * REAL GSAP. The copy of a played card is mounted, laid over its card and lifted in ONE task (`executeFlight`), and a
 * timeline built in a task is already that task long at the first frame the player sees: on the start's plays the
 * 150 ms lift showed 55–75 % of its way in one frame — 23–36 px from rest in 11 lifts of 15 (the motion witness on the
 * Steam Machine, 2026-12-03: `motion/jump/…con-played-hero__proxy`). The lift is built in the continuation of the
 * copy's birth frame, on that frame's clock.
 *
 * EVERY NUMBER BELOW IS A DIFFERENCE OF GSAP'S OWN CLOCK (`gsap.ticker.time`), never of the wall.
 */
describe('the played card\'s lift is born, then flown', () => {
  const clock = (): number => gsap.ticker.time;
  const nextTick = (): Promise<number> => new Promise((resolve) => {
    const tick = (): void => {
      gsap.ticker.remove(tick);
      resolve(clock());
    };
    gsap.ticker.add(tick);
  });
  /** A task that keeps the page busy between two ticks (the mount of a card's copy at 4K). */
  const busyTask = (): void => {
    const until = performance.now() + 30;
    while (performance.now() < until) {
      // (busy on purpose: a long task is the subject)
    }
  };
  const LIFT_MS = 150;
  let els: HeroStageEls;
  /** The lift's own tween of the copy (its `y` / `scale`), when it has been built. */
  const liftOf = (): gsap.core.Tween | undefined => gsap.getTweensOf(els.proxy)[0];

  beforeEach(async () => {
    const proxy = document.createElement('div');
    document.body.appendChild(proxy);
    els = {proxy, flip: undefined, shade: undefined, sweep: undefined};
    expect(placeHeroProxy(els, {x: 400, y: 200, w: 320, h: 448}), 'the copy is laid over its card').to.eq(true);
    gsap.ticker.wake();
    await nextTick();
    await nextTick();
  });
  afterEach(() => {
    killHeroTweens(els);
    els.proxy.remove();
  });

  it('CONTROL — the defect: the same lift built in the task that laid the copy is charged that task', async () => {
    const before = clock();
    const lift = gsap.to(els.proxy, {y: '-=14', scale: 1.05, duration: LIFT_MS / 1000, ease: 'power2.out'});
    busyTask();
    const first = await nextTick();
    expect(lift.time(), 'at its first frame it has run everything the clock moved since the tick before the task')
      .to.be.closeTo(Math.min(LIFT_MS / 1000, first - before), 1e-6);
    lift.kill();
  });

  it('the lift is NOT built in the task that asks for it — it is built on the copy\'s birth frame and charged one tick', async () => {
    const lifting = playHeroLift(els, LIFT_MS);
    expect(liftOf(), 'nothing of the lift exists in the caller\'s task').to.eq(undefined);
    busyTask();
    const born = await nextTick(); // the birth tick — the task's cost is before it
    await Promise.resolve(); // (the birth frame's continuation builds the lift)
    await Promise.resolve();
    const lift = liftOf();
    expect(lift, 'the lift was built by the birth frame').to.not.eq(undefined);
    expect(lift!.time(), 'not a moment of it has run yet').to.equal(0);
    const first = await nextTick();
    expect(lift!.time(), 'at its first frame it has run the one tick after its birth — and nothing of the task')
      .to.be.closeTo(Math.min(LIFT_MS / 1000, first - born), 1e-6);
    await lifting; // (it resolves at its hand-over point, as before)
  });

  it('a scene that ended while the copy waited for its birth frame builds no lift — and the wait still ends', async () => {
    let mine = true;
    const lifting = playHeroLift(els, LIFT_MS, () => mine);
    mine = false; // the abort lands in the wait
    await lifting;
    await nextTick();
    expect(liftOf(), 'no lift on a copy whose scene is over').to.eq(undefined);
  });
});
