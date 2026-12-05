import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {heroProgressAt} from '@/client/console/played/playedHeroModel';

/*
 * THE LAUNCH IS FROM REST — what the change of one constant moves, and what it does not (`playedHeroModel` — the
 * flight's progress profile, `V_START` 0.55 → 0; `.claude/rules/animations.md` law 22).
 *
 * The played card rose in its lift, came to a near stop (0.3–1.5 px a frame at 4K) and was at flight speed ONE frame
 * later — a median of 0.63 of its own cruise over thirty launches on the Steam Machine (2026-12-03 / 05). The profile
 * starts at zero velocity now. This spec pins the three things a reader of that change asks:
 *   ① the CONTROL — the same rows on the constant as it stood are red;
 *   ② WHO READS WHAT — every pose channel of the flight reads the PATH (so the whole pose leaves from rest together),
 *      the place follower and the touchdown read the CLOCK (untouched), and the thresholds on the path keep their time;
 *   ③ reduced motion keeps its own road: the hop reads no profile at all.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const director = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'played', 'playedHeroDirector.ts'), 'utf8');
const model = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'played', 'playedHeroModel.ts'), 'utf8');

/** The arc's whole time, ms (HERO_FLIGHT_MS + HERO_LAND_MS) — the rows speak in frames of it. */
const ARC_MS = 770;
/** The profile's FIRST LEG with a given start velocity — the model's own Hermite (0 → 0.5 over 42 % of the time, the
 *  apex velocity 0.5), written out so that the constant as it stood can be laid beside the one that stands. */
function firstLeg(vStart: number): (q: number) => number {
  const hermite = (p0: number, p1: number, m0: number, m1: number, t: number): number => {
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * m1;
  };
  return (q) => hermite(0, 0.5, vStart * 0.42, 0.5 * 0.42, q / 0.42);
}
/** The time (ms) at which a monotone profile reaches a share of the path — in its first leg. */
function reaches(profile: (q: number) => number, share: number): number {
  let [lo, hi] = [0, 0.42];
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (profile(mid) < share) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return lo * ARC_MS;
}

describe('the played hero\'s launch is from rest', () => {
  describe('① the control — the constant as it stood, by the same rows', () => {
    const stood = firstLeg(0.55);
    const stands = firstLeg(0);

    it('the written-out first leg IS the model\'s (or this spec compares nothing)', () => {
      for (let q = 0; q <= 0.42; q += 0.02) {
        expect(stands(q), `at ${q.toFixed(2)}`).to.be.closeTo(heroProgressAt(q), 1e-12);
      }
      expect(model, 'the model\'s own constant').to.match(/const V_START = 0;/);
    });

    it('RED on 0.55, green on 0: the first frames\' share of the path', () => {
      const first = (profile: (q: number) => number, ms: number) => profile(ms / ARC_MS);
      // The rows of `playedHeroModel.spec.ts` — under 0.5 % in the first 60 Hz frame, under 1.5 % in the first 30 Hz one.
      expect(first(stood, 16.7), 'as it stood: 1.4 % in one 60 Hz frame').to.be.greaterThan(0.005);
      expect(first(stood, 33.3), 'as it stood: 3.2 % in one 30 Hz frame').to.be.greaterThan(0.015);
      expect(first(stands, 16.7)).to.be.lessThan(0.005);
      expect(first(stands, 33.3)).to.be.lessThan(0.015);
    });
  });

  describe('② who reads the path, who reads the clock', () => {
    const update = director.slice(director.indexOf('const p = heroProgressAt(prog.q);'), director.indexOf('return tl;', director.indexOf('const p = heroProgressAt(prog.q);')));

    it('the scan reads the flight\'s per-frame update', () => {
      expect(update.length, 'the body of the flight\'s onUpdate').to.be.greaterThan(800);
    });

    it('every POSE channel reads the path — place, scale, tilt, the event\'s flip, the shade: they leave from rest together', () => {
      expect(update).to.contain('heroPoint(plan, p)');
      expect(update).to.contain('heroScaleAt(p, plan)');
      expect(update).to.contain('heroTiltAt(p, plan.peakTilt)');
      expect(update).to.contain('heroFlipAt(p)');
      expect(update).to.match(/const airborne = Math\.sin\(Math\.PI \* Math\.min\(1, Math\.max\(0, p\)\)\)/);
      // …and the two thresholds on the path: the face swap at the apex, the one light sweep just before it.
      expect(update).to.match(/!apexFired && p >= 0\.5/);
      expect(update).to.match(/!sweepFired && p >= 0\.44/);
    });

    it('the place follower and the touchdown read the CLOCK — the launch moves neither', () => {
      expect(update).to.contain('followPlace(corr, prog.q,');
      expect(update).to.match(/prog\.q >= HERO_RETARGET_AT/);
      expect(update).to.match(/const laid = prog\.q >= 1/);
    });

    it('the thresholds on the path keep their time: the apex to the frame, the sweep within 5 ms; the path is never more than 3.5 % behind', () => {
      const [stood, stands] = [firstLeg(0.55), firstLeg(0)];
      // The apex (the face swap) is the leg's end in both: p = 0.5 at 42 % of the time.
      expect(heroProgressAt(0.42)).to.be.closeTo(0.5, 1e-9);
      // The sweep's trigger (p ≥ 0.44): 266.6 ms as it stood, 270.4 ms now.
      expect(reaches(stands, 0.44) - reaches(stood, 0.44)).to.be.within(0, 5);
      // What a reader of a pose at a fixed TIME sees: the card a little behind where it was — at most 3.5 % of the path
      // (about 108 ms in), and exactly where it was from the apex on.
      let behind = 0;
      for (let q = 0; q <= 0.42; q += 0.002) {
        expect(stands(q), `never ahead at ${q.toFixed(3)}`).to.be.at.most(stood(q) + 1e-12);
        behind = Math.max(behind, stood(q) - stands(q));
      }
      expect(behind).to.be.within(0.03, 0.035);
    });
  });

  describe('③ reduced motion keeps its own road', () => {
    it('the reduced hop reads no profile — one short transition on its own curve', () => {
      const at = director.indexOf('export function playHeroReducedHop');
      expect(at).to.be.greaterThan(-1);
      const hop = director.slice(at, director.indexOf('\n}\n', at));
      expect(hop.length).to.be.greaterThan(300);
      expect(hop, 'no path profile in the reduced hop').to.not.contain('heroProgressAt');
      expect(hop).to.match(/ease: 'power2\.inOut'/);
    });

    it('the profile has ONE reader in the product — the flight\'s update', () => {
      const played = path.join(ROOT, 'src', 'client');
      const readers: Array<string> = [];
      const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (/\.(ts|vue)$/.test(entry.name) && fs.readFileSync(full, 'utf8').includes('heroProgressAt(')) {
            readers.push(path.relative(ROOT, full).replace(/\\/g, '/'));
          }
        }
      };
      walk(played);
      expect(readers.sort()).to.deep.eq([
        'src/client/console/played/playedHeroDirector.ts',
        'src/client/console/played/playedHeroModel.ts',
      ]);
    });
  });
});
