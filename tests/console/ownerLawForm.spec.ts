import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {codeOnly} from './shellSource';
import {WORKSPACE_FRAME_KINDS} from '@/client/console/consoleWorkspaceStack';

/**
 * THE ONE-OWNER LAW AS A FORM (FREEZE ZERO — issues #110 `MISS` · #111 `pad-MISS`; O1-owner-law-plan § 4). Each earlier
 * cure of the family added one branch or one entry of a list (the colonies promoted by a lifecycle edge, the restore
 * re-opening a question for the START alone, the turn's rule exempting two KINDS, a ladder rung parking without its
 * record). The laws that replace them are rules of a mechanism that already exists — and each has a FORM a source can be
 * held to, so the next writer cannot reopen the road by hand:
 *
 *  · L1 — A FRAME EARNS THE SERVER's QUESTION ONLY THROUGH THE QUESTION's DOOR: a frame's ANCHOR (whose time it lives on)
 *    is written only by the stack's own verbs — the push, the descent, the hand-over to the question, the ADOPTION and
 *    its release (`consoleWorkspaceStack.ts`); a frame's `serves` written outside them is a counted row that only falls.
 *  · L3 b — THE WAY BACK LEADS TO THE ANSWER, FOR EVERY HOST: the restore's door names no host kind.
 *  · L3 c — PARKING IS ONE VERB, AND IT CARRIES ITS RECORD: `collapseWorkspaceStack` has ONE caller outside the stack —
 *    `setAside.parkQuestionChain`, which raises «set aside» in the same write (the shell's «свернуть» and the arbiter's
 *    `phase-root-park` rung both park through it).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.join(ROOT, 'src', 'client');
const STACK = path.join(SRC, 'console', 'consoleWorkspaceStack.ts');
const MANDATORY = path.join(SRC, 'console', 'shell', 'mandatoryController.ts');
/** The one park verb outside the stack — the chain and its record in one write (`parkQuestionChain`). */
const PARK_VERB = path.join(SRC, 'console', 'setAside.ts');

function sources(dir: string): Array<string> {
  const out: Array<string> = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sources(file));
    } else if (/\.(ts|vue)$/.test(entry.name)) {
      out.push(file);
    }
  }
  return out;
}
const rel = (file: string): string => path.relative(ROOT, file).split(path.sep).join('/');
const read = (file: string): string => codeOnly(fs.readFileSync(file, 'utf8'));

/**
 * A write of a frame's ANCHOR or of what it SERVES — on ANY receiver (`frame.anchor =`, `frames[i].anchor =`,
 * `workspaceStackTop()!.anchor =`, `fr.serves =`): the law is about the field, never about what the variable is called
 * (the build's first form matched seven variable names and let every other spelling through — the attack's probe).
 * The receiver is captured, so a store that is NOT a frame can say so by name (`NOT_A_FRAME`).
 */
const FIELD_WRITE = /([\w$]+)\s*(?:\(\)|\[[^\]]*\]|!)*\s*\.(anchor|serves)\s*=(?!=)/g;
/** …and a write that hides the field inside an object merged onto something (`Object.assign(frame, {anchor})`). */
const FIELD_MERGE = /Object\.assign\([^;]*\b(anchor|serves)\b/;
/**
 * The receivers outside the stack whose `anchor` / `serves` is NOT a frame's — each with what it is. A new row is a
 * store named for what it holds, never a frame under another name.
 */
const NOT_A_FRAME: Record<string, string> = {
  scaleTooltipState: 'the scale tooltip\'s DOM anchor rect (components/board/scaleTooltipState.ts)',
  discardPileState: 'the discard pile\'s measured anchor rect (console/discardPile/discardPile.ts)',
  consoleStartState: 'the start scene\'s published «what the opening serves» (startServing.ts) — a scene\'s word, no frame',
};

/** The stack's verbs that may write a frame's anchor — the push (a re-entry), the descent, the hand-over, the adoption, its release. */
const ANCHOR_VERBS = ['pushWorkspaceFrame', 'descendWorkspaceFrame', 'handFrameToQuestion', 'handFrameToPlayer', 'adoptWorkspaceFrame', 'releaseAdoptedFrame'];

/** Every anchor / serves write of `code`, as `{receiver, field, at}`. */
function fieldWrites(code: string): Array<{receiver: string, field: string, at: number}> {
  return [...code.matchAll(FIELD_WRITE)].map((m) => ({receiver: m[1], field: m[2], at: m.index ?? 0}));
}

/**
 * `setWorkspaceFrameServes(` per file — the frames whose `serves` a controller writes beside the stack's adoption verb.
 * A RATCHET: a file may not gain one, a new file starts at zero; when a site moves onto `adoptWorkspaceFrame`, lower its
 * row in the same diff. WHY the sites that write a question's serves with no anchor are not promotions of a look:
 *  · colonies — the resolution's rising edge and `openColonyBonusDiscard` write the serves only on a frame that is
 *    ALREADY a flow's: the viewer's own trade (its anchor is the turn's — the trade IS the player's own move) or a
 *    prompt's step (its anchor is the question's already); a look of the player's own goes through the question's door
 *    for every shape of the bonus (`colonyOwnerBonusUnownedFor` → `enterColonyBonusStage` → the adoption);
 *  · colonies / parliament — a staged step re-asked while it is NOT on top (`settleStagedColony`, `settleStagedVote`)
 *    is a STEP standing inside another frame: its time is its host's (L2 — the turn's rule reads a home by its root),
 *    so the anchor it carries is read by nobody who could drop it;
 *  · the hydro's and the draft's rows write the serves of their own flow's frame (a committed advance, the research's
 *    payment) — the frame the flow itself pushed.
 */
const SERVES_WRITERS: Record<string, number> = {
  'src/client/console/shell/colonyController.ts': 6,
  'src/client/console/shell/draftController.ts': 1,
  'src/client/console/shell/hydroController.ts': 7,
  'src/client/console/shell/parliamentController.ts': 1,
};

/**
 * The workspace kinds the restore's body still names, and how often — a RATCHET (the build's attack: the guard refused
 * one spelling while the body branched on four kinds by others). Each is a reading of the restored frames that predates
 * the rule: the hand's dock → grid reveal on its way back (`'hand'` ×3), the colonies' prompt step handed back and their
 * focus re-opened (`'colonies'` ×2), the awards' suspended draft (`'awards'` ×1).
 */
const RESTORE_KIND_LITERALS: Record<string, number> = {hand: 3, colonies: 2, awards: 1};

/** The name of the function a line of `code` stands in (the nearest `function <name>` above it). */
function enclosingFunction(code: string, at: number): string {
  const before = code.slice(0, at);
  const all = [...before.matchAll(/function\s+(\w+)\s*\(/g)];
  return all.length === 0 ? '' : all[all.length - 1][1];
}

describe('THE ONE-OWNER LAW — the guard of the form', function() {
  // A bound for a hang, not for a machine. Its slow tests read the whole client: on a quiet laptop (2026-12-01) 951, 238
  // and 220 ms. The 951 ms one has had this limit since 2026-11-30; the 220 ms one then went over mocha's 2 s in a busy
  // run, with nothing wrong in it. What slowed that run is not shown.
  // eslint-disable-next-line no-invalid-this
  this.timeout(20_000);
  const files = sources(SRC);

  it('reads a real tree (anti-vacuous)', () => {
    expect(files.length).to.be.greaterThan(500);
    expect(read(STACK)).to.match(/export function adoptWorkspaceFrame\(/);
  });

  it('the field rule reads every spelling of a write (anti-vacuous: the forms the build\'s name list let through)', () => {
    const forms = [
      'frame.anchor = a;', 'workspaceStackState.frames[0].anchor = a;', 'parked.anchor = a;', 'target.anchor = a;',
      'workspaceStackTop()!.anchor = a;', 'fr.serves = [];', 'frames[i].serves = s;',
    ];
    expect(forms.filter((form) => fieldWrites(form).length !== 1), 'a write the rule did not read').to.deep.equal([]);
    expect(['if (frame.anchor === a) {}', 'const x = frame.anchor;', 'f(frame.anchor !== a);'].filter((form) => fieldWrites(form).length > 0), 'a READ taken for a write').to.deep.equal([]);
    expect(FIELD_MERGE.test('Object.assign(frame, {anchor});'), 'a merged write').to.equal(true);
  });

  it('L1 — a frame\'s ANCHOR and what it SERVES are written only by the stack (its verbs — the push, the descent, the hand-over, the adoption, its release)', () => {
    const outside: Array<string> = [];
    for (const file of files) {
      if (file === STACK) {
        continue;
      }
      const code = read(file);
      for (const write of fieldWrites(code)) {
        if (NOT_A_FRAME[write.receiver] === undefined) {
          outside.push(`${rel(file)}:${code.slice(0, write.at).split('\n').length} ${write.receiver}.${write.field} =`);
        }
      }
      code.split('\n').forEach((line, i) => {
        if (FIELD_MERGE.test(line)) {
          outside.push(`${rel(file)}:${i + 1} ${line.trim()}`);
        }
      });
    }
    expect(outside, 'take the frame through `adoptWorkspaceFrame` (it writes the phase, the serves and the anchor in ONE write, and keeps the loan) — ' +
      'or, for a store that is no frame, name it in NOT_A_FRAME').to.deep.equal([]);
    const stack = read(STACK);
    const writers = fieldWrites(stack).filter((write) => write.field === 'anchor').map((write) => enclosingFunction(stack, write.at));
    expect(writers.length, 'the stack\'s writers are read').to.be.at.least(ANCHOR_VERBS.length);
    expect(writers.filter((name) => !ANCHOR_VERBS.includes(name)), 'an anchor written in the stack outside its verbs').to.deep.equal([]);
  });

  it('L1 — `setWorkspaceFrameServes(` outside the stack is a counted row that only falls (a new site goes through the adoption verb)', () => {
    const counts: Record<string, number> = {};
    for (const file of files) {
      if (file === STACK) {
        continue;
      }
      const n = (read(file).match(/\bsetWorkspaceFrameServes\(/g) ?? []).length;
      if (n > 0) {
        counts[rel(file)] = n;
      }
    }
    const grown = Object.entries(counts).filter(([file, n]) => n > (SERVES_WRITERS[file] ?? 0)).map(([file, n]) => `${file}: ${n} > ${SERVES_WRITERS[file] ?? 0}`);
    expect(grown, 'a frame takes a question through `adoptWorkspaceFrame`, never by a `serves` write beside it').to.deep.equal([]);
    const fallen = Object.entries(SERVES_WRITERS).filter(([file, n]) => (counts[file] ?? 0) < n).map(([file, n]) => `${file}: ${counts[file] ?? 0} < ${n}`);
    expect(fallen, 'a row fell — lower it in this table (the ratchet locks the fall in)').to.deep.equal([]);
  });

  it('L3 b — the restore\'s door names no host kind: the way back leads to the answer for EVERY host', () => {
    const code = read(MANDATORY);
    const start = code.indexOf('function restoreDeferredTask(');
    expect(start, 'the restore is read').to.be.greaterThan(-1);
    const body = code.slice(start, code.indexOf('\n  }\n', start));
    expect(body.match(/workspaceHostForStep\(\)\s*[!=]==\s*'[\w-]+'/g) ?? [], 'a host kind in the way back is a per-host patch — the rule is `questionSurfaceAbsent`').to.deep.equal([]);
    // …in ANY spelling — a literal workspace kind in the restore's body (`workspaceFrameMounted('colonies')`,
    // `section === 'hand'`) is a RATCHET at what stands (the hand's reveal on its way back, the colonies' follow-up and
    // focus, the awards' draft): a body may not gain one, a fall is locked in here. The next per-host patch fails.
    const literals: Record<string, number> = {};
    for (const kind of WORKSPACE_FRAME_KINDS) {
      const n = (body.match(new RegExp(`'${kind}'`, 'g')) ?? []).length;
      if (n > 0) {
        literals[kind] = n;
      }
    }
    expect(literals, 'a host kind spelled into the way back (the rule is the registry\'s — `questionSurfaceAbsent`, the sheet a door unwinds)').to.deep.equal(RESTORE_KIND_LITERALS);
  });

  it('L3 c — PARKING IS ONE VERB: `collapseWorkspaceStack(` has ONE caller outside the stack — the shell\'s park verb, which raises «set aside» with it', () => {
    const callers: Array<string> = [];
    for (const file of files) {
      if (file === STACK) {
        continue;
      }
      read(file).split('\n').forEach((line, i) => {
        if (/\bcollapseWorkspaceStack\(\)/.test(line)) {
          callers.push(`${rel(file)}:${i + 1}`);
        }
      });
    }
    expect(callers.map((caller) => caller.split(':')[0]), `park through the one verb (\`parkQuestionChain\`) — ${callers.join(' · ')}`).to.deep.equal([rel(PARK_VERB)]);
    const verb = read(PARK_VERB);
    const at = verb.indexOf('collapseWorkspaceStack();');
    expect(verb.slice(at, at + 120), 'the record is raised in the same write as the park').to.match(/collapseWorkspaceStack\(\);\s*setQuestionAside\('chain'\)/);
    expect(verb.slice(0, at), 'the verb is `parkQuestionChain`').to.match(/export function parkQuestionChain\(\): void \{\s*$/);
  });

  it('…and so is letting it go: `discardWorkspacePark(` has ONE caller outside the stack — the verb that ends «set aside» with it', () => {
    const callers = files.filter((file) => file !== STACK && /\bdiscardWorkspacePark\(\)/.test(read(file))).map(rel);
    expect(callers, 'let a park go through the one verb (`dropParkedChain`)').to.deep.equal([rel(PARK_VERB)]);
    const verb = read(PARK_VERB);
    const at = verb.indexOf('discardWorkspacePark();');
    expect(verb.slice(at, at + 200), 'the record ends in the same write as the chain').to.match(/discardWorkspacePark\(\);\s*if \(!workspaceStackCollapsed\(\) && record\.value\?\.what === 'chain'\) \{\s*takeUpQuestion\('chain-gone'\)/);
  });
});
