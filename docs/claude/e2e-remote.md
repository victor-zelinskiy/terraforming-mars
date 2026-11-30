# E2E on the Steam Machine — `npm run e2e:remote`

Status: **SHIPPED 2026-10-21** (the owner's decision: e2e runs ONLY on the Steam Machine; a laptop run is
never a verdict any more). Wrapper: `scripts/e2e-remote.mjs`. Policy for agents: `.claude/rules/tests.md`
§ «THE E2E RUNS ON THE STEAM MACHINE».

## 1. Why

The laptop carries several Claude sessions, builds, `webpack --watch`es and unit suites at once — it is
ALWAYS under load, and every 4K e2e timing taken there is a verdict about the load, not the product
(PL-149 was SwiftShader; «holds hitting their 8 s ceilings under two workers» was the box). The Steam
Machine (SteamOS, Valve «Fremont»: AMD 6c/12t, 15 GB, Radeon Navi 33, wired Ethernet, 1.8 TB free) is the
owner's PRODUCTION console on the same LAN, idle while nobody plays (load 0.03), and renders through the
AMD/RADV Vulkan stack the shipped SteamOS build runs on.

So the WHOLE run moves there — the Playwright runner, the per-worker game servers and the browsers all on
one host over its own loopback. The laptop only syncs a build in and pulls the results out; nothing of the
run crosses the network, so the network cannot slow it.

Measured on day one (same build, `--workers=1`, GPU on both): `aaa-driver-canary` 11.2 s on the Steam
Machine against ~19 s on the laptop; `console-classic-gmo-contract` (8 tests, fhd + tv4k, the transfer
witness) 8/8 in 2.2 min there (13–20 s per test, load 0.09) against 2.7 and 3.8 min on the laptop in
two runs (18–46 s per test) — the laptop's number moves with whatever else is running, which is the
whole point. End to end, from the command to the results on the laptop's disk: **144 s through the
wrapper** (≈12 s of it the wrapper's own — the ssh handshakes, a 0.4 s delta sync, the pull of twelve
4K frames) against **231 s** for the bare `npx playwright test` on the laptop.

## 2. Usage

```bash
npm run e2e:remote -- <task> tests/e2e/<spec>.spec.ts [playwright args…]
#   <task>  = your task's name (the same you gave `npm run e2e:snapshot`)
#   default --workers=2; a 4K timing / storyboard claim stays --workers=1
#   every TM_E2E_* env flag is forwarded (TM_E2E_GPU defaults to 1 — the point of the box)
```

What it does, in order:

1. **preflight** — the host answers over ssh; no `~/tm-e2e/DO_NOT_DISTURB`; the game is not running
   there; (another run in progress is only a notice — the lock below serializes).
2. **sync** — a MANIFEST diff (size + mtime, computed by `python3` on the host from the laptop's list;
   ~450 ms for 13 400 files), then a tar of only what changed, to TWO destinations: the shared mirror
   `~/tm-e2e/repo/` gets `src/` (the specs import from it, and the STALE check reads its mtimes),
   `tests/`, `assets/`, the package files and `playwright.config.ts` — one tree for every session of
   this clone; **the task's own `~/tm-e2e/builds/<task>/build/`** gets the BUILD — `.e2e-<task>/build`
   when that snapshot exists, else the shared `build/` — minus `build/tests` and the source maps
   (190 MB nobody opens in a run). Extraneous files under those roots are deleted. `node_modules` is
   never touched; it is re-installed inside the container only when `package-lock.json`'s hash changed.
3. **run** — holding as many **WORKER TOKENS** as it runs workers, out of a **BUDGET of 8 — 6 while the game runs on the box** (the owner, 2026-11-07; `--exclusive` always takes all 8; 3 of a shared run while the owner plays Enshrouded)
   (`~/tm-e2e/slots/<i>`, one `flock` each; `TM_E2E_BUDGET` overrides; 2026-10-25): three default runs
   of two workers go SIDE BY SIDE, a one-worker storyboard costs one token, and a run that cannot get its
   tokens waits (all-or-nothing, never sitting on a partial grab; up to 30 min, and says so).
   **`--exclusive`** takes EVERY token, in index order, holding the ones it has while it waits — for a
   timing / storyboard claim, whose numbers a neighbour's run would contaminate (the owner's call
   2026-10-21: one run at a time was too strict for a dedicated box; one run at a time for a TIMING is
   the whole point of it). The run goes inside the `e2e` distrobox:
   `TM_E2E_GPU=1 TM_E2E_HOST=steam-machine TM_E2E_SLOT=<tokens i,j of 6 | exclusive> TM_E2E_HEAD=<laptop HEAD>
   TM_E2E_ROOT=../builds/<task> npx playwright test <args>` with the task's own `test-results/` and
   `playwright-report/` (`TM_E2E_OUTPUT_DIR` / `TM_E2E_REPORT_DIR`, read by `playwright.config.ts`),
   output streamed to your terminal. The serve root `~/tm-e2e/builds/<task>/` carries `assets`, `tests`
   and `node_modules` as links to the mirror — the laptop's `e2e:snapshot` layout, mirrored. Before the
   tokens are released the results are packed into `results.tar` there.
4. **results** — that archive into `.e2e-remote/<task>/` (`test-results/`, `playwright-report/`,
   `.last-exit`), the run's new `screenshots/**` files into the laptop's `screenshots/` (the same paths
   a local run writes). The `build` annotation of every test reads
   `build <sha> (<time>) from ../builds/<task> · HEAD <sha> · host steam-machine (tokens 0,1 of 6 | exclusive)`
   — a timing read beside a neighbour's run says so.

**Exit codes.** 0 / 1 are Playwright's own. **2 / 3 / 4 mean the run did NOT happen**: 2 = the host is
unreachable, no mirror, no build, a sync failure, or Playwright never started; 3 = not its tokens (or, for
`--exclusive`, not the whole box) in 30 min; 4 = the owner set `DO_NOT_DISTURB`, or an `--exclusive` run asked
for more than it may take beside Enshrouded (below: the wrapper says what to change). On any of them an agent
STOPS and ASKS the owner (but for that last one, which it fixes itself) — never a silent fallback to a laptop run.

**A running game is NOT a refusal** (the owner, 2026-10-23: «можно гонять e2e на steam machine даже когда
игра запущена»). The preflight still detects it and the run goes beside it with one log line; it shares
the GPU with the game, so a TIMING taken then (an `--exclusive` run warns) must say so beside its numbers.
`TM_E2E_BESIDE_GAME` (the old per-case override of the refusal) is gone with the refusal.

**While the owner plays (Enshrouded) the box is used GENTLY, and everything may run** (the owner, 2026-11-25:
«гонять можно даже если запущен enshrouded, просто более щадяще, чем когда он не запущен»; 2026-11-30: the checks
need not wait for the game's end, the timing ones included). The rule and its numbers are one function,
`scripts/e2e-box-budget.mjs` § `boxShare` (`tests/scripts/e2eBoxBudget.spec.ts`):
- a shared run: at most THREE worker tokens on the box in all;
- an `--exclusive` (timing) run: exactly ONE worker, and EVERY token — all 8, never the gentle three: a run from
  before the game may still hold a higher token, and a timing run stands beside no other run;
- still refused beside the game (exit 4): an exclusive run with more workers or with a count the wrapper cannot
  read, and a 4K storyboard (`TM_E2E_STORYBOARD=1`).

A timing result taken beside the game says for how many minutes the game was seen. Green counts; a red one is run
again, without the game if possible, before it is called a defect; no number of it is quoted. (Two things to judge
by the spec: sharing the GPU makes an UPPER limit harder to meet, but says nothing certain of an order or a ratio.)

Product edits still need a fresh build (`npm run build` + `npm run e2e:snapshot <task>`) before the run:
the sync mirrors what is on disk. Spec edits sync by themselves (`tests/` is in the mirror).

**The laptop runs no Playwright browser — enforced in code.** `playwright.config.ts` throws outside CI
unless `TM_E2E_HOST` is set (the wrapper sets it on the Steam Machine) or the invocation is `--list`
(no browser). `TM_E2E_LAPTOP_OVERRIDE=1` is the owner's explicit, per-case permission (a display-bound
`--ui` / `--headed` debug session they asked for) — an agent never sets it on its own.

## 3. What stands on the Steam Machine (the one-time setup, 2026-10-21)

Everything lives in `deck`'s home — SteamOS's root is read-only and its packages are wiped by OS updates,
so nothing here needs `sudo` on the host and nothing is lost to an update:

| Piece | Where | Notes |
| --- | --- | --- |
| sshd | `systemctl enable --now sshd` (the owner, once) | key-only login for the laptop's `~/.ssh/id_ed25519_steammachine` (no passphrase — agents are non-interactive); alias `steam-machine` in the laptop's `~/.ssh/config` |
| Node 24.20.0 | `~/tm-e2e/node` → `node-24/` (symlink; `node-22/` kept beside it) | the official linux-x64 tarball, the version `package.json` `engines` demands and CI / the laptop's fnm run. ⚠ The box ran Node 22 / npm 10 for its first day and npm 10 refused a lock npm 11 had written («Missing: webpack@5.112.0 from lock file» — npm 11 prunes the nested `webpack` a types-only peer wants, npm 10 demands it): the box's npm MUST match the laptop's major, or every bump flips the lock |
| Ubuntu 24.04 container | `distrobox create --name e2e --image docker.io/library/ubuntu:24.04` | the only place Playwright's Chromium has its libraries (`install-deps` is Debian-only); `/dev/dri` is mounted by distrobox, `mesa-vulkan-drivers` inside gives RADV; `build-essential python3` for native modules |
| the mirror | `~/tm-e2e/repo/` | `assets/` + the package files + its own `node_modules` (`ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci`, stamped `node_modules/.tm-lock-sha`) — the only things SHARED by every task |
| the tasks | `~/tm-e2e/builds/<task>/` | per task, the run's cwd: `src/`, `tests/`, `package*.json`, `tsconfig.json`, `playwright.config.ts` (synced copies), `build/` (synced), `assets` + `node_modules` → links to the mirror, `test-results/`, `playwright-report/`, `screenshots/`, `.run-start`, `.last-exit`, `results.tar` (transient); a task idle for 14 days is pruned by the next run. Sources are per task because Playwright re-reads the harness whenever it restarts a worker (after every failure) — a neighbour's sync into a shared `tests/` once turned a running baseline red in minutes |
| browsers | `~/.cache/ms-playwright/` | `npx playwright install chromium --with-deps` inside the container ONCE at setup (the `--with-deps` apt step needs a terminal for sudo); the wrapper's install branch runs `npx playwright install chromium` without it — the Chromium that matches the installed Playwright (1.64 → 156, the engine Electron 45 ships) |
| per-run files | `~/tm-e2e/slots/<i>` (the worker-token locks, budget 6), `~/tm-e2e/runs/<task>-<id>.{outer,inner}.sh` (removed on exit) | written by the wrapper |

Re-provisioning from scratch = the table top to bottom; the wrapper's `npm ci` branch rebuilds
`node_modules` + browsers by itself whenever the lock hash differs.

Owner-side: the Steam Machine's Gaming Mode **idle sleep must be «Never»** (Settings → Power — the
measured default was 1 h, `IdleSuspendACSeconds 3600`), because `systemd-inhibit` over ssh answers
«Interactive authentication required» (polkit) — the wrapper tries it and goes on without; and its IP
(`192.168.50.182`) is pinned in the router's DHCP manual assignment (done 2026-10-21).

## 4. The GPU road on Linux (`playwright.config.ts` `GPU_ARGS`)

Measured inside the container (`chrome://gpu` + a 300-layer rAF scene), 2026-10-21:

| flag set | GPU crashes | raster | compositing | WebGL |
| --- | --- | --- | --- | --- |
| none | 0 | software | software | SwiftShader |
| `--use-angle=vulkan --enable-features=DefaultANGLEVulkan` + raster flags | **0** | **hardware** | **hardware** | **ANGLE (AMD, Vulkan … RADV NAVI33)**, 61 fps |
| the product's full recipe (`Vulkan,DefaultANGLEVulkan,VulkanFromANGLE`) | 3 per launch | hardware | hardware | lost («no webgl») |
| the full recipe + `--disable-vulkan-surface` | 0 | hardware | software | hardware |

So the Linux branch is the SECOND row — ANGLE over Vulkan with GL compositing, not the Vulkan compositor
the shipped Electron uses: headless has no surface for it and the GPU process dies three times per launch.
`DefaultANGLEVulkan` is the load-bearing feature (without it ANGLE tries native EGL and falls back to
SwiftShader — `electron/perf.ts` says the same of the product). Only the `chromium` channel (the new
headless) can go through the GPU; the headless shell cannot open `chrome://gpu` at all.

## 4a. Reading the box's DIAGNOSTICS (not an e2e run)

What the game on the box recorded — its report packages, the main process's and the game server's logs, the field log,
console exports, hang traces — is pulled to the laptop with ONE command, never by hand-written `scp`:

```bash
npm run diag -- box pull --since 24h      # → .diagnostics/box/<stamp>/, with a digest
npm run diag -- issues --env box          # what the box sent to Sentry
```

Contract and the file map: `docs/claude/diagnostics.md` § 8; triage: the skill `diagnose-report`.

## 5. Gotchas paid for on day one

- **A full suite's results are tens of GB — the traces stay on the box** (2026-10-22, the first full baseline:
  20 GB = 6.8 GB of `trace.zip` (`on-first-retry`, 100–300 MB each at 4K) + 5.9 GB of their copies inside the
  HTML report + 6.8 GB of the specs' own 4K frames). The archive excludes `*.zip` and `playwright-report/data`
  unless `TM_E2E_PULL_TRACES=1`; the pull STREAMS into a temp file (an in-memory pull over its 4 GB buffer
  failed silently and the wrapper then reported «Playwright never started» about a finished run); a failed fetch
  is named with the box path (`~/tm-e2e/builds/<task>/test-results/`) and keeps the run's own exit code. To read
  a red without pulling: `ssh steam-machine 'sed -n "/# Error details/,/# Page snapshot/p"
  ~/tm-e2e/builds/<task>/test-results/<test-dir>/error-context.md'` — the error is there while the run is still
  going.
- **Every run is TWO PASSES since 2026-10-30** (`playwright.config.ts` § THE TWO CLASSES ARE TWO PROJECTS): the wrapper runs the `chromium` project (functional) at the run's workers, then the `chromium-timing` project (`TIMING_SPECS`, capped at one worker by the config) ALONE — results in `test-results/` and `test-results/timing/`, reports in `playwright-report/` and `playwright-report/timing/`, `.last-exit` = the first non-zero pass. `--project=…` or `--list` = one pass, as asked.
- **Whole-suite runs: `--workers=4`** for the functional list (4 tokens — one default run of two still fits
  beside it; 4 workers measured clean, 8 = load 23 / 12 threads, CPU 98 %), the timing list as its own run
  (`--exclusive --workers=2`, reds re-judged at 1). The budget of 6 sits between those two measurements and
  is not itself measured yet — lower `TM_E2E_BUDGET` if a 4 + 2 load reads past the knee.

- **Windows' built-in `ssh.exe` uploads a file-backed stdin at ~2 MB/s; Git's MSYS `ssh` at 42–64 MB/s**
  (40 MB: 18–22 s against 0.6–0.9 s). The wrapper prefers `C:\Program Files\Git\usr\bin\ssh.exe` (or the
  one beside `git --exec-path`) and falls back to the built-in. Both read the same `~/.ssh/config` and
  `known_hosts`.
- **A tar→ssh PIPE from Node died with `write EOF` mid-stream** (Win32-OpenSSH); a tar written to a temp
  file and handed to ssh as a FILE DESCRIPTOR delivers every byte. Two cwds (the repo, the build root) go
  into one archive with `tar -r`.
- **`pgrep -f <pattern>` matches the shell carrying the ssh command line itself** — the preflight's
  «is the game running» read true on an idle box. Use `'[T]erraformingMars.AppImage'`.
- **`systemd-inhibit` over ssh is refused by polkit** (no seat session) — best-effort only; the owner's
  «Never» is the real guarantee.
- **The remote mirror is not a git checkout** — `consoleTest.ts` takes `TM_E2E_HEAD` from the env for the
  annotation and names the host from `TM_E2E_HOST`.
- Each ssh round trip costs ~0.5–0.9 s on this LAN (key exchange); the wrapper spends five per run
  (preflight · manifest · sync · run · results). Never add a per-file round trip.
- **The run scripts are written BEFORE the lock is taken, so they are per-run files** (`~/tm-e2e/runs/`):
  with one fixed `inner.sh` a queued second session overwrote the running first session's script
  (bash reads a script while executing it) — seen on day one, the hour two sessions first met there.
- **The BUILD is per task, and the results are packed UNDER the lock** — the same hour: with one shared
  `~/tm-e2e/repo/build` the mirror held whichever build synced last, and a GMO run served a neighbour's
  STALE `t04` snapshot (four tv4k reds that were not the product's); and the neighbour's next run, taking
  the lock the moment it was released, wiped `test-results/` before its owner pulled it. The sync is
  therefore outside the lock by design (fast, per task, never touching another task's build), the run
  and the packing of `results.tar` inside it.
- **The box SLEEPS after 1 h idle until the owner sets «Never»**, and its NIC has Wake-on-LAN disabled
  (`/sys/class/net/enp5s0/device/power/wakeup` = `disabled`), so a magic packet cannot wake it: an
  `ssh: connect … timed out` in the preflight is «ask the owner», not something the wrapper can fix.
- **`package.json` / `package-lock.json` are re-sent on every run and the lock's hash ignores the root
  `version`**: the pre-commit `bump-version` hook rewrites the version on every commit of every session,
  so hashed raw the lock «changed» several times an hour — and each change would have been a 2-minute
  `npm ci` for nothing. The hash is over the lock with the root `version` (top level and `packages[""]`)
  dropped; the 0.4 MB re-send is noise. A real dependency change (the Electron 45 bump) triggers ONE
  `npm ci` on the next run — Electron's binary is never downloaded there (`ELECTRON_SKIP_BINARY_DOWNLOAD=1`;
  the e2e runs the web build), so an Electron bump costs the install and nothing else.
- **A failed `npm ci` does not block the box.** The sync mirrors the laptop's WORKING TREE, so a neighbour's
  half-done dependency bump (`package.json` ahead of its lock — «Missing: webpack@5.112.0 from lock file»,
  2026-10-21) reaches the Steam Machine before it is consistent. The run then goes on with the PREVIOUS
  install, says so loudly, leaves the stamp unchanged and retries next run; the bump's author runs
  `npm install` on the laptop. And the run's markers (`.run-start`, `.last-exit`) are reset BEFORE the
  install block — a failed install once reported exit 0 with the previous run's screenshots.
- Sessions run side by side on the worker budget; a timing / storyboard claim is `--exclusive` and
  waits for the box to empty — its annotation then reads `exclusive`, a shared run's `tokens i,j of 6`.
  Move `TM_E2E_BUDGET` only on measurement (the speed-up plan's phase 0: the worker-scaling curve).
- **A TOKEN MUST NEVER REACH THE RUN'S PROCESS TREE** (2026-10-24 → 25: token 0 held for a day by a
  container's `conmon`). The outer shell held its slot fds open while `distrobox enter` STARTED the stopped
  container; conmon inherited the fd and lives as long as the container — a lock with no run behind it.
  Every shared run fitted into the one slot left and every `--exclusive` run exited 3. Three guards now:
  the container is started (`podman start`) before any token is taken, the run is launched from a subshell
  that closes every token fd (the outer shell alone holds them), and a token locked only by processes that
  are not a run (no `runs/*.sh`, no Playwright) is HEALED — a fresh file moved over it, the leaked
  descriptor keeping the old inode, nobody killed («token N was held by a LEAKED descriptor…» in the log).
- **A run whose lock changed goes EXCLUSIVE by itself.** `npm ci` rebuilds the SHARED mirror's
  `node_modules` — the one every task links — so an install beside a neighbour's run would cut that run's
  workers off their modules mid-flight. The outer script compares the lock stamp BEFORE taking a token and,
  on a mismatch, takes all of them («the lock changed — the install needs the whole box»), installs, then
  runs; its annotation reads `exclusive`. A neighbour who sees the wait simply waits — the install is a
  few minutes, once per dependency change.
