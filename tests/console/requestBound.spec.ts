import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {codeOnly} from './shellSource';

/*
 * WHAT THE PAGE ASKS THE SERVER HAS AN END (`console/session/answerInTime.ts`). Every `fetch(` of the client is read here: it hands on a `signal` somebody
 * cuts it by, or it is named below with why nobody waits for its answer. A new request without either is the freeze this guard was written for: a flag
 * («Executing…», «Deleting…») that a silent server holds over the screen, B included.
 */
const SRC = path.resolve(__dirname, '../../src/client');

const NOBODY_WAITS: Readonly<Record<string, string>> = {
  'components/admin/GameOverview.vue': 'the server\'s own overview, a page with no game and no pad',
  'components/GamesOverview.vue': 'the server\'s own overview, a page with no game and no pad',
  'components/LoadGameForm.vue': 'the old form of the server\'s owner; nothing is held while it loads',
  'components/auth/LoginHome.vue': 'the login page of a public server',
  'oauth.ts': 'the login page of a public server',
  'components/console/ConsoleCardActions.vue': 'the figures of the panel: it shows its base note until they come',
  'components/endgame/endgameFactsCache.ts': 'the results stand on their own insights until the facts come',
  'components/marsbot/botTurnAck.ts': 'said and forgotten: the scheduler\'s own bound is the authority',
  'console/fieldRecorder.ts': 'the field log\'s line, said and forgotten',
  'diagnostics/frameSymbols.ts': 'the names of a stack\'s frames, for a report',
  'components/console/parliament/ConsoleResolutionsPlayground.vue': 'the developer\'s playground',
};

function sources(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? sources(file) : /\.(ts|vue)$/.test(entry.name) ? [file] : [];
  });
}

/** The words between the brackets of the call that opens at `at`. */
function argsOf(code: string, at: number): string {
  let depth = 0;
  for (let i = at; i < code.length; i++) {
    depth += code[i] === '(' ? 1 : code[i] === ')' ? -1 : 0;
    if (depth === 0) {
      return code.slice(at, i + 1);
    }
  }
  return code.slice(at);
}

/** The file's `fetch(` calls with no signal in them. */
function unbounded(code: string): number {
  return [...code.matchAll(/(?<![\w$'"-])(?:window\.)?fetch\(/g)]
    .filter((m) => !/\bsignal\b/.test(argsOf(code, (m.index ?? 0) + m[0].length - 1))).length;
}

describe('every request of the page has an end', () => {
  const found = sources(SRC).map((file) => ({
    file: path.relative(SRC, file).replace(/\\/g, '/'), calls: unbounded(codeOnly(fs.readFileSync(file, 'utf8'))),
  })).filter(({calls}) => calls > 0);

  it('the reader reads both forms (anti-vacuous)', () => {
    expect([unbounded('const a = await fetch(url);'), unbounded('fetch(url, {method: \'POST\', body: f(x)})'), unbounded('fetch(url, {signal})'),
      unbounded('fetch(url, cut === undefined ? init : {...init, signal: cut.signal})'), unbounded('prefetch(url)')]).to.deep.equal([1, 1, 0, 0, 0]);
  });

  it('it is cut by somebody, or named here with why nobody waits', () => {
    expect(found.map(({file}) => file).filter((file) => NOBODY_WAITS[file] === undefined), 'ask through `answerInTime`, or say why nobody waits').to.deep.equal([]);
  });

  it('…and a name whose request is gone goes with it', () => {
    expect(Object.keys(NOBODY_WAITS).filter((file) => !found.some((row) => row.file === file))).to.deep.equal([]);
  });
});
