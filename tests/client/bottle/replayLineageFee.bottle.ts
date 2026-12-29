/*
 * EVERY CORPORATION OF A LINEAGE AFTER ITS FIRST PAYS THE MERGE'S FEE AGAIN, EVERY MISSION (the campaign pilot, 2026-12-29 — campaigns 9.5 and 9.6).
 *
 * Sagitta Frontier Services lies in the lineage. Its press gives its 31 M€ and takes 42 in one answer, the next question is asked, and its own 4 M€ come
 * after that. The start expected a fee of a NEW corporation's merge alone (`replayMergeOwesItsAnswer`), so the 4 were called untold before they were paid.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {campaignNewGameConfig} from '../../testing/campaignTable';

describe('replay · a corporation of the lineage pays its fee, and its own answer comes after the next question', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(900_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.37);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
    bottleServer().reset();
  });

  it('Sagitta under a corporation yet to be merged: its 4 M€ are told when they are paid, and no line is said before', async () => {
    const post = async (path: string, body?: object): Promise<Record<string, unknown>> => {
      const answer = await bottleServer().request('POST', path, body === undefined ? undefined : JSON.stringify(body));
      expect(answer.status, `${path}: ${answer.body.slice(0, 200)}`).to.equal(200);
      return JSON.parse(answer.body) as Record<string, unknown>;
    };
    const config = campaignNewGameConfig({
      expansions: {
        corpera: true, promo: true, venus: true, colonies: false, prelude: true, prelude2: true, turmoil: false, community: false, ares: false,
        moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
      },
      customCorporationsList: ['Inventrix', 'Splice', 'Mining Guild', 'ThorGate'],
    });
    const {id} = await post('/api/campaign/create', {key: 'bottle-lineage-fee', name: 'Alice', config, options: {missionCount: 3, rewardMode: 'tenders'}});
    await post('/api/campaign/dev?name=admin', {campaignId: id, placements: [0, 1], lineages: {0: ['Ecoline', 'Sagitta Frontier Services'], 1: ['Ecoline']}});
    const launched = await post(`/api/campaign/launch?id=${String(id)}&name=Alice`) as {gameId: string, yourPlayerId: string};
    const {gameId, yourPlayerId} = launched;
    const seats = bottleServer().tableOfGame(gameId)?.seats ?? [];
    const live = await bootBottle({gameId, seats}, {query: 'coverage=1', seat: seats.findIndex((s) => s.id === yourPlayerId), layout: 'synthetic'});
    await live.advance(4_000);
    let seed = 7;
    const others = async (): Promise<void> => {
      for (const other of seats.filter((s) => s.id !== yourPlayerId)) {
        if (bottleServer().seatTruth(other.id).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(other.id, seed++);
          await live.clock.drain();
        }
      }
    };
    const start = live.pageModules.consoleStartState.consoleStartState;
    const trail: Array<string> = [];
    let bought = 0;
    const freeTurn = (): boolean => bottleServer().seatPlayed(yourPlayerId).length > 0 && bottleServer().seatTruth(yourPlayerId).waitingFor === 'or';
    for (let i = 0; i < 60 && !freeTurn(); i++) {
      await others();
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const step = start.stepIds[start.stepIdx];
      const opening = start.stepIds.length > 0 && start.stepIdx < start.stepIds.length;
      let key: BottleKey = 'Enter';
      if (opening && step === 'corp') {
        key = start.corp !== undefined ? 'Period' : 'Enter';
      } else if (opening && step === 'projects') {
        key = bought < 1 && /^(Select|Choose|Pick)$/.test(a) ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight';
        bought += key === 'Enter' ? 1 : 0;
      } else if (opening) {
        key = /^(Select|Choose|Pick)$/.test(a) ? 'Enter' : offered.some((o) => o.key === 'Period') ? 'Period' : /Deselect/.test(a) ? 'ArrowRight' : 'Enter';
      } else if (a === '') {
        key = 'ArrowRight';
      }
      const view = live.view();
      const now = `${view?.thisPlayer.tableau.map((card) => card.name).join('+')} ${view?.thisPlayer.megacredits} M€ asks ${view?.waitingFor?.type ?? 'nothing'}`;
      if (!opening && trail[trail.length - 1] !== now) {
        trail.push(now);
      }
      await live.press(key);
      await live.advance(900);
    }
    expect(bottleServer().seatPlayed(yourPlayerId).slice(0, 2), 'the premise: the lineage is deployed').to.deep.equal(['Ecoline', 'Sagitta Frontier Services']);
    expect(trail, 'the premise: +31 and −42 in one answer, and the next question before the 4').to.include('Ecoline+Sagitta Frontier Services 25 M€ asks card');
    expect(live.lines().filter((line) => line.includes('[story] untold'))).to.deep.equal([]);
  });
});
