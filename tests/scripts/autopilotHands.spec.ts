import {expect} from 'chai';
import {boardModeExitKey, PilotStepSlot, startPickDisplacesTarget, startTargetPress, stickExitsOfBar} from '../testing/autopilotHands';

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
});
