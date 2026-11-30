import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {batchHadItsScene, batchSceneOutcome, endBatchScene, noteBatchStood, resetBatchSceneRecord} from '@/client/console/cardScene/batchSceneRecord';
import {abortBoardCardBonus, armBoardCardBonus, boardCardBonusState, resetBoardCardBonus, stageBoardCardBonusReveal} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {abortDeckDraw, armDeckDraw, deckDrawState, deckDrawVerdict, resetDeckDraw} from '@/client/console/deckDraw/consoleDeckDraw';
import {leaveConsoleSession} from '@/client/console/session/consoleSession';

/*
 * WHAT BECAME OF A DRAWN BATCH's SCENE — one record for every scene that starts itself over a batch
 * (`src/client/console/cardScene/batchSceneRecord.ts`; issues #233 / #236 / #237, and the deck's own loop of 2026-11-17).
 * The first half is the record's behaviour; the second reads the sources, so a third scene cannot start without it.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const CLIENT = path.join(ROOT, 'src', 'client');

describe('what became of a drawn batch\'s scene — one record', () => {
  const warn = console.warn;
  let said: Array<string>;

  beforeEach(() => {
    resetBoardCardBonus();
    resetDeckDraw();
    resetBatchSceneRecord();
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = warn;
    resetBoardCardBonus();
    resetDeckDraw();
    resetBatchSceneRecord();
  });
  const saidOf = (): Array<string> => said.filter((line) => line.startsWith('[net-ended] card-scene:'));

  it('THE OUTCOME IS WRITTEN BEFORE THE RUN ENDS — for an end and for an abort', () => {
    const seen: Array<string> = [];
    endBatchScene('deck-draw', 1, {kind: 'played'}, () => seen.push(`1:${batchSceneOutcome(1)}`));
    endBatchScene('board-card-bonus', 2, {kind: 'given-up', why: 'no-stable-rect'}, () => seen.push(`2:${batchSceneOutcome(2)}`));
    expect(seen).to.deep.eq(['1:played', '2:given-up']);
  });

  it('THE FIRST DECISION STANDS, whichever scene took it', () => {
    endBatchScene('board-card-bonus', 3, {kind: 'given-up', why: 'no-cover'}, () => undefined);
    endBatchScene('deck-draw', 3, {kind: 'played'}, () => undefined);
    expect(batchSceneOutcome(3)).to.eq('given-up');
    expect(deckDrawVerdict({eventId: 3, foreign: false, waiting: false}), 'a batch the board scene gave up on is not the deck\'s to deal').to.eq(undefined);
    expect(deckDrawVerdict({eventId: 4, foreign: false, waiting: false}), 'control — an undecided one is').to.deep.eq({kind: 'claim', eventId: 4});
  });

  it('GIVING UP IS SAID, once, with its reason — playing, leaving and a scene with no batch say nothing', () => {
    endBatchScene('deck-draw', 5, {kind: 'played'}, () => undefined);
    endBatchScene('deck-draw', 6, {kind: 'left'}, () => undefined);
    endBatchScene('deck-draw', undefined, {kind: 'given-up', why: 'aborted'}, () => undefined);
    expect(saidOf()).to.deep.eq([]);
    endBatchScene('board-card-bonus', 7, {kind: 'given-up', why: 'no-stable-rect'}, () => undefined);
    endBatchScene('board-card-bonus', 7, {kind: 'given-up', why: 'no-stable-rect'}, () => undefined);
    expect(saidOf()).to.deep.eq(['[net-ended] card-scene:board-card-bonus-no-stable-rect — batch 7 is shown without its scene']);
  });

  it('a run ends even when there is nothing to decide', () => {
    const ended: Array<string> = [];
    endBatchScene('deck-draw', undefined, {kind: 'played'}, () => ended.push('no batch'));
    endBatchScene('deck-draw', 8, {kind: 'left'}, () => ended.push('left'));
    expect(ended).to.deep.eq(['no batch', 'left']);
    expect(batchHadItsScene(8), 'a scene whose screen left decided nothing').to.eq(false);
  });

  it('a batch that stood before the layer did is decided — and the record is bounded', () => {
    noteBatchStood('deck-draw', 100);
    expect(batchSceneOutcome(100)).to.eq('stood');
    for (let id = 101; id <= 140; id++) {
      endBatchScene('deck-draw', id, {kind: 'played'}, () => undefined);
    }
    expect(batchHadItsScene(100), 'long gone from the screen, and from the memory').to.eq(false);
    expect(batchHadItsScene(140)).to.eq(true);
  });

  it('THE REAL SCENES: an abort with a batch staged decides it, and says why', () => {
    armBoardCardBonus({kind: 'board-tile', spaceId: '06'});
    expect(stageBoardCardBonusReveal(11, 1)).to.eq(true);
    abortBoardCardBonus('instant', 'no-stable-rect');
    expect({active: boardCardBonusState.active, staged: boardCardBonusState.stagedEventId, outcome: batchSceneOutcome(11)})
      .to.deep.eq({active: false, staged: undefined, outcome: 'given-up'});
    expect(armDeckDraw(12, {hasDiscards: false, preDrawSize: 10, reducedMotion: false})).to.eq(true);
    abortDeckDraw({kind: 'given-up', why: 'no-deck-anchor'});
    expect({active: deckDrawState.active, staged: deckDrawState.stagedEventId, outcome: batchSceneOutcome(12)})
      .to.deep.eq({active: false, staged: undefined, outcome: 'given-up'});
    expect(saidOf().map((line) => line.split(' — ')[0])).to.deep.eq([
      '[net-ended] card-scene:board-card-bonus-no-stable-rect', '[net-ended] card-scene:deck-draw-no-deck-anchor']);
  });

  it('THE NEXT GAME STARTS CLEAN: batch ids are counted per game — leaving decides nothing, forgets everything, says nothing', () => {
    endBatchScene('deck-draw', 20, {kind: 'played'}, () => undefined);
    armBoardCardBonus({kind: 'board-tile', spaceId: '06'});
    expect(stageBoardCardBonusReveal(21, 1)).to.eq(true);
    expect(armDeckDraw(22, {hasDiscards: false, preDrawSize: 10, reducedMotion: false})).to.eq(true);
    leaveConsoleSession();
    expect([20, 21, 22].filter(batchHadItsScene), 'the next game\'s batches of the same numbers have their scenes').to.deep.eq([]);
    expect({board: boardCardBonusState.active, deck: deckDrawState.active}).to.deep.eq({board: false, deck: false});
    expect(saidOf(), 'a scene whose screen left gave nothing up').to.deep.eq([]);
  });
});

describe('a scene that starts itself over a batch asks the record (read from the sources)', () => {
  function sources(dir: string): Array<string> {
    return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? sources(p) : /\.(ts|vue)$/.test(e.name) ? [p] : [];
    });
  }
  const files = sources(CLIENT).map((p) => ({
    rel: path.relative(CLIENT, p).replace(/\\/g, '/'),
    // (Comments out: a guard that a sentence can satisfy guards nothing.)
    code: fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1'),
  }));
  const fileOf = (rel: string) => files.find((f) => f.rel === rel);

  /** Every module whose STATE names the batch(es) it stages: on the record — or the written reason it need not be. */
  const STAGING: Record<string, 'record' | string> = {
    'console/deckDraw/consoleDeckDraw.ts': 'record',
    'console/boardCardBonus/consoleBoardCardBonus.ts': 'record',
    'console/colonyTrade/consoleColonyTrade.ts':
      'armed by its TRADE, never by a batch: `seenTradeIds` remembers the trades it handled, apart from what it stages, and only the full reset clears it',
  };

  it('every module that keeps a staged batch is on the list — a new one declares itself', () => {
    const staging = files.filter((f) => /^\s+staged(Event|Reveal|Batch)\w*\s*:/m.test(f.code)).map((f) => f.rel).sort();
    expect(staging).to.deep.eq(Object.keys(STAGING).sort());
  });

  it('a module on the record ends its run ONLY through `endBatchScene` (a full reset and the hold ceiling\'s last word aside)', () => {
    for (const [rel, how] of Object.entries(STAGING)) {
      if (how !== 'record') {
        expect(how.length, `${rel}: an exception names its reason`).to.be.greaterThan(40);
        continue;
      }
      const code = fileOf(rel)?.code ?? '';
      const ends = code.split('\n').filter((line) => line.includes('run.end('));
      expect(ends.length, `${rel}: a guard with nothing to guard is no guard`).to.be.greaterThan(2);
      const stray = ends.filter((line) => !line.includes('() => run.end(') && !line.includes('how: \'expired\''));
      const reset = /export function reset\w+\(\): void \{\n\s*run\.end\(/.test(code) ? 1 : 0;
      expect(stray.length - reset, `${rel}: a run ended past the record:\n${stray.join('\n')}`).to.eq(0);
      expect(code, `${rel}: the staging never says «has had its scene»`).not.to.match(/stagedEventId\s*===\s*o\.eventId/);
    }
  });

  it('whoever arms a scene off the reveal queue asks the record first', () => {
    const arming = files.filter((f) => /\barm(BoardCardBonus|DeckDraw)\(/.test(f.code) && /\bcurrentRevealEvent\(/.test(f.code));
    expect(arming.map((f) => f.rel).sort(), 'the two layers').to.include.members([
      'components/console/boardCardBonus/ConsoleBoardCardBonusLayer.vue', 'components/console/deckDraw/ConsoleDeckDrawLayer.vue']);
    const unasked = arming.filter((f) => !/\bbatchHadItsScene\(/.test(f.code) && !/\bdeckDrawVerdict\(/.test(f.code)).map((f) => f.rel);
    expect(unasked, 'arms a scene off the queue without asking whether the batch has had one').to.deep.eq([]);
    expect(fileOf('console/deckDraw/consoleDeckDraw.ts')?.code, 'the deck\'s verdict asks it').to.match(/\bbatchHadItsScene\(o\.eventId\)/);
  });
});
