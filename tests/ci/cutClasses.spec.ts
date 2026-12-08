import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {CAUSE_CLASS_MAX, causeClass, causePart} from '../../src/common/diagnostics/cause';

/*
 * A CLASS CUT AT ITS BOUND MAY NAME MORE THAN ONE DEFECT (FREEZE ZERO; the support and the program, 2026-12-01).
 *
 * A defect's class is what every list of excuses and every issue is keyed by. Each word of it is cut at a bound
 * (`causePart`), and so is the whole (`causeClass`, `CAUSE_CLASS_MAX`). Two defects whose names begin alike can then share
 * one class, and a row that excuses the one excuses the other. No such pair is known. But a committed row of a class that
 * stands AT the bound can't show what stood past it, so every such row is named here with what it is. A new one is red:
 * give the line a shorter head (so that what tells the defects apart fits), or name the row here and say why it can
 * hide nothing.
 *
 * What this can't see: a class cut somewhere else (a fuzz key's message, a reader's own cut), a list whose file is
 * named otherwise than the ones below — and `tests/e2e/censusScreensBaseline.json`, which it does not read (`NOT_CUT`):
 * a class of the screen census is the layout audit's own signature, and no word of it ever passes through `causePart`.
 */
const ROOT = path.join(__dirname, '..', '..');
/** The bound of one word, read off the function that cuts it. */
const PART_MAX = causePart('x'.repeat(CAUSE_CLASS_MAX * 2)).length;

/** Every committed list that may hold a class: baselines, ledgers, what is unwalked, planned or in quarantine. */
const LIST = /(?:aseline|edger|nwalked|uarantine|lanned)\w*\.json$/;

/**
 * A list whose classes are NEVER CUT is not read — with the reason, and the second test checks it against the code.
 * THE SCREEN CENSUS: its class is a kind and the layout audit's signature — a tag with at most two classes of the
 * element, taken by COUNT, and the tag of a nameless child after `>` (`tests/e2e/layoutAudit.ts`); the census's reader
 * (`fromCensus` in `scripts/ci/findings.mjs`) keys by that string as it is. A word of sixty letters there is sixty
 * letters of two class names (`span.con-handdock__pager-now.con-handdock__pager-now--next>b` reddened main on
 * 2026-12-08), and every long pair of names would redden it again for nothing.
 */
const NOT_CUT: Readonly<Record<string, string>> = {
  'tests/e2e/censusScreensBaseline.json': 'the layout audit\'s signatures, keyed as written: neither the audit nor the census\'s reader calls the cut',
};

/** The classes of a committed list that stand at a bound — and what each one is. */
const KNOWN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'tests/e2e/e2eGateBaseline.json': {
    'flow/anomaly/session:game/the-tick-threw-error:-the-supervisors-pass-is-broken-on-purp':
      'planted by console-stall-cause: its whole word is «…broken on purpose», and nothing else throws those words',
  },
  // (`tests/client/bottle/monkeyBaseline.json` held the excused `…deck-draw-lease:mandatory-choice×n-result-modaldra` here
  // until stage M ③ judged it on 2026-12-03: named by none of eight seed passes over three nights, it fell with the
  // eleven other rows of that baseline.)
};

function lists(dir: string, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      lists(full, out);
    } else if (LIST.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** Every string a JSON value holds, its keys too. */
function strings(value: unknown): Array<string> {
  if (typeof value === 'string') {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.flatMap(strings);
  }
  return value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([key, v]) => [key, ...strings(v)]) : [];
}

/**
 * A class: words joined by `/`, no space in it, and no `#` — `causePart` strips `#…` from every word, so no class can
 * hold one. (A path of a file reads the same, and stands at no bound; a per-site baseline's key — `<path>#<owner>#…`,
 * the wait census, the flag latches — is a path with `#`, and no class.)
 */
const isClass = (text: string): boolean => text.includes('/') && !/\s/.test(text) && !text.includes('#');
const atBound = (cls: string): boolean => cls.length >= CAUSE_CLASS_MAX || cls.split('/').some((word) => word.length >= PART_MAX);

describe('a class cut at its bound', () => {
  const files = ['tests', 'scripts'].flatMap((dir) => lists(path.join(ROOT, dir)));
  const read = files.map((file) => ({
    file: path.relative(ROOT, file).replace(/\\/g, '/'),
    classes: [...new Set(strings(JSON.parse(fs.readFileSync(file, 'utf8'))).filter(isClass))],
  })).filter((one) => NOT_CUT[one.file] === undefined);

  it('every committed row of one is named here, with what it is — a new one is red, and one that goes is taken out', () => {
    const found: Record<string, Array<string>> = {};
    for (const {file, classes} of read) {
      const cut = classes.filter(atBound).sort();
      if (cut.length > 0) {
        found[file] = cut;
      }
    }
    const known = Object.fromEntries(Object.entries(KNOWN).map(([file, rows]) => [file, Object.keys(rows).sort()]));
    expect(found, 'a class at its bound: what stood past the cut is not in its row').to.deep.equal(known);
    for (const rows of Object.values(KNOWN)) {
      for (const [cls, why] of Object.entries(rows)) {
        expect(why.length, `${cls}: a reason a reader can check`).to.be.above(40);
      }
    }
  });

  it('reads what it claims to read: the lists, the bound of the code, and both cuts', () => {
    expect(read.map((one) => one.file), 'the lists both sides keep').to.include.members([
      'tests/e2e/e2eGateBaseline.json', 'tests/client/bottle/monkeyBaseline.json', 'tests/e2e/monkeyBaseline.json',
      'tests/fuzz/engineFuzzBaseline.json',
    ]);
    expect(read.find((one) => one.file === 'tests/e2e/e2eGateBaseline.json')?.classes.length ?? 0, 'the gate\'s classes').to.be.above(10);
    expect(PART_MAX, 'a word is cut').to.be.within(20, CAUSE_CLASS_MAX - 1);

    // A list that is not read is one whose classes NOTHING cuts — read off the code that writes them and keys by them.
    expect(read.map((one) => one.file), 'a list never cut is not read').to.not.include.members(Object.keys(NOT_CUT));
    for (const [file, why] of Object.entries(NOT_CUT)) {
      expect(fs.existsSync(path.join(ROOT, file)), `${file}: the list stands`).to.eq(true);
      expect(why.length, `${file}: a reason a reader can check`).to.be.above(40);
    }
    const source = (file: string): string => fs.readFileSync(path.join(ROOT, file), 'utf8');
    const callsTheCut = (text: string): boolean => /\bcause(?:Part|Class)\b/.test(text) || text.includes('diagnostics/cause');
    for (const file of ['tests/e2e/layoutAudit.ts', 'tests/e2e/layoutAuditJudge.ts', 'tests/e2e/screenCensus.ts']) {
      expect(callsTheCut(source(file)), `${file}: the census's writer never calls the cut`).to.eq(false);
    }
    const findings = source('scripts/ci/findings.mjs');
    const from = findings.indexOf('function fromCensus()');
    const next = findings.indexOf('\nfunction ', from + 1);
    expect(from, 'the census\'s reader stands where this looks for it').to.be.above(0);
    expect(callsTheCut(findings.slice(from, next === -1 ? undefined : next)), 'the census\'s reader keys by the class as written').to.eq(false);
    expect(callsTheCut('const cls = causeClass(shape, words);'), 'CONTROL — a call of the cut is seen').to.eq(true);

    const word = 'a'.repeat(PART_MAX);
    expect(atBound(causeClass('liveness/stall', [`${word} and what tells it apart`])), 'a word that was cut').to.eq(true);
    expect(atBound(causeClass('liveness/stall', Array.from({length: 24}, (_, i) => `word ${String.fromCharCode(97 + i)} of it`))),
      'a whole class that was cut').to.eq(true);
    expect(atBound(causeClass('liveness/stall/unserved', ['none', 'board', 'view:nobody'])), 'a class that fits').to.eq(false);
    // The fault itself: two causes with one beginning are one class.
    expect(causeClass('flow/anomaly', [`${word} one`]), 'what the cut does').to.eq(causeClass('flow/anomaly', [`${word} other`]));
    // …and a class never holds `#` (the cut strips it), so a per-site key is no class while a real class still is.
    expect(causeClass('liveness/stall', ['projectCard#990', 'a#b and c']), 'the cut strips `#…`').to.not.include('#');
    expect(isClass('src/client/console/patentSale/consolePatentSale.ts#executePayout#loop-await#1'), 'a census key').to.eq(false);
    expect(isClass('src/client/console/boardBeatPark.ts#drainBoardBeatsIfDue#boardBeatParkState.draining#split'), 'a flag-latch key').to.eq(false);
    expect(isClass('wait-graph/ceiling/card-reaction:blocking-quiet'), 'a class').to.eq(true);
  });
});
