/*
 * NOTHING TO FILTER IS NOT A FILTERED-OUT LIST — «Действия карт» with no action card on the table
 * (`ConsoleCardActions.vue` · `consoleActionFlow.browseCommandRun`).
 *
 * A player with no card that has an action opened the workspace onto two filter rails of zeros, two counters of zero,
 * a filter recap that named no cause, and a bar of a reset and two filter chords — three verbs that could change
 * nothing (the gallery's 4K frame, 2026-12-05). With nothing on the table to filter the header carries its title
 * alone, the empty state is one sentence, and the bar offers «Close». A list that the FILTERS emptied keeps all of it:
 * the rails, the counters, the recap and the chords are the way out.
 *
 * AN ACTION OF THE PARLIAMENT IS A SOURCE OF THIS GRID. «Nothing to filter» first counted the CARDS alone: a seat with
 * a party's action and no card with one had its tile on screen under a bar that offered only «Close», with no rails
 * to filter it by. The table is empty when it holds no source at all.
 */
import {mount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import ConsoleCardActions from '@/client/components/console/ConsoleCardActions.vue';
import {consoleCardActionsUi, defaultCardActionsFilter} from '@/client/console/consoleCardActions';
import {consolePanelUi} from '@/client/console/consolePanelUi';
import {PartyName} from '@/common/turmoil/PartyName';
import {ParliamentModel} from '@/common/models/ParliamentModel';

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

/** A Parliament in which the viewer holds the Industrialists' action by delegates (the server's verdict: usable). */
function parliament(): ParliamentModel {
  return {
    slots: [],
    rulingParty: PartyName.GREENS,
    popularSupport: {},
    players: [{
      color: 'blue', participates: true, lobby: true, reserve: 5, onResolutions: 0, chairman: false, agenda: 0, influence: 0,
      access: [
        {party: PartyName.INDUSTRIALISTS, ruling: false, delegates: 2, byDelegates: true, granted: [], hasEffect: true, satisfiesRequirement: true},
      ],
      partyActionUses: {}, resolutionActionUses: 0,
    }],
    deckSize: 5, discardSize: 0, neutralSupply: 10, botMode: 'none',
    viewer: {
      vote: {available: true, reason: '', source: 'lobby', cost: 0, projections: []},
      partyActions: [{id: 'industrialists-shift', party: PartyName.INDUSTRIALISTS, hasAccess: true, usesLeft: 1, usesPerGeneration: 1, available: true, reason: '', preview: []}],
    },
  } as unknown as ParliamentModel;
}

function factory(withCard: boolean, withParliament = false) {
  const view = playerView(withCard);
  if (withParliament) {
    view.game.parliament = parliament();
  }
  return mount(ConsoleCardActions, {
    ...globalConfig,
    global: {...globalConfig.global, stubs: {'GamepadGlyph': GlyphStub}},
    props: {playerView: view},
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
    expect((consolePanelUi.byOwner.cardActions ?? []).map((c) => c.label)).to.deep.eq(['Reset filter', 'Availability', 'Activation', 'Close']);
    w.unmount();
  });

  it('AN ACTION OF THE PARLIAMENT IS A SOURCE: no card with an action, an action of a party — the grid, its rails and its counters stand', async () => {
    const w = factory(false, true);
    await w.vm.$nextTick();
    await w.vm.$nextTick();
    expect(w.find('.con-cardactions__empty').exists(), 'the tile of the party is in the grid — not an empty table').to.eq(false);
    expect(w.find('.con-cardactions__filters').exists(), 'the rails the tile is filtered by').to.eq(true);
    expect(w.find('.con-cardactions__head-stats').exists(), 'the counters that count it').to.eq(true);
    expect((consolePanelUi.byOwner.cardActions ?? []).map((c) => `${c.control}:${c.label}`), 'the bar of the grid, never «Close» alone')
      .to.not.deep.eq(['back:Close']);
    w.unmount();
  });

  it('…and when the FILTERS hide that one tile, the list is a filtered-out one: the recap and every way out', async () => {
    consoleCardActionsUi.filter = {...defaultCardActionsFilter(), activation: 'activated'};
    const w = factory(false, true);
    await w.vm.$nextTick();
    await w.vm.$nextTick();
    expect(w.find('.con-cardactions__empty').exists(), 'the one tile is filtered out').to.eq(true);
    expect(w.find('.con-cardactions__empty-title').text()).to.eq('No actions match the filter');
    expect(w.find('.con-cardactions__filters').exists()).to.eq(true);
    expect(w.find('.con-cardactions__empty-filters').exists()).to.eq(true);
    expect((consolePanelUi.byOwner.cardActions ?? []).map((c) => c.label)).to.deep.eq(['Reset filter', 'Availability', 'Activation', 'Close']);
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
