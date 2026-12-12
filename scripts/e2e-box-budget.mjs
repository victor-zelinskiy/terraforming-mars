/**
 * WHAT ONE e2e RUN MAY TAKE OF THE BOX — the one rule of `scripts/e2e-remote.mjs`, with nothing else in it, so a test
 * can ask it (`tests/scripts/e2eBoxBudget.spec.ts`).
 *
 * A run holds as many worker TOKENS as it runs workers, out of a budget that depends on who else is on the box. An
 * EXCLUSIVE run (a timing / a storyboard) holds every token there is, so no other run of ours stands beside it.
 */

/** The game this repository ships is running on the box (it holds the GPU and about 2 GB). */
export const BUDGET_WITH_GAME = 6;
/** Nobody plays (8 workers read a load of 23 on 12 threads, 4 read 3–12 — measured 2026-10-22). */
export const BUDGET_FREE = 8;
/**
 * THE OWNER PLAYS (any game — `gamesPlayed`) — the GENTLE mode (the owner, 2026-11-25: «гонять можно даже если запущен enshrouded,
 * просто более щадяще, чем когда он не запущен»): shared runs take at most three tokens on the box in all. The tokens
 * are numbered, so a run started now takes only the first three; one that already holds a higher token keeps it to its
 * end. A TIMING run goes beside the game too (the owner, 2026-11-30: the checks need not wait for the game's end), with
 * ONE worker.
 */
export const BUDGET_OWNER_PLAYS = 3;

/**
 * WHICH GAMES ARE PLAYED on the box, by name — from the argument lines of its processes. Steam starts every game of its
 * library under its own `reaper SteamLaunch AppId=…`, so any game is seen, not the one whose name was written here: the
 * rule knew Enshrouded alone, and a five-worker pass ran beside another game at full load (2026-12-12). The game this
 * repository ships is not the owner's evening — it has a budget of its own (`BUDGET_WITH_GAME`).
 */
export function gamesPlayed(lines) {
  const names = new Set();
  for (const line of lines) {
    if (!/SteamLaunch AppId=\d+|enshrouded/i.test(line) || /TerraformingMars/i.test(line)) {
      continue;
    }
    const dirs = [...line.matchAll(/steamapps\/common\/([^/]+)\//g)].map((m) => m[1]).filter((dir) => !/^(?:Proton|SteamLinuxRuntime)/i.test(dir));
    names.add(dirs.at(-1) ?? (/enshrouded/i.test(line) ? 'Enshrouded' : `Steam AppId ${/AppId=(\d+)/.exec(line)?.[1]}`));
  }
  return [...names];
}

/** The workers a run asked Playwright for (`--workers=N`, `--workers N`, `-j N`): undefined = not said, or not a count. */
export function workersOf(args) {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const m = /^(?:--workers|-j)=(.+)$/.exec(a);
    const v = m ? m[1] : (a === '--workers' || a === '-j') ? args[i + 1] : undefined;
    if (v !== undefined) {
      return /^\d+$/.test(v) ? Number(v) : undefined;
    }
  }
  return undefined;
}

/**
 * `{budget, need}` — or `{refused}`, the sentence the wrapper says before its exit 4 (the run did not happen). An
 * exclusive run takes the whole budget whatever `need` says (the wrapper's own `EXCL`).
 * `envBudget` is `TM_E2E_BUDGET` (NaN / 0 = not set); `storyboard` is `TM_E2E_STORYBOARD=1`.
 */
export function boxShare({exclusive = false, args = [], gameRunning = false, ownerPlays = false, envBudget = 0, storyboard = false}) {
  if (ownerPlays && exclusive) {
    if (storyboard) {
      return {refused: 'a 4K storyboard does not run beside the game; wait for the box'};
    }
    if (workersOf(args) !== 1) {
      return {refused: 'beside the game an EXCLUSIVE run takes one worker: add --workers=1'};
    }
    // EVERY token, not the gentle three: a run from before the game may still hold a higher one, and a timing run
    // stands beside no other run. The load stays gentle, because it is one worker.
    return {budget: BUDGET_FREE, need: 1};
  }
  const budget = ownerPlays ? Math.min(envBudget > 0 ? envBudget : BUDGET_OWNER_PLAYS, BUDGET_OWNER_PLAYS) :
    envBudget > 0 ? envBudget : exclusive || !gameRunning ? BUDGET_FREE : BUDGET_WITH_GAME;
  return {budget, need: Math.min(budget, Math.max(1, workersOf(args) ?? budget))};
}
