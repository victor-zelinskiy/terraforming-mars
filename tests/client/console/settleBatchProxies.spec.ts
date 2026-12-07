/*
 * PL-222 (TR50 route) — THE HANDOFF OF A WORKSPACE DRAW IS «SHOW, THEN REMOVE».
 *
 * A card a «Действия карт» draw dealt lands as a proxy over its real slot; `settleBatchProxiesOnto` releases the
 * real card and hands the proxies back (`onDone` unmounts them). The embedded reveal the card lands in carries a
 * release FADE on the card (`.con-reveal--bonus-mode … > .pcard { transition: opacity 160ms }`), so releasing the
 * hold and taking the proxies in the same frame left the slot EMPTY for the fade's first frames — measured 130 ms at
 * 4K, a blink on every drawn card. The law (console-ui § A FLYING CARD): reveal the destination, then remove the
 * proxy on the NEXT frame. Pinned here on the reduced-motion road, which hands over at once — the same `finish`.
 */
import {expect} from 'chai';
import {gsap} from 'gsap';
import {__resetMotionTokensForTesting, motionCeilingMs, setMotionSpeedPreset} from '@/client/components/motion/motionTokens';
import {settleBatchProxiesOnto} from '@/client/console/consoleBatchArrivalMotion';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {installMotionClock, MotionClock} from '../testing/motionClock';

describe('settleBatchProxiesOnto — show the real card, then take the proxy (PL-222)', () => {
  let before = false;
  // The probe clock and the travel leg run on the kernel's clock and GSAP's: the rows drive both (`motionClock`).
  let motion: MotionClock;
  beforeEach(() => {
    motion = installMotionClock();
    before = reduceMotionOverrideState.enabled;
    reduceMotionOverrideState.enabled = true;
  });
  afterEach(() => {
    reduceMotionOverrideState.enabled = before;
    document.body.innerHTML = '';
    motion.uninstall();
  });

  it('the real card is released SNAPPED (no transition) and the proxies are taken only a tick later', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const proxy = document.createElement('div');
    document.body.appendChild(proxy);
    let atDone: {held: boolean, transition: string} | undefined;
    settleBatchProxiesOnto({
      pairs: [{proxy, target}],
      onDone: () => {
        atDone = {held: target.classList.contains('con-deal-hold'), transition: target.style.transition};
      },
    });
    expect(target.classList.contains('con-deal-hold'), 'the real card is released at once').is.false;
    expect(target.style.transition, 'released WITHOUT the slot\'s release fade').eq('none');
    expect(atDone, 'the proxies are never taken in the frame the card is released').is.undefined;
    await motion.advance(PROBE_TICK_FALLBACK_MS + 30);
    expect(atDone, 'the proxies go one tick later, over a card already painted — and the card\'s own transition is back')
      .deep.eq({held: false, transition: ''});
  });

  it('the AIM does not wait for frames — a starved compositor still hands over long before the safety (PL-294)', async () => {
    // The full-motion road: two equal samples of the target's rect, then the travel leg. On a 4K commit stall one
    // frame took 1.6 s, and the aim loop on bare rAF spent its whole 2 s safety waiting for two of them. On the probe
    // clock it samples on a timer when no frame comes (this environment has no rAF at all — the starved case).
    reduceMotionOverrideState.enabled = false;
    const target = document.createElement('div');
    target.getBoundingClientRect = () => ({left: 10, top: 20, width: 120, height: 168, right: 130, bottom: 188, x: 10, y: 20, toJSON: () => ({})} as DOMRect);
    document.body.appendChild(target);
    const proxy = document.createElement('div');
    document.body.appendChild(proxy);
    // (Measured on the clock the hand-over runs on.)
    const t0 = motion.now();
    const done = await motion.drive(new Promise<number>((resolve) => {
      settleBatchProxiesOnto({pairs: [{proxy, target}], onDone: () => resolve(motion.now() - t0)});
    }), 'the hand-over');
    expect(done, 'handed over on the probe clock, not on the 2 s rAF-starvation net').is.below(1400);
    expect(target.classList.contains('con-deal-hold'), 'and the real card is released').is.false;
  });

  /**
   * A CEILING NEVER SHRINKS WITH THE MOTION SETTING (CLAUDE.md invariant 18; `.claude/rules/animations.md` § A MOTION
   * IS RIGHT ON A SLOW FRAME, law 11). The travel leg's release bound and the aim's safety are «never happened» bounds
   * over a motion: sized by `motionMs` they ran out SOONER on a faster setting — the functional e2e's ×0.5, the `swift`
   * preset — while the page's frame is as long as ever, and let the real card snap in under a proxy still in the air.
   */
  it('a travel the page gives no time is let go at its ceiling — as late on a faster motion setting as on the standard one', async () => {
    reduceMotionOverrideState.enabled = false;
    setMotionSpeedPreset('swift');
    try {
      const target = document.createElement('div');
      target.getBoundingClientRect = () => ({left: 10, top: 20, width: 120, height: 168, right: 130, bottom: 188, x: 10, y: 20, toJSON: () => ({})} as DOMRect);
      document.body.appendChild(target);
      const proxy = document.createElement('div');
      document.body.appendChild(proxy);
      // The page gives the motion no time: GSAP's root stands, the kernel's clock runs.
      gsap.globalTimeline.pause();
      let doneAt: number | undefined;
      settleBatchProxiesOnto({pairs: [{proxy, target}], onDone: () => {
        doneAt = motion.now();
      }});
      await motion.until(() => gsap.getTweensOf(proxy).some((t) => t.duration() > 0), 'the travel leg leaves', 1000);
      const leftAt = motion.now();
      const ceiling = motionCeilingMs(190) + 400;
      await motion.advance(ceiling - 40 - (motion.now() - leftAt));
      expect(target.classList.contains('con-deal-hold'),
        `the real card stays held under its proxy until the travel's ceiling (${ceiling} ms after it left) — it never shrinks at ×0.65`).to.eq(true);
      expect(doneAt, 'and nothing is handed over').to.eq(undefined);
      await motion.advance(40 + PROBE_TICK_FALLBACK_MS + 20);
      expect(doneAt, 'past the ceiling the hand-over is made').to.not.eq(undefined);
      expect(target.classList.contains('con-deal-hold'), 'and the real card is released').to.eq(false);
    } finally {
      gsap.globalTimeline.resume();
      setMotionSpeedPreset('standard');
      __resetMotionTokensForTesting();
    }
  });

  it('a pair with no real counterpart still finishes (nothing is held, nothing waits)', () => {
    const proxy = document.createElement('div');
    let done = false;
    settleBatchProxiesOnto({pairs: [{proxy, target: undefined}], onDone: () => {
      done = true;
    }});
    expect(done).is.true;
  });
});
