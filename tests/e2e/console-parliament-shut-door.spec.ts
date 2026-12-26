import {APIRequestContext, expect, Page, test} from './consoleTest';
import {bootFixtureSeats, fetchPlayerModel, openMandatoryAnnounce, press, settle} from './consoleStart';
import {openHand} from './cardTradeDoor';
import {parliament, passAs, passOnScreen} from './parliamentDrive';
import {restForCensus} from './censusRest';

/*
 * A SITTING THAT HAS PAID, BEHIND A DOOR NOBODY OPENED — on the couch's 4K. The viewer has passed and stands in the hand; the other seat ends
 * the round, and its answer carries the whole sitting: the levy and the payout are in the view, the walk is still ahead. The rail tells the
 * truth at once, in silence (`parliamentController.sittingRewardsLeftBehind`; the bottle holds it over whole games —
 * `replaySittingBehindItsDoor.bottle.ts`), and the sitting still opens and walks to its results: the reward stage says what was paid.
 */
const ROWS = ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat'] as const;
type Wire = {thisPlayer: Record<typeof ROWS[number], number>, game: {parliament?: {phase?: {step: string}}}};

const wireOf = async (request: APIRequestContext, seat: string): Promise<Wire> => await fetchPlayerModel(request, seat) as unknown as Wire;

/** The digits each row of the rail prints: its own text — a chip over them is another element. */
const railOf = (page: Page): Promise<Array<string>> => page.evaluate((rows) => rows.map((row) =>
  [...(document.querySelector(`.con-res__row--${row} .con-res__digits`)?.childNodes ?? [])].filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.nodeValue ?? '').join('').trim()), ROWS);

test.describe('A sitting behind its shut door · tv4k', () => {
  test.use({viewport: {width: 3840, height: 2160}});

  // (A levy, a payout and a production · a levy, a payout, and two questions of the seat's own.)
  for (const {fixture, asks} of [{fixture: 'parliament-budget-vote', asks: false}, {fixture: 'parliament-greens-vote', asks: true}] as const) {
    test(`${fixture}: the round ends under the viewer's own screen — the rail is the server's at once, the hand stays, and the sitting still opens`, async ({page, request}) => {
      test.setTimeout(420_000);
      const {playerId, seats} = await bootFixtureSeats(page, request, fixture, {query: '&consoleProfile=tv'});
      await passOnScreen(page, request, playerId);
      await openHand(page);
      const before = await wireOf(request, playerId);

      await passAs(request, seats[1]);
      await expect.poll(async () => (await wireOf(request, playerId)).game.parliament?.phase !== undefined, {timeout: 60_000, message: 'the sitting stands on the server'}).toBe(true);
      const paid = await wireOf(request, playerId);
      expect(ROWS.map((row) => paid.thisPlayer[row]), 'the sitting moved the viewer\'s stock').not.toEqual(ROWS.map((row) => before.thisPlayer[row]));

      await expect.poll(() => railOf(page), {timeout: 30_000, message: 'the rail reads what the sitting has paid'}).toEqual(ROWS.map((row) => String(paid.thisPlayer[row])));
      await expect(page.locator('.con-hand'), 'the player\'s own screen was taken by nobody').toHaveCount(1);
      await restForCensus(page, 'the hand over a sitting that has paid');

      // The door is still there, and behind it the whole walk: its reward stage tells what the rail has long counted.
      for (let i = 0; i < 4 && await page.locator('.con-hand').count() > 0; i++) {
        await press(page, 'Escape', 900);
      }
      expect(await openMandatoryAnnounce(page), 'the plate opens the sitting').toBe(true);
      const at = () => parliament(page).first().getAttribute('data-sitting-stage');
      // (A stage of a walk is passed by: where the seat is asked it stands, elsewhere a slow page may look a stage later.)
      await expect.poll(at, {timeout: 60_000, message: 'the walk comes to the rewards'}).toMatch(asks ? /^reward$/ : /^(?:reward|renewal|results)$/);
      await restForCensus(page, 'the reward stage of a sitting whose rewards the rail has already counted');
      if (asks) {
        return; // (The seat's own two questions stand in the reward stage: `console-parliament-greens` answers them.)
      }
      await expect.poll(at, {timeout: 120_000, message: 'the walk ends on its results'}).toBe('results');
      await settle(page, {timeoutMs: 20_000});
      expect(await railOf(page), 'nothing was counted twice').toEqual(ROWS.map((row) => String(paid.thisPlayer[row])));
      await restForCensus(page, 'the results');
    });
  }
});
