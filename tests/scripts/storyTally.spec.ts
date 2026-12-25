import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {emptyStoryCount, StoryCount, storyLine, storyNeverEndedLine, storyTail} from '../../src/common/diagnostics/stories';
import {
  declaredUntold, EXPECTS_UNTOLD, fileStories, isStoryRead, STORY_SETTLE_MS, StoryRead, storiesSettled, storyGuardVerdict, storyLineOf,
} from '../testing/storyTally';

/*
 * THE STORY TALLY AS THE HARNESS FILES IT (FREEZE ZERO, stage 8 — `tests/testing/storyTally.ts`): one pure module the
 * two harnesses share — the e2e fixture `storyGuard` (`tests/e2e/consoleTest.ts`: every page of a test, every document
 * of a page) and the bottle (`ConsoleBottle.stories()`: every page a reload replaced). It sums the documents' reads of
 * the book into the block a test files beside its records (`extra.stories`), and says why a test is red by it: an
 * untold story on a painted page nobody declared, a breach of the book, a story still open at the test's end, a
 * document whose book does not balance, an untold the book counted and no line said.
 */
const count = (over: Partial<StoryCount>): StoryCount => ({...emptyStoryCount(), ...over});
const read = (tally: Record<string, StoryCount>, open: Record<string, number> = {}, layout = true): StoryRead => ({tally, open, world: {layout}});
const UNTOLD = `[story] ${storyLine('token:start-bonus', 'ceiling', 'ticked', 'the rail ticked +3 with its chip')}`;
const CEILING = '[wait-graph] ceiling start-bonus:visible-source (startBonusGain: 4/6 ends unseen) — «the visible ends of the bonus gain» did not come in 4000 ms — the wait ended on its ceiling';

describe('the story tally as the harness files it', () => {
  it('THE DOCUMENTS ARE SUMMED: a reload is a document of its own — its tally counts, its open stories are conservation\'s, never «open at the end»', () => {
    const before = read({'token:start-bonus': count({opened: 2, told: {touchdown: 1}})}, {'token:start-bonus': 1});
    const after = read({'token:start-bonus': count({opened: 1, untold: {'ceiling@painted': 1}}), 'card:deal': count({opened: 1})}, {'card:deal': 1});
    const filed = fileStories([{read: before, atEnd: false}, {read: after, atEnd: true}], ['the renderer crashed'], {layout: true});
    expect(filed).to.deep.include({read: 2, unread: 1, unreadWhy: ['the renderer crashed'], world: {layout: true}, unbalanced: []});
    expect(filed.tally['token:start-bonus']).to.deep.eq(count({opened: 3, told: {touchdown: 1}, untold: {'ceiling@painted': 1}}));
    expect(filed.open, 'every document\'s standing stories — the identity\'s own term').to.deep.eq({'token:start-bonus': 1, 'card:deal': 1});
    expect(filed.openAtEnd, 'only what stood when the TEST ended').to.deep.eq({'card:deal': 1});
    // The world is the HARNESS's declaration (the bottle says «no layout»): a page that booked a measured story blind
    // where it had one is found by that difference (the report's «blind where the page has layout»).
    expect(fileStories([{read: read({}, {}, false), atEnd: true}], [], {layout: true}).world).to.deep.eq({layout: true});
  });

  it('CONSERVATION IS EACH DOCUMENT\'s: two documents whose faults cancel in the sum are both named', () => {
    // (One document lost an end, the next one counted an end it never opened: the sum balances, neither page does.)
    const lost = read({'token:start-bonus': count({opened: 2, told: {touchdown: 1}})});
    const forged = read({'token:start-bonus': count({opened: 0, cut: 1})});
    expect(fileStories([{read: lost, atEnd: false}, {read: forged, atEnd: true}], [], {layout: true}).unbalanced).to.deep.eq(['token:start-bonus']);
  });

  it('a reader never trusts the page: what is not the book\'s snapshot is no read', () => {
    expect(isStoryRead(read({'card:deal': count({opened: 1, told: {touchdown: 1}})}))).to.eq(true);
    for (const junk of [null, undefined, 3, {}, {tally: 3, open: {}, world: {layout: true}}, {tally: {}, open: {}, world: {}},
      {tally: {'card:deal': {opened: '1'}}, open: {}, world: {layout: true}}, {tally: {}, open: {'card:deal': 'x'}, world: {layout: true}}]) {
      expect(isStoryRead(junk), JSON.stringify(junk)).to.eq(false);
    }
  });

  it('a line is a story\'s when the shape table says so: an untold (its own line or a net\'s tail), a breach of the book — nothing else', () => {
    expect(storyLineOf(UNTOLD, 'warn')).to.deep.include({tier: 'defect', story: 'story/untold/token:start-bonus/ceiling', cls: 'story/untold/token:start-bonus/ceiling'});
    const planned = `[story] ${storyLine('token:start-bonus', 'covered', 'ticked', 'x', 'the player\'s own screen stood over its stage at every look')}`;
    expect(storyLineOf(planned, 'warn')).to.deep.include({tier: 'planned', story: 'story/untold/token:start-bonus/covered'});
    // THE NET KEEPS ITS CLASS AND ITS TIER — the story is the line's second key.
    expect(storyLineOf(`${CEILING}${storyTail('token:start-bonus', 'ceiling', 'ticked')}`, 'warn')).to.deep.include({
      tier: 'defect', cls: 'wait-graph/ceiling/start-bonus:visible-source', story: 'story/untold/token:start-bonus/ceiling',
    });
    expect(storyLineOf(`[story] ${storyNeverEndedLine('token:start-bonus', 61_000, true)}`, 'warn')).to.deep.include({breach: true, cls: 'story/never-ended/token:start-bonus'});
    expect(storyLineOf('[invariant] story-book:ended-twice:token:start-bonus — first told (touchdown), then untold (ceiling) — a story ends exactly once', 'warn'))
      .to.deep.include({breach: true});
    for (const none of [CEILING, '[presentation-ledger] story «board-beat-park» degraded after 30s — the release edge never came — {"watchable":true}',
      '[invariant] start-flight:no-source — the corporation was not carried', '[console] a story untold ceiling, shown ticked']) {
      expect(storyLineOf(none, 'warn'), none).to.eq(undefined);
    }
  });

  it('a spec that tells a story untold ON PURPOSE declares it — `<story>/<reason> — <why>`, or the declaration itself is refused', () => {
    const {declared, refused} = declaredUntold([
      {type: EXPECTS_UNTOLD, description: 'token:start-bonus/ceiling — the spec covers the start until the due'},
      {type: EXPECTS_UNTOLD, description: 'token:start-bonus/slow — a word outside the closed list'},
      {type: EXPECTS_UNTOLD, description: 'start-bonus/ceiling — no family'},
      {type: EXPECTS_UNTOLD, description: 'token:start-bonus/covered'},
      {type: 'expects-liveness-stall', description: 'card:deal/no-source — another door\'s'},
    ]);
    expect([...declared]).to.deep.eq(['story/untold/token:start-bonus/ceiling']);
    expect(refused).to.deep.eq([
      'token:start-bonus/slow — a word outside the closed list', 'start-bonus/ceiling — no family', 'token:start-bonus/covered',
    ]);
  });

  describe('THE GUARD\'s VERDICT — why a test is red by its stories', () => {
    const healthy = fileStories([{read: read({'token:start-bonus': count({opened: 2, told: {touchdown: 1}, cut: 1})}), atEnd: true}], [], {layout: true});
    const none = new Set<string>();

    it('a healthy test is green: every story told, cut or by design, nothing said', () => {
      expect(storyGuardVerdict(healthy, [], none)).to.deep.eq([]);
    });

    it('an UNTOLD story on a painted page nobody declared is red — declared, or planned by the book\'s proof, it is not', () => {
      const filed = fileStories([{read: read({'token:start-bonus': count({opened: 1, untold: {'ceiling@painted': 1}})}), atEnd: true}], [], {layout: true});
      const line = storyLineOf(UNTOLD, 'warn');
      expect(storyGuardVerdict(filed, [line!], none)).to.deep.eq([`untold on a painted page, undeclared — ${UNTOLD}`]);
      expect(storyGuardVerdict(filed, [line!], new Set(['story/untold/token:start-bonus/ceiling']))).to.deep.eq([]);
      const planned = storyLineOf(`[story] ${storyLine('token:start-bonus', 'ceiling', 'ticked', 'x', 'the page gave the motion 33 of 1780 ms')}`, 'warn');
      expect(storyGuardVerdict(filed, [planned!], none)).to.deep.eq([]);
      // …and a NET's line that says which story it cut is that story's untold — red the same way.
      const tailed = `${CEILING}${storyTail('token:start-bonus', 'ceiling', 'ticked')}`;
      expect(storyGuardVerdict(filed, [storyLineOf(tailed, 'warn')!], none)).to.deep.eq([`untold on a painted page, undeclared — ${tailed}`]);
    });

    it('a BREACH of the book is red whatever was declared: a story that never ended, a cut whose end state never landed, a story ended twice', () => {
      const never = `[story] ${storyNeverEndedLine('token:start-bonus', 61_000, false)}`;
      const twice = '[invariant] story-book:ended-twice:token:start-bonus — first told (touchdown), then untold (ceiling)';
      expect(storyGuardVerdict(healthy, [storyLineOf(never, 'warn')!, storyLineOf(twice, 'warn')!], new Set(['story/untold/token:start-bonus/ceiling'])))
        .to.deep.eq([`the book broke — ${never}`, `the book broke — ${twice}`]);
    });

    it('a story STILL OPEN at the test\'s end is red; one open at a document the spec itself reloaded is not', () => {
      const open = fileStories([{read: read({'card:deal': count({opened: 1})}, {'card:deal': 1}), atEnd: true}], [], {layout: true});
      expect(storyGuardVerdict(open, [], none)).to.deep.eq(['left open at the end of the test — card:deal ×1']);
      const reloaded = fileStories([{read: read({'card:deal': count({opened: 1})}, {'card:deal': 1}), atEnd: false}], [], {layout: true});
      expect(storyGuardVerdict(reloaded, [], none)).to.deep.eq([]);
    });

    it('a document whose book does NOT BALANCE is red by the class', () => {
      const off = fileStories([{read: read({'token:start-bonus': count({opened: 2, told: {touchdown: 1}})}), atEnd: true}], [], {layout: true});
      expect(storyGuardVerdict(off, [], none)).to.deep.eq(['the book does not balance — token:start-bonus: opened is not told + cut + design + blind + untold + open']);
    });

    it('an untold the book COUNTED and no line SAID is red — the silent untold (a net that swallowed the tail); a line no page counted is not', () => {
      const silent = fileStories([{read: read({'token:start-bonus': count({opened: 2, untold: {'ceiling@painted': 1, 'ceiling@starved': 1}})}), atEnd: true}], [], {layout: true});
      const said = storyLineOf(UNTOLD, 'warn')!;
      expect(storyGuardVerdict(silent, [said], new Set(['story/untold/token:start-bonus/ceiling'])))
        .to.deep.eq(['untold and said by no line — story/untold/token:start-bonus/ceiling: the book counted 2, the lines said 1']);
      // (A line of a page whose book never counted it — a page that crashed, a planted control — is the line's red, never this.)
      expect(storyGuardVerdict(healthy, [said], new Set(['story/untold/token:start-bonus/ceiling']))).to.deep.eq([]);
    });

    it('a measured story booked BLIND on a page whose harness declared layout is red — only the bottle is blind', () => {
      const blind = read({'token:start-bonus': count({opened: 2, blind: 2})});
      expect(storyGuardVerdict(fileStories([{read: blind, atEnd: true}], [], {layout: true}), [], none))
        .to.deep.eq(['booked blind on a page that has layout — token:start-bonus ×2 (only the bottle is blind: its harness says so)']);
      expect(storyGuardVerdict(fileStories([{read: blind, atEnd: true}], [], {layout: false}), [], none), 'the bottle').to.deep.eq([]);
    });

    it('a declaration that names no story class is refused — a red, never a quiet pass', () => {
      expect(storyGuardVerdict(healthy, [], none, ['token:start-bonus/slow — x'])).to.deep.eq(['a declaration that names no story class — «token:start-bonus/slow — x» (expects-untold: `<story>/<reason> — <why>`)']);
    });
  });

  it('THE SETTLE ENDS ON THE BOOK\'S OWN WORD: a story stands until it ENDS or its book NAMES it — never a wall clock of the harness\'s', () => {
    // The book's bound counts PAINTED time, scaled up by a calmer motion setting: a harness that waited its own 60 s of
    // the wall called «open» a story the book still gave its time (a `calm` page, a starved renderer).
    expect(storiesSettled(read({}, {})), 'nothing stands').to.eq(true);
    expect(storiesSettled(read({'token:start-bonus': count({opened: 1})}, {'token:start-bonus': 1})), 'a story stands, unnamed').to.eq(false);
    expect(storiesSettled({...read({'token:start-bonus': count({opened: 2})}, {'token:start-bonus': 2}), named: {'token:start-bonus': 1}}),
      'one of two named — the other is still the book\'s').to.eq(false);
    expect(storiesSettled({...read({'token:start-bonus': count({opened: 1})}, {'token:start-bonus': 1}), named: {'token:start-bonus': 1}}),
      'named by its book: nothing more to wait for — the verdict reads it as it stands').to.eq(true);
    // …and one that waits for the PLAYER (a plate nobody opened) is nobody's debt: neither waited for nor «left open».
    const plate = {...read({'token:start-bonus': count({opened: 2})}, {'token:start-bonus': 2}), aside: {'token:start-bonus': 1}};
    expect(storiesSettled(plate), 'the other one is still owed').to.eq(false);
    expect(storiesSettled({...plate, aside: {'token:start-bonus': 2}})).to.eq(true);
    expect(isStoryRead(plate)).to.eq(true);
    expect(fileStories([{read: plate, atEnd: true}], [], {layout: true}).openAtEnd).to.deep.eq({'token:start-bonus': 1});
    expect(fileStories([{read: {...plate, aside: {'token:start-bonus': 2}}, atEnd: true}], [], {layout: true})).to.deep.include({openAtEnd: {}, unbalanced: []});
    expect(storiesSettled(null), 'no book on the page: nothing to wait for').to.eq(true);
  });

  it('…and the settle\'s WALL CAP only bounds a page that does not paint: never shorter than the book\'s bound at its calmest pace', () => {
    const book = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'client', 'console', 'story', 'storyBook.ts'), 'utf8');
    const bound = /export const STORY_BOUND_MS = ([\d_]+);/.exec(book);
    expect(bound, 'the book declares its bound').to.not.eq(null);
    const tokens = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'client', 'components', 'motion', 'motionTokens.ts'), 'utf8');
    const calm = /\n {2}calm: ([\d.]+),/.exec(tokens);
    expect(calm, 'the calm pace is declared').to.not.eq(null);
    expect(STORY_SETTLE_MS, 'the cap outlasts the book\'s bound on the calmest pace (its ceiling scales up — motionCeilingMs)')
      .to.be.at.least(Number(bound![1].replace(/_/g, '')) * Number(calm![1]));
    // The fixture's page-side wait reads the very same word (it cannot import — it runs in the page).
    const fixture = fs.readFileSync(path.join(__dirname, '..', 'e2e', 'consoleTest.ts'), 'utf8');
    expect(fixture, 'the page-side settle reads `named`').to.match(/function settlePageStories[\s\S]*?named[\s\S]*?timeout: STORY_SETTLE_MS/);
  });
});
