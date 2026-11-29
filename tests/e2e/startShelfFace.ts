/**
 * THE FACE «РАЗЫГРАНО» PAINTS FOR A CARD — the selector a page-side reader asks (hand it to the reader through its
 * `args`: a reader is serialized into the page and imports nothing).
 *
 * A SLOT'S KEY IS ITS IDENTITY, NOT ITS FACE (`ConsoleStartPlayedDock`): while the top card of a stack is on LOAN to
 * the start's source seat (`awayCard` — the card presides over its step), its slot KEEPS the card's key — the settle's
 * flight home needs a destination — and paints the card beneath it, promoted; `data-played-face` names the face it
 * shows. A reader that asked for «the face under the slot keyed X» read that promoted card as a second X: the merge
 * seat's witness counted Ecoline under Pharmacy Union's key as a twin of the seated Pharmacy Union, in the frames of the
 * shelf's return before the settle (FREEZE ZERO stage 8 — `console-campaign-merge-seat`, both roads, one state each).
 *
 * So a face of X on the shelf is the TOP slot that SHOWS X (`data-played-face`), or a depth STRIP of X (a strip paints
 * its own card; a spacer strip — the promoted card's kept room — paints none). Guard:
 * `ConsoleStartPlayedDock.spec.ts` «THE FACE A WITNESS READS IS THE FACE THE SHELF PAINTS».
 */
export function startShelfFaceSelector(card: string): string {
  return `.con-start__played .con-splayed__top[data-played-face="${card}"] > .con-splayed__face, ` +
    `.con-start__played .con-splayed__strip[data-played-key="${card}"] > .con-splayed__face`;
}
