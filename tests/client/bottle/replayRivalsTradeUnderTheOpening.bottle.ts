import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {SerializedGame} from '@/server/SerializedGame';

/**
 * A RIVAL'S TRADE ASKS THE PLAYER INSIDE THEIR OPENING (#580). The rival moves first; the player's opening stands and waits for its turn. The rival
 * trades with Pluto, where the player has a settlement: «draw 1, then discard 1» — the player's, now, whoever's turn it is. The colonies come up OVER the
 * opening. It kept both its picture (its layer is above theirs) and the pad: the card was taken, the hand opened for the discard, and from there every
 * press went to the opening's queue. The player could not answer, and the table waited for them.
 */
describe('replay · a rival\'s trade under the opening', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  it('the card is taken, one is thrown away, and the move is the rival\'s again — with the opening back on the screen', async () => {
    const server = bottleServer();
    const table = await server.bootFixture('venus-trade-unity-bonus-2p', (game: SerializedGame) => {
      game.activePlayer = game.players[1].id;
      game.players[1].megaCredits = 60;
      Object.assign(game.colonies[0], {name: 'Pluto', trackPosition: 2}); // (the player's own settlement stands on it)
    });
    const [viewer, rival] = table.seats;
    const live = await bootBottle(table, {layout: 'none'});
    await live.advance(4_000);
    expect({frames: live.frames(), asked: server.seatTruth(viewer.id).waitingFor}, 'the opening stands, and the move is the rival\'s').to.deep.equal({frames: ['start:browse'], asked: undefined});

    const trade = {type: 'or', index: 1, response: {type: 'and', responses: [{type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', colonyName: 'Pluto'}]}};
    expect((await server.answerAs(rival.id, trade as Parameters<typeof server.answerAs>[1])).status, 'the rival trades with Pluto').to.equal(200);
    await live.advance(4_000);
    expect(server.seatTruth(viewer.id).waitingFor, 'the discard is the player\'s').to.equal('card');

    for (let press = 0; press < 6 && server.seatTruth(viewer.id).waitingFor === 'card'; press++) {
      await live.press('Enter');
      await live.advance(4_000);
    }
    expect({asked: server.seatTruth(viewer.id).waitingFor, rival: server.seatTruth(rival.id).waitingFor, frames: live.frames()})
      .to.deep.equal({asked: undefined, rival: 'or', frames: ['start:browse']});
    await live.advance(12_000);
    expect(live.liveness().defects.map((defect) => `${defect.cls} — ${defect.text.slice(0, 200)}`)).to.deep.equal([]);
  });
});
