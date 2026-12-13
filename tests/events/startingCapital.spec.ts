import {expect} from 'chai';
import {testGame} from '../TestGame';
import {Teractor} from '../../src/server/cards/corporation/Teractor';
import {CardName} from '../../src/common/cards/CardName';

/**
 * THE STARTING CAPITAL IS SAID. A corporation's printed M€ were added past the stock and left no event, so the journal's
 * line of the corporation counted only what the opening hand cost: «сыграл Teractor −6 M€».
 */
describe('the starting capital of a corporation is an event of its play', () => {
  it('is recorded once, under the corporation, with the balance it makes — and no effect answers it', () => {
    const [game, player] = testGame(2);
    player.megaCredits = 0;
    player.playCorporationCard(new Teractor());
    const said = game.events.events.filter((e) => e.type === 'resource-changed' && e.impact?.stock?.megacredits === 60);
    expect(said).has.length(1);
    expect(said[0].player).eq(player.color);
    expect(said[0].source).to.deep.include({kind: 'corporation', card: CardName.TERACTOR});
    expect(said[0].impact?.snapshot).to.deep.include({resource: 'megacredits', scope: 'stock', before: 0, after: 60});
    expect(player.megaCredits).eq(60);
  });
});
