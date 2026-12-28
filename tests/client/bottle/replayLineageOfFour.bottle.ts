/*
 * A LINEAGE OF FOUR, AND THE FIRST ACTION OF ITS OLDEST (the campaign pilot, 2026-12-28 — missions 4 to 6 of three campaigns out of twelve).
 *
 * The shelf shows two strips under the top card of a family. The oldest of four corporations lay under the cap, with no face anywhere, and its first
 * action calls it to the seat FROM the shelf: the start waited for that face to the end of its bound, and the corporation stood in its seat out of nowhere.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {campaignNewGameConfig} from '../../testing/campaignTable';

describe('replay · the first action of a corporation under three others', function() {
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

  it('Tharsis Republic, the oldest of four: it rises from its own strip', async () => {
    const config = campaignNewGameConfig({
      expansions: {
        corpera: true, promo: false, venus: false, colonies: false, prelude: true, prelude2: false, turmoil: false, community: false, ares: false,
        moon: false, pathfinders: false, ceo: false, starwars: false, underworld: false, deltaProject: false,
      },
      customCorporationsList: ['Inventrix', 'Vitor', 'Valley Trust', 'Saturn Systems'],
    });
    const created = await bottleServer().request('POST', '/api/campaign/create', JSON.stringify({key: 'bottle-lineage-of-four', name: 'Alice', config, options: {missionCount: 5, rewardMode: 'classic'}}));
    expect(created.status, `the campaign is created (${created.body.slice(0, 200)})`).to.equal(200);
    const id = String((JSON.parse(created.body) as {id: string}).id);
    await bottleServer().request('POST', `/api/campaign/launch?id=${id}&name=Alice`);
    const committed = await bottleServer().request('POST', '/api/campaign/dev?name=admin', JSON.stringify({
      campaignId: id, placements: [0, 1], lineages: {0: ['Tharsis Republic', 'Ecoline', 'ThorGate', 'PhoboLog'], 1: ['Helion']}, carryover: {},
    }));
    expect(committed.status, `the first mission is committed by the dev door (${committed.body.slice(0, 200)})`).to.equal(200);
    const launched = await bottleServer().request('POST', `/api/campaign/launch?id=${id}&name=Alice`);
    expect(launched.status, `the second mission is launched (${launched.body.slice(0, 200)})`).to.equal(200);
    const {gameId, yourPlayerId: viewer} = JSON.parse(launched.body) as {gameId: string, yourPlayerId: string};
    const seats = bottleServer().tableOfGame(gameId)?.seats ?? [];
    const live = await bootBottle({gameId, seats}, {seat: seats.findIndex((s) => s.id === viewer)});
    await live.advance(4_000);
    let seed = 7;
    const start = live.pageModules.consoleStartState.consoleStartState;
    const freeTurn = (): boolean => bottleServer().seatPlayed(viewer).length > 0 && bottleServer().seatTruth(viewer).waitingFor === 'or';
    const startStands = (): boolean => doc().querySelector('.con-start__frame') !== null;
    const trail: Array<string> = [];
    let shelf = '';
    for (let i = 0; i < 260 && !(freeTurn() && !startStands()); i++) {
      for (const other of seats.filter((s) => s.id !== viewer)) {
        if (bottleServer().seatTruth(other.id).waitingFor !== undefined) {
          await bottleServer().seatAnswersRandomly(other.id, seed++);
          await live.clock.drain();
        }
      }
      const offered = live.offered();
      const a = offered.find((o) => o.key === 'Enter')?.label ?? '';
      const step = start.stepIds.length > 0 && start.stepIdx < start.stepIds.length ? start.stepIds[start.stepIdx] : undefined;
      const next: BottleKey = offered.some((o) => o.key === 'Period') ? 'Period' : 'ArrowRight';
      const key: BottleKey = step === 'projects' ? next :
        step !== undefined ? (/^(Select|Choose|Pick)$/.test(a) && !(step === 'corp' && start.corp !== undefined) ? 'Enter' : next) :
          (offered.some((o) => o.key === 'Enter') ? 'Enter' : next);
      trail.push(`${key} «${live.bar().slice(0, 48)}»`);
      if (bottleServer().seatPlayed(viewer).length >= 4) {
        shelf = [...doc().querySelectorAll('.con-start__played [data-splayed-fam="corporation"] [data-played-key]')].map((el) => el.getAttribute('data-played-key')).join(',') || shelf;
      }
      await live.press(key);
      await live.advance(900);
    }
    const said = `the shelf ${shelf} — the last presses: ${trail.slice(-12).join(' ¦ ')}`;
    expect(bottleServer().seatPlayed(viewer), `the premise: four corporations — ${said}`).to.include.members(['Tharsis Republic', 'Ecoline', 'ThorGate', 'PhoboLog']);
    expect(freeTurn() && !startStands(), `the start handed the screen over — ${said}`).to.equal(true);
    expect(live.lines().filter((line) => /start:emerge-face|start-emerge/.test(line)).map((line) => line.slice(0, 260)), said).to.deep.equal([]);
  });
});
