/*
 * A FINISHED SCREEN IS LEFT, NEVER SET ASIDE — and the way back to the question stands where it stood (FREEZE ZERO —
 * issues #468–#475 and #399: two roads of one root).
 *
 * «Свернуть» parks a decision so the player can come back to it. A screen whose decision is ALREADY MADE has nothing to
 * come back to, and parked it took the place of what did:
 *
 *  · THE OPENING (#468–#475, twelve presses on `pluto-settlements-3`). The solo opening asks which colony tile leaves; the
 *    player sets it aside, opens «Колонии» from the wheel to look, and answers right there. The server goes on to the
 *    opening's next step — and B on the finished Colonies parked THEM over the opening. The start was in neither home of
 *    the stack: «Вернуться» led to a colony grid that answers nothing, the start's question had no surface, and only a
 *    reload brought it back.
 *  · THE LOST ANSWER (#399, the browser's game 278019). Another seat's trade pays the viewer's settlements on Pluto; the
 *    last discard is answered, and the answer is lost on the wire. The page learns the next question by its poll — and
 *    the discard's hand went on standing in the Colonies over the next phase, on a bar that still offered a card to play.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {isInputPost} from '../../testing/questionShape';
import type {WireFault} from './bottleNet';
import type {CardName} from '../../../src/common/cards/CardName';
import {ColonyName} from '../../../src/common/colonies/ColonyName';

type MenuModel = {options?: ReadonlyArray<{title?: string | {message: string}}>};

describe('A FINISHED SCREEN IS LEFT, NEVER SET ASIDE', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const stack = (live: ConsoleBottle): {frames: string, parked: string} => ({
    frames: live.frames().map((frame) => frame.split(':')[0]).join(';'),
    parked: live.pageModules.consoleWorkspaceStack.workspaceStackState.parked.map((frame) => frame.kind).join(';'),
  });
  const asks = (live: ConsoleBottle): number | undefined => bottleServer().seatTruth(live.seatId).promptId;
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] parked [${stack(live).parked}] asks ${bottleServer().seatTruth(live.seatId).waitingFor}#${asks(live)} bar «${live.bar().slice(0, 90)}»`;
  /** The defects the page filed — beside the words of the board's own fit, which a synthetic layout says of itself. */
  const defects = (live: ConsoleBottle, own: ReadonlyArray<string> = []): Array<string> =>
    live.liveness().defects.map((d) => d.cls).filter((cls) => !/board-glide|board-fit/.test(cls) && !own.includes(cls));

  /** The opening's «which colony tile leaves» set aside, and «Колонии» opened from the wheel to look. */
  async function lookBesideTheOpening(): Promise<{live: ConsoleBottle, press: (key: BottleKey, ms: number) => Promise<void>, question: number | undefined}> {
    const live = await bootBottle(await bottleServer().bootFixture('pluto-settlements-3'), {layout: 'synthetic'});
    const press = async (key: BottleKey, ms: number): Promise<void> => {
      await live.press(key);
      await live.advance(ms);
    };
    await live.advance(5_000);
    for (let i = 0; i < 6 && bottleServer().seatTruth(live.seatId).waitingFor === 'card'; i++) {
      await press('Enter', 1_500);
    }
    expect(await live.until(() => stack(live).frames === 'start;colonies', 10_000, 100), `the opening asks which tile leaves · ${told(live)}`).to.equal(true);
    await live.advance(2_000);
    const question = asks(live);
    await press('Escape', 1_500);
    expect(stack(live), 'the opening is set aside with its step').to.deep.equal({frames: '', parked: 'start;colonies'});
    await press('Period', 900);
    await press('ArrowRight', 700);
    expect(stack(live), 'the player looks at the colonies beside it').to.deep.equal({frames: 'colonies', parked: 'start;colonies'});
    return {live, press, question};
  }

  it('THE OPENING, answered in a look beside it: the finished look leaves, and A brings the opening back to its next step (#468–#475)', async () => {
    const {live, press, question} = await lookBesideTheOpening();
    await press('Enter', 1_500);
    await press('Enter', 4_000);
    expect(asks(live), 'the tile is removed — the server asks the opening\'s next step').to.not.equal(question);
    expect(stack(live), `the finished look has left; the opening waits where it was set aside · ${told(live)}`).to.deep.equal({frames: '', parked: 'start;colonies'});
    const next = asks(live);
    await press('Enter', 3_000);
    expect(stack(live), `the opening is back, without the step that is answered · ${told(live)}`).to.deep.equal({frames: 'start', parked: ''});
    await press('Enter', 4_000);
    expect(asks(live), 'and its next step is answered there').to.not.equal(next);
    expect(defects(live), 'nothing is filed').to.deep.equal([]);
  });

  it('B on the look while the question still stands closes the look — the opening\'s park is not replaced', async () => {
    const {live, press, question} = await lookBesideTheOpening();
    await press('Escape', 1_500);
    expect(stack(live), told(live)).to.deep.equal({frames: '', parked: 'start;colonies'});
    await press('Enter', 2_500);
    expect(stack(live), 'A brings the same question back').to.deep.equal({frames: 'start;colonies', parked: ''});
    expect(asks(live)).to.equal(question);
    expect(defects(live), 'nothing is filed').to.deep.equal([]);
  });

  // The two ways a move is MADE and its answer never read: it does not parse; it never comes (the wire's minute).
  const LOST: ReadonlyArray<{fault: WireFault, says: string, waitS: number}> = [
    {fault: 'malformed', says: 'error/page-error', waitS: 20},
    {fault: 'lost', says: 'transport/server-silent', waitS: 90},
  ];
  for (const {fault, says, waitS} of LOST) {
    it(`THE LAST DISCARD OF PLUTO's PAYOUT, its answer «${fault}», the next phase learnt by the poll: the payout's screens leave, the research has its plate (#399)`, async () => {
      const server = bottleServer();
      const table = await server.bootFixture('pluto-settlements-foreign');
      const [viewer, other] = table.seats.map((seat) => seat.id);
      const live = await bootBottle(table);
      const menuOf = async (): Promise<Array<string>> => {
        const model = JSON.parse((await server.request('GET', `/api/player?id=${other}`)).body) as {waitingFor?: MenuModel};
        return (model.waitingFor?.options ?? []).map((option) => typeof option.title === 'string' ? option.title : option.title?.message ?? '');
      };
      const otherAnswers = async (title: string, response: Record<string, unknown>): Promise<void> => {
        const index = (await menuOf()).indexOf(title);
        expect(index, `the other seat's menu offers «${title}»`).to.be.at.least(0);
        expect((await server.answerAs(other, {type: 'or', index, response} as Parameters<typeof server.answerAs>[1])).status, title).to.equal(200);
      };
      await live.advance(4_000);
      // The other seat spends its turn, the viewer passes (LT, ↓, the confirm): from here the viewer is asked off-turn only.
      const hand = (JSON.parse((await server.request('GET', `/api/player?id=${other}`)).body) as {cardsInHand: Array<{name: CardName}>}).cardsInHand;
      await otherAnswers('Sell patents', {type: 'card', cards: [hand[0].name]});
      await otherAnswers('End Turn', {type: 'option'});
      expect(await live.until(() => live.view()?.waitingFor?.type === 'or', 15_000, 250), 'the turn came to the viewer').to.equal(true);
      await live.advance(3_000);
      for (const key of ['Comma', 'ArrowDown', 'Enter'] as const) {
        await live.press(key);
        await live.advance(900);
      }
      expect(await live.until(() => server.seatTruth(viewer).waitingFor === undefined, 8_000, 250), 'the viewer has passed').to.equal(true);
      await live.advance(3_000);
      await otherAnswers('Trade with a colony tile',
        {type: 'and', responses: [{type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', colonyName: ColonyName.PLUTO}]});
      expect(await live.until(() => live.view()?.waitingFor?.type === 'card', 15_000, 100), 'the payout asks the viewer').to.equal(true);
      // The payout is played by its own offers until its LAST discard is pressed — and that press loses its answer.
      const last = (): boolean => {
        const marker = live.view()?.waitingFor?.discardPrompt?.colonyBonus;
        return marker !== undefined && marker.index === marker.total;
      };
      let armed = false;
      for (let i = 0; i < 60 && server.seatTruth(viewer).waitingFor !== undefined; i++) {
        if (!armed && last() && /Discard/.test(live.bar())) {
          armed = true;
          live.wire.faultNext(isInputPost, fault);
        }
        if (live.offered().some((o) => o.key === 'Enter')) {
          await live.press('Enter');
        }
        await live.advance(400);
      }
      expect(live.wire.faulted.map((f) => f.fault), 'the last discard\'s answer was lost').to.deep.equal([fault]);
      expect(server.seatTruth(viewer).waitingFor, 'the server took the discard').to.equal(undefined);
      // The other seat passes: the next generation's research asks the viewer before the page has heard anything.
      await otherAnswers('Pass for this generation', {type: 'option'});
      expect(server.seatTruth(viewer).waitingFor, 'the research asks').to.equal('card');
      const plate = (): boolean => live.frames().length === 0 && live.offered().some((o) => o.key === 'Enter' && o.label === 'Open');
      for (let t = 0; t < waitS && !plate(); t++) {
        // (The alert of the lost answer is the player's to read: A closes it.)
        if (live.offered().some((o) => o.key === 'Enter' && o.label === 'OK')) {
          await live.press('Enter');
        }
        await live.advance(1_000);
      }
      expect(plate(), `the payout's screens left, and the research has its plate · ${told(live)}`).to.equal(true);
      await live.press('Enter');
      expect(await live.until(() => stack(live).frames === 'draft', 8_000, 100), `A opens the research · ${told(live)}`).to.equal(true);
      expect(defects(live, [says]), 'beside the wire\'s own word nothing is filed').to.deep.equal([]);
    });
  }
});
