import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * NO CARD PIXEL BETWEEN A FULL SHEET AND THE BAR — the static guard (console.less § FULL WORKSPACE PANELS COVER THE
 * DOCK PACK).
 *
 * A full sheet («Достижения», «Стандартные проекты») stops a lane short of the command bar, and the docked hand's
 * bodies reach above the bar's top edge: in the lane stood the very tops of their backs — 13 px of cards over the
 * starfield at 4K (the Steam Machine's screenshots, 2026-12-05). While a dock-cover sheet stands and no intake flies,
 * the bodies' layer is cut at the bar's top line; the bodies keep their place and their rects.
 *
 * What a browser shows is pinned by `console-stdp-workspace.spec.ts` (the cut stands at the bar's top edge while a
 * body reaches above it). This guard is the cheap net: the cut is in the dock-cover rule and nowhere wider, an intake
 * is exempt, the way in is a motion on the one motion scale, and the layer's rest is a shape the cut can start from.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = (name: string): string => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8').replace(/\r\n/g, '\n');
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of the rule whose selector is exactly `selector` (comments blanked). */
function ruleOf(text: string, selector: string): string {
  const at = text.indexOf(`\n${selector} {`);
  expect(at, `the rule «${selector}»`).to.be.greaterThan(-1);
  return strip(text.slice(at, text.indexOf('\n}', at)));
}

describe('no card pixel between a full sheet and the bar', () => {
  const COVER = '.con-root.con-root--ws-dockcover:not(.con-root--dock-intake) .con-handreveal-layer';

  it('under a dock-cover sheet the bodies\' layer is cut at the rail\'s height — and an intake is exempt by the selector', () => {
    const rule = ruleOf(sheet('console.less'), COVER);
    expect(rule).to.match(/clip-path:\s*inset\(calc\(100% - var\(--con-hud-h, 2\.7rem\)\) 0 0 0\);/);
    expect(COVER, 'the bodies are whole the moment an intake flies').to.contain(':not(.con-root--dock-intake)');
  });

  it('the way in PLAYS, on the one motion scale; the way out is the base rule\'s — instant', () => {
    const rule = ruleOf(sheet('console.less'), COVER);
    expect(rule).to.match(/transition:\s*clip-path calc\(\d+ms \* var\(--motion-scale, 1\)\) @con-ease-standard;/);
    const base = ruleOf(sheet('console_card_deal.less'), '.con-handreveal-layer');
    expect(base, 'the layer at rest declares no transition (leaving the cover is a cut under the leaving sheet)').to.not.contain('transition');
  });

  it('the layer\'s rest is a SHAPE — a cut only interpolates from a shape', () => {
    const base = ruleOf(sheet('console_card_deal.less'), '.con-handreveal-layer');
    expect(base).to.match(/clip-path:\s*inset\(0 0 0 0\);/);
  });

  it('the cut is the dock-cover state\'s alone: no other rule clips the bodies\' layer', () => {
    const all = strip(sheet('console.less')) + strip(sheet('console_card_deal.less'));
    const clips = [...all.matchAll(/([^{}]*\.con-handreveal-layer[^{}]*)\{[^}]*clip-path:[^;]*;/g)].map((m) => m[1].trim().split('\n').pop()!.trim());
    expect(clips.sort()).to.deep.equal([COVER, '.con-handreveal-layer'].sort());
  });

  it('CONTROL — the rule as it stood (a z-index alone) is told apart', () => {
    const stood = `\n${COVER} {\n    z-index: 11469;\n}`;
    expect(ruleOf(stood, COVER)).to.not.contain('clip-path');
  });
});
