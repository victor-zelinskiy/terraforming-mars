/*
 * «КЛЕТКА ОТДАЁТ ВЫБРАННЫЙ РЕСУРС» — THE BEAT's WAITS ARE ITS OWN RUN's (FREEZE ZERO, stage 3 — every wait bounded and
 * OWNED).
 *
 * The beat of Amazonis Planitia's chosen-resource cell waits for its stage — a board the player can see, the cell
 * measurable on it — and then flies one token. Its run stood in the flow tree, derived from its phase, but was THROWN
 * AWAY: the stage wait was a Vue watcher inside a hand-made promise that no scope owned. It ended only when somebody
 * told it — the module's reset or the hold's ceiling calling its abort, the ledger's due bumping a counter. A session
 * that ended under the beat (a shell gone without its leave pass) took the ledger's debt with it, and no hold of the
 * beat's stands while it waits: the beat stayed `waiting`, its node `ceiling:cell-resource:stage` stood with no due to
 * come, the viewer's row held back, `running` up — a payout of the next game queued behind it.
 *
 * Now the waits are the RUN's (`beatRun.scope`):
 *  · the stage wait is a row of the kernel's wait table under the run, with its bound — the reset takes it out;
 *  · the run's end ends it, by any path — the session ending under the beat included — and the beat comes to rest;
 *  · it carries its OWN bound: a due the ledger never says ends on it, the beat lets go, degraded, said once;
 *  · the flight is a step of the same run: the beat's end takes it down with the stage.
 */
import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CellResourcePayoutModel} from '@/common/models/TilePlacementRecordModel';
import {cellResourceState, resetCellResourceBeat, seedCellResourceHolds} from '@/client/console/cellResource/cellResourceBeat';
import {clearPanelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetPresentationLedger, STORY_TELLING_GRACE_MS} from '@/client/console/presentationLedger';
import {registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {collectWaitNodes} from '@/client/console/waitGraph/waitGraph';
import {ceilingStats} from '@/client/console/waitGraph/ceilingWait';
import {FlowScope, waitTable} from '@/client/console/kernel/flowScope';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, consoleSessionLive, consoleSessionScope, endConsoleSession} from '@/client/console/session/consoleSession';

/** The beat's own due for a stage (`cellResourceBeat.ts` — `STAGE_DUE_MS`). */
const STAGE_DUE_MS = 30_000;
const STAGE = 'the stage of the cell resource';
const VIEWER = 'blue';
const RIVAL = 'red';

function view(payouts: ReadonlyArray<CellResourcePayoutModel>, steel = 0): PlayerViewModel {
  return {
    id: 'p-blue',
    game: {phase: 'action', cellResourcePayouts: payouts},
    thisPlayer: {color: VIEWER, megacredits: 10, steel, titanium: 0, plants: 0, energy: 0, heat: 0, tableau: []},
    players: [],
  } as unknown as PlayerViewModel;
}
const payout = (seq: number, color: string = RIVAL): CellResourcePayoutModel =>
  ({seq, spaceId: '05', color, resource: 'steel', amount: 1} as CellResourcePayoutModel);

async function flush(n = 30): Promise<void> {
  for (let i = 0; i < n; i++) {
    await Promise.resolve();
  }
}

/** The stage waits of the wait graph standing now — each by the cell it waits on. */
function standingStage(): Array<string> {
  return collectWaitNodes(Date.now()).filter((node) => node.id.startsWith('ceiling:cell-resource:stage#')).map((node) => (node.detail ?? node.id).split(' · ')[0]);
}

/** The kernel's rows of the stage wait — whose they are (the run's id without its number) and their bound. */
function stageRows(): Array<{owner: string, boundMs: number | undefined}> {
  return waitTable().filter((row) => row.what === STAGE).map((row) => ({owner: row.owner.replace(/#\d+$/, ''), boundMs: row.boundMs}));
}

/** The beat's run in the session that stands, and the steps it carries (`kind:label`). */
function beatSteps(): Array<string> | undefined {
  const run = consoleSessionScope().children.find((scope: FlowScope) => scope.kind === 'story' && scope.label === 'cell-resource-beat');
  return run?.children.map((step) => `${step.kind}:${step.label}`);
}

describe('cellResourceBeat — the beat\'s waits are its own run\'s', () => {
  let board: HTMLElement | undefined;
  let watchable = false;

  const mountCell = (): void => {
    board = document.createElement('div');
    board.id = 'main_board';
    const cell = document.createElement('div');
    cell.setAttribute('data_space_id', '05');
    cell.getBoundingClientRect = () => ({x: 100, y: 0, left: 100, top: 0, right: 140, bottom: 40, width: 40, height: 40, toJSON: () => ({})}) as DOMRect;
    board.appendChild(cell);
    document.body.appendChild(board);
  };

  const rest = (): void => {
    resetCellResourceBeat();
    resetPresentationLedger();
    resetBoardBeatPark();
    clearPanelRewardHold();
  };

  beforeEach(() => {
    rest();
    watchable = false;
    registerBoardWatchableProbe(() => watchable);
    mountCell();
  });

  afterEach(() => {
    if (consoleSessionLive()) {
      endConsoleSession('the row ended');
    }
    board?.remove();
    board = undefined;
    rest();
    registerBoardWatchableProbe(undefined);
  });

  it('the stage wait is a bounded row of the kernel\'s wait table under the beat\'s run — and the reset takes it out', async () => {
    seedCellResourceHolds(undefined, view([]));  // the first view only sets the baseline
    seedCellResourceHolds(view([]), view([payout(1)]));
    await flush();
    expect(cellResourceState.phase, 'premise: the board is covered — the beat waits for its stage').eq('waiting');

    const rows = stageRows();
    expect(rows.map((row) => row.owner), 'the stage wait is the beat\'s run\'s own').deep.eq(['story:cell-resource-beat']);
    expect(rows[0].boundMs, 'bounded: the ledger\'s due ends it (or its telling\'s grace), its own bound stands just past it')
      .to.be.within(STAGE_DUE_MS + STORY_TELLING_GRACE_MS, STAGE_DUE_MS + STORY_TELLING_GRACE_MS + 2_000);

    resetCellResourceBeat();
    await flush();
    expect(stageRows(), 'the reset ended the run, and its wait with it').deep.eq([]);
    expect(standingStage(), 'no node stands').deep.eq([]);
  });

  it('a session that ends under the beat — its shell gone without the leave pass — ends the wait; the beat comes to rest', async () => {
    beginConsoleSession();
    seedCellResourceHolds(undefined, view([]));
    seedCellResourceHolds(view([]), view([payout(2, VIEWER)], 1));
    await flush();
    expect({phase: cellResourceState.phase, stage: standingStage(), held: heldStock('steel')},
      'premise: the beat waits for its stage, the viewer\'s unit held on its row')
      .deep.eq({phase: 'waiting', stage: ['cell 05'], held: 1});

    endConsoleSession('the shell died without its leave pass');
    await flush();

    expect(standingStage(), 'the stage wait of a beat whose session is gone stands no more').deep.eq([]);
    expect(stageRows(), 'no row of the kernel stands').deep.eq([]);
    expect({phase: cellResourceState.phase, held: heldStock('steel')}, 'the beat at rest: the held unit let go').deep.eq({phase: 'idle', held: 0});

    // The next game's first payout is not queued behind a beat of a screen that is gone: its stage stands, it flies.
    beginConsoleSession();
    watchable = true;
    seedCellResourceHolds(undefined, view([]));
    seedCellResourceHolds(view([]), view([payout(3)]));
    expect(cellResourceState.phase, 'the next game\'s payout takes its stage at once').eq('flying');
  });

  it('a due that never comes — no debt kept — ends on the wait\'s own bound: the beat lets go, degraded, said once', async () => {
    const clock = createManualClock();
    const previous = setFlowClock(clock);
    const realWarn = console.warn;
    const warned: Array<string> = [];
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
    try {
      seedCellResourceHolds(undefined, view([]));
      seedCellResourceHolds(view([]), view([payout(4, VIEWER)], 1));
      await flush();
      expect({stage: standingStage(), held: heldStock('steel')}, 'premise: the payout waits for its stage, its unit held').deep.eq({stage: ['cell 05'], held: 1});
      // The ledger no longer keeps the debt (a session's end takes it): nothing will ever write its due.
      resetPresentationLedger();
      const hits = ceilingStats.hits;

      clock.advance(STAGE_DUE_MS + STORY_TELLING_GRACE_MS + 2_000);
      await flush();

      expect(standingStage(), 'the wait ended on its own bound').deep.eq([]);
      expect(stageRows(), 'no row of the kernel stands').deep.eq([]);
      expect({phase: cellResourceState.phase, degraded: cellResourceState.degraded, held: heldStock('steel')},
        'the beat let go: degraded, the row reads the applied view')
        .deep.eq({phase: 'idle', degraded: true, held: 0});
      expect(ceilingStats.hits - hits, 'said once, by the ceiling line').eq(1);
      expect(warned.filter((line) => line.includes('ceiling cell-resource:stage')), 'the line names the stage wait').to.have.length(1);
    } finally {
      console.warn = realWarn;
      setFlowClock(previous);
    }
  });

  it('the flight is a step of the beat\'s run — the beat\'s end takes it down', async () => {
    beginConsoleSession();
    watchable = true;
    seedCellResourceHolds(undefined, view([]));
    seedCellResourceHolds(view([]), view([payout(5)]));
    expect(cellResourceState.phase, 'premise: the stage stands — the token flies').eq('flying');
    expect(beatSteps(), 'the flight stands in the beat\'s run').deep.eq(['task:the flight of the cell resource']);

    resetCellResourceBeat();
    await flush();
    expect(beatSteps(), 'the beat\'s end took its run down, and the flight with it').is.undefined;
    expect(cellResourceState.phase).eq('idle');
  });
});
