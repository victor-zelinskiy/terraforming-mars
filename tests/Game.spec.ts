import * as constants from '../src/common/constants';
import {expect} from 'chai';
import {Game} from '../src/server/Game';
import {Mayor} from '../src/server/milestones/Mayor';
import {Banker} from '../src/server/awards/Banker';
import {Thermalist} from '../src/server/awards/Thermalist';
import {Birds} from '../src/server/cards/base/Birds';
import {WaterImportFromEuropa} from '../src/server/cards/base/WaterImportFromEuropa';
import {Phase} from '../src/common/Phase';
import {addCity, addGreenery, addOcean, doWait, forceGenerationEnd, maxOutOceans, runAllActions, setOxygenLevel, setTemperature, setVenusScaleLevel, testGame} from './TestingUtils';
import {cast, toName} from '../src/common/utils/utils';
import {TestPlayer} from './TestPlayer';
import {SaturnSystems} from '../src/server/cards/corporation/SaturnSystems';
import {Resource} from '../src/common/Resource';
import {Space} from '../src/server/boards/Space';
import {SpaceId} from '../src/common/Types';
import {ArcticAlgae} from '../src/server/cards/base/ArcticAlgae';
import {Ecologist} from '../src/server/milestones/Ecologist';
import {OrOptions} from '../src/server/inputs/OrOptions';
import {BoardName} from '../src/common/boards/BoardName';
import {CardName} from '../src/common/cards/CardName';
import {Player} from '../src/server/Player';
import {RandomMAOptionType} from '../src/common/ma/RandomMAOptionType';
import {SpaceBonus} from '../src/common/boards/SpaceBonus';
import {TileType} from '../src/common/TileType';
import {SelectResource} from '../src/server/inputs/SelectResource';
import {IColony} from '../src/server/colonies/IColony';
import {IAward} from '../src/server/awards/IAward';
import {SerializedGame} from '../src/server/SerializedGame';
import {SelectInitialCards} from '../src/server/inputs/SelectInitialCards';
import {SelectSpace} from '../src/server/inputs/SelectSpace';
import {GlobalParameter} from '../src/common/GlobalParameter';
import {assertPlaceOcean} from './assertions';
import {TiredEarth} from '../src/server/cards/pathfinders/TiredEarth';
import {Tag} from '../src/common/cards/Tag';
import {restoreTestDatabase, setTestDatabase} from './testing/setup';
import {InMemoryDatabase} from './testing/InMemoryDatabase';
import {Spacefarer} from '../src/server/milestones/terraCimmeria/Spacefarer';
import {SpaceName} from '../src/common/boards/SpaceName';
import {SpaceType} from '../src/common/boards/SpaceType';

describe('Game', () => {
  it('should initialize with right defaults', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid');
    expect(game.gameOptions.corporateEra).is.true;
    expect(game.getGeneration()).to.eq(1);
  });

  it('sets starting production if corporate era not selected', () => {
    const player = TestPlayer.BLUE.newPlayer();

    Game.newInstance('gameid', [player], player, 'spectatorid', {corporateEra: false});
    expect(player.production.megacredits).to.eq(1);
    expect(player.production.steel).to.eq(1);
    expect(player.production.titanium).to.eq(1);
    expect(player.production.plants).to.eq(1);
    expect(player.production.energy).to.eq(1);
    expect(player.production.heat).to.eq(1);
  });

  it('correctly calculates victory points', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const player3 = TestPlayer.YELLOW.newPlayer();
    const game = Game.newInstance('gameid', [player, player2, player3], player, 'spectatorid');

    addCity(player, '29');
    addGreenery(player, '21');

    // Claim milestone
    const milestone = new Mayor();

    game.claimedMilestones.push({
      player: player,
      milestone: milestone,
    });

    // Fund awards
    let award: IAward = new Banker();
    game.fundAward(player, award);

    // Set second player to win Banker award
    player2.production.add(Resource.MEGACREDITS, 10);

    // Our testing player will be 2nd Banker in the game
    player.production.add(Resource.MEGACREDITS, 7);

    // Two other players will share Thermalist award
    award = new Thermalist();
    game.fundAward(player, award);

    player2.heat = 23;
    player3.heat = 23;

    // Add some cards with VPs
    const birdsCard = new Birds();
    birdsCard.resourceCount += 6;
    player.playedCards.push(birdsCard);

    player2.playedCards.push(new WaterImportFromEuropa());

    // Finish the game
    game.playerIsDoneWithGame(player3);
    game.playerIsDoneWithGame(player2);
    game.playerIsDoneWithGame(player);

    const player1VPs = player.getVictoryPoints();
    const player2VPs = player2.getVictoryPoints();
    const player3VPs = player3.getVictoryPoints();

    expect(player1VPs.terraformRating).to.eq(21);
    expect(player1VPs.milestones).to.eq(5);
    expect(player1VPs.awards).to.eq(2); // one 2nd place
    expect(player1VPs.greenery).to.eq(1);
    expect(player1VPs.city).to.eq(1); // greenery adjacent to city
    expect(player1VPs.victoryPoints).to.eq(6);
    expect(player1VPs.total).to.eq(36);

    expect(player2VPs.awards).to.eq(10); // 1st place + one shared 1st place
    expect(player3VPs.awards).to.eq(5); // one shared 1st place
  });

  it('Disallows to set temperature more than allowed maximum', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('game-id', [player, player2], player, 'spectatorid');

    setTemperature(game, 6);
    let initialTR = player.terraformRating;
    game.increaseTemperature(player, 2);

    expect(game.getTemperature()).to.eq(constants.MAX_TEMPERATURE);
    expect(player.terraformRating).to.eq(initialTR + 1);

    initialTR = player.terraformRating;
    setTemperature(game, 6);

    // Try 3 steps increase
    game.increaseTemperature(player, 3);
    expect(game.getTemperature()).to.eq(constants.MAX_TEMPERATURE);
    expect(player.terraformRating).to.eq(initialTR + 1);
  });

  it('Disallows to set oxygenLevel more than allowed maximum', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('game-id', [player, player2], player, 'spectatorid');

    setOxygenLevel(game, 13);
    const initialTR = player.terraformRating;
    game.increaseOxygenLevel(player, 2);

    expect(game.getOxygenLevel()).to.eq(constants.MAX_OXYGEN_LEVEL);
    expect(player.terraformRating).to.eq(initialTR + 1);
  });

  it('Draft round for 2 players', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('game-draft', [player, player2], player, 'spectatorid');
    game.generation = 4;
    game.playerHasPassed(player);
    game.playerIsFinishedTakingActions();
    game.playerHasPassed(player2);
    game.playerIsFinishedTakingActions();
    expect(game.getGeneration()).to.eq(5);
  });

  it('No draft round for 2 players', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('game-classic', [player, player2], player, 'spectatorid');
    game.generation = 2;
    game.playerHasPassed(player);
    game.playerIsFinishedTakingActions();
    game.playerHasPassed(player2);
    game.playerIsFinishedTakingActions();
    expect(game.getGeneration()).to.eq(3);
  });

  it('Solo play next generation', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-solo', [player], player, 'spectatorid');
    game.playerHasPassed(player);
    game.playerIsFinishedTakingActions();
    expect(game.getGeneration()).to.eq(2);
  });

  it('Should not finish game before Venus is terraformed, if chosen', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('game-venusterraform', [player, player2], player, 'spectatorid', {venusNextExtension: true, requiresVenusTrackCompletion: true});
    setTemperature(game, constants.MAX_TEMPERATURE);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
    // setVenusScaleLevel(game, constants.MAX_VENUS_SCALE);
    setVenusScaleLevel(game, 6);
    maxOutOceans(player);
    // Skip final greenery Phase
    player.plants = 0;
    player2.plants = 0;
    // Pass last turn
    game.playerHasPassed(player);
    game.playerHasPassed(player2);
    game.playerIsFinishedTakingActions();
    // Now game should be in research state
    expect(game.phase).to.eq(Phase.RESEARCH);
  });

  it('Should finish game if Mars and Venus is terraformed, if chosen', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('game-venusterraform', [player, player2], player, 'spectatorid', {venusNextExtension: true, requiresVenusTrackCompletion: true});
    setTemperature(game, constants.MAX_TEMPERATURE);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
    setVenusScaleLevel(game, constants.MAX_VENUS_SCALE);
    maxOutOceans(player);
    // Skip final greenery Phase
    player.plants = 0;
    player2.plants = 0;
    // Pass last turn
    game.playerHasPassed(player);
    game.playerHasPassed(player2);

    // Must remove waitingFor or playerIsFinishedTakingActions
    // will pre-emptively exit -- you can't end the game
    // if the game is waiting for a player to do something!
    player.popWaitingFor();
    player2.popWaitingFor();
    game.playerIsFinishedTakingActions();
    // Now game should be in end state
    expect(game.phase).to.eq(Phase.END);
  });

  it('Should not finish game if Mars is not terraformed but Venus is terraformed, if chosen', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('game-venusterraform', [player, player2], player, 'spectatorid', {venusNextExtension: true, requiresVenusTrackCompletion: true});
    setTemperature(game, 2);
    setOxygenLevel(game, 2);
    setVenusScaleLevel(game, constants.MAX_VENUS_SCALE);
    maxOutOceans(player);
    // Skip final greenery Phase
    player.plants = 0;
    player2.plants = 0;
    // Pass last turn
    game.playerHasPassed(player);
    game.playerHasPassed(player2);
    game.playerIsFinishedTakingActions();
    // Now game should be in research state
    expect(game.phase).to.eq(Phase.RESEARCH);
  });

  function terraformedAnnouncements(game: Game) {
    return game.gameLog.filter((msg) => msg.message === 'Mars is terraformed!');
  }

  it('Announces when Mars becomes terraformed, the moment the last parameter is maxed', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid');
    game.phase = Phase.ACTION;

    setTemperature(game, constants.MAX_TEMPERATURE);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
    maxOutOceans(player, constants.MAX_OCEAN_TILES - 1);
    expect(terraformedAnnouncements(game)).is.empty;

    // The final ocean completes terraforming.
    addOcean(player);
    expect(terraformedAnnouncements(game)).has.length(1);
  });

  it('Announces that Mars is terraformed only once', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid');
    game.phase = Phase.ACTION;

    setTemperature(game, constants.MAX_TEMPERATURE - 2);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
    maxOutOceans(player);

    game.increaseTemperature(player, 1);
    expect(terraformedAnnouncements(game)).has.length(1);

    // Further (no-op) parameter raises don't announce a second time.
    game.increaseTemperature(player, 1);
    game.increaseOxygenLevel(player, 1);
    expect(terraformedAnnouncements(game)).has.length(1);
  });

  it('Does not announce Mars terraformed until Venus is maxed, if Venus completion is required', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', {venusNextExtension: true, requiresVenusTrackCompletion: true});
    game.phase = Phase.ACTION;

    setTemperature(game, constants.MAX_TEMPERATURE);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
    maxOutOceans(player);
    setVenusScaleLevel(game, constants.MAX_VENUS_SCALE - 2);
    expect(terraformedAnnouncements(game)).is.empty;

    game.increaseVenusScaleLevel(player, 1);
    expect(terraformedAnnouncements(game)).has.length(1);
  });

  it('Should finish solo game in the end of last generation', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-solo1', [player], player, 'spectatorid');
    game.playerIsDoneWithGame(player);

    // Now game should be in finished state
    expect(game.phase).to.eq(Phase.END);

    expect(game.isSoloModeWin()).is.not.true;
  });

  it('Amazonis Planitia solo games take one more generation', () => {
    const [game] = testGame(1, {boardName: BoardName.AMAZONIS_PLANITIA});
    expect(game.lastSoloGeneration()).eq(15);
  });

  it('Amazonis Planitia solo games with prelude take one more generation', () => {
    const [game] = testGame(1, {boardName: BoardName.AMAZONIS_PLANITIA, preludeExtension: true});
    expect(game.lastSoloGeneration()).eq(13);
  });

  it('Amazonis Planitia solo games in TR63 mode do not take one more generation', () => {
    const [game] = testGame(1, {boardName: BoardName.AMAZONIS_PLANITIA, soloTR: true});
    expect(game.lastSoloGeneration()).eq(14);
  });

  it('Should not finish solo game before last generation if Mars is already terraformed', () => {
    const player = TestPlayer.BLUE.newPlayer();

    const game = Game.newInstance('game-solo2', [player], player, 'spectatorid');
    game.generation = 10;

    // Terraform
    setTemperature(game, constants.MAX_TEMPERATURE);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
    maxOutOceans(player);

    player.plants = 0; // Skip final greenery Phase

    // Pass last turn
    game.playerHasPassed(player);

    // Now game should be in research state
    expect(game.phase).to.eq(Phase.RESEARCH);
  });

  it('Solo player should place final greeneries if victory condition met', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-solo2', [player], player, 'spectatorid');
    /* Removes SelectInitialCards. The cast verifies that it's popping the right thing. */
    cast(player.popWaitingFor(), SelectInitialCards);

    // Set up end-game conditions
    game.generation = 14;
    setTemperature(game, constants.MAX_TEMPERATURE);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
    maxOutOceans(player);
    player.plants = 9;

    // Pass last turn
    forceGenerationEnd(game);

    // Final greenery placement is considered part of the production phase.
    expect(game.phase).to.eq(Phase.PRODUCTION);
    runAllActions(game);
    const options = cast(player.popWaitingFor(), OrOptions);
    expect(options.title).eq('Place any final greenery from plants');
  });

  it('Solo player should not place final greeneries if victory condition not met', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-solo2', [player], player, 'spectatorid');

    // Set up near end-game conditions
    game.generation = 14;
    setTemperature(game, constants.MAX_TEMPERATURE - 2);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
    maxOutOceans(player);
    player.plants = 9;

    // Pass last turn
    forceGenerationEnd(game);

    // Now game should be over
    expect(game.phase).to.eq(Phase.END);
  });

  it('Solo player should place final greeneries in TR 63 mode if victory condition is met', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-solo2', [player], player, 'spectatorid', {soloTR: true});
    /* Removes SelectInitialCards. The cast verifies that it's popping the right thing. */
    cast(player.popWaitingFor(), SelectInitialCards);

    // Set up end-game conditions
    game.generation = 14;
    player.setTerraformRating(63);
    player.plants = 9;

    // Pass last turn
    forceGenerationEnd(game);

    // Final greenery placement is considered part of the production phase.
    expect(game.phase).to.eq(Phase.PRODUCTION);
    runAllActions(game);
    const options = cast(player.popWaitingFor(), OrOptions);
    expect(options.title).eq('Place any final greenery from plants');
  });

  it('Solo player should not place final greeneries in TR63 mode if victory condition not met', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-solo2', [player], player, 'spectatorid', {soloTR: true});

    // Set up near end-game conditions
    game.generation = 14;
    player.setTerraformRating(62);
    player.plants = 9;

    // Pass last turn
    forceGenerationEnd(game);

    // Now game should be over
    expect(game.phase).to.eq(Phase.END);
  });

  it('Should not give TR or raise oxygen for final greenery placements', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const otherPlayer = TestPlayer.RED.newPlayer();

    const game = Game.newInstance('gameid', [player, otherPlayer], player, 'spectatorid');
    game.generation = 14;

    // Terraform
    setTemperature(game, constants.MAX_TEMPERATURE);
    setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL - 2);
    maxOutOceans(player);

    // Must remove waitingFor or playerIsFinishedTakingActions
    // will pre-emptively exit -- you can't end the game
    // if the game is waiting for a player to do something!
    player.popWaitingFor();
    otherPlayer.popWaitingFor();

    // Trigger end game
    player.setTerraformRating(20);
    player.plants = 14;
    player.takeActionForFinalGreenery();

    // Place first greenery to get 2 plants
    const placeFirstGreenery = cast(player.getWaitingFor(), OrOptions);
    const arsiaMons = game.board.getSpaceOrThrow('29');
    placeFirstGreenery.options[0].cb(arsiaMons);
    expect(player.plants).to.eq(8);

    // Place second greenery
    const placeSecondGreenery = cast(player.getWaitingFor(), OrOptions);
    const otherSpace = game.board.getSpaceOrThrow('30');
    placeSecondGreenery.options[0].cb(otherSpace);

    // End the game
    game.playerHasPassed(player);
    game.playerIsDoneWithGame(player);
    expect(game.phase).to.eq(Phase.END);
    expect(game.isSoloModeWin()).is.not.true;

    // Don't give TR or raise oxygen for final greenery placements
    expect(player.terraformRating).to.eq(20);
    expect(game.getOxygenLevel()).to.eq(12);
  });

  it('the final greenery loop re-entered keeps a seat\'s standing question and its identity (a guard read for CI\'s game 539)', () => {
    const player1 = new TestPlayer('blue');
    const player2 = new TestPlayer('red');
    const game = Game.newInstance('gto', [player1, player2], player1, 'spectatorid');
    [player1, player2].forEach((p) => {
      p.popWaitingFor();
      p.plants = 16;
    });
    game.takeNextFinalGreeneryAction();
    const asked = player1.getWaitingFor();
    const serial = player1.waitingForSerial;
    expect(asked, 'blue is asked its final greenery').is.not.undefined;
    // THE LOOP RE-ENTERED (another seat's answer that ends its own business — the field: red's close of the final
    // sitting — goes «back in to find someone»): blue still holds the same question, the same identity.
    game.takeNextFinalGreeneryAction();
    expect(player1.getWaitingFor(), 'the same question, never a new one').to.eq(asked);
    expect(player1.waitingForSerial, 'the same identity — the client\'s pick stands on it').to.eq(serial);
    cast(player2.getWaitingFor(), undefined);
  });

  it('Final greenery placement in order of the current generation', () => {
    const player1 = new TestPlayer('blue');
    const player2 = new TestPlayer('green');
    const player3 = new TestPlayer('yellow');
    const player4 = new TestPlayer('red');
    const game = Game.newInstance('gto', [player1, player2, player3, player4], player3, 'spectatorid');

    [player1, player2, player3, player4].forEach((p) => {
      p.popWaitingFor();
      p.plants = 8;
    });

    game.takeNextFinalGreeneryAction();

    cast(player1.getWaitingFor(), undefined);
    cast(player2.getWaitingFor(), undefined);
    expect(player3.getWaitingFor()).is.not.undefined;
    cast(player4.getWaitingFor(), undefined);

    // Skipping plants placement. Option 1 is "Don't place plants".
    // This weird input is what would come from the server, and indicates "Don't place plants".
    player3.process({type: 'or', index: 1, response: {type: 'option'}});

    cast(player1.getWaitingFor(), undefined);
    cast(player2.getWaitingFor(), undefined);
    cast(player3.getWaitingFor(), undefined);
    expect(player4.getWaitingFor()).is.not.undefined;

    player4.process({type: 'or', index: 1, response: {type: 'option'}});

    expect(player1.getWaitingFor()).is.not.undefined;
    cast(player2.getWaitingFor(), undefined);
    cast(player3.getWaitingFor(), undefined);
    cast(player4.getWaitingFor(), undefined);

    player1.process({type: 'or', index: 1, response: {type: 'option'}});

    cast(player1.getWaitingFor(), undefined);
    expect(player2.getWaitingFor()).is.not.undefined;
    cast(player3.getWaitingFor(), undefined);
    cast(player4.getWaitingFor(), undefined);

    player2.process({type: 'or', index: 1, response: {type: 'option'}});

    cast(player1.getWaitingFor(), undefined);
    cast(player2.getWaitingFor(), undefined);
    cast(player3.getWaitingFor(), undefined);
    cast(player4.getWaitingFor(), undefined);

    expect(game.phase).eq(Phase.END);
  });

  it('Final greenery placement skips players without enough plants', () => {
    const player1 = new TestPlayer('blue');
    const player2 = new TestPlayer('green');
    const player3 = new TestPlayer('yellow');
    const player4 = new TestPlayer('red');
    const game = Game.newInstance('gto', [player1, player2, player3, player4], player2, 'spectatorid');
    game.incrementFirstPlayer();

    [player1, player2, player3, player4].forEach((p) => {
      p.popWaitingFor();
    });

    player1.plants = 8;
    player4.plants = 8;

    game.takeNextFinalGreeneryAction();

    // Even though player 3 is first player, they have no plants. So player 4 goes.

    cast(player1.getWaitingFor(), undefined);
    cast(player2.getWaitingFor(), undefined);
    cast(player3.getWaitingFor(), undefined);
    expect(player4.getWaitingFor()).is.not.undefined;

    // Skipping plants placement. Option 1 is "Don't place plants".
    // This weird input is what would come from the server, and indicates "Don't place plants".
    player4.process({type: 'or', index: 1, response: {type: 'option'}});

    // After that, player 1 has plants.
    expect(player1.getWaitingFor()).is.not.undefined;
    cast(player2.getWaitingFor(), undefined);
    cast(player3.getWaitingFor(), undefined);
    cast(player4.getWaitingFor(), undefined);

    player1.process({type: 'or', index: 1, response: {type: 'option'}});

    // But player 2 doesn't, and so the game is over.
    expect(game.phase).eq(Phase.END);
  });

  it('Final greenery placement is saved after each player', async () => {
    try {
      const db = new InMemoryDatabase();
      setTestDatabase(db);

      const player1 = new TestPlayer('blue');
      const player2 = new TestPlayer('green');
      let game = Game.newInstance('gto', [player1, player2], player1, 'spectatorid');

      game.players.forEach((p) => {
        (p as TestPlayer).popWaitingFor();
        p.plants = 8;
      });

      // Set up end-game conditions
      game.generation = 14;
      setTemperature(game, constants.MAX_TEMPERATURE);
      setOxygenLevel(game, constants.MAX_OXYGEN_LEVEL);
      maxOutOceans(player1);
      player1.plants = 8;

      // Pass last turn
      forceGenerationEnd(game);

      // Final greenery placement is considered part of the production phase.
      expect(game.phase).to.eq(Phase.PRODUCTION);

      expect(game.activePlayer.color).eq('blue');

      // Skipping plants placement. Option 1 is "Don't place plants".
      // This weird input is what would come from the server, and indicates "Don't place plants".
      player1.process({type: 'or', index: 1, response: {type: 'option'}});

      expect(game.activePlayer.color).eq('green');

      const serialized = await db.getGame(game.id);
      game = Game.deserialize(serialized);

      expect(game.activePlayer.color).eq('green');

      const options = cast(game.activePlayer.getWaitingFor(), OrOptions);
      expect(options.options[0].title).eq('Select space for greenery tile');
      expect(options.options[1].title).eq('Don\'t place a greenery');
    } finally {
      restoreTestDatabase();
    }
  });

  it('Should return players in turn order', () => {
    const player1 = new Player('p1', 'blue', false, 0, 'p1-id');
    const player2 = new Player('p2', 'green', false, 0, 'p2-id');
    const player3 = new Player('p3', 'yellow', false, 0, 'p3-id');
    const player4 = new Player('p4', 'red', false, 0, 'p4-id');
    const game = Game.newInstance('gto', [player1, player2, player3, player4], player3, 'spectatorid');

    expect(game.playersInGenerationOrder.map(toName)).deep.eq(['p3', 'p4', 'p1', 'p2']);

    game.incrementFirstPlayer();
    expect(game.playersInGenerationOrder.map(toName)).deep.eq(['p4', 'p1', 'p2', 'p3']);

    game.incrementFirstPlayer();
    expect(game.playersInGenerationOrder.map(toName)).deep.eq(['p1', 'p2', 'p3', 'p4']);

    game.incrementFirstPlayer();
    expect(game.playersInGenerationOrder.map(toName)).deep.eq(['p2', 'p3', 'p4', 'p1']);

    game.incrementFirstPlayer();
    expect(game.playersInGenerationOrder.map(toName)).deep.eq(['p3', 'p4', 'p1', 'p2']);
  });

  it('Gets card player for corporation card', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gto', [player], player, 'spectatorid');
    const card = new SaturnSystems();
    player.playedCards.push(card);
    expect(game.getCardPlayerOrThrow(card.name)).to.eq(player);
  });

  it('Does not assign player to ocean after placement', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-oceanz', [player], player, 'spectatorid');
    const spaceId: SpaceId = game.board.getAvailableSpacesForOcean(player)[0].id;
    addOcean(player, spaceId);

    const space: Space = game.board.getSpaceOrThrow(spaceId);
    expect(space.player).is.undefined;
  });

  it('Check Ecologist Milestone', () => {
    const player = TestPlayer.BLUE.newPlayer();

    const ecologist = new Ecologist();

    player.tagsForTest = {plant: 1, microbe: 1};
    expect(ecologist.canClaim(player)).is.not.true;
    player.tagsForTest = {plant: 1, microbe: 1, wild: 2};
    expect(ecologist.canClaim(player)).is.true;
  });

  it('Generates random milestones and awards', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const gameOptions = {boardName: BoardName.HELLAS, randomMA: RandomMAOptionType.UNLIMITED};
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', gameOptions);

    const prevMilestones = game.milestones.map(toName).sort();
    const prevAwards = game.awards.map(toName).sort();

    const game2 = Game.newInstance('game-foobar2', [player, player2], player, 'spectatorid', gameOptions);

    const milestones = game2.milestones.map(toName).sort();
    const awards = game2.awards.map(toName).sort();

    expect(prevMilestones).to.not.eq(milestones);
    expect(prevAwards).to.not.eq(awards);
  });

  // https://github.com/terraforming-mars/terraforming-mars/issues/5572
  it('Milestones can be claimed', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', {});
    player.popWaitingFor();

    player.setTerraformRating(35); // Can claim Terraformer29 milestone

    player.megaCredits = 7;
    // Cannot afford milestone.
    const actions = cast(player.getActions(), OrOptions);

    expect(actions.options.find((option) => option.title === 'Claim a milestone')).is.undefined;

    player.megaCredits = 8;
    const actions2 = cast(player.getActions(), OrOptions);
    const claimMilestoneAction = cast(actions2.options.find((option) => option.title === 'Claim a milestone'), OrOptions);
    claimMilestoneAction.options[0].cb();
    runAllActions(game);
    expect(game.claimedMilestones.some((cm) => cm.milestone.name === 'Terraformer29' && cm.player === player)).is.true;
  });

  // https://github.com/terraforming-mars/terraforming-mars/issues/5572
  it('Milestones cannot be claimed twice', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', {});
    player.popWaitingFor();

    player.setTerraformRating(35); // Can claim Terraformer29 milestone
    player.megaCredits = 8;
    const actions = cast(player.getActions(), OrOptions);
    const claimMilestoneAction = cast(actions.options.find((option) => option.title === 'Claim a milestone'), OrOptions);
    claimMilestoneAction.options[0].cb();
    runAllActions(game);
    expect(game.claimedMilestones.some((cm) => cm.milestone.name === 'Terraformer29' && cm.player === player)).is.true;

    expect(() => claimMilestoneAction.options[0].cb()).to.throw(/Terraformer29 is already claimed/);
    const actions2 = cast(player.getActions(), OrOptions);
    expect(actions2.options.some((option) => option.title === 'Claim a milestone')).is.false;
  });

  it('specifically-requested corps override expansion corps', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const corpsFromTurmoil = [
      CardName.LAKEFRONT_RESORTS,
      CardName.PRISTAR,
      CardName.TERRALABS_RESEARCH,
      CardName.UTOPIA_INVEST,
    ];
    const gameOptions = {customCorporationsList: corpsFromTurmoil, turmoilExtension: false};
    Game.newInstance('gameid', [player, player2], player, 'spectatorid', gameOptions);

    const corpsAssignedToPlayers =
            [...player.dealtCorporationCards, ...player2.dealtCorporationCards].map(toName);

    expect(corpsAssignedToPlayers).has.members(corpsFromTurmoil);
  });

  it('specifically-requested preludes override expansion preludes', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const customPreludes = [
      CardName.MERGER,
      CardName.CORPORATE_ARCHIVES,
      CardName.SURVEY_MISSION,
      CardName.DESIGN_COMPANY,
      CardName.PERSONAL_AGENDA,
      CardName.VITAL_COLONY,
      CardName.STRATEGIC_BASE_PLANNING,
      CardName.EXPERIENCED_MARTIANS,
    ];
    const gameOptions = {preludeExtension: true, customPreludes, pathfindersExpansion: false, promoCardsOption: false};
    Game.newInstance('gameid', [player, player2], player, 'spectatorid', gameOptions);

    const assignedPreludes =
            [...player.dealtPreludeCards, ...player2.dealtPreludeCards].map(toName);

    expect(assignedPreludes).has.members(customPreludes);
  });

  it('specifically-requested project cards are dealt in the first hand', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const customProjectCards = [
      CardName.ALGAE,
      CardName.BUSHES,
      CardName.LICHEN,
      CardName.MOSS,
    ];
    Game.newInstance('gameid', [player, player2], player, 'spectatorid', {customProjectCards});

    const dealt = [...player.dealtProjectCards, ...player2.dealtProjectCards].map(toName);

    expect(dealt).to.include.members(customProjectCards);
  });

  it('deals a requested project card whose module is not even in the game', () => {
    const player = TestPlayer.BLUE.newPlayer();
    // A Venus card in a game without Venus: the guarantee joins the pool first
    // (GameCards) and is then put on top of the deck (Deck.shuffle).
    const customProjectCards = [CardName.FREYJA_BIODOMES];
    Game.newInstance('gameid', [player], player, 'spectatorid', {customProjectCards, venusNextExtension: false});

    expect(player.dealtProjectCards.map(toName)).to.include(CardName.FREYJA_BIODOMES);
  });

  // The e2e driver (`createGameWithCards`) puts EVERY name a spec asks for into this list, corporations and preludes
  // included, so a spec's card is placed instead of fished for: the list keeps only the project cards.
  it('a corporation or a prelude among the requested project cards changes nothing of the deal', () => {
    const deal = (customProjectCards: Array<CardName>) => {
      const player = TestPlayer.BLUE.newPlayer();
      const game = Game.newInstance('gameid', [player], player, 'spectatorid', {customProjectCards, preludeExtension: true}, 42);
      return {
        projects: player.dealtProjectCards.map(toName),
        corporations: player.dealtCorporationCards.map(toName),
        preludes: player.dealtPreludeCards.map(toName),
        deck: game.projectDeck.drawPile.map(toName),
      };
    };
    const plain = deal([CardName.RESEARCH]);
    const mixed = deal([CardName.RESEARCH, CardName.TERACTOR, CardName.ALLIED_BANK]);

    expect(plain.projects).to.include(CardName.RESEARCH);
    expect(mixed, 'the same projects, corporations, preludes and deck').deep.eq(plain);
    expect(mixed.deck).to.not.include(CardName.TERACTOR);
    // …and a spec that asks for a corporation alone plays the game it played before.
    expect(deal([CardName.TERACTOR])).deep.eq(deal([]));
  });

  it('throws if Delta Project is in customPreludes', () => {
    const player = TestPlayer.BLUE.newPlayer();
    expect(() => Game.newInstance('gameid', [player], player, 'spectatorid', {
      deltaProjectExpansion: true,
      preludeExtension: true,
      customPreludes: [CardName.DELTA_PROJECT, CardName.ALLIED_BANK],
    })).to.throw();
  });

  it('throws if Delta Project is banned', () => {
    const player = TestPlayer.BLUE.newPlayer();
    expect(() => Game.newInstance('gameid', [player], player, 'spectatorid', {
      deltaProjectExpansion: true,
      bannedCards: [CardName.DELTA_PROJECT],
    })).to.throw();
  });

  it('fails when the same id appears in two players', () => {
    const player1 = new Player('name', 'blue', false, 0, 'p-id3');
    const player2 = new Player('name', 'red', false, 0, 'p-id3');
    expect(
      () => Game.newInstance('gameid', [player1, player2], player1, 'spectatorid'))
      .to.throw(Error, /Duplicate player found: \[p-id3,p-id3\]/);
  });

  it('fails when first player is absent from the list of players.', () => {
    expect(
      () => Game.newInstance('gameid', [TestPlayer.RED.newPlayer(), TestPlayer.BLUE.newPlayer()], TestPlayer.YELLOW.newPlayer(), 'spectatorid'))
      .to.throw(Error, /Cannot find first player/);
  });

  it('fails when the same color appears in two players', () => {
    const player1 = new Player('name', 'red', false, 0, 'p-id1');
    const player2 = new Player('name', 'red', false, 0, 'p-id2');
    expect(
      () => Game.newInstance('gameid', [player1, player2], player1, 'spectatorid'))
      .to.throw(Error, /Duplicate color found/);
  });

  it('grant space bonus sanity test', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid');
    const space = game.board.getAvailableSpacesOnLand(player)[0];

    space.bonus = [SpaceBonus.DRAW_CARD, SpaceBonus.DRAW_CARD, SpaceBonus.DRAW_CARD, SpaceBonus.DRAW_CARD, SpaceBonus.PLANT, SpaceBonus.TITANIUM];
    expect(player.cardsInHand).has.length(0);
    expect(player.plants).eq(0);
    expect(player.titanium).eq(0);

    game.addTile(player, space, {tileType: TileType.GREENERY});

    expect(player.cardsInHand).has.length(4);
    expect(player.plants).eq(1);
    expect(player.titanium).eq(1);
  });

  it('grants the standard resource space bonus', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid');
    const space = game.board.getAvailableSpacesOnLand(player)[0];
    space.bonus = [SpaceBonus.STANDARD_RESOURCE];

    game.addTile(player, space, {tileType: TileType.GREENERY});
    runAllActions(game);

    const selectResource = cast(player.popWaitingFor(), SelectResource);
    expect(selectResource.include).to.have.members(['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat']);
    selectResource.process({type: 'resource', resource: 'titanium'});
    expect(player.titanium).eq(1);
  });

  it('Ocean upgrade tiles can be placed on ocean spaces without Ares or Pathfinders', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('game-ocean-upgrade', [player], player, 'spectatorid');
    const oceanSpace = addOcean(player);

    // Placing an ocean city tile on top of an existing ocean should not throw,
    // even without Ares or Pathfinders expansion enabled.
    expect(() => {
      game.addTile(player, oceanSpace, {tileType: TileType.NEW_HOLLAND});
    }).to.not.throw();
    expect(oceanSpace.tile!.tileType).to.eq(TileType.NEW_HOLLAND);
  });

  /**
   * ensure as we modify properties we consider
   * serialization. if this fails update SerializedGame
   * to match
   */
  it('serializes properties', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid');
    game.monsInsuranceOwner = undefined;
    game.syndicatePirateRaider = undefined;
    game.moonData = undefined;
    game.pathfindersData = undefined;
    const serialized = game.serialize();
    assertIsJSON(serialized);
    const serializedKeys = Object.keys(serialized);

    // 'marsIsTerraformedAnnounced' is private, so it is not in keyof Game, but it
    // is still an enumerable runtime property that must be accounted for here.
    const unserializedFieldsInGame: Array<keyof Game | 'marsIsTerraformedAnnounced' | 'finalGreeneryStarted' | 'researchDraining' | 'actionSerial' | 'actionActor'> = [
      // The identity of the action now running (#380 — `OncePerAction`): advanced only by `Player.takeAction` once its
      // queue has drained, and never stored — a save is taken right after it advances, so whatever a card remembers of
      // it is already spent at every save, and a loaded game starts a fresh action.
      'actionSerial',
      // …and WHO takes it (`Game.actionTaker` — P63's «an action you take»): set with the identity, never stored — a
      // loaded game begins a unit no seat takes, and its action phase's `takeAction` begins its seat's again.
      'actionActor',
      // The Ares adjacency presentation manifest — a bounded transient ring
      // (a restart loses only the animation, never the money).
      'aresAdjacencyGrants',
      // The per-neighbour card payout ring (TR21 Arboretum) — the same law: a
      // restart loses only the scene, never the data (the journal keeps it).
      'cardAdjacencyPayouts',
      'cardReactions',
      // The scale-step payout ring (TR24 Venusian Census, Aphrodite) — the same law.
      'scaleStepRewards',
      // The parameter-swing ring (TR47 Ecological Experiment) — the same law: a restart loses only the scene
      // «ОБРАТНЫЙ ХОД», never the parameters (the journal keeps the lowering).
      'parameterSwings',
      'createdTime',
      // The finale's own in-progress flag (PL-302) — re-derived on every entry of the final greenery loop, a loaded
      // game's included (the restore path re-enters the loop), so a restart loses nothing.
      'finalGreeneryStarted',
      'discardedColonies',
      'doubleDownPrelude',
      // The analytics recorder serializes as `gameEvents` + `eventSeq`, not `events`.
      'events',
      'inDoubleDown',
      'inputsThisRound',
      'inTurmoil',
      'playersInGenerationOrder',
      'marsIsTerraformedAnnounced',
      // The ways out of the research phase still RUNNING — each waits on the deferred queue, which is never
      // serialized either: a loaded game has none in flight (the barrier is re-derived from `researchedPlayers`).
      'researchDraining',
      'monsInsuranceOwner',
      'resettable',
      'rng',
      // The tile-move presentation ring (TR14 Re-settlement) — the same law as
      // `aresAdjacencyGrants`: a restart loses only the animation, never the rule.
      'tileMoves',
      // …and the tile-placement ring (the tile language, W3 — who placed, what the cell paid): the same law.
      'tilePlacements',
      // …and a cell's chosen standard resource (Amazonis Planitia — `cellResourcePayouts`): the same law.
      'cellResourcePayouts',
      'underworldDraftEnabled',
      // A player acting as the World Government mid-action (P67 · GL) — set and cleared inside one action, and no save
      // is taken while it stands (WorldGovernmentAdvisor.spec § A10): a restart reloads the save from before the action.
      'worldGovernmentAct',
      'max',
      // Derived from the board name at construction (upstream b745cb9a00) — never stored.
      'globalParameterTracks',
    ];
    const serializedValuesNotInGame: Array<keyof SerializedGame> = [
      'seed',
      'currentSeed',
      'createdTimeMs',
      'gameEvents',
      'eventSeq'];

    const gameKeys = Object.keys(game);

    for (const field of unserializedFieldsInGame) {
      expect(serializedKeys).does.not.include(field);
      expect(gameKeys).does.include(field);
    }
    for (const field of serializedValuesNotInGame) {
      expect(gameKeys).does.not.include(field);
      expect(serializedKeys).does.include(field);
    }

    expect(serializedKeys.concat(...unserializedFieldsInGame).sort())
      .deep.eq(gameKeys.concat(...serializedValuesNotInGame).sort());
  });

  it('deserializing a game without moon data still loads', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {moonExpansion: false});
    const serialized = game.serialize();
    delete serialized['moonData'];
    const deserialized = Game.deserialize(serialized);
    expect(deserialized.moonData).is.undefined;
  });

  it('deserializing a game without pathfinders still loads', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {pathfindersExpansion: false});
    const serialized = game.serialize();
    (serialized.gameOptions as any).pathfindersData = undefined;
    const deserialized = Game.deserialize(serialized);
    expect(deserialized.pathfindersData).is.undefined;
  });

  it('deserializing a game migrates moon-logistics to moon-logistic', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {moonExpansion: true});
    const serialized = game.serialize();
    serialized.globalsPerGeneration = [
      {'moon-logistics': 3, 'moon-habitat': 1} as any,
      {'moon-mining': 2},
    ];
    const deserialized = Game.deserialize(serialized);
    expect(deserialized.globalsPerGeneration).deep.eq([
      {'moon-logistic': 3, 'moon-habitat': 1},
      {'moon-mining': 2},
    ]);
  });

  it('deserializing a game replaces invalid escape velocity options with defaults', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {
      escapeVelocity: {
        thresholdMinutes: 35,
        bonusSectionsPerAction: 2,
        // Before the server validated escape velocity options, a cleared form field was stored as "".
        penaltyPeriodMinutes: '' as unknown as number,
        penaltyVPPerPeriod: 1,
      },
    });
    const deserialized = Game.deserialize(game.serialize());
    expect(deserialized.gameOptions.escapeVelocity).deep.eq({
      thresholdMinutes: 35,
      bonusSectionsPerAction: 2,
      penaltyPeriodMinutes: 2,
      penaltyVPPerPeriod: 1,
    });
  });

  it('deserializing a game with legacy colony space ids', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {pathfindersExpansion: true});
    const serialized = game.serialize();

    const legacy = (id: SpaceId) => id.startsWith('c') ? id.substring(1) as SpaceId : id;
    serialized.board.spaces = serialized.board.spaces.map((space) => ({...space, id: legacy(space.id)}));
    expect(serialized.board.spaces.map((space) => space.id)).includes('01');
    expect(serialized.board.spaces.map((space) => space.id)).includes('75');

    const deserialized = Game.deserialize(serialized);

    expect(deserialized.board.spaces.map((space) => space.id)).deep.eq(game.board.spaces.map((space) => space.id));
    expect(deserialized.board.getSpaceOrThrow(SpaceName.GANYMEDE_COLONY).spaceType).eq(SpaceType.COLONY);
    expect(deserialized.board.getSpaceOrThrow(SpaceName.CERES_SPACEPORT).spaceType).eq(SpaceType.COLONY);
  });

  it('deserializing a game with St. Joseph cathedrals on legacy colony space ids', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {pathfindersExpansion: true});
    const serialized = game.serialize();
    serialized.stJosephCathedrals = ['75', '31'];

    const deserialized = Game.deserialize(serialized);

    expect(deserialized.stJosephCathedrals).deep.eq([SpaceName.CERES_SPACEPORT, '31']);
  });

  it('deserializing a game with awards', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {pathfindersExpansion: false});
    const scientist = game.awards.find((award) => award.name === 'Scientist')!;
    game.fundedAwards.push({
      award: scientist,
      player: player,
    });
    const serialized = game.serialize();
    expect(serialized.fundedAwards).deep.eq([{
      name: 'Scientist',
      playerId: 'p-blue-id',
    }]);
    const deserialized = Game.deserialize(serialized);
    expect(deserialized.awards).deep.eq(game.awards);
    expect(deserialized.fundedAwards).has.length(1);
    expect(deserialized.fundedAwards[0].award.name).eq('Scientist');
    expect(deserialized.fundedAwards[0].player.id).eq('p-blue-id');
  });

  // it('deserializing a game with renamed awards', () => {
  //   const player = TestPlayer.BLUE.newPlayer();
  //   const player2 = TestPlayer.RED.newPlayer();
  //   const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid');
  //   const engineer = new AmazonisEngineer();

  //   game.awards.unshift(engineer);

  //   game.fundedAwards.push({
  //     award: engineer,
  //     player: player,
  //   });

  //   const serialized = game.serialize();
  //   expect(serialized.awards[0]).eq('A. Engineer');
  //   expect(serialized.fundedAwards[0].name).eq('A. Engineer');

  //   serialized.awards[0] = 'Engineer' as any;
  //   serialized.fundedAwards[0].name = 'Engineer' as any;

  //   const deserialized = Game.deserialize(serialized);
  //   expect(deserialized.awards[0]).deep.eq(engineer);
  //   expect(deserialized.fundedAwards).has.length(1);
  //   expect(deserialized.fundedAwards[0].award.name).eq('A. Engineer');
  //   expect(deserialized.fundedAwards[0].player.id).eq('p-blue-id');
  // });

  // https://github.com/terraforming-mars/terraforming-mars/issues/5572
  it('dealing with awards accidentally funded twice', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', {pathfindersExpansion: false});
    const scientist = game.awards.find((award) => award.name === 'Scientist')!;

    game.fundedAwards.push({
      award: scientist,
      player: player,
    });

    game.fundedAwards.push({
      award: scientist,
      player: player,
    });

    const serialized = game.serialize();
    // Serializing both of these isn't great, but it's how it works, and demonstrates how the
    // duplication goes away during deserialization
    expect(serialized.fundedAwards).deep.eq([{
      name: 'Scientist',
      playerId: 'p-blue-id',
    },
    {
      name: 'Scientist',
      playerId: 'p-blue-id',
    }]);

    const deserialized = Game.deserialize(serialized);
    expect(deserialized.fundedAwards).has.length(1);
    expect(deserialized.fundedAwards[0].award.name).eq('Scientist');
    expect(deserialized.fundedAwards[0].player.id).eq('p-blue-id');
  });


  it('deserializing a game with milestones', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', {pathfindersExpansion: false});
    const terraformier = game.milestones.find((milestone) => milestone.name === 'Terraformer29')!;

    game.claimedMilestones.push({
      milestone: terraformier,
      player: player,
    });
    const serialized = game.serialize();
    expect(serialized.claimedMilestones).deep.eq([{
      name: 'Terraformer29',
      playerId: 'p-blue-id',
    }]);
  });

  it('deserializing a game with renamed milestones', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid');
    const spacefarer = new Spacefarer();

    game.milestones.unshift(spacefarer);

    game.claimedMilestones.push({
      milestone: spacefarer,
      player: player,
    });

    const serialized = game.serialize();
    expect(serialized.milestones[0]).eq('T. Spacefarer');
    expect(serialized.claimedMilestones[0].name).eq('T. Spacefarer');

    serialized.milestones[0] = 'Spacefarer' as any;
    serialized.claimedMilestones[0].name = 'Spacefarer' as any;

    const deserialized = Game.deserialize(serialized);
    expect(deserialized.milestones[0]).deep.eq(spacefarer);
    expect(deserialized.claimedMilestones).has.length(1);
    expect(deserialized.claimedMilestones[0].milestone.name).eq('T. Spacefarer');
    expect(deserialized.claimedMilestones[0].player.id).eq('p-blue-id');
  });

  // https://github.com/terraforming-mars/terraforming-mars/issues/5572
  it('dealing with milestones accidentally claimed twice', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', {pathfindersExpansion: false});
    const terraformier = game.milestones.find((milestone) => milestone.name === 'Terraformer29')!;

    game.claimedMilestones.push({
      milestone: terraformier,
      player: player,
    });

    game.claimedMilestones.push({
      milestone: terraformier,
      player: player,
    });

    const serialized = game.serialize();
    // Serializing both of these isn't great, but it's how it works, and demonstrates how the
    // duplication goes away during deserialization
    expect(serialized.claimedMilestones).deep.eq([{
      name: 'Terraformer29',
      playerId: 'p-blue-id',
    },
    {
      name: 'Terraformer29',
      playerId: 'p-blue-id',
    }]);

    const deserialized = Game.deserialize(serialized);
    expect(deserialized.claimedMilestones).has.length(1);
    expect(deserialized.claimedMilestones[0].milestone.name).eq('Terraformer29');
    expect(deserialized.claimedMilestones[0].player.id).eq('p-blue-id');
  });

  it('deserializing a colonies game includes discarded colonies #4522', () => {
    const toName = (x: IColony) => x.name;
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', {coloniesExtension: false});

    const colonyNames = game.colonies.map(toName);
    const discardedColonyNames = game.discardedColonies.map(toName);

    const serialized = game.serialize();
    const deserialized = Game.deserialize(serialized);
    expect(deserialized.colonies.map(toName)).has.members(colonyNames);
    expect(deserialized.discardedColonies.map(toName)).has.members(discardedColonyNames);
  });

  it('wgt includes all parameters at the game start', () => {
    const player = new Player('blue', 'blue', false, 0, 'p-blue');
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {venusNextExtension: false});
    game.worldGovernmentTerraforming();
    const parameters = waitingForGlobalParameters(player);
    expect(parameters).to.have.members([
      GlobalParameter.OXYGEN,
      GlobalParameter.TEMPERATURE,
      GlobalParameter.OCEANS]);
  });

  it('wgt includes all parameters at the game start, with Venus', () => {
    const player = new Player('blue', 'blue', false, 0, 'p-blue');
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {venusNextExtension: true});
    game.worldGovernmentTerraforming();
    const parameters = waitingForGlobalParameters(player);
    expect(parameters).to.have.members([
      GlobalParameter.OXYGEN,
      GlobalParameter.TEMPERATURE,
      GlobalParameter.OCEANS,
      GlobalParameter.VENUS]);
  });

  it('wgt includes all parameters at the game start, with The Moon', () => {
    const player = new Player('blue', 'blue', false, 0, 'p-blue');
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {venusNextExtension: false, moonExpansion: true});
    game.worldGovernmentTerraforming();
    const parameters = waitingForGlobalParameters(player);
    expect(parameters).to.have.members([
      GlobalParameter.OXYGEN,
      GlobalParameter.TEMPERATURE,
      GlobalParameter.OCEANS,
      GlobalParameter.MOON_MINING_RATE,
      GlobalParameter.MOON_HABITAT_RATE,
      GlobalParameter.MOON_LOGISTIC_RATE]);
  });

  it('Deal preludes when starting preludes is undefined', () => {
    const player = TestPlayer.BLUE.newPlayer();
    Game.newInstance('gameid', [player], player, 'spectatorid', {preludeExtension: true, startingPreludes: undefined});
    expect(player.dealtPreludeCards).has.lengthOf(4);
  });

  it('Deal preludes when starting preludes is defined, 3', () => {
    const player = TestPlayer.BLUE.newPlayer();
    Game.newInstance('gameid', [player], player, 'spectatorid', {preludeExtension: true, startingPreludes: 3});
    expect(player.dealtPreludeCards).has.lengthOf(4);
  });

  it('Deal preludes when starting preludes is defined, 6', () => {
    const player = TestPlayer.BLUE.newPlayer();
    Game.newInstance('gameid', [player], player, 'spectatorid', {preludeExtension: true, startingPreludes: 6});
    expect(player.dealtPreludeCards).has.lengthOf(6);
  });

  it('Deal preludes when starting preludes is defined, 1; expect 4 preludes in hand', () => {
    const player = TestPlayer.BLUE.newPlayer();
    Game.newInstance('gameid', [player], player, 'spectatorid', {preludeExtension: true, startingPreludes: 1});
    expect(player.dealtPreludeCards).has.lengthOf(4);
  });

  it('test mode overrides starting cards and resources', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('gameid', [player, player2], player, 'spectatorid', {
      testMode: true,
      preludeExtension: true,
      venusNextExtension: true,
      coloniesExtension: true,
      promoCardsOption: true,
      communityCardsOption: true,
    });

    expect(player.dealtCorporationCards).has.lengthOf(constants.TEST_MODE_CORPORATION_CARDS_DEALT_PER_PLAYER);
    expect(player2.dealtCorporationCards).has.lengthOf(constants.TEST_MODE_CORPORATION_CARDS_DEALT_PER_PLAYER);
    expect(player.dealtPreludeCards).has.lengthOf(constants.TEST_MODE_PRELUDE_CARDS_DEALT_PER_PLAYER);
    expect(player2.dealtPreludeCards).has.lengthOf(constants.TEST_MODE_PRELUDE_CARDS_DEALT_PER_PLAYER);
    expect(player.dealtProjectCards).has.lengthOf(constants.TEST_MODE_PROJECT_CARDS_DEALT_PER_PLAYER);
    expect(player2.dealtProjectCards).has.lengthOf(constants.TEST_MODE_PROJECT_CARDS_DEALT_PER_PLAYER);

    const corpName = new Map<TestPlayer, CardName>();
    function selectAllInitialCards(player: TestPlayer) {
      const input = cast(player.getWaitingFor(), SelectInitialCards);
      corpName.set(player, player.dealtCorporationCards[0].name);
      input.process({type: 'initialCards', responses: [
        {type: 'card', cards: [player.dealtCorporationCards[0].name]},
        {type: 'card', cards: player.dealtPreludeCards.slice(0, 2).map(toName)},
        {type: 'card', cards: player.dealtProjectCards.map(toName)},
      ]}, player);
    }

    selectAllInitialCards(player);
    selectAllInitialCards(player2);

    // Test mode now rides the SAME deferred start flow as a normal game: the
    // corporation is played on an explicit press, then the bought cards are
    // paid on a second press — the full test stock is (re)applied around both,
    // so the player still begins with everything maxed out.
    for (const testPlayer of [player, player2]) {
      expect(testPlayer.getWaitingFor()?.startGamePrompt).deep.eq({kind: 'corporationPlay'});
      testPlayer.process({type: 'card', cards: [corpName.get(testPlayer)!]});
      runAllActions(game);
      expect(testPlayer.getWaitingFor()?.startGamePrompt?.kind).eq('corporationPay');
      // THE LEDGER of the deferred bill — what the client's pre-payment window reads while another question may stand
      // between the play and the bill (a solo table's colony pick): set at the play, cleared by the payment.
      expect(testPlayer.cardPaymentOwed?.cards, 'the bill is owed').eq(testPlayer.dealtProjectCards.length);
      testPlayer.process({type: 'option'});
      runAllActions(game);
      expect(testPlayer.cardPaymentOwed, 'paid').is.undefined;
    }

    for (const testPlayer of [player, player2]) {
      expect(testPlayer.megaCredits).eq(constants.TEST_MODE_STARTING_RESOURCE_COUNT);
      expect(testPlayer.steel).eq(constants.TEST_MODE_STARTING_RESOURCE_COUNT);
      expect(testPlayer.titanium).eq(constants.TEST_MODE_STARTING_RESOURCE_COUNT);
      expect(testPlayer.plants).eq(constants.TEST_MODE_STARTING_RESOURCE_COUNT);
      expect(testPlayer.energy).eq(constants.TEST_MODE_STARTING_RESOURCE_COUNT);
      expect(testPlayer.heat).eq(constants.TEST_MODE_STARTING_RESOURCE_COUNT);
    }
  });

  it('test mode starts the initial project draft with 10 cards per iteration', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    Game.newInstance('gameid', [player, player2], player, 'spectatorid', {
      testMode: true,
      initialDraftVariant: true,
      venusNextExtension: true,
      coloniesExtension: true,
      promoCardsOption: true,
      communityCardsOption: true,
    });

    expect(player.draftHand).has.lengthOf(constants.TEST_MODE_INITIAL_DRAFT_PROJECT_CARDS_PER_ITERATION);
    expect(player2.draftHand).has.lengthOf(constants.TEST_MODE_INITIAL_DRAFT_PROJECT_CARDS_PER_ITERATION);
  });

  it('Deal CEOs when starting CEOs is undefined', () => {
    const player = TestPlayer.BLUE.newPlayer();
    Game.newInstance('gameid', [player], player, 'spectatorid', {ceoExtension: true, startingCeos: undefined});
    expect(player.dealtCeoCards).has.lengthOf(3);
  });

  it('Deal CEOs when starting CEOs is defined, 4', () => {
    const player = TestPlayer.BLUE.newPlayer();
    Game.newInstance('gameid', [player], player, 'spectatorid', {ceoExtension: true, startingCeos: 4});
    expect(player.dealtCeoCards).has.lengthOf(4);
  });

  it('Arctic Algae works during WGT', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    player.playedCards.push(new ArcticAlgae());
    // player2 is first player, and will resolve WGT.
    const game = Game.newInstance('gameid', [player, player2], player2, 'spectatorid', {venusNextExtension: true});
    game.worldGovernmentTerraforming();
    const orOptions = cast(player2.popWaitingFor(), OrOptions);
    const oceanAction = cast(orOptions.options.filter((o) => o.title.toString() === 'Add an ocean')[0], SelectSpace);
    assertPlaceOcean(player2, oceanAction);
    expect(player.plants).to.eq(0);
    runAllActions(game);
    expect(player.plants).to.eq(2);
  });

  it('Arctic Algae works during WGT before Turmoil', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    player.playedCards.push(new ArcticAlgae());
    // player2 is first player, and will resolve WGT.
    const game = Game.newInstance('gameid', [player, player2], player2, 'spectatorid', {venusNextExtension: true, turmoilExtension: true});

  game.turmoil!.currentGlobalEvent = new TiredEarth(); // Lose one plant for each earth tag you have.
  player.tagsForTest = {earth: 1};

  game.worldGovernmentTerraforming();
  // The callback will gain 2 plants and lose 1 plant.
  doWait(player2, OrOptions, (orOptions) => {
    const oceanAction = cast(orOptions.options.filter((o) => o.title.toString() === 'Add an ocean')[0], SelectSpace);
    assertPlaceOcean(player2, oceanAction);
  });

  expect(player.plants).to.eq(1);
  });

  it('game.tags excludes values accordingly', () => {
    const player = TestPlayer.BLUE.newPlayer();
    let game = Game.newInstance('gameid', [player], player, 'spectatorid', {pathfindersExpansion: true});
    expect(game.tags).does.not.include(Tag.VENUS);

    // Dyson Screens has a Venus tag.
    game = Game.newInstance('gameid', [player], player, 'spectatorid', {pathfindersExpansion: true, includedCards: [
      CardName.DYSON_SCREENS,
    ]});
    expect(game.tags).to.include(Tag.VENUS);
  });

  it('creating game sets expansions', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {pathfindersExpansion: true});
    expect(game.gameOptions.pathfindersExpansion).is.true;
    expect(game.gameOptions.expansions.pathfinders).is.true;
  });

  it('deserializing game sets expansions', () => {
    const player = TestPlayer.BLUE.newPlayer();
    const game = Game.newInstance('gameid', [player], player, 'spectatorid', {pathfindersExpansion: true});
    const serialized = game.serialize();

    expect(serialized.gameOptions.expansions.pathfinders).is.true;

    const game2 = Game.deserialize(serialized);

    expect(game2.gameOptions.pathfindersExpansion).is.true;
    expect(game2.gameOptions.expansions.pathfinders).is.true;
  });
});

function assertIsJSON(serialized: any) {
  for (const field in serialized) {
    if (serialized.hasOwnProperty(field)) {
      const val = serialized[field];
      const type = typeof(val);
      if (type === 'object') {
        assertIsJSON(val);
      } else if (type === 'function') {
        throw new Error(field + ' is invalid');
      }
    }
  }
}

function waitingForGlobalParameters(player: Player): Array<GlobalParameter> {
  function titlesToGlobalParameter(title: string): GlobalParameter {
    if (title.includes('temperature')) {
      return GlobalParameter.TEMPERATURE;
    }
    if (title.includes('ocean')) {
      return GlobalParameter.OCEANS;
    }
    if (title.includes('oxygen')) {
      return GlobalParameter.OXYGEN;
    }
    if (title.includes('Venus')) {
      return GlobalParameter.VENUS;
    }
    if (title.includes('habitat')) {
      return GlobalParameter.MOON_HABITAT_RATE;
    }
    if (title.includes('mining')) {
      return GlobalParameter.MOON_MINING_RATE;
    }
    if (title.includes('logistic')) {
      return GlobalParameter.MOON_LOGISTIC_RATE;
    }
    throw new Error('title does not match any description: ' + title);
  }
  return cast(player.getWaitingFor(), OrOptions).options.map((o) => o.title as string).map(titlesToGlobalParameter);
}
