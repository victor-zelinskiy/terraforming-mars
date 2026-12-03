import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE FINAL APPROACH IS ONE LAW — the static guard (`src/client/console/cardFlight/finalApproach.ts`; the behaviour:
 * `tests/client/components/console/flightFinalApproach.spec.ts`).
 *
 * A flight that bends onto a live place looks at the place INSIDE its own update, past a mark of its PATH, and carries
 * the offset the FOLLOWER gives it (`followPlace`). Three flights had each written the law
 * by hand and got it wrong the same way (the start's dock flights, the layout slide, the shared card carry —
 * 2026-12-03): the read scheduled on the timeline at a share of the TIME, the ramp keyed on a constant of the EASED
 * progress — on any ease-out the progress has run ahead of the time, so most of the correction arrived in ONE frame:
 * the hop at the end of a flight. And a residual tilt «squared out» by a formula that still held a quarter of it at the
 * switch. This guard refuses the two hand-written shapes and the snapping tilt wherever a console module writes them:
 *
 *  ① a ramp from a constant — `x <= MARK ? 0 : (x − MARK) / (1 − MARK)` (or its literal twin `(q − 0.75) / 0.25`);
 *  ② a read scheduled at a share of the time — a timeline position `… * <NAME>RETARGET_AT`;
 *  ③ a tilt cut at a switch — `p < 0.85 ? Math.cos(p * Math.PI * 0.5) : 0`;
 *  ④ the LATEST difference weighed by a ramp — `corr.x * approachWeight(corr.from, p)`: right for a place that moved
 *    once, a hop of `weight × step` for one that moves again under the flight (a sibling's landing re-flows the row).
 *    The offset a flight carries is the one `followPlace` returns — what is left to cover takes the step, never the pose.
 */

const CONSOLE = path.resolve(__dirname, '..', '..', 'src', 'client', 'console');
const COMPONENTS = path.resolve(__dirname, '..', '..', 'src', 'client', 'components', 'console');
const LAW = path.join('cardFlight', 'finalApproach.ts');

const RAMP_FROM_A_CONSTANT = /\?\s*0\s*:\s*\(\s*[\w.]+\s*-\s*([\w.]+)\s*\)\s*\/\s*(?:\(\s*1\s*-\s*\1\s*\)|0?\.\d+)/;
const READ_AT_A_SHARE_OF_TIME = /[+,]\s*[\w.]+\s*\*\s*\w*RETARGET\w*_AT\s*\)/;
const LATEST_DIFFERENCE_WEIGHED = /\b(?:approachWeight|heroRetargetWeight)\(/;
const TILT_CUT_AT_A_SWITCH = /<\s*0?\.\d+\s*\?\s*Math\.cos\(\s*[\w.]+\s*\*\s*Math\.PI\s*\*\s*0?\.5\s*\)\s*:\s*0/;

type Offence = {file: string, line: number, what: string, text: string};

function stripComments(source: string): string {
  const blank = (match: string) => match.replace(/[^\n]/g, ' ');
  return source.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:])\/\/.*$/gm, (match, lead: string) => lead + blank(match.slice(lead.length)));
}

function offencesOf(file: string, source: string): Array<Offence> {
  const out: Array<Offence> = [];
  stripComments(source).split('\n').forEach((text, i) => {
    const said = (what: string) => out.push({file, line: i + 1, what, text: text.trim().slice(0, 150)});
    if (RAMP_FROM_A_CONSTANT.test(text)) {
      said('a ramp from a constant — the offset is the follower’s: followPlace(bend, p, diff)');
    }
    if (READ_AT_A_SHARE_OF_TIME.test(text)) {
      said('a read scheduled at a share of the TIME — look at the place inside the update, past the mark of the PATH (followPlace)');
    }
    if (TILT_CUT_AT_A_SWITCH.test(text)) {
      said('a tilt cut at a switch — tiltLeft(p) reaches zero continuously');
    }
    if (LATEST_DIFFERENCE_WEIGHED.test(text)) {
      said('the latest difference weighed by a ramp — a place that moves again hops by weight × step: carry the offset followPlace returns');
    }
  });
  return out;
}

function walk(dir: string, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|vue)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('the final approach of a flight is ONE law (cardFlight/finalApproach.ts)', () => {
  describe('the scan SEES each shape (negative controls — a guard that finds nothing proves nothing)', () => {
    const whats = (code: string) => offencesOf('x.ts', code).map((o) => o.what.split(' — ')[0]);

    it('① a ramp from a constant, named or literal', () => {
      expect(whats('const cw = p <= RETARGET_AT ? 0 : (p - RETARGET_AT) / (1 - RETARGET_AT);')).to.deep.equal(['a ramp from a constant']);
      expect(whats('const cw = q <= 0.75 ? 0 : (q - 0.75) / 0.25;')).to.deep.equal(['a ramp from a constant']);
      expect(whats('const bent = followPlace(corr, p, diff);')).to.deep.equal([]);
    });

    it('② a read scheduled at a share of the time', () => {
      expect(whats('}, undefined, position + duration * CARRY_RETARGET_AT);')).to.deep.equal(['a read scheduled at a share of the TIME']);
      expect(whats('}, undefined, at + take + carry * RETARGET_AT);')).to.deep.equal(['a read scheduled at a share of the TIME']);
      expect(whats('if (p >= RETARGET_AT && opts.retarget !== undefined) {')).to.deep.equal([]);
    });

    it('③ a tilt cut at a switch', () => {
      expect(whats('rotationZ: tilt * (p < 0.85 ? Math.cos(p * Math.PI * 0.5) : 0),')).to.deep.equal(['a tilt cut at a switch']);
      expect(whats('rotationZ: tilt * tiltLeft(p),')).to.deep.equal([]);
    });

    it('④ the latest difference weighed by a ramp', () => {
      expect(whats('const cw = approachWeight(corr.from, p);')).to.deep.equal(['the latest difference weighed by a ramp']);
      expect(whats('x: at.x + corr.x * heroRetargetWeight(corr.from, p),')).to.deep.equal(['the latest difference weighed by a ramp']);
      expect(whats('x: at.x + bent.x,')).to.deep.equal([]);
    });

    it('a comment about a shape is not the shape', () => {
      expect(whats('// const cw = q <= 0.75 ? 0 : (q - 0.75) / 0.25;')).to.deep.equal([]);
    });
  });

  it('no console module writes the law by hand', () => {
    const offences: Array<string> = [];
    for (const file of [...walk(CONSOLE), ...walk(COMPONENTS)]) {
      if (file.endsWith(LAW)) {
        continue;
      }
      for (const o of offencesOf(path.relative(path.resolve(__dirname, '..', '..'), file), fs.readFileSync(file, 'utf8'))) {
        offences.push(`${o.file}:${o.line} — ${o.what}\n      ${o.text}`);
      }
    }
    expect(offences, 'a flight\'s final approach is written once:' + offences.map((o) => String.fromCharCode(10) + '  ' + o).join('')).to.deep.equal([]);
  });

  it('the flights that bend onto a live place go through the law (anti-vacuous: the three that were wrong)', () => {
    const uses = (rel: string) => /\bfollowPlace\(/.test(fs.readFileSync(path.join(CONSOLE, rel), 'utf8'));
    expect(uses('startDockMotion.ts'), 'the start\'s dock flights and the layout slide').to.equal(true);
    expect(uses(path.join('cardDeal', 'cardCarry.ts')), 'the shared card carry').to.equal(true);
    expect(uses(path.join('played', 'playedHeroDirector.ts')), 'the played hero (the law\'s first statement)').to.equal(true);
  });

  it('the played hero follows its place on the flight\'s CLOCK — its arc rests before the place, so «the path left» is no clock', () => {
    // (The numbers: `playedHeroModel.spec` § «FOLLOWED ON THE CLOCK» — over the path the rest profile packs the bend
    // into three frames. This is the wiring: the director hands the follower the time fraction it drives, not the
    // eased progress it draws by.)
    const director = fs.readFileSync(path.join(CONSOLE, 'played', 'playedHeroDirector.ts'), 'utf8');
    expect(/\bfollowPlace\(corr, prog\.q,/.test(director), 'followPlace(corr, prog.q, …)').to.equal(true);
    expect(/\bfollowPlace\(corr, p,/.test(director), 'never the path progress').to.equal(false);
  });
});
