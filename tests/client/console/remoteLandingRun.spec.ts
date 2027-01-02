import {expect} from 'chai';
import {ref} from 'vue';
import {SpaceModel} from '@/common/models/SpaceModel';
import {SpaceId} from '@/common/Types';
import {TileType} from '@/common/TileType';
import {
  abortRemotePlacements, isRemotePlacementActive, registerBoardCoveredByLook, REMOTE_TILE_VP_OWNER, remoteLandingOwed, remotePlacementState, stageRemotePlacements,
} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {clearRemoteRevealHolds, isRemoteRevealHeld} from '@/client/console/tilePlacement/remoteRevealHold';
import {cubePhase} from '@/client/components/board/cubeDropState';
import {registerPlayerAskedProbe} from '@/client/console/boardBeatPark';
import {registerRemoteBoardWaitKeeper} from '@/client/console/tilePlacement/remoteBoardWaitKeeper';
import {registerBoardGeometryProbe, resetBoardSpaceGeometry} from '@/client/console/boardSpaceGeometry';
import {enterWorkspace, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {seedVpShares, vpSharesHeldBy} from '@/client/console/scoreCell/vpShareLedger';
import {CardAdjacencyPayoutModel} from '@/common/models/CardAdjacencyPayoutModel';
import {CardName} from '@/common/cards/CardName';
import {CardResource} from '@/common/CardResource';
import {resetCityPayoutClaims} from '@/client/console/tilePlacement/cityDataPayoutModel';
import {heldVictoryPoints, panelRewardHold, registerPlayersScreenProbe} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {deckDrawState} from '@/client/console/deckDraw/consoleDeckDraw';
import {waitTable} from '@/client/console/kernel/flowScope';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * A LANDING OF ANOTHER SEAT's TILE IS A RUN OF THE REMOTE STAGE (FREEZE ZERO, stage 3 — «every wait bounded and owned»).
 *
 * The stage drained its queue in a loop that awaited each landing bare: a landing that THREW broke out of the loop, the
 * drain's `finally` ended the stage's run — and with it its safety — and every landing still queued behind it stood: its
 * tile held off the board, `queued` up, so the placement admission's `remote-landing` block held the viewer's next grid
 * and the blocking `tile-placement-remote` hold stood over every prompt surface, until the hold registry's ceiling ran
 * the stage's own abort. And the throw reached nobody: an unhandled rejection.
 *
 * …and a landing's laps renewed its own bound. A cover that came and went while the landing waited for a calm board sent
 * it back to the watchable-board wait; every busy look there RE-ARMED the stage's safety and started a new board clock,
 * and the next calm wait had a whole ceiling again — a board the game's scenes kept covering and uncovering kept the
 * landing (and the block it raises) for ever.
 *
 * Now each landing is a run of the stage (`task:tile-placement-remote:landing <space>`): its waits are rows of that run,
 * a throw is its failed end — said once — and the queue goes on; and the landing carries ONE safety, spent by every
 * moment it does not wait on purpose for a covered board, never renewed by a lap.
 */
function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

describe('the remote stage — each landing is a run of it, bounded by ONE safety', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(60_000);
  let motion: MotionClock;
  const warns: Array<string> = [];
  const realWarn = console.warn;
  /** The section's calm verdict — reactive, as the real one is; the spec holds it. */
  const calm = ref(true);
  let unregisterGeometry: () => void = () => {};

  beforeEach(() => {
    resetWorkspaceStack();
    motion = installMotionClock();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
    calm.value = true;
    unregisterGeometry = registerBoardGeometryProbe(() => calm.value);
  });

  afterEach(async () => {
    registerBoardCoveredByLook(undefined);
    deckDrawState.active = false;
    unregisterGeometry();
    abortRemotePlacements();
    clearRemoteRevealHolds();
    resetBoardSpaceGeometry();
    await motion.advance(100);
    motion.uninstall();
    console.warn = realWarn;
  });

  it('a landing that THROWS is its run\'s failed end, said once: the queue goes on, its tile and cube show, the block falls', async () => {
    const leaked: Array<unknown> = [];
    const watch = (reason: unknown): void => void leaked.push(reason);
    process.on('unhandledRejection', watch);
    try {
      // The board's cover is asked of a probe the shell registers; its FIRST answer throws (the first landing's look).
      let looks = 0;
      registerBoardCoveredByLook(() => {
        looks++;
        if (looks === 1) {
          throw new Error('a look at the board that threw');
        }
        return false;
      });
      stageRemotePlacements([space('61'), space('62')], [
        space('61', {tileType: TileType.CITY, color: 'blue'}),
        space('62', {tileType: TileType.GREENERY, color: 'blue'}),
      ], {gamePhase: 'action'});
      expect(remotePlacementState.queued, 'both landings queued').eq(2);

      await motion.until(() => !isRemoteRevealHeld('62') && !remotePlacementState.draining, 'the landing behind the one that threw lands', 4000);
      expect(remotePlacementState.queued, 'the queue drained').eq(0);
      expect(remoteLandingOwed(), 'nothing is owed: the viewer\'s grid is not held behind a landing that will never come').is.false;
      expect(isRemotePlacementActive(), 'no blocking hold stands').is.false;
      expect(isRemoteRevealHeld('61'), 'the failed landing\'s tile shows').is.false;
      expect(cubePhase('61' as SpaceId), 'its cube is set down with it').eq('rest');
      expect(warns.filter((line) => line.startsWith('[flow]') && line.includes('tile-placement-remote:landing 61') && line.includes('threw')),
        'the throw is said once, by the landing\'s run').to.have.length(1);
    } finally {
      process.off('unhandledRejection', watch);
    }
    expect(leaked.map(String), 'the throw reached the kernel — never an unhandled rejection').to.deep.eq([]);
  });

  it('a cover that comes and goes, lap after lap, never renews the landing\'s safety: the stage ends it, every tile and cube shown', async () => {
    calm.value = false; // the board's coordinate space never comes to rest between two covers
    stageRemotePlacements([space('71'), space('72')], [
      space('71', {tileType: TileType.CITY, color: 'blue'}),
      space('72', {tileType: TileType.CITY, color: 'blue'}),
    ], {gamePhase: 'action'});
    await motion.until(() => remotePlacementState.awaitingGeometry, 'the first landing waits for a calm board');

    // The game's own scene (the deck dealing) covers the board for a moment, then lets it go — again and again.
    let laps = 0;
    while (remotePlacementState.queued > 0 && motion.now() < 90_000) {
      await motion.advance(1000);
      if (remotePlacementState.queued === 0) {
        break;
      }
      deckDrawState.active = true;
      await motion.until(() => remotePlacementState.waitingForBoard || remotePlacementState.queued === 0, 'the landing parks for the covered board', 2000);
      await motion.advance(200);
      deckDrawState.active = false;
      await motion.until(() => remotePlacementState.awaitingGeometry || remotePlacementState.queued === 0, 'the landing waits for a calm board again', 2000);
      laps++;
    }
    expect(laps, 'the cover came and went many times').to.be.at.least(8);
    expect(remotePlacementState.queued, `ended by the stage's safety after ${laps} laps (${motion.now()} ms) — never kept for ever`).eq(0);
    expect(motion.now(), 'inside the landing\'s ONE safety plus the time it waited on purpose for the covered board').to.be.below(30_000);
    expect(['71', '72'].every((id) => !isRemoteRevealHeld(id)), 'every tile shown').is.true;
    expect(['71', '72'].map((id) => cubePhase(id as SpaceId)), 'every cube set down').deep.eq(['rest', 'rest']);
    expect(remoteLandingOwed(), 'the block falls with it').is.false;
  });

  /*
   * THE TILE WAITS FOR THE BOARD, ITS POINTS DO NOT (the pilot's game 600304, 2026-12-27: 26 points over an applied 27, fourteen seconds and
   * on, the viewer in their hand). The landing waits behind a screen of the player's own for as long as they like, and the point it brings
   * was held with it, up to the ledger's twenty seconds: the rail stands beside that very screen (`boardStoryStage`, law 3).
   */
  it('behind the player\'s own screen the points of a tile go to the rail after a glance; the tile itself waits', async () => {
    const seat = (tiles: number) => ({id: 'p-viewer', game: {phase: 'action', gameAge: tiles}, thisPlayer: {color: 'red', terraformRating: 20, tableau: [],
      victoryPointsBreakdown: {terraformRating: 20, milestones: 0, awards: 0, greenery: tiles, city: 0, escapeVelocity: 0, moonHabitats: 0, moonMines: 0, moonRoads: 0, planetaryTracks: 0,
        victoryPoints: 0, total: 20 + tiles, detailsCards: [], detailsMilestones: [], detailsAwards: [], detailsPlanetaryTracks: [], negativeVP: 0}}}) as unknown as PlayerViewModel;
    enterWorkspace('hand');
    stageRemotePlacements([space('91')], [space('91', {tileType: TileType.GREENERY, color: 'blue'})], {gamePhase: 'action'});
    seedVpShares(seat(0), seat(1));
    expect(vpSharesHeldBy(REMOTE_TILE_VP_OWNER).length, 'the premise: the point is held for the tile').eq(1);
    await motion.until(() => remotePlacementState.waitingForBoard, 'the landing waits behind the hand');
    await motion.advance(1_000);
    expect(heldVictoryPoints(), 'a glance keeps the story').eq(1);
    await motion.advance(2_500);
    expect({held: heldVictoryPoints(), tile: isRemoteRevealHeld('91'), queued: remotePlacementState.queued}).deep.eq({held: 0, tile: true, queued: 1});
    // …and what comes for it later, under the same screen, waits no longer than that either.
    seedVpShares(seat(1), seat(2));
    await motion.advance(3_000);
    expect(heldVictoryPoints()).eq(0);
  });

  /* #570, the pilot's game 355010: a sitting has promised the landing its step aside, and stands behind its plate — the player is in «Колонии», beside the rail. */
  it('…and a sitting\'s promise does not keep them while the player stands in a screen of their own', async () => {
    const seat = (tiles: number) => ({id: 'p-viewer', game: {phase: 'action', gameAge: tiles}, thisPlayer: {color: 'red', terraformRating: 20, tableau: [],
      victoryPointsBreakdown: {terraformRating: 20, milestones: 0, awards: 0, greenery: tiles, city: 0, escapeVelocity: 0, moonHabitats: 0, moonMines: 0, moonRoads: 0, planetaryTracks: 0,
        victoryPoints: 0, total: 20 + tiles, detailsCards: [], detailsMilestones: [], detailsAwards: [], detailsPlanetaryTracks: [], negativeVP: 0}}}) as unknown as PlayerViewModel;
    const own = ref<string | undefined>(undefined);
    registerRemoteBoardWaitKeeper(() => true);
    registerPlayersScreenProbe(() => own.value);
    try {
      enterWorkspace('colonies');
      stageRemotePlacements([space('92')], [space('92', {tileType: TileType.GREENERY, color: 'blue'})], {gamePhase: 'action'});
      seedVpShares(seat(0), seat(1));
      await motion.until(() => remotePlacementState.waitingForBoard, 'the landing waits');
      await motion.advance(4_000);
      expect(heldVictoryPoints(), 'the sitting itself on stage: its walk tells the tile').eq(1);
      own.value = 'colonies browse';
      await motion.advance(3_500);
      expect({held: heldVictoryPoints(), tile: isRemoteRevealHeld('92')}).deep.eq({held: 0, tile: true});
    } finally {
      registerPlayersScreenProbe(undefined);
      registerRemoteBoardWaitKeeper(undefined);
    }
  });

  /*
   * WHAT A WAITING LANDING PAYS THE VIEWER GOES TO THE RAIL AT ONCE — EVERY LANDING'S IN THE QUEUE, not the first one's alone (the pilot's
   * game 351000, 2026-12-28: 28 M€ over an applied 29 for as long as the hand was read, two landings waiting behind it; the first had let
   * its own income go, the second kept its own until its turn).
   */
  it('behind the player\'s own screen no landing of the queue keeps a row of the rail — nor one that joins it there', async () => {
    const pays = (seq: number, spaceId: string) => ({seq, cause: 'tile-placed', color: 'blue', spaceId: spaceId as SpaceId, neighbours: [{spaceId: spaceId as SpaceId, units: 1}],
      target: CardName.PETS, resource: CardResource.ANIMAL, amount: 1, before: 1}) as CardAdjacencyPayoutModel;
    const city = (id: string) => space(id, {tileType: TileType.CITY, color: 'red'});
    const held = () => panelRewardHold.cardRes.animal ?? 0;
    resetCityPayoutClaims();
    enterWorkspace('hand');
    stageRemotePlacements([space('93'), space('94')], [city('93'), city('94')],
      {gamePhase: 'action', viewerColor: 'blue', cardPayouts: [pays(961, '93'), pays(962, '94')], prevCardPayouts: []});
    await motion.until(() => remotePlacementState.waitingForBoard, 'the first landing waits behind the hand');
    await motion.advance(300);
    expect({held: held(), queued: remotePlacementState.queued}).deep.eq({held: 0, queued: 2});
    stageRemotePlacements([city('93'), city('94'), space('95')], [city('93'), city('94'), city('95')],
      {gamePhase: 'action', viewerColor: 'blue', cardPayouts: [pays(963, '95')], prevCardPayouts: []});
    await motion.advance(300);
    expect({held: held(), queued: remotePlacementState.queued}, 'one that came to the same screen').deep.eq({held: 0, queued: 3});
  });

  /*
   * …AND A SITTING THAT KEEPS THE LANDING'S WAIT KEEPS NO POINT FROM A PLAYER WHO IS ASKED. While the walk is walked the point waits for the
   * walk's own trip to the board; once the game asks, the rail is what the player chooses by (`boardStoryStage`, law 3).
   */
  it('a sitting that will step aside for the landing keeps its points too — until the game asks the player something', async () => {
    const seat = (tiles: number) => ({id: 'p-viewer', game: {phase: 'action', gameAge: tiles}, thisPlayer: {color: 'red', terraformRating: 20, tableau: [],
      victoryPointsBreakdown: {terraformRating: 20, milestones: 0, awards: 0, greenery: tiles, city: 0, escapeVelocity: 0, moonHabitats: 0, moonMines: 0, moonRoads: 0, planetaryTracks: 0,
        victoryPoints: 0, total: 20 + tiles, detailsCards: [], detailsMilestones: [], detailsAwards: [], detailsPlanetaryTracks: [], negativeVP: 0}}}) as unknown as PlayerViewModel;
    const asked = ref(false);
    registerPlayerAskedProbe(() => asked.value);
    registerRemoteBoardWaitKeeper(() => true);
    try {
      enterWorkspace('parliament');
      stageRemotePlacements([space('92')], [space('92', {tileType: TileType.GREENERY, color: 'blue'})], {gamePhase: 'action'});
      seedVpShares(seat(0), seat(1));
      await motion.until(() => remotePlacementState.waitingForBoard, 'the landing waits behind the sitting');
      await motion.advance(6_000);
      expect(heldVictoryPoints(), 'the walk is walked: the point is its story\'s').eq(1);
      asked.value = true;
      await motion.advance(3_000);
      expect({held: heldVictoryPoints(), tile: isRemoteRevealHeld('92'), queued: remotePlacementState.queued}).deep.eq({held: 0, tile: true, queued: 1});
    } finally {
      registerPlayerAskedProbe(undefined);
      registerRemoteBoardWaitKeeper(undefined);
    }
  });

  it('the landing\'s waits are rows of ITS run, under the stage\'s — and the stage keeps no safety timer of its own', async () => {
    calm.value = false;
    stageRemotePlacements([space('81')], [space('81', {tileType: TileType.GREENERY, color: 'blue'})], {gamePhase: 'action'});
    await motion.until(() => remotePlacementState.awaitingGeometry, 'the landing waits for a calm board');
    const rows = waitTable();
    expect(rows.filter((row) => row.owner.startsWith('task:tile-placement-remote:landing 81#') && row.family === 'condition').length,
      'the wait for a calm board is a row of the landing\'s run').eq(1);
    expect(rows.filter((row) => row.owner.startsWith('task:tile-placement-remote:landing 81#') && row.family === 'motion').map((row) => (row.boundMs ?? 0) > 0),
      '…bounded by what is left of the landing\'s safety').deep.eq([true]);
    expect(rows.filter((row) => row.owner.startsWith('scene:tile-placement-remote#') && row.family === 'timer'),
      'no timer of the stage stands beside it').deep.eq([]);
    calm.value = true;
    await motion.until(() => remotePlacementState.queued === 0 && !remotePlacementState.draining, 'the landing lands on the calm edge');
    expect(waitTable().filter((row) => row.owner.includes('tile-placement-remote')), 'and nothing of the stage stands after it').deep.eq([]);
  });
});
