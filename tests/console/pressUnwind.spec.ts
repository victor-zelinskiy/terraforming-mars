import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import {declaredPressUnwinds, onPressUnanswered, onPressUnlanded, PressArm, pressesCanBeMade, unwindUnlandedPress} from '@/client/console/transport/pressUnwind';
import {announceSubmitTicket, SubmitSettle} from '@/client/console/transport/submitTicket';
import {leaveConsoleSession} from '@/client/console/session/consoleSession';

/**
 * A PRESS THAT DID NOT LAND UNWINDS WHAT WAS ARMED FOR IT — and nothing else (architecture v2 — PLAN §5 · L1; FREEZE
 * ZERO — issue #255; `console/transport/pressUnwind.ts`). The unwind is DECLARED by the module that arms and RAISED
 * beside the arm; the arm is the submit's that its press makes, and the transport runs one ordered pass for a submit
 * that did not land.
 */
describe('press unwind — what was armed for a press that did not land', function() {
  // Some rows read and parse the client's source: a budget for that on a busy machine, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  const ROOT = path.resolve(__dirname, '..', '..');
  let ran: Array<string> = [];
  let said: Array<string> = [];
  let warn: typeof console.warn;
  let declared: Array<string> = [];
  let serial = 0;
  /** The funnel as the transport has it: one submit at a time, free again before its end is told. */
  let free = true;

  beforeEach(() => {
    free = true;
    ran = [];
    said = [];
    declared = [];
    pressesCanBeMade(() => free);
    warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(String(args[0]));
    };
  });
  afterEach(async () => {
    // (A raise a test left is let go at its task's end; every label of the spec is left with an unwind that does nothing.)
    await settleTasks();
    console.warn = warn;
    pressesCanBeMade(undefined);
    declared.forEach((label, i) => onPressUnlanded(label, () => {}, 9_000_000 + i));
  });

  const settleTasks = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) {
      await Promise.resolve();
    }
  };
  function arm(label: string, at: number, kind: 'scene' | 'waits' | 'withoutPress' = 'scene'): PressArm {
    const name = `spec:${label}`;
    if (!declared.includes(name)) {
      declared.push(name);
    }
    const unwind = (): void => {
      ran.push(label);
    };
    return kind === 'scene' ? onPressUnlanded(name, unwind, at) :
      onPressUnanswered(name, unwind, at, {withoutPress: kind === 'withoutPress'});
  }

  /** A press the transport took: its ticket is announced, and it ends when the test says so. */
  function press(): {id: string, end: (status: SubmitSettle['status']) => Promise<void>} {
    const id = `submit#spec-${++serial}`;
    let settle: (result: SubmitSettle) => void = () => {};
    const settled = new Promise<SubmitSettle>((resolve) => {
      settle = resolve;
    });
    expect(free, 'the funnel takes one submit at a time').to.equal(true);
    free = false;
    announceSubmitTicket({accepted: true, id, settled});
    return {
      id,
      end: async (status) => {
        free = true;
        settle({id, status});
        await settleTasks();
      },
    };
  }
  function busyPress(): void {
    announceSubmitTicket({accepted: false, id: '', reason: 'busy', settled: Promise.resolve({id: '', status: 'rejected'})});
  }
  /** A submit that did not land: the transport's pass, then its end (`gameTransport`: the pass first, then the scope's end). */
  async function refuse(submit: ReturnType<typeof press>, status: 'refused' | 'failed' | 'silent' = 'refused', answered = false): Promise<void> {
    unwindUnlandedPress({submit: submit.id, answered});
    await submit.end(status);
  }
  const armed = (label: string): boolean | undefined => declaredPressUnwinds().find((entry) => entry.label === `spec:${label}`)?.armed;

  it('declared in any order, run in ONE ordered pass; an unwind that throws is said and the pass goes on', async () => {
    const c = arm('c', 9_000_030);
    const a = arm('a', 9_000_010);
    declared.push('spec:boom');
    const boom = onPressUnlanded('spec:boom', () => {
      throw new Error('boom');
    }, 9_000_020);
    const places = declaredPressUnwinds().map((entry) => entry.at);
    expect(places, 'the pass is sorted').to.deep.equal([...places].sort((x, y) => x - y));
    c.raise();
    boom.raise();
    a.raise();
    await refuse(press());
    expect(ran).to.deep.equal(['a', 'c']);
    expect(said.filter((line) => line.includes('the unwind «spec:boom» threw'))).to.have.length(1);

    // Declared again: the newest unwind and the newest place stand — and the OLD handle raises it.
    onPressUnlanded('spec:a', () => ran.push('a2'), 9_000_040);
    ran = [];
    a.raise();
    c.raise();
    await refuse(press());
    expect(ran).to.deep.equal(['c', 'a2']);
  });

  it('AN EARLIER PRESS THAT LANDED IS NEVER UNDONE — the refused answer is another press\'s (#255)', async () => {
    const payout = arm('payout', 9_200_010);
    const discard = arm('discard', 9_200_020);
    payout.raise();
    await press().end('applied');
    expect(armed('payout'), 'the press that began it landed: its arm is let go').to.equal(false);
    expect(ran, '…and not unwound').to.deep.equal([]);

    discard.raise();
    await refuse(press());
    expect(ran, 'only what the refused press armed').to.deep.equal(['discard']);
  });

  it('…and its OWN refusal does undo it, by every way a submit does not land', async () => {
    const payout = arm('payout', 9_200_010);
    for (const status of ['refused', 'failed', 'silent'] as const) {
      ran = [];
      payout.raise();
      await refuse(press(), status);
      expect(ran, status).to.deep.equal(['payout']);
      expect(armed('payout'), `${status}: nothing stays armed`).to.equal(false);
    }
  });

  /** A scene module as the product writes one: it asks before its first write, then keeps the plan of the press that armed it. */
  function moduleOf(label: string, at: number): {arm: (plan: string) => boolean, plan: () => string} {
    let plan = '';
    const name = `spec:${label}`;
    declared.push(name);
    const handle = onPressUnlanded(name, () => {
      ran.push(`${label}:${plan}`);
      plan = '';
    }, at);
    return {
      arm: (next) => {
        if (!handle.mayArm()) {
          return false;
        }
        plan = next;
        handle.raise();
        return true;
      },
      plan: () => plan,
    };
  }

  /*
   * HOLE 1: two presses that arm the SAME module, the second while the first is on its way. The
   * funnel refuses the second — but its arm had overwritten the first one's plan before that, and no owner given back
   * could bring the plan back. So nothing arms while a submit is on its way, and the first press keeps BOTH its plan and
   * its unwind until it ends itself.
   */
  for (const end of ['applied', 'refused'] as const) {
    it(`A PRESS MADE WHILE ANOTHER IS ON ITS WAY ARMS NOTHING — the first one keeps its plan and its unwind until IT ends (${end})`, async () => {
      const fleet = moduleOf('fleet', 9_200_030);
      const beat = moduleOf('beat', 9_200_031);
      expect(fleet.arm('Luna')).to.equal(true);
      const first = press();

      // The second press: the same module, another module, its refused ticket — and one that never comes to send.
      expect(fleet.arm('Europa'), 'the same module').to.equal(false);
      expect(beat.arm('Europa'), 'another module').to.equal(false);
      busyPress();
      expect(fleet.arm('Titan'), 'a press that sends nothing').to.equal(false);
      await settleTasks();
      expect({plan: fleet.plan(), armed: armed('fleet'), beat: armed('beat'), ran}, 'the first press has its plan and its arm')
        .to.deep.equal({plan: 'Luna', armed: true, beat: false, ran: []});
      expect(said.filter((line) => line.includes('press-arm:')), 'asking is the rule: nothing of the RAISE rule is said').to.deep.equal([]);
      // …AND EACH REFUSAL IS SAID: in the product a door asks `pressMayBeSent()` before its first write, so an arm that
      // meets the busy funnel is a door that did not ask, or an arm made a task after its own press was sent (CI's T07).
      expect(said.filter((line) => line.includes('[invariant] press-arm-refused:')).map((line) => /press-arm-refused:(\S+)/.exec(line)?.[1]),
        'every refused arm is named').to.deep.equal(['spec:fleet', 'spec:beat', 'spec:fleet']);
      // …with WHO ASKED, so the next instance is found from its record alone: the arm (`arm` of `moduleOf`) in this file.
      const refusal = said.find((line) => line.includes('press-arm-refused:spec:fleet')) ?? '';
      expect(/ · from (?:\w+\.)?arm@pressUnwind\.spec\.ts:\d+ < /.test(refusal), `the caller is named: ${refusal.slice(refusal.indexOf(' · from'))}`).to.equal(true);

      if (end === 'refused') {
        await refuse(first);
        expect(ran, 'undone once, with its own plan').to.deep.equal(['fleet:Luna']);
      } else {
        await first.end('applied');
        expect({ran, plan: fleet.plan(), armed: armed('fleet')}, 'let go, not undone: the scene goes on').to.deep.equal({ran: [], plan: 'Luna', armed: false});
      }
      expect(fleet.arm('Europa'), 'the funnel is free: the next press arms').to.equal(true);
      await refuse(press());
      expect(ran.slice(-1), '…and is undone by its own refusal').to.deep.equal(['fleet:Europa']);
    });
  }

  it('A MODULE THAT DID NOT ASK is named, and the first press keeps its unwind', async () => {
    const rude = arm('rude', 9_200_032);
    rude.raise();
    const first = press();
    rude.raise();
    busyPress();
    await settleTasks();
    expect(said.filter((line) => line.includes('[invariant] press-arm:spec:rude')).length, 'said once').to.equal(1);
    expect({armed: armed('rude'), ran}).to.deep.equal({armed: true, ran: []});
    await refuse(first);
    expect(ran).to.deep.equal(['rude']);
  });

  it('A CLAIM ADOPTED FROM A VIEW while an answer is on its way is nobody\'s — that answer\'s refusal does not release it', async () => {
    // (It replaced what the press had claimed: the press's unwind would release somebody else's claim.)
    const claim = arm('adopting', 9_200_033, 'withoutPress');
    claim.raise();
    const submit = press();
    expect(claim.mayArm(), 'asked while the answer is on its way: no — and a press-less declaration is not a door that forgot').to.equal(false);
    claim.raise();
    expect(armed('adopting')).to.equal(false);
    await refuse(submit);
    expect({ran, said: said.filter((line) => line.includes('press-arm'))}).to.deep.equal({ran: [], said: []});
  });

  /*
   * HOLE 2: a pick answered BEFORE its press (RX35's «where»), with a payment step between them.
   * The pick's scene is armed at the pick, and the submit that carries its answer is another press, later.
   */
  it('AN ANSWER PICKED BEFORE ITS PRESS is nobody\'s until the door that SENDS it raises it', async () => {
    const where = arm('where', 9_200_034);
    where.disown();
    await settleTasks();
    expect({armed: armed('where'), said}, 'picked: nobody\'s, and nothing to say').to.deep.equal({armed: false, said: []});

    // …another press is refused in between: it is not its.
    const between = arm('between', 9_200_035);
    between.raise();
    await refuse(press());
    expect(ran).to.deep.equal(['between']);

    // …and the press that carries the answer is refused: now it is undone.
    ran = [];
    where.raise();
    await refuse(press());
    expect(ran).to.deep.equal(['where']);

    // What no press armed, over what one had armed: its refusal leaves it alone.
    ran = [];
    where.raise();
    const submit = press();
    where.disown();
    await refuse(submit);
    expect(ran).to.deep.equal([]);
  });

  it('ABANDONED, then the next press refused: what the abandoned press armed is not undone (its move was made)', async () => {
    const first = arm('first', 9_200_040);
    const second = arm('second', 9_200_050);
    first.raise();
    await press().end('abandoned');
    second.raise();
    await refuse(press());
    expect(ran).to.deep.equal(['second']);
  });

  it('A LATE WORD OF AN EARLIER SUBMIT (abandoned, its chain failed after all) undoes nothing of the press made since', async () => {
    const first = arm('first', 9_200_040);
    const second = arm('second', 9_200_050);
    first.raise();
    const abandoned = press();
    await abandoned.end('abandoned');
    second.raise();
    const next = press();
    unwindUnlandedPress({submit: abandoned.id, answered: false});
    expect({ran, second: armed('second')}, 'it names ITS submit, and that one has no arm any more').to.deep.equal({ran: [], second: true});
    await refuse(next);
    expect(ran).to.deep.equal(['second']);
  });

  it('STAGED: the answer is taken when the pipeline takes it — a press made before its last commit undoes nothing of it', async () => {
    const first = arm('first', 9_200_040);
    const second = arm('second', 9_200_050);
    first.raise();
    await press().end('staged');
    // (The pipeline commits the view later, with no word to the pass: the next press is refused before that.)
    second.raise();
    await refuse(press());
    expect(ran).to.deep.equal(['second']);
  });

  it('WHAT WAITS FOR THE ANSWER is unwound only when no answer is coming — an answer that arrived unreadable is still an answer', async () => {
    // (FREEZE ZERO, stage 4 — the fault pass: a response that would not parse. The move was MADE; the re-fetched view
    // resolves an awaiting hand-off and an outcome's claim as any answer does — cleared here, the stage stood
    // «Выполнение» with nobody left to fold it.)
    const scene = arm('scene', 9_100_010);
    const claim = arm('claim', 9_100_020, 'waits');
    scene.raise();
    claim.raise();
    await refuse(press(), 'failed', false);
    expect(ran, 'refused, lost, never answered: everything armed for the press unwinds').to.deep.equal(['scene', 'claim']);

    ran = [];
    scene.raise();
    claim.raise();
    await refuse(press(), 'failed', true);
    expect(ran, 'answered unreadably: the scene\'s arm unwinds, what waits for the answer stands').to.deep.equal(['scene']);
    expect(armed('claim'), '…and is a landed press\'s from here').to.equal(false);

    ran = [];
    scene.raise();
    await refuse(press());
    expect(ran, 'the next refusal undoes nothing of it').to.deep.equal(['scene']);
  });

  it('A THROW AFTER THE VIEW WAS APPLIED still unwinds its press: the submit has not ended, whatever it had reached', async () => {
    // (The transport's catch: the pass runs before the scope's end — a presenter that threw before or after the view
    // was applied reads the same here, and nothing lowers an arm in between.)
    const scene = arm('scene', 9_100_010);
    scene.raise();
    const submit = press();
    await settleTasks();
    unwindUnlandedPress({submit: submit.id, answered: true});
    expect(ran).to.deep.equal(['scene']);
    unwindUnlandedPress({submit: submit.id, answered: true});
    await submit.end('failed');
    expect(ran, '…once').to.deep.equal(['scene']);
  });

  it('WHAT THE ANSWER ARMS is the live submit\'s — with none live it is nobody\'s', async () => {
    const gate = arm('gate', 9_200_080);
    gate.raiseForAnswer();
    expect(armed('gate'), 'a view of the poll: no press to answer for').to.equal(false);

    const submit = press();
    gate.raiseForAnswer();
    await settleTasks();
    expect(armed('gate')).to.equal(true);
    await refuse(submit, 'failed', true);
    expect(ran, 'its presentation failed').to.deep.equal(['gate']);

    const other = press();
    await other.end('applied');
    gate.raiseForAnswer();
    expect(armed('gate'), 'the submit is over').to.equal(false);
    expect(said.filter((line) => line.includes('press-arm:')), 'an answer\'s arm is never an orphan').to.deep.equal([]);
  });

  it('UNSENT: raised for a press no submit adopted — its own module asks it in the press\'s task, and takes it back (#323)', async () => {
    const commit = arm('unsent', 9_200_085);
    commit.raise();
    expect(commit.unsent(), 'raised, nothing sent').to.equal(true);
    commit.disown();
    expect(commit.unsent(), 'taken back').to.equal(false);
    await settleTasks();
    expect(said.filter((line) => line.includes('press-arm:')), 'taken back in its task: nothing is said').to.deep.equal([]);

    commit.raise();
    const submit = press();
    expect(commit.unsent(), 'the submit adopted it — it is that press\'s, not unsent').to.equal(false);
    await submit.end('applied');

    // With no transport standing no press is made: nothing is unsent.
    pressesCanBeMade(undefined);
    commit.raise();
    expect(commit.unsent()).to.equal(false);
    await settleTasks();
  });

  it('RAISED WITH NO PRESS it is nobody\'s, and that is said: a later press does not undo it', async () => {
    const orphan = arm('orphan', 9_200_090);
    const adopted = arm('adopted', 9_200_100, 'withoutPress');
    orphan.raise();
    adopted.raise();
    await settleTasks();
    expect({orphan: armed('orphan'), adopted: armed('adopted')}).to.deep.equal({orphan: false, adopted: false});
    expect(said.filter((line) => line.includes('[invariant] press-arm:')).map((line) => /press-arm:(\S+)/.exec(line)?.[1]),
      'the one that has to have a press, and only that one').to.deep.equal(['spec:orphan']);
    await refuse(press());
    expect(ran).to.deep.equal([]);

    // With no transport standing there is no press to make: nobody's all the same, in silence.
    pressesCanBeMade(undefined);
    said = [];
    orphan.raise();
    await settleTasks();
    expect({armed: armed('orphan'), said: said.filter((line) => line.includes('press-arm:'))}).to.deep.equal({armed: false, said: []});
    const transport = fs.readFileSync(path.join(ROOT, 'src/client/console/transport/gameTransport.ts'), 'utf8').replace(/\r\n/g, '\n');
    expect(transport, 'the transport lends its ONE busy check as it starts').to.match(/export function startGameTransport\([^)]*\): void \{\n {2}root = transportRoot;\n {2}pressesCanBeMade\(\(\) => liveSubmit\.value === undefined, /);
    expect(transport, '…the very one the funnel refuses by').to.match(/function fetchPlayerInput\([^)]*\): SubmitTicket \{\n {2}const r = theRoot\(\);\n {2}const standing = liveSubmit\.value;\n {2}if \(standing !== undefined\) \{/);
    expect(transport, '…and takes it back as it stops').to.match(/export function stopGameTransport\(\): void \{\n {2}pressesCanBeMade\(undefined\);/);
  });

  it('THE GAME SCREEN LEAVES WITH A SUBMIT ON ITS WAY: its arms go with it, and nothing the next game arms is that submit\'s', async () => {
    const scene = arm('scene', 9_200_110);
    const gate = arm('gate of the next game', 9_200_120);
    scene.raise();
    const submit = press();
    expect(armed('scene'), 'the control: it is that submit\'s').to.equal(true);

    leaveConsoleSession();
    expect(armed('scene'), 'its module is reset by the same pass: there is nothing left to unwind').to.equal(false);
    gate.raiseForAnswer();
    expect(armed('gate of the next game'), 'no submit of the next game is live').to.equal(false);

    await refuse(submit, 'failed');
    expect(ran, 'its late end unwinds nothing in the next game').to.deep.equal([]);
  });

  it('…and a press being made as the screen leaves is nobody\'s in the next game: the next submit does not take it', async () => {
    const scene = arm('scene', 9_200_130);
    scene.raise();
    leaveConsoleSession();
    const submit = press();
    expect(armed('scene')).to.equal(false);
    await refuse(submit);
    expect(ran).to.deep.equal([]);
    expect(said.filter((line) => line.includes('press-arm:')), 'it went with its game: nothing to report').to.deep.equal([]);
  });

  it('DECLARED AGAIN WHILE ITS PRESS IS ON THE WIRE (a surface that came back): the new unwind still answers for that press', async () => {
    const first = arm('surface', 9_200_110);
    first.raise();
    const submit = press();
    onPressUnlanded('spec:surface', () => ran.push('surface, mounted again'), 9_200_110);
    await refuse(submit);
    expect(ran).to.deep.equal(['surface, mounted again']);
  });

  it('the transport keeps NO list of modules: its refusal path lowers its own holds and runs the pass for ITS submit', () => {
    const transport = fs.readFileSync(path.join(ROOT, 'src/client/console/transport/gameTransport.ts'), 'utf8').replace(/\r\n/g, '\n');
    const from = transport.indexOf('function abortAllConsoleTransactions(press: UnlandedPress): void {');
    const body = transport.slice(from, transport.indexOf('\n}\n', from)).split('\n').slice(1).map((line) => line.trim()).filter((line) => line !== '');
    expect(from, 'the function is found').to.be.greaterThan(0);
    expect(body, 'a module that arms for a press declares its unwind beside the arm (`onPressUnlanded(label, unwind, at)`) — never a call here')
      .to.deep.equal(['lowerTransportHolds();', 'unwindUnlandedPress(press);']);
    // …AND NO LIST OF HOLDS EITHER (2026-12-25): fourteen of nineteen were named by hand here, and an answer that threw left
    // one of the other five up — the board with no binder. One pass over all of them, whoever is added next.
    expect(transport).to.match(/function lowerTransportHolds\(\): void \{\n {2}for \(const key of Object\.keys\(transportHolds\)/);
    expect([...transport.matchAll(/^ {2}scope\.defer\(\(\) => \{\n {4}lowerTransportHolds\(\);/gm)], 'and with the submit\'s own end, whichever way it came').to.have.length(1);
    expect([...transport.matchAll(/abortAllConsoleTransactions\((\{[^)]*\})\)/g)].map((m) => m[1]), 'each call names the submit that did not land')
      .to.deep.equal(['{submit: scope.id, answered: false}', '{submit: scope.id, answered}']);
  });

  /** Every declaration of the client, `.vue` too, at any indentation, however many lines its unwind takes. */
  function declarations(): Array<{file: string, handle: string, labels: Array<string>, places: Array<number>, text: string}> {
    const found: Array<{file: string, handle: string, labels: Array<string>, places: Array<number>, text: string}> = [];
    const walk = (dir: string): void => {
      for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
        const file = path.join(dir, e.name);
        if (e.isDirectory()) {
          walk(file);
        } else if (/\.(ts|vue)$/.test(e.name) && e.name !== 'pressUnwind.ts') {
          const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
          for (const m of text.matchAll(/^[ \t]*(?:const (\w+) = )?onPress(?:Unlanded|Unanswered)\(/gm)) {
            // The whole call, to its own closing bracket.
            let depth = 0;
            let end = m.index + m[0].length - 1;
            do {
              depth += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0;
              end++;
            } while (depth > 0 && end < text.length);
            const call = text.slice(m.index, end);
            // The first argument holds the label (both of a choice), the last number before the options the place (likewise).
            const head = call.slice(call.indexOf('(') + 1).split(/,\s*(?:\(|[a-zA-Z_$])/)[0];
            const tail = /,\s*(?:[^,(){}]*\?\s*(\d+)\s*:\s*)?(\d+)\s*(?:,\s*\{[^{}]*\})?\s*\)$/.exec(call);
            found.push({
              file: path.relative(ROOT, file), handle: m[1] ?? '', text,
              labels: [...head.matchAll(/'([^']+)'/g)].map((l) => l[1]),
              places: tail === null ? [] : [tail[1], tail[2]].filter((place) => place !== undefined).map(Number),
            });
          }
        }
      }
    };
    walk(path.join(ROOT, 'src', 'client'));
    return found;
  }

  it('the pass is a TOTAL ORDER: no two declared unwinds share a label or a place (read off the source, `.vue` and all)', () => {
    const all = declarations();
    expect(all.length, 'the modules declare their unwinds (anti-vacuous)').to.be.at.least(30);
    expect(all.some((d) => d.file.endsWith('.vue')), 'a declaration of a component is read').to.equal(true);
    expect(all.filter((d) => d.labels.length === 0 || d.places.length === 0).map((d) => `${d.file} ${d.labels.join('/')}`),
      'every declaration is read whole: its labels and its places').to.deep.equal([]);
    const seen = new Map<string, string>();
    const clashes: Array<string> = [];
    for (const d of all) {
      for (const key of [...d.labels.map((label) => `label «${label}»`), ...d.places.map((place) => `place ${place}`)]) {
        const other = seen.get(key);
        if (other !== undefined) {
          clashes.push(`${key}: ${other} and ${d.file}`);
        }
        seen.set(key, d.file);
      }
    }
    expect(clashes).to.deep.equal([]);
  });

  it('EVERY DECLARATION IS RAISED: its handle is kept, and its module raises it', () => {
    // (A missing raise beside a correct one is beyond this guard: that is what each module's own replay is for.)
    const bare = declarations().filter((d) => d.handle === '' ||
      !new RegExp(`\\b${d.handle}\\.(?:raise|raiseForAnswer)\\(\\)`).test(d.text));
    expect(bare.map((d) => `${d.file}: ${d.labels.join('/')}`), 'an unwind whose arm is never raised never runs').to.deep.equal([]);
  });

  /*
   * …AND ASKS BEFORE ITS FIRST WRITE (read off the syntax). In the function that raises, everything before the question is
   * a `const` (a read), an early return, or the flights' trail — so a press the funnel will refuse has changed nothing.
   */
  it('EVERY ARM ASKS `mayArm()` BEFORE ITS FIRST WRITE', () => {
    const problems: Array<string> = [];
    let checked = 0;
    for (const d of declarations()) {
      if (d.handle === '' || /withoutPress: true/.test(d.text.slice(d.text.indexOf(`const ${d.handle} = `)).split(');\n')[0])) {
        continue; // (a claim is made by views as well: its raise decides by itself)
      }
      const text = d.file.endsWith('.vue') ? (/<script[^>]*>([\s\S]*?)<\/script>/.exec(d.text)?.[1] ?? '') : d.text;
      const source = ts.createSourceFile(d.file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
      const isCall = (node: ts.Node, method: string): boolean => ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
        node.expression.expression.getText(source) === d.handle && node.expression.name.text === method;
      const contains = (node: ts.Node, method: string): boolean => isCall(node, method) || (ts.forEachChild(node, (child) => contains(child, method) || undefined) ?? false);
      const isReturn = (node: ts.Statement | undefined): boolean => node !== undefined &&
        (ts.isReturnStatement(node) || (ts.isBlock(node) && node.statements.length >= 1 && ts.isReturnStatement(node.statements[node.statements.length - 1])));
      const visit = (node: ts.Node): void => {
        if (isCall(node, 'raise')) {
          checked++;
          let fn: ts.Node | undefined = node.parent;
          while (fn !== undefined && !ts.isFunctionLike(fn)) {
            fn = fn.parent;
          }
          const body = fn !== undefined && 'body' in fn ? (fn as ts.FunctionDeclaration).body : undefined;
          const name = fn !== undefined && 'name' in fn && (fn as ts.FunctionDeclaration).name !== undefined ? (fn as ts.FunctionDeclaration).name!.getText(source) : 'a function';
          const statements = body !== undefined && ts.isBlock(body) ? body.statements : undefined;
          const asks = statements?.findIndex((statement) => contains(statement, 'mayArm')) ?? -1;
          const before = statements?.slice(0, Math.max(0, asks)) ?? [];
          const quiet = before.every((statement) => (ts.isVariableStatement(statement) && (statement.declarationList.flags & ts.NodeFlags.Const) !== 0) ||
            (ts.isIfStatement(statement) && statement.elseStatement === undefined && isReturn(statement.thenStatement)) ||
            (ts.isExpressionStatement(statement) && /^noteTransferTrail\(/.test(statement.getText(source))));
          if (asks === -1) {
            problems.push(`${d.file} · ${name}: raises and never asks`);
          } else if (!quiet) {
            problems.push(`${d.file} · ${name}: something is written before the question`);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(checked, 'the raises are read (anti-vacuous)').to.be.at.least(28);
    expect(problems, problems.join('\n')).to.deep.equal([]);
  });
});
