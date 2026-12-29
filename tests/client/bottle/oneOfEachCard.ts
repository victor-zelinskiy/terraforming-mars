import type {SerializedGame} from '@/server/SerializedGame';

type Named = string | {name: string};
const nameOf = (card: Named): string => typeof card === 'string' ? card : card.name;
const IN_PLAY = ['cardsInHand', 'preludeCardsInHand', 'ceoCardsInHand', 'playedCards', 'draftedCards', 'draftHand'] as const;
const DECKS = ['projectDeck', 'preludeDeck', 'corporationDeck', 'ceoDeck'] as const;

/**
 * ONE OF EACH CARD. A fixture is a game somebody dressed for one question: a card was put on the table or into a hand, and stayed in the deck as well — 264
 * tables of 648. A spec never deals it again; a walk of sixty presses does, and the seat then plays a card it has already played: «Development Center
 * already exists», filed as an answer the screen should not have offered (the gate's else8, 2026-12-29). Taken out of the decks before the table is stood up.
 * A replay recorded before this keeps its fixture as it is: the deck's order is part of its road.
 */
export function oneOfEachCard(game: SerializedGame): void {
  const players = game.players as unknown as ReadonlyArray<Record<string, ReadonlyArray<Named> | undefined>>;
  const inPlay = new Set(players.flatMap((player) => IN_PLAY.flatMap((zone) => (player[zone] ?? []).map(nameOf))));
  const decks = game as unknown as Record<string, {drawPile?: Array<Named>, discardPile?: Array<Named>} | undefined>;
  for (const deck of DECKS) {
    for (const pile of ['drawPile', 'discardPile'] as const) {
      const cards = decks[deck]?.[pile];
      if (cards !== undefined) {
        cards.splice(0, cards.length, ...cards.filter((card) => !inPlay.has(nameOf(card))));
      }
    }
  }
}
