/*
 * THE NEXT BATCH IS NEVER DEAF (the audit of the input gates, 2026-11-30 — gate `reveal-busy`, `collecting`).
 *
 * A batch taken IN PLACE (an embedded multi-card batch with no hand dock to fly to) ends in ONE collection, and
 * `collecting` swallows every press from its start. Nothing ever lowered the flag: the surface was expected to leave
 * with the batch. It leaves only when nothing holds the stage — and with no flights into the hand (no dock, or «Меньше
 * движения») the scene-exit barrier has nothing to wait for, so the next batch of the queue takes the SAME instance in
 * the same flush, with the old batch's flag still up: «A Взять» on the bar and every press swallowed, for good.
 *
 * …AND THE SAME GATE OVER A TURN NOBODY STARTS (`placeTurnBusy`). A settlement table's card turns over in place once
 * its turn is owed, and the watcher that starts it heard only a CHANGE. A stage that mounts onto a table whose place is
 * already dealt owes the turn in its own set-up — before that watcher stands — and no change ever comes.
 */
import {expect} from 'chai';
import {mount, VueWrapper} from '@vue/test-utils';
import {gsap} from 'gsap';
import {globalConfig} from '../getLocalVue';
import ConsoleRevealOverlay from '@/client/components/console/ConsoleRevealOverlay.vue';
import {currentRevealEvent, drawnCardsState, reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {closeRevealViewer, openRevealViewer} from '@/client/components/notifications/revealViewerState';
import {armQuestionTable, clearSettlementTable, noteSettlementDealt, settlementTable} from '@/client/console/colonyTrade/settlementTable';
import {REVEAL_HANDOFF_DEGRADED_ATTR} from '@/client/console/revealHandoff';
import {inputAbsorbSnapshot} from '@/client/console/inputAbsorb';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {GamepadIntent, SemanticButton} from '@/client/gamepad/gamepadPollModel';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {CardName} from '@/common/cards/CardName';

const STUB = {template: '<div class="stub" />'};
const GATE = 'reveal-busy';
const press = (button: SemanticButton): GamepadIntent => ({kind: 'press', button});

describe('ConsoleRevealOverlay · the batch after a collected one can be taken', () => {
  let fetchWas: typeof globalThis.fetch;
  let reducedWas: boolean;
  let wrapper: VueWrapper<any> | undefined;

  beforeEach(() => {
    drawnCardsState.events = [];
    reducedWas = reduceMotionOverrideState.enabled;
    reduceMotionOverrideState.enabled = false;
    fetchWas = globalThis.fetch;
    globalThis.fetch = (() => Promise.resolve({ok: true, status: 200, statusText: 'OK'})) as never;
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    globalThis.fetch = fetchWas;
    reduceMotionOverrideState.enabled = reducedWas;
    // Module state is BUNDLE-SHARED: a leaked batch keeps every later spec's reveal alive.
    drawnCardsState.events = [];
    drawnCardsState.fullscreen = null;
    clearSettlementTable();
    closeRevealViewer();
    document.documentElement.removeAttribute(REVEAL_HANDOFF_DEGRADED_ATTR);
  });

  function twoBatches(): void {
    reconcileDrawnCards([
      {id: 1, cards: [{name: CardName.ANTS}, {name: CardName.BIRDS}]},
      {id: 2, cards: [{name: CardName.ALGAE}, {name: CardName.BUSHES}]},
    ] as never);
  }

  function mountEmbedded(): VueWrapper<any> {
    wrapper = mount(ConsoleRevealOverlay, {
      ...globalConfig,
      global: {
        ...globalConfig.global,
        stubs: {Card: STUB, ConsoleCardFaceLite: STUB, GamepadGlyph: STUB, ActionEffectChip: STUB},
      },
      props: {playerView: {id: 'p1', players: [], game: {generation: 3, spaces: []}, waitingFor: undefined} as any, mode: 'drawn', embedded: true},
    });
    return wrapper;
  }

  async function settle(w: VueWrapper<any>): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await w.vm.$nextTick();
    }
  }

  for (const reduced of [false, true]) {
    it(`«Взять всё», and the next batch of the queue takes the same stage: it is taken too (${reduced ? '«Меньше движения»' : 'no hand dock'})`, async () => {
      reduceMotionOverrideState.enabled = reduced;
      twoBatches();
      const w = mountEmbedded();
      await settle(w);
      expect(w.vm.embeddedMulti, 'the in-place grammar — the cards have nowhere to fly').to.be.true;
      expect(inputAbsorbSnapshot().active).to.not.include(GATE);

      w.vm.handleIntent(press('triggerR'));
      await settle(w);
      expect(drawnCardsState.events.find((e) => e.id === 1)?.dismissed, 'the first batch is collected').to.be.true;
      expect(currentRevealEvent()?.id, 'the second is on the same stage').to.eq(2);
      expect(inputAbsorbSnapshot().active, 'the pad is the new batch\'s').to.not.include(GATE);
      expect(w.find('.con-reveal').attributes('data-take'), 'a take press would land').to.eq('ready');
      expect(w.find('.con-reveal').classes(), 'nothing of the first collection is painted on it').to.not.include('con-reveal--collecting');

      w.vm.handleIntent(press('triggerR'));
      await settle(w);
      expect(drawnCardsState.events.find((e) => e.id === 2)?.dismissed, 'the second batch is collected').to.be.true;
      expect(w.emitted('drawn-complete')).to.have.length(2);
    });
  }

  it('one card at a time: the last turn collects the first batch, and the second starts with no card turned', async () => {
    reduceMotionOverrideState.enabled = true; // (no turn to wait for — the take commits at once)
    twoBatches();
    const w = mountEmbedded();
    await settle(w);
    w.vm.handleIntent(press('confirm'));
    await settle(w);
    w.vm.handleIntent(press('confirm'));
    await settle(w);
    expect(currentRevealEvent()?.id).to.eq(2);
    expect(w.vm.stripEntries.map((entry: {taken: boolean}) => entry.taken), 'no card of the new batch lies face down').to.deep.eq([false, false]);
    w.vm.handleIntent(press('confirm'));
    await settle(w);
    expect([...(currentRevealEvent()?.takenIndices ?? [])], 'A takes the new batch\'s first card').to.deep.eq([0]);
  });

  it('a collected batch that GROWS comes back under its own id — its new card can be taken', async () => {
    reconcileDrawnCards([{id: 1, cards: [{name: CardName.ANTS}, {name: CardName.BIRDS}]}] as never);
    const w = mountEmbedded();
    await settle(w);
    w.vm.handleIntent(press('triggerR'));
    await settle(w);
    expect(currentRevealEvent()).to.eq(undefined);
    expect(w.find('.con-reveal').classes(), 'the leaving stage keeps its own look').to.include('con-reveal--collecting');
    reconcileDrawnCards([{id: 1, cards: [{name: CardName.ANTS}, {name: CardName.BIRDS}, {name: CardName.ALGAE}]}] as never);
    await settle(w);
    expect(currentRevealEvent()?.id, 'the grown batch is on stage').to.eq(1);
    expect(inputAbsorbSnapshot().active, 'the pad is its own').to.not.include(GATE);
    w.vm.handleIntent(press('triggerR'));
    await settle(w);
    expect(currentRevealEvent(), 'its new card was taken').to.eq(undefined);
  });

  it('a collected batch leaves nothing on the same stage in another mode: the viewer\'s d-pad walks its cards', async () => {
    reconcileDrawnCards([{id: 1, cards: [{name: CardName.ANTS}, {name: CardName.BIRDS}]}] as never);
    const w = mountEmbedded();
    await settle(w);
    w.vm.handleIntent(press('triggerR'));
    await settle(w);
    openRevealViewer({cards: [CardName.ALGAE, CardName.BUSHES, CardName.TREES], origin: 'deck'} as never);
    await w.setProps({mode: 'viewer', embedded: false});
    await settle(w);
    expect(w.find('.con-reveal').classes(), 'nothing is being collected here').to.not.include('con-reveal--collecting');
    const before = inputAbsorbSnapshot().absorbed;
    w.vm.handleIntent({kind: 'nav', dir: 'right', repeat: false});
    await settle(w);
    expect(inputAbsorbSnapshot().absorbed, 'the press was not swallowed').to.eq(before);
    expect(w.vm.focusIdx, 'the cursor moved to the next card').to.eq(1);
  });

  it('CONTROL — while a collection is under way, a second press starts nothing', async () => {
    reconcileDrawnCards([{id: 1, cards: [{name: CardName.ANTS}, {name: CardName.BIRDS}]}] as never);
    const w = mountEmbedded();
    await settle(w);
    w.vm.handleIntent(press('triggerR'));
    w.vm.handleIntent(press('triggerR'));
    w.vm.handleIntent(press('confirm'));
    await settle(w);
    expect(w.emitted('drawn-complete'), 'one collection, one completion').to.have.length(1);
  });

  /** A question's table (Mars University's): its one place dealt face-down, and the answer's card on the wire. */
  function answeredTable(): void {
    armQuestionTable(77, CardName.MARS_UNIVERSITY, 1, 1);
    noteSettlementDealt([1]);
    settlementTable.presented = true;
    reconcileDrawnCards([{id: 2, actionId: 77, cards: [{name: CardName.ALGAE}]}] as never);
  }

  /*
   * …AND A GATE NOBODY STANDS AT IS NOT SHUT (the pilot's game 315327). The table stays mounted while the hand asks for the discard, and its gate read shut for
   * as long as the player was choosing: «A Подтвердить» lit on the hand's bar, and every reader of the gates told to wait.
   */
  it('a table parked under the hand has no gate shut — until the pad comes to it, and then it swallows', async () => {
    armQuestionTable(77, CardName.MARS_UNIVERSITY, 1, 1);
    noteSettlementDealt([1]);
    settlementTable.presented = true;
    const w = mountEmbedded();
    await w.setProps({parked: true, padHere: false});
    await settle(w);
    expect(inputAbsorbSnapshot().active, 'the pad is the hand\'s').to.not.include(GATE);

    await w.setProps({padHere: true});
    expect(inputAbsorbSnapshot().active, 'a batch waits behind the played card').to.include(GATE);
    const before = inputAbsorbSnapshot().absorbed;
    w.vm.handleIntent(press('confirm'));
    w.vm.handleIntent({kind: 'nav', dir: 'right', repeat: false});
    expect(inputAbsorbSnapshot().absorbed, 'both presses are on the ledger').to.eq(before + 2);
  });

  it('a turn already owed when the stage mounts is played — and the card can be taken', async () => {
    const clock = createManualClock(0);
    setFlowClock(clock);
    const warnWas = console.warn;
    console.warn = () => {}; // (no layout here: the place never reads «standing», its wait ends on its ceiling — said)
    try {
      answeredTable();
      const w = mountEmbedded();
      expect(w.vm.placeTurnBusy, 'the set-up owes the turn').to.be.true;
      expect(inputAbsorbSnapshot().active).to.include(GATE);
      // The turn waits for its place to stand and its seal to go, then turns on GSAP's clock (both driven here).
      for (let i = 0; i < 600 && settlementTable.turnPhase !== 'done'; i++) {
        clock.advance(50);
        await settle(w);
        if (settlementTable.turnPhase === 'turning') {
          gsap.globalTimeline.time(gsap.globalTimeline.time() + 3);
        }
      }
      await settle(w);
      expect(settlementTable.turnPhase, 'the turn was played').to.eq('done');
      expect(inputAbsorbSnapshot().active, 'the pad is back').to.not.include(GATE);
    } finally {
      console.warn = warnWas;
      setFlowClock(undefined);
    }
  });
});
