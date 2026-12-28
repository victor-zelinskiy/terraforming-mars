/*
 * ConsoleStartScene — the GAME START WORKSPACE (the wizard of the initial cards and the deployment's ceremony), the
 * largest surface of the client. A `<script setup>` component (step A of docs/claude/vapor/RECIPES.md). The surface
 * itself — the dock flights, the materialization, the deployment's stages — is its e2e specs' subject (none of them can
 * stand in jsdom); this spec pins what a conversion could break:
 *  · it mounts in an honest minimal state with no warning — a fresh game on its corporation step (every `immediate`
 *    watcher has run by then: § 1's order, nothing read before its declaration);
 *  · the bar's verbs and the watchdog's verdict are published by the `immediate` watchers (in setup — they stand with
 *    the first render) and taken back at the unmount;
 *  · a deal that cannot fly (no proxies, nothing measurable) reveals its cards — on the scene's own owned waits;
 *  · a parent's ref reaches exactly `handleIntent` · `healStrand` · `releaseByDirector` (the shell's pad router, the
 *    start watchdog and the start director — R11);
 *  · the pad it is handed: a press mid-deal only skips the deal, the cursor walks and stops at the wall, A marks the
 *    card, RT on an incomplete step only nudges, B asks the shell to minimize; the marks outlive the surface; a
 *    yielded scene takes no press;
 *  · the page's two handles the scene keeps in `consoleStartSceneState.ts` (R25 — module state, never per instance).
 */
import {expect} from 'chai';
import {flushPromises, mount} from '@vue/test-utils';
import {defineComponent, h, nextTick, ref} from 'vue';
import {globalConfig} from '../getLocalVue';
import ConsoleStartScene from '@/client/components/console/ConsoleStartScene.vue';
import {
  observedStartQueueBox, observeStartQueueBox, releaseStartQueueBox, retireStartReactorPlace, standStartReactorPlace,
  startOffersReactorPlace,
} from '@/client/components/console/consoleStartSceneState';
import {CardName} from '@/common/cards/CardName';
import {Phase} from '@/common/Phase';
import {TileType} from '@/common/TileType';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import * as titles from '@/common/inputs/SelectInitialCards';
import {consoleStartState, foldStartActStages, releaseStartScene} from '@/client/console/consoleStartState';
import {consoleStartUi, resetConsoleStartUi} from '@/client/console/consoleStartUi';
import {resetStartTransition} from '@/client/console/startStageDirector';
import {resetCardDealMemory} from '@/client/console/cardDeal/cardDealMemory';
import {findReactorPlace, ReactorPlace, resetReactorPlaces} from '@/client/console/cardReaction/reactorPlaces';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {gsap} from 'gsap';
import {
  abortPlayedHero, detectPlayedHero, endPlayedHero, isPlayedHeroActive, playedHeroState, runPlayedHero, seedPlayedHeroRewardHold,
} from '@/client/console/played/consolePlayedHero';
import {activeAnimationHoldLabels} from '@/client/components/presentation/animationHold';
import {heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {waitTable} from '@/client/console/kernel/flowScope';
import {currentRevealEvent, reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {pushWorkspaceFrame, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {resetWorkspaceOutcome} from '@/client/console/consoleWorkspaceOutcome';
import {CardDrawRevealModel} from '@/common/models/CardDrawRevealModel';
import {ActionPreview} from '@/common/models/ActionPreviewModel';
import {startShelfFaceSelector} from '../../../e2e/startShelfFace';
import {startQueueBusy} from '../../../e2e/startQueueIdle';
import {installConsoleReadinessProbe} from '@/client/console/e2eReadiness';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {killDescendEpisode} from '@/client/console/surfaceMotion/workspaceDescend';

// The children are their own specs' subjects; this one reads what the scene HANDS them. (Render functions, not template
// strings: the runtime compiler is not in this build.)
const CardStub = defineComponent({
  name: 'Card',
  props: {card: {type: Object, required: true}, lightweight: Boolean},
  render() {
    return h('div', {class: 'card-stub'}, String((this.card as {name: string}).name));
  },
});
const HeadStub = defineComponent({
  name: 'ConsoleWsHead',
  props: {root: String, mark: String, subject: String, stage: String, stageRaw: Boolean, committed: Boolean},
  setup(_props, {slots}) {
    return () => h('header', {class: 'head-stub'}, [slots.flow?.(), slots.trailing?.()]);
  },
});
// The deal layer is reached through `ref="dealLayer"` for its two exposed functions — a stand-in with no proxies is a
// deal that cannot fly (jsdom measures nothing either): the scene must then simply reveal its cards.
const DealLayerStub = defineComponent({
  name: 'ConsoleCardDealLayer',
  props: ['cards', 'models', 'nonce'],
  setup(_props, {expose}) {
    expose({proxyEls: (): Array<HTMLElement> => [], deckEl: (): HTMLElement | null => null});
    return () => h('i', {class: 'deal-layer-stub'});
  },
});
const STUBS = {
  Card: CardStub,
  ConsoleWsHead: HeadStub,
  ConsoleCardDealLayer: DealLayerStub,
  ConsoleJourneyRail: true,
  ConsoleStartSelectionDock: true,
  ConsoleStartPlayedDock: true,
  ConsoleCardAvailabilityPanel: true,
  ConsolePlayedCardLite: true,
  ActionEffectChip: true,
  ConsoleForecastRow: true,
  ConsoleForecastLayer: true,
  ConsolePreludeVariantStep: true,
  ConsoleTenderPortfolio: true,
  ConsoleTenderChip: true,
  ConsoleTenderCard: true,
  ConsoleTenderActivation: true,
  GamepadGlyph: true,
};

const ME = {color: 'red', name: 'Ada', tableau: [], megacredits: 0, terraformRating: 20, cardsInHandNbr: 0, isActive: true};
const CORPS = [CardName.THARSIS_REPUBLIC, CardName.CREDICOR];
const PROJECTS = [CardName.BIRDS, CardName.ANTS, CardName.FISH];

function cardOption(title: string, names: ReadonlyArray<CardName>, min: number, max: number) {
  return {type: 'card' as const, title, min, max, cards: names.map((name) => ({name}))};
}

/** A fresh solo game: the server asks for the initial cards — one corporation of two, then the project buy. */
function wizardView(id: string): PlayerViewModel {
  return {
    id,
    game: {phase: Phase.RESEARCH, generation: 1, passedPlayers: [], gameOptions: {}},
    thisPlayer: ME,
    players: [ME],
    cardsInHand: [],
    waitingFor: {
      type: 'initialCards',
      title: 'Select initial cards',
      options: [
        cardOption(titles.SELECT_CORPORATION_TITLE, CORPS, 1, 1),
        cardOption(titles.SELECT_PROJECTS_TITLE, PROJECTS, 0, 10),
      ],
    },
  } as unknown as PlayerViewModel;
}

/** What a test left standing — unmounted while the test's own clock is still the kernel's (see `afterEach`). */
const standing: Array<{unmount(): void}> = [];

function mountScene(playerView: PlayerViewModel) {
  const wrapper = mount(ConsoleStartScene, {
    ...globalConfig,
    props: {playerView, waitingOnPlayers: ['red']},
    global: {...globalConfig.global, stubs: STUBS},
  });
  standing.push(wrapper);
  return wrapper;
}

type Scene = {handleIntent(intent: GamepadIntent): void, healStrand(): string, releaseByDirector(): string, deploymentSettleBlockers(): Array<string>};
const sceneOf = (wrapper: {vm: unknown}) => wrapper.vm as Scene;
const press = (button: 'confirm' | 'back' | 'triggerR'): GamepadIntent => ({kind: 'press', button});
const nav = (dir: 'left' | 'right'): GamepadIntent => ({kind: 'nav', dir, repeat: false});
const barLabels = () => consoleStartUi.commands.map((c) => c.label);
const corpSlots = (wrapper: ReturnType<typeof mountScene>) => wrapper.findAll('[data-step-slot^="corp|"]');
const flags = (slots: ReturnType<typeof corpSlots>, cls: string) => slots.map((s) => s.classes().includes(cls));

/** The start's module state is the page's: every test begins and ends on a table nobody sat at. */
function resetStartModules(): void {
  consoleStartState.ownerId = '';
  consoleStartState.signature = '';
  consoleStartState.deploymentBegun = false;
  consoleStartState.flow = 'idle';
  releaseStartScene();
  resetStartTransition();
  resetConsoleStartUi();
  resetCardDealMemory();
  resetReactorPlaces();
  releaseStartQueueBox();
  retireStartReactorPlace();
}

describe('ConsoleStartScene — the game start workspace', () => {
  let clock: ManualFlowClock;

  beforeEach(() => {
    resetStartModules();
    // The scene's timers are owned waits of the flow kernel: the spec moves their clock, nothing fires behind its back.
    clock = createManualClock(0);
    setFlowClock(clock);
  });
  afterEach(() => {
    // The scene's scope takes its timers back on the clock that armed them — so it leaves before the clock does.
    standing.splice(0).forEach((wrapper) => wrapper.unmount());
    setFlowClock(undefined);
    resetStartModules();
  });

  it('a fresh game opens on the corporation step: the deal armed, the bar\'s verb and the watchdog\'s verdict published with the first render', async () => {
    const wrapper = mountScene(wizardView('p-start-spec-open'));
    // THE SCENE's OWN MOUNT IS A BEAT (`sceneUp`): its set-up answers `beat` — never «serves nothing» over a scene being
    // born — and the moment it is in the DOM the MIRROR the shell reads carries the real answer; the root's attribute
    // follows with the render the mount queued (one flush — before any frame is painted).
    expect(consoleStartState.serves, 'the mirror, with the mount itself').to.eq('wizard');
    await nextTick();

    // PREPARATION is full-bleed: the workspace band (`con-ws`) and the ceremony's bounds belong to the deployment.
    expect(wrapper.classes()).to.contain('con-start');
    expect(wrapper.classes().filter((c) => ['con-start--ceremony', 'con-start--bounded', 'con-ws', 'con-start--yielded'].includes(c)))
      .to.deep.eq([]);
    expect(wrapper.attributes('role')).to.eq('dialog');
    expect(wrapper.attributes('aria-label')).to.eq('Start of the game');
    expect(wrapper.attributes('data-start-serves'), 'what the scene answers — the leak detector reads it').to.eq('wizard');
    expect(wrapper.attributes('data-first-stage')).to.eq('idle');
    expect(wrapper.attributes('data-bonus-stage')).to.eq('idle');
    expect(wrapper.attributes('data-start-press-refused'), 'no press was refused').to.eq(undefined);

    // The header is the workspace's ONE crumb — the root, then the step the server's deal opens on.
    const head = wrapper.findComponent(HeadStub);
    expect(head.classes()).to.contain('con-start__wshead');
    expect(head.props()).to.include({root: 'Start of the game', mark: '◈', committed: false, stageRaw: false});
    expect(head.find('.con-start__count').attributes('aria-label')).to.eq('Selected 0 of 1');
    expect(head.find('[data-purchase-ledger]').exists(), 'the purchase ledger is the project step\'s').to.eq(false);
    expect(head.findAll('.con-start__crewchip').map((c) => c.find('.con-start__crewname').text())).to.deep.eq(['Ada']);

    // Every step's table is mounted ONCE and parked: the corporation's stands, the projects' waits behind it.
    const panes = wrapper.findAll('.con-start__steppane');
    expect(panes.map((p) => (p.element as HTMLElement).style.display !== 'none')).to.deep.eq([true, false]);
    const slots = corpSlots(wrapper);
    expect(slots.map((s) => s.attributes('data-step-slot'))).to.deep.eq(CORPS.map((n) => 'corp|' + n));
    expect(slots.map((s) => s.attributes('data-zoom-slot')), 'the live pane\'s cards are the viewer\'s origins').to.deep.eq(CORPS);
    expect(slots.map((s) => s.find('.card-stub').text()), 'each slot holds its own face').to.deep.eq(CORPS);
    expect(flags(slots, 'con-cards__slot--focused'), 'the cursor').to.deep.eq([true, false]);
    expect(flags(slots, 'con-cards__slot--picked')).to.deep.eq([false, false]);
    const parked = wrapper.findAll('[data-step-slot^="projects|"]');
    expect(parked.map((s) => s.attributes('data-step-slot'))).to.deep.eq(PROJECTS.map((n) => 'projects|' + n));
    expect(parked.some((s) => s.attributes('data-zoom-slot') !== undefined), 'a parked pane lends no origin').to.eq(false);

    // The first visit DEALS: the real cards are held from their very first frame (the `immediate` deal watcher ran in
    // setup, before the render), the deal's stage is up, and the bar names the one verb a deal has.
    expect(flags(slots, 'con-deal-hold')).to.deep.eq([true, true]);
    expect(slots.map((s) => s.attributes('data-deal-dealing'))).to.deep.eq(['yes', 'yes']);
    expect(flags(parked, 'con-deal-hold'), 'only THIS step\'s cards are dealt').to.deep.eq([false, false, false]);
    expect(wrapper.find('.deal-layer-stub').exists()).to.eq(true);
    expect(wrapper.find('.con-start__body--cards').attributes('data-cursor-pending')).to.eq('');
    expect(consoleStartUi.commands, 'published by the immediate watcher, in setup').to.deep.eq([{control: 'confirm', label: 'Skip'}]);
    expect(consoleStartState.serves, 'the verdict\'s mirror for the shell\'s start watchdog').to.eq('wizard');
    expect(consoleStartState.ownerId, 'the deal identity pins the picks in module state').to.eq('p-start-spec-open');
    expect((window as unknown as {__conStartDiag?: () => {mode: string}}).__conStartDiag?.().mode, 'the read-only probe').to.eq('wizard');

    // The scene takes its bar, its verdict and its probe with it.
    wrapper.unmount();
    expect(consoleStartUi.commands).to.deep.eq([]);
    expect(consoleStartState.serves).to.eq(undefined);
    expect((window as unknown as {__conStartDiag?: unknown}).__conStartDiag).to.eq(undefined);
  });

  it('a deal that cannot fly reveals its cards: the launch finds no proxies, the holds let go and the step\'s own verbs take the bar', async () => {
    const wrapper = mountScene(wizardView('p-start-spec-deal'));
    expect(flags(corpSlots(wrapper), 'con-deal-hold')).to.deep.eq([true, true]);

    // The room's return settles first (the mount's `immediate` room watcher — a deal never measures a surface that is
    // still travelling); then the launch waits out the frame swap, an owned wait of the scene's scope, and a painted frame.
    await flushPromises();
    clock.advance(1000);
    await nextTick();

    expect(flags(corpSlots(wrapper), 'con-deal-hold'), 'never a card held under a flight that will not come').to.deep.eq([false, false]);
    expect(wrapper.find('.deal-layer-stub').exists(), 'the deal\'s stage lives only while a deal runs').to.eq(false);
    expect(wrapper.find('.con-start__body--cards').attributes('data-cursor-pending')).to.eq(undefined);
    expect(barLabels(), 'the step\'s own verbs').to.deep.eq(['Select', 'Inspect', 'Next step', 'Minimize']);
    expect(consoleStartUi.commands[2], 'RT is gated on the step\'s minimum — shown disabled, never hidden')
      .to.include({control: 'triggerR', enabled: false});
  });

  it('a parent\'s ref reaches exactly `handleIntent` · `healStrand` · `releaseByDirector` · `deploymentSettleBlockers` — and each answers', async () => {
    const view = wizardView('p-start-spec-ref');
    const Host = defineComponent({
      render: () => h('div', [h(ConsoleStartScene, {ref: 'scene', playerView: view, waitingOnPlayers: ['red']})]),
    });
    const host = mount(Host, {...globalConfig, global: {...globalConfig.global, stubs: STUBS}});
    standing.push(host);
    const scene = host.vm.$refs.scene as Scene;
    expect(Object.keys(scene).sort(), 'the pad router, the start watchdog and the start director are its readers')
      .to.deep.eq(['deploymentSettleBlockers', 'handleIntent', 'healStrand', 'releaseByDirector']);

    // The director's cure line reads what holds the deployment, by name.
    expect(scene.deploymentSettleBlockers()).to.be.an('array');

    // The watchdog's heal re-runs the scene's own phrases — a wizard page strands nothing.
    expect(scene.healStrand()).to.eq('nothing-to-heal');

    // The director's release: outside the ceremony there is nothing to dissolve — the lifetime hold lets go at once.
    consoleStartState.hold = true;
    expect(scene.releaseByDirector()).to.eq('hold-released');
    expect(consoleStartState.hold).to.eq(false);

    // The pad: ANY input mid-deal skips the cinematic and is consumed — the cursor does not move under it…
    const slots = () => host.findAll('[data-step-slot^="corp|"]');
    scene.handleIntent(nav('right'));
    await nextTick();
    expect(slots().map((s) => s.classes().includes('con-deal-hold')), 'the deal jumped to its end').to.deep.eq([false, false]);
    expect(slots().map((s) => s.classes().includes('con-cards__slot--focused')), 'the press was the skip\'s').to.deep.eq([true, false]);

    // …then it walks, and a wall is a wall: the ring clamps, it never wraps.
    scene.handleIntent(nav('right'));
    await nextTick();
    expect(slots().map((s) => s.classes().includes('con-cards__slot--focused'))).to.deep.eq([false, true]);
    scene.handleIntent(nav('right'));
    await nextTick();
    expect(slots().map((s) => s.classes().includes('con-cards__slot--focused'))).to.deep.eq([false, true]);
  });

  it('A marks the corporation under the cursor, RT on an incomplete step only nudges, B asks the shell to minimize — and the mark outlives the surface', async () => {
    const view = wizardView('p-start-spec-pick');
    const wrapper = mountScene(view);
    sceneOf(wrapper).handleIntent(press('confirm')); // the deal's skip
    await nextTick();
    expect(consoleStartState.corp, 'the skip chose nothing').to.eq(undefined);
    const count = () => wrapper.find('.con-start__count');

    // RT is the step forward — gated on the step's own minimum: nothing picked, so the counter replays its nudge.
    sceneOf(wrapper).handleIntent(press('triggerR'));
    await nextTick();
    expect(count().classes()).to.contain('con-start__count--nudge');
    expect(count().classes()).to.not.contain('con-start__count--ready');
    expect(consoleStartState.stepIdx, 'the step did not advance').to.eq(0);

    sceneOf(wrapper).handleIntent(press('confirm'));
    await nextTick();
    expect(consoleStartState.corp, 'the pick lives in module state').to.eq(CardName.THARSIS_REPUBLIC);
    expect(flags(corpSlots(wrapper), 'con-cards__slot--picked')).to.deep.eq([true, false]);
    expect(corpSlots(wrapper)[0].find('.con-cards__pickband').exists()).to.eq(true);
    expect(count().attributes('aria-label')).to.eq('Selected 1 of 1');
    expect(count().classes()).to.contain('con-start__count--ready');

    sceneOf(wrapper).handleIntent(press('back'));
    expect(wrapper.emitted('defer'), 'B is «свернуть» — the shell\'s collapse').to.have.length(1);
    expect(wrapper.emitted('submit'), 'nothing was sent').to.eq(undefined);
    expect(wrapper.emitted('submit-batch')).to.eq(undefined);

    // «Свернуть» unmounts the surface; the restore mounts a fresh one over the SAME table: the mark is the player's,
    // and a deal the player already watched is never replayed.
    wrapper.unmount();
    const restored = mountScene(view);
    expect(flags(corpSlots(restored), 'con-cards__slot--picked')).to.deep.eq([true, false]);
    expect(flags(corpSlots(restored), 'con-deal-hold'), 'no second deal').to.deep.eq([false, false]);
    expect(restored.find('.deal-layer-stub').exists()).to.eq(false);
    expect(restored.find('.con-start__count').attributes('aria-label')).to.eq('Selected 1 of 1');
  });

  it('YIELDED — the board owns the screen: the scene stays mounted, says so on its root and takes no press', async () => {
    const wrapper = mountScene(wizardView('p-start-spec-yield'));
    await wrapper.setProps({yielded: true});

    expect(wrapper.classes()).to.contain('con-start--yielded');
    // …and the yield is a fact of the DOM, not of a stylesheet (CI #142 — the leak detector with no stylesheet saw
    // the yielded scene painted over the band it had yielded to).
    // (Read on the root's own style — jsdom's computed style is a cache that does not see the property cleared.)
    expect((wrapper.element as HTMLElement).style.visibility, 'hidden on its own root').to.eq('hidden');
    await wrapper.setProps({yielded: false});
    expect((wrapper.element as HTMLElement).style.visibility, 'back on stage').to.eq('');
    await wrapper.setProps({yielded: true});
    sceneOf(wrapper).handleIntent(press('confirm'));
    sceneOf(wrapper).handleIntent(nav('right'));
    await nextTick();
    expect(flags(corpSlots(wrapper), 'con-deal-hold'), 'not even the deal\'s skip').to.deep.eq([true, true]);
    expect(flags(corpSlots(wrapper), 'con-cards__slot--focused')).to.deep.eq([true, false]);
    expect(consoleStartState.corp).to.eq(undefined);
  });

  /*
   * THE GLIDE STARTS WITH THE PAGE'S OWN UN-PARK (FREEZE ZERO, stage 3 — every wait bounded and owned; the design's §21.1:
   * the slide's proxies surface WITH the page and lie under what still flies over it — the certificate going home). A
   * deal that grew under a tender's sheet waits for the page to be uncovered (`whenPageUncovered`). Its look AT ONCE
   * asked one thing (no cover AND no sheet), its watcher another (no cover): an answer landing after the page surfaced
   * but before the hero landed (the sheet still standing) was «not yet» to the look and already «uncovered» to the
   * watcher — whose first value calls nothing back — so the glide waited out the whole 4 s bound, a pause the player
   * SAW on a page that stood uncovered.
   */
  type UncoverBindings = {
    tenderView: {phase: string, focus: number},
    tenderSheet: {instance: string, id: string, phase: string} | undefined,
    tenderPageRestored: boolean,
    pageCovered: boolean,
    whenPageUncovered: () => Promise<void>,
  };
  const uncoverOf = (wrapper: {vm: unknown}) => wrapper.vm as UncoverBindings;

  it('a deal that grew under the sheet glides AT ONCE when it lands after the page surfaced — the hero still flying home', async () => {
    const wrapper = mountScene(wizardView('p-start-spec-uncover-late'));
    await flushPromises();
    const scene = uncoverOf(wrapper);
    // THE HAND-OVER past the page's un-park: the page surfaced (its restore beat), the hero still flies home (the sheet stands).
    scene.tenderView.phase = 'leaving';
    scene.tenderSheet = {instance: 'openCall-1', id: 'openCall', phase: 'leaving'};
    scene.tenderPageRestored = true;
    await nextTick();
    expect({covered: scene.pageCovered, sheet: scene.tenderSheet?.phase}, 'premise: the page has surfaced while the hero still flies home')
      .to.deep.eq({covered: false, sheet: 'leaving'});

    let uncovered = false;
    void scene.whenPageUncovered().then(() => {
      uncovered = true;
    });
    await flushPromises();

    expect(uncovered, 'the page stands uncovered — the glide starts now, not at the wait\'s 4 s bound').to.eq(true);
  });

  it('a deal that grew under the sheet waits while the sheet covers the page, and glides with the page\'s un-park — before the hero has landed', async () => {
    const wrapper = mountScene(wizardView('p-start-spec-uncover-wait'));
    await flushPromises();
    const scene = uncoverOf(wrapper);
    scene.tenderView.phase = 'open';
    scene.tenderSheet = {instance: 'openCall-1', id: 'openCall', phase: 'committing'};
    await nextTick();
    expect(scene.pageCovered, 'premise: the sheet\'s layer covers the page').to.eq(true);

    let uncovered = false;
    void scene.whenPageUncovered().then(() => {
      uncovered = true;
    });
    await flushPromises();
    expect(uncovered, 'covered by the sheet — the glide waits').to.eq(false);
    // The hand-over begins: the page is still parked under the folding sheet.
    scene.tenderSheet = {instance: 'openCall-1', id: 'openCall', phase: 'leaving'};
    scene.tenderView.phase = 'leaving';
    await flushPromises();
    expect(uncovered, 'the page is still parked').to.eq(false);
    scene.tenderPageRestored = true; // its un-park
    await flushPromises();
    expect({uncovered, sheet: scene.tenderSheet?.phase}, 'the glide goes with the un-park, under the hero still in the air')
      .to.deep.eq({uncovered: true, sheet: 'leaving'});
  });

  it('a cover that never lifts lets the glide go at the wait\'s bound — never a glide stranded', async () => {
    const wrapper = mountScene(wizardView('p-start-spec-uncover-stuck'));
    await flushPromises();
    const scene = uncoverOf(wrapper);
    scene.tenderView.phase = 'open';
    scene.tenderSheet = {instance: 'openCall-1', id: 'openCall', phase: 'committing'};
    await nextTick();
    expect(scene.pageCovered, 'premise: the sheet\'s layer covers the page').to.eq(true);

    let uncovered = false;
    void scene.whenPageUncovered().then(() => {
      uncovered = true;
    });
    clock.advance(motionMs(4000) - 1);
    await flushPromises();
    expect(uncovered, 'inside its bound').to.eq(false);
    clock.advance(2);
    await flushPromises();
    expect(uncovered, 'let go by its bound').to.eq(true);
  });
});

/*
 * THE CAMPAIGN MERGE WHOSE PLAY DRAWS (FREEZE ZERO stage 8 — box game 3021, seed ap0:3021: mission 2, Ecoline the
 * lineage, Pharmacy Union merged on top; CI game 594 is the second road, Point Luna's own draw). The press could not
 * know the draw (the merge card's preview was never asked), the hero flew the card to «РАЗЫГРАНО», and the answer's
 * reveal asked the seat to EMERGE it from a shelf face the shelf deliberately does not paint before the hero's reveal:
 * two ticks of retry, then «[start-emerge] degraded to teleport» — a NOTE nobody counts, and the card stood in its seat
 * with no motion. And where the face WAS found, the seat card was unveiled at the start of the reseat flight: two
 * Pharmacy Unions for the whole flight. The laws these pin:
 *  · the draw is DECLARED at the press for a merge exactly as for a play (the preview is asked for the merge card) —
 *    and a merge press that replays nothing (the campaign's recovery of an owed fee) is asked nothing;
 *  · THE DESTINATION IS THE ANSWER'S — the hero lifts only once the server has answered, so a draw the press could not
 *    declare still lands the hero IN the seat: one flight, the declared road's story;
 *  · ONE MOVER PER CARD — where the seat must still take the card off «РАЗЫГРАНО», it takes it when the card's
 *    played-hero TRANSACTION has ended (the rule the first-action and bonus entries read), never under it: the reveal
 *    is not the end, the result beat still reads the card where it landed;
 *  · the shelf does not recede from under a card the seat has still to take;
 *  · the seat card is unveiled when ITS flight lands;
 *  · a degradation that is still unavoidable is ONE counted line.
 */
describe('ConsoleStartScene — a campaign MERGE that draws: declared at the press, seated by one mover', () => {
  const MERGED = CardName.PHARMACY_UNION;
  const LINEAGE = CardName.ECOLINE;
  const DRAWN = CardName.RESEARCH;
  let clock: ManualFlowClock;
  let warns: Array<string>;
  let realWarn: typeof console.warn;
  let realFetch: typeof globalThis.fetch;
  let realRect: typeof HTMLElement.prototype.getBoundingClientRect;
  /** The preview requests the scene made, by card. */
  let asked: Array<string>;
  /** What the preview route answers per card (absent → 204, «no preview»). */
  let previews: Map<string, ActionPreview>;
  /** The shelf paints the merged card's face (false: a shelf that never does — a face that never comes). */
  let shelfPaints: boolean;

  /**
   * THE SHELF AS THE SCENE SEES IT — the dock's contract, not its layout (`ConsoleStartPlayedDock.spec.ts` pins the
   * real one): the card a played hero is bringing has NO face until the hero REVEALS it (the armed slot «fills at the
   * reveal»), a card on loan to the seat (`awayCard`) keeps its face under the deal's hold, and its root is the one the
   * scene folds and returns (`rootEl`).
   */
  const ShelfStub = defineComponent({
    name: 'ConsoleStartPlayedDock',
    props: {playerView: {type: Object, required: true}, awayCard: {type: String, default: undefined}},
    setup(props, {expose}) {
      const root = ref<HTMLElement | null>(null);
      expose({rootEl: root});
      return () => {
        const view = props.playerView as PlayerViewModel;
        const incoming = playedHeroState.active ? playedHeroState.card : undefined;
        const lying = view.thisPlayer.tableau.map((c) => c.name)
          .filter((name) => shelfPaints || name !== MERGED)
          .filter((name) => name !== incoming || playedHeroState.revealed);
        return h('aside', {ref: root, class: 'con-start__played'}, lying.map((name) => h('div', {'class': 'con-splayed__top', 'data-played-key': name}, [
          h('div', {class: props.awayCard === name ? 'con-splayed__face con-deal-hold' : 'con-splayed__face'}, [h('div', {class: 'pcard'}, name)]),
        ])));
      };
    },
  });
  const MERGE_STUBS = {...STUBS, ConsoleStartPlayedDock: ShelfStub};

  /** Mission 2's deployment on the merge press: the lineage played, the fresh corporation still to merge. */
  function mergeView(id: string): PlayerViewModel {
    return {
      id,
      game: {phase: Phase.RESEARCH, generation: 1, passedPlayers: [], gameOptions: {}, gameAge: 7, undoCount: 0},
      thisPlayer: {...ME, tableau: [{name: LINEAGE}]},
      players: [ME],
      cardsInHand: [],
      waitingFor: {
        type: 'card', title: 'Merge the new corporation', buttonLabel: 'Merge', min: 1, max: 1,
        cards: [{name: MERGED}], startGamePrompt: {kind: 'corporationMerge'},
      },
    } as unknown as PlayerViewModel;
  }
  /** The server's answer to the merge: the card on the tableau, its science search in the reveal queue. */
  function answerView(id: string): PlayerViewModel {
    const reveal: CardDrawRevealModel = {
      id: 31, source: {type: 'card', cardName: MERGED}, segments: [{source: {type: 'card', cardName: MERGED}, count: 1}],
      cards: [{name: DRAWN} as CardDrawRevealModel['cards'][number]],
    } as CardDrawRevealModel;
    return {
      ...mergeView(id),
      game: {phase: Phase.RESEARCH, generation: 1, passedPlayers: [], gameOptions: {}, gameAge: 8, undoCount: 0},
      thisPlayer: {...ME, tableau: [{name: LINEAGE}, {name: MERGED}]},
      waitingFor: {type: 'option', title: 'Select how to pay for Merger', buttonLabel: 'Pay'},
      cardDrawReveals: [reveal],
    } as unknown as PlayerViewModel;
  }
  /**
   * THE CAMPAIGN'S RECOVERY MERGE (`CampaignMissionSetup` — a reload between a merge's answer and its fee): the same
   * marked prompt, re-asked on the corporation ALREADY merged; its press only charges the owed fees.
   */
  function recoveryView(id: string): PlayerViewModel {
    const view = mergeView(id);
    return {...view, thisPlayer: {...ME, tableau: [{name: LINEAGE}, {name: MERGED}]}} as unknown as PlayerViewModel;
  }
  /** A play preview whose branch DRAWS one card (Pharmacy Union's printed «draw a science card») — and, given, its M€. */
  function drawingPreview(card: CardName, megacredits = 0): ActionPreview {
    const mc = megacredits > 0 ? [{direction: 'gain', icon: 'megacredits', amount: megacredits}] : [];
    return {
      card, isCorporation: true, kind: 'declarative',
      branches: [{index: -1, title: '', available: true, effects: [...mc, {direction: 'gain', icon: 'cards', amount: 1}], steps: []}],
    } as unknown as ActionPreview;
  }
  function mountMerge(view: PlayerViewModel) {
    const wrapper = mount(ConsoleStartScene, {
      ...globalConfig,
      attachTo: document.body,
      props: {playerView: view, waitingOnPlayers: ['red']},
      global: {...globalConfig.global, stubs: MERGE_STUBS},
    });
    standing.push(wrapper);
    return wrapper;
  }
  /** The start PAINTS: its fixed flight layer has the screen's box (jsdom lays nothing out — `startPaintsNothing`). */
  function paintTheStart(wrapper: ReturnType<typeof mountMerge>): void {
    const layer = wrapper.find('.con-startdock-layer').element as HTMLElement;
    layer.getBoundingClientRect = () => ({left: 0, top: 0, width: 1920, height: 1080, right: 1920, bottom: 1080, x: 0, y: 0, toJSON: () => ({})}) as DOMRect;
  }
  /**
   * Let every microtask and the scene's owned waits run (the kernel's clock — a probe tick, a frame, a beat are its
   * waits): `steps` turns of the clock, `ms` in all — one turn per await of a loop that waits a frame at a time.
   */
  async function settleScene(ms = 0, steps = 8): Promise<void> {
    for (let i = 0; i < steps; i++) {
      await flushPromises();
      clock.advance(ms > 0 ? ms / steps : 20);
    }
    await flushPromises();
  }
  /** The press: A on the merge row — the scene arms the hero, claims the follow-up and submits. */
  async function pressMerge(wrapper: ReturnType<typeof mountMerge>): Promise<void> {
    sceneOf(wrapper).handleIntent(press('confirm'));
    await nextTick();
    expect(wrapper.emitted('submit'), 'the merge was submitted').to.have.length(1);
    expect(playedHeroState.active && playedHeroState.card, 'the hero carries the merged card').to.eq(MERGED);
  }
  /**
   * The transport's PRE-COMMIT half, by hand: the card touched down on its landing place (the phase the flight's end
   * writes), and the answer is applied with its reveal reconciled in that flush (App.vue). Driven by hand, the half
   * never hands the hero the answer — as on a lift whose seat was not the effect's to take: the card lands on the shelf.
   */
  async function landAndAnswer(wrapper: ReturnType<typeof mountMerge>, id: string): Promise<void> {
    playedHeroState.phase = 'landing';
    const answer = answerView(id);
    reconcileDrawnCards(answer.cardDrawReveals ?? []);
    await wrapper.setProps({playerView: answer});
  }
  /**
   * …and its POST-COMMIT half, the real one, as the transport starts it on the next tick: the reveal on the landing
   * place, the result beat, the close — the transaction's END.
   */
  function startPostCommit(): Promise<void> {
    return endPlayedHero();
  }
  const seatCard = (wrapper: ReturnType<typeof mountMerge>) => wrapper.find(`[data-embed-source-slot][data-start-seat-card="${MERGED}"]`);
  const seatColumn = (wrapper: ReturnType<typeof mountMerge>) => wrapper.find('[data-embed-source-slot]');
  const shelfFace = (wrapper: ReturnType<typeof mountMerge>) => wrapper.find(`.con-start__played [data-played-key="${MERGED}"] .con-splayed__face`);
  const emergeLines = () => warns.filter((w) => w.includes('start-emerge'));
  /** Both places measure (jsdom lays nothing out) — so the reseat flight is real: a proxy, a timeline. */
  function measurePlaces(): void {
    HTMLElement.prototype.getBoundingClientRect = function(this: HTMLElement): DOMRect {
      const inPlace = this.closest('.con-start__played, .con-start__embedsource-card') !== null;
      return (inPlace ? {left: 40, top: 60, width: 120, height: 168, right: 160, bottom: 228, x: 40, y: 60} :
        realRect.call(this)) as DOMRect;
    };
  }
  const reseatProxies = () => Array.from(document.querySelectorAll<HTMLElement>('.con-startdock-proxy'));
  /** Motion only (a proxy's placing `gsap.set` is a tween of no duration). */
  const motions = (el: Element | undefined) => (el === undefined ? 0 : gsap.getTweensOf(el).filter((t) => t.duration() > 0).length);
  /** Every timeline in the air driven to its END on its own clock — a flight that LANDS, never one its safety ends. */
  function landEveryMotion(): void {
    gsap.globalTimeline.getChildren(false, true, true).forEach((motion) => motion.progress(1));
  }
  /** The seat's own waits that stand on the kernel for the played hero (the wait table — REVIEW.md §4). */
  const heroWaitRows = () => waitTable().filter((row) => row.what.includes(`«${MERGED}»`) && row.what.includes('played hero'));

  beforeEach(() => {
    resetStartModules();
    resetWorkspaceStack();
    resetWorkspaceOutcome();
    clock = createManualClock(0);
    setFlowClock(clock);
    consoleStartState.deploymentBegun = true;
    // The start workspace stands (the shell pushes its frame): a play pressed here claims its outcome into it.
    pushWorkspaceFrame({kind: 'start', subject: '', stage: '', phase: 'browse', serves: [], anchor: {type: 'always'}});
    warns = [];
    realWarn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warns.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    };
    asked = [];
    previews = new Map();
    shelfPaints = true;
    realFetch = globalThis.fetch;
    globalThis.fetch = ((url: unknown) => {
      const card = new URL(String(url), 'http://localhost').searchParams.get('card') ?? '';
      asked.push(card);
      const preview = previews.get(card);
      return Promise.resolve(preview === undefined ?
        {ok: true, status: 204, json: () => Promise.resolve(undefined)} :
        {ok: true, status: 200, json: () => Promise.resolve(preview)});
    }) as unknown as typeof globalThis.fetch;
    realRect = HTMLElement.prototype.getBoundingClientRect;
  });
  afterEach(() => {
    standing.splice(0).forEach((wrapper) => wrapper.unmount());
    abortPlayedHero();
    foldStartActStages();
    reconcileDrawnCards([]);
    resetWorkspaceOutcome();
    resetWorkspaceStack();
    HTMLElement.prototype.getBoundingClientRect = realRect;
    gsap.globalTimeline.resume();
    globalThis.fetch = realFetch;
    console.warn = realWarn;
    delete (window as unknown as {__conReady?: unknown}).__conReady; // the page's probe, installed by a test that reads it
    setFlowClock(undefined);
    resetStartModules();
  });

  it('LAW B — the MERGE card is asked for its play preview, exactly as a corporation play is', async () => {
    mountMerge(mergeView('p-merge-asked'));
    await settleScene();
    expect(asked, 'the preview request the press\'s knowledge rides on').to.include(MERGED);
  });

  it('LAW B — a merge whose preview declares a draw seats its source AT THE PRESS: one flight, queue → seat', async () => {
    previews.set(MERGED, drawingPreview(MERGED));
    const wrapper = mountMerge(mergeView('p-merge-declared'));
    await settleScene();
    await pressMerge(wrapper);
    await nextTick();
    // The seat stands from the press, held: the hero lands IN it (never on the shelf first).
    expect(seatCard(wrapper).exists(), 'the effect-source seat mounted in the press').to.eq(true);
    expect(seatCard(wrapper).classes(), 'held until the hero lands in it').to.contain('con-deal-hold');
  });

  it('THE RECOVERY MERGE IS NO PLAY — a merge row whose card already stands asks no preview, seats nothing and holds no reward', async () => {
    // Pharmacy Union merged before a reload; the server re-asks the merge on it to charge the owed fee. Its preview
    // would say «54 M€ and a card» — a play that cannot happen.
    previews.set(MERGED, drawingPreview(MERGED, 54));
    const view = recoveryView('p-merge-recovery');
    const wrapper = mountMerge(view);
    await settleScene();
    expect(asked, 'a press that replays nothing is asked nothing').to.not.include(MERGED);
    // The press still carries the card to its shelf (the merge completes there — one flight)…
    await pressMerge(wrapper);
    await nextTick();
    // …with no seat for a draw that never comes…
    expect(seatCard(wrapper).exists(), 'no effect-source seat for a press that draws nothing').to.eq(false);
    // …and nothing held off the rail by the transport's apply block for a reward the server never grants.
    seedPlayedHeroRewardHold(view, {...view, waitingFor: {type: 'option', title: 'Pay the merge fee', buttonLabel: 'Pay'}} as unknown as PlayerViewModel);
    expect(heldStock('megacredits'), 'no M€ held for a reward that never comes (the counter would lie)').to.eq(0);
  });

  it('THE DESTINATION IS THE ANSWER\'S — an UNDECLARED draw the answer carries lands the hero IN the seat: one flight, nothing re-seats it', async () => {
    // The press could not know (no preview yet — or a draw no preview of the pressed card announces: Point Luna's own
    // Earth tag, CI game 594). The hero lifts only once the server has answered — so the answer decides where it lands.
    const id = 'p-merge-answered';
    const before = mergeView(id);
    const wrapper = mountMerge(before);
    await settleScene();
    await pressMerge(wrapper);
    expect(seatCard(wrapper).exists(), 'the press could not know: no seat at the press').to.eq(false);

    // The transport's pre-commit half, as it runs it: the answer consumes the arm, then the flight is given the answer.
    const answer = answerView(id);
    expect(detectPlayedHero(answer), 'the server landed the card').to.not.eq(undefined);
    const flown = runPlayedHero(answer, before);
    await nextTick();
    expect(seatCard(wrapper).exists(), 'the answer seats it — before the card has lifted').to.eq(true);
    expect(seatCard(wrapper).classes(), 'held until the hero lands in it').to.contain('con-deal-hold');
    await settleScene(3000, 60);
    await flown;

    // The apply (its reveal reconciled in that flush), then the post-commit half on the next tick.
    reconcileDrawnCards(answer.cardDrawReveals ?? []);
    await wrapper.setProps({playerView: answer});
    const ended = startPostCommit();
    await settleScene(3000, 60);
    await ended;
    expect(reseatProxies(), 'nothing re-seats the card — its hero brought it').to.have.length(0);
    expect(emergeLines(), 'no emerge, no degradation').to.deep.eq([]);
    expect(seatCard(wrapper).classes(), 'the hero\'s reveal in the seat is the seat\'s landing').to.not.contain('con-deal-hold');
  });

  it('ONE MOVER PER CARD — the seat takes a card off «РАЗЫГРАНО» only when its TRANSACTION has ended: never under its result beat', async () => {
    const id = 'p-merge-emerge';
    const wrapper = mountMerge(mergeView(id));
    await settleScene();
    await pressMerge(wrapper);
    measurePlaces();
    gsap.globalTimeline.pause();
    await landAndAnswer(wrapper, id);
    await settleScene();
    // Carried: the card is its hero's — no seat stands for it, nothing samples the shelf around it.
    expect(playedHeroState.revealed).to.eq(false);
    expect(seatColumn(wrapper).exists(), 'no seat column while its hero carries the card').to.eq(false);

    // The post-commit half: the reveal on the shelf — and the RESULT BEAT, which still reads the card where it landed
    // (the reward wave is born on it): the reveal is not the transaction's end.
    const ended = startPostCommit();
    await settleScene();
    expect(playedHeroState.phase, 'revealed on the shelf, its result beat standing').to.eq('showing-result');
    expect(reseatProxies(), 'nothing moves the card while its transaction still reads it').to.have.length(0);
    expect(seatColumn(wrapper).exists(), 'no seat column under the result beat').to.eq(false);
    expect(heroWaitRows(), 'the seat waits for the card\'s transaction — a row of the kernel\'s wait table').to.have.length(1);

    // The transaction ends: the seat takes the card off its painted face — one flight.
    await settleScene(3000, 60);
    await ended;
    expect(playedHeroState.active, 'the transaction has ended').to.eq(false);
    expect(heroWaitRows(), 'the wait is met').to.have.length(0);
    expect(reseatProxies().length, 'the reseat is born over the live face').to.be.greaterThan(0);
    expect(motions(reseatProxies()[0]), 'and flies').to.be.greaterThan(0);
    expect(seatCard(wrapper).classes(), 'the seat card stays held while its flight is in the air — one picture of the card').to.contain('con-deal-hold');
    expect(shelfFace(wrapper).classes(), 'its shelf face is on loan to the seat').to.contain('con-deal-hold');

    // The flight LANDS on its own clock — only now does the seat card stand.
    landEveryMotion();
    await settleScene();
    expect(seatCard(wrapper).classes(), 'unveiled at its landing').to.not.contain('con-deal-hold');
    expect(emergeLines(), 'told, never degraded').to.deep.eq([]);
  });

  it('THE SHELF DOES NOT RECEDE FROM UNDER A CARD THE SEAT HAS STILL TO TAKE — it yields once the source has left it', async () => {
    const id = 'p-merge-shelf';
    const wrapper = mountMerge(mergeView(id));
    await settleScene();
    await pressMerge(wrapper);
    measurePlaces();
    gsap.globalTimeline.pause();
    const shelf = () => wrapper.find('.con-start__played').element as HTMLElement;
    await landAndAnswer(wrapper, id);
    await settleScene();
    // The step presents (the reveal edge) — but its source still lies on «РАЗЫГРАНО», owed to the seat.
    expect([motions(shelf()), shelf().style.visibility], 'the shelf stands while the step\'s source still lies on it').to.deep.eq([0, '']);
    const ended = startPostCommit();
    await settleScene(3000, 60);
    await ended;
    // The emerge has lifted the card off it: the shelf yields the room.
    expect(reseatProxies().length, 'the source has left the shelf').to.be.greaterThan(0);
    // (Its own clock stands still here: the bound of the phrase has taken it to its end — `motionCaughtUpAtItsBound.spec`.)
    expect(shelf().style.visibility, 'and only now does the shelf recede').to.eq('hidden');
  });

  /**
   * THE LOAN IS ONE PICTURE (the one «twin» `console-campaign-merge-seat` recorded on BOTH roads on the box). When the
   * step's reveal is taken the claim lets go and the room RETURNS FIRST — the queue and «РАЗЫГРАНО» come back — and only
   * then does the seat let its card go home (`runStartEffectReturn`). For the frames of that return the seat still
   * paints Pharmacy Union, and the shelf, standing again, paints ECOLINE under Pharmacy Union's key: the slot keeps the
   * away card's key for its flight home and shows the card beneath (the dock's loan). The witness read the face under the
   * key and called Ecoline a second Pharmacy Union. Driven here on the REAL shelf: the state is the loan — no face of the
   * merged card stands on the shelf (the face the shelf paints: `startShelfFaceSelector`) — and the settle then brings it
   * home in one flight, the seat held while it is in the air.
   */
  it('THE LOAN IS ONE PICTURE — the shelf returns before the seat lets its card go, and paints the card beneath under its key', async () => {
    const id = 'p-merge-loan';
    previews.set(MERGED, drawingPreview(MERGED));
    const before = mergeView(id);
    const wrapper = mount(ConsoleStartScene, {
      ...globalConfig,
      attachTo: document.body,
      props: {playerView: before, waitingOnPlayers: ['red']},
      // The REAL «РАЗЫГРАНО» — its loan is the subject (its cards' faces stay stubs).
      global: {...globalConfig.global, stubs: {...STUBS, ConsoleStartPlayedDock: false}},
    });
    standing.push(wrapper);
    await settleScene();
    await pressMerge(wrapper);
    expect(seatCard(wrapper).exists(), 'declared: the seat stands from the press').to.eq(true);
    // The hero flies into the seat; the answer is applied with its reveal; the transaction runs to its end.
    const answer = answerView(id);
    expect(detectPlayedHero(answer), 'the server landed the card').to.not.eq(undefined);
    const flown = runPlayedHero(answer, before);
    await settleScene(3000, 60);
    await flown;
    reconcileDrawnCards(answer.cardDrawReveals ?? []);
    await wrapper.setProps({playerView: answer});
    measurePlaces();
    const ended = startPostCommit();
    let over = false;
    void ended.then(() => {
      over = true;
    });
    for (let turn = 0; turn < 80 && !over; turn++) {
      landEveryMotion();
      await settleScene(200, 4);
    }
    expect(over, `the hero's transaction ended (it stood in «${playedHeroState.phase}»)`).to.eq(true);
    expect(seatCard(wrapper).classes(), 'the step presents beside the seated card').to.not.contain('con-deal-hold');

    // The reveal is taken: the claim lets go — the room comes back FIRST. Caught mid-return.
    gsap.globalTimeline.pause();
    reconcileDrawnCards([]);
    await settleScene();
    const shelf = wrapper.find('.con-start__played').element as HTMLElement;
    expect(motions(shelf), 'the shelf is coming back').to.be.greaterThan(0);
    gsap.getTweensOf(shelf).forEach((tween) => tween.progress(0.5));
    expect(seatCard(wrapper).classes(), 'the seat still paints its card').to.not.contain('con-deal-hold');
    const top = wrapper.find('[data-splayed-fam="corporation"] .con-splayed__top');
    expect(top.attributes('data-played-key'), 'the slot keeps the seated card\'s key — its flight home lands there').to.eq(MERGED);
    expect(top.attributes('data-played-face'), 'and paints the card beneath it').to.eq(LINEAGE);
    const unheld = (els: Iterable<Element>) => Array.from(els).filter((el) => !el.classList.contains('con-deal-hold'));
    expect(unheld(document.querySelectorAll(startShelfFaceSelector(MERGED))), 'no face of the merged card stands on the shelf: ONE picture')
      .to.have.length(0);
    // (The face under the slot KEYED by the merged card is the lineage's — what the witness once counted as a twin.)
    expect(unheld(document.querySelectorAll(`.con-start__played [data-played-key="${MERGED}"] .con-splayed__face`)), 'the loan\'s face')
      .to.have.length(1);

    // The return lands; the settle carries the card home — the seat held while it is in the air, the face home on touchdown.
    gsap.globalTimeline.resume();
    landEveryMotion();
    await settleScene();
    expect(reseatProxies().length, 'the settle flies the card home').to.be.greaterThan(0);
    expect(seatCard(wrapper).classes(), 'the seat lets go of its picture as the flight leaves').to.contain('con-deal-hold');
    landEveryMotion();
    await settleScene();
    expect(seatColumn(wrapper).exists(), 'the seat is empty once the card is home').to.eq(false);
    expect(unheld(document.querySelectorAll(startShelfFaceSelector(MERGED))), 'its face is the shelf\'s again').to.have.length(1);
  });

  /**
   * The merge's draw played out to its end — the step presenting beside the seated card, the room receded behind it —
   * and its reveal taken: the claim lets go and the ROOM starts to come back (the queue, «РАЗЫГРАНО»). Returns the
   * shelf, caught at the start of its return.
   */
  async function roomStartsBack(id: string, wrapper: ReturnType<typeof mountMerge>): Promise<HTMLElement> {
    const before = mergeView(id);
    await settleScene();
    await pressMerge(wrapper);
    const answer = answerView(id);
    const flown = runPlayedHero(answer, before);
    await settleScene(3000, 60);
    await flown;
    reconcileDrawnCards(answer.cardDrawReveals ?? []);
    await wrapper.setProps({playerView: answer});
    measurePlaces();
    const ended = startPostCommit();
    let over = false;
    void ended.then(() => {
      over = true;
    });
    for (let turn = 0; turn < 80 && !over; turn++) {
      landEveryMotion();
      await settleScene(200, 4);
    }
    expect(over, `the hero's transaction ended (it stood in «${playedHeroState.phase}»)`).to.eq(true);
    expect(seatCard(wrapper).classes(), 'the step presents beside the seated card').to.not.contain('con-deal-hold');
    // The page gives the motion no time from here: GSAP's root stands, the kernel's clock runs.
    gsap.globalTimeline.pause();
    reconcileDrawnCards([]);
    await settleScene();
    const shelf = wrapper.find('.con-start__played').element as HTMLElement;
    expect(motions(shelf), 'the shelf is coming back').to.be.greaterThan(0);
    return shelf;
  }
  const seatDeparting = (wrapper: ReturnType<typeof mountMerge>) => wrapper.find('.con-start__embedsource--departing').exists();

  /**
   * THE ROOM IS BACK BEFORE THE SEAT LETS GO — ON EVERY PAGE (FREEZE ZERO stage 3; `.claude/rules/animations.md` § A
   * MOTION IS RIGHT ON A SLOW FRAME, laws 1 and 11). The return of «РАЗЫГРАНО» was awaited through the episode's
   * wall-clock safety (`motionMs(460) + 450`): on a page that gave the motion no time it RESOLVED mid-arc — the shelf
   * still transparent — and the seat sent its card home onto a place that was not there; a faster motion setting only
   * shortened it. Now the return is a wait of the scene's flow on the motion: its bound is a ceiling that never shrinks,
   * and at the ceiling the shelf is CAUGHT UP — it stands — before the seat lets go.
   */
  it('THE ROOM IS BACK BEFORE THE SEAT LETS GO — a return the page gives no time is caught up at its ceiling, never let go mid-arc', async () => {
    previews.set(MERGED, drawingPreview(MERGED));
    const id = 'p-merge-room-ceiling';
    const wrapper = mountMerge(mergeView(id));
    const shelf = await roomStartsBack(id, wrapper);
    // Past the episode's old safety: the return has had no time at all.
    await settleScene(motionMs(470) + 450 + 200, 12);
    expect(seatDeparting(wrapper), 'the seat keeps its card while the shelf it flies home to is still away').to.eq(false);
    expect(shelf.style.opacity, 'the shelf is still away').to.eq('0');
    // The ceiling: the shelf is put where its return ends, and only then does the seat let its card go.
    await settleScene(motionCeilingMs(470) + 1400, 24);
    expect(seatDeparting(wrapper), 'the seat lets its card go once the room is back').to.eq(true);
    expect([shelf.style.opacity, shelf.style.visibility], 'the shelf stands where its return ends — caught up, not let go').to.deep.eq(['', '']);
  });

  /**
   * A RETURN THE NEXT EPISODE KILLS IS OVER (a killed tween never completes): the room is that episode's now, and the
   * scene does not hold the seat for a wall-clock safety of a motion that will never end — its wait settles on the
   * interrupt.
   */
  it('a return the next episode of its element kills is over at once — the seat is not held for a safety of a motion that will never end', async () => {
    previews.set(MERGED, drawingPreview(MERGED));
    const id = 'p-merge-room-killed';
    const wrapper = mountMerge(mergeView(id));
    const shelf = await roomStartsBack(id, wrapper);
    killDescendEpisode(shelf);
    const queue = document.querySelector('.con-start__queue');
    if (queue !== null) {
      killDescendEpisode(queue);
    }
    await settleScene(80, 4);
    expect(seatDeparting(wrapper), 'the room\'s return is over with its motion: the seat goes on').to.eq(true);
  });

  /**
   * THE MERGE TELLS ITS CORPORATION'S GAINS — and its landing scene is the pad's until it ends (the stand
   * `console-start-legacy-quick-press` met on the box, 3 of 3: «the «Наследие» row never took the ring after the
   * payment»). The merge card's play preview is asked like a corporation play's, so its press carries the merged
   * corporation's starting gains, and the played hero's RESULT BEAT flies them off the landed card onto the rail
   * («A GAIN IS SHOWN ARRIVING»; the head merged Interplanetary Cinematics with nothing told — its 20 steel a number
   * that changed). The beat stands PAST the reveal, with the proxy gone: the transaction is active, the `played-hero`
   * hold stands (what `settle` reads), and the shell's pad hurries the beat with any press — so what the PLAYER meets
   * is the deployment's own affordance: the ring stands on the purchase (the server asks for the payment), and neither
   * its pill nor the bar may offer «Оплатить» through the beat (the box's player pressed exactly that pill, and it was
   * the hero's). The Merger rule charges the 42 M€ fee in the same answer: the 30 M€ gain is no token — a held 30 read
   * the rail at 18, a number the server never held — while the 20 steel fly. The press is the deployment's once the
   * transaction has ended, and its verb comes back with it.
   */
  it('A MERGE TELLS ITS CORPORATION\'S GAINS — its landing scene stands past the reveal, and the deployment offers the next press only when it has ended', async () => {
    const GAINER = CardName.INTERPLANETARY_CINEMATICS;
    const BOUGHT = [{name: CardName.BIRDS}, {name: CardName.ANTS}];
    const id = 'p-merge-gains';
    const merge = mergeView(id);
    // The lineage stands on 60 M€; two projects were bought (their payment is the question after the merge).
    const before = {
      ...merge, cardsInHand: BOUGHT, thisPlayer: {...merge.thisPlayer, megacredits: 60, steel: 0},
      waitingFor: {...merge.waitingFor, cards: [{name: GAINER}]},
    } as unknown as PlayerViewModel;
    // Its printed start: 30 M€ and 20 steel — no draw.
    previews.set(GAINER, {
      card: GAINER, isCorporation: true, kind: 'declarative',
      branches: [{index: -1, title: '', available: true, steps: [], effects: [
        {direction: 'gain', icon: 'megacredits', amount: 30}, {direction: 'gain', icon: 'steel', amount: 20},
      ]}],
    } as unknown as ActionPreview);
    // The page's read-only readiness probe — what a driver reads of the played card's transaction.
    installConsoleReadinessProbe();
    const wrapper = mountMerge(before);
    await settleScene();
    expect(asked, 'the merge card is asked for its play preview').to.include(GAINER);
    sceneOf(wrapper).handleIntent(press('confirm'));
    await nextTick();
    expect(wrapper.emitted('submit'), 'the merge was submitted').to.have.length(1);
    expect(playedHeroState.active && playedHeroState.card, 'the hero carries the merged card').to.eq(GAINER);

    // The server's answer: the corporation on the tableau — played (+30 M€, +20 steel), THEN the Merger fee charged
    // (−42 M€): 60 → 48 — and the bought cards' payment the next question.
    const answer = {
      ...before,
      game: {...before.game, gameAge: 8},
      thisPlayer: {...ME, tableau: [{name: LINEAGE}, {name: GAINER}], megacredits: 48, steel: 20},
      waitingFor: {type: 'option', title: 'Pay for the bought cards', buttonLabel: 'Pay',
        startGamePrompt: {kind: 'corporationPay', payment: {megacredits: 6, cards: 2}}},
    } as unknown as PlayerViewModel;
    // The transport's pre-commit half (the flight to the shelf), the apply block's holds, the view, the post-commit half.
    expect(detectPlayedHero(answer), 'the server landed the card').to.not.eq(undefined);
    const flown = runPlayedHero(answer, before);
    await settleScene(3000, 60);
    await flown;
    seedPlayedHeroRewardHold(before, answer);
    await wrapper.setProps({playerView: answer});
    measurePlaces(); // the shelf face the gains are born on measures (jsdom lays nothing out)
    const ended = endPlayedHero();
    await flushPromises();

    // THE STAND: revealed on the shelf, no proxy in the air — and the scene still plays its result beat.
    expect(playedHeroState.revealed, 'the card is revealed where it landed').to.eq(true);
    expect(playedHeroState.proxy, 'no proxy is in the air').to.eq(undefined);
    expect(playedHeroState.phase, 'its result beat stands').to.eq('showing-result');
    expect(heldStock('steel'), 'the merged corporation\'s 20 steel wait for their token off the card').to.eq(20);
    expect(heldStock('megacredits'), 'its 30 M€ are no token — the fee was charged in the same answer: held, the rail read 48 − 30 = 18')
      .to.eq(0);
    // (A label is `<name>[<scope>]`.)
    const heroHolds = () => activeAnimationHoldLabels().filter((label) => label.startsWith('played-hero['));
    expect(heroHolds(), 'the landing scene holds the foreground').to.have.length(1);
    // WHAT THE PLAYER MEETS: the ring on the purchase — and no «Оплатить» offered, on the row or on the bar.
    const purchase = () => wrapper.find('.con-start__buy--focused');
    const barConfirm = () => consoleStartUi.commands.find((c) => c.control === 'confirm');
    expect(purchase().exists(), 'the ring stands on the purchase — the server asks for the payment').to.eq(true);
    expect(purchase().find('.con-start__slot-a').exists(), 'the ringed purchase offers no A while the press would be the scene\'s').to.eq(false);
    expect(barConfirm(), 'the bar names the wait, A dim').to.deep.include({label: 'Performing…', enabled: false});
    // …and a driver's «idle» reads the transaction, never the picture: no proxy is in the air, the queue still works.
    expect(startQueueBusy(), 'the queue is still working under the landing scene (`waitQueueIdle`)').to.eq(true);
    // (The scene's own gate, behind the shell's pad — which takes the press first: refused, named, nothing sent.)
    sceneOf(wrapper).handleIntent(press('confirm'));
    await nextTick();
    expect(wrapper.find('.con-start').attributes('data-start-press-refused'), 'refused while the scene stands').to.eq('hero');
    expect(wrapper.emitted('submit'), 'nothing was sent').to.have.length(1);

    // The beat plays out — its tokens on their own clock, its pauses on the kernel's: the transaction ends, the hold
    // lets go — and the next press is the payment.
    let over = false;
    void ended.then(() => {
      over = true;
    });
    for (let turn = 0; turn < 80 && !over; turn++) {
      landEveryMotion();
      await settleScene(200, 4);
    }
    expect(over, `the landing scene ended (it stood in «${playedHeroState.phase}»)`).to.eq(true);
    expect(isPlayedHeroActive(), 'the transaction has ended').to.eq(false);
    expect(heroHolds(), 'nothing holds the foreground').to.deep.eq([]);
    // The verb comes back with the press — on the row and on the bar — and the queue is idle.
    expect(startQueueBusy(), 'the queue takes presses').to.eq(false);
    expect(purchase().find('.con-start__slot-a').exists() && purchase().find('.con-start__slot-a').text(), 'the purchase offers its A again')
      .to.contain('Pay');
    expect(barConfirm()?.label, 'the bar offers the payment').to.eq('Pay');
    expect(barConfirm()?.enabled, 'lit').to.not.eq(false);
    sceneOf(wrapper).handleIntent(press('confirm'));
    await nextTick();
    expect(wrapper.find('.con-start').attributes('data-start-press-refused'), 'honoured').to.eq(undefined);
    expect(wrapper.emitted('submit')?.[1], 'the payment').to.deep.eq([{type: 'option'}]);
  });

  it('THE PRESS DECIDES ONCE where the hero lands: inside a first-action stage an undeclared draw mounts no seat for a card that flies to the shelf', async () => {
    const id = 'p-merge-in-stage';
    const wrapper = mountMerge(mergeView(id));
    await settleScene();
    // A first-action stage performing with its seat free (the stage's card already handed it over).
    consoleStartState.firstAct = {stage: 'performing', corp: LINEAGE, submitting: false};
    await nextTick();
    await pressMerge(wrapper);
    await nextTick();
    expect(seatCard(wrapper).exists(), 'the hero aims at the shelf — so no seat stands for it (its reveal there would seat a second copy)').to.eq(false);
  });

  it('AN EMERGE WITH NOTHING TO FLY IS A COUNTED DEFECT — never a silent landing of a card that did not travel', async () => {
    // jsdom lays nothing out: neither the shelf face nor the seat measures, so the reseat can fly nothing — on a start
    // that PAINTS (its fixed flight layer has the screen's box: the start is on a screen the player sees).
    const id = 'p-merge-no-geometry';
    const wrapper = mountMerge(mergeView(id));
    paintTheStart(wrapper);
    await settleScene();
    await pressMerge(wrapper);
    await landAndAnswer(wrapper, id);
    const ended = startPostCommit();
    await settleScene(3000, 60);
    await ended;
    await settleScene();
    expect(reseatProxies(), 'nothing flew').to.have.length(0);
    expect(warns.filter((w) => w.startsWith('[invariant] start-emerge:no-geometry')), 'the untold flight is ONE defect line').to.have.length(1);
    expect(seatCard(wrapper).exists(), 'the source still presides over its step (shown in place, the defect named)').to.eq(true);
  });

  it('…AND A START THAT PAINTS NOTHING TELLS NOTHING UNTOLD: no layout, no flight layer box — the emerge seats its card with no line', async () => {
    // (The bottle's whole games named `start-emerge:no-geometry` in a world with no layout — a border row, `LAYOUT_BLIND`.
    //  A start whose own fixed flight layer has no box shows no card appearing: the law `startPaintsNothing`.)
    const id = 'p-merge-paints-nothing';
    const wrapper = mountMerge(mergeView(id));
    await settleScene();
    await pressMerge(wrapper);
    await landAndAnswer(wrapper, id);
    const ended = startPostCommit();
    await settleScene(3000, 60);
    await ended;
    await settleScene();
    expect(reseatProxies(), 'nothing flew').to.have.length(0);
    expect(warns.filter((w) => w.startsWith('[invariant] start-emerge:no-geometry')), 'a screen that paints nothing shows no card appearing').to.deep.equal([]);
    expect(seatCard(wrapper).exists(), 'the source still presides over its step').to.eq(true);
  });

  it('ONE SOURCE ON THE SCREEN — a second batch in a row re-seats its own card: the head and the seat never name two (#420)', async () => {
    measurePlaces();
    const id = 'p-merge-two-batches';
    const wrapper = mountMerge(mergeView(id));
    paintTheStart(wrapper);
    await settleScene();
    await pressMerge(wrapper);
    await landAndAnswer(wrapper, id);
    const ended = startPostCommit();
    await settleScene(3000, 60);
    await ended;
    landEveryMotion();
    await settleScene(2000, 40);
    const seated = (): string | undefined => wrapper.find('[data-embed-source-slot]').attributes('data-start-seat-card');
    expect(seated(), 'premise: the first batch\'s card presides').to.eq(MERGED);
    // …another action drew for this seat meanwhile: its batch is next, and it comes on with no empty table between.
    const [first] = answerView(id).cardDrawReveals ?? [];
    const second = {...first, id: 32, source: {type: 'card', cardName: LINEAGE}, segments: [{source: {type: 'card', cardName: LINEAGE}, count: 1}]} as CardDrawRevealModel;
    reconcileDrawnCards([second]);
    for (let i = 0; i < 4; i++) {
      await settleScene(1500, 30);
      landEveryMotion();
    }
    await settleScene();
    expect(currentRevealEvent()?.id, 'premise: the second batch stands').to.eq(32);
    expect(seated(), 'the seat follows the batch').to.eq(LINEAGE);
  });

  it('A FACE THAT NEVER COMES IS ONE STALL LINE — never a NOTE, never two ceilings and an invariant for one story', async () => {
    shelfPaints = false; // a shelf that never paints the merged card
    const id = 'p-merge-no-face';
    const wrapper = mountMerge(mergeView(id));
    await settleScene();
    await pressMerge(wrapper);
    await landAndAnswer(wrapper, id);
    const ended = startPostCommit();
    await settleScene(3000, 60);
    await ended;
    await settleScene(20_000, 60);
    expect(warns.filter((w) => w.startsWith('[start-emerge]')), 'never a NOTE nobody counts').to.deep.eq([]);
    expect(warns.filter((w) => w.includes('ceiling start:emerge-face')), 'the face\'s wait says its ceiling — once').to.have.length(1);
    expect(warns.filter((w) => w.startsWith('[invariant] start-emerge:')), 'a wait that ran out is no invariant (the door\'s own contract)').to.deep.eq([]);
    expect(seatCard(wrapper).exists(), 'the source still presides over its step').to.eq(true);
  });

  /*
   * THE STEP «ОЧЕРЁДНОСТЬ» IS NO PLACE TO WAIT IN (#199 — CI's autopilot, browser game 251070, three runs of three): the
   * response that asks «which tile next» of a prelude also carries the corporation's reaction to it. The step releases
   * the deployment, the shelf with it, and nobody presides in the seat: the reactor waited 2.4 s for a face that comes
   * back only with the player's answer, and filed `wait-graph/ceiling/start:reactor-face`.
   */
  describe('a corporation answers a prelude that asks «which tile next»', () => {
    const CORP = CardName.ECOTEC;
    const PRELUDE = CardName.PROJECT_EDEN;
    function edenView(id: string, asked: boolean): PlayerViewModel {
      const tiles = [TileType.OCEAN, TileType.CITY, TileType.GREENERY];
      return {
        id,
        game: {phase: Phase.PRELUDES, generation: 1, passedPlayers: [], gameOptions: {}, gameAge: asked ? 8 : 7, undoCount: 0},
        thisPlayer: {...ME, tableau: [{name: CORP}, {name: PRELUDE}]},
        players: [ME],
        cardsInHand: [],
        waitingFor: !asked ? undefined : {
          type: 'or', title: 'Place next', buttonLabel: 'Place',
          placementOrderPrompt: {source: PRELUDE, done: [], remaining: tiles, index: 1, of: 3},
          options: tiles.map((tileType) => ({type: 'option', title: 'Tile', buttonLabel: 'Place', metadata: {tileType}})),
        },
      } as unknown as PlayerViewModel;
    }
    const startIsThePlace = () => findReactorPlace(CORP) !== undefined && (findReactorPlace(CORP) as ReactorPlace).id === 'start';

    it('the start offers its shelf to the reaction — and not while the step stands', async () => {
      const wrapper = mountMerge(edenView('p-eden-order', false));
      await settleScene();
      expect(startIsThePlace(), 'premise: the corporation lies on the shelf, the start is its place').to.eq(true);
      await wrapper.setProps({playerView: edenView('p-eden-order', true)});
      await settleScene();
      expect(wrapper.find('[data-start-order-step]').exists(), 'premise: the step stands').to.eq(true);
      expect(startIsThePlace(), 'the shelf is put away until the player answers: the stage at once').to.eq(false);
    });

    it('a reaction already waiting for the face is let go by the step, with no bound reached', async () => {
      const wrapper = mountMerge(edenView('p-eden-waits', false));
      await settleScene();
      const root = wrapper.element as HTMLElement;
      root.getBoundingClientRect = () => ({left: 0, top: 0, width: 1920, height: 1080, right: 1920, bottom: 1080, x: 0, y: 0, toJSON: () => ({})}) as DOMRect;
      let risen = false;
      void (findReactorPlace(CORP) as ReactorPlace).emergeTarget(CORP, new AbortController().signal).then(() => {
        risen = true;
      });
      await settleScene(200, 10);
      expect(risen, 'premise: no face is painted, the reaction waits for it').to.eq(false);
      await wrapper.setProps({playerView: edenView('p-eden-waits', true)});
      await settleScene(200, 10);
      expect(risen, 'the step took the shelf: nothing to wait for').to.eq(true);
      expect(warns.filter((w) => w.includes('ceiling start:reactor-face')), 'nothing ran out').to.deep.eq([]);
    });
  });
});

describe('consoleStartSceneState — the handles the start scene keeps for the PAGE (R25)', () => {
  const place = (id: string, card: CardName): ReactorPlace => ({
    id,
    standsIn: (c) => c === card,
    emergeTarget: () => Promise.resolve(),
    settleTarget: () => Promise.resolve(),
    emergedFaceEl: () => undefined,
  });

  afterEach(() => {
    retireStartReactorPlace();
    releaseStartQueueBox();
    resetReactorPlaces();
  });

  it('one start scene at a time: a second registration retires the first, the retire leaves none', () => {
    standStartReactorPlace(place('start', CardName.THARSIS_REPUBLIC));
    expect(findReactorPlace(CardName.THARSIS_REPUBLIC)?.standsIn(CardName.THARSIS_REPUBLIC)).to.eq(true);

    // The scene of a restore registers before the one it replaces is gone for good — the page keeps ONE place.
    standStartReactorPlace(place('start', CardName.CREDICOR));
    expect(findReactorPlace(CardName.THARSIS_REPUBLIC), 'the first scene\'s place is retired').to.eq(undefined);
    expect(findReactorPlace(CardName.CREDICOR)?.standsIn(CardName.CREDICOR)).to.eq(true);

    retireStartReactorPlace();
    expect(findReactorPlace(CardName.CREDICOR)).to.eq(undefined);
    retireStartReactorPlace(); // idempotent — a scene that never stood retires nothing
  });

  it('the start offers itself as a place only where a face can stand: it carries the card, the face is not buried, the scene PAINTS', () => {
    expect(startOffersReactorPlace({carries: true, buried: false, painting: true})).to.eq(true);
    expect(startOffersReactorPlace({carries: false, buried: false, painting: true}), 'not its card').to.eq(false);
    expect(startOffersReactorPlace({carries: true, buried: true, painting: true}), 'a strip under another card is no face').to.eq(false);
    // The scene yielded the screen to the board (a prelude's tile waits for the player's cell): no face of anything is
    // painted until the player has placed — the reactor rises at the stage at once, never after an eight-second wait.
    expect(startOffersReactorPlace({carries: true, buried: false, painting: false}), 'a scene that does not paint has no face to show').to.eq(false);
    // The shelf is put away for another card's embedded step (that card presides in the seat) and nothing is bringing
    // the corporation's face: «nothing is coming, the stage is right at once» (CI, CPU x4: the ceiling 8 runs of 8).
    expect(startOffersReactorPlace({carries: true, buried: false, painting: true, putAway: true}), 'a home the scene put away is no place').to.eq(false);
    expect(startOffersReactorPlace({carries: true, buried: false, painting: true, putAway: false})).to.eq(true);
    // The shelf's face is covered by a composer the PLAYER opened (a play from the hand in the opening — #199, browser
    // game 192002): no face can show until the player ends that decision, and a decision never waits on a story.
    expect(startOffersReactorPlace({carries: true, buried: false, painting: true, underDecision: true}), 'a home under the player\'s decision is no place').to.eq(false);
    expect(startOffersReactorPlace({carries: true, buried: false, painting: true, underDecision: false})).to.eq(true);
  });

  it('the queue box is observed once per box: a new box answers «solve now», the same one does not, the release lets it go', () => {
    type Observer = {cb: () => void, observed: Array<Element>, disconnected: boolean};
    const made: Array<Observer> = [];
    const host = globalThis as unknown as {ResizeObserver?: unknown};
    const before = host.ResizeObserver;
    host.ResizeObserver = class {
      private readonly record: Observer;
      constructor(cb: () => void) {
        this.record = {cb, observed: [], disconnected: false};
        made.push(this.record);
      }
      observe(el: Element): void {
        this.record.observed.push(el);
      }
      disconnect(): void {
        this.record.disconnected = true;
      }
    };
    try {
      let resized = 0;
      const first = document.createElement('div');
      const second = document.createElement('div');

      expect(observedStartQueueBox()).to.eq(undefined);
      expect(observeStartQueueBox(first, () => resized++), 'a new box').to.eq(true);
      expect(observedStartQueueBox()).to.eq(first);
      expect(made.length).to.eq(1);
      expect(made[0].observed).to.deep.eq([first]);
      made[0].cb();
      expect(resized, 'the box\'s resize reaches the scene').to.eq(1);

      expect(observeStartQueueBox(first, () => resized++), 'the box already observed').to.eq(false);
      expect(made.length, 'no second observer on one box').to.eq(1);

      // The ceremony mounted a new queue: the observer moves with it.
      expect(observeStartQueueBox(second, () => resized++)).to.eq(true);
      expect(made[0].disconnected).to.eq(true);
      expect(made[1].observed).to.deep.eq([second]);
      expect(observedStartQueueBox()).to.eq(second);

      // No queue (the ref of an unmounted element): the observer lets go and there is nothing to solve.
      expect(observeStartQueueBox(undefined, () => resized++)).to.eq(false);
      expect(made[1].disconnected).to.eq(true);
      expect(observedStartQueueBox()).to.eq(undefined);

      expect(observeStartQueueBox(first, () => resized++)).to.eq(true);
      releaseStartQueueBox();
      expect(made[2].disconnected).to.eq(true);
      expect(observedStartQueueBox()).to.eq(undefined);
    } finally {
      host.ResizeObserver = before;
    }
  });
});
