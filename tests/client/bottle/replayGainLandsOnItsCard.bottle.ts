/*
 * A RESOURCE PAID ONTO A CARD IS SEEN LANDING ON THAT CARD (the Autopilot of 2026-12-26, run 51904951597).
 *
 * Two whole games ticked such a gain with no token in the air, and neither time for want of a stage:
 *  · game 305000 — Air-Scrapping Expedition's «+3» named its amount and not its resource, so the play promised it to no card;
 *  · game 305003 — the Hydronetwork's stage 7 repeated «add 1 microbe to this card» with no card in sight. And on a table where the other
 *    branch is out of reach the repeat was read as THAT branch: named wrong, and its microbe promised to nobody at all.
 */
import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

type Seat = {
  tableau?: Array<Record<string, unknown>>, playedCards?: Array<Record<string, unknown>>, cardsInHand: Array<unknown>, megaCredits: number,
  deltaProject: {position: number}, actionsThisGeneration: Array<string>,
};
const PLACES = ['.con-res', '.con-recv', '.con-hydro', '.con-played', '.con-composer', '.con-hand'];

describe('A RESOURCE PAID ONTO A CARD IS SEEN LANDING ON THAT CARD', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    await disposeLiveBottle();
  });

  const press = async (key: BottleKey, ms: number): Promise<void> => {
    await bottle!.press(key);
    await bottle!.advance(ms);
  };
  const where = (): string => `${bottle!.frames().join(' > ')} · «${bottle!.bar()}»`;
  const held = (card: CardName): number | undefined => bottle!.view()!.thisPlayer.tableau.find((c) => c.name === card)?.resources;
  const untold = (): Array<string | undefined> => bottle!.journal().filter((entry) => (entry.cause?.cls ?? '').startsWith('story/untold')).map((entry) => entry.text);
  /** The tokens that touched down: what the engine's own trail says flew, and onto which end. */
  const flown = (cls: string): {opened: number, untold: number} => {
    const row = bottle!.stories()?.tally?.[cls];
    return {opened: row?.opened ?? 0, untold: Object.values(row?.untold ?? {}).reduce((sum: number, n) => sum + Number(n), 0)};
  };
  const openWheel = async (): Promise<void> => {
    const stands = (): boolean => /Basic actions.*Close/.test(bottle!.bar());
    for (let i = 0; i < 6 && !stands(); i++) {
      await press('Period', 1_000);
    }
    expect(stands(), `the wheel stands — ${where()}`).to.equal(true);
  };

  it('Air-Scrapping Expedition: the three floaters fly to the card the player picked', async () => {
    const table = await bottleServer().bootFixture('scenario-venus', (game) => {
      const seat = game.players[0] as unknown as Seat;
      (seat.tableau ?? seat.playedCards)!.push({name: CardName.AERIAL_MAPPERS, resourceCount: 0});
      seat.cardsInHand = typeof seat.cardsInHand[0] === 'string' ? [CardName.AIR_SCRAPPING_EXPEDITION] : [{name: CardName.AIR_SCRAPPING_EXPEDITION}];
      seat.megaCredits = 80;
    });
    bottle = await bootBottle(table, {layout: 'synthetic', onscreen: PLACES});
    await bottle.advance(12_000);
    await openWheel();
    for (let i = 0; i < 6 && !bottle.frames().some((f) => f.startsWith('hand')); i++) {
      await press('Enter', 1_200);
    }
    await press('Enter', 2_500);
    expect(bottle.frames(), where()).to.deep.equal(['hand:configure']);
    const holders = [CardName.AERIAL_MAPPERS, CardName.DEUTERIUM_EXPORT];
    const before = holders.map((card) => held(card) ?? 0);
    for (let i = 0; i < 6 && !bottle.frames().some((f) => f === 'hand:executing'); i++) {
      await press('Enter', 700);
    }
    await bottle.advance(12_000);
    expect(holders.reduce((sum, card, i) => sum + (held(card) ?? 0) - before[i], 0), 'the server paid three floaters').to.equal(3);
    expect(untold(), 'nothing ticked in silence').to.deep.equal([]);
    expect(flown('token:played-gain')).to.deep.equal({opened: 1, untold: 0});
    const ready = (window as unknown as {__conReady: () => {transfer: {trail: Array<{ev: string, detail?: {resource?: string}}>}}}).__conReady();
    expect(ready.transfer.trail.filter((e) => e.ev === 'run:no-dest' && e.detail?.resource === 'floater'), 'the floaters had an address').to.deep.equal([]);
  });

  it('stage 7 repeats «add 1 microbe to this card»: the card stands on the network\'s stage while its microbe lands', async () => {
    const table = await bottleServer().bootFixture('hydro-terminal', (game) => {
      const seat = game.players[0] as unknown as Seat;
      seat.deltaProject.position = 6;
      // (One microbe: «remove 2, raise oxygen» is out of reach, and «+1» is played with no question asked.)
      seat.actionsThisGeneration = [CardName.REGOLITH_EATERS];
      (seat.tableau ?? seat.playedCards)!.find((c) => c.name === CardName.REGOLITH_EATERS)!.resourceCount = 1;
    });
    bottle = await bootBottle(table, {layout: 'synthetic', onscreen: PLACES});
    await bottle.advance(12_000);
    for (let i = 0; i < 10 && bottle.frames().some((f) => f.startsWith('start')); i++) {
      await press('Enter', 4_000);
    }
    await bottle.advance(3_000);
    await openWheel();
    await press('ArrowLeft', 2_500);
    expect(bottle.frames(), where()).to.deep.equal(['hydro:browse']);
    for (let i = 0; i < 5 && !bottle.frames().includes('hydro:executing'); i++) {
      await press('Enter', 0);
      await bottle.advance(bottle.frames().includes('hydro:executing') ? 0 : 1_500);
    }
    const stage = (): HTMLElement | null => document.querySelector('.con-hydro__cardland');
    const told = (): string => stage()?.querySelector('.con-hydro__landmeta em')?.textContent?.trim() ?? '—';
    const count = (): string => stage()?.querySelector('.pcard__res-count')?.textContent?.trim() ?? '—';
    expect(await bottle.until(() => stage() !== null, 6_000, 50), `the paid card is presented — ${where()}`).to.equal(true);
    expect(stage()!.querySelector('[data-played-key]')?.getAttribute('data-played-key')).to.equal(CardName.REGOLITH_EATERS);
    expect({told: told(), count: count()}, 'as the token leaves').to.deep.equal({told: '1 → 2', count: '1'});
    expect(await bottle.until(() => count() === '2', 6_000, 50), `the microbe lands on it — ${count()}`).to.equal(true);
    await bottle.advance(4_000);
    expect(stage(), 'the result takes the card down').to.equal(null);
    expect(held(CardName.REGOLITH_EATERS)).to.equal(2);
    expect(untold(), 'nothing ticked in silence').to.deep.equal([]);
    expect(flown('token:hydro-reward')).to.deep.equal({opened: 1, untold: 0});
  });

  it('stage 9 pays two animals onto the chosen card: it stands on the stage before they leave the cell (#515)', async () => {
    const table = await bottleServer().bootFixture('hydro-terminal', (game) => {
      const seat = game.players[0] as unknown as Seat;
      seat.deltaProject.position = 8;
      // (Social Heating answers the move with heat: the wave has a unit for the rail and one for the card, as the pilot's game had.)
      const own = (seat.tableau ?? seat.playedCards)!;
      for (const name of [CardName.PETS, CardName.BIRDS, CardName.SOCIAL_HEATING]) {
        if (!own.some((c) => c.name === name)) {
          own.push({name, resourceCount: 0});
        }
      }
    });
    bottle = await bootBottle(table, {layout: 'synthetic', onscreen: PLACES});
    await bottle.advance(12_000);
    for (let i = 0; i < 10 && bottle.frames().some((f) => f.startsWith('start')); i++) {
      await press('Enter', 4_000);
    }
    await bottle.advance(3_000);
    await openWheel();
    await press('ArrowLeft', 2_500);
    expect(bottle.frames(), where()).to.deep.equal(['hydro:browse']);
    const before = held(CardName.PETS) ?? 0;
    for (let i = 0; i < 6 && !bottle.frames().includes('hydro:executing'); i++) {
      await press('Enter', 0);
      await bottle.advance(bottle.frames().includes('hydro:executing') ? 0 : 1_500);
    }
    const stage = (): HTMLElement | null => document.querySelector('.con-hydro__cardland');
    const count = (): string => stage()?.querySelector('.pcard__res-count')?.textContent?.trim() ?? '—';
    expect(await bottle.until(() => stage() !== null, 6_000, 50), `the chosen card is presented — ${where()}`).to.equal(true);
    expect(stage()!.querySelector('[data-played-key]')?.getAttribute('data-played-key')).to.equal(CardName.PETS);
    expect(count(), 'as the animals leave').to.equal(String(before));
    expect(await bottle.until(() => count() === String(before + 2), 6_000, 50), `they land on it — ${count()}`).to.equal(true);
    await bottle.advance(6_000);
    expect(held(CardName.PETS)).to.equal(before + 2);
    const ready = (window as unknown as {__conReady: () => {transfer: {trail: Array<{ev: string, detail?: {channel?: string, targetCard?: string}}>}}}).__conReady();
    expect(ready.transfer.trail.filter((e) => e.ev === 'run:no-dest'), 'every token had a place to land').to.deep.equal([]);
    expect(untold(), 'nothing ticked in silence').to.deep.equal([]);
  });
});
