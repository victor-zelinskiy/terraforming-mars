import {APIRequestContext, Locator, Page, expect, test} from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import {noteTiming, timed} from './timing';
import {isTimingSpec} from './timingSpecs';
import {driverSends} from './censusHand';
import {startQueueBusy} from './startQueueIdle';
/**
 * THE ONLY PROMPT TITLES THIS FILE IS ALLOWED TO MATCH, and the reason they are
 * safe (every other prompt is identified structurally — see the invariant in
 * CLAUDE.md: «Never detect a prompt by its title text»).
 *
 * These are SHARED CONTRACT CONSTANTS: the server SETS the title from them and
 * the client DETECTS it from the same module, so the literal lives in exactly
 * one place. They are plain strings (never a `Message`), so — unlike every
 * other title — the serialized value is never rewritten in place by i18n, and
 * matching it is language-independent. `actionMenuTitles.ts` states that
 * contract in full; `SelectInitialCards.ts` is the same shape.
 */
import {isActionMenuTitle} from '../../src/common/inputs/actionMenuTitles';
import {SPENDABLE_RESOURCES} from '../../src/common/inputs/Spendable';
import {
  SELECT_CEO_TITLE, SELECT_CORPORATION_TITLE, SELECT_PRELUDE_TITLE, SELECT_PROJECTS_TITLE,
} from '../../src/common/inputs/SelectInitialCards';

/**
 * THE SHARED CONSOLE START DRIVER — the ONE place e2e specs get a live game
 * from.
 *
 * Every probe used to hand-roll its own pregame walk, so each start-scene
 * rework silently broke half the suite in ways that looked like product bugs
 * (a spec waiting on `.con-start__step--active`, or advancing steps with RB
 * after the wizard moved to RT). The walk is SETUP, never the subject: a
 * spec should fail on ITS OWN claim, not on the road to it.
 *
 * ⭐ THERE ARE TWO ROADS, and the DEFAULT is the API one (`BootVia`):
 *
 *   · `via: 'api'` — the pregame is ANSWERED over `player/input`, the same
 *     endpoint and the same `InputResponse`s the real client posts, and the
 *     console then opens on an already-playable board. Seconds instead of
 *     minutes, and none of the walk's load-sensitivity. Everything from
 *     «THE API PATH» downward.
 *   · `via: 'ui'` — the wizard is WALKED with the keyboard, by the primitives
 *     below. The ONLY correct mode when the SUBJECT is the pregame itself —
 *     the start scene, the deal cinematic, the summary, the deployment queue,
 *     the delivery beat. If a spec asserts on any of those it belongs here.
 *
 * Taking the walk seriously as SETUP eventually means not walking it at all:
 * simulating a keyboard for minutes to reach a state the server hands out in
 * one request bought nothing but false failures (the 2026-08-07 repair found
 * the boot, not the product, behind nearly every one).
 *
 * The walk's primitives are deliberately structural — they read the same
 * signals the UI itself is built on, so they survive cosmetic change:
 *
 *   · the live step   → the workspace breadcrumb's SUBJECT (ConsoleWsHead),
 *                       never a step-list class;
 *   · "presses act now" → the pinned status rail's inner is no longer
 *                       `--held` (the deal cinematic's own release), and a
 *                       press skips the cinematic, so waiting NUDGES;
 *   · the focused card → the status rail's NAME (one line, both phases);
 *   · the summary     → VISIBILITY (it is a parked `v-show` layer, so a
 *                       count check reads "present" forever);
 *   · advance / back  → RT (`Period`) / LT (`Comma`) — the console contract.
 *
 * When the start flow changes again: fix it HERE, once.
 */

/** `window.__conInputEcho` seq, or undefined where the bridge is absent
 *  (pre-boot, an old bundle) — readers degrade to the pre-echo behaviour. */
async function inputEchoSeq(page: Page): Promise<number | undefined> {
  try {
    return await page.evaluate(() => {
      const w = window as unknown as {__conInputEcho?: () => {seq: number}};
      return w.__conInputEcho === undefined ? undefined : w.__conInputEcho().seq;
    });
  } catch {
    // Mid-navigation / a closing page: press() must stay exactly as tolerant
    // as it was before the echo existed.
    return undefined;
  }
}

/** The keys whose console button DECIDES (`promptSequence.ts` DECIDING_BUTTONS: confirm · secondary · the bumpers · the triggers). */
const DECIDING_KEYS = new Set(['Enter', 'NumpadEnter', 'KeyX', 'KeyQ', 'KeyE', 'BracketLeft', 'BracketRight', 'Comma', 'Period']);

/**
 * A DECIDING press waits out the decision's settle window first (the prompt-modal family's law 5 — «a decision is never
 * answered by rhythm»: the shell swallows a deciding press for 300 / 650 / 1100 ms after a decision arrives and nudges
 * instead). The product says how much is left (`__conPromptSequence().settleLeftMs`); a driver press inside it was a
 * press the player could not have made, and a spec with a fixed press then waited 30 s for an answer that never left
 * (parliament-sitting-reward RX01, the recipient pick right after the reward wave — 3 of 6 at one worker). Bounded;
 * a page without the probe answers 0. A spec that ASSERTS the swallow presses raw (`page.keyboard.press`).
 */
async function awaitDecisionSettled(page: Page, code: string): Promise<void> {
  if (!DECIDING_KEYS.has(code)) {
    return;
  }
  const deadline = Date.now() + 1_500;
  for (;;) {
    let left = 0;
    try {
      // …and the COMMIT ARRIVAL's window (T14, `commitArrival.ts`): a press on a commit row the cursor has just ARRIVED
      // at — before its pose paints, or within the ring's clock after — is the arrival, never the move.
      left = await page.evaluate(() => {
        const w = window as unknown as {
          __conPromptSequence?: () => {settleLeftMs: number},
          __conCommitArrival?: () => {leftMs: number},
        };
        const decision = w.__conPromptSequence === undefined ? 0 : w.__conPromptSequence().settleLeftMs;
        const arrival = w.__conCommitArrival === undefined ? 0 : w.__conCommitArrival().leftMs;
        return Math.max(decision, arrival);
      });
    } catch {
      return; // a navigating / closing page — the press goes as it always did
    }
    if (left <= 0 || Date.now() >= deadline) {
      return;
    }
    await pollPause(page, Math.min(left + 20, 200));
  }
}

/** `press`'s knobs. `absorbed: 'allow'` — the spec ASSERTS a swallow: no gate wait, no re-send. */
export type PressOptions = {absorbed?: 'gate' | 'allow'};

/** How long a press waits for the global gates in front of its button (the curtain, the settle, a commit arrival). */
const ABSORB_PRE_WAIT_MS = 8_000;
/** How long a press the product ABSORBED waits for the gates that took it to open before it is sent again. */
const ABSORB_REOPEN_WAIT_MS = 10_000;
/** How many times an absorbed press is sent again. */
const ABSORB_RETRIES = 3;
/**
 * How long ONE key dispatch may take before the press calls the renderer stalled. `keyboard.press` waits for the
 * renderer's input ack — a starved / wedged compositor holds it with no limit while the page's main thread answers
 * every ping (CI 2026-11-09, run 42591455049: the climate take ran to the 300 s test timeout with nothing filed).
 */
const KEY_DISPATCH_BOUND_MS = 30_000;

async function dispatchKey(page: Page, code: string): Promise<void> {
  let bound: ReturnType<typeof setTimeout> | undefined;
  const done = await Promise.race([
    driverSends(page, () => page.keyboard.press(code)).then(() => true),
    new Promise<false>((resolve) => {
      bound = setTimeout(() => resolve(false), KEY_DISPATCH_BOUND_MS);
    }),
  ]);
  clearTimeout(bound);
  if (!done) {
    throw new Error(`press(${code}): the key did not come back from the renderer in ${KEY_DISPATCH_BOUND_MS} ms — its input / ` +
      'frames are STALLED (a `hung-page` annotation names a main thread that would not answer)');
  }
}

type AbsorbProbe = {active: Array<string>, activeGlobal: Array<string>, still?: Array<string>};

async function absorbProbe(page: Page, code: string, names?: ReadonlyArray<string>): Promise<AbsorbProbe | undefined> {
  try {
    return await page.evaluate(({code, names}) => {
      const w = window as unknown as {__conInputAbsorb?: (code?: string, names?: ReadonlyArray<string>) => AbsorbProbe};
      return w.__conInputAbsorb === undefined ? undefined : w.__conInputAbsorb(code, names);
    }, {code, names});
  } catch {
    return undefined; // a navigating / closing page
  }
}

/**
 * Wait until no GLOBAL gate would swallow this key's button (bounded). A page without the ledger falls back to the
 * decision-settle read it always had.
 */
async function awaitInputAccepted(page: Page, code: string): Promise<void> {
  const first = await absorbProbe(page, code);
  if (first === undefined) {
    await awaitDecisionSettled(page, code);
    return;
  }
  const deadline = Date.now() + ABSORB_PRE_WAIT_MS;
  let probe: AbsorbProbe | undefined = first;
  while (probe !== undefined && probe.activeGlobal.length > 0) {
    if (Date.now() >= deadline) {
      console.log(`[press] ${code}: the gates [${probe.activeGlobal.join(', ')}] stayed closed ${ABSORB_PRE_WAIT_MS} ms — sent anyway`);
      return;
    }
    await pollPause(page, 40);
    probe = await absorbProbe(page, code);
  }
}

/** The gates that ABSORBED this press (the product's own record of the press edge), [] — it was not absorbed. */
async function pressAbsorbedBy(page: Page, code: string, sentAt: number): Promise<Array<string>> {
  try {
    return await page.evaluate(({code, sentAt}) => {
      const w = window as unknown as {__conInputEcho?: () => {lastPress?: {code: string, outcome: string, at: number, absorbedBy?: Array<string>}}};
      const last = w.__conInputEcho?.().lastPress;
      // The page's clock and the driver's agree (one machine); a little slack for the hop.
      if (last === undefined || last.code !== code || last.at < sentAt - 50 || last.outcome !== 'absorbed') {
        return [];
      }
      return last.absorbedBy ?? ['(unnamed)'];
    }, {code, sentAt});
  } catch {
    return [];
  }
}

/** Wait until every gate in `names` is open for this key again (bounded) — true when they did. */
async function awaitAbsorbersOpen(page: Page, code: string, names: ReadonlyArray<string>): Promise<boolean> {
  const deadline = Date.now() + ABSORB_REOPEN_WAIT_MS;
  for (;;) {
    const probe = await absorbProbe(page, code, names);
    if (probe === undefined || (probe.still ?? []).length === 0) {
      // One frame more: the gate's last state change and the surface it guards settle in the same task.
      await pollPause(page, 60);
      return true;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    await pollPause(page, 40);
  }
}

/**
 * A press + its settle. The one place a spec's cadence is defined.
 *
 * THE ECHO (docs/E2E_ARCHITECTURE_REWORK.md phase 2): the console key bridge
 * counts every recognized key event (`inputEcho.ts`), so after dispatching we
 * wait for the bridge to SEE the key before starting the settle — a press can
 * no longer race the bridge's install or a busy main thread. Soft by design:
 * an unmapped key never echoes and gives up quickly; a page without the probe
 * behaves exactly as before.
 *
 * ⭐ THE ABSORB GATE (the e2e flake architecture, CLASS 1 — `src/client/console/inputAbsorb.ts`): the console swallows a
 * press ON PURPOSE in many places (the decision's settle, a commit row's arrival, the scene curtain, a batch still
 * landing on a stage, a take in flight, the start's press refusal, «Добор карт»'s take beat), and every one of them
 * used to look exactly like a press that arrived. Now ① a press waits out every GLOBAL gate that would swallow its
 * button before it is sent (bounded, `ABSORB_PRE_WAIT_MS`); ② the product names the gate that swallowed a press
 * (`__conInputEcho().lastPress.outcome === 'absorbed'`, `absorbedBy`), and the driver waits for exactly those gates to
 * open and sends it again (`ABSORB_RETRIES`) — a press either ACTS or the run says which gate held it. A spec that
 * ASSERTS a swallow passes `{absorbed: 'allow'}` (or presses raw, `page.keyboard.press`).
 */
export async function press(page: Page, code: string, settleMs = 700, opts: PressOptions = {}): Promise<void> {
  await timed('press', async () => {
    const gated = opts.absorbed !== 'allow';
    if (gated) {
      await seenBeforeLeft(page);
      await awaitInputAccepted(page, code);
    } else {
      await awaitDecisionSettled(page, code);
    }
    for (let attempt = 0; ; attempt++) {
      const before = await inputEchoSeq(page);
      const sentAt = Date.now();
      await dispatchKey(page, code);
      if (before !== undefined) {
        const deadline = Date.now() + 300;
        for (;;) {
          const now = await inputEchoSeq(page);
          if (now === undefined || now > before || Date.now() >= deadline) {
            break;
          }
          await pollPause(page, 25);
        }
      }
      if (!gated) {
        break;
      }
      const by = await pressAbsorbedBy(page, code, sentAt);
      if (by.length === 0) {
        break;
      }
      if (attempt >= ABSORB_RETRIES) {
        console.log(`[press] ${code} ABSORBED by [${by.join(', ')}] ${attempt + 1}× — the gate never opened; the press is lost`);
        break;
      }
      const open = await awaitAbsorbersOpen(page, code, by);
      if (!open) {
        console.log(`[press] ${code} ABSORBED by [${by.join(', ')}] — still closed after ${ABSORB_REOPEN_WAIT_MS} ms; the press is lost`);
        break;
      }
    }
    const t = Date.now();
    if (fastPressOn()) {
      // THE PILOT (the e2e speed iteration, phase 1): the fixed sleep was 36 % of a run (84.5 s of 236 s
      // on the first instrumented sample) — a GUESS at «the UI has reacted». The console says when it has:
      // the press consumed, no server request in flight, no animation hold, held for a short quiet window.
      // `settleMs` stays the CEILING, so a press can never wait longer than it did; it returns early only
      // when nothing is pending — exactly the case the sleep was wasted on.
      await quietAfterPress(page, settleMs);
      noteTiming('pressSleep', Date.now() - t);
    } else {
      noteTiming('pressSleep', settleMs);
      await page.waitForTimeout(settleMs);
    }
    if (process.env.TM_E2E_PRESS_TRACE === '1') {
      // Who pressed, with what ceiling, how long it really waited — the trace that found the fast press's
      // extra presses (94 → 142 on the first pilot).
      const caller = (new Error().stack ?? '').split('\n').slice(3, 5).map((l) => l.trim().replace(/^at /, '')).join(' ← ');
      console.log(`[press] ${code} ≤${settleMs} waited ${Date.now() - t} ms  ${caller}`);
    }
  });
}

/**
 * THE ONE PAUSE OF THE DRIVER'S POLL LOOPS — a poll's tick, never a wait for anything (the ratchet counts
 * `waitForTimeout(` literals, and a poll loop is the sanctioned shape; one helper keeps the count flat).
 */
async function pollPause(page: Page, ms: number): Promise<void> {
  await page.waitForTimeout(ms);
}

/**
 * A census pass only, and no timing spec: the screen a press leaves is looked at before it is left (`screenCensus.ts` · `letTheCensusLook`).
 * A helper that opens a WINDOW for its press takes the look first: the window is the witness's, never the census's.
 */
async function seenBeforeLeft(page: Page): Promise<void> {
  if (process.env.TM_E2E_VISUAL_CENSUS === '1' && fastPressOn()) {
    const {letTheCensusLook} = await import('./screenCensus');
    await letTheCensusLook(page, (ms) => pollPause(page, ms));
  }
}

/**
 * THE TWO CLASSES OF A SPEC (the e2e speed iteration — `timingSpecs.ts`): FUNCTIONAL (the default) runs the
 * product in the fast configuration — `?fastboot=1` (no GPU warm-up phases, no curtain minima — ≈ 4.5 s of
 * every 6 s boot), the adaptive press, motion ×0.5 (the owner's call) — because what it asserts is logic;
 * TIMING (the listed storyboards / witnesses / probes) gets none of it: the real boot, the fixed press
 * settle, motion ×1. Env overrides, for a bisect: `TM_E2E_FAST_BOOT=0`, `TM_E2E_FAST_PRESS=0`,
 * `TM_E2E_MOTION=<x>` (1 = the product's own pace); `TM_E2E_FAST_BOOT=1` etc. force the fast flags ON for
 * a timing spec too (a measurement of the flags themselves).
 */
const FUNCTIONAL_MOTION = 0.5;

function currentSpecIsTiming(): boolean {
  try {
    return isTimingSpec(test.info().file);
  } catch {
    return false; // outside a test (a worker fixture) — the functional default
  }
}

function flagOn(env: string | undefined, functionalDefault: boolean): boolean {
  if (env === '1') {
    return true;
  }
  if (env === '0') {
    return false;
  }
  return functionalDefault && !currentSpecIsTiming();
}

/** The adaptive press (vs the fixed settle) for the current test. */
function fastPressOn(): boolean {
  return flagOn(process.env.TM_E2E_FAST_PRESS, true);
}

/** `&fastboot=1&motion=<x>` for the current test's class. */
function fastBootQuery(): string {
  const parts: Array<string> = [];
  if (flagOn(process.env.TM_E2E_FAST_BOOT, true)) {
    parts.push('&fastboot=1');
  }
  const env = Number(process.env.TM_E2E_MOTION);
  const motion = Number.isFinite(env) && env > 0 ? env : (currentSpecIsTiming() ? 1 : FUNCTIONAL_MOTION);
  if (motion !== 1) {
    parts.push(`&motion=${motion}`);
  }
  return parts.join('');
}

/**
 * Quiet after a press: at least PRESS_MIN_MS, then — the console quiet (no hold, no request in flight) AND the
 * DOM holding still for DOM_QUIET_MS (the harness's mutation clock, `consoleTest.ts`) — for PRESS_QUIET_MS,
 * at most `maxMs`. The DOM half is what makes «quiet» mean «the witness has landed»: the first pilot
 * returned on the console's quiet alone, a walk read the rail before its name arrived and turned around.
 */
const PRESS_MIN_MS = 120;
const PRESS_QUIET_MS = 150;
const DOM_QUIET_MS = 100;

/**
 * ⭐ FINITE MOTION IS A STATE, NOT A DURATION — the e2e flake architecture, CLASS 4 (CI 2026-11-14).
 *
 * A CSS transition, a CSS animation and a Web Animation change no DOM and raise no animation hold: an entrance of
 * 180 ms, a cursor's scale, a commit row sliding up its last 18 px. «The console is quiet» said nothing about them, so
 * a spec that measured a box after `settle` or after a press measured it WHERE THE MACHINE HAD GOT TO: on the box the
 * motion was over long before the read; on CI's software raster the animation had not even been started by the
 * compositor (the main thread reads its first keyframe meanwhile). Seven reds of one CI run were this one fact — «the
 * commit 18 px below its sheet», «selecting resized the proxy», «the focused card is not the hero».
 *
 * So the wait asks the page for it: every animation of the document that is RUNNING or PENDING and ENDS (an endless
 * loop is a standing state, never waited for; a motion with more than `MOTION_HORIZON_MS` left is ambient). `settle`
 * and a press's quiet count it as busy — softly: past `MOTION_SOFT_MS` the wait goes on without it and never throws
 * for it (a motion is not a hold; a product whose motion never ends is a different red). The TIMING class is
 * untouched: its subject IS the motion, and it keeps the fixed settle.
 */
const MOTION_HORIZON_MS = 6000;
/** How long a `settle` waits for finite motion alone before it stops minding it. */
const MOTION_SOFT_MS = 5000;
/** How far past its own ceiling a press may wait — for finite motion only (the ceiling was a guess at exactly this). */
const PRESS_MOTION_EXTRA_MS = 1500;
/**
 * …and WHICH motion a press waits for: the SHORT one — an entrance, a cursor's glide, a sheet settling its last pixels,
 * the thing a measurement taken right after the press would read half-way. A LONG scene the press starts (a flight, a
 * marker's walk, a ceremony) is the spec's own subject: it follows it, and what it must catch of it is RECORDED from
 * before the press (`recordTransient`). Waiting such a scene out inside the press moved every spec's clock by a
 * second and a half and stepped over the transients those specs poll for (the first full regression of the
 * motion-aware press: the dock's open pose, the Hydronetwork's ceremony, a chained placement's gap, the espionage's
 * first glide). So the press counts only motion with this much left; `settle` — «wait until the screen is at rest» —
 * keeps the whole horizon.
 */
const PRESS_MOTION_HORIZON_MS = 700;

/** The page half: how many finite animations are still running (or waiting to start). Self-contained. */
function finiteMotionReader(horizonMs: number): number {
  // …AND A SHEET STILL LOADING IS NOT AT REST: a composer mounts first and takes its preview a beat later — no hold,
  // no transport request, no DOM write while it waits — and the content then ARRIVES with its own cascade. A `settle`
  // that came back in that gap measured the sheet half-arrived (`console-play-composer-sheet`: «the commit 18 px below
  // its sheet» — the cascade's rise, read mid-way; CI 3 / 3, and the box pinned to two cores even with the motion
  // counted, because the motion had not STARTED when the quiet was judged).
  // …and the cell DOSSIER fetching the focused cell's facts (`data-dossier-loading` — FLAKE ZERO, class F) is not at
  // rest either: the panel names the new cell a fetch before its facts arrive.
  const loading = (document.querySelector('.con-composer__loading') === null ? 0 : 1) +
    (document.querySelector('[data-dossier-loading]') === null ? 0 : 1);
  if (typeof document.getAnimations !== 'function') {
    return loading;
  }
  let moving = loading;
  for (const animation of document.getAnimations()) {
    if (animation.playState !== 'running' && !animation.pending) {
      continue;
    }
    const end = Number(animation.effect?.getComputedTiming().endTime);
    if (!Number.isFinite(end)) {
      continue; // an endless loop — a standing state
    }
    const left = (end - Number(animation.currentTime ?? 0)) / Math.abs(animation.playbackRate || 1);
    if (left > 0 && left <= horizonMs) {
      moving++;
    }
  }
  return moving;
}

/** Finite motion still on the page (0 where the page cannot say — a navigation, a closed page). */
export async function finiteMotion(page: Page, horizonMs = MOTION_HORIZON_MS): Promise<number> {
  return page.evaluate(finiteMotionReader, horizonMs).catch(() => 0);
}
async function quietAfterPress(page: Page, maxMs: number): Promise<void> {
  const started = Date.now();
  let quietSince: number | undefined;
  for (;;) {
    let snap: {ready: Awaited<ReturnType<typeof readiness>>, sinceMutation: number | undefined};
    try {
      snap = await page.evaluate(() => {
        const w = window as unknown as {__conReady?: () => unknown, __tmLastMutation?: number};
        return {
          ready: w.__conReady === undefined ? undefined : w.__conReady(),
          sinceMutation: w.__tmLastMutation === undefined ? undefined : performance.now() - w.__tmLastMutation,
        };
      }) as {ready: Awaited<ReturnType<typeof readiness>>, sinceMutation: number | undefined};
    } catch {
      // THE PRESS NAVIGATED (a campaign map's launch, a menu's «play»): the document the quiet was asked of is gone —
      // «Execution context was destroyed» (the first full baseline: campaigns-list's LAN launch). The press did its
      // job; the spec waits for what it navigated to (its URL / its selector), exactly as `inputEchoSeq` stays
      // tolerant beside it. Never a thrown press.
      return;
    }
    const r = snap.ready;
    if (r === undefined) {
      // no probe (a menu page) — the old sleep, whole
      await pollPause(page, Math.max(0, maxMs - (Date.now() - started)));
      return;
    }
    const moving = await finiteMotion(page, PRESS_MOTION_HORIZON_MS) > 0;
    const busy = r.holds.length > 0 || r.transport?.requestInProgress === true || r.transport?.holding === true ||
      (snap.sinceMutation !== undefined && snap.sinceMutation < DOM_QUIET_MS) || moving;
    const now = Date.now();
    if (busy) {
      quietSince = undefined;
    } else if (quietSince === undefined) {
      quietSince = now;
    } else if (now - started >= PRESS_MIN_MS && now - quietSince >= PRESS_QUIET_MS) {
      return;
    }
    // The ceiling stands for everything but finite motion: what the press set moving is waited to its end (bounded).
    if (now - started >= maxMs + (moving ? PRESS_MOTION_EXTRA_MS : 0)) {
      return;
    }
    await pollPause(page, 25);
  }
}

/** The in-game readiness probe's snapshot (`window.__conReady`,
 *  `e2eReadiness.ts`), or undefined where it is not installed. */
export async function readiness(page: Page): Promise<{
  input: {seq: number, consumed: number, unconsumed: number, system: number, updateGate: number,
    last?: {code: string, kind: string, outcome: string, at: number}},
  holds: Array<string>,
  transport?: {gameAge: number, undoCount: number, waitingForType?: string, promptId?: number,
    requestInProgress: boolean, holding: boolean},
  wsDepth: number,
  notificationsSettled: boolean,
  at: number,
} | undefined> {
  return await page.evaluate(() => {
    const w = window as unknown as {__conReady?: () => unknown};
    return w.__conReady === undefined ? undefined : w.__conReady();
  }) as Awaited<ReturnType<typeof readiness>>;
}

/**
 * WAIT FOR THE CONSOLE TO GO QUIET — the product's own facts instead of a
 * guessed sleep. Quiet = no live animation hold, no in-flight server request,
 * no transport cinematic gate (and, opted in, a settled notification feed),
 * held CONTINUOUSLY for `quietMs`. On timeout the error names the open holds —
 * the product's «every hold names itself» law finally paying into e2e output.
 *
 * Where the probe is absent (menu pages, a pre-readiness bundle) this degrades
 * to a single `quietMs` pause — the pre-settle behaviour, never a hang.
 */
/** How long past its own deadline a settle waits for ONE readiness read before calling the page hung. */
const SETTLE_READ_GRACE_MS = 10_000;

export async function settle(page: Page, opts: {timeoutMs?: number, quietMs?: number, notifications?: boolean} = {}): Promise<void> {
  await timed('settle', () => settleInner(page, opts));
}

async function settleInner(page: Page, opts: {timeoutMs?: number, quietMs?: number, notifications?: boolean}): Promise<void> {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const quietMs = opts.quietMs ?? 250;
  const started = Date.now();
  const deadline = started + timeoutMs;
  let quietSince: number | undefined;
  let last: Awaited<ReturnType<typeof readiness>>;
  for (;;) {
    // A READ THAT NEVER RETURNS IS A HUNG PAGE, not a busy console (CI 2026-11-09, `console-parliament-climate` :292:
    // one `__conReady()` evaluate spent the whole 300 s test budget — the main thread never answered). The read is
    // bounded by the settle's own deadline (+ a grace for one slow frame); past it the settle says what it saw, and
    // the harness's `hungPageWatch` files the stack of the thread that would not answer.
    let bound: ReturnType<typeof setTimeout> | undefined;
    const answer = await Promise.race([
      readiness(page).then((r) => ({r})),
      new Promise<'hung'>((resolve) => {
        bound = setTimeout(() => resolve('hung'), Math.max(0, deadline - Date.now()) + SETTLE_READ_GRACE_MS);
      }),
    ]);
    clearTimeout(bound);
    if (answer === 'hung') {
      throw new Error(`settle: the page did not answer a readiness read for ${timeoutMs + SETTLE_READ_GRACE_MS} ms — ` +
        'its main thread is HUNG (see the `hung-page` annotation for the stack it was paused in)');
    }
    last = answer.r;
    if (last === undefined) {
      await pollPause(page, quietMs);
      return;
    }
    const held = last.holds.length > 0 ||
      last.transport?.requestInProgress === true ||
      last.transport?.holding === true ||
      (opts.notifications === true && !last.notificationsSettled);
    // FINITE MOTION (class 4, above): busy until it ends — softly, never a reason to throw.
    const moving = !held && Date.now() - started < MOTION_SOFT_MS && await finiteMotion(page) > 0;
    const busy = held || moving;
    if (busy) {
      quietSince = undefined;
    } else if (quietSince === undefined) {
      quietSince = Date.now();
    } else if (Date.now() - quietSince >= quietMs) {
      return;
    }
    if (Date.now() >= deadline && !held) {
      return; // only finite motion is left, past the settle's own budget — not a hold, never a throw
    }
    if (Date.now() >= deadline) {
      throw new Error(`settle: the console never went quiet in ${timeoutMs} ms — ` +
        `holds=[${last.holds.join(', ')}] requestInProgress=${last.transport?.requestInProgress} ` +
        `transportHolding=${last.transport?.holding} notificationsSettled=${last.notificationsSettled} ` +
        `waitingFor=${last.transport?.waitingForType ?? '(none)'}`);
    }
    await pollPause(page, 50);
  }
}

/**
 * THE ONE SANCTIONED FIXED SLEEP — for a spec whose subject is the MIDDLE of a
 * cinematic (a mid-flight pose, a deliberate beat). Everything else waits on
 * state ({@link settle}, `pressUntil*`, poll loops). The ratchet guard
 * (`tests/console/e2eDriverGuard.spec.ts`) counts bare `waitForTimeout` calls
 * and refuses growth; this wrapper is the honest, named exception.
 */
export async function cinematicBeat(page: Page, ms: number, why: string): Promise<void> {
  if (why.trim().length === 0) {
    throw new Error('cinematicBeat requires a reason — an unexplained sleep is the anti-pattern it exists to name');
  }
  await timed('beat', () => page.waitForTimeout(ms));
}

/** The live wizard step, lower-cased ('' while the deal cinematic owns it). */
export async function stepSubject(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector('.con-wshead__layer--deep .con-wshead__subject');
    return (el?.textContent ?? '').trim().toLowerCase();
  });
}

/**
 * The live step's subject AT REST — two equal reads a poll apart (the crumb republishes a frame or more after a
 * pane swap; on a starved 4K software frame, several). Bounded: whatever stands at the bound is the answer, and the
 * caller's own step logic judges it (a fixed 300 ms pause stood here — a guess about the crumb's state).
 */
async function subjectAtRest(page: Page, maxMs = 5_000): Promise<string> {
  const deadline = Date.now() + maxMs;
  let last = await stepSubject(page);
  while (Date.now() < deadline) {
    await pollPause(page, 120);
    const now = await stepSubject(page);
    if (now === last && now !== '') {
      return now;
    }
    last = now;
  }
  return last;
}

/**
 * The focused card's RENDERED name (the pinned status rail). Localised —
 * use `focusedCard` when you mean a specific card.
 *
 * TWO elements can carry it, and which one does is a property of the STEP:
 * a step whose cards have a requirement to report hands the whole rail to
 * the shared availability block (`.con-cardavail`, name included), the rest
 * keep the plain one-row name. Reading only the first is how this primitive
 * would silently start returning '' on the project buy.
 */
export async function focusedName(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector('.con-start__statusrail .con-start__status-name') ??
      document.querySelector('.con-start__statusrail .con-cardavail__name');
    return (el?.textContent ?? '').trim();
  });
}

/**
 * The focused card's IDENTITY — the English `CardName` the slot carries in
 * its own data attribute, in BOTH phases (wizard strip / deployment queue).
 *
 * This is what a spec must key on: the visible label is a translation (the
 * RU name of «Acquired Space Agency» is not a transliteration, and every
 * label can be re-worded), while the attribute IS the card. Matching on text
 * is how a locale tweak turns into a mystery test failure.
 */
export async function focusedCard(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector(
      '.con-cards__slot--focused[data-zoom-slot], .con-start__qcard--focused[data-queue-slot], ' +
      '.con-hand__slot--selected[data-zoom-slot]');
    return el?.getAttribute('data-zoom-slot') ?? el?.getAttribute('data-queue-slot') ?? '';
  });
}

/**
 * HOW MANY PICKS THE STEP OF THE START HAS, AND HOW MANY IT TAKES — read off its counter («1 из 2»), never off a word beside it: two walkers read
 * «Выбрано N из M», and when the word left the head (2026-12-26) they picked and unpicked one corporation for thirty steps.
 */
export async function startStepCount(page: Page): Promise<{picked: number, of: number} | undefined> {
  const text = await page.evaluate(() => document.querySelector('.con-start__count')?.textContent ?? '');
  const said = /(\d+)\D+(\d+)/.exec(text);
  return said === null ? undefined : {picked: Number(said[1]), of: Number(said[2])};
}

/** The summary pane is SHOWN (parked `v-show` — visibility, never count). */
export async function summaryVisible(page: Page): Promise<boolean> {
  return page.locator('.con-start > .con-start__frame .con-start__summary').isVisible().catch(() => false);
}

/**
 * The start workspace no longer owns the screen — VISIBILITY, never count.
 *
 * MOUNTED != VISIBLE is the app's explicit contract, not an accident:
 * `ConsoleShell.vue:2395` — «The scene owns the start's lifetime (its hold, its
 * claims, its release beat), so it stays mounted through a yield and only stops
 * painting», and `ConsoleStartScene.vue:26` — «ONE PERSISTENT FRAME. Never
 * keyed, never out-in-swapped», with `v-show` panes throughout.
 *
 * So a node count can never answer «is the wizard done». It used to, and that
 * one line failed 13 e2e tests at once: the game had booted (the snapshots show
 * a live hand dock and a full board) while the specs read a parked frame as a
 * running wizard. `console-planet-focus` was fail-by-design — `startSceneVisible`
 * is `startSceneMounted && !placementActive` (`ConsoleShell.vue:2393`), so during
 * a board placement the scene is GUARANTEED mounted-and-hidden, which is exactly
 * when that spec asserted a count of zero.
 *
 * `checkVisibility` (not `.isVisible()`) because the scene yields by opacity as
 * well as by `display` — the same predicate `visibleSurfaces()` uses, so the two
 * diagnostics can never disagree.
 */
export async function startSceneGone(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const el = document.querySelector('.con-start');
    return el === null ||
      !(el as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true});
  }).catch(() => false);
}

/**
 * Wait until presses ACT: the status rail's inner drops `--held` when the
 * deal cinematic ends. A press SKIPS that cinematic, so this nudges while it
 * waits instead of staring at a budget that a loaded machine will blow.
 */
export async function waitPressable(page: Page, maxMs = 20_000): Promise<void> {
  const ready = page.locator('.con-start__status-inner:not(.con-start__status-inner--held)');
  const started = Date.now();
  for (let i = 0; Date.now() - started < maxMs; i++) {
    if (await ready.count() > 0) {
      return;
    }
    // THE NUDGE IS AN «A», AND ON THE SUMMARY «A» IS SUBMIT. The press exists
    // to skip a cinematic that is holding the rail — but the summary's OWN
    // arrival cinematic holds it too, so a nudge fired there submits the very
    // screen the caller was waiting to see. That is not theoretical: it is the
    // «the wizard is BEHIND us» escape in `walkToSummary`, and it is what made
    // `console-start-summary-fit` flaky at 4K, where the arrival is slow enough
    // for the nudge to land inside it. Callers that WANT the summary sent have
    // `submitSummary`; nothing here may send it on their behalf.
    if (i % 4 === 3 && !(await summaryVisible(page))) {
      // …AND ON A PICK STEP «A» IS A TOGGLE: a nudge that lands once the deal has let go picks the focused card
      // (CI 2026-10-30: «picked at start [Loan]» filled a prelude slot nobody asked for). A pick the nudge made is
      // taken back at once — the caller then sees the step exactly as it was dealt.
      const before = await pickedCards(page);
      await page.keyboard.press('Enter'); // skip the cinematic
      let added: Array<string> = [];
      for (const pollStarted = Date.now(); added.length === 0 && Date.now() - pollStarted < 600;) {
        await pollPause(page, 150);
        added = (await pickedCards(page)).filter((c) => !before.includes(c));
      }
      if (added.length > 0 && await focusedCard(page) === added[0]) {
        await page.keyboard.press('Enter');
        await pickCleared(page, added[0]);
      }
      continue;
    }
    await pollPause(page, 400);
  }
}

/**
 * Move the focus onto `card` (an English `CardName`) and report whether it
 * got there. Never presses A.
 *
 * Two things this has to survive, both of which shipped as flakes:
 *
 * ⚠️ **«ОПЛАТИТЬ» CAN OWN THE RING.** The purchase item is a queue element
 * too, and while it holds the cursor `focusedCard()` reads '' for every hop —
 * the walk can then only run out of hops and report «the card is not there»
 * about a card plainly standing in the queue. Resolve it first.
 *
 * ⚠️ **THE DEPLOYMENT QUEUE CLAMPS AT BOTH ENDS** — it deliberately does not
 * wrap (the wizard's card row does). A one-way walk therefore parks against
 * the wall and never reaches a card on the other side, so a hop that moves
 * NOTHING turns the walk around. (`console-prelude-burn-gate` carried its own
 * copy of this walker for exactly that reason; the copy then missed the
 * purchase case and failed on CI. One primitive, both lessons.)
 */
export async function focusCard(page: Page, card: string, maxMoves = 14): Promise<boolean> {
  await yieldToPurchase(page);
  return walkFocusUntil(page, async () => await focusedCard(page) === card,
    () => focusedCard(page), maxMoves);
}

/**
 * WALK THE CURSOR UNTIL `hit()` HOLDS, TURNING AROUND AT A WALL.
 *
 * ⚠️ EVERY RING THESE DRIVERS WALK CLAMPS SOMEWHERE — the deployment queue by
 * design, and the hand album at the edges of a single page — so «press
 * ArrowRight N times and hope» parks against the wall and never reaches
 * anything on the other side. It fails SILENTLY (the walk simply runs out of
 * hops), and the caller then presses A on whatever it was already sitting on:
 * the queue reported «the prelude is not there» about a visible prelude, and
 * `waitForBoardHome` hammered A into «✕ Нельзя разыграть» for 420 s while two
 * playable cards sat one hop to the left.
 *
 * `where()` is the CURRENT position as a string — a hop that does not change
 * it is a wall, and the walk reverses. Three call sites, one rule.
 */
export async function walkFocusUntil(
  page: Page,
  hit: () => Promise<boolean>,
  where: () => Promise<string>,
  maxMoves = 14,
  settleMs = 260): Promise<boolean> {
  let dir: 'ArrowRight' | 'ArrowLeft' = 'ArrowRight';
  for (let i = 0; i < maxMoves; i++) {
    if (await hit()) {
      return true;
    }
    const at = await where();
    // The witness gets the WHOLE window to move before «no move» is believed: the adaptive press returns
    // the moment the console is quiet, and the rail's name lands a beat after the cursor — read at once it
    // said «wall», the walk turned around, and a two-press walk became →←→←→→ (the press trace, 2026-10-21).
    await seenBeforeLeft(page);
    const deadline = Date.now() + settleMs;
    await press(page, dir, settleMs);
    let now = await where();
    while (now === at && Date.now() < deadline) {
      await pollPause(page, 25);
      now = await where();
    }
    if (now === at) {
      dir = dir === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
    }
  }
  return await hit();
}

/**
 * Pick `cards` (English `CardName`s) on the CURRENT step. Returns the names
 * it actually picked, so a spec asserts exactly what it needs — and reads
 * what was offered when the deal didn't contain it.
 *
 * `exclusive`: the step must end holding THESE cards and nothing else — a card
 * picked that is not one of them is UNPICKED on the way (A is a toggle). A step
 * with a pick LIMIT refuses the subject while a stray holds a place, and a stray
 * is one swallowed-then-replayed press away (the final functional run of
 * 2026-10-22: «Metal-Rich Asteroid» picked before the walk began, «2 / 2», and
 * «Business Empire» refused on three visits — console-prelude-burn-gate).
 */
// The budget must cover ~2.5 PASSES of the ring, and the prelude step deals
// up to TEN candidates (measured by the shortfall trail, 2026-09-09) — 20
// moves died at exactly 1.8 passes with one swallowed press in the ledger.
export async function pickCards(page: Page, cards: ReadonlyArray<string>, maxMoves = 34,
  opts: {exclusive?: boolean} = {}): Promise<Array<string>> {
  await waitStepDealSettled(page);

  const hit = new Set<string>();
  const strays = new Set<string>();
  const pickedAtStart = await pickedCards(page);
  // Done = every subject verified, and (exclusive) no other card left holding a place.
  const done = async () => hit.size >= cards.length &&
    (opts.exclusive !== true || (await pickedCards(page)).every((c) => cards.includes(c)));
  // THE RING CLAMPS (ConsoleStartScene.onNav: Math.min/max, no wrap), so a
  // one-way walk visits each card EXACTLY ONCE and the lap-based self-heal
  // below is vacuous — one swallowed press on a loaded runner and the card is
  // unreachable for the rest of the budget (the 2026-09-09 CI flake: 18 s of
  // grinding the right wall, «Double Down» never revisited). Same law as
  // walkFocusUntil: when a hop moves nothing, TURN AROUND — that is what makes
  // laps, and laps are what make the retry-next-lap comment true.
  let arrow: 'ArrowRight' | 'ArrowLeft' = 'ArrowRight';
  let prevFocused = '';
  let stuck = 0;
  // A STEP AT ITS LIMIT REFUSES THE SUBJECT, and a non-exclusive caller then had no way out (CI 2026-10-30,
  // `console-start-placement`: «picked at start [Loan]» — `waitPressable`'s cinematic nudge is an A, and on a pick
  // step it lands on the focused card — so Great Aquifer filled the second prelude slot and A on Donation was
  // refused three times a lap until the budget ran out). A subject that refuses every retry while a card the caller
  // did NOT ask for holds a place is that case: from then on the walk takes strays back as `exclusive` does. Never
  // before — a caller that keeps an extra card on purpose keeps it whenever its subjects fit beside it.
  let takeBackStrays = opts.exclusive === true;
  const trail: Array<string> = [];
  for (let i = 0; i < maxMoves && !(await done()); i++) {
    const focused = await focusedCard(page);
    trail.push(focused === '' ? '·' : focused);
    // ⚠ A WALL and a SWALLOWED ARROW are indistinguishable for ONE lap — both
    // read «focus did not move». Flipping on the first no-move turned every
    // swallowed press (an arriving pick flight absorbs input exactly then)
    // into a FALSE WALL: under worker-load the walk ping-ponged mid-ring and
    // never reached the far side (measured, 2026-09-09). A real wall REPEATS,
    // a swallow is transient — so the flip needs TWO consecutive no-moves,
    // which costs one extra lap per true bounce and makes a false flip need
    // two swallows in a row.
    if (focused !== '' && focused === prevFocused) {
      stuck++;
      if (stuck >= 2) {
        arrow = arrow === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
        stuck = 0;
      }
    } else {
      stuck = 0;
    }
    prevFocused = focused;
    if (takeBackStrays && focused !== '' && !cards.includes(focused) && (await pickedCards(page)).includes(focused)) {
      // A STRAY holds a place: take it back (verified, the same retry-in-place as a pick).
      strays.add(focused);
      for (let attempt = 0; attempt < 3; attempt++) {
        await press(page, 'Enter', 520);
        if (await pickCleared(page, focused)) {
          break;
        }
      }
    } else if (cards.includes(focused) && !hit.has(focused)) {
      // ACT → VERIFY, never «pressed = picked». This is rule 4 of this very
      // file — a press is SWALLOWED by design often enough (an arriving card,
      // a commit gate, a step that has just changed) — and this function was
      // the one place that broke it: it recorded the INTENT. A spec then
      // asserted on a deal it never took, and the failure surfaced two screens
      // later as «the card must still be queued», naming the wrong thing.
      //
      // ONE PRESS PER LAP, and the «already picked» test FIRST: A is a TOGGLE,
      // so a second press inside the same lap would UNDO a pick that merely
      // confirmed slower than the poll waited. The walk comes back round, so a
      // swallowed press is retried on the next lap — the self-healing lives
      // HERE, in the primitive. It used to live in the caller's luck: the old
      // blind version returned success, the step stayed unsatisfied, and
      // `walkToSummary`'s outer loop happened to re-enter the same step and
      // pick the card properly. A spec asserting INSIDE its `onStep` hook does
      // not get that second chance.
      if ((await pickedCards(page)).includes(focused)) {
        hit.add(focused);
      } else {
        // RETRY IN PLACE, up to three presses: the likeliest swallow window is
        // the pick FLIGHT of the card taken one lap earlier (the trail showed
        // the miss landing on the NEXT card over), and healing it here costs
        // one settle — relying on the return pass costs half the ring and a
        // second exposure to the same window.
        for (let attempt = 0; attempt < 3 && !hit.has(focused); attempt++) {
          await press(page, 'Enter', 520);
          if (await pickRegistered(page, focused)) {
            hit.add(focused);
          }
        }
        if (hit.has(focused)) {
          stuck = 0;
        } else if (!takeBackStrays && (await pickedCards(page)).some((c) => !cards.includes(c))) {
          takeBackStrays = true;
          trail.push(`[refused ${focused} — taking strays back]`);
        }
      }
    }
    if (!(await done())) {
      await press(page, arrow, 280);
    }
  }
  if (hit.size < cards.length) {
    // The trail is the diagnosis: it shows every stop the walk made, so the
    // next CI shortfall names WHERE the subject card was lost, not just THAT —
    // and what the step already held when the walk began.
    console.log(`[pickCards] shortfall: wanted [${cards.join(', ')}], got [${[...hit].join(', ')}], ` +
      `picked at start [${pickedAtStart.join(', ')}], now [${(await pickedCards(page)).join(', ')}], ` +
      `strays taken back [${[...strays].join(', ')}], walk: ${trail.join(' → ')}`);
  } else if (strays.size > 0 || pickedAtStart.some((c) => !cards.includes(c))) {
    console.log(`[pickCards] the step held [${pickedAtStart.join(', ')}] before the walk; strays taken back: [${[...strays].join(', ')}]`);
  }
  return [...hit];
}

/**
 * The step's deal is ON SCREEN and has stopped moving.
 *
 * Two structural facts. Only the LIVE pane carries `data-zoom-slot`
 * (`ConsoleStartScene.vue:123`), so before it is live every focus probe reads
 * '' and a walk spends its whole move budget going nowhere — which is exactly
 * how a deal that DID contain the subject card was reported as one that did
 * not. And a card still ARRIVING wears `con-deal-hold`: it is being drawn by a
 * flying proxy, and an A aimed at it is the press this driver documents as
 * swallowed by design.
 *
 * Bounded, and never an assertion: whatever the walk then finds is what gets
 * returned, and the caller is the one that reports it.
 */
export async function waitStepDealSettled(page: Page, maxMs = 15_000): Promise<void> {
  // THE DEAL ARMS A BEAT AFTER THE PANE SWAP (`prepareDeal` → a 260 ms timer, then the launch): a read taken in that
  // gap sees no hold and no pending cursor and reports a settled deal that has not started — the next press is then
  // the cinematic's SKIP (2026-11-09, the «Тендеры» start walk: LT and RT swallowed on every first-visit step). Two
  // calm reads a beat apart, or the budget.
  const deadline = Date.now() + maxMs;
  const calmNow = () => page.evaluate(() =>
    document.querySelector('.con-cards__slot--focused[data-zoom-slot]') !== null &&
    document.querySelectorAll('.con-cards__slot[data-zoom-slot].con-deal-hold').length === 0 &&
    document.querySelector('[data-cursor-pending]') === null).catch(() => false);
  let calm = 0;
  while (Date.now() < deadline && calm < 2) {
    calm = (await calmNow()) ? calm + 1 : 0;
    await pollPause(page, 350);
  }
}

/**
 * Did the STEP register the pick? Polled, because the answer arrives with the
 * step's own render — and bounded, because the caller must be free to come
 * round and try again rather than press twice into the same lap.
 */
/** A card's pick has been taken back on the CURRENT step (the toggle's other half). */
async function pickCleared(page: Page, card: string, maxMs = 1_800): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < maxMs) {
    if (!(await pickedCards(page)).includes(card)) {
      return true;
    }
    await pollPause(page, 150);
  }
  return false;
}

async function pickRegistered(page: Page, card: string, maxMs = 1_800): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < maxMs) {
    if ((await pickedCards(page)).includes(card)) {
      return true;
    }
    await pollPause(page, 150);
  }
  return false;
}

/** What the CURRENT step is offering (English `CardName`s) — for a failure
 *  message that names the deal instead of "not found". */
export async function offeredCards(page: Page): Promise<Array<string>> {
  return page.evaluate(() => Array.from(
    document.querySelectorAll('.con-start__steppane:not([style*="display: none"]) [data-step-slot]'))
    .map((el) => (el.getAttribute('data-step-slot') ?? '').split('|')[1] ?? '')
    .filter((n) => n !== ''));
}

/** How many cards the CURRENT step has picked (the slots say so). */
export async function pickedCards(page: Page): Promise<Array<string>> {
  return page.evaluate(() => Array.from(
    document.querySelectorAll('.con-cards__slot--picked[data-zoom-slot]'))
    .map((el) => el.getAttribute('data-zoom-slot') ?? '')
    .filter((n) => n !== ''));
}

/**
 * Fill the step up to `total` picks with whatever is still unpicked. Use it
 * AFTER picking the cards the spec actually needs: a step with a pick LIMIT
 * (two preludes) silently refuses further picks, so the subject card must be
 * picked first and the filler second — the reverse burns the limit on cards
 * nobody asked for (that is exactly how this spec used to lose its prelude).
 */
export async function fillPicks(page: Page, total: number, maxMoves = 20): Promise<Array<string>> {
  // Same wall law as pickCards: the row CLAMPS, so the walk BOUNCES — a hop
  // that moved nothing flips the direction, and a press swallowed on the way
  // out is retried on the way back.
  let arrow: 'ArrowRight' | 'ArrowLeft' = 'ArrowRight';
  let prevFocused = '';
  let stuck = 0;
  for (let i = 0; i < maxMoves && (await pickedCards(page)).length < total; i++) {
    const focused = await focusedCard(page);
    // Two-strike flip — see pickCards: one no-move can be a swallowed press.
    if (focused !== '' && focused === prevFocused) {
      stuck++;
      if (stuck >= 2) {
        arrow = arrow === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
        stuck = 0;
      }
    } else {
      stuck = 0;
    }
    prevFocused = focused;
    const picked = await pickedCards(page);
    if (focused !== '' && !picked.includes(focused)) {
      await press(page, 'Enter', 500);
    }
    if ((await pickedCards(page)).length < total) {
      await press(page, arrow, 280);
    }
  }
  return pickedCards(page);
}

export type StepKind = 'corporation' | 'prelude' | 'project' | 'other';

/** Classify the live step from the breadcrumb subject (RU labels). */
export function stepKind(subject: string): StepKind {
  if (/корпорац|директор/.test(subject)) {
    return 'corporation';
  }
  if (/пролог/.test(subject)) {
    return 'prelude';
  }
  if (/проект/.test(subject)) {
    return 'project';
  }
  return 'other';
}

export type WalkOptions = {
  /**
   * Per-step hook: pick what this spec needs and return. The default picks
   * ONE corporation and nothing else — the cheapest game that starts.
   * Advancing is the driver's job; a hook must not press RT itself.
   */
  onStep?: (page: Page, kind: StepKind) => Promise<void>,
  /** Rounds budget (a step = one round). */
  maxSteps?: number,
};

/**
 * The DEPLOYMENT owns the screen: the wizard is behind us and the start is
 * now playing the cards it dealt. Its own two items ARE the marker — a queue
 * card (`[data-queue-slot]`) or the purchase block (`.con-start__buy`).
 *
 * Needed because the phases SHARE their vocabulary: the deployment's crumb
 * still reads «Проекты › Покупка», so `stepKind` keeps answering `project`
 * long after the last step pane is gone. A hook that trusts that word alone
 * asks an empty screen what it is offering and reports «the deal did not
 * contain X» about a card the player has already bought.
 */
export async function deploymentActive(page: Page): Promise<boolean> {
  return (await page.locator('.con-start__queue [data-queue-slot], .con-start__buy').count()) > 0;
}

/**
 * Walk the setup wizard to the SUMMARY. Adaptive: it reads the live step
 * every round instead of replaying a fixed key script, so a new step (or a
 * different step order) changes nothing here.
 */
export async function walkToSummary(page: Page, opts: WalkOptions = {}): Promise<void> {
  await page.waitForSelector('.con-start__frame', {timeout: 45_000});
  await page.waitForSelector('.con-load', {state: 'detached', timeout: 45_000}).catch(() => {});
  const onStep = opts.onStep ?? (async (p: Page, kind: StepKind) => {
    if (kind === 'corporation') {
      await press(p, 'Enter', 600);
    }
  });
  for (let round = 0; round < (opts.maxSteps ?? 12); round++) {
    if (await summaryVisible(page)) {
      return;
    }
    // The wizard is BEHIND us: on a slow profile an advance press can land on
    // the just-arrived summary and submit it (the same A) — and `waitPressable`
    // nudges with that same A while the summary's own arrival cinematic holds
    // the rail, so this is routine rather than rare. The next thing on screen
    // is then already the DEPLOYMENT (its queue / purchase block), or a hosted
    // SelectColony step (`.con-colonies` inside the start). Not an error:
    // bootToBoard's later stages drive the deployment home.
    if (await page.locator('.con-colonies').count() > 0 || await deploymentActive(page)) {
      return;
    }
    await waitPressable(page);
    // The step's subject AT REST (the crumb republishes a frame after the pane swaps) — two equal reads a poll apart,
    // never a guessed 300 ms.
    const kind = stepKind(await subjectAtRest(page));
    await onStep(page, kind);
    await press(page, 'Period', 1400); // RT — advance with the physical collect
    // Let the step actually change before looking again.
    for (let w = 0; w < 16 && !(await summaryVisible(page)) && stepKind(await stepSubject(page)) === kind; w++) {
      await pollPause(page, 250);
    }
  }
  // The same «the wizard is BEHIND us» escape, one stage further out: on a 4K
  // viewport under a loaded parallel run the whole start can go by inside the
  // round budget (every nudge is an A, and A submits the summary AND plays the
  // deployment queue), leaving the shell on a plain screen — a standalone hand,
  // say. The start workspace is UNMOUNTED by then, so this is not a stall; the
  // later stages own it (`waitForBoardHome` closes a standalone hand and drives
  // whatever else is standing). Failing here would blame the wizard for a game
  // that has already started. PAINT, never the count — `startSceneGone`.
  //
  // Deliberately only in the FINAL verdict, never as a loop early-return: the
  // scene fades IN, so a mid-transition frame reads as "gone" and would abort
  // the walk on its very first round.
  expect(await summaryVisible(page) || await page.locator('.con-colonies').count() > 0 ||
    await deploymentActive(page) || await startSceneGone(page),
  `the wizard reached its summary — still showing ${JSON.stringify(await visibleSurfaces(page))}`).toBeTruthy();
}

/**
 * Submit the summary. A zero-projects buy ARMS an amber warning first and
 * only the second A submits, so this is press-verify-retry: it presses until
 * the surface actually reacts, never a fixed number of blind presses (a
 * press that lands inside the summary's reveal convoy is absorbed by the
 * flow gate BY DESIGN — the double-submit guard).
 */
export async function submitSummary(page: Page, maxMs = 60_000): Promise<void> {
  const warn = page.locator('.con-start__skipwarn');
  // ACCEPTED means one of TWO honest outcomes: the deployment took the screen
  // (solo / everyone ready), or the summary STAYS in its waiting state
  // because the table is still confirming — the multiplayer hand-over is
  // simultaneous by design, so «the summary disappeared» is not the contract.
  //
  // ⚠️ IT ALSO MEANS «THE DEPLOYMENT ALREADY HAS THE SCREEN». Leaving that out
  // cost three specs: this loop nudges, and once the wizard had handed over
  // while the parked summary pane was still reported visible for a beat, every
  // further Enter LANDED ON THE DEPLOYMENT QUEUE AND PLAYED A PRELUDE. The
  // symptom was «the OTHER prelude must still be queued — expected Donation,
  // got Great Aquifer»: a spec blamed for a card the driver played behind it.
  // The previous version capped itself at 6 presses, which merely BOUNDED that
  // damage rather than preventing it.
  const accepted = async (): Promise<boolean> =>
    !(await summaryVisible(page)) || await awaitingOthers(page) ||
    await deploymentActive(page) || await startSceneGone(page);

  // KEEP NUDGING WHILE WAITING — but only while the summary is genuinely still
  // the surface in front of us. A press absorbed by the flow gate leaves
  // nothing to wait FOR, so a passive wait after a fixed press budget could
  // only ever time out; that is what failed `console-blue-action-purchase ·
  // tv4k` inside the BOOT, several screens before its actual subject. Same
  // «nudge, don't stare» discipline as `waitPressable` — bounded by the state
  // check above, never by a press count.
  const started = Date.now();
  while (Date.now() - started < maxMs) {
    if (await accepted()) {
      return;
    }
    await press(page, 'Enter', 900);
    if (await accepted()) {
      return; // the press landed — never send the confirmation into what follows
    }
    if (await warn.count() > 0) {
      await press(page, 'Enter', 1400); // the zero-buy confirmation press
    }
  }
  expect(await accepted(),
    `the summary was never accepted — still showing ${JSON.stringify(await visibleSurfaces(page))}`)
    .toBeTruthy();
}

/** The setup is SENT and the table is still confirming (the waiting summary). */
export async function awaitingOthers(page: Page): Promise<boolean> {
  return page.locator('.con-start__await').isVisible().catch(() => false);
}

/**
 * The DEPLOYMENT queue: play the cards the start dealt. `first` (name
 * synonyms) is focused and played FIRST when given — a spec that needs a
 * specific card's effect drives it that way; everything else is played in
 * whatever order the queue offers.
 *
 * Stops when the start workspace releases (the board takes over) or the
 * budget runs out; a reveal opened by a play is taken along the way, so the
 * queue can always continue.
 */
export async function playStartQueue(page: Page, opts: {first?: string, plays?: number} = {}): Promise<void> {
  await page.waitForSelector('.con-start__queue [data-queue-slot], .con-start', {timeout: 30_000}).catch(() => {});
  if (opts.first !== undefined) {
    await playQueueUntil(page, opts.first);
    await playQueueCard(page, opts.first);
  }
  for (let i = 0; i < (opts.plays ?? 8); i++) {
    if (await startSceneGone(page)) {
      return;
    }
    if (await page.locator('.con-reveal').count() > 0) {
      await takeRevealCards(page);
      continue;
    }
    if (await buyFocused(page)) {
      await payStartPurchase(page);
      continue;
    }
    const queue = await queueCards(page);
    if (queue.length === 0) {
      // The purchase block is a queue ITEM too — pay it, or the deployment
      // never finishes and every later assertion blames the wrong screen.
      if (await payStartPurchase(page)) {
        continue;
      }
      await pollPause(page, 800);
      continue;
    }
    // ACT → VERIFY → RETRY per card (playQueueCard) — never a blind press:
    // the queue absorbs presses while it commits, and a lost play used to
    // strand the whole boot in the ceremony.
    const target = await focusedCard(page) === '' ? queue[0] : await focusedCard(page);
    await playQueueCard(page, target);
  }
}

/** What the deployment queue still holds (English `CardName`s). */
export async function queueCards(page: Page): Promise<Array<string>> {
  return page.evaluate(() => Array.from(document.querySelectorAll('.con-start__queue [data-queue-slot]'))
    .map((el) => el.getAttribute('data-queue-slot') ?? '')
    .filter((n) => n !== ''));
}

/**
 * Wait until the deployment queue is IDLE and takes presses: cards are
 * standing, no played card's TRANSACTION stands, no flight / arrival is in the
 * air, the status rail is released. Anything driving the queue must wait for
 * this — presses during a flight are absorbed by design, so a blind key script
 * silently loses moves.
 */
export async function waitQueueIdle(page: Page, maxMs = 25_000): Promise<void> {
  const started = Date.now();
  let idleReads = 0;
  while (Date.now() - started < maxMs) {
    // (The reading is ONE function the page runs and a client spec runs against the scene it mounts — `startQueueBusy`:
    // a played card's transaction that stands is the queue still working, never only its picture in the air.)
    const busy = await page.evaluate(startQueueBusy);
    // The queue's items are the CARDS *and* the purchase block — a
    // deployment whose only remaining item is «ОПЛАТИТЬ» is idle, not empty.
    const items = (await queueCards(page)).length + (await page.locator('.con-start__buy').count());
    // IDLE is a STATE that HOLDS — two consecutive idle reads a poll apart (a deck-draw scene arms a beat after the
    // play it belongs to, so one idle read can fall into that gap; a fixed 400 ms after the first read stood here).
    idleReads = !busy && items > 0 ? idleReads + 1 : 0;
    if (idleReads >= 2) {
      return;
    }
    await pollPause(page, 300);
  }
}

/**
 * Pay for the bought projects — the deployment's OWN queue item («ОПЛАТИТЬ»),
 * which is not a card slot and therefore invisible to `queueCards`. Returns
 * false when there is nothing to pay. Act → verify → retry, like every other
 * press here.
 */
export async function payStartPurchase(page: Page): Promise<boolean> {
  const buy = page.locator('.con-start__buy');
  if (await buy.count() === 0) {
    return false;
  }
  await waitQueueIdle(page);
  for (let attempt = 0; attempt < 4 && await buy.count() > 0; attempt++) {
    // Already focused (the queue puts the purchase in the ring as it drains)
    // → just confirm; otherwise walk onto it first.
    for (let hop = 0; hop < 8 && await page.locator('.con-start__buy--focused').count() === 0; hop++) {
      await press(page, 'ArrowRight', 260);
    }
    await press(page, 'Enter', 1800);
    await waitQueueIdle(page);
  }
  return await buy.count() === 0;
}

/** The purchase item currently owns the focus ring (A means «оплатить»). */
export async function buyFocused(page: Page): Promise<boolean> {
  return (await page.locator('.con-start__buy--focused').count()) > 0;
}

/**
 * FOLLOW THE SURFACE BEFORE WALKING THE RING (driver law 6, as a primitive).
 *
 * The purchase item is a queue element too, and while it owns the ring A
 * means «оплатить» and the ring does NOT walk back onto the cards. Every
 * card-walk therefore reads `focusedCard() === ''` for each of its hops and
 * can only run out of hops — `focusCard` then reports «the card is not
 * there» about a card that is plainly standing in the queue.
 *
 * `playQueueCard` has always resolved this; `playQueueUntil` did not, and the
 * whole difference was which element the queue happened to hand the ring to
 * as it drained — i.e. a coin flip per run. It is one step, so it lives in
 * one place and both callers take it.
 */
export async function yieldToPurchase(page: Page): Promise<boolean> {
  if (!await buyFocused(page)) {
    return false;
  }
  await payStartPurchase(page);
  await waitQueueIdle(page);
  return true;
}

/**
 * Play the deployment queue down to `target` (an English `CardName`) so the
 * spec can play THAT card itself and own the scene it fires. Everything else
 * in the queue is played first, one card per idle window — the corporation
 * gates the preludes by the rules, so "play the rest, then the subject" is
 * the only order that holds without encoding that gate here.
 *
 * Returns false when the target never appeared in the queue (a deal that
 * didn't contain it) — the caller reports it with the real queue contents.
 */
export async function playQueueUntil(page: Page, target: string, maxPlays = 6): Promise<boolean> {
  for (let i = 0; i < maxPlays; i++) {
    await waitQueueIdle(page);
    // The ring lands on «ОПЛАТИТЬ» as the queue drains — resolve it before
    // trying to walk onto a card, or every hop below reads ''.
    await yieldToPurchase(page);
    const queue = await queueCards(page);
    if (!queue.includes(target)) {
      return false;
    }
    if (queue.length === 1) {
      return await focusCard(page, target);
    }
    // Focus anything that is NOT the target and play it.
    let moved = false;
    for (let hop = 0; hop < queue.length + 2; hop++) {
      const focused = await focusedCard(page);
      if (focused !== target && focused !== '') {
        moved = true;
        break;
      }
      await press(page, 'ArrowRight', 260);
    }
    if (!moved) {
      return await focusCard(page, target);
    }
    // ACT → VERIFY → RETRY. A play press is ABSORBED BY DESIGN while the
    // scene is committing (the double-submit guard, an arriving card, a hero
    // still resolving), so "one press = one play" is a lie a test must not
    // tell itself: press until the queue actually shrinks.
    for (let attempt = 0; attempt < 4 && (await queueCards(page)).length === queue.length; attempt++) {
      await press(page, 'Enter', 1600);
      if (await page.locator('.con-reveal').count() > 0) {
        await takeRevealCards(page);
      }
      await waitQueueIdle(page);
    }
    // …AND THE DRAIN HAS TO BE REPEATED OUTSIDE THAT LOOP, because the loop
    // exits on the SHRINK: a card that both left the queue AND raised a scene
    // of its own leaves its reveal standing for the next press to walk into.
    // That is the ordinary case, not an edge one — a corporation with a
    // triggered draw (Point Luna, on its own Earth tag) fires one every time
    // it is dealt, and which corporation is dealt is NOT reproducible
    // (`seed` is ignored by ApiCreateGame — see .claude/rules/tests.md).
    if (await page.locator('.con-reveal').count() > 0) {
      await takeRevealCards(page);
      await waitQueueIdle(page);
    }
  }
  await waitQueueIdle(page);
  return await focusCard(page, target);
}

/**
 * Play the queue card `card` and confirm it actually left — the press that
 * fires a scene must be OWNED by the spec, and a swallowed press (the
 * commit guard) must not read as "the scene never happened". Polls fast
 * (~100 ms) so a spec can still observe the scene from its first frames.
 *
 * ⚠️ A SCENE STANDING BEFORE THE PRESS IS NOT EVIDENCE OF THE PRESS. A reveal
 * left by an EARLIER card owns A — so it swallows the press — and it also
 * satisfies the `sceneUp` test below, which means this function would report
 * a play that never happened and the caller would then measure the previous
 * card's scene as if it were its own. That is exactly how `console-deck-draw`
 * failed on CI and passed on the retry: whenever the (unseeded) deal handed
 * the player Point Luna, playing the corporation fired its triggered draw,
 * and the spec's «the modal is WITHHELD while the scene plays» assertion was
 * reading Point Luna's assembled reveal. Clear it first — follow the surface.
 */
export async function playQueueCard(page: Page, card: string, maxPresses = 4): Promise<boolean> {
  await waitQueueIdle(page);
  if (await page.locator('.con-reveal').count() > 0) {
    await takeRevealCards(page);
    await waitQueueIdle(page);
  }
  if (!await focusCard(page, card)) {
    // FOLLOW THE SURFACE, never fight it (see `yieldToPurchase`): insisting
    // on a card while the purchase owns the ring is what deadlocked the boot.
    if (!await yieldToPurchase(page) || !await focusCard(page, card)) {
      return false;
    }
  }
  for (let i = 0; i < maxPresses; i++) {
    await page.keyboard.press('Enter');
    for (let w = 0; w < 12; w++) {
      await pollPause(page, 100);
      const gone = !(await queueCards(page)).includes(card);
      const sceneUp = await page.locator('.con-deckdraw, .con-reveal, .con-played-hero__proxy').count() > 0;
      if (gone || sceneUp) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Force the historical SINGLE-PRESS placement commit for a spec whose
 * subject is a landing scene / a timing measurement, not the confirm flow
 * (the two-phase confirm is the product default and has its own spec).
 * Must run BEFORE the boot navigation — the flow reads the stored
 * preference at module load.
 */
export async function forceSwiftPlacement(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('tm_place_confirm', '0');
    } catch (err) {
      // storage unavailable — the spec will drive the default flow instead
    }
  });
}

/**
 * Play EVERY seat's card reactions on this page («Графика › Срабатывания эффектов: Все игроки») — a spec whose
 * subject is a RIVAL's reactor rising on the viewer's screen. The product default plays only the reactions that
 * reach the viewer (`cardReactionScope.ts`). Must run BEFORE the boot navigation — the scope is read at module load.
 */
export async function showAllCardReactions(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('tm_card_reactions', 'all');
    } catch (err) {
      // storage unavailable — the spec will see the default scope instead
    }
  });
}

/**
 * Place a pending tile: the seeded cursor is often on a LEGAL cell, but not
 * always («Нельзя разместить здесь» — the panel says so and A is refused),
 * so this walks the board until a press actually resolves the placement.
 * Returns false when there is nothing to place.
 *
 * TWO-PHASE CONFIRM (the console default): the first Enter LOCKS the cell,
 * the second — after the lock's minimum dwell — commits. The pair below
 * drives BOTH modes: in single-press mode the first Enter already commits
 * and the second lands after `placementActive` fell (a no-op board press).
 */
/** The id of the question the server asks right now (the transport's own — `__conReady`), where the probe stands. */
function standingPromptId(page: Page): Promise<number | undefined> {
  return page.evaluate(() =>
    (window as unknown as {__conReady?: () => {transport?: {promptId?: number}}}).__conReady?.()?.transport?.promptId).catch(() => undefined);
}

export async function placeTile(page: Page, maxTries = 24): Promise<boolean> {
  const kicker = page.locator('.con-context__task-kicker');
  if (await kicker.count() === 0) {
    return false;
  }
  // «RESOLVED» IS THE SERVER'S QUESTION MOVING ON — never only «the kicker is gone». A placement that CHAINS (two
  // oceans of one card, a tile and then its bonus tile) hands the panel straight to the next placement: the kicker is
  // absent only for the length of the landing scene, and a press that waits out that scene (the harness's `press`
  // waits for the motion it started; so does any press on a slow frame) comes back to a kicker standing again — the
  // NEXT question's. Read as «not resolved», the loop walked on and placed the second tile too
  // (`console-staged-play` D2: «the second (live) placement never took the board»). The prompt's own id says which
  // question stands; a refresh of the same placement keeps it.
  const asked = await standingPromptId(page);
  const resolved = async (): Promise<boolean> => await kicker.count() === 0 || (asked !== undefined && await standingPromptId(page) !== asked);
  const dirs = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowUp'];
  for (let i = 0; i < maxTries && !await resolved(); i++) {
    const lockedAt = Date.now();
    await press(page, 'Enter', 600); // lock (or the whole commit in swift mode)
    if (await resolved()) {
      return true;
    }
    await lockedPlacementSeen(page, lockedAt); // the lock seen + the dwell passed — see commitFocusedSpace
    await press(page, 'Enter', 1100); // confirm — past the lock dwell
    if (await resolved()) {
      return true;
    }
    // Neither press resolved it — the cursor stands on an illegal cell (a
    // lock never engaged); walk one step and try again.
    await press(page, dirs[i % dirs.length], 350);
  }
  return resolved();
}

/**
 * PRESS UNTIL THE SCREEN AGREES — act → verify → retry, which is the shape
 * EVERY console press in this suite should have and roughly half of them did
 * not.
 *
 * A single blind press is not merely «sometimes slow»: this console has three
 * documented, DELIBERATE ways to swallow one, and each of them turns a blind
 * press into a 45 s timeout that reports the consequence instead of the cause.
 *  · **A visible toast overrides B, everywhere** (console-ui.md § mandatory
 *    gating) — the press closes the card and is consumed; the screen's own
 *    back is the NEXT B.
 *  · A decision surface RE-ARMS its submit on every response, so A landing in
 *    the arming window is dropped by design.
 *  · A cinematic hold absorbs input for its whole length, and holds are
 *    bounded but not instant.
 *
 * `done()` must be a POSITIVE, SPECIFIC witness («the draft workspace is on
 * screen»), never «something changed» — a false-positive witness is the other
 * half of this file's flake history.
 */
export async function pressUntil(
  page: Page,
  code: string,
  done: () => Promise<boolean>,
  opts: {tries?: number, settleMs?: number} = {},
): Promise<boolean> {
  const tries = opts.tries ?? 6;
  const settleMs = opts.settleMs ?? 800;
  if (await done()) {
    return true;
  }
  for (let i = 0; i < tries; i++) {
    // A RETRY IS A SECOND PRESS ON WHATEVER THE FIRST ONE OPENED (tests.md) — so the witness gets the WHOLE
    // window before another press: with the adaptive press returning early, the first pilot re-pressed
    // 50 times across 12 tests where the witness was simply a beat late (94 → 144 presses, all green by luck).
    await seenBeforeLeft(page);
    const deadline = Date.now() + settleMs;
    await press(page, code, settleMs);
    for (;;) {
      if (await done()) {
        return true;
      }
      if (Date.now() >= deadline) {
        break;
      }
      await pollPause(page, 50);
    }
  }
  return false;
}

/**
 * RELOAD THE CONSOLE AND WAIT FOR IT TO BE DRIVABLE — never a bare
 * `page.reload()`.
 *
 * ⚠️⚠️ A BARE RELOAD IS A KEY-SWALLOWING TRAP, and 32 of the suite's 35 reload
 * sites had it. `openConsole` already documents why: the session-wide GPU
 * warm-up paints the real console UNDERNEATH its veil, so `.con-root`, the live
 * hand dock and even the surface the spec is waiting for can all be visible
 * while `.boot-loader` still owns the top layer — and every key pressed in that
 * window is lost. It is not a hold anyone can see: the root classes, the
 * overlay stack and the command bar all read «ready» throughout.
 *
 * Measured on `console-composite-surfaces` after an injected-prompt reload: the
 * Venus panel was fully painted, its own verbs were on the bar, and TWO presses
 * ~1.2 s apart went nowhere — the spec then reported «the shared picker never
 * opened», which is the consequence three screens from the cause.
 *
 * Same order as {@link openConsole}, deliberately: shell → load → veil.
 */
export async function reloadConsole(page: Page): Promise<void> {
  await timed('reload', async () => {
    await page.reload();
    await page.waitForSelector('.con-start__frame, .con-root', {timeout: 90_000});
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 45_000}).catch(() => {});
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 150_000});
  });
}

/**
 * …AND THE SAME FOR A PAGE THAT IS NOT AN IN-GAME CONSOLE: the MAIN MENU
 * (`.cm-menu`) and the CAMPAIGN MAP (`.cmap`).
 *
 * They share the boot veil — and therefore the key-swallowing window — but they
 * have no `.con-root` at all, so {@link reloadConsole} would sit out its whole
 * 90 s budget waiting for a root that is never coming (measured: it blew a
 * 30 s test budget on the campaign map's chronicle reload).
 */
export async function reloadMenu(page: Page): Promise<void> {
  await timed('reload', async () => {
    await page.reload();
    await page.waitForSelector('.cm-menu, .cmap', {timeout: 60_000});
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => {});
  });
}

/**
 * …AND FOR A WALK THAT GOES WHERE IT LIKES: a random player finishes the game, presses «Main menu» on its results and walks on over the menu, the
 * creator, the campaigns. A page outside a game has no console to wait for; whatever screen it is, it stands when the boot veil has gone (#539).
 */
export async function reloadWhereItStands(page: Page): Promise<void> {
  if (new URL(page.url()).pathname.endsWith('/player')) {
    await reloadConsole(page);
    return;
  }
  await timed('reload', async () => {
    await page.reload();
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000});
  });
}

/** {@link pressUntil} with the overwhelmingly common witness: a selector. */
export async function pressUntilVisible(
  page: Page,
  code: string,
  selector: string,
  opts: {tries?: number, settleMs?: number} = {},
): Promise<boolean> {
  return pressUntil(page, code, async () => await page.locator(selector).count() > 0, opts);
}

/** {@link pressUntil} with the other common witness: a selector that must go. */
export async function pressUntilGone(
  page: Page,
  code: string,
  selector: string,
  opts: {tries?: number, settleMs?: number} = {},
): Promise<boolean> {
  return pressUntil(page, code, async () => await page.locator(selector).count() === 0, opts);
}

/**
 * TAKE ONE CARD OF THE STANDING DRAWN REVEAL — act → verify on the reveal's own `data-take` («ready» · «busy» · «held»).
 * Returns once that take has COMMITTED (busy again → not busy, or the reveal gone), so the caller reads the next
 * state, never a transient one; `false` if no take landed within `maxMs`.
 *
 * ⚠ NEVER `pressUntil(Enter, «N cards left»)` (CI 2026-10-30, `console-standalone-reveal` A): a take is a flight —
 * the card is still under the cursor until the intake STAGES — and `press` waits for quiet BEFORE its key, so the
 * retry's key went out the moment the first take committed and took the SECOND card: «1 card left» stood for less than
 * one poll, the reveal closed, the witness never held. Here a press goes only to a `ready` reveal and is verified by
 * the edge to `busy` (set synchronously by the take itself); a retry needs the SAME reveal still `ready` with nothing
 * taken — a swallowed key, never a second take.
 */
export async function takeRevealCard(page: Page, maxMs = 30_000): Promise<boolean> {
  const read = () => page.evaluate(() => {
    const r = document.querySelector('.con-reveal');
    return r === null ? undefined : {
      take: r.getAttribute('data-take') ?? '',
      sig: `${r.querySelectorAll('[data-zoom-slot]').length}|${r.querySelectorAll('.con-reveal__takenmark').length}`,
    };
  });
  const deadline = Date.now() + maxMs;
  for (let presses = 0; Date.now() < deadline && presses < 6;) {
    const before = await read();
    if (before === undefined) {
      return false;
    }
    if (before.take !== 'ready') {
      await pollPause(page, 100); // arriving / a take in flight / the peek — STATE, it changes by itself
      continue;
    }
    presses++;
    await page.keyboard.press('Enter');
    let landed = false;
    for (const t = Date.now(); !landed && Date.now() - t < 3_000;) {
      const now = await read();
      landed = now === undefined || now.take === 'busy' || now.sig !== before.sig;
      if (!landed) {
        await pollPause(page, 50);
      }
    }
    if (!landed) {
      continue; // swallowed: the same reveal, still ready, nothing taken
    }
    for (;;) {
      const now = await read();
      if (now === undefined || now.take !== 'busy') {
        return true;
      }
      if (Date.now() >= deadline) {
        return false;
      }
      await pollPause(page, 50);
    }
  }
  return false;
}

/**
 * THE SPACE THE BOARD CURSOR STANDS ON, or `''` when no placement is live.
 *
 * STRUCTURAL: the cursor cell carries `.con-cell-sel` (`SELECT_CLASS` in
 * `ConsoleBoardSection.vue`) and the id attribute is `data_space_id` with
 * UNDERSCORES (`el.id` is empty). Both are load-bearing and both have been
 * guessed wrong before.
 */
export async function focusedSpaceId(page: Page): Promise<string> {
  return page.evaluate(() =>
    document.querySelector('.con-cell-sel[data_space_id]')?.getAttribute('data_space_id') ?? '');
}

/**
 * Walk the board cursor onto `spaceId` — the SHARED serpentine, because four
 * specs had grown their own and each knew a different half of the rules (the
 * d-pad snaps between LEGAL cells only, so a lane that assumes a dense grid
 * silently stalls; the axes CLAMP, so «home» is a corner and not a wrap).
 *
 * Throws with the visited set, never a bare timeout: «the cursor never reached
 * X, it visited 11 cells» is a diagnosis, «Enter did nothing» is not.
 */
export async function walkToSpace(page: Page, spaceId: string, maxSteps = 150): Promise<void> {
  const seen = new Set<string>();
  // Two passes: the serpentine from the top-LEFT corner, then its MIRROR from the top-RIGHT one. One parity of the
  // snaps enters a row on a cell and walks AWAY from the rest of that row (Lakefront's 12: the lane entered row 1 on
  // 10 heading left, and 11 / 12 were never visited) — the mirror enters the same rows from the other side.
  for (const [home, out, back] of [['ArrowLeft', 'ArrowRight', 'ArrowLeft'], ['ArrowRight', 'ArrowLeft', 'ArrowRight']] as const) {
    for (let i = 0; i < 12; i++) {
      await press(page, 'ArrowUp', 80);
    }
    for (let i = 0; i < 12; i++) {
      await press(page, home, 80);
    }
    const lane = [
      ...Array(9).fill(out), 'ArrowDown',
      ...Array(9).fill(back), 'ArrowDown',
    ];
    for (let i = 0; i < maxSteps; i++) {
      const id = await focusedSpaceId(page);
      seen.add(id);
      if (id === spaceId) {
        return;
      }
      await press(page, lane[i % lane.length], 90);
    }
  }
  throw new Error(`the cursor never reached space ${spaceId}; it visited ${seen.size} cells: ${[...seen].join(',')}`);
}

/**
 * Commit the cell the cursor ALREADY stands on — the two-phase confirm, and
 * nothing else. `placeTile` is «put this tile anywhere legal»; this one is for
 * a spec that has walked to a SPECIFIC cell and must not be moved off it.
 *
 * ⚠️ ONE Enter is a LOCK, not a commit (`docs/claude/console/board-placement-flow.md`),
 * and a d-pad step UNLOCKS. Every spec that spelled the commit itself spelled
 * it as one press and then reported the CONSEQUENCE as the failure: «the
 * Hydronetwork's bonus layer never appeared», «the workspace never came back».
 * Returns false when the cell refused (illegal) — the caller decides.
 */
export async function commitFocusedSpace(page: Page, settleMs = 900): Promise<boolean> {
  const placing = page.locator('.con-context__task-kicker');
  if (await placing.count() === 0) {
    return false;
  }
  // «Resolved» = the kicker is gone OR the server asks the next thing (a chained placement keeps the kicker — `placeTile`).
  const asked = await standingPromptId(page);
  const gone = async (): Promise<boolean> => await placing.count() === 0 || (asked !== undefined && await standingPromptId(page) !== asked);
  const resolved = async (maxMs: number): Promise<boolean> => {
    for (let waited = 0; waited < maxMs; waited += 120) {
      if (await gone()) {
        return true;
      }
      await pollPause(page, 120);
    }
    return gone();
  };
  const lockedAt = Date.now();
  await press(page, 'Enter', 420); // lock (or the whole commit in swift mode)
  if (await gone()) { // swift mode: that WAS the commit
    if (settleMs > 0) {
      await cinematicBeat(page, settleMs, 'the caller asked for a settle after the placement commit');
    }
    return true;
  }
  // THE CONFIRM IS A SEPARATE PRESS PAST THE LOCK DWELL (280 ms, `placementFlow.ts`) — and the dwell is the
  // product's, not the driver's sleep: the fixed 420 ms used to cover it by accident, the adaptive press
  // returns at ~270 ms and the confirm then landed INSIDE the dwell and was ignored (frontier-labs B,
  // tile-language — the first fast-press sample). Wait for the lock to be SEEN, then for the dwell to pass.
  await lockedPlacementSeen(page, lockedAt);
  await page.keyboard.press('Enter'); // confirm — past the 280 ms lock dwell
  // VERIFIED BY POLL, never by a fixed settle: the caller may legitimately ask
  // for a zero settle (a probe that must bracket the episode tightly), and a
  // zero-wait read of an async submit is a coin flip, not an assertion.
  const done = await resolved(8_000);
  if (done && settleMs > 0) {
    await cinematicBeat(page, settleMs, 'the caller asked for a settle after the placement commit');
  }
  return done;
}

/** The lock's DWELL (`placementFlow.ts`: 280 ms before a second, separately released press commits) plus a margin. */
const PLACEMENT_LOCK_DWELL_MS = 320;

/**
 * After the lock press: the board shows the lock (`.con-board--locked` — or the placement is already gone, the
 * swift mode's one-press commit), and the dwell has passed since the press — only then may the confirm go.
 */
async function lockedPlacementSeen(page: Page, lockedAt: number): Promise<void> {
  const locked = page.locator('.con-board--locked');
  const deadline = lockedAt + 2_000;
  while (await locked.count() === 0 && Date.now() < deadline) {
    if (await page.locator('.con-context__task-kicker').count() === 0) {
      break;
    }
    await pollPause(page, 25);
  }
  const left = lockedAt + PLACEMENT_LOCK_DWELL_MS - Date.now();
  if (left > 0) {
    await pollPause(page, left);
  }
}

/**
 * THE CONFIRM OF A LOCKED PLACEMENT, for a spec that pressed the lock itself (a storyboard brackets the commit
 * tightly, so it drives the two presses by hand): wait out the lock's dwell, THEN the raw confirm. The dwell is the
 * product's (`placementFlow.ts`, 280 ms) — the old fixed 420 ms settle of the lock press covered it by accident, the
 * adaptive press returns the moment the lock paints, and a confirm pressed inside the dwell is ignored: the play
 * never reaches the server (the first full baseline on Chromium 156: arboretum, aquatic research station). Call it
 * right after the lock is seen; the confirm stays a RAW press so a probe armed before it sees the commit's first frame.
 */
export async function confirmLockedPlacement(page: Page, key = 'Enter'): Promise<void> {
  await pollPause(page, PLACEMENT_LOCK_DWELL_MS);
  await page.keyboard.press(key);
}

/** Take every card of a standing reveal (A per card; the last one closes). */
export async function takeRevealCards(page: Page, maxTakes = 12): Promise<void> {
  const reveal = page.locator('.con-reveal');
  for (let i = 0; i < maxTakes && await reveal.count() > 0; i++) {
    await press(page, 'Enter', 1400);
  }
}

/**
 * Drive whatever the start left standing until the BOARD HOME is live: the
 * hand dock is interactive and nothing is holding the screen. Self-healing
 * by design (a corp first-action composer, a placement, a mandatory
 * announce) — but bounded, and it reports what it was still looking at.
 */
// The budget is a LOAD allowance, not a behaviour claim: a full pregame on a
// busy machine (wizard → summary → deployment → a placing prelude) is minutes
// of real game, and every round here does real work.
export async function waitForBoardHome(page: Page, maxRounds = 70, opts: {keepColony?: string} = {}): Promise<void> {
  const live = page.locator('.con-handdock--live');
  const start = page.locator('.con-start');
  const composer = page.locator('.con-composer');
  const reveal = page.locator('.con-reveal');
  const hand = page.locator('.con-hand');
  const mandatory = page.locator('.con-mandatory');
  const placement = page.locator('.con-context__task-kicker');
  // A server SelectColony on the way home (the solo setup «remove a colony»,
  // a prelude's Build Colony): the COLONY WORKSPACE serves it (standalone or
  // embedded — same root class either way).
  const colonies = page.locator('.con-colonies');
  // The GENERIC prompt surface. It had no branch at all, so a task the walk
  // met on the way home fell through to the 700 ms no-op below and spun until
  // the budget died — reporting «board home never became live — still showing
  // [".con-task",".con-board"]», a diagnosis that names the one surface it
  // never tried to drive.
  const task = page.locator('.con-task');
  const taskVisible = async () => await task.count() > 0 && await task.first().isVisible();
  /** The research workspace's purchase stage between generations (TR61 — it rises by itself after the income). */
  const researchBuy = page.locator('.con-draftws__stage--buy');
  /** A colony grid / stage the player can SEE — it owns the input over a start scene that hosts it. */
  const coloniesOnTop = async () => await colonies.count() > 0 && await colonies.first().isVisible();
  /** The FULLSCREEN card viewer — it covers every surface, so nothing below it can be walked home. */
  const zoom = page.locator('dialog.con-zoom[open]');
  /** Consecutive rounds the task host has been up with nothing above it. */
  let taskRounds = 0;
  /** Consecutive rounds an action composer has stood with nothing above it. */
  let composerRounds = 0;
  for (let i = 0; i < maxRounds; i++) {
    if (await live.count() > 0 && await placement.count() === 0 && await hand.count() === 0 &&
        await start.count() === 0 && await composer.count() === 0 && await colonies.count() === 0 &&
        await mandatory.count() === 0) {
      // Home — and AT REST (the board's own entrance is finite motion `settle` waits out; soft: home is the
      // answer, the rest is pace), never a fixed 600 ms.
      await settle(page).catch(() => undefined);
      return;
    }
    // ORDER MATTERS — always drive the surface that is ON TOP, or the driver
    // fights a covered one (pressing into the start while the hand overlay
    // owns the input is how this used to spin until the budget died).
    if (await zoom.count() > 0) {
      // The viewer is the topmost surface whatever stands under it: B (the verified close) first.
      await closeZoomViewer(page);
    } else if (await researchBuy.count() > 0 && await researchBuy.first().isVisible()) {
      // THE RESEARCH BUY BETWEEN GENERATIONS (TR61): the generation scene ENTERS the research workspace by itself
      // (`--buy` stage), so a walk home across a generation boundary meets it — the Parliament specs that close a
      // sitting into generation 2 reported «board home never became live — still showing [".con-board"]» in the
      // first full baseline. RT = «Пропустить» (buy nothing): the neutral answer, like every default here.
      await press(page, 'Period', 1400);
    } else if (await reveal.count() > 0) {
      await press(page, 'Enter', 1200);
    } else if (await hand.count() > 0) {
      // INSIDE the start workspace the hand IS the pending start work (a
      // play-from-hand prelude — Eccentric Sponsor / Ecology Experts): play a
      // PLAYABLE card through the ordinary flow (pick → the composer's commit
      // — both are A). B here would fight a task that must resolve. A
      // STANDALONE hand screen is simply not the home — close it.
      //
      // WALK TO A PLAYABLE CARD FIRST, never press A on whatever the cursor
      // happens to sit on: the hand shows every card and marks the ones the
      // rules refuse (`con-hand__slot--unplayable`, with the honest reason
      // under it — «Нельзя разыграть: Требуется температура −16 °C»), so A on
      // a blocked card is correctly REFUSED, forever. The driver hammering one
      // such card is what produced the `[".con-start",".con-hand"]` deadlock
      // that reads exactly like a stalled start workspace but is nothing of
      // the sort — the surface underneath was healthy the whole time. The
      // marker is structural (`ConsoleHandSection.vue:176`), so this follows
      // the same rule as everything else here: read the signal the UI is
      // built on, never the copy.
      if (await start.count() > 0) {
        // ⚠️ …AND THE WALK MUST TURN AROUND (see `walkFocusUntil`). This
        // branch already knew to look for a playable card, but it only ever
        // walked RIGHT — so a cursor parked on the album's last card (the
        // ring clamps at a page edge) never moved, and the blind Enter below
        // hammered a refusal for the whole 420 s budget while «Можно
        // разыграть: 2» sat one hop to the LEFT. Press only once a playable
        // card is actually under the cursor; if none is, say nothing and let
        // the loop's own budget report the real state rather than burning it
        // on presses the rules will always refuse.
        const playable = page.locator('.con-hand__slot--selected.con-hand__slot--playable');
        const found = await walkFocusUntil(page, async () => await playable.count() > 0,
          () => focusedCard(page), 12);
        if (found) {
          await press(page, 'Enter', 1400);
        } else {
          await pollPause(page, 700);
        }
      } else {
        await press(page, 'Escape', 1400);
      }
    } else if (await mandatory.count() > 0) {
      // A held / DEFERRED decision (incl. a minimized start workspace) —
      // A brings it back; leaving it parked keeps the dock non-interactive.
      await press(page, 'Enter', 1200);
    } else if (await taskVisible()) {
      // THE TASK HOST IS ON TOP, so it is driven BEFORE the start — the
      // branch order's own law. Standing over a still-painted start scene it
      // OWNS the input, so every press the start branch below makes is
      // swallowed: the walk spun out its whole budget and reported «board
      // home never became live — still showing [".con-start",".con-task",
      // ".con-board"]», naming three surfaces and driving the wrong one.
      //
      // VISIBILITY, never count: this host is `v-show`-parked for much of a
      // game, and a mounted-but-hidden task must not out-rank the surface the
      // player is actually looking at.
      //
      // WAIT IT OUT FIRST, ANSWER ONLY A STUCK ONE. A task the shell is
      // already driving resolves by itself, and answering it eagerly is a
      // press into a prompt nobody asked this driver about — the eager
      // version cost two 4K presets. So the first rounds keep the old no-op
      // behaviour and only then does it self-heal: the same shape as the
      // product's own stalled-foreground watchdog, which also insists on
      // several passes before it touches anything.
      //
      // When it does act it uses the console's own two verbs and nothing
      // else: A selects / confirms, RT commits a SET (the multi-pick shape,
      // where A only toggles). Alternating covers both without guessing which
      // prompt kind is on screen.
      taskRounds++;
      if (taskRounds > 3) {
        await press(page, taskRounds % 2 === 0 ? 'Enter' : 'Period', 1400);
      } else {
        await pollPause(page, 700);
      }
    } else if (!await startSceneGone(page) && !await coloniesOnTop()) {
      // (A colony pick the start workspace HOSTS — the solo opening's «remove a colony tile» — stands ON TOP of a
      // still-painted start scene, so it is driven by the colonies branch below. Driven from here, `playQueueCard`'s
      // focus walk sent its arrows to the COLONY grid, read the queue's unmoved cursor as a wall, ping-ponged the
      // colony cursor right / left and pressed A wherever it stopped — `console-colony-venus-trade` removed the
      // very tile its `keepColony` named, on every build: «could not focus Venus Redux».)
      // The start workspace is still PAINTED: finish it with the SAME
      // primitives the boot uses (never a blind Enter — a swallowed press
      // would just burn the budget and the failure would name the wrong
      // thing).
      //
      // PAINT, not mount — the same distinction `startSceneGone` exists for,
      // and the branch order makes it load-bearing: a start prelude that
      // places a tile («Great Aquifer», «Experimental Forest») hands the board
      // over and the scene YIELDS — `startSceneVisible` is
      // `startSceneMounted && !placementActive` (`ConsoleShell.vue:2393`), so
      // `.con-start` is guaranteed mounted-and-hidden for exactly as long as
      // the placement stands. Keyed on the COUNT this branch won the race
      // against the placement branch below and drove presses into an invisible
      // workspace until the budget died — and worse, `playQueueCard`'s blind
      // Enter sometimes leaked through to the LIVE board and committed the
      // tile on whatever cell was seeded.
      if (await summaryVisible(page)) {
        await submitSummary(page);
      } else if (await buyFocused(page)) {
        await payStartPurchase(page);
      } else {
        const queue = await queueCards(page);
        if (queue.length > 0) {
          await playQueueCard(page, await focusedCard(page) || queue[0]);
        } else if (!await payStartPurchase(page)) {
          await press(page, 'Enter', 1200);
        }
      }
    } else if (await composer.count() > 0) {
      const corpFirst = await page.locator('.con-composer--corpfirst').count() > 0;
      if (corpFirst) {
        await press(page, 'Enter', 1500);
      } else {
        // AN ACTION COMPOSER IS NEVER PRESSED X. X was the old start composer's «skip» (d5627ffed2); in today's
        // composer it is INSPECT — the source card fullscreen. A walk home that met a composer still standing for its
        // commit beat (the price flying off the rail, the step, the scale's bonus) pressed X into it the moment the
        // phase reached `committed` (which accepts input), opened the viewer over the leaving workspace, and then
        // had no branch for the viewer: `console-palladin-shipping` D — «board home never became live — still
        // showing [".con-board"]» with the last press KeyX, consumed (CI 42626840874, 42814564770). A committed
        // composer resolves by itself: wait it out; only a composer that STILL stands after ~5 s is a reversible
        // setup nobody answers — B folds it (one level back), never X.
        composerRounds++;
        if (composerRounds > 6) {
          await press(page, 'Escape', 1400);
        } else {
          // A state wait, never a sleep: the commit's beat is quiet when its holds and the transport are.
          await settle(page, {timeoutMs: 1500}).catch(() => undefined);
        }
      }
    } else if (await placement.count() > 0) {
      await placeTile(page);
    } else if (await colonies.count() > 0) {
      // ITERATION 2 — the overview never commits: A DESCENDS into the FOCUS
      // STAGE and the stage's own A resolves a pick/build. Read the
      // STRUCTURAL markers (`data-colony-intent` on the stage,
      // `data-colony-mode` on the section) — never a footer label.
      const stage = page.locator('.con-colfocus');
      if (await stage.count() > 0) {
        if (await page.locator('.con-colfocus--resolving').count() > 0) {
          await pollPause(page, 900); // a transaction is landing — let it
        } else {
          const intent = await stage.getAttribute('data-colony-intent').catch(() => null);
          if (intent === 'pick' || intent === 'build') {
            await press(page, 'Enter', 1800); // confirm ON the stage
          } else {
            // An idle trade/inspect descent is NOT the way home — fold back.
            await press(page, 'Escape', 1200);
          }
        }
      } else if ((await colonies.first().getAttribute('data-colony-mode').catch(() => null)) === 'pick') {
        // A live SelectColony: steer OFF a colony the spec needs alive
        // (`keepColony`), then A descends into the pick stage; the next
        // round confirms there. Act → verify → retry, as everywhere.
        if (opts.keepColony !== undefined) {
          const keepFocused = page.locator(`.con-coltile--focused[data-test="con-colony-${opts.keepColony}"]`);
          for (let j = 0; j < 6 && await keepFocused.count() > 0; j++) {
            await press(page, 'ArrowRight', 500);
          }
        }
        await press(page, 'Enter', 1800);
      } else {
        // No live pick — the standing section itself blocks the home
        // verdict (a follow-up that has already settled): close it.
        await press(page, 'Escape', 1200);
      }
    } else {
      taskRounds = 0;
      composerRounds = 0;
      await pollPause(page, 700);
    }
  }
  if (await live.count() === 0) {
    // Name what held the dock (`handDockInteractive`'s terms) — «still showing [".con-board"]» says nothing.
    const why = await page.evaluate(() => ({
      dock: document.querySelector('.con-handdock')?.className ?? 'no dock',
      root: document.querySelector('.con-root')?.className ?? '',
      ready: (window as unknown as {__conReady?: () => unknown}).__conReady?.(),
    })).catch(() => undefined);
    // The ONE line a CI brief keeps (it cuts long lines): the stack, the holds, the outcome claim, the viewer — then the full dump.
    const r = why?.ready as {wsFrames?: Array<string>, wsYielded?: boolean, holds?: Array<string>, absorbers?: Array<string>,
      outcome?: {host: string, stage: string}, input?: {lastPress?: {code: string, outcome: string}}} | undefined;
    console.log(`── board home never became live ── frames=[${(r?.wsFrames ?? []).join(' > ')}]${r?.wsYielded === true ? ' (yielded)' : ''}` +
      ` holds=[${(r?.holds ?? []).join(',')}] absorbers=[${(r?.absorbers ?? []).join(',')}] outcome=${r?.outcome?.host ?? ''}/${r?.outcome?.stage ?? ''}` +
      ` zoom=${await zoom.count()} lastPress=${r?.input?.lastPress?.code ?? '-'}:${r?.input?.lastPress?.outcome ?? '-'}`);
    console.log(JSON.stringify(why));
  }
  expect(await live.count(), `board home never became live — still showing ${JSON.stringify(await visibleSurfaces(page))}`)
    .toBeGreaterThan(0);
}

/**
 * A GATED INTERRUPTIVE PROMPT IS ANNOUNCED, NEVER AUTO-OPENED — so open it.
 *
 * `consoleMandatoryGate.ts`: a mandatory ACTION (a forced `handSelect`, a
 * `colonyBonus` collect, an off-turn forced reaction) leaves its surface CLOSED
 * and names itself on a board-home plate; **A opens it**. A spec that injects or
 * provokes one and then waits for the surface directly waits forever — which is
 * exactly how `console-pluto-bonus-discard` and `console-colony-trade-probe`
 * both timed out on `.con-reveal__*` while the board underneath was perfectly
 * healthy, showing «БОНУС КОЛОНИИ · Ⓐ Открыть».
 *
 * Returns whether a plate was found and acknowledged, so a caller can stay
 * honest about which path it took. The wait is bounded and structural — the
 * plate's own root class, never its copy.
 */
export async function openMandatoryAnnounce(page: Page, maxMs = 25_000): Promise<boolean> {
  const plate = page.locator('.con-mandatory');
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    if (await plate.count() > 0) {
      await press(page, 'Enter', 900);
      // The gate hands the screen to the surface it announced; if the plate is
      // still up, the press raced the entrance — try again inside the budget.
      if (await plate.count() === 0) {
        return true;
      }
      continue;
    }
    await pollPause(page, 200);
  }
  return false;
}

/**
 * What the player would actually SEE right now (root surface classes that
 * are genuinely painted). A failure message built on this names the screen
 * the run got stuck on — parked `v-show` layers (the summary pane lives on
 * through the whole game) would otherwise make every diagnosis a lie.
 */
/** WITNESS: is a workspace band open (the `.con-root--ws-open` presence the
 *  band contract maintains)? A rework of workspace internals updates the
 *  product class in ONE place; specs keep reading this. */
export async function workspaceOpen(page: Page): Promise<boolean> {
  return await page.evaluate(() =>
    document.querySelector('.con-root--ws-open') !== null);
}

/** WITNESS: the workspace breadcrumb's full visible text ('' when no head is
 *  on screen). One reader for «where does the player stand». */
export async function crumbText(page: Page): Promise<string> {
  return await page.evaluate(() => {
    // The DEEPEST visible head: a host that handed its scene to a nested
    // workspace keeps its own head in the DOM under `visibility: hidden`
    // (offsetParent still answers), and the guest renders later.
    const heads = Array.from(document.querySelectorAll('.con-wshead'))
      .filter((el) => (el as HTMLElement).offsetParent !== null && getComputedStyle(el).visibility !== 'hidden');
    const head = heads[heads.length - 1];
    return head === undefined ? '' : (head.textContent ?? '').replace(/\s+/g, ' ').trim();
  });
}

/** WITNESS: the board placement phase — 'none' | 'aiming' | 'locked' — from
 *  the board's own state classes (`.con-board--placing/--locked`). */
export async function placementState(page: Page): Promise<'none' | 'aiming' | 'locked'> {
  return await page.evaluate(() => {
    if (document.querySelector('.con-board--locked') !== null) {
      return 'locked' as const;
    }
    if (document.querySelector('.con-board--placing') !== null) {
      return 'aiming' as const;
    }
    return 'none' as const;
  });
}

export async function visibleSurfaces(page: Page): Promise<Array<string>> {
  return page.evaluate(() => {
    const roots = ['.con-start', '.con-start__summary', '.con-hand', '.con-composer', '.con-reveal',
      '.con-mandatory', '.con-task', '.con-deckdraw', '.con-draftws', '.con-cardactions', 'dialog.con-zoom[open]',
      '.con-handdock--live', '.con-board'];
    return roots.filter((sel) => {
      const el = document.querySelector(sel);
      return el !== null && (el as HTMLElement).checkVisibility({opacityProperty: true, visibilityProperty: true});
    });
  });
}

/**
 * The whole pregame in one call: wizard → summary → deployment → board home.
 * A spec that only needs "a live game" says exactly that.
 */
export async function bootToBoard(page: Page, opts: WalkOptions & {first?: string, keepColony?: string} = {}): Promise<void> {
  await walkToSummary(page, opts);
  await submitSummary(page);
  await playStartQueue(page, {first: opts.first});
  await waitForBoardHome(page, 70, {keepColony: opts.keepColony});
}

// ────────────────────────────────────────────────────────────────────────
// THE PREGAME AS A WHOLE — «put card X in this player's hand, on the board
// home, and get out of the way».
//
// Everything below used to be copy-pasted per spec: a 50-line game config, a
// seed-retry deal search, a `goto` + first-paint budget, a hand-rolled corp
// pick and a hand-rolled play-from-hand. Four probes drifted apart that way
// and then failed TOGETHER on one attribute (`data-zoom-slot` is emitted only
// on the ACTIVE step pane — `ConsoleStartScene.vue:120`), because each copy
// walked the wizard with its own predicates instead of the driver's.
//
// The rule stays the one at the top of this file: the road to the subject is
// SETUP and lives HERE; a spec's own file contains only its claim.
// ────────────────────────────────────────────────────────────────────────

/**
 * The solo test-mode game every console probe starts from. `overrides` is a
 * shallow merge, with `expansions` merged one level deeper — so a Venus probe
 * says `soloGameConfig({expansions: {venus: true}})` and nothing else.
 *
 * `testMode: true` is load-bearing: it is what makes the deal big enough for a
 * spec to find a specific card (8 corporations / 20 projects) instead of
 * re-creating games until the RNG is kind.
 */
/**
 * A STABLE per-test seed — the hash of the running test's full title path, so
 * every spec gets a reproducible deal WITHOUT authoring anything and no two
 * specs share a deal by accident. The server honours it since phase 1 of
 * docs/E2E_ARCHITECTURE_REWORK.md (`ApiCreateGame`); a red run's report names
 * the seed via the annotation {@link createGameWithCards} attaches. Outside a
 * running test (module-level config building) falls back to the old 0.1.
 */
export function specSeed(): number {
  try {
    const title = test.info().titlePath.join(' › ');
    let h = 5381;
    for (let i = 0; i < title.length; i++) {
      h = (Math.imul(h, 33) ^ title.charCodeAt(i)) >>> 0;
    }
    return h / 2 ** 32;
  } catch {
    return 0.1;
  }
}

export function soloGameConfig(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const {expansions, players, ...rest} = overrides as {
    expansions?: Record<string, boolean>,
    players?: Array<Record<string, unknown>>,
  };
  return {
    players: players ?? [{name: 'ConsoleTester', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions: {
      corpera: true, promo: false, venus: false, colonies: false,
      prelude: false, prelude2: false, turmoil: false, community: false,
      ares: false, moon: false, pathfinders: false, ceo: false,
      starwars: false, underworld: false, deltaProject: false,
      ...(expansions ?? {}),
    },
    board: 'tharsis',
    seed: specSeed(),
    randomFirstPlayer: false,
    clonedGamedId: undefined,
    undoOption: false,
    showTimers: false,
    fastModeOption: false,
    showOtherPlayersVP: false,
    testMode: true,
    aresExtremeVariant: false,
    politicalAgendasExtension: 'Standard',
    solarPhaseOption: false,
    removeNegativeGlobalEventsOption: false,
    modularMA: false,
    draftVariant: false,
    initialDraft: false,
    preludeDraftVariant: false,
    ceosDraftVariant: false,
    startingCorporations: 2,
    shuffleMapOption: false,
    randomMA: 'No randomization',
    includeFanMA: false,
    soloTR: false,
    customCorporationsList: [],
    bannedCards: [],
    includedCards: [],
    customColoniesList: [],
    customPreludes: [],
    requiresMoonTrackCompletion: false,
    requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false,
    moonStandardProjectVariant1: false,
    altVenusBoard: false,
    escapeVelocity: undefined,
    twoCorpsVariant: false,
    customCeos: [],
    startingCeos: 3,
    startingPreludes: 4,
    ...rest,
  };
}

/**
 * Base/corpera corporations to hand `customCorporationsList` when a probe
 * must keep ONE corporation out of the human's deal — a MarsBot probe that
 * forces the bot's corporation, since RB-B Setup 1 legitimately hands the bot
 * a DIFFERENT one when the human holds its original.
 *
 * ⚠️ `customCorporationsList` is CARDS-ON-TOP, not a restriction: it only
 * puts those names at the top of the corporation deck, and the rest of the
 * deal is still random. `testMode` deals EIGHT corporations, so a two-name
 * list leaves six random slots — which is exactly how a probe forcing C30
 * Aridor watched the wizard pick Aridor and the bot legitimately get
 * something else. Filling all eight slots from a list that excludes the one
 * name makes the collision unexpressible.
 */
const PROBE_CORPORATIONS: ReadonlyArray<string> = [
  'CrediCor', 'Ecoline', 'Helion', 'Interplanetary Cinematics', 'Inventrix',
  'Mining Guild', 'PhoboLog', 'Saturn Systems', 'Teractor', 'Tharsis Republic',
  'ThorGate', 'United Nations Mars Initiative',
];

/** Those corporations minus `excluded` — see {@link PROBE_CORPORATIONS}. */
export function corporationsExcluding(...excluded: ReadonlyArray<string>): Array<string> {
  return PROBE_CORPORATIONS.filter((name) => !excluded.includes(name));
}

/**
 * The probe corporations whose card carries a MANDATORY FIRST ACTION (`initialAction` — Inventrix draws 3, Tharsis
 * Republic places a city). That action is the start's own stage and the first bonus it spends, so a spec about the
 * opening's bonus window that presses A on «the trip» must keep them out of the deal: with one of them dealt, the
 * workspace's A is «Выполнить первое действие» and the trip never starts (the box, «Фора» fold spec — Inventrix dealt).
 */
export const FIRST_ACTION_CORPORATIONS: ReadonlyArray<string> = ['Inventrix', 'Tharsis Republic'];

/**
 * Create games (varying the seed) until the initial deal offers EVERY card in
 * `cards`, and return that player's id. API-only, so the loop is cheap — far
 * cheaper than driving a UI that turns out not to hold the subject card.
 *
 * The deal is read from the server's own `waitingFor` tree, never from the
 * screen: at this point there is no screen.
 */
export async function createGameWithCards(
  request: APIRequestContext,
  cards: ReadonlyArray<string>,
  opts: {config?: Record<string, unknown>, seed?: number, step?: number, attempts?: number} = {},
): Promise<string> {
  // THE ASKED PROJECT CARDS ARE PLACED, NEVER FISHED FOR: every asked name joins the game's own guarantee of the first
  // hand (`customProjectCards` — the dev «guaranteed cards», lifted to the top of the project deck after the set-up).
  // The server keeps only the PROJECT cards of that list (`GameCards.getProjectCards`), so a corporation or a prelude
  // asked here changes nothing of the deal and is still looked for below. A list the config already guarantees is
  // the same list, and the same game. (Fishing a project card was a probability budget: one card in about ten deals,
  // so 80 deals missed once in a few thousand runs — CI's burn-in met «80 deals, none offering Power Plant».)
  const config = opts.config ?? soloGameConfig();
  const guaranteed = (config.customProjectCards as ReadonlyArray<string> | undefined) ?? [];
  const base = cards.length === 0 ? config :
    {...config, customProjectCards: [...guaranteed, ...cards.filter((name) => !guaranteed.includes(name))]};
  const seed = opts.seed ?? Number(base.seed ?? 0.1);
  const step = opts.step ?? 0.017;
  // What the config cannot place stays a probability budget: a corporation or a prelude the config does not name, or
  // a first hand dealt to another seat. The deal is NOT a pure function of the seed on a live server, and the loop is
  // API-only, so attempts cost seconds, not minutes.
  const attempts = opts.attempts ?? 80;
  let dealt: Array<string> = [];
  for (let attempt = 0; attempt < attempts; attempt++) {
    const created = await request.post('/api/creategame', {data: {...base, seed: seed + attempt * step}});
    expect(created.ok(), 'the game server accepted the config').toBeTruthy();
    const {players} = await created.json();
    const pv = await (await request.get(`/api/player?id=${players[0].id}`)).json();
    dealt = (pv.waitingFor?.options ?? [])
      .flatMap((o: {cards?: Array<{name: string}>}) => (o.cards ?? []).map((c) => c.name));
    if (cards.every((c) => dealt.includes(c))) {
      try {
        // ANY RED NAMES ITS SEED: the annotation lands in the report, so a
        // failure is replayable locally with the exact same deal.
        test.info().annotations.push({type: 'game',
          description: `seed=${seed + attempt * step} player=${players[0].id}`});
      } catch {
        // Outside a running test — nothing to annotate.
      }
      return players[0].id;
    }
  }
  // Report the LAST deal — «not found» is useless, «here is what the server
  // actually offered» names a renamed card or a missing expansion at once.
  expect(dealt, `${attempts} deals, none offering ${cards.join(' + ')}`).toEqual(
    expect.arrayContaining([...cards]));
  return '';
}

/**
 * A PLAIN PLAY, WHICHEVER THE DEAL OFFERS: a production-only project with no requirement, no target and no tile — any
 * of them is the same subject for a spec whose scenario is «a card is played» (the beat, the B through it, the hand's
 * ending). Asking the deal for ONE named card is a probability budget (`createGameWithCards`); asking it for any of
 * thirteen is not one a spec can lose: CI's burn-in of `console-hand-play-back-in-beat` went red on «80 deals, none
 * offering Power Plant» (run 45746036892) — a race with the shuffle, never the product.
 */
export const PLAIN_PLAY_CARDS: ReadonlyArray<string> = [
  'Power Plant', 'Mine', 'Geothermal Power', 'Acquired Company', 'Sponsors', 'Micro-Mills', 'Mohole',
  'Industrial Microbes', 'Asteroid Mining', 'Nuclear Power', 'Peroxide Power', 'Fueled Generators', 'Solar Power',
];

/** Create games (varying the seed) until the deal offers ONE of `candidates`; the player's id and the card it offered. */
export async function createGameWithOneOf(
  request: APIRequestContext,
  candidates: ReadonlyArray<string>,
  opts: {config?: Record<string, unknown>, seed?: number, step?: number, attempts?: number} = {},
): Promise<{playerId: string, card: string}> {
  const base = opts.config ?? soloGameConfig();
  const seed = opts.seed ?? Number(base.seed ?? 0.1);
  const step = opts.step ?? 0.017;
  const attempts = opts.attempts ?? 80;
  let dealt: Array<string> = [];
  for (let attempt = 0; attempt < attempts; attempt++) {
    const created = await request.post('/api/creategame', {data: {...base, seed: seed + attempt * step}});
    expect(created.ok(), 'the game server accepted the config').toBeTruthy();
    const {players} = await created.json();
    const pv = await (await request.get(`/api/player?id=${players[0].id}`)).json();
    dealt = (pv.waitingFor?.options ?? [])
      .flatMap((o: {cards?: Array<{name: string}>}) => (o.cards ?? []).map((c) => c.name));
    const card = candidates.find((name) => dealt.includes(name));
    if (card !== undefined) {
      try {
        test.info().annotations.push({type: 'game', description: `seed=${seed + attempt * step} player=${players[0].id} card=${card}`});
      } catch {
        // Outside a running test — nothing to annotate.
      }
      return {playerId: players[0].id, card};
    }
  }
  expect(dealt, `${attempts} deals, none offering any of ${candidates.join(', ')}`).toEqual(expect.arrayContaining([candidates[0]]));
  return {playerId: '', card: ''};
}

// ────────────────────────────────────────────────────────────────────────
// THE API PATH — ANSWER the pregame instead of ACTING IT OUT
//
// The walk above is SETUP, never the subject (this file's opening line), and
// yet it cost the suite most of its wall clock: 123 tests / ~23 minutes, single
// files at 6–8 minutes, almost all of it a keyboard simulating a state the
// server produces in one request. It was also the single biggest source of
// FALSE failures — nearly every "bug" repaired on 2026-08-07 was the boot
// breaking under load, not the product.
//
// So a spec whose subject is anything AFTER the pregame now gets its game the
// way the server hands one out: POST `player/input` with the `InputResponse`
// the live `waitingFor` asks for, repeat until the ACTION MENU stands, THEN
// open the console on an already-playable board.
//
// This is NOT a test-only back door. It is the SAME endpoint the real client
// posts to (`src/server/routes/PlayerInput.ts`), with the same responses, the
// same validation and the same rules — nothing here can reach a state a player
// could not. A DB/state shortcut would silently drift from the rules these
// specs exist to check; this cannot, by construction.
//
// What it deliberately does NOT do: it never touches the pregame's PRESENTATION
// (the deal cinematic, the summary, the deployment queue, the delivery beat).
// A spec whose subject IS one of those stays on `via: 'ui'` — see BootOptions.
// ────────────────────────────────────────────────────────────────────────

/**
 * The shape of a `waitingFor` node as it arrives over the wire — the subset a
 * seeder needs. Deliberately structural and loose: this is JSON off an HTTP
 * response, so a compile-time union would only be a comfortable fiction. Every
 * field read here is one the server genuinely serializes
 * (`src/common/models/PlayerInputModel.ts`).
 */
type WirePrompt = {
  type: string,
  title?: unknown,
  min?: number,
  max?: number,
  maxByDefault?: boolean,
  amount?: number,
  count?: number,
  options?: Array<WirePrompt>,
  cards?: Array<{name: string, calculatedCost?: number}>,
  spaces?: Array<string>,
  players?: Array<string>,
  coloniesModel?: Array<{name: string}>,
  parties?: Array<string>,
  include?: Array<string>,
  /** A production to lose (`SelectProductionToLoseModel`): how many steps, and what the seat produces. */
  payProduction?: {cost: number, units: Record<string, number>},
  /** Delta Project — the steps the server allows on the track (`DeltaProjectInputModel`). */
  validSteps?: Array<number>,
  /** The Hydronetwork's push-back / blockade doors: the targets the server projects. */
  projection?: {hasLegalTarget?: boolean, targets?: Array<{color: string, legal?: boolean}>},
  /** The Hydronetwork's reward door: the stages a reward may be claimed at. */
  claimable?: Array<number>,
  startGamePrompt?: {kind: string},
};

type WirePlayerModel = {
  waitingFor?: WirePrompt,
  game: {phase: string},
  /** The viewer's own half of the model — specs narrow it with a local cast
   *  (`model.thisPlayer as {steel?: number}`), so it stays `unknown` here. */
  thisPlayer?: unknown,
};

/** A response body for `player/input`, kept loose for the same reason. */
type WireResponse = Record<string, unknown> & {type: string};

/**
 * The zero payment — every `SpendableResource` at 0 (`Payment.EMPTY`).
 *
 * DERIVED FROM THE SERVER'S OWN LIST, never hand-listed: `isPayment` demands a
 * numeric field for EVERY entry of `SPENDABLE_RESOURCES` and rejects the whole
 * input otherwise (400 «payment is not a valid type»). A hand-written copy is
 * therefore correct only until the next spendable resource ships — DP11's
 * `floodgateSteel` broke every one of them at once, and the failure surfaces as
 * a driver error deep inside an unrelated spec.
 */
export const NO_PAYMENT: Readonly<Record<string, number>> =
  Object.fromEntries(SPENDABLE_RESOURCES.map((key) => [key, 0]));

/** A prompt's title as a plain string ('' for a `Message` — see the note above). */
function promptTitle(prompt: WirePrompt): string {
  return typeof prompt.title === 'string' ? prompt.title : '';
}

/** A one-line description of a prompt, for a failure that NAMES what it met. */
function describePrompt(prompt: WirePrompt | undefined): string {
  if (prompt === undefined) {
    return '(nothing)';
  }
  const title = typeof prompt.title === 'string' ?
    prompt.title :
    String((prompt.title as {message?: string} | undefined)?.message ?? '');
  const start = prompt.startGamePrompt !== undefined ? ` startGamePrompt=${prompt.startGamePrompt.kind}` : '';
  return `${prompt.type}${start} «${title}»`;
}

/** The live player model, straight off the server. */
export async function fetchPlayerModel(request: APIRequestContext, playerId: string): Promise<WirePlayerModel> {
  // A GET is idempotent, and a reused keep-alive socket the server closed in the same instant answers
  // «socket hang up (ECONNRESET)» — 31 specs carried a private retry for it; the driver owns it now.
  const get = () => request.get(`/api/player?id=${playerId}`);
  const res = await get().catch((err: unknown) => {
    if (!/ECONNRESET|socket hang up/.test(String(err))) {
      throw err;
    }
    return get();
  });
  expect(res.ok(), `GET api/player failed: ${res.status()}`).toBeTruthy();
  return res.json();
}

/**
 * Answer the live prompt and return the UPDATED model — `player/input` replies
 * with the same `PlayerViewModel` the client would poll for, so one round trip
 * is one whole step of the game.
 */
export async function sendPlayerInput(
  request: APIRequestContext,
  playerId: string,
  response: WireResponse,
): Promise<WirePlayerModel> {
  const res = await request.post(`/player/input?id=${playerId}`, {data: response});
  expect(res.ok(),
    `POST player/input rejected ${JSON.stringify(response)}: ${res.status()} ${await res.text()}`)
    .toBeTruthy();
  return res.json();
}

/**
 * ⭐ THE CLIENT HAS APPLIED THE SERVER'S NOW (the e2e flake architecture, CLASS 3). A spec that answers over the API
 * and then reads the SCREEN reads whatever the page held a beat earlier: the answer reaches the page by the socket / the
 * poll, and the surface it causes lands after that (CI 2026-11-03, `console-early-colonization`: the probe recorded
 * the PREVIOUS step's grid as this one's first mode). This waits until the page's applied view (`__conReady().
 * transport.gameAge`) has caught up with the server's — the one fact that says «the screen can now be read», never
 * «the view is not a question» (also true BEFORE the question reached the page). `minAge` — a game age already known
 * (the model `sendPlayerInput` returned); else the server is asked. Bounded; the timeout names both ages.
 */
export async function syncClient(page: Page, request: APIRequestContext, playerId: string,
  opts: {minAge?: number, timeoutMs?: number} = {}): Promise<void> {
  const serverAge = opts.minAge ??
    ((await fetchPlayerModel(request, playerId)) as unknown as {game?: {gameAge?: number}}).game?.gameAge;
  if (serverAge === undefined) {
    return;
  }
  const clientAge = () => page.evaluate(() => {
    const w = window as unknown as {__conReady?: () => {transport?: {gameAge?: number}}};
    return w.__conReady?.().transport?.gameAge ?? -1;
  }).catch(() => -1);
  await expect.poll(clientAge, {timeout: opts.timeoutMs ?? 30_000,
    message: `the client applied the server's game age ${serverAge}`}).toBeGreaterThanOrEqual(serverAge);
}

/**
 * `sendPlayerInput` + `syncClient`: answer over the API and return only once the PAGE has applied the answer — the
 * form every spec that reads the screen after an API answer uses.
 */
export async function sendPlayerInputSynced(page: Page, request: APIRequestContext, playerId: string,
  response: WireResponse): Promise<WirePlayerModel> {
  const model = await sendPlayerInput(request, playerId, response);
  const age = (model as unknown as {game?: {gameAge?: number}}).game?.gameAge;
  await syncClient(page, request, playerId, {minAge: age});
  return model;
}

/** What the API seeder should pick when the pregame offers a choice. */
export type SeedPlan = {
  /** Projects to BUY out of the initial deal (English `CardName`s). */
  cards?: ReadonlyArray<string>,
  /**
   * Buy this MANY projects in total — the API spelling of the wizard's
   * `fillPicks(n)`, for a spec that needs «a non-empty hand» and does not care
   * which cards. `cards` is bought first and counts towards the total.
   */
  buy?: number,
  /**
   * Take THIS corporation; default: a calm one (see `CORP_WITH_FIRST_ACTION`).
   *
   * ⚠️ NAME IT whenever the spec depends on a particular corporation.
   * `customCorporationsList` does NOT narrow the deal in `testMode` — it only
   * guarantees the corp is IN it, and testMode deals EIGHT — so a spec whose
   * config says «the only dealable corp is X» is describing an intention, not
   * a fact. The default then quietly picks some other calm corporation and the
   * spec fails much later, on the thing X was there to produce (this cost two
   * specs at once: the first-action modal that never appeared, and the payment
   * panel that found no alternative source without Helion).
   */
  corporation?: string,
  /** Take THESE preludes (a prelude game); default: the first two offered. */
  preludes?: ReadonlyArray<string>,
  /** Play THIS card first when the pregame offers a choice of preludes. */
  first?: string,
  /** A solo colony removal must not eat this colony. */
  keepColony?: string,
  /** Where the seeding stops (see {@link BootStop}). */
  until?: BootStop,
};

/**
 * Pick the cards for one `SelectInitialCards` sub-prompt.
 *
 * The sub-prompts are discriminated by their SHARED TITLE CONSTANTS, not by
 * their position: the order is corp → prelude? → CEO? → projects
 * (`SelectInitialCards.ts`), so an index would silently mean something else the
 * moment an expansion is toggled — the exact class of bug this driver exists to
 * end. The client discriminates them the same way.
 */
function pickInitialCards(step: WirePrompt, plan: SeedPlan): Array<string> {
  const offered = (step.cards ?? []).map((c) => c.name);
  const title = promptTitle(step);
  const take = (wanted: ReadonlyArray<string>, count: number): Array<string> => {
    const hit = wanted.filter((c) => offered.includes(c));
    const rest = offered.filter((c) => !hit.includes(c));
    return [...hit, ...rest].slice(0, count);
  };
  if (title === SELECT_CORPORATION_TITLE) {
    if (plan.corporation !== undefined) {
      expect(offered, `the deal must offer the corporation ${plan.corporation}`).toContain(plan.corporation);
      return [plan.corporation];
    }
    // A CALM corporation for the same reason the wizard picks one: a mandatory
    // first action stands between the boot and the spec's own first press.
    const calm = offered.find((c) => !CORP_WITH_FIRST_ACTION.includes(c));
    return [calm ?? offered[0]];
  }
  if (title === SELECT_PRELUDE_TITLE) {
    // DEDUPED: `first` (which prelude to PLAY first) and `preludes` (which to
    // TAKE) legitimately name the same card, and picking it twice is a
    // response the server accepts — the player then holds two copies of one
    // prelude and the probe blames the product for it.
    const wanted = [...new Set([...(plan.first === undefined ? [] : [plan.first]), ...(plan.preludes ?? [])])];
    return take(wanted, step.min ?? 2);
  }
  if (title === SELECT_CEO_TITLE) {
    return offered.slice(0, step.min ?? 1);
  }
  if (title === SELECT_PROJECTS_TITLE) {
    const wanted = plan.cards ?? [];
    for (const card of wanted) {
      expect(offered, `${card} must be in the initial deal (offered: ${offered.join(', ')})`).toContain(card);
    }
    return take(wanted, Math.max(plan.buy ?? 0, wanted.length));
  }
  // A sub-prompt this driver has not met: satisfy its own minimum and say so
  // in the failure if that turns out to be wrong.
  return offered.slice(0, step.min ?? 0);
}

/**
 * Build the `InputResponse` for whatever the pregame is asking.
 *
 * Recursive, because `or` / `and` nest. Everything it answers is a prompt the
 * REAL client answers with the same shape — this is a keyboard replaced by a
 * request, never a rule replaced by a shortcut.
 */
export function answerPrompt(prompt: WirePrompt, plan: SeedPlan): WireResponse {
  switch (prompt.type) {
  case 'initialCards':
    return {
      type: 'initialCards',
      responses: (prompt.options ?? []).map((step) => ({type: 'card', cards: pickInitialCards(step, plan)})),
    };
  case 'card': {
    const offered = (prompt.cards ?? []).map((c) => c.name);
    // A prelude choice is the one place a spec cares WHICH card the pregame
    // plays (`first`) — everything else takes the prompt's own minimum.
    const wanted = plan.first !== undefined && offered.includes(plan.first) ? [plan.first] : [];
    const rest = offered.filter((c) => !wanted.includes(c));
    return {type: 'card', cards: [...wanted, ...rest].slice(0, Math.max(prompt.min ?? 1, 0))};
  }
  case 'option':
    return {type: 'option'};
  case 'or': {
    // BRANCH 0, ALWAYS — and that is a contract, not a coin toss: the only
    // `or`s on the road to the action menu are the corporation's first action
    // (branch 0 = «take it», the PASS is appended LAST — `Player.ts:2126`) and
    // the odd effect choice a prelude fires. A pass option is never first, so
    // this can never end the generation behind the spec's back.
    const branch = (prompt.options ?? [])[0];
    expect(branch, `an «or» with no options: ${describePrompt(prompt)}`).toBeDefined();
    return {type: 'or', index: 0, response: answerPrompt(branch, plan)};
  }
  case 'and': {
    // A HEAT PAYMENT SPLIT WITH FLOATERS (Stormcraft — `spendHeatPrompt`: heat 0…max, floaters at 2 heat each 0…max,
    // exactly the amount, no overspend of either): the first split that pays it. Each dial answered on its own (its
    // minimum) paid nothing, and the autopilot's rival seat stood on it for ten minutes (the box's game 1637).
    const spend = (prompt as {spendHeatPrompt?: {amount?: number}}).spendHeatPrompt?.amount;
    const [heat, floaters] = prompt.options ?? [];
    if (spend !== undefined && heat !== undefined && floaters !== undefined) {
      for (let f = 0; f <= (floaters.max ?? 0); f++) {
        const h = Math.max(0, spend - 2 * f);
        if (h <= (heat.max ?? 0) && (2 * f <= spend || f === Math.ceil(spend / 2))) {
          return {type: 'and', responses: [{type: 'amount', amount: h}, {type: 'amount', amount: f}]};
        }
      }
    }
    // A CARD-RESOURCE DISTRIBUTION («Place N floaters on your cards» — `cardResourceDistributionPrompt`, every holder's dial
    // 0…N, the SUM exactly N): the whole N on the first holder. Each dial at its minimum placed nothing, and the
    // autopilot's second seat stood on it — the table waiting for it ten minutes (CI's game 323, STUCK: «Expecting 2
    // resources distributed, got 0»).
    const distribute = (prompt as {cardResourceDistributionPrompt?: {amount?: number}}).cardResourceDistributionPrompt?.amount;
    if (distribute !== undefined && (prompt.options ?? []).length > 0) {
      return {type: 'and', responses: (prompt.options ?? []).map((_, i) => ({type: 'amount', amount: i === 0 ? distribute : 0}))};
    }
    // A GAIN OF N STANDARD RESOURCES (`GainResources` — the Venus track bonus: six dials 0…N, one per resource, the SUM
    // exactly N): the whole N on the first. Each dial at its minimum gained nothing, and the autopilot's second seat stood
    // on it — the table waiting ten minutes (CI's game 497 on `1c0976df77`, STUCK: «Select 1 resource(s)»).
    const dials = prompt.options ?? [];
    if (dials.length === 6 && dials.every((o) => o.type === 'amount' && (o.min ?? 0) === 0 && o.max === dials[0].max) && (dials[0].max ?? 0) > 0) {
      return {type: 'and', responses: dials.map((o, i) => ({type: 'amount', amount: i === 0 ? o.max ?? 0 : 0}))};
    }
    return {type: 'and', responses: (prompt.options ?? []).map((o) => answerPrompt(o, plan))};
  }
  case 'space': {
    const spaces = prompt.spaces ?? [];
    expect(spaces.length, `a placement with no legal space: ${describePrompt(prompt)}`).toBeGreaterThan(0);
    return {type: 'space', spaceId: spaces[0]};
  }
  case 'projectCard': {
    // A FORCED play, never a voluntary one — and that distinction is what makes
    // answering it legitimate rather than «playing a card behind the spec's
    // back» (the mistake `submitSummary` made earlier today, when a stray press
    // played a prelude nobody asked for).
    //
    // The loop RETURNS at the action menu, so a bare `projectCard` prompt can
    // only be an effect that DEMANDS a play — a prelude's «play a card from
    // your hand» (Eccentric Sponsor / Ecology Experts, which is why this fires
    // exactly on the configs with `prelude: true`). The game does not proceed
    // until it is answered, so declining is not on offer; the only choice is
    // WHICH card, and the cheapest keeps the most resources for the spec's own
    // subject.
    const affordable = [...(prompt.cards ?? [])]
      .sort((a, b) => (a.calculatedCost ?? 0) - (b.calculatedCost ?? 0));
    const card = affordable[0];
    expect(card, `a forced play with no playable card: ${describePrompt(prompt)}`).toBeDefined();
    return {
      type: 'projectCard',
      card: card.name,
      payment: {...NO_PAYMENT, megacredits: card.calculatedCost ?? 0},
    };
  }
  case 'payment':
    return {type: 'payment', payment: {...NO_PAYMENT, megacredits: prompt.amount ?? 0}};
  case 'amount':
    return {type: 'amount', amount: (prompt.maxByDefault === true ? prompt.max : prompt.min) ?? 0};
  case 'colony': {
    const colonies = (prompt.coloniesModel ?? []).map((c) => c.name);
    // The solo setup REMOVES a colony — never the one a spec came to look at.
    const pick = colonies.find((c) => c !== plan.keepColony) ?? colonies[0];
    expect(pick, `a colony prompt with no colonies: ${describePrompt(prompt)}`).toBeDefined();
    // A REPLACEMENT (TR10 · `ReplaceColonyTile`) takes a tile of the reserve INTO the slot of a vacant tile in play: the
    // fourth form of the answer names both (`replaces` — the first tile the roster lets leave). The autopilot's rival
    // seat stood on it for ten minutes (CI's game 57: «RIVAL-STUCK colony … a new colony tile to replace it»).
    const roster = (prompt as {rosterChange?: {kind?: string, outgoing?: ReadonlyArray<{colony: string, reason?: string}>}}).rosterChange;
    if (roster?.kind === 'replace') {
      const leaving = roster.outgoing?.find((tile) => tile.reason === undefined)?.colony;
      expect(leaving, `a replacement with no tile that may leave: ${describePrompt(prompt)}`).toBeDefined();
      return {type: 'colony', colonyName: pick, replaces: leaving};
    }
    return {type: 'colony', colonyName: pick};
  }
  case 'player':
    return {type: 'player', player: (prompt.players ?? [])[0]};
  case 'party': {
    // A PARTY on the road to the action menu — a corporation's first action that seats a cube (Septem Tribus:redux's
    // banner) or adds a delegate (The Deimos Group). Which deal a seeded spec gets moves with the corporation pool (a
    // new corporation reshuffles every seed — TR84 dealt Septem Tribus to `console-colony-venus-redux`), so the seeder
    // answers it like any other forced step: the first party on offer.
    // A DELEGATE's pick (TR72 — the removal / TR74 — the exchange: `RemoveDelegate`) names the figure, not only its
    // party: the first target row the server offers, its place and owner. The autopilot's rival seat stood on it for
    // seven minutes (the box's game 1501: «RIVAL-STUCK party … a delegate to remove from a resolution»).
    const target = (prompt as {delegatePrompt?: {targets?: ReadonlyArray<{party: string, place: unknown, owner: unknown}>}}).delegatePrompt?.targets?.[0];
    if (target !== undefined) {
      return {type: 'party', partyName: target.party, delegate: {place: target.place, owner: target.owner}};
    }
    const party = (prompt.parties ?? [])[0];
    expect(party, `a party prompt with no party: ${describePrompt(prompt)}`).toBeDefined();
    return {type: 'party', partyName: party};
  }
  case 'resource':
    return {type: 'resource', resource: (prompt.include ?? ['megacredits'])[0]};
  case 'resources':
    return {type: 'resources', units: {megacredits: prompt.count ?? 0, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0}};
  case 'productionToLose': {
    // THE STEPS ASKED, taken where the seat has them (M€ production may fall to −5 — `Production.canAdjust`): an
    // all-zero answer is refused whenever a step is owed («Select 1 steps of production» — the whole game 103 of
    // the box's autopilot never began: a prelude of its opening asked for one).
    const units: Record<string, number> = {megacredits: 0, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0};
    const have = prompt.payProduction?.units ?? {};
    let owed = prompt.payProduction?.cost ?? 0;
    for (const key of ['megacredits', 'heat', 'energy', 'plants', 'steel', 'titanium']) {
      const take = Math.max(0, Math.min(owed, (have[key] ?? 0) + (key === 'megacredits' ? 5 : 0)));
      units[key] = take;
      owed -= take;
    }
    expect(owed, `a production loss the seat cannot pay: ${describePrompt(prompt)}`).toBe(0);
    return {type: 'productionToLose', units};
  }
  case 'deltaProject':
    // Delta Project's track: the fewest steps the server allows, and its target-bearing reward waived (no follow-up
    // pick to answer — the seat's choice, which the server honours by contract).
    return {type: 'deltaProject', amount: (prompt.validSteps ?? [0])[0], waiveReward: true} as unknown as WireResponse;
  // THE HYDRONETWORK's OTHER DOORS (CI's autopilot on `a3c1a4cd33`, game 209 — the duo's second seat stood on
  // «Choose a player to push back on the Hydronetwork» with no answer, ten minutes, STUCK): the first legal target of a
  // push-back / a blockade (none — the push-back's own «no target»), the first claimable stage of a reward.
  case 'deltaEspionage': {
    const target = prompt.projection?.targets?.find((t) => t.legal === true);
    return (prompt.projection?.hasLegalTarget === true && target !== undefined ?
      {type: 'deltaEspionage', target: target.color} : {type: 'deltaEspionage'}) as unknown as WireResponse;
  }
  case 'deltaBlockade': {
    const target = prompt.projection?.targets?.find((t) => t.legal === true);
    expect(target, `a blockade with no legal target: ${describePrompt(prompt)}`).toBeDefined();
    return {type: 'deltaBlockade', target: target?.color} as unknown as WireResponse;
  }
  case 'deltaStageReward':
    return {type: 'deltaStageReward', position: (prompt.claimable ?? [0])[0]} as unknown as WireResponse;
  // Ares' planetary-event thresholds: shift nothing (every delta 0 — inside the server's −1 … +1).
  case 'aresGlobalParameters':
    return {type: 'aresGlobalParameters', response: {lowOceanDelta: 0, highOceanDelta: 0, temperatureDelta: 0, oxygenDelta: 0}} as unknown as WireResponse;
  // A delegate's owner (a neutral or the seat's own): the first the server offers.
  case 'delegate':
    return {type: 'delegate', player: (prompt.players ?? ['NEUTRAL'])[0]} as unknown as WireResponse;
  default:
    // NAME what it could not answer. A seeder that silently guesses is worse
    // than one that stops: the spec would fail somewhere else entirely.
    expect(false, `the API seeder has no answer for ${describePrompt(prompt)} — ` +
      'either teach it here or put this spec on {via: \'ui\'}').toBeTruthy();
    return {type: 'option'};
  }
}

/**
 * Drive the pregame OVER THE API until the player stands on the ACTION MENU.
 *
 * One round = one prompt answered = one request. A whole solo pregame is 2–7
 * of them (corp → [pay] → [preludes + their effects] → [corp first action]),
 * i.e. under a second — against minutes of keyboard for the same state.
 *
 * `until: 'startRelease'` stops one prompt EARLIER, with the corporation's
 * mandatory first action still live, for a spec whose subject IS that prompt —
 * the same meaning the stop has on the UI path.
 */
export async function seedGameOverApi(
  request: APIRequestContext,
  playerId: string,
  plan: SeedPlan = {},
  maxRounds = 40,
): Promise<void> {
  let model = await fetchPlayerModel(request, playerId);
  let last: WirePrompt | undefined;
  for (let round = 0; round < maxRounds; round++) {
    // NOTHING TO ANSWER is a WAIT, never a round. A solo human answers
    // synchronously, so an empty `waitingFor` means the table is busy with
    // someone else — a MarsBot taking its turn, or another seat in a
    // multiplayer seed. Spending answer-rounds on that would let a slow bot
    // exhaust the budget and report «stuck» about a game that was merely
    // thinking; the budget must bound the CONVERSATION, not the machine.
    for (let waited = 0; model.waitingFor === undefined && waited < 60; waited++) {
      await new Promise((r) => setTimeout(r, 500));
      model = await fetchPlayerModel(request, playerId);
    }
    const prompt = model.waitingFor;
    expect(prompt, `the table never came back to this player (phase ${model.game?.phase})`).toBeDefined();
    if (prompt === undefined) {
      return;
    }
    last = prompt;
    if (isActionMenuTitle(promptTitle(prompt))) {
      return;
    }
    if (plan.until === 'startRelease' && prompt.startGamePrompt?.kind === 'corporationInitialAction') {
      return;
    }
    model = await sendPlayerInput(request, playerId, answerPrompt(prompt, plan));
  }
  expect(false, `the API seed never reached the action menu in ${maxRounds} rounds — ` +
    `stuck on ${describePrompt(last)} (phase ${model.game?.phase})`).toBeTruthy();
}

/**
 * Open the console-native shell on a player id and wait for its FIRST USABLE PAINT.
 * The budget is a LOAD allowance (a 4K viewport inside a full parallel run
 * genuinely takes tens of seconds to paint), never a behaviour assertion —
 * every behavioural wait after this point is structural.
 */
export async function openConsole(page: Page, playerId: string, query = ''): Promise<void> {
  await timed('boot', async () => {
    let t = Date.now();
    await page.goto(`/player?id=${playerId}&console=1${query}${fastBootQuery()}`);
    await page.waitForSelector('.con-start__frame, .con-root', {timeout: 90_000});
    noteTiming('bootShell', Date.now() - t);
    t = Date.now();
    await page.waitForSelector('.con-load', {state: 'detached', timeout: 45_000}).catch(() => {});
    noteTiming('bootLoad', Date.now() - t);
    t = Date.now();
    // The session-wide GPU warm-up paints the real console underneath its veil,
    // so `.con-root` (and even the live hand dock) can exist while the first key
    // still races the warm-up's top-layer surface. The veil's unmount is the
    // structural boundary between "painted" and "ready for the spec to drive".
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 150_000});
    noteTiming('bootVeil', Date.now() - t);
  });
}

/**
 * THE SUMMARY IS THE RING'S HOME — climb back up to it before walking.
 *
 * A route (the score explorer, the bot screen, the printed board) owns the
 * d-pad while it is open, so a ring walk started from inside one moves nothing.
 * B climbs ONE level, and on the summary itself B closes the whole workspace —
 * so this only ever presses while the summary is NOT up.
 */
async function infoSummaryUp(page: Page): Promise<void> {
  await pressUntilVisible(page, 'Escape', '.con-info .con-info__layout', {tries: 3, settleMs: 700});
}

/**
 * THE INFORMATION WORKSPACE'S SUMMARY RING — walk it until `zone` is the
 * focused stop, and say whether it got there.
 *
 * ⚠️ THE DEDICATED BUTTONS ARE GONE. «Экран бота» answered R3 (`KeyV`) and the
 * seat's «РАЗЫГРАНО» answered X while the panel stood; the summary rework made
 * BOTH of them ordinary ring stops — `infoRoute.ts` says it in as many words
 * («a ring stop like every other — no dedicated button opens it any more»), and
 * the shell simply stopped listening. Eighteen MarsBot probes went on pressing
 * the retired verbs and reported the CONSEQUENCE («the corporation slot stands
 * in the bot tableau» — element not found) three screens from the cause.
 *
 * The stops are DATA, never a hop count: the satellite disappears for a seat
 * with no extra-resource sources (`infoZoneFocusable`), the human-only pair is
 * absent on the bot, a parliament or a campaign adds a plate — so the walk never
 * counts presses. ⚠️ THE SUMMARY IS A DOSSIER OF TWO TIERS (TR60 — the heroes
 * over the plates, `infoRoute.INFO_SUMMARY_TIERS`): a vertical press crosses to
 * the zone standing NEAREST under / over the focused one, so a memorised key
 * sequence lands wherever the table's composition puts it. The walk reads the
 * zones' own GEOMETRY instead: each step goes toward the target's centre on the
 * dominant axis first, the other axis when that one does not move, and any move
 * that moves at all when neither does. The satellite is rail chrome and carries
 * no `[data-zone]`, so its own focused marker (`.con-res-aux--focused`) and its
 * column's box name it.
 */
export async function focusInfoZone(page: Page, zone: string): Promise<boolean> {
  const at = async () => await page.evaluate(() => {
    if (document.querySelector('.con-res-aux--focused') !== null) {
      return 'extras';
    }
    return document.querySelector('.con-info__zone--focused')?.getAttribute('data-zone') ?? '';
  });
  for (let i = 0; i < 16; i++) {
    const from = await at();
    if (from === zone) {
      return true;
    }
    const order = await page.evaluate(([a, b]) => {
      const rectOf = (z: string) => (z === 'extras' ?
        document.querySelector('.con-res-aux') :
        document.querySelector(`.con-info [data-zone="${z}"]`))?.getBoundingClientRect();
      const ra = rectOf(a);
      const rb = rectOf(b);
      const all = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
      if (ra === undefined || rb === undefined) {
        return all;
      }
      const dx = (rb.left + rb.width / 2) - (ra.left + ra.width / 2);
      const dy = (rb.top + rb.height / 2) - (ra.top + ra.height / 2);
      const h = dx >= 0 ? 'ArrowRight' : 'ArrowLeft';
      const v = dy >= 0 ? 'ArrowDown' : 'ArrowUp';
      const first = Math.abs(dy) > Math.abs(dx) ? [v, h] : [h, v];
      return [...first, ...all.filter((k) => !first.includes(k))];
    }, [from, zone] as const);
    let moved = false;
    for (const key of order) {
      await press(page, key, 360);
      if (await at() !== from) {
        moved = true;
        break;
      }
    }
    if (!moved) {
      break;
    }
  }
  return await at() === zone;
}

/**
 * Open the bot's «ЭКРАН БОТА» hub (`.con-botscr__entry` ×2) from the
 * Information summary with the BOT seat on stage.
 *
 * The hub is the `botdoor` ring stop plus one A — see {@link focusInfoZone}
 * for why no key opens it directly any more.
 */
export async function openBotScreenHub(page: Page): Promise<void> {
  if (await page.locator('.con-botscr__entry').count() > 0) {
    return;
  }
  await infoSummaryUp(page);
  await focusInfoZone(page, 'botdoor');
  await pressUntilVisible(page, 'Enter', '[data-bot-entry="botBoard"]', {tries: 3, settleMs: 900});
  await page.locator('[data-bot-entry="botBoard"]').waitFor({state: 'visible', timeout: 15_000});
}

/**
 * Open the MarsBot PRINTED-BOARD detail (`.mb-tracks`) from Info Mode with
 * the BOT seat on stage.
 *
 * The Information rework made the bot board a ROUTE, not a verb: the `botdoor`
 * ring stop opens the «Экран бота» hub (`infoRoute 'botScreen'`), whose focus
 * ring starts on «Планшет бота» (`[data-bot-entry="botBoard"]`), and A descends
 * into the board detail. The bot-corp probes each pressed the pre-rework single
 * R3 and rotted together — one driver, so the NEXT route change is one edit.
 */
export async function openBotBoardDetail(page: Page): Promise<void> {
  await openBotScreenHub(page);
  // The hub's entrance at REST under the cursor (finite motion is a state `settle` waits out), then A on the default
  // focus → «Планшет бота», verified by the detail it opens; then the detail's own entrance at rest — never a guessed
  // 700 ms on either side.
  await settle(page).catch(() => undefined);
  // The DETAIL's mat — `.con-botboard` (the hub's door carries a MINIATURE of the same `.mb-tracks`, so a bare
  // `.mb-tracks` is already visible on the hub: a press verified by it was never pressed — CI 43884064237,
  // `console-amazonis-planitia-marsbot` measured the miniature's 16.8 px cells).
  await pressUntilVisible(page, 'Enter', '.con-botboard .mb-tracks', {tries: 3, settleMs: 900});
  await page.locator('.con-botboard .mb-tracks').waitFor({state: 'visible', timeout: 15_000});
  await settle(page).catch(() => undefined);
}

/**
 * Open the inspected seat's «РАЗЫГРАНО» table — the EMBEDDED one, inside the
 * Information workspace (`.con-info .con-played--embedded`).
 *
 * The same rework that retired R3 retired X here: the played table is the
 * `played` ring stop plus one A. The table itself is the ordinary
 * `ConsolePlayedOverlay` — for a bot seat its first family is the corporation
 * slot (`.con-played__botcorp`) and the focus seeds there, so the very next A
 * opens that card's fullscreen inspect, exactly as the retired verb did.
 */
export async function openInfoPlayedTable(page: Page): Promise<void> {
  if (await page.locator('.con-info .con-played--embedded').count() > 0) {
    return;
  }
  await infoSummaryUp(page);
  await focusInfoZone(page, 'played');
  await pressUntilVisible(page, 'Enter', '.con-info .con-played--embedded', {tries: 3, settleMs: 900});
  await page.locator('.con-info .con-played--embedded').waitFor({state: 'visible', timeout: 15_000});
  await settle(page); // the table's own entrance (and its hero-slot warm-up) lets go
}

/**
 * Corporations a probe whose subject is NOT the corporation must avoid.
 *
 * Two different reasons, one effect — something stands between the boot and
 * the spec's own first press: a MANDATORY first action opens its own composer
 * and gates the turn behind a confirm; Helion's heat-as-M€ turns even a 1 M€
 * action into a full payment prompt.
 */
export const CORP_WITH_FIRST_ACTION: ReadonlyArray<string> = [
  'Inventrix', 'Tharsis Republic', 'CrediCor', 'United Nations Mars Initiative', 'Helion',
  // Colonies: the first action asks «Select colony tile to add» — a prompt
  // the generic API driver has no answer for.
  'Aridor'];

/**
 * Pick a corporation that lets the game start CLEAN (see
 * `CORP_WITH_FIRST_ACTION`). Falls back to «any corporation» when the deal
 * offers nothing else — a started game beats a skipped test, and the spec's
 * own retries absorb the extra prompt.
 */
export async function pickCalmCorporation(page: Page): Promise<string> {
  const offered = await offeredCards(page);
  const calm = offered.find((c) => !CORP_WITH_FIRST_ACTION.includes(c));
  if (calm === undefined) {
    await fillPicks(page, 1);
    return (await pickedCards(page))[0] ?? '';
  }
  await pickCards(page, [calm], ringWalk(offered.length, 1));
  return calm;
}

/**
 * A move budget that WALKS THE WHOLE RING with room to spare.
 *
 * `pickCards`' default of 20 is exactly the size of the test-mode projects
 * deal, and the subject card is as likely to be the LAST slot as the first —
 * so the default could only reach it if every single press landed. It didn't
 * (4K, tv profile): «Search For Life must be bought (offered: … Search For
 * Life)» — the deal HAD it, the walk merely ran out of steps one slot short.
 * The budget must therefore be the ring size plus the picks plus slack, never
 * a constant that happens to match one deal size.
 */
function ringWalk(offered: number, picks: number): number {
  return offered + picks + 6;
}

/**
 * The `onStep` hook for «a calm corporation, and buy exactly these projects».
 * The overwhelmingly common shape: the spec's subject is a card it needs IN
 * HAND, and everything else about the wizard is noise.
 *
 * The empty-offer early return is not defensive noise: `kind` comes from the
 * breadcrumb, and the DEPLOYMENT keeps saying «Проекты» after the last step
 * pane is gone (see {@link deploymentActive}). Asserting there would blame the
 * deal for a card the wizard has already bought — the loudest possible lie a
 * setup helper can tell. The walk's own early return catches this a round
 * earlier; this closes the frame-sized race between the two checks.
 */
export function buyProjects(cards: ReadonlyArray<string>): NonNullable<WalkOptions['onStep']> {
  return async (page: Page, kind: StepKind) => {
    if (kind === 'corporation') {
      await pickCalmCorporation(page);
    } else if (kind === 'project') {
      const offered = await offeredCards(page);
      if (offered.length === 0) {
        return;
      }
      const picked = await pickCards(page, cards, ringWalk(offered.length, cards.length));
      for (const card of cards) {
        expect(picked, `${card} must be bought (offered: ${offered.join(', ')})`).toContain(card);
      }
    }
  };
}

/**
 * The start workspace has RELEASED the screen: the pregame is over and the
 * board home owns the input.
 *
 * VISIBILITY, never a node count — `startSceneGone` carries the whole argument
 * (`ConsoleShell.vue:2395`, `ConsoleStartScene.vue:26`): the scene stays
 * MOUNTED for the rest of the game, so «is the wizard done» has no answer in
 * the DOM tree, only in what is painted.
 *
 * It DRIVES while it waits, with the deployment's own primitives: a start that
 * is still standing is still owed something (a card, the purchase item, a
 * reveal), and a blind Enter would be swallowed by the commit guard and burn
 * the budget describing the wrong screen.
 */
export async function waitForStartRelease(page: Page, maxMs = 60_000): Promise<void> {
  const started = Date.now();
  const firstActionStage = page.locator('.con-start__firstact');
  while (Date.now() - started < maxMs && !await startSceneGone(page)) {
    // The corporation's mandatory FIRST ACTION is the workspace's own final
    // conditional stage now — a corp that owes one HOLDS the workspace (that
    // is the point), so the stage STANDING is this stop's arrival, exactly
    // like the prompt being live is on the API path.
    if (await firstActionStage.count() > 0) {
      return;
    }
    await playStartQueue(page, {plays: 2});
    await pollPause(page, 400);
  }
  expect(await startSceneGone(page) || await firstActionStage.count() > 0,
    `the start workspace never released — still showing ${JSON.stringify(await visibleSurfaces(page))}`)
    .toBeTruthy();
}

/** How far the pregame drives before it hands the page over to the spec. */
export type BootStop =
  /**
   * …until the BOARD HOME is live: the hand dock takes presses and nothing is
   * holding the screen. The default — «just give me a live game».
   */
  'boardHome' |
  /**
   * …only until the start workspace would RELEASE. For a spec whose subject is
   * the very first thing the game asks — the corporation's mandatory first
   * action. A corp that owes one now HOLDS the workspace on its own «ПЕРВОЕ
   * ДЕЙСТВИЕ» stage (the flow's final conditional stage), so this stop arrives
   * either at the released scene (no first action) or at that standing stage.
   * Driving on to the board home would ANSWER the prompt by design, and the
   * spec would then hunt for a stage its own setup had already resolved.
   */
  'startRelease';

/**
 * HOW the spec gets its game.
 *
 *  · `'api'` (DEFAULT) — the pregame is ANSWERED over `player/input` and the
 *    console then opens on an already-playable board. Same endpoint, same
 *    responses and same rules as the real client; seconds instead of minutes,
 *    and none of the boot's load-sensitivity.
 *  · `'ui'` — the wizard is WALKED with the keyboard, exactly as before. The
 *    ONLY correct mode for a spec whose SUBJECT is the pregame itself: the
 *    start scene, the deal cinematic, the summary, the deployment queue, the
 *    delivery/arrival beat. If a spec asserts anything about those, it belongs
 *    here — the API path never produces them, because the game is already
 *    running before the first paint.
 */
export type BootVia = 'api' | 'ui';

export type BootOptions = {
  /** The game to create (`soloGameConfig(...)`); default: the plain solo one. */
  config?: Record<string, unknown>,
  /** English `CardName`s the deal must offer AND the pregame must buy. */
  cards?: ReadonlyArray<string>,
  /** Extra query on the player URL (`&consoleProfile=tv`, …). */
  query?: string,
  /** Deal search: first seed + the step between attempts. */
  seed?: number,
  step?: number,
  /**
   * Override the per-step WIZARD hook (a prelude game picks its own preludes).
   * A hook is a KEY SCRIPT by definition, so passing one implies `via: 'ui'`
   * unless the spec says otherwise — the API path expresses the same intent
   * with `corporation` / `preludes` / `cards`.
   */
  onStep?: WalkOptions['onStep'],
  /** Play this card FIRST (the pregame's prelude choice / deployment queue). */
  first?: string,
  /** A solo colony pick must not eat this colony. */
  keepColony?: string,
  /** Where the road ends (see {@link BootStop}). */
  until?: BootStop,
  /** How the game is obtained (see {@link BootVia}); default `'api'`. */
  via?: BootVia,
  /** API path: take THIS corporation instead of any calm one. */
  corporation?: string,
  /** API path: take THESE preludes (a prelude game). */
  preludes?: ReadonlyArray<string>,
  /** API path: buy this many projects in total (see {@link SeedPlan.buy}). */
  buy?: number,
};

/**
 * THE PREGAME IN ONE CALL — create the game, get it to the point where the
 * spec's own story begins, and open the console there.
 *
 * This is the "intermediate path" every console probe used to hand-roll: a
 * `goto` + a first-paint budget, then a key script that alternated A / RT and
 * decided the wizard was over by COUNTING `.con-start__frame` nodes. That last
 * predicate is the one the app explicitly invalidated (MOUNTED != VISIBLE —
 * `ConsoleShell.vue:2395`), and thirteen specs failed together on it while the
 * game underneath had booted perfectly. There is now ONE road, and the next
 * start-flow rework is adapted here instead of in thirteen files.
 *
 * By DEFAULT that road is the API one (see {@link BootVia}): the walk is SETUP,
 * never the subject, and simulating a keyboard for minutes to reach a state the
 * server hands out in one request bought nothing but false failures. A spec
 * whose subject IS the pregame passes `via: 'ui'` and gets the walk unchanged.
 *
 * Returns the player id — a spec that then talks to the API (or writes a
 * per-participant localStorage pref) needs it.
 */
/**
 * BOOT A GAME FROM A FIXTURE — state is DECLARED, not clicked (phase 4 of
 * docs/E2E_ARCHITECTURE_REWORK.md). Posts a generated `SerializedGame`
 * (tests/e2e/fixtures/*.json — regenerate with `npm run e2e:fixtures`) to the
 * loopback-gated /api/dev/load-game, which remaps every id and rides the SAME
 * `Game.deserialize` path a real save rides, then opens the console on the
 * resumed prompt. Costs one request + one page load — a spec whose subject
 * lives in the late game stops replaying the game to reach it.
 */
export type FixtureName = 'solo-actions' | 'parliament-last-sitting' | 'astra-mechanica-return' | 'nomads-remote-move' | 'parliament-colony-venus-assembly' | 'journal-chips' | 'first-action-owed-late' | 'first-action-owed-opening' | 'first-action-philares-opening' | 'scenario-delta' | 'scenario-choices' | 'scenario-parliament' | 'scenario-colonies' | 'scenario-board' | 'scenario-opening' | 'scenario-banner' | 'scenario-bot-attack' | 'scenario-science' | 'scenario-venus' | 'scenario-cities' | 'scenario-ares' | 'scenario-politics' | 'scenario-politics-2' | 'scenario-career' | 'scenario-amazonis' | 'scenario-preludes' | 'finale-diverted' | 'finale-diverted-bare' | 'colony-host-handover' | 'bot-polder' | 'bot-insurance' | 'bot-shipyard' | 'bot-boiler' | 'bot-lab' | 'bot-imprint' | 'bot-rumours' | 'bot-leverage' | 'solo-pre-endgame' | 'venus-trade' | 'venus-trade-delegates' | 'venus-trade-unity' | 'venus-trade-unity-bonus' | 'venus-trade-unity-bonus-2p' | 'field-venus-unity-trade' |
  // P90 Venus Trade Hub: the card's answer to a trade — a colony trade (`venus-trade-hub`) and a dock's (`-dock`).
  'venus-trade-hub' | 'venus-trade-hub-dock' |
  // P46 Colony Trade Hub: the card's answer to ANY colony built — blue's own build, red's, MarsBot's (B18).
  'colony-trade-hub' | 'colony-trade-hub-rival' | 'colony-trade-hub-bot' |
  // P44 Atmospheric Enhancers: the prelude's «ВАРИАНТ» step in WG Project's «ВЫБОР ПРОЛОГА» stage (`-maxed`: the temperature at max).
  'atmospheric-enhancers-wg' | 'atmospheric-enhancers-wg-maxed' |
  // TR69 «ФИНАЛ — ЭТО ЦЕРЕМОНИЯ»: saturated pre-endgame tables (every base score category, the winner not the viewer).
  'finale-rich-5p' | 'finale-rich-2p' | 'finale-rich-bot' |
  // «ЦЕЛЬ НА СТОЛЕ — ОДНА ЗОНА»: Ants against two players' microbe cards and MarsBot's Enceladus storage.
  'table-target-ants-bot' |
  'table-target-virus-bot' |
  // «Информация» polish: two humans + MarsBot, the Hydronetwork, card penalties, generation 10, blue with 40 played cards
  // over every zone, scores public — the worst honest case of every summary zone at once.
  'info-dossier-rich' |
  // TR69 Floating Biodomes: both variants live (Dirigibles beside it) · both refused · the oxygen at its maximum.
  'floating-biodomes' | 'floating-biodomes-dead' | 'floating-biodomes-maxo2' |
  // TR55 Nuclear Warhead Utilization and the iteration «ЯЧЕЙКА ПО — КАЖДОЕ ОЧКО ИЗ СВОЕЙ ПРИЧИНЫ»: the card playable
  // (the Industrialists rule) / locked (the Reds rule); the score cell's other sources with blue on the move (a
  // milestone, an action's fighter); a foreign greenery beside blue's city (red on the move) — docs/claude/console/score-cell.md.
  'nuclear-warhead-utilization' | 'nuclear-warhead-locked' | 'vp-cell-sources' | 'vp-cell-rival' |
  'overclocked-equipment' | 'overclocked-equipment-locked' | 'overclocked-equipment-energy' |
  'diaspora-movement' | 'diaspora-movement-locked' |
  'red-tourism' | 'red-tourism-zero' |
  // T14 Supported Research — the Scientists rule, a play that asks nothing; the pre-select stand (ledger CC): one floater
  // holder · two microbe holders · an optional plant removal · one player target · the Mappers' self-target.
  'supported-research' | 'preselect-sole' |
  // T15 Wildlife Dome — the staged board's stand (ledger CD): the Greens rule, blue's city + greenery + Herbivores · the
  // oxygen at its maximum · no free cell (T15 not playable) · a standard City with Pets on the table · Ice Asteroid with
  // one ocean left (PL-595).
  'wildlife-dome' | 'wildlife-dome-o2max' | 'wildlife-dome-noroom' | 'sp-city-pets' | 'oceans-one-left' | 'flooding-staged' | 'hi-tech-lab' |
  // T03 Cultural Metropolis — two doors (the city's staged cell, then the live vote for 2): Unity rules · locked
  // («1 of 2») · Unity rules with ONE delegate in the reserve («Делегатов в резерве: 1 из 2»).
  'cultural-metropolis' | 'cultural-metropolis-locked' | 'cultural-metropolis-reserve' |
  // R38 Lakefront Resorts — the first classic corporation adapted in place (ledger CI): blue on Lakefront, two oceans
  // beside the free land 12, blue on the move.
  'lakefront-resorts' |
  // R14 Terralabs Research — the second: blue on TerraLabs (the 1 M€ price) at a generation's end, solo and drafting.
  'terralabs-research' | 'terralabs-research-draft' |
  // R07 Pristar — the last: the rating cell's mark (waiting / spent), the veto's second mark, the generation scene's hook token.
  'pristar' | 'pristar-raised' | 'pristar-production' | 'pristar-production-raised' | 'pristar-veto' |
  // R33 Utopia Invest — the third: the six-variant palette (three live · one live, seeded · none — the action refused).
  'utopia-invest' | 'utopia-invest-sole' | 'utopia-invest-dead' |
  // T05 Event Analysts — influence beyond the Career (ledger CG).
  'event-analysts' | 'event-analysts-played' | 'event-analysts-locked' |
  // T07 Martian Media Center — the action as the STAGED vote door for 3 M€ (ledger CH): live · 2 M€ · no resolution up
  // for a vote · an empty reserve · the card in hand with ONE delegate on Mars First's resolution («1 of 2»).
  'martian-media-center' | 'martian-media-center-poor' | 'martian-media-center-quiet' | 'martian-media-center-reserve' | 'martian-media-center-hand' |
  // CH · the journal's chronicle stand — a two-seat base table whose generation 1 was PLAYED (skips, an action, a search
  // draw, another seat's turn, the income), generation 2 open with blue on the move.
  'journal-chronicle' |
  // T06 GMO Contract — the contract on the table (Lichen · Ecology Research · Pets in hand) · in hand · locked.
  'gmo-contract' | 'gmo-contract-hand' | 'gmo-contract-locked' |
  // T09 PR Office — Unity rule (playable, «+1 TR · +3 M€») · locked («1 of 2»).
  'pr-office' | 'pr-office-locked' |
  // TR56 Robotics Factory and the iteration «КУДА ЛЯЖЕТ»: three kinds of holders (mechs · fighters · floaters ×2); the
  // floaters only; no holder of any kind; Construction Mechs paying for the Building tag; the Reds ruling.
  'robotics-factory' | 'robotics-factory-one' | 'robotics-factory-none' | 'robotics-factory-mechpay' | 'robotics-factory-locked' |
  // TR57 Mining Mechs: the play · the action's two tiles behind one price · «1 из 2 мехов» (PL-197) · the Reds' refusal.
  'mining-mechs' | 'mining-mechs-action' | 'mining-mechs-short' | 'mining-mechs-locked' | 'mining-mechs-split' |
  // TR58 Reprocessing Plant: the action's two PRICE tiles and one result · Stormcraft's heat split asked before the commit ·
  // no floater holder (both variants closed, «no holder» first) · the Reds' refusal.
  'reprocessing-plant' | 'reprocessing-plant-stormcraft' | 'reprocessing-plant-none' | 'reprocessing-plant-locked' |
  // TR53 Frontier Labs and the iteration «ресурс на карту — один стандарт»: the card with four holders (one a near
  // miss); the FIELD's live pick and silent arrival (a printed microbe / an Ares animal with two holders each, a printed
  // data with one); a foreign trade on blue's Titan (red on the move) — docs/claude/prompts/project-tr53-frontier-labs.md.
  'frontier-labs' | 'receive-board' | 'receive-colony' | 'titan-split-trade' | 'hydro-terminal' | 'hydro-floodgates-mix' | 'hydro-terminal-2p' | 'field-hydro-terminal' |
  // Arabia Terra's own cells on the REAL board: printed DATA (two holders → a pick), SCIENCE (one holder), the energy-production cove.
  'arabia-receive' |
  // …and two seats on it: red's greenery on the energy-production cove — the REMOTE landing of a printed production bonus.
  'arabia-rival' |
  'hollandia-zone' | 'hollandia-marsbot' |
  // Amazonis Planitia (the eleven-row board, phase 1): every track one step below a bonus it prints, and its longer tracks' last steps.
  'amazonis-planitia-bonuses' | 'amazonis-planitia-finish' |
  // …phase 2: MarsBot on the EXTENDED board (25-cell rows, the 16-cell Venus row), one row already in the late reserve, BF5 in the deck.
  'amazonis-planitia-marsbot' |
  // «Random tile placement» with the bot (2026-11-07): a shuffled Tharsis, the bot seated, blue on the move.
  'marsbot-shuffled-board' |
  // The FIELD's first-action stage (phase 2 of the start director): four real tables saved ON the `corporationInitialAction` prompt.
  'field-first-action-inventrix' | 'field-first-action-vitor' | 'field-first-action-celestic' | 'field-first-action-inventrix-owner' |
  // The first field CURE of the start director (2026-10-31 21:48): the deployment's last prelude played, the menu asked, the scene standing empty.
  'field-start-deploy-leave' | 'field-start-deploy-param' | 'hydro-terminal-surge' | 'hydro-greens' | 'staged-interposer' | 'staged-hazard' | 'supercapacitors' | 'supercapacitors-one' | 'info-rich-lists' | 'finale-rich-lists' | 'rival-search-for-life' | 'parliament-tie-verdict' |
  // The Redux Vesta trade: TWO holders of different kinds (asteroids, fighters) → a real pick whose card decides the kind.
  'vesta-trade' |
  // Colony polish 1 — several settlements on Pluto («draw 1, then discard 1» per settlement): blue trades with 2 / 3
  // of its own cubes there (a hand of three); `-foreign` red trades (blue owns 2, a hand of three); `-empty-hand` the
  // same foreign table with blue's hand empty (each cycle's discard decides itself).
  'pluto-settlements-2' | 'pluto-settlements-3' | 'pluto-settlements-foreign' | 'pluto-settlements-empty-hand' | 'miranda-remote-bonus' | 'law-suit-live' | 'npc-ocean-greens' | 'npc-remote-ocean-draw' |
  // Colony polish 2 — the WIDE tables: 3 income cards + 2 places (the owner's 4K frame), 4 income cards + 3 places.
  'pluto-settlements-2-wide' | 'pluto-settlements-3-wide' |
  'play-scale-card' | 'effect-forecast' |
  // X87 Shipment to Earth: a solo action phase with the card in hand, 5 plants / 4 steel / 30 M€, two plain Earth tags
  // in the tableau — the price the play takes OFF THE RAIL leaves into the standing card before it lifts (PL-107).
  'shipment-to-earth' |
  // TR09 EVA Mechs: blue holds the card with 2 mechs, 1 energy, 3 M€ and Trans-Neptune Probe in hand (docs/TURMOIL_REDUX_EVA_MECHS.md).
  'eva-mechs' |
  // The variant choice of a card action — ONE printed row, SEVERAL branches: blue holds Atmo Collectors (2 floaters:
  // «аэростат → 2 титан / 3 энергия / 4 тепло») and Asteroid Rights (1 asteroid: «астероид → производство M€ ИЛИ 2 титан»).
  'variant-tiles' |
  // X77 Public Plans in blue's hand beside five plain cards — the multi hand pick of a play («reveal any number of OTHER cards»).
  'public-plans' |
  // A PLAYER target pick of a play: Asteroid Mining Consortium in blue's hand, three seats producing titanium (3 / 2 / 6).
  'player-pick' |
  // TR25 Exclusive Colony: blue holds the card with 30 M€ and Unity's access; Luna at its printed limit (red ×2, blue ×1,
  // marker on cell 3), Titan with one cube of blue's and two floater holders, red's fleet on Ceres, Enceladus inactive
  // (docs/TURMOIL_REDUX_EXCLUSIVE_COLONY.md).
  'exclusive-colony' |
  // TR02 Political Science: the assembly gate with blue's card in the tableau and TWO of blue's delegates on the Greens'
  // loser — the renewal's `card-effect` (docs/TURMOIL_REDUX_POLITICAL_SCIENCE.md).
  'political-science-assembly' |
  // TR03 Political Donation: blue's action phase with the card in hand, 20 M€, the lobby cube and a full reserve; the
  // Industrialists' area empty and Mars First's at 2 of 3 (docs/TURMOIL_REDUX_POLITICAL_DONATION.md).
  'political-donation' |
  // TR04 Minority Representation: blue's action phase with the card in hand, 10 M€, blue's marker on step 1 and red's on
  // step 3, a «gain 1 TR» chairman quest open (docs/TURMOIL_REDUX_MINORITY_REPRESENTATION.md).
  'minority-representation' |
  'political-alliance' | 'political-alliance-locked' |
  // TR06 Water Hauling: blue's action phase with the dock in its tableau, two free fleets, 6 energy (two fees) and no other fee;
  // six colonies open, a quiet government (docs/TURMOIL_REDUX_WATER_HAULING.md).
  'water-hauling' |
  // TR26 UNMI Liner: blue's action phase with BOTH docks in its tableau (the liner and Water Hauling), three free fleets, 9 energy
  // (three fees), six colonies open and the Greens ruling — every TR step pays 2 M€ (docs/TURMOIL_REDUX_WATER_HAULING.md §9).
  'unmi-liner' |
  // TR28 Earth Army Contract: blue's action phase with the card played and ONE fighter on it (the action converts: +1,
  // −2, +1 TR), 20 M€, the Greens ruling — the TR step pays 2 M€ (docs/claude/console/workspace-band.md § ACTION COMMIT).
  'earth-army-contract' |
  // PL-001 for plays: blue's action phase with three TR plays in hand (Bribed Committee — an event, Terraforming
  // Ganymede, Magnetic Field Dome — a production wave first), 60 M€, the Greens ruling — every TR step pays 2 M€.
  'play-tr-reward' |
  // TR29 Spaceship Recycling: blue's action phase with the card (2 fighters), Formula Zero (1 fighter), EVA Mechs (1 mech) and
  // Mech Sports (0), no titanium, a quiet government — the source and the target are both choices (§ ACTION COMMIT).
  'spaceship-recycling' |
  // The polish remediation iteration № 1: Aerial Mappers ×1 + Dirigibles ×2 + Caretaker Contract in blue's tableau,
  // Venus Governor in hand on 3 M€ (one floater pays) — the owner's two P0 classes on one Venus table.
  'aerial-mappers' |
  // TR27 Aurora Station: a Venus Next table, blue's action phase with the station played (its city on the Venus
  // flank) and Floating Habs (1 floater) beside it — the reward's target is a CHOICE; one free fleet, 3 energy
  // (docs/TURMOIL_REDUX_WATER_HAULING.md §10).
  'aurora-station' |
  // TR07 Colony Sponsors: blue's action phase with the card in hand, 10 M€, blue's colony on Luna (track at cell 3), Ceres at
  // its top, Titan inactive, Europa and Io candidates; a quiet government (docs/TURMOIL_REDUX_COLONY_SPONSORS.md).
  'colony-sponsors' |
  // TR10 Fringe Colony: blue's action phase in generation 4 with the card in hand, 30 M€; Ceres and Europa empty, Io with
  // red's colony, Callisto with red's fleet; Luna and Titan in the reserve (docs/TURMOIL_REDUX_FRINGE_COLONY.md).
  'fringe-colony' |
  // TR13 Political Think Tank: blue's action phase with the card in its tableau (action unused), 12 M€; the deck's TOP is
  // pinned after the deal — Martian Census (TR15 — Mars First, a MATCH, the game's own copy moved to the top) or, in the
  // -miss table, the dealt top card (no party requirement: a MISS) (docs/claude/turmoil-redux-cards-progress.md).
  'political-think-tank' | 'political-think-tank-miss' |
  // Two plain resource-paying blue actions (Electro Catapult: 1 steel → 7 M€; Space Mirrors: 7 M€ → +1 energy
  // production) in a solo action phase — the ACTION COMMIT's reward wave onto the rail's own rows.
  'rail-reward-action' |
  // T09 flights, iteration 2 — the OWNER'S table: solo against MarsBot (Meteor Shower first), Electro Catapult · Space
  // Mirrors · Caretaker Contract; `-second`: the catapult ENDS the turn, the bot's turn lands inside the commit's flight.
  'price-fold-bot' | 'price-fold-bot-second' | 'floodgates-blockade-then-action' |
  // ACTIONS THAT CHANGE NOTHING (2026-10-15): a finished planet, three card actions the server proves futile and a
  // futile heat conversion (`-only`), plus a useful pair and a blocked card beside them (`-mixed`).
  'futile-only' | 'futile-mixed' |
  // A resource short of the next point (Ants 0 → 1 microbe, 1 VP per 2): a neutral VP chip, never «no effect».
  'vp-threshold' |
  // TR15 Martian Census: blue's action phase with the card in its tableau holding 3 data (branch B live, unused), the
  // free delegate in the lobby, a full reserve; the voting area pinned [Industrialists · Mars First · Greens]
  // (docs/TURMOIL_REDUX_MARTIAN_CENSUS.md).
  'martian-census' |
  // TR23 Habitat Science: blue's action phase with the card in its tableau holding 4 data (the action live), colonies on
  // Luna · Titan · Miranda · Pluto, ONE floater holder (Dirigibles), a hand of three; the ledger reads Luna · Miranda ·
  // Pluto · Titan — the order the engine pays (docs/TURMOIL_REDUX_HABITAT_SCIENCE.md).
  'habitat-science' |
  'venusian-census' |
  // TR14 Re-settlement: blue's action phase with the card in hand, 20 M€ and Mars First's access by delegates; blue's city on
  // 16 (one greenery) may move — to 24 (a plant, an ocean, two greeneries) among others — its city on 62 is walled in
  // (docs/TURMOIL_REDUX_RE_SETTLEMENT.md).
  're-settlement' |
  // TR21 Arboretum: blue's action phase with the card in hand, 30 M€, Mars First's access by delegates; Vector Computations
  // (2 data) and Martian Fiber in the tableau; the cell 17 beside blue's city 16, red's 11 and red's stack of two on 24
  // (4 data), the cell 48 beside no city (docs/TURMOIL_REDUX_ARBORETUM.md).
  'arboretum' |
  // TR30 Red Museum: blue's action phase, 40 M€, the museum (0 data) and Martian Fiber on the table, Nuclear Zone in hand;
  // the clean cell 17, the cell 50 beside an ocean on 43, the clean cell 47, red's greenery on 61 (cards/tilePayout.ts).
  'red-museum' |
  // TR36 Council Seat: blue's action phase with the card in hand and 20 M€, the Greens ruling by the starting rule; the
  // voting area [the Reds' card — TWO of blue's cubes (the requirement), the Scientists' — ONE (the lowered law's subject),
  // Mars First's — red's cube only]; Tardigrades on blue's table so the Scientists' action has a holder
  // (docs/TURMOIL_REDUX_COUNCIL_SEAT.md).
  'council-seat' |
  // TR62 Tharsis Alliance: the Greens ruling by the starting rule, the voting area [Mars First · the Reds · the Scientists]
  // (quiet cards, red's cube on the Scientists). `tharsis-alliance` — TR62 and Reds News Outlet in hand, TWO of blue's
  // cubes on Mars First; `-dormant` — TR62 on the table, no cube on either; `-council` — TR62 + Council Seat on the table,
  // ONE cube on Mars First; `-enact` — TR62 on the table, the sitting's first gate with Mars First winning (red 3 cubes)
  // (docs/TURMOIL_REDUX_THARSIS_ALLIANCE.md).
  'tharsis-alliance' | 'tharsis-alliance-dormant' | 'tharsis-alliance-council' | 'tharsis-alliance-enact' |
  // TR63 Eden Alliance: the Greens ruling by the starting rule, the voting area [Unity · the Reds · the Scientists] (quiet
  // cards, red's cube on the Scientists). `eden-alliance` — TR63 in hand; `-enact` — TR63 on the table, the sitting's
  // first gate with Unity winning (red 3 cubes) (docs/TURMOIL_REDUX_EDEN_ALLIANCE.md).
  'eden-alliance' | 'eden-alliance-enact' | 'eden-alliance-enact-remote' |
  // TR64 Promethean Alliance: the Greens ruling by the starting rule, the voting area [the Scientists · the Reds · Unity]
  // (quiet cards, red's cube on Unity). `promethean-alliance` — TR64 in hand, TWO of blue's cubes on the Scientists;
  // `-enact` — TR64 on the table, the sitting's first gate with the Scientists winning (red 3 cubes)
  // (docs/TURMOIL_REDUX_PROMETHEAN_ALLIANCE.md).
  'promethean-alliance' | 'promethean-alliance-enact' |
  // TR37 Red Lawyers: blue's action phase with the card in hand, 10 M€, two of blue's cubes on a quiet Reds card (the
  // requirement's «2 delegates» road), the Greens ruling by the starting rule, red on step 3. The walk 6 → ⑦ CARD → ⑧
  // (the card step in the MIDDLE), `-tr-first` 5 → ⑥ TR → ⑦ CARD (the card step LAST, the Greens answer the TR),
  // `-end` 11 → ⑫ (one step and the cut).
  'red-lawyers' |
  'red-lawyers-tr-first' |
  'red-lawyers-end' |
  // TR68 Political Recognition: Red Lawyers' table (the Greens ruling by the starting rule, red on 3), the card in hand,
  // 30 M€, blue's PLAYED cards with a requirement — four automated cards and one EVENT. The walk 6 → ⑦ CARD → ⑧ → ⑨ TR,
  // `-short` four cards (the hand reads «[card] 4/5»), `-end` 11 → ⑫ (one of three, named before the press).
  'political-recognition' |
  'political-recognition-short' |
  'political-recognition-end' |
  // TR38 Biological Simulations: the Greens ruling by the starting rule, TR38 on blue's table with 2 data, Tardigrades
  // in hand — the table's answer to a PLAY flies (К-S1) and a PRODUCTION answer follows the action's step.
  'biological-simulations' |
  // TR43 Ichtiology Grant: the Greens ruling by the starting rule, 3 oceans, the card in hand with 20 M€ — the holder set
  // decides the composer: Pets + Tardigrades (+ TR38 with 2 data) → the «ИЛИ» row of two; `-one` Pets only → the animal
  // target at once beside a greyed microbe variant; `-none` → no holder, the card still plays and names the skip.
  'ichtiology-grant' |
  'ichtiology-grant-one' |
  'ichtiology-grant-none' |
  // TR45 Composting Initiative: the Greens ruling by the starting rule — the card in hand on a board of 14 tiles on Mars
  // (a stack of 2, a Nuclear Zone, Ganymede off Mars, Topsoil + Decomposers on blue's table), on an EMPTY board (the
  // zero), and on blue's table with 3 microbes (the action: 2 microbes → 6 heat).
  'composting-initiative' |
  'composting-initiative-zero' |
  'composting-initiative-action' |
  // TR46 Research Startups: the Scientists ruling (an enacted quiet law), Martian Fiber on blue's table — the card in
  // hand (20 M€ + 2 steel), on the table with 2 data and a hand of six (the patent sale answered), with 5 data (the action).
  'research-startups' |
  'research-startups-sale' |
  'research-startups-action' |
  // TR48 Supercomputer: the Scientists ruling (an enacted quiet law) — the card in hand (1 energy production, TR05 on
  // the table), on the table with 4 data (TR46 + Mine in hand: the data lane and its absence), with 0 data beside four
  // other data holders (the action's «where do the 2 go»).
  'supercomputer' |
  'supercomputer-pay' |
  'supercomputer-action' |
  // TR50 Expedition Mechs — the play's four payment lanes, the two-variant action (B: a mech → a card), the mech family.
  'expedition-mechs' |
  'expedition-mechs-action' |
  'expedition-mechs-family' |
  // TR51 Influential Discovery — «1 science OR 6 data to ANY card»: both holder kinds on the table · the table's
  // QUESTIONS the Science tag wakes (Olympus Conference, Mars University's discard — chosen in the hand album) · neither.
  'influential-discovery' |
  'influential-discovery-askers' |
  'influential-discovery-none' |
  // TR52 Scientific Breakthrough — «remove 2 data from ANY player's card → search 2 Science cards» and the DISCARD
  // iteration's stand: the journey (three thrown away) · two Science cards on top (nothing thrown away) · TR05's action
  // searching one Space card in «Действия карт» (two thrown away).
  'scientific-breakthrough' |
  'scientific-breakthrough-clean' |
  'scientific-breakthrough-actions' |
  // …against MarsBot: the removal is an `or` [the cards, the bot] — the card option opens the SAME grouped step.
  'scientific-breakthrough-bot' |
  // TR49 Cutting-Edge Design — THE ONE-PLAY CLASS: the journey (TR49 + Lake Marineris / Grass / Comet / Special Design at
  // −20 °C, nothing armed) · Special Design ARMED at −18 °C (Grass decisive, Comet spends it for nothing) · Indentured
  // Workers ARMED (Comet 21 → 13, the payment head names the one-play discount).
  'cutting-edge-design' |
  'special-design-armed' |
  'indentured-workers-armed' |
  // TR70 Backroom Deal — the party waiver + the discount: the journey (the arming play) and the armed table.
  'backroom-deal' | 'backroom-deal-armed' |
  // TR70's iteration «МАРС ТЕРРАФОРМИРОВАН»: one ocean from the finished planet — the viewer on the move / a rival.
  'terraformed-brink' | 'terraformed-brink-rival' |
  'standing-modifiers' |
  // The pre-select law's regression stand: Sponsored Academies + three cards in hand — the discard picked in the composer
  // must land in the play's ONE POST and never be asked again.
  'sponsored-academies' |
  // TR41 Plasma Fans: the Greens ruling by the starting rule, TR41 on blue's table with 8 heat, Venus 6 %, the census
  // with 1 data, red at Aphrodite — a SCALE STEP from a card action through the workspace (the price off the rail, the
  // board's story after the leave, the 8 % cover last); and the PLAY that closes the printed generation-1 quest.
  'plasma-fans' |
  'plasma-fans-play' |
  // TR42 Green Allegiance: blue's action phase with the card in hand, 10 M€, the Greens ruling by the starting rule, red
  // at Teractor (blue pays the printed 2). The walk's length is COUNTED from blue's rating: TR 33 on step 1 → two steps
  // (② TR, ③ influence 2); `-zero` TR 23 → no set, the marker stays (a named zero); `-long` TR 45 on step 0 → five.
  'green-allegiance' |
  'green-allegiance-zero' |
  'green-allegiance-long' |
  'green-allegiance-field' |
  'canyon-carving' |
  // TR44 Aquatic Research Station — two tiles on one cell: the STAND (blue's city over the ocean on 33 beside red's
  // Ocean City on 32, a plain ocean on 34, a plain city on 42, a stack of two on 24 — Ares on).
  'aquatic-research-station-twins' |
  // …the play (the card in hand, three oceans, blue's greenery beside the target), the move out from under (the city
  // already on 33, Canyon Carving in hand) and the action (the card on the table with 1 animal, two data holders).
  'aquatic-research-station' |
  'aquatic-research-station-canyon' |
  'aquatic-research-station-action' |
  // TR47 Ecological Experiment — «up and back»: blue's action phase with the card in hand, 20 M€, the Scientists enacted,
  // Supercomputer (0 data) on the table; the planet at −12 °C / 4 % / three plain oceans of different printed bonuses
  // (`-max`: every parameter reaches its maximum on the raise; `-cascade`: 0 °C and 8 % crossed; `-under-city`: the
  // TR44 station over the ocean on 33 beside a plain ocean on 34).
  'ecological-experiment' |
  'ecological-experiment-max' |
  'ecological-experiment-cascade' |
  'ecological-experiment-under-city' |
  'enceladean-incubator' |
  'enceladean-incubator-bare' |
  'enceladean-incubator-max' |
  // TR61 and the iteration «СМЕНА ПОКОЛЕНИЯ — ОДНА СЦЕНА»: the end of a generation — a solo table without a draft on
  // the move with every kind of production and energy in stock (`-no-energy`: nothing to convert — a two-beat scene);
  // a two-seat drafting table with red on the move and blue already passed (the parity of the ONE purchase surface).
  'generation-end-solo' |
  'generation-end-solo-no-energy' |
  'generation-end-draft' |
  // T10 · CE the packet showcase: red on its FIRST packet of a two-seat draft (blue never answers → the wait), and the
  // solo no-draft buy.
  'draft-showcase-pick' |
  'draft-showcase-solo-buy' |
  // TR61 Cargo Mechs: the card on the table with a mech and a used action beside it (Restricted Area), Viron as the
  // corporation (the loop guard's own table), 1 energy for A, a second mech holder for A's «КУДА»; `-empty`: no mech
  // here — B refused with its count, A alone live.
  'cargo-mechs' |
  'cargo-mechs-empty' |
  // The field lock of 2026-10-14: Research Colony in hand with Mars University on the table — draw 2, the colony step
  // inside the hand (Miranda's animal target asked on the stage, Luna's M€ asked nothing), then the university's album.
  'mu-research-colony' |
  // The owner's photo of 2026-10-14 22:21: Mars University in hand under Olympus Conference holding a science — Olympus'
  // question first, the university's after it: answerable now, or LEFT FOR AFTER THE DRAW (2026-10-15).
  'mu-olympus' | 'mu-natural-preserve' | 'habitat-science-pluto2' | 'sb-olympus' |
  // P76 Ishtar Expedition — the first Prelude 2 card: a play from the hand with a search by tag (the tape seeded) · locked at Venus 8 %.
  'ishtar-expedition' | 'ishtar-expedition-locked' |
  // P84 Stratospheric Expedition — 2 floaters to ANY card + the search for 2 Venus cards, and «СОБЫТИЕ ПЛАТИТ ЛИЦОМ» (DK):
  // two holders (a choice) · one holder (seeded, shown) · no holder (a named loss) — the tape seeded on all three.
  'stratospheric-expedition' | 'stratospheric-expedition-sole' | 'stratospheric-expedition-noholder' |
  // P86 Unexpected Application: the discard a choice of two · one candidate (seeded, T14) · none (not playable).
  'unexpected-application' | 'unexpected-application-sole' | 'unexpected-application-none' |
  // P85 Summit Logistics — the first POLITICAL Prelude 2 card: the Scientists rule, a two-term count, steel + titanium · locked «0 of 2».
  'summit-logistics' | 'summit-logistics-locked' |
  // P79 Microgravity Nutrition — a counted production declaration: 2 colonies → the hand plate «+2», M€ production 0 → 2.
  'microgravity-nutrition' |
  // P87 Venus Allies — a declaration: Venus 12 → 16 % (TR +3 with the 16 % bonus), 2 colonies → +8 M€, titanium pays.
  'venus-allies' |
  // Prelude 2 P72 Envoys from Venus — the first EVENT whose whole play is a delegate grant (CZ): 3 Venus tags (Venus Governor ·
  // Dirigibles), a government outside the voting area, reserve 6 · red already on the first resolution (the pair turns the lead) · locked at 2.
  'envoys-from-venus' | 'envoys-from-venus-overtake' | 'envoys-from-venus-locked' |
  // Prelude 2 P77 Jovian Envoys — P72's twin (DH): 2 Jovian tags (Saturn Systems · Jovian Lanterns), no tag of its own, 2 M€ ·
  // red already on the first resolution · locked at 1.
  'jovian-envoys' | 'jovian-envoys-overtake' | 'jovian-envoys-locked' |
  // «While enacted» on the vote (DH): a law that ACTS or STANDS in the first slot — bill · count · tags · discount · value · world moves.
  'parliament-standing-trade-vote' | 'parliament-standing-manufacturing-vote' | 'parliament-standing-rd-vote' |
  'parliament-standing-heat-vote' | 'parliament-standing-metal-vote' | 'parliament-standing-gas-vote' |
  // Prelude 2 P70 Colonial Envoys — a SERIES of grants (DA): Unity ruling, three colonies (N = 3), reserve 6 · locked «1 of 2».
  'colonial-envoys' | 'colonial-envoys-locked' |
  // P70 · the Parliament's chrome guard: 4 seats, two on one Career place, a quest with one leader, an empty discard, no votes.
  'parliament-chrome' |
  // P68 Ceres Tech Market — the first Prelude 2 card WITH AN ACTION: the counted play (two colonies, titanium) · the discard action for 2 M€ a card.
  'ceres-tech-market' |
  // Prelude 2 P80 Red Appeasement — the first play that IS a pass (the Reds rule; nobody / red passed)
  'red-appeasement' | 'red-appeasement-locked' |
  // Prelude 2 P78 L1 Trade Terminal — a multi-pick of played cards seeded with ALL three (CU) · four with Vermin (open) · the standing +2 on every trade.
  'l1-trade-terminal' | 'l1-trade-terminal-vermin' |
  // Prelude 2 P69 Cloud Tourism — a PAIR count (a SET term, CV): 2 pairs · 2 pairs with a printed wild tag on Venus · the third floater's VP.
  'cloud-tourism' | 'cloud-tourism-wild' | 'cloud-tourism-vp' |
  // Prelude 2 P73 Floating Refinery — the first Venus action CHOICE (DC): the play +4 (Venus Governor · Dirigibles · this) ·
  // B with two sources (Dirigibles 3, Floating Habs 2) · B unavailable with its reason, A the sole live variant.
  'floating-refinery' | 'floating-refinery-action' | 'floating-refinery-sole' |
  // Prelude 2 P43 Applied Science — the shared wild-resource choice (EN / EO): holders · none · sole · eight · the last science.
  'applied-science-holders' | 'applied-science-none' | 'applied-science-sole' | 'applied-science-many' | 'applied-science-crowd' | 'applied-science-last' |
  'floating-trade-hub-holders' | 'floating-trade-hub-sole' | 'floating-trade-hub-empty' |
  'main-belt-self' | 'main-belt-second' | 'main-belt-holders' |
  'focused-organization-stocked' | 'focused-organization-empty-hand' | 'focused-organization-empty-stock' |
  // PL-1621 / PL-1622 — the milestone's price off the rail, Helion's bill inside the detail.
  'ma-claim-price' | 'ma-claim-helion' |
  // PC01 Nirgal Enterprises: the waived milestone / award price (`-funded`: the first slot went for 0 by Nirgal, the second for 14; `-venus`: six awards).
  'nirgal-ma' | 'nirgal-ma-funded' | 'nirgal-ma-venus' |
  // PC02 Palladin Shipping: the space event the table answers (one row for the price and the answer; two reactors; the «almost»), the action (thresholds, the maximum, refused).
  'palladin-event' | 'palladin-event-aerobraking' | 'palladin-almost' | 'palladin-threshold' | 'palladin-threshold-heat' | 'palladin-max' | 'palladin-short' |
  // PC04 Ecotec: a question per bio tag — three holders of three roles and a three-tag card (the series), no holder (the played card's own question), Viral Enhancers (the class's control).
  'ecotec-table' | 'ecotec-self' | 'ecotec-viral' |
  // PC03 Sagitta Frontier Services: the reveal's three stories (the start at the corporation's play over a seeded tape), the table (no tag · one tag · an event · two tags · a lone wild).
  'sagitta-start' | 'sagitta-table' | 'sagitta-twin' |
  // PC05 Spire: the start before the corporation's play (three projects bought) · the action phase with science on it.
  'spire-start' | 'spire-table' |
  // P45 Board of Directors: the verdict after the reveal inside «ДЕЙСТВИЯ КАРТ» (play · discard · refused · burn · variant · tile · Helion · last · empty).
  'board-of-directors-loan' | 'board-of-directors-poor' | 'board-of-directors-burn' | 'board-of-directors-variant' | 'board-of-directors-tile' |
  'board-of-directors-helion' | 'board-of-directors-last' | 'board-of-directors-empty' | 'board-of-directors-spent' | 'board-of-directors-draw' | 'board-of-directors-colony' | 'board-of-directors-draw-bot' |
  // P88 Venus Orbital Survey — the split reveal; the «Разыграно» polish tables (stacks of different heights, the draft).
  'venus-orbital-survey-mixed' | 'venus-orbital-survey-venus' | 'venus-orbital-survey-none' | 'venus-orbital-survey-poor' | 'venus-orbital-survey-helion' |
  'played-table-polish' | 'played-table-draft' |
  // P91 WG Project — a prelude played in the middle of the game (ledger EH).
  'wg-project-plain' | 'early-colonization-wg' | 'wg-project-fizzle' | 'wg-project-place' | 'wg-project-draw' | 'wg-project-nested' |
  'wg-project-not-chair' | 'wg-project-short-deck' | 'eccentric-sponsor-wg' | 'ecology-experts-wg' |
  'valley-trust-burn' | 'wg-project-forest' | 'wg-project-aquifer' | 'project-eden-wg' | 'project-eden-wg-oceans-max' |
  // P54 Nobel Prize — the first start stand with a SEEDED project deck (ledger FM): the tape, the run-out, the WG road.
  'nobel-prize' | 'nobel-prize-exhausted' | 'nobel-prize-wg' |
  // P56 Planetary Alliance — two named searches of one play (ledger FP): the tape, the Venus run-out, the WG road.
  'planetary-alliance' | 'planetary-alliance-exhausted' | 'planetary-alliance-wg' |
  // P57 Preservation Program — the card's skipped first TR, said (ledger FQ): the action phase, UNMI, the start, the WG road.
  'preservation-program' | 'preservation-program-unmi' | 'preservation-program-start' | 'preservation-program-wg' |
  // P59 Recession — every opponent hit with no choice (ledgers FU / FV): the WG road, the protection, the floor.
  'recession-wg' | 'recession-wg-protected' | 'recession-wg-floor' |
  // Prelude 2 P81 Soil Studies — «per Venus tag, plant tag (INCLUDING THIS ONE) and colony» (DJ): the play +5 (Venus
  // Governor · Arctic Algae · this · one cube) · locked at −2 °C.
  'soil-studies' | 'soil-studies-locked' |
  // P60 Rise to Power — a series of three grants (ledger FW): the WG road (the series inside the hand), the short reserve.
  'rise-to-power-wg' | 'rise-to-power-wg-reserve' |
  // P61 Soil Bacteria — a prelude-reactor answering a tag INTO THE RAIL (ledger FY): the start (seeded microbe tape), the
  // action-phase table (P61 on it, four cards in hand), the WG road.
  'soil-bacteria-start' | 'soil-bacteria-table' | 'soil-bacteria-wg' |
  // P62 Space Lanes — a standing discount per planet tag (ledger GA): the start (the hand's prices with the answer), the
  // action-phase table (P62 on it, four priced cards in hand), the WG road.
  'space-lanes-start' | 'space-lanes-table' | 'space-lanes-wg' |
  // P63 Suitable Infrastructure — a prelude-reactor on PRODUCTION, once per action, into the M€ rail (ledger GC · GD): the
  // start (Business Empire after it), the action-phase table (three cards + the Power Plant standard project), the sitting.
  'suitable-infrastructure-start' | 'suitable-infrastructure-table' | 'suitable-infrastructure-sitting' | 'terraforming-deal-start' | 'terraforming-deal-start-nodraw' | 'terraforming-deal-table' | 'terraforming-deal-sitting' | 'terraforming-deal-wg' |
  // The play sheet's worst payment (DJ): Space Elevator with every lane open — steel, titanium, Helion's heat,
  // Floodgates' steel, both mechs, graphene, M€ — the ledger stands in the sheet's body, the commit on the bottom line.
  'play-sheet-ledger' |
  // P65 Venus Contract — a prelude-reactor on the VENUS SCALE into the M€ rail (ledger GG · GH): the start (P44's «ВАРИАНТ» after
  // it), the Greens table (Venus Shuttles · Air Scrapping), the alternative board at 16 %, Venus at 28 %, the winner's sitting.
  'venus-contract-start' | 'venus-contract-table' | 'venus-contract-alt16' | 'venus-contract-max' | 'venus-contract-sitting' |
  // P66 Venus L1 Shade — a scale step's rating on the START HOST (ledger GJ): the Redux start (P66 · P44 with the Greens), WG mid-game.
  'venus-l1-shade-start' | 'venus-l1-shade-enhancers' | 'venus-l1-shade-wg' | 'venus-l1-shade-veto' | 'venus-l1-shade-temperature' | 'venus-l1-shade-wg-skip' |
  // P67 World Government Advisor — the World Government mid-action (GK · GL): the −2 °C table with a rival's Aphrodite · all maxed.
  'wga-table' | 'wga-maxed' |
  // Prelude 2 P75 GHG Shipment — the classic Kelvinists read as the Greens (CW): the Greens rule (5 floaters, Manutech) · locked «0 of 2».
  'ghg-shipment' | 'ghg-shipment-locked' |
  // Prelude 2 P83 Sponsoring Nation — the play's live delegate grant with no board door (CX): 4 Earth tags (Teractor ·
  // Cartel · Luna Governor), the Greens ruling, reserve 6 · locked at 2 Earth tags.
  'sponsoring-nation' | 'sponsoring-nation-locked' |
  // Prelude 2 P82 Special Permit — the series' first ATTACK and the stand of «only the card that fired rises» (DB): Arklight +
  // Decomposers + Media Group (three reactors), red 6 plants (the target), green 3 (the near miss) · the Reds ruling, «1/2» ·
  // against MarsBot (its plant storage the target).
  'special-permit' | 'special-permit-locked' | 'special-permit-bot' | 'special-permit-stale' |
  // Prelude 2 P74 Frontier Town — the first MULTIPLIED printed bonus (DD): Mars First rules by a quiet law, ×3 · Development
  // Craze enacted, ×6 · the Greens rule, «1/2».
  'frontier-town' | 'frontier-town-craze' | 'frontier-town-locked' |
  // Prelude 2 P71 Colonial Representation (CY): Career step 1, cubes on Luna and Pluto, 12 M€, the card in hand.
  'colonial-representation' |
  // The sitting's RESULTS LEDGER (P71 · CY), the sitting over on the results card: Colonial Affairs on three seats with
  // P71 played (k 2 → 3) · the bot the winner, its colony bonuses in M€ · the owner's first frame (Mohole + the Greens'
  // answer) · a budget's levy netted into the M€ token.
  'parliament-results-colonial-three' | 'parliament-results-bot-colonial' | 'parliament-mohole-adjourn' | 'parliament-budget-adjourn' |
  // The «tile pays a card» class on a RIVAL's city (PL-034): red on the move with 40 M€; blue's Martian Census (2 data),
  // Pets (1 animal) and Martian Fiber answer red's city on 17 — no museum, so the JSON boots the build before the class.
  'census-pets-rival' |
  // TR31 Nationalist Movement: blue's action phase with the card in hand, 12 M€, two delegates on the Reds' Heat Capture
  // (slot 0, 3 votes), Architecture Award 3, Aquifer Contest 4 (the winner); support Reds 1 / Mars First 3 / Unity 2 →
  // 11 in use, a supply of 3 (docs/TURMOIL_REDUX_NATIONALIST_MOVEMENT.md). The two `arrange` variants: the short supply
  // (Unity 3) and the Reds ruling by their enacted card (no Reds resolution up for a vote).
  'nationalist-movement' |
  'nationalist-movement-short-supply' |
  'nationalist-movement-reds-rule' |
  // TR32 Red Tech Convention: blue's action phase with the card in hand, 10 M€, the Reds ruling (Heat Capture enacted);
  // the deck's top stacked by name — Algae ✗ → Research ✓ → Ants ✗ → Fish ✗ → Mining Area ✓ → Comet ✓ (three kept, three
  // thrown away, each for its tag). `-clean-top`: the three clean cards on top (nothing thrown away). `-neighbours`: the
  // class's neighbours with NO TR32 in the game (the JSON boots the build before the class): Vector Computations with
  // 4 data (a Space search: Algae ✗ → Comet ✓) and Aqueduct Systems in hand (a Building search).
  'red-tech-convention' |
  'red-tech-convention-clean-top' |
  'red-tech-convention-neighbours' |
  // TR22 Nova City: blue's action phase with the card in hand, 30 M€, Unity's access by two delegates; «Ganymede Colony»
  // stands (one space city of blue's own) and Pets is on the table; Luna — blue's colony and RED's fleet, Ceres — three
  // colonies, Titan inactive, Europa and Io plain (docs/TURMOIL_REDUX_NOVA_CITY.md).
  'nova-city' |
  // TR12 Party Sanctions: blue in the chair with the card in hand, the Agenda marker on step 3, support Mars First 3 ·
  // Scientists 1 (synthetic), a quiet government (docs/TURMOIL_REDUX_PARTY_SANCTIONS.md).
  'party-sanctions' |
  // TR72 Banned Delegate:redux: blue in the chair over a table of figures (Mars First blue · red · red, the Greens
  // neutral ×2, Unity blue ×2, support Scientists 2 · Reds 1); `-locked` red holds the chair, `-empty` an empty table.
  'banned-delegate' | 'banned-delegate-locked' | 'banned-delegate-empty' |
  // TR74 Recruitment:redux: neutral cubes on two bills (Mars First ×2 alone; the Greens one, then blue's), red on Unity,
  // support Scientists 2; `-locked` no neutral cube on a bill, `-no-reserve` blue's reserve empty.
  'recruitment' | 'recruitment-locked' | 'recruitment-no-reserve' |
  // TR76 Vote Of No Confidence:redux — the chair, then the Career, as the outcome of a play; the four blockers.
  'vonc' | 'vonc-locked' | 'vonc-vacant' | 'vonc-self' | 'vonc-no-reserve' |
  'parliament' | 'parliament-actions' | 'parliament-recap' |
  'parliament-dense' | 'parliament-ribbon-crowd' | 'parliament-seat' | 'parliament-paid' | 'parliament-aquifer-vote' | 'parliament-aquifer-enact' |
  // TR80 Hartlan Heating + the card-reaction framework: blue on Hartlan alone / blue waking five reactors with one play.
  'hartlan-heating' | 'card-reaction-many' | 'card-reaction-rival' | 'card-reaction-scale' | 'card-reaction-fiber' | 'lotus-innovations' |
  // TR82 Proteus: a Building play beside two Building Preludes, then the 6-data action (a colony / an ocean); its futile twin.
  'proteus' | 'proteus-futile' | 'deimos' |
  // TR84 Titan Holdings: an Earth play beside 3 leverage, then the action — 2 leverage → a delegate; 4 → two.
  'titan' | 'titan-two' |
  // TR85 Veynon Dynamics — the door (the standing «+1», the corporation's trade door), the family of eight, the fleet dock.
  'veynon' | 'veynon-family' | 'veynon-dock' |
  // TRP8 Aerospace Company — the Prelude's action over four holders of two kinds, none at all, four + four.
  'aerospace' | 'aerospace-none' | 'aerospace-family' |
  // TRP0 Corridors of Power — the action counting 2 resolutions (one short named), and the empty count (no effect).
  'corridors-action' | 'corridors-futile' |
  'parliament-architecture-vote' | 'parliament-access-edge' | 'septem-tribus' | 'septem-win' | 'arwind-walker' | 'arwind-walker-two' | 'arwind-sitting-win' | 'arwind-sitting-win-solo' | 'arwind-chairman-quest' | 'arwind-chairman-quest-solo' | 'arwind-pay-space' | 'parliament-architecture-recap' | 'parliament-cloud-vote' | 'parliament-cloud-assembly' | 'parliament-cloud-enact' |
  'parliament-biodome-vote' | 'parliament-biodome-enact' | 'parliament-biodome-maxed' | 'parliament-biodome-recap' |
  'parliament-biodome-nocell' | 'parliament-biodome-neutral' |
  'parliament-powergrid-vote' | 'parliament-powergrid-recap' |
  // RX29 Unity Budget: the enact frame — four colony tiles (Luna · Callisto · Ceres · Io at the maximum) for the wave.
  'parliament-unity-assembly' |
  // RX08 Colonization Funding: two space cities and influence 3 at the vote — the maximum, one number.
  'parliament-colonization-vote' |
  'parliament-migration-vote' |
  // RX13 Generous Funding: TR 24 (one set of 5 over 15) and Agenda 4 at the vote — a win adds one influence, the rating stands.
  'parliament-generous-vote' |
  // RX14 Heat Capture: the assembly (temperature −20 °C, blue's delegate) and the law ENACTED with red holding Nuclear Power (10 → 7).
  'parliament-heat-assembly' | 'parliament-heat-enacted' |
  // RX35 Diverted Research ENACTED: red (30 M€ · 8 heat · Supercomputer) at 13 % / −20 °C — the law replaces its terraforming.
  'parliament-diverted-enacted' |
  // RX36 Live Experiments ENACTED: red (20 M€) at −30 °C holding Grass (the law opens it), Adapted Lichen (playable
  // anyway) and Martian Media Center (a party requirement the law never waives).
  'parliament-live-enacted' | 'parliament-live-outcome' | 'parliament-live-helion' | 'parliament-live-staged' | 'parliament-live-helion-staged' |
  // RX37 Manufacturing Run ENACTED: red at influence 1 (two uses) holding Security Fleet, Construction Mechs and Titan Shuttles.
  'parliament-manufacturing-enacted' |
  // RX39 Reds Budget with MarsBot: blue's vote, and the solo assembly gate with a NEUTRAL winner — blue's levy, payout and step of the Career, then the bot's step (D11).
  'parliament-reds-budget-vote' | 'parliament-reds-budget-bot' |
  'parliament-sponsored-assembly' | 'parliament-sponsored-eight' | 'parliament-sponsored-vote' |
  // RX41 Tax Breaks: blue's vote (3 types + influence 3 = 6 → 5) and the assembly gate (the production wave; red's named skip).
  'parliament-tax-breaks-vote' | 'parliament-tax-breaks-assembly' |
  // RX42 UNMI Veto: the law ENACTED with red first by rating (30 vs 27) — every promised rating struck; and the vote with blue NOT first.
  'parliament-unmi-veto-enacted' | 'parliament-unmi-veto-vote' |
  // RX33 Water Export: the assembly with ONE plain ocean on the board and blue (the first player) holding the delegate —
  // the first world step that ASKS; and the law ENACTED (the ocean gone) with red holding Miranda Resort (12 → 9).
  'parliament-water-assembly' | 'parliament-water-enacted' |
  // MARSBOT AT THE TABLE (docs/TURMOIL_REDUX_MARSBOT.md §8): three two-human tables at red's turn with the bot's deck forced
  // (B21 vote · a Fish that lobbies twice · the building card that completes the chairman quest), and a solo assembly gate the bot won.
  'parliament-bot-vote' | 'parliament-bot-lobby' | 'parliament-bot-chair' | 'parliament-bot-win' |
  // RX38 Mars First Budget with MarsBot: blue's vote, and the solo assembly gate blue wins — blue's levy, payout and city, then the bot's city (D11).
  'parliament-marsfirst-budget-vote' | 'parliament-marsfirst-budget-bot' | 'parliament-marsfirst-budget-botfirst' |
  // RX23 Mohole Contest: the assembly at −4 °C with blue's delegate — the winner's two steps reach 0 °C and the ocean follows inside the sitting.
  'parliament-mohole-assembly' |
  // P89 · EJ: the dev law «Venus Survey Charter» at 14 % on the alternative board, blue's delegate on it, one pass before the sitting.
  'parliament-venus-step-assembly' |
  // P89 · EL: Venus Shuttles' action spent at 16 % (alt board) with a copier at hand — Viron / Project Inspection.
  'venus-bonus-viron' | 'venus-bonus-inspection' |
  // P89 · EM (PL-1505): Atmoscoop in hand at Venus 16 % (alt board) — the bonus its «Venus» option earns.
  'venus-bonus-atmoscoop' |
  // RX24 Open IP Trade: the law ENACTED, blue opening generation 2 with four cards in hand and the action unspent.
  'parliament-openip-enacted' |
  'parliament-rdfunding-enacted' |
  'parliament-rdfunding-reveal' |
  // RX28 Trade Industries: the law ENACTED, red opening generation 2 at influence 2 (the fleet costs 8) with titanium to pay.
  'parliament-tradeind-enacted' |
  'parliament-budget-vote' | 'parliament-budget-assembly' |
  // RX27 Scientists Budget: the SECOND budget — 3 printed science tags and influence 2 at the vote (−10 → +5 = −5, and 2 cards);
  // red wins the assembly, so blue is paid the vote's numbers and takes its two cards.
  'parliament-scibudget-vote' | 'parliament-scibudget-assembly' |
  // RX34 Greens Budget: the FIFTH budget — five printed tags (plant 1 · microbe 2 · animal 2) and influence 1 at the vote (−10 → +6 = −4,
  // two animal holders, two microbe holders); blue wins the assembly and is asked TWO questions in a row (2 animals, then 3 microbes).
  'parliament-greens-vote' | 'parliament-greens-assembly' |
  // …the SAME budget vote at a SIX-seat table — the worst case of the LEDGER OF OUTCOMES (six chips × two parts).
  'parliament-budget-vote-six' |
  // RX17 Jovian Tax Rights: four cubes (Luna ×2 · Titan · Miranda) and influence 3 at the vote; red wins the assembly, blue is paid the vote's numbers.
  'parliament-jovian-vote' | 'parliament-jovian-assembly' | 'parliament-medical-vote' | 'parliament-medical-enact' | 'parliament-metal-assembly' | 'parliament-metal-enacted' |
  // RX20 Skyscrapers: blue's city-tier prompt standing (one city, one greenery beside it), and the sitting over with two stacks of 2 on the board.
  'parliament-skyscrapers-enact' | 'parliament-skyscrapers-stacked' |
  'parliament-research-vote' | 'parliament-research-assembly' | 'parliament-research-enact' | 'parliament-research-full' |
  // RX25 Plant Ban: the vote with SEVEN plants against a limit of 4 (influence 2), and gate 1 with the supply still whole.
  'parliament-ban-vote' | 'parliament-ban-assembly' |
  'parliament-climate-vote' | 'parliament-climate-enact' | 'parliament-climate-recap' | 'parliament-climate-big' |
  'parliament-climate-vote-raise' | 'parliament-climate-cardstep' | 'parliament-biodome-nocell-assembly' | 'parliament-aquifer-assembly-six' | 'parliament-powergrid-vote-cap' |
  // RX07 Colonial Affairs: the arranged colony table (Luna · Titan · Miranda · Pluto) at the vote and at gate 1.
  'parliament-colonial-vote' | 'parliament-colonial-assembly' |
  // RX09 Colony Contest: the winner's free colony as the sitting's own step (Titan / Europa open on the table) at gate 1.
  'parliament-colony-assembly' |
  // RX10 Development Craze ENACTED: red opens generation 2 with 30 M€ — a standard city on a bonus cell pays its bonuses twice.
  'parliament-craze-enacted' |
  // RX30 Urban Development ENACTED: red opens generation 2 holding a Mine — a Building tag, so the law answers the play with a card.
  'parliament-urban-enacted' |
  'parliament-forestry-enacted' |
  // RX12 Gas Export: a Venus table at gate 1, oxygen 5 % and Venus 10 % — the world's own move plays from here.
  'parliament-gas-assembly' |
  // The SITTING's gates (Э1): the phase stopped at gate 1 (`-assembly`) / gate 2 (`-adjourn`) for both seats.
  'parliament-aquifer-assembly' | 'parliament-aquifer-adjourn' | 'parliament-architecture-assembly' | 'parliament-architecture-assembly-draft' | 'venus-shuttles' | 'venus-shuttles-poor' | 'venus-shuttles-max' | 'venus-shuttles-alt16' | 'venus-shuttles-play' | 'venus-bonus-play' | 'venus-bonus-stdp' | 'venus-bonus-final' | 'venus-bonus-final-crowd' | 'venus-bonus-trade' | 'venus-bonus-rdfunding' | 'parliament-architecture-adjourn' | 'parliament-support-stock' |
  // «Обновление» scenario 2: an EMPTY deck, both losers dealt straight back after the reshuffle, a delegate on a loser.
  'parliament-renewal-assembly' |
  'parliament-biodome-assembly' | 'parliament-biodome-adjourn' | 'parliament-powergrid-assembly' | 'parliament-powergrid-adjourn' |
  'parliament-climate-assembly' | 'parliament-climate-adjourn' |
  // THE FAMILIES REHEARSAL (final polish D.1): the dev examples of the next families at the vote and at gate 1.
  'parliament-devpassive-vote' | 'parliament-devpassive-assembly' | 'parliament-devaction-vote' | 'parliament-devaction-assembly' |
  // «ПРЕДСЕДАТЕЛЬСТВО»: the quest is completed and the GATE stands — nothing of
  // its reward is applied, and opening it is the whole flow.
  'parliament-chairman-quest' |
  // …the same gate with the marker one step below the track's first CARD reward: the step the quest pays draws.
  'parliament-chairman-quest-card' |
  // …the same gate on the seat's LAST action: its answer hands the turn on and leaves the viewer no prompt.
  'parliament-chairman-quest-last-action' |
  // …and against MarsBot: the bot's turn (a delegate onto the table) rides the very response.
  'parliament-chairman-quest-bot' |
  // …and the field case whole: the PLAY from the hand closes the quest, and the gate ends the turn.
  'parliament-chairman-quest-by-play' |
  'parliament-chairman-quest-by-vote' |
  // TR59 — the SOURCE of a payout on the viewer's own Ares tile: blue's Restricted Area (Ares) on 47, the free city cell
  // 48 beside it; red (Thorgate, 40 M€, Domed Crater in hand) on the move (`-ares`), or a solo table vs MarsBot whose
  // deck is [B05 Expedited Construction] alone and whose city lands on 48 once blue passes (`-ares-bot`).
  'notification-source-ares' | 'notification-source-ares-bot' | 'tile-language' |
  'marsbot-random-set' | 'marsbot-random-set-ares-finale' |
  // TR60 — «ИНФОРМАЦИЯ — ДОСЬЕ»: a SATURATED table for the Information workspace — blue's 19 cards (eight actions in
  // three states, every effect family, events, automated), a milestone, an award, delegates; red's score hidden.
  'info-dossier' |
  // TR65 Strategic Shift: the card in blue's hand beside four cards WITH a requirement and three without (`-none`: none
  // at all — the named skip before the press; `-one`: a single candidate — still the multi album).
  'strategic-shift' | 'strategic-shift-none' | 'strategic-shift-one' |
  // TR65 «СТОЛ — ЭТО СТОЛ»: blue's FIFTY-card table (the shelf album's pages), red with five cards.
  'played-table-50' |
  // MarsBot's portfolio with its dividend GOALS reached: Tharsis Republic both, Ecoline the first.
  'bot-portfolio-dividends' |
  // #248: Industrial Center on 9 M€ + 12 steel, every cell beside the one city a hazard — 8 M€ of money, kept back.
  'payment-keeps-cell';

export async function bootFixture(
  page: Page,
  request: APIRequestContext,
  fixture: FixtureName,
  opts: {query?: string, waitRounds?: number, landing?: 'board' | 'prompt', keepColony?: string} = {},
): Promise<string> {
  const {playerId} = await bootFixtureSeats(page, request, fixture, opts);
  return playerId;
}

/**
 * LOAD A FIXTURE — the serialized game through the dev load-game door (`Game.deserialize`, the path every real save
 * rides) — and nothing else: the seats' ids, the first one first. No page opens (the autopilot's SCENARIO tables open
 * the console themselves); `bootFixtureSeats` below is this plus the landing.
 */
export async function loadFixtureSeats(
  request: APIRequestContext, fixture: FixtureName, arrange?: (serialized: Record<string, unknown>) => void,
): Promise<Array<string>> {
  const file = path.resolve(__dirname, 'fixtures', `${fixture}.json`);
  const serialized = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  arrange?.(serialized);
  const res = await timed('fixture', () => request.post('/api/dev/load-game', {data: serialized}));
  expect(res.ok(), `the dev load-game door accepted ${fixture} (status ${res.status()})`).toBeTruthy();
  const model = await res.json() as {players: Array<{id: string}>};
  return model.players.map((p) => p.id);
}

/**
 * `bootFixture` that also hands back EVERY seat's id (in the fixture's player
 * order) — a multi-seat spec drives the other seats over the API (an
 * opponent's pass between the viewer's turns) without a second browser.
 */
export async function bootFixtureSeats(
  page: Page,
  request: APIRequestContext,
  fixture: FixtureName,
  /**
   * `keepColony`: a solo opening REMOVES one colony tile through a live pick — steer the pick off the one the spec needs alive.
   * `arrange`: ONE declared difference from the generated fixture (a tile's kind, a stack's height), applied to the
   * serialized game before it is posted — the engine still judges it, the game rides the real deserialize path.
   */
  opts: {query?: string, waitRounds?: number, landing?: 'board' | 'prompt', keepColony?: string, arrange?: (serialized: Record<string, unknown>) => void} = {},
): Promise<{playerId: string, seats: Array<string>}> {
  const seats = await loadFixtureSeats(request, fixture, opts.arrange);
  const playerId = seats[0];
  try {
    test.info().annotations.push({type: 'game', description: `fixture=${fixture}${opts.arrange === undefined ? '' : ' (arranged)'} player=${playerId}`});
  } catch {
    // outside a running test — nothing to annotate
  }
  if (opts.landing !== 'prompt') {
    // A FIXTURE THAT STANDS IN THE OPENING (the server's `startGamePrompt` marker — a solo game's colony removal,
    // the project purchase, a prelude) is answered over the API before the console opens, when the spec wants the
    // board: walking it in the UI was the slow road and a flaky one (colony-venus-cells stood 300 s on the start's
    // «Куплено карт · A ОПЛАТИТЬ» plate in the first full baseline, the press swallowed). Same answers, `keepColony`
    // steering the removal; a fixture already on the board costs one model fetch.
    const first = await fetchPlayerModel(request, playerId) as {waitingFor?: WirePrompt};
    if (first.waitingFor?.startGamePrompt !== undefined) {
      await timed('fixture', () => seedGameOverApi(request, playerId, {keepColony: opts.keepColony}));
    }
  }
  await openConsole(page, playerId, opts.query ?? '');
  if (opts.landing === 'prompt') {
    // The fixture resumes on a prompt that OWNS the screen (a mandatory pick the
    // shell opens on the viewer's own turn): the board home is not where the
    // player lands, so the driver waits for quiet instead of walking there —
    // its self-heal would answer the very prompt the spec is about.
    await settle(page, {timeoutMs: 20_000});
  } else {
    // `home` is WALL time (its presses book themselves too) — the ledger reports it beside the leaves.
    await timed('home', () => waitForBoardHome(page, opts.waitRounds ?? 25, {keepColony: opts.keepColony}));
  }
  return {playerId, seats};
}

export async function bootIntoGame(
  page: Page,
  request: APIRequestContext,
  opts: BootOptions = {},
): Promise<string> {
  const cards = opts.cards ?? [];
  // No required cards → `every` over an empty list is true, so this creates
  // exactly one game and returns it. Same road either way.
  const playerId = await timed('fixture', () => createGameWithCards(request, cards,
    {config: opts.config, seed: opts.seed, step: opts.step}));
  const via = opts.via ?? (opts.onStep === undefined ? 'api' : 'ui');
  if (via === 'api') {
    await bootSeededGame(page, request, playerId, {
      cards,
      buy: opts.buy,
      corporation: opts.corporation,
      preludes: opts.preludes,
      first: opts.first,
      keepColony: opts.keepColony,
      until: opts.until,
      query: opts.query,
    });
    return playerId;
  }
  await openConsole(page, playerId, opts.query ?? '');
  // The UI road through the opening is WALL time (its presses book themselves) — `opening` in the ledger.
  await timed('opening', async () => {
    await walkToSummary(page, {onStep: opts.onStep ?? buyProjects(cards)});
    await submitSummary(page);
    await playStartQueue(page, {first: opts.first});
  });
  if (opts.until === 'startRelease') {
    await waitForStartRelease(page);
    return playerId;
  }
  await timed('home', () => waitForBoardHome(page, 70, {keepColony: opts.keepColony}));
  return playerId;
}

/**
 * THE API SEED FOR A GAME THE SPEC ALREADY CREATED — answer the pregame, open
 * the console on the running board, and stop where the spec's story begins.
 *
 * The half of {@link bootIntoGame} that comes AFTER the game exists, exposed on
 * its own because a dozen probes create their own game for a reason the driver
 * cannot express (a custom config, several players, picking the player id by
 * NAME). They used to follow it with a hand-rolled key script — a rotation of
 * blind presses guarded by RU screen text — which is the single thing this file
 * exists to delete. Those three lines are now this one call.
 */
export async function bootSeededGame(
  page: Page,
  request: APIRequestContext,
  playerId: string,
  opts: SeedPlan & {query?: string} = {},
): Promise<void> {
  await timed('fixture', () => seedGameOverApi(request, playerId, opts));
  await openConsole(page, playerId, opts.query ?? '');
  if (opts.until === 'startRelease') {
    // The start workspace never mounts on this path (its own prompts are
    // already answered), so there is no release to wait for — what stands is
    // the corporation's first action, which is the spec's own subject.
    return;
  }
  // Still the SHARED verdict, never a bare timeout: the board home is «the dock
  // takes presses and nothing is holding the screen», and a game seeded into
  // the action phase can still open on something (a deferred prompt, a colony
  // follow-up). Fewer rounds than the walk because there is no wizard to finish.
  await timed('home', () => waitForBoardHome(page, 25, {keepColony: opts.keepColony}));
}

/**
 * The «I need these cards in hand» spelling of {@link bootIntoGame} — the
 * overwhelmingly common case, so it reads as one sentence at the call site.
 */
export async function bootWithCards(
  page: Page,
  request: APIRequestContext,
  opts: BootOptions & {cards: ReadonlyArray<string>},
): Promise<string> {
  return bootIntoGame(page, request, opts);
}

/**
 * The VIEWER's own turn is live and the action menu takes presses.
 *
 * STRUCTURAL, never the chip's text: the `1/2` action counter is rendered for
 * exactly one status label — `turn` (`playerStatusPresenter.ts`: `showCounter`
 * is true there and nowhere else) — and `--me` / `--active` are the strip's own
 * modifiers (`ConsoleStatusStrip.vue:333`). The specs used to match the RU word
 * «ДЕЙСТВИЕ» inside `.con-status`, which is the anti-pattern this file exists
 * to remove: the label is a translation of the English key `Action`, so a copy
 * tweak in one locale file silently turns "the game is live" into a timeout.
 */
export function turnChip(page: Page): Locator {
  return page.locator('.con-status__player--me.con-status__player--active .con-status__pstatus-counter');
}

/** Wait until the viewer's turn is live (see {@link turnChip}). */
export async function waitForTurn(page: Page, timeout = 20_000): Promise<void> {
  await expect(turnChip(page)).toHaveCount(1, {timeout});
}

/**
 * How many cards the viewer HOLDS — read off the hand DOCK's own total.
 *
 * The dock is the one place that answers this on EVERY screen: «once the dock
 * appears after setup it stays to the END of the game» (`.claude/rules/
 * console-ui.md` § HAND DOCK presence), so unlike the hand screen it cannot be
 * absent just because something else is open. Returns -1 when the dock has not
 * been built yet (pregame).
 */
export async function handCount(page: Page): Promise<number> {
  // The DOCK ROOT's own `data-hand-total` — the one carrier of this number in
  // EVERY dock mode. The visible «КАРТЫ n/m» counter is swapped for the album
  // SPINE while the hand album owns the cards, and the spine states PAGES, not
  // cards; keying on whichever of those happens to be painted broke the
  // discard specs twice (an unbounded read against the unmounted counter, then
  // a spine range a later rework dropped). Returns -1 before the dock is built.
  const raw = await page.locator('.con-handdock').first()
    .getAttribute('data-hand-total').catch(() => null);
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isNaN(n) ? -1 : n;
}

/**
 * How a table question is answered in the play composer: its first answer, its last answer, the DECLINE, or the
 * discard chosen in the HAND ALBUM (the album's cursor stands on the first candidate).
 *
 * ⚠️ `decline` is a BUTTON, never a row (the owner's decisions, 2026-10-13 — `optionalChoice.ts`): RT on whatever
 * the row opened, with the plate `[data-decline-plate]` standing in that surface's question line. A question whose ONE
 * answer is a pick (Mars University's discard) opens that pick DIRECTLY — the album, no option list before it.
 */
/**
 * `'defer'` — a question that may wait for a draw (2026-10-15 — Mars University behind Olympus' «remove to draw»,
 * `data-tq-state="deferred"`) is LEFT FOR AFTER THE DRAW: the driver walks past it and the server asks it live. It is
 * also what an UNPLANNED deferred row gets (it holds nothing up); `'discard'` / `'decline'` on such a row answer it NOW.
 */
export type TableQuestionAnswer = 'first' | 'last' | 'decline' | 'discard' | 'defer';

/**
 * THE TABLE'S QUESTIONS ARE ROWS OF THE PLAY COMPOSER (TR51 — a reaction that asks the player is answered BEFORE the
 * press and rides the play's ONE POST). Answer every unanswered one by the card that asks it — a row the spec did not
 * plan for fails loudly (it would keep the commit rail out of reach). A row opens EITHER its answers' list OR — for a
 * question whose one answer is a hand pick — the HAND ALBUM straight away (the owner's rule of 2026-10-13: a card from
 * the hand is chosen IN the hand), and the driver reads which one stood up rather than assuming it.
 *
 * A question that MAY WAIT FOR A DRAW (2026-10-15) holds nothing up and is answered only when the spec plans an answer
 * for it; the cursor, OFFERED to it once, is walked on to the commit rail at the end — so the caller's next A plays.
 */
export async function answerTableQuestions(page: Page, answers: Readonly<Record<string, TableQuestionAnswer>>): Promise<void> {
  const missing = page.locator('.con-composer--play .con-composer__row--reaction.con-composer__row--missing');
  const deferred = page.locator('.con-composer--play .con-composer__row--reaction[data-tq-state="deferred"]');
  const composer = page.locator('.con-composer--play:visible');
  const album = page.locator('.con-hand[data-flow="picking"]');
  const options = page.locator('.con-composer--play .con-composer__sublist .con-vchoice__opt');
  /** The next row to answer: one that holds the commit up, else a deferred one the spec answers NOW. */
  const nextQuestion = async (): Promise<string | undefined> => {
    if (await missing.count() > 0) {
      return await missing.first().getAttribute('data-reaction-card') ?? '';
    }
    for (let i = 0; i < await deferred.count(); i++) {
      const card = await deferred.nth(i).getAttribute('data-reaction-card') ?? '';
      if (answers[card] !== undefined && answers[card] !== 'defer') {
        return card;
      }
    }
    return undefined;
  };
  for (let round = 0; round < 4; round++) {
    const card = await nextQuestion();
    if (card === undefined) {
      break;
    }
    const answer = answers[card];
    expect(answer, `an unplanned table question from «${card}»`).toBeDefined();
    expect(answer, `«${card}»'s question holds the commit up — it cannot be left for after the draw`).not.toBe('defer');
    const onRow = () => page.locator(
      `.con-composer--play .con-composer__row--focused[data-reaction-card="${card}"]:is(.con-composer__row--missing, [data-tq-state="deferred"])`).count();
    for (let i = 0; i < 6 && await onRow() === 0; i++) {
      await press(page, 'ArrowUp', 250);
    }
    for (let i = 0; i < 10 && await onRow() === 0; i++) {
      await press(page, 'ArrowDown', 250);
    }
    expect(await onRow(), `the cursor reached «${card}»'s question`).toBe(1);
    // A opens the row's surface: its list, or the album the question IS.
    const opened = await pressUntil(page, 'Enter', async () => await options.count() > 0 || await album.isVisible(), {tries: 3, settleMs: 900});
    expect(opened, `«${card}»'s question opens its answers`).toBe(true);
    if (await album.isVisible()) {
      await settle(page);
      if (answer === 'decline') {
        await expect(page.locator('.con-hand [data-decline-plate]'), 'the album\'s question line names the RT decline').toBeVisible();
        await pressUntil(page, 'Period', async () => await composer.count() === 1, {tries: 3, settleMs: 1200});
      } else {
        expect(answer, `«${card}» opened the hand album directly — answer it with the discard or the decline`).toBe('discard');
        await pressUntil(page, 'Enter', async () => await composer.count() === 1, {tries: 3, settleMs: 1200});
      }
      await expect(composer, 'the album hands the answer back').toHaveCount(1, {timeout: 15_000});
      continue;
    }
    if (answer === 'decline') {
      await expect(page.locator('.con-composer--play [data-decline-plate]'), 'the list\'s question line names the RT decline').toBeVisible();
      await press(page, 'Period', 900);
      continue;
    }
    const n = await options.count();
    if (answer === 'last') {
      for (let i = 0; i < n - 1; i++) {
        await press(page, 'ArrowDown', 250);
      }
    }
    await press(page, 'Enter', 900);
    if (answer === 'discard') {
      await expect(album, 'the discard opens the hand album').toBeVisible({timeout: 15_000});
      await settle(page);
      await pressUntil(page, 'Enter', async () => await composer.count() === 1, {tries: 3, settleMs: 1200});
      await expect(composer, 'the album hands the answer back').toHaveCount(1, {timeout: 15_000});
    }
  }
  expect(await missing.count(), 'every table question is answered').toBe(0);
  await passDeferredTableQuestions(page);
}

/**
 * THE COMMIT IS THE NEXT STOP: a table question that may wait for a draw (2026-10-15) is OFFERED to the cursor once —
 * on open, or after the answer above it — although it holds nothing up. Walk past it (leaving it for after the draw),
 * so the next A plays instead of opening its album.
 */
export async function passDeferredTableQuestions(page: Page): Promise<void> {
  const onDeferred = page.locator('.con-composer--play .con-composer__row--focused[data-tq-state="deferred"]');
  for (let i = 0; i < 6 && await onDeferred.count() > 0; i++) {
    await press(page, 'ArrowDown', 250);
  }
}

/**
 * Play `card` OUT OF THE HAND through the ordinary console path: RT wheel →
 * centre slot («КАРТЫ») → focus the card → A opens the play composer → A
 * confirms.
 *
 * Retried AS A WHOLE, because the honest exit condition is «the card left the
 * hand»: on a heavy frame any single press can be swallowed mid-flight (by
 * design — the commit guard), and the run then reaches the spec's subject with
 * the card still in hand and fails somewhere far away from the real cause
 * («Нет действий карт»). Between attempts it backs out of whatever stayed open
 * instead of pressing harder.
 *
 * ⚠️ THE VERDICT IS NOT `.con-hand [data-zoom-slot=<card>]` IS GONE. That node
 * is equally absent when the card was played and when the hand SCREEN simply
 * closed — a swallowed confirm therefore read as a successful play, and the run
 * walked on to the Action Browser, met «Нет действий карт» and blamed the
 * workspace for a card still sitting in hand. So: while the hand screen is up,
 * ask IT (card-exact); otherwise ask the DOCK's total, which is live on every
 * screen. Both are structural; neither can be true for the wrong reason.
 */
/**
 * THE VENUS BONUS PRE-SELECT (P89 · ledgers EL / EM): a composer whose branch raises Venus into the alternative board's
 * bonus HOLDS its commit until the bonus is answered — ONE row (`[data-venus-bonus-row]`) whose INNER step
 * (`[data-venus-inner]`) lays it out. The walk: bring the cursor onto the row, A enters the step, the 30 % finish's OR
 * (`wild` — `asStandard` by default; `onCard` takes the first candidate), then the fixed 2 × 3 grid: the cursor to
 * `lane` (a resource key — `steel` is the one a press's own price never moves), RB until nothing is left, A confirms and
 * leaves. A no-op without a bonus row. True once the row reads its answer (`data-venus-answered`).
 */
const VENUS_LANES = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'];

/**
 * THE CELL DOSSIER IS READ FOR ITS CELL, LOADED (FLAKE ZERO, class F). A d-pad step names the new cell on the board a
 * fetch before the panel's facts for it arrive, and the panel says which cell its facts belong to (`data-dossier-space`)
 * and whether the next ones are still on their way (`data-dossier-loading`). Wait for THIS cell, not loading — never a
 * stable read of whatever stood (three equal reads of the PREVIOUS cell's facts are still the previous cell's).
 * `space` undefined: whatever cell, loaded. Bounded; a dossier that never arrives is the caller's red.
 */
export async function dossierLoaded(page: Page, space?: string, timeoutMs = 15_000): Promise<void> {
  await page.waitForFunction((id) => {
    const el = document.querySelector('.con-context[data-dossier-space]');
    return el !== null && !el.hasAttribute('data-dossier-loading') && (id === null || el.getAttribute('data-dossier-space') === id);
  }, space ?? null, {polling: 50, timeout: timeoutMs});
}

/**
 * A SHEET THAT IS STILL LOADING IS NOT READ (CI 2026-11-14, `console-venus-bonus-hosts` H2). A composer mounts first
 * and takes its preview from the server a beat later — and everything a driver asks of it («is a bonus row owed?»,
 * «is a table question deferred?») is carried by that preview. Read during the load, «no row» is not an answer: the
 * driver took it for «nothing owed», pressed A blind — and once the preview landed those presses walked INTO the
 * bonus's inner step and laid the unit on its first lane (the play went through, the steel never came). So a read of
 * a composer waits for its own loading marker to leave — bounded; a sheet that never loads is the caller's red.
 * `mount` also waits for the composer to STAND first (the press that opens it may still be in a slow frame).
 */
export async function composerLoaded(page: Page, opts: {mount?: string, mountMs?: number, timeoutMs?: number} = {}): Promise<void> {
  const timeout = opts.timeoutMs ?? 15_000;
  if (opts.mount !== undefined) {
    await page.locator(opts.mount).first().waitFor({state: 'attached', timeout: opts.mountMs ?? 6_000}).catch(() => undefined);
  }
  await page.waitForFunction(() => document.querySelector('.con-composer__loading') === null, undefined, {polling: 50, timeout})
    .catch(() => undefined);
}

/** Is a Venus bonus still owed on screen — its inner step open, or its row unanswered? */
export async function venusOwed(page: Page): Promise<boolean> {
  await composerLoaded(page);
  return await page.locator('[data-venus-inner]').count() > 0 ||
    await page.locator('[data-venus-bonus-row]:not([data-venus-answered])').count() > 0;
}

/** Bring the cursor onto the bonus row and ENTER its inner step (A). True once `[data-venus-inner]` stands. */
export async function openVenusStep(page: Page): Promise<boolean> {
  const inner = page.locator('[data-venus-inner]').first();
  if (await inner.count() > 0) {
    return true;
  }
  const focusedRow = page.locator('.con-composer__row--focused [data-venus-bonus-row], .con-colfocus__steprow--focused [data-venus-bonus-row]');
  for (let i = 0; i < 12 && await focusedRow.count() === 0; i++) {
    await press(page, i < 6 ? 'ArrowDown' : 'ArrowUp', 260);
  }
  if (await focusedRow.count() === 0) {
    return false;
  }
  return pressUntil(page, 'Enter', async () => await inner.count() > 0, {tries: 3, settleMs: 600});
}

export async function answerVenusSpread(page: Page, lane?: string, opts: {wild?: 'onCard' | 'asStandard'} = {}): Promise<boolean> {
  const row = page.locator('[data-venus-bonus-row]').first();
  const inner = page.locator('[data-venus-inner]').first();
  await composerLoaded(page);
  if (await row.count() === 0 && await inner.count() === 0) {
    return true;
  }
  if (!await openVenusStep(page)) {
    return false;
  }
  const zone = async () => await inner.getAttribute('data-venus-focus-zone') ?? '';
  const index = async () => Number(await inner.getAttribute('data-venus-focus-index') ?? '0');
  // THE 30 % FINISH: the OR (only where it is really taken), then — on «a card» — its candidates.
  if (await inner.locator('[data-venus-wild]').count() > 0) {
    const want = opts.wild ?? 'asStandard';
    if (await inner.locator(`[data-venus-wild-option="${want}"][data-chosen]`).count() === 0) {
      for (let i = 0; i < 5 && await zone() !== 'wild'; i++) {
        await press(page, 'ArrowUp', 220);
      }
      await press(page, want === 'onCard' ? 'ArrowLeft' : 'ArrowRight', 220);
      await press(page, 'Enter', 400);
    }
    // «On a card» is a NESTED level (the owner, 2026-11-03): the door (`card`) opens the pick (`pick`), where A takes
    // the selector's focused card and returns to the grid.
    if (want === 'onCard' && await inner.locator('[data-venus-card][data-chosen]').count() === 0) {
      if (await zone() === 'card') {
        await press(page, 'Enter', 400);
      }
      if (await zone() === 'pick') {
        await pressUntil(page, 'Enter', async () => await zone() !== 'pick', {tries: 3, settleMs: 600});
      }
    }
  }
  // THE GRID: the cursor to `lane` (row and column), then RB until nothing is left.
  for (let i = 0; i < 5 && await zone() !== 'lane'; i++) {
    await press(page, 'ArrowDown', 220);
  }
  if (await zone() !== 'lane') {
    return false;
  }
  if (lane !== undefined && VENUS_LANES.includes(lane)) {
    const target = VENUS_LANES.indexOf(lane);
    for (let i = 0; i < 6 && await index() !== target; i++) {
      const at = await index();
      const dir = Math.floor(at / 3) !== Math.floor(target / 3) ?
        (target > at ? 'ArrowDown' : 'ArrowUp') :
        (target > at ? 'ArrowRight' : 'ArrowLeft');
      await press(page, dir, 220);
    }
  }
  const spread = inner.locator('[data-venus-spread]');
  for (let i = 0; i < 4 && (await spread.getAttribute('data-venus-spread-left')) !== '0'; i++) {
    await press(page, 'Period', 300);
  }
  if ((await spread.getAttribute('data-venus-spread-left')) !== '0') {
    return false;
  }
  // A on the laid-out grid CONFIRMS and leaves the step; the row reads its answer.
  await pressUntil(page, 'Enter', async () => await inner.count() === 0, {tries: 3, settleMs: 600});
  return await inner.count() === 0 && await row.getAttribute('data-venus-answered') !== null;
}

/**
 * OPEN THE PLAY COMPOSER OF `card` from the board home — the hand (RT wheel → centre), the card focused, A — VERIFIED:
 * the hand's own «input released» signal before the A (the dock-to-hand reveal gates it on purpose), act → verify →
 * retry on the composer standing, and the sheet LOADED before anything reads it. A spec-local «Enter, then wait 15 s
 * for the composer» was one blind press: swallowed by the reveal on a slow frame, it waited for a composer no press had
 * asked for (`console-arwind-inc` A · A2 on the box pinned to two cores).
 */
export async function openHandPlayComposer(page: Page, card: string): Promise<void> {
  const hand = page.locator('.con-hand');
  for (let i = 0; i < 4 && await hand.count() === 0; i++) {
    await press(page, 'Period', 600); // RT → the quick wheel
    await press(page, 'Enter', 1600); // centre slot → the hand screen
  }
  await page.locator(`.con-hand [data-zoom-slot="${card}"]`).waitFor({timeout: 20_000});
  const slots = await page.locator('.con-hand__slot[data-zoom-slot]').count();
  expect(await focusCard(page, card, ringWalk(Math.max(slots, 1), 1)), `«${card}» is focused in the hand`).toBeTruthy();
  await page.locator('.con-hand:not(.con-hand--transit)').waitFor({state: 'visible', timeout: 15_000});
  const composer = page.locator('.con-composer--play');
  for (let i = 0; i < 4 && await composer.count() === 0; i++) {
    await press(page, 'Enter', 1200);
  }
  await composer.waitFor({timeout: 15_000});
  await composerLoaded(page);
}

/** What a press on the play sheet can change: its selector, its commit, its cursor, its own life. */
function sheetSignature(page: Page): Promise<string> {
  return page.evaluate(() => {
    const sheet = document.querySelector('.con-composer--play');
    if (sheet === null) {
      return 'gone';
    }
    return JSON.stringify({
      cls: sheet.className, step: document.querySelector('.con-ptsel, [data-venus-inner]') !== null,
      cta: sheet.querySelector('.con-composer__cta')?.className ?? '',
      row: sheet.querySelector('.con-composer__row--focused')?.textContent ?? '',
    });
  }).catch(() => 'gone');
}

export async function playCardFromHand(page: Page, card: string, attempts = 3, opts: {venusLane?: string} = {}): Promise<boolean> {
  const inHand = page.locator(`.con-hand [data-zoom-slot="${card}"]`);
  const handScreen = page.locator('.con-hand');
  /**
   * THE WITNESS IS THE SERVER'S OWN HAND, never the dock's counter.
   *
   * `data-hand-total` is a VIEW, and the play cinematic deliberately freezes
   * the view it is animating (`latchedIncoming` / `latchedRevealed`), so the
   * dock can still read «1/1» with the card long gone and a placement already
   * standing on the board. `console-placement-dossier` failed exactly there:
   * the card WAS played, the tile prompt WAS live, and the driver reported
   * «never played the card» — then spent two more attempts pressing Escape
   * into the live placement, which is «Отменить размещение».
   */
  const placing = page.locator('.con-context__task-kicker');
  const played = async (): Promise<boolean> => {
    // A PAY-ON-COMMIT PLACEMENT IS THE PLAY ALREADY MADE. The card's own
    // `SelectSpace` follow-up is standing on the board; the card may still be
    // listed in hand until the tile lands, and a «cleanup» B here does not
    // tidy anything — it CANCELS the placement, which rolls the whole play
    // back. That is what made this driver report «never played the card»
    // about a card whose tile prompt was on screen: attempt 1 played it,
    // the dock-counter witness said no, the retry's Escapes undid it, and
    // three attempts later the hand was exactly as it started.
    if (await placing.count() > 0) {
      return true;
    }
    if (await handScreen.count() > 0) {
      return await inHand.count() === 0;
    }
    return page.evaluate(async (name) => {
      const id = new URLSearchParams(location.search).get('id') ?? '';
      const model = await (await fetch(`/api/player?id=${id}`)).json() as
        {cardsInHand?: ReadonlyArray<{name: string}>};
      return (model.cardsInHand ?? []).every((c) => c.name !== name);
    }, card).catch(() => false);
  };
  // THE DRIVER'S OWN TRAIL — what each attempt saw, printed when the card was never played (CI 2026-11-15,
  // `console-medical-institute` B: «Research was played from the hand» false 3 / 3 with nothing else to read).
  const trail: Array<string> = [];
  const look = async (): Promise<string> => page.evaluate(() => {
    const r = (window as unknown as {__conReady?: () => {holds?: Array<string>, playedHero?: {phase?: string},
      transport?: {waitingForType?: string, promptId?: number, requestInProgress?: boolean}}}).__conReady?.();
    const composer = document.querySelector('.con-composer--play');
    return JSON.stringify({
      hand: document.querySelector('.con-hand') !== null, transit: document.querySelector('.con-hand--transit') !== null,
      composer: composer !== null, loading: document.querySelector('.con-composer__loading') !== null,
      cta: composer?.querySelector('.con-composer__cta')?.className.replace(/\s+/g, ' ') ?? '',
      focused: composer?.querySelector('.con-composer__row--focused')?.textContent?.replace(/\s+/g, ' ').slice(0, 60) ?? '',
      sub: document.querySelector('.con-ptsel, [data-venus-inner]') !== null,
      hero: r?.playedHero?.phase ?? '', holds: r?.holds ?? [], prompt: `${r?.transport?.waitingForType ?? ''}#${r?.transport?.promptId ?? ''}`,
    });
  }).catch(() => '(no read)');
  for (let attempt = 0; attempt < attempts; attempt++) {
    await press(page, 'Period', 600); // RT → the quick wheel
    await press(page, 'Enter', 1600); // centre slot → the hand screen
    await inHand.waitFor({timeout: 12_000}).catch(() => {});
    trail.push(`#${attempt} hand ${await look()}`);
    // THE BUDGET IS THE RING, never a constant. A fixed 14 is smaller than the
    // hand on a wide deal, and the subject is as likely to be the LAST slot as
    // the first — the `deck` profile failed exactly here («Search For Life must
    // have been played») while fhd/tv4k passed, because the walk ran out of
    // steps rather than because anything was wrong. Same lesson `ringWalk`
    // already carries for `pickCards`.
    const slots = await page.locator('.con-hand__slot[data-zoom-slot]').count();
    const landed = await focusCard(page, card, ringWalk(Math.max(slots, 1), 1));
    if (!landed) {
      trail.push(`#${attempt} not focused (${slots} slots)`);
      // NEVER press A on the wrong card. Enter here plays whatever the cursor
      // happens to sit on, which spends the turn on an unrelated card and makes
      // the spec fail somewhere else entirely, several assertions later.
      for (let i = 0; i < 3 && await placing.count() === 0 &&
        await page.locator('.con-hand, .con-composer--play').count() > 0; i++) {
        await press(page, 'Escape', 700);
      }
      continue;
    }
    // The card is rendered before the dock-to-hand reveal releases input.
    // On a loaded 4K frame the fixed settle above can expire while A is still
    // deliberately gated, so wait for the hand's own structural ready signal.
    await page.locator('.con-hand:not(.con-hand--transit)')
      .waitFor({state: 'visible', timeout: 15_000});
    await press(page, 'Enter', 900); // open the play composer
    // …and the sheet is READ only once it stands with its preview in (`composerLoaded`).
    // (A press the frame swallowed opens nothing — the mount's wait is short and the attempt's own retry handles it.)
    await composerLoaded(page, {mount: '.con-composer--play, .con-context__task-kicker'});
    // A table question left for after a draw is offered to the cursor once — never answered by a blind A here.
    await passDeferredTableQuestions(page);
    // The alternative board's Venus bonus is PRE-SELECTED on the sheet (P89 · EL): the commit is held until it is laid out.
    await answerVenusSpread(page, opts.venusLane);
    // THE PLAY IS MADE once the played-hero scene is ARMED (PL-1841 ⑤): an event that pays FACE UP keeps its composer
    // standing through the pay-back on purpose, so «the composer is still there» is no witness — a press there hurries,
    // then CUTS, the table's answer playing on stage (`console-terraforming-deal` B · `console-palladin-shipping` B).
    const heroArmed = () => page.evaluate(() => {
      const phase = (window as unknown as {__conReady?: () => {playedHero?: {phase?: string}}}).__conReady?.()?.playedHero?.phase;
      return phase !== undefined && phase !== '' && phase !== 'idle';
    }).catch(() => false);
    trail.push(`#${attempt} composer ${await look()}`);
    // A — VERIFIED PRESS BY PRESS (CI 2026-11-15, `console-medical-institute` B, reproduced pinned to two cores): the
    // sheet's decision rows (the Institute's two «КУДА») are answered by A on the row → A in its selector, then A on
    // the commit. A fixed five blind presses read the sheet as it stood BEFORE each press had shown its effect, and one
    // swallowed press left the play a press short. Each A now waits for ITS effect on the sheet — a selector opened /
    // closed, the commit armed, the play gone — and a press that changed nothing is pressed again, bounded.
    for (let i = 0; i < 12 && await page.locator('.con-composer--play').count() > 0 && !await heroArmed(); i++) {
      const before = await sheetSignature(page);
      await press(page, 'Enter', 900);
      await expect.poll(async () => await heroArmed() || await sheetSignature(page) !== before, {timeout: 8000}).toBe(true).catch(() => undefined);
      trail.push(`#${attempt} A${i} ${await look()}`);
    }
    // The play LANDED — the server's own truth (`played()`), polled: the hero scene settles and the card lands in a
    // time the machine sets (a fixed 4.2 s stood here — too long on a fast box, a guess on a starved one).
    if (await expect.poll(played, {timeout: 8_000}).toBe(true).then(() => true, () => false)) {
      return true;
    }
    trail.push(`#${attempt} not played ${await look()}`);
    for (let i = 0; i < 3 && await placing.count() === 0 &&
      await page.locator('.con-hand, .con-composer--play').count() > 0; i++) {
      await press(page, 'Escape', 700);
    }
  }
  if (await played()) {
    return true;
  }
  console.log(`[playCardFromHand] «${card}» was never played:\n  ${trail.join('\n  ')}`);
  return false;
}

/**
 * Open the CARD ACTIONS workspace: RT wheel → ↑ slot. Verified entry with the
 * same retry discipline as every other press here (a press landing on a busy
 * 4K frame is deliberately consumed), and it closes a hand/play screen that
 * swallowed the wheel instead of pressing into it.
 */
/**
 * Open the RT QUICK WHEEL, verified.
 *
 * A single blind `Period` is not enough and never was: a press landing on a
 * busy frame is deliberately consumed, and at 4K that is the common case, not
 * the rare one — `console-surface-motion · tv4k` failed on exactly this
 * («locator('.con-quick') … Received: 0») while fhd passed. Same retry
 * discipline as {@link openCardActions}, including clearing a hand/play screen
 * that swallowed the press instead of yielding to it.
 */
/**
 * Open / close the FULLSCREEN card viewer with a verified press.
 *
 * `KeyX` (inspect) and `Escape` (close) are absorbed on a busy frame exactly
 * like every other console press, and the specs' local «3 blind tries then wait
 * 8s passively» could only ever time out once the tries ran out — the passive
 * half has nothing left to wait for. `console-blue-action-purchase · tv4k`
 * failed there while fhd and deck passed, which is the machine speaking, not
 * the product. Nudge while waiting, and give the caller ONE place to fix when
 * the viewer's entry changes again.
 *
 * …but never nudge an open that is already IN FLIGHT. The shell marks
 * `body.con-zoom-open` the instant the viewer's state opens, and the card flies
 * for a beat before the dialog shows; a second press in that beat ABORTS the
 * open (the product's X/B-mid-flight contract). On a loaded 4K runner the
 * flight outlasts the 1.2 s settle, so blind nudges ping-pong open → abort →
 * open and the loop can end on an abort (`console-parliament-v2 · tv-4k`).
 */
export async function openZoomViewer(page: Page, key = 'KeyX', maxMs = 20_000): Promise<void> {
  const zoom = page.locator('dialog.con-zoom[open]');
  const started = Date.now();
  while (Date.now() - started < maxMs && await zoom.count() === 0) {
    const inFlight = await page.evaluate(() => document.body.classList.contains('con-zoom-open'));
    if (inFlight) {
      await page.waitForFunction(() => document.querySelector('dialog.con-zoom[open]') !== null || !document.body.classList.contains('con-zoom-open'),
        undefined, {polling: 100, timeout: 8_000}).catch(() => undefined);
      continue;
    }
    await press(page, key, 1200);
  }
  await expect(zoom).toHaveCount(1, {timeout: 8_000});
}

/**
 * …and never nudge a CLOSE that is already in flight either. B starts the fly-
 * home (`dialog.con-zoom--closing`, every press swallowed until it lands), and
 * the dialog loses `[open]` only as the flight ends. On a loaded 4K runner that
 * outlasts the 1.2 s settle, so a blind nudge could be pressed in the very
 * instant the flight landed and reach the surface BEHIND the viewer — where B
 * means «свернуть» (`console-parliament-aquifer · tv-4k`: the payout stage
 * collapsed right after its L3 inspection).
 */
export async function closeZoomViewer(page: Page, maxMs = 15_000): Promise<void> {
  const zoom = page.locator('dialog.con-zoom[open]');
  const started = Date.now();
  while (Date.now() - started < maxMs && await zoom.count() > 0) {
    const inFlight = await page.evaluate(() => document.querySelector('dialog.con-zoom--closing[open]') !== null);
    if (inFlight) {
      await page.waitForFunction(() => document.querySelector('dialog.con-zoom--closing[open]') === null,
        undefined, {polling: 100, timeout: 8_000}).catch(() => undefined);
      continue;
    }
    await press(page, 'Escape', 1200);
  }
  await expect(zoom).toHaveCount(0, {timeout: 8_000});
}

export async function openQuickWheel(page: Page, tries = 8): Promise<void> {
  const wheel = page.locator('.con-quick');
  for (let i = 0; i < tries && await wheel.count() === 0; i++) {
    if (i > 0 && await page.locator('.con-hand').count() > 0) {
      await press(page, 'Escape', 600);
    }
    await press(page, 'Period', 700);
  }
  await expect(wheel).toHaveCount(1, {timeout: 10_000});
}

export async function openCardActions(page: Page, tries = 10): Promise<void> {
  const workspace = page.locator('.con-cardactions');
  for (let i = 0; i < tries && await workspace.count() === 0; i++) {
    if (i > 0 && await page.locator('.con-hand').count() > 0) {
      await press(page, 'Escape', 600);
    }
    await press(page, 'Period', 800);
    await press(page, 'ArrowUp', 1400);
  }
  await expect(workspace).toHaveCount(1, {timeout: 10_000});
}

/**
 * DESCEND into ACTION FOCUS: A on the focused action row recomposes the
 * browser's OWN frame into the stage (`.con-cardactions__stagewrap`).
 *
 * The retry is gated on the stage's ABSENCE, which is what makes it safe: a
 * press that lands while the browse layer is still settling is consumed by
 * design (the same commit guard `openCardActions` answers), while a second
 * press on an ALREADY OPEN stage would CONFIRM the action — so this presses
 * only while there is no stage, and never twice on one.
 *
 * The assertion stays: «A recomposes into the focus stage» is still proved,
 * just not «exactly one keystroke does it», which was never the contract and
 * is exactly the kind of claim a busy 4K frame falsifies at random.
 */
export async function openActionFocus(page: Page, tries = 4): Promise<void> {
  const stage = page.locator('.con-cardactions__stagewrap .con-composer--stage');
  for (let i = 0; i < tries && await stage.count() === 0; i++) {
    await press(page, 'Enter', 1200);
  }
  await expect(stage, 'A must recompose the browser into the ACTION FOCUS stage')
    .toHaveCount(1, {timeout: 8000});
}
