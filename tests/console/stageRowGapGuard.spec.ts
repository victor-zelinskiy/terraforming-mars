import {expect} from 'chai';
import {execFileSync} from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE LINE THE BROWSER LAYS OUT IS THE LINE THE ENGINE SOLVED — NO PROFILE'S FLAT `gap` REACHES A STAGE ROW.
 *
 * A workspace's row of cards (`.con-ws-stage-row`) is solved by one engine (`consoleWsStageLayout`): the cards' zoom,
 * the gap between them and where the line breaks — together, published on the row. The base sheet hands the solved
 * gap to the browser (`column-gap: var(--con-ws-stage-gap)`), at the weight of two classes. A profile's ladder that
 * writes a flat `gap` on the same element under `html.con-profile-…` outweighs it, and the browser lays out a line the
 * engine never solved. It shipped TWICE:
 *   · the TV ladder — 96 px over a solved 30: a merged Pluto payout wrapped and was cropped at 4K;
 *   · the Deck's ladder (found by the screen census, 2026-12-08) — 28 px over a solved 16 in a drawn reveal: three
 *     received cards of Red Tech Convention 2 px wider than their row, the third on a row the stage has no height
 *     for, two names under the head; and 12 px under every other stage row, where the ring was solved to clear 16.
 *
 * So the question is asked of the CASCADE, for every profile and every element the templates make a stage row: which
 * declaration of `column-gap` wins — and it must be the solved one. The sheet is the COMPILED one (a selector's weight
 * is not in the LESS source: `&__strip` under a profile block is three words of it).
 *
 * What a browser shows is the contract's: `tests/e2e/stageRow.ts` § `expectStageRowAsSolved` (the gap used is the gap
 * solved, the line breaks where the shape says, the row holds its lines) — `console-red-tech-convention` on the Deck.
 */
const ROOT = path.resolve(__dirname, '..', '..');

/** The elements the templates make a stage row: what else each one is. Checked against the templates below. */
const STAGE_ROWS: ReadonlyArray<{host: string, classes: ReadonlyArray<string>}> = [
  {host: 'ConsoleTaskHost.vue', classes: ['con-cards__strip', 'con-ws-stage-row']},
  {host: 'ConsoleRevealOverlay.vue', classes: ['con-cards__strip', 'con-reveal__strip', 'con-ws-stage-row']},
  {host: 'ConsoleActionComposer.vue', classes: ['con-cards__strip', 'con-ws-stage-row', 'con-composer__beatrow']},
  {host: 'deckPick/ConsoleDeckPick.vue', classes: ['con-cards__strip', 'con-ws-stage-row', 'con-deckpick__row']},
  {host: 'externalDraw/ConsoleExternalDrawWorkspace.vue', classes: ['con-cards__strip', 'con-ws-stage-row', 'con-extdraw__row']},
];
/** A modifier of a strip that NEVER stands on a stage row — each with the reason a reader can check in the template. */
const NEVER_ON_A_STAGE_ROW: Readonly<Record<string, string>> = {
  'con-cards__strip--grid': 'the task host makes a row a stage row only while it is not a grid (`embedded && !gridMode`)',
  'con-cards__strip--few': 'the start scene\'s own strip (`ConsoleStartScene`) — it is never a stage row',
};
/** An ancestor no stage row stands under. */
const NEVER_OVER_A_STAGE_ROW: Readonly<Record<string, string>> = {
  'con-start__cands': 'a selector of the start scene\'s candidate strip that no template renders today',
};
const PROFILES = [undefined, 'handheld', 'standard', 'large', 'tv'] as const;

type Rule = {selector: string, subject: string, value: string, weight: number, order: number};

/** Every rule of a sheet that declares the gap between columns (`column-gap`, or the `gap` shorthand), one selector each. */
function gapRules(css: string): Array<Rule> {
  const out: Array<Rule> = [];
  let order = 0;
  const splitTop = (list: string): Array<string> => {
    const parts: Array<string> = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < list.length; i++) {
      depth += list[i] === '(' ? 1 : list[i] === ')' ? -1 : 0;
      if (list[i] === ',' && depth === 0) {
        parts.push(list.slice(from, i));
        from = i + 1;
      }
    }
    parts.push(list.slice(from));
    return parts.map((p) => p.trim()).filter((p) => p !== '');
  };
  const walk = (text: string): void => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open < 0) {
        break;
      }
      const head = text.slice(i, open).trim();
      let depth = 1;
      let at = open + 1;
      while (depth > 0 && at < text.length) {
        depth += text[at] === '{' ? 1 : text[at] === '}' ? -1 : 0;
        at++;
      }
      const body = text.slice(open + 1, at - 1);
      if (head.startsWith('@')) {
        if (/^@(?:media|container|supports|layer)/.test(head)) {
          walk(body);
        }
      } else {
        // The LAST declaration of a body stands; `gap: a b` is `row-gap: a; column-gap: b`.
        const declared = [...body.matchAll(/(?:^|;)\s*(column-gap|gap)\s*:\s*([^;]+)/g)].pop();
        if (declared !== undefined) {
          const value = declared[2].trim();
          for (const selector of splitTop(head)) {
            // The subject: what stands after the last combinator that is not inside a functional pseudo-class.
            let depthAt = 0;
            let cut = 0;
            for (let k = 0; k < selector.length; k++) {
              depthAt += selector[k] === '(' ? 1 : selector[k] === ')' ? -1 : 0;
              if (depthAt === 0 && /[\s>+~]/.test(selector[k])) {
                cut = k + 1;
              }
            }
            const classes = (selector.match(/\.[A-Za-z0-9_-]+|\[[^\]]*\]|:(?!not\(|is\(|where\(|has\(|:)[\w-]+/g) ?? []).length;
            const tags = selector.split(/\s*[>+~]\s*|\s+/).filter((c) => /^[a-zA-Z]/.test(c)).length;
            out.push({selector, subject: selector.slice(cut), value, weight: classes * 100 + tags, order: order++});
          }
        }
      }
      i = at;
    }
  };
  walk(css.replace(/\/\*[\s\S]*?\*\//g, ''));
  return out;
}

/** Can `rule` paint the element of `classes` under `profile`? (An ancestor is taken as there, unless it is a profile's or named as never there.) */
function reaches(rule: Rule, classes: ReadonlyArray<string>, profile: string | undefined): boolean {
  if (/::?(?:before|after|placeholder|marker)/.test(rule.subject)) {
    return false;
  }
  const named = /con-profile-([a-z]+)/.exec(rule.selector)?.[1];
  if (named !== undefined && named !== profile) {
    return false;
  }
  if (Object.keys(NEVER_OVER_A_STAGE_ROW).some((ancestor) => rule.selector.slice(0, rule.selector.length - rule.subject.length).includes(`.${ancestor}`))) {
    return false;
  }
  // What the subject must NOT be…
  const denied = [...rule.subject.matchAll(/:not\(\s*\.([A-Za-z0-9_-]+)\s*\)/g)].map((m) => m[1]);
  if (denied.some((cls) => classes.includes(cls))) {
    return false;
  }
  // …and what it must be: every class of the subject (its `:is(a, b)` alternatives: any one) is the element's own, or
  // a modifier of one of its classes that may stand on it.
  const bare = rule.subject.replace(/:not\([^)]*\)/g, '');
  const may = (cls: string): boolean =>
    classes.includes(cls) || (classes.some((own) => cls.startsWith(`${own}--`)) && NEVER_ON_A_STAGE_ROW[cls] === undefined);
  const alternatives = /:is\(([^)]*)\)/.exec(bare);
  if (alternatives !== null && !alternatives[1].split(',').some((alt) => [...alt.matchAll(/\.([A-Za-z0-9_-]+)/g)].every((m) => may(m[1])))) {
    return false;
  }
  const required = [...bare.replace(/:is\([^)]*\)/g, '').matchAll(/\.([A-Za-z0-9_-]+)/g)].map((m) => m[1]);
  if (required.length === 0 && alternatives === null) {
    return false; // a tag or `*`: not this guard's subject
  }
  return required.every(may);
}

/** The declaration of the column gap that WINS on each stage row under each profile, where it is not the solved one. */
function flatGaps(css: string, rows: ReadonlyArray<{host: string, classes: ReadonlyArray<string>}> = STAGE_ROWS): Array<string> {
  const rules = gapRules(css);
  const out: Array<string> = [];
  for (const row of rows) {
    for (const profile of PROFILES) {
      const winner = rules.filter((rule) => reaches(rule, row.classes, profile))
        .sort((a, b) => a.weight - b.weight || a.order - b.order).pop();
      if (winner === undefined) {
        out.push(`${row.host} · ${profile ?? 'no profile'}: no rule gives the row a column gap`);
      } else if (!winner.value.includes('var(--con-ws-stage-gap')) {
        out.push(`${row.host} · ${profile ?? 'no profile'}: «${winner.selector} { … ${winner.value} }» outweighs the solved gap`);
      }
    }
  }
  return out;
}

describe('a stage row\'s gap is the solved one under every profile — a flat gap of a ladder never reaches it', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(180_000); // the style bundle is compiled once
  let sheet = '';

  before(() => {
    const lessc = path.join(ROOT, 'node_modules', 'less', 'bin', 'lessc');
    sheet = execFileSync(process.execPath, [lessc, path.join('src', 'styles', 'common.less')], {cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024});
  });

  it('the table of stage rows is the templates\': every element a template makes a stage row, with what else it is', () => {
    const dir = path.join(ROOT, 'src', 'client', 'components', 'console');
    const found: Array<string> = [];
    const visit = (folder: string): void => {
      for (const entry of fs.readdirSync(folder, {withFileTypes: true})) {
        const full = path.join(folder, entry.name);
        if (entry.isDirectory()) {
          visit(full);
        } else if (entry.name.endsWith('.vue') && /['" ]con-ws-stage-row['" ]/.test(fs.readFileSync(full, 'utf8').split('\n<script')[0])) {
          found.push(path.relative(dir, full).replace(/\\/g, '/'));
        }
      }
    };
    visit(dir);
    expect(found.sort(), 'a new host of a stage row gets its row in STAGE_ROWS').to.deep.equal(STAGE_ROWS.map((row) => row.host).sort());
    for (const row of STAGE_ROWS) {
      const template = fs.readFileSync(path.join(dir, row.host), 'utf8').split('\n<script')[0];
      for (const cls of row.classes) {
        expect(template, `${row.host}: its stage row is a «${cls}»`).to.include(cls);
      }
    }
  });

  it('the base sheet hands the solved gap to the browser', () => {
    expect(sheet.length, 'the compiled sheet').to.be.above(1_000_000);
    expect(gapRules(sheet).some((rule) => rule.selector === '.con-cards__strip.con-ws-stage-row' && rule.value.startsWith('var(--con-ws-stage-gap')),
      '`.con-cards__strip.con-ws-stage-row { column-gap: var(--con-ws-stage-gap) }`').to.equal(true);
  });

  it('under every profile, on every stage row, the column gap that WINS is the solved one', () => {
    expect(flatGaps(sheet)).to.deep.equal([]);
  });

  it('every exemption says why — and names a class the sheet still holds', () => {
    for (const [cls, why] of [...Object.entries(NEVER_ON_A_STAGE_ROW), ...Object.entries(NEVER_OVER_A_STAGE_ROW)]) {
      expect(why.length, `${cls}: a reason a reader can check`).to.be.above(40);
      expect(sheet, `${cls}: still a class of the sheet (an exemption of nothing is taken out)`).to.include(`.${cls}`);
    }
  });

  it('CONTROL — the two ladders as they stood are told apart, and their cures are clean', () => {
    const base = '.con-cards__strip.con-ws-stage-row { column-gap: var(--con-ws-stage-gap, 0.7rem); }\n.con-cards__strip { gap: 0.7rem; }\n.con-reveal__strip { gap: 2.4rem; }\n';
    const reveal = [{host: 'reveal', classes: ['con-cards__strip', 'con-reveal__strip', 'con-ws-stage-row']}];
    expect(flatGaps(base, reveal), 'the base sheet alone').to.deep.equal([]);
    // The Deck's ladder as it stood: the reveal's flat gap, and the strip's own.
    expect(flatGaps(`${base}html.con-profile-handheld .con-reveal__strip { gap: 1.4rem; padding: 1rem; }\n`, reveal))
      .to.deep.equal(['reveal · handheld: «html.con-profile-handheld .con-reveal__strip { … 1.4rem }» outweighs the solved gap']);
    expect(flatGaps(`${base}html.con-profile-handheld .con-cards__strip { gap: 0.6rem; }\n`, reveal))
      .to.deep.equal(['reveal · handheld: «html.con-profile-handheld .con-cards__strip { … 0.6rem }» outweighs the solved gap']);
    // …and the TV's, as it stood.
    expect(flatGaps(`${base}html.con-profile-tv .con-reveal__strip { gap: var(--con-reveal-strip-gap); }\n`, reveal))
      .to.deep.equal(['reveal · tv: «html.con-profile-tv .con-reveal__strip { … var(--con-reveal-strip-gap) }» outweighs the solved gap']);
    // The cures: the standalone band only; the solved gap re-stated at the ladder's own weight.
    expect(flatGaps(`${base}html.con-profile-handheld .con-reveal__strip:not(.con-ws-stage-row) { gap: 1.4rem; }\n`, reveal)).to.deep.equal([]);
    expect(flatGaps(`${base}html.con-profile-handheld .con-cards__strip { gap: 0.6rem; }\n` +
      'html.con-profile-handheld .con-cards__strip.con-ws-stage-row { column-gap: var(--con-ws-stage-gap, 0.6rem); }\n', reveal)).to.deep.equal([]);
    // A modifier that never stands on a stage row is no finding; one that may, is.
    expect(flatGaps(`${base}html.con-profile-handheld .con-cards__strip--grid { column-gap: 0.6rem; }\n`, reveal)).to.deep.equal([]);
    expect(flatGaps(`${base}html.con-profile-handheld .con-reveal__strip--n3 { gap: 1rem; }\n`, reveal))
      .to.deep.equal(['reveal · handheld: «html.con-profile-handheld .con-reveal__strip--n3 { … 1rem }» outweighs the solved gap']);
  });
});
