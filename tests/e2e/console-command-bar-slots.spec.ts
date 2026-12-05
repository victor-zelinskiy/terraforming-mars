import * as fs from 'fs';
import * as path from 'path';
import {test, expect, Page, APIRequestContext} from './consoleTest';
import {
  createGameWithCards, openConsole, pickCards, playQueueCard, press, settle, soloGameConfig, submitSummary, takeRevealCards,
  waitForBoardHome, waitQueueIdle, walkToSummary,
} from './consoleStart';
import {armWitness} from './witness';

/**
 * THE COMMAND BAR'S SLOTS — two things in one file, on one reader:
 *
 * ① THE SPINE STANDS — a CONTRACT of the product (`consoleCommandModel.spineOrder` · `labelReserve` · `commandKeys`),
 *   judged on every composition the bar shows while the start's wizard is walked: the face buttons stand at the right
 *   edge in ONE order (Y · X · B · A — A the LAST cell, at the very edge), A never crosses the bay into the left zone,
 *   A's right edge is ONE place whatever stands beside it, A's cell never shrinks while its screen lasts (unless the
 *   bar SAYS it gave the reserve up for a command — `data-reserve-yielded`), and B, beside A, moves only when A's cell
 *   changes its width — a hint that comes or goes stands to the LEFT of the verbs. The bar is RECORDED from before the
 *   first press (`armWitness`), so the claim is about every state a task left, never about the states a poll happened
 *   to meet.
 *
 * ② A CENSUS of one evening, taken on demand (`TM_E2E_BAR_CENSUS=1`). It asserts nothing of the product:
 *
 * The bar at the bottom is the one place the player looks to learn what a button does — and its cells stand elsewhere
 * at a press: the motion witness's `displaced` kind names `span.con-cmdbar__cmd` in every census (the same box 337–357 px
 * away in one frame), and the browser's own shift record adds the cells that changed their label and their width with
 * it. What the eye wants is a legend that HOLDS ITS PLACES; what that costs is a question of numbers: which commands
 * stand in the bar, in what order, in which zone, how wide — and where each one that STAYS stands after the press.
 *
 * So this spec walks one ordinary evening — the start's wizard, the deployment's plays (one of them drawing), the
 * board at home, the two wheels, the standard projects, the journal, the hand — with a witness on the bar, and writes
 * every composition the bar showed (`screenshots/command-bar/<preset>.json`): per cell its control, its label, whether
 * it is offered, its zone, its left edge and its width; and the count of key presses the page had heard by then, so a
 * change of composition can be laid against the press that caused it. A policy for the cells (an order by control,
 * anchors, a bar that dims instead of emptying) is then judged OFFLINE, on the recorded widths — before a line of the
 * product is written.
 *
 * A walk step that the table refuses (a wheel that does not open in this state) is skipped and said in the file: the
 * census is of what the bar showed, not a test of the walk.
 */
const OUT = path.join(__dirname, '..', '..', 'screenshots', 'command-bar');

type Preset = {id: string, viewport: {width: number, height: number}, query: string};
const PRESETS: ReadonlyArray<Preset> = [
  {id: 'fhd', viewport: {width: 1920, height: 1080}, query: '&consoleProfile=auto'},
  {id: 'tv4k', viewport: {width: 3840, height: 2160}, query: '&consoleProfile=tv'},
  // The NARROWEST table the bar is laid out on — where a reserved width costs the most room.
  {id: 'deck', viewport: {width: 1280, height: 800}, query: '&consoleProfile=handheld'},
];
const CORP = 'Teractor';
const PRELUDES: [string, string] = ['Biolab', 'Mohole'];

/** `cut`: what of the cell the player cannot read — its label ellipsized, its label painted past its own cell, or the
 *  cell standing outside its zone's box. */
type BarCell = {
  control: string, label: string, offered: boolean, zone: 'left' | 'right',
  /** The cell's left edge, its width and its right edge, px (each rounded by itself). */
  x: number, w: number, r: number,
  cut: '' | 'label' | 'cell' | 'zone',
};
/** `yielded`: the bar says A's reserve was GIVEN UP for this composition (`data-reserve-yielded` — keeping it would
 *  have cost an offered command its place in the bar). */
type BarSeen = {context: string, cells: Array<BarCell>, presses: number, yielded: boolean};

/** What the bar shows right now (serialized into the page). */
function readBar(): BarSeen {
  const ears = window as unknown as {__tmBarPresses?: number};
  if (ears.__tmBarPresses === undefined) {
    // THE PRESSES THE PAGE HEARD — the product's own input, counted once at the window (never this reader's calls).
    ears.__tmBarPresses = 0;
    window.addEventListener('keydown', () => {
      ears.__tmBarPresses = (ears.__tmBarPresses ?? 0) + 1;
    }, true);
  }
  const bar = document.querySelector('.con-cmdbar');
  const cells = Array.from(bar?.querySelectorAll('.con-cmdbar__cmd') ?? []).map((el): BarCell => {
    const box = el.getBoundingClientRect();
    const label = el.querySelector('.con-cmdbar__label');
    const zone = el.closest('.con-cmdbar__cmds')?.getBoundingClientRect();
    const labelCut = label !== null && label.scrollWidth > label.clientWidth + 1;
    const zoneCut = zone !== undefined && box.width > 0 && (box.left < zone.left - 1 || box.right > zone.right + 1);
    const cellCut = label !== null && label.getBoundingClientRect().right > box.right + 1;
    return {
      control: el.getAttribute('data-cmd') ?? '',
      label: (el.querySelector('.con-cmdbar__label')?.textContent ?? '').trim(),
      offered: !el.classList.contains('con-cmdbar__cmd--disabled'),
      zone: el.closest('.con-cmdbar__cmds--left') !== null ? 'left' : 'right',
      x: Math.round(box.left),
      w: Math.round(box.width),
      r: Math.round(box.right),
      cut: labelCut ? 'label' : cellCut ? 'cell' : zoneCut ? 'zone' : '',
    };
  });
  return {
    context: (bar?.querySelector('.con-cmdbar__context')?.textContent ?? '').trim(), cells, presses: ears.__tmBarPresses ?? 0,
    yielded: bar?.hasAttribute('data-reserve-yielded') === true,
  };
}

/** The spine's verbs, left → right — the product's `COMMAND_SPINE`: A is the last cell, at the very edge. */
const SPINE: ReadonlyArray<string> = ['inspect', 'secondary', 'back', 'confirm'];
const say = (v: BarSeen): string => v.cells.map((c) => `${c.zone === 'left' ? 'L:' : ''}${c.control}«${c.label}»@${c.x}+${c.w}`).join(' · ') || '(empty)';

type SpineVerdict = {
  /** The distinct consecutive compositions judged. */
  states: number,
  /** How many times A's label changed while A stood and its screen lasted — the claim's subject (never zero). */
  relabels: number,
  /** How many states A stood in with B beside it, and with no B at all (the edge row's subject — see `edge`). */
  withB: number, withoutB: number,
  leftA: Array<string>, order: Array<string>, edge: Array<string>, shrinks: Array<string>, strays: Array<string>, cut: Array<string>,
};

/**
 * THE JUDGE of ① — pure, over the record.
 *
 * `edge` is the row the first build of the law lacked: A's RIGHT edge is one place through the whole walk — whether B
 * stands beside it or not (the bar's zone does not move while the wizard is walked). `strays` is B's side of the same
 * law: B stands beside A, so its right edge moves only when A's cell changed its width.
 */
function judgeSpine(samples: ReadonlyArray<BarSeen>): SpineVerdict {
  const key = (v: BarSeen): string => JSON.stringify([v.context, v.cells.map((c) => [c.control, c.label, c.zone, c.x, c.w])]);
  const states = samples.filter((v, k) => k === 0 || key(v) !== key(samples[k - 1]));
  const verdict: SpineVerdict = {states: states.length, relabels: 0, withB: 0, withoutB: 0, leftA: [], order: [], edge: [], shrinks: [], strays: [], cut: []};
  const cellOf = (v: BarSeen, control: string): BarCell | undefined => v.cells.find((c) => c.control === control);
  /** A's right edge where it first stood in the right zone — every later state is laid against it. */
  let edge: {r: number, at: string} | undefined;
  states.forEach((v, k) => {
    if (v.cells.some((c) => c.control === 'confirm' && c.zone === 'left')) {
      verdict.leftA.push(say(v));
    }
    const present = SPINE.filter((control) => v.cells.some((c) => c.control === control));
    const tail = v.cells.filter((c) => c.zone === 'right').map((c) => c.control).slice(-present.length);
    if (present.length > 0 && tail.join() !== present.join()) {
      verdict.order.push(say(v));
    }
    if (v.cells.some((c) => c.cut !== '')) {
      verdict.cut.push(`${v.cells.filter((c) => c.cut !== '').map((c) => `${c.control}«${c.label}» cut by its ${c.cut}`).join(' · ')} in ${say(v)}`);
    }
    const a1 = cellOf(v, 'confirm');
    if (a1 !== undefined && a1.zone === 'right') {
      if (cellOf(v, 'back') === undefined) {
        verdict.withoutB++;
      } else {
        verdict.withB++;
      }
      edge = edge ?? {r: a1.r, at: say(v)};
      if (Math.abs(a1.r - edge.r) > 1) {
        verdict.edge.push(`A's right edge ${edge.r} → ${a1.r} px: ${edge.at}  ⇒  ${say(v)}`);
      }
    }
    const before = k === 0 ? undefined : states[k - 1];
    const a0 = before === undefined ? undefined : cellOf(before, 'confirm');
    if (before === undefined || a0 === undefined || a1 === undefined || before.context !== v.context) {
      return;
    }
    if (a0.label !== a1.label) {
      verdict.relabels++;
    }
    // (A reserve the bar SAYS it gave up — a command would have paid for it — is no broken law: the cell is then as
    // wide as its word, and the bar names the state.)
    if (a1.w < a0.w - 1 && !v.yielded) {
      verdict.shrinks.push(`A «${a0.label}» ${a0.w} px → «${a1.label}» ${a1.w} px`);
    }
    const [b0, b1] = [cellOf(before, 'back'), cellOf(v, 'back')];
    if (b0 !== undefined && b1 !== undefined && Math.abs(b1.r - b0.r) > 1 && Math.abs(a1.w - a0.w) <= 1) {
      verdict.strays.push(`B's right edge ${b0.r} → ${b1.r} px while A's cell kept its width: ${say(before)}  ⇒  ${say(v)}`);
    }
  });
  return verdict;
}

/** Boot the real start to its summary, both Preludes picked (one of them draws). */
async function bootToSummary(page: Page, request: APIRequestContext, preset: Preset): Promise<void> {
  const deal = [...PRELUDES, 'Loan', 'Donation'];
  const playerId = await createGameWithCards(request, [], {config: soloGameConfig({
    expansions: {prelude: true, promo: true},
    startingCorporations: 1,
    customCorporationsList: [CORP],
    customPreludes: deal,
  })});
  await openConsole(page, playerId, preset.query);
}

for (const preset of PRESETS) {
  test.describe(`console · the command bar's spine stands · ${preset.id}`, () => {
    test.use({viewport: preset.viewport});

    test('through the start\'s wizard the verbs stand at the edge as Y · X · B · A — A\'s right edge is one place, with B beside it or without', async ({page, request}) => {
      test.setTimeout(240_000);
      await bootToSummary(page, request, preset);
      // RECORDED from the wizard's first screen, above the first press — every state a task leaves.
      const bar = await armWitness<BarSeen>(page, 'bar-spine', readBar, {settled: true});
      await walkToSummary(page, {
        onStep: async (p, kind) => {
          if (kind === 'corporation') {
            expect(await pickCards(p, [CORP]), 'the corporation was picked').toContain(CORP);
          } else if (kind === 'prelude') {
            expect(await pickCards(p, PRELUDES), 'both preludes were picked').toEqual(expect.arrayContaining(PRELUDES));
          }
        },
      });
      await settle(page, {timeoutMs: 30_000});
      const verdict = judgeSpine((await bar.stop()).map((s) => s.v));
      // The record is a record (its floor catches only a dead recorder), and it holds the claim's subject: A's label
      // changed under the thumb while its screen lasted — a pick made, the cursor on the next card.
      expect(verdict.states, 'the bar was recorded through the wizard\'s compositions').toBeGreaterThan(3);
      expect(verdict.relabels, 'A\'s label changed while its screen lasted (the claim has a subject)').toBeGreaterThan(0);
      // Each law is its own row (soft): a red names EVERY law the bar broke, not the first one met.
      expect.soft(verdict.leftA, 'A never stands in the left zone').toEqual([]);
      // (The edge row has its subject: the walk shows A with B beside it AND with no B at all — a step's deal offers
      // «A Пропустить» alone, the step itself «… B Свернуть · A Выбрать». A walk that never showed both proves nothing
      // of the row: under the order «… A · B» A's right edge stood 153 px apart in those two.)
      expect(verdict.withB, 'A stood with B beside it').toBeGreaterThan(0);
      expect(verdict.withoutB, 'A stood with no B at all (a deal\'s «Пропустить»)').toBeGreaterThan(0);
      expect.soft(verdict.order, 'the verbs present are the LAST cells of the right zone, in the order Y · X · B · A').toEqual([]);
      expect.soft(verdict.edge, 'A\'s right edge is ONE place through the walk').toEqual([]);
      expect.soft(verdict.shrinks, 'A\'s cell never shrinks while its screen lasts (its label reserves the widest word shown so far)').toEqual([]);
      expect.soft(verdict.strays, 'B stands beside A: its right edge moves only when A\'s cell changes its width').toEqual([]);
      expect.soft(verdict.cut, 'no label is cut and no cell stands outside its zone').toEqual([]);
    });
  });
}

for (const preset of PRESETS) {
  test.describe(`console · the command bar's slots · a census of one evening · ${preset.id}`, () => {
    test.use({viewport: preset.viewport});

    test('every composition the bar shows from the wizard to the hand is written down, with the presses around it', async ({page, request}, testInfo) => {
      test.skip(process.env.TM_E2E_BAR_CENSUS !== '1', 'the census of the command bar is taken on demand (TM_E2E_BAR_CENSUS=1)');
      test.setTimeout(600_000);
      await bootToSummary(page, request, preset);
      // RECORDED from the first screen of the game on — every state a task leaves (what a frame can paint).
      const bar = await armWitness<BarSeen>(page, 'command-bar', readBar, {settled: true});
      const skipped: Array<string> = [];
      /** One step of the walk: done, or said and left (the census goes on). */
      const step = async (name: string, run: () => Promise<void>): Promise<void> => {
        try {
          await run();
        } catch (error) {
          skipped.push(`${name}: ${String(error).split('\n')[0].slice(0, 160)}`);
        }
      };

      // ── THE START: the wizard, the summary, the deployment's three plays ──
      await walkToSummary(page, {
        onStep: async (p, kind) => {
          if (kind === 'corporation') {
            expect(await pickCards(p, [CORP]), 'the corporation was picked').toContain(CORP);
          } else if (kind === 'prelude') {
            expect(await pickCards(p, PRELUDES), 'both preludes were picked').toEqual(expect.arrayContaining(PRELUDES));
          }
        },
      });
      await submitSummary(page);
      await page.locator('.con-start--ceremony').waitFor({timeout: 90_000});
      await waitQueueIdle(page);
      await settle(page, {timeoutMs: 30_000});
      await step('play the corporation', async () => {
        expect(await playQueueCard(page, CORP), 'the corporation was played').toBe(true);
        await waitQueueIdle(page, 60_000);
        await settle(page, {timeoutMs: 60_000});
      });
      await step('play the drawing prelude', async () => {
        expect(await playQueueCard(page, PRELUDES[0]), 'the drawing prelude was played').toBe(true);
        await page.locator('.con-reveal').waitFor({timeout: 60_000});
        await settle(page, {timeoutMs: 60_000});
        await takeRevealCards(page);
        await waitQueueIdle(page, 60_000);
        await settle(page, {timeoutMs: 60_000});
      });
      await step('play the last prelude', async () => {
        expect(await playQueueCard(page, PRELUDES[1]), 'the last prelude was played').toBe(true);
        await settle(page, {timeoutMs: 90_000});
      });

      // ── THE BOARD AT HOME, and the ordinary doors off it ──
      await step('reach the board', async () => {
        await waitForBoardHome(page);
        await settle(page, {timeoutMs: 30_000});
      });
      const door = async (name: string, open: ReadonlyArray<string>, inside: ReadonlyArray<string>, close: ReadonlyArray<string>): Promise<void> => {
        await step(name, async () => {
          for (const code of [...open, ...inside, ...close]) {
            await press(page, code, 900, {absorbed: 'allow'});
          }
          await settle(page, {timeoutMs: 30_000});
        });
      };
      await door('the basic-actions wheel', ['Comma'], ['ArrowRight', 'ArrowLeft'], ['Escape']);
      await door('the standard projects', ['Comma', 'Enter'], ['ArrowDown', 'ArrowDown', 'ArrowUp'], ['Escape', 'Escape']);
      await door('the quick wheel', ['Period'], ['ArrowRight'], ['Escape']);
      await door('the journal', ['KeyR'], ['ArrowDown'], ['Escape']);
      await door('the next section and back', ['KeyE'], ['ArrowRight', 'ArrowRight', 'KeyX'], ['Escape', 'Escape', 'KeyQ']);
      await door('the board cursor', ['ArrowRight', 'ArrowRight', 'ArrowDown'], ['KeyX'], ['Escape', 'Escape']);

      const samples = await bar.stop();
      fs.mkdirSync(OUT, {recursive: true});
      const file = path.join(OUT, `${preset.id}-r${testInfo.repeatEachIndex}.json`);
      fs.writeFileSync(file, JSON.stringify({preset: preset.id, viewport: preset.viewport, skipped, samples}, null, 1));
      await testInfo.attach(`command-bar-${preset.id}.json`, {path: file});
      const compositions = new Set(samples.map((s) => s.v.cells.map((c) => `${c.control}:${c.label}`).join(' | ')));
      console.log(`[command-bar] ${preset.id}: ${samples.length} sample(s), ${compositions.size} composition(s), ${skipped.length} step(s) skipped${skipped.length > 0 ? ' — ' + skipped.join(' · ') : ''}`);
      // THE CENSUS WAS TAKEN — and that is all a pass means here: the bar was seen, with cells in it, more than once.
      expect(samples.length, 'the bar was recorded').toBeGreaterThan(1);
      expect(compositions.size, 'more than one composition was seen').toBeGreaterThan(1);
    });
  });
}
