/**
 * WHO PLAYED EACH CARD — the cards axis of the Autopilot's coverage counts only what the pilot's own hands played
 * (FREEZE ZERO, stage M ⑥ — the coverage ledgers, gaps 8–9). A card on the tableau at the first look was the FIXTURE's;
 * a card that came into play while the door answered for the viewer was the DOOR's; every other card the viewer played
 * was played by the world's own hands (`pad` in a browser driven by the pad, `keys` by the keyboard and in the bottle) —
 * unless a read the pilot needed failed, or its game threw: then a card it cannot place is of an UNKNOWN hand, and
 * never walked. `door`, `fixture` and `unknown` are kept as columns of their own: they say what the door still does
 * for the pilot, and what the pilot could not see.
 *
 * Pure — no import: both worlds bundle it (the real browser's `tests/e2e/console-autopilot.spec.ts`, the bottle's
 * `tests/client/bottle/autopilot.ts`).
 */

export type CardHand = 'pad' | 'keys' | 'door' | 'fixture' | 'unknown';

/** A card the viewer played in one game, and by whom. */
export type PlayedCard = {name: string, by: CardHand};

/**
 * What a pilot noted while it walked: the tableau at its first look, and the cards each door answer brought into play.
 * `unsure` — a read it needed failed, or the game threw: a card it did not place is then of an unknown hand.
 */
export type CardsBy = {fixture: Array<string>, door: Array<string>, unsure?: boolean};

/** The hands that WALK a card: only these count on the cards axis. */
export const WALKING_HANDS: ReadonlySet<CardHand> = new Set<CardHand>(['pad', 'keys']);

/**
 * The cards brought into play by ONE door answer: those played after it and not before, and not on the tableau at the
 * first look. (A card already noted keeps its first hand: a card the door played and the pilot played again later is
 * the door's — the axis never counts a card it cannot prove the hands walked.)
 */
export function cardsTheDoorPlayed(before: ReadonlyArray<string>, after: ReadonlyArray<string>, by: CardsBy): Array<string> {
  const known = new Set([...before, ...by.fixture, ...by.door]);
  return after.filter((name, i) => !known.has(name) && after.indexOf(name) === i);
}

/** Each card the viewer played at the game's end, with its hand: the fixture's, the door's, the world's own — or unknown. */
export function cardsWithProvenance(played: ReadonlyArray<string>, by: CardsBy, hands: 'pad' | 'keys'): Array<PlayedCard> {
  const fixture = new Set(by.fixture);
  const door = new Set(by.door);
  const own: CardHand = by.unsure === true ? 'unknown' : hands;
  return [...new Set(played)].map((name) => ({name, by: fixture.has(name) ? 'fixture' : door.has(name) ? 'door' : own}));
}
