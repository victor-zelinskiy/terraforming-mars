import {expect} from 'chai';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {SpaceModel} from '@/common/models/SpaceModel';
import {TileType} from '@/common/TileType';
import {
  abortTilePlacement, armTilePlacement, detectTilePlacement, endTilePlacement, isTilePlacementActive, registerTilePlacementStage,
  runTilePlacement, seedTilePlacementRewardHold, tilePlacementHolding,
} from '@/client/console/tilePlacement/consoleTilePlacement';
import {heldStock, panelRewardHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetAresGrantClaims} from '@/client/console/tilePlacement/aresAdjacencyFlights';
import {waitTable} from '@/client/console/kernel/flowScope';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * A PASS OF THE CELL'S PRINTED ICONS IS A RUN OF THE PLACEMENT (FREEZE ZERO, stage 3 — «every wait bounded and owned»).
 *
 * The landing's reward beat played the printed icons in a loop that awaited each pass bare (TR79's doubled first city
 * plays them once per multiple; a law that repeats the payout, once per multiple again). A pass that THREW rejected the
 * whole reward beat: `endTilePlacement` never reached `finish`, the placement stood `rewarding` under its blocking
 * `tile-placement` hold until the hold registry's ceiling ran its abort, and the throw reached nobody — the transport
 * calls it `void`.
 *
 * Now each pass is a run of the placement's (`task:tile-placement:printed bonus pass <n>`): its breath and its beat are
 * rows of that run, bounded; a throw is its failed end — said once — and the landing goes on to its end.
 */
function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

describe('the printed icons of a landing — each pass is a run of the placement', () => {
  let motion: MotionClock;
  const warns: Array<string> = [];
  const realWarn = console.warn;
  /** The layer's stage, as the shell registers it — the spec decides when its look throws. */
  let throwing = false;
  let unregisterStage: () => void = () => {};

  /** A greenery on a cell printed with a steel and a plant, landed and committed: the reward beat is owed. */
  async function landedGreenery(): Promise<void> {
    armTilePlacement({spaceId: '05'});
    const prev = [space('05', {bonus: [SpaceBonus.STEEL, SpaceBonus.PLANT]})];
    const next = [space('05', {bonus: [SpaceBonus.STEEL, SpaceBonus.PLANT], tileType: TileType.GREENERY, color: 'green'})];
    expect(detectTilePlacement(prev, next), 'the placement is ours').to.not.eq(undefined);
    await motion.drive(runTilePlacement(prev, next), 'the landing before the commit');
    seedTilePlacementRewardHold();
    expect(heldStock('steel'), 'the printed steel is held for its touchdown').eq(1);
  }

  beforeEach(() => {
    motion = installMotionClock();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
    throwing = false;
    unregisterStage = registerTilePlacementStage({
      els: () => {
        if (throwing) {
          throw new Error('a look at the stage that threw');
        }
        return undefined;
      },
    });
  });

  afterEach(async () => {
    throwing = false;
    abortTilePlacement();
    unregisterStage();
    resetAresGrantClaims();
    await motion.advance(100);
    motion.uninstall();
    console.warn = realWarn;
  });

  it('a pass that THROWS is its run\'s failed end, said once: the landing reaches its end and its hold falls', async () => {
    const leaked: Array<unknown> = [];
    const watch = (reason: unknown): void => void leaked.push(reason);
    process.on('unhandledRejection', watch);
    try {
      await landedGreenery();
      throwing = true; // the printed beat's first look at its stage throws
      const ended = await motion.drive(endTilePlacement().then(() => 'ended', (error: unknown) => `threw: ${String(error)}`), 'the reward beat');
      throwing = false;
      expect(ended, 'the reward beat reaches its end — a throw inside a pass never rejects the landing').eq('ended');
      expect(isTilePlacementActive(), 'the placement is over').is.false;
      expect(tilePlacementHolding(), 'its blocking hold fell with it').is.false;
      expect(panelRewardHold.active, 'what the pass held snapped to the truth at the landing\'s end').is.false;
      expect(warns.filter((line) => line.startsWith('[flow]') && line.includes('tile-placement:printed bonus pass 1') && line.includes('threw')),
        'the throw is said once, by the pass\'s run').to.have.length(1);
    } finally {
      process.off('unhandledRejection', watch);
    }
    expect(leaked.map(String), 'the throw reached the kernel — never an unhandled rejection').to.deep.eq([]);
  });

  it('a pass\'s breath and its beat are rows of ITS run, the beat bounded by a ceiling — and nothing of it outlives the landing', async () => {
    await landedGreenery();
    const ending = endTilePlacement();
    await motion.advance(16);
    const rows = waitTable().filter((row) => row.owner.startsWith('task:tile-placement:printed bonus pass 1#'));
    expect(rows.map((row) => row.family).sort(), 'the breath and the beat wait on the pass\'s own run').deep.eq(['motion', 'motion']);
    expect(rows.find((row) => row.what.includes('printed icons'))?.boundMs, 'the beat is bounded by the pass\'s ceiling').eq(motionCeilingMs(15000));
    await motion.drive(ending, 'the reward beat');
    expect(isTilePlacementActive(), 'the landing ended').is.false;
    expect(waitTable().filter((row) => row.owner.includes('tile-placement')), 'and nothing of the placement stands after it').deep.eq([]);
    expect(warns.filter((line) => line.startsWith('[flow]')), 'a healthy pass says nothing').deep.eq([]);
  });
});
