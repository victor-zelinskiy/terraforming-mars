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
 * THE FLOOR ONLY RAISES. A list of the television's profile set twenty-four texts of the screens before the game to the floor, and twenty-four of them had
 * been written larger by the sheet itself — `:where(html.con-profile-tv) .cm-rules .cm-row__sub { font-size: .9rem }` weighs less than the list, so the rules
 * of a party were read at the smallest size there is (2026-12-28). A class named at the floor by the profile has no larger size of its own that it beats.
 */
export function loweredByTheFloor(css: string): Array<string> {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const floor = new Set<string>();
  const own = new Map<string, number>();
  for (const [, selectors, body] of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const said = [...body.matchAll(/(?:^|[;\s])font-size:\s*([^;]+)/g)].at(-1)?.[1].trim();
    if (said === undefined) {
      continue;
    }
    for (const selector of selectors.split(/,(?![^(]*\))/).map((s) => s.trim().replace(/\s+/g, ' '))) {
      const named = /^html\.con-profile-tv (\.[\w-]+)$/.exec(selector)?.[1];
      if (named !== undefined && said === 'var(--con-t-floor)') {
        floor.add(named);
      }
      // (…its own size: said by the class, or by the sheet's couch block — `:where(…)` weighs nothing — and there by the class within its deck.)
      const mine = /^(?::where\(html\.con-profile-tv\) (?:\.[\w-]+ )?)?(\.[\w-]+)$/.exec(selector)?.[1];
      const rem = /^([\d.]+)rem$/.exec(said)?.[1];
      if (mine !== undefined && rem !== undefined) {
        own.set(mine, Math.max(own.get(mine) ?? 0, Number(rem)));
      }
    }
  }
  return [...floor].filter((name) => (own.get(name) ?? 0) > 0.8).sort();
}

describe('the couch\'s floor', () => {
  it('the reading: a text written larger and named at the floor is found; a smaller one, and one the profile itself sets large, are not', () => {
    const css = ':where(html.con-profile-tv) .cm-rules .cm-a { font-size: .9rem } .cm-b { font-size: .5rem } .cm-c { font-size: 1rem }' +
      ' html.con-profile-tv .cm-a, html.con-profile-tv .cm-b { font-size: var(--con-t-floor) } html.con-profile-tv .cm-c { font-size: 1.2rem }';
    expect(loweredByTheFloor(css)).to.deep.equal(['.cm-a']);
  });

  it('only raises: no text the sheet writes larger is named at it', async () => {
    const less = createRequire(__filename)('less') as {render(source: string, options: {filename: string}): Promise<{css: string}>};
    const entry = path.join(__dirname, '..', '..', 'src', 'styles', 'common.less');
    expect(loweredByTheFloor((await less.render(fs.readFileSync(entry, 'utf8'), {filename: entry})).css), 'take it off the floor\'s list').to.deep.equal([]);
  }).timeout(60_000);
});

/**
 * SMALL PRINT NEVER STANDS UNDER THE COUCH'S FLOOR — by construction. A kicker authored at .54rem for the desk is 22 px of the owner's 4K screen, where
 * the floor is 32. A list of names raised a hundred of them (2026-12-25), and two hundred and twenty-seven more stood on the pictures of the next census:
 * every component adds its own. So a size of the console under the floor is WRITTEN through `.con-small()` (`console.less`), which never goes under what
 * the profile states (`--con-t-least`) — and a bare one is a MARK: a tick, a lock, an arrow between two figures, a sign in its own disc, never a word
 * to read. (The band of the Parliament keeps its own ladder, `data-band-fit`: its words give way by whole members.)
 */
describe('small print of the console on the couch', () => {
  // (The compiler of the build itself — `npm run make:css`; the package states no types of its own.)
  const less = createRequire(__filename)('less') as {render(source: string, options: {filename: string}): Promise<{css: string}>};
  const FLOOR = 0.8;
  const MARKS = new Set([
    'cm-field__arrow', 'cm-vk__key--done', 'cm-vk__key--lang', // the badge of a pad's button on the corner of a key
    'con-jrail__phase-state', 'con-jrail__terminal-mark', 'con-strat__ownseal-tick', 'con-zoom__swap-mark', 'con-context__next-mark',
    'con-pseal__action-mark', 'con-reveal__closer-lock', 'con-cmpov__seat-crown',
    'con-agrant__arrow', 'con-armed__spark', 'con-colfocus__srcchip-mark', 'con-colfocus__xcell-plus', 'con-govsupport__rule-mark', 'con-hand__pickctx-mark',
    'con-hand__salebar-arrow', 'con-hand__salebar-spark', 'con-status__pstatus-glyph', 'con-status__pstatus-sizer-glyph', 'con-tdossier__row-join',
    'con-tgrant__arrow', 'con-wreward__arrow', 'con-zoom__flip-arrow',
    'cm-launch__rule', 'con-vchoice__seal', // the «◆» before a rule, the «✓» of a chosen tile: painted by a pseudo-element
    'con-parl__vote-stack', // a count sized by its pile (`--parl-stack-fig`)
    'con-band__chip', 'con-band__state', 'con-band__text', 'con-band__text--dim', // the line with a ladder of its own
  ]);
  /** The benches of the developer: no screen of the game. */
  const BENCH = /^con-(?:rxpg|tdpg)/;

  type Size = {name: string, rem: number};
  /** Every bare `font-size` in rem of a compiled sheet by the class it is given to; a size inside an at-rule or of a profile is stated for that place. */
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
        const rem = /(?:^|;)\s*font-size:\s*(\d*\.?\d+)rem\s*(?:;|$)/.exec(run)?.[1];
        run = '';
        if (rem === undefined || selector.startsWith('@') || open.some((outer) => outer.startsWith('@'))) {
          continue;
        }
        for (const one of selector.split(/,(?![^()]*\))/)) {
          const bare = one.trim().replace(/:(?:not|has|is|where)\((?:[^()]|\([^()]*\))*\)/g, '');
          const name = /\.(-?[_a-zA-Z][\w-]*)/.exec(bare.split(/[\s>]+/).pop() ?? '')?.[1];
          if (name !== undefined && !one.includes('con-profile-')) {
            out.push({name, rem: Number(rem)});
          }
        }
      } else {
        run += ch;
      }
    }
    return out;
  }
  function bareUnderTheFloor(css: string): ReadonlyArray<string> {
    return [...new Set(sizesOf(css).filter((s) => s.rem < FLOOR && /^(?:con-|cm)/.test(s.name) && !MARKS.has(s.name) && !BENCH.test(s.name))
      .map((s) => `${s.name} (${s.rem}rem)`))].sort();
  }
  const compiled = async (): Promise<string> => {
    const entry = path.join(__dirname, '..', '..', 'src', 'styles', 'common.less');
    return (await less.render(fs.readFileSync(entry, 'utf8'), {filename: entry})).css;
  };

  it('a size under the floor goes through `.con-small()` — or is a mark', async () => {
    const css = await compiled();
    expect(sizesOf(css).length, 'the sheet is read').to.be.greaterThan(500);
    expect(bareUnderTheFloor(css)).to.deep.equal([]);
  }).timeout(60_000);

  it('…and the television\'s profile states what it never goes under: the floor itself, on the page\'s own root', async () => {
    const css = await compiled();
    expect([...css.matchAll(/--con-t-least:\s*([^;]+);/g)].map((m) => m[1].trim()), 'one profile alone states it').to.deep.equal(['0.8rem', 'calc(var(--con-t-floor) / var(--con-parl-reading-fit, 1))']);
    expect(css).to.match(/html\.con-profile-tv\s*\{[^}]*--con-t-least:/);
    expect((css.match(/font-size:\s*max\([\d.]+rem, var\(--con-t-least, 0rem\)\)/g) ?? []).length).to.be.greaterThan(800);
  }).timeout(60_000);

  /** A part whose words are zoomed by a measured fit (the rem's own words: what stands in px is zoomed by `--con-ui-scale` beside it). */
  function zoomedByAFit(css: string): ReadonlyArray<string> {
    return [...new Set([...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:zoom|scale):\s*([^;{}]*var\(--[a-z0-9-]*fit\b[^;{}]*)/g)]
      .map((m) => m[1]).filter((value) => !value.includes('--con-ui-scale') && !/-zoom\)/.test(value)).map((value) => /--[a-z0-9-]*fit\b/.exec(value)![0]))].sort();
  }

  it('a part that a measured fit ENLARGES divides the floor by it: its words are over the floor already, and raised inside they outgrow their neighbours', async () => {
    // (The vote panel's reading, on 4K: «Ни одна карта не хранит данные…» was raised to .8rem and then zoomed by half, over two lines.)
    const css = await compiled();
    expect(zoomedByAFit(css), 'a new one says which it is: a fit that only shrinks, or one that divides the floor').to.deep.equal([
      '--con-parl-reading-fit', // ×.85 … ×1.8 (`READING_FIT_STEPS`) — divides
      '--con-parl-tile-fit', // ≤ 1 (`fitPartyPlaques`)
    ]);
    expect(css).to.match(/html\.con-profile-tv \.con-parl__info-readings\s*\{[^}]*--con-t-least:\s*calc\(var\(--con-t-floor\) \/ var\(--con-parl-reading-fit, 1\)\);/);
  }).timeout(60_000);

  it('CONTROL — a bare kicker is named; one that goes through the function, a mark, a profile\'s own size and a desk-only rule are not', () => {
    expect(bareUnderTheFloor(`
      .con-tgrant__label { font-size: 0.54rem; }
      .con-tgrant__name { color: red; font-size: 0.74rem }
      .con-src__label { font-size: max(0.68rem, var(--con-t-least, 0rem)); }
      .con-jrail__phase-state { font-size: 0.38rem; }
      html.con-profile-handheld .con-parl__chip { font-size: 0.5rem; }
      @media (max-width: 900px) { .con-parl__chip { font-size: 0.5rem; } }
    `)).to.deep.equal(['con-tgrant__label (0.54rem)', 'con-tgrant__name (0.74rem)']);
  });
});
