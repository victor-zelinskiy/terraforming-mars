/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHAT THE SCREEN OFFERS IS THERE TO BE SEEN (FREEZE ZERO, stage 9). A flight hides the real card on its element while a copy travels, and
 * a rejected card leaves by a mark on its own. Both are a moment of a motion. On a screen at rest they are a hole: the draft, the purchase
 * and the start's choice stood with cards missing after a lost answer (Autopilot 51904951597), and were named only because the CURSOR
 * happened to stand on one of them (`cursorWitness.ts`).
 *
 * Judged at rest on the surface that takes the pad, for looks in a row: a card's place that is still hidden for a flight (`hidden`), or
 * still marked as thrown away (`rejected`) — while no other place on the screen shows that card. One card is in one place: on loan to a
 * play in progress (the hand says so itself, `data-on-loan`: composed, on its way back, on its way to the table), to the start's seat, to
 * the draft's big row, it leaves its own slot hidden by design. Said ONCE per screen and kind.
 *
 * …AND WHAT THE CURSOR STANDS ON IS WHAT IS ASKED (`unasked`, 2026-12-29): in a row of cards to choose from, the card under the cursor is one the server's
 * question offers. The purchase stood with the last generation's four cards over the next one's question, and the screen looked perfectly whole.
 *
 * A LAW of the screen since 2026-12-26 (`[invariant] card-hidden:…`), measured as a shadow first: 10 783 looks at rest of a whole E2E
 * and not one word. The rule is pure; `readHiddenCards` reads one surface, the supervisor asks once a second.
 */
import {HIDDEN_SOURCE_CLASS} from '@/client/console/cardFlight/hiddenSources';
import {painted} from '@/client/console/supervisor/crumbWitness';

export const HIDDEN_CARD_LOOKS = 3;

export type HiddenKind = 'hidden' | 'rejected' | 'unasked';
export type HiddenCards = Readonly<Record<HiddenKind, ReadonlyArray<string>>>;
export type HiddenLook = {
  /** The standing screen: its frames, phase and question — another one is another book. */
  screen: string,
  cards: HiddenCards,
  rest: boolean,
};
export type HiddenSpell = {readonly screen: string, readonly looks: Readonly<Record<HiddenKind, number>>, readonly said: ReadonlyArray<HiddenKind>};

const KINDS: ReadonlyArray<HiddenKind> = ['unasked', 'rejected', 'hidden'];
const SAYS: Readonly<Record<HiddenKind, string>> = {
  hidden: 'hidden for a flight that is over',
  rejected: 'thrown away by an answer that was never taken',
  unasked: 'offered under the cursor, and not among the cards the server asks about',
};

export function initialHiddenSpell(): HiddenSpell {
  return {screen: '', looks: {hidden: 0, rejected: 0, unasked: 0}, said: []};
}

export function observeHiddenCards(spell: HiddenSpell, look: HiddenLook): {state: HiddenSpell, say?: {kind: HiddenKind, what: string}} {
  const on = look.screen === spell.screen ? spell : {...initialHiddenSpell(), screen: look.screen};
  const counted = (kind: HiddenKind): number => (look.rest && look.cards[kind].length > 0 ? on.looks[kind] + 1 : 0);
  const looks = {hidden: counted('hidden'), rejected: counted('rejected'), unasked: counted('unasked')};
  const kind = KINDS.find((each) => looks[each] >= HIDDEN_CARD_LOOKS && !on.said.includes(each));
  return kind === undefined ? {state: {...on, looks}} : {
    state: {...on, looks, said: [...on.said, kind]},
    say: {kind, what: `${SAYS[kind]}: ${look.cards[kind].slice(0, 4).join(', ')}`},
  };
}

/** Every way the console names the card a place holds. */
const PLACE_NAMES = ['data-zoom-slot', 'data-queue-slot', 'data-played-key', 'data-tray-slot', 'data-composer-card', 'data-start-seat-card', 'data-reaction-home'];
const PLACES = PLACE_NAMES.map((name) => `[${name}]`).join(', ');
const OUT_OF_SIGHT = `.${HIDDEN_SOURCE_CLASS}, [data-exit-reject]`;

function cardOfPlace(place: Element): string {
  return PLACE_NAMES.map((name) => place.getAttribute(name)).find((name) => name !== null && name !== '') ?? '';
}

/** The card under the cursor of a row to choose from (`.con-cards__slot` — the draft, the purchase, a card question), when `asked` does not hold it. */
function unaskedUnderCursor(root: Element, asked: ReadonlyArray<string> | undefined): Array<string> {
  return asked === undefined ? [] : [...root.querySelectorAll('.con-cards__slot--focused[data-zoom-slot]')]
    .filter((el) => painted(el)).map(cardOfPlace).filter((name) => name !== '' && !asked.includes(name));
}

/** `asked` — the cards of the question the server asks, when it is one of cards. */
export function readHiddenCards(root: Element, asked?: ReadonlyArray<string>): HiddenCards {
  const marked = (selector: string): Array<string> => [...new Set([...root.querySelectorAll(selector)].map((el) => {
    const place = el.closest(PLACES);
    return place === null || place.closest('[data-on-loan]') !== null ? '' : cardOfPlace(place);
  }))].filter((name) => name !== '');
  const cards = {hidden: marked(`.${HIDDEN_SOURCE_CLASS}`), rejected: marked('[data-exit-reject]'), unasked: unaskedUnderCursor(root, asked)};
  if (cards.hidden.length === 0 && cards.rejected.length === 0) {
    return cards;
  }
  const shown = new Set([...document.querySelectorAll(PLACES)]
    .filter((place) => place.closest(OUT_OF_SIGHT) === null && place.querySelector(OUT_OF_SIGHT) === null && painted(place)).map(cardOfPlace));
  const holes = (names: ReadonlyArray<string>): Array<string> => names.filter((name) => !shown.has(name));
  return {...cards, hidden: holes(cards.hidden), rejected: holes(cards.rejected)};
}
