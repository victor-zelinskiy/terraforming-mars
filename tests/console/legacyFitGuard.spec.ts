import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE LEGACY OVERVIEW'S CARDS ARE FITTED TO THE ROW AS IT IS LAID OUT — the static guard
 * (`ConsoleStartScene.vue` § fitLegacyView, `console/fit/sharedZoomFit.ts`).
 *
 * The overview's shared zoom was solved from a table of sizes (320 px a card, 22 px a gap, 56 px between the zones),
 * and the table was not the layout: on the couch layout four legacy cards stood thirty pixels wider than their stage,
 * and its clip took the first and the last of them at the sides (a field game, 2026-12-05). The solve is pinned by
 * `tests/client/console/sharedZoomFit.spec.ts` (the old one is its control); what a browser shows is the visual
 * tour's to read (`unit/cut` on the overview). This guard is the cheap net: the fit MEASURES, it re-solves when its
 * own stage's box or the set of cards changes, and no table of sizes comes back into it.
 */
const scene = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'client', 'components', 'console', 'ConsoleStartScene.vue'), 'utf8').replace(/\r\n/g, '\n');
const bodyOf = (source: string, name: string): string => {
  const at = source.indexOf(`\nfunction ${name}(`);
  return at < 0 ? '' : source.slice(at, source.indexOf('\n}\n', at));
};
/** Does a fit's body solve its zoom from a table of sizes (a card's natural width or height as a number)? */
const fromATable = (body: string): boolean => /\/ \(n \* 320\)|\/ 4(?:45|60)\b/.test(body);

describe('the legacy overview\'s cards are fitted to the row as it is laid out', () => {
  const fit = bodyOf(scene, 'fitLegacyView');

  it('the fit MEASURES the row — its seats and its zones, at the zooms the solver asks — and solves against its own stage', () => {
    expect(fit, 'fitLegacyView').to.not.equal('');
    expect(fit).to.contain('solveSharedZoom(at, ');
    expect(fit).to.match(/const at = \(zoom: number\): \{w: number, h: number\} => \{\s*pane\.style\.setProperty\('--con-legview-zoom', zoom\.toFixed\(3\)\);/);
    expect(fit).to.contain('slot.getBoundingClientRect()');
    expect(fit).to.match(/\{w: pane\.clientWidth - 2 \* ring, h: pane\.clientHeight - 2 \* ring\}/);
    expect(fromATable(fit), 'no table of sizes').to.equal(false);
  });

  it('a stage that is not laid out is not fitted (the zoom of a room of nothing is no zoom)', () => {
    expect(fit).to.match(/pane\.clientWidth === 0 \|\| pane\.clientHeight === 0\) \{\s*return;/);
  });

  it('it is re-solved when ITS OWN stage\'s box changes — and when the set of cards does', () => {
    expect(scene).to.match(/stopLegacyResize = useResizeObserver\(legacyPane\.value \?\? undefined, \(\) => \{\s*if \(legacyViewCovers\.value\) \{\s*fitLegacyView\(\);/);
    expect(scene).to.match(/watch\(\(\) => legacyOverviewCards\.value\.length, \(\) => \{\s*if \(legacyViewCovers\.value\) \{\s*void nextTick\(\(\) => fitLegacyView\(\)\);/);
  });

  describe('the wizard\'s status rail under the overview: its frame steps out with its content', () => {
    /** The layers a rail's veil names — a rail that holds its content under a layer and keeps its frame is an empty band. */
    const veiledUnder = (template: string): Array<string> => {
      // (The WIZARD's rail — the one beside `statusRailClass`; the ceremony's rail has a veil of its own, below.)
      const cls = /statusRailClass, \{'con-start__statusrail--veiled': ([^}]+)\}/.exec(template)?.[1] ?? '';
      return cls.split('||').map((term) => term.trim()).filter((term) => term !== '');
    };
    /** The layers the rail's CONTENT is held under (the `--held` class's own terms, the focus commit apart). */
    const heldUnder = (template: string): Array<string> => {
      const cls = /'con-start__status-inner--held': ([^}]+)\}/.exec(template)?.[1] ?? '';
      return cls.split('||').map((term) => term.trim()).filter((term) => term !== '' && term !== '!railCommitted');
    };

    it('every layer that holds the rail\'s content veils its frame too', () => {
      expect(heldUnder(scene), 'the layers the content is held under').to.have.members(['legacyStageOwnsScreen', 'tenderViewOwnsScreen', 'restructureCovers']);
      expect(veiledUnder(scene)).to.have.members(heldUnder(scene));
    });

    it('the CEREMONY\'s rail with nothing to say veils its frame too — no name, no state, no forecast', () => {
      // (Under a nested first action the rail's name is silent by design: the panel already names the corporation.)
      expect(scene).to.match(/class="con-start__statusrail" :class="\[ceremonyRailClass, \{[^}]*'con-start__statusrail--veiled': ceremonyRailSilent\}\]"/);
      expect(scene).to.match(/const ceremonyRailSilent = computed\(\(\): boolean => \{\s*return embedPresenting\.value \|\| ceremonyStatusName\.value === '' && ceremonyStatusText\.value === '' && !queueForecastShown\.value;/);
    });

    it('CONTROL — a rail veiled under the tenders alone is told apart', () => {
      const stood = '<div class="con-start__statusrail" :class="[statusRailClass, {\'con-start__statusrail--veiled\': tenderViewOwnsScreen || restructureCovers}]">' +
        '<div :class="{\'con-start__status-inner--held\': !railCommitted || legacyStageOwnsScreen || tenderViewOwnsScreen || restructureCovers}">';
      expect(veiledUnder(stood)).to.not.have.members(heldUnder(stood));
    });
  });

  it('CONTROL — the fit as it stood is told apart', () => {
    const stood = '\nfunction fitLegacyView(): void {\n  const availW = pane.clientWidth - (zones - 1) * zoneGap - (n - zones) * cardGap - 32 * s;\n' +
      '  const zoom = Math.min(1.7 * s, availH / 460, availW / (n * 320));\n}\n';
    expect(fromATable(bodyOf(stood, 'fitLegacyView'))).to.equal(true);
    expect(bodyOf(stood, 'fitLegacyView')).to.not.contain('solveSharedZoom(');
  });
});
