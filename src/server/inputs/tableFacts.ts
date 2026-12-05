import type {IGame} from '../IGame';
import type {SerializedGame} from '../SerializedGame';

/*
 * THE TABLE, AS THE JUDGES OF AN ANSWER READ IT — one definition each, shared by the server and the engine fuzz that
 * judges it (`tests/fuzz/engineFuzz.ts` re-exports them; until 2026-12-03 they were the fuzz's own):
 *  · `tableFacts` / `movedFacts` — what a player can COUNT, cheap enough to read before every answer: «did this answer
 *    change the table?» (the fuzz's `I5-atomic` / `I5-half`; the server's answer rollback — `answerRollback.ts`);
 *  · `stateLine` — the state as a save holds it, without what moves with no rule behind it.
 * Both are pure READS of the table.
 */

/**
 * WHAT A REFUSED ANSWER MAY NOT HAVE TOUCHED (I5) — the facts of the table a player can count: each seat's stocks,
 * productions, rating, cards (in hand, played, and what lies on them), actions taken and the draw batches standing on
 * its screen (how many, which are closed); the board's tiles; the tracks; the decks; the log. Cheap on purpose: it is read before EVERY answer. A fact that differs after a refusal is a move
 * made half-way (#248: a card paid for and put on the table, and then «No available spaces»).
 */
export function tableFacts(game: IGame): Record<string, string> {
  const facts: Record<string, string> = {
    tracks: [game.getTemperature(), game.getOxygenLevel(), game.getVenusScaleLevel()].join('/'),
    tiles: game.board.spaces.filter((space) => space.tile !== undefined).map((space) => `${space.id}:${space.tile?.tileType}`).join(','),
    decks: [game.projectDeck.drawPile.length, game.projectDeck.discardPile.length].join('/'),
    log: String(game.gameLog.length),
  };
  for (const player of game.players) {
    const {production} = player;
    facts[player.color] = [
      'stock', player.megaCredits, player.steel, player.titanium, player.plants, player.energy, player.heat,
      'production', production.megacredits, production.steel, production.titanium, production.plants, production.energy, production.heat,
      'rating', player.terraformRating, 'hand', player.cardsInHand.length, player.preludeCardsInHand.length,
      'played', player.tableau.length, 'resources', [...player.tableau].reduce((total, card) => total + card.resourceCount, 0),
      'actions', player.actionsTakenThisRound, player.actionsThisGeneration.size,
      'batches', player.cardDrawReveals.map((reveal) => (reveal.sealed === true ? 'closed' : 'open')).join(',') || '-',
    ].join(' ');
  }
  return facts;
}

/**
 * WHICH FACTS MOVED, each as its difference: what a list lost and gained (the board's tiles run to hundreds of
 * characters, and the one that moved stood past any cut), and a line of numbers whole.
 */
export function movedFacts(before: Readonly<Record<string, string>>, after: Readonly<Record<string, string>>): Array<string> {
  return Object.keys(after).filter((fact) => after[fact] !== before[fact]).map((fact) => {
    const [was, now] = [before[fact] ?? '', after[fact]];
    if (!was.includes(',') && !now.includes(',')) {
      return `${fact}: ${was} → ${now}`;
    }
    const [wasItems, nowItems] = [was.split(','), now.split(',')];
    const lost = wasItems.filter((item) => !nowItems.includes(item));
    const gained = nowItems.filter((item) => !wasItems.includes(item));
    return `${fact}: ${lost.length > 0 ? `−${lost.join(' −')} ` : ''}${gained.length > 0 ? `+${gained.join(' +')}` : ''}`.trim();
  });
}

/**
 * The state as a save holds it, without what moves with no rule behind it (the save's own number, a seat's clock).
 * It is made twice for every answer that saves, and four fifths of a long game's save (half a megabyte) are its two
 * histories — the log and the events, which are only ever written at their end: each is here as its length and its
 * last entry. The rest is left out of a copy of its own object, never by a replacer (called for every field).
 */
export function stateLine(saved: SerializedGame): string {
  const endOf = (history: ReadonlyArray<unknown>) => [history.length, history[history.length - 1]];
  return JSON.stringify({
    ...saved, lastSaveId: undefined, players: saved.players.map((player) => ({...player, timer: undefined})),
    gameLog: endOf(saved.gameLog), gameEvents: endOf(saved.gameEvents ?? []),
  });
}
