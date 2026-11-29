import {EXPECTS_UNTOLD, test} from './consoleTest';
import {emptyStoryCount, StoryCount, storyLine, storyTail} from '../../src/common/diagnostics/stories';

/*
 * THE STORY GUARD's OWN CONTROLS (FREEZE ZERO, stage 8 — `tests/e2e/consoleTest.ts` `storyGuard`, its verdict
 * `tests/testing/storyTally.ts` `storyGuardVerdict`). A guard that finds nothing proves nothing: each control below
 * plants ONE way a promise to the player goes unaccounted, on a page with no product at all (`about:blank`): the line on
 * the page's console, or a stand-in for the book at `window.__conStories` — the very probe the guard reads on a console
 * page. A control marked `test.fail()` MUST come out red by the guard's own teardown (Playwright then reports it as
 * the expected failure); one that comes out green there is the guard gone blind. The green controls hold its other side:
 * a page that kept every promise, a declared untold, a story that ends inside the settle — never a red.
 */
type Book = {tally: Record<string, StoryCount>, open: Record<string, number>, world: {layout: boolean}};
const count = (over: Partial<StoryCount>): StoryCount => ({...emptyStoryCount(), ...over});
const book = (tally: Record<string, StoryCount>, open: Record<string, number> = {}): Book => ({tally, open, world: {layout: true}});
const UNTOLD = `[story] ${storyLine('token:guard-control', 'mismatch', 'ticked', 'planted by the story guard\'s own control')}`;
const NET = '[wait-graph] ceiling guard:control (the guard\'s own control) — «a planted end» did not come in 900 ms — the wait ended on its ceiling' +
  storyTail('token:guard-control', 'ceiling', 'ticked');

test.describe('the story guard — its own controls (a guard that finds nothing proves nothing)', () => {
  test('a page that promised nothing and said nothing is green', async ({page}) => {
    await page.goto('about:blank');
  });

  test('an UNTOLD story on a painted page nobody declared turns the test red — the book\'s own line', async ({page}) => {
    test.fail(true, 'the story guard refuses an undeclared untold line');
    await page.evaluate((line) => console.warn(line), UNTOLD);
  });

  test('an UNTOLD story said by a NET\'s line (the story\'s tail) turns the test red the same way', async ({page}) => {
    test.fail(true, 'a net\'s line that names the story it cut is that story\'s untold');
    await page.evaluate((line) => console.warn(line), NET);
  });

  test('…and the same untold DECLARED by the spec whose subject it is stays green', async ({page}) => {
    test.info().annotations.push({type: EXPECTS_UNTOLD, description: 'token:guard-control/mismatch — the control plants it on purpose'});
    await page.evaluate((line) => console.warn(line), UNTOLD);
  });

  test('a declaration that names no story class turns the test red — never a quiet pass', async ({page}) => {
    test.fail(true, 'a declaration outside the closed vocabulary is refused');
    // NOTHING is planted beside it — no line, no book: the refused declaration is the only thing that can make this red.
    test.info().annotations.push({type: EXPECTS_UNTOLD, description: 'token:guard-control/slow — «slow» is no reason of the closed list'});
    await page.goto('about:blank');
  });

  test('a book that does NOT BALANCE turns the test red', async ({page}) => {
    test.fail(true, 'opened 2, ended 1, open 0 — a story ended nowhere');
    await page.evaluate((snapshot) => {
      (window as unknown as {__conStories?: () => unknown}).__conStories = () => snapshot;
    }, book({'token:guard-control': count({opened: 2, told: {touchdown: 1}})}));
  });

  test('an untold the book COUNTED and no line SAID turns the test red — the silent untold', async ({page}) => {
    test.fail(true, 'a net that ended a story and swallowed its tail');
    await page.evaluate((snapshot) => {
      (window as unknown as {__conStories?: () => unknown}).__conStories = () => snapshot;
    }, book({'token:guard-control': count({opened: 1, untold: {'ceiling@painted': 1}})}));
  });

  test('a story that ENDS INSIDE THE SETTLE is waited for, on the book\'s state — green', async ({page}) => {
    // (The stand-in ends its story on the PAGE's clock a second and a half after the test's last step.)
    await page.evaluate(([open, told]) => {
      const at = performance.now() + 1_500;
      (window as unknown as {__conStories?: () => unknown}).__conStories = () => (performance.now() < at ? open : told);
    }, [book({'token:guard-control': count({opened: 1})}, {'token:guard-control': 1}), book({'token:guard-control': count({opened: 1, told: {touchdown: 1}})})]);
  });

  test('a story its BOOK ALREADY NAMED «never ended» is not waited for — the settle ends on the book\'s word, and the test is red', async ({page}) => {
    test.fail(true, 'the book named it: there is nothing more to wait for, and it is still open');
    await page.evaluate((snapshot) => {
      (window as unknown as {__conStories?: () => unknown}).__conStories = () => snapshot;
    }, {...book({'token:guard-control': count({opened: 1})}, {'token:guard-control': 1}), named: {'token:guard-control': 1}});
  });

  test('a story STILL OPEN when the settle is over turns the test red', async ({page}) => {
    test.fail(true, 'a promise nobody kept or named at the end of the test');
    await page.evaluate((snapshot) => {
      (window as unknown as {__conStories?: () => unknown}).__conStories = () => snapshot;
    }, book({'token:guard-control': count({opened: 1})}, {'token:guard-control': 1}));
  });

  test('a measured story booked BLIND on a page that has layout turns the test red — only the bottle is blind', async ({page}) => {
    test.fail(true, 'a browser page that says it has no layout hides every untold of a measured class');
    await page.evaluate((snapshot) => {
      (window as unknown as {__conStories?: () => unknown}).__conStories = () => snapshot;
    }, book({'token:guard-control': count({opened: 1, blind: 1})}));
  });
});
