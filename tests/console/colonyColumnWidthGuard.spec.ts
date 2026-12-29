import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE PLANET'S COLUMN HAS ONE WIDTH — `--colfocus-hero-w`. Everything that stands beside the column on a colony's stage (the cards
 * of «ЦЕЛЬ НАГРАДЫ», the payout's zone, the card a reward lands on) starts from that variable, so a profile that widens the
 * column widens the VARIABLE. The couch widened the column by its own `flex-basis: 16.5rem` while the variable stayed 12rem:
 * the first card covered a third of the planet, the end of its rule and of «Доступна торговля» (the 4K pass, 2026-12-12).
 */
const STYLES = path.resolve(__dirname, '..', '..', 'src', 'styles');
const sheets = fs.readdirSync(STYLES).filter((f) => /^console.*\.less$/.test(f))
  .map((f) => ({f, text: fs.readFileSync(path.join(STYLES, f), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '')}));

/** The bodies of every rule whose selector is the column itself, wherever it is nested. */
function heroRules(text: string): Array<string> {
  const out: Array<string> = [];
  for (const m of text.matchAll(/(?:&__hero|\.con-colfocus__hero)\s*\{/g)) {
    // Only the blocks nested in `.con-colfocus` (other stages name a hero of their own).
    const before = text.slice(0, m.index);
    const owner = before.lastIndexOf('.con-colfocus');
    const other = Math.max(...['.con-hydro', '.con-composer', '.con-mafocus', '.con-start', '.con-reveal', '.con-cardactions', '.con-stdp', '.con-cminsp', '.con-infohero']
      .map((s) => before.lastIndexOf(`${s} {`)), -1);
    if (m[0].startsWith('&') && (owner < 0 || other > owner)) {
      continue;
    }
    let depth = 0;
    for (let i = text.indexOf('{', m.index); i < text.length; i++) {
      depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
      if (depth === 0) {
        out.push(text.slice(m.index, i + 1));
        break;
      }
    }
  }
  return out;
}

describe('the planet\'s column of a colony stage has one width — the variable its neighbours start from', () => {
  it('the column takes its width from the variable', () => {
    const base = sheets.find((s) => s.f === 'console.less')?.text ?? '';
    expect(base).to.match(/flex: 0 0 var\(--colfocus-hero-w\);/);
    expect((base.match(/left: calc\(var\(--colfocus-hero-w\) \+ \.95rem\);/g) ?? []).length, 'the zones beside it start from the same one').to.be.at.least(3);
  });

  it('no profile widens the column past its variable', () => {
    const own = sheets.flatMap(({f, text}) => heroRules(text).filter((r) => /(^|[\s;{])(flex-basis|width|flex:\s*0 0 [\d.]+rem)/.test(r) && !/var\(--colfocus-hero-w\)/.test(r))
      .map((r) => `${f}: ${r.replace(/\s+/g, ' ').slice(0, 120)}`));
    expect(own, 'set --colfocus-hero-w instead').to.deep.equal([]);
  });

  it('a stage lowered for its act gives the TARGET STEP the trade\'s height back: the cards are sized by it', () => {
    // (The couch lowered the build's plate to its content, and the cards of «ЦЕЛЬ НАГРАДЫ» lost a third of their size — the census, 2026-12-29.)
    const tv = sheets.find((s) => s.f === 'console_tv.less')?.text ?? '';
    const heights = [...tv.matchAll(/((?:&--[\w-]+(?:, )?)+|[^{}]*?) ?\{[^{}]*?--colfocus-h: ([\d.]+)rem/g)].map((m) => ({at: m.index, sel: m[1].trim(), rem: Number(m[2])}));
    const target = heights.find((h) => h.sel.includes('&--targeting'));
    const trade = /\n {8}--colfocus-h: ([\d.]+)rem;/.exec(tv);
    expect(heights.some((h) => h.sel.includes('&--build')), 'the premise: an act has a height of its own').to.equal(true);
    expect(target?.rem, 'the target step has the trade\'s').to.equal(Number(trade?.[1]));
    expect(heights.filter((h) => h.rem < target!.rem && h.at > target!.at).map((h) => h.sel), 'no lower act outweighs it: same weight, so it stands after them').to.deep.equal([]);
  });
});
