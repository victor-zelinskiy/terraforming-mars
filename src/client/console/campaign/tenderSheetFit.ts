/**
 * @console-shared LIVE — THE RESULT OF A TENDER'S SHEET READS IN FULL.
 *
 * Every size of the panel is in em of the panel, so a reading taller than its layer (a long rule, three notes on a short
 * frame) is fitted by ONE number: measured at the size the profile gives it (`--tsheet-base` — the couch reads it larger),
 * then the whole of it scaled down together, never below a legible floor. One rule for both hosts of the sheet: the
 * start's layer (`ConsoleStartScene`) and the legacy page (`ConsoleCarryoverPicker`).
 */
const LEAST = 0.7;

/** The type the panel stands at, given its natural height and size: undefined — it stands as it is. */
export function tenderSheetType(need: number, room: number, natural: number, rem: number): number | undefined {
  return need > room && room > 0 ? Math.max(LEAST * rem, room / need * natural) : undefined;
}

/** Fit the panel of `sheet` into `room` px of height. */
export function fitTenderSheetType(sheet: HTMLElement, room: number): void {
  const panel = sheet.querySelector<HTMLElement>('.con-tsheet__panel');
  if (panel === null) {
    return;
  }
  sheet.style.removeProperty('--tsheet-type');
  const rem = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
  const type = tenderSheetType(panel.scrollHeight, room, parseFloat(window.getComputedStyle(panel).fontSize) || rem, rem);
  if (type !== undefined) {
    sheet.style.setProperty('--tsheet-type', `${type.toFixed(2)}px`);
  }
}
