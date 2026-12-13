/*
 * A DRAWN REVEAL WAITING FOR ITS TAKE IS THE PLAYER'S TIME — a first presentation's bound never counts it (FREEZE ZERO —
 * the freeze gate 46758739040 on `19885e78b3`, seed d20261201, table `reprocessing-plant-locked`).
 *
 * THE FIELD. The card action drew two cards and the server asked the Reds' discard at once. Its first presentation
 * waits for the draw's reveal, as it must: the cards are the player's to take first. The walk left them untaken: about
 * 13 of the bound's 15 s were that reveal waiting for its take, about 1.5 s a take turn the bottle cannot end (no CSS
 * clock). At the bound the gate filed `mandatory-gate/overdue/task:card-select-$n-cards-to-discard-reds` and ran the
 * plate's door: «its first presentation waited for a reveal drawn + a drawn reveal pending». The bound is the game's,
 * never the player's (`announceOverdue`), but the drawn batch's own pending flag disqualified every drawn reveal:
 * `consoleRevealMode === 'drawn'` is only ever set while that flag is up.
 *
 * Everything here is the player's keys on the gate's own table. Only the time differs: the player takes nothing.
 *  · THE CLASS: the reveal stands, its take offered (`data-take="ready"`, the bar's take verb), for 20 s untaken.
 *    Nothing is filed and no door runs. Then B takes all, and the discard is the player's.
 *  · THE CONTROL: the same reveal, the same 20 s, with a gate of the game's own in front of every surface (lent by the
 *    test through the page's own registry, `inputAbsorb`, a declared pause): the reveal takes no press, the time is the
 *    game's, so the bound is said, as before. (A lent HOLD is no control: standing still with nothing moving, it is the
 *    wait graph's dead end and is cut, and the time is the player's again. A gate declares its pause.)
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

const OVERDUE = 'mandatory-gate/overdue/task:card-select-$n-cards-to-discard-reds';

describe('A DRAWN REVEAL WAITING FOR ITS TAKE — the player\'s time, never the bound\'s (reprocessing-plant-locked)', function() {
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

  type El = {getAttribute(name: string): string | null};
  const doc = (): {querySelector(q: string): El | null} =>
    (globalThis as unknown as {window: {document: {querySelector(q: string): El | null}}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const takeState = (): string => doc().querySelector('.con-reveal')?.getAttribute('data-take') ?? '';
  const asks = (live: ConsoleBottle) => bottleServer().seatTruth(live.seatId);
  const overdue = (live: ConsoleBottle): boolean => live.liveness().defects.some((defect) => defect.cls === OVERDUE);
  const doorRan = (live: ConsoleBottle): boolean => live.lines().some((line) => line.includes('[mandatory-gate] the plate\'s door'));
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] asks ${asks(live).waitingFor}#${asks(live).promptId} reveal ${has('.con-reveal')} take «${takeState()}» ` +
    `bar «${live.bar().slice(0, 90)}» filed [${live.liveness().defects.map((d) => d.cls).join(', ')}]`;

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<void> {
    await live.press(key);
    await live.advance(ms);
  }
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, what: string, tries = 8): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await press(live, key, 1_000);
    }
    expect(done(), `${what} · ${told(live)}`).to.equal(true);
  }

  /** The card actions, the action's set-up, its commit: the server asks the Reds' discard, and the draw's reveal stands. */
  async function toTheDrawnReveal(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('reprocessing-plant-locked'));
    await live.advance(4_000);
    await press(live, 'Period', 800);
    await pressUntil(live, 'ArrowUp', () => has('.con-cardactions'), 'the card actions open');
    await pressUntil(live, 'Enter', () => has('.con-cardactions__stagewrap .con-composer--stage'), 'the action\'s set-up stands');
    await pressUntil(live, 'ArrowDown', () => has('.con-cardactions .con-composer__cta--focused'), 'the cursor reaches the commit');
    await live.press('Enter');
    expect(await live.until(() => asks(live).waitingFor === 'card' && takeState() === 'ready', 30_000, 100),
      `the server asks the discard, and the draw's reveal offers its take · ${told(live)}`).to.equal(true);
    return live;
  }

  it('THE CLASS — the reveal stands untaken for 20 s, its take offered: nothing is filed, no door runs, the discard follows', async () => {
    const live = await toTheDrawnReveal();
    const asked = asks(live).promptId;
    // 20 s with no press — past the bound (15 s) — read every second: the take stays offered all along.
    for (let s = 0; s < 20; s++) {
      await live.advance(1_000);
      expect({take: takeState(), taking: has('.con-reveal__takeflip--taking'), bar: /Take card/.test(live.bar())},
        `the reveal offers its take, second ${s + 1} · ${told(live)}`).to.deep.equal({take: 'ready', taking: false, bar: true});
    }
    expect({overdue: overdue(live), door: doorRan(live), asked: asks(live).promptId}, `the player's time is no bound · ${told(live)}`)
      .to.deep.equal({overdue: false, door: false, asked});
    // …and the player takes them all: the discard is theirs, and still nothing is filed.
    await press(live, 'Escape', 1_000);
    expect(await live.until(() => !has('.con-reveal') && live.frames().some((frame) => frame.startsWith('hand:')), 30_000, 100),
      `B took them all, and the hand opens for the discard · ${told(live)}`).to.equal(true);
    await live.advance(5_000);
    expect({overdue: overdue(live), door: doorRan(live), standing: live.liveness().standing}, `nothing is filed · ${told(live)}`)
      .to.deep.equal({overdue: false, door: false, standing: []});
  });

  it('…and under a hold that only HANDS THE SCREEN OVER (the generation\'s rise): the reveal is read for 20 s, nothing is filed', async () => {
    const live = await toTheDrawnReveal();
    // (The registry's own words of `generation-scene` in its rise: it waits for the player's take, and plays nothing.)
    const {registerAnimationHoldSupplier, unregisterAnimationHoldSupplier} = live.pageModules.animationHold;
    registerAnimationHoldSupplier('replay:a rise', () => true, {waitsFor: 'player', handsOver: () => true});
    try {
      for (let s = 0; s < 20; s++) {
        await live.advance(1_000);
      }
      expect({take: takeState(), overdue: overdue(live), door: doorRan(live)}, `the player reads, the rise waits with the plate · ${told(live)}`)
        .to.deep.equal({take: 'ready', overdue: false, door: false});
    } finally {
      unregisterAnimationHoldSupplier('replay:a rise');
    }
  });

  it('THE CONTROL — the same 20 s with a gate of the game\'s own in front of every surface: the bound is said, as before', async () => {
    const live = await toTheDrawnReveal();
    const gateOff = live.pageModules.inputAbsorb.registerInputAbsorber('replay:a gate of the game\'s own', () => true,
      {moves: {by: 'pause', why: 'the replay\'s control: the game holds every press', maxMs: 60_000}, scope: 'all', global: true});
    try {
      for (let s = 0; s < 20; s++) {
        await live.advance(1_000);
      }
      expect(overdue(live), `the game's gate is the game's time · ${told(live)}`).to.equal(true);
    } finally {
      gateOff();
    }
  });
});
