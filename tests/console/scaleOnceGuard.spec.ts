import {expect} from 'chai';
import {execFileSync} from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A WORD IS SCALED ONCE — the guard of the TV double-scale CLASS (the screen census on the couch's 4K, 2026-12-08: the
 * colonies' rail drew «КОСМИЧЕСКИЕ ГОРОДА» across the line over values half its height, its arrow cut by the rail's
 * edge — `text/cut/span.con-colonies__rail-arrow`).
 *
 * The console's chrome is sized in rem, and on the TV profile the root's font size carries the UI scale
 * (`--con-ui-scale`: 2 on a 4K panel). Px-authored content is integrated by `zoom: … var(--con-ui-scale)` on its slot.
 * A word sized in rem — or one that inherits its size from outside the slot — standing INSIDE such a slot is scaled
 * twice. The scale is 1 on every other profile: the class is invisible on a desk and on the handheld, and one screen's
 * picture says nothing about the next slot. So the construction is read instead — the compiled sheet and every
 * component's template, by `scripts/console-scale-once.mjs` (its header is the method).
 *
 * THE LAW: the zoom stands on the px content (the glyph, never its cell), or the word divides the scale back out once
 * (`zoom: calc(1 / var(--con-ui-scale, 1))`). THE LEDGER (`scaleOnceBaseline.json`) holds the places still to judge and
 * may only SHRINK: a new pair fails here by its name; a cured pair leaves the ledger in the same change.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const TOOL = path.join(ROOT, 'scripts', 'console-scale-once.mjs');
const CACHE = path.join(ROOT, 'node_modules', '.cache');
const LEDGER = path.join(__dirname, 'scaleOnceBaseline.json');

type Pair = {pair: string, slot: string, word: string, kind: 'rem' | 'inherited', font: string, zoom: string, places: Array<string>};
type Reading = {templates: number, rules: number, pairs: Array<Pair>};
type Ledger = {pairs: Record<string, {issue?: number, accepted?: string}>};

function reading(name: string, args: ReadonlyArray<string>): Reading {
  fs.mkdirSync(CACHE, {recursive: true});
  const json = path.join(CACHE, name);
  execFileSync(process.execPath, [TOOL, '--json', json, ...args], {cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
  return JSON.parse(fs.readFileSync(json, 'utf8')) as Reading;
}

/** The tool's word on a PLANTED sheet and template. */
function planted(name: string, css: string, template: string): Array<string> {
  fs.mkdirSync(CACHE, {recursive: true});
  const sheet = path.join(CACHE, `scale-once-${name}.css`);
  const markup = path.join(CACHE, `scale-once-${name}.html`);
  fs.writeFileSync(sheet, css);
  fs.writeFileSync(markup, template);
  return reading(`scale-once-${name}.json`, ['--css', sheet, '--template', markup]).pairs.map((p) => p.pair);
}

describe('a word is scaled once: no rem inside a slot zoomed by the UI scale', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(90_000); // the tool compiles the style bundle and parses every component's template once

  let read: Reading;
  before(() => {
    read = reading('scale-once.json', []);
  });

  it('the tool reads a real corpus: the whole client and the whole sheet', () => {
    expect(read.templates, 'the components are read').to.be.greaterThan(400);
    expect(read.rules, 'the rules that size or zoom are read').to.be.greaterThan(3000);
  });

  it('NO NEW PLACE — a word scaled twice that the ledger does not hold fails by its name', () => {
    const ledger = JSON.parse(fs.readFileSync(LEDGER, 'utf8')) as Ledger;
    const fresh = read.pairs.filter((p) => ledger.pairs[p.pair] === undefined)
      .map((p) => `${p.pair} — sized by ${p.font}, in a slot of zoom ${p.zoom} — ${p.places.join(' · ')}`);
    expect(fresh, 'put the zoom on the px content, or divide the scale back out of the word (the header is the law)').to.deep.equal([]);
  });

  it('A WORD OF A CHILD COMPONENT\'S GLYPH is no word of its host\'s template: `BenefitGlyph` stands in zoomed slots alone, and what it writes is in px', () => {
    // («или» between a colony's goods, raised to the couch's floor in rem: right on a 1920 page, whose scale is 1, and double on the true 4K, 2026-12-26.)
    const STYLES = path.join(ROOT, 'src', 'styles');
    const inRem = fs.readdirSync(STYLES).filter((f) => f.endsWith('.less')).flatMap((f) => {
      const sheet = fs.readFileSync(path.join(STYLES, f), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
      return [...sheet.matchAll(/([^{};]*\.benefit-glyph__(?:or|num|card-cycle-arrow)\b[^{};]*)\{([^{}]*)\}/g)]
        .filter(([, , body]) => /font-size:\s*(?:[\d.]+rem|var\()|\.con-small\(/.test(body)).map(([, selector]) => `${f}: ${selector.trim().replace(/\s+/g, ' ')}`);
    });
    expect(inRem, 'px of the glyph itself, once scaled by its host').to.deep.equal([]);
  });

  it('…AND A CARD\'S FACE IS SCALED AT ALL — a face is authored in px, so a slot that zooms it by a bare number draws half a card on a 4K panel', () => {
    // (The prologues of a campaign's carry-over were 170 px of a 4K screen under a band whose rem words had doubled: «✓ В ФИН…».)
    const STYLES = path.join(ROOT, 'src', 'styles');
    const bare = fs.readdirSync(STYLES).filter((f) => /^console.*\.less$/.test(f)).flatMap((f) =>
      fs.readFileSync(path.join(STYLES, f), 'utf8').split('\n').flatMap((line, i) =>
        (/\.pcard\)?\s*\{[^}]*(?<![-\w])zoom:\s*[\d.]+\s*;/.test(line) ? [`${f}:${i + 1} ${line.trim().slice(0, 90)}`] : [])));
    expect(bare, 'zoom: calc(<k> * var(--con-ui-scale, 1))').to.deep.equal([]);
  });

  it('THE LEDGER ONLY SHRINKS — a cured place leaves it in the same change, and every row names its ticket or its reason', () => {
    const ledger = JSON.parse(fs.readFileSync(LEDGER, 'utf8')) as Ledger;
    const found = new Set(read.pairs.map((p) => p.pair));
    expect(Object.keys(ledger.pairs).filter((k) => !found.has(k)), 'cured — take the row out').to.deep.equal([]);
    const unnamed = Object.entries(ledger.pairs)
      .filter(([, row]) => !(typeof row.issue === 'number' && row.issue > 0) && !(typeof row.accepted === 'string' && row.accepted.length > 20))
      .map(([k]) => k);
    expect(unnamed, 'a row with neither a ticket nor a reason').to.deep.equal([]);
    expect(Object.keys(ledger.pairs).length, 'the ledger as it stood on 2026-12-08 (thirteen at its first reading, four that noon, none that night) — it stays empty').to.be.at.most(0);
  });

  it('the colonies\' rail: the glyph rides the zoom, never the cell that holds the words', () => {
    expect(read.pairs.filter((p) => p.slot.startsWith('con-colonies__rail')).map((p) => p.pair)).to.deep.equal([]);
    const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
    const at = sheet.indexOf('\n    &__rail-cell--get {');
    const rule = sheet.slice(at, sheet.indexOf('\n    }', at));
    expect(rule, 'the cell itself is not zoomed').to.not.match(/\n\s{8}zoom:/);
    expect(rule, 'its glyph is').to.match(/\.benefit-glyph \{ zoom: var\(--con-ui-scale, 1\); \}/);
  });

  describe('CONTROL — the tool tells the class apart on planted sheets', () => {
    const SLOT = '.slot{zoom:var(--con-ui-scale, 1)}';

    it('small print that never goes under the couch\'s floor (`.con-small()`) is sized in rem all the same', () => {
      expect(planted('least', `${SLOT}.word{font-size:max(.7rem, var(--con-t-least, 0rem))}`, '<div class="slot"><span class="word">{{ x }}</span></div>'))
        .to.deep.equal(['slot ⊃ word (rem)']);
    });

    it('a word sized in rem inside a zoomed slot — and the same word sized by a token of the type scale', () => {
      expect(planted('rem', `${SLOT}.word{font-size:.7rem}`, '<div class="slot"><span class="word">{{ x }}</span></div>'))
        .to.deep.equal(['slot ⊃ word (rem)']);
      expect(planted('token', `${SLOT}html.con-profile-tv .word{font-size:var(--con-t-floor)}.word{font-size:11px}`, '<div class="slot"><span class="word">word</span></div>'))
        .to.deep.equal(['slot ⊃ word (rem)']);
    });

    it('a word with no size of its own inherits one that already carries the scale', () => {
      expect(planted('inherited', `${SLOT}.row{font-size:.9rem}`, '<div class="row"><span class="slot"><b>{{ n }}</b></span></div>'))
        .to.deep.equal(['slot ⊃ b (inherited)']);
    });

    it('what is NOT the class: a px word, a px size above, a word that gives the scale back, a slot with no text', () => {
      expect(planted('px', `${SLOT}.word{font-size:11px}`, '<div class="slot"><span class="word">{{ x }}</span></div>')).to.deep.equal([]);
      expect(planted('px-above', `${SLOT}.slot b{font-size:16px}`, '<div class="slot"><b>{{ n }}</b></div>')).to.deep.equal([]);
      expect(planted('divided', `${SLOT}.word{font-size:.7rem}.slot > .word{zoom:calc(1 / var(--con-ui-scale, 1))}`, '<div class="slot"><span class="word">{{ x }}</span></div>'))
        .to.deep.equal([]);
      expect(planted('no-text', `${SLOT}.word{font-size:.7rem}`, '<div class="slot"><i class="word"></i></div>')).to.deep.equal([]);
    });

    it('the selectors it must read right: a zoom on the child, a slot that gives its zoom up for a word, a mixin\'s size then the rule\'s own', () => {
      // The zoom stands on the CARD inside the tile — the tile's caption is beside it, not in it.
      expect(planted('child', '.tile > :is(.card, .pcard){zoom:calc(0.41 * var(--con-ui-scale, 1))}.cap{font-size:.56rem}',
        '<div class="tile"><div class="card"></div><span class="cap">{{ x }}</span></div>')).to.deep.equal([]);
      // A slot zoomed only while it holds a picture.
      expect(planted('holds', '.graphic:not(:has(> .text)){zoom:calc(1.32 * var(--con-ui-scale, 1))}.text{font-size:var(--con-t-secondary)}',
        '<div class="graphic"><i v-if="a" class="pic"></i><span v-else class="text">{{ x }}</span></div>')).to.deep.equal([]);
      // The LAST declaration of a body stands.
      expect(planted('last', `${SLOT}.word{font-size:.62rem;height:26px;font-size:10px}`, '<div class="slot"><span class="word">or</span></div>')).to.deep.equal([]);
      // Another profile's rule is not the TV's.
      expect(planted('profile', `${SLOT}.word{font-size:11px}html.con-profile-handheld .word{font-size:.6rem}`, '<div class="slot"><span class="word">or</span></div>'))
        .to.deep.equal([]);
    });

    it('the cascade it must follow: the rule that names the slot outweighs the word\'s bare rule wherever it stands in the sheet', () => {
      // (`.slot > .or { font-size: 10px }` is written INSIDE the slot's block, before the word's own `.or { .5rem }`.)
      expect(planted('weight', `${SLOT}.slot > .or{font-size:10px}.or{font-size:.5rem}`, '<span class="slot"><small class="or">or</small></span>')).to.deep.equal([]);
      expect(planted('weight-tv', `${SLOT}html.con-profile-tv .or{font-size:var(--con-t-floor)}.or{font-size:10px}`, '<span class="slot"><small class="or">or</small></span>'))
        .to.deep.equal(['slot ⊃ or (rem)']);
    });

    it('a token that CARRIES the scale is the scale: a slot zoomed by it holds a word, and one over it gives the scale back', () => {
      const QUEUE = '.qcard{zoom:var(--qzoom, calc(0.52 * var(--con-ui-scale, 1)))}';
      expect(planted('carrier', `${QUEUE}.reason{font-size:var(--con-t-body)}`, '<div class="qcard"><div class="reason">{{ x }}</div></div>'))
        .to.deep.equal(['qcard ⊃ reason (rem)']);
      expect(planted('carrier-back', `${QUEUE}.pill{font-size:.78rem}.queue .qcard .pill{zoom:calc(1 / var(--qzoom))}`,
        '<div class="queue"><div class="qcard"><span class="pill">{{ x }}</span></div></div>')).to.deep.equal([]);
    });

    it('the rail as it stood is told apart', () => {
      expect(planted('rail', '.cell--get{zoom:var(--con-ui-scale, 1)}.cell--get b{font-size:16px}.label{font-size:.65rem}html.con-profile-tv .label{font-size:var(--con-t-floor)}.arrow{font-size:1rem}',
        '<span class="cell cell--get"><span class="label">{{ $t(\'Space cities\') }}</span><b>{{ a }}</b><span class="arrow">→</span><b>{{ b }}</b></span>'))
        .to.deep.equal(['cell--get ⊃ arrow (rem)', 'cell--get ⊃ label (rem)']);
    });
  });
});
