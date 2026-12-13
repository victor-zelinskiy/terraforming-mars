import {test, expect, APIRequestContext, Page} from './consoleTest';
import {
  FIRST_ACTION_CORPORATIONS, corporationsExcluding, createGameWithCards, fetchPlayerModel, openConsole, pickCards, playCardFromHand, playQueueCard,
  pressUntil, queueCards, seedGameOverApi, settle, soloGameConfig, submitSummary, waitQueueIdle, walkToSummary,
} from './consoleStart';
import {armWitness, witnessOf} from './witness';
import {armTransferWitness, transferTrail, transferWitness} from './transferWitness';
import {auditLayout} from './layoutAudit';
import {readSettled} from './settledRead';

/** The two recorded flights: the claimed steel, and the M€ that resolve by themselves on the return. */
const CLAIM_FLIGHT = 'head-start-claim-flight';
const AUTO_FLIGHT = 'head-start-auto-flight';
/** The field's road (#161): the payout's chips over «Фора»'s own face on the shelf, and the rail beside them. */
const FACE_FLIGHT = 'head-start-face-flight';
/** The story the payout is, in the page's own book (`startBonusGain.ts` — `declareStory('token:start-bonus', …)`). */
const GAIN_STORY = 'token:start-bonus';
/**
 * The project card the field played from the hand as the LAST bonus action (Community Services in game 602, Titanium
 * Mine in 682): any card that pays with M€ alone, asks nothing and places nothing — its own presentation (the hero, the
 * price off the M€ row) is what holds the screen when the start comes back.
 */
const FIELD_CARD = 'Sponsors';

/**
 * «ФОРА» (Head Start) — THE BONUS-ACTION TURN, end to end.
 *
 * The card grants two ORDINARY actions taken IMMEDIATELY, during the PRELUDES
 * phase. So the window has to FEEL like an ordinary turn — every action the
 * rules allow, on every surface — and the preparation has to resume afterwards.
 * The flow is: the workspace ANNOUNCES the trip → the player confirms → the
 * workspace LETS GO of the screen entirely → the bonuses are spent as a normal
 * turn → the workspace COMES BACK to finish the preparation.
 *
 * Five claims, each of which was a separate way to get this wrong:
 *  1. the stage stands INSIDE the workspace and names what it is (`1/2`),
 *     rather than the board silently appearing;
 *  2. `A` hands the screen over — the workspace is GONE, not merely hidden.
 *     While it merely hid, it stayed the HOST for every step: the hand
 *     teleported into its hidden zone (no cards at all) and walking to another
 *     screen DEFERRED it, after which every board action was refused with
 *     «сначала завершите текущее действие» — about a decision the player had
 *     been sent away to make;
 *  3. the hand therefore opens as its OWN screen, with the player's cards in it;
 *  4. the LT wheel refuses «Пас» / «Пропустить ход» and says WHY — and refuses
 *     nothing else;
 *  5. the ORDERING CHOICE is real: the briefing offers the card's gains as
 *     claimable rows (a claim costs no action), and whatever the player does
 *     not claim arrives BY ITSELF when the window closes — computed against
 *     the hand as it stands then, which is what «after» means;
 *  6. spending the last bonus brings the workspace BACK, exactly once.
 */

const HEAD_START = 'Head Start';
const OTHER_PRELUDE = 'Allied Bank';

function preludeConfig(): Record<string, unknown> {
  return soloGameConfig({
    expansions: {corpera: true, promo: true, prelude: true},
    customPreludes: [HEAD_START, OTHER_PRELUDE],
    // A corporation with no mandatory first action of its own: that action is a
    // legitimate way to spend a bonus, and it has its OWN stage — a different
    // story than this one.
    customCorporationsList: corporationsExcluding(...FIRST_ACTION_CORPORATIONS),
    startingPreludes: 2,
  });
}

/**
 * Spend ONE bonus action FROM THE BROWSER — LT wheel → «Конвертация тепла»
 * (the one basic action that needs no payment, no board space and no
 * follow-up, and `testMode` guarantees the heat).
 *
 * Deliberately NOT over the API: the client refuses a poll-driven refresh
 * while the VIEWER holds a prompt (partial input must survive), so answering
 * this player's own prompt from another HTTP client would leave the browser
 * looking at a state the server left minutes ago — a probe artifact that says
 * nothing about the product.
 */
async function spendOneBonus(page: Page): Promise<void> {
  // act → verify → retry: LT until the wheel stands (a press swallowed by a beat of the last spend is sent again).
  expect(await pressUntil(page, 'Comma', async () => await page.locator('.con-quick').count() > 0, {tries: 4, settleMs: 900}),
    'the basic-actions wheel').toBe(true);
  await page.keyboard.press('ArrowRight'); // the heat-conversion slot
  // ON A QUICK WHEEL THE DIRECTION PRESS *IS* THE ACTIVATION — the wheel's own departure is the witness it landed.
  await expect(page.locator('.con-quick'), 'the heat slot activated — the wheel left').toHaveCount(0, {timeout: 10_000});
}

/** One frame of the resource-transfer language: chips in the air, and what the panel reads WHILE they fly. */
type TransferSeen = {chips: number, panel: string, rail: number};

/**
 * WATCH THE RESOURCE-TRANSFER LANGUAGE — RECORDED (FLAKE ZERO — `armWitness`,
 * armed before the press, off the product's own writes): a short flight can
 * no longer be slept through. `settled`: «the panel was still holding when the
 * chip took off» is an ORDER claim — a sample is the state a task LEAVES.
 */
async function startTransferProbe(page: Page, key: string): Promise<void> {
  await armWitness<TransferSeen>(page, key, () => {
    const read = (row: string): string =>
      document.querySelector(`.con-res__row--${row} .con-res__value`)?.textContent?.trim() ?? '';
    const chips = document.querySelectorAll('.con-transfer__chip').length;
    // The player rail's own paint (its opacity, rounded): the landing zone of every chip — and a STANDING rail.
    const railEl = document.querySelector('.con-res');
    const rail = railEl === null ? -1 : Math.round(Number(getComputedStyle(railEl).opacity) * 100) / 100;
    return {chips, panel: chips > 0 ? `${read('steel')}|${read('megacredits')}` : '', rail};
  }, {settled: true});
}

type TransferProbe = {samples: number, maxChips: number, heldPanel: Array<string>, railMin: number};

/** The record, stopped and folded on the Node side (`samples` = distinct states, never frames). */
async function readTransferProbe(page: Page, key: string): Promise<TransferProbe> {
  const seen = (await witnessOf<TransferSeen>(page, key).stop()).map((s) => s.v);
  return {
    samples: seen.length,
    maxChips: Math.max(0, ...seen.map((v) => v.chips)),
    heldPanel: seen.filter((v) => v.chips > 0).map((v) => v.panel),
    railMin: Math.min(1, ...seen.map((v) => v.rail)),
  };
}

/** One recorded state of the field's road: chips over «Фора»'s face on the start's shelf, and the rail's two rows. */
type FaceSeen = {face: number, mc: string, steel: string};

/**
 * THE RAIL ROW's OWN NUMBER — the text the row's digits carry THEMSELVES, never the delta chip that stands inside the
 * same span (`ConsoleResourcePanel.vue`: `.con-res__digits` holds the value and its `AnimatedMetricValue` — a «−6» of the
 * play's price still showing would read «4−6»).
 */
async function railNumber(page: Page, resource: 'megacredits' | 'steel'): Promise<string> {
  return page.evaluate((row) => {
    const digits = document.querySelector(`.con-res__row--${row} .con-res__digits`);
    return digits === null ? '' : Array.from(digits.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join('').trim();
  }, resource);
}

/**
 * WATCH THE PAYOUT LEAVE «ФОРА» ITSELF — RECORDED from before the press (`armWitness`, `settled`: «the M€ row still read
 * its pre-gain value under the first chip» is an ORDER claim). `face` — the chips whose centre stands inside the card on
 * the start's «РАЗЫГРАНО» shelf (the payout's only honest source); a chip over another surface is not counted here. The
 * rows are read by their own number (`railNumber`'s rule — never the delta chip beside it).
 */
async function armFaceProbe(page: Page): Promise<void> {
  await armWitness<FaceSeen>(page, FACE_FLIGHT, () => {
    const read = (row: string): string => {
      const digits = document.querySelector(`.con-res__row--${row} .con-res__digits`);
      return digits === null ? '' : Array.from(digits.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent ?? '').join('').trim();
    };
    const card = document.querySelector('.con-start__played [data-played-key="Head Start"]');
    const r = card?.getBoundingClientRect();
    const inFace = (chip: Element): boolean => {
      if (r === undefined || r.width < 2 || r.height < 2) {
        return false;
      }
      const c = chip.getBoundingClientRect();
      const x = c.left + c.width / 2;
      const y = c.top + c.height / 2;
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    return {face: Array.from(document.querySelectorAll('.con-transfer__chip')).filter(inFace).length, mc: read('megacredits'), steel: read('steel')};
  }, {settled: true});
}

/** The payout's story as the page's own book counts it (`window.__conStories` — `undefined`: no book on the page). */
type GainStory = {opened: number, told: number, untold: number, open: number};
async function gainStory(page: Page): Promise<GainStory | undefined> {
  return page.evaluate((id) => {
    type Count = {opened: number, told: Record<string, number | undefined>, untold: Record<string, number | undefined>};
    const read = (window as unknown as {__conStories?: () => {tally: Record<string, Count | undefined>, open: Record<string, number | undefined>}}).__conStories;
    if (typeof read !== 'function') {
      return undefined;
    }
    const book = read();
    const row = book.tally[id];
    const sum = (r: Record<string, number | undefined> | undefined): number => Object.values(r ?? {}).reduce<number>((a, n) => a + (n ?? 0), 0);
    return {opened: row?.opened ?? 0, told: row?.told.touchdown ?? 0, untold: sum(row?.untold), open: book.open[id] ?? 0};
  }, GAIN_STORY);
}

/** The flights' own trail, for a red's message (`bonus-gain:*` · `run:*` · `flight:*` — which verdict refused an end). */
async function flightsTrail(page: Page): Promise<string> {
  return JSON.stringify(await page.evaluate(() =>
    (window as unknown as {__conReady?: () => {transfer?: {trail: ReadonlyArray<unknown>}}}).__conReady?.()?.transfer?.trail ?? []));
}

/** The blocked slots' reasons, read out of the open LT wheel. */
async function blockedReasons(page: Page): Promise<Array<string>> {
  await page.keyboard.press('Comma');
  await expect(page.locator('.con-quick'), 'the LT wheel opens on the live bonus menu')
    .toBeVisible({timeout: 10_000});
  const reasons = await page.locator('.con-quick__slot-reason').allTextContents();
  await page.keyboard.press('Escape');
  await expect(page.locator('.con-quick'), 'the wheel closes again').toHaveCount(0, {timeout: 10_000});
  return reasons;
}

test.describe('console — Head Start bonus actions', () => {
  test.setTimeout(180_000);

  test('announces the trip, hands the whole board over, refuses only to pass, and comes back', async ({page, request}) => {
    const playerId = await createGameWithCards(request, [], {config: preludeConfig()});
    // The API seeder answers the pregame and stops on the first ACTION MENU —
    // which, with Head Start played, is the first BONUS action.
    await seedGameOverApi(request, playerId, {
      preludes: [HEAD_START, OTHER_PRELUDE],
      first: HEAD_START,
      // A non-empty hand: «Фора» pays 2 M€ per project card held, and the hand
      // is one of the surfaces this probe is about.
      buy: 3,
    });

    const seeded = await fetchPlayerModel(request, playerId);
    const marker = (seeded.waitingFor as {bonusActionPrompt?: {granted?: number}} | undefined)?.bonusActionPrompt;
    expect(marker, 'the server marks the bonus action menu structurally').toBeDefined();
    expect(marker?.granted).toBe(2);
    expect((seeded.thisPlayer as {bonusActions?: number}).bonusActions,
      'and the LEDGER is public, so every seat can read the window').toBe(2);

    await openConsole(page, playerId);

    // ── 1. THE STAGE STANDS, and it names itself ────────────────────────────
    await expect(page.locator('.con-start__bonusact'), 'the workspace announces the trip')
      .toBeVisible({timeout: 30_000});
    await expect(page.locator('.con-start__bonusact-count')).toHaveText('1/2');
    // The CTA names the DESTINATION (the press moves the player, it performs
    // nothing) and promises the return, or the hand-off reads as a dismissal.
    await expect(page.locator('.con-start__bonusact-cta')).toBeVisible();
    await expect(page.locator('.con-start__bonusact-cta-tail')).toBeVisible();

    // ── 1b. THE ORDERING CHOICE — claim the steel BEFORE the actions ────────
    await expect(page.locator('.con-start__gainrow'), 'both gains offered').toHaveCount(2);
    // The panel's cursor is in VISUAL order — the rows are drawn ABOVE the
    // CTA it opens on, so ↑↑ walks up to the steel row.
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.con-start__gainrow').nth(0)).toHaveClass(/--focused/);
    // A GAIN IS A REWARD, so it arrives like every other one in this console: a
    // chip out of the thing that produced it, onto its row in the panel, its
    // delta chip firing at the TOUCHDOWN. It used to be a number that simply
    // changed — no flight, no contact, nothing to connect the card to the
    // counter.
    await startTransferProbe(page, CLAIM_FLIGHT);
    await page.keyboard.press('Enter');
    await expect(page.locator('.con-start__gainrow'), 'the claimed row is gone')
      .toHaveCount(1, {timeout: 20_000});
    const claimed = await fetchPlayerModel(request, playerId);
    expect((claimed.thisPlayer as {steel?: number}).steel, 'the steel arrived early (base 500)').toBe(502);
    expect((claimed.thisPlayer as {bonusActions?: number}).bonusActions, 'claiming cost no action').toBe(2);

    // THE PANEL LANDS ON THE COMMITTED VALUE — and not before the chip does.
    // Read the probe only once it HAS, or the sampler is stopped mid-flight and
    // reports a flight that had not started yet (measured: 1 sample).
    await expect
      .poll(() => page.locator('.con-res__row--steel .con-res__value').first().textContent(),
        {timeout: 20_000, message: 'the steel lands on the panel'})
      .toBe('502');
    const claimFlight = await readTransferProbe(page, CLAIM_FLIGHT);
    expect(claimFlight.samples, 'the probe was alive (a dead recorder passes everything)').toBeGreaterThan(0);
    expect(claimFlight.maxChips, 'the steel physically flew to the panel').toBeGreaterThan(0);
    // …and THE PANEL WAS STILL HOLDING when the chip took off — that hold is
    // what makes the delta chip fire at the CONTACT instead of at the commit,
    // which is the entire point of the language. (The LAST samples legitimately
    // read the new value: `arrival: 'auto'` absorbs the chip a beat AFTER the
    // touchdown that released the hold, so the tail of a flight is decoration
    // over an already-landed number.)
    expect(claimFlight.heldPanel[0],
      `the steel row jumped before its chip took off: ${claimFlight.heldPanel.join(' ')}`)
      .toMatch(/^500\|/);

    // ── 2. A HANDS THE SCREEN OVER — COMPLETELY ─────────────────────────────
    await page.keyboard.press('Enter');
    await expect(page.locator('.con-start'), 'the workspace lets go of the screen')
      .toHaveCount(0, {timeout: 20_000});
    // Nothing is owed and nothing is deferred: this is an ordinary turn.
    await expect(page.locator('.con-mandatory'), 'no decision is owed on the board').toHaveCount(0);

    // ── 3. THE HAND IS THE PLAYER'S OWN SCREEN, WITH THEIR CARDS IN IT ──────
    await page.keyboard.press('Period'); // RT wheel
    // The wheel STANDS and its entrance is over (a state — never a fixed 900 ms) before the A that picks «Карты».
    await expect(page.locator('.con-quick'), 'the RT wheel opens').toBeVisible({timeout: 10_000});
    await settle(page);
    await page.keyboard.press('Enter'); // «Карты»
    await expect(page.locator('.con-hand'), 'the hand opens').toBeVisible({timeout: 20_000});
    await expect
      .poll(() => page.locator('.con-hand .pcard').count(),
        {timeout: 15_000, message: 'the bought cards are actually in it'})
      .toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.con-hand')).toHaveCount(0, {timeout: 15_000});

    // ── 4. THE WHEEL REFUSES THE TURN-CONTROL VERBS, AND NOTHING ELSE ───────
    const reasons = await blockedReasons(page);
    // The two turn-control slots must NAME the rule. Falling back to «сейчас
    // недоступно» over a plainly live menu is exactly what this replaces, so
    // the assertion is on the WORD, not on «some reason exists».
    expect(reasons.join(' | '), 'the wheel explains the withheld turn control')
      .toMatch(/бонусн/i);
    expect(reasons.length, 'only the two turn-control slots are blocked').toBeLessThan(4);

    // ── 5. THE LAST BONUS BRINGS THE WORKSPACE BACK ─────────────────────────
    // The chip is the readout every seat shares, so it doubles as the honest
    // probe that the spend actually registered.
    const counter = page.locator('.con-status__pstatus-counter').first();
    await expect(counter, 'the first bonus is standing').toHaveText('1/2');

    await spendOneBonus(page);
    await expect(counter, 'the chip walks 1/2 → 2/2').toHaveText('2/2', {timeout: 25_000});
    await expect(page.locator('.con-start'), 'the board keeps the screen between bonuses').toHaveCount(0);

    // …and the LAST spend also RESOLVES the unclaimed gain, server-side, while
    // the player is still on the board. What they must not meet on their return
    // is a number that changed while they were not looking: the M€ come out of
    // «Фора» itself, in the workspace, once it is back.
    await startTransferProbe(page, AUTO_FLIGHT);
    await spendOneBonus(page);
    // The start workspace PAINTS again (a laid-out box, not hidden, not `display: none` — the locator's own visibility).
    await expect(page.locator('.con-start').first(), 'the workspace returns to finish the preparation')
      .toBeVisible({timeout: 40_000});
    // …and it returns to the DEPLOYMENT, not to the bonus stage it just left.
    await expect(page.locator('.con-start__bonusact')).toHaveCount(0);

    // ── 6. THE UNCLAIMED GAIN ARRIVED BY ITSELF at the window's end ─────────
    // The M€ were never claimed → resolved against the hand as it stood after
    // the actions (3 bought cards, untouched by two heat conversions) → +6.
    const final = await fetchPlayerModel(request, playerId);
    expect((final.thisPlayer as {megacredits?: number}).megacredits,
      'the M€ auto-resolved at the window\'s close (500 + 2×3)').toBe(506);
    expect((final.thisPlayer as {bonusActions?: number}).bonusActions ?? 0).toBe(0);

    // ── 7. …AND THE PLAYER SAW IT ARRIVE ───────────────────────────────────
    await expect
      .poll(() => page.locator('.con-res__row--megacredits .con-res__value').first().textContent(),
        {timeout: 20_000, message: 'the M€ land on the panel'})
      .toBe('506');
    const autoFlight = await readTransferProbe(page, AUTO_FLIGHT);
    expect(autoFlight.samples, 'the probe was alive').toBeGreaterThan(0);
    // The rail the player was reading on the board STANDS through the return — the bars materialize once per seat
    // (`startBarsStood.ts`); re-played, the whole rail blinked to opacity 0 and the M€ landing was unpainted when the
    // wave measured it (CI 43884064237).
    expect(autoFlight.railMin, 'the player rail stood through the return — no second materialization').toBe(1);
    // The flights' own trail rides the message: a wave that never flew names WHY (`bonus-gain:*` · `run:*` · `flight:*`).
    const trail = autoFlight.maxChips > 0 ? [] : await page.evaluate(() =>
      (window as unknown as {__conReady?: () => {transfer?: {trail: ReadonlyArray<unknown>}}}).__conReady?.()?.transfer?.trail ?? []);
    expect(autoFlight.maxChips, `the auto-resolved M€ flew out of «Фора» on the return — trail: ${JSON.stringify(trail)}`)
      .toBeGreaterThan(0);
    expect(autoFlight.heldPanel[0],
      `the M€ row jumped before its chip took off: ${autoFlight.heldPanel.join(' ')}`)
      .toMatch(/\|500$/);
  });

  /*
   * …AND A RETURN WITH NOTHING LEFT TO SETTLE ENDS BY ITSELF (the box's autopilot on `d79bdbd45a`, game 2821). «Фора»
   * played last and every gain claimed before the trip, so nothing is left to play and nothing flies on the way back: the deployment is already settled when the
   * workspace mounts again — and its release ran from an `immediate` watcher at SETUP, found no root, marked nothing.
   * The start stood on its lifetime hold under the game's menu until the director's level door released it — a
   * `[start-shadow] cure … by level` line, which the harness's `startStrandGuard` makes red.
   */
  test('a return with nothing left to settle releases the workspace by itself', async ({page, request}) => {
    test.setTimeout(360_000);
    const playerId = await createGameWithCards(request, [], {config: preludeConfig()});
    // THROUGH THE SCREEN, as the field played it: the wizard's commit is what sets the start's LIFETIME HOLD — the
    // thing that brings the workspace back after the window (a page opened onto a seeded window has none, and the
    // start simply never returns).
    await openConsole(page, playerId);
    await walkToSummary(page, {
      onStep: async (p, kind) => {
        if (kind === 'corporation') {
          await p.keyboard.press('Enter');
        } else if (kind === 'prelude') {
          expect(await pickCards(p, [HEAD_START, OTHER_PRELUDE]), 'both preludes picked').toEqual(expect.arrayContaining([HEAD_START, OTHER_PRELUDE]));
        }
      },
    });
    await submitSummary(page);
    await page.locator('.con-start--ceremony').waitFor({timeout: 90_000});
    // «Фора» played LAST: the corporation and the other prelude are already down, so the return has nothing of the
    // deployment left to play (played first, the start comes back for the second prelude — a deployment that settles
    // after the mount, which the watcher's own edge serves).
    await waitQueueIdle(page);
    const corp = (await queueCards(page)).find((name) => name !== HEAD_START && name !== OTHER_PRELUDE);
    for (const card of [...(corp === undefined ? [] : [corp]), OTHER_PRELUDE, HEAD_START]) {
      await settle(page, {timeoutMs: 30_000});
      expect(await playQueueCard(page, card), `${card} played from the queue`).toBe(true);
      await waitQueueIdle(page);
    }
    await expect(page.locator('.con-start__bonusact'), 'the workspace announces the trip').toBeVisible({timeout: 30_000});
    // Every gain WORTH something claimed now — after a claim the cursor comes home to the CTA, so each claim is «↑ to the row, A»
    // (act → verify → retry: the count of rows is the server's answer). «2 M€ per card in hand» over an empty hand is worth
    // nothing: its row offers no press (taking it would spend the gain for zero) and it settles as zero by itself.
    const rows = page.locator('.con-start__gainrow');
    const worth = page.locator('.con-start__gainrow:not(.con-start__gainrow--empty)');
    for (let left = await worth.count(); left > 0; left--) {
      await expect.poll(async () => {
        if (await worth.nth(left - 1).evaluate((el) => el.classList.contains('con-start__gainrow--focused'))) {
          return true;
        }
        await page.keyboard.press('ArrowUp');
        return false;
      }, {timeout: 20_000, message: 'a gain row under the cursor'}).toBe(true);
      const total = await rows.count();
      await page.keyboard.press('Enter');
      await expect(rows, 'the claimed row is gone').toHaveCount(total - 1, {timeout: 20_000});
    }
    await expect(page.locator('.con-start__gainrow--empty'), 'the empty hand\'s M€ stay — nothing to take yet').toHaveCount(1);
    await expect(page.locator('.con-start__gainrow--empty .con-start__gainrow-verb')).toHaveText(/Пока нечего/i);
    await page.keyboard.press('Enter');
    await expect(page.locator('.con-start'), 'the workspace lets go of the screen').toHaveCount(0, {timeout: 20_000});
    const counter = page.locator('.con-status__pstatus-counter').first();
    await expect(counter, 'the first bonus is standing').toHaveText('1/2');
    await spendOneBonus(page);
    await expect(counter, 'the chip walks 1/2 → 2/2').toHaveText('2/2', {timeout: 25_000});
    // The return is RECORDED from before the last press (a transient the check must not sleep through).
    const back = await armWitness<boolean>(page, 'head-start-return', () => document.querySelector('.con-start') !== null);
    await spendOneBonus(page);
    await expect.poll(async () => ((await fetchPlayerModel(request, playerId)).thisPlayer as {bonusActions?: number}).bonusActions ?? 0,
      {timeout: 25_000, message: 'the window is spent'}).toBe(0);
    await back.waitFor((up) => up, {timeoutMs: 40_000, message: 'the workspace came back to finish the preparation'});
    // THE CLAIM: …and lets go through its OWN release — the board home stands with the game's menu, and no director's
    // cure was needed (`startStrandGuard`).
    await expect(page.locator('.con-start'), 'the start ended by its own release').toHaveCount(0, {timeout: 40_000});
    await back.stop();
    await expect(page.locator('.con-cmdbar'), 'the board home').toContainText('Базовые', {timeout: 20_000});
  });

  /*
   * ISSUE #161 — THE FIELD's OWN ROAD (CI's browser games 317 · 602 · 682, all on the pilot's CPU ×3): the LAST bonus
   * action is a PROJECT CARD PLAYED FROM THE HAND (RT → «Карты» → A on the card → A «Разыграть карту»). The answer
   * carries the played card's own presentation, the window's payout and the next question; the start comes back while
   * the played card still holds the screen. On the build before stage 8 a wall-clock poll ran out under that
   * presentation, the wave was flown with no visible source and the rail's rows jumped with their chips — the one line
   * said was `[wait-graph] ceiling start-bonus:visible-source`, «4/6 ends unseen».
   *
   * THE CLAIM: «Фора»'s payout WAITS ITS TURN (the played card's scene goes first) and then leaves «Фора» itself — a
   * chip born inside its face on the start's shelf, the M€ row still reading its pre-gain value under it — and the
   * payout's story is TOLD in the page's own book (`token:start-bonus`), with no ceiling line and no untold story. Walked
   * at ×1 AND under the road's own weather — the pilot's CPU ×3 (games 317 · 602 · 682 all ran there), set by the test
   * itself over CDP from the last bonus to the payout, so the ordinary CI run walks the field's road and never depends
   * on a knob somebody remembers to pass.
   */
  for (const cpu of [1, 3] as const) {
    test(`the LAST bonus is a card played from the hand: «Фора» pays out of its own face after the played card's scene — told, never a tick (#161) · CPU ×${cpu}`, async ({page, request}) => {
      await fieldRoad(page, request, cpu);
    });
  }
});

/** THE FIELD's ROAD of #161 (see the tests above), under `cpu` × CPU throttling from the last bonus to the payout. */
async function fieldRoad(page: Page, request: APIRequestContext, cpu: 1 | 3): Promise<void> {
  {
    test.setTimeout(cpu === 1 ? 300_000 : 480_000);
    const playerId = await createGameWithCards(request, [FIELD_CARD], {config: preludeConfig()});
    // Head Start first, the other prelude still in the queue (the start comes back for it); the field card bought, and
    // two more — «Фора» pays 2 M€ per card the hand holds AFTER the play.
    await seedGameOverApi(request, playerId, {preludes: [HEAD_START, OTHER_PRELUDE], first: HEAD_START, cards: [FIELD_CARD], buy: 3});
    // The console's own words, every one (an ordinary spec files `[wait-graph]` as data, never red — this one asserts it).
    const said: Array<string> = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        said.push(message.text());
      }
    });
    await openConsole(page, playerId);

    await expect(page.locator('.con-start__bonusact'), 'the workspace announces the trip').toBeVisible({timeout: 30_000});
    await page.keyboard.press('Enter');
    await expect(page.locator('.con-start'), 'the workspace lets go of the screen').toHaveCount(0, {timeout: 20_000});
    const counter = page.locator('.con-status__pstatus-counter').first();
    await expect(counter, 'the first bonus is standing').toHaveText('1/2');
    await spendOneBonus(page);
    await expect(counter, 'the chip walks 1/2 → 2/2').toHaveText('2/2', {timeout: 25_000});

    // THE ROAD's WEATHER — the pilot's slow machine, from the last bonus to the payout (CDP, this page only).
    const cdp = cpu === 1 ? undefined : await page.context().newCDPSession(page);
    await cdp?.send('Emulation.setCPUThrottlingRate', {rate: cpu});
    if (cpu !== 1) {
      test.info().annotations.push({type: 'cpu-throttle', description: `×${cpu} (the field's road — set by the test)`});
    }

    // THE LAST BONUS — the field's card from the hand. Every flight and the face are RECORDED from before the press.
    await armTransferWitness(page);
    await armFaceProbe(page);
    expect(await playCardFromHand(page, FIELD_CARD), `«${FIELD_CARD}» was played from the hand`).toBe(true);
    await expect.poll(async () => ((await fetchPlayerModel(request, playerId)).thisPlayer as {bonusActions?: number}).bonusActions ?? 0,
      {timeout: 25_000 * cpu, message: 'the window is spent — the server resolved «Фора»\'s gains'}).toBe(0);
    await expect(page.locator('.con-start').first(), 'the workspace returns for the second prelude').toBeVisible({timeout: 40_000 * cpu});

    // THE TRUTH the payout lands on: steel +2, M€ +2 per card the hand holds after the play.
    const final = await fetchPlayerModel(request, playerId);
    const finalMc = (final.thisPlayer as {megacredits?: number}).megacredits ?? 0;
    const finalSteel = (final.thisPlayer as {steel?: number}).steel ?? 0;
    const gainMc = 2 * ((final as {cardsInHand?: ReadonlyArray<unknown>}).cardsInHand?.length ?? 0);
    expect(gainMc, 'the hand is not empty after the play — «Фора» has M€ to pay').toBeGreaterThan(0);
    // (The wave's M€ is its last token: the row on the truth is the payout over — a tick or a touchdown alike.)
    await expect
      .poll(() => railNumber(page, 'megacredits'), {timeout: 30_000 * cpu, message: 'the M€ land on the rail'})
      .toBe(String(finalMc));
    await cdp?.send('Emulation.setCPUThrottlingRate', {rate: 1});

    // ① NO UNTOLD — the book said nothing of the payout (`storyGuard` holds this test to the same). The first check is
    // THE OLD BUILD's MARKER: the wait #161 named is deleted on this tree, so it can only fire on the build before the
    // story book (that build's red at ×3) — on this tree the untold check beside it is the guard.
    expect(said.filter((line) => line.includes('[wait-graph] ceiling start-bonus:visible-source')),
      'the ceiling of #161 — the old build\'s line (its wait is gone here): a red here means the build under test is the one before the story book').toEqual([]);
    expect(said.filter((line) => /\[story\] untold token:start-bonus|story token:start-bonus untold/.test(line)), 'an untold payout').toEqual([]);
    // ② A CHIP BORN INSIDE «ФОРА»'s FACE — the card on the start's shelf, never a tick out of nothing.
    const flights = await transferWitness(page);
    const trail = await flightsTrail(page);
    expect(flights.births.filter((b) => b.under === `played:${HEAD_START}`).length,
      `a chip was born on «Фора» on the shelf — births:\n${transferTrail(flights)}\ntrail: ${trail}`).toBeGreaterThan(0);
    const faced = await witnessOf<FaceSeen>(page, FACE_FLIGHT).firstWhere((v) => v.face > 0);
    expect(faced, `the face probe saw a chip over «Фора» — trail: ${trail}`).toBeDefined();
    // ③ …AND THE RAIL HELD UNDER IT: the M€ row read the truth less the payout while the first chip stood in the face.
    expect(faced?.v.mc, `the M€ row jumped before «Фора»'s chip left (final ${finalMc}, payout ${gainMc})`).toBe(String(finalMc - gainMc));
    expect(faced?.v.steel, `the steel row jumped before «Фора»'s chip left (final ${finalSteel})`).toBe(String(finalSteel - 2));
    await witnessOf<FaceSeen>(page, FACE_FLIGHT).stop();
    // ④ TOLD — by the transfer's own touchdown witness, in the page's own book (state, polled: the wave's last
    // touchdown ends it); not one untold. (A page with no book reads `undefined` — the build before the book.)
    await expect.poll(() => gainStory(page), {timeout: 30_000, message: 'the payout\'s story, as the page\'s book counts it'})
      .toEqual({opened: 1, told: 1, untold: 0, open: 0});
  }
}

/**
 * THE WINDOW STANDS WHOLE IN ITS ZONE ON EVERY FRAME (#371). The plate is held to the room over «РАЗЫГРАНО» and was
 * composed for a tall one: on 1280×720 its claim panel ran out over the shelf (a played prelude stood over a «Получить
 * сейчас») and the verb was cut by the scene's bottom; on the Deck the zone is short as well. On a low frame the window
 * concedes by a measured ladder (`fitBonusPlate` — the air, the lines that repeat, then two columns). Asked of the
 * window at rest: every child inside the plate, the plate above the shelf, nothing of it cut or covered — and the
 * couch's 1080p keeps the comfortable composition.
 */
const WINDOW_FRAMES = [
  {id: 'hd-720', viewport: {width: 1280, height: 720}, query: '', comfortable: false},
  {id: 'deck-800', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld', comfortable: false},
  {id: 'fhd-1080', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto', comfortable: true},
] as const;

for (const frame of WINDOW_FRAMES) {
  test.describe(`console — Head Start bonus actions · the window on its frame · ${frame.id}`, () => {
    test.use({viewport: frame.viewport, deviceScaleFactor: 1, screen: frame.viewport});

    test('the window stands whole in its zone: every row inside the plate, the plate above «РАЗЫГРАНО», nothing cut', async ({page, request}) => {
      test.setTimeout(180_000);
      const playerId = await createGameWithCards(request, [], {config: preludeConfig()});
      await seedGameOverApi(request, playerId, {preludes: [HEAD_START, OTHER_PRELUDE], first: HEAD_START, buy: 3});
      await openConsole(page, playerId, frame.query);
      await expect(page.locator('.con-start__bonusact-cta'), 'the window stands with its verb').toBeVisible({timeout: 30_000});
      await expect(page.locator('.con-start__gainrow'), 'both claims offered').toHaveCount(2);
      await settle(page, {timeoutMs: 30_000});

      const read = await readSettled(page, () => page.evaluate(() => {
        const box = (el: Element | null): [number, number, number, number] | null => {
          if (el === null) {
            return null;
          }
          const r = el.getBoundingClientRect();
          return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
        };
        const plate = document.querySelector('.con-start__bonusact');
        const kids = Array.from(plate?.children ?? []).filter((k) => getComputedStyle(k).display !== 'none' && (k as HTMLElement).offsetHeight > 0)
          .map((k) => ({name: String(k.className).split(' ')[0].replace('con-start__', ''), box: box(k)}));
        return {fit: plate?.getAttribute('data-fit') ?? '', plate: box(plate), shelf: box(document.querySelector('.con-start__played')), kids};
      }), {message: 'the bonus window at rest'});
      const said = `rung ${read.fit} · plate ${JSON.stringify(read.plate)} · shelf ${JSON.stringify(read.shelf)} · ` +
        read.kids.map((k) => `${k.name} ${JSON.stringify(k.box)}`).join(' · ');
      test.info().annotations.push({type: 'bonus-window', description: `${frame.id}: ${said}`});
      expect(read.plate, `the plate stands · ${said}`).not.toBeNull();
      const plate = read.plate!;
      // 1 · THE PLATE HOLDS ITS CONTENT.
      for (const k of read.kids) {
        const b = k.box!;
        expect(b[0] >= plate[0] - 1 && b[1] >= plate[1] - 1 && b[2] <= plate[2] + 1 && b[3] <= plate[3] + 1,
          `the window's ${k.name} ${JSON.stringify(b)} stands inside its plate ${JSON.stringify(plate)} · ${said}`).toBe(true);
      }
      // 2 · ABOVE «РАЗЫГРАНО».
      if (read.shelf !== null) {
        expect(plate[3], `the plate ends at or above the shelf's top ${read.shelf[1]} · ${said}`).toBeLessThanOrEqual(read.shelf[1] + 1);
      }
      // 3 · THE AUDIT'S WORD: nothing of the window cut, covered or outside.
      const audit = await auditLayout(page, `the bonus window on ${frame.id}`);
      const own = audit.findings.filter((f) => /bonusact|gainrow|con-start__gains/.test(f.cls) && f.kind !== 'warning-sign')
        .map((f) => `${f.cls} · ${f.detail.slice(0, 110)}`);
      expect(own, `the audit finds the window whole · ${said}`).toEqual([]);
      // 4 · WHERE IT FITS, NOTHING IS GIVEN UP.
      if (frame.comfortable) {
        expect(read.fit, `the couch's 1080p keeps the comfortable composition · ${said}`).toBe('0');
      }
    });
  });
}
