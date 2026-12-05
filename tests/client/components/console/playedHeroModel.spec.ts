import {expect} from 'chai';
import {
  planHeroPath,
  heroPoint,
  heroTiltAt,
  heroScaleAt,
  heroFlipAt,
  heroProgressAt,
  peakTiltFor,
  heroCenter,
  HERO_LIFT_SCALE,
  HERO_FLIP_START_T,
  HERO_FLIP_END_T,
  HERO_RETARGET_AT,
  HeroRect,
} from '@/client/console/played/playedHeroModel';
import {approachWeight} from '@/client/console/cardFlight/finalApproach';

const VIEW = {viewportW: 1920, viewportH: 1080};

function rect(x: number, y: number, w: number, h: number): HeroRect {
  return {x, y, w, h};
}

describe('playedHeroModel', () => {
  describe('planHeroPath', () => {
    it('the arc starts at the source centre and ends at the target centre', () => {
      const source = rect(800, 300, 200, 288);
      const target = rect(300, 700, 140, 200);
      const plan = planHeroPath({source, target, ...VIEW});
      expect(heroPoint(plan, 0)).to.deep.eq(heroCenter(source));
      expect(heroPoint(plan, 1)).to.deep.eq(heroCenter(target));
    });

    it('the apex rises ABOVE both endpoints (a spatial arc, not a slide)', () => {
      const source = rect(900, 400, 200, 288);
      const target = rect(300, 720, 140, 200);
      const plan = planHeroPath({source, target, ...VIEW});
      const apex = heroPoint(plan, 0.5);
      expect(apex.y).to.be.lessThan(Math.min(heroCenter(source).y, heroCenter(target).y));
    });

    it('the apex respects the safe top band (never clips the HUD)', () => {
      const source = rect(900, 120, 200, 288);
      const target = rect(300, 200, 140, 200);
      const plan = planHeroPath({source, target, ...VIEW, safeTop: 90});
      const apex = heroPoint(plan, 0.5);
      // safeTop + 55% of the taller card's height is the clamp floor.
      expect(apex.y).to.be.at.least(90 + 288 * 0.55 - 1e-6);
    });

    it('targetScale is the real box ratio; apex stays a restrained boost', () => {
      const source = rect(800, 300, 200, 288);
      const target = rect(300, 700, 140, 200);
      const plan = planHeroPath({source, target, ...VIEW});
      expect(plan.targetScale).to.be.closeTo(140 / 200, 1e-9);
      expect(plan.apexScale).to.be.greaterThan(HERO_LIFT_SCALE);
      expect(plan.apexScale).to.be.lessThan(1.2);
    });

    it('targetScale is measured against the box AT REST, never the lifted proxy', () => {
      // The arc starts from the LIFTED proxy (×1.05 — the director's live rect)
      // while the director's base scale describes the rest box: a ratio taken
      // against the lifted rect landed every card 4.8 % short of its slot.
      const rest = rect(800, 300, 200, 288);
      const lifted = rect(795, 282, 210, 302.4);
      const target = rect(300, 700, 140, 200);
      const plan = planHeroPath({source: lifted, sourceRest: rest, target, ...VIEW});
      expect(plan.targetScale).to.be.closeTo(140 / 200, 1e-9);
      // …and the path itself still starts where the card IS (the lifted centre).
      expect(heroPoint(plan, 0)).to.deep.eq(heroCenter(lifted));
      expect(heroPoint(plan, 1)).to.deep.eq(heroCenter(target));
      // The landed scale × the natural width reproduces the target width.
      const baseScale = rest.w / 320;
      expect(baseScale * heroScaleAt(1, plan) * 320).to.be.closeTo(target.w, 1e-6);
    });

    it('identical input → identical plan (deterministic)', () => {
      const source = rect(812, 305, 197, 285);
      const target = rect(311, 707, 143, 205);
      expect(planHeroPath({source, target, ...VIEW})).to.deep.eq(planHeroPath({source, target, ...VIEW}));
    });
  });

  describe('tilt profile', () => {
    it('roll direction follows the horizontal travel and is capped at 7°', () => {
      expect(peakTiltFor(900)).to.be.greaterThan(0);
      expect(peakTiltFor(-900)).to.be.lessThan(0);
      expect(peakTiltFor(5000)).to.eq(7);
      expect(peakTiltFor(-5000)).to.eq(-7);
    });

    it('ramps in, peaks mid-arc, and is fully level before landing', () => {
      const peak = 6;
      expect(heroTiltAt(0, peak)).to.eq(0);
      expect(Math.abs(heroTiltAt(0.35, peak))).to.be.closeTo(6, 1e-9);
      expect(heroTiltAt(0.9, peak)).to.eq(0);
      expect(heroTiltAt(1, peak)).to.eq(0);
    });
  });

  describe('scale profile', () => {
    const plan = planHeroPath({source: rect(800, 300, 200, 288), target: rect(300, 700, 140, 200), ...VIEW});

    it('starts at the lift scale, peaks at the apex, lands exactly on target', () => {
      expect(heroScaleAt(0, plan)).to.be.closeTo(HERO_LIFT_SCALE, 1e-9);
      expect(heroScaleAt(0.5, plan)).to.be.closeTo(plan.apexScale, 1e-9);
      expect(heroScaleAt(1, plan)).to.be.closeTo(plan.targetScale, 1e-9);
    });
  });

  describe('flight progress profile (the apex-glide speed curve)', () => {
    it('spans [0,1] and is strictly monotone — the card never backs up', () => {
      expect(heroProgressAt(0)).to.eq(0);
      expect(heroProgressAt(1)).to.be.closeTo(1, 1e-9);
      let prev = 0;
      for (let q = 0.01; q <= 1.0001; q += 0.01) {
        const p = heroProgressAt(Math.min(1, q));
        expect(p).to.be.greaterThan(prev);
        prev = p;
      }
    });

    it('reaches the apex (p=0.5) at ~42% of the time — a brisk approach', () => {
      expect(heroProgressAt(0.42)).to.be.closeTo(0.5, 1e-9);
    });

    it('SLOWS at the apex and lands calm: apex + landing velocity are the two minima', () => {
      const v = (q: number) => (heroProgressAt(q + 0.01) - heroProgressAt(q - 0.01)) / 0.02;
      const cruiseIn = v(0.2);
      const apex = v(0.42);
      const cruiseOut = v(0.7);
      const landing = v(0.97);
      expect(apex).to.be.lessThan(cruiseIn); // cinematic apex glide…
      expect(apex).to.be.lessThan(cruiseOut); // …between two faster legs
      expect(apex).to.be.greaterThan(0.2); // but NEVER a stop
      expect(landing).to.be.lessThan(apex); // the final 20% is the calmest
    });

    /*
     * THE LAUNCH IS FROM REST — a flight leaves as it lands. The profile began at 0.55 of its mean speed: the card
     * rose in its lift, came to a near stop (0.3–1.5 px a frame at 4K) and was at flight speed ONE frame later — 19 to
     * 47 px a frame, a median of 0.63 of its own cruise (thirty launches on the Steam Machine, 2026-12-03 / 05). Not a
     * hop (the next step is larger still): a flight born at speed.
     */
    it('THE LAUNCH IS FROM REST: the first frames of the flight cover almost nothing, and the speed only rises to the first leg\'s peak', () => {
      // The arc lasts 770 ms. As the profile stood, its first 16.7 ms covered 1.4 % of the path (27 px at 4K) and its
      // first 33.3 ms 3.2 %.
      const covered = (ms: number) => heroProgressAt(ms / 770);
      expect(covered(16.7), 'the first 60 Hz frame').to.be.lessThan(0.005);
      expect(covered(33.3), 'the first 30 Hz frame').to.be.lessThan(0.015);
      // The speed rises from the first frame to the first leg's peak — no step down on the way up…
      const v = (q: number) => (heroProgressAt(q + 0.002) - heroProgressAt(Math.max(0, q - 0.002))) / (q < 0.002 ? q + 0.002 : 0.004);
      expect(v(0), 'at rest at the very start').to.be.lessThan(0.05);
      let prev = -Infinity;
      let peak = 0;
      for (let q = 0; q <= 0.2 + 1e-9; q += 0.01) {
        expect(v(q), `the speed at ${q.toFixed(2)}`).to.be.greaterThan(prev);
        prev = v(q);
      }
      for (let q = 0; q <= 0.42; q += 0.005) {
        peak = Math.max(peak, v(q));
      }
      // …and what starting from rest costs is said: the first leg's peak is a tenth higher than it was (1.52).
      expect(peak, 'the first leg\'s peak velocity').to.be.lessThan(1.75);
      expect(peak).to.be.greaterThan(1.5);
    });

    it('THE LANDING IS A REST: the last frames of the flight move almost nothing — a long touchdown frame has no hop left to show', () => {
      // The arc lasts 770 ms; a 4K flight's path is about 2000 px. Before: the last 33 ms covered 0.8 % of the path
      // (16 px) and the last 80 ms 3 % — a card that stalled on a heavy touchdown frame took all of that in one step.
      const left = (msBeforeEnd: number) => 1 - heroProgressAt(1 - msBeforeEnd / 770);
      expect(left(17), 'one 60 Hz frame before the end').to.be.lessThan(0.0003);
      expect(left(33), 'one 30 Hz frame before the end').to.be.lessThan(0.001);
      expect(left(80), 'a long touchdown frame before the end').to.be.lessThan(0.007);
      // …and the speed falls all the way from the settle's start to the touchdown (no second wind).
      let prev = Infinity;
      for (let q = 0.86; q <= 0.999; q += 0.01) {
        const v = (heroProgressAt(q + 0.002) - heroProgressAt(q - 0.002)) / 0.004;
        expect(v, `the speed at ${q.toFixed(2)}`).to.be.lessThan(prev);
        prev = v;
      }
      expect(prev, 'almost at rest a hundredth before the end').to.be.lessThan(0.02);
    });

    it('CONTROL: a place that moved late is FOLLOWED ON THE CLOCK — over the path left, the rest profile packs the whole bend into three frames', () => {
      // The follower decays what is left to cover from the first look (`HERO_RETARGET_AT` of the TIME) to the
      // touchdown. The arc comes to rest long before its place, so «the path left» is nearly gone by 85 % of the
      // time: measured over the PATH, a 30 Hz frame took two thirds of the correction at once. Over the TIME left
      // the largest share one frame takes is a seventh at 60 Hz and under a third at 30 Hz.
      const largestShare = (frameMs: number, clock: (q: number) => number): number => {
        let worst = 0;
        let prev = 0;
        for (let q = HERO_RETARGET_AT; q < 1 + 1e-9; q += frameMs / 770) {
          const w = approachWeight(clock(HERO_RETARGET_AT), clock(Math.min(1, q)));
          worst = Math.max(worst, w - prev);
          prev = w;
        }
        return Math.max(worst, 1 - prev);
      };
      const onTheClock = (q: number) => q;
      expect(largestShare(16.7, onTheClock), 'the clock, 60 Hz').to.be.lessThan(0.16);
      expect(largestShare(33.3, onTheClock), 'the clock, 30 Hz').to.be.lessThan(0.32);
      // THE CONTROL — what the path would have done under this very profile:
      expect(largestShare(16.7, heroProgressAt), 'the path, 60 Hz: more than a third in one frame').to.be.greaterThan(0.33);
      expect(largestShare(33.3, heroProgressAt), 'the path, 30 Hz: about two thirds in one frame').to.be.greaterThan(0.6);
    });
  });

  describe('event flip profile', () => {
    it('face-up before the flip window, back-up after, 90° inside it', () => {
      expect(heroFlipAt(0)).to.eq(0);
      expect(heroFlipAt(HERO_FLIP_START_T)).to.eq(0);
      expect(heroFlipAt(HERO_FLIP_END_T)).to.eq(180);
      expect(heroFlipAt(1)).to.eq(180);
      const mid = heroFlipAt((HERO_FLIP_START_T + HERO_FLIP_END_T) / 2);
      expect(mid).to.be.closeTo(90, 1e-9);
    });

    it('is monotonic — the card never wobbles back', () => {
      let prev = -1;
      for (let t = 0; t <= 1.0001; t += 0.02) {
        const v = heroFlipAt(Math.min(1, t));
        expect(v).to.be.at.least(prev - 1e-9);
        prev = v;
      }
    });
  });
});
