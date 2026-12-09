import {expect} from 'chai';
import {createManualClock, FlowClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {__resetFrameWitnessForTesting, notePageLook, standPagePaintWitness} from '@/client/console/kernel/frameWitness';
import {dumpFlowTree} from '@/client/console/kernel/flowScope';
import {ANNOUNCE_HARD_CEILING_MS, ANNOUNCE_LOOK_MS, ANNOUNCE_PENDING_MAX_MS} from '@/client/console/consoleMandatoryAnnounce';
import {
  acknowledgeMandatoryBeat, forceMandatoryBeacon, isMandatoryBeaconForced, isMandatoryBeatHeld, isMandatoryBeatPresented,
  mandatoryGateState, markMandatoryBeatPresented, noteMandatoryBeatIdentity, registerAnnounceDoor, resetMandatoryGate,
} from '@/client/console/consoleMandatoryGate';
import {causeOf} from '@/common/diagnostics/cause';

const beat = (key: string) => ({key, taskKind: 'handSelect' as const});
const runOf = (key: string) => dumpFlowTree().find((line) => line.includes(`announce:${key}#`));

/**
 * THE ANNOUNCE PLATE'S RUN (architecture v2, lifecycle 3) — one machine per beat key. The latches keep their meaning
 * (`consoleMandatoryGate.spec.ts`, client runner, pins them); what the run adds is TIME: `pending` is a beat with a
 * bound, and a beat's run ends with its identity.
 */
describe('mandatory gate · the beat\'s run', () => {
  let clock: ManualFlowClock;
  let warn: typeof console.warn;
  let warned: Array<string>;
  let doors: Array<string>;

  beforeEach(() => {
    resetMandatoryGate();
    clock = createManualClock(0);
    setFlowClock(clock);
    warned = [];
    warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(String(args[0]));
    };
    doors = [];
    registerAnnounceDoor((key) => doors.push(key));
  });
  afterEach(() => {
    resetMandatoryGate();
    registerAnnounceDoor(undefined);
    setFlowClock(undefined);
    console.warn = warn;
  });

  it('a beat\'s identity starts its run — pending', () => {
    noteMandatoryBeatIdentity('task:discard#7');
    expect(runOf('task:discard#7')).to.contain('pending');
    expect(isMandatoryBeatHeld(beat('task:discard#7'))).to.eq(true);
    expect(isMandatoryBeatPresented(beat('task:discard#7'))).to.eq(false);
  });

  it('presented → acknowledged: the run follows the latches in the same call', () => {
    noteMandatoryBeatIdentity('draft:gen3');
    markMandatoryBeatPresented('draft:gen3');
    expect(runOf('draft:gen3')).to.contain('presented');
    acknowledgeMandatoryBeat('draft:gen3');
    expect(runOf('draft:gen3')).to.contain('acknowledged');
    expect(isMandatoryBeatHeld(beat('draft:gen3'))).to.eq(false);
    expect(clock.pending(), 'nothing is timed once the player has met it').to.eq(0);
  });

  it('A GATE STUCK PENDING IS BOUNDED (inventory A1): at the bound the plate\'s door is run — once', () => {
    noteMandatoryBeatIdentity('task:discard#7');
    clock.advance(ANNOUNCE_PENDING_MAX_MS - 1);
    expect(doors).to.deep.eq([]);
    clock.advance(1);
    expect(doors).to.deep.eq(['task:discard#7']);
    expect(runOf('task:discard#7')).to.contain('late');
    expect(warned.some((line) => line.includes('[mandatory-gate] the first presentation of «task:discard#7» did not come in its bound'))).to.eq(true);
    clock.advance(ANNOUNCE_PENDING_MAX_MS * 4);
    expect(doors, 'once').to.deep.eq(['task:discard#7']);
    // The latches are untouched by the bound itself — what happens next is the door's doing (or the player's).
    expect(isMandatoryBeatPresented(beat('task:discard#7'))).to.eq(false);
    expect(isMandatoryBeatHeld(beat('task:discard#7'))).to.eq(true);
  });

  /*
   * THE BOUND IS THE GAME's, NEVER THE PLAYER's (the landing law; the gated pass of whole games on CI, 45370636119 —
   * game 9, and the sixth count's game 1668: the pilot read the bot's turn review, the draft's plate could not be
   * presented under it, and the bound said a line and ran the door over a look the player had opened). While all that
   * stands in front of the plate is the player's own, nothing is said and nothing is done; the bound counts the game's
   * time only (short of the hard ceiling) — a latch the player's time hid is still the door's, said as the defect it is.
   */
  it('a presentation that waits for the player\'s own look: no line, no door — the bound counts again from the game\'s time', () => {
    let players = 'the player keeps the turn review open';
    registerAnnounceDoor((key) => doors.push(key), () => players);
    noteMandatoryBeatIdentity('task:discard#7');
    clock.advance(ANNOUNCE_PENDING_MAX_MS);
    clock.advance(60_000);
    expect(doors, 'a minute of the player\'s look: no door').to.deep.eq([]);
    expect(warned.filter((l) => l.includes('did not come in its bound')), 'and nothing said').to.deep.eq([]);
    players = '';
    clock.advance(1_000);
    clock.advance(ANNOUNCE_PENDING_MAX_MS - 1_000);
    expect(doors, 'the game\'s own bound has not passed yet').to.deep.eq([]);
    clock.advance(1_000);
    expect(doors, 'the game\'s bound passed with no presentation: the door runs').to.deep.eq(['task:discard#7']);
    const bare = warned.find((l) => l.includes('did not come in its bound')) ?? '';
    expect(bare).to.match(/the plate's door is run$/);
    expect(causeOf(bare, 'warn')?.tier).to.eq('defect');
  });

  it('…and a presentation once the player closes their look ends it — no door, nothing said', () => {
    let players = 'the player keeps the turn review open';
    registerAnnounceDoor((key) => doors.push(key), () => players);
    noteMandatoryBeatIdentity('task:discard#7');
    clock.advance(ANNOUNCE_PENDING_MAX_MS + 5_000);
    players = '';
    markMandatoryBeatPresented('task:discard#7');
    clock.advance(ANNOUNCE_PENDING_MAX_MS * 3);
    expect(doors).to.deep.eq([]);
    expect(warned.filter((l) => l.includes('did not come in its bound'))).to.deep.eq([]);
  });

  /*
   * THE BOUND IS COUNTED ON THE GAME's CLOCK OVER THE WHOLE WINDOW — never asked at one instant (#116; CI Autopilot
   * 47042010672, browser game 185012: the pilot read the bot's turn review for 14.4 s of the 15; the review closed, a
   * feed card came, and the bound fell 1.0 s into that card's 1.5 s read beat — at THAT instant the time was nobody's,
   * so «the first presentation of draft:gen19 did not come in its bound» was filed as a defect, the plate one beat
   * away). The player's share of the window is given back to the bound; the game's own fifteen seconds run it.
   */
  it('the player\'s time for PART of the window is given back to the bound: 14 s of the review, then the game\'s — no door at 15 s, the door at 14 + 15 s', () => {
    let players = 'the player keeps the turn review open';
    registerAnnounceDoor((key) => doors.push(key), () => players);
    noteMandatoryBeatIdentity('draft:gen19');
    clock.advance(14_000);
    players = ''; // the review closes; what stands now (a feed card being read) is the game's own
    clock.advance(ANNOUNCE_PENDING_MAX_MS - 14_000);
    expect(doors, 'at the wall\'s bound the game has had one second of its own: no door').to.deep.eq([]);
    expect(warned.filter((l) => l.includes('did not come in its bound')), 'and nothing said').to.deep.eq([]);
    clock.advance(28_999 - ANNOUNCE_PENDING_MAX_MS);
    expect(doors, '14 s of the player\'s + not yet 15 s of the game\'s').to.deep.eq([]);
    clock.advance(29_000 + ANNOUNCE_LOOK_MS - 28_999);
    expect(doors, 'the game\'s own fifteen seconds passed with no presentation: the door runs (within one look)').to.deep.eq(['draft:gen19']);
    const bare = warned.find((l) => l.includes('did not come in its bound')) ?? '';
    expect(bare).to.match(/the plate's door is run$/);
    expect(causeOf(bare, 'warn')?.tier).to.eq('defect');
    clock.advance(ANNOUNCE_HARD_CEILING_MS);
    expect(doors, 'once').to.deep.eq(['draft:gen19']);
  });

  it('…the field\'s own case: the plate comes after the feed card\'s read beat — no door, nothing said, nothing left timed', () => {
    let players = 'the player keeps the turn review open';
    registerAnnounceDoor((key) => doors.push(key), () => players);
    noteMandatoryBeatIdentity('draft:gen19');
    clock.advance(14_400);
    players = '';
    clock.advance(1_500); // the feed card's read beat: the wall's bound fell 1.0 s into it
    markMandatoryBeatPresented('draft:gen19');
    clock.advance(ANNOUNCE_HARD_CEILING_MS);
    expect(doors).to.deep.eq([]);
    expect(warned.filter((l) => l.includes('did not come in its bound'))).to.deep.eq([]);
    expect(clock.pending(), 'a presentation takes back the looks and the ceiling').to.eq(0);
  });

  it('the game\'s own time ADDS UP across the player\'s looks — the bound is never restarted from the last one', () => {
    let players = '';
    registerAnnounceDoor((key) => doors.push(key), () => players);
    noteMandatoryBeatIdentity('task:discard#7');
    clock.advance(5_000); // 5 s of the game's
    players = 'a reveal waits for the player to take it';
    clock.advance(10_000); // 10 s of the player's — the wall's bound passes inside them
    expect(doors).to.deep.eq([]);
    players = '';
    clock.advance(24_999 - 15_000);
    expect(doors, '5 + not yet 10 s of the game\'s').to.deep.eq([]);
    clock.advance(25_000 + ANNOUNCE_LOOK_MS - 24_999);
    expect(doors, '5 + 10 s of the game\'s own: the door runs').to.deep.eq(['task:discard#7']);
  });

  it('control — nobody\'s time all along: the door at the wall\'s bound, exactly as before', () => {
    registerAnnounceDoor((key) => doors.push(key), () => '');
    noteMandatoryBeatIdentity('draft:gen19');
    clock.advance(ANNOUNCE_PENDING_MAX_MS - 1);
    expect(doors).to.deep.eq([]);
    clock.advance(1);
    expect(doors).to.deep.eq(['draft:gen19']);
    expect(warned.find((l) => l.includes('did not come in its bound')) ?? '').to.match(/the plate's door is run$/);
  });

  it('control — the player\'s time that never ends: the HARD CEILING runs the door, and its line says it was the ceiling', () => {
    registerAnnounceDoor((key) => doors.push(key), () => 'the player keeps the turn review open');
    noteMandatoryBeatIdentity('draft:gen19');
    clock.advance(ANNOUNCE_HARD_CEILING_MS - 1);
    expect(doors, 'the player\'s own look, however long — short of the ceiling').to.deep.eq([]);
    expect(warned.filter((l) => l.includes('did not come in its bound'))).to.deep.eq([]);
    clock.advance(1);
    expect(doors, 'the ceiling: the door runs').to.deep.eq(['draft:gen19']);
    const line = warned.find((l) => l.includes('did not come in its bound')) ?? '';
    expect(line).to.include(`at its hard ceiling — ${ANNOUNCE_HARD_CEILING_MS / 1000} s since the beat`);
    expect(line).to.include('the player keeps the turn review open');
    expect(causeOf(line, 'warn')?.tier, 'a «player\'s time» that never ended is the defect the ceiling is there to name').to.eq('defect');
    expect(causeOf(line, 'warn')?.cls).to.eq('mandatory-gate/overdue/draft:genn');
    clock.advance(ANNOUNCE_HARD_CEILING_MS);
    expect(doors, 'once').to.deep.eq(['draft:gen19']);
    expect(clock.pending(), 'nothing left timed after the door').to.eq(0);
  });

  it('the door acknowledging in place ends the wait', () => {
    registerAnnounceDoor((key) => acknowledgeMandatoryBeat(key));
    noteMandatoryBeatIdentity('task:discard#7');
    clock.advance(ANNOUNCE_PENDING_MAX_MS);
    expect(runOf('task:discard#7')).to.contain('acknowledged');
    expect(isMandatoryBeatHeld(beat('task:discard#7'))).to.eq(false);
  });

  it('a presentation in time disarms the bound — the door is never run', () => {
    noteMandatoryBeatIdentity('task:discard#7');
    clock.advance(1500);
    markMandatoryBeatPresented('task:discard#7');
    clock.advance(ANNOUNCE_PENDING_MAX_MS * 4);
    expect(doors).to.deep.eq([]);
    expect(clock.pending()).to.eq(0);
  });

  it('a late presentation is still a presentation', () => {
    noteMandatoryBeatIdentity('task:discard#7');
    clock.advance(ANNOUNCE_PENDING_MAX_MS);
    markMandatoryBeatPresented('task:discard#7');
    expect(runOf('task:discard#7')).to.contain('presented');
  });

  it('THE RUN DIES WITH ITS BEAT: a new identity ends it (its bound with it) and starts a fresh pending one', () => {
    noteMandatoryBeatIdentity('task:a#1');
    markMandatoryBeatPresented('task:a#1');
    noteMandatoryBeatIdentity('task:b#2');
    expect(runOf('task:a#1')).to.eq(undefined);
    expect(runOf('task:b#2')).to.contain('pending');
    expect(isMandatoryBeatPresented(beat('task:b#2'))).to.eq(false);
    noteMandatoryBeatIdentity(undefined);
    expect(runOf('task:b#2')).to.eq(undefined);
    expect(clock.pending(), 'no bound outlives its beat').to.eq(0);
    expect(doors).to.deep.eq([]);
  });

  it('the SAME key arising again is a new run — announced again, never silently pre-acknowledged', () => {
    noteMandatoryBeatIdentity('draft:gen3');
    acknowledgeMandatoryBeat('draft:gen3');
    noteMandatoryBeatIdentity(undefined);
    noteMandatoryBeatIdentity('draft:gen3');
    expect(runOf('draft:gen3')).to.contain('pending');
    expect(isMandatoryBeatHeld(beat('draft:gen3'))).to.eq(true);
  });

  it('a beat acknowledged BEFORE it became the current one is born open (a scene that opens the next flow itself)', () => {
    noteMandatoryBeatIdentity('task:a#1');
    acknowledgeMandatoryBeat('parliament:gen4');
    noteMandatoryBeatIdentity('parliament:gen4');
    expect(runOf('parliament:gen4')).to.contain('acknowledged');
    expect(isMandatoryBeatHeld(beat('parliament:gen4'))).to.eq(false);
    clock.advance(ANNOUNCE_PENDING_MAX_MS * 2);
    expect(doors).to.deep.eq([]);
  });

  it('the forced beacon belongs to its beat', () => {
    noteMandatoryBeatIdentity('task:a#1');
    markMandatoryBeatPresented('task:a#1');
    forceMandatoryBeacon('task:a#1');
    expect(isMandatoryBeaconForced(beat('task:a#1'))).to.eq(true);
    noteMandatoryBeatIdentity('task:b#2');
    expect(mandatoryGateState.beaconKey).to.eq('');
  });

  it('the same identity noted again changes nothing (the run keeps its clock)', () => {
    noteMandatoryBeatIdentity('task:a#1');
    clock.advance(ANNOUNCE_PENDING_MAX_MS - 10);
    noteMandatoryBeatIdentity('task:a#1');
    clock.advance(10);
    expect(doors).to.deep.eq(['task:a#1']);
  });

  it('a reset ends the run', () => {
    noteMandatoryBeatIdentity('task:a#1');
    resetMandatoryGate();
    expect(runOf('task:a#1')).to.eq(undefined);
    expect(clock.pending()).to.eq(0);
  });
});

/*
 * …AND NEVER THE PAGE's: A SPAN THE PAGE DID NOT PAINT IS NOBODY's TIME (the nightly monkey's `hidden` pass on main, run
 * 48360584475 on e4d429ab83 — `parliament-bot-chair`: the bot's sitting arrived while the page stood 16.8 s hidden and
 * 4.1 s behind another window; the plate's first presentation waited for `resource-transfer` — tokens, which fly on
 * frames — and the door ran 266 ms after the page came back: «the first presentation of parliament:gen1 did not come in
 * its bound», a beacon lit over a plate nobody had been able to see). No scene of the game moves on a page that does
 * not paint, so a look taken there books its span as the PAGE's (`BoardWaitClock.unpaintedMs`), never the game's — the
 * wait graph's own book (`waitGraph.stampOffClock`) — and runs no door. The bound stays fifteen PAINTED seconds.
 */
describe('mandatory gate · the plate\'s bound never counts a page that does not paint', () => {
  let manual: ManualFlowClock;
  let hidden = false;
  const parked: Array<() => void> = [];
  let stopWitness: () => void = () => {};
  let warn: typeof console.warn;
  let warned: Array<string>;
  let doors: Array<string>;
  let sinceLook = 0;
  const doorLines = (): Array<string> => warned.filter((line) => line.includes('did not come in its bound'));

  /** The kernel's clock in 100 ms steps; the supervisor rolls the page's standing witness once a second (`notePageLook`). */
  const step = (ms: number): void => {
    for (let left = ms; left > 0; left -= 100) {
      manual.advance(Math.min(100, left));
      sinceLook += Math.min(100, left);
      if (sinceLook >= 1_000) {
        sinceLook = 0;
        notePageLook();
      }
    }
  };
  const show = (): void => {
    hidden = false;
    for (const fn of parked.splice(0)) {
      manual.nextFrame(fn);
    }
  };

  beforeEach(() => {
    resetMandatoryGate();
    manual = createManualClock(0);
    hidden = false;
    parked.length = 0;
    sinceLook = 0;
    // A PAGE WHOSE FRAMES CAN STOP — a hidden tab, a window behind another: the clock goes on, no frame is painted.
    const page: FlowClock = {...manual, nextFrame: (fn) => (hidden ? (parked.push(fn), () => {}) : manual.nextFrame(fn))};
    setFlowClock(page);
    __resetFrameWitnessForTesting();
    stopWitness = standPagePaintWitness();
    warned = [];
    warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warned.push(String(args[0]));
    };
    doors = [];
    registerAnnounceDoor((key) => doors.push(key), () => '');
  });
  afterEach(() => {
    resetMandatoryGate();
    registerAnnounceDoor(undefined);
    stopWitness();
    __resetFrameWitnessForTesting();
    setFlowClock(undefined);
    console.warn = warn;
  });

  it('the beat arrives as the page goes away for 21 s: no door when it comes back — the door only once fifteen PAINTED seconds have passed', () => {
    noteMandatoryBeatIdentity('parliament:gen1');
    step(1_000); // the beat stands on a painted page
    hidden = true;
    step(16_800); // the page is hidden…
    step(4_100); // …then behind another window: still no frame
    expect(doors, 'past the wall\'s fifteen seconds, on a page nobody could look at: no door').to.deep.eq([]);
    expect(doorLines(), 'and nothing said').to.deep.eq([]);
    show();
    step(300);
    expect(doors, 'back in front: the presentation still has the game\'s time to come').to.deep.eq([]);
    step(10_000);
    expect(doors, 'not yet fifteen painted seconds').to.deep.eq([]);
    step(8_000);
    expect(doors, 'fifteen painted seconds with no presentation: the door runs').to.deep.eq(['parliament:gen1']);
    expect(causeOf(doorLines()[0] ?? '', 'warn')?.tier, 'a presentation that did not come on a page that painted is the defect it always was').to.eq('defect');
  });

  it('…and a presentation once the page is back ends it — no door, nothing said', () => {
    noteMandatoryBeatIdentity('parliament:gen1');
    hidden = true;
    step(20_000);
    show();
    step(1_500);
    markMandatoryBeatPresented('parliament:gen1');
    step(ANNOUNCE_HARD_CEILING_MS);
    expect(doors).to.deep.eq([]);
    expect(doorLines()).to.deep.eq([]);
  });

  it('control — a page that paints all along: the door at the wall\'s bound, exactly as before', () => {
    noteMandatoryBeatIdentity('parliament:gen1');
    step(ANNOUNCE_PENDING_MAX_MS - 100);
    expect(doors).to.deep.eq([]);
    step(ANNOUNCE_LOOK_MS + 100);
    expect(doors).to.deep.eq(['parliament:gen1']);
  });
});
