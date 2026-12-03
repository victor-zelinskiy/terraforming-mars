/*
 * PILOT-RULE collapse-once, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The browser's autopilot folds a workspace past its commit («B Свернуть» — the decision stays live) and brings it back
 * by its plate, but only ONCE a question (`console-autopilot.spec.ts`, «THE INTERRUPTION»). Folding it AGAIN after the
 * way back is what the rule avoids, and no test walked it past a commit (the sitting's pick is folded twice, but that is
 * no committed decision). This replay walks it by the player's keys: Habitat Science's action is answered (the server
 * moved on) and its colony payout asks a discard inside «Действия карт»; B folds that step, A on the plate brings it back
 * where it stood, B folds it AGAIN, A again — and the payout is then walked to its end, the workspace concluding on its
 * own with nothing broken on the way. The fixture of the payout's own replays (`habitat-science-pluto2`), synthetic layout.
 * (The workspace's frame reads `browse` all through the payout: the step past the commit is told by the server, not by
 * the frame's phase — the pilot's own condition reads the phase, so it never folds HERE; the walk is this replay's.)
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · a step past the commit folded, brought back and folded again (pilot rule collapse-once)', function() {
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
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }
  const folds = (live: ConsoleBottle): boolean => live.offered().some((o) => o.key === 'Escape' && /Minimize|Collapse|Свернуть/i.test(o.label));
  /** The payout's discard step, hosted by «Действия карт» — the action's answer already made (the server moved on). */
  const atTheStep = (live: ConsoleBottle): boolean => live.frames().join(' > ') === 'card-actions:browse > hand:browse' && folds(live);
  /** The player's hands on the payout: an open card taken (A); everything else is left to the walk that asks it. */
  async function untilTheStep(live: ConsoleBottle): Promise<boolean> {
    for (let i = 0; i < 300 && !atTheStep(live); i++) {
      await live.advance(100);
      if (i % 15 === 14 && /Take card|Взять/.test(live.bar())) {
        await live.press('Enter');
      }
    }
    return atTheStep(live);
  }

  it('Habitat Science\'s payout: B folds it, A brings it back, B folds it AGAIN, A again — and the payout ends on its own', async () => {
    const table = await bottleServer().bootFixture('habitat-science-pluto2');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic', query: 'coverage=1'});
    await live.advance(8_000);
    const reach = [
      await pressUntil(live, 'Period', () => has('.con-quick'), 6),
      await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 6),
      await pressUntil(live, 'ArrowDown', () => doc().querySelector('.con-cardactions__tile--focused')?.getAttribute('data-action-card') === 'Habitat Science', 8),
      await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 6),
      await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 6),
    ];
    expect(reach, `the road to the commit (bar «${live.bar()}»)`).to.deep.equal([true, true, true, true, true]);
    const ageBefore = bottleServer().seatTruth(viewer).gameAge;
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== ageBefore, 10_000, 50), 'the action is answered: past its commit').to.equal(true);
    expect(await untilTheStep(live), `the payout's discard step stands with «B Свернуть» (frames ${live.frames().join(' > ')} · bar «${live.bar()}»)`).to.equal(true);

    const rounds: Array<string> = [];
    for (const round of [1, 2]) {
      // WALKS PILOT-RULE collapse-once
      await live.press('Escape');
      const folded = await live.until(() => live.frames().length === 0, 5_000, 50);
      const plate = await live.until(() => live.offered().some((o) => o.key === 'Enter'), 5_000, 50);
      rounds.push(`round ${round}: folded ${folded} · frames «${live.frames().join(' > ')}» · bar «${live.bar()}»`);
      expect({folded, plate}, `round ${round}: B folds the step past the commit, its plate offers the way back (${rounds.join(' / ')})`).to.deep.equal({folded: true, plate: true});
      const back = await pressUntil(live, 'Enter', () => atTheStep(live), 4);
      rounds.push(`round ${round}: back ${back} · frames ${live.frames().join(' > ')}`);
      expect(back, `round ${round}: A on the plate brings the step back where it stood (${rounds.join(' / ')})`).to.equal(true);
      expect(bottleServer().seatTruth(viewer).waitingFor, `round ${round}: the server still asks the discard`).to.equal('card');
      await live.advance(1_500);
    }

    // The payout walked to its end by the player's hands: an open card taken (A), a discard the hand asks (A, then RT).
    let ended = false;
    for (let i = 0; i < 300 && !ended; i++) {
      await live.advance(100);
      if (i % 15 === 14) {
        const bar = live.bar();
        if (/Take card|Взять/.test(bar)) {
          await live.press('Enter');
        } else if (/Discard|Сбросить/.test(bar)) {
          await live.press(/Discard\s*\d|Сбросить\s*\d/.test(bar) ? 'Period' : 'Enter');
        }
      }
      ended = !live.frames().some((f) => f.startsWith('card-actions:'));
    }
    expect(ended, `the payout ends and the workspace concludes on its own (frames ${live.frames().join(' > ')} · bar «${live.bar()}»)`).to.equal(true);
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
  });
});
