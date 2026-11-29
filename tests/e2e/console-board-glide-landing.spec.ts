import {test, expect, APIRequestContext, Page} from './consoleTest';
import {NO_PAYMENT, bootFixtureSeats, fetchPlayerModel, openQuickWheel, pressUntil, sendPlayerInput} from './consoleStart';
import {armWitness, pageNow, Witness} from './witness';

/**
 * THE BOARD COMES BACK GLIDING UNDER A FOREIGN LANDING — ACCEPTANCE in the browser (FREEZE ZERO, issue #198 · the
 * box's game 3097 — `wait-graph/ceiling/board-geometry:stable`). The deterministic proof of the laws is the unit roads
 * (`tests/client/components/console/boardGlideRoads.spec.ts` — L1 · L2 · L3, the bound, the cycle, the curtain;
 * `remoteLandingGeometryHold.spec.ts` — the hold, the lead-in, game 3097's own road; `boardGlide.spec.ts` — the
 * property). This spec reads what only a browser can say:
 *
 *  1. THE PREMISE the glide's `off-stage` end stands on: a board taken out by `display: none` has NO transition left,
 *     and comes back painted at its target with none running (Blink cancels a running transition when the element
 *     leaves the layout and starts none when it returns). Page-scripted in ONE task — a transition is started, the
 *     section is hidden, the vars are put back, the section is shown — so no frame of the product runs in between and
 *     nothing of it is changed: deterministic on every machine. Its positive control: the transition WAS running.
 *  2. THE ROAD the browser can drive: the landing parks behind the viewer's hand, the viewport changes while the hand
 *     stands (the board is `v-show`n away — its fit owed), and B brings the board back in ANOTHER box: the fit glides
 *     the planet while the landing takes its stage. Read from a recording armed before B, judged on the samples AFTER
 *     B (a `pageNow` mark): the board re-fits, the landing takes the stage and ends, the board is calm, the tile stands,
 *     and no wait of the board's geometry — nor the glide's own — ends on its ceiling.
 *  3. THE LEAD-IN, when it stood: whether the landing had to wait for a calm board on this road is an order of the
 *     glide's end against the settle's (both start on the board's return — no driver can schedule it). When the record
 *     holds such a wait, the feed waited on the landing's lead-in hold through all of it and no BLOCKING hold of the
 *     landing stood; when it holds none, the run says so (`vacuous`) instead of passing a claim over an empty set.
 * (The one-frame round trip of game 3097 — the sitting restored and set aside inside one long frame — is an ordering of
 * frame callbacks no driver can schedule either: the unit roads pin it; the autopilot's game 3097 is its replay.)
 *
 * The table is fixture `nomads-remote-move` (two human seats, red on the move with 30 M€): red buys the Greenery
 * standard project over the API — to this page, another player's console. «Done» is the SERVER's word (the cell's tile
 * in the model) and the product's own (`__conReady().remoteLanding` — the queue empty).
 */
type Wire = {
  waitingFor?: {
    type?: string, promptId?: number, title?: unknown, spaces?: Array<string>,
    options?: Array<{title?: unknown, cards?: Array<{name: string, calculatedCost?: number}>}>,
  },
  game: {spaces: Array<{id: string, tileType?: number}>},
};
type Landing = {queued: number, active: boolean, waiting: boolean, behind: boolean, geometry: boolean, calm: boolean};
type Seen = {landing: Landing, holds: Array<string>, framing: string};

const wire = async (request: APIRequestContext, seat: string): Promise<Wire> => await fetchPlayerModel(request, seat) as unknown as Wire;
const titleText = (title: unknown): string => (typeof title === 'string' ? title : String((title as {message?: string} | undefined)?.message ?? ''));
const landing = (page: Page): Promise<Landing> =>
  page.evaluate(() => (window as unknown as {__conReady: () => {remoteLanding: Landing}}).__conReady().remoteLanding);

/** «It happened AFTER the press» — a sample of the record past the page-clock mark (law 11: never the arm's state). */
async function happenedAfter(seen: Witness<Seen>, since: number, pred: (v: Seen) => boolean, message: string, timeout = 30_000): Promise<void> {
  await expect.poll(async () => (await seen.samples()).some((s) => s.t >= since && pred(s.v)), {timeout, message}).toBe(true);
}

test.describe('the board glides under a foreign landing', () => {
  test('a hidden board keeps no transition; it comes back in another box while another seat\'s tile is owed: the landing lands — no ceiling', async ({page, request}) => {
    test.setTimeout(180_000);
    const said: Array<string> = [];
    page.on('console', (msg) => {
      const text = msg.text();
      if (text.includes('[wait-graph] ceiling') || text.includes('vue-error')) {
        said.push(text.slice(0, 300));
      }
    });
    const {playerId: blue, seats} = await bootFixtureSeats(page, request, 'nomads-remote-move');
    const red = seats.find((seat) => seat !== blue) ?? '';

    // 1. THE PREMISE — one task of the page: a transition started, the section hidden, the vars put back, shown again.
    await expect(page.locator('.con-board'), 'the board is fitted — its transform transition stands').toHaveClass(/con-board--fitted/);
    const premise = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('.con-board');
      const board = root?.querySelector<HTMLElement>('.con-board__stage > .board-cont') ?? null;
      if (root === null || board === null) {
        return {found: false, gliding: 0, hidden: 0, back: 0};
      }
      const transitions = (): number => board.getAnimations()
        .filter((a) => (a as {transitionProperty?: string}).transitionProperty === 'transform' && a.playState === 'running').length;
      const vars = document.documentElement.style;
      const written = vars.getPropertyValue('--board-scale');
      const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--board-scale')) || 1;
      vars.setProperty('--board-scale', (scale * 0.9).toFixed(4));
      void getComputedStyle(board).transform; // the style read that starts the glide
      const gliding = transitions();
      const display = root.style.display;
      root.style.display = 'none';
      void getComputedStyle(board).transform; // the style read that sees the section hidden
      const hidden = transitions();
      if (written === '') {
        vars.removeProperty('--board-scale');
      } else {
        vars.setProperty('--board-scale', written);
      }
      void getComputedStyle(board).transform;
      root.style.display = display;
      void getComputedStyle(board).transform; // the section back on screen
      const back = transitions();
      return {found: true, gliding, hidden, back};
    });
    expect(premise.found, 'the board\'s stage and its .board-cont').toBe(true);
    expect(premise.gliding, 'the control: a transform transition RAN before the section was hidden').toBeGreaterThan(0);
    expect(premise.hidden, 'a section taken out by display:none keeps no transition').toBe(0);
    expect(premise.back, 'a section shown again starts none — the board is painted at its target').toBe(0);

    // BLUE GOES TO THE HAND: the quick wheel, its centre. The board is `v-show`n away behind it.
    await openQuickWheel(page);
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-hand').count() > 0, {tries: 3, settleMs: 1200}), 'the centre of the wheel opens the hand').toBe(true);

    // RED PLANTS A GREENERY (the API — another player's console): the standard project at the server's price, then its cell.
    const menu = (await wire(request, red)).waitingFor;
    const sp = (menu?.options ?? []).findIndex((option) => titleText(option.title) === 'Standard projects');
    expect(sp, 'the menu of red offers the standard projects').toBeGreaterThanOrEqual(0);
    const greenery = (menu?.options?.[sp].cards ?? []).find((card) => card.name.startsWith('Greenery'));
    expect(greenery, 'the Greenery is offered').toBeDefined();
    await sendPlayerInput(request, red, {
      type: 'or', index: sp, promptId: menu?.promptId,
      response: {type: 'projectCard', card: greenery?.name ?? '', payment: {...NO_PAYMENT, megacredits: greenery?.calculatedCost ?? 23}},
    } as never);
    await expect.poll(async () => (await wire(request, red)).waitingFor?.type, {timeout: 30_000, message: 'the server asks red for the cell'}).toBe('space');
    const where = (await wire(request, red)).waitingFor;
    const cell = (where?.spaces ?? [])[0] ?? '';
    expect(cell, 'a cell is offered').not.toBe('');
    await sendPlayerInput(request, red, {type: 'space', spaceId: cell, promptId: where?.promptId} as never);
    await expect.poll(async () => (await wire(request, blue)).game.spaces.find((space) => space.id === cell)?.tileType,
      {timeout: 30_000, message: 'the server placed the tile'}).toBeDefined();

    // THE LANDING IS OWED TO THE BOARD — parked behind blue's own hand.
    await expect.poll(async () => {
      const now = await landing(page);
      return `${now.waiting}|${now.behind}`;
    }, {timeout: 30_000, message: 'the landing parked behind the hand'}).toBe('true|true');

    // THE BOX CHANGES while the board is away (a window resize, a profile flip): its fit is owed to its return.
    // (Both sides shrink: whichever of them binds the fit, the planet's scale moves.)
    const size = page.viewportSize() ?? {width: 1920, height: 1080};
    await page.setViewportSize({width: Math.round(size.width * 0.86), height: Math.round(size.height * 0.86)});
    await expect(page.locator('.con-hand'), 'the hand still stands over the board').toHaveCount(1);

    // 2. B — THE BOARD COMES BACK, its planet gliding to the new box while the landing takes its stage (recorded from
    // before the press — the state every task leaves; judged on what came after the press).
    const seen = await armWitness<Seen>(page, 'board-glide-landing', () => {
      const ready = (window as unknown as {__conReady: () => {remoteLanding: Landing, holds: Array<string>}}).__conReady();
      return {
        landing: ready.remoteLanding,
        holds: ready.holds.filter((label) => label.startsWith('tile-placement-remote')),
        framing: document.querySelector('.con-board')?.getAttribute('data-framing') ?? 'none',
      };
    }, {settled: true});
    const pressedAt = await pageNow(page);
    expect(await pressUntil(page, 'Escape', async () => await page.locator('.con-hand').count() === 0, {tries: 4, settleMs: 1200}), 'B leaves the hand').toBe(true);
    await happenedAfter(seen, pressedAt, (v) => v.framing === 'busy', 'the board came back in its new box and never re-fitted');
    await happenedAfter(seen, pressedAt, (v) => v.landing.active, 'the landing never took the stage — it was revealed without its flight', 45_000);
    await happenedAfter(seen, pressedAt, (v) => !v.landing.waiting && v.landing.queued === 0 && !v.landing.active, 'the landing never ended on the board', 45_000);
    await expect.poll(async () => (await landing(page)).calm, {timeout: 30_000, message: 'the board never came to rest — its verdict stood «moving»'}).toBe(true);
    const record = (await seen.stop()).filter((s) => s.t >= pressedAt);

    const tile = page.locator(`[data_space_id="${cell}"] [class*="board-space-tile--greenery"]:not([class*="placement-cleared"])`);
    await expect(tile, 'the tile stands on the board').toHaveCount(1, {timeout: 30_000});
    expect(said.filter((line) => /ceiling (board-geometry:stable|board-glide:at-target)/.test(line)),
      'no wait for the board\'s geometry — nor the glide itself — ended on its ceiling').toEqual([]);
    expect(said.filter((line) => line.includes('vue-error'))).toEqual([]);

    // 3. THE LEAD-IN, WHEN IT STOOD — the positive control first: did the landing wait for a calm board on this run?
    const waited = record.filter((s) => s.v.landing.geometry);
    if (waited.length === 0) {
      test.info().annotations.push({type: 'vacuous', description: 'the landing never waited for a calm board on this run (the glide ended inside the settle): the lead-in claims had nothing to judge — the unit roads carry them'});
      return;
    }
    test.info().annotations.push({type: 'lead-in', description: `${waited.length} sample(s) of the landing waiting for a calm board`});
    expect(waited.filter((s) => !s.v.holds.includes('tile-placement-remote:lead-in[notification-only]')).map((s) => JSON.stringify(s.v)),
      'the feed waits on the landing\'s lead-in for as long as it waits for a calm board').toEqual([]);
    expect(waited.filter((s) => s.v.holds.includes('tile-placement-remote[blocking]')).map((s) => JSON.stringify(s.v)),
      'no BLOCKING hold of the landing stands while it only waits').toEqual([]);
  });
});
