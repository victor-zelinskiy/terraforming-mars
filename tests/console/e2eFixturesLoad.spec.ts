import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {Game} from '../../src/server/Game';
import {SerializedGame} from '../../src/server/SerializedGame';
import {Phase} from '../../src/common/Phase';

/**
 * E2E FIXTURES LOAD GUARD — every fixture must deserialize against the
 * CURRENT engine (docs/E2E_ARCHITECTURE_REWORK.md phase 4).
 *
 * A fixture is a `game.serialize()` dump consumed by POST /api/dev/load-game
 * through `Game.deserialize` — the same path real saves ride. When the
 * serialization schema evolves, this spec fails in SECONDS with the
 * deserializer's own error and the fixture's name, instead of an e2e spec
 * failing minutes in with a 400 nobody attributes. The fix is one command:
 * `npm run e2e:fixtures` (regenerates through the live engine) + commit.
 */
const FIXTURES_DIR = path.resolve(__dirname, '..', 'e2e', 'fixtures');

function fixtureFiles(): Array<string> {
  return fs.readdirSync(FIXTURES_DIR).filter((f) => f.endsWith('.json')).sort();
}

describe('e2e fixtures load', function() {
  // EACH ROW IS A WHOLE GAME'S DESERIALIZE — its own work, owning its budget (tests.md ⑤), never mocha's default 2 s: alone
  // the heaviest takes ~0.1 s, but in the whole `tests/console/**` run on a loaded laptop one row stood 2 s on a pause of
  // the whole process (2026-12-06) — a red that named no fixture and no engine. The rows' judgement is unchanged.
  // eslint-disable-next-line no-invalid-this
  this.timeout(10_000);

  it('there are fixtures to guard (anti-vacuity)', () => {
    expect(fixtureFiles().length).to.be.greaterThanOrEqual(2);
  });

  it('a card is in one place: no hand holds what stands on a table (the hand would offer what the server must refuse, #489)', () => {
    const twice = fixtureFiles().flatMap((file) => {
      const {players} = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), 'utf8')) as SerializedGame;
      const played = new Set(players.flatMap((player) => player.playedCards.map((card) => card.name)));
      return players.flatMap((player) => player.cardsInHand.filter((name) => played.has(name)).map((name) => `${file}: ${name} in the hand of ${player.color}`));
    });
    expect(twice).to.deep.equal([]);
  });

  for (const file of fixtureFiles()) {
    it(`${file} deserializes with the current engine and resumes a live prompt`, () => {
      const serialized = JSON.parse(
        fs.readFileSync(path.join(FIXTURES_DIR, file), 'utf8')) as SerializedGame;
      const game = Game.deserialize(serialized);
      expect(game.players.length).to.be.greaterThan(0);
      // The whole point of a fixture is a PLAYABLE state: action-phase
      // deserialize re-primes the active player's prompt (Game.deserialize's
      // resume block), so a fixture that loads but asks nothing is broken.
      if (game.phase === Phase.ACTION) {
        expect(game.activePlayer.getWaitingFor(),
          'the resumed game must be asking its active player something').is.not.undefined;
      }
      // THE SOFT GATES: a fixture whose sitting a seat has not closed yet (a
      // fixture saved at a legacy gate resumes its chain straight into that
      // state) gives every seat of the record its confirmation FIRST (by the
      // server's marker, never a title) — and gives such a seat nothing of the
      // next generation; a seat that closed holds no confirmation.
      const parliament = game.parliament;
      const acks = parliament?.sittingAcks;
      if (parliament !== undefined && acks !== undefined && parliament.phase === undefined) {
        for (const seat of parliament.participants(game, 'prompts')) {
          const marker = seat.getWaitingFor()?.parliamentPhasePrompt;
          if (acks.pending.includes(seat.id)) {
            expect(marker?.stage, `${seat.color} holds the confirmation of the sitting`).to.eq('close');
          } else {
            expect(marker, `${seat.color} closed the sitting already`).is.undefined;
          }
        }
      }
    });
  }
});
