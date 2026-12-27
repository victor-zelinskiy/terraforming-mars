/*
 * PRESENTATION LEDGER — the debt book of deferred presentation
 * (src/client/console/presentationLedger.ts). Pure module (no Vue), so it
 * runs under the fast server runner. Pins the laws of mechanism B:
 *
 *  1. REDRIVE — a due story whose `ready()` holds is re-driven through the
 *     owner's own entry, at most once per min-gap.
 *  2. DEGRADE IS NAMED — past `dueMs` the degrade runs once, the story
 *     retires, and the counter moves (a safety is never silent again).
 *  3. THE CLOCK IS THE FIRST DEFERRAL'S — a re-owe of the same id keeps the
 *     original `since`.
 *  4. WITNESS — a lie must outlive its grace continuously before the heal.
 *  5. THE HEARTBEAT ticks on its own while something is owed.
 */
import {expect} from 'chai';
import {
  LEDGER_TICK_MS, STORY_TELLING_GRACE_MS,
  degradePresentationStories, owePresentation, presentationLedgerSnapshot, presentationLedgerStats,
  registerTruthWitness, resetPresentationLedger, settlePresentationDue,
} from '../../src/client/console/presentationLedger';
import {dumpFlowTree} from '../../src/client/console/kernel/flowScope';
import {beginConsoleSession, endConsoleSession} from '../../src/client/console/session/consoleSession';
import {createManualClock, FlowClock, pageNow, setFlowClock} from '../../src/client/console/kernel/flowClock';
import {__resetFrameWitnessForTesting} from '../../src/client/console/kernel/frameWitness';
import {causeOf} from '../../src/common/diagnostics/cause';
import type {Story, StoryEnd} from '../../src/client/console/story/storyBook';

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

describe('presentationLedger', function() {
  // The heartbeat test walks real timer windows.
  // eslint-disable-next-line no-invalid-this
  this.timeout(10_000);

  beforeEach(() => {
    resetPresentationLedger();
    presentationLedgerStats.redrives = 0;
    presentationLedgerStats.degrades = 0;
    presentationLedgerStats.heals = 0;
  });

  after(() => {
    // Module state is process-shared — a leaked story would tick its
    // heartbeat under every later spec.
    resetPresentationLedger();
  });

  it('AN OWED STORY IS A `story` SCOPE of the session: it stands in the tree until it settles — and ends with its session', () => {
    beginConsoleSession();
    const standing = (): Array<string> => dumpFlowTree().filter((line) => line.includes('owed:spec-park'));
    const first = owePresentation({id: 'spec-park', ready: () => false, redrive: () => {}, dueMs: 60_000});
    expect(standing(), 'one scope per story').to.have.length(1);
    expect(standing()[0]).to.include('story:owed:spec-park#');
    // A re-owe is the same story deferring again: the same scope, as the same clock.
    const second = owePresentation({id: 'spec-park', ready: () => false, redrive: () => {}, dueMs: 60_000});
    expect(standing()).to.have.length(1);
    first.settle(); // an older handle never settles the newer owe
    expect(standing()).to.have.length(1);
    second.settle();
    expect(standing(), 'settled: the scope ended').to.deep.eq([]);
    expect(presentationLedgerSnapshot().stories).to.deep.eq([]);

    // A debt of a game screen that LEFT is not re-driven into the next one: the story leaves the book with its session.
    let redriven = 0;
    let degraded = 0;
    owePresentation({id: 'spec-park', ready: () => true, redrive: () => redriven++, dueMs: 60_000, degrade: () => degraded++});
    endConsoleSession();
    expect(standing()).to.deep.eq([]);
    expect(presentationLedgerSnapshot().stories).to.deep.eq([]);
    settlePresentationDue();
    expect(redriven, 'no redrive for a story whose session ended').to.equal(0);
    expect(degraded, 'and no degrade: the owner\'s own reset lets its values go').to.equal(0);
  });

  it('re-drives a ready story through the owner entry, once per min-gap', () => {
    let redriven = 0;
    owePresentation({
      id: 'story',
      ready: () => true,
      redrive: () => redriven++,
      dueMs: 60_000,
    });
    settlePresentationDue();
    settlePresentationDue(); // inside the min-gap — must not double-fire
    expect(redriven).to.equal(1);
    expect(presentationLedgerStats.redrives).to.equal(1);
  });

  it('never re-drives a story that is not ready', () => {
    let redriven = 0;
    owePresentation({
      id: 'story',
      ready: () => false,
      redrive: () => redriven++,
      dueMs: 60_000,
    });
    settlePresentationDue();
    expect(redriven).to.equal(0);
    expect(presentationLedgerSnapshot().stories.map((s) => s.id)).to.deep.equal(['story']);
  });

  it('the snapshot says WHY each owed story still waits (PL-778)', () => {
    owePresentation({id: 'told', ready: () => false, redrive: () => {}, dueMs: 60_000, diagnose: () => ({marker: false, held: 'oxygen'})});
    owePresentation({id: 'silent', ready: () => false, redrive: () => {}, dueMs: 60_000});
    owePresentation({id: 'broken', ready: () => false, redrive: () => {}, dueMs: 60_000, diagnose: () => {
      throw new Error('gone');
    }});
    const why = Object.fromEntries(presentationLedgerSnapshot().stories.map((s) => [s.id, s.why]));
    expect(why).to.deep.equal({told: '{"marker":false,"held":"oxygen"}', silent: '', broken: '(diagnose threw: Error: gone)'});
  });

  it('degrades a past-due story exactly once and retires it', () => {
    let degraded = 0;
    owePresentation({
      id: 'story',
      ready: () => false,
      redrive: () => {},
      dueMs: 0,
      degrade: () => degraded++,
    });
    settlePresentationDue();
    settlePresentationDue();
    expect(degraded).to.equal(1);
    expect(presentationLedgerStats.degrades).to.equal(1);
    expect(presentationLedgerSnapshot().stories).to.deep.equal([]);
  });

  it('settle retires the story — no later degrade can fire', () => {
    let degraded = 0;
    const handle = owePresentation({
      id: 'story',
      ready: () => false,
      redrive: () => {},
      dueMs: 0,
      degrade: () => degraded++,
    });
    handle.settle();
    settlePresentationDue();
    expect(degraded).to.equal(0);
  });

  it('an OLDER handle never settles the story a newer owe of the same id wrote (wait graph inventory H1)', () => {
    let degraded = 0;
    const old = owePresentation({id: 'story', ready: () => false, redrive: () => {}, dueMs: 0, degrade: () => {}});
    const fresh = owePresentation({id: 'story', ready: () => false, redrive: () => {}, dueMs: 0, degrade: () => degraded++});
    old.settle();
    settlePresentationDue();
    expect(degraded, 'the newer wait kept its net').to.equal(1);
    fresh.settle();
  });

  it('a re-owe of the same id keeps the ORIGINAL clock', async () => {
    let degraded = 0;
    owePresentation({id: 'story', ready: () => false, redrive: () => {}, dueMs: 40, degrade: () => degraded++});
    await delay(60);
    // The same story deferring again — the debt is as old as its first owe.
    owePresentation({id: 'story', ready: () => false, redrive: () => {}, dueMs: 40, degrade: () => degraded++});
    settlePresentationDue();
    expect(degraded).to.equal(1);
  });

  it('a witness heals only after the lie outlives its grace CONTINUOUSLY', () => {
    let lying = true;
    let healed = 0;
    registerTruthWitness({
      id: 'liar',
      lying: () => lying,
      graceMs: 0,
      heal: () => healed++,
    });
    settlePresentationDue(); // first sighting — starts the clock
    expect(healed).to.equal(0);
    settlePresentationDue(); // grace 0 elapsed → heal
    expect(healed).to.equal(1);
    // The lie clears → the clock resets; a re-appearance starts over.
    lying = false;
    settlePresentationDue();
    lying = true;
    settlePresentationDue();
    expect(healed).to.equal(1);
    expect(presentationLedgerStats.heals).to.equal(1);
  });

  it('the heartbeat ticks on its own while something is owed', async () => {
    // The heartbeat is an owned interval of the kernel: the row drives the kernel's clock, never the wall's.
    const clock = createManualClock(0);
    setFlowClock(clock);
    try {
      let redriven = 0;
      owePresentation({
        id: 'story',
        ready: () => true,
        redrive: () => redriven++,
        dueMs: 60_000,
      });
      expect(redriven, 'nothing before a beat of the heartbeat').to.equal(0);
      clock.advance(LEDGER_TICK_MS * 3 + 80);
      await new Promise((r) => setImmediate(r));
      expect(redriven).to.be.greaterThan(0);
    } finally {
      // (The heartbeat stands on this clock: it ends with the ledger, before the clock goes.)
      resetPresentationLedger();
      setFlowClock(undefined);
    }
  });

  /*
   * A STORY's DUE IS JUDGED AGAINST THE FRAMES THE PAGE PAINTED (freeze zero, stage 1 — CI `fz1` · duo,
   * `info-dossier-rich`, 2026-11-19): the page behind another window, a marker moving at a frame a second, and two
   * stories «degraded after 30 s — the release edge never came», each a defect, beside a ceiling of the same scene
   * already read as «the page gave the motion 3375 of 32138 ms». Nothing is judged on a page that does not paint.
   */
  for (const page of ['behind another window', 'in front'] as const) {
    it(`a story that comes due on a page ${page}: ${page === 'in front' ? 'the defect it always was' : 'its due is the honest end — said with what the page gave'}`, () => {
      const base = createManualClock(1_000);
      // (Behind: time runs and timers fire; a frame never comes.)
      const clock: FlowClock = page === 'in front' ? base : {...base, nextFrame: () => () => undefined};
      const realNow = Date.now;
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
      __resetFrameWitnessForTesting();
      setFlowClock(clock);
      try {
        owePresentation({id: 'spec-behind', ready: () => false, redrive: () => {}, dueMs: 30_000, diagnose: () => ({watchable: true, coveredBy: []})});
        base.advance(29_000);
        expect(said, 'not due yet').to.deep.eq([]);
        Date.now = () => realNow() + 30_000;
        base.advance(LEDGER_TICK_MS);
        expect(said).to.have.length(1);
        expect(said[0]).to.match(/^\[presentation-ledger\] story «spec-behind» degraded after \d+s — the release edge never came — \{"watchable":true,"coveredBy":\[\]\}/);
        if (page === 'in front') {
          expect(said[0]).to.not.match(/planned:/);
          expect(causeOf(said[0], 'warn')?.tier).to.eq('defect');
        } else {
          expect(said[0]).to.match(/ \(planned: the page gave the motion \d+ of \d+ ms, .* a motion cannot keep its bound on a page that does not paint\)$/);
          expect(causeOf(said[0], 'warn')?.tier).to.eq('planned');
        }
        expect(presentationLedgerSnapshot().stories).to.deep.equal([]);
      } finally {
        Date.now = realNow;
        console.warn = warn;
        resetPresentationLedger();
        setFlowClock(undefined);
        __resetFrameWitnessForTesting();
      }
    });
  }

  /*
   * A STORY BEING TOLD AT ITS DUE IS NOT CUT (the box's whole games, 2026-11-24 — game 107): the board came into view
   * in the last second of the park's thirty, the drain opened — and the due degraded the story under its own motion
   * («watchable: true, draining: true, drains: 1»): the scales snapping mid-glide, filed as a defect. The telling
   * finishes within a bounded grace; one that outlives the grace is degraded like any other.
   */
  it('a story being TOLD at its due finishes — within a bounded grace; past the grace it is degraded all the same', () => {
    const realNow = Date.now;
    let t = realNow();
    Date.now = () => t;
    const warn = console.warn;
    const said: Array<string> = [];
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    try {
      let degraded = 0;
      let telling = true;
      const told = owePresentation({id: 'told', ready: () => false, redrive: () => {}, dueMs: 30_000, degrade: () => degraded++, telling: () => telling});
      t += 30_500;
      settlePresentationDue();
      expect(degraded, 'told at its due: not cut').to.equal(0);
      expect(said).to.deep.eq([]);
      // …its owner settles it when the telling ends: no degrade ever comes.
      told.settle();
      t += 60_000;
      settlePresentationDue();
      expect(degraded).to.equal(0);

      // A telling that STOPS without settling (the board covered again) is past its due: degraded at the next look.
      owePresentation({id: 'stopped', ready: () => false, redrive: () => {}, dueMs: 30_000, degrade: () => degraded++, telling: () => telling});
      t += 30_500;
      settlePresentationDue();
      expect(degraded).to.equal(0);
      telling = false;
      settlePresentationDue();
      expect(degraded, 'no longer told: the honest degrade').to.equal(1);

      // …and a telling that never ends is bounded by the grace.
      telling = true;
      owePresentation({id: 'endless', ready: () => false, redrive: () => {}, dueMs: 30_000, degrade: () => degraded++, telling: () => telling});
      t += 30_000 + STORY_TELLING_GRACE_MS - 500;
      settlePresentationDue();
      expect(degraded, 'inside the grace').to.equal(1);
      t += 1_000;
      settlePresentationDue();
      expect(degraded, 'past the grace').to.equal(2);
      expect(said.filter((line) => line.includes('degraded after'))).to.have.length(2);
    } finally {
      Date.now = realNow;
      console.warn = warn;
      resetPresentationLedger();
    }
  });

  /*
   * A BOUND HAS ONE BOOK (FREEZE ZERO — the box's games 3062 · 3091): a reader that judges a story's bound (the wait
   * graph) reads it from the SNAPSHOT — the age as a moment taken on one look at the clock, and the bound the ledger
   * KEEPS now: its due, and the telling's grace while a story past its due is being told. The graph filed a story
   * being lawfully finished as overdue: it read the bare due.
   */
  it('the snapshot says the story\'s since on ONE read of the clock and the bound it keeps — the telling\'s grace included', () => {
    const realNow = Date.now;
    let t = realNow();
    Date.now = () => t;
    try {
      let telling = false;
      owePresentation({id: 'graced', ready: () => false, redrive: () => {}, dueMs: 30_000, telling: () => telling});
      // (On the page's own time: a spec before this one may have left a machine that slept.)
      const born = pageNow();
      t += 10_000;
      const at10 = presentationLedgerSnapshot().stories.find((s) => s.id === 'graced');
      expect(at10?.sinceMs, 'the owed age as a moment').to.eq(born);
      expect(at10?.boundMs, 'before its due: the due').to.eq(30_000);
      t += 21_000; // past its due
      telling = true;
      expect(presentationLedgerSnapshot().stories.find((s) => s.id === 'graced')?.boundMs, 'past its due, being told: the grace with it').to.eq(30_000 + STORY_TELLING_GRACE_MS);
      telling = false;
      expect(presentationLedgerSnapshot().stories.find((s) => s.id === 'graced')?.boundMs, 'past its due, not told: the due').to.eq(30_000);
    } finally {
      Date.now = realNow;
      resetPresentationLedger();
    }
  });

  /*
   * THE HEARTBEAT KEEPS LOOKING THROUGH THE GRACE: a story that is «being told» because it stands at its own gate (the
   * park's drain behind a landing still settling) is re-asked there — the look is what opens it when the gate falls.
   */
  it('a story inside its grace is still re-driven when it may play', () => {
    const realNow = Date.now;
    let t = realNow();
    Date.now = () => t;
    try {
      let redrives = 0;
      let degraded = 0;
      owePresentation({id: 'at-its-gate', ready: () => true, redrive: () => redrives++, dueMs: 30_000, degrade: () => degraded++, telling: () => true});
      const before = redrives;
      t += 30_500;
      settlePresentationDue();
      expect(degraded).to.equal(0);
      expect(redrives, 're-driven past its due, inside the grace').to.equal(before + 1);
    } finally {
      Date.now = realNow;
      resetPresentationLedger();
    }
  });

  /*
   * THE STORY IT OWES ENDS BY THE NET's OWN LINE (FREEZE ZERO, stage 8 — the story book; issue #161, the bonus gain): a
   * due that lets a story's presented lie go ends THAT story by name — `untold ceiling`, with what the player was shown
   * instead — and its line carries the story's tail (one incident, ONE record: the net keeps its class, the story is
   * the record's second key). What stood is read BEFORE the story ends (its end lets the lie go — diagnostics law 16).
   * THE NET NEVER GOES QUIET BECAUSE OF THE BOOK, and never READS it: a story the book booked BLIND (a page with no
   * layout) or one already over gives no tail — and the net's own line stands, with its family, its class and its tier.
   */
  describe('the story it owes (stage 8)', () => {
    /**
     * The member of a story the ledger may touch — a stand-in of the book's (`storyBook.spec` pins the book): its NET's
     * entry, idempotent (a story over gives no tail). `reads` counts every read of `ended` — the ledger makes none.
     */
    type Owed = {untoldBy: Story['untoldBy'], readonly ended: StoryEnd | undefined, reads: number, end: StoryEnd | undefined};
    let said: Array<string> = [];
    const warn = console.warn;
    const realNow = Date.now;
    /** A page that PAINTS (a frame every 16 ms of the manual clock) — the ledger's `Date.now` is the same time. */
    let clock = createManualClock(1_000);
    const story = (end: 'untold' | 'blind', calls: Array<string>, lie: {held: boolean}): Owed => {
      const owed: Owed = {
        reads: 0,
        end: undefined,
        get ended() {
          owed.reads++;
          return owed.end;
        },
        untoldBy: (reason, shown, net, on) => {
          calls.push(`${reason}|${shown}|${net}|${on ?? 'measured'}`);
          if (owed.end !== undefined) {
            return '';
          }
          owed.end = end === 'blind' ? {is: 'blind', reason} : {is: 'untold', reason, shown, net, page: 'painted'};
          lie.held = false;
          return end === 'blind' ? '' : ` — story token:spec-owed untold ${reason}, shown ${shown}`;
        },
      };
      return owed;
    };
    beforeEach(() => {
      __resetFrameWitnessForTesting();
      clock = createManualClock(1_000);
      setFlowClock(clock);
      Date.now = () => clock.now();
      said = [];
      console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    });
    afterEach(() => {
      Date.now = realNow;
      console.warn = warn;
      resetPresentationLedger();
      setFlowClock(undefined);
      __resetFrameWitnessForTesting();
    });

    it('its DUE ends it `untold ceiling` by the net\'s name — the line carries the tail, what stood was read before', () => {
      const calls: Array<string> = [];
      const lie = {held: true};
      let degraded = 0;
      owePresentation({id: 'spec-owed', ready: () => false, redrive: () => {}, dueMs: 6_000, degrade: () => degraded++,
        diagnose: () => (lie.held ? 'the rail still held' : 'the rail let go'), story: {of: story('untold', calls, lie), shown: 'ticked'}});
      clock.advance(6_500);
      expect(calls).to.deep.eq(['ceiling|ticked|presentation-ledger/story-due/spec-owed|measured']);
      expect(said).to.have.length(1);
      expect(said[0]).to.match(/^\[presentation-ledger\] story «spec-owed» degraded after \d+s — the release edge never came — the rail still held — story token:spec-owed untold ceiling, shown ticked$/);
      const cause = causeOf(said[0], 'warn');
      expect(cause).to.deep.include({cls: 'presentation-ledger/story-due/spec-owed', tier: 'defect'});
      expect(cause?.dims).to.deep.include({story: 'token:spec-owed', untold: 'ceiling', instead: 'ticked'});
      expect(degraded, 'the owner\'s own degrade still runs').to.eq(1);
    });

    it('…booked BLIND by the book: counted there — and the net\'s OWN line still stands, with no story to carry (a book never makes a net go quiet)', () => {
      const calls: Array<string> = [];
      let degraded = 0;
      owePresentation({id: 'spec-owed', ready: () => false, redrive: () => {}, dueMs: 6_000, degrade: () => degraded++,
        story: {of: story('blind', calls, {held: true}), shown: 'ticked'}});
      clock.advance(6_500);
      expect(calls).to.have.length(1);
      expect(said).to.have.length(1);
      expect(said[0]).to.match(/^\[presentation-ledger\] story «spec-owed» degraded after \d+s — the release edge never came$/);
      expect(causeOf(said[0], 'warn')).to.deep.include({cls: 'presentation-ledger/story-due/spec-owed', tier: 'defect'});
      expect(degraded).to.eq(1);
    });

    it('the arbiter\'s RUNG ends it the same way, its own line carrying the tail', () => {
      const calls: Array<string> = [];
      owePresentation({id: 'spec-owed', ready: () => false, redrive: () => {}, dueMs: 6_000, story: {of: story('untold', calls, {held: true}), shown: 'ticked'}});
      degradePresentationStories('the liveness arbiter');
      expect(calls).to.deep.eq(['ceiling|ticked|presentation-ledger/story-degraded-by/spec-owed|measured']);
      expect(said[0]).to.match(/^\[presentation-ledger\] story «spec-owed» degraded by the liveness arbiter after \d+s — story token:spec-owed untold ceiling, shown ticked$/);
    });

    it('a story that ENDED by its own word before the due gives no tail — the line is the net\'s alone, and the ledger never READ the book to know it', () => {
      const calls: Array<string> = [];
      const owed = story('untold', calls, {held: true});
      owed.end = {is: 'told', by: 'touchdown'};
      owePresentation({id: 'spec-owed', ready: () => false, redrive: () => {}, dueMs: 6_000, story: {of: owed, shown: 'ticked'}});
      clock.advance(6_500);
      expect(calls, 'the net\'s idempotent entry is asked — the book answers «no tail»').to.have.length(1);
      expect(said).to.have.length(1);
      expect(said[0]).to.match(/the release edge never came$/);
      expect(owed.reads, 'nothing of the ledger reads the book').to.eq(0);
    });

    it('THE NET SAYS WHAT ITS WAIT STOOD ON — a measured end (a rect) or the game\'s own state: the book judges the second in every world', () => {
      const calls: Array<string> = [];
      owePresentation({id: 'spec-owed', ready: () => false, redrive: () => {}, dueMs: 6_000,
        story: {of: story('untold', calls, {held: true}), shown: 'ticked', on: () => 'logical'}});
      clock.advance(6_500);
      expect(calls).to.deep.eq(['ceiling|ticked|presentation-ledger/story-due/spec-owed|logical']);
    });

    it('WHOSE TIME each spell of a wait is, said by the owner at the same look: the snapshot names a MOTION only while it is one', () => {
      let on: string | undefined = 'the played card\'s hero';
      let whose: 'motion' | 'player' = 'motion';
      owePresentation({id: 'spec-owed', ready: () => false, redrive: () => {}, dueMs: 6_000, waitsOn: () => on, waitsFor: () => whose});
      expect(presentationLedgerSnapshot().stories[0]).to.deep.include({waitsOn: 'the played card\'s hero', waitsFor: 'motion'});
      on = 'the player reads the verdict';
      whose = 'player';
      clock.advance(LEDGER_TICK_MS);
      expect(presentationLedgerSnapshot().stories[0]).to.deep.include({waitsOn: 'the player reads the verdict'});
      expect(presentationLedgerSnapshot().stories[0]).to.not.have.property('waitsFor');
    });
  });

  it('reset clears stories and witnesses', () => {
    owePresentation({id: 'story', ready: () => true, redrive: () => {}, dueMs: 60_000});
    registerTruthWitness({id: 'liar', lying: () => true, graceMs: 0, heal: () => {}});
    resetPresentationLedger();
    expect(presentationLedgerSnapshot().stories).to.deep.equal([]);
    expect(presentationLedgerSnapshot().witnesses).to.deep.equal([]);
  });
});
