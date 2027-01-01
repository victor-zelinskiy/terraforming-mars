/*
 * THE LINES OF THE START'S SUMMARY — how the bought projects stand on the last page before the game.
 *
 * The page solves ONE size for the cards, the largest at which everything fits; the sheet then broke the projects where the width ended. Nine of them
 * stood as eight and one: the second line held a single card, took a quarter of the page, and brought the cards a ninth of their size (4K, 2027-01-01).
 *
 *   · A LINE IS PAID FOR, as in the queue of the start (`startQueueLayout.ts`): one line less is taken unless another brings a fifth of the size;
 *   · the lines that do stand are EVEN — ten cards are five and five, never eight and two.
 */
import {QUEUE_SECOND_LINE_WORTH} from '@/client/console/startQueueLayout';

export type SummaryLines = {
  /** The size of a card (a share of its natural one — the same measure as the one asked). */
  readonly zoom: number;
  readonly lines: number;
  /** How many cards the longest line holds. */
  readonly columns: number;
  /** The width that line takes (px): the sheet breaks the row there, not where the page ends. */
  readonly width: number;
};

/** A hair of the width the cards leave free: the sheet rounds each of them, and a line that fits exactly is broken. */
const LINE_SLACK_PX = 2;

const across = (columns: number, card: number, gap: number): number => columns * card + (columns - 1) * gap + LINE_SLACK_PX;

/** `count` cards, `natural` px wide at their full size and `gap` px apart, in `room` px — asked at the size `zoom` the page has solved for them. */
export function summaryLines(count: number, natural: number, gap: number, room: number, zoom: number): SummaryLines {
  const n = Math.max(1, Math.floor(count));
  const fitted = Math.max(1, Math.min(n, Math.floor((room - LINE_SLACK_PX + gap) / (natural * zoom + gap))));
  const lines = Math.ceil(n / fitted);
  if (lines > 1) {
    const columns = Math.ceil(n / (lines - 1));
    const size = ((room - LINE_SLACK_PX + gap) / columns - gap) / natural;
    if (size * QUEUE_SECOND_LINE_WORTH >= zoom) {
      return {zoom: Math.min(size, zoom), lines: lines - 1, columns, width: across(columns, natural * Math.min(size, zoom), gap)};
    }
  }
  const columns = Math.ceil(n / lines);
  return {zoom, lines, columns, width: across(columns, natural * zoom, gap)};
}
