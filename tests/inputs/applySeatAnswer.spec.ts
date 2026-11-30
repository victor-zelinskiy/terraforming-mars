import {expect} from 'chai';
import * as fs from 'node:fs';
import * as path from 'node:path';

/*
 * A SEAT'S ANSWER HAS ONE WAY IN (`src/server/inputs/applySeatAnswer.ts`). The steps around the engine's own `process`
 * were kept by each route — and by the engine fuzz, which judges the routes — in a copy of its own, and the copies
 * parted: the batch route lacked two laws of the single one. What the function does is held where it is seen: the
 * routes' own specs (`tests/routes/PlayerInput*.spec.ts`). This one holds that nobody keeps a copy again.
 */
const STEP = /\bplayer\.process\(|\b(?:sealCardDrawReveals|expireSupersededStagedTail|replayBatch|drainBatchTail)\(/;

/** Where the steps are DEFINED (a definition is not a copy), and the one place they are put together. */
const OWN: ReadonlySet<string> = new Set([
  'src/server/IPlayer.ts',
  'src/server/Player.ts',
  'src/server/inputs/deferredInputBatch.ts',
  'src/server/inputs/applySeatAnswer.ts',
]);

/** The lines of code that take a step — comments may name it. */
function stepsIn(source: string): Array<string> {
  return source.split('\n')
    .map((line) => line.trim())
    .filter((line) => !/^(?:\*|\/\/|\/\*)/.test(line) && STEP.test(line.replace(/\/\/.*$/, '')));
}

function sourcesUnder(dir: string): Array<string> {
  return fs.readdirSync(dir, {recursive: true, withFileTypes: true})
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .map((entry) => path.join(entry.parentPath, entry.name).replace(/\\/g, '/'));
}

describe('applySeatAnswer — a seat\'s answer has one way in', () => {
  it('nothing in the server takes a step of it by itself', () => {
    const files = sourcesUnder('src/server').filter((file) => !OWN.has(file));
    expect(files.length, 'the server was read').to.be.greaterThan(1000);
    expect(files.flatMap((file) => stepsIn(fs.readFileSync(file, 'utf8')).map((line) => `${file}: ${line}`))).to.deep.eq([]);
  });

  it('both routes go through it', () => {
    expect(fs.readFileSync('src/server/routes/PlayerInput.ts', 'utf8')).to.match(/\n\s+applySeatAnswer\(player, entity\);/);
    expect(fs.readFileSync('src/server/routes/PlayerInputBatch.ts', 'utf8')).to.match(/\n\s+applySeatBatch\(player, inputResponses\);/);
  });

  it('the engine fuzz judges THAT function, never a copy of it', () => {
    const fuzz = fs.readFileSync('tests/fuzz/engineFuzz.ts', 'utf8');
    expect(stepsIn(fuzz)).to.deep.eq([]);
    expect(fuzz).to.include('applySeatAnswer(player, answer);');
  });

  it('…and the search sees a copy — each step, and not its name in a comment', () => {
    for (const line of [
      '      player.process(entity);', '  player.sealCardDrawReveals();', 'expireSupersededStagedTail(player);',
      '  replayBatch(player, [answer]);', '    drainBatchTail(player); // the parked one',
    ]) {
      expect(stepsIn(`const a = 1;\n${line}\n`), line).to.have.length(1);
    }
    expect(stepsIn(' * `drainBatchTail(player)` lands it\n// replayBatch(player, batch)\nthis.process(player, 1);\n')).to.deep.eq([]);
  });
});
