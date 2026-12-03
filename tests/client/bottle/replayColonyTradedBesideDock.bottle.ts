/*
 * PILOT-RULE dock-first, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On the trading grid with a fleet dock of the game's own cards standing, the browser's autopilot walks on to the dock
 * and trades there (`console-autopilot.spec.ts`, «THE DOCK A TRADE GOES TO»): a COLONY traded with while the dock
 * stands free is what the rule avoids, and the dock's own spec trades only at the dock. This replay walks it by the
 * player's keys on the dock's table (`water-hauling`): RT and → open the trading grid, the free dock standing as its
 * last cell; the cursor stays on a colony, A selects it, X «Confirm trade» sends the trade — the server makes ONE trade
 * this generation, with that colony (it names the viewer its visitor), none at the dock. Synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · a colony traded with while the fleet dock stands free (pilot rule dock-first)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 6): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_000);
    }
    return done();
  }

  it('Water Hauling\'s table: the trading grid with its free dock, A on a colony — the server trades with that colony', async () => {
    const table = await bottleServer().bootFixture('water-hauling');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const grid = (): boolean => /^colonies:browse/.test(live.frames()[live.frames().length - 1] ?? '');
    expect(await pressUntil(live, 'Period', () => has('.con-quick'), 4), 'RT opens the quick wheel').to.equal(true);
    expect(await pressUntil(live, 'ArrowRight', grid, 3), `→ opens the trading grid (frames ${live.frames().join(' > ')})`).to.equal(true);
    await live.advance(1_500);
    expect(has('[data-fleet-dock-status="free"]'), 'the premise: the dock stands free').to.equal(true);
    const focused = (): string => doc().querySelector('.con-colonies__slot--focused')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 40) ?? '';
    expect(focused(), 'the cursor stands on a colony, not on the dock').to.not.equal('');
    const before = live.view()?.thisPlayer;
    const age = bottleServer().seatTruth(viewer).gameAge;
    const steps: Array<string> = [];
    // WALKS PILOT-RULE dock-first
    for (let i = 0; i < 20 && bottleServer().seatTruth(viewer).gameAge === age; i++) {
      const offered = live.offered();
      steps.push(`${live.frames().join(' > ')} · bar «${live.bar().slice(0, 70)}»`);
      // (The trade's own commit is X «Confirm trade» once the colony is selected; every other step by its A or RT.)
      const confirm = offered.find((o) => o.key === 'KeyX' && /Confirm trade|Подтвердить/i.test(o.label));
      await live.press(confirm !== undefined ? 'KeyX' : offered.some((o) => o.key === 'Enter') ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowDown');
      await live.advance(1_200);
    }
    expect(bottleServer().seatTruth(viewer).gameAge, `the trade was sent (${steps.join(' / ')})`).to.not.equal(age);
    await live.advance(15_000);
    for (let i = 0; i < 20 && live.frames().length > 0; i++) {
      const offered = live.offered();
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : 'Escape');
      await live.advance(1_000);
    }
    // The server's word: ONE trade this generation, and it was a COLONY's — the colony now names the viewer its visitor.
    const view = live.view();
    const me = view?.thisPlayer.color;
    const visited = (view?.game.colonies ?? []).filter((c) => c.visitor === me).map((c) => c.name);
    expect({trades: (view?.thisPlayer.tradesThisGeneration ?? 0) - (before?.tradesThisGeneration ?? 0), colonies: visited.length},
      `the server traded once, with a colony (visited ${visited.join(', ') || '-'})`).to.deep.equal({trades: 1, colonies: 1});
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
  });
});
