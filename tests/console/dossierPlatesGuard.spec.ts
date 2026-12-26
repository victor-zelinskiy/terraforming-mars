import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A PLATE OF THE INFORMATION ASKS ITS OWN WIDTH — the static guard of the lower tier of the dossier (the field,
 * 2026-12-05: «ЭКРАН БОТА» with its counters under the next medallion and a digit over the Parliament plate; the screen
 * census of 2026-12-06 on a campaign table: `text/covered/b.con-deff__count`, `text/outside/span.con-dcmp__*`,
 * `text/outside/span.con-dparl__tokenlabel`, `text/covered/b.con-vpx__tile-value`).
 *
 * How many plates stand in the tier is the TABLE's business — a Parliament, a campaign: two, three or four of them —
 * so a layout that needs a width asks the PLATE for it (`@container dossier-plate`), never the display profile alone
 * and never «the door is alone in its tier». What a browser shows is the census's; this guard holds the construction.
 *
 * ① every plate of the lower tier is the container;
 * ② the bot's door stands two by two at the players' scale — four in a row, and the couch's large scale, only inside a
 *   container condition;
 * ③ the campaign plate is a column by default — the board beside a reading column only in a wide plate;
 * ④ the Parliament plate's lines yield by wrapping: the chair's mark inside the figure's reading line, the delegates
 *   never forced onto one row;
 * ⑤ earned emblems are sized FROM their disc and their count (the points explorer's tile).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');
const sheet = (name: string): string => read('src', 'styles', name).replace(/\/\*[\s\S]*?\*\//g, '');
const dossier = sheet('console_info_dossier.less');
const consoleLess = sheet('console.less');

/** The bodies of every `@container dossier-plate (…) { … }` block of a sheet, by their condition. */
function containerBlocks(text: string): Array<{condition: string, body: string}> {
  const blocks: Array<{condition: string, body: string}> = [];
  const head = /@container dossier-plate \(([^)]*)\) \{/g;
  for (let m = head.exec(text); m !== null; m = head.exec(text)) {
    let depth = 1;
    let at = head.lastIndex;
    while (depth > 0 && at < text.length) {
      const ch = text[at++];
      depth += ch === '{' ? 1 : ch === '}' ? -1 : 0;
    }
    blocks.push({condition: m[1], body: text.slice(head.lastIndex, at - 1)});
  }
  return blocks;
}
/** A sheet with its `@container dossier-plate` blocks cut out — what applies whatever the plate's width is. */
function outsideContainers(text: string): string {
  let out = text;
  for (const block of containerBlocks(text)) {
    out = out.replace(block.body, '');
  }
  return out;
}

/** What makes a door's layout depend on the tier's composition — an empty list is a door that asks its plate. */
function doorAsksTheTier(text: string): Array<string> {
  const found: Array<string> = [];
  const bare = outsideContainers(text);
  if (/--bot[^{}]*\{[^{}]*grid-template-columns:\s*repeat\(4/.test(bare) || /&--bot &__families \{ grid-template-columns: repeat\(4/.test(bare)) {
    found.push('four medallions in one row whatever the plate\'s width');
  }
  if (/html\.con-profile-tv \.con-deffs--bot \{/.test(bare)) {
    found.push('the couch\'s large scale whatever the plate\'s width');
  }
  return found;
}

describe('a plate of the Information asks its own width', () => {
  const blocks = containerBlocks(dossier);
  const wide = (min: number): string => blocks.filter((b) => new RegExp(`min-width:\\s*${min}rem`).test(b.condition)).map((b) => b.body).join('\n');
  const narrow = blocks.filter((b) => /max-width/.test(b.condition)).map((b) => b.body).join('\n');

  it('① every plate of the lower tier is the container `dossier-plate`', () => {
    expect(dossier).to.match(/&__tier--plates > &__zone \{ container: dossier-plate \/ inline-size; \}/);
    // …and a zone's width never comes from its content (an inline-size container's intrinsic width is zero).
    const zoneAt = dossier.indexOf('\n    &__zone {');
    const zone = dossier.slice(zoneAt, dossier.indexOf('\n    }', zoneAt));
    expect(zone).to.match(/flex:\s*1 1 0;/);
    expect(zone).to.match(/min-width:\s*0;/);
  });

  describe('② the bot\'s door stands at the players\' scale unless its plate has the width', () => {
    it('four in a row and the couch\'s scale live inside a container condition only', () => {
      expect(doorAsksTheTier(dossier)).to.deep.equal([]);
      expect(blocks.some((b) => /\.con-deffs--bot \.con-deffs__families \{ grid-template-columns: repeat\(4/.test(b.body)), 'four in a row — inside a condition').to.eq(true);
      expect(blocks.some((b) => /html\.con-profile-tv \.con-deffs--bot \{/.test(b.body)), 'the couch\'s scale — inside a condition').to.eq(true);
    });

    it('a deck\'s name takes two lines before it is cut', () => {
      const at = dossier.indexOf('&--bot .con-deff__label {');
      expect(at, 'the door\'s label rule').to.be.greaterThan(-1);
      const label = dossier.slice(at, dossier.indexOf('}', at));
      expect(label).to.match(/-webkit-line-clamp:\s*2;/);
      expect(label).to.match(/white-space:\s*normal;/);
    });

    it('the couch\'s scale asks for more width than four of its medallions with their names take (52 rem)', () => {
      const couch = blocks.find((b) => /html\.con-profile-tv \.con-deffs--bot \{/.test(b.body));
      const min = Number(/min-width:\s*([\d.]+)rem/.exec(couch?.condition ?? '')?.[1] ?? '0');
      expect(min).to.be.greaterThan(52);
    });

    it('CONTROL — the door as it stood is told apart', () => {
      const stood = [
        '.con-deffs {',
        '    &--bot { justify-content: center; gap: 1.1rem; }',
        '    &--bot &__families { grid-template-columns: repeat(4, minmax(0, 1fr)); }',
        '}',
        'html.con-profile-tv .con-deffs--bot {',
        '    .con-deff__disc { width: 5.2rem; height: 5.2rem; }',
        '}',
      ].join('\n');
      expect(doorAsksTheTier(stood)).to.deep.equal([
        'four medallions in one row whatever the plate\'s width',
        'the couch\'s large scale whatever the plate\'s width',
      ]);
    });
  });

  describe('③ the campaign plate is a column unless its plate is wide', () => {
    const cmpAt = dossier.indexOf('\n.con-dcmp {');
    const cmp = dossier.slice(cmpAt, dossier.indexOf('\n}\n', cmpAt));

    it('by default the board stands beside the route and the name only — every other line takes the plate\'s width', () => {
      expect(cmpAt, 'the plate\'s sheet').to.be.greaterThan(-1);
      expect(cmp).to.match(/display:\s*grid;/);
      expect(cmp).to.match(/grid-template-columns:\s*auto minmax\(0, 1fr\);/);
      expect(cmp).to.match(/&__read \{ display: contents; \}/);
      expect(cmp).to.match(/&__tp, &__tpnote, &__corps \{ grid-column: 1 \/ -1; min-width: 0; \}/);
      expect(cmp, 'no 8.5 rem board in a plate of any width').to.not.match(/width:\s*8\.5rem;/);
    });

    it('the side-by-side composition is the wide plate\'s', () => {
      const body = wide(30);
      expect(body).to.match(/\.con-dcmp \{[^}]*display:\s*flex;/);
      expect(body).to.match(/\.con-dcmp__board \{[^}]*width:\s*8\.5rem;/);
      expect(body).to.match(/\.con-dcmp__read \{[^}]*display:\s*flex;/);
    });
  });

  describe('④ the Parliament plate\'s lines yield by wrapping', () => {
    const parlAt = dossier.indexOf('\n.con-dparl {');
    const parl = dossier.slice(parlAt, dossier.indexOf('\n}\n', parlAt));
    const rule = (name: string): string => {
      const at = parl.indexOf(`\n    &__${name} {`);
      return at < 0 ? '' : parl.slice(at, parl.indexOf('\n    }', at));
    };

    it('the chair\'s mark stands inside the figure\'s reading line, and that line wraps', () => {
      const vue = read('src', 'client', 'components', 'console', 'info', 'ConsoleDossierParliament.vue');
      expect(vue).to.match(/<span class="con-dparl__leadread">\s*<span class="con-dparl__inflabel">[\s\S]*?<span v-if="reading\.chairman" class="con-dparl__chair" data-parl-zone-chairman>/);
      expect(rule('leadread')).to.match(/flex-wrap:\s*wrap;/);
      expect(rule('leadread')).to.match(/min-width:\s*0;/);
      expect(rule('inf'), 'the figure itself never yields').to.match(/flex:\s*none;/);
    });

    it('the delegates are ONE ROW by construction: the row never wraps by what fitted, the resolutions\' token is the one that yields', () => {
      expect(rule('delegates')).to.match(/flex-wrap:\s*nowrap;/);
      expect(parl).to.match(/&__token:not\(&__token--slots\) \{ flex: none; \}/);
      expect(parl).to.match(/&__token--slots \{ flex: 0 1 auto; min-width: min-content; \}/);
      // (One rule for every profile: a profile that states the row's wrap states a second construction.)
      expect(dossier, 'no profile restates the row').to.not.match(/html\.con-profile-\w+[^{}]*\{[^{}]*\.con-dparl__delegates \{[^}]*wrap/);
    });

    it('in a QUARTER of the tier the resolutions\' socket takes a row of its own — by the tier\'s count, never by a width in rem', () => {
      // FOUR PLATES is the rule, said as it is: a third of the tier on the 7-inch frame (18 rem) and a quarter on the
      // couch (16.7 rem) stand a rem apart — a bound in rem between them was crossed by the first profile measured.
      const at = dossier.indexOf('\n.con-dossier__tier--plates:has(> .con-dossier__zone:nth-child(4)) {');
      expect(at, 'the rule of four plates').to.be.greaterThan(-1);
      const quarter = dossier.slice(at, dossier.indexOf('\n}\n', at));
      expect(quarter).to.match(/\.con-dparl__delegates \{ flex-wrap: wrap;/);
      expect(quarter).to.match(/\.con-dparl__token--slots \{ flex: 1 1 100%; flex-direction: row; flex-wrap: wrap;/);
      expect(narrow, 'no rule of the Parliament plate hangs on a width in rem').to.not.match(/\.con-dparl/);
    });
  });

  describe('⑤ earned emblems stand inside their disc — the points explorer\'s tile', () => {
    /** What lets a cluster of emblems run over its tile's words — an empty list is a cluster sized from its disc. */
    const runsOver = (text: string): Array<string> => {
      const found: Array<string> = [];
      if (!/&__tile-disc \.con-dscore__emblem \{[^}]*--con-vpx-emblem:[^;]*var\(--con-vpx-disc[^;]*var\(--con-vpx-n\)/.test(text)) {
        found.push('an emblem\'s size does not come from the disc and the count');
      }
      if (!/&__tile-disc \.con-dscore__emblem \+ \.con-dscore__emblem \{ margin-left: calc\(var\(--con-vpx-emblem\) \* -\.46\); \}/.test(text)) {
        found.push('the overlap is not the emblem\'s own share');
      }
      return found;
    };

    it('an emblem is sized from the disc and from how many were earned', () => {
      expect(runsOver(consoleLess)).to.deep.equal([]);
      for (const n of [1, 2, 3, 4, 5]) {
        expect(consoleLess, `the count ${n}`).to.contain(`&__tile-disc .con-dscore__emblems[data-emblems="${n}"] { --con-vpx-n: ${n}; }`);
      }
    });

    it('every profile sizes the DISC by the one token the emblems read', () => {
      expect(consoleLess).to.match(/&__tile-disc\.con-dscore__disc \{ flex: none; width: var\(--con-vpx-disc, 3\.6rem\); height: var\(--con-vpx-disc, 3\.6rem\); \}/);
      expect(consoleLess).to.match(/&__tile-disc\.con-dscore__disc \{ --con-vpx-disc: 2\.4rem; \}/);
      expect(sheet('console_tv.less')).to.match(/&__tile-disc\.con-dscore__disc \{ --con-vpx-disc: 5\.2rem; \}/);
      for (const text of [consoleLess, sheet('console_tv.less')]) {
        expect(text, 'no profile sets the disc\'s width past the token').to.not.match(/&__tile-disc\.con-dscore__disc \{ width: [\d.]+rem;/);
      }
    });

    it('the arithmetic: a cluster of n emblems is never wider than its disc', () => {
      // e = min(2.8, D × .92 / (1 + (n − 1) × .54)); the cluster is e × (1 + (n − 1) × .54).
      for (const disc of [2.4, 3.6, 5.2]) {
        for (const n of [1, 2, 3, 4, 5, 6]) {
          const emblem = Math.min(2.8, disc * .92 / (1 + (n - 1) * .54));
          expect(emblem * (1 + (n - 1) * .54), `${n} emblem(s) in a ${disc} rem disc`).to.be.at.most(disc);
        }
      }
    });

    it('CONTROL — the cluster as it stood is told apart', () => {
      const stood = '&__tile-disc.con-dscore__disc { flex: none; width: 3.6rem; height: 3.6rem; }';
      expect(runsOver(stood)).to.deep.equal([
        'an emblem\'s size does not come from the disc and the count',
        'the overlap is not the emblem\'s own share',
      ]);
    });
  });

  describe('⑥ the Information\'s head: the crumb has the line, the meta takes what is left', () => {
    const headAt = consoleLess.indexOf('\n    &__head {', consoleLess.indexOf('\n.con-info {'));
    const head = consoleLess.slice(headAt, consoleLess.indexOf('\n    }', headAt));
    /** What lets the meta stand over the crumb — an empty list is a head where the row itself tells them apart. */
    const metaOverCrumb = (text: string): Array<string> => {
      const found: Array<string> = [];
      if (!/\.con-wshead__layer--deep \{[^}]*position:\s*relative;/.test(text)) {
        found.push('the crumb\'s tail is an overlay (the row does not know where it ends)');
      }
      if (!/\.con-wshead__trailing \{[^}]*flex:\s*1 1 0;/.test(text)) {
        found.push('the meta never yields');
      }
      return found;
    };

    it('the crumb\'s tail stands in the flow, and the meta is the row\'s one flexible member', () => {
      expect(headAt, 'the head\'s rule').to.be.greaterThan(-1);
      expect(metaOverCrumb(head)).to.deep.equal([]);
      expect(head).to.match(/\.con-wshead__aux \{ flex: 0 1 auto; \}/);
    });

    it('inside the meta a chip never yields a letter; the corporation\'s line yields by an ellipsis in its own box', () => {
      expect(consoleLess).to.match(/&__chip \{ flex: none; white-space: nowrap; \}/);
      expect(consoleLess).to.match(/&__corp \{ flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;/);
    });

    it('the meta\'s copy names what it counts: the other corporations, the bot\'s difficulty', () => {
      const vue = read('src', 'client', 'components', 'console', 'ConsoleInfoMode.vue');
      expect(vue).to.contain('translateTextWithParams(\'and ${0} more corporation(s)\'');
      expect(vue).to.contain('translateTextWithParams(\'Difficulty: ${0}\'');
      const ru = read('src', 'locales', 'ru', 'console.json');
      expect(ru).to.contain('"and ${0} more corporation(s)": "ещё ${0} {корпорация|корпорации|корпораций}"');
      expect(ru).to.contain('"Difficulty: ${0}": "Уровень сложности: ${0}"');
    });

    it('CONTROL — the chassis\'s own head (the tail an overlay, the meta rigid) is told apart', () => {
      expect(metaOverCrumb('.con-wshead__subject { font-weight: 700; }')).to.deep.equal([
        'the crumb\'s tail is an overlay (the row does not know where it ends)',
        'the meta never yields',
      ]);
    });
  });

  describe('⑦ what stood outside its box on the bot\'s board and in the sealed score', () => {
    const marsbot = sheet('marsbot.less');

    it('a cell\'s multiplier is its icon\'s badge — the glyph\'s box is the icon\'s', () => {
      expect(marsbot).to.match(/\.mb-glyph \{ position: relative; \}/);
      expect(marsbot).to.match(/\.mb-ico \+ \.mb-glyph__multi \{\s*position: absolute;/);
    });

    /** Every glyph of the board's template that prints a multiple, with how that multiple stands in its cell. */
    function multiplesOf(template: string): Array<{glyph: string, stands: 'badge' | 'column' | 'beside'}> {
      const out: Array<{glyph: string, stands: 'badge' | 'column' | 'beside'}> = [];
      const glyph = /<span v-else-if="glyphFor\(cell\)\.kind === '(\w+)'" class="mb-glyph([^"]*)"([^>]*)>([\s\S]*?)(?=<span v-else-if="glyphFor|<\/template>)/g;
      for (let m = glyph.exec(template); m !== null; m = glyph.exec(template)) {
        const body = m[4];
        if (!body.includes('mb-glyph__multi')) {
          continue;
        }
        const badge = /<i class="mb-ico[^>]*><\/i>\s*<span[^>]*class="mb-glyph__multi"/.test(body);
        const column = /mb-glyph--priced/.test(m[2] + m[3]);
        out.push({glyph: m[1], stands: badge ? 'badge' : column ? 'column' : 'beside'});
      }
      return out;
    }

    it('a multiple NEVER stands beside its mark: it is the icon\'s badge, or — a mark with no icon — a line under it', () => {
      const template = read('src', 'client', 'components', 'marsbot', 'MarsBotTracks.vue');
      const multiples = multiplesOf(template);
      expect(multiples.map((x) => x.glyph), 'the glyphs that print a multiple').to.include.members(['param', 'floater', 'colony', 'token']);
      expect(multiples.filter((x) => x.stands === 'beside').map((x) => x.glyph), 'a multiple beside its mark').to.deep.equal([]);
      expect(marsbot).to.match(/\.mb-glyph--priced \{ flex-direction: column;[^}]*line-height: 1;/);
    });

    it('on the couch a cell\'s figure stands at the floor of its type, the badge running into the free side of the cell', () => {
      expect(marsbot).to.match(/html\.con-profile-tv & \.mb-glyph__multi \{ font-size: 16px; \}/);
      expect(marsbot).to.match(/html\.con-profile-tv & \.mb-ico \+ \.mb-glyph__multi \{ right: -14px;/);
    });

    it('CONTROL — a multiple written beside a text mark is told apart', () => {
      const planted = '<template>' +
        '<span v-else-if="glyphFor(cell).kind === \'colony\'" class="mb-glyph mb-glyph--ma">◉<span class="mb-glyph__multi">−5</span></span>' +
        '<span v-else-if="glyphFor(cell).kind === \'token\'" class="mb-glyph"><i class="mb-ico"></i>\n<span v-if="x" class="mb-glyph__multi">×2</span></span>' +
        '</template>';
      expect(multiplesOf(planted)).to.deep.equal([{glyph: 'colony', stands: 'beside'}, {glyph: 'token', stands: 'badge'}]);
    });

    it('on the handheld the sealed score is a band over a row of facts — its words take the zone\'s width', () => {
      const at = dossier.indexOf('\nhtml.con-profile-handheld {');
      const handheld = dossier.slice(at, dossier.indexOf('\n}\n', at));
      expect(handheld).to.match(/\.con-dossier__zone \.con-dsealed \{ flex-direction: column;/);
      expect(handheld).to.match(/\.con-dossier__zone \.con-dsealed__cell \{[^}]*grid-template-columns:\s*auto minmax\(0, 1fr\);/);
      expect(handheld).to.match(/\.con-dossier__zone \.con-dsealed__facts \{ flex-direction: row;/);
    });
  });
});
