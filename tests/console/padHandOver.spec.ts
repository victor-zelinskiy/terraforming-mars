import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {handPadTo} from '@/client/console/padHandOver';
import {beginInputDispatch, endInputDispatch} from '@/client/console/inputAbsorb';
import {resetInputEchoForTest, takeUnreceivedPress} from '@/client/console/inputEcho';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';

const ROOT = path.resolve(__dirname, '..', '..');
const A: GamepadIntent = {kind: 'press', button: 'confirm'};

/**
 * THE PAD GOES THROUGH ONE DOOR (`padHandOver.ts`). A surface the state says owns the pad and that is not mounted is a deaf screen; a bare
 * `ref?.handleIntent(intent)` reports its presses as taken, and no instrument of ours sees it — the journal's look at a colony that had left the game
 * swallowed every press that way, B with it (#534).
 */
describe('the pad is handed over through one door', () => {
  let said: Array<string>;
  const warn = console.warn;
  beforeEach(() => {
    said = [];
    console.warn = (...args: ReadonlyArray<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    resetInputEchoForTest();
  });
  afterEach(() => {
    console.warn = warn;
    handPadTo({handleIntent: () => true}, 'spec', A);
    resetInputEchoForTest();
  });

  it('a surface that stands takes the intent, and its answer comes back', () => {
    const got: Array<GamepadIntent> = [];
    expect(handPadTo({handleIntent: (intent: GamepadIntent) => {
      got.push(intent);
      return false;
    }}, 'spec', A)).eq(false);
    expect(got).deep.eq([A]);
    expect(takeUnreceivedPress(), 'somebody received it').eq(undefined);
  });

  it('nobody there: the press is counted dropped by name, said once, and a second one in a row is a broken contract', () => {
    expect(handPadTo(undefined, 'spec', A)).eq(undefined);
    expect(takeUnreceivedPress()).eq('spec');
    expect(said.filter((line) => line.includes('[pad] «spec» owns the pad and is not mounted'))).length(1);
    expect(said.filter((line) => line.includes('[invariant]'))).deep.eq([]);
    handPadTo(null, 'spec', A);
    expect(said.filter((line) => line.includes('[invariant] pad:owner-not-mounted:spec'))).length(1);
  });

  it('a surface a gate lawfully keeps away: the press is that gate\'s, never dropped, never «not mounted»; a direction counts no press', () => {
    beginInputDispatch();
    handPadTo({}, 'spec', A, 'spec-gate');
    handPadTo({}, 'spec', A, 'spec-gate');
    expect(endInputDispatch(), 'taken by the gate, by its name').deep.eq(['spec-gate']);
    expect(takeUnreceivedPress(), 'nobody counts it dropped').eq(undefined);
    expect(said).deep.eq([]);
    handPadTo(undefined, 'spec', {kind: 'nav', dir: 'down', repeat: false} as GamepadIntent);
    expect(said).deep.eq([]);
  });

  it('the bare form is refused anywhere else in the client', () => {
    const bare: Array<string> = [];
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(file);
        } else if (/\.(ts|vue)$/.test(entry.name) && entry.name !== 'padHandOver.ts') {
          fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((line, i) => {
            if (/\?\.\s*handleIntent\b/.test(line)) {
              bare.push(`${path.relative(ROOT, file).replace(/\\/g, '/')}:${i + 1} — ${line.trim()}`);
            }
          });
        }
      }
    };
    walk(path.join(ROOT, 'src', 'client'));
    expect(bare, 'hand the pad over with `handPadTo(surface, name, intent)` — a surface that is not there must be heard').deep.eq([]);
  });
});
