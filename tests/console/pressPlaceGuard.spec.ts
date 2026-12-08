import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * WHAT A PRESS ARMS STANDS UNDER THE PLATE IT QUALIFIES — AND IT IS A NOTE, NEVER AN ALARM: the static guard of the
 * start's two-press gate.
 *
 * ITS PLACE. The summary's side column is a flow. What the two-press gate says («no project bought», the tenders the
 * start would leave to the buyback) was a `v-if` block ABOVE the launch plate: the first A inserted it, and the plate
 * that carries the very A to press again stood a block lower in that frame — 235 px at 4K, in one frame, at full
 * opacity — then jumped back as it began to leave (the browser's own shift record:
 * `motion/displaced/div.con-start__wait`, every census of a start with no project bought, 2026-12-03 / 05).
 * NOTHING THE PLAYER LOOKS AT MOVES AT A PRESS (`.claude/rules/console-ui.md`): what a press adds to a flow stands
 * AFTER what the player is pointing at. The proof in a browser is `console-start-summary.spec.ts` (the launch block's
 * `offsetTop` recorded from before the press); this guard is the cheap net.
 *
 * ITS VOICE (the owner, 2026-12-06 — a field game's summary): it was an amber box with a warning sign and one dense
 * sentence, the buyback's worth buried in it as words — «a legacy warning» about a choice the game allows. It is ONE
 * note of the family now: what stays behind is named, what it is worth is a NUMBER with its coin, and one verb goes
 * on. The screen census names the old voice by itself (`copy/warning-sign/div.con-start__skipwarn`).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const scene = fs.readFileSync(path.join(ROOT, 'src', 'client', 'components', 'console', 'ConsoleStartScene.vue'), 'utf8').replace(/\r\n/g, '\n');
const sheet = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'console.less'), 'utf8').replace(/\r\n/g, '\n');

const NOTE = 'class="con-start__startnote con-start__skipwarn"';
/** The markup with its comments taken out (a comment may quote what the column was). */
const live = (markup: string): string => markup.replace(/<!--[\s\S]*?-->/g, '');
/** What is wrong with a gate's note as a VOICE — an empty list is a note. */
function alarms(markup: string): Array<string> {
  const text = live(markup);
  const found: Array<string> = [];
  if (text.includes('⚠')) {
    found.push('a warning sign in the copy');
  }
  if (!/<b class="con-start__startnote-amount" data-start-note-buyback>\+\{\{ tenderBuyback \}\}<i class="resource_icon resource_icon--megacredits con-start__mc" aria-hidden="true"><\/i><\/b>/.test(text)) {
    found.push('the buyback is not a number with its coin');
  }
  if ((text.match(/class="con-start__startnote-row"/g) ?? []).length !== 2) {
    found.push('the two facts are not two rows of one plate');
  }
  return found;
}

describe('what a press arms stands under the plate it qualifies, as a note — the start\'s summary', () => {
  const from = scene.indexOf('<aside class="con-start__summary-side">');
  const side = scene.slice(from, scene.indexOf('</aside>', from));
  const at = (needle: string): number => side.indexOf(needle);

  it('the scan reads the side column (its launch block and the gate\'s ONE note are there)', () => {
    expect(side.length, 'the summary\'s side column').to.be.greaterThan(500);
    expect(at('class="con-start__launch"')).to.be.greaterThan(-1);
    expect(side.split(NOTE).length - 1, 'one note for both facts of the two-press gate').to.eq(1);
  });

  it('the note stands AFTER the launch block — inserting it moves nothing the player points at', () => {
    const launch = at('class="con-start__launch"');
    const note = at(NOTE);
    expect(note, 'the note stands after the launch block').to.be.greaterThan(launch);
    // (…and after the launch block's own END: the note is the column's, never a child of the plate that morphs.)
    const launchEnds = side.indexOf('</transition>', launch);
    expect(note).to.be.greaterThan(launchEnds);
  });

  it('IT IS A NOTE, NEVER AN ALARM: no warning sign, the buyback a number with its coin, both facts rows of one plate', () => {
    expect(alarms(side)).to.deep.equal([]);
    // The number is the count times the catalog's own price — computed, never a sentence's words.
    expect(scene).to.match(/const tenderBuyback = computed\(\(\): number => \{\s*return openStartTenders\.value\.length \* TENDER_COMPENSATION_MC;\s*\}\);/);
    // The hook the campaign's e2e waits for stands on the tenders' row, with their names in it.
    expect(live(side)).to.match(/data-start-note-row="tenders" data-start-tender-warning>[\s\S]*?v-for="name in openTenderNames"/);
  });

  it('…drawn in the summary\'s own calm material: a hairline, no amber, no wash of a state\'s colour', () => {
    const at2 = sheet.indexOf('\n    &__startnote {');
    expect(at2, 'the note\'s rule').to.be.greaterThan(-1);
    const rule = sheet.slice(at2, sheet.indexOf('\n    }', at2));
    expect(rule).to.match(/box-shadow: inset 0 0 0 \.05rem fade\(@con-cyan, \d+%\);/);
    expect(rule).to.not.match(/@con-amber|@con-red|#ff/i);
    expect(sheet, 'the rule the note replaced is gone').to.not.match(/&__skipwarn\b/);
  });

  describe('CONTROL — the column as it stood is told apart', () => {
    it('a block before the launch plate', () => {
      const before = `<aside class="con-start__summary-side"><div v-if="armedSkip" ${NOTE}></div><div class="con-start__launch"></div></aside>`;
      expect(before.indexOf(NOTE)).to.be.lessThan(before.indexOf('class="con-start__launch"'));
    });

    it('the amber sentence with its warning sign', () => {
      const stood = '<div v-if="armedSkip" class="con-start__skipwarn">\n  ⚠ {{ $t(\'You are not buying any project cards\') }} — {{ $t(\'Press again to confirm\') }}\n</div>' +
        '<div v-if="armedTenders" class="con-start__skipwarn" data-start-tender-warning>\n  ⚠ {{ tenderWarningText }}\n</div>';
      expect(alarms(stood)).to.deep.equal([
        'a warning sign in the copy',
        'the buyback is not a number with its coin',
        'the two facts are not two rows of one plate',
      ]);
    });

    it('a warning sign quoted in a COMMENT is no alarm', () => {
      expect(live('<!-- it was «⚠ …» -->')).to.equal('');
    });
  });
});
