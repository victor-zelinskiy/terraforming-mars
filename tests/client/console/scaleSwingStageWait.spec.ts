/*
 * «ОБРАТНЫЙ ХОД» — THE STAGE WAIT IS THE SCENE's OWN (FREEZE ZERO, stage 3 — every wait bounded and OWNED).
 *
 * The scene of a parameter swing waits for its stage — a board the player can see, the park done with its scales. That
 * wait was a Vue watcher inside a hand-made promise: no scope owned it, and it ended only when somebody remembered to
 * tell it — the module's reset bumping a counter its watcher read. Whatever ended the scene another way left it
 * standing: a session that ended under the scene (a shell gone without its leave pass) took the scene's run and the
 * ledger's debt with it, and the wait stood on, its node `ceiling:scale-swing:stage` overdue for ever — its only bound
 * was the ledger's due, and the ledger kept no debt for it any more.
 *
 * Now the wait is a wait of the scene's RUN (`swingRun.scope.wait(until(…), {bound})`):
 *  · it is a row of the kernel's wait table under the run, with its bound — and the abort takes it out;
 *  · the run's end ends it, by any path — the session ending under the scene included — and the module comes to rest;
 *  · it carries its OWN bound: a due the ledger never says ends on it, the scene lets go, degraded, said once;
 *  · a stage met inside the very stretch that took it back (the edge that gave the board back also opened the park's
 *    drain) is waited for again — the wait reads its condition at once, the run moves on a microtask later.
 */
import {expect} from 'chai';
import {Phase} from '@/common/Phase';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParameterSwingModel} from '@/common/models/ParameterSwingModel';
import {resetScaleSwing, SCALE_SWING_KEY, scaleSwingState, seedParameterSwings} from '@/client/console/scaleSwing/scaleSwingDirector';
import {SWING_STAGE_DUE_MS} from '@/client/console/scaleSwing/scaleSwingModel';
import {boardBeatParkState, registerBoardCoverReasons, registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {resetScaleStepRating} from '@/client/console/scaleStepReward/scaleStepRatingBeat';
import {resetScaleMarkerPoses} from '@/client/components/board/scaleMarkerArrival';
import {clearPanelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY} from '@/client/console/resourceTransfer/resourceTransferModel';
import {presentationLedgerSnapshot, resetPresentationLedger} from '@/client/console/presentationLedger';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {ceilingStats} from '@/client/console/waitGraph/ceilingWait';
import {waitTable} from '@/client/console/kernel/flowScope';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, consoleSessionLive, endConsoleSession} from '@/client/console/session/consoleSession';

const STAGE = 'the stage of the scale swing';

/** The raise and the fall in ONE response (the oceans at their maximum). */
const ONE_RESPONSE = {
  seq: 501, source: {card: 'Ecological Experiment'}, player: 'blue', rating: 22,
  up: [
    {parameter: 'temperature', before: -12, after: -10, tr: 1, claimed: []},
    {parameter: 'oxygen', before: 4, after: 5, tr: 1, claimed: []},
  ],
  down: [
    {parameter: 'oceans', atMax: true, at: 9},
    {parameter: 'temperature', before: -10, after: -12},
    {parameter: 'oxygen', before: 5, after: 4},
  ],
} as unknown as ParameterSwingModel;

function view(terraformRating: number, parameterSwings: Array<ParameterSwingModel>): PlayerViewModel {
  return {
    id: 'p-blue',
    thisPlayer: {color: 'blue', terraformRating, megacredits: 20},
    game: {phase: Phase.ACTION, temperature: -12, oxygenLevel: 4, oceans: 9, venusScaleLevel: 0, scaleBonusClaims: {}, parameterSwings},
  } as unknown as PlayerViewModel;
}

/** The swing of ONE_RESPONSE seeded for the viewer (the mover). */
function seedOneResponse(): void {
  seedParameterSwings(view(20, []), view(22, [ONE_RESPONSE]));
}

async function flush(n = 30): Promise<void> {
  for (let i = 0; i < n; i++) {
    await Promise.resolve();
  }
}

/** The stage waits of the wait graph standing now — each by its record. */
function standingStage(): Array<string> {
  return collectWaitNodes(Date.now()).filter((node) => node.id.startsWith('ceiling:scale-swing:stage#')).map((node) => (node.detail ?? node.id).split(' · ')[0]);
}

/** The kernel's rows of the stage wait — whose they are (the run's id without its number) and their bound. */
function stageRows(): Array<{owner: string, boundMs: number | undefined}> {
  return waitTable().filter((row) => row.what === STAGE).map((row) => ({owner: row.owner.replace(/#\d+$/, ''), boundMs: row.boundMs}));
}

function owedSwing(): string | undefined {
  return presentationLedgerSnapshot().stories.find((story) => story.id === SCALE_SWING_KEY)?.why;
}

describe('scaleSwingDirector — the stage wait is a wait of the scene\'s own run', () => {
  let watchable = false;

  const rest = (): void => {
    resetScaleSwing();
    resetScaleStepRating();
    resetBoardBeatPark();
    resetScaleMarkerPoses();
    resetPresentationLedger();
    clearPanelRewardHold();
  };

  beforeEach(() => {
    rest();
    watchable = false;
    registerBoardWatchableProbe(() => watchable);
    document.body.innerHTML = '';
  });

  afterEach(() => {
    if (consoleSessionLive()) {
      endConsoleSession('the row ended');
    }
    rest();
    registerBoardWatchableProbe(undefined);
    registerBoardCoverReasons(undefined);
    document.body.innerHTML = '';
  });

  it('the wait is a bounded row of the kernel\'s wait table under the scene\'s run — and the abort takes it out', async () => {
    seedOneResponse();
    await flush();
    expect(scaleSwingState.phase, 'premise: the board is covered — the scene waits for its stage').eq('waiting');

    const rows = stageRows();
    expect(rows.map((row) => row.owner), 'the stage wait is the scene\'s run\'s own').deep.eq(['story:scale-swing']);
    expect(rows[0].boundMs, 'bounded: the ledger\'s due ends it, its own bound stands just past it').to.be.within(SWING_STAGE_DUE_MS, SWING_STAGE_DUE_MS + 2_000);

    resetScaleSwing();
    await flush();
    expect(stageRows(), 'the abort ended the run, and its wait with it').deep.eq([]);
    expect(standingStage(), 'no node stands').deep.eq([]);
  });

  it('a session that ends under the scene — its shell gone without the leave pass — ends the wait; the scene comes to rest', async () => {
    // The player's own screen covers the board: the scene's owed hold stands down (the player's time), so no hold's
    // recovery is there to end the scene with the session — only the scene's own run is.
    registerBoardCoverReasons(() => ['section']);
    beginConsoleSession();
    seedOneResponse();
    await flush();
    expect({phase: scaleSwingState.phase, stage: standingStage(), display: boardBeatParkState.swingParams, rating: heldStock(RATING_RAIL_KEY)},
      'premise: the scene waits for its stage, its start presented, the raise\'s rating held')
      .deep.eq({phase: 'waiting', stage: ['swing 501'], display: {temperature: -12, oxygenLevel: 4}, rating: 2});

    endConsoleSession('the shell died without its leave pass');
    await flush();

    expect(standingStage(), 'the stage wait of a scene whose session is gone stands no more').deep.eq([]);
    expect({phase: scaleSwingState.phase, display: boardBeatParkState.swingParams, rating: heldStock(RATING_RAIL_KEY)},
      'the scene at rest: the display let go, the held rating released')
      .deep.eq({phase: 'idle', display: undefined, rating: 0});
  });

  it('a due that never comes — the player in a screen of theirs, no debt kept — ends on the wait\'s own bound: the scene lets go, said once', async () => {
    const clock = createManualClock();
    const previous = setFlowClock(clock);
    const realWarn = console.warn;
    const warned: Array<string> = [];
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
    try {
      // The player's own screen covers the board: the scene's owed hold stands down (its ceiling is not the wait's bound).
      registerBoardCoverReasons(() => ['section']);
      seedOneResponse();
      await flush();
      expect(standingStage(), 'premise: swing 501 waits for its stage').deep.eq(['swing 501']);
      // The ledger no longer keeps the debt (a session's end takes it): nothing will ever write its due.
      resetPresentationLedger();
      expect(owedSwing(), 'premise: no story owed — no due will come').is.undefined;
      const hits = ceilingStats.hits;

      clock.advance(SWING_STAGE_DUE_MS + 2_000);
      await flush();

      expect(standingStage(), 'the wait ended on its own bound').deep.eq([]);
      expect(stageRows(), 'no row of the kernel stands').deep.eq([]);
      expect({phase: scaleSwingState.phase, degraded: scaleSwingState.degraded, display: boardBeatParkState.swingParams, rating: heldStock(RATING_RAIL_KEY)},
        'the scene let go: degraded, the display gone, the rating released')
        .deep.eq({phase: 'idle', degraded: true, display: undefined, rating: 0});
      expect(ceilingStats.hits - hits, 'said once, by the ceiling line').eq(1);
      expect(warned.filter((line) => line.includes('ceiling scale-swing:stage') && line.includes('planned: the player keeps the board covered')),
        'the line names the stage wait — the player\'s own time, a planned end').to.have.length(1);
    } finally {
      console.warn = realWarn;
      setFlowClock(previous);
    }
  });

  it('a stage given back and taken back in ONE stretch is waited for again — the swing never plays under the park\'s drain', async () => {
    seedOneResponse();
    await flush();
    expect(standingStage(), 'premise: swing 501 waits for its stage').deep.eq(['swing 501']);

    // One stretch: the board comes back (the ledger's redrive re-asks), and the same edge opens the park's drain.
    watchable = true;
    scaleSwingState.nudge++;
    boardBeatParkState.draining = true;
    await flush();

    expect({phase: scaleSwingState.phase, stage: standingStage(), display: boardBeatParkState.swingParams},
      'it still waits — the same wait, nothing presented')
      .deep.eq({phase: 'waiting', stage: ['swing 501'], display: {temperature: -12, oxygenLevel: 4}});

    boardBeatParkState.draining = false;
    await flush();
    expect({phase: scaleSwingState.phase, leg: scaleSwingState.leg}, 'the drain over: the scene plays its first raise').deep.eq({phase: 'playing', leg: 'up:temperature'});
    expect(standingStage(), 'the stage wait met').deep.eq([]);
  });
});
