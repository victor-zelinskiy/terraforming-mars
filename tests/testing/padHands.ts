/*
 * THE PILOT's HANDS (FREEZE ZERO, stage M ⑧ — «a lane that plays as a player»): how a whole game's pilot presses.
 *
 *  · `keys` — the keyboard, as the pilot always pressed (the default: not one call of it changed);
 *  · `pad`  — a GAMEPAD the page reads for itself, so the whole road of a player's press is walked: the product's poll
 *    of the pad, its edges and its hold-repeat, the pad's election, the glyphs of that pad in the bar.
 *
 * ONE VOCABULARY, THE PRODUCT's. A key means a command by the console's own map (`CONSOLE_KEY_BUTTON` /
 * `CONSOLE_KEY_NAV`), and a label of the bar means one by the glyph set the product detects from the pad's id. Nothing
 * here is a second list of labels. What IS written down is the hardware: the standard mapping's button numbers
 * (https://www.w3.org/TR/gamepad/#remapping). `tests/scripts/padHands.spec.ts` plays each of them through the product's
 * own poll model.
 *
 * A PRESS ENDS IN THE PAGE, NEVER BY A ROUND TRIP. The button is let go by the first READ of it that comes `ms` or more
 * after the press, once at least one read has seen it down. A tap is therefore seen at any speed of the page, and never
 * turns into the hold-repeat (340 ms): whatever a frame lasts, the first read after 70 ms finds the button up.
 */
import {CONSOLE_KEY_BUTTON, CONSOLE_KEY_NAV} from '@/client/console/composables/consoleActionModel';
import {GLYPH_SETS, GlyphSetId} from '@/client/gamepad/glyphSets';
import {NavDirection, SemanticButton} from '@/client/gamepad/gamepadPollModel';

// ── the vocabulary ─────────────────────────────────────────────────────────

/** The standard mapping's numbers (the hardware's own, W3C). */
const BUTTON_INDEX: Readonly<Record<SemanticButton, number>> = {
  confirm: 0, back: 1, secondary: 2, inspect: 3, bumperL: 4, bumperR: 5, triggerL: 6, triggerR: 7, view: 8, menu: 9, stickL: 10, stickR: 11,
};
const DPAD_INDEX: Readonly<Record<NavDirection, number>> = {up: 12, down: 13, left: 14, right: 15};
/** How many buttons a standard pad has. */
export const PAD_BUTTONS = 17;
/** A player's tap (tens of milliseconds): far below the product's hold-repeat. */
export const PAD_TAP_MS = 70;

/** The controls whose glyph the pilot reads as a key to press (the menu is never a move of a game). */
const PILOT_CONTROLS: ReadonlyArray<SemanticButton> = [
  'confirm', 'back', 'secondary', 'inspect', 'bumperL', 'bumperR', 'triggerL', 'triggerR', 'stickL', 'stickR', 'view',
];

/** The first key of the console's map that means this button (it has aliases: `NumpadEnter`, the brackets). */
function keyOfButton(button: SemanticButton): string {
  const found = Object.entries(CONSOLE_KEY_BUTTON).find(([, means]) => means === button);
  if (found === undefined) {
    throw new Error(`no key of the console means «${button}»`);
  }
  return found[0];
}

/** The labels a bar prints with this glyph set → the key that presses each. */
export function glyphKeysOf(set: GlyphSetId): Readonly<Record<string, string>> {
  return Object.fromEntries(PILOT_CONTROLS.map((button) => [GLYPH_SETS[set][button].label, keyOfButton(button)]));
}

/**
 * …and OVER EVERY SET: which one stands is the page's own matter, and it changes within one page — the Xbox set until
 * the pad's first press, then the set of that pad. No label means two buttons in two sets (a spec holds that).
 */
export function allGlyphKeys(): Readonly<Record<string, string>> {
  return Object.assign({}, ...(Object.keys(GLYPH_SETS) as Array<GlyphSetId>).map(glyphKeysOf));
}

/** Every label the product can print in any set: the buttons, the cross, the sticks, the menu. Any other is unknown. */
export function allGlyphLabels(): ReadonlySet<string> {
  return new Set(Object.values(GLYPH_SETS).flatMap((set) => Object.values(set).map((spec) => spec.label)));
}

/** The class of «the bar shows a button the pilot has no word for»: the PILOT's problem, never a press it skips. */
export function unknownGlyphClass(label: string): string {
  return `autopilot/unknown-glyph/${[...label].map((c) => `u${(c.codePointAt(0) ?? 0).toString(16)}`).join('-')}`;
}
/** The class of «the page did not read its pad»: the PILOT's problem as well. */
export const PAD_NOT_READ_CLASS = 'autopilot/pad-not-read';

/** The button of the pad that a key of the pilot stands for. A key no pad has is an error, never a guess. */
export function padButtonOf(key: string): number {
  const dir = CONSOLE_KEY_NAV[key];
  if (dir !== undefined) {
    return DPAD_INDEX[dir];
  }
  const button = CONSOLE_KEY_BUTTON[key];
  if (button === undefined) {
    throw new Error(`the pilot's key «${key}» is no button of a pad`);
  }
  return BUTTON_INDEX[button];
}

/** A pad of each family, as its own browser names it (`glyphSets.detectGlyphSet` reads the family off the id). */
export const PAD_IDS: Readonly<Record<GlyphSetId, string>> = {
  xbox: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
  playstation: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
  steam: 'Steam Deck Controller (STANDARD GAMEPAD Vendor: 28de Product: 1205)',
};

// ── the pad ────────────────────────────────────────────────────────────────

type PadButton = {pressed: boolean, touched: boolean, value: number};
export type PilotPad = {
  readonly index: number, readonly id: string, readonly connected: boolean, readonly mapping: string, readonly timestamp: number,
  readonly buttons: ReadonlyArray<PadButton>, readonly axes: ReadonlyArray<number>,
  /** Hold this button down for `ms` (a tap: `PAD_TAP_MS`) — let go by the page's own read. One press at a time. */
  press: (button: number, ms: number) => void,
  /** Nothing is down, and the page has read that. */
  idle: () => boolean,
};

/**
 * THE PAD ITSELF. It goes into the page as TEXT (`padPageScript`), so it must not reach anything outside of it. ONLY A
 * READ OF THE BUTTON'S OWN STATE IS A READ. A look at `connected` or `id` («is there a pad?») and at the number of
 * buttons (the product's line of a connected pad) takes nothing away from a press: counted as reads, they let the press
 * go before the first poll of a slow page.
 */
export function createPilotPad(id: string, now: () => number): PilotPad {
  const COUNT = 17;
  let press: {button: number, at: number, ms: number, seen: boolean} | undefined;
  let up = true;
  let stamp = 1;
  return {
    index: 0, id, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    get timestamp() {
      return stamp;
    },
    get buttons() {
      if (press !== undefined && press.seen && now() - press.at >= press.ms) {
        press = undefined;
        up = true;
        stamp++;
      }
      const held = press;
      const down = held === undefined ? -1 : held.button;
      return Array.from({length: COUNT}, (_, i) => ({
        get pressed() {
          if (held !== undefined && i === down) {
            held.seen = true;
          }
          return i === down;
        },
        touched: i === down,
        value: i === down ? 1 : 0,
      }));
    },
    press(button: number, ms: number) {
      if (press !== undefined || !up) {
        throw new Error('one press at a time: the pad still holds a button down');
      }
      press = {button, at: now(), ms, seen: false};
      up = false;
      stamp++;
    },
    idle() {
      return up;
    },
  };
}

/**
 * The page's own script (`page.addInitScript`: in every document, so after a reload too). THE BROWSER's GATE is kept:
 * no page sees a pad until a button of it goes down, and that first press IS its appearance. `gamepadconnected` comes
 * with the button already down, and the product picks the pad's labels by the id in it. (A pad that was there from the
 * start would leave the Xbox labels standing under a PlayStation pad.)
 */
export function padPageScript(set: GlyphSetId): string {
  // (`__name`: what a transpiler may wrap a function's name in, so that its text stands on its own in the page.)
  return `(() => {
    const __name = (f) => f;
    const pad = (${createPilotPad.toString()})(${JSON.stringify(PAD_IDS[set])}, () => performance.now());
    const down = pad.press;
    let seen = false;
    pad.press = (button, ms) => {
      down(button, ms);
      if (!seen) {
        seen = true;
        window.dispatchEvent(Object.assign(new Event('gamepadconnected'), {gamepad: pad}));
      }
    };
    window.__pilotPad = pad;
    navigator.getGamepads = () => [seen ? pad : null, null, null, null];
  })();`;
}

// ── the hands ──────────────────────────────────────────────────────────────

/** The part of a Playwright page the hands use (so a test can hold a page of its own). */
export type HandsPage = {
  keyboard: {press: (key: string) => Promise<unknown>, down: (key: string) => Promise<unknown>, up: (key: string) => Promise<unknown>},
  evaluate: <A>(fn: (arg: A) => void, arg: A) => Promise<unknown>,
  waitForFunction: (fn: () => boolean, arg: undefined, options: {timeout: number}) => Promise<unknown>,
};
export type Hands = {
  tap: (key: string) => Promise<void>,
  /** Keep it down for `ms` (a hold's ring), then let it go. */
  hold: (key: string, ms: number) => Promise<void>,
};

/** THE KEYBOARD: the very calls the pilot made before it had hands. `beat` is its own pause inside a hold. */
export function keyHands(page: HandsPage, beat: (ms: number) => Promise<void>): Hands {
  return {
    async tap(key) {
      await page.keyboard.press(key);
    },
    async hold(key, ms) {
      await page.keyboard.down(key);
      await beat(ms);
      await page.keyboard.up(key);
    },
  };
}

/** How long past the press's own time the page may take to read its pad (a slow machine, a long frame). */
const READ_BOUND_MS = 15_000;

/**
 * THE PAD: the press is the page's to read. `problem` hears that the page did not read it, which is the pilot's problem
 * and is said. A page that went away under the press (a reload, a navigation) takes the press with it, as it takes a
 * player's: nothing is said.
 */
export function padHands(page: HandsPage, problem: (what: string) => void): Hands {
  const press = async (key: string, ms: number): Promise<void> => {
    const index = padButtonOf(key);
    try {
      await page.evaluate(({index, ms}: {index: number, ms: number}) => {
        (window as unknown as {__pilotPad: PilotPad}).__pilotPad.press(index, ms);
      }, {index, ms});
      await page.waitForFunction(() => (window as unknown as {__pilotPad?: PilotPad}).__pilotPad?.idle() === true, undefined, {timeout: ms + READ_BOUND_MS});
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      if (/context was destroyed|navigation|Target (page|closed)|has been closed/i.test(text)) {
        return;
      }
      problem(`the press of «${key}» (button ${index}) was not read through by the page: ${text.split('\n')[0]}`);
    }
  };
  return {
    tap: (key) => press(key, PAD_TAP_MS),
    hold: (key, ms) => press(key, ms),
  };
}
