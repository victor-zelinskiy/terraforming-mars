/**
 * THE WIDTH OF A TEXT'S INK — the run of its glyphs, where the element's own box says something wider (a stretched grid
 * item, a cell that reserves the widest count). A `Range` over the text is the one thing that knows it, and this module
 * is the one place that asks (`textInkGuard.spec`).
 *
 * CAN THIS PAGE MEASURE A TEXT? A capability is checked on the method that is CALLED: a page with ranges and no layout
 * (jsdom — the bottle's replays) has `document.createRange` and no `getBoundingClientRect` on what it returns. Asked for
 * `createRange` alone, the crumb's swap threw inside its transition hook on every header of every replay (2026-12-03);
 * asked for nothing, the finale's tie tabs threw in a watcher (#521). A page that cannot measure says so, and its caller
 * does without: the word is swapped with no travel, the tab hangs off the box.
 */
export function canMeasureText(): boolean {
  return typeof document.createRange === 'function' && typeof document.createRange().getBoundingClientRect === 'function';
}

/** The width the text of `el` takes ON SCREEN; ask `canMeasureText` first — a page that cannot measure answers 0. */
export function textInkWidth(el: Element): number {
  if (!canMeasureText()) {
    return 0;
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().width;
}
