import {expect} from 'chai';
import {createRequire} from 'module';
import * as fs from 'fs';
import * as path from 'path';
import {STEPPED_BACK_BEFORE} from './steppedBackBefore';

/**
 * ONE MEASURE OF STEPPING BACK. What is off, empty, passed or waiting steps back by its whole box's opacity, and every component had chosen its own:
 * at .4 a dim caption is 2.1 : 1 on the couch, where large print asks for 3. The census of 2026-12-28 named forty-seven such places, and one of them
 * outlived its cure because the same line stood in the sheet twice. So a state that steps back takes `@con-stepped-back` (`console.less`) — the least at
 * which the dim ink of the console still reads — and a new one with a smaller number of its own is named here, before any picture is taken.
 *
 * The list beside this spec is of the states that had a number of their own before the rule: a sign without words, a bright ink, a thing nobody reads.
 * It only shrinks.
 */
const STATE = /--(?:off|empty|disabled|dim|dimmed|quiet|muted|none|idle|zero|passed|waiting|locked|blocked|unavailable|refused|dead|spent|used|minor|out|inactive|past|done|aside|ghost|closed|short|taken|unplayable|recede|receded|receding|parked|behind|later|skipped|nowhere|soft|calm)\b/;
const CONSOLE = /\.(?:con|cm|cmp|cmod|cmres|ccard|cminsp)-|\.(?:cm|con)__/;

/** The states of the console's compiled sheet whose own opacity is under the measure (the handheld keeps its own, as the pseudo-elements do). */
export function dimmerThan(css: string, measure: number): Array<string> {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@(?:-webkit-)?keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const found = new Set<string>();
  for (const [, selectors, body] of plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const said = [...body.matchAll(/(?:^|[;\s])opacity:\s*([\d.]+)/g)].at(-1);
    if (said === undefined || Number(said[1]) === 0 || Number(said[1]) >= measure) {
      continue;
    }
    // (A comma inside `:is(…)` parts nothing.)
    for (const selector of selectors.split(/,(?![^(]*\))/).map((s) => s.trim().replace(/\s+/g, ' '))) {
      if (CONSOLE.test(selector) && STATE.test(selector) && !selector.includes('::') && !selector.includes('handheld')) {
        found.add(selector);
      }
    }
  }
  return [...found].sort();
}

describe('what steps back, steps back by one measure', () => {
  const root = path.join(__dirname, '..', '..', 'src', 'styles');
  const less = createRequire(__filename)('less') as {render(source: string, options: {filename: string}): Promise<{css: string}>};
  const measure = Number(/@con-stepped-back:\s*([\d.]+);/.exec(fs.readFileSync(path.join(root, 'console.less'), 'utf8'))?.[1]);
  let sheet: Promise<{css: string}> | undefined;
  const dimmerNow = async (): Promise<ReadonlyArray<string>> => {
    const entry = path.join(root, 'common.less');
    sheet ??= less.render(fs.readFileSync(entry, 'utf8'), {filename: entry});
    return dimmerThan((await sheet).css, measure);
  };

  it('the reading: a state under the measure is named — one at it, one that is gone, a pseudo-element and a scene\'s frame are not', () => {
    const css = `.con-a__chip--empty { opacity: 0.4; } .con-a__chip--off { opacity: ${measure}; } .con-a--off { opacity: 0; } .con-a--off::after { opacity: .2; }
      .con-a:is(.con-a--dim, .con-b) .con-a__name, .con-a__name { opacity: .5 } @keyframes con-x { 0% { opacity: .1; } 100% { opacity: 1; } } .pcard--off { opacity: .3; }`;
    expect(dimmerThan(css, measure)).to.deep.equal(['.con-a:is(.con-a--dim, .con-b) .con-a__name', '.con-a__chip--empty'].sort());
  });

  it('a new one takes `@con-stepped-back`', async () => {
    const before = new Set(STEPPED_BACK_BEFORE);
    expect(measure, 'the measure stands in console.less').to.be.within(0.6, 0.8);
    expect((await dimmerNow()).filter((s) => !before.has(s)), 'dimmer than the one measure — write `opacity: @con-stepped-back`').to.deep.equal([]);
  }).timeout(60_000);

  it('…and the list of the old ones only shrinks', async () => {
    const now = new Set(await dimmerNow());
    expect(STEPPED_BACK_BEFORE.filter((s) => !now.has(s)), 'cured or gone — take it off `steppedBackBefore.ts`').to.deep.equal([]);
  }).timeout(60_000);
});
