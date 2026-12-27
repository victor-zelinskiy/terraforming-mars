/*
 * WHERE THE OVERVIEW OFFERS «A DETAILS», A CURSOR SAYS WHAT OF (FREEZE ZERO, stage 9 — `supervisor/cursorWitness.ts`).
 *
 * The timeline's cursor is a guide with a ring on every line, and neither carried a word the witness knows: a player who came to that tab
 * from another was told of as one whose cursor was lost (the pilot's game 600321). Held for every tab, on the real panes.
 */
import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {defineComponent, h, nextTick} from 'vue';
import {globalConfig} from '../getLocalVue';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {ViewModel} from '@/common/models/PlayerModel';
import {buildEndgameModel, EndgamePlayerInput} from '@/client/components/endgame/endgameModel';
import {buildConsoleEndgameVm} from '@/client/console/endgame/consoleEndgameModel';
import {consoleOverviewExtrasFromView, OVERVIEW_TAB_ORDER} from '@/client/console/endgame/consoleOverviewModel';
import {consoleOverviewUi, resetConsoleOverview} from '@/client/console/endgame/consoleOverviewState';
import {readCursors} from '@/client/console/supervisor/cursorWitness';
import ConsoleEndgameOverview from '@/client/components/console/ConsoleEndgameOverview.vue';

function seat(color: Color, name: string, rating: number): EndgamePlayerInput {
  return {
    color, name, corporations: [], megacredits: 0, vpByGeneration: [rating - 12, rating - 5, rating + 2], globalSteps: {},
    breakdown: {
      terraformRating: rating, terraformRatingBreakdown: {base: rating, temperature: 0, oxygen: 0, oceans: 0, venus: 0, cards: 0},
      milestones: 0, awards: 0, greenery: 0, city: 0, escapeVelocity: 0, moonHabitats: 0, moonMines: 0, moonRoads: 0, planetaryTracks: 0, deltaProject: 0,
      victoryPoints: 2, total: rating + 2, detailsCards: [{cardName: CardName.FISH, victoryPoint: 2, kind: 'resource'}], detailsMilestones: [], detailsAwards: [],
      detailsPlanetaryTracks: [], negativeVP: 0,
    },
  };
}

describe('the overview of a finished game: a cursor on every tab that offers «A Details»', () => {
  let unmount: (() => void) | undefined;
  /** The chart draws nothing before it is measured, and jsdom measures nothing. */
  const box = {clientWidth: 400, clientHeight: 200} as const;
  const own = new Map<string, PropertyDescriptor | undefined>();

  beforeEach(() => {
    resetConsoleOverview();
    for (const [name, value] of Object.entries(box)) {
      own.set(name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
      Object.defineProperty(HTMLElement.prototype, name, {configurable: true, get: () => value});
    }
  });
  afterEach(() => {
    unmount?.();
    unmount = undefined;
    resetConsoleOverview();
    for (const [name, was] of own) {
      if (was === undefined) {
        Reflect.deleteProperty(HTMLElement.prototype, name);
      } else {
        Object.defineProperty(HTMLElement.prototype, name, was);
      }
    }
    own.clear();
  });

  it('every such tab carries one', async () => {
    const inputs = [seat('red', 'Ada', 31), seat('blue', 'Ben', 24)];
    const model = buildEndgameModel(inputs, {hasMoon: false, hasPathfinders: false, hasVenus: false, generation: 3});
    const egVm = buildConsoleEndgameVm(model, inputs.map((p) => p.color), {botColors: []});
    const playerView = {game: {gameOptions: {expansions: {}}, globalsPerGeneration: []}, players: []} as unknown as ViewModel;
    expect(consoleOverviewExtrasFromView(playerView), 'the premise: a table the overview can read').to.not.eq(undefined);
    const Host = defineComponent({render: () => h('div', [h(ConsoleEndgameOverview, {playerView, model, egVm})])});
    const wrapper = mount(Host, {...globalConfig, attachTo: document.body});
    unmount = () => wrapper.unmount();

    const said: Record<string, number> = {};
    for (const tab of OVERVIEW_TAB_ORDER) {
      consoleOverviewUi.tab = tab;
      await nextTick();
      await nextTick();
      if (consoleOverviewUi.primaryAvailable) {
        said[tab] = readCursors(wrapper.element as Element).marked;
      }
    }
    expect(Object.keys(said), 'the premise: tabs that offer A').to.include.members(['score', 'timeline', 'cards']);
    expect(Object.entries(said).filter(([, marked]) => marked === 0).map(([tab]) => tab), `tabs whose A acts on something nothing marks — ${JSON.stringify(said)}`)
      .to.deep.equal([]);
  });
});
