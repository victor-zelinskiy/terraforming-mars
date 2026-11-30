import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {
  AbsorberMoves, absorbersStillActive, activeInputAbsorbers, beginInputDispatch, endInputDispatch, inputAbsorbSnapshot,
  lastDispatchAbsorbedBy, noteInputAbsorbed, registerInputAbsorber, resetInputAbsorbForTest,
} from '../../src/client/console/inputAbsorb';
import {inputEchoSnapshot, recordInputEcho, resetInputEchoForTest} from '../../src/client/console/inputEcho';

/** What these gates would say moves under them — this spec is about the ledger, not the law (`inputGateLaw.spec`). */
const ANY: AbsorberMoves = {by: 'unproven', why: 'a gate of this spec'};

/**
 * THE INPUT-ABSORB LEDGER (the e2e flake architecture, CLASS 1): a deliberate swallow is a NAMED fact — the gate says so
 * at the swallow, the echo reports the press as `absorbed` by name, and the gate's live predicate tells a driver when
 * to press again.
 */
describe('inputAbsorb — the console names its deliberate swallows', () => {
  beforeEach(() => {
    resetInputAbsorbForTest();
    resetInputEchoForTest();
  });

  it('a gate claims its scope of presses only while its predicate holds', () => {
    let busy = true;
    registerInputAbsorber('stage', () => busy, {moves: ANY, scope: 'deciding'});
    expect(activeInputAbsorbers('confirm')).to.deep.equal(['stage']);
    expect(activeInputAbsorbers('back'), 'a deciding gate never holds B').to.deep.equal([]);
    expect(activeInputAbsorbers('nav')).to.deep.equal([]);
    busy = false;
    expect(activeInputAbsorbers('confirm')).to.deep.equal([]);
  });

  it('`verbs` adds B, `all` takes the d-pad too', () => {
    registerInputAbsorber('beat', () => true, {moves: ANY, scope: 'verbs'});
    registerInputAbsorber('curtain', () => true, {moves: ANY, scope: 'all'});
    expect(activeInputAbsorbers('back')).to.have.members(['beat', 'curtain']);
    expect(activeInputAbsorbers('nav')).to.deep.equal(['curtain']);
  });

  it('only a GLOBAL gate is waited out before a press is sent', () => {
    registerInputAbsorber('instance', () => true, {moves: ANY});
    registerInputAbsorber('settle', () => true, {moves: ANY, global: true});
    expect(activeInputAbsorbers('confirm', true)).to.deep.equal(['settle']);
    expect(inputAbsorbSnapshot('confirm').activeGlobal).to.deep.equal(['settle']);
    expect(inputAbsorbSnapshot('confirm').active).to.have.members(['instance', 'settle']);
  });

  it('an unregistered gate (its surface gone) is open; a throwing predicate is open', () => {
    const off = registerInputAbsorber('stage', () => true, {moves: ANY});
    registerInputAbsorber('broken', () => {
      throw new Error('torn down');
    }, {moves: ANY});
    expect(absorbersStillActive(['stage', 'broken'], 'confirm')).to.deep.equal(['stage']);
    off();
    expect(absorbersStillActive(['stage'], 'confirm')).to.deep.equal([]);
    expect(inputAbsorbSnapshot().registered).to.deep.equal(['broken']);
  });

  describe('ONE CONDITION PER GATE — a swallow by a gate whose own predicate reads OPEN is said', () => {
    let lines: Array<string>;
    let warnWas: typeof console.warn;
    beforeEach(() => {
      lines = [];
      warnWas = console.warn;
      console.warn = (...args: Array<unknown>) => {
        lines.push(args.map(String).join(' '));
      };
    });
    afterEach(() => {
      console.warn = warnWas;
    });

    /** One press: the router's bracket around the handler that swallows it. */
    function swallow(name: string, before: () => void = () => {}): void {
      beginInputDispatch();
      before();
      noteInputAbsorbed(name);
      endInputDispatch();
    }

    it('the gate is named, once — however many presses it takes that way', () => {
      registerInputAbsorber('two-minds', () => false, {moves: ANY, scope: 'all'});
      swallow('two-minds');
      swallow('two-minds');
      expect(lines).to.have.length(1);
      expect(lines[0]).to.match(/^\[invariant\] input-absorb:open-gate-two-minds — «two-minds» swallowed a press/);
    });

    it('a gate that reads SHUT is its own word — any instance of the name is enough', () => {
      registerInputAbsorber('shut', () => true, {moves: ANY});
      registerInputAbsorber('mine', () => false, {moves: ANY}); // another instance of the same surface, at rest
      registerInputAbsorber('mine', () => true, {moves: ANY});
      swallow('shut');
      swallow('mine');
      expect(lines).to.deep.eq([]);
    });

    it('A WINDOW THAT ENDED WHILE THE PRESS WAS HANDLED is no second condition: it was shut when the press came', () => {
      // (The commit row's arrival and the settle window read the clock: the swallow reads it a moment before this check.)
      let left = 1;
      registerInputAbsorber('window', () => left > 0, {moves: ANY});
      swallow('window', () => {
        left = 0;
      });
      expect(lines).to.deep.eq([]);
    });

    it('a swallow outside any dispatch, and a name nobody registered (its surface has gone), are not judged', () => {
      registerInputAbsorber('two-minds', () => false, {moves: ANY});
      noteInputAbsorbed('two-minds');
      swallow('gone');
      expect(lines).to.deep.eq([]);
    });

    it('a predicate that throws is not reported at every press of the pad — only where it is asked', () => {
      let asked = 0;
      registerInputAbsorber('torn-down', () => {
        asked++;
        throw new Error('torn down');
      }, {moves: ANY});
      const errorWas = console.error;
      let said = 0;
      console.error = () => {
        said++;
      };
      try {
        for (let i = 0; i < 5; i++) {
          swallow('somebody-else');
        }
      } finally {
        console.error = errorWas;
      }
      expect(asked, 'it is asked as each press comes').to.be.greaterThan(0);
      expect(said + lines.length, 'and says nothing of its own').to.eq(0);
    });
  });

  it('a swallow noted DURING a dispatch is that dispatch\'s answer — nested dispatches share the bracket', () => {
    beginInputDispatch();
    beginInputDispatch();
    noteInputAbsorbed('reveal-busy');
    noteInputAbsorbed('reveal-busy');
    endInputDispatch();
    noteInputAbsorbed('prompt-settle');
    expect(endInputDispatch()).to.deep.equal(['reveal-busy', 'prompt-settle']);
    expect(lastDispatchAbsorbedBy()).to.deep.equal(['reveal-busy', 'prompt-settle']);
    beginInputDispatch();
    expect(endInputDispatch(), 'the next dispatch starts clean').to.deep.equal([]);
  });

  it('a swallow outside any dispatch is counted but never attached to a press', () => {
    noteInputAbsorbed('stray');
    beginInputDispatch();
    expect(endInputDispatch()).to.deep.equal([]);
    expect(inputAbsorbSnapshot().absorbed).to.equal(1);
    expect(inputAbsorbSnapshot().recent.map((r) => r.name)).to.deep.equal(['stray']);
  });

  it('the echo reports an absorbed press by name, on the PRESS edge (the release does not overwrite it)', () => {
    recordInputEcho('Enter', 'press', 'absorbed', ['task-host-arrival']);
    recordInputEcho('Enter', 'release', 'consumed');
    const echo = inputEchoSnapshot();
    expect(echo.absorbed).to.equal(1);
    expect(echo.last?.kind).to.equal('release');
    expect(echo.lastPress?.outcome).to.equal('absorbed');
    expect(echo.lastPress?.absorbedBy).to.deep.equal(['task-host-arrival']);
  });
});

/**
 * THE WIRING: every gate that NOTES a swallow also REGISTERS the predicate a driver waits on — a name noted with no
 * live predicate would make the driver re-send into a gate it cannot see open.
 */
describe('inputAbsorb — every noted gate has a live predicate', () => {
  function walk(dir: string, out: Array<string>): Array<string> {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(p, out);
      } else if (/\.(ts|vue)$/.test(entry.name)) {
        out.push(p);
      }
    }
    return out;
  }
  const files = walk(path.resolve(__dirname, '../../src/client'), []);

  it('a file that notes a gate registers that gate (by the same constant)', () => {
    const problems: Array<string> = [];
    let sites = 0;
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      if (file.endsWith('inputAbsorb.ts')) {
        continue;
      }
      for (const m of text.matchAll(/noteInputAbsorbed\(([A-Z_]+)\)/g)) {
        sites++;
        if (!new RegExp(`registerInputAbsorber\\(${m[1]}\\b`).test(text)) {
          problems.push(`${path.relative(process.cwd(), file)}: notes ${m[1]} but never registers it`);
        }
      }
    }
    expect(problems).to.deep.equal([]);
    expect(sites, 'the gates are wired (a positive control — the ledger is not empty)').to.be.greaterThanOrEqual(9);
  });

  it('the known deliberate gates are on the ledger', () => {
    const all = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    for (const gate of ['prompt-settle', 'commit-arrival', 'scene-curtain', 'task-host-arrival', 'reveal-busy',
      'start-press-refusal', 'external-draw-beat']) {
      expect(all.includes(`'${gate}'`), `the gate «${gate}» is declared`).to.equal(true);
    }
  });
});
