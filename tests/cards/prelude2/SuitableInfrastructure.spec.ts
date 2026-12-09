import {expect} from 'chai';
import {SuitableInfrastructure} from '../../../src/server/cards/prelude2/SuitableInfrastructure';
import {testGame} from '../../TestGame';
import {Resource} from '../../../src/common/Resource';
import {PowerPlantStandardProject} from '../../../src/server/cards/base/standardProjects/PowerPlantStandardProject';
import {doWait, runAllActions, simulateFinishingAction} from '../../TestingUtils';
import {SaturnSystems} from '../../../src/server/cards/corporation/SaturnSystems';
import {Manutech} from '../../../src/server/cards/venusNext/Manutech';
import {JovianLanterns} from '../../../src/server/cards/colonies/JovianLanterns';
import {RefugeeCamps} from '../../../src/server/cards/colonies/RefugeeCamps';
import {SpaceLanes} from '../../../src/server/cards/prelude2/SpaceLanes';
import {Aridor} from '../../../src/server/cards/colonies/Aridor';
import {SelectCard} from '../../../src/server/inputs/SelectCard';
import {Phase} from '../../../src/common/Phase';
import {PlayerInput} from '../../../src/server/PlayerInput';
import {OrOptions} from '../../../src/server/inputs/OrOptions';
import {Payment} from '../../../src/common/inputs/Payment';
import {cast} from '../../../src/common/utils/utils';
import {PowerPlant} from '../../../src/server/cards/base/PowerPlant';
import {Ants} from '../../../src/server/cards/base/Ants';
import {IndustrialMicrobes} from '../../../src/server/cards/base/IndustrialMicrobes';
import {IProjectCard} from '../../../src/server/cards/IProjectCard';
import {CardName} from '../../../src/common/cards/CardName';
import {cardPlayPreview} from '../../../src/server/models/cardPlayPreview';
import {effectForecastForPlay} from '../../../src/server/models/effectForecast';
import {buildStandardProjectPreview} from '../../../src/server/models/standardProjectPreview';
import {EffectForecastFact} from '../../../src/common/models/EffectForecastModel';
import {TestPlayer} from '../../TestPlayer';
import {Game} from '../../../src/server/Game';
import {IGame} from '../../../src/server/IGame';
import {IPlayer} from '../../../src/server/IPlayer';
import {MarsBotCorpId} from '../../../src/common/automa/AutomaTypes';
import {ImmigrantCity} from '../../../src/server/cards/base/ImmigrantCity';
import {GameLoader} from '../../../src/server/database/GameLoader';
import {SerializedGame} from '../../../src/server/SerializedGame';
import {SelectStandardProjectToPlay} from '../../../src/server/inputs/SelectStandardProjectToPlay';
import {testAutomaGame} from '../../automa/AutomaTestGame';

function assertIsTakeAction(input: PlayerInput | undefined) {
  const orOptions = cast(input, OrOptions);
  expect(orOptions.buttonLabel).eq('Take action');
}

describe('SuitableInfrastructure', () => {
  it('effect', () => {
    const card = new SuitableInfrastructure();
    const [game, player] = testGame(1);

    game.phase = Phase.ACTION;
    player.playedCards.push(card);

    expect(player.stock.megacredits).eq(0);
    player.production.add(Resource.ENERGY, 1);
    expect(player.stock.megacredits).eq(2);
    player.production.add(Resource.ENERGY, 1);
    expect(player.stock.megacredits).eq(2);

    simulateFinishingAction(player);

    player.production.add(Resource.ENERGY, 1);
    expect(player.stock.megacredits).eq(4);
    player.production.add(Resource.ENERGY, 1);
    expect(player.stock.megacredits).eq(4);

    simulateFinishingAction(player);
  });

  it('works with Power Plant standard project', () => {
    const card = new SuitableInfrastructure();
    const [game, player] = testGame(1);

    game.phase = Phase.ACTION;
    player.playedCards.push(card);
    player.megaCredits = 11;
    new PowerPlantStandardProject().payAndExecute(player, Payment.of({megacredits: 11}));
    runAllActions(game);

    expect(player.stock.megacredits).eq(2);

    simulateFinishingAction(player);

    expect(player.stock.megacredits).eq(2);
  });

  it('Does not reward when other player has an action that rewards you.', () => {
    const card = new SuitableInfrastructure();
    const [game, player, player2] = testGame(2);

    game.phase = Phase.ACTION;
    const saturnSystems = new SaturnSystems();
    player.playedCards.push(card);
    // Gain 1 MC prouduction when anybody plays a card with a jovian tag.
    player.playedCards.push(saturnSystems);
    const jovianLanterns = new JovianLanterns();

    game.activePlayer = player2;
    saturnSystems.onCardPlayedByAnyPlayer(player, jovianLanterns);

    expect(player.stock.megacredits).eq(0);

    game.activePlayer = player;
    saturnSystems.onCardPlayedByAnyPlayer(player, jovianLanterns);

    expect(player.stock.megacredits).eq(2);
  });

  it('Suitable Infrastructure does not work when production goes down', () => {
    const card = new SuitableInfrastructure();
    // Refugee camps: Decrease MC production 1 step to put a resource on self.
    const refugeeCamps = new RefugeeCamps();
    const [game, player] = testGame(1);

    game.phase = Phase.ACTION;
    const saturnSystems = new SaturnSystems();
    player.playedCards.push(card, refugeeCamps);
    player.playedCards.push(saturnSystems);

    refugeeCamps.action(player);
    runAllActions(game);
    expect(player.production.megacredits).eq(-1);
    expect(player.megaCredits).eq(0);
  });

  it('Works when player has other cards with onProductionGain #7140', () => {
    const card = new SuitableInfrastructure();
    const [game, player] = testGame(1);

    game.phase = Phase.ACTION;
    // Manutech: also has an onProductionGain() method
    const manutech = new Manutech();
    player.playedCards.push(manutech);
    player.playedCards.push(card);

    expect(player.stock.megacredits).eq(0);

    player.production.add(Resource.ENERGY, 1);

    expect(player.stock.megacredits).eq(2);
  });

  it('Works when playing initial preludes', () => {
    const [game, player] = testGame(1, {preludeExtension: true, coloniesExtension: true});

    game.phase = Phase.PRELUDES;
    const aridor = new Aridor();
    const suitableInfrastructure = new SuitableInfrastructure();
    const spaceLanes = new SpaceLanes();

    player.preludeCardsInHand.push(suitableInfrastructure, spaceLanes);
    player.playedCards.push(aridor);

    game.deferredActions.runAll(() => {});
    player.popWaitingFor();

    expect(player.production.megacredits).eq(-2);

    player.takeAction();
    runAllActions(game);
    doWait(player, SelectCard, (selectCard) => selectCard.cb([suitableInfrastructure]));
    runAllActions(game);

    expect(player.production.megacredits).eq(-1);
    expect(player.megaCredits).eq(2);

    doWait(player, SelectCard, (selectCard) => selectCard.cb([spaceLanes]));
    runAllActions(game);

    expect(player.production.megacredits).eq(0);
    expect(player.megaCredits).eq(4);
  });

  it('triggers for both a deferred production increase and a direct production increase on consecutive actions', () => {
    const card = new SuitableInfrastructure();
    const [game, player] = testGame(1);

    game.phase = Phase.ACTION;
    player.playedCards.push(card);
    player.megaCredits = 0;

    // Start the player's turn via the real takeAction flow.
    player.takeAction();

    doWait(player, OrOptions, (orOptions) => {
      assertIsTakeAction(orOptions);

      // Simulate action that would defer a steel production.
      player.defer(() => {
        player.production.add(Resource.STEEL, 1);
        return undefined;
      });

      expect(player.megaCredits).eq(0);
    });

    expect(player.megaCredits).eq(2);

    assertIsTakeAction(player.popWaitingFor());

    // Simulate action 2: a direct production increase (before any deferred actions).
    player.production.add(Resource.ENERGY, 1);

    // Suitable Infrastructure should trigger again
    expect(player.megaCredits).eq(4);
  });

  /** P63 — the fork's rule readings (the card file's header). Upstream's block above stays byte for byte. */
  describe('P63 · the reactor', () => {
    let card: SuitableInfrastructure;
    let player: TestPlayer;

    function factsOf(played: IProjectCard): ReadonlyArray<EffectForecastFact> {
      player.cardsInHand.push(played);
      return effectForecastForPlay(player, played, cardPlayPreview(player, played)).facts
        .filter((f) => f.source.name === CardName.SUITABLE_INFRASTRUCTURE);
    }

    beforeEach(() => {
      card = new SuitableInfrastructure();
      const [game, p] = testGame(1);
      player = p;
      game.phase = Phase.ACTION;
      player.playedCards.push(card);
    });

    it('rule 3 — paid at once, the card as the source: one production-gain reaction record and the standard log line', () => {
      player.production.add(Resource.ENERGY, 1);
      expect(player.megaCredits).eq(2);
      const records = player.game.cardReactions.filter((r) => r.card === CardName.SUITABLE_INFRASTRUCTURE);
      expect(records.map((r) => r.channel)).deep.eq(['production-gain']);
      expect(records[0].impacts).deep.eq([{kind: 'stock', resource: Resource.MEGACREDITS, amount: 2, to: player.color}]);
      const named = player.game.gameLog.filter((l) => l.data.some((d) => d.value === CardName.SUITABLE_INFRASTRUCTURE));
      expect(named).has.lengthOf(1);
      // Upstream's hand-rolled line with the plain string «M€» is gone.
      expect(named[0].message).not.to.include('gained ${1} ${2} from');
    });

    it('rule 2 — an unserialized limit is safe: a reload restores an action BOUNDARY, the interrupted action replays whole and pays once', () => {
      // Past the opening (a generation-1 save with no corporation reloads into the research phase).
      player.game.generation = 2;
      simulateFinishingAction(player);
      // The save — taken only once the action's queue is drained (`Player.takeAction`), so it never holds a half-done action.
      const saved = structuredClone(player.game.serialize());
      expect(saved.deferredActions).deep.eq([]);
      player.production.add(Resource.ENERGY, 1);
      expect(player.megaCredits).eq(2);

      // The server restarts mid-action: the payout of the interrupted action rolls back with everything else of it.
      const restored = Game.deserialize(saved);
      const again = restored.getPlayerById(player.id);
      expect(restored.phase).eq(Phase.ACTION);
      expect(again.megaCredits).eq(0);
      expect(cast(again.tableau.get(CardName.SUITABLE_INFRASTRUCTURE), SuitableInfrastructure).paidThisAction(restored)).is.false;
      again.production.add(Resource.ENERGY, 1);
      again.production.add(Resource.STEEL, 1);
      expect(again.megaCredits).eq(2);
    });

    it('rule 4 — the twin promises what the hook pays: Power Plant → one exact «+2 M€», once per action', () => {
      const facts = factsOf(new PowerPlant());
      expect(facts.map((f) => [f.certainty, f.effects.map((e) => [e.icon, e.amount])])).deep.eq([
        ['exact', [[Resource.MEGACREDITS, 2]]],
      ]);
      expect(facts[0].note).eq('Once per action');
      const before = player.megaCredits;
      player.playCard(new PowerPlant());
      runAllActions(player.game);
      expect(player.megaCredits - before).eq(2);
    });

    it('rule 4 · GD — a play raising TWO productions (Industrial Microbes): ONE fact, the promise equals the payout', () => {
      const facts = factsOf(new IndustrialMicrobes());
      expect(facts, 'one answer per operation — never «+2» per chip').has.lengthOf(1);
      const promised = facts.flatMap((f) => f.effects).reduce((sum, e) => sum + (e.amount ?? 0), 0);
      player.megaCredits = 20;
      const before = player.megaCredits;
      player.playCard(new IndustrialMicrobes());
      runAllActions(player.game);
      expect(player.megaCredits - before).eq(promised).eq(2);
    });

    it('rule 4 — a play that raises no production is promised nothing', () => {
      expect(factsOf(new Ants())).deep.eq([]);
    });

    it('rule 4 — an action that has already paid promises nothing more', () => {
      player.production.add(Resource.STEEL, 1);
      expect(card.paidThisAction(player.game)).is.true;
      expect(factsOf(new PowerPlant())).deep.eq([]);
      simulateFinishingAction(player);
      expect(card.paidThisAction(player.game)).is.false;
      expect(factsOf(new PowerPlant())).has.lengthOf(1);
    });

    it('rule 1 — silent where the hook is: the Parliament, the production phase, a rival as the actor', () => {
      const grant = {kind: 'production' as const, resource: Resource.ENERGY, amount: 1};
      for (const phase of [Phase.PARLIAMENT, Phase.PRODUCTION, Phase.SOLAR, Phase.RESEARCH]) {
        player.game.phase = phase;
        expect(card.grantForecast(player, player, grant), phase).deep.eq([]);
        player.production.add(Resource.ENERGY, 1);
        expect(player.megaCredits, phase).eq(0);
      }
      player.game.phase = Phase.PRELUDES;
      expect(card.grantForecast(player, player, grant)).has.lengthOf(1);
      const [, owner, rival] = testGame(2);
      owner.game.phase = Phase.ACTION;
      const own = new SuitableInfrastructure();
      owner.playedCards.push(own);
      expect(own.grantForecast(owner, rival, grant)).deep.eq([]);
      expect(own.grantForecast(owner, owner, {...grant, amount: 0})).deep.eq([]);
      expect(own.grantForecast(owner, owner, {kind: 'stock', resource: Resource.ENERGY, amount: 1})).deep.eq([]);
    });

    it('rule 1 — where NO seat\'s action runs (a turn\'s hand-over, the action phase\'s opening) the twin is silent as the hook is', () => {
      const game = player.game;
      const grant = {kind: 'production' as const, resource: Resource.ENERGY, amount: 1};
      game.actionBegins(undefined);
      expect(game.actionTaker(), 'nobody takes this unit').is.undefined;
      expect(game.activePlayer.id, 'though the owner is the active seat').eq(player.id);
      expect(card.grantForecast(player, player, grant)).deep.eq([]);
      player.production.add(Resource.ENERGY, 1);
      expect(player.megaCredits).eq(0);
      // The owner is asked an action: from here it is one the owner takes.
      game.actionBegins(player);
      expect(card.grantForecast(player, player, grant)).has.lengthOf(1);
      player.production.add(Resource.ENERGY, 1);
      expect(player.megaCredits).eq(2);
    });

    it('rule 4 — the Power Plant standard project: its screen states the answer of the table, the commit pays it', () => {
      player.megaCredits = 11;
      const project = new PowerPlantStandardProject();
      const facts = (buildStandardProjectPreview(player, project, 11).forecast?.facts ?? [])
        .filter((f) => f.source.name === CardName.SUITABLE_INFRASTRUCTURE);
      expect(facts.map((f) => f.effects.map((e) => [e.icon, e.amount]))).deep.eq([[[Resource.MEGACREDITS, 2]]]);
      project.payAndExecute(player, Payment.of({megacredits: 11}));
      runAllActions(player.game);
      expect(player.megaCredits).eq(2);
    });
  });

  /*
   * #380 — the engine fuzz's reload check (seed 2079600906 of version 2): at «Take your first action» the live table
   * promised NOTHING for a production raised this action, and the same save, loaded, promised «+2 M€». A turn counts
   * itself at its START (`Game.startActionsForPlayer` → `actionsTakenThisGame++`), and what stands queued ahead of the
   * turn drains only after that, in `Player.takeAction`. MarsBot's Before-Action-Phase box queues exactly such work:
   * Spire's city woke the seat's Immigrant City (a `GainProduction`), its +1 M€ production paid this card — booked as
   * the seat's FIRST action, whose own Mine then paid nothing, while a game loaded from that save (its memory of the
   * booking gone) promised and paid it.
   *
   * …AND THE BOX'S PRODUCTION PAYS NOTHING AT ALL (the owner's rule, 2026-12-09): «once per action YOU take». The box is
   * MarsBot's act, not one the seat takes; its work drains while the seat is merely the active player at its turn's
   * start, before the seat is asked anything (`Game.actionTaker` — no seat's action runs from the action phase's
   * opening until the seat's `takeAction` begins one).
   */
  describe('P63 · #380 — once per action YOU TAKE: the action WITH its tail, never the work queued ahead of a turn', () => {
    /** Generation 2: the seat opens it, MarsBot's Spire has the science for a city, the seat owns Immigrant City + this card. */
    function seatOpensTheGeneration(suffix: string): {game: IGame, human: TestPlayer, card: SuitableInfrastructure, saved: Array<SerializedGame>} {
      const [game, human] = testAutomaGame({corporation: MarsBotCorpId.C45_SPIRE}, suffix);
      game.playerIsFinishedWithResearchPhase(human);
      human.popWaitingFor();
      const card = new SuitableInfrastructure();
      human.playedCards.push(new ImmigrantCity(), card);
      human.megaCredits = 30;
      game.automa!.corpResources = 10;
      game.generation = 2; // (Its box runs once a generation, and the first one's has run.)
      game.overrideFirstPlayer(human);
      const saved: Array<SerializedGame> = [];
      const loader = GameLoader.getInstance();
      const persist = loader.saveGame;
      loader.saveGame = (table: IGame) => {
        if (table === game) {
          saved.push(JSON.parse(JSON.stringify(table.serialize())));
        }
        return Promise.resolve();
      };
      try {
        game.phase = Phase.RESEARCH;
        const bot = game.players.find((seat) => seat.isMarsBot)!;
        (game as unknown as {researchedPlayers: Set<string>}).researchedPlayers = new Set([bot.id]);
        game.playerIsFinishedWithResearchPhase(human);
      } finally {
        loader.saveGame = persist;
      }
      // The road as it stands: the box ran, its city woke Immigrant City, and the seat is asked its first action.
      expect(game.automa!.corpStats['citiesPlaced'], 'Spire placed its city').to.eq(1);
      expect(human.production.megacredits, 'Immigrant City raised the seat\'s production').to.eq(1);
      expect(game.activePlayer.id).to.eq(human.id);
      assertIsTakeAction(human.getWaitingFor());
      expect(human.getWaitingFor()?.title).to.eq('Take your first action');
      return {game, human, card, saved};
    }

    function siFacts(player: IPlayer): ReadonlyArray<EffectForecastFact> {
      return (buildStandardProjectPreview(player, new PowerPlantStandardProject(), 11).forecast?.facts ?? [])
        .filter((f) => f.source.name === CardName.SUITABLE_INFRASTRUCTURE);
    }

    /** Answers the standing action menu with the Power Plant standard project — a production of the action's own. */
    function powerPlantFromTheMenu(player: IPlayer): number {
      const menu = cast(player.getWaitingFor(), OrOptions);
      const index = menu.options.findIndex((option) => option instanceof SelectStandardProjectToPlay);
      expect(index, 'the menu offers the standard projects').to.be.greaterThan(-1);
      const before = player.megaCredits;
      player.process({type: 'or', index, response: {type: 'projectCard', card: CardName.POWER_PLANT_STANDARD_PROJECT, payment: Payment.of({megacredits: 11})}});
      return player.megaCredits - before;
    }

    it('MarsBot\'s box raised the seat\'s production and paid NOTHING — live as loaded: no action of the seat\'s was running', () => {
      const {game, human, card, saved} = seatOpensTheGeneration('-si380d');
      expect(human.megaCredits, 'live: the box\'s production paid nothing').to.eq(30);
      expect(game.cardReactions.filter((r) => r.card === CardName.SUITABLE_INFRASTRUCTURE), 'no reaction of the card').deep.eq([]);
      expect(game.gameLog.filter((l) => l.data.some((d) => d.value === CardName.SUITABLE_INFRASTRUCTURE)), 'no line names it').deep.eq([]);
      const loaded = Game.deserialize(saved[saved.length - 1]);
      expect(loaded.getPlayerById(human.id).megaCredits, 'loaded: the same purse').to.eq(30);
      // The seat's first action is one it TAKES: its own production pays — once.
      expect(card.paidThisAction(game)).is.false;
      expect(powerPlantFromTheMenu(human), '11 M€ paid, 2 M€ back').to.eq(-9);
      expect(human.megaCredits).to.eq(30 - 9);
    });

    it('the first action\'s menu promises «+2 M€» — as the same save, loaded, promises it', () => {
      const {game, human, card, saved} = seatOpensTheGeneration('-si380a');
      const last = saved[saved.length - 1];
      expect(last?.phase, 'the save of the first action').to.eq(Phase.ACTION);

      const loaded = Game.deserialize(last);
      const twin = loaded.getPlayerById(human.id);
      const loadedCard = cast(twin.tableau.get(CardName.SUITABLE_INFRASTRUCTURE), SuitableInfrastructure);

      expect(card.paidThisAction(game), 'live: the first action has not paid yet').is.false;
      expect(loadedCard.paidThisAction(loaded), 'loaded').is.false;
      expect(siFacts(human), 'live: the menu promises the payout').has.lengthOf(1);
      expect(siFacts(twin).map((f) => f.effects), 'loaded: the same promise').deep.eq(siFacts(human).map((f) => f.effects));
    });

    it('the first action\'s own production pays 2 M€ — live as loaded: a reload never changes what the card pays', () => {
      const {human, saved} = seatOpensTheGeneration('-si380b');
      const loaded = Game.deserialize(saved[saved.length - 1]);
      const twin = loaded.getPlayerById(human.id);

      expect(powerPlantFromTheMenu(human), 'live: 11 M€ paid, 2 M€ back').to.eq(-9);
      expect(powerPlantFromTheMenu(twin), 'loaded: the same').to.eq(-9);
      expect(human.production.energy).to.eq(twin.production.energy).to.eq(1);
    });

    it('…and the action that paid is spent through its whole tail, until the next action is asked', () => {
      const {game, human, card} = seatOpensTheGeneration('-si380c');
      powerPlantFromTheMenu(human);
      // The answer's queue has drained and the NEXT action is asked: a new action, a new payout.
      assertIsTakeAction(human.getWaitingFor());
      expect(card.paidThisAction(game), 'the next action has not paid').is.false;
      expect(siFacts(human)).has.lengthOf(1);
      const before = human.megaCredits;
      // A production raised in this action's DEFERRED tail is this action's — and pays once.
      human.defer(() => {
        human.production.add(Resource.STEEL, 1);
        return undefined;
      });
      runAllActions(game);
      expect(human.megaCredits - before).to.eq(2);
      expect(card.paidThisAction(game), 'spent for the rest of this action').is.true;
      human.production.add(Resource.HEAT, 1);
      expect(human.megaCredits - before).to.eq(2);
    });

    it('MarsBot\'s own turn raising the seat\'s production pays NOTHING; the seat\'s next action, its own, pays', () => {
      const [game, human] = testAutomaGame({}, '-si380e');
      const card = new SuitableInfrastructure();
      human.playedCards.push(new SaturnSystems(), card);
      game.playerIsFinishedWithResearchPhase(human);
      human.megaCredits = 30;
      // The seat ends its turn; MarsBot flips a Jovian card, and Saturn Systems raises the SEAT's M€ production in the BOT's turn.
      game.automa!.actionDeck = [{kind: 'project', name: CardName.IO_MINING_INDUSTRIES}];
      human.popWaitingFor();
      game.playerIsFinishedTakingActions();
      runAllActions(game);
      expect(human.production.megacredits, 'Saturn Systems answered the bot\'s flip').to.eq(1);
      expect(human.megaCredits, 'MarsBot\'s turn is no action the seat takes').to.eq(30);
      expect(card.paidThisAction(game)).is.false;
      // Back to the seat: its next action is one it takes.
      expect(game.activePlayer.id).to.eq(human.id);
      assertIsTakeAction(human.getWaitingFor());
      expect(powerPlantFromTheMenu(human), '11 M€ paid, 2 M€ back').to.eq(-9);
    });
  });
});
