import {Page} from './consoleTest';
import {cinematicBeat, press, settle} from './consoleStart';
import {nextPress, Scene} from './noveltyWalkPlan';
import {GLYPH_SETS} from '../../src/client/gamepad/glyphSets';

/*
 * THE WALK THAT LOOKS ROUND — a hand that has never seen this console: on every screen it presses what it has not pressed on such a
 * screen yet (what the command bar offers, then the arrows, then a step in, and back when all of it is known), and it STANDS STILL
 * where the page draws a state of the console it has not stood on. The census reads what stands still; the players' roads the suite
 * walks press on, and a thousand states were drawn by nobody's look (2026-12-25: a card marked for the purchase, a refused row under
 * the cursor, a filter that leaves nothing).
 *
 * Read off the page's own hooks: the bar's `data-cmd` / `data-cmd-label` (what is offered, by its control), the crumb and the bar's
 * context (what KIND of screen it is — its numbers and names are the table's). The memory outlives a table: the next one is pressed
 * where the last was not. It judges nothing.
 */
export type WalkMemory = {stood: Set<string>, pressed: Map<string, number>};
export function walkMemory(): WalkMemory {
  return {stood: new Set(), pressed: new Map()};
}

/** The scene now — or the next page's, where the last press left this one (a map's way to its mission, a menu's to a room). */
async function sceneOf(page: Page): Promise<Scene> {
  try {
    return await readScene(page);
  } catch (error) {
    if (!/Execution context was destroyed|navigation/i.test(String(error))) {
      throw error;
    }
    await page.waitForLoadState('load', {timeout: 30_000});
    return readScene(page);
  }
}

/** The control a drawn badge names: the pages of the suite wear the first set. */
const CONTROL_OF: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(GLYPH_SETS.xbox).map(([control, {label}]) => [label, control]));

function readScene(page: Page): Promise<Scene> {
  return page.evaluate((controlOf) => {
    const word = (selector: string): string => (document.querySelector(selector)?.textContent ?? '').replace(/[\d\s]+/g, ' ').trim();
    const drawn = (el: Element): boolean => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && el.checkVisibility({visibilityProperty: true, opacityProperty: true});
    };
    const states = new Set<string>();
    for (const el of Array.from(document.body.querySelectorAll('[class]'))) {
      const own = Array.from(el.classList).filter((name) => /^(?:con|cm|cleg|ccard)[a-z0-9-]*(?:__|--)/.test(name));
      if (own.length > 0 && drawn(el)) {
        own.forEach((name) => states.add(name));
      }
    }
    // (A dialog over the screen — the card viewer — is a screen of its own: the verbs are ITS, the bar under it answers nobody.)
    const dialog = Array.from(document.querySelectorAll('dialog[open]')).pop();
    const verbs = dialog === undefined ? '.con-cmdbar__cmd[data-cmd]:not(.con-cmdbar__cmd--disabled)' : '[data-cmd]';
    // (…and most of the viewer's verbs name themselves by their BADGE alone: the source behind L3, the discard pile behind R3, the pages behind
    //  the bumpers. A hand that read the hooks only never opened them — the census stood on none of the three.)
    const badges = Array.from(dialog?.querySelectorAll('.con-zoom__cmd .gp-glyph, .con-zoom__swap .gp-glyph') ?? [])
      .map((el) => ({control: controlOf[(el.textContent ?? '').trim()] ?? '', label: `${el.textContent} ${((el.parentElement?.querySelector('.con-zoom__swap-label') ?? el.parentElement)?.textContent ?? '').replace(/[\d\s/]+/g, ' ')}`.trim()}));
    return {
      kind: [word('.con-wshead__root'), word('.con-wshead__step'), word('.con-cmdbar__context'), ...(dialog === undefined ? [] : [dialog.classList[0]])].join(' › '),
      offers: Array.from((dialog ?? document).querySelectorAll(verbs))
        .map((el) => ({control: el.getAttribute('data-cmd') ?? '', label: el.getAttribute('data-cmd-label') ?? ''})).concat(badges),
      states: Array.from(states),
    };
  }, CONTROL_OF);
}

/**
 * A DOSSIER THAT GOES ON UNDER THE FOLD IS READ TO ITS END. A player turns it with the stick, and the keyboard has none: the lower half of every
 * overflowing panel stood on no pass's screen. The panel is moved as the stick moves it (`stickScrollBy`), looked at, and led back.
 */
async function readUnderTheFold(page: Page, what: string): Promise<void> {
  const panel = page.locator('.con-inspector--more').first();
  await panel.evaluate((el) => el.scrollBy({top: el.scrollHeight, behavior: 'auto'}), undefined, {timeout: 3_000}).catch(() => undefined);
  await settle(page, {timeoutMs: 8_000}).catch(() => undefined);
  await cinematicBeat(page, 1_500, `${what}: the dossier under its fold — the census reads a screen at rest`);
  await page.locator('.con-inspector--scrolled').first().evaluate((el) => el.scrollTo({top: 0, behavior: 'auto'}), undefined, {timeout: 3_000}).catch(() => undefined);
}

/** Walk for `ms` (a table's share of the runner), standing still wherever the page draws something new. */
export async function noveltyWalk(page: Page, memory: WalkMemory, what: string, ms: number): Promise<{presses: number, looks: number}> {
  const end = Date.now() + ms;
  let presses = 0;
  let looks = 0;
  let turned = false;
  while (Date.now() < end) {
    let scene = await sceneOf(page);
    if (!turned && scene.states.includes('con-inspector--more')) {
      turned = true; // (once a table: the next one has a dossier of its own)
      await readUnderTheFold(page, what);
      looks++;
    }
    if (scene.states.some((state) => !memory.stood.has(state))) {
      await settle(page, {timeoutMs: 8_000}).catch(() => undefined);
      await cinematicBeat(page, 1_500, `${what}: a state nobody has stood on — the census reads a screen at rest`);
      looks++;
      scene = await sceneOf(page);
      scene.states.forEach((state) => memory.stood.add(state));
    }
    const next = nextPress(scene, memory.pressed);
    memory.pressed.set(next.id, (memory.pressed.get(next.id) ?? 0) + 1);
    await press(page, next.key, 450, {absorbed: 'allow'});
    presses++;
  }
  return {presses, looks};
}
