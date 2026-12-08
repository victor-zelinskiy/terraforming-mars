import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * THE RAIL TELLS NO HISTORY THAT DID NOT HAPPEN, AND IT MAKES ROOM — the static guard (the behaviour:
 * `tests/client/console/projectsChapter.spec.ts`, `tests/client/components/console/consoleJourneyRail.spec.ts`).
 *
 * ① The «ПРОЕКТЫ» chapter of the start's rail is asked of ONE rule (`projectsChapterExists` — a purchase, never a
 *   hand). The scene used to answer it off the hand: a prelude that DRAWS filled it, and the rail gained «ПРОЕКТЫ ✓»
 *   for a purchase that never happened — 239 px of the rail displaced in one frame, and back again when the scene
 *   completed (the motion-continuity witness on the box, 2026-12-03). The rail's `boughtCards` reads the rule's two
 *   answers and nothing else.
 * ② A chapter that joins a standing rail opens its place: the component's ONE reaction to its phases reads the row
 *   where it stands and glides what the patch displaced (`surfaceMotion/layoutGlide`). A rail that marks its arrivals
 *   without that reading is the defect again.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (file: string): string => fs.readFileSync(path.join(ROOT, file), 'utf8');

describe('the workspace rail: a chapter is a fact, and its arrival opens its place', () => {
  it('① the start scene answers «were projects bought» by the rule — never by the hand', () => {
    const scene = read('src/client/components/console/ConsoleStartScene.vue');
    const answers = [...scene.matchAll(/^\s*boughtCards:\s*(.+?),?\s*$/gm)].map((m) => m[1].replace(/,$/, ''));
    expect(answers.length, 'the rail\'s compositions in the scene').to.be.at.least(2);
    expect(answers.filter((a) => !/^projectsChapter(Known|Stands)\.value$/.test(a)),
      '`boughtCards` read off something else than the rule').to.deep.equal([]);
    const rule = /projectsChapterExists\(\{[^}]*\}\)/g;
    const asked = scene.match(rule) ?? [];
    expect(asked.length, 'the scene asks the rule').to.be.at.least(2);
    expect(scene, 'the latch is written where the chapter stands').to.match(/state\.projectsChapterSeen = true/);
  });

  it('② the rail reads the row BEFORE it marks an arrival, and glides what the patch displaced', () => {
    const rail = read('src/client/components/console/foundation/ConsoleJourneyRail.vue');
    const read1 = rail.indexOf('layoutLefts(root.value, RAIL_BLOCKS)');
    const glide = rail.indexOf('glideFromLefts(stood, RAIL_GLIDE_MS)');
    const mark = rail.indexOf('arrivedKeys.value.add(key)');
    expect(read1, 'the row is read').to.be.greaterThan(-1);
    expect(glide, 'the displaced blocks are glided').to.be.greaterThan(read1);
    expect(mark, 'the arrivals are marked after the reading').to.be.greaterThan(read1);
    expect(rail.match(/watch\(\(\) => props\.phases/g) ?? [], 'ONE reaction to the phases (its order is in its body)').to.have.lengthOf(1);
  });

  it('② every level the glide reads sits in a positioned parent (`offsetLeft` is asked of it)', () => {
    const less = read('src/styles/console.less');
    const block = (selector: string): string => {
      const at = less.indexOf(`\n    &__${selector} {`, less.indexOf('\n.con-jrail {'));
      expect(at, `the rule of .con-jrail__${selector}`).to.be.greaterThan(-1);
      return less.slice(at, less.indexOf('\n    }', at));
    };
    for (const parent of ['view', 'phase', 'phase-fold', 'phase-body']) {
      expect(block(parent), `.con-jrail__${parent} is positioned`).to.match(/position:\s*relative/);
    }
  });

  /*
   * ③ THE RAIL NEVER ENDS BEFORE THE STEP THE PLAYER STANDS ON. Two clips stood between a long flow and its last step,
   *   each a measured NUMBER: the root's reserve (44 rem, then 50) and the open chapter's `max-width` (36 rem). A
   *   campaign's opening — КОРПОРАЦИЯ · СЛИЯНИЕ · ПРОЕКТЫ · НАСЛЕДИЕ ПРОЕКТОВ · ПРОЛОГ · ПЕРВОЕ ДЕЙСТВИЕ — passed both,
   *   and the rail stopped at «ПРОЛОГ» while the crumb over it said «ПЕРВОЕ ДЕЙСТВИЕ» (a field game, 2026-12-05; the
   *   screen census: `text/cut/span.con-jrail__label`). The reserve is the rail's own ROW now, and the chapter's body
   *   unfolds to its CONTENT (one grid track `0fr → 1fr`). What a browser shows is the e2e's
   *   (`start-scene-profiles.spec.ts` — the open body against what it holds; `console-corp-first-action.spec.ts` —
   *   every item inside the rail) and the census's; this is the cheap net: no number comes back.
   */
  describe('③ the rail never ends before the step the player stands on', () => {
    const less = read('src/styles/console.less').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
    const railAt = less.indexOf('\n.con-jrail {');
    const rail = less.slice(railAt, less.indexOf('\n}\n', railAt));
    const block = (selector: string, from = rail): string => {
      const at = from.indexOf(`\n    &__${selector} {`);
      return at < 0 ? '' : from.slice(at, from.indexOf('\n    }', at));
    };
    /** What caps a chapter's map in a rule — an empty list is a fold that opens to its content. */
    const caps = (fold: string, body: string, open: string): Array<string> => {
      const found: Array<string> = [];
      if (/max-width:\s*[\d.]+rem/.test(fold + body + open)) {
        found.push('the open chapter is ridden to a `max-width` in rem');
      }
      if (!/grid-template-columns:\s*0fr;/.test(fold) || !/grid-template-columns:\s*1fr;/.test(open)) {
        found.push('the fold is not one grid track ridden `0fr → 1fr`');
      }
      if (!/min-width:\s*0;/.test(body) || !/overflow:\s*hidden;/.test(body)) {
        found.push('the body cannot be folded to nothing (`min-width: 0`, `overflow: hidden`)');
      }
      return found;
    };

    it('the open chapter unfolds to its content: one grid track, no cap', () => {
      const openAt = rail.indexOf('\n    &__phase--open &__phase-fold {');
      expect(openAt, 'the open fold\'s rule').to.be.greaterThan(-1);
      const open = rail.slice(openAt, rail.indexOf('\n    }', openAt));
      expect(caps(block('phase-fold'), block('phase-body'), open)).to.deep.equal([]);
      expect(block('phase-fold'), 'the fold rides on the motion scale').to.match(
        /transition:\s*grid-template-columns calc\(\d+ms \* var\(--motion-scale, 1\)\) @con-ease-enter,/);
    });

    it('the reserve is the rail\'s own row — in every profile, never a number', () => {
      const reserves = [...less.matchAll(/--con-jrail-expanded-w:\s*([^;]+);/g)].map((m) => m[1].trim());
      expect(reserves, 'one declaration, the row').to.deep.equal(['100%']);
    });

    it('the template folds the body it lists: the fold holds the body, the body its items', () => {
      const vue = read('src/client/components/console/foundation/ConsoleJourneyRail.vue').replace(/\r\n/g, '\n');
      expect(vue).to.match(/<div class="con-jrail__phase-fold">\s*<div class="con-jrail__phase-body"/);
      expect(vue, 'the glide\'s blocks name the fold').to.contain('.con-jrail__phase-head, .con-jrail__phase-fold, ');
    });

    it('CONTROL — the rules as they stood are told apart', () => {
      const stoodBody = '\n    &__phase-body {\n        min-width: 0;\n        max-width: 0;\n        overflow: hidden;\n' +
        '        transition:\n            max-width calc(280ms * var(--motion-scale, 1)) @con-ease-enter;\n    }';
      const stoodOpen = '\n    &__phase--open &__phase-body {\n        max-width: 36rem;\n    }';
      expect(caps('', stoodBody, stoodOpen)).to.deep.equal([
        'the open chapter is ridden to a `max-width` in rem',
        'the fold is not one grid track ridden `0fr → 1fr`',
      ]);
      expect([...'    --con-jrail-expanded-w: min(50rem, 100%);'.matchAll(/--con-jrail-expanded-w:\s*([^;]+);/g)].map((m) => m[1].trim()))
        .to.not.deep.equal(['100%']);
    });
  });
});
