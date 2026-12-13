import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {
  captureCards, cardRectOf, clearSurfaceParking, convoyBeats, liveFlightProxies, measureTargets, parkSurface,
  registerStartDockLayer, resetStartDockMotion, staggerFor, unparkSurface,
} from '@/client/console/startDockMotion';
import {FACE_DOWN_DEG} from '@/client/console/cardFlight/card3dInner';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

/**
 * THE CARD FLIGHT CORE of the Game Start Workspace.
 *
 * The regression this file exists for: a convoy used to clear the WHOLE proxy
 * layer when it finished, so in a combined transition (the bought projects
 * gliding grid → summary WHILE the earlier piles opened into theirs) the
 * SHORTER convoy wiped the longer one's still-airborne cards — their
 * timelines kept running and kept revealing destinations, so the tail of the
 * set appeared to teleport into the summary one card at a time, and it got
 * worse the more projects were bought. Ownership is per batch now.
 *
 * jsdom has no layout engine, so every rect here is stubbed; what is under
 * test is OWNERSHIP and SEQUENCING, not pixels (those are verified by hand). The flights fly on the MOTION CLOCK: on the
 * wall a machine that stood for a moment ended a convoy of twelve at nine (2026-12-13).
 */
describe('startDockMotion — flight ownership and handoff', () => {
  let layer: HTMLElement;
  let motion: MotionClock;

  const rect = (el: HTMLElement, x: number, y: number, w = 200, h = 288): HTMLElement => {
    el.getBoundingClientRect = () => ({
      left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y,
      toJSON: () => ({}),
    }) as DOMRect;
    return el;
  };

  const slot = (x: number, y: number): HTMLElement => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    return rect(el, x, y);
  };

  const sources = (n: number, x = 0) => Array.from({length: n}, (_v, i) => ({
    name: `card-${x}-${i}` as CardName,
    el: slot(x + i * 4, 100 + i * 3),
  }));

  beforeEach(() => {
    document.body.innerHTML = '';
    layer = document.createElement('div');
    document.body.appendChild(layer);
    registerStartDockLayer(layer);
    motion = installMotionClock({pageNow: true});
  });

  afterEach(() => {
    resetStartDockMotion();
    registerStartDockLayer(undefined);
    document.body.innerHTML = '';
    motion.uninstall();
  });

  it('captures EVERY measurable source as a real 3D body', () => {
    const capture = captureCards(sources(5));
    expect(capture.names.length).to.eq(5);
    expect(capture.uncaptured.length).to.eq(0);
    const proxies = liveFlightProxies();
    expect(proxies.length).to.eq(5);
    for (const p of proxies) {
      expect(p.querySelector('.con-card3d__face'), 'face').to.not.eq(null);
      expect(p.querySelector('.con-card3d__back'), 'back').to.not.eq(null);
      expect(p.querySelector('.con-card3d__edge'), 'edge').to.not.eq(null);
      expect(p.classList.contains('con-card3d-outer'), 'perspective owner').to.eq(true);
    }
    capture.dispose();
  });

  it('reports an unmeasurable source instead of pretending it flew', () => {
    const bad = document.createElement('div'); // no rect → 0×0 in jsdom
    document.body.appendChild(bad);
    const capture = captureCards([
      ...sources(2),
      {name: 'ghost' as CardName, el: bad},
    ]);
    expect(capture.names.length).to.eq(2);
    expect(capture.uncaptured).to.deep.eq(['ghost']);
    capture.dispose();
  });

  /** ⚠️ THE REGRESSION. Two convoys share the layer; the short one must not
   *  take the long one's cards with it when it finishes. */
  it('one convoy finishing does NOT destroy another convoy still in the air', async () => {
    const target = slot(900, 600);
    const short = captureCards(sources(1, 0));
    const long = captureCards(sources(12, 400));

    let proxiesWhenShortEnded = -1;
    const landedLong: Array<CardName> = [];
    let liveAtEveryLongLanding = true;

    const shortFlight = short.flyTo(() => target, undefined, {flipTo: FACE_DOWN_DEG}).then(() => {
      proxiesWhenShortEnded = liveFlightProxies().length;
    });
    const longFlight = long.flyTo(() => target, (n) => {
      landedLong.push(n);
      // A landing card must still HAVE a body at the moment it lands.
      if (liveFlightProxies().length === 0) {
        liveAtEveryLongLanding = false;
      }
    });

    await motion.drive(Promise.all([shortFlight, longFlight]), 'both convoys end');

    // The short convoy ended first and left the long one's bodies alone.
    expect(proxiesWhenShortEnded, 'survivors when the short convoy ended')
      .to.be.greaterThan(0);
    expect(liveAtEveryLongLanding, 'every long-convoy landing had a body').to.eq(true);
    // EVERY card of the long convoy landed — none was dropped, none doubled.
    expect(landedLong.length).to.eq(12);
    expect(new Set(landedLong).size).to.eq(12);
    // Both batches cleaned up after themselves.
    expect(liveFlightProxies().length).to.eq(0);
  });

  /**
   * THE HANDOFF: the destination is revealed FIRST and the proxy is retired
   * only afterwards. There must never be a frame with no card at all (reveal
   * after hide), and the reveal must not happen mid-carry (which would be the
   * two-visible-copies artefact).
   */
  it('reveals the destination while the proxy still stands, never before landing', async () => {
    const target = slot(700, 500);
    const capture = captureCards(sources(3));
    const started = motion.now();
    const observations: Array<{visible: boolean, elapsed: number}> = [];
    await motion.drive(capture.flyTo(() => target, () => {
      // At reveal time the flyer layer still owns at least one visible body:
      // the destination and the proxy overlap, they are never both absent.
      const visible = liveFlightProxies().some((p) => p.style.visibility !== 'hidden');
      observations.push({visible, elapsed: motion.now() - started});
    }), 'the flight ends');
    expect(observations.length).to.eq(3);
    for (const o of observations) {
      expect(o.visible, 'a body is on screen at the handoff frame').to.eq(true);
      // …and nothing was revealed at t≈0: every card genuinely travelled.
      expect(o.elapsed, 'the card actually flew').to.be.greaterThan(120);
    }
    capture.dispose();
  });

  /**
   * A COPY HANDS OVER TO A SLOT AT REST (2026-12-05): the reveal used to open the landed slot's cursor gate UNDER the
   * copy — the card grew 6 % from its foot while the copy stood at the resting size, and had grown a quarter to a
   * half of that by the frame the copy left (11.5 and 21.5 px at 4K: the witness's `handoff` on the start's queue).
   * The handoff marks the slot it lands on for exactly the copy's last frames (`[data-landing]` shuts the gate).
   */
  it('the slot a card lands on is MARKED while its copy stands over it, and gives the mark back with the copy', async () => {
    const target = slot(700, 500);
    const capture = captureCards(sources(1));
    const atReveal: Array<{marked: boolean, copy: boolean}> = [];
    await motion.drive(capture.flyTo(() => target, () => {
      atReveal.push({marked: target.hasAttribute('data-landing'), copy: liveFlightProxies().some((p) => p.style.visibility !== 'hidden')});
    }), 'the flight ends');
    expect(atReveal, 'at the reveal the copy still stands and the slot wears the mark').to.deep.eq([{marked: true, copy: true}]);
    // …and the mark leaves with the copy — the flight's own end is after the handoff's frames.
    expect(target.hasAttribute('data-landing'), 'the mark is given back: the cursor may arrive').to.eq(false);
    expect(liveFlightProxies().some((p) => p.style.visibility !== 'hidden'), 'the copy is gone').to.eq(false);
    capture.dispose();
  });

  it('a copy taken away INSIDE the frames of its handoff gives the mark back too — the kill path, not only the frames', async () => {
    // (The frames are a scope's and never run after it has ended: the mark is kept on the copy, and whatever takes
    // the copy away lifts it — a slot that outlived the frames would otherwise keep its cursor shut.)
    const target = slot(700, 500);
    const capture = captureCards(sources(1));
    const seen: Array<{atReveal: boolean, afterTheCopyLeft: boolean}> = [];
    await motion.drive(capture.flyTo(() => target, () => {
      const atReveal = target.hasAttribute('data-landing');
      capture.dispose();
      seen.push({atReveal, afterTheCopyLeft: target.hasAttribute('data-landing')});
    }), 'the flight ends');
    expect(seen).to.deep.eq([{atReveal: true, afterTheCopyLeft: false}]);
    expect(liveFlightProxies().length).to.eq(0);
  });

  it('carries a LARGE set whole — no cap, no per-card bail-out', async () => {
    const target = slot(800, 400);
    const capture = captureCards(sources(20));
    expect(capture.names.length).to.eq(20);
    const landed: Array<CardName> = [];
    await motion.drive(capture.flyTo(() => target, (n) => landed.push(n)), 'the set lands');
    expect(landed.length).to.eq(20);
    expect(new Set(landed).size).to.eq(20);
    expect(liveFlightProxies().length).to.eq(0);
  });

  it('a disposed capture never leaves a body behind', () => {
    const capture = captureCards(sources(4));
    expect(liveFlightProxies().length).to.eq(4);
    capture.dispose();
    expect(liveFlightProxies().length).to.eq(0);
    capture.dispose(); // idempotent
    expect(liveFlightProxies().length).to.eq(0);
  });

  describe('measureTargets — destinations are measured, never assumed', () => {
    it('resolves what exists and NAMES what does not', async () => {
      const a = slot(10, 10);
      const missingEl = document.createElement('div');
      document.body.appendChild(missingEl);
      const here = 'here' as unknown as CardName;
      const gone = 'gone' as unknown as CardName;
      const {rects, missing} = await motion.drive(measureTargets(
        [here, gone],
        (n) => (n === here ? a : missingEl),
        2), 'both looked for');
      expect(rects.get(here)?.w).to.eq(200);
      expect(missing).to.deep.eq([gone]);
    });

    it('a tile that appears a few frames late is still measured', async () => {
      const late = document.createElement('div');
      document.body.appendChild(late);
      let frames = 0;
      late.getBoundingClientRect = () => {
        frames++;
        return (frames > 2 ?
          {left: 5, top: 6, right: 205, bottom: 294, width: 200, height: 288, x: 5, y: 6} :
          {left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0}) as DOMRect;
      };
      const lateName = 'late' as unknown as CardName;
      const {rects, missing} = await motion.drive(measureTargets([lateName], () => late, 20), 'the late tile measured');
      expect(missing.length).to.eq(0);
      expect(rects.get(lateName)?.x).to.eq(5);
    });
  });

  it('cardRectOf measures the CARD inside a slot, not the slot box', () => {
    const host = slot(0, 0);
    const card = document.createElement('div');
    card.className = 'pcard';
    host.appendChild(card);
    rect(card, 12, 14, 100, 144);
    expect(cardRectOf(host)).to.deep.eq({x: 12, y: 14, w: 100, h: 144});
    expect(cardRectOf(null)).to.eq(undefined);
  });

  /** Adaptive, never truncating — the convoy spreads out but nothing drops. */
  it('the convoy stagger compresses with the batch and never hits zero', () => {
    expect(staggerFor(2)).to.be.greaterThan(staggerFor(20));
    for (const n of [2, 5, 10, 15, 20, 40]) {
      expect(staggerFor(n), `n=${n}`).to.be.greaterThan(0);
    }
    // The published beats grow with the count (a host timing against them
    // must never be told a 20-card convoy lands as fast as a 2-card one).
    expect(convoyBeats(20).landed).to.be.greaterThan(convoyBeats(2).landed);
  });
});

/*
 * A SURFACE'S PARK / UNPARK SETTLES ON EVERY WAY ITS TWEEN ENDS (FREEZE ZERO, stage 3 — the census's unbounded waits).
 *
 * Every park, unpark and `clearSurfaceParking` of an element begins with `killTweensOf` of that element, and a killed
 * GSAP tween never fires `onComplete` (gsap-core `_interrupt`: only `onInterrupt`). The two used to resolve on
 * `onComplete` alone, so an `await` on a park that the next unpark of the same element killed stood for ever — in the
 * start scene the transition's `finally` with it (its busy flags, the opening's absorber that swallows every press),
 * in the carryover picker its stage move. GSAP's clock is STOPPED here (its global timeline paused — a window that
 * does not paint): a tween moves only when something ends it, and the kernel's clock is manual.
 */
describe('startDockMotion — a surface\'s park and unpark settle on every way their tween ends', () => {
  let clock: ManualFlowClock;
  let surface: HTMLElement;
  let warns: Array<string>;
  let warnWas: typeof console.warn;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    gsap.globalTimeline.pause();
    surface = document.createElement('div');
    document.body.appendChild(surface);
    warns = [];
    warnWas = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warns.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.warn = warnWas;
    clearSurfaceParking(surface);
    surface.remove();
    gsap.globalTimeline.resume();
    setFlowClock(undefined);
  });

  /** Every continuation already due runs (the wait's, the helper's, the caller's) — microtasks only, no time passes. */
  async function drain(): Promise<void> {
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
    }
  }

  /** Every way the wait could SAY its end: the kernel's bound line, the ceiling line of its node. */
  const bounds = (): Array<string> => warns.filter((line) => line.startsWith('[flow] bound') || line.startsWith('[wait-graph] ceiling'));

  it('a park the next unpark of the same element kills still ends — and so does an unpark `clearSurfaceParking` takes back', async () => {
    let parked = false;
    void parkSurface(surface, 1).then(() => {
      parked = true;
    });
    await drain();
    expect(parked, 'the park is in flight').to.eq(false);

    let unparked = false;
    void unparkSurface(surface, 1).then(() => {
      unparked = true;
    });
    await drain();
    expect(parked, 'the park the unpark killed has ended — its await goes on').to.eq(true);
    expect(unparked, 'the unpark is in flight').to.eq(false);

    clearSurfaceParking(surface);
    await drain();
    expect(unparked, 'the unpark taken back has ended too').to.eq(true);
    expect(bounds(), 'an interrupt is an ending of its own, never a ceiling').to.deep.eq([]);
  });

  it('a park on a page whose GSAP clock stands ends on its ceiling, said once — the surface stands where the park ends', async () => {
    let parked = false;
    void parkSurface(surface, 1).then(() => {
      parked = true;
    });
    clock.advance(motionCeilingMs(210));
    await drain();
    expect(parked, 'a ceiling is never shorter than the motion').to.eq(false);

    clock.advance(10_000);
    await drain();
    expect(parked, 'the ceiling ended the wait').to.eq(true);
    expect(bounds(), 'and said so').to.have.length(1);
    expect([surface.style.opacity, surface.style.visibility], 'the park\'s own end: the surface is out').to.deep.eq(['0', 'hidden']);
  });

  it('an unpark on a page whose GSAP clock stands ends on its ceiling — the surface stands where the unpark ends', async () => {
    let unparked = false;
    void unparkSurface(surface, -1).then(() => {
      unparked = true;
    });
    // (No reading of its first frame here: under a paused global timeline GSAP defers even a `fromTo`'s immediate
    // render, so the start pose is not this row's to read — its END is.)
    clock.advance(10_000);
    await drain();
    expect(unparked, 'the ceiling ended the wait').to.eq(true);
    expect(bounds(), 'and said so').to.have.length(1);
    // (Its own clean-up — `clearProps` — is a `gsap.set` of its `onComplete`, which a stopped clock defers like any set.)
    expect(surface.style.opacity, 'the unpark\'s own end: the surface is back').to.eq('1');
  });

  /*
   * …BUT A STARVED PAGE IS NOT A STOPPED CLOCK. GSAP books a frame longer than half a second as 33 ms, so on a page that
   * paints every 600 ms a 230 ms tween legitimately takes seconds of wall time: the ceiling counts the motion time the
   * page GAVE (`kernel/frameWitness.ts`), never the wall — CI's E2E on the 4K start profile and the tenders' screencast
   * (2026-12-05): «a surface unparks did not come in 1631 ms», a defect filed over a slow page and the surface snapped
   * to its end mid-arc. GSAP stands here too: what this row reads is only WHEN the ceiling may come.
   */
  it('a starved page gives the motion its time: no ceiling on the wall — and a page that gave the time and still has no end says it', async () => {
    let gapMs = 600;
    const base = createManualClock(0);
    const starving: ManualFlowClock = {...base, nextFrame: (fn) => {
      const handle = base.setTimeout(fn, gapMs);
      return () => base.clearTimeout(handle);
    }};
    setFlowClock(starving);
    let unparked = false;
    void unparkSurface(surface, -1).then(() => {
      unparked = true;
    });
    starving.advance(6_000);
    await drain();
    expect({unparked, said: bounds()}, 'six seconds of a page that paints every 600 ms gave the motion ~330 ms: it still waits, and says nothing')
      .to.deep.eq({unparked: false, said: []});
    expect(surface.style.opacity, 'nothing snapped the surface mid-arc').to.not.eq('1');
    // The page paints again: its frames give the motion its time, and a tween that STILL has no end is a «never happened».
    gapMs = 16;
    starving.advance(motionCeilingMs(230) + 1_400 + 2_000);
    await drain();
    expect(unparked, 'the ceiling ended the wait once the page had given the time').to.eq(true);
    expect(bounds(), 'said once — by its node, as a ceiling').to.have.length(1);
    expect(bounds()[0], 'the node of the wait graph names it').to.match(/^\[wait-graph\] ceiling start-dock:surface-motion/);
    expect(surface.style.opacity, 'the unpark\'s own end: the surface is back').to.eq('1');
  });
});
