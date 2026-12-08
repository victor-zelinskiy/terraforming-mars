import {expect} from 'chai';
import {createManualClock, FlowClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {owePresentation, resetPresentationLedger} from '@/client/console/presentationLedger';

/*
 * A STORY's PAGE IS JUDGED OVER THE SPELLS ITS DUE COUNTS (FREEZE ZERO stage 8, slice 2 — `presentationLedger.ts`,
 * `frameWitness.watchSpells`). The due counts the story's OWED time — a spell it waited on somebody else (`waitsOn`: the
 * player's own screen over the board) is not its. Its degrade's `(planned: the page gave the motion …)` was judged over
 * the WHOLE life: a page hidden while the player kept the board covered called a story owed for thirty seconds of a
 * painted board «starved» — and its defect «planned». Now the page is judged over the owed spells only.
 */
describe('the presentation ledger — a story\'s page is judged over its owed spells', () => {
  let manual: ManualFlowClock;
  let hidden = false;
  const parked: Array<() => void> = [];
  let realNow: () => number;
  let t = 0;
  let said: Array<string> = [];
  const warn = console.warn;
  /** The wall (the due) and the kernel (the heartbeat, the frames) are one clock in the product. */
  const both = (ms: number): void => {
    for (let left = ms; left > 0; left -= 100) {
      const step = Math.min(100, left);
      t += step;
      manual.advance(step);
    }
  };
  const show = (): void => {
    hidden = false;
    for (const fn of parked.splice(0)) {
      manual.nextFrame(fn);
    }
  };
  const degrades = (): Array<string> => said.filter((line) => line.includes('degraded after'));

  beforeEach(() => {
    manual = createManualClock(1_000);
    hidden = false;
    parked.length = 0;
    // A PAGE WHOSE FRAMES CAN STOP — a hidden tab: the clock goes on, no frame is painted until it is shown again.
    const page: FlowClock = {...manual, nextFrame: (fn) => (hidden ? (parked.push(fn), () => {}) : manual.nextFrame(fn))};
    setFlowClock(page);
    realNow = Date.now;
    t = realNow();
    Date.now = () => t;
    beginConsoleSession();
    resetPresentationLedger();
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.warn = warn;
    resetPresentationLedger();
    endConsoleSession('the spec is over');
    Date.now = realNow;
    setFlowClock(undefined);
  });

  // (A due under «enough motion» — `frameWitness.STARVED_ENOUGH_MS`, 20 s: over it, any page painted enough to judge.)
  it('owed on a painted page, a minute hidden behind the player\'s own screen, owed again — a due under «enough motion»: the degrade is a DEFECT, no «planned»', () => {
    let covered = false;
    owePresentation({id: 'spec-owed', ready: () => false, redrive: () => {}, dueMs: 15_000, waitsOn: () => (covered ? 'the player\'s own screen' : undefined)});
    both(5_000); // owed, painting
    covered = true;
    hidden = true;
    both(60_000); // the player's screen — and the page behind it painted nothing
    covered = false;
    show();
    both(10_500); // owed again on a painted page: 15.5 s owed — past its due
    expect(degrades(), 'degraded once').to.have.length(1);
    expect(degrades()[0], 'its owed spells painted: nothing excuses the story').to.not.contain('(planned:');
    expect(degrades()[0]).to.contain('beside 60s it waited on somebody else');
  });

  it('…and a page that did not paint inside the OWED spells still says so — planned, as before', () => {
    owePresentation({id: 'spec-starved', ready: () => false, redrive: () => {}, dueMs: 15_000});
    hidden = true;
    both(15_500);
    expect(degrades()).to.have.length(1);
    expect(degrades()[0], 'the owed time itself was starved').to.contain('(planned: the page gave the motion');
  });
});
