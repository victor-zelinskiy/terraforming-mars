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
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {buildEndgameModel, EndgamePlayerInput} from '@/client/components/endgame/endgameModel';
import {buildConsoleEndgameVm} from '@/client/console/endgame/consoleEndgameModel';
import {OVERVIEW_TAB_ORDER} from '@/client/console/endgame/consoleOverviewModel';
import {consoleOverviewUi, resetConsoleOverview} from '@/client/console/endgame/consoleOverviewState';
import {monkeyRng} from '../../bottle/monkeyWalk';
import {readCursors} from '@/client/console/supervisor/cursorWitness';
import ConsoleEndgameOverview from '@/client/components/console/ConsoleEndgameOverview.vue';

function seat(color: Color, name: string, rating: number, cards = 1): EndgamePlayerInput {
  return {
    color, name, corporations: [], megacredits: 0, vpByGeneration: [rating - 12, rating - 5, rating + 2], globalSteps: {},
    breakdown: {
      terraformRating: rating, terraformRatingBreakdown: {base: rating, temperature: 0, oxygen: 0, oceans: 0, venus: 0, cards: 0},
      milestones: 0, awards: 0, greenery: 0, city: 0, escapeVelocity: 0, moonHabitats: 0, moonMines: 0, moonRoads: 0, planetaryTracks: 0, deltaProject: 0,
      victoryPoints: 2, total: rating + 2, detailsCards: Array.from({length: cards}, () => ({cardName: CardName.FISH, victoryPoint: 2, kind: 'resource' as const})), detailsMilestones: [], detailsAwards: [],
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

  /** The overview of a finished table, on the page. */
  function stand(inputs: Array<EndgamePlayerInput>): {el: Element, press: (intent: GamepadIntent) => void} {
    const model = buildEndgameModel(inputs, {hasMoon: false, hasPathfinders: false, hasVenus: false, generation: 3});
    const egVm = buildConsoleEndgameVm(model, inputs.map((p) => p.color), {botColors: []});
    const playerView = {game: {gameOptions: {expansions: {}}, globalsPerGeneration: []}, players: []} as unknown as ViewModel;
    const Host = defineComponent({render: () => h('div', [h(ConsoleEndgameOverview, {ref: 'overview', playerView, model, egVm})])});
    const wrapper = mount(Host, {...globalConfig, attachTo: document.body});
    unmount = () => wrapper.unmount();
    return {el: wrapper.element as Element, press: (intent) => (wrapper.vm.$refs.overview as {handleIntent(intent: GamepadIntent): void}).handleIntent(intent)};
  }

  it('every such tab carries one', async () => {
    const {el} = stand([seat('red', 'Ada', 31), seat('blue', 'Ben', 24)]);
    const said: Record<string, number> = {};
    for (const tab of OVERVIEW_TAB_ORDER) {
      consoleOverviewUi.tab = tab;
      await nextTick();
      await nextTick();
      if (consoleOverviewUi.primaryAvailable) {
        said[tab] = readCursors(el).marked;
      }
    }
    expect(Object.keys(said), 'the premise: tabs that offer A').to.include.members(['score', 'timeline', 'cards']);
    expect(Object.entries(said).filter(([, marked]) => marked === 0).map(([tab]) => tab), `tabs whose A acts on something nothing marks — ${JSON.stringify(said)}`)
      .to.deep.equal([]);
  });

  /*
   * …AND WHEREVER THE PLAYER WALKS ON THEM (the pilot's game 600321 again): the cards filtered down to a player who has none, with «A Details» still on
   * the bar because somebody else does.
   */
  it('…after any walk over them, whoever has cards and whoever has not', async function() {
    // eslint-disable-next-line no-invalid-this
    this.timeout(60_000);
    const lost = new Set<string>();
    for (const [n, cards] of [[1, 0], [0, 12], [3, 0]].entries()) {
      resetConsoleOverview();
      const {el, press} = stand([seat('red', 'Ada', 31, cards[0]), seat('blue', 'Ben', 24, cards[1]), seat('green', 'Cyd', 20, 0)]);
      const rng = monkeyRng(`overview:${n}`);
      for (const tab of OVERVIEW_TAB_ORDER) {
        consoleOverviewUi.tab = tab;
        for (let i = 0; i < 24; i++) {
          await nextTick();
          await nextTick();
          if (consoleOverviewUi.primaryAvailable && consoleOverviewUi.detail === undefined && readCursors(el).marked === 0) {
            lost.add(tab);
          }
          press({kind: 'nav', dir: (['up', 'down', 'left', 'right'] as const)[Math.floor(rng() * 4)], repeat: false});
        }
      }
      unmount?.();
      unmount = undefined;
    }
    expect([...lost], 'A offered with nothing marked').to.deep.equal([]);
  });
});
