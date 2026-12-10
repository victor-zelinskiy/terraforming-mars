import {expect} from 'chai';
import {handleGamepadIntent} from '@/client/gamepad/focusEngine';
import {deliverIntents} from '@/client/gamepad/gamepadCore';
import type {GamepadIntent} from '@/client/gamepad/gamepadPollModel';

/*
 * #397 (Sentry, the box, the main menu on the TV profile): «Failed to execute 'querySelectorAll' on 'Element': The
 * provided selector is empty», thrown out of the pad's poll. The focus engine's fallback list of «known scroll
 * containers» had lost its last entry with the desktop results overlay — an empty list joins to the empty selector,
 * and the right stick on a screen with nothing scrollable in the focused chain asked the scope's root for it. And the
 * throw took the rest of its poll frame with it: the intents after it never reached any listener.
 */
describe('the pad\'s intents — #397', () => {
  let root: HTMLElement | undefined;
  afterEach(() => {
    root?.remove();
    root = undefined;
  });

  it('the right stick on a scope with nothing scrollable is no throw — nothing scrolls, nothing breaks', () => {
    root = document.createElement('div');
    root.id = 'game-home';
    root.innerHTML = '<button type="button">Новая игра</button>';
    // jsdom lays nothing out: the scope's root is «visible» when it has a client rect.
    root.getClientRects = () => [{width: 100, height: 100}] as unknown as DOMRectList;
    document.body.appendChild(root);
    expect(() => handleGamepadIntent({kind: 'scroll', dx: 0, dy: 1})).not.to.throw();
  });

  it('a listener that throws drops NOTHING else — every intent of the frame reaches every listener, the throw is reported', () => {
    const got: Array<string> = [];
    const said: Array<string> = [];
    const error = console.error;
    console.error = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    try {
      deliverIntents([{kind: 'scroll', dx: 0, dy: 1}, {kind: 'press', button: 'confirm'}] as Array<GamepadIntent>, [
        (intent) => {
          if (intent.kind === 'scroll') {
            throw new SyntaxError('The provided selector is empty.');
          }
          got.push(`a:${intent.kind}`);
        },
        (intent) => got.push(`b:${intent.kind}`),
      ]);
    } finally {
      console.error = error;
    }
    expect(got, 'the press after the throwing scroll still lands, and the other listener hears both').deep.eq(['b:scroll', 'a:press', 'b:press']);
    expect(said.filter((line) => line.includes('caught by the pad\'s intent delivery (scroll)')), 'said once, with its kind').to.have.length(1);
  });
});
