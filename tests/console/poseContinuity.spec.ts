import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {approachWeight, tiltLeft} from '@/client/console/cardFlight/finalApproach';
import {heroFlipAt, heroPoint, heroProgressAt, heroScaleAt, heroTiltAt, planHeroPath} from '@/client/console/played/playedHeroModel';
import {nomadDstShadowAt, nomadScaleAt, nomadSrcShadowAt, nomadTiltAt} from '@/client/console/nomads/nomadMoveModel';
import {tierDescentScaleAt, tileScaleAt, tileShadowAt, tileTiltAt} from '@/client/console/tilePlacement/tilePlacementModel';
import {transferChipScaleAt} from '@/client/console/resourceTransfer/resourceTransferModel';
import {hazardFxAt} from '@/client/components/feedback/hazardCleanupModel';

/*
 * A POSE IS A CONTINUOUS FUNCTION OF ITS PROGRESS — the property under every flight (`.claude/rules/animations.md`,
 * law 12: «a piecewise formula of a pose is continuous at its switch or it is a hop»).
 *
 * A flight's pose — where the object is, how large, how tilted, how lit — is computed per frame from ONE progress. A
 * formula written in pieces (`p < 0.85 ? … : 0`) is right inside each piece and can still JUMP at the switch: the card
 * that snapped square a step before its landing held 23 % of its tilt there (2026-12-03). No frame rate hides a jump of
 * the function itself — and no e2e probe is needed to find one: the function is pure, so it is walked.
 *
 * Every pure pose function of the console is walked on a fine grid here; the largest step it takes between two
 * neighbours is a share of its whole span. A smooth curve takes a few HUNDREDTHS of a per cent of its span in one step
 * of 1 / 20000; a jump takes a visible share at any resolution. The bar is 0.5 % — two hundred times a smooth step.
 */

const STEPS = 20_000;
const BAR = 0.005;

type Walk = {worst: number, at: number, span: number};

function flatten(value: unknown, prefix = ''): Record<string, number> {
  if (typeof value === 'number') {
    return {[prefix === '' ? 'value' : prefix]: value};
  }
  const out: Record<string, number> = {};
  if (value !== null && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      Object.assign(out, flatten(inner, prefix === '' ? key : `${prefix}.${key}`));
    }
  }
  return out;
}

/** Walk `f` over [0, 1]: per component, the largest step between two neighbours and where it is. */
function walk(f: (p: number) => unknown): Record<string, Walk> {
  const out: Record<string, Walk & {min: number, max: number}> = {};
  let before = flatten(f(0));
  for (const [key, v] of Object.entries(before)) {
    out[key] = {worst: 0, at: 0, span: 0, min: v, max: v};
  }
  for (let i = 1; i <= STEPS; i++) {
    const p = i / STEPS;
    const now = flatten(f(p));
    for (const [key, v] of Object.entries(now)) {
      const row = (out[key] ??= {worst: 0, at: 0, span: 0, min: v, max: v});
      const step = Math.abs(v - (before[key] ?? v));
      if (step > row.worst) {
        row.worst = step;
        row.at = p;
      }
      row.min = Math.min(row.min, v);
      row.max = Math.max(row.max, v);
    }
    before = now;
  }
  for (const row of Object.values(out)) {
    row.span = row.max - row.min;
  }
  return out;
}

/** The components of `f` that take more than the bar of their span in one step — `name.component at p (share)`. */
function jumps(name: string, f: (p: number) => unknown): Array<string> {
  return Object.entries(walk(f))
    .filter(([, w]) => w.span > 0 && w.worst / w.span > BAR)
    .map(([key, w]) => `${name}.${key} takes ${(100 * w.worst / w.span).toFixed(1)} % of its span in one step at p = ${w.at.toFixed(4)}`);
}

const HERO_PLAN = planHeroPath({
  source: {x: 1700, y: 500, w: 520, h: 750}, sourceRest: {x: 1700, y: 520, w: 500, h: 720}, target: {x: 840, y: 1470, w: 265, h: 380},
  viewportW: 3840, viewportH: 2160, safeTop: 120,
});

/** THE TABLE — every pure pose function of the console's motion, by its module. A new one takes a row. */
const POSES: ReadonlyArray<[string, (p: number) => unknown]> = [
  ['finalApproach.tiltLeft', (p) => tiltLeft(p)],
  ['finalApproach.approachWeight(from 0.8)', (p) => approachWeight(0.8, p)],
  ['playedHeroModel.heroProgressAt', (p) => heroProgressAt(p)],
  ['playedHeroModel.heroScaleAt', (p) => heroScaleAt(p, HERO_PLAN)],
  ['playedHeroModel.heroTiltAt', (p) => heroTiltAt(p, HERO_PLAN.peakTilt)],
  ['playedHeroModel.heroFlipAt', (p) => heroFlipAt(p)],
  ['playedHeroModel.heroPoint', (p) => heroPoint(HERO_PLAN, p)],
  ['nomadMoveModel.nomadScaleAt', (p) => nomadScaleAt(p)],
  ['nomadMoveModel.nomadTiltAt', (p) => nomadTiltAt(p, 1)],
  ['nomadMoveModel.nomadDstShadowAt', (p) => nomadDstShadowAt(p)],
  ['nomadMoveModel.nomadSrcShadowAt', (p) => nomadSrcShadowAt(p)],
  ['tilePlacementModel.tileScaleAt', (p) => tileScaleAt(p)],
  ['tilePlacementModel.tileTiltAt', (p) => tileTiltAt(p)],
  ['tilePlacementModel.tileShadowAt', (p) => tileShadowAt(p)],
  ['tilePlacementModel.tierDescentScaleAt', (p) => tierDescentScaleAt(p)],
  ['resourceTransferModel.transferChipScaleAt', (p) => transferChipScaleAt(p)],
  ['hazardCleanupModel.hazardFxAt', (p) => hazardFxAt(p)],
];

describe('a pose is a continuous function of its progress', () => {
  describe('the walk SEES a jump (negative controls — a guard that finds nothing proves nothing)', () => {
    it('CONTROL: the tilt that was cut at its switch — a quarter of it dropped in one step', () => {
      const cut = (p: number) => (p < 0.85 ? Math.cos(p * Math.PI * 0.5) : 0);
      const found = jumps('cutTilt', cut);
      expect(found).to.have.length(1);
      expect(found[0]).to.contain('23.').and.to.contain('p = 0.85');
    });

    it('CONTROL: a ramp that starts above zero, a component of an object that steps', () => {
      expect(jumps('lateRamp', (p) => (p < 0.92 ? 0 : (p - 0.8) / 0.2))).to.have.length(1);
      expect(jumps('shadow', (p) => ({scale: 1 + p, alpha: p < 0.5 ? 0 : 0.6}))).to.deep.equal(['shadow.alpha takes 100.0 % of its span in one step at p = 0.5000']);
    });

    it('a smooth curve — eased, piecewise and joined right — is silent', () => {
      const easeInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
      expect(jumps('easeInOut', easeInOut)).to.deep.equal([]);
      expect(jumps('joined', (p) => (p < 0.3 ? easeInOut(p / 0.3) : 1 - easeInOut(Math.min(1, (p - 0.3) / 0.48))))).to.deep.equal([]);
    });
  });

  it('no pose function of the console jumps', () => {
    const found = POSES.flatMap(([name, f]) => jumps(name, f));
    expect(found, 'a pose that jumps is a hop on every machine:' + found.map((j) => String.fromCharCode(10) + '  ' + j).join('')).to.deep.equal([]);
  });

  it('the table names every exported pose-of-progress function of the motion models (a new one takes a row)', () => {
    const root = path.resolve(__dirname, '..', '..', 'src', 'client');
    const MODELS = [
      'console/cardFlight/finalApproach.ts', 'console/played/playedHeroModel.ts', 'console/nomads/nomadMoveModel.ts',
      'console/tilePlacement/tilePlacementModel.ts', 'console/resourceTransfer/resourceTransferModel.ts', 'components/feedback/hazardCleanupModel.ts',
    ];
    /** A function of the progress that returns a pose is `<name>At(t | p | q | progress …)` — or a row of this list by name. */
    const ALSO = new Set(['tiltLeft', 'approachWeight', 'heroPoint']);
    /** `…At` functions of these models that are NOT a pose of a progress, each with its reason. */
    const NOT_A_POSE: Readonly<Record<string, string>> = {
      touchdownTickAt: 'a clock — when the next tick may fall, never a pose',
      moveShadowAt: 'a shadow by HEIGHT (px), walked by its own spec — not a progress in [0, 1]',
      phaseAt: 'a PHASE name — a discrete state by definition',
    };
    const missing: Array<string> = [];
    for (const rel of MODELS) {
      const source = fs.readFileSync(path.join(root, rel), 'utf8');
      const module = path.basename(rel, '.ts');
      for (const m of source.matchAll(/^export function (\w+)\(/gm)) {
        const name = m[1];
        const isPose = (/At$/.test(name) || ALSO.has(name)) && NOT_A_POSE[name] === undefined;
        if (isPose && !POSES.some(([row]) => row.startsWith(`${module}.${name}`))) {
          missing.push(`${module}.${name}`);
        }
      }
    }
    expect(missing, 'walk it: add a row to POSES (or name it in NOT_A_POSE with the reason)').to.deep.equal([]);
  });
});
