import {expect} from 'chai';
import * as fs from 'fs';
import {createRequire} from 'module';
import * as path from 'path';

/**
 * A BOX THAT RIDES THE SCREEN'S SCALE KEEPS RIDING IT. Pictures authored in px stand inside a `zoom` of the interface's scale: 1 on a page of 1920, 2 on
 * the owner's 3840. A couch rule that names such a box again with a BARE number reads right on the smaller page — the one the stands photograph — and
 * halves the picture on the true 4K one (the reward of a rival and of a card's advance, 2026-12-29: caught by reading, no picture of 1920 could show it).
 */
const RIDES = '--con-ui-scale';
/** Boxes the couch takes OFF the scale on purpose: what stands around them gives it already. */
const OFF_THE_SCALE: Readonly<Record<string, string>> = {
  'html.con-profile-tv .con-fleetdock .con-fleetdock__gains .con-colfocus__rglyph--lg': 'the dock\'s slot is sized in rem and rides no scale at any profile (`console_fleet_dock.less`)',
  'html.con-profile-tv .con-start__buy-meta .con-start__slot-a': 'in the row the mark stands in no zoomed card — the scale it is freed from everywhere else',
};

const splitTop = (text: string, at: RegExp): Array<string> => text.split(at).map((part) => part.trim().replace(/\s+/g, ' ')).filter((part) => part !== '');

/** The couch's rules that give a bare `zoom` to a class whose own `zoom` rides the scale. */
export function offTheScale(css: string): Array<string> {
  const rides = new Set<string>();
  const bare: Array<{selector: string, name: string}> = [];
  for (const [, selectors, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const zoom = [...body.matchAll(/(?:^|[;\s])zoom:\s*([^;]+)/g)].at(-1)?.[1].trim();
    if (zoom === undefined) {
      continue;
    }
    for (const selector of splitTop(selectors, /,(?![^(]*\))/)) {
      const subject = splitTop(selector, /[\s>+~]+(?![^(]*\))/).at(-1) ?? '';
      const name = [...subject.replace(/:[\w-]+\([^)]*\)/g, '').matchAll(/\.([\w-]+)/g)].at(-1)?.[1];
      if (name === undefined) {
        continue;
      }
      if (zoom.includes(RIDES)) {
        rides.add(name);
      } else if (selector.includes('con-profile-tv') && /^[\d.]+$/.test(zoom)) {
        bare.push({selector, name});
      }
    }
  }
  return bare.filter((rule) => rides.has(rule.name)).map((rule) => rule.selector);
}

describe('the couch\'s zooms', () => {
  it('the reading: a bare number over a box that rides the scale is found; one that rides it, a box of its own and another profile are not', () => {
    const css = '.a { zoom: calc(1.05 * var(--con-ui-scale, 1)) } html.con-profile-tv .x > .a { zoom: 1.35 } html.con-profile-tv .y .a { zoom: calc(2 * var(--con-ui-scale, 1)) }' +
      ' .b { zoom: 1.2 } html.con-profile-tv .b { zoom: 1.4 } html.con-profile-handheld .a { zoom: 1.1 } html.con-profile-tv .c:has(> .a) { zoom: 1.5 }';
    expect(offTheScale(css)).to.deep.equal(['html.con-profile-tv .x > .a']);
  });

  it('no couch rule takes a box off the scale without saying why', async () => {
    // (The compiler of the build itself — `npm run make:css`; the package states no types of its own.)
    const less = createRequire(__filename)('less') as {render(source: string, options: {filename: string}): Promise<{css: string}>};
    const entry = path.join(__dirname, '..', '..', 'src', 'styles', 'common.less');
    const found = offTheScale((await less.render(fs.readFileSync(entry, 'utf8'), {filename: entry})).css);
    expect(found.filter((selector) => !(selector in OFF_THE_SCALE)), 'write it as calc(<n> * var(--con-ui-scale, 1))').to.deep.equal([]);
    expect(Object.keys(OFF_THE_SCALE).filter((selector) => !found.includes(selector)), 'the exception has no rule any more — take it off the list').to.deep.equal([]);
  }).timeout(120_000);
});
