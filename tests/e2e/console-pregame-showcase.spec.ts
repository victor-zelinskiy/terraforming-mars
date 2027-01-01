import {test, expect, Page, APIRequestContext} from './consoleTest';
import {press, pressUntil, soloGameConfig} from './consoleStart';
import {campaignBase, createCampaign, seedIdentity} from './campaignFixtures';
import {readSettled} from './settledRead';
import {armWitness} from './witness';

/**
 * TR68 «ПРЕДИГРОВОЕ — ЭТО ВИТРИНА» (docs/claude/console/pregame-showcase.md) — the pregame is a SHOWCASE, never a
 * dialog: «Мои партии» / «Мои кампании» are screens on the campaign map's grammar (head · stage · bar), a game is a
 * CARD with its board miniature, the creator's decks fill the opening, every pregame text obeys the TV floor, and the
 * Deck 1280×800 fit stays the base contract.
 *
 *   A  «Мои партии» with two games: a screen with no `.cm-overlay`, cards with their miniature, the stage ≥ 55 % of the
 *      viewport, nothing under the floor (TV), the names whole; A enters the game (fhd · tv4k · deck)
 *   B  the honest states on the stage: none (a fresh name) · failed (the listing answers 500) — never a line in a plate
 *   C  «Мои кампании»: the name whole, the route of four nodes, one current; A opens the map
 *   D  the phrase menu → screen → B: the column recedes, the plate unfolds out of the item, the cards come in a wave,
 *      nothing changes in one frame; back on the same item
 *   E  the creator: the mode tiles illustrated; the crew a ROW of seat cards; the rules two columns; the expansions
 *      read; the map cards of a mission card's size; nothing under the floor (TV)
 *   F  the overlays (the participant editor · the keyboard · the launch plate) on the floor
 *   G  the Deck: the lobby and every deck without a scroll
 *   H  reduced motion: the screen arrives without a camera
 *   I  (T04) the deck is visible before launch: the meter reads the server's count, a toggle answers in place (never
 *      blank), every plate chip = the server's contribution, the dependency chip red without Colonies; the Deck one line
 */

const NAME = 'Alice';

const PRESETS = [
  {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
  {id: 'deck', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'},
] as const;
type Preset = typeof PRESETS[number];

async function createGames(request: APIRequestContext, name: string): Promise<void> {
  for (const players of [
    [{name, color: 'blue', beginner: false, handicap: 0, first: true}, {name: 'Bruno', color: 'red', beginner: false, handicap: 0, first: false}],
    [{name, color: 'blue', beginner: false, handicap: 0, first: true}],
  ]) {
    const res = await request.post(`${campaignBase()}/api/creategame`, {data: soloGameConfig({players, expansions: {venus: true, colonies: true, prelude: true}})});
    expect(res.ok(), 'the game was created').toBeTruthy();
  }
}

async function toMenu(page: Page, preset: Preset): Promise<void> {
  await page.goto(`${campaignBase()}/?x=1${preset.query}`);
  await page.waitForSelector('.cm-menu__items', {timeout: 60_000});
  await page.waitForSelector('.boot-loader', {state: 'detached', timeout: 60_000}).catch(() => undefined);
}

/** Open a menu item by its id with the pad (▲ ▼ to it, A). */
async function openItem(page: Page, id: string): Promise<void> {
  for (let i = 0; i < 12; i++) {
    const at = await page.locator('.cm-item--cursor').getAttribute('data-menu-item');
    if (at === id) {
      break;
    }
    await press(page, 'ArrowDown', 120);
  }
  await expect(page.locator('.cm-item--cursor')).toHaveAttribute('data-menu-item', id);
  await press(page, 'Enter', 200);
}

/**
 * THE FLOOR PROBE (TV): every own-text element under `root` against `--con-t-floor` × the rem — zoom-aware, SVG out.
 * Read AT REST (`readSettled`): which elements paint is a box question, and a deck still arriving answers it half-way.
 */
async function belowFloor(page: Page, root: string): Promise<{floorPx: number, below: Array<string>, texts: number}> {
  return readSettled(page, () => page.evaluate((sel) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const token = getComputedStyle(document.documentElement).getPropertyValue('--con-t-floor').trim();
    const floorPx = (token.endsWith('rem') ? parseFloat(token) : 0.8) * rem;
    const below: Array<string> = [];
    let texts = 0;
    for (const scope of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      for (const el of Array.from(scope.querySelectorAll<HTMLElement>('*'))) {
        const own = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');
        if (!own || el.closest('svg') !== null) {
          continue;
        }
        const box = el.getBoundingClientRect();
        if (box.width === 0 || box.height === 0 || getComputedStyle(el).visibility === 'hidden') {
          continue;
        }
        texts++;
        const z = (el as unknown as {currentCSSZoom?: number}).currentCSSZoom ?? 1;
        const px = parseFloat(getComputedStyle(el).fontSize) * z;
        if (px + 0.5 < floorPx) {
          below.push(`${String(el.className).split(' ')[0] || el.tagName} «${(el.textContent ?? '').trim().slice(0, 24)}» ${px.toFixed(1)}px`);
        }
      }
    }
    return {floorPx, below, texts};
  }, root), {message: `the type floor under ${root}`});
}

/** The decks of the creator, by the root each one renders (RB walks them in this order). */
const DECK_ROOT: Readonly<Record<string, string>> = {rules: '.cm-rules', expansions: '.cm-exp', map: '.cm-maps__stage'};

/** RB onto the creator's `deck` — pressed again only while that deck's own root has not come up. */
async function toDeck(page: Page, deck: string): Promise<void> {
  await pressUntil(page, 'KeyE', async () => await page.locator(DECK_ROOT[deck]).count() > 0, {tries: 3, settleMs: 500});
}

/** One frame of the lobby phrase: the menu column's opacity, the screen plate's transform / opacity, every card's opacity. */
type PhraseFrame = {items: number, plate: string | null, plateOp: number | null, cards: Array<number>};
function lobbyPhraseReader(): PhraseFrame {
  const items = document.querySelector('.cm-menu__items');
  const plate = document.querySelector('.cm-screen__plate');
  return {
    items: items === null ? -1 : parseFloat(getComputedStyle(items).opacity),
    plate: plate === null ? null : getComputedStyle(plate).transform,
    plateOp: plate === null ? null : parseFloat(getComputedStyle(plate).opacity),
    cards: Array.from(document.querySelectorAll('.cm-lcard')).map((c) => parseFloat(getComputedStyle(c).opacity)),
  };
}

/** The screen plate's computed transform (null while no plate stands). */
function lobbyPlateTransform(): string | null {
  const plate = document.querySelector('.cm-screen__plate');
  return plate === null ? null : getComputedStyle(plate).transform;
}

/** The creator's prelude tile: its server total and its painted value (`none` while the tile is absent). */
function preludeTileReading(): string {
  const tile = document.querySelector('.cm-expdeck [data-deck-tile="preludes"]');
  return `${tile?.getAttribute('data-deck-total') ?? 'none'}|${tile?.querySelector('.cm-meter__value')?.textContent?.trim() ?? ''}`;
}

/** The phrase is over: no finite animation still running anywhere on the page (an ambient loop is not a phrase). */
async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity), undefined, {timeout: 15_000});
}

function overflowWarnings(page: Page): Array<string> {
  const warnings: Array<string> = [];
  page.on('console', (m) => {
    if (m.text().includes('[console-overflow]')) {
      warnings.push(m.text().slice(0, 200));
    }
  });
  return warnings;
}

for (const preset of PRESETS) {
  test.describe(`TR68 the pregame showcase · ${preset.id}`, () => {
    test.use({viewport: preset.viewport});

    test(`A — «Мои партии» is a SCREEN of game cards (${preset.id})`, async ({page, request}) => {
      test.setTimeout(240_000);
      const overflow = overflowWarnings(page);
      await createGames(request, NAME);
      await seedIdentity(page, NAME);
      await toMenu(page, preset);
      await openItem(page, 'games');
      const screen = page.locator('[data-lobby-screen="games"]');
      await expect(screen).toBeVisible();
      await expect(page.locator('.cm-lcard[data-lobby-card="game"]').first()).toBeVisible({timeout: 60_000});
      await expect.poll(() => page.locator('.cm-lcard[data-lobby-card="game"]').count(), {timeout: 30_000}).toBeGreaterThanOrEqual(2);
      await expect.poll(() => page.locator('.cm-overlay').count(), {message: 'never a dialog'}).toBe(0);
      await settled(page);
      // The showcase's facts AT REST (two equal reads a frame apart) — the cards' wave is a box still moving.
      const facts = await readSettled(page, () => page.evaluate(() => {
        const tenth = (v: number) => Math.round(v * 10) / 10;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const scr = document.querySelector('.cm-screen')!.getBoundingClientRect();
        const cards = Array.from(document.querySelectorAll<HTMLElement>('.cm-lcard[data-lobby-card="game"]'));
        const card = cards[0].getBoundingClientRect();
        return {
          share: Math.round((scr.width * scr.height) / (vw * vh) * 10_000) / 10_000,
          miniatures: cards.filter((c) => c.querySelector('.cm-lcard__map .map-fp') !== null).length,
          cards: cards.length,
          cutNames: cards.map((c) => c.querySelector<HTMLElement>('.cm-lcard__name')!)
            .filter((n) => n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1).map((n) => n.textContent),
          cardBox: {x: tenth(card.x), y: tenth(card.y), width: tenth(card.width), height: tenth(card.height)},
          docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      }), {message: 'the games screen'});
      expect(facts.share, `the screen fills the opening (${JSON.stringify(facts)})`).toBeGreaterThan(0.55);
      expect(facts.miniatures, 'every game card draws its board').toBe(facts.cards);
      expect(facts.cutNames, 'no name is cut while its card has room').toEqual([]);
      expect(facts.docOverflowX).toBeLessThanOrEqual(1);
      if (preset.id === 'tv4k') {
        const floor = await belowFloor(page, '.cm-screen');
        expect(floor.below, `nothing under the couch floor (${floor.floorPx}px, ${floor.texts} texts)`).toEqual([]);
        expect(facts.cardBox.width, 'a card of the showcase, not a row').toBeGreaterThan(900);
      }
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-a-games.png`});
      expect(overflow, 'no console overflow').toEqual([]);
      // A enters the card under the cursor (the curtain → the game).
      await Promise.all([
        page.waitForURL(/player\?id=/, {timeout: 60_000}),
        press(page, 'Enter', 300),
      ]);
    });

    test(`B — the honest states stand on the stage (${preset.id})`, async ({page}) => {
      test.setTimeout(180_000);
      await seedIdentity(page, `Nobody-${Date.now()}`);
      await toMenu(page, preset);
      await openItem(page, 'games');
      await expect(page.locator('[data-lobby-state="empty"]'), 'a fresh name: «no games yet», on the stage').toBeVisible({timeout: 60_000});
      await settled(page);
      await expect.poll(() => page.locator('.cm-overlay').count()).toBe(0);
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-b-empty.png`});
      // The listing fails: «could not load», never «no games».
      await page.route('**/api/games/joinable**', (route) => route.fulfill({status: 500, body: 'down'}));
      await press(page, 'Escape', 600);
      await toMenu(page, preset);
      await openItem(page, 'games');
      await expect(page.locator('[data-lobby-state="error"]'), 'a failed listing names itself').toBeVisible({timeout: 60_000});
      await settled(page);
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-b-error.png`});
      if (preset.id === 'tv4k') {
        expect((await belowFloor(page, '.cm-screen')).below).toEqual([]);
      }
    });

    test(`C — «Мои кампании»: the campaign card, its name whole, its route; A opens the map (${preset.id})`, async ({page, request}) => {
      test.setTimeout(180_000);
      const {name} = await createCampaign(request);
      // …and four more: a campaign's name is the SERVER's (a dealt one), and the column's law below is asked of every
      // card whatever it was dealt — five names make a long one (two lines on the card) the likely case, never a claim.
      for (let i = 0; i < 4; i++) {
        await createCampaign(request);
      }
      await seedIdentity(page, NAME);
      await toMenu(page, preset);
      await openItem(page, 'campaigns');
      const card = page.locator('.cm-lcard.cm-camp', {hasText: name});
      await expect(card).toHaveCount(1, {timeout: 60_000});
      await expect.poll(() => page.locator('.cm-overlay').count()).toBe(0);
      await settled(page);
      const cut = await readSettled(page,
        () => card.locator('.cm-lcard__name').evaluate((n) => n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1),
        {message: 'the campaign\'s name'});
      expect(cut, 'the campaign\'s name is never cut while the card has room').toBe(false);
      // EVERY CARD'S COLUMN HOLDS ITS ROWS WHOLE (the screen census on the couch's 4K, 2026-12-08: under a name of two
      // lines and a state of two lines the crew's pills stood cut in half — the one row of the column that may shrink
      // shrank by what the others overran). A crew row stands whole or leaves whole; no column is longer than its card.
      const columns = await readSettled(page, () => page.evaluate(() => Array.from(document.querySelectorAll('.cm-lcard.cm-camp')).map((el) => {
        const body = el.querySelector<HTMLElement>('.cm-lcard__body');
        const crew = el.querySelector<HTMLElement>('.cm-lcard__crew');
        const title = el.querySelector<HTMLElement>('.cm-lcard__name');
        const shown = crew !== null && getComputedStyle(crew).display !== 'none';
        return {
          name: (title?.textContent ?? '').trim(),
          lines: title === null ? 0 : Math.round(title.offsetHeight / (parseFloat(getComputedStyle(title).lineHeight) || 1)),
          fit: body?.getAttribute('data-fit') ?? '',
          over: body === null ? 0 : body.scrollHeight - body.clientHeight,
          crewCut: shown && crew !== null ? crew.scrollHeight - crew.clientHeight : 0,
        };
      })), {message: 'the columns of the campaign cards'});
      const told = columns.map((c) => `«${c.name}» ${c.lines} line(s), fit «${c.fit}», over ${c.over}, crew −${c.crewCut}`).join(' · ');
      console.log(`[lobby columns ${preset.id}] ${told}`);
      // (At least the five made here: every campaign of a run is Alice's, and the run's server keeps them all — the
      // stand's deck frame met ten. The law below is asked of every card the lobby shows.)
      expect(columns.length, 'the five campaigns made here stand, among whatever else the run made').toBeGreaterThanOrEqual(5);
      expect(columns.filter((c) => c.crewCut > 1).map((c) => c.name), `no crew row is cut: it stands whole or leaves whole · ${told}`).toEqual([]);
      expect(columns.filter((c) => c.over > 1).map((c) => c.name), `no column is longer than its card · ${told}`).toEqual([]);
      await expect(card.locator('.cm-lcard__node'), 'the route: one node per mission').toHaveCount(4);
      await expect(card.locator('.cm-lcard__node--current')).toHaveCount(1);
      await expect(card.locator('.cm-lcard__map .map-fp')).toHaveCount(1);
      if (preset.id === 'tv4k') {
        expect((await belowFloor(page, '.cm-screen')).below).toEqual([]);
      }
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-c-campaigns.png`});
      await card.hover();
      await press(page, 'Enter', 300);
      await page.waitForSelector('.cmap', {timeout: 60_000});
    });

    test(`D — the phrase: the column recedes, the plate unfolds out of the item, the cards wave in; B plays it back (${preset.id})`, async ({page, request}) => {
      test.setTimeout(180_000);
      await createGames(request, NAME);
      await seedIdentity(page, NAME);
      await toMenu(page, preset);
      // Cards on screen once (the list cached), so the phrase plays over real cards.
      await openItem(page, 'games');
      await expect(page.locator('.cm-lcard[data-lobby-card="game"]').first()).toBeVisible({timeout: 60_000});
      await press(page, 'Escape', 200);
      await expect(page.locator('.cm-screen')).toHaveCount(0, {timeout: 10_000});
      await expect(page.locator('.cm-item--cursor')).toHaveAttribute('data-menu-item', 'games');
      // THE WITNESS — the phrase recorded off the product's own writes and frames, armed before the press. `settled`:
      // each sample is the state a task LEAVES (a frame can paint it), never one caught between two writes of a task —
      // the claims below are about painted frames.
      const phraseWitness = await armWitness(page, 'lobby-phrase', lobbyPhraseReader, {settled: true, max: 20_000});
      await press(page, 'Enter', 200);
      await expect(page.locator('.cm-lcard[data-lobby-card="game"]').first()).toBeVisible({timeout: 30_000});
      await expect.poll(async () => {
        const last = await phraseWitness.last();
        return last !== undefined && last.cards.length > 0 && last.cards.every((o) => o > 0.99);
      }, {timeout: 10_000}).toBe(true);
      const recorded = await phraseWitness.stop();
      const t0 = recorded[0]?.t ?? 0;
      const phrase = recorded.map((s) => ({t: s.t - t0, ...s.v}));
      const dump = JSON.stringify(phrase.filter((_, i) => i % 3 === 0).slice(0, 60));
      // The column RECEDES through intermediate values (never a cut).
      expect(phrase.some((s) => s.items > 0.08 && s.items < 0.92), `the column recedes progressively (${dump})`).toBe(true);
      // The plate UNFOLDS: its first painted sample is a transform out of the item, its last the identity.
      const plates = phrase.filter((s) => s.plate !== null);
      // The recorder's own liveness (it keeps DISTINCT states, never frames): only a dead recorder fails it.
      expect(plates.length, 'the plate was sampled').toBeGreaterThan(0);
      expect(plates.some((s) => s.plate !== 'none' && /matrix/.test(s.plate!)), `the plate unfolds out of the item (${dump})`).toBe(true);
      expect(plates[plates.length - 1].plate === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(plates[plates.length - 1].plate!), 'the plate lands at rest').toBe(true);
      // The cards come in a WAVE: in every frame that caught them on their way the first is ahead of the last. (Never «in two
      // frames»: a page that paints three frames of the whole phrase shows the wave INSIDE one of them — 1.00 · 0.99 · 0.92 · 0.70.)
      expect(phrase.some((s) => (s.cards[0] ?? 0) > 0.5), `the first card surfaced (${dump})`).toBe(true);
      const onTheirWay = phrase.filter((s) => s.cards.length > 1 && s.cards.some((o) => o > 0.02 && o < 0.98));
      expect(onTheirWay.filter((s) => s.cards[0] <= s.cards[s.cards.length - 1]), `the cards surface in turn (${dump})`).toEqual([]);
      // B — the same phrase back, the cursor on the same item.
      await press(page, 'Escape', 200);
      await expect(page.locator('.cm-screen')).toHaveCount(0, {timeout: 10_000});
      await expect(page.locator('.cm-item--cursor')).toHaveAttribute('data-menu-item', 'games');
      await expect.poll(() => page.locator('.cm-menu__items').evaluate((el) => parseFloat(getComputedStyle(el).opacity)), {timeout: 5_000}).toBeGreaterThan(0.99);
    });

    test(`E — the creator: illustrated modes, the crew a row, the decks fill the opening (${preset.id})`, async ({page}) => {
      test.setTimeout(240_000);
      const overflow = overflowWarnings(page);
      await seedIdentity(page, NAME);
      await toMenu(page, preset);
      await openItem(page, 'create');
      await page.waitForSelector('.cm-mode__tile', {timeout: 30_000});
      await settled(page);
      await expect(page.locator('.cm-mode__tile[data-mode="single"] .cm-mode__art .map-fp')).toHaveCount(1);
      await expect(page.locator('.cm-mode__tile[data-mode="campaign"] .cm-mode__stop .map-fp')).toHaveCount(4);
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-e-mode.png`});
      if (preset.id === 'tv4k') {
        expect((await belowFloor(page, '.cm-create')).below, 'the mode tiles on the floor').toEqual([]);
      }
      await press(page, 'Enter', 600); // «Отдельная партия»
      await page.waitForSelector('.cm-crew', {timeout: 30_000});
      await settled(page);
      const crew = await readSettled(page, () => page.evaluate(() => {
        const deck = document.querySelector('.cm-create__deck')!.getBoundingClientRect();
        const cards = Array.from(document.querySelectorAll('.cm-crew .cm-row'));
        const rows = cards.map((r) => r.getBoundingClientRect());
        return {
          deckH: deck.height, tops: rows.map((r) => Math.round(r.top)), heights: rows.map((r) => r.height),
          over: cards.map((c) => Math.max(0, c.scrollHeight - c.clientHeight - 1)),
        };
      }), {message: 'the crew deck'});
      if (preset.id !== 'deck') {
        expect(new Set(crew.tops).size, `the crew stands in a ROW (${JSON.stringify(crew)})`).toBe(1);
        expect(Math.min(...crew.heights) / crew.deckH, 'a seat card is a card, not a strip').toBeGreaterThan(0.4);
        expect(Math.max(...crew.over), 'what a card says stands inside it').toBe(0);
      }
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-e-crew.png`});
      const decks: Array<string> = ['crew'];
      for (const deck of ['rules', 'expansions', 'map']) {
        await toDeck(page, deck); // RB
        decks.push(deck);
        await settled(page);
        await page.screenshot({path: `screenshots/tr68/${preset.id}/after-e-${deck}.png`});
        if (preset.id === 'tv4k') {
          expect((await belowFloor(page, '.cm-create')).below, `the ${deck} deck on the floor`).toEqual([]);
        }
        if (deck === 'rules' && preset.id !== 'deck') {
          const lefts = await readSettled(page,
            () => page.evaluate(() => new Set(Array.from(document.querySelectorAll('.cm-rules .cm-row')).map((r) => Math.round(r.getBoundingClientRect().left))).size),
            {message: 'the rules deck\'s columns'});
          expect(lefts, 'the rules stand in two columns').toBe(2);
        }
        if (deck === 'expansions' && preset.id !== 'deck') {
          await expect(page.locator('.cm-exp__desc').first(), 'an expansion says what it adds').toBeVisible();
        }
        if (deck === 'map') {
          // THE MAP SHOWCASE (P44 · ER): a grid solved from the stage — every map on the page INSIDE the stage (the
          // carousel once parked the cursor ~2560 px past the edge), four columns on the TV, the dossier beside it.
          const geo = await readSettled(page, () => page.evaluate(() => {
            const stage = document.querySelector('.cm-maps__stage')!.getBoundingClientRect();
            const tiles = Array.from(document.querySelectorAll('.cm-map')).map((t) => t.getBoundingClientRect());
            const tol = 0.04 * stage.height;
            return {
              count: tiles.length,
              outside: tiles.filter((r) => r.left < stage.left - tol || r.right > stage.right + tol || r.top < stage.top - tol || r.bottom > stage.bottom + tol).length,
              cols: Number(document.querySelector<HTMLElement>('[data-map-showcase]')?.dataset.mapCols ?? 0),
            };
          }), {message: 'the map showcase'});
          expect(geo.outside, `every map inside the stage (${JSON.stringify(geo)})`).toBe(0);
          if (preset.id === 'tv4k') {
            // Random-all + eleven boards — Arabia Terra (BF4) joined the creator on 2026-11-05 (`PREMIUM_MAPS`).
            expect(geo.count, 'the twelve maps on one page').toBe(12);
            expect(geo.cols, 'a grid of four columns').toBe(4);
            await expect(page.locator('[data-map-dossier]'), 'the cursored map\'s dossier').toBeVisible();
          }
        }
      }
      expect(overflow, `no console overflow on ${decks.join(' / ')}`).toEqual([]);
    });

    test(`F — the overlays stand on the floor: the participant editor, the keyboard, the launch plate (${preset.id})`, async ({page}) => {
      test.setTimeout(240_000);
      await seedIdentity(page, NAME);
      await toMenu(page, preset);
      await openItem(page, 'create');
      await page.waitForSelector('.cm-mode__tile', {timeout: 30_000});
      await press(page, 'Enter', 600);
      await page.waitForSelector('.cm-crew', {timeout: 30_000});
      // The second seat (unnamed) → the editor.
      await press(page, preset.id === 'deck' ? 'ArrowDown' : 'ArrowRight', 300);
      await press(page, 'Enter', 600);
      await page.waitForSelector('.cm-overlay .cm-fields', {timeout: 15_000});
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-f-editor.png`});
      if (preset.id === 'tv4k') {
        expect((await belowFloor(page, '.cm-overlay')).below, 'the editor on the floor').toEqual([]);
      }
      await press(page, 'Enter', 600); // the name → the keyboard
      await page.waitForSelector('.cm-vk-panel', {timeout: 15_000});
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-f-keyboard.png`});
      if (preset.id === 'tv4k') {
        expect((await belowFloor(page, '.cm-vk-panel')).below, 'the keyboard\'s lines on the floor').toEqual([]);
      }
      for (const key of ['KeyB', 'KeyO', 'KeyB']) {
        await page.keyboard.type(key.slice(3).toLowerCase());
      }
      await page.locator('.cm-vk__key--done').click();
      await expect(page.locator('.cm-vk-panel')).toHaveCount(0, {timeout: 10_000});
      await press(page, 'Escape', 500); // close the editor
      await press(page, 'KeyX', 800); // X — the launch
      const plate = page.locator('.cm-overlay--launch');
      await expect(plate, 'the launch plate (names filled)').toBeVisible({timeout: 15_000});
      await expect(plate.locator('.cm-launchc__board .map-fp'), 'the board is the plate\'s hero').toHaveCount(1);
      await page.screenshot({path: `screenshots/tr68/${preset.id}/after-f-launch.png`});
      if (preset.id === 'tv4k') {
        expect((await belowFloor(page, '.cm-overlay--launch')).below, 'the launch plate on the floor').toEqual([]);
      }
      await press(page, 'Escape', 400);
    });
    test(`I — the deck is visible before launch: the server's count, live on a toggle, the plates' chips (${preset.id})`, async ({page}) => {
      test.setTimeout(240_000);
      const overflow = overflowWarnings(page);
      // The creator's own asks — every answer the meter can read is captured here, the chips compared against the last.
      const answers: Array<{body: Record<string, unknown>, model: {
        projects: {total: number}, corporations: {total: number}, preludes: {total: number},
        contributions: Record<string, Record<string, number>>,
      }}> = [];
      page.on('response', async (res) => {
        if (res.url().includes('/api/deck-composition') && res.request().method() === 'PUT' && res.ok()) {
          answers.push({body: JSON.parse(res.request().postData() ?? '{}'), model: await res.json()});
        }
      });
      await seedIdentity(page, NAME);
      await toMenu(page, preset);
      await openItem(page, 'create');
      await page.waitForSelector('.cm-mode__tile', {timeout: 30_000});
      await press(page, 'Enter', 600);
      await page.waitForSelector('.cm-crew', {timeout: 30_000});
      // RB twice — crew → rules → expansions, each press verified by the deck it brings up.
      await toDeck(page, 'rules');
      await toDeck(page, 'expansions');
      await page.waitForSelector('.cm-exp', {timeout: 15_000});
      const meter = page.locator('.cm-expdeck [data-deck-meter]');
      await expect(meter, 'the deck head carries the meter').toHaveCount(1);
      await expect(meter.locator('[data-deck-tile="projects"]'), 'the server answered').toHaveAttribute('data-deck-total', /^[1-9]\d*$/, {timeout: 15_000});
      await settled(page);

      // A toggle is answered in place: «Прелюдия» flips the prelude total, RECORDED from before the click (every state a
      // task leaves — a frame can paint it) — never blank, never «…».
      const preludeOn = await page.locator('.cm-exp[data-exp="prelude"]').evaluate((el) => el.classList.contains('cm-exp--on'));
      const tileWitness = await armWitness(page, 'prelude-tile', preludeTileReading, {settled: true});
      await page.locator('.cm-exp[data-exp="prelude"]').click();
      // The answer to THIS toggle (an ask already in flight may land after the click — it is not ours).
      const ours = () => [...answers].reverse().find((a) => (a.body.expansions as Record<string, boolean>).prelude === !preludeOn);
      await expect.poll(() => ours() !== undefined, {timeout: 15_000}).toBe(true);
      await expect(meter.locator('[data-deck-tile="preludes"]'), 'the tile reads the answer to the toggle')
        .toHaveAttribute('data-deck-total', String(ours()!.model.preludes.total), {timeout: 10_000});
      await settled(page);
      const samples = (await tileWitness.stop()).map((s) => s.v);
      const totals = [...new Set(samples.map((s) => s.split('|')[0]))];
      expect(samples.every((s) => !s.startsWith('none') && s.split('|')[1] !== '' && !s.includes('…')), `never blank, never «…»: ${samples.join(' ')}`).toBe(true);
      expect(totals.length, `the prelude total moved: ${totals.join(' → ')}`).toBeGreaterThanOrEqual(2);
      const last = ours()!.model;
      expect(last.preludes.total > 0, 'Prelude now ON → a prelude deck; now OFF → none (the Valley Trust pile is no deck)').toBe(!preludeOn);

      if (preset.id !== 'deck') {
        // Every chip on every plate is the server's count BY ORIGIN (the cards the expansion prints), number for number.
        const chips = await page.locator('.cm-exp [data-exp-chip]').evaluateAll((els) => els.map((el) => ({
          exp: el.closest('[data-exp]')?.getAttribute('data-exp') ?? '',
          id: el.getAttribute('data-exp-chip') ?? '',
          amount: Number(el.getAttribute('data-exp-chip-amount')),
        })));
        expect(chips.length, 'the plates carry their chips').toBeGreaterThan(3);
        for (const chip of chips) {
          expect(chip.amount, `${chip.exp} · ${chip.id}`).toBe(last.contributions[chip.exp][chip.id]);
        }
        // Turmoil Redux without Colonies: its dependency chip turns red (and says so by its mark, not colour alone).
        const set = async (id: string, on: boolean) => {
          const plate = page.locator(`.cm-exp[data-exp="${id}"]`);
          if (await plate.evaluate((el) => el.classList.contains('cm-exp--on')) !== on) {
            await plate.click();
          }
        };
        // A card that merely REQUIRES Colonies is not the Colonies' (the owner, 2026-10-21): Redux on or off, their chips stand.
        // Two answers that differ by Redux ALONE — the Colonies' contribution is the same in both.
        await set('colonies', true);
        const answerFor = (redux: boolean, like?: Record<string, boolean>) => [...answers].reverse().find((a) => {
          const e = a.body.expansions as Record<string, boolean>;
          return e.colonies === true && e.turmoilRedux === redux &&
            (like === undefined || Object.keys(like).every((k) => k === 'turmoilRedux' || like[k] === e[k]));
        });
        await set('turmoilRedux', false);
        await expect.poll(() => answerFor(false) !== undefined, {timeout: 15_000}).toBe(true);
        const withoutRedux = answerFor(false)!;
        await set('turmoilRedux', true);
        const like = withoutRedux.body.expansions as Record<string, boolean>;
        await expect.poll(() => answerFor(true, like) !== undefined, {timeout: 15_000}).toBe(true);
        expect(answerFor(true, like)!.model.contributions.colonies, 'Redux toggled — the Colonies\' count stands')
          .toEqual(withoutRedux.model.contributions.colonies);
        // The colony line names the POOL, never «N of M».
        await expect(page.locator('.cm-expdeck [data-deck-extra="colonies"]')).toHaveText(/^\d+ колони(я|и|й)$/);
        await set('colonies', false);
        const needs = page.locator('.cm-exp[data-exp="turmoilRedux"] [data-exp-needs="colonies"]');
        await expect(needs).toHaveClass(/cm-exp__needs--unmet/);
        await expect(needs.locator('.cm-exp__needs-mark')).toHaveText('!');
        await expect(page.locator('.cm-launch .cm-issues__row'), 'the briefing names the blocker').toContainText([/Колонии/]);
        await set('colonies', true);
        await expect(needs).not.toHaveClass(/cm-exp__needs--unmet/);
        await expect(page.locator('.cm-launch [data-deck-meter]'), 'the briefing reads the same meter').toHaveCount(1);
        // The briefing FITS (the owner, 2026-10-21): all nine expansions on (Prelude 2 joined 2026-11-05) — the marks on ONE
        // row, no scroll in the dossier, and no second launch button (the verb is the command bar's X alone).
        for (const id of ['corpera', 'prelude', 'prelude2', 'venus', 'colonies', 'promo', 'ares', 'deltaProject', 'turmoilRedux']) {
          await set(id, true);
        }
        await settled(page);
        await page.screenshot({path: `screenshots/tr68/${preset.id}/after-i-all-expansions.png`});
        const marks = await readSettled(page,
          () => page.locator('.cm-launch__icons img').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top))),
          {message: 'the briefing\'s marks'});
        expect(marks.length, 'nine marks').toBe(9);
        expect(new Set(marks).size, `the marks hold one row: ${marks.join(' ')}`).toBe(1);
        const fit = await readSettled(page,
          () => page.locator('.cm-launch__scroll .con-scroll-area__viewport').evaluate((el) => ({over: el.scrollHeight - el.clientHeight, height: el.clientHeight})),
          {message: 'the briefing\'s fit'});
        expect(fit.over, `the briefing overflows by ${fit.over}px of ${fit.height}`).toBeLessThanOrEqual(0);
        await expect(page.locator('.cm-launch .con-scroll-area--overflowing')).toHaveCount(0);
        await expect(page.locator('.cm-launch button'), 'the briefing is a readout').toHaveCount(0);
        if (preset.id === 'tv4k') {
          await settled(page);
          expect((await belowFloor(page, '.cm-create')).below, 'the meter and the chips on the floor').toEqual([]);
        }
      } else {
        const lines = await readSettled(page, () => meter.evaluate((el) => {
          const tiles = Array.from(el.querySelectorAll('[data-deck-tile]')).map((t) => Math.round(t.getBoundingClientRect().top));
          return new Set(tiles).size;
        }), {message: 'the Deck meter\'s lines'});
        expect(lines, 'the Deck: the totals stand in ONE line').toBe(1);
        await expect(page.locator('.cm-exp [data-exp-chips]').first(), 'the Deck plate stays one line').toBeHidden();
      }
      expect(overflow, 'no console overflow on the expansions deck').toEqual([]);
    });
  });
}

test.describe('TR68 the pregame showcase · reduced motion', () => {
  test.use({viewport: {width: 1920, height: 1080}});
  test('H — the screen arrives in place, no camera on the plate', async ({page, request}) => {
    test.setTimeout(120_000);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await createGames(request, NAME);
    await seedIdentity(page, NAME);
    await toMenu(page, PRESETS[0]);
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
    // The plate's every painted transform, recorded from before the door opens to the screen at rest.
    const plateWitness = await armWitness(page, 'lobby-plate', lobbyPlateTransform, {settled: true});
    await openItem(page, 'games');
    await expect(page.locator('[data-lobby-screen="games"]')).toBeVisible();
    // The recorder's own liveness: the plate was recorded at all (it keeps distinct states, never frames).
    await plateWitness.waitFor((t) => t !== null, {timeoutMs: 5_000, message: 'the plate was recorded'});
    // The window ends on the END STATE — the arrival over (no finite motion left) — never on a count of samples.
    await settled(page);
    const plates = (await plateWitness.stop()).map((s) => s.v).filter((t): t is string => t !== null);
    expect(plates.filter((t) => t !== 'none' && !/matrix\(1, 0, 0, 1, 0, 0\)/.test(t)), 'no scale of the plate under reduced motion').toEqual([]);
  });
});
