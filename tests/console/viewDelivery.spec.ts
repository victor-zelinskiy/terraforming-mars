import {expect} from 'chai';
import {
  VIEW_DELIVERY_BOUND_MS, ViewDebt, lookAtViewDebt, noteViewFetch, parkedViewIsAhead, resetViewDelivery, viewDebtHolder, viewFetchOnWire, viewFetchLanded, viewFetchLost, viewOvertaken, whenViewFetchLost,
} from '../../src/client/console/transport/viewDelivery';

/**
 * ASKED IS THE SERVER'S WORD (docs/claude/console/freeze-zero/PLAN.md §4 — `src/client/console/transport/viewDelivery.ts`).
 *
 * The arbiter read «the server asks» off the APPLIED view — so a view that never arrived (a commit that threw, a
 * scene flag that never released, a fetch that never came back) left a healthy screen waiting for «the other seat»
 * while the server waited for this player. The debt between the poll's word and the view is judged here.
 */
describe('viewDelivery — the server asks, the view does not know', () => {
  const debt = (over: Partial<ViewDebt> = {}): ViewDebt => ({since: 1_000, fetching: false, scenes: '', botRun: false, unreachable: false, ...over});

  afterEach(() => resetViewDelivery());

  describe('a view overtaken on its way (#591)', () => {
    const table = (gameAge: number, answersTaken: number, over: object = {}) => ({id: 'p1', runId: 'r', answersTaken, game: {gameAge, undoCount: 0}, ...over});

    it('asked for before the one on screen was shown, and older than it: not shown', () => {
      expect(viewOvertaken(table(10, 4), table(12, 5), 3, 4)).to.eq(true);
      expect(viewOvertaken(table(12, 4), table(12, 5), 3, 4), 'an answer that moves no age is a move all the same').to.eq(true);
    });

    it('as new as the one on screen, or newer: shown', () => {
      expect(viewOvertaken(table(12, 5), table(12, 5), 3, 4)).to.eq(false);
      expect(viewOvertaken(table(13, 5), table(12, 5), 3, 4)).to.eq(false);
    });

    it('asked for NOW and older: the server went back to an earlier save, and the page follows it', () => {
      expect(viewOvertaken(table(10, 4), table(12, 5), 4, 4)).to.eq(false);
    });

    it('another run of the server, a move taken back, another seat, a first view: none of them is a race', () => {
      expect(viewOvertaken(table(1, 0, {runId: 'next'}), table(12, 5), 3, 4)).to.eq(false);
      expect(viewOvertaken(table(10, 4, {game: {gameAge: 10, undoCount: 1}}), table(12, 5), 3, 4)).to.eq(false);
      expect(viewOvertaken(table(1, 0, {id: 'p2'}), table(12, 5), 3, 4)).to.eq(false);
      expect(viewOvertaken(table(1, 0), undefined, 0, 1)).to.eq(false);
    });
  });

  it('no debt: nothing is undelivered, nothing is in flight, nobody is named', () => {
    expect(lookAtViewDebt(debt({since: 0, fetching: true, scenes: 'played-hero', botRun: true}), 5_000))
      .to.deep.eq({undelivered: false, inFlight: '', holder: ''});
    expect(viewDebtHolder(debt({since: 0, fetching: true}))).to.eq('');
  });

  it('a debt NOBODY holds is never in flight — the arbiter\'s grace starts at once', () => {
    expect(lookAtViewDebt(debt(), 1_001)).to.deep.eq({undelivered: true, inFlight: '', holder: 'view:nobody'});
  });

  it('the holder is ONE word, by one precedence: the fetch, then the scenes, then the bot\'s run', () => {
    expect(viewDebtHolder(debt({fetching: true, scenes: 'tile-placement', botRun: true}))).to.eq('fetch');
    expect(viewDebtHolder(debt({scenes: 'tile-placement+played-hero', botRun: true}))).to.eq('scene:tile-placement+played-hero');
    expect(viewDebtHolder(debt({botRun: true, unreachable: true}))).to.eq('bot-run');
    expect(viewDebtHolder(debt({unreachable: true})), 'the last of them: nothing of the page\'s own keeps it').to.eq('network');
    expect(viewDebtHolder(debt())).to.eq('');
  });

  it('a held debt is in flight — by name — only WITHIN its bound; past it the holder is an excuse no longer', () => {
    const held = debt({scenes: 'played-hero'});
    expect(lookAtViewDebt(held, 1_000 + VIEW_DELIVERY_BOUND_MS - 1))
      .to.deep.eq({undelivered: true, inFlight: 'view:scene:played-hero', holder: 'view:scene:played-hero'});
    // …one millisecond later it is a debt the arbiter judges — and the stall's line still names who held it.
    expect(lookAtViewDebt(held, 1_000 + VIEW_DELIVERY_BOUND_MS))
      .to.deep.eq({undelivered: true, inFlight: '', holder: 'view:scene:played-hero'});
  });

  it('every lawful holder ends below the bound (a scene\'s ceiling is 35 s, a fetch\'s timeout 15 s)', () => {
    expect(VIEW_DELIVERY_BOUND_MS).to.be.greaterThan(35_000);
  });

  it('the root\'s fetches are counted — two on the wire, one answered, is still one on the wire; a stray end never goes negative', () => {
    expect(viewFetchOnWire()).to.eq(false);
    noteViewFetch(true);
    noteViewFetch(true);
    noteViewFetch(false);
    expect(viewFetchOnWire()).to.eq(true);
    noteViewFetch(false);
    expect(viewFetchOnWire()).to.eq(false);
    noteViewFetch(false);
    noteViewFetch(true);
    expect(viewFetchOnWire()).to.eq(true);
  });

  it('the network has no bound: it is back when it is back, and no net has anything to cure meanwhile', () => {
    for (const later of [0, VIEW_DELIVERY_BOUND_MS, 20 * VIEW_DELIVERY_BOUND_MS]) {
      expect(lookAtViewDebt(debt({unreachable: true}), 1_000 + later)).to.deep.eq({undelivered: true, inFlight: 'view:network', holder: 'view:network'});
    }
  });

  it('a view that waited behind a scene is shown without the network only while it is ahead of the one on screen', () => {
    const at = (gameAge: number, undoCount = 0, runId = 'r-1') => ({runId, game: {gameAge, undoCount}});
    expect(parkedViewIsAhead(at(12), at(10))).to.eq(true);
    expect([parkedViewIsAhead(at(10), at(10)), parkedViewIsAhead(at(9), at(10)), parkedViewIsAhead(at(12, 1), at(10)), parkedViewIsAhead(at(12, 0, 'r-2'), at(10)),
      parkedViewIsAhead(at(12), undefined)], 'the same, an older one, one across a rollback, another run\'s, and none to compare with').to.deep.eq([false, false, false, false, false]);
  });

  it('a fetch that brought no view says which way, and how many the server refused before it — until one brings it (#581)', () => {
    const heard: Array<string> = [];
    whenViewFetchLost((loss, inARow) => heard.push(`${loss} ${inARow}`));
    try {
      viewFetchLost('no-view');
      viewFetchLost('no-view');
      viewFetchLost('nobody');
      viewFetchLost('no-view');
      viewFetchLanded();
      viewFetchLost('no-view');
    } finally {
      whenViewFetchLost(undefined);
    }
    expect(heard, 'the pause before the next ask grows with the count').to.deep.eq(['no-view 0', 'no-view 1', 'nobody 2', 'no-view 2', 'no-view 0']);
  });
});
