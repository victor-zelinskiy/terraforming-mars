/*
 * A LAW THAT PAYS THE CARD YOU CHOOSE PAYS IT ON THE SCREEN YOU CHOSE IT ON (#512 — the browser pilot's game 306023: three microbes for Extremophiles, twice a
 * game, ticked with nothing flown).
 *
 * The chosen card stays in its place and the law's tokens fly onto it: the pick is the stage of its own answer. But the surface of a question is held only until the
 * answer is sent, and then judged anew by whether it might COME alive now. A scene still ending beside it — a viewer closing, a story of the board — said no, and
 * the pick was gone thirty milliseconds before the tokens asked where the card stood. The live «on which card» pick had been spared for the same reason
 * (Arabia Terra, 2026-11-06); the law's payout and the table's layout had not.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('replay · a law\'s payout keeps the pick it lands on', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const server = bottleServer();
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  type Wire = {waitingFor?: {promptId?: number, resourceGainPrompt?: unknown, choiceContext?: {source?: {kind?: string}}}};
  const pickOf = async (seat: string): Promise<number | undefined> => {
    const wf = (JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as Wire).waitingFor;
    return wf?.resourceGainPrompt !== undefined && wf.choiceContext?.source?.kind === 'resolution' ? wf.promptId : undefined;
  };

  it('a scene that still plays as the answer is sent does not take the pick away', async () => {
    const table = await server.bootFixture('parliament-greens-assembly');
    const viewer = table.seats[0].id;
    const live: ConsoleBottle = await bootBottle(table, {layout: 'synthetic'});
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    const stands = (): boolean => doc().querySelector('.con-parl .con-cards__slot[data-zoom-slot]') !== null;
    await live.advance(6_000);
    for (let i = 0; i < 60 && await pickOf(viewer) === undefined; i++) {
      if (live.view()?.waitingFor?.type === 'or' && live.frames().length === 0) {
        await press('Comma', 600);
        await press('ArrowDown', 600);
      }
      await press('Enter', 1_500);
    }
    const asked = await pickOf(viewer);
    expect(asked, 'the premise: the law asks which card it pays').to.not.equal(undefined);
    expect(await live.until(() => stands() && live.offered().some((o) => o.label === 'Select'), 30_000, 100), `the pick stands — ${live.bar()}`).to.equal(true);
    await live.advance(1_000);

    // A scene beside it is still ending.
    const scene = live.pageModules.animationHold.beginAnimationHold('replay:a scene beside the pick', {maxHoldMs: 20_000});
    await live.advance(100);
    expect(stands(), 'the pick was on screen first: a scene does not take it away').to.equal(true);
    await live.press('Enter');
    const gone: Array<string> = [];
    for (let ms = 16; ms <= 320; ms += 16) {
      await live.advance(16);
      if (!stands()) {
        gone.push(`${ms} ms`);
      }
    }
    scene.release();
    expect(server.seatTruth(viewer).promptId, 'the answer is taken').to.not.equal(asked);
    expect(gone, 'the pick stands while the law pays the card on it').to.deep.equal([]);
  });
});
