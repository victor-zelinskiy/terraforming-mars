import {expect} from 'chai';
import {
  promptDraftQuestion, promptDraftSurfaces, recallPromptDraft, rememberPromptDraft, resetPromptDrafts,
} from '@/client/console/promptDraft';
import type {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {leaveConsoleSession} from '@/client/console/session/consoleSession';

/*
 * A DECISION SET ASIDE KEEPS WHAT THE PLAYER LAID OUT — the store's own laws (`src/client/console/promptDraft.ts`):
 * the same question gets its layout back, another question never sees it, one draft per surface, a copy both ways — and
 * a draft is written only for the question its surface last laid out (its reset's recall: `layOut` below).
 */
const ask = (promptId: number | undefined, title = 'Choose 1 unit(s) of production to lose'): PlayerInputModel =>
  ({type: 'productionToLose', title, buttonLabel: 'Save', promptId} as unknown as PlayerInputModel);
const SEAT = 'p-blue-game1';
/** A surface's reset: it recalls for the question it lays out — the only question it may then write a draft for. */
const layOut = (surface: string, question: string): unknown => recallPromptDraft(surface, question);

describe('promptDraft — a layout kept for its question', () => {
  beforeEach(() => resetPromptDrafts());

  it('the same question gets its layout back; another question, another surface or no question never sees it', () => {
    const q = promptDraftQuestion(SEAT, ask(7), 'Choose|1');
    layOut('productionLoss', q);
    rememberPromptDraft('productionLoss', q, {steel: 1});
    expect(recallPromptDraft('productionLoss', promptDraftQuestion(SEAT, ask(7), 'Choose|1')), 'the same question, remounted').deep.eq({steel: 1});
    expect(recallPromptDraft('productionLoss', promptDraftQuestion(SEAT, ask(8), 'Choose|1')), 'the next ask (a new serial)').eq(undefined);
    expect(recallPromptDraft('productionLoss', promptDraftQuestion(SEAT, ask(7), 'Choose|2')), 'another shape').eq(undefined);
    expect(recallPromptDraft('spendHeat', q), 'another surface').eq(undefined);
    expect(recallPromptDraft('productionLoss', ''), 'no question').eq(undefined);
    expect(promptDraftQuestion(SEAT, undefined, 'x'), 'no prompt, no question').eq('');
    // The server's serial starts over in every game: the same serial and shape in the NEXT game (another seat id) is
    // another question.
    expect(recallPromptDraft('productionLoss', promptDraftQuestion('p-blue-game2', ask(7), 'Choose|1')), 'the next game\'s prompt 7').eq(undefined);
    expect(promptDraftQuestion('', ask(7), 'x'), 'no seat, no question').eq('');
  });

  it('a question the server did not number keeps NO draft — its identity alone is the same for two asks of one kind', () => {
    expect(promptDraftQuestion(SEAT, ask(undefined), 'k'), 'no serial, no question').eq('');
    layOut('productionLoss', promptDraftQuestion(SEAT, ask(undefined), 'k'));
    rememberPromptDraft('productionLoss', promptDraftQuestion(SEAT, ask(undefined), 'k'), {steel: 1});
    expect(promptDraftSurfaces(), 'nothing stored').deep.eq([]);
    // …and a numbered question names its identity too (never a hand-rolled title).
    expect(promptDraftQuestion(SEAT, ask(4), 'k'), 'seat, serial, identity, shape').eq(`${SEAT}|prompt:4|productionToLose|Choose 1 unit(s) of production to lose|k`);
  });

  it('the drafts die with the game screen: its teardown resets them — and what was laid out with them', () => {
    const q = promptDraftQuestion(SEAT, ask(9), 'k');
    layOut('aresGlobals', q);
    rememberPromptDraft('aresGlobals', q, {lowOceanDelta: 1});
    expect(promptDraftSurfaces()).deep.eq(['aresGlobals']);
    leaveConsoleSession();
    expect(promptDraftSurfaces(), 'the session\'s end reached the store').deep.eq([]);
    rememberPromptDraft('aresGlobals', q, {lowOceanDelta: 1});
    expect(promptDraftSurfaces(), 'a write after the teardown, before a reset, is no draft').deep.eq([]);
  });

  it('one draft per surface: the next question\'s write replaces the last; nothing is stored for no question', () => {
    layOut('aresGlobals', promptDraftQuestion(SEAT, ask(1), 'k'));
    rememberPromptDraft('aresGlobals', promptDraftQuestion(SEAT, ask(1), 'k'), {lowOceanDelta: 1});
    layOut('aresGlobals', promptDraftQuestion(SEAT, ask(2), 'k'));
    rememberPromptDraft('aresGlobals', promptDraftQuestion(SEAT, ask(2), 'k'), {lowOceanDelta: -1});
    expect(recallPromptDraft('aresGlobals', promptDraftQuestion(SEAT, ask(1), 'k'))).eq(undefined);
    expect(recallPromptDraft('aresGlobals', promptDraftQuestion(SEAT, ask(2), 'k'))).deep.eq({lowOceanDelta: -1});
    layOut('venusBonus', '');
    rememberPromptDraft('venusBonus', '', {picks: {}});
    expect(promptDraftSurfaces()).deep.eq(['aresGlobals']);
  });

  it('a copy both ways: changing the layout in place never changes the stored one; a cleared choice reads as none', () => {
    const q = promptDraftQuestion(SEAT, ask(3), 'k');
    const layout: Record<string, number> = {steel: 1};
    layOut('productionLoss', q);
    rememberPromptDraft('productionLoss', q, layout);
    layout.steel = 5;
    const back = recallPromptDraft<Record<string, number>>('productionLoss', q);
    expect(back).deep.eq({steel: 1});
    back!.steel = 9;
    expect(recallPromptDraft('productionLoss', q)).deep.eq({steel: 1});
    layOut('botAttack', q);
    rememberPromptDraft('botAttack', q, undefined);
    expect(recallPromptDraft('botAttack', q), 'a choice dropped (undefined) comes back as no choice').eq(undefined);
  });

  it('a draft is written ONLY for the question its surface last laid out — the task host\'s double reset stores nothing', () => {
    // A question arriving in place, opening straight on a nested step: the first reset lays out for the OLD nested
    // step's key, the draft watch then writes under the NEW question, the second reset recalls for the new one.
    const half = promptDraftQuestion(SEAT, ask(5), 'or|no-nested');
    const whole = promptDraftQuestion(SEAT, ask(5), 'or|nested:amount');
    layOut('taskHost', half);
    rememberPromptDraft('taskHost', whole, {value: 0});
    expect(layOut('taskHost', whole), 'the half-built layout was never stored under the new question').eq(undefined);
    // From here the surface lays out THIS question: what the player builds on it is kept.
    rememberPromptDraft('taskHost', whole, {value: 3});
    expect(recallPromptDraft('taskHost', whole)).deep.eq({value: 3});
  });

  it('a write before the surface laid anything out is no draft', () => {
    rememberPromptDraft('spendHeat', promptDraftQuestion(SEAT, ask(6), 'k'), {heat: 2});
    expect(promptDraftSurfaces()).deep.eq([]);
  });
});
