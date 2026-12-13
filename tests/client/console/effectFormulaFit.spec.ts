import {expect} from 'chai';
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import {fitEffectFormulas, MAX_EFFECT_FIT, MIN_EFFECT_FIT} from '@/client/console/parliament/parliamentCardFit';

/*
 * THE FORMULAS OF «ВАШИ ЭФФЕКТЫ» TAKE THEIR TILE'S ROOM on the couch: the authored size is by the count of the tiles alone, and
 * four effects stood with digits of 18 px on the 4K frame under heads with room for half as much again (the 4K pass, portion 5).
 */
describe('the effects\' formulas take the room of their tiles', () => {
  const was = consoleLayoutState.profile;
  let root: HTMLElement;

  /** A tile whose room is `w × h`, holding a formula that is `fw × fh` at factor 1 — and as much larger as its factor says. */
  function tile(w: number, h: number, fw: number, fh: number): HTMLElement {
    const room = document.createElement('div');
    room.className = 'con-parl__effects-formula';
    const piece = document.createElement('div');
    room.appendChild(piece);
    const factor = (): number => Number(room.style.getPropertyValue('--con-parl-effects-fit') || 1);
    room.getBoundingClientRect = () => ({width: w, height: h}) as DOMRect;
    piece.getBoundingClientRect = () => ({width: fw * factor(), height: fh * factor()}) as DOMRect;
    root.querySelector('.con-parl__effects')!.appendChild(room);
    return room;
  }
  const fitOf = (room: HTMLElement): string => room.style.getPropertyValue('--con-parl-effects-fit');

  beforeEach(() => {
    root = document.createElement('div');
    root.innerHTML = '<div class="con-parl__effects"></div>';
    consoleLayoutState.profile = 'tv';
  });
  afterEach(() => {
    consoleLayoutState.profile = was;
  });

  it('each tile by itself: the short one by its height, the wide one by its width, none past the cap — and a second fit says the same', () => {
    const byHeight = tile(600, 90, 100, 75);
    const byWidth = tile(300, 400, 250, 40);
    const capped = tile(600, 200, 100, 40);
    fitEffectFormulas(root);
    const first = [byHeight, byWidth, capped].map(fitOf);
    expect(first).to.deep.equal(['1.152', '1.152', String(MAX_EFFECT_FIT)]);
    fitEffectFormulas(root);
    expect([byHeight, byWidth, capped].map(fitOf), 'a fit never reads its own output').to.deep.equal(first);
  });

  it('a formula taller than its tile gives way, down to the floor; one with no box is left alone', () => {
    const tall = tile(600, 60, 100, 70);
    const hopeless = tile(600, 10, 100, 70);
    const unlaid = tile(0, 0, 0, 0);
    fitEffectFormulas(root);
    expect(Number(fitOf(tall))).to.be.closeTo(0.82, 0.01);
    expect(fitOf(hopeless)).to.equal(String(MIN_EFFECT_FIT));
    expect(fitOf(unlaid)).to.equal('');
  });

  it('CONTROL — off the couch the authored size stands', () => {
    consoleLayoutState.profile = 'handheld';
    const room = tile(600, 200, 100, 40);
    fitEffectFormulas(root);
    expect(fitOf(room)).to.equal('');
  });
});
