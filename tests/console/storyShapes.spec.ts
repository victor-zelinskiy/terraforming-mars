import {expect} from 'chai';
import {causeOf, causePart} from '@/common/diagnostics/cause';
import {DIAG_FAMILIES} from '@/common/diagnostics/classify';
import {DiagJournal} from '@/common/diagnostics/journal';
import {DIAG_SHAPES, quietRows, shapeOf} from '@/common/diagnostics/shapes';
import {
  DESIGN_MODES, LAYOUT_REASONS, PLAYER_CUTS, STORY_FAMILIES, STORY_INSTEADS, STORY_PAGES, STORY_UNTOLD_SHAPE, StoryId, StoryTally,
  UNTOLD_REASONS, WITNESS_KINDS, emptyStoryCount, isStoryId, readUntoldColumn, storyClassOf, storyCutUnlandedLine, storyEnds,
  storyFamilyOf, storyLine, storyNeverEndedLine, storyTail, storyTailOf, unbalanced, untoldColumn,
} from '@/common/diagnostics/stories';

/*
 * THE STORY BOOK's WORDS AND ITS LINE (FREEZE ZERO, stage 8 — docs/claude/console/freeze-zero/PLAN.md § 8, «THE STORY
 * IS TOLD»; `src/common/diagnostics/stories.ts`).
 *
 * A presentation the product promised and did not tell reached nobody: its line was a NOTE (never a class, never a
 * tier, never an event) or stood behind a build flag. The book says it in ONE grammar —
 *
 *   [story] untold <story> — <reason>, shown <instead> — <what>
 *
 * — a line of the family `story`, kind `integrity`, class `story/untold/<story>/<reason>`, a DEFECT in every build. A
 * NET that cut a story keeps ITS line, ITS family and ITS class and gains the typed tail
 * `— story <story> untold <reason>, shown <instead>`: one incident is one record, and the story is that record's second
 * key (`storyClassOf`).
 *
 * What is pinned here: the grammar round-trips for every member of the closed vocabulary; every reason × instead prints
 * a line the classifier files as the defect row; the tail is read on a line of any family and never moves that line's
 * own class or tier; `planned` is only what the book's own proof wrote into the line; the tally's identity.
 */
const SAMPLES: ReadonlyArray<StoryId> = STORY_FAMILIES.map((family) => `${family}:spec-story` as StoryId);

describe('story shapes — a closed vocabulary, each word a word of the class', () => {
  it('every word is lower-case kebab: it survives the class\'s own normalisation unchanged', () => {
    for (const word of [...STORY_FAMILIES, ...UNTOLD_REASONS, ...STORY_INSTEADS, ...PLAYER_CUTS, ...DESIGN_MODES, ...WITNESS_KINDS, ...STORY_PAGES]) {
      expect(word, word).to.match(/^[a-z]+(?:-[a-z]+)*$/);
      expect(causePart(word), word).to.eq(word);
    }
    expect(new Set(UNTOLD_REASONS).size, 'no reason twice').to.eq(UNTOLD_REASONS.length);
    expect(new Set(STORY_INSTEADS).size, 'no «instead» twice').to.eq(STORY_INSTEADS.length);
  });

  it('a story id is `<family>:<kebab-name>` — FIXED words, with nothing a class would rewrite', () => {
    for (const id of SAMPLES) {
      expect(isStoryId(id), id).to.eq(true);
      expect(causePart(id), 'the id IS its word of the class').to.eq(id);
    }
    expect(isStoryId('token:start-bonus')).to.eq(true);
    expect(storyFamilyOf('token:start-bonus')).to.eq('token');
    // No family, an unknown family, a digit (the class would print `N`), a capital, a run number, a second colon.
    for (const bad of ['start-bonus', 'sheet:play-result', 'token:take-2', 'token:Start', 'token:start-bonus#3', 'token:', 'token:a:b', 'token:-a', 'token:a-']) {
      expect(isStoryId(bad), bad).to.eq(false);
    }
    expect(storyFamilyOf('sheet:play-result')).to.eq(undefined);
  });

  it('the reasons a page with NO LAYOUT produces by itself are named — and the four it still judges are not among them', () => {
    expect([...LAYOUT_REASONS].sort()).to.deep.eq(['ceiling', 'covered', 'no-destination', 'no-source', 'not-measured', 'safety', 'unlanded']);
    for (const judged of ['mismatch', 'interrupted', 'host-gone', 'superseded'] as const) {
      expect(LAYOUT_REASONS.has(judged), judged).to.eq(false);
    }
  });
});

describe('story shapes — the book\'s own line', () => {
  it('`story` is an INTEGRITY family with rows of its own, and not one of them is quiet', () => {
    expect(DIAG_FAMILIES.get('story')).to.eq('integrity');
    expect((DIAG_SHAPES.story ?? []).map((row) => row.name)).to.deep.eq(['untold', 'never-ended', 'cut-unlanded']);
    expect(quietRows().filter((row) => row.id.startsWith('story/')), 'no row of the family is `planned` / `info` by itself').to.deep.eq([]);
  });

  it('EVERY reason × instead prints a line the classifier files as THE DEFECT ROW — class `story/untold/<story>/<reason>`', () => {
    let lines = 0;
    for (const id of SAMPLES) {
      for (const reason of UNTOLD_REASONS) {
        for (const shown of STORY_INSTEADS) {
          const line = `[story] ${storyLine(id, reason, shown, 'megacredits promised +3, applied +0')}`;
          const cause = causeOf(line, 'warn');
          expect(cause, line).to.deep.include({shape: STORY_UNTOLD_SHAPE, tier: 'defect', cls: `story/untold/${id}/${reason}`});
          expect(cause?.dims, line).to.deep.eq({story: id, untold: reason, instead: shown});
          expect(storyClassOf(cause as NonNullable<typeof cause>), 'the record\'s story class is its own class').to.eq(cause?.cls);
          lines++;
        }
      }
    }
    expect(lines).to.eq(SAMPLES.length * UNTOLD_REASONS.length * STORY_INSTEADS.length);
  });

  it('the line as the design writes it, word for word', () => {
    expect(storyLine('token:rail-reward', 'mismatch', 'ticked', 'Standard Technology: megacredits promised +3, applied +0'))
      .to.eq('untold token:rail-reward — mismatch, shown ticked — Standard Technology: megacredits promised +3, applied +0');
    expect(storyLine('card:start-emerge', 'no-source', 'appeared', 'no connected face in the seat', 'the page gave the motion 300 of 5200 ms'))
      .to.eq('untold card:start-emerge — no-source, shown appeared — no connected face in the seat (planned: the page gave the motion 300 of 5200 ms)');
    // Nothing to add is nothing printed — never a dangling dash.
    expect(storyLine('scene:colony-trade', 'host-gone', 'nothing', '')).to.eq('untold scene:colony-trade — host-gone, shown nothing');
  });

  it('PLANNED IS THE BOOK\'S PROOF IN THE LINE — and nothing a teller writes into its own words can say it', () => {
    const planned = causeOf(`[story] ${storyLine('token:start-bonus', 'ceiling', 'ticked', 'the release edge never came', 'the page gave the motion 33 of 1780 ms, 2 frame gaps over 500 ms')}`, 'warn');
    expect(planned).to.deep.include({tier: 'planned', cls: 'story/untold/token:start-bonus/ceiling'});
    // A reason with a bracket of its own would end the line's `(planned: …)` early for every reader: taken out.
    expect(storyLine('token:start-bonus', 'ceiling', 'ticked', 'x', 'covered by (con-hand)')).to.match(/ \(planned: covered by con-hand\)$/);
    // A teller's own sentence that ends «(planned: …)» is NOT a planned line (law 23: a planned verdict is proof, never a declaration).
    const forged = `[story] ${storyLine('token:start-bonus', 'covered', 'ticked', 'the hand stood over it (planned: the player was reading)')}`;
    expect(causeOf(forged, 'warn')?.tier, forged).to.eq('defect');
    // …and a line is ONE line: what a teller hands over cannot push the verdict onto a second one.
    expect(storyLine('token:start-bonus', 'covered', 'ticked', 'two\nlines')).to.not.contain('\n');
  });

  it('ONE CAUSE — ONE RECORD: the same story untold for the same reason is one record whatever its words; another reason is another', () => {
    const j = new DiagJournal({runtime: 'page', session: 's1', build: '1.2.9'});
    const first = j.ingest({at: 1_000, level: 'warn', text: `[story] ${storyLine('token:rail-reward', 'mismatch', 'ticked', 'Standard Technology: megacredits promised +3, applied +0')}`});
    const again = j.ingest({at: 2_000, level: 'warn', text: `[story] ${storyLine('token:rail-reward', 'mismatch', 'ticked', 'Pets: animals promised +1, applied +0')}`});
    const other = j.ingest({at: 3_000, level: 'warn', text: `[story] ${storyLine('token:rail-reward', 'no-source', 'ticked', 'no face to be born on')}`});
    expect(first).to.deep.include({change: 'new'});
    expect(first.entry).to.deep.include({kind: 'integrity', family: 'story'});
    expect(again.change).to.eq('update');
    expect(again.entry.id).to.eq(first.entry.id);
    expect(other.change).to.eq('new');
    expect(j.entries().length).to.eq(2);
  });

  it('the two breaches of the book are defects of their own class, one per story', () => {
    const never = causeOf(`[story] ${storyNeverEndedLine('token:start-bonus', 61_240, false)}`, 'warn');
    expect(never).to.deep.include({shape: 'story/never-ended', tier: 'defect', cls: 'story/never-ended/token:start-bonus'});
    expect(never?.dims).to.deep.eq({story: 'token:start-bonus'});
    expect(storyNeverEndedLine('token:start-bonus', 61_240, true)).to.eq(
      'never ended token:start-bonus — opened 61 s of painted time ago, telling: yes — its teller never said how it ended; nothing was released');
    const unlanded = causeOf(`[story] ${storyCutUnlandedLine('card:reaction', 'hurry', 'ticked', 'the rows still read the held value')}`, 'warn');
    expect(unlanded).to.deep.include({shape: 'story/cut-unlanded', tier: 'defect', cls: 'story/cut-unlanded/card:reaction'});
    expect(unlanded?.dims).to.deep.eq({story: 'card:reaction', by: 'hurry', instead: 'ticked'});
    // Neither is «a story untold»: the gate keys on the untold classes alone.
    expect(storyClassOf(never as NonNullable<typeof never>)).to.eq(undefined);
    expect(storyClassOf(unlanded as NonNullable<typeof unlanded>)).to.eq(undefined);
  });

  it('a line of the family no row matches is filed by its family — never merged into a story\'s class', () => {
    expect(shapeOf('[story] something nobody declared')).to.deep.include({id: 'story/unshaped', unshaped: true, tier: 'defect'});
  });
});

describe('story shapes — a net\'s line gains the typed tail', () => {
  const TAIL = storyTail('token:start-bonus', 'ceiling', 'ticked');
  const CEILING = '[wait-graph] ceiling start-bonus:visible-source (startBonusGain: 4/6 ends unseen) — «the visible ends of the bonus gain» did not come in 4000 ms — the wait ended on its ceiling';

  it('the tail round-trips for every reason × instead, on every family of story', () => {
    expect(TAIL).to.eq(' — story token:start-bonus untold ceiling, shown ticked');
    for (const id of SAMPLES) {
      for (const reason of UNTOLD_REASONS) {
        for (const shown of STORY_INSTEADS) {
          expect(storyTailOf(`anything a net says${storyTail(id, reason, shown)}`), `${id} ${reason} ${shown}`).to.deep.eq({story: id, reason, shown});
          expect(storyTailOf(`anything a net says${storyTail(id, reason, shown)} (planned: the page gave the motion 3 of 900 ms)`)).to.deep.eq({story: id, reason, shown});
        }
      }
    }
  });

  it('THE NET KEEPS ITS LINE, ITS CLASS AND ITS TIER — the story is a second key on the same record', () => {
    const bare = causeOf(CEILING, 'warn');
    const tailed = causeOf(`${CEILING}${TAIL}`, 'warn');
    expect(tailed).to.deep.include({cls: bare?.cls, shape: 'wait-graph/ceiling', tier: 'defect'});
    expect(tailed?.cls).to.eq('wait-graph/ceiling/start-bonus:visible-source');
    expect(tailed?.dims).to.deep.include({owner: 'startBonusGain', story: 'token:start-bonus', untold: 'ceiling', instead: 'ticked'});
    expect(storyClassOf(tailed as NonNullable<typeof tailed>)).to.eq('story/untold/token:start-bonus/ceiling');
    // …and it is the very class the book's own line of that story and reason is filed under.
    expect(storyClassOf(tailed as NonNullable<typeof tailed>)).to.eq(causeOf(`[story] ${storyLine('token:start-bonus', 'ceiling', 'ticked', 'x')}`, 'warn')?.cls);
    expect(storyClassOf(bare as NonNullable<typeof bare>), 'a line that names no story has no story class').to.eq(undefined);
  });

  it('a tail BEFORE the line\'s own `(planned: …)` leaves the planned reading intact — in every family that has one', () => {
    const planned = ' (planned: the page gave the motion 33 of 1780 ms, 2 frame gaps over 500 ms — a motion cannot keep its bound on a page that does not paint)';
    const wait = causeOf(`${CEILING}${TAIL}${planned}`, 'warn');
    expect(wait).to.deep.include({tier: 'planned', cls: 'wait-graph/ceiling/start-bonus:visible-source'});
    expect(wait?.dims.story).to.eq('token:start-bonus');
    const hold = causeOf(`[animation-hold] "colony-trade" held for over 35000ms — force-released by the safety ceiling (leaked hold?)${storyTail('scene:colony-trade', 'ceiling', 'snapped')}`, 'warn');
    expect(hold).to.deep.include({tier: 'defect', cls: 'animation-hold/ceiling/colony-trade'});
    expect(storyClassOf(hold as NonNullable<typeof hold>)).to.eq('story/untold/scene:colony-trade/ceiling');
    const due = '[presentation-ledger] story «bonus-gain» degraded after 6s — the release edge never came — {"waitsOn":"","source":"covered by con-hand"}';
    const ledger = causeOf(`${due}${TAIL}`, 'warn');
    expect(ledger).to.deep.include({tier: 'defect', cls: causeOf(due, 'warn')?.cls});
    expect(storyClassOf(ledger as NonNullable<typeof ledger>)).to.eq('story/untold/token:start-bonus/ceiling');
    expect(causeOf(`${due}${TAIL}${planned}`, 'warn')?.tier).to.eq('planned');
  });

  it('prose is not a tail: a net that only SPEAKS of a story names none', () => {
    for (const line of [
      '[presentation-ledger] story «board-beat-park» degraded after 30s — the release edge never came — {"watchable":true}',
      '[presentation-ledger] story «board-beat-park» degraded by the liveness arbiter after 12s',
      '[wait-graph] ceiling x:y (owner) — «a story untold ceiling, shown ticked» did not come in 900 ms — the wait ended on its ceiling',
      '[wait-graph] ceiling x:y (owner) — «a» did not come in 900 ms — the wait ended on its ceiling — story bonus-gain untold ceiling, shown ticked',
      '[wait-graph] ceiling x:y (owner) — «a» did not come in 900 ms — the wait ended on its ceiling — story sheet:play-result untold ceiling, shown ticked',
      // A word outside the closed vocabulary is no reason and no «instead»: a reader would key a class by it.
      '[wait-graph] ceiling x:y (owner) — «a» did not come in 900 ms — the wait ended on its ceiling — story token:start-bonus untold slow, shown ticked',
      '[wait-graph] ceiling x:y (owner) — «a» did not come in 900 ms — the wait ended on its ceiling — story token:start-bonus untold ceiling, shown sideways',
    ]) {
      expect(storyTailOf(line), line).to.eq(undefined);
      expect(causeOf(line, 'warn')?.dims.story, line).to.eq(undefined);
    }
  });

  it('a story\'s OWN line names its story in its head — words it quotes are never read as a second one', () => {
    const quoted = `[story] ${storyLine('token:rail-reward', 'superseded', 'ticked', `the wave before it said${storyTail('card:reaction', 'safety', 'snapped')}`)}`;
    const cause = causeOf(quoted, 'warn');
    expect(cause?.cls).to.eq('story/untold/token:rail-reward/superseded');
    expect(cause?.dims).to.deep.eq({story: 'token:rail-reward', untold: 'superseded', instead: 'ticked'});
  });

  it('A FLIGHT WHOSE END SENTINEL SPOKE FIRST IS ONE INCIDENT: the story\'s `unlanded` line is a line of that record', () => {
    const j = new DiagJournal({runtime: 'page', session: 's1', build: '1.2.9'});
    const sentinel = j.ingest({at: 1_000, level: 'warn', text: '[transfer] surface folded under its token — the touchdown of stock:steel into div.con-rail__row (section.con-ws gone)'});
    const story = j.ingest({at: 1_001, level: 'warn', text: `[story] ${storyLine('token:start-bonus', 'unlanded', 'ticked', 'steel +2: absorbed in the air')}`});
    expect(story.change, 'a line of the sentinel\'s record').to.eq('fold');
    expect(story.entry.id).to.eq(sentinel.entry.id);
    expect(j.entries().length).to.eq(1);
    // The record keeps its own class — and reads as the story's too.
    expect(sentinel.entry.cause?.cls).to.eq('transfer/surface-folded/touchdown/stock/steel');
    expect(storyClassOf(sentinel.entry.cause as NonNullable<typeof sentinel.entry.cause>)).to.eq('story/untold/token:start-bonus/unlanded');
    // No sentinel spoke: the story's line is the record. Any OTHER reason beside a sentinel is its own record too.
    const alone = new DiagJournal({runtime: 'page', session: 's2', build: '1.2.9'});
    expect(alone.ingest({at: 1_000, level: 'warn', text: `[story] ${storyLine('token:start-bonus', 'unlanded', 'ticked', 'x')}`}).change).to.eq('new');
    expect(j.ingest({at: 1_002, level: 'warn', text: `[story] ${storyLine('token:start-bonus', 'covered', 'ticked', 'x')}`}).change).to.eq('new');
  });
});

describe('story shapes — the tally\'s identity', () => {
  it('an untold column is `<reason>@<page>` and reads back', () => {
    for (const reason of UNTOLD_REASONS) {
      for (const page of STORY_PAGES) {
        expect(readUntoldColumn(untoldColumn(reason, page))).to.deep.eq({reason, page});
      }
    }
    expect(untoldColumn('ceiling', 'painted')).to.eq('ceiling@painted');
    expect(readUntoldColumn('nonsense')).to.eq(undefined);
  });

  it('CONSERVATION: opened = told + cut + design + blind + untold + open — a class that does not balance is named', () => {
    const tally: StoryTally = {
      'token:start-bonus': {...emptyStoryCount(), opened: 7, told: {touchdown: 3, edge: 1}, late: 1, cut: 1, untold: {'ceiling@painted': 1}},
      'card:deal': {...emptyStoryCount(), opened: 4, told: {touchdown: 1}, design: 1, blind: 1},
    };
    expect(storyEnds(tally['token:start-bonus']), '`late` is a told that is also late — never a second end').to.eq(6);
    expect(unbalanced(tally, {'token:start-bonus': 1, 'card:deal': 1})).to.deep.eq([]);
    expect(unbalanced(tally, {'token:start-bonus': 1}), 'a story of card:deal is neither ended nor open').to.deep.eq(['card:deal']);
    expect(unbalanced(tally, {'token:start-bonus': 2, 'card:deal': 1})).to.deep.eq(['token:start-bonus']);
    // A class that stands open and was never counted as opened does not balance either.
    expect(unbalanced({}, {'scene:colony-trade': 1})).to.deep.eq(['scene:colony-trade']);
  });
});
