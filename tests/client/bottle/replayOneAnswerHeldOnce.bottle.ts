/*
 * ONE GAIN IS HELD ONCE, AT THE SIZE THE SERVER PAID — the five scenes the e2e gate named when «shown X, paid Y» became a
 * defect (`invariant/rail-truth`, run 49035845978). No pilot had walked them; each was there for months, the counter
 * standing below its own number while the tokens flew.
 *
 *  · AN ANSWER WITH A SCENE OF ITS OWN was held by that scene and by the play that promised it: Arwind's two fighters
 *    («ОТВЕТ СТОЛА»), Venusian Census' four data (the scale's marker). The scene takes it over now (`takeAnswersOver`).
 *  · AN ANSWER DECLARED BY ITS ROW ALONE went to the first record in line: Development Craze's two steel to Mars First's
 *    one, so the law paid a second time. It is declared in the law's name (`declareHeldAnswers`, `answerOf`).
 *  · A STAGED PLAY's gains, its cell parked behind another prompt, were held again with every answer (Ecological
 *    Experiment's three data behind the bonus ocean its own raise earned). Since 2026-12-25 they are held by nobody: the
 *    player thinks the ocean over for as long as they like, and the counter says what the card already holds.
 *  · A HEAT PRICE split over Stormcraft's floaters left the rail as the printed five off a row that held one.
 *
 * Each row is walked by the player's keys to the end of its answer. Red without the cures, line for line as the gate had it.
 */
import {expect} from 'chai';
import type {SerializedGame} from '@/server/SerializedGame';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('one gain is held once, at the size the server paid', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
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
  const attr = (selector: string, name: string): string => doc().querySelector(selector)?.getAttribute(name) ?? '';
  const asks = (live: ConsoleBottle) => bottleServer().seatTruth(live.seatId);
  const told = (live: ConsoleBottle): string =>
    `asks ${asks(live).waitingFor}#${asks(live).promptId} frames [${live.frames().join(' > ')}] bar «${live.bar().slice(0, 90)}»`;
  const myTurn = (game: SerializedGame): void => {
    game.activePlayer = game.players[0].id;
  };
  const cardHolds = (live: ConsoleBottle, card: string): number => live.view()?.thisPlayer.tableau.find((c) => c.name === card)?.resources ?? 0;

  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, ms = 1_000, tries = 14): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(ms);
    }
    expect(done(), `${what} · ${told(live)}`).to.equal(true);
  }
  /** (The scene's curtain takes the first presses of a boot: a quick menu is pressed until it stands.) */
  const menu = (live: ConsoleBottle, key: BottleKey) => pressUntil(live, key, () => /Close/.test(live.bar()), `the ${key} menu stands`, 900);

  async function composerOf(fixture: string, card: string, mutate?: (game: SerializedGame) => void): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture(fixture, mutate));
    await live.advance(5_000);
    await menu(live, 'Period');
    await pressUntil(live, 'Enter', () => has('.con-hand'), 'the hand opens', 1_500, 3);
    await live.advance(2_000);
    await pressUntil(live, 'ArrowRight', () => attr('.con-hand__slot--selected, .con-hand__slot--focused', 'data-zoom-slot') === card, `the cursor on ${card}`, 400);
    await pressUntil(live, 'Enter', () => has('.con-composer--play'), 'the composer stands', 1_200, 5);
    return live;
  }
  /** The press that sends the play, and the whole of its answer. */
  async function play(live: ConsoleBottle): Promise<void> {
    const before = asks(live).promptId;
    await pressUntil(live, 'Enter', () => asks(live).promptId !== before, 'the play is sent', 1_500, 8);
    await live.advance(14_000);
  }
  function expectHonest(live: ConsoleBottle): void {
    const lies = live.lines().filter((line) => /rail-truth|told twice|\[story\] untold/.test(line));
    const hold = live.pageModules.consoleResourceTransfer.panelRewardHold;
    const left = {...hold.stock, ...hold.production, ...hold.cardRes, ...hold.stockLoss, ...hold.cardResLoss};
    expect({lies, left}, told(live)).to.deep.equal({lies: [], left: {}});
    expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
  }

  it('Arwind Inc. answers a play that walks: its two fighters are the table answer\'s alone', async () => {
    const live = await composerOf('arwind-walker', 'Minority Representation');
    await play(live);
    expect(cardHolds(live, 'Arwind Inc.')).to.equal(2);
    expectHonest(live);
  });

  it('Venusian Census answers Spin-Inducing Asteroid: its four data are the marker\'s alone', async () => {
    const live = await composerOf('venusian-census', 'Spin-Inducing Asteroid', myTurn);
    await play(live);
    expect(cardHolds(live, 'Venusian Census'), 'one data before, four for the two steps').to.equal(5);
    expectHonest(live);
  });

  it('Development Craze pays the cell again beside Mars First: two, two and one — the law told once, the party too', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('parliament-craze-enacted', (game) => {
      myTurn(game);
      // (Every free land cell prints two steel: the walk needs no cell of its own.)
      for (const space of game.board.spaces as unknown as Array<{spaceType: string, bonus: Array<number>, tile?: unknown}>) {
        if (space.spaceType === 'land' && space.tile === undefined) {
          space.bonus = [1, 1];
        }
      }
    }));
    await live.advance(5_000);
    await menu(live, 'Comma');
    await pressUntil(live, 'Enter', () => has('.con-stdp'), 'the standard projects open', 1_500, 3);
    const onGreenery = (): boolean => /Greenery/i.test(doc().querySelector('.con-stdp__card--focused .con-stdp__name')?.textContent ?? '');
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowUp'] as const) {
      if (!onGreenery()) {
        await live.press(key);
        await live.advance(400);
      }
    }
    expect(onGreenery(), `the cursor on the greenery · ${told(live)}`).to.equal(true);
    const steel = live.view()?.thisPlayer.steel ?? 0;
    await pressUntil(live, 'Enter', () => (live.view()?.thisPlayer.steel ?? 0) > steel, 'the greenery is placed', 1_800, 8);
    await live.advance(12_000);
    expect((live.view()?.thisPlayer.steel ?? 0) - steel, 'two printed, two by the law, one by the party').to.equal(5);
    expectHonest(live);
  });

  it('Ecological Experiment, its cell parked behind the bonus ocean: the three data it paid are told at once, and never held', async () => {
    const live = await composerOf('ecological-experiment-cascade', 'Ecological Experiment');
    const held = (): number => live.pageModules.consoleResourceTransfer.panelRewardHold.cardRes['data'] ?? 0;
    let most = 0;
    let parked = 0;
    for (let i = 0; i < 40 && !(i > 6 && asks(live).waitingFor === 'or'); i++) {
      const offered = live.offered().some((offer) => offer.key === 'Enter');
      await live.press(offered ? 'Enter' : /Tile placement/.test(live.bar()) ? 'ArrowRight' : 'ArrowDown');
      for (let ms = 0; ms < 1_500; ms += 100) {
        await live.advance(100);
        most = Math.max(most, held());
        parked += live.view()?.stagedPlacementPending?.card === 'Ecological Experiment' ? 1 : 0;
      }
    }
    await live.advance(10_000);
    expect(parked, 'the scene is the one it says: the card\'s own cell stood parked').to.be.greaterThan(0);
    expect({most, left: held()}, `both oceans down, one removed · ${told(live)}`).to.deep.equal({most: 0, left: 0});
    expectHonest(live);
  });

  it('Reprocessing Plant paid with one heat and two of Stormcraft\'s floaters: they leave as they were paid', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('reprocessing-plant-stormcraft'));
    await live.advance(5_000);
    await menu(live, 'Period');
    await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 'the card actions open', 900, 4);
    await pressUntil(live, 'ArrowDown', () => attr('.con-cardactions__tile--focused', 'data-action-card') === 'Reprocessing Plant', 'the cursor on the plant', 900, 8);
    await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 'the set-up stands', 900, 5);
    await live.press('ArrowRight');
    await live.advance(500);
    await pressUntil(live, 'Enter', () => has('[data-choice-kind="spendHeat"]'), 'the heat variant, its split asked', 900, 2);
    const before = asks(live).promptId;
    for (let i = 0; i < 24 && asks(live).promptId === before; i++) {
      const choosing = has('.con-ptsel') && attr('.con-ptsel__cell[data-focused="1"] [data-zoom-slot]', 'data-zoom-slot') !== 'Stormcraft Incorporated';
      const accepts = has('.con-ptsel') || has('.con-composer__cta--focused') || has('.con-composer__row--focused [data-composer-target-row]');
      await live.press(choosing ? 'ArrowRight' : accepts ? 'Enter' : 'ArrowDown');
      await live.advance(1_000);
    }
    await live.advance(8_000);
    expect({heat: live.view()?.thisPlayer.heat, floaters: cardHolds(live, 'Stormcraft Incorporated')}, '4 − 2 + 3').to.deep.equal({heat: 0, floaters: 5});
    expectHonest(live);
  });
});
