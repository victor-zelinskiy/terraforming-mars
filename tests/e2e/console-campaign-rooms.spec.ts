import {test, expect} from './consoleTest';
import {cinematicBeat, pressUntil, pressUntilVisible, settle} from './consoleStart';
import {campaignBase, campaignModelAs, createCampaign, launchMission, openMapAs, seedIdentity} from './campaignFixtures';
import {journeyToEndgame, waitWithFrames} from './consoleEndgameHarness';

/**
 * THE CAMPAIGN MAP WHERE NOBODY STOOD — while the server is asked, when it does not answer, of a campaign given up, and inside the finale of a
 * mission just played (the same map, and its carry-over step, hosted by the results). The map of the screens (2026-12-25) counted them among
 * the states no pass had looked at at the couch's size.
 */
test.describe('the campaign map: the states between', () => {
  test.use({viewport: {width: 1920, height: 1080}});

  test('the server is slow, then refuses, then answers: the wait and the refusal are said, and A asks again', async ({page, request}) => {
    test.setTimeout(180_000);
    const {id} = await createCampaign(request);
    // THE SERVER'S MOOD, never a count of requests: the map asks again on its own (the poll's floor, the push channel), and while only the FIRST request
    // was held the second one brought the campaign — the refusal was never on the screen (one flaky run of the suite, 2026-12-26).
    let mood: 'refuses' | 'answers' = 'refuses';
    let speak: () => void = () => undefined;
    const silence = new Promise<void>((resolve) => {
      speak = resolve;
    });
    await page.route(/\/api\/campaign\?/, async (route) => {
      if (route.request().method() !== 'GET' || mood === 'answers') {
        await route.fallback();
        return;
      }
      await silence;
      await route.fulfill({status: 500, contentType: 'text/plain', body: 'the server is busy'});
    });
    await seedIdentity(page, 'Alice');
    await page.goto(`${campaignBase()}/campaign?id=${id}&consoleProfile=tv`);
    await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
    await expect(page.locator('.cmap__load'), 'the wait is said').toBeVisible({timeout: 30_000});
    await settle(page);
    speak();
    await expect(page.locator('.cmap__load--error'), 'the refusal is said, with the way out of it').toBeVisible({timeout: 30_000});
    await cinematicBeat(page, 1_500, 'the refusal at rest — the census reads it before A takes it away');
    mood = 'answers';
    expect(await pressUntilVisible(page, 'Enter', '.cmap__card', {tries: 3, settleMs: 1_500}), 'A asks again, and the map stands').toBe(true);
    await settle(page);
  });

  test('a campaign given up: the map stays its chronicle, and says so', async ({page, request}) => {
    test.setTimeout(120_000);
    const {id} = await createCampaign(request);
    const given = await request.post(`${campaignBase()}/api/campaign?id=${id}&name=Alice`, {data: {action: 'abandon'}});
    expect(given.ok(), await given.text()).toBe(true);
    await openMapAs(page, id, 'Alice');
    await expect(page.locator('.cmap__chip--muted')).toBeVisible({timeout: 30_000});
    await settle(page);
  });

  test('inside the finale of a mission: «Следующая миссия» opens the map in the results, and its carry-over step in the map', async ({page, request}) => {
    test.setTimeout(600_000);
    const {id} = await createCampaign(request, {testMode: true});
    await launchMission(request, id);
    const seats: Array<string> = [];
    for (const name of ['Alice', 'Bruno']) {
      const seat = (await campaignModelAs(request, id, name)).missions[0]?.yourPlayerId;
      expect(seat, `the mission has a seat for ${name}`).toBeTruthy();
      seats.push(seat!);
    }
    await journeyToEndgame(page, request, seats);
    await waitWithFrames(page, async () => (await page.locator('.con-eg__actions').count()) > 0, 200_000, 'the settled results');
    await settle(page);
    expect(await pressUntilVisible(page, 'Enter', '.cmap--embedded', {tries: 3, settleMs: 2_000}), 'the first action opens the map').toBe(true);
    await settle(page);
    // (The mandatory step opens itself where there is something to carry; B is the map's own way back.)
    await expect(page.locator('.cmap--embedded, .con-carry--embedded').first()).toBeVisible();
    expect(await pressUntil(page, 'Escape', async () => await page.locator('.cmap--embedded').count() === 0, {tries: 4, settleMs: 1_200}), 'B walks back to the results').toBe(true);
    await expect(page.locator('.con-eg__actions')).toBeVisible();
    await settle(page);
  });
});
