/*
 * PILOT-RULE card-spread, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On a layout spread over cards (an `and` the server marks `cardResourceDistributionPrompt` — «place 4 floaters on your
 * cards») the autopilots pour what is left onto the focused card (RT), add where it fits, step to the next card, and
 * press A once it is lit: never a real take-back, never B. `console-parliament-cloud` walks A on an incomplete layout,
 * LB on zero and L3; a unit TAKEN BACK and B were walked nowhere. This replay walks them by the player's keys on the
 * cloud resolution's enactment inside the sitting (`parliament-cloud-enact`: 4 floaters over Dirigibles and Jovian
 * Lanterns): RB puts one floater on the focused card, LB takes it back (the counters at zero, nothing sent), RT pours all
 * four onto that card. B then sets the decision aside: the question stays the server's and nothing is sent. The player
 * comes back by the plate and A commits. The server places exactly four floaters. Synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');
const STAGE = '.con-parl [data-embed-slot="parliament-stage"]';
const HOLDERS = ['Dirigibles', 'Jovian Lanterns'];

describe('replay · a unit taken back and B on a layout over cards (pilot rule card-spread)', function() {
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
  const counters = (): Array<string> => [...doc().querySelectorAll(`${STAGE} .con-cards__slot`)].map((el) => el.getAttribute('data-spread') ?? '');
  const layoutStands = (): boolean => doc().querySelectorAll(`${STAGE} .con-cards__slot`).length === HOLDERS.length;
  const floaters = (live: ConsoleBottle): number => HOLDERS.reduce((sum, name) => sum + (live.view()?.thisPlayer.tableau.find((c) => c.name === name)?.resources ?? 0), 0);

  it('the cloud resolution\'s layout: RB, LB, RT, B, back by the plate, A — the server places four floaters', async () => {
    const table = await bottleServer().bootFixture('parliament-cloud-enact');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const truth = () => bottleServer().seatTruth(viewer);
    expect(truth().waitingFor, 'the premise: the shared distribution stands on the server').to.equal('and');
    // A on the board home's plate opens the sitting, and the layout stands inside it.
    expect(await pressUntil(live, 'Enter', layoutStands, 8, 1_500), `the layout stands in the sitting (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(true);
    for (let i = 0; i < 10 && counters().some((c) => c === ''); i++) {
      await live.advance(1_000);
    }
    await live.advance(2_000);
    const before = floaters(live);
    const sentBefore = posts(live);
    const steps: Array<string> = [];
    const press = async (key: BottleKey, what: string, gap = 700): Promise<void> => {
      await live.press(key);
      await live.advance(gap);
      steps.push(`${what}: ${counters().join('/')} · bar «${live.bar().replace(/\s+/g, ' ').slice(0, 60)}»`);
    };
    expect(counters(), 'every counter opens at zero').to.deep.equal(['0', '0']);
    await press('KeyE', 'RB');
    expect(counters().map(Number).reduce((a, b) => a + b, 0), `RB puts one floater on the focused card (${steps.join(' / ')})`).to.equal(1);
    // WALKS PILOT-RULE card-spread
    await press('KeyQ', 'LB');
    expect({counters: counters(), sent: posts(live) - sentBefore}, `LB takes it back, nothing is sent (${steps.join(' / ')})`)
      .to.deep.equal({counters: ['0', '0'], sent: 0});
    await press('Period', 'RT');
    for (let i = 0; i < 4 && counters().map(Number).reduce((a, b) => a + b, 0) < 4; i++) {
      await press('ArrowRight', '→', 500);
      await press('Period', 'RT');
    }
    const laidOut = counters();
    expect(laidOut.map(Number).reduce((a, b) => a + b, 0), `all four floaters laid out (${steps.join(' / ')})`).to.equal(4);
    await press('Escape', 'B', 1_500);
    expect({layout: layoutStands(), sent: posts(live) - sentBefore, asked: truth().waitingFor},
      `B sets the decision aside: the question stays the server's, nothing is sent (${steps.join(' / ')})`)
      .to.deep.equal({layout: false, sent: 0, asked: 'and'});
    // Back by the plate (A on the board home), the layout as it was left (the card browser's own store).
    for (let i = 0; i < 6 && !layoutStands(); i++) {
      await press(live.offered().some((o) => o.key === 'Enter') ? 'Enter' : 'Escape', 'back', 1_500);
    }
    expect(layoutStands(), `the player is back on the layout (${steps.join(' / ')})`).to.equal(true);
    await live.advance(1_500);
    expect(counters(), `the layout came back as it was left (${steps.join(' / ')})`).to.deep.equal(laidOut);
    const age = truth().gameAge;
    await pressUntil(live, 'Enter', () => truth().gameAge !== age, 4, 1_500);
    expect(truth().gameAge, `A commits the lit layout (${steps.join(' / ')})`).to.not.equal(age);
    await live.advance(15_000);
    expect({placed: floaters(live) - before, sends: posts(live) - sentBefore}, 'the server placed four floaters, from one answer').to.deep.equal({placed: 4, sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
