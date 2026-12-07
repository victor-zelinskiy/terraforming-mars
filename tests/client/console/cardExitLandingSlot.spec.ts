import {expect} from 'chai';
import {gsap} from 'gsap';
import {watch, WatchStopHandle} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {runCardTransfer, runDraftPickToTray} from '@/client/console/cardDeal/cardExitDirector';
import {cardExitState, registerFlightEl, removeFlights} from '@/client/console/cardDeal/cardExitState';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {waitTable} from '@/client/console/kernel/flowScope';
import {BIRTH_FRAME_BOUND_MS} from '@/client/console/cardFlight/birthFrame';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {STABLE_RECT_LOOK_MS, STABLE_RECT_LOOKS} from '@/client/console/stableRect';

/*
 * A CARD'S LANDING SLOT IS MEASURED BY THE BEAT THAT FLIES THE CARD (FREEZE ZERO, stage 3 — every wait bounded and
 * owned). The cards' exit measures where a card lands — the tray slot of a draft pick, the destination of a transfer —
 * until its box stands still. That measure was a look of its own, re-armed on `probeTick` up to forty-five times and
 * owned by nobody: the beat's ending (a skip, its safety, the game screen leaving) let the beat's promise go, and the
 * look went on — it asked the host for its slot after the host was done with it and, for a transfer, found the slot
 * standing, hid its card again (`con-deal-hold`, after the safety path had released it) and flew a proxy that was already
 * off the layer. Now the measure is the shared `stableRect`, a wait of the beat's own scope: the beat's end ends it at
 * once, with nothing.
 *
 * GSAP's clock stands here (a page that does not paint): a row awaits only microtasks, so no tick of GSAP's ticker comes
 * inside it. The kernel's clock is a manual one.
 */
describe('cardExitDirector — a card\'s landing slot is measured by its beat, and ends with it', () => {
  let clock: ManualFlowClock;
  let stopFlights: WatchStopHandle | undefined;
  let proxy: HTMLElement;

  type Box = {left: number, top: number, width: number, height: number};

  /** A slot whose card has the box `at()` answers at each measure (jsdom lays nothing out). */
  function slotWith(at: () => Box): HTMLElement {
    const slot = document.createElement('div');
    const card = document.createElement('div');
    card.className = 'card-container';
    card.getBoundingClientRect = () => {
      const {left, top, width, height} = at();
      return {left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})} as DOMRect;
    };
    slot.appendChild(card);
    document.body.appendChild(slot);
    return slot;
  }

  const boxAt = (box: Box) => slotWith(() => box);

  async function flush(): Promise<void> {
    for (let i = 0; i < 30; i++) {
      await Promise.resolve();
    }
  }

  /** The rows of the kernel's wait table whose owner is a scope labelled `label`. */
  const rowsOf = (label: string) => waitTable().filter((row) => row.owner.startsWith(`scene:${label}#`))
    .map((row) => ({family: row.family, what: row.what, boundMs: row.boundMs}));

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    beginConsoleSession();
    proxy = document.createElement('div');
    document.body.appendChild(proxy);
    // The exit layer's part: the proxy element of every flight (the layer registers its elements by a function ref).
    stopFlights = watch(() => cardExitState.flights, (flights) => flights.forEach((flight) => registerFlightEl(flight.id, proxy)), {flush: 'sync'});
  });

  afterEach(() => {
    stopFlights?.();
    removeFlights(cardExitState.flights.map((flight) => flight.id));
    gsap.killTweensOf(proxy);
    endConsoleSession('the spec is over');
    clock.advance(60_000);
    setFlowClock(undefined);
    document.body.innerHTML = '';
  });

  it('a TRANSFER whose game screen leaves while its landing slot is measured: the destination that comes later is never hidden again, its host never asked again', async () => {
    const source = boxAt({left: 100, top: 600, width: 200, height: 280});
    let destination: HTMLElement | null = null; // the landing slot is not on the page yet
    let asked = 0;
    let ended = false;
    void runCardTransfer({
      name: CardName.ALGAE,
      from: source,
      resolveTo: () => {
        asked++;
        return destination;
      },
      holdTarget: true,
    }).then(() => {
      ended = true;
    });
    await flush();
    expect(cardExitState.flights.length, 'premise: the proxy is spawned').eq(1);
    clock.advance(BIRTH_FRAME_BOUND_MS); // the birth frame (no frame is painted: its bound)
    await flush();
    clock.advance(200); // the measure looks for the slot — none yet
    await flush();
    expect(asked, 'premise: the measure is looking for its slot').greaterThan(1);
    expect(ended, 'premise: the transfer is not over').eq(false);

    endConsoleSession('the game screen left');
    await flush();
    expect(ended, 'premise: the beat\'s safety let the transfer go with its session').eq(true);
    const askedAtEnd = asked;

    destination = boxAt({left: 1400, top: 80, width: 200, height: 280}); // the slot comes, and stands still
    clock.advance(3000);
    await flush();

    const card = destination.querySelector('.card-container') as HTMLElement;
    expect({hidden: card.classList.contains('con-deal-hold'), asked: asked - askedAtEnd},
      'nothing of the beat acts after its release — the slot stays shown, its host is not asked again').deep.eq({hidden: false, asked: 0});
  });

  it('a DRAFT PICK skipped while its tray slot is measured: its host is not asked for the slot again', async () => {
    const source = boxAt({left: 100, top: 600, width: 200, height: 280});
    let shift = 0;
    const slot = slotWith(() => ({left: 1400 + shift++, top: 80, width: 60, height: 84})); // a shelf still re-fitting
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
    clock.advance(BIRTH_FRAME_BOUND_MS);
    await flush();
    clock.advance(300);
    await flush();
    expect(asked, 'premise: the measure is looking at a slot that does not stand still').greaterThan(1);
    expect(done, 'premise: the run is not over').eq(0);

    handle.skip();
    expect(done, 'premise: the skip ended the run').eq(1);
    const askedAtSkip = asked;
    clock.advance(3000);
    await flush();

    expect(asked - askedAtSkip, 'the host is not asked for its slot by a run that is over').eq(0);
  });

  it('the measure is a row of its beat in the kernel\'s wait table, bounded by the shared measure\'s looks — and gone with the beat', async () => {
    const source = boxAt({left: 100, top: 600, width: 200, height: 280});
    let shift = 0;
    const moving = slotWith(() => ({left: 900 + shift++, top: 80, width: 200, height: 280}));
    let touched = 0;
    let ended = false;
    void runCardTransfer({name: CardName.ALGAE, from: source, resolveTo: () => moving, onTouchdown: () => touched++}).then(() => {
      ended = true;
    });
    await flush();
    clock.advance(BIRTH_FRAME_BOUND_MS);
    await flush();
    expect(rowsOf('card-exit'), 'the transfer\'s measure stands under its beat').to.deep.include({
      family: 'condition', what: 'the landing slot of a card transfer standing still', boundMs: STABLE_RECT_LOOKS * STABLE_RECT_LOOK_MS,
    });

    // A slot that never stands still is no slot: at the measure's bound the card dives honestly (the touchdown reveals
    // the host's state), never flies to a place the slot only passed through.
    clock.advance(STABLE_RECT_LOOKS * STABLE_RECT_LOOK_MS);
    await flush();
    expect(touched, 'the honest dive at the bound').eq(1);
    expect(rowsOf('card-exit').filter((row) => row.family === 'condition'), 'the measure is over').to.deep.eq([]);
    expect(ended, 'the dive is GSAP\'s — the beat still stands for it').eq(false);
  });
});
