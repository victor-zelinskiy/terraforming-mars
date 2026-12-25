/*
 * A REACTION WAITS FOR THE PLACE ITS TOKENS LAND ON (FREEZE ZERO, stage 8 — E2E 2026-12-25, TRP9 Medical Institute:
 * `story/untold/token:card-reaction/no-destination`, on every attempt of two runs).
 *
 * Research (two Science tags) is played from the hand: two cards are drawn and stand at the centre, and the Institute on the
 * table answers each tag with a microbe onto Psychrophiles. Neither that card nor its satellite is on screen under the hand
 * workspace. The chain played beside the decision after six seconds: the Institute rose and paid to nobody. A wait counted
 * from the take was the same failure one step later — the workspace lets the board back in its own time.
 *
 * The player reads for twenty seconds, takes the cards, and only when the satellite stands on screen does the Institute rise.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

type EditedPlayer = {playedCards: Array<{name: string, resourceCount?: number}>, cardsInHand: Array<string>, megaCredits: number};

describe('replay · a reaction paid onto a card waits until that card, or its satellite, can be seen', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const state = (live: ConsoleBottle): string => `${live.frames().join('>')} · bar «${live.bar()}»`;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 6): Promise<boolean> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(1_500);
    }
    return done();
  }

  it('Research read for twenty seconds: the Institute rises once the cards are taken and the board is back', async () => {
    const table = await bottleServer().bootFixture('water-hauling', (game) => {
      const player = game.players[0] as unknown as EditedPlayer;
      player.playedCards.push({name: CardName.MEDICAL_INSTITUTE}, {name: CardName.PSYCHROPHILES, resourceCount: 1});
      player.cardsInHand = [CardName.RESEARCH];
      player.megaCredits = 60;
    });
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);
    const microbes = (): number | undefined => live.view()?.thisPlayer.tableau.find((card) => card.name === CardName.PSYCHROPHILES)?.resources;
    expect(microbes(), `the premise: the holder is on the table (${state(live)})`).to.equal(1);
    expect(await pressUntil(live, 'Period', () => has('.con-quick'), 4), 'RT opens the quick wheel').to.equal(true);
    expect(await pressUntil(live, 'Enter', () => has('.con-hand'), 4), `A opens the hand (${state(live)})`).to.equal(true);
    for (let i = 0; i < 20 && microbes() === 1; i++) {
      const offered = live.offered();
      const confirm = offered.find((o) => o.key === 'KeyX' && /play|confirm|pay/i.test(o.label));
      await live.press(confirm !== undefined ? 'KeyX' : 'Enter');
      await live.advance(1_500);
    }
    expect(microbes(), `Research was played and the Institute answered twice (${state(live)})`).to.equal(3);
    expect(await live.until(() => has('.con-reveal'), 15_000, 100), `the two drawn cards stand at the centre (${state(live)})`).to.equal(true);

    // Every look from here on: did the Institute rise, and was there a place for its microbes when it did?
    const satellite = (): boolean => has('.con-res-aux__cell[data-aux-resource="microbe"]');
    const rises: Array<{reading: boolean, satellite: boolean}> = [];
    const look = (reading: boolean): void => {
      if (has(`.con-reaction__face[data-reaction-card="${CardName.MEDICAL_INSTITUTE}"]`) && live.pageModules.cardReactionStage.cardReactionState.phase === 'rising') {
        rises.push({reading, satellite: satellite()});
      }
    };
    for (let ms = 0; ms < 20_000; ms += 100) {
      await live.advance(100);
      look(true);
    }
    expect(rises, `the player reads: nothing is paid to nobody (${state(live)})`).to.deep.equal([]);
    expect(await pressUntil(live, 'Escape', () => !has('.con-reveal'), 4), `B takes all the cards (${state(live)})`).to.equal(true);
    for (let ms = 0; ms < 20_000 && rises.length === 0; ms += 100) {
      await live.advance(100);
      look(false);
    }
    expect(rises.length, `the Institute answered (${state(live)})`).to.be.greaterThan(0);
    expect(rises.filter((rise) => !rise.satellite), 'it rose with a place on screen for what it pays').to.deep.equal([]);
    await live.advance(10_000);
    expect(live.pageModules.cardReactionStage.cardReactionState.phase, 'and it is over').to.equal('idle');
    expect(live.clock.errors.map(String), 'nothing threw on the way').to.deep.equal([]);
  });
});
