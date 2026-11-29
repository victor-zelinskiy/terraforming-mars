import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {seatReactorEmergence, startReactorPlace} from '@/client/components/console/consoleStartSceneState';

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

  it('its settle answers the settle ITSELF — the promise that names the face it marked (LAW C\'s hand-over adopts that face, never a wrapper\'s)', async () => {
    const lifted = document.createElement('div');
    document.body.append(lifted);
    try {
      const marked = Object.assign(Promise.resolve(), {settleMark: {face: lifted, live: () => true}});
      const p = startReactorPlace({standsIn: () => true, face: () => Promise.resolve(lifted), visibleFace: () => lifted, lift: async () => {}, settle: () => marked});
      await p.emergeTarget(card, new AbortController().signal);
      expect(p.settleTarget(card), 'the settle itself, not a promise wrapped around it').eq(marked);
    } finally {
      lifted.remove();
    }
  });
});

/*
 * THE FIRST ACTION'S SEAT AS A REACTOR'S PLACE (the start's stage — `ConsoleStartScene` hands it to the first action's
 * rail; law 3: the seated card comes forward out of its seat, a 14 px lift and back). A PLACE THAT LIFTED SETTLES WHAT IT
 * LIFTED (LAW B of the card-reaction framework): the director reads «shows no face» AFTER the lift — the seat that has
 * changed its card meanwhile (or lost its element) answers no face, the faceless branch asks the place to settle, and the
 * seat used to look its element up AGAIN and settle only while the card was still the seated one: the lift it made stood
 * for good, on whatever card the seat shows now — a lift that wears no mark, invisible to every reader.
 */
describe('seatReactorEmergence — the seat settles the element it lifted, whatever it shows by then', () => {
  const card = CardName.POSEIDON;
  const seat = (): {el: HTMLElement, moves: Array<[HTMLElement, boolean]>, deps: {seated: () => CardName | undefined, seatEl: () => HTMLElement | undefined,
    move: (el: HTMLElement, up: boolean) => Promise<void>}, set: (c: CardName | undefined, el?: HTMLElement) => void} => {
    const el = document.createElement('div');
    let seated: CardName | undefined = card;
    let seatEl: HTMLElement | undefined = el;
    const moves: Array<[HTMLElement, boolean]> = [];
    return {
      el, moves,
      deps: {
        seated: () => seated,
        seatEl: () => seatEl,
        // The seat's own lift, by state: up 14 px, back to rest.
        move: (target, up) => {
          moves.push([target, up]);
          target.style.transform = up ? 'translateY(-14px)' : '';
          return Promise.resolve();
        },
      },
      set: (c, next) => {
        seated = c;
        seatEl = next;
      },
    };
  };

  for (const road of ['the seat shows another card', 'the seat\'s element is gone (a new one stands)', 'nothing is seated'] as const) {
    it(`FACELESS — ${road} by the time the director reads the face: the element it lifted still comes down`, async () => {
      const s = seat();
      const e = seatReactorEmergence(s.deps);
      expect(e.standsIn(card)).eq(true);
      await e.emergeTarget(card, new AbortController().signal);
      expect(s.el.style.transform, 'the seat lifted its card').eq('translateY(-14px)');
      if (road === 'the seat shows another card') {
        s.set(CardName.PETS, s.el);
      } else if (road === 'the seat\'s element is gone (a new one stands)') {
        s.set(card, document.createElement('div'));
      } else {
        s.set(undefined, undefined);
      }
      if (road !== 'the seat\'s element is gone (a new one stands)') {
        expect(e.emergedFaceEl(card), 'the director reads no face — the faceless branch').eq(undefined);
      }
      await e.settleTarget(card);
      expect(s.el.style.transform, 'no lift is left standing').eq('');
      expect(s.moves, 'the element it lifted, up then down — and nothing else touched').deep.eq([[s.el, true], [s.el, false]]);
    });
  }

  it('a settle with nothing lifted touches nothing; the second settle of one lift touches nothing; a card that is not seated is never lifted', async () => {
    const s = seat();
    const e = seatReactorEmergence(s.deps);
    await e.settleTarget(card);
    expect(s.moves, 'nothing lifted — nothing settled').deep.eq([]);
    await e.emergeTarget(CardName.PETS, new AbortController().signal);
    expect(s.moves, 'not the seated card — never lifted').deep.eq([]);
    await e.emergeTarget(card, new AbortController().signal);
    await e.settleTarget(card);
    await e.settleTarget(card);
    expect(s.moves).deep.eq([[s.el, true], [s.el, false]]);
  });
});
