import {expect} from 'chai';
import {fitActionCanvases, MIN_FIT} from '@/client/console/consoleActionCanvasFit';

/*
 * THE ACTION CANVAS FIT — the floor is where a formula stops being read, not where it starts being cut.
 *
 * The screen census on the couch's 4K: in «Действия карт» a resolution's action — «2 [influence] → 2 floaters or a
 * fighter or a mech», five members — stood wider than its stage. The fit it needed was 0.57; the floor was 0.62; held
 * at the floor the formula was centred and the stage took its two ends, the leading «2» — its price — first
 * (`text/cut/div.card-text-size--L.card-text-bold` to `div.con-cardactions__canvas`, 15 px).
 *
 * The engine measures real boxes; here the boxes are given (jsdom lays nothing out), and what is read is the scale
 * the engine publishes for each.
 */
type Slot = {root: HTMLElement, graphic: HTMLElement};

const box = (width: number, height: number): DOMRect =>
  ({left: 0, top: 0, right: width, bottom: height, x: 0, y: 0, width, height, toJSON: () => ({})}) as DOMRect;

/** One slot: a formula of `graphicW` × 60 in a stage of `canvasW` × 120. */
function slot(graphicW: number, canvasW = 368): Slot {
  const root = document.createElement('div');
  const canvas = document.createElement('div');
  canvas.className = 'con-cardactions__canvas';
  const graphic = document.createElement('div');
  graphic.className = 'con-cardactions__graphic';
  canvas.appendChild(graphic);
  root.appendChild(canvas);
  graphic.getBoundingClientRect = () => box(graphicW, 60);
  canvas.getBoundingClientRect = () => box(canvasW, 120);
  return {root, graphic};
}
const fitOf = ({root, graphic}: Slot): string => {
  fitActionCanvases(root);
  return graphic.style.getPropertyValue('--act-fit');
};

describe('the action canvas fit: the floor is where a formula stops being read', () => {
  it('a formula that fits its stage is left as it is drawn', () => {
    expect(fitOf(slot(300))).to.equal('');
    expect(fitOf(slot(368.5)), 'a hair over is not worth a transform').to.equal('');
  });

  it('a wide formula is scaled to its stage — exactly, so it is WHOLE', () => {
    expect(fitOf(slot(460))).to.equal('0.8');
  });

  it('THE FIELD CASE: five members that need 0.57 get 0.57 — the old floor of 0.62 left them 30 px wider than the stage', () => {
    const fit = Number(fitOf(slot(643)));
    expect(fit).to.be.closeTo(0.572, 0.001);
    expect(643 * fit, 'the formula at its fit stands inside its stage').to.be.at.most(368 + 0.5);
    expect(643 * 0.62, 'CONTROL — at the old floor it did not').to.be.greaterThan(368 + 25);
  });

  it('the stage\'s own padding is no room for a formula: what the «или» medal lies over is left to the medal', () => {
    const padded = slot(368);
    const canvas = padded.graphic.parentElement!;
    document.body.appendChild(padded.root); // (a style is computed for what stands in the document)
    canvas.style.padding = '4px 6px 4px 20px';
    expect(Number(fitOf(padded)), '368 − 26 of 368').to.be.closeTo(342 / 368, 0.001);
    // …under a zoom of 2 the rects are painted twice as large, and so is the padding.
    Object.defineProperty(canvas, 'offsetWidth', {value: 184});
    expect(Number(fitOf(padded)), '368 − 52').to.be.closeTo(316 / 368, 0.001);
    padded.root.remove();
  });

  it('under the floor a formula is not shrunk further — it would no longer be read', () => {
    expect(MIN_FIT).to.equal(0.5);
    expect(fitOf(slot(1200))).to.equal(String(MIN_FIT));
  });

  it('a second pass re-measures from the natural size (a fit never feeds the next one)', () => {
    const s = slot(460);
    expect(fitOf(s)).to.equal('0.8');
    expect(fitOf(s)).to.equal('0.8');
  });
});
