import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * AN ENDING TAKES ITS OWN FRAME — a step that knows itself BY KIND never ends BY POSITION.
 *
 * Issues #218 / #219 (the bottle's seed `ap0:154036`): the start's rally step ended by a FLOW's word — the rally's last
 * cube — and its ending resolved its branch by kind (`workspaceFrameHost('parliament') === 'start'`) and then acted by
 * position: `popWorkspaceFrame()` took the TOP, and the top was the hand standing on the step. The step's own beat
 * stood with nothing in flight under it until the arbiter tore it down. A pop removes whoever came LAST, so the only
 * honest guard of a pop is a read of the top (`workspaceStackTop()` — «is the top my frame?»); an ending that names its
 * frame by its kind removes THAT frame and what stands on it (`consoleWorkspaceStack.endWorkspaceStep(kind, by)` — an
 * inner frame never outlives its host). The state rows are `tests/client/console/transientBeatReturn.spec.ts` ②.
 *
 * This guard refuses, outside the stack module, a `popWorkspaceFrame(` whose guarding `if` reads `workspaceFrameHost(`
 * and reads no top. No exception rows: a pop that knows its frame by kind is an `endWorkspaceStep`. Comments are not
 * judged.
 */
const CLIENT = path.resolve(__dirname, '..', '..', 'src', 'client');
const STACK = path.join(CLIENT, 'console', 'consoleWorkspaceStack.ts');
/** How far above a pop its guarding `if` may open (a pop is its block's first statement, a comment between). */
const GUARD_REACH = 6;

function walk(dir: string, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|vue)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** Comments blanked, newlines kept (line numbers stay true). */
function stripComments(source: string): string {
  const blank = (match: string) => match.replace(/[^\n]/g, ' ');
  return source.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:'"`])\/\/[^\n]*/g, (m, lead: string) => lead + blank(m.slice(lead.length)));
}

/** The condition of the nearest `if (` above line `at` (within reach) — from its line to the pop's. */
function guardOf(lines: ReadonlyArray<string>, at: number): string | undefined {
  for (let i = at - 1; i >= Math.max(0, at - GUARD_REACH); i--) {
    if (/\bif\s*\(/.test(lines[i])) {
      return lines.slice(i, at).join(' ');
    }
  }
  return undefined;
}

describe('step-ending guard — an ending takes its own frame, never the top', () => {
  /** The client tree, read once — a static read of the tree owns its budget, never a row's 2 s (tests.md ⑤): on a loaded
   *  laptop the walk alone took the row past mocha's default. */
  const tree: Array<{rel: string, lines: Array<string>}> = [];
  before(function() {
    // eslint-disable-next-line no-invalid-this
    this.timeout(60_000);
    for (const file of walk(CLIENT)) {
      if (file !== STACK) {
        tree.push({
          rel: path.relative(CLIENT, file).split(path.sep).join('/'),
          lines: stripComments(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')).split('\n'),
        });
      }
    }
  });

  it('no pop outside the stack module is guarded by a kind\'s host alone — that ending is `endWorkspaceStep(kind, by)`', () => {
    const offenders: Array<string> = [];
    let pops = 0;
    for (const {rel, lines} of tree) {
      lines.forEach((line, i) => {
        if (!/\bpopWorkspaceFrame\(/.test(line)) {
          return;
        }
        pops += 1;
        const guard = guardOf(lines, i);
        if (guard !== undefined && /\bworkspaceFrameHost\(/.test(guard) && !/\bworkspaceStackTop\(\)|\btop\b/.test(guard)) {
          offenders.push(`${rel}:${i + 1}  ${guard.replace(/\s+/g, ' ').trim()}`);
        }
      });
    }
    expect(pops, 'the guard still sees the pops it judges').to.be.greaterThan(5);
    expect(offenders, 'a step that knows its frame by its KIND ends it by kind — `endWorkspaceStep(kind, by)`').deep.eq([]);
  });

  it('the stack\'s ending verb takes the kind\'s frame and everything standing on it', () => {
    const stack = stripComments(fs.readFileSync(STACK, 'utf8').replace(/\r\n/g, '\n'));
    const at = stack.indexOf('export function endWorkspaceStep(kind: WorkspaceFrameKind, by: string): void {');
    expect(at, 'endWorkspaceStep').to.be.greaterThan(-1);
    const body = stack.slice(at, stack.indexOf('\n}\n', at));
    expect(body).to.contain('const depth = workspaceFrameIndex(kind);');
    expect(body).to.match(/truncateWorkspaceStack\(depth,/);
  });
});
