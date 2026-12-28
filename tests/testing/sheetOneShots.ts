/**
 * THE ONE-SHOTS OF THE SHEET THAT THE PRODUCT WAITS FOR by their `animationend`, and that carry no inline duration: where each stands, its name, and how long it
 * plays with its delay. jsdom runs no stylesheet, so in the bottle the end never came and the wait stood to its bound — every deal of the tenders, every card taken
 * in place. The bottle plays them (`bottleDom.ts` § the sheet's one-shots) as it already does the notification's bar.
 *
 * `sheetOneShots.spec.ts` holds each row to the sheet: the name and the length are the ones written there.
 */
export type SheetOneShot = {
  /** The element that plays it. */
  at: string,
  name: string,
  /** The length the sheet gives it (unscaled). */
  ms: number,
  /** …and what stands before it: the nth of its row waits longer. */
  delayMs?: (nth: number) => number,
  /** The file it is written in. */
  sheet: string,
};

export const SHEET_ONE_SHOTS: ReadonlyArray<SheetOneShot> = [
  {at: '.con-reveal__takeflip--taking', name: 'con-take-turn', ms: 560, sheet: 'console.less'},
  {at: '.con-bidding__slot--reveal .con-bidding__flip', name: 'con-tender-flip', ms: 520, delayMs: (nth) => 760 + nth * 150, sheet: 'console_tender.less'},
  {at: '.con-bidding__slot--taking .con-tender', name: 'con-tender-taking', ms: 640, sheet: 'console_tender.less'},
];
