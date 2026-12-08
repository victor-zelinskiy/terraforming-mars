/*
 * THE CAMPAIGN's LINEAGE IN AN OLD SPELLING, WALKED (#366 — the visual tour's second mission, stranded on three of
 * three display profiles).
 *
 * The engine resolves the old spelling of a renamed card (`common/cards/CardRenames.ts` — «Thorgate» for «ThorGate»),
 * the client has no rename table. A lineage written «Thorgate» through the dev door deployed «ThorGate» on the server,
 * and the start's merge queue — «is this lineage corporation on the table yet?», by name — never found it: the purchase
 * window stood open for the rest of the opening, the hand (the carried cards with it) was withheld as «bought» cards,
 * and the start served nothing over the action menu. The cure is the server's (`server/campaign/campaignCardNames.ts`:
 * the dev door writes the cards' own names, a stored campaign is read so, `campaignLineageOf` answers so); this walks
 * the tour's own state to the free turn and asks the start to have handed the screen over.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {campaignNewGameConfig} from '../../testing/campaignTable';
import {TENDER_IDS} from '../../../src/common/campaign/tenders';

describe('replay · a campaign lineage written in an old spelling (#366)', function() {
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
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;

  it('the second mission\'s opening, the viewer buying nothing: the start hands the screen to the free turn', async () => {
    // ── THE TOUR's STATE: a «Тендеры» campaign that plays preludes, its first mission committed by the dev door with a
    //    lineage of three — «Thorgate» in its old spelling — two projects carried, three tenders held.
    const config = campaignNewGameConfig({
      expansions: {
        corpera: true, promo: false, venus: false, colonies: false, prelude: true, prelude2: false, turmoil: false, community: false, ares: false,
        moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
      },
      customCorporationsList: ['Tharsis Republic', 'Inventrix', 'Vitor', 'Valley Trust'],
    });
    const created = await bottleServer().request('POST', '/api/campaign/create', JSON.stringify({key: 'bottle-lineage-old-spelling', name: 'Alice', config, options: {missionCount: 3, rewardMode: 'tenders'}}));
    expect(created.status, `the campaign is created (${created.body.slice(0, 200)})`).to.equal(200);
    const id = String((JSON.parse(created.body) as {id: string}).id);
    const first = await bottleServer().request('POST', `/api/campaign/launch?id=${id}&name=Alice`);
    expect(first.status, `the first mission is launched (${first.body.slice(0, 200)})`).to.equal(200);
    const committed = await bottleServer().request('POST', '/api/campaign/dev?name=admin', JSON.stringify({
      campaignId: id, placements: [0, 1],
      lineages: {0: ['Ecoline', 'Thorgate', 'PhoboLog'], 1: ['Helion']},
      carryover: {0: ['Asteroid Mining', 'Solar Wind Power']},
      tenders: {0: [TENDER_IDS[0], TENDER_IDS[1], TENDER_IDS[2]]},
    }));
    expect(committed.status, `the first mission is committed by the dev door (${committed.body.slice(0, 200)})`).to.equal(200);
    const launched = await bottleServer().request('POST', `/api/campaign/launch?id=${id}&name=Alice`);
    expect(launched.status, `the second mission is launched (${launched.body.slice(0, 200)})`).to.equal(200);
    const {gameId, yourPlayerId: viewer} = JSON.parse(launched.body) as {gameId: string, yourPlayerId: string};
    const seats = bottleServer().tableOfGame(gameId)?.seats ?? [];
    const live = await bootBottle({gameId, seats}, {seat: seats.findIndex((s) => s.id === viewer)});
    await live.advance(4_000);
    let seed = 7;
    const others = async (): Promise<void> => {
      for (const other of seats.filter((s) => s.id !== viewer)) {
        if (bottleServer().seatTruth(other.id).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(other.id, seed++);
          await live.clock.drain();
        }
      }
    };

    // ── THE OPENING by the player's keys: a card taken at every step but the purchase (RT past it), the launch, then
    //    every beat of the deployment answered with A — its questions, the draws its cards reveal, the corporations'
    //    first actions — for as long as the start stands, until it has handed the screen to the free turn.
    const start = live.pageModules.consoleStartState.consoleStartState;
    const freeTurn = (): boolean => bottleServer().seatPlayed(viewer).length > 0 && bottleServer().seatTruth(viewer).waitingFor === 'or';
    const startStands = (): boolean => doc().querySelector('.con-start__frame') !== null;
    const trail: Array<string> = [];
    for (let i = 0; i < 260 && !(freeTurn() && !startStands()); i++) {
      await others();
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const step = start.stepIds.length > 0 && start.stepIdx < start.stepIds.length ? start.stepIds[start.stepIdx] : undefined;
      const next: BottleKey = offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight';
      const key: BottleKey = step === 'projects' ? next :
        step !== undefined ? (/^(Select|Choose|Pick)$/.test(a) && !(step === 'corp' && start.corp !== undefined) ? 'Enter' : next) :
          (offered.some((o) => o.key === 'Enter') ? 'Enter' : next);
      trail.push(`${key} «${live.bar().slice(0, 48)}»`);
      await live.press(key);
      await live.advance(900);
    }
    expect(freeTurn(), `the mission is founded and the first move asked (bar «${live.bar()}»)`).to.equal(true);
    expect(bottleServer().seatPlayed(viewer), 'the lineage deployed whole, by the cards\' own names').to.include.members(['Ecoline', 'ThorGate', 'PhoboLog']);

    // ── THE HAND-OVER: the start has let the screen go to the free turn.
    expect(doc().querySelector('.con-start__frame'), `the start has handed the screen over (blockers: ${JSON.stringify(
      ((globalThis as unknown as {window: Record<string, unknown>}).window.__conStartDiag as (() => {settleBlockers?: unknown}) | undefined)?.().settleBlockers)}; the last presses: ${trail.slice(-6).join(' · ')})`).to.equal(null);
    expect(live.lines().filter((line) => line.includes('[invariant] campaign-lineage')), 'every lineage name is a card the page knows').to.deep.equal([]);
  });
});
