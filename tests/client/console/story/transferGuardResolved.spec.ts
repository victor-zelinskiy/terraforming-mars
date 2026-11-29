import {expect} from 'chai';
import {gsap} from 'gsap';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {runTransferFlight, settleOpenTransferGuards, TransferFlightHandles} from '@/client/console/resourceTransfer/resourceTransferDirector';
import {isTold, transferTouchdown} from '@/client/console/story/storyWitness';

/*
 * A TOUCHDOWN'S PROMISE SAYS WHO RESOLVED IT (FREEZE ZERO, stage 8 — the story book's touchdown witness, issue #161's
 * wave). A flight's `touched` resolves at its OWN touchdown — and, when that never comes, at its guard: the safety that
 * ran out its ceiling with nothing to catch up (a chip gone from the layer; an arc complete whose touchdown never ran —
 * CI run 45220695930, «its timeline at 100 %»), an abort of the transfers under it, the game screen leaving. The engine
 * calls its touchdown handler on every one of them, and the report it hands on was the same as a landing's: the
 * witness minted «told» for a token nobody saw land. The report now records how the promise resolved
 * (`TransferFlightReport.resolvedBy`), and the witness reads it.
 *
 * Pinned on the kernel's manual clock with GSAP asleep (no frame is given: a flight is never flown here, so every
 * promise below is resolved by its guard — exactly the roads that must never read as a touchdown).
 */
describe('a touchdown\'s promise says who resolved it — the guard is never a touchdown', () => {
  let clock: ManualFlowClock;
  const warn = console.warn;
  let said: Array<string> = [];

  const fly = (chip: HTMLElement): TransferFlightHandles =>
    runTransferFlight({chip, beat: undefined}, {from: {x: 40, y: 40}, to: {x: 400, y: 300}, index: 0, delayMs: 0, uiScale: 1, hold: false});

  beforeEach(() => {
    clock = createManualClock(1_000);
    setFlowClock(clock);
    beginConsoleSession();
    gsap.ticker.sleep();
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.warn = warn;
    settleOpenTransferGuards();
    endConsoleSession('the spec is over');
    gsap.ticker.wake();
    setFlowClock(undefined);
  });

  it('THE CEILING: a chip gone from the layer — its guard resolves it, and the report says so (never a touchdown)', async () => {
    const handles = fly(document.createElement('div'));
    clock.advance(10_000);
    await handles.touched;
    expect(handles.report.resolvedBy).to.eq('ceiling');
    expect(said.filter((line) => line.startsWith('[wait-graph] ceiling transfer:touchdown')), 'the guard\'s own line').to.have.length(1);
    const word = transferTouchdown(handles.report, false);
    expect(isTold(word), 'the witness reads the guard\'s word').to.eq(false);
    expect(word).to.deep.include({untold: 'safety', shown: 'ticked'});
  });

  it('THE ABORT: the transfers taken down under it — `abort`, read as interrupted', async () => {
    const chip = document.createElement('div');
    document.body.appendChild(chip);
    try {
      const handles = fly(chip);
      settleOpenTransferGuards();
      await handles.touched;
      expect(handles.report.resolvedBy).to.eq('abort');
      expect(transferTouchdown(handles.report, false)).to.deep.include({untold: 'interrupted'});
    } finally {
      chip.remove();
    }
  });

  it('THE GAME SCREEN LEFT under the flight: `left` — silent, and never a touchdown', async () => {
    const chip = document.createElement('div');
    document.body.appendChild(chip);
    try {
      const handles = fly(chip);
      endConsoleSession('the game screen left');
      await handles.touched;
      expect(handles.report.resolvedBy).to.eq('left');
      expect(said, 'nothing was late').to.deep.eq([]);
      expect(transferTouchdown(handles.report, false)).to.deep.include({untold: 'interrupted'});
    } finally {
      chip.remove();
    }
  });
});
