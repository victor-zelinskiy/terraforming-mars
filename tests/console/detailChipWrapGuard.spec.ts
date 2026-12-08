import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A CHIP IN THE DOSSIER IS NEVER WIDER THAN ITS COLUMN — the static guard of a class the screen census named in
 * «Действия карт» (2026-12-08): `text/cut/span.action-effect-chip__basis-label` and `…__note` cut by
 * `aside.con-cardactions__detail` — «+0 взять · без эффекта | Резолюции с 2+ вашими деле…» ran off the dossier's edge
 * on the couch's 4K, «пока без изменений · до следующего ещё 3» on the handheld.
 *
 * The dossier's row wraps WHOLE chips; a chip is one line that never wraps (`white-space: nowrap`), so one chip with
 * a long reason was wider than the row itself and the column's clip took its end. In the dossier a chip is bounded by
 * its column and its REASON — the note, the basis — wraps under its value. What a browser shows is the contract's
 * (`console-corridors-of-power.spec.ts` C asks the audit of the dossier).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const chip = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'actions', 'ActionEffectChip.vue'), 'utf8').replace(/\r\n/g, '\n');

/** The dossier's rule of its chips, with its nested block (`''` — no such rule). */
const dossierChipRule = (text: string): string => {
  const at = text.indexOf('&__detail-chips > .action-effect-chip {');
  return at < 0 ? '' : text.slice(at, text.indexOf('\n    }', at));
};
/** What lets a chip run past its column — an empty list is a chip whose reason is read whole. */
function runsPastItsColumn(rule: string): Array<string> {
  const found: Array<string> = [];
  if (!/max-width:\s*100%;/.test(rule)) {
    found.push('the chip is not bounded by its column');
  }
  if (!/\n\s*flex-wrap:\s*wrap;/.test(rule)) {
    found.push('the chip keeps its reason on its one line');
  }
  const reason = /\.action-effect-chip__note,[\s\S]*?\{([^}]*)\}/.exec(rule)?.[1] ?? '';
  if (!/white-space:\s*normal;/.test(reason) || !/min-width:\s*0;/.test(reason)) {
    found.push('the reason may not wrap inside the chip');
  }
  return found;
}

describe('a chip in the dossier is never wider than its column', () => {
  it('the premise: a chip is ONE line that never wraps, and the dossier\'s row wraps whole chips', () => {
    const at = chip.indexOf('\n.action-effect-chip {');
    expect(chip.slice(at, chip.indexOf('\n}', at))).to.match(/white-space:\s*nowrap;/);
    expect(sheet).to.match(/&__detail-chips \{ display: flex; flex-wrap: wrap; gap: \.4rem; \}/);
  });

  it('in the dossier a chip is bounded by its column and its reason wraps under its value', () => {
    expect(dossierChipRule(sheet), 'the dossier\'s rule of its chips').to.not.equal('');
    expect(runsPastItsColumn(dossierChipRule(sheet))).to.deep.equal([]);
    // (The reason's members — the note, the basis and its terms — are all named: a term that kept `nowrap` would
    // carry the whole basis past the edge again.)
    for (const member of ['__note', '__basis', '__basis-term', '__basis-label']) {
      expect(dossierChipRule(sheet), member).to.contain(`.action-effect-chip${member}`);
    }
  });

  it('CONTROL — a rule with no bound, no wrap, or a reason that may not wrap is told apart', () => {
    expect(runsPastItsColumn('')).to.deep.equal([
      'the chip is not bounded by its column', 'the chip keeps its reason on its one line', 'the reason may not wrap inside the chip',
    ]);
    expect(runsPastItsColumn('&__detail-chips > .action-effect-chip {\n        max-width: 100%;\n        flex-wrap: wrap;\n        .action-effect-chip__note,\n        .action-effect-chip__basis {\n            min-width: 0;\n        }'))
      .to.deep.equal(['the reason may not wrap inside the chip']);
  });
});
