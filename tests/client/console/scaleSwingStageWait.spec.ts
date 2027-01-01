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
import {presentationLedgerSnapshot, resetPresentationLedger, STORY_TELLING_GRACE_MS} from '@/client/console/presentationLedger';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {ceilingStats} from '@/client/console/waitGraph/ceilingWait';
import {waitTable} from '@/client/console/kernel/flowScope';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, consoleSessionLive, endConsoleSession} from '@/client/console/session/consoleSession';
import {markAllTaken, markRevealPresented, reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {CardName} from '@/common/cards/CardName';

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
    expect(rows[0].boundMs, 'bounded: the ledger\'s due ends it (or its telling\'s grace), its own bound stands just past it')
      .to.be.within(SWING_STAGE_DUE_MS + STORY_TELLING_GRACE_MS, SWING_STAGE_DUE_MS + STORY_TELLING_GRACE_MS + 2_000);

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

      clock.advance(SWING_STAGE_DUE_MS + STORY_TELLING_GRACE_MS + 2_000);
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

  /*
   * THE PLAYER's SCREEN IS NOT THE SWING's TIME (#377 — the bottle's game 229015): the swing is a story owed on the
   * board like every other, so behind a screen of the player's own its debt does not age. It aged there: the player
   * read their section and workspace for thirty-eight seconds, came back, the park's drain opened on the board — and the
   * swing's due fell 1.1 s into the drain («degraded after 40s — watchable, draining»: a story nobody was shown).
   * …and a due that falls while the park glides these very scales is the story being TOLD: the ledger's bounded grace.
   */
  describe('its due counts the time it could have been told — never the player\'s screen, never the park telling its scales', () => {
    let clock: ReturnType<typeof createManualClock>;
    let previous: ReturnType<typeof setFlowClock>;
    let realNow: () => number;
    let t = 0;
    let said: Array<string> = [];
    let realWarn: typeof console.warn;
    let covers: Array<string> = [];
    /** The wall (the ledger's due) and the kernel (the run's bound, the ledger's heartbeat) are ONE clock in the product. */
    const both = async (ms: number): Promise<void> => {
      for (let left = ms; left > 0; left -= 100) {
        const step = Math.min(100, left);
        t += step;
        clock.advance(step);
        await flush(4);
      }
    };
    const lost = (): Array<string> => said.filter((line) => line.includes('degraded after') || line.includes('ceiling scale-swing:stage'));

    beforeEach(() => {
      clock = createManualClock(0);
      previous = setFlowClock(clock);
      realNow = Date.now;
      t = realNow();
      Date.now = () => t;
      said = [];
      realWarn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      covers = [];
      registerBoardCoverReasons(() => covers);
    });

    afterEach(() => {
      boardBeatParkState.draining = false;
      console.warn = realWarn;
      Date.now = realNow;
      setFlowClock(previous);
    });

    it('fifty seconds of cards the player was shown and has not taken, over the board in view: the park keeps the scales for after the take, and the swing waits with it — no hold of its own is called a leak', async () => {
      const batch = 7702;
      reconcileDrawnCards([{id: batch, cards: [{name: CardName.BIRDS}], segments: [{count: 1}]} as unknown as Parameters<typeof reconcileDrawnCards>[0][number]]);
      markRevealPresented(batch);
      try {
        watchable = true;
        boardBeatParkState.heldParams = {temperature: -12};
        seedOneResponse();
        await flush();
        expect(scaleSwingState.phase, 'premise: the scene waits for its scales').eq('waiting');
        await both(50_000);
        expect({phase: scaleSwingState.phase, lost: lost(), leaked: said.filter((line) => line.includes('[animation-hold]'))}, 'their reading is not the swing\'s time')
          .deep.eq({phase: 'waiting', lost: [], leaked: []});

        markAllTaken(batch);
        boardBeatParkState.heldParams = undefined;
        await both(1_000);
        expect({phase: scaleSwingState.phase, lost: lost()}, 'taken: the swing plays').deep.eq({phase: 'playing', lost: []});
      } finally {
        reconcileDrawnCards([]);
      }
    });

    it('thirty-eight seconds behind the player\'s section and workspace, then the board back and the park draining when the wall\'s due falls: the swing waits, then plays', async () => {
      covers = ['section', 'workspace'];
      seedOneResponse();
      await flush();
      expect(scaleSwingState.phase, 'premise: the scene waits for its stage').eq('waiting');

      await both(SWING_STAGE_DUE_MS - 1_500);
      // The player comes back: the board in view, and the same edge opens the park's drain on it.
      covers = [];
      watchable = true;
      boardBeatParkState.draining = true;
      scaleSwingState.nudge++;
      await both(2_000);

      expect({phase: scaleSwingState.phase, degraded: scaleSwingState.degraded, lost: lost()},
        'forty seconds of the wall, two of them the swing\'s own: nothing is owed yet — it waits for the drain').deep.eq({phase: 'waiting', degraded: false, lost: []});

      boardBeatParkState.draining = false;
      await flush();
      expect({phase: scaleSwingState.phase, leg: scaleSwingState.leg}, 'the drain over: the scene plays its first raise').deep.eq({phase: 'playing', leg: 'up:temperature'});
    });

    // (The board IN VIEW under the player's own aim: the debt ages — the story could be read there — and the scene's owed
    // hold stands down, the player's time. The rows below spend the swing's whole due that way.)
    it('the board in view under the player\'s own aim, then the park draining when the due falls: the telling\'s grace — the swing plays', async () => {
      covers = ['placement'];
      seedOneResponse();
      await flush();
      expect(scaleSwingState.phase, 'premise: the scene waits for its stage').eq('waiting');

      await both(SWING_STAGE_DUE_MS - 1_000);
      covers = [];
      watchable = true;
      boardBeatParkState.draining = true;
      scaleSwingState.nudge++;
      await both(2_500);
      expect({phase: scaleSwingState.phase, degraded: scaleSwingState.degraded, lost: lost()},
        'the due fell inside the drain gliding these scales: the story being told is not cut').deep.eq({phase: 'waiting', degraded: false, lost: []});

      boardBeatParkState.draining = false;
      await flush();
      expect({phase: scaleSwingState.phase, leg: scaleSwingState.leg}, 'the drain over: the scene plays').deep.eq({phase: 'playing', leg: 'up:temperature'});
    });

    it('…and the debt still ages where the story could be read: the player\'s aim held past the due is degraded at the due, said once — the player\'s time, planned', async () => {
      covers = ['placement'];
      seedOneResponse();
      await flush();
      await both(SWING_STAGE_DUE_MS + 1_000);
      expect({phase: scaleSwingState.phase, degraded: scaleSwingState.degraded}, 'degraded at the due: the display let go').deep.eq({phase: 'idle', degraded: true});
      expect(said.filter((line) => line.includes('degraded after')), 'said once').to.have.length(1);
      expect(said.filter((line) => line.includes('ceiling scale-swing:stage') && line.includes('planned: the player keeps the board covered')),
        'the ceiling says whose time it was').to.have.length(1);
    });
  });
});
