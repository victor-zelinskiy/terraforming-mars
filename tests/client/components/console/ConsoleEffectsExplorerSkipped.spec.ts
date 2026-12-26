import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import ConsoleEffectsExplorer from '@/client/components/console/ConsoleEffectsExplorer.vue';
import {EffectForecastFact, emptyEffectForecast} from '@/common/models/EffectForecastModel';
import {CardName} from '@/common/cards/CardName';
import {translateText} from '@/client/directives/i18n';
import {PartyName} from '@/common/turmoil/PartyName';
import {forecastBarText, forecastExplorerUi, forecastStageText, openEffectForecastLayer, resetEffectForecastUi} from '@/client/console/consoleEffectForecast';

/*
 * WHAT WILL NOT COME IS NOT «WHAT WILL HAPPEN» (the wide walk, 2026-12-25). The dossier of a skipped effect answered like that of a real
 * one: «Что произойдёт: +1 РТ … Условие: не выполнено … Когда: сразу после выполнения» — beside the badge «Пропустится». A skipped effect
 * has no moment and is no gain beyond anything; a condition with no words of its own says nothing the reason has not said.
 */
const REASON = 'Preservation Program: the first terraform rating step of this generation does not count';
const NOTE = 'Preservation Program skips the first terraform rating increase of each generation\'s action phase';

function fact(over: Partial<EffectForecastFact>): EffectForecastFact {
  return {
    id: 'rating', source: {kind: 'card', name: CardName.PRESERVATION_PROGRAM, owner: 'blue', channel: 'rating-skipped'}, recipient: {kind: 'you'},
    certainty: 'skipped', effects: [{direction: 'gain', icon: 'tr', amount: 1}], reason: REASON, timing: 'immediate',
    condition: {text: REASON, state: 'unmet'}, note: NOTE, ...over,
  } as EffectForecastFact;
}

function dossier(of: EffectForecastFact) {
  const w = mount(ConsoleEffectsExplorer, {
    global: globalConfig.global,
    props: {cards: [], color: 'blue', mode: 'forecast', forecast: {...emptyEffectForecast(10), facts: [of]}, players: [{color: 'blue', name: 'Blue', tableau: []}]},
  });
  const questions = w.find('.con-efx__detail [data-forecast-questions]');
  return {
    title: questions.find('.con-efx__fq-title').text(),
    asked: questions.findAll('.con-efx__fq-label').map((label) => label.text()),
    notes: questions.findAll('.con-efx__fq-note').map((note) => note.text()),
  };
}
const t = (keys: ReadonlyArray<string>): Array<string> => keys.map((key) => translateText(key));

describe('ConsoleEffectsExplorer — the dossier of an effect that will not come', () => {
  it('a skipped effect says what will be SKIPPED: no moment, no bare «not met», no gain beyond anything', () => {
    const read = dossier(fact({}));
    expect(read.title).to.eq(translateText('What will be skipped'));
    expect(read.asked).to.deep.eq(t(['What', 'Why', 'To whom']));
    expect(read.notes).to.deep.eq([translateText(NOTE)]);
  });

  it('…its condition stands when it says something the reason does not', () => {
    expect(dossier(fact({condition: {text: 'No ocean is left to place', state: 'unmet'}})).asked).to.deep.eq(t(['What', 'Why', 'Condition', 'To whom']));
  });

  it('CONTROL — an effect that comes keeps all five questions, and each of its notes stands on a line of its own', () => {
    const read = dossier(fact({certainty: 'exact', condition: {text: REASON, state: 'met'}}));
    expect(read.title).to.eq(translateText('What will happen'));
    expect(read.asked).to.deep.eq(t(['What', 'Why', 'Condition', 'To whom', 'When']));
    expect(read.notes, 'no «·» between two sentences to hang at a line\'s end').to.deep.eq(t(['Beyond its own effect', NOTE]));
  });
});

/*
 * THE CRUMB NAMES THE SOURCE OF THE OPEN DOSSIER, WHATEVER IT IS (the wide walk, 2026-12-25): a standard project under the Greens' rule
 * opened the party's effect as «Астероид · Эффекты ·» — the dossier remembered a card's name, and a party has none.
 */
describe('ConsoleEffectsExplorer — the crumb of an effect no card gives', () => {
  beforeEach(resetEffectForecastUi);
  afterEach(resetEffectForecastUi);

  it('a PARTY\'s effect is named by the party', async () => {
    openEffectForecastLayer('stdp');
    const w = mount(ConsoleEffectsExplorer, {
      global: globalConfig.global,
      props: {
        cards: [], color: 'blue', mode: 'forecast', explorerUi: forecastExplorerUi('stdp'), players: [{color: 'blue', name: 'Blue', tableau: []}],
        forecast: {...emptyEffectForecast(14), facts: [fact({certainty: 'exact', source: {kind: 'party', name: PartyName.GREENS, owner: 'blue', channel: 'tr-increase'}, note: undefined})]},
      },
    });
    await w.find('[data-effect-key]').trigger('click');
    expect(forecastStageText('stdp', 'Asteroid')).to.eq(['Asteroid', 'Effects', PartyName.GREENS].map((key) => translateText(key)).join(' · '));
    // (…and the command bar names the place alone: its left zone ends where the hand dock begins.)
    expect(forecastBarText('stdp', 'Asteroid')).to.eq(['Asteroid', 'Effects'].map((key) => translateText(key)).join(' · '));
    expect(forecastBarText('play', 'Asteroid'), 'the layer stands over another host').to.eq(undefined);
  });

  it('…and a dossier that has no name at all leaves no «·» with nothing after it', () => {
    openEffectForecastLayer('stdp');
    forecastExplorerUi('stdp').detail = {cardName: '' as CardName, effectKey: 'x'};
    expect(forecastStageText('stdp', 'Asteroid')).to.eq(['Asteroid', 'Effects'].map((key) => translateText(key)).join(' · '));
  });
});
