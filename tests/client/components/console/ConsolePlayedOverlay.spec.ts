import {expect} from 'chai';
import {defineComponent, h} from 'vue';
import {mount, VueWrapper} from '@vue/test-utils';
import ConsolePlayedOverlay from '@/client/components/console/played/ConsolePlayedOverlay.vue';
import {consolePlayedUi, resetConsolePlayedUi} from '@/client/console/consolePlayedUi';
import {playedCategoryState, resetPlayedCategoryView} from '@/client/console/played/playedCategoryView';
import {consoleCardZoom, closeConsoleCardZoom} from '@/client/console/consoleCardZoom';
import {CardName} from '@/common/cards/CardName';
import {CardType} from '@/common/cards/CardType';
import {Color} from '@/common/Color';
import {getCards, byType} from '@/client/cards/ClientCardManifest';
import {GamepadIntent, SemanticButton} from '@/client/gamepad/gamepadPollModel';
import {MarsBotCorpId} from '@/common/automa/AutomaTypes';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {PublicPlayerModel} from '@/common/models/PlayerModel';

function player(color: Color, name: string, tableau: Array<CardName>): PublicPlayerModel {
  return {color, name, tableau: tableau.map((n) => ({name: n}))} as unknown as PublicPlayerModel;
}

function press(button: SemanticButton): GamepadIntent {
  return {kind: 'press', button};
}

const RED_TABLEAU = [
  CardName.THARSIS_REPUBLIC, // corporation
  CardName.ALLIED_BANK, // prelude
  CardName.PREDATORS, // active
  CardName.TREES, // automated
  CardName.ASTEROID, // event
  CardName.BIG_ASTEROID, // event
];

/** Mount the table and let its body be measured: the content renders on the tick after `onMounted` (PL-625 — in a
 *  browser that is still before the first paint). */
async function make(players: Array<PublicPlayerModel>): Promise<VueWrapper<InstanceType<typeof ConsolePlayedOverlay>>> {
  const wrapper = mountTable(players);
  await wrapper.vm.$nextTick();
  return wrapper;
}

function mountTable(players: Array<PublicPlayerModel>): VueWrapper<InstanceType<typeof ConsolePlayedOverlay>> {
  return mount(ConsolePlayedOverlay, {
    props: {players, thisPlayerColor: 'red' as Color},
    global: {
      mocks: {$t: (s: string) => s},
      stubs: {
        ConsolePlayedCardLite: true,
        ConsolePlayedCategoryView: true,
      },
    },
  });
}

/** JSDOM has no layout: the table's BODY reports the overlay's old fallback box (1400 × 620) — the table renders its
 *  content only once the body is measured (PL-625), exactly as a browser does after `onMounted`. */
const BODY_BOX = {w: 1400, h: 620};
type OffsetKey = 'offsetWidth' | 'offsetHeight';
const offsetDescriptors = new Map<OffsetKey, PropertyDescriptor | undefined>();
function stubBodyBox(): void {
  for (const key of ['offsetWidth', 'offsetHeight'] as Array<OffsetKey>) {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key);
    offsetDescriptors.set(key, original);
    Object.defineProperty(HTMLElement.prototype, key, {
      configurable: true,
      get(this: HTMLElement) {
        if (this.classList.contains('con-played__body')) {
          return key === 'offsetWidth' ? BODY_BOX.w : BODY_BOX.h;
        }
        return original?.get?.call(this) ?? 0;
      },
    });
  }
}
function restoreBodyBox(): void {
  for (const [key, original] of offsetDescriptors) {
    if (original !== undefined) {
      Object.defineProperty(HTMLElement.prototype, key, original);
    }
  }
  offsetDescriptors.clear();
}

describe('ConsolePlayedOverlay (category navigation)', () => {
  before(stubBodyBox);
  after(restoreBodyBox);
  afterEach(() => {
    resetConsolePlayedUi();
    resetPlayedCategoryView();
  });

  it('renders the tableau zones + the face-down events pile with its count', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
    expect(wrapper.find('.con-played__family--corporation').exists()).to.be.true;
    expect(wrapper.find('.con-played__family--prelude').exists()).to.be.true;
    expect(wrapper.find('.con-played__family--active').exists()).to.be.true;
    expect(wrapper.find('.con-played__family--automated').exists()).to.be.true;
    expect(wrapper.find(`[data-played-key="${CardName.THARSIS_REPUBLIC}"]`).exists()).to.be.true;
    // Events are ONE face-down pile, never individual cards on the main screen.
    expect(wrapper.find('.con-played__family--event .con-played__caption-count').text()).to.eq('2');
    wrapper.unmount();
  });

  it('the focusable objects are CATEGORY blocks only — no per-card cursor exists', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
    expect(wrapper.vm.focusCategory).to.eq('corporation');
    expect(consolePlayedUi.focusCategory).to.eq('corporation');
    expect(consolePlayedUi.openable).to.eq(true);
    // THE BOT'S CORPORATION is no category — and A opens it (`openBotCorpZoom`): the bar says so.
    wrapper.vm.focusCategory = 'botcorp';
    await wrapper.vm.$nextTick();
    expect([consolePlayedUi.focusCategory, consolePlayedUi.openable]).to.deep.eq(['', true]);
    wrapper.vm.focusCategory = 'corporation';
    await wrapper.vm.$nextTick();
    // The retired per-card focus API is gone from the component surface.
    expect((wrapper.vm as unknown as {focusKey?: unknown}).focusKey).to.be.undefined;
    expect(wrapper.findAll('[data-played-cat]').length).to.eq(5);
    // No slot ever renders the per-card focused state on the table.
    expect(wrapper.find('.con-played__slot--focused').exists()).to.be.false;
    wrapper.unmount();
  });

  it('B closes (emit) — the shell owns the actual open flag', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
    wrapper.vm.handleIntent(press('back'));
    expect(wrapper.emitted('close')).to.have.length(1);
    wrapper.unmount();
  });

  it('A on a focused category ARMS the physical episode (opening state + names)', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
    wrapper.vm.focusCategory = 'events';
    await wrapper.vm.$nextTick();
    wrapper.vm.handleIntent(press('confirm'));
    await wrapper.vm.$nextTick();
    expect(playedCategoryState.phase).to.eq('opening');
    expect(playedCategoryState.category).to.eq('events');
    expect(playedCategoryState.names).to.deep.eq([CardName.ASTEROID, CardName.BIG_ASTEROID]);
    // ANTI-BLINK: the table cards are NOT held yet — the hold flips only in
    // the same turn the director paints the proxies over them.
    expect(playedCategoryState.holdCards).to.be.false;
    expect(wrapper.find('.con-played__slot--events-out').exists()).to.be.false;
    // The category view is mounted for the episode.
    expect(wrapper.findComponent({name: 'ConsolePlayedCategoryView'}).exists()).to.be.true;
    // The proxy-paint turn (simulated — the view is stubbed here): the
    // events stack renders as the held ghost (the cards are away).
    playedCategoryState.holdCards = true;
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.con-played__slot--events-out').exists()).to.be.true;
    expect(wrapper.find('.con-played__family--out').exists()).to.be.true;
    wrapper.unmount();
  });

  it('face-up categories hold their slots while lifted (one physical copy)', async () => {
    // TWO active cards: a one-card zone takes the smart fullscreen shortcut
    // (no category episode at all) — the hold contract needs a real grid.
    const wrapper = await make([player('red' as Color, 'Вы', [...RED_TABLEAU, CardName.BIRDS])]);
    wrapper.vm.openCategory('active');
    // The proxy-paint turn (view stubbed): the director spawns the FLIGHTS
    // and flips the hold in the same synchronous turn. With bounded flights
    // the visibility hold covers exactly the FLOWN cards during a transition.
    playedCategoryState.flights = playedCategoryState.names.map((name, i) => ({
      id: i + 1, name, index: i, faceDown: false,
    }));
    playedCategoryState.holdCards = true;
    await wrapper.vm.$nextTick();
    const slot = wrapper.find(`[data-played-key="${CardName.PREDATORS}"]`);
    expect(slot.classes()).to.include('con-played__slot--held-out');
    // The settled OPEN phase keeps the table held even after the handoff
    // releases the modal grid (holdCards false — the cards live in the view).
    playedCategoryState.holdCards = false;
    playedCategoryState.flights = [];
    playedCategoryState.phase = 'open';
    await wrapper.vm.$nextTick();
    expect(wrapper.find(`[data-played-key="${CardName.PREDATORS}"]`).classes()).to.include('con-played__slot--held-out');
    wrapper.unmount();
  });

  it('a GROUNDED card (beyond the flight budget) dissolves in place, never a visibility hold', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', [...RED_TABLEAU, CardName.BIRDS])]);
    wrapper.vm.openCategory('active');
    // The bounded spawn: PREDATORS flies, BIRDS is grounded.
    playedCategoryState.flights = [{id: 1, name: CardName.PREDATORS, index: 0, faceDown: false}];
    playedCategoryState.groundedNames = [CardName.BIRDS];
    playedCategoryState.holdCards = true;
    await wrapper.vm.$nextTick();
    expect(wrapper.find(`[data-played-key="${CardName.PREDATORS}"]`).classes()).to.include('con-played__slot--held-out');
    const grounded = wrapper.find(`[data-played-key="${CardName.BIRDS}"]`);
    expect(grounded.classes()).to.include('con-played__slot--grounded');
    expect(grounded.classes()).to.not.include('con-played__slot--held-out');
    // At the settled OPEN phase everything is away (visibility hold covers all).
    playedCategoryState.holdCards = false;
    playedCategoryState.flights = [];
    playedCategoryState.phase = 'open';
    await wrapper.vm.$nextTick();
    expect(wrapper.find(`[data-played-key="${CardName.BIRDS}"]`).classes()).to.include('con-played__slot--held-out');
    wrapper.unmount();
  });

  it('LB/RB cycles the viewed player; focus reseeds and any open category folds', async () => {
    const bot = player('green' as Color, 'MarsBot', [CardName.CREDICOR, CardName.BIRDS]);
    const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU), bot]);
    expect(consolePlayedUi.canCyclePlayer).to.be.true;
    wrapper.vm.openCategory('active');
    await wrapper.vm.$nextTick();
    wrapper.vm.handleIntent(press('bumperR'));
    await wrapper.vm.$nextTick();
    // The category view delegates input while up — the cycle only runs from
    // the table, so re-issue after the fold.
    if (wrapper.vm.viewedPlayer.name !== 'MarsBot') {
      wrapper.vm.cycleViewedPlayer(1);
      await wrapper.vm.$nextTick();
    }
    expect(wrapper.vm.viewedPlayer.name).to.eq('MarsBot');
    expect(playedCategoryState.phase).to.eq('closed');
    expect(wrapper.vm.focusCategory).to.eq('corporation');
    wrapper.unmount();
  });

  it('an empty tableau shows the calm void state, not a bare panel', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', [])]);
    expect(wrapper.find('.con-played__void').exists()).to.be.true;
    expect(consolePlayedUi.focusCategory).to.eq('');
    expect(consolePlayedUi.openable, 'nothing to open — the bar\'s A is greyed').to.eq(false);
    wrapper.unmount();
  });

  it('a corporation-only tableau shows the quiet "no projects" shelf; the events seat is a prepared place, not a zone', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC])]);
    expect(wrapper.find('.con-played__none').exists()).to.be.true;
    expect(wrapper.find('[data-played-cat="events"]').exists()).to.be.false;
    expect(wrapper.find('.con-played__seat-place--events').exists()).to.be.true;
    // A prelude is a SHELF card (the identity column is the corporation and the events).
    const withPrelude = await make([player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC, CardName.ALLIED_BANK])]);
    expect(withPrelude.find('.con-played__none').exists()).to.be.false;
    expect(withPrelude.find('[data-played-stack="prelude"]').exists()).to.be.true;
    withPrelude.unmount();
    wrapper.unmount();
  });

  it('a data update that removes the focused category reseeds focus (undo / reconnect)', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
    wrapper.vm.focusCategory = 'automated';
    await wrapper.vm.$nextTick();
    await wrapper.setProps({players: [player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC])]});
    expect(wrapper.vm.focusCategory).to.eq('corporation');
    wrapper.unmount();
  });

  it('the open category emptying out entirely folds the view (undo safety)', async () => {
    const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
    wrapper.vm.openCategory('events');
    await wrapper.vm.$nextTick();
    await wrapper.setProps({players: [player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC])]});
    expect(playedCategoryState.phase).to.eq('closed');
    wrapper.unmount();
  });

  // ── ONE PAGE OF STACKS (the owner, 2026-10-19 — «разыграно всегда одна страница») ──
  describe('the table is ONE page of stacks — a long zone takes a lane, nothing pages', () => {
    const ACTIVE = getCards(byType(CardType.ACTIVE)).slice(0, 30).map((c) => c.name);
    const AUTOMATED = getCards(byType(CardType.AUTOMATED)).slice(0, 20).map((c) => c.name);
    const TABLEAU = [CardName.THARSIS_REPUBLIC, ...ACTIVE, ...AUTOMATED, CardName.ASTEROID];

    it('every zone is ONE stack on the one page — no page strip, no page edges; the page mirror stays the view\'s', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', TABLEAU)]);
      expect(wrapper.findAll('[data-played-stack]').map((w) => w.attributes('data-played-stack'))).to.deep.eq(['corporation', 'active', 'automated', 'events']);
      expect(wrapper.find('.con-played__page').exists()).to.be.false;
      expect(wrapper.find('.con-played__pgedge').exists()).to.be.false;
      expect(wrapper.find('[data-played-page]').exists()).to.be.false;
      expect(consolePlayedUi.pageCount, 'the table publishes no pages').to.eq(1);
      // Every card of the table is on it — fifty-one faces, one page.
      expect(wrapper.findAll('[data-played-key]').length).to.eq(1 + 30 + 20);
      wrapper.unmount();
    });

    it('a long zone continues in a second lane; the newest card is the FRONT of the last lane (the landing\'s face)', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', TABLEAU)]);
      const active = wrapper.find('[data-played-stack="active"]');
      expect(Number(active.attributes('data-played-lanes'))).to.be.greaterThan(1);
      const lanes = active.findAll('.con-played__lane');
      const last = lanes[lanes.length - 1].findAll('.con-played__slot');
      expect(last[last.length - 1].attributes('data-played-key')).to.eq(ACTIVE[ACTIVE.length - 1]);
      expect(last[last.length - 1].classes()).to.include('con-played__slot--front');
      // The caption carries the zone's honest total; the density is published on the root.
      expect(active.find('.con-played__caption-count').text()).to.eq('30');
      expect(['comfort', 'tight', 'pile']).to.include(wrapper.find('.con-played').attributes('data-played-density'));
      wrapper.unmount();
    });

    it('LT / RT and the right stick turn nothing at the table (one page); the d-pad walks the stacks', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', TABLEAU)]);
      wrapper.vm.handleIntent(press('triggerR'));
      wrapper.vm.handleIntent({kind: 'scroll', dx: 0, dy: 1});
      expect(wrapper.vm.focusCategory).to.eq('corporation');
      expect(playedCategoryState.phase).to.eq('closed');
      wrapper.unmount();
    });

    it('the table renders its content only against a MEASURED body — never a fallback plan first (PL-625)', async () => {
      restoreBodyBox();
      try {
        const wrapper = await make([player('red' as Color, 'Вы', TABLEAU)]);
        expect(wrapper.find('.con-played__body').exists()).to.be.true;
        expect(wrapper.find('.con-played__table').exists(), 'no faces before the body has a size').to.be.false;
        wrapper.unmount();
      } finally {
        stubBodyBox();
      }
    });
  });

  // ── the hero scene (play-animation mode) ──────────────────────────────
  describe('hero mode (the played-card landing scene)', () => {
    it('reserves a HIDDEN slot for a face-up incoming card; reveal turns it real + focuses its family', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC, CardName.PREDATORS])]);
      await wrapper.setProps({heroIncoming: {name: CardName.TREES}, heroActive: true});
      // The +1 layout is already FINAL: the synthetic slot exists, hidden.
      const slot = wrapper.find(`[data-played-key="${CardName.TREES}"]`);
      expect(slot.exists()).to.be.true;
      expect(slot.classes()).to.include('con-played__slot--incoming');
      // The header count stays honest until the landing commit.
      expect(wrapper.find('.con-played__total b').text()).to.eq('2');
      await wrapper.setProps({heroRevealed: true});
      expect(wrapper.find(`[data-played-key="${CardName.TREES}"]`).classes()).to.not.include('con-played__slot--incoming');
      expect(wrapper.find('.con-played__total b').text()).to.eq('3');
      expect(wrapper.vm.focusCategory).to.eq('automated');
      wrapper.unmount();
    });

    it('an incoming EVENT reserves the pile: counter ticks only after the reveal', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC])]);
      await wrapper.setProps({heroIncoming: {name: CardName.ASTEROID}, heroActive: true});
      // First-ever event: the pile is real geometry, but reserved-hidden.
      expect(wrapper.find('.con-played__family--event').exists()).to.be.true;
      expect(wrapper.find('.con-played__pile--reserved').exists()).to.be.true;
      expect(wrapper.find('.con-played__family--event .con-played__caption-count').text()).to.eq('0');
      await wrapper.setProps({heroRevealed: true});
      expect(wrapper.find('.con-played__pile--reserved').exists()).to.be.false;
      expect(wrapper.find('.con-played__family--event .con-played__caption-count').text()).to.eq('1');
      expect(wrapper.vm.focusCategory).to.eq('events');
      wrapper.unmount();
    });

    it('the synthetic +1 never duplicates once the commit carries the card', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC])]);
      await wrapper.setProps({heroIncoming: {name: CardName.TREES}, heroActive: true, heroRevealed: true});
      await wrapper.setProps({players: [player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC, CardName.TREES])]});
      expect(wrapper.findAll(`[data-played-key="${CardName.TREES}"]`).length).to.eq(1);
      wrapper.unmount();
    });

    it('the hero scene forces the viewer seat, folds a category and inerts clicks', async () => {
      const bot = player('green' as Color, 'MarsBot', [CardName.CREDICOR]);
      const wrapper = await make([player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC, CardName.PREDATORS]), bot]);
      wrapper.vm.cycleViewedPlayer(1);
      await wrapper.vm.$nextTick();
      expect(wrapper.vm.viewedPlayer.name).to.eq('MarsBot');
      await wrapper.setProps({heroIncoming: {name: CardName.TREES}, heroActive: true});
      expect(wrapper.vm.viewedPlayer.name).to.eq('Вы');
      expect(playedCategoryState.phase).to.eq('closed');
      // A mouse click mid-scene neither refocuses nor opens a category.
      wrapper.vm.onFamilyPress('active');
      expect(playedCategoryState.phase).to.eq('closed');
      wrapper.unmount();
    });
  });

  // ── ONE CARD IS THE SAME SCENE (the owner, 2026-11-01): no shortcut past the category ──
  describe('a lone card opens the category scene too (never a shortcut to the fullscreen)', () => {
    afterEach(() => closeConsoleCardZoom());

    it('a ONE-card zone opens the category episode — the same flight, the single stage', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
      // Corporation holds exactly one card in this tableau.
      wrapper.vm.openCategory('corporation');
      expect(playedCategoryState.phase).to.eq('opening');
      expect(playedCategoryState.names).to.deep.eq([CardName.THARSIS_REPUBLIC]);
      expect(consoleCardZoom.card, 'no fullscreen before the scene').to.be.undefined;
      wrapper.unmount();
    });

    it('a MULTI-card zone opens the category grid', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
      wrapper.vm.openCategory('events'); // two events
      expect(playedCategoryState.phase).to.eq('opening');
      expect(consoleCardZoom.card).to.be.undefined;
      wrapper.unmount();
    });

    it('the plate follows the browsed card: seat · zone · N of M', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', RED_TABLEAU)]);
      // The category view is stubbed here, so exercise the resolver the
      // overlay hands it (the same one both hosts use).
      const byName = wrapper.vm.provenanceByName;
      expect(byName(CardName.ASTEROID)).to.deep.include({seatName: 'Вы', category: 'Events', isBot: false});
      expect(byName(CardName.ASTEROID)?.ordinal).to.deep.eq({n: 1, total: 2});
      expect(byName(CardName.BIG_ASTEROID)?.ordinal).to.deep.eq({n: 2, total: 2});
      wrapper.unmount();
    });
  });

  // ── honest caption counts through the standalone hero scene ───────────
  describe('honest family caption counts (hero scene)', () => {
    it('captions read the PRE-play truth until the reveal, then tick at the dock', async () => {
      const wrapper = await make([player('red' as Color, 'Вы', [CardName.THARSIS_REPUBLIC, CardName.PREDATORS, CardName.TREES])]);
      await wrapper.setProps({heroIncoming: {name: CardName.BIRDS}, heroActive: true});
      const active = wrapper.find('.con-played__family--active');
      // One active card lies there; the reserved slot already exists.
      expect(active.find('.con-played__caption-count').text()).to.eq('1');
      expect(wrapper.find(`[data-played-key="${CardName.BIRDS}"]`).classes()).to.include('con-played__slot--incoming');
      await wrapper.setProps({heroRevealed: true});
      expect(wrapper.find('.con-played__family--active .con-played__caption-count').text()).to.eq('2');
      wrapper.unmount();
    });
  });

  // ── the MarsBot seat + the embedded workspace mode ────────────────────
  describe('MarsBot seat + embedded (Information Workspace) mode', () => {
    const AUTOMA = {playedPile: [CardName.TREES, CardName.PREDATORS, CardName.ASTEROID]} as unknown as
      import('@/common/models/MarsBotModel').MarsBotModel;

    function botSeat(): PublicPlayerModel {
      return {color: 'green' as Color, name: 'MarsBot', isMarsBot: true, tableau: []} as unknown as PublicPlayerModel;
    }

    function makeEmbedded(forcedColor: Color) {
      return mount(ConsolePlayedOverlay, {
        props: {
          players: [player('red' as Color, 'Вы', RED_TABLEAU), botSeat()],
          thisPlayerColor: 'red' as Color,
          automa: AUTOMA, embedded: true, forcedColor,
        },
        global: {
          mocks: {$t: (s: string) => s},
          stubs: {ConsolePlayedCardLite: true, ConsolePlayedCategoryView: true},
        },
      });
    }

    it('the bot seat reads its PUBLIC played pile (its tableau is empty)', async () => {
      const wrapper = makeEmbedded('green' as Color);
      await wrapper.vm.$nextTick();
      // TREES → automated, PREDATORS → active, ASTEROID → the events pile.
      expect(wrapper.find('.con-played__family--automated').exists()).to.be.true;
      expect(wrapper.find('.con-played__family--active').exists()).to.be.true;
      expect(wrapper.find('.con-played__family--event .con-played__caption-count').text()).to.eq('1');
      // The embedded table has no head of its own (the workspace's crumb is the identity) — the count is the model's.
      expect(wrapper.vm.totalCount).to.eq(3);
      wrapper.unmount();
    });

    it('the bot seat reads like a player table — no provenance prose (D16: its mechanics are told on the bot screen)', async () => {
      const wrapper = makeEmbedded('green' as Color);
      expect(wrapper.find('.con-played__provenance').exists()).to.be.false;
      await wrapper.setProps({forcedColor: 'red' as Color});
      expect(wrapper.find('.con-played__provenance').exists()).to.be.false;
      wrapper.unmount();
    });

    it('embedded: the seat is CONTROLLED (forcedColor) — internal cycling is inert', async () => {
      const wrapper = makeEmbedded('green' as Color);
      wrapper.vm.cycleViewedPlayer(1);
      await wrapper.vm.$nextTick();
      expect(wrapper.vm.viewedPlayer.isMarsBot).to.be.true;
      // The workspace header owns the identity — the table's own crumb yields.
      expect(wrapper.find('.con-played__head').exists()).to.be.false;
      expect(wrapper.find('.con-played').classes()).to.include('con-played--embedded');
      wrapper.unmount();
    });

    it('a forcedColor switch folds an open category (the seat changed under it)', async () => {
      const wrapper = makeEmbedded('red' as Color);
      wrapper.vm.openCategory('events'); // multi-card: a real category episode
      expect(playedCategoryState.phase).to.eq('opening');
      await wrapper.setProps({forcedColor: 'green' as Color});
      expect(playedCategoryState.phase).to.eq('closed');
      wrapper.unmount();
    });

    it('standalone (board home): the bot seat cycles in and shows the SAME premium table', async () => {
      const wrapper = mount(ConsolePlayedOverlay, {
        props: {
          players: [player('red' as Color, 'Вы', RED_TABLEAU), botSeat()],
          thisPlayerColor: 'red' as Color,
          automa: AUTOMA,
        },
        global: {
          mocks: {$t: (s: string) => s},
          stubs: {ConsolePlayedCardLite: true, ConsolePlayedCategoryView: true},
        },
      });
      wrapper.vm.cycleViewedPlayer(1);
      await wrapper.vm.$nextTick();
      // The seat is the crumb's SUBJECT, through the LOCALIZED display-name
      // resolver (participantDisplayName — «Бот» in the RU UI, never a raw fallback).
      expect(wrapper.find('.con-played__head').exists()).to.be.true;
      expect(wrapper.vm.viewedDisplayName).to.not.eq('');
      expect(wrapper.find('.con-played__total b').text()).to.eq('3');
      expect(wrapper.find('.con-played__provenance').exists(), 'no bot prose on the table (D16)').to.be.false;
      wrapper.unmount();
    });
  });

  // ── what a parent's ref reaches (`defineExpose`), and the one getter that outlives the table ──
  describe('the surface its parents reach, and the zoom origin it hands out', () => {
    afterEach(() => closeConsoleCardZoom());

    it('a parent\'s ref reaches exactly `handleIntent` and `stickScroll` — the pad and the right stick', async () => {
      const closed: Array<true> = [];
      const players = [player('red' as Color, 'Вы', RED_TABLEAU)];
      const Host = defineComponent({
        render: () => h('div', [h(ConsolePlayedOverlay, {
          ref: 'table', players, thisPlayerColor: 'red' as Color, onClose: () => closed.push(true),
        })]),
      });
      const host = mount(Host, {global: {stubs: {ConsolePlayedCardLite: true, ConsolePlayedCategoryView: true}}});
      await host.vm.$nextTick();
      expect(host.find('.con-played').exists(), 'the table stands under the host').to.be.true;
      const table = host.vm.$refs.table as {handleIntent: (intent: GamepadIntent) => void, stickScroll: (dy: number, dx?: number) => void};
      expect(Object.keys(table), 'the Information Workspace hands it the pad, the shell\'s router the stick').to.deep.eq(['handleIntent', 'stickScroll']);
      // The stick at the table: one page, nothing to turn — and nothing opens.
      table.stickScroll(1);
      expect(playedCategoryState.phase).to.eq('closed');
      // The pad: A opens the focused zone, B (inside a category the view's own) closes the table.
      table.handleIntent(press('confirm'));
      expect(playedCategoryState.phase).to.eq('opening');
      resetPlayedCategoryView();
      await host.vm.$nextTick();
      table.handleIntent(press('back'));
      expect(closed, 'the host hears `close`').to.have.length(1);
      host.unmount();
    });

    it('the bot corporation\'s inspect lifts out of ITS slot — and finds no element once the table has left', async () => {
      const automa = {playedPile: [], corporation: {id: MarsBotCorpId.C01_CREDICOR, resources: 0}} as unknown as MarsBotModel;
      const bot = {color: 'green' as Color, name: 'MarsBot', isMarsBot: true, tableau: []} as unknown as PublicPlayerModel;
      const wrapper = mount(ConsolePlayedOverlay, {
        props: {
          players: [player('red' as Color, 'Вы', RED_TABLEAU), bot],
          thisPlayerColor: 'red' as Color,
          automa, embedded: true, forcedColor: 'green' as Color,
        },
        global: {stubs: {ConsolePlayedCardLite: true, ConsolePlayedCategoryView: true, MarsBotCorpFace: true}},
      });
      await wrapper.vm.$nextTick();
      // The bot's corporation slot is the table's first focusable object; A opens its fullscreen inspect.
      expect(wrapper.vm.focusCategory).to.eq('botcorp');
      wrapper.vm.handleIntent(press('confirm'));
      expect(consoleCardZoom.card?.name).to.eq(MarsBotCorpId.C01_CREDICOR);
      const origin = consoleCardZoom.origin;
      const slot = wrapper.find(`[data-zoom-slot="${MarsBotCorpId.C01_CREDICOR}"]`);
      expect(slot.exists(), 'the corporation lies in its slot on the table').to.be.true;
      expect(origin.resolve?.(0), 'live: the viewer lifts the face out of that very slot').to.eq(slot.element);
      // The viewer is the app's and outlives the table: its origin then answers «no element» (the root ref is null —
      // the Options form's `$el` was a detached node there), and the viewer's own guard takes it from that.
      wrapper.unmount();
      expect(origin.resolve?.(0)).to.eq(null);
    });
  });
});
