/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHAT THE SCREEN OFFERS IS THERE TO BE SEEN (FREEZE ZERO, stage 9). A flight hides the real card on its element while a copy travels, and
 * a rejected card leaves by a mark on its own. Both are a moment of a motion. On a screen at rest they are a hole: the draft, the purchase
 * and the start's choice stood with cards missing after a lost answer (Autopilot 51904951597), and were named only because the CURSOR
 * happened to stand on one of them (`cursorWitness.ts`).
 *
 * Judged at rest on the surface that takes the pad, for looks in a row: a card's place that is still hidden for a flight (`hidden`), or
 * still marked as thrown away (`rejected`). Said ONCE per screen and kind.
 *
 * A SHADOW for now (`shadowBook.ts`): a card on loan to a stage leaves its own slot hidden by design, and the pilots' walks say where.
 * The rule is pure; `readHiddenCards` reads one surface, the supervisor asks once a second.
 */
import {HIDDEN_SOURCE_CLASS} from '@/client/console/cardFlight/hiddenSources';

export const HIDDEN_CARD_LOOKS = 3;

export type HiddenKind = 'hidden' | 'rejected';
export type HiddenCards = Readonly<Record<HiddenKind, ReadonlyArray<string>>>;
export type HiddenLook = {
  /** The standing screen: its frames, phase and question — another one is another book. */
  screen: string,
  cards: HiddenCards,
  rest: boolean,
};
export type HiddenSpell = {readonly screen: string, readonly looks: Readonly<Record<HiddenKind, number>>, readonly said: ReadonlyArray<HiddenKind>};

const KINDS: ReadonlyArray<HiddenKind> = ['rejected', 'hidden'];

export function initialHiddenSpell(): HiddenSpell {
  return {screen: '', looks: {hidden: 0, rejected: 0}, said: []};
}

export function observeHiddenCards(spell: HiddenSpell, look: HiddenLook): {state: HiddenSpell, say?: {kind: HiddenKind, what: string}} {
  const on = look.screen === spell.screen ? spell : {...initialHiddenSpell(), screen: look.screen};
  const counted = (kind: HiddenKind): number => (look.rest && look.cards[kind].length > 0 ? on.looks[kind] + 1 : 0);
  const looks = {hidden: counted('hidden'), rejected: counted('rejected')};
  const kind = KINDS.find((each) => looks[each] >= HIDDEN_CARD_LOOKS && !on.said.includes(each));
  return kind === undefined ? {state: {...on, looks}} : {
    state: {...on, looks, said: [...on.said, kind]},
    say: {kind, what: `${kind === 'hidden' ? 'hidden for a flight that is over' : 'thrown away by an answer that was never taken'}: ${look.cards[kind].slice(0, 4).join(', ')}`},
  };
}

/** The place's own name for its card, on the element or above it. */
function cardNamed(el: Element): string {
  const place = el.closest('[data-zoom-slot], [data-queue-slot], [data-played-key]');
  return place?.getAttribute('data-zoom-slot') ?? place?.getAttribute('data-queue-slot') ?? place?.getAttribute('data-played-key') ?? '';
}

export function readHiddenCards(root: Element): HiddenCards {
  const names = (selector: string): Array<string> => [...new Set([...root.querySelectorAll(selector)].map(cardNamed).filter((name) => name !== ''))];
  return {hidden: names(`.${HIDDEN_SOURCE_CLASS}`), rejected: names('[data-exit-reject]')};
}
