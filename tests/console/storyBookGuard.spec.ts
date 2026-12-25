import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {DESIGN_MODES, isStoryId} from '../../src/common/diagnostics/stories';

/*
 * THE BOOK's DECLARATIONS ARE NAMES OF THE CODE (FREEZE ZERO, stage 8 «THE STORY IS TOLD» — slice 2's first guard;
 * docs/claude/console/freeze-zero/PLAN.md § 8, slice 1a's «open» list: «storyBookGuard — a duplicated / family-less /
 * never-opened id, `design(` outside its setting»).
 *
 * A story class is declared ONCE, at module scope, beside its teller (`story/storyBook.ts` — `const X =
 * declareStory('<family>:<kebab-name>', …)`), and its id is a word of the cause class every untold line is filed under
 * (`story/untold/<id>/<reason>`). Four ways that breaks without a single red at runtime:
 *  ① A BAD ID — not `<family>:<kebab-name>` of a known family. The runtime names it once (`story-book:bad-id`), on the
 *    page that happens to load the module; here it is red before it ships.
 *  ② AN ID DECLARED TWICE — two tellers, one class: their tallies merge, and a finding greps two literals.
 *  ③ A CLASS NEVER TOLD — declared, and no `open` · `tell` · `untold` · `tail` of it anywhere in its file: a story the
 *    book promises the reader exists and nothing ever ends (a door taken out and its declaration left behind).
 *  ④ `design(` OUTSIDE ITS SETTING — «no story is owed in this mode» is the PLAYER's setting, read in the very branch
 *    that calls it. Every call site is a row below with the setting it reads, and its mode is a word of the closed list
 *    (`DESIGN_MODES`). A new site is a decision for review, never a way to count a story out of the tally.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const TREE = path.join(ROOT, 'src', 'client');

/** ④ — every `.design(` call of a story (a class or an open story) with the setting its branch reads. */
const DESIGN_SITES: Readonly<Record<string, {count: number, setting: string}>> = {
  'src/client/console/startBonusGain.ts': {
    count: 1,
    setting: 'reduced motion (`consoleReducedMotionActive`): the opening\'s bonus snaps, no token is owed — the class at the seed',
  },
  'src/client/console/resourceTransfer/toldTransfers.ts': {
    count: 1,
    setting: 'reduced motion (`consoleReducedMotionActive`): a flight that did not begin owes none — its counters tick by design',
  },
  'src/client/console/story/waveUnits.ts': {
    count: 1,
    setting: 'reduced motion (`consoleReducedMotionActive`): the setting turned on between the promise and the flight — the engine flew nothing',
  },
};

export type Declaration = {file: string, line: number, id: string, name: string | undefined};
export type BookFinding = string;

/** The declarations and design calls of ONE source — comments stripped first (a doc's example is not a declaration). */
export function scanSource(file: string, source: string): {declarations: Array<Declaration>, designs: Array<{line: number, mode: string | undefined}>, told: Set<string>} {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const lines = code.split('\n');
  const declarations: Array<Declaration> = [];
  const designs: Array<{line: number, mode: string | undefined}> = [];
  lines.forEach((text, i) => {
    for (const m of text.matchAll(/(?:(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*)?declareStory\(\s*['"`]([^'"`]*)['"`]/g)) {
      declarations.push({file, line: i + 1, id: m[2], name: m[1]});
    }
    for (const m of text.matchAll(/\.design\(\s*(?:['"`]([^'"`]*)['"`])?/g)) {
      designs.push({line: i + 1, mode: m[1]});
    }
  });
  const told = new Set<string>();
  for (const {name} of declarations) {
    if (name !== undefined && new RegExp(`\\b${name.replace(/\$/g, '\\$')}\\.(?:open|tell|untold|tail)\\(|\\brunToldTransfers\\(${name.replace(/\$/g, '\\$')}\\b`).test(code)) {
      told.add(name);
    }
  }
  return {declarations, designs, told};
}

/** The four rules over a set of sources (path → text). Each finding names its file and line. */
export function judgeBook(sources: ReadonlyMap<string, string>, designSites: typeof DESIGN_SITES): Array<BookFinding> {
  const findings: Array<BookFinding> = [];
  const byId = new Map<string, Array<Declaration>>();
  const designsByFile = new Map<string, Array<{line: number, mode: string | undefined}>>();
  for (const [file, source] of sources) {
    const {declarations, designs, told} = scanSource(file, source);
    for (const d of declarations) {
      if (!isStoryId(d.id)) {
        findings.push(`① ${file}:${d.line} — «${d.id}» is not <family>:<kebab-name> of a known family (\`STORY_FAMILIES\`)`);
      }
      byId.set(d.id, [...(byId.get(d.id) ?? []), d]);
      if (d.name === undefined) {
        findings.push(`③ ${file}:${d.line} — «${d.id}» is declared without a name at module scope: nobody can tell it`);
      } else if (!told.has(d.name)) {
        findings.push(`③ ${file}:${d.line} — «${d.id}» (${d.name}) is never opened, told, said untold or tailed in its file`);
      }
    }
    if (designs.length > 0) {
      designsByFile.set(file, designs);
    }
  }
  for (const [id, where] of byId) {
    if (where.length > 1) {
      findings.push(`② «${id}» is declared ${where.length} times — ${where.map((d) => `${d.file}:${d.line}`).join(', ')}`);
    }
  }
  for (const [file, designs] of designsByFile) {
    const site = designSites[file];
    if (site === undefined) {
      findings.push(`④ ${file}:${designs[0].line} — \`design(\` with no row: name the player's setting its branch reads (DESIGN_SITES)`);
    } else if (designs.length !== site.count) {
      findings.push(`④ ${file} — ${designs.length} \`design(\` call(s), the row holds ${site.count}: a new site is a row of its own; a fall is locked in`);
    }
    for (const d of designs) {
      if (d.mode !== undefined && !(DESIGN_MODES as ReadonlyArray<string>).includes(d.mode)) {
        findings.push(`④ ${file}:${d.line} — mode «${d.mode}» is no word of DESIGN_MODES`);
      }
    }
  }
  for (const file of Object.keys(designSites)) {
    if (!designsByFile.has(file)) {
      findings.push(`④ ${file} — a row with no \`design(\` left: drop it`);
    }
  }
  return findings;
}

function readTree(): Map<string, string> {
  const sources = new Map<string, string>();
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|vue)$/.test(entry.name)) {
        const text = fs.readFileSync(full, 'utf8');
        if (text.includes('declareStory(') || text.includes('.design(')) {
          sources.set(path.relative(ROOT, full).replace(/\\/g, '/'), text);
        }
      }
    }
  };
  walk(TREE);
  return sources;
}

describe('story book guard — the book\'s declarations are names of the code (stage 8, slice 2)', function() {
  // (A static guard reads the tree once and owns its budget: mocha's 2 s is a budget for logic.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(30_000);
  let tree: Map<string, string>;
  before(() => {
    tree = readTree();
  });

  it('reads the tree: the classes of the book are found, the doc\'s own example is not one (the guard is not vacuous)', () => {
    const ids = [...tree].flatMap(([file, source]) => scanSource(file, source).declarations.map((d) => d.id));
    expect(ids, 'the opening\'s bonus gain').to.include('token:start-bonus');
    expect(ids.length, 'the book\'s classes').to.be.greaterThan(5);
    expect(ids.filter((id) => id === 'token:start-bonus'), 'the story book\'s doc comment names it — never a declaration').to.have.length(1);
  });

  it('every class is declared once, under a good id, beside a teller that tells it; every `design(` reads its setting', () => {
    expect(judgeBook(tree, DESIGN_SITES)).to.deep.eq([]);
  });

  it('controls — each rule names a planted breach by file and line', () => {
    const planted = new Map<string, string>([
      ['src/a.ts', 'const A = declareStory(\'token:Bad_Id\', {});\nA.untold(\'covered\', \'ticked\', \'x\');\n'],
      ['src/b.ts', 'const B = declareStory(\'token:twice\', {});\nB.open();\n'],
      ['src/c.ts', 'const C = declareStory(\'token:twice\', {});\nC.tail(\'ceiling\', \'ticked\');\n'],
      ['src/d.ts', '// const X = declareStory(\'token:doc-only\', {}); — a comment\nconst D = declareStory(\'card:never-told\', {});\nexport {D};\n'],
      ['src/e.ts', 'const E = declareStory(\'scene:fine\', {});\nE.design(\'reduced-motion\');\nE.untold(\'covered\', \'ticked\', \'x\');\n'],
      ['src/f.ts', 'const F = declareStory(\'tile:fine\', {});\nF.tell({}, () => ({is: \'told\'}));\nF.design(\'whatever\');\n'],
    ]);
    const found = judgeBook(planted, {'src/f.ts': {count: 1, setting: 'a control'}, 'src/gone.ts': {count: 1, setting: 'a control'}});
    expect(found.filter((f) => f.startsWith('① src/a.ts:1')), 'a bad id').to.have.length(1);
    expect(found.filter((f) => f.startsWith('② «token:twice» is declared 2 times')), 'an id twice').to.have.length(1);
    expect(found.filter((f) => f.startsWith('③ src/d.ts:2')), 'a class never told').to.have.length(1);
    expect(found.some((f) => f.includes('doc-only')), 'a comment is no declaration').to.eq(false);
    expect(found.filter((f) => f.startsWith('④ src/e.ts:2')), 'a design with no row').to.have.length(1);
    expect(found.filter((f) => f.startsWith('④ src/f.ts:3') && f.includes('«whatever»')), 'a mode outside the closed list').to.have.length(1);
    expect(found.filter((f) => f.startsWith('④ src/gone.ts')), 'a row with nothing left').to.have.length(1);
    expect(found, 'and nothing else').to.have.length(6);
  });
});
