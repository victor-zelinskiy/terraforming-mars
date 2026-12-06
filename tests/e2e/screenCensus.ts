import type {Page} from '@playwright/test';
import {armWitness} from './witness';
import {LAYOUT_UNITS, LAYOUT_UNITS_NOT_ASKED, layoutRead} from './layoutAudit';
import {judgeLayout, LayoutFinding} from './layoutAuditJudge';
import {screenReader, ScreenCensusConfig, ScreenSeen} from './screenReader';

/**
 * ⭐ THE SCREEN CENSUS — the layout audit taken on EVERY SCREEN A PASS STANDS ON, not on the one it ends on.
 *
 * The audit was asked once per test, of «the screen the test ended on»: a reward card cut by its stage, two stacks cut
 * by their band, a scale cut by a scene — all of it stood in the field for weeks on screens every pass walked THROUGH
 * (the owner's screenshots, 2026-12-06). A defect the audit has a class for is still not found on a screen it never
 * reads.
 *
 * So the read rides the pass. A witness of its own (the same recorder as the motion witness's) looks at the page once
 * a frame and keeps a KEY of what stands on it — the viewport, the motion surfaces that are up, the scene the root
 * wears, the workspace's crumb. On a key it has not read yet it takes the layout read (the audit's own, planted in the
 * page) as soon as the page is AT REST — no mover of the motion witness live for `restFrames` frames — or, for a scene
 * that never rests (an ambient loop, a held cinematic), once the key has STOOD `standMs`: read while moving, and said
 * so (`moving` — a cut by the viewport or by a scene's frame holds through a motion; a run in flight may not).
 *
 * One read per key, a bounded number of keys per page: the census is a pass's map, never a recording. It presses
 * nothing and writes nothing but the audit's own one-task style (`layoutAudit.ts`).
 *
 * THE PAGE HALF is `screenReader.ts` — a module with nothing of the runner in it, so the client suite plays it on a
 * scripted document (`tests/client/screenCensusReader.spec.ts`). This half arms it and judges what it read.
 */
export type {ScreenCensusConfig, ScreenSeen} from './screenReader';
export const SCREEN_CENSUS_DEFAULTS: ScreenCensusConfig = {restFrames: 12, standMs: 1500, maxScreens: 40, max: 4000, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED};

const KEY = 'screen-census';

export type ScreenCensus = {
  /** The screens read so far. */
  seen(): Promise<Array<ScreenSeen>>,
  /** Stop looking; returns the screens read. */
  stop(): Promise<Array<ScreenSeen>>,
};

/** ARM the census on a page — the audit's read is planted in every document the page will show. */
export async function armScreenCensus(page: Page, config: Partial<ScreenCensusConfig> = {}): Promise<ScreenCensus> {
  const plant = `window.__tmLayoutRead = ${layoutRead.toString()};`;
  await page.addInitScript({content: plant});
  await page.evaluate(plant).catch(() => undefined); // (the document that stands now; a page mid-navigation gets it from the init script)
  // (A whole game stands on hundreds of screens: `TM_E2E_SCREEN_CENSUS_MAX` raises the bound for a pass that plays one.)
  const asked = Number(process.env.TM_E2E_SCREEN_CENSUS_MAX ?? '');
  const maxScreens = Number.isFinite(asked) && asked > 0 ? asked : SCREEN_CENSUS_DEFAULTS.maxScreens;
  const witness = await armWitness<ScreenSeen | null, ScreenCensusConfig>(page, KEY, screenReader, {
    args: {...SCREEN_CENSUS_DEFAULTS, maxScreens, ...config}, settled: true, max: Math.max(400, maxScreens * 2),
  });
  const screens = (samples: ReadonlyArray<{v: ScreenSeen | null}>): Array<ScreenSeen> => samples.map((x) => x.v).filter((v): v is ScreenSeen => v !== null);
  return {
    seen: async () => screens(await witness.samples()),
    stop: async () => screens(await witness.stop()),
  };
}

export type ScreenVerdict = {key: string, moving: boolean, texts: number, units: number, findings: Array<LayoutFinding>};

/** What the audit says of every screen of a census. A screen read WHILE MOVING is asked only what holds through a
 *  motion: what the viewport or a clip takes of a unit, and text beyond the viewport — never a run mid-flight. */
export function judgeScreens(screens: ReadonlyArray<ScreenSeen>): Array<ScreenVerdict> {
  return screens.map((s) => {
    const all = judgeLayout(s.read);
    const findings = s.moving ? all.filter((f) => f.kind === 'unit-cut' || f.kind === 'off-screen' || f.kind === 'cut') : all;
    return {key: s.key, moving: s.moving, texts: s.read.texts.length, units: (s.read.units ?? []).length, findings};
  });
}
