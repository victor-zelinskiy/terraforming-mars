/*
 * THE OPENING COMES BACK AFTER THE CARD HAS LANDED (#531, #533 — the Autopilot's game 313002, both browser worlds).
 *
 * «Head Start» played last gives two ordinary actions, and the second is a card from the hand. The answer that ends the window carries the
 * card's own landing — and the start, which holds the screen from its launch to its end, came back in the same flush: the hand left under the
 * card, its play composer jumped out of its zone over the start, and the «+3» the card printed ticked with no token.
 * Here: Media Group, then Energy Tapping (+1 energy production), with the launch's own hold standing. Until the card has landed and paid, the
 * receiving stage stands and no start is on the stack; then the start comes back by itself. Synthetic layout.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;

describe('replay · the last bonus action of the opening is a card from the hand', function() {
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
  const has = (selector: string): boolean =>
    (globalThis as unknown as {window: {document: Document}}).window.document.querySelector(selector) !== null;
  const start = (live: ConsoleBottle) => live.pageModules.consoleStartState.consoleStartState;
  const hero = (live: ConsoleBottle) => live.pageModules.consolePlayedHero.playedHeroState;
  async function pressUntil(live: ConsoleBottle, key: BottleKey, done: () => boolean, tries = 8, gap = 900): Promise<void> {
    for (let i = 0; i < tries && !done(); i++) {
      await live.press(key);
      await live.advance(gap);
    }
  }
  /** Plays the hand's first card; every state of the screen while the card lands, as it changes. */
  async function playFromHand(live: ConsoleBottle, seat: string): Promise<Array<string>> {
    const server = bottleServer();
    await pressUntil(live, 'Period', () => has('.con-quick'), 4);
    await pressUntil(live, 'Enter', () => has('.con-hand'));
    const asked = server.seatTruth(seat).promptId;
    for (let i = 0; i < 14 && server.seatTruth(seat).promptId === asked; i++) {
      await live.press(live.offered().some((o) => o.key === 'Enter') ? 'Enter' : 'ArrowRight');
      await live.advance(server.seatTruth(seat).promptId === asked ? 700 : 20);
    }
    expect(server.seatTruth(seat).promptId, `the premise: the card was played (bar «${live.bar()}»)`).to.not.equal(asked);
    const states: Array<string> = [];
    for (let ms = 0; ms < 14_000; ms += 50) {
      const now = hero(live).active ?
        `${hero(live).phase} · ${live.frames().join('>') || 'the board'} · the receiving stage ${has('.con-recv') ? 'stands' : 'is gone'}` :
        `landed · ${live.frames().join('>') || 'the board'}`;
      if (now !== states.at(-1)) {
        states.push(now);
      }
      await live.advance(50);
    }
    return states;
  }

  /*
   * …AND ON A PAGE OPENED IN THE MIDDLE OF THE OPENING (the pilot's game 600418: the seat had answered on another device). Nothing holds the start
   * there past its questions: it never came back, and the gain «Head Start» owes at the window's end was held on the rail for six seconds
   * with nowhere to be told.
   */
  for (const launchedHere of [true, false]) {
    it(`the card lands and pays on its own stage; the start comes back after it — ${launchedHere ? 'the page that launched the game' : 'a page opened in the middle'}`, async () => {
      const server = bottleServer();
      const table = server.bootNewGame(1, {
        preludeExtension: true, promoCardsOption: true, corporateEra: true,
        customCorporationsList: [CardName.CREDICOR], customPreludes: [CardName.ALLIED_BANK, CardName.HEAD_START],
      }, '-bonus-long-stay');
      const seat = table.seats[0].id;
      const live = await bootBottle(table, {layout: 'synthetic'});
      await live.advance(3_000);
      if (launchedHere) {
        live.pageModules.consoleStartState.holdStartScene(); // (the launch's own press does it: from there the start stands to its end)
      }
      const opened = await server.answerAs(seat, {type: 'initialCards', responses: [
        {type: 'card', cards: [CardName.CREDICOR]}, {type: 'card', cards: [CardName.ALLIED_BANK, CardName.HEAD_START]},
        {type: 'card', cards: [CardName.MEDIA_GROUP, CardName.ENERGY_TAPPING]},
      ]} as never);
      expect(opened.status, opened.body.slice(0, 200)).to.equal(200);
      for (let i = 0; i < 40 && start(live).bonusAct.stage !== 'standing'; i++) {
        await live.advance(1_000);
        if (start(live).bonusAct.stage === 'idle' && live.offered().some((o) => o.key === 'Enter')) {
          await live.press('Enter');
        }
      }
      expect(start(live).bonusAct.stage, `the premise: the bonus window stands — bar «${live.bar()}»`).to.equal('standing');
      await live.advance(1_500);
      await pressUntil(live, 'Enter', () => !has('.con-start'), 6, 1_500);
      await live.advance(2_000);

      await playFromHand(live, seat);
      expect(server.seatTruth(seat).phase, 'the premise: one action of the two is left').to.equal('preludes');
      const energy = live.view()?.thisPlayer.energyProduction ?? 0;
      const states = await playFromHand(live, seat);
      expect(server.seatTruth(seat).phase, 'the premise: it was the opening\'s last answer').to.equal('action');
      expect((live.view()?.thisPlayer.energyProduction ?? 0) - energy, 'the premise: a card that pays').to.equal(1);

      const said = states.join('\n  ');
      // (…as the hand CLOSES it is the start's screen again: one hand-over, with no bare board between them.)
      expect(states.filter((state) => state.includes('start') && !/^(?:closing|landed)/.test(state)), `no start under a landing card:\n  ${said}`).to.deep.equal([]);
      expect(states.filter((state) => state.startsWith('showing-result') && state.includes('is gone')), `it pays on its own stage:\n  ${said}`).to.deep.equal([]);
      expect(states.some((state) => state.startsWith('showing-result')), `the premise: it paid at all:\n  ${said}`).to.equal(true);
      expect(states.some((state) => state === 'landed · start:browse'), `the start is back, by itself, once it has:\n  ${said}`).to.equal(true);
      expect(live.frames(), 'and leaves for good: the opening is over').to.deep.equal([]);
      expect(live.pageModules.consoleResourceTransfer.heldRowsSaid(), 'and the rail keeps nothing back').to.equal('');
      expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d)), 'nothing broke on the way').to.deep.equal([]);
    });
  }
});
