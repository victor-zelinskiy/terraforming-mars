/**
 * PILOT-RULE rivals-api, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * Both autopilots play the OTHER humans of a table over the API: a second console at the table is the state that rule
 * avoids, and `console-start-multiplayer` walks only the opening. This spec seats two humans on two consoles of ONE
 * table (`scenario-ares`: blue and red, the action phase, blue first) and plays a round through both: blue buys the
 * Power Plant twice on its own console (its two actions), then red buys it on its own — each while the other console
 * stands open. «Done» is the server's word at every step (each seat's own energy production); both pages end with no
 * page error. (What each console SHOWS of the rival's moves is not asserted here.)
 */
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {bootFixtureSeats, fetchPlayerModel, openConsole, press, settle} from './consoleStart';

type Wire = {thisPlayer: {energyProduction: number}, waitingFor?: {type: string}};
const wireOf = async (request: APIRequestContext, id: string): Promise<Wire> => await fetchPlayerModel(request, id) as unknown as Wire;

/** The Power Plant bought on `page`'s own console: LT, the centre (the standard projects), the cursor onto it, A — until the server has it. */
async function buyPowerPlant(page: Page, request: APIRequestContext, seat: string, who: string): Promise<void> {
  const before = (await wireOf(request, seat)).thisPlayer.energyProduction;
  const focused = () => page.evaluate(() => document.querySelector('.con-stdp__card--focused, .con-stdp__card[data-focused="1"]')?.getAttribute('data-stdp-card') ?? '');
  // The standard projects: LT, then A on the centre — again only while the screen has not opened (act → verify).
  for (let i = 0; i < 3 && await page.locator('.con-stdp').count() === 0; i++) {
    await press(page, 'Comma', 700);
    await expect.poll(() => page.locator('.con-quick').count(), {timeout: 5_000}).toBeGreaterThan(0).catch(() => undefined);
    await press(page, 'Enter', 700);
    await expect.poll(() => page.locator('.con-stdp').count(), {timeout: 8_000}).toBeGreaterThan(0).catch(() => undefined);
  }
  await expect(page.locator('.con-stdp'), `${who}: the standard projects stand on its own console`).toHaveCount(1);
  await settle(page);
  // (A standard project's card is named with its suffix — `Power Plant:SP`.)
  for (let i = 0; i < 12 && await focused() !== 'Power Plant:SP'; i++) {
    await press(page, 'ArrowRight', 300);
  }
  expect(await focused(), `${who}: the cursor stands on the Power Plant`).toBe('Power Plant:SP');
  // A — the project's terminal commit — again only while the server has not reported the production (act → verify).
  for (let i = 0; i < 3 && (await wireOf(request, seat)).thisPlayer.energyProduction === before; i++) {
    await press(page, 'Enter', 600);
    await expect.poll(async () => (await wireOf(request, seat)).thisPlayer.energyProduction, {timeout: 8_000}).toBeGreaterThan(before).catch(() => undefined);
  }
  expect((await wireOf(request, seat)).thisPlayer.energyProduction, `${who}: the server raised the energy production`).toBe(before + 1);
  await settle(page, {timeoutMs: 30_000});
}

test('two humans, two consoles, one table: blue\'s two actions and red\'s, each on its own console beside the other', async ({page, request, context}) => {
  test.setTimeout(420_000);
  const errors: Array<string> = [];
  page.on('pageerror', (e) => errors.push(`blue: ${e.message}`));
  const {playerId: blue, seats} = await bootFixtureSeats(page, request, 'scenario-ares');
  const red = seats[1];
  await settle(page);
  const redPage = await context.newPage();
  redPage.on('pageerror', (e) => errors.push(`red: ${e.message}`));
  await openConsole(redPage, red);
  await settle(redPage, {timeoutMs: 30_000});
  expect((await wireOf(request, blue)).waitingFor?.type, 'the premise: blue is asked its action').toBe('or');
  // WALKS PILOT-RULE rivals-api
  await buyPowerPlant(page, request, blue, 'blue');
  await buyPowerPlant(page, request, blue, 'blue (second action)');
  await expect.poll(async () => (await wireOf(request, red)).waitingFor?.type, {timeout: 30_000, message: 'red\'s turn: the server asks red'}).toBe('or');
  await buyPowerPlant(redPage, request, red, 'red');
  // The round as the server holds it: each seat's own production.
  const [blueSees, redSees] = await Promise.all([wireOf(request, blue), wireOf(request, red)]);
  expect([blueSees.thisPlayer.energyProduction, redSees.thisPlayer.energyProduction].every((n) => n >= 1), 'both seats bought their plant').toBe(true);
  await settle(page, {timeoutMs: 30_000});
  await settle(redPage, {timeoutMs: 30_000});
  expect(errors, 'no page error on either console').toEqual([]);
});
