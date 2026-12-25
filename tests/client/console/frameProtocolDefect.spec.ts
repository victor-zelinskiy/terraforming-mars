import {expect} from 'chai';
import {causeOf} from '@/common/diagnostics/cause';
import {FRAME_PROTOCOL} from '@/client/console/consoleWorkspaceFrame';
import {enterWorkspace, resetWorkspaceStack, setWorkspaceFramePhase, workspaceFramePhase} from '@/client/console/consoleWorkspaceStack';

/*
 * THE FRAME'S PROTOCOL IS PRESCRIPTIVE (FREEZE ZERO, stage 9; 2026-12-25). A phase moved where no row of `FRAME_PROTOCOL`
 * sends it was a line for the trail; sixteen passes in a row made not one, so one that comes is a flow going the wrong way:
 * a DEFECT, of a class that names the workspace and the move.
 */
describe('a workspace that moves off its frame\'s protocol is a defect, by name', () => {
  const warn = console.warn;
  let said: Array<string>;
  beforeEach(() => {
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    resetWorkspaceStack();
  });
  afterEach(() => {
    resetWorkspaceStack();
    console.warn = warn;
  });
  const offProtocol = () => said.filter((line) => line.includes('off the frame\'s protocol'));

  it('«verdict → configure» (the Parliament, 2026-11-28) — made all the same, and filed as a defect', () => {
    expect(FRAME_PROTOCOL.verdict, 'the move is on no row').to.not.include('configure');
    enterWorkspace('parliament');
    setWorkspaceFramePhase('parliament', 'verdict');
    expect(offProtocol(), 'browse → verdict is a row').to.deep.eq([]);
    setWorkspaceFramePhase('parliament', 'configure');
    expect(workspaceFramePhase('parliament'), 'the record\'s one writer never refuses').to.eq('configure');
    expect(offProtocol()).to.have.length(1);
    expect(causeOf(offProtocol()[0], 'warn')).to.deep.include({cls: 'workspace/off-protocol/parliament/verdict/configure', tier: 'defect'});
  });

  it('every move the protocol lists is made in silence', () => {
    // (A frame enters in `browse`; every other phase is reached by the protocol's own moves.)
    const roads: Record<keyof typeof FRAME_PROTOCOL, ReadonlyArray<keyof typeof FRAME_PROTOCOL>> = {
      browse: [], configure: ['configure'], executing: ['executing'], committed: ['committed'], verdict: ['verdict'],
      completing: ['executing', 'completing'],
    };
    for (const [from, road] of Object.entries(roads)) {
      for (const to of FRAME_PROTOCOL[from as keyof typeof FRAME_PROTOCOL]) {
        resetWorkspaceStack();
        enterWorkspace('parliament');
        for (const phase of [...road, to]) {
          setWorkspaceFramePhase('parliament', phase);
        }
      }
    }
    expect(offProtocol()).to.deep.eq([]);
  });
});
