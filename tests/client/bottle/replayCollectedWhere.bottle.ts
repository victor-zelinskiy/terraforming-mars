/*
 * A «WHERE» PICKED BEFORE ITS PRESS — its payment refused, its payment taken back (FREEZE ZERO — issue #255).
 *
 * Under RX35 («Diverted Research») a standard project's raise becomes data on a card, so its row asks «on which card?»
 * BEFORE the project is sent: the answer waits, and rides the project's own batch. A seat that may pay with heat is
 * asked how to pay in between. So what the pick armed (the card sealed in the plate, its scene owed) belongs to a press
 * made one step later, or to none: B on the payment takes the whole project back.
 *
 *  · THE PRESS DID NOT LAND (a refused answer, by every way the wire leaves the move unmade) — with the payment step
 *    and without it: nothing may stay sealed, and the same project must be possible again.
 *  · THE PAYMENT IS TAKEN BACK (B): nothing of the pick may stay. The project asks «where» again, and another project
 *    is sent without somebody else's answer.
 *
 * Everything is the player's keys, on the fixture of `console-parliament-diverted`; the payment step needs a seat that
 * may pay with heat, and the fixture's seat gets that before the game boots.
 */
import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import type {SerializedGame} from '@/server/SerializedGame';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {armFault} from './monkeyWalk';
import type {WireFault} from './bottleNet';

const HOLDER = CardName.SUPERCOMPUTER;
const ASTEROID = CardName.ASTEROID_STANDARD_PROJECT;
/** Past everything that judges a standing screen: the graph's dead end, the leak detector, the plate's lease. */
const JUDGED_MS = 20_000;

describe('A «WHERE» PICKED BEFORE ITS PRESS — a standard project under RX35', function() {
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
  const receive = (live: ConsoleBottle) => live.pageModules.promptReceive;
  const busy = (live: ConsoleBottle): boolean => live.ready().transport?.requestInProgress === true;
  const me = (live: ConsoleBottle) => live.view()?.thisPlayer;
  const data = (live: ConsoleBottle): number => me(live)?.tableau.find((card) => card.name === HOLDER)?.resources ?? 0;
  const row = (): string => doc().querySelector('.con-stdp__card--focused')?.getAttribute('data-stdp-card') ?? '';
  const pick = (): boolean => has('.con-stdp__step--up .con-task-host .con-cards__slot');
  const payment = (): boolean => has('.con-stdp__step--up .con-task-host .con-payrow, .con-stdp__step--up .con-task-host .con-task__lane');
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => r.method === 'POST' && r.url.includes('/player/input')).length;
  const filed = (live: ConsoleBottle): Array<string> =>
    live.liveness().defects.filter((defect) => defect.cls !== 'transport/server-silent').map((defect) => defect.cls);
  const sealed = (live: ConsoleBottle) => ({armed: receive(live).promptReceiveArmed(), card: receive(live).promptReceiveState.card});
  const told = (live: ConsoleBottle): string =>
    `row «${row()}» pick ${pick()} payment ${payment()} receive ${JSON.stringify(sealed(live))} data ${data(live)} M€ ${me(live)?.megacredits} ` +
    `frames [${live.frames().join(' > ')}] posts ${posts(live)} bar «${live.bar().slice(0, 90)}»`;

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }

  /** The seat that plays: red, the one whose turn it is. `heat` — it may pay with heat, so a payment step stands. */
  const seatOf = (heat: boolean) => (game: SerializedGame): void => {
    const red = game.players.find((player) => player.color === 'red');
    expect(red, 'the fixture has a red seat').to.not.equal(undefined);
    if (red !== undefined && heat) {
      red.canUseHeatAsMegaCredits = true;
      red.heat = 20;
    }
  };

  async function openProjects(live: ConsoleBottle): Promise<void> {
    await press(live, 'Comma', 1_000);
    await press(live, 'Enter', 1_500);
    expect(has('.con-stdp'), `the standard projects open · ${told(live)}`).to.equal(true);
  }

  async function focusOn(live: ConsoleBottle, card: CardName): Promise<void> {
    const walk: ReadonlyArray<BottleKey> = ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowDown',
      'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft'];
    for (let i = 0; i < walk.length && row() !== card; i++) {
      await press(live, walk[i], 300);
    }
    expect(row(), `the cursor reaches the project · ${told(live)}`).to.equal(card);
  }

  /** The asteroid's row, its «where» answered: the next thing that stands is the payment step, or the press goes out. */
  async function pickWhere(live: ConsoleBottle): Promise<void> {
    await focusOn(live, ASTEROID);
    await press(live, 'Enter', 1_500);
    expect(pick(), `the project asks where its data goes · ${told(live)}`).to.equal(true);
    const focused = (): string => doc().querySelector('.con-stdp__step--up .con-cards__slot--focused')?.getAttribute('data-zoom-slot') ?? '';
    for (let i = 0; i < 4 && focused() !== HOLDER; i++) {
      await press(live, 'ArrowRight', 400);
    }
    expect(focused(), `the holder is the candidate · ${told(live)}`).to.equal(HOLDER);
    await press(live, 'Enter', 1_500);
  }

  /** The asteroid, sent from its row to its end: the data lands, the price is paid. */
  async function playAsteroid(live: ConsoleBottle, heat: boolean): Promise<void> {
    const before = {data: data(live), mc: me(live)?.megacredits ?? 0, heat: me(live)?.heat ?? 0};
    await pickWhere(live);
    if (heat) {
      expect(payment(), `the payment step stands · ${told(live)}`).to.equal(true);
      await press(live, 'KeyX', 1_000);
    }
    expect(await live.until(() => !busy(live) && data(live) === before.data + 1, 60_000, 100), `the project is made · ${told(live)}`).to.equal(true);
    expect((me(live)?.megacredits ?? 0) + (me(live)?.heat ?? 0), 'and it is paid for').to.equal(before.mc + before.heat - 14);
    await live.advance(JUDGED_MS);
    expect(sealed(live), `its scene has ended · ${told(live)}`).to.deep.equal({armed: false, card: undefined});
  }

  async function boot(heat: boolean): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('parliament-diverted-enacted', seatOf(heat)), {seat: 1});
    await live.advance(5_000);
    expect(me(live)?.heat, `the seat's heat · ${told(live)}`).to.equal(heat ? 20 : 8);
    return live;
  }

  it('THE CONTROL: no payment step — the project is made', async () => {
    const live = await boot(false);
    await openProjects(live);
    await playAsteroid(live, false);
    expect(filed(live), `nothing is filed · ${told(live)}`).to.deep.equal([]);
  });

  it('THE CONTROL: with the payment step — the project is made', async () => {
    const live = await boot(true);
    await openProjects(live);
    await playAsteroid(live, true);
    expect(filed(live), `nothing is filed · ${told(live)}`).to.deep.equal([]);
  });

  const UNMADE: ReadonlyArray<WireFault> = ['error500', 'network'];
  for (const heat of [false, true]) {
    for (const fault of UNMADE) {
      it(`its press did not land (${fault}), ${heat ? 'with' : 'without'} the payment step: nothing stays sealed, and it can be made again`, async () => {
        const live = await boot(heat);
        await openProjects(live);
        const before = data(live);
        if (!heat) {
          armFault(live, fault, 'submit');
          await pickWhere(live);
        } else {
          await pickWhere(live);
          expect(payment(), `the payment step stands · ${told(live)}`).to.equal(true);
          armFault(live, fault, 'submit');
          await press(live, 'KeyX', 1_000);
        }
        expect(live.wire.faulted.map((f) => f.fault), 'the submit took the fault').to.deep.equal([fault]);
        expect(live.bar(), `the alert is what the pad answers · ${told(live)}`).to.match(/OK/);
        await live.press('Enter');
        await live.advance(JUDGED_MS);
        expect({sealed: sealed(live), data: data(live)}, `nothing stays of the press · ${told(live)}`)
          .to.deep.equal({sealed: {armed: false, card: undefined}, data: before});
        expect(filed(live), `nothing is filed · ${told(live)}`).to.deep.equal([]);

        if (!has('.con-stdp')) {
          await openProjects(live);
        }
        await playAsteroid(live, heat);
      });
    }
  }

  it('THE PAYMENT IS TAKEN BACK (B): nothing stays of the pick — the project asks «where» again, and is made', async () => {
    const live = await boot(true);
    await openProjects(live);
    const sentBefore = posts(live);
    await pickWhere(live);
    expect(payment(), `the payment step stands · ${told(live)}`).to.equal(true);
    await press(live, 'Escape', 2_000);
    expect({sealed: sealed(live), pick: pick(), payment: payment(), row: row(), posts: posts(live)},
      `B on the payment takes the whole project back to its row · ${told(live)}`)
      .to.deep.equal({sealed: {armed: false, card: undefined}, pick: false, payment: false, row: ASTEROID, posts: sentBefore});
    await live.advance(JUDGED_MS);
    expect(filed(live), `nothing is filed · ${told(live)}`).to.deep.equal([]);
    await playAsteroid(live, true);
  });

  it('…and ANOTHER project is sent without the answer picked for the first one', async () => {
    const live = await boot(true);
    await openProjects(live);
    await pickWhere(live);
    await press(live, 'Escape', 2_000);
    const before = data(live);
    await focusOn(live, CardName.POWER_PLANT_STANDARD_PROJECT);
    await press(live, 'Enter', 1_500);
    expect(payment(), `the payment of the power plant stands · ${told(live)}`).to.equal(true);
    await press(live, 'KeyX', 1_000);
    expect(await live.until(() => !busy(live) && me(live)?.energyProduction === 1, 60_000, 100), `the power plant is made · ${told(live)}`).to.equal(true);
    await live.advance(JUDGED_MS);
    expect({data: data(live), sealed: sealed(live)}, `no data landed for it · ${told(live)}`)
      .to.deep.equal({data: before, sealed: {armed: false, card: undefined}});
    expect(filed(live), `nothing is filed · ${told(live)}`).to.deep.equal([]);
  });
});
