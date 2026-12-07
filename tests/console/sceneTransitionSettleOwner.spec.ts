import {expect} from 'chai';
import {beginLoading, loadingScreenState, noteScreenResolved, REVEAL_MS, resetSceneTransitionForTest} from '@/client/console/loadingScreenState';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {resetFlowKernel, waitTable} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, endConsoleSession, resetConsoleSession} from '@/client/console/session/consoleSession';

/**
 * THE CURTAIN'S SETTLE IS THE CURTAIN'S (FREEZE ZERO, stage 3 — every wait bounded and OWNED; the reading of
 * `loadingScreenState.maybeReveal`).
 *
 * Before the reveal the director waits for two painted frames and re-verifies — a hold registered meanwhile postpones
 * the reveal. Those frames were two `probeTick`s, and a probe tick's fallback is a release of the GAME SESSION: the
 * curtain, which belongs to the PAGE (a transition crosses game screens), had its settle in the game screen's wait
 * table, and the game screen's end stood in for a painted frame (the release comes due at its owner's end). Now the
 * settle is a wait of the TRANSITION's run (`scene:scene-transition#n`, under the page's scope): no game screen owns
 * it, and none ends it.
 */
async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

describe('the scene transition\'s settle — a wait of the transition, never of the game screen', () => {
  let clock: ManualFlowClock;

  beforeEach(() => {
    resetSceneTransitionForTest();
    resetFlowKernel();
    resetConsoleSession();
    clock = createManualClock(0);
    setFlowClock(clock);
  });
  afterEach(() => {
    resetSceneTransitionForTest();
    setFlowClock(undefined);
    resetConsoleSession();
    resetFlowKernel();
  });

  it('a game screen standing under the curtain owns no wait of its settle — and its end does not end the settle', async () => {
    const game = beginConsoleSession();
    beginLoading('sync');
    // A screen with no boot work: the settle starts at once.
    noteScreenResolved('cards');
    expect(loadingScreenState.phase, 'settling — still covered').to.eq('covering');
    const gameRows = () => waitTable().filter((row) => row.owner.startsWith('session:game')).map((row) => row.what);
    const settleRows = () => waitTable().filter((row) => row.owner.startsWith('scene:scene-transition') && row.family === 'motion');
    expect(gameRows(), 'no wait of the curtain is the game screen\'s').to.deep.eq([]);
    expect(settleRows().map((row) => row.what), 'the settle is a wait of the transition').to.deep.eq(['2 frames']);

    // The game screen leaves while the curtain settles.
    endConsoleSession('the game screen left', game);
    await microtasks();
    expect(loadingScreenState.phase, 'the screen\'s end is no painted frame').to.eq('covering');
    expect(settleRows().map((row) => row.what), 'the settle still stands, the transition\'s').to.deep.eq(['2 frames']);

    // Its own frames (or its bound) end it: the reveal, then the curtain down.
    clock.advance(100);
    await microtasks();
    expect(loadingScreenState.phase).to.eq('revealing');
    clock.advance(REVEAL_MS + 1);
    expect(loadingScreenState.active).to.eq(false);
    expect(waitTable().filter((row) => row.owner.startsWith('scene:scene-transition')), 'nothing of the transition stands').to.deep.eq([]);
  });
});
