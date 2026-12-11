import {expect} from 'chai';
import {ref, watch} from 'vue';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {SpaceModel} from '@/common/models/SpaceModel';
import {SpaceId} from '@/common/Types';
import {OceanAdjacencyBonusModel} from '@/common/models/OceanAdjacencyBonusModel';
import {PlacementLawPayoutModel} from '@/common/models/PlacementLawPayoutModel';
import {TileType} from '@/common/TileType';
import {
  armTilePlacement,
  detectTilePlacement,
  runTilePlacement,
  endTilePlacement,
  abortTilePlacement,
  isTilePlacementActive,
  tilePlacementHolding,
  tilePlacementRewardsSettling,
  tilePlacementState,
  seedTilePlacementRewardHold,
  tileRewardTransferPace,
  settledHexRectForTest,
} from '@/client/console/tilePlacement/consoleTilePlacement';
import {bumpBoardSpaceEpoch, registerBoardGeometryProbe, resetBoardSpaceGeometry} from '@/client/console/boardSpaceGeometry';
import {panelRewardHold, heldStock} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {TRANSFER_CONCURRENT_PACE} from '@/client/console/resourceTransfer/resourceTransferModel';
import {armBoardCardBonus, resetBoardCardBonus} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {AresAdjacencyGrantModel} from '@/common/models/AresAdjacencyGrantModel';
import {Resource} from '@/common/Resource';
import {resetAresGrantClaims} from '@/client/console/tilePlacement/aresAdjacencyFlights';
import {placementRenderState} from '@/client/components/board/placementRenderState';
import {cubePhase} from '@/client/components/board/cubeDropState';
import {beginStackLoad, clearStackScene, stackSceneState} from '@/client/console/tilePlacement/cityStackScene';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

/**
 * A measurable board cell — JSDOM reports every rect as 0x0, so the scene's
 * geometry guards degrade unless the rects are stubbed. Returns a teardown.
 * The printed icons are mounted from the start: on the real board they appear
 * the frame the cell is blanked, and what this fixture exercises is that the
 * departure captures them AFTER opening that window, never before.
 */
function boardCell(id: string, opts: {bonusIcons?: number} = {}): () => void {
  const cell = document.createElement('div');
  cell.className = 'board-space';
  cell.setAttribute('data_space_id', id);
  cell.getBoundingClientRect = () => ({
    x: 400, y: 300, left: 400, top: 300, right: 446, bottom: 351, width: 46, height: 51, toJSON: () => ({}),
  } as DOMRect);
  const bonuses = document.createElement('div');
  bonuses.className = 'board-space-bonuses';
  for (let i = 0; i < (opts.bonusIcons ?? 0); i++) {
    const icon = document.createElement('i');
    icon.className = 'board-space-bonus';
    icon.getBoundingClientRect = () => ({
      x: 410 + i * 12, y: 320, left: 410 + i * 12, top: 320,
      right: 420 + i * 12, bottom: 330, width: 10, height: 10, toJSON: () => ({}),
    } as DOMRect);
    bonuses.appendChild(icon);
  }
  cell.appendChild(bonuses);
  document.body.appendChild(cell);
  return () => cell.remove();
}

function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

/*
 * THE TRANSACTION'S CLOCKS ARE THE ROW'S: the placement's beats chain the kernel's clock and GSAP's, and every row drives
 * both (`motionClock`) — never the wall clock.
 */
let motion: MotionClock;

/** `ms` of the motion clock, frame by frame. */
function settle(ms: number): Promise<void> {
  return motion.advance(ms);
}

/** The clocks move until a phrase of the transaction (a run, an end, a gate, a measure) settles. */
function drive<T>(phrase: Promise<T>): Promise<T> {
  return motion.drive(phrase, 'a phrase of the placement');
}

describe('consoleTilePlacement (the animation transaction)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(async () => {
    abortTilePlacement();
    resetAresGrantClaims(); // the consumption ledger is bundle-shared
    await settle(5); // the abort lowers 'failed' → 'idle' on nextTick
    motion.uninstall();
  });

  it('arm is invisible: active, phase=armed, but NOT yet holding surfaces', () => {
    armTilePlacement({spaceId: '05'});
    expect(isTilePlacementActive()).to.be.true;
    expect(tilePlacementState.phase).to.eq('armed');
    expect(tilePlacementHolding()).to.be.false;
  });

  it('detect consumes the arm ONCE and requires the server-proven tile', () => {
    armTilePlacement({spaceId: '05'});
    const prev = [space('05', {bonus: [SpaceBonus.STEEL, SpaceBonus.STEEL]})];
    const next = [space('05', {bonus: [SpaceBonus.STEEL, SpaceBonus.STEEL], tileType: TileType.CITY, color: 'red'})];
    const hit = detectTilePlacement(prev, next);
    expect(hit).to.deep.eq({spaceId: '05'});
    expect(tilePlacementState.tileType).to.eq(TileType.CITY);
    // One-shot per response — a re-detect never double-runs the scene.
    expect(detectTilePlacement(prev, next)).to.be.undefined;
  });

  it('a placement the server refused aborts with zero visual state', async () => {
    armTilePlacement({spaceId: '05'});
    const prev = [space('05')];
    const hit = detectTilePlacement(prev, [space('05')]); // no tile arrived
    expect(hit).to.be.undefined;
    expect(isTilePlacementActive()).to.be.false;
    expect(tilePlacementState.phase).to.eq('failed'); // one flush for watchers
    await settle(5);
    expect(tilePlacementState.phase).to.eq('idle');
  });

  it('a HAZARD materializing is NOT ours — its own entrance owns it', async () => {
    armTilePlacement({spaceId: '05'});
    const hit = detectTilePlacement(
      [space('05')],
      [space('05', {tileType: TileType.EROSION_MILD})]);
    expect(hit).to.be.undefined;
    expect(isTilePlacementActive()).to.be.false;
    await settle(5);
  });

  it('the full happy path: flight gate → silent under-proxy paint → held bonuses → reward beat → idle', async () => {
    armTilePlacement({spaceId: '05'});
    const prev = [space('05', {bonus: [SpaceBonus.STEEL, SpaceBonus.PLANT]}), space('06')];
    const next = [
      space('05', {bonus: [SpaceBonus.STEEL, SpaceBonus.PLANT], tileType: TileType.GREENERY, color: 'green'}),
      space('06'),
    ];
    expect(detectTilePlacement(prev, next)).to.not.be.undefined;

    // PRE-COMMIT half: no measurable board under JSDOM → the graceful
    // no-flight path; the promise resolves (the commit gate NEVER hangs)
    // and the REAL tile is already painted on the displayed spaces.
    await drive(runTilePlacement(prev, next));
    expect(prev[0].tileType).to.eq(TileType.GREENERY);
    expect(prev[0].color).to.eq('green');
    expect(tilePlacementState.phase).to.eq('landed');
    expect(tilePlacementHolding()).to.be.true; // follow-up surfaces stay held
    // NOTHING is held until the commit path seeds it: the panel renders
    // `committed − held`, so a hold living through the flight would dip the
    // PRE-commit value and fire a phantom −N chip.
    expect(panelRewardHold.active).to.be.false;
    // The commit path seeds it in the SAME synchronous block as the commit —
    // the commit then will NOT fire the printed bonuses' delta chips.
    seedTilePlacementRewardHold();
    expect(panelRewardHold.active).to.be.true;
    expect(heldStock('steel')).to.eq(1);
    expect(heldStock('plants')).to.eq(1);
    seedTilePlacementRewardHold(); // idempotent — never a double hold
    expect(heldStock('steel')).to.eq(1);

    // POST-COMMIT reward beat: transfers degrade under JSDOM (no panel
    // anchors) and release immediately — nothing held, clean idle.
    await drive(endTilePlacement());
    expect(panelRewardHold.active).to.be.false;
    expect(heldStock('steel')).to.eq(0);
    expect(isTilePlacementActive()).to.be.false;
    await settle(5);
    expect(tilePlacementState.phase).to.eq('idle');
  });

  it('a bonus-less cell seeds NO hold and finishes without a reward beat', async () => {
    armTilePlacement({spaceId: '07'});
    const prev = [space('07')];
    const next = [space('07', {tileType: TileType.OCEAN})];
    expect(detectTilePlacement(prev, next)).to.not.be.undefined;
    await drive(runTilePlacement(prev, next));
    seedTilePlacementRewardHold(); // a bare cell → nothing to hold
    expect(panelRewardHold.active).to.be.false;
    const before = Date.now();
    await drive(endTilePlacement());
    // Not one artificial pause: the end is effectively instant.
    expect(Date.now() - before).to.be.lessThan(120);
    expect(isTilePlacementActive()).to.be.false;
  });

  it('the Ares adjacency manifest seeds the VIEWER\'s own chips and releases at the beat', async () => {
    armTilePlacement({spaceId: '05'});
    const prev = [space('05'), space('08', {tileType: TileType.LAVA_FLOWS, color: 'blue'})];
    const next = [
      space('05', {tileType: TileType.GREENERY, color: 'red'}),
      space('08', {tileType: TileType.LAVA_FLOWS, color: 'blue'}),
    ];
    const grant: AresAdjacencyGrantModel = {
      seq: 501,
      spaceId: '05' as SpaceId,
      placerColor: 'red',
      grants: [
        {sourceSpaceId: '08' as SpaceId, bonus: SpaceBonus.HEAT, delivery: 'stock', resource: Resource.HEAT},
        {sourceSpaceId: '08' as SpaceId, bonus: SpaceBonus.HEAT, delivery: 'stock', resource: Resource.HEAT},
      ],
      ownerPayouts: [{sourceSpaceId: '08' as SpaceId, ownerColor: 'blue', megacredits: 1}],
    };
    expect(detectTilePlacement(prev, next, {aresGrants: [grant], viewerColor: 'red'}))
      .to.deep.eq({spaceId: '05'});
    await drive(runTilePlacement(prev, next));
    seedTilePlacementRewardHold();
    // The placer's own units are held; the OTHER owner's M€ is not theirs to hold.
    expect(heldStock('heat')).to.eq(2);
    expect(heldStock('megacredits')).to.eq(0);
    // The beat degrades under JSDOM (no board anchors) and releases everything.
    await drive(endTilePlacement());
    expect(panelRewardHold.active).to.be.false;
    expect(isTilePlacementActive()).to.be.false;
  });

  it('a grant is consumed ONCE — a second placement on the same cell flies nothing', async () => {
    const grant: AresAdjacencyGrantModel = {
      seq: 502,
      spaceId: '05' as SpaceId,
      placerColor: 'red',
      grants: [{sourceSpaceId: '08' as SpaceId, bonus: SpaceBonus.HEAT, delivery: 'stock', resource: Resource.HEAT}],
      ownerPayouts: [],
    };
    armTilePlacement({spaceId: '05'});
    const prev = [space('05')];
    const next = [space('05', {tileType: TileType.OCEAN})];
    expect(detectTilePlacement(prev, next, {aresGrants: [grant], viewerColor: 'red'})).to.not.be.undefined;
    await drive(runTilePlacement(prev, next));
    seedTilePlacementRewardHold();
    expect(heldStock('heat')).to.eq(1);
    await drive(endTilePlacement());
    await settle(5);

    // The SAME grant rides every later response — it must never re-fly.
    armTilePlacement({spaceId: '05'});
    const prev2 = [space('05', {tileType: TileType.OCEAN})];
    const next2 = [space('05', {tileType: TileType.OCEAN_CITY, color: 'red'})];
    expect(detectTilePlacement(prev2, next2, {aresGrants: [grant], viewerColor: 'red'})).to.not.be.undefined;
    await drive(runTilePlacement(prev2, next2));
    seedTilePlacementRewardHold();
    expect(heldStock('heat')).to.eq(0);
    await drive(endTilePlacement());
  });

  it('an OCEAN COVER lands with the water remembered and flies NO printed bonuses', async () => {
    armTilePlacement({spaceId: '09'});
    const prev = [space('09', {bonus: [SpaceBonus.PLANT, SpaceBonus.PLANT], tileType: TileType.OCEAN})];
    const next = [space('09', {bonus: [SpaceBonus.PLANT, SpaceBonus.PLANT], tileType: TileType.OCEAN_CITY, color: 'red'})];
    expect(detectTilePlacement(prev, next)).to.deep.eq({spaceId: '09'});
    expect(tilePlacementState.coveredTile).to.eq(TileType.OCEAN);
    await drive(runTilePlacement(prev, next));
    // The real cover tile painted silently under the proxy.
    expect(prev[0].tileType).to.eq(TileType.OCEAN_CITY);
    // The server granted no printed bonuses (`coveringExistingTile`) — a
    // held plant here would be a lie about money.
    seedTilePlacementRewardHold();
    expect(panelRewardHold.active).to.be.false;
    await drive(endTilePlacement());
    expect(isTilePlacementActive()).to.be.false;
  });

  it('a CITY ON TOP OF AN OCEAN (TR44) lands as a cover — the water remembered, the pile painted WITH its ocean, no printed bonuses', async () => {
    armTilePlacement({spaceId: '09', overOcean: true});
    const prev = [space('09', {bonus: [SpaceBonus.PLANT, SpaceBonus.PLANT], tileType: TileType.OCEAN})];
    const next = [space('09', {bonus: [SpaceBonus.PLANT, SpaceBonus.PLANT], tileType: TileType.CITY, color: 'blue', under: TileType.OCEAN})];
    expect(detectTilePlacement(prev, next)).to.deep.eq({spaceId: '09'});
    expect(tilePlacementState.coveredTile, 'the water the city lands on').to.eq(TileType.OCEAN);
    expect(tilePlacementState.tileType).to.eq(TileType.CITY);
    expect(tilePlacementState.stack, 'not a tier — a cover').to.be.undefined;
    await drive(runTilePlacement(prev, next));
    // The real two-piece cell painted silently under the proxy: the city on top, the ocean UNDER it — never a bare city.
    expect(prev[0].tileType).to.eq(TileType.CITY);
    expect(prev[0].under).to.eq(TileType.OCEAN);
    seedTilePlacementRewardHold();
    expect(panelRewardHold.active, 'the ocean took the printed bonus').to.be.false;
    await drive(endTilePlacement());
    expect(isTilePlacementActive()).to.be.false;
  });

  it('non-stock printed bonuses (card / ocean) are never held nor transferred', async () => {
    armTilePlacement({spaceId: '08'});
    const prev = [space('08', {bonus: [SpaceBonus.DRAW_CARD, SpaceBonus.OCEAN]})];
    const next = [space('08', {bonus: [SpaceBonus.DRAW_CARD, SpaceBonus.OCEAN], tileType: TileType.CITY})];
    expect(detectTilePlacement(prev, next)).to.not.be.undefined;
    await drive(runTilePlacement(prev, next));
    seedTilePlacementRewardHold(); // card / ocean bonuses are not ours
    expect(panelRewardHold.active).to.be.false;
    await drive(endTilePlacement());
    expect(isTilePlacementActive()).to.be.false;
  });

  it('abort mid-run frees the commit gate and drops the seeded hold', async () => {
    armTilePlacement({spaceId: '05'});
    const prev = [space('05', {bonus: [SpaceBonus.TITANIUM]})];
    const next = [space('05', {bonus: [SpaceBonus.TITANIUM], tileType: TileType.CITY})];
    expect(detectTilePlacement(prev, next)).to.not.be.undefined;
    const gate = runTilePlacement(prev, next);
    seedTilePlacementRewardHold();
    abortTilePlacement();
    await drive(gate); // resolves — WaitingFor can always commit
    expect(isTilePlacementActive()).to.be.false;
    expect(panelRewardHold.active).to.be.false;
    await settle(5);
    expect(tilePlacementState.phase).to.eq('idle');
  });

  it('endTilePlacement after an abort is a clean no-op', async () => {
    armTilePlacement({spaceId: '05'});
    abortTilePlacement();
    await drive(endTilePlacement());
    await settle(5);
    expect(tilePlacementState.phase).to.eq('idle');
  });

  describe('ocean adjacency (the water pays, coin by coin)', () => {
    const oceanBonus = (spaceId: string, oceans: Array<string>, perOcean = 2): OceanAdjacencyBonusModel => ({
      spaceId: spaceId as SpaceId,
      oceanSpaceIds: oceans as Array<SpaceId>,
      perOcean,
      megacredits: oceans.length * perOcean,
    });

    it('holds the WHOLE payout as ONE M€ entry — the delta chip is aggregated', async () => {
      armTilePlacement({spaceId: '05'});
      const prev = [space('05')];
      const next = [space('05', {tileType: TileType.CITY, color: 'red'})];
      expect(detectTilePlacement(prev, next, {oceanBonus: oceanBonus('05', ['32', '33', '41'])})).to.not.be.undefined;
      await drive(runTilePlacement(prev, next));
      seedTilePlacementRewardHold();
      // 3 oceans × 2 M€ — one hold, so ONE release → one «+6 M€» chip, never
      // three «+2 M€» ones. (The three COINS tell the per-ocean story.)
      expect(heldStock('megacredits')).to.eq(6);
      await drive(endTilePlacement());
      expect(panelRewardHold.active).to.be.false;
      expect(heldStock('megacredits')).to.eq(0);
      expect(isTilePlacementActive()).to.be.false;
    });

    it('composes with a printed M€ bonus on the same cell', async () => {
      armTilePlacement({spaceId: '05'});
      const prev = [space('05', {bonus: [SpaceBonus.MEGACREDITS, SpaceBonus.PLANT]})];
      const next = [space('05', {bonus: [SpaceBonus.MEGACREDITS, SpaceBonus.PLANT], tileType: TileType.CITY})];
      expect(detectTilePlacement(prev, next, {oceanBonus: oceanBonus('05', ['32'])})).to.not.be.undefined;
      await drive(runTilePlacement(prev, next));
      seedTilePlacementRewardHold();
      expect(heldStock('megacredits')).to.eq(3); // 1 printed + 1 ocean × 2
      expect(heldStock('plants')).to.eq(1);
      await drive(endTilePlacement());
      expect(heldStock('megacredits')).to.eq(0);
    });

    it('honours a raised per-ocean rate (Lakefront Resorts)', async () => {
      armTilePlacement({spaceId: '05'});
      const prev = [space('05')];
      const next = [space('05', {tileType: TileType.GREENERY})];
      detectTilePlacement(prev, next, {oceanBonus: oceanBonus('05', ['32', '33'], 3)});
      await drive(runTilePlacement(prev, next));
      seedTilePlacementRewardHold();
      expect(heldStock('megacredits')).to.eq(6);
      await drive(endTilePlacement());
    });

    it('IGNORES a snapshot that names another space (stale / a second tile)', async () => {
      armTilePlacement({spaceId: '05'});
      const prev = [space('05')];
      const next = [space('05', {tileType: TileType.CITY})];
      // The armed space is '05'; the server's snapshot is about '09'.
      detectTilePlacement(prev, next, {oceanBonus: oceanBonus('09', ['32', '33'])});
      await drive(runTilePlacement(prev, next));
      seedTilePlacementRewardHold();
      expect(panelRewardHold.active).to.be.false; // nothing mis-attributed
      await drive(endTilePlacement());
      expect(isTilePlacementActive()).to.be.false;
    });

    it("THE LAW'S WAVE (the enacted resolution paid the cell a second time): the held specs double and a second wave runs IN TURN; a foreign record is ignored", async () => {
      armTilePlacement({spaceId: '05'});
      const prev = [space('05', {bonus: [SpaceBonus.STEEL, SpaceBonus.STEEL]})];
      const next = [space('05', {bonus: [SpaceBonus.STEEL, SpaceBonus.STEEL], tileType: TileType.CITY, color: 'red'})];
      const water = oceanBonus('05', ['32']);
      const payout: PlacementLawPayoutModel = {spaceId: '05' as SpaceId, resolution: 'RDX_TEST_LAW', printed: true, ocean: water};
      expect(detectTilePlacement(prev, next, {oceanBonus: water, lawPayout: payout})).to.not.be.undefined;
      await drive(runTilePlacement(prev, next));
      seedTilePlacementRewardHold();
      // 2 printed + 2 echoed; 2 M€ + 2 M€ — held as the SUM, released at each wave's own touchdowns.
      expect(heldStock('steel')).to.eq(4);
      expect(heldStock('megacredits')).to.eq(4);
      expect(tilePlacementRewardsSettling()).to.be.true;
      // The law's wave is a TRANSIENT: recorded at its own edge (a synchronous watcher), never sampled by a poll.
      const seen = {lawWave: false};
      const stopWatching = watch(() => tilePlacementState.lawWave, (on) => {
        if (on) {
          seen.lawWave = true;
        }
      }, {flush: 'sync'});
      await drive(endTilePlacement());
      stopWatching();
      expect(seen.lawWave, 'the law announced its own wave').to.be.true;
      expect(tilePlacementState.lawWave).to.be.false;
      expect(panelRewardHold.active).to.be.false;
      expect(heldStock('steel')).to.eq(0);
      expect(heldStock('megacredits')).to.eq(0);
      expect(isTilePlacementActive()).to.be.false;

      // A stale record (another space) doubles nothing.
      abortTilePlacement();
      await settle(5);
      armTilePlacement({spaceId: '05'});
      const prev2 = [space('05', {bonus: [SpaceBonus.STEEL]})];
      const next2 = [space('05', {bonus: [SpaceBonus.STEEL], tileType: TileType.CITY, color: 'red'})];
      detectTilePlacement(prev2, next2, {lawPayout: {spaceId: '07' as SpaceId, resolution: 'RDX_TEST_LAW', printed: true}});
      await drive(runTilePlacement(prev2, next2));
      seedTilePlacementRewardHold();
      expect(heldStock('steel')).to.eq(1);
      await drive(endTilePlacement());
    });

    it("THE GROVES (a law that INTRODUCES an adjacency): the hold carries BOTH resources and the law wave runs after the engine's own", async () => {
      armTilePlacement({spaceId: '05'});
      const prev = [space('05', {bonus: [SpaceBonus.STEEL]})];
      const next = [space('05', {bonus: [SpaceBonus.STEEL], tileType: TileType.CITY, color: 'red'})];
      const payout: PlacementLawPayoutModel = {
        spaceId: '05' as SpaceId,
        resolution: 'RDX_TEST_LAW',
        greeneries: {
          spaceId: '05' as SpaceId,
          greenerySpaceIds: ['06', '07'] as Array<SpaceId>,
          perGreenery: {megacredits: 2, plants: 1},
          megacredits: 4,
          plants: 2,
        },
      };
      expect(detectTilePlacement(prev, next, {lawPayout: payout})).to.not.be.undefined;
      await drive(runTilePlacement(prev, next));
      seedTilePlacementRewardHold();
      // The cell's own steel (the engine) + the law's M€ and plants: three
      // entries, one per resource — never one summed number.
      expect(heldStock('steel')).to.eq(1);
      expect(heldStock('megacredits')).to.eq(4);
      expect(heldStock('plants')).to.eq(2);
      // The law's wave is a TRANSIENT: recorded at its own edge (a synchronous watcher), never sampled by a poll.
      const seen = {lawWave: false};
      const stopWatching = watch(() => tilePlacementState.lawWave, (on) => {
        if (on) {
          seen.lawWave = true;
        }
      }, {flush: 'sync'});
      await drive(endTilePlacement());
      stopWatching();
      expect(seen.lawWave, 'the law announced its own wave').to.be.true;
      expect(panelRewardHold.active).to.be.false;
      expect(heldStock('megacredits')).to.eq(0);
      expect(heldStock('plants')).to.eq(0);
      expect(isTilePlacementActive()).to.be.false;
    });

    it('no adjacent oceans → no beat, no hold, not one extra frame', async () => {
      armTilePlacement({spaceId: '05'});
      const prev = [space('05')];
      const next = [space('05', {tileType: TileType.CITY})];
      detectTilePlacement(prev, next, {oceanBonus: undefined});
      await drive(runTilePlacement(prev, next));
      seedTilePlacementRewardHold();
      expect(panelRewardHold.active).to.be.false;
      const before = Date.now();
      await drive(endTilePlacement());
      expect(Date.now() - before).to.be.lessThan(120);
    });

    it('an abort between the commit and the beat drops the ocean hold too', async () => {
      armTilePlacement({spaceId: '05'});
      const prev = [space('05')];
      const next = [space('05', {tileType: TileType.CITY})];
      detectTilePlacement(prev, next, {oceanBonus: oceanBonus('05', ['32'])});
      await drive(runTilePlacement(prev, next));
      seedTilePlacementRewardHold();
      expect(heldStock('megacredits')).to.eq(2);
      abortTilePlacement();
      expect(panelRewardHold.active).to.be.false;
      await drive(endTilePlacement()); // clean no-op
      expect(isTilePlacementActive()).to.be.false;
    });
  });

  /*
   * REMOVE-AND-REPLACE (Kaguya Tech: "remove one of your greeneries and place
   * a city there"). The scene opens with a REMOVAL: the doomed tile's proxy
   * takes it over, the cell is blanked to a bare hex - which is the frame its
   * printed bonus first exists - the tile rises away, and only then does the
   * ordinary flight bring the replacement in.
   */
  describe('the removal beat (a declared remove-and-replace)', () => {
    let teardown: (() => void) | undefined;

    afterEach(() => {
      teardown?.();
      teardown = undefined;
    });

    const greeneryToCity = (bonus: Array<SpaceBonus> = []) => ({
      prev: [space('05', {bonus, tileType: TileType.GREENERY, color: 'red'})],
      next: [space('05', {bonus, tileType: TileType.CITY, color: 'red'})],
    });

    it('an arm that declares the removal STAGES what leaves', () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', replacing: true});
      const {prev, next} = greeneryToCity();
      expect(detectTilePlacement(prev, next)).to.deep.eq({spaceId: '05'});
      expect(tilePlacementState.tileType).to.eq(TileType.CITY);
      expect(tilePlacementState.departingTile).to.eq(TileType.GREENERY);
      // ...including the owner marker, which leaves ON the tile it was marking.
      expect(tilePlacementState.departingCube?.color).to.eq('red');
    });

    it('an UNDECLARED tile-to-tile diff still aborts - the marker is the licence', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05'});
      const {prev, next} = greeneryToCity();
      expect(detectTilePlacement(prev, next)).to.be.undefined;
      expect(isTilePlacementActive()).to.be.false;
      expect(placementRenderState.hiddenTiles.size).to.eq(0);
      await settle(5);
    });

    it('the printed bonuses are captured AFTER the removal uncovers them, and paid as usual', async () => {
      teardown = boardCell('05', {bonusIcons: 2});
      armTilePlacement({spaceId: '05', replacing: true});
      const {prev, next} = greeneryToCity([SpaceBonus.STEEL, SpaceBonus.PLANT]);
      detectTilePlacement(prev, next);
      // At detect the doomed tile is still standing on them - nothing to
      // capture yet (an ordinary landing captures here; this one cannot).
      expect(tilePlacementState.bonusProxies).to.have.length(0);

      await drive(runTilePlacement(prev, next));
      // ...the departure opened the window, and the icons were measured in it.
      expect(tilePlacementState.bonusProxies.map((b) => b.icon)).to.deep.eq(['steel', 'plant']);
      // The cell was EMPTIED before the placement, so the bonuses are granted
      // exactly as for a bare hex - never suppressed like an ocean cover.
      seedTilePlacementRewardHold();
      expect(heldStock('steel')).to.eq(1);
      expect(heldStock('plants')).to.eq(1);
      await drive(endTilePlacement());
      expect(isTilePlacementActive()).to.be.false;
    });

    it('the removal window is CLOSED again by the time the replacement paints', async () => {
      teardown = boardCell('05', {bonusIcons: 1});
      armTilePlacement({spaceId: '05', replacing: true});
      const {prev, next} = greeneryToCity([SpaceBonus.STEEL]);
      detectTilePlacement(prev, next);
      await drive(runTilePlacement(prev, next));
      // The real tile is painted on the displayed spaces...
      expect(prev[0].tileType).to.eq(TileType.CITY);
      // ...so the cell may no longer render as emptied, or the city it has
      // just received would be blanked along with the greenery that left.
      expect(placementRenderState.hiddenTiles.size).to.eq(0);
      await drive(endTilePlacement());
    });

    it('an abort mid-removal puts the doomed tile back - the server may have refused', async () => {
      teardown = boardCell('05', {bonusIcons: 1});
      armTilePlacement({spaceId: '05', replacing: true});
      const {prev, next} = greeneryToCity([SpaceBonus.STEEL]);
      detectTilePlacement(prev, next);
      abortTilePlacement();
      expect(placementRenderState.hiddenTiles.size).to.eq(0);
      // ...and the owner marker can never be stranded invisible.
      expect(cubePhase('05' as SpaceId)).to.not.eq('hidden');
      await settle(5);
    });

    it('the staging does not leak into the NEXT, ordinary placement', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', replacing: true});
      const {prev, next} = greeneryToCity();
      detectTilePlacement(prev, next);
      await drive(runTilePlacement(prev, next));
      await drive(endTilePlacement());
      await settle(5);

      armTilePlacement({spaceId: '06'});
      const p2 = [space('06')];
      const n2 = [space('06', {tileType: TileType.CITY, color: 'red'})];
      expect(detectTilePlacement(p2, n2)).to.deep.eq({spaceId: '06'});
      expect(tilePlacementState.departingTile).to.be.undefined;
      expect(tilePlacementState.departingCube).to.be.undefined;
      await drive(runTilePlacement(p2, n2));
      await drive(endTilePlacement());
    });
  });

  describe('the city tier (a declared stack — Skyscrapers, the third case)', () => {
    let teardown: (() => void) | undefined;

    afterEach(() => {
      teardown?.();
      teardown = undefined;
      clearStackScene();
    });

    const cityToStack = (bonus: Array<SpaceBonus> = []) => ({
      prev: [space('05', {bonus, tileType: TileType.CITY, color: 'red'})],
      next: [space('05', {bonus, tileType: TileType.CITY, color: 'red', stackHeight: 2})],
    });

    it('an arm that declares the tier STAGES the stack — and captures no printed bonus, holds nothing without water', () => {
      teardown = boardCell('05', {bonusIcons: 2});
      armTilePlacement({spaceId: '05', stacking: true});
      const {prev, next} = cityToStack([SpaceBonus.STEEL, SpaceBonus.PLANT]);
      expect(detectTilePlacement(prev, next)).to.deep.eq({spaceId: '05'});
      expect(tilePlacementState.stack).to.deep.eq({from: 1, to: 2});
      expect(tilePlacementState.tileType).to.eq(TileType.CITY);
      // The printed icons under the first city are not paid again.
      expect(tilePlacementState.bonusProxies).to.have.length(0);
      expect(tilePlacementRewardsSettling()).to.be.false;
      seedTilePlacementRewardHold();
      expect(heldStock('steel')).to.eq(0);
      expect(heldStock('plants')).to.eq(0);
      expect(heldStock('megacredits')).to.eq(0);
    });

    it('the WATER beside the tier pays it (the server\'s ocean record), and a law that repeats bonuses repeats the water — never the printed icons', () => {
      teardown = boardCell('05', {bonusIcons: 2});
      armTilePlacement({spaceId: '05', stacking: true});
      const {prev, next} = cityToStack([SpaceBonus.STEEL, SpaceBonus.PLANT]);
      const water = {spaceId: '05', oceanSpaceIds: ['06'], perOcean: 2, megacredits: 2} as OceanAdjacencyBonusModel;
      const payout: PlacementLawPayoutModel = {spaceId: '05' as SpaceId, resolution: 'RDX_TEST_LAW', printed: false, ocean: water};
      expect(detectTilePlacement(prev, next, {oceanBonus: water, lawPayout: payout})).to.deep.eq({spaceId: '05'});
      expect(tilePlacementState.bonusProxies).to.have.length(0);
      expect(tilePlacementRewardsSettling()).to.be.true;
      seedTilePlacementRewardHold();
      expect(heldStock('steel')).to.eq(0);
      expect(heldStock('plants')).to.eq(0);
      // 2 M€ of the water + 2 M€ of the law's echo, held as the sum.
      expect(heldStock('megacredits')).to.eq(4);
    });

    it('an UNDECLARED stack growing still aborts — the prompt kind is the licence', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05'});
      const {prev, next} = cityToStack();
      expect(detectTilePlacement(prev, next)).to.be.undefined;
      expect(isTilePlacementActive()).to.be.false;
      await settle(5);
    });

    it('the paint carries the height and ticks the counter IN THAT FRAME; the contact state is released at the end', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', stacking: true});
      const {prev, next} = cityToStack();
      detectTilePlacement(prev, next);
      expect(stackSceneState.contact, 'nothing ticks before the server-proven landing').to.be.undefined;
      await drive(runTilePlacement(prev, next));
      // The displayed cell now carries the stack (the silent under-proxy paint)…
      expect(prev[0].stackHeight).to.eq(2);
      expect(prev[0].tileType).to.eq(TileType.CITY);
      // …and the cell is in CONTACT (the counter's tick, the jolt) until the scene settles.
      expect(stackSceneState.contact).to.eq('05');
      expect(stackSceneState.loading).to.be.undefined;
      expect(tilePlacementState.phase).to.eq('landed');
      await drive(endTilePlacement());
      expect(isTilePlacementActive()).to.be.false;
      expect(stackSceneState.contact, 'released — the jolt never replays on the next paint').to.be.undefined;
      expect(tilePlacementState.stack).to.be.undefined;
    });

    it('an abort mid-scene clears the cell\'s load state and never strands the cube', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', stacking: true});
      const {prev, next} = cityToStack();
      detectTilePlacement(prev, next);
      beginStackLoad('05' as SpaceId); // as the descent would, the moment the tier hangs
      abortTilePlacement();
      expect(stackSceneState.loading).to.be.undefined;
      expect(stackSceneState.contact).to.be.undefined;
      expect(tilePlacementState.stack).to.be.undefined;
      expect(cubePhase('05' as SpaceId)).to.not.eq('hidden');
      await settle(5);
    });

    it('the staging does not leak into the NEXT, ordinary placement', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', stacking: true});
      const {prev, next} = cityToStack();
      detectTilePlacement(prev, next);
      await drive(runTilePlacement(prev, next));
      await drive(endTilePlacement());
      await settle(5);
      armTilePlacement({spaceId: '06'});
      const p2 = [space('06')];
      const n2 = [space('06', {tileType: TileType.CITY, color: 'red'})];
      expect(detectTilePlacement(p2, n2)).to.deep.eq({spaceId: '06'});
      expect(tilePlacementState.stack).to.be.undefined;
      // A same-tile height change on THIS ordinary arm is refused — the licence was the previous arm's.
      await drive(runTilePlacement(p2, n2));
      await drive(endTilePlacement());
    });
  });

  describe('THE PRICE OFF THE RAIL (PL-306 — a greenery bought with plants)', () => {
    let teardown: () => void = () => undefined;
    afterEach(() => teardown());
    const greenery = (bonus: Array<SpaceBonus> = []) => ({
      prev: [space('05', {bonus})],
      next: [space('05', {bonus, tileType: TileType.GREENERY, color: 'green'})],
    });

    it('the row ticks on the DEPARTURE (a hold before the commit), and the commit\'s block lets it go with no transition', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', price: {resource: 'plants', amount: 8}});
      const {prev, next} = greenery();
      expect(detectTilePlacement(prev, next, {viewerStock: {before: {plants: 16}, after: {plants: 8}}})).to.not.be.undefined;
      await drive(runTilePlacement(prev, next));
      // JSDOM has no rail row to be born on: the token degrades honestly — but the departure still reads on the row.
      expect(tilePlacementState.price).to.match(/^degraded: no-/);
      expect(heldStock('plants'), 'the row reads committed − 8 before the view is applied').to.eq(8);
      seedTilePlacementRewardHold();
      expect(heldStock('plants'), 'released in the commit\'s own block').to.eq(0);
    });

    it('a cell that pays plants back keeps BOTH holds apart: the departure leaves, the bonus stays for its own beat', async () => {
      teardown = boardCell('05', {bonusIcons: 1});
      armTilePlacement({spaceId: '05', price: {resource: 'plants', amount: 8}});
      const {prev, next} = greenery([SpaceBonus.PLANT]);
      detectTilePlacement(prev, next, {viewerStock: {before: {plants: 16}, after: {plants: 9}}});
      await drive(runTilePlacement(prev, next));
      expect(heldStock('plants')).to.eq(8);
      seedTilePlacementRewardHold();
      expect(heldStock('plants'), 'only the printed plant, held to its touchdown').to.eq(1);
    });

    it('a row that moved otherwise is NOT flown — nothing held, the account names it', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', price: {resource: 'plants', amount: 8}});
      const {prev, next} = greenery();
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      try {
        detectTilePlacement(prev, next, {viewerStock: {before: {plants: 16}, after: {plants: 5}}});
      } finally {
        console.warn = warn;
      }
      await drive(runTilePlacement(prev, next));
      expect(tilePlacementState.price).to.match(/^mismatch: plants 16 → 5/);
      expect(heldStock('plants')).to.eq(0);
      // …and through the DOOR (stage 8, slice 3): the other tellers' units of the response are counted before the verdict, so
      // what is left is a price nobody showed.
      expect(said.filter((line) => line.startsWith('[story] untold token:tile-price — mismatch, shown ticked — plants 16 → 5')), 'said once').to.have.length(1);
    });

    it('the bot\'s attack on the same row, riding the same answer, is the bot\'s: the price is flown, no story untold', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', price: {resource: 'plants', amount: 8}});
      const {prev, next} = greenery();
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      try {
        detectTilePlacement(prev, next, {
          viewerStock: {before: {plants: 16}, after: {plants: 3}}, others: {seats: {'stock:plants': -5}, answers: {}},
        });
      } finally {
        console.warn = warn;
      }
      await drive(runTilePlacement(prev, next));
      expect(heldStock('plants'), 'the price left as a token').to.eq(8);
      expect(said.filter((line) => line.startsWith('[story]'))).to.deep.eq([]);
    });

    it('an unmeasurable cell flies no token: the row ticks with the commit and the account says why', async () => {
      armTilePlacement({spaceId: '05', price: {resource: 'plants', amount: 8}});
      const {prev, next} = greenery();
      detectTilePlacement(prev, next, {viewerStock: {before: {plants: 16}, after: {plants: 8}}});
      await drive(runTilePlacement(prev, next));
      expect(tilePlacementState.price).to.eq('degraded: no measurable cell');
      expect(heldStock('plants')).to.eq(0);
    });

    it('an abort after the departure returns the row to the truth — a refused placement paid nothing', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05', price: {resource: 'plants', amount: 8}});
      const {prev, next} = greenery();
      detectTilePlacement(prev, next, {viewerStock: {before: {plants: 16}, after: {plants: 8}}});
      await drive(runTilePlacement(prev, next));
      expect(heldStock('plants')).to.eq(8);
      abortTilePlacement();
      expect(heldStock('plants')).to.eq(0);
    });

    it('a placement with no price declared plays no price beat', async () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05'});
      const {prev, next} = greenery();
      detectTilePlacement(prev, next, {viewerStock: {before: {plants: 16}, after: {plants: 16}}});
      await drive(runTilePlacement(prev, next));
      expect(tilePlacementState.price).to.eq('');
      expect(heldStock('plants')).to.eq(0);
    });
  });

  describe('THE CELL AS IT STANDS NOW (a board that moved between the verify and the landing)', () => {
    const MEASURED = {x: 400, y: 300, w: 46, h: 51};
    let teardown: () => void = () => undefined;
    let offProbe: () => void = () => undefined;
    afterEach(() => {
      teardown();
      offProbe();
      resetBoardSpaceGeometry();
    });
    const armOn05 = () => {
      teardown = boardCell('05');
      armTilePlacement({spaceId: '05'});
      detectTilePlacement([space('05')], [space('05', {tileType: TileType.GREENERY, color: 'green'})]);
    };
    const moveCellTo = (left: number, top: number) => {
      const cell = document.querySelector<HTMLElement>('.board-space[data_space_id="05"]')!;
      cell.getBoundingClientRect = () => ({
        x: left, y: top, left, top, right: left + 46, bottom: top + 51, width: 46, height: 51, toJSON: () => ({}),
      } as DOMRect);
    };

    it('a calm board in the space it was measured in keeps the verify\'s rect — nothing is measured twice', async () => {
      armOn05();
      moveCellTo(900, 900); // a lie the helper must not read: the space has not moved
      expect(await drive(settledHexRectForTest('05', MEASURED))).to.deep.eq(MEASURED);
    });

    it('a board whose space MOVED (Planet Focus, a refit) re-measures the cell — the finale\'s «−8» into the neighbour', async () => {
      armOn05();
      moveCellTo(620, 355);
      bumpBoardSpaceEpoch();
      expect(await drive(settledHexRectForTest('05', MEASURED))).to.deep.eq({x: 620, y: 355, w: 46, h: 51});
    });

    it('a board still MOVING is waited out first, then measured where it stopped', async () => {
      armOn05();
      // The section's verdict is a REACTIVE value (its `computed`): the wait ends on its edge.
      const calm = ref(false);
      offProbe = registerBoardGeometryProbe(() => calm.value);
      moveCellTo(500, 320);
      bumpBoardSpaceEpoch();
      const pending = settledHexRectForTest('05', MEASURED);
      await settle(30);
      moveCellTo(640, 360); // the camera's last frame
      calm.value = true;
      expect(await drive(pending)).to.deep.eq({x: 640, y: 360, w: 46, h: 51});
    });

    it('an unmeasurable cell keeps the stored rect — never worse than the verify', async () => {
      armOn05();
      teardown();
      teardown = () => undefined;
      bumpBoardSpaceEpoch();
      expect(await drive(settledHexRectForTest('05', MEASURED))).to.deep.eq(MEASURED);
    });
  });

  it('sequential placements stay separate transactions (fresh arm re-keys)', async () => {
    armTilePlacement({spaceId: '05'});
    const firstNonce = tilePlacementState.nonce;
    let prev = [space('05')];
    let next = [space('05', {tileType: TileType.CITY})];
    expect(detectTilePlacement(prev, next)).to.not.be.undefined;
    await drive(runTilePlacement(prev, next));
    await drive(endTilePlacement());

    armTilePlacement({spaceId: '06'});
    expect(tilePlacementState.nonce).to.eq(firstNonce + 1);
    prev = [space('06', {bonus: [SpaceBonus.HEAT]})];
    next = [space('06', {bonus: [SpaceBonus.HEAT], tileType: TileType.GREENERY})];
    // The fresh arm is detectable again (the one-shot claim was reset) and
    // carries ITS OWN cell's bonuses — never the previous tile's.
    expect(detectTilePlacement(prev, next)).to.deep.eq({spaceId: '06'});
    await drive(runTilePlacement(prev, next));
    seedTilePlacementRewardHold();
    expect(heldStock('heat')).to.eq(1);
    expect(heldStock('steel')).to.eq(0);
    await drive(endTilePlacement());
    expect(isTilePlacementActive()).to.be.false;
  });
});

/**
 * The CONCURRENT-PAYOUT contract with the board card-bonus scene: one
 * placement that pays a card AND resources runs both animations in parallel
 * — the chips slightly quicker, the card calmer — and the card's covering
 * surfaces wait for the payout. These are the tile scene's two halves of it.
 */
describe('consoleTilePlacement × board card-bonus (concurrent payout)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(async () => {
    resetBoardCardBonus();
    abortTilePlacement();
    resetAresGrantClaims();
    await settle(5);
    motion.uninstall();
  });

  it('the wave tempo quickens ONLY while the card cover is also in flight', () => {
    expect(tileRewardTransferPace()).to.eq(1);
    armBoardCardBonus({kind: 'board-cell', spaceId: '05'});
    expect(tileRewardTransferPace()).to.eq(TRANSFER_CONCURRENT_PACE);
    resetBoardCardBonus();
    expect(tileRewardTransferPace()).to.eq(1);
  });

  it('rewards settle from detect (owed) through the beat, and a card-only cell never settles', async () => {
    expect(tilePlacementRewardsSettling()).to.be.false;
    armTilePlacement({spaceId: '05'});
    expect(tilePlacementRewardsSettling()).to.be.false; // nothing owed yet
    const prev = [space('05', {bonus: [SpaceBonus.STEEL]})];
    const next = [space('05', {bonus: [SpaceBonus.STEEL], tileType: TileType.CITY, color: 'red'})];
    detectTilePlacement(prev, next);
    // The printed steel is OWED — captured at detect, not yet flown: a
    // single-card cover launching NOW must take the calmer concurrent road.
    expect(tilePlacementRewardsSettling()).to.be.true;
    await drive(runTilePlacement(prev, next));
    seedTilePlacementRewardHold();
    expect(tilePlacementRewardsSettling()).to.be.true;
    await drive(endTilePlacement()); // degrades under JSDOM — releases everything
    expect(tilePlacementRewardsSettling()).to.be.false;
    await settle(5);

    // A card-only cell (DRAW_CARD prints no resource chip) never reads as a
    // concurrent resource payout — the lone cover keeps the standard tempo.
    armTilePlacement({spaceId: '06'});
    const p2 = [space('06', {bonus: [SpaceBonus.DRAW_CARD]})];
    const n2 = [space('06', {bonus: [SpaceBonus.DRAW_CARD], tileType: TileType.GREENERY, color: 'red'})];
    detectTilePlacement(p2, n2);
    expect(tilePlacementRewardsSettling()).to.be.false;
    await drive(runTilePlacement(p2, n2));
    await drive(endTilePlacement());
  });
});
