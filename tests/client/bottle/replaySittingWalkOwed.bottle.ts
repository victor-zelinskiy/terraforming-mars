/*
 * A CARD'S ANSWER TO THE SITTING IS TOLD AFTER THE SITTING'S WALK — #260 (`wait-graph/ceiling/card-reaction:blocking-quiet`,
 * the nightly E2E of 2026-12-02 on `6f3b77c318`: `console-terraforming-deal` (D), the timing project).
 *
 * THE ROAD. Terraforming Deal (P64) pays 2 M€ per rating step; the winner's +2 TR of the sitting rides the same response as
 * the sitting. The card's chain must come AFTER the sitting's beats (PL-1799). It read the sitting's hold LABELS, which stand
 * only while a stage plays: between two stages and through the sitting's trip to the board nothing of the sitting's stood,
 * the chain rose in such a gap and told the +4 under the returning sitting's reward and results. And its generic blocking
 * wait, asked FIRST, spent its 12 s on the sitting's own scenes and filed the class.
 *
 * THE PROPERTY (the order, never a mechanism): the table of the e2e (D), the viewer's pass carries the sitting, and the walk
 * is left to play. The chain RISES only once the walk has played the last page of the sitting (`sittingWalkOwed`), and no
 * wait of the chain ends on a bound.
 *
 * WHY THE SYNTHETIC LAYOUT, AND WHAT IT DECLARES. The class lived in the sitting's TIME: the chain's waits stand over the
 * sitting's own scenes, and those scenes last as long as their tokens take to fly between measured ends — the e2e it
 * replays is a timing spec. With no layout every end is 0×0, the tokens tick at once and the scenes the chain must outwait
 * are not there. On the synthetic layout they are — but which of them FLY was the hash's coin (an end is on the screen for
 * about 39 % of the elements), so «no wait ends on a bound» stood on how many of the sitting's tokens happened to fly. The
 * sitting's ends — the chamber, the rail, the top strip (`SITTING_ENDS`) — stand ON the screen, as in the browser of the
 * e2e: every token of the sitting flies, its scenes take their whole length, and that is asserted where the sitting comes up.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle, expectGeometry, SITTING_ENDS} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {sittingPagesOf} from '@/client/console/parliament/consoleSittingFlow';

type PageWindow = {document: {querySelector(q: string): unknown}};
const pageWindow = (): PageWindow => (globalThis as unknown as {window: PageWindow}).window;
const sees = (selector: string): boolean => pageWindow().document.querySelector(selector) !== null;

describe('A CARD\'S ANSWER TO THE SITTING IS TOLD AFTER THE SITTING\'S WALK (#260)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let bottle: ConsoleBottle | undefined;

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    await disposeLiveBottle();
  });

  it('Terraforming Deal on the sitting (the e2e (D) table): the chain rises only after the walk has played its last page, and no wait ends on a bound', async () => {
    const table = await bottleServer().bootFixture('terraforming-deal-sitting');
    bottle = await bootBottle(table, {layout: 'synthetic', onscreen: SITTING_ENDS});
    const live = bottle;
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(4_000);
    // THE PREMISE AT THE START: the HUD's ends of the sitting's tokens — the rail, the strip — stand on the screen.
    expectGeometry(live, ['.con-res', '.con-status'], 'on', 'the rail and the top strip stand on the screen');
    // The edges, on the page's own clock: the chain's phase, and the walk reaching its end.
    const {cardReactionState} = live.pageModules.cardReactionStage;
    const {sittingWalkState} = live.pageModules.sittingWalkOwed;
    const phases: Array<{phase: string, at: number}> = [];
    const walkEnds: Array<{pages: number, at: number}> = [];
    // THE POSITION THAT CARRIED THE REACTION — its pages, read off the view applied when the chain began to wait: the end
    // the chain must wait for is THAT position's last page (a pure reading — the suite's own instance is the same function).
    // (Read at the first edge after the chain began to wait at which the view carries the phase: the seed runs in the apply
    // block, a beat before the view it carries is the page's.)
    let carried = 0;
    const readCarried = (): void => {
      const phaseNow = live.view()?.game.parliament?.phase;
      if (carried === 0 && phases.some((p) => p.phase === 'waiting') && phaseNow !== undefined) {
        carried = sittingPagesOf(phaseNow.step, phaseNow.final).length;
      }
    };
    const stopPhase = live.pageModules.vue.watch(() => cardReactionState.phase, (phase) => {
      phases.push({phase, at: Date.now()});
      readCarried();
    }, {flush: 'sync'});
    const stopWalk = live.pageModules.vue.watch(() => sittingWalkState.endOfPages, (pages) => {
      readCarried();
      walkEnds.push({pages, at: Date.now()});
    }, {flush: 'sync'});
    const stopSteps = live.pageModules.vue.watch(() => sittingWalkState.steps, () => readCarried(), {flush: 'sync'});
    // THE VIEWER PASSES (the soft gates: the pass carries the sitting).
    // (The e2e's own road — `parliamentDrive.passOnScreen`: the Parliament's overview steps aside, then the basic wheel's ↓.)
    for (let i = 0; i < 4 && sees('.con-parl'); i++) {
      await press('Escape', 900);
    }
    await live.advance(2_000);
    for (let i = 0; i < 6 && !sees('.con-quick'); i++) {
      await press('Comma', 700);
    }
    expect(await live.until(() => sees('.con-quick [data-quick-id="pass"]'), 3_000, 100), `the basic wheel offers the pass — the screen: ${live.screen()}`).to.equal(true);
    await press('ArrowDown', 600);
    expect(await live.until(() => sees('.con-confirm'), 3_000, 100), 'the pass confirms').to.equal(true);
    await press('Enter', 900);
    expect(await live.until(() => sees('.con-parl') || sees('.con-mandatory'), 60_000, 250), 'the sitting comes up after the pass').to.equal(true);
    if (!sees('.con-parl')) {
      await press('Enter', 900);
    }
    // THE PREMISE WHERE IT MATTERS: the sitting is up — its chamber (when it is displayed), the rail and the strip stand on
    // the screen.
    if (((pageWindow().document.querySelector('.con-parl') as Element | null)?.getClientRects().length ?? 0) > 0) {
      expectGeometry(live, '.con-parl', 'on', 'the sitting\'s chamber stands on the screen');
    }
    expectGeometry(live, ['.con-res', '.con-status'], 'on', 'the rail and the top strip stand on the screen through the sitting');
    // The walk plays by itself up to its results (the one stop the player answers).
    await live.until(() => walkEnds.length > 0 && phases.some((p) => p.phase === 'rising'), 60_000, 250);
    await live.advance(5_000);
    stopPhase();
    stopWalk();
    stopSteps();
    const rose = phases.find((p) => p.phase === 'rising');
    const ended = walkEnds.find((w) => carried > 0 && w.pages >= carried);
    const lines = live.lines();
    expect(ended, `the premise: the walk played the last page of the position that carried the reaction (${carried} pages) — the chain's phases ${JSON.stringify(phases)}, the walk ${JSON.stringify(walkEnds)}`).to.not.equal(undefined);
    expect(rose, `the premise: the card's chain rose — the walk ${JSON.stringify(walkEnds)}`).to.not.equal(undefined);
    expect(rose!.at, `the chain rose ${ended!.at - rose!.at} ms BEFORE the walk's last page — phases ${JSON.stringify(phases)}, walk ${JSON.stringify(walkEnds)}`)
      .to.be.at.least(ended!.at);
    expect(lines.filter((line) => /ceiling card-reaction:/.test(line)), 'no wait of the chain ended on a bound').to.deep.equal([]);
  });
});
