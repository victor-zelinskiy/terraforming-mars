import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE SCREEN CENSUS'S BASELINE KEEPS ITS SHAPE (`tests/e2e/censusScreensBaseline.json`; the census: `tests/e2e/screenCensus.ts`).
 *
 * A census pass files every class of finding that is NOT in this file — so the file is the difference between «one
 * ticket per new defect» and a tracker buried by a night's pass. Its reader takes a class for known by its presence
 * alone; what the file must never be is ambiguous: a class is held by a ticket, or it is accepted with its reason —
 * exactly one of the two. (An ellipsis too, since 2026-12-12: on the couch's 4K a word the interface cuts short is filed
 * like any other finding — before, it was a worklist nobody read.)
 */
type Entry = {issue?: unknown, accepted?: unknown};
const file = path.resolve(__dirname, '..', 'e2e', 'censusScreensBaseline.json');
const baseline = JSON.parse(fs.readFileSync(file, 'utf8')) as {classes: Record<string, Entry>};
/** The kinds the audit's judge writes (`layoutAuditJudge.ts` — `cls`). */
const KINDS = /^(?:surfaces\/over-wheel|text\/(?:cut|ellipsis|off-screen|covered|beneath|overlap|outside|tiny|column|echo|hang|step)|unit\/cut|art\/(?:cropped|missing|squeezed)|frame\/empty|copy\/(?:warning-sign|template)|cursor\/(?:cut|over))\/\S|^page\/scrolls(?:\/\S+)?$/;

describe('the screen census\'s baseline', () => {
  const entries = Object.entries(baseline.classes);

  it('holds classes', () => {
    expect(entries.length).to.be.greaterThan(0);
  });

  it('every class is one the judge writes', () => {
    expect(entries.map(([cls]) => cls).filter((cls) => !KINDS.test(cls))).to.deep.equal([]);
  });

  it('a class is held by a ticket OR accepted with its reason — exactly one of the two', () => {
    const wrong = entries.filter(([, e]) => {
      const byTicket = Number.isInteger(e.issue) && (e.issue as number) > 0;
      const byReason = typeof e.accepted === 'string' && e.accepted.trim().length >= 20;
      return byTicket === byReason || Object.keys(e).some((k) => k !== 'issue' && k !== 'accepted');
    }).map(([cls]) => cls);
    expect(wrong).to.deep.equal([]);
  });

  it('CONTROL — the judge of this file tells a class with both and with neither apart', () => {
    const judged = (e: Entry): boolean => {
      const byTicket = Number.isInteger(e.issue) && (e.issue as number) > 0;
      const byReason = typeof e.accepted === 'string' && e.accepted.trim().length >= 20;
      return byTicket !== byReason;
    };
    expect(judged({issue: 284})).to.equal(true);
    expect(judged({accepted: 'a window made for one card crops it by design'})).to.equal(true);
    expect(judged({issue: 284, accepted: 'a window made for one card crops it by design'})).to.equal(false);
    expect(judged({})).to.equal(false);
    expect(judged({accepted: 'fine'}), 'a reason is a sentence').to.equal(false);
    expect(KINDS.test('text/shouted/span.con-wshead__subject'), 'a kind the judge does not write').to.equal(false);
    expect(KINDS.test('unit/cut/div.pcard/div.con-start__played')).to.equal(true);
  });
});
