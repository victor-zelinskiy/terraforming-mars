import {expect} from 'chai';
import * as fs from 'fs';
import {
  baselineOf, countMotionFamily, declaredProperties, FROZEN_DESKTOP_SHEETS, MOTION_FAMILY_BASELINE, MOTION_FAMILY_KEYS, MotionFamilyBaseline, MotionFamilyKey, scanMotionFamily, scanStyles,
  splitLayers, STYLES_DIR,
} from './motionFamilyScan';

/*
 * ONE FAMILY OF MOTION — the static guard (CLAUDE.md invariant 6 «One motion system»; the scan: `motionFamilyScan.ts`).
 *
 * A product reads as ONE object when everything in it moves by the same few curves on the same clock. The census of
 * 2026-12-03 found the opposite under the tokens the console already has: the keyword `ease` — the browser's default,
 * a curve nobody chose — written about seven hundred times, some forty `cubic-bezier(…)` tuned in place, and durations
 * the motion scale does not reach (the player's speed setting and the e2e's `?motion=` pass them by).
 *
 * THE RATCHET. Every stylesheet's count of motion OUTSIDE the family is DEBT, frozen per file in
 * `motionFamilyBaseline.json`: growth fails (name the curve — `@con-ease-standard` for a state that changes in place,
 * `-enter` for what arrives, `-exit` for what leaves, `-settle` for an arrival that lands; put the duration on the
 * scale — `calc(<base>ms * var(--motion-scale, 1))`), and a fall fails until it is locked in (regenerate the baseline
 * in the same diff — an improvement cannot erode). A NEW stylesheet starts at zero.
 *
 * THE DESKTOP-ONLY SHEETS ARE FROZEN (`FROZEN_DESKTOP_SHEETS`): the ratchet holds them too, but their debt leaves with
 * their code — the baseline's `live` is the number the waves bring to zero, `frozen` names the sheets left alone.
 */

const HOW: Record<MotionFamilyKey, string> = {
  offFamilyEase: 'name the curve: @con-ease-standard (a state changing in place) · -enter (what arrives) · -exit (what leaves) · -settle (an arrival that lands) · linear (a progress, a pure crossfade)',
  implicitEase: 'a layer with a duration and no timing function moves by the browser\'s default `ease` — name the curve',
  rawDuration: 'put the duration on the motion scale: calc(<base>ms * var(--motion-scale, 1))',
};

describe('one family of motion — the stylesheets move by named curves on the one clock', () => {
  describe('the scan SEES each class (negative controls — a guard that finds nothing proves nothing)', () => {
    const keys = (css: string) => scanMotionFamily(css).map((h) => h.key);

    it('a keyword curve and a curve tuned in place are off the family; a token, linear and steps are in it', () => {
      expect(keys('.a { transition: opacity calc(160ms * var(--motion-scale, 1)) ease; }')).to.deep.equal(['offFamilyEase']);
      expect(keys('.a { transition: transform calc(160ms * var(--motion-scale, 1)) ease-out; }')).to.deep.equal(['offFamilyEase']);
      expect(keys('.a { animation: rise calc(300ms * var(--motion-scale, 1)) cubic-bezier(.2, .8, .2, 1) both; }')).to.deep.equal(['offFamilyEase']);
      expect(keys('.a { transition-timing-function: ease-in-out; }')).to.deep.equal(['offFamilyEase']);
      expect(keys('.a { transition: opacity calc(160ms * var(--motion-scale, 1)) @con-ease-standard; }')).to.deep.equal([]);
      expect(keys('.a { transition: opacity var(--con-cursor-ms) var(--con-cursor-ease); }')).to.deep.equal([]);
      expect(keys('.a { transition: opacity calc(160ms * var(--motion-scale, 1)) linear; }')).to.deep.equal([]);
      expect(keys('.a { animation: frames calc(900ms * var(--motion-scale, 1)) steps(6) infinite; }')).to.deep.equal([]);
    });

    it('every layer of a list is read on its own', () => {
      expect(keys('.a { transition: opacity calc(160ms * var(--motion-scale, 1)) ease, transform calc(160ms * var(--motion-scale, 1)) @con-ease-enter; }'))
        .to.deep.equal(['offFamilyEase']);
      expect(splitLayers('opacity 1s cubic-bezier(.2, .8, .2, 1), transform 2s ease')).to.have.length(2);
    });

    it('a duration the motion scale does not reach is raw; a scaled one, zero and the 1 ms «at once» are not', () => {
      expect(keys('.a { transition: opacity 180ms @con-ease-standard; }')).to.deep.equal(['rawDuration']);
      expect(keys('.a { transition: opacity .2s @con-ease-standard; }')).to.deep.equal(['rawDuration']);
      expect(keys('.a { transition-duration: 240ms; }')).to.deep.equal(['rawDuration']);
      expect(keys('.a { transition: opacity calc(180ms * var(--motion-scale, 1)) @con-ease-standard; }')).to.deep.equal([]);
      expect(keys('.a { transition: opacity 0s linear, visibility 0s linear calc(160ms * var(--motion-scale, 1)); }')).to.deep.equal([]);
      expect(keys('.a { transition: opacity 1ms linear; }')).to.deep.equal([]);
    });

    it('a layer that runs and names no curve moves by the browser\'s default', () => {
      expect(keys('.a { transition: opacity calc(160ms * var(--motion-scale, 1)); }')).to.deep.equal(['implicitEase']);
      expect(keys('.a { transition: opacity 160ms; }')).to.have.members(['rawDuration', 'implicitEase']);
      expect(keys('.a { transition: opacity @fade-ms; }')).to.deep.equal([]);
    });

    it('a token with a fallback is the token — the fallback is never what the product moves by', () => {
      expect(keys('.a { transition: opacity var(--con-cursor-ring-ms, var(--con-cursor-ms, 140ms)) var(--con-cursor-ease, ease); }')).to.deep.equal([]);
      expect(keys('.a { transition: opacity var(--x, 140ms) ease; }')).to.deep.equal(['offFamilyEase']);
    });

    it('a fallback is the token only under a property the product DECLARES — under any other name it is the value', () => {
      const declared = new Set(['--con-cursor-ease', '--motion-scale']);
      const seen = (css: string) => scanMotionFamily(css, declared).map((h) => h.key);
      expect(seen('.a { transition: opacity calc(160ms * var(--motion-scale, 1)) var(--con-cursor-ease, ease); }')).to.deep.equal([]);
      expect(seen('.a { transition: opacity var(--nobody-declares-me, 180ms) var(--nor-me, ease-out); }')).to.deep.equal(['offFamilyEase', 'rawDuration']);
    });

    it('the declared properties are read from the sheets AND from the code (anti-vacuous)', () => {
      const declared = declaredProperties();
      expect(declared.has('--motion-scale'), 'set from the code').to.equal(true);
      expect(declared.has('--con-cursor-ease'), 'declared in a sheet').to.equal(true);
      expect(declared.has('--nobody-declares-me')).to.equal(false);
      expect(declared.size).to.be.greaterThan(100);
    });

    it('a comment about a curve is not a curve; `none` moves nothing', () => {
      expect(keys('/* transition: opacity 200ms ease */ .a { color: red; }')).to.deep.equal([]);
      expect(keys('.a { transition: none; animation: none; }')).to.deep.equal([]);
      expect(countMotionFamily('.a { transition: opacity 200ms ease; } // transition: opacity 200ms ease-out;')).to.deep.equal({offFamilyEase: 1, rawDuration: 1});
    });
  });

  describe('THE RATCHET — the debt may only fall', () => {
    const baseline = JSON.parse(fs.readFileSync(MOTION_FAMILY_BASELINE, 'utf8')) as MotionFamilyBaseline;
    const scan = scanStyles();

    it('no stylesheet grows past its frozen count, and a new one starts at zero', () => {
      const grown: Array<string> = [];
      for (const [name, counts] of scan) {
        for (const key of MOTION_FAMILY_KEYS) {
          const now = counts[key] ?? 0;
          const was = baseline.files[name]?.[key] ?? 0;
          if (now > was) {
            grown.push(`${name} — ${key}: ${was} → ${now}   (${HOW[key]})`);
          }
        }
      }
      expect(grown, 'the ratchet only turns one way:' + grown.map((g) => String.fromCharCode(10) + '  ' + g).join('')).to.deep.equal([]);
    });

    it('every fall is locked in (regenerate the baseline in the same diff: tsx tests/console/motionFamilyScan.ts --write)', () => {
      const fallen: Array<string> = [];
      for (const [name, was] of Object.entries(baseline.files)) {
        for (const key of MOTION_FAMILY_KEYS) {
          const now = scan.get(name)?.[key] ?? 0;
          if (now < (was[key] ?? 0)) {
            fallen.push(`${name} — ${key}: ${was[key]} → ${now}`);
          }
        }
      }
      expect(fallen, 'lock the improvement in:' + fallen.map((g) => String.fromCharCode(10) + '  ' + g).join('')).to.deep.equal([]);
    });

    it('the totals are the sum of the files, the live number leaves the frozen sheets out (a baseline edited by hand says so)', () => {
      const summed = baselineOf(new Map(Object.entries(baseline.files)));
      expect(baseline.totals).to.deep.equal(summed.totals);
      expect(baseline.live).to.deep.equal(summed.live);
      expect(baseline.frozen).to.deep.equal(summed.frozen);
    });

    it('a frozen sheet is a sheet that still exists (a row with no subject is gone)', () => {
      const here = new Set(fs.readdirSync(STYLES_DIR));
      expect(baseline.frozen.filter((name) => !here.has(name)), 'regenerate the baseline').to.deep.equal([]);
      expect(baseline.frozen.every((name) => FROZEN_DESKTOP_SHEETS.has(name))).to.equal(true);
    });
  });
});
