import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {defineComponent, h} from 'vue';
import {globalConfig} from '../getLocalVue';
import {CardType} from '@/common/cards/CardType';
import {CardModel} from '@/common/models/CardModel';
import {SelectCardModel} from '@/common/models/PlayerInputModel';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {TradeStep} from '@/client/components/colonies/colonyTradePlan';
import {NavDirection} from '@/client/gamepad/gamepadPollModel';
import {closeConsoleCardZoom, consoleCardZoom} from '@/client/console/consoleCardZoom';
import {buildColonyTradeTargetModel, openTradeTargetFocus} from '@/client/console/colonyTrade/colonyTradeTargetStep';
import ConsoleTradeTargetStep from '@/client/components/console/ConsoleTradeTargetStep.vue';
import ConsoleTradeTargetValue from '@/client/components/console/ConsoleTradeTargetValue.vue';
import ConsoleTradeReceivingCards from '@/client/components/console/ConsoleTradeReceivingCards.vue';

/*
 * THE TRADE'S TARGET STEP AND ITS RECEIVING CARDS — the pieces a colony trade
 * and a fleet-dock trade (TR27) share, extracted from the colony focus stage
 * with no change to what it draws. What this spec owns: the step opens on the
 * chosen card (else the model's first seat), A answers with the focused
 * candidate and nothing else, the «КУДА» row reads the card and its own
 * `n → n + k`, and a receiving card's counter is FROZEN at the pre-trade value
 * and ticks by exactly what has landed.
 */
const card = (name: string, resources?: number): CardModel => ({name, resources} as CardModel);
const PLAYERS = [{name: 'victor', color: 'blue', tableau: [card('Aurora Station', 0), card('Floating Habs', 1)]}];

function model() {
  const step: Extract<TradeStep, {kind: 'cardTarget'}> = {
    kind: 'cardTarget', role: 'tradeReward', resource: 'Floater', amount: 2,
    pick: {title: 'Select card', cards: [card('Aurora Station', 0), card('Floating Habs', 1)]} as unknown as SelectCardModel,
  };
  return buildColonyTradeTargetModel({
    step, ask: 'Выберите карту', players: PLAYERS, viewerColor: 'blue',
    typeOf: () => CardType.ACTIVE, resourceOf: () => 'Floater',
  });
}

const STUBS = {
  ConsolePlayedTargetStep: {props: ['model', 'layout', 'focus', 'bandHeight', 'lockedCard'], template: '<div class="ptsel-stub"></div>'},
  ConsoleCardFaceLite: {props: ['name', 'card'], template: '<div class="face-stub" :data-name="name" :data-res="card && card.resources"></div>'},
};

describe('ConsoleTradeTargetStep — the trade\'s target step, one host for both stages', () => {
  it('opens on the chosen card, else on the first seat; nothing to point at → no step', () => {
    const m = model();
    expect(openTradeTargetFocus(m, '')).to.not.eq(undefined);
    const locked = openTradeTargetFocus(m, 'Floating Habs');
    expect(m.owners[0].candidates[locked!.index].cardName).to.eq('Floating Habs');
    expect(openTradeTargetFocus(undefined, '')).to.eq(undefined);
  });

  it('takes the room it is given WHILE it stands: a plate that grows after the step opened gives its cards the new height', async () => {
    // (jsdom has no ResizeObserver: one stands in for it for this check alone — `in` is what says it is supported.)
    const seen: Array<() => void> = [];
    class FakeResizeObserver {
      constructor(private tell: () => void) {}
      public observe(): void {
        seen.push(this.tell);
      }
      public unobserve(): void {}
      public disconnect(): void {}
    }
    const places = [globalThis, window] as unknown as Array<{ResizeObserver?: unknown}>;
    places.forEach((g) => g.ResizeObserver = FakeResizeObserver);
    let height = 500;
    const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {configurable: true, get: () => height});
    try {
      const wrapper = mount(ConsoleTradeTargetStep, {
        global: {...globalConfig.global, stubs: {...STUBS, ConsolePlayedTargetStep: {props: ['bandHeight'], template: '<div class="ptsel-stub" :data-room="bandHeight"></div>'}}},
        props: {model: model(), lockedCard: ''},
      });
      await wrapper.vm.$nextTick();
      expect(wrapper.find('.ptsel-stub').attributes('data-room')).to.eq('500');
      height = 720;
      seen.forEach((tell) => tell());
      await wrapper.vm.$nextTick();
      expect(wrapper.find('.ptsel-stub').attributes('data-room')).to.eq('720');
      wrapper.unmount();
    } finally {
      places.forEach((g) => delete g.ResizeObserver);
      if (own !== undefined) {
        Object.defineProperty(HTMLElement.prototype, 'clientHeight', own);
      } else {
        delete (HTMLElement.prototype as unknown as {clientHeight?: number}).clientHeight;
      }
    }
  });

  it('A answers with the FOCUSED candidate — the stage turns it into its capture', () => {
    const wrapper = mount(ConsoleTradeTargetStep, {
      global: {...globalConfig.global, stubs: STUBS},
      props: {model: model(), lockedCard: 'Floating Habs'},
    });
    expect(wrapper.find('section.con-colfocus__targetstage').exists(), 'the colony stage\'s own room').to.eq(true);
    (wrapper.vm as unknown as {confirm: () => void}).confirm();
    expect(wrapper.emitted('pick')).to.deep.eq([['Floating Habs']]);
  });

  it('a STAGE\'s ref sees exactly the step\'s grammar — close · nav · cycleOwner · confirm · inspect — and each answers through it', () => {
    /** What both stages read off `ref="targetStep"` — their own `TradeTargetStepHandle`. */
    type StepReach = {
      nav: (dir: NavDirection) => void,
      cycleOwner: (delta: number) => void,
      confirm: () => void,
      inspect: () => void,
      close: (done: () => void) => void,
    };
    const picked: Array<string> = [];
    const m = model();
    const Host = defineComponent({
      render: () => h('div', [h(ConsoleTradeTargetStep, {
        ref: 'targetStep', model: m, lockedCard: 'Aurora Station', onPick: (name: string) => picked.push(name),
      })]),
    });
    const host = mount(Host, {global: {...globalConfig.global, stubs: STUBS}});
    // Exactly the stages' read: `targetStep.value ?? undefined`, then the member.
    const step = (host.vm.$refs.targetStep ?? undefined) as StepReach | undefined;
    expect(step, 'the host\'s ref stands').to.not.eq(undefined);
    expect(Object.keys(step ?? {}).sort(), 'the exposed list is the contract — nothing else of the script')
      .to.deep.eq(['close', 'confirm', 'cycleOwner', 'inspect', 'nav']);
    for (const inner of ['measureZone', 'focus', 'layout', 'zoneW']) {
      expect((step as unknown as Record<string, unknown>)[inner], `«${inner}» stays inside`).to.eq(undefined);
    }

    step?.confirm();
    step?.nav('right');
    step?.confirm();
    expect(picked, 'A answers the focused candidate; the d-pad moves the focus').to.deep.eq(['Aurora Station', 'Floating Habs']);
    step?.cycleOwner(1);
    step?.confirm();
    expect(picked[2], 'one owner: the bumpers walk nothing').to.eq('Floating Habs');

    let dropped = 0;
    step?.close(() => dropped++);
    expect(dropped, 'B: the stage is told once the step has let go').to.eq(1);

    try {
      step?.inspect();
      expect(consoleCardZoom.card?.name, 'X: the focused candidate fullscreen').to.eq('Floating Habs');
    } finally {
      closeConsoleCardZoom();
    }
  });

  it('the «КУДА» value: the card and its own n → n + k; the placeholder while none is chosen', () => {
    const answered = mount(ConsoleTradeTargetValue, {
      global: globalConfig.global,
      props: {iconClass: 'x', card: 'Floating Habs', impact: '1 → 3', changeable: true},
    });
    expect(answered.text()).to.contain('Floating Habs');
    expect(answered.find('em').text()).to.eq('1 → 3');
    expect(answered.find('.con-colfocus__steprow-change').exists()).to.eq(true);
    const open = mount(ConsoleTradeTargetValue, {global: globalConfig.global, props: {iconClass: '', card: undefined}});
    expect(open.find('.con-colfocus__steprow-empty').exists()).to.eq(true);
    expect(open.find('em').exists()).to.eq(false);
  });
});

describe('ConsoleTradeReceivingCards — the receiving card, frozen until its tokens land', () => {
  it('reads «было» until a touchdown, then ticks by exactly what landed; the meta states the whole move', () => {
    const players = [{color: 'blue', tableau: [card('Floating Habs', 3)]}] as unknown as ReadonlyArray<PublicPlayerModel>;
    const targets = [{card: 'Floating Habs', role: 'tradeReward', icon: 'floater', amount: 2, before: 1}] as never;
    const wrapper = mount(ConsoleTradeReceivingCards, {
      global: {...globalConfig.global, stubs: STUBS},
      props: {targets, landings: {}, players, leaving: false},
    });
    expect(wrapper.find('.face-stub').attributes('data-res'), 'the live 3 is not shown before a token lands').to.eq('1');
    expect(wrapper.find('.con-colfocus__landcount').text().replace(/\s+/g, '')).to.eq('1→3');
    expect(wrapper.find('[data-landrole="tradeReward"]').text(), 'the card names WHO pays it, and how much').to.contain('+2');
    expect(wrapper.find('[data-played-key="Floating Habs"]').exists(), 'the destination ladder\'s anchor').to.eq(true);
  });

  it('one landed token = one tick; the departure is a pose of the same section', async () => {
    const players = [{color: 'blue', tableau: [card('Floating Habs', 3)]}] as unknown as ReadonlyArray<PublicPlayerModel>;
    const targets = [{card: 'Floating Habs', role: 'tradeReward', icon: 'floater', amount: 2, before: 1}] as never;
    const wrapper = mount(ConsoleTradeReceivingCards, {
      global: {...globalConfig.global, stubs: STUBS},
      props: {targets, landings: {'Floating Habs': 1}, players, leaving: false},
    });
    expect(wrapper.find('.face-stub').attributes('data-res')).to.eq('2');
    expect(wrapper.find('.con-colfocus__landflash').exists()).to.eq(true);
    await wrapper.setProps({leaving: true});
    expect(wrapper.find('section.con-colfocus__cardland').classes()).to.include('con-colfocus__cardland--leaving');
  });

  it('a card both acts pay is ONE face with two named parts', () => {
    const players = [{color: 'blue', tableau: [card('Floating Habs', 1)]}] as unknown as ReadonlyArray<PublicPlayerModel>;
    const targets = [{
      card: 'Floating Habs', role: 'tradeReward', icon: 'floater', amount: 3, before: 1,
      parts: [{role: 'tradeReward', amount: 2}, {role: 'colonyBonus', amount: 1}],
    }] as never;
    const wrapper = mount(ConsoleTradeReceivingCards, {
      global: {...globalConfig.global, stubs: STUBS},
      props: {targets, landings: {}, players, leaving: false, activeRole: 'tradeReward'},
    });
    expect(wrapper.findAll('.con-colfocus__landcell')).to.have.length(1);
    expect(wrapper.find('[data-landrole="tradeReward"]').text()).to.contain('+2');
    expect(wrapper.find('[data-landrole="colonyBonus"]').text()).to.contain('+1');
    expect(wrapper.find('.con-colfocus__landcell').attributes('data-landcell-state'), 'one card is always the subject').to.eq('idle');
  });

  it('two cards paid by two acts: the one being paid NOW stands forward, the other waits; level once all landed', async () => {
    const players = [{color: 'blue', tableau: [card('Floating Habs', 1), card('Dirigibles', 0)]}] as unknown as ReadonlyArray<PublicPlayerModel>;
    const targets = [
      {card: 'Floating Habs', role: 'tradeReward', icon: 'floater', amount: 2, before: 1},
      {card: 'Dirigibles', role: 'colonyBonus', icon: 'floater', amount: 1, before: 0},
    ] as never;
    const wrapper = mount(ConsoleTradeReceivingCards, {
      global: {...globalConfig.global, stubs: STUBS},
      props: {targets, landings: {}, players, leaving: false, activeRole: 'tradeReward'},
    });
    const state = (name: string) => wrapper.find(`[data-played-key="${name}"]`).attributes('data-landcell-state');
    expect(state('Floating Habs')).to.eq('receiving');
    expect(state('Dirigibles')).to.eq('waiting');
    expect(wrapper.find('section.con-colfocus__cardland').attributes('data-cardland-active')).to.eq('tradeReward');
    await wrapper.setProps({landings: {'Floating Habs': 2}, activeRole: 'colonyBonus'});
    expect(state('Floating Habs')).to.eq('waiting');
    expect(state('Dirigibles')).to.eq('receiving');
    expect(wrapper.find('[data-played-key="Floating Habs"]').classes()).to.include('con-colfocus__landcell--done');
    await wrapper.setProps({landings: {'Floating Habs': 2, 'Dirigibles': 1}});
    expect(state('Floating Habs')).to.eq('idle');
    expect(state('Dirigibles')).to.eq('idle');
    expect(wrapper.find('section.con-colfocus__cardland').attributes('data-cardland-active')).to.eq(undefined);
  });
});
