/*
 * NOTHING TO FILTER IS NOT A FILTERED-OUT LIST — «Действия карт» with no action card on the table
 * (`ConsoleCardActions.vue` · `consoleActionFlow.browseCommandRun`).
 *
 * A player with no card that has an action opened the workspace onto two filter rails of zeros, two counters of zero,
 * a filter recap that named no cause, and a bar of a reset and two filter chords — three verbs that could change
 * nothing (the gallery's 4K frame, 2026-12-05). With nothing on the table to filter the header carries its title
 * alone, the empty state is one sentence, and the bar offers «Close». A list that the FILTERS emptied keeps all of it:
 * the rails, the counters, the recap and the chords are the way out.
 */
import {mount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import ConsoleCardActions from '@/client/components/console/ConsoleCardActions.vue';
import {consoleCardActionsUi, defaultCardActionsFilter} from '@/client/console/consoleCardActions';
import {consolePanelUi} from '@/client/console/consolePanelUi';

const GlyphStub = {name: 'GamepadGlyph', props: ['control'], template: '<i class="glyph-stub" />'};
const CARD = 'Regolith Eaters';

function playerView(withCard: boolean): any {
  return {
    id: '', // '' → the preview/stats fetches are skipped under the test runner
    thisPlayer: {
      color: 'blue', name: 'Me',
      megacredits: 12, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0,
      tableau: withCard ? [{name: CARD, resources: 2}] : [],
      actionsThisGeneration: [],
    },
    players: [{color: 'blue', name: 'Me'}],
    game: {generation: 3},
    cardsInHand: [],
    waitingFor: {
      type: 'or',
      title: 'Take your next action',
      options: withCard ? [{
        type: 'card',
        title: 'Perform an action from a played card',
        buttonLabel: 'Take action',
        cards: [{name: CARD}],
        min: 1, max: 1,
      }] : [{type: 'option', title: 'Pass for this generation', buttonLabel: 'Pass'}],
    },
  };
}

function factory(withCard: boolean) {
  return mount(ConsoleCardActions, {
    ...globalConfig,
    global: {...globalConfig.global, stubs: {'GamepadGlyph': GlyphStub}},
    props: {playerView: playerView(withCard)},
    attachTo: document.body,
  });
}

describe('ConsoleCardActions — nothing to filter is not a filtered-out list', () => {
  beforeEach(() => {
    consoleCardActionsUi.filter = defaultCardActionsFilter();
    consoleCardActionsUi.confirmOpen = false;
  });
  afterEach(() => {
    consoleCardActionsUi.filter = defaultCardActionsFilter();
  });

  it('NO ACTION CARD on the table: the title alone, one sentence, one verb', async () => {
    const w = factory(false);
    await w.vm.$nextTick();
    await w.vm.$nextTick();
    expect(w.find('.con-cardactions__empty').exists(), 'the empty state').to.eq(true);
    expect(w.find('.con-cardactions__empty-title').text()).to.eq('No card actions');
    expect(w.find('.con-cardactions__filters').exists(), 'no filter rails over nothing to filter').to.eq(false);
    expect(w.find('.con-cardactions__head-stats').exists(), 'no counters of zero').to.eq(false);
    expect(w.find('.con-cardactions__empty-filters').exists(), 'no recap of filters that emptied nothing').to.eq(false);
    expect((consolePanelUi.byOwner.cardActions ?? []).map((c) => `${c.control}:${c.label}`), 'the bar offers the one verb that does something')
      .to.deep.eq(['back:Close']);
    w.unmount();
  });

  it('…and so it stays whatever the stored filter says (a filter kept from a richer table explains nothing here)', async () => {
    consoleCardActionsUi.filter = {...defaultCardActionsFilter(), activation: 'activated'};
    const w = factory(false);
    await w.vm.$nextTick();
    await w.vm.$nextTick();
    expect(w.find('.con-cardactions__empty-title').text()).to.eq('No card actions');
    expect(w.find('.con-cardactions__empty-filters').exists()).to.eq(false);
    expect(w.find('.con-cardactions__filters').exists()).to.eq(false);
    w.unmount();
  });

  it('A LIST THE FILTERS EMPTIED keeps every way out: the rails, the counters, the recap, the reset and the chords', async () => {
    consoleCardActionsUi.filter = {...defaultCardActionsFilter(), activation: 'activated'};
    const w = factory(true);
    await w.vm.$nextTick();
    await w.vm.$nextTick();
    expect(w.find('.con-cardactions__empty').exists(), 'the one card is filtered out').to.eq(true);
    expect(w.find('.con-cardactions__empty-title').text()).to.eq('No actions match the filter');
    expect(w.find('.con-cardactions__filters').exists()).to.eq(true);
    expect(w.find('.con-cardactions__head-stats').exists()).to.eq(true);
    expect(w.find('.con-cardactions__empty-filters').exists()).to.eq(true);
    expect((consolePanelUi.byOwner.cardActions ?? []).map((c) => c.label)).to.deep.eq(['Reset', 'Availability', 'Activation', 'Close']);
    w.unmount();
  });

  it('a table with an action in view is the grid it was: rails, counters, no empty state', async () => {
    const w = factory(true);
    await w.vm.$nextTick();
    await w.vm.$nextTick();
    expect(w.find('.con-cardactions__empty').exists()).to.eq(false);
    expect(w.find('.con-cardactions__filters').exists()).to.eq(true);
    expect(w.find('.con-cardactions__head-stats').exists()).to.eq(true);
    w.unmount();
  });
});
