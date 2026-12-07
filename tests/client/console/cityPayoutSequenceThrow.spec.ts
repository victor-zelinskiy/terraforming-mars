/*
 * SEVERAL CARDS PAID BY ONE TILE play in turn (`runCityPayoutSequence`, `cityDataPayoutBeat.ts`). A record whose scene
 * THROWS ends itself, never the sequence. The throw is said once (a `[flow] city-payout — …` line: a defect, the kernel's
 * anomaly shape), what that record owed is released, and the records behind it play. A throw used to leave the loop:
 * every record behind it never played and never released, its holds frozen on the rail over the committed truth (found
 * by stage 3's fifth wave reading the sequence, 2026-12-07).
 */
import {expect} from 'chai';
import {runCityPayoutSequence} from '@/client/console/tilePlacement/cityDataPayoutBeat';
import {shapeOf} from '@/common/diagnostics/shapes';

describe('a tile\'s card payouts in turn — a record that throws ends itself, never the sequence', () => {
  let warned: Array<string>;
  let originalWarn: typeof console.warn;
  beforeEach(() => {
    warned = [];
    originalWarn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = originalWarn;
  });

  it('the second record throws: it is said once, its debt released, and the third still plays', async () => {
    const log: Array<string> = [];
    const step = (name: string, throws = false) => ({
      play: async () => {
        log.push(`play ${name}`);
        if (throws) {
          throw new Error(`the stage of ${name} was gone`);
        }
      },
      release: () => log.push(`release ${name}`),
    });
    let settled: 'resolved' | 'rejected' | 'pending' = 'pending';
    await runCityPayoutSequence([step('Pets'), step('Martian Census', true), step('Immigrant City')]).then(
      () => {
        settled = 'resolved';
      },
      () => {
        settled = 'rejected';
      });
    expect(settled, 'the sequence ends as a sequence — never with the record\'s throw').to.eq('resolved');
    expect(log, 'the record that threw pays what it owed; the one behind it plays').to.deep.eq([
      'play Pets', 'play Martian Census', 'release Martian Census', 'play Immigrant City',
    ]);
    const lines = warned.filter((line) => line.startsWith('[flow] city-payout — '));
    expect(lines, 'the throw is said once').to.have.length(1);
    expect(lines[0]).to.contain('record 2 of 3 threw');
    expect(shapeOf(lines[0]).tier, 'a defect — a scene that throws is never planned').to.eq('defect');
  });
});
