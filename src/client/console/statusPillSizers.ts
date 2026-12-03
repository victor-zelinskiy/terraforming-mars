import {ActionLabel} from '@/client/components/overview/ActionLabel';
import {presentPlayerStatus, StatusPresentation} from '@/client/components/overview/playerStatusPresenter';

/**
 * THE TOP STRIP'S STATUS PILL STANDS WHILE A PHASE LASTS.
 *
 * A seat's pill relabels at every turn flip («ДЕЙСТВИЕ 1/2» ↔ «ОЖИДАЕТ» ↔ «СПАСОВАЛ»), and a pill as wide as its text
 * re-widths its chip and shifts every chip after it — in one frame, at the top of the screen, on every handoff of every
 * game. The pill had a width FLOOR for that (a number in rem, «sized for the common labels»); the common labels
 * outgrew it (at TV 4K «ДЕЙСТВИЕ 1/2» stood 45 px wider than «ОЖИДАЕТ», «ПОКУПКА КАРТ» wider still), and a number tuned
 * to one language's words is wrong in the next language anyway.
 *
 * So the width is taken from the words themselves: the pill carries invisible SIZERS — every label a seat can alternate
 * with while THIS phase lasts — and is as wide as the widest of them, in the player's own language, by construction.
 * Which labels those are is decided here, from what the seats show now: a seat on its turn means the turn loop is on
 * for the whole table (action · waiting · passed) — and so does a seat that waits or has passed —, a seat drafting
 * means drafting · done, and so on. Every pill of the strip gets the SAME list, so the pills of one phase are one
 * width — a rhythm, and nothing to shift.
 *
 * A change of PHASE changes the list (and may change the width): that is the phase's own transition, not a flip.
 * Pure: reads labels, returns presentations.
 */

/** The labels a seat showing `label` can be flipped to (and from) while the phase that shows it lasts — itself included. */
const ALTERNATES: Readonly<Record<ActionLabel, ReadonlyArray<ActionLabel>>> = {
  'turn': ['turn', 'waiting', 'passed'],
  'forcedaction': ['turn', 'forcedaction', 'waiting', 'passed'],
  'researching': ['researching', 'ready'],
  'drafting': ['drafting', 'ready'],
  'initialdrafting': ['initialdrafting', 'ready'],
  'preludes': ['preludes', 'waiting'],
  'bonusaction': ['bonusaction', 'waiting'],
  'ceos': ['ceos', 'waiting'],
  'globalsupport': ['globalsupport', 'ready', 'waiting'],
  'delegate': ['delegate', 'waiting'],
  'finalgreenery': ['finalgreenery', 'finished', 'waiting'],
  'sitting': ['sitting', 'ready', 'waiting'],
  'ready': ['ready'],
  'finished': ['finished'],
  // A seat that WAITS or has PASSED stands in the turn loop whoever is drawn active this instant: between two turns
  // the table may read «everyone waits» for a frame, and a set that shrank and grew back there would shift the row
  // twice. (Outside the action phase a waiting seat only makes the pills as wide as the turn loop's — never narrower.)
  'waiting': ['turn', 'waiting', 'passed'],
  'passed': ['turn', 'waiting', 'passed'],
  'none': [],
  '': [],
};

export type StatusPillSizer = StatusPresentation & {
  /** Stable identity of the sizer (a label and whether it carries the counter). */
  key: string,
};

/** The counter a sizer is measured with — the widest the strip prints (tabular digits: every «N/M» is one width). */
export const SIZER_COUNTER_TEXT = '2/2';

/**
 * The sizers every pill of the strip carries now — deduplicated, in a stable order. `bot`: the seat is MarsBot (its
 * turn carries no counter).
 *
 * TWO STEPS, and the order matters: FIRST the labels of the phase — every label ANY seat can alternate with, from what
 * the seats show now; THEN how EVERY seat would draw each of them. A seat's own drawing differs (MarsBot's «action» has
 * no counter, a human's has): sized only by the seat that happens to be on its turn, the set would change with every
 * handoff between a human and the bot — the very flip this exists to hold still.
 */
export function statusPillSizers(seats: ReadonlyArray<{label: ActionLabel, bot: boolean}>): Array<StatusPillSizer> {
  const phase = new Set<ActionLabel>();
  for (const seat of seats) {
    for (const label of ALTERNATES[seat.label]) {
      phase.add(label);
    }
  }
  const out = new Map<string, StatusPillSizer>();
  for (const seat of seats) {
    for (const label of phase) {
      const shown = presentPlayerStatus(label, seat.bot);
      if (shown.textKey === '') {
        continue;
      }
      const key = `${shown.textKey}${shown.showCounter ? '#' : ''}`;
      if (!out.has(key)) {
        out.set(key, {...shown, key});
      }
    }
  }
  return Array.from(out.values()).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
