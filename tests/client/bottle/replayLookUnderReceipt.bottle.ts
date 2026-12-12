/*
 * THE PLAYER LOOKS AROUND WHILE THE TABLE'S RECEIPT IS OWED — `wait-graph/ceiling/sitting:receipt-ready` (the autopilot's
 * bottle game 251043, the first pass whose pilot walks the sections in rotation).
 *
 * Sponsored Projects pays every card of the winner's and draws them cards: the draw is taken, its step leaves the zone,
 * and the receipt stands there. The player opened the Colonies over the sitting meanwhile. The sitting counted that
 * screen for a step of its own standing in the zone, and the receipt waited for it to its ceiling, nine seconds.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('a look over the sitting is not a step of it: the table\'s receipt plays', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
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

  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const label = (live: ConsoleBottle): string | undefined => live.offered().find((offer) => offer.key === 'Enter')?.label;
  const kinds = (live: ConsoleBottle): Array<string> => live.frames().map((frame) => frame.split(':')[0]);

  for (const looks of [false, true]) {
    it(looks ? 'the Colonies opened as the last drawn card is taken' : 'THE CONTROL: the player stays with the sitting', async () => {
      const live = await bootBottle(await bottleServer().bootFixture('parliament-sponsored-assembly'));
      const seen: Array<string> = [];
      const note = (): void => {
        const pane = doc().querySelector('[data-sit-receipt]') !== null;
        if (pane && seen.length === 0) {
          seen.push(kinds(live).join(' > '));
        }
      };
      await live.advance(6_000);
      // The player passes: the generation ends, and the Parliament sits.
      for (const key of ['Comma', 'ArrowDown', 'Enter'] as const) {
        await live.press(key);
        await live.advance(1_000);
      }
      // By what A offers: the sitting, its verdict, the drawn cards — until the last one is taken.
      const pressed: Array<string | undefined> = [];
      for (let i = 0; i < 40 && !/^(Collect|Take)/.test(label(live) ?? ''); i++) {
        pressed.push(label(live));
        await live.press('Enter');
        await live.advance(1_500);
      }
      expect(label(live), `the draw is offered (${pressed.join(' / ')}; bar «${live.bar()}»)`).to.match(/^(Collect|Take)/);
      for (let i = 0; i < 8 && /^(Collect|Take)/.test(label(live) ?? ''); i++) {
        const asked = live.view()?.waitingFor;
        const last = asked?.type === 'card' && asked.cards.length === 1;
        await live.press('Enter');
        // (The receipt stands half a second after the last take: the look is there before it.)
        await live.advance(last ? 50 : 500);
        if (last) {
          break;
        }
      }
      if (looks) {
        live.pageModules.consoleWorkspaceStack.enterWorkspace('colonies');
      }
      for (let i = 0; i < 160; i++) {
        note();
        await live.advance(100);
      }
      expect(seen, `the receipt stood (bar «${live.bar()}», frames ${live.frames().join(' > ')})`).to.have.length(1);
      expect(live.lines().filter((line) => /sitting:receipt-ready/.test(line)), 'and it waited for nobody').to.deep.equal([]);
      expect(live.liveness().defects.map((defect) => defect.cls), 'nothing is filed').to.deep.equal([]);
    });
  }
});
