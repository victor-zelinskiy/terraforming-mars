import {test, expect, APIRequestContext, Page} from './consoleTest';
import {bootFixture, commitFocusedSpace, placementState, press, pressUntil, pressUntilGone, settle} from './consoleStart';
import {armPressInWindow} from './pressInWindow';
import {armWitness, Witness} from './witness';

/**
 * THE START TAKES THE SCREEN BACK WHOLE — #25 (the Monkey's `wait-graph/ceiling/start:reactor-face`, table
 * `venus-trade-unity-bonus-2p`, seed `fz-s1`), in a real browser.
 *
 * THE FIELD. The corporation's first action places a city, and the start steps aside for the board: its scene hides
 * (`con-start--yielded`), its frame stays on the stack. While it's away the board is home, and RT or LT opens the
 * board's wheel. The start came back with that wheel still standing over it. Its own rung took every press, B
 * included, so nothing closed the wheel.
 *
 * THE MOMENT IS CREATED, NEVER HIT BY CHANCE. A random walk meets it only now and then, so no comparison of walks could
 * show the fix. The wheel's key is sent by the PAGE, in the task where the moment opens (`armPressInWindow`, writing law
 * 21): the start stands aside, the new city stands on the board, no placement does, and the bar offers that wheel. It
 * is armed before the city's confirm, so no step of the driver stands between the two.
 *
 * THE STAND IS ASKED FIRST, and the run counts only with it:
 *  · the record (armed before the first action, and read as each task leaves the page, `settled`) holds the start aside
 *    WITH the wheel open and no placement;
 *  · the page sent the armed key (what it met is kept), and the driver pressed NOTHING after it. A press of the driver's
 *    there could act on the wheel and close it, and a wheel closed that way would look like the fix.
 * Without them a run says nothing of #25: its message begins with «THE STAND» or «NOT COUNTED».
 *
 * THE END IS JUDGED, NEVER ONE LOOK: what the player is left with once the screen is quiet. From the first whole look
 * on, the wheel never stands again (it may play its own leave once, before that).
 *
 * The same road in the bottle (RT and LT, and controls no player can walk) is
 * `tests/client/bottle/replayStartReturnsWhole.bottle.ts`.
 */
type Look = {
  /**
   * The start's scene: on screen, standing aside for the board, LEAVING by its own end (`con-start--resolved`: its flow
   * completing or releasing: its bar empties as it goes), or gone. (The first look of v4, 2026-12-02: a frame «shown,
   * no bar» stood between the whole start and its end, and v4 read it as a start back without its own bar.)
   */
  scene: 'shown' | 'aside' | 'leaving' | 'gone',
  /** The start's own state classes (`con-start--…`, `con-layer-…`), sorted: what each frame was, in the record itself. */
  marks: string,
  /** A placement stands on the board (its cell being chosen, or chosen). */
  placing: boolean,
  wheel: boolean,
  /** The cities on the board. */
  cities: number,
  /** The bar's B, as the player reads it. */
  back: string,
};

/** (Runs in the page, so it uses nothing from outside itself.) */
const look = (): Look => {
  const start = document.querySelector('.con-start');
  return {
    // (LEAVING: its own end, or the shell's leave of it — `<transition name="con-layer">` keeps the element while it plays,
    // and the bar is already the next screen's. v5's first look: the frame before «gone» had no `con-start--resolved`.)
    scene: start === null ? 'gone' : start.classList.contains('con-start--yielded') ? 'aside' :
      start.classList.contains('con-start--resolved') || [...start.classList].some((c) => c.startsWith('con-layer-leave')) ? 'leaving' : 'shown',
    marks: start === null ? '' : [...start.classList].filter((c) => c.startsWith('con-start--') || c.startsWith('con-layer-')).sort().join(','),
    placing: document.querySelector('.con-board--placing, .con-board--locked') !== null,
    wheel: document.querySelector('.con-quick') !== null,
    cities: document.querySelectorAll('[data_space_id] .board-space-tile--city').length,
    back: (document.querySelector('.con-cmdbar__cmd[data-cmd="back"]')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
  };
};

const told = (seen: ReadonlyArray<Look>): string =>
  seen.slice(-14).map((v) => `${v.scene}${v.placing ? '+placing' : ''}${v.wheel ? '+WHEEL' : ''} cities ${v.cities} B«${v.back}»${v.marks ? ` [${v.marks}]` : ''}`).join(' → ');

type Verdict = 'THE STAND was not reached' | 'the start has not come back' | 'THE WHEEL STANDS OVER THE START' |
  'the wheel came back after it had left' | 'the start is back, its bar is not its own' | 'whole';

const whole = (v: Look): boolean => v.scene === 'shown' && !v.wheel && v.back.includes('Свернуть');
const theStand = (seen: ReadonlyArray<Look>): number => seen.findIndex((v) => v.scene === 'aside' && v.wheel && !v.placing);
/** The first look after the stand where the start stands alone with its own bar, or undefined. */
function firstWhole(seen: ReadonlyArray<Look>): Look | undefined {
  const stand = theStand(seen);
  return stand === -1 ? undefined : seen.slice(stand).find(whole);
}

/** What the whole record says: first the stand, then the return, and only then what the player is left with AT THE END. */
function verdictOf(seen: ReadonlyArray<Look>): Verdict {
  const stand = theStand(seen);
  if (stand === -1) {
    return 'THE STAND was not reached';
  }
  const after = seen.slice(stand);
  // (The start may also end later: it LEAVES, then its scene goes. A wheel is judged over the last look the start was on
  // screen, leaving or not; its bar only while it stands, because a leaving start empties its own bar.)
  const shown = after.filter((v) => v.scene === 'shown');
  const onScreen = after.filter((v) => v.scene === 'shown' || v.scene === 'leaving');
  if (shown.length === 0) {
    return 'the start has not come back';
  }
  if (onScreen[onScreen.length - 1].wheel) {
    return 'THE WHEEL STANDS OVER THE START';
  }
  // The wheel opened once, at the stand. It may play its own leave over the returned start, but it opens no second time.
  if (after.filter((v, i) => v.wheel && (i === 0 || !after[i - 1].wheel)).length > 1) {
    return 'the wheel came back after it had left';
  }
  const first = shown.findIndex(whole);
  if (first === -1 || !whole(shown[shown.length - 1])) {
    return 'the start is back, its bar is not its own';
  }
  return shown.slice(first).some((v) => v.wheel) ? 'the wheel came back after it had left' : 'whole';
}

/**
 * Every key the page heard from here on, and who sent it: the armed press is the page's own, every other one is the
 * driver's. (The releases are kept as evidence only: the armed press can land between the driver's press of the
 * confirm and its release, and then that release reaches a page with the wheel open.)
 */
type HeardKey = {code: string, by: 'the page' | 'the driver', release?: true};
/**
 * EVERY KEY THE PAGE GETS, in order, and who sent it (`isTrusted`: the driver's keys are trusted, the page's own armed
 * key is not). It goes in BEFORE THE APP LOADS (`addInitScript`), so it is the first listener on `window`. The console's
 * key bridge stops a key it consumes (`stopImmediatePropagation`), and the page's own key is sent at `window` itself: a
 * recorder added after the bridge never heard it (the first look, 2026-12-02: the stand reached in 4 of 4 runs, the
 * page's key heard in none).
 */
async function recordKeys(page: Page): Promise<() => Promise<ReadonlyArray<HeardKey>>> {
  await page.addInitScript(() => {
    const heard: Array<{code: string, by: string, release?: true}> = [];
    (window as unknown as {__e2eHeardKeys?: typeof heard}).__e2eHeardKeys = heard;
    window.addEventListener('keydown', (e) => heard.push({code: e.code, by: e.isTrusted ? 'the driver' : 'the page'}), {capture: true});
    window.addEventListener('keyup', (e) => heard.push({code: e.code, by: e.isTrusted ? 'the driver' : 'the page', release: true}), {capture: true});
  });
  return () => page.evaluate(() => (window as unknown as {__e2eHeardKeys?: Array<HeardKey>}).__e2eHeardKeys ?? []);
}

/** The keys the driver PRESSED after the page's own armed one (none may be there), or undefined when that one never came. */
function driverAfterTheArmed(keys: ReadonlyArray<HeardKey>): ReadonlyArray<HeardKey> | undefined {
  const armed = keys.findIndex((k) => k.by === 'the page' && k.release !== true);
  return armed === -1 ? undefined : keys.slice(armed + 1).filter((k) => k.by === 'the driver' && k.release !== true);
}

/** The table opens on the corporation's first action (Tharsis Republic: a city). The records are armed there. */
async function standAtTheFirstAction(page: Page, request: APIRequestContext):
Promise<{screen: Witness<Look>, keys: () => Promise<ReadonlyArray<HeardKey>>}> {
  const keys = await recordKeys(page);
  await bootFixture(page, request, 'venus-trade-unity-bonus-2p', {landing: 'prompt'});
  await expect(page.locator('.con-start__firstact'), 'the corporation\'s first action stands in the start').toBeVisible({timeout: 60_000});
  await settle(page, {timeoutMs: 20_000});
  return {screen: await armWitness(page, 'start-return', look, {settled: true}), keys};
}

/** A takes the first action. The board asks for the city, and the start stands aside for it. */
async function askForTheCity(page: Page, screen: Witness<Look>): Promise<void> {
  expect(await pressUntil(page, 'Enter', async () => await placementState(page) !== 'none', {tries: 4, settleMs: 2_500}),
    `A takes the first action, and the board asks for its city · ${told(await screen.values())}`).toBe(true);
  await screen.waitFor((v) => v.scene === 'aside' && v.placing, {timeoutMs: 20_000, message: 'the start stands aside for the placement'});
}

/**
 * The city goes on the focused cell: one lock and one confirm (`commitFocusedSpace`), and never an arrow or another Enter
 * after it. (`placeTile` would press on if the placement looked unfinished, and with the wheel open those keys would act
 * on the wheel.)
 */
async function placeTheCity(page: Page, screen: Witness<Look>): Promise<void> {
  expect(await commitFocusedSpace(page, 0), `the city goes on the focused cell (a legal one) · ${told(await screen.values())}`).toBe(true);
}

/** The cities on the board before this one: the armed key waits for one MORE, not only for «nothing is being placed». */
async function rememberTheCities(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as {__e2eCitiesBefore?: number}).__e2eCitiesBefore =
      document.querySelectorAll('[data_space_id] .board-space-tile--city').length;
  });
}

/** RT's and LT's windows. (Each reads the page alone: it's sent into the page as text.) */
const WHEELS = [
  {name: 'RT', key: 'Period', opens: () => {
    const start = document.querySelector('.con-start');
    const offered = document.querySelector('.con-cmdbar__cmd[data-cmd="triggerR"]:not(.con-cmdbar__cmd--disabled)');
    const taken = document.querySelector('.con-board--placing, .con-board--locked, .con-quick');
    const before = (window as unknown as {__e2eCitiesBefore?: number}).__e2eCitiesBefore;
    const cities = document.querySelectorAll('[data_space_id] .board-space-tile--city').length;
    return start?.classList.contains('con-start--yielded') === true && offered !== null && taken === null && before !== undefined && cities > before ?
      {offered: (offered.textContent ?? '').trim(), cities, before} : undefined;
  }},
  {name: 'LT', key: 'Comma', opens: () => {
    const start = document.querySelector('.con-start');
    const offered = document.querySelector('.con-cmdbar__cmd[data-cmd="triggerL"]:not(.con-cmdbar__cmd--disabled)');
    const taken = document.querySelector('.con-board--placing, .con-board--locked, .con-quick');
    const before = (window as unknown as {__e2eCitiesBefore?: number}).__e2eCitiesBefore;
    const cities = document.querySelectorAll('[data_space_id] .board-space-tile--city').length;
    return start?.classList.contains('con-start--yielded') === true && offered !== null && taken === null && before !== undefined && cities > before ?
      {offered: (offered.textContent ?? '').trim(), cities, before} : undefined;
  }},
] as const;

test.describe('the start takes the screen back whole (#25)', () => {
  for (const {name, key, opens} of WHEELS) {
    test(`${name}: the wheel opened while the start is away leaves when the start comes back`, async ({page, request}) => {
      test.setTimeout(240_000);
      const {screen, keys} = await standAtTheFirstAction(page, request);
      await askForTheCity(page, screen);

      // THE KEY IS ARMED BEFORE THE CONFIRM: the page sends it in the task where the moment opens.
      await rememberTheCities(page);
      const wheel = await armPressInWindow(page, `wheel-${name}`, key, opens);
      await placeTheCity(page, screen);

      // THE STAND: asked before anything about the fix.
      const met = await wheel.sent({timeoutMs: 30_000,
        message: `THE STAND: the board never offered ${name} with the new city on it while the start was away`});
      await screen.waitFor((v) => v.scene === 'aside' && v.wheel && !v.placing, {timeoutMs: 10_000,
        message: `THE STAND: the page sent ${name} (${JSON.stringify(met)}), and no wheel stood while the start was away`});

      // THE END: wait for the first whole look (on the code before the fix it never comes), then for a quiet screen. Only
      // then is the whole record judged. (A wait that runs out is no verdict by itself: the record says what stood.)
      await expect.poll(async () => firstWhole(await screen.values()) !== undefined, {timeout: 45_000}).toBe(true).catch(() => undefined);
      const quiet = await settle(page, {timeoutMs: 20_000}).then(() => '', (error: Error) => error.message);
      const seen = (await screen.stop()).map((sample) => sample.v);
      const heard = await keys();
      test.info().annotations.push({type: 'heard-keys', description: JSON.stringify({armed: met, heard})});
      // (The whole record, green or red: what each frame was, the start's own classes included. A pass alone says nothing
      // of WHICH frames it judged.)
      test.info().annotations.push({type: 'record', description: told(seen)});
      const stray = driverAfterTheArmed(heard);
      expect(stray, `NOT COUNTED: the page sent its key (${JSON.stringify(met)}), and the record never heard it · ${JSON.stringify(heard)}`).toBeDefined();
      expect(stray, `NOT COUNTED: the driver pressed after the page's own key · ${JSON.stringify(heard)}`).toEqual([]);
      // (The last look is judged at rest: a screen that never got quiet could still change after the record ends.)
      expect(quiet, `NOT COUNTED: the screen had not settled, so its end can't be judged · ${told(seen)}`).toBe('');
      expect(verdictOf(seen), `#25 (${name}, sent over ${JSON.stringify(met)}): what the player is left with · ${told(seen)}`).toBe('whole');
    });
  }

  test('CONTROL — no wheel: the start comes back with its own bar', async ({page, request}) => {
    test.setTimeout(240_000);
    const {screen, keys} = await standAtTheFirstAction(page, request);
    await askForTheCity(page, screen);
    await placeTheCity(page, screen);
    await expect.poll(async () => screen.happenedInOrder((v) => whole(v) ? 'back' : v.scene, ['aside', 'back']),
      {timeout: 60_000, message: 'the start came back with its own bar'}).toBe(true);
    await settle(page, {timeoutMs: 20_000});
    const seen = (await screen.stop()).map((sample) => sample.v);
    expect(seen.some((v) => v.wheel), `nobody opened a wheel, up to the end of the record · ${told(seen)}`).toBe(false);
    expect((await keys()).filter((k) => k.by === 'the page'), 'and the page sent no key of its own').toEqual([]);
  });

  test('CONTROL — the wheel opened OVER the placement stays while the start is away, and B closes it', async ({page, request}) => {
    test.setTimeout(240_000);
    const {screen, keys} = await standAtTheFirstAction(page, request);
    await askForTheCity(page, screen);
    // ONE press of RT: a second one could act on a wheel that is already open. A wheel that doesn't open fails the control by name.
    await press(page, 'Period', 1_500);
    await screen.waitFor((v) => v.scene === 'aside' && v.wheel && v.placing, {timeoutMs: 10_000, message: 'one RT opens the wheel over the placement'});
    // (A notification card takes the first B, so B is pressed until the wheel has gone: never a fixed number of presses.)
    expect(await pressUntilGone(page, 'Escape', '.con-quick', {tries: 4, settleMs: 1_500}), `B closes the wheel · ${told(await screen.values())}`).toBe(true);
    await expect.poll(() => placementState(page), {message: 'the city is still asked'}).not.toBe('none');
    const seen = (await screen.stop()).map((sample) => sample.v);
    // From opening to closing the wheel was never gone: it opened once, and it closed once, by B.
    expect(seen.filter((v, i) => v.wheel !== (i > 0 && seen[i - 1].wheel)).map((v) => v.wheel ? 'opened' : 'closed'),
      `the wheel stood until B · ${told(seen)}`).toEqual(['opened', 'closed']);
    expect(seen.some((v) => v.wheel && (v.scene === 'shown' || v.scene === 'leaving')), `it never stood over the start · ${told(seen)}`).toBe(false);
    expect((await keys()).filter((k) => k.by === 'the page'), 'and the page sent no key of its own').toEqual([]);
  });
});
