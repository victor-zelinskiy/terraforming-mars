import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A STORY OF THE BOARD WAITS FOR ITS STAGE IN ONE PLACE (`console/boardStoryStage.ts` — FREEZE ZERO, issues #402 · #403).
 *
 * Five tellers once wrote that wait five times, and #377 taught its law — the player's own screen is not the story's
 * time — to one of them. The other four cut their stories on the wall's clock until the owner's game said so. Whoever
 * owes the presentation ledger a story does it through the one wait, or stands here with the reason its clock is its own.
 */
const ROOT = path.resolve('src/client');
const ONE_WAIT = 'src/client/console/boardStoryStage.ts';

/** file → why it owes the ledger by itself. */
const ALLOW: Readonly<Record<string, string>> = {
  'src/client/console/boardBeatPark.ts': 'the park IS the scales\' own story: its clock reads the same two answers (`boardOutOfView`, the reveal the player reads)',
  'src/client/console/startBonusGain.ts': 'not the board\'s: «Фора»\'s payout waits for the hero\'s verdict and the played card — it names whose time that is (`waitsOn` · `waitsFor`)',
  'src/client/console/screenHandoff.ts': 'a transition\'s diagnostic record, never a told story: its own bounded wait looks for itself, the ledger only lists it',
};

function sources(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const at = path.join(dir, entry.name);
    return entry.isDirectory() ? sources(at) : /\.(ts|vue)$/.test(entry.name) ? [at] : [];
  });
}

const rel = (file: string): string => path.relative(path.resolve('.'), file).replace(/\\/g, '/');

describe('boardStoryStageGuard — a story of the board is owed through the one wait', () => {
  const callers = sources(ROOT)
    .filter((file) => /\bowePresentation\(\{/.test(fs.readFileSync(file, 'utf8')))
    .map(rel).filter((file) => !file.endsWith('/presentationLedger.ts')).sort();

  it('nobody else owes the ledger a story of their own', () => {
    expect(callers, 'stand the story on `waitForBoardStage` — its clock, its telling\'s grace, its bounded player\'s time').deep.eq([ONE_WAIT, ...Object.keys(ALLOW)].sort());
  });

  it('a caller that keeps its own clock says whose time stops it, or never tells', () => {
    const silent = callers.filter((file) => {
      const text = fs.readFileSync(path.resolve(file), 'utf8');
      return !/\bwaitsOn:/.test(text) && !/ready: \(\) => false/.test(text);
    });
    expect(silent, 'a debt that ages on the wall cuts its story under the player\'s own screen').deep.eq([]);
  });
});
