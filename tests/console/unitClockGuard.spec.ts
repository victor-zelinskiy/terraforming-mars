import {expect} from 'chai';
import * as fs from 'fs';
import {Baseline, BASELINE_FILE, scanUnitTree, wallSleeps} from './unitClockScan';

/**
 * A UNIT SPEC WAITS ON THE KERNEL'S CLOCK, NEVER THE WALL'S — the ratchet of `.claude/rules/tests.md` § Traps («A CLIENT
 * TIMER IS AN OWNED WAIT OF THE FLOW KERNEL»). A row that sleeps N ms of real time and then reads a module whose
 * timers chain on the kernel's clock reads a phase at a moment the machine chose; three of them went red once each in a
 * whole-suite run on 2026-12-05 (`commitArrival`, `planetFocus`, `terraformedScene`), green alone. The baseline
 * (`unitClockBaseline.json`, written from the ONE scan, `unitClockScan.ts`) freezes the per-file count of wall sleeps:
 * GROWTH fails (new debt in an old file, any in a new one — a new spec starts at ZERO); a FALL fails too until it is
 * locked in, in the same diff (`npx tsx tests/console/unitClockScan.ts --write`). The census is the worklist:
 * `npx tsx tests/console/unitClockScan.ts --census`.
 */
describe('a unit spec waits on the kernel\'s clock — wall-clock sleeps may only fall', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  const ADVICE = 'move the row onto the kernel\'s manual clock — `createManualClock` + `setFlowClock`, then ' +
    '`clock.advance(ms)` (one macrotask between steps lets a promise chain settle; `planetFocus.spec`, ' +
    '`terraformedScene.spec`) — or, when GSAP\'s clock is in the chain too, onto the motion clock (`installMotionClock`, ' +
    '`tests/client/testing/motionClock.ts`: `advance` / `until` / `drive`); a TRANSIENT is recorded at its edge ' +
    '(`watch(…, {flush: \'sync\'})`), never sampled; a module on real timers gets its own seam first';

  it('no spec file grows past its frozen count, and every fall is locked in', () => {
    const nl = String.fromCharCode(10);
    const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) as Baseline;
    const grew: Array<string> = [];
    const fell: Array<string> = [];
    const scan = scanUnitTree();
    for (const [rel, sleeps] of scan) {
      const frozen = baseline.files[rel] ?? 0;
      if (sleeps.length > frozen) {
        grew.push(`${rel}: ${frozen} → ${sleeps.length} — ${sleeps.map((s) => `${s.line}:${s.what}`).join(' · ')}`);
      } else if (sleeps.length < frozen) {
        fell.push(`${rel}: ${frozen} → ${sleeps.length}`);
      }
    }
    const stale = Object.keys(baseline.files).filter((rel) => !scan.has(rel));
    expect(grew, `a wall-clock sleep in a unit spec (${ADVICE}):` + grew.map((g) => nl + '  ' + g).join('')).to.deep.equal([]);
    expect(fell.concat(stale.map((rel) => `${rel}: file gone`)),
      'an improvement (or a deleted file) must be LOCKED IN — run `npx tsx tests/console/unitClockScan.ts --write` and ' +
      'commit the baseline in the same diff:' + fell.map((g) => nl + '  ' + g).join('')).to.deep.equal([]);
  });

  it('the scan counts what sleeps and nothing that does not (its own controls)', () => {
    const sleeps = (src: string) => wallSleeps(src).map((s) => s.what);
    // Inline sleeps — any delay but a literal zero, either resolver form.
    expect(sleeps('await new Promise((r) => setTimeout(r, 120));')).to.deep.equal(['setTimeout 120 ms']);
    expect(sleeps('await new Promise<void>((resolve) => setTimeout(() => resolve(), FOO_MS + 20));')).to.deep.equal(['setTimeout FOO_MS + 20 ms']);
    expect(sleeps('await new Promise((r) => setTimeout(r, 0));'), 'a flush waits for nothing').to.deep.equal([]);
    // A helper counts at its CALLS — a call with no argument or with 0 is a flush; its own body is no site.
    const helper = [
      'const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));',
      'await wait(800);',
      'await wait(0);',
      'await wait(SETTLE_MS * 2);',
      'function settle(ms = 0): Promise<void> {',
      '  return new Promise((resolve) => setTimeout(resolve, ms));',
      '}',
      'await settle();',
      'await settle(5);',
    ].join('\n');
    expect(sleeps(helper)).to.deep.equal(['wait(800)', 'wait(SETTLE_MS * 2)', 'settle(5)']);
    // Prose about a sleep is no sleep; a kernel-clock tick is no sleep; setImmediate is a flush.
    expect(sleeps('// await new Promise((r) => setTimeout(r, 500));')).to.deep.equal([]);
    expect(sleeps('async function tick(ms = 0) { clock.advance(ms); await new Promise((r) => setImmediate(r)); }\nawait tick(600);')).to.deep.equal([]);
    // A SAMPLER polls a transient on the wall clock — counted; a mention inside a string (a scanner's control) is not.
    expect(sleeps('const poll = setInterval(() => { seen ||= state.on; }, 5);')).to.deep.equal(['setInterval sampler']);
    expect(sleeps('const t = window.setInterval(f, 16);')).to.deep.equal(['setInterval sampler']);
    expect(sleeps('scanOf(\'await page.waitForTimeout(500); window.setInterval(f, 16);\');')).to.deep.equal([]);
    expect(sleeps('clearInterval(poll);')).to.deep.equal([]);
    // A scanner's fixture inside a template or a string is TEXT about a wait — the code around it still counts.
    expect(sleeps('const planted = `\nexport function later() {\n  return new Promise((resolve) => setTimeout(resolve, 10));\n}`;\n' +
      'await new Promise((r) => setTimeout(r, 30));'), 'the planted site is text; the line after it is a sleep').to.deep.equal(['setTimeout 30 ms']);
    expect(sleeps('keysOf(\'export const ready = new Promise<void>((r) => setTimeout(r, 1));\');')).to.deep.equal([]);
  });

  it('the baseline carries the total the files sum to', () => {
    const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) as Baseline;
    expect(Object.values(baseline.files).reduce((a, n) => a + n, 0)).to.equal(baseline.total);
  });
});
