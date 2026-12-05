/*
 * WHERE THE CARDS WILL REST, ASKED WHEN IT CAN BE ANSWERED (`cardFlight/cloneFlights.ts` — `whenLandingMeasurable`;
 * `cardFlight/landingRect.ts` ⚠ an entrance that has not begun).
 *
 * A `<Transition>` inserts its element in the START pose and lets it go two frames later; until then nothing can say
 * where the place will rest. The draft's inspect row was read one frame after its stage mounted, and every clone
 * landed 48 px under its card at 4K. The measure waits — a wait of the kernel, owned by the caller's scope, re-read on
 * the clock, with a ceiling. What a browser shows is the draft's e2e contract; this spec pins the waiting.
 */
import {expect} from 'chai';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {FlowScope} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {LANDING_ENTRANCE_CEILING_MS, LANDING_ENTRANCE_POLL_MS, whenLandingMeasurable} from '@/client/console/cardFlight/cloneFlights';
import {CardName} from '@/common/cards/CardName';

describe('a clone flight\'s destination is asked when it can be answered', () => {
  const NAMES = [CardName.MINE, CardName.ASTEROID];
  let clock: ManualFlowClock;
  let stage: HTMLElement;
  let cards: Map<CardName, HTMLElement>;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    stage = document.createElement('div');
    cards = new Map(NAMES.map((name) => [name, stage.appendChild(document.createElement('div'))]));
    document.body.appendChild(stage);
  });
  afterEach(() => {
    stage.remove();
    setFlowClock(undefined);
  });
  const elOf = (name: CardName): HTMLElement | null => cards.get(name) ?? null;

  it('a place AT REST is measured in the very call — nothing is waited for', () => {
    let answered = 0;
    whenLandingMeasurable(consoleSessionScope(), NAMES, elOf, () => answered++);
    expect(answered).to.eq(1);
  });

  it('while the ZONE stands in its entrance\'s start pose the question WAITS — and is answered once the entrance has begun', () => {
    stage.className = 'con-draftws-stage-enter-from con-draftws-stage-enter-active';
    let answered = 0;
    whenLandingMeasurable(consoleSessionScope(), NAMES, elOf, () => answered++);
    expect(answered, 'not measured in the start pose').to.eq(0);
    clock.advance(LANDING_ENTRANCE_POLL_MS * 3);
    expect(answered, 'still the start pose: still waiting').to.eq(0);
    // The transition lets go of its start pose: the entrance runs.
    stage.className = 'con-draftws-stage-enter-active con-draftws-stage-enter-to';
    clock.advance(LANDING_ENTRANCE_POLL_MS);
    expect(answered).to.eq(1);
    clock.advance(LANDING_ENTRANCE_CEILING_MS);
    expect(answered, 'once').to.eq(1);
  });

  it('ONE place in its start pose is enough to wait (the row is measured whole)', () => {
    cards.get(CardName.ASTEROID)!.className = 'slot-enter-from slot-enter-active';
    let answered = 0;
    whenLandingMeasurable(consoleSessionScope(), NAMES, elOf, () => answered++);
    expect(answered).to.eq(0);
    cards.get(CardName.ASTEROID)!.className = '';
    clock.advance(LANDING_ENTRANCE_POLL_MS);
    expect(answered).to.eq(1);
  });

  it('A CEILING, never a schedule: a start pose that never lets go is measured as it stands — the flight still flies', () => {
    stage.className = 'x-enter-from x-enter-active';
    let answered = 0;
    whenLandingMeasurable(consoleSessionScope(), NAMES, elOf, () => answered++);
    clock.advance(LANDING_ENTRANCE_CEILING_MS - LANDING_ENTRANCE_POLL_MS);
    expect(answered, 'a slow frame is waited out').to.eq(0);
    clock.advance(LANDING_ENTRANCE_POLL_MS * 2);
    expect(answered).to.eq(1);
  });

  it('THE WAIT SETTLES ON EVERY WAY IT ENDS BUT ONE: refused before it stood (`cycle`) it measures as the place stands; CANCELLED alone is silent', () => {
    // (A stand-in scope that settles the wait the way it is told to: the kernel's own refusal cannot be staged from
    // a surface's scope, and the law is about what this tool does with each answer.)
    const settling = (result: {status: string}): FlowScope => ({
      wait: (_target: unknown, options: {onSettle?: (r: {status: string}) => void}) => {
        options.onSettle?.(result);
        return Promise.resolve(result);
      },
    }) as unknown as FlowScope;
    stage.className = 'x-enter-from x-enter-active';
    const answers: Record<string, number> = {};
    for (const status of ['met', 'bound', 'cycle', 'cancelled']) {
      answers[status] = 0;
      whenLandingMeasurable(settling({status}), NAMES, elOf, () => answers[status]++);
    }
    expect(answers, 'a wait that answered nothing would leave the flight of its caller raised for the whole life of the surface')
      .to.deep.eq({met: 1, bound: 1, cycle: 1, cancelled: 0});
  });

  it('a card that is not there answers `undefined` — as the plain measure does', () => {
    let got: unknown = 'unset';
    whenLandingMeasurable(consoleSessionScope(), [CardName.MINE, CardName.ANTS], elOf, (to) => {
      got = to;
    });
    expect(got).to.eq(undefined);
  });
});
