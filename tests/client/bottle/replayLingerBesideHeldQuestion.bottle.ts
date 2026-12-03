/*
 * PILOT-RULE held-home, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The browser's autopilot walks home from a side screen after four looks while a question of the player's is held
 * aside (`console-autopilot.spec.ts`, «[HOME]»): lingering there longer is what the rule avoids. The test that reached
 * the state (`console-look-beside-park` — a look beside the parked Reds' discard) pressed nothing inside the look. This
 * replay walks it by the player's keys: Habitat Science's action is answered and its colony payout asks a discard; B
 * folds the step (the question held aside, its plate at home), RT opens «Действия карт» beside it and the cursor walks
 * there for eight presses; then B home, A on the plate — the step stands where it stood, the server still asks it, and
 * the payout is walked to its end with nothing broken on the way. The fixture of the payout's own replays
 * (`habitat-science-pluto2`), synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · lingering in a side screen while a question is held aside (pilot rule held-home)', function() {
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
  const atTheStep = (live: ConsoleBottle): boolean => live.frames().join(' > ') === 'card-actions:browse > hand:browse' && folds(live);

  it('Habitat Science\'s payout: its discard held aside, eight presses in «Действия карт» beside it, then home and back to the step', async () => {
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
    expect(await live.until(() => bottleServer().seatTruth(viewer).gameAge !== ageBefore, 10_000, 50), 'the action is answered').to.equal(true);
    for (let i = 0; i < 300 && !atTheStep(live); i++) {
      await live.advance(100);
      if (i % 15 === 14 && /Take card|Взять/.test(live.bar())) {
        await live.press('Enter');
      }
    }
    expect(atTheStep(live), `the payout's discard step stands (frames ${live.frames().join(' > ')} · bar «${live.bar()}»)`).to.equal(true);
    const asked = bottleServer().seatTruth(viewer);

    await live.press('Escape');
    expect(await live.until(() => live.frames().length === 0, 5_000, 50), 'B holds the step aside: home').to.equal(true);
    const side = await pressUntil(live, 'Period', () => has('.con-quick'), 3) && await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 4);
    expect(side, `«Действия карт» opens beside the held question (frames ${live.frames().join(' > ')})`).to.equal(true);
    // WALKS PILOT-RULE held-home
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowUp'] as const) {
      await live.press(key);
      await live.advance(400);
    }
    const stillAsked = bottleServer().seatTruth(viewer);
    expect({waitingFor: stillAsked.waitingFor, promptId: stillAsked.promptId}, 'eight presses beside it answered nothing').to.deep.equal({waitingFor: asked.waitingFor, promptId: asked.promptId});
    expect(await pressUntil(live, 'Escape', () => live.frames().length === 0, 4), `B walks home (frames ${live.frames().join(' > ')})`).to.equal(true);
    expect(await live.until(() => live.offered().some((o) => o.key === 'Enter'), 5_000, 50), `home offers the way back (bar «${live.bar()}»)`).to.equal(true);
    expect(await pressUntil(live, 'Enter', () => atTheStep(live), 4), `A brings the step back where it stood (frames ${live.frames().join(' > ')})`).to.equal(true);

    // …and the payout is walked to its end: a discard the hand asks (A, then RT), an open card taken (A).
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
