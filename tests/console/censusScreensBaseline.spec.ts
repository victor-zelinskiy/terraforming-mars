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
const TEXT = fs.readFileSync(file, 'utf8');
const baseline = JSON.parse(TEXT) as {classes: Record<string, Entry>};
/**
 * The kinds the audit's judge writes — read from the judge itself (`layoutAuditJudge.ts`, `cls: \`<family>/<kind>/…\``). The list copied here by hand
 * fell behind it by two, and a class the census had filed was refused by its own baseline (2026-12-25).
 */
const JUDGE = fs.readFileSync(path.resolve(__dirname, '..', 'e2e', 'layoutAuditJudge.ts'), 'utf8');
const WRITTEN = new Set([...JUDGE.matchAll(/cls: `([a-z]+\/[a-z-]+)\//g)].map((m) => m[1]));
/** …and the two it writes by a variable (`text/${kind}/…`), and the page's own scroll. */
const KINDS = {test: (cls: string): boolean => {
  const [, kind, rest] = /^([a-z]+\/[a-z-]+)\/(\S.*)$/.exec(cls) ?? [];
  return /^page\/scrolls(?:\/\S+)?$/.test(cls) || (rest !== undefined && (WRITTEN.has(kind) || ['text/cut', 'text/ellipsis'].includes(kind)));
}};

describe('the screen census\'s baseline', () => {
  const entries = Object.entries(baseline.classes);

  it('holds classes, and the judge\'s kinds are read', () => {
    expect(entries.length).to.be.greaterThan(0);
    expect([...WRITTEN]).to.include.members(['text/tiny', 'text/unscaled', 'frame/empty', 'frame/out', 'unit/cut', 'cursor/cut', 'art/squeezed']);
  });

  it('every class is one the judge writes', () => {
    expect(entries.map(([cls]) => cls).filter((cls) => !KINDS.test(cls))).to.deep.equal([]);
  });

  it('a class stands in the file once — a parser keeps the last of two and says nothing', () => {
    const keys = [...TEXT.matchAll(/^ {4}"([^"]+)": \{/gm)].map((m) => m[1]);
    expect(keys.length, 'the keys are read off the text').to.be.greaterThan(entries.length - 1);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).to.deep.equal([]);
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
