/*
 * EVERY LEAVE HAS ITS WAY BACK. A surface that stays in the document through its leave (a `v-show`, the Parliament's one instance) can be shown again inside it,
 * and then everything the leave writes has to go: a fade that holds its last frame, a frozen place, a deaf pointer, a wait for tokens that ends in a dissolve.
 * One of the two roads had no way back, and whole sittings were played on a surface at nothing (2027-01-02). What goes is pinned by
 * `tests/client/console/surfaceLeaveTakenBack.spec.ts`; here: nobody plays a leave without it.
 */
import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

const CLIENT = path.resolve('src/client');
function filesOf(dir: string, ext: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const at = path.join(dir, entry.name);
    return entry.isDirectory() ? filesOf(at, ext) : entry.name.endsWith(ext) ? [at] : [];
  });
}
const named = (file: string): string => path.relative(CLIENT, file).replaceAll('\\', '/');

describe('a surface\'s leave has its way back', function() {
  // (Every source of the client is read: a budget for a busy disk, never a timing.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);

  it('a transition over a surface hidden by `v-show` names the cancel beside the leave', () => {
    let seen = 0;
    const deaf = filesOf(CLIENT, '.vue').flatMap((file) => {
      const template = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
      return [...template.matchAll(/<transition\b[^>]*@leave="(\w+)"[^>]*>\s*<(\w+)([^>]*)>/gi)].filter(([tag]) => tag.includes('v-show=')).flatMap(([tag, hook, component]) => {
        seen++;
        return tag.includes('@leave-cancelled=') ? [] : [`${named(file)}: ${component} (${hook})`];
      });
    });
    expect(seen, 'the search still finds the surfaces it is about').to.be.at.least(3);
    expect(deaf).to.deep.equal([]);
  });

  it('a leave played by hand — no transition of Vue\'s to cancel it — is taken back by the one who played it', () => {
    const played = filesOf(CLIENT, '.ts').filter((file) => /^\s*surfaceLeaveHook\((?!el: Element)/m.test(fs.readFileSync(file, 'utf8')));
    // (`cardActionsController` is the body of a transition's own `@leave`: its cancel is the transition's.)
    const byHand = played.map(named).filter((file) => file !== 'console/shell/cardActionsController.ts');
    expect(byHand).to.deep.equal(['console/shell/parliamentController.ts']);
    for (const file of byHand) {
      expect(fs.readFileSync(path.join(CLIENT, file), 'utf8'), file).to.match(/parliamentLeaving\.value\) \{\s*surfaceLeaveTakenBack\(el\);/);
    }
  });
});
