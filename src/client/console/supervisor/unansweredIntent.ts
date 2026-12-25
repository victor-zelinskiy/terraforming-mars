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

/**
 * A BOOK PER VERB (the fourth form, 2026-12-07): every taken press of an ENABLED A is booked under the A the bar offered
 * AT THAT PRESS (its `data-cmd-label`, read by the page's witness before the handler — `inputEcho`), never under
 * the A the bar shows when the judge looks. The action menu is ONE question for a whole free turn while the player walks
 * from the board to a sheet and back; the third form judged three dead presses of the whole turn under whatever A stood
 * at the look, and the nightly hidden monkey filed nine verbs for one turn's windows (`open:or`, `fund:or`,
 * `inspect:or` …, #360). Now a promise is broken when ONE verb, offered enabled, was pressed and taken
 * `UNANSWERED_PRESSES` times on one question and no press of THAT verb moved the picture.
 */
export type VerbBook = Readonly<Record<string, {readonly unmoved: number, readonly moved: number}>>;

/** The question's book: where each verb's counters stood when it began, and whether it was said. */
export type IntentSpell = {asked: string, base: VerbBook, said: boolean};

export function initialIntentSpell(): IntentSpell {
  return {asked: '', base: {}, said: false};
}

/** One look's facts: the question, its type, and the echo's running book of the presses per offered verb. */
export type IntentLook = {
  /** The question (`<type>#<id>` — the supervisor's `asked`; '' when nothing is asked). */
  asked: string,
  /** The prompt type for the class (`or`, `card`, …). */
  type: string,
  /** The echo's running counters per offered verb (`inputEcho.takenByVerb`). */
  byVerb: VerbBook,
};

/** The verb as a class word (lower-case, spaces as dashes, nothing that is not a word). */
function verbKeyOf(label: string): string {
  return label.toLowerCase().replace(/\$\{\d+\}/g, 'n').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'verb';
}

/** «A «Skip»», «secondary «Inspect»» — the button and its verb, off the book's key (`<button>|<label>`; an A's key is its label). */
function promiseWords(key: string): string {
  const at = key.indexOf('|');
  return at < 0 ? `A «${key}»` : `${key.slice(0, at)} «${key.slice(at + 1)}»`;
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
  const state = look.asked === spell.asked ? spell : {asked: look.asked, base: {...look.byVerb}, said: false};
  if (state.said || look.asked === '') {
    return {state};
  }
  for (const [label, now] of Object.entries(look.byVerb)) {
    const at = state.base[label] ?? {unmoved: 0, moved: 0};
    const dead = now.unmoved - at.unmoved;
    if (now.moved - at.moved > 0 || dead < UNANSWERED_PRESSES) {
      continue;
    }
    return {
      state: {...state, said: true},
      say: {
        cls: unansweredIntentClass(label, look.type),
        what: `${promiseWords(label)} was offered enabled, pressed and taken ${dead}× on ${look.asked}, and no press of it moved the picture`,
      },
    };
  }
  return {state};
}
