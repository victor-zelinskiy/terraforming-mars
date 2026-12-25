/*
 * A PLAY THAT TAKES A RESOURCE OFF A CARD IS NOT PAID FOR WITH THAT VERY RESOURCE (#484 — the Autopilot's player game 278005).
 *
 * Stratospheric Birds takes a floater off a card, Dirigibles hold the only ones, and Dirigibles' floaters pay for a Venus card.
 * «MAX» on the payment took them all, «Play the card» stayed lit, and the server refused the press, five times in a
 * row. The real console over the real server: MAX leaves the floater the play takes, the card is played with ONE press, and
 * the wire has carried no refusal.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {isInputPost} from '../../testing/questionShape';
import {CardName} from '../../../src/common/cards/CardName';

describe('A PLAY THAT TAKES A RESOURCE OFF A CARD, PAID FOR WITH THAT VERY RESOURCE', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  type Held = {name: CardName, resources?: number};
  const table = (live: ConsoleBottle): ReadonlyArray<Held> => (live.view()?.thisPlayer.tableau ?? []) as ReadonlyArray<Held>;
  const floaters = (live: ConsoleBottle): number => table(live).find((card) => card.name === CardName.DIRIGIBLES)?.resources ?? 0;

  it('Stratospheric Birds beside Dirigibles alone: MAX keeps the floater the play takes, one press plays the card', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('aerial-mappers', (game) => {
      const viewer = game.players[0];
      viewer.cardsInHand = [CardName.STRATOSPHERIC_BIRDS];
      viewer.megaCredits = 20;
      for (const card of viewer.playedCards) {
        if (card.name === CardName.DIRIGIBLES || card.name === CardName.AERIAL_MAPPERS) {
          card.resourceCount = card.name === CardName.DIRIGIBLES ? 3 : 0;
        }
      }
      game.venusScaleLevel = 12;
    }), {layout: 'synthetic'});
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(6_000);
    expect(floaters(live), 'three floaters, all on Dirigibles').to.equal(3);
    for (let i = 0; i < 6 && document.querySelector('.con-quick') === null; i++) {
      await press('Period', 900);
    }
    await press('Enter', 2_500);
    expect(live.frames(), `the hand is open · bar «${live.bar()}» asks ${bottleServer().seatTruth(live.seatId).waitingFor}`).to.deep.equal(['hand:browse']);
    await press('Enter', 2_500);
    expect(live.frames().join(), `the play sheet stands · bar «${live.bar()}»`).to.contain('hand:configure');
    await press('Period', 1_000);
    const answers = (): ReadonlyArray<{status: number}> => live.wire.log.filter((entry) => isInputPost(entry.method, entry.url));
    const before = answers().length;
    for (let i = 0; i < 4 && live.view()?.cardsInHand.length === 1; i++) {
      await press('Enter', 6_000);
    }
    expect(table(live).map((card) => card.name), `the card is on the table · bar «${live.bar()}»`).to.include(CardName.STRATOSPHERIC_BIRDS);
    expect(answers().slice(before).map((entry) => entry.status), 'one answer, and no refusal').to.deep.equal([200]);
    expect(floaters(live), 'two paid, one taken by the play').to.equal(0);
    expect(live.view()?.thisPlayer.megacredits, '12 M€: two floaters and six M€').to.equal(14);
  });
});
