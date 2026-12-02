/*
 * REPLAY — #166 (CI's game 176004, «Действия карт · Выполняется…» QUIET 1,253 ms; the box reproduced it on the old
 * tree, 1,252 ms): Habitat Science's payout, in «Действия карт», by the player's keys (the fixture of the payout's own
 * replays, synthetic layout). After the ledger's rows have paid, the ledger STANDS for its one read (1.4 s) before
 * the workspace may conclude — a pause somebody wrote on purpose.
 *
 * THE CAUSE: that read was a `motionAfter` — a `timer` row of the session's table, which no door and no beat law reads
 * as «in flight». In the browser the claim had already let go, so the beat under it read QUIET over a beat.
 *
 * THE LAW (`session/sessionWaits.ts`, `motionPauseGuard.spec`): a pause says what it is — the read is a BEAT, a
 * `motion` row in flight while it stands. Two rows:
 *   · the read stands as a `motion` row (on the old tree: a `timer` — the red);
 *   · THE HIDDEN PAGE (the cost the support session asked to be a test, not a reasoning): a read in flight across an
 *     «away» spell (a hidden tab — no frames, so GSAP stands) is neither named overdue nor fired early, and the
 *     payout ends on its own once the page is looked at again.
 * Rows: `L166|<run>|<line>` with TM_BOTTLE_REPLAY_DEBUG=1.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const READ = 'the ledger stands for its one read';
const DEBUG = process.env.TM_BOTTLE_REPLAY_DEBUG === '1';

describe('replay · the ledger\'s one read is a declared beat (#166)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 10): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }
  const readRows = (live: ConsoleBottle) => live.pageModules.flowScope.waitTable().filter((row) => row.what === READ);

  /** The payout's road: the card's action committed, then the player's hands on the payout until the read stands. */
  async function untilTheRead(live: ConsoleBottle, out: Array<string>): Promise<boolean> {
    await live.advance(8_000);
    const wheel = await pressUntil(live, 'Period', () => has('.con-quick'), 6);
    const actions = await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6);
    const onCard = await pressUntil(live, 'ArrowDown', () => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') === 'Habitat Science', 8);
    const setUp = await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 6);
    const commit = await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 6);
    out.push(`reach | wheel ${wheel} actions ${actions} card ${onCard} set-up ${setUp} commit ${commit}`);
    expect({wheel, actions, onCard, setUp, commit}, `the road to the commit (${out.join(' / ')})`).to.deep.eq({wheel: true, actions: true, onCard: true, setUp: true, commit: true});
    await live.press('Enter');
    for (let i = 0; i < 300; i++) {
      await live.advance(100);
      if (readRows(live).length > 0) {
        out.push(`read | stands at +${(i + 1) * 100} ms`);
        return true;
      }
      // The player's hands on the payout: take an open card (A), make a discard the hand asks (A, then RT).
      if (i % 15 === 14) {
        const bar = live.bar();
        if (/Take card|Взять/.test(bar)) {
          await live.press('Enter');
        } else if (/Discard|Сбросить/.test(bar)) {
          await live.press(/Discard\s*\d|Сбросить\s*\d/.test(bar) ? 'Period' : 'Enter');
        }
      }
    }
    return false;
  }

  it('THE CLASS: the ledger\'s one read stands as a `motion` row — in flight for every door and the beat law', async () => {
    const out: Array<string> = [];
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'), {layout: 'synthetic', query: 'coverage=1'});
    const reached = await untilTheRead(live, out);
    const families = new Set<string>();
    for (let i = 0; i < 40 && readRows(live).length > 0; i++) {
      readRows(live).forEach((row) => families.add(row.family));
      await live.advance(50);
    }
    out.push(`families | ${[...families].join(',') || '-'} · gone ${readRows(live).length === 0}`);
    if (DEBUG) {
      out.forEach((row) => console.log(`L166|class|${row}`));
    }
    expect(reached, `the payout reached its read (${out.join(' / ')})`).to.eq(true);
    expect([...families], 'a pause somebody wrote on purpose is a declared beat, never a timer').to.deep.eq(['motion']);
    expect(readRows(live).length, 'and it ends on its own').to.eq(0);
  });

  it('THE HIDDEN PAGE: a read in flight across an «away» spell is neither named overdue nor fired early — it ends once looked at', async () => {
    const out: Array<string> = [];
    const live = await bootBottle(await bottleServer().bootFixture('habitat-science-pluto2'), {layout: 'synthetic', query: 'coverage=1'});
    expect(await untilTheRead(live, out), `the payout reached its read (${out.join(' / ')})`).to.eq(true);
    // (What the page had said BEFORE the spell — the synthetic layout's geometry, say — is not the spell's.)
    const before = new Map(live.liveness().defects.map((d) => [d.cls, d.count]));
    // Longer than the read (1.4 s) and shorter than the wall clock's nets: a hidden tab's timers still wake once a second,
    // and a flow whose motion stood for longer than its own ceilings is ended by them — by design, and not this beat's.
    await live.away(5_000, true);
    const standsAfterAway = readRows(live).length;
    const ended = await live.until(() => readRows(live).length === 0, 10_000, 100);
    await live.advance(10_000);
    const defects = live.liveness().defects;
    const fresh = defects.filter((d) => d.count > (before.get(d.cls) ?? 0));
    const named = fresh.filter((d) => /overdue|bound|stall/.test(d.cls) || d.text.includes(READ)).map((d) => `${d.cls}×${d.count}`);
    out.push(`away | stands after ${standsAfterAway} · ended ${ended} · named ${named.join(',') || '-'} · ` +
      `before ${[...before].map(([cls, n]) => `${cls}×${n}`).join(',') || '-'} · after ${defects.map((d) => `${d.cls}×${d.count}`).join(',') || '-'}`);
    if (DEBUG) {
      out.forEach((row) => console.log(`L166|away|${row}`));
    }
    expect(standsAfterAway, `the read did not fire while nobody looked — GSAP stood (${out.join(' / ')})`).to.eq(1);
    expect(ended, 'looked at again, it ends on its own').to.eq(true);
    expect(named, 'and nothing named it overdue, nor any wait of the payout').to.deep.eq([]);
  });
});
