import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {TileType} from '@/common/TileType';
import {
  armStagedPlay,
  armStagedSeal,
  beginStagedPin,
  clearStagedPlay,
  resolveStagedPinDropped,
  resolveStagedPinLanded,
  runStagedSealWave,
  seedStagedPlayRewardHold,
  stagedPinState,
  stagedSealPending,
} from '@/client/console/stagedPlay';
import {heldVictoryPoints, panelRewardHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetVpShareLedgerForTests, seedVpShares, vpShareState} from '@/client/console/scoreCell/vpShareLedger';

/**
 * THE PARKED PIN — the client half of the interleaved-placement class.
 *
 * A staged commit's response can come back WITHOUT the tile: a threshold
 * bonus ocean jumped the queue and the server PARKED the addressed cell
 * (`stagedPlacementPending`). Until the pin resolves, the card-seal wave is
 * OWED, not spent: firing it early is exactly the shipped bug — the card's
 * rewards flying out of an EMPTY hex (and, one prompt later, out of the
 * bonus ocean's tile). A dropped pin releases the held counters honestly.
 *
 * …AND THE COUNTERS DO NOT WAIT FOR THE PLAYER: what the answer that parked the cell has PAID is held by nobody.
 */
describe('stagedPlay — the parked pin', () => {
  const REWARD = {channel: 'stock' as const, resource: 'megacredits', amount: 3};

  function armWithReward() {
    armStagedPlay({
      flow: 'play',
      cardName: CardName.NUCLEAR_ZONE,
      isEvent: false,
      batch: [],
      target: {kind: 'cell', placement: {title: '', spaces: [], sourceCard: CardName.NUCLEAR_ZONE, tileType: TileType.NUCLEAR_ZONE}},
      rewards: [REWARD],
      draws: 0,
      deckCheck: false,
      yieldedStack: false,
    });
    armStagedSeal('05');
    seedStagedPlayRewardHold();
  }

  afterEach(() => {
    // Module state is bundle-shared: leave nothing armed for later specs.
    stagedPinState.pin = undefined;
    resolveStagedPinDropped();
    clearStagedPlay();
  });

  it('the seal wave is HELD while the pin is parked — never consumed early', async () => {
    armWithReward();
    expect(panelRewardHold.stock['megacredits'], 'the hold is seeded').eq(3);
    beginStagedPin({cardName: CardName.NUCLEAR_ZONE, spaceId: '05', tileType: TileType.NUCLEAR_ZONE});

    await runStagedSealWave();

    expect(stagedSealPending(), 'the wave stays owed').is.true;
    expect(panelRewardHold.stock['megacredits'], 'the hold stands').eq(3);
  });

  it('WHAT THE PARKING ANSWER PAID IS TOLD AT ONCE — the rows and the card\'s points; the wave keeps what is still to be paid', async () => {
    const STEEL = {channel: 'stock' as const, resource: 'steel', amount: 2};
    const parked = {card: CardName.NUCLEAR_ZONE, spaceId: '05'};
    const view = (megacredits: number, steel: number, points: number, pin?: typeof parked) => ({
      id: 'p1', game: {phase: 'action'}, railGains: {'stock:megacredits': megacredits, 'stock:steel': steel}, stagedPlacementPending: pin,
      thisPlayer: {
        color: 'blue', megacredits, steel, terraformRating: 20, tableau: [],
        victoryPointsBreakdown: {
          terraformRating: 20, milestones: 0, awards: 0, greenery: 0, city: 0, escapeVelocity: 0, moonHabitats: 0, moonMines: 0, moonRoads: 0, planetaryTracks: 0,
          deltaProject: 0, victoryPoints: points, total: 20 + points, negativeVP: points, detailsMilestones: [], detailsAwards: [], detailsPlanetaryTracks: [], detailsCities: [],
          detailsCards: points === 0 ? [] : [{cardName: CardName.NUCLEAR_ZONE, victoryPoint: points, kind: 'fixed'}],
        },
      },
    } as unknown as PlayerViewModel);
    const answer = (before: PlayerViewModel, after: PlayerViewModel) => {
      seedStagedPlayRewardHold(before, after);
      seedVpShares(before, after);
    };
    const arm = () => {
      armStagedPlay({
        flow: 'play', cardName: CardName.NUCLEAR_ZONE, isEvent: false, batch: [],
        target: {kind: 'cell', placement: {title: '', spaces: [], sourceCard: CardName.NUCLEAR_ZONE, tileType: TileType.NUCLEAR_ZONE}},
        rewards: [REWARD, STEEL], draws: 0, deckCheck: false, yieldedStack: false,
      });
      armStagedSeal('05');
    };
    const paid = view(13, 0, -2, parked);
    arm();
    answer(view(10, 0, 0), paid);
    expect([panelRewardHold.stock['megacredits'], heldVictoryPoints()], 'the bonus ocean may be thought over for a minute: the rail says what the player has').deep.eq([undefined, 0]);
    expect(vpShareState.reason?.lines, 'the points name their card').deep.eq([{source: {kind: 'card', card: CardName.NUCLEAR_ZONE}, points: -2}]);
    beginStagedPin({...parked, cardName: CardName.NUCLEAR_ZONE, tileType: TileType.NUCLEAR_ZONE});
    await runStagedSealWave();
    expect(stagedSealPending(), 'the steel is still owed').is.true;
    answer(paid, view(13, 2, -2));
    expect([panelRewardHold.stock['megacredits'], panelRewardHold.stock['steel']], 'the tile\'s own answer: held for its token').deep.eq([undefined, 2]);
    resolveStagedPinLanded();
    await runStagedSealWave();
    expect(panelRewardHold.stock['steel']).is.undefined;

    // The control: the same payment with nobody parked is the seal's to fly.
    arm();
    answer(view(10, 0, 0), view(13, 0, -2));
    expect([panelRewardHold.stock['megacredits'], heldVictoryPoints()]).deep.eq([3, -2]);
    resetVpShareLedgerForTests();
  });

  it('a parked seal is held ONCE, however many answers come before its tile', async () => {
    armWithReward();
    beginStagedPin({cardName: CardName.NUCLEAR_ZONE, spaceId: '05', tileType: TileType.NUCLEAR_ZONE});
    // The bonus ocean is asked and answered: two more responses, the tile not down yet.
    seedStagedPlayRewardHold();
    seedStagedPlayRewardHold();
    expect(panelRewardHold.stock['megacredits'], 'one gain, one hold').eq(3);
    resolveStagedPinLanded();
    await runStagedSealWave();
    expect(panelRewardHold.stock['megacredits'], 'and nothing is left behind it').is.undefined;
  });

  it('a gain the server has not paid yet is held with the answer that pays it', async () => {
    // (Ecological Experiment at 0 °C: the raise asks the bonus ocean before the card's 3 data.)
    const view = (megacredits: number) => ({
      id: 'p1', railGains: {'stock:megacredits': megacredits}, thisPlayer: {megacredits, tableau: []},
    } as unknown as PlayerViewModel);
    armStagedPlay({
      flow: 'play', cardName: CardName.NUCLEAR_ZONE, isEvent: false, batch: [],
      target: {kind: 'cell', placement: {title: '', spaces: [], sourceCard: CardName.NUCLEAR_ZONE, tileType: TileType.NUCLEAR_ZONE}},
      rewards: [REWARD], draws: 0, deckCheck: false, yieldedStack: false,
    });
    armStagedSeal('05');
    seedStagedPlayRewardHold(view(10), view(10));
    expect(panelRewardHold.stock['megacredits'], 'nothing paid, nothing held: the row reads what the player has').is.undefined;
    expect(stagedSealPending(), 'the gain is still owed').is.true;
    seedStagedPlayRewardHold(view(10), view(13));
    expect(panelRewardHold.stock['megacredits'], 'paid: held until its token lands').eq(3);
    await runStagedSealWave();
    expect(panelRewardHold.stock['megacredits']).is.undefined;
  });

  it('a DROPPED pin releases the held rewards honestly (counters tick, no flight)', async () => {
    armWithReward();
    beginStagedPin({cardName: CardName.NUCLEAR_ZONE, spaceId: '05', tileType: TileType.NUCLEAR_ZONE});
    await runStagedSealWave();

    resolveStagedPinDropped();

    expect(stagedSealPending()).is.false;
    expect(panelRewardHold.stock['megacredits']).is.undefined;
    expect(stagedPinState.pin).is.undefined;
  });

  it('a LANDED pin frees the wave — it consumes the seal and releases the holds', async () => {
    armWithReward();
    beginStagedPin({cardName: CardName.NUCLEAR_ZONE, spaceId: '05', tileType: TileType.NUCLEAR_ZONE});
    resolveStagedPinLanded();

    // No board in jsdom → the wave degrades to an honest immediate release.
    await runStagedSealWave();

    expect(stagedSealPending()).is.false;
    expect(panelRewardHold.stock['megacredits']).is.undefined;
  });
});
