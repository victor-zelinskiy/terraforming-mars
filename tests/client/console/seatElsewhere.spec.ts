import {expect} from 'chai';
import {declareStory} from '@/client/console/story/storyBook';
import {
  answersGivenElsewhere, forgetSeatAnswers, noteAnswerSent, noteAnswerTakenBack, noteSeatAnswers, openingAnsweredElsewhere, opensAnewFor, seatAnsweredElsewhereSince, setOpeningMarks, WENT_ON_ANSWERS,
} from '@/client/console/transport/seatElsewhere';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';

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

/*
 * A HANDFUL OF ANSWERS IS FOLLOWED, NOT OPENED ANEW FOR (`WENT_ON_ANSWERS`), and the view that brings them carries what they did beside what this
 * page's own press did: «expected +2, applied -1» of a wave that was told right (the pilot's games 600128 and 600225, 2026-12-27).
 */
describe('a handful of the seat\'s answers came from elsewhere', () => {
  let clock: ManualFlowClock;
  const view = (answersTaken: number, runId = 'r-1') => ({id: 'p-blue' as const, runId, answersTaken});
  beforeEach(() => {
    clock = createManualClock(1_000);
    setFlowClock(clock);
    forgetSeatAnswers();
  });
  afterEach(() => {
    forgetSeatAnswers();
    setFlowClock(undefined);
  });
  /** One look at a view, a second after the last. Did it bring an answer of the seat's that is not this page's? */
  const look = (answersTaken: number, inFlight = false, runId?: string): boolean => {
    clock.advance(1_000);
    const at = clock.now();
    noteSeatAnswers(view(answersTaken, runId), inFlight);
    return seatAnsweredElsewhereSince(at);
  };

  it('the page\'s own answers are its own, by whichever road their view comes first', () => {
    expect(look(20), 'the first view counts from itself').to.eq(false);
    noteAnswerSent();
    expect(look(21, true), 'the answer to its press').to.eq(false);
    noteAnswerSent();
    expect(look(21, true), 'a poll that overtook the server').to.eq(false);
    expect(look(22, true), 'a frame that outran the answer').to.eq(false);
    expect(look(22), 'and the answer behind it').to.eq(false);
    expect(look(22)).to.eq(false);
  });

  it('a story whose stage the other device walked away from is nobody\'s defect — and one this page lost by itself is', () => {
    const story = declareStory('token:ruling-rating', {says: 'a rating the sitting tells', witness: 'touchdown', measured: true});
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    try {
      look(0);
      clock.advance(60_000);
      story.untold('host-gone', 'ticked', 'the sitting was over');
      expect(said.at(-1), 'this page lost it by itself').to.not.contain('planned');
      look(3);
      story.untold('host-gone', 'ticked', 'the sitting was over');
      expect(said.filter((line) => line.includes('ruling-rating')).length, 'the seat went on elsewhere: counted, and no line').to.eq(1);
    } finally {
      console.warn = warn;
    }
  });

  it('an opening answered elsewhere: a page with marks of its own opens anew, one with none follows — and its own answer is its own', () => {
    let marked = true;
    setOpeningMarks(() => marked);
    try {
      const asked = {...view(0), waitingFor: {type: 'initialCards'}} as never;
      const gone = (answersTaken: number) => ({...view(answersTaken), waitingFor: {type: 'or'}}) as never;
      expect(openingAnsweredElsewhere(asked, gone(1)), 'the first view: nothing is counted yet').to.eq(undefined);
      look(0);
      expect(openingAnsweredElsewhere(asked, gone(1))).to.contain('answered elsewhere');
      expect(openingAnsweredElsewhere(asked, asked), 'it is still asked').to.eq(undefined);
      expect(openingAnsweredElsewhere(gone(1), gone(2)), 'another question').to.eq(undefined);
      marked = false;
      expect(openingAnsweredElsewhere(asked, gone(1)), 'no marks: it follows').to.eq(undefined);
      marked = true;
      noteAnswerSent();
      expect(openingAnsweredElsewhere(asked, gone(1)), 'the answer this page sent').to.eq(undefined);
    } finally {
      setOpeningMarks(() => false);
    }
  });

  it('one that is not is heard, beside the page\'s own or alone — and once', () => {
    look(20);
    noteAnswerSent();
    expect(look(22, true), 'its own, and one more').to.eq(true);
    expect(look(22), 'the same table again').to.eq(false);
    expect(look(23)).to.eq(true);
  });

  it('a press that was refused, or lost on its way, is no answer: the next stranger is heard behind it all the same', () => {
    look(20);
    noteAnswerSent();
    noteAnswerTakenBack();
    expect(look(21), 'refused').to.eq(true);
    noteAnswerSent();
    expect(look(21, false), 'lost with the network: nothing came of it').to.eq(false);
    expect(look(22)).to.eq(true);
  });

  it('another run, another seat or a server that counts nothing begins the count anew', () => {
    look(20);
    expect(look(40, false, 'r-2')).to.eq(false);
    noteSeatAnswers({id: 'p-blue', runId: 'r-2'}, false);
    expect(look(45, false, 'r-2')).to.eq(false);
  });
});
