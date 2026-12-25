import {expect} from 'chai';
import {dispatchConsoleIntent, registerConsoleIntentHandler} from '@/client/console/consoleRouter';
import {inputEchoSnapshot, resetInputEchoForTest} from '@/client/console/inputEcho';
import {noteInputAbsorbed, registerInputAbsorber, resetInputAbsorbForTest} from '@/client/console/inputAbsorb';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';

/*
 * THE PAGE WITNESSES AN A (contract 2 — the unanswered intent — in its second form). The first form judged a taken A
 * by the supervisor's picture (the stack, the bar, the focus): an A answers BELOW it — a card picked is a class on its
 * slot, a card flying is a tween's style — and the bottle's whole run filed answering presses as «unanswered» on seven
 * files. The echo now reads the page: any mutation of the document from before the press's handler to its answer (the
 * press's task and two painted frames of the kernel's clock) is the press doing something.
 */
describe('a taken A is judged by the page it changed (contract 2\'s witness)', () => {
  let clock: ManualFlowClock;
  const A: GamepadIntent = {kind: 'press', button: 'confirm'};
  let slot: HTMLElement;

  async function answer(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    clock.advance(16);
    clock.advance(16);
    await Promise.resolve();
  }

  let offGate: () => void = () => {};
  beforeEach(() => {
    resetInputEchoForTest();
    resetInputAbsorbForTest();
    // (The gate the swallow row names — registered SHUT, so its swallow is lawful: `inputAbsorb.nameOpenGate`.)
    offGate = registerInputAbsorber('spec-gate', () => true, {moves: {by: 'unproven', why: 'a spec gate'}, scope: 'all'});
    clock = createManualClock(0);
    setFlowClock(clock);
    slot = document.createElement('div');
    slot.className = 'slot';
    document.body.appendChild(slot);
  });

  afterEach(() => {
    offGate();
    resetInputAbsorbForTest();
    slot.remove();
    setFlowClock(undefined);
    resetInputEchoForTest();
  });

  it('an A that picks a card (a class on its slot) moved the page; one its surface took and did nothing with did not', async () => {
    let pick = true;
    const off = registerConsoleIntentHandler(() => {
      if (pick) {
        slot.classList.add('picked');
      }
      return true;
    });
    try {
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot()).to.deep.include({confirmMoved: 1, confirmUnmoved: 0});
      pick = false;
      dispatchConsoleIntent(A);
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot()).to.deep.include({confirmMoved: 1, confirmUnmoved: 2});
    } finally {
      off();
    }
  });

  it('an A whose answer is a flight — a style written in the next frame — moved the page', async () => {
    const off = registerConsoleIntentHandler(() => {
      clock.nextFrame(() => {
        slot.style.transform = 'translate(10px, 0)';
      });
      return true;
    });
    try {
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot()).to.deep.include({confirmMoved: 1, confirmUnmoved: 0});
    } finally {
      off();
    }
  });

  it('an A a gate SWALLOWED ON PURPOSE is the arbiter\'s (absorbed) — never judged by the page', async () => {
    const off = registerConsoleIntentHandler(() => {
      noteInputAbsorbed('spec-gate'); // (a deliberate gate names itself at the swallow — `inputAbsorb.ts`)
      return true;
    });
    try {
      dispatchConsoleIntent(A);
      dispatchConsoleIntent(A);
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot()).to.deep.include({confirmMoved: 0, confirmUnmoved: 0});
    } finally {
      off();
    }
  });

  it('an A on a page that does not paint (hidden: a frame a second) is UNPROVEN — never «taken for nothing»', async () => {
    // (The page the browser hid: its frames come a throttled second apart, GSAP's time crawls, a flight shows nothing.)
    setFlowClock({
      ...clock,
      nextFrame: (fn: () => void) => {
        const id = clock.setTimeout(fn, 1_000);
        return () => clock.clearTimeout(id);
      },
    });
    const off = registerConsoleIntentHandler(() => true);
    try {
      dispatchConsoleIntent(A);
      dispatchConsoleIntent(A);
      dispatchConsoleIntent(A);
      await Promise.resolve();
      await Promise.resolve();
      clock.advance(1_000);
      clock.advance(1_000);
      await Promise.resolve();
      expect(inputEchoSnapshot()).to.deep.include({confirmMoved: 0, confirmUnmoved: 0, confirmUnproven: 3});
    } finally {
      off();
    }
  });

  it('a taken A is booked under the A the bar OFFERED at its press — a disabled A under none (a book per verb, #360)', async () => {
    const bar = document.createElement('div');
    bar.className = 'con-cmdbar__cmd';
    bar.setAttribute('data-cmd', 'confirm');
    bar.setAttribute('data-cmd-label', 'Open');
    document.body.appendChild(bar);
    const off = registerConsoleIntentHandler(() => true);
    try {
      dispatchConsoleIntent(A);
      await answer();
      bar.setAttribute('data-cmd-label', 'Fund'); // (the player walked to the awards between two presses)
      await answer();
      dispatchConsoleIntent(A);
      await answer();
      bar.classList.add('con-cmdbar__cmd--disabled');
      await answer();
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot().takenByVerb, 'each press under its own A; the disabled one under none').to.deep.equal({
        Open: {unmoved: 1, moved: 0}, Fund: {unmoved: 1, moved: 0},
      });
    } finally {
      off();
      bar.remove();
    }
  });

  it('every OTHER button the bar offers is a promise too — judged from its press to its RELEASE; an unoffered one, a bumper, a dropped press under none', async () => {
    const offer = (button: string, label: string): HTMLElement => {
      const cmd = document.createElement('div');
      cmd.className = 'con-cmdbar__cmd';
      cmd.setAttribute('data-cmd', button);
      cmd.setAttribute('data-cmd-label', label);
      document.body.appendChild(cmd);
      return cmd;
    };
    const cmds = [offer('secondary', 'Inspect'), offer('triggerR', 'Actions'), offer('bumperL', 'Tab')];
    const page = document.createElement('div');
    document.body.appendChild(page);
    let act: 'nothing' | 'on release' = 'nothing';
    let taken = true;
    const off = registerConsoleIntentHandler((intent) => {
      if (act === 'on release' && intent.kind === 'release') {
        page.classList.toggle('opened'); // (a tap told from a hold: its act is the release's)
      }
      return taken;
    });
    const tap = async (button: 'secondary' | 'inspect' | 'triggerR' | 'bumperL'): Promise<void> => {
      dispatchConsoleIntent({kind: 'press', button});
      await answer(); // (the thumb takes longer than two frames)
      dispatchConsoleIntent({kind: 'release', button});
      await answer();
    };
    try {
      await tap('secondary');
      expect(inputEchoSnapshot().takenByVerb).to.deep.equal({'secondary|Inspect': {unmoved: 1, moved: 0}});
      act = 'on release';
      await tap('secondary');
      expect(inputEchoSnapshot().takenByVerb, 'what the release does is the press\'s').to.deep.equal({'secondary|Inspect': {unmoved: 1, moved: 1}});
      act = 'nothing';
      await tap('inspect'); // not offered
      await tap('bumperL'); // a ring's wall is an honest no-op
      taken = false;
      await tap('triggerR'); // nobody took it
      taken = true;
      cmds[1].classList.add('con-cmdbar__cmd--disabled');
      await answer();
      await tap('triggerR'); // blocked, with its reason
      expect(inputEchoSnapshot().takenByVerb).to.deep.equal({'secondary|Inspect': {unmoved: 1, moved: 1}});
    } finally {
      off();
      cmds.forEach((cmd) => cmd.remove());
      page.remove();
    }
  });

  it('an A taken by the CARD VIEWER is booked under the viewer\'s own A — never under the bar it covers (#360)', async () => {
    // The nightly monkey (run 48079689991): five of nine lines were A's pressed in the card viewer opened by X or L3 —
    // a read-only viewer whose own strip offers no A, booked under the bar beneath it («Perform», «Play card», «Select»,
    // «To the research»): `perform:or`, `play-card:or` ×2, `select:colony`, `to-the-research:option`.
    const bar = document.createElement('div');
    bar.className = 'con-cmdbar__cmd';
    bar.setAttribute('data-cmd', 'confirm');
    bar.setAttribute('data-cmd-label', 'Perform');
    document.body.appendChild(bar);
    const viewer = document.createElement('dialog');
    viewer.className = 'card-zoom-dialog con-zoom';
    const strip = document.createElement('div');
    strip.className = 'con-zoom__bar';
    viewer.appendChild(strip);
    document.body.appendChild(viewer);
    const off = registerConsoleIntentHandler(() => true);
    try {
      dispatchConsoleIntent(A);
      dispatchConsoleIntent(A);
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot().takenByVerb, 'a viewer with no A of its own: the press promised nothing').to.deep.equal({});
      // …and a viewer that DOES offer an A (the play-from-hand parity, the receive bridge): the press is its.
      const own = document.createElement('button');
      own.className = 'con-zoom__btn con-zoom__btn--play';
      own.setAttribute('data-cmd', 'confirm');
      own.setAttribute('data-cmd-label', 'Play card');
      strip.appendChild(own);
      await answer();
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot().takenByVerb, 'booked under the viewer\'s own A').to.deep.equal({'Play card': {unmoved: 1, moved: 0}});
      // (A blocked verb of the viewer — the vote that cannot be sent — carries its reason and promises nothing.)
      own.setAttribute('aria-disabled', 'true');
      await answer();
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot().takenByVerb).to.deep.equal({'Play card': {unmoved: 1, moved: 0}});
      // The viewer closed: the bar is the offer again.
      viewer.remove();
      await answer();
      dispatchConsoleIntent(A);
      await answer();
      expect(inputEchoSnapshot().takenByVerb).to.deep.equal({'Play card': {unmoved: 1, moved: 0}, 'Perform': {unmoved: 1, moved: 0}});
    } finally {
      off();
      viewer.remove();
      bar.remove();
    }
  });

  it('an A nobody took is the arbiter\'s (dropped) — never this book\'s', async () => {
    dispatchConsoleIntent(A);
    await answer();
    expect(inputEchoSnapshot()).to.deep.include({confirmMoved: 0, confirmUnmoved: 0, verbDropped: 1});
  });
});
