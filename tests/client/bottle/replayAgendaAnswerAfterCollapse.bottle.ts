/*
 * THE WINNER'S QUESTION OUTLIVES THE BEAT THAT BROUGHT IT (#419 — whole games of the Autopilot on `scenario-career`, three
 * times in two games: thirty seconds of a question with no way to answer it).
 *
 * THE ROAD. The sitting's winner takes a step of the Agenda, and Arwind Inc. with a second holder asks which card takes the
 * fighter. The enactment page plays the step first, says «told», and the question opens on that word. The player presses B
 * «Collapse» while the step plays: the play is cut, the page has been booked as PLAYED since before its first beat, and the
 * word was never said. Back in the sitting nothing is left to play and nothing opens the question — the bar reads
 * `X Inspect · B Collapse` for as long as the player stays.
 *
 * THE LAW: a question of the server's opens on the STATE — the page has nothing more to play before it — never on the edge of
 * a beat that may be cut. The sitting is collapsed here at moments of the step and after it, one boot each: wherever B falls,
 * the player comes back to a pick they can make.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle, SITTING_ENDS} from './consoleBottle';
import {bottleServer} from './bottleNode';

type PageWindow = {document: {querySelector(q: string): unknown, querySelectorAll(q: string): ArrayLike<unknown>}};
const doc = (): PageWindow['document'] => (globalThis as unknown as {window: PageWindow}).window.document;
const sees = (selector: string): boolean => doc().querySelector(selector) !== null;
const PICK = '.con-parl [data-embed-slot="parliament-answer"] .con-cards__slot';

describe('replay · the winner\'s question is there when the player comes back to the sitting (#419)', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  const asked = (live: ConsoleBottle): boolean =>
    (live.view()?.waitingFor as {agendaWalkPrompt?: {reason?: string}} | undefined)?.agendaWalkPrompt?.reason === 'phase';

  async function toTheSitting(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('arwind-sitting-win'), {layout: 'synthetic', onscreen: SITTING_ENDS});
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(4_000);
    for (let i = 0; i < 4 && sees('.con-parl'); i++) {
      await press('Escape', 900);
    }
    await live.advance(2_000);
    for (let i = 0; i < 6 && !sees('.con-quick'); i++) {
      await press('Comma', 700);
    }
    await press('ArrowDown', 600);
    expect(await live.until(() => sees('.con-confirm'), 3_000, 100), `the pass confirms (${live.screen()})`).to.equal(true);
    await press('Enter', 900);
    expect(await live.until(() => sees('.con-parl') || sees('.con-mandatory'), 60_000, 100), 'the sitting comes up after the pass').to.equal(true);
    if (!sees('.con-parl')) {
      await press('Enter', 300);
    }
    expect(await live.until(() => asked(live), 60_000, 50), 'premise: the server asks the winner which card takes the fighter').to.equal(true);
    return live;
  }

  it('the control: left to play, the step is told and the pick stands', async () => {
    const live = await toTheSitting();
    expect(await live.until(() => doc().querySelectorAll(PICK).length === 2, 60_000, 100), `the pick of two holders stands (bar «${live.bar()}»)`).to.equal(true);
  });

  for (const ms of [200, 1_200, 2_500, 4_000, 6_000]) {
    it(`collapsed ${ms} ms after the question came: back in the sitting the pick stands`, async () => {
      const live = await toTheSitting();
      await live.advance(ms);
      const stood = doc().querySelectorAll(PICK).length;
      await live.press('Escape');
      await live.advance(1_500);
      const away = live.frames().length === 0;
      for (let i = 0; i < 4 && !sees('.con-parl'); i++) {
        await live.press('Enter');
        await live.advance(1_500);
      }
      expect(sees('.con-parl'), `back in the sitting (collapsed ${away}, frames ${live.frames().join('>')}, bar «${live.bar()}»)`).to.equal(true);
      expect(await live.until(() => doc().querySelectorAll(PICK).length === 2, 60_000, 250),
        `the pick stands again (before the collapse: ${stood} cards; now ${doc().querySelectorAll(PICK).length}, bar «${live.bar()}», frames ${live.frames().join('>')})`).to.equal(true);
      // …and it is a pick that ANSWERS: the chain the server paused goes on.
      for (let i = 0; i < 12 && asked(live); i++) {
        await live.press(live.offered().some((o) => o.key === 'KeyX' && !/inspect/i.test(o.label)) ? 'KeyX' : 'Enter');
        await live.advance(1_200);
      }
      expect(asked(live), `the fighter is given (bar «${live.bar()}»)`).to.equal(false);
    });
  }
});
