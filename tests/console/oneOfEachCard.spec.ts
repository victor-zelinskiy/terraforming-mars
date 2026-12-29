import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import type {SerializedGame} from '../../src/server/SerializedGame';
import {oneOfEachCard} from '../client/bottle/oneOfEachCard';

/* A WALK's TABLE HOLDS ONE OF EACH CARD (`tests/client/bottle/oneOfEachCard.ts`): a card in play is in no deck, and nothing else is touched. */
describe('one of each card', () => {
  const DIR = path.resolve(__dirname, '../e2e/fixtures');
  const read = (name: string): SerializedGame => JSON.parse(fs.readFileSync(path.join(DIR, name), 'utf8'));
  const names = (cards: ReadonlyArray<string | {name: string}>): Array<string> => cards.map((card) => typeof card === 'string' ? card : card.name);
  const twice = (game: SerializedGame): Array<string> => {
    const inPlay = game.players.flatMap((player) => [...names(player.cardsInHand), ...names(player.playedCards as never)]);
    return [...names(game.projectDeck.drawPile), ...names(game.projectDeck.discardPile)].filter((name) => inPlay.includes(name));
  };

  it('a card on the table leaves the deck; the rest of the deck keeps its order', () => {
    const game = read('info-dossier-rich.json');
    expect(twice(game), 'the premise: a dressed fixture').to.include('Development Center');
    const before = names(game.projectDeck.drawPile);
    const gone = new Set(twice(game));
    oneOfEachCard(game);
    expect(twice(game)).to.deep.equal([]);
    expect(names(game.projectDeck.drawPile)).to.deep.equal(before.filter((name) => !gone.has(name)));
  });
});
