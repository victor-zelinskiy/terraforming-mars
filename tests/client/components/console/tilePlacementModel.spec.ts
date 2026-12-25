import {expect} from 'chai';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {SpaceModel} from '@/common/models/SpaceModel';
import {TileType} from '@/common/TileType';
import {SpaceName} from '@/common/boards/SpaceName';
import {SpaceId} from '@/common/Types';
import {TilePlacementPaidResource, TilePlacementRecordModel} from '@/common/models/TilePlacementRecordModel';
import {PlacementLawPayoutModel} from '@/common/models/PlacementLawPayoutModel';
import {applyTilePlacementPreview, shouldHoldForTilePlacement} from '@/client/components/board/tilePlacementAnimation';
import {
  paidPrintedBonuses, placementBonuses, printedBonusRepeats, lawWaveFor, verifyPlacement, applySpacePreview, detectFreshPlacements, detectFreshRemovals,
  tileFlightPlan, tileFlightPoint, tileScaleAt, tileTiltAt, tileShadowAt,
  TILE_START_SCALE, TILE_FLIGHT_MS, TILE_SETTLE_MS,
  OWN_FLIGHT_PROFILE, REMOTE_FLIGHT_PROFILE,
  BONUS_PRELIFT_START_T, BONUS_RISE_MS,
  oceanEdgePoint, oceanShoreDirection, oceanTransferSpecs, oceanWaveLeadMs,
  OCEAN_COIN_T, OCEAN_PULSE_T, OCEAN_COIN_LEAD_MS, OCEAN_COIN_FORM_MS,
  departureLiftPx, departingCubePose,
  TILE_DEPART_MS, TILE_DEPART_LIFT, TILE_DEPART_FADE_T,
  TILE_DEPART_REVEAL_T, TILE_DEPART_REVEAL_MS, TILE_DEPART_BREATH_MS,
  stackLandingRect, tierHoverPoint, tierDescentScaleAt, dustMoteVector,
  STACK_SCALE, STACK_STEP_PX, TIER_HOVER_LIFT, TIER_CRUISE_SCALE, TIER_DUST_MOTES,
  TIER_APPROACH_MS, TIER_HOVER_MS, TIER_DESCENT_MS, TIER_CONTACT_MS, TIER_SETTLE_MS,
  tileDivePlan, remoteBirthPoint, tileContactKind, REMOTE_BEACON_LEAD_MS, REMOTE_BEACON_OUT_MS, REWARD_WAVE_STAGGER_MS,
} from '@/client/console/tilePlacement/tilePlacementModel';
import {
  holdRemoteReveal, releaseRemoteReveal, isRemoteRevealHeld, clearRemoteRevealHolds, heldPrevTileOf,
} from '@/client/console/tilePlacement/remoteRevealHold';

function space(id: string, over: Partial<SpaceModel> = {}): SpaceModel {
  return {id, x: 0, y: 0, spaceType: 'land', bonus: [], ...over} as unknown as SpaceModel;
}

describe('tilePlacementModel (pure math of the placement hero scene)', () => {
  describe('placementBonuses (the printed-icon manifest)', () => {
    it('collects ONE unit per printed stock icon, index-aligned with the cell', () => {
      const out = placementBonuses([SpaceBonus.STEEL, SpaceBonus.STEEL, SpaceBonus.PLANT]);
      expect(out).to.have.length(3);
      expect(out[0]).to.deep.include({bonusIndex: 0, icon: 'steel'});
      expect(out[0].spec).to.deep.eq({channel: 'stock', resource: 'steel', amount: 1});
      expect(out[1].bonusIndex).to.eq(1);
      expect(out[2].spec.resource).to.eq('plants');
    });

    it('carries ONLY the panel\'s own counters — cards / oceans / card-resources ride their own flows', () => {
      const out = placementBonuses([
        SpaceBonus.DRAW_CARD, SpaceBonus.OCEAN, SpaceBonus.ANIMAL, SpaceBonus.MICROBE, SpaceBonus.DATA, SpaceBonus.SCIENCE,
        SpaceBonus.TEMPERATURE_4MC, SpaceBonus.DELEGATE,
        SpaceBonus.TITANIUM,
      ]);
      expect(out).to.have.length(1);
      expect(out[0].spec.resource).to.eq('titanium');
      expect(out[0].bonusIndex).to.eq(8); // the printed ordinal survives filtering
    });

    it('a printed PRODUCTION icon is one more token of the beat — born on its own sprite, landing on the production digit', () => {
      // Arabia Terra's energy-production cove: the digit used to tick in the frame the view applied, with no cause on screen.
      const out = placementBonuses([SpaceBonus.ENERGY_PRODUCTION]);
      expect(out).to.have.length(1);
      expect(out[0].spec).to.deep.eq({channel: 'production', resource: 'energy', amount: 1});
      expect(out[0].icon).to.eq('energy-production');
      // …and beside a stock icon of the SAME resource the two are two counters, in the printed order.
      const both = placementBonuses([SpaceBonus.ENERGY, SpaceBonus.ENERGY_PRODUCTION]);
      expect(both.map((b) => `${b.spec.channel}:${b.spec.resource}:${b.icon}`)).to.deep.eq(['stock:energy:energy', 'production:energy:energy-production']);
    });

    it('Ares megacredits transfer WITHOUT a printed sprite (hex-centre fallback)', () => {
      const out = placementBonuses([SpaceBonus.MEGACREDITS]);
      expect(out).to.have.length(1);
      expect(out[0].spec.resource).to.eq('megacredits');
      expect(out[0].icon).to.be.undefined;
    });
  });

  describe('verifyPlacement (the server-authoritative success proof)', () => {
    const prev = [space('05'), space('06')];

    it('accepts EMPTY → TILED on the armed space (carrying the owner for the cube drop)', () => {
      const next = [space('05', {tileType: TileType.CITY, color: 'red'}), space('06')];
      expect(verifyPlacement(prev, next, '05')).to.deep.eq({tileType: TileType.CITY, color: 'red'});
    });

    it('an ownerless landing (ocean) carries color undefined — no cube to drop', () => {
      const next = [space('05', {tileType: TileType.OCEAN}), space('06')];
      expect(verifyPlacement(prev, next, '05')).to.deep.eq({tileType: TileType.OCEAN, color: undefined});
    });

    it('rejects a placement the server did not make', () => {
      expect(verifyPlacement(prev, [space('05'), space('06')], '05')).to.be.undefined;
    });

    it('rejects an already-occupied cell (covered tiles ride their own sequence)', () => {
      const covered = [space('05', {tileType: TileType.EROSION_MILD}), space('06')];
      const next = [space('05', {tileType: TileType.CITY}), space('06')];
      expect(verifyPlacement(covered, next, '05')).to.be.undefined;
    });

    it('rejects a HAZARD materializing (its own ominous entrance owns it)', () => {
      const next = [space('05', {tileType: TileType.EROSION_MILD}), space('06')];
      expect(verifyPlacement(prev, next, '05')).to.be.undefined;
    });

    it('accepts a tile landing ON a plain ocean (Ares covers), carrying the water', () => {
      const onOcean = [space('05', {tileType: TileType.OCEAN}), space('06')];
      const next = [space('05', {tileType: TileType.OCEAN_CITY, color: 'red'}), space('06')];
      expect(verifyPlacement(onOcean, next, '05')).to.deep.eq(
        {tileType: TileType.OCEAN_CITY, color: 'red', covers: TileType.OCEAN});
    });

    it('rejects a non-ocean replacement (hazard cleanup rides its own sequence)', () => {
      const onCity = [space('05', {tileType: TileType.CITY, color: 'red'}), space('06')];
      const next = [space('05', {tileType: TileType.OCEAN_CITY, color: 'red'}), space('06')];
      expect(verifyPlacement(onCity, next, '05')).to.be.undefined;
    });

    describe('a DECLARED remove-and-replace (Kaguya Tech / Lunar Mine Urbanization)', () => {
      const onGreenery = [space('05', {tileType: TileType.GREENERY, color: 'red'}), space('06')];
      const toCity = [space('05', {tileType: TileType.CITY, color: 'red'}), space('06')];

      it('reads the tile→tile diff as a placement and reports what LEAVES', () => {
        expect(verifyPlacement(onGreenery, toCity, '05', {replacing: true})).to.deep.eq({
          tileType: TileType.CITY,
          color: 'red',
          replaces: {tileType: TileType.GREENERY, color: 'red'},
        });
      });

      it('is NOT `covers`: the server emptied the cell, so the printed bonuses ARE granted', () => {
        const landed = verifyPlacement(onGreenery, toCity, '05', {replacing: true});
        expect(landed?.covers).to.be.undefined;
      });

      it('WITHOUT the declaration the very same diff is still refused', () => {
        // The prompt's `hiddenTiles` marker is what licenses this reading — an
        // unexplained type change stays somebody else's sequence.
        expect(verifyPlacement(onGreenery, toCity, '05')).to.be.undefined;
        expect(verifyPlacement(onGreenery, toCity, '05', {replacing: false})).to.be.undefined;
      });

      it('a HAZARD on either side keeps its own ominous language', () => {
        const onHazard = [space('05', {tileType: TileType.EROSION_MILD}), space('06')];
        expect(verifyPlacement(onHazard, toCity, '05', {replacing: true})).to.be.undefined;
        const toHazard = [space('05', {tileType: TileType.EROSION_MILD}), space('06')];
        expect(verifyPlacement(onGreenery, toHazard, '05', {replacing: true})).to.be.undefined;
      });

      it('an unchanged cell is not a placement, declared or not', () => {
        const same = [space('05', {tileType: TileType.GREENERY, color: 'red'}), space('06')];
        expect(verifyPlacement(onGreenery, same, '05', {replacing: true})).to.be.undefined;
        expect(verifyPlacement(onGreenery, same, '05')).to.be.undefined;
      });
    });

    describe('a DECLARED city TIER (Skyscrapers — the third case)', () => {
      const city = [space('05', {tileType: TileType.CITY, color: 'red'}), space('06')];
      const stacked = [space('05', {tileType: TileType.CITY, color: 'red', stackHeight: 2}), space('06')];

      it('reads the same city one tier taller as a landing and reports the stack before and after', () => {
        expect(verifyPlacement(city, stacked, '05', {stacking: true})).to.deep.eq({
          tileType: TileType.CITY, color: 'red', stacks: {from: 1, to: 2},
        });
        const taller = [space('05', {tileType: TileType.CITY, color: 'red', stackHeight: 3}), space('06')];
        expect(verifyPlacement(stacked, taller, '05', {stacking: true})?.stacks).to.deep.eq({from: 2, to: 3});
      });

      it('WITHOUT the declaration the same diff is refused — the prompt kind is the licence', () => {
        expect(verifyPlacement(city, stacked, '05')).to.be.undefined;
        expect(verifyPlacement(city, stacked, '05', {replacing: true})).to.be.undefined;
      });

      it('only a stack that grew by EXACTLY one, on a CITY, is a tier', () => {
        const jumped = [space('05', {tileType: TileType.CITY, color: 'red', stackHeight: 3}), space('06')];
        expect(verifyPlacement(city, jumped, '05', {stacking: true})).to.be.undefined;
        expect(verifyPlacement(city, city, '05', {stacking: true})).to.be.undefined;
        const grove = [space('05', {tileType: TileType.GREENERY, color: 'red'}), space('06')];
        const groveStack = [space('05', {tileType: TileType.GREENERY, color: 'red', stackHeight: 2}), space('06')];
        expect(verifyPlacement(grove, groveStack, '05', {stacking: true})).to.be.undefined;
      });

      it('a Capital stacks too (a city tile in every rule) — and what LANDS on it is a plain city: the Capital is the base', () => {
        const capital = [space('05', {tileType: TileType.CAPITAL, color: 'red'})];
        const capitalStack = [space('05', {tileType: TileType.CAPITAL, color: 'red', stackHeight: 2})];
        // The proxy wears the piece that travels — the tier Skyscrapers gives is «a city tile», never a second Capital.
        expect(verifyPlacement(capital, capitalStack, '05', {stacking: true})).to.deep.eq({
          tileType: TileType.CITY, color: 'red', stacks: {from: 1, to: 2},
        });
        // The cell itself stays the Capital's: the silent paint changes its height, never its tile.
        applySpacePreview(capital, capitalStack, '05');
        expect(capital[0].tileType).to.eq(TileType.CAPITAL);
        expect(capital[0].stackHeight).to.eq(2);
      });

      it('the silent paint carries the stack: the displayed cell grows to the server\'s height', () => {
        const displayed = [space('05', {tileType: TileType.CITY, color: 'red'})];
        applySpacePreview(displayed, [space('05', {tileType: TileType.CITY, color: 'red', stackHeight: 2})], '05');
        expect(displayed[0].stackHeight).to.eq(2);
        expect(displayed[0].tileType).to.eq(TileType.CITY);
      });
    });
  });

  describe('the TIER descent (the crane, not the arc)', () => {
    const hex = {x: 100, y: 200, w: 46, h: 51};

    it('lands where the board paints the stack\'s top tile: the whole pile scaled to fit the hex, lifted one step per lower tier', () => {
      const two = stackLandingRect(hex, 2);
      expect(two.w).to.be.closeTo(46 * STACK_SCALE, 0.001);
      expect(two.h).to.be.closeTo(51 * STACK_SCALE, 0.001);
      expect(two.x).to.be.closeTo(100 + (46 - two.w) / 2, 0.001);
      expect(two.y).to.be.closeTo(200 + (51 - two.h) / 2 - STACK_STEP_PX, 0.001);
      // Under board zoom the step scales with the live hex (the board's px ride its transform).
      const zoomed = stackLandingRect({x: 0, y: 0, w: 92, h: 102}, 2);
      expect(zoomed.y).to.be.closeTo((102 - 102 * STACK_SCALE) / 2 - STACK_STEP_PX * 2, 0.001);
      // The drawn height is capped where the board caps it (three tiers): a taller stack lifts no further.
      expect(stackLandingRect(hex, 5).y).to.eq(stackLandingRect(hex, 3).y);
      expect(stackLandingRect(hex, 1).y).to.be.closeTo(200 + (51 - two.h) / 2, 0.001);
    });

    it('hangs straight above the landing — same centre x, lifted by the landing\'s own height', () => {
      const landing = stackLandingRect(hex, 2);
      const hover = tierHoverPoint(landing);
      expect(hover.x).to.be.closeTo(landing.x + landing.w / 2, 0.001);
      expect(hover.y).to.be.closeTo(landing.y + landing.h / 2 - landing.h * TIER_HOVER_LIFT, 0.001);
      expect(hover.y).to.be.lessThan(landing.y);
    });

    it('is lowered INTO the board\'s scale: monotone from the carried size to exactly 1 at contact', () => {
      expect(tierDescentScaleAt(0)).to.eq(TIER_CRUISE_SCALE);
      let last = tierDescentScaleAt(0);
      for (let q = 0.05; q <= 1.0001; q += 0.05) {
        const s = tierDescentScaleAt(q);
        expect(s).to.be.at.most(last + 1e-9);
        last = s;
      }
      expect(tierDescentScaleAt(1)).to.eq(1);
    });

    it('the whole landing stays a beat, not a scene: swing + hang + lowering + contact + settle under 1.3 s', () => {
      expect(TIER_APPROACH_MS + TIER_HOVER_MS + TIER_DESCENT_MS + TIER_CONTACT_MS + TIER_SETTLE_MS).to.be.lessThan(1300);
    });

    it('the dust bursts OUTWARD around the hex on deterministic vectors, sized from the hex — never fixed px', () => {
      const motes = Array.from({length: TIER_DUST_MOTES}, (_, i) => dustMoteVector(i, TIER_DUST_MOTES, 46));
      expect(new Set(motes.map((m) => `${m.dx.toFixed(2)},${m.dy.toFixed(2)}`)).size, 'no two motes share a vector').to.eq(TIER_DUST_MOTES);
      for (const m of motes) {
        expect(Math.hypot(m.dx, m.dy)).to.be.greaterThan(46 * 0.1);
        expect(Math.hypot(m.dx, m.dy)).to.be.lessThan(46 * 0.5);
      }
      const bigger = dustMoteVector(0, TIER_DUST_MOTES, 92);
      expect(Math.hypot(bigger.dx, bigger.dy)).to.be.closeTo(2 * Math.hypot(motes[0].dx, motes[0].dy), 0.001);
      // Replays identically.
      expect(dustMoteVector(3, TIER_DUST_MOTES, 46)).to.deep.eq(motes[3]);
    });
  });

  describe('the DEPARTURE beat (the removal half of a remove-and-replace)', () => {
    it('the lift is a fraction of the LIVE hex — proportional under any board zoom', () => {
      expect(departureLiftPx({x: 0, y: 0, w: 46, h: 100})).to.eq(Math.round(100 * TILE_DEPART_LIFT));
      // …and twice the hex is twice the lift (the zoomed board reads the same).
      expect(departureLiftPx({x: 0, y: 0, w: 92, h: 200}))
        .to.eq(2 * departureLiftPx({x: 0, y: 0, w: 46, h: 100}));
    });

    it('a tiny hex still gets a readable lift (the floor)', () => {
      expect(departureLiftPx({x: 0, y: 0, w: 9, h: 9})).to.eq(16);
    });

    it('the tile CLEARS the cell before it starts to fade', () => {
      expect(TILE_DEPART_FADE_T).to.be.greaterThan(0.3);
      expect(TILE_DEPART_FADE_T).to.be.lessThan(1);
    });

    it('the uncovered bonus surfaces DURING the lift, and finishes before the replacement flies', () => {
      const revealStart = TILE_DEPART_REVEAL_T * TILE_DEPART_MS;
      // Late enough that the tile is no longer sitting on the icons…
      expect(revealStart).to.be.greaterThan(0);
      // …early enough to read as uncovered BY the departure, not after it…
      expect(revealStart).to.be.lessThan(TILE_DEPART_MS);
      // …and settled by the time the ordinary flight begins (lift + breath).
      expect(revealStart + TILE_DEPART_REVEAL_MS)
        .to.be.at.most(TILE_DEPART_MS + TILE_DEPART_BREATH_MS + TILE_FLIGHT_MS);
    });

    it('the whole removal is a PREFIX, not a second scene — it costs under a second', () => {
      expect(TILE_DEPART_MS + TILE_DEPART_BREATH_MS).to.be.lessThan(700);
    });

    describe('the owner marker travelling with its tile', () => {
      // The board authors the socket in px against the UNSCALED 46×51 cell
      // (`.player-cube.board-owner-cube { right: 7px; bottom: 14px }`,
      // `:size="12"`); a fixed proxy does not inherit the board's zoom, so
      // the pose is re-derived from the measured hex.
      it('reproduces the board socket exactly at board scale 1', () => {
        const pose = departingCubePose('red', {x: 0, y: 0, w: 46, h: 51});
        expect(pose).to.deep.eq({color: 'red', size: 12, right: 7, bottom: 14});
      });

      it('scales with the live hex — the twin never drifts out of its socket', () => {
        const pose = departingCubePose('blue', {x: 0, y: 0, w: 92, h: 102});
        expect(pose?.size).to.eq(24);
        expect(pose?.right).to.eq(14);
        expect(pose?.bottom).to.eq(28);
      });

      it('an ownerless tile (an ocean) carries no cube, and neither does a degenerate hex', () => {
        expect(departingCubePose(undefined, {x: 0, y: 0, w: 46, h: 51})).to.be.undefined;
        expect(departingCubePose('red', undefined)).to.be.undefined;
        expect(departingCubePose('red', {x: 0, y: 0, w: 2, h: 2})).to.be.undefined;
      });
    });
  });

  describe('detectFreshPlacements (the remote scene\'s diff)', () => {
    it('collects every fresh EMPTY → TILED cell with its owner, in board order', () => {
      const prev = [space('05'), space('06'), space('07', {tileType: TileType.OCEAN})];
      const next = [
        space('05', {tileType: TileType.CITY, color: 'red'}),
        space('06', {tileType: TileType.OCEAN}),
        space('07', {tileType: TileType.OCEAN}),
      ];
      expect(detectFreshPlacements(prev, next)).to.deep.eq([
        {spaceId: '05', tileType: TileType.CITY, color: 'red'},
        {spaceId: '06', tileType: TileType.OCEAN, color: undefined},
      ]);
    });

    it('excludes hazards (their ominous materialization is its own language) and covered cells', () => {
      const prev = [space('05'), space('06', {tileType: TileType.EROSION_MILD})];
      const next = [
        space('05', {tileType: TileType.EROSION_SEVERE}),
        space('06', {tileType: TileType.GREENERY, color: 'green'}),
      ];
      expect(detectFreshPlacements(prev, next)).to.deep.eq([]);
    });

    it('defensively skips id-misaligned entries (board variant / partial response)', () => {
      const prev = [space('05')];
      const next = [space('99', {tileType: TileType.CITY, color: 'red'})];
      expect(detectFreshPlacements(prev, next)).to.deep.eq([]);
    });

    // A HOSTED cell (a city laid on a colony tile — TR22 Nova City, cell 79) has no place on the board: the
    // remote stage would queue its flight and wait for a visible board under a hold. Its host plays the arrival.
    it('a HOSTED cell is never a placement on the board — and an ordinary one beside it is byte for byte as before', () => {
      const prev = [space('05'), space(SpaceName.NOVA_CITY), space(SpaceName.GANYMEDE_COLONY)];
      const next = [
        space('05', {tileType: TileType.CITY, color: 'red'}),
        space(SpaceName.NOVA_CITY, {tileType: TileType.CITY, color: 'blue'}),
        space(SpaceName.GANYMEDE_COLONY, {tileType: TileType.CITY, color: 'blue'}),
      ];
      expect(detectFreshPlacements(prev, next)).to.deep.eq([
        {spaceId: '05', tileType: TileType.CITY, color: 'red'},
        // Ganymede HAS a place beside the planet — it stays a board placement.
        {spaceId: SpaceName.GANYMEDE_COLONY, tileType: TileType.CITY, color: 'blue'},
      ]);
      // …and the board's own commit hold does not wait for a drop that has no element to play on.
      expect(shouldHoldForTilePlacement([space(SpaceName.NOVA_CITY)], [space(SpaceName.NOVA_CITY, {tileType: TileType.CITY, color: 'blue'})])).to.eq(false);
      expect(shouldHoldForTilePlacement([space('05')], [space('05', {tileType: TileType.CITY, color: 'red'})])).to.eq(true);
      const shown = [space(SpaceName.NOVA_CITY), space('05')];
      applyTilePlacementPreview(shown, [space(SpaceName.NOVA_CITY, {tileType: TileType.CITY, color: 'blue'}), space('05', {tileType: TileType.CITY, color: 'red'})]);
      expect(shown[0].tileType, 'the hosted cell is not pre-applied').to.eq(undefined);
      expect(shown[1].tileType).to.eq(TileType.CITY);
      // A tile leaving a hosted cell has no departure scene on the board either.
      expect(detectFreshRemovals([space(SpaceName.NOVA_CITY, {tileType: TileType.CITY, color: 'blue'})], [space(SpaceName.NOVA_CITY)])).to.deep.eq([]);
    });

    it('collects an OCEAN → cover replacement WITH the water it lands on', () => {
      const prev = [space('05', {tileType: TileType.OCEAN}), space('06')];
      const next = [
        space('05', {tileType: TileType.OCEAN_SANCTUARY, color: 'blue'}),
        space('06'),
      ];
      expect(detectFreshPlacements(prev, next)).to.deep.eq([
        {spaceId: '05', tileType: TileType.OCEAN_SANCTUARY, color: 'blue', covers: TileType.OCEAN},
      ]);
    });
  });

  describe('the REMOTE flight profile (provenance carried by the pose)', () => {
    it('departs markedly smaller than the own pick-up — nobody lifted it off the viewer\'s hand', () => {
      expect(REMOTE_FLIGHT_PROFILE.startScale).to.be.lessThan(OWN_FLIGHT_PROFILE.startScale);
      expect(tileScaleAt(0, REMOTE_FLIGHT_PROFILE)).to.eq(REMOTE_FLIGHT_PROFILE.startScale);
    });

    it('the remote scale is monotone and EXACTLY 1 at touchdown — same landing physics', () => {
      expect(tileScaleAt(1, REMOTE_FLIGHT_PROFILE)).to.eq(1);
      let last = tileScaleAt(0, REMOTE_FLIGHT_PROFILE);
      for (let t = 0.05; t <= 1; t += 0.05) {
        const s = tileScaleAt(t, REMOTE_FLIGHT_PROFILE);
        expect(s).to.be.at.most(last + 1e-9);
        last = s;
      }
    });

    it('the carried tilt is MIRRORED (the other hand) and still lands square', () => {
      expect(Math.sign(tileTiltAt(0, REMOTE_FLIGHT_PROFILE)))
        .to.eq(-Math.sign(tileTiltAt(0, OWN_FLIGHT_PROFILE)));
      expect(tileTiltAt(0.75, REMOTE_FLIGHT_PROFILE)).to.eq(0);
      expect(tileTiltAt(1, REMOTE_FLIGHT_PROFILE)).to.eq(0);
    });
  });

  describe('remoteRevealHold (the committed-tile reveal gate)', () => {
    afterEach(() => {
      // Module state is bundle-shared under mochapack — never leak a hold.
      clearRemoteRevealHolds();
    });

    it('an ocean cover remembers the water it hides (heldPrevTileOf)', () => {
      holdRemoteReveal('05', TileType.OCEAN);
      holdRemoteReveal('06');
      expect(heldPrevTileOf('05')).to.eq(TileType.OCEAN);
      expect(heldPrevTileOf('06')).to.be.undefined;
      releaseRemoteReveal('05');
      expect(heldPrevTileOf('05')).to.be.undefined;
    });

    it('holds, releases idempotently, and clears wholesale', () => {
      holdRemoteReveal('05');
      holdRemoteReveal('06');
      expect(isRemoteRevealHeld('05')).to.eq(true);
      releaseRemoteReveal('05');
      releaseRemoteReveal('05'); // idempotent
      expect(isRemoteRevealHeld('05')).to.eq(false);
      expect(isRemoteRevealHeld('06')).to.eq(true);
      clearRemoteRevealHolds();
      expect(isRemoteRevealHeld('06')).to.eq(false);
    });
  });

  it('applySpacePreview paints JUST the armed space (colour + rotation included)', () => {
    const prev = [space('05'), space('06')];
    const next = [
      space('05', {tileType: TileType.GREENERY, color: 'green'}),
      space('06', {tileType: TileType.EROSION_MILD}),
    ];
    applySpacePreview(prev, next, '05');
    expect(prev[0].tileType).to.eq(TileType.GREENERY);
    expect(prev[0].color).to.eq('green');
    // The OTHER fresh tile is deliberately left for the generic hold.
    expect(prev[1].tileType).to.be.undefined;
  });

  describe('the flight profiles (one carried arc, board-perspective approach)', () => {
    const from = {x: 640, y: 700};
    const to = {x: 400, y: 300};

    it('the arc starts at the supply, ends at the hex, and stays LOW (carried, not tossed)', () => {
      const plan = tileFlightPlan(from, to);
      expect(tileFlightPoint(plan, 0)).to.deep.eq(from);
      expect(tileFlightPoint(plan, 1)).to.deep.eq(to);
      // The apex (t=0.5) rides above the HIGHER endpoint by the clamped
      // lift only — a carried, flat trajectory, never a chip-style toss.
      const mid = tileFlightPoint(plan, 0.5);
      expect(mid.y).to.be.lessThan(Math.min(from.y, to.y));
      expect(Math.min(from.y, to.y) - mid.y).to.be.at.most(110 + 0.001);
    });

    /*
     * THE TILE LANGUAGE (W2, PL-769 — the owner, 2026-10-20): another seat's tile is born WHOLE under that seat's chip
     * and DIVES into its cell — its path never climbs above its start, so at 4K no part of the flight is behind the
     * screen's top edge (the lob's apex `min(from.y, to.y) − lift` put the first third of the bot's city out of view).
     */
    it('the remote DIVE never rises above its start and ends on the hex; a target ABOVE the start keeps the lob', () => {
      const chip = {x: 600, y: 40};
      const cell = {x: 1800, y: 900};
      const dive = tileDivePlan(chip, cell);
      expect(tileFlightPoint(dive, 0)).to.deep.eq(chip);
      expect(tileFlightPoint(dive, 1)).to.deep.eq(cell);
      let lastY = chip.y;
      for (let i = 1; i <= 20; i++) {
        const p = tileFlightPoint(dive, i / 20);
        expect(p.y, `t=${i / 20} never above the start`).to.be.at.least(chip.y - 1e-6);
        expect(p.y, 'a monotone descent').to.be.at.least(lastY - 1e-6);
        lastY = p.y;
      }
      // A cell above its source (never the strip's chip, but honest): the ordinary carried arc.
      expect(tileDivePlan(cell, chip)).to.deep.eq(tileFlightPlan(cell, chip));
    });

    it('the remote tile is born WHOLE below the chip: its top edge at the chip\'s centre, never cut by the strip', () => {
      const chip = {x: 600, y: 40};
      const birth = remoteBirthPoint(chip, 200, REMOTE_FLIGHT_PROFILE);
      expect(birth.x).to.eq(600);
      expect(birth.y - (200 * REMOTE_FLIGHT_PROFILE.startScale) / 2, 'the top edge at the chip').to.be.closeTo(40, 1e-9);
    });

    it('the CONTACT by kind (W7): a city lands with dust, an ocean with a splash, a greenery grows; the rest touch', () => {
      expect(tileContactKind(TileType.CITY)).to.eq('dust');
      expect(tileContactKind(TileType.CAPITAL)).to.eq('dust');
      expect(tileContactKind(TileType.OCEAN)).to.eq('splash');
      expect(tileContactKind(TileType.GREENERY)).to.eq('sprout');
      expect(tileContactKind(TileType.MOHOLE_AREA)).to.eq('touch');
      expect(tileContactKind(undefined)).to.eq('touch');
    });

    it('the beacon gathers before the touchdown and lets go after it; the wave\'s stagger is a beat, never a pause', () => {
      expect(REMOTE_BEACON_LEAD_MS).to.be.greaterThan(0).and.lessThan(TILE_FLIGHT_MS);
      expect(REMOTE_BEACON_OUT_MS).to.be.greaterThan(0);
      expect(REWARD_WAVE_STAGGER_MS).to.be.within(40, 160);
    });

    it('the scale departs large, never grows, and is EXACTLY 1 at touchdown', () => {
      expect(tileScaleAt(0)).to.eq(TILE_START_SCALE);
      expect(tileScaleAt(1)).to.eq(1);
      let last = tileScaleAt(0);
      for (let t = 0.05; t <= 1; t += 0.05) {
        const s = tileScaleAt(t);
        expect(s).to.be.at.most(last + 1e-9); // monotone approach into the board
        last = s;
      }
    });

    it('the carried tilt fully unwinds before the approach — the landing is square', () => {
      expect(Math.abs(tileTiltAt(0))).to.be.greaterThan(2);
      expect(tileTiltAt(0.75)).to.eq(0);
      expect(tileTiltAt(1)).to.eq(0);
    });

    it('the ground shadow tightens + darkens from hover to contact', () => {
      const air = tileShadowAt(0);
      const contact = tileShadowAt(1);
      expect(air.scale).to.be.greaterThan(contact.scale);
      expect(air.alpha).to.be.lessThan(contact.alpha);
      expect(contact.scale).to.be.closeTo(1, 0.001);
    });

    it('the bonus PRE-LIFT starts on the descent and completes by the settle — the tile always slides UNDER hovering icons', () => {
      const riseStart = BONUS_PRELIFT_START_T * TILE_FLIGHT_MS;
      // Starts in the second half of the flight (the displacement reads as
      // caused by the arriving tile, never a premature float)…
      expect(BONUS_PRELIFT_START_T).to.be.greaterThan(0.5);
      // …and the icons are FULLY hovering before the landing settles, so a
      // bonus is never covered and never pops out from beneath the tile.
      expect(riseStart + BONUS_RISE_MS).to.be.at.most(TILE_FLIGHT_MS + TILE_SETTLE_MS);
    });
  });

  describe('ocean adjacency geometry (one ocean, one coin, at ITS shore)', () => {
    // Two adjacent hexes, 100px apart on the x axis: the ocean on the left,
    // the freshly placed tile on the right. Rects are viewport-space (what
    // getBoundingClientRect returns), so board zoom / TV scale need no
    // compensation — they are already inside the numbers.
    const ocean = {x: 0, y: 0, w: 100, h: 100};
    const tile = {x: 100, y: 0, w: 100, h: 100};

    it('the coin is born INSIDE the water, on the side facing the new tile', () => {
      const p = oceanEdgePoint(ocean, tile, OCEAN_COIN_T);
      // Toward the tile from the ocean's centre…
      expect(p.x).to.be.greaterThan(50);
      // …but short of the shared border (the midpoint of the two centres), so
      // the coin never overlaps the tile that was just placed.
      expect(p.x).to.be.lessThan(100);
      expect(p.y).to.eq(50);
    });

    it('the water wakes NEARER the shared shore than the coin is born', () => {
      expect(OCEAN_PULSE_T).to.be.greaterThan(OCEAN_COIN_T);
      expect(OCEAN_PULSE_T).to.be.at.most(0.5); // never past the border
      const pulse = oceanEdgePoint(ocean, tile, OCEAN_PULSE_T);
      const coin = oceanEdgePoint(ocean, tile, OCEAN_COIN_T);
      expect(pulse.x).to.be.greaterThan(coin.x);
    });

    it('the coin floats ABOVE the surface so it never sits inside the tile art', () => {
      const lifted = oceanEdgePoint(ocean, tile, OCEAN_COIN_T, 12);
      expect(lifted.y).to.eq(oceanEdgePoint(ocean, tile, OCEAN_COIN_T).y - 12);
    });

    it('works in every direction — the shore is derived, never assumed', () => {
      const above = {x: 100, y: -100, w: 100, h: 100};
      const p = oceanEdgePoint(ocean, above, OCEAN_COIN_T);
      expect(p.x).to.be.greaterThan(50); // toward it on x…
      expect(p.y).to.be.lessThan(50); // …and up on y
      const dir = oceanShoreDirection(ocean, above);
      expect(Math.hypot(dir.x, dir.y)).to.be.closeTo(1, 1e-9);
      expect(dir.y).to.be.lessThan(0);
    });

    it('degenerate geometry (coincident hexes) degrades to the ocean centre', () => {
      const p = oceanEdgePoint(ocean, ocean, OCEAN_COIN_T, 5);
      expect(p).to.deep.eq({x: 50, y: 45});
      expect(oceanShoreDirection(ocean, ocean)).to.deep.eq({x: 0, y: -1});
    });

    it('one ocean = one coin: N specs of the per-ocean rate, never merged', () => {
      const specs = oceanTransferSpecs(3, 2);
      expect(specs).to.have.length(3);
      expect(specs.every((s) => s.channel === 'stock' && s.resource === 'megacredits' && s.amount === 2)).to.be.true;
      // A raised rate (Lakefront Resorts) rides the same shape.
      expect(oceanTransferSpecs(2, 3).map((s) => s.amount)).to.deep.eq([3, 3]);
      expect(oceanTransferSpecs(0, 2)).to.have.length(0);
    });

    it('the wave launches exactly when the first coin has finished forming', () => {
      expect(oceanWaveLeadMs()).to.eq(OCEAN_COIN_LEAD_MS + OCEAN_COIN_FORM_MS);
      // The condensation starts INSIDE the water's response, not after it —
      // the coin is made OF that light, not announced by it.
      expect(OCEAN_COIN_LEAD_MS).to.be.lessThan(OCEAN_COIN_FORM_MS);
    });
  });
});

/*
 * A TILE LAID FOR THE WORLD GOVERNMENT COLLECTS NOTHING, and the cell's plant stays on the print — the server writes no
 * record of such a placement. Whole games of the autopilot (2026-12-12: 251034 — World Government Advisor, four times;
 * 251038 — the Solar phase) watched the token fly all the same: «stock:plants: … hold +1, the server paid +0».
 */
describe('paidPrintedBonuses — a printed icon flies when the server\'s record of the placement says it paid', () => {
  const printed = placementBonuses([SpaceBonus.PLANT, SpaceBonus.PLANT, SpaceBonus.TITANIUM, SpaceBonus.ENERGY_PRODUCTION]);
  const record = (over: Partial<TilePlacementRecordModel>, spaceId = '20'): TilePlacementRecordModel =>
    ({seq: 1, spaceId: spaceId as SpaceId, color: 'red', tileType: TileType.OCEAN, paid: [], cards: 0, ...over});
  const keys = (bonuses: ReturnType<typeof placementBonuses>) => bonuses.map((b) => `${b.spec.channel}:${b.spec.resource}#${b.bonusIndex}`);

  it('no record of the cell, or another cell\'s: the World Government\'s tile — nothing flies', () => {
    expect(paidPrintedBonuses([], '20', printed, 'red')).deep.eq([]);
    expect(paidPrintedBonuses([record({paid: [{resource: 'plants', amount: 2}]}, '21')], '20', printed, 'red')).deep.eq([]);
  });

  it('an ordinary placement pays every icon; a record that paid less sends what it paid; production is its own counter', () => {
    const whole = record({paid: [{resource: 'plants', amount: 2}, {resource: 'titanium', amount: 1}], produced: [{resource: 'energy', amount: 1}]});
    expect(paidPrintedBonuses([whole], '20', printed, 'red')).deep.eq(printed);
    expect(keys(paidPrintedBonuses([record({paid: [{resource: 'plants', amount: 1}, {resource: 'energy', amount: 1}]})], '20', printed, 'red'))).deep.eq(['stock:plants#0']);
    expect(paidPrintedBonuses([record({paid: [{resource: 'plants', amount: 4}]})], '20', printed.slice(0, 2), 'red'), 'a multiplied bonus keeps its icons').has.lengthOf(2);
  });

  /*
   * THE CELL CHOSEN FOR ANOTHER SEAT (`SelectSpaceModel.creditedTo` — Icy Impactors: the first player picks where the owner's
   * ocean lands). The bonus is the owner's; it flew to the chooser's rail (#431 — the autopilot's game 268024, cell 22).
   */
  it('a record in another seat\'s name pays nothing here — an older one of the viewer\'s own on that cell neither', () => {
    const owners = record({seq: 9, color: 'blue', paid: [{resource: 'plants', amount: 2}]});
    expect(paidPrintedBonuses([owners], '20', printed, 'red')).deep.eq([]);
    expect(paidPrintedBonuses([record({paid: [{resource: 'plants', amount: 2}]}), owners], '20', printed, 'red')).deep.eq([]);
    expect(keys(paidPrintedBonuses([owners], '20', printed, 'blue'))).deep.eq(['stock:plants#0', 'stock:plants#1']);
  });

  it('a caller with no ring beside it takes the print at its word', () => {
    expect(paidPrintedBonuses(undefined, '20', printed, 'red')).deep.eq(printed);
  });
});

describe('printedBonusRepeats — a multiplied printed bonus is read off the server record (TR79)', () => {
  const bonusesOf = placementBonuses;
  const record = (paid: Array<{resource: TilePlacementPaidResource, amount: number}>, spaceId = '20'): TilePlacementRecordModel =>
    ({seq: 1, spaceId: spaceId as SpaceId, color: 'red', tileType: TileType.CITY, paid, cards: 0});

  it('two steel icons paid 4 steel → every icon pays twice', () => {
    const printed = bonusesOf([SpaceBonus.STEEL, SpaceBonus.STEEL]);
    expect(printedBonusRepeats([record([{resource: 'steel', amount: 4}])], '20', printed)).eq(2);
  });

  it('an ordinary placement (the printed sum) is 1', () => {
    const printed = bonusesOf([SpaceBonus.STEEL, SpaceBonus.PLANT]);
    expect(printedBonusRepeats([record([{resource: 'steel', amount: 1}, {resource: 'plants', amount: 1}])], '20', printed)).eq(1);
  });

  it('no record of this cell, an uneven sum, or nothing printed — never a guessed multiple', () => {
    const printed = bonusesOf([SpaceBonus.STEEL, SpaceBonus.STEEL]);
    expect(printedBonusRepeats(undefined, '20', printed)).eq(1);
    expect(printedBonusRepeats([record([{resource: 'steel', amount: 4}], '21')], '20', printed)).eq(1);
    expect(printedBonusRepeats([record([{resource: 'steel', amount: 3}])], '20', printed)).eq(1);
    expect(printedBonusRepeats([record([{resource: 'steel', amount: 4}])], '20', [])).eq(1);
  });

  it('a multiplied PRODUCTION icon is read off `produced` — and never confused with the stock of the same resource', () => {
    const cove = bonusesOf([SpaceBonus.ENERGY_PRODUCTION]);
    const produced = (amount: number): TilePlacementRecordModel => ({...record([]), produced: [{resource: 'energy', amount}]});
    expect(printedBonusRepeats([produced(1)], '20', cove), 'the ordinary placement').eq(1);
    expect(printedBonusRepeats([produced(2)], '20', cove), 'TR79 doubles it').eq(2);
    expect(printedBonusRepeats([produced(3)], '20', cove), 'P74 triples it').eq(3);
    // A record that paid energy STOCK says nothing about a printed production icon.
    expect(printedBonusRepeats([record([{resource: 'energy', amount: 2}])], '20', cove)).eq(1);
    // Mixed: both counters must agree on the multiple.
    const mixed = bonusesOf([SpaceBonus.STEEL, SpaceBonus.ENERGY_PRODUCTION]);
    expect(printedBonusRepeats([{...record([{resource: 'steel', amount: 2}]), produced: [{resource: 'energy', amount: 2}]}], '20', mixed)).eq(2);
    expect(printedBonusRepeats([{...record([{resource: 'steel', amount: 2}]), produced: [{resource: 'energy', amount: 1}]}], '20', mixed)).eq(1);
  });
});

describe('lawWaveFor — the law repeats the payout WITH its multiple (P74 · the Redux FAQ «six times»)', () => {
  const printed = placementBonuses([SpaceBonus.PLANT, SpaceBonus.PLANT]);
  const payout = (extra: Partial<PlacementLawPayoutModel> = {}): PlacementLawPayoutModel =>
    ({spaceId: '20' as SpaceId, resolution: 'RDX_MARS_DEVELOPMENT_CRAZE', printed: true, ...extra});

  it('a plain repeat plays the printed beat once', () => {
    expect(lawWaveFor(payout(), '20', printed)?.repeats).eq(1);
  });

  it('a multiplied placement\'s repeat plays it once per multiple (Frontier Town 3, Ferrus 2)', () => {
    expect(lawWaveFor(payout({printedMultiplier: 3}), '20', printed)?.repeats).eq(3);
    expect(lawWaveFor(payout({printedMultiplier: 2}), '20', printed)?.repeats).eq(2);
  });

  it('no printed repeat → no multiple, whatever the record says (an ocean-only wave)', () => {
    const ocean = {spaceId: '20' as SpaceId, oceanSpaceIds: ['21' as SpaceId], perOcean: 2, megacredits: 2};
    expect(lawWaveFor(payout({printed: false, printedMultiplier: 3, ocean}), '20', printed)?.repeats).eq(1);
  });
});
