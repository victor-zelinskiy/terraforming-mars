/*
 * @console-shared LIVE — console native stands on this file.
 *
 * NO OPENING OUTLIVES ITS GENERATION (FREEZE ZERO, stage 9). The start's frame is a phase's own: it leaves by its scene's word, never by a door of
 * the shell, and the judge of the screen leaves every question under it to the opening's. So an opening that took a later question for its own stood
 * over it for good, and no net said a word: B was open, the bar offered an A, and the opening's judge read «held, the plate's turn», which has no
 * bound (the monkey with a life elsewhere, 2026-12-28: the generation finished on another device, the next one's purchase asked under «A Play now»).
 *
 * The server's word that the opening is over is `corpFirstActionInStartFlow` (the seat's pass, the turns' end, a later generation). A start that
 * still stands at rest past it is a defect, said ONCE per stand after `OUTLIVED_LOOKS` looks in a row. It names and cures nothing. The rule is pure.
 *
 * …AND NO CHOICE OUTLIVES ITS QUESTION (2026-12-29, autopilot 315518): the Parliament's own choosing stage — a vote, a support, a delegate — standing on a
 * frame that was raised for a party question, while the server asks no party of this seat. «A Send the delegates» stood lit over another seat's turn, and
 * no law looked: nothing was asked, so nothing was owed. A sitting is a phase's, and the player's own look is not raised for a question: neither is judged.
 */

/** Looks in a row (one a second): the opening's leave — the room's return, the card home, the frame's own — is motion, and is not rest. */
export const OUTLIVED_LOOKS = 5;

export type Outlived = 'opening' | 'choice';
const SAYS: Readonly<Record<Outlived, string>> = {
  opening: 'the opening\'s frame stands at rest, and the opening is over for this seat by the server\'s word',
  choice: 'a choice stands at rest with its verb lit, and the server does not ask its question any more',
};

export type OutlivedLook = {
  /** The frame on top, and which stand of it: `<kind>#<stand>`. */
  frame: string,
  /** Why it is over, by the server's word — undefined while its reason stands. */
  over: Outlived | undefined,
  rest: boolean,
};

export type OutlivedSpell = {readonly frame: string, readonly looks: number, readonly said: boolean};

export function initialOutlivedSpell(): OutlivedSpell {
  return {frame: '', looks: 0, said: false};
}

export function observeOutlived(spell: OutlivedSpell, look: OutlivedLook): {state: OutlivedSpell, say?: {law: string, what: string}} {
  const on: OutlivedSpell = look.frame === spell.frame ? spell : {...initialOutlivedSpell(), frame: look.frame};
  if (on.said || look.over === undefined || !look.rest) {
    return {state: {...on, looks: 0}};
  }
  const looks = on.looks + 1;
  return looks < OUTLIVED_LOOKS ? {state: {...on, looks}} :
    {state: {...on, looks, said: true}, say: {law: `${look.over}-outlived`, what: SAYS[look.over]}};
}
