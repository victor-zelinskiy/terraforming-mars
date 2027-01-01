import * as fs from 'node:fs';
import * as path from 'node:path';
import {test, expect, Page} from './consoleTest';
import {bootFixtureSeats, fetchPlayerModel, pressUntil, pressUntilVisible, sendPlayerInput, settle} from './consoleStart';
import {readSettled} from './settledRead';

/**
 * A RIVAL'S TRADE ASKS THE PLAYER INSIDE THEIR OPENING (#580). The rival moves first, the player's opening stands and waits for its turn; the rival trades
 * with Pluto, where the player has a settlement: «draw 1, then discard 1» — the player's, now, whoever's turn it is. The colonies come up OVER the opening,
 * and it kept its picture above theirs and the pad with it: the discard could not be answered, and the table waited for the player until a reload.
 *
 * In a real browser, on the couch's 4K: the opening steps aside for the colony, every press is the question's, and the opening stands again after it.
 * Evidence → screenshots/opening-under-colonies/.
 */
const OUT = path.resolve('screenshots', 'opening-under-colonies');

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT, {recursive: true});
  await page.screenshot({path: path.join(OUT, `${name}.png`)});
}

test.use({viewport: {width: 3840, height: 2160}, deviceScaleFactor: 1});

test('a rival trades with Pluto under the opening: the colony is seen, the discard is answered, and the opening stands again', async ({page, request}) => {
  test.setTimeout(300_000);
  const {seats: [viewer, rival]} = await bootFixtureSeats(page, request, 'venus-trade-unity-bonus-2p', {
    landing: 'prompt', query: '&consoleProfile=tv',
    arrange: (game) => {
      const {players, colonies} = game as unknown as {players: Array<{id: string, megaCredits: number}>, colonies: Array<{name: string, trackPosition: number}>};
      game.activePlayer = players[1].id;
      players[1].megaCredits = 60;
      Object.assign(colonies[0], {name: 'Pluto', trackPosition: 2}); // (the player's own settlement stands on it)
    },
  });
  const start = page.locator('.con-start');
  const colonies = page.locator('.con-colonies');
  const asked = async () => (await fetchPlayerModel(request, viewer) as {waitingFor?: {type?: string}}).waitingFor?.type;
  await expect(start, 'the player\'s opening stands').toBeVisible({timeout: 60_000});
  await settle(page, {timeoutMs: 20_000});
  await expect(start, '…and it is on the screen').not.toHaveClass(/con-start--yielded/);
  expect(await asked(), 'the move is the rival\'s').toBeUndefined();
  await shoot(page, '0-opening');

  await sendPlayerInput(request, rival, {type: 'or', index: 1, response: {type: 'and', responses: [
    {type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', colonyName: 'Pluto'},
  ]}} as Parameters<typeof sendPlayerInput>[2]);
  await expect.poll(asked, {timeout: 20_000, message: 'the discard is the player\'s'}).toBe('card');
  // The question of a rival's trade is ANNOUNCED over the opening: its plate stands clear of the opening's own line, and A opens it.
  const plate = page.locator('.con-mandatory');
  await expect(plate, 'the plate names it').toBeVisible({timeout: 30_000});
  const apart = await readSettled(page, () => page.evaluate(() => {
    const words = Array.from(document.querySelectorAll('.con-start .con-wshead__step')).map((el) => el.getBoundingClientRect().right);
    return Math.round((document.querySelector('.con-mandatory')?.getBoundingClientRect().left ?? 0) - Math.max(...words));
  }));
  expect(apart, 'the plate covers no word of the crumb').toBeGreaterThan(0);
  await shoot(page, '1-plate-over-the-opening');
  expect(await pressUntilVisible(page, 'Enter', '.con-colonies', {tries: 4, settleMs: 2_500}), 'A brings the colony up').toBe(true);
  await expect(start, 'the opening steps aside for it').toHaveClass(/con-start--yielded/, {timeout: 20_000});
  await settle(page, {timeoutMs: 20_000});
  await shoot(page, '2-colony-over-the-opening');

  // A opens, A takes the card, A opens the hand, A throws one away — every press the question's.
  expect(await pressUntil(page, 'Enter', async () => await asked() !== 'card', {tries: 10, settleMs: 2_500}), 'the discard is answered').toBe(true);
  await expect(colonies, 'the colony leaves').toHaveCount(0, {timeout: 30_000});
  await expect(start, 'the opening stands again').not.toHaveClass(/con-start--yielded/, {timeout: 30_000});
  await settle(page, {timeoutMs: 20_000});
  await shoot(page, '3-opening-again');
});
