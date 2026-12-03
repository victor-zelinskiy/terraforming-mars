import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A CELL AND AN EMPTY SLOT ARE ONE BOX — the static guard.
 *
 * Every control the command bar has shown keeps its SLOT while its screen lasts (`consoleCommandModel.rememberBar`):
 * a control that is not offered now leaves its slot standing empty (`ConsoleCommandCell` — `.con-cmdbar__slot`), so
 * that the cells beside it stand where they stood. That holds only while the slot is laid out exactly as the cell:
 * a rule that gives `.con-cmdbar__cmd` a gap, a display or a font for its inner spans and does not name the slot
 * makes the two boxes differ on that profile — and every control beside an empty slot moves by the difference.
 *
 * And an empty slot is nothing a reader of the bar can take for a command: the cell's class, `data-cmd` and the word
 * belong to an OFFERED cell alone (134 e2e files read them).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const STYLES = path.join(ROOT, 'src', 'styles');
const cell = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'console', 'ConsoleCommandCell.vue'), 'utf8');

/** A declaration that changes the BOX of a cell or of what stands in it. */
const LAYS_OUT = /(?:^|[\s;{])(?:gap|display|padding|margin|font-size|letter-spacing|white-space|align-items)\s*:/;

/** The console's sheets: `[file, text]`. */
function sheets(): Array<[string, string]> {
  return fs.readdirSync(STYLES).filter((name) => /^console.*\.less$/.test(name))
    .map((name): [string, string] => [name, fs.readFileSync(path.join(STYLES, name), 'utf8')]);
}

/** Every rule whose selector names the cell itself (never its zone `__cmds`, never a modifier `__cmd--…`):
 *  `[file, selector, body]`, comments blanked. */
function cellRules(sources: ReadonlyArray<[string, string]>): Array<[string, string, string]> {
  const out: Array<[string, string, string]> = [];
  for (const [file, text] of sources) {
    const less = text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
    const rule = /([^{};]*(?:&__cmd|\.con-cmdbar__cmd)(?![\w-])[^{};]*)\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g;
    for (let m = rule.exec(less); m !== null; m = rule.exec(less)) {
      out.push([file, m[1].replace(/\s+/g, ' ').trim(), m[2]]);
    }
  }
  return out;
}

/** The rules that lay the CELL out and do not name the SLOT: `file: selector`. */
function loneCellRules(sources: ReadonlyArray<[string, string]>): Array<string> {
  return cellRules(sources)
    // what the rule declares OF ITS OWN: the blocks of the cell's modifiers (`&--disabled { … }`, the hot / danger
    // paint) lay nothing of the cell out — a nested rule of its inner spans does
    .map(([file, selector, body]): [string, string, string] => [file, selector, body.replace(/&--[\w-]+\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '')])
    .filter(([, selector, own]) => LAYS_OUT.test(own) || /\bspan\b/.test(selector))
    .filter(([, selector]) => !/__slot\b/.test(selector))
    // the bay's «graceful shrink» is the cell's alone: a slot never compresses (it is named beside `--held`)
    .filter(([, , own]) => !/^\s*flex-shrink:\s*1;\s*min-width:\s*0;\s*$/.test(own))
    .map(([file, selector]) => `${file}: ${selector}`);
}

describe('the command bar: a cell and an empty slot are one box', () => {
  it('the scan SEES the cell\'s rules (a guard that finds none proves nothing)', () => {
    const rules = cellRules(sheets());
    expect(rules.length, 'rules that name the cell').to.be.greaterThan(3);
    expect(rules.some(([, , body]) => /\bgap\s*:/.test(body)), 'a rule of the cell declares its gap').to.eq(true);
  });

  it('every rule that lays the CELL out names the SLOT too', () => {
    expect(loneCellRules(sheets()), 'a rule lays the cell out and does not name the slot').to.deep.eq([]);
  });

  it('CONTROL — the rules as they stood before the slot (the cell alone) ARE named, each of them', () => {
    const before: Array<[string, string]> = [['planted.less', [
      '.con-cmdbar {',
      '    &__cmd { white-space: nowrap; flex-shrink: 0; }',
      '    &__cmd {',
      '        display: inline-flex;',
      '        gap: .5rem;',
      '        &--disabled { opacity: 0.42; }',
      '    }',
      '    &--bay { .con-cmdbar__cmd { flex-shrink: 1; min-width: 0; } }',
      '}',
      'html.con-profile-handheld { .con-cmdbar { &__cmd { gap: .3rem; span { font-size: .7rem; } } } }',
      'html.con-profile-large { .con-cmdbar__cmd span { font-size: 1.05rem; } }',
      // (a rule that only paints a modifier lays nothing out, and the bay's shrink is the cell's alone)
      '.con-cmdbar { &__cmd { &--hot { color: red; } } }',
    ].join('\n')]];
    // (Four of the six: the base pair, the handheld's gap, the large profile's spans.)
    expect(loneCellRules(before)).to.deep.eq([
      'planted.less: &__cmd',
      'planted.less: &__cmd',
      'planted.less: &__cmd',
      'planted.less: .con-cmdbar__cmd span',
    ]);
  });

  it('an empty slot carries no cell class, no `data-cmd`, no word and no badge', () => {
    // The root's class is the slot's OR the cell's, never both; `data-cmd` and the badge are the offered cell's.
    expect(cell).to.match(/:class="empty \? 'con-cmdbar__slot' : \['con-cmdbar__cmd'/);
    expect(cell).to.match(/:data-cmd="empty \? undefined : cmd\.control"/);
    expect(cell).to.match(/v-if="!empty && cmd\.badge !== undefined && cmd\.badge > 0"/);
  });

  it('the bay never compresses a slot, and the slot is unseen', () => {
    const less = fs.readFileSync(path.join(STYLES, 'console.less'), 'utf8');
    expect(less).to.match(/\.con-cmdbar__cmd--held,\s*\.con-cmdbar__slot \{\s*flex-shrink: 0;/);
    expect(less).to.match(/&__slot \{\s*visibility: hidden;/);
  });
});
