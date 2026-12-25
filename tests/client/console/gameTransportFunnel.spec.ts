import {expect} from 'chai';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {dumpFlowTree, waitTable} from '@/client/console/kernel/flowScope';
import {
  __resetGameTransportForTesting, __setTransportPresenterForTesting, GATE_MAX_MS, onSubmitSettled, releaseTransportFunnel,
  startGameTransport, stopGameTransport, submitBatch, submitInput, SubmitSettle, transportHolds, transportRequestInProgress,
  TransportRoot, transportState,
} from '@/client/console/transport/gameTransport';
import {onPressUnanswered, onPressUnlanded, pressCanBeTaken} from '@/client/console/transport/pressUnwind';
import {SUBMIT_NO_RESPONSE_MS, SUBMIT_PRESENT_MAX_MS} from '@/client/console/transport/submitMachine';
import {ViewModel} from '@/common/models/PlayerModel';
import {UNANSWERABLE_QUESTION, UNANSWERABLE_QUESTION_TEXT} from '@/common/app/AppErrorId';
import {causeOf} from '@/common/diagnostics/cause';

type FakeResponse = {ok: boolean, status: number, statusText?: string, json: () => Promise<unknown>};

async function flush(): Promise<void> {
  for (let i = 0; i < 12; i++) {
    await Promise.resolve();
  }
}

/**
 * THE SUBMIT FUNNEL (architecture v2, lifecycle 4) — one submit is one scope with its machine. The properties below are
 * the field classes of the funnel, stated as what can no longer happen:
 *   · a press the funnel cannot take is a typed refusal in the caller's hand, never a dropped line (inventory R11);
 *   · every submit settles exactly once, whichever way it went — and the funnel reopens with it;
 *   · a gate that never ends, throws, or outlives its bound does not hold the submit — the commit goes on;
 *   · a presentation that hangs outside any gate is abandoned, and can no longer apply a stale view.
 */
describe('the submit funnel', () => {
  let clock: ManualFlowClock;
  let root: TransportRoot & {updates: number, alerts: Array<string>, messages: Array<string>};
  let fetches: Array<{url: string, signal: AbortSignal | undefined, resolve: (response: FakeResponse) => void, reject: (error: unknown) => void}>;
  let realFetch: typeof fetch;
  let warn: typeof console.warn;
  let error: typeof console.error;
  let warned: Array<string>;
  let settles: Array<SubmitSettle>;

  beforeEach(() => {
    __resetGameTransportForTesting();
    clock = createManualClock(0);
    setFlowClock(clock);
    warned = [];
    warn = console.warn;
    error = console.error;
    console.warn = (...args: Array<unknown>) => {
      warned.push(String(args[0]));
    };
    console.error = () => {};
    fetches = [];
    realFetch = globalThis.fetch;
    globalThis.fetch = ((url: string, init?: {signal?: AbortSignal}) => new Promise<FakeResponse>((resolve, reject) => {
      fetches.push({url, signal: init?.signal, resolve, reject});
    })) as unknown as typeof fetch;
    root = {
      // No `game` on the view: the poll chain has nothing to compare against and stays down — the funnel alone runs.
      playerView: {id: 'p-viewer', runId: 'run-1', waitingFor: undefined} as unknown as ViewModel,
      playerkey: 0,
      playersWaitingFor: [],
      isServerSideRequestInProgress: false,
      updates: 0,
      alerts: [],
      messages: [],
      updatePlayer() {
        this.updates++;
      },
      showAlert(title: string, message?: string) {
        this.alerts.push(title);
        this.messages.push(message ?? '');
      },
    };
    startGameTransport(root);
    settles = [];
    onSubmitSettled((settle) => settles.push(settle));
    // The gate pipeline needs a whole game on screen; the funnel around it does not.
    __setTransportPresenterForTesting(async () => 'applied');
  });

  afterEach(() => {
    __resetGameTransportForTesting();
    setFlowClock(undefined);
    globalThis.fetch = realFetch;
    console.warn = warn;
    console.error = error;
  });

  const ok = (view: unknown = {id: 'p-viewer'}): FakeResponse => ({ok: true, status: 200, json: () => Promise.resolve(view)});

  it('a press gets a TICKET, and the funnel is busy exactly while its submit lives', async () => {
    expect(transportRequestInProgress()).to.eq(false);
    const ticket = submitInput({type: 'option'});
    expect(ticket.accepted).to.eq(true);
    expect(ticket.id).to.match(/^submit#\d+$/);
    expect(transportRequestInProgress()).to.eq(true);
    expect(root.isServerSideRequestInProgress).to.eq(true);
    expect(transportState.phase).to.eq('sending');
    expect(fetches.length).to.eq(1);
    expect(dumpFlowTree().some((line) => line.includes(ticket.id) && line.includes('sending'))).to.eq(true);

    fetches[0].resolve(ok());
    const settle = await ticket.settled;
    expect(settle).to.deep.eq({id: ticket.id, status: 'applied'});
    expect(transportRequestInProgress()).to.eq(false);
    expect(root.isServerSideRequestInProgress).to.eq(false);
    expect(transportState.phase).to.eq('idle');
    expect(settles).to.deep.eq([settle]);
    expect(dumpFlowTree().some((line) => line.includes('submit#')), 'the submit\'s scope is gone').to.eq(false);
    // What still stands on the clock is the SESSION's and the TRANSPORT's own (the presentation ledger's heartbeat over
    // the transport's truth witness, the poll's next look — owned ticks of the kernel since the coverage round), never
    // a bound of the submit.
    expect(waitTable().filter((row) => /^(submit|gate)[:#]/.test(row.owner) || row.ownerKind === 'submit' || row.ownerKind === 'gate').map((row) => row.what),
      'no bound outlives the submit').to.deep.eq([]);
  });

  it('a press the funnel cannot take is REFUSED IN THE CALLER\'S HAND — never dropped (inventory R11)', async () => {
    const first = submitInput({type: 'option'});
    const second = submitBatch([{type: 'option'}]);
    expect(second.accepted).to.eq(false);
    expect(second.reason).to.eq('busy');
    expect(await second.settled).to.deep.eq({id: '', status: 'rejected'});
    expect(fetches.length, 'nothing was sent for it').to.eq(1);
    expect(transportState.refusedWhileBusy).to.eq(1);
    expect(warned.filter((line) => line.startsWith('[transport] submit refused')).length).to.eq(1);
    // …and the refusal settles nothing on the broadcast: the standing submit is somebody else's.
    expect(settles).to.deep.eq([]);
    fetches[0].resolve(ok());
    await first.settled;
    expect(submitInput({type: 'option'}).accepted, 'the funnel reopened').to.eq(true);
  });

  it('the answer is handed to the presentation, then the submit is applied', async () => {
    const seen: Array<unknown> = [];
    __setTransportPresenterForTesting(async (view) => {
      seen.push(view);
      expect(transportState.phase).to.eq('presenting');
      expect(transportState.responseArrived).to.eq(true);
      return 'applied';
    });
    const ticket = submitInput({type: 'option'});
    fetches[0].resolve(ok({id: 'p-viewer', marker: 7}));
    expect((await ticket.settled).status).to.eq('applied');
    expect(seen).to.deep.eq([{id: 'p-viewer', marker: 7}]);
  });

  it('the staged MarsBot pipeline takes the commit: the submit settles `staged`', async () => {
    __setTransportPresenterForTesting(async () => 'staged');
    const ticket = submitInput({type: 'option'});
    fetches[0].resolve(ok());
    expect((await ticket.settled).status).to.eq('staged');
  });

  it('a server refusal: said, settled `refused`, the funnel reopens', async () => {
    const ticket = submitInput({type: 'option'});
    fetches[0].resolve({ok: false, status: 400, json: () => Promise.resolve({id: 'x', message: 'Not your turn'})});
    expect((await ticket.settled).status).to.eq('refused');
    expect(root.alerts).to.deep.eq(['Error with input']);
    expect(transportRequestInProgress()).to.eq(false);
  });

  it('AN ANSWER THAT THROWS BEFORE ITS COMMIT LEAVES NO HOLD UP — every one of them, whichever was kept for the commit', async () => {
    // (The gates that KEEP their hold to the commit are the ones a throw between the two stranded: the board's binder stayed
    // unmounted under a conversion that was over, and the next placement had no grid.)
    for (const hold of Object.keys(transportHolds) as Array<keyof typeof transportHolds>) {
      __setTransportPresenterForTesting(async (_view, gateOf) => {
        await gateOf(hold, () => undefined, {keep: true});
        expect(transportHolds[hold], `${hold} stands between its gate and the commit`).to.eq(true);
        throw new Error('the presenter threw while applying it');
      });
      const ticket = submitInput({type: 'option'});
      fetches[fetches.length - 1].resolve(ok());
      await ticket.settled;
      expect(transportHolds[hold], `${hold} fell with its submit`).to.eq(false);
    }
  });

  it('…and the settle says WHY the server refused — its own error id, `no-id` when it named none, the status when it was no refusal at all', async () => {
    const stale = submitInput({type: 'option'});
    fetches[fetches.length - 1].resolve({ok: false, status: 400, json: () => Promise.resolve({id: '#stale-prompt', message: 'The game moved on'})});
    expect(await stale.settled, 'the question had moved on — the designed recovery, by name').to.deep.include({status: 'refused', why: '#stale-prompt'});
    const unnamed = submitInput({type: 'option'});
    fetches[fetches.length - 1].resolve({ok: false, status: 400, json: () => Promise.resolve({id: undefined, message: 'Not waiting for anything'})});
    expect(await unnamed.settled).to.deep.include({status: 'refused', why: 'no-id'});
    const broken = submitInput({type: 'option'});
    fetches[fetches.length - 1].resolve({ok: false, status: 500, statusText: 'Internal Server Error', json: () => Promise.resolve({})});
    expect(await broken.settled).to.deep.include({status: 'refused', why: 'http-500'});
  });

  it('a refusal of the RULES is filed by the server\'s own words: the page had offered that answer (#484); one with a name is its own recovery', async () => {
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    const refuse = async (body: {id: string | undefined, message: string}): Promise<Array<string>> => {
      const ticket = submitInput({type: 'option'});
      fetches[fetches.length - 1].resolve({ok: false, status: 400, json: () => Promise.resolve(body)});
      await ticket.settled;
      return said.splice(0).filter((line) => line.startsWith('[transport]'));
    };
    try {
      const lines = await refuse({id: undefined, message: 'Cannot spend all floaters to play Stratospheric Birds'});
      expect(lines).to.have.length(1);
      expect(causeOf(lines[0], 'warn')).to.deep.include({tier: 'defect', shape: 'transport/answer-refused'});
      expect(causeOf(lines[0], 'warn')?.cls).to.contain('cannot-spend-all-floaters');
      expect(await refuse({id: '#stale-prompt', message: 'The game moved on'}), 'the question had moved on').to.deep.eq([]);
      expect(await refuse({id: UNANSWERABLE_QUESTION, message: 'nobody can answer it'}), 'the server\'s own defect, filed there').to.deep.eq([]);
    } finally {
      console.warn = warn;
    }
  });

  it('THE SERVER REFUSED TO ASK A QUESTION WITH NO ANSWER: said by a fixed i18n key — never the English line of the server — and the truth is re-fetched', async () => {
    const ticket = submitInput({type: 'option'});
    fetches[0].resolve({ok: false, status: 400, json: () => Promise.resolve({
      id: UNANSWERABLE_QUESTION, message: 'A question nobody can answer was not asked — card «Select a card to discard»: 1 card(s) asked of 0 — phase action, generation 3',
    })});
    expect((await ticket.settled).status).to.eq('refused');
    expect(root.alerts).to.deep.eq(['Error with input']);
    expect(root.messages, 'the key the locale translates (ru/ui.json) — an English interface reads it as it is').to.deep.eq([UNANSWERABLE_QUESTION_TEXT]);
    expect(root.updates, 'what the action did before it failed stays done: the view is re-fetched').to.be.greaterThan(0);
    expect(transportRequestInProgress()).to.eq(false);
    // …any other refusal is said in the server's own words, as ever.
    const other = submitInput({type: 'option'});
    fetches[fetches.length - 1].resolve({ok: false, status: 400, json: () => Promise.resolve({id: undefined, message: 'You cannot overspend heat'})});
    await other.settled;
    expect(root.messages[1]).to.eq('You cannot overspend heat');
  });

  it('a network failure: said, settled `failed`, the funnel reopens — and the truth is fetched again (a lost answer is a move the server made)', async () => {
    const before = root.updates;
    const ticket = submitInput({type: 'option'});
    // (What a browser's fetch rejects with when the request never got an answer.)
    fetches[0].reject(new TypeError('Failed to fetch'));
    expect((await ticket.settled).status).to.eq('failed');
    expect(root.alerts).to.deep.eq(['Error sending input']);
    expect(transportRequestInProgress()).to.eq(false);
    // (The autopilot's weather, `lost-answer`: without the re-fetch the page kept the question the server had moved on
    // from, and the next press was refused STALE_PROMPT — a second error over one lost packet.)
    expect(root.updates, 'the view is re-fetched').to.be.greaterThan(before);
  });

  /*
   * THE SAME CATCH RECEIVES A THROW OF OUR OWN (the audit of what reaches the collector, 2026-11-19): a response that
   * would not parse, a presenter that threw while applying it — told to the player as «cannot contact the server» and
   * filed under the network's noise. It is said as what it is, and the truth is fetched again.
   */
  it('a throw of OUR OWN in the submit\'s chain is not «the network»: said as an unexpected response, the view re-fetched', async () => {
    const before = root.updates;
    const ticket = submitInput({type: 'option'});
    fetches[0].reject(new TypeError('Cannot read properties of undefined (reading \'game\')'));
    expect((await ticket.settled).status).to.eq('failed');
    expect(root.alerts).to.deep.eq(['Error processing response']);
    expect(root.updates, 'what the answer did before it threw may stand half-applied').to.be.greaterThan(before);
    expect(transportRequestInProgress()).to.eq(false);
  });

  it('THE SERVER\'S SILENCE: the request is cancelled at the bound of `sending`, said in so many words, the state re-fetched', async () => {
    const ticket = submitInput({type: 'option'});
    clock.advance(SUBMIT_NO_RESPONSE_MS - 1);
    expect(fetches[0].signal?.aborted).to.eq(false);
    clock.advance(1);
    expect(fetches[0].signal?.aborted, 'the request is cancelled').to.eq(true);
    fetches[0].reject(new Error('aborted'));
    expect((await ticket.settled).status).to.eq('silent');
    expect(root.alerts).to.deep.eq(['The server is not responding']);
    expect(root.updates).to.eq(1);
    expect(warned.some((line) => line.includes('the server did not answer the submit'))).to.eq(true);
  });

  it('a server that ANSWERED is never cut by its silence bound', async () => {
    let finish: (v: 'applied') => void = () => {};
    __setTransportPresenterForTesting(() => new Promise((resolve) => {
      finish = resolve;
    }));
    const ticket = submitInput({type: 'option'});
    fetches[0].resolve(ok());
    await flush();
    clock.advance(SUBMIT_NO_RESPONSE_MS + 10_000);
    expect(fetches[0].signal?.aborted).to.eq(false);
    expect(transportState.phase).to.eq('presenting');
    finish('applied');
    expect((await ticket.settled).status).to.eq('applied');
  });

  describe('a gate is a bounded child of its submit', () => {
    it('raises its hold for exactly its own life', async () => {
      let land: () => void = () => {};
      __setTransportPresenterForTesting(async (_view, gate) => {
        expect(await gate('playedHero', () => new Promise<void>((resolve) => {
          land = resolve;
        }))).to.eq(true);
        return 'applied';
      });
      const ticket = submitInput({type: 'option'});
      fetches[0].resolve(ok());
      await flush();
      expect(transportHolds.playedHero).to.eq(true);
      expect(dumpFlowTree().some((line) => line.includes('gate:playedHero#'))).to.eq(true);
      land();
      expect((await ticket.settled).status).to.eq('applied');
      expect(transportHolds.playedHero).to.eq(false);
    });

    it('a scene that NEVER ENDS: the supervisor\'s release ends the gate and THE COMMIT GOES ON', async () => {
      let applied = false;
      __setTransportPresenterForTesting(async (_view, gate) => {
        const alive = await gate('tradeFleet', () => new Promise<void>(() => {}));
        expect(alive, 'the submit itself still lives').to.eq(true);
        applied = true;
        return 'applied';
      });
      const ticket = submitInput({type: 'option'});
      // A request still on the wire is never cut by the supervisor.
      expect(releaseTransportFunnel()).to.contain('left to the network');
      fetches[0].resolve(ok());
      await flush();
      expect(transportHolds.tradeFleet).to.eq(true);
      expect(releaseTransportFunnel()).to.contain('its gate «tradeFleet» never let go');
      expect((await ticket.settled).status, 'applied by the chain that owns the answer — never a stale re-fetch').to.eq('applied');
      expect(applied).to.eq(true);
      expect(transportHolds.tradeFleet).to.eq(false);
      expect(root.updates, 'no re-fetch was needed').to.eq(0);
      expect(warned.some((line) => line.includes('gate «tradeFleet»') && line.includes('released by the supervisor'))).to.eq(true);
    });

    it('a scene past its own bound is ended by it — the commit goes on', async () => {
      __setTransportPresenterForTesting(async (_view, gate) => {
        await gate('hydroMarker', () => new Promise<void>(() => {}));
        return 'applied';
      });
      const ticket = submitInput({type: 'option'});
      fetches[0].resolve(ok());
      await flush();
      clock.advance(GATE_MAX_MS - 1);
      await flush();
      expect(transportRequestInProgress()).to.eq(true);
      clock.advance(1);
      expect((await ticket.settled).status).to.eq('applied');
      expect(warned.some((line) => line.includes('gate «hydroMarker»') && line.includes('outlived its bound'))).to.eq(true);
    });

    it('a scene that THROWS is contained: said once, the commit goes on (it used to be a «network error» with the view never applied)', async () => {
      __setTransportPresenterForTesting(async (_view, gate) => {
        expect(await gate('patentSale', async () => {
          throw new Error('the terminal tripped');
        })).to.eq(true);
        return 'applied';
      });
      const ticket = submitInput({type: 'option'});
      fetches[0].resolve(ok());
      expect((await ticket.settled).status).to.eq('applied');
      expect(transportHolds.patentSale).to.eq(false);
      expect(root.alerts).to.deep.eq([]);
      expect(warned.filter((line) => line.includes('the task threw')).length).to.eq(1);
    });

    it('`keep` leaves the hold up for the commit to lower (the gates whose flag stands until the view is applied)', async () => {
      __setTransportPresenterForTesting(async (_view, gate) => {
        await gate('conversion', async () => {}, {keep: true});
        expect(transportHolds.conversion).to.eq(true);
        transportHolds.conversion = false;
        return 'applied';
      });
      const ticket = submitInput({type: 'option'});
      fetches[0].resolve(ok());
      expect((await ticket.settled).status).to.eq('applied');
    });
  });

  it('a presentation hung OUTSIDE any gate is abandoned: the funnel reopens, the truth is re-fetched, the late chain applies nothing', async () => {
    let wake: (v: 'applied') => void = () => {};
    __setTransportPresenterForTesting(() => new Promise((resolve) => {
      wake = resolve;
    }));
    const ticket = submitInput({type: 'option'});
    fetches[0].resolve(ok());
    await flush();
    expect(releaseTransportFunnel()).to.contain('its presentation never ended');
    const settle = await ticket.settled;
    expect(settle.status).to.eq('abandoned');
    expect(root.updates).to.eq(1);
    expect(transportRequestInProgress()).to.eq(false);
    // The hung chain wakes at last: nothing changes, nothing settles twice.
    wake('applied');
    await flush();
    expect(settles).to.deep.eq([settle]);
    expect(submitInput({type: 'option'}).accepted).to.eq(true);
  });

  it('…and so is one nobody releases — at the presentation\'s own bound', async () => {
    __setTransportPresenterForTesting(() => new Promise(() => {}));
    const ticket = submitInput({type: 'option'});
    fetches[0].resolve(ok());
    await flush();
    clock.advance(SUBMIT_PRESENT_MAX_MS);
    expect((await ticket.settled).status).to.eq('abandoned');
    expect(Object.values(transportHolds).some((held) => held)).to.eq(false);
  });

  it('a gate reports `false` once its submit is over — the pipeline stops, nothing of the answer is applied', async () => {
    let gateResult: boolean | undefined;
    __setTransportPresenterForTesting(async (_view, gate) => {
      gateResult = await gate('colonyBuild', () => new Promise<void>(() => {}));
      return gateResult ? 'applied' : 'over';
    });
    const ticket = submitInput({type: 'option'});
    fetches[0].resolve(ok());
    await flush();
    stopGameTransport();
    expect((await ticket.settled).status).to.eq('abandoned');
    await flush();
    expect(gateResult).to.eq(false);
    expect(transportHolds.colonyBuild).to.eq(false);
  });

  it('the transport stopping ends a standing submit with it (the game screen left)', async () => {
    const ticket = submitInput({type: 'option'});
    stopGameTransport();
    expect((await ticket.settled).status).to.eq('abandoned');
    expect(transportRequestInProgress()).to.eq(false);
    expect(dumpFlowTree().some((line) => /submit#|transport#/.test(line)), 'the transport\'s scope and its submit are gone').to.eq(false);
    expect(clock.pending()).to.eq(0);
  });

  /*
   * WHAT A SUBMIT ARMED, THROUGH THE TRANSPORT'S OWN CHAIN (issue #255): the ticket, the answer, and the presentation
   * that throws. `pressUnwind.spec` says these words itself; here the transport does. The presentation is a fake one,
   * because the real one needs a whole game on screen: what is real is everything around it.
   */
  describe('the arms of a submit', () => {
    const ran: Array<string> = [];
    const own = onPressUnlanded('funnel-spec:own', () => ran.push('own'), 9_400_010);
    const waits = onPressUnanswered('funnel-spec:waits', () => ran.push('waits'), 9_400_020);
    const earlier = onPressUnlanded('funnel-spec:earlier', () => ran.push('earlier'), 9_400_030);
    beforeEach(() => {
      ran.length = 0;
    });

    /** An earlier press that landed: whatever flow it began still stands. */
    async function anEarlierPressLands(): Promise<void> {
      earlier.raise();
      const ticket = submitInput({type: 'option'});
      fetches[fetches.length - 1].resolve(ok());
      expect((await ticket.settled).status).to.eq('applied');
    }

    for (const side of ['before', 'after'] as const) {
      it(`its presentation throws ${side} the answer is applied: only its own go, and what waits for the answer stays`, async () => {
        await anEarlierPressLands();
        const updates = root.updates;
        __setTransportPresenterForTesting(async (newView) => {
          if (side === 'after') {
            root.playerView = newView;
          }
          throw new Error('the presentation threw');
        });
        own.raise();
        waits.raise();
        const ticket = submitInput({type: 'option'});
        expect(pressCanBeTaken(), 'on its way').to.eq(false);
        fetches[fetches.length - 1].resolve(ok({id: 'p-answered'}));
        expect((await ticket.settled).status).to.eq('failed');
        expect({ran, applied: (root.playerView as {id?: string}).id}).to.deep.eq({ran: ['own'], applied: side === 'after' ? 'p-answered' : 'p-viewer'});
        expect({free: pressCanBeTaken(), refetched: root.updates > updates}, 'the next press is taken, and the truth is fetched again')
          .to.deep.eq({free: true, refetched: true});
      });
    }

    it('it was refused, after an earlier press had landed: its own go, what waited for it too — nothing of the earlier one', async () => {
      await anEarlierPressLands();
      own.raise();
      waits.raise();
      const ticket = submitInput({type: 'option'});
      fetches[fetches.length - 1].resolve({ok: false, status: 503, statusText: 'unavailable', json: () => Promise.resolve({})});
      expect((await ticket.settled).status).to.eq('refused');
      expect(ran).to.deep.eq(['own', 'waits']);
    });

    it('a press made in the task its submit ends is taken, and armed; one made before that is not', async () => {
      let seen: Array<boolean> = [];
      const off = onSubmitSettled(() => {
        seen.push(pressCanBeTaken(), own.mayArm());
      });
      const ticket = submitInput({type: 'option'});
      seen = [pressCanBeTaken(), own.mayArm()];
      fetches[fetches.length - 1].resolve(ok());
      await ticket.settled;
      off();
      expect(seen, 'while it is on its way: no, no — in the task it ends: yes, yes').to.deep.eq([false, false, true, true]);
    });
  });

  it('the batch carries the prompt it was composed for', () => {
    submitBatch([{type: 'option'}], 41);
    expect(fetches[0].url).to.contain('id=p-viewer');
  });

  it('every submit settles exactly once across a run of answers, refusals and failures', async () => {
    const outcomes: Array<string> = [];
    for (const step of ['ok', 'refuse', 'ok', 'fail', 'ok']) {
      const ticket = submitInput({type: 'option'});
      const request = fetches[fetches.length - 1];
      if (step === 'ok') {
        request.resolve(ok());
      } else if (step === 'refuse') {
        request.resolve({ok: false, status: 500, statusText: 'boom', json: () => Promise.resolve({})});
      } else {
        request.reject(new Error('offline'));
      }
      outcomes.push((await ticket.settled).status);
    }
    expect(outcomes).to.deep.eq(['applied', 'refused', 'applied', 'failed', 'applied']);
    expect(settles.map((s) => s.status)).to.deep.eq(outcomes);
    expect(new Set(settles.map((s) => s.id)).size, 'five submits, five identities').to.eq(5);
  });
});
