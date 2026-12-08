import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE TARGET PICK'S RAIL HOLDS WHAT ITS LINE HOLDS — BY MEASURE, NEVER BY ITS EDGE. The static guard of the one-line
 * status rail under a «point at a card on the table» step (the screen census at 4K, 2026-12-08: red's card with three
 * readings stood «· PLAYER2 → [Ресурсы на этой карте 3 → 2] [Потратьте 2 отсюда: +1 Температура] [Дей» — the card's
 * NAME squeezed to nothing, the last reading cut mid-word by the panel; and on a paged band the pager's «RB» lost
 * 41 px to the same edge).
 *
 * The rail clips (its height is a fixed row), and a COUNT cannot know what a line holds. A sheet alone cannot cure it
 * either: a chip's words do not shrink below their own text in a chain of flex boxes (the browser takes the chain's
 * minimum from the whole sentence) — tried, measured, withdrawn. So the line is measured by the step, and it yields in
 * one order:
 *   1. the NAME — no basis, its own content at most, a floor the step measures (its own width, or a length);
 *   2. a reading folds into «+N», one at a time — the QUIET ones first, the reading with numbers last
 *      (`playedTargetRailKeep`, its own unit `targetRailKeep.spec`);
 *   3. one reading left and no room still — the name gives up its floor (`data-rail-tight`).
 *
 * What a browser shows is the contract's: `expectRailHonest` on `footer.con-ptsel__rail` in `console-table-target-zone`
 * (a card with three readings: the name stands, no member cut by an ancestor, the loud reading whole) and in
 * `console-applied-science` (the paged band, both pages: the pager whole). The fold itself, step by step, is the unit
 * spec's (`consolePlayedTargetStep.spec.ts` — a line whose widths the spec declares).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');
const sheet = read('src', 'styles', 'console.less').replace(/\/\*[\s\S]*?\*\//g, '');
const composite = read('src', 'styles', 'console_composite.less').replace(/\/\*[\s\S]*?\*\//g, '');
const step = read('src', 'client', 'components', 'console', 'played', 'ConsolePlayedTargetStep.vue');
const script = step.slice(step.indexOf('<script setup'));

/** The block that opens at `head` at or after `from` — `''` when there is none. */
function blockOf(text: string, head: string, from = 0): string {
  const at = text.indexOf(head, from);
  if (at < 0) {
    return '';
  }
  let depth = 0;
  for (let i = text.indexOf('{', at); i < text.length; i++) {
    depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    if (depth === 0) {
      return text.slice(at, i + 1);
    }
  }
  return '';
}

describe('the target pick\'s rail: its line is measured — the name yields to a floor, a reading folds into «+N», the first never', () => {
  const at = sheet.indexOf('\n    &__railcard {');
  const rail = blockOf(sheet, '\n    &__rail {', sheet.lastIndexOf('\n    &__rail {', at));

  it('the premise: the rail is one clipped line of a fixed height — what does not fit is cut at its edge', () => {
    expect(at, 'the rail\'s name rule').to.be.above(0);
    expect(rail).to.match(/overflow: hidden;/);
    expect(rail).to.match(/display: flex;/);
    expect(rail).to.match(/height: [\d.]+rem;/);
  });

  it('1 · the NAME: no basis, its own content at most, the floor the step measures — and the last resort the step declares', () => {
    const name = blockOf(sheet, '\n    &__railcard {', at - 1);
    expect(name).to.match(/flex: 1 1 0; min-width: var\(--con-ptsel-rail-name-floor, [\d.]+rem\); max-width: max-content;/);
    expect(name).to.match(/white-space: nowrap; overflow: hidden; text-overflow: ellipsis;/);
    expect(sheet).to.match(/\n {4}&__rail\[data-rail-tight\] &__railcard \{ min-width: [\d.]+rem; \}/);
  });

  it('2 · everything else on the line is rigid: a reading, the owner, the warning, the pager — the fold is the step\'s, never a squeeze', () => {
    expect(sheet).to.match(/\n {4}&__railimpacts \{ display: inline-flex; align-items: center; gap: [\d.]+rem; flex: 0 0 auto; flex-wrap: nowrap; \}/);
    const chip = blockOf(sheet, '\n    &__imp {', at);
    expect(chip).to.match(/\n {8}flex-shrink: 0;/);
    expect(chip).to.match(/white-space: nowrap;/);
    expect(blockOf(sheet, '\n    &__railowner {', at)).to.match(/flex-shrink: 0;/);
    expect(blockOf(sheet, '\n    &__railwarn {', at)).to.match(/flex-shrink: 0;/);
    const pages = blockOf(composite, '\n    &__pages {');
    expect(pages).to.match(/flex: 0 0 auto;/);
    expect(pages).to.match(/margin-left: auto;/);
  });

  it('3 · the step measures the line: what it shows is the cap AND the room, and what it does not show is said in «+N»', () => {
    expect(script).to.match(/const railRoom = ref\(PLAYED_TARGET_RAIL_IMPACT_CAP\);/);
    expect(script, 'the line keeps by the room, the quiet readings folding first').to.match(/playedTargetRailKeep\(railQuick\.value\.slice\(0, PLAYED_TARGET_RAIL_IMPACT_CAP\), Math\.min\(PLAYED_TARGET_RAIL_IMPACT_CAP, Math\.max\(1, railRoom\.value\)\)\)/);
    expect(script, 'the «+N» counts what the line does not show — by the cap or by the room').to.match(/Math\.max\(0, railQuick\.value\.length - railImpacts\.value\.length\)/);
    expect(step, 'the template says it once').to.match(/<span v-if="railOverflow > 0" class="con-ptsel__imp con-ptsel__imp--more">\+\{\{ railOverflow \}\}<\/span>/);
  });

  it('4 · the measure: the line\'s own widths; one reading at a time, never the first; then the declared last resort', () => {
    const fit = blockOf(script, '\nfunction fitRail(): void {');
    expect(fit, 'fitRail').to.not.equal('');
    expect(fit).to.match(/if \(line\.scrollWidth <= line\.clientWidth \+ 1\) \{\n {4}return;/);
    expect(fit).to.match(/if \(railImpacts\.value\.length > 1\) \{\n {4}railRoom\.value = railImpacts\.value\.length - 1;\n {2}\} else \{\n {4}line\.setAttribute\('data-rail-tight', ''\);/);
    expect(fit, 'the name\'s floor is its own width or a length — measured').to.match(/setProperty\('--con-ptsel-rail-name-floor', `\$\{Math\.min\(natural, RAIL_NAME_FLOOR_REM \* rem\)\}px`\)/);
    expect(fit, 'a name with no width declares no floor').to.match(/removeProperty\('--con-ptsel-rail-name-floor'\)/);
  });

  it('5 · a new subject is measured from the cap, and the measure follows every fold — one watcher, after the patch', () => {
    expect(script).to.match(/watch\(\(\) => railSubject\.value, \(\): void => \{\n {2}rail\.value\?\.removeAttribute\('data-rail-tight'\);\n {2}railRoom\.value = PLAYED_TARGET_RAIL_IMPACT_CAP;\n\}\);/);
    expect(script).to.match(/watch\(\(\) => `\$\{railSubject\.value\}#\$\{railRoom\.value\}`, \(\): void => \{\n {2}fitRail\(\);\n\}, \{flush: 'post'\}\);/);
    // The watchers read their sources at creation: they stand BELOW everything the subject reads.
    const subject = script.indexOf('const railSubject = computed');
    for (const name of ['const focused = computed', 'const railQuick = computed', 'const showsRailCard = computed', 'const railPageOwner = computed', 'const pageKey = computed', 'const railRoom = ref']) {
      expect(script.indexOf(name), `«${name}» stands above the rail's subject`).to.be.within(0, subject);
    }
  });

  it('CONTROL — the rules as they stood are told apart: a name that only shrinks, a count that never measures', () => {
    expect('\n    &__railcard {\n        flex-shrink: 1;\n        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;\n    }')
      .to.not.match(/flex: 1 1 0; min-width: var\(--con-ptsel-rail-name-floor, [\d.]+rem\); max-width: max-content;/);
    expect('return railQuick.value.slice(0, PLAYED_TARGET_RAIL_IMPACT_CAP);')
      .to.not.match(/playedTargetRailKeep\(railQuick\.value\.slice\(0, PLAYED_TARGET_RAIL_IMPACT_CAP\), Math\.min\(PLAYED_TARGET_RAIL_IMPACT_CAP, Math\.max\(1, railRoom\.value\)\)\)/);
    // …and the fold that kept the FIRST reading whatever it said (the model's order alone) is told apart too.
    expect('return railQuick.value.slice(0, Math.min(PLAYED_TARGET_RAIL_IMPACT_CAP, Math.max(1, railRoom.value)));')
      .to.not.match(/playedTargetRailKeep\(/);
  });
});
