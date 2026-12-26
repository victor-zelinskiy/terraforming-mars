import {test, expect, Page} from './consoleTest';
import {
  FIRST_ACTION_CORPORATIONS, corporationsExcluding, createGameWithCards, fetchPlayerModel, openConsole, pickCards, placeTile, playQueueCard,
  press, pressUntil, queueCards, settle, soloGameConfig, submitSummary, waitQueueIdle, walkToSummary,
} from './consoleStart';
import {armWitness} from './witness';

/*
 * «ФОРА» — THE RETURNING START FOLDED WHILE ITS GAIN IS OWED (the box's night pass, game 5122; FREEZE ZERO, stage 8 —
 * the story book's first field red).
 *
 * The field's road, through the screen: «Фора» played last in the opening (the start comes back after its window only
 * on its LIFETIME hold — a page opened onto a seeded window has none), the trip handed over, the first bonus a heat
 * conversion, the second an OCEAN — the standard project «Аквифер» — placed on the board. The answer closes the window
 * and the server pays «Фора»'s steel (and M€ per card in hand) at once; the start comes back to pay them out of its own
 * shelf, and the player presses B on it as soon as a press lands (the ocean's own transaction makes the pad inert —
 * `tilePlacementHolding` — so the first B that acts is the one right after it; the placement camera's exit follows it,
 * a blocking hold the pad lets B through), and opens the hand.
 *
 * On the build before this cure the orphan path of the start's lifetime hold (`startController.startHoldOrphaned`, #128)
 * let the parked scene's hold go in the fold's flush — the anchor died, the park's rule dropped the frame — and the gain's
 * stage vanished under it: its end, when the hand opened, was `[story] untold token:start-bonus — covered … the player's
 * «hand» (browse) stands over the opening`, a DEFECT. The law now: the orphan path waits for an owed or flying gain, the
 * park is the player's own screen over the gain's stage — said in the park's own flush.
 *
 * THE CLAIMS (by state, recorded from before the placement — `armWitness`):
 *  ① the gain's stage NEVER VANISHES while it is owed: no recorded state with the story open and the start's frame
 *    neither live nor parked;
 *  ② it ends ONCE, untold `covered` PLANNED, naming the park — never `covered@painted`, never the ledger's due, never a
 *    second end. A run that told the gain first never met the fold this spec is about, and is RED: it proves nothing;
 *  ③ the opening goes on: the start's frame does not outlive the gain (it drops after the gain ends).
 * A red's message carries the recorded road and the page's transfer trail (`bonus-gain:turn` · `bonus-gain:ends` — whose
 * time each spell was, and what refused an end), and a defect's own line names the look that broke its cover proof.
 *
 * THE PARK THAT ENDED IT IS READ OFF THE PRODUCT'S OWN RECORD, never off a painted `owed:parked` (#240): the park, the
 * gain's end and the parked frame's drop are ONE reactive flush (`startBonusGain.registerBonusGainStage` →
 * `startController.startHoldOrphaned`), so no state a task leaves holds the gain owed AND the start parked — and a
 * `settled` witness records exactly the states a task leaves (`transientRecorder.ts`: «did it ever happen» is not its
 * question). Of the ten CI attempts read back from 2026-11-29 on, nine told the gain first and never reached that claim;
 * the one that reached it was red. And B is the RECORDING's own (the witness below), so the fold is reached every time.
 */

const HEAD_START = 'Head Start';
const OTHER_PRELUDE = 'Allied Bank';
const GAIN_STORY = 'token:start-bonus';
/** The cover's own word (`startBonusGain.turnOnScreen`): said only of an OWED gain whose start frame stands PARKED. */
const SET_ASIDE = 'the player set the start workspace aside';
const FOLD = 'head-start-fold';

function preludeConfig(): Record<string, unknown> {
  return soloGameConfig({
    expansions: {corpera: true, promo: true, prelude: true},
    customPreludes: [HEAD_START, OTHER_PRELUDE],
    // A corporation with no mandatory first action of its own (that action has a stage of its own — another story).
    customCorporationsList: corporationsExcluding(...FIRST_ACTION_CORPORATIONS),
    startingPreludes: 2,
  });
}

/** One bonus action from the browser — LT wheel → «Конвертация тепла» (`testMode` guarantees the heat). */
async function spendHeatBonus(page: Page): Promise<void> {
  expect(await pressUntil(page, 'Comma', async () => await page.locator('.con-quick').count() > 0, {tries: 4, settleMs: 900}),
    'the basic-actions wheel').toBe(true);
  await page.keyboard.press('ArrowRight'); // the heat-conversion slot
  // ON A QUICK WHEEL THE DIRECTION PRESS *IS* THE ACTIVATION — the wheel's own departure is the witness it landed.
  await expect(page.locator('.con-quick'), 'the heat slot activated — the wheel left').toHaveCount(0, {timeout: 10_000});
}

const focusedRow = async (page: Page): Promise<string> => (await page.locator('.con-stdp__card--focused .con-stdp__name').textContent().catch(() => '')) ?? '';

/** Home to the top-left corner of the standard projects' grid, then snake through it to the row `re` names. */
async function focusRow(page: Page, re: RegExp): Promise<void> {
  const snake = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowDown'];
  for (let i = 0; i < 6 && !re.test(await focusedRow(page)); i++) {
    await press(page, 'ArrowUp', 200);
  }
  if (!re.test(await focusedRow(page))) {
    await press(page, 'ArrowLeft', 200);
  }
  for (let i = 0; i < snake.length && !re.test(await focusedRow(page)); i++) {
    await press(page, snake[i], 240);
  }
  expect(re.test(await focusedRow(page)), `could not focus ${re} (at «${await focusedRow(page)}»)`).toBe(true);
}

/**
 * What the recording keeps: the pair the claims are about (the gain's story · the start's frame), and every B it pressed
 * — how many so far, and the last one's time on the page's clock.
 */
type Fold = {state: string, presses: number, pressedAt: number};

type GainEnd = {opened: number, told: number, cut: number, untold: Record<string, number>, open: number};
async function gainEnd(page: Page): Promise<GainEnd | undefined> {
  return page.evaluate((id) => {
    type Count = {opened: number, told: Record<string, number | undefined>, cut: number, untold: Record<string, number | undefined>};
    const read = (window as unknown as {__conStories?: () => {tally: Record<string, Count | undefined>, open: Record<string, number | undefined>}}).__conStories;
    if (typeof read !== 'function') {
      return undefined;
    }
    const book = read();
    const row = book.tally[id];
    const untold: Record<string, number> = {};
    for (const [column, n] of Object.entries(row?.untold ?? {})) {
      untold[column] = n ?? 0;
    }
    return {opened: row?.opened ?? 0, told: Object.values(row?.told ?? {}).reduce<number>((a, n) => a + (n ?? 0), 0), cut: row?.cut ?? 0, untold, open: book.open[id] ?? 0};
  }, GAIN_STORY);
}

type TrailEvent = {t: number, ev: string, detail?: {by?: string}};
/** The flights' own trail (`bonus-gain:*` · `run:*` · `flight:*`): the gain's end by the park, and a red's message. */
async function flightsTrail(page: Page): Promise<ReadonlyArray<TrailEvent>> {
  return page.evaluate(() =>
    (window as unknown as {__conReady?: () => {transfer?: {trail: ReadonlyArray<unknown>}}}).__conReady?.()?.transfer?.trail ?? []) as
    Promise<ReadonlyArray<TrailEvent>>;
}

test.describe('console — «Фора»: the returning start folded while its gain is owed', () => {
  test('B on the returning start the moment a press lands: the gain\'s stage never vanishes — it ends once, told or skipped with the fold — and the opening goes on', async ({page, request}) => {
    test.setTimeout(420_000);
    const playerId = await createGameWithCards(request, [], {config: preludeConfig()});
    const said: Array<string> = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        said.push(message.text());
      }
    });
    // THROUGH THE SCREEN, as the field played it: the wizard's commit sets the start's LIFETIME HOLD — what brings the
    // workspace back after the window.
    await openConsole(page, playerId);
    await walkToSummary(page, {
      onStep: async (p, kind) => {
        if (kind === 'corporation') {
          await p.keyboard.press('Enter');
        } else if (kind === 'prelude') {
          expect(await pickCards(p, [HEAD_START, OTHER_PRELUDE]), 'both preludes picked').toEqual(expect.arrayContaining([HEAD_START, OTHER_PRELUDE]));
        }
      },
    });
    await submitSummary(page);
    await page.locator('.con-start--ceremony').waitFor({timeout: 90_000});
    // «Фора» played LAST: the return has nothing of the deployment left to play but the gain.
    await waitQueueIdle(page);
    const corp = (await queueCards(page)).find((name) => name !== HEAD_START && name !== OTHER_PRELUDE);
    for (const card of [...(corp === undefined ? [] : [corp]), OTHER_PRELUDE, HEAD_START]) {
      await settle(page, {timeoutMs: 30_000});
      expect(await playQueueCard(page, card), `${card} played from the queue`).toBe(true);
      await waitQueueIdle(page);
    }
    await expect(page.locator('.con-start__bonusact'), 'the workspace announces the trip').toBeVisible({timeout: 30_000});
    // A — the trip: the workspace lets go of the screen (no gain claimed: the window's close pays them all).
    await page.keyboard.press('Enter');
    await expect(page.locator('.con-start'), 'the workspace lets go of the screen').toHaveCount(0, {timeout: 20_000});
    const counter = page.locator('.con-status__pstatus-counter').first();
    await expect(counter, 'the first bonus is standing').toHaveText('1/2');
    await spendHeatBonus(page);
    await expect(counter, 'the chip walks 1/2 → 2/2').toHaveText('2/2', {timeout: 25_000});

    // THE LAST BONUS — the standard «Аквифер», an ocean on the board.
    await press(page, 'Comma', 1100);
    await press(page, 'Enter', 1400);
    await expect(page.locator('.con-stdp'), 'the standard projects opened').toHaveCount(1, {timeout: 15_000});
    await settle(page, {timeoutMs: 15_000});
    await focusRow(page, /океан/i);
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-board--placing').count() > 0, {tries: 3, settleMs: 1500}),
      'the Aquifer\'s placement stands on the board').toBe(true);
    // EVERY STATE of the pair the claim is about, RECORDED from before the ocean's confirm: the gain's story (open or
    // ended), and the start's frame (live · parked · gone).
    // …AND B IS THE RECORDING's OWN, pressed right after a sample that finds the gain owed and the start live: the
    // driver's round trip landed it wherever the machine had got to, and most runs told the gain first (#240). A B the
    // ocean's own transaction still swallows is pressed again on a later sample, until the start leaves the live stack.
    // (A key on `window` is the console's own door — the key bridge listens there.)
    const fold = await armWitness<Fold>(page, FOLD, () => {
      const w = window as unknown as {
        __conReady?: () => {wsFrames?: Array<string>, wsParked?: Array<string>},
        __conStories?: () => {open: Record<string, number | undefined>},
        __foldPresses?: {count: number, at: number},
      };
      const ready = w.__conReady?.();
      const live = (ready?.wsFrames ?? []).some((frame) => frame.startsWith('start:'));
      const parked = (ready?.wsParked ?? []).includes('start');
      const owed = (w.__conStories?.()?.open['token:start-bonus'] ?? 0) > 0;
      const pressed = (w.__foldPresses ??= {count: 0, at: 0});
      const seen = {state: `${owed ? 'owed' : 'ended'}:${live ? 'live' : parked ? 'parked' : 'gone'}`, presses: pressed.count, pressedAt: pressed.at};
      if (owed && live && Date.now() - pressed.at >= 50) {
        pressed.count++;
        pressed.at = Date.now();
        void Promise.resolve().then(() => ['keydown', 'keyup'].forEach((type) =>
          window.dispatchEvent(new KeyboardEvent(type, {code: 'Escape', key: 'Escape', bubbles: true}))));
      }
      return seen;
    }, {settled: true});
    expect(await placeTile(page), 'the ocean placed').toBe(true);
    await expect.poll(async () => ((await fetchPlayerModel(request, playerId)).thisPlayer as {bonusActions?: number}).bonusActions ?? 0,
      {timeout: 25_000, message: 'the window is spent — the server paid «Фора»\'s gains'}).toBe(0);
    // THE START CAME BACK WITH ITS GAIN OWED — and B was pressed there, until it left the live stack (both recorded).
    await fold.waitFor((v) => v.presses > 0, {timeoutMs: 40_000, message: 'the start came back with «Фора»\'s gain owed, and B was pressed'});
    await fold.waitFor((v) => v.presses > 0 && !v.state.endsWith(':live'), {timeoutMs: 20_000, message: 'the start left the live stack'});
    // …and the hand, from the wheel — the field's next press.
    expect(await pressUntil(page, 'Period', async () => await page.locator('.con-quick').count() > 0, {tries: 4, settleMs: 900}), 'the RT wheel').toBe(true);
    await settle(page);
    expect(await pressUntil(page, 'Enter', async () => await page.locator('.con-hand').count() > 0, {tries: 3, settleMs: 1500}), 'the hand opens').toBe(true);

    // THE GAIN ENDED — the book's own word, polled (a wave in the air ends at its last touchdown).
    await expect.poll(async () => (await gainEnd(page))?.open, {timeout: 30_000, message: 'the gain\'s story ended'}).toBe(0);
    const road = await fold.sequence((v) => v.state);
    const pressed = (await fold.last())?.presses ?? 0;
    await fold.stop();
    const end = await gainEnd(page);
    const storyLines = said.filter((line) => line.includes('[story]') && line.includes(GAIN_STORY));
    const trail = await flightsTrail(page);
    const gainTrail = trail.filter((event) => event.ev.startsWith('bonus-gain:'));
    const why = `the road: ${road.join(' → ')} · ${pressed} B pressed\nthe end: ${JSON.stringify(end)}\nits lines: ${storyLines.join(' | ') || '—'}\n` +
      `the gain's trail: ${JSON.stringify(gainTrail)}\ntrail: ${JSON.stringify(trail)}`;
    // (THE FOLD IS THE PLAYER'S OWN: what was owed behind it is skipped by their choice — the owner, 2026-12-26. A cut of theirs, never a
    // story untold, and no line of the console's.)
    const parkedUnderIt = (end?.cut ?? 0) > 0;
    // ① the stage never vanished under the owed gain.
    expect(road.filter((state) => state === 'owed:gone'), `the gain's stage vanished while it was owed — ${why}`).toEqual([]);
    // ② one end — told, or cut with the player's own fold; never a defect's column, never the ledger's due.
    expect(end?.opened, `one promise — ${why}`).toBe(1);
    expect(parkedUnderIt, `B parked the start under the owed gain (a gain told first is another run's subject) — ${why}`).toBe(true);
    expect(Object.keys(end?.untold ?? {}).filter((column) => (end?.untold[column] ?? 0) > 0), `an untold end — ${why}`).toEqual([]);
    expect((end?.told ?? 0) + (end?.cut ?? 0), `ended once — ${why}`).toBe(1);
    expect(said.filter((line) => line.includes('[presentation-ledger] story «bonus-gain»')), `the ledger's due — ${why}`).toEqual([]);
    expect(storyLines, `a story the player skipped is no line — ${why}`).toEqual([]);
    // …and it was the LOOK of the park's own flush that ended it: the gain was still owed, the start's frame parked.
    expect(gainTrail.filter((event) => event.ev === 'bonus-gain:covered').map((event) => event.detail?.by),
      `the fold parked the start under the owed gain, and that look ended it — ${why}`).toEqual([SET_ASIDE]);
    expect(gainTrail.some((event) => event.ev === 'bonus-gain:wave'), `no wave flew of a gain that was covered — ${why}`).toBe(false);
    // ③ the opening goes on: the start's frame does not outlive the gain.
    await expect.poll(async () => page.evaluate(() => {
      const ready = (window as unknown as {__conReady?: () => {wsFrames?: Array<string>, wsParked?: Array<string>}}).__conReady?.();
      return [...(ready?.wsFrames ?? []).filter((frame) => frame.startsWith('start:')), ...(ready?.wsParked ?? []).filter((kind) => kind === 'start')];
    }), {timeout: 20_000, message: `the start's frame outlived the gain — ${why}`}).toEqual([]);
  });
});
