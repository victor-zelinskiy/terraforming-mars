/*
 * PILOT-RULE threshold-cycle, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On the hazard thresholds (`aresGlobalParameters`, Butterfly Effect) the autopilots press RB, ↓, LB and X «Apply»,
 * never ◀ or B — the road a player takes who steps a threshold back with the d-pad (◀ nudges the focused row like LB)
 * or wants the board first (B minimizes the decision). ◀ was walked only in the component's unit, B nowhere; the
 * browser spec presses RB only. This replay walks both by the player's keys on a REAL question the server asks: the
 * staged-hazard table (Ares, every threshold still movable) with Butterfly Effect put in the hand. On the thresholds:
 * RB moves the first one up, ◀ takes it back (nothing changed, nothing sent), RB again, ↓ and LB move the second one
 * down, B minimizes (the question stays the server's, nothing sent), the player comes back and X applies — the server
 * moves exactly those two thresholds, one step each. Synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');
const CARD = CardName.BUTTERFLY_EFFECT;

describe('replay · ◀ and B on the hazard thresholds (pilot rule threshold-cycle)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8, gap = 800): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(gap);
    }
    return done();
  }
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => isInput(r.method, r.url)).length;
  const broken = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d));
  const changed = (): number => doc().querySelectorAll('.con-ares__row--changed').length;
  const shown = (): boolean => {
    const el = doc().querySelector('.con-ares');
    return el !== null && el.closest('[style*="display: none"]') === null;
  };

  it('the staged-hazard table: Butterfly Effect, then RB, ◀, RB, ↓ LB, B, back, X — the server moves two thresholds one step', async () => {
    const table = await bottleServer().bootFixture('staged-hazard', (game) => {
      game.players[0].cardsInHand.push(CARD);
    });
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const thresholds = (): Record<string, number | undefined> => {
      const h = live.view()?.game.aresData?.hazardData;
      return {erosion: h?.erosionOceanCount.threshold, recede: h?.removeDustStormsOceanCount.threshold,
        temperature: h?.severeErosionTemperature.threshold, oxygen: h?.severeDustStormOxygen.threshold};
    };
    const before = thresholds();
    // The hand's album, the cursor onto the card, A — its composer, A «play» — the server's question.
    expect([await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4)],
      'the hand\'s album stands').to.deep.equal([true, true]);
    await live.advance(1_200);
    const onCard = (): boolean => (doc().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '').includes(CARD);
    expect(await pressUntil(live, 'ArrowRight', onCard, 6), `the cursor reaches ${CARD}`).to.equal(true);
    const asked = (): boolean => bottleServer().seatTruth(viewer).waitingFor === 'aresGlobalParameters';
    expect(await pressUntil(live, 'Enter', asked, 4, 1_500), `A, A — the card is played and the server asks (bar «${live.bar()}»)`).to.equal(true);
    for (let i = 0; i < 15 && !shown(); i++) {
      await live.advance(1_000);
    }
    expect(shown(), `the thresholds stand (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(true);
    await live.advance(1_500);
    const sentBefore = posts(live);
    const steps: Array<string> = [];
    const press = async (key: BottleKey, what: string, gap = 800): Promise<void> => {
      await live.press(key);
      await live.advance(gap);
      steps.push(`${what}: changed ${changed()}, shown ${shown()}, bar «${live.bar().replace(/\s+/g, ' ').slice(0, 70)}»`);
    };
    await press('KeyE', 'RB');
    expect(changed(), `RB moves the first threshold (${steps.join(' / ')})`).to.equal(1);
    // WALKS PILOT-RULE threshold-cycle
    await press('ArrowLeft', '◀');
    expect({changed: changed(), sent: posts(live) - sentBefore, asked: bottleServer().seatTruth(viewer).waitingFor},
      `◀ takes it back, nothing is sent (${steps.join(' / ')})`).to.deep.equal({changed: 0, sent: 0, asked: 'aresGlobalParameters'});
    await press('KeyE', 'RB');
    await press('ArrowDown', '↓');
    await press('KeyQ', 'LB');
    expect(changed(), `two thresholds move (${steps.join(' / ')})`).to.equal(2);
    await press('Escape', 'B', 1_500);
    expect({shown: shown(), sent: posts(live) - sentBefore, asked: bottleServer().seatTruth(viewer).waitingFor},
      `B minimizes: the thresholds step aside, the question stays the server's, nothing is sent (${steps.join(' / ')})`)
      .to.deep.equal({shown: false, sent: 0, asked: 'aresGlobalParameters'});
    // Back to the question — by what the bar offers (the held decision's own A), never by a guess.
    for (let i = 0; i < 6 && !shown(); i++) {
      await press(live.offered().some((o) => o.key === 'Enter') ? 'Enter' : 'Escape', 'back', 1_200);
    }
    expect(shown(), `the player is back on the thresholds (${steps.join(' / ')})`).to.equal(true);
    // (Whether the layout outlives the set-aside is not this walk's subject: laid out again if it did not.)
    if (changed() === 0) {
      await press('KeyE', 'RB');
      await press('ArrowDown', '↓');
      await press('KeyQ', 'LB');
    }
    expect(changed(), `two thresholds move (${steps.join(' / ')})`).to.equal(2);
    const age = bottleServer().seatTruth(viewer).gameAge;
    await pressUntil(live, 'KeyX', () => bottleServer().seatTruth(viewer).gameAge !== age, 3, 1_500);
    expect(bottleServer().seatTruth(viewer).gameAge, `X applies (${steps.join(' / ')})`).to.not.equal(age);
    await live.advance(10_000);
    const after = thresholds();
    expect({after, sends: posts(live) - sentBefore}, `the server moved the first threshold up and the second down, one step each (before ${JSON.stringify(before)})`)
      .to.deep.equal({after: {...before, erosion: (before.erosion ?? 0) + 1, recede: (before.recede ?? 0) - 1}, sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
