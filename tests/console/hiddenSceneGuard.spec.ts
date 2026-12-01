import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * ONE ANSWER TO «IS MY SCENE ON STAGE?» — a flow never assembles it from the stack's raw parts.
 *
 * The hidden-scene class (2026-11-05 — the Hydronetwork's stage-7 copied tile, 2454d07888, and two incidents of the
 * same week): a frame leaves the screen three ways — the park, aside for the board, the deferred plate — and each flow
 * kept its own set of flags for «is my scene hidden?». The Hydronetwork's knew two of the three: its result played
 * behind the board and the frame came back still `executing`, torn down only by the beat stall guard and the liveness
 * arbiter. The stack now answers it once (`workspaceSceneHidden` / `workspaceSceneOnStage` / `workspaceFrameOffStage`,
 * `consoleWorkspaceStack.ts`), and a new way off screen is a term THERE. This guard keeps it the only answer:
 *   ① `workspaceFrameYielded(` is the stack's own part — no file outside the stack module calls it;
 *   ② no expression combines the deferred plate (`task.deferred`) with a park / yield read — that is a hand-rolled
 *      «is the scene hidden?», the exact shape that missed a way out. An exception is a row with its reason.
 * Comments are not judged.
 */
const CLIENT = path.resolve(__dirname, '..', '..', 'src', 'client');
const STACK = path.join(CLIENT, 'console', 'consoleWorkspaceStack.ts');

/** `<file relative to src/client>:<line text fragment>` → the reason the combination is not a scene-visibility question. */
const ALLOWED_COMBINATIONS: Record<string, string> = {
  'console/shell/wiringController.ts|consoleState.task.deferred || workspaceStackCollapsed()':
    'onNotificationGoToAction: «is there anything set aside to RESTORE» — the restore door\'s own question about the whole park, not a flow asking whether its scene is visible',
};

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

const FILES = walk(CLIENT).map((file) => ({file, rel: path.relative(CLIENT, file).split(path.sep).join('/'), lines: stripComments(fs.readFileSync(file, 'utf8')).split('\n')}));

describe('hidden-scene guard — one answer to «is my scene on stage?»', () => {
  it('① `workspaceFrameYielded(` is called only inside the stack module — flows ask `workspaceSceneHidden`', () => {
    const offenders: Array<string> = [];
    for (const {file, rel, lines} of FILES) {
      if (file === STACK) {
        continue;
      }
      lines.forEach((line, i) => {
        if (/\bworkspaceFrameYielded\s*\(/.test(line)) {
          offenders.push(`${rel}:${i + 1}  ${line.trim()}`);
        }
      });
    }
    expect(offenders, 'ask the stack\'s one answer (`workspaceSceneHidden(kind)` / `workspaceSceneOnStage(kind)`) instead').deep.eq([]);
  });

  it('② no expression assembles «hidden» from the deferred plate + a park / yield read (exceptions carry their reason)', () => {
    const offenders: Array<string> = [];
    const seen = new Set<string>();
    for (const {file, rel, lines} of FILES) {
      if (file === STACK) {
        continue;
      }
      lines.forEach((line, i) => {
        if (/task\.deferred/.test(line) && /\b(workspaceStackCollapsed|stackYieldedToBoard|workspaceFrameParked|workspaceFrameYielded)\s*\(/.test(line)) {
          const key = Object.keys(ALLOWED_COMBINATIONS).find((k) => {
            const [f, frag] = k.split('|');
            return f === rel && line.includes(frag);
          });
          if (key === undefined) {
            offenders.push(`${rel}:${i + 1}  ${line.trim()}`);
          } else {
            seen.add(key);
          }
        }
      });
    }
    expect(offenders, 'a flow asks `workspaceSceneHidden(kind)` — a new way off screen is a term in the stack, never a flag here').deep.eq([]);
    expect(Object.keys(ALLOWED_COMBINATIONS).filter((k) => !seen.has(k)), 'an allowed row no longer matches — drop it').deep.eq([]);
  });

  /*
   * A FRAME LIVES ONLY WHILE ITS ANCHOR HOLDS (the Parliament field lock of 2026-11-06): a phase root off stage when its
   * phase ended was closed by nobody and came back through a return door. The phase's verb closes it in every home,
   * and both return doors ask the anchor before anything comes back.
   */
  it('③ a phase root (draft · parliament · endgame) is closed only by its phase\'s verb — `closePhaseRoot`, every home', () => {
    const offenders: Array<string> = [];
    for (const {rel, lines} of FILES) {
      lines.forEach((line, i) => {
        if (/\bcloseWorkspaceRoot\(\s*'(draft|parliament|endgame)'\s*\)/.test(line)) {
          offenders.push(`${rel}:${i + 1}  ${line.trim()}`);
        }
      });
    }
    expect(offenders, 'a phase\'s root stands in the park or aside for the board too — `closeWorkspaceRoot` reaches the live stack alone').deep.eq([]);
  });

  it('④ both return doors drop a dead-anchored frame before anything comes back', () => {
    const stack = stripComments(fs.readFileSync(STACK, 'utf8'));
    for (const door of ['export function resumeStackFromBoard(', 'export function restoreWorkspaceStack(']) {
      const at = stack.indexOf(door);
      expect(at, door).to.be.greaterThan(-1);
      const body = stack.slice(at, stack.indexOf('\n}\n', at));
      expect(body, `${door} asks the anchor first`).to.match(/dropDeadAnchoredFrom\(/);
    }
  });

  /*
   * THE RETURN TAKES THE SCREEN BACK WHOLE (issues #218 / #219 — the bottle's seed `ap0:154036`): while the stack stands
   * off stage the board is home, and what the board home opens over itself — the quick wheels, the confirm card — ends
   * with the board's turn, whichever door brings the stack back. The RT wheel stood over the returned start and its
   * Parliament step's beat, and its «Карты» made the hand a step of the beat. The close is the router's and is handed to
   * the stack by the shell (the stack cannot import the router): a door that forgets it, or a shell that stops handing
   * it over, leaves the next wheel standing over a returned flow — and only a six-minute bottle game would say so.
   */
  it('⑤ both return doors close the board home\'s layers in the write that brings the frames back — and only when something came back', () => {
    const stack = stripComments(fs.readFileSync(STACK, 'utf8'));
    for (const door of ['export function resumeStackFromBoard(', 'export function restoreWorkspaceStack(']) {
      const at = stack.indexOf(door);
      const body = stack.slice(at, stack.indexOf('\n}\n', at));
      const back = body.indexOf('workspaceStackState.frames.splice(0, workspaceStackState.frames.length, ...frames);');
      expect(back, `${door} brings the frames back in one write`).to.be.greaterThan(-1);
      expect(body.slice(back), `${door} closes the board home's layers after the frames are back`).to.match(/\bboardHomeLayersClose\(\);/);
      expect(body.slice(0, back), `${door} closes nothing before it knows something comes back`).to.not.match(/\bboardHomeLayersClose\(/);
    }
  });

  it('⑥ the shell hands the stack the board home\'s close — with the confirm plate\'s hosted pick — at its mount, and takes it back at its end', () => {
    const wiring = stripComments(fs.readFileSync(path.join(CLIENT, 'console', 'shell', 'wiringController.ts'), 'utf8').replace(/\r\n/g, '\n'));
    const fn = (name: string): string => {
      const at = wiring.indexOf(`\n  function ${name}(`);
      expect(at, `wiringController.${name}`).to.be.greaterThan(-1);
      return wiring.slice(at, wiring.indexOf('\n  }\n', at));
    };
    expect(fn('shellMounted'), 'registered at the mount, the pick read at the moment of the return')
      .to.contain('registerBoardHomeLayers(() => closeBoardHomeLayers(confirmHostedPick()));');
    expect(fn('shellLeaving'), 'unregistered at the end (a dead shell\'s closure must not close the next game\'s layers)')
      .to.contain('registerBoardHomeLayers(undefined);');
    const hosted = fn('confirmHostedPick');
    expect(hosted, 'the pick the PLATE hosts — no other door\'s').to.match(/shell\.pendingClientPick/).and.to.contain('host !== \'confirm\'');
    expect(hosted, 'an unanswered pick folds through the door\'s own cancel').to.contain('fold: cancelClientPick');
    expect(hosted, 'an answered pick is told apart').to.contain('answered: pick.answered === true');
  });

  /*
   * THE THIRD DOOR (#25): the start can stand aside for the board with its frame still on the live stack (a PAINT yield:
   * only its scene hides, `startSceneVisible`). Its return goes through neither return door, so the RT wheel the player
   * opened on the board stood over the returned start, whose rung took every press. The board's turn ends on the edge of
   * ONE fact, «the start stands aside and the board is home», which the board's own stories read too. The road itself is
   * the bottle's `replayStartReturnsWhole`.
   */
  it('⑦ a start that only hid its scene ends the board\'s turn on one edge: its return, or a step pushed onto it — never its own end', () => {
    const read = (file: string): string =>
      stripComments(fs.readFileSync(path.join(CLIENT, 'console', file), 'utf8').replace(/\r\n/g, '\n'));
    const body = (source: string, head: string, end: string): string => {
      const at = source.indexOf(head);
      expect(at, head).to.be.greaterThan(-1);
      return source.slice(at, source.indexOf(end, at));
    };
    expect(body(read('consoleWorkspaceStack.ts'), 'export function endBoardHomeTurn(', '\n}\n'), 'it closes what the other two doors close')
      .to.contain('boardHomeLayersClose();');

    const start = read(path.join('shell', 'startController.ts'));
    expect(body(start, 'const startAsideForBoard = computed(', '\n  });\n').replace(/\s+/g, ' '), 'its scene hidden, its frame alone on the live stack')
      .to.contain('return startSceneMounted.value && !startSceneVisible.value && ' +
        'workspaceStackState.frames.length === 1 && workspaceStackState.frames[0].kind === \'start\';');
    expect(body(start, 'function whenStartAsideForBoardChanges(', '\n  }\n'), 'its fall, while the start is still there (its own end leaves the board home)')
      .to.match(/if \(was && !now && startSceneMounted\.value\) \{\s*endBoardHomeTurn\(\);\s*\}/);

    const wiring = read(path.join('shell', 'wiringController.ts'));
    expect(body(wiring, '\n  function shellMounted(', '\n  }\n'), 'the edge is watched from the shell\'s mount (the fact reads the port)')
      .to.contain('offStartAside.value = watch(() => shell.startAsideForBoard, (now, was) => shell.whenStartAsideForBoardChanges(now, was));');
    expect(body(wiring, '\n  function shellLeaving(', '\n  }\n'), 'and let go at its end').to.contain('offStartAside.value?.();');
    expect(wiring, 'the board\'s stories read the same fact, never a copy of it')
      .to.contain('registerBoardShownDespiteStack(() => shell.startAsideForBoard);');
  });
});
