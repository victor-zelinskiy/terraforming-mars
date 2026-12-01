import {expect} from 'chai';
import {openFlowRoot, resetFlowKernel} from '../../src/client/console/kernel/flowScope';
import {beginStepLeave} from '../../src/client/console/stepLeave';
import {resetBeatStall, surfacePhaseOf, transientSurfaceBeats} from '../../src/client/console/workspaceBeatStall';

/*
 * A STEP's LEAVE, REPORTED (`stepLeave.ts`): it stands from the first part's start to the last one's end, never past its
 * owner — and it is seen by the guard that names a beat which never ends.
 */
describe('a step on its leave says so, and only while it is on it', () => {
  beforeEach(() => {
    resetFlowKernel();
    resetBeatStall();
  });
  afterEach(() => {
    resetBeatStall();
    resetFlowKernel();
  });

  it('reports `completing` to its end, and nothing after it', () => {
    const owner = openFlowRoot('test', 'colonies');
    expect(surfacePhaseOf('colonies')).to.eq(undefined);
    const end = beginStepLeave('colonies', owner);
    expect(surfacePhaseOf('colonies')).to.eq('completing');
    expect(transientSurfaceBeats(), 'the stall guard judges it').to.deep.eq([['colonies', 'completing']]);
    end();
    expect(surfacePhaseOf('colonies'), 'the frame\'s own record is the truth again').to.eq(undefined);
    end();
    expect(surfacePhaseOf('colonies'), 'an end is said once').to.eq(undefined);
  });

  it('two parts of one leave hand over in one stretch: the report never drops between them', () => {
    const owner = openFlowRoot('test', 'colonies');
    const landing = beginStepLeave('colonies', owner);
    const dwell = beginStepLeave('colonies', owner);
    landing();
    expect(surfacePhaseOf('colonies'), 'the dwell goes on with it').to.eq('completing');
    landing();
    expect(surfacePhaseOf('colonies'), 'a second end of the first part takes nothing from the second').to.eq('completing');
    dwell();
    expect(surfacePhaseOf('colonies')).to.eq(undefined);
  });

  it('never outlives its owner, and is never begun under one that is gone', () => {
    const owner = openFlowRoot('test', 'colonies');
    const end = beginStepLeave('colonies', owner);
    owner.end();
    expect(surfacePhaseOf('colonies')).to.eq(undefined);
    end();
    const gone = openFlowRoot('test', 'colonies');
    gone.end();
    beginStepLeave('colonies', gone);
    expect(surfacePhaseOf('colonies')).to.eq(undefined);
    // …and neither takes anything from a leave of another owner.
    const other = openFlowRoot('test', 'colonies');
    beginStepLeave('colonies', other);
    end();
    expect(surfacePhaseOf('colonies')).to.eq('completing');
  });

  it('each step leaves by itself', () => {
    const owner = openFlowRoot('test', 'x');
    const colonies = beginStepLeave('colonies', owner);
    const hand = beginStepLeave('hand', owner);
    colonies();
    expect([surfacePhaseOf('colonies'), surfacePhaseOf('hand')]).to.deep.eq([undefined, 'completing']);
    hand();
    expect(transientSurfaceBeats()).to.deep.eq([]);
  });
});
