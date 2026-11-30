import {expect} from 'chai';
import {Phase} from '../../src/common/Phase';
import {GameLoader} from '../../src/server/database/GameLoader';
import {Game} from '../../src/server/Game';
import {IGame} from '../../src/server/IGame';
import {OrOptions} from '../../src/server/inputs/OrOptions';
import {TEST_CHOICE_RESOLUTION_ID} from '../../src/server/parliament/resolutions/ResolutionCatalog';
import {SerializedGame} from '../../src/server/SerializedGame';
import {answerGate, passToParliament, seatResolution} from '../parliament/parliamentArrange';
import {testGame} from '../TestGame';
import {TestPlayer} from '../TestPlayer';
import {cast} from '../../src/common/utils/utils';

/*
 * THE WORLD GOVERNMENT'S STEP IS A QUESTION OF ITS PHASE — a load asks it again (`Game.deserialize`).
 *
 * A save holds the Solar phase only while that step is asked. The sittings save inside it (a seat closing its sitting
 * while the first player still chooses), and a load of such a save fell through to «the action phase»: the first
 * player was asked their ordinary turn in the Solar phase, and the World Government never acted. The engine fuzz's
 * reload check — FREEZE ZERO stage 5, seed 90013.
 */
describe('a save in the Solar phase, loaded — the World Government still acts', () => {
  const WGT = 'Select action for World Government Terraforming';
  const titleOf = (input: OrOptions): string => (typeof input.title === 'string' ? input.title : input.title.message);

  it('the first player is asked the World Government\'s step again, and nobody is asked a turn', () => {
    const [game, first, second] = testGame(2, {solarPhaseOption: true});
    for (const seat of [first, second]) {
      seat.popWaitingFor();
    }
    game.phase = Phase.SOLAR;
    game.worldGovernmentTerraforming();
    expect(titleOf(cast(game.first.getWaitingFor(), OrOptions))).eq(WGT);

    const loaded = Game.deserialize(JSON.parse(JSON.stringify(game.serialize())));

    expect(loaded.phase).eq(Phase.SOLAR);
    const asked = loaded.players.filter((seat) => seat.getWaitingFor() !== undefined);
    expect(asked.map((seat) => seat.id), 'the first player alone').to.deep.eq([loaded.first.id]);
    expect(titleOf(cast(loaded.first.getWaitingFor(), OrOptions))).eq(WGT);
  });

  it('…and the step, answered on the loaded table, ends the generation as it does on a live one', () => {
    const [game, first, second] = testGame(2, {solarPhaseOption: true});
    for (const seat of [first, second]) {
      seat.popWaitingFor();
    }
    game.phase = Phase.SOLAR;
    game.worldGovernmentTerraforming();
    const loaded = Game.deserialize(JSON.parse(JSON.stringify(game.serialize())));
    const generation = loaded.generation;
    const step = cast(loaded.first.getWaitingFor(), OrOptions);
    const live = step.options.findIndex((option) => option.eligibleForDefault !== false);

    loaded.first.process({type: 'or', index: Math.max(0, live), response: {type: 'option'}});

    expect(loaded.generation, 'the next generation began').eq(generation + 1);
    expect(loaded.phase).not.eq(Phase.SOLAR);
  });
});

/*
 * THE SAVE A SITTING LEAVES BEHIND IT. Its end is saved in the Parliament's phase, with the sitting gone — and what
 * follows may be asked without another save: the World Government's step, of a first player who closed the sitting
 * EARLY (one who still owes its confirmation has the step written down, and saved). A restart comes back to that save,
 * and a load of it fell through to «the action phase»: an ordinary turn in the middle of the generation's end, over a
 * confirmation that stood there. The engine fuzz's check of the saves a restart comes back to — FREEZE ZERO stage 5,
 * seed 90013 again.
 */
describe('the save a sitting leaves behind it, loaded — what follows the sitting goes on', () => {
  const WGT = 'Select action for World Government Terraforming';
  const titled = (seat: {getWaitingFor(): unknown}): string | undefined => {
    const input = seat.getWaitingFor();
    return input instanceof OrOptions ? (typeof input.title === 'string' ? input.title : input.title.message) : undefined;
  };

  /** A sitting whose law asks both seats; the first player answers its part and closes it early, then the other ends it. */
  function sittingEnds(others: 'owes its confirmation' | 'closed early too'): {game: IGame, saved: SerializedGame, first: TestPlayer, other: TestPlayer} {
    const [game, first, other] = testGame(2, {turmoilReduxExpansion: true, coloniesExtension: true, solarPhaseOption: true});
    game.phase = Phase.ACTION;
    game.generation = 2; // (In the first, a load of seats with no corporation goes back to the opening.)
    const parliament = game.parliament!;
    seatResolution(parliament, 0, TEST_CHOICE_RESOLUTION_ID);
    parliament.placeVote(first, parliament.slots[0], 'lobby');
    const answerAsks = (seat: TestPlayer) => {
      seat.process({type: 'or', index: 0, response: {type: 'option'}});
      seat.process({type: 'or', index: 1, response: {type: 'option'}});
    };
    // The last save the server takes is the one a restart comes back to.
    let saved: SerializedGame | undefined;
    const loader = GameLoader.getInstance();
    const persist = loader.saveGame;
    loader.saveGame = (table: IGame) => {
      if (table === game) {
        saved = JSON.parse(JSON.stringify(table.serialize())) as SerializedGame;
      }
      return Promise.resolve();
    };
    try {
      passToParliament(game);
      if (others === 'closed early too') {
        answerGate(other);
      }
      answerAsks(first);
      answerGate(first);
      answerAsks(other);
    } finally {
      loader.saveGame = persist;
    }
    // What the fix is about, as it stands: the live table asks the World Government's step — and the save is older.
    expect(game.first.id).eq(first.id);
    expect(game.phase).eq(Phase.SOLAR);
    expect(titled(first)).eq(WGT);
    expect(saved!.phase, 'the last save is the sitting\'s own').eq(Phase.PARLIAMENT);
    expect(saved!.parliament?.phase, '…with no sitting in it').is.undefined;
    expect(saved!.parliament?.sittingAcks?.pending).deep.eq(others === 'closed early too' ? undefined : [other.id]);
    return {game, saved: saved!, first, other};
  }

  it('the World Government\'s step is asked of the first player, and the other seat still owes its confirmation', () => {
    const {saved, first, other} = sittingEnds('owes its confirmation');

    const loaded = Game.deserialize(saved);

    expect(loaded.phase).eq(Phase.SOLAR);
    expect(titled(loaded.getPlayerById(first.id))).eq(WGT);
    expect(loaded.getPlayerById(other.id).getWaitingFor()?.parliamentPhasePrompt).deep.include({stage: 'close', final: false});
  });

  it('…and when every seat had closed it early, the step is all there is', () => {
    const {saved, first, other} = sittingEnds('closed early too');

    const loaded = Game.deserialize(saved);

    expect(loaded.phase).eq(Phase.SOLAR);
    expect(titled(loaded.getPlayerById(first.id))).eq(WGT);
    expect(loaded.getPlayerById(other.id).getWaitingFor()).is.undefined;
  });

  // (The record of a sitting that named a card since retired is dropped by the load.)
  it('…and without the sitting\'s own record, a game that is not over goes on to the step all the same', () => {
    const {saved, first} = sittingEnds('closed early too');
    saved.parliament!.lastPhase = undefined;

    const loaded = Game.deserialize(saved);

    expect([loaded.phase, titled(loaded.getPlayerById(first.id))]).deep.eq([Phase.SOLAR, WGT]);
  });

  it('…and after the LAST sitting it is the final greeneries that follow — never the World Government\'s step', () => {
    const {saved, first} = sittingEnds('closed early too');
    saved.parliament!.lastPhase!.final = true;

    const loaded = Game.deserialize(saved);

    expect(loaded.phase, 'nobody has the plants for a greenery: the game is over').eq(Phase.END);
    expect(titled(loaded.getPlayerById(first.id))).is.undefined;
    expect(loaded.generation).eq(2);
  });

  it('…and the step, answered on the loaded table, ends the generation once, as it does on the live one', () => {
    const {game, saved, first} = sittingEnds('owes its confirmation');
    const loaded = Game.deserialize(saved);
    const generation = game.generation;
    for (const table of [game, loaded]) {
      const seat = table.getPlayerById(first.id);
      const step = cast(seat.getWaitingFor(), OrOptions);
      expect(step.title, 'the World Government').eq(WGT);
      seat.process({type: 'or', index: 0, response: {type: 'option'}});
      expect([table.generation, table.phase]).deep.eq([generation + 1, Phase.RESEARCH]);
      expect(table.parliament?.phaseSeq, 'one sitting').eq(1);
    }
    expect(loaded.getTemperature(), 'the same step').eq(game.getTemperature());
  });
});
