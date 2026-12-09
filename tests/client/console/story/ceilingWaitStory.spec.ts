import {expect} from 'chai';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {declareStory, setStoryWorld, storyBookSnapshot} from '@/client/console/story/storyBook';
import {ownersWord} from '@/client/console/story/storyWitness';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {causeOf} from '@/common/diagnostics/cause';

/*
 * A CEILING WAIT CARRIES THE STORY IT STOOD FOR (FREEZE ZERO stage 8, slice 2 — `waitGraph/ceilingWait.ts`
 * `CeilingWaitSpec.story`). A teller that waits for its stage on a ceiling wait used to leave two records of one
 * incident when the ceiling came — the wait's line and, later, the story's own end (or none: an open story the wait's
 * owner forgot). Now the ceiling ENDS the story by its own name (`untold ceiling`, shown what the story says) and its one
 * line carries the story's tail — the record's second key — before its own `(planned: …)`.
 */
const STAGED = declareStory('token:spec-ceiling', {says: 'a spec token waits for its stage, then flies', witness: 'edge', measured: false});
const MEASURED = declareStory('token:spec-ceiling-measured', {says: 'a spec token flies to a measured end', witness: 'touchdown', measured: true});

describe('a ceiling wait carries the story it stood for', () => {
  const warn = console.warn;
  let said: Array<string> = [];
  const lines = (): Array<string> => said.filter((line) => line.startsWith('[wait-graph] ceiling '));

  beforeEach(() => {
    setFlowClock(createManualClock(1_000));
    beginConsoleSession();
    setStoryWorld({layout: true});
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.warn = warn;
    endConsoleSession('the spec is over');
    setStoryWorld({layout: true});
    setFlowClock(undefined);
  });

  it('THE CEILING ENDS THE STORY: one line, the story\'s tail in it, the story untold ceiling in the tally — no second record', () => {
    const story = STAGED.open();
    const wait = beginCeilingWait({id: 'spec:stage', owner: 'spec', what: 'the stage of the spec token', maxMs: 900, story: {of: story, shown: 'ticked'}});
    wait.ceiling();
    expect(lines()).to.deep.eq([
      '[wait-graph] ceiling spec:stage (spec) — «the stage of the spec token» did not come in 900 ms — the wait ended on its ceiling — story token:spec-ceiling untold ceiling, shown ticked',
    ]);
    expect(said.filter((line) => line.startsWith('[story]')), 'the book prints nothing of its own').to.deep.eq([]);
    const cause = causeOf(lines()[0], 'warn');
    expect(cause).to.deep.include({cls: 'wait-graph/ceiling/spec:stage', tier: 'defect'});
    expect(cause?.dims, 'the story is the record\'s second key').to.deep.include({story: 'token:spec-ceiling', untold: 'ceiling', instead: 'ticked'});
    expect(story.ended).to.deep.include({is: 'untold', reason: 'ceiling'});
    expect(storyBookSnapshot().tally['token:spec-ceiling']?.untold).to.deep.eq({'ceiling@painted': 1});
    expect(storyBookSnapshot().open['token:spec-ceiling'] ?? 0, 'nothing stands').to.eq(0);
  });

  it('a wait that is MET leaves the story to its teller; a story its teller ended first gives no tail, and no breach', () => {
    const met = STAGED.open();
    const first = beginCeilingWait({id: 'spec:met', owner: 'spec', what: 'the stage', maxMs: 900, story: {of: met, shown: 'ticked'}});
    first.met();
    expect(met.ended, 'still the teller\'s').to.eq(undefined);
    met.told(ownersWord());

    const early = STAGED.open();
    const second = beginCeilingWait({id: 'spec:late', owner: 'spec', what: 'the stage', maxMs: 900, story: {of: early, shown: 'ticked'}});
    early.told(ownersWord());
    second.ceiling();
    expect(lines(), 'the ceiling\'s own line, with no tail').to.deep.eq([
      '[wait-graph] ceiling spec:late (spec) — «the stage» did not come in 900 ms — the wait ended on its ceiling',
    ]);
    expect(said.filter((line) => line.startsWith('[invariant]')), 'no story ended twice').to.deep.eq([]);
    expect(storyBookSnapshot().tally['token:spec-ceiling']?.told).to.deep.eq({edge: 2});
  });

  it('the tail stands BEFORE the line\'s own (planned: …); a wait on the game\'s own state is judged on a page with no layout', () => {
    const story = STAGED.open();
    beginCeilingWait({id: 'spec:planned', owner: 'spec', what: 'the stage', maxMs: 900, planned: 'the player decides when', story: {of: story, shown: 'ticked'}}).ceiling();
    expect(lines()[0]).to.match(/the wait ended on its ceiling — story token:spec-ceiling untold ceiling, shown ticked \(planned: the player decides when\)$/);

    // THE BOTTLE: a measured story's ceiling over a rect is booked blind — no tail; one that stood on the game's own state
    // (`logical`) is judged there too.
    said = [];
    setStoryWorld({layout: false});
    const blind = MEASURED.open();
    beginCeilingWait({id: 'spec:rect', owner: 'spec', what: 'a painted end', maxMs: 900, story: {of: blind, shown: 'ticked'}}).ceiling();
    expect(lines()[0], 'blind: the line is the net\'s alone').to.not.contain('— story ');
    const logical = MEASURED.open();
    beginCeilingWait({id: 'spec:state', owner: 'spec', what: 'the game\'s own state', maxMs: 900, story: {of: logical, shown: 'ticked', on: () => 'logical'}}).ceiling();
    expect(lines()[1], 'logical: judged in every world').to.contain('— story token:spec-ceiling-measured untold ceiling, shown ticked');
  });
});
