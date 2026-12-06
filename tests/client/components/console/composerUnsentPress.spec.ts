import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {nextTick} from 'vue';
import {globalConfig} from '../getLocalVue';
import ConsoleActionComposer from '@/client/components/console/ConsoleActionComposer.vue';
import {actionCommitState, resetActionCommit} from '@/client/console/consoleActionCommit';
import {pressesCanBeMade} from '@/client/console/transport/pressUnwind';
import {announceSubmitTicket} from '@/client/console/transport/submitTicket';

/*
 * #323 — `press-arm:console-action-commit` (the autopilot's player world, game ap0:206003): the composer arms the commit
 * at the press, BEFORE its holder decides, and the holder may still send nothing — the prompt moved on while composing,
 * the card no longer offered: it folds the composer and returns. The arm then stood for a press with no submit, nobody's
 * («a later press would have undone it»), the impulse playing for an action never sent. Read through the real composer:
 * a press whose holder sends nothing takes back what it armed, in its own task; a press whose holder sends keeps it.
 */
const GlyphStub = {name: 'GamepadGlyph', props: ['control'], template: '<i class="glyph-stub" />'};

const PLAYER_VIEW: any = {
  id: 'p1',
  thisPlayer: {color: 'blue', name: 'Me', megacredits: 47, steel: 0, titanium: 0, plants: 0, energy: 0, heat: 0, tableau: []},
  players: [{color: 'blue', name: 'Me', tableau: []}],
  game: {generation: 1},
  cardsInHand: [],
};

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


describe('#323 — a press that sends nothing takes back what it armed (the action commit)', () => {
  let said: Array<string> = [];
  let free = true;
  let confirmed = 0;
  /** The spec's own submit ends with its row — no ticket is left on the wire for the next test. */
  let endSubmit: () => void = () => {};
  const warn = console.warn;

  beforeEach(() => {
    said = [];
    free = true;
    confirmed = 0;
    pressesCanBeMade(() => free);
    console.warn = (...args: Array<unknown>) => {
      said.push(String(args[0]));
    };
  });
  afterEach(async () => {
    endSubmit();
    endSubmit = () => {};
    free = true;
    await settleTasks();
    console.warn = warn;
    pressesCanBeMade(undefined);
    resetActionCommit();
  });

  function mountComposer(onConfirm: () => void) {
    const wrapper = mount(ConsoleActionComposer, {
      ...globalConfig,
      global: {...globalConfig.global, stubs: {GamepadGlyph: GlyphStub}},
      props: {
        playerView: PLAYER_VIEW,
        entry: entryFor('Development Center'),
        preview: barePreview('Development Center'),
        nodeIndex: 0,
        publishCommands: true,
        onConfirm: () => {
          confirmed++;
          onConfirm();
        },
      } as never,
    });
    return wrapper;
  }

  /** The press: the composer's own confirm (`submit` — what A runs on a selected branch). */
  async function press(wrapper: ReturnType<typeof mountComposer>): Promise<void> {
    const vm = wrapper.vm as unknown as {selectedPos: number, submit(): void};
    vm.selectedPos = 0;
    await nextTick();
    vm.submit();
  }

  async function settleTasks(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await Promise.resolve();
      await nextTick();
    }
  }

  it('the holder sends NOTHING (the prompt moved on, the card withdrawn): nothing is left armed for nobody, the commit is rolled back', async () => {
    const wrapper = mountComposer(() => {/* folds and returns — no submit */});
    try {
      await press(wrapper);
      await settleTasks();
      expect(confirmed, 'the press reached the holder').to.equal(1);
      expect(said.filter((line) => line.includes('press-arm:console-action-commit')), 'no orphan arm').to.deep.equal([]);
      expect(actionCommitState.active, 'the commit is taken back with the press').to.equal(false);
    } finally {
      wrapper.unmount();
    }
  });

  it('the holder SENDS: the commit stands for its press — nothing is taken back, nothing is said', async () => {
    const wrapper = mountComposer(() => {
      // (the submit goes out in the press's own task, as the transport makes it: the funnel busy, its ticket announced)
      free = false;
      announceSubmitTicket({accepted: true, id: 'submit#spec-323', settled: new Promise((resolve) => {
        endSubmit = () => resolve({id: 'submit#spec-323', status: 'applied'});
      })});
    });
    try {
      await press(wrapper);
      await settleTasks();
      expect(confirmed).to.equal(1);
      expect(said.filter((line) => line.includes('press-arm:')), 'the arm is the submit\'s').to.deep.equal([]);
      expect(actionCommitState.active, 'the commit plays for the press that went out').to.equal(true);
    } finally {
      wrapper.unmount();
    }
  });
});
