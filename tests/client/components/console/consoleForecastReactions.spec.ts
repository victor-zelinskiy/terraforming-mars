import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {defineComponent, h} from 'vue';
import {globalConfig} from '../getLocalVue';
import ConsoleForecastReactions from '@/client/components/console/ConsoleForecastReactions.vue';
import {forecastChipRailRow, reactionBesideTotal, VariantReaction, VariantReactionChip} from '@/client/console/effectForecastModel';
import {ActionEffect} from '@/common/models/ActionPreviewModel';
import {EffectForecastFact} from '@/common/models/EffectForecastModel';

/*
 * THE «⚡ сработает» GROUP of an «ИЛИ» option card — what the table adds if THIS branch is chosen. What this spec
 * owns: the group is absent while the branch wakes nothing, every chip wears its vocabulary (own / asked / another
 * seat's / a loss / production), an own guaranteed chip names the rail row its answer is born on, and the fold
 * reads «+N». The chip itself is the shared `ActionEffectChip` — stubbed here, it has its own specs.
 */
const ChipStub = defineComponent({
  name: 'ActionEffectChip',
  props: {effect: {type: Object, required: true}},
  render: () => h('i', {class: 'chip-stub'}),
});

const GAIN: ActionEffect = {direction: 'gain', icon: 'megacredits', amount: 2};
const LOSS: ActionEffect = {direction: 'cost', icon: 'plants', amount: 1};

function chip(over: Partial<VariantReactionChip> = {}): VariantReactionChip {
  return {key: 'megacredits', effect: GAIN, production: false, asks: false, facts: 1, ...over};
}

function mountGroup(reaction: VariantReaction, included = false) {
  return mount(ConsoleForecastReactions, {
    global: {...globalConfig.global, stubs: {ActionEffectChip: ChipStub}},
    props: {reaction, included},
  });
}

describe('ConsoleForecastReactions — the «⚡ сработает» group of an option card', () => {
  it('renders nothing while the branch wakes nothing', () => {
    const group = mountGroup({chips: [], more: 0, total: 0});
    expect(group.find('[data-forecast-vfx]').exists()).to.equal(false);
  });

  it('an own guaranteed chip: the caption, the aria total, the rail row its answer is born on, the bare delta handed on', () => {
    const group = mountGroup({chips: [chip()], more: 0, total: 1});
    const root = group.find('[data-forecast-vfx]');
    expect(root.classes()).to.include('con-forecast__vfx');
    expect(root.attributes('role')).to.equal('note');
    expect(root.attributes('aria-label')).to.equal('Will trigger: 1');
    expect(root.find('.con-forecast__vfx-label').text()).to.equal('Will trigger');
    const chips = group.findAll('[data-forecast-vchip]');
    expect(chips.length).to.equal(1);
    expect(chips[0].classes()).to.include.members(['con-forecast__chip', 'con-forecast__vfx-chip', 'con-forecast__chip--own']);
    expect(chips[0].classes()).to.not.include('con-forecast__chip--other');
    expect(chips[0].attributes('data-forecast-rail'), 'the row the model itself names').to.equal(forecastChipRailRow(GAIN, false));
    expect(chips[0].find('.con-forecast__owner-dot').exists(), 'an own chip carries no owner mark').to.equal(false);
    expect(chips[0].find('.con-forecast__ask').exists()).to.equal(false);
    expect(group.findComponent(ChipStub).props('effect')).to.deep.equal(GAIN);
    expect(group.find('.con-forecast__vfx-more').exists(), 'nothing folded').to.equal(false);
  });

  it('BESIDE A TOTAL that has summed the answer it is «of which», never «will trigger» on top of it; what is not summed is said alone', () => {
    const fact = (name: string, amount: number, you = true): EffectForecastFact => ({
      id: `${name}-${amount}`, source: {kind: 'card', name, owner: 'blue', channel: 'trade'} as EffectForecastFact['source'],
      certainty: 'exact', recipient: (you ? {kind: 'you'} : {kind: 'player', color: 'red'}) as EffectForecastFact['recipient'], timing: 'immediate' as EffectForecastFact['timing'],
      effects: [{direction: 'gain', icon: 'megacredits', amount}], reason: 'r',
    });
    const hub = fact('Venus Trade Hub', 3);
    const greens = fact('Greens', 2);
    // «Ваш итог +10» holds the hub's 3: the group stands, and says it is a PART of the total.
    const summed = reactionBesideTotal([hub], new Set(['Venus Trade Hub']));
    expect([summed.included, summed.reaction.chips.map((c) => c.effect.amount)]).to.deep.equal([true, [3]]);
    expect(mountGroup(summed.reaction, true).find('.con-forecast__vfx-label').text()).to.equal('Of which');
    // A second answer the total does NOT hold is the only one said — 2, never 5.
    const both = reactionBesideTotal([hub, greens], new Set(['Venus Trade Hub']));
    expect([both.included, both.reaction.chips.map((c) => c.effect.amount)]).to.deep.equal([false, [2]]);
    // Another seat's answer of the same card is nobody's total; nothing summed — the group as it always was.
    expect(reactionBesideTotal([fact('Venus Trade Hub', 1, false)], new Set(['Venus Trade Hub'])).included).to.equal(false);
    expect(reactionBesideTotal([hub, greens], new Set()).reaction.chips.map((c) => c.effect.amount)).to.deep.equal([5]);
    expect(reactionBesideTotal([], new Set(['Venus Trade Hub']))).to.deep.equal({reaction: {chips: [], more: 0, total: 0}, included: false});
  });

  it('another seat\'s chip wears its owner; an asked one its «?»; a loss and a production plate their tones — none names a rail row', () => {
    const group = mountGroup({
      chips: [
        chip({key: 'blue|plants', effect: LOSS, color: 'blue', bot: true}),
        chip({key: 'ask|megacredits', effect: {...GAIN, note: 'production'}, asks: true, production: true}),
      ],
      more: 0,
      total: 2,
    });
    const [other, asked] = group.findAll('.con-forecast__vfx-chip');
    expect(other.classes()).to.include.members(['con-forecast__chip--other', 'con-forecast__chip--bot', 'con-forecast__chip--loss']);
    expect(other.classes()).to.not.include('con-forecast__chip--own');
    expect(other.find('.con-forecast__owner-bar').classes()).to.include('player_bg_color_blue');
    expect(other.find('.con-forecast__owner-dot').classes()).to.include('player_bg_color_blue');
    expect(other.attributes('data-forecast-rail')).to.equal(undefined);
    expect(asked.classes()).to.include('con-forecast__chip--asks');
    expect(asked.findComponent(ChipStub).props('effect').note, 'the shared chip draws the printed plate by its note').to.equal('production');
    expect(asked.classes()).to.not.include('con-forecast__chip--own');
    expect(asked.find('.con-forecast__ask').text()).to.equal('?');
    expect(asked.attributes('data-forecast-rail')).to.equal(undefined);
  });

  it('the fold alone still stands the group and reads «+N»', () => {
    const group = mountGroup({chips: [], more: 3, total: 3});
    expect(group.find('[data-forecast-vfx]').exists()).to.equal(true);
    expect(group.findAll('.con-forecast__vfx-chip').length).to.equal(0);
    const more = group.find('.con-forecast__vfx-more');
    expect(more.text()).to.equal('+3');
    expect(more.attributes('data-forecast-vchip')).to.equal('');
  });
});
