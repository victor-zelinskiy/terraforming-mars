import type {Page} from '@playwright/test';
import {armWitness} from './witness';
import {LAYOUT_UNITS, LAYOUT_UNITS_NOT_ASKED, layoutRead} from './layoutAudit';
import {judgeLayout, LayoutFinding, LayoutRead} from './layoutAuditJudge';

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
 */
export type ScreenSeen = {
  /** What stood on the screen: `<viewport> | <surfaces> | <scene> | <crumb>`. */
  key: string,
  /** The census's own frame count at the read. */
  f: number,
  /** Read while something still moved (a scene that never rests) — its runs in flight are not at their place. */
  moving: boolean,
  read: LayoutRead,
};
export type ScreenCensusConfig = {
  /** Frames with no live mover before a screen is «at rest». */
  restFrames: number,
  /** A key that stood this long (ms) without ever resting is read as it is. */
  standMs: number,
  /** Keys read per document — past it the census says nothing more. */
  maxScreens: number,
  /** Runs of text per read. */
  max: number,
  units: string,
  unitsNotAsked: string,
};
export const SCREEN_CENSUS_DEFAULTS: ScreenCensusConfig = {restFrames: 12, standMs: 1500, maxScreens: 40, max: 4000, units: LAYOUT_UNITS, unitsNotAsked: LAYOUT_UNITS_NOT_ASKED};

const KEY = 'screen-census';

/** The page's look — self-contained (it is serialized). `null`: nothing new to say. */
export function screenReader(args: ScreenCensusConfig): ScreenSeen | null {
  type State = {key: string, sinceT: number, still: number, read: Record<string, number>, n: number, frame: number, ft: number, pressed: boolean, hooked: boolean};
  const w = window as unknown as {
    __tmScreens?: State,
    __tmMotion?: {live?: {size: number}},
    __tmLayoutRead?: (a: {max: number, units: string, unitsNotAsked: string}) => LayoutRead,
  };
  const now = Number(document.timeline?.currentTime ?? performance.now());
  const s = (w.__tmScreens ??= {key: '', sinceT: now, still: 0, read: {}, n: 0, frame: 0, ft: -1, pressed: false, hooked: false});
  // A SCREEN AFTER A PRESS IS ANOTHER STATE OF IT (a notice that surfaces under the button that was pressed wears the
  // same crumb): a key already read is read again once the page rests after a press — three times at most.
  if (!s.hooked) {
    s.hooked = true;
    window.addEventListener('keydown', () => {
      s.pressed = true;
      s.still = 0; // (a press begins a new rest, and a new stand: the read waits for the page to answer it)
      s.sinceT = Number(document.timeline?.currentTime ?? performance.now());
    }, {capture: true, passive: true});
  }
  if (now === s.ft) {
    return null; // one look a frame
  }
  s.ft = now;
  s.frame++;
  if (w.__tmLayoutRead === undefined || s.n >= args.maxScreens || document.querySelector('.boot-loader, .con-load') !== null) {
    return null;
  }
  // WHAT STANDS ON THE SCREEN — never what it shows: a key that followed the content would be a new screen every frame.
  const root = document.querySelector('.con-root');
  const surfaces = Array.from(document.querySelectorAll('[data-motion-surface]'))
    .map((el) => el.getAttribute('data-motion-surface') ?? '').filter((v) => v !== '').sort().join('+');
  const scene = root === null ? '' : Array.from(root.classList).filter((c) => /--(?:terraformed|finale|endgame|generation|scene|planet-focus|board-peek)/.test(c)).sort().join('+');
  const stage = Array.from(document.querySelectorAll('[data-terraformed-phase], [data-sitting-stage]'))
    .map((el) => el.getAttribute('data-terraformed-phase') ?? el.getAttribute('data-sitting-stage') ?? '').join('+');
  const crumb = (document.querySelector('.con-wshead')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const key = `${window.innerWidth}×${window.innerHeight} | ${surfaces} | ${[scene, stage].filter((v) => v !== '').join(' ')} | ${crumb}`;
  if (key !== s.key) {
    s.key = key;
    s.sinceT = now;
    s.still = 0;
    return null;
  }
  const reads = s.read[key] ?? 0;
  if (reads >= 3 || (reads > 0 && !s.pressed)) {
    return null;
  }
  s.still = (w.__tmMotion?.live?.size ?? 0) > 0 ? 0 : s.still + 1;
  const rested = s.still >= args.restFrames;
  if (!rested && now - s.sinceT < args.standMs) {
    return null;
  }
  s.read[key] = reads + 1;
  s.pressed = false;
  s.n++;
  return {key, f: s.frame, moving: !rested, read: w.__tmLayoutRead({max: args.max, units: args.units, unitsNotAsked: args.unitsNotAsked})};
}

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
