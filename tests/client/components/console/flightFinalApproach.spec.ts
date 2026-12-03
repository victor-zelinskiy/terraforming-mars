import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {liveFlightProxies, registerStartDockLayer, reseatCards, resetStartDockMotion, slideIntoLayout} from '@/client/console/startDockMotion';
import {approachLeft, approachWeight, followPlace, newFlightBend, tiltLeft} from '@/client/console/cardFlight/finalApproach';
import {addCardCarry} from '@/client/console/cardDeal/cardCarry';
import {placePassListening, resetPlaceReads, watchedPlaces, watchPlace} from '@/client/console/cardFlight/placeReads';
import {CARD_NATURAL_W} from '@/client/console/cardDeal/cardDealModel';

/**
 * THE FINAL APPROACH OF A FLIGHT (`cardFlight/finalApproach.ts`) — a place that moved after the flight was planned is
 * TRAVELLED to, never hopped onto.
 *
 * The defect (the owner, 2026-12-03: at the start of a game a played Prelude flies to «РАЗЫГРАНО» and, at the very end,
 * hops onto its place in one frame): the dock flights read the live place at 80 % of the carry's TIME and ramped the
 * correction «from 0.8» of its EASED progress — which at that moment is already 0.92. Sixty per cent of the correction
 * arrived in ONE frame; the layout slide (`power3.inOut`, a read at 75 % of the time) took seventy-five.
 *
 * The flights here are the product's own (`reseatCards` — the seat's card going home to the shelf; `slideIntoLayout`),
 * on GSAP's own clock stepped by hand at 120 steps a second. The flight is VERTICAL and the place moves SIDEWAYS, so
 * the proxy's x is the correction's weight and nothing else: `weight = (x − x₀) / shift`.
 */
describe('a flight\'s final approach — a place that moved is travelled to, never hopped onto', () => {
  let layer: HTMLElement;
  const SHIFT = 60;
  const STEP = 1 / 120;

  const rect = (el: HTMLElement, x: number, y: number, w = 200, h = 288): HTMLElement => {
    el.getBoundingClientRect = () => ({left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y, toJSON: () => ({})}) as DOMRect;
    return el;
  };
  const slot = (x: number, y: number): HTMLElement => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    return rect(el, x, y);
  };

  beforeEach(() => {
    document.body.innerHTML = '';
    layer = document.createElement('div');
    document.body.appendChild(layer);
    registerStartDockLayer(layer);
  });
  afterEach(() => {
    resetStartDockMotion();
    registerStartDockLayer(undefined);
    document.body.innerHTML = '';
  });

  /** Step GSAP's clock until `over()`; the correction's weight at every step. */
  const weightsUntil = (proxy: HTMLElement, over: () => boolean): Array<number> => {
    const x0 = Number(gsap.getProperty(proxy, 'x'));
    const weights: Array<number> = [];
    for (let i = 0; i < 1200 && !over(); i++) {
      gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
      weights.push((Number(gsap.getProperty(proxy, 'x')) - x0) / SHIFT);
    }
    return weights;
  };
  const largestStep = (weights: ReadonlyArray<number>): number => weights.reduce((worst, w, i) => Math.max(worst, i === 0 ? Math.abs(w) : Math.abs(w - weights[i - 1])), 0);

  describe('the law (pure)', () => {
    it('the weight is 0 at the frame of the read and 1 at the touchdown, whatever the progress of the read', () => {
      for (const from of [0.8, 0.92, 0.9375]) {
        expect(approachWeight(from, from)).to.equal(0);
        expect(approachWeight(from, 1)).to.equal(1);
        expect(approachWeight(from, (from + 1) / 2)).to.be.closeTo(0.5, 1e-9);
      }
    });

    it('no read yet weighs nothing; a read AT the touchdown is applied whole (a starved frame jumps the mark)', () => {
      expect(approachWeight(-1, 0.95)).to.equal(0);
      expect(approachWeight(1, 1)).to.equal(1);
    });

    it('a residual tilt is whole at the start, gone from its mark on, and CONTINUOUS at the mark', () => {
      expect(tiltLeft(0)).to.equal(1);
      expect(tiltLeft(0.85)).to.equal(0);
      expect(tiltLeft(1)).to.equal(0);
      expect(tiltLeft(0.8499), 'no share of the tilt is left to drop at the switch').to.be.lessThan(0.001);
      // (The formula it replaces still held 23 % there: cos(0.85 · π / 2).)
      expect(Math.cos(0.85 * Math.PI * 0.5)).to.be.greaterThan(0.23);
    });

    it('the bend begins and ends with no speed of its own (a smoothstep of the path between the look and the touchdown)', () => {
      // A hundredth of the way in, a linear ramp has covered a hundredth; the follower — three ten-thousandths.
      expect(approachWeight(0.8, 0.802)).to.be.lessThan(0.0004);
      expect(approachWeight(0.8, 0.998)).to.be.greaterThan(0.9996);
      expect(approachLeft(0.8, 0.8)).to.equal(1);
      expect(approachLeft(0.8, 1)).to.equal(0);
    });

    it('THE FOLLOWER: an unreadable look is asked again; the first readable one opens the bend with all of it left', () => {
      const bend = newFlightBend();
      expect(followPlace(bend, 0.81, undefined)).to.deep.equal({x: 0, y: 0, scale: 0});
      expect(bend.from).to.equal(-1);
      expect(followPlace(bend, 0.84, {x: 10, y: 0, scale: 0}), 'the frame of the look adds nothing to the pose').to.deep.equal({x: 0, y: 0, scale: 0});
      expect(bend.from).to.equal(0.84);
      // Half the remaining path later, half of it is covered.
      expect(followPlace(bend, 0.92, {x: 10, y: 0, scale: 0}).x).to.be.closeTo(5, 1e-9);
      expect(followPlace(bend, 1, {x: 10, y: 0, scale: 0}).x, 'the touchdown stands on the place').to.equal(10);
    });

    it('THE FOLLOWER: a place that moves AGAIN adds to what is left to cover, never to the pose', () => {
      const still = newFlightBend();
      const stepped = newFlightBend();
      followPlace(still, 0.8, {x: 10, y: 4, scale: 0.02});
      followPlace(stepped, 0.8, {x: 10, y: 4, scale: 0.02});
      // The frame the place steps on (a sibling landed, the row re-flowed by 40 px): the pose is the one it would have
      // had with no step at all — the latest difference weighed by a ramp put `weight × 40` px into this one frame.
      const calm = followPlace(still, 0.9, {x: 10, y: 4, scale: 0.02});
      const shaken = followPlace(stepped, 0.9, {x: 50, y: -6, scale: 0.05});
      expect(shaken.x).to.be.closeTo(calm.x, 1e-9);
      expect(shaken.y).to.be.closeTo(calm.y, 1e-9);
      expect(shaken.scale).to.be.closeTo(calm.scale, 1e-9);
      // (THE PLANTED CONTROL — the law as it stood: the latest difference times the ramp. Half the bend is covered at
      // this frame, so half of the 40 px step lands in it.)
      const weighed = (diff: number) => diff * approachWeight(0.8, 0.9);
      expect(weighed(50) - weighed(10), 'the hop the weighed difference made').to.be.closeTo(20, 1e-9);
      // …the step is worked off over the path that is left, and the touchdown stands on the place as it is NOW.
      const next = followPlace(stepped, 0.95, {x: 50, y: -6, scale: 0.05});
      expect(next.x).to.be.greaterThan(shaken.x).and.lessThan(50);
      expect(followPlace(stepped, 1, {x: 50, y: -6, scale: 0.05})).to.deep.equal({x: 50, y: -6, scale: 0.05});
    });

    it('THE FOLLOWER: a look taken ON the touchdown frame is applied whole (a starved frame jumps the mark)', () => {
      const bend = newFlightBend();
      expect(followPlace(bend, 1, {x: 33, y: -7, scale: 0.1})).to.deep.equal({x: 33, y: -7, scale: 0.1});
    });
  });

  it('RESEAT, the place moves TWICE (the shelf re-flows again while the card is already bending onto it): the second step is travelled too', () => {
    const from = slot(500, 100);
    const to = slot(500, 700);
    let landed = false;
    void reseatCards([{name: 'Biolab' as CardName, fromEl: from, toEl: to}], () => {
      landed = true;
    });
    const proxy = liveFlightProxies()[0];
    rect(to, 500 + SHIFT / 2, 700);
    const x0 = Number(gsap.getProperty(proxy, 'x'));
    const weights: Array<number> = [];
    let steppedAt = -1;
    for (let i = 0; i < 1200 && !landed; i++) {
      gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
      const w = (Number(gsap.getProperty(proxy, 'x')) - x0) / SHIFT;
      // The place takes its second step when most of the first bend is covered (0.35 of the 0.5 it asked for). Weighing
      // the LATEST difference by the ramp put `weight × step` into that one frame — 0.7 × 30 px, a third of the whole.
      if (steppedAt < 0 && w > 0.35) {
        steppedAt = i;
        rect(to, 500 + SHIFT, 700);
      }
      weights.push(w);
    }
    expect(landed, 'the card landed').to.equal(true);
    expect(steppedAt, 'the place moved again under a card already bending').to.be.greaterThan(-1);
    expect(weights[weights.length - 1], 'the card lands on the place where it stands NOW').to.be.closeTo(1, 0.01);
    expect(largestStep(weights), `the largest share of the correction taken in one step of ${Math.round(STEP * 1000)} ms — the hop`).to.be.lessThan(0.3);
  });

  it('RESEAT (the seat\'s card going home to «РАЗЫГРАНО»): the shelf moved under the flight — no step of the correction is a hop, and the card lands on the shelf where it stands', () => {
    const from = slot(500, 100);
    const to = slot(500, 700);
    let landed = false;
    void reseatCards([{name: 'Biolab' as CardName, fromEl: from, toEl: to}], () => {
      landed = true;
    });
    const proxy = liveFlightProxies()[0];
    expect(proxy, 'the flight has a body').to.not.equal(undefined);
    // THE PLACE MOVES after the flight was planned (the shelf finishing its return under the card).
    rect(to, 500 + SHIFT, 700);
    const weights = weightsUntil(proxy, () => landed);
    expect(landed, 'the card landed').to.equal(true);
    expect(weights[weights.length - 1], 'the card lands on the place where it stands NOW').to.be.closeTo(1, 0.01);
    expect(largestStep(weights), `the largest share of the correction taken in one step of ${Math.round(STEP * 1000)} ms — the hop`).to.be.lessThan(0.3);
  });

  it('LAYOUT SLIDE: the row moved under the slide — no step of the correction is a hop, and the card lands on its place', () => {
    const to = slot(500, 700);
    let landed = false;
    void slideIntoLayout([{name: 'Mohole' as CardName, from: {x: 500, y: 100, w: 200, h: 288}, toEl: to}], () => {
      landed = true;
    });
    const proxy = liveFlightProxies()[0];
    expect(proxy, 'the slide has a body').to.not.equal(undefined);
    rect(to, 500 + SHIFT, 700);
    const weights = weightsUntil(proxy, () => landed);
    expect(landed, 'the card landed').to.equal(true);
    expect(weights[weights.length - 1], 'the card lands on the place where it stands NOW').to.be.closeTo(1, 0.01);
    expect(largestStep(weights), `the largest share of the correction taken in one step of ${Math.round(STEP * 1000)} ms — the hop`).to.be.lessThan(0.3);
  });

  /**
   * THE SHARED CARD CARRY (`cardDeal/cardCarry.ts` — the deal, the draft's pick, the research rise): the same read at a
   * share of the TIME under a ramp of the eased progress; on an arrival's `power2.out` the progress at 80 % of the time
   * is 0.96 — four fifths of the correction in one frame.
   */
  for (const ease of ['power2.inOut', 'power2.out']) {
    it(`CARD CARRY (${ease}): the place moved under the carry — no step of the correction is a hop, and the card lands on its place`, () => {
      const el = document.createElement('div');
      document.body.appendChild(el);
      const naturalH = 460;
      let live = {left: 500, top: 700, width: CARD_NATURAL_W};
      const tl = gsap.timeline();
      addCardCarry(tl, 0, el, {
        naturalH, from: {x: 500, y: 100, scale: 1}, to: {x: 500, y: 700, scale: 1}, duration: 0.4, sag: 0, ease,
        retarget: () => live,
      });
      gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
      live = {left: 500 + SHIFT, top: 700, width: CARD_NATURAL_W};
      const x0 = 500;
      const weights: Array<number> = [];
      for (let i = 0; i < 400 && tl.progress() < 1; i++) {
        gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
        weights.push((Number(gsap.getProperty(el, 'x')) - x0) / SHIFT);
      }
      expect(tl.progress(), 'the carry ended').to.equal(1);
      expect(weights[weights.length - 1], 'the card lands on the place where it stands NOW').to.be.closeTo(1, 0.01);
      expect(largestStep(weights), 'the largest share of the correction taken in one step — the hop').to.be.lessThan(0.3);
      tl.kill();
    });
  }

  it('A RESIDUAL TILT SQUARES OUT, it does not snap: the tilt of a lifted card reaches zero continuously', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const tl = gsap.timeline();
    const ROT = 10;
    addCardCarry(tl, 0, el, {naturalH: 460, from: {x: 100, y: 100, scale: 1}, to: {x: 900, y: 500, scale: 1}, duration: 0.4, sag: 0, rotFrom: ROT});
    const rotations: Array<number> = [ROT];
    for (let i = 0; i < 400 && tl.progress() < 1; i++) {
      gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
      rotations.push(Number(gsap.getProperty(el, 'rotation')));
    }
    expect(rotations[rotations.length - 1], 'the card lands square').to.be.closeTo(0, 0.001);
    const worst = rotations.reduce((w, r, i) => Math.max(w, i === 0 ? 0 : Math.abs(r - rotations[i - 1])), 0);
    expect(worst, `the largest turn taken in one step of ${Math.round(STEP * 1000)} ms (degrees of a ${ROT}° tilt) — the snap`).to.be.lessThan(1);
    tl.kill();
  });

  /**
   * THE READS OF A CONVOY ARE ONE PHASE (`cardFlight/placeReads.ts`): a read after a write makes the browser bring the
   * page up to date, so a dozen flights that each write a pose and read a rect cost a dozen passes a frame. A watched
   * place is read once, at the START of GSAP's tick — before the root timeline renders a single tween.
   */
  describe('the live places are read in one phase of the frame', () => {
    afterEach(() => resetPlaceReads());

    /** Run `inTick` inside the next `ticks` ticks of GSAP's real ticker (after the root's render, as a tween's update is). */
    const overTicks = (ticks: number, inTick: (n: number) => void): Promise<void> => new Promise((resolve) => {
      let n = 0;
      const listener = () => {
        inTick(n);
        if (++n >= ticks) {
          gsap.ticker.remove(listener);
          resolve();
        }
      };
      gsap.ticker.add(listener);
    });

    it('however many flights ask in one tick, a place is read ONCE — and before the first of them writes', async () => {
      let reads = 0;
      const order: Array<string> = [];
      const place = watchPlace(() => {
        reads++;
        order.push('read');
        return {x: reads};
      });
      const perTick: Array<number> = [];
      await overTicks(5, () => {
        const before = reads;
        for (let flight = 0; flight < 12; flight++) {
          place.now();
          order.push('write');
        }
        perTick.push(reads - before);
        order.push('|');
      });
      // The tick the watch is born in has no pass yet (every ask reads); from the next one on the pass has read it
      // already, ahead of every ask: no read stands between two writes.
      expect(perTick.slice(1), 'reads taken INSIDE a tick, between the writes').to.deep.equal([0, 0, 0, 0]);
      const ticks = order.join(' ').split(' | ');
      expect(ticks[1].startsWith('read write'), `a tick is «read, then writes»: ${ticks[1].slice(0, 40)}`).to.equal(true);
      expect(ticks[1].split(' ').filter((w) => w === 'read')).to.have.length(1);
    });

    it('the touchdown frame reads the place as it stands in this very frame', async () => {
      let x = 0;
      const place = watchPlace(() => ({x}));
      const seen: Array<number | undefined> = [];
      await overTicks(3, (n) => {
        x = 100 + n; // the place moves in this tick, after the pass
        seen.push(n === 2 ? place.now(true)?.x : place.now()?.x);
      });
      expect(seen[2], 'an exact read sees the move of this very tick').to.equal(102);
      expect(seen[1], 'a pass read is the place before the moves of this tick').to.equal(100);
    });

    it('a place nobody asks about any more is let go by the pass itself — a killed flight says no goodbye', async () => {
      const place = watchPlace(() => ({x: 1}));
      place.now();
      expect(watchedPlaces()).to.equal(1);
      await overTicks(6, () => undefined);
      expect(watchedPlaces(), 'the watch ended with its flight').to.equal(0);
      // …and the pass left GSAP's ticker with its last place: the ticker sleeps only while the root's render is alone on it.
      expect(placePassListening(), 'the pass left the ticker').to.equal(false);
    });

    it('a convoy of flights lets go of every place it watched', () => {
      const pairs = Array.from({length: 6}, (_v, i) => ({name: `card-${i}` as CardName, fromEl: slot(100 + i * 40, 100), toEl: slot(100 + i * 40, 700)}));
      let landed = 0;
      void reseatCards(pairs, () => {
        landed++;
      });
      for (let i = 0; i < 2400 && landed < pairs.length; i++) {
        gsap.globalTimeline.time(gsap.globalTimeline.time() + STEP);
      }
      expect(landed, 'every card landed').to.equal(pairs.length);
      resetStartDockMotion();
      expect(watchedPlaces()).to.equal(0);
    });
  });

  it('a place that did NOT move bends nothing (the control of the measure: the weight reads the correction alone)', () => {
    const from = slot(500, 100);
    const to = slot(500, 700);
    let landed = false;
    void reseatCards([{name: 'Biolab' as CardName, fromEl: from, toEl: to}], () => {
      landed = true;
    });
    const weights = weightsUntil(liveFlightProxies()[0], () => landed);
    expect(landed).to.equal(true);
    expect(largestStep(weights), 'a vertical flight onto a standing place never moves sideways').to.be.lessThan(0.001);
  });
});
