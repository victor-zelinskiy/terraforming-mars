import {expect} from 'chai';
import {answersGivenElsewhere, WENT_ON_ANSWERS} from '@/client/console/transport/seatElsewhere';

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
});
