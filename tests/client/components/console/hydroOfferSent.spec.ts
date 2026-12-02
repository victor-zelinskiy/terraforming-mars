import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {nextTick} from 'vue';
import ConsoleHydroSection from '@/client/components/console/ConsoleHydroSection.vue';
import {CardName} from '@/common/cards/CardName';
import type {DeltaBonusPromptMeta} from '@/common/models/DeltaBonusPromptModel';
import {hydroOfferSent, resetHydroFlow} from '@/client/console/hydroFlow/consoleHydroFlow';
import {hydroNetworkState} from '@/client/components/hydronetwork/hydroNetworkState';
import {sendHydroOffer} from '../../testing/hydroOfferSend';

/**
 * AN OFFER IS LOCKED ONLY WHILE ITS ANSWER IS ON ITS WAY (FREEZE ZERO — issue #255).
 *
 * The lock was the section's own: raised at the press, before the shell could refuse it, and let go only when the offer
 * CHANGED or a move's scene ended. «Пропустить» plays no scene, and the offer after it can be the very same one — so
 * two oceans in a row, a lost answer, or a press the shell did not take left both buttons dead for good. The player's
 * own road is `replayHydroOfferAnswered.bottle.ts`; here are the law and the section's half of it.
 */
const OFFER: DeltaBonusPromptMeta = {
  source: CardName.DYNAMIC_OCEAN_BARRIER, steps: 1, fromPosition: 2, toPosition: 3, energyCost: 0, waivesTag: false, advanceIndex: 0, skipIndex: 1,
};

type Vm = {bonusSubmitting: boolean, bonusAnswerable: boolean, sceneFocus: string, answerBonus(take: boolean): void, handleIntent(intent: unknown): void};

describe('hydroOfferSent — whose offer is locked, and until when', () => {
  afterEach(() => {
    resetHydroFlow();
    hydroNetworkState.selectedPosition = -1;
  });

  for (const status of ['refused', 'failed', 'silent', 'applied'] as const) {
    it(`its submit ended (${status}): the latch falls`, async () => {
      const sent = sendHydroOffer(7);
      expect([hydroOfferSent(7), hydroOfferSent(8)], 'it holds its own question, and no other').to.deep.equal([true, false]);
      await sent.end(status);
      expect(hydroOfferSent(7)).to.equal(false);
    });
  }

  it('an answer whose view comes another way leaves it up, over ITS question alone — and the next press\'s latch is that press\'s', async () => {
    await sendHydroOffer(7).end('staged');
    expect([hydroOfferSent(7), hydroOfferSent(8)], 'the next offer is free').to.deep.equal([true, false]);
    const next = sendHydroOffer(8, 'submit#2');
    expect([hydroOfferSent(7), hydroOfferSent(8)]).to.deep.equal([false, true]);
    await next.end('refused');
    expect(hydroOfferSent(8), 'and its own refusal lets go of it').to.equal(false);
  });

  it('a press the funnel never took locks nothing', async () => {
    const {noteHydroOfferSent} = await import('@/client/console/hydroFlow/consoleHydroFlow');
    const {announceSubmitTicket} = await import('@/client/console/transport/submitTicket');
    noteHydroOfferSent(7);
    announceSubmitTicket({accepted: false, id: '', settled: Promise.resolve({id: '', status: 'rejected'})});
    expect(hydroOfferSent(7)).to.equal(false);
  });
});

describe('the section\'s offer, and the shell\'s answer to its press', () => {
  afterEach(() => {
    resetHydroFlow();
    hydroNetworkState.selectedPosition = -1;
  });

  const view = (promptId: number) => ({
    thisPlayer: {
      color: 'red', steel: 1, plants: 2, titanium: 0, energy: 3, heat: 0, megacredits: 10,
      megacreditProduction: 0, steelProduction: 0, titaniumProduction: 0, plantProduction: 0, energyProduction: 1, heatProduction: 0,
      tags: {}, tableau: [], deltaProject: {position: 2, stops: []},
    },
    players: [], game: {}, waitingFor: {type: 'or', title: '', options: [], promptId},
  });

  function section(promptId: number, onBonusAnswer?: () => void) {
    return mount(ConsoleHydroSection, {
      props: {playerView: view(promptId) as never, bonusOffer: OFFER, actionAvailable: false, ownsPrompt: true, onBonusAnswer} as never,
      global: {stubs: {
        ConsoleWsHead: true, ConsoleCardFaceLite: true, ConsoleSourceDock: true, ConsolePlayedTargetStep: true, GamepadGlyph: true,
        HydroReward: true, ConsolePaymentPanel: true,
      }},
    });
  }

  for (const take of [true, false]) {
    const what = take ? 'the step is taken' : 'the step is skipped';
    it(`${what}, and the shell does not take the press: nothing is locked, and the next press asks it again`, () => {
      const w = section(7);
      const vm = w.vm as unknown as Vm;
      vm.answerBonus(take);
      expect([vm.bonusSubmitting, vm.bonusAnswerable]).to.deep.equal([false, true]);
      vm.answerBonus(take);
      expect(w.emitted('bonus-answer'), 'both presses reach the shell').to.have.length(2);
      w.unmount();
    });

    it(`${what} and is SENT: both answers are locked until the submit ends, and a refused one gives them back`, async () => {
      let sent: ReturnType<typeof sendHydroOffer> | undefined;
      const w = section(7, () => {
        sent = sendHydroOffer(7);
      });
      const vm = w.vm as unknown as Vm;
      vm.answerBonus(take);
      vm.answerBonus(true);
      vm.answerBonus(false);
      expect(w.emitted('bonus-answer'), 'one press, one answer').to.have.length(1);
      expect([vm.bonusSubmitting, vm.bonusAnswerable]).to.deep.equal([true, false]);
      await sent?.end('refused');
      expect([vm.bonusSubmitting, vm.bonusAnswerable], 'the same offer stands, and is answerable').to.deep.equal([false, true]);
      w.unmount();
    });
  }

  it('THE SAME OFFER ASKED AGAIN (two oceans): it is another question, so it is free and its cursor starts anew', async () => {
    // (Its view comes another way, so nothing lets go of its latch. Each submit is still ENDED with the row, as such an
    // answer ends — `staged`. The submits on the wire are module state, and the suite is one bundle: a ticket left
    // open would stay «on the wire» for every later spec.)
    const sent: Array<ReturnType<typeof sendHydroOffer>> = [];
    const w = section(7, () => {
      sent.push(sendHydroOffer(7));
    });
    const vm = w.vm as unknown as Vm;
    vm.handleIntent({kind: 'nav', dir: 'right'});
    vm.answerBonus(false);
    expect([vm.bonusSubmitting, vm.sceneFocus]).to.deep.equal([true, 'bonus-skip']);
    await w.setProps({playerView: view(8) as never});
    await nextTick();
    expect([vm.bonusSubmitting, vm.bonusAnswerable, vm.sceneFocus]).to.deep.equal([false, true, 'bonus-confirm']);
    vm.answerBonus(false);
    expect(w.emitted('bonus-answer')).to.have.length(2);
    w.unmount();
    for (const submit of sent) {
      await submit.end('staged');
    }
  });
});
