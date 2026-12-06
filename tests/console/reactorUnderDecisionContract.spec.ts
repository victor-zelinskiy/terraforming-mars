import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * A CLASS USED AS A CONTRACT IS HELD (#199). The start tells «the player's own decision covers this face» by the name
 * of the surface on top (`ConsoleStartScene.startReactorUnderDecision` reads `con-composer` in the end verdict's `by`):
 * every composer the player can open over the opening must keep that class on its ROOT. If one renames it, the cure
 * silently stops and the reactor waits out its ceiling again under the composer. This row turns red instead.
 */
describe('a reactor\'s face under the player\'s composer — the class the start reads is every composer root\'s', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(10_000);
  const root = path.resolve(__dirname, '..', '..', 'src', 'client', 'components', 'console');
  const read = (file: string): string => fs.readFileSync(path.join(root, file), 'utf8');

  it('the start reads `con-composer` off the surface on top, and every composer root carries it', () => {
    const scene = read('ConsoleStartScene.vue');
    const predicate = scene.slice(scene.indexOf('function startReactorUnderDecision'), scene.indexOf('function startReactorUnderDecision') + 900);
    expect(predicate, 'the predicate is where it was').to.contain('verdict.why === \'covered\'');
    expect(predicate, 'and reads the composer by its class').to.contain('con-composer');
    for (const file of ['ConsoleActionComposer.vue', 'ConsolePlayCardConfirm.vue', 'ConsoleCorpFirstActionConfirm.vue']) {
      const template = read(file);
      const first = /<template>\s*<([a-z-]+)([^>]*)>/.exec(template);
      expect(first, `${file}: a template with a root element`).to.not.equal(null);
      expect(first![2], `${file}: its root carries the class the start reads`).to.match(/class="con-composer(\s|")/);
    }
  });
});
