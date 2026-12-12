import {expect} from 'chai';
import {IAward} from '../../src/server/awards/IAward';
import {calculateVictoryPoints} from '../../src/server/game/calculateVictoryPoints';
import {projectAwardVp} from '@/client/components/console/consoleMaInspectModel';
import {testGame} from '../TestGame';

/**
 * THE POINTS AN AWARD'S PAGE PROMISES ARE THE SERVER'S COUNT (`giveAwards`) — for every shape of a race, zeros and negative
 * counts among them. The page once paid nobody at 0 : 0 («no race yet») while the rail beside it went from 35 to 40.
 */
describe('Awards · the page projects what the server counts', () => {
  const RACES: ReadonlyArray<ReadonlyArray<number>> = [
    [0, 0], [3, 1], [2, 2], [1, 0], [0, -2], [-1, -1],
    [0, 0, 0], [5, 0, 0], [5, 3, 1], [5, 3, 3], [4, 4, 1], [4, 4, 4], [2, 0, -1], [0, -1, -1],
    [6, 5, 5, 5], [6, 0, 0, 0], [0, 0, 0, 0], [3, 3, 2, 1],
  ];
  for (const race of RACES) {
    it(race.join(' : '), () => {
      const [game, ...players] = testGame(race.length);
      const award: IAward = {name: 'Banker', description: '', getScore: (p) => race[players.findIndex((q) => q.id === p.id)]} as IAward;
      game.fundedAwards = [{player: players[0], award}];
      const counted = players.map((p) => calculateVictoryPoints(p).awards);
      expect(counted.some((vp) => vp > 0), 'the premise: the server pays somebody').is.true;
      expect(projectAwardVp(race, race.length)).deep.eq(counted);
    });
  }
});
