/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE UNANSWERED INTENT — the second contract of the field evening (2026-12-06; the first is `screenPromise.ts`).
 *
 * A verb the bar OFFERS is a promise to the player's thumb: press it and something happens. The liveness arbiter
 * counts the presses NO handler took (the deaf screen) — but a press a handler TAKES and then does nothing with counted
 * zero, and its books reset the moment the question was answered by any road. So the draft's «A Пропустить» over the
 * research buy stood eleven to eighteen seconds while A was pressed seven to nineteen times, taken each time, and
 * nothing moved — until the seat went home and came back (#294, the autopilot's browser walks of run 47588317840:
 * of 521 runs of repeated presses there, the one real promise not kept). Every instrument read a healthy screen.
 *
 * THE STATEMENT, over facts the supervisor already samples: on one question, the bar's A is ENABLED; A was pressed and
 * TAKEN at least `UNANSWERED_PRESSES` times; and NO press of A on that question moved the picture (the stack, the bar,
 * the focus — `inputEcho.confirmUnmoved` / `confirmMoved`, each press judged by the render that answers it). An A that
 * did something once (a pick, then a lawful re-pick of the same) keeps its promise for the question. Said ONCE per
 * question through the invariant door (`unanswered-intent:<verb>:<prompt type>`); it names and cures nothing.
 */

/** Taken presses of an offered A that moved nothing, on one question, before the contract is said broken. */
export const UNANSWERED_PRESSES = 3;

/** The question's book: where the counters stood when it began, and whether it was said. */
export type IntentSpell = {asked: string, unmoved0: number, moved0: number, said: boolean};

export function initialIntentSpell(): IntentSpell {
  return {asked: '', unmoved0: 0, moved0: 0, said: false};
}

/** One look's facts. `confirm` — the bar's A as painted (its verb key and whether it is enabled), absent when none. */
export type IntentLook = {
  /** The question (`<type>#<id>` — the supervisor's `asked`; '' when nothing is asked). */
  asked: string,
  /** The prompt type for the class (`or`, `card`, …). */
  type: string,
  confirm: {label: string, enabled: boolean} | undefined,
  /** The echo's running counters (`inputEcho.confirmUnmoved` / `confirmMoved`). */
  unmoved: number,
  moved: number,
};

/** The verb as a class word (lower-case, spaces as dashes, nothing that is not a word). */
function verbKeyOf(label: string): string {
  return label.toLowerCase().replace(/\$\{\d+\}/g, 'n').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'verb';
}

/** The class of a broken intent: `<verb>:<prompt type>` (structural words only — never an amount or a seat). */
export function unansweredIntentClass(label: string, type: string): string {
  return `${verbKeyOf(label)}:${type}`;
}

/**
 * One look: the next book, and the statement when it breaks — once per question. A new question starts a new book
 * from the counters as they stand (what was pressed before it is another question's).
 */
export function observeUnansweredIntent(spell: IntentSpell, look: IntentLook): {state: IntentSpell, say?: {cls: string, what: string}} {
  const state = look.asked === spell.asked ? spell : {asked: look.asked, unmoved0: look.unmoved, moved0: look.moved, said: false};
  if (state.said || look.asked === '' || look.confirm === undefined || !look.confirm.enabled) {
    return {state};
  }
  const dead = look.unmoved - state.unmoved0;
  const moved = look.moved - state.moved0;
  if (moved > 0 || dead < UNANSWERED_PRESSES) {
    return {state};
  }
  return {
    state: {...state, said: true},
    say: {
      cls: unansweredIntentClass(look.confirm.label, look.type),
      what: `the bar offers «${look.confirm.label}» (A) on ${look.asked}, A was pressed and taken ${dead}×, and no press moved the picture`,
    },
  };
}
