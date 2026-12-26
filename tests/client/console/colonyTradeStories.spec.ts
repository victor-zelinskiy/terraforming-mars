import {expect} from 'chai';
import {ColonyName} from '@/common/colonies/ColonyName';
import {unbalanced} from '@/common/diagnostics/stories';
import {causeOf} from '@/common/diagnostics/cause';
import {
  colonyTradeState, finishColonyTrackWave, requestColonyTrackWave, resetColonyTrade, trackGlideNotShown, tradeCoversNotFlown, TrackWaveEnd,
} from '@/client/console/colonyTrade/consoleColonyTrade';
import {workspaceStackState} from '@/client/console/consoleWorkspaceStack';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {setStoryWorld, storyBookSnapshot} from '@/client/console/story/storyBook';

/*
 * WHAT OF A TRADE WAS NOT SHOWN IS SAID IN EVERY BUILD (FREEZE ZERO, stage 8, slice 1b). The trade's journal (`tradeLog`)
 * is a trace behind a build flag, and five of its lines were no trace: «cover scene degraded», «track glide skipped»,
 * «track wave skipped», «promised cards never arrived», «transaction ceiling». The box, CI's games and the field heard
 * none of them. Each is a story now — ended once, a defect on a painted page, `planned` only by the book's own proof.
 */
const MOVES = [{colony: ColonyName.LUNA, before: 1, after: 2}, {colony: ColonyName.TRITON, before: 2, after: 3}];

describe('the colony trade tells its stories to the book (stage 8)', () => {
  let restore: () => void;
  let warn: typeof console.warn;
  let said: Array<string>;
  beforeEach(() => {
    const previous = setFlowClock(createManualClock());
    restore = () => setFlowClock(previous);
    beginConsoleSession();
    setStoryWorld({layout: true});
    warn = console.warn;
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    resetColonyTrade();
    colonyTradeState.colonyName = ColonyName.LUNA;
  });
  afterEach(() => {
    finishColonyTrackWave('session');
    resetColonyTrade();
    colonyTradeState.colonyName = '';
    colonyTradeState.reducedMotion = false;
    workspaceStackState.parked = [];
    console.warn = warn;
    endConsoleSession('the spec is over');
    restore();
  });
  const lines = () => said.filter((line) => line.startsWith('[story]'));
  const untold = (id: string) => storyBookSnapshot().tally[id]?.untold;

  it('covers that could not fly, a marker that could not walk: a defect each, in the class\'s own words', () => {
    tradeCoversNotFlown('no-source', 'no cell or tile of the colony is on screen to lift off');
    trackGlideNotShown('no standing visible track');
    expect(lines()).to.have.length(2);
    expect(causeOf(lines()[0], 'warn')).to.deep.include({cls: 'story/untold/card:colony-cover/no-source', tier: 'defect'});
    expect(causeOf(lines()[1], 'warn')).to.deep.include({cls: 'story/untold/scale:colony-track-glide/not-measured', tier: 'defect'});
    expect(unbalanced(storyBookSnapshot().tally, storyBookSnapshot().open)).to.deep.eq([]);
  });

  it('reduced motion owes no flight: nothing is said; nor of what the player folded away themselves', () => {
    colonyTradeState.reducedMotion = true;
    tradeCoversNotFlown('no-destination', 'x');
    trackGlideNotShown('x');
    expect(lines()).to.deep.eq([]);
    colonyTradeState.reducedMotion = false;
    workspaceStackState.parked = [{kind: 'colonies'}] as unknown as typeof workspaceStackState.parked;
    trackGlideNotShown('no standing visible track');
    expect(lines()).to.deep.eq([]);
    expect(storyBookSnapshot().tally['scale:colony-track-glide']?.cut).to.eq(1);
  });

  it('a wave is one promise, and each of its ends has one word', () => {
    const table: Array<[TrackWaveEnd, Record<string, number>]> = [
      ['no standing table', {'not-measured@painted': 2}],
      ['no markers', {'not-measured@painted': 2}],
      ['abort', {'host-gone@painted': 1}],
      ['net', {'ceiling@painted': 1}],
    ];
    const seen: Record<string, number> = {};
    for (const [why] of table) {
      void requestColonyTrackWave(MOVES, {reduced: false});
      finishColonyTrackWave(why);
    }
    for (const [, columns] of table) {
      Object.assign(seen, columns);
    }
    expect(untold('scale:colony-track-wave')).to.deep.eq(seen);
    void requestColonyTrackWave(MOVES, {reduced: false});
    void requestColonyTrackWave(MOVES, {reduced: false}); // …asked for over the one on stage
    finishColonyTrackWave('landed');
    expect(untold('scale:colony-track-wave')).to.deep.include({'superseded@painted': 1});
    expect(storyBookSnapshot().tally['scale:colony-track-wave']?.told).to.deep.eq({edge: 1});
    expect(unbalanced(storyBookSnapshot().tally, storyBookSnapshot().open), 'nothing is left open, nothing ended twice').to.deep.eq([]);
    expect(said.filter((line) => line.startsWith('[invariant]'))).to.deep.eq([]);
  });

  it('the short form of a wave (reduced motion, the performance mode) promises no walk', () => {
    void requestColonyTrackWave(MOVES, {reduced: true});
    finishColonyTrackWave('no standing table');
    expect(storyBookSnapshot().tally['scale:colony-track-wave']).to.eq(undefined);
    expect(lines()).to.deep.eq([]);
  });
});
