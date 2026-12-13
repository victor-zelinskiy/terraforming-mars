/**
 * @console-shared LIVE — A SIGN, NEVER AN EMOJI.
 *
 * Five marks of the console were letters of the system's emoji font — «⚡», «⏳», «🏆», «🏅», «⚙»: a colour picture of another hand,
 * different on every machine, deaf to the tone its place gives it (the bolt of «Сработает» is amber by law, the emoji is what it is).
 * The letter stays in the document — for a reader of it and for the specs — and the game's own silhouette is drawn in its place, in
 * the place's own colour (`console_text_signs.less`). Guard: `tests/console/textSign.spec.ts`.
 */
export const SIGN_OF: Readonly<Record<string, string>> = {
  '⚡': 'bolt',
  '⏳': 'hourglass',
  '🏆': 'trophy',
  '🏅': 'medal',
  '⚙': 'gear',
};

/** The class that draws the mark as a sign, or `undefined` — a letter of the console's own face. */
export function signClass(text: string | undefined): string | undefined {
  const sign = text === undefined ? undefined : SIGN_OF[text];
  return sign === undefined ? undefined : `con-sign con-sign--${sign}`;
}
