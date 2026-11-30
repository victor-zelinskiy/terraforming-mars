/*
 * THE BOTTLE READS THE STORY BOOK (FREEZE ZERO, stage 8 — docs/claude/console/freeze-zero/PLAN.md § 8, «THE STORY IS
 * TOLD»; the book `src/client/console/story/storyBook.ts`).
 *
 * The bottle files every walk and every whole game with the page's story TALLY beside its records
 * (`ConsoleBottle.stories()` → `cause-classes/*.json` `stories` → `scripts/monkey-report.mjs` «THE STORIES»), so a pass
 * in the bottle is judged by the same conservation as a pass in a browser. What it CANNOT judge it says, as a number:
 * the bottle has no layout (jsdom — every rect 0×0, no animation clock, and a `synthetic` rect is made up, never
 * measured), and its HARNESS declares so (`bottlePage.ts` → `setStoryWorld({layout: false})`, before the application
 * mounts). A story of a class that needs layout to be told, ended for a reason such a page produces by itself, is
 * booked BLIND there — counted, never «told», never «untold», never a line. Everything that is data is judged as in a
 * browser: a mismatch, a host gone, a class that needs no layout, and that every story opened is ended.
 *
 *   1  the page's book is told «no layout» by the harness; blind for a measured layout reason, untold with its line
 *      (and the record's story key) for anything else
 *   2  a reload is a new page and its book a new book: the page it replaced is read first — its tally carried, its
 *      standing story counted where it stood, never «open at the end»
 *   3  a synthetic layout is no layout — and a told end there is no told end
 *   4  a net keeps its line: whether its record is the border's is the harness's to say, by the record (`layoutBlind`)
 */
import {expect} from 'chai';
import {bootBottle, ConsoleBottle} from './consoleBottle';
import {layoutBlind} from './layoutBlind';
import {bottleServer} from './bottleNode';

const FIXTURE = 'aerial-mappers';

describe('THE BOTTLE READS THE STORY BOOK — the page\'s tally, in a world its harness declares', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);

  let bottle: ConsoleBottle | undefined;
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.4242);
  });

  afterEach(async () => {
    await bottle?.dispose();
    bottle = undefined;
    restoreRandom?.();
    restoreRandom = undefined;
    bottleServer().reset();
  });

  it('1 · NO LAYOUT, SAID BY THE HARNESS: a measured story\'s layout reason is BLIND — counted, never a line; anything else is untold, with its line and its story key', async () => {
    bottle = await bootBottle(await bottleServer().bootFixture(FIXTURE));
    await bottle.advance(2_000);
    const book = bottle.pageModules.storyBook;
    expect(book.storyBookSnapshot().world, 'the page\'s own book was told it has no layout — before the application mounted').to.deep.eq({layout: false});
    expect(bottle.stories()).to.deep.include({read: 1, unread: 0, world: {layout: false}, unbalanced: [], openAtEnd: {}});

    const measured = book.declareStory('token:bottle-probe', {says: 'a probe of the bottle\'s book', witness: 'touchdown', measured: true});
    expect(measured.untold('no-source', 'ticked', 'a probe — no source on a page with no layout'), 'the door returns its reason all the same').to.eq('no-source');
    // …a reason no page produces by itself is judged here as anywhere,
    measured.untold('mismatch', 'ticked', 'a probe — the promise is not the applied view');
    // …and so is every reason of a class that needs no layout to be told.
    book.declareStory('scene:bottle-probe', {says: 'a probe', witness: 'edge', measured: false}).untold('no-source', 'nothing', 'a probe — it needs no layout');

    const s = bottle.stories();
    expect(s.tally['token:bottle-probe']).to.deep.include({opened: 2, blind: 1, untold: {'mismatch@painted': 1}});
    expect(s.tally['scene:bottle-probe']).to.deep.include({opened: 1, blind: 0, untold: {'no-source@painted': 1}});
    expect(s.unbalanced).to.deep.eq([]);
    // THE BLIND END SAYS NOTHING; the untold ones say ONE line each.
    expect(bottle.lines().filter((line) => line.includes('[story] ')).map((line) => /untold (\S+) — ([a-z-]+)/.exec(line)?.slice(1, 3).join('/')))
      .to.deep.eq(['token:bottle-probe/mismatch', 'scene:bottle-probe/no-source']);
    // …and the bottle's records carry what the shape table read of them — the report keys the story by it.
    const defects = bottle.liveness().defects.filter((d) => d.cls.startsWith('story/untold/'));
    expect(defects.map((d) => d.cls).sort()).to.deep.eq(['story/untold/scene:bottle-probe/no-source', 'story/untold/token:bottle-probe/mismatch']);
    expect(defects.find((d) => d.cls.includes('token:'))?.dims).to.deep.eq({story: 'token:bottle-probe', untold: 'mismatch', instead: 'ticked'});
  });

  it('2 · A RELOAD IS A NEW PAGE, ITS BOOK A NEW BOOK: the page it replaced is read first — its tally carried, its standing story counted where it stood', async () => {
    bottle = await bootBottle(await bottleServer().bootFixture(FIXTURE));
    await bottle.advance(2_000);
    const probe = bottle.pageModules.storyBook.declareStory('card:bottle-probe', {says: 'a probe', witness: 'edge', measured: false});
    probe.design('reduced-motion');
    probe.open();
    expect(bottle.stories().openAtEnd, 'a story that stands is open at the end of the page as it is now').to.deep.eq({'card:bottle-probe': 1});
    bottle = await bottle.reload();
    await bottle.advance(2_000);
    const s = bottle.stories();
    expect(s).to.deep.include({read: 2, unread: 0, unbalanced: []});
    expect(s.tally['card:bottle-probe']).to.deep.include({opened: 2, design: 1});
    expect(s.open, 'the story the old page took with it is counted where it stood').to.deep.eq({'card:bottle-probe': 1});
    expect(s.openAtEnd, 'the page that stands at the end opened nothing').to.deep.eq({});
  });

  it('4 · THE NET KEEPS ITS LINE, THE BORDER IS THE HARNESS\'s: a due whose story the book booked blind is the border\'s — the same due carrying a story the book judged is the bottle\'s to judge', () => {
    // (A book never makes a net go quiet: the presentation ledger prints its due either way. What decides the bottle's
    // judgement is the RECORD — a line with no story tail is the end the book could not judge; a tail is a judged end.)
    const DUE = 'presentation-ledger/story-due/bonus-gain';
    expect(layoutBlind(DUE, {owner: 'startBonusGain'}), 'its story booked blind — the record names none').to.eq(true);
    expect(layoutBlind(DUE, {story: 'token:start-bonus', untold: 'ceiling', instead: 'ticked'}), 'the game\'s own state — judged').to.eq(false);
    expect(layoutBlind('presentation-ledger/story-due/board-beat-park', {}), 'a row is its class\'s alone').to.eq(false);
    expect(layoutBlind('wait-graph/ceiling/reveal:take-turn', {story: 'card:x'}), 'a row that is not `unstoried` is its class whatever it carries').to.eq(true);
  });

  it('3 · A SYNTHETIC LAYOUT IS NO LAYOUT: a rect made up is not a rect measured', async () => {
    bottle = await bootBottle(await bottleServer().bootFixture(FIXTURE), {layout: 'synthetic'});
    await bottle.advance(2_000);
    const book = bottle.pageModules.storyBook;
    expect(book.storyBookSnapshot().world).to.deep.eq({layout: false});
    const probe = book.declareStory('token:bottle-probe', {says: 'a probe', witness: 'touchdown', measured: true});
    probe.untold('covered', 'ticked', 'a probe — a synthetic rect is no end');
    // …and a LANDING there is made up too: a flight that «touched down» on a synthetic rect is never a told end.
    const flown = probe.open();
    flown.unit(bottle.pageModules.storyWitness.transferTouchdown({born: 'painted', end: 'live'}, false));
    expect(flown.ended).to.deep.eq({is: 'blind', reason: 'told'});
    expect(bottle.stories().tally['token:bottle-probe']).to.deep.include({opened: 2, blind: 2, told: {}, untold: {}});
  });
});
