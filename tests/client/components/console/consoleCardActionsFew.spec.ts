/*
 * A FEW ACTIONS ARE NO CORNER OF AN EMPTY GRID (`fewActions`, 2027-01-02 — the first whole game looked at on the true 4K page): a table with one to three
 * actions, each of a source of its own, stands in ONE column at the couch's size, and either axis of the cross walks it. A source with variants, a longer
 * table and every other profile keep the grid of two.
 */
import {mount} from '@vue/test-utils';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import ConsoleCardActions from '@/client/components/console/ConsoleCardActions.vue';
import {consoleCardActionsUi, defaultCardActionsFilter, fewActions} from '@/client/console/consoleCardActions';
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import {PartyName} from '@/common/turmoil/PartyName';
import {ParliamentModel} from '@/common/models/ParliamentModel';

const GlyphStub = {name: 'GamepadGlyph', props: ['control'], template: '<i class="glyph-stub" />'};
const CARD = 'Tardigrades'; // (one action, no variant)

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

describe('ConsoleCardActions — a few actions', () => {
  const profile = consoleLayoutState.profile;
  beforeEach(() => {
    consoleCardActionsUi.filter = defaultCardActionsFilter();
    consoleCardActionsUi.confirmOpen = false;
  });
  afterEach(() => {
    consoleLayoutState.profile = profile;
    consoleCardActionsUi.filter = defaultCardActionsFilter();
  });

  it('one to three actions, each of its own source, are a few — a variant or a fourth is a grid', () => {
    expect([[1, 1], [3, 3]].map(([tiles, sources]) => fewActions(tiles, sources))).to.deep.eq([true, true]);
    expect([[0, 0], [2, 1], [3, 2], [4, 4]].map(([tiles, sources]) => fewActions(tiles, sources))).to.deep.eq([false, false, false, false]);
  });

  it('on the couch a card and a party stand in one column, walked sideways as well as down — a desk keeps its grid', async () => {
    for (const [name, few] of [['tv', true], ['standard', false]] as const) {
      consoleLayoutState.profile = name;
      const w = factory(true, true);
      await w.vm.$nextTick();
      await w.vm.$nextTick();
      expect(w.findAll('.con-cardactions__group'), `${name}: the premise`).to.have.length(2);
      expect(w.find('.con-cardactions__list').classes().includes('con-cardactions__list--few'), name).to.eq(few);
      const focused = (): string => w.find('.con-cardactions__tile--focused').text();
      const first = focused();
      (w.vm as unknown as {handleIntent(intent: {kind: 'nav', dir: string}): void}).handleIntent({kind: 'nav', dir: 'right'});
      await w.vm.$nextTick();
      expect(focused(), `${name}: a sideways press reaches the second`).to.not.eq(first);
      w.unmount();
    }
  });
});
