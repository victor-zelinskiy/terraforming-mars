import {expect} from 'chai';
import {gsap} from 'gsap';
import {setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {
  createTransferWaveGate, releaseLandingSlot, releaseWaveSlot, runTransferFlight, settleOpenTransferGuards, TransferFlightReport,
} from '@/client/console/resourceTransfer/resourceTransferDirector';
import {transferTouchdown} from '@/client/console/story/storyWitness';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

/*
 * AN ARC BEHIND THE WALL CLOCK PROVES IT ITSELF (CI's E2E 51873630526, 2026-12-26 — `console-board-of-directors` F at 4K: one frame of 595 ms
 * in the 2.3 s of a wave of two; the second token was in the air when its safety came due, the story's watch read the page a hair over
 * its share, and a designed catch-up was a defect). The flight knows better than a share: more wall time since it left than the
 * whole of its arc, and the arc not done. A token that was LATE TO LEAVE has no such proof.
 */
describe('a flight caught up in the air says whether the page gave it its time', () => {
  let motion: MotionClock;
  let chip: HTMLElement;
  beforeEach(() => {
    motion = installMotionClock();
    beginConsoleSession();
    chip = document.createElement('div');
    document.body.appendChild(chip);
  });
  afterEach(() => {
    gsap.globalTimeline.timeScale(1);
    settleOpenTransferGuards();
    endConsoleSession('the spec is over');
    chip.remove();
    motion.uninstall();
  });
  const FLIGHT = {from: {x: 40, y: 40}, to: {x: 400, y: 300}, index: 0, delayMs: 0, uiScale: 1, hold: false};

  it('the page gave it a tenth of its time: caught up by its safety, with the numbers', async () => {
    const handles = runTransferFlight({chip, beat: undefined}, FLIGHT);
    await motion.advance(80);
    gsap.globalTimeline.timeScale(0.1);
    await motion.drive(handles.touched, 'the safety\'s end', 20_000);
    expect(handles.report.caughtUp).to.equal('arc');
    expect(handles.report.behindTheWall).to.match(/^the page gave the flight \d+ of the \d+ ms since it left, and the whole of it is \d+ ms$/);
    expect(transferTouchdown(handles.report, false)).to.deep.include({untold: 'safety', starved: handles.report.behindTheWall});
  });

  it('THE PAGE SLEPT while the token waited for its turn (the Autopilot\'s player, game 306000 — six seconds hidden): it wakes to a flight of a frame or two and a safety that has come due — the frames nobody painted are the proof', async () => {
    let met: TransferFlightReport | undefined;
    for (let turn = 1_200; met === undefined && turn < 4_000; turn += 150) {
      const gate = createTransferWaveGate();
      const handles = runTransferFlight({chip, beat: undefined}, {...FLIGHT, wave: {gate, index: 1, staggerMs: 0}});
      await motion.advance(48);
      // (The wall goes on; a frame asked for meanwhile comes when the page paints again.)
      const parked: Array<() => void> = [];
      setFlowClock({...motion.flow, nextFrame: (fn) => {
        parked.push(fn);
        return () => {};
      }});
      gsap.globalTimeline.timeScale(0);
      await motion.advance(turn - 48);
      gsap.globalTimeline.timeScale(1);
      setFlowClock(motion.flow);
      parked.forEach((fn) => motion.flow.nextFrame(fn));
      releaseWaveSlot(gate, 0);
      releaseLandingSlot(gate, 0);
      await motion.drive(handles.touched, 'the token\'s end after the sleep', 20_000);
      met = handles.report.caughtUp === 'arc' ? handles.report : undefined;
    }
    expect(met?.caughtUp, 'met in the air').to.equal('arc');
    expect(met?.behindTheWall, 'said with the page\'s own numbers').to.match(/^the page gave the motion \d+ of \d+ ms/);
  });

  // A page of one frame a second (the crawling observer of a two-seat walk, #551 · #552): the token's birth waits for a frame too, and the safety
  // finds it still on its source. The wait's own line said «the page gave the motion 181 of 2019 ms»; the story beside it called it a defect.
  it('a token whose birth the page never painted: absorbed where it stands, with the page\'s own numbers', async () => {
    const gate = createTransferWaveGate();
    const handles = runTransferFlight({chip, beat: undefined}, {...FLIGHT, wave: {gate, index: 1, staggerMs: 0}});
    await motion.advance(48);
    releaseWaveSlot(gate, 0);
    releaseLandingSlot(gate, 0);
    // (Four seconds with no frame: the safety comes due in them, and the birth has had none of its own.)
    setFlowClock({...motion.flow, nextFrame: () => () => {}});
    motion.flow.advance(4_000);
    setFlowClock(motion.flow);
    await motion.drive(handles.touched, 'the safety\'s end', 20_000);
    expect(handles.report.caughtUp).to.equal('unflown');
    expect(handles.report.behindTheWall).to.match(/^the page gave the motion \d+ of \d+ ms/);
    expect(transferTouchdown(handles.report, false)).to.deep.include({untold: 'safety', starved: handles.report.behindTheWall});
  });

  it('THE CONTROL: a token that waited for its turn until its budget was nearly spent, on a page that paints — no proof', async () => {
    // (WHEN its turn comes is found, never written down: later and later, until the safety meets the token in the air.)
    let met: TransferFlightReport | undefined;
    for (let turn = 1_200; met === undefined && turn < 4_000; turn += 150) {
      const gate = createTransferWaveGate();
      const handles = runTransferFlight({chip, beat: undefined}, {...FLIGHT, wave: {gate, index: 1, staggerMs: 0}});
      await motion.advance(turn);
      releaseWaveSlot(gate, 0);
      releaseLandingSlot(gate, 0);
      await motion.drive(handles.touched, 'the late token\'s end', 20_000);
      met = handles.report.caughtUp === 'arc' ? handles.report : undefined;
    }
    expect(met?.caughtUp, 'met in the air').to.equal('arc');
    const handles = {report: met as TransferFlightReport};
    expect(handles.report.behindTheWall, 'the page painted: it was late to leave').to.equal(undefined);
    expect(transferTouchdown(handles.report, false)).to.not.have.property('starved');
  });
});
