import * as path from 'path';
import type {Page} from '@playwright/test';
import {armWitness} from './witness';
import {LAYOUT_UNITS, LAYOUT_UNITS_NOT_ASKED, layoutRead} from './layoutAudit';
import {censusOwes, screenReader, ScreenCensusConfig, ScreenSeen} from './screenReader';
import {sentByDriver} from './censusHand';
import coverageExemptions from './coverageExemptions.json';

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
 * «WALK IT AGAIN, WITH PICTURES» (`TM_E2E_SCREEN_CENSUS_SHOTS=1`, or a directory): every look is photographed as it is
 * taken, and its verdict names the picture (`shot` — `<directory>/<shot>.jpg`, by default `census/shots/` of the run's
 * output root, beside the census's own files). A class is geometry — «a unit of 170×244 loses 93 % of it to the viewport» — and a
 * picture is what tells a card left behind from a card in its flight home. For a pass that REPEATS a finding (a
 * game by its seed, one spec), never for a whole suite: a picture a look is megabytes a test, and a camera costs the
 * page a frame.
 *
 * THE PAGE HALF is `screenReader.ts` — a module with nothing of the runner in it, so the client suite plays it on a
 * scripted document (`tests/client/screenCensusReader.spec.ts`). This half arms it and judges what it read.
 */
export type {ScreenCensusConfig, ScreenSeen} from './screenReader';
export {judgeScreens} from './screenCensusJudge';
export type {ScreenVerdict} from './screenCensusJudge';
export const SCREEN_CENSUS_DEFAULTS: ScreenCensusConfig = {restFrames: 12, standMs: 1500, sceneStandMs: 400, confirmMs: 250, maxScreens: 60, max: 4000, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED};

const KEY = 'screen-census';
/** The declared MOTION layers (`coverageExemptions.json`) — each frame asks whether one is drawn (`flights`). */
const FLIGHTS: ReadonlyArray<string> = Object.entries(coverageExemptions.blocks as Record<string, {kind: string}>)
  .filter(([, row]) => row.kind === 'motion').map(([block]) => block);

/** The last picture asked of a page — a hand that leaves the screen waits for it (`letTheCensusLook`). */
const pictures = new WeakMap<Page, Promise<void>>();

export type ScreenCensus = {
  /** The screens read so far. */
  seen(): Promise<Array<ScreenSeen>>,
  /** Stop looking; returns the screens read. */
  stop(): Promise<Array<ScreenSeen>>,
};

/** ARM the census on a page — the audit's read is planted in every document the page will show. */
export async function armScreenCensus(page: Page, config: Partial<ScreenCensusConfig> = {}, opts: {shots?: string} = {}): Promise<ScreenCensus> {
  const plant = `window.__tmLayoutRead = ${layoutRead.toString()};`;
  await page.addInitScript({content: plant});
  await page.evaluate(plant).catch(() => undefined); // (the document that stands now; a page mid-navigation gets it from the init script)
  // (A whole game stands on hundreds of screens: `TM_E2E_SCREEN_CENSUS_MAX` raises the bound for a pass that plays one.)
  const asked = Number(process.env.TM_E2E_SCREEN_CENSUS_MAX ?? '');
  const maxScreens = Number.isFinite(asked) && asked > 0 ? asked : SCREEN_CENSUS_DEFAULTS.maxScreens;
  const shots = opts.shots ?? process.env.TM_E2E_SCREEN_CENSUS_SHOTS ?? '';
  if (shots !== '' && shots !== '0') {
    // (Beside the census's own files: the run's output root — the one `playwright.config.ts` gives its projects.)
    const dir = shots === '1' ? path.join(process.env.TM_E2E_OUTPUT_DIR ?? 'test-results', 'census', 'shots') : shots;
    // (A page armed twice keeps its first camera; a page that closes under a picture loses that picture, never the test.)
    await page.exposeBinding('__tmCensusShot', async (_source, name: unknown) => {
      if (typeof name === 'string' && /^[\w-]+$/.test(name)) {
        const picture = page.screenshot({path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 60, animations: 'allow', caret: 'initial'})
          .then(() => undefined, () => undefined);
        pictures.set(page, picture);
        await picture;
      }
    }).catch(() => undefined);
  }
  const witness = await armWitness<ScreenSeen | null, ScreenCensusConfig>(page, KEY, screenReader, {
    args: {...SCREEN_CENSUS_DEFAULTS, maxScreens, flights: FLIGHTS, ...config}, settled: true, max: Math.max(400, maxScreens * 2) + FLIGHTS.length * 4,
  });
  const screens = (samples: ReadonlyArray<{v: ScreenSeen | null}>): Array<ScreenSeen> => samples.map((x) => x.v).filter((v): v is ScreenSeen => v !== null);
  return {
    seen: async () => screens(await witness.samples()),
    stop: async () => screens(await witness.stop()),
  };
}

/**
 * A SCENARIO LETS ITS SCREEN BE SEEN. A pass presses on as soon as its own check is answered, and a look at rest wants twelve quiet frames:
 * on a machine that draws the couch's frame a few times a second a dossier was opened, read by its spec and closed before the census had
 * seen it stand — and the coverage map called it never drawn (2026-12-25). Under the census alone, and never in a timing spec, the driver's
 * own hand waits for the look a screen is still owed: a second and a half for what moves, as much again for the look; whatever has not come
 * by then is let go for good. It presses nothing and answers nothing: a pass without the census has no such line on its road.
 */
export async function letTheCensusLook(page: Page, pause: (ms: number) => Promise<void>, {movingMs = 1500, restingMs = 1500} = {}): Promise<void> {
  const from = Date.now();
  let restingFrom: number | undefined;
  for (;;) {
    const owed = await page.evaluate(censusOwes, {waive: false}).catch(() => '' as const);
    if (owed === '') {
      // (The look is taken, its PICTURE is a moment later: a press that did not wait for it had the camera catch the screen folding away.)
      let bound: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([pictures.get(page), new Promise<void>((done) => {
        bound = setTimeout(done, 2_500);
      })]).finally(() => clearTimeout(bound));
      return;
    }
    const now = Date.now();
    restingFrom = owed === 'resting' ? restingFrom ?? now : restingFrom;
    if (owed === 'moving' ? now - from >= movingMs : now - (restingFrom ?? now) >= restingMs) {
      await page.evaluate(censusOwes, {waive: true}).catch(() => '');
      return;
    }
    await pause(60);
  }
}

/** …AND SO DOES A RAW PRESS of a spec that is no timing one (`page.keyboard.press`): wrapped on the page the census is armed on. */
export function seenBeforeRawPress(page: Page): void {
  const raw = page.keyboard.press.bind(page.keyboard);
  page.keyboard.press = async (key, options) => {
    if (!sentByDriver(page)) {
      await letTheCensusLook(page, (ms) => new Promise((done) => setTimeout(done, ms)));
    }
    await raw(key, options);
  };
}
