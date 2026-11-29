import {expect} from 'chai';
import {
  collectWaitNodes, declareWait, registerWaitRecovery, registerWaitSource, resetWaitGraph, tickWaitGraph, waitGraphArming, waitGraphCures, waitGraphDigest,
  waitGraphSnapshot, waitGraphStats,
} from '@/client/console/waitGraph/waitGraph';
import {WAIT_GRAPH_CONFIRM_TICKS, WaitWorld} from '@/client/console/waitGraph/waitGraphModel';

/*
 * THE WAIT GRAPH's registry: sources and declarations make ONE snapshot per tick, a node with no `since` is stamped on
 * its first sighting, a confirmed finding is logged ONCE (the shadow — Э2 acts on nothing), and a declaration's handle
 * never touches a newer run of the same id.
 */
describe('waitGraph registry', () => {
  const warns: Array<string> = [];
  const original = console.warn;
  beforeEach(() => {
    resetWaitGraph();
    warns.splice(0);
    console.warn = (...args: Array<unknown>) => warns.push(args.map(String).join(' '));
  });
  afterEach(() => {
    console.warn = original;
    resetWaitGraph();
  });
  const world = (now: number): WaitWorld => ({now, accepting: true, requestInFlight: false, serverOwes: false});

  it('a source node with no since is stamped at its first sighting and keeps that stamp; it is forgotten when gone', () => {
    let present = true;
    registerWaitSource('t', () => (present ? [{id: 'hold:x', family: 'hold', owner: 't', targets: [{kind: 'motion', what: 'm'}], boundMs: 1_000}] : []));
    expect(collectWaitNodes(100)[0].since).eq(100);
    expect(collectWaitNodes(900)[0].since, 'the same wait — the first sighting stands').eq(100);
    present = false;
    expect(collectWaitNodes(1_000)).to.deep.eq([]);
    present = true;
    expect(collectWaitNodes(2_000)[0].since, 'a NEW wait after the gap').eq(2_000);
  });

  it('the field lock: a cycle across two sources is logged ONCE, on its confirming tick, with its members and the yielding one', () => {
    registerWaitSource('shell', () => [
      {id: 'conclusion:parliament', family: 'conclusion', owner: 'shell', targets: [{kind: 'node', id: 'question:chairmanQuest#509'}]},
      {id: 'question:chairmanQuest#509', family: 'question', owner: 'shell', targets: [{kind: 'node', id: 'announce:task#509'}]},
    ]);
    registerWaitSource('gate', () => [
      {id: 'announce:task#509', family: 'announce', owner: 'mandatoryGate', targets: [{kind: 'node', id: 'conclusion:parliament'}], detail: 'plate hidden'},
    ]);
    for (let t = 0; t < WAIT_GRAPH_CONFIRM_TICKS + 3; t++) {
      tickWaitGraph(world(1_000 * (t + 1)));
    }
    const lines = warns.filter((w) => w.startsWith('[wait-graph] cycle'));
    expect(lines).to.have.length(1);
    expect(lines[0]).to.contain('announce:task#509 (mandatoryGate: plate hidden)');
    expect(lines[0]).to.contain('yields: announce:task#509');
    expect(waitGraphStats.confirmed.cycle).eq(1);
    expect(waitGraphSnapshot().nodes).to.have.length(3);
    expect(waitGraphDigest()).to.contain('conclusion:parliament→question:chairmanQuest#509');
  });

  it('a declared wait ends by its own handle; a NEWER declaration of the same id is another run — the old handle cannot end it', () => {
    const first = declareWait({id: 'flow:rally', family: 'flow', owner: 'rally', targets: [{kind: 'motion', what: 'cubes'}], boundMs: 9_000}, 100);
    const second = declareWait({id: 'flow:rally', family: 'flow', owner: 'rally', targets: [{kind: 'motion', what: 'cubes'}], boundMs: 9_000}, 200);
    first.end();
    first.update({detail: 'stale'});
    expect(collectWaitNodes(300).map((n) => `${n.id}@${n.since}:${n.detail ?? ''}`)).to.deep.eq(['flow:rally@200:']);
    second.end();
    expect(collectWaitNodes(400)).to.deep.eq([]);
  });

  it('Э3 — a confirmed cycle is broken at its YIELDING member through that member\'s own door, once; a door with nothing to do hands the turn up the rank', () => {
    const calls: Array<string> = [];
    registerWaitRecovery('plate-door', () => {
      calls.push('plate');
      return '';
    });
    registerWaitRecovery('conclusion-door', (node) => {
      calls.push(node.id);
      return 'opened the question in place';
    });
    registerWaitSource('t', () => [
      {id: 'conclusion:parliament', family: 'conclusion', owner: 'shell', targets: [{kind: 'node', id: 'question:q#1'}], recovery: 'conclusion-door'},
      {id: 'question:q#1', family: 'question', owner: 'server', targets: [{kind: 'node', id: 'announce:q#1'}]},
      {id: 'announce:q#1', family: 'announce', owner: 'gate', targets: [{kind: 'node', id: 'conclusion:parliament'}], recovery: 'plate-door'},
    ]);
    for (let t = 0; t < WAIT_GRAPH_CONFIRM_TICKS + 2; t++) {
      tickWaitGraph(world(1_000 * (t + 1)));
    }
    expect(calls, 'the plate yields first; it had nothing to do — the conclusion\'s door took the turn').to.deep.eq(['plate', 'conclusion:parliament']);
    expect(waitGraphCures.map((c) => `${c.member}:${c.door}`)).to.deep.eq(['conclusion:parliament:conclusion-door']);
    expect(warns.some((w) => w.startsWith('[wait-graph] cure cycle at conclusion:parliament through «conclusion-door» — opened the question in place'))).eq(true);
  });

  it('Э3 — an unarmed class is only a shadow: the finding is logged, no door is called', () => {
    let called = 0;
    registerWaitRecovery('d', () => {
      called++;
      return 'did';
    });
    waitGraphArming.armed = new Set();
    registerWaitSource('t', () => [
      {id: 'a', family: 'flow', owner: 't', targets: [{kind: 'node', id: 'b'}], recovery: 'd'},
      {id: 'b', family: 'flow', owner: 't', targets: [{kind: 'node', id: 'a'}], recovery: 'd'},
    ]);
    for (let t = 0; t < WAIT_GRAPH_CONFIRM_TICKS + 1; t++) {
      tickWaitGraph(world(1_000 * (t + 1)));
    }
    expect(called).eq(0);
    expect(warns.some((w) => w.startsWith('[wait-graph] cycle'))).eq(true);
  });

  it('a DEAD END (armed by default) is cured through the node\'s own door; a dead end with no door is a worklist row', () => {
    const calls: Array<string> = [];
    registerWaitRecovery('question-open', (node) => {
      calls.push(node.id);
      return 'reopened the «projectCard» question in «hand»';
    });
    registerWaitSource('t', () => [
      {id: 'question:projectCard#7', family: 'question', owner: 'server', targets: [{kind: 'player', what: 'answer the question'}], recovery: 'question-open'},
      {id: 'surface:start', family: 'surface', owner: 'workspace:start', targets: [{kind: 'player', what: 'the player browses'}]},
    ]);
    const deaf = (now: number): WaitWorld => ({now, accepting: false, requestInFlight: false, serverOwes: false});
    for (let t = 0; t < WAIT_GRAPH_CONFIRM_TICKS + 2; t++) {
      tickWaitGraph(deaf(1_000 * (t + 1)));
    }
    expect(calls, 'the door called once, on the confirming tick').to.deep.eq(['question:projectCard#7']);
    expect(warns.some((w) => w === '[wait-graph] cure dead-end at question:projectCard#7 through «question-open» — reopened the «projectCard» question in «hand»')).eq(true);
    expect(warns.some((w) => w === '[wait-graph] cure dead-end — surface:start has no door: a worklist row')).eq(true);
  });

  it('OVERDUE acts only on a plate (its bound is the graph\'s own — inventory A1); an overdue hold is left to its own expire', () => {
    const calls: Array<string> = [];
    registerWaitRecovery('announce-serve', (node) => {
      calls.push(node.id);
      return 'lit the beacon of task#9';
    });
    registerWaitRecovery('hold-expire', (node) => {
      calls.push(node.id);
      return 'expired';
    });
    registerWaitSource('t', () => [
      {id: 'announce:task#9', family: 'announce', owner: 'gate', targets: [{kind: 'motion', what: 'the first presentation'}], boundMs: 15_000, since: 0, recovery: 'announce-serve'},
      {id: 'hold:x', family: 'hold', owner: 'h', targets: [{kind: 'motion', what: 'a flight'}], boundMs: 1_000, since: 0, recovery: 'hold-expire'},
    ]);
    for (let t = 0; t < WAIT_GRAPH_CONFIRM_TICKS + 1; t++) {
      tickWaitGraph(world(20_000 + 1_000 * t));
    }
    expect(calls).to.deep.eq(['announce:task#9']);
  });

  /*
   * THE TIME A PAGE DID NOT PAINT IS BOOKED PER WAIT, TICK BY TICK (stage 1 — a bound on the clock of the thing it
   * bounds). A scene bounded at five seconds, a window behind another for ten of its twelve: it is not overdue — and
   * it is, four painted seconds later. A NEWER run of the same id starts with nothing booked.
   */
  it('a motion\'s bound does not run while the page does not paint — the registry books the unpainted span to every wait that stood through it', () => {
    let since = 1_000;
    registerWaitSource('t', () => [{id: 'flow:scene', family: 'flow', owner: 't', since, targets: [{kind: 'motion', what: 'the beats'}], boundMs: 5_000}]);
    const tick = (now: number, pageStarved: boolean) => tickWaitGraph({...world(now), pageStarved});
    tick(1_000, false);
    tick(2_000, false);
    for (let now = 3_000; now <= 12_000; now += 1_000) {
      tick(now, true);
    }
    expect(waitGraphSnapshot().nodes[0].unpaintedMs, 'ten ticks on a page that did not paint').eq(10_000);
    tick(13_000, false);
    expect(warns.filter((w) => w.includes('overdue')), 'twelve seconds on the wall, two of them painted').to.deep.eq([]);
    for (let now = 14_000; now <= 14_000 + (4 + WAIT_GRAPH_CONFIRM_TICKS) * 1_000; now += 1_000) {
      tick(now, false);
    }
    expect(warns.filter((w) => w.includes('[wait-graph] overdue flow:scene')), 'past five PAINTED seconds it is overdue, once').to.have.length(1);
    // Another run of the same id: nothing of the first one's book is its.
    since = 30_000;
    tick(30_000, false);
    expect(waitGraphSnapshot().nodes[0].unpaintedMs).eq(undefined);
  });

  /*
   * A BOUND HAS ONE BOOK — and it stands only while it is declared (the box's game 3062, `overdue/park:board-beat`
   * «standing 34 s» while the park's own ledger had counted nine). A source whose bound is dropped while the wait is the
   * player's (the park behind a hand, a claim on the wire, a rally whose host is parked) and put back afterwards hands
   * the registry no `since`: the first sighting's stamp survived the unbounded spell, and the bound was charged for half
   * a minute it never stood — the moment it came back, under the player's aim.
   */
  it('a bound charged only for the time it was declared: 26 s with none, then 30 s on it — overdue only past those 30 s', () => {
    let bounded = true;
    registerWaitSource('t', () => [{
      id: 'park:x', family: 'park', owner: 't',
      targets: bounded ? [{kind: 'motion', what: 'the board becomes watchable'}] : [{kind: 'player', what: 'a screen of the player\'s'}],
      ...(bounded ? {boundMs: 30_000} : {}),
    }]);
    let now = 1_000;
    const tick = () => {
      tickWaitGraph(world(now));
      now += 1_000;
    };
    tick();
    tick(); // two seconds bounded, in view
    bounded = false;
    for (let i = 0; i < 26; i++) {
      tick(); // the player's own screen: no bound
    }
    bounded = true;
    for (let i = 0; i < 27; i++) {
      tick(); // back, bounded: 2 + 27 = 29 s on the bound — and a confirm's worth of ticks more than the wall needs
    }
    expect(warns.filter((w) => w.includes('overdue park:x')), 'twenty-nine seconds on its bound, fifty-five on the wall').to.deep.eq([]);
    for (let i = 0; i < 2 + WAIT_GRAPH_CONFIRM_TICKS; i++) {
      tick();
    }
    expect(warns.filter((w) => w.includes('[wait-graph] overdue park:x')), 'past thirty seconds ON ITS BOUND it is overdue, once').to.have.length(1);
  });

  it('…and so for a node with a since of its OWN — `surface:<kind>` stamps its phase, and a reveal taken inside one phase drops the bound without a new phase', () => {
    let bounded = true;
    registerWaitSource('t', () => [{
      id: 'surface:hand', family: 'surface', owner: 't', since: 1_000,
      targets: bounded ? [{kind: 'motion', what: 'the beat'}] : [{kind: 'player', what: 'the reveal takes its own press'}],
      ...(bounded ? {boundMs: 12_000} : {}),
    }]);
    let now = 1_000;
    const tick = () => {
      tickWaitGraph(world(now));
      now += 1_000;
    };
    for (let i = 0; i < 3; i++) {
      tick();
    }
    bounded = false;
    for (let i = 0; i < 20; i++) {
      tick(); // the player takes the reveal over the beat
    }
    bounded = true;
    for (let i = 0; i < 8 + WAIT_GRAPH_CONFIRM_TICKS; i++) {
      tick(); // at the last of these: 33 s on the wall, 20 of them with no bound — 13 on its bound, its first tick past 12
    }
    expect(warns.filter((w) => w.includes('overdue surface:hand')), 'one tick past its twelve seconds: not confirmed yet').to.deep.eq([]);
    for (let i = 0; i < 2; i++) {
      tick();
    }
    expect(warns.filter((w) => w.includes('[wait-graph] overdue surface:hand')), 'past twelve seconds ON ITS BOUND it is overdue, once').to.have.length(1);
  });

  it('the box\'s game 3091: three short spells off the bound add up to nothing — thirty seconds ON the bound, in three pieces, and only then', () => {
    let bounded = true;
    registerWaitSource('t', () => [{
      id: 'park:x', family: 'park', owner: 't',
      targets: bounded ? [{kind: 'motion', what: 'the board becomes watchable'}] : [{kind: 'player', what: 'the hand'}],
      ...(bounded ? {boundMs: 30_000} : {}),
    }]);
    let now = 1_000;
    const run = (seconds: number, b: boolean) => {
      bounded = b;
      for (let i = 0; i < seconds; i++) {
        tickWaitGraph(world(now));
        now += 1_000;
      }
    };
    run(10, true);
    run(15, false);
    run(8, true);
    run(7, false);
    run(6, false);
    run(10, true); // 10 + 8 + 10 = 28 s on the bound; 56 on the wall
    expect(warns.filter((w) => w.includes('overdue park:x'))).to.deep.eq([]);
    run(3 + WAIT_GRAPH_CONFIRM_TICKS, true);
    expect(warns.filter((w) => w.includes('[wait-graph] overdue park:x')), 'past thirty seconds ON the bound').to.have.length(1);
  });

  it('a since that FOLLOWS its owner\'s clock (an owed age that stands still while the story waits) is never booked twice', () => {
    // The ledger's story: its owed age does not run while it waits on the player, so its `since` (now − owed age) moves
    // forward through the spell — a new run each tick — and the registry books nothing for it.
    let bounded = true;
    let owed = 0;
    let now = 1_000;
    registerWaitSource('t', () => [{
      id: 'story:x', family: 'story', owner: 't', since: now - owed,
      targets: bounded ? [{kind: 'motion', what: 'm'}] : [{kind: 'player', what: 'p'}],
      ...(bounded ? {boundMs: 30_000} : {}),
    }]);
    const run = (seconds: number, b: boolean) => {
      bounded = b;
      for (let i = 0; i < seconds; i++) {
        tickWaitGraph(world(now));
        now += 1_000;
        if (b) {
          owed += 1_000;
        }
      }
    };
    run(5, true);
    run(20, false);
    run(25 + WAIT_GRAPH_CONFIRM_TICKS + 1, true);
    expect(warns.filter((w) => w.includes('[wait-graph] overdue story:x')), 'thirty owed seconds: overdue, once — not later, not twice').to.have.length(1);
  });

  it('a source that throws is named and skipped — the graph never dies with it', () => {
    registerWaitSource('bad', () => {
      throw new Error('boom');
    });
    registerWaitSource('good', () => [{id: 'hold:y', family: 'hold', owner: 'g', targets: [{kind: 'motion', what: 'm'}], boundMs: 5_000}]);
    expect(collectWaitNodes(10).map((n) => n.id)).to.deep.eq(['hold:y']);
    expect(waitGraphStats.sourceErrors).eq(1);
    expect(warns.some((w) => w.includes('source «bad» threw'))).eq(true);
  });
});
