import {expect} from 'chai';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {INTERFACE_ASIDE_MAX_MS} from '@/client/console/resourceTransfer/interfaceAside';
import {clearPanelRewardHold, runResourceTransfers} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {vpTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {claimVpShares, flyVpShares, resetVpShareLedgerForTests, seedVpShares} from '@/client/console/scoreCell/vpShareLedger';
import {resetTerraformedScene, terraformedSceneState} from '@/client/console/terraformedScene/terraformedScene';
import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/*
 * A TOKEN FOR THE RAIL WAITS OUT THE PLANET'S CEREMONY (#514, the browser's game 306005): a rival finished the temperature and planted
 * beside the viewer's city; the point came with the next view, while the interface stood aside for «Mars is terraformed» at zero ink.
 */
describe('the interface stepped aside for the planet — a token that goes home to it waits', () => {
  let clock: ManualFlowClock;
  let restore: () => void;
  beforeEach(() => {
    clock = createManualClock();
    const previous = setFlowClock(clock);
    restore = () => setFlowClock(previous);
    beginConsoleSession();
  });
  afterEach(() => {
    Object.assign(terraformedSceneState, {receded: false, returning: false});
    resetTerraformedScene();
    resetVpShareLedgerForTests();
    clearPanelRewardHold();
    endConsoleSession('the spec is over');
    restore();
  });
  const settle = async () => {
    for (let i = 0; i < 6; i++) {
      await clock.advance(20);
      await Promise.resolve();
    }
  };
  const run = (extra: object = {}): {said: Array<string>} => {
    const said: Array<string> = [];
    void runResourceTransfers({specs: [vpTransferSpec(1)], source: {}, arrival: 'auto', onArrive: () => said.push('arrived'), ...extra});
    return {said};
  };

  it('sets out when the interface is back: in its fade away and in its fade home it is not', async () => {
    terraformedSceneState.receded = true;
    const {said} = run();
    await settle();
    expect(said, 'the rail is at zero ink').to.deep.equal([]);
    terraformedSceneState.returning = true;
    terraformedSceneState.receded = false;
    await settle();
    expect(said, 'it is on its way back').to.deep.equal([]);
    terraformedSceneState.returning = false;
    await settle();
    expect(said).to.deep.equal(['arrived']);
  });

  it('CONTROLS: no ceremony — it starts in the caller\'s own task; a run with a place of its own (a cell of the board) never waits', async () => {
    expect(run().said, 'nothing to wait for').to.deep.equal(['arrived']);
    terraformedSceneState.receded = true;
    expect(run({destination: {x: 10, y: 10}}).said, 'the board stands in view').to.deep.equal(['arrived']);
  });

  it('a ceremony that never gives the interface back holds nobody: bounded', async () => {
    terraformedSceneState.receded = true;
    const {said} = run();
    await clock.advance(INTERFACE_ASIDE_MAX_MS - 100);
    expect(said).to.deep.equal([]);
    await clock.advance(200);
    await settle();
    expect(said).to.deep.equal(['arrived']);
  });

  it('a point of the score is measured after it: under the ceremony the camera stands elsewhere', async () => {
    const view = (greenery: number): PlayerViewModel => {
      const vp = {
        terraformRating: 20, terraformRatingBreakdown: {base: 20, temperature: 0, oxygen: 0, oceans: 0, venus: 0, cards: 0}, milestones: 0, awards: 0, greenery,
        city: 0, escapeVelocity: 0, moonHabitats: 0, moonMines: 0, moonRoads: 0, planetaryTracks: 0, deltaProject: 0, victoryPoints: 0, total: 20 + greenery,
        detailsCards: [], detailsMilestones: [], detailsAwards: [], detailsPlanetaryTracks: [], detailsCities: [], negativeVP: 0,
      } as unknown as VictoryPointsBreakdown;
      return {id: 'p-viewer', game: {phase: 'action'}, thisPlayer: {color: 'blue', terraformRating: 20, victoryPointsBreakdown: vp}} as unknown as PlayerViewModel;
    };
    claimVpShares('host', () => true, 10);
    seedVpShares(view(0), view(1));
    terraformedSceneState.receded = true;
    let measured = 0;
    void flyVpShares('host', () => {
      measured++;
      return {x: 10, y: 10};
    });
    await settle();
    expect(measured).to.equal(0);
    terraformedSceneState.receded = false;
    await settle();
    expect(measured).to.equal(1);
  });
});
