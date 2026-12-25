import {expect} from 'chai';
import {testGame, TestGameOptions} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {runAllActions, setOxygenLevel, setTemperature} from '../TestingUtils';
import {cast} from '../../src/common/utils/utils';
import {testAutomaGame} from '../automa/AutomaTestGame';
import {quietResolutionOf, seatEnacted} from '../parliament/parliamentArrange';
import {IGame} from '../../src/server/IGame';
import {IPlayer} from '../../src/server/IPlayer';
import {Space} from '../../src/server/boards/Space';
import {Board} from '../../src/server/boards/Board';
import {boardCellPreview, boardCellPreviewFor} from '../../src/server/boards/BoardInformationEngine';
import {BoardFact, BoardPlacementPreview} from '../../src/common/boards/BoardInformationFacts';
import {BoardName} from '../../src/common/boards/BoardName';
import {SpaceBonus} from '../../src/common/boards/SpaceBonus';
import {SpaceType} from '../../src/common/boards/SpaceType';
import {buildDossierRows} from '../../src/client/console/placementDossier';
import {SelectSpaceModel} from '../../src/common/models/PlayerInputModel';
import {CardName} from '../../src/common/cards/CardName';
import {Phase} from '../../src/common/Phase';
import {PartyName} from '../../src/common/turmoil/PartyName';
import {Tag} from '../../src/common/cards/Tag';
import {TileType} from '../../src/common/TileType';
import {MarsBotCorpId} from '../../src/common/automa/AutomaTypes';
import {SelectSpace} from '../../src/server/inputs/SelectSpace';
import {PlaceOceanTile} from '../../src/server/deferredActions/PlaceOceanTile';
import {MiningArea} from '../../src/server/cards/base/MiningArea';
import {Fish} from '../../src/server/cards/base/Fish';
import {ArcadianCommunities} from '../../src/server/cards/promo/ArcadianCommunities';
import {MiningGuild} from '../../src/server/cards/corporation/MiningGuild';
import {TharsisRepublic} from '../../src/server/cards/corporation/TharsisRepublic';
import {MainBeltAsteroids} from '../../src/server/cards/prelude2/MainBeltAsteroids';
import {CometAiming} from '../../src/server/cards/promo/CometAiming';
import {PreservationProgram} from '../../src/server/cards/prelude2/PreservationProgram';
import {SuitableInfrastructure} from '../../src/server/cards/prelude2/SuitableInfrastructure';
import {Decomposers} from '../../src/server/cards/base/Decomposers';
import {GreatAquifer} from '../../src/server/cards/prelude/GreatAquifer';
import {LakefrontResorts} from '../../src/server/cards/turmoil/LakefrontResorts';
import {PolderTechDutch} from '../../src/server/cards/promo/PolderTechDutch';
import {SolarFarm} from '../../src/server/cards/ares/SolarFarm';
import {GreeneryStandardProject} from '../../src/server/cards/base/standardProjects/GreeneryStandardProject';
import {Payment} from '../../src/common/inputs/Payment';
import {TopsoilContract} from '../../src/server/cards/promo/TopsoilContract';
import {DEVELOPMENT_CRAZE_ID} from '../../src/server/parliament/resolutions/marsFirst/DevelopmentCraze';
import {UNMI_VETO_ID} from '../../src/server/parliament/resolutions/reds/UnmiVeto';

/**
 * THE CELL PAYS WHAT ITS DOSSIER SAYS — the classes the engine fuzz's cell judge (`tests/fuzz/cellIsPaid.ts`) found by
 * playing games, each pinned here by hand: the dossier of one cell against the very tile laid on it.
 */
describe('the cell pays what its dossier says', () => {
  function table(options: Partial<TestGameOptions> = {}): [IGame, TestPlayer, TestPlayer] {
    const [game, player, other] = testGame(2, options);
    game.phase = Phase.ACTION;
    player.megaCredits = 100;
    return [game, player, other];
  }

  /** What the lines say `color` (or the placer) gains of `icon` with the tile. */
  function told(preview: BoardPlacementPreview, icon: string, opts: {production?: boolean, color?: string} = {}): number {
    const facts: ReadonlyArray<BoardFact> = [...preview.immediateFacts, ...preview.recipientFacts];
    return facts.filter((fact) => fact.delta?.icon === icon && (fact.delta.production === true) === (opts.production === true) &&
      (opts.color === undefined ? fact.recipient.kind === 'current-player' : 'color' in fact.recipient && fact.recipient.color === opts.color))
      .reduce((sum, fact) => sum + (fact.delta?.direction === 'gain' ? 1 : -1) * (fact.delta?.amount ?? 0), 0);
  }

  /** A free land cell that pays nothing of its own and touches nothing. */
  function quietCell(game: IGame, player: IPlayer): Space {
    const cell = game.board.getAvailableSpacesForCity(player).find((space) => space.bonus.length === 0 &&
      game.board.getAdjacentSpaces(space).every((near) => near.tile === undefined && near.adjacency === undefined));
    if (cell === undefined) {
      throw new Error('no quiet cell on this board');
    }
    return cell;
  }

  function nextTo(game: IGame, space: Space): Space {
    const near = game.board.getAdjacentSpaces(space).find((adj) => adj.spaceType === SpaceType.LAND && adj.tile === undefined);
    if (near === undefined) {
      throw new Error('no free neighbour');
    }
    return near;
  }

  describe('a rating the funnel refuses', () => {
    it('the first step Preservation Program eats is a named loss — an ocean pays no TR', () => {
      const [game, player] = table();
      const program = new PreservationProgram();
      game.phase = Phase.PRELUDES;
      program.play(player);
      player.playedCards.push(program);
      game.phase = Phase.ACTION;
      const cell = game.board.getAvailableSpacesForOcean(player)[0];
      const preview = boardCellPreview(player, cell, 'ocean', {tileType: TileType.OCEAN});
      expect(told(preview, 'tr')).eq(0);
      expect(preview.warningFacts.some((fact) => fact.id === 'effect-tr-ocean-refused'), 'the loss has a name').is.true;
      const before = player.terraformRating;
      game.addOcean(player, cell);
      runAllActions(game);
      expect(player.terraformRating).eq(before);
    });

    it('under UNMI\'s veto the first by rating gains nothing, and the one step that levels is gained', () => {
      const [game, player, other] = table({turmoilReduxExpansion: true, coloniesExtension: true});
      seatEnacted(game.parliament!, UNMI_VETO_ID);
      const cell = quietCell(game, player);
      for (const [behind, gained] of [[0, 0], [1, 1], [2, 2]]) {
        other.setTerraformRating(player.terraformRating + behind);
        // (A greenery is two rating events: the oxygen's, then the tile's.)
        expect(told(boardCellPreview(player, cell, 'greenery', {tileType: TileType.GREENERY}), 'tr'), `${behind} behind the top`).eq(gained);
      }
      other.setTerraformRating(player.terraformRating + 2);
      const row = buildDossierRows(boardCellPreview(player, cell, 'greenery', {tileType: TileType.GREENERY}).immediateFacts).filter((r) => r.delta?.icon === 'tr');
      expect(row.map((r) => [r.delta?.current, r.delta?.resulting]), 'two events of one pool are one row').deep.eq([[player.terraformRating, player.terraformRating + 2]]);
      other.setTerraformRating(player.terraformRating + 1);
      const before = player.terraformRating;
      game.addGreenery(player, cell);
      runAllActions(game);
      expect(player.terraformRating - before).eq(1);
    });
  });

  it('what answers a production the tile brings is a line too — Suitable Infrastructure behind Tharsis Republic\'s city', () => {
    const [game, player] = table();
    player.playedCards.push(new TharsisRepublic(), new SuitableInfrastructure());
    const cell = quietCell(game, player);
    const preview = boardCellPreview(player, cell, 'city', {tileType: TileType.CITY});
    expect(told(preview, 'megacredits', {production: true})).eq(1);
    const before = player.megaCredits;
    // (The effect is «once per action you take»: the tile is laid inside the player's own action.)
    game.events.beginAction(player, {kind: 'system'}, {category: 'standard-project'});
    game.addCity(player, cell);
    game.events.endScope();
    runAllActions(game);
    expect(player.megaCredits - before, 'the table paid').greaterThan(0);
    expect(told(preview, 'megacredits')).eq(player.megaCredits - before);
  });

  it('«once per action» answers one tile once: the heat step\'s production and the ruling Greens\' wake Suitable Infrastructure for 2 M€, not 4', () => {
    const [game, player] = table({turmoilReduxExpansion: true, coloniesExtension: true});
    player.playedCards.push(new SuitableInfrastructure());
    seatEnacted(game.parliament!, quietResolutionOf(PartyName.GREENS));
    setTemperature(game, -22);
    setOxygenLevel(game, 7);
    const cell = quietCell(game, player);
    game.events.beginAction(player, {kind: 'system'}, {category: 'standard-project'});
    const preview = boardCellPreview(player, cell, 'greenery', {tileType: TileType.GREENERY});
    expect([told(preview, 'heat', {production: true}), told(preview, 'megacredits', {production: true})], 'two productions rise').deep.eq([1, 1]);
    const before = player.megaCredits;
    game.addGreenery(player, cell);
    game.events.endScope();
    runAllActions(game);
    expect(told(preview, 'megacredits')).eq(player.megaCredits - before);
  });

  it('a gain the law pays a second time wakes the table a second time: Topsoil Contract answers the echoed microbe', () => {
    const [game, player] = table({turmoilReduxExpansion: true, coloniesExtension: true});
    player.playedCards.push(new TopsoilContract(), new Decomposers());
    seatEnacted(game.parliament!, DEVELOPMENT_CRAZE_ID);
    const cell = quietCell(game, player);
    cell.bonus = [SpaceBonus.MICROBE];
    const preview = boardCellPreview(player, cell, 'city', {tileType: TileType.CITY});
    const before = player.megaCredits;
    game.addCity(player, cell);
    runAllActions(game);
    expect(player.megaCredits - before, 'two microbes, two answers').eq(2);
    expect(told(preview, 'megacredits')).eq(player.megaCredits - before);
  });

  it('«once per action» over two oceans: the second cell promises no answer the first ocean has already taken', () => {
    const [game, player] = table();
    player.playedCards.push(new LakefrontResorts(), new SuitableInfrastructure());
    const before = player.megaCredits;
    game.events.beginAction(player, {kind: 'system'}, {category: 'card-play'});
    new GreatAquifer().play(player);
    game.events.endScope();
    const said: Array<number> = [];
    for (let ocean = 0; ocean < 2; ocean++) {
      runAllActions(game);
      const prompt = cast(player.popWaitingFor(), SelectSpace);
      const cell = prompt.spaces.find((space) => game.board.getAdjacentSpaces(space).every((near) => near.tile === undefined))!;
      cell.bonus = [];
      said.push(told(boardCellPreview(player, cell, 'ocean', {tileType: TileType.OCEAN, sourceCard: CardName.GREAT_AQUIFER}), 'megacredits'));
      prompt.cb(cell);
    }
    runAllActions(game);
    expect(said).deep.eq([2, 0]);
    expect(player.megaCredits - before).eq(2);
  });

  it('Solar Farm over a hazard: the covered print is not paid, so no «if you choose plants» is offered', () => {
    const [game, player] = table({aresExtension: true, aresHazards: false});
    const cell = quietCell(game, player);
    cell.bonus = [SpaceBonus.STANDARD_RESOURCE];
    const read = () => told(boardCellPreview(player, cell, 'land', {tileType: TileType.SOLAR_FARM, sourceCard: CardName.SOLAR_FARM}), 'energy', {production: true});
    player.cardsInHand.push(new SolarFarm());
    expect(read(), 'a print that is paid may be taken in plants').eq(1);
    game.simpleAddTile(player, cell, {tileType: TileType.EROSION_MILD});
    expect(read()).eq(0);
  });

  it('PolderTECH Dutch\'s ocean names its kind, so the board has a dossier to ask for', () => {
    const [game, player] = table();
    new PolderTechDutch().initialAction(player);
    runAllActions(game);
    const prompt = cast(player.popWaitingFor(), SelectSpace);
    expect(prompt.placementType).eq('ocean');
    expect(prompt.sourceCard).eq(CardName.POLDERTECH_DUTCH);
  });

  describe('Ares neighbours', () => {
    function neighbour(game: IGame, owner: IPlayer, near: Space, bonus: SpaceBonus): void {
      const space = nextTo(game, near);
      game.simpleAddTile(owner, space, {tileType: TileType.MINING_AREA});
      space.adjacency = {bonus: [bonus]};
    }

    it('the enacted Development Craze pays the neighbour\'s bonus — and its owner — twice', () => {
      const [game, player, other] = table({aresExtension: true, turmoilReduxExpansion: true, coloniesExtension: true});
      seatEnacted(game.parliament!, DEVELOPMENT_CRAZE_ID);
      const cell = quietCell(game, player);
      neighbour(game, other, cell, SpaceBonus.STEEL);
      const preview = boardCellPreview(player, cell, 'city', {tileType: TileType.CITY});
      const owner = other.megaCredits;
      const steel = player.steel;
      game.addCity(player, cell);
      runAllActions(game);
      expect(player.steel - steel, 'the engine repeats it').greaterThan(1);
      expect(told(preview, 'steel')).eq(player.steel - steel);
      expect(told(preview, 'megacredits', {color: other.color})).eq(other.megaCredits - owner);
    });

    it('a unit no card of the player\'s can hold is named as skipped, never promised', () => {
      const [game, player, other] = table({aresExtension: true});
      const cell = quietCell(game, player);
      neighbour(game, other, cell, SpaceBonus.ANIMAL);
      const without = boardCellPreview(player, cell, 'city', {tileType: TileType.CITY});
      expect(told(without, 'animal')).eq(0);
      expect([...without.immediateFacts, ...without.ruleFacts].some((fact) => fact.id.endsWith('-skipped')), 'said by name').is.true;
      // (A holder that answers no city: the card being played answers its own tile like every card on the table — Pets would hold two.)
      const fish = new Fish();
      player.cardsInHand.push(fish);
      expect(told(boardCellPreview(player, cell, 'city', {tileType: TileType.CITY, sourceCard: CardName.FISH}), 'animal'),
        'the card that lays this tile holds it, though it is still in hand').eq(1);
      player.cardsInHand.pop();
      player.playedCards.push(fish);
      expect(told(boardCellPreview(player, cell, 'greenery', {tileType: TileType.GREENERY}), 'animal')).eq(1);
    });

    it('an asteroid with one card to land on is answered by that card — Main Belt Asteroids\' titanium', () => {
      const [game, player, other] = table({aresExtension: true});
      const cell = quietCell(game, player);
      neighbour(game, other, cell, SpaceBonus.ASTEROID);
      const belt = new MainBeltAsteroids();
      player.playedCards.push(belt, new CometAiming());
      expect(told(boardCellPreview(player, cell, 'greenery', {tileType: TileType.GREENERY}), 'titanium'), 'two can take it: the pick says it').eq(0);
      player.playedCards.remove(player.tableau.get(CardName.COMET_AIMING)!);
      const preview = boardCellPreview(player, cell, 'greenery', {tileType: TileType.GREENERY});
      expect([told(preview, 'asteroid'), told(preview, 'titanium')]).deep.eq([1, 1]);
      const titanium = player.titanium;
      game.addGreenery(player, cell);
      runAllActions(game);
      expect([belt.resourceCount, player.titanium - titanium]).deep.eq([1, 1]);
    });

    it('the World Government\'s tile collects nothing beside it', () => {
      const [game, player, other] = table({aresExtension: true});
      const cell = quietCell(game, player);
      neighbour(game, other, cell, SpaceBonus.STEEL);
      game.phase = Phase.SOLAR;
      const preview = boardCellPreview(player, cell, 'land', {tileType: TileType.OCEAN});
      expect(told(preview, 'steel')).eq(0);
      expect(told(preview, 'megacredits', {color: other.color})).eq(0);
    });
  });

  it('an ocean laid for another seat pays THAT seat, and the one who chooses reads it so (Icy Impactors)', () => {
    const [game, chooser, owner] = table();
    game.defer(new PlaceOceanTile(chooser, {creditedPlayer: owner}));
    runAllActions(game);
    const prompt = cast(chooser.getWaitingFor(), SelectSpace);
    const model = prompt.toModel() as SelectSpaceModel;
    expect(model.creditedTo).eq(owner.color);
    const cell = prompt.spaces.find((space) => space.bonus.includes(SpaceBonus.PLANT))!;
    const printed = cell.bonus.filter((bonus) => bonus === SpaceBonus.PLANT).length;
    const preview = boardCellPreviewFor(chooser, owner, cell, 'ocean', {tileType: TileType.OCEAN});
    expect([told(preview, 'tr'), told(preview, 'plants')], 'nothing of it is the chooser\'s').deep.eq([0, 0]);
    expect([told(preview, 'tr', {color: owner.color}), told(preview, 'plants', {color: owner.color})]).deep.eq([1, printed]);
    const before = [owner.terraformRating, owner.plants];
    prompt.cb(cell);
    runAllActions(game);
    expect([owner.terraformRating - before[0], owner.plants - before[1]]).deep.eq([1, printed]);
  });

  it('a doubled North Pole brings a second bill and a second step, and only while the second can be paid (Ferrus Academy)', () => {
    const [game, player] = table({boardName: BoardName.VASTITAS_BOREALIS});
    setTemperature(game, -10);
    const pole = game.board.spaces.find((space) => space.bonus.includes(SpaceBonus.TEMPERATURE_4MC))!;
    const at = (money: number) => {
      player.megaCredits = money;
      const preview = boardCellPreview(player, pole, 'city', {tileType: TileType.CITY, printedBonusMultiplier: 2});
      const second = [...preview.costFacts, ...preview.immediateFacts].find((fact) => fact.id.endsWith('-again'));
      return {tr: told(preview, 'tr'), second: second?.delta?.amount};
    };
    expect(at(7), 'one bill is all this purse takes').deep.eq({tr: 1, second: undefined});
    expect(at(8)).deep.eq({tr: 2, second: 4});
    const rating = player.terraformRating;
    game.addTile(player, pole, {tileType: TileType.CITY}, {printedBonusMultiplier: 2});
    runAllActions(game);
    expect([player.terraformRating - rating, player.megaCredits, game.getTemperature()]).deep.eq([2, 0, -6]);
  });

  it('the North Pole under Development Craze is offered again, with a bill of its own', () => {
    const [game, player] = table({boardName: BoardName.VASTITAS_BOREALIS, turmoilReduxExpansion: true, coloniesExtension: true});
    seatEnacted(game.parliament!, DEVELOPMENT_CRAZE_ID);
    setTemperature(game, -10);
    const pole = game.board.spaces.find((space) => space.bonus.includes(SpaceBonus.TEMPERATURE_4MC))!;
    const preview = boardCellPreview(player, pole, 'city', {tileType: TileType.CITY});
    expect(told(preview, 'tr')).eq(2);
    expect(preview.costFacts.filter((fact) => fact.delta?.icon === 'megacredits').reduce((sum, fact) => sum + (fact.delta?.amount ?? 0), 0), 'both bills').eq(8);
    const rating = player.terraformRating;
    game.addCity(player, pole);
    runAllActions(game);
    expect([player.terraformRating - rating, game.getTemperature()]).deep.eq([2, -6]);
  });

  it('the second bill of the North Pole is paid out of what the tile itself brought — the water beside it, twice', () => {
    const [game, player] = table({boardName: BoardName.VASTITAS_BOREALIS, turmoilReduxExpansion: true, coloniesExtension: true});
    seatEnacted(game.parliament!, DEVELOPMENT_CRAZE_ID);
    setTemperature(game, -10);
    const pole = game.board.spaces.find((space) => space.bonus.includes(SpaceBonus.TEMPERATURE_4MC))!;
    player.megaCredits = 7;
    expect(told(boardCellPreview(player, pole, 'city', {tileType: TileType.CITY}), 'tr'), 'seven M€ and no water: one bill').eq(1);
    const near = game.board.getAdjacentSpaces(pole).find((space) => space.tile === undefined)!;
    game.simpleAddTile(player, near, {tileType: TileType.OCEAN});
    const preview = boardCellPreview(player, pole, 'city', {tileType: TileType.CITY});
    expect([told(preview, 'tr'), told(preview, 'megacredits')]).deep.eq([2, 4]);
    const rating = player.terraformRating;
    game.addCity(player, pole);
    runAllActions(game);
    expect([player.terraformRating - rating, player.megaCredits, game.getTemperature()]).deep.eq([2, 3, -6]);
  });

  // (Engine fuzz 2081210050: a project is paid by the press on its cell, so its price still lies in the purse while the cell is read.)
  it('the North Pole under a standard project not paid yet: the second bill is judged by what the project leaves', () => {
    const [game, player] = table({boardName: BoardName.VASTITAS_BOREALIS, turmoilReduxExpansion: true, coloniesExtension: true});
    seatEnacted(game.parliament!, DEVELOPMENT_CRAZE_ID);
    setTemperature(game, -10);
    const pole = game.board.spaces.find((space) => space.bonus.includes(SpaceBonus.TEMPERATURE_4MC))!;
    const project = new GreeneryStandardProject();
    // Twenty-three for the project and seven beside: one bill of four, and three are left.
    player.megaCredits = 30;
    project.payAndExecute(player, Payment.of({megacredits: 23}));
    runAllActions(game);
    const prompt = cast(player.popWaitingFor(), SelectSpace);
    player.setWaitingFor(prompt);
    const says = (reader: TestPlayer) => told(boardCellPreviewFor(reader, reader, pole, 'greenery', {tileType: TileType.GREENERY}), 'tr');
    const promised = says(player);
    const [rating, oxygen] = [player.terraformRating, game.getOxygenLevel()];
    player.popWaitingFor();
    prompt.cb(pole);
    runAllActions(game);
    expect(player.megaCredits, 'the project and one bill').eq(3);
    expect([game.getTemperature(), game.getOxygenLevel()]).deep.eq([-8, oxygen + 1]);
    expect(promised, 'the cell said what the press paid').eq(player.terraformRating - rating);
  });

  it('a greenery whose oxygen warms Mars reaches the −24 °C step once: the North Pole\'s own degree starts past it', () => {
    const [game, player] = table({boardName: BoardName.VASTITAS_BOREALIS});
    setTemperature(game, -26);
    setOxygenLevel(game, 7);
    const pole = game.board.spaces.find((space) => space.bonus.includes(SpaceBonus.TEMPERATURE_4MC))!;
    const preview = boardCellPreview(player, pole, 'greenery', {tileType: TileType.GREENERY});
    expect(told(preview, 'heat', {production: true})).eq(1);
    const heat = player.production.heat;
    game.addGreenery(player, pole);
    runAllActions(game);
    expect([player.production.heat - heat, game.getTemperature()]).deep.eq([1, -22]);
  });

  it('MarsBot\'s Tharsis Republic is named on the human\'s city cell, with its two M€', () => {
    const [game, human, bot] = testAutomaGame({corporation: MarsBotCorpId.C10_THARSIS_REPUBLIC}, 'cell-says');
    game.playerIsFinishedWithResearchPhase(human);
    const cell = quietCell(game, human);
    const preview = boardCellPreview(human, cell, 'city', {tileType: TileType.CITY});
    expect(told(preview, 'megacredits', {color: bot.color})).eq(2);
    expect(told(boardCellPreview(human, cell, 'greenery', {tileType: TileType.GREENERY}), 'megacredits', {color: bot.color})).eq(0);
    const before = bot.megaCredits;
    game.addCity(human, cell);
    runAllActions(game);
    expect(bot.megaCredits - before).eq(2);
  });

  it('the storms\' rating is the bot\'s where its corporation answers the ocean with an ocean of its own (Lakefront Resorts)', () => {
    for (const armed of [true, false]) {
      const [game, human, bot] = testAutomaGame({aresExtension: true, aresHazards: false, corporation: MarsBotCorpId.C35_LAKEFRONT_RESORTS}, `cell-storm-${armed}`);
      game.playerIsFinishedWithResearchPhase(human);
      const automa = game.automa!;
      const track = automa.board.tracks[automa.board.getTrackIndexForTag(Tag.BUILDING)!];
      track.position = track.definition.layout.findIndex((action, at) => at > 0 && action === 'ocean') - 1;
      expect(track.peek(), 'the track\'s next space is an ocean').eq('ocean');
      automa.corpResources = armed ? 1 : 0;
      for (const key of ['erosionOceanCount', 'severeErosionTemperature', 'severeDustStormOxygen'] as const) {
        game.aresData!.hazardData[key] = {threshold: 999, available: true};
      }
      game.aresData!.hazardData.removeDustStormsOceanCount = {threshold: game.board.getOceanSpaces().length + 1, available: true};
      const cell = game.board.getAvailableSpacesForOcean(human)[0];
      const preview = boardCellPreview(human, cell, 'ocean', {tileType: TileType.OCEAN});
      const [mine, his] = [human.terraformRating, bot.terraformRating];
      expect(told(preview, 'tr'), `armed ${armed}: the ocean's step, and the event's where nobody is before it`).eq(armed ? 1 : 2);
      expect(told(preview, 'tr', {color: bot.color})).eq(armed ? 1 : 0);
      game.addOcean(human, cell);
      runAllActions(game);
      expect(human.terraformRating - mine).eq(armed ? 1 : 2);
      expect(bot.terraformRating - his, 'the event\'s, and its own ocean\'s').eq(armed ? 2 : 0);
    }
  });

  it('the World Government\'s tile on a marked area pays its three to nobody (Arcadian Communities)', () => {
    const [game, player] = table();
    player.playedCards.push(new ArcadianCommunities());
    const cell = quietCell(game, player);
    cell.player = player;
    expect(told(boardCellPreview(player, cell, 'land', {tileType: TileType.OCEAN}), 'megacredits'), 'CONTROL: in the action phase it does').eq(3);
    game.phase = Phase.SOLAR;
    expect(told(boardCellPreview(player, cell, 'land', {tileType: TileType.OCEAN}), 'megacredits')).eq(0);
    const before = player.megaCredits;
    game.addOcean(player, cell);
    runAllActions(game);
    expect(player.megaCredits).eq(before);
  });

  it('Mining Area\'s prompt names its tile, so the cell can answer for it', () => {
    const [game, player] = table();
    const own = game.board.getAvailableSpacesOnLand(player).find((space) =>
      game.board.getAdjacentSpaces(space).some((near) => near.bonus.includes(SpaceBonus.STEEL) || near.bonus.includes(SpaceBonus.TITANIUM)))!;
    game.simpleAddTile(player, own, {tileType: TileType.GREENERY});
    const prompt = cast(new MiningArea().play(player), SelectSpace);
    expect((prompt.toModel() as SelectSpaceModel).tileType).eq(TileType.MINING_AREA);
  });

  it('a cell the placement itself clears is no reserved area: Kaguya Tech\'s city brings Arcadian Communities nothing', () => {
    const [game, player] = table();
    player.playedCards.push(new ArcadianCommunities());
    const cell = quietCell(game, player);
    game.simpleAddTile(player, cell, {tileType: TileType.GREENERY});
    expect(told(boardCellPreview(player, cell, 'land', {cleared: true, tileType: TileType.CITY}), 'megacredits')).eq(0);
    game.removeTile(cell.id);
    const before = player.megaCredits;
    game.addCity(player, cell);
    runAllActions(game);
    expect(player.megaCredits).eq(before);
  });

  it('a city TIER collects no printed steel, so Mining Guild raises nothing for it', () => {
    const [game, player] = table({turmoilReduxExpansion: true, coloniesExtension: true});
    player.playedCards.push(new MiningGuild());
    const cell = game.board.getAvailableSpacesForCity(player).find((space) => space.bonus.includes(SpaceBonus.STEEL))!;
    game.addCity(player, cell);
    runAllActions(game);
    const after = {steel: player.steel, production: player.production.steel};
    expect(after.production, 'the first city stands on the steel').greaterThan(0);
    game.addTile(player, cell, {tileType: TileType.CITY}, {stacking: true});
    runAllActions(game);
    expect(Board.isCitySpace(cell)).is.true;
    expect({steel: player.steel, production: player.production.steel}).deep.eq(after);
  });
});
