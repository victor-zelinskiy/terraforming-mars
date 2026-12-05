import {test, expect, Page} from './consoleTest';
import {bootFixtureSeats, focusCard, press, pressUntil, settle} from './consoleStart';
import {armWitness} from './witness';

/**
 * THE BAR OF A STANDING SCREEN IS NEVER EMPTY — a beat the pad cannot answer is SAID
 * (`shell/commandBarController.ts` § `BEAT_STATUS`).
 *
 * Through one card played from the hand the bar read `X · B · A Разыграть` → NOTHING for the whole flight of the
 * played card → the board's verbs: with the spine's order the cells no longer move, and that blank between two bars
 * was the largest thing the bar still did to the eye. A beat the pad cannot answer is now one status cell in A's own
 * place — the grammar the composer, the task host and the colony acts already speak.
 *
 * The record is taken from BEFORE the press (`armWitness`, the state every task leaves), so a blank of one frame is
 * kept. Two statements:
 *   1. from the press to the first bar that offers a verb again, the bar is never empty;
 *   2. while the played card's scene owns the screen the bar is exactly one cell — A, disabled, «Выполняется…».
 *
 * Fixture `play-tr-reward` (a plain automated card with a direct reward: the whole landing, no follow-up question).
 */

const PRESET = {viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'} as const;
const CARD = 'Terraforming Ganymede';
const COMPOSER = '.con-composer--play';
const STATUS = 'Выполняется…';
/** The phases in which the scene does NOT own the screen (`consolePlayedHero.playedHeroHolding`). */
const AT_REST: ReadonlyArray<string> = ['', 'idle', 'armed', 'failed'];

type Cell = {control: string, offered: boolean, label: string};
type Seen = {cells: Array<Cell>, hero: string};

const words = (cells: ReadonlyArray<Cell>): string =>
  cells.length === 0 ? '(empty)' : cells.map((c) => `${c.control}${c.offered ? '' : '(off)'}:${c.label}`).join(' · ');

/** RT → «КАРТЫ» → the card → A: the play composer of `card`, nothing sent. */
async function openPlayComposerOf(page: Page, card: string): Promise<void> {
  await press(page, 'Period', 600);
  await press(page, 'Enter', 1600);
  await page.locator(`.con-hand [data-zoom-slot="${card}"]`).waitFor({timeout: 12_000});
  const slots = await page.locator('.con-hand__slot[data-zoom-slot]').count();
  expect(await focusCard(page, card, slots * 2 + 6), `never focused «${card}» in the hand`).toBe(true);
  await page.locator('.con-hand:not(.con-hand--transit)').waitFor({state: 'visible', timeout: 15_000});
  await pressUntil(page, 'Enter', async () => await page.locator(COMPOSER).count() > 0, {tries: 3, settleMs: 900});
  await expect(page.locator(COMPOSER), 'the play composer stands').toHaveCount(1);
  await settle(page);
}

test.describe('the bar of a standing screen is never empty', () => {
  test.use({viewport: PRESET.viewport});

  test('a card played from the hand: the bar says the beat — one status cell through the played card\'s scene, never a blank', async ({page, request}) => {
    test.setTimeout(240_000);
    const posts: Array<string> = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && /\/player\/input/.test(r.url())) {
        posts.push(r.postData() ?? '');
      }
    });
    await bootFixtureSeats(page, request, 'play-tr-reward', {query: PRESET.query});
    await settle(page);
    await openPlayComposerOf(page, CARD);

    const witness = await armWitness<Seen>(page, 'bar-beat-status', () => ({
      cells: Array.from(document.querySelectorAll<HTMLElement>('.con-cmdbar .con-cmdbar__cmd')).map((el) => ({
        control: el.getAttribute('data-cmd') ?? '',
        offered: !el.classList.contains('con-cmdbar__cmd--disabled'),
        label: (el.querySelector('.con-cmdbar__label')?.textContent ?? '').trim(),
      })),
      hero: document.querySelector<HTMLElement>('.con-played-hero')?.dataset.heroPhase ?? '',
    }), {settled: true, max: 20_000});

    // A → one POST (a retry only while nothing was sent — the POST is the press's witness).
    await pressUntil(page, 'Enter', async () => posts.length > 0, {tries: 4, settleMs: 5000});
    // «Done» is the scene having come AND gone, and the workspace with it.
    await witness.waitFor((s) => !AT_REST.includes(s.hero), {timeoutMs: 45_000, message: 'the played card\'s scene never took the screen'});
    await expect.poll(() => page.locator('.con-ws').count(), {timeout: 60_000, message: 'the workspace left'}).toBe(0);
    await settle(page, {timeoutMs: 30_000});
    const samples = await witness.stop();

    const t0 = samples[0]?.t ?? 0;
    const trail = samples.map((s) => `${s.t - t0} hero=${s.v.hero === '' ? '-' : s.v.hero} bar=${words(s.v.cells)}`);
    console.log(`[bar beat] ${CARD}\n${trail.join('\n')}`);
    expect(posts.length, 'A sent EXACTLY ONE request').toBe(1);

    const lastOfScene = samples.reduce((at, s, i) => (AT_REST.includes(s.v.hero) ? at : i), -1);
    expect(lastOfScene, 'the scene was recorded').toBeGreaterThan(-1);
    const back = samples.findIndex((s, i) => i > lastOfScene && s.v.cells.some((c) => c.offered));
    expect(back, 'the verbs came back after the scene').toBeGreaterThan(lastOfScene);

    // ── 2. While the scene owns the screen the bar is ONE cell: A, disabled, the status.
    const scene = samples.filter((s) => !AT_REST.includes(s.v.hero));
    const notStatus = scene.filter((s) => words(s.v.cells) !== `confirm(off):${STATUS}`);
    expect(notStatus.map((s) => `${s.t - t0} ${s.v.hero}: ${words(s.v.cells)}`),
      `through the scene (${scene.length} states) the bar is exactly «A ${STATUS}», disabled`).toEqual([]);

    // ── 1. From the press to the first bar that offers a verb again, the bar is never empty.
    const blank = samples.slice(0, back + 1).filter((s) => s.v.cells.length === 0);
    expect(blank.map((s) => `${s.t - t0} hero=${s.v.hero === '' ? '-' : s.v.hero}`), 'the bar was never empty between the press and the verbs\' return').toEqual([]);
  });
});
