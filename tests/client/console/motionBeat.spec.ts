/*
 * A PAUSE ON THE MOTION CLOCK SAYS WHAT IT IS (FREEZE ZERO · #166 — `session/sessionWaits.ts`).
 *
 * The ledger's one read (Habitat Science's payout, 1.4 s) was a `motionAfter`: a `timer` row the beat law cannot see,
 * so «Действия карт · Выполняется…» stood «QUIET» over a pause somebody wrote on purpose (CI's game 176004, 1,253 ms;
 * the box, 1,252 ms). A BEAT (`motionBeat`) is a DECLARED beat: a `motion` row, in flight for every door and the law. A
 * NET (`motionNet`) is a `timer` row: never in flight. GSAP's frames are given by hand, the kernel's clock is manual.
 */
import {expect} from 'chai';
import {gsap} from 'gsap';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {waitTable} from '@/client/console/kernel/flowScope';
import type {FlowScope} from '@/client/console/kernel/flowScope';
import {beginConsoleSession, consoleSessionScope, resetConsoleSession} from '@/client/console/session/consoleSession';
import {BEAT_SAFETY_MS, motionBeat, motionBeatGuarantee, motionNet, motionNetGuarantee, motionSpan} from '@/client/console/session/sessionWaits';
import {flightsInTheAir} from '@/client/console/waitGraph/flightsInTheAir';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';

describe('a pause on the motion clock says what it is (#166)', () => {
  let clock: ManualFlowClock;
  let owner: FlowScope;
  let warns: Array<string>;
  let warnWas: typeof console.warn;

  beforeEach(() => {
    clock = createManualClock(0);
    setFlowClock(clock);
    gsap.ticker.sleep();
    resetConsoleSession();
    beginConsoleSession();
    owner = consoleSessionScope().open('surface', 'motion-beat-spec');
    warns = [];
    warnWas = console.warn;
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
  });
  afterEach(() => {
    console.warn = warnWas;
    owner.end({how: 'cancelled', reason: 'the spec ends'});
    resetConsoleSession();
    gsap.ticker.wake();
    setFlowClock(undefined);
  });

  /** GSAP's time moves by `ms` (its frames given by hand); the kernel's clock does not. */
  function gsapAdvance(ms: number): void {
    gsap.globalTimeline.time(gsap.globalTimeline.time() + ms / 1000);
  }
  const rowsOf = (what: string) => waitTable().filter((row) => row.what === what);

  it('THE CLASS: a beat stands as a `motion` row while it lasts — in flight for the law — and runs from GSAP', () => {
    let ran = 0;
    motionBeat(1400, 'the ledger stands for its one read', () => ran++, owner);
    expect(rowsOf('the ledger stands for its one read').map((row) => row.family), 'a declared beat').to.deep.eq(['motion']);
    expect(flightsInTheAir(clock.now()), 'the law reads it in flight').to.include('kernel:surface:motion-beat-spec');
    gsapAdvance(1399);
    expect(ran).to.eq(0);
    gsapAdvance(2);
    expect({ran, rows: rowsOf('the ledger stands for its one read').length}, 'it ran, and its row is gone').to.deep.eq({ran: 1, rows: 0});
    expect(flightsInTheAir(clock.now())).to.not.include('kernel:surface:motion-beat-spec');
  });

  it('a NET is a `timer` row: never in flight — a door never takes a net for a beat', () => {
    let ran = 0;
    motionNet(5000, 'the walk\'s stall net', () => ran++, owner);
    expect(rowsOf('the walk\'s stall net').map((row) => row.family)).to.deep.eq(['timer']);
    expect(flightsInTheAir(clock.now()), 'nothing in flight').to.not.include('kernel:surface:motion-beat-spec');
    gsapAdvance(5001);
    expect(ran).to.eq(1);
  });

  it('a beat cancelled, or whose owner ends first, never runs, and leaves no row', () => {
    let ran = 0;
    const cancel = motionBeat(1000, 'a cancelled beat', () => ran++, owner);
    cancel();
    cancel();
    motionBeat(1000, 'a beat of a surface that leaves', () => ran++, owner);
    owner.end({how: 'cancelled', reason: 'the surface left'});
    gsapAdvance(2000);
    expect({ran, rows: rowsOf('a cancelled beat').length + rowsOf('a beat of a surface that leaves').length}).to.deep.eq({ran: 0, rows: 0});
    const late = motionBeat(10, 'a beat asked of an owner already gone', () => ran++, owner);
    gsapAdvance(20);
    late();
    expect(ran, 'an owner already gone paces nothing').to.eq(0);
  });

  it('THE BOUND names a beat GSAP never reached and lets its row go — the pacing still fires only from GSAP', () => {
    let ran = 0;
    motionBeat(1400, 'a beat on a stalled clock', () => ran++, owner);
    const bound = motionCeilingMs(1400) + BEAT_SAFETY_MS;
    clock.advance(bound - 1);
    expect(rowsOf('a beat on a stalled clock').length, 'it stands to its bound').to.eq(1);
    clock.advance(2);
    expect({rows: rowsOf('a beat on a stalled clock').length, ran}, 'past its bound: the row is let go, nothing ran early').to.deep.eq({rows: 0, ran: 0});
    expect(warns.some((line) => line.includes('[flow] bound') && line.includes('a beat on a stalled clock')), `named: ${warns.join(' | ')}`).to.eq(true);
    gsapAdvance(1401);
    expect(ran, 'GSAP got there: the pacing runs, in the motion\'s own order').to.eq(1);
  });

  it('a BEAT\'S RELEASE is a declared beat: in flight, released once — at its time from GSAP, or in the owner\'s end itself', () => {
    const released: Array<string> = [];
    motionBeatGuarantee(900, 'the pile\'s new count is read', () => released.push('read'), owner);
    expect(rowsOf('the pile\'s new count is read').map((row) => row.family), 'a declared beat').to.deep.eq(['motion']);
    expect(flightsInTheAir(clock.now())).to.include('kernel:surface:motion-beat-spec');
    gsapAdvance(901);
    expect({released, rows: rowsOf('the pile\'s new count is read').length}).to.deep.eq({released: ['read'], rows: 0});
    // The owner's end is the other way it comes due — IN the end (no GSAP seek after it slips in), exactly once.
    motionBeatGuarantee(900, 'a flare\'s flag', () => released.push('flag'), owner);
    const disarm = motionBeatGuarantee(900, 'a disarmed beat', () => released.push('disarmed'), owner);
    disarm();
    owner.end({how: 'cancelled', reason: 'the surface left'});
    expect(released, 'released in the end itself; the disarmed one never').to.deep.eq(['read', 'flag']);
    gsapAdvance(1000);
    expect(released, 'once').to.deep.eq(['read', 'flag']);
  });

  it('a NET\'S RELEASE is a `timer` row: never in flight, released at its time or at the owner\'s end', () => {
    const released: Array<string> = [];
    motionNetGuarantee(5000, 'a seat intake whose tokens never came', () => released.push('fold'), owner);
    expect(rowsOf('a seat intake whose tokens never came').map((row) => row.family)).to.deep.eq(['timer']);
    expect(flightsInTheAir(clock.now()), 'nothing in flight').to.not.include('kernel:surface:motion-beat-spec');
    owner.end({how: 'cancelled', reason: 'the game screen left'});
    gsapAdvance(5001);
    expect(released, 'at the owner\'s end, once').to.deep.eq(['fold']);
  });

  it('a span on the motion clock is a declared beat too, and resolves when its owner ends', async () => {
    let done = false;
    void motionSpan(800, owner).then(() => {
      done = true;
    });
    expect(waitTable().some((row) => row.what === '800ms of motion' && row.family === 'motion'), 'a span is a beat').to.eq(true);
    gsapAdvance(801);
    await Promise.resolve();
    expect(done).to.eq(true);
    let early = false;
    void motionSpan(800, owner).then(() => {
      early = true;
    });
    owner.end({how: 'cancelled', reason: 'the surface left'});
    await Promise.resolve();
    await Promise.resolve();
    expect(early, 'the owner\'s end is the other way a span comes due').to.eq(true);
  });
});
