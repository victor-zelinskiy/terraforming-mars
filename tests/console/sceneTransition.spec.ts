import {expect} from 'chai';
import {
  ARM_WATCHDOG_MS,
  BOOT_STALL_MS,
  DEFAULT_HOLD_MAX_MS,
  REVEAL_MS,
  TEXT_APPEAR_MS,
  TEXT_MIN_DWELL_MS,
  armSceneDestination,
  beginLoading,
  deferSceneReveal,
  endLoading,
  failLoading,
  loadingScreenState,
  noteCurtainTextPainted,
  noteScreenResolved,
  onSceneRevealed,
  pageLeaves,
  resetSceneTransitionForTest,
  sceneTransitionInputLocked,
} from '@/client/console/loadingScreenState';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {dispatchConsoleIntent, registerConsoleIntentHandler} from '@/client/console/consoleRouter';
import {waitTable} from '@/client/console/kernel/flowScope';

/**
 * SCENE TRANSITION DIRECTOR — the readiness-gated state machine of every
 * screen boundary (menu ⇄ game ⇄ campaign). These specs drive it on the flow
 * kernel's MANUAL clock — every wait of the director is a wait of the kernel
 * (its beats, its holds' bounds, the text's dwell, the settle's two painted
 * frames: a frame of the manual clock is 16 ms of it) — so every race (fast
 * load, slow load, bounded hold, stale release, a hold registered mid-settle)
 * is deterministic: none of them passes because of a real timeout.
 */

/** The settle's two painted frames on the manual clock (16 ms each). */
const SETTLE_FRAMES_MS = 2 * 16;

/** Let every promise chain run (the settle's continuation is one). */
async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

/** The director's clock under the spec's hand: its timers (sync) and its settle (two frames, then its continuation). */
class SceneClock {
  constructor(private readonly clock: ManualFlowClock) {}
  /** Advance the clock, firing due timers and frames in order. */
  advance(ms: number): void {
    this.clock.advance(ms);
  }
  /** Let the settle window pass: its two painted frames, then the continuation that re-verifies and reveals. */
  async flushSettle(): Promise<void> {
    await microtasks();
    this.clock.advance(SETTLE_FRAMES_MS);
    await microtasks();
  }
  /** Is the settle standing (its two frames a wait of the transition's run)? */
  get settling(): boolean {
    return waitTable().some((row) => row.owner.startsWith('scene:scene-transition') && row.what === '2 frames');
  }
}

describe('sceneTransition (the director state machine)', () => {
  let sched: SceneClock;

  beforeEach(() => {
    resetSceneTransitionForTest();
    const clock = createManualClock(0);
    setFlowClock(clock);
    sched = new SceneClock(clock);
  });

  afterEach(() => {
    resetSceneTransitionForTest();
    setFlowClock(undefined);
  });

  /** Run the settle window + the reveal dissolve to completion. */
  async function finishReveal(): Promise<void> {
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('revealing');
    sched.advance(REVEAL_MS + 1);
    expect(loadingScreenState.phase).to.eq('idle');
    expect(loadingScreenState.active).to.eq(false);
  }

  it('fast path: an unaware screen reveals after a settled frame, with no text ever shown', async () => {
    beginLoading('sync');
    expect(loadingScreenState.phase).to.eq('covering');
    expect(sceneTransitionInputLocked()).to.eq(true);
    noteScreenResolved('cards');
    expect(loadingScreenState.phase).to.eq('covering'); // still settling
    await finishReveal();
    expect(loadingScreenState.textShown).to.eq(false);
    // The text timer must be dead: advancing past TEXT_APPEAR_MS after the
    // reveal may not resurrect the status line (epoch guard).
    sched.advance(TEXT_APPEAR_MS * 2);
    expect(loadingScreenState.textShown).to.eq(false);
    expect(sceneTransitionInputLocked()).to.eq(false);
  });

  it('an aware screen holds the curtain until the destination arms and every hold releases', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('covering'); // not armed yet

    const release = deferSceneReveal('board-fit');
    armSceneDestination();
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('covering'); // hold outstanding

    release();
    await finishReveal();
  });

  it('a hold registered DURING the settle window postpones the reveal', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    armSceneDestination();
    expect(sched.settling, 'the settle stands').to.eq(true);
    // A surface mounts late and registers its hold mid-settle.
    const release = deferSceneReveal('late-surface');
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('covering');
    release();
    await finishReveal();
  });

  it('text policy: a wait past TEXT_APPEAR_MS shows the status block and holds it readable', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    const release = deferSceneReveal('slow-data');
    armSceneDestination();
    sched.advance(TEXT_APPEAR_MS + 10);
    expect(loadingScreenState.textShown).to.eq(true);
    // The data lands right after the text appeared — the reveal must wait
    // out the dwell, not flash the line.
    release();
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('covering');
    sched.advance(TEXT_MIN_DWELL_MS + 10);
    await finishReveal();
  });

  it('text policy: the readable dwell counts from the PAINT of the line, never from the flag (a busy boot paints late)', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    const release = deferSceneReveal('slow-data');
    armSceneDestination();
    sched.advance(TEXT_APPEAR_MS + 10);
    expect(loadingScreenState.textShown).to.eq(true);
    // The main thread is busy: the line reaches the screen 500 ms after the flag.
    sched.advance(500);
    noteCurtainTextPainted();
    release();
    await sched.flushSettle();
    // The flag's own dwell has run out — the painted line has not been read for its dwell yet.
    sched.advance(TEXT_MIN_DWELL_MS - 500 + 10);
    await sched.flushSettle();
    expect(loadingScreenState.phase, 'the line was on screen for less than its dwell').to.eq('covering');
    sched.advance(500);
    await finishReveal();
  });

  it('long wait flips the long-wait phrasing', () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    armSceneDestination();
    deferSceneReveal('very-slow', 20000);
    sched.advance(9500);
    expect(loadingScreenState.longWait).to.eq(true);
  });

  it('every hold is BOUNDED: an unreleased hold force-releases at its max', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    armSceneDestination();
    deferSceneReveal('stuck');
    sched.advance(DEFAULT_HOLD_MAX_MS + TEXT_MIN_DWELL_MS + TEXT_APPEAR_MS + 10);
    await finishReveal();
  });

  it('arm watchdog: an aware screen whose destination never arms reveals anyway', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    sched.advance(ARM_WATCHDOG_MS + TEXT_MIN_DWELL_MS + TEXT_APPEAR_MS + 10);
    await finishReveal();
  });

  it('boot stall: covering with no route resolution becomes the error state', () => {
    beginLoading('sync');
    sched.advance(BOOT_STALL_MS + 10);
    expect(loadingScreenState.error).to.not.eq('');
    expect(loadingScreenState.active).to.eq(true);
    expect(loadingScreenState.textShown).to.eq(true);
    // The error state keeps the curtain's own buttons interactive.
    expect(sceneTransitionInputLocked()).to.eq(false);
  });

  it('a stale release after the transition ended is a no-op', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    const release = deferSceneReveal('old');
    armSceneDestination();
    endLoading();
    expect(loadingScreenState.phase).to.eq('idle');
    release(); // must not throw, must not resurrect anything
    sched.advance(60000);
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('idle');
    expect(loadingScreenState.active).to.eq(false);
  });

  it('a stale async completion from a PREVIOUS transition cannot touch the next one', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    const staleRelease = deferSceneReveal('previous-attempt');
    armSceneDestination();
    // A newer command supersedes the whole attempt.
    beginLoading('expedition');
    noteScreenResolved('player-home');
    const release = deferSceneReveal('current');
    armSceneDestination();
    staleRelease(); // the old attempt's completion lands late — ignored
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('covering');
    release();
    await finishReveal();
  });

  it('failLoading during covering becomes the readable error state; resolution is ignored', async () => {
    beginLoading('sync');
    failLoading('Error getting game data');
    expect(loadingScreenState.error).to.eq('Error getting game data');
    expect(loadingScreenState.textShown).to.eq(true);
    noteScreenResolved('player-home');
    armSceneDestination();
    await sched.flushSettle();
    sched.advance(60000);
    expect(loadingScreenState.active).to.eq(true);
    expect(loadingScreenState.error).to.eq('Error getting game data');
  });

  /*
   * A CURTAIN THAT FAILED ASKS THE PLAYER (2026-12-27, random presses over a finished game). A page on its way out whose next one never came says
   * «Error · Retry» after half a minute; the game's own shell still stood under it, took every A for itself, and the button was never
   * reached by a gamepad: no way out of that screen but the power of the console.
   */
  it('the failed curtain\'s button is the pad\'s: nothing that still stands under it takes a press, and before the failure nothing gets one at all', () => {
    const under: Array<string> = [];
    const off = registerConsoleIntentHandler((intent) => {
      under.push(intent.kind);
      return true;
    });
    try {
      beginLoading('sync');
      expect(dispatchConsoleIntent({kind: 'press', button: 'confirm'}), 'it stands: the press is absorbed').to.eq(true);
      failLoading('Error getting game data');
      expect(pageLeaves(), 'the judges have nothing to read under it').to.eq(true);
      expect(dispatchConsoleIntent({kind: 'press', button: 'confirm'}), 'it asks: the press goes on to its own button (`focusScopes` · loadingScreen)').to.eq(false);
      expect(dispatchConsoleIntent({kind: 'nav', dir: 'down', repeat: false})).to.eq(false);
      expect(under).to.deep.eq([]);
    } finally {
      off();
      resetSceneTransitionForTest();
    }
    expect(pageLeaves()).to.eq(false);
  });

  it('onSceneRevealed fires at the reveal, and immediately when nothing covers', async () => {
    let calls = 0;
    onSceneRevealed(() => calls++);
    expect(calls).to.eq(1); // idle → immediate

    beginLoading('sync');
    onSceneRevealed(() => calls++);
    noteScreenResolved('cards');
    expect(calls).to.eq(1); // still covering
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('revealing');
    expect(calls).to.eq(2); // fired at the reveal
    sched.advance(REVEAL_MS + 1);
    expect(loadingScreenState.phase).to.eq('idle');
  });

  it('default contexts follow the legacy stage vocabulary', () => {
    beginLoading('expedition');
    expect(loadingScreenState.context?.kind).to.eq('new-game');
    beginLoading('interface');
    expect(loadingScreenState.context?.kind).to.eq('main-menu');
    beginLoading('sync');
    expect(loadingScreenState.context?.kind).to.eq('resume-game');
    beginLoading('sync', {kind: 'campaign-mission', mission: 2, missionCount: 4, resume: true});
    expect(loadingScreenState.context).to.deep.eq({kind: 'campaign-mission', mission: 2, missionCount: 4, resume: true});
  });

  it('duplicate hold names stay independent', async () => {
    beginLoading('sync');
    noteScreenResolved('player-home');
    const a = deferSceneReveal('fonts');
    const b = deferSceneReveal('fonts');
    armSceneDestination();
    a();
    await sched.flushSettle();
    expect(loadingScreenState.phase).to.eq('covering');
    b();
    await finishReveal();
  });
});
