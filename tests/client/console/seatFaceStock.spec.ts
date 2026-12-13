import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {MarsBotCorpId} from '@/common/automa/AutomaTypes';
import {ViewModel} from '@/common/models/PlayerModel';
import {seatBotStock, seatFaceCard} from '@/client/console/endgame/seatFaceStock';

/** A seat's corporation is drawn with what lies on it: «0» on a Celestic holding eight floaters is a lie told in a frame. */
describe('seatFaceStock — what lies on a seat\'s corporation', () => {
  const view = {
    players: [
      {color: 'blue', tableau: [{name: CardName.CELESTIC, resources: 8}, {name: CardName.BIRDS, resources: 2}]},
      {color: 'red', tableau: []},
    ],
    game: {automa: {corporation: {id: MarsBotCorpId.C01_CREDICOR, resources: 3}}},
  } as unknown as ViewModel;

  it('a human\'s face comes with its card\'s own model', () => {
    expect(seatFaceCard(view, 'blue', {kind: 'card', name: CardName.CELESTIC})?.resources).to.eq(8);
  });
  it('a seat without that card, a bot\'s face, no face and no view say nothing', () => {
    expect(seatFaceCard(view, 'red', {kind: 'card', name: CardName.CELESTIC})).to.eq(undefined);
    expect(seatFaceCard(view, 'blue', {kind: 'bot', id: MarsBotCorpId.C01_CREDICOR})).to.eq(undefined);
    expect(seatFaceCard(view, 'blue', undefined)).to.eq(undefined);
    expect(seatFaceCard(undefined, 'blue', {kind: 'card', name: CardName.CELESTIC})).to.eq(undefined);
  });
  it('the bot\'s corporation keeps its own stock', () => {
    expect(seatBotStock(view)).to.eq(3);
    expect(seatBotStock(undefined)).to.eq(0);
  });
});
