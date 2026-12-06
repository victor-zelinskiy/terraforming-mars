import {expect} from 'chai';
import {gsap} from 'gsap';
import {watch, WatchStopHandle} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {runDraftPickToTray} from '@/client/console/cardDeal/cardExitDirector';
import {cardExitState, registerFlightEl, removeFlights} from '@/client/console/cardDeal/cardExitState';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {BIRTH_FRAME_BOUND_MS} from '@/client/console/cardFlight/birthFrame';
import {motionMs} from '@/client/components/motion/motionTokens';

/*
 * THE DRAFT PICK'S CARRY ENDS WITH ITS RUN (FREEZE ZERO, stage 3 — every wait bounded and owned). The pick flies a
 * proxy from the strip to its tray slot on ONE carry clock (`cardCarry.ts`): a timeline that tweens a separate `drive`
 * object and writes the proxy's pose from it. Every ending of the run — the host's skip, the run's safety (its budget,
 * the game screen leaving) — killed the tweens of the PROXY, never that timeline: the run's await on the carry settled
 * only when the carry ran out on GSAP's own clock — never while the page does not paint — and when it did, the carry
 * went on flying a card the run had already ended and asked the host for its slot after the host was done with it.
 *
 * GSAP's clock stands here (a page that does not paint): a row awaits only microtasks, so no tick of GSAP's ticker comes
 * inside it, and GSAP's time is moved by hand (`globalTimeline.time(…)` — a PAUSED global timeline would not render
 * the proxy's `gsap.set` poses). The kernel's clock is a manual one.
 */
describe('cardExitDirector — the draft pick\'s carry ends with its run', () => {
  let clock: ManualFlowClock;
  let stopFlights: WatchStopHandle | undefined;
  let proxy: HTMLElement;

  /** A box standing at a fixed place (jsdom lays nothing out). */
  function boxAt(left: number, top: number, width: number, height: number): HTMLElement {
    const slot = document.createElement('div');
    const card = document.createElement('div');
    card.className = 'card-container';
    card.getBoundingClientRect = () => ({left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})}) as DOMRect;
    slot.appendChild(card);
    document.body.appendChild(slot);
    return slot;
  }

  async function flush(): Promise<void> {
    for (let i = 0; i < 30; i++) {
      await Promise.resolve();
    }
  }

  /** GSAP's clock moves on by `ms`. */
  async function motionAhead(ms: number): Promise<void> {
    gsap.globalTimeline.time(gsap.globalTimeline.time() + ms / 1000);
    await flush();
  }

  const poseOf = (el: HTMLElement) => ({x: Math.round(Number(gsap.getProperty(el, 'x'))), y: Math.round(Number(gsap.getProperty(el, 'y')))});

  type Run = {skip: () => void, asked: () => number, done: () => number};

  /** A pick of ONE card from the strip (bottom left) to its tray slot (top right), brought to its carry in the air. */
  async function pickInTheAir(): Promise<Run> {
    const source = boxAt(100, 600, 200, 280);
    const slot = boxAt(1400, 80, 60, 84);
    let asked = 0;
    let done = 0;
    const handle = runDraftPickToTray({
      picks: [{name: CardName.ALGAE, el: source}],
      resolveSlot: () => {
        asked++;
        return slot;
      },
      onLift: () => {},
      onLanded: () => {},
      onDone: () => done++,
    });
    await flush();
    expect(cardExitState.flights.length, 'premise: the proxy is spawned').eq(1);
    clock.advance(BIRTH_FRAME_BOUND_MS); // the birth frame (no frame is painted: its bound)
    await flush();
    clock.advance(50); // the tray slot's probe: a first read …
    await flush();
    clock.advance(50); // … and the same rect again — stable
    await flush();
    await motionAhead(motionMs(150) + 1); // the take-lift ends — the carry starts
    const before = poseOf(proxy);
    await motionAhead(100);
    const inAir = poseOf(proxy);
    expect(inAir, 'premise: the carry drives the proxy toward the tray').not.deep.eq(before);
    expect(inAir.x, 'premise: the proxy is still in the air — far from its slot').lessThan(1000);
    expect(done, 'premise: the run is not over').eq(0);
    return {skip: handle.skip, asked: () => asked, done: () => done};
  }

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    proxy = document.createElement('div');
    document.body.appendChild(proxy);
    // The exit layer's part: the proxy element of every flight (the layer registers its elements by a function ref).
    stopFlights = watch(() => cardExitState.flights, (flights) => flights.forEach((flight) => registerFlightEl(flight.id, proxy)), {flush: 'sync'});
  });

  afterEach(() => {
    stopFlights?.();
    removeFlights(cardExitState.flights.map((flight) => flight.id));
    gsap.killTweensOf(proxy);
    setFlowClock(undefined);
    document.body.innerHTML = '';
  });

  it('a pick SKIPPED while its card is in the air stops its carry — nothing flies on, the host is not asked again', async () => {
    const run = await pickInTheAir();
    run.skip();
    expect(run.done(), 'premise: the skip ended the run').eq(1);
    const atSkip = poseOf(proxy);
    const asked = run.asked();

    await motionAhead(2000);

    // (The proxy stands where the skip left it; the host is not asked for its slot by a run that is over.)
    expect({pose: poseOf(proxy), asked: run.asked() - asked}, 'nothing of the run moves after its skip').deep.eq({pose: atSkip, asked: 0});
  });

  it('a pick ended by its SAFETY while the page does not paint stops its carry — nothing flies on, nothing fades later', async () => {
    const run = await pickInTheAir();
    clock.advance(10_000); // the run's budget passes on the kernel's clock — GSAP's stands
    await flush();
    expect(run.done(), 'premise: the safety ended the run').eq(1);
    const atEnd = {...poseOf(proxy), alpha: Number(gsap.getProperty(proxy, 'opacity'))};
    const asked = run.asked();

    await motionAhead(2000); // the page paints again — long past the carry …
    await motionAhead(500); // … and past the fade that followed a landing

    // (The proxy stands where the end left it, never faded; the host is not asked for its slot by a run that is over.)
    expect({pose: {...poseOf(proxy), alpha: Number(gsap.getProperty(proxy, 'opacity'))}, asked: run.asked() - asked}, 'nothing of the run moves after its end')
      .deep.eq({pose: atEnd, asked: 0});
  });
});
