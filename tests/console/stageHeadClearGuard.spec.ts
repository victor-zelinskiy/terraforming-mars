import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A STAGE'S HEAD STANDS CLEAR OF THE DISCARD PILE. The static guard of the embedded stage heading against the plate
 * «СБРОШЕННЫЕ» (the screen census on the Deck, 2026-12-08 — a drawn reveal of Red Tech Convention: the summary
 * «ВСКРЫТО 6 · ПОЛУЧЕНО 3 · СБРОШЕНО 3 — БЕЗ МЕТОК» ran under the plate with the very tags it is there to name).
 *
 * The pile is a fixed object of the HUD over the corner of whatever workspace stands there; a stage's cards keep clear
 * of it by the stage's own solve, its centred head knew nothing of it. The parts this guard keeps:
 *   · the head asks the pile's MODULE — never the pile's DOM by itself — how far a centred line draws in, and takes
 *     the answer as its right padding (inside its box: the measure cannot feed itself);
 *   · the module answers from the plate AT REST — the anchor and the plate's layout box, never a painted rect (the
 *     plate slides out from under the strip) — and from the page, not from the elements the pile registers (who is
 *     told first that the pile came out is not a contract of the reactivity);
 *   · the clearance is the least that clears the plate, and nothing when the content already ends before it.
 *
 * What a browser shows is the contract's: `console-red-tech-convention` on the Deck — no member of the reveal's head
 * under the plate. The arithmetic is the unit specs' (`discardPile.spec`, `consoleWsStageHead.spec`).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');
const sheet = read('src', 'styles', 'console.less').replace(/\/\*[\s\S]*?\*\//g, '');
const head = read('src', 'client', 'components', 'console', 'foundation', 'ConsoleWsStageHead.vue');
const pile = read('src', 'client', 'console', 'discardPile', 'discardPile.ts');

function blockOf(text: string, start: string): string {
  const at = text.indexOf(start);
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

describe('a stage\'s head stands clear of the discard pile — measured through the pile\'s module, paid inside its own box', () => {
  it('the head\'s chassis takes the clearance as its RIGHT PADDING — and never in transit', () => {
    const chassis = blockOf(sheet, '\n:is(.con-task__head, .con-reveal__head, .con-composer__beathead, .con-deckpick__head).con-ws-stage-head {');
    expect(chassis, 'the stage head\'s chassis rule').to.not.equal('');
    expect(chassis).to.match(/justify-content: center;/);
    expect(chassis).to.match(/padding-right: var\(--con-ws-head-clear, 0px\);/);
    expect(chassis, 'a padding in transit would be measured as the centre').to.not.match(/transition/);
  });

  it('a WORKSPACE head\'s right zone is MOVED clear of the plate, never given room: a margin wraps the filters beside it', () => {
    const plate = read('src', 'styles', 'console_discard_pile.less').replace(/\/\*[\s\S]*?\*\//g, '');
    const moved = blockOf(plate, '\n.con-wshead__trailing.con-dpile-clear {');
    expect(moved, 'the rule').to.match(/transform: translateX\(-@con-dpile-clear\);/);
    expect(moved, 'no room is taken from the line').to.not.match(/margin|padding|width/);
    // Only the heads whose zone is elastic give way inside their own line.
    const roomy = Array.from(plate.matchAll(/\n([^\n{}]*\.con-wshead__trailing\.con-dpile-clear)\s*\{[^}]*margin-right/g), (m) => m[1]);
    expect(roomy).to.deep.equal([':is(.con-wshead--flow, .con-parl__head) > .con-wshead__trailing.con-dpile-clear']);
  });

  it('the head measures at its own centre, asks the module, and writes one variable', () => {
    const pass = blockOf(head, '\nfunction standClear(): void {');
    // …and from the UNTIGHTENED line: the mark that shortens the badges is taken off before anything is read, in the same task.
    expect(pass, 'one pass').to.match(/line\.removeAttribute\('data-tight'\);\n {2}clearThePlate\(line\);\n[\s\S]*title\.scrollWidth > title\.clientWidth \+ 1[\s\S]*line\.setAttribute\('data-tight', ''\);\n {4}clearThePlate\(line\);/);
    expect(sheet, 'a word yields only to a mark drawn beside it').to.match(/\.con-ws-stage-head\[data-tight\] \.con-dsearch__label:not\(:only-child\) \{ display: none; \}/);
    const fn = blockOf(head, '\nfunction clearThePlate(line: HTMLElement): void {');
    expect(fn, 'clearThePlate').to.not.equal('');
    expect(fn).to.match(/const plate = discardPilePlateBox\(\);/);
    // The centre first: the variable is taken off BEFORE the content's end is read.
    expect(fn.indexOf('line.style.removeProperty(\'--con-ws-head-clear\');\n  const last'), 'the line is read at its own centre').to.be.above(0);
    expect(fn).to.match(/const clear = discardPileClearance\(\{/);
    expect(fn).to.match(/line\.style\.setProperty\('--con-ws-head-clear', `\$\{clear\}px`\);/);
    expect(head, 'the head never reads the pile\'s DOM by itself').to.not.match(/data-discard-pile|con-dpile/);
  });

  it('the head re-measures when the pile comes or goes, and when its own line or what it holds changes', () => {
    expect(head).to.match(/watch\(\(\) => `\$\{discardPileState\.visible\}\|\$\{discardPileState\.anchor\?\.left \?\? ''\}\|\$\{discardPileState\.anchor\?\.top \?\? ''\}`, \(\): void => \{\n {2}standClear\(\);\n\}, \{flush: 'post'\}\);/);
    expect(head).to.match(/useResizeObserver\(\[head, titleEl, badgesEl\], \(\) => \{\n {2}standClear\(\);\n\}\);/);
    expect(head).to.match(/onMounted\(\(\) => \{\n {2}standClear\(\);\n\}\);/);
  });

  it('the module\'s plate is the plate AT REST: the anchor and its layout box, read off the page', () => {
    const fn = blockOf(pile, '\nexport function discardPilePlateBox(): PileRect | undefined {');
    expect(fn, 'discardPilePlateBox').to.not.equal('');
    expect(fn).to.match(/!discardPileState\.visible \|\| anchor === undefined/);
    expect(fn).to.match(/document\.querySelector<HTMLElement>\('\[data-discard-pile\] \.con-dpile__plate'\)/);
    expect(fn).to.match(/plate\.offsetWidth/);
    expect(fn).to.match(/plate\.offsetHeight/);
    expect(fn, 'never a painted rect: the plate slides').to.not.match(/getBoundingClientRect/);
    expect(fn, 'never the registered elements: the order of two reactions is no contract').to.not.match(/stackEl|slotEl/);
  });

  it('the clearance is pure: the least that clears the plate, bounded by what the plate covers of the line', () => {
    // (Its parameter is an object type — the body opens after the return type.)
    const from = pile.indexOf('\nexport function discardPileClearance(');
    const fn = from < 0 ? '' : blockOf(pile.slice(from), '): number {');
    expect(fn, 'discardPileClearance').to.not.equal('');
    expect(fn).to.match(/return Math\.round\(Math\.min\(2 \* overlap, covered\)\);/);
    expect(fn).to.match(/if \(covered <= 0 \|\| overlap <= 0\) \{\n {4}return 0;/);
    expect(fn, 'pure: no page, no state').to.not.match(/document|window|discardPileState/);
  });
});
