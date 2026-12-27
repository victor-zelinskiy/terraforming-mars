import {expect} from 'chai';
import * as fs from 'fs';
import {createRequire} from 'module';
import * as path from 'path';

/**
 * TV TYPE-FLOOR GUARD (docs/CONSOLE_TV_PREMIUM_PLAN.md §3.4 / §8.1): the TV
 * profile's own stylesheet must never set text below the couch floor —
 * 0.8rem = 16 logical px. Base sheets may keep smaller handheld sizes;
 * the TV recomposition exists precisely to raise them, so a sub-floor
 * font-size HERE is always a bug.
 */
describe('console_tv.less type floor', () => {
  it('declares no font-size below 0.8rem', () => {
    const file = path.join(__dirname, '..', '..', 'src', 'styles', 'console_tv.less');
    const text = fs.readFileSync(file, 'utf8');
    const offenders: Array<string> = [];
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      const noComments = line.replace(/\/\*.*?\*\//g, '');
      if (noComments.trim().startsWith('*') || noComments.trim().startsWith('/*')) {
        return;
      }
      const m = noComments.match(/font-size:\s*(0?\.\d+)rem/);
      if (m !== null && Number(m[1]) < 0.8) {
        offenders.push(`${i + 1}: ${line.trim()}`);
      }
    });
    expect(offenders, 'sub-floor font sizes in the TV profile:\n' + offenders.join('\n')).to.be.empty;
  });
});

/**
 * A SIZE'S TOKEN EXISTS. `font-size: var(--con-t-small, .72rem)` stood under the floor on the couch for a month: nobody ever declared
 * `--con-t-small`, so the fallback was the size, on every profile, and no profile could raise it (the rating veto of a sealed dossier, 2026-12-25).
 */
describe('the type tokens (`--con-t-*`)', () => {
  it('every one a sheet reads is declared by some sheet', () => {
    const root = path.join(__dirname, '..', '..', 'src', 'styles');
    const read = new Map<string, string>();
    const declared = new Set<string>();
    for (const name of fs.readdirSync(root).filter((file) => file.endsWith('.less'))) {
      const text = fs.readFileSync(path.join(root, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, token] of text.matchAll(/var\(\s*(--con-t-[a-z0-9-]+)/g)) {
        read.set(token, read.get(token) ?? name);
      }
      for (const [, token] of text.matchAll(/(--con-t-[a-z0-9-]+)\s*:/g)) {
        declared.add(token);
      }
    }
    expect(read.size, 'the sheets read their sizes off tokens').to.be.greaterThan(5);
    expect([...read].filter(([token]) => !declared.has(token)).map(([token, file]) => `${token} (${file})`)).to.deep.equal([]);
  });
});

/**
 * SMALL PRINT HAS A WORD OF THE COUCH. A kicker authored at .54rem for the desk is 22 px of the owner's 4K screen, where the floor is 32; the census asks
 * a screen it stands on, and a hundred such sizes stood on screens it passed by a hair. The guard asks the sheets: a size of the console under
 * four fifths of the floor is either named by the TV profile or a MARK — a tick, a lock, a crown: a sign in its own disc, never a word to read.
 */
describe('small print of the console on the couch', () => {
  // (The compiler of the build itself — `npm run make:css`; the package states no types of its own.)
  const less = createRequire(__filename)('less') as {render(source: string, options: {filename: string}): Promise<{css: string}>};
  const SMALL = 0.64; // (four fifths of it, .8rem)
  const MARKS = new Set([
    'cm-vk__key--done', 'cm-vk__key--lang', // the badge of a pad's button on the corner of a key
    'con-jrail__phase-state', 'con-jrail__terminal-mark', 'con-strat__ownseal-tick', 'con-zoom__swap-mark', 'con-context__next-mark',
    'con-pseal__action-mark', 'con-reveal__closer-lock', 'con-cmpov__seat-crown',
    'con-band__text--dim', // no mark but a word between two figures of one line, on the bound itself: the line has its own ladder (`data-band-fit`)
  ]);
  /** The benches of the developer: no screen of the game. */
  const BENCH = /^con-(?:rxpg|tdpg)/;

  type Size = {name: string, rem: number, tv: boolean};
  /** Every `font-size` of a compiled sheet by the class it is given to; a size inside an at-rule or of another profile is not the couch's. */
  function sizesOf(css: string): ReadonlyArray<Size> {
    const out: Array<Size> = [];
    const open: Array<string> = [];
    let run = '';
    for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
      if (ch === '{') {
        open.push(run.trim());
        run = '';
      } else if (ch === '}') {
        const selector = open.pop() ?? '';
        const size = /(?:^|;)\s*font-size:\s*([^;]+)/.exec(run)?.[1].trim();
        run = '';
        if (size === undefined || selector.startsWith('@') || open.some((outer) => outer.startsWith('@'))) {
          continue;
        }
        for (const one of selector.split(/,(?![^()]*\))/)) {
          const bare = one.trim().replace(/:(?:not|has|is|where)\((?:[^()]|\([^()]*\))*\)/g, '');
          const name = /\.(-?[_a-zA-Z][\w-]*)/.exec(bare.split(/[\s>]+/).pop() ?? '')?.[1];
          const tv = one.includes('con-profile-tv');
          const rem = /^(\d*\.?\d+)rem$/.exec(size)?.[1];
          if (name !== undefined && (tv || (rem !== undefined && !/con-profile-(?:handheld|large)/.test(one)))) {
            out.push({name, rem: Number(rem ?? NaN), tv});
          }
        }
      } else {
        run += ch;
      }
    }
    return out;
  }
  function unnamed(css: string): ReadonlyArray<string> {
    const sizes = sizesOf(css);
    const named = new Set(sizes.filter((s) => s.tv).map((s) => s.name));
    return [...new Set(sizes.filter((s) => !s.tv && s.rem <= SMALL && /^(?:con-|cm)/.test(s.name) && !named.has(s.name) && !MARKS.has(s.name) && !BENCH.test(s.name))
      .map((s) => `${s.name} (${s.rem}rem)`))].sort();
  }

  it('every size at four fifths of the floor and under is named by the TV profile', async () => {
    const entry = path.join(__dirname, '..', '..', 'src', 'styles', 'common.less');
    const {css} = await less.render(fs.readFileSync(entry, 'utf8'), {filename: entry});
    expect(sizesOf(css).length, 'the sheet is read').to.be.greaterThan(1000);
    expect(unnamed(css)).to.deep.equal([]);
  }).timeout(60_000);

  it('CONTROL — a kicker with no word of the couch is named; one the profile raises, a mark and a desk-only rule are not', () => {
    expect(unnamed(`
      .con-tgrant__label { font-size: 0.54rem; }
      .con-band__state { font-size: 0.58rem; } html.con-profile-tv .con-band__state { font-size: var(--con-t-floor); }
      .con-jrail__phase-state { font-size: 0.38rem; }
      html.con-profile-handheld .con-parl__chip { font-size: 0.5rem; }
      @media (max-width: 900px) { .con-parl__chip { font-size: 0.5rem; } }
    `)).to.deep.equal(['con-tgrant__label (0.54rem)']);
  });
});
