import {test, expect, Page, APIRequestContext} from './consoleTest';
import {bootFixture, cinematicBeat, fetchPlayerModel, press, pressUntil, settle} from './consoleStart';
import {auditLayout} from './layoutAudit';

/**
 * SUPERCAPACITORS — «converting energy to heat during production is optional»: the one question the production phase itself asks. A player
 * who holds the card meets it every generation, and no 4K screen had ever shown it (2026-12-25).
 *
 *  · A — five units: a dial that opens at all of them, both sides of the exchange stated `now → after`, the server doing what it said;
 *  · B — one unit: two plates instead of a dial, and the one that keeps the energy keeps it.
 */
const QUERY = '&consoleProfile=tv';
const DIAL = '.con-convert__dial';
const PLATES = '.con-convert__choices';

test.use({viewport: {width: 1920, height: 1080}});

type Stocks = {energy: number, heat: number};
async function stocksOf(request: APIRequestContext, playerId: string): Promise<Stocks> {
  const {thisPlayer} = await fetchPlayerModel(request, playerId) as unknown as {thisPlayer: Stocks};
  return {energy: thisPlayer.energy, heat: thisPlayer.heat};
}
const asked = async (request: APIRequestContext, playerId: string): Promise<string | undefined> => (await fetchPlayerModel(request, playerId)).waitingFor?.type;

/** The pad's PASS (hold LT, one step down, release, A on its plate) — and the question of the phase it ends in. */
async function passIntoTheQuestion(page: Page, request: APIRequestContext, playerId: string, stands: string): Promise<void> {
  await settle(page);
  await page.keyboard.down('Comma');
  await cinematicBeat(page, 550, 'the held LT opens the basic wheel (its own entrance)');
  await page.keyboard.press('ArrowDown');
  await cinematicBeat(page, 450, 'the slot step reads before the release');
  await page.keyboard.up('Comma');
  await expect(page.locator('.con-confirm'), 'the pass asks on its plate').toBeVisible({timeout: 10_000});
  await press(page, 'Enter', 400);
  await expect.poll(() => asked(request, playerId), {message: 'the phase asks how much energy turns to heat', timeout: 30_000}).toBe('amount');
  expect(await pressUntil(page, 'Enter', async () => await page.locator(stands).count() > 0), `the question stands (${stands})`).toBe(true);
  await settle(page);
}

/** The surface keeps the couch's laws: no word cut, covered or out of its place. */
async function expectClean(page: Page, what: string): Promise<void> {
  const own = (await auditLayout(page, what)).findings.filter((finding) => /con-(?:convert|task|cost-op|amount)/.test(finding.cls));
  expect(own.map((finding) => `${finding.cls} · ${finding.detail.slice(0, 120)}`), what).toEqual([]);
}

test.describe('Supercapacitors — the production phase asks how much energy turns to heat', () => {
  test('A · five units are a dial: it opens at all of them, says both sides, and the server does what it said', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'supercapacitors', {query: QUERY});
    const before = await stocksOf(request, id);
    expect(before, 'the table').toEqual({energy: 5, heat: 2});
    await passIntoTheQuestion(page, request, id, DIAL);
    const value = page.locator('.con-convert__value');
    await expect(value, 'it opens at everything the player holds').toHaveText('5');
    await expect(page.locator('.con-convert__of')).toHaveText('/ 5');
    await expectClean(page, 'the dial at its most');
    await press(page, 'KeyQ', 400);
    await press(page, 'KeyQ', 400);
    await expect(value, 'LB takes one off').toHaveText('3');
    await expect(page.locator('.con-convert')).toContainText(/5\s*→\s*2/);
    await expect(page.locator('.con-convert')).toContainText(/2\s*→\s*5/);
    await expectClean(page, 'the dial in the middle');
    await press(page, 'Enter', 600);
    await expect.poll(() => asked(request, id), {message: 'the phase goes on', timeout: 30_000}).not.toBe('amount');
    expect(await stocksOf(request, id), 'three turned to heat, two stayed').toEqual({energy: 2, heat: 5});
  });

  test('B · one unit is two plates: the one that keeps the energy keeps it', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'supercapacitors-one', {query: QUERY});
    await passIntoTheQuestion(page, request, id, PLATES);
    await expect(page.locator(DIAL), 'no dial for a single unit').toHaveCount(0);
    await expectClean(page, 'the two plates');
    await press(page, 'ArrowUp', 400);
    await expect(page.locator('.con-task__option--skip')).toHaveClass(/con-task__option--focused/);
    await expectClean(page, 'the plate that keeps the energy');
    await press(page, 'Enter', 600);
    await expect.poll(() => asked(request, id), {message: 'the phase goes on', timeout: 30_000}).not.toBe('amount');
    expect(await stocksOf(request, id), 'nothing turned').toEqual({energy: 1, heat: 2});
  });
});
