/*
 * PILOT-RULE answer-mode, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * At home with a question of the player's standing and «A» on the bar, the autopilots press A (`console-autopilot.spec.ts`
 * and `autopilot.ts`, «answer-mode»): LT, Y, the looks and B are weighed down to almost nothing there. Pressing them
 * instead is what the rule avoids, and no test walked it at home over a held question. This replay walks it by the
 * player's keys: Habitat Science's colony payout asks a discard inside «Действия карт»; B folds the step (held aside, its
 * plate at home); at home LT opens the basic actions and B closes them, Y opens the information screen and Y closes it,
 * X opens the «Played» table and B closes it — every time the question stands, unanswered, and the plate still offers
 * the way back; then B at home brings the step back where it stood (B is a way back too) and the payout ends on its own. The
 * fixture of the payout's own replays (`habitat-science-pluto2`), synthetic layout.
 *
 * PILOT-RULE own-look-close, WALKED by the second test: answering, the pilots close a look of the player's own at once;
 * here the information screen and the journal are each opened over the held question and walked inside for five
 * presses before they close — the question stands through it, and A then brings the step back.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · at home over a held question: LT, Y, X and B before A (pilot rule answer-mode)', function() {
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

  it('Habitat Science\'s payout: its discard held aside — LT, Y and X at home, the plate standing through all of them, then B brings it back', async () => {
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
    // HOME: no frame AND no look of the player's own (the information screen offers its own A — it is not home).
    const noLook = (): boolean => !has('.con-quick') && !has('.con-info') && !has('.con-journal') && !has('.con-played:not(.con-played--hero):not(.con-played--embedded)');
    const homeOffersA = (): boolean => live.frames().length === 0 && noLook() && live.offered().some((o) => o.key === 'Enter');
    expect(await live.until(homeOffersA, 5_000, 50), `home offers the way back (bar «${live.bar()}»)`).to.equal(true);
    const visits: Array<string> = [];
    // WALKS PILOT-RULE answer-mode
    for (const [open, close, what] of [['Comma', 'Escape', 'the basic actions'], ['KeyY', 'KeyY', 'the information screen'], ['KeyX', 'Escape', 'the «Played» table']] as const) {
      await live.press(open);
      await live.advance(1_200);
      const looks = [['.con-quick', 'wheel'], ['.con-info', 'info'], ['.con-played:not(.con-played--hero):not(.con-played--embedded)', 'played'], ['.con-journal', 'journal']]
        .filter(([selector]) => has(selector)).map(([, name]) => name);
      const opened = `${live.frames().join(' > ') || 'home'}${looks.map((name) => ` + ${name}`).join('')}`;
      if (close !== undefined) {
        expect(opened, `${what} opened over the held question (${visits.join(' / ')})`).to.not.equal('home');
        await pressUntil(live, close, homeOffersA, 3);
      }
      await live.advance(600);
      const now = bottleServer().seatTruth(viewer);
      visits.push(`${what}: «${opened}» → home ${homeOffersA()} · asked ${now.waitingFor} #${now.promptId}`);
      expect({home: homeOffersA(), waitingFor: now.waitingFor, promptId: now.promptId}, `${what} (${visits.join(' / ')})`)
        .to.deep.equal({home: true, waitingFor: asked.waitingFor, promptId: asked.promptId});
    }
    // …and B AT HOME is a way back of its own: the held step comes back where it stood (A is the other).
    expect(await pressUntil(live, 'Escape', () => atTheStep(live), 3), `B at home brings the held step back (frames ${live.frames().join(' > ')} · bar «${live.bar()}»)`).to.equal(true);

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

  it('Habitat Science\'s payout: its discard held aside — presses INSIDE the information screen and the journal, then A', async () => {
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
    // HOME: no frame AND no look of the player's own (the information screen offers its own A — it is not home).
    const noLook = (): boolean => !has('.con-quick') && !has('.con-info') && !has('.con-journal') && !has('.con-played:not(.con-played--hero):not(.con-played--embedded)');
    const homeOffersA = (): boolean => live.frames().length === 0 && noLook() && live.offered().some((o) => o.key === 'Enter');
    expect(await live.until(homeOffersA, 5_000, 50), `home offers the way back (bar «${live.bar()}»)`).to.equal(true);
    const lingered: Array<string> = [];
    // WALKS PILOT-RULE own-look-close
    for (const [open, inside, close, look] of [['KeyR', ['ArrowDown', 'ArrowDown', 'ArrowUp', 'KeyE', 'KeyQ'], 'Escape', '.con-journal'],
      ['KeyY', ['ArrowDown', 'ArrowRight', 'KeyE', 'ArrowUp', 'KeyQ'], 'KeyY', '.con-info']] as const) {
      await live.press(open);
      await live.advance(1_200);
      expect(has(look), `${open} opens ${look} over the held question`).to.equal(true);
      for (const key of inside) {
        await live.press(key);
        await live.advance(400);
      }
      const still = has(look);
      await pressUntil(live, close, homeOffersA, 3);
      const now = bottleServer().seatTruth(viewer);
      lingered.push(`${look}: still open after ${inside.length} presses ${still} → home ${homeOffersA()} · asked ${now.waitingFor} #${now.promptId}`);
      expect({still, home: homeOffersA(), promptId: now.promptId}, `lingering in ${look} (${lingered.join(' / ')})`).to.deep.equal({still: true, home: true, promptId: asked.promptId});
    }
    const beforeA = `bar «${live.bar()}» · offered ${live.offered().map((o) => `${o.key}:${o.label}`).join(',')} · info ${has('.con-info')} · journal ${has('.con-journal')} · parked ${JSON.stringify((live.pageModules.consoleWorkspaceStack.workspaceStackState as unknown as {parked?: Array<{kind: string}>}).parked?.map((f) => f.kind) ?? '?')}`;
    expect(await pressUntil(live, 'Enter', () => atTheStep(live), 4), `A brings the step back where it stood (frames ${live.frames().join(' > ')} · before A: ${beforeA} · after: bar «${live.bar()}»)`).to.equal(true);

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
