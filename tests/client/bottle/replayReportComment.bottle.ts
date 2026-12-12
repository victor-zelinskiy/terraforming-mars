/*
 * «СООБЩИТЬ О ПРОБЛЕМЕ» INSIDE A GAME, TO ITS COMMENT AND BACK — the road both pilots open while the others move
 * (`autopilotHands.OFF_TURN_LOOKS` · report), walked here by hand and judged: the on-screen keyboard opens over the
 * review, Enter saves what was typed, B gives a draft up, and B alone leads home, one level a press. No
 * report is sent, no request leaves for the game, and the board is the player's again.
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle, ScriptedKey} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {pageSees} from './autopilot';
import {OFF_TURN_LOOKS, SYSTEM_CARD} from '../../testing/autopilotHands';

const KEYBOARD = '.cm-vk-overlay';

/** The report's step, and the comment as the review shows it — off the page (the spec's own copy of the module is another). */
const read = (selector: string, attribute?: string): string => {
  const el = (globalThis as unknown as {window: {document: Document}}).window.document.querySelector(selector);
  return (attribute === undefined ? el?.textContent : el?.getAttribute(attribute))?.trim() ?? '';
};
const step = (): string => read('[data-diag-step]', 'data-diag-step');

describe('replay · the report of a problem, to its comment and back', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  it('Menu → the report → a category → the comment: the keyboard opens, B gives the draft up, and B alone leads home', async () => {
    const live: ConsoleBottle = await bootBottle(await bottleServer().bootFixture('arwind-walker-two'));
    expect(await live.until(() => live.offered().some((o) => o.key === 'Period'), 40_000, 200), `the board home (bar «${live.bar()}»)`).to.equal(true);
    const home = live.bar();
    const sent = live.wire.log.filter((r) => r.method === 'POST').length;
    const press = async (key: ScriptedKey): Promise<void> => {
      await live.press(key);
      await live.advance(700);
    };
    const type = async (key: string): Promise<void> => {
      const page = globalThis as unknown as {window: Window, KeyboardEvent: typeof KeyboardEvent};
      page.window.document.body.dispatchEvent(new page.KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}));
      await live.advance(400);
    };
    const road = OFF_TURN_LOOKS.find((look) => look.name === 'report')!.keys;
    for (const key of road) {
      await press(key);
    }
    expect({keyboard: pageSees(KEYBOARD), step: step()}, `the road ends on the keyboard (${road.join(' ')})`).to.deep.equal({keyboard: true, step: 'review'});
    expect(read('.cm-vk-field__text'), 'the field asks for the problem, never for a name').to.not.match(/player name|имя игрока/);
    // A letter typed, and Enter: the comment is saved and the keyboard is GONE — it once opened itself again, the same key
    // read twice (by the entry, then by the console's bridge as A on the comment's row).
    const blank = read('.cm-vk-field__count');
    await type('k');
    expect(read('.cm-vk-field__count'), 'the letter is in the draft').to.not.equal(blank);
    await type('Enter');
    expect({keyboard: pageSees(KEYBOARD), step: step(), comment: read('[data-diag-comment]')}, 'Enter saves the comment').to.deep.equal({keyboard: false, step: 'review', comment: 'k'});
    // …and a draft given up by B leaves the comment as it was.
    await press('Enter');
    await type('z');
    const steps: Array<string> = [];
    for (let i = 0; i < 6 && pageSees(SYSTEM_CARD); i++) {
      await press('Escape');
      steps.push(pageSees(KEYBOARD) ? 'keyboard' : !pageSees(SYSTEM_CARD) ? 'home' : step() || 'the system menu');
      if (steps[steps.length - 1] === 'review') {
        expect(read('[data-diag-comment]'), 'B gives the draft up: the comment is as it was').to.equal('k');
      }
    }
    expect(steps[steps.length - 1], `one level a press: ${steps.join(' → ')}`).to.equal('home');
    expect(steps.length, steps.join(' → ')).to.equal(4);
    expect(live.bar(), 'the board is the player\'s again').to.equal(home);
    expect(live.wire.log.filter((r) => r.method === 'POST').length, 'nothing was sent').to.equal(sent);
    expect(live.liveness().defects.map((d) => `${d.cls}×${d.count}`), 'nothing broke on the way').to.deep.equal([]);
  });
});
