import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE ARMED STRIP SAYS EACH THING WHOLE — the static guard of the strip's order of yielding.
 *
 * The strip is ONE line that clips, and it shrinks with the head it stands in. It was cut twice: with rigid members the
 * line lost its END — the plate, the one thing it is for («ГЛОБАЛЬНЫЕ ПАРАМЕТРЫ» by 8 px on the couch's 4K, 2026-12-08);
 * with an ellipsis on three of them it kept a stump of each — «⚡ В… [art] Эксперты-экологи [ГЛОБАЛЬНЫЕ ПАРАМЕТРЫ] Т… до
 * следующего розыгрыша» (2026-12-12). So the members that give room give ALL of it (`.con-whole-or-none()`: whole, or not
 * drawn): the formula first — it repeats the plate in words — the kicker after it, by the grow weight. Whose effect it is
 * and what it does are never missing: rigid, they ran 207 px out of the frame beside a filter of ten tags (2026-12-26), so the name
 * breaks onto the pill's second line, then the struck plate does, then the picture narrows (`.con-takes-room()`).
 *
 * What a browser shows is the contract's (`console-wg-play-from-hand.spec.ts` asks the audit of the hand's head).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console_armed_effects.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of a member's rule inside the block (`''` — no such rule). */
const rule = (text: string, selector: string): string => {
  const at = text.indexOf(`\n    ${selector} {`);
  return at < 0 ? '' : text.slice(at, text.indexOf('\n    }', at));
};
/** The members that give their whole room, with the weight that orders them. */
function wholeOrNone(text: string): Array<string> {
  return ['kicker', 'formula', 'source', 'effect', 'badge', 'struck'].flatMap((name) => {
    const m = /\.con-whole-or-none\(1\.9rem(?:, (\d+))?\);/.exec(rule(text, `&__${name}`));
    return m === null ? [] : [`${name} ${m[1] ?? '1'}`];
  });
}

describe('the armed strip never cuts a member: what gives room is whole or is not drawn', () => {
  it('the premise: the strip is one line that clips and may shrink', () => {
    const block = sheet.slice(sheet.indexOf('\n.con-armed {'));
    expect(block).to.match(/\n\s{4}white-space:\s*nowrap;/);
    expect(rule(sheet, '&--strip')).to.match(/flex:\s*0 1 auto;/);
    expect(rule(sheet, '&__plate')).to.match(/flex:\s*0 1 auto;/).and.to.contain('.con-armed-material();');
    expect(sheet.slice(sheet.indexOf('.con-armed-material() {'))).to.match(/^[^}]*overflow:\s*hidden;/);
  });

  it('THE FRAME IS THE PLATE\'S, never the strip\'s: the formula that found no room leaves its blank outside of it', () => {
    // (The formula stood inside the pill: refused — it is whole or not drawn — it left 470 px of an empty frame on the couch's 4K,
    //  the pass of 2026-12-13.)
    expect(rule(sheet, '&--strip')).to.not.match(/background|box-shadow|con-armed-material/);
    const strip = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'console', 'ConsoleArmedEffectsStrip.vue'), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
    const plate = strip.slice(strip.indexOf('con-armed__plate'), strip.indexOf('con-armed__formula'));
    expect(plate, 'the plate holds the kicker, the source and every effect').to.contain('con-armed__kicker').and.to.contain('con-armed__source').and.to.contain('con-armed__effect');
    expect(plate.trimEnd(), 'and it is closed before the formula').to.match(/<\/template> <\/span> <span v-if="formulas !== ''" class="$/);
  });

  it('the badge is rigid; the name, the struck plate and the picture are never left out — each gives room in its turn, between its words', () => {
    for (const member of ['&__badge', '&__spark']) {
      expect(rule(sheet, member), member).to.match(/flex:\s*0 0 auto;/);
    }
    const weight = (member: string): number => Number(/\.con-takes-room\((\d+)\);/.exec(rule(sheet, member))?.[1]);
    expect(weight('&__art'), 'the picture takes its room first: it is the last to give it').to.be.greaterThan(100 * weight('&__effect'));
    expect(weight('&__effect')).to.be.greaterThan(100 * weight('&__source'));
    expect(weight('&__source'), '…and the kicker gives all of its own before the name breaks').to.be.greaterThan(100);
    const mixin = sheet.slice(sheet.indexOf('.con-takes-room(@grow)'), sheet.indexOf('\n}', sheet.indexOf('.con-takes-room(@grow)')));
    expect(mixin).to.match(/flex:\s*@grow 1 0;/).and.to.match(/min-width:\s*min-content;/).and.to.match(/max-width:\s*max-content;/).and.to.match(/white-space:\s*normal;/);
  });

  it('the formula gives its room first, the kicker after it — and no member keeps a stump', () => {
    expect(wholeOrNone(sheet)).to.deep.equal(['kicker 1', 'formula 1']);
    const strip = sheet.slice(sheet.indexOf('\n.con-armed {'), sheet.indexOf('\n}', sheet.indexOf('\n.con-armed {')));
    expect(strip).to.not.match(/text-overflow:\s*ellipsis/);
  });

  it('the mixin: a word breaks onto a line its box does not show — never an ellipsis, never a measure', () => {
    const mixin = sheet.slice(sheet.indexOf('.con-whole-or-none(@line'), sheet.indexOf('\n}', sheet.indexOf('.con-whole-or-none(@line')));
    expect(mixin).to.match(/flex:\s*@grow 1 0;/);
    expect(mixin).to.match(/max-width:\s*max-content;/);
    expect(mixin).to.match(/flex-wrap:\s*wrap;/);
    expect(mixin).to.match(/align-content:\s*flex-start;/);
    expect(mixin).to.match(/&::before \{ content: ''; width: 0; height: 100%; \}/);
  });

  it('CONTROL — the strip as it stood (three members with an ellipsis) is told apart', () => {
    const stood = sheet.replace(/\.con-whole-or-none\(1\.9rem(?:, \d+)?\);/g, 'flex: 1 1 0; text-overflow: ellipsis;');
    expect(wholeOrNone(stood)).to.deep.equal([]);
  });
});
