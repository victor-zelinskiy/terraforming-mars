/**
 * THE E2E TEST OBJECT — every spec imports `test`/`expect` from HERE, never
 * from '@playwright/test' (guarded by e2eDriverGuard § ⑤).
 *
 * WHY (docs/E2E_ARCHITECTURE_REWORK.md phase 3 — isolation & parallelism):
 * the suite used to share ONE server and ONE ./db/game.db across every worker
 * and every run — concurrent runs contaminated each other (measured), the DB
 * grew to 895 MB and polluted list-shaped specs, and the whole suite was
 * pinned to workers=1. This fixture gives each Playwright worker its OWN
 * server process on its OWN port with its OWN throwaway SQLite folder:
 *
 *   · port  = TM_E2E_PORT_BASE (default 8100) + workerIndex
 *   · db    = a fresh temp dir per worker (TM_DB_FOLDER — SQLite.ts)
 *   · baseURL (page.goto AND the `request` fixture) points at that server
 *   · process.env.TM_E2E_BASE_URL carries it to non-fixture helpers
 *     (campaignFixtures etc.) — safe because each worker is its own process.
 *
 * Contamination is now structurally impossible: nothing is shared but the
 * build. Escape hatch: TM_E2E_SHARED_SERVER=1 reuses BASE_URL (default
 * http://localhost:8080) the old way — for debugging against a dev server.
 *
 * The server binary must be BUILT (`npm run build:server` at least) — the
 * spawn runs `node build/src/server/server.js` from the repo root, exactly
 * what `npm start` runs. Its output lands in <served root>/test-results/worker-servers/
 * so a boot failure is diagnosable, not a silent 60 s timeout.
 *
 * ⚠️ SEVERAL SESSIONS SHARE ONE CLONE — and «nothing is shared but the build»
 * was exactly the hole (2026-09-30: a neighbour rebuilt the build a parliament
 * run was serving, 03:38–03:43, and ~40 reds of that run could no longer be
 * told apart from real ones). Three rules close it:
 *   · THE PORT is asked from the OS (a free ephemeral port per worker) unless
 *     TM_E2E_PORT_BASE is set — two sessions' workers no longer race for 8100+N;
 *   · THE BUILD may be a private SNAPSHOT: `npm run e2e:snapshot <name>` copies
 *     build/ to `.e2e-<name>/` and `TM_E2E_ROOT=.e2e-<name>` serves it — a
 *     neighbour's `npm run build` can no longer rewrite the product mid-run;
 *   · EVERY TEST NAMES THE BUILD IT RAN AGAINST (the `build` annotation:
 *     commit, time, root) and a build OLDER than the sources on disk is called
 *     STALE out loud — a red against a stale or foreign build is not a verdict
 *     about the code in front of you (`tests.md` § «VERIFY THE BUILD»).
 */
import {Browser, Page, test as base} from '@playwright/test';
import {ChildProcess, execSync, spawn} from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as net from 'net';
import * as os from 'os';
import * as path from 'path';
import {stripVTControlCharacters} from 'util';
import {currentTimingBucket, formatTiming, noteTiming, resetTiming, snapshotTiming} from './timing';
import {armReactionWitnessOn, describeReactionStory, reactionStory} from './reactionWitness';
import {armHungPageWatch} from './hungPageWatch';
import {armCauseHarvest, CauseRecord, fileCauseRecords} from './causeHarvest';
import {testOutputName} from './testOutputName';
import {isTimingSpec} from './timingSpecs';
import {replaySafeRequest} from './replaySafe';
import {ServerBindFailed, waitForOwnServer} from '../testing/workerServerReady';
import {
  declaredUntold, fileStories, isStoryRead, storiesSettled, STORY_DOCS_KEY, STORY_SETTLE_MS, StoryDoc, storyGuardVerdict, StoryLine, storyLineOf,
} from '../testing/storyTally';

export * from '@playwright/test';
export {EXPECTS_UNTOLD} from '../testing/storyTally';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
/** The tree the worker server runs from: the repo (default) or a private snapshot (`npm run e2e:snapshot`). */
const SERVE_ROOT = path.resolve(REPO_ROOT, process.env.TM_E2E_ROOT ?? '.');
const SERVER_ENTRY = path.join(SERVE_ROOT, 'build', 'src', 'server', 'server.js');

/** A port nobody holds right now — asked from the OS, so two sessions' workers never collide. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, () => {
      const address = probe.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

/** Newest mtime under a source dir (genfiles excluded — the build writes those itself). */
function newestSourceMtime(dir: string, ext: RegExp): number {
  let newest = 0;
  if (!fs.existsSync(dir)) {
    return newest;
  }
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (entry.name === 'genfiles' || entry.name === 'node_modules') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      newest = Math.max(newest, newestSourceMtime(full, ext));
    } else if (ext.test(entry.name)) {
      newest = Math.max(newest, fs.statSync(full).mtimeMs);
    }
  }
  return newest;
}

/** The three artifacts a run serves and the sources each one is built from. */
const BUILD_SIDES: ReadonlyArray<{side: string, artifact: ReadonlyArray<string>, sources: ReadonlyArray<string>, ext: RegExp}> = [
  // A DIRECTORY for the server: an incremental tsc rewrites only the outputs that changed, so no one file dates it.
  {side: 'server', artifact: ['build', 'src'], sources: ['src/server', 'src/common'], ext: /\.ts$/},
  {side: 'client', artifact: ['build', 'main.js'], sources: ['src/client', 'src/common'], ext: /\.(ts|vue)$/},
  {side: 'styles', artifact: ['build', 'styles.css'], sources: ['src/styles'], ext: /\.less$/},
];

/**
 * WHAT THIS RUN IS TESTING — computed once per worker: the build's commit and
 * time (its own `genfiles/settings.json`), the served root, and STALE when a
 * source file on disk is newer than the build's server or client bundle.
 */
function buildStamp(): string {
  let head = '?';
  let builtAt = '?';
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(SERVE_ROOT, 'build', 'src', 'genfiles', 'settings.json'), 'utf8')) as {head?: string, builtAt?: string};
    head = settings.head ?? '?';
    builtAt = settings.builtAt ?? '?';
  } catch {
    // no stamp — reported as «?», the boot will say the rest
  }
  const root = path.relative(REPO_ROOT, SERVE_ROOT) || '.';
  // A side is STALE only against its OWN sources: a client-only rebuild leaves `server.js` old by design, and a
  // `min()` over both artifacts called that a stale build.
  const stale: Array<string> = [];
  for (const {side, artifact, sources, ext} of BUILD_SIDES) {
    const file = path.join(SERVE_ROOT, ...artifact);
    if (!fs.existsSync(file)) {
      stale.push(`no ${side} build`);
      continue;
    }
    const built = fs.statSync(file).isDirectory() ? newestSourceMtime(file, /\.js$/) : fs.statSync(file).mtimeMs;
    const newest = Math.max(...sources.map((dir) => newestSourceMtime(path.join(REPO_ROOT, dir), ext)));
    if (newest > built) {
      stale.push(`${side} is ${Math.round((newest - built) / 60_000)} min older than its sources`);
    }
  }
  const staleNote = stale.length === 0 ? '' : ` · ⚠️ STALE (${stale.join('; ')}) — the run tests the product as it WAS`;
  let tree = '';
  try {
    tree = ` · HEAD ${execSync('git rev-parse --short HEAD', {cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore']}).toString().trim()}`;
  } catch {
    // not a git checkout (a packaged CI artifact, or the Steam Machine's mirror — `scripts/e2e-remote.mjs`
    // hands the laptop's HEAD over in the env); the build's own head is enough otherwise
    tree = process.env.TM_E2E_HEAD ? ` · HEAD ${process.env.TM_E2E_HEAD}` : '';
  }
  // WHERE it ran: a remote run (`npm run e2e:remote`) names its host and its SLOT — `exclusive` (the box
  // to itself: a timing / storyboard claim) or `slot i/K` (beside another session's run) — so a timing
  // read off the quiet Steam Machine is never confused with one taken on the loaded laptop or beside a
  // neighbour.
  const host = process.env.TM_E2E_HOST ? ` · host ${process.env.TM_E2E_HOST}${process.env.TM_E2E_SLOT ? ` (${process.env.TM_E2E_SLOT})` : ''}` : '';
  return `build ${head} (${builtAt}) from ${root}${tree}${host}${staleNote}`;
}

type WorkerServer = {baseURL: string};

function httpOk(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode !== undefined && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(2_000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

/**
 * THE RAW-TEMPLATE SCAN (PL-160, the polish remediation iteration № 1).
 *
 * A reading whose `${n}` params were dropped prints its template — «Потратьте
 * ${0} отсюда: +${1}» on the owner's TV (2026-10-10). No probe of any spec
 * asks about it, because every spec reads the one thing it is about. So the
 * harness asks, after EVERY test, on every page of the test's own context:
 * is there a `${n}` / `${name}` in the rendered text (text nodes, `aria-label`,
 * `data-hint`)? A hit fails the test with the element's path and the text.
 *
 * Rendered means rendered: a node with no client rect (a `v-show`-hidden
 * section, a `display: none` branch) is skipped — a template there is still a
 * defect, but not one the player sees, and the unit guard
 * (`tests/console/readingParamsGuard.spec.ts`) owns the static half.
 */
async function rawTemplatesOn(page: Page): Promise<Array<string>> {
  if (page.isClosed()) {
    return [];
  }
  return page.evaluate(() => {
    const RAW = /\$\{(?:\d+|[A-Za-z_][A-Za-z0-9_]*)\}/;
    const out: Array<string> = [];
    const pathOf = (el: Element): string => {
      const parts: Array<string> = [];
      for (let n: Element | null = el; n !== null && parts.length < 5; n = n.parentElement) {
        const cls = Array.from(n.classList).slice(0, 2).join('.');
        parts.unshift(n.tagName.toLowerCase() + (cls === '' ? '' : `.${cls}`));
      }
      return parts.join(' > ');
    };
    const rendered = (el: Element): boolean => el.getClientRects().length > 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      const parent = node.parentElement;
      if (parent === null || !RAW.test(text) || !rendered(parent) || parent.closest('script, style, noscript') !== null) {
        continue;
      }
      out.push(`${pathOf(parent)} :: «${text.replace(/\s+/g, ' ').trim().slice(0, 120)}»`);
    }
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('[aria-label], [data-hint]'))) {
      for (const attr of ['aria-label', 'data-hint']) {
        const value = el.getAttribute(attr);
        if (value !== null && RAW.test(value) && rendered(el)) {
          out.push(`${pathOf(el)} [${attr}] :: «${value.slice(0, 120)}»`);
        }
      }
    }
    return out;
  }).catch(() => []);
}

/**
 * A SCALE'S CURSOR STANDS ON ITS DIGIT — asked after EVERY test, on every page of its context. The page that opened on a
 * question asked from the hand measured the dials of a hidden board, and the rings of all four scales stood in the corner
 * under the top bar for the rest of the game; every spec read the digits, none the ring (2026-12-25 — a rating token with
 * nowhere to be born gave it away). Only a cursor AT REST is asked (`data-scale-marker-at` is dropped while it glides), and
 * only a rendered one; the digit and the ring share a container, so no pose of the board tells them apart.
 */
async function strayCursorsOn(page: Page): Promise<Array<string>> {
  if (page.isClosed()) {
    return [];
  }
  return page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('.scale-marker[data-scale-marker-at]')).flatMap((ring) => {
    const digit = ring.parentElement?.querySelector<HTMLElement>(`.val-${CSS.escape(ring.dataset.scaleMarkerAt ?? '')}`) ?? null;
    const at = ring.getBoundingClientRect();
    const owed = digit?.getBoundingClientRect();
    if (at.width === 0 || owed === undefined || owed.width === 0) {
      return [];
    }
    const off = Math.hypot(at.left + at.width / 2 - owed.left - owed.width / 2, at.top + at.height / 2 - owed.top - owed.height / 2);
    return off > owed.width / 2 ? [`${ring.dataset.scaleMarker} at ${ring.dataset.scaleMarkerAt}: ${Math.round(off)} px off its digit`] : [];
  })).catch(() => []);
}

/**
 * The «re-asked» witness's marker (`src/client/console/preselectWitness.ts` — `REASKED_PRESELECT`, one spelling): the
 * console warns it when a question the last batch already answered stands again (the pre-select law,
 * `common/inputs/preselectAddress.ts`). Never a legal state on any route.
 */
const REASKED_PRESELECT = 'RE-ASKED PRE-SELECT';
/**
 * The «post-commit choice» witness's marker (`preselectWitness.ts` — `POST_COMMIT_CHOICE`, TR51 «strictly pre-select»):
 * after a composer's commit, a choice of the committed card or of a table card that asks is raised although the
 * composer neither collected it nor handed it on with its reason.
 */
const POST_COMMIT_CHOICE = 'POST-COMMIT CHOICE';
/**
 * The «covered prompt» witness's marker (`src/client/console/consoleLeakDetector.ts` check 3): a live question's
 * surface is MOUNTED but a full-bleed scene of the same layer is painted over it — pickable, owning the pad, invisible
 * (the «Корпоративные архивы» blocker of 2026-10-18). The stranded check calls that served; this one does not.
 */
const COVERED_PROMPT = 'COVERED PROMPT';
/**
 * The STRAND's marker (`src/client/console/startServing.ts` + `startController.startStrandedNow`, the reliability
 * iteration of 2026-10-28): the game-start scene stood serving NOTHING — no press, no panel, no hosted step, nothing
 * moving — while the server asked the player something, quiet for the frames of the strand's door. The field's
 * «зависший экран старта, лечится перезаходом»; every spec that walks the start is its tripwire.
 */
const START_STRANDED = '[start-stranded]';
/** The START DIRECTOR's cure (`supervisorController.runStartDirectorCure` — `[start-shadow] cure «<cure>» by <level | liveness> — …`). */
const START_DIRECTOR_CURE = '[start-shadow] cure';
/**
 * The BEAT STALL GUARD's marker (`src/client/console/workspaceBeatStall.ts`, the owner's R&D Funding freeze of
 * 2026-10-31): a workspace stood in a TRANSIENT beat (`executing` / `completing` — the pad absorbed) with NOTHING in
 * flight — no request, no blocking hold, no awaiting handoff — and the same prompt for the guard's whole window, and
 * was torn down. The field's «экран завис, помог только перезаход»; a heal that had to run is a defect upstream of it.
 */
const BEAT_STALL = '[workspace-stall] beat';
/**
 * THE ANCHOR RULE's backstop marker (`ConsoleShell.reapDeadPhaseFrames`, the Parliament field lock of 2026-11-06): a LIVE
 * frame of a phase that is over stood on screen past its phase's own leave and was closed by the 1 Hz net. Every
 * lifecycle owner closes its phase root wherever it stands and the return doors drop a dead frame, so a reap means an
 * edge was missed — red, like the beat stall (the `dropped` line of an off-stage prune is the rule working, not a fault).
 */
const ANCHOR_REAP = '[workspace-anchor] reaped';
/**
 * A TELEPORT STRANDED (`foundation/ConsoleTeleport.vue`, ledger HC): its target stayed absent past the gap frames — the
 * content (a hosted step, a lent node's surface) stood nowhere on screen. The crash of game-pdb19bfa became this wait;
 * red, like the beat stall, because a question may be standing behind it.
 */
const TELEPORT_STRANDED = '[teleport] stranded';
/**
 * The LIVENESS ARBITER's marker (`src/client/console/consoleLiveness.ts`, the owner's Venus-trade freeze of
 * 2026-10-31): the player could not act — no surface accepting for the grace, or presses changing NOTHING — with
 * nothing in flight, and a rung of the cure ladder ran (stories degraded, holds expired, a flow concluded, the stack
 * sent home). The field's «экран завис, помог только перезаход», now with a name; a cure that had to run is a defect
 * upstream of it.
 */
const LIVENESS_STALL = '[liveness] stall';
/**
 * The annotation of a spec whose SUBJECT is the arbiter's stall (it plants one on purpose and reads what the journal
 * made of it): `test.info().annotations.push({type: EXPECTS_LIVENESS_STALL, description: '<why>'})` before the plant.
 * The guard then lets the line pass. Never a way to quiet a red: a stall nobody planted is the product's.
 */
export const EXPECTS_LIVENESS_STALL = 'expects-liveness-stall';
/**
 * The annotation of a spec that PAINTS A FIGURE ITSELF (the witness's own spec plants a lie; the rail's material poses a negative production):
 * `test.info().annotations.push({type: PLANTS_A_FIGURE, description: '<instrument>'})` before it. The census files no ticket for that one
 * instrument of that one test — every other is read as ever. Never a way to quiet a figure the product painted.
 */
export const PLANTS_A_FIGURE = 'plants-a-figure';
/** The last line's lines (`src/client/console/session/sessionRebuild.ts`): every one of them is a freeze the player had. */
const SESSION_REBUILD = '[session-rebuild] ';
const SESSION_REBUILD_PAGE = '[session-rebuild] page';
/**
 * The START DIRECTOR's marker (`src/client/console/startDirector.ts`, «правда сервера → одно состояние → один
 * владелец экрана», 2026-10-29): who the server's one question says must serve the screen disagreed with what the
 * start's latches put there, and the director cured it. Every line is FILED under `test-results/start-shadow/` and
 * annotates the test; a cure BY LEVEL is red besides (`startStrandGuard`).
 */
const START_SHADOW = '[start-shadow]';
/**
 * The SCREEN SHADOW's marker (`src/client/console/screenDirector.ts`, the same phase 0 for the WHOLE console, 2026-10-31):
 * the server's question past the opening, by its kind, may be served by a set of owners — and for a while none of them
 * stood (`unserved`) or a foreign one did (`misserved`). DATA, never red — filed under `test-results/screen-shadow/`.
 */
const SCREEN_SHADOW = '[screen-shadow]';
/**
 * The WAIT GRAPH's marker (`src/client/console/waitGraph/waitGraph.ts`, phase Э2 — a shadow; docs/claude/console/
 * wait-graph.md): a cycle of waits, a dangling wait, a dead end, an overdue or an unbounded one, confirmed across three
 * ticks. DATA, never red — filed under `test-results/wait-graph/`, the evidence Э3 (acting) is armed on.
 */
const WAIT_GRAPH = '[wait-graph]';
const PAGE_ERROR = '[page-error]';
/** The MOTION WITNESS's shadow (`motionWitness.ts`): a blocking hold standing with nothing moving on the page — DATA. */
const STILL_HOLD = '[liveness] still hold';

/**
 * A SHADOW's findings of one test, FILED, never failed: the marker's console lines of every page of the test's context
 * → one JSON under `<outputDir>/<dir>/` (pulled back from the box with `test-results/`) and an annotation.
 */
function armShadowHarvest(context: import('@playwright/test').BrowserContext, marker: string): Array<string> {
  const lines: Array<string> = [];
  const watch = (page: Page) => {
    page.on('console', (message) => {
      const text = message.text();
      if (text.includes(marker)) {
        lines.push(text.slice(0, 4000));
      }
    });
  };
  context.pages().forEach(watch);
  context.on('page', watch);
  return lines;
}

function fileShadowFindings(testInfo: import('@playwright/test').TestInfo, marker: string, dir: string, lines: ReadonlyArray<string>): void {
  if (lines.length === 0) {
    return;
  }
  // A `cure` line (the director acted — phase 1) is named as such: a cure on a spec path is a latch bug to stand up.
  const brief = (l: string): string => {
    const kind = l.startsWith(`${marker} cure`) ? 'CURE ' : '';
    return kind + (l.split(' — ')[1]?.split(' {')[0] ?? l);
  };
  testInfo.annotations.push({type: dir, description: `${lines.length} finding(s): ${lines.map(brief).join(' · ').slice(0, 600)}`});
  const out = path.join(testInfo.project.outputDir, dir);
  fs.mkdirSync(out, {recursive: true});
  // (One file a test, an attempt and a run, as the cause harvest files — `testOutputName`.)
  fs.writeFileSync(path.join(out, testOutputName(testInfo)), JSON.stringify({
    file: path.basename(testInfo.file), title: testInfo.title, id: testInfo.testId, project: testInfo.project.name,
    path: testInfo.titlePath.slice(1, -1), retry: testInfo.retry, repeat: testInfo.repeatEachIndex, findings: lines,
  }, null, 1));
}
/**
 * The «flight end» sentinel's marker (`src/client/console/resourceTransfer/consoleResourceTransfer.ts` — T06 «ОБА КОНЦА
 * ПОЛЁТА — ЖИВЫЕ»): a resource token was born on, or touched down over, a point where NOTHING was painted (the page, the
 * console's bare root) — a token out of nothing / into nothing. An object end can never print it (it is measured through
 * the visible-end verdict and not flown when gone); a bare point that drifted off its object does.
 */
const TRANSFER_END_NOT_PAINTED = '[transfer] end not painted';
/**
 * …and the FOLD sentinel's (T09 «ПОВЕРХНОСТЬ НЕ СКЛАДЫВАЕТСЯ ПОД СВОИМ ЖЕТОНОМ», ledger BY): a token's end stood on a band
 * surface (`.con-ws` / `.con-recv`) that LEFT while the token was still in the air — the surface folded under its own
 * token, the class `surfaceClear` makes unexpressible. Not a degrade: a law broken.
 */
const TRANSFER_SURFACE_FOLDED = '[transfer] surface folded under its token';
/**
 * …and the PAINT sentinel's (T12 / CA «ЖЕТОН НИКОГДА НЕ КРАСИТСЯ ПОД ПОВЕРХНОСТЬЮ, НА КОТОРУЮ САДИТСЯ»): a token in the LIT
 * layer was not the topmost thing painted at its centre — at its birth, on its final approach or at its touchdown
 * (the owner's «ресурс летит ПОД панель»). A token under the shade by plan (born on a covered cell) is never asked.
 */
const TRANSFER_TOKEN_UNDER = '[transfer] token painted under';
/**
 * …and the ONE-TELLER sentinel's (P66 · GJ — the owner: «двойной показ — критический баг»): two stories of one response
 * reached for the same unit (`resourceTransfer/oneTeller.ts` — a scale step's rating told by the field AND a host); the
 * second yielded, and the exclusion that let it through is the bug.
 */
const TRANSFER_TOLD_TWICE = '[transfer] told twice';
/**
 * …and the DISCARD PILE's (P86 — the owner's «СБРОШЕНО: 0»): an owner let go of the table's pile while it read LESS than
 * the server's discards it had declared (`discardPile.ts` — `expectDiscardPileCount` / `settleDiscardPile`): a lost
 * touchdown nobody settled. Healed on the spot by the product; red here, so the cause is never lost.
 */
const DISCARD_PILE_UNDER = '[discard-count] released under its count';
/**
 * …and the REACTION IDENTITY sentinel's (P82 — «ПОДНИМАЕТСЯ ТОЛЬКО ТА КАРТА, ЧТО СРАБОТАЛА», `cardReaction/reactionIdentity.ts`):
 * after a rise or a settle of the card-reaction chain, a face the player can see moving that no rise declared (a foreign
 * group, a warm face painted, two faces stacked in one slot, a lift that carries another card, one card in two places).
 */
const REACTION_FOREIGN_FACE = '[reaction-identity] foreign face';

/**
 * THE REACTION FACE GUARD — every test, every page of its context: the sentinel's line above is red. With
 * `TM_E2E_REACTION_WITNESS=1` (the audit's «до / после» runs) the identity WITNESS (`reactionWitness.ts`) is armed on
 * every page too — its story is annotated and filed under `<outputDir>/reaction-witness.json`, and a verdict is red.
 * Returns the teardown check.
 */
function armReactionFaceGuard(context: import('@playwright/test').BrowserContext, testInfo: import('@playwright/test').TestInfo): () => Promise<string | undefined> {
  const foreign: Array<string> = [];
  const watch = (page: Page) => {
    page.on('console', (message) => {
      const text = message.text();
      if (text.includes(REACTION_FOREIGN_FACE)) {
        foreign.push(text.slice(0, 300));
      }
    });
  };
  context.pages().forEach(watch);
  context.on('page', watch);
  const witnessed = process.env.TM_E2E_REACTION_WITNESS === '1';
  const armed = witnessed ? armReactionWitnessOn(context) : Promise.resolve();
  return async () => {
    await armed;
    const lines: Array<string> = [];
    if (witnessed) {
      const stories: Array<{url: string, story: Awaited<ReturnType<typeof reactionStory>>}> = [];
      for (const page of context.pages()) {
        try {
          stories.push({url: page.url(), story: await reactionStory(page)});
        } catch {
          // a page closed before the read — nothing to file
        }
      }
      const seen = stories.filter((s) => s.story.samples > 0);
      testInfo.annotations.push({type: 'reaction-witness', description: seen.length === 0 ? 'no reaction face on screen' : seen.map((s) => describeReactionStory(s.story)).join(' || ')});
      try {
        fs.writeFileSync(testInfo.outputPath('reaction-witness.json'), JSON.stringify({title: testInfo.titlePath, stories}, null, 1));
      } catch {
        // the output dir is the runner's — a write refused is not the product's red
      }
      for (const s of seen) {
        if (s.story.verdicts.length > 0) {
          lines.push(`witness: ${describeReactionStory(s.story)}`);
        }
      }
    }
    lines.push(...foreign);
    return lines.length === 0 ? undefined : `${REACTION_FOREIGN_FACE} — a card-reaction face the chain did not declare moved on screen (the identity of a rise):\n  ${lines.join('\n  ')}`;
  };
}

/**
 * The REACTIVITY WITNESS's marker (`src/client/components/presentation/reactivityWitness.ts`, the class behind the dead
 * board of 2026-10-30): a declared predicate that caches read — every animation-hold supplier, the prompt admission's
 * module terms — changed without a reactive edge, so every cache of it had latched until the console's tick healed it.
 * A heal that had to run is a defect at the predicate's source.
 */
const REACTIVITY_LATCH = 'changed without a reactive edge';
/** The app's Vue `errorHandler` tag (`src/client/console/vueErrorReport.ts` VUE_ERROR_TAG — kept literal: the harness imports no client module). */
const VUE_ERROR_TAG = '[vue-error]';

/**
 * THE STALL HARVEST — every product warning a test's pages print, kept (2026-10-14, the field «залипания»).
 *
 * The console names its own recoveries — a ledger story degraded, a truth witness healing a lie, a workspace torn down
 * as a ghost, a bot turn that kept the player's prompt, a hold past its ceiling — and each one is a moment the player
 * sat in front of a screen that owed them something. A green spec that printed one was green over a stall. The harvest
 * makes them visible: a `stall` annotation per test (the first lines), and with `TM_E2E_STALL_LOG=<file>` one JSON
 * line per warning across the whole run, so a sweep over the representative suites names WHICH flows stall.
 */
const STALL_MARKERS: ReadonlyArray<string> = [
  '[presentation-ledger]', '[workspace-stall]', '[console-foreground-watchdog]', '[bot-turn]', '[notifications]',
  '[animation-hold]', '[console-leak-detector]', '[deferred-refresh]', '[reactivity]', '[workspace-anchor]', '[teleport]', '[workspace-question]', '[workspace-conclusion]', '[pad]', '[parliament]',
];

/**
 * THE TV RASTER EXPERIMENT (the e2e speed iteration, phase 4 — `TM_E2E_TV_RASTER=1080`): a spec that asks
 * for the 3840×2160 viewport gets 1920×1080 instead, with its `&consoleProfile=tv` query untouched —
 * `computeTvUiScale` then answers 1 instead of 2, the TV LAYOUT is the same composition in logical px and
 * the raster is a quarter. The owner's framing (2026-10-21): the main profile is a big screen and the right
 * layout for it, not necessarily 3840×2160. Measured, then decided; off by default.
 *
 * …AND THE OTHER WAY (`TM_E2E_TV_RASTER=2160`): a page of 1920×1080 stands on the true 4K. The two are NOT one picture: what is authored in px rides
 * `--con-ui-scale`, which is 1 on the small page whatever the couch asks — a box that lost the scale reads right there and is halved on the owner's screen
 * (2026-12-29: two such in one evening, both photographed at 1920 and called good). A stand of the census is walked so by default.
 */
const TV_RASTER = Number(process.env.TM_E2E_TV_RASTER);
function rasterViewport<T extends {width: number, height: number} | null | undefined>(v: T): T {
  if (TV_RASTER === 1080 && v && v.width === 3840 && v.height === 2160) {
    return {...v, width: 1920, height: 1080} as T;
  }
  if (TV_RASTER === 2160 && v && v.width === 1920 && v.height === 1080) {
    return {...v, width: 3840, height: 2160} as T;
  }
  return v;
}
/**
 * …AND A SIZE THE SPEC ASKS LATER STANDS ON THE SAME RASTER: thirty-seven specs (and the pilot of whole games) set the page's size themselves, after
 * the fixture — and were back on the small page with nobody told (2027-01-02: no whole game had ever been looked at on the true 4K).
 */
function keepRaster(page: Page): void {
  if (TV_RASTER !== 1080 && TV_RASTER !== 2160) {
    return;
  }
  const resize = page.setViewportSize.bind(page);
  page.setViewportSize = (size) => resize(rasterViewport(size));
}

/**
 * THE PAGE HARNESS — installed in EVERY context a test opens: the test's own and every `browser.newContext()` a spec
 * makes for a second seat. A second seat's context used to get neither half: the box's physical pad reached it (a
 * phantom Y opened «Информация» on red's page and its R never reached the journal — console-supercomputer (C), 3 of 4
 * at one worker, the night run of 2026-10-22), and its presses had no DOM-quiet clock.
 */
function pageHarnessScript(): void {
  // NO GAMEPAD REACHES AN E2E PAGE. The driver speaks keyboard; a REAL pad plugged into the box (the
  // owner's DualSense on the Steam Machine, 2026-10-22 03:00) is visible to headless Chromium through
  // the container's /dev/input, so the console read it — PlayStation glyphs on the bar, a resting
  // trigger opening «Действия карт» at boot, a drifting stick walking the cursor — and 16 of 48 tests
  // went red while every one of them passed alone. The Gamepad API answers «none» here, always.
  try {
    // WRITABLE: a gamepad spec installs its own virtual pad by plain ASSIGNMENT (`navigator.getGamepads = …`);
    // a defineProperty without it is read-only, the assignment fails silently, and the spec's pad never
    // exists (gamepad-first-press / gamepad-reload-carryover, red in the first full baseline).
    Object.defineProperty(navigator, 'getGamepads', {configurable: true, writable: true, value: () => []});
  } catch {
    // a locked-down navigator — the console then sees whatever it sees
  }
  // …AND NO REAL PAD ANNOUNCES ITSELF (2026-11-13: three reds of a 1402-test run, all inside the five minutes in
  // which the owner picked the DualSense up — the bar read «R2» for «RT», the pager «L1‹1/1›R1»). The console also
  // learns of a pad from the `gamepadconnected` EVENT and reads the pad's id right there (`gamepadCore.onConnected` →
  // the glyph set follows it), which the empty `getGamepads` above does not stop. A TRUSTED event is the hardware
  // speaking: it is swallowed here, before the page's own listener exists. A spec's virtual pad announces itself
  // with an event it DISPATCHES (untrusted) and passes.
  for (const type of ['gamepadconnected', 'gamepaddisconnected']) {
    window.addEventListener(type, (event) => {
      if (event.isTrusted) {
        event.stopImmediatePropagation();
      }
    }, true);
  }
  const w = window as unknown as {__tmLastMutation: number};
  w.__tmLastMutation = performance.now();
  const observe = () => {
    new MutationObserver((records) => {
      // The document <title> ticks once a second on an idle board (the census, 2026-10-21) — not a witness.
      if (records.some((r) => (r.target as Element).nodeName !== 'TITLE' && (r.target.parentNode as Element | null)?.nodeName !== 'TITLE')) {
        w.__tmLastMutation = performance.now();
      }
    }).observe(document.documentElement, {subtree: true, childList: true, attributes: true, characterData: true});
  };
  if (document.documentElement) {
    observe();
  } else {
    document.addEventListener('DOMContentLoaded', observe, {once: true});
  }
}

/** The caller of a bare sleep: the first stack frame outside this harness and the driver's pass-through pause. */
function sleepSiteOf(stack: string): string {
  for (const line of stack.split('\n').slice(1)) {
    const m = /at (?:async )?(?:(\S+) \()?(.*?):(\d+):\d+\)?$/.exec(line.trim());
    if (m === null || /consoleTest\.ts$|node:internal|node_modules/.test(m[2]) || m[1] === 'pollPause') {
      continue;
    }
    return `${m[1] ?? '<anon>'} ${path.basename(m[2])}:${m[3]}`;
  }
  return '<unknown>';
}

/**
 * What the test's pages marked of the kernel's state space — the union over the pages that still answer (a page that
 * hangs or was closed is skipped: a read bounded by its own few seconds, never by the test's).
 */
type CoverageReport = {keys: Array<string>, machines: Record<string, Array<string>>, frames: Array<string>,
  /** What the laws still being measured counted (`supervisor/shadowBook.ts`): class → how often, and the first in words. */
  shadows?: Record<string, {n: number, first: string}>};
async function readCoverage(pages: ReadonlyArray<Page>): Promise<CoverageReport | undefined> {
  type Report = CoverageReport;
  const shadows: NonNullable<CoverageReport['shadows']> = {};
  const keys = new Set<string>();
  let machines: Record<string, Array<string>> | undefined;
  let frames: Array<string> | undefined;
  for (const page of pages) {
    if (page.isClosed()) {
      continue;
    }
    const read = page.evaluate(() => (window as unknown as {__conCoverage?: () => unknown}).__conCoverage?.() ?? null).catch(() => null) as Promise<Report | null>;
    const report = await Promise.race([read, new Promise<null>((resolve) => setTimeout(() => resolve(null), 5_000))]);
    if (report === null || !Array.isArray(report.keys)) {
      continue;
    }
    report.keys.forEach((key) => keys.add(key));
    for (const [cls, row] of Object.entries(report.shadows ?? {})) {
      shadows[cls] = {n: row.n + (shadows[cls]?.n ?? 0), first: shadows[cls]?.first ?? row.first};
    }
    machines ??= report.machines;
    frames ??= report.frames;
  }
  return machines === undefined ? undefined : {keys: [...keys].sort(), machines, frames: frames ?? [], shadows};
}

/**
 * THE ONE FUNCTION's measure of the test's pages (`__conServingOwner()` — FREEZE ZERO, stage 2): how often
 * `servingOwnerOf` agreed with what painted, summed over the pages that still answer. `undefined` — no page measured.
 */
type OwnerMeasure = {
  looks: number, rows: Record<string, Record<string, number>>, disagreements: Array<Record<string, unknown>>,
  /** THE OPENING's spans (`noteOpeningSpan`) and the ones still open when the page was read. */
  spans: Record<string, {n: number, ms: number, max: number}>, open: Array<Record<string, unknown>>,
};
async function readOwnerMeasure(pages: ReadonlyArray<Page>): Promise<OwnerMeasure | undefined> {
  const sum: OwnerMeasure = {looks: 0, rows: {}, disagreements: [], spans: {}, open: []};
  let measured = false;
  for (const page of pages) {
    if (page.isClosed()) {
      continue;
    }
    const read = page.evaluate(() => (window as unknown as {__conServingOwner?: () => unknown}).__conServingOwner?.() ?? null).catch(() => null) as Promise<OwnerMeasure | null>;
    const report = await Promise.race([read, new Promise<null>((resolve) => setTimeout(() => resolve(null), 5_000))]);
    if (report === null || typeof report.looks !== 'number') {
      continue;
    }
    measured = true;
    sum.looks += report.looks;
    for (const [shape, row] of Object.entries(report.rows ?? {})) {
      const into = sum.rows[shape] ?? (sum.rows[shape] = {});
      for (const [verdict, n] of Object.entries(row)) {
        into[verdict] = (into[verdict] ?? 0) + n;
      }
    }
    sum.disagreements.push(...(report.disagreements ?? []));
    for (const [key, span] of Object.entries(report.spans ?? {})) {
      const into = sum.spans[key] ?? (sum.spans[key] = {n: 0, ms: 0, max: 0});
      into.n += span.n;
      into.ms += span.ms;
      into.max = Math.max(into.max, span.max);
    }
    sum.open.push(...(report.open ?? []));
  }
  return measured ? sum : undefined;
}

/**
 * THE LEAVING DOCUMENT KEEPS ITS BOOK (stage 8 — the story guard below). A reload or a navigation — the spec's own, or
 * the PRODUCT's (the curtain's way to the menu or into a game, the last line's rebuild) — replaces the document, and
 * the page's story book goes with it. At its `pagehide` (the document is still whole) its read is put in the page's
 * own session storage — the coverage probe's road through a reload — and the next read of the page takes it. A
 * console page with no book is kept as such: it is an unread book, never «no stories».
 */
function storyDocsKeeper(key: string): void {
  addEventListener('pagehide', () => {
    const w = window as unknown as {__conStories?: () => unknown, __conReady?: () => unknown};
    let read: unknown = null;
    try {
      read = typeof w.__conStories === 'function' ? w.__conStories() : null;
    } catch (error) {
      read = {threw: String(error).slice(0, 200)};
    }
    if (read === null && typeof w.__conReady !== 'function') {
      return;
    }
    try {
      const docs = JSON.parse(sessionStorage.getItem(key) ?? '[]') as Array<unknown>;
      docs.push(read ?? {bookless: true});
      sessionStorage.setItem(key, JSON.stringify(docs));
    } catch {
      // (A document with no storage — `about:blank`, an opaque origin — has no book to keep.)
    }
  });
}

/** What one read of a page returns: the documents its storage kept, the one that stands, whether it is a console page. */
type PageStories = {docs: Array<unknown>, now: unknown, console: boolean, threw?: string};

/**
 * ONE READ of a page's books — what its earlier documents kept, and the standing one's `__conStories()` — bounded by its
 * own few seconds (a page that hangs is an unread book, never a test that hangs). A string: why it could not be read.
 */
async function readPageStories(page: Page): Promise<PageStories | string> {
  const read = page.evaluate((key: string) => {
    const w = window as unknown as {__conStories?: () => unknown, __conReady?: () => unknown};
    let docs: Array<unknown> = [];
    try {
      docs = JSON.parse(sessionStorage.getItem(key) ?? '[]') as Array<unknown>;
      sessionStorage.removeItem(key);
    } catch {
      // (No storage — no earlier document was kept.)
    }
    let now: unknown = null;
    let threw: string | undefined;
    try {
      now = typeof w.__conStories === 'function' ? w.__conStories() : null;
    } catch (error) {
      threw = String(error).slice(0, 200);
    }
    return {docs, now, console: typeof w.__conReady === 'function', ...(threw !== undefined ? {threw} : {})};
  }, STORY_DOCS_KEY).catch((error: unknown) => `the read threw: ${String(error).split('\n')[0].slice(0, 200)}`);
  return Promise.race([read, new Promise<string>((resolve) => setTimeout(() => resolve('the page did not answer the read in 5 s'), 5_000))]);
}

/**
 * A STORY OPEN AT THE TEST's END IS WAITED FOR — on STATE, and on the BOOK's OWN WORD (`storiesSettled`): every story
 * ended, or NAMED «never ended» by its book (whose bound counts painted time, on the page's own motion setting) — never
 * a wall clock of the harness's: a healthy page answers at the first look. What still stands then is the guard's red.
 * `STORY_SETTLE_MS` caps only a page that does not paint. A page that navigates, closes or hangs meanwhile is simply
 * read as it is. (The predicate runs IN the page, so it is `storiesSettled` written out — the spec pins both.)
 */
async function settlePageStories(page: Page): Promise<void> {
  if (page.isClosed()) {
    return;
  }
  await page.waitForFunction(() => {
    const read = (window as unknown as {__conStories?: () => {open?: Record<string, number>, named?: Record<string, number>, aside?: Record<string, number>}}).__conStories;
    if (typeof read !== 'function') {
      return true;
    }
    try {
      const book = read();
      return Object.entries(book.open ?? {}).every(([id, n]) => n <= (book.named?.[id] ?? 0) + (book.aside?.[id] ?? 0));
    } catch {
      return true;
    }
  }, undefined, {polling: 250, timeout: STORY_SETTLE_MS}).catch(() => undefined);
}

/** The cause harvest as a spec sees it (`causeHarvest` fixture). */
export type CauseHarvestHandle = {
  /** What the test's pages named so far. */
  records: () => Array<CauseRecord>,
  /** Facts of the spec's own, written beside the records in the test's file (`cause-classes/…json`). */
  note: (facts: Record<string, unknown>) => void,
  /**
   * A DEFECT the spec itself found in the product (a law of the screen broken under a walk — the autopilot's
   * `refusedFirstFocus`), filed as one more record of the test, by its class: the report counts it with the page's own.
   */
  file: (cls: string, text: string) => void,
};

export const test = base.extend<{buildAnnotation: void, rawTemplateGuard: void, strayCursorGuard: void, preselectGuard: void, postCommitGuard: void, coveredPromptGuard: void, startStrandGuard: void, beatStallGuard: void, livenessGuard: void, waitGraphHarvest: void, pageErrorHarvest: void, stillHoldHarvest: void, startShadowHarvest: void, screenShadowHarvest: void, transferEndsGuard: void, reactivityLatchGuard: void, vueErrorGuard: void, stallHarvest: void, productReloadGuard: void, timingLedger: void, cpuThrottle: void, visualCensus: void, hungPageWatch: void, causeHarvest: CauseHarvestHandle, storyGuard: void}, {workerServer: WorkerServer, workerBuild: string}>({
  /**
   * CI's STARVED RENDERER ON DEMAND (`TM_E2E_CPU_THROTTLE=<rate>`, e.g. 4): every page of the test's context runs under
   * CDP CPU throttling. CI's 4K software raster on a shared runner starves the main thread for hundreds of ms — the
   * class behind nearly every «green on the box, flaky on CI» red (a wave's wall-clock stagger collapsing into one
   * frame, a tick sampled a beat late, a press swallowed by a beat still running). On the quiet box those reds are luck;
   * with the throttle they are a RATE a fix can be measured against. Off (no env) by default; a spec that sets its own
   * throttle overrides it for its page. Named in the test's annotations so a red says what it ran under.
   */
  cpuThrottle: [async ({context}, use, testInfo) => {
    const rate = Number(process.env.TM_E2E_CPU_THROTTLE ?? '');
    if (!Number.isFinite(rate) || rate <= 1) {
      await use();
      return;
    }
    testInfo.annotations.push({type: 'cpu-throttle', description: `×${rate} (TM_E2E_CPU_THROTTLE)`});
    const throttle = async (page: Page) => {
      try {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', {rate});
      } catch {
        // a page closed before its session opened — nothing to throttle
      }
    };
    await Promise.all(context.pages().map(throttle));
    context.on('page', (page) => void throttle(page));
    await use();
  }, {auto: true}],

  /**
   * THE VISUAL CENSUS, ON DEMAND (`TM_E2E_VISUAL_CENSUS=1`) — every test of a pass leaves ONE file of what the visual
   * witnesses saw on its page: the motion-continuity verdict (`motionContinuity.ts` — a jump, a handoff that misses, a
   * landed object that moves, a mover cut into nothing; by class) and the layout-honesty audit of the screen the test
   * ended on (`layoutAudit.ts` — text cut, text off-screen, a page that scrolls). A pass of the suite is then a MAP of
   * the product's visual defects at no run time of its own.
   *
   * A CENSUS, NEVER A VERDICT: without the flag there is no code on the test's path; with it every error of the census
   * is caught and written INTO its file, every read of its teardown has a ceiling (a hung page costs the census its
   * answer, never the test its timeout), and no annotation is pushed (the gates read annotations). What it DOES cost:
   * the witness reads the poses of what moves on every frame — forced layout the product's own frames pay for — so the
   * flag is never set in a run that gives a push or a timing verdict (`.claude/rules/tests.md`). It sleeps under the boot veil (`dormantWhile`) —
   * the loader's own motion is not the product's. The context's FIRST page only, armed as it appears (a second console
   * of a test is not read; the fixture asks for no page, so a test that opens none gets none).
   * Files: `test-results/census/<testOutputName>` — one per test, per attempt, per repeat; written even when no witness
   * could be armed (`armed: false` and its `errors`), so «armed, saw nothing» is never mistaken for «never armed» —
   * and `motion.documents` / `motion.live` say which documents the observations came from and whether the reader
   * stood in the one the test ended on («armed, but not in the page that was played» is said, not guessed).
   */
  visualCensus: [async ({context}, use, testInfo) => {
    if (process.env.TM_E2E_VISUAL_CENSUS !== '1') {
      await use();
      return;
    }
    const errors: Array<string> = [];
    const said = (where: string, e: unknown) => errors.push(`${where}: ${String(e).slice(0, 600)}`);
    // THE 4K CENSUS PASS (`TM_E2E_CENSUS_PROFILE=tv` — the owner's priority until production, 2026-12-10): a spec that
    // chooses no layout profile of its own plays the given one — the profile's stored pick is set before the page's
    // first script, only when the URL names no `consoleProfile` and nothing is stored (a spec's own choice, by its URL or
    // by a pick it persisted, always wins). A census pass only: the flag rides no verdict run.
    // (`consoleProfile=auto` in a spec that names no other profile is no choice either: it was the desktop's address when the
    // game had a desktop. Forty-five specs — nearly all of the Parliament's — were walked under the census on a frame nobody
    // plays, and the couch's map listed their states as never stood on, 2026-12-25.)
    const forcedProfile = process.env.TM_E2E_CENSUS_PROFILE ?? '';
    if (/^(tv|handheld|standard|large)$/.test(forcedProfile)) {
      const autoIsNoChoice = !/consoleProfile=(?:tv|handheld|standard|large)/.test(fs.readFileSync(testInfo.file, 'utf8'));
      await context.addInitScript(({profile, autoIsNoChoice}: {profile: string, autoIsNoChoice: boolean}) => {
        try {
          const here = new URL(window.location.href);
          if (autoIsNoChoice && here.searchParams.get('consoleProfile') === 'auto') {
            here.searchParams.set('consoleProfile', profile);
            window.history.replaceState(window.history.state, '', here.href);
          }
          if (!new URLSearchParams(window.location.search).has('consoleProfile') && window.localStorage.getItem('tm_console_profile') === null) {
            window.localStorage.setItem('tm_console_profile', profile);
          }
        } catch {
          // (a page with no storage — about:blank — chooses nothing)
        }
      }, {profile: forcedProfile, autoIsNoChoice}).catch((e) => said('profile', e));
    }
    // THE FIRST PAGE OF THE CONTEXT, as it appears — the fixture asks for no page of its own (a test that opens none
    // gets none). The witness's module is loaded HERE, before the test: the arm's first command then leaves in the very
    // task the page is born in, ahead of the test's own navigation.
    let page: Page | undefined;
    let witness: import('./motionContinuity').MotionWitness | undefined;
    let screens: import('./screenCensus').ScreenCensus | undefined;
    let truth: import('./displayTruth').DisplayTruth | undefined;
    /** A read of the teardown, bounded: a page that does not answer costs the census this answer, never the test its timeout. */
    const within = <T>(what: string, read: Promise<T>, ms = 8_000): Promise<T> => {
      // (The bound's own timer is taken back the moment the read answers — a census leaves no live timer behind it.)
      let bound: ReturnType<typeof setTimeout> | undefined;
      return Promise.race([
        read,
        new Promise<T>((_resolve, reject) => {
          bound = setTimeout(() => reject(new Error(`${what}: the page did not answer in ${ms} ms`)), ms);
        }),
      ]).finally(() => clearTimeout(bound));
    };
    const arming: Array<Promise<void>> = [];
    try {
      const {armMotionWitness} = await import('./motionContinuity');
      const arm = (born: Page): void => {
        if (page !== undefined) {
          return;
        }
        page = born;
        arming.push(armMotionWitness(born, {dormantWhile: '.boot-loader, .con-load'}).then((w) => {
          witness = w;
        }, (e) => {
          said('arm', e);
        }));
        // THE SCREEN CENSUS (`screenCensus.ts`): the layout audit on every screen the pass stands on — it reads, and
        // presses nothing.
        arming.push(import('./screenCensus').then(({armScreenCensus, seenBeforeRawPress}) => {
          if (process.env.TM_E2E_FAST_PRESS !== '0' && !isTimingSpec(path.basename(testInfo.file))) {
            seenBeforeRawPress(born);
          }
          return armScreenCensus(born);
        }).then((c) => {
          screens = c;
        }, (e) => {
          said('arm-screens', e);
        }));
        // DISPLAY TRUTH (`displayTruth.ts`): every instrument against the last view the server gave this page.
        arming.push(import('./displayTruth').then(({armDisplayTruth}) => armDisplayTruth(born)).then((t) => {
          truth = t;
        }, (e) => {
          said('arm-truth', e);
        }));
      };
      context.pages().forEach(arm);
      context.on('page', arm);
    } catch (e) {
      said('arm', e);
    }
    await use();
    await Promise.all(arming);
    const census: Record<string, unknown> = {
      file: path.basename(testInfo.file), title: testInfo.title, id: testInfo.testId, project: testInfo.project.name,
      path: testInfo.titlePath.slice(1, -1), retry: testInfo.retry, repeat: testInfo.repeatEachIndex, status: testInfo.status,
      // (A census is no verdict and its job stays green: what the test itself said is kept beside what it saw — `scripts/ci/censusReds.mjs`.)
      ...(testInfo.errors.length === 0 ? {} : {said: stripVTControlCharacters(testInfo.errors[0].message ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200)}),
      // «armed, saw nothing» is told from «never armed»: `armed` says whether a witness stood, `errors` why not.
      armed: witness !== undefined, page: page !== undefined,
    };
    try {
      if (witness !== undefined && page !== undefined) {
        const {judgeMotion, motionRuleFor} = await import('./motionContinuityJudge');
        const live = page.isClosed() ? false : await within('live', witness.live()).catch(() => false);
        const documents = await within('documents', witness.documents()).catch(() => [] as Array<string>);
        const record = await within('stop', witness.stop());
        const width = record.viewport?.w ?? page.viewportSize()?.width ?? 1920;
        const verdict = judgeMotion(record, motionRuleFor(width));
        census.viewport = record.viewport ?? page.viewportSize();
        census.motion = {
          live, documents,
          movers: record.tracks.length, cuts: record.handoffs.length, dropped: record.dropped,
          judged: verdict.judged, unmeasured: verdict.unmeasured, findings: verdict.findings,
          shifts: record.shifts.filter((s) => !s.input).sort((a, b) => b.value - a.value).slice(0, 8),
          shiftCount: record.shifts.filter((s) => !s.input).length,
        };
      }
    } catch (e) {
      said('motion', e);
    }
    try {
      if (screens !== undefined && page !== undefined && !page.isClosed()) {
        const {judgeScreens, letTheCensusLook} = await import('./screenCensus');
        // (The screen the test ENDS on is owed its look like every one it left.)
        await within('the last look', letTheCensusLook(page, (ms) => new Promise((done) => setTimeout(done, ms))));
        census.screens = judgeScreens(await within('screens', screens.stop()));
      }
    } catch (e) {
      said('screens', e);
    }
    try {
      if (truth !== undefined && page !== undefined && !page.isClosed()) {
        const {truthScreens} = await import('./displayTruth');
        const views = await within('truth-views', truth.views());
        const read = await within('truth-read', truth.read());
        const planted = new Set(testInfo.annotations.filter((a) => a.type === PLANTS_A_FIGURE).map((a) => a.description));
        const lies = (await within('truth', truth.lies())).filter((lie) => !planted.has(lie.instrument));
        census.truth = {views, read, lies};
        census.screens = [...((census.screens as Array<unknown> | undefined) ?? []), ...truthScreens(lies)];
      }
    } catch (e) {
      said('truth', e);
    }
    try {
      // What the laws still being measured counted on a pilot's page (`supervisor/shadowBook.ts`): a census of whole games is where a word about the SCREEN is
      // weighed against the screen itself, for its picture lies beside it.
      const shadows = page === undefined ? undefined : (await within('shadows', readCoverage(page.context().pages())))?.shadows;
      if (shadows !== undefined) {
        census.shadows = shadows;
      }
    } catch (e) {
      said('shadows', e);
    }
    try {
      if (page !== undefined && !page.isClosed()) {
        const {auditLayout} = await import('./layoutAudit');
        // (Longer than a read minds finite motion — five seconds, `settledRead.ts`: a notice's own bar runs as long as the notice stands, and with
        //  four the last screen of twenty-one questions was never read. 2026-12-26.)
        const audit = await auditLayout(page, 'the screen the test ended on', {settle: false, timeoutMs: 9000});
        census.layout = {texts: audit.read.texts.length, skipped: audit.read.skipped, viewport: audit.read.viewport, findings: audit.findings};
      }
    } catch (e) {
      said('layout', e);
    }
    try {
      census.errors = errors;
      const out = path.join(testInfo.project.outputDir, 'census');
      fs.mkdirSync(out, {recursive: true});
      fs.writeFileSync(path.join(out, testOutputName(testInfo)), JSON.stringify(census));
    } catch {
      // a census that cannot be written is a census that was not taken — never the test's red
    }
  }, {auto: true}],

  // THE API CONTEXT DOES NOT FAIL ON A STALE SOCKET (`replaySafe.ts` — FLAKE ZERO, the «socket hang up» class): a
  // request that is safe to send again is sent again when, and only when, the connection was reset.
  request: async ({request}, use) => {
    await use(replaySafeRequest(request));
  },

  // THE RASTER IS SET ON THE OPEN PAGE, never through the `viewport` option: a spec's own `test.use({viewport})` stands above an override of the option
  // here, so for two months the switch changed nothing in any spec that names its size — nearly all of them. (`window.screen` only reports.)
  page: async ({page}, use) => {
    const size = page.viewportSize();
    const asked = rasterViewport(size);
    if (asked !== null && asked !== size) {
      await page.setViewportSize(asked);
    }
    keepRaster(page);
    await use(page);
  },
  /**
   * WHERE THE SECONDS GO (the e2e speed iteration, phase 0 — `tests/e2e/timing.ts`): the driver's waits book
   * themselves; this fixture resets the ledger per test, books the spec's own bare `page.waitForTimeout`
   * sleeps on every page of the context (a sleep inside a timed primitive is the primitive's), and writes a
   * `timing` annotation + one JSON line per test into `TM_E2E_TIMINGS` for `scripts/e2e-timings-report.mjs`.
   */
  timingLedger: [async ({context, browser}, use, testInfo) => {
    resetTiming();
    // THE DOM-QUIET CLOCK for the adaptive press (`consoleStart.quietAfterPress`): `window.__tmLastMutation`
    // = the time of the last DOM mutation on the page. «The console is quiet» (no hold, no request) is not
    // «the witness has landed» — the rail's card name lands a beat after the cursor moves, a GSAP flight
    // writes a style per frame — so the press also waits for the DOM to hold still for a short window.
    await context.addInitScript(pageHarnessScript);
    // …and every OTHER context the test opens (a second seat) gets the same page harness and the same sleep book.
    const originalNewContext = browser.newContext.bind(browser);
    browser.newContext = async (options?: Parameters<Browser['newContext']>[0]) => {
      const extra = await originalNewContext(options?.viewport ? {...options, viewport: rasterViewport(options.viewport)} : options);
      await extra.addInitScript(pageHarnessScript);
      extra.on('page', (p) => {
        book(p);
        keepRaster(p);
      });
      return extra;
    };
    // WHERE THE SLEEPS ARE (the speed iteration's sleep pass): a bare sleep is booked against its CALL SITE — the first
    // frame outside this harness and the driver's pass-through pause — so the ledger ranks helpers by the seconds they
    // spend asleep instead of a guess. Only while a ledger is written; a stack per sleep is cheap at this volume.
    const sleepSites = new Map<string, {n: number, ms: number}>();
    const book = (page: Page) => {
      const original = page.waitForTimeout.bind(page);
      page.waitForTimeout = async (ms: number) => {
        if (currentTimingBucket() === undefined) {
          noteTiming('sleep', ms);
          if (process.env.TM_E2E_TIMINGS) {
            const site = sleepSiteOf(new Error().stack ?? '');
            const s = sleepSites.get(site) ?? {n: 0, ms: 0};
            sleepSites.set(site, {n: s.n + 1, ms: s.ms + ms});
          }
        }
        await original(ms);
      };
    };
    context.pages().forEach(book);
    context.on('page', book);
    try {
      await use();
    } finally {
      browser.newContext = originalNewContext;
    }
    const snap = snapshotTiming();
    testInfo.annotations.push({type: 'timing', description: formatTiming(snap)});
    const file = process.env.TM_E2E_TIMINGS;
    if (file) {
      try {
        fs.mkdirSync(path.dirname(file), {recursive: true});
        fs.appendFileSync(file, JSON.stringify({
          file: path.relative(REPO_ROOT, testInfo.file).replace(/\\/g, '/'),
          title: testInfo.titlePath.slice(1).join(' › '),
          status: testInfo.status,
          host: process.env.TM_E2E_HOST ?? 'laptop',
          slot: process.env.TM_E2E_SLOT ?? '',
          workers: testInfo.config.workers,
          totalMs: snap.totalMs,
          restMs: snap.restMs,
          buckets: snap.buckets,
          sleepSites: [...sleepSites.entries()].sort((a, b) => b[1].ms - a[1].ms).slice(0, 8)
            .map(([site, s]) => ({site, n: s.n, ms: s.ms})),
        }) + '\n');
      } catch {
        // a ledger that cannot be written never fails a test
      }
    }
  }, {auto: true}],
  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: both ends of every resource flight are painted (T06 — the owner's law «оба
   * конца полёта живые») and the token is painted ON TOP of what it lands on (T12 / CA). The console reports a token
   * born on / touched down over nothing, or painted under a surface; the harness turns it red, so every spec that flies
   * a token is a witness of the law.
   */
  transferEndsGuard: [async ({context}, use, testInfo) => {
    const reactionFaces = armReactionFaceGuard(context, testInfo);
    const unpainted: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        if (text.includes(TRANSFER_END_NOT_PAINTED) || text.includes(TRANSFER_SURFACE_FOLDED) || text.includes(TRANSFER_TOKEN_UNDER) ||
            text.includes(DISCARD_PILE_UNDER) || text.includes(TRANSFER_TOLD_TWICE)) {
          unpainted.push(text.slice(0, 300));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    const foreignFaces = await reactionFaces();
    if (foreignFaces !== undefined) {
      throw new Error(foreignFaces);
    }
    if (unpainted.length > 0) {
      throw new Error(`${TRANSFER_END_NOT_PAINTED} / ${TRANSFER_SURFACE_FOLDED} / ${TRANSFER_TOKEN_UNDER} / ${DISCARD_PILE_UNDER} / ${TRANSFER_TOLD_TWICE} — a resource token was born on / landed over nothing, its surface folded under it, it was painted under a surface, the discard pile was let go under the server's count, or one change reached for two stories (the laws of live flight ends, of the fold, of the paint, of the pile's truth and of one teller):\n  ${unpainted.join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE: no declared predicate latched (`[reactivity] «label» changed without a reactive edge`). The
   * console heals the latch within a tick and names it; the harness turns the name red, because the heal hid a plain
   * `let` / array / Map term that left a placement grid, a prompt or a hold cached for up to a second — or, outside
   * the witness, for good.
   */
  reactivityLatchGuard: [async ({context}, use) => {
    const latches: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        if (text.includes(REACTIVITY_LATCH)) {
          latches.push(text.slice(0, 400));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (latches.length > 0) {
      throw new Error(`REACTIVITY LATCH — a predicate that caches read changed without a reactive edge (make its term reactive at the source):\n  ${latches.join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE: Vue never caught an exception while rendering / patching (`[vue-error] …` — the app's
   * `errorHandler`, `src/client/console/vueErrorReport.ts`). Such an error never reaches `pageerror`: Vue catches it,
   * and the subtree it was patching simply stops updating — the colony step of game-pdb19bfa (2026-11-07) went dark
   * that way behind fourteen identical lines that no spec read. The line names the component chain.
   */
  /**
   * EVERY TEST, EVERY PAGE: a main thread that stops answering is PAUSED from outside and its stack is printed and
   * filed (`hung-page`) — the one freeze the product's own nets cannot report, since they run on that thread
   * (`hungPageWatch.ts`). Diagnostic only; the test's own timeout is the red.
   */
  hungPageWatch: [async ({context}, use, testInfo) => {
    const stop = armHungPageWatch(context, testInfo, SERVE_ROOT);
    await use();
    stop();
  }, {auto: true}],

  vueErrorGuard: [async ({context}, use) => {
    const errors: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        if (text.startsWith(VUE_ERROR_TAG)) {
          errors.push(text.slice(0, 400));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (errors.length > 0) {
      throw new Error(`${VUE_ERROR_TAG} — Vue caught an exception while rendering / patching; the subtree it was patching stopped updating:\n  ${[...new Set(errors)].join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * A RELOAD THE PRODUCT MADE ON ITS OWN IS NAMED (the e2e flake architecture). When the page REPLACES itself (the
   * transport on `INVALID_RUN_ID`, the loading screen's retry), every page-side witness of the run — the transfer /
   * paint / peek / event-face / notification witnesses — went with the old document, and a spec then fails as an EMPTY
   * trail three screens later (`console-planetary-alliance` A, CI 2026-11-04). The product says so first
   * (`[transport] reload — <cause>`); a main-frame navigation within a few seconds of that line is the product's reload:
   * annotated `product-reload` and printed with its cause. A spec's own `goto` / `reloadConsole` says nothing and is
   * not counted. (`tests/e2e/transientRecorder.ts` survives a reload; the older witnesses are the worklist.)
   */
  productReloadGuard: [async ({context}, use, testInfo) => {
    const t0 = Date.now();
    const reloads: Array<{at: number, cause: string}> = [];
    const watch = (page: Page) => {
      let announced: {at: number, cause: string} | undefined;
      page.on('console', (message) => {
        const text = message.text();
        // (…and the LAST LINE's own: `[session-rebuild] page — …` — the console session rebuilt from the server's view.)
        if (text.includes('[transport] reload') || text.includes(SESSION_REBUILD_PAGE)) {
          announced = {at: Date.now(), cause: text.slice(0, 200)};
        }
      });
      page.on('framenavigated', (frame) => {
        if (frame !== page.mainFrame() || announced === undefined || Date.now() - announced.at > 5_000) {
          return;
        }
        reloads.push({at: Date.now() - t0, cause: announced.cause});
        announced = undefined;
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (reloads.length === 0) {
      return;
    }
    const line = reloads.map((r) => `+${r.at}ms ${r.cause}`).join(' ‖ ');
    testInfo.annotations.push({type: 'product-reload', description: line});
    console.log(`[product-reload] the page replaced itself during the test — every page-side witness was reset: ${line}`);
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: the CAUSE CLASSES the page named (`causeHarvest.ts`) are FILED under
   * `<outputDir>/cause-classes/` with the very key the field files a stall under — a red spec finds its field cases,
   * a field case its spec. DATA, never red by itself. A spec that wants its own facts beside the records (the monkey:
   * its seed, its presses) asks for the fixture and calls `note`.
   */
  causeHarvest: [async ({context}, use, testInfo) => {
    const harvest = armCauseHarvest(context);
    const extra: Record<string, unknown> = {};
    // HOW MUCH OF THE KERNEL'S STATE SPACE THE TEST WALKED (`TM_E2E_COVERAGE=1` — the monkey sets it): every page of the
    // context is told to mark its coverage (`src/client/console/flowCoverageProbe.ts`), and what it marked is read when
    // the test is over and filed beside the cause classes — `scripts/monkey-report.mjs` sums it into «N % walked».
    // ON CI EVERY TEST COUNTS IT (FREEZE ZERO, stage 4 — «walked or declared»): the suite's scripted flows go where no
    // blind walk does — a monkey's sixty presses open half the declared flows, in a real browser as in the bottle — so
    // the suite IS the corpus (`scripts/kernel-walked.mjs` unions its files with the passes'). `TM_E2E_COVERAGE=0`
    // switches it off there; off CI it stays opt-in.
    const coverage = process.env.TM_E2E_COVERAGE === '1' || (process.env.TM_E2E_COVERAGE !== '0' && process.env.CI !== undefined && process.env.CI !== '');
    if (coverage) {
      await context.addInitScript(() => {
        try {
          sessionStorage.setItem('tm_coverage', '1');
        } catch {
          // a page with no storage marks nothing
        }
      });
    }
    // (The spec's OWN defects — `file` — are records of the same shape: the family and the shape are the class's own
    //  first parts, as the bottle files its pilot's findings.)
    const own: Array<CauseRecord> = [];
    const file = (cls: string, text: string): void => {
      own.push({cls, shape: cls.split('/').slice(0, 2).join('/'), tier: 'defect', family: cls.split('/')[0], page: 0, count: 1, lines: 1,
        atMs: 0, title: text.split('\n')[0].slice(0, 400), line: text.split('\n')[0].slice(0, 2000), dims: {}});
    };
    await use({records: () => [...harvest.records(), ...own], note: (facts) => Object.assign(extra, facts), file});
    if (coverage) {
      extra.coverage = await readCoverage(context.pages());
      // (Beside the coverage, on the same condition: the walks that count the state space count the function too.)
      const owner = await readOwnerMeasure(context.pages());
      if (owner !== undefined) {
        extra.owner = owner;
      }
    }
    fileCauseRecords(testInfo, [...harvest.close(), ...own], extra);
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: THE STORY IS TOLD (FREEZE ZERO, stage 8 — docs/claude/console/freeze-zero/
   * PLAN.md § 8; the book `src/client/console/story/storyBook.ts`). Every presentation the product promised is a story
   * ended exactly once — told, cut by the player, by design, or UNTOLD with its reason and what the player saw instead.
   * The guard reads the page's book (`window.__conStories()`) of every document the test's pages had — a document a
   * reload or a navigation replaced keeps its read through the page's own storage — and FILES the tally beside the
   * records (`extra.stories` of the test's cause file: the report sums it per class per world, and a test with a file
   * and no tally read is the report's red). It is RED on what `tests/testing/storyTally.ts` `storyGuardVerdict` names:
   * an untold story on a painted page the spec did not declare (`EXPECTS_UNTOLD` — a spec whose subject it is), a breach
   * of the book, a story still open when the test ended (waited for on the book's state, as long as the book gives a
   * story), a book that does not balance, an untold the book counted and no line said, a story booked blind on a page
   * that has layout. Its lines are read off the console as the harvest reads them — through the shape table, never a
   * pattern of the harness's own — so a page that hangs loses none of them.
   */
  storyGuard: [async ({context, causeHarvest}, use, testInfo) => {
    await context.addInitScript(storyDocsKeeper, STORY_DOCS_KEY);
    const lines: Array<StoryLine> = [];
    const docs: Array<StoryDoc> = [];
    const unread: Array<string> = [];
    let over = false;
    const take = (got: PageStories | string, atEnd: boolean): void => {
      if (typeof got === 'string') {
        unread.push(got);
        return;
      }
      for (const kept of got.docs) {
        if (isStoryRead(kept)) {
          docs.push({read: kept, atEnd: false});
        } else {
          const lost = kept as {bookless?: boolean, threw?: string} | null;
          unread.push(lost?.bookless === true ? 'a console document had no book (`window.__conStories` absent)' :
            lost?.threw !== undefined ? `a document's book threw at its pagehide: ${lost.threw}` : 'a kept read that is not the book\'s snapshot');
        }
      }
      if (got.threw !== undefined) {
        unread.push(`the book threw when it was read: ${got.threw}`);
      } else if (isStoryRead(got.now)) {
        docs.push({read: got.now, atEnd});
      } else if (got.now !== null) {
        unread.push('the page answered something that is not the book\'s snapshot');
      } else if (got.console) {
        unread.push('a console page had no book (`window.__conStories` absent)');
      }
    };
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const type = message.type();
        if (type !== 'warning' && type !== 'error') {
          return;
        }
        const line = storyLineOf(message.text(), type === 'error' ? 'error' : 'warn');
        if (line !== undefined) {
          lines.push(line);
        }
      });
      // (A renderer that died took its document's book with it — counted, never a silent zero.)
      page.on('crash', () => {
        if (!over) {
          unread.push('a renderer crashed — its document\'s book went with it');
        }
      });
      // A page the SPEC closes is read first (its documents' reads live in its own storage — gone with it).
      const close = page.close.bind(page);
      page.close = async (...args: Parameters<Page['close']>) => {
        if (!over && !page.isClosed()) {
          take(await readPageStories(page), false);
        }
        return close(...args);
      };
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    // THE TEST's END: every page read once — and only a page whose book shows a story STANDING is waited for, on the
    // book's state, then read again (a healthy page costs one read; a page that does not answer is unread in seconds,
    // never after the settle). The second read keeps what the first one took out of the page's storage.
    const standing = (got: PageStories | string): boolean => typeof got !== 'string' && isStoryRead(got.now) && !storiesSettled(got.now);
    const ends = await Promise.all(context.pages().filter((page) => !page.isClosed()).map(async (page): Promise<Array<PageStories | string>> => {
      const first = await readPageStories(page);
      if (!standing(first) || typeof first === 'string') {
        return [first];
      }
      await settlePageStories(page);
      const again = page.isClosed() ? 'the page closed while its stories were waited for' : await readPageStories(page);
      return typeof again === 'string' ? [first, again] : [{...again, docs: [...first.docs, ...again.docs]}];
    }));
    for (const got of ends.flat()) {
      take(got, true);
    }
    over = true;
    const filed = fileStories(docs, unread, {layout: true});
    // (Filed BEFORE the verdict: a red test's file carries the tally that made it red.)
    causeHarvest.note({stories: filed});
    const {declared, refused} = declaredUntold(testInfo.annotations);
    const reasons = storyGuardVerdict(filed, lines, declared, refused);
    if (reasons.length > 0) {
      throw new Error('STORY UNTOLD — a presentation the product promised went unaccounted (FREEZE ZERO, stage 8 — the story book; ' +
        `\`tests/testing/storyTally.ts\`). A spec whose subject is an untold story declares it (\`EXPECTS_UNTOLD\`):\n  ${reasons.join('\n  ')}`);
    }
  }, {auto: true, timeout: STORY_SETTLE_MS + 30_000}],

  stallHarvest: [async ({context}, use, testInfo) => {
    const t0 = Date.now();
    const seen: Array<{at: number, text: string}> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        if (message.type() !== 'warning' && message.type() !== 'error') {
          return;
        }
        const text = message.text();
        if (STALL_MARKERS.some((marker) => text.includes(marker))) {
          seen.push({at: Date.now() - t0, text: text.slice(0, 600)});
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (seen.length === 0) {
      return;
    }
    testInfo.annotations.push({type: 'stall', description: seen.slice(0, 6).map((s) => `+${s.at}ms ${s.text.slice(0, 220)}`).join(' ‖ ')});
    const file = process.env.TM_E2E_STALL_LOG;
    if (file !== undefined && file !== '') {
      const title = `${path.basename(testInfo.file)} › ${testInfo.titlePath.slice(1).join(' › ')}`;
      fs.appendFileSync(file, seen.map((s) => JSON.stringify({test: title, at: s.at, text: s.text})).join('\n') + '\n');
    }
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: no question the player already answered in a composer is asked again. The
   * stranded-prompt witness could never see this class — a re-asked prompt IS served (the hand screen serves a
   * discard) — so the console reports it itself and the harness turns the report red (Sponsored Academies' discard,
   * the owner's report of 2026-10-11).
   */
  preselectGuard: [async ({context}, use) => {
    const reasked: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        if (text.includes(REASKED_PRESELECT)) {
          reasked.push(text.slice(0, 300));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (reasked.length > 0) {
      throw new Error(`RE-ASKED PRE-SELECT — a question the batch already answered was asked again (the pre-select law):\n  ${reasked.join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: no choice whose answer was known before the press is asked after it (TR51 —
   * «strictly pre-select», the owner's decision 2026-10-12). The composer collects its card's questions AND its own
   * table's (Olympus Conference, Mars University, Pharmacy Union…); what it hands on, it names (a pick over hidden
   * cards, a question that depends on an answer above it). The console reports the rest itself.
   */
  postCommitGuard: [async ({context}, use) => {
    const late: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        if (text.includes(POST_COMMIT_CHOICE)) {
          late.push(text.slice(0, 300));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (late.length > 0) {
      throw new Error(`POST-COMMIT CHOICE — a choice whose answer was known before the press was asked after it (strictly pre-select):\n  ${late.join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: no live question stands UNDER a full-bleed scene. A covered surface is
   * mounted and owns the pad, so nothing else in the harness can see it — the console's leak detector reports it
   * (stacking order, debounced past a hand-off frame) and the harness turns the report red.
   */
  coveredPromptGuard: [async ({context}, use) => {
    const covered: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        if (text.includes(COVERED_PROMPT)) {
          covered.push(text.slice(0, 300));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (covered.length > 0) {
      throw new Error(`COVERED PROMPT — a live question's surface was mounted under a full-bleed scene (pickable, invisible):\n  ${covered.join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: the game-start scene never stood EMPTY over a live question, and never
   * WRONG for its question. The console names such a state and cures it by LEVEL — a strand (`[start-stranded]` — with
   * the prompt, the admission block and the scene's own stage machine: the strand's door), a standing disagreement of
   * the start director (`[start-shadow] cure … by level`: the opening's door); the harness turns either report red,
   * because a cure that had to run is a defect upstream of it.
   */
  startStrandGuard: [async ({context}, use) => {
    const strands: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        // …and THE DIRECTOR's CURE BY LEVEL is the same report from the other door: a latch of the opening missed its
        // edge and the screen was wrong until the door opened (`[start-shadow] cure «…» by level`). (By the arbiter's
        // rung it is an episode's echo — that episode is red by its own guard.)
        if (text.includes(START_STRANDED) || (text.includes(START_DIRECTOR_CURE) && text.includes(' by level '))) {
          strands.push(text.slice(0, 1200));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (strands.length > 0) {
      throw new Error(`START STRANDED — the game-start scene stood serving nothing while the server asked:\n  ${strands.join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: no workspace stood in a machine beat with nothing in flight. The beat stall
   * guard names such a stall (`[workspace-stall] beat` — the beat, how long, the claim, what served) and heals it; the
   * harness turns the report red, because the heal is the player's frozen screen with a way out.
   */
  beatStallGuard: [async ({context}, use) => {
    const stalls: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        if (text.includes(BEAT_STALL) || text.includes(ANCHOR_REAP) || text.includes(TELEPORT_STRANDED)) {
          stalls.push(text.slice(0, 1200));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    if (stalls.length > 0) {
      throw new Error(`BEAT STALL — a workspace stood in a machine beat with nothing in flight, or on a frame of a phase that is over:\n  ${stalls.join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * EVERY TEST, EVERY PAGE OF ITS CONTEXT: the player could always act. The liveness arbiter names a stall
   * (`[liveness] stall` — what was asked, what stood, what was last in flight, which rung of the cure ran) and cures
   * it; the harness turns the report red, because the cure is the player's frozen screen with a way out.
   */
  livenessGuard: [async ({context}, use, testInfo) => {
    const stalls: Array<string> = [];
    const watch = (page: Page) => {
      page.on('console', (message) => {
        const text = message.text();
        // …and THE LAST LINE is never a cure: a session rebuilt (or a rebuild refused) is the freeze the player had.
        if (text.includes(LIVENESS_STALL) || text.includes(SESSION_REBUILD)) {
          stalls.push(text.slice(0, 1400));
        }
      });
    };
    context.pages().forEach(watch);
    context.on('page', watch);
    await use();
    // A POSITIVE CONTROL OF THE ARBITER ITSELF says so (`EXPECTS_LIVENESS_STALL` — the stall's own event is its
    // subject: `console-stall-cause.spec`); every other test is red on the arbiter's line.
    if (stalls.length > 0 && !testInfo.annotations.some((a) => a.type === EXPECTS_LIVENESS_STALL)) {
      throw new Error(`LIVENESS STALL — the player could not act and nothing was in flight:\n  ${stalls.join('\n  ')}`);
    }
  }, {auto: true}],

  /**
   * EVERY TEST: the START SHADOW's findings (`[start-shadow]`) are FILED, never failed — one JSON per test under
   * `<outputDir>/start-shadow/` (pulled back from the box with `test-results/`) and a `start-shadow` annotation.
   */
  waitGraphHarvest: [async ({context}, use, testInfo) => {
    const lines = armShadowHarvest(context, WAIT_GRAPH);
    await use();
    fileShadowFindings(testInfo, WAIT_GRAPH, 'wait-graph', lines);
  }, {auto: true}],

  /**
   * EVERY TEST: an uncaught error / unhandled rejection of the page (`[page-error]` — the field recorder's line for an
   * exception in an async beat, the latent cause of a flow left half-way) is FILED per test under
   * `<outputDir>/page-errors/` — the worklist; red once the suite reads clean.
   */
  pageErrorHarvest: [async ({context}, use, testInfo) => {
    const lines = armShadowHarvest(context, PAGE_ERROR);
    await use();
    fileShadowFindings(testInfo, PAGE_ERROR, 'page-errors', lines);
  }, {auto: true}],

  /**
   * EVERY TEST: a blocking hold that stood STILL (`[liveness] still hold` — nothing moving on the page) is FILED under
   * `<outputDir>/still-hold/` — the measure the motion witness is armed on (a still hold stops counting as in flight).
   */
  stillHoldHarvest: [async ({context}, use, testInfo) => {
    const lines = armShadowHarvest(context, STILL_HOLD);
    await use();
    fileShadowFindings(testInfo, STILL_HOLD, 'still-hold', lines);
  }, {auto: true}],

  startShadowHarvest: [async ({context}, use, testInfo) => {
    const lines = armShadowHarvest(context, START_SHADOW);
    await use();
    fileShadowFindings(testInfo, START_SHADOW, 'start-shadow', lines);
  }, {auto: true}],

  /**
   * EVERY TEST: the SCREEN SHADOW's findings (`[screen-shadow]`) — the same filing under `<outputDir>/screen-shadow/`;
   * `scripts/screen-shadow-report.mjs` groups a whole run.
   */
  screenShadowHarvest: [async ({context}, use, testInfo) => {
    const lines = armShadowHarvest(context, SCREEN_SHADOW);
    // HOW THE SHADOW LOOKED — a run with no finding is evidence only beside these numbers (the passes judged, the holds
    // and beats that explained a wait, who served each prompt shape). The log lives as long as the page's document:
    // a reload or a navigation resets it and a closed page takes it along, so the readout is taken BEFORE each of them
    // (the page's own `reload` / `goto` / `close`, wrapped) and once more at the end — every snapshot a disjoint span.
    type ShadowReadout = {judged: number, stats: unknown};
    const pages: Array<ShadowReadout> = [];
    const snapshot = async (page: Page): Promise<void> => {
      if (page.isClosed()) {
        return;
      }
      const r = await page.evaluate(() => (window as unknown as {__conScreenShadow?: () => ShadowReadout}).__conScreenShadow?.())
        .catch(() => undefined);
      if (r !== undefined && r !== null) {
        pages.push({judged: r.judged, stats: r.stats});
      }
    };
    const wrap = (page: Page): void => {
      const reload = page.reload.bind(page);
      const goto = page.goto.bind(page);
      const close = page.close.bind(page);
      page.reload = async (...args: Parameters<Page['reload']>) => {
        await snapshot(page);
        return reload(...args);
      };
      page.goto = async (...args: Parameters<Page['goto']>) => {
        await snapshot(page);
        return goto(...args);
      };
      page.close = async (...args: Parameters<Page['close']>) => {
        await snapshot(page);
        return close(...args);
      };
    };
    context.pages().forEach(wrap);
    context.on('page', wrap);
    await use();
    for (const page of context.pages()) {
      await snapshot(page);
    }
    const judged = pages.reduce((n, p) => n + p.judged, 0);
    testInfo.annotations.push({type: 'screen-shadow-judged', description: String(judged)});
    fs.mkdirSync(testInfo.project.outputDir, {recursive: true});
    fs.appendFileSync(path.join(testInfo.project.outputDir, 'screen-shadow-judged.jsonl'),
      JSON.stringify({file: path.basename(testInfo.file), title: testInfo.title, judged, findings: lines.length, pages}) + '\n');
    fileShadowFindings(testInfo, SCREEN_SHADOW, 'screen-shadow', lines);
  }, {auto: true}],

  /**
   * After every test: no `${n}` in the rendered text of any page of the test's
   * context (a second client opened on its own context scans itself — a spec
   * that opens one may call `rawTemplatesOn` on it).
   */
  rawTemplateGuard: [async ({context}, use) => {
    await use();
    const hits: Array<string> = [];
    for (const page of context.pages()) {
      hits.push(...await rawTemplatesOn(page));
    }
    if (hits.length > 0) {
      throw new Error(`RAW TEMPLATE on screen (PL-160 — a reading printed without its params):\n  ${hits.join('\n  ')}`);
    }
  }, {auto: true}],

  /** After every test: the cursor of every scale stands on the digit it says it rests on. */
  strayCursorGuard: [async ({context}, use) => {
    await use();
    const hits: Array<string> = [];
    for (const page of context.pages()) {
      hits.push(...await strayCursorsOn(page));
    }
    if (hits.length > 0) {
      throw new Error(`STRAY SCALE CURSOR — a ring that does not stand on the value it reads:\n  ${hits.join('\n  ')}`);
    }
  }, {auto: true}],

  // eslint-disable-next-line no-empty-pattern -- Playwright's fixture signature
  workerBuild: [async ({}, use) => {
    await use(process.env.TM_E2E_SHARED_SERVER === '1' ? `shared server ${process.env.BASE_URL ?? 'http://localhost:8080'} (build unknown)` : buildStamp());
  }, {scope: 'worker'}],

  /** Every test names the build it ran against — the first thing to read on a red (`tests.md` § VERIFY THE BUILD). */
  buildAnnotation: [async ({workerBuild}, use, testInfo) => {
    testInfo.annotations.push({type: 'build', description: workerBuild});
    await use();
  }, {auto: true}],

  // eslint-disable-next-line no-empty-pattern -- Playwright's fixture signature
  workerServer: [async ({}, use, workerInfo) => {
    if (process.env.TM_E2E_SHARED_SERVER === '1') {
      const baseURL = process.env.BASE_URL ?? 'http://localhost:8080';
      process.env.TM_E2E_BASE_URL = baseURL;
      await use({baseURL});
      return;
    }
    const fixedPort = process.env.TM_E2E_PORT_BASE !== undefined;
    let port = fixedPort ? Number(process.env.TM_E2E_PORT_BASE) + workerInfo.workerIndex : await freePort();
    let baseURL = `http://localhost:${port}`;
    const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), `tm-e2e-w${workerInfo.workerIndex}-`));
    // Beside the SERVED build: two sessions on one clone each run a worker 0, and one shared folder had them
    // appending into the same worker-0.log (a private snapshot keeps its own; the default root is unchanged).
    const logDir = path.join(SERVE_ROOT, 'test-results', 'worker-servers');
    fs.mkdirSync(logDir, {recursive: true});
    const logFile = path.join(logDir, `worker-${workerInfo.workerIndex}.log`);
    const log = fs.openSync(logFile, 'a');
    if (!fs.existsSync(SERVER_ENTRY)) {
      throw new Error(`no built server at ${SERVER_ENTRY} — run \`npm run build\` (and \`npm run e2e:snapshot <name>\` for a private copy)`);
    }
    // THE WORKER's OWN SERVER (`tests/testing/workerServerReady.ts`): ready by its OWN log since its spawn AND an answer on the port —
    // never a neighbour's server that took the port between the free-port probe and our listen (2026-12-02: two runs on the box, a
    // swallowed EADDRINUSE, a worker that tested a foreign build). A bind failure is retried on a fresh port.
    const spawnServer = (): {child: ChildProcess, from: number} => {
      fs.appendFileSync(logFile, `\n[e2e worker ${workerInfo.workerIndex}] ${buildStamp()} · port ${port}\n`);
      const from = fs.statSync(logFile).size;
      return {from, child: spawn(process.execPath, [SERVER_ENTRY], {
        cwd: SERVE_ROOT,
        env: {
          ...process.env,
          PORT: String(port),
          TM_DB_FOLDER: dbDir,
          // The worker server is private to this run — never announce it on the
          // LAN or take part in discovery side-effects.
          TM_E2E_WORKER: String(workerInfo.workerIndex),
        },
        stdio: ['ignore', log, log],
      })};
    };
    let {child, from} = spawnServer();
    try {
      for (let attempt = 1; ; attempt++) {
        try {
          const own = child;
          const since = from;
          await waitForOwnServer({
            answers: () => httpOk(baseURL + '/'),
            exited: () => own.exitCode,
            logSince: () => fs.readFileSync(logFile, 'utf8').slice(since),
            timeoutMs: 90_000,
            describe: `${baseURL} — see ${logFile}`,
          });
          break;
        } catch (error) {
          if (!(error instanceof ServerBindFailed) || fixedPort || attempt >= 3) {
            throw error;
          }
          child.kill();
          port = await freePort();
          baseURL = `http://localhost:${port}`;
          ({child, from} = spawnServer());
        }
      }
      process.env.TM_E2E_BASE_URL = baseURL;
      await use({baseURL});
    } finally {
      fs.closeSync(log);
      child.kill();
      // The DB dir is throwaway by design; removal is best-effort (Windows can
      // hold the file an instant past the kill).
      try {
        fs.rmSync(dbDir, {recursive: true, force: true, maxRetries: 3});
      } catch {
        // leave the temp dir to the OS
      }
    }
  }, {scope: 'worker',
    // Playwright's DEFAULT fixture-setup timeout is 30 s — under load Windows
    // boots the next node slower than that and the run reports a phantom
    // «test failure» at consoleTest.ts:69. The spawn's own 90 s wait is the
    // real budget; give the fixture headroom above it.
    timeout: 120_000}],

  baseURL: async ({workerServer}, use) => {
    await use(workerServer.baseURL);
  },
});
