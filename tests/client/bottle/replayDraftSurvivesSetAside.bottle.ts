/*
 * A DECISION SET ASIDE KEEPS WHAT THE PLAYER LAID OUT (`src/client/console/promptDraft.ts`) — the round trip by the
 * player's keys.
 *
 * B «Свернуть» on a dedicated prompt surface sets the question aside: the board is the player's to read, and the
 * decision stays the server's. The surfaces stand under a `v-if` in the shell, so the set-aside unmounts them. Walking
 * the pilots' «never B» (stage M ⑨) found that the layout the player had built died with the surface: they came back
 * to an empty one. Three real questions the server asks:
 *  · a PRODUCTION LOSS (the staged-hazard table, Ares): one more mild dust storm on 23, beside 24, where the placement's
 *    cursor opens; Nuclear Zone played onto 24 owes one unit of production. A marks a −1, B sets it aside, the player
 *    comes back: the mark stands, and X takes exactly that row's unit;
 *  · the TASK HOST's DISTRIBUTION (`first-action-philares-opening`): Philares' payout of one standard resource. ↓ and A
 *    choose a row, B sets it aside, the player comes back: the row stands, and X pays exactly that row's resource;
 *  · the HAZARD THRESHOLDS (the staged-hazard table, Butterfly Effect put in the hand): RB moves the first threshold, ↓
 *    and LB the second, B sets them aside, the player comes back: both steps stand, and X applies exactly them.
 * Each time nothing is sent until the player's own X. Synthetic layout. In Philares' opening the start's faces stand ON
 * the screen by declaration (`onscreen: START_FACES`): a reaction that takes its place in the start reads the
 * corporation's face there, and left to the layout's hash that face was a coin — an off-screen one is waited for 2.4 s and
 * files `wait-graph/ceiling/start:reactor-face`, so «nothing broke on the way» stood on the coin.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle, expectGeometry, START_FACES} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {TileType} from '@/common/TileType';
import {CardName} from '@/common/cards/CardName';

/** The synthetic layout's two SIZE artifacts of the board (every rect 120 × 60: its glide never at its target, its fit's hold bound) — exactly these, by name; never «every geometry». */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');
/** The storm added to the table, and the cell beside it the placement's cursor opens on (one row, x 3 → 4). */
const STORM_AT = '23';
const BESIDE_THE_STORM = '24';

describe('replay · a decision set aside keeps what the player laid out', function() {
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
  const shown = (selector: string): boolean => {
    const el = doc().querySelector(selector);
    return el !== null && el.closest('[style*="display: none"]') === null;
  };
  /** The hand's album, the cursor onto `card`, A — its composer, A again until `done`. */
  async function playFromHand(live: ConsoleBottle, card: string, done: () => boolean): Promise<void> {
    expect([await pressUntil(live, 'Period', () => has('.con-quick'), 6), await pressUntil(live, 'Enter', () => /^hand:browse/.test(live.frames()[0] ?? ''), 4)],
      'the hand\'s album stands').to.deep.equal([true, true]);
    await live.advance(1_200);
    const onCard = (): boolean => (doc().querySelector('.con-hand__slot--selected')?.getAttribute('data-zoom-slot') ?? '').includes(card);
    expect(await pressUntil(live, 'ArrowRight', onCard, 6), `the cursor reaches ${card}`).to.equal(true);
    expect(await pressUntil(live, 'Enter', done, 4, 1_500), `A, A on ${card} (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(true);
  }
  /** B sets the question aside; the held decision's own A brings it back (by what the bar offers, never by a guess). */
  async function setAsideAndBack(live: ConsoleBottle, selector: string, steps: Array<string>): Promise<void> {
    await live.press('Escape');
    await live.advance(1_500);
    steps.push(`B: shown ${shown(selector)}, bar «${live.bar().replace(/\s+/g, ' ').slice(0, 70)}»`);
    expect(shown(selector), `B sets the question aside (${steps.join(' / ')})`).to.equal(false);
    for (let i = 0; i < 6 && !shown(selector); i++) {
      await live.press(live.offered().some((o) => o.key === 'Enter') ? 'Enter' : 'Escape');
      await live.advance(1_200);
    }
    steps.push(`back: shown ${shown(selector)}, bar «${live.bar().replace(/\s+/g, ' ').slice(0, 70)}»`);
    expect(shown(selector), `the player is back on the question (${steps.join(' / ')})`).to.equal(true);
    await live.advance(800);
  }

  it('a production loss: A marks a −1, B, back — the mark stands, and X takes that one unit', async () => {
    const table = await bottleServer().bootFixture('staged-hazard', (game) => {
      const cell = game.board.spaces.find((space) => space.id === STORM_AT);
      if (cell === undefined || cell.tile !== undefined) {
        throw new Error(`the fixture's ${STORM_AT} is not an empty cell`);
      }
      cell.tile = {tileType: TileType.DUST_STORM_MILD, protectedHazard: false};
    });
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    await playFromHand(live, 'Nuclear Zone', () => live.bar().replace(/\s+/g, ' ').trim().startsWith('Tile placement'));
    await live.advance(1_500);
    const cursor = doc().querySelector('.con-cell-sel[data_space_id]')?.getAttribute('data_space_id');
    expect(cursor, `the premise: the placement's cursor opens on ${BESIDE_THE_STORM}, beside the storm`).to.equal(BESIDE_THE_STORM);
    expect(await pressUntil(live, 'Enter', () => bottleServer().seatTruth(viewer).waitingFor === 'productionToLose', 4, 1_500),
      'the placement beside the storm owes a unit of production').to.equal(true);
    for (let i = 0; i < 12 && !shown('.con-prodloss'); i++) {
      await live.advance(1_000);
    }
    await live.advance(1_500);
    const marked = (): Array<string> => [...doc().querySelectorAll('.con-prodloss__row--active')].map((row) => row.textContent?.replace(/\s+/g, ' ').trim().slice(0, 24) ?? '');
    const before = live.view()?.thisPlayer;
    const sentBefore = posts(live);
    const steps: Array<string> = [];
    // (The premise: nothing is marked before A — no lone forced option pre-marks it, so the mark is the player's A.)
    expect(marked(), 'nothing is marked before A').to.deep.equal([]);
    await live.press('Enter');
    await live.advance(800);
    const laidOut = marked();
    steps.push(`A: marked ${laidOut.join(', ')}`);
    expect(laidOut.length, 'A marks a −1').to.equal(1);
    // The marked row's unit, read off its own icon (`resource_icon--<unit>`).
    const markedUnit = /resource_icon--([a-z]+)/.exec(doc().querySelector('.con-prodloss__row--active .con-prodloss__icon')?.className ?? '')?.[1] ?? '';
    expect(markedUnit, 'the marked row names its unit').to.not.equal('');
    await setAsideAndBack(live, '.con-prodloss', steps);
    expect({marked: marked(), sent: posts(live) - sentBefore}, `the mark stands after the round trip, nothing sent (${steps.join(' / ')})`)
      .to.deep.equal({marked: laidOut, sent: 0});
    const age = bottleServer().seatTruth(viewer).gameAge;
    await pressUntil(live, 'KeyX', () => bottleServer().seatTruth(viewer).gameAge !== age, 3, 1_500);
    await live.advance(10_000);
    const after = live.view()?.thisPlayer;
    const units = {megacredits: 'megacreditProduction', steel: 'steelProduction', titanium: 'titaniumProduction', plants: 'plantProduction', energy: 'energyProduction', heat: 'heatProduction'} as const;
    // WHICH production the server took — by unit — against the unit of the row the player had marked (its icon).
    const drops = Object.entries(units).filter(([, field]) => (before?.[field] ?? 0) > (after?.[field] ?? 0))
      .map(([unit, field]) => `${unit} −${(before?.[field] ?? 0) - (after?.[field] ?? 0)}`);
    expect({drops, sends: posts(live) - sentBefore}, `X took the one unit of the row the player had marked (${markedUnit}), in one answer`)
      .to.deep.equal({drops: [`${markedUnit} −1`], sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });

  it('the task host\'s distribution (Philares\' payout): ↓ A, B, back — the chosen row stands, and X takes that resource', async () => {
    const table = await bottleServer().bootFixture('first-action-philares-opening');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic', onscreen: START_FACES});
    await live.advance(8_000);
    const truth = () => bottleServer().seatTruth(viewer);
    // The first action (A until the greenery asks its cell), the cell (A until the server moves on): beside the solo
    // table's neutral city, Philares pays one standard resource — the task host's distribution.
    expect(await pressUntil(live, 'Enter', () => truth().waitingFor === 'space', 6, 1_500), `the greenery asks its cell (server ${JSON.stringify(truth())})`).to.equal(true);
    expect(await pressUntil(live, 'Enter', () => truth().waitingFor === 'resources', 6, 1_500), `Philares asks its payout (server ${JSON.stringify(truth())})`).to.equal(true);
    for (let i = 0; i < 12 && !shown('.con-task__lane'); i++) {
      await live.advance(1_000);
    }
    expect(shown('.con-task__lane'), `the distribution stands (frames ${live.frames().join(' > ')}, bar «${live.bar()}»)`).to.equal(true);
    await live.advance(1_500);
    const chosen = (): Array<string> => [...doc().querySelectorAll('.con-task__lane--active .con-task__lane-name')].map((n) => n.textContent?.trim() ?? '');
    const sentBefore = posts(live);
    const steps: Array<string> = [];
    // A row the cursor did not open on, then A: the player's own choice, never a default.
    await live.press('ArrowDown');
    await live.advance(600);
    // (The premise: no row is chosen before A — the choice is the player's A, never a default.)
    expect(chosen(), 'no row is chosen before A').to.deep.equal([]);
    await live.press('Enter');
    await live.advance(800);
    const laidOut = chosen();
    steps.push(`↓ A: ${laidOut.join(', ')} · bar «${live.bar().replace(/\s+/g, ' ').slice(0, 70)}»`);
    expect(laidOut.length, `A chooses one row (${steps.join(' / ')})`).to.equal(1);
    // The chosen row's resource, read off its own icon (`resource_icon--<unit>`).
    const chosenUnit = /resource_icon--([a-z]+)/.exec(doc().querySelector('.con-task__lane--active .con-task__opt-icon')?.className ?? '')?.[1] ?? '';
    expect(chosenUnit, `the chosen row names its resource (${steps.join(' / ')})`).to.not.equal('');
    await setAsideAndBack(live, '.con-task__lane', steps);
    expect({chosen: chosen(), sent: posts(live) - sentBefore}, `the chosen row stands after the round trip, nothing sent (${steps.join(' / ')})`)
      .to.deep.equal({chosen: laidOut, sent: 0});
    const stock = (): Record<string, number> => {
      const p = live.view()?.thisPlayer;
      return {megacredits: p?.megacredits ?? 0, steel: p?.steel ?? 0, titanium: p?.titanium ?? 0, plants: p?.plants ?? 0, energy: p?.energy ?? 0, heat: p?.heat ?? 0};
    };
    const before = stock();
    const age = truth().gameAge;
    await pressUntil(live, 'KeyX', () => truth().gameAge !== age, 3, 1_500);
    // THE PREMISE, where the verdict stands on it: the payout is in, and while the opening stands its faces — the place a
    // reaction of Philares' would take there — are on the screen. (An opening that is gone offers no place.)
    if (has('.con-start')) {
      expectGeometry(live, START_FACES, 'on', `the opening's faces stand on the screen as the payout lands (${steps.join(' / ')})`);
    }
    await live.advance(10_000);
    const after = stock();
    // WHICH resource the server paid — by unit — against the chosen row's own.
    const gained = Object.keys(before).filter((unit) => after[unit] !== before[unit]).map((unit) => `${unit} +${after[unit] - before[unit]}`);
    expect({gained, sends: posts(live) - sentBefore}, `X took the chosen row's resource (${chosenUnit} · ${JSON.stringify(before)} → ${JSON.stringify(after)})`)
      .to.deep.equal({gained: [`${chosenUnit} +1`], sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });

  it('the hazard thresholds: RB, ↓ LB, B, back — both steps stand, and X applies exactly them', async () => {
    const table = await bottleServer().bootFixture('staged-hazard', (game) => {
      game.players[0].cardsInHand.push(CardName.BUTTERFLY_EFFECT);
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
    await playFromHand(live, 'Butterfly Effect', () => bottleServer().seatTruth(viewer).waitingFor === 'aresGlobalParameters');
    for (let i = 0; i < 15 && !shown('.con-ares'); i++) {
      await live.advance(1_000);
    }
    await live.advance(1_500);
    const changed = (): Array<string> => [...doc().querySelectorAll('.con-ares__row--changed .con-ares__values')].map((v) => v.textContent?.replace(/\s+/g, '') ?? '');
    const sentBefore = posts(live);
    const steps: Array<string> = [];
    for (const key of ['KeyE', 'ArrowDown', 'KeyQ'] as const) {
      await live.press(key);
      await live.advance(800);
    }
    const laidOut = changed();
    steps.push(`RB ↓ LB: ${laidOut.join(', ')}`);
    expect(laidOut.length, 'two thresholds move').to.equal(2);
    await setAsideAndBack(live, '.con-ares', steps);
    expect({changed: changed(), sent: posts(live) - sentBefore}, `both steps stand after the round trip, nothing sent (${steps.join(' / ')})`)
      .to.deep.equal({changed: laidOut, sent: 0});
    const age = bottleServer().seatTruth(viewer).gameAge;
    await pressUntil(live, 'KeyX', () => bottleServer().seatTruth(viewer).gameAge !== age, 3, 1_500);
    await live.advance(10_000);
    expect({after: thresholds(), sends: posts(live) - sentBefore}, `X applied exactly the two steps (before ${JSON.stringify(before)})`)
      .to.deep.equal({after: {...before, erosion: (before.erosion ?? 0) + 1, recede: (before.recede ?? 0) - 1}, sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
