import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * WHETHER A RIVAL'S SCORE IS OPEN HAS ONE ANSWER ON THE CONSOLE (`src/client/console/seatScore.ts`). Four surfaces each read the game's
 * option for themselves, and none of them knew that the finale opens the score: past the podium the information screen still promised it.
 */
describe('a seat\'s score: the option that hides it is read in one place', () => {
  it('no console surface reads `gameOptions.showOtherPlayersVP` for itself', () => {
    const readers: Array<string> = [];
    let looked = 0;
    const walk = (dir: string): void => fs.readdirSync(dir, {withFileTypes: true}).forEach((entry) => {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(file);
      } else if (/\.(vue|ts)$/.test(entry.name)) {
        looked++;
        if (/gameOptions\??\.showOtherPlayersVP/.test(fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''))) {
          readers.push(entry.name);
        }
      }
    });
    walk('src/client/console');
    walk('src/client/components/console');
    expect(looked, 'the console was read').to.be.greaterThan(500);
    expect(readers).to.deep.eq(['seatScore.ts']);
  });
});
