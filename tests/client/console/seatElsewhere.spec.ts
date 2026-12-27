import {expect} from 'chai';
import {answersGivenElsewhere, opensAnewFor, WENT_ON_ANSWERS} from '@/client/console/transport/seatElsewhere';

describe('the seat went on with the game elsewhere', () => {
  const shown = {id: 'p-blue' as const, runId: 'r-1', answersTaken: 20};

  it('counts the answers the seat gave since this page showed the table, and speaks when they cannot be its own', () => {
    expect(answersGivenElsewhere(shown, {...shown, answersTaken: 20 + WENT_ON_ANSWERS})).to.eq(WENT_ON_ANSWERS);
    expect(answersGivenElsewhere(shown, {...shown, answersTaken: 20 + WENT_ON_ANSWERS - 1}), 'a handful is told').to.eq(undefined);
    expect(answersGivenElsewhere(shown, shown)).to.eq(undefined);
  });

  it('two counts are compared only when they are one count: the same seat of the same run of the server', () => {
    const far = {...shown, answersTaken: 900};
    expect(answersGivenElsewhere(undefined, far), 'the page\'s first view').to.eq(undefined);
    expect(answersGivenElsewhere({...shown, runId: 'r-0'}, far), 'the server was restarted').to.eq(undefined);
    expect(answersGivenElsewhere({...shown, id: 'p-red' as const}, far)).to.eq(undefined);
    expect(answersGivenElsewhere({...shown, answersTaken: undefined}, far), 'an older server counts nothing').to.eq(undefined);
    expect(answersGivenElsewhere(far, shown), 'a game read back from its save counts from zero').to.eq(undefined);
  });

  it('another run of the server is another table, however like this one it looks — and only a run both of them name', () => {
    expect(opensAnewFor(shown, {...shown, runId: 'r-2'})).to.contain('the server was restarted');
    expect(opensAnewFor(shown, {...shown, answersTaken: 20 + WENT_ON_ANSWERS})).to.contain(`elsewhere: ${WENT_ON_ANSWERS} answers`);
    expect([opensAnewFor(shown, shown), opensAnewFor(undefined, shown), opensAnewFor({...shown, runId: undefined}, shown), opensAnewFor(shown, {...shown, runId: undefined}),
      opensAnewFor({...shown, id: 'p-red' as const}, {...shown, runId: 'r-2'})]).to.deep.eq([undefined, undefined, undefined, undefined, undefined]);
  });

  it('a table taken back stands behind the page; an answer the engine broke on is taken back in front of it, and is followed', () => {
    const at = (gameAge: number, undoCount: number) => ({...shown, game: {gameAge, undoCount}});
    expect(opensAnewFor(at(120, 0), at(80, 1))).to.contain('taken back');
    expect(opensAnewFor(at(120, 0), at(121, 1)), 'the answer\'s own rollback: past the live table').to.eq(undefined);
    expect(opensAnewFor(at(120, 1), at(80, 1)), 'a look that was overtaken is the freshness\'s to judge').to.eq(undefined);
    expect(opensAnewFor(at(120, 0), at(130, 0))).to.eq(undefined);
  });
});
