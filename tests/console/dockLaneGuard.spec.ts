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
 * the bodies' layer is cut at the bar's top line; the bodies keep their place and their rects. A bare SECTION (the
 * Parliament's sitting, the colonies, the hydro network) leaves the same lane, and gets the same cut.
 *
 * What a browser shows is pinned by `console-stdp-workspace.spec.ts` and `console-parliament-sitting.spec.ts` (the cut
 * stands at the bar's top edge while a body reaches above it). This guard is the cheap net: the cut is in the two
 * covered states' rules and nowhere wider, an intake is exempt, the way in is a motion on the one motion scale, and
 * the layer's rest is a shape the cut can start from.
 *
 * ⚠ THE SECTION'S CUT IS KEYED ON THE SECTION, NEVER ON THE FOOTER'S TUCK. The tuck (`.con-root--footer-behind`) is
 * also on over the BOARD in the drafting phases — under the pending draft plate, after a reload mid-draft — and the
 * cut first stood on it: the hand's crown would have been hidden on the board, and the pack the wheel raises clipped
 * (found by a reader of the diff before it landed, 2026-12-06). The tuck's last case is named
 * (`handController.dockUnderSectionRail`) and the root wears it as a class of its own.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const sheet = (name: string): string => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8').replace(/\r\n/g, '\n');
const shell = (name: string): string => fs.readFileSync(path.join(ROOT, 'src', 'client', 'console', 'shell', name), 'utf8').replace(/\r\n/g, '\n');
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');

/** The body of the rule whose selector is exactly `selector` (comments blanked). */
function ruleOf(text: string, selector: string): string {
  const at = text.indexOf(`\n${selector} {`);
  expect(at, `the rule «${selector}»`).to.be.greaterThan(-1);
  return strip(text.slice(at, text.indexOf('\n}', at)));
}
const CUT = /clip-path:\s*inset\(calc\(100% - var\(--con-hud-h, 2\.7rem\)\) 0 0 0\);/;
const PLAYED = /transition:\s*clip-path calc\(\d+ms \* var\(--motion-scale, 1\)\) @con-ease-standard;/;

describe('no card pixel between a full sheet and the bar', () => {
  const COVER = '.con-root.con-root--ws-dockcover:not(.con-root--dock-intake) .con-handreveal-layer';
  /** …and a bare section's rail over the dock — the other state in which a full surface covers the fan where it reaches. */
  const SECTION = '.con-root.con-root--dock-under-section:not(.con-root--dock-intake) .con-handreveal-layer';
  /** The footer's tuck: the layer's HEIGHT under a section — and under the board's pending draft. */
  const TUCK = '.con-root.con-root--footer-behind:not(.con-root--dock-intake) .con-handreveal-layer';

  it('under a dock-cover sheet the bodies\' layer is cut at the rail\'s height — and an intake is exempt by the selector', () => {
    const rule = ruleOf(sheet('console.less'), COVER);
    expect(rule).to.match(CUT);
    expect(COVER, 'the bodies are whole the moment an intake flies').to.contain(':not(.con-root--dock-intake)');
  });

  it('the way in PLAYS, on the one motion scale; the way out is the base rule\'s — instant', () => {
    const rule = ruleOf(sheet('console.less'), COVER);
    expect(rule).to.match(PLAYED);
    const base = ruleOf(sheet('console_card_deal.less'), '.con-handreveal-layer');
    expect(base, 'the layer at rest declares no transition (leaving the cover is a cut under the leaving sheet)').to.not.contain('transition');
  });

  it('the layer\'s rest is a SHAPE — a cut only interpolates from a shape', () => {
    const base = ruleOf(sheet('console_card_deal.less'), '.con-handreveal-layer');
    expect(base).to.match(/clip-path:\s*inset\(0 0 0 0\);/);
  });

  it('UNDER A SECTION the same cut stands on the same line, and plays the same way in — an intake is exempt there too', () => {
    const rule = ruleOf(sheet('console.less'), SECTION);
    expect(rule).to.match(CUT);
    expect(rule).to.match(PLAYED);
    expect(SECTION).to.contain(':not(.con-root--dock-intake)');
  });

  it('THE TUCK ITSELF CUTS NOTHING — it is also on over the board in the drafting phases, where a cut would hide the hand', () => {
    const tuck = ruleOf(sheet('console.less'), TUCK);
    expect(tuck, 'the tuck is the layer\'s height, as it was').to.match(/z-index:\s*-2;/);
    expect(tuck, '…and no shape').to.not.contain('clip-path');
  });

  it('the cut belongs to the two covered states alone — a sheet and a section: no other rule clips the layer of the bodies', () => {
    const all = strip(sheet('console.less')) + strip(sheet('console_card_deal.less'));
    const clips = [...all.matchAll(/([^{}]*\.con-handreveal-layer[^{}]*)\{[^}]*clip-path:[^;]*;/g)].map((m) => m[1].trim().split('\n').pop()!.trim());
    expect(clips.sort()).to.deep.equal([COVER, SECTION, '.con-handreveal-layer'].sort());
  });

  it('the section\'s class is the tuck\'s LAST case, named — the tuck is what it was, and the root wears both', () => {
    const hand = shell('handController.ts');
    const tuckAt = hand.indexOf('const dockBehindWorkspace = computed(');
    const tuck = hand.slice(tuckAt, hand.indexOf('\n  });', tuckAt));
    // The order of the tuck's cases is the one it had: the intake accent, the draft's frame, the drafting phases — and
    // then the section, by its name.
    const order = [
      'if (dockIntakeAccent.value) {', 'if (workspaceFrameKnown(\'draft\')) {',
      'if (phase === Phase.DRAFTING || phase === Phase.INITIALDRAFTING) {', 'return dockUnderSectionRail.value;',
    ].map((line) => tuck.indexOf(line));
    expect(order.every((at) => at > -1), `every case of the tuck stands: ${order.join(', ')}`).to.equal(true);
    expect([...order].sort((a, b) => a - b), 'in the order they had').to.deep.equal(order);
    const sectionAt = hand.indexOf('const dockUnderSectionRail = computed(');
    const section = strip(hand.slice(sectionAt, hand.indexOf('\n  });', sectionAt))).replace(/\/\/[^\n]*/g, '');
    expect(section).to.contain('if (dockIntakeAccent.value || workspaceFrameKnown(\'draft\')) {');
    expect(section).to.contain('workspaceFrameHost(\'colonies\') !== undefined || workspaceFrameHost(\'hydro\') !== undefined || workspaceFrameHost(\'parliament\') !== undefined');
    expect(section).to.contain('consoleState.section === \'colonies\' || consoleState.section === \'hydro\' || consoleState.section === \'parliament\'');
    expect(section).to.contain('!dockParkedUnderScene.value');
    expect(section, 'the section\'s own class does not read the drafting phase').to.not.contain('Phase.');
    const workspace = shell('workspaceController.ts');
    expect(workspace).to.contain('\'con-root--footer-behind\': shell.dockBehindWorkspace,');
    expect(workspace).to.contain('\'con-root--dock-under-section\': shell.dockUnderSectionRail,');
  });

  it('CONTROL — the rule as it stood (a z-index alone) is told apart', () => {
    const stood = `\n${COVER} {\n    z-index: 11469;\n}`;
    expect(ruleOf(stood, COVER)).to.not.contain('clip-path');
  });

  it('CONTROL — the section\'s cut keyed on the tuck (as it first stood) is told apart: the tuck would cut', () => {
    const stood = `\n${TUCK} {\n    z-index: -2;\n    clip-path: inset(calc(100% - var(--con-hud-h, 2.7rem)) 0 0 0);\n}`;
    expect(ruleOf(stood, TUCK)).to.match(CUT);
  });
});
