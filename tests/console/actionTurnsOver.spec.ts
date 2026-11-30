import {expect} from 'chai';
import {Phase} from '../../src/common/Phase';
import {actionTurnsOver} from '../../src/common/game/generationPhase';

/*
 * ARE THE TURNS OF THE ACTION PHASE OVER — EVERY PHASE ANSWERS FOR ITSELF (`actionTurnsOver`; CI #224 / #225 / #153).
 *
 * The console's off-stage rule drops a parked frame of the turn once the turn is over (issues #180 / #191). It used to
 * read «not the action phase», and that called the prelude phase the end of a turn that had not begun: the second
 * standard project of Established Methods, set aside with B, lost its way back at once. The product's table is total
 * over `Phase` (a new phase does not compile unanswered); this is the same table by the rules of the game.
 */
const FIRST = 1;
const LATER = 4;

const OVER: {readonly [K in Phase]: readonly [first: boolean, later: boolean]} = {
  // The opening comes before anybody's turn.
  [Phase.INITIALDRAFTING]: [false, false],
  [Phase.PRELUDES]: [false, false],
  [Phase.CEOS]: [false, false],
  // The first generation's research is the opening's own; every later one follows a generation's last turn.
  [Phase.RESEARCH]: [false, true],
  [Phase.DRAFTING]: [false, true],
  [Phase.ACTION]: [false, false],
  // What follows the last turn of a generation.
  [Phase.PRODUCTION]: [true, true],
  [Phase.SOLAR]: [true, true],
  [Phase.PARLIAMENT]: [true, true],
  [Phase.INTERGENERATION]: [true, true],
  [Phase.END]: [true, true],
};

describe('actionTurnsOver — every phase answers for itself', () => {
  for (const phase of Object.values(Phase)) {
    const [first, later] = OVER[phase];
    it(`${phase}: the first generation — ${first ? 'over' : 'not over'}; a later one — ${later ? 'over' : 'not over'}`, () => {
      expect(actionTurnsOver({phase, generation: FIRST}), 'generation 1').to.equal(first);
      expect(actionTurnsOver({phase, generation: LATER}), `generation ${LATER}`).to.equal(later);
    });
  }

  it('a SOLAR borrowed in the middle of the action phase ends nobody\'s turn (the World Government\'s act)', () => {
    const borrowed = {phase: Phase.SOLAR, generation: LATER, worldGovernmentAct: {player: 'red', asker: {source: 'card', card: 'x'}}} as unknown as Parameters<typeof actionTurnsOver>[0];
    expect(actionTurnsOver(borrowed)).to.equal(false);
  });
});
