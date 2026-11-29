import {expect} from 'chai';
import {gsap} from 'gsap';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {runTransferFlight, settleOpenTransferGuards, TransferFlightHandles} from '@/client/console/resourceTransfer/resourceTransferDirector';
import {isTold, transferTouchdown} from '@/client/console/story/storyWitness';
import {__resetFrameWitnessForTesting} from '@/client/console/kernel/frameWitness';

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

  /*
   * THE BUDGET COUNTS THE TIME THE PAGE GAVE THE MOTION, never the wall (the hold registry's own law,
   * `animationHold.whenPaintedCeilingDue`). CI's autopilot on `fc58f5d2cf`, browser game 156021: under the sitting's
   * verdict the weather put the tab behind another window for fifteen seconds; a «+1» whose timeline had not started
   * (its birth waited for a frame) met its 1.78 s budget on the wall — `ceiling transfer:touchdown … (planned: the page
   * gave the motion 0 of 1780 ms …)`, a net's line over a page nobody was looking at. Over a starved page the guard now
   * re-arms for the motion not yet given; a page that paints again spends the budget, and a token that still never
   * touches down ends on its ceiling as before.
   */
  it('A STARVED PAGE spends no budget: nothing to catch up, no frame painted — the guard waits for the paint, then ends it as before', async () => {
    __resetFrameWitnessForTesting();
    let pending: Array<() => void> = [];
    // A page whose frames come only when the spec paints (the kernel's clock and its timers run on): behind another window.
    setFlowClock({...clock, nextFrame: (fn: () => void) => {
      pending.push(fn);
      return () => {
        pending = pending.filter((f) => f !== fn);
      };
    }});
    const paint = (): void => {
      const due = pending;
      pending = [];
      due.forEach((fn) => fn());
    };
    const handles = fly(document.createElement('div'));
    let resolved = false;
    void handles.touched.then(() => {
      resolved = true;
    });
    clock.advance(10_000);
    await Promise.resolve();
    expect(said.filter((line) => line.includes('ceiling transfer:touchdown')), 'no ceiling over a page that painted nothing').to.deep.eq([]);
    expect(resolved, 'the beat waits for the page').to.eq(false);
    // The page paints again — the budget is spent on the motion it now gives, and a token that never lands ends on its ceiling.
    for (let i = 0; i < 400 && !resolved; i++) {
      clock.advance(16);
      paint();
      await Promise.resolve();
    }
    await handles.touched;
    expect(handles.report.resolvedBy).to.eq('ceiling');
    const lines = said.filter((line) => line.startsWith('[wait-graph] ceiling transfer:touchdown'));
    expect(lines, 'the guard\'s own line — only once the page has painted the budget').to.have.length(1);
  });

  /*
   * …AND THE WAIT ASKS NOTHING OF THE BEAT, AND ONLY A PAGE THAT PAINTS NOTHING WAITS (CI #222, run 46279736924 — the
   * 4K observer of `console-red-museum` at ~1.5 frames a second: «blue never saw the city pay»). The guard asked the
   * beat's catch-up FIRST — and for a token not yet born the catch-up ABSORBS it (its birth cancelled) — then re-armed
   * over the starved page: it waited out the painted budget of a token that could no longer be born, and the scene
   * stood a minute. A page that paints, however slowly, keeps the designed road (absorbed at its budget, the ceiling
   * said with the page's numbers); a page that painted NOT ONE FRAME waits — and its token's birth is kept for the page
   * coming back.
   */
  function slowPage(): {paint: () => void} {
    __resetFrameWitnessForTesting();
    let pending: Array<() => void> = [];
    setFlowClock({...clock, nextFrame: (fn: () => void) => {
      pending.push(fn);
      return () => {
        pending = pending.filter((f) => f !== fn);
      };
    }});
    return {paint: () => {
      const due = pending;
      pending = [];
      due.forEach((fn) => fn());
    }};
  }

  it('a SLOW page (it paints, ~1.5 frames a second): a token not yet born is absorbed at its budget — never held for the painted budget', async () => {
    const {paint} = slowPage();
    const chip = document.createElement('div');
    document.body.appendChild(chip);
    try {
      const handles = fly(chip);
      let resolved = false;
      void handles.touched.then(() => {
        resolved = true;
      });
      for (let t = 0; t < 8_000 && !resolved; t += 650) {
        clock.advance(650);
        paint();
        await Promise.resolve();
      }
      expect(resolved, 'the beat ended at its budget, the page still crawling').to.eq(true);
      expect(handles.report.caughtUp, 'never born: absorbed where it stood').to.eq('unflown');
      expect(handles.report.resolvedBy).to.eq('ceiling');
      expect(said.filter((line) => line.startsWith('[wait-graph] ceiling transfer:touchdown')), 'said once').to.have.length(1);
    } finally {
      chip.remove();
    }
  });

  it('a page that painted NOT ONE FRAME: the guard waits — and keeps the token\'s birth (the catch-up is not asked)', async () => {
    slowPage();
    const chip = document.createElement('div');
    document.body.appendChild(chip);
    try {
      const handles = fly(chip);
      clock.advance(10_000);
      await Promise.resolve();
      expect(handles.report.resolvedBy, 'still waiting for a page that is not being looked at').to.eq(undefined);
      expect(handles.report.caughtUp, 'the birth is kept for the page coming back').to.eq(undefined);
      expect(said.filter((line) => line.includes('ceiling transfer:touchdown')), 'nothing said').to.deep.eq([]);
    } finally {
      chip.remove();
    }
  });
});
