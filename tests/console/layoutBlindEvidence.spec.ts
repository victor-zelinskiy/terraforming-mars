import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * AN EXCUSE CARRIES ITS EVIDENCE (FREEZE ZERO, stage M ③). Every row of the bottle's blind border (`LAYOUT_BLIND`,
 * `tests/client/bottle/consoleBottle.ts`) names the browser runs that said «not there» — a CI run by its number, a box
 * pass, a seed walked in a real browser — and the ratchet of the Autopilot's blind share
 * (`tests/client/bottle/autopilotBlindBaseline.json`) holds only classes the border excuses. Read from the sources, so a
 * row written without its evidence fails here before a pass ever leans on it.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const bottle = fs.readFileSync(path.join(ROOT, 'tests', 'client', 'bottle', 'consoleBottle.ts'), 'utf8').replace(/\r\n/g, '\n');
const table = bottle.slice(bottle.indexOf('export const LAYOUT_BLIND'), bottle.indexOf('\n];', bottle.indexOf('export const LAYOUT_BLIND')));
/** Every row: its class pattern and the text of the row up to the next one. */
const rows = table.split('\n  {cls: ').slice(1).map((row) => ({cls: row.slice(0, row.indexOf(', ')), text: row}));
/** A run a reader can open: a CI run's number, the box, a seed walked in a real browser. */
const NAMES_A_RUN = /\b\d{8,}\b|\bthe box\b|\bbox\b|\bseed\b/;

describe('the bottle\'s blind border carries its evidence', () => {
  it('the table is read (a guard with nothing to guard is no guard)', () => {
    expect(rows.length).to.be.greaterThan(5);
  });

  it('EVERY row names the browser runs that said «not there» — a run a reader can open', () => {
    const missing = rows.filter((row) => !/\n {4}evidence: '/.test(row.text) && !row.text.includes(' evidence: \''));
    expect(missing.map((row) => row.cls), 'a row with no evidence').to.deep.eq([]);
    const vague = rows.filter((row) => {
      const evidence = row.text.slice(row.text.indexOf('evidence: \''));
      return !NAMES_A_RUN.test(evidence);
    });
    expect(vague.map((row) => row.cls), 'evidence that names no run').to.deep.eq([]);
  });

  it('the Autopilot\'s blind ratchet holds only classes the border excuses — a ceiling never outlives its row', () => {
    const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'client', 'bottle', 'autopilotBlindBaseline.json'), 'utf8')) as {classes: Record<string, {per1000: number, linesPer1000: number}>};
    const patterns = rows.map((row) => new RegExp(row.cls.slice(1, row.cls.lastIndexOf('/'))));
    const stray = Object.keys(baseline.classes).filter((cls) => !patterns.some((p) => p.test(cls)));
    expect(stray, 'a ceiling with no row of LAYOUT_BLIND').to.deep.eq([]);
    for (const [cls, row] of Object.entries(baseline.classes)) {
      expect(row.per1000, `${cls}: a share of a pass`).to.be.a('number').and.to.be.at.least(0);
      // A record folds its repeats, so its lines are never fewer: a ceiling of the lines below the records' was not measured.
      expect(row.linesPer1000, `${cls}: the share of its lines`).to.be.a('number').and.to.be.at.least(row.per1000);
    }
  });
});
