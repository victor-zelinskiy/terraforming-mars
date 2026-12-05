import {expect} from 'chai';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {cast} from '../../src/common/utils/utils';
import {CardName} from '../../src/common/cards/CardName';
import {IProjectCard} from '../../src/server/cards/IProjectCard';
import {Payment} from '../../src/common/inputs/Payment';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {AstraMechanica} from '../../src/server/cards/promo/AstraMechanica';
import {BribedCommittee} from '../../src/server/cards/base/BribedCommittee';
import {SubterraneanReservoir} from '../../src/server/cards/base/SubterraneanReservoir';
import {OlympusConference} from '../../src/server/cards/base/OlympusConference';
import {PharmacyUnion} from '../../src/server/cards/promo/PharmacyUnion';
import {Asteroid} from '../../src/server/cards/base/Asteroid';
import {DeltaSurge} from '../../src/server/cards/delta/DeltaSurge';
import {RegolithEaters} from '../../src/server/cards/base/RegolithEaters';
import {DELTA_TRACK_TAGS} from '../../src/server/delta/DeltaProjectExpansion';
import {fakeCard, setRulingParty} from '../TestingUtils';
import {PartyName} from '../../src/common/turmoil/PartyName';
import {NuclearZone} from '../../src/server/cards/base/NuclearZone';
import {AresHazards} from '../../src/server/ares/AresHazards';
import {Comet} from '../../src/server/cards/base/Comet';
import {GiantIceAsteroid} from '../../src/server/cards/base/GiantIceAsteroid';
import {AquiferPumping} from '../../src/server/cards/base/AquiferPumping';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {TileType} from '../../src/common/TileType';
import {setTemperature, runAllActions} from '../TestingUtils';
import {SelectParty} from '../../src/server/inputs/SelectParty';
import {SelectOption} from '../../src/server/inputs/SelectOption';
import {Priority} from '../../src/server/deferredActions/Priority';
import {PlaceDelegatesOnResolution} from '../../src/server/parliament/PlaceDelegatesOnResolution';
import {Parliament} from '../../src/server/parliament/Parliament';
import {colonySource} from '../../src/server/inputs/choiceContext';
import {ColonyName} from '../../src/common/colonies/ColonyName';
import {Phase} from '../../src/common/Phase';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {isSelectColonyResponse, isSelectPartyResponse} from '../../src/common/inputs/InputResponse';
import {SelectColony} from '../../src/server/inputs/SelectColony';
import {MaximizeColonyTrack} from '../../src/server/deferredActions/MaximizeColonyTrack';
import {BuildColony} from '../../src/server/deferredActions/BuildColony';
import {Luna} from '../../src/server/colonies/Luna';
import {Ceres} from '../../src/server/colonies/Ceres';
import {Europa} from '../../src/server/colonies/Europa';
import {Io} from '../../src/server/colonies/Io';
import {Titan} from '../../src/server/colonies/Titan';
import {ReplaceColonyTile} from '../../src/server/deferredActions/ReplaceColonyTile';
import {PlaceCityOnColonyTile} from '../../src/server/deferredActions/PlaceCityOnColonyTile';
import {SpaceName} from '../../src/common/boards/SpaceName';
import {COLONY_TILE_HAS_COLONIES_REASON, ColoniesHandler} from '../../src/server/colonies/ColoniesHandler';
import {quietResolutionOf, seatResolution} from '../parliament/parliamentArrange';
import {MartianCensus} from '../../src/server/cards/turmoilRedux/MartianCensus';
import {DiscardPopularSupport} from '../../src/server/parliament/DiscardPopularSupport';
import {REDUX_PARTIES} from '../../src/common/parliament/ParliamentTypes';
import {MoveCityTile} from '../../src/server/deferredActions/MoveCityTile';
import {Space} from '../../src/server/boards/Space';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {
  clearBatchTail,
  drainBatchTail,
  expireSupersededStagedTail,
  parkBatchTail,
  parkedBatchTailLength,
  parkedStagedPlacement,
  replayBatch,
} from '../../src/server/inputs/deferredInputBatch';
import {applySeatAnswer, applySeatBatch} from '../../src/server/inputs/applySeatAnswer';
import {testAutomaGame} from '../automa/AutomaTestGame';
import {AutomaColonies} from '../../src/server/automa/AutomaColonies';
import {BonusCardId} from '../../src/common/automa/AutomaTypes';
import {PlutoRedux} from '../../src/server/colonies/PlutoRedux';
import {Arboretum} from '../../src/server/cards/turmoilRedux/Arboretum';
import {VectorComputations} from '../../src/server/cards/turmoilRedux/VectorComputations';
import {PoliticalScience} from '../../src/server/cards/turmoilRedux/PoliticalScience';
import {SpaceBonus} from '../../src/common/boards/SpaceBonus';
import {seatEnacted} from '../parliament/parliamentArrange';
import {addCity} from '../TestingUtils';
import {ExclusiveColony} from '../../src/server/cards/turmoilRedux/ExclusiveColony';
import {Dirigibles} from '../../src/server/cards/venusNext/Dirigibles';
import {JupiterFloatingStation} from '../../src/server/cards/colonies/JupiterFloatingStation';
import {SponsoredAcademies} from '../../src/server/cards/venusNext/SponsoredAcademies';
import {Ants} from '../../src/server/cards/base/Ants';
import {Algae} from '../../src/server/cards/base/Algae';
import {Birds} from '../../src/server/cards/base/Birds';
import {IchtiologyGrant} from '../../src/server/cards/turmoilRedux/IchtiologyGrant';
import {Pets} from '../../src/server/cards/base/Pets';
import {addressed} from '../../src/common/inputs/preselectAddress';

/**
 * A PRE-SELECTED CHOICE MUST NEVER COME BACK AS A LIVE PROMPT.
 *
 * The console play composer (and the desktop play modal) pre-collect a card's
 * on-play choice and submit it in ONE batch. The batch is replayed positionally,
 * but an effect the SAME play triggers can queue AHEAD of the card's own input:
 * every SCIENCE tag wakes Olympus Conference (`Priority.OLYMPUS_CONFERENCE`) and
 * Pharmacy Union (`Priority.PHARMACY_UNION`), both well ahead of the
 * `Priority.DEFAULT` the played card's own `bespokePlay` input sits at.
 *
 * The replay used to DROP everything after the first mismatch, so Astra
 * Mechanica's "return up to 2 events" — chosen inside the composer, on the real
 * cards — was thrown away and asked again as a standalone prompt a moment later.
 */
describe('deferredInputBatch', () => {
  /** Astra Mechanica's own on-play question — the one that must never re-appear. */
  const RETURN_EVENTS = 'Select up to 2 events to return to your hand';

  /** The action-menu OR index of "Play project card". */
  function playCardOptionIndex(player: TestPlayer): number {
    const menu = cast(player.getWaitingFor(), OrOptions);
    return menu.options.findIndex((o) => o.title === 'Play project card');
  }

  function playBatch(player: TestPlayer, card: IProjectCard, tail: ReadonlyArray<InputResponse>): Array<InputResponse> {
    return [
      {
        type: 'or',
        index: playCardOptionIndex(player),
        response: {type: 'projectCard', card: card.name, payment: Payment.of({megacredits: player.getCardCost(card)})},
      },
      ...tail,
    ];
  }

  /** Astra Mechanica + the two events its play offers to return. */
  function astraGame(interloper?: 'olympus' | 'pharmacyUnion') {
    const [game, player] = testGame(2);
    const astra = new AstraMechanica();
    const event1 = new BribedCommittee();
    const event2 = new SubterraneanReservoir();
    player.playedCards.push(event1, event2);
    if (interloper === 'olympus') {
      const olympus = new OlympusConference();
      // A stored science resource is what turns the trigger into a QUESTION —
      // with none it silently adds one and never reaches the player.
      olympus.resourceCount = 1;
      player.playedCards.push(olympus);
    }
    if (interloper === 'pharmacyUnion') {
      // NO disease stored is what turns its science trigger into a question
      // («turn this card face down and gain 3 TR, or do nothing») — and it
      // queues at `Priority.SUPERPOWER`, earlier still than Olympus.
      player.playedCards.push(new PharmacyUnion());
    }
    player.cardsInHand = [astra];
    player.megaCredits = 50;
    player.takeAction();
    return {game, player, astra, event1, event2};
  }

  it('lands the pre-collected choice when nothing jumps the queue', () => {
    const {player, astra, event1, event2} = astraGame();

    replayBatch(player, playBatch(player, astra, [{type: 'card', cards: [event1.name, event2.name]}]));

    expect(player.cardsInHand.map((c) => c.name)).to.have.members([event1.name, event2.name]);
    expect(parkedBatchTailLength(player)).eq(0);
  });

  const INTERLOPERS = [
    {kind: 'olympus', answer: 'Add a science resource to this card'},
    {kind: 'pharmacyUnion', answer: 'Do nothing'},
  ] as const;

  for (const interloper of INTERLOPERS) {
    it(`does NOT re-ask the pre-collected choice when ${interloper.kind} jumps the queue`, () => {
      const {player, astra, event1, event2} = astraGame(interloper.kind);

      replayBatch(player, playBatch(player, astra, [{type: 'card', cards: [event1.name, event2.name]}]));

      // The trigger's own question is in front — the card's choice is PARKED,
      // not discarded.
      const jumped = cast(player.getWaitingFor(), OrOptions);
      expect(jumped.title).is.not.eq(RETURN_EVENTS);
      expect(parkedBatchTailLength(player)).eq(1);
      expect(player.cardsInHand).is.empty;

      // The player answers the trigger (the branch that touches nothing else).
      // The choice they already made lands with it — no second prompt for
      // something they had already decided.
      player.process({type: 'or', index: jumped.options.findIndex((o) => o.title === interloper.answer), response: {type: 'option'}});
      drainBatchTail(player);

      expect(player.cardsInHand.map((c) => c.name)).to.have.members([event1.name, event2.name]);
      expect(parkedBatchTailLength(player)).eq(0);
      expect(player.getWaitingFor()?.title).is.not.eq(RETURN_EVENTS);
    });
  }

  it('does NOT re-ask the pre-collected plant target when the REDS TAX jumps the queue', () => {
    // The widest reach of this class: `Priority.COST` is the FIRST thing in the
    // ladder, so under Reds every card that raises a global parameter puts a
    // payment prompt in front of its own pre-collected step — 11 of the 12
    // reachable in-scope cards are asteroids/comets exactly like this one.
    const [game, player, opponent] = testGame(2, {turmoilExtension: true});
    setRulingParty(game, PartyName.REDS);
    player.megaCredits = 100;
    // Heat-as-M€ (Helion) is what makes the tax a QUESTION rather than a silent
    // deduction — see the payment class in docs/claude/action-prompt-audit.md.
    player.heat = 10;
    player.canUseHeatAsMegaCredits = true;
    opponent.plants = 8;
    const asteroid = new Asteroid();
    player.cardsInHand = [asteroid];
    player.takeAction();

    replayBatch(player, playBatch(player, asteroid, [{type: 'or', index: 0, response: {type: 'option'}}]));

    expect(player.getWaitingFor()?.type).eq('payment');
    expect(parkedBatchTailLength(player)).eq(1);
    expect(opponent.plants, 'the attack has not run yet').eq(8);

    player.process({type: 'payment', payment: Payment.of({megacredits: 3})});
    drainBatchTail(player);

    expect(opponent.plants, 'the target chosen in the play modal was used').eq(5);
    expect(parkedBatchTailLength(player)).eq(0);
  });

  it('DROPS a response the live prompt itself refuses (a genuine divergence, not a queue jump)', () => {
    const {player, astra, event1} = astraGame();

    // The same question is being asked, and the pre-collected answer names a
    // card that is not a candidate: the preview is stale, so the player has to
    // answer for real — holding this response would risk landing it on an
    // unrelated card prompt later in the action.
    replayBatch(player, playBatch(player, astra, [{type: 'card', cards: [CardName.ANTS]}]));

    cast(player.getWaitingFor(), SelectCard);
    expect(parkedBatchTailLength(player)).eq(0);
    expect(player.cardsInHand.map((c) => c.name)).to.not.include(event1.name);
  });

  it('expires the parked choice with the action it was collected for', () => {
    const {player, astra, event1, event2} = astraGame('olympus');

    replayBatch(player, playBatch(player, astra, [{type: 'card', cards: [event1.name, event2.name]}]));
    expect(parkedBatchTailLength(player)).eq(1);

    // `takeAction` runs once the deferred queue has drained — the action is
    // over, so an answer that never found its prompt must not survive into the
    // next one.
    clearBatchTail(player);
    expect(parkedBatchTailLength(player)).eq(0);
  });

  it('rethrows when the FIRST response fails — that is a real error, not a queue jump', () => {
    const {player} = astraGame();

    expect(() => replayBatch(player, [{type: 'card', cards: [CardName.ANTS]}])).to.throw();
    expect(parkedBatchTailLength(player)).eq(0);
  });

  /**
   * THE ADDRESSED STAGED CELL — the interleaved-placement bug class.
   *
   * A staged play picks the CELL before the batch submits, so the space
   * response is the batch's tail — and the first SelectSpace the server
   * surfaces is not always the card's own placement: `global.temperature`
   * executes SYNCHRONOUSLY at play time and a raise past 0°C defers a bonus
   * ocean at `PLACE_OCEAN_TILE`, strictly ahead of the card's DEFAULT-priority
   * tile. Untyped, the tail was either CONSUMED by the bonus ocean (an
   * ocean-placing card — same legal set) or DROPPED as a stale divergence (a
   * land tile — «Space not available» with matching types), and the player was
   * asked to place the SAME tile again («Ядерная зона» placed, vanished,
   * re-asked). The address (`stagedFor` = the server's own
   * `SelectSpace.sourceCard`) makes «not my prompt» structural.
   */
  describe('addressed staged cell', () => {
    it('lands immediately when nothing interposes (Nuclear Zone, no threshold)', () => {
      const [game, player] = testGame(2);
      const nz = new NuclearZone();
      player.cardsInHand = [nz];
      player.megaCredits = 50;
      player.takeAction();
      const pin = game.board.getAvailableSpacesOnLand(player)[0].id;

      replayBatch(player, playBatch(player, nz, [{type: 'space', spaceId: pin, stagedFor: nz.name}]));

      expect(game.board.getSpaceOrThrow(pin).tile?.tileType).eq(TileType.NUCLEAR_ZONE);
      expect(parkedBatchTailLength(player)).eq(0);
    });

    it('PARKS the cell past the 0°C bonus ocean and auto-lands it after (Nuclear Zone at −4°C)', () => {
      const [game, player] = testGame(2);
      setTemperature(game, -4);
      const nz = new NuclearZone();
      player.cardsInHand = [nz];
      player.megaCredits = 50;
      player.takeAction();
      const pin = game.board.getAvailableSpacesOnLand(player)[0].id;

      replayBatch(player, playBatch(player, nz, [{type: 'space', spaceId: pin, stagedFor: nz.name}]));

      // The temperature raise's bonus ocean is in front — and it is NOT ours.
      const ocean = cast(player.getWaitingFor(), SelectSpace);
      expect(ocean.sourceCard, 'the threshold ocean carries no sourceCard').is.undefined;
      expect(game.board.getSpaceOrThrow(pin).tile, 'nothing placed on the pin yet').is.undefined;
      expect(parkedBatchTailLength(player)).eq(1);
      expect(parkedStagedPlacement(player)).deep.eq({card: nz.name, spaceId: pin});

      // The player answers the ocean; the pinned Nuclear Zone lands with it —
      // no re-ask, upstream prompt order untouched.
      player.process({type: 'space', spaceId: ocean.spaces[0].id});
      drainBatchTail(player);

      expect(game.board.getSpaceOrThrow(pin).tile?.tileType).eq(TileType.NUCLEAR_ZONE);
      expect(parkedBatchTailLength(player)).eq(0);
      expect(parkedStagedPlacement(player)).is.undefined;
      const after = player.getWaitingFor();
      expect(after instanceof SelectSpace && after.sourceCard === nz.name, 'the placement is never re-asked').is.false;
      const zones = game.board.spaces.filter((s) => s.tile?.tileType === TileType.NUCLEAR_ZONE);
      expect(zones, 'exactly ONE tile — no double placement').has.length(1);
    });

    it('is NOT consumed by the bonus ocean even when the cell is legal for it (Comet)', () => {
      const [game, player, opponent] = testGame(2);
      setTemperature(game, -2);
      opponent.plants = 0; // keep removeAnyPlants silent
      const comet = new Comet();
      player.cardsInHand = [comet];
      player.megaCredits = 50;
      player.takeAction();
      const oceanSpaces = game.board.getAvailableSpacesForOcean(player);
      const pin = oceanSpaces[0].id;
      const other = oceanSpaces[1].id;

      replayBatch(player, playBatch(player, comet, [{type: 'space', spaceId: pin, stagedFor: comet.name}]));

      // The bonus ocean would ACCEPT the pinned cell — the address refuses it.
      const bonus = cast(player.getWaitingFor(), SelectSpace);
      expect(bonus.sourceCard).is.undefined;
      expect(game.board.getSpaceOrThrow(pin).tile, 'the pin was not eaten by the bonus prompt').is.undefined;
      expect(parkedBatchTailLength(player)).eq(1);

      player.process({type: 'space', spaceId: other});
      drainBatchTail(player);

      expect(game.board.getSpaceOrThrow(pin).tile?.tileType).eq(TileType.OCEAN);
      expect(game.board.getOceanSpaces()).has.length(2);
      expect(parkedBatchTailLength(player)).eq(0);
    });

    it('drops the cell honestly when the interloper OCCUPIES it (bonus ocean placed on the pin)', () => {
      const [game, player, opponent] = testGame(2);
      setTemperature(game, -2);
      opponent.plants = 0;
      const comet = new Comet();
      player.cardsInHand = [comet];
      player.megaCredits = 50;
      player.takeAction();
      const pin = game.board.getAvailableSpacesForOcean(player)[0].id;

      replayBatch(player, playBatch(player, comet, [{type: 'space', spaceId: pin, stagedFor: comet.name}]));
      expect(parkedBatchTailLength(player)).eq(1);

      // The player puts the BONUS ocean on the very cell they had pinned —
      // their own placement must now be re-asked live, not auto-guessed.
      player.process({type: 'space', spaceId: pin});
      drainBatchTail(player);

      expect(parkedBatchTailLength(player)).eq(0);
      const reAsk = cast(player.getWaitingFor(), SelectSpace);
      expect(reAsk.sourceCard).eq(comet.name);
    });

    it('a manual answer to its own prompt SUPERSEDES the parked cell (never lands on the next same-card prompt)', () => {
      const [game, player, opponent] = testGame(2);
      setTemperature(game, -2);
      opponent.plants = 0;
      const gia = new GiantIceAsteroid();
      player.cardsInHand = [gia];
      player.megaCredits = 50;
      player.takeAction();
      const oceanSpaces = game.board.getAvailableSpacesForOcean(player);
      const pin = oceanSpaces[0].id;

      replayBatch(player, playBatch(player, gia, [{type: 'space', spaceId: pin, stagedFor: gia.name}]));
      expect(parkedBatchTailLength(player)).eq(1);

      // The queue advances OUTSIDE our route (an opponent's request): the
      // bonus ocean is answered with no drain, so the card's own first ocean
      // surfaces LIVE with the tail still parked.
      const bonus = cast(player.getWaitingFor(), SelectSpace);
      expect(bonus.sourceCard).is.undefined;
      player.process({type: 'space', spaceId: oceanSpaces[1].id});
      const own1 = cast(player.getWaitingFor(), SelectSpace);
      expect(own1.sourceCard).eq(gia.name);

      // The single-input route's order: expire → process → drain. The manual
      // answer supersedes the pin; ocean #2 is asked live, never auto-filled.
      expireSupersededStagedTail(player);
      player.process({type: 'space', spaceId: own1.spaces.find((s) => s.id !== pin)!.id});
      drainBatchTail(player);

      expect(parkedBatchTailLength(player)).eq(0);
      const own2 = cast(player.getWaitingFor(), SelectSpace);
      expect(own2.sourceCard).eq(gia.name);
      expect(game.board.getSpaceOrThrow(pin).tile, 'the superseded pin never landed anywhere').is.undefined;
    });

    it('a HAZARD cell chosen at staging places in ONE replay — the standing hazard is not staleness', () => {
      // The shipped regression this pins: «размещение поверх опасной зоны
      // получилось только со второго раза». The hazard stood on the cell WHEN
      // THE PLAYER PICKED IT — the dossier priced the cleanup — so a tile on
      // the pin is only staleness when it APPEARED during the parked window,
      // never when it was the very thing the player chose to pay for.
      const [game, player] = testGame(2, {aresExtension: true, aresHazards: false});
      const nz = new NuclearZone();
      player.cardsInHand = [nz];
      player.megaCredits = 50;
      const pin = game.board.getAvailableSpacesOnLand(player)[0];
      AresHazards.putHazardAt(game, pin, TileType.DUST_STORM_MILD);
      player.takeAction();
      const before = player.megaCredits;

      replayBatch(player, playBatch(player, nz, [{type: 'space', spaceId: pin.id, stagedFor: nz.name}]));

      expect(game.board.getSpaceOrThrow(pin.id).tile?.tileType,
        'the tile lands over the hazard on the FIRST confirm').eq(TileType.NUCLEAR_ZONE);
      expect(parkedBatchTailLength(player)).eq(0);
      expect(player.megaCredits, 'card cost + the 8 M€ hazard cleanup the player saw in the dossier')
        .eq(before - player.getCardCost(nz) - 8);
    });

    it('a hazard standing at staging survives the PARK too (interposer answered → auto-lands over it)', () => {
      const [game, player] = testGame(2, {aresExtension: true, aresHazards: false});
      setTemperature(game, -4);
      const nz = new NuclearZone();
      player.cardsInHand = [nz];
      player.megaCredits = 50;
      const pin = game.board.getAvailableSpacesOnLand(player)[0];
      AresHazards.putHazardAt(game, pin, TileType.DUST_STORM_MILD);
      player.takeAction();

      replayBatch(player, playBatch(player, nz, [{type: 'space', spaceId: pin.id, stagedFor: nz.name}]));

      // Parked behind the 0°C bonus ocean, hazard still standing.
      const ocean = cast(player.getWaitingFor(), SelectSpace);
      expect(ocean.sourceCard).is.undefined;
      expect(parkedBatchTailLength(player)).eq(1);

      player.process({type: 'space', spaceId: ocean.spaces[0].id});
      drainBatchTail(player);

      expect(game.board.getSpaceOrThrow(pin.id).tile?.tileType,
        'the pin auto-lands over the hazard the player chose to clear').eq(TileType.NUCLEAR_ZONE);
      expect(parkedBatchTailLength(player)).eq(0);
    });

    it('a hazard that APPEARS on the pin during the park drops it — the toll was never seen', () => {
      const [game, player] = testGame(2, {aresExtension: true, aresHazards: false});
      setTemperature(game, -4);
      const nz = new NuclearZone();
      player.cardsInHand = [nz];
      player.megaCredits = 50;
      const pin = game.board.getAvailableSpacesOnLand(player)[0];
      player.takeAction();

      replayBatch(player, playBatch(player, nz, [{type: 'space', spaceId: pin.id, stagedFor: nz.name}]));
      const ocean = cast(player.getWaitingFor(), SelectSpace);
      expect(parkedBatchTailLength(player)).eq(1);

      // The world moves while the interloper stands: an erosion spawns on the
      // very cell the player pinned — a cost they never saw.
      AresHazards.putHazardAt(game, game.board.getSpaceOrThrow(pin.id), TileType.EROSION_MILD);

      player.process({type: 'space', spaceId: ocean.spaces[0].id});
      drainBatchTail(player);

      expect(parkedBatchTailLength(player)).eq(0);
      expect(game.board.getSpaceOrThrow(pin.id).tile?.tileType,
        'the pin must NOT auto-place over a hazard the player never saw').eq(TileType.EROSION_MILD);
      const reAsk = cast(player.getWaitingFor(), SelectSpace);
      expect(reAsk.sourceCard, 'the placement is re-asked live, with the hazard visible').eq(nz.name);
    });

    it('an ACTION-deferred ocean carries its sourceCard (the address has a prompt to match)', () => {
      const [game, player] = testGame(2);
      const aquifer = new AquiferPumping();
      player.playedCards.push(aquifer);
      player.megaCredits = 20;
      aquifer.action(player);
      // The payment auto-resolves (plain M€, no alternates) and the ocean
      // prompt surfaces in the same drain.
      runAllActions(game);
      const prompt = cast(player.getWaitingFor(), SelectSpace);
      expect(prompt.sourceCard).eq(aquifer.name);
    });
  });

  /**
   * THE ADDRESSED STAGED RESOLUTION — the cell's law, generalized to `party`.
   *
   * A card that places a delegate by being PLAYED (Turmoil Redux TR03) has its
   * resolution picked before the play batch is submitted, so the party answer
   * is the batch's tail. The type alone cannot tell whose question a
   * `SelectParty` is: the chairman's seat is one too, and «Greens» answered
   * there would choose which resolution GIVES UP a delegate. The address
   * (`stagedFor`) matches only a GRANT whose `choiceContext.source.card` is
   * that card; everything else parks the tail untried.
   */
  describe('addressed staged resolution (party)', () => {
    const G = PartyName.GREENS;
    const M = PartyName.MARS;
    const I = PartyName.INDUSTRIALISTS;

    type Staged = {game: IGame, player: TestPlayer, parliament: Parliament, card: IProjectCard, seatAnswers: Array<PartyName>};

    /**
     * A Redux table (the Greens' · Mars First's · the Industrialists' quiet
     * resolutions) and a card in hand whose play defers the shared delegate
     * step — behind `before`, a prompt the same play raises AHEAD of it.
     */
    function stagedGame(before?: (player: IPlayer, state: Staged) => void): Staged {
      const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
      game.phase = Phase.ACTION;
      const parliament = game.parliament!;
      ([G, M, I] as const).forEach((party, i) => seatResolution(parliament, i, quietResolutionOf(party)));
      const state = {game, player, parliament, seatAnswers: []} as unknown as Staged;
      const card = fakeCard({
        name: 'A card that adds a delegate' as CardName,
        cost: 4,
        play: (p: IPlayer) => {
          before?.(p, state);
          p.game.defer(new PlaceDelegatesOnResolution(p, 1, {kind: 'card', card: card.name}, {support: 3}));
          return undefined;
        },
      });
      state.card = card;
      player.cardsInHand = [card];
      player.megaCredits = 50;
      player.takeAction();
      return state;
    }

    function tailOf(state: Staged, party: PartyName): InputResponse {
      return {type: 'party', partyName: party, stagedFor: state.card.name};
    }

    function votes(state: Staged, party: PartyName): number {
      return state.parliament.votesOf(state.player, state.parliament.slotOf(party as never)!);
    }

    /** A two-way choice the play raises first (any `or` a triggered effect would ask). */
    function interposeChoice(onAnswer?: (state: Staged) => void) {
      return (p: IPlayer, state: Staged) => {
        p.defer(() => new OrOptions(
          new SelectOption('one').andThen(() => {
            onAnswer?.(state);
            return undefined;
          }),
          new SelectOption('two'),
        ), Priority.COST);
      };
    }

    /** The chairman's seat — a `SelectParty` that is NOT a grant — raised ahead of the card's own question. */
    function interposeSeat(p: IPlayer, state: Staged) {
      p.defer(() => new SelectParty('Choose which of your resolutions gives up a delegate for the chairman seat', 'Take', [G, M, I])
        .markVotePrompt({source: 'chairman-seat', cost: 0})
        .andThen((party) => {
          state.seatAnswers.push(party);
          return undefined;
        }), Priority.COST);
    }

    it('lands at once when nothing interposes: the delegate, then the party\'s support', () => {
      const state = stagedGame();
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
      expect(votes(state, M)).eq(1);
      expect(state.parliament.popularSupportOf(M)).eq(3);
      expect(parkedBatchTailLength(state.player)).eq(0);
      expect(state.player.getWaitingFor() instanceof SelectParty, 'the resolution is never asked again').is.false;
    });

    it('PARKS behind a prompt that jumped the queue and auto-lands once it is answered', () => {
      const state = stagedGame(interposeChoice());
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
      cast(state.player.getWaitingFor(), OrOptions);
      expect(parkedBatchTailLength(state.player), 'parked, untried').eq(1);
      expect(votes(state, M)).eq(0);
      expect(parkedStagedPlacement(state.player), 'a staged resolution is not a staged CELL').is.undefined;

      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      drainBatchTail(state.player);

      expect(votes(state, M)).eq(1);
      expect(state.parliament.popularSupportOf(M)).eq(3);
      expect(parkedBatchTailLength(state.player)).eq(0);
      expect(state.player.getWaitingFor() instanceof SelectParty).is.false;
    });

    it('the CHAIRMAN\'S SEAT in front of the card\'s own question does NOT eat the tail', () => {
      const state = stagedGame(interposeSeat);
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
      const seat = cast(state.player.getWaitingFor(), SelectParty);
      expect(seat.votePrompt?.source).eq('chairman-seat');
      expect(state.seatAnswers, 'the seat was not answered by the staged resolution').deep.eq([]);
      expect(parkedBatchTailLength(state.player)).eq(1);

      // A drain while the seat stands leaves the tail parked, untried.
      drainBatchTail(state.player);
      expect(state.seatAnswers).deep.eq([]);
      expect(parkedBatchTailLength(state.player)).eq(1);

      // The player answers the seat for real; the resolution then lands on its own prompt.
      state.player.process({type: 'party', partyName: G});
      drainBatchTail(state.player);
      expect(state.seatAnswers).deep.eq([G]);
      expect(votes(state, M)).eq(1);
      expect(votes(state, G), 'the seat\'s answer placed nothing').eq(0);
      expect(parkedBatchTailLength(state.player)).eq(0);
    });

    it('a COLONY\'s grant is another giver\'s question: the tail parks past it', () => {
      const state = stagedGame((p) => {
        p.game.defer(new PlaceDelegatesOnResolution(p, 1, colonySource(ColonyName.VENUS_REDUX)), Priority.COST);
      });
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
      const grant = cast(state.player.getWaitingFor(), SelectParty);
      expect(grant.choiceContext?.source.kind).eq('colony');
      expect(parkedBatchTailLength(state.player)).eq(1);
      expect(votes(state, M)).eq(0);

      state.player.process({type: 'party', partyName: I});
      drainBatchTail(state.player);
      expect(votes(state, I), 'the colony\'s delegate went where the player sent it').eq(1);
      expect(votes(state, M), 'the card\'s delegate where it was staged').eq(1);
      expect(state.parliament.popularSupportOf(M)).eq(3);
      expect(state.parliament.popularSupportOf(I), 'a colony\'s grant pays no support').eq(0);
    });

    it('the party LEFT the voting area while parked: the tail is dropped and the question stands live', () => {
      const state = stagedGame(interposeChoice((s) => {
        s.parliament.slots = s.parliament.slots.filter((slot) => s.parliament.resolutionOf(slot.instance).party !== M);
      }));
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
      expect(parkedBatchTailLength(state.player)).eq(1);

      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      drainBatchTail(state.player);

      expect(parkedBatchTailLength(state.player), 'stale — dropped, never held for a later prompt').eq(0);
      const live = cast(state.player.getWaitingFor(), SelectParty);
      expect(live.votePrompt?.source).eq('grant');
      expect(live.choiceContext?.source.card).eq(state.card.name);
      expect(live.parties).deep.eq([G, I]);
      expect(state.parliament.votesOf(state.player), 'nothing was placed by the stale pick').eq(0);
    });

    it('a manual answer to its own prompt SUPERSEDES the parked resolution', () => {
      const state = stagedGame(interposeChoice());
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
      expect(parkedBatchTailLength(state.player)).eq(1);

      // The queue advances OUTSIDE our drain window (an opponent's request):
      // the card's own question surfaces live and the player answers it by hand.
      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      const live = cast(state.player.getWaitingFor(), SelectParty);
      expect(live.choiceContext?.source.card).eq(state.card.name);
      expireSupersededStagedTail(state.player);
      expect(parkedBatchTailLength(state.player)).eq(0);
      state.player.process({type: 'party', partyName: G});
      drainBatchTail(state.player);
      expect(votes(state, G)).eq(1);
      expect(votes(state, M), 'the superseded pick never lands').eq(0);
    });

    it('expires with the action it was collected for', () => {
      const state = stagedGame(interposeChoice());
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
      expect(parkedBatchTailLength(state.player)).eq(1);
      clearBatchTail(state.player);
      expect(parkedBatchTailLength(state.player)).eq(0);
    });

    it('an UNADDRESSED party answer replays positionally, exactly as before', () => {
      // …onto the grant it was (positionally) meant for:
      const direct = stagedGame();
      replayBatch(direct.player, playBatch(direct.player, direct.card, [{type: 'party', partyName: M}]));
      expect(votes(direct, M)).eq(1);
      // …and onto whatever `SelectParty` stands first — which is WHY a staged door must address its tail.
      const seat = stagedGame(interposeSeat);
      replayBatch(seat.player, playBatch(seat.player, seat.card, [{type: 'party', partyName: M}]));
      expect(seat.seatAnswers, 'the positional answer went to the seat').deep.eq([M]);
      expect(parkedBatchTailLength(seat.player)).eq(0);
    });

    /*
     * …AND THE HEAD MAY BE A CARD'S ACTION (Turmoil Redux TR15 Martian Census: «spend 3 data from here to
     * add a delegate to a resolution»). The console stages the vote from «Действия карт» exactly as from the
     * hand: the batch is `[perform the card's action, its branch B, {party, stagedFor}]`, and the address is
     * the same — the grant whose giver is the card.
     */
    describe('…with an ACTION head (a blue card\'s staged vote)', () => {
      /** Martian Census on the table with 3 data, its action unused; `interpose` raises the seat in the grant's drain. */
      function actionGame(interpose?: (p: IPlayer, state: Staged) => void): Staged & {census: MartianCensus} {
        const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
        game.phase = Phase.ACTION;
        const parliament = game.parliament!;
        ([G, M, I] as const).forEach((party, i) => seatResolution(parliament, i, quietResolutionOf(party)));
        const census = new MartianCensus();
        census.resourceCount = 3;
        player.playedCards.push(census);
        const state = {game, player, parliament, card: census, census, seatAnswers: []} as unknown as Staged & {census: MartianCensus};
        if (interpose !== undefined) {
          // The seat is raised in the SAME drain as the card's grant, ahead of it (the shape a triggered
          // chairman seat would take) — the grant's own deferral is the hook.
          const defer = game.defer.bind(game);
          game.defer = ((action: Parameters<IGame['defer']>[0], priority?: Priority) => {
            if (action instanceof PlaceDelegatesOnResolution) {
              interpose(player, state);
            }
            return defer(action, priority);
          }) as IGame['defer'];
        }
        player.takeAction();
        return state;
      }

      function actionBatch(state: Staged & {census: MartianCensus}, tail: ReadonlyArray<InputResponse>): Array<InputResponse> {
        const menu = cast(state.player.getWaitingFor(), OrOptions);
        const perform = menu.options.findIndex((o) => o.title === 'Perform an action from a played card');
        expect(perform, 'the action menu offers the card action').gte(0);
        return [
          {type: 'or', index: perform, response: {type: 'card', cards: [CardName.MARTIAN_CENSUS]}},
          // Branch B — «spend 3 data → a delegate» — the second option of the card's OrOptions.
          {type: 'or', index: 1, response: {type: 'option'}},
          ...tail,
        ];
      }

      it('lands at once: the data leave, the delegate lands on the staged resolution, nothing is asked again', () => {
        const state = actionGame();
        replayBatch(state.player, actionBatch(state, [tailOf(state, M)]));
        expect(votes(state, M)).eq(1);
        expect(state.census.resourceCount).eq(0);
        expect(state.parliament.popularSupportOf(M), 'the census pays no support').eq(0);
        expect(state.player.actionsThisGeneration.has(CardName.MARTIAN_CENSUS)).is.true;
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectParty, 'the resolution is never asked again').is.false;
      });

      it('the CHAIRMAN\'S SEAT in front of the action\'s grant does NOT eat the tail — it parks, then lands', () => {
        const state = actionGame(interposeSeat);
        replayBatch(state.player, actionBatch(state, [tailOf(state, M)]));
        const seat = cast(state.player.getWaitingFor(), SelectParty);
        expect(seat.votePrompt?.source).eq('chairman-seat');
        expect(state.seatAnswers).deep.eq([]);
        expect(parkedBatchTailLength(state.player)).eq(1);
        expect(state.census.resourceCount, 'nothing paid while the tail is parked').eq(3);

        state.player.process({type: 'party', partyName: G});
        drainBatchTail(state.player);
        expect(state.seatAnswers).deep.eq([G]);
        expect(votes(state, M)).eq(1);
        expect(votes(state, G), 'the seat\'s answer placed nothing').eq(0);
        expect(state.census.resourceCount).eq(0);
        expect(parkedBatchTailLength(state.player)).eq(0);
      });
    });

    /*
     * …AND THE PARTY MAY BE A POPULAR SUPPORT AREA (Turmoil Redux TR12 Party Sanctions: «discard all neutral
     * delegates from ONE Popular Support Area of your choice»). The same addressed tail — the card's own party
     * question is now the AREA pick (`supportPrompt`, `DiscardPopularSupport`) — and the same refusals: the
     * chairman's seat in front of it parks the tail, never answers it.
     */
    describe('…a POPULAR SUPPORT AREA (a card that strips one)', () => {
      type Sanction = Staged & {walked: number};

      function sanctionGame(interpose?: (p: IPlayer, state: Staged) => void): Sanction {
        const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
        game.phase = Phase.ACTION;
        const parliament = game.parliament!;
        ([G, M, I] as const).forEach((party, i) => seatResolution(parliament, i, quietResolutionOf(party)));
        for (const party of REDUX_PARTIES) {
          parliament.popularSupport.set(party, 0);
        }
        parliament.popularSupport.set(M, 3);
        parliament.popularSupport.set(G, 1);
        const state = {game, player, parliament, seatAnswers: [], walked: 0} as unknown as Sanction;
        const card = fakeCard({
          name: 'A card that strips an area' as CardName,
          cost: 2,
          play: (p: IPlayer) => {
            interpose?.(p, state);
            p.game.defer(new DiscardPopularSupport(p, {kind: 'card', card: card.name}, () => {
              state.walked++;
            }));
            return undefined;
          },
        });
        state.card = card;
        player.cardsInHand = [card];
        player.megaCredits = 50;
        player.takeAction();
        return state;
      }

      it('lands at once: the area empties, the continuation runs, nothing is asked again', () => {
        const state = sanctionGame();
        const supply = state.parliament.neutralSupply();
        replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
        expect(state.parliament.popularSupportOf(M)).eq(0);
        expect(state.parliament.popularSupportOf(G)).eq(1);
        expect(state.parliament.neutralSupply()).eq(supply + 3);
        expect(state.walked, 'the card\'s next effect ran inside the same answer').eq(1);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectParty, 'the area is never asked again').is.false;
      });

      it('the CHAIRMAN\'S SEAT in front of the area pick does NOT eat the tail — it parks, then lands', () => {
        const state = sanctionGame(interposeSeat);
        replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
        const seat = cast(state.player.getWaitingFor(), SelectParty);
        expect(seat.votePrompt?.source).eq('chairman-seat');
        expect(state.seatAnswers).deep.eq([]);
        expect(parkedBatchTailLength(state.player)).eq(1);
        expect(state.parliament.popularSupportOf(M), 'nothing discarded while the tail is parked').eq(3);

        state.player.process({type: 'party', partyName: G});
        drainBatchTail(state.player);
        expect(state.seatAnswers).deep.eq([G]);
        expect(state.parliament.popularSupportOf(M)).eq(0);
        expect(state.parliament.popularSupportOf(G), 'the seat\'s answer discarded nothing').eq(1);
        expect(state.walked).eq(1);
        expect(parkedBatchTailLength(state.player)).eq(0);
      });

      it('ANOTHER card\'s area pick is another giver\'s question: the tail parks past it', () => {
        const state = sanctionGame((p) => {
          p.game.defer(new DiscardPopularSupport(p, {kind: 'card', card: CardName.ANTS}), Priority.COST);
        });
        replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, M)]));
        const other = cast(state.player.getWaitingFor(), SelectParty);
        expect(other.choiceContext?.source.card).eq(CardName.ANTS);
        expect(parkedBatchTailLength(state.player)).eq(1);
        expect(state.parliament.popularSupportOf(M)).eq(3);

        state.player.process({type: 'party', partyName: G});
        drainBatchTail(state.player);
        expect(state.parliament.popularSupportOf(G), 'the other pick went where the player sent it').eq(0);
        expect(state.parliament.popularSupportOf(M), 'the staged pick where it was staged').eq(0);
        expect(parkedBatchTailLength(state.player)).eq(0);
      });
    });

    it('the wire validator accepts both forms and nothing else', () => {
      expect(isSelectPartyResponse({type: 'party', partyName: M})).is.true;
      expect(isSelectPartyResponse({type: 'party', partyName: M, stagedFor: CardName.ANTS})).is.true;
      expect(isSelectPartyResponse({type: 'party', partyName: M, extra: 1} as unknown as InputResponse)).is.false;
      expect(isSelectPartyResponse({type: 'party', stagedFor: CardName.ANTS} as unknown as InputResponse)).is.false;
    });
  });

  describe('addressed staged colony', () => {
    type Staged = {game: IGame, player: TestPlayer, card: IProjectCard, luna: Luna, ceres: Ceres, europa: Europa};

    /**
     * A colonies table (Luna at 2, Ceres at 3, Europa at 1) and a card in hand
     * whose play defers the shared «move the chosen tile's marker to its top»
     * step — behind `before`, a prompt the same play raises AHEAD of it.
     */
    function stagedGame(before?: (player: IPlayer, state: Staged) => void): Staged {
      const [game, player] = testGame(2, {coloniesExtension: true});
      const luna = new Luna();
      const ceres = new Ceres();
      const europa = new Europa();
      game.colonies = [luna, ceres, europa];
      luna.trackPosition = 2;
      ceres.trackPosition = 3;
      europa.trackPosition = 1;
      const state = {game, player, luna, ceres, europa} as unknown as Staged;
      const card = fakeCard({
        name: 'A card that sets a colony track' as CardName,
        cost: 5,
        play: (p: IPlayer) => {
          before?.(p, state);
          p.game.defer(new MaximizeColonyTrack(p, {kind: 'card', card: card.name}));
          return undefined;
        },
      });
      state.card = card;
      player.cardsInHand = [card];
      player.megaCredits = 50;
      player.takeAction();
      return state;
    }

    function tailOf(state: Staged, colony: ColonyName): InputResponse {
      return {type: 'colony', colonyName: colony, stagedFor: state.card.name};
    }

    /** Another giver's colony question — a BUILD — raised by the same play ahead of the card's own. */
    function interposeBuild(p: IPlayer) {
      p.game.defer(new BuildColony(p), Priority.COST);
    }

    /** A two-way choice the play raises first (any `or` a triggered effect would ask). */
    function interposeChoice(onAnswer?: (state: Staged) => void) {
      return (p: IPlayer, state: Staged) => {
        p.defer(() => new OrOptions(
          new SelectOption('one').andThen(() => {
            onAnswer?.(state);
            return undefined;
          }),
          new SelectOption('two'),
        ), Priority.COST);
      };
    }

    it('lands at once when nothing interposes: the marker stands at the top', () => {
      const state = stagedGame();
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, ColonyName.LUNA)]));
      expect(state.luna.trackPosition).eq(6);
      expect(parkedBatchTailLength(state.player)).eq(0);
      expect(state.player.getWaitingFor() instanceof SelectColony, 'the tile is never asked again').is.false;
    });

    it('a BUILD in front of the card\'s own question does NOT eat the tail — it parks untried and lands after', () => {
      const state = stagedGame(interposeBuild);
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, ColonyName.LUNA)]));
      const build = cast(state.player.getWaitingFor(), SelectColony);
      expect(build.choiceContext?.source.card, 'the build names no card of ours').is.undefined;
      expect(state.luna.colonies, 'no colony was built by the staged answer').deep.eq([]);
      expect(state.luna.trackPosition).eq(2);
      expect(parkedBatchTailLength(state.player)).eq(1);

      // A drain while the build stands leaves the tail parked, untried.
      drainBatchTail(state.player);
      expect(state.luna.colonies).deep.eq([]);
      expect(parkedBatchTailLength(state.player)).eq(1);

      // The player answers the build for real (Ceres); the tile then lands on its own prompt.
      state.player.process({type: 'colony', colonyName: ColonyName.CERES});
      drainBatchTail(state.player);
      expect(state.ceres.colonies).deep.eq([state.player.id]);
      expect(state.luna.trackPosition, 'the staged tile went to its top').eq(6);
      expect(state.ceres.trackPosition, 'the build moved its own track only by the build rule').eq(3);
      expect(parkedBatchTailLength(state.player)).eq(0);
      expect(state.player.getWaitingFor() instanceof SelectColony).is.false;
    });

    it('PARKS behind a prompt of another type and auto-lands once it is answered', () => {
      const state = stagedGame(interposeChoice());
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, ColonyName.EUROPA)]));
      cast(state.player.getWaitingFor(), OrOptions);
      expect(parkedBatchTailLength(state.player)).eq(1);
      expect(parkedStagedPlacement(state.player), 'a staged colony is not a staged CELL').is.undefined;
      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      drainBatchTail(state.player);
      expect(state.europa.trackPosition).eq(6);
      expect(parkedBatchTailLength(state.player)).eq(0);
    });

    it('the track MOVED while parked but the tile is still a candidate — it lands, the steps re-read at the answer', () => {
      const state = stagedGame(interposeChoice((s) => {
        s.luna.trackPosition = 4;
      }));
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, ColonyName.LUNA)]));
      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      drainBatchTail(state.player);
      expect(state.luna.trackPosition).eq(6);
      const moved = state.game.events.events.filter((e) => e.type === 'colony-track-moved');
      expect(moved.map((e) => e.impact.colonyTrackMove)).deep.eq([{colony: ColonyName.LUNA, before: 4, after: 6}]);
    });

    it('the tile REACHED its top while parked: the tail is dropped and the question stands live — never a fall', () => {
      const state = stagedGame(interposeChoice((s) => {
        s.luna.trackPosition = 6;
      }));
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, ColonyName.LUNA)]));
      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      drainBatchTail(state.player);
      expect(parkedBatchTailLength(state.player), 'stale — dropped, never held for a later prompt').eq(0);
      const live = cast(state.player.getWaitingFor(), SelectColony);
      expect(live.choiceContext?.source.card).eq(state.card.name);
      expect(live.colonies.map((c) => c.name)).deep.eq([ColonyName.CERES, ColonyName.EUROPA]);
    });

    it('a manual answer to its own prompt SUPERSEDES the parked tile', () => {
      const state = stagedGame(interposeChoice());
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, ColonyName.LUNA)]));
      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      const live = cast(state.player.getWaitingFor(), SelectColony);
      expect(live.choiceContext?.source.card).eq(state.card.name);
      expireSupersededStagedTail(state.player);
      expect(parkedBatchTailLength(state.player)).eq(0);
      state.player.process({type: 'colony', colonyName: ColonyName.CERES});
      drainBatchTail(state.player);
      expect(state.ceres.trackPosition).eq(6);
      expect(state.luna.trackPosition, 'the superseded pick never lands').eq(2);
    });

    it('expires with the action it was collected for', () => {
      const state = stagedGame(interposeChoice());
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state, ColonyName.LUNA)]));
      expect(parkedBatchTailLength(state.player)).eq(1);
      clearBatchTail(state.player);
      expect(parkedBatchTailLength(state.player)).eq(0);
    });

    it('an UNADDRESSED colony answer replays positionally, exactly as before', () => {
      // …onto the pick it was (positionally) meant for:
      const direct = stagedGame();
      replayBatch(direct.player, playBatch(direct.player, direct.card, [{type: 'colony', colonyName: ColonyName.LUNA}]));
      expect(direct.luna.trackPosition).eq(6);
      // …and onto whatever `SelectColony` stands first — which is WHY a staged door must address its tail.
      const build = stagedGame(interposeBuild);
      replayBatch(build.player, playBatch(build.player, build.card, [{type: 'colony', colonyName: ColonyName.LUNA}]));
      expect(build.luna.colonies, 'the positional answer BUILT a colony').deep.eq([build.player.id]);
    });

    /*
     * THE REPLACEMENT (Turmoil Redux TR10 Fringe Colony) — the fourth form of
     * the colony answer rides the SAME addressed branch: `{colonyName,
     * replaces, stagedFor}` lands only on the card's own `replace` prompt.
     */
    describe('the replacement — {colonyName, replaces, stagedFor}', () => {
      type Swap = {game: IGame, player: TestPlayer, other: TestPlayer, card: IProjectCard, luna: Luna, ceres: Ceres, europa: Europa, io: Io};

      /** In play: Luna, Ceres, Europa (all empty). The reserve: Io. A card whose play defers the shared replacement step. */
      function swapGame(before?: (player: IPlayer, state: Swap) => void): Swap {
        const [game, player, other] = testGame(2, {coloniesExtension: true});
        const luna = new Luna();
        const ceres = new Ceres();
        const europa = new Europa();
        const io = new Io();
        game.colonies = [luna, ceres, europa];
        game.discardedColonies = [io];
        const state = {game, player, other, luna, ceres, europa, io} as unknown as Swap;
        const card = fakeCard({
          name: 'A card that replaces a colony tile' as CardName,
          cost: 5,
          play: (p: IPlayer) => {
            before?.(p, state);
            p.game.defer(new ReplaceColonyTile(p, {kind: 'card', card: card.name}, {build: true}));
            return undefined;
          },
        });
        state.card = card;
        player.cardsInHand = [card];
        player.megaCredits = 50;
        player.takeAction();
        return state;
      }

      function swapTail(state: Swap, replaces: ColonyName): InputResponse {
        return {type: 'colony', colonyName: ColonyName.IO, replaces, stagedFor: state.card.name};
      }

      function names(state: Swap): Array<ColonyName> {
        return state.game.colonies.map((c) => c.name);
      }

      it('lands at once when nothing interposes: the tile is swapped in place and the colony built — never asked again', () => {
        const state = swapGame();
        replayBatch(state.player, playBatch(state.player, state.card, [swapTail(state, ColonyName.CERES)]));
        expect(names(state)).deep.eq([ColonyName.LUNA, ColonyName.IO, ColonyName.EUROPA]);
        expect(state.io.colonies).deep.eq([state.player.id]);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectColony).is.false;
      });

      it('a BUILD in front of the card\'s own question does NOT eat the tail — it parks untried and lands after', () => {
        const state = swapGame(interposeBuild);
        replayBatch(state.player, playBatch(state.player, state.card, [swapTail(state, ColonyName.CERES)]));
        const build = cast(state.player.getWaitingFor(), SelectColony);
        expect(build.rosterChange, 'another giver\'s colony question').is.undefined;
        expect(names(state), 'nothing was replaced by the staged answer').deep.eq([ColonyName.LUNA, ColonyName.CERES, ColonyName.EUROPA]);
        expect(parkedBatchTailLength(state.player)).eq(1);

        // The player builds on Luna for real; the card's own question is then asked and the tail lands on it.
        state.player.process({type: 'colony', colonyName: ColonyName.LUNA});
        drainBatchTail(state.player);
        expect(state.luna.colonies).deep.eq([state.player.id]);
        expect(names(state)).deep.eq([ColonyName.LUNA, ColonyName.IO, ColonyName.EUROPA]);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectColony).is.false;
      });

      it('the outgoing tile was TAKEN while parked: the tail is dropped and the question stands live with its reason — never a fall', () => {
        const state = swapGame(interposeBuild);
        replayBatch(state.player, playBatch(state.player, state.card, [swapTail(state, ColonyName.CERES)]));
        // The interposed build lands on the very tile the staged answer wanted to remove.
        state.player.process({type: 'colony', colonyName: ColonyName.CERES});
        drainBatchTail(state.player);
        expect(parkedBatchTailLength(state.player), 'stale — dropped, never held for a later prompt').eq(0);
        const live = cast(state.player.getWaitingFor(), SelectColony);
        expect(live.choiceContext?.source.card).eq(state.card.name);
        expect(live.rosterChange?.outgoing?.find((tile) => tile.colony === ColonyName.CERES)?.reason).eq(COLONY_TILE_HAS_COLONIES_REASON);
        expect(names(state)).deep.eq([ColonyName.LUNA, ColonyName.CERES, ColonyName.EUROPA]);
      });

      it('the incoming tile LEFT the reserve while parked: dropped, the question stands live', () => {
        const state = swapGame(interposeChoice((s) => {
          // A sibling effect seats Io into the game during the interloper.
          const swap = s as unknown as Swap;
          ColoniesHandler.seatColonyTile(swap.game, swap.other, swap.io);
          swap.game.discardedColonies.push(new Titan());
        }) as unknown as (player: IPlayer, state: Swap) => void);
        replayBatch(state.player, playBatch(state.player, state.card, [swapTail(state, ColonyName.CERES)]));
        state.player.process({type: 'or', index: 0, response: {type: 'option'}});
        drainBatchTail(state.player);
        expect(parkedBatchTailLength(state.player)).eq(0);
        const live = cast(state.player.getWaitingFor(), SelectColony);
        expect(live.colonies.map((c) => c.name), 'the reserve as it stands now').deep.eq([ColonyName.TITAN]);
        expect(names(state)).includes(ColonyName.CERES);
      });

      it('a manual answer to its own prompt SUPERSEDES the parked replacement', () => {
        const state = swapGame(interposeChoice() as unknown as (player: IPlayer, state: Swap) => void);
        replayBatch(state.player, playBatch(state.player, state.card, [swapTail(state, ColonyName.CERES)]));
        state.player.process({type: 'or', index: 0, response: {type: 'option'}});
        cast(state.player.getWaitingFor(), SelectColony);
        expireSupersededStagedTail(state.player);
        expect(parkedBatchTailLength(state.player)).eq(0);
        state.player.process({type: 'colony', colonyName: ColonyName.IO, replaces: ColonyName.EUROPA});
        drainBatchTail(state.player);
        expect(names(state), 'the live answer, not the superseded one').deep.eq([ColonyName.LUNA, ColonyName.CERES, ColonyName.IO]);
      });
    });

    /*
     * THE CITY ON A COLONY TILE (Turmoil Redux TR22 Nova City) — the pick that
     * PLACES A TILE rides the SAME addressed branch and the ORDINARY third
     * form of the answer: `{colonyName, stagedFor}` lands only on the card's
     * own `tileSite` prompt. No new response form exists for it.
     */
    describe('the city on a colony tile — {colonyName, stagedFor} on a `tileSite` prompt', () => {
      type Site = {game: IGame, player: TestPlayer, card: IProjectCard, luna: Luna, ceres: Ceres, europa: Europa, io: Io};

      /** In play: Luna, Ceres, Europa. The reserve: Io. A card whose play defers the shared «city on a colony tile» step. */
      function siteGame(before?: (player: IPlayer, state: Site) => void): Site {
        const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
        const luna = new Luna();
        const ceres = new Ceres();
        const europa = new Europa();
        const io = new Io();
        game.colonies = [luna, ceres, europa];
        game.discardedColonies = [io];
        const state = {game, player, luna, ceres, europa, io} as unknown as Site;
        const card = fakeCard({
          // The real card's NAME — the cell is the card's own row of the builder's table.
          name: CardName.NOVA_CITY,
          cost: 5,
          play: (p: IPlayer) => {
            before?.(p, state);
            p.game.defer(new PlaceCityOnColonyTile(p, card));
            return undefined;
          },
        });
        state.card = card;
        player.cardsInHand = [card];
        player.megaCredits = 50;
        player.takeAction();
        return state;
      }

      function siteTail(state: Site, colony: ColonyName): InputResponse {
        return {type: 'colony', colonyName: colony, stagedFor: state.card.name};
      }

      function cityCell(state: Site): Space {
        return state.game.board.getSpaceOrThrow(SpaceName.NOVA_CITY);
      }

      const asSite = (before: unknown) => before as (player: IPlayer, state: Site) => void;

      it('lands at once when nothing interposes: the city lies on the chosen tile — never asked again', () => {
        const state = siteGame();
        replayBatch(state.player, playBatch(state.player, state.card, [siteTail(state, ColonyName.LUNA)]));
        expect(state.luna.tiles).deep.eq([SpaceName.NOVA_CITY]);
        expect(cityCell(state).tile).deep.eq({tileType: TileType.CITY, card: CardName.NOVA_CITY});
        expect(cityCell(state).player).eq(state.player);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectColony, 'the tile is never asked again').is.false;
      });

      it('a BUILD in front of the card\'s own question does NOT eat the tail — it parks untried and lands after', () => {
        const state = siteGame(asSite(interposeBuild));
        replayBatch(state.player, playBatch(state.player, state.card, [siteTail(state, ColonyName.LUNA)]));
        const build = cast(state.player.getWaitingFor(), SelectColony);
        expect(build.tileSite, 'the build is another giver\'s question').is.undefined;
        expect(state.luna.colonies, 'no colony was built by the staged answer').deep.eq([]);
        expect(parkedBatchTailLength(state.player)).eq(1);
        state.player.process({type: 'colony', colonyName: ColonyName.CERES});
        drainBatchTail(state.player);
        expect(state.ceres.colonies).deep.eq([state.player.id]);
        expect(state.luna.tiles, 'the staged tile carries the city').deep.eq([SpaceName.NOVA_CITY]);
        expect(state.luna.colonies, 'a city is not a colony').deep.eq([]);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectColony).is.false;
      });

      it('PARKS behind a prompt of another type and auto-lands once it is answered', () => {
        const state = siteGame(asSite(interposeChoice()));
        replayBatch(state.player, playBatch(state.player, state.card, [siteTail(state, ColonyName.EUROPA)]));
        cast(state.player.getWaitingFor(), OrOptions);
        expect(parkedBatchTailLength(state.player)).eq(1);
        expect(cityCell(state).tile, 'nothing landed while parked').is.undefined;
        state.player.process({type: 'or', index: 0, response: {type: 'option'}});
        drainBatchTail(state.player);
        expect(state.europa.tiles).deep.eq([SpaceName.NOVA_CITY]);
        expect(parkedBatchTailLength(state.player)).eq(0);
      });

      it('the tile was REPLACED while parked (TR10): the tail is dropped and the question stands live with the table as it is', () => {
        const state = siteGame(asSite(interposeChoice((s) => {
          const site = s as unknown as Site;
          ColoniesHandler.replaceColonyTile(site.game, site.player, site.luna, site.io);
        })));
        replayBatch(state.player, playBatch(state.player, state.card, [siteTail(state, ColonyName.LUNA)]));
        state.player.process({type: 'or', index: 0, response: {type: 'option'}});
        drainBatchTail(state.player);
        expect(parkedBatchTailLength(state.player), 'stale — dropped, never held for a later prompt').eq(0);
        expect(cityCell(state).tile, 'nothing landed on a tile that left the game').is.undefined;
        expect(state.luna.tiles).deep.eq([]);
        const live = cast(state.player.getWaitingFor(), SelectColony);
        expect(live.choiceContext?.source.card).eq(state.card.name);
        expect(live.tileSite?.space).eq(SpaceName.NOVA_CITY);
        expect(live.colonies.map((c) => c.name)).deep.eq([ColonyName.IO, ColonyName.CERES, ColonyName.EUROPA]);
      });

      it('a manual answer to its own prompt SUPERSEDES the parked tile', () => {
        const state = siteGame(asSite(interposeChoice()));
        replayBatch(state.player, playBatch(state.player, state.card, [siteTail(state, ColonyName.LUNA)]));
        state.player.process({type: 'or', index: 0, response: {type: 'option'}});
        cast(state.player.getWaitingFor(), SelectColony);
        expireSupersededStagedTail(state.player);
        expect(parkedBatchTailLength(state.player)).eq(0);
        state.player.process({type: 'colony', colonyName: ColonyName.CERES});
        drainBatchTail(state.player);
        expect(state.ceres.tiles).deep.eq([SpaceName.NOVA_CITY]);
        expect(state.luna.tiles, 'the superseded pick never lands').deep.eq([]);
      });

      it('a `replaces` on this prompt is refused — the pick places a tile, it replaces none', () => {
        const state = siteGame();
        replayBatch(state.player, playBatch(state.player, state.card, []));
        const live = cast(state.player.getWaitingFor(), SelectColony);
        expect(() => live.process({type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES}))
          .to.throw('This colony pick does not replace a colony tile');
        expect(cityCell(state).tile).is.undefined;
      });
    });

    /*
     * THE BUILD (Turmoil Redux TR25 Exclusive Colony) — the SAME third form,
     * `{colonyName, stagedFor}`, landing on the card's own `buildSites`
     * prompt. The trap this address exists for is sharper here than anywhere:
     * a build of ANOTHER giver standing first is a `SelectColony` carrying
     * `buildSites` too. And a build has a TAIL of its own — the target of the
     * build bonus (Titan's floaters), pre-collected on the stage and replayed
     * BEHIND the colony, in order.
     */
    describe('the build — {colonyName, stagedFor} on a `buildSites` prompt', () => {
      type Build = {game: IGame, player: TestPlayer, other: TestPlayer, card: IProjectCard, luna: Luna, ceres: Ceres, titan: Titan, dirigibles: IProjectCard, station: IProjectCard};

      /**
       * In play: Luna at its printed limit (two of the rival's cubes and one
       * of the player's — BOTH lifted rules at once), Ceres empty, Titan
       * active with one cube of the player's. Two floater holders in the
       * tableau, so Titan's build bonus ASKS. The real card in hand.
       */
      function buildGame(before?: (player: IPlayer, state: Build) => void): Build {
        const [game, player, other] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
        const luna = new Luna();
        const ceres = new Ceres();
        const titan = new Titan();
        titan.isActive = true;
        game.colonies = [luna, ceres, titan];
        luna.colonies = [other.id, other.id, player.id];
        luna.trackPosition = 3;
        titan.colonies = [player.id];
        const dirigibles = new Dirigibles();
        const station = new JupiterFloatingStation();
        player.playedCards.push(dirigibles, station);
        const state = {game, player, other, luna, ceres, titan, dirigibles, station} as unknown as Build;
        const real = new ExclusiveColony();
        const card = fakeCard({
          // The real card's NAME and its real play — behind `before`, a prompt the same play raises AHEAD of it.
          name: real.name,
          cost: 10,
          play: (p: IPlayer) => {
            before?.(p, state);
            return real.bespokePlay(p);
          },
        });
        state.card = card;
        player.cardsInHand = [card];
        player.megaCredits = 50;
        player.takeAction();
        return state;
      }

      function buildTail(state: Build, colony: ColonyName): InputResponse {
        return {type: 'colony', colonyName: colony, stagedFor: state.card.name};
      }

      const asBuild = (before: unknown) => before as (player: IPlayer, state: Build) => void;

      it('lands at once when nothing interposes: the FOURTH cube stands, the bonus is paid — never asked again', () => {
        const state = buildGame();
        replayBatch(state.player, playBatch(state.player, state.card, [buildTail(state, ColonyName.LUNA)]));
        expect(state.luna.colonies).deep.eq([state.other.id, state.other.id, state.player.id, state.player.id]);
        expect(state.luna.trackPosition).eq(4);
        expect(state.player.production.megacredits, 'Luna\'s build bonus').eq(2);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectColony, 'the tile is never asked again').is.false;
      });

      it('[play, {colony}, {card}] lands WHOLE and IN ORDER: the cube first, then the bonus on the chosen card', () => {
        const state = buildGame();
        replayBatch(state.player, playBatch(state.player, state.card, [
          buildTail(state, ColonyName.TITAN),
          {type: 'card', cards: [state.station.name]},
        ]));
        expect(state.titan.colonies).deep.eq([state.player.id, state.player.id]);
        expect(state.station.resourceCount, 'Titan\'s 3 floaters on the card picked BEFORE the commit').eq(3);
        expect(state.dirigibles.resourceCount).eq(0);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectCard, 'the target is never asked after the cube landed').is.false;
      });

      it('a BUILD of another giver in front does NOT eat the tail — though it is a `buildSites` prompt too', () => {
        const state = buildGame(asBuild(interposeBuild));
        replayBatch(state.player, playBatch(state.player, state.card, [buildTail(state, ColonyName.LUNA)]));
        const foreign = cast(state.player.getWaitingFor(), SelectColony);
        expect(foreign.buildSites.length, 'the interloper is a build as well').to.be.greaterThan(0);
        expect(foreign.choiceContext?.source.card, 'but names no card of ours').is.undefined;
        expect(foreign.colonies, 'the ordinary door: Luna is full for it').does.not.include(state.luna);
        expect(state.luna.colonies).has.length(3);
        expect(parkedBatchTailLength(state.player)).eq(1);
        // The player answers the foreign build for real (Ceres); the staged tile then lands on its own prompt.
        state.player.process({type: 'colony', colonyName: ColonyName.CERES});
        drainBatchTail(state.player);
        expect(state.ceres.colonies).deep.eq([state.player.id]);
        expect(state.luna.colonies, 'the staged build went beyond the limit').has.length(4);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectColony).is.false;
      });

      it('PARKS behind a prompt that jumped the queue — and BOTH answers land once it is answered, in order', () => {
        const state = buildGame(asBuild(interposeChoice()));
        replayBatch(state.player, playBatch(state.player, state.card, [
          buildTail(state, ColonyName.TITAN),
          {type: 'card', cards: [state.dirigibles.name]},
        ]));
        cast(state.player.getWaitingFor(), OrOptions);
        expect(parkedBatchTailLength(state.player), 'the colony AND the target it is followed by').eq(2);
        expect(state.titan.colonies, 'nothing was built while parked').has.length(1);
        state.player.process({type: 'or', index: 0, response: {type: 'option'}});
        drainBatchTail(state.player);
        expect(state.titan.colonies).deep.eq([state.player.id, state.player.id]);
        expect(state.dirigibles.resourceCount).eq(3);
        expect(parkedBatchTailLength(state.player)).eq(0);
        expect(state.player.getWaitingFor() instanceof SelectCard).is.false;
      });

      it('the tile CLOSED while parked: the whole tail is dropped and the build is asked live, the table as it is', () => {
        const state = buildGame(asBuild(interposeChoice((s) => {
          (s as unknown as Build).titan.isActive = false;
        })));
        replayBatch(state.player, playBatch(state.player, state.card, [
          buildTail(state, ColonyName.TITAN),
          {type: 'card', cards: [state.dirigibles.name]},
        ]));
        state.player.process({type: 'or', index: 0, response: {type: 'option'}});
        drainBatchTail(state.player);
        expect(parkedBatchTailLength(state.player), 'stale — dropped, the target with it').eq(0);
        expect(state.titan.colonies, 'nothing was built on a tile that closed').has.length(1);
        expect(state.dirigibles.resourceCount).eq(0);
        const live = cast(state.player.getWaitingFor(), SelectColony);
        expect(live.choiceContext?.source.card).eq(state.card.name);
        expect(live.colonies.map((c) => c.name)).deep.eq([ColonyName.LUNA, ColonyName.CERES]);
        expect(String(live.disabledColonies.find((d) => d.colony === state.titan)?.reason)).eq('Colony is inactive');
      });

      it('a manual answer to its own prompt SUPERSEDES the parked tile', () => {
        const state = buildGame(asBuild(interposeChoice()));
        replayBatch(state.player, playBatch(state.player, state.card, [buildTail(state, ColonyName.LUNA)]));
        state.player.process({type: 'or', index: 0, response: {type: 'option'}});
        cast(state.player.getWaitingFor(), SelectColony);
        expireSupersededStagedTail(state.player);
        expect(parkedBatchTailLength(state.player)).eq(0);
        state.player.process({type: 'colony', colonyName: ColonyName.CERES});
        drainBatchTail(state.player);
        expect(state.ceres.colonies).deep.eq([state.player.id]);
        expect(state.luna.colonies, 'the superseded pick never lands').has.length(3);
      });
    });

    it('the wire validator accepts the four forms and nothing else', () => {
      expect(isSelectColonyResponse({type: 'colony', colonyName: ColonyName.LUNA})).is.true;
      expect(isSelectColonyResponse({type: 'colony', fleetDock: CardName.ANTS})).is.true;
      expect(isSelectColonyResponse({type: 'colony', colonyName: ColonyName.LUNA, stagedFor: CardName.ANTS})).is.true;
      expect(isSelectColonyResponse({type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES})).is.true;
      expect(isSelectColonyResponse({type: 'colony', colonyName: ColonyName.LUNA, replaces: ColonyName.CERES, stagedFor: CardName.ANTS})).is.true;
      expect(isSelectColonyResponse({type: 'colony', fleetDock: CardName.ANTS, replaces: ColonyName.CERES} as unknown as InputResponse), 'a dock is never a replacement').is.false;
      expect(isSelectColonyResponse({type: 'colony', fleetDock: CardName.ANTS, stagedFor: CardName.ANTS} as unknown as InputResponse), 'a dock is never staged').is.false;
      expect(isSelectColonyResponse({type: 'colony', colonyName: ColonyName.LUNA, fleetDock: CardName.ANTS} as unknown as InputResponse)).is.false;
      expect(isSelectColonyResponse({type: 'colony', stagedFor: CardName.ANTS} as unknown as InputResponse)).is.false;
    });
  });

  /**
   * AN ADDRESSED MOVE (Turmoil Redux TR14 Re-settlement): the staged tail names
   * TWO cells — `{spaceId, movedFrom, stagedFor}` — and lands only on the move
   * prompt of the card it names. The park pins both cells: either one changing
   * while an interloper is answered drops the tail and the move is asked live.
   */
  describe('addressed staged move (two cells)', () => {
    type Staged = {game: IGame, player: TestPlayer, opponent: TestPlayer, card: IProjectCard, from: Space, to: Space, other: Space};

    function interiorLand(game: IGame): Space {
      const board = game.board;
      const plain = (s: Space) => s.spaceType === SpaceType.LAND && s.tile === undefined && s.player === undefined && s.id !== board.noctisCitySpaceId;
      return board.spaces.find((space) => plain(space) && board.getAdjacentSpaces(space).length === 6 && board.getAdjacentSpaces(space).every(plain))!;
    }

    /** A city of the player's own, and a card in hand whose play defers the shared move step — behind `before`. */
    function stagedGame(before?: (player: IPlayer, state: Staged) => void): Staged {
      const [game, player, opponent] = testGame(2);
      const from = interiorLand(game);
      game.simpleAddTile(player, from, {tileType: TileType.CITY});
      const [to, other] = game.board.getAdjacentSpaces(from);
      const state = {game, player, opponent, from, to, other} as Staged;
      const card = fakeCard({
        name: 'A card that moves a city' as CardName,
        cost: 4,
        play: (p: IPlayer) => {
          before?.(p, state);
          p.game.defer(new MoveCityTile(p, {kind: 'card', card: card.name}));
          return undefined;
        },
      });
      state.card = card;
      player.cardsInHand = [card];
      player.megaCredits = 50;
      player.takeAction();
      return state;
    }

    function tailOf(state: Staged): InputResponse {
      return {type: 'space', spaceId: state.to.id, movedFrom: state.from.id, stagedFor: state.card.name};
    }

    /** A two-way choice the play raises first (any `or` a triggered effect would ask). */
    function interposeChoice(onAnswer?: (state: Staged) => void) {
      return (p: IPlayer, state: Staged) => {
        p.defer(() => new OrOptions(
          new SelectOption('one').andThen(() => {
            onAnswer?.(state);
            return undefined;
          }),
          new SelectOption('two'),
        ), Priority.COST);
      };
    }

    /** A bonus placement the play raises first — a `space` prompt with NO source card. */
    function interposeBonusSpace(p: IPlayer, state: Staged) {
      p.defer(() => new SelectSpace('Select space for ocean tile', [state.to, state.other]).andThen(() => undefined), Priority.COST);
    }

    const moved = (state: Staged) => state.from.tile === undefined && state.to.tile?.tileType === TileType.CITY;

    it('lands at once when nothing interposes: the city stands on the new cell — never asked again', () => {
      const state = stagedGame();
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state)]));
      expect(moved(state)).is.true;
      expect(parkedBatchTailLength(state.player)).eq(0);
      expect(state.player.getWaitingFor() instanceof SelectSpace).is.false;
      expect(state.game.events.events.filter((e) => e.type === 'tile-moved')).has.length(1);
    });

    it('PARKS behind a prompt that jumped the queue, publishes BOTH cells, and auto-lands once it is answered', () => {
      const state = stagedGame(interposeChoice());
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state)]));
      cast(state.player.getWaitingFor(), OrOptions);
      expect(parkedBatchTailLength(state.player), 'parked, untried').eq(1);
      expect(parkedStagedPlacement(state.player)).deep.eq({card: state.card.name, spaceId: state.to.id, movedFrom: state.from.id});
      expect(state.from.tile?.tileType, 'nothing moved yet').eq(TileType.CITY);

      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      drainBatchTail(state.player);

      expect(moved(state)).is.true;
      expect(parkedBatchTailLength(state.player)).eq(0);
      expect(parkedStagedPlacement(state.player)).is.undefined;
      expect(state.player.getWaitingFor() instanceof SelectSpace, 'the move is never re-asked').is.false;
    });

    it('a BONUS placement in front does NOT eat the tail, though the cell is legal for it', () => {
      const state = stagedGame(interposeBonusSpace);
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state)]));
      const bonus = cast(state.player.getWaitingFor(), SelectSpace);
      expect(bonus.sourceCard, 'another giver\'s question').is.undefined;
      expect(state.to.tile, 'the pin was not consumed').is.undefined;
      expect(parkedBatchTailLength(state.player)).eq(1);

      state.player.process({type: 'space', spaceId: state.other.id});
      drainBatchTail(state.player);

      expect(moved(state)).is.true;
      expect(parkedBatchTailLength(state.player)).eq(0);
    });

    it('the DESTINATION was taken while parked: the tail is dropped and the move is asked live', () => {
      const state = stagedGame(interposeChoice((s) => s.game.simpleAddTile(s.opponent, s.to, {tileType: TileType.GREENERY})));
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state)]));
      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      drainBatchTail(state.player);

      expect(parkedBatchTailLength(state.player)).eq(0);
      const live = cast(state.player.getWaitingFor(), SelectSpace);
      expect(live.sourceCard).eq(state.card.name);
      expect(live.tileMove?.sources.map((s) => s.from.id)).deep.eq([state.from.id]);
      expect(state.from.tile?.tileType, 'the city stayed where it was').eq(TileType.CITY);
    });

    it('the SOURCE changed while parked — a tier was built onto the city — the tail is dropped though the pair is still legal', () => {
      const state = stagedGame(interposeChoice((s) => s.game.addCityTier(s.player, s.from)));
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state)]));
      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      drainBatchTail(state.player);

      expect(parkedBatchTailLength(state.player)).eq(0);
      const live = cast(state.player.getWaitingFor(), SelectSpace);
      expect(live.sourceCard).eq(state.card.name);
      expect(state.to.tile, 'a stack is not the city the player picked up').is.undefined;
      expect(state.from.stackHeight).eq(2);
    });

    it('a manual answer to its own prompt SUPERSEDES the parked move', () => {
      const state = stagedGame(interposeChoice());
      replayBatch(state.player, playBatch(state.player, state.card, [tailOf(state)]));
      // The interloper is answered through a request that never drains (another seat's): the move stands live.
      state.player.process({type: 'or', index: 0, response: {type: 'option'}});
      cast(state.player.getWaitingFor(), SelectSpace);
      expireSupersededStagedTail(state.player);
      expect(parkedBatchTailLength(state.player)).eq(0);
      state.player.process({type: 'space', spaceId: state.other.id, movedFrom: state.from.id});
      expect(state.other.tile?.tileType).eq(TileType.CITY);
      expect(state.to.tile).is.undefined;
    });
  });

  it('PARKS the tail behind a HIDDEN-INFORMATION prompt without even trying it', () => {
    // The real shape: a Delta Surge traversal crosses stage 5 («look at 4,
    // keep 2») with the stage-7 repeat pick pre-collected BEHIND it. Both are
    // `card` responses, so a try-and-refuse would read the refusal as a
    // genuine divergence and wipe the tail — and if the draw happened to
    // contain the very card the pick names, the DRAW would silently consume
    // the answer. A deck-pick prompt is hidden information: the batch can
    // never contain its answer by construction, so the tail parks untried.
    const [, player] = testGame(2, {deltaProjectExpansion: true});
    player.playedCards.push(new DeltaSurge());
    player.playedCards.push(fakeCard({tags: DELTA_TRACK_TAGS.filter((t) => t !== undefined)}));
    const regolith = new RegolithEaters();
    player.playedCards.push(regolith);
    player.actionsThisGeneration.add(CardName.REGOLITH_EATERS);
    player.energy = 3;
    player.deltaProjectData!.position = 4;
    player.takeAction();

    const menu = cast(player.getWaitingFor(), OrOptions);
    const idx = menu.options.findIndex((o) => o.title === 'Advance on the Hydronetwork track');
    expect(idx).gte(0);
    replayBatch(player, [
      {type: 'or', index: idx, response: {type: 'option'}},
      {type: 'deltaProject', amount: 3},
      {type: 'card', cards: [regolith.name]},
    ]);

    const draw = cast(player.getWaitingFor(), SelectCard);
    expect(draw.deckPickPrompt, 'the stage-5 draw carries the hidden-info marker').is.not.undefined;
    expect(parkedBatchTailLength(player)).eq(1);
    expect(regolith.resourceCount).eq(0);

    // A drain while the hidden prompt stands leaves the tail parked, untried.
    drainBatchTail(player);
    expect(parkedBatchTailLength(player)).eq(1);
    cast(player.getWaitingFor(), SelectCard);

    // The player answers the draw for real; the parked pick then lands on the
    // stage-7 prompt it was collected for.
    player.process({type: 'card', cards: [draw.cards[0].name, draw.cards[1].name]});
    drainBatchTail(player);
    expect(regolith.resourceCount, 'the pre-collected repeat pick landed').eq(1);
    expect(parkedBatchTailLength(player)).eq(0);
  });

  /**
   * A PRE-COLLECTED DISCARD — the owner's report of 2026-10-11: «Sponsored
   * Academies: the card to discard is picked in the composer, then the SAME
   * question arrives as a separate prompt». The composer pre-collects the
   * hand pick (`selectCardStep` over the hand, `consoleHandPick`) and the
   * batch carries `{type:'card', cards:[X]}` right after the play; the live
   * `DiscardCards` raises a `SelectCard` carrying the `discardPrompt` marker.
   * Since `186ddae340` (the Redux Venus bonus — «draw 1, then discard 1» in
   * front of a reward target) EVERY marked discard counted as hidden
   * information: the replay parked the tail untried and the drain refused to
   * try it either — so the pre-collected discard could NEVER land, and the
   * console honestly served the discard a second time. A rule of the PROMPT'S
   * KIND fixed one card and broke the family; the answer must say WHAT it was
   * collected for.
   */
  describe('a pre-collected DISCARD lands on its own prompt (Sponsored Academies)', () => {
    function academiesGame(interloper?: 'olympus') {
      const [game, player] = testGame(2, {venusNextExtension: true});
      const academies = new SponsoredAcademies();
      const ants = new Ants();
      player.cardsInHand = [academies, ants, new Algae(), new Birds()];
      if (interloper === 'olympus') {
        // Academies carries a SCIENCE tag: Olympus Conference with a stored
        // resource turns the trigger into a question AHEAD of the discard.
        const olympus = new OlympusConference();
        olympus.resourceCount = 1;
        player.playedCards.push(olympus);
      }
      player.megaCredits = 50;
      player.takeAction();
      return {game, player, academies, ants};
    }

    it('[play, {card: Ants}] — the discard chosen in the composer is THE discard: Ants leaves, 3 are drawn, nothing is asked again', () => {
      const {player, academies, ants} = academiesGame();
      replayBatch(player, playBatch(player, academies, [{type: 'card', cards: [ants.name]}]));
      expect(player.cardsInHand.map((c) => c.name), 'Ants was discarded, 3 drawn').to.not.include(ants.name);
      expect(player.cardsInHand).has.length(2 + 3);
      const wf = player.getWaitingFor();
      expect(wf instanceof SelectCard && wf.discardPrompt !== undefined, 'the discard is not asked a second time').is.false;
      expect(parkedBatchTailLength(player)).eq(0);
    });

    it('…and PARKS past Olympus Conference in front of it, landing on the discard once the trigger is answered', () => {
      const {player, academies, ants} = academiesGame('olympus');
      replayBatch(player, playBatch(player, academies, [{type: 'card', cards: [ants.name]}]));
      const jumped = cast(player.getWaitingFor(), OrOptions);
      expect(jumped.choiceContext?.source.card).eq(CardName.OLYMPUS_CONFERENCE);
      expect(parkedBatchTailLength(player), 'the discard answer waits for its own prompt').eq(1);
      expect(player.cardsInHand.map((c) => c.name), 'nothing thrown away by the wrong question').to.include(ants.name);
      player.process({type: 'or', index: jumped.options.findIndex((o) => o.title === 'Add a science resource to this card'), response: {type: 'option'}});
      drainBatchTail(player);
      expect(player.cardsInHand.map((c) => c.name)).to.not.include(ants.name);
      expect(player.cardsInHand).has.length(2 + 3);
      const wf = player.getWaitingFor();
      expect(wf instanceof SelectCard && wf.discardPrompt !== undefined, 'the discard is not asked a second time').is.false;
      expect(parkedBatchTailLength(player)).eq(0);
    });
  });

  /**
   * THE ADDRESS DECIDES — the general law (`common/inputs/preselectAddress.ts`). An interloper of the SAME
   * input type was the residual hazard recorded since 2026-08-28 (§ CLASS 6): a card answer met a card
   * question of ANOTHER asker, and either the wrong question ate it or its refusal read as a divergence.
   * TR43 Ichtiology Grant's target (the shared `AddResourcesToCard`, caused by the card) behind a card
   * question a neighbour's trigger raises first.
   */
  describe('the address: an answer lands only on its own prompt', () => {
    const OTHER = CardName.OLYMPUS_CONFERENCE;

    function grantGame(opts: {interloper?: boolean} = {}) {
      const [game, player] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
      game.phase = Phase.ACTION;
      const grant = new IchtiologyGrant();
      const pets = new Pets();
      player.playedCards.push(pets);
      const interloperAnswers: Array<CardName> = [];
      if (opts.interloper === true) {
        // A neighbour's trigger on the play — a CARD question over the same tableau, marked with ITS asker,
        // queued ahead of the card's own target (the same shape Hyperspace Drive's science pick has).
        player.playedCards.push(fakeCard({
          name: 'A watcher that asks' as CardName,
          onCardPlayed: (p: IPlayer) => {
            p.defer(new SelectCard('Pick a card for the watcher', 'Pick', [pets])
              .markChoiceContext({source: {kind: 'card', card: OTHER}})
              .andThen(([card]) => {
                interloperAnswers.push(card.name);
                return undefined;
              }), Priority.COST);
          },
        }));
      }
      player.cardsInHand = [grant];
      player.megaCredits = 50;
      player.takeAction();
      return {game, player, grant, pets, interloperAnswers};
    }

    const target = (address: boolean): InputResponse => address ?
      addressed<InputResponse>({type: 'card', cards: [CardName.PETS]}, {role: 'card', source: {kind: 'card', card: CardName.ICHTIOLOGY_GRANT}}) :
      {type: 'card', cards: [CardName.PETS]};

    it('ADDRESSED: a card question of ANOTHER asker in front is not tried — the answer parks and lands on its own prompt', () => {
      const {player, grant, pets, interloperAnswers} = grantGame({interloper: true});
      replayBatch(player, playBatch(player, grant, [target(true)]));
      const front = cast(player.getWaitingFor(), SelectCard);
      expect(front.choiceContext?.source.card, 'the watcher\'s own question stands').eq(OTHER);
      expect(parkedBatchTailLength(player), 'the target waits, untried').eq(1);
      expect(interloperAnswers, 'the watcher was not answered by the pre-select').deep.eq([]);
      player.process({type: 'card', cards: [CardName.PETS]});
      drainBatchTail(player);
      expect(interloperAnswers).deep.eq([CardName.PETS]);
      expect(pets.resourceCount, 'the pre-selected target landed').eq(2);
      expect(parkedBatchTailLength(player)).eq(0);
      expect(player.getWaitingFor()?.choiceContext?.source.card, 'no second question of the card').not.eq(CardName.ICHTIOLOGY_GRANT);
    });

    it('…UNADDRESSED, the same batch is positional: the watcher\'s question EATS the answer (the hazard the address closes)', () => {
      const {player, grant, pets, interloperAnswers} = grantGame({interloper: true});
      replayBatch(player, playBatch(player, grant, [target(false)]));
      expect(interloperAnswers, 'consumed by the wrong question').deep.eq([CardName.PETS]);
      expect(pets.resourceCount).eq(0);
      expect(player.getWaitingFor()?.type, 'the card\'s own target is asked again').eq('card');
    });

    it('OWN prompt refusing the answer (the state moved): the tail is dropped and the question is asked for real', () => {
      const {player, grant, pets} = grantGame();
      replayBatch(player, playBatch(player, grant, [
        addressed<InputResponse>({type: 'card', cards: [CardName.BIRDS]}, {role: 'card', source: {kind: 'card', card: CardName.ICHTIOLOGY_GRANT}}),
      ]));
      const own = cast(player.getWaitingFor(), SelectCard);
      expect(own.choiceContext?.source.card).eq(CardName.ICHTIOLOGY_GRANT);
      expect(parkedBatchTailLength(player), 'a refused own answer is never held').eq(0);
      expect(pets.resourceCount).eq(0);
    });

    it('a manual answer to the parked answer\'s OWN prompt supersedes it (never lands on a later prompt of the card)', () => {
      const {player, grant, pets} = grantGame({interloper: true});
      replayBatch(player, playBatch(player, grant, [target(true)]));
      expect(parkedBatchTailLength(player)).eq(1);
      // The watcher answered elsewhere (another player's request advanced the queue) — the card's own target is live.
      player.process({type: 'card', cards: [CardName.PETS]});
      expect(player.getWaitingFor()?.choiceContext?.source.card).eq(CardName.ICHTIOLOGY_GRANT);
      expireSupersededStagedTail(player);
      expect(parkedBatchTailLength(player), 'the manual answer to its own prompt supersedes the plan').eq(0);
      player.process({type: 'card', cards: [CardName.PETS]});
      expect(pets.resourceCount).eq(2);
    });
  });

  describe('a card TARGET picked before its cell (TR21 Arboretum)', () => {
    /** A Redux table, Mars First ruling, two data holders, a free bonus-less cell X with two foreign cities beside it. */
    function arboretumGame() {
      const [game, player, other] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true});
      game.phase = Phase.ACTION;
      const parliament = game.parliament!;
      ([PartyName.GREENS, PartyName.MARS, PartyName.INDUSTRIALISTS] as const).forEach((party, i) => seatResolution(parliament, i, quietResolutionOf(party)));
      seatEnacted(parliament, quietResolutionOf(PartyName.MARS));
      const card = new Arboretum();
      const vc = new VectorComputations();
      const ps = new PoliticalScience();
      player.playedCards.push(vc, ps);
      const board = game.board;
      const free = (s: Space) => s.spaceType === SpaceType.LAND && s.tile === undefined && s.player === undefined && s.id !== board.noctisCitySpaceId;
      const x = board.spaces.find((s) => free(s) && s.bonus.length === 0 && board.getAdjacentSpaces(s).length === 6 && board.getAdjacentSpaces(s).every(free))!;
      const ring = board.getAdjacentSpaces(x);
      addCity(other, ring[0].id);
      addCity(other, ring[3].id);
      player.cardsInHand = [card];
      player.megaCredits = 50;
      player.takeAction();
      return {game, player, card, vc, ps, x};
    }

    it('[play, {card}, {space, stagedFor}] lands WHOLE: the target first, then the cell, the data on the chosen card', () => {
      const {game, player, card, vc, ps, x} = arboretumGame();
      replayBatch(player, playBatch(player, card, [
        {type: 'card', cards: [vc.name]},
        {type: 'space', spaceId: x.id, stagedFor: card.name},
      ]));
      expect(game.board.getSpaceOrThrow(x.id).tile?.tileType).eq(TileType.GREENERY);
      expect(vc.resourceCount).eq(2);
      expect(ps.resourceCount).eq(0);
      expect(parkedBatchTailLength(player)).eq(0);
      expect(player.getWaitingFor() instanceof SelectCard, 'nothing is asked again').is.false;
    });

    it('the target does NOT steal the cell\'s own data bonus — that pick comes after the cell and stays a live question', () => {
      const {game, player, card, vc, ps, x} = arboretumGame();
      game.board.getSpaceOrThrow(x.id).bonus = [SpaceBonus.DATA];
      replayBatch(player, playBatch(player, card, [
        {type: 'card', cards: [vc.name]},
        {type: 'space', spaceId: x.id, stagedFor: card.name},
      ]));
      expect(vc.resourceCount, 'the card\'s 2 data landed where the composer said').eq(2);
      const bonus = cast(player.getWaitingFor(), SelectCard);
      expect(bonus.title, 'the cell bonus asks its own question').to.not.eq(card.name);
      expect(bonus.resourceGainPrompt?.amount, 'the bonus is an ordinary «add 1 data»').eq(1);
      expect(parkedBatchTailLength(player)).eq(0);
      player.process({type: 'card', cards: [ps.name]});
      expect(ps.resourceCount).eq(1);
      expect(vc.resourceCount).eq(2);
    });
  });
});

/*
 * A TAIL DIES WITH ITS SEAT'S STEP — also when that step ends WITHOUT the seat's own `takeAction` (#269, the engine
 * fuzz's batch twin, seed 2079030890). The bound was kept only by `Player.takeAction` (the end of the seat's OWN
 * action): a step that hands the turn on by another road — the research buy that opens the action phase — left the park
 * alive, and the next question the seat met in SOMEBODY ELSE'S turn was answered by it. In the field of the twin: a
 * tail parked behind the research buy (a deck pick) landed on «Pluto Redux colony bonus. Select a card to discard»,
 * raised by MarsBot's trade in the turn that buy opened — the card thrown away unasked, MarsBot's turn over, the seat
 * already on its own action menu.
 */
describe('deferredInputBatch — a tail never crosses into another seat\'s turn', () => {
  /** Generation 2's research, MarsBot the first player, its first card a trade with Pluto Redux where the seat has a colony. */
  function researchBeforeTheTrade() {
    const [game, human, bot] = testAutomaGame({coloniesExtension: true});
    game.playerIsFinishedWithResearchPhase(human);
    game.automa!.actionDeck = [];
    human.popWaitingFor();
    game.playerHasPassed(human);
    game.playerIsFinishedTakingActions();
    expect(game.phase).eq(Phase.RESEARCH);
    expect(game.first.id).eq(bot.id);
    // MarsBot's first card trades — with Pluto Redux, where the seat has a colony: «draw 1 card and then discard 1».
    game.colonies.splice(0, game.colonies.length, new PlutoRedux());
    AutomaColonies.setupColonies(game);
    game.colonies[0].colonies.push(human.id);
    bot.megaCredits = 10;
    game.automa!.actionDeck = [{kind: 'bonus', id: BonusCardId.B19_SHIPPING_LINES}];
    const kept = new Ants();
    human.cardsInHand = [kept];
    expect(cast(human.getWaitingFor(), SelectCard).deckPickPrompt, 'the research buy stands').to.not.eq(undefined);
    return {game, human, bot, kept};
  }

  function theTradeAsksTheSeat(game: IGame, human: IPlayer, bot: IPlayer, kept: IProjectCard): void {
    expect(game.phase).eq(Phase.ACTION);
    expect(game.activePlayer.id, 'MarsBot\'s turn waits for the seat').eq(bot.id);
    const discard = cast(human.getWaitingFor(), SelectCard);
    expect(discard.cards.map((card) => card.name), 'the seat is ASKED which card to discard').to.include(kept.name);
    expect(human.cardsInHand.map((card) => card.name), 'nothing was thrown away unasked').to.include(kept.name);
    expect(parkedBatchTailLength(human), 'the tail of the step that is over').eq(0);
  }

  it('the research buy opens MarsBot\'s turn: its trade asks the seat to discard, and the stale tail never answers', () => {
    const {game, human, bot, kept} = researchBeforeTheTrade();
    // What the seat's research step parked: an answer of a batch that waited behind the buy (a deck pick).
    parkBatchTail(human, [{type: 'card', cards: [kept.name]}]);

    applySeatAnswer(human, {type: 'card', cards: []});

    theTradeAsksTheSeat(game, human, bot, kept);
  });

  it('…and a batch still IN FLIGHT stops at the same edge: the rest of the buy\'s own batch never answers the trade', () => {
    const {game, human, bot, kept} = researchBeforeTheTrade();

    applySeatBatch(human, [{type: 'card', cards: []}, {type: 'card', cards: [kept.name]}]);

    theTradeAsksTheSeat(game, human, bot, kept);
  });
});
