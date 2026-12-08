import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * «ЭКРАН БОТА» — THE GRID HAS AN AREA FOR EVERY PLATE THE HUB CAN RENDER: the static guard
 * (`ConsoleMarsBotSections.vue`, `console_info_dossier.less` § «ЭКРАН БОТА»).
 *
 * The hub's plates stand in NAMED areas, and the template is chosen by a count the component declares
 * (`data-botscr-extras`). A table with a random set of milestones and awards has one more plate — the set's briefing —
 * and it was not counted: with Colonies the hub rendered two extra plates into the template of one, the second took an
 * implicit column as wide as its longest line, and the opening's own columns (`minmax(0, …)`) yielded all of it — the
 * corporation's face cut by 41 %, every plate a sliver, most of the screen empty (a field table at 1920×1080,
 * 2026-12-06; the screen census named twenty classes on that one screen).
 *
 * That the count IS the number of plates rendered, for every table, is the component's own spec
 * (`tests/client/components/console/consoleMarsBotSections.spec.ts`). This guard is the sheet's half: every count the
 * template can produce has a grid, every extra plate of that grid has its area, and a plate past them is given no
 * track at all.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, 'src', ...parts), 'utf8').replace(/\r\n/g, '\n');
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');

const component = read('client', 'components', 'console', 'ConsoleMarsBotSections.vue');
const sheet = strip(read('styles', 'console_info_dossier.less'));

/** The extra plates the hub's template can render (its `--extra` sections). */
const extrasOf = (template: string): number => (template.match(/class="con-botscr__plate con-botscr__plate--extra"/g) ?? []).length;
/** What is wrong with a sheet for a hub of up to `extras` extra plates — an empty list is a grid that holds them. */
function faults(text: string, extras: number): Array<string> {
  const found: Array<string> = [];
  for (let k = 1; k <= extras; k++) {
    const grid = new RegExp(`&\\[data-botscr-extras="${k}"\\] \\{([^}]*)\\}`).exec(text);
    if (grid === null) {
      found.push(`no grid for ${k} extra plate(s)`);
      continue;
    }
    for (let n = 1; n <= k; n++) {
      if (!new RegExp(`\\bx${n}\\b`).test(grid[1])) {
        found.push(`the grid for ${k} has no area x${n}`);
      }
    }
    const rank = `&__plate--extra${' ~ &__plate--extra'.repeat(k - 1)} { grid-area: x${k}; }`;
    if (!text.includes(rank)) {
      found.push(`the extra plate of rank ${k} is given no area`);
    }
  }
  if (!/grid-auto-columns: 0;/.test(text) || !/grid-auto-rows: 0;/.test(text)) {
    found.push('a plate past the named areas is given a track of its own');
  }
  return found;
}

describe('«Экран бота» — the grid has an area for every plate the hub can render', () => {
  const hub = component.slice(component.indexOf('<div v-if="mode === \'botScreen\'"'), component.indexOf('<div v-else-if="mode === \'botBoard\'"'));

  it('the scan reads the hub: its extra plates, and the count the grid is chosen by', () => {
    expect(extrasOf(hub), 'the set\'s briefing, the shipping storage, the Hydronetwork').to.equal(3);
    expect(hub).to.contain(':data-botscr-extras="extraPlates"');
  });

  it('every count the template can produce has its grid, every extra plate its area — and an implicit track is given nothing', () => {
    expect(faults(sheet, extrasOf(hub))).to.deep.equal([]);
  });

  it('the count names every extra plate of the template — the briefing with the two modules', () => {
    const at = component.indexOf('const extraPlates = computed(');
    const body = component.slice(at, component.indexOf('\n});', at));
    expect(body).to.match(/props\.automa\.briefing/);
    expect(body).to.match(/\['shipping', 'hydronetwork'\]/);
  });

  describe('CONTROL — the sheet as it stood is told apart', () => {
    const stood = [
      '.con-botscr {',
      '    &[data-botscr-extras="1"] {',
      '        grid-template-areas: "corp decks bonus x1" "corp board scoring x1";',
      '    }',
      '    &[data-botscr-extras="2"] {',
      '        grid-template-areas: "corp decks bonus x1" "corp board scoring x2";',
      '    }',
      '    &__plate--extra { grid-area: x1; }',
      '    &__plate--extra ~ &__plate--extra { grid-area: x2; }',
      '}',
    ].join('\n');

    it('two templates for a hub of three extra plates', () => {
      expect(faults(stood, 3)).to.deep.equal([
        'no grid for 3 extra plate(s)',
        'a plate past the named areas is given a track of its own',
      ]);
    });

    it('…and for the two it was laid out for, only the implicit track is named', () => {
      expect(faults(stood, 2)).to.deep.equal(['a plate past the named areas is given a track of its own']);
    });
  });
});
