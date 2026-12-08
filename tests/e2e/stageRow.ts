import {expect, Page} from './consoleTest';
import {readSettled} from './settledRead';

/*
 * THE LINE THE BROWSER LAYS OUT IS THE LINE THE ENGINE SOLVED — the stage row's contract, for any host.
 *
 * A workspace's row of cards (`.con-ws-stage-row`: the buy stage, a drawn reveal, a deck pick, an external draw, a
 * composer's beat) is solved by ONE engine (`consoleWsStageLayout`): the cards' zoom, the gap between them and where
 * the line breaks are solved TOGETHER and published on the row (`--con-cards-zoom`, `--con-ws-stage-gap`,
 * `--con-ws-stage-per-row`). The row fits because the browser lays out exactly that line. A style that replaces one of
 * the three — a profile's flat `gap` that out-specifies the solved one — makes the browser lay out a line the engine
 * never solved: wider, it wraps onto a row the stage has no height for, and the stage crops the cards (4K, a merged
 * Pluto payout; the Deck, three received cards of Red Tech Convention — both at rest, both by a profile ladder).
 *
 * Read at rest, off the row itself:
 *   · the gap the browser uses between two cards IS the solved one;
 *   · the line breaks where the shape says — no line holds more cards than `per-row`, and the lines are as many as
 *     the cards need at that width, no more;
 *   · the row holds its lines: nothing of it stands past its own box.
 */
type StageRowRead = {
  found: boolean,
  solvedGap: number,
  usedGap: number,
  perRow: number,
  lines: Array<number>,
  cards: number,
  client: string,
  scroll: string,
  spill: number,
};

export async function expectStageRowAsSolved(page: Page, selector: string, label: string): Promise<void> {
  const read: StageRowRead = await readSettled(page, () => page.evaluate((sel) => {
    const row = document.querySelector<HTMLElement>(sel);
    if (row === null || !row.classList.contains('con-ws-stage-row')) {
      return {found: false, solvedGap: 0, usedGap: 0, perRow: 0, lines: [], cards: 0, client: '', scroll: '', spill: 0};
    }
    const cs = getComputedStyle(row);
    // The cards the line is made of: the row's own children (a colony's bonus zone is one item of the line).
    const items = Array.from(row.children).filter((el) => el instanceof HTMLElement && el.getBoundingClientRect().width > 0) as Array<HTMLElement>;
    // A line = the items whose vertical centres stand within half an item of each other (a focused card is scaled:
    // its top moves, its centre does not).
    const lines: Array<{centre: number, count: number}> = [];
    for (const item of items) {
      const r = item.getBoundingClientRect();
      const centre = r.top + r.height / 2;
      const line = lines.find((l) => Math.abs(l.centre - centre) < r.height / 2);
      if (line === undefined) {
        lines.push({centre, count: 1});
      } else {
        line.count += 1;
      }
    }
    return {
      found: true,
      solvedGap: parseFloat(row.style.getPropertyValue('--con-ws-stage-gap')),
      usedGap: parseFloat(cs.columnGap),
      perRow: parseFloat(row.style.getPropertyValue('--con-ws-stage-per-row')),
      lines: lines.map((l) => l.count),
      cards: items.length,
      client: `${row.clientWidth}×${row.clientHeight}`,
      scroll: `${row.scrollWidth}×${row.scrollHeight}`,
      spill: Math.max(row.scrollHeight - row.clientHeight, row.scrollWidth - row.clientWidth),
    };
  }, selector), {message: `${label}: the stage row`});
  const said = `${label} — ${read.cards} card(s) in lines of ${read.lines.join(' + ')} (solved ${read.perRow} a line), gap ${read.usedGap}px used / ${read.solvedGap}px solved, box ${read.client}, content ${read.scroll}`;
  expect(read.found, `${label}: a stage row stands at «${selector}»`).toBe(true);
  expect(Number.isFinite(read.solvedGap) && read.solvedGap > 0, `the engine published its gap — ${said}`).toBe(true);
  expect(Math.abs(read.usedGap - read.solvedGap), `the gap between two cards is the solved one — ${said}`).toBeLessThanOrEqual(0.5);
  if (Number.isFinite(read.perRow) && read.perRow > 0) {
    expect(Math.max(...read.lines, 0), `no line holds more cards than the shape's — ${said}`).toBeLessThanOrEqual(read.perRow);
    expect(read.lines.length, `the lines are as many as the shape needs, no more — ${said}`).toBe(Math.ceil(read.cards / read.perRow));
  }
  expect(read.spill, `the row holds its lines: nothing stands past its own box — ${said}`).toBeLessThanOrEqual(1);
}
