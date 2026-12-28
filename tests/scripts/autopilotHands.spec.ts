import {expect} from 'chai';
import {
  commandKey,
  boardModeExitKey, composerLayoutPress, FIRST_FOCUS_REFUSED_CLASS, LAYOUT_COMMIT_KEYS, PilotCommand, PilotFirstFocus, PilotPickSlot, PilotStepSlot, refusedFirstFocus, refusedPickPress,
  startPickDisplacesTarget, startTargetPress, steppedLayoutPress, stickExitsOfBar, turnEndKey, unfinishedPress,
  rivalThinkMs,
} from '../testing/autopilotHands';

/*
 * THE PILOT's HANDS (FREEZE ZERO, stage M — «a door is filed only when the pilot's hands are spent»): the box's count
 * on 74910b95e2 gave four of its six door answers to screens a player answers at once (B8). Each hand below is the
 * rule both pilots now share; each case is the field's road.
 */
describe('autopilotHands — the rules of a layout both pilots share', () => {
  const slot = (name: string, picked = false, dim = false): PilotStepSlot => ({name, picked, dim});
  const target = (names: Array<string>) => (name: string) => names.includes(name);

  describe('the start step\'s target walk — by index, in both directions', () => {
    it('box game 3030: the corporation the game is for stands to the LEFT of the cursor — ←, never → at the row\'s end', () => {
      const row = [slot('ThorGate'), slot('Viron', true, false)];
      expect(startTargetPress(row, 1, target(['ThorGate']))).to.eq('ArrowLeft');
    });
    it('…on it: A', () => {
      expect(startTargetPress([slot('ThorGate'), slot('Viron')], 0, target(['ThorGate']))).to.eq('Enter');
    });
    it('to the right, the nearest first; a taken target is not owed', () => {
      const row = [slot('A', true), slot('B'), slot('C'), slot('D'), slot('E')];
      expect(startTargetPress(row, 1, target(['A', 'D', 'E']))).to.eq('ArrowRight');
      expect(startTargetPress(row, 4, target(['A', 'B']))).to.eq('ArrowLeft');
      expect(startTargetPress(row, 0, target(['A'])), 'nothing owed').to.eq(undefined);
    });
  });

  describe('a pick that would displace a card the game is for', () => {
    it('box game 3030: the step at its max dims the rest — A on the other corporation would REPLACE the dealt one', () => {
      const row = [slot('ThorGate', true), slot('Viron', false, true)];
      expect(startPickDisplacesTarget(row, 1, target(['ThorGate']))).to.eq(true);
    });
    it('…a step below its max ADDS a pick (nothing dims): free to take', () => {
      expect(startPickDisplacesTarget([slot('Ants', true), slot('Birds')], 1, target(['Ants']))).to.eq(false);
    });
    it('…and with no card of the game taken, a replace displaces nothing the game is for', () => {
      expect(startPickDisplacesTarget([slot('Viron', true), slot('ThorGate', false, true)], 1, target(['Ants']))).to.eq(false);
    });
  });

  describe('a board mode is left by its own exit', () => {
    it('box game 3094: the scale inspection — R3 «Выйти» on a bar with no frame standing', () => {
      const bar = 'Осмотр шкалYИнформацияBНа полеR3Выйти';
      expect(boardModeExitKey([], stickExitsOfBar(bar))).to.eq('KeyV');
    });
    it('the board inspection exits by L3; the bottle names its offers itself', () => {
      expect(boardModeExitKey([], [{key: 'KeyC', label: 'Exit'}, {key: 'Escape', label: 'To the board'}])).to.eq('KeyC');
    });
    it('…never inside a frame, and never a stick that does something else', () => {
      expect(boardModeExitKey(['hand:browse'], [{key: 'KeyV', label: 'Exit'}])).to.eq(undefined);
      expect(boardModeExitKey([], [{key: 'KeyV', label: 'Available only'}])).to.eq(undefined);
      expect(stickExitsOfBar('КартаYИнформацияXРазыграноRTДействия')).to.deep.eq([]);
    });
  });

  // ── round 2 ──────────────────────────────────────────────────────────────────────────────────────────────────────
  const cmd = (key: string, label: string, lit = true): PilotCommand => ({key, label, lit});

  describe('the start rows of CI\'s run 46215305296 (on 4529aba05b) are round one\'s', () => {
    it('games 153034 · 153018 · 153010: the dealt corporation stood LEFT of a cursor at the row\'s end — ←, and the pick that replaced it is never pressed', () => {
      // (The three walks: A on the first card, → , A on the second — replacing the dealt one — then → seventeen times at
      //  the row's end until the budget walked home and the door answered the opening.)
      expect(startTargetPress([slot('Philares'), slot('Arklight', true)], 1, target(['Philares']))).to.eq('ArrowLeft');
      expect(startPickDisplacesTarget([slot('Philares', true), slot('Arklight', false, true)], 1, target(['Philares']))).to.eq(true);
    });
  });

  describe('a layout inside a composer is laid out before the commit', () => {
    it('the bottle\'s game 9101: two fighters over two cards — to the row from the commit below it, a unit, the next lane, a unit; then the sheet is the others\'', () => {
      expect(composerLayoutPress({focused: false, below: true, left: 2}, 0)).to.eq('ArrowUp');
      expect(composerLayoutPress({focused: true, below: false, left: 2}, 2)).to.eq('KeyE');
      expect(composerLayoutPress({focused: true, below: false, left: 1}, 3)).to.eq('ArrowRight');
      expect(composerLayoutPress({focused: true, below: false, left: 1}, 4)).to.eq('KeyE');
      expect(composerLayoutPress({focused: true, below: false, left: 0}, 5)).to.eq(undefined);
    });
    it('…a row further down is walked to, and a sheet with no layout is never touched', () => {
      expect(composerLayoutPress({focused: false, below: false, left: 3}, 1)).to.eq('ArrowDown');
      expect(composerLayoutPress(undefined, 1)).to.eq(undefined);
    });
  });

  describe('a stepped layout is committed by the question\'s own verb', () => {
    // CI's game 153040, twice: Neptunian Power Consultants' payment on the bare task host (no frame, no meter) — the
    // server's `buttonLabel` «Pay», printed «Оплатить»; the commit words as the browser pilot reads them, translated.
    const RU: Readonly<Record<string, string>> = {Pay: 'Оплатить', Collect: 'Забрать', Save: 'Выполнить', Confirm: 'Подтвердить', Take: 'Отобрать', Apply: 'Применить'};
    const ruWords = (label: string) => [label, ...LAYOUT_COMMIT_KEYS].map((key) => RU[key] ?? key);
    const pay = (xLit = true) => [cmd('Dpad', 'Навигация'), cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('Period', 'МАКС.'), cmd('KeyX', 'Оплатить', xLit),
      cmd('KeyC', 'Источник'), cmd('Escape', 'Свернуть')];
    it('game 153040: «✚ · LB −1 · RB +1 · RT МАКС. · X Оплатить» with X lit — X pays, never a nudge of the stick', () => {
      expect(steppedLayoutPress(pay(), 0, ruWords('Pay'))).to.eq('KeyX');
      expect(steppedLayoutPress(pay(), 7, ruWords('Pay'))).to.eq('KeyX');
    });
    it('…X grey: an amount the bar offers lit first — RT, the next lane where the bar walks lanes, RT', () => {
      expect([0, 1, 2].map((n) => steppedLayoutPress(pay(false), n, ruWords('Pay')))).to.deep.eq(['Period', 'ArrowDown', 'Period']);
    });
    it('…and never a key the bar does not offer lit: no ✚ — no lane step; RT grey — RB; nothing lit — nothing', () => {
      // (The skeptic's row: the `noDial` bar has no ✚, and the hand pressed ↓ into it all the same.)
      const noDial = [cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('KeyX', 'Pay', false)];
      expect([0, 1].map((n) => steppedLayoutPress(noDial, n, ['Pay'])), 'no RT, no ✚: RB, and RB again').to.deep.eq(['KeyE', 'KeyE']);
      const greyMax = [cmd('Dpad', 'Navigate'), cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('Period', 'MAX', false), cmd('KeyX', 'Pay', false)];
      expect(steppedLayoutPress(greyMax, 0, ['Pay']), 'RT grey: RB').to.eq('KeyE');
      const spent = [cmd('KeyQ', '−1'), cmd('KeyE', '+1', false), cmd('Period', 'MAX', false), cmd('KeyX', 'Pay', false)];
      expect(steppedLayoutPress(spent, 0, ['Pay']), 'nothing lit before the commit').to.eq(undefined);
      // A bar too narrow for the run drops a hint, never the key (game 313020, #530): «LB −1 · L3 Source · X Pay», the bill covered — X pays it.
      expect(steppedLayoutPress([cmd('KeyQ', '−1'), cmd('KeyC', 'Source'), cmd('KeyX', 'Pay')], 0, ['Pay']), 'the +1 dropped').to.eq('KeyX');
      expect(steppedLayoutPress([cmd('KeyE', '+1'), cmd('KeyX', 'Pay')], 0, ['Pay']), 'the −1 dropped').to.eq('KeyX');
      expect(steppedLayoutPress([cmd('KeyC', 'Source'), cmd('KeyX', 'Pay')], 0, ['Pay']), 'no step on the bar: another rule\'s screen').to.eq(undefined);
    });
    it('the bottle\'s English bar, the surfaces\' own commit words, and the spread\'s one command of two glyphs read the same', () => {
      expect(steppedLayoutPress([cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('Period', 'MAX'), cmd('KeyX', 'Pay')], 0, ['Pay', ...LAYOUT_COMMIT_KEYS])).to.eq('KeyX');
      expect(steppedLayoutPress([cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('KeyX', 'Collect')], 0, ['Save', ...LAYOUT_COMMIT_KEYS]), 'the Venus bonus: «Collect» over a «Save»').to.eq('KeyX');
      expect(steppedLayoutPress([cmd('KeyQ', 'Раздача −1 / +1'), cmd('KeyE', 'Раздача −1 / +1'), cmd('KeyX', 'Подтвердить')], 0, ruWords('Save'))).to.eq('KeyX');
      expect(steppedLayoutPress([cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('KeyX', 'Подтвердить выполнение')], 0, ruWords('Save')), 'a commit word and more').to.eq('KeyX');
    });
    it('…X is a commit only by a commit word: a look the old deny-list missed is never pressed, nor a bar that steps nothing', () => {
      expect(steppedLayoutPress([cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('KeyX', 'Осмотреть')], 0, ruWords('Pay'))).to.eq(undefined);
      // (The skeptic's rows: the bar's own look words the deny-list did not know — `commandBarController.ts:630, 1631`.)
      expect(steppedLayoutPress([cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('KeyX', 'Осмотреть карту')], 0, ruWords('Pay'))).to.eq(undefined);
      expect(steppedLayoutPress([cmd('KeyQ', '−1'), cmd('KeyE', '+1'), cmd('KeyX', 'Карта-источник')], 0, ruWords('Pay'))).to.eq(undefined);
      expect(steppedLayoutPress([cmd('Enter', 'Открыть'), cmd('KeyX', 'Разыграно'), cmd('Period', 'Действия')], 0, ruWords('Pay'))).to.eq(undefined);
    });
  });

  it('games 600408 and 600409: the key of a command is what it does — A and B swapped, a DualSense\'s glyphs, a pair\'s second button', () => {
    expect(['confirm', 'back', 'secondary', 'triggerR'].map((control) => commandKey(control))).to.deep.eq(['Enter', 'Escape', 'KeyX', 'Period']);
    expect([commandKey('bumperL', 0), commandKey('bumperL', 1), commandKey('triggerL', 1)], '«LB RB −1 / +1»').to.deep.eq(['KeyQ', 'KeyE', 'Period']);
    expect([commandKey('dpad'), commandKey('confirm', 1), commandKey(null)], 'no button of the pad').to.deep.eq([undefined, undefined, undefined]);
  });

  describe('the turn ends on the wheel only where it is open', () => {
    it('the pass lit — ↓; the pass grey with «Пропустить ход» lit — ↑; neither — nothing to press on the wheel', () => {
      expect(turnEndKey('lit', 'grey')).to.eq('ArrowDown');
      expect(turnEndKey('grey', 'lit')).to.eq('ArrowUp');
      expect(turnEndKey('grey', 'grey'), 'box game 5016: the pass grey over a staged placement').to.eq(undefined);
      expect(turnEndKey('none', 'none')).to.eq(undefined);
    });
  });

  describe('what stands unfinished is ended by the bar\'s own verb before the pass', () => {
    it('box game 5016: the wheel open over the staged greenery — its lit B closes it', () => {
      expect(unfinishedPress(true, [cmd('Period', 'Действия'), cmd('Escape', 'Закрыть')], false)).to.deep.eq({key: 'Escape', does: 'close-wheel'});
      expect(unfinishedPress(true, [cmd('Period', 'Действия'), cmd('Escape', 'Закрыть', false)], false), 'a wheel whose B is grey').to.eq(undefined);
    });
    it('…then «Размещение тайла · A Выбрать клетку · B Отменить размещение» — B cancels the staged tile', () => {
      const staged = [cmd('Enter', 'Выбрать клетку'), cmd('KeyC', 'Источник'), cmd('KeyV', 'Все клетки'), cmd('Escape', 'Отменить размещение')];
      expect(unfinishedPress(false, staged, true)).to.deep.eq({key: 'Escape', does: 'cancel'});
      expect(unfinishedPress(false, [cmd('Enter', 'Select cell'), cmd('Escape', 'Cancel placement')], true), 'the bottle\'s words').to.deep.eq({key: 'Escape', does: 'cancel'});
    });
    it('a decision the player set aside — the home\'s lit «A Вернуться…» takes it up, AT HOME only', () => {
      const home = [cmd('Enter', 'Вернуться к выбору'), cmd('KeyX', 'Разыграно'), cmd('Period', 'Действия')];
      expect(unfinishedPress(false, home, true)).to.deep.eq({key: 'Enter', does: 'resume'});
      expect(unfinishedPress(false, [cmd('Enter', 'Return to the decision')], true)).to.deep.eq({key: 'Enter', does: 'resume'});
      expect(unfinishedPress(false, [cmd('Enter', 'Продолжить стартовый выбор')], true), 'the opening set aside').to.deep.eq({key: 'Enter', does: 'resume'});
      // (The skeptic's row: a walk home that ran out of presses short of the home — a hand's «Разыграть», a stage's
      //  commit — is no way back into anything; its A is never pressed as a «resume».)
      expect(unfinishedPress(false, [cmd('Enter', 'Разыграть'), cmd('Escape', 'Назад')], false), 'away from home').to.eq(undefined);
      expect(unfinishedPress(false, home, false), 'the same bar, not at home').to.eq(undefined);
    });
    it('…and the plain home names nothing unfinished; a grey verb is never pressed', () => {
      expect(unfinishedPress(false, [cmd('KeyY', 'Информация'), cmd('KeyX', 'Разыграно'), cmd('Period', 'Действия'), cmd('Comma', 'Базовые')], true)).to.eq(undefined);
      expect(unfinishedPress(false, [cmd('Escape', 'Отменить размещение', false)], true)).to.eq(undefined);
      expect(unfinishedPress(false, [cmd('Enter', 'Вернуться к выбору', false)], true)).to.eq(undefined);
    });
  });

  describe('a pick\'s cursor on a refused candidate — the pilot\'s own cursor — walks to one the pick takes', () => {
    const tile = (name: string, refused = false): PilotPickSlot => ({name, refused});
    // Box game 5114: the build's grid [Miranda ✕ · Pluto Redux · Vesta], the walk's own ◀ on Miranda.
    const rail = [tile('Miranda', true), tile('Pluto Redux'), tile('Vesta')];
    const stage = [cmd('Enter', 'Построить', false), cmd('KeyX', 'Осмотреть'), cmd('Escape', 'Назад')];
    it('box game 5114: the stage of the refused tile («A Построить» grey) — its lit B, one level back to the grid', () => {
      expect(refusedPickPress(rail, 0, true, stage)).to.eq('Escape');
    });
    it('…never a B the stage does not offer lit', () => {
      expect(refusedPickPress(rail, 0, true, [cmd('Enter', 'Построить', false), cmd('Escape', 'Назад', false)])).to.eq(undefined);
      expect(refusedPickPress(rail, 0, true, [cmd('Enter', 'Построить', false)])).to.eq(undefined);
    });
    it('…in the grid: to the nearest tile the pick takes, by index, both ways', () => {
      const grid = [cmd('Enter', 'Выбрать'), cmd('KeyX', 'Осмотреть'), cmd('Escape', 'Свернуть')];
      expect(refusedPickPress(rail, 0, false, grid)).to.eq('ArrowRight');
      expect(refusedPickPress([tile('Ceres'), tile('Io', true), tile('Luna', true)], 2, false, grid)).to.eq('ArrowLeft');
    });
    it('…a taken candidate under the cursor is the walk\'s own; a pick that takes none is the door\'s', () => {
      expect(refusedPickPress(rail, 1, false, [])).to.eq(undefined);
      expect(refusedPickPress([tile('Ceres', true), tile('Io', true)], 0, false, [])).to.eq(undefined);
    });
  });

  describe('a pick opens on a candidate it takes — the product\'s first focus is held by both pilots', () => {
    const focus = (tile: string, taken: boolean, promptId = 6, takes = 2): PilotFirstFocus => ({promptId, tile, taken, takes});
    it('a first focus on a tile the pick refuses while it takes another is the PRODUCT\'s row, by its class', () => {
      const row = refusedFirstFocus(focus('Miranda', false), 6);
      expect(row, 'the row').to.match(/colony pick #6 opened on «Miranda», which it refuses, while it takes 2/);
      expect(FIRST_FOCUS_REFUSED_CLASS).to.eq('autopilot/first-focus-refused/colony');
    });
    it('box game 5114 as the bottle replays its walk: the build opened on Pluto Redux — legal, nothing filed', () => {
      expect(refusedFirstFocus(focus('Pluto Redux', true), 6)).to.eq(undefined);
    });
    it('…another question\'s first focus is not this one\'s; a pick that takes nothing has no legal first focus to miss', () => {
      expect(refusedFirstFocus(focus('Miranda', false, 5), 6), 'an earlier question').to.eq(undefined);
      expect(refusedFirstFocus(focus('Miranda', false, 6, 0), 6), 'takes nothing').to.eq(undefined);
      expect(refusedFirstFocus(undefined, 6), 'no grid landed yet').to.eq(undefined);
    });
  });

  describe('a rival thinks before it moves', () => {
    it('a third at once, most within five seconds, some long after — and never more than ten', () => {
      expect([rivalThinkMs(0, 0.9), rivalThinkMs(0.299, 0.9)]).to.deep.equal([0, 0]);
      expect([rivalThinkMs(0.3, 0), rivalThinkMs(0.84, 1)]).to.deep.equal([200, 5_000]);
      expect([rivalThinkMs(0.85, 0), rivalThinkMs(1, 1)]).to.deep.equal([5_000, 10_000]);
    });
  });
});
