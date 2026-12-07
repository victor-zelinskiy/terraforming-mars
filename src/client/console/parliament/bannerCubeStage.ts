/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE CORPORATION RISES, THE CUBE LEAVES IT (Septem Tribus:redux — the owner, 2026-10-25: «поднимается карта
 * корпорации и с нее летит куб игрока на партию»).
 *
 * A cube on a banner is the work of a CARD — the first action of the corporation, or its effect answering a won
 * resolution. Flown from a seat on the bench it read as nothing: a small square crossing the hall while the eye was
 * on the enactment. So the cause stands up first, where the eye already is — the voting table's own cell (the bills
 * recede under it, nothing flies to or from them in this beat) — and the cube is BORN on the card's PRINTED cube
 * glyph (the effect row for a won resolution, the on-play row for the first action) and carried onto the party's
 * banner. The phrase, ONE per cube, played by the sitting's director and by the banner mode alike:
 *
 *   RISE (the card comes up out of the table's cell) · STAND (it fixes — the press of its printed effect) ·
 *   CARRY (the cube leaves the glyph for the plaque's socket — the hold drops on the touchdown) · READ · SINK (the
 *   card goes back down, the table comes back).
 *
 * Every pause is a wait of the phrase's run on the parliament's hurried clock (`hurriedParliamentWait` — «дожать» cuts
 * it), the carry is the parliament's own flight (`landBannerCube` → `flyBannerCube`). Reduced motion plays no stage: the
 * cubes are released where they stand (the same numbers, no flight). `abortBannerCubeStage` ends a run at once (the
 * director's kill, the section's unmount, the session leaving under it) — every cube of the run shown, the card gone.
 */
import {pageErrorLine, reportDiagnosticError} from '@/client/diagnostics/diagnosticsCapture';
import {reactive} from 'vue';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {ReduxParty} from '@/common/parliament/ParliamentTypes';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {FlowScope} from '@/client/console/kernel/flowScope';
import {createFlowRun} from '@/client/console/session/flowRun';
import {raceCeiling} from '@/client/console/waitGraph/ceilingWait';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {BANNER_CUBE_FLIGHT_MS, hurriedParliamentWait, parliamentFlightsTornDown, rectOf} from './parliamentFlights';
import {Rect} from './consoleParliamentVoteMotion';
import {landBannerCube, releaseBannerCube} from './bannerCubeScene';
import {whenPainted} from '@/client/console/session/sessionWaits';

/** Which printed row the cube leaves: the corporation's EFFECT (a won resolution) or its ON-PLAY row (the first action). */
export type BannerStageOrigin = 'effect' | 'play';

export type BannerStageCube = {party: ReduxParty, color: Color, card: CardName};

export type BannerStagePhase = '' | 'rise' | 'stand' | 'carry' | 'read' | 'sink';

/** The card comes up out of the table's cell. */
export const BANNER_STAGE_RISE_MS = 460;
/** It stands and fixes before the cube leaves (the printed effect's press). */
export const BANNER_STAGE_STAND_MS = 260;
/** The cube has landed: one read of the card and the seated cube together. */
export const BANNER_STAGE_READ_MS = 420;
/** The card goes back down, the table comes back. */
export const BANNER_STAGE_SINK_MS = 320;
/** The phrase's whole length for one cube — the storyboard's arithmetic (the director's master span). */
export const BANNER_STAGE_TOTAL_MS = BANNER_STAGE_RISE_MS + BANNER_STAGE_STAND_MS + BANNER_CUBE_FLIGHT_MS + BANNER_STAGE_READ_MS + BANNER_STAGE_SINK_MS;

export const bannerCubeStage = reactive({
  /** The card standing in the table's cell (undefined: no stage). */
  card: undefined as CardName | undefined,
  color: undefined as Color | undefined,
  party: undefined as ReduxParty | undefined,
  origin: 'effect' as BannerStageOrigin,
  phase: '' as BannerStagePhase,
  /** One per cube — the stage's key (a second cube is a second rise, never a re-pointed card). */
  serial: 0,
});

/** The stage stands (the table recedes under it, the section's class). */
export function bannerCubeStageUp(): boolean {
  return bannerCubeStage.card !== undefined;
}

/**
 * ONE RUN OF THE PHRASE — its cubes, its scope (`scene:banner-cube-stage`: every wait of the phrase is a row of it, and
 * ends with it), and the caller's answer.
 */
type StageRun = {cubes: ReadonlyArray<BannerStageCube>, scope: FlowScope<'scene'>, over: boolean, resolve: (result: 'played' | 'aborted') => void};
let current: StageRun | undefined;

/**
 * THE PHRASE IS A RUN (FREEZE ZERO, stage 3 — every wait bounded and OWNED). Its waits were promises owned by nobody,
 * each raced with a net of its own on the session's beat clock: a cut killed the beats without resolving them (the run
 * was answered `aborted`, its phrase stood suspended for good), and a session that ended under the phrase FIRED every
 * net — a guaranteed release of the session — so the phrase played on, act by act, over a screen that was gone. Now
 * whatever ends the run ends the wait that stands, and the session leaving under it brings the stage to rest (`orphaned`
 * — the cut: every cube shown, the card gone, the caller answered).
 */
const stageRun = createFlowRun('banner-cube-stage', {orphaned: () => abortBannerCubeStage()});

function clearStage(): void {
  bannerCubeStage.card = undefined;
  bannerCubeStage.color = undefined;
  bannerCubeStage.party = undefined;
  bannerCubeStage.phase = '';
}

/**
 * How long past its flight the cube's touchdown may stand before its CEILING ends the carry (twice this slack): a
 * flight the registry dropped with no touchdown and no teardown is a lost signal upstream, said by the ceiling's line.
 */
export const BANNER_STAGE_NET_SLACK_MS = 900;

/**
 * THE CARRY THAT ALWAYS LANDS: the cube's flight onto the banner, a ceiling wait of the run (`raceCeiling` — a node of
 * the wait graph while it stands). The touchdown lands it; the scene's TEARDOWN (`killParliamentFlights` forgets the
 * flight's own waiter — heard through `parliamentFlightsTornDown`) and the ceiling (said once: `[wait-graph] ceiling
 * banner-stage:cube-touchdown`) SHOW the cube where it stands — the same numbers, no flight: a hidden cube is a worse
 * lie than a missed one. A run cut under the carry shows nothing here: the cut has shown every cube of it.
 */
async function carry(run: StageRun, cube: BannerStageCube, origin: BannerStageOrigin, onLanded: () => void): Promise<void> {
  let ending: 'landed' | 'torn down' | undefined;
  let unhear: () => void = () => {};
  const touchdown = new Promise<void>((resolve) => {
    unhear = parliamentFlightsTornDown.once(() => {
      ending ??= 'torn down';
      resolve();
    });
    landBannerCube(cube.party, cube.color, bannerStageCubeOrigin(origin), () => {
      ending ??= 'landed';
      resolve();
    });
  });
  await raceCeiling({
    id: 'banner-stage:cube-touchdown', owner: 'bannerCubeStage', what: `the cube onto ${cube.party} touches down on its banner`,
    maxMs: motionCeilingMs(BANNER_CUBE_FLIGHT_MS) + BANNER_STAGE_NET_SLACK_MS * 2, detail: `the ${cube.color} cube off its ${origin} row`,
  }, touchdown, run.scope);
  unhear();
  if (run.over) {
    return;
  }
  if (ending !== 'landed') {
    releaseBannerCube(cube.party, cube.color, true);
  }
  onLanded();
}

function nextProbe(owner: FlowScope): Promise<void> {
  return whenPainted(1, PROBE_TICK_FALLBACK_MS, owner);
}

/**
 * WHERE THE CUBE IS BORN: the card's PRINTED cube glyph on the stage — the corporation's effect row for a won
 * resolution, its on-play row for the first action (`.pcard-mech-group--corp-effect` / `--plain`), any printed cube
 * else; the face's centre as the last honest place (a cube-sized square — never the screen's middle).
 */
export function bannerStageCubeOrigin(origin: BannerStageOrigin): Rect | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const stage = document.querySelector<HTMLElement>('[data-banner-stage]');
  if (stage === null) {
    return undefined;
  }
  const row = origin === 'effect' ? '.pcard-mech-group--corp-effect' : '.pcard-mech-group--plain';
  for (const selector of [`${row} .pbcube__cube`, `${row} .pbcube`, '.pbcube__cube', '.pbcube']) {
    const r = rectOf(stage.querySelector(selector));
    if (r !== undefined) {
      return r;
    }
  }
  const face = rectOf(stage.querySelector('.pcard'));
  if (face === undefined) {
    return undefined;
  }
  const size = 24 * conUiScale();
  return {left: face.left + face.width / 2 - size / 2, top: face.top + face.height / 2 - size / 2, width: size, height: size};
}

/**
 * PLAY THE PHRASE for every cube, in turn. `onLanded(cube)` fires on each touchdown (the hold has dropped — the
 * socket answers). Resolves `played` once the last card has gone back down, `aborted` when the run was cut.
 */
export function playBannerCubeStage(
  cubes: ReadonlyArray<BannerStageCube>, opts: {origin: BannerStageOrigin, onLanded?: (cube: BannerStageCube) => void},
): Promise<'played' | 'aborted'> {
  abortBannerCubeStage();
  if (cubes.length === 0) {
    return Promise.resolve('played');
  }
  if (consoleReducedMotionActive()) {
    for (const cube of cubes) {
      releaseBannerCube(cube.party, cube.color, true);
      opts.onLanded?.(cube);
    }
    return Promise.resolve('played');
  }
  return new Promise<'played' | 'aborted'>((resolve) => {
    const scope = stageRun.begin(cubes.map((cube) => `${cube.color}→${cube.party}`).join(' '));
    const run: StageRun = {cubes, scope, over: false, resolve};
    current = run;
    const finish = (result: 'played' | 'aborted'): void => {
      if (run.over) {
        return;
      }
      run.over = true;
      if (current === run) {
        current = undefined;
      }
      // The run's scope ends with the phrase — a cut takes the wait that stands with it.
      if (stageRun.scope === scope) {
        stageRun.end(result === 'played' ? {how: 'done'} : {how: 'cancelled', reason: 'the banner stage was cut'});
      }
      resolve(result);
    };
    run.resolve = finish;
    /** A beat of the phrase on the hurried clock («дожать» cuts it), a wait of the run: `false` — the run is over. */
    const pause = async (ms: number, what: string): Promise<boolean> =>
      await hurriedParliamentWait(scope, ms, `the banner stage — ${what}`) && !run.over;
    // THE PHRASE NEVER STRANDS ITS CARD: any throw inside it ends the run the way a cut does — every cube shown, the
    // card taken away — and the caller is answered (a phrase that dies silently is a workspace that stands forever).
    void (async () => {
      for (const cube of cubes) {
        if (run.over) {
          return;
        }
        bannerCubeStage.serial++;
        bannerCubeStage.card = cube.card;
        bannerCubeStage.color = cube.color;
        bannerCubeStage.party = cube.party;
        bannerCubeStage.origin = opts.origin;
        bannerCubeStage.phase = 'rise';
        if (!await pause(BANNER_STAGE_RISE_MS, `the card of ${cube.party}'s cube rises`)) {
          return;
        }
        bannerCubeStage.phase = 'stand';
        if (!await pause(BANNER_STAGE_STAND_MS, 'the card stands and fixes')) {
          return;
        }
        // The glyph is measured on a laid-out frame (the face mounted with the rise; a probe tick, never rAF alone).
        await nextProbe(scope);
        if (run.over) {
          return;
        }
        bannerCubeStage.phase = 'carry';
        await carry(run, cube, opts.origin, () => opts.onLanded?.(cube));
        if (run.over) {
          return;
        }
        bannerCubeStage.phase = 'read';
        if (!await pause(BANNER_STAGE_READ_MS, 'the card and the seated cube read together')) {
          return;
        }
        bannerCubeStage.phase = 'sink';
        if (!await pause(BANNER_STAGE_SINK_MS, 'the card sinks back into the table')) {
          return;
        }
        clearStage();
      }
      finish('played');
    })().catch((e: unknown) => {
      reportDiagnosticError(pageErrorLine('caught by the banner stage — the card goes, the cubes are shown', e), e);
      if (current === run) {
        abortBannerCubeStage();
      } else {
        finish('aborted');
      }
    });
  });
}

/**
 * Cut the run (the director's kill, an unmount, the session leaving under it): every cube of it shown where it stands,
 * the card gone at once, the caller answered — and the run's end ends the wait that stands.
 */
export function abortBannerCubeStage(): void {
  const run = current;
  if (run === undefined) {
    return;
  }
  for (const cube of run.cubes) {
    releaseBannerCube(cube.party, cube.color);
  }
  clearStage();
  run.resolve('aborted');
}
