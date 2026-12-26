import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {AbsorberMoves, noteInputAbsorbed, registerInputAbsorber, resetInputAbsorbForTest} from '@/client/console/inputAbsorb';
import {judgeSwallow, notePressGotThrough, resetInputGateLawForTest} from '@/client/console/inputGateLaw';
import {initialLivenessState, observeLiveness} from '@/client/console/consoleLiveness';
import {
  BEAT_EXCUSE_MAX_MS, createFlowSignal, FlowScope, motionUnder, openFlowRoot, resetFlowKernel, signalled, waitTable,
} from '@/client/console/kernel/flowScope';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {leaveConsoleSession} from '@/client/console/session/consoleSession';
import {span, whenPainted} from '@/client/console/session/sessionWaits';
import {flightsInTheAir} from '@/client/console/waitGraph/flightsInTheAir';

/**
 * THE LAW OF THE INPUT GATES (issues #226–#232). A gate swallows presses on purpose, over something that ends by itself —
 * and what that something is, is asked of it AT ITS REGISTRATION (`moves`, required by the type). A press it swallows is
 * judged AT THE SWALLOW, never at the arbiter's once-a-second look: a gate that closes for each press and stands open at
 * every look swallowed them all, and a look never saw it shut.
 *
 * Never its own predicate under another name, and never a hold: a hold's ceiling counts PAINTED time, so at one frame a
 * second a 35 s hold excuses a stuck gate for about eighteen minutes.
 */
describe('the law of the input gates — a swallowed press is judged by what moves under ITS gate', () => {
  let clock: ManualFlowClock;
  let root: FlowScope;

  beforeEach(() => {
    resetInputAbsorbForTest();
    resetInputGateLawForTest();
    resetFlowKernel();
    clock = createManualClock(0);
    setFlowClock(clock);
    root = openFlowRoot('session', 'gate-law');
  });
  afterEach(() => {
    root.end();
    resetInputAbsorbForTest();
    resetInputGateLawForTest();
    resetFlowKernel();
    setFlowClock(undefined);
  });

  const gate = (name: string, moves: AbsorberMoves, shut: () => boolean = () => true) =>
    registerInputAbsorber(name, shut, {moves, scope: 'all'});
  const fly = (scope: FlowScope) => {
    const over = createFlowSignal<void>();
    void scope.wait(signalled('the cards in flight', over, 'motion'), {bound: {ms: 60_000, quiet: 'a test'}});
    return over;
  };

  describe('a gate that names its RUN', () => {
    it('is excused while something of that run moves, and only then', () => {
      const run = root.open('surface', 'the category view');
      gate('flight', {by: 'run', scope: () => run});
      expect(judgeSwallow(['flight']), 'nothing moves').to.eq('still');
      const over = fly(run.open('task', 'the category opens'));
      expect(judgeSwallow(['flight'])).to.eq('moving');
      over.emit();
      expect(judgeSwallow(['flight'])).to.eq('still');
    });

    it('is not excused by anybody else\'s motion — another scene\'s, the session\'s', () => {
      const run = root.open('surface', 'the category view');
      gate('flight', {by: 'run', scope: () => run});
      fly(root.open('surface', 'a token flying elsewhere'));
      fly(root);
      expect(judgeSwallow(['flight'])).to.eq('still');
    });

    it('with no run at all (it has ended, or never began) stands over nothing', () => {
      gate('flight', {by: 'run', scope: () => undefined});
      expect(judgeSwallow(['flight'])).to.eq('still');
    });

    it('a sleep in its own run excuses nothing — fifteen seconds of it; a declared beat does, briefly', () => {
      const run = root.open('surface', 'the category view');
      gate('flight', {by: 'run', scope: () => run});
      void run.sleep(15_000);
      expect(judgeSwallow(['flight'])).to.eq('still');
      void span(220, run);
      expect(judgeSwallow(['flight'])).to.eq('moving');
      clock.advance(221);
      expect(judgeSwallow(['flight'])).to.eq('still');
    });
  });

  describe('a gate excused ONLY BY BEATS has its own clock — a loop of beats is a gate over nothing', () => {
    /** Let `ms` pass; `tick` runs every 10 ms, the promises between them run. */
    async function pass(ms: number, tick: () => void = () => {}): Promise<void> {
      for (let t = 0; t < ms; t += 10) {
        clock.advance(10);
        for (let i = 0; i < 6; i++) {
          await Promise.resolve();
        }
        tick();
      }
    }

    it('(a) a beat that loops for ever: after its one second every press counts, and the arbiter names the stall', async () => {
      const view = root.open('surface', 'a view that only ever pauses');
      gate('loop', {by: 'run', scope: () => view});
      void (async () => {
        while (view.ended === undefined) {
          await span(220, view);
        }
      })();
      let state = initialLivenessState(clock.now());
      let still = 0;
      let presses = 0;
      let stalled = false;
      const verdicts: Array<string> = [];
      for (let second = 0; second < 8; second++) {
        for (let half = 0; half < 2; half++) {
          const verdict = judgeSwallow(['loop']);
          verdicts.push(verdict);
          presses++;
          still += verdict === 'still' ? 1 : 0;
          await pass(500);
          expect(waitTable().some((row) => row.what === '220ms'), 'a beat stands at every press').to.be.true;
        }
        const look = observeLiveness(state, {now: clock.now(), promptLive: true, accepting: true, inFlight: [], presses, dropped: 0,
          absorbed: still, signature: 'the same picture'});
        state = look.state;
        stalled = stalled || look.verdict.stalled;
      }
      expect(verdicts.slice(0, 2), 'the first beat is a beat').to.deep.eq(['moving', 'moving']);
      expect(verdicts.slice(2).every((v) => v === 'still'), `the loop is over nothing: ${verdicts.join(' ')}`).to.be.true;
      expect(stalled, 'the arbiter names the stall').to.be.true;
    });

    it('(b) beat, a real motion, beat — presses in all three: none counts', async () => {
      const view = root.open('surface', 'the category view');
      gate('flight', {by: 'run', scope: () => view});
      const verdicts: Array<string> = [];
      const press = () => verdicts.push(judgeSwallow(['flight']));
      void span(900, view);
      await pass(850, () => {});
      press();
      const over = fly(view);
      await pass(100);
      press();
      await pass(3000);
      press();
      over.emit();
      void span(900, view);
      await pass(200);
      press();
      await pass(600);
      press();
      expect(verdicts).to.deep.eq(['moving', 'moving', 'moving', 'moving', 'moving']);
    });

    it('another beat never restarts the clock; a press that gets through does', async () => {
      const view = root.open('surface', 'a view');
      gate('g', {by: 'run', scope: () => view});
      void span(900, view);
      expect(judgeSwallow(['g'])).to.eq('moving');
      await pass(BEAT_EXCUSE_MAX_MS - 50);
      void span(900, view);
      expect(judgeSwallow(['g']), 'still inside the first second').to.eq('moving');
      await pass(100);
      void span(900, view);
      expect(judgeSwallow(['g']), 'a third beat buys nothing').to.eq('still');
      notePressGotThrough();
      expect(judgeSwallow(['g']), 'the screen answered a press: a new clock').to.eq('moving');
    });

    it('a gate nothing excuses never starts the clock, and a beat after it has its own second', async () => {
      const view = root.open('surface', 'a view');
      gate('g', {by: 'run', scope: () => view});
      expect(judgeSwallow(['g'])).to.eq('still');
      await pass(5000);
      void span(900, view);
      expect(judgeSwallow(['g'])).to.eq('moving');
    });
  });

  it('WHAT THE LAW EXCUSES, THE ARBITER\'S OWN LOOK WOULD EXCUSE TOO, at the same moment — never more', async () => {
    // Rows of every kind, at random, in the gate's scope and beside it: whenever `motionUnder` says something moves, the
    // look's own list is not empty either. (The reverse is not true, and must not be: other scenes' motion, plain sleeps
    // and the wire excuse the look and not this gate.)
    let excused = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let x = seed * 7919;
      const rnd = (n: number): number => {
        x = (x * 1103515245 + 12345) & 0x7fffffff;
        return x % n;
      };
      resetFlowKernel();
      const base = openFlowRoot('session', 'property' + seed);
      const view = base.open('surface', 'the gate');
      const others = [base.open('surface', 'a neighbour'), view.open('task', 'a step'), base];
      for (let i = 0; i < 6; i++) {
        const where = others[rnd(others.length)];
        switch (rnd(6)) {
        case 0: fly(where); break;
        case 1: void span(100 + rnd(2000), where); break;
        case 2: void where.sleep(100 + rnd(20_000)); break;
        case 3: void whenPainted(1, 400, where); break;
        case 4: where.after(100 + rnd(2000), 'a timer', () => {}); break;
        default: where.guarantee(100 + rnd(2000), 'a release', () => {});
        }
      }
      for (let step = 0; step < 4; step++) {
        const law = motionUnder(view);
        if (law !== undefined) {
          excused++;
          expect(flightsInTheAir(), `seed ${seed}: the law excuses ${law.what}, the look sees nothing`).to.not.eq('');
        }
        clock.advance(rnd(600));
      }
      base.end();
    }
    expect(excused, 'the property was really exercised').to.be.greaterThan(40);
  });

  it('A GATE SHUT FOR EVERY PRESS AND OPEN AT EVERY LOOK still has every press counted', () => {
    let shut = false;
    gate('flicker', {by: 'run', scope: () => root.open('surface', 'nothing of it ever moves')}, () => shut);
    let still = 0;
    for (let look = 0; look < 5; look++) {
      for (let press = 0; press < 2; press++) {
        shut = true; // armed by the press…
        noteInputAbsorbed('flicker');
        still += judgeSwallow(['flicker']) === 'still' ? 1 : 0;
        shut = false; // …and open again before anybody looks
        clock.advance(500);
      }
    }
    expect(still).to.eq(10);
  });

  describe('a named PAUSE', () => {
    it('excuses for its bound, counted from its first swallow — then every press counts', () => {
      gate('settle', {by: 'pause', why: 'the decision is never answered by rhythm', maxMs: 1100});
      expect(judgeSwallow(['settle'])).to.eq('moving');
      clock.advance(1099);
      expect(judgeSwallow(['settle'])).to.eq('moving');
      clock.advance(1);
      expect(judgeSwallow(['settle'])).to.eq('still');
      clock.advance(60_000);
      expect(judgeSwallow(['settle'])).to.eq('still');
    });

    it('starts again only once a press GOT THROUGH — an arm / disarm flicker cannot renew it', () => {
      let shut = true;
      gate('settle', {by: 'pause', why: 'a pause', maxMs: 1000}, () => shut);
      expect(judgeSwallow(['settle'])).to.eq('moving');
      shut = false;
      clock.advance(900);
      shut = true; // armed again, with no press answered in between
      clock.advance(200);
      expect(judgeSwallow(['settle'])).to.eq('still');
      notePressGotThrough();
      expect(judgeSwallow(['settle']), 'the next decision has its own pause').to.eq('moving');
    });
  });

  it('a pause of one game does not belong to the next: the end of the session forgets it', () => {
    gate('settle', {by: 'pause', why: 'a pause', maxMs: 1000});
    expect(judgeSwallow(['settle'])).to.eq('moving');
    clock.advance(5000);
    expect(judgeSwallow(['settle'])).to.eq('still');
    leaveConsoleSession();
    expect(judgeSwallow(['settle']), 'the next game starts with no pause of its own standing').to.eq('moving');
  });

  describe('several gates, and gates nobody has proven', () => {
    it('one gate over nothing is enough, whatever the others say', () => {
      const run = root.open('surface', 'a view');
      fly(run);
      gate('moving', {by: 'run', scope: () => run});
      gate('still', {by: 'run', scope: () => undefined});
      expect(judgeSwallow(['moving', 'still'])).to.eq('still');
      expect(judgeSwallow(['moving'])).to.eq('moving');
    });

    it('an UNPROVEN gate is left to the arbiter\'s look; beside a declared one, the declared one speaks', () => {
      const run = root.open('surface', 'a view');
      gate('unknown', {by: 'unproven', why: 'nobody has read it'});
      gate('declared', {by: 'run', scope: () => run});
      expect(judgeSwallow(['unknown'])).to.eq('unproven');
      expect(judgeSwallow(['unknown', 'declared'])).to.eq('still');
      fly(run);
      expect(judgeSwallow(['unknown', 'declared']), 'the unproven one may still be the one that is stuck').to.eq('unproven');
    });

    it('a name nobody registers any more is unproven, never silent', () => {
      expect(judgeSwallow(['gone'])).to.eq('unproven');
    });

    it('of two instances of one gate, the one that is SHUT answers', () => {
      const moving = root.open('surface', 'the open view');
      const stuck = root.open('surface', 'the stuck view');
      fly(moving);
      gate('view', {by: 'run', scope: () => moving}, () => false);
      gate('view', {by: 'run', scope: () => stuck}, () => true);
      expect(judgeSwallow(['view'])).to.eq('still');
    });

    it('…and an instance standing OPEN with nothing under it accuses nobody', () => {
      const moving = root.open('surface', 'the view in flight');
      fly(moving);
      gate('view', {by: 'run', scope: () => undefined}, () => false);
      gate('view', {by: 'run', scope: () => moving}, () => true);
      expect(judgeSwallow(['view'])).to.eq('moving');
    });
  });

  describe('the guard', () => {
    const SRC = path.resolve(__dirname, '../../src/client');
    const baseline = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'inputGateUnprovenBaseline.json'), 'utf8')) as {unproven: number};
    const sources = (function walk(dir: string): Array<string> {
      return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? walk(p) : /\.(ts|vue)$/.test(e.name) ? [p] : [];
      });
    })(SRC).map((file) => ({file: path.relative(SRC, file).replace(/\\/g, '/'), text: fs.readFileSync(file, 'utf8')}));
    const registrations = sources.flatMap(({file, text}) =>
      file === 'console/inputAbsorb.ts' ? [] : [...text.matchAll(/registerInputAbsorber\(/g)].map(() => file));
    const unproven = sources.flatMap(({file, text}) =>
      file === 'console/inputAbsorb.ts' ? [] : [...text.matchAll(/by: 'unproven'/g)].map(() => file));

    it('every gate says what moves — the type refuses one that does not', () => {
      expect(registrations.length, 'the gates are found').to.be.greaterThan(10);
      // @ts-expect-error — `moves` is required: this line stops compiling if a gate may leave it out
      const off = registerInputAbsorber('says nothing', () => false, {scope: 'all'});
      off();
    });

    it('the gates nobody has proven only get fewer', () => {
      expect(unproven.length, `unproven gates: ${unproven.join(' · ')}`)
        .to.be.at.most(baseline.unproven);
      expect(baseline.unproven, 'a gate was proven: lower the number in inputGateUnprovenBaseline.json')
        .to.eq(unproven.length);
    });

    it('a named pause has a bound a player can wait out', () => {
      const bounds = sources.flatMap(({file, text}) => file === 'console/inputAbsorb.ts' ? [] :
        [...text.matchAll(/by: 'pause'[^}]*maxMs: ([A-Z_]+|[0-9_]+)/g)].map((m) => ({file, bound: m[1]})));
      // (A press on its way to an alert that went by itself, 400 ms; the settle window of a decision; the lock of a cell: 280 ms between the
      // press that chooses it and the one that places.)
      expect(bounds, 'three pauses, each a fraction of a second').to.deep.eq([
        {file: 'console/consoleSystemAlertState.ts', bound: 'ALERT_WITHDRAWN_SETTLE_MS'},
        {file: 'console/promptSequence.ts', bound: 'SETTLE_SHIFT_MS'},
        {file: 'console/tilePlacement/placementFlow.ts', bound: 'LOCK_COMMIT_DWELL_MS'},
      ]);
    });
  });
});
