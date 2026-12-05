/*
 * PILOT-RULE resource-split, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On a distribution of resources the autopilots put a unit on the focused row (A or RB), step to the next row, and
 * take it with X: never LB, never B. Those are the road a player takes who takes a unit back (LB is −1 on the focused
 * row) or wants the board first (B minimizes the decision). `console-resource-distribute` lays units out and never
 * presses B. This replay walks both by the player's keys on a REAL distribution the server asks: Philares' payout at the
 * opening (`first-action-philares-opening`: the first action's greenery beside the solo table's neutral city). ↓ and A
 * put the unit on a row the cursor did not open on, LB takes it back (nothing chosen, nothing sent), A puts it again,
 * B minimizes (the question stays the server's, nothing sent), the player comes back and X takes it. The server pays
 * exactly ONE standard resource. Synthetic layout.
 * THE OPENING'S FACES STAND ON THE SCREEN, BY DECLARATION (`onscreen: START_FACES`): the opening stands through
 * Philares' first action and its payout, and a reaction that takes its place in the start reads the corporation's face
 * there. Left to the layout's hash that face was a coin (about 39 % on the screen), and an off-screen one is waited for
 * 2.4 s and files `wait-graph/ceiling/start:reactor-face` — «nothing broke on the way» stood on the coin. As in a
 * browser, the face is on the screen; asserted where the payout lands.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle, expectGeometry, START_FACES} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's two SIZE artifacts of the board (every rect 120 × 60: its glide never at its target, its fit's hold bound) — exactly these, by name; never «every geometry». */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');

describe('replay · LB and B on a distribution of resources (pilot rule resource-split)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8, gap = 800): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(gap);
    }
    return done();
  }
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => isInput(r.method, r.url)).length;
  const broken = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d));
  const shown = (): boolean => {
    const el = doc().querySelector('.con-task__lane');
    return el !== null && el.closest('[style*="display: none"]') === null;
  };
  const chosen = (): Array<string> => [...doc().querySelectorAll('.con-task__lane--active .con-task__lane-name')].map((n) => n.textContent?.trim() ?? '');

  it('Philares\' payout: ↓ A, LB, A, B, back, X — the server pays one standard resource', async () => {
    const table = await bottleServer().bootFixture('first-action-philares-opening');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic', onscreen: START_FACES});
    await live.advance(8_000);
    const truth = () => bottleServer().seatTruth(viewer);
    expect(await pressUntil(live, 'Enter', () => truth().waitingFor === 'space', 6, 1_500), `the greenery asks its cell (server ${JSON.stringify(truth())})`).to.equal(true);
    expect(await pressUntil(live, 'Enter', () => truth().waitingFor === 'resources', 6, 1_500), `Philares asks its payout (server ${JSON.stringify(truth())})`).to.equal(true);
    for (let i = 0; i < 12 && !shown(); i++) {
      await live.advance(1_000);
    }
    expect(shown(), `the distribution stands (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(true);
    await live.advance(1_500);
    const sentBefore = posts(live);
    const steps: Array<string> = [];
    const press = async (key: BottleKey, what: string, gap = 800): Promise<void> => {
      await live.press(key);
      await live.advance(gap);
      steps.push(`${what}: ${chosen().join(', ') || 'none'} · shown ${shown()} · bar «${live.bar().replace(/\s+/g, ' ').slice(0, 60)}»`);
    };
    await press('ArrowDown', '↓', 600);
    await press('Enter', 'A');
    const row = chosen();
    expect(row.length, `A puts the unit on one row (${steps.join(' / ')})`).to.equal(1);
    // WALKS PILOT-RULE resource-split
    await press('KeyQ', 'LB');
    expect({chosen: chosen(), sent: posts(live) - sentBefore, asked: truth().waitingFor}, `LB takes it back, nothing is sent (${steps.join(' / ')})`)
      .to.deep.equal({chosen: [], sent: 0, asked: 'resources'});
    await press('Enter', 'A');
    expect(chosen(), `A puts it again (${steps.join(' / ')})`).to.deep.equal(row);
    await press('Escape', 'B', 1_500);
    expect({shown: shown(), sent: posts(live) - sentBefore, asked: truth().waitingFor}, `B minimizes: the question stays the server's, nothing is sent (${steps.join(' / ')})`)
      .to.deep.equal({shown: false, sent: 0, asked: 'resources'});
    for (let i = 0; i < 6 && !shown(); i++) {
      await press(live.offered().some((o) => o.key === 'Enter') ? 'Enter' : 'Escape', 'back', 1_200);
    }
    expect(shown(), `the player is back on the distribution (${steps.join(' / ')})`).to.equal(true);
    // (Whether the layout outlives the set-aside is not this walk's subject: laid out again if it did not.)
    if (chosen().length === 0) {
      await press('ArrowDown', '↓', 600);
      await press('Enter', 'A');
    }
    const stock = (): Record<string, number> => {
      const p = live.view()?.thisPlayer;
      return {megacredits: p?.megacredits ?? 0, steel: p?.steel ?? 0, titanium: p?.titanium ?? 0, plants: p?.plants ?? 0, energy: p?.energy ?? 0, heat: p?.heat ?? 0};
    };
    const before = stock();
    const age = truth().gameAge;
    await pressUntil(live, 'KeyX', () => truth().gameAge !== age, 3, 1_500);
    expect(truth().gameAge, `X takes it (${steps.join(' / ')})`).to.not.equal(age);
    // THE PREMISE, where the verdict stands on it: the payout is in, and while the opening stands its faces — the place a
    // reaction of Philares' would take there — are on the screen. (An opening that is gone offers no place.)
    if (doc().querySelector('.con-start') !== null) {
      expectGeometry(live, START_FACES, 'on', `the opening's faces stand on the screen as the payout lands (${steps.join(' / ')})`);
    }
    await live.advance(10_000);
    const after = stock();
    const moved = Object.keys(before).filter((unit) => after[unit] !== before[unit]).map((unit) => after[unit] - before[unit]);
    expect({moved, sends: posts(live) - sentBefore}, `the server paid ONE standard resource, from one answer (${JSON.stringify(before)} → ${JSON.stringify(after)})`)
      .to.deep.equal({moved: [1], sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
