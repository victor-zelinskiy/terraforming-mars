import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE EFFECTS DOSSIER'S LAST RUNGS COMPOSE — THEY NEVER LEAVE THE REST TO THE CLIP. The static guard of a class the
 * screen census named in «Колонии › <колония> › Торговля · Эффекты» (2026-12-08, the couch's 4K):
 * `text/cut/span.con-efx__fq-label`, `…__fq-text`, `p.con-efx__detail-rule` cut by `aside.con-efx__detail` — the
 * source card took the column's whole height in that short, wide room, and «Что произойдёт» with its answers stood
 * under it, cut by up to 588 px.
 *
 * The dossier composes by a measured ladder (`consoleDetailFit.ts` — `data-fit` 0 … 6) and clips what is left
 * (`overflow: hidden` — «guards the outlier»). Its last rung was a smaller card; in a room shorter than that card the
 * outlier was the rule, and the clip hid the very thing the layer is opened for. The last two rungs now give the
 * PICTURE up before the answers (rung 5), then fold to the Deck's own plate (rung 6: the name, the group, the three
 * lines). What a browser shows is the contract's (`console-forecast-doors.spec.ts` asks the audit of the dossier).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const ladder = fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'consoleDetailFit.ts'), 'utf8');

/** The members a rung takes out of the dossier (`display: none`), by the sheet's own selectors. */
function hiddenAt(text: string, rung: number): Array<string> {
  const hidden: Array<string> = [];
  for (const rule of text.matchAll(/((?:&__detail\[data-fit="\d"\] &__[\w-]+,?\s*)+)\{ display: none; \}/g)) {
    for (const part of rule[1].matchAll(/&__detail\[data-fit="(\d)"\] &__([\w-]+)/g)) {
      if (Number(part[1]) === rung) {
        hidden.push(part[2]);
      }
    }
  }
  return hidden.sort();
}

describe('the effects dossier\'s last rungs compose — they never leave the rest to the clip', () => {
  it('the premise: the dossier clips what its ladder leaves, and the ladder ends at rung 6', () => {
    const at = sheet.indexOf('\n    &__detail {\n        flex: 0 0 21.5rem;');
    expect(at, 'the dossier\'s rule').to.be.greaterThan(-1);
    expect(sheet.slice(at, sheet.indexOf('\n    }', at))).to.match(/overflow:\s*hidden;/);
    expect(ladder).to.match(/export const DETAIL_FIT_MAX = 6;/);
  });

  it('rung 5: the picture gives way to the answers — the card leaves, the questions and the rule stay', () => {
    expect(hiddenAt(sheet, 5)).to.include('detail-cardwrap');
    expect(hiddenAt(sheet, 5)).to.not.include('detail-rule');
    expect(hiddenAt(sheet, 5).filter((m) => m.startsWith('fq-'))).to.deep.equal([]);
  });

  it('rung 6: the plate — no card, no rule, no ordinal, three lines of the five', () => {
    expect(hiddenAt(sheet, 6)).to.include.members(['detail-cardwrap', 'detail-rule', 'detail-count', 'fq-row--condition', 'fq-row--whom']);
    // (What the plate keeps is never taken: the name, the group and «Что · Почему · Когда».)
    for (const kept of ['detail-name', 'fq', 'fq-title', 'fq-row', 'tile-fam']) {
      expect(hiddenAt(sheet, 6), kept).to.not.include(kept);
    }
  });

  it('a rung that fits is left alone: rungs 0 … 4 hide no picture', () => {
    for (const rung of [0, 1, 2, 3, 4]) {
      expect(hiddenAt(sheet, rung), `rung ${rung}`).to.not.include('detail-cardwrap');
    }
  });

  it('CONTROL — the ladder as it stood is told apart: its last rung kept the card', () => {
    const stood = '    &__detail[data-fit="3"] &__detail-count, &__detail[data-fit="4"] &__detail-count,\n    &__detail[data-fit="5"] &__detail-count, &__detail[data-fit="6"] &__detail-count { display: none; }\n';
    expect(hiddenAt(stood, 6)).to.deep.equal(['detail-count']);
    expect(hiddenAt(stood, 5)).to.not.include('detail-cardwrap');
  });
});
