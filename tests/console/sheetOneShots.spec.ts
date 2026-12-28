import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {SHEET_ONE_SHOTS} from '../testing/sheetOneShots';

/*
 * THE BOTTLE PLAYS WHAT THE SHEET SAYS (`tests/testing/sheetOneShots.ts`): a row whose name or length parted from the stylesheet would end a wait of the product at
 * a moment no player ever sees.
 */
describe('the one-shots of the sheet the bottle plays', () => {
  const sheet = (file: string): string => fs.readFileSync(path.resolve(__dirname, '..', '..', 'src', 'styles', file), 'utf8');
  for (const shot of SHEET_ONE_SHOTS) {
    it(`${shot.name} plays ${shot.ms} ms, by ${shot.sheet}`, () => {
      const text = sheet(shot.sheet);
      expect(text, 'it is declared there').to.include(`@keyframes ${shot.name} {`);
      const played = new RegExp(`animation: ${shot.name} calc\\((\\d+)ms \\* var\\(--motion-scale, 1\\)\\)[^;]*;\\s*(?:animation-delay: calc\\(\\((\\d+)ms \\+ var\\(--i, 0\\) \\* (\\d+)ms\\))?`).exec(text);
      expect(played, 'and played there').to.not.equal(null);
      expect(Number(played?.[1])).to.equal(shot.ms);
      expect([shot.delayMs?.(0) ?? 0, shot.delayMs?.(2) ?? 0]).to.deep.equal([Number(played?.[2] ?? 0), Number(played?.[2] ?? 0) + 2 * Number(played?.[3] ?? 0)]);
    });
  }
});
