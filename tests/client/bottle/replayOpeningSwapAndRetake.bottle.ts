/*
 * TWO RULES OF THE PILOTS' OPENING, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * The autopilots never displace a card already taken in the opening (`start-no-swap` — `startPickDisplacesTarget`) and
 * never take a card straight back after giving it back (`start-no-retake`). Those two moves are what the rules avoid,
 * and no test walked them (a bar model's unit, nothing in a browser). These replays walk them by the player's keys at a
 * fresh solo table: on the corporation's step a corporation is taken, → and A take the next one — it DISPLACES the first
 * (one corporation) — and the game launched later is founded with the second; on the projects' step a card is taken,
 * given back by A, and taken again at once — the summary and the launch count it once.
 *
 * PILOT-RULE start-wanted, WALKED here too: the pilots take the dealt cards first (40 tries); the projects' step passed
 * with NOTHING bought — RT at zero — is what that rule avoids. The launch takes it, and no dealt project is in the hand.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · the opening\'s swap and its take-back-and-retake (pilot rules start-no-swap, start-no-retake)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  let tables = 0;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const launchOffered = (live: ConsoleBottle): boolean => live.offered().some((o) => o.key === 'Enter' && (o.label === 'Begin the game' || o.label === 'Submit your choice'));
  const focusedSlot = (): string => doc().querySelector('.con-start .con-cards__slot--focused[data-step-slot]')?.getAttribute('data-step-slot') ?? '';

  async function freshOpening(): Promise<{live: ConsoleBottle, viewer: string}> {
    const table = bottleServer().bootNewGame(1, {}, `-swap${tables++}`);
    const live = await bootBottle(table);
    await live.advance(4_000);
    return {live, viewer: table.seats[0].id};
  }
  /** The rest of the opening, as the pilots walk it (a card under the cursor taken, RT on), then the launch. */
  async function finishAndLaunch(live: ConsoleBottle, viewer: string): Promise<boolean> {
    const start = live.pageModules.consoleStartState.consoleStartState;
    const onSummary = (): boolean => start.stepIds.length > 0 && start.stepIdx >= start.stepIds.length && start.flow === 'idle' && launchOffered(live);
    for (let i = 0; i < 80 && !onSummary(); i++) {
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const key: BottleKey = /^(Select|Choose|Pick)$/.test(a) && start.stepIds[start.stepIdx] !== 'corp' ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight';
      await live.press(key);
      await live.advance(900);
    }
    await live.advance(2_000);
    // (A launches — a zero buy asks its A once more: the summary's own confirm. Pressed while the server still asks.)
    for (let i = 0; i < 3 && bottleServer().seatTruth(viewer).waitingFor === 'initialCards'; i++) {
      await live.press('Enter');
      await live.until(() => bottleServer().seatTruth(viewer).waitingFor !== 'initialCards', 5_000, 50);
    }
    return bottleServer().seatTruth(viewer).waitingFor !== 'initialCards';
  }

  it('the corporation\'s step: one taken, → A takes the next — it displaces the first, and the game is founded with it', async () => {
    const {live, viewer} = await freshOpening();
    const start = live.pageModules.consoleStartState.consoleStartState;
    expect(start.stepIds[start.stepIdx], 'the premise: the opening stands on the corporation\'s step').to.equal('corp');
    const first = focusedSlot().split('|')[1];
    await live.press('Enter');
    await live.advance(900);
    expect(start.corp, `A takes «${first}»`).to.equal(first);
    await live.press('ArrowRight');
    await live.advance(700);
    const second = focusedSlot().split('|')[1];
    expect(second, 'the cursor stands on another corporation').to.not.equal(first);
    // WALKS PILOT-RULE start-no-swap
    await live.press('Enter');
    await live.advance(900);
    expect(start.corp, `A on «${second}» displaces «${first}»: one corporation`).to.equal(second);
    expect(await finishAndLaunch(live, viewer), `the launch lands (bar «${live.bar()}»)`).to.equal(true);
    // (The SERVER's table: what the seat played — the page's view may still stand behind the deployment's scene.)
    const founded = (): Array<string> => bottleServer().seatPlayed(viewer);
    // (The opening's next questions — a buy, the preludes — answered as the pilots answer them, until the server plays the corporation.)
    for (let i = 0; i < 60 && !founded().includes(second) && !founded().includes(first); i++) {
      const offered = live.offered();
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight');
      await live.advance(1_000);
    }
    expect(await live.until(() => founded().includes(second), 30_000, 200), `the game is founded with «${second}» (server played ${founded().join(', ')} · truth ${JSON.stringify(bottleServer().seatTruth(viewer))} · view tableau ${(live.view()?.thisPlayer.tableau ?? []).map((c) => c.name).join(', ')} · frames ${live.frames().join(' > ')})`).to.equal(true);
    expect(founded(), `…and never with «${first}»`).to.not.include(first);
  });

  it('the projects\' step: a card taken, given back, taken again at once — counted once, and the launch lands', async () => {
    const {live, viewer} = await freshOpening();
    const start = live.pageModules.consoleStartState.consoleStartState;
    // Forward to the projects' step: the corporation taken, every other step moved on with RT.
    for (let i = 0; i < 40 && start.stepIds[start.stepIdx] !== 'projects'; i++) {
      const a = live.offered().find((o) => o.key === 'Enter')?.label ?? '';
      await live.press(/^(Select|Choose|Pick)$/.test(a) && start.stepIds[start.stepIdx] === 'corp' && start.corp === undefined ? 'Enter' : 'Period');
      await live.advance(1_000);
    }
    expect(start.stepIds[start.stepIdx], `the projects' step stands (steps ${start.stepIds.join(', ')})`).to.equal('projects');
    await live.advance(1_500);
    const card = focusedSlot().split('|')[1];
    await live.press('Enter');
    await live.advance(800);
    expect(start.projects, `A takes «${card}»`).to.include(card);
    await live.press('Enter');
    await live.advance(800);
    expect(start.projects, `A again gives «${card}» back`).to.not.include(card);
    // WALKS PILOT-RULE start-no-retake
    await live.press('Enter');
    await live.advance(800);
    expect(start.projects.filter((name) => name === card), `A at once takes «${card}» again — once`).to.deep.equal([card]);
    expect(await finishAndLaunch(live, viewer), `the launch lands (bar «${live.bar()}»)`).to.equal(true);
    await live.advance(4_000);
    expect((live.view()?.cardsInHand ?? []).filter((c) => c.name === card).length, `«${card}» is bought once`).to.equal(1);
  });
  it('the projects\' step passed with nothing bought (RT at zero) — the summary and the launch take it, the hand holds no bought card', async () => {
    const {live, viewer} = await freshOpening();
    const start = live.pageModules.consoleStartState.consoleStartState;
    for (let i = 0; i < 40 && start.stepIds[start.stepIdx] !== 'projects'; i++) {
      const a = live.offered().find((o) => o.key === 'Enter')?.label ?? '';
      await live.press(/^(Select|Choose|Pick)$/.test(a) && start.stepIds[start.stepIdx] === 'corp' && start.corp === undefined ? 'Enter' : 'Period');
      await live.advance(1_000);
    }
    expect(start.stepIds[start.stepIdx], `the projects' step stands (steps ${start.stepIds.join(', ')})`).to.equal('projects');
    await live.advance(1_500);
    const dealt = [...doc().querySelectorAll('.con-start .con-cards__slot[data-step-slot^="projects|"]')].map((el) => (el.getAttribute('data-step-slot') ?? '').split('|')[1]);
    expect(dealt.length, 'the premise: projects were dealt to buy').to.be.greaterThan(0);
    // WALKS PILOT-RULE start-wanted
    await live.press('Period');
    await live.advance(1_500);
    expect({projects: start.projects, step: start.stepIds[start.stepIdx] ?? 'summary'}, 'RT at zero moves on with nothing bought').to.deep.include({projects: []});
    expect(await finishAndLaunch(live, viewer), `the launch lands (bar «${live.bar()}»)`).to.equal(true);
    for (let i = 0; i < 60 && bottleServer().seatPlayed(viewer).length === 0; i++) {
      const offered = live.offered();
      await live.press(offered.some((o) => o.key === 'Enter') ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight');
      await live.advance(1_000);
    }
    const hand = (): Array<string> => (live.view()?.cardsInHand ?? []).map((c) => c.name as string);
    expect(await live.until(() => bottleServer().seatPlayed(viewer).length > 0, 30_000, 200), 'the game is founded').to.equal(true);
    expect(hand().filter((name) => dealt.includes(name)), `no dealt project was bought (hand ${hand().join(', ')})`).to.deep.equal([]);
  });
});
