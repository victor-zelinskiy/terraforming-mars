/*
 * THE DEAL'S MEASURE OF ITS SLOTS (`src/client/console/cardDeal/cardDealSequence.ts`) — a wait of the deal's own hold
 * (FREEZE ZERO, stage 3: every wait bounded and owned).
 *
 * `launch` measured the real slots and, while the row was not laid out or not standing still, re-armed itself on the
 * session's probe tick — up to twelve looks, owned by nobody. A deal that ended under its measure (the host disposed it,
 * or re-prepared it for the next set) kept looking, and its next look acted on whatever deal stood by then: the old
 * set's elements against the new set's keys — the new deal finished on the spot, its cards revealed with no flight.
 * Now each look is a wait of the hold that IS the deal's life: whatever ends the deal ends the measure, and nothing acts.
 * The looks keep the probe tick's own pace: the next frame, or its fallback on a page that does not paint.
 */
import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {waitTable} from '@/client/console/kernel/flowScope';
import {CardDealSequence, createCardDealSequence, DealLaunchArgs} from '@/client/console/cardDeal/cardDealSequence';
import {PROBE_TICK_FALLBACK_MS} from '@/client/console/probeTick';
import {resetAnimationHoldsForTest} from '@/client/components/presentation/animationHold';

/** One frame of the manual kernel clock. */
const FRAME = 16;
/** The looks the measure may take after its first. */
const LOOKS = 12;

type Box = {left: number, top: number, width: number, height: number};

let dealSeq = 0;
/** The deal memory plays a set once per key: every deal of the spec is a set of its own. */
const dealKey = (what: string): string => `card-deal-sequence-spec|${what}|${++dealSeq}`;

/** A real slot whose box is `box` (JSDOM lays nothing out — `undefined` is the zero rect of a row not laid out yet). */
function slot(box?: Box): HTMLElement {
  const el = document.createElement('div');
  if (box !== undefined) {
    el.getBoundingClientRect = () => ({
      ...box, x: box.left, y: box.top, right: box.left + box.width, bottom: box.top + box.height, toJSON: () => box,
    } as DOMRect);
  }
  return el;
}

function proxies(n: number): Array<HTMLElement> {
  return Array.from({length: n}, () => document.createElement('div'));
}

/** The deal has FLOWN: the director sized its flyers (GSAP sets each proxy's natural width). */
function flown(args: DealLaunchArgs): boolean {
  return args.proxies.every((p) => p.style.width !== '');
}

async function microtasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

/** The rows of the kernel's wait table that a deal's hold owns. */
function rowsOfTheDealHold(): Array<{owner: string, what: string}> {
  return waitTable().filter((row) => row.owner.startsWith('scene:hold:card-deal')).map((row) => ({owner: row.owner, what: row.what}));
}

describe('cardDealSequence — the measure of the slots is a wait of the deal\'s own hold', () => {
  let clock: ManualFlowClock;
  let deal: CardDealSequence;

  beforeEach(() => {
    resetAnimationHoldsForTest();
    clock = createManualClock(0);
    setFlowClock(clock);
    deal = createCardDealSequence();
  });
  afterEach(async () => {
    deal.dispose();
    clock.advance(60_000);
    await microtasks();
    setFlowClock(undefined);
    resetAnimationHoldsForTest();
  });

  it('A MEASURE OF THE DEAL THAT LEFT never acts on the next one: re-prepared mid-measure, the new deal stands', async () => {
    expect(deal.prepare(dealKey('the packet'), [CardName.ANTS, CardName.BIRDS], ['ants#0', 'birds#1'])).to.eq(true);
    // The row is not laid out yet: the measure keeps looking.
    deal.launch({slotCards: [slot(), slot()], proxies: proxies(2), deck: null});
    // The host moves on to the next set before the first was ever dealt.
    expect(deal.prepare(dealKey('the next packet'), [CardName.ANTS, CardName.BIRDS, CardName.ALGAE], ['ants#0', 'birds#1', 'algae#2'])).to.eq(true);
    expect(deal.state.active).to.eq(true);

    for (let i = 0; i < 4; i++) {
      clock.advance(FRAME);
      await microtasks();
    }
    expect(deal.state.active, 'the new deal stands — the old set\'s look ended with its deal').to.eq(true);
    expect(deal.isHeld('algae#2'), 'its cards stay held for their own flight').to.eq(true);
  });

  it('while it looks, the measure is a row of the deal\'s hold — and the deal that ends takes it at once', async () => {
    expect(deal.prepare(dealKey('a set'), [CardName.ANTS, CardName.BIRDS], ['ants#0', 'birds#1'])).to.eq(true);
    deal.launch({slotCards: [slot(), slot()], proxies: proxies(2), deck: null});
    expect(rowsOfTheDealHold().map((row) => row.what)).to.include('the next frame');

    deal.dispose();
    await microtasks();
    expect(rowsOfTheDealHold(), 'nothing of the measure stands').to.deep.eq([]);
    expect(deal.state.active).to.eq(false);
    clock.advance(PROBE_TICK_FALLBACK_MS * (LOOKS + 2));
    await microtasks();
    expect(deal.state.active, 'and nothing comes back to act').to.eq(false);
  });

  // (A look comes on the next frame where the page paints; the unit box has no `requestAnimationFrame`, so the probe
  // tick of old took its fallback here — the spec advances a whole probe tick, which both forms fit.)
  it('a row that stands still deals on the second look — a probe tick after the launch', async () => {
    expect(deal.prepare(dealKey('a laid-out set'), [CardName.ANTS, CardName.BIRDS], ['ants#0', 'birds#1'])).to.eq(true);
    const args: DealLaunchArgs = {
      slotCards: [slot({left: 100, top: 300, width: 200, height: 288}), slot({left: 320, top: 300, width: 200, height: 288})],
      proxies: proxies(2),
      deck: null,
    };
    deal.launch(args);
    await microtasks();
    expect(flown(args), 'one look is no proof the row stands').to.eq(false);
    clock.advance(PROBE_TICK_FALLBACK_MS);
    await microtasks();
    expect(flown(args), 'the second look agrees — the deal flies').to.eq(true);
    expect(rowsOfTheDealHold().filter((row) => row.what === 'the next frame'), 'the measure is over').to.deep.eq([]);
  });

  it('a launch asked again while it measures hands the measure its fresh elements — never a second measure', async () => {
    expect(deal.prepare(dealKey('a set re-rendered'), [CardName.ANTS, CardName.BIRDS], ['ants#0', 'birds#1'])).to.eq(true);
    deal.launch({slotCards: [slot(), slot()], proxies: proxies(2), deck: null});
    const fresh: DealLaunchArgs = {
      slotCards: [slot({left: 100, top: 300, width: 200, height: 288}), slot({left: 320, top: 300, width: 200, height: 288})],
      proxies: proxies(2),
      deck: null,
    };
    deal.launch(fresh);
    expect(rowsOfTheDealHold().filter((row) => row.what === 'the next frame'), 'one measure').to.have.length(1);
    clock.advance(FRAME);
    await microtasks();
    clock.advance(FRAME);
    await microtasks();
    expect(flown(fresh), 'the fresh row is the one dealt').to.eq(true);
  });

  it('on a page that does not paint each look comes on the fallback; a row never laid out is revealed when the looks run out', async () => {
    const quiet: ManualFlowClock = {...clock, nextFrame: () => () => {}};
    setFlowClock(quiet);
    expect(deal.prepare(dealKey('a set on a quiet page'), [CardName.ANTS, CardName.BIRDS], ['ants#0', 'birds#1'])).to.eq(true);
    deal.launch({slotCards: [slot(), slot()], proxies: proxies(2), deck: null});
    for (let i = 0; i < LOOKS - 1; i++) {
      quiet.advance(PROBE_TICK_FALLBACK_MS);
      await microtasks();
    }
    expect(deal.state.active, 'eleven looks in — still looking').to.eq(true);
    quiet.advance(PROBE_TICK_FALLBACK_MS);
    await microtasks();
    expect(deal.state.active, 'the twelfth: a degenerate row finishes — the prompt is never stranded').to.eq(false);
    expect(deal.isHeld('ants#0')).to.eq(false);
    expect(rowsOfTheDealHold()).to.deep.eq([]);
  });
});
