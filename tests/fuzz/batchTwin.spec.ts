import {expect} from 'chai';
import {Game} from '../../src/server/Game';
import {Player} from '../../src/server/Player';
import {InputResponse} from '../../src/common/inputs/InputResponse';
import {batchTwin} from './batchTwin';
import {addTwin, fuzzConfig, newReport, runFuzzGame, silenceEvictionNotes} from './engineFuzz';

/*
 * A BATCH IS ITS ANSWERS (`batchTwin.ts`): whole games of the product's table, played once by single answers and once
 * in batches — and the judge shown a batch that does something its answers don't.
 */
describe('batchTwin — a batch lands where its answers do', () => {
  let unsilence = () => {};
  before(() => {
    unsilence = silenceEvictionNotes();
  });
  after(async () => {
    await new Promise((resolve) => setImmediate(resolve));
    unsilence();
  });

  const game = (seed: number) => fuzzConfig(seed, {space: 2, viewEvery: 1_000_000});

  it('whole games in batches end on the tables their single answers lead to', () => {
    const total = {answers: 0, pairs: 0, landed: 0, waited: 0};
    for (const seed of [1100000, 1100003, 1100006]) {
      const twin = batchTwin(game(seed));
      expect(twin.parted, `seed ${seed}`).to.eq(undefined);
      expect(twin.landed + twin.waited, `seed ${seed}: each pair is one or the other`).to.eq(twin.pairs);
      for (const key of ['answers', 'pairs', 'landed', 'waited'] as const) {
        total[key] += twin[key];
      }
    }
    expect(total.pairs, 'pairs posted as a batch').to.be.greaterThan(60);
    expect(total.landed, 'most of them land whole').to.be.greaterThan(total.pairs / 2);
    expect(total.waited, 'and some wait for their own question — the batch\'s tail, never applied to another').to.be.greaterThan(0);
  }).timeout(60_000);

  it('a batch whose second answer WAITED is told from one that landed, though the two tables read alike — the judge reads what the engine still owes (#374, #375)', () => {
    // Seed 2079520090 (version 2): a play, then MarsBot's turn inline lays two oceans and «Neptunian Power Consultants»
    // asks the same question twice; its paid option DEFERS the price. The play and the first «pay» posted as one batch:
    // the «pay» answers a question the play did not raise, so it waits — and the table after it reads exactly like the
    // table after the «pay». Judged «landed», the twin went on a step behind its own game and named the next answer
    // (`B-parted|or|or|.activePlayer`). Seed 2079530160: the same step out of step, named sixty answers later as a batch
    // «neither of its answers» leads to (`B-parted|or|payment|.gameAge`, #375).
    for (const seed of [2079520090, 2079530160]) {
      const twin = batchTwin(game(seed));
      expect(twin.parted, `seed ${seed}: the twin plays it through`).to.eq(undefined);
      expect(twin.waited, `seed ${seed}: a «pay» behind another answer waited for its own question`).to.be.greaterThan(0);
    }
  }).timeout(60_000);

  it('where they part is a violation of the game — its class the two questions and the field, never the card of the moment', () => {
    const report = newReport();
    const config = game(7);
    const result = runFuzzGame({...config, maxSteps: 5});
    addTwin(report, result, {answers: 5, pairs: 2, landed: 1, waited: 0, parted: {
      step: 3, first: 'or [Dust Seals]', second: 'space [Dust Seals]',
      what: 'the batch leads to a table neither of its answers does — .players[].megaCredits: 12 → 13',
    }});
    expect(report.batches).to.deep.eq({games: 1, pairs: 2, landed: 1, waited: 0});
    expect(result.violations.map((violation) => violation.key)).to.deep.eq(['B-parted|or|space|.players[].megaCredits']);
    expect(result.violations[0].what).to.include('Dust Seals').and.to.include('12 → 13');
    addTwin(report, result, {answers: 5, pairs: 2, landed: 2, waited: 0});
    expect(result.violations, 'a twin that agrees is nothing').to.have.length(1);
  });

  it('a batch that does what its answers do not is named where they part', () => {
    // The planted defect: the SECOND answer of one request pays 1 M€ — a single answer is never second.
    const game0 = Game.prototype as unknown as {notifyStateChange: () => void};
    const player0 = Player.prototype as unknown as {process: (this: Player, input: InputResponse) => void};
    const real = {notify: game0.notifyStateChange, process: player0.process};
    let inRequest = 0;
    game0.notifyStateChange = function() {
      inRequest = 0;
      real.notify.call(this);
    };
    player0.process = function(input) {
      real.process.call(this, input);
      if (++inRequest > 1) {
        this.megaCredits += 1;
      }
    };
    try {
      const twin = batchTwin(game(1100000));
      expect(twin.parted?.what).to.include('megaCredits');
      expect(twin.parted?.first, 'the question whose batch did it').to.not.eq(undefined);
    } finally {
      game0.notifyStateChange = real.notify;
      player0.process = real.process;
    }
  }).timeout(30_000);
});
