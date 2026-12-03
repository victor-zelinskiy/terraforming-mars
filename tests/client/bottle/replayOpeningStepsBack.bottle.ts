/*
 * PILOT-RULE start-forward, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The autopilots walk the opening FORWARD only: never LT (the step before) nor B in it (`console-autopilot.spec.ts`
 * and `autopilot.ts`, «THE START SCENE, WALKED AS A PLAYER WALKS IT» — the first such game on the box stepped back with
 * LT and toggled cards until the door answered). Stepping back is what the rule avoids, and the start's specs walk LT
 * only where a stage never opens. This replay walks it by the player's keys at a fresh table: each step's first card
 * taken, the steps walked forward with RT; then LT steps back, again and again, to the first step — the cards taken
 * still taken — and RT walks forward again to the summary, whose A launches the game. A fresh solo table, the
 * bottle's own layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · the opening walked back with LT, then forward again (pilot rule start-forward)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const launchOffered = (live: ConsoleBottle): boolean => live.offered().some((o) => o.key === 'Enter' && (o.label === 'Begin the game' || o.label === 'Submit your choice'));

  it('a fresh table: forward to the summary, LT back to the first step, forward again — the picks kept, the launch lands', async () => {
    const table = bottleServer().bootNewGame(1, {}, '-steps-back');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table);
    await live.advance(4_000);
    const start = live.pageModules.consoleStartState.consoleStartState;
    const onSummary = (): boolean => start.stepIds.length > 0 && start.stepIdx >= start.stepIds.length && start.flow === 'idle' && launchOffered(live);
    // Forward, as the pilots go: a card under the cursor taken, a taken step moved on with RT.
    const forward = async (): Promise<boolean> => {
      for (let i = 0; i < 80 && !onSummary(); i++) {
        const offered = live.offered();
        const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
        const key: BottleKey = /^(Select|Choose|Pick)$/.test(a) ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight';
        await live.press(key);
        await live.advance(900);
      }
      return onSummary();
    };
    expect(await forward(), `the summary stands (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(2_000);
    const steps = start.stepIds.length;
    const picked = JSON.stringify({corp: start.corp, preludes: start.preludes, ceo: start.ceo, projects: start.projects});
    expect(steps, 'the premise: an opening of several steps').to.be.greaterThan(1);
    expect(start.corp !== undefined && start.projects.length > 0, `the premise: cards were taken (${picked})`).to.equal(true);

    // WALKS PILOT-RULE start-forward
    const back: Array<number> = [];
    for (let i = 0; i < steps + 2 && start.stepIdx > 0; i++) {
      await live.press('Comma');
      await live.advance(1_200);
      back.push(start.stepIdx);
    }
    expect(start.stepIdx, `LT walks back to the first step (${steps} steps · ${back.join(' → ')})`).to.equal(0);
    expect(JSON.stringify({corp: start.corp, preludes: start.preludes, ceo: start.ceo, projects: start.projects}), 'the cards taken are still taken').to.equal(picked);
    expect(bottleServer().seatTruth(viewer).waitingFor, 'nothing was sent').to.equal('initialCards');

    expect(await forward(), `RT walks forward again to the summary (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(2_000);
    await live.press('Enter');
    expect(await live.until(() => bottleServer().seatTruth(viewer).waitingFor !== 'initialCards', 10_000, 50), 'the launch lands').to.equal(true);
  });
});
