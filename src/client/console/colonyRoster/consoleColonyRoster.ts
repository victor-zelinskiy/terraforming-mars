/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE COLONY ROSTER CEREMONY — the CONTROLLER (reactive state, the two tempos,
 * the hold). A colony tile entering the game, leaving it, or being replaced in
 * its slot is an EVENT on screen: the planet leaves its place as an object and
 * the new one arrives as an object, docks in its slot, and the tile assembles
 * around it. Contract and the eleven laws: docs/COLONY_ROSTER_CEREMONY.md.
 *
 * TWO TEMPOS, ONE OWNER EACH — never two gates racing for one answer:
 *
 *  · THE PLAYER'S OWN FLOW is a client-ARMED transport gate, the colony
 *    build's shape: `armColonyRosterChange` at A (before the POST) →
 *    `detectColonyRosterChange` on the answer (the views' diff must BE the
 *    armed change, or the arm is dropped and the view simply applies) →
 *    `runColonyRosterCeremony` with the COMMIT HELD (the stage still shows what
 *    was confirmed: the leaving tile's seat, the hero in its projection pose)
 *    → the commit lands under the docked planet → the shell plays the LANDING.
 *
 *  · A WATCHER (somebody else changed the table while this screen shows the
 *    colony grid) is SEEDED from the views' diff in the transport's apply
 *    block (`seedColonyRosterHolds`): the table as PRESENTED stays the old one
 *    (`presentedColonyRoster`), the ceremony is owed and plays on the grid.
 *    With no grid on screen nothing is seeded — a hold nobody will release
 *    does not exist; the table is simply new.
 *
 * THE PRESENTED ROSTER IS ONE: `presentedColonyRoster(colonies)` is the only
 * reader of «which tiles stand on the grid» while a ceremony is owed or live.
 *
 * THE HOLD IS NAMED, REACTIVE AND BOUNDED: supplier `colony-roster`, released
 * by the landing (a handle's end fires on completion AND on interruption),
 * with an owner recovery (`expire`) and a diagnosis. Never a `setTimeout` as
 * the release. Input during the ceremony is `none`; A «presses it through»
 * (`hurryColonyRoster` — final poses at once, never a skipped beat's state
 * and never a second submit).
 *
 * THE CEREMONY IS A RUN OF THE FLOW TREE (architecture v2 — PLAN §10 · C4): `begin` opens it (`scene:colony-roster#n`
 * in the session), `end` ends it. The run owns its BEATS — each a wait of its scope on the beat's own motion
 * (`playBeat`), bounded by a ceiling and caught up (the final pose) past it — its SAFETY (a net on the motion clock,
 * over the whole ceremony) and its reduced-motion beat: all of them are taken back when it ends, on every path — there
 * is no timer id to clear. A beat never STARTS on an ended run, and what a beat left let go (the reseat's tiles, a tile
 * held dark for its arrival) is given back by the run's end. When the game screen leaves under it the ceremony is
 * aborted (`orphaned`), so no `reset…()` row is what keeps it out of the next game. A ceremony's tail ends only its OWN
 * run — never a newer one. The HOLD stays what it was: derived from `live` by the registry, on every path.
 */
import {nextTick, reactive} from 'vue';
import {ColonyName} from '@/common/colonies/ColonyName';
import {ColonyModel} from '@/common/models/ColonyModel';
import {PlayerViewModel, ViewModel} from '@/common/models/PlayerModel';
import {ColonyRosterChange} from '@/common/colonies/ColonyRoster';
import {registerAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {consoleReducedMotionActive} from '@/client/console/composables/useConsoleReducedMotion';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {createFlowRun} from '@/client/console/session/flowRun';
import {FlowScope, motion, WaitResult, WaitTarget} from '@/client/console/kernel/flowScope';
import {
  ROSTER_ARRIVE_MS, ROSTER_DEPART_MS, ROSTER_REDUCED_MS, ROSTER_RESEAT_MS, rosterBeats, rosterCeremonyMs, rosterDiff,
} from '@/client/console/colonyRoster/colonyRosterModel';
import {motionNet, whenPainted} from '@/client/console/session/sessionWaits';
import {
  RosterMotionHandle, holdTileForArrival, playHeroDepart, playReseatIn, playReseatOut, playStageArrive, playStageDepart,
  playTileArrive, playTileDepart, reseatGiveBack,
} from '@/client/console/colonyRoster/colonyRosterDirector';
import {onPressUnlanded} from '@/client/console/transport/pressUnwind';
import {owedAnswer} from '@/client/console/session/owedAnswer';

/** What the player confirmed at A — the change the answer must carry. */
export type ColonyRosterArm = {
  kind: ColonyRosterChange['kind'];
  removed?: ColonyName;
  added?: ColonyName;
  /** The same answer also builds the player's colony on the entering tile (the build hero then lands on this stage). */
  builds: boolean;
};

/** What the grid shows once the stage has folded home — the receipt of a finished change. */
export type ColonyRosterReceipt = {removed?: ColonyName, added?: ColonyName, built: boolean};

export const colonyRosterState = reactive({
  /** OWN FLOW: the confirmed change, awaiting its answer. */
  armed: undefined as ColonyRosterArm | undefined,
  /** The change being played (own flow or a watcher's). */
  change: undefined as ColonyRosterChange | undefined,
  /** A ceremony is on screen — input is `none`, the hold stands. */
  live: false,
  /** Which beat is playing ('' between them). */
  beat: '' as '' | 'depart' | 'reseat' | 'arrive',
  /** Where it plays: the tile's stage (the player's own flow) or the grid (a watcher). */
  scale: 'stage' as 'stage' | 'tile',
  /** A WATCHER's table as PRESENTED while its ceremony is owed / live — the models «before» (undefined = the live table). */
  held: undefined as ReadonlyArray<ColonyModel> | undefined,
  /** The slot that stands EMPTY right now — the free orbit ('' = none): the tile left, its successor has not docked. */
  orbit: '' as ColonyName | '',
  /** STAGE: the leaving tile's seat has let go (the seat hides). */
  seatGone: false,
  /** STAGE: the hero has DOCKED — the projection pose is dropped (orbit closed, rim up). */
  docked: false,
  /** OWN FLOW, after the commit: what the grid states while it stands as a receipt (no cursor, no verbs). */
  receipt: undefined as ColonyRosterReceipt | undefined,
  /** OWN FLOW: the LANDING is playing — the stage folds home into the slot and the receipt is read (input: none). */
  landing: false,
  /** Why the last ceremony could not be flown ('' = it flew). CONFESSED on the section root. */
  degraded: '',
});

/** THE DRAFT of a replacement: the tile chosen to LEAVE (level 1 → 2). Survives a park; cleared by the flow's end and the abort battery. */
export const colonyRosterDraft = reactive({
  outgoing: undefined as ColonyName | undefined,
});

let handle: RosterMotionHandle | undefined;
const runResolve = owedAnswer('colony-roster:gate', {orphaned: () => []});
/** THE CEREMONY'S RUN — it owns the ceremony's timers and ends with it (or with the game screen: the abort). */
const run = createFlowRun('colony-roster', {
  // THE FLAG IS THE RUN'S LIFE (`flowRun.ts`) — written nowhere else: it falls with the run, on every path.
  flag: (up) => {
    colonyRosterState.live = up;
  },
  orphaned: () => abortColonyRoster(),
});
/** The change the player's OWN gate just played — the apply block that follows it must not seed it again for the grid. */
let ownPlayed: string | undefined;

function signature(change: ColonyRosterChange): string {
  return `${change.kind}|${change.removed ?? ''}|${change.added ?? ''}|${change.slot}`;
}

/** «Is the colony GRID standing on screen right now (browse, not a stage, not the viewer's own transaction)?» — registered by the shell. */
let gridProbe: () => boolean = () => false;

export function registerColonyRosterHost(probe: (() => boolean) | undefined): void {
  gridProbe = probe ?? (() => false);
}

registerAnimationHoldSupplier('colony-roster', () => colonyRosterState.live, {
  diagnose: () => ({beat: colonyRosterState.beat, scale: colonyRosterState.scale, change: colonyRosterState.change}),
  // (Whatever the recovery throws, the run is over with it: the flag falls in the `finally`.)
  expire: () => {
    try {
      abortColonyRoster('expired');
    } finally {
      run.end({how: 'expired', bound: 'its hold outlived the ceiling'});
    }
  },
});

/** The pad is the ceremony's: every verb is `none` (A hurries it through). */
export function isColonyRosterInputLocked(): boolean {
  return colonyRosterState.live || colonyRosterState.landing;
}

/**
 * The player's OWN change is ANSWERED — confirmed, playing on its stage, landing, or being read as a receipt (a
 * watcher's ceremony on the grid is not the player's act). The command bar is a status from here on.
 */
export function colonyRosterAnswered(): boolean {
  return colonyRosterState.armed !== undefined || (colonyRosterState.live && colonyRosterState.scale === 'stage') ||
    colonyRosterState.receipt !== undefined || colonyRosterState.landing;
}

/** The shell's LANDING beat (the stage folding home, the receipt's read) — the pad stays the ceremony's through it. */
export function setColonyRosterLanding(on: boolean): void {
  colonyRosterState.landing = on;
}

/** A change is confirmed and its answer has not been played yet (the stage is pinned). */
export function colonyRosterPending(): boolean {
  return colonyRosterState.armed !== undefined || colonyRosterState.live;
}

/**
 * THE ONE READER of which tiles stand on the grid: the live table — or, while
 * a watcher's ceremony is owed / live, the table as it stood before.
 */
export function presentedColonyRoster(colonies: ReadonlyArray<ColonyModel>): ReadonlyArray<ColonyModel> {
  return colonyRosterState.held ?? colonies;
}

// ── element resolution ──────────────────────────────────────────────────────

function quoted(name: string): string {
  return name.replace(/["\\]/g, '\\$&');
}

function gridEl(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.con-colonies .con-colonies__grid');
}

function tileEl(name: string): HTMLElement | null {
  return gridEl()?.querySelector<HTMLElement>(`[data-test="con-colony-${quoted(name)}"]`) ?? null;
}

function stageEl(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('.con-colonies .con-colfocus');
}

function seatEl(): HTMLElement | null {
  return stageEl()?.querySelector<HTMLElement>('[data-roster-outgoing-seat]') ?? null;
}

/** A beat's ceiling over its own motion: a few frames of a starved 4K page (the class of the played stage's wave legs). */
const ROSTER_BEAT_SLACK_MS = 1500;
/** The ceremony's safety over its whole motion — the run's last net before its hold's own ceiling. */
const ROSTER_SAFETY_SLACK_MS = 4000;

type BeatPlay = (done: () => void) => RosterMotionHandle | undefined;

/**
 * A BEAT OF THE CEREMONY IS A WAIT OF ITS RUN on the beat's own motion (`kernel/flowScope.ts` `motion`): met when its
 * timeline ends — completed, hurried by A (`finish`), killed by the abort — and cancelled when the run ends under it, on
 * every road (an abort, the safety, the hold's expiry, the session leaving). Its bound is a CEILING (`motionCeilingMs` —
 * a faster setting shortens the motion, never the machine's frame); past it the beat is put where it ends (its final
 * pose), never waited out.
 */
function playBeat(scope: FlowScope<'scene'>, step: string, baseMs: number, play: BeatPlay): Promise<WaitResult<{completed: boolean}>> {
  return scope.wait(beatMotion(scope, step, play), {bound: {ms: motionCeilingMs(baseMs) + ROSTER_BEAT_SLACK_MS}});
}

/**
 * THE BEAT'S MOTION — started only while its ceremony stands: a beat NEVER starts on an ended run (an abort between the
 * reseat's two halves leaves the second one unplayed — the run's end gives the tiles back). With nothing to move (no
 * element, an ended run) it is a motion already over. However its wait settles, the beat stands at its final pose after
 * it (`finish` — a no-op on a timeline that has ended).
 */
function beatMotion(scope: FlowScope<'scene'>, step: string, play: BeatPlay): WaitTarget<{completed: boolean}> {
  const what = `roster ${step}`;
  let started: RosterMotionHandle | undefined = undefined;
  if (scope.ended === undefined) {
    started = play(() => {
      if (handle === started) {
        handle = undefined;
      }
    });
  }
  const playing = started;
  if (playing === undefined) {
    return {family: 'motion', what, arm: (met) => {
      met({completed: true});
      return () => {};
    }};
  }
  handle = playing;
  const own = motion(what, playing.timeline);
  return {...own, arm: (met) => {
    const stop = own.arm(met);
    return () => {
      stop();
      playing.finish();
    };
  }};
}

/** The reduced-motion beat: a span of the run — over at once when the run ends first. */
async function reducedBeat(scope: FlowScope<'scene'>): Promise<void> {
  await scope.sleep(motionMs(ROSTER_REDUCED_MS));
}

function begin(change: ColonyRosterChange, scale: 'stage' | 'tile'): FlowScope<'scene'> {
  colonyRosterState.change = change;
  colonyRosterState.scale = scale;
  // THE RUN OPENS where the ceremony goes live — its flag with it.
  const scope = run.begin(`${change.kind} on the ${scale}`);
  colonyRosterState.beat = '';
  colonyRosterState.degraded = '';
  // ITS SAFETY IS A NET OF THE RUN ON THE MOTION CLOCK: the beats it nets ride GSAP's clock, and a wall timer beside
  // them fires early on a starved frame. Taken back when the run ends, on every road. Its span is a CEILING over the
  // ceremony's motion: a faster setting shortens the beats, never the net.
  motionNet(motionCeilingMs(rosterCeremonyMs(change)) + ROSTER_SAFETY_SLACK_MS, 'the ceremony\'s safety', () => abortColonyRoster('safety'), scope);
  return scope;
}

function end(): void {
  colonyRosterState.beat = '';
  colonyRosterState.change = undefined;
  colonyRosterState.orbit = '';
  run.end();
  const resolve = runResolve.take();
  resolve?.();
}

/** A ceremony's TAIL ends its own run only: one that a newer ceremony replaced ends nothing of the newer one. */
function endOwn(scope: FlowScope<'scene'>): void {
  if (run.scope === scope) {
    end();
  }
}

// ── THE PLAYER'S OWN FLOW — the armed transport gate ────────────────────────

/** ARM (A on the stage, BEFORE the POST). */
export function armColonyRosterChange(arm: ColonyRosterArm): void {
  if (!pressArm.mayArm()) {
    return; // (a press while another is on its way: the funnel refuses it, so it arms — and overwrites — nothing)
  }
  colonyRosterState.armed = arm;
  pressArm.raise(); // (for THIS press — pressUnwind.ts)
  colonyRosterState.seatGone = false;
  colonyRosterState.docked = false;
  colonyRosterState.receipt = undefined;
  colonyRosterState.degraded = '';
}

/**
 * DETECT (the transport's commit path) — consume the arm exactly once. The
 * answer must really carry the armed change (the views' diff IS it): a parked
 * tail, a re-ask or a refusal carries none, the arm is dropped and the view
 * applies as it is.
 */
export function detectColonyRosterChange(prevView: ViewModel | undefined, newView: ViewModel | undefined): ColonyRosterChange | undefined {
  const arm = colonyRosterState.armed;
  if (arm === undefined) {
    return undefined;
  }
  const before = (prevView?.game?.colonies ?? []).map((c) => c.name);
  const after = (newView?.game?.colonies ?? []).map((c) => c.name);
  const change = rosterDiff(before, after);
  if (change === undefined || change.kind !== arm.kind || change.removed !== arm.removed || change.added !== arm.added) {
    // Not landed with this answer. The arm stays for a PARKED tail's later answer only while the flow that made it
    // stands — the shell clears it when the flow ends (`clearColonyRoster`).
    return undefined;
  }
  colonyRosterState.armed = undefined;
  return change;
}

/**
 * RUN (the transport awaits it with the commit HELD) — the stage's ceremony:
 * the leaving tile's seat lets go, then the hero docks. Resolves once the
 * planet has docked (the build hero and the commit follow). NEVER rejects: a
 * stage that cannot be measured is CONFESSED and lands in its final pose.
 */
export function runColonyRosterCeremony(change: ColonyRosterChange, builds: boolean): Promise<void> {
  return new Promise<void>((resolve) => {
    runResolve.arm(resolve);
    ownPlayed = signature(change);
    const scope = begin(change, 'stage');
    colonyRosterState.receipt = {removed: change.removed, added: change.added, built: builds};
    void playOnStage(scope, change).finally(() => endOwn(scope));
  });
}

async function playOnStage(scope: FlowScope<'scene'>, change: ColonyRosterChange): Promise<void> {
  const stage = stageEl();
  if (consoleReducedMotionActive() || stage === null) {
    if (stage === null) {
      colonyRosterState.degraded = `${change.kind}: no stage`;
    }
    colonyRosterState.seatGone = true;
    colonyRosterState.docked = true;
    await reducedBeat(scope);
    return;
  }
  for (const step of rosterBeats(change)) {
    if (scope.ended !== undefined) {
      return;
    }
    if (step === 'depart') {
      colonyRosterState.beat = 'depart';
      const seat = seatEl();
      // A replacement lets the leaving tile's SEAT go; a bare removal lets the HERO itself go.
      await playBeat(scope, 'depart', ROSTER_DEPART_MS, (done) => change.kind === 'replace' ?
        (seat === null ? undefined : playStageDepart(seat, done)) :
        playHeroDepart(stage, done));
      if (scope.ended !== undefined) {
        return; // (the end put the final poses — and a flow that cleared them after it is never written over)
      }
      colonyRosterState.seatGone = true;
    } else if (step === 'arrive') {
      colonyRosterState.beat = 'arrive';
      await playBeat(scope, 'arrive', ROSTER_ARRIVE_MS, (done) => playStageArrive(stage, () => {
        colonyRosterState.docked = true;
      }, done));
      if (scope.ended !== undefined) {
        return;
      }
      colonyRosterState.docked = true;
    }
    // (RESEAT is never played on the stage: the grid is parked under it, and its one fit happens there, unseen.)
  }
}

// ── A WATCHER — seeded from the views' diff ─────────────────────────────────

/**
 * THE APPLY-BLOCK SEED (`gameTransport.seedRewardHolds`, and `App.update` for
 * a poll / WS view): the table changed, nobody on this screen armed it, and
 * the colony grid stands → hold the presented table at «before» and owe the
 * ceremony. No grid → nothing is seeded. A no-op for every other view.
 */
export function seedColonyRosterHolds(before: PlayerViewModel | ViewModel | undefined, after: PlayerViewModel | ViewModel | undefined): void {
  if (colonyRosterState.live || colonyRosterState.armed !== undefined || colonyRosterState.held !== undefined) {
    return; // the player's own flow owns this answer — never seeded a second time
  }
  const was = before?.game?.colonies;
  const now = after?.game?.colonies;
  if (was === undefined || now === undefined || was.length === 0) {
    return;
  }
  const change = rosterDiff(was.map((c) => c.name), now.map((c) => c.name));
  if (change === undefined) {
    return;
  }
  if (ownPlayed === signature(change)) {
    // The player's own gate played this very change with the commit held — it is not a watcher's.
    ownPlayed = undefined;
    return;
  }
  if (!gridProbe()) {
    return;
  }
  colonyRosterState.held = was;
  const scope = begin(change, 'tile');
  // After the view applied and the DOM patched: the grid still shows the held table.
  void nextTick(() => {
    void playOnGrid(scope, change).finally(() => {
      // Its OWN held table and its OWN run only: an older ceremony's tail never releases, or ends, a newer one.
      if (colonyRosterState.held === was) {
        colonyRosterState.held = undefined;
      }
      endOwn(scope);
    });
  });
}

/** Two frames of the run: the released table has rendered and the section's one fit has landed (bounded, as ever). */
function settled(scope: FlowScope<'scene'>): Promise<void> {
  return whenPainted(2, 400, scope);
}

async function playOnGrid(scope: FlowScope<'scene'>, change: ColonyRosterChange): Promise<void> {
  if (scope.ended !== undefined) {
    return; // (ended before its first look — the abort put the final poses)
  }
  const grid = gridEl();
  if (consoleReducedMotionActive() || grid === null) {
    if (grid === null) {
      colonyRosterState.degraded = `${change.kind}: no grid`;
    }
    colonyRosterState.held = undefined;
    await reducedBeat(scope);
    return;
  }
  const release = async (): Promise<void> => {
    colonyRosterState.held = undefined;
    await nextTick();
  };
  // (Every `scope.ended` below is the same law: past an await the ceremony may have ended — then nothing of it is
  // written, held or played any more; its end has put the final poses.)
  /** The arriving tile's hold, given back by the run's end — dropped once its arrival has played (its end gives it back). */
  let arrivalOwed: () => void = () => {};
  for (const step of rosterBeats(change)) {
    if (scope.ended !== undefined) {
      return;
    }
    colonyRosterState.beat = step;
    if (step === 'depart') {
      const tile = change.removed === undefined ? null : tileEl(change.removed);
      if (tile === null) {
        colonyRosterState.degraded = `${change.kind}: no tile ${change.removed}`;
      } else {
        await playBeat(scope, 'depart', ROSTER_DEPART_MS, (done) => playTileDepart(tile, done));
      }
      if (change.kind === 'replace' && change.added !== undefined) {
        if (scope.ended !== undefined) {
          return;
        }
        // THE SLOT EXISTS BEFORE THE OBJECT: the new tile mounts in the very slot, dark — the free orbit.
        colonyRosterState.orbit = change.added;
        await release();
        const arriving = tileEl(change.added);
        if (scope.ended !== undefined) {
          return;
        }
        if (arriving !== null) {
          // (Held dark until it arrives — and given back by the run's end if it never does.)
          arrivalOwed = scope.defer(holdTileForArrival(arriving));
        }
      }
    } else if (step === 'reseat') {
      // The NUMBER of tiles changes: content lets go, the table is released, the ONE fit lands, content returns. The
      // content comes back on every road: the in-half brings it, or — the ceremony ended first — the run's end does.
      const contentOwed = scope.defer(reseatGiveBack(grid));
      await playBeat(scope, 'reseat out', ROSTER_RESEAT_MS, (done) => playReseatOut(grid, done));
      if (scope.ended !== undefined) {
        return;
      }
      if (change.kind === 'add' && change.added !== undefined) {
        colonyRosterState.orbit = change.added;
      }
      await release();
      await settled(scope);
      if (scope.ended !== undefined) {
        return; // A BEAT NEVER STARTS ON AN ENDED CEREMONY — the in-half is not played over an abort
      }
      const arriving = change.kind === 'add' && change.added !== undefined ? tileEl(change.added) : null;
      if (arriving !== null) {
        arrivalOwed = scope.defer(holdTileForArrival(arriving));
      }
      await playBeat(scope, 'reseat in', ROSTER_RESEAT_MS, (done) => playReseatIn(grid, arriving, done));
      contentOwed(); // (the in-half has ended — whichever way — and its end brought the content back)
    } else {
      const tile = change.added === undefined ? null : tileEl(change.added);
      if (tile === null) {
        colonyRosterState.degraded = `${change.kind}: no tile ${change.added}`;
      } else {
        await playBeat(scope, 'arrive', ROSTER_ARRIVE_MS, (done) => playTileArrive(tile, done));
        arrivalOwed(); // (the arrival has ended — whichever way — and its end gave the layers back)
      }
      if (scope.ended !== undefined) {
        return;
      }
      colonyRosterState.orbit = '';
    }
  }
}

// ── hurry · abort · clear ───────────────────────────────────────────────────

/** A during the ceremony — «дожать»: the playing beat jumps to its final pose (the next beat then plays; never a second submit). */
export function hurryColonyRoster(): void {
  handle?.finish();
}

/** ABORT — a refusal, a safety, an expired hold, an unmount: final poses, every hold of its own released. */
export function abortColonyRoster(why: string = 'abort'): void {
  if (colonyRosterState.live && why !== 'abort') {
    colonyRosterState.degraded = `${colonyRosterState.change?.kind ?? ''}: ${why}`;
  }
  const playing = handle;
  handle = undefined;
  playing?.kill();
  colonyRosterState.held = undefined;
  // (The STAGE's final poses, for a ceremony that plays on the stage. A watcher's — on the grid's tiles — has none: raised for
  // it, they stood with nobody to lower them, and the next change opened with its planet already docked.)
  if (colonyRosterState.live && colonyRosterState.scale === 'stage') {
    colonyRosterState.seatGone = true;
    colonyRosterState.docked = true;
  }
  if (colonyRosterState.live || runResolve.armed) {
    end();
  }
}

/**
 * The flow that armed the change is over (or was refused / cancelled): the
 * arm, the draft and the receipt go; a ceremony mid-flight ends in its final
 * pose. Idempotent — the transport's abort battery calls it on every refusal.
 */
export function clearColonyRoster(): void {
  abortColonyRoster();
  colonyRosterState.armed = undefined;
  colonyRosterState.receipt = undefined;
  colonyRosterState.landing = false;
  colonyRosterState.seatGone = false;
  colonyRosterState.docked = false;
  colonyRosterDraft.outgoing = undefined;
  ownPlayed = undefined;
}

/** A refused submit: the arm goes, the DRAFT stays (the player is still choosing — B walks back as before). */
export function disarmColonyRoster(): void {
  abortColonyRoster();
  colonyRosterState.armed = undefined;
  colonyRosterState.receipt = undefined;
  colonyRosterState.seatGone = false;
  colonyRosterState.docked = false;
}

/** Test-only reset. */
export function resetColonyRoster(): void {
  clearColonyRoster();
  colonyRosterState.degraded = '';
  gridProbe = () => false;
}

// A PRESS THAT DID NOT LAND (refused, lost): what this module armed for it unwinds — declared here, run by the
// transport's ordered pass (architecture v2 — PLAN §5 · L1; the number is its place — `unwindUnlandedPress`).
// A colony ROSTER change (TR10, Aridor, the solo trim): the answer was refused — no arm, no ceremony; the draft of
// the leaving tile stays (the player is still choosing).
const pressArm = onPressUnlanded('colony-roster', disarmColonyRoster, 170);
