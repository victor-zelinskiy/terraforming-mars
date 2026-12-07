import {expect} from 'chai';
import {SpaceModel} from '@/common/models/SpaceModel';
import {registerBoardCoveredByLook} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {
  abortRemoteNomadMoves, isRemoteNomadMoveActive, nomadCellHidden, nomadGhostAt, nomadMoveState, stageRemoteNomadMove,
} from '@/client/console/nomads/consoleNomadMove';
import {enterWorkspace, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {waitTable} from '@/client/console/kernel/flowScope';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * A REMOTE NOMAD HOP IS A RUN OF THE REMOTE LEG (FREEZE ZERO, stage 3 — «every wait bounded and owned»).
 *
 * The leg drained its queue in a loop that awaited each hop bare: a hop that THREW broke out of the loop, the drain's
 * `finally` ended the leg's run — and with it its safety — and every hop still queued behind it stood: its camp hidden
 * on the cell it moved to, the ghost on the one it left, `remoteQueued` up, so the blocking `nomad-move-remote` hold
 * stood over every prompt surface until the hold registry's ceiling ran the leg's own abort. And the throw reached
 * nobody: an unhandled rejection.
 *
 * Now each hop is a run of the leg (`task:nomad-move-remote:hop <from>→<to>`): its waits are rows of that run, a throw is
 * its failed end — said once — and the queue goes on; the hop's carry is a wait of its run bounded by the leg's safety.
 */
function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

describe('the remote nomad leg — each hop is a run of it', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  let motion: MotionClock;
  const warns: Array<string> = [];
  const realWarn = console.warn;

  beforeEach(() => {
    resetWorkspaceStack();
    motion = installMotionClock();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
  });

  afterEach(async () => {
    registerBoardCoveredByLook(undefined);
    resetWorkspaceStack();
    abortRemoteNomadMoves();
    await motion.advance(100);
    motion.uninstall();
    console.warn = realWarn;
  });

  it('a hop that THROWS is its run\'s failed end, said once: the hop behind it is still carried, nothing stays hidden', async () => {
    const leaked: Array<unknown> = [];
    const watch = (reason: unknown): void => void leaked.push(reason);
    process.on('unhandledRejection', watch);
    try {
      // The board's cover is asked of a probe the shell registers; its FIRST answer throws (the first hop's look).
      let looks = 0;
      registerBoardCoveredByLook(() => {
        looks++;
        if (looks === 1) {
          throw new Error('a look at the board that threw');
        }
        return false;
      });
      stageRemoteNomadMove([space('61', {nomads: true}), space('62')], [space('61'), space('62', {nomads: true})]);
      stageRemoteNomadMove([space('63', {nomads: true}), space('64')], [space('63'), space('64', {nomads: true})]);

      await motion.until(() => nomadMoveState.remoteQueued === 0, 'the hop behind the one that threw is carried', 4000);
      expect(nomadCellHidden('62') || nomadCellHidden('64'), 'no camp stays hidden on the cell it moved to').is.false;
      expect(nomadGhostAt('61') || nomadGhostAt('63'), 'no ghost stays on the cell it left').is.false;
      expect(isRemoteNomadMoveActive(), 'no blocking hold stands').is.false;
      expect(warns.filter((line) => line.startsWith('[flow]') && line.includes('nomad-move-remote:hop 61→62') && line.includes('threw')),
        'the throw is said once, by the hop\'s run').to.have.length(1);
    } finally {
      process.off('unhandledRejection', watch);
    }
    expect(leaked.map(String), 'the throw reached the kernel — never an unhandled rejection').to.deep.eq([]);
  });

  it('the hop\'s waits are rows of ITS run, under the leg\'s — and the leg keeps no safety timer of its own', async () => {
    enterWorkspace('card-actions');
    stageRemoteNomadMove([space('71', {nomads: true}), space('72')], [space('71'), space('72', {nomads: true})]);
    await motion.until(() => nomadMoveState.remoteWaiting, 'the hop parks behind the workspace');
    const rows = waitTable();
    expect(rows.filter((row) => row.owner.startsWith('task:nomad-move-remote:hop 71→72#') && row.family === 'condition').length,
      'the look at the covered board is a row of the hop\'s run').eq(1);
    expect(rows.filter((row) => row.owner.startsWith('scene:nomad-move-remote#') && row.family === 'timer'),
      'no timer of the leg stands beside it').deep.eq([]);
    resetWorkspaceStack();
    await motion.until(() => nomadMoveState.remoteQueued === 0 && !nomadCellHidden('72'), 'the board back: the hop resolves');
    expect(waitTable().filter((row) => row.owner.includes('nomad-move-remote')), 'and nothing of the leg stands after it').deep.eq([]);
  });
});
