/*
 * PILOT-RULE unfinished-first, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * When the turn's end is not open — something of the player's own stands unfinished — the autopilots never press the
 * wheel's grey pass: they cancel the staged act or resume the decision first (`autopilotHands.unfinishedPress`). A on the
 * GREY pass is what the rule avoids, and no test pressed it (a staged colony, a declined resume — nowhere). This replay
 * walks it by the player's keys: Habitat Science's colony payout asks a discard inside «Действия карт»; B holds the step
 * aside; at home LT opens the basic actions and the pass — grey — is pressed in its own place on the cross: nothing is
 * sent, no confirm opens, the question stands;
 * B closes the wheel, A resumes the step, and the payout ends on its own. The fixture of the payout's own replays
 * (`habitat-science-pluto2`), synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');

describe('replay · A on the grey pass while a question of the player\'s own stands (pilot rule unfinished-first)', function() {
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

  it('Habitat Science\'s payout: its discard held aside — LT, ↓ onto the grey pass, A refused, B, then A resumes the step', async () => {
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
    const posts = (): number => live.wire.log.filter((r) => isInput(r.method, r.url)).length;
    expect(await pressUntil(live, 'Comma', () => doc().querySelector('.con-quick') !== null, 3), 'LT opens the basic actions').to.equal(true);
    const pass = (): Element | null => doc().querySelector('.con-quick [data-quick-id="pass"]');
    expect(pass() !== null, 'the wheel shows the pass').to.equal(true);
    // The pass's own place on the cross (`con-quick__slot--<dir>`): its direction IS its press on the wheel.
    const dirOf = (): string => (pass()?.className ?? '').match(/con-quick__slot--(up|down|left|right|center)/)?.[1] ?? '';
    // (The wheel's cross swaps in by a transition: its slots take their place a frame or two later.)
    await live.until(() => dirOf() !== '', 2_000, 50);
    const dir = dirOf();
    const key: BottleKey = ({up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', center: 'Enter'} as const)[dir as 'up'] ?? 'ArrowDown';
    expect(dir, `the pass's place on the cross (class «${pass()?.className ?? '-'}»)`).to.not.equal('');
    const grey = (pass()?.className ?? '').includes('con-quick__slot--disabled');
    const sent = posts();
    // WALKS PILOT-RULE unfinished-first
    const echo = await live.press(key);
    await live.advance(1_500);
    const stood = bottleServer().seatTruth(viewer);
    expect({sent: posts() - sent, confirm: has('.con-confirm'), promptId: stood.promptId, grey},
      `the pass pressed over the held step (${key} — its place «${dir}», ${echo}, bar «${live.bar()}», slot «${pass()?.className ?? '-'}»): nothing sent, no confirm, the question stands`)
      .to.deep.equal({sent: 0, confirm: false, promptId: asked.promptId, grey: true});
    expect(await pressUntil(live, 'Escape', () => doc().querySelector('.con-quick') === null, 3), 'B closes the wheel').to.equal(true);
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
