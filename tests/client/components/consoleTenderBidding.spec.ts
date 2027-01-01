import {mount, VueWrapper} from '@vue/test-utils';
import {expect} from 'chai';
import {defineComponent, h} from 'vue';
import {globalConfig} from './getLocalVue';
import ConsoleTenderBidding from '@/client/components/console/campaign/ConsoleTenderBidding.vue';
import {tenderMeta} from '@/client/console/campaign/tenderMeta';
import ConsoleTenderCard from '@/client/components/console/campaign/ConsoleTenderCard.vue';
import {BiddingModel} from '@/common/campaign/CampaignModel';
import {CampaignSeat} from '@/common/campaign/CampaignTypes';
import {markBiddingRevealPlayed, resetBiddingRevealsForTesting, tenderBiddingUi} from '@/client/console/campaign/tenderBiddingUi';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {closeConsoleCardZoom, consoleCardZoom} from '@/client/console/consoleCardZoom';
import {isTenderZoom} from '@/client/components/card/cardZoomTypes';
import {inputAbsorbSnapshot} from '@/client/console/inputAbsorb';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';

const SEATS: Array<CampaignSeat> = [
  {seat: 0, kind: 'human', name: 'Alice', color: 'blue', trBoost: 0},
  {seat: 1, kind: 'human', name: 'Bruno', color: 'red', trBoost: 0},
  {seat: 2, kind: 'bot', name: 'MarsBot', color: 'green', trBoost: 0},
];

function bidding(overrides: Partial<BiddingModel> = {}): BiddingModel {
  return {
    sourceSlot: 0,
    offer: [{instance: 't0-0', id: 'gamblePreludes'}, {instance: 't0-1', id: 'restructuring'}],
    order: [1, 0, 2],
    lots: [{seats: [1, 0], order: [1, 0]}],
    pointer: 0,
    done: false,
    yourTurn: false,
    ...overrides,
  };
}

function mountScene(props: Partial<InstanceType<typeof ConsoleTenderBidding>['$props']> = {}): VueWrapper {
  return mount(ConsoleTenderBidding, {
    ...globalConfig,
    props: {
      bidding: bidding(),
      seats: SEATS,
      youSeat: 1,
      missionLabel: 'Миссия 1',
      revealKey: 'ctest:0',
      ...props,
    },
  });
}

const press = (button: string): GamepadIntent => ({kind: 'press', button} as GamepadIntent);
const nav = (dir: 'left' | 'right'): GamepadIntent => ({kind: 'nav', dir, repeat: false});

describe('ConsoleTenderBidding', () => {
  beforeEach(() => {
    resetBiddingRevealsForTesting();
  });

  it('renders the table, the pick order with its lot tag and the last seat «without a tender»', () => {
    const wrapper = mountScene();
    expect(wrapper.findAll('[data-bidding-card]')).has.length(2);
    expect(wrapper.findAllComponents(ConsoleTenderCard)).has.length(2);
    const seats = wrapper.findAll('[data-bidding-seat]');
    expect(seats.map((s) => s.attributes('data-bidding-seat'))).deep.eq(['1', '0', '2']);
    expect(seats[0].attributes('data-bidding-lot')).eq('yes');
    expect(seats[0].classes()).includes('con-bidding__seat--turn');
    expect(seats[2].classes()).includes('con-bidding__seat--none');
    expect(wrapper.attributes('data-bidding-turn')).eq('1');
  });

  it('the first mount plays the REVEAL once (the pad absorbed, the verbs a disabled status); a second mount lands settled', async () => {
    const first = mountScene();
    expect(tenderBiddingUi.revealing).is.true;
    expect(first.findAll('.con-bidding__slot--reveal')).has.length(2);
    expect(tenderBiddingUi.commands.every((c) => c.enabled === false)).is.true;
    // A press during the reveal lands on nothing.
    (first.vm as any).handleIntent(press('confirm'));
    expect(first.emitted('bid')).is.undefined;
    // The last lot's turn ends the reveal (the owner's own end).
    (first.vm as any).endReveal();
    await first.vm.$nextTick();
    expect(tenderBiddingUi.revealing).is.false;
    first.unmount();
    const second = mountScene();
    expect(tenderBiddingUi.revealing).is.false;
    expect(second.findAll('.con-bidding__slot--reveal')).has.length(0);
  });

  it('on the viewer\'s turn A on an open lot emits the bid; X opens the TABLE in the one fullscreen viewer (the focused lot first, its stamps as they stand); B leaves', async () => {
    // The bot picked first (the order's head); the turn is now yours (seat 1).
    const wrapper = mountScene({bidding: bidding({yourTurn: true, offer: [{instance: 't0-0', id: 'gamblePreludes', takenBy: 2}, {instance: 't0-1', id: 'restructuring'}], order: [2, 1, 0], pointer: 1})});
    (wrapper.vm as any).endReveal();
    await wrapper.vm.$nextTick();
    // The bot's pick stands presented on a settled mount.
    (wrapper.vm as any).onSlotAnimationEnd({animationName: 'con-tender-taking'}, {instance: 't0-0', id: 'gamblePreludes', takenBy: 2}, 0);
    await wrapper.vm.$nextTick();
    expect(tenderBiddingUi.commands.some((c) => c.control === 'confirm' && c.enabled !== false)).is.true;
    (wrapper.vm as any).handleIntent(nav('right'));
    (wrapper.vm as any).handleIntent(press('confirm'));
    expect(wrapper.emitted('bid')?.[0]).deep.eq(['t0-1']);
    (wrapper.vm as any).handleIntent(press('secondary'));
    await wrapper.vm.$nextTick();
    const open = consoleCardZoom.card;
    expect(open !== undefined && isTenderZoom(open), 'the viewer holds a tender entry').is.true;
    expect(consoleCardZoom.cards, 'the whole table is browsable').has.length(2);
    expect(consoleCardZoom.index, 'the focused lot first').eq(1);
    const taken = consoleCardZoom.cards[0];
    expect(taken !== undefined && isTenderZoom(taken) && taken.state === 'taken' && taken.owner?.color === 'green', 'the taken lot carries its stamp into the viewer').is.true;
    expect(consoleCardZoom.contextLabel).eq('Bidding');
    closeConsoleCardZoom();
    expect(wrapper.emitted('back')).is.undefined;
    (wrapper.vm as any).handleIntent(press('back'));
    expect(wrapper.emitted('back')).has.length(1);
  });

  it('WHAT THE LOT UNDER THE CURSOR DOES is said under the table — nothing while it is dealt, then lot by lot, and not once the bidding is over', async () => {
    const wrapper = mountScene({bidding: bidding({offer: [{instance: 't0-0', id: 'gamblePreludes'}, {instance: 't0-1', id: 'restructuring'}]})});
    const effect = () => wrapper.find('[data-bidding-effect]');
    expect([effect().text(), effect().classes().includes('con-bidding__effect--veiled')], 'the table is being dealt: its room is kept, empty').deep.eq(['', true]);
    (wrapper.vm as any).endReveal();
    await wrapper.vm.$nextTick();
    expect(effect().text()).eq(tenderMeta('gamblePreludes').ruleKey);
    (wrapper.vm as any).handleIntent(nav('right'));
    await wrapper.vm.$nextTick();
    expect([effect().text(), effect().classes().includes('con-bidding__effect--veiled')]).deep.eq([tenderMeta('restructuring').ruleKey, false]);
    await wrapper.setProps({bidding: bidding({done: true})});
    expect(effect().text(), 'there is nothing left to choose').eq('');
    wrapper.unmount();
  });

  it('out of turn A emits nothing and the bar offers no confirm; a pick that arrives is PRESENTED (the stamp lands)', async () => {
    // Alice (seat 0) watches: the order's first is Bruno (seat 1).
    const wrapper = mountScene({youSeat: 0});
    (wrapper.vm as any).endReveal();
    await wrapper.vm.$nextTick();
    expect(tenderBiddingUi.commands.some((c) => c.control === 'confirm')).is.false;
    (wrapper.vm as any).handleIntent(press('confirm'));
    expect(wrapper.emitted('bid')).is.undefined;
    expect(wrapper.find('[data-bidding-status]').text()).contains('Bruno');
    // Bruno's pick arrives by the push.
    await wrapper.setProps({bidding: bidding({offer: [{instance: 't0-0', id: 'gamblePreludes', takenBy: 1}, {instance: 't0-1', id: 'restructuring'}], pointer: 1, yourTurn: false})});
    await wrapper.vm.$nextTick();
    const slot = wrapper.find('[data-bidding-card="t0-0"]');
    expect(slot.classes()).includes('con-bidding__slot--taking');
    // The taking's own end lands the stamp.
    (wrapper.vm as any).onSlotAnimationEnd({animationName: 'con-tender-taking'}, {instance: 't0-0', id: 'gamblePreludes', takenBy: 1}, 0);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-bidding-card="t0-0"]').classes()).includes('con-bidding__slot--taken');
    expect(wrapper.find('[data-bidding-card="t0-0"] .con-tender__stamp--owner').exists()).is.true;
  });

  /*
   * AN `animationend` THAT NEVER COMES (the campaign's pilot, 2026-12-28: the lot re-made under its turn, the animation cancelled, a page whose sheet has no
   * clock) kept the pad for the thirty-five seconds of the hold; and a rival's pick being stamped never got its stamp, nor any pick after it.
   */
  it('a turn and a taking whose end never comes are over at their bound: the pad is back, and every pick gets its stamp, in turn', async () => {
    const clock = createManualClock(0);
    setFlowClock(clock);
    const warnWas = console.warn;
    const said: Array<string> = [];
    console.warn = (...args: Array<unknown>) => void said.push(args.map(String).join(' '));
    try {
      const wrapper = mountScene({youSeat: 0});
      expect(inputAbsorbSnapshot().active, 'the deal has the pad').includes('tender-bidding-reveal');
      clock.advance(4_000);
      await wrapper.vm.$nextTick();
      expect(tenderBiddingUi.revealing, 'the reveal is over').is.false;
      expect(inputAbsorbSnapshot().active).not.includes('tender-bidding-reveal');
      await wrapper.setProps({bidding: bidding({offer: [{instance: 't0-0', id: 'gamblePreludes', takenBy: 1}, {instance: 't0-1', id: 'restructuring', takenBy: 2}], pointer: 2})});
      await wrapper.vm.$nextTick();
      expect(wrapper.findAll('.con-bidding__slot--taking'), 'one at a time').has.length(1);
      for (let i = 0; i < 2; i++) {
        clock.advance(2_000);
        await wrapper.vm.$nextTick();
      }
      expect(wrapper.findAll('.con-tender__stamp--owner'), 'both are stamped').has.length(2);
      expect(said.filter((line) => line.includes('tender-bidding')), 'and each end that did not come is said').has.length(3);
      wrapper.unmount();
    } finally {
      console.warn = warnWas;
      setFlowClock(undefined);
    }
  });

  it('a settled mount shows every past pick stamped and a done bidding says so', () => {
    const wrapper = mountScene({bidding: bidding({
      offer: [{instance: 't0-0', id: 'gamblePreludes', takenBy: 1}, {instance: 't0-1', id: 'restructuring', takenBy: 0}],
      pointer: 2, done: true,
    })});
    expect(wrapper.findAll('.con-bidding__slot--taken')).has.length(2);
    expect(wrapper.attributes('data-bidding-done')).eq('yes');
    expect(wrapper.find('[data-bidding-status]').text()).not.empty;
  });

  // The scene is a `<script setup>` component (step A of docs/claude/vapor/RECIPES.md): a host's ref sees ONLY what it
  // exposes. Its hosts (the endgame workspace, the campaign map, the tenders stand) route the pad through that ref —
  // mounted here the way they mount it, and read by their own cast. (`wrapper.vm` above sees the whole setup state.)
  it('a PARENT\'s ref sees exactly `handleIntent` — and the pad a host routes through it reaches the scene', () => {
    // A settled table (this client has already seen the reveal): the pad is the scene's from the first frame.
    markBiddingRevealPlayed('ctest:0');
    const Host = defineComponent({
      render: () => h('div', [h(ConsoleTenderBidding, {ref: 'bidding', bidding: bidding(), seats: SEATS, youSeat: 0, missionLabel: 'Миссия 1', revealKey: 'ctest:0'})]),
    });
    const host = mount(Host, globalConfig);
    const scene = (host.vm.$refs.bidding ?? undefined) as {handleIntent?: (i: GamepadIntent) => boolean} | undefined;
    expect(scene, 'the host\'s ref stands').not.undefined;
    expect(Object.keys(scene ?? {}), 'the exposed list is the contract — nothing else of the script').deep.eq(['handleIntent']);
    for (const inner of ['endReveal', 'onSlotAnimationEnd', 'cursor', 'props']) {
      expect((scene as unknown as Record<string, unknown>)[inner], `«${inner}» stays inside`).is.undefined;
    }
    expect(host.find('.con-bidding__slot--focused').attributes('data-bidding-card')).eq('t0-0');
    expect(scene?.handleIntent?.(nav('right')), 'the scene consumes the pad').is.true;
    expect(scene?.handleIntent?.(press('back'))).is.true;
    expect(host.findComponent(ConsoleTenderBidding).emitted('back'), 'B reached the scene through the ref').has.length(1);
  });
});
