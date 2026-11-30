import * as fs from 'node:fs';
import * as path from 'node:path';
import {test, expect, Page} from './consoleTest';
import {openConsole, waitStepDealSettled} from './consoleStart';
import {createCampaign, devCommit, launchMission} from './campaignFixtures';
import {readSettled} from './settledRead';

/**
 * THE START's SHELF FITS ITS FRAME, WHATEVER IT HOLDS — the one line under the cards of the start (the piles, the
 * campaign's tenders, the corporations and the projects carried over). On a 1280-wide screen — the Steam Deck — five
 * tenders and two corporations ran 99px past it (the last corporation off the screen's edge), and a full shelf 390px.
 *
 * On every screen, with a usual shelf and a full one:
 *  · no block and no card ends past the shelf's own edge, and no card past its own block's;
 *  · a fanned card still shows a strip of itself, every card of a block is the same size (a card is a flight's measured
 *    place — it is the slot that yields, never the card), and the three piles still say what they hold;
 *  · a wide shelf is untouched: its title stands, no card is fanned.
 *
 * Screenshots → `screenshots/start-dock-fit/`.
 */
const OUT = path.resolve('screenshots', 'start-dock-fit');
const EXPANSIONS = {
  corpera: true, promo: false, venus: false, colonies: false, prelude: true,
  prelude2: false, turmoil: false, community: false, ares: false, moon: false,
  pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
};
const PRESETS = [
  {id: 'hd', wide: false, viewport: {width: 1280, height: 720}, query: ''},
  {id: 'deck', wide: false, viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'},
  {id: 'fhd', wide: true, viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'},
  {id: 'tv4k', wide: true, viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
] as const;
const SHELVES = [
  {id: 'usual', blocks: 2, carried: [] as Array<string>,
    tenders: ['openCall', 'preludeReview', 'restructuring', 'researchSubsidy', 'targetedRequest']},
  {id: 'full', blocks: 3, carried: ['Ants', 'Birds'],
    tenders: ['openCall', 'preludeReview', 'restructuring', 'researchSubsidy', 'targetedRequest', 'broadPortfolio']},
] as const;

type Shelf = {
  rem: number, title: boolean, labels: number,
  /** The shelf's right edge, and how far past it the furthest block or card ends. */
  past: number,
  blocks: Array<{
    /** How far past its own block the furthest card ends. */
    past: number,
    /** The widths of its cards (one, when they are all the same) and the narrowest strip a fanned card shows. */
    widths: Array<number>, strip: number, cards: number,
  }>,
};

function shelf(page: Page): Promise<Shelf> {
  return readSettled(page, () => page.evaluate(() => {
    const dock = document.querySelector('.con-startdock')!;
    const right = dock.getBoundingClientRect().right;
    const seen = (el: Element) => el.getBoundingClientRect().width > 0;
    const kids = Array.from(dock.children).filter((el) => !el.classList.contains('con-startdock__plate') && seen(el));
    const cardsOf = (el: Element) => Array.from(el.querySelectorAll('.con-startdock__legacy-card, .con-tmini')).map((c) => c.getBoundingClientRect());
    return {
      rem: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
      title: kids.some((el) => el.classList.contains('con-startdock__title')),
      labels: Array.from(dock.querySelectorAll('.con-startdock__label')).filter(seen).length,
      past: Math.round(Math.max(...kids.map((el) => el.getBoundingClientRect().right), ...cardsOf(dock).map((r) => r.right)) - right),
      blocks: kids.filter((el) => el.classList.contains('con-startdock__legacy')).map((el) => {
        const cards = cardsOf(el);
        return {
          cards: cards.length,
          past: Math.round(Math.max(...cards.map((r) => r.right)) - el.getBoundingClientRect().right),
          widths: [...new Set(cards.map((r) => Math.round(r.width)))],
          strip: Math.round(Math.min(...cards.slice(1).map((r, i) => r.left - cards[i].left))),
        };
      }),
    };
  }));
}

for (const preset of PRESETS) {
  for (const held of SHELVES) {
    test.describe(`the start's shelf fits · ${preset.id} · ${held.id}`, () => {
      test.use({viewport: preset.viewport});

      test(`nothing on it ends past its frame (${preset.id}, ${held.id})`, async ({page, request}) => {
        test.setTimeout(300_000);
        const {id} = await createCampaign(request, {testMode: false, expansions: EXPANSIONS}, {rewardMode: 'tenders', missionCount: 3});
        await launchMission(request, id);
        await devCommit(request, id, [0, 1], {lineages: {0: ['Ecoline'], 1: ['Helion']}, tenders: {0: [...held.tenders]}});
        await launchMission(request, id);
        await devCommit(request, id, [0, 1], {
          lineages: {0: ['Ecoline', 'Mining Guild'], 1: ['Helion', 'Saturn Systems']},
          tenders: {1: ['gamblePreludes']},
          ...(held.carried.length > 0 ? {carryover: {0: [...held.carried]}} : {}),
        });
        const {yourPlayerId} = await launchMission(request, id);
        expect(yourPlayerId).toBeTruthy();
        await openConsole(page, yourPlayerId!, preset.query);
        await page.waitForSelector('.con-start__frame', {timeout: 90_000});
        await waitStepDealSettled(page);
        await page.locator('[data-tender-dock]').waitFor({state: 'visible', timeout: 30_000});

        const s = await shelf(page);
        fs.mkdirSync(OUT, {recursive: true});
        await page.screenshot({path: path.join(OUT, `${preset.id}-${held.id}.png`)});
        expect(s.blocks.map((block) => block.cards), 'the shelf holds what this case is about')
          .toEqual([held.tenders.length, 2, ...(held.blocks === 3 ? [held.carried.length] : [])]);
        expect(s.past, 'nothing ends past the shelf').toBeLessThanOrEqual(0);
        for (const block of s.blocks) {
          expect(block.past, 'no card ends past its own block').toBeLessThanOrEqual(0);
          expect(block.widths, 'every card of a block is whole: one size').toHaveLength(1);
          expect(block.strip, 'a fanned card still shows itself (a rem of it)').toBeGreaterThanOrEqual(Math.round(s.rem));
        }
        expect(s.labels, 'each pile says what it holds').toBe(3);
        if (preset.wide) {
          expect(s.title, 'a wide shelf is untouched: its title stands').toBe(true);
          for (const block of s.blocks) {
            expect(block.strip, 'and no card is fanned').toBeGreaterThan(block.widths[0]);
          }
        }
      });
    });
  }
}
