import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * IN THE CEREMONY THE ARCS KEEP THEIR ORBIT — the static guard (`console.less` § THE CAMERA IN ITS CEREMONY MODE).
 *
 * «Марс терраформирован» rides the placement's camera (Planet Focus) in a mode of its own: the arcs STAY — the scales
 * finishing their story is the show — and the camera frames the disc WITH them, measured while the board is at rest.
 * A placement pushes the instruments out of orbit as they dissolve (`transform: scale(1.05)` on every arc and on the
 * ocean band, whose own arc is pushed with it a second time). The ceremony's rule undid the dissolve for the SHELLS
 * and only tied in specificity with the push on the arcs — which is declared later, and won: the arcs stood 5 % (the
 * oceans' 10 %) outside the frame the camera had measured, and the stage cut the oceans' scale through its digits for
 * the whole scene (a field game with Venus, 2026-12-05; the screen census on the scene's held frame:
 * `text/cut/div.global-numbers-value…` to `div.con-board__stage`, 5…18 px).
 *
 * What a browser shows is the e2e's (`console-terraformed-scene.spec.ts` (K): every mark of every scale inside the
 * stage's clip on the held frame) and the census's. This guard is the cheap net: whatever a rule of the focus pushes,
 * a rule of the ceremony holds in place — by what it NAMES and by WEIGHT, never by the order of two rules.
 */
const less = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'styles', 'console.less'), 'utf8')
  .replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');

type Rule = {selectors: Array<string>, body: string};
/** The top-level rules of a sheet whose selector list names `needle`. */
function rulesNaming(sheet: string, needle: string): Array<Rule> {
  const rules: Array<Rule> = [];
  for (const m of sheet.matchAll(/(?:^|\n)((?:\.[^{}\n]*,\n)*\.[^{}\n]*) \{\n([^{}]*)\}/g)) {
    if (m[1].includes(needle)) {
      rules.push({selectors: m[1].split(',\n').map((s) => s.trim()), body: m[2]});
    }
  }
  return rules;
}
/** A selector's weight in classes (`:where(…)` weighs nothing; no id, no element in these rules). */
const weight = (selector: string): number => (selector.replace(/:where\([^)]*\)/g, '').match(/\.[\w-]+/g) ?? []).length;
/** The last compound of a selector — what it targets. */
const target = (selector: string): string => selector.trim().split(/\s+/).pop() ?? '';

/** What a focus pushes out of orbit: the targets of the rules that TRANSFORM under `.con-board--pfocus` (not the ceremony's own). */
function pushed(sheet: string): Array<{target: string, weight: number}> {
  return rulesNaming(sheet, '.con-board--pfocus ')
    .filter((r) => /transform:\s*scale\(/.test(r.body))
    .flatMap((r) => r.selectors.filter((s) => !s.includes('pfocus-ceremony')).map((s) => ({target: target(s), weight: weight(s)})));
}
/** What the ceremony holds in place: the targets of its rules that say `transform: none`. */
function held(sheet: string): Array<{target: string, weight: number}> {
  return rulesNaming(sheet, '.con-board--pfocus-ceremony')
    .filter((r) => /transform:\s*none;/.test(r.body))
    .flatMap((r) => r.selectors.filter((s) => s.includes('.con-board--pfocus-ceremony') && s.includes('.con-board--pfocus ')).map((s) => ({target: target(s), weight: weight(s)})));
}
/** The arcs a ceremony leaves pushed — an empty list is a ceremony whose arcs keep their orbit. */
function leftPushed(sheet: string): Array<string> {
  const keeps = held(sheet);
  return pushed(sheet)
    // (The off-Mars flanks recede in the ceremony as in a placement: they are not the story.)
    .filter((p) => p.target !== '.board-outer-spaces')
    .filter((p) => !keeps.some((k) => k.target === p.target && k.weight > p.weight))
    .map((p) => `${p.target} (pushed at weight ${p.weight})`);
}

describe('in the ceremony the arcs keep their orbit', () => {
  it('the scan reads the sheet: the focus pushes the arcs, the ocean band and the flanks', () => {
    expect(pushed(less).map((p) => p.target).sort()).to.deep.equal(['.arc-scale', '.board-outer-spaces', '.global-numbers-oceans']);
  });

  it('whatever the focus pushes of the arcs, the ceremony holds in place — by name and by weight', () => {
    expect(leftPushed(less)).to.deep.equal([]);
  });

  it('CONTROL — the sheet as it stood (the shells held, the arcs only tied with the push) is told apart', () => {
    const stood = [
      '.con-board--pfocus-ceremony.con-board--pfocus .con-board__stage .global-numbers > :where(.global-numbers-shell),',
      '.con-board--pfocus-ceremony.con-board--pfocus-anim .con-board__stage .global-numbers > :where(.global-numbers-shell) {',
      '    opacity: 1;',
      '    transform: none;',
      '}',
      '.con-board--pfocus .con-board__stage .global-numbers .arc-scale,',
      '.con-board--pfocus .con-board__stage .global-numbers .global-numbers-oceans,',
      '.con-board--pfocus .con-board__stage .board-outer-spaces {',
      '    transform: scale(1.05);',
      '}',
      '',
    ].join('\n');
    expect(leftPushed(stood)).to.deep.equal(['.arc-scale (pushed at weight 4)', '.global-numbers-oceans (pushed at weight 4)']);
    // …and a hold of the same weight as the push is no hold: the later rule would decide.
    const tied = stood + '.con-board--pfocus-ceremony.con-board--pfocus .con-board__stage .arc-scale {\n    transform: none;\n}\n';
    expect(leftPushed(tied)).to.contain('.arc-scale (pushed at weight 4)');
  });
});
