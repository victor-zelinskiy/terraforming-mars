/*
 * A LANDING IS ITS STEP's LEAVE — and the frame says so (FREEZE ZERO — the search pass on `f3ff215547`: the freeze
 * gate's opening measure, 30 walks of three seeds: `option:corporationPay · queue>step · none`, 1 432 ms each).
 *
 * The solo opening's colony trim is a step inside the start. The server takes the answer and asks for the payment of
 * the cards at once, and the colonies bring their result home for a second and a half more: the stage folds into its
 * slot, and the grid is read as a RECEIPT with no verb on it. A step that has nothing left to answer is on its LEAVE,
 * and a leave is a beat the opening's judges know by the phase its frame really stands in (`hostedStepLeaving`, #239). The
 * colonies never said one: their frame stood `committed`, «a decision about the result», all the way out, and the
 * director read «the queue must serve, a step stands» on a healthy opening. The landing and the read after it report
 * it now (`stepLeave.ts`). A leave that never ends is still named (`replayTurnRulePark`: a step planted in one).
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {ColonyName} from '@/common/colonies/ColonyName';

describe('A LANDING IS ITS STEP\'s LEAVE', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const asks = (live: ConsoleBottle): string => {
    const asked = live.view()?.waitingFor;
    return `${asked?.type ?? 'nothing'}:${asked?.startGamePrompt?.kind ?? ''}`;
  };
  const colonies = (live: ConsoleBottle): string | undefined => live.frames().find((frame) => frame.startsWith('colonies:'));

  /** The solo opening, walked by what its A offers, to the trim's answer — the payment asked, the colonies still up. */
  async function standOnTheReceipt(fixture: string): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture(fixture));
    for (let i = 0; i < 40 && asks(live) !== 'option:corporationPay'; i++) {
      await live.advance(1_000);
      if (asks(live) !== 'option:corporationPay' && live.offered().some((offer) => offer.key === 'Enter')) {
        await live.press('Enter');
        await live.until(() => asks(live) === 'option:corporationPay', 800, 16);
      }
    }
    expect(asks(live), `the trim is answered, the payment is asked — frames ${live.frames().join(' > ')}`).to.equal('option:corporationPay');
    expect(colonies(live), 'and the colonies still stand in the start').to.not.equal(undefined);
    return live;
  }

  for (const fixture of ['cargo-mechs', 'pluto-settlements-3']) {
    it(`«${fixture}»: the trim's colonies bring their result home as a leave, and the opening agrees with its screen throughout`, async () => {
      const live = await standOnTheReceipt(fixture);
      const stack = live.pageModules.consoleWorkspaceStack;
      expect(stack.hostedStepLeaving('start'), 'the judges are told that the step is leaving').to.equal(true);
      expect(live.offered().filter((offer) => offer.key === 'Enter'), 'and it offers nothing').to.deep.equal([]);
      const dropped: Array<string> = [];
      const offered = new Set<string>();
      const gone = await live.until(() => {
        if (colonies(live) !== undefined) {
          if (!stack.hostedStepLeaving('start')) {
            dropped.push(live.bar());
          }
          live.offered().filter((offer) => offer.key === 'Enter').forEach((offer) => offered.add(`${offer.label} — ${live.bar()}`));
        }
        return colonies(live) === undefined;
      }, 10_000, 16);
      expect(gone, `the colonies go home — ${live.frames().join(' > ')}`).to.equal(true);
      expect(dropped, 'the leave is one, from the answer to the frame\'s end').to.deep.equal([]);
      expect([...offered], 'a step that is leaving offers no press on what it shows').to.deep.equal([]);
      expect(stack.hostedStepLeaving('start'), 'and nothing is leaving after it').to.equal(false);
      expect(live.offered().map((offer) => offer.key), `the payment is the player's — bar «${live.bar()}»`).to.include('Enter');
      const measured = live.servingOwner();
      const apart = Object.keys((measured as unknown as {spans?: object} | undefined)?.spans ?? {}).filter((key) => key.includes('queue>step'));
      expect(apart, 'no state of the opening apart from its screen').to.deep.equal([]);
      expect(measured?.rows.opening?.['opening-disagree'] ?? 0).to.equal(0);
    });
  }

  it('the trim answered ELSEWHERE (the API, another device): no landing, and the grid\'s read is the leave', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('cargo-mechs'));
    for (let i = 0; i < 40 && live.view()?.waitingFor?.type !== 'colony'; i++) {
      await live.advance(1_000);
      if (live.view()?.waitingFor?.type !== 'colony' && live.offered().some((offer) => offer.key === 'Enter')) {
        await live.press('Enter');
      }
    }
    expect(live.view()?.waitingFor?.type, 'the trim is asked').to.equal('colony');
    expect(await live.until(() => colonies(live) !== undefined, 8_000, 50), `the grid is up in the start — ${live.frames().join(' > ')}`).to.equal(true);
    await live.advance(1_500);
    const stack = live.pageModules.consoleWorkspaceStack;
    expect(stack.hostedStepLeaving('start'), 'a question that is being asked is no leave').to.equal(false);
    const colonyName = (live.view()?.waitingFor as unknown as {coloniesModel: Array<{name: ColonyName}>}).coloniesModel[0].name;
    const answer = await bottleServer().answerAs(live.seatId, {type: 'colony', colonyName});
    expect(answer.status, `the server took the answer: ${answer.body.slice(0, 160)}`).to.equal(200);
    let told = false;
    const gone = await live.until(() => {
      told = told || (colonies(live) !== undefined && stack.hostedStepLeaving('start'));
      return colonies(live) === undefined;
    }, 30_000, 16);
    expect(gone, `the colonies go — it asks ${asks(live)}, frames ${live.frames().join(' > ')}`).to.equal(true);
    const measured = live.servingOwner();
    const spans = (measured as unknown as {spans?: Record<string, {n: number, max: number}>} | undefined)?.spans ?? {};
    const apart = Object.entries(spans).filter(([key]) => key.includes('queue>step')).map(([key, span]) => `${key} (${span.n}, ${Math.round(span.max)} ms)`);
    expect(apart, 'no state of the opening apart from its screen').to.deep.equal([]);
    expect(measured?.rows.opening?.['opening-disagree'] ?? 0).to.equal(0);
    expect(told, 'the read is told as a leave, while the grid still stands').to.equal(true);
    expect(stack.hostedStepLeaving('start'), 'and nothing is leaving after it').to.equal(false);
  });
});
