import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {nextTick} from 'vue';
import {globalConfig} from '../getLocalVue';
import ConsoleActionComposer from '@/client/components/console/ConsoleActionComposer.vue';
import {abortConsoleActionCommit, resetActionCommit} from '@/client/console/consoleActionCommit';
import {beginAwaitingHandoff, clearAwaitingHandoff} from '@/client/console/surfaceMotion/surfaceMotionState';
import {pressesCanBeMade} from '@/client/console/transport/pressUnwind';
import {announceSubmitTicket} from '@/client/console/transport/submitTicket';

/*
 * FREEZE ZERO · #290, ITS SECOND ROAD — the proof replay of the first cure (CI's Autopilot 48220686804, game 192003):
 * «[story] untold token:rail-reward — no-source, shown ticked — action-commit:Frontier Labs: nothing on screen to be
 * born on — card-resource:mech+1», and at 418 s «Activate action: SelectCard not found in waitingFor tree». Both walks:
 * the player confirms Frontier Labs («5 M€ → +1 to a card; draw a card»); its DRAW is a result the workspace HOSTS, so
 * the shell's resolution takes the claimed path and clears the awaiting hand-off AT the answer
 * (`outcomeController.resolveAnsweredCommit`) — the composer stays, the record of what was sent, its rail half still
 * flying off it. The composer's view watcher read «no hand-off» as «the prompt moved on» and re-armed its CTA: the bar
 * offered «A Подтвердить выполнение» under «Выполнение», the pilot's A confirmed the spent action again, the host
 * found it no longer offered (or no action menu at all) and folded the composer back (`closeComposer`) under the
 * commit's own tokens. Past an ANSWER the CTA stays «Выполняется…»; a press that did not land still rolls it back.
 */
const GlyphStub = {name: 'GamepadGlyph', props: ['control'], template: '<i class="glyph-stub" />'};

function playerView(gameAge: number): any {
  return {
    id: 'p1',
    thisPlayer: {color: 'blue', name: 'Me', megacredits: 47, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0, tableau: []},
    players: [{color: 'blue', name: 'Me', tableau: []}],
    game: {generation: 3, gameAge, undoCount: 0},
    cardsInHand: [],
  };
}

function entryFor(cardName: string) {
  return {
    group: {key: cardName, cardName, isCorporation: false, isDisabled: false, nodes: [{key: cardName + '#0', actionNode: undefined, renderRoot: undefined, text: undefined}]},
    cardName,
    isCorporation: false,
    state: {status: 'available', activatable: true, reasons: [], softReason: undefined},
  } as any;
}

function barePreview(card: string): any {
  return {card, isCorporation: false, kind: 'dynamic', branches: [{index: -1, title: '', available: true, renderKeys: [], effects: [], steps: []}]};
}

describe('#290 — an answered commit keeps its composer\'s CTA locked (the claimed path clears the hand-off at the answer)', () => {
  let free = true;
  let confirmed = 0;
  /** The spec's own submit ends with its row — no ticket is left on the wire for the next test. */
  let endSubmit: () => void = () => {};
  const warn = console.warn;

  beforeEach(() => {
    free = true;
    confirmed = 0;
    pressesCanBeMade(() => free);
    console.warn = () => {};
  });
  afterEach(async () => {
    endSubmit();
    endSubmit = () => {};
    free = true;
    clearAwaitingHandoff();
    await settleTasks();
    console.warn = warn;
    pressesCanBeMade(undefined);
    resetActionCommit();
  });

  async function settleTasks(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await Promise.resolve();
      await nextTick();
    }
  }

  /** The composer as «Действия карт» mounts it; its holder SENDS, as the shell does (the hand-off, the funnel, the ticket). */
  function mountComposer() {
    return mount(ConsoleActionComposer, {
      ...globalConfig,
      global: {...globalConfig.global, stubs: {GamepadGlyph: GlyphStub}},
      props: {
        playerView: playerView(1),
        entry: entryFor('Frontier Labs'),
        preview: barePreview('Frontier Labs'),
        nodeIndex: 0,
        publishCommands: true,
        onConfirm: () => {
          confirmed++;
          // (`onCardActionsSubmitBatch`: the awaiting hand-off, then the submit in the press's own task.)
          beginAwaitingHandoff('action-composer', {gameAge: 1, undoCount: 0});
          free = false;
          announceSubmitTicket({accepted: true, id: `submit#spec-290b-${confirmed}`, settled: new Promise((resolve) => {
            endSubmit = () => resolve({id: `submit#spec-290b-${confirmed}`, status: 'applied'});
          })});
        },
      } as never,
    });
  }

  type Vm = {selectedPos: number, submitting: boolean, submit(): void};

  async function press(wrapper: ReturnType<typeof mountComposer>): Promise<void> {
    const vm = wrapper.vm as unknown as Vm;
    vm.selectedPos = 0;
    await nextTick();
    vm.submit();
    await settleTasks();
  }

  /** THE ANSWER LANDS on the claimed path: the shell clears the hand-off, the submit settles, the new view arrives. */
  async function answerOnTheClaimedPath(wrapper: ReturnType<typeof mountComposer>): Promise<void> {
    clearAwaitingHandoff();
    endSubmit();
    endSubmit = () => {};
    free = true;
    await wrapper.setProps({playerView: playerView(2)} as never);
    await settleTasks();
  }

  it('the answer lands with the hand-off gone: the CTA stays «Выполняется…» and a second A reaches nobody', async () => {
    const wrapper = mountComposer();
    try {
      await press(wrapper);
      expect(confirmed, 'the premise: the press reached the holder').eq(1);
      expect((wrapper.vm as unknown as Vm).submitting, 'the premise: the CTA is locked while the answer is awaited').eq(true);
      await answerOnTheClaimedPath(wrapper);
      expect((wrapper.vm as unknown as Vm).submitting, 'past the answer the CTA stays locked — the composer is the record of what was sent').eq(true);
      await press(wrapper);
      expect(confirmed, 'a second A confirms nothing: the spent action is never sent again, the composer never folded under its tokens').eq(1);
    } finally {
      wrapper.unmount();
    }
  });

  it('…and a press that did NOT land still gives the setup back (the refusal rolls the commit back)', async () => {
    const wrapper = mountComposer();
    try {
      await press(wrapper);
      clearAwaitingHandoff();
      endSubmit();
      endSubmit = () => {};
      free = true;
      abortConsoleActionCommit();
      await settleTasks();
      expect((wrapper.vm as unknown as Vm).submitting, 'refused: the CTA is re-armed').eq(false);
      await press(wrapper);
      expect(confirmed, 'the player may confirm again').eq(2);
    } finally {
      wrapper.unmount();
    }
  });
});
