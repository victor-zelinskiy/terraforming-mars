import {expect} from 'chai';
import {ActionLabel} from '@/client/components/overview/ActionLabel';
import {SIZER_COUNTER_TEXT, statusPillSizers} from '@/client/console/statusPillSizers';

/*
 * THE TOP STRIP'S STATUS PILL STANDS WHILE A PHASE LASTS — which labels a pill is sized by (`statusPillSizers.ts`).
 * The widths themselves are the browser's (`tests/e2e/console-status-pill-still.spec.ts`, with the sizers removed as its
 * planted control); here: the SET — every label a seat can be flipped to while the phase the table is in lasts.
 */
describe('the status pill\'s sizers — the labels of the phase the table is in', () => {
  const human = (label: ActionLabel) => ({label, bot: false});
  const bot = (label: ActionLabel) => ({label, bot: true});
  const keys = (seats: Parameters<typeof statusPillSizers>[0]) => statusPillSizers(seats).map((s) => s.key);

  it('a seat on its turn means the turn loop for the whole table: action (with its counter) · waiting · passed', () => {
    expect(keys([human('turn'), human('waiting')])).to.deep.equal(['Action#', 'Waiting', 'passed']);
  });

  it('THE FLIP MOVES NOTHING: the set is the same before and after a handoff, and after a pass', () => {
    const before = keys([human('turn'), human('waiting')]);
    expect(keys([human('waiting'), human('turn')]), 'the other seat took the turn').to.deep.equal(before);
    expect(keys([human('passed'), human('turn')]), 'the first seat passed').to.deep.equal(before);
  });

  it('a simultaneous pick alternates with «done»: drafting, buying cards, the initial pick', () => {
    expect(keys([human('drafting'), human('ready')])).to.deep.equal(['Drafting', 'Seat done']);
    expect(keys([human('ready'), human('researching')])).to.deep.equal(['Buying cards', 'Seat done']);
    expect(keys([human('initialdrafting'), human('initialdrafting')])).to.deep.equal(['Initial pick', 'Seat done']);
    // …and the set stands when the last seat is done too (its own label alone would be «done» only).
    expect(keys([human('drafting'), human('drafting')])).to.deep.equal(keys([human('drafting'), human('ready')]));
  });

  it('CONTROL: against MarsBot the set is the same on the bot\'s turn and on the player\'s (the bot\'s «action» has no counter, the player\'s has)', () => {
    // Sized only by the seat that is on its turn, the pills would re-width at every handoff of a solo game.
    const onBotTurn = keys([bot('turn'), human('waiting')]);
    const onPlayerTurn = keys([bot('waiting'), human('turn')]);
    expect(onBotTurn).to.deep.equal(['Action', 'Action#', 'Waiting', 'passed']);
    expect(onPlayerTurn, 'the handoff changes nothing').to.deep.equal(onBotTurn);
    expect(keys([bot('turn'), human('passed')]), 'nor does the player\'s pass').to.deep.equal(onBotTurn);
  });

  it('a forced reaction sits in the turn loop (a passed seat answering a trigger): no new width when it ends', () => {
    expect(keys([human('forcedaction'), human('waiting')])).to.deep.equal(['Action', 'Action#', 'Waiting', 'passed']);
  });

  it('a seat that shows nothing sizes nothing', () => {
    expect(keys([human('none'), human('')])).to.deep.equal([]);
  });

  it('CONTROL: the instant between two turns — everyone reads «waiting» — keeps the turn loop\'s set (no shrink, no growing back)', () => {
    const onTurn = keys([human('turn'), human('waiting')]);
    expect(keys([human('waiting'), human('waiting')]), 'between two turns').to.deep.equal(onTurn);
    expect(keys([human('passed'), human('waiting')]), 'a pass, the next seat not drawn active yet').to.deep.equal(onTurn);
    expect(keys([human('passed'), human('passed')]), 'the last pass').to.deep.equal(onTurn);
  });

  it('a phase with a waiting seat is never narrower than the turn loop: the Preludes add their own label to it', () => {
    expect(keys([human('preludes'), human('waiting')])).to.deep.equal(['Action#', 'Prelude phase', 'Waiting', 'passed']);
  });

  it('a sizer is a presentation the pill can draw — a label and whether it carries the counter', () => {
    const turn = statusPillSizers([human('turn')]).find((s) => s.key === 'Action#')!;
    expect([turn.textKey, turn.showCounter, turn.glyph]).to.deep.equal(['Action', true, 'dot']);
    expect(SIZER_COUNTER_TEXT, 'measured with a counter of the printed shape').to.match(/^\d\/\d$/);
  });

  it('pure: the same seats, the same sizers — and never the caller\'s objects', () => {
    const seats = [human('turn'), human('waiting')];
    expect(statusPillSizers(seats)).to.deep.equal(statusPillSizers(seats));
    expect(seats).to.deep.equal([human('turn'), human('waiting')]);
  });
});
