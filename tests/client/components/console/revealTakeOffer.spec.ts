/*
 * THE TAKE A DRAWN REVEAL OFFERS, SAID BY THE REVEAL ITSELF (`consoleRevealOverlayState.drawnRevealOffersTake` — read by
 * a first presentation's bound, `announceWhoseTime.ts`). The player's time is what the player CAN do: the reveal on
 * screen, a card still to take, no turn or collection in flight, not parked. Everything else is the game's time, and
 * the bound is said over it (FREEZE ZERO — the freeze gate's Reds discard on `reprocessing-plant-locked`).
 */
import {expect} from 'chai';
import {mount, VueWrapper} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import ConsoleRevealOverlay from '@/client/components/console/ConsoleRevealOverlay.vue';
import {drawnRevealOffersTake} from '@/client/components/console/consoleRevealOverlayState';
import {currentRevealEvent, drawnCardsState, reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {closeRevealViewer, openRevealViewer} from '@/client/components/notifications/revealViewerState';
import {REVEAL_HANDOFF_DEGRADED_ATTR} from '@/client/console/revealHandoff';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {GamepadIntent, SemanticButton} from '@/client/gamepad/gamepadPollModel';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {CardName} from '@/common/cards/CardName';

const STUB = {template: '<div class="stub" />'};
const press = (button: SemanticButton): GamepadIntent => ({kind: 'press', button});

describe('ConsoleRevealOverlay · the take it offers, in its own word', () => {
  let fetchWas: typeof globalThis.fetch;
  let reducedWas: boolean;
  let warnWas: typeof console.warn;
  let wrapper: VueWrapper<any> | undefined;

  beforeEach(() => {
    drawnCardsState.events = [];
    reducedWas = reduceMotionOverrideState.enabled;
    reduceMotionOverrideState.enabled = false;
    fetchWas = globalThis.fetch;
    globalThis.fetch = (() => Promise.resolve({ok: true, status: 200, statusText: 'OK'})) as never;
    warnWas = console.warn;
    console.warn = () => {}; // (no CSS clock here: a take turn ends on its ceiling, and says so)
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    globalThis.fetch = fetchWas;
    console.warn = warnWas;
    reduceMotionOverrideState.enabled = reducedWas;
    setFlowClock(undefined);
    drawnCardsState.events = [];
    drawnCardsState.fullscreen = null;
    closeRevealViewer();
    document.documentElement.removeAttribute(REVEAL_HANDOFF_DEGRADED_ATTR);
  });

  function mountEmbedded(props: Record<string, unknown> = {}): VueWrapper<any> {
    wrapper = mount(ConsoleRevealOverlay, {
      ...globalConfig,
      global: {...globalConfig.global, stubs: {Card: STUB, ConsoleCardFaceLite: STUB, GamepadGlyph: STUB, ActionEffectChip: STUB}},
      props: {playerView: {id: 'p1', players: [], game: {generation: 3, spaces: []}, waitingFor: undefined} as any, mode: 'drawn', embedded: true, ...props},
    });
    return wrapper;
  }
  async function settle(w: VueWrapper<any>): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await w.vm.$nextTick();
    }
  }
  const twoCards = (): void => {
    reconcileDrawnCards([{id: 1, cards: [{name: CardName.ANTS}, {name: CardName.BIRDS}]}] as never);
  };

  it('a reveal on screen with a card to take offers its take; a take turn in flight does not, until it ends', async () => {
    const clock = createManualClock(0);
    setFlowClock(clock);
    twoCards();
    const w = mountEmbedded();
    await settle(w);
    expect({take: w.find('.con-reveal').attributes('data-take'), offered: drawnRevealOffersTake()}).to.deep.eq({take: 'ready', offered: true});
    w.vm.handleIntent(press('confirm'));
    await settle(w);
    expect({take: w.find('.con-reveal').attributes('data-take'), offered: drawnRevealOffersTake()}, 'the take turn runs: the game\'s')
      .to.deep.eq({take: 'busy', offered: false});
    for (let i = 0; i < 80 && w.find('.con-reveal').attributes('data-take') === 'busy'; i++) {
      clock.advance(100);
      await settle(w);
    }
    expect([...(currentRevealEvent()?.takenIndices ?? [])], 'the turn ended: card 0 is taken').to.deep.eq([0]);
    expect(drawnRevealOffersTake(), 'card 1 is still to take: the player\'s again').to.be.true;
  });

  it('a PARKED reveal offers nothing', async () => {
    twoCards();
    const w = mountEmbedded({parked: true});
    await settle(w);
    expect({take: w.find('.con-reveal').attributes('data-take'), offered: drawnRevealOffersTake()}).to.deep.eq({take: 'held', offered: false});
  });

  it('a reveal with nothing left to take, another mode, or none mounted offers nothing', async () => {
    reduceMotionOverrideState.enabled = true; // (the take commits at once)
    twoCards();
    const w = mountEmbedded();
    await settle(w);
    w.vm.handleIntent(press('triggerR'));
    await settle(w);
    expect(drawnRevealOffersTake(), 'all taken').to.be.false;
    openRevealViewer({cards: [CardName.ALGAE, CardName.BUSHES], origin: 'deck'} as never);
    await w.setProps({mode: 'viewer', embedded: false});
    await settle(w);
    expect(drawnRevealOffersTake(), 'the viewer').to.be.false;
    w.unmount();
    wrapper = undefined;
    twoCards();
    expect(drawnRevealOffersTake(), 'a batch with no reveal mounted').to.be.false;
  });
});
