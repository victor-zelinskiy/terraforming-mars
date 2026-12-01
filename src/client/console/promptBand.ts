/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHO OF THE PAD's PROMPT BAND TAKES A PRESS — the ONE function's word (FREEZE ZERO, the second phase, stage 2 ② —
 * docs/claude/console/freeze-zero/PLAN.md § 8).
 *
 * The pad's ladder (`shell/padRouterController.routeIntent`) has a band of rungs that answer the SERVER's question:
 * the deck pick, the draft, an external draw, the opening, the composites, a decision, the task host. Until this
 * module they were fifteen ordered `if`s: with two prompt surfaces standing at once, the ORDER they were written in
 * decided whose press it was — a second opinion beside `servingOwnerOf`, the screen shadow and each surface's own
 * `v-if`. Now the function is asked (`servingOwner.bandRungOf`, on the facts as they stand AT THE PRESS — once per
 * intent, and only when some prompt surface stands at all): the surface it names takes the press, and every other
 * rung of the band YIELDS to it.
 *
 * WHERE THE FUNCTION NAMES NO SURFACE OF THE BAND — the owner waits, a workspace serves, nothing is asked — the press
 * is the PLAYER's, where they stand: and of the band's rungs the only ones that stand then are the workspace ROOTS
 * (the opening, the draft, an external draw), which stand by their FRAMES. Whose press it is among them is the
 * STACK's word (`rootNow` — the topmost root on the live stack: «the deepest frame owns the pad»), never the order
 * the ladder was written in. (The whole e2e suite's reading, 2026-11-22: all 40 «fallback» presses of 8 354 were this
 * — «free» → the opening, «free» → the draft.)
 *
 * …AND WHERE NEITHER NAMES ONE THAT STANDS, A SURFACE ON ITS OWN OUTGOING BEAT IS THE BEAT (`beatNow` — a deck pick whose
 * answer is in and whose cards are flying home): it serves nothing, so the function rightly names nobody, and it stands
 * by a FACT of its own. Asked last: a surface the function names, or the opening under it, takes the press first, since
 * a beat may not swallow what the next question needs. (The search pass on `f3ff215547`: all 4 fallbacks of 1 908 walks
 * were this one.)
 *
 * THE FALLBACK IS THE LADDER ITSELF, COUNTED. Where none of the three names a rung that stands, or the function throws — a
 * prompt surface that stands takes the press in the ladder's old order, exactly as before the swap, and the press
 * says so (`fellBack`: the row `band-fallback` of `servingOwnerMeasure`). The pad can therefore never do worse than
 * the ladder did; at zero the row is deleted together with the `stands` table.
 *
 * Pure: no Vue, no DOM, no clock — the shell hands in what it reads.
 */

export type PromptBand = {
  /** Does this rung of the band take the press in flight? (Asked by the ladder in its own order.) */
  takes(rung: string): boolean,
};

/**
 * The band's choice for ONE intent.
 * @param stands   each band surface's own «I stand and take the pad», by its rung's name
 * @param wordNow  the function's word right now (`bandRungOf` — `own:<rung>` · `step` · `ws` · `held:<kind>` · `free`)
 * @param fellBack told when the ladder's order routed the press (the word the function gave, the rung that took it)
 * @param rootNow  the rung of the topmost workspace ROOT on the live stack that has a rung in the band ('' — none)
 * @param beatNow  the rung of the surface that stands only as its own outgoing beat ('' — none)
 */
export function promptBandOf(
  stands: Readonly<Record<string, () => boolean>>,
  wordNow: () => string,
  fellBack: (word: string, rung: string) => void,
  rootNow: () => string = () => '',
  beatNow: () => string = () => '',
): PromptBand {
  let word: string | undefined;
  let chosen = '';
  /** The rung `now` names, if it stands; a fact that cannot be read names nobody. */
  const standing = (now: () => string): string => {
    let rung = '';
    try {
      rung = now();
    } catch {
      rung = '';
    }
    return rung !== '' && stands[rung]?.() === true ? rung : '';
  };
  return {
    takes(rung: string): boolean {
      if (stands[rung]?.() !== true) {
        return false;
      }
      if (word === undefined) {
        try {
          word = wordNow();
        } catch {
          word = 'error';
        }
        const named = word.startsWith('own:') ? word.slice('own:'.length) : '';
        chosen = named !== '' && stands[named]?.() === true ? named : '';
        if (chosen === '' && word !== 'error') {
          // (The function names nobody that stands: the stack's topmost root, if it does — else the beat that stands.)
          chosen = standing(rootNow) || standing(beatNow);
        }
      }
      if (chosen === rung) {
        return true;
      }
      if (chosen === '') {
        fellBack(word, rung);
        return true;
      }
      // (The function named another surface of the band, and it stands: this one yields — the press is not its.)
      return false;
    },
  };
}
