/*
 * THE CONSOLE SHELL AS A `<script setup>` COMPONENT (V3 wave 4 — docs/claude/vapor/RECIPES.md § R8, «a `setup()` that
 * returns ONE composition»).
 *
 * The shell is a template over `useConsoleShell(props)`. What this spec pins is the SEAM between the two — the part
 * no guard of the source can see and every e2e spec only shows as «the whole game is broken»:
 *  · the script takes the composition apart into the names the template reads, and the template resolves them (a
 *    name missing from the destructure renders nothing and warns — the mount below fails on a warning);
 *  · the template's own four refs (`ref="conRootEl"` …) reach the COMPOSITION by name (`useTemplateRef` inside
 *    `composeShellMembers`) with no binding of the SFC between them — proven by an effect only the bound root can
 *    have: the `.con-ws` presence bridge is installed ON that root at mount and flips its class.
 * Every child is a stub: the surfaces have specs of their own, and the game screen as a whole is the e2e suite's.
 */
import {expect} from 'chai';
import {shallowMount} from '@vue/test-utils';
import {nextTick, watch} from 'vue';
import {globalConfig} from '../getLocalVue';
import {fakeGameModel, fakePlayerViewModel} from '../testHelpers';
import ConsoleShell from '@/client/components/console/ConsoleShell.vue';
import {endConsoleSession} from '@/client/console/session/consoleSession';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {holdStartScene, releaseStartScene, startSceneHeld} from '@/client/console/consoleStartState';
import {collapseWorkspaceStack, resetWorkspaceStack, workspaceFrameMounted, workspaceFrameParked} from '@/client/console/consoleWorkspaceStack';
import {bonusGainStands, noteBonusGainRows, resetBonusGainReward, seedBonusGainRewardHold} from '@/client/console/startBonusGain';
import {resetPresentationLedger} from '@/client/console/presentationLedger';
import {clearPanelRewardHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {setStoryWorld, storyBookSnapshot} from '@/client/console/story/storyBook';
import {planetFocusState, resetPlanetFocus} from '@/client/console/planetFocus';
import {blockingHoldsPlaying} from '@/client/components/presentation/animationHold';
import {ACTION_MENU_NEXT_TITLE} from '@/common/inputs/actionMenuTitles';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {causeOf} from '@/common/diagnostics/cause';

async function settle(): Promise<void> {
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

describe('ConsoleShell — a template over ONE composition', function() {
  // The whole game screen's composition is built per mount — a budget for that, not a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);

  afterEach(() => {
    endConsoleSession();
    document.documentElement.classList.remove('console-native');
  });

  function mountShell() {
    const playerView = fakePlayerViewModel({game: fakeGameModel({gameAge: 1})});
    return shallowMount(ConsoleShell, {...globalConfig, props: {playerView}, attachTo: document.body});
  }

  it('mounts on its root: the template resolves every name the script takes from the composition', async () => {
    const wrapper = mountShell();
    await settle();
    expect(wrapper.element.classList.contains('con-root'), 'the root is the shell\'s own element').to.equal(true);
    expect(wrapper.find('.con-main').exists(), 'the central column stands').to.equal(true);
    expect(document.documentElement.classList.contains('console-native'), 'the composition ran: the surface is console-native').to.equal(true);
    wrapper.unmount();
  });

  it('the template\'s own refs reach the composition BY NAME: the presence bridge stands on the bound root', async () => {
    const wrapper = mountShell();
    await settle();
    const root = wrapper.element as HTMLElement;
    expect(root.classList.contains('con-root--ws-open'), 'no workspace surface yet').to.equal(false);
    // A workspace surface appears under the root: only a bridge installed on THIS element can see it.
    const surface = document.createElement('div');
    surface.className = 'con-ws';
    root.appendChild(surface);
    await settle();
    await settle();
    expect(root.classList.contains('con-root--ws-open'), 'the bridge observes the root the template named `conRootEl`').to.equal(true);
    wrapper.unmount();
  });

  it('exposes nothing: a holder of its ref reaches no member (the app only mounts it)', async () => {
    const wrapper = mountShell();
    await settle();
    const exposed = (wrapper.vm.$ as unknown as {exposed: Record<string, unknown> | null}).exposed;
    expect(exposed === null || Object.keys(exposed).length === 0, 'no `defineExpose`').to.equal(true);
    wrapper.unmount();
  });
});

/*
 * THE OPENING FOLDED WHILE «ФОРА»'s GAIN IS OWED — the start controller's wiring, in the shell's own composition (the
 * scene is a stub: nothing of its own lets the hold go, as for a parked scene, which is unmounted).
 *
 * The box's night pass, game 5122: «Фора»'s window closed on the board (an ocean), the start came back on its lifetime
 * hold to pay the gain out of its shelf, and the player pressed B on it — a B that could only act after the ocean's own
 * transaction (the pad is inert while `tile-placement` holds), and in the window the placement camera's exit follows it
 * with (`planet-focus`: a blocking hold the pad lets B through, the board not watchable before its scales are readable,
 * so the park's edge runs no ledger pass). The orphan path (`startHoldOrphaned`, #128) lets the parked scene's hold go
 * in that flush: with the opening over by the server's word and the bonus stage already cleared by the window's close,
 * the anchor dies and the park's rule drops the frame — the gain's stage vanishes under it, and its end, when the player
 * opened the hand, named the hand (the field's one line).
 * THE LAW: the orphan path stands in for the scene's own release, so it waits for what that release waits for — a gain
 * owed or flying (`bonusGainStands`). While the gain stands, the parked start is its stage; the hold goes after it.
 */
describe('ConsoleShell — the opening folded while «Фора»\'s gain is owed (`startController.startHoldOrphaned`)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  let clock: ManualFlowClock;
  let said: Array<string> = [];
  const warn = console.warn;
  const STEEL = {resource: 'steel' as const, amount: 2, index: 1};
  const MC = {resource: 'megacredits' as const, amount: 6, index: 2, perCardInHand: 2};
  const bonusView = (opts: {bonus?: number, hand?: number, gains?: boolean} = {}): PlayerViewModel => ({
    thisPlayer: {bonusActions: opts.bonus ?? 0, bonusActionSource: CardName.HEAD_START},
    cardsInHand: new Array(opts.hand ?? 0).fill(0).map((_, i) => ({name: `card-${i}`})),
    waitingFor: opts.gains !== true ? undefined : {
      type: 'or', title: 'Take your next action', options: [],
      bonusActionPrompt: {source: CardName.HEAD_START, remaining: opts.bonus ?? 1, granted: 2, gains: [STEEL, MC]},
    },
  }) as unknown as PlayerViewModel;

  beforeEach(() => {
    clock = createManualClock(1_000);
    setFlowClock(clock);
    setStoryWorld({layout: true});
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.warn = warn;
    resetPlanetFocus();
    resetBonusGainReward();
    resetPresentationLedger();
    clearPanelRewardHold();
    releaseStartScene();
    resetWorkspaceStack();
    endConsoleSession();
    document.documentElement.classList.remove('console-native');
    setStoryWorld({layout: true});
    setFlowClock(undefined);
  });

  it('B on the returning start with the gain still owed: the parked start STAYS the gain\'s stage — its end names the park, and only then the hold lets go and the frame drops', async () => {
    // The generation-1 action menu, nothing of the opening on its ledgers: the opening is over by the server's word.
    const menu = fakePlayerViewModel({game: fakeGameModel({gameAge: 1}),
      waitingFor: {type: 'or', title: ACTION_MENU_NEXT_TITLE, options: []} as unknown as PlayerViewModel['waitingFor']});
    const wrapper = shallowMount(ConsoleShell, {...globalConfig, props: {playerView: menu}, attachTo: document.body});
    await settle();
    // The start comes back on its lifetime hold (the window closed on the board).
    holdStartScene();
    await settle();
    expect(workspaceFrameMounted('start'), 'the held start stands on the live stack').to.equal(true);
    // …and the window's close promised «Фора»'s gain (the story the start is to pay out of its shelf).
    noteBonusGainRows(bonusView({bonus: 1, gains: true}));
    seedBonusGainRewardHold(bonusView({bonus: 1}), bonusView({hand: 3}));
    expect(bonusGainStands(), 'the gain is owed').to.equal(true);
    // The placement's camera lands back (its exit — the hold the field's B came under): the board is not watchable yet.
    planetFocusState.phase = 'exiting';
    expect(blockingHoldsPlaying(), 'the camera\'s exit holds the screen').to.include('planet-focus');
    const frameNow = (): string => workspaceFrameMounted('start') ? 'live' : workspaceFrameParked('start') ? 'parked' : 'gone';
    const pair = (): string => `${bonusGainStands() ? 'owed' : 'ended'}:${frameNow()}`;
    // B — the start is folded into the park. EVERY STATE the pair passes through from here, as it happens: a sync watcher
    // sees each write, even inside the one flush the shell's reactions run in.
    collapseWorkspaceStack();
    const seen: Array<string> = [pair()];
    const stop = watch(pair, (state) => {
      seen.push(state);
    }, {flush: 'sync'});
    await settle();
    // (The board is not watchable on the park's edge: the stub scene asks nothing — the gain is the ledger's next look's.)
    for (let left = 1_000; left > 0 && bonusGainStands(); left -= 50) {
      clock.advance(50);
      await settle();
    }
    stop();
    expect(seen[0], 'the press parked the start under the owed gain').to.equal('owed:parked');
    expect(seen.filter((state) => state === 'owed:gone'), `the gain's stage never vanishes while the gain is owed — what stood: ${seen.join(' → ')}`).to.deep.equal([]);
    const stories = said.filter((line) => line.startsWith('[story]'));
    expect(stories, `one end, naming the park — what stood: ${seen.join(' → ')}`).to.have.length(1);
    expect(stories[0]).to.match(/^\[story\] untold token:start-bonus — covered, shown ticked — the player set the start workspace aside \(planned: /);
    expect(causeOf(stories[0], 'warn')?.tier).to.equal('planned');
    expect(storyBookSnapshot().open, 'the story is over').to.deep.equal({});
    // …and only then the hold lets go: the anchor dies, the park's rule drops the frame.
    expect(startSceneHeld(), 'the hold went after the gain').to.equal(false);
    expect(seen.slice(-2), 'the gain ended in the park, then the frame went').to.deep.equal(['ended:parked', 'ended:gone']);
    wrapper.unmount();
  });
});
