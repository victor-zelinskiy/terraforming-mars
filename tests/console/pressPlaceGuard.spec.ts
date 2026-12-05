import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A WARNING A PRESS ARMS STANDS UNDER THE PLATE IT QUALIFIES — the static guard of the start's two-press gate.
 *
 * The summary's side column is a flow. The amber warning of the two-press gate («⚠ Вы не покупаете ни одной карты
 * проекта — нажмите ещё раз…», and the tenders' terminal warning) was a `v-if` block ABOVE the launch plate: the first
 * A inserted it, and the plate that carries the very A to press again stood a warning lower in that frame — 235 px at
 * 4K, in one frame, at full opacity — then jumped back as it began to leave (the browser's own shift record:
 * `motion/displaced/div.con-start__wait`, every census of a start with no project bought, 2026-12-03 / 05).
 *
 * NOTHING THE PLAYER LOOKS AT MOVES AT A PRESS (`.claude/rules/console-ui.md`): what a press adds to a flow stands
 * AFTER what the player is pointing at. The proof in a browser is `console-start-summary.spec.ts` (the launch block's
 * `offsetTop` recorded from before the press); this guard is the cheap net.
 */
const scene = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'components', 'console', 'ConsoleStartScene.vue'), 'utf8');

describe('a warning a press arms stands under the plate it qualifies — the start\'s summary', () => {
  const side = scene.slice(scene.indexOf('<aside class="con-start__summary-side">'), scene.indexOf('</aside>', scene.indexOf('<aside class="con-start__summary-side">')));
  const at = (needle: string): number => side.indexOf(needle);

  it('the scan reads the side column (its launch block and its two warnings are there)', () => {
    expect(side.length, 'the summary\'s side column').to.be.greaterThan(500);
    expect(at('class="con-start__launch"')).to.be.greaterThan(-1);
    expect(side.match(/class="con-start__skipwarn"/g)?.length, 'the two warnings of the two-press gate').to.eq(2);
  });

  it('both warnings stand AFTER the launch block — inserting one moves nothing the player points at', () => {
    const launch = at('class="con-start__launch"');
    const first = at('class="con-start__skipwarn"');
    expect(first, 'the first warning stands after the launch block').to.be.greaterThan(launch);
    // (…and after the launch block's own END: the warning is the column's, never a child of the plate that morphs.)
    const launchEnds = side.indexOf('</transition>', launch);
    expect(first).to.be.greaterThan(launchEnds);
  });

  it('CONTROL — the column as it stood (a warning before the launch block) is told apart', () => {
    const before = '<aside class="con-start__summary-side"><div v-if="armedSkip" class="con-start__skipwarn"></div><div class="con-start__launch"></div></aside>';
    expect(before.indexOf('class="con-start__skipwarn"')).to.be.lessThan(before.indexOf('class="con-start__launch"'));
  });
});
