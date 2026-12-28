import {test, expect, Page} from './consoleTest';
import {NO_PAYMENT, bootFixtureSeats, fetchPlayerModel, openMandatoryAnnounce, reloadConsole} from './consoleStart';

/**
 * A LIVE QUESTION COMES BACK BY ITSELF (`docs/claude/console/screen-director.md` § Step 4). The stand puts a LATCH BUG in on purpose, through the shell's control
 * seam (`?screenControl=1` — never in a game): the stack dropped, or another workspace stood up, over a live colony pick (Exclusive Colony played over the API, the
 * server asking `SelectColony` on its own). The routing answers in the same beat, and the screen director has nothing to plan.
 *
 * ONE ROAD USED TO END IN A STRAND: the card centre hosted a question whatever it stood in, had no place for the colonies, and went with them — the stack empty over
 * a question still asked. Two tests lived on it, the cure's dry run and the cure itself. The centre hosts only inside a flow of its own since 2026-12-28, and no
 * workspace takes the question away any more; the plan and its execution stay held by the units (`screenShadow.spec.ts` · `screenDirector.spec.ts`).
 *
 * Functional class: it reads the shadow's own record (`window.__conScreenShadow()`) and the console lines.
 */

const TV = {width: 3840, height: 2160};
const QUERY = '&consoleProfile=tv&screenControl=1';

type Finding = {kind: string, expected: Array<string>, present: Array<string>, prompt: string};
type Readout = {
  findings: Array<Finding>,
  stats: {verdicts: Record<string, number>, owners: Record<string, Record<string, number>>},
};

async function readout(page: Page): Promise<Readout> {
  return page.evaluate(() => (window as unknown as {__conScreenShadow: () => Readout}).__conScreenShadow());
}

async function control(page: Page, verb: 'dropStack' | 'standWorkspace', arg?: string): Promise<void> {
  await page.evaluate(([v, a]) => {
    const seam = (window as unknown as {__conScreenControl?: Record<string, (x?: string) => void>}).__conScreenControl;
    if (seam === undefined) {
      throw new Error('no control seam — the stand needs ?screenControl=1');
    }
    seam[v](a);
  }, [verb, arg] as const);
}

const colonies = '.con-colonies';

/** Exclusive Colony over the API (no batch): the server asks the colony on its own; the console reloads onto it. */
async function liveColonyPick(page: Page, request: Parameters<typeof bootFixtureSeats>[1], query: string): Promise<void> {
  const {seats} = await bootFixtureSeats(page, request, 'exclusive-colony', {query});
  const model = await fetchPlayerModel(request, seats[0]) as {waitingFor?: {options?: Array<{title?: string | {message?: string}}>}};
  const titleOf = (o: {title?: string | {message?: string}}) => typeof o.title === 'string' ? o.title : o.title?.message;
  const index = (model.waitingFor?.options ?? []).findIndex((o) => titleOf(o) === 'Play project card');
  expect(index, 'the menu offers the card play').toBeGreaterThanOrEqual(0);
  const post = await request.post(`/player/input?id=${seats[0]}`, {data: {
    type: 'or', index, response: {type: 'projectCard', card: 'Exclusive Colony', payment: {...NO_PAYMENT, megacredits: 10}},
  }});
  expect(post.ok(), `the play was accepted (${post.status()} ${await post.text().catch(() => '')})`).toBeTruthy();
  const asked = await fetchPlayerModel(request, seats[0]) as {waitingFor?: {type?: string}};
  expect(asked.waitingFor?.type, 'the server asks the colony on its own').toBe('colony');
  await reloadConsole(page);
  await expect(page.locator(`${colonies}, .con-mandatory`).first(), 'the pick is served or announced').toBeVisible({timeout: 30_000});
  if (await page.locator('.con-mandatory').isVisible().catch(() => false)) {
    await openMandatoryAnnounce(page);
  }
  await expect(page.locator(colonies), 'the colonies serve the live pick').toBeVisible({timeout: 30_000});
  await expect.poll(async () => (await readout(page)).stats.owners.colony?.colonies ?? 0,
    {timeout: 15_000, message: 'the shadow agrees: the colonies serve the colony pick'}).toBeGreaterThan(1);
  expect((await readout(page)).findings, 'a served question files nothing').toEqual([]);
}

function listen(page: Page): Array<string> {
  const lines: Array<string> = [];
  page.on('console', (m) => {
    if (m.text().startsWith('[screen-shadow]')) {
      lines.push(m.text());
    }
  });
  return lines;
}

test.describe('a live question under a workspace that is not its own', () => {
  test.use({viewport: TV});

  /*
   * THE PRODUCT'S OWN ROUTING FIRST (measured 2026-11-02 on the box): the stack dropped, or a foreign workspace stood up
   * (the milestones, the hand), is answered by the shell's routing in the same beat — the colonies stand again and the
   * shadow never confirms anything. Those defects are no work for the director, and this test pins that they stay so.
   */
  test('the routing heals a dropped stack and a foreign workspace by itself — the director has nothing to plan', async ({page, request}) => {
    test.setTimeout(300_000);
    const lines = listen(page);
    await liveColonyPick(page, request, QUERY);
    for (const [verb, arg] of [['dropStack', undefined], ['standWorkspace', 'milestones'], ['standWorkspace', 'hand'], ['standWorkspace', 'card-actions'], ['standWorkspace', 'awards'],
      ['standWorkspace', 'standard-projects']] as const) {
      await control(page, verb, arg);
      const agreed = (await readout(page)).stats.verdicts.agree ?? 0;
      await expect.poll(async () => (await readout(page)).stats.verdicts.agree ?? 0,
        {timeout: 10_000, message: `${verb}(${arg ?? ''}): the shadow keeps agreeing`}).toBeGreaterThan(agreed + 1);
      await expect(page.locator(colonies), `${verb}(${arg ?? ''}): the colonies stand`).toBeVisible();
    }
    expect((await readout(page)).findings, 'nothing confirmed').toEqual([]);
    expect(lines.filter((l) => l.startsWith('[screen-shadow]')), 'no finding, no plan').toEqual([]);
  });
});
