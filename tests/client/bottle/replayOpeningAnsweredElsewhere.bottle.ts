/*
 * THE OPENING WAS ANSWERED ON ANOTHER DEVICE while this page stood on its marks (the pilot's game 314004, 2026-12-28 — an evening beside the game).
 *
 * The player marks their corporation and cards here, puts the handheld down and takes the opening from the couch, with other cards. This page followed the
 * table: it played the scene of ITS marks — the chosen cards rising off the summary and landing in the game — with cards nobody had bought, five of them
 * with nothing on screen to be lifted from. The player saw their opening where they made it; whoever comes back to this page wants the table as it is.
 *
 * A page with no marks of its own has nothing to say of the opening, and follows, as ever.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

describe('replay · the opening was answered on another device', function() {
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

  for (const marked of [true, false]) {
    it(marked ? 'a page with marks of its own opens anew on the table as it is' : 'a page with none follows the table', async () => {
      const server = bottleServer();
      const table = server.bootNewGame(1, {preludeExtension: false, corporateEra: true, customCorporationsList: [CardName.CREDICOR, CardName.HELION]}, `-elsewhere-${marked}`);
      const viewer = table.seats[0].id;
      const live = await bootBottle(table, {layout: 'synthetic'});
      await live.advance(6_000);
      const state = live.pageModules.consoleStartState.consoleStartState;
      if (marked) {
        const press = async (key: BottleKey, ms: number): Promise<void> => {
          await live.press(key);
          await live.advance(ms);
        };
        for (let i = 0; i < 6 && state.corp === undefined; i++) {
          await press('Enter', 1_500);
        }
        for (let i = 0; i < 8 && state.projects.length < 3; i++) {
          if (state.projects.length === 0 && i % 3 === 0) {
            await press('Period', 4_000); // (the step after the corporation)
          }
          await press('Enter', 1_500);
          await press('ArrowRight', 400);
        }
        await press('Period', 6_000); // the summary, where the marks stand to be confirmed
        expect({corp: state.corp !== undefined, projects: state.projects.length > 0}, `the marks stand — bar «${live.bar()}»`).to.deep.equal({corp: true, projects: true});
      }
      const n = live.lines().length;
      const opened = await server.answerAs(viewer, {type: 'initialCards', responses: [{type: 'card', cards: [CardName.HELION]}, {type: 'card', cards: []}]} as never);
      expect(opened.status, opened.body.slice(0, 200)).to.equal(200);
      await live.advance(12_000);
      const said = live.lines().slice(n);
      expect({anew: live.navigationsAsked() > 0, lied: said.filter((line) => line.includes('start-flight:'))}, said.slice(-6).join(' ¦ ').slice(0, 500))
        .to.deep.equal({anew: marked, lied: []});
      if (marked) {
        expect(said.some((line) => line.includes('[transport] reload — the opening was answered elsewhere')), 'and says why').to.equal(true);
      } else {
        expect(live.view()?.waitingFor?.type, 'it stands on the table as it is').to.not.equal('initialCards');
      }
    });
  }

  /*
   * …AND THE WHOLE GENERATION WAS (the monkey with a life elsewhere, 2026-12-28 — `valley-trust-burn`): the first action was begun on this page, and its
   * pick, the turns after it and the pass were made on another. The server asked the second generation's purchase, and the opening stood over it
   * with «A Play now» for as long as anybody looked: its stage ended only at the turn's menu, and every other question counted as its own. No net
   * named it — B was open.
   */
  it('the first action begun here, the generation ended there: the opening leaves by itself, and the question asked stands on the screen', async () => {
    const server = bottleServer();
    const table = await server.bootFixture('valley-trust-burn');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(4_000);
    const offered = (): string => live.offered().find((verb) => verb.key === 'Enter')?.label ?? '';
    for (let i = 0; i < 6 && !/Take first action/i.test(offered()); i++) {
      await live.advance(1_000);
    }
    expect(offered(), 'the premise: the corporation owes its first action').to.match(/Take first action/i);
    for (let i = 0; i < 4 && server.seatTruth(viewer).waitingFor !== 'card'; i++) {
      await live.press('Enter');
      await live.advance(1_500);
    }
    expect(server.seatTruth(viewer).waitingFor, 'the premise: the action asks its pick').to.equal('card');
    // The rest of the generation on the other device, between two looks of this page: whatever is asked is answered, a pass wherever one is offered.
    const bought = (): boolean => server.seatTruth(viewer).phase === 'research' && server.seatTruth(viewer).waitingFor === 'card';
    for (let i = 0; i < 60 && !bought(); i++) {
      for (const seat of table.seats) {
        if (!bought() && server.seatTruth(seat.id).waitingFor !== undefined) {
          await server.seatAnswersRandomly(seat.id, 100 + i, 1);
        }
      }
    }
    await live.advance(4_000);
    expect({generation: live.view()?.game.generation, asked: live.view()?.waitingFor?.type}, 'the premise: the second generation asks its purchase').to.deep.equal({generation: 2, asked: 'card'});
    expect(await live.until(() => !live.frames().some((frame) => frame.startsWith('start:')), 15_000, 100), `the opening has left — frames ${live.frames().join('>')}, bar «${live.bar()}»`).to.equal(true);
    expect(await live.until(() => live.frames().some((frame) => frame.startsWith('draft:')) || /Open/.test(live.bar()), 15_000, 100), `the purchase, or its plate — frames ${live.frames().join('>')}, bar «${live.bar()}»`)
      .to.equal(true);
    expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls))).to.deep.equal([]);
  });

  /*
   * …AND THE PLAYER WAS READING ONE OF ITS CARDS (the monkey with a life elsewhere, 2026-12-28 — `space-lanes-start`): a prelude stood full-screen with
   * «A Play now» while the opening was finished on another device. The start left with its last look at the table; its verb stood on in the viewer, and
   * A pressed a scene that was gone: the card's flight was armed with nobody to send it, and brought the start back over the question asked now.
   */
  it('a card of the opening read full-screen while it is finished there: its verb goes with the opening, and A plays nothing', async () => {
    const server = bottleServer();
    const table = await server.bootFixture('space-lanes-start');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(4_000);
    const offered = (): string => live.offered().find((verb) => verb.key === 'Enter')?.label ?? '';
    await live.press('Enter');
    await live.advance(9_000);
    await live.press('KeyX');
    await live.advance(3_000);
    expect({viewer: (globalThis as unknown as {window: {document: Document}}).window.document.querySelector('dialog, .con-zoom, .card-zoom-container') !== null, a: offered()}, 'the premise: a prelude is read, and A plays it from there').to.deep.equal({viewer: true, a: 'Play now'});
    // …all of it between two looks of this page: the last prelude, two cards, an aquifer — whose cell is what this page finds asked.
    for (const seed of [493781299, 1642013901, 1591350920, 683608576, 889082241]) {
      await server.seatAnswersRandomly(viewer, seed, 0.05);
    }
    await live.advance(4_000);
    expect({asked: live.view()?.waitingFor?.type, start: live.frames().some((frame) => frame.startsWith('start:'))}, 'the premise: a cell is asked, and the opening is not on the screen')
      .to.deep.equal({asked: 'space', start: false});
    expect(offered(), 'nobody is there to play it').to.not.equal('Play now');
    const age = server.seatTruth(viewer).gameAge;
    await live.press('Enter');
    await live.advance(6_000);
    expect({age: server.seatTruth(viewer).gameAge, start: live.frames().some((frame) => frame.startsWith('start:'))}).to.deep.equal({age, start: false});
    expect(live.liveness().defects.map((defect) => defect.cls).filter((cls) => !/board-glide|board-fit|board-geometry/.test(cls))).to.deep.equal([]);
  });
});
