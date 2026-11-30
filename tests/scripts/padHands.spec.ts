import {expect} from 'chai';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {CONSOLE_KEY_BUTTON, CONSOLE_KEY_NAV} from '@/client/console/composables/consoleActionModel';
import {detectGlyphSet, GLYPH_SETS, GlyphSetId} from '@/client/gamepad/glyphSets';
import {diffSnapshots, GamepadIntent, GamepadSnapshot, initialPollState, NAV_REPEAT_DELAY_MS} from '@/client/gamepad/gamepadPollModel';
import {
  allGlyphKeys, allGlyphLabels, createPilotPad, glyphKeysOf, HandsPage, keyHands, PAD_IDS, padButtonOf, padHands, PAD_BUTTONS, padPageScript, PAD_TAP_MS, PilotPad, unknownGlyphClass,
} from '../testing/padHands';

/*
 * THE PILOT's HANDS (`tests/testing/padHands.ts`; FREEZE ZERO, stage M ⑧): the keyboard as it always was, or a gamepad
 * the page reads for itself. The vocabulary comes from the product's own tables (the keys, the glyph sets, the pad's
 * detection); only the hardware's standard mapping is written down, and the product's own poll model judges it.
 */

/** What the pilot's map held while it was written by hand (the keys' way, and its default, must not move). */
const GLYPH_KEY_AS_IT_WAS: Readonly<Record<string, string>> = {
  'A': 'Enter', 'B': 'Escape', 'X': 'KeyX', 'Y': 'KeyY', 'LB': 'KeyQ', 'RB': 'KeyE', 'LT': 'Comma', 'RT': 'Period', 'L3': 'KeyC', 'R3': 'KeyV', '⧉': 'KeyR',
};
const PILOT_KEYS = [...Object.values(GLYPH_KEY_AS_IT_WAS), 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/** What the product makes of one read of the pad after another, on the product's own poll model. */
function intentsOf(reads: ReadonlyArray<{at: number, buttons: GamepadSnapshot['buttons']}>): Array<GamepadIntent> {
  let prev: GamepadSnapshot = {buttons: Array.from({length: PAD_BUTTONS}, () => ({pressed: false, value: 0})), axes: [0, 0, 0, 0]};
  let state = initialPollState();
  const out: Array<GamepadIntent> = [];
  for (const read of reads) {
    const next: GamepadSnapshot = {buttons: read.buttons, axes: [0, 0, 0, 0]};
    const frame = diffSnapshots(prev, next, state, read.at, 0.28);
    out.push(...frame.intents);
    state = frame.state;
    prev = next;
  }
  return out;
}

/** A pad on a clock of its own, and the page that reads its buttons every `frameMs`. */
function play(frameMs: number, act: (pad: PilotPad) => void, forMs = 3_000): {intents: Array<GamepadIntent>, idle: boolean, pad: PilotPad} {
  let t = 0;
  const pad = createPilotPad('x', () => t);
  const reads: Array<{at: number, buttons: GamepadSnapshot['buttons']}> = [];
  act(pad);
  for (t = frameMs; t <= forMs; t += frameMs) {
    reads.push({at: t, buttons: pad.buttons.map((b) => ({pressed: b.pressed, value: b.value}))});
  }
  return {intents: intentsOf(reads), idle: pad.idle(), pad};
}

describe('the pilot\'s hands — the keys as they were, or a pad the page reads', () => {
  it('SWITCHED OFF, the map of the glyphs is the very one the pilot had', () => {
    expect(glyphKeysOf('xbox')).to.deep.eq(GLYPH_KEY_AS_IT_WAS);
  });

  it('SWITCHED OFF, a press and a hold are the calls the pilot always made', async () => {
    const said: Array<string> = [];
    const page: HandsPage = {
      keyboard: {
        press: async (key: string) => void said.push(`press ${key}`),
        down: async (key: string) => void said.push(`down ${key}`),
        up: async (key: string) => void said.push(`up ${key}`),
      },
      evaluate: async () => {
        throw new Error('the keys never ask the page');
      },
      waitForFunction: async () => {
        throw new Error('the keys never wait for the page');
      },
    } as unknown as HandsPage;
    const hands = keyHands(page, async (ms) => void said.push(`beat ${ms}`));
    await hands.tap('Enter');
    await hands.hold('Period', 1_400);
    expect(said).to.deep.eq(['press Enter', 'down Period', 'beat 1400', 'up Period']);
  });

  it('the labels are the glyph set\'s own, for every set: what the bar shows on that pad is what the pilot presses', () => {
    for (const set of Object.keys(GLYPH_SETS) as Array<GlyphSetId>) {
      const map = glyphKeysOf(set);
      expect(Object.values(map).sort(), set).to.deep.eq(Object.values(GLYPH_KEY_AS_IT_WAS).sort());
      for (const [label, key] of Object.entries(map)) {
        expect(GLYPH_SETS[set][CONSOLE_KEY_BUTTON[key]].label, `${set} ${label}`).to.eq(label);
      }
      // …and whichever set stands at a moment (the Xbox one until the pad's first press, then the pad's own) is read by
      // ONE map: no label means two buttons in two sets.
      for (const [label, key] of Object.entries(map)) {
        expect(allGlyphKeys()[label], `${set} ${label}, over every set`).to.eq(key);
      }
    }
    expect(glyphKeysOf('playstation'), 'a PlayStation pad never says «A»').to.include({'✕': 'Enter', '◯': 'Escape', 'R2': 'Period'}).and.not.have.property('A');
  });

  it('every pad it can hold is read by the product as the set it stands for', () => {
    for (const set of Object.keys(GLYPH_SETS) as Array<GlyphSetId>) {
      expect(detectGlyphSet(PAD_IDS[set]), PAD_IDS[set]).to.eq(set);
    }
  });

  it('a label no set has is named as the PILOT\'s problem; a known one (a stick, the cross, the menu) is none', () => {
    const known = allGlyphLabels();
    expect(known.has('ZR'), 'a label of no set').to.eq(false);
    for (const label of ['✚', '◄►', 'L', 'R', '≡', 'A', 'LT', '✕', 'L2', 'R1']) {
      expect(known.has(label), label).to.eq(true);
    }
    expect(unknownGlyphClass('✕')).to.eq('autopilot/unknown-glyph/u2715');
    expect(unknownGlyphClass('ZR')).to.eq('autopilot/unknown-glyph/u5a-u52');
  });

  it('EVERY KEY THE PILOT PRESSES is the same command on the pad, by the product\'s own poll model', () => {
    for (const key of PILOT_KEYS) {
      const index = padButtonOf(key);
      const {intents, idle} = play(16, (pad) => pad.press(index, PAD_TAP_MS));
      const decisive = intents.filter((i) => i.kind === 'press' || i.kind === 'nav');
      expect(decisive, key).to.have.length(1);
      const [intent] = decisive;
      if (intent.kind === 'press') {
        expect(intent.button, key).to.eq(CONSOLE_KEY_BUTTON[key]);
      } else if (intent.kind === 'nav') {
        expect([intent.dir, intent.repeat], key).to.deep.eq([CONSOLE_KEY_NAV[key], false]);
      }
      expect(idle, `${key} is let go`).to.eq(true);
    }
    expect(() => padButtonOf('KeyZ'), 'a key no pad has is refused, never guessed').to.throw('KeyZ');
  });

  it('A TAP IS ONE PRESS AT ANY SPEED OF THE PAGE — never lost, never two, never the hold\'s repeat', () => {
    for (const frameMs of [4, 8, 16, 33, 70, 100, 300, 339, 340, 341, 1_000, 2_500]) {
      for (const key of ['ArrowDown', 'Enter', 'Period']) {
        const {intents, idle} = play(frameMs, (pad) => pad.press(padButtonOf(key), PAD_TAP_MS), 12_000);
        expect(intents.filter((i) => i.kind === 'press' || i.kind === 'nav'), `${key} at ${frameMs} ms a frame`).to.have.length(1);
        expect(idle, `${key} at ${frameMs} ms a frame is let go`).to.eq(true);
      }
    }
    expect(PAD_TAP_MS, 'a tap ends well before the repeat').to.be.lessThan(NAV_REPEAT_DELAY_MS / 2);
  });

  it('a look at the pad that is not a read of its buttons presses nothing away (the product asks «is there a pad?»)', () => {
    let t = 0;
    const pad = createPilotPad('x', () => t);
    pad.press(0, PAD_TAP_MS);
    for (let i = 0; i < 50; i++) {
      t += 20;
      expect(pad.connected && pad.id === 'x' && pad.mapping === 'standard').to.eq(true);
    }
    expect(pad.buttons[0].pressed, 'the first read of the buttons, a second later, still sees it').to.eq(true);
    expect(pad.buttons[0].pressed, 'and the next one sees it let go').to.eq(false);
  });

  it('ASKING HOW MANY BUTTONS IT HAS is no read of them: the product\'s own line of a connected pad does that, long before its first poll', () => {
    // (CI 46526321651, a page starved ×6: 5 of 5. `gamepadCore.describePad` writes `buttons=17` into the line of the
    // connection, inside the very event of the first press. That was counted as «seen», the first poll came later than a
    // tap is long, found the button let go, and the press was lost.)
    for (const frameMs of [16, 100, 300, 1_000]) {
      let t = 0;
      const pad = createPilotPad('x', () => t);
      pad.press(padButtonOf('Comma'), PAD_TAP_MS);
      expect([pad.buttons.length, [pad].map((p) => p.buttons.length)[0]], 'the line of the connection').to.deep.eq([PAD_BUTTONS, PAD_BUTTONS]);
      const reads: Array<{at: number, buttons: GamepadSnapshot['buttons']}> = [];
      for (t = frameMs; t <= 5_000; t += frameMs) {
        reads.push({at: t, buttons: pad.buttons.map((b) => ({pressed: b.pressed, value: b.value}))});
      }
      expect(intentsOf(reads).filter((i) => i.kind === 'press'), `at ${frameMs} ms a frame`).to.deep.eq([{kind: 'press', button: 'triggerL'}]);
      expect(pad.idle()).to.eq(true);
    }
  });

  it('a HOLD stays down as long as it was asked to, and is let go by itself', () => {
    const at: Array<number> = [];
    let t = 0;
    const pad = createPilotPad('x', () => t);
    pad.press(0, 1_400);
    for (t = 16; t <= 3_000; t += 16) {
      if (pad.buttons[0].pressed) {
        at.push(t);
      }
    }
    expect(at[0]).to.eq(16);
    expect(at[at.length - 1]).to.be.within(1_384, 1_400);
    expect(pad.idle()).to.eq(true);
  });

  it('it is not idle until the page has READ that the button is up: two presses are never one', () => {
    let t = 0;
    const pad = createPilotPad('x', () => t);
    expect(pad.idle(), 'nothing pressed').to.eq(true);
    pad.press(0, PAD_TAP_MS);
    expect(pad.idle()).to.eq(false);
    t = 20;
    expect(pad.buttons[0].pressed).to.eq(true);
    expect(pad.idle(), 'read while down').to.eq(false);
    t = 200;
    expect(pad.idle(), 'time alone lets nothing go').to.eq(false);
    expect(pad.buttons[0].pressed).to.eq(false);
    expect(pad.idle(), 'read as let go').to.eq(true);
    pad.press(1, PAD_TAP_MS);
    expect(() => pad.press(2, PAD_TAP_MS), 'one press at a time').to.throw();
  });

  it('SWITCHED ON, no key is touched: the press is given to the page\'s pad, and the pilot waits until the page has read it through', async () => {
    const said: Array<string> = [];
    const problems: Array<string> = [];
    const page = {
      keyboard: {press: async () => void said.push('KEY'), down: async () => void said.push('KEY'), up: async () => void said.push('KEY')},
      evaluate: async (_fn: unknown, arg: {index: number, ms: number}) => void said.push(`pad ${arg.index} for ${arg.ms}`),
      waitForFunction: async () => void said.push('read through'),
    } as unknown as HandsPage;
    const hands = padHands(page, (what) => void problems.push(what));
    await hands.tap('Escape');
    await hands.hold('Enter', 1_400);
    expect(said).to.deep.eq([`pad 1 for ${PAD_TAP_MS}`, 'read through', 'pad 0 for 1400', 'read through']);
    expect(problems).to.deep.eq([]);
  });

  it('THE PAGE\'s SCRIPT stands on its own: in a page that has nothing of ours, the product finds a connected pad and reads a press off it', () => {
    let t = 5;
    const said: Array<{type: string, gamepad: PilotPad, down: number}> = [];
    const window: {__pilotPad?: PilotPad, dispatchEvent: (event: {type: string, gamepad: PilotPad}) => void} = {
      dispatchEvent: (event) => void said.push({type: event.type, gamepad: event.gamepad, down: event.gamepad.buttons.findIndex((b) => b.pressed)}),
    };
    const navigator: {getGamepads: () => ReadonlyArray<PilotPad | null>} = {getGamepads: () => []};
    runInNewContext(padPageScript('playstation'), {window, navigator, performance: {now: () => t}, Event: class {
      constructor(readonly type: string) {}
    }});
    // THE BROWSER's GATE: no page sees a pad until a button of it goes down — and the press IS its first appearance.
    expect([...navigator.getGamepads()], 'hidden before the first press').to.deep.eq([null, null, null, null]);
    expect(said).to.deep.eq([]);
    window.__pilotPad?.press(1, PAD_TAP_MS);
    const [pad, ...rest] = navigator.getGamepads();
    expect([...rest]).to.deep.eq([null, null, null]);
    expect(pad?.connected).to.eq(true);
    expect(detectGlyphSet(pad?.id ?? '')).to.eq('playstation');
    expect(said, 'announced once, by its own event, with the button already down').to.have.length(1);
    expect([said[0].type, said[0].gamepad === pad, said[0].down]).to.deep.eq(['gamepadconnected', true, 1]);
    expect(pad?.buttons.map((b) => b.pressed).indexOf(true)).to.eq(1);
    expect(pad?.buttons).to.have.length(PAD_BUTTONS);
    t += PAD_TAP_MS;
    expect(pad?.buttons.some((b) => b.pressed)).to.eq(false);
    expect(window.__pilotPad?.idle()).to.eq(true);
    window.__pilotPad?.press(0, PAD_TAP_MS);
    expect(said, 'and never again in this page').to.have.length(1);
  });

  it('THE PILOT presses through its hands alone, and a pad that is switched on is put into the page before it loads', () => {
    const spec = readFileSync(join(__dirname, '..', 'e2e', 'console-autopilot.spec.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(spec, 'no press goes around the hands').not.to.contain('page.keyboard.');
    expect(spec.match(/hands\.(tap|hold)\(/g)).to.deep.eq(['hands.hold(', 'hands.tap(']);
    expect(spec, 'the keyboard is the default').to.contain("(process.env.TM_E2E_AUTOPILOT_HANDS ?? 'keys') === 'pad'");
    const script = spec.indexOf('addInitScript({content: padPageScript(pad)})');
    expect(script).to.be.greaterThan(0);
    expect(script, 'the pad is there before the first page').to.be.lessThan(spec.indexOf('await openConsole(page, viewer,'));
    expect(spec, 'an unknown label is filed at the game\'s end').to.contain('causeHarvest.file(unknownGlyphClass(label)');
    expect(spec, 'and a page that does not read its pad').to.contain('cls: PAD_NOT_READ_CLASS');
  });

  it('a page that never reads its pad is said (the pilot\'s problem), and a page that went away under a press is not', async () => {
    const problems: Array<string> = [];
    const pageThat = (fail: string) => ({
      keyboard: {}, evaluate: async () => undefined,
      waitForFunction: async () => {
        throw new Error(fail);
      },
    }) as unknown as HandsPage;
    await padHands(pageThat('page.waitForFunction: Timeout 15000ms exceeded.'), (what) => void problems.push(what)).tap('Enter');
    expect(problems).to.have.length(1);
    expect(problems[0]).to.contain('Enter').and.to.contain('Timeout');
    // (Each by its own words alone: a reload, a page that moved on, a page that was closed.)
    for (const gone of ['Execution context was destroyed.', 'interrupted by a navigation', 'Target page, context or browser is gone', 'the page has been closed']) {
      await padHands(pageThat(gone), (what) => void problems.push(what)).tap('Enter');
      expect(problems, `«${gone}» takes the press with it, as it takes a player's`).to.have.length(1);
    }
  });
});
