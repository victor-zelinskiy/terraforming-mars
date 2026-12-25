import {expect} from 'chai';
import {nextPress, Scene} from '../e2e/noveltyWalkPlan';

/*
 * THE WALK THAT LOOKS ROUND picks its next press by what it has not pressed on such a screen yet — a look round before a step in, a step
 * in before the way back — and it always comes back: no screen holds it for ever.
 */
describe('noveltyWalkPlan — the next press of a hand that has never seen the console', () => {
  const HAND: Pick<Scene, 'kind' | 'offers'> = {kind: 'КАРТЫ В РУКЕ ›  › РУКА', offers: [
    {control: 'confirm', label: 'Play'}, {control: 'back', label: 'To the board'}, {control: 'secondary', label: 'Inspect'}, {control: 'triggerR', label: 'Filter'}, {control: 'menu', label: 'Menu'},
  ]};
  const walk = (scene: Pick<Scene, 'kind' | 'offers'>, presses: number): Array<string> => {
    const pressed = new Map<string, number>();
    return Array.from({length: presses}, () => {
      const next = nextPress(scene, pressed);
      pressed.set(next.id, (pressed.get(next.id) ?? 0) + 1);
      return next.key;
    });
  };

  it('looks round, then goes in, then comes back — and never leaves the game by its menu', () => {
    const first = walk(HAND, 8);
    expect(first.slice(0, 2), 'what the bar offers for a look').to.have.members(['KeyX', 'Period']);
    expect(first.slice(2, 6)).to.deep.equal(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']);
    expect(first.slice(6)).to.deep.equal(['Enter', 'Escape']);
    expect(walk(HAND, 60)).to.not.include('KeyM');
  });

  it('a press made on one kind of screen is no press of another', () => {
    const pressed = new Map([[`${HAND.kind}|Inspect`, 1], [`${HAND.kind}|Filter`, 1]]);
    expect(nextPress({...HAND, kind: 'КАРТЫ В РУКЕ › РОЗЫГРЫШ › РОЗЫГРЫШ'}, pressed).key).to.equal('KeyX');
  });

  it('a screen that offers nothing is still pressed, by the arrows, the bumpers and the key of a step in', () => {
    expect(new Set(walk({kind: '', offers: []}, 10))).to.deep.equal(new Set(['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'KeyQ', 'KeyE', 'Enter', 'Escape']));
  });

  it('…AND IT IS LEFT: the way back is tried where nobody names it (the card viewer draws verbs of its own — the walk pressed arrows in it for minutes, 2026-12-25)', () => {
    const keys = walk({kind: 'the viewer', offers: [{control: 'confirm', label: 'Play'}]}, 9);
    expect(keys.indexOf('Escape'), keys.join(' ')).to.be.greaterThan(keys.indexOf('Enter'));
  });
});
