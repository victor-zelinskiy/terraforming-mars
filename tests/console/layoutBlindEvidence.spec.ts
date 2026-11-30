import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {layoutBlind} from '../client/bottle/layoutBlind';

/*
 * AN EXCUSE CARRIES ITS EVIDENCE (FREEZE ZERO, stage M ③). Every row of the bottle's blind border (`LAYOUT_BLIND`,
 * `tests/client/bottle/layoutBlind.ts`) names the browser runs that said «not there» — a CI run by its number, a box
 * pass, a seed walked in a real browser — and the ratchet of the Autopilot's blind share
 * (`tests/client/bottle/autopilotBlindBaseline.json`) holds only classes the border excuses. Read from the sources, so a
 * row written without its evidence fails here before a pass ever leans on it.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const bottle = fs.readFileSync(path.join(ROOT, 'tests', 'client', 'bottle', 'layoutBlind.ts'), 'utf8').replace(/\r\n/g, '\n');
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

/*
 * …AND IT IS HELD TO ITS REASON. «The bottle is blind to this class» was said of the class's NAME, so a record of that
 * name was excused whatever had happened: game 599's browser said «scene unmounted» (a start that had left the screen
 * under its reaction — issue #199, a defect of the game) and the bottle's twin said «shelf empty» (a face with no
 * rect) — two causes, one name, and only the second is the border's. Where the product's line says WHY, the row says
 * which words are the border's (`says`), and EVERY line of the class has to say them: the journal folds the repeats of a
 * class into the first one's text, so a record is never judged by its own text alone.
 */
describe('the bottle\'s blind border excuses a reason, never a name', () => {
  const warn = (text: string) => `warn: ${text}`;
  const reactor = (why: string) => warn(`[wait-graph] ceiling start:reactor-face (ConsoleStartScene: ${why}) — «the corporation's face standing in the start» did not come in 8000 ms — the wait ended on its ceiling`);
  const price = (count: number) => warn(`[wait-graph] ceiling ma-price:price-end (maPriceRail: «.con-mafocus [data-ma-price-target]» · ${count} in the DOM, none painted) — «the printed price painted on the face» did not come in 1500 ms — the wait ended on its ceiling`);
  const emerge = (face: string, seat: string) => warn(`[invariant] start-emerge:no-geometry — «Poseidon» was seated with no flight — nothing could carry it (its face ${face}, the seat ${seat}: an end of 4 px or less, or no proxy layer)`);
  const target = (why: string) => warn(`[wait-graph] ceiling played-hero:target (playedHero: Adaptation Technology · workspace:lifting · ${why}) — «a measurable landing slot for the card» did not come in 1600 ms — the wait ended on its ceiling`);
  const TARGET = 'wait-graph/ceiling/played-hero:target';
  const REACTOR = 'wait-graph/ceiling/start:reactor-face';
  const PRICE = 'wait-graph/ceiling/ma-price:price-end';
  const EMERGE = 'invariant/broken/start-emerge:no-geometry';

  // What CI's bottle said of them (Autopilot 46351354856 … 46359476892, 46328549190, 46335271026): nothing else.
  const BORDER: ReadonlyArray<readonly [string, string]> = [
    [REACTOR, reactor('seat none; shelf empty; scene ceremony; seat shows nothing, receives nothing; arriving false')],
    [REACTOR, reactor('seat empty; shelf empty; scene ceremony; seat shows Poseidon, receives nothing; arriving false')],
    [PRICE, price(1)],
    [EMERGE, emerge('0×0', '0×0')],
    // (No line of these two has been seen on a run since: they are the words of the wait itself — `awaitTargetRect`.)
    [TARGET, target('a registered place with a peek')],
    [TARGET, target('the arm\'s own seat «[data-embed-source-slot]» 2 in the DOM')],
  ];
  for (const [cls, line] of BORDER) {
    it(`${cls}: «${line.slice(line.indexOf('(') + 1, line.indexOf(')')).slice(0, 70)}» — a face with no rect is the border's`, () => {
      expect(layoutBlind(cls, {}, [line])).to.eq(true);
    });
  }

  // The same classes for a reason of the GAME's: each is red in the bottle.
  const GAMES: ReadonlyArray<readonly [string, string, string]> = [
    [REACTOR, 'no face anywhere', reactor('seat none; shelf none; scene ceremony; seat shows nothing, receives nothing; arriving false')],
    [REACTOR, 'game 599\'s: the scene is gone', reactor('seat none; shelf none; scene unmounted; seat shows nothing, receives nothing; arriving false')],
    [REACTOR, 'the scene has yielded the screen', reactor('seat none; shelf empty; scene yielded; seat shows nothing, receives nothing; arriving false')],
    [REACTOR, 'the face lies under another card', reactor('seat none; shelf empty, buried; scene ceremony; seat shows nothing, receives nothing; arriving false')],
    [REACTOR, 'a deal\'s hold never let go', reactor('seat in a deal hold, empty; shelf none; scene ceremony; seat shows Poseidon, receives nothing; arriving false')],
    [REACTOR, 'the seat still receives it', reactor('seat none; shelf empty; scene ceremony; seat shows nothing, receives Poseidon; arriving false')],
    [REACTOR, 'it is said to be arriving still', reactor('seat none; shelf empty; scene ceremony; seat shows nothing, receives nothing; arriving true')],
    [REACTOR, 'it is hidden', reactor('seat hidden; shelf none; scene ceremony; seat shows Poseidon, receives nothing; arriving false')],
    // A real browser named this one for that reason (CI's Monkey 45405220980, issue #118 — and `console-sponsor-colony`
    // before it): a wait of the game's own, cured both times, and excused in the bottle all the same.
    [TARGET, 'no landing place is registered (issue #118)', target('no landing place registered')],
    [TARGET, 'the arm\'s own seat is not in the DOM', target('the arm\'s own seat «[data-embed-source-slot]» 0 in the DOM')],
    [PRICE, 'the printed price is nowhere', price(0)],
    [EMERGE, 'the seat has a size and the face has none', emerge('0×0', '212×296')],
    [EMERGE, 'both have a size: nothing to carry it on', emerge('212×296', '212×296')],
  ];
  for (const [cls, what, line] of GAMES) {
    it(`${cls}: ${what} — the game's, whatever its name`, () => {
      expect(layoutBlind(cls, {}, [line])).to.eq(false);
    });
  }

  it('a record is judged by EVERY line of its class: one that says another reason is not hidden behind the first', () => {
    const border = BORDER[0][1];
    const gone = GAMES[1][2];
    expect(layoutBlind(REACTOR, {}, [border, border])).to.eq(true);
    expect(layoutBlind(REACTOR, {}, [border, gone])).to.eq(false);
    expect(layoutBlind(REACTOR, {}, [gone, border])).to.eq(false);
    // …of its own class only: another class's line says nothing of this one.
    expect(layoutBlind(REACTOR, {}, [border, price(0), 'warn: [wait-graph] something else entirely'])).to.eq(true);
  });

  it('no reason is no excuse: a record whose line was not seen, or says nothing, is the game\'s', () => {
    expect(layoutBlind(REACTOR, {}, [])).to.eq(false);
    expect(layoutBlind(REACTOR, {}, [warn('[wait-graph] ceiling start:reactor-face (ConsoleStartScene) — «the corporation\'s face standing in the start» did not come in 8000 ms — the wait ended on its ceiling')])).to.eq(false);
  });

  it('a row whose class says no reason yet is its class\'s, as before — and the table counts them, so the number only falls', () => {
    expect(layoutBlind('wait-graph/ceiling/reveal:take-turn', {}, [])).to.eq(true);
    expect(layoutBlind('wait-graph/ceiling/played-hero:reward-place', {}, [])).to.eq(true);
    expect(rows.filter((row) => !row.text.includes('\n    says: ') && !row.text.includes(' says: ')).length, 'rows that excuse a name').to.be.at.most(rows.length - 4);
  });
});
