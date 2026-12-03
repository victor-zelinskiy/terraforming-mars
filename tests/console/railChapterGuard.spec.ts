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
    for (const parent of ['view', 'phase', 'phase-body']) {
      expect(block(parent), `.con-jrail__${parent} is positioned`).to.match(/position:\s*relative/);
    }
  });
});
