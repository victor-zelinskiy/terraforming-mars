import {test, expect, Page, APIRequestContext} from './consoleTest';
import {NO_PAYMENT, bootFixture, cinematicBeat, createGameWithCards, fetchPlayerModel, openConsole, press, pressUntil, seedGameOverApi, sendPlayerInput,
  settle, soloGameConfig,
} from './consoleStart';
import {auditLayout} from './layoutAudit';
import {armWitness} from './witness';

/**
 * SUPERCAPACITORS — the optional production-phase energy→heat conversion as a
 * PREMIUM CONTEXTUAL PROMPT (docs/claude/energy-heat-conversion.md § console
 * conversion prompt), verified on the real surface:
 *
 *   source context (kicker «ЭФФЕКТ ПРОИЗВОДСТВА» + the docked card) → headline
 *   + demoted ask → the compact dial (no in-panel hint duplication) → the
 *   two-sided current→after preview (neutral at 0, live deltas past it) → the
 *   commit verb that names the operation on A → collapse/resume keeps the safe
 *   0 → the COMMIT HANDOFF: the prompt surface LEAVES, the existing rail
 *   transition plays on the freed stage, and the NEXT prompt (the research
 *   buy) is admitted strictly after — with the counters carrying EXACTLY one
 *   conversion (a double press is absorbed by the commit lock).
 *
 * The road is the API one end to end (the walk is setup, never the subject):
 * the pregame is seeded, the play and the pass are POSTed over the same
 * player/input endpoint the real client uses, and the console then opens
 * FRESH on the standing prompt — which doubles as the reconnect case. Only
 * the prompt itself is driven with the keyboard: that IS the subject.
 */

test.use({viewport: {width: 1920, height: 1080}});

test('Supercapacitors: premium conversion prompt → rail handoff → next prompt after', async ({page, request}) => {
  test.setTimeout(300_000);

  // Supercapacitors guaranteed on top of the project deck (the dev mechanism —
  // Deck.putOnTop via customProjectCards); the seeder buys it into hand and
  // stops on the action menu.
  const playerId = await createGameWithCards(request, ['Supercapacitors'], {
    config: soloGameConfig({
      expansions: {promo: true},
      customProjectCards: ['Supercapacitors'],
    }),
  });
  await seedGameOverApi(request, playerId, {cards: ['Supercapacitors']});

  // PLAY the card and PASS the generation over the API — the same endpoint and
  // responses the real client posts. The pass branch is found by its BUTTON
  // LABEL, a raw English server constant on the wire (`Player.passOption()`),
  // never a rendered (translatable) title.
  let model = await fetchPlayerModel(request, playerId);
  type MenuOption = {type: string, buttonLabel?: string};
  const menu = (model.waitingFor?.options ?? []) as Array<MenuOption>;
  const playIdx = menu.findIndex((o) => o.type === 'projectCard');
  expect(playIdx, 'the action menu offers a card play').toBeGreaterThanOrEqual(0);
  model = await sendPlayerInput(request, playerId, {
    type: 'or', index: playIdx,
    response: {type: 'projectCard', card: 'Supercapacitors', payment: {...NO_PAYMENT, megacredits: 4}},
  });
  const menu2 = (model.waitingFor?.options ?? []) as Array<MenuOption>;
  const passIdx = menu2.findIndex((o) => o.buttonLabel === 'Pass');
  expect(passIdx, 'the action menu offers the pass branch').toBeGreaterThanOrEqual(0);
  model = await sendPlayerInput(request, playerId, {type: 'or', index: passIdx, response: {type: 'option'}});
  expect(model.waitingFor?.type, 'the pass ends the generation onto the conversion prompt').toBe('amount');

  // Open the console FRESH on the standing prompt (the reconnect case). The
  // API-answered pregame leaves its purchases undelivered, so the shell first
  // replays the intake reveal, then ANNOUNCES the mandatory decision — drive
  // both with A until the conversion prompt owns the stage.
  await openConsole(page, playerId);
  const convert = page.locator('.con-convert');
  const asks = page.locator('.con-reveal, .con-mandatory');
  for (let i = 0; i < 40 && await convert.count() === 0; i++) {
    // The next surface the walk answers with A (the intake reveal, the plate) — or the prompt itself — is WAITED for,
    // never slept on.
    await expect.poll(async () => await convert.count() > 0 || await asks.count() > 0,
      {timeout: 30_000, message: 'a reveal, the plate or the conversion prompt stands'}).toBe(true);
    if (await convert.count() === 0) {
      await press(page, 'Enter', 1100);
    }
  }
  await expect(convert).toHaveCount(1);

  // ── SOURCE CONTEXT + HEADLINE (the caps are CSS text-transform, so the
  //    copy is matched case-insensitively on the translation itself) ──────
  await expect(page.locator('.con-task .con-prompt-head__category')).toContainText(/эффект производства/i);
  await expect(page.locator('.con-task .con-prompt-head__title')).toContainText(/преобразование энергии/i);
  await expect(page.locator('.con-task__subtext')).toContainText(/сколько энергии/i);
  await expect.poll(() => page.locator('.con-task .con-src').count(), {message: 'the source dock (Supercapacitors) is docked'}).toBeGreaterThan(0);

  // ── THE DIAL AT THE SAFE 0 (testMode stock: 0 / 500) ──────────────────
  await expect(page.locator('.con-convert__dial')).toHaveCount(1);
  await expect(page.locator('.con-convert__value')).toHaveText('0');
  await expect(page.locator('.con-convert__preview--neutral')).toHaveCount(1);
  await expect(page.locator('.con-convert__note')).toContainText(/без изменений/i);
  const bar = page.locator('.con-cmdbar');
  await expect(bar).toContainText(/не преобразовывать/i);
  // No duplicated dial hints inside the panel — the bar is the one source.
  await expect.poll(() => page.locator('.con-convert .gp-glyph').count()).toBe(0);
  // The rail marks the two stock rows the decision is about (values untouched).
  await expect(page.locator('.con-res__row--energy.con-res__row--conv-watch')).toHaveCount(1);
  await expect(page.locator('.con-res__row--heat.con-res__row--conv-watch')).toHaveCount(1);
  const energyBefore = Number((await page.locator('.con-res__row--energy .con-res__value').innerText()).trim());
  const heatBefore = Number((await page.locator('.con-res__row--heat .con-res__value').innerText()).trim());

  // ── COLLAPSE / RESUME: a dialed value is never carried into a resume —
  //    the prompt re-opens at the SAFE 0 with its full context and range. ──
  await press(page, 'ArrowRight', 320);
  await expect(page.locator('.con-convert__value')).toHaveText('1');
  await press(page, 'Escape', 1500);
  await expect(convert).toHaveCount(0);
  const restoreCard = page.locator('.con-mandatory');
  await expect(restoreCard).toContainText(/эффект производства/i);
  await expect(restoreCard).toContainText(/суперконденсаторы/i);
  await press(page, 'Enter', 1600);
  await expect(convert).toHaveCount(1);
  await expect(page.locator('.con-convert__value')).toHaveText('0');

  // ── DIAL TO 2: the preview goes LIVE — both sides, one operation ──────
  await press(page, 'ArrowRight', 320);
  await press(page, 'ArrowRight', 320);
  await expect(page.locator('.con-convert__value')).toHaveText('2');
  await expect(page.locator('.con-convert__preview--neutral')).toHaveCount(0);
  await expect(page.locator('.con-convert__row--from .con-convert__delta')).toContainText('-2');
  await expect(page.locator('.con-convert__row--to .con-convert__delta')).toContainText('+2');
  await expect(page.locator('.con-convert__row--from')).toContainText(String(energyBefore - 2));
  await expect(page.locator('.con-convert__row--to')).toContainText(String(heatBefore + 2));
  await expect(bar).toContainText(/преобразовать 2/i);
  // The real rail still shows the PRE-commit values — the preview never leaks.
  await expect(page.locator('.con-res__row--energy .con-res__value')).toHaveText(String(energyBefore));

  // Production income lands on the same commit (after the conversion) — the
  // final counters owe it too.
  const prodOf = async (row: string): Promise<number> => {
    const t = (await page.locator(`.con-res__row--${row} .con-res__prod`).innerText()).trim();
    return Number.parseInt(t.replace('+', ''), 10) || 0;
  };
  const energyProd = await prodOf('energy');
  const heatProd = await prodOf('heat');

  // ── COMMIT + HANDOFF. A commits; the immediate second press must be
  //    absorbed (commit lock) — the final counters prove no double run. ───
  // The sequencing is RECORDED from before the press (`armWitness`, settled — «never under the prompt» is a coexistence
  // claim). `overlayUp` is the transition's own visible-motion layer (`.resource-conversion-layer` mounts only past the
  // lead-in — the handoff window in which the prompt surface plays its leave).
  type Sample = {convertUp: boolean, overlayUp: boolean, nextPrompt: boolean};
  const handoff = await armWitness<Sample>(page, 'energy-conversion-handoff', () => ({
    convertUp: document.querySelector('.con-convert') !== null,
    overlayUp: document.querySelector('.resource-conversion-layer') !== null,
    // The research buy rises INSIDE the draft workspace now (TR61 — one purchase surface); a deck pick stays a host plate.
    nextPrompt: document.querySelector('.con-draftws, .con-deckpick') !== null,
  }), {settled: true});
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');

  // The window ends on the END STATE: the next prompt (the research buy, the draft workspace's buy stage) stands.
  await page.locator('.con-draftws').first().waitFor({timeout: 30_000});
  const samples = await handoff.values();
  // The transition PLAYED; it never ran under the still-standing prompt; and
  // at least one of its frames had the stage entirely to itself (prompt gone,
  // next prompt not yet admitted) — the handoff, in one claim each.
  expect(samples.some((s) => s.overlayUp), 'the rail conversion transition played').toBeTruthy();
  expect(samples.filter((s) => s.overlayUp && s.convertUp).length,
    'the transition must not play under the prompt surface').toBe(0);
  expect(samples.some((s) => s.overlayUp && !s.convertUp && !s.nextPrompt),
    'the transition ran with the prompt gone and the next prompt held').toBeTruthy();

  // The next prompt (the research buy) arrives, and the counters carry EXACTLY
  // one conversion + one production income (a double submit / double animation
  // would land −4/+4 or double the income).
  // The next prompt — the research buy — is the draft workspace's buy stage (TR61: one purchase surface, with or without a draft).
  await page.locator('.con-draftws').first().waitFor({timeout: 30_000});
  await expect(page.locator('.con-res__row--energy .con-res__value'))
    .toHaveText(String(energyBefore - 2 + energyProd));
  await expect(page.locator('.con-res__row--heat .con-res__value'))
    .toHaveText(String(heatBefore + 2 + heatProd));
});

/**
 * …AND ON THE COUCH, LOOKED AT (2026-12-25): the walk above presses on, and no 4K screen had ever stood on this question. The pass is the
 * pad's own; five units are a dial that opens at the safe nought, one unit is two plates with the refusal under the cursor; each is
 * read at rest — no word cut, covered or out of its place — and the server's answer is what the surface said.
 */
const QUERY = '&consoleProfile=tv';
const DIAL = '.con-convert__dial';
const PLATES = '.con-convert__choices';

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

test.describe('Supercapacitors on the couch — the question of the production phase, read at rest', () => {
  test('five units are a dial: it opens at the safe nought, says both sides, and the server does what it said', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'supercapacitors', {query: QUERY});
    const before = await stocksOf(request, id);
    expect(before, 'the table').toEqual({energy: 5, heat: 2});
    await passIntoTheQuestion(page, request, id, DIAL);
    const value = page.locator('.con-convert__value');
    await expect(value, 'nothing is spent by a reflex press').toHaveText('0');
    await expect(page.locator('.con-convert__of')).toHaveText('/ 5');
    await expectClean(page, 'the dial at nought');
    for (let i = 0; i < 3; i++) {
      await press(page, 'KeyE', 400);
    }
    await expect(value, 'RB adds one').toHaveText('3');
    await expect(page.locator('.con-convert')).toContainText(/5\s*→\s*2/);
    await expect(page.locator('.con-convert')).toContainText(/2\s*→\s*5/);
    await expectClean(page, 'the dial in the middle');
    await press(page, 'Enter', 600);
    await expect.poll(() => asked(request, id), {message: 'the phase goes on', timeout: 30_000}).not.toBe('amount');
    expect(await stocksOf(request, id), 'three turned to heat, two stayed').toEqual({energy: 2, heat: 5});
  });

  test('one unit is two plates: the refusal is under the cursor, and it keeps the energy', async ({page, request}) => {
    test.setTimeout(240_000);
    const id = await bootFixture(page, request, 'supercapacitors-one', {query: QUERY});
    await passIntoTheQuestion(page, request, id, PLATES);
    await expect(page.locator(DIAL), 'no dial for a single unit').toHaveCount(0);
    const refusal = page.locator('.con-task__option--skip');
    await expect(refusal).toHaveClass(/con-task__option--focused/);
    await expectClean(page, 'the refusal under the cursor');
    await press(page, 'ArrowDown', 400);
    await expect(refusal).not.toHaveClass(/con-task__option--focused/);
    await expect(page.locator('.con-convert')).toContainText(/1\s*→\s*0/);
    await expectClean(page, 'the other plate');
    await press(page, 'ArrowUp', 400);
    await expect(refusal).toHaveClass(/con-task__option--focused/);
    await press(page, 'Enter', 600);
    await expect.poll(() => asked(request, id), {message: 'the phase goes on', timeout: 30_000}).not.toBe('amount');
    expect(await stocksOf(request, id), 'nothing turned').toEqual({energy: 1, heat: 2});
  });
});
