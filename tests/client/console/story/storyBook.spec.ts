import {expect} from 'chai';
import {__resetMotionTokensForTesting, setMotionSpeedPreset} from '@/client/components/motion/motionTokens';
import {createManualClock, FlowClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {dumpFlowTree, FlowScope, waitTable} from '@/client/console/kernel/flowScope';
import {standPagePaintWitness} from '@/client/console/kernel/frameWitness';
import {
  beginConsoleSession, consoleAppScope, consoleSessionScope, endConsoleSession, leaveConsoleSession, sessionState,
} from '@/client/console/session/consoleSession';
import {
  declareStory, describeStoryEnd, setStoryWorld, StageTurn, Story, STORY_BOUND_MS, STORY_COVER_LOOK, storyBookSnapshot, StoryEnd,
  takeFieldStories,
} from '@/client/console/story/storyBook';
import {isTold, ownersWord, Told, transferDegraded, transferTouchdown} from '@/client/console/story/storyWitness';
import {causeOf} from '@/common/diagnostics/cause';
import {forgetSeatAnswers, noteAnswerSent, noteSeatAnswers} from '@/client/console/transport/seatElsewhere';
import {StoryCount, StoryId, unbalanced} from '@/common/diagnostics/stories';

/*
 * THE STORY BOOK (FREEZE ZERO, stage 8 — `src/client/console/story/storyBook.ts`): every presentation the product
 * promises is a story of ONE book — opened where the promise is made, ended EXACTLY ONCE, its presented lie let go at
 * that end whatever it is — and a story that was not told is a counted DEFECT in every build, never a note.
 *
 * What is pinned here, on the kernel's manual clock (a frame is 16 ms of it):
 *  · THE DOOR — a promise that cannot begin is one call, one line, one count, and its return is the module's flag;
 *  · a story is a `story` scope under its owner: opened once, ended once — a SECOND end is named and changes nothing;
 *  · the lie it holds is released at EVERY kind of end, exactly once, AFTER the line that names what stood;
 *  · a net's end prints nothing of the book's — the tail is returned for the net's own line;
 *  · the player's cut is read one painted frame later (`cut unlanded`);
 *  · the game screen leaving is `cut left`, in silence; a host taken away while the game goes on is `untold host-gone`;
 *  · THE BOOK IS NOT A NET: its bound only NAMES, on painted time, once — and releases nothing;
 *  · `planned` is the book's own proof (the page's paint, the stage's cover), `blind` the harness's declared world;
 *  · the tally's identity holds after every step.
 */
const WAVE = declareStory('token:spec-wave', {says: 'a spec wave flies to the rail', witness: 'touchdown', measured: true});
const SCENE = declareStory('scene:spec-scene', {says: 'a spec scene plays', witness: 'edge', measured: false});

/** What a module of the spec takes down inside the session's pass (a host's own reset) — nothing unless a test says so. */
let hostReset: () => void = () => {};
sessionState('spec:story-host', () => hostReset(), 500);

const count = (over: Partial<StoryCount> = {}): StoryCount => ({opened: 0, told: {}, late: 0, cut: 0, design: 0, blind: 0, untold: {}, ...over});

describe('story book', () => {
  let clock: ManualFlowClock;
  let said: Array<string> = [];
  const warn = console.warn;

  const stories = (): Array<string> => said.filter((line) => line.startsWith('[story]'));
  const invariants = (): Array<string> => said.filter((line) => line.startsWith('[invariant]'));
  const book = () => storyBookSnapshot();
  const balanced = (when: string): void => {
    const now = book();
    expect(unbalanced(now.tally, now.open), `conservation — ${when}`).to.deep.eq([]);
  };
  /**
   * A PAGE WHOSE FRAMES CAN STOP — a hidden tab, a window behind another: the clock goes on, no frame is painted, and
   * the frames asked for meanwhile come when it paints again.
   */
  const pausablePage = (): {clock: FlowClock, resume: () => void} => {
    const parked: Array<() => void> = [];
    let painting = false;
    return {
      clock: {...clock, nextFrame: (fn) => (painting ? clock.nextFrame(fn) : (parked.push(fn), () => {}))},
      resume: () => {
        painting = true;
        for (const fn of parked.splice(0)) {
          clock.nextFrame(fn);
        }
      },
    };
  };

  beforeEach(() => {
    clock = createManualClock(1_000);
    setFlowClock(clock);
    beginConsoleSession();
    setStoryWorld({layout: true});
    hostReset = () => {};
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.warn = warn;
    hostReset = () => {};
    endConsoleSession('the spec is over');
    setStoryWorld({layout: true});
    setFlowClock(undefined);
  });

  describe('the field counts — the minute\'s pulse takes what the page counted (stage 8, slice 2)', () => {
    it('a take is every count since the last one, and the page forgets it; an end after a take is said by itself; the session\'s tally is untouched', () => {
      takeFieldStories(); // (what the page counted before this row)
      const story = WAVE.open();
      WAVE.untold('mismatch', 'ticked', 'megacredits promised +3, applied +0');
      expect(takeFieldStories(), 'two promises, one of them already ended').to.deep.eq({'token:spec-wave': count({opened: 2, untold: {'mismatch@painted': 1}})});
      expect(takeFieldStories(), 'said once — the hub sums').to.eq(undefined);
      story.told(ownersWord());
      expect(takeFieldStories(), 'the end of a promise said in the last take').to.deep.eq({'token:spec-wave': count({told: {edge: 1}})});
      expect(book().tally['token:spec-wave'], 'the session\'s own tally keeps every count').to.deep.eq(count({opened: 2, told: {edge: 1}, untold: {'mismatch@painted': 1}}));
      balanced('after the takes');
    });
  });

  describe('the door — a promise that cannot even begin', () => {
    it('ONE call is one line, one count — and its return is what the module\'s own flag is set FROM', () => {
      const degraded = WAVE.untold('mismatch', 'ticked', 'megacredits promised +3, applied +0');
      expect(degraded).to.eq('mismatch');
      expect(stories()).to.deep.eq(['[story] untold token:spec-wave — mismatch, shown ticked — megacredits promised +3, applied +0']);
      expect(causeOf(stories()[0], 'warn')).to.deep.include({cls: 'story/untold/token:spec-wave/mismatch', shape: 'story/untold', tier: 'defect'});
      expect(book().tally).to.deep.eq({'token:spec-wave': count({opened: 1, untold: {'mismatch@painted': 1}})});
      expect(book().open, 'opened and ended in the one call').to.deep.eq({});
      balanced('after the door');
      // The units of the promise ride the line's words; the tally counts stories.
      WAVE.untold('no-source', 'ticked', 'no face to be born on', {units: 3});
      expect(stories()[1]).to.eq('[story] untold token:spec-wave — no-source, shown ticked — 3 units — no face to be born on');
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 2, untold: {'mismatch@painted': 1, 'no-source@painted': 1}}));
    });

    it('BY DESIGN is counted and says nothing; a net\'s TAIL is counted and the book prints nothing of its own', () => {
      WAVE.design('reduced-motion', 2);
      const tail = WAVE.tail('ceiling', 'ticked');
      expect(tail).to.eq(' — story token:spec-wave untold ceiling, shown ticked');
      expect(said, 'not one line').to.deep.eq([]);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 2, design: 1, untold: {'ceiling@painted': 1}}));
      // The net's own line carries it — and reads as the story's class beside its own.
      const net = causeOf(`[wait-graph] ceiling spec:wait (spec) — «a visible end» did not come in 900 ms — the wait ended on its ceiling${tail}`, 'warn');
      expect(net).to.deep.include({cls: 'wait-graph/ceiling/spec:wait', tier: 'defect'});
      expect(net?.dims).to.deep.include({story: 'token:spec-wave', untold: 'ceiling', instead: 'ticked'});
      balanced('after a design and a tail');
    });

    // (The pilot's games 600128 and 600225: the seat was answered from another device, and one view carried its moves beside this page's own.)
    it('a promise the applied view did not keep is no defect when the seat was answered from another device meanwhile — and only then', () => {
      forgetSeatAnswers();
      const view = (answersTaken: number) => ({id: 'p-blue' as const, runId: 'r-1', answersTaken});
      noteSeatAnswers(view(5), false);
      const story = WAVE.open({});
      noteAnswerSent();
      noteSeatAnswers(view(8), true);
      expect(story.untold('mismatch', 'ticked', 'plants: expected +2, applied -1')).to.include({is: 'cut', by: 'look'});
      WAVE.untold('mismatch', 'ticked', 'said at the door');
      expect(stories()).to.deep.eq([]);
      expect(WAVE.open({}).untold('no-source', 'ticked', 'another reason is its own')).to.include({is: 'untold', reason: 'no-source'});
      forgetSeatAnswers();
      expect(WAVE.open({}).untold('mismatch', 'ticked', 'the control')).to.include({is: 'untold', reason: 'mismatch'});
    });

    it('THE STAGE\'S OWN PROOF: under the player\'s screen it is their cut, in silence — a stage that is open, or a proof that throws, is a defect', () => {
      WAVE.untold('covered', 'ticked', 'the hand stood over the opening', {stage: {coveredByPlayer: () => 'hand'}});
      expect(stories(), 'they left for a screen of their own: nothing is said').to.deep.eq([]);
      WAVE.untold('covered', 'ticked', 'a foreign surface', {stage: {coveredByPlayer: () => undefined}});
      WAVE.untold('covered', 'ticked', 'a proof that broke', {stage: {coveredByPlayer: () => {
        throw new Error('no stack');
      }}});
      expect(stories().map((line) => causeOf(line, 'warn')?.tier)).to.deep.eq(['defect', 'defect']);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 3, cut: 1, untold: {'covered@painted': 2}}));
    });

    it('A PAGE THAT IS NOT PAINTING is the frame witness\'s word — planned, in its own column', () => {
      const page = pausablePage();
      setFlowClock(page.clock);
      const stop = standPagePaintWitness();
      clock.advance(2_000);
      WAVE.untold('no-source', 'ticked', 'no face to be born on');
      stop();
      expect(stories()[0]).to.match(/^\[story\] untold token:spec-wave — no-source, shown ticked — no face to be born on \(planned: the page gave the motion 0 of 2000 ms, /);
      expect(causeOf(stories()[0], 'warn')?.tier).to.eq('planned');
      expect(book().tally['token:spec-wave'].untold).to.deep.eq({'no-source@starved': 1});
    });

    it('THE BOTTLE: a measured class books its layout reasons BLIND — no line, no tail, still the module\'s flag', () => {
      setStoryWorld({layout: false});
      expect(book().world).to.deep.eq({layout: false});
      expect(WAVE.untold('no-source', 'ticked', 'every rect is 0×0'), 'the module still degrades').to.eq('no-source');
      expect(WAVE.tail('ceiling', 'ticked'), 'the net\'s line is not given a story it could not judge').to.eq('');
      expect(stories()).to.deep.eq([]);
      // What is DATA is judged all the same — and a class that needs no layout is judged whole.
      WAVE.untold('mismatch', 'ticked', 'megacredits promised +3, applied +0');
      SCENE.untold('no-source', 'appeared', 'no plate to rise from');
      expect(stories()).to.have.length(2);
      expect(book().tally).to.deep.eq({
        'token:spec-wave': count({opened: 3, blind: 2, untold: {'mismatch@painted': 1}}),
        'scene:spec-scene': count({opened: 1, untold: {'no-source@painted': 1}}),
      });
      balanced('in a world with no layout');
    });
  });

  describe('a story with a lifetime', () => {
    it('OPENED ONCE: a `story` scope under the flow it serves — the session\'s when nobody says', () => {
      const owner = consoleSessionScope().open('scene', 'spec-owner');
      const story = WAVE.open({owner});
      expect(story.id).to.eq('token:spec-wave');
      expect(story.scope.id).to.match(/^story:token:spec-wave#\d+$/);
      expect(story.scope.parent).to.eq(owner);
      expect(dumpFlowTree().some((line) => line.includes(story.scope.id)), 'it stands in the flow tree').to.eq(true);
      expect(story.ended).to.eq(undefined);
      expect(SCENE.open().scope.parent, 'the default owner is asked at the call').to.eq(consoleSessionScope());
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 1}));
      expect(book().open).to.deep.eq({'token:spec-wave': 1, 'scene:spec-scene': 1});
      expect(said).to.deep.eq([]);
      balanced('while two stories stand');
    });

    it('ENDED ONCE: told by a witness — no line, the scope is done, the count moves from open to told', () => {
      const story = WAVE.open();
      const end = story.told(ownersWord());
      expect(end).to.deep.eq({is: 'told', by: 'edge'});
      expect(story.ended).to.eq(end);
      expect(story.scope.ended).to.deep.eq({how: 'done'});
      expect(said).to.deep.eq([]);
      expect(book()).to.deep.include({open: {}});
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 1, told: {edge: 1}}));
    });

    it('THE STORY OWNS ITS LIE: released at EVERY kind of end, exactly once', () => {
      const ends: ReadonlyArray<{how: string, end: (story: Story, owner: FlowScope) => void, world?: boolean}> = [
        {how: 'told (edge)', end: (story) => story.told(ownersWord())},
        {how: 'told (edge)', end: (story) => story.unit(ownersWord())},
        {how: 'cut (hurry)', end: (story) => story.cut('hurry')},
        {how: 'by design (fx-lite)', end: (story) => story.design('fx-lite')},
        {how: 'untold (mismatch, shown ticked)', end: (story) => story.untold('mismatch', 'ticked', 'promised +3, applied +0')},
        {how: 'untold (ceiling, shown ticked, by spec:net)', end: (story) => story.untoldBy('ceiling', 'ticked', 'spec:net')},
        {how: 'blind (no-source)', end: (story) => story.untold('no-source', 'ticked'), world: false},
        {how: 'untold (host-gone, shown ticked)', end: (_story, owner) => owner.end()},
        {how: 'cut (left)', end: () => leaveConsoleSession()},
        {how: 'cut (left)', end: () => endConsoleSession('the game screen left')},
        {how: 'untold (safety, shown snapped, by spec safety)', end: (story) => {
          story.guarantee(500, 'spec safety', () => {}, 'snapped');
          clock.advance(600);
        }},
      ];
      for (const [i, row] of ends.entries()) {
        beginConsoleSession();
        setStoryWorld({layout: row.world ?? true});
        const owner = consoleSessionScope().open('scene', 'spec-owner');
        const story = WAVE.open({owner});
        let released = 0;
        story.holds(() => released++, 'ticked');
        expect(released, `row ${i}: held while it stands`).to.eq(0);
        row.end(story, owner);
        expect(story.ended === undefined ? 'still open' : describeStoryEnd(story.ended), `row ${i}`).to.eq(row.how);
        expect(released, `row ${i} (${row.how}): the lie is let go`).to.eq(1);
        expect(story.scope.ended, `row ${i}: its scope is over`).to.not.eq(undefined);
        // …and nothing that comes after lets it go again.
        story.cut('back');
        owner.end();
        clock.advance(1_000);
        expect(released, `row ${i} (${row.how}): exactly once`).to.eq(1);
        balanced(`row ${i} (${row.how})`);
      }
      // A lie declared on a story that is already over is let go at once — it is never parked under a dead story.
      const over = WAVE.open();
      over.told(ownersWord());
      let late = 0;
      over.holds(() => late++, 'ticked');
      expect(late).to.eq(1);
    });

    it('A SECOND END IS NAMED — an invariant, never a second line, a second count or a second release', () => {
      const story = WAVE.open();
      let released = 0;
      story.holds(() => released++, 'ticked');
      const first = story.told(ownersWord());
      const before = book();
      const second = story.untold('mismatch', 'ticked', 'words that came too late');
      expect(second, 'the first end stands').to.eq(first);
      expect(story.ended).to.eq(first);
      expect(stories(), 'no line of the story').to.deep.eq([]);
      expect(invariants()).to.deep.eq(['[invariant] story-book:ended-twice:token:spec-wave — first told (edge), then untold (mismatch) — ' +
        'a story ends exactly once: the first end stands, nothing was counted or released a second time']);
      expect(causeOf(invariants()[0], 'warn')).to.deep.include({cls: 'invariant/broken/story-book:ended-twice:token:spec-wave', tier: 'defect'});
      expect(book(), 'nothing was counted').to.deep.eq(before);
      expect(released).to.eq(1);
      // Every door of a TELLER's end says so.
      story.cut('back');
      story.design('fx-lite');
      story.told(ownersWord());
      story.unit(ownersWord());
      expect(invariants()).to.have.length(5);
      expect(book()).to.deep.eq(before);
      expect(released).to.eq(1);
    });

    it('…but a NET that comes late is no breach of the book: its entry is IDEMPOTENT — no tail, nothing said, nothing counted (a net never reads the book)', () => {
      // A net does not own the story it cuts: its teller may have ended it a moment before the net's own bound came. The
      // net's line is then its own, with no tail — and the net needs no read of the book to know it.
      const story = WAVE.open();
      story.told(ownersWord());
      const before = book();
      expect(story.untoldBy('ceiling', 'ticked', 'spec:net')).to.eq('');
      expect(story.untoldBy('safety', 'snapped', 'spec:net')).to.eq('');
      expect(said, 'not a word').to.deep.eq([]);
      expect(book()).to.deep.eq(before);
      expect(story.ended).to.deep.eq({is: 'told', by: 'edge'});
    });

    it('UNTOLD prints the ONE line — while the story still stands, BEFORE its lie is let go', () => {
      const order: Array<string> = [];
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
        order.push(`line (the story ${dumpFlowTree().some((line) => line.includes('story:token:spec-wave')) ? 'stands' : 'is gone'})`);
      };
      const story = WAVE.open();
      story.holds(() => order.push('release'), 'ticked');
      const end = story.untold('mismatch', 'ticked', 'Standard Technology: megacredits promised +3, applied +0');
      expect(end).to.deep.eq({is: 'untold', reason: 'mismatch', shown: 'ticked', page: 'painted'});
      expect(stories()).to.deep.eq(['[story] untold token:spec-wave — mismatch, shown ticked — Standard Technology: megacredits promised +3, applied +0']);
      expect(order, 'what stood is what the record keeps').to.deep.eq(['line (the story stands)', 'release']);
      expect(story.scope.ended).to.deep.eq({how: 'cancelled', reason: 'untold mismatch, shown ticked'});
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 1, untold: {'mismatch@painted': 1}}));
    });

    it('A NET ENDS IT: the book prints nothing — the tail is the net\'s to print, and the story says which net', () => {
      const story = WAVE.open();
      const tail = story.untoldBy('ceiling', 'ticked', 'start-bonus:visible-source');
      expect(tail).to.eq(' — story token:spec-wave untold ceiling, shown ticked');
      expect(said).to.deep.eq([]);
      expect(story.ended).to.deep.eq({is: 'untold', reason: 'ceiling', shown: 'ticked', page: 'painted', net: 'start-bonus:visible-source'});
      expect(story.scope.ended).to.deep.eq({how: 'expired', bound: 'start-bonus:visible-source — untold, shown ticked'});
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 1, untold: {'ceiling@painted': 1}}));
    });

    it('UNITS: the story stands until its LAST unit — told only if every unit was, late if one was', () => {
      const whole = WAVE.open({units: 3});
      whole.unit(transferTouchdown({born: 'painted', end: 'live'}, false));
      whole.unit(transferTouchdown({born: 'painted', end: 'moved', caughtUp: 'settle'}, false));
      expect(whole.ended, 'two of three').to.eq(undefined);
      whole.unit(transferTouchdown({born: 'painted', end: 'stand-in'}, false));
      expect(whole.ended).to.deep.eq({is: 'told', by: 'touchdown', late: true});
      const part = WAVE.open({units: 3});
      part.unit(transferTouchdown({born: 'painted', end: 'live'}, false));
      part.unit(transferTouchdown({born: 'painted', end: 'lost'}, false));
      part.unit(transferDegraded('no-destination'));
      expect(part.ended, 'the first unit that was not told names the story').to.deep.include({is: 'untold', reason: 'unlanded', shown: 'ticked'});
      expect(stories()).to.deep.eq(['[story] untold token:spec-wave — unlanded, shown ticked — 1 of 3 units told — absorbed in the air: its destination was gone on the approach']);
      // One word for the whole story tells every unit that had not ended — and never one that was already lost.
      const rest = WAVE.open({units: 2});
      rest.unit(transferDegraded('no-source'));
      expect(rest.told(ownersWord())).to.deep.include({is: 'untold', reason: 'no-source'});
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 3, told: {touchdown: 1}, late: 1, untold: {'unlanded@painted': 1, 'no-source@painted': 1}}));
      balanced('after three stories of units');
    });

    it('A FLIGHT\'S OWN PROOF of a page that gave it no time is read (planned, with its numbers) — and never covers a token lost otherwise', () => {
      const behind = 'the page gave the flight 640 of the 1900 ms since it left, and the whole of it is 700 ms';
      const caught = {born: 'painted', end: 'live', caughtUp: 'arc'} as const;
      const slow = WAVE.open({units: 2});
      slow.unit(transferTouchdown({born: 'painted', end: 'live'}, false));
      slow.unit(transferTouchdown({...caught, behindTheWall: behind}, false));
      expect(slow.ended).to.deep.include({is: 'untold', reason: 'safety', shown: 'snapped', page: 'starved', planned: behind});
      expect(causeOf(stories()[0], 'warn')).to.deep.include({cls: 'story/untold/token:spec-wave/safety', tier: 'planned'});
      // No proof (it was late to leave): the defect it was.
      const late = WAVE.open({units: 1});
      late.unit(transferTouchdown(caught, false));
      expect(late.ended).to.deep.include({is: 'untold', reason: 'safety', page: 'painted'});
      // One the page could not fly, and one whose place was gone: the second is the story's word.
      const both = WAVE.open({units: 2});
      both.unit(transferTouchdown({...caught, behindTheWall: behind}, false));
      both.unit(transferTouchdown({born: 'painted', end: 'lost'}, false));
      expect(both.ended).to.deep.include({is: 'untold', reason: 'unlanded', page: 'painted'});
    });

    it('A RE-PROMISE under one key while the story is OWED is the same story — once it tells, or is over, a new one', () => {
      const first = WAVE.open({key: 'bonus-gain', units: 2});
      const again = WAVE.open({key: 'bonus-gain', units: 1});
      expect(again, 'the same story deferring again').to.eq(first);
      expect(book().tally['token:spec-wave'].opened).to.eq(1);
      expect(SCENE.open({key: 'bonus-gain'}), 'a key is its class\'s').to.not.eq(first);
      first.unit(ownersWord());
      first.unit(ownersWord());
      expect(first.ended, 'its units were added: three are owed').to.eq(undefined);
      first.telling();
      const next = WAVE.open({key: 'bonus-gain'});
      expect(next, 'its motion is committed — a new promise is a new story, and the book ends nothing by itself').to.not.eq(first);
      expect(first.ended).to.eq(undefined);
      first.unit(ownersWord());
      next.told(ownersWord());
      expect(WAVE.open({key: 'bonus-gain'}), 'over: the key is free').to.not.eq(next);
      expect(book().tally['token:spec-wave']).to.deep.include({opened: 3, told: {edge: 2}});
      expect(book().open).to.deep.eq({'token:spec-wave': 1, 'scene:spec-scene': 1});
      balanced('after the re-promises');
    });

    it('THE PLAYER\'S CUT: its end state is read ONE PAINTED FRAME later — `cut unlanded` is a defect of its own', () => {
      const owner = consoleSessionScope().open('scene', 'spec-owner');
      let rail = 'held';
      const lost = WAVE.open({owner});
      lost.holds(() => {}, 'ticked'); // a release that does not put the truth back
      expect(lost.cut('hurry', () => rail === 'truth')).to.deep.eq({is: 'cut', by: 'hurry'});
      expect(said, 'never in the task of the cut').to.deep.eq([]);
      // The kernel's trace tells a cut from a told story: the scope did not complete its work, the player ended it.
      expect(lost.scope.ended).to.deep.eq({how: 'cancelled', reason: 'cut (hurry)'});
      clock.advance(16);
      expect(stories()).to.deep.eq(['[story] cut unlanded token:spec-wave — hurry, shown ticked — its end state had not landed a painted frame after the cut']);
      expect(causeOf(stories()[0], 'warn')).to.deep.include({cls: 'story/cut-unlanded/token:spec-wave', tier: 'defect'});
      // A cut whose end state landed says nothing; so does one with nothing to read.
      const landed = WAVE.open({owner});
      landed.holds(() => {
        rail = 'truth';
      }, 'ticked');
      landed.cut('hurry', () => rail === 'truth');
      WAVE.open({owner}).cut('collapse');
      clock.advance(100);
      expect(stories()).to.have.length(1);
      // …and a cut that took its owner with it (B out of the frame) judges nothing: there is no screen to read.
      const gone = WAVE.open({owner});
      gone.cut('back', () => false);
      owner.end();
      clock.advance(100);
      expect(stories()).to.have.length(1);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 4, cut: 4}));
    });

    it('ITS HOST IS TAKEN AWAY WHILE THE GAME GOES ON: untold host-gone — shown is what it held', () => {
      const owner = consoleSessionScope().open('scene', 'spec-owner');
      const held = WAVE.open({owner});
      let released = 0;
      held.holds(() => released++, 'ticked');
      const bare = SCENE.open({owner});
      owner.end();
      expect(held.ended).to.deep.eq({is: 'untold', reason: 'host-gone', shown: 'ticked', page: 'painted'});
      expect(bare.ended).to.deep.include({is: 'untold', reason: 'host-gone', shown: 'nothing'});
      expect(released).to.eq(1);
      expect(stories().sort()).to.have.length(2);
      expect(stories().find((line) => line.includes('token:spec-wave'))).to.match(
        /^\[story\] untold token:spec-wave — host-gone, shown ticked — «a spec wave flies to the rail»: its scope ended \(cancelled \(scene:spec-owner#\d+ done\)\) with no word of its teller$/);
      expect(causeOf(stories()[0], 'warn')?.tier).to.eq('defect');
      // A promise made under a host that is already gone is the same finding, at once.
      const late = WAVE.open({owner});
      expect(late.ended).to.deep.include({is: 'untold', reason: 'host-gone', shown: 'nothing'});
      balanced('after the host left');
    });

    it('…and that line is said while the lie still STANDS — what stood is what the record keeps (diagnostics law 16)', () => {
      const order: Array<string> = [];
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
        order.push('line');
      };
      const owner = consoleSessionScope().open('scene', 'spec-owner');
      const story = WAVE.open({owner});
      story.holds(() => order.push('the lie let go'), 'ticked');
      story.holds(() => order.push('the second lie let go'), 'ticked');
      story.guarantee(5_000, 'spec safety', () => order.push('its safety let go'), 'ticked');
      owner.end();
      expect(order, 'the verdict first, then every lie (the latest first), then its safeties').to.deep.eq(
        ['line', 'the second lie let go', 'the lie let go', 'its safety let go']);
      expect(stories()).to.have.length(1);
    });

    it('THE GAME SCREEN LEAVES: `cut left`, in silence — also a story whose host its own module took down inside the pass', () => {
      const owner = consoleSessionScope().open('scene', 'spec-owner');
      hostReset = () => owner.end();
      const hosted = WAVE.open({owner});
      const direct = SCENE.open();
      let released = 0;
      hosted.holds(() => released++, 'ticked');
      direct.holds(() => released++, 'snapped');
      leaveConsoleSession();
      expect(hosted.ended).to.deep.eq({is: 'cut', by: 'left'});
      expect(direct.ended).to.deep.eq({is: 'cut', by: 'left'});
      expect(released).to.eq(2);
      expect([...stories(), ...invariants()], 'a line printed because the player left is a false finding in every harvest').to.deep.eq([]);
      // The session that left keeps its last tally readable — its own ends are in it.
      expect(book().tally).to.deep.eq({'token:spec-wave': count({opened: 1, cut: 1}), 'scene:spec-scene': count({opened: 1, cut: 1})});
      expect(book().open).to.deep.eq({});
      // OUTSIDE the pass the same reset is a host taken away under a standing game — and is said.
      const again = consoleSessionScope().open('scene', 'spec-owner');
      const found = WAVE.open({owner: again});
      again.end();
      expect(found.ended).to.deep.include({is: 'untold', reason: 'host-gone'});
      expect(stories()).to.have.length(1);
    });

    it('…and a teller taken down inside the pass that says its own word («aborted», a door) is cut by the leave all the same', () => {
      const story = WAVE.open();
      hostReset = () => {
        story.untold('host-gone', 'ticked', 'the scene was aborted');
        WAVE.untold('no-source', 'ticked', 'its source left with the screen');
      };
      leaveConsoleSession();
      expect(story.ended).to.deep.eq({is: 'cut', by: 'left'});
      expect(said, 'true words, and it is the player who left').to.deep.eq([]);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 2, cut: 2}));
      expect(unbalanced(book().tally, book().open)).to.deep.eq([]);
    });

    it('…and a session that ends with no pass at all (a shell that died without its hooks) is the same leave', () => {
      const story = WAVE.open({owner: consoleSessionScope().open('scene', 'spec-owner')});
      let released = 0;
      story.holds(() => released++, 'ticked');
      endConsoleSession('a new session began over it');
      expect(story.ended).to.deep.eq({is: 'cut', by: 'left'});
      expect(released).to.eq(1);
      expect(said).to.deep.eq([]);
    });

    it('THE BOOK IS NOT A NET: a story nobody ended is NAMED once at its bound — and nothing is released', () => {
      const story = WAVE.open();
      let released = 0;
      story.holds(() => released++, 'ticked');
      clock.advance(STORY_BOUND_MS - 1_000);
      expect(said, 'inside its bound').to.deep.eq([]);
      clock.advance(2_000);
      expect(stories()).to.have.length(1);
      expect(stories()[0]).to.match(/^\[story\] never ended token:spec-wave — opened 60 s of painted time ago, telling: no — its teller never said how it ended; nothing was released$/);
      expect(causeOf(stories()[0], 'warn')).to.deep.include({cls: 'story/never-ended/token:spec-wave', tier: 'defect'});
      expect(released, 'the book lets nothing go').to.eq(0);
      expect(story.ended, 'the story stays open').to.eq(undefined);
      expect(story.scope.ended).to.eq(undefined);
      expect(book().open).to.deep.eq({'token:spec-wave': 1});
      // …and the page SAYS it named it — the word a harness's settle waits on (never a wall clock of its own).
      expect(book().named, 'named by its bound').to.deep.eq({'token:spec-wave': 1});
      balanced('after the bound spoke');
      clock.advance(5 * STORY_BOUND_MS);
      expect(stories(), 'said once').to.have.length(1);
      // Its teller's own word still ends it — once, as ever.
      expect(story.told(ownersWord())).to.deep.eq({is: 'told', by: 'edge'});
      expect(released).to.eq(1);
      expect(invariants()).to.deep.eq([]);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 1, told: {edge: 1}}));
      expect(book(), 'nothing standing is named').to.not.have.property('named');
    });

    it('…and its bound counts the time it was OWED: a stage the player keeps covered ages no story — and the page says it waits for them', () => {
      let covered: string | undefined = 'the sitting is not open — its plate is the door';
      const story = WAVE.open({stage: {coveredByPlayer: () => covered}});
      clock.advance(10 * STORY_BOUND_MS);
      expect(said, 'ten minutes of a plate nobody opened').to.deep.eq([]);
      expect(book().open).to.deep.eq({'token:spec-wave': 1});
      expect(book().aside, 'nobody owes it at this moment').to.deep.eq({'token:spec-wave': 1});
      covered = undefined;
      clock.advance(1_000);
      expect(book(), 'its turn has come: it is owed').to.not.have.property('aside');
      clock.advance(STORY_BOUND_MS - 3_000);
      expect(said, 'inside its bound').to.deep.eq([]);
      // (Covered again half-way through: the time does not count, and the proof is not whole any more.)
      covered = 'a card they read';
      clock.advance(STORY_BOUND_MS);
      expect(said).to.deep.eq([]);
      expect(book(), 'it was owed once: a harness waits for it').to.not.have.property('aside');
      covered = undefined;
      clock.advance(4_000);
      expect(stories(), 'a minute of its own time').to.have.length(1);
      expect(stories()[0]).to.match(/^\[story\] never ended token:spec-wave — /);
      expect(story.ended).to.eq(undefined);
    });

    it('…and its bound counts PAINTED time: a page that paints nothing ages no story', () => {
      const page = pausablePage();
      setFlowClock(page.clock);
      const story = WAVE.open({boundMs: 5_000});
      story.telling();
      clock.advance(10 * STORY_BOUND_MS);
      expect(said, 'ten minutes of a page nobody saw').to.deep.eq([]);
      page.resume();
      clock.advance(4_000);
      expect(said, 'four painted seconds of five').to.deep.eq([]);
      clock.advance(2_000);
      expect(stories()).to.have.length(1);
      expect(stories()[0]).to.match(/^\[story\] never ended token:spec-wave — opened 5 s of painted time ago, telling: yes — /);
      expect(story.ended).to.eq(undefined);
    });

    it('…and its bound is a CEILING: a slower motion setting lengthens it, a faster one never shortens it (invariant 18)', () => {
      try {
        setMotionSpeedPreset('calm');
        const calm = WAVE.open();
        clock.advance(STORY_BOUND_MS + 2_000);
        expect(said, 'the calm pace gives the story 30 % more').to.deep.eq([]);
        clock.advance(0.3 * STORY_BOUND_MS);
        expect(stories()).to.have.length(1);
        calm.told(ownersWord());
        setMotionSpeedPreset('swift');
        WAVE.open();
        clock.advance(STORY_BOUND_MS - 1_000);
        expect(stories(), 'the swift pace shortens the motion, never the ceiling over it').to.have.length(1);
        clock.advance(2_000);
        expect(stories()).to.have.length(2);
      } finally {
        setMotionSpeedPreset('standard');
        __resetMotionTokensForTesting();
      }
    });

    it('A SAFETY OF THE STORY\'S OWN: by its TIMER it is named — by the story\'s own end it lets go in silence', () => {
      const story = WAVE.open();
      let lie = 0;
      let safety = 0;
      story.holds(() => lie++, 'ticked');
      story.guarantee(2_600, 'the wave\'s touchdowns', () => safety++, 'snapped');
      clock.advance(2_599);
      expect([safety, lie]).to.deep.eq([0, 0]);
      clock.advance(2);
      expect([safety, lie], 'the release, then the story\'s end').to.deep.eq([1, 1]);
      expect(story.ended).to.deep.eq({is: 'untold', reason: 'safety', shown: 'snapped', page: 'painted', net: 'the wave\'s touchdowns'});
      expect(stories()).to.deep.eq(['[story] untold token:spec-wave — safety, shown snapped — the release «the wave\'s touchdowns» came due by its timer after 2600 ms']);
      // By the story's own end: the release, and not a word.
      const told = WAVE.open();
      let quiet = 0;
      told.guarantee(2_600, 'the wave\'s touchdowns', () => quiet++, 'snapped');
      told.told(ownersWord());
      clock.advance(5_000);
      expect(quiet).to.eq(1);
      // Disarmed (the thing it backs came by itself): never.
      const calm = WAVE.open();
      let never = 0;
      calm.guarantee(2_600, 'the wave\'s touchdowns', () => never++, 'snapped')();
      clock.advance(5_000);
      calm.told(ownersWord());
      expect(never).to.eq(0);
      expect(stories(), 'one line in all').to.have.length(1);
      // Asked of a story that is over: the release is not parked.
      let after = 0;
      told.guarantee(2_600, 'too late', () => after++, 'snapped');
      return Promise.resolve().then(() => expect(after).to.eq(1));
    });

    it('…its verdict may say the catch-up FINISHED the motion: told, late — and a release that ends the story itself stands', () => {
      const caught = WAVE.open();
      caught.guarantee(1_000, 'the flight\'s catch-up', () => {}, () => transferTouchdown({born: 'painted', end: 'live'}, false) as Told);
      clock.advance(1_001);
      expect(caught.ended).to.deep.eq({is: 'told', by: 'touchdown', late: true});
      // No verdict: untold, shown what the story held.
      const lost = WAVE.open();
      lost.holds(() => {}, 'appeared');
      lost.guarantee(1_000, 'the flight\'s catch-up', () => {}, () => undefined);
      clock.advance(1_001);
      expect(lost.ended).to.deep.include({is: 'untold', reason: 'safety', shown: 'appeared'});
      // The release said how it ended: that word stands — it is not a second end.
      const own = WAVE.open();
      own.guarantee(1_000, 'the flight\'s catch-up', () => own.untold('interrupted', 'snapped', 'the wave was torn down'), 'ticked');
      clock.advance(1_001);
      expect(own.ended).to.deep.include({is: 'untold', reason: 'interrupted'});
      expect(invariants()).to.deep.eq([]);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 3, told: {touchdown: 1}, late: 1, untold: {'safety@painted': 1, 'interrupted@painted': 1}}));
    });

    it('THE WRAPPED FORM: the body returns how the story ended — a throw ends it, a made-up end is named', async () => {
      const end = await WAVE.tell({}, (story) => story.told(ownersWord()));
      expect(end).to.deep.eq({is: 'told', by: 'edge'});
      let thrown: unknown;
      try {
        await WAVE.tell({}, (story) => {
          story.holds(() => {}, 'ticked');
          throw new Error('the stage piece unmounted mid-wave');
        });
      } catch (error) {
        thrown = error;
      }
      expect(thrown, 'the throw is the caller\'s to report').to.be.instanceOf(Error);
      expect(stories()).to.deep.eq(['[story] untold token:spec-wave — interrupted, shown ticked — its teller threw: the stage piece unmounted mid-wave']);
      const forged = await WAVE.tell({}, () => ({is: 'told', by: 'touchdown'}) as StoryEnd);
      expect(forged).to.deep.eq({is: 'told', by: 'touchdown'});
      expect(invariants()).to.have.length(1);
      expect(invariants()[0]).to.match(/^\[invariant\] story-book:forged-end — token:spec-wave — its teller returned «told \(touchdown\)» and the story was never ended/);
      expect(stories()[1], 'the story is over all the same — as what it was').to.contain('— host-gone, shown nothing —');
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 3, told: {edge: 1}, untold: {'interrupted@painted': 1, 'host-gone@painted': 1}}));
      balanced('after three wrapped stories');
    });

    it('THE PAGE\'S VERDICT is read over the story\'s own window — from its promise, or from its first committed motion', () => {
      const page = pausablePage();
      setFlowClock(page.clock);
      const owed = WAVE.open();
      const telling = WAVE.open();
      clock.advance(2_000);
      // Two seconds owed on a page that painted nothing: the story could not have been told.
      expect(owed.untold('ceiling', 'ticked', 'the release edge never came')).to.deep.include({is: 'untold', page: 'starved'});
      expect(stories()[0]).to.match(/ — ceiling, shown ticked — the release edge never came \(planned: the page gave the motion 0 of 2000 ms, /);
      expect(causeOf(stories()[0], 'warn')?.tier).to.eq('planned');
      // The page paints again, the motion is committed, and a second of it is painted: THIS one is a defect.
      page.resume();
      telling.telling();
      clock.advance(1_000);
      expect(telling.untold('interrupted', 'snapped', 'killed mid-air')).to.deep.eq({is: 'untold', reason: 'interrupted', shown: 'snapped', page: 'painted'});
      expect(causeOf(stories()[1], 'warn')?.tier).to.eq('defect');
      expect(book().tally['token:spec-wave'].untold).to.deep.eq({'ceiling@starved': 1, 'interrupted@painted': 1});
    });

    it('THE STAGE\'S COVER is a proof over the story\'s owed life: at the promise AND at the end, with no motion committed', () => {
      let cover: string | undefined = 'hand';
      const stage = {coveredByPlayer: () => cover};
      const covered = WAVE.open({stage});
      expect(covered.untold('covered', 'ticked', 'the hand stood over the opening'), 'skipped by the player').to.deep.eq({is: 'cut', by: 'look'});
      expect(stories()).to.deep.eq([]);
      // Open at the promise: the story could have been told before the player opened their screen.
      cover = undefined;
      const openAtFirst = WAVE.open({stage});
      cover = 'hand';
      expect(openAtFirst.untold('covered', 'ticked', 'x')).to.deep.include({page: 'painted'});
      // Its motion was committed: it had its stage.
      const begun = WAVE.open({stage});
      begun.telling();
      expect(begun.untold('interrupted', 'snapped', 'x')).to.deep.include({page: 'painted'});
      // The stage open again at the end.
      const openAtLast = WAVE.open({stage});
      cover = undefined;
      expect(openAtLast.untold('ceiling', 'ticked', 'x')).to.deep.include({page: 'painted'});
      expect(stories().map((line) => causeOf(line, 'warn')?.tier)).to.deep.eq(['defect', 'defect', 'defect']);
    });

    it('…and the cover is LOOKED AT over the whole owed life: a stage the player opened in between is no proof (law 23)', () => {
      let cover: string | undefined = 'hand';
      const stage = {coveredByPlayer: () => cover};
      // Covered at the promise and at the end — and OPEN for a second in between: the story could have been told.
      const opened = WAVE.open({stage});
      clock.advance(2_000);
      cover = undefined;
      clock.advance(1_000);
      cover = 'hand';
      clock.advance(2_000);
      expect(opened.untold('covered', 'ticked', 'the hand stood over the opening')).to.deep.include({page: 'painted'});
      expect(causeOf(stories()[0], 'warn')?.tier).to.eq('defect');
      // Covered at every look: the player's own time, and their cut.
      const kept = WAVE.open({stage});
      clock.advance(5_000);
      expect(kept.untold('covered', 'ticked', 'the hand stood over the opening')).to.deep.eq({is: 'cut', by: 'look'});
      expect(stories()).to.have.length(1);
      // The look is the story's own row of the wait table — and it ends with the story.
      const looked = WAVE.open({stage});
      expect(waitTable().filter((row) => row.owner === looked.scope.id).map((row) => row.what)).to.include(STORY_COVER_LOOK);
      looked.told(ownersWord());
      expect(waitTable().filter((row) => row.owner === looked.scope.id)).to.deep.eq([]);
      // A story whose stage stood OPEN at the promise is never looked at: nothing it does can prove a cover.
      cover = undefined;
      const open = WAVE.open({stage});
      expect(waitTable().filter((row) => row.owner === open.scope.id).map((row) => row.what)).to.not.include(STORY_COVER_LOOK);
    });

    it('…and the OWED life is the OWNER\'s time: a look the story WAITED on somebody else\'s is no look of it — the turn that came under the player\'s screen is the player\'s (the road the box\'s night pass, game 5122, raised)', () => {
      // THE ROAD: the promise waits its turn behind a presentation of its own press; the player opens a screen of their
      // own while it waits; the turn comes under that screen. Not one look found the stage OPEN.
      let cover: string | undefined;
      let waits: string | undefined = 'a scene of the same press holds the screen: tile-placement';
      const stage = {coveredByPlayer: () => cover, turn: (): StageTurn => (waits === undefined ? {open: 'its turn had come'} : {waits})};
      const under = WAVE.open({stage});
      expect(waitTable().filter((row) => row.owner === under.scope.id).map((row) => row.what), 'a wait keeps the proof standing: it is looked at').to.include(STORY_COVER_LOOK);
      clock.advance(2_000);
      cover = 'hand';
      clock.advance(500);
      waits = undefined;
      clock.advance(1_000);
      expect(under.untold('covered', 'ticked', 'the hand stood over the opening')).to.deep.eq({is: 'cut', by: 'look'});
      expect(stories()).to.deep.eq([]);
      // ITS TURN CAME ON AN OPEN STAGE before the player's screen stood over it: the story could have been told — no proof.
      cover = undefined;
      waits = 'a scene of the same press holds the screen: tile-placement';
      const turned = WAVE.open({stage});
      clock.advance(1_000);
      waits = undefined;
      clock.advance(1_000);
      cover = 'hand';
      clock.advance(1_000);
      expect(turned.untold('covered', 'ticked', 'the hand stood over the opening')).to.deep.include({page: 'painted'});
      // IT WAITED ALL ITS LIFE and was let go still waiting (a bound of its teller's): no cover stood at the end — no proof.
      cover = undefined;
      waits = 'the player reads the press\'s own verdict';
      const waited = WAVE.open({stage});
      clock.advance(11_000);
      expect(waited.untold('covered', 'ticked', 'the player read the press\'s own verdict too long')).to.deep.include({page: 'painted'});
      // A wait whose word THROWS is no wait: the look is the owner's — a proof is never kept on a word that threw.
      const throwing = WAVE.open({stage: {coveredByPlayer: () => undefined, turn: () => {
        throw new Error('spec: the stage broke');
      }}});
      expect(said.filter((line) => line.startsWith('[flow]') && line.includes('whose time the story waits on'))).to.have.length(1);
      expect(waitTable().filter((row) => row.owner === throwing.scope.id).map((row) => row.what)).to.not.include(STORY_COVER_LOOK);
      throwing.told(ownersWord());
      expect(stories().map((line) => causeOf(line, 'warn')?.tier)).to.deep.eq(['defect', 'defect']);
      expect(book().tally['token:spec-wave'].untold).to.deep.eq({'covered@painted': 2});
      expect(book().tally['token:spec-wave'].cut).to.eq(1);
    });

    /*
     * A BROKEN PROOF NAMES THE LOOK THAT BROKE IT. The box's night pass, game 5122: `[story] untold token:start-bonus —
     * covered, shown ticked — the player's «hand» (browse) stands over the opening`, a DEFECT — and nothing in it, or in
     * any artifact of the game, could say whether the story's turn had ever come before the player's screen stood over its
     * stage (a wait to the end, its proof read wrong) or came and was not taken (the product's). The record keeps the
     * FIRST open look — when, and the teller's words for it — and the defect's line carries them; a planned end and a
     * told story say nothing of it.
     */
    it('…and a proof that BROKE names its look in the defect\'s line: when the stage stood open, and the teller\'s words for it', () => {
      let cover: string | undefined;
      let turn: StageTurn = {waits: 'a scene of the same press holds the screen: planet-focus'};
      const stage = {coveredByPlayer: () => cover, turn: () => turn};
      // Its turn waits a second, then COMES on an open stage (the ends not seen) — a look of the owed life finds it open.
      const broke = WAVE.open({stage});
      clock.advance(1_000);
      turn = {open: 'its turn had come — its ends: ends unseen: shelf face faded'};
      clock.advance(250);
      // …and the player's screen stands over it after: the end is the player's cover, the proof is gone.
      cover = 'hand';
      clock.advance(500);
      expect(broke.untold('covered', 'ticked', 'the hand stood over the opening')).to.deep.include({page: 'painted'});
      expect(stories()[0]).to.eq('[story] untold token:spec-wave — covered, shown ticked — the hand stood over the opening — no proof of a cover: ' +
        'its stage stood open 1250 ms after the promise — its turn had come — its ends: ends unseen: shelf face faded');
      expect(causeOf(stories()[0], 'warn')).to.deep.include({cls: 'story/untold/token:spec-wave/covered', tier: 'defect'});
      // OPEN AT THE PROMISE, and a stage that has no words of its own: the look is named by its time alone.
      cover = undefined;
      const atOnce = WAVE.open({stage: {coveredByPlayer: () => cover}});
      cover = 'hand';
      expect(atOnce.untold('covered', 'ticked', 'the hand stood over the opening')).to.deep.include({page: 'painted'});
      expect(stories()[1]).to.eq('[story] untold token:spec-wave — covered, shown ticked — the hand stood over the opening — no proof of a cover: ' +
        'its stage stood open at the promise');
      // A PROOF THAT STOOD says nothing at all (the player's cut); a stage that never broke says nothing either.
      turn = {waits: 'a scene of the same press holds the screen: planet-focus'};
      const kept = WAVE.open({stage});
      clock.advance(500);
      expect(kept.untold('covered', 'ticked', 'the hand stood over the opening')).to.deep.eq({is: 'cut', by: 'look'});
      const told = WAVE.open({stage});
      told.told(ownersWord());
      expect(stories()).to.have.length(2);
      // …and a story that began to TELL lost its proof to its motion, not to a look: its line names no look.
      const telling = WAVE.open({stage});
      telling.telling();
      clock.advance(1_000);
      telling.untold('interrupted', 'snapped', 'killed mid-air');
      expect(stories()[2]).to.eq('[story] untold token:spec-wave — interrupted, shown snapped — killed mid-air');
      balanced('after the named looks');
    });

    it('THE BOTTLE: a measured story\'s layout reasons are blind — what is data is still judged', () => {
      setStoryWorld({layout: false});
      const blind = WAVE.open();
      expect(blind.untold('not-measured', 'appeared', 'every rect is 0×0')).to.deep.eq({is: 'blind', reason: 'not-measured'});
      expect(WAVE.open().untoldBy('ceiling', 'ticked', 'spec:net'), 'no tail for a story that was not judged').to.eq('');
      expect(said).to.deep.eq([]);
      expect(WAVE.open().untold('superseded', 'ticked', 'a newer view took its rows')).to.deep.include({is: 'untold', page: 'painted'});
      expect(SCENE.open().untold('no-source', 'appeared', 'no plate')).to.deep.include({is: 'untold'});
      expect(stories()).to.have.length(2);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 3, blind: 2, untold: {'superseded@painted': 1}}));
    });

    it('…a net\'s ceiling over the game\'s OWN state is judged there too — only a wait for a MEASURED end is blind (J1 § 3.5)', () => {
      setStoryWorld({layout: false});
      // The net says what its wait stood on: a rect / a painted pose (blind here), or the game's own state (judged).
      expect(WAVE.open().untoldBy('ceiling', 'ticked', 'spec:net', 'measured'), 'a wait for a measured end').to.eq('');
      expect(WAVE.open().untoldBy('ceiling', 'ticked', 'spec:net', 'logical')).to.eq(' — story token:spec-wave untold ceiling, shown ticked');
      expect(WAVE.tail('safety', 'ticked', {on: 'logical'})).to.eq(' — story token:spec-wave untold safety, shown ticked');
      expect(WAVE.tail('safety', 'ticked'), 'the door\'s default: a measured end').to.eq('');
      expect(said, 'the book prints nothing of a net\'s end').to.deep.eq([]);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 4, blind: 2, untold: {'ceiling@painted': 1, 'safety@painted': 1}}));
      balanced('after the nets of a world with no layout');
    });

    it('…and a measured story is never TOLD on a page with no layout: a landing there is made up — blind, never a told end', () => {
      setStoryWorld({layout: false});
      const flown = WAVE.open({units: 2});
      flown.unit(transferTouchdown({born: 'painted', end: 'live'}, false));
      flown.unit(transferTouchdown({born: 'painted', end: 'live'}, false));
      expect(flown.ended).to.deep.eq({is: 'blind', reason: 'told'});
      expect(WAVE.open().told(ownersWord())).to.deep.eq({is: 'blind', reason: 'told'});
      // A class that needs no layout is told as anywhere.
      expect(SCENE.open().told(ownersWord())).to.deep.eq({is: 'told', by: 'edge'});
      expect(said).to.deep.eq([]);
      expect(book().tally['token:spec-wave']).to.deep.eq(count({opened: 2, blind: 2}));
      balanced('after the made-up landings');
    });

    it('TELLING, and its beats: the scope says where the story stands', () => {
      const story = SCENE.open();
      story.telling();
      expect(story.scope.detail).to.eq('telling');
      story.advance('commit');
      story.advance('release');
      expect(story.beats).to.deep.eq(['commit', 'release']);
      expect(story.scope.detail).to.eq('telling · release');
      story.told(ownersWord());
      story.advance('unfold');
      expect(story.beats, 'a story that is over reaches no beat').to.deep.eq(['commit', 'release']);
    });

    it('A `Told` IS MINTED BY A WITNESS: a value cast into the type is the owner\'s word — and is said', () => {
      const story = WAVE.open();
      expect(story.told({by: 'touchdown'} as unknown as Told)).to.deep.eq({is: 'told', by: 'edge'});
      expect(invariants()).to.have.length(1);
      expect(invariants()[0]).to.match(/^\[invariant\] story-book:forged-told — token:spec-wave — /);
      expect(book().tally['token:spec-wave'].told, 'counted apart from every measured end').to.deep.eq({edge: 1});
    });

    it('an id that is not `<family>:<kebab-name>` is said where it is declared', () => {
      declareStory('token:Spec_2' as StoryId, {says: 'x', witness: 'edge', measured: false});
      expect(invariants()).to.have.length(1);
      expect(invariants()[0]).to.match(/^\[invariant\] story-book:bad-id — «token:Spec_2» is not <family>:<kebab-name>/);
    });
  });

  describe('the tally', () => {
    it('ARITHMETIC: opened = told + cut + design + blind + untold + open — after every step', () => {
      const steps: ReadonlyArray<() => void> = [
        () => WAVE.open().told(ownersWord()),
        () => WAVE.open().told(transferTouchdown({born: 'painted', end: 'live'}, false) as Told),
        () => WAVE.open().told(transferTouchdown({born: 'painted', end: 'live', caughtUp: 'settle'}, false) as Told),
        () => WAVE.open().cut('hurry'),
        () => WAVE.open().cut('back'),
        () => WAVE.design('fx-lite'),
        () => WAVE.open().design('reduced-motion'),
        () => WAVE.untold('mismatch', 'ticked', 'x'),
        () => WAVE.open().untold('mismatch', 'ticked', 'x'),
        () => WAVE.tail('safety', 'snapped'),
        () => WAVE.open().untoldBy('ceiling', 'ticked', 'spec:net'),
        () => WAVE.open(),
        () => WAVE.open({units: 2}).unit(ownersWord()),
        () => SCENE.open().told(ownersWord()),
      ];
      for (const [i, step] of steps.entries()) {
        step();
        balanced(`step ${i}`);
      }
      expect(book()).to.deep.eq({
        tally: {
          'token:spec-wave': count({
            opened: 13, told: {edge: 1, touchdown: 2}, late: 1, cut: 2, design: 2,
            untold: {'mismatch@painted': 2, 'safety@painted': 1, 'ceiling@painted': 1},
          }),
          'scene:spec-scene': count({opened: 1, told: {edge: 1}}),
        },
        open: {'token:spec-wave': 2},
        world: {layout: true},
      });
      // A reader's copy is its own: nothing it does reaches the book.
      book().tally['token:spec-wave'].opened = 99;
      expect(book().tally['token:spec-wave'].opened).to.eq(13);
    });

    it('THE TALLY IS ITS SESSION\'S: a new game session starts it over — a story that stands across it is carried as opened', () => {
      const pages = declareStory('surface:spec-menu', {says: 'a menu of the page', witness: 'edge', measured: false});
      const menu = pages.open({owner: consoleAppScope()});
      WAVE.open().told(ownersWord());
      WAVE.open();
      leaveConsoleSession();
      endConsoleSession('the game screen left');
      expect(menu.ended, 'the page\'s own story is not the game\'s to cut').to.eq(undefined);
      // …nor is it cut by a pass run while NO game screen stands (a rebuild's second leave, a spec).
      leaveConsoleSession();
      expect(menu.ended, 'a pass with no game session ends nothing of the page').to.eq(undefined);
      expect(book().tally['token:spec-wave'], 'the session that left is still readable').to.deep.eq(count({opened: 2, told: {edge: 1}, cut: 1}));
      beginConsoleSession();
      expect(book()).to.deep.eq({tally: {'surface:spec-menu': count({opened: 1})}, open: {'surface:spec-menu': 1}, world: {layout: true}});
      balanced('at the start of the next session');
      menu.told(ownersWord());
      expect(book().tally).to.deep.eq({'surface:spec-menu': count({opened: 1, told: {edge: 1}})});
    });

    it('the page reads it: `window.__conStories` is the snapshot, in every build', () => {
      const probe = (window as unknown as {__conStories?: unknown}).__conStories;
      expect(probe).to.eq(storyBookSnapshot);
      WAVE.untold('mismatch', 'ticked', 'x');
      expect((probe as typeof storyBookSnapshot)().tally['token:spec-wave'].untold).to.deep.eq({'mismatch@painted': 1});
    });
  });
});

describe('story witness — the transfer engine\'s own end verdict, read as a story\'s unit', () => {
  it('a `Told` is what a witness minted — and nothing else is', () => {
    expect(isTold(ownersWord())).to.eq(true);
    expect(ownersWord()).to.deep.include({by: 'edge'});
    expect(isTold({by: 'edge'})).to.eq(false);
    expect(isTold(undefined)).to.eq(false);
    expect(isTold(transferDegraded('no-source'))).to.eq(false);
  });

  it('TOLD is a flight born painted that landed on a painted end by its own touchdown — late when its settle was caught up', () => {
    for (const end of ['live', 'moved', 'stand-in'] as const) {
      const word = transferTouchdown({born: 'painted', end}, false);
      expect(isTold(word), end).to.eq(true);
      expect(word).to.deep.include({by: 'touchdown'});
      expect((word as Told).late, end).to.eq(undefined);
    }
    expect(transferTouchdown({born: 'painted', end: 'live', caughtUp: 'settle'}, false)).to.deep.include({by: 'touchdown', late: true});
  });

  it('every other end of a flight names itself — why, and what the player was shown instead', () => {
    const untold = (report: Parameters<typeof transferTouchdown>[0], safety = false) => {
      const word = transferTouchdown(report, safety);
      return isTold(word) ? 'told' : `${word.untold}, shown ${word.shown}`;
    };
    expect(untold({born: 'painted', end: 'live'}, true), 'released by the wave\'s safety, whatever its report says').to.eq('safety, shown ticked');
    expect(untold({born: 'unpainted'})).to.eq('no-source, shown ticked');
    expect(untold({born: 'painted', end: 'lost', caughtUp: 'unflown'})).to.eq('safety, shown ticked');
    expect(untold({born: 'painted', end: 'lost'})).to.eq('unlanded, shown ticked');
    expect(untold({born: 'painted', end: 'live', caughtUp: 'arc'})).to.eq('safety, shown snapped');
    expect(untold({born: 'painted', end: 'live', paintedUnder: [{at: 'approach', under: 'div.con-mandatory__ask'}]})).to.eq('unlanded, shown ticked');
    expect(transferTouchdown({born: 'painted', end: 'live', paintedUnder: [{at: 'approach', under: 'div.con-mandatory__ask'}]}, false))
      .to.deep.include({what: 'painted under div.con-mandatory__ask at the approach'});
  });

  it('A TOUCHDOWN ITS OWN FLIGHT NEVER RAN is never told: the guard that resolved its promise says how (CI run 45220695930 — «its timeline at 100 %»)', () => {
    const untold = (report: Parameters<typeof transferTouchdown>[0]) => {
      const word = transferTouchdown(report, false);
      return isTold(word) ? 'told' : `${word.untold}, shown ${word.shown}`;
    };
    // The guard ran out its ceiling with nothing to catch up — a chip gone from the layer, an arc complete whose touchdown
    // never ran: the counter ticked at the guard's word, never at a touchdown.
    expect(untold({born: 'painted', end: 'live', resolvedBy: 'ceiling'})).to.eq('safety, shown ticked');
    expect(untold({resolvedBy: 'ceiling'}), 'never even born').to.eq('safety, shown ticked');
    expect(transferTouchdown({born: 'painted', end: 'live', resolvedBy: 'ceiling'}, false)).to.deep.include(
      {what: 'its touchdown never ran: the flight\'s guard resolved it at its ceiling'});
    // The transfers were aborted under it (another module's story took the layer down), or the game screen left.
    expect(untold({born: 'painted', end: 'live', resolvedBy: 'abort'})).to.eq('interrupted, shown ticked');
    expect(untold({born: 'painted', end: 'live', resolvedBy: 'left'})).to.eq('interrupted, shown ticked');
    // …and a flight its own touchdown resolved is what it always was.
    expect(untold({born: 'painted', end: 'live'})).to.eq('told');
  });

  it('a token that was never FLOWN says the engine\'s reason in the book\'s words — the same word as the flight\'s own road', () => {
    const word = (why: Parameters<typeof transferDegraded>[0]) => `${transferDegraded(why).untold}, shown ${transferDegraded(why).shown}`;
    expect(word('no-source')).to.eq('no-source, shown ticked');
    expect(word('no-destination')).to.eq('no-destination, shown ticked');
    expect(word('no-stage')).to.eq('not-measured, shown ticked');
    // One incident, one word, by either road (`reportEnds` fires `onDegrade` for a flight its report already names).
    const flight = (report: Parameters<typeof transferTouchdown>[0], safety = false) => {
      const verdict = transferTouchdown(report, safety);
      return isTold(verdict) ? 'told' : `${verdict.untold}, shown ${verdict.shown}`;
    };
    expect(word('source-gone')).to.eq(flight({born: 'unpainted'}));
    expect(word('destination-gone')).to.eq(flight({born: 'painted', end: 'lost'}));
    expect(word('stalled')).to.eq(flight({born: 'painted'}, true));
  });
});
