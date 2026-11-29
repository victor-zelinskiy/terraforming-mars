import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {startReactorPlace} from '@/client/components/console/consoleStartSceneState';

/*
 * THE START AS A REACTOR'S PLACE — what it lifts, it settles; what it was never asked to lift for, it never touches
 * (FREEZE ZERO · B2 — the box's game 3025, and CI's game 599 on the same road, #199). The start waits for its
 * corporation's face while the ceremony brings it (seconds of it), so a cut of the reaction often lands INSIDE that wait:
 *  · the face that arrives after the cut was lifted for a run that no longer existed — nobody settled it;
 *  · the cut asked the place to settle the card it was still waiting for, and the place, having lifted nothing, looked a
 *    face up and settled THAT — a settle stops every tween of the element (`settleInPlace`): the seat's card in the
 *    middle of its own flight into the seat was stopped and its transform cleared;
 *  · and the second settle of one lift (the cut's, then a dead run's recede) looked a face up again.
 * The place settles the element IT lifted, once, and looks nothing up; its wait for a face ends with the run.
 */
describe('startReactorPlace — the face that rose is the face that settles, and only that one', () => {
  const card = CardName.POSEIDON;
  type Witness = {lifted: Array<HTMLElement>, settled: Array<HTMLElement>, lookedUp: number};
  const place = (arrive: () => Promise<HTMLElement | undefined>, shown: HTMLElement | undefined) => {
    const seen: Witness = {lifted: [], settled: [], lookedUp: 0};
    const p = startReactorPlace({
      standsIn: (c) => c === card,
      face: (_c, wait) => {
        if (!wait) {
          seen.lookedUp++;
          return Promise.resolve(shown);
        }
        return arrive();
      },
      visibleFace: () => shown,
      lift: async (el) => {
        seen.lifted.push(el);
      },
      settle: async (el) => {
        seen.settled.push(el);
      },
    });
    return {p, seen};
  };

  it('a face that arrives after the run was cut is never lifted', async () => {
    const face = document.createElement('div');
    let arrive: (el: HTMLElement) => void = () => {};
    const arrived = new Promise<HTMLElement>((resolve) => {
      arrive = resolve;
    });
    const {p, seen} = place(() => arrived, face);
    const run = new AbortController();
    const emerging = p.emergeTarget(card, run.signal);
    run.abort(); // the reaction's run is cut while the start still waits for the corporation's face
    arrive(face);
    await emerging;
    expect(seen.lifted, 'no lift for a run that ended').deep.eq([]);
  });

  it('the settle settles the element the place LIFTED — once — and a settle with nothing lifted looks no face up and touches none', async () => {
    const lifted = document.createElement('div');
    const seatInFlight = document.createElement('div');
    document.body.append(lifted, seatInFlight);
    try {
      const {p, seen} = place(() => Promise.resolve(lifted), seatInFlight);
      await p.emergeTarget(card, new AbortController().signal);
      expect(seen.lifted).deep.eq([lifted]);
      await p.settleTarget(card);
      await p.settleTarget(card); // the second settle of ONE lift
      expect(seen.settled, 'the lifted face, once').deep.eq([lifted]);
      expect(seen.lookedUp, 'no face looked up to be settled').eq(0);
      // The cut asks the place to settle a card it is still WAITING for (it lifted nothing): nothing is touched — least
      // of all the seat's card in the middle of its own flight.
      const waiting = place(() => new Promise<HTMLElement | undefined>(() => {}), seatInFlight);
      void waiting.p.emergeTarget(card, new AbortController().signal);
      await waiting.p.settleTarget(card);
      expect(waiting.seen.settled, 'nothing lifted — nothing settled').deep.eq([]);
      expect(waiting.seen.lookedUp).eq(0);
    } finally {
      lifted.remove();
      seatInFlight.remove();
    }
  });

  it('the lifted element settles even once it has left the document (its lift and its mark must come off it)', async () => {
    const lifted = document.createElement('div');
    document.body.append(lifted);
    const {p, seen} = place(() => Promise.resolve(lifted), undefined);
    await p.emergeTarget(card, new AbortController().signal);
    lifted.remove();
    await p.settleTarget(card);
    expect(seen.settled).deep.eq([lifted]);
  });
});
