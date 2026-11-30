// A THROWAWAY PROBE (never committed): does the law judge a press swallowed by the card viewer's open and close flights
// `moving` in a real browser? The page presses A itself, every 60 ms, while the viewer's gate says it is shut.
import {test, expect, Page} from './consoleTest';
import {bootFixture, press, settle} from './consoleStart';

type Echo = {verbAbsorbed: number, verbAbsorbedStill: number, verbAbsorbedUnproven: number};

/** Presses A (Enter) from the page itself while the zoom gate is shut; reports how the law judged each swallowed press. */
async function pressThrough(page: Page, ms: number): Promise<{taken: number, still: number, unproven: number, shutFor: number, samples: number}> {
  return await page.evaluate((limit) => new Promise((resolve) => {
    const w = window as unknown as {__conInputEcho: () => Echo, __conInputAbsorb: (code?: string) => {active: Array<string>}};
    const before = w.__conInputEcho();
    const started = performance.now();
    let last = 0;
    let shut = 0;
    let samples = 0;
    const tick = (): void => {
      const now = performance.now();
      samples++;
      if (w.__conInputAbsorb().active.includes('zoom-flight')) {
        shut++;
        if (now - last > 60) {
          last = now;
          window.dispatchEvent(new KeyboardEvent('keydown', {code: 'Enter', key: 'Enter', bubbles: true, cancelable: true}));
          window.dispatchEvent(new KeyboardEvent('keyup', {code: 'Enter', key: 'Enter', bubbles: true, cancelable: true}));
        }
      }
      if (now - started > limit) {
        const after = w.__conInputEcho();
        resolve({
          taken: after.verbAbsorbed - before.verbAbsorbed, still: after.verbAbsorbedStill - before.verbAbsorbedStill,
          unproven: after.verbAbsorbedUnproven - before.verbAbsorbedUnproven, shutFor: shut, samples,
        });
      } else {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }), ms);
}

test('probe: the open and the close of the card viewer are judged by their own flights', async ({page, request}) => {
  test.setTimeout(240_000);
  await bootFixture(page, request, 'played-table-polish', {query: '&consoleProfile=tv'});
  await settle(page);
  for (let i = 0; i < 3 && await page.locator('.con-played').count() === 0; i++) {
    await press(page, 'KeyX', 1200);
  }
  await settle(page).catch(() => undefined);

  // OPEN: X on the focused card of the table opens the viewer.
  const opening = pressThrough(page, 4_000);
  await page.keyboard.press('KeyX');
  const opened = await opening;
  console.log('ZOOM PROBE open', JSON.stringify(opened));
  await settle(page).catch(() => undefined);
  const viewerOpen = await page.locator('.con-zoom').count();
  console.log('ZOOM PROBE viewer on screen after the open:', viewerOpen);

  // CLOSE: B flies the card home.
  const closing = pressThrough(page, 4_000);
  await page.keyboard.press('Escape');
  const closed = await closing;
  console.log('ZOOM PROBE close', JSON.stringify(closed));
  console.log('ZOOM PROBE viewer on screen after the close:', await page.locator('.con-zoom').count());

  expect(opened.taken + closed.taken, 'the flights took presses at all — otherwise the probe proves nothing').toBeGreaterThan(0);
  expect(opened.still + closed.still, 'none of them judged «nothing moves»').toBe(0);
  expect(opened.unproven + closed.unproven, 'and none of them unread').toBe(0);
});
