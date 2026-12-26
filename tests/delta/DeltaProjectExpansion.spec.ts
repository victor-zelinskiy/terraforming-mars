import {expect} from 'chai';
import {IGame} from '../../src/server/IGame';
import {TestPlayer} from '../TestPlayer';
import {testGame} from '../TestGame';
import {DELTA_TRACK_TAGS, DeltaProjectExpansion, VP2_POSITION, VP5_POSITION} from '../../src/server/delta/DeltaProjectExpansion';
import {SelectOption} from '../../src/server/inputs/SelectOption';
import {Tag} from '../../src/common/cards/Tag';
import {fakeCard, runAllActions} from '../TestingUtils';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {DeltaProjectInput} from '../../src/server/delta/DeltaProjectInput';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {CardResource} from '../../src/common/CardResource';
import {CardName} from '../../src/common/cards/CardName';
import {SaturnSystems} from '../../src/server/cards/corporation/SaturnSystems';
import {Ringcom} from '../../src/server/cards/pathfinders/Ringcom';
import {SpaceRelay} from '../../src/server/cards/pathfinders/SpaceRelay';
import {RegolithEaters} from '../../src/server/cards/base/RegolithEaters';
import {VictoryPointsBreakdownBuilder} from '../../src/server/game/VictoryPointsBreakdownBuilder';
import {Game} from '../../src/server/Game';
import {cast} from '@/common/utils/utils';
import {IPlayer} from '@/server/IPlayer';
import {DeltaSurge} from '../../src/server/cards/delta/DeltaSurge';
import {Server} from '../../src/server/models/ServerModel';

function playAllDeltaTrackTags(p: IPlayer) {
  p.playedCards.push(fakeCard({tags: DELTA_TRACK_TAGS.filter((t) => t !== undefined)}));
}

// Building + power + earth from start, so 3 steps to position 3 are legal.
function setupPlayerForThreeStepsFromStart(p: IPlayer) {
  p.energy = 3;
  p.playedCards.push(fakeCard({tags: [Tag.BUILDING, Tag.POWER, Tag.EARTH]}));
}

function prepareAdvanceFrom7To8(p: IPlayer) {
  playAllDeltaTrackTags(p);
  p.energy = 8;
  p.deltaProjectData!.position = 7;
}

function expectDeltaVp(player: IPlayer, expected: number) {
  const builder = new VictoryPointsBreakdownBuilder();
  DeltaProjectExpansion.calculateVictoryPoints(player, builder);
  // Delta Project VP is now its own category (shown under "Достижения и награды").
  expect(builder.build().deltaProject).eq(expected);
}

describe('DeltaProjectExpansion', () => {
  let game: IGame;
  let player: TestPlayer;
  let player2: TestPlayer;

  beforeEach(() => {
    [game, player, player2] = testGame(2, {deltaProjectExpansion: true});
  });

  it('initializes player positions to 0', () => {
    expect(player.deltaProjectData!.position).eq(0);
    expect(player2.deltaProjectData!.position).eq(0);
  });

  describe('maxSteps', () => {
    it('limited by energy, or tags', () => {
      player.playedCards.push(
        fakeCard({tags: [Tag.BUILDING]}),
        fakeCard({tags: [Tag.POWER]}),
        fakeCard({tags: [Tag.EARTH]}),
      );
      player.energy = 1;
      expect(DeltaProjectExpansion.maxSteps(player)).eq(1);
      player.energy = 2;
      expect(DeltaProjectExpansion.maxSteps(player)).eq(2);
      player.energy = 3;
      expect(DeltaProjectExpansion.maxSteps(player)).eq(3);
      player.energy = 4;
      expect(DeltaProjectExpansion.maxSteps(player)).eq(3);
    });

    it('requires all prior tags', () => {
      player.playedCards.push(
        fakeCard({tags: [Tag.BUILDING]}),
        fakeCard({tags: [Tag.EARTH]}),
      );
      player.energy = 10;
      // Missing power tag at position 2, so can only reach 1
      expect(DeltaProjectExpansion.maxSteps(player)).eq(1);
    });

    it('wild tags fill missing tags', () => {
      player.playedCards.push(
        fakeCard({tags: [Tag.BUILDING]}),
        fakeCard({tags: [Tag.WILD]}),
        fakeCard({tags: [Tag.EARTH]}),
      );
      player.energy = 10;
      // Wild fills missing power tag → can reach 3
      expect(DeltaProjectExpansion.maxSteps(player)).eq(3);
    });

    it('multiple wilds cover multiple gaps', () => {
      player.playedCards.push(
        fakeCard({tags: [Tag.WILD]}),
        fakeCard({tags: [Tag.WILD]}),
      );
      player.energy = 10;
      // Two wilds cover building + power → can reach 2
      expect(DeltaProjectExpansion.maxSteps(player)).eq(2);
    });

    it('skips claimed 2VP spot', () => {
      playAllDeltaTrackTags(player);
      player.energy = 20;
      player.deltaProjectData!.position = 9;
      player2.deltaProjectData!.position = 10;

      // 2VP (pos 10) is occupied, skip to 5VP (pos 11) → 2 steps
      expect(DeltaProjectExpansion.maxSteps(player)).eq(2);
    });

    it('stops at claimed 5VP spot', () => {
      playAllDeltaTrackTags(player);
      player.energy = 20;
      player.deltaProjectData!.position = 9;
      player2.deltaProjectData!.position = 11;

      // Can reach 2VP (pos 10) but 5VP is blocked
      expect(DeltaProjectExpansion.maxSteps(player)).eq(1);
    });

    it('returns 0 at end of track', () => {
      player.deltaProjectData!.position = 11;
      player.energy = 10;
      expect(DeltaProjectExpansion.maxSteps(player)).eq(0);
    });
  });

  describe('advance', () => {
    it('deducts energy and updates position', () => {
      player.energy = 5;
      playAllDeltaTrackTags(player);

      DeltaProjectExpansion.advance(player, 3);

      expect(player.energy).eq(2);
      expect(player.deltaProjectData!.position).eq(3);
    });

    it('reaches position 10 (2VP spot)', () => {
      player.energy = 5;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 9;

      DeltaProjectExpansion.advance(player, 1);

      expect(player.deltaProjectData!.position).eq(VP2_POSITION);
    });

    it('reaches position 11 (5VP spot) from position 10', () => {
      player.energy = 5;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 10;

      DeltaProjectExpansion.advance(player, 1);

      expect(player.deltaProjectData!.position).eq(VP5_POSITION);
    });

    it('reaches position 11 when skipping past position 10', () => {
      player.energy = 5;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 9;

      DeltaProjectExpansion.advance(player, 2);

      expect(player.deltaProjectData!.position).eq(VP5_POSITION);
    });

    it('throws on out-of-range step count', () => {
      player.energy = 100;
      playAllDeltaTrackTags(player);

      expect(() => DeltaProjectExpansion.advance(player, 100)).to.throw();
      expect(() => DeltaProjectExpansion.advance(player, 0)).to.throw();
      expect(() => DeltaProjectExpansion.advance(player, -1)).to.throw();
    });
  });

  describe('reward resolution', () => {
    it('position 1: choose 2 steel or 2 plants', () => {
      player.energy = 1;
      playAllDeltaTrackTags(player);
      DeltaProjectExpansion.advance(player, 1);
      runAllActions(game);

      const orOptions = cast(player.popWaitingFor(), OrOptions);
      orOptions.options[0].cb();
      expect(player.steel).eq(2);
    });

    it('a reward asked on its own names the Hydronetwork and says what each choice gives', () => {
      // (The section composes it before the press; a page reloaded over a spent batch asks it alone — «GAME RULE · Gain 2 steel», 2026-12-26.)
      const asked = (from: number) => {
        const [table, seat] = testGame(2, {deltaProjectExpansion: true});
        seat.energy = from + 1;
        seat.plants = 3;
        playAllDeltaTrackTags(seat);
        seat.deltaProjectData!.position = from;
        DeltaProjectExpansion.advance(seat, 1);
        runAllActions(table);
        const input = cast(seat.popWaitingFor(), OrOptions);
        expect(input.choiceContext?.source, 'the subsystem, by its name').to.deep.eq({kind: 'system', name: 'Mars Hydronetwork'});
        return input.options.map((option) => (option as SelectOption).metadata?.effects?.map(({icon, amount, current, resulting, note}) => [icon, amount, current, resulting, note]));
      };
      expect(asked(0)).to.deep.eq([[['steel', 2, 0, 2, undefined]], [['plants', 2, 3, 5, undefined]]]);
      expect(asked(1)).to.deep.eq([[['energy', 1, 0, 1, 'production']], [['heat', 1, 0, 1, 'production']]]);
    });

    it('position 2: choose energy or heat production', () => {
      player.energy = 2;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 1;

      DeltaProjectExpansion.advance(player, 1);
      runAllActions(game);

      const orOptions = cast(player.popWaitingFor(), OrOptions);
      orOptions.options[1].cb();
      expect(player.production.heat).eq(1);
    });

    it('position 3: +2 MC production', () => {
      player.energy = 3;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 2;

      DeltaProjectExpansion.advance(player, 1);

      expect(player.production.megacredits).eq(2);
    });

    it('position 4: +1 titanium production', () => {
      player.energy = 4;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 3;

      DeltaProjectExpansion.advance(player, 1);

      expect(player.production.titanium).eq(1);
    });

    it('position 5: draw 4, keep 2', () => {
      player.energy = 5;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 4;

      DeltaProjectExpansion.advance(player, 1);
      runAllActions(game);

      const selectCard = cast(player.popWaitingFor(), SelectCard);
      expect(selectCard.cards.length).eq(4);
      selectCard.cb([selectCard.cards[0], selectCard.cards[1]]);
      expect(player.cardsInHand.length).eq(2);
    });

    it('position 6: gain plants per plant tag', () => {
      player.energy = 6;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 5;
      player.playedCards.push(
        fakeCard({tags: [Tag.PLANT]}),
        fakeCard({tags: [Tag.PLANT]}),
        fakeCard({tags: [Tag.PLANT]}),
      );

      DeltaProjectExpansion.advance(player, 1);

      expect(player.plants).gte(3);
    });

    /*
     * The owner's game (2026-12-10): «Вы получите 5 → 6» on Shoreline Biostabilization while the engine paid the wild
     * tag too. The client counted the printed plant tags; the model now carries the RULE's count, and it is the payout.
     */
    it('position 6: the model\'s plant gain is the rule\'s count — a wild tag counts — and it is what the stage pays', () => {
      playAllDeltaTrackTags(player);
      const printed = player.tags.count(Tag.PLANT, 'raw');
      player.playedCards.push(fakeCard({tags: [Tag.WILD]}));
      const gain = DeltaProjectExpansion.stageGainsOf(player).plants;
      expect(gain, 'the printed plant tags + the wild tag').eq(printed + 1);
      expect(Server.getPlayerModel(player).thisPlayer.deltaStageGains).deep.eq({plants: gain});
      player.energy = 6;
      player.deltaProjectData!.position = 5;
      player.plants = 5;
      DeltaProjectExpansion.advance(player, 1);
      runAllActions(game);
      expect(player.plants, 'the payout is the model\'s number').eq(5 + gain);
    });

    it('position 7: reuse a used blue card action', () => {
      player.energy = 7;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 6;

      const regolith = new RegolithEaters();
      player.playedCards.push(regolith);
      player.actionsThisGeneration.add(CardName.REGOLITH_EATERS);

      DeltaProjectExpansion.advance(player, 1);
      runAllActions(game);

      const selectCard = cast(player.popWaitingFor(), SelectCard);
      expect(selectCard.cards).includes(regolith);
      // The STRUCTURAL prompt identity (the client never routes by title).
      // The track is a BOARD SUBSYSTEM, so its prompts are sourced to the
      // system — never to the internal subsystem CARD, which the player is
      // not supposed to know exists (tests/i18n/hydronetworkNaming.spec.ts).
      expect(selectCard.choiceContext?.source).deep.eq({kind: 'system', name: 'Mars Hydronetwork'});
      selectCard.cb([regolith]);
      runAllActions(game);

      expect(regolith.resourceCount).eq(1);
    });

    it('position 7: no action if no used blue cards', () => {
      player.energy = 7;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 6;

      DeltaProjectExpansion.advance(player, 1);
      runAllActions(game);

      expect(player.popWaitingFor()).is.undefined;
    });

    it('position 8: grants jovian tag', () => {
      player.energy = 8;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 7;

      const joviansBefore = player.tags.count(Tag.JOVIAN, 'raw');
      DeltaProjectExpansion.advance(player, 1);

      expect(player.tags.extraJovianTags).eq(1);
      expect(player.tags.count(Tag.JOVIAN, 'raw')).eq(joviansBefore + 1);
      expect(player.deltaProjectData!.jovianBonus).is.true;
    });

    it('position 8: jovian tag not granted twice', () => {
      player.energy = 10;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 7;
      player.deltaProjectData!.jovianBonus = true;
      player.tags.extraJovianTags = 1;

      DeltaProjectExpansion.advance(player, 1);

      expect(player.tags.extraJovianTags).eq(1);
    });

    it('position 8: does not grant jovian tag when skipped', () => {
      player.energy = 10;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 7;

      DeltaProjectExpansion.advance(player, 2);

      expect(player.tags.extraJovianTags).eq(0);
      expect(player.deltaProjectData!.jovianBonus).is.false;
    });

    it('position 9: add 2 animals to a card', () => {
      player.energy = 9;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 8;
      const animalCard = fakeCard({resourceType: CardResource.ANIMAL, name: 'AnimalHost' as CardName});
      player.playedCards.push(animalCard);

      DeltaProjectExpansion.advance(player, 1);
      runAllActions(game);

      expect(animalCard.resourceCount).eq(2);
    });

    it('position 9: the target pick carries the Delta Project choice context', () => {
      player.energy = 9;
      playAllDeltaTrackTags(player);
      player.deltaProjectData!.position = 8;
      const first = fakeCard({resourceType: CardResource.ANIMAL, name: 'AnimalHostA' as CardName});
      const second = fakeCard({resourceType: CardResource.ANIMAL, name: 'AnimalHostB' as CardName});
      player.playedCards.push(first, second);

      DeltaProjectExpansion.advance(player, 1);
      runAllActions(game);

      // Two legal hosts → a real prompt, and its STRUCTURAL identity names
      // the Delta Project (the reconnect fallback must never guess by title).
      const selectCard = cast(player.popWaitingFor(), SelectCard);
      expect(selectCard.choiceContext?.source).deep.eq({kind: 'card', card: CardName.DELTA_PROJECT});
      expect(selectCard.choiceContext?.mode).eq('reward');
      selectCard.cb([first]);
      runAllActions(game);
      expect(first.resourceCount).eq(2);
    });

    it('only resolves reward for landing position, not intermediate', () => {
      player.energy = 3;
      playAllDeltaTrackTags(player);

      DeltaProjectExpansion.advance(player, 3);

      // Position 3 gives +2 MC production; positions 1 and 2 are skipped
      expect(player.production.megacredits).eq(2);
      expect(player.steel).eq(0);
    });
  });

  describe('VP scoring', () => {
    it('awards 2VP for 2VP spot', () => {
      player.deltaProjectData!.position = VP2_POSITION;

      expectDeltaVp(player, 2);
    });

    it('awards 5VP for 5VP spot', () => {
      player.deltaProjectData!.position = VP5_POSITION;

      expectDeltaVp(player, 5);
    });

    it('5VP is not additive with 2VP', () => {
      player.deltaProjectData!.position = VP5_POSITION;

      expectDeltaVp(player, 5);
    });

    it('no VP if not on a VP spot', () => {
      expectDeltaVp(player, 0);
    });
  });

  describe('VP spot contention', () => {
    it('rejects advance onto position 10 while another player occupies it', () => {
      playAllDeltaTrackTags(player);
      playAllDeltaTrackTags(player2);
      player.deltaProjectData!.position = 10;
      player2.deltaProjectData!.position = 9;
      player2.energy = 5;

      expect(() => DeltaProjectExpansion.advance(player2, 1)).to.throw();
    });

    it('only one player can reach position 10', () => {
      player.deltaProjectData!.position = VP2_POSITION;

      player2.energy = 10;
      playAllDeltaTrackTags(player2);
      player2.deltaProjectData!.position = 9;

      expect(DeltaProjectExpansion.maxSteps(player2)).eq(2);
      expect(player2.deltaProjectData!.position).eq(9);
    });

    it('player can overtake position 10 to reach position 11', () => {
      player.deltaProjectData!.position = VP2_POSITION;
      player2.deltaProjectData!.position = VP2_POSITION - 1;
      player2.energy = 10;

      playAllDeltaTrackTags(player2);

      DeltaProjectExpansion.advance(player2, 2);

      expect(player2.deltaProjectData!.position).eq(VP5_POSITION);
    });

    it('position 10 is freed when holder advances to position 11', () => {
      player.deltaProjectData!.position = VP2_POSITION;
      player.energy = 10;
      playAllDeltaTrackTags(player);

      DeltaProjectExpansion.advance(player, 1);

      expect(player.deltaProjectData!.position).eq(VP5_POSITION);

      player2.deltaProjectData!.position = VP2_POSITION - 1;
      player2.energy = 10;
      playAllDeltaTrackTags(player2);

      DeltaProjectExpansion.advance(player2, 1);

      expect(player2.deltaProjectData!.position).eq(VP2_POSITION);
    });
  });

  describe('jovian tag card callbacks', () => {
    it('triggers Saturn Systems for the card owner', () => {
      const saturnSystems = new SaturnSystems();
      prepareAdvanceFrom7To8(player);
      player.playedCards.push(saturnSystems);

      player.production.megacredits = 0;
      DeltaProjectExpansion.advance(player, 1);

      expect(player.production.megacredits).eq(1);
    });

    it('triggers Saturn Systems for other players', () => {
      const saturnSystems = new SaturnSystems();
      prepareAdvanceFrom7To8(player);
      player2.playedCards.push(saturnSystems);

      player2.production.megacredits = 0;
      DeltaProjectExpansion.advance(player, 1);

      expect(player2.production.megacredits).eq(1);
    });

    it('does not trigger Ringcom', () => {
      const ringcom = new Ringcom();
      prepareAdvanceFrom7To8(player);
      player2.playedCards.push(ringcom);

      player2.titanium = 0;
      DeltaProjectExpansion.advance(player, 1);

      expect(player2.titanium).eq(0);
    });

    it('does not raise the Pathfinders Jovian track', () => {
      const [game, player] = testGame(2, {deltaProjectExpansion: true, pathfindersExpansion: true});
      prepareAdvanceFrom7To8(player);

      expect(game.pathfindersData!.jovian).eq(0);
      DeltaProjectExpansion.advance(player, 1);

      expect(game.pathfindersData!.jovian).eq(0);
    });

    it('does not trigger SpaceRelay', () => {
      const spaceRelay = new SpaceRelay();
      prepareAdvanceFrom7To8(player);
      player.playedCards.push(spaceRelay);

      player.cardsInHand.length = 0;
      DeltaProjectExpansion.advance(player, 1);

      expect(player.cardsInHand.length).eq(0);
    });
  });

  describe('global action (getActions)', () => {
    // The track action is a global subsystem action (not a prelude card): it
    // appears in the standard action menu, gated by the once-per-generation flag.
    function findDeltaAction(p: TestPlayer): SelectOption | undefined {
      const actions = cast(p.getActions(), OrOptions);
      return actions.options.find(
        (o): o is SelectOption => o.title === 'Advance on the Hydronetwork track');
    }

    it('initializes the track for every player when the expansion is enabled', () => {
      expect(player.deltaProjectData).is.not.undefined;
      expect(player2.deltaProjectData).is.not.undefined;
    });

    it('does not initialize the track when the expansion is disabled', () => {
      const [/* game */, p] = testGame(1);
      expect(p.deltaProjectData).is.undefined;
    });

    it('does not deal a Delta Project prelude card', () => {
      expect(player.preludeCardsInHand.some((c) => c.name === CardName.DELTA_PROJECT)).is.false;
    });

    it('offers the advance action when the player can advance', () => {
      setupPlayerForThreeStepsFromStart(player);
      expect(findDeltaAction(player)).is.not.undefined;
    });

    it('does not offer the action with no energy', () => {
      player.energy = 0;
      player.playedCards.push(fakeCard({tags: [Tag.BUILDING]}));
      expect(findDeltaAction(player)).is.undefined;
    });

    it('does not offer the action when no tags to advance', () => {
      player.energy = 5;
      expect(findDeltaAction(player)).is.undefined;
    });

    it('does not offer the action when already used this generation', () => {
      setupPlayerForThreeStepsFromStart(player);
      player.deltaProjectData!.usedThisGeneration = true;
      expect(findDeltaAction(player)).is.undefined;
    });

    it('the action returns a DeltaProjectInput with the valid step list', () => {
      setupPlayerForThreeStepsFromStart(player);
      const input = cast(findDeltaAction(player)!.cb(undefined), DeltaProjectInput);
      expect(input.validSteps).deep.eq([1, 2, 3]);
    });

    it('advancing via the action moves the player and marks it used this generation', () => {
      setupPlayerForThreeStepsFromStart(player);
      const input = cast(findDeltaAction(player)!.cb(undefined), DeltaProjectInput);
      input.cb(2);

      expect(player.deltaProjectData!.position).eq(2);
      expect(player.energy).eq(1);
      expect(player.deltaProjectData!.usedThisGeneration).is.true;
      expect(findDeltaAction(player)).is.undefined;
    });

    it('runProductionPhase resets the once-per-generation flag', () => {
      player.deltaProjectData!.usedThisGeneration = true;
      player.runProductionPhase();
      expect(player.deltaProjectData!.usedThisGeneration).is.false;
    });
  });

  describe('getPreview', () => {
    it('covers the whole remaining track, affordability follows energy', () => {
      player.energy = 2;
      player.playedCards.push(fakeCard({tags: [Tag.BUILDING, Tag.POWER, Tag.EARTH]}));
      const preview = DeltaProjectExpansion.getPreview(player);

      expect(preview.maxPreviewSteps).eq(11); // every remaining position
      expect(preview.destinations.length).eq(11);
      expect(preview.maxEnergySteps).eq(2);
      expect(preview.maxLegalSteps).eq(2); // legal AND affordable
      // Step 3 (Earth) is legal by tags but unaffordable on 2 energy.
      const d3 = preview.destinations[2];
      expect(d3.legal).is.true;
      expect(d3.affordable).is.false;
      expect(d3.energyDeficit).eq(1);
      // Step 4 (Space) lacks the tag → illegal.
      expect(preview.destinations[3].missingTags).deep.eq([Tag.SPACE]);
    });
  });

  describe('stop history', () => {
    it('records a landing and the chosen reward', () => {
      player.energy = 1;
      playAllDeltaTrackTags(player);
      DeltaProjectExpansion.advance(player, 1); // lands on position 1 (choice stage)
      runAllActions(game);
      const orOptions = cast(player.popWaitingFor(), OrOptions);
      orOptions.options[1].cb(); // choose plants (index 1)

      const stops = player.deltaProjectData!.stops!;
      expect(stops.length).eq(1);
      expect(stops[0].position).eq(1);
      expect(stops[0].choice).eq(1);
    });

    it('does not record skipped intermediate positions', () => {
      player.energy = 3;
      playAllDeltaTrackTags(player);
      DeltaProjectExpansion.advance(player, 3); // jumps 0 → 3
      const stops = player.deltaProjectData!.stops!;
      expect(stops.map((s) => s.position)).deep.eq([3]);
    });

    /*
     * …BUT A CROSSING THAT PAYS IS HISTORY TOO. Under a traversal modifier
     * («Нагонная волна» / Delta Surge) every crossed stage pays, and the stop
     * list was the ONLY record of «what happened at this stage» — so the client
     * had two readings for three facts and marked every stage the player had
     * just been paid for as «Прошёл мимо — без награды».
     */
    it('records a PAID crossing, marked as one, alongside the landing', () => {
      player.playedCards.push(new DeltaSurge());
      player.deltaProjectData!.position = 2;
      player.energy = 2;
      playAllDeltaTrackTags(player);
      // 2 → 4: crosses stage 3 (+2 M€ production) and lands on 4. Both resolve
      // instantly — a range with a CHOICE stage in it would block the deferred
      // queue on its own prompt and the later stages would never run.
      DeltaProjectExpansion.advance(player, 2);
      runAllActions(game);

      const stops = player.deltaProjectData!.stops!;
      expect(stops.map((s) => s.position).sort((a, b) => a - b),
        'the crossed stage AND the landing').deep.eq([3, 4]);
      expect(stops.find((s) => s.position === 3)!.crossed, 'stage 3 was crossed').eq(true);
      expect(stops.find((s) => s.position === 4)!.crossed,
        'the destination is a LANDING, not a crossing').eq(undefined);
    });

    it('a WAIVED crossing records nothing — there the «no reward» reading is true', () => {
      player.playedCards.push(new DeltaSurge());
      player.deltaProjectData!.position = 5;
      player.energy = 3;
      playAllDeltaTrackTags(player);
      // 5 → 8: crosses 6 (plants) and 7 («reuse a used blue action», consciously
      // DECLINED) and lands on 8.
      DeltaProjectExpansion.advance(player, 3, undefined, {waivedTargetPositions: [7]});
      runAllActions(game);

      const stops = player.deltaProjectData!.stops!;
      expect(stops.some((s) => s.position === 7), 'the declined stage is not history').eq(false);
      expect(stops.some((s) => s.position === 6 && s.crossed === true),
        'but the stage that DID pay is').eq(true);
    });

    it('at most ONE record per position — the history relies on it', () => {
      player.playedCards.push(new DeltaSurge());
      player.deltaProjectData!.position = 2;
      player.energy = 4;
      playAllDeltaTrackTags(player);
      DeltaProjectExpansion.advance(player, 2);
      runAllActions(game);
      player.deltaProjectData!.usedThisGeneration = false;
      player.energy = 4;
      DeltaProjectExpansion.advance(player, 2); // 4 → 6, crossing 5's draw
      runAllActions(game);
      const positions = player.deltaProjectData!.stops!.map((s) => s.position);
      expect(positions.length, `no duplicates in ${positions.join(',')}`).eq(new Set(positions).size);
    });
  });

  describe('serialization', () => {
    it('round-trips delta project progress through player serialization', () => {
      player.deltaProjectData!.position = 5;
      player.deltaProjectData!.jovianBonus = true;
      player2.deltaProjectData!.position = 10;
      player.tags.extraJovianTags = 1;

      const serialized = game.serialize();
      const serializedPlayer = serialized.players.find((p) => p.color === player.color)!;
      const serializedPlayer2 = serialized.players.find((p) => p.color === player2.color)!;
      expect(serializedPlayer.deltaProject).deep.eq({position: 5, jovianBonus: true, usedThisGeneration: false, stops: []});
      expect(serializedPlayer2.deltaProject).deep.eq({position: 10, jovianBonus: false, usedThisGeneration: false, stops: []});
    });

    it('full deserialization round-trip preserves delta project progress', () => {
      player.deltaProjectData!.position = 7;
      player.deltaProjectData!.jovianBonus = true;
      player2.deltaProjectData!.position = 10;

      const restored = Game.deserialize(game.serialize());

      const p1 = restored.getPlayerById(player.id).deltaProjectData!;
      expect(p1.position).eq(7);
      expect(p1.jovianBonus).is.true;

      const p2 = restored.getPlayerById(player2.id).deltaProjectData!;
      expect(p2.position).eq(10);
      expect(p2.jovianBonus).is.false;
    });
  });
});
