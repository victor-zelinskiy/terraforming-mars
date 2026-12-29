import {mount, VueWrapper} from '@vue/test-utils';
import {defineComponent, h, nextTick} from 'vue';
import {expect} from 'chai';
import {globalConfig} from '../getLocalVue';
import {fakePlayerViewModel, fakePublicPlayerModel} from '../testHelpers';
import ConsoleTaskHost from '@/client/components/console/ConsoleTaskHost.vue';
import {ConsoleTask} from '@/client/console/consoleTaskRouter';
import {CardName} from '@/common/cards/CardName';
import {panelCommands} from '@/client/console/consolePanelUi';
import {resetPromptSequence} from '@/client/console/promptSequence';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';

/*
 * THE TASK HOST AS A COMPONENT (`<script setup>`): it stands in a minimal honest state with no warning (the shared
 * config turns a Vue warning into a throw), a parent's ref sees exactly what the shell's pad router calls
 * (`handleIntent` — `padRouterController.ts`), and its own grammar answers the pad. What the host DECIDES is the
 * subject of the stub specs beside this one (`taskHostDecline` · `taskHostResetEpoch` · `taskHostResourcePalette` ·
 * `consoleDeltaStepper` · `consoleBuyPayStage` · `consoleBuyCost` — the functions of `consoleTaskHostLogic.ts`); the
 * mounts below also prove the PORT the component hands those functions: read through it, written through it.
 */

const A: GamepadIntent = {kind: 'press', button: 'confirm'};
const B: GamepadIntent = {kind: 'press', button: 'back'};
const RT: GamepadIntent = {kind: 'press', button: 'triggerR'};
const nav = (dir: 'up' | 'down' | 'left' | 'right'): GamepadIntent => ({kind: 'nav', dir, repeat: false});

const option = (title: string, metadata?: unknown) => ({type: 'option', title, buttonLabel: 'Confirm', metadata});
const choice = (promptId: number, options: ReadonlyArray<unknown>) =>
  ({type: 'or', title: 'Select one option', buttonLabel: 'Confirm', promptId, options} as unknown as PlayerInputModel);

function viewOf(waitingFor: PlayerInputModel): PlayerViewModel {
  const thisPlayer = fakePublicPlayerModel({megacredits: 12});
  return fakePlayerViewModel({thisPlayer, players: [thisPlayer], waitingFor} as Partial<PlayerViewModel>);
}

const CHOICE: ConsoleTask = {kind: 'choice', flavor: 'generic'};

/** What the specs read of the host's own state (`wrapper.vm` reaches the setup state in a test build). */
type HostState = {
  handleIntent(intent: GamepadIntent): void,
  focusIdx: number,
  armed: boolean,
  value: number,
};

function mountHost(waitingFor: PlayerInputModel, task: ConsoleTask = CHOICE): VueWrapper {
  return mount(ConsoleTaskHost, {...globalConfig, props: {playerView: viewOf(waitingFor), task}});
}

const stateOf = (wrapper: VueWrapper): HostState => wrapper.vm as unknown as HostState;

describe('ConsoleTaskHost', () => {
  // A standing plate presents itself to the press's decision sequence (module state) — hand it back clean.
  afterEach(() => resetPromptSequence());

  it('stands a generic choice — the question in the head, one row per answer, its verbs on the command bar', async () => {
    const wrapper = mountHost(choice(1, [option('Gain 3 plants'), option('Gain 2 steel')]));
    await nextTick();
    const root = wrapper.find('.con-task-host');
    expect(root.exists()).is.true;
    expect(root.attributes('role')).to.eq('dialog');
    expect(root.attributes('aria-label')).to.eq('Select one option');
    expect(root.classes(), 'standalone: the workspace-family marker').to.include('con-ws');
    expect(wrapper.find('.con-prompt-head__title').text()).to.eq('Select one option');
    expect(wrapper.text()).to.include('Gain 3 plants').and.to.include('Gain 2 steel');
    // The contract is published to the shell's ONE command bar — and taken back with the host.
    expect((panelCommands('taskHost') ?? []).map((c) => c.control)).to.include('back');
    wrapper.unmount();
    expect(panelCommands('taskHost')).to.eq(undefined);
  });

  it('exposes exactly `handleIntent` — what the shell\'s pad router calls through the surface registry', () => {
    const Host = defineComponent({
      render() {
        return h('div', [h(ConsoleTaskHost, {ref: 'child', playerView: viewOf(choice(2, [option('a'), option('b')])), task: CHOICE})]);
      },
    });
    const host = mount(Host, {...globalConfig});
    const child = host.vm.$refs.child as Record<string, unknown>;
    expect(Object.keys(child)).to.deep.eq(['handleIntent']);
    expect(child.handleIntent).to.be.a('function');
    // …and it IS the input path: a d-pad step through the parent's ref moves the host's cursor.
    (child.handleIntent as (intent: GamepadIntent) => void)(nav('down'));
    expect(stateOf(host.findComponent(ConsoleTaskHost)).focusIdx).to.eq(1);
  });

  it('a generic choice is select → confirm: A arms the focused row, A again answers it — once', () => {
    const wrapper = mountHost(choice(3, [option('Gain 3 plants'), option('Gain 2 steel')]));
    const host = stateOf(wrapper);
    host.handleIntent(nav('down'));
    host.handleIntent(A);
    expect(host.armed, 'the first A only arms').is.true;
    expect(wrapper.emitted('submit')).to.eq(undefined);
    host.handleIntent(A);
    expect(wrapper.emitted('submit')).to.deep.eq([[{type: 'or', index: 1, response: {type: 'option'}}]]);
    // The answer is in flight: another press sends nothing.
    host.handleIntent(A);
    host.handleIntent(A);
    expect(wrapper.emitted('submit')).to.have.length(1);
  });

  // Inventors' Guild with 1 M€ in hand: the server lets nothing be chosen (`max 0`), and «Select» stood lit over the card — pressed three times, taken and
  // answered with nothing (the pilot's game 314046).
  for (const {what, max, picks, lit} of [
    {what: 'no seat at all: nothing may be chosen', max: 0, picks: 0, lit: [false, false]},
    {what: 'one seat changes hands', max: 1, picks: 1, lit: [true, true]},
    {what: 'full seats: only the picked one can be given back', max: 2, picks: 2, lit: [true, false]},
  ]) {
    it(`A over a card of a purchase is lit only when it would change the pick — ${what}`, async () => {
      const cards = [CardName.ANTS, CardName.BIRDS, CardName.FISH].map((name) => ({name}));
      const wrapper = mountHost({type: 'card', title: 'Select card(s) to buy', buttonLabel: 'Buy', promptId: 21, cards, min: 0, max} as unknown as PlayerInputModel,
        {kind: 'cardSelect', mode: 'buy'} as unknown as ConsoleTask);
      await nextTick();
      // (Read off the host's own rule, past the deal its row is still arriving by: the bar says «Skip» while it plays.)
      const host = wrapper.vm as unknown as {focusIdx: number, picks: Array<CardName>, focusRefused: boolean};
      host.picks = [CardName.ANTS, CardName.BIRDS].slice(0, picks);
      const litOver = async (at: number): Promise<boolean> => {
        host.focusIdx = at;
        await nextTick();
        return !host.focusRefused;
      };
      expect([await litOver(0), await litOver(2)]).to.deep.eq(lit);
      wrapper.unmount();
    });
  }

  /* The pilot's game 315205, 2026-12-28: Inventors' Guild bought a card for three M€, and the only figure on the page that named the pool was another action's «+1». */
  it('a purchase names the pool it takes from: nothing before a pick, the wallet\'s «now → then» after it', async () => {
    const cards = [CardName.ANTS, CardName.BIRDS].map((name) => ({name}));
    const wrapper = mountHost({type: 'card', title: 'Select card(s) to buy', buttonLabel: 'Buy', promptId: 22, cards, min: 0, max: 2} as unknown as PlayerInputModel,
      {kind: 'cardSelect', mode: 'buy'} as unknown as ConsoleTask);
    await nextTick();
    const promised = (): Array<Array<string | undefined>> => wrapper.findAll('[data-chip-pool]').map((el) => ['data-chip-pool', 'data-chip-now', 'data-chip-then'].map((name) => el.attributes(name)));
    expect(promised()).to.deep.eq([]);
    const host = wrapper.vm as unknown as {picks: Array<CardName>, megacreditsOnHand: number, buyCostPerCard: number};
    host.picks = [CardName.ANTS];
    await nextTick();
    expect(promised()).to.deep.eq([['stock/megacredits', `${host.megacreditsOnHand}`, `${host.megacreditsOnHand - host.buyCostPerCard}`]]);
    wrapper.unmount();
  });

  it('the COMMIT never leaves the bar — a one-unit distribution keeps «X» beside A and B (the bottle\'s Philares, the handheld bar)', async () => {
    const gain = {type: 'resources', title: 'Gain 1 standard resource', buttonLabel: 'Confirm', promptId: 9, count: 1} as unknown as PlayerInputModel;
    const wrapper = mountHost(gain, {kind: 'distribute', mode: 'resources'});
    await nextTick();
    const bar = panelCommands('taskHost') ?? [];
    expect(bar.find((c) => c.control === 'confirm')?.label, 'one unit: A places it').to.eq('Add here');
    const commit = bar.find((c) => c.control === 'secondary');
    expect(commit, 'X is the layout\'s commit').to.not.eq(undefined);
    expect(commit?.priority, 'kept like A and B — a narrow bar dropped it first').to.eq(0);
    wrapper.unmount();
  });

  it('A is OFFERED only where it is taken for something: grey over a candidate that may not be chosen, and over one more where every place is taken', async () => {
    const pick = (max: number) => ({
      type: 'card', title: 'Select card', buttonLabel: 'Select', promptId: 12, min: 1, max, cards: [{name: CardName.FISH}, {name: CardName.BIRDS}, {name: CardName.PETS}],
      disabledCards: [{name: CardName.LIVESTOCK, isDisabled: true, disabledReason: 'Not enough resources on this card'}],
      showOnlyInLearnerMode: false, selectBlueCardAction: false, showOwner: false, showSelectAll: false,
    } as unknown as PlayerInputModel);
    // (The host's own bar, before the settle of a fresh question greys every verb for a moment.)
    const offered = async (of: VueWrapper): Promise<boolean> => {
      await nextTick();
      const bar = (of.vm as unknown as {baseFootCommands: ReadonlyArray<{control: string, label: string, enabled?: boolean}>}).baseFootCommands;
      return bar.find((c) => c.control === 'confirm' && /^(?:Select|Deselect)$/.test(c.label))?.enabled === true;
    };
    const one = mountHost(pick(1), {kind: 'cardSelect', mode: 'target'} as unknown as ConsoleTask);
    await nextTick();
    stateOf(one).handleIntent(A); // (any press ends the deal of the cards, and is nothing more)
    await nextTick();
    expect(await offered(one), 'a card that may be chosen').to.eq(true);
    stateOf(one).focusIdx = 3;
    expect(await offered(one), 'the refused one, shown with its reason').to.eq(false);
    stateOf(one).handleIntent(A);
    expect(one.emitted('submit'), 'and nothing is sent for it').to.eq(undefined);
    one.unmount();
    const two = mountHost(pick(2), {kind: 'cardSelect', mode: 'target'} as unknown as ConsoleTask);
    await nextTick();
    stateOf(two).handleIntent(A);
    (two.vm as unknown as {picks: Array<CardName>}).picks = [CardName.FISH, CardName.BIRDS];
    stateOf(two).focusIdx = 1;
    expect(await offered(two), 'a chosen one may be given back').to.eq(true);
    stateOf(two).focusIdx = 2;
    expect(await offered(two), 'a third, where two are asked and two are chosen').to.eq(false);
    two.unmount();
  });

  it('B sets the question aside — `defer`, nothing answered', () => {
    const wrapper = mountHost(choice(4, [option('a'), option('b')]));
    stateOf(wrapper).handleIntent(B);
    expect(wrapper.emitted('defer')).to.have.length(1);
    expect(wrapper.emitted('submit')).to.eq(undefined);
  });

  it('an optional choice declines on RT and its refusal is no row (the decline, read through the host\'s port)', async () => {
    const wrapper = mountHost(choice(5, [
      option('Remove from red', {player: {color: 'red'}}),
      option('Do not remove', {kind: 'skip'}),
      option('Remove from green', {player: {color: 'green'}}),
    ]));
    await nextTick();
    expect(wrapper.text()).to.include('Remove from red').and.to.include('Remove from green');
    expect(wrapper.find('[data-choice-skip="1"]').exists(), 'the refusal left the rows').is.false;
    // The bar names it on RT, just before the way back.
    const bar = panelCommands('taskHost') ?? [];
    const at = bar.findIndex((c) => c.control === 'triggerR');
    expect(bar[at]?.label).to.eq('Do not remove');
    expect(bar[at + 1]?.control).to.eq('back');
    stateOf(wrapper).handleIntent(RT);
    expect(wrapper.emitted('submit')).to.deep.eq([[{type: 'or', index: 1, response: {type: 'option'}}]]);
  });

  it('the Hydronetwork stepper dials along the server\'s sparse list (the dial writes the host\'s state through the port)', () => {
    const steps = {type: 'deltaProject', title: 'Move the marker', buttonLabel: 'Move', promptId: 6, validSteps: [3, 1]} as unknown as PlayerInputModel;
    const wrapper = mountHost(steps, {kind: 'amount', flavor: 'delta'});
    const host = stateOf(wrapper);
    expect(host.value, 'opens at the safe floor').to.eq(1);
    host.handleIntent(nav('right'));
    expect(host.value, 'up from 1 skips the blocked 2').to.eq(3);
    host.handleIntent(nav('right'));
    expect(host.value, 'clamped at the top').to.eq(3);
    host.handleIntent(nav('left'));
    expect(host.value).to.eq(1);
    host.handleIntent(A);
    expect(wrapper.emitted('submit')).to.deep.eq([[{type: 'deltaProject', amount: 1}]]);
  });

  /* The rare state's own picture, 2026-12-28: «how much energy to spend — 3» under the energy's icon, of a seat that has one, beside a chip «модульные гидрозатворы». */
  it('an advance paid with more than energy is dialled in STEPS: no energy over the figure, and the card it takes from by its name as printed', async () => {
    const payments = [{energy: 1, steel: 0, cardSteel: 0}, {energy: 1, steel: 1, cardSteel: 1}];
    const wrapper = mountHost({type: 'deltaProject', title: 'Move the marker', buttonLabel: 'Move', promptId: 6, validSteps: [1, 3], payments} as unknown as PlayerInputModel,
      {kind: 'amount', flavor: 'delta'});
    stateOf(wrapper).handleIntent(nav('right'));
    await nextTick();
    expect(wrapper.find('.con-task__stepper-value').text()).to.eq('3');
    expect(wrapper.find('.con-task__stepper .resource_icon--energy').exists(), 'the figure counts no energy').to.eq(false);
    expect(wrapper.find('.con-task__stepper [data-dial-glyph="hydronetwork"]').exists(), 'it counts the stages of the track').to.eq(true);
    expect(wrapper.findAll('.con-task__stepper-formula .action-effect-chip')).to.have.length(3);
    const named = wrapper.find('.con-task__stepper-formula .action-effect-chip__note');
    expect(named.text()).to.eq('Modular Floodgates');
    expect(named.classes(), 'a name keeps its case').to.include('action-effect-chip__note--sentence');
  });

  it('…and one that is paid with energy alone keeps the energy\'s own dial', () => {
    const wrapper = mountHost({type: 'deltaProject', title: 'Move the marker', buttonLabel: 'Move', promptId: 6, validSteps: [1]} as unknown as PlayerInputModel, {kind: 'amount', flavor: 'delta'});
    expect(wrapper.find('.con-task__stepper .resource_icon--energy').exists()).to.eq(true);
    expect(wrapper.find('[data-dial-glyph]').exists()).to.eq(false);
  });
});
