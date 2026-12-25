import {expect} from 'chai';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {awaitVisibleDestination, registerPlayersScreenProbe} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {CardName} from '@/common/cards/CardName';

/*
 * A TOKEN WHOSE CELL THE PLAYER COVERED (#439 — the monkey's `habitat-science`): the surface that paid the floater had
 * left, and the player had opened the next screen of their own over the cell. The token waited out its budget and was
 * absorbed in place, as designed — and the line called it a lost destination. Whose time the wait was is said now: the
 * player's own screen, or a cell that never painted on a table nobody covered, which is still a defect.
 */
describe('a detached token waits for a destination that never shows', () => {
  const SPEC: ResourceTransferSpec = {channel: 'card-resource', resource: 'floater', amount: 1, targetCard: CardName.DIRIGIBLES};
  const BUDGET_MS = 1_000;
  let clock: ManualFlowClock;
  let probe: (() => string | undefined) | undefined;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
  });
  afterEach(() => {
    // (The probe is the shell's: a spec leaves none behind.)
    registerPlayersScreenProbe(undefined);
    probe = undefined;
    setFlowClock(undefined);
    document.body.innerHTML = '';
  });

  /** Waits out the budget (jsdom lays nothing out — no cell ever measures) and returns the wait's own line. */
  async function lineOf(covers: ReadonlyArray<Element> = []): Promise<string> {
    registerPlayersScreenProbe(probe);
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    try {
      let point: unknown = 'waiting';
      void awaitVisibleDestination(SPEC, BUDGET_MS, () => true, covers).then((p) => {
        point = p;
      });
      for (let i = 0; i < 80 && point === 'waiting'; i++) {
        clock.advance(50);
        await Promise.resolve();
        await Promise.resolve();
      }
      expect(point, 'no point: the token is absorbed in place').to.eq(undefined);
    } finally {
      console.warn = warn;
    }
    const lines = said.filter((line) => line.includes('ceiling resource-transfer:visible-destination'));
    expect(lines).to.have.length(1);
    return lines[0];
  }

  it('behind a screen the player opened: the player\'s time, by name', async () => {
    probe = () => 'card-actions browse';
    expect(await lineOf()).to.match(/\(planned: the player has opened a screen of their own over it — card-actions browse\)/);
  });

  it('CONTROL — nothing of the player\'s stands: a destination that never paints is a defect', async () => {
    expect(await lineOf()).to.not.contain('(planned');
  });

  it('CONTROL — the surface that paid it still stands: that surface\'s story, whatever the player opened', async () => {
    probe = () => 'a look';
    const paying = document.body.appendChild(document.createElement('div'));
    expect(await lineOf([paying])).to.not.contain('(planned');
  });
});
