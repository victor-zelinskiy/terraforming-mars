import {judgeLayout, LayoutFinding, layoutTolerance} from './layoutAuditJudge';
import type {ScreenSeen} from './screenReader';

/**
 * THE JUDGE HALF OF THE SCREEN CENSUS (`screenCensus.ts` arms the page half, `screenReader.ts`) — pure: the server
 * runner plays it on written reads (`tests/console/screenCensusJudge.spec.ts`).
 */
export type ScreenVerdict = {
  key: string,
  moving: boolean,
  /** Read while moving, and its second look never came (the screen was gone first): nothing of it is said. */
  unconfirmed?: boolean,
  /** The picture of the screen's first look, by its name (a pass with pictures only). */
  shot?: string,
  texts: number,
  units: number,
  /** The BEM blocks the screen's first look saw drawn (`ScreenSeen.blocks`) — the coverage map's evidence. */
  blocks?: Array<string>,
  /** The elements and modifiers first drawn at this look (`ScreenSeen.states`) — the states' map's evidence. */
  states?: Array<string>,
  /** The layout profile that drew the screen (`ScreenSeen.profile`) — `tv` is the 4K mode. */
  profile?: string,
  /** A FLIGHT LOOK (`ScreenSeen.flight`): a declared motion layer drawn — no screen read, nothing judged. */
  flight?: boolean,
  findings: Array<LayoutFinding>,
};

/**
 * What holds through a motion: what the viewport or a clip takes of a unit, text beyond the viewport, text cut — and a word that ends in «…» or is
 * smaller than the couch reads, by the same amount at both looks. (The last two were asked of a resting screen alone: a line that lives only
 * inside a scene — the sitting's reward, «ВА…  ЭТА ВЫПЛАТА … ВСЕ ТРЕК…» — was drawn at every sitting and judged at none, 2026-12-26.)
 */
const HOLDS_THROUGH_MOTION: ReadonlySet<string> = new Set(['unit-cut', 'off-screen', 'cut', 'ellipsis', 'tiny']);

/**
 * What the audit says of every screen of a census.
 *
 * A screen read AT REST is asked everything.
 *
 * A screen read WHILE MOVING — a scene that never rests — is asked only what holds through a motion, and only what
 * TWO LOOKS of it both name: the same class on the same thing with the same loss (the audit's tolerance). What a
 * flight carries across an edge is elsewhere by the second look; what the screen HOLDS cut is where it was. A moving
 * screen whose second look never came says nothing, and says that it does (`unconfirmed`).
 */
export function judgeScreens(screens: ReadonlyArray<ScreenSeen>): Array<ScreenVerdict> {
  const verdicts: Array<ScreenVerdict> = [];
  for (let i = 0; i < screens.length; i++) {
    const s = screens[i];
    if (s.confirm === true) {
      continue; // (a second look is its first look's — never a screen of its own)
    }
    const base = {
      key: s.key, moving: s.moving, ...(s.shot !== undefined ? {shot: s.shot} : {}), texts: s.read.texts.length, units: (s.read.units ?? []).length,
      ...(s.blocks !== undefined ? {blocks: s.blocks} : {}),
      ...(s.states !== undefined && s.states.length > 0 ? {states: s.states} : {}),
      ...(s.profile !== undefined ? {profile: s.profile} : {}),
    };
    if (s.flight === true) {
      verdicts.push({...base, flight: true, findings: []}); // (the coverage map's evidence only: the motion witness audits a flight)
      continue;
    }
    // (A STAND of the administrator — `ConsolePlaygroundStand` — is a developer's page of small things side by side, no screen of a game.)
    if (s.blocks?.includes('cm-stand') === true) {
      verdicts.push({...base, findings: []});
      continue;
    }
    const all = judgeLayout(s.read);
    if (!s.moving) {
      verdicts.push({...base, findings: all});
      continue;
    }
    // (A flight look between a screen's two looks is no second look of it.)
    const second = screens.slice(i + 1).find((x) => x.flight !== true);
    if (second === undefined || second.confirm !== true || second.key !== s.key) {
      verdicts.push({...base, unconfirmed: true, findings: []});
      continue;
    }
    const tol = layoutTolerance(s.read.viewport[0]);
    const again = judgeLayout(second.read);
    verdicts.push({
      ...base,
      findings: all.filter((f) => HOLDS_THROUGH_MOTION.has(f.kind) &&
        again.some((g) => g.cls === f.cls && g.label === f.label && Math.abs(g.px - f.px) <= tol)),
    });
  }
  return verdicts;
}
