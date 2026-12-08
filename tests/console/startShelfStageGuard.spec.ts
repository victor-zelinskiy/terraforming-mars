import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * «РАЗЫГРАНО» STANDS WHOLE UNDER A STAGE PANEL — the static guard (`console.less` § «РАЗЫГРАНО» STAYS ON STAGE,
 * `ConsoleStartScene.vue` § fitStageSeat, `startQueueLayout.stageSeatZoom`).
 *
 * While a stage panel owns the start's room (a corporation's first action, a bonus action) the played shelf stays lit:
 * the seated card comes out of it and settles back into it. It used to TUCK — the band capped at a peek of 9 rem, its
 * piles aligned to the top and running under the band's edge on purpose. What a player saw was what was drawn: cards
 * cut in half by a box (a field game, 2026-12-05; the screen census: `unit/cut/…/aside.con-start__played`). And the
 * hero seat was one size on every screen: on the handheld layout it stood past both edges of its zone.
 *
 * What a browser shows is the e2e's (`console-first-action-draw.spec.ts`: no pile cropped, the zone ends where the
 * shelf begins, the seat inside the zone) and the census's. This guard is the cheap net:
 *   · no rule crops the shelf while a stage panel owns the room;
 *   · the stage's zone is tied to the shelf's own top edge — not to a constant written twice;
 *   · the seat's size is ONE token the scene fits to the zone, read by the card, its width and the briefing's offset.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, 'src', ...parts), 'utf8').replace(/\r\n/g, '\n');
const strip = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');

const less = strip(read('styles', 'console.less'));
const scene = read('client', 'components', 'console', 'ConsoleStartScene.vue');

/** The bodies of the rules of a sheet whose selector names the shelf under the «stage panel» state. */
function shelfOnStageRules(sheet: string): Array<string> {
  return [...sheet.matchAll(/&--shelfstage \.con-splayed[^{]*\{([^}]*)\}/g)].map((m) => m[1]);
}
/** What crops the shelf in those rules — an empty list is a shelf that stands whole. */
function crops(sheet: string): Array<string> {
  const found: Array<string> = [];
  for (const body of shelfOnStageRules(sheet)) {
    if (/\bmax-height:/.test(body)) {
      found.push('the shelf is capped (`max-height`) while a stage panel owns the room');
    }
    if (/\bheight:\s*[\d.]/.test(body)) {
      found.push('the shelf is given a height of its own while a stage panel owns the room');
    }
  }
  return found;
}

describe('«РАЗЫГРАНО» stands whole under a stage panel', () => {
  it('no rule crops the shelf while a stage panel owns the room', () => {
    expect(crops(less)).to.deep.equal([]);
  });

  it('the stage\'s zone ends where the shelf begins: its bottom is anchored to the shelf\'s own top', () => {
    expect(less).to.match(/&__played \{ anchor-name: ~"--con-start-shelf"; \}/);
    const zone = /&__embed--shelfstage \{([^}]*)\}/.exec(less)?.[1] ?? '';
    const bottoms = [...zone.matchAll(/\bbottom:\s*([^;]+);/g)].map((m) => m[1]);
    expect(bottoms.length, 'the constant for an engine with no anchors, then the anchor').to.equal(2);
    expect(bottoms[1], 'the LAST declaration — the one an engine with anchors keeps').to.equal('~"calc(anchor(--con-start-shelf top) + .9rem)"');
  });

  it('the seat\'s size is one token: the card, its width and the briefing\'s offset read it, the scene fits it', () => {
    expect(less).to.match(/--con-fa-seat-zoom: calc\(0\.92 \* var\(--con-ui-scale, 1\)\);/);
    expect(less).to.match(/--con-fa-seat-w: calc\(320px \* var\(--con-fa-seat-zoom\)\);/);
    expect(less, 'the seated card is zoomed by the token').to.match(/width: var\(--con-fa-seat-w\);\s*border-radius: \.6rem;\s*> \* \{ zoom: var\(--con-fa-seat-zoom\); \}/);
    expect(less, 'no second copy of the design\'s number on the seat').to.not.match(/[\s{]zoom: calc\(0\.92 \* var\(--con-ui-scale, 1\)\)/);
    // The scene: the zone is read where a stage panel takes the room (in the patch's own flush) and whenever its box
    // changes; the fit is the shared pure one.
    const fitAt = scene.indexOf('\nfunction fitStageSeat(): void {');
    expect(fitAt, 'fitStageSeat').to.be.greaterThan(-1);
    const fit = scene.slice(fitAt, scene.indexOf('\n}\n', fitAt));
    expect(fit).to.contain('stageSeatZoom(zone.clientHeight, ');
    expect(fit).to.contain('rootEl.style.setProperty(\'--con-fa-seat-zoom\', zoom.toFixed(3));');
    expect(fit, 'where the design fits, the sheet\'s own value stands').to.contain('rootEl.style.removeProperty(\'--con-fa-seat-zoom\');');
    // THE SEAT IS FITTED BEFORE ANYTHING AIMS AT IT — a post-flush watch, ARMED AT THE MOUNT: made in the set-up's own
    // order it reads `shelfOnStage` before the computeds it stands on exist («before initialization» — the scene
    // never mounts; the stand's first build, 2026-12-08).
    expect(scene).to.match(/stopStageSeatWatch = watch\(\[shelfOnStage, \(\) => embedSourceVisible\.value !== undefined\], \(\) => fitStageSeat\(\), \{flush: 'post'\}\);/);
    const mountAt = scene.lastIndexOf('\nonMounted(', scene.indexOf('stopStageSeatWatch = watch('));
    const setupWatchAt = scene.indexOf('\nwatch([shelfOnStage');
    expect(mountAt, 'the watch stands inside the mount hook').to.be.greaterThan(-1);
    expect(setupWatchAt, 'no set-up-level watch of the stage\'s computeds').to.equal(-1);
    // …and the zone's observer FOLLOWS THE ELEMENT (the zone lives in the ceremony's `v-if`).
    expect(scene).to.match(/stopStageZoneWatch = watch\(stageZone, \(zone\) => \{\s*stopStageZoneObs\?\.\(\);\s*stopStageZoneObs = zone === null \|\| zone === undefined \? undefined : useResizeObserver\(zone, \(\) => fitStageSeat\(\)\)\.stop;\s*\}, \{immediate: true, flush: 'post'\}\);/);
    for (const stop of ['stopStageSeatWatch?.();', 'stopStageZoneWatch?.();', 'stopStageZoneObs?.();']) {
      expect(scene, `the unmount takes ${stop} back`).to.contain(stop);
    }
  });

  it('CONTROL — the sheet as it stood (the tuck) is told apart', () => {
    const stood = '    &--shelfstage .con-splayed {\n        max-height: var(--con-start-shelf-peek);\n        align-items: flex-start;\n    }\n' +
      '    &--shelfstage .con-splayed__head { justify-content: flex-start; }\n';
    expect(crops(stood)).to.deep.equal(['the shelf is capped (`max-height`) while a stage panel owns the room']);
  });
});
