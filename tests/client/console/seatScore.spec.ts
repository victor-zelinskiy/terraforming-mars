import {expect} from 'chai';
import {Phase} from '@/common/Phase';
import {Color} from '@/common/Color';
import type {GameModel} from '@/common/models/GameModel';
import {seatScoreOpen} from '@/client/console/seatScore';
import {consoleEndgameUi, CeremonyPhase, resetConsoleEndgame} from '@/client/console/endgame/consoleEndgameState';

const ME = {color: 'blue' as Color};
const RIVAL = {color: 'red' as Color, isMarsBot: undefined};
const game = (phase: Phase, open: boolean) => ({phase, gameOptions: {showOtherPlayersVP: open}} as unknown as Pick<GameModel, 'phase' | 'gameOptions'>);

describe('a seat\'s score is open — one rule for every console surface (seatScore.ts)', () => {
  afterEach(() => resetConsoleEndgame());

  it('mine and the bot\'s always, a rival\'s by the game\'s own option', () => {
    expect(seatScoreOpen(game(Phase.ACTION, false), {...ME, isMarsBot: undefined}, ME), 'mine').to.eq(true);
    expect(seatScoreOpen(game(Phase.ACTION, false), {color: 'red', isMarsBot: true}, ME), 'the bot\'s').to.eq(true);
    expect(seatScoreOpen(game(Phase.ACTION, false), RIVAL, ME), 'a rival\'s, hidden').to.eq(false);
    expect(seatScoreOpen(game(Phase.ACTION, true), RIVAL, ME), 'a rival\'s, open').to.eq(true);
  });

  it('…and once the finale has TOLD it — not while the ceremony still counts', () => {
    const told: Partial<Record<CeremonyPhase, boolean>> = {};
    for (const phase of ['idle', 'entering', 'scoring', 'settling', 'ranking', 'tiebreak', 'winner', 'champion', 'actions'] as ReadonlyArray<CeremonyPhase>) {
      consoleEndgameUi.phase = phase;
      told[phase] = seatScoreOpen(game(Phase.END, false), RIVAL, ME);
    }
    expect(Object.entries(told).filter(([, open]) => open).map(([phase]) => phase)).to.deep.eq(['actions']);
    consoleEndgameUi.phase = 'actions';
    expect(seatScoreOpen(game(Phase.ACTION, false), RIVAL, ME), 'the next game keeps its own secret').to.eq(false);
  });
});
