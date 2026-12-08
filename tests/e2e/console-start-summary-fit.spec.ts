import {test, expect, Page} from './consoleTest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {fillPicks, press, settle, submitSummary, summaryVisible, walkToSummary} from './consoleStart';
import {readSettled} from './settledRead';
import {armWitness} from './witness';

/**
 * THE SUMMARY FITS — AT EVERY COUNT, and the convoy that fills it never
 * degrades.
 *
 * Two shipped bugs this pins down:
 *  1. the fit was an ANALYTIC model of a layout it did not fully know (the
 *     counts shelf, paddings), so at SOME counts (6 bought projects) it
 *     guessed one row too optimistically and the pane grew a SCROLLBAR —
 *     while 12 projects, needing a smaller zoom anyway, fit fine;
 *  2. the projects → summary convoy read its destination tiles ONCE, so a
 *     big batch's later tiles (still laying out) had no target and silently
 *     degraded to «the card just appears» — the physicality was lost exactly
 *     when there was the most of it to enjoy.
 *
 * Runs the counts that used to break, on the two profiles that matter.
 */

const OUT_DIR = path.resolve('screenshots', 'summary-fit');

function newGameConfig() {
  return {
    players: [{name: 'FitTester', color: 'red', beginner: false, handicap: 0, first: true}],
    expansions: {
      corpera: true, promo: false, venus: false, colonies: false,
      prelude: true, prelude2: false, turmoil: false, community: false,
      ares: false, moon: false, pathfinders: false, ceo: false,
      starwars: false, underworld: false, deltaProject: false,
    },
    board: 'tharsis', seed: 0.42, randomFirstPlayer: false, clonedGamedId: undefined,
    undoOption: false, showTimers: false, fastModeOption: false, showOtherPlayersVP: false,
    // testMode deals a big buy pool (20 projects) so the 12-card case exists.
    testMode: true, aresExtremeVariant: false, politicalAgendasExtension: 'Standard',
    solarPhaseOption: false, removeNegativeGlobalEventsOption: false, modularMA: false,
    draftVariant: false, initialDraft: false, preludeDraftVariant: false, ceosDraftVariant: false,
    startingCorporations: 2, shuffleMapOption: false, randomMA: 'No randomization', includeFanMA: false,
    soloTR: false, customCorporationsList: [], bannedCards: [], includedCards: [], customColoniesList: [],
    customPreludes: [], requiresMoonTrackCompletion: false, requiresVenusTrackCompletion: false,
    moonStandardProjectVariant: false, moonStandardProjectVariant1: false, altVenusBoard: false,
    escapeVelocity: undefined, twoCorpsVariant: false, customCeos: [], startingCeos: 3, startingPreludes: 4,
    automa: {difficulty: 'normal'},
  };
}

async function shoot(page: Page, name: string): Promise<void> {
  fs.mkdirSync(OUT_DIR, {recursive: true});
  await page.screenshot({path: path.join(OUT_DIR, `${name}.png`)});
}

/** The pane's own overflow — a console-native scrollbar is a BUG. */
async function summaryOverflow(page: Page): Promise<{v: number, h: number, zoom: string}> {
  return page.evaluate(() => {
    const pane = document.querySelector<HTMLElement>('.con-start > .con-start__frame .con-start__summary');
    const col = pane?.querySelector<HTMLElement>('.con-start__summary-cards');
    return {
      v: pane === null || pane === undefined ? -1 : pane.scrollHeight - pane.clientHeight,
      h: col === null || col === undefined ? -1 : col.scrollWidth - col.clientWidth,
      zoom: pane?.style.getPropertyValue('--con-start-mini-zoom') ?? '',
    };
  });
}

const CASES = [
  {tag: 'fhd-6', width: 1920, height: 1080, buy: 6},
  {tag: 'fhd-12', width: 1920, height: 1080, buy: 12},
  {tag: 'tv4k-9', width: 3840, height: 2160, buy: 9},
] as const;

for (const c of CASES) {
  test.describe(`start summary fit · ${c.tag}`, () => {
    test.use({viewport: {width: c.width, height: c.height}, screen: {width: c.width, height: c.height}});

    test(`${c.buy} bought projects: no scroll, every card flies`, async ({page, request}) => {
      test.setTimeout(300_000);
      const created = await request.post('/api/creategame', {data: newGameConfig()});
      expect(created.ok(), `create-game failed: ${created.status()}`).toBeTruthy();
      const model = await created.json() as {players: Array<{id: string}>};
      await page.goto(`/player?id=${model.players[0].id}&console=1`);
      await page.waitForSelector('.con-start__frame', {timeout: 45_000});
      await page.waitForSelector('.con-load', {state: 'detached'}).catch(() => {});

      // A RECORDED witness of the projects → summary convoy (FLAKE ZERO — `armWitness`): how many cards were AIRBORNE
      // (a proxy) at once, against how many were bought. «Together» is a coexistence claim, so the record is `settled`
      // — the state a task leaves, the one a frame paints.
      const convoy = await armWitness(page, 'summary-fit-convoy', () =>
        document.querySelectorAll('.con-startdock-layer .con-startdock-proxy').length, {settled: true});

      await walkToSummary(page, {
        onStep: async (p, kind) => {
          if (kind === 'corporation') {
            await press(p, 'Enter', 600);
          } else if (kind === 'prelude') {
            await fillPicks(p, 2);
          } else if (kind === 'project') {
            const picked = await fillPicks(p, c.buy, 40);
            expect(picked.length, 'the buy step offered enough cards').toBe(c.buy);
          }
        },
      });
      expect(await summaryVisible(page)).toBeTruthy();
      // The convoy lands + the fit settles — the END state (every bought card on the summary, none held under a proxy,
      // nothing airborne; bounded as the old pause and the closing assertions bounded it together), then the screen at
      // REST — never a fixed pause.
      await expect.poll(() => page.evaluate(() => ({
        minis: document.querySelectorAll('.con-start__summary .con-start__minirow--wrap .con-start__mini').length,
        held: document.querySelectorAll('.con-start__summary .con-deal-hold').length,
        airborne: document.querySelectorAll('.con-startdock-layer .con-startdock-proxy').length,
      })), {message: 'the convoy came to rest on the summary', timeout: 7_500}).toEqual({minis: c.buy, held: 0, airborne: 0});
      await settle(page);
      await shoot(page, c.tag);

      // 1 · THE FIT: the pane does not scroll, in either axis — read at rest (two equal reads a frame apart).
      const of = await readSettled(page, () => summaryOverflow(page), {message: 'the summary pane\'s overflow'});
      expect(of.v, `summary scrolls vertically (zoom ${of.zoom})`).toBeLessThanOrEqual(1);
      expect(of.h, `summary scrolls horizontally (zoom ${of.zoom})`).toBeLessThanOrEqual(1);
      // …and every bought card is really rendered in it.
      await expect(page.locator('.con-start__summary .con-start__minirow--wrap .con-start__mini'))
        .toHaveCount(c.buy);

      // 2 · THE CONVOY: the batch flew as ONE physical group — the peak
      //     proxy count matches the whole batch (corp + preludes + projects),
      //     never a first handful with the rest appearing on their own.
      const airborne = await convoy.values();
      const conv = {maxProxies: Math.max(0, ...airborne), states: airborne.length};
      console.log(`[convoy ${c.tag}] ${JSON.stringify(conv)}`);
      // The record keeps DISTINCT states, never frames: its floor catches only a dead recorder (`tests.md`).
      expect(conv.states, 'the witness ran').toBeGreaterThan(0);
      expect(conv.maxProxies, 'the whole batch was airborne together')
        .toBeGreaterThanOrEqual(c.buy);

      // …and the convoy CLOSED: nothing is left airborne and no tile is
      // still held invisible under a proxy that never arrived.
      await expect(page.locator('.con-startdock-layer .con-startdock-proxy')).toHaveCount(0);
      await expect(page.locator('.con-start__summary .con-deal-hold')).toHaveCount(0);

      // 3 · THE SUMMARY SUBMITS, AND THE DEPLOYMENT'S QUEUE COMES TO REST. The queue's card is SOLVED from its box and
      //     from the width of the groups beside it — and a tight row makes those groups smaller. Asked of the width the
      //     groups had at the moment, the solve undid its own answer: with twelve bought projects on this screen the
      //     queue stood flickering between two layouts on EVERY frame (cards of 109 and 166 px, the plate 991 and
      //     1437 px), and the hero's wait for «a still slot» ran to its ceiling — the E2E gate's record, 2026-12-08.
      //     A RECORDED witness of the queue's (zoom, tight) from before the press: unsolved → solved, a correction at
      //     most — never a run of them.
      const queue = await armWitness(page, 'summary-fit-queue', () => {
        const q = document.querySelector<HTMLElement>('.con-start__queue');
        return q === null ? '' : `${q.style.getPropertyValue('--con-start-qzoom')}|${q.hasAttribute('data-queue-tight') ? 'tight' : 'roomy'}`;
      });
      await submitSummary(page);
      await expect(page.locator('.con-start__queue .con-start__slot-a'), 'the deployment stands: its first card offers its press').toHaveCount(1, {timeout: 90_000});
      const states = (await queue.values()).filter((v) => v !== '');
      const turns = states.filter((v, i) => i === 0 || v !== states[i - 1]);
      console.log(`[queue ${c.tag}] ${turns.length} state(s): ${turns.slice(0, 8).join(' → ')}${turns.length > 8 ? ' → …' : ''}`);
      expect(turns.length, `the queue comes to rest — its (zoom | tight) through the deployment: ${turns.slice(0, 12).join(' → ')}`).toBeLessThanOrEqual(4);
      expect(turns.at(-1)?.startsWith('|'), `…and it is solved: ${turns.at(-1)}`).toBe(false);
    });
  });
}
