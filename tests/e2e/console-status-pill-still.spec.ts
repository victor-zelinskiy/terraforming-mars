import {test, expect, Page, APIRequestContext} from './consoleTest';
import {bootFixtureSeats, fetchPlayerModel, sendPlayerInputSynced, settle} from './consoleStart';
import {readSettled} from './settledRead';
import {isActionMenuTitle} from '../../src/common/inputs/actionMenuTitles';

/**
 * THE TOP STRIP'S STATUS PILL STANDS WHILE A PHASE LASTS — a turn handoff moves no chip of the row.
 *
 * A seat's pill relabels at every flip («ДЕЙСТВИЕ 1/2» ↔ «ОЖИДАЕТ» ↔ «СПАСОВАЛ»). As wide as its text, it re-widthed its
 * chip and shifted every chip after it in one frame — at the top of the screen, on every handoff of every game (the
 * motion census named the chips; at TV 4K «ДЕЙСТВИЕ 1/2» stood 45 px wider than «ОЖИДАЕТ», over the pill's old floor).
 * The pill now carries invisible SIZERS — every label a seat alternates with in the phase (`console/statusPillSizers.ts`)
 * — and is as wide as the widest of them.
 *
 * THE LAW, measured at rest (`readSettled`) on a table of two (fixture `research-startups-sale`: the viewer on its
 * turn, the other seat waiting): S0 — the viewer «action 0/2», the other «waiting»; the viewer passes (over the API; done
 * = the SERVER waits on the other seat and its pill reads active); S1 — the viewer «passed», the other «action». Every
 * chip's box in S1 is its box in S0 — every edge within 1 px.
 *
 * THE PLANTED CONTROL (TV 4K, where the widths were measured): the same walk with the sizers taken away MUST move or
 * re-width a chip by 8 px and more — a check that cannot see the defect proves nothing.
 */

type Preset = {id: string, viewport: {width: number, height: number}, query: string};
const TV: Preset = {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'};
const FHD: Preset = {id: 'fhd', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'};
const DECK: Preset = {id: 'deck', viewport: {width: 1280, height: 800}, query: ''};

/** The pills as they were sized before the law: by the label they show (and the floor). */
const NO_SIZERS = '.con-status__pstatus-sizer { display: none !important; }';

type Box = {x: number, y: number, w: number, h: number};
type Chip = {color: string, box: Box, pill: Box, status: string, active: boolean, window: Box};
type Wire = {waitingFor?: {title?: unknown, options?: Array<unknown>}};

/** The strip's chips at rest: each seat's box, its pill's box and the word the pill shows. */
async function chips(page: Page, what: string): Promise<Array<Chip>> {
  return readSettled(page, () => page.evaluate(() => {
    const box = (el: Element | null) => {
      const r = el?.getBoundingClientRect();
      return r === undefined ? {x: -1, y: -1, w: -1, h: -1} : {x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height)};
    };
    const window = box(document.querySelector('.con-status__players'));
    return Array.from(document.querySelectorAll('.con-status__players .con-status__player[data-color]')).map((el) => ({
      window,
      color: el.getAttribute('data-color') ?? '',
      box: box(el),
      pill: box(el.querySelector('.con-status__pstatus')),
      status: (el.querySelector('.con-status__pstatus-face')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      active: el.classList.contains('con-status__player--active'),
    }));
  }), {message: `the strip's chips · ${what}`});
}

/** The seat passes for the generation over the API (its action menu must stand); the page is synced to the answer. */
async function pass(page: Page, request: APIRequestContext, pid: string): Promise<void> {
  const model = await fetchPlayerModel(request, pid) as unknown as Wire;
  const menu = model.waitingFor;
  expect(isActionMenuTitle(typeof menu?.title === 'string' ? menu.title : undefined), 'the seat stands on its action menu').toBe(true);
  const index = (menu?.options ?? []).findIndex((o) => JSON.stringify(o).includes('Pass for this generation'));
  expect(index, 'the menu offers the pass').toBeGreaterThanOrEqual(0);
  await sendPlayerInputSynced(page, request, pid, {type: 'or', index, response: {type: 'option'}});
}

/** Is the SERVER waiting on this seat's action menu? */
async function onMenu(request: APIRequestContext, pid: string): Promise<boolean> {
  const model = await fetchPlayerModel(request, pid) as unknown as Wire;
  return isActionMenuTitle(typeof model.waitingFor?.title === 'string' ? model.waitingFor.title : undefined);
}

/** The walk: S0 (the viewer on its turn) → the viewer passes → S1 (the other seat on its turn). */
async function handoff(page: Page, request: APIRequestContext, preset: Preset, css?: string): Promise<{before: Array<Chip>, after: Array<Chip>}> {
  const {playerId, seats} = await bootFixtureSeats(page, request, 'research-startups-sale', {query: preset.query});
  await settle(page);
  if (css !== undefined) {
    await page.addStyleTag({content: css});
  }
  const other = seats.find((id) => id !== playerId)!;
  const before = await chips(page, 'S0');
  const mine = before.find((c) => c.active);
  expect(mine, `S0: one seat is drawn on its turn — ${JSON.stringify(before)}`).not.toBeUndefined();
  await pass(page, request, playerId);
  // DONE = the server moved on (it waits on the other seat) AND the strip says so (the other seat's chip reads active).
  await expect.poll(() => onMenu(request, other), {timeout: 30_000, message: 'the server waits on the other seat'}).toBe(true);
  await expect(page.locator(`.con-status__player[data-color]:not([data-color="${mine!.color}"])`).first(), 'the other seat\'s chip reads active')
    .toHaveClass(/con-status__player--active/, {timeout: 30_000});
  const after = await chips(page, 'S1');
  return {before, after};
}

const edges = (a: Box, b: Box) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.x + a.w - b.x - b.w), Math.abs(a.y + a.h - b.y - b.h));
const says = (name: string, row: Array<Chip>) =>
  `${name}: ${row.map((c) => `${c.color} «${c.status}» chip ${c.box.x},${c.box.y} ${c.box.w}×${c.box.h} pill ${c.pill.w}`).join(' · ')}`;

for (const preset of [TV, FHD, DECK]) {
  test.describe(`console · the status pill stands through a turn handoff · ${preset.id}`, () => {
    test.use({viewport: preset.viewport});

    test('two seats: the viewer passes, the other takes the turn — every chip of the strip keeps its box', async ({page, request}) => {
      test.setTimeout(240_000);
      const {before, after} = await handoff(page, request, preset);
      const table = `${says('S0', before)}\n${says('S1', after)}`;
      console.log(`[status-pill · ${preset.id}]\n${table}`);
      expect(before.length, `two chips\n${table}`).toBe(2);
      expect(after.map((c) => c.color), `the same seats in the same order\n${table}`).toEqual(before.map((c) => c.color));
      // The handoff HAPPENED on the strip: both words changed (a walk that changed nothing would prove nothing).
      for (const chip of before) {
        const then = after.find((c) => c.color === chip.color)!;
        expect(then.status, `${chip.color}: the pill's word changed\n${table}`).not.toBe(chip.status);
        expect(edges(chip.box, then.box), `${chip.color}: the chip keeps its box through the handoff\n${table}`).toBeLessThanOrEqual(1);
        expect(edges(chip.pill, then.pill), `${chip.color}: the pill keeps its box\n${table}`).toBeLessThanOrEqual(1);
      }
      // ONE WIDTH FOR THE PHASE: every pill of the row is sized by the same labels.
      expect(Math.abs(before[0].pill.w - before[1].pill.w), `the pills of one phase are one width\n${table}`).toBeLessThanOrEqual(1);
      // THE WIDER PILLS STILL FIT THEIR WINDOW — the room they reserve is the strip's, never a chip's cut edge.
      for (const chip of [...before, ...after]) {
        const end = chip.window.x + chip.window.w;
        expect(chip.box.x, `${chip.color}: the chip starts inside the players' window\n${table}`).toBeGreaterThanOrEqual(chip.window.x - 1);
        expect(chip.box.x + chip.box.w, `${chip.color}: the chip ends inside the players' window (…${end})\n${table}`).toBeLessThanOrEqual(end + 1);
      }
    });
  });
}

test.describe(`console · the status pill stands through a turn handoff · CONTROL · ${TV.id}`, () => {
  test.use({viewport: TV.viewport});

  test('PLANTED: with the sizers taken away the handoff moves or re-widths a chip', async ({page, request}) => {
    test.setTimeout(240_000);
    const {before, after} = await handoff(page, request, TV, NO_SIZERS);
    const table = `${says('S0', before)}\n${says('S1', after)}`;
    console.log(`[status-pill · control · ${TV.id}]\n${table}`);
    const moved = Math.max(...before.map((chip) => edges(chip.box, after.find((c) => c.color === chip.color)!.box)));
    expect(moved, `the defect is THERE without the sizers: a chip moves at the handoff\n${table}`).toBeGreaterThanOrEqual(8);
  });
});
