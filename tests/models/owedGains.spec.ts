import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {Phase} from '../../src/common/Phase';
import {cast} from '../../src/common/utils/utils';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {Decomposers} from '../../src/server/cards/base/Decomposers';
import {EccentricSponsor} from '../../src/server/cards/prelude/EccentricSponsor';
import {Cartel} from '../../src/server/cards/base/Cartel';
import {SagittaFrontierServices} from '../../src/server/cards/prelude2/SagittaFrontierServices';
import {Splice} from '../../src/server/cards/promo/Splice';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectProjectCardToPlay} from '../../src/server/inputs/SelectProjectCardToPlay';
import {Payment} from '../../src/common/inputs/Payment';
import {owedGainFacts} from '../../src/server/models/owedGains';
import {Server} from '../../src/server/models/ServerModel';
import {testGame} from '../TestGame';
import {runAllActions} from '../TestingUtils';

/*
 * AN ANSWER PAYS WHAT WAS EARNED BEFORE ITS QUESTION (#582, the fault census' questions 42 and 78): the gain stood in the queue, the screen spoke of the answer
 * alone — «+1» and five came, «+2» and four. What the queue holds for the seat is said beside the question, and it is what the answer brings over its own.
 */
describe('owedGains — what the answer to the question on stage also pays', () => {
  it('Eccentric Sponsor asks which card to play: Sagitta\'s 4 M€ for the Sponsor stand behind it', () => {
    const [game, player] = testGame(2, {preludeExtension: true});
    player.playCorporationCard(new SagittaFrontierServices());
    runAllActions(game);
    player.popWaitingFor();
    game.phase = Phase.PRELUDES;
    const card = new Cartel();
    player.cardsInHand = [card];
    player.megaCredits = 0;
    player.playCard(new EccentricSponsor());
    runAllActions(game);
    const view = Server.getPlayerModel(player);
    expect(view.owed?.map((f) => [f.source.name, f.effects.map((e) => [e.icon, e.amount]), (f.reason as {data?: unknown}).data]))
      .deep.eq([[CardName.SAGITTA_FRONTIER_SERVICES, [['megacredits', 4]], [{type: 3, value: CardName.ECCENTRIC_SPONSOR}]]]);
    const ask = cast(player.getWaitingFor(), SelectProjectCardToPlay);
    player.popWaitingFor();
    player.defer(ask.process({type: 'projectCard', card: card.name, payment: Payment.EMPTY}));
    runAllActions(game);
    expect(player.megaCredits, 'four for the Sponsor, one for the card').eq(5);
    expect(Server.getPlayerModel(player).owed, 'nothing is owed any more').eq(undefined);
  });

  it('Splice asks its owner «a microbe or 2 M€»: the owner\'s own 2 M€ come with either answer', () => {
    const [game, player] = testGame(2);
    player.playCorporationCard(new Splice());
    runAllActions(game);
    player.popWaitingFor();
    player.megaCredits = 0;
    player.playCard(new Decomposers() as IProjectCard);
    runAllActions(game);
    const facts = owedGainFacts(player);
    expect(facts.map((f) => [f.source.name, f.source.kind, f.effects[0].amount])).deep.eq([[CardName.SPLICE, 'corporation', 2]]);
    const ask = cast(player.popWaitingFor(), OrOptions);
    player.defer(ask.options[0].cb(undefined as never)); // the microbe
    runAllActions(game);
    expect(player.megaCredits).eq(2);
  });

  it('no question, nothing owed: a queue about to run is no promise of the screen', () => {
    const [/* game */, player] = testGame(2);
    player.popWaitingFor();
    expect(owedGainFacts(player)).deep.eq([]);
  });
});
