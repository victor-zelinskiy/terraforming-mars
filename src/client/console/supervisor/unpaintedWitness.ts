/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE SCREEN THAT TAKES THE PAD IS PAINTED. The bar offers its verbs, every press is its own, and nobody sees it: a whole sitting was played on a Parliament left
 * at opacity 0 by a leave nobody took back (the 4K games of 2027-01-02, found by looking at the pictures), and the hand opened from the wheel stood inside the
 * hidden opening (the gate's d20270102, named only by the line of its head). No judge looked: the frame stands, accepts, and serves what is asked.
 *
 * Judged at rest, for looks in a row, on the surface of the frame on top. SAID AS A SHADOW while it is measured (`shadowBook.ts`): a screen that recedes by design —
 * the camera's dive under a planet's focus, a workspace entering over another's last page — has to be told from one that is lost.
 */
export const UNPAINTED_LOOKS = 4;

export type UnpaintedLook = {
  /** The frame on top and which stand of it: another one is another book. */
  frame: string,
  /** Its surface is painted, by the page's own word. */
  painted: boolean,
  rest: boolean,
};
export type UnpaintedSpell = {readonly frame: string, readonly looks: number, readonly said: boolean};

export function initialUnpaintedSpell(): UnpaintedSpell {
  return {frame: '', looks: 0, said: false};
}

export function observeUnpainted(spell: UnpaintedSpell, look: UnpaintedLook): {state: UnpaintedSpell, say: boolean} {
  const on: UnpaintedSpell = look.frame === spell.frame ? spell : {...initialUnpaintedSpell(), frame: look.frame};
  if (!look.rest || look.painted) {
    return {state: {...on, looks: 0}, say: false};
  }
  const looks = on.looks + 1;
  const say = looks >= UNPAINTED_LOOKS && !on.said;
  return {state: {...on, looks, said: on.said || say}, say};
}
