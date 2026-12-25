import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A CARD STILL OWED STANDS OVER THE RESULTS OF A FINISHED GAME (a reload into an ended game: `padRouterController` — «the cards must be
 * takeable, no silent loss even at the finish line»). The pad gives every press to the card; the bar stood on the results' branch and
 * said «A Подтвердить» — their verb — over a press that takes the card, and the dim lay UNDER the results, so their numbers read
 * through the card's own caption.
 */
describe('a drawn card over the results of a finished game: the bar and the dim follow the pad', () => {
  const read = (...at: Array<string>): string => fs.readFileSync(path.join(__dirname, '..', '..', 'src', ...at), 'utf8');
  const pad = read('client', 'console', 'shell', 'padRouterController.ts');
  const bar = read('client', 'console', 'shell', 'commandBarController.ts');

  it('the pad hands the press to the card first (the design the bar follows)', () => {
    const rung = pad.indexOf(`notePadRung('endgame')`);
    expect(rung, 'the results\' rung').greaterThan(-1);
    const card = pad.indexOf('shell.consoleRevealMode !== undefined', rung);
    const results = pad.indexOf(`at<ExposedOf<typeof ConsoleEndgameWorkspace>>('endgameWs'), 'endgameWs', intent)`, rung);
    expect(card, 'the card is asked').greaterThan(rung);
    expect(card, '…before the results').lessThan(results);
  });

  it('the bar\'s two branches of the results — its commands and its name — stand only when no card stands over them', () => {
    const conditions = [...bar.matchAll(/if \(shell\.endgameStageUp[^{]*\{/g)].map((m) => m[0]);
    expect(conditions.length, 'the name and the commands').to.eq(2);
    for (const condition of conditions) {
      expect(condition, condition).to.include('shell.consoleRevealMode === undefined');
    }
  });

  it('the dim lies between the results and the card', () => {
    const css = read('styles', 'console_endgame.less');
    const shade = /\.con-root--endgame \{(?:[^{}]|\{[^{}]*\})*?\.con-shade \{[^{}]*z-index: (\d+);/.exec(css);
    const results = /\.con-endgame \{[^{}]*z-index: (\d+);/.exec(css);
    const card = /\n\.con-reveal \{[^{}]*z-index: (\d+);/.exec(read('styles', 'console.less'));
    expect([results?.[1], shade?.[1], card?.[1]].map((z) => z === undefined), 'the three layers are declared').to.deep.eq([false, false, false]);
    expect(Number(shade![1])).greaterThan(Number(results![1])).lessThan(Number(card![1]));
  });
});
