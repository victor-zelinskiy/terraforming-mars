/*
 * THE MERGE TAKES ITS FEE, ASKS FOR THE PROJECTS, AND ONLY THEN PAYS WHAT THE CARD WOKE (#414 — the browser's games 271021, 279005 and 351013).
 *
 * A campaign's second mission: Splice is merged into the lineage. The press gives its 44 M€ and takes the merge's 42 in one answer, the next
 * question is the bill of the bought projects, and the 4 M€ Splice's own tag wakes come after it. Nothing of them is untold before it was paid.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {campaignNewGameConfig} from '../../testing/campaignTable';

describe('replay · a merge owes the table\'s answer behind its fee and the next question (#414)', function() {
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

  it('Splice merged into Ecoline, two projects bought: the 4 M€ are told when they are paid, and no line is said before', async () => {
    const post = async (path: string, body?: object): Promise<Record<string, unknown>> => {
      const answer = await bottleServer().request('POST', path, body === undefined ? undefined : JSON.stringify(body));
      expect(answer.status, `${path}: ${answer.body.slice(0, 200)}`).to.equal(200);
      return JSON.parse(answer.body) as Record<string, unknown>;
    };
    const config = campaignNewGameConfig({
      expansions: {
        corpera: true, promo: true, venus: true, colonies: false, prelude: false, prelude2: false, turmoil: false, community: false, ares: false,
        moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
      },
      customCorporationsList: ['Inventrix', 'Splice', 'Mining Guild', 'Thorgate'],
    });
    const {id} = await post('/api/campaign/create', {key: 'bottle-merge-owes', name: 'Alice', config, options: {missionCount: 3, rewardMode: 'tenders'}});
    await post('/api/campaign/dev?name=admin', {campaignId: id, placements: [0, 1], lineages: {0: ['Ecoline'], 1: ['Ecoline']}});
    const {gameId} = await post(`/api/campaign/launch?id=${String(id)}&name=Alice`) as {gameId: string};
    const seats = bottleServer().tableOfGame(gameId)?.seats ?? [];
    // (The viewer is whoever was dealt Splice.)
    const dealtTo = async (seat: string): Promise<ReadonlyArray<string>> => JSON.parse((await bottleServer().request('GET', `/api/player?id=${seat}`)).body).dealtCorporationCards.map((card: {name: string}) => card.name);
    let yourPlayerId = '';
    for (const seat of seats) {
      yourPlayerId = (await dealtTo(seat.id)).includes('Splice') ? seat.id : yourPlayerId;
    }
    expect(yourPlayerId, 'the premise: Splice is dealt to somebody').to.not.equal('');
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
    let moved = false;
    const freeTurn = (): boolean => bottleServer().seatPlayed(yourPlayerId).length > 0 && bottleServer().seatTruth(yourPlayerId).waitingFor === 'or';
    for (let i = 0; i < 60 && !freeTurn(); i++) {
      await others();
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const step = start.stepIds[start.stepIdx];
      const opening = start.stepIds.length > 0 && start.stepIdx < start.stepIds.length;
      let key: BottleKey = 'Enter';
      if (opening && step === 'corp') {
        // (The cursor stands on the first of the two dealt; a taken one that is not Splice is given back and the other taken.)
        key = start.corp === 'Splice' ? 'Period' : start.corp !== undefined && !moved ? 'ArrowRight' : 'Enter';
        moved = key === 'ArrowRight';
      } else if (opening && /^(Select|Choose|Pick)$/.test(a) && bought < 2) {
        bought++;
      } else if (opening) {
        key = offered.some((o) => o.key === 'Period') ? 'Period' : /Select|Deselect/.test(a) ? 'ArrowRight' : 'Enter';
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
    expect(bottleServer().seatPlayed(yourPlayerId), 'the premise: Splice is merged into the lineage').to.include.members(['Ecoline', 'Splice']);
    expect(trail, 'the premise: +44 and −42 in one answer, and the projects\' bill asked behind it').to.include('Ecoline+Splice 38 M€ asks option');
    expect(live.lines().filter((line) => line.includes('[story] untold'))).to.deep.equal([]);
  });
});
