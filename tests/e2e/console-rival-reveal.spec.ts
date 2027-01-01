import {test, expect} from './consoleTest';
import {bootFixtureSeats, cinematicBeat, fetchPlayerModel, pressUntil, sendPlayerInput, settle} from './consoleStart';

/**
 * A CARD ANOTHER SEAT TURNED OVER. «Search For Life» reveals the deck's top card to the whole table; the viewer hears of it by a notice that
 * carries the card, and holding X opens the reveal itself: whose, off what, what became of it. The road is the product's and no scenario had ever
 * walked it — fourteen states of the two surfaces stood on no screen (2026-12-25).
 */
test.describe('a rival turns a card over', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('the notice names the card and whose it is; held X opens the reveal, B leaves it', async ({page, request}) => {
    test.setTimeout(240_000);
    const {seats} = await bootFixtureSeats(page, request, 'rival-search-for-life', {query: '&consoleProfile=tv'});
    const rival = seats[1];
    await settle(page);
    const menu = ((await fetchPlayerModel(request, rival)).waitingFor?.options ?? []) as Array<{type: string, cards?: Array<{name: string}>}>;
    const at = menu.findIndex((option) => option.type === 'card' && (option.cards ?? []).some((card) => card.name === 'Search For Life'));
    expect(at, 'the rival is offered its card action').toBeGreaterThanOrEqual(0);
    await sendPlayerInput(request, rival, {type: 'or', index: at, response: {type: 'card', cards: ['Search For Life']}});

    const notice = page.locator('.con-notif').filter({has: page.locator('.con-notif__revealline')});
    await expect(notice, 'the notice of a revealed card').toBeVisible({timeout: 30_000});
    await expect(notice).toContainText('Тихоходки');
    await cinematicBeat(page, 1_500, 'the notice stands as the player reads it — no screen of the census had ever rested on one');
    const reveal = page.locator('.con-reveal__meta');
    // (The notice's detail is a HOLD of X, printed on the card: a tap is the surface's own inspect verb.)
    await page.keyboard.down('KeyX');
    await expect(reveal, 'held X opens the reveal').toHaveCount(1, {timeout: 10_000});
    await page.keyboard.up('KeyX');
    await settle(page);
    await expect(page.locator('.con-reveal__title')).not.toHaveText('');
    await expect(page.locator('.con-reveal__head').getByText('Открытые карты', {exact: true}), 'the head says it once').toHaveCount(1);
    await expect(reveal.locator('.con-task__opt-player'), 'whose card it is').toHaveCount(1);
    await expect(page.locator('.con-reveal__strip .con-cards__slot')).toHaveCount(1);
    expect(await pressUntil(page, 'Escape', async () => await reveal.count() === 0, {tries: 2, settleMs: 2_000}), 'B leaves it').toBe(true);
    await settle(page);
  });
});
