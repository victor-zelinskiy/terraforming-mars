# FREEZE ZERO — the program

> The answer to `docs/claude/prompts/freeze-zero.md` (the owner's and the management's decision, 2026-11-14: **the class
> «the console froze» is fixed at the root, not netted**). Written by the architect session; kept current milestone by
> milestone. **§0 is the hand-over — read it first when a session picks this work up.**
>
> Neighbours: the diagnostics contract `docs/claude/diagnostics.md` · the kernel `../architecture-v2/KERNEL.md` · the
> architecture plan `../architecture-v2/PLAN.md` (its §0 lists the redesigns this program finishes, its §6 the nets
> this program retires) · the nets' own contracts `../liveness-arbiter.md`, `../wait-graph.md`,
> `../wait-graph-inventory.md`.

## 0. Where the work stands (the hand-over)

**THE FRESH LOOK — 2026-11-28. The program is the fresh-look session's; the session that ran stages 1 – 6 is CI's
support.** The goal does not change (the owner): the product reliable like a Swiss watch in every corner case — no
freeze, no visual defect (a motion that does not play, a token that does not land, a flow that goes the wrong way), the
warning lines at zero because the flow accounts for every case (never because a check was weakened), so that the field
sends no tickets. The hand-over asked for one thing first: **re-measure what the journal claims, on today's head, and
say where a metric measured the wrong thing.** That was done on day one — the pin is `74910b95e2` (the branch
`fz/pin-1128`) — and its evidence is a file of its own: **`AUDIT-2026-11-28.md`** beside this one (thirty read-only
auditors, then one independent verifier per finding told to refute it: 239 findings — 67 confirmed as worded, 148 in a
narrower form, 1 refuted; every finding with its evidence at the pin and the command that re-checks it). What follows is
that audit read against the stages.

**THE VERDICT.** The architecture of stages 1 – 5 is real — the function that names one owner, the kernel with nothing
waiting outside a scope, the engine fuzz at zero — and the audit confirms it line by line. But **no stage's exit number
holds on today's head**, the instruments under-count in ways that are now proven, and **three classes of defect have no
owner at all**: a story that was promised and not told, a flow that went where its contract does not send it, and a
screen that takes the pad and cannot be answered. The last one is not hypothetical: CI's browser game 632 on
`983c3b60d0` stood on «Парламент · A Выполняется…» for four generations — no net spoke, the test passed, the gate
booked «1 capped», nothing was filed (audit A1).

| Stage (§8) | What HOLDS on the pin | What does NOT (the number) | Re-measure |
| --- | --- | --- | --- |
| 1 · the nets fall silent | the 24 cells at 0 defect records on `ab6ad53eba` are real (18 on CI, 6 on the box) | not held since: 0 of 24 cells on the pin, `cpu6` / `net1500` never re-run, 26 tables (632, not 606) never perturbed; «the blind list shrinks only» — it went 6 → 13 rows and two are a real browser's defects (#199, #161); the exit cells carried 361 planned records; the frame witness reads a page blocked by its OWN script as «starved», the arbiter is not suspend-aware (A16) | the 24 cells on `fz/pin-1128`, one at a time (queued behind the Autopilot) |
| 2 · one owner per question | the function is total (its three specs pass on the pin), the nine prompt surfaces mount by it; pad-MISS 0 on #111's whole pass | «impossible by construction → nets retired»: a question stood unserved 10 s and the page was rebuilt in browser games 621 and 630 while the law read MISS 0 — and again on the pin's code (the box's game 3014); «derived from ONE function» holds for the nine prompt surfaces only — the workspace owners (the hand, the colonies, the Parliament, the standard projects, the Hydronetwork, the awards, the board) open by the task's kind, the bar's order and the finale are its own; half of all looks are «held as said» and unjudged; #111's cure re-named the rung (A2, A17) | every whole pass below, by the page's own rebuild count |
| 3 · every wait bounded and owned | `kernelCoverage` = 0 literally; the eight guards green; no ceiling constant was raised | «the wait graph sees 100 % of waits» has no denominator; six guards of eight detect by NAME; two unbounded waits behind an import alias (`colonyController.ts:2222`, `:2324`); ≈ 6 polled waits end on a wall clock with no line; a timer-fired `guarantee` leaves no trace; the flag class froze CI 35 s one commit before the pin (A18) | static — a guard with a denominator (stage M) |
| 4 · the state space walked | the denominators of the machines, the 274-flow universe, the seven by-name submit-fault tests | 45 of 66 moves and 268 of 274 flows walked at most; 27 rows open under the owner's bar, not six; `kernel-walked --gate` runs nowhere and exits 3 over CI's own corpus; the Parliament's frame left its protocol twice on 2026-11-28 (`verdict → configure`), filed info (A3, A19) | per pass, by CI (stage M) |
| 5 · the server as an equal | the baseline empty; every finding closed with a seed and a card spec; four green nightlies | the nightly is 0.22 – 0.32 M steps, not «N million»; no batch route, no creator defaults (random M & A, the shuffled map), no campaign, no production bot scheduler; reload judges ≈ 21 % of the answers; no shrinker (A20) | the nightly's own report, with a volume floor |
| 6 · whole games and time | one clean hundred — run 45471563686 on `b724622738`, 131 commits behind, 5 – 15 games a board; input types 20 / 20 per pass; the cards' denominator | never «per map set»; 9 of the last 10 Autopilot runs red, the green one the fifth replay of one range, every FRESH range names new classes; the zero bar is run by nothing — 0 of 10 world-passes pass it; «rebuilds 0» is a field the browser never writes; «672 / 672» and «ledger debt 0» are unions over two weeks (one CI pass: cards 62 %, flows 244 / 274, moves 35 / 66); the twelfth board never dealt in a browser; the pilot types on a keyboard into a 1280×720 handheld page at motion ×0.5; no 8-hour soak ever (the longest 2.5 h), «flat» by eye (A5 – A13, A21) | the box: a hundred fresh games on the pin (`fp-count2`, 3001 – 3100); CI: Autopilot 46154080374 (633 – 680) |
| 7 · nets retire · the gate · the field | not started, as said; no Sentry flood at today's rate (≈ 35 defect events per 100 h) | the release ships on every push, gated by nothing; acting nets fire 0.081 per 1 000 presses in the browser — no pass at zero; A7 never run; nobody reads the field's ledgers (A14, A22) | — |
| — · VISUAL DEFECTS | token ENDS are witnessed in every build; the presentation ledger is a real promise book (seven owners) | a story not told is a NOTE — 78 of 127 diagnostic families with no class, no tier, no event; the product's own «not shown as promised» verdicts (21 print sites) are compiled out of every measured build; cards have no end witness; a token that never started is counted nowhere; a ceiling names the wait, never the story; nothing asks where a flow went, whether a cursor stands, whether the painted equals the applied (A23 – A28) | stages 8 and 9 below |

**WHAT THE AUDIT CHANGES — three decisions.**

1. **The instruments first.** Game 632, the two rebuilt pages printed as «rebuilds 0», a crashed bottle shard reading
   «GATE: pass», a zero measured on a range replayed seven times: each was invisible for a reason of the INSTRUMENT, not
   of the product. No number of stages 1 – 9 is quoted from now on unless the instrument that produced it has a
   denominator and a spec of its own. That is **stage M**, and it goes first.
2. **Three classes get owners.** *The story not told* — **stage 8**. *The flow gone the wrong way, the screen that
   cannot be answered* — **stage 9**. They are stages with exit numbers like the others (§8, «THE STAGES OF THE FRESH
   LOOK»), found by the architecture itself and not by a spec written for one case.
3. **A closure is a law with a replay, or it is not a closure.** Three closures of the last week changed the instrument
   (a rung re-named, a line re-tiered to «planned», a spec edited — A15); a family reopened four times after three
   pointwise cures (#119). From now on a class is closed by: the law, a guard that fails without it, and a replay that
   can be turned red — in the commit, not in its message; a re-tiering closes nothing.

**THE ORDER OF WORK** (each step: red first → the law → the guard → the replay → CI's verdict):

1. **Stage M — the measure is honest** (now): the report's denominators; «stuck» and «rebuilt» read off the page in
   both worlds; a capped game and a door streak are red; the zero bar as CI's verdict of whole games; fresh ranges by a
   committed high-water mark; the excuses carry their evidence (the two falsified blind rows go at once).
2. **The two families handed to the program** — the stranded question (#119 #170 #171 #172 #177, with game 632 and the
   box's game 3014 beside it) as the first class of stage 9's answerability judge and of stage 4's fault law;
   `start-bonus:visible-source` (#161) as the first story of stage 8's book.
3. **Stage 8** — the one book of stories; **stage 9** — the prescriptive protocol and the contract witness.
4. **Stages 1 – 6 back to their numbers on ONE commit**, read by the honest instruments: the matrix, a hundred fresh
   games per board, the soak with a slope.
5. **Stage 7** — nets to observers by evidence, the release candidate's gate (the channel is the owner's decision), the
   field report; then the owner's own games.

**WHERE IT STANDS (2026-11-29, the night after day one) — the entries are in §8, «THE STAGES OF THE FRESH LOOK».**

- *Landed:* the audit (`989447ed8c`) · stage M ① the report's denominator, a whole game judged by its page, the zero
  bar as a step of CI (`7bd171cafc`) · stage M ② the pilots end a game at the freeze itself (`98ce4f8d08`) · stage 9 ①
  «a latch of a press is the submit's» — the family of #119 (`cf9b63f0ed`, its browser spec `b6862ed9a3`) · stage 9 ②
  «a flow record is its frame's · a place is handed over at once · a status with no beat is named» — #212, game 632
  (`e3c1323c2a`) · stage 8's first cured defect, found by a spec that RECORDS what is painted — «the setup has let go
  when the card leaves its lift»: one driver, an end the scene owns (`landingSetupRelease.ts`, this commit).
- *The pin re-measured, as the audit predicted:* a FRESH range on `74910b95e2` (CI's Autopilot 46154080374, games
  633 – 680) — the real browser: 14 defect records, **12 classes new to its baseline, 2 page rebuilds, 2 episodes
  never cured**; the bottle: 5 new classes. The Freeze gate (46154082798) green on the pin, three seeds. The matrix on
  `fz/pin-1128`: the first two cells of twenty-four (`fz0` plain, `fz0` · CPU ×4) at 0 defects over 632 tables each;
  the chain goes on, one cell at a time.
- *After stage 9 ①, on `cf9b63f0ed`:* the whole Playwright E2E **green** (46166045622); CI's Autopilot on the next
  fresh range, 689 – 736 (46166048026) — **the real browser's gate PASSED: 48 of 48 to the final scoring, 0 defects,
  0 rebuilds, 0 capped**; its ZERO bar is red by debt — three records (`workspace-anchor/dropped/parliament/aside`
  planned; `transport/refused-busy/sending`, `workspace/off-protocol/parliament/verdict/configure` info) and four
  classes of line in the log. One fresh range is not convergence: the stage's number is K fresh ranges in a row. The
  bottle's gate is RED by stage M's own new law — the door answered four times under «LB −1 · RB +1 · X Pay» in game
  717: a layout the bottle's pilot has no hands for (the pilot's gap, visible for the first time).
- *The box:* `fp-count2` — games 3001 – 3100 on the pin (58 played by the evening: 55 passed, 3 red — to be read when
  the hundred is whole; it goes four lanes of one, two while the owner plays). The first attempt, `fp-count1`, ran 18
  games with no Russian locale in the box worktree and is void (audit A30).
- *CI's verdict on stage 9 ② (`e3c1323c2a`):* the whole E2E green (46199403202, and again on `371313d2b7`); game 632
  by its number to the final scoring (46199411228); the fresh range 785 – 832 (46199406607) — the real browser 48 of
  48, 0 defects, one-owner MISS 0 and pad «another rung» 0 in both worlds; the bottle's gate red on two new classes
  (#214, #215 — the support's). Three fresh ranges in a row (689 – 832, both worlds, 288 games): none of the family of
  #119 → #212 and #119 #170 #171 #172 #175 #177 #207 closed on it.
- *The box's hundred on the pin, whole (`fp-count2`, games 3001 – 3100, a real browser, the owner's GPU — report
  `tm-fz-p-audit/reports/fp-count2-report.txt`):* **100 of 100 to the final scoring, 0 capped, 0 stuck, 1 rebuild**
  (3038); 9 defect records of 7 classes, every one root-caused below; the one-owner law's 20 MISS and 1 pad «another
  rung» all in ONE game (3011 — B1); the beat law QUIET 0 over 7 271 spans; 6 doors (B8).
- *The box's hundred on the pin (`fp-count2`), read by root* (`tm-fz-p-audit/reports/B1…B8-*` + their attacks): B6
  the INSTRUMENT's — «a bound has one book» (`0f648a43f0`, `4529aba05b`); B1 · B3 · B4 and two of B8's doors the
  one-owner family (a set-aside question with no door back — into the law's cure); B7 a stage-8 defect of the start
  (a merged corporation's draw TELEPORTS into its seat); B5 the latch of #198 (now the program's); B2 a continuation
  past a cut in the card reaction (after B7: the same file); four of B8's six doors the PILOT's (its hands — below).
- *Landed 2026-11-29, each red-first, attacked, and green on the whole E2E before the next:* stage 8 slice 1a — the
  story book + #161 (`ac141267de`); B7 — a merged corporation's draw is one flight (`fe7e1b64a8`); #198 · #215 — the
  board's glide has an owner, a look aside opens no wait cycle (`fc58f5d2cf`); the bottle's dialog stand-in and a
  LAYOUT_BLIND row with the browser's evidence (`a2fb2b2a0b`, `ddaf9cb05c`); «Фора» folded while its gain is owed —
  the cover proof over the OWED life (§8, the box's 5122). CI's Autopilot on `fc58f5d2cf` (46248849748, 156000 +): the
  browser 48 of 48, 0 defects — the sixth fresh range in a row.
- *Landed later the same day:* THE ONE-OWNER LAW (#110 #111 — L1 – L4, built in its own tree, three skeptics, rebased
  from `3c1c301418`), #218 · #219 (the return takes the screen back whole; an ending takes its own frame) and #186 (a
  step lives for its question, and a question its host serves is the host's) — §8. The branch's whole E2E green but
  #186's spec; the box: 154036, 41 + 12 specs, the colonial ×3, 0 red; the support's 155032 / 155047 clean (#166 · #220
  closed on them). In their own trees, under attack and mend: B2 (a cut reaction run never acts again) and the pilots'
  hands, round 2 (the skeptic moved two of its rows to the PRODUCT: 5114's first focus, 153009's pass).
- *2026-11-30:* the one-owner law's verdict — the whole E2E green (46279736924), MISS 0 · EXTRA 0 in both worlds
  (46279739730) — and #110 #111 #119 #186 #218 #219 closed on it. The hands' round 2 landed (`079fd1fbed`); its
  branch's Autopilot (46285440233) is the FIRST whose browser passes the zero bar — one pass, not yet a series. Landed
  after it, §8: the report that judges every repeat, #200, B2 and 599. The support's: the touchdown guard, the wall and
  ceiling poll worklists (four rows left), the still hold, stage M ③. **The Monkey turned RED** on the second
  standard project of Established Methods (#224 · #225 · #153): neither `83e553104f` nor `029e224419` cured it (CI 12
  and 5 of 16 walks; the box 0 of 36 — no proof here); the root is the off-stage turn rule, cured in §8. The ×16 walk
  on CI is clean (46335219035) — 5 of its walks reached the state, 0 stranded, where 18 of 18 did before. #216 is not
  shown to move its rate.
- *2026-11-30, the stabilization of CI* (the owner: the two sessions split the open issues; the stages after it). Closed,
  each with its evidence and its limits: #116 #153 #181 #200 #216 #224 – #247 (#226 – #232 by the support's
  gates and the law of the input gates: 45 of 120 walks stalled without them, 0 of 120 with them). #248, the last one, is
  cured in §8 (what a payment leaves must still play what it pays for). E2E 46351136676 on `9d430ec2ca`: 1 892 tests,
  0 flaky, 0 failed. Under green tests the RECORDS of the whole runs still held two defects, both cured in §8: the opening
  that came back (that run too) and the Hydronetwork's clock (another run, and the box). *The bar of «stable»:* every
  issue closed, or saying what cannot be reproduced; then TWO whole cycles in a row on ONE pinned commit (Freeze gate,
  engine fuzz, reactive census, whole E2E with no retries and no flake, Monkey with its perturbations — the second with
  the matrix of 24 cells — and Autopilot over fresh games): 0 new defects, MISS / EXTRA 0, the browser's zero bar, the
  blind ledger. Anything red is cured and both cycles start again on a new pin.
- *2026-11-30, 19:50 — THE OWNER: a release only when EVERY stage is at 100 % by its own number of §8*, measured on the
  final code by an instrument that can be wrong in no silent way; first the stages that can be closed now. The order: 5
  and M (tests, tools, CI — no risk to the game) · then 2 · 3 · 4 (the product's code) · then 9 · 8 · and 1 · 6 · 7,
  the numbers of the big runs and the owner's own games. The plan given with it (an estimate): best 20 January, plan
  15 February, worst mid-March. The whole cycles of the «stable» bar are played on the FINAL commit; before them comes
  ONE SEARCH PASS on a pinned commit (the program's gates, then E2E, Autopilot, Monkey): it counts as no cycle, its
  reds are cured on main and it goes on.
- *The owner, the same evening:* the milestone Martian on Arabia Terra (out of reach without Redux) stays as it is, to be
  mended by the adaptation of Pathfinders; and the checks on the box may run while the game is running — the timing ones
  too. The wrapper still refuses those beside the game: the support session changes its rule (an exclusive run of one
  worker, holding every token; no 4K storyboards), and it lands with the rest below. A timing green beside the game
  counts; a red is run again, without the game if it can be, before it is called a defect; no number of such a run is
  quoted, and the minutes of the game are written beside it (both sessions' reading, not the owner's words).
- *The two sessions' split (agreed 2026-11-30):* the support — stage M ⑦ ④ ⑥ ⑧, stage 3's input gates and the rest of
  the poll worklists, the by-kind reads of `supervisorController` and `outcomeController` (`frameServesLiveQuestion`),
  CI and the first look at new findings; the program — stage 5, M ③ ⑨, the rest of stage 2, stage 3's denominator of
  the waits, stage 4. The support's session stopped at about 20:45 and went on from 22:30, on the owner's own word to
  it. *The order both agreed:* `16b4ccc621` (a record file for every attempt — on main, green) → stage 5's commits →
  the pin at that head once its CI is green → the search pass. After the pin's run has started: ⑦ (the e2e gate on
  defect records), ④, the first half of ⑧ (a nightly Autopilot), gate 14 of stage 3 and the wrapper's rule — none of
  them on main yet.
- *Two lines owed:* (1) the box runs of 2026-11-30 that read the records of their tests had fewer record files than
  tests (92 for 104 in one of them — the naming hole `testOutputName` closed): what they say of DEFECTS rests on the
  tests' own annotations, which nothing writes over; «no planned or info record» is said only of the files that were
  left. (2) `console-sitting-pick-collapse-restore` always ends by `workspace-conclusion/level-door/parliament`. The
  door is the conclusion's owner acting, so the record is explained; why this flow always leaves its ending to it is not.
- *2026-12-01, the night of THE SEARCH PASS on `f3ff215547`* (§8, its entry): the whole E2E, the freeze gate and the
  reactive census are clean by their own verdicts; **the engine fuzz is red by a real defect of the server** (#250,
  #251: on a map with no free land the ocean's answer broke off halfway, was kept, and its question came back to be
  answered again), cured with its seed. The opening's measure, which no gate judges, had 62 rows in the E2E: 61 are gone
  on the Steam Machine with these changes, one (`game>none`) is open. Autopilot 46565299549 (games 175000 – 175095) is
  running, and the support's Monkey follows it. *The next pin* holds at least the cured hazard, ⑦'s second name for a
  planted stall, the opening's cures, and the fuzz's judge of a half-applied answer; the two
  sessions write its contents down before it is taken. *Open, each to be designed:* a rollback of an answer that throws
  halfway (`applySeatAnswer`), and the looks that agree between two frames (`stableRect` and others).
- *Next, in this order:* that bar · the zero bar over a SERIES of fresh ranges · the one-owner queue
  (5214, 5035, the bottle's 761 / 805, B4's links, B8's doors, 5112 / 3002) · `start:reactor-face` out of the bottle's
  blind rows · stage 8's next slices · stage 9's open rows · the matrix of 24 cells, re-run on one commit.

⚠ **For whoever reads an Autopilot run from stage M's first step on** (§8, «STAGE M, STEP 1»): the report job has TWO
verdicts of the real browser. «The browser's games, as a gate» is the hard one — and it now also refuses a capped
game, a door that answered three times under one screen, and a pass that is not whole. «The browser's games against
THE ZERO BAR» is the owner's bar; it is red by the bar's DEBT until the flow pays it, so a red job is read by its
steps: a fix is confirmed by the gate step and by its class leaving the bar's list.

*The open queue:* `gh issue list --repo victor-zelinskiy/terraforming-mars --label ci-finding`. **Who takes what:** the
label `taken:fz-program` — the program's session (the support session leaves the issue alone); `taken:ci-support` — the
support session (a pointwise fix of a CI finding; the program's session takes one over by putting its own label and a
comment). An unlabelled finding is the support session's to triage first. **Trees:** the support session works in
`C:\Projects\Mods\tm-fz-w` (branch `fz-next`); the program's session in `C:\Projects\Mods\tm-fz-p` (branch
`fz-program`), its box passes from `C:\Projects\Mods\tm-fp-box`. **The box** is the program's for whole passes; the
support session takes it pointwise only (≤ 3 workers, after `ps` shows no other run), snapshots prefixed by session
(`fp-…` the program's, `fz-…` the support's). ⚠ A box worktree needs the three generated directories the build writes
into the SOURCE tree — `build/`, `src/genfiles/`, `assets/locales/` — or the page boots in English and the pass is void.

*The hand-over of 2026-11-28 as the previous session wrote it* (what it claimed, kept for the record — the table above
is its re-reading): stage 1 exit reached 2026-11-20 (`ab6ad53eba`) · stage 2 exit reached 2026-11-23, the owner law
gated on every pass · stage 3 the three guards at zero · stage 4 the ledger read row by row 2026-11-25 (24 → 6) ·
stage 5 the engine fuzz and reload equivalence stand · stage 6 the coverage axes at 100 % (the autopilot's ledger debt
0, input types 20 / 20 in the browser, cards 672 / 672) · stage 7 not started · visual defects owned by no stage.

*Phase one's milestones (2026-11-14 / 15), kept for the record:*

| # | Milestone | State |
| --- | --- | --- |
| P0 | the plan, the worktree, the reading | **done 2026-11-14** |
| A1 | SEE · the CAUSE inside the event: line shapes, the cause class, tiers, the evidence snapshot, the cure's delta | **done 2026-11-14** — `common/diagnostics/{shapes,cause}.ts` (every stall / integrity line has a shape: 119 print sites, guard `diagnosticsShapes.spec`), the arbiter names its holder (`supervisor/stallEvidence.ts`), a defect carries what stood (taken BEFORE an acting net acts), an episode says its outcome (`healed · unhealed · reload · quit`), who cured it and what changed; one incident is one record (a net's echo, what spoke inside an episode, the three detectors of a stranded question) |
| A2 | SEE · signal apart from noise: the policy by tier, budgets per class, the session's ledger | **done 2026-11-14** — `planned` / `info` are counted, never sent (a ceiling wait declares `planned` with its reason); the budget is per cause class, the family budget is gone; `hub/sessionLedger.ts` counts every record whatever was sent |
| A3 | SEE · «are freezes fewer?»: the session summary (the denominator), `npm run diag -- trend` | **done 2026-11-14** — the run's ledger leaves as one `session` event at the next launch (play time from the page's own minute); `trend` reads them by release |
| A4 | SEE · native stops with evidence: the trace rides the hang event, long frames aggregated per screen | **done 2026-11-14 (the evidence half)** — the renderer's stop is ONE episode of the main journal, sent with its Chromium trace (scrubbed; the box always, a player within a daily budget of files), its class names the last screen; the ledger sums long frames per screen with where the time went (script · forced layout · style + layout · render). *Reducing what the traces name is C·8* |
| A5 | SEE · reproducible from the event: the save of an unhealed stall, event → fixture | **done 2026-11-14** — a DEFECT on a hosting device (an episode and a single finding alike) carries the save's REFERENCE (the game's fingerprint + the save's number: the server keeps every save); `npm run diag -- save` fetches that file from the box. *Event → e2e fixture: see the tools' row* |
| A6 | SEE · the tools (`npm run diag`: classes, open a class, regress, resolve) and the triage skill | **done 2026-11-14** — `classes` · `class <key>` (the cases laid out in reading order + where the class is reproduced in the repo) · `trend` · `save` · `resolve` · `issues --regressed` · `where`; the skill `diagnose-report` § 3 reads a freeze. **Proven on the real collector by the probe (2026-11-14)**: two causes → two issues, one cause twice → one issue of two events, a planned ceiling → none, a finding with its cure line, a stop with its trace, a session event feeding `trend`; the six corrections that check produced are D45 / D46 of `diagnostics.md` (evidence lists in parts, the class's title, the save for any defect, an episode's own tags, folded echoes counted, `resolve` in the checkout's version) |
| A1+ | SEE · THE TRAIL — the presses that led to a defect ride its evidence | **done 2026-11-14 night** — the router notes every press edge and direction of any device with what became of it (`taken` · `dropped` · `absorbed by <gate>`); a defect's evidence prints the last two dozen with their ages (`inputEcho.inputTrailLine` → `evidence.input`). The chairmanship's class was «A, then A 0.9 s later» — bisected by hand, because the event carried a count. `diagnostics.md` § 2.5; `livenessVerbPresses.spec` § the trail |
| A8 | SEE · WHAT THE ARBITER CANNOT SEE BY CONSTRUCTION — named by the page, with what stood | **two observers stand (2026-11-15), in the supervisor's own pass:** ① **a screen that moves and goes nowhere** (`console/livenessOscillation.ts`, pure) — the arbiter's progress is «the picture moved», so a surface that blinks or a frame that opens and folds in a loop is «progress» every second, for ever: no stall, no rung, no last line. Judged look by look: ≥ 6 flips among ≤ 3 pictures in 10 looks under a live question with NO press in between (the player's own hand, a cinematic that passes through its pictures once, a ticking counter, a screen that settled — none is a loop) → `[liveness] oscillating — …; task: …; top: …` with the evidence, once per spell (`liveness/oscillating/<task>/<top>`). ② **a question nobody can answer** (`common/inputs/promptAnswerable.ts`, pure, conservative) — «pick one card» of none, an OR with no branch, a cell with no legal cell and no cancel: served perfectly, no answer, no rebuild helps → `[question] unanswerable — «<task>» (<type>#…): <why>`, once per question (`question/unanswerable/<task>/<type>`), and by the SERVER that asked it (row S·3). Guards: `livenessOscillation.spec` (8), `promptAnswerable.spec` (7), `diagnosticsCause.spec`; the bottle's test 15 (a surface blinking once a second → one defect with its evidence). **THE LOOP IS ENDED BY THE LAST LINE, ASKED DIRECTLY (2026-11-15 / 16, decision F14):** a loop that stands as long again after it was named (`OSCILLATION_LAST_LINE_LOOKS` — twenty untouched looks in all) → `rebuildConsoleSession` «the picture turned in a loop for 20s with no press», once per spell, under the rebuild's own bound. **NEVER THROUGH THE LADDER — the first arming did, and the real page showed why** (`console-stall-cause` on the box): fed to the arbiter as «not progress, not accepting», the loop was a stall whose rungs CHANGED THE PICTURE — the window saw more than three pictures, the loop read as healed, came back, was named again — and every twenty seconds the «stack home» rung took the player's serving surface away, for ever: a livelock of the cure. A loop is not a wait; the ladder releases what waits. A loop is current only while it STILL TURNS (`OSCILLATION_STILL_LOOKS`: a change within the last three looks — a screen that settled is not judged by what it did before; found by the bottle's own control, 15a). The number behind the arming: the observer said nothing over the 606 walks of the box's proof pass and over the bottle's gates on both seeds — each walk ending in an untouched spell (14 s then; **25 s now, in the bottle and on the box, so a walk's last screen is judged over the loop's whole road**). Guards: `livenessOscillation.spec` (10), the bottle's tests 15 (named → as long again → rebuilt once, not one stall line, nothing of the player's released) and 15a (a loop that ends by itself: nothing rebuilt); the real page: `console-stall-cause` «a screen that moves and goes nowhere» (the control seam `__conBlinkSurface()` under `?waitGraphControl=strand`). The question with no answer is closed at its SOURCE — the server never asks it (row S ③, decision F17); the page's line stays as the witness of a server that does |
| S | **THE SERVER'S HALF — a table that asks NOBODY** (the one freeze no page can see: every page is a healthy screen waiting for another seat) | **done 2026-11-15** (audited first: the server had no judge of its own at all). ① **A BOT TURN THAT CANNOT BE TAKEN ENDS HONESTLY** (`AutomaController.abandonTurn` / `drainTurnTail`): MarsBot's turn resolves on a TIMER with nobody at the other end of a request — a throw in it stopped inside the scheduler's catch with the bot active, the pending marker cleared and no seat asked: «WAIT, nobody» for ever, said to a console no one reads; after a restart the loader re-ran the turn, and a second throw made the game unloadable (404 on every request). Now the turn's BODY is contained where every road into a turn passes (the scheduler, the inline call, the loader): the failure is reported with its stack, the journal says it in the turn's own group («не смог завершить ход — остаток хода пропущен»), the card that broke is spent, and the turn ends the way every turn ends; a turn that broke BEFORE its card was revealed is a PASS (a bot that never passes is given the turn for ever); a DEFERRED effect that throws is one effect lost, said, and the rest of the tail runs; the game's own advance is never run twice. ② **THE TABLE'S LIVENESS** (`src/server/liveness/TableLiveness.ts`): «while the game is not over, somebody is asked, or the bot's turn is on its way» — looked at where every page already comes once a second (the poll); a table found dead twice, 5 s apart, is SAID (a server error with what stood, no id of the game or a seat) and, in the action phase, put back on THE LOADER'S ROAD (`Game.resumeActionPhase` — what a restart does for this state, without the restart); one attempt per death. **«On its way» is the pending turn WITH the scheduler's session behind it, for at most 30 s** (`BotTurnScheduler.turnOnItsWay`): the pending MARKER alone is a field of the game — it outlived a due resolve that rejected (an unhandled rejection until now, the session left standing) and a lost timer, and read as «the bot is about to move» for ever; past the bound the loader's road takes the pending turn itself. ③ **A QUESTION NOBODY CAN ANSWER IS NEVER ASKED** (`liveness/UnanswerablePrompt.ts`, 2026-11-16 — decision F17, which revises F15's second half). The engine's own precedent is `SelectSpace`: built with no legal cell it THROWS. The law is extended to every kind of question at the ONE point each of them passes — `Player.setWaitingFor` REFUSES an input unanswerable by construction (`unanswerableInput`: «pick N cards» of fewer, an OR with no live branch, an AND with a dead part, nobody / no party to choose, an amount with `max < min`; an optional question is never judged) — said (`an unanswerable question (refused)`) and thrown, BEFORE anything of the seat is touched. What follows is what already follows an engine error: inside a seat's own request — HTTP 400 with the reason and the seat's question put back under the SAME identity (a retry is not stale); inside MarsBot's turn — the turn's own containment (the effect is skipped, said in the journal, the turn ends). Nothing is picked for the seat and no rule is written — the question simply is not asked. **The number behind it: over the whole server suite (23 064 tests) the refusal fired in NO path of the engine — only in two specs that built such a question by hand.** The wire model's judge (the page's own, `noteUnanswerablePrompt`) still stands where the model is built, for whatever shape the structural read does not know: said once per question, never a throw. Guards: `tests/liveness/TableLiveness.spec.ts` § a question nobody can answer (5), `tests/routes/PlayerInput.spec.ts` (through the real door: 400, the reason, the question standing). ④ **What was swallowed is said**: the scheduler's catch, a save that cannot be loaded (once per game), a PROGRAMMING error inside a pre-collected batch's tail — all through `reportServerError` (the hub → Sentry). Guards: `tests/automa/AutomaTurnContainment.spec.ts` (4 — red with the containment off), `tests/liveness/TableLiveness.spec.ts` (9). *Not built, by decision F15:* a reload of a dead table from its save; an ANSWER invented for a question that has none (the question is refused instead — F17) |
| V | **THE VIEW'S DELIVERY — «asked» is the SERVER's word** (the road between the server and the applied view was outside every judge: the arbiter read «the server asks» off `playerView.waitingFor`, so a view that never ARRIVED left a healthy accepting screen on «the other seat's turn» while the server waited for this player) | **done 2026-11-15** — audited first (the nine scene flags the root parks a view behind; the poll chain; the root's `update()`), then closed in four places. ① **THE POLL CHAIN CANNOT DIE WITH ITS REQUEST** (`gameTransport.waitForUpdate` / `takePollAnswer`): its re-arm was the LAST statement of the answer's handler — a throw above it (a body that is not a model, a refresh that threw, `Notification` missing on the platform — found by the spec) or a request with no terminal event ended the chain for good, in silence. The answer is taken apart from the chain (a throw is said, the chain goes on), and the answer itself is a GUARANTEE of the transport's scope like the next look is — at every moment of a live chain exactly one of the two stands. ② **THE VIEW'S ROAD HAS ONE ENDING FOR A FAILURE — never a native dialog** (`components/viewFailure.ts`): `update()` ended every failure between the fetch and the commit in `alert('Error getting game data')` — a BLOCKING browser dialog no pad reaches, with the page's script (the arbiter, the pulse, the transport) stopped behind it. A fetch that failed (bounded at 15 s now) is one line and the poll re-asks; an apply that THREW is the last line's (`session-rebuild/page/view-apply`, by `view`), and refused by its bound it is the loading curtain's own error state; the scene's end no longer rides the commit (`.finally`). Guard `nativeDialogGuard.spec` — no `alert` / `confirm` / `prompt` of the browser under `src/client` but the mouse-only admin pages, each with why. ③ **A SCENE MAY HOLD THE VIEW ONLY WITHIN A SCENE'S OWN LEGAL LIFE** (`deferredViewRefresh.parkStep`, `VIEW_SCENE_HOLD_MAX_MS` = the hold registry's 35 s ceiling): the overdue refresh «fired anyway» — and its own guard parked it again behind the same flag, for ever; past the debt's bound the view is committed OVER the flags that still hold it, they are named (`deferred-refresh/overruled/<scene>`) and hold the view no longer until seen released. ④ **ASKED IS THE SERVER'S WORD** (`transport/viewDelivery.ts`, `gameTransport.undeliveredQuestionSince`): the poll's own answer — GO, «you are being waited on» — is kept apart from the view; GO while the applied view asks nothing is a DEBT with a holder by one precedence (the fetch on the wire · the scenes · the bot's run) and a bound (45 s); the arbiter judges it like any unserved question (`asked: undelivered`, `holder: view:<who>`) — the ladder, and past it the last line, which is this class's whole cure: a rebuilt page fetches the view by the boot road. Guards: `gameTransportPoll.spec` (8), `viewFailure.spec` (4), `deferredViewRefresh.spec` (+4), `viewDelivery.spec` (6), `stallEvidence.spec`, `nativeDialogGuard.spec`; replays: `classReplays.bottle.ts` (8) a scene flag that never releases → served at the bound, nothing rebuilt · (9) a view whose fetch never comes back → the stall names `view:fetch`, the page is rebuilt once — both red with their fix off |
| A7 | SEE · proven on the box: the control stall and the control stop of an installed release (`TM_DIAG_PROBE=stall`) | open — needs a release that carries A1–A6 (the next push), then § 9.2 of `docs/claude/diagnostics.md` with `TM_DIAG_PROBE=stall` |
| B0+ | PROVE · **THE PROOF PASS ON THE BOX — DONE 2026-11-15** (the same seed `fz0`, all 8 shards, the build with the observers, `TM_E2E_COVERAGE=1`) | **606 walks passed, 36 060 presses: defects 0 · episodes 0 · never cured 0 — against the baseline: 0 NEW · 3 gone · 0 kept** (`.e2e-remote/fzproof-fz0/monkey-report.json`; `monkey-report --gate` exit 0). What is left on record is PLANNED (two board stories that came due under a covered board, two ceilings that say why) and INFO. Neither observer said a word. ⚠ 601 of the 606 walks have a cause file: two lanes under ONE task name share the box's results directory, and a pull of one lane took five files of the other — every walk still passed under the harness's own guards (`livenessGuard` is red on any stall line). The lesson is the lanes' driver's: one task name per concurrent run |
| B0 | FIND · the monkey's BASELINE on the box (before any fix), reported by class | **shards 1–6 of 8 are in (456 walks, 27 360 presses): 3 defect classes, 0 episodes, 0 never cured** (`.e2e-remote/fzbase-all/monkey-report.json` — the «against» of every later pass; the three classes are rows of §4, all fixed with their replays). Shards 7–8 are OWED (shard 7 was cut mid-run on 2026-11-14 when the owner's rule arrived: **no e2e on the box while Enshrouded runs there** — check `ssh steam-machine 'pgrep -afi enshrouded | grep -v pgrep'` before every box run; then the laptop (`TM_E2E_LAPTOP_OVERRIDE=1`) or the owner's CI after the push, and for the monkey — the bottle's). To run them when the box is free — `nohup node C:/Projects/Mods/tm-fz-tools/monkey-lanes.mjs C:/Projects/Mods/tm-fz fzbase1 fzbase-all 0 1 8 TM_E2E_MONKEY=1 TM_E2E_MONKEY_SEED=fz0 TM_E2E_MONKEY_PRESSES=60 TM_E2E_COVERAGE=0 &`). The baseline build is the snapshot `.e2e-fzbase1` (before any fix): the NEXT pass is the same seed on the current build — it must show zero of these three. ⚠ stopping a lane DRIVER kills its wrapper and orphans the run on the box (`pkill -f "tm-e2e/builds/<task>/"` there). The first launch — seed `fz0`, 60 presses, 8 shards in two detached lanes (`C:\Projects\Mods\tm-fz-tools\monkey-lanes.mjs`: a pass is longer than any tool's timeout; it logs to `.e2e-remote/fzbase-all/lane-<n>.log` and accumulates `shard-<s>/`); summed with `node scripts/monkey-report.mjs .e2e-remote/fzbase-all --out <report.json>` — the JSON is the «against» of every later pass |
| B1 | FIND · the kernel's state space as a number: coverage of machines / kinds / `WAITS_ON` / blocks / frame phases | **the instrument: done 2026-11-14** — `kernel/flowCoverage.ts` (the trace as keys), `console/flowCoverageProbe.ts` (`__conCoverage()`: the keys + what the machines can do + every frame), `scripts/flow-universe.mjs` (280 declared flows), the harness files it per test, `monkey-report` prints «N % walked» and what was never reached. **The first measured numbers** (5 walks × 60 presses, 2026-11-14): 47 of 280 declared flows opened (16.8 % — chain 3 / 3 · scene 16 / 115 · step 1 / 48 · story 0 / 9 · surface 27 / 105), 7 of 13 workspace frames, machine moves: `submit` 2 / 8 · `frame` 5 / 52 · `claim` 3 / 242 · `announce` 2 / 6 — the walk is SHALLOW, and that is the number B2 exists to raise. *Open:* admission blocks and `WAITS_ON` pairs as keys; the whole-suite pass |
| B2 | FIND · the monkey as an instrument: coverage-guided corpus, timing perturbation, the class report, finding → spec | **THE MONKEY IN THE BOTTLE: done 2026-11-14** — `tests/client/bottle/monkey.bottle.ts` (`TM_BOTTLE_MONKEY=1`, opt-in): the box monkey's walk — the same fixtures, the same seed → the same keys and pauses (one generator, number for number), the other seats moving at the same presses — in the bottle: ~8 s a table, all 606 in ~40 min on the laptop in two shards, NO BOX, deterministic. It files `cause-classes/*.json` in the box monkey's own format, so `scripts/monkey-report.mjs .e2e-remote/bottle-monkey --against <the box's report>` sums and compares it. A class only the bottle names is a CANDIDATE (it has no layout): confirmed on the box with the same seed, or added to `LAYOUT_BLIND`. **THE FIRST FULL PASS (2026-11-14, seed `fz0`, 606 walks, 36 360 presses, 33 min):** the three baseline classes gone; 16 candidate classes, triaged: `ma-price:price-end` (116 tables), `played-hero:reward-place`, `admission:host:card-arrival` are waits for a measured end → `LAYOUT_BLIND`; six tables whose candidates were NOT geometric by name (a start strand, three arbiter stalls with their watchdog expirations, a gate's overdue presentation, a starved feed) were walked by the box monkey's spec in a REAL browser on the laptop — five are clean there (the bottle's holds behind unmeasurable flights), **one class is real** (§4: the scale-step rating's story). The lesson is a row of the blind list's own header: a class is called blind only after a real browser said «not there». **THE RELOAD** (`TM_BOTTLE_MONKEY_RELOAD=<n>`: the page reloaded on average once in n presses, its own seeded stream — the restore road walked on every table) and **THE GUIDED MODE** (`TM_BOTTLE_MONKEY_MODE=guided`: most presses are verbs the command bar offers, `bottle.offered()`) joined on 2026-11-14 evening, and the bottle's walks carry COVERAGE (`coverage=1` → the same `coverage` field the box's harvest files). **Measured on 65 tables × 60 presses: plain 107 / 280 flows (38.2 %), guided 104 / 280 (37.1 %) — guidance does NOT deepen a walk in the bottle.** What bounds the depth there is the layout: a card's flight never lands, the admission block behind it runs to its bound, and the flow's next step comes a ceiling later — a walk spends its presses in front of holds. **A SYNTHETIC LAYOUT was tried the same evening** (`TM_BOTTLE_MONKEY_LAYOUT=synthetic` / `BottleOptions.layout`: every displayed element gets a non-empty, deterministic, scattered rect — `bottleDom.ts`): on the same 65 tables **106 / 280 (37.9 %) — no gain either**, the flights' blind classes went (`played-hero:target`, the arrivals' block) and the layout's OWN artifacts came (`scene-transition/hold-bound/board-fit` on 64 tables — a fit that never settles on scattered rects; a start strand). It stays an opt-in instrument, OFF by default. **The measured conclusion:** in the bottle neither the picker nor the layout bounds the depth of a 60-press walk — the walk does; what grows the walked space is MORE WALKS (seeds × tables — 33 min a pass, free) and their UNION (the reload pass and the first pass are two different unions), and the classes come from there. **THE RELOAD PASS (606 walks, 2 421 reloads at random presses): 0 new classes, 2 walks ended unserved — both the bottle's own blind incidents — and no harness error:** on every table the page that comes back serves the question it left; the corpus (keep the walks that reach new coverage, mutate them), the perturbed box passes, `TM_E2E_MONKEY_REBUILD` |
| B3 | FIND · THE CONSOLE IN A BOTTLE: the real shell + the real server in one process on a manual clock (the base of B4 / B5) | **the spike: done 2026-11-14 — it is buildable, and it runs** (`tests/client/bottle/`, `npm run test:bottle`, 12 tests, ~1 min): the REAL `App.vue` → `ConsoleShell` (nothing stubbed) against the REAL server's router in one process, on ONE clock (the kernel, GSAP, `Date`, the frames, the server's timers); a seeded walk replays identically; a fast-check search over {press, clock, another seat, reload} finds a planted defect and shrinks it to 3 commands. *Measured limits:* tens of presses per second, not thousands (96 % of the wall is jsdom's selector engine); no layout (a rect, a paint, a CSS end) — that stays the box monkey's. *It already paid:* two product defects found and fixed (a Vue error of a Vapor component was LOST — the handler threw; the reactivity witness went blind after the first game screen of a page). *Open (§3.4):* the sweep of all 606 fixtures, server fidelity (undo, a socket stand-in, held answers), speed |
| B4 | FIND · deterministic replay of an episode (record in the field / box / monkey → replay with no box) | **four replays stand (2026-11-14), and a monkey's finding replays BY ITS SEED** (`tests/client/bottle/monkeyWalk.ts` — the box monkey's stream as a function: `monkeyWalk(bottle, seats, 'fz0:<fixture>', presses)`) — `tests/client/bottle/classReplays.bottle.ts`: each cause class of §4, stood up in the bottle by the presses that produced it (fixture + the other seat's move + the walk's presses on the manual clock) and held to the property its fix established; 13 s for both, red with the fix switched off under EXACTLY the class key the monkey filed. **A walk is a list of STEPS now** (`MonkeyStep`: a press with its pause · the other seats · a reload — `monkeyWalk` returns them, `replaySteps` runs them): the record a shrink cuts and a replay pastes. *Open — and deliberately not built:* a record FILE of a FIELD episode. A field event carries the save's reference (A5) and, since 2026-11-14 night, THE TRAIL — the presses that led to it with their ages (A1+) — which is what a human or an agent reads to stand the class up in the bottle (`bootFixture` of the save + the trail as steps); an automatic `replay(event)` needs the save at the FIRST press of the trail, which an event does not know. It is built when a field class first needs it |
| B5 | FIND · the COMPOSITION checked for liveness (model-based over the bottle) | **stands as the gate (2026-11-14 night):** the property «the console serves the server's question, or says who holds it — no class the baseline does not hold» is checked over the REAL composition (the real shell, the real server) by a seeded random walk on every one of the 606 tables (`npm run gate:freeze`), and a walk that breaks it is CUT DOWN to the steps that make it — **THE SHRINK** (`tests/client/bottle/shrink.ts`: delta debugging over a walk's steps, each candidate replayed on a fresh bottle; `TM_BOTTLE_MONKEY_SHRINK=<class regex>` with `TM_BOTTLE_MONKEY_ONLY=<table>` files `<out>/shrunk/<table>.txt`). The bottle's test 14: a walk of fourteen steps with a planted defect → the plant alone, in 6 replays. **On a real walk** (`fz0:venus-trade`, the stall behind the card arrival): 65 steps → 10 in 120 replays — `Enter · ▲ · Enter · Enter (+7 s) · Enter · Enter · Enter · B · B · B`: the trade's own road, then three B on a screen that takes none. (Its first run died at 4 GB: a bottle disposed inside a test was kept alive by the unit suite's component registry until the test's end — 22 – 84 MB a page; `bottlePage` lets it go now.) **A walk's whole WORLD is its seed now** — the ids, the engine's unseeded shuffles and the page's cosmetic rolls are `Math.random` seeded per walk (`monkey.bottle.ts` § the walk's whole world): a gate that is red on a NEW class may not owe one to a roll. **THE SECOND SEED (`fz1`, 2026-11-15): 606 more walks named 6 classes the baseline did not hold — and TWO WERE REAL**, each confirmed in a real browser and cut down by the shrink to 3 – 4 presses in under a minute: the hand opened over a live placement (the bar named a verb the pad did not have) and the announce «blind» inside the beacon's dwell (§4, both fixed with their replays). The other four are the bottle's own (a first action behind an unmeasurable flight; a frame count) — replayed step for step in a real browser: not one line — and stand in the baseline with their reasons. The baseline is a UNION over seeds now (`seeds: [fz0, fz1]`). **So a new seed is the cheapest finder there is: 37 minutes of a laptop found what 456 box walks and the first 606 bottle walks had not.** *Open:* seeds `fz2 …` as a routine (each a different union of walks); a fast-check model of the DECISIONS (which press where) instead of the pad's weights |
| C6a | ELIMINATE · THE GUARD of the rebuild's completeness: module state is reached by the session's end, or says why not | **done 2026-11-14** — `tests/console/moduleStateGuard.spec.ts` + `moduleStateBaseline.json` (a per-file ratchet): of 1 248 top-level mutable declarations under `src/client`, 647 are written by the teardown, 8 kernel-owned, 39 declared page-lifetime, **554 UNDECLARED — the worklist of the in-page rebuild** (`MODULE_STATE_REPORT=1` prints it by directory) |
| C6b | ELIMINATE · THE LAST LINE at depth `page`: past the ladder's last rung the console session is rebuilt from the server's view — once per question, a few per window | **done 2026-11-14** — `console/session/{sessionRebuild,rebuildBound}.ts`, the arbiter's `LIVENESS_REBUILD_AFTER_MS`; the episode is filed `rebuilt`; `../liveness-arbiter.md` § 3a. Proven on the box (`console-stall-cause`: rebuilt once → served again → the second strand refused; `?rebuild=0` → the player's own reload). **A DEAF screen is covered too** (`presses-no-effect`: due only on the player's next dead press past the spent ladder — `lastLineStep`). *Open:* depth `shell` (needs C6a at zero); the monkey rebuilding at arbitrary presses; the rungs it retires |
| C6c | ELIMINATE · WHO WATCHES THE WATCHER: the last line no longer depends on the thing that may be dead | **done 2026-11-14** — `console/session/supervisorPulse.ts`: a witness OUTSIDE the shell (the app's root, the page's scope) counts the supervisor's COMPLETED passes; a game screen in plain view with none in three looks (15 s) — no shell at all, or a pass that throws — is rebuilt by the same last line under its own cause (`session-rebuild/page/no-shell` · `…/no-pass`, by `pulse`). Counted in looks, never milliseconds. This IS the verdict half of the delivery contract (decision F11: the judge stands in the page, outside the judged). `../liveness-arbiter.md` § 3b; the bottle's test 13 and `console-stall-cause` «who watches the watcher» |
| C · classes | ELIMINATE · class by class (§4 is the worklist) | **four closed 2026-11-14**, each with its law, its guard and its replay / e2e: the Parliament opened beside a held sitting plate · the start shadow's «first action ≠ game» for a minimized first action · the chairmanship wedged by a second A inside its round trip (20 s on «Выполняется») · the screen shadow's `misserved` under a claim's hold. The monkey's baseline holds no other defect class. **PROVEN ON THE BOX BY THE NUMBER (2026-11-14):** the same seed `fz0` on the fixed build over the three tables that named the classes (and two controls) — `records 0 · defects 0 · episodes 0`, against the baseline: **0 NEW · 3 gone · 0 kept** |
| C* | ELIMINATE · the decision layer whole on the kernel (§4, structural 1–5), prompt delivery as a contract (7), native stalls under budgets (8), the last line at depth `shell` (6) | open |
| D | PROVE · the bar as numbers, the release gate | **THE GATE THAT NEEDS NO BOX STANDS (2026-11-14 night)** — `npm run gate:freeze` (§5): the replays of every closed class + the monkey in the bottle over every table + the report against the committed baseline. **Its first pass on the current build: 606 walks, 36 360 presses — episodes 0, never cured 0, NEW classes 0; 146 of 280 declared flows walked (52.1 %), 11 of 13 workspace frames.** **After the second seed's two classes were closed (2026-11-15) the gate ran on seed `fz1` over all 606 tables: GREEN in 48.9 min** — no class the union baseline does not hold, no episode left uncured. Run WHOLE, as one command, twice more that night (the second with every walk's world seeded): GREEN in 37.1 and 37.9 min, the same 217 records and 10 classes each time. The baseline holds 10 classes on 7 tables — every one the bottle's own (a hold behind a flight with no measurable end), each **walked again by the box monkey's spec in a real browser on the laptop with the same seed: 0 records** — and says so row by row (`tests/client/bottle/monkeyBaseline.json`, guard `freezeGateBaseline.spec`). A class missing from the baseline turns the gate red (proven: two rows taken out → `GATE: FAIL — 2 NEW`, exit 3). *Open:* the box's half of the bar (the full proof pass and the perturbed passes — when the box is free), the field's window (`npm run diag -- trend` once a release with part A is played), frame budgets, the cost table |

**NEXT, in this order** (each is a milestone: verify → commit → push → main clone → the neighbour told):
0. **Before any box run: is Enshrouded running there?** (`pgrep -afi "enshroude[d]"`) — since 2026-11-25 it chooses the MODE, it no longer stops the run (the owner: «гонять можно даже если запущен enshrouded, просто более щадяще»). Running → the gentle mode: at most 3 workers on the box in all (e.g. two count lanes of one worker + one pointwise run), no `chromium-timing`, builds on the laptop and only the snapshot on the box, timing numbers not quoted. Not running → the full 8 tokens.
1. **The proof pass — DONE 2026-11-15** (row B0+: 606 walks, 0 defects, 0 NEW · 3 gone). **THE PERTURBED PASSES** run as a detached chain on the box (`node C:/Projects/Mods/tm-fz-tools/box-chain.mjs <worktree> <taskA> <taskB> <wait-file> <pattern> <name>:<KEY=V,…> …` — two lanes under TWO task names, passes strictly one after another, 4 tokens, the Enshrouded rule asked before every pass; log `.e2e-remote/box-chain.log`, each pass summed into `.e2e-remote/<name>/report.txt` against the proof pass): `fzpert-cpu4` (`TM_E2E_CPU_THROTTLE=4`) · `fzpert-net400` (`TM_E2E_MONKEY_NET_MS=400`) · `fzpert-reload` (`TM_E2E_MONKEY_RELOAD=1`) · `fzpert-duo` (`TM_E2E_MONKEY_DUO=1`) · `fzproof-fz1` (the second seed, plain). Every class one of them names is a row of §4 — READ THE `report.txt` FILES FIRST when this work is picked up. In the bottle the routine is a NEW SEED per milestone (`node scripts/freeze-gate.mjs --seed fz2 --skip-replays`, ~40 min of a laptop; a class it names is confirmed in a real browser, then fixed or added to the baseline with its reason).
2. **B2** — the corpus: `monkey-report --corpus` keeps the walks that reached new coverage keys, the monkey replays a kept walk's prefix (its own seeded stream) and diverges; `TM_E2E_MONKEY_REBUILD` (the last line at arbitrary presses).
3. **B4 as a file** — the monkey writes `{fixture, seed, timed presses, other-seat moves}` beside its walk; `replay(file)` in the bottle — a class replays without hand-writing its test. **B5** — the fast-check search of test 8a over every fixture that boots in the bottle (the sweep of 606), the property being `liveness().ok`.
4. **A7** — the release that carries all of this on the box: `TM_DIAG_PROBE=stall` (diagnostics.md § 9.2), read with `npm run diag`.
5. **C · 7** — the delivery contract (§4 item 7): **CLOSED 2026-11-14 by decision F11.** *The IDENTITY half* stands since 2026-11-08 (`ApiWaitingFor`: the poll advertises the prompt the page DISPLAYS — `promptId` = `waitingForSerial` — and a different serial, or none where one was advertised, is `changed` whatever the game age says). *The VERDICT half* is judged IN THE PAGE: the arbiter reads the screen's verdict once a second and owns the last line; the one case it could not see — a page whose supervisor is not running — is the pulse's witness (row C6c). No server-side judge: it cannot answer a page that does not ask, and learns nothing a running page does not know. *Left, optional:* the few-dozen-line formal model of «asked · named · served or rebuilt» (§4 item 7's last bullet) — only if a field event ever shows a question neither judge saw.
6. **C6 depth `shell`** — **NOT BUILT, by decision F12 (2026-11-14):** the last line stays at depth `page`. The module-state ratchet (554 undeclared) stays a RATCHET — a file may not gain one — and is not burned down: a game session is ONE DOCUMENT (every entry into a game and every exit from one is `navigateWithCurtain` — the document is replaced; `navigateInApp` serves the menus only), so no module state crosses a game boundary today, and the in-page remount would only make faster a rebuild whose bar is ZERO.
7. **R16** — *the instrument stands:* `tests/e2e/console-key-trace-probe.spec.ts` (`KEY_TRACE=1`, the laptop: a table walked by a recorded monkey walk under a Chromium trace; for every key event the FORCED layouts are summed by the frames that forced them, mapped to the sources). The baseline's count: **40 long frames (0.56 – 0.94 s) in 36 of 456 walks, 34 of them a key listener** (`onkeyup` 17 · `onkeydown` 17 — after Enter, ▼, B, Y, Q alike), forced layout 60 – 80 % of each. **MEASURED 2026-11-14 night (the laptop, CPU ×4, `colony-trade-hub` by the baseline's own walk — §4 item 8 has the table):** a press is 52 % forced style + layout, but it is NOT a read-after-write thrash and NOT the selectors: one forced pass per mount is the layout the frame owes anyway; the universal-bucket selectors are 11 % of a style pass and all 21 605 non-matching rules together 22 %. What a press pays for is HOW MANY elements it restyles (800 – 1 250 of ~1 400 — the root's state classes reach the whole board) and what it mounts. So the script side has no law to write; what is left of R16 is the BOX's (the compositor at 4K, the effects, frame budgets as a guard) and the field's (`npm run diag -- trend` names the scenes once a release with part A is played). The cost table (the TIMING set, the bundles before / after) — with the proof pass.

**Tree.** The work is done in the worktree `C:\Projects\Mods\tm-fz` (branch `freeze-zero`, `node_modules` is a JUNCTION
to the main clone — remove it with `cmd /c rmdir` before the worktree, never `git worktree remove --force`). Pushed
to `main` milestone by milestone (`node C:/Projects/Mods/tm-arch-tools/push.mjs` from the worktree), then the main
clone is moved onto it (`node C:/Projects/Mods/tm-arch-tools/sync-main.mjs C:/Projects/Mods/terraforming-mars`) — the
owner looks at the main clone. A neighbour session works in the main clone: never commit there by path sweep.

**Specs whose hooks or timing a milestone touched** — §7 (the owner starts the CI read there).

---

## 1. The program on one page

A freeze of this console is a WAIT THAT NOBODY IS OBLIGED TO END (`../architecture-v2/PLAN.md` §1: ownership by name,
waits as predicates, holds as flag pairs, lifecycles on edges, one component arbitrating everything). Three weeks of
point fixes built a dozen nets that cure after the fact; the kernel (scopes · bounded waits · machines with a law) made
the defects inexpressible for what stands on it. What is left is exactly what is NOT on it yet — and the fact that
nobody can say, by a number, how much is left or whether a release is better than the one before.

The program has four parts, in dependency order:

1. **SEE (A).** One episode = one event that names its CAUSE; one cause class = one issue; noise never spends the
   defect's budget; a native stop arrives with its trace; an unhealed stall arrives with its save; one command answers
   «fewer?» per release.
2. **FIND (B).** The monkey knows how much of the kernel's state space it walked and steers at the rest; it perturbs
   time; every finding becomes a replay. Underneath: THE CONSOLE IN A BOTTLE — the real shell and the real game server
   in one process on a manual clock — which is what makes an episode a deterministic failing test and lets a
   model-based search walk the COMPOSITION thousands of times faster than a browser.
3. **ELIMINATE (C).** Every class found gets a law, a guard and a replay; the decision layer finishes its move onto the
   kernel; the ladder of nets collapses into ONE last line — rebuild the console session from the server's view, in
   the page; the question's delivery is a contract.
4. **PROVE (D).** The bar is numbers on a fixed monkey set and on the field window; the bar is a release gate.

**What does not change:** what the player sees (bar the freezes), the product laws of `CLAUDE.md`, the laws of
diagnostics (`.claude/rules/diagnostics.md`) and of the kernel (`.claude/rules/console-flow.md`). No new net as a fix
(R12). Diagnostics never cost the frame they describe (D30).

---

## 2. Part A — SEE

### 2.1 The three concepts

| Concept | What | Where |
| --- | --- | --- |
| **SHAPE** | what a diagnostic line IS, apart from its wording: `wait-graph/ceiling`, `liveness/stall`, `flow/bound`. Every print site of a `stall` / `integrity` family matches exactly ONE row of the shape table; a line no row matches does not ship (the guard fails with the list). | `src/common/diagnostics/shapes.ts` |
| **CAUSE CLASS** | the grouping key of a defect: the shape + the line's STRUCTURAL parts (a workspace kind, a phase, a hold's label, a wait's id without its run number, an admission block) — never a duration, a counter, a prompt id, a card's name. A PURE function of the line: the page, the hub, the e2e harvest and the monkey compute the same key from the same text. | `src/common/diagnostics/cause.ts` |
| **TIER** | what a line is FOR: `defect` (a net acted, a finding names a defect, a bound cut a decision — an EVENT) · `planned` (an honest wait reached its declared ceiling — an AGGREGATE, counted, never an event) · `info` (evidence around an event — a breadcrumb). Declared by the shape's row; a wait's own declaration may lower one occurrence to `planned` with its reason. | the shape table |

**Dimensions** are everything a reader slices by and that must NOT split a class: the source card, the workspace, the
section, the question's type, the holder, the net that cured, the outcome (`healed` · `rebuilt` · `unhealed` · `reload` · `quit`),
the duration bucket, the release, the environment, the profile. They are TAGS of the event.

**Evidence** is what stood at the START (and what changed by the cure): the question and who should have served it;
the holder with its age; the flow tree and the wait table; the wait graph; the arbiter's full lines; the last machine
transitions. Captured ONCE, at the event, by a provider the console session registers with the interceptor (the
interceptor still imports nothing of the console); bounded; scrubbed with the event (every string of an event is
scrubbed by construction).

### 2.2 The liveness episode names its holder

The arbiter's line gains three words the class reads — `task:` (the router's task kind), `top:` (the deepest frame,
`kind:phase`), `holder:` — and the supervisor names the holder by ONE precedence (the first that holds):

`stranded[+claim:<host>:<stage>]` → `dead-frame:<kind>` → `beat` → `awaiting:<from>` → `block:<name>` →
`claim:<host>:<stage>` → `hold:<label>` → `deaf` → `none`.

Class: `liveness/<reason>/<task>/<top>/<holder>`. The evidence is taken BEFORE the first rung runs (a snapshot after
the cure describes the cure, not the cause).

### 2.3 What is sent (the policy by tier)

| | when | as |
| --- | --- | --- |
| `error`, `integrity` | when born | an exception / a message; fingerprint = the stack / the class |
| `stall` · tier `defect` | an episode when it ends (or has stood 30 s); any other when born | ONE event; fingerprint = the class |
| `stall` · tier `planned` / `info`, `perf`, `note` | never | counted in the SESSION LEDGER; the trail of the next event |

Budgets: per CLASS (not per family) and per run; `planned` lines spend nothing. The ledger counts every occurrence —
the frequency of a class is known even when its events were capped.

### 2.4 The session ledger and «fewer?»

The hub keeps one record per app run on disk (start, play time, counts per class and tier, every net's fires, the
episodes with their outcomes and times-to-cure, long frames per screen and phase, renderer stops). It leaves as ONE
event of kind `session` at the next launch (a run that ended in a native stop cannot send its own). `npm run diag --
trend` reads them: stalls per hour of play and per session by release, healed / unhealed / reload shares, the
time-to-cure distribution, the top classes with their trend, the fires of EVERY net (the evidence a net's retirement
needs — `../architecture-v2/PLAN.md` §6).

### 2.5 Native stops, the save, the replay

- `[renderer-hang]` is an event with the Chromium trace attached (the box always; a player with consent, inside the
  attachment budget) and the last screen named.
- An unhealed stall on a hosting device takes the game's save AT THE START of the episode (kept beside the report
  folders; attached on the box) — `npm run diag` fetches it and turns it into an e2e fixture.
- The replay record (B4) rides the same road once it exists.

---

## 3. Part B — FIND

### 3.1 Coverage is the kernel's own state space
The kernel already names its space: the registered machines (`FLOW_MACHINES`) with their states and transitions, the
scope kinds, the `WAITS_ON` pairs, the admission blocks, the frame kinds × phases. A page-side counter (`__conCoverage`)
marks what a session exercised; the monkey unions it per walk and across the run: «N % of transitions walked», and the
list of what was never walked. A walk that reaches something new is KEPT (fixture + seed + press log) and mutated
first — a corpus, like a greybox fuzzer's.

### 3.2 Time is perturbed on purpose
The same walks under: a throttled CPU (CDP), delayed server answers, stretched and compressed motion (`?motion=`), a
reload or an in-page rebuild at an arbitrary press, the second seat's own monkey, the bot. A race that a quiet box
never loses must lose here.

### 3.3 The report is by class
The monkey reads the page's journal (causes included) and files `monkey-report.json`: classes with the first case's
evidence, new against the last run, gone against the last run, fires per 1000 presses per net. A fixed seed set per
release is the controlled denominator.

### 3.4 The console in a bottle (B3) — the keystone of B4 and B5
The shell's composition already runs with no component instance (`useConsoleShell`, S-last) and the client's every wait
stands on one clock (`flowClock`, `createManualClock`); the game server is a library of the same repository
(`testGame`). The bottle is: the REAL shell (its real surfaces mounted in jsdom) + the REAL server in the same process
behind the transport's one door + the manual clock + the pad's one funnel (`dispatchConsoleIntent`). In it:
- an EPISODE REPLAYS (B4): the recorded server answers, presses and animation ends are fed in logical order — the
  same stand, with no box and no chance;
- the COMPOSITION IS SEARCHED (B5): fast-check `commands` over {a press, the clock advancing, another seat's move, a
  reload} against the real server, the property being liveness itself — after every command and a bounded advance of
  the clock, the server's question has a serving surface that accepts, and no net fired — with shrinking to the
  minimal sequence.

What the bottle cannot see is what needs pixels (a measured rect, a compositor) — that stays the monkey's on the box.
The spike decides how much of the shell mounts under jsdom unchanged and what needs a seam.

---

## 4. Part C — ELIMINATE (the worklist)

Sources of classes: the field (Sentry, the owner's exports), the monkey, the bottle, `../wait-graph-inventory.md`
(open rows: A3–A6, P1–P3, P5, H2, W4–W6, W8–W12, R9, R11, R17), `../architecture-v2/PLAN.md` §0 (the open redesigns).
Every class closed gets a row here: the law, the guard, the replay.

| Class | Source | Law · guard · replay | State |
| --- | --- | --- | --- |
| `wait-graph/cycle/announce:parliament:genN/question:parliamentphase/surface:parliament` | B0 (the monkey's baseline, seed `fz0` · `eden-alliance-enact-remote`): the announce plate `parliament:gen1` is PRESENTED while the `parliament` workspace already stands past its commit and serves the very question — plate → surface → question → plate; the screen stood 7 s until the graph's door «announce-serve» acknowledged the plate | **the cause (read 2026-11-14):** the player opened the Parliament from the LT wheel a second before the political phase began (the walk: `…Pass · ArrowRight · Comma · Enter · …`). The sitting's FLOW beat `parliament:gen1` (`parliamentSittingFlowBeat`) was then BORN HELD while its own workspace already stood on stage; a flow's plate has one verb — «open the flow's workspace» — and there was nothing to open, and nowhere to show it (a plate lives on the board). The follow-up door of the question asks the gate (held), the frame waits for its question. The graph's door (`mandatoryController.yieldAnnounceInCycle`) acknowledges it after the cycle is confirmed — and the sitting then runs WITHOUT its own telling (`[ruling-change-draw] the sitting 1:1 never told its enactment — the batch takes the ordinary road`, 22 s later). **The law:** *a flow's beat born while the flow's own workspace stands on stage is acknowledged AT BIRTH* (the idiom the gate already uses for a question that is a step of a standing workspace — `corpFirstAction` in the start flow, the ledger's discard: «a plate in front of a scene that is already standing on it») — an edge of the beat's key and the stage, not a net's timer; **and the sitting has an entry for «already inside»** (its telling without the doors). Only FLOW beats: an interruptive TASK beat over a frame that is concluding must keep its plate (the frame leaves within a second and the plate rises on the board — acknowledging at the edge would skip it). · guard: a unit spec of the edge + the property «no flow beat is held while its workspace is on stage» · replay: the walk above in the bottle (`eden-alliance-enact-remote`, the presses and their gaps are in the baseline's `monkey-walk.txt`), then the box. **FIXED 2026-11-14 at the door:** `consoleMandatoryGate.FLOW_BEAT_WORKSPACE` (total over the flow kinds) + `heldFlowWorkspaceOf`; `workspaceController.enterOrRestoreWorkspace` takes the plate's door (`openMandatoryAnnounce`) when the held flow beat's workspace is the one asked for — the wheel's «Парламент» while «ПАРЛАМЕНТ · Заседание» stands opens the SITTING, told in full. Unit: `consoleMandatoryGate.spec` § a flow's plate; e2e: `console-eden-alliance` test D (the plate stands → the wheel → the sitting stage, the rating born on the seal, no `[wait-graph] cycle`, no untold enactment). *Left to the net (named by it if it ever fires):* a flow beat born while its workspace ALREADY stands — the generation scene takes the screen before a sitting begins, so no road to it is known | **fixed 2026-11-14** — the box: `console-eden-alliance` A – D on both presets and the sitting specs, 17 / 17 |
| `start-shadow/finding/disagree/firstaction/game` | B0 (seed `fz0` · `hydro-terminal-surge`, landing `prompt`): the first press of the walk is B on the start workspace standing on the corporation's first action — the shadow of the start director then reads «expected firstAction, on screen game» for `or:corporationInitialAction` (`firstAct: standing`, no frames, `serves: null`). A shadow observes only: nothing was cured and the walk went on | **read in the bottle in 8 s (2026-11-14):** B there is the designed MINIMIZE («B Свернуть») — the frame leaves the stack, the board stands with the restore card («Вернуться к решению»), A brings the first action back. The finding was the SHADOW's own defect: `actualStartOwner` read «no frame mounted» as `game` before it asked whether the player had set the question aside — and filed a defect event for a screen the player asked for (noise under a real class's name). **The law:** a question the player set aside is `parked` whether or not the start's frame is mounted. · guard: `tests/console/startDirector.spec.ts` · replay: `tests/client/bottle/classReplays.bottle.ts` (red with the fix off) | **fixed 2026-11-14** |
| `screen-shadow/finding/misserved/…` on a question an outcome claim HOLDS for its stage | the neighbour session's trace (CI `console-venus-orbital-survey` «the purchase is EMBEDDED», 2026-11-14): while the card-actions claim holds the purchase question for its own stage (`taskHeldForWorkspace` — rendered nowhere during the executing beat), the screen director's shadow reads the question as misserved — `promptHeldReason` knows no «held by the claim». (The wait graph's half — the same question read as a `dead-end` and reopened under the live claim — is fixed by that session in `shellWaitNodes` / `reopenOrphanQuestion`.) | **the law:** a question an outcome claim holds for its own stage is HELD — by the same two facts the wait graph's question node reads (`taskHeldForWorkspace` ∧ a standing claim), bounded by the claim's own bound. `ScreenShadowContext.claimHeld` + the pure `screenShadowHeldBy` (ONE order: a blind announce is never a hold → the detector's own reasons → the claim → the admission block) · guard: `screenShadow.spec` § held by an outcome claim (with the claim: no finding; without it the same screen IS named) · replay: owed (the bottle: a card action with an embedded purchase) | **fixed 2026-11-14** — the box: `console-screen-shadow-control`, `console-screen-director-cure`, `console-venus-orbital-survey` (A – G), 18 / 18 |
| `animation-hold/ceiling/parliament-chairman-quest` | B0 (seed `fz0` · `parliament-chairman-quest-last-action`, landing `board`): the chairmanship's BLOCKING holds (`parliament-chairman-quest`, `parliament-agenda-bonus-owed`) stood with nothing moving on the page (`[liveness] still hold` at 6 s) until the 20 s safety ceiling force-released them — `{beat: task, answered: true, chairAwaits: true, agendaAwaits: true}`, then `[parliament] chairmanship: the beats outlived their 20 s ceiling — settled without its beats`. Twenty seconds in which the screen owes a story it is not playing | *to read (the bottle: the fixture + the walk's presses)* — the beats await a stage that is not on screen; the law of the same family as TR63's («the claim stands only with the stage»): a blocking hold for a beat exists only while the surface that plays the beat stands — off stage the beat's END STATE is applied at once, the telling is the stage's own when it returns · guard · replay. **Read in the bottle (2026-11-14, 14 s):** the table boots on the plate «A Open the Parliament» (asked `option`); ONE A opens the Parliament (`parliament:committed`), the question is answered within the second (asked nothing) and both holds stand at once with the bar reading «A Performing…» — for the whole 20 s, whatever is pressed; at the ceiling the bar becomes «A Close · B Close». ⚠ the bottle has no layout, and the chairmanship's beats fly between MEASURED figures — there the 20 s may be the bottle's own blind spot (it joins `LAYOUT_BLIND` if so); on the box it was real (`still hold … nothing moving on the page`). **BISECTED in the bottle in 16 s** (the plate's A alone: `done` in 2 s · A then ▼ / B / X 0.9 s later: `done` · **A then A 0.9 s later: the ceiling**) — the bottle is NOT blind here. **The cause:** the answer rides the press that opens the Parliament; the second A is «дожать» (`finishChairmanQuestBeats`) with the answer still on the wire — it killed the reading's own timer and ran nothing in its place (its branch asked for `answered`), so when the answer came `maybeStartSeat` found the reading «not done» for ever. **The law:** a cut step is never dropped — whoever kills a scheduled beat applies its effect (the reading is over by that press; the seat starts when the answer is in; and the gap before the seat, cut by a press, takes the seat at once). · guard: `chairmanQuestReaction.spec` (two tests) · replay: `classReplays.bottle.ts` (red with the fix off: `beat: task`, both holds standing) · e2e: `console-parliament-chairman-quest-last-action` «a second A inside the quest's round trip» | **fixed 2026-11-14** — the box: the whole spec, 7 / 7 |
| `wait-graph/ceiling/scale-step-rating:stage` · `wait-graph/ceiling/card-reaction:rating-story-quiet` (one incident) | the monkey in the bottle (seed `fz0` · `terraforming-deal-start-nodraw`), **confirmed in a real browser** (the box monkey's spec on the laptop, the same seed: both lines, plus `story:owed:scale-step-rating` expired): the rating a scale step owes waits 32 s for «the stage of the scale step rating» that never comes, and the card reaction behind it 12 s for «the touchdown of the scale rating» — both end on their ceilings | **read (2026-11-14):** a prelude played INSIDE the start workspace steps a scale; the step's rating is told on the board, which the player keeps covered by the start workspace while they read — the story is owed, bounded by its due (32 s), and at the due the rating is applied untold: the board's own bounded, ledgered story (invariant 16), and the ledger's line already said `planned` (`"watchable":false`). The wait graph's two lines of the SAME incident were filed as DEFECTS — an event of the quota for the player's own reading time. **The law:** a ceiling says WHY it was the wait's honest end at the moment it comes — `CeilingWait.ceiling(planned?)`, the reason read from the rating's own beat (`scaleStepRatingStageCovered`); with the board in plain view the same ceiling is still a defect. · guard: `ceilingWait.spec` (the line and its tier, both ways) · replay: `classReplays.bottle.ts` by the monkey's own seed (`monkeyWalk.ts`), red with the fix off (`['defect', 'defect']`). **ONE DUE (2026-11-14 night):** the rating REACTOR's own clock (12 s) was shorter than the story's due (32 s) — past it the card paid BEFORE the rating it answers had landed. Its clock no longer runs while the rating's stage is covered (`cardReactionModel.ratingTouchdownStep`, pure): the wait is the story's (a node of its own, `card-reaction:rating-story-covered`, bounded by the story's due), the due ends both, and the reactor's 12 s ceiling is what it was meant to be — a defect on a stage in plain view. · guard: `cardReactionModel.spec` § ratingTouchdownStep · replay: the same walk — ONE ceiling line (the story's, planned), no reactor wait left standing | **fixed 2026-11-14** — the classification and the order |
| `wait-graph/dead-end/question:…` on a question an outcome claim holds | the neighbour session's CI trace (`console-venus-orbital-survey` «the purchase is EMBEDDED»): the purchase the card centre's claim keeps for its stage had no holder in the graph → `dead-end` → the armed door `question-open` reopened it under the live claim and the frame was taken down | **the law:** a question a claim holds waits on the claim's node (`shellWaitNodes`: `claimHoldsQuestion`; `reopenOrphanQuestion` never opens the router's door for it) · guard: `tests/console/waitGraphClaimHold.spec.ts` · `../wait-graph.md` § 2c | **fixed 2026-11-14 by the neighbour session — `4dec517a9c`** |
| `presentation-ledger/witness-heal/view-freshness` | **THE FIELD** (§4b — the commonest «defect» of the owner's exports: 51 lines in 14 of 47, 2026-09-12 … 2026-11-09). Never walked into by a monkey: it takes another seat's move on the socket while a scene of the viewer's plays | **read 2026-11-15:** the poll fetches the newer view while a scene plays; the root refuses to commit it over the scene and PARKS the refresh (`deferredViewRefresh.ts` — re-run on the release edge, bounded by its own 15 s ceiling). The transport's freshness witness did not know: every 3 s of a tile's flight it «healed» — one more fetch, refused and parked again — and printed a defect line. Two nets, one fact (the family of classes 3 and 5). **The law:** a debt that has an owner is not a lie — the witness judges only a lag NOBODY holds (`viewFreshness.viewLagIsALie`: no request on the wire, no refresh parked); its heal now says what the lie is made of (`behind`, `holding`, `prompt`), and a park that runs to its ceiling names the scene whose flag never released (`deferred-refresh/overdue/<scenes>`) · guard: `viewFreshness.spec`, `deferredViewRefresh.spec`, `diagnosticsCause.spec` · replay: `classReplays.bottle.ts` — the socket's word set by hand, the scene's flag raised, the root parks by its own road: six seconds, twice the grace, not one heal; the scene ends, the lag nobody holds IS healed and named. Red with the law off (the heal's line under the park) | **fixed 2026-11-15** |
| `screen-shadow/finding/misserved/board/hand` | the monkey in the bottle's SECOND seed (`fz1` · `parliament-skyscrapers-enact`, `parliament-biodome-enact`), **confirmed in a real browser** (the box monkey's spec on the laptop, the same seed), cut down by THE SHRINK from 65 steps to three: A (the placement's plate) · RT (the wheel) · A (its «Рука») | **read in the bottle and in a real browser (2026-11-15):** the wheels keep working while a cell is picked — a player looks at the hand before placing — and the hand then has the pad by the router's own rule (an open section is asked before the placement; every placement verb is `placementActive && padSection === 'board'`). TWO readers did not know that rule. The COMMAND BAR's ladder asked `placementActive` alone: «Размещение тайла · A Выбрать клетку» stood over an open hand where A acts in the hand (nothing is placed blind — measured: no submit — but the bar named a verb the pad did not have). The SCREEN SHADOW filed «expected board, on screen hand» — a defect event for a look at one's own cards. **The law:** the placement owns the bar only while the pad is on the board (`commandBarController.placementOwnsBar` — one rule for the pad and the bar: an instance of structural item 3); the player's own reversible surface over a live placement is a hold of theirs (`ScreenShadowContext.lateral` → `lateral:<kind>`), B is one press back to the cells · guard: `screenShadow.spec` § the order · replay: `classReplays.bottle.ts` (the three presses: the bar is «Рука … На поле», nothing filed, B is back at the cells with the placement's bar) · e2e: `console-placement-lateral.spec.ts` (a real browser: the bar's copy, no `[screen-shadow]` line, the placement standing through it) | **fixed 2026-11-15** — the laptop: the new spec and the placement set |
| `screen-shadow/finding/unserved/task/nothing` (blind: announce-gate) | the monkey in the bottle's SECOND seed (`fz1` · `two-player-finale-trigger`), **reproduced in a real browser** (the same four presses on the laptop: the finding and the shadow's «cure» both printed), cut down by THE SHRINK from 65 steps to four: → · X («Разыграно», 0.8 s) · B · LT (the wheel, held) | **read (2026-11-15):** a decision's plate stands on the board; each of the player's own surfaces covers it, and the chip's beacon takes over after its dwell (1.2 s — a plate covered for a moment never flashes amber). The screen shadow judged «the announce is BLIND» by three of its 1 Hz looks — and three looks are not three seconds: two covers inside the dwell with 0.6 s of plate between them, which no look fell into, read as «no form for three passes». A defect event — and an ARMED cure that forced a beacon 0.4 s from lighting by itself. **The law:** blindness is measured on the ANNOUNCE's own clock — how long the plate has been gone continuously, stamped where the plate itself comes and goes (`consoleMandatoryGate.noteMandatoryPlate` from the plate's own mount / unmount, and the moment of presentation) — never on a sampler's; a cover younger than the dwell's bound is the announce changing form (`announceIsBlind`, pure). The field lock the check exists for (2026-11-02: no form for minutes) is found exactly as before · guard: `consoleMandatoryGate.spec` § announceIsBlind · replay: `classReplays.bottle.ts` (the four presses: no `[screen-shadow]` line, the beacon lit under the wheel by its own dwell, B brings the plate back; red with the clock off). ⚠ the first attempt put the clock in a sync `watch` of the controller's set-up — it read the shell's computeds before they were wired and SIX replays went red (plates that never stood): a controller's set-up reads no shell computed (the project's own trap, `shell-computed-early-read-latch`) | **fixed 2026-11-15** |
| `deferred-refresh/overruled/<scene>` (was: a view parked for ever) | the audit of 2026-11-15 (no monkey walks into it: it takes a scene's end to be SKIPPED — a throw between a scene's start and its `end*`, a recovery that threw before it lowered the flag; every one of the nine flags can) | **the law:** a scene may hold the view only within a scene's own legal life — the debt of a parked view is bounded by the hold registry's own ceiling; past it the view is committed over the flag, the flag is named and overruled until seen released (`deferredViewRefresh.parkStep` · `scenesHoldingView`); a view committed by another road (a submit's answer) restarts the debt, so a chain of the player's own scenes is never one debt · guard: `deferredViewRefresh.spec` § a scene may hold the view · replay: `classReplays.bottle.ts` (8) | **fixed 2026-11-15** |
| `liveness/stall/unserved/…/view:<holder>` (was: nothing — a healthy screen on «the other seat's turn») | the same audit: whatever keeps a view from arriving (a fetch that never comes back, a commit nobody ran) | **the law:** asked is the SERVER's word — the poll's GO is kept apart from the applied view, and a question the page was never given is unserved like any other: in flight while somebody provably holds it, within the bound; then the ladder, then the last line (`viewDelivery.lookAtViewDebt`, `supervisorController.viewDebtNow`) · guard: `viewDelivery.spec`, `gameTransportPoll.spec` § the server's word, `stallEvidence.spec` · replay: `classReplays.bottle.ts` (9) | **fixed 2026-11-15** |
| a native `alert()` on the game's road (no line at all — the page's script is stopped) | the same audit (`App.update`'s `.catch`) | **the law:** no native dialog on a screen a pad plays; the view's road has one ending for a failure (`viewFailure.ts`) · guard: `nativeDialogGuard.spec`, `viewFailure.spec` | **fixed 2026-11-15** |
| a poll chain that died with its answer (no line at all) | the same audit; `gameTransportPoll.spec` found a live instance at once (`notifyTurn` threw `ReferenceError: Notification is not defined` inside the answer's handler, above the re-arm) | **the law:** the chain's liveness never rides the taking of an answer — a guarantee of the transport's scope stands at every moment of a live chain · guard: `gameTransportPoll.spec` | **fixed 2026-11-15** |
| `wait-graph/ceiling/transfer:touchdown` · `animation-hold/ceiling/parliament-vote-landing` on a page that is NOT IN FRONT | the box monkey's DUO pass (2026-11-16, seed `fz0`: 8 of 152 two-seat tables — always page 0, the tab behind the second seat's, never the other) | **read on the box (2026-11-17):** the first guess — «the tab behind paints no frame» — was WRONG by the page's own lines: it paints, and FREEZES A SECOND OUT OF EVERY TWO (`[long-frame] ~1000 ms … NATIVE`, back to back). GSAP books a frame gap over 500 ms as 33 ms (`lagSmoothing(500, 33)`), so a 600 ms flight gets a fraction of the wall time its bound counts; the bound runs out, the wait ends on its ceiling — as designed — and the line was a DEFECT for a page that was not painting. **The law (stage 1's, first instance): a motion's bound is judged against the MOTION TIME the page gave** — `kernel/frameWitness.ts`: while a motion's ceiling wait or a hold stands, frame gaps are booked the way GSAP books them; less than 75 % of the wall time over ≥ 500 ms is «the page did not give the motion its time» and the ceiling says so — `(planned: the page gave the motion 795 of 1781 ms, 1 frame gap over 500 ms — …)`, tier `planned` (counted, never an event). Only a MOTION is excused (a wait for the server never is); a wait's own reason comes first. · guard: `tests/console/frameWitness.spec.ts` (7) · the real page: the same four duo tables on the box before and after — `defect` → `planned`, with the measured numbers (795 of 1781 ms; 436 of 4005 ms, 4 gaps). *Owed to stage 1:* the monkey's duo opens the second seat as a TAB of the same window, so its first page is always the starved one — a TRUE duo (two windows, both painting) is a row of the matrix, and «a window behind another» stays a perturbation of its own | **fixed 2026-11-17** |
| `presentation-ledger/witness-heal/view-freshness` with nothing holding (`holding:false`, «age +1») | the box monkey's CPU ×4 pass (1 walk of 606 · `parliament-sponsored-eight`); not reproduced in 14 more runs of that table at ×4 | **the law, extended:** a debt being PAID is owned too — the poll that will learn of the change, or the view's own fetch, is on the wire (each bounded by its own law); on a slow page the round trip outlives the witness's three seconds, and a heal then is one more poll on top of the one in flight (`viewFreshness.viewLagIsALie` · `onTheWire`; the heal's line now says `polling` / `fetching`) · guard: `viewFreshness.spec` | **closed by law 2026-11-17** (the next instance, if any, names what was on the wire) |
| `start-stranded/confirmed/or` · `start-shadow/finding/disagree/game/step` | the box monkey's CPU ×4 pass (1 walk of 606 · `hydro-terminal-surge`, not reproduced in 14 more runs there) — then CI's CPU ×4 pass, where a GitHub runner is slow enough: **6 runs of 8** (the monkey's `repeat`, 2026-11-17) | **READ from the whole line (the monkey keeps the start's findings entire now):** the start stands at its preludes with the HAND hosted on it as a step (`start:browse`, `hand:browse`); the press in the hand answers the last question of the start, the server asks the action menu, and the scene's own account names nothing stuck (no hero, no delivery, no reveal, no deck hold). The watchdog's rule «a step left standing past its own prompt serves nothing» read the hand as a strand from that instant — and in half of the red runs the state ended by itself before the shadow's own confirm. It is the hand's LEAVE (the gather back into the dock), which a machine four times slower stretches past 2.5 s — a bound on the wall clock over a step's own bounded episode. Not replayable in the bottle (its clock is ideal). **THE LAW — a hosted step on its own entry / leave is a BEAT** (what the scene already states for its own stages): `startServing.hostedStepServes` (the watchdog — a step that does not answer the live question serves nothing once it is AT REST) and `startDirector.actualStartOwner` (`stepInTransit` — the shadow never judges a transit, and never «cures» a leave that is ending by itself by releasing the start under it). The transit is the hand's own episode (`handRevealState.phase` opening / closing); the watchdog's line carries what the step was doing (`hand: <phase>/<section>`). **PROVEN ON CI by the same measurement:** the watchdog's class 6 of 8 → **0 of 8** with the first half (`5f3ea32118`); the shadow's class then 1 of 8 — the second half closes it. | `startServing.spec.ts` § a hosted step that outlived its question · `startDirector.spec.ts` «a hosted step ON ITS OWN ENTRY / LEAVE is a beat» · CI: `gh workflow run Monkey -f seed=fz0 -f perturb=cpu4 -f shards=1 -f repeat=8 -f only='^hydro-terminal-surge$'` | **closed 2026-11-17** (issue #24) |
| `notifications/starvation/vp-sharesnotification-only` | the box, seed `fz3` · `field-hydro-terminal` (2026-11-17 — a real browser; found while confirming the bottle's fz3 classes): «2 queued events held behind an ANIMATION hold for over 12000 ms — delivering anyway (leaked hold: vp-shares[notification-only])» | **OPEN — stage 1. DETERMINISTIC on the box** (`TM_E2E_MONKEY_SEED=fz3 TM_E2E_MONKEY_ONLY='^field-hydro-terminal$'` — twice of two). Not a freeze (the feed delivers at its bound). *Read so far (2026-11-17):* the other seat's pass (≈ 268 s of the walk) brings a frame that changes the viewer's score; a host claims the share (`vpShareLedger` — held, `notification-only`) and does not fly it while the player walks workspaces over the board — the same walk names `wait-graph/ceiling/remote-placement:watchable-board` (planned): the rival's tile waits for a board the player can SEE, and the share waits behind it. So the wait has the PLAYER in its loop, and two bounds judge one fact: the feed's patience (12 s, «an animation has no player in the loop — a leak») and the ledger's own ceiling (20 s). *The law to write:* the tier is decided by WHO OWNS the wait — a hold that waits for a covered board says so, and the feed's delivery at its bound is then the designed degraded mode (`planned`), never «a leaked hold»; and one fact has ONE bound. **FIXED 2026-11-17 (`d35e6b9f0f`) — stage 1's second law: WHO OWNS THE WAIT DECIDES WHAT THE LINE IS.** The host read by the line itself (`activeAnimationHoldDetails`): `remote-tiles · card:Immigration Shuttles 1`. `AnimationHoldOptions.heldForPlayer` (the dynamic half of `waitsFor: 'player'`) · `playerOwnedHolds()` — every standing hold is the player's, or the wait is a motion · the share ledger's hold is the player's while every share it keeps is a host's whose flight is (`VpClaim.heldForPlayer`; the remote tiles' claim: `waitingForBoard`) · the feed's line has two shapes — `notifications/starvation-owned` (planned) and `notifications/starvation` (the defect it always was). · guard: `playerOwnedHolds.spec` (5) · the real page: the same walk on the box, defect → planned, no defect class left on it | **fixed 2026-11-17** |
| the bottle's FOURTH seed (`fz3`, 2026-11-17): `liveness/oscillating/parliamentphase/board` + `wait-graph/ceiling/quiet:board-beat-settle` (`parliament-marsfirst-budget-vote`) · `liveness/stall/presses-no-effect/handselect/colonies:committed/block:card-arrival` + a foreground-watchdog expiry (`field-hydro-terminal`) · `liveness/stall/presses-no-effect/externaldraw/parliament:committed/deaf` (`parliament-climate-enact`) | the bottle only — the same three tables walked by the box monkey's spec with the same seed in a real browser: NONE of them | **THE LOOP, READ (2026-11-17):** shrunk from 65 steps to 12 (`LT · ▼ · A · A · A(+1.9 s) · ▲ · A · B · A · LB(+4.3 s) · B · A`) and sampled every 250 ms in the bottle — it is a REAL loop of the product's own making, not a judge's mistake: the reveal band (`.con-reveal--scene`, mode `drawn`) MOUNTS FOR ~250 ms AND LEAVES, every 1 – 2 s, for as long as it is watched, under the sitting's question on the board — and at twenty untouched looks the judge asked the last line (`[session-rebuild] page — «parliamentPhase» … the picture turned in a loop for 20s`): the FIRST loop the judge ended that nobody planted. The line now names what turns (`oscillationTurns`: «surfaces … ⇄ … · focus …»). What starts it in the bottle is the blind arrival (a drawn card's flight never lands: `admission:host:card-arrival` runs to its bound) — a real browser lands it, so the walk is clean there. **OPEN (stage 2):** the reveal's presence (`revealController.consoleRevealMode`) and whatever takes it down each time are two decisions about ONE batch that disagree while an arrival is held — the «presence latch» family; a real page whose arrival is held for another reason would turn the same way. Until it is read to its cause the class stays OUT of the baseline (the gate is red on seed `fz3` — honestly). **CI, 2026-11-17 (run 44081560136): `fz0` GREEN · `fz1` RED on the SAME class on another table (`parliament-skyscrapers-enact`) · `fz3` RED on its four — the bottle on CI names exactly what the laptop names.** The `fz1` red is NOT a regression of the day: the same walk names the loop at `47ebdb86b7` and at `2d23b23a23` too (a `git bisect` first blamed a commit that touches no product file — its «good» end was never good), while the gate of 2026-11-16 on that very code was green. So the loop stood then and the judge did not see it: a band that is up for 250 ms of every 1 – 2 s, looked at once a second, is seen or missed by the PHASE of the look — the lesson of the blind announce again («three looks are not three seconds»). **Owed (stage 1): the loop is counted on the surface's own EDGES (its mounts and unmounts), never by a sampler** — then no phase can hide it and no phase can invent it. **Owed first (it keeps two of three seeds red): the reveal's blink itself, read to its cause.** ⚠ That pass was NOT WHOLE: both shards ran out of a 4 GB heap at walk 168 of 303 — the gate now cuts a pass into more processes than run at once (`--shards 6 --parallel 2`) and a dead shard is RED; why a bottle's page is not let go (~24 MB a walk) is a tail of its own | **the loop: closed 2026-11-17 (the next row)** — and with it the other three classes of this seed: they were the same loop seen by other nets |
| `liveness/oscillating/parliamentphase/board` — THE BLINKING REVEAL, read to its cause (issue #18) | the gate's seeds `fz1` (`parliament-skyscrapers-enact`) and `fz3` (`parliament-marsfirst-budget-vote` and, as its consequences, `field-hydro-terminal` · `parliament-climate-enact`) | **THE CAUSE, read by printing every term of `consoleRevealMode` at each flip:** the one term that turns is `deckDrawHolds()`. The deck-draw scene claims a drawn batch and closes the reveal's gate; with nothing to deal from it ABORTS (the bottle: no deck anchor — on a real page any abort: a deal that cannot start inside its window, a stall, the scene's safety); the abort clears `stagedEventId` (it must — the overlay unveils on it), and `stagedEventId` was the ONLY thing that told the entry decision «this batch has had its scene» — so the same batch was CLAIMED AGAIN, the gate closed again, the scene aborted again: the band up for a quarter of a second of every second or two, the deck counter flipping with it, until the last line rebuilt the page. Not a property of the bottle: «the stock modal shows at once» is what an abort promises on any page. **THE LAW: a batch's arrival is decided ONCE — claimed, somebody else's, or GIVEN UP** (`consoleDeckDraw.deckDrawState.gaveUp` — an id is only ever added; forgotten with the game screen, like the «somebody else flew it» memory, because a batch id is a small number counted per game). **…and the loop is counted on the picture's own EDGES** (`supervisor/surfaceEdges.ts`: every mount and unmount of a surface of the arbiter's picture, counted as the DOM changes; `livenessOscillation.ts`: a look that finds the picture it found before, with two or more edges in between, saw a ROUND TRIP — a flip like any other): no phase of a look hides a loop, none invents one. | `consoleDeckDraw.spec.ts` (a batch given up is never claimed again — by an abort, by the deal's start window; a clean end and a given-up batch are both final) · `livenessOscillation.spec.ts` § counted on the picture's own edges (a band that comes and goes between the looks; whatever the phase; one re-home is not a loop; a single edge is never counted twice) · `classReplays.bottle.ts` «a drawn batch whose deck scene gives it up» — the gate's whole walk on its seed: RED with the memory switched off (`liveness/oscillating/parliamentphase/board`), green with it; the gate on the four tables: `fz3` three GREEN (13 classes gone), `fz1` no loop. ⚠ The shrink had answered «the recorded steps do not name the class again»: its replay waited 14 s where a loop needs the walk's own last word (25 s) — it waits that now. | **closed 2026-11-17** |
| `animation-hold/ceiling/parliament-reward-owed` — «"parliament-reward-owed" held for over 35000ms … (leaked hold?) — owed: blue:city-tier:effect:reaction, flying: none» | the gate's seed `fz1` · `parliament-skyscrapers-enact` — UNCOVERED by the closing of the loop above (the last line used to rebuild the page at twenty seconds, before this hold's ceiling) | **READ (the ledger's own trail on that walk):** the sitting stands on its VERDICT (`parliament:verdict`), the server asks this seat, the seat has a sheet of its own open over the stage — and the reward the law paid (seeded on screen, with the winner's city) is owed with nothing in the air: the walk that flies it stands on the player's press. Thirty-five seconds of the player's reading, and the ceiling's line said «leaked hold?» — a defect. Nothing leaked: the release at the ceiling is the ledger's own designed end («the counters tick, honestly late»). **THE LAW OF STAGE 1, APPLIED TO THE CEILING'S OWN LINE — who owns the wait decides what the line is:** the ceiling asks the hold itself first (`heldForPlayer`, said in the present tense with its reason — `animationHold.ceilingWhy`): `(planned: the hold waits for the player — …)`; then the page (the frame witness); the old suspicion only when neither is true. The ledger says so exactly while it is true: records OWED, none in the air, and the server asking THIS seat as of the last commit (`parliamentRewardState.seatAsked` — the seeder runs in every commit's block). A record in the air is a motion, and a ceiling over that is the defect it always was. | `playerOwnedHolds.spec.ts` «THE CEILING'S OWN LINE» (a hold that waits on the player ends PLANNED with its reason — `animation-hold/ceiling/<label>` tier `planned`; the same hold as a motion ends «leaked hold?», a defect) · the gate on the table: `fz1` GREEN | **closed 2026-11-17** |
| CI's FIRST full monkey passes (2026-11-17, a real browser on GitHub's runners · 606 walks each): **plain `fz0`** (run 44085588741) — 1 NEW `wait-graph/ceiling/start:reactor-face` (`field-start-sbp-triton`); **`fz0` × cpu4** (run 44085603578) — 3 NEW: the same `start:reactor-face`, `start-stranded/confirmed/or` and `start-shadow/finding/disagree/game/step` (both `hydro-terminal-surge`), and walk shard 5/16 failed by the harness's own guards | the box's proof pass named none of them: a GitHub runner is a SLOWER machine than the box, and that is the point of running there | **OPEN — stage 1.** ⚠ `start:reactor-face` is a row of the bottle's `LAYOUT_BLIND` («the bottle has no layout») — a REAL browser has now named it, so the row no longer excuses the class: read the reactor face's wait on a slow machine. `start-stranded` under CPU ×4 is now REPRODUCIBLE (CI, the same table as the box's one-off) — the start in `ceremony` under a `hand:browse` frame | each is an issue of the queue (`docs/claude/ci-findings.md`), filed by the run that names it |
| `wait-graph/ceiling/start:reactor-face` · the walk failing on `[reaction] foreign face — stacked-faces: Proteus+Greens at rise:Greens (two layer faces overlap 100 %)` | CI's CPU ×4 pass · `field-start-sbp-triton`: **8 runs of 8, both** (the monkey's `repeat`, 2026-11-17); the ceiling alone 1 walk of 606 on CI's plain pass; the box never | ONE scenario: a card reaction of the corporation on the START's shelf under a slow machine — the reactor's face is waited for (`ConsoleStartScene.startReactorFace`, budget + an 8 s ceiling) and does not come, and the chain's rise finds two faces stacked. Deterministic under CPU ×4, so it is an ORDER, not a chance: read which of the two comes first there (the face's arrival — the seat flight / the deal's hold — against the reaction's rise). **What the run's own evidence says (2026-11-17, `.ci/rep8` — the walk's console tail and its failure screenshot):** a THREE-seat table; the ceiling comes 8 s after the start asked for Proteus's face (`standsIn` = «the ceremony carries the card» — it does NOT ask whether the scene PAINTS: a start that yielded to its colony step, or that the player set aside, has no face to show, and `live()` extends only the budget, never the hard 8 s); fifteen seconds later, with the viewer's start over and the other seats still in their preludes, the board stands with Proteus's face raised at the reaction stage and the ruling party's rise lands on the same spot («stacked-faces … overlap 100 %»). **MEASURED SINCE (CI, CPU x4, 8 runs each):** the stacked faces are CLOSED — a rise that comes back after a cut seats nothing (`2074f161eb`, issue #32: the walk's failure 8 of 8 -> 0 of 8). The ceiling is NOT: «the scene has yielded, so it paints no face» was a GUESS — the rule it led to (`startOffersReactorPlace`: a start that does not paint is no place, `73731a580e`) is true by itself and changed nothing here, 8 of 8 still. So the scene is NOT yielded when it claims the reactor; the ceiling's line now carries WHY no face is visible (`ArrivingFaceWait.whyNot` -> the node's detail: what the seat and the shelf's slot show, the scene's mode, what the seat receives) — read THAT before the next hypothesis. **AND THE LINE SAID IT (4 runs of 4, the same words):** «seat none; shelf hidden; scene ceremony; seat shows Experimental Forest, receives nothing; arriving false» — the corporation's face lies on the shelf «РАЗЫГРАНО», and the scene itself has PUT THE SHELF AWAY: an embedded step of ANOTHER card spans the row and that card presides in the seat. Nothing brings the corporation's face anywhere until the player ends the step — the framework's own law for a receded card («nothing is coming, the stage is right at once»), which the start's promise overrode. The rule: `startOffersReactorPlace` takes `putAway` (`ConsoleStartScene.startReactorPutAway` — the card's slot mounted and hidden, another card in the seat, nothing arriving). (⚠ The line's «did not come in 8000 ms» is the NODE's bound: with nothing live the wait itself ended at its 2.4 s budget.) Two questions to answer in order: (1) is the start painting when it claims the reactor — if not, whose place is honest; (2) why a face that rose at the stage is still standing when the next reactor rises there (the lifted face that never settled — the `liftedFaces` map is the start's, the stage's own settle is the chain's). ⚠ `start:reactor-face` is a row of the bottle's `LAYOUT_BLIND`: a real browser names it, so that row no longer excuses the class | **closed 2026-11-17** — both halves by measurement on CI (CPU x4, 8 runs each): the stacked faces 8 of 8 -> 0 of 8 (`2074f161eb`, issue #32), the ceiling 8 of 8 -> 0 of 8 (`27d46f1e77`, issue #25). Specs: `cardReactionDirector.spec` «A RISE THAT COMES BACK AFTER A CUT SEATS NOTHING» · `consoleStartScene.spec` «the start offers itself as a place only where a face can stand» |
| THE MATRIX, FIRST CELLS ON THE CODE OF 2026-11-17 (CI, real browser, seed `fz0`, 606 walks each): plain — **0 defects** · CPU ×4 — **0** · CPU ×6 — **0** · net 1500 ms — **1 NEW: `workspace/beat-rollback/parliament/executing/committed`** («parliament» goes back executing → committed — its answer did not land (refused)) on `parliament-climate-enact` | the monkey's net 1500 pass (run 44190944902, issue #39) | What the walk shows: another seat plays a card, this page still shows the old question for a second and a half, A in the Parliament is answered 400 and the beat's lease puts the frame back — the lease working as designed, said as a defect. WHICH refusal it was the line did not say: «the question had moved on» (`#stale-prompt`) is the designed recovery, an unnamed refusal of an answer the page offered is a defect upstream (invariant 2). So the evidence first: the settle carries the server's own error id (`SubmitSettle.why` — read before the refusal is declared), the line prints it, and its tier is decided by it (`#stale-prompt` → planned; anything else stays a defect). Measure on CI: `gh workflow run Monkey -f seed=fz0 -f perturb=net1500 -f shards=1 -f repeat=8 -f only='^parliament-climate-enact$'` and READ the id | **closed 2026-11-18 by measurement** — CI, net 1500 ms, 8 runs of 8 the same words: «its answer did not land (refused: #stale-prompt)» (run 44209211905, `99ed096ae7`): the designed recovery, counted as planned (issue #39) |
| `animation-hold/ceiling/generation-scene` — «"generation-scene" held for over 35000ms … (leaked hold?) — {phase: income, generation: 0, pending: false}» | the gate's SEED OF THE DAY (`d20261118` · `palladin-short`, 2026-11-18 — the first night the daily seed ran; `fz0` `fz1` `fz3` all GREEN the same night) — issue #40 | **READ by tracing the scene's own steps on that walk:** «seed: armed, phase was idle» — and never «flights». ONE response detected the scene and armed it, and did not commit (staged behind the bot's turns and overtaken — its closure never ran); ANOTHER response's commit ran the seed, which asked only «is a scene armed?»: the phase went to `income`, the scene's BLOCKING hold stood up in front of the next prompt and the feed, and the flights that end it belonged to a response that was not coming — thirty-five seconds of nobody's wait, ended by the registry's ceiling. Not the bottle's: nothing here needs a layout. **THE LAW: a scene belongs to the response that detected it.** `seedGenerationIncomeHold(before, after, event)` takes what the COMMITTING response detected: another response's commit never starts the scene — an arm that never began is over (`superseded`: no phase, no hold), a scene in the middle of its own phrase is left alone; the transport passes its own event through `seedRewardHolds`. | `generationScene.spec.ts` «ANOTHER response's commit never starts the scene» · «the response that armed it, committing itself, plays it as it always did» · the gate on the table: GREEN | **closed 2026-11-18** |
| `start-stranded/confirmed/space` — «the start serves nothing while the server asks «space»» {placementBlock: table-answer, frames: start:committed, firstAct: performing · Poseidon} | the gate's seed of the day (`d20261118` · `hydro-floodgates-mix`) — issue #41 | **READ from the line:** the corporation's first action placed its colony, the corporation ANSWERED (a card reaction on stage), and the server's next question — a placement — is held behind that answer by design (the admission's `table-answer`: «a decision comes to the screen after the reaction, once»). The watchdog asked whether a BLOCKING hold stands or another surface serves, found neither (a reaction chain is not a blocking hold), and at 2.5 s named a strand over a reaction that was still being told — on a real page too, whenever a chain's telling is longer than the confirm. **THE LAW (stage 1 — who owns the wait): a question held behind the table's answer is a beat in flight** — bounded by the chain's own hold and ceiling (a chain that waits on something long of its own drops the block by its own definition, `cardReactionTellsTableAnswer`). `startController.startStrandedNow`: `servedElsewhere` reads `admissionSignals.tableAnswer`. | the gate on the table: GREEN (the walk leaves no class) · the bottle's suites | **closed 2026-11-18** |
| THE TWO-WINDOW PASS (CI, `duo`, seed `fz0`, 606 tables, 2026-11-18 — run 44211073569): `wait-graph/dead-end/surface:card-actions` · `wait-graph/dead-end/admission:host:reveal` · `wait-graph/dead-end/claim:hand` · `notifications/starvation/hand-open…` · `…/resource-transfer…-vp-shares…` · `…/vp-shares…-ma-ceremony-own…` · `start-stranded/confirmed/or` (issue #24 reopened) + a walk failed on it | the monkey's `duo` — the second seat walks its own page, which stands BEHIND the first (issues #44 – #50, #24) | **SIX OF SEVEN ARE ONE FACT — stage 1's own sentence, «a hidden / starved page is a state the judges know»:** the page behind paints a frame a second or none; no motion ends there, no transition finishes, no press comes — and the judges that read the whole screen once a second took it for a page that broke (the wait graph: «a press cannot come»; the feed: «leaked hold»). **THE STANDING WITNESS OF THE PAGE'S OWN PAINT** (`kernel/frameWitness`: `standPagePaintWitness` · `notePageLook` · `pageStarvedNow` — one watch while the game screen stands, rolled at every look of the supervisor, the same arithmetic as every motion's watch): on a page that is not painting a press owed and a visible motion are not dead ends (`waitGraphModel.externalCanCome` — a wait on the SERVER stays the server's), and the feed's starvation escape says `(planned: the page gave the motion …)` (`notifications/starvation-page`, counted). A page that PAINTS is judged exactly as before — the bottle's suites still find every dead end. The seventh (`start-stranded/confirmed/or`, hostBlock `table-answer`) ran on the code before `215f35342b` — the table's answer in flight is already a beat. | `frameWitness.spec.ts` «THE STANDING WITNESS» · «the feed's line on a page that does not paint is PLANNED» · `waitGraphModel.spec.ts` «on a page that is NOT PAINTING» · CI: `gh workflow run Monkey -f seed=fz0 -f perturb=duo -f shards=1 -f repeat=4 -f only='^(red-lawyers|recruitment-no-reserve|septem-win|parliament-live-outcome|venus-trade-unity-bonus-2p)$'` (run 44229047077 — its verdict closes the row) | **closed 2026-11-18 by measurement** — run 44229047077: 20 walks of the five tables under `duo`, no defect class, no failed walk; the feed's line there is `notifications/starvation-page` (planned), the dead ends are gone (issues #44 – #50, #24) |
| `wait-graph/overdue/flow:chairman-quest` — «overdue flow:chairman-quest (chairmanQuest) — past its 30 s bound — standing 32 s» | THE BOX's first pass of the night (`fz3`, plain, 606 walks on the GPU machine — the only defect class of that pass) · `arwind-chairman-quest` | **READ in the code the line names:** the quest stands on the table's QUESTION («ОТВЕТ СТОЛА» — where the step's unit goes): the pick is the player's, and the director lets its hold go for that very reason («no animation hold stands over a decision») — while the flow's wait source still said «a motion, thirty seconds» for every beat that is not `done`. **WHO IS WAITED FOR DECIDES THE WAIT:** `chairmanQuestFlow.awaitsPlayer` (the seat's pick, the table's question — mirrored from the director's own two flags) makes the wait the PLAYER's: unbounded, a dead end only when nothing on screen accepts the press; the beats in between stay the flow's bounded motion; the node carries its beat as `detail`, so the line names where it stood. | `chairmanQuestFlow.spec.ts` «the quest as a wait» · CI: `gh workflow run Monkey -f seed=fz3 -f shards=1 -f repeat=4 -f only='^arwind-chairman-quest$'` | closed 2026-11-18 (the CI repeat confirms) |
| THE MATRIX HAD NO «HIDDEN TAB» — the stage's exit names it, and no pass walked the first player's own page going behind another and coming back | the stage's own exit row (§ 8), read against the monkey's knobs | `TM_E2E_MONKEY_HIDDEN=1` · `perturb=hidden` (Sunday 19:13 UTC): ≈ 1 press in 30 the page goes behind another for a seeded 3…20 s and comes back (`consoleStart.awayFromConsole`); the walk's log carries the page's own word — `AWAY(<ms>·<visibilityState>·starved|PAINTING)`, read off `__conWaitGraph().pageStarved` (the state the judges read). A spell logged PAINTING was no perturbation. | `e2eDriverGuard.spec.ts` (no new sleep, no frame clock in the driver) · CI sample run 44240483948 | **the first form was found out by its own log** — CI's sample (run 44240483948): 60 spells of 101 logged PAINTING, `visibilityState` `visible` in all; the whole `fz0` cell walked that way (run 44243952510, 0 defects) proves nothing. **Remade IN the page** (`tests/e2e/pageAway.ts`, `c4d08a6269`): the frame queue is held, a hidden tab says so — the bottle's stream, number for number. Open: the sample on the new form (run 44256570677), then `fz0` · `fz1` · `fz3` |
| THE JUDGE's OWN CLOCK — `wait-graph/overdue/*` measured `now - since` whatever the node bounded | READ in the code while the `hidden` perturbation was being built (stage 1's first sentence, not a walk's line): `waitGraphModel.judgeWaitGraph` | **A BOUND ON THE CLOCK OF THE THING IT BOUNDS:** `boundClockOf(node)` — a wait for the SERVER alone runs on the wall clock (the wire does not sleep with the window); every other wait (a motion, a press, a wait on other waits) runs on the PAINTED clock. The registry books the span of every tick taken on a page that is not painting (`WaitWorld.pageStarved`) to every wait that stood through it (`WaitNode.unpaintedMs`, keyed by the run `id@since`, session state `wait-graph-unpainted`); `stoodOnBoundClock` is what `overdue` reads. | `waitGraphModel.spec.ts` «a bound over a motion runs on the PAINTED clock…» · `waitGraph.spec.ts` «a motion's bound does not run while the page does not paint» · the `hidden` pass on CI (`gh workflow run Monkey -f perturb=hidden`) | closed 2026-11-18 (code + specs); the `hidden` matrix cells are the measurement |
| THE BOTTLE WALKS THE PAGE NOBODY LOOKS AT — `TM_BOTTLE_MONKEY_HIDDEN=<n>` (the `hidden` perturbation, deterministic, on the laptop) | the CI cells of `hidden` stood in the account's queue for hours; the bottle answers in half an hour | `BottleClock.advanceUnpainted` — no frame runs (queued `requestAnimationFrame` callbacks stay queued), a timer wakes on a whole second; `bottle.away(ms, hidden)` — `hidden` says so through the document (`visibilityState` + `visibilitychange`), `behind` does not; `monkeyWalk` `awayEvery` (its own stream `<seed>:hidden`, a step `away` — replayed and shrunk like any other). **AND THE GATE NO LONGER SAYS GREEN OVER TABLES NOBODY WALKED:** a walk the bottle could not make (`status: 'harness'`) is RED «N table(s) were not walked» (14 of 20 walks of the first slice died on the harness's own line under a green gate). | `consoleBottle.bottle.ts` «4a · a page that is NOT PAINTED» (the clock, GSAP, the document, the page's own word) · the pass: `TM_BOTTLE_MONKEY_HIDDEN=30 npm run gate:freeze -- --seed fz0 --skip-replays --shards 9 --parallel 3` — 606 walks, 35 147 presses, **5 NEW classes on 6 tables**, each a row below | closed 2026-11-18 (the instrument) |
| `notifications/correlation-ceiling/unknown-no-holders-in-the-last-read` — «correlation 9 stayed open for over 90000ms … held by unknown» | the bottle's `hidden` pass (`fz0`) · `parliament-heat-enacted`, `parliament-biodome-recap` — and NOT the perturbation's: the same table walked plain with a long last word names it too (the away spells only made the walk long enough to meet the ceiling) | **READ in the page's own passes** (`msgs=6 events=0 … preparing=[9]` from the seed on): THE STREAM-SKEW GUARD. A table restored with a journal and an empty event stream (in the field: a game loaded from its save) gives the guard «a header whose chain has no events — maybe the pair of reads is skewed» on every pass, forever: the header stood in PREPARING for the whole ceiling and was then presented, a minute and a half late, as news. **A SKEW LASTS ONE PAIR OF READS** (`skewBook`): the reads after the first sighting were made after the header was read — a chain still event-less in `SKEW_CONFIRM_READS` of them has no events. A live hold then releases; a hold that began at the silent seed was old news and is dropped (unless the previous session's ledger says it was never delivered). The ingest's books are declared session state (`notification-ingest` — the file's undeclared module state 4 → 0). | `consumerDeliverySequences.spec.ts` G1c · G1d · G1e (red with the settle off) · the bottle: both tables, plain and `hidden`, a 100 s last word — no line | closed 2026-11-18 |
| `notifications/correlation-ceiling/prompt:projectcard@blue` — «correlation 21 stayed open … (leaked open chain?) — held by prompt:projectCard@blue» | the bottle's `hidden` pass · `field-start-sbp-triton` | **READ off the server's own answer** (the chain's journal, its events, its holders): Ecology Experts' play, open on the viewer's own «play a card» step, unanswered for a minute and a half. **WHO HOLDS IT DECIDES:** a chain the server names as held ONLY by a player's prompt is that player's time (the action menu never carries a chain — `Player.takeAction`); released at the ceiling its card would present half a story and freeze, and what the answer pays afterwards would have no channel. It stays held, said once per ceiling as PLANNED (`notifications/correlation-player`, the holder by name — PL-297's evidence is kept); a chain held by a deferred action, or by nobody, is released as before. | `notificationState.spec.ts` «a chain held ONLY by a player's prompt…» · the bottle: the table names the planned line, no defect | closed 2026-11-18 |
| `wait-graph/overdue/admission:host:presentation` — «host held by presentation — past its 35 s bound — standing 58 s» | the bottle's `hidden` pass · `price-fold-bot-second` | **READ on the page:** the bot's turn card («Turn finished · MarsBot · You lost plants −5», flow-holding) stands on screen; its lifetime in the product is the END OF A CSS ANIMATION (`ConsoleNotificationCard.vue` `@animationend`), and the bottle runs none — the card never expires there, and a walk made longer by the away spells meets the bound. (My first reading — «the player has the turn review open» — was WRONG by the node's own target and was taken back: evidence first.) THE BOTTLE'S BORDER, not the game's — and the stage's exit says the blind list only shrinks: owed is a stand-in for a CSS animation's end on the bottle's clock (`bottleDom.ts`), which will also let every bottle walk past a holding card as a browser does. | **THE STAND-IN** (`bottleDom.ts` § CSS lifetime): an element standing in the DOM with an INLINE `animation-duration` gets one `animationend` that long after it was first seen, on the bottle's clock, in a frame (on a page that is not painted the end waits for the page to come back); never when it left or is not displayed. `consoleBottle.bottle.ts` «4b». THE TWO WHOLE PASSES ON IT (seed `fz0`, 606 walks each): plain — GREEN, 0 NEW against the baseline; `hidden` — GREEN, 0 NEW (the five classes of the first pass are gone; what is named is the baseline's own five). | closed 2026-11-18 — the blind list did not grow |
| `start-shadow/finding/held-long/game/beat/played-hero` (`field-start-deploy-param`) · `start-shadow/finding/disagree/queue/step` (`venus-trade`) | the bottle's `hidden` pass | **READ in the walk, step by step:** both findings were confirmed IN THE MIDDLE OF A SPELL AWAY — a card's play scene holding the action menu while the page stood behind another window (the scene cannot end there), a step still leaving while the tab was hidden. The shadow's ten and three seconds ran on the wall — and a confirmed finding is CURED (`runStartDirectorCure`): a healthy scene would have been taken down for the player to come back to. **THE CONFIRM RUNS ON THE PAINTED CLOCK:** a confirm that comes due over a span the page did not paint through (`watchFrames().starved()`) is no evidence — it starts again and judges the screen the player is looking at (`startShadowLog.unpainted` counts them). | `classReplays.bottle.ts` «the start's shadow does not judge a span the page did not paint through» × 2 tables (red with the re-arm off) | closed 2026-11-18 |
| THE BOX's TWO-WINDOW PASS (`fzn-fz0-duo`, 606 walks, 68 400 presses — on the snapshot of 00:48, BEFORE `01cf52b6b3`): 8 classes | the box, 2026-11-18 09:15 UTC | seven are the family the page's own paint closed (`notifications/starvation/*` × 3 · `wait-graph/dead-end/*` × 3 · `start-stranded/confirmed/or`) — the page behind, starved to a frame a second (`[long-frame] 1016ms — NATIVE` every second of its walk), read by judges that did not know it yet. THE EIGHTH is an EPISODE: `liveness/stall/presses-no-effect/externaldraw/parliament:committed/deaf` on `parliament-climate-enact` — the FIRST seat's page (the one behind), the server asking `card / externalDraw` under `parliament:committed`, nothing serving it, three presses, 21 s, the ladder to `phase-root-park`, «recovered after 24 s». | the same table, seed and perturbation on the CURRENT code (`3c436df80c`, the box, `--repeat-each=4`): 4 of 4 clean — no record at all, the page behind still starving (36 long-frame lines in a walk) | **not reproduced on the current code**; the whole pass again on it is queued (`fzn2-fz0-duo`). If it comes back there: the arbiter is the one judge that still does not read `pageStarvedNow`, and a duo harness whose second seat is a TAB of the same window presses a page no player could press (two seats are two windows) — both are written here so the next reader does not start from zero |
| `transfer/surface-folded/birth/stock/titanium` - «surface folded under its token — the birth of stock:titanium off div.pcard.pcard--theme-resolution (section.con-parl.con-ws faded)», and the walk failing on it (issues #52, #53) | CI's `fz3` · CPU ×4 · `arwind-sitting-win-solo` (run 44280240959); the box, the same seed and throttle: 2 of 6 | **READ in the transfer's own trail** (the walk now files the page's state when this line fires): the reward's take is `[steel, titanium]`; run 4 flies the steel (born painted, landed 43704), run 5 starts 50 ms later and its token is born UNPAINTED. The Parliament pays IN TURN — a run a wave — and between two waves its surface carries no registered token: the B owed since the steel left (`collapseWorkspace` waits on `surfaceClear`) ran in that gap. **A SERIES OF RUNS IS ONE DEBT OF ITS SURFACE:** `oweSurfaceTokens(host, surface)` / `settleSurfaceDebt(host)` — the host says once that it has taken a series, and `surfaceHoldsTokens` answers for it until the last record has landed (or the take was flushed); the Parliament's reward declares its take (`takeOwedRewards(surface)`). Every fold that asks `surfaceClear` is covered at once (the collapse, the conclusion). Another host that pays in several runs would name the same class — it declares its series the same way. | `transferSurfaceClear.spec.ts` «a host that pays IN TURN holds the surface between two of its runs» · `parliamentRewardBeat.spec.ts` «the surface the waves leave is held from the take to the last landing» · the box, the same table under CPU ×4: 10 of 10 clean (2 of 6 before) | closed 2026-11-18 (the CI repeat is the proof the issue names) |
| `wait-graph/cycle/announce:parliament:genN/question:parliamentphase/surface:parliament` — IN THE FIELD (Sentry `TERRAFORMING-MARS-T`, the box, release 1.2.3327): twice in one game of the owner's, generations 1 and 3 — «cycle … standing 2 s», then «cure cycle … through «announce-serve» — acknowledged parliament:gen3 — «parliament» stands and serves it in place» | Sentry, 2026-11-18 13:34 and 13:46 — the road the row of 2026-11-14 above left to the net («a flow beat born while its workspace ALREADY stands — no road to it is known») | **READ in the kernel's trace of the event:** `open frame:parliament#78` 3.3 s before, in `browse` — the player opened the Parliament from the wheel while the last seat finished the generation; then the sitting's question arrived, its flow beat was born HELD inside its own workspace (nothing to open, nowhere to show a plate), and the screen stood until the graph confirmed the cycle and its door acknowledged the beat. **THE LAW WRITTEN THEN, NOW BY CONSTRUCTION:** `consoleMandatoryGate.flowBeatServedInPlace` — a held FLOW beat whose workspace stands on stage (a live frame, its scene showing — never a parked one) is acknowledged at that edge (`mandatoryController.flowBeatInPlace` → `whenFlowBeatInPlaceChanges`). A task beat keeps its plate. | `consoleMandatoryGate.spec.ts` «a held flow beat whose workspace ALREADY STANDS on stage is served in place» · `classReplays.bottle.ts` «the Parliament is ALREADY OPEN when the sitting begins» (`eden-alliance-enact-remote`: the wheel, THEN the last pass — red with the edge off: the cycle and its cure; green with it: no plate, no line) | closed 2026-11-18; resolved in Sentry in the release that carries it |
| `notifications/starvation/hand-deliverynotification-only` — «1 queued event(s) held behind an ANIMATION hold for over 12000ms — delivering anyway (leaked hold: hand-delivery[notification-only])» | the bottle's `hidden` pass on a fresh seed (`fz5` · `sagitta-start`); not the perturbation's — the away spells only shaped the walk | **READ step by step** (the holds of the page at every press): no hold at all for the 25 s before; `hand-delivery` begins, and under five seconds later it is «held for over 12000 ms». The escape's clock (`queueBlockedSince`) started with ANY block — here a backlog standing behind a surface the player was reading — and only its LAST check asked whether the block is an animation's: a cinematic that began was at once a leak twelve seconds old, the backlog was delivered over its first frames and the hold was filed. **THE CLOCK OF THE THING IT BOUNDS:** the twelve seconds run only while the block's reason is `animation`; any other block (a player's time) leaves the clock at nothing. | `consoleForegroundWatchdog.spec.ts` «the clock starts when an ANIMATION takes the block over» (red with the reset off) · the bottle: the same walk names nothing | closed 2026-11-18 |
| `liveness/stall/presses-no-effect/externaldraw/parliament:committed/deaf` — IN A REAL BROWSER (the bottle's baseline holds the same key for `parliament-sponsored-eight` as its own blindness — that row says nothing of these): «stall (presses-no-effect): 33s without progress, 4 presses; asked: card; task: externalDraw; top: parliament:committed; holder: deaf», then the ladder — `stack-home: home from parliament`, `phase-root-park` — «recovered after 36s» (issues #54, #57) | the nightly `Monkey` (it came eight hours late), THE SEED OF THE DAY `d20261118` · `parliament-research-enact`, plain; and the box's two-window pass, `fz0` · `parliament-climate-enact` | **READ on the frame the walk filed when the net fired:** the screen is «ИНФОРМАЦИЯ › PLAYER2 — Состояние соперника — только просмотр»: the player opened the information screen over a Parliament whose resolution had just asked them to take drawn cards, and reads it. On a frame past its commit the arbiter judges every B a handler TOOK as owed a collapse — except over a surface of its own that takes B by its own contract; that list (`.con-reveal … .con-journal, .con-sys …`) did not hold the information screen. Four B's inside it were four presses with no effect: a stall, and a cure that took the Parliament down under a player who was reading. **WHO OWNS THE WAIT:** `consoleLiveness.PAD_OWNING_OVERLAYS` — the list by name, each row with its reason, now with `.con-info` and the opened turn review `.con-bot-review`; the supervisor asks it. | `consoleLiveness.spec.ts` «the surfaces that own the pad over a standing frame» (the rows, their reasons, no dead row) · CI: `gh workflow run Monkey -f seed=d20261118 -f shards=1 -f repeat=6 -f only='^parliament-research-enact$'` | closed 2026-11-18 (the CI repeat is the proof) |
| THE SEED OF THE DAY's other three (the nightly `Monkey`, `d20261118`, plain — run 44295922941): `wait-graph/dead-end/admission:host:reveal` (`red-lawyers-tr-first`, issue #47 reopened) · `wait-graph/ceiling/card-reaction:decision-clear` (`parliament-urban-enacted`, #55) · `wait-graph/ceiling/quiet:board-beat-drain` (`parliament-openip-enacted`, #56) | CI, 2026-11-18 — each read on the frame the walk filed when its line fired | **ONE LAW, three judges that did not know who was waited for.** ① #47: «Получена карта» stands in the Parliament with «A Взять · B Взять всё» on the bar, over the played card's transient beat — the world's one «accepting» is false there, and the graph read a press being offered as one that «cannot come»: a `player` target may carry `accepts` (a surface of its own stands and takes it), and the reveal's admission says so while `.con-reveal` is mounted. ② #55: the chain's wait for the decision at the centre is the PLAYER's, and its bound is its honest end by nature («past the bound it plays») — declared `target: 'player'`, `planned`. ③ #56: the fullscreen viewer open over a draw the player had not taken — the drain's «console quiet» cannot come while the player reads; `QuietWaitOpts.heldByPlayer` says so at the ceiling (the code beside it already knew: «a reveal STANDING for the player is not a wedged story»). | `waitGraphModel.spec.ts` «a press whose OWN surface stands on screen can come» · `ceilingWait.spec.ts` (both forms of `planned`, already pinned) · CI: `gh workflow run Monkey -f seed=d20261118 -f shards=1 -f repeat=6 -f only='^<table>$'` for the three tables | closed 2026-11-18 (the CI repeats are the proof) |
| `animation-hold/ceiling/scale-step-rating` · `wait-graph/overdue/ceiling:scale-step-rating:stage` — «"scale-step-rating" held for over 35000ms … (leaked hold?) — {phase: waiting, due: false, owed: true}», then «overdue ceiling:scale-step-rating:stage#2 — past its 32 s bound» standing to the end of the walk | the bottle's `hidden` pass on a fresh seed (`fz7` · `venus-bonus-inspection`); the same walk PLAIN with a longer last word names it too — not the perturbation's | **READ step by step:** a rating is owed; the player opens «Награды» (and the information screen over it) and sits there — the board the rating waits for is theirs to uncover. ① The hold's ceiling counts from the SEED, the story's due from the moment the run reaches its stage wait (14 s later here): the ceiling came first and read «leaked hold?». **WHO IS WAITED FOR:** the hold says `heldForPlayer` while it waits under a board that is not watchable — its line is the planned one. ② The expire ends the beat by `resetScaleStepRating()`, which bumped `epoch` — a PLAIN counter read inside the stage wait's reactive watcher: nobody woke, the watcher never said «abort», the wait's node stood in the graph for the rest of the game (invariant 17's latch, in a third place). **THE ABORT IS A REACTIVE EDGE:** the reset nudges the watcher it leaves behind. | `scaleStepRating.spec.ts` «a rating waiting under a board the PLAYER keeps covered is the player's wait — and a reset ends the stage wait, at once» (red with the nudge off) · the bottle: the walk names the planned line and leaves no node | closed 2026-11-18 |
| A DEFECT THE REPORT COUNTED AND DID NOT NAME — «records 9 · of them defects 1», no DEFECT class, nothing filed, the gate green | CI, `fz3` · `reload` (run 44342549205, 606 walks) | **A HOLE IN THE NET's OWN REPORT.** One class can be read at two tiers (the same line is an honest wait or a defect by who owned the wait — `shapes.ts` `read`), and `monkey-report.mjs` gave a class the tier of the FIRST record met, in the order of the files: the defect of `parliament-bot-vote` stood behind a planned record of `field-hydro-terminal`. **THE LAW: a class is as bad as its worst record** — the tier rises to the worst record's, `first` (the re-run) is the first record OF THAT TIER, `tiers` says how many were read at each; the same for a net's shape and for what spoke inside an episode. The gate (`gateVerdict`), the diff and the filer read that tier, so all three were blind the same way. Spec `monkeyReport.spec` («A CLASS IS AS BAD AS ITS WORST RECORD»). The matrix's earlier cells were read by `totals.defects` (counted per record), so their zeros stand | **CLOSED** — every cell re-run from here names it |
| `presentation-ledger/story-due/board-beat-park` — «story «board-beat-park» degraded after 30s — the release edge never came — {watchable: false, watchableSeen: true, coveredBy: [section, workspace], pending: true, held: [oceans]}» | CI, `fz3` · `reload` · `parliament-bot-vote` (the record the row above hid) | **READ, and the line could not say whose wait it was.** The player sat in the Parliament with an ocean parked; some look of the 30 s window saw the board, so the row read «seen and not told» = defect. But the drain re-parks BY DESIGN when the board is covered again before its settle (`BOARD_BEAT_SETTLE_MS` after a leaving surface): a board the player CROSSED and a board that stood open while no drain ran are the same line. **THE DRAIN IS THE WITNESS** (`boardBeatPark.ts` `parkWindow`): the diagnose now carries `looks` (seen/all), `drains` (opened in the window), `coveredAgain` (ended «covered again before anything released») and `coveredAgainBy` (who covered it). **THE TIER (`storyCoveredByPlayer`):** an honest wait only when every cover is the player's AND the board was never seen — or every drain the window opened was covered again by the player's own covers; seen with no drain opened, a drain neither released nor covered, a cover of the game's own scene — a defect. Specs: `boardBeatPark.spec` (a crossed board; a board that stood open; a scene's cover), `diagnosticsCause.spec` | **CLOSED on the evidence** — the same walk on CI with the drain speaking (run 44360353813, `fz3` · `reload` · `^parliament-bot-vote$` ×20): 20 of 20 read `looks: 1…2/120 · drains: 1 · coveredAgain: 1 · coveredAgainBy: [section, workspace]` — the board was seen for one or two looks of a hundred and twenty (under half a second), the one drain it opened was covered again by the player's own section and workspace before its settle. The player crossed the board; the wait was theirs (tier `planned`, as the report of that run reads it) |
| `console-foreground-watchdog/expired/animation:board-beat-drain-animation:scale-step-rating-…` · `console-foreground-watchdog/expired/animation:resource-transfer-admission:presentation-admission` — «the foreground claimed to be busy with NOTHING rendered — expired animation:board-beat-drain, animation:scale-step-rating, admission:presentation, admission:anyAnimation» | CI, `fz1` · `duo` (run 44353345719; issues #64 · #65) — `aerospace`, `project-eden-wg` | **READ in the walks:** both are the page BEHIND — `[long-frame] 1016ms — NATIVE` every second of the walk (28 and 32 such lines), and beside one of them the transfer's own ceiling already says «(planned: the page gave the motion 413 of 1780 ms…)». The watchdog was a judge that did not know it: its grace for an animation hold (`ANIMATION_STALL_GRACE_MS`, 20 s) ran on the WALL, and a 2 s scale story on a page that paints a frame a second stands a minute. **THE LAW (the stage's own): a hold's age is counted on the clock of what it holds for — frames.** The time a pass found the page not painting while an animation hold stood is not the hold's age (`noteUnpaintedPass`), and on such a page the rule is not judged at all — a hand-off of one tick takes many there, and nobody is looking; what is truly stuck is cured three passes after the page paints again. The verdict comes down as a term of the pass (`WatchdogPass.pageStarved` ← `frameWitness.pageStarvedNow`). Spec `consoleForegroundWatchdog.spec` (a minute behind another window: nothing expired, the hold young when the page returns, a leak past the grace ON A PAINTING PAGE still expired; a claim with no hold behind it likewise) | **CLOSED**; the cell is re-run on this code |
| `wait-graph/dead-end/hold:resource-transfer` — «dead-end hold:resource-transfer (blocking) — motion:resource-transfer cannot come — standing 17 s», cured through `hold-expire` | CI, `fz3` · `duo` (run 44365152554; issue #67) — `robotics-factory-one`, the FIRST seat's page | **READ in the walk:** the page behind — a long NATIVE frame every second up to 313.8 s; «still hold — resource-transfer[blocking] stand 6s with nothing moving» at 314.4 s; the dead end at 317.4 s. The graph's rule already lets a motion come on a starved page — but the STILL SPELL was collected while the page did not paint (between two births of a wave no tween exists at all there), and it was held against the motion the moment the page was looked at again. **THE LAW (the stage's own): stillness is counted on the painted clock** — `motionWitness.observeStillHold(…, starved)`: a starved look restarts the spell, the graph is fed no stillness from a page nobody is looking at, and a hold that is truly stuck is named `STILL_HOLD_SHADOW_MS` of painted stillness after the page returns. Spec `motionWitness.spec` | **CLOSED** — the same table, seed and perturbation on `758834d04c`, 8 walks (run 44379060646): no defect record; the wave's waits end on their own ceilings, read as planned |
| `start-stranded/confirmed/or` + `start-shadow/finding/disagree/game/step` — «the start serves nothing while the server asks «or»» {frames: start:committed, colonies:browse; hand: docked/colonies; flowStage: preludes; blockers: otherPromptStands, nestedFrame}, then the shadow's «cure release» 1.6 s later; the harness failed the walk on it | CI, `fz3` · `duo` (run 44365152554; issues #24 reopened · #66 · #68) — `parliament`, the SECOND seat's page, which is the one IN FRONT (no long frame of its own) | **NOT the starved page — a hosted step past its own prompt.** A prelude's colony grid stands on the start; the press that builds answers the start's last question, the server asks the action menu, and the grid is still there 2.5 s later. `startServing.hostedStepServes` knows ONE transit — the hand's own opening / gathering; a hosted WORKSPACE has none, and the line could not say whether the grid was still paying its build (an in-surface wave holds the FEED only: no blocking hold says it) or was left standing. **THE EVIDENCE FIRST:** the line now carries `transfers` (wave / in-surface), `holds` (every live hold, any scope) and `refused` (the last conclusion refused: which workspace, by which named hold, how long ago) | **OPEN — reproduced 8 walks of 8** (run 44379060646, on `758834d04c`): `transfers: none · holds: [] · refused: null` — NOTHING of the step is in flight: the grid is at rest. By the code it is not a flow's step at all: a flow's colony pick is anchored to its `prompt` and stands past browse, while this one is `colonies:browse` — the frame of «the player goes to a screen» (`enterWorkspace`, anchor `always`), which stands OVER a phase root as an OVERLAY. The start does not yield its scene to it (`workspaceHostYieldsScene` answers for `scene` steps only), so two full surfaces stand at once and the line cannot say WHICH THE PLAYER SEES: their own colony rail over a finished start (their wait — and the watchdog, the shadow and its «cure release» are then wrong to act), or the start painted over it (a dead screen with the pad in the rail — a defect of the yield). A law written before that is known would be a guess: it was written, and withdrawn. **THE SECOND EVIDENCE:** the line carries `above` (`kind@anchor/overlay·embed`), `visible` and `painted` (the surface on top at five points of the screen, read off the page). **AND IT SAID (run 44389231809, 3 walks of 3): `above: ["colonies@always/overlay"] · painted: .con-colonies` at all five points** — the player sees their OWN colony rail; the guess made from the stylesheet (the start's fixed layer paints over it) was wrong, and the line is what said so. **THE LAW (the stage's own — who is waited for decides the wait): THE PLAYER'S OWN LOOK OVER THE START IS THE PLAYER'S WAIT.** `consoleWorkspaceStack.hostCarriesPlayersLook` — nothing but screens the player went to themselves stands on the host: «the player goes to a screen» over a phase root leaves exactly one shape (an OVERLAY, anchored `always`, in `browse`; a flow's step nests INSIDE the host, anchored to its prompt or past browse). The watchdog (`startServing.hostedStepServes` — `playersLook`) reads it as served; the shadow (`startDirector.actualStartOwner`) reads it as the player's choice, exactly as a parked task — never judged, and never «cured» by releasing the start from under what the player is reading. The look gone, every rule stands as before. Specs: `startServing.spec`, `startDirector.spec`, `boardTakeableFromStack.spec` («hostCarriesPlayersLook») | **CLOSED** — the same table, seed and perturbation on `753ed426c0`, 4 walks (run 44392603114): 4 of 4 passed, no record at all (it was 11 of 11 failed) — the start ends by itself once the player closes the look. Issues #24 · #66 · #68 closed |
| `invariant/broken/pad:owner-not-mounted:taskhost` — ««taskHost» owns the pad and is not mounted — two presses in a row went to nobody» | CI, `fz3` · `cpu4` · `special-permit-locked` (run 44425253100, issue #70) — the first cell after the tier audit made the line audible | **READ in the walk:** a press, a 1.2 s frame, then two presses 1.65 s apart that reached nobody. The pad's ladder reaches the task host's rung on fewer terms than the host's own `v-if` has (stage 2's map: the two were to be «in lock-step» and are not), so a press that arrives while the host is DELIBERATELY held was counted against an owner «not mounted». **THE LAW: a held owner is held BY NAME** — `routerController.taskHostHeldBy` (the first term of `taskHostRendered` that holds it); the pad says `«taskHost» owns the pad and is held (<reason>)` once and files nothing; the invariant is left for an owner the state says stands and the tree does not hold. (The copies become ONE in stage 2 ②; until then the hold is named.) | **CLOSED** — the same table, seed and perturbation on `9025a520df`, 20 walks (run 44438213459): 20 of 20 print `«taskHost» owns the pad and is held (held-for-workspace)` — the sitting's ask waiting for the field to open, the beat absorbing the press by design — and none has a defect record. Issue #70 closed (and #69, the bracket's false class: `fz3` · `reload` on the fix names no record of it) |
| SIX CLASSES OF THE BOTTLE's GATE UNDER THE AWAY PERTURBATION — `fz4` (606 walks), then `fz5`: `invariant/broken/dock-accent:leaked-lease:{hand-open,hand-intake,hand-filter}` · `wait-graph/ceiling/deck-pick:deal` · the pad's class above · `wait-graph/ceiling/remote-placement:watchable-board` | the bottle (`tm-fz-gate`, on `fabc733854`) — the first night the audit's new doors were walked with the page away | Two were closed by code already (the bracket of a planned reason; the pad). **The dock accent:** a six-second timer on the WALL over a presentation that runs on FRAMES — every open of the hand behind another window «broke» an invariant. **THE LAW (it is `invariant.ts`'s own, now kept): a bound over a MOTION is a ceiling wait, which reads the frames — never an `invariantBroken` behind a bare timer.** The lease's ceiling is `dock-accent:<label>`; the hydro marker's claim net (`hydro-marker:claim`) was the same construction and took the same cure. **The deal:** shrunk to six steps (`TM_BOTTLE_MONKEY_SHRINK`), and the away spell is NOT its cause — plain time names it: «WG Project» from the hand opens a pick of three preludes on a stage that cannot be measured, the batch arrival «hands over immediately instead of faking a flight» and stood on its nine-second safety (nobody calls `notifyPayload` for a payload that is already there); the deal's ceiling ended it at eight — an empty row and a shut pad. On a real page the same stands behind any unmeasurable stage (a zone still folded, a workspace parked under the deal). **With the payload here and no stage to fly on, nothing is owed: the hand-over is the next task** (`consoleBatchArrivalMotion.runBatchArrival`). Until the audit made the deal's ceiling a wait of the graph this was a note nobody read — the audit's first catch of a real stall. Replay `classReplays.bottle` (the pick takes the pad three seconds after the play), `batchArrivalUnmeasurable.spec`, `consoleDockAccent.spec` | **CLOSED in code**; the bottle's `hidden` gate is re-run on it (`fz4 … fz7`) |
| `transfer/surface-folded/touchdown/card-resource/fighter` — «surface folded under its token — the touchdown of card-resource:fighter@Arwind Inc. into div.pcard__res (section.con-parl.con-ws gone)»; the harness failed the walk on it | CI, `fz0` · `duo` (run 44440036867, on `9025a520df`; issues #72 · #73) — `arwind-chairman-quest-solo`, the page BEHIND (a NATIVE frame a second) | **READ in the walk:** «ceiling transfer:touchdown … (planned: the page gave the motion 33 of 1780 ms)», and three milliseconds later the sentinel. The token never left its source — the flight's safety absorbed it where it stood (`caughtUp: 'unflown'`) and booked its end as `lost`; the sentinel read `lost` as «the destination vanished», at a moment when the surface may have folded BECAUSE that end settled its debt. Whether a verb folded the Parliament DURING the starved flight (the collapse waits — R16; a dozen other ways off the stack do not) the line cannot say. **Two changes, neither a guess:** a token that never left its source approaches no destination — its flight's ceiling line carries the verdict, the touchdown sentinel is not asked; and **THE FOLD IS WITNESSED WHERE IT HAPPENS, in shadow** (`consoleResourceTransfer.witnessFrameLeft`, asked at the stack's own mutation with the surface still in the tree): a frame that leaves the live stack while its surface holds a token's end or an owed series is named with the VERB that took it (`workspaceLastVerb`) — class `transfer/frame-left-holding/<kind>`, tier `info`, counted in every walk. Spec `transferSurfaceClear.spec` | **CLOSED (2026-11-19, issue #72).** The witness named the verb — `closeWorkspaceRoot:parliament › truncate:0`, the conclusion itself, six walks of ten under the two-window pass (run 44524633499) — and ONLY on the page behind: 2424 walks on a page that paints (the confirming pass's three plain cells and CPU ×6) never printed it. On the page behind the token had not been BORN (a page that does not paint starts no flight): nothing flew into a folding surface, the conclusion went on with the game, the token was absorbed where it stood. **THE VERDICT FOLLOWS THE PAGE:** the witness's line is `planned` on a page that does not paint (it says so) and a DEFECT on one that paints — the fold's sentinel in its final form, asked where the fold happens, with the verb in the line. (The same cell: #71, the dock accent's lease on the page behind — closed by `8c7e40424d`; and one shard lost its runner, 38 tables not walked — the cell is re-run in the tail) |
| `presentation-ledger/story-due/board-beat-park` · `presentation-ledger/story-due/scale-step-rating` — «degraded after 30s — the release edge never came — {watchable: true, …, draining: true, held: [temperature]}» · «… moves: [temperature:1→-26 … marker={moving: true}]» | CI, `fz1` · `duo` (run 44447967288, on `186989ae4f`; issues #74 · #75) — `info-dossier-rich`, the page BEHIND | **READ in the walk:** the same scene's ceiling stands beside them, already planned — «the page gave the motion 3375 of 32138 ms, 32 frame gaps over 500 ms». The ledger's due ran on the WALL; the scene that releases a story — the board beat's drain, the marker's walk — runs on frames, and thirty seconds of a page nobody looks at gave it three. **THE LAW (the stage's own): a story's due is judged against the frames the page painted** — every owed story carries a watch from its first owe (the frame witness's one loop; it rides the story's scope), and a story that comes due on a page that did not paint says `(planned: the page gave the motion N of M ms …)`; on a page that painted it is the defect it always was. Spec `presentationLedger.spec` | **CLOSED** — the same table, seed and perturbation on `7b70efc71d`, 8 walks (run 44456478446): no defect record in any; the one story that came due on the page behind reads «(planned: the page gave the motion 3020 of 30107 ms, 30 frame gaps over 500 ms …)». Issues #74 · #75 closed. The same cell is the measure's second reading in a real browser — § 8 |
| `wait-graph/overdue/ceiling:remote-placement:watchable-board` — «overdue ceiling:remote-placement:watchable-board#4 (consoleRemotePlacement: covered by reveal) — past its 20 s bound — standing 22 s» | the nightly freeze gate, the bottle on CI (run 44456662965, seed of the day `d20261119`, issue #76) — `wg-project-short-deck` | **Shrunk to eleven steps** (`TM_BOTTLE_MONKEY_SHRINK`): the viewer stands on cards they have not taken, another seat's tile is owed to the board, and a sitting has promised to yield for it — the landing's wait is KEPT, sixty seconds instead of twenty, by design (`BOARD_WAIT_KEPT_MAX_MS`). Its node in the wait graph was declared with the short bound and never told otherwise: the judge named a wait that was keeping its word. **THE LAW: the node's bound is the wait's own bound at every look** — `CeilingWait.bound(maxMs)` (the ceiling line names the bound the wait ended on); the board's wait says which of its two bounds stands at every look of its poll. Spec `ceilingWait.spec`; replay `classReplays.bottle` (the eleven steps, the cards not taken for thirty seconds: no «overdue») | **CLOSED** — the gate's own job on the same seed and table (run 44465386072, on `1193ada539`): GREEN, no class the baseline does not hold. Issue #76 closed |
| `presentation-ledger/story-due/board-beat-park` — «… {watchable: false, watchableSeen: true, looks: 3/117, drains: 0, coveredAgain: 0, coveredBy: [section, workspace], held: [oceans]}» | THE BOX, the plain pass with a GPU (`fzr-fz0-none`, the snapshot of `b6e27a7ed1`, 606 walks — its one defect record) — `parliament-bot-lobby` | **READ, and the line could not say why a board that was seen opened no drain.** The player sat in the Parliament with an ocean parked and crossed the board for three looks of a hundred and seventeen; the drain the shell registers is GATED (the board's own scene settling, a reveal above it, cards in transit — `placementController.drainBoardBeats`), and a gated re-drive left no trace in the window: «seen, no drain» read as a wedge. **THE GATE SAYS WHY** (`boardBeatPark.noteBoardBeatDrainGated`): the diagnose carries `gated` (looks) and `gatedBy` (reasons). **THE TIER:** a drain that stood behind its own gate at every look that saw the board, on a board the player then covered, is the player's wait — the gate has its own bound (20 s) and its own line; fewer gated looks than seen ones, or a gate that names nothing, is the defect it was. Specs `boardBeatPark.spec`, `diagnosticsCause.spec` | **CLOSED** — the two walks in a real browser on the fix (CI, ×8 each: run 44468988357 `fz1` · cpu4 · `venus-l1-shade-temperature`, the box's second record of the same class; run 44469000488 `fz0` · plain · `parliament-bot-lobby`): 14 stories came due, every one read `gated: 3…4 · gatedBy: [reveal-open, reveal-pending, …]` — the drain stood behind a reveal the player had not taken, on a board they crossed; none a defect |
| **THE MATRIX — STAGE 1's EXIT, REACHED 2026-11-20 04:19 UTC: 24 CELLS OF 24 AT ZERO ON ONE COMMIT (`ab6ad53eba`)** | CI (`tm-fz-tools/ci-chain.log` — every dispatch names its ref and commit), the box (`tm-fz-gate/.e2e-remote/box-chain.log`, a worktree detached AT that commit) | 8 perturbations × `fz0` · `fz1` · `fz3` × 606 tables, a real browser every cell — **defect records 0 · episodes 0 · never cured 0 in every one**. CI: `none` ×3 · `cpu6` ×3 · `duo` ×3 (68 400 presses each) · `hidden` ×3 · `cpu4` ×3 · `net400` `fz0` `fz1` · `net1500` `fz1`. The box (the same commit, a browser WITH a GPU): `reload` ×3 · `net400` `fz3` · `net1500` `fz0` `fz3`. What every cell still records is `info` / `planned` only (17 – 79 records a cell: ceiling waits that say why, a story told on a starved page). | — | **Stage 1 is CLOSED.** The bookmark `fz/stage1-exit` (a ref to a commit already in `main`'s history — never a line of its own, nothing to merge) is deleted; the worktree `tm-fz-gate` is removed. From here the matrix is the NIGHTLY's (the `Monkey` and `Freeze gate` schedules with the seed of the day) and every class it names is a ticket of `docs/claude/ci-findings.md`. |
| THE MATRIX, as it stood 2026-11-19 07:25 UTC — the confirming pass running on one commit (an earlier reading) | CI (`tm-fz-tools/ci-chain.log` — every dispatch names its ref and commit), the box (`.e2e-remote/box-chain.log`), the bottle (`tm-fz-tools/gate-seeds.log`) | **The exit commit is `ab6ad53eba`, held by the branch `fz/stage1-exit`** (`ci-chain.mjs` reads the ref from `ci-chain.ref` at every dispatch, so `main` moves without touching the pass; a fix that changes what a cell NAMES moves the branch — fast-forward only — and the cells already run are queued again). **On it: `fz1` · hidden — 606 walks, 0 defect records, the gate GREEN (1 of 24).** Queued, one an hour, by themselves: `fz3:hidden fz0:none fz1:none fz3:none fz0:cpu6 fz1:cpu6 fz3:cpu6 fz0:cpu4 fz1:cpu4 fz0:net400 fz1:net400 fz3:net400 fz0:net1500 fz3:net1500 fz0:reload fz1:reload` → `fz3:reload fz3:cpu4 fz1:net1500 fz0:duo` → `fz1:duo` → `fz3:duo` → `fz0:hidden`. **The night before the pass (each a row above):** eight findings of CI's cells and gates — the pad's held owner (#70), a planned reason's bracket (#69), the dock accent's lease on the page behind (#71), the fold's false verdict (#73; the real question behind it measured in shadow — #72, open), the ledger's due on the painted clock (#74 · #75), a kept wait's bound (#76) — and ONE real stop the audit's own doors made audible (the deck pick's deal on a stage that cannot be measured: eight seconds of a shut pad). Cells at zero on the code of their hour: `fz3` · duo (`6c607be861`), `fz0` · hidden (`7b70efc71d`). **The box** (GPU, the snapshot of `b6e27a7ed1`, 606 walks each): `fz0` × cpu4 · duo · hidden — 0 defect records; `fz0` plain and `fz1` × cpu4 — one record each, the same class, read and closed (the board beat's gated drain). **The bottle** on the night's code: plain `fz0` GREEN; `hidden` on `fz4 … fz7` — four of four GREEN | **the exit of stage 1 = the 24 cells at zero on `ab6ad53eba`** — about a day of CI from 06:10 UTC; a cell that names a real class moves the commit and starts the count again |
| THE MATRIX, as it stands 2026-11-19 00:10 UTC (an earlier reading) | CI (`tm-fz-tools/ci-chain.log`), the box (`.e2e-remote/box-chain.log`), the bottle (`tm-fz-tools/gate-seeds.log`) | **CI, 24 cells (8 perturbations × `fz0` · `fz1` · `fz3`), defect records by `totals.defects`:** 18 at ZERO on the code of their hour (`fz0`: none · cpu4 · cpu6 · net400 · net1500 · reload · hidden; `fz1`: none · cpu4 · cpu6 · hidden · reload · net400; `fz3`: none · hidden · net1500 · cpu6 · net400) + the seed of the day `d20261118` at zero; 5 named classes that are FIXED and owed a re-run (`fz0` · `fz1` · `fz3` × duo, `fz3` × cpu4, `fz3` × reload); `fz1` × net1500 ran and named two FALSE defects of the session's own change (a planned reason with a bracket inside — row above, issue #69, fixed in `5db42791b1`). **In flight, by themselves:** CI — `fz3:cpu4 fz3:reload fz0:duo fz1:duo fz3:duo`, then the whole remaining matrix on the final code (`ci-chain-after-log.mjs`: 18 cells, one an hour); the box — three chains on the snapshot of `b6e27a7ed1` (`fzr-*`: duo · none ×3 · cpu6 / hidden ×3 · net400 ×3 / cpu4 ×3 · net1500 ×3 — a duo, a hidden or a cpu4 pass takes 3 – 6 h there, so ≈ 8 cells by the morning); the bottle — `hidden` on `fz4 … fz7` in a tree of its own (`tm-fz-gate`, so that edits do not move its shards). ⚠ A cell is dispatched on `main` AS IT STANDS at that minute: the tier audit of 2026-11-19 (`docs/claude/diagnostics-tier-audit.md`) made several honest-looking lines defects and added the `invariant` family in every build — a class a cell names from here on may be one the code always had and nobody heard | **the exit of stage 1 = every one of the 24 cells at zero on ONE commit** — the confirming pass is what is queued; «no GPU» has no cell of its own (a CI runner paints in software: every CI cell IS that condition, the box's are the GPU's) |
| THE MATRIX, as it stands 2026-11-18 09:40 UTC (606 walks a cell, defect records on the code of the cell's day) | CI (`ci-chain.log`), the box (`.e2e-remote/box-chain.log`), the bottle | **CI** `fz0`: plain 0 · cpu4 0 · cpu6 0 · net400 0 · net1500 0 (planned only) · reload 0 · duo — the five-table control clean · hidden — the first form proved nothing, the real form is running. `fz1`: plain 0 · cpu4 0 · hidden running. `fz3`: plain 0. **THE BOX** (GPU): `fz1` plain 0 · `fz3` plain 1 (the chairman's quest — closed) · `fz0` net400 0 · net1500 0 · reload 0 · duo — the row above; running: `fz1` cpu4 · `fz3` cpu4 · `fz0` hidden. **THE BOTTLE**, `hidden`: `fz0` 0 NEW · `fz1` 0 NEW · `fz3` 0 NEW (606 walks each, the gate GREEN). | owed on CI: `fz1` cpu6 · net400 · net1500 · reload · duo · `fz3` cpu4 · cpu6 · net400 · net1500 · reload · duo · hidden · the seed of the day; on the box: `fz0` duo and `fz1` · `fz3` hidden on the current code | **open — the account runs ~20 jobs at a time: a cell an hour or two** |
| — | | | (filled as the box, the bottle's seeds and the field name them) |

### 4b · THE FIELD'S OWN CLASSES — the owner's console exports, read by today's classifier

`npm run diag:corpus -- <dir>` (`scripts/field-corpus.ts`): every `*_console_export_*.txt` of a folder through
`causeOf` — the classifier the hub files a stall under. The owner's 47 exports (2026-08-31 … 2026-11-09) hold **38
defect classes**. ⚠ The lines are yesterday's and the shapes today's: «last seen» is the newest export that carries
the class. No export holds an arbiter's `[liveness] stall` — what the field shows is the OTHER nets.

| Class (today's key) | Exports · last seen | What it is | Where it stands |
| --- | --- | --- | --- |
| `presentation-ledger/witness-heal/view-freshness` | 14 · 11-09 | the freshness witness healing a view parked behind a live scene | **closed 2026-11-15** — the row above |
| `start-shadow/finding/disagree/wizard/game` | 12 · 11-09 | the start's question (`initialCards`) with the start frame off the stack and `parliament:browse` on stage — the Parliament opened from the wheel during the opening | since 2026-11-14 a question the player set aside reads `parked` (class 2's law). **Its own replay stands (2026-11-19, CI finding #62):** `classReplays.bottle` — a Redux opening on its first question, «B Свернуть», the quick wheel's ▼ «Парламент», fifteen seconds on `parliament:browse`: nothing filed, and B then A bring the opening back; red under exactly this class with the `parked` branch switched off |
| `presentation-ledger/witness-heal/workspace-conclusion-owed` | 10 · 11-09 | the conclusion's witness healing a conclusion a named hold refuses | **gone by construction** — the witness was retired with architecture v2 (the conclusion is the frame machine's) |
| `notifications/correlation-ceiling/*` | 9 (holder unknown) · 11-09; 5 with a holder · 10-31 | a causal chain the SERVER keeps open for 90 s — its notification arrives a minute and a half late | **open** — not a freeze (the screen serves); the server names no holder for the chain. A worklist row of the notification system |
| `workspace-outcome/unregistered-zone/…workspace-reveal` | 8 · 11-07 | the embed-zone registry answers «not mounted» for a zone that is in the document | open — named by no pass since the Vapor flip (2026-11-14); read when an event carries it |
| `transfer/painted-under/…card-zoom…` (three keys) | 15 · 11-07 | a reward token painted under the zoom modal | open — visual, not a freeze |
| `workspace-stall/unshaped` · `animation-hold/ceiling/parliament-chairman-quest` | 7 · 11-07 | the chairmanship's leaked beat | **closed** — 2026-11-07 and §4's class 4 |
| `wait-graph/ceiling/remote-placement:watchable-board` | 3 · 11-09 | a foreign tile waiting for a board the viewer keeps covered | declared `planned` since part A — counted, never an event |
| `wait-graph/dead-end` · `dangling` of 11-08 / 11-09 (five keys) | 2 each | the wait graph's first findings, the day it shipped | **closed** — `bd90fa79f3`, `42a05edede`, `5dc5e9bf77`, `ebdc40c0fd` |
| `wait-graph/ceiling/card-reaction:rating-story-quiet` | 1 · 11-09 | a rating reactor paying before the rating landed | **closed 2026-11-14** — one due |
| `start-shadow/finding/disagree/game/{none,shell,board}` · `…/step/board` · `start-shadow/cure/yield` | ≤ 4 · 10-31 | the start standing while the game proper asks | the field hang of 2026-10-31, closed then (the start director, phases 1 – 2). The bottle's second seed names `game/none` · `game/shell` on `venus-trade-unity-bonus-2p` — a real browser with the same seed does not (§0 · B5) |
| `animation-hold/ceiling/{rail-reward, tile-placement-remote, action-commit-rail-owed, hydro-marker, nomad-move-remote}` · `console-foreground-watchdog/expired/*` · `console-leak-detector/stranded-prompt/deckselect` | ≤ 3 each · ≤ 10-28 | holds that ran to their ceilings, a stranded deck pick | not seen since — the work of 2026-10-28 … 11-12 (state delivery, the arbiter, the wait graph, architecture v2). A release with part A will say, with evidence, if one is still alive |

*What the table is for:* the first release that carries part A turns every row into an EVENT with its evidence, its
trail and its save — `npm run diag -- classes` then replaces this reading of old text.

Structural work, in the order the data will set:
1. **S5-rest** — owed steps as `step` children of the frame; the ghost test, the forced teardown and the stale
   free-turn reaper retire.
2. **Admission and ownership as ONE total function** — «who serves the question» has nothing to «not find»; the screen
   and start director shadows, the stranded check, `deferred-restore` retire.
3. **The pad ladder and the command bar as ONE table.**
4. **Reactions as machines / scoped runs, per domain**; the start scene and the Parliament taken apart like the shell.
5. **A wait on a reactive condition is visible to the cycle check** (or cannot form one). *Sized 2026-11-15:* the
   kernel's own `until(…)` stands at ONE site and `polled` at three (`untilCeiling`); the bulk is the 49
   `beginCeilingWait` call sites — nodes of the wait graph whose targets are `motion` / `server` / `player`, not other
   nodes, so no edge and no cycle check, by design: a ceiling that FIRES is the signal (`[wait-graph] ceiling …`, a
   class of its own per call site), and the passes name none today but the bottle's blind ones and the rating's
   planned one. Naming a node for each of the 49 is a rewrite to be driven by a ceiling that fires in the field or on
   the box — not ahead of one.
6. **CRASH-ONLY: the console session is REBUILT from the server's view** — the ONE last line; the ladder's rungs
   retire behind it. The design (to be proven by the bottle and by the monkey rebuilding at arbitrary presses):
   - *Why it is the right last line.* A reload cures nearly every freeze of this console because the client's state is
     a function of the server's view; every other rung of the ladder is a partial, hand-written imitation of that
     function for one module. A rebuild is that function itself.
   - *Two depths of one verb, `rebuildConsoleSession(why)`:* **in the page** — the game screen's shell is remounted
     (`leaveConsoleSession()` → the session's scope ends → a new session begins on the freshly fetched view): instant,
     and exactly as complete as «every piece of module state of a game is declared» — so that becomes a GUARD (module
     state under `src/client/console` is a `sessionState` / a scope / a run, or is declared page-lifetime with its
     reason — today 66 declarations are a list somebody kept; the guard makes it the law); **the page itself** — a
     reload behind the frame the player was looking at (the main process holds the last frame over the window until
     the new page says it stands): complete by construction, a second or two. The first is tried once per question,
     the second is the floor.
   - *Bounded:* one rebuild of each depth per question identity — a question no rebuild can serve is a defect of the
     table itself (named, with the save's reference), never a loop.
   - *What it retires:* the rungs that destroy more than they restore (`stack-home`, `phase-root-park`, the forced
     teardown of a beat, the forced release of a claim) once the ledger shows the rebuild cures what they cured.
   - *What stands today (mapped 2026-11-14 — the ground the rebuild is built on):*
     - the ladder is eleven rungs by rank (`consoleLiveness.ts` `registerLivenessRelease`): `presentation-ledger` 0 ·
       `foreground` 10 · `start-director` 15 · `screen-director` 17 (does nothing unless armed) · `workspace-outcome` /
       `card-discard` / `colony-trade` 20 · `transport` 22 · `workspace-beat` 25 · `stack-home` 30 · `phase-root-park`
       31. **Past the last rung there is NOTHING**: a line («the ladder is spent»), no notice, no further act — the
       player's only way out is to restart the game;
     - the only AUTOMATIC reloads are the main process's hang watch (`electron/rendererHangWatch.ts`: 30 s
       unresponsive → the renderer is crashed and reloaded, at most 3 per 5 min) and the transport's answer to
       `INVALID_RUN_ID`. A page that RUNS but serves nothing is never reloaded by anyone;
     - the shell is NOT keyed (`App.vue`: `<ConsoleShell v-else-if="screen === 'player-home' && playerView !==
       undefined">`); the session begins in the shell's set-up (`useConsoleSession`) and leaves in two steps
       (`shellLeaving` → `leaveConsoleSession()` = the 66 `sessionState` resets; the scope ends at unmount);
     - a reload restores by rebuilding from the server's view at the mount edge (`whenPlayerViewChanges`, immediate) —
       there is no client-side «put me back» (`hydrateWorkspaceStack` is called by a unit spec only): the rebuild's
       road and the reload's road are already ONE road;
     - **what an in-page remount would NOT reset today** (no guard looks at general module state — `kernelCoverage.spec`
       checks only what was declared): the transport's module state (`transportHolds`, `transportState.
       playersWaitingFor` / `refusedWhileBusy`, `settleListeners`, `presenter`), the wait graph's (`declared`,
       `firstSeen`, `confirm`, `lastNodes`, the stats), the hold registry's (`suppliers`, `manualRecovery`, …), the
       router's `consoleState` (`handIndex`, the filters, the defer-durable picks), the desktop-era stores
       (`drawnCardsState`, `botAttackState`, `draftWaitState`, `cubeDropState`).
   - *The order of the work:* **(a)** THE GUARD — module-level mutable state under `src/client/console/**` (a
     top-level `let`; a top-level `const` holding a `Map` / `Set` / array / object / `reactive` / `ref`) is reset by a
     `sessionState`, owned by a kernel scope, or declared page-lifetime with its reason: an AST scan with a per-file
     ratchet, a new file at zero; **(b)** the ratchet burned down, the «would not reset» list first; **(c)** depth 1 —
     the shell keyed by a session epoch, `rebuildConsoleSession(why)` = leave → refetch → remount, once per question
     identity; **(d)** depth 2 — the reload behind the last frame; **(e)** the arbiter's LAST rung is the rebuild, and
     the monkey rebuilds at arbitrary presses (`TM_E2E_MONKEY_REBUILD`) on every table before a rung retires.
7. **The question's delivery is a contract** — client and server agree on the standing question at every exchange,
   and a disagreement is resolved by the contract, not by a net. **RESOLVED 2026-11-14 (F11):** the IDENTITY is on
   the wire (the poll names the prompt the page displays; a different serial is `changed`); the VERDICT is judged in
   the page — by the arbiter while it runs, and by the pulse's witness outside the shell when it does not (§0 · C6c);
   both end in the ONE last line. The bullets below are the design as first written — the server-side judge and
   `resync` were NOT built, for the reasons of F11:
   - the client says, with every poll / on its socket, what it is DOING with the question it was asked: the prompt's
     identity and the screen's verdict for it (`served` — a surface accepts · `announced` — the plate / the beacon
     stands · `set-aside` — the player's own · `in-flight` — a bounded beat) — the screen director's verdict, which
     the client already computes once a second;
   - the server — the truth of what is asked — judges it: the question it asks is not the one the client names, or
     the client names it `unserved` / says nothing past a bound → the answer carries `resync`, and the client
     rebuilds (6). The judge is outside the page: it also sees a page whose supervisor never started (a curtain that
     never lifted) or stopped ticking;
   - a reload in the middle of a flow restores the SAME step: the restore road is the rebuild's road, walked by the
     monkey on every table (`TM_E2E_MONKEY_RELOAD`, and the rebuild in its place);
   - small enough to state exactly: this protocol (asked · named · verdict · resync · rebuilt) is the one place a
     formal model (TLA+ / Quint) earns its keep — a few dozen lines checked for «every question is eventually served
     or the session is rebuilt», kept beside the code by a guard that pins the message shapes.
8. **Native stalls** — what the box's traces name, reduced; frame budgets of the key scenes as a guard on the box.
   **The script-and-style half, measured on the laptop (2026-11-14 night)** — two opt-in probes, never gates:
   `tests/e2e/console-key-trace-probe.spec.ts` (`KEY_TRACE=1`: a table walked by a recorded monkey walk under a
   Chromium trace → per key event the forced style / layout passes, who of the application asked, how many
   elements each restyled; `KEY_TRACE_INVALIDATION=1` → which class / attribute change scheduled them;
   `KEY_TRACE_SELECTORS=1` → Chromium's selector stats) and `tests/e2e/console-style-cost-probe.spec.ts`
   (`STYLE_COST=1`: one full style pass as shipped · without the universal-bucket rules that match nothing · without
   every rule that matches nothing). What they said, `colony-trade-hub`, CPU ×4:

   | Question | Number | So |
   | --- | --- | --- |
   | the baseline's long frames | 40 of 0.56 – 0.94 s in 36 of 456 walks; 34 are a key listener, forced layout 60 – 80 % | a press under load waits on style + layout, not on a net |
   | a walk of 60 presses | key events 4.5 – 7.2 s in all, forced passes 2.0 – 3.7 s (≈ 52 %) | half of a press is the browser's own pass, asked for early |
   | read-after-write loops | one forced pass per mount at the first reader (`ConsoleHandRevealLayer.anchor`, `CardZoomModal.fitCardToViewport`, `ConsoleDossierCards.overflows`, `useWorkspaceBandGeometry`); the only real ladders are the measured fit engines (`ConsoleParliamentVoteMode.fitReading`: a step, a pass) and GSAP's first read of a transform (3 – 9 elements a pass) | no thrash to remove: the first reader pays the pass the frame owes anyway |
   | the DOM | 1 058 – 1 570 elements, 1 700 – 2 200 boxes | size is not the cost |
   | how much one press restyles | 800 – 1 250 elements a pass (`ConsoleHandRevealLayer` 807, `ConsoleDossierCards` 1 256, the standard projects 1 088) — `Related style rule` on every `.board-space` × 8, scheduled by the ROOT's state classes (`con-root--ws-open`, `--rail-replaced`, `con-handdock--*`) | THE lever: the reach of a root state class |
   | one FULL style pass (1 058 elements) | 105.9 ms → 94.7 ms without the 209 universal-bucket rules that match nothing (11 %) → 82.1 ms without all 21 605 rules that match nothing (22 %) | re-keying selectors and deleting dead CSS are NOT the lever (≈ 78 % is the rules that apply) |
   | the sheet | 22 242 rules, 5.1 MB; 242 rules with a universal-bucket selector (`[class~="col-"]` — dead, tried 11 969 times for 0; `:is(…):has(…)`, `.x + *`, `[class*="--embed"]`) | a cleanup worth 11 % at most — an option, not a class |

   *What follows:* a root state class that restyles the board is the price of «one frame, the board dimmed under a
   workspace» — reducing its reach (the board's rules keyed off ONE ancestor of the board, a container's own state
   instead of the root's) is a redesign of the sheet, to be judged against a number from the BOX (the TV profile, 4K)
   and from the field's long frames per scene — not against a throttled laptop. Until then: the probes stand, and
   nothing here is called fixed.

---

## 5. Part D — PROVE

| Number | Bar |
| --- | --- |
| unhealed episodes on the fixed monkey set (every seed, every perturbation) | 0 |
| healed episodes | → 0; each one left is an open class with an owner |
| fires of a net on the fixed set and in the field window | 0 → the net is removed (listed with its evidence) |
| frame budgets of the key scenes on the box (TV profile) | kept |
| the cost: the TIMING set and the bundles, before / after | no regression |

The release gate reads the monkey's report: a NEW class, or a number that regressed, stops the release.

**THE COST, measured (2026-11-15, the production build):** the whole program — the cause classes and the evidence,
the last line and its two askers, the pulse, the trail, the coverage marks — is **+26.9 KB of `main.js` (2 988 381 →
3 015 238 bytes, +0.90 %), +5.1 KB gzipped (668 190 → 673 289, +0.76 %)**; `vendors.js` is unchanged within 0.4 KB.
On a healthy second it runs nothing new but one counter increment a second (the pulse) and one array push a press
(the trail); evidence is taken only when a defect is named. *Open:* the TIMING set before / after on the box.

**THE GATE THAT NEEDS NO BOX — `npm run gate:freeze`** (`scripts/freeze-gate.mjs`, 2026-11-14 night): ① the replays of
every closed class (`npm run test:bottle`), ② the monkey in the bottle over every table (the box monkey's own walk
by its seed, on the manual clock — deterministic), ③ `monkey-report --against tests/client/bottle/monkeyBaseline.json
--gate` — exit 3 on an episode that was never cured or on a DEFECT class the baseline does not hold. ≈ 35 min of a
laptop in two shards; `--only <regex>` for a slice, `--report-only` to judge the pass on disk again,
`--write-baseline` to accept a pass (the notes are kept; a new row starts without one). The baseline is the list of
classes the bottle is KNOWN to name, each with WHY it may stand — guarded (`freezeGateBaseline.spec`: a row without
its reason is red in the unit run), because it is the one place a class could be waved through. *What it is not:*
the bottle has no layout, no paint and no real time — geometry, the compositor and the perturbed passes stay the box
monkey's (`tests/e2e/console-monkey.spec.ts`, `--gate` there too). *Wiring it into the release workflow or CI spends
runner minutes — the owner's call.*

---

## 6. Decision journal

| # | Decision | Alternatives | Why |
| --- | --- | --- | --- |
| F1 | **The cause class is a PURE function of the line** (the shape table + the line's structural parts); the supervisor prints the words the class needs (`task:`, `top:`, `holder:`) | a structured object carried beside the line as the only source; a hash of the flow tree | Four readers must agree (the page, the hub for main / server lines, the e2e harvest, the monkey) and three of them only have the text. A function of the text is one implementation for all four; the guard pins every site to a shape, so a reworded line cannot silently change class. The tree is EVIDENCE — it varies with timing and would shatter a class |
| F2 | **The outcome, the cure, the card and the duration are DIMENSIONS, never part of the key** (today's fingerprint carries `healed` / `unhealed`) | keep the outcome in the key | One cause heals in one session and ends in a reload in another; split by outcome, the worst occurrences of a defect are filed apart from the rest of it |
| F3 | **Evidence comes from a PROVIDER the console registers with the interceptor**, called once per defect line; an acting net captures BEFORE it acts and hands the snapshot over with the line | every site builds its own evidence; capture on every line | The interceptor must stay free of the console (it runs before the app exists); one provider = one bounded shape; nothing is paid on a healthy second |
| F4 | **A planned wait is not an event: it is a count in the session ledger** | sample it; keep it as an event with a low budget | 5–8 planned ceilings a game evicted the same family's real `dead-end` from the budget of 8 and would spend the month's quota with a handful of players; a count keeps the frequency, which is all a planned wait has to say |
| F5 | **The denominator is our own session event** (one per app run, sent at the next launch) | Sentry release health (sessions); a metrics product | The hub is the one sender and already keeps a day's state on disk; one event per run carries the play time, every net's fires and the episodes' outcomes — exactly the numbers the bar is made of — and costs one event of quota per session. Release health has no place for a custom counter and no play time |
| F6 | **The work is done in a worktree and lands in the main clone after every push** | work in the main clone | A neighbour session holds uncommitted work there (`package.json`, the e2e drivers) |
| F8 | **The last line ships at depth `page` FIRST** (the document replaced behind the curtain), asked only for `unserved`, bounded once per question and 3 per 5 min; depth `shell` waits for the module-state guard to reach zero | ship the in-page remount first; rebuild on `presses-no-effect` too; no bound | The page depth is complete by construction TODAY and uses a visual the game already has (the curtain of every navigation); an in-page remount is only as complete as the list of module state the session's end reaches, and 554 declarations are not on it yet — a rebuild that leaves a latch behind is a freeze with extra steps. `presses-no-effect` is judged on a screen that ACCEPTS: taking it away for presses nobody took would cost a working screen. Unbounded, a table no client can serve would reload for ever |
| F9 | **The bottle is its own runner entry** (`npm run test:bottle`, `*.bottle.ts`) — not in the unit glob | leave it in `tests/client/**/*.spec.ts` | It boots whole applications and loads the game server into the runner's process: a minute of the unit suite and a server's module graph beside 8 000 unit specs. It is an instrument (like the monkey), run at milestones and by its own gate |
| F10 | **A DEAF screen reaches the last line by the player's OWN next press, never by time** (revises F8's «only for `unserved`») | leave `presses-no-effect` to the ladder alone (F8); rebuild a deaf screen on the same 4 s clock as an unserved one | F8 left a hole exactly where the player is most sure the game is dead: a screen that says it accepts and takes no A / B, the ladder spent — and then nothing, for ever. Time cannot judge it (by its own account the screen works — a player may read it for a minute), but the player's hand can: a press that lands PAST the spent ladder and moves nothing is the one witness that is both theirs and current. The decision is a pure step (`consoleLiveness.lastLineStep`), the bound is the rebuild's own (once per question, 3 per 5 min). It reads the verdict's FACT (`unserved`), not its name — the first version read `reason`, and a player HAMMERING an unserved screen (filed `presses-no-effect`: the presses win the name) would have been asked for one more press, and under F8 was never rebuilt at all |
| F11 | **The delivery contract's VERDICT is judged in the page, by a witness OUTSIDE the judged — not by the server** (revises §4 item 7's «the server judges … answers `resync`») | the page reports its verdict with every poll and the server answers `resync`; a formal model of that protocol first | Written down, the server-side judge covers nothing the page does not: (a) while the supervisor runs, the page already holds the verdict AND the last line — a round trip to be told what it knows; (b) when the supervisor does not run there is usually no transport either (the board binder that owns the poll is the shell's child) — a `resync` has nobody to reach; (c) a renderer that does not run at all is the main process's hang watch. What was really missing is narrower and local: *the judge's own liveness*. A pulse counted outside the shell answers it with one number and no protocol — and its control is a real app in the bottle, not a model of one. The identity half (the server names the prompt, the page names what it displays) stays on the wire, where it belongs: only the server knows what is asked |
| F12 | **The last line stays at depth `page`; depth `shell` (the in-page remount) is not built, and the module-state ratchet is not burned down** (revises §4 item 6's order (b) – (c)) | burn the 554 undeclared declarations down and key the shell by a session epoch | The burn-down was the price of an INSTANT rebuild. But a rebuild is a defect whose bar is zero — its speed matters only if rebuilds are routine, and they must not be; the page depth is complete by construction and costs the curtain the game already shows. And the class the burn-down would also have closed — state of one game leaking into the next — cannot form today: a game session is one document (every game boundary is `navigateWithCurtain`). The guard stays as a ratchet so that an in-app road into a game, if one is ever built, starts from a list that did not grow |
| F13 | **R16's script-and-style half ends in a MEASUREMENT, not a law** | write «a handler reads no layout it has just dirtied» and a forced-layout budget per key event as an e2e ratchet; re-key the universal-bucket selectors; delete the dead desktop CSS | The probes say the premise is false: there is no read-after-write thrash to forbid (one pass per mount, owed anyway), selectors are 11 – 22 % of a style pass, the DOM is small. A count ratchet of forced passes would be a gate on a number that depends on which tween is in flight — a flake by construction (the owner's rule, 2026-11-04). What a press pays for is the REACH of the root's state classes — a redesign to be weighed against the box's and the field's numbers, with the owner where it shows |
| F14 | **A new judge starts as an OBSERVER — and its cure is chosen on a REAL PAGE** (the oscillation; observed 2026-11-15, armed on the number it asked for: 0 lines over the box's 606 walks and the bottle's gates; **its first cure — the arbiter's ladder — was withdrawn the same day: on a real page the rungs fed the loop, see row A8; the cure that stands is the last line, asked directly**) | arm it at once — it is unit-proven | The arbiter's cure is a ladder that releases holds and, past it, a page that replaces itself: a judge that is wrong on ONE healthy table takes a working screen away from a player. A pure spec proves the judge against the pictures I thought of; the monkey's 606 tables in the bottle and on the box prove it against the ones I did not. So the line and its evidence ship first (a defect CLASS if it ever fires), and the arming is one edit made on a number: zero lines over the passes |
| F15 | **The server's last line is THE LOADER'S ROAD, live — not a reload from the save, and not an invented answer** (2026-11-15) | drop the game from memory and deserialize its last save (the server's mirror of the page's rebuild); auto-answer a question that has no answer (clamp `min`, skip the prompt) | A reload re-runs what was pending — and the commonest dead table is a bot turn that throws, which the loader would run again: the second throw made the game UNLOADABLE, a strictly worse end than the one being cured. So the cause is contained at its source (the turn ends honestly), and what is left for a table found dead is the recovery the game already has for exactly this state (`deserialize`'s action-phase branch), taken once and reported. And a question with no answer has no generic one — which card would the seat have picked? An answer invented by the transport is a rule nobody wrote; the engine's defect is SAID (by the server, with the save beside it) and fixed in the card |
| F16 | **The view's delivery is judged by THE SAME arbiter with a truer input — «asked» is the poll's word — and its cure is the last line; no new net, rung or door** (2026-11-15) | a watchdog of the poll chain in the supervisor; a rung «re-fetch the view» on the ladder; a server-side `resync` | The class «the view never arrived» has many causes and one shape: the server waits for this player and the page does not know. A net per cause (a chain watchdog, a park watchdog, a fetch watchdog) would be three more things to keep honest; the arbiter already owns the invariant and the ladder, and what it lacked was only the FACT — it trusted the very view whose arrival was in question. The two causes that can be closed by construction are (the chain's guarantee, the park's bound); the judge stands for whatever is left, and its cure needs nothing new: a rebuilt page gets its view by the boot road, with no scene, no park and no previous view to differ from. A «re-fetch» rung would add nothing — the poll already re-fetches on every look |
| F17 | **A question nobody can answer is REFUSED where it would be asked — the engine's own law for `SelectSpace`, extended to every kind** (2026-11-16; revises F15, which left the class «said, never cured») | leave it named and fix each card as it is reported (F15); answer it for the seat (clamp `min`, skip the prompt); roll the game back to the save before the action | F15 was right that an invented ANSWER is a rule nobody wrote — and wrong that nothing else was possible. The engine already refuses to build a placement with no legal cell: the action fails in the request that tried, and `Player.process` puts the seat's question back. That is not an answer; it is the action not happening — the one outcome that is true to «this cannot be done». A dead question, by contrast, ends the TABLE: no page can serve it and no rebuild helps. Extending the refusal costs one structural read at the one point every question passes, and its false-positive risk was measured before it shipped (no path of the engine in 23 064 server tests builds such a question). A rollback was rejected: it rewrites history the other seats have already seen |
| F7 | **B3 — the console in a bottle — is the base of both the replay (R10) and the composition check (R11)** | a TLA+ / Quint model of the protocol kept in sync by a guard; replay only as an e2e re-drive on the box | A hand-written model proves the MODEL; the freezes live in 100k lines of real decision code that no model keeps up with. The real shell on a manual clock against the real server is the system itself, searchable at unit speed and shrinkable. A formal model stays an option for the one protocol small enough to state (the question's delivery, C·7) |

## 7. Specs to look at first in the CI run (running list)

| Milestone | What moved | Specs |
| --- | --- | --- |
| A1 – A6 | the arbiter's line gains `task:` · `top:` · `holder:` after `asked:` (its fixed words and its three readers unchanged) and reads its claim / holds BEFORE the rung runs (was: after); a ceiling wait that declares `planned` ends its line with `(planned: …)`; every other line is unchanged. The supervisor takes an evidence snapshot when a defect's line is printed (once per record — the flow tree, the wait table, the trace). The harness files `cause-classes/*.json` per test (data), the monkey notes its presses there; `livenessGuard` lets a spec that DECLARES the stall as its subject pass (`EXPECTS_LIVENESS_STALL`). The developer's notice no longer rises for a `planned` / `info` line | anything that reads the liveness line: the e2e `livenessGuard`, `console-wait-graph-*`, `console-screen-*-control`, the console export's STALLS digest; `console-diagnostics` (the notice, the journal's rows); the new control `console-stall-cause`; `console-monkey` (its `monkey-walk` file is unchanged, a `cause-classes` file is new). Pointwise on the box before the push: `aaa-driver-canary`, `smoke`, `console-wait-graph-control`, `-dead-end`, `console-screen-shadow-control`, `console-screen-director-cure`, `console-diagnostics`, `console-liveness-noop-presses` — 17 / 17; the final build of A: 11 / 12, the red being `console-wait-graph-dead-end` :19 on the ARBITER's line — the control's own race on a loaded box (its `settle` was swallowed, the hand's opening hold was still live when the frame was stripped, so the graph saw no dead end and the arbiter's 4 s stranded grace came first); 9 / 9 on three repeats; the precondition is asserted since C6b |
| C6a – C6b · B3 | **PAST THE LADDER'S LAST RUNG THE PAGE REPLACES ITSELF** (an `unserved` stall with nothing left to release, 4 s later): a spec that stands on a spent ladder for longer now sees a navigation — it says `&rebuild=0` in its URL (then the line `[session-rebuild] refused (off)` is printed once) or expects the rebuild. `livenessGuard` is red on any `[session-rebuild]` line too; `productReloadGuard` names the rebuild's navigation. **A Vue error of a Vapor component is PRINTED again** (`[vue-error] <chain> · <phase>: …` — since `createVaporApp` the handler threw on the instance and the line never came): `vueErrorGuard` may now turn red where an error was silently lost before — each such red is a real product error that was invisible. The reactivity witness's watchers moved to a detached scope (no behaviour on a page that mounts the shell once) | `console-stall-cause` (rewritten: rebuilt once → served again → the second strand refused; and `?rebuild=0` → the player's own reload ends the episode as `reload`), `console-wait-graph-dead-end` (the strand's precondition asserted: no live hold), every spec `vueErrorGuard` covers; unit: `sessionRebuild.spec`, `moduleStateGuard.spec`, `vueErrorReport.spec`, `reactivityWitness.spec`, the diagnostics specs; `npm run test:bottle`. On the box before the push: 17 / 18 — both tests of `console-stall-cause` green; the red, `console-diagnostics` :146, read an ENGLISH title where the spec expects «Отчёт сохранён и уйдёт позже»: the wrapper mirrors `assets/` — the GENERATED `assets/locales/ru.json` with it — into the box's SHARED `repo/assets`, the neighbour session's sync (an older locale build) overwrote it while this run waited 24 min for tokens. Not the product; told to the session that owns `scripts/e2e-remote.mjs` (generated locales belong to the task's own set) |
| C · classes 1 – 2 | **THE WHEEL'S «ПАРЛАМЕНТ» WHILE THE SITTING'S PLATE STANDS OPENS THE SITTING** (the plate's own door — `openMandatoryAnnounce`), never a lateral overview beside it: a spec that opened the overview from the wheel under a held sitting plate now gets the sitting stage. The start director's shadow no longer files «firstAction ≠ game» for a first action the player minimized | `console-eden-alliance` (new test D, both presets), every `console-parliament-sitting*`; unit: `consoleMandatoryGate.spec` § a flow's plate, `startDirector.spec`; `npm run test:bottle` (`classReplays.bottle.ts`) |
| C · classes 5 – 7 · A8 | **OVER A LIVE PLACEMENT, AN OPEN SECTION OWNS THE BAR** (the hand opened from the wheel while a cell is being picked: «Рука … B На поле», was the placement's «A Выбрать клетку») — a spec that reads the bar there reads the section's verbs. The screen shadow holds a lateral surface over a live placement (`lateral:<kind>`) and judges a blind announce by the ANNOUNCE's own clock (the plate gone continuously for 2.2 s — was «three 1 Hz looks»): a spec that covered the plate twice inside the beacon's dwell no longer sees a `[screen-shadow]` finding nor its cure. The freshness witness does not heal while the root holds a parked refresh (no `[presentation-ledger] witness-heal view-freshness` line under a scene), its heal names what it is made of, and the parked refresh's overdue line ends with ` — held by <scenes>`. The supervisor prints two new DEFECT lines when their subject stands — `[liveness] oscillating — …` and `[question] unanswerable — …` (a spec whose fixture asks a question with no answer, or whose surface flips by itself under a live question, turns red on them — each such red is real) | the new `console-placement-lateral`; every spec that opens a wheel section over a placement (`console-placement-*`, `console-parliament-skyscrapers`, `console-parliament-biodome`, `console-start-held-placement`); `console-screen-shadow-control`, `console-screen-shadow-rows`, `console-screen-director-cure`; `console-parliament-announce` (the plate / beacon hand-over); whatever `npm run e2e:affected` lists for the transport and the root (the mid-prompt refresh and the remote-move specs among them); unit: `screenShadow.spec`, `consoleMandatoryGate.spec`, `viewFreshness.spec`, `deferredViewRefresh.spec`, `livenessOscillation.spec`, `promptAnswerable.spec`, `diagnosticsCause.spec`, `freezeGateBaseline.spec`; `npm run test:bottle` (7 replays, 16 tests); `npm run gate:freeze` (seeds `fz0`, `fz1`). On the box before the push: the affected set in chunks (snapshot `fz3`) |
| A8 · the loop is ended | **A SURFACE THAT FLIPS BY ITSELF UNDER A LIVE QUESTION, UNTOUCHED FOR TWENTY SECONDS, REBUILDS THE PAGE**: ≥ 6 flips among ≤ 3 pictures in 10 untouched looks, still turning → `[liveness] oscillating …`; ten looks later, if it goes on → `[session-rebuild] page — «<task>» (<question>) — by liveness: the picture turned in a loop for 20s with no press …` (no `[liveness] stall` line: the ladder is not walked for a loop). A spec whose screen oscillates by itself under a question for ~20 s with no press sees a navigation — and that red is the product's. Any press of any device restarts the spell. New control seam `__conBlinkSurface()` (only under `?waitGraphControl=strand`). The monkey's «last word» is 25 s (was 14 s) — in the bottle (`TM_BOTTLE_MONKEY_IDLE_MS`) and on the box | `console-stall-cause` (new test «a screen that moves and goes nowhere»), `console-monkey` (each walk is 11 s longer), `console-wait-graph-*`, `console-screen-*-control`; unit: `livenessOscillation.spec`; `npm run test:bottle` (tests 15, 15a); `npm run gate:freeze` |
| V · the view's delivery | **A FAILURE OF THE VIEW'S ROAD IS NEVER A NATIVE `alert`** — a spec that waited for the browser dialog «Error getting game data» now sees one line (`[view] fetch failed …`) or a rebuild (`[session-rebuild] page — «view-apply» … by view`), and under the loading curtain its error state, as before. **THE POLL**: its answer is taken inside a `try` (a throw is `[transport] the poll's answer could not be taken …`, the chain goes on) and a request with no terminal event is cut and re-asked 20 s later (`[transport] the poll never ended …`); the transport's scope shows one more guarantee while a poll is on the wire («the poll's answer» — a spec that counts the scope's waits sees it). **A VIEW PARKED BEHIND A SCENE FOR 35 s IS COMMITTED OVER IT** (`[deferred-refresh] «<scenes>» held the view for over 35000ms — the view is committed over it`). **THE ARBITER JUDGES A QUESTION THE PAGE WAS NEVER GIVEN** (the poll says GO, the applied view asks nothing, for longer than its holder may excuse): `[liveness] stall (unserved) … asked: undelivered; … holder: view:<who>` — and past the ladder a rebuild; any spec that holds the view back from the page on purpose (a held fetch, a scene flag left raised) for more than ~55 s now sees it. The root's fetch of the view carries an abort signal and a 15 s bound | everything `npm run e2e:affected` lists for `gameTransport.ts`, `App.vue`, `supervisorController.ts`, `deferredViewRefresh.ts` (the whole console set, in effect); first: `aaa-driver-canary`, `smoke`, `console-stall-cause`, `console-wait-graph-*`, `console-screen-shadow-control`, the remote-move specs (`console-colony-remote-bonus`, `console-parliament-sitting-v2-remote`, `console-reveal-remote-bonus-collision`), the bot-turn specs (`console-bot-*`); unit: `gameTransportPoll.spec`, `gameTransportFunnel.spec`, `viewFailure.spec`, `deferredViewRefresh.spec`, `viewDelivery.spec`, `stallEvidence.spec`, `nativeDialogGuard.spec`, `diagnosticsShapes.spec`, `moduleStateGuard.spec`; `npm run test:bottle` (9 replays); `npm run gate:freeze` |
| S · the question that is not asked | **`Player.setWaitingFor` THROWS `UnanswerableInputError` for a question unanswerable by construction** («pick N cards» of fewer, an OR with no live branch, nobody to choose, `max < min`; never an optional one). A spec — server or e2e fixture — that hands a seat such a question by hand (an empty `SelectCard` with the default `min` 1 as a placeholder) now fails at that line: give it `{min: 0}` or a real list. In a game the action that would have asked it answers HTTP 400 with «A question nobody can answer was not asked — …» and the seat's question stands | server: `tests/liveness/TableLiveness.spec.ts`, `tests/routes/PlayerInput.spec.ts`, `tests/routes/promptStaleness.spec.ts` (its placeholder prompt), the whole `tests/cards/**` (none refused — measured); e2e: any spec whose fixture arranges a prompt through the dev API |
| S · the server | **A MARSBOT TURN THAT THROWS NO LONGER STOPS THE TABLE**: the journal gains «… не смог завершить ход — остаток хода пропущен» (and «Эффект хода … не удалось применить — он пропущен» for a deferred effect), the turn ends, the game goes on. The poll (`/api/waitingfor`) looks at the table once per request; a table with nobody asked for 5 s is reported and, in the action phase, re-asked by the loader's road (`gameAge` moves — the pages refresh). A prompt with no answer is reported when its model is built. No wire format changed | server: `tests/automa/*` (the turn, the scheduler), `tests/liveness/TableLiveness.spec.ts`, `tests/routes/ApiWaitingFor*`, `tests/inputs/deferredInputBatch*`; e2e: every MarsBot spec rides the bot's turn (`console-bot-*`, `*-marsbot*`) — none should see the new journal lines |
| C6c · the pulse | **A GAME SCREEN WHOSE SUPERVISOR COMPLETES NO PASS FOR 15 s REPLACES ITSELF** (`[session-rebuild] page — «no-pass» / «no-shell» … by pulse`): a spec that deliberately breaks or removes the shell's supervisor on a standing game screen now sees a navigation. The app's root arms one 5 s timer on the page's scope («the supervisor's pulse witness» in the kernel's wait table — a spec that counts the page scope's waits sees one more). The supervisor's tick is now a block (`checkLiveness(); noteSupervisorPass()`), behaviour unchanged. The bottle's document is VISIBLE now (jsdom's default is `prerender`) | `console-stall-cause` (new tests «who watches the watcher» and «the player's own way out» — on a dead screen with the last line off the Menu button still opens the system overlay), `console-gamepad-reload-carryover`, `console-system-menu`, `console-colony-venus-unity-bonus` (the laptop, 13 / 13); unit: `supervisorPulse.spec`, `moduleStateGuard.spec`; `npm run test:bottle` (test 13) |
| C6b · the deaf screen | **A SCREEN THAT ACCEPTS AND TAKES NO A / B NOW REPLACES ITSELF TOO** — only after the ladder is spent, 4 s have passed AND the player pressed again to no effect (`lastLineStep`): a spec that keeps pressing a deliberately dead confirm past a spent ladder now sees a navigation (it says `&rebuild=0`, as the spent-ladder specs already do). No-op presses (X / ←) are still no stall at all | `console-stall-cause`, `console-liveness-noop-presses`, `aaa-driver-canary` (the laptop, 6 / 6); unit: `sessionRebuild.spec` § when it is due, `consoleLiveness.spec` |

---

## 8. THE SECOND PHASE — maturity («надёжно как швейцарские часы»), proposed to the owner 2026-11-17

The first phase answered «a freeze is seen, named, and ended» — nets, a last line, a gate. The owner's ask for the
second (2026-11-17, budget unlimited, weeks): **the states and the transitions themselves become correct BY
CONSTRUCTION, and the nets fall silent — both ways: no freeze, and no false alarm.** Where the base stands, by number
(2026-11-17): 12 rungs on the arbiter's ladder · 35 families of diagnostic lines · 554 undeclared module-state
declarations · 14 rows of «the bottle is blind here» · flows walked 55 % of 280 · machine moves walked: frame 35 %,
submit 25 %, claim 3.7 % of 242 · every perturbed box pass still names 1 – 2 classes that are not freezes.

**STAGE 0 — the tails of phase one (2026-11-17):** *done* — the duo pair is ONE cause and closed by stage 1's own law (§4: the frame witness — the first guess was wrong by the page's own lines, the box said why); `view-freshness` under CPU ×4 closed by extending «a debt with an owner» to a debt being paid; the refused question reaches the player in THEIR language (`AppErrorId.UNANSWERABLE_QUESTION` → a fixed i18n key, RU in `ru/ui.json`; an English interface reads the English key) and the view is re-fetched. *Open:* `start-stranded/confirmed/or` (CPU ×4, 1 of 606, not reproduced in 14 runs — §4); the box pass `fzproof-fz1` stopped at 5 shards of 8 with the laptop's session (shards 5 · 7 · 8 owed: `monkey-lanes.mjs … fzproof-fz1 …` on a fresh snapshot); bottle seeds `fz4 … fz6`; A7 (the release probe). **CI is the verdict (the owner, 2026-11-17 — the box is for pointwise runs):** what CI needs from this program is a workflow of its own — the freeze gate (`gate:freeze`, a seed an input) and the monkey's matrix by shards — dispatched and read with the GitHub CLI. **GRANTED 2026-11-17** (`gh` on the laptop; ⚠ ALWAYS `--repo victor-zelinskiy/terraforming-mars` — in this clone `gh` resolves the UPSTREAM repository by default). **THE DIVISION OF WORK (the owner, 2026-11-17): CI carries the load, the laptop is spared, the box is for pointwise runs — never a whole pass.** `Freeze gate` (`.github/workflows/freeze-gate.yml`: the bottle, a job per seed) · `Monkey` (`.github/workflows/monkey.yml`: the real-browser monkey over every table in shards, `perturb` = none · cpu4 · cpu6 · net400 · net1500 · reload · duo, judged against `tests/e2e/monkeyBaseline.json` — the box's proof pass, 0 defect classes) · `Playwright E2E` (the whole suite). `gh workflow run "Monkey" --repo … --ref main -f seed=fz1 -f perturb=cpu4` · `gh run watch <id> --repo …` · `gh run download <id> --repo … -n monkey-report-<id>-1`.

| Stage | What becomes true | Exit — a number, never an impression |
| --- | --- | --- |
| **1 · THE NETS FALL SILENT** (1 – 1.5 wk) | every bound is measured on the clock of the thing it bounds (frames / visible time for a motion, the server's word for a question — the law already used for the announce, generalised); every line's tier is decided by WHO OWNS the wait, never by a duration; a hidden / starved page is a state the judges know | the perturbation MATRIX (CPU ×4 · ×6, net 400 · 1500 ms, reload, duo, hidden tab, no GPU) × 3 seeds × 606 tables: **0 defect records** on healthy tables; the bottle's blind list shrinks only |
| **2 · ONE OWNER PER QUESTION, BY A TOTAL FUNCTION** (2 wk) | PLAN §4 structural 1 – 3: «who serves the question» is ONE pure total function of (task, stack, claim, placement) with no «not found» — the surfaces, the pad ladder and the command bar are DERIVED from it (the screen shadow and the start shadow stop being checkers of a second opinion: there is no second opinion); owed steps are children of their frame | exhaustive spec of the function over the whole product of its inputs; `screen-shadow` / `start-shadow` / `console-leak-detector` lines impossible by construction → their nets retired |
| **3 · EVERY WAIT BOUNDED AND OWNED, STATICALLY** (2 wk) | PLAN §4 structural 4 – 5: every reaction and scene is a kernel scope whose end is guaranteed (the nine scene flags audited 2026-11-15 — each can stick — become runs: a flag IS a scope's life); a wait on a reactive condition is a node of the wait graph; `kernelCoverage` (raw timers / frames outside the kernel) and the «flag lowered after a call that may throw» pattern at zero by guard | `kernelCoverage` ratchet = 0; a new guard «a scene's flag falls in a `finally` / a scope's end» = 0; the wait graph sees 100 % of waits (no reactive wait outside it) |
| **4 · THE STATE SPACE IS WALKED, NOT SAMPLED** (2 wk) | model-based walks: every transition of every registered machine is driven in the bottle from the machine's own definition (shortest paths), every declared flow opened or declared unreachable WITH a reason (a ratchet); fault injection for every transport outcome never seen today (`sending → failed · refused · silent`, `presenting → abandoned · failed · staged`), the socket, a held / failed / malformed answer, a 500, a stale prompt; the monkey steers by coverage (the corpus) | machine moves 100 % walked-or-declared; flows 100 %; each injected fault ends in «served» or «rebuilt once», never a standing screen |
| **5 · THE SERVER AS AN EQUAL** (1.5 wk) | an engine fuzz: random legal games over every in-scope expansion and map, with MarsBot, checking after EVERY request — somebody is asked or the bot is on its way or END · no unanswerable question · the deferred queue is drained · save → load → the SAME question (reload equivalence) | N million engine steps nightly, 0 violations; every violation is a shrunk seed + a card fix |
| **6 · WHOLE GAMES AND TIME** (1.5 wk) | an autopilot that plays WHOLE games through the real UI (first press → final scoring; the monkey walks 60 presses from a fixture and never ends a game), soak runs of hours (leaks, timer drift, the 4K TV profile), frame budgets of the key scenes on the box (R16's native half) | 100 whole games per map set, 0 episodes, 0 rebuilds; an 8-hour soak with flat memory and no long-frame growth |
| **7 · NETS RETIRE BY EVIDENCE · THE GATE · THE FIELD** (1 wk, then standing) | each net with 0 fires over the matrix AND a law that closes its class is switched to observer, then removed — the end state is ONE arbiter, ONE last line, the pulse; the gate runs on every release (`gate:freeze` in CI + the nightly box matrix); the field's number is read per release (`npm run diag -- trend`: episodes and rebuilds per 100 h of play) with an alarm on a NEW cause class | ladder rungs 12 → the few that still fire for a named reason; a release cannot ship on a new class; the field window: 0 unhealed, rebuilds → 0 |

**THE STAGES OF THE FRESH LOOK (added 2026-11-28 — `AUDIT-2026-11-28.md`; §0 has the audit's reading of stages 1 – 7).**
The seven stages above asked «can the question be answered, and is every wait owned». The audit found three things
they do not ask, and one thing under all of them — the measure itself. Each is a stage with an exit number; stage M
goes first, because every other number is read through it.

| Stage | What becomes true | Exit — a number, never an impression |
| --- | --- | --- |
| **M · THE MEASURE IS HONEST** (first) | a pass has a DENOMINATOR — the games / walks asked for are the games / walks counted, a missing, cut or thrown one is red, and a page that did not boot as the product ships (its locale, its profile) voids the pass; the whole games' gate IS the zero bar — a record of any tier, a door answer, a capped game, a line of the log — red with its debt printed per class, never lowered to turn it green; «stuck» and «rebuilt» are read off the PAGE in both worlds, and a door that answers under one unchanged screen is a freeze; a confirming pass is FRESH (a committed high-water mark of spent game numbers), a replay is a regression check and says so; coverage is per commit and per world, «walked» and «declared» are two columns, a card's play has a provenance (the pad · the door · a fixture); an excuse carries its evidence and dies by evidence — a blind / baseline row names the browser run that said «not there», falls the day a browser names its class, and its counts are enforced; the scripted e2e suite gates defect-tier records; the Autopilot runs on a schedule; a lane of whole games plays as a player does (a gamepad, the TV profile, motion ×1); every pilot rule that restricts the thumb names the spec that walks what it avoids | the report's own specs over synthetic passes — an empty directory, a cut file, a thrown game, a capped game, a door streak, a rebuilt page — each RED; CI's Autopilot verdict is `--zero`; 0 blind / baseline rows contradicted by a browser class of the same pass; the three coverage ledgers (kernel, cards, input types) produced BY CI per pass with per-world columns; the pilot-rule ledger with 0 unexplained rows |
| **8 · THE STORY IS TOLD** | every presentation the product promises — a flight, a wave, a landing, a reveal, a transition — is a STORY of ONE book (the presentation ledger's idea, for every teller): opened where the promise is made, ended exactly once as *told* · *cut by the player* (its end state landed) · *by design* (reduced motion, the performance mode — a closed list) · **UNTOLD** with its reason (no source, not measured, a ceiling, the host gone, superseded, a safety). An untold story on a painted page is a DEFECT of class `story/untold/<story>/<reason>` in EVERY build — no build flag in front of a verdict, no NOTE that states a degradation; a net that ends a wait says which story it cut and what the player was shown instead; a `guarantee` that fires by its timer leaves a trace; a card's flight has the end witness a token's has; the session's ledger carries stories told / untold per class to the field | CONSERVATION — every story opened is ended, per class, over whole passes; `untold` = 0 on a painted page over the perturbation matrix and over a hundred fresh games per board in a real browser; the guard «no NOTE line states a degradation» at zero (≈ 30 sites today); diagnostic print sites behind a build flag = 0 (21 today); silent `guarantee` firings = 0 |
| **9 · THE FLOW GOES WHERE ITS CONTRACT SAYS, AND THE SCREEN CAN BE ANSWERED** | the frame protocol is PRESCRIPTIVE — the commit boundary's law, and a move it does not hold is a defect, never «info» — and every workspace writes its phase to its frame; ONE witness on the frame machine's edges holds the workspace contract of `CLAUDE.md`: Back is one logical level and the carried object survives it, a finished flow leaves through the one conclusion and lands where it says, the crumb only gains a tail, a stage has one instance; THE ANSWERABILITY JUDGE — while the server asks this seat, the surface that serves offers an enabled answer or stands in a declared beat: «accepting» is not «answerable» (game 632), and a press that was taken and changed nothing is judged for every button; a cursor exists, is painted and stands on a live element; at rest the instruments' painted values are the applied view (invariant 16's runtime reader) | 0 records of `flow-contract/*` · `answerable/*` · `cursor/*` · `truth/*` over whole passes; every contract of «A WORKSPACE IS ONE FLOW» is a row of the witness's table (a guard holds the table to the document); the pilots' own judgments (`backUnmoved`, the door) are product judges, and the door answers 0 because no screen needs it |
| **7, re-stated as numbers** | — | fires of any ACTING net (a committed list of acting shapes) per 1 000 presses = 0 over a whole pass in a real browser; a release candidate carries its gates' verdicts (the channel is the owner's decision); the per-release field report prints stories untold, nets fired, rebuilds and long frames per hour of play, and the release probe (A7) is run |

**STAGE M, STEP 1 — THE REPORT HAS A DENOMINATOR, AND A WHOLE GAME IS JUDGED BY WHAT ITS PAGE SAID (2026-11-28).** The
report every gate reads (`scripts/monkey-report.mjs`) was the first instrument to mend, because the audit's two
heaviest findings (A1, A6, A7) were its silences. Red first — five cases of `tests/scripts/monkeyReport.spec.ts`
(«STAGE M») and one of `tests/ci/findingsProof.spec.ts`, each failing on the script as it stood — then the laws:

- **A REBUILD IS READ OFF THE PAGE.** «rebuilds» was a field only the bottle's driver wrote; the real browser's games
  summed to «rebuilds 0» two lines under «episodes 2 (rebuilt 2)». The count is now what the page SAID — a
  `session-rebuild` record, or (the shape a real page files, and the one the first reading of this law missed) a
  stall's episode that ENDED in the rebuild — the largest word of the game, never a sum.
- **A CAPPED GAME IS NOT A GAME THAT WAS PLAYED** — it fails the gate by name (it was «said, never a failure»).
- **THE DOOR UNDER ONE SCREEN.** Three answers through the door at one unchanged screen of one game (the same frames,
  the same bar, whatever the question) are a screen that could not be answered: named per game, refused by the gate,
  filed as ONE finding per screen (`<source>|unanswerable-screen|<screen>` — the screen is the class).
- **THE DENOMINATOR.** `--expect <tests the pass asked for>`: fewer files, no file at all, a file that cannot be read
  (it was dropped in silence), a test whose harness threw (it was «info», and out of the count) — each fails the gate
  by name and is filed as «the pass is not whole».
- **BOTH VERDICTS ARE THE REPORT's, ALWAYS.** The gate's and the ZERO bar's are written into the report's JSON
  (`verdicts`) and printed whatever flag was passed.

*On the real artefacts of CI's pass 585 – 632 (run 46144276012, `983c3b60d0`), re-summed:* the browser world read
«rebuilds 0 · GATE: FAIL — 2 never cured; 7 NEW classes»; it now reads **«rebuilds 2»** and the gate adds **«1 whole
game ended on the pilot's cap … game 632»** and **«the door answered 24× under «frames parliament:browse · bar
«ПарламентAВыполняется…»»»** — the frozen Parliament is named twice by the instrument that had called it a clean game.
An empty directory and a file cut at 4 000 bytes, which read «GATE: pass», read «no test left a file» and «1 file(s)
of the pass could not be read». The pin's own freeze gate (46154082798, 632 walks) still passes under the stricter
script — nothing was green by the old silences there.

*CI:* the Autopilot's two gate steps pass `--expect` (the games the run dealt — a shard that dies is a pass that is not
whole); and **the real browser's games are held to THE ZERO BAR in a step of their own** («The browser's games against
THE ZERO BAR»), beside the gate: the gate says «no defect of the hard kind», the bar says «nothing at all». The step is
RED today — that is the bar's debt, printed reason by reason (on that pass: 13 records of 10 classes, 25 answers
through the door at 12 places, 18 classes of line in the log, the opening's measure off zero ×7) — and it is paid by
the flow, never by the bar. The bottle's bar is printed and not yet a failure: its debt is the blind list, and that is
step 3's.

**STAGE M, STEP 2 — THE PILOTS END A GAME AT THE FREEZE ITSELF (2026-11-28).** The report names a door that answered
under one screen — after the game was played to its cap behind it (game 632: half an hour of a runner). The law is now
the pilots' own, one module for both worlds (`tests/testing/autopilotDoor.ts`, held to the report's reading of a row by
`tests/scripts/autopilotDoor.spec.ts`): **`DOOR_RUN_STUCK` (6) answers through the door IN A ROW at one unchanged
screen, with not one answer ON the screen in between, end the game `stuck`** — the screen named (`stuckWhy`, filed with
the game and printed in the report's STUCK row), before the door answers once more for a screen that cannot. An answer
on the screen (a pass by the wheel included) or another screen starts the count again. *Calibrated on real passes:*
CI's 585 – 632 and the box's count on the pin — game 632's run is 24, no other game of either world has a run above 1,
the bottle's 48 games have no door at all: the rule ends the one game that was frozen and no other.
**PROVEN ON THE FREEZE ITSELF — AND GAME 632 IS A DETERMINISTIC RED.** Game 632 replayed on the box (`fp-m2`, the pin's
build, the new pilot): the same road to the same screen — «Nationalist Movement» from the hand → `hand:committed >
parliament:executing`, «Карты в руке · A Выполняется…» → the board's «A Открыть Парламент» → `parliament:browse`,
«Парламент · A Выполняется…», ten B taking nothing — and the game ended **`stuck` in generation 5 after six answers of
the door, 11.8 minutes, the test RED with the screen in its message** (CI's pass had played it 39.6 minutes to a
«capped» green). So the class has its red in a real browser by one command — `TM_E2E_AUTOPILOT=1
TM_E2E_AUTOPILOT_GAMES=632 TM_E2E_AUTOPILOT_NAME=ap0` over `tests/e2e/console-autopilot.spec.ts` — and its cure is
judged by that game reaching its final scoring (the family's root and law: stage 9's first class, below).

*Open of stage M:* (③ is done: «STAGE M, STEP ③»; it was: the excuses — every
`LAYOUT_BLIND` / baseline row with its browser evidence, the two rows a browser already named (`start:reactor-face`,
`start-bonus:visible-source`) out, the counts enforced, «gone» that is not a re-tiering); (④ is done:
«STAGE M, STEP ④»); (⑤ is done: «STAGE M, STEP ⑤»); (⑥ is done: «STAGE M, STEP ⑥» — its exit, the first green
ledger gate with all three axes in every world, on 2026-12-06); (⑦ is done: «STAGE M,
STEP ⑦»); (⑧ is done: «STAGE M, STEP ⑧», two
halves); (⑨ is done: «STAGE M, STEP ⑨»); (⑩ is done: «STAGE M, STEP ⑩»). Every step of stage M stands.

**STAGE M, STEP ⑥ — THE THREE LEDGERS, PER PASS AND PER WORLD, PRODUCED BY CI (2026-12-05).** The exit: «coverage per
commit and per world produced by CI (`kernel-walked --gate`, the cards with a provenance)», and the step's brief adds the
input types. Every Autopilot pass's report job now writes ONE artifact, `coverage-ledger.json` with its printed table
(`scripts/ci/coverage-ledger.mjs`). It holds the commit's sha and three axes, each with a column per world (bottle ·
browser · player), and every key of a column reads walked · declared (with its reason) · open.
- *The kernel* (push A, 825f478343): the flow kernel's state space, its flows, frames and every machine's region moves
  (`flowUniverse`). A world's rows that one pass may leave unwalked are `autopilotUnwalked.json`, each with its reason,
  and the rows only shrink: each world's count is held exactly by the ceiling file.
- *The cards* (push B, 825f478343): the premium scope's cards (`autopilotCardScope.json`, held equal to the manifests).
  A card is walked only when the pilot's own hands played it. The door's, the fixture's and an unknown hand's plays are
  columns of their own (`tests/testing/cardProvenance.ts`), never walked.
- *The input types* (push C): what a table of the scope can be asked, derived from the code (`inputTypesReach`). A type is
  answered when a game's screen answered a question of it or its page sent an answer of it. Both pilots read questions
  one way (`tests/testing/questionShape.ts`); the bottle's pilot files shapes and sent types since push C.
- *The gate*, per axis and world: a declared row this pass walked falls; a row with no reason is red; and the WINDOW
  (this pass and up to three whole passes before it) has a ceiling of open keys that only falls. A rise is red, a fall is
  a note and is locked in. A ceiling is raised only beside a named change of what it counts. A world asked for with no
  coverage, or with the kernel and no cards or no shapes, makes the pass not whole. A pass's own open rows are the
  worklist (stage 6's), never red.
- *The first pass* (47515345687, 825f478343) was red by protocol. The browser walked a key declared as a failure path
  (`surface:console-teleport`, a teleport's wait cancelled with nothing said); the cards' ceilings were re-read by
  provenance (bottle 453 → 493, browser 473 → 488); the kernel's fell (73 → 63, 44 → 43). All of it is read in at
  11f431c224.
- *Numbers of that pass:* the kernel union walks 286 of 359 keys (never 73: stage 4's worklist, tm-program's); the cards
  union 238 of 672; the browser answered 20 of 20 reachable input types.
*The exit (2026-12-06).* The first pass with the types axis everywhere, 47588317840 (6a741eca56, 24 · 24 · 6 games), was
red by protocol: four declared rows walked fell, and the ceilings were read in at 4a60f4b36b (the types: the bottle 3,
the browser 0, the player 9; all 20 reachable types answered across the worlds). Two faults of the WINDOW then came to
light, and were cured at 896e532e8a:
- a narrow repeat stood as the window of a wide pass: one-game repeats dispatched on main to reproduce a class were the
  newest runs. Now the window keeps COMPARABLE passes only (at least this pass's games in every shared world), and a
  narrow pass reads the WIDER ones first; a branch's pass reads main's after its own;
- the window's step died under `bash -e` whenever fewer candidates stood than its bound: a false `[ … ] && break` was
  the loop's last status. The blind-rows trend step had the same ending.
The exit: Autopilot 47617851381 on 896e532e8a (24 · 24 · 6 games, all three axes in every world): «THE LEDGER'S GATE:
pass», with a window of comparable passes. The kernel 46 · 14 · 62, the cards 270 · 290 · 529, the types 3 · 0 · 4 open
over the window. The falls are locked in once a second pass on the new window agrees (the cards' rule, kept now for
every axis: the window drops its oldest pass, so one pass's low is no ceiling).

**STAGE M, STEP ③ — AN EXCUSE DIES BY EVIDENCE, AND THE JUDGE READS EVERY ONE (2026-12-03).** The exit: «0 blind /
baseline rows contradicted by a browser class of the same pass»; a row names the browser run that said «not there»,
falls the day a browser names its class, and its counts are enforced. Read on 6f3b77c318, the judge had four holes:
- it falsified only the classes the bottle filed in that same pass, so a row a browser named in a pass where the bottle
  did not was never caught;
- it read the browser's games and not the player's lane, which is a real browser too;
- a pass with no browser half judged nothing and said nothing (4 of the last 5 Autopilot runs);
- the bottle gate's excused defects were never held against a browser, and their counts were never enforced.
Now `scripts/ci/blind-ledger.mjs` holds every row of the border (`LAYOUT_BLIND`, read off the bottle's source) and every
excused defect of the bottle gate against every browser half given, whether the bottle named it this time or not. It
says «falsification NOT JUDGED» when there is no browser half, and that is red on a scheduled pass (`autopilot.yml`
passes the player's report and `--require-browser`).
`compareReports` calls a class that dropped a tier «re-tiered», never «gone». A row that declares `max` is held to it.
The evidence guard (`layoutBlindEvidence.spec`) now requires a CI run by its number AND the browser. Evidence that says
a browser named the class is red, and the border's row count only falls (13).
The rows, judged by three whole Autopilot passes (46328549190, 46335271026, 46775452314) and by eight seed passes of the
freeze gate over three nights (5,088 walks):
- `start:reactor-face` fell by a CURE, not by its deletion. A start that paints nothing (no box: no layout, or an
  ancestor that does not paint; a yielded start keeps its box) shows no face, so the place's wait is over at once
  (`replayStartPaintsNothing`: red with the row's own line, green with the law).
- Of the bottle gate's seven excused defects, four were named by no pass and two are the border's own. They went. The
  one that stands (`story-due/board-beat-park`: 1, 2 and 0 games, never by a browser) carries its evidence and `max 3`.
- The freeze gate's twelve excused defects were named by none of the eight passes, so all fell.
The last whole pass, judged by the new judge: 13 border rows and 7 excused defects, none named by its browser or its
player, a pass. *Not shown:* a browser's STORY class (`story/untold/...`) is not matched against a net-class row; the
freeze gate's blind records have no ceiling of their own (the border is one table, judged per Autopilot pass).

**STAGE M, STEP ⑨ — EVERY PILOT RULE NAMES THE TEST THAT WALKS WHAT IT AVOIDS (2026-12-02).** The two autopilots steer
the thumb away from states they cannot yet play through, and each such rule was a hole in what they prove. Now every
place a rule restricts the thumb carries `// PILOT-RULE <id>` (103 markers, 60 rules, both pilots and their shared
hands), and `tests/e2e/pilotRuleLedger.json` lists each rule once as exactly one of: walked (the tests, each carrying
`// WALKS PILOT-RULE <id>` inside its own body), a debt (what is missing, said), or retired. The guard
(`tests/console/pilotRuleLedger.spec.ts`, nine planted controls) reads the sources; the debts may only fall
(`pilotRuleDebtBaseline.json`). Fourteen walks were found in the suite; the rest are bottle replays and one browser spec
(two consoles at one table). Walking B found a product defect (a decision set aside lost the player's layout — cured,
`promptDraft.ts`). The campaign's two debts closed last: the configuration moved to `tests/testing/campaignTable.ts`,
the bottle creates and launches campaigns through the server's own door, mission 1 is played to its end by keys with
its bidding picked by A and the carryover confirmed by RT inside the endgame (`replayCampaignMissionOne`), and four shapes the pilot never plays are walked
(`replayCampaignShapes`). **⑨ is 60 of 60, the debt baseline 0.** Not shown: some walks have no single fault to plant
(the shapes, the tables never dealt, the rival's turn); the bidding is walked on the «all» offer only.

**STAGE M, STEP ⑤ — A FRESH RANGE BY CONSTRUCTION (2026-11-29).** The stage's number is «K fresh ranges in a row», and
a range was fresh only while everybody who dispatches remembered every number ever played: the Autopilot's default was
game 1 — the very games its baselines were written from — and on the first night of two sessions the ranges were kept
apart by hand (689 – 736, 737 – 784, 785 – 832). `from` now defaults to `fresh`: the pass's own thousand, 100000 + 1000 ×
the workflow's run number (unique, never reused, no file to keep); the report, the findings' context and the summary
name the RESOLVED number, so a finding's repro line still names a game. A number replays a game, as before. (The row
said «a committed high-water mark»: a file two sessions write is a race; the run number is the same mark with no
writer.)

**STAGE M, STEP ⑩ — THE PRODUCT BOOTS IN ITS LANGUAGE, OR NAMES THAT IT DID NOT (2026-11-29, audit A30).** The row
asked the PASS to assert that the product booted as it ships; the defect is the product's own, so the assertion is the
product's. The locale table is one fetch at boot (`main.ts`): a failure was a plain `console.warn` of no family —
counted by no gate — and a page that went on in English; a 404 whose body happened to parse was not even a line.
Eighteen whole games of the box's first count were played that way (a worktree with no generated `assets/locales`):
the pilot, whose rules read Russian words, played past every screen and the count was void without one red. In a
player's hands the same silence is a whole evening in the wrong language over one lost request.
`client/bootTranslations.ts`: the fetch is asked up to three times (the page is not interactive yet), an answer counts
only if it IS a table of words, and a boot that still has none says `[invariant] boot:locale-missing` — a defect in
every build, one class, red in every report that reads a page (the browser's Autopilot holds no baseline row for it).
*Red → green:* `tests/client/bootTranslations.spec.ts` — four of five red on the behaviour as it stood (extracted
unchanged for the red: one try, a warn, `{}` of a 404 taken for a table), five of five now.

**STAGE M — A DOOR IS FILED ONLY WHEN THE PILOT's HANDS ARE SPENT: THE FIRST THREE HANDS (2026-11-29; the box's count,
`tm-fz-p-audit/reports/B8-door-answers.md`).** Of the six places the door answered in the box's hundred, four were
screens a player answers at once and the pilot had no hand for — and a door the pilot answers for want of a hand is a
row the report reads as the PRODUCT's: the instrument lying. Three hands, each a rule of the LAYOUT, shared by both
pilots (`tests/testing/autopilotHands.ts`, spec `tests/scripts/autopilotHands.spec.ts`):
- **the start step's target walk goes BY INDEX, both ways** (games 3030 · 3036: the walk knew only →, the corporation
  the game is for stood to the left; twenty presses at the row's end moved nothing, then the door);
- **a pick never DISPLACES a card the game is for** (game 3030: on the corporation step — one card — A on the other
  corporation REPLACED the dealt one and the walk began again; the rule reads the page's own word: a step at its max
  dims its unpicked cards, and A on a dimmed card replaces);
- **a MODE of the board is left by its own exit** (game 3094: a random R3 entered the scale inspection; the walk home
  pressed B eight times — there B brings a set-aside question back for the next B to fold — and the wait at home
  nudged the stick round the scale's ring; R3 «Выйти» was a look key, never pressed);
- **a press of the start's target walk is PROGRESS, never the question's budget** (the support's night count, game 120:
  six dealt projects walked to and taken one by one — every press changed the screen — and the opening's 45 presses ran
  out mid-walk; the walk has its own bound, and charging it to the budget counted it twice).
*Red → green:* games 3030 · 3036 · 3094 on the pin and the night's game 120 — the door in each; the same four, the new pilot, on the
box: **0 answers through the door, 0 records, four to the final scoring**; the bottle's pilot on the same numbers and
one fresh table: four to the end, the door never. Still the pilot's, still open: door 1 of B8 (Head Start's bonus
branch — no way back), the walk home that stops when the question's own frame stands, and the door row that names the
offered verbs never tried (the report's split «pilot / screen»). The product debts beside two of these doors (a gate
beside the one function; the bar's B in a board mode not the pad's word) are rows of the one-owner cure. *Next hands,
seen since:* the end of a turn by the wheel while a staged placement stands half done («B Отменить размещение» on the
bar — the support's night pass, game 5016: three passes by the wheel refused, then the door); a payment of a choice
context with LB / RB and «X Оплатить» (Autopilot #53, `effect-choice` ×2).

**STAGE M — A BOUND HAS ONE BOOK (2026-11-29; the box's count, game 3062 — `wait-graph/overdue/park:board-beat`,
reopening #149).** The first root of the box's hundred (`fp-count2`, investigated in `tm-fz-p-audit/reports/B6-*`) was
the INSTRUMENT's, and a defect-tier line: «[wait-graph] overdue park:board-beat — past its 30 s bound — standing 34 s»
while the park's own ledger had counted NINE of its thirty. The player had placed a greenery (oxygen 2 → 3, the scale
parked under the aim), opened the hand for 26 s, then played a card «на поле» — the aim again. The product kept law
#112 exactly (the debt does not age behind a screen of the player's); the graph did not:
- the park's node RESTATED its bound (`PARK_BOUND_MS = 30_000`, a copy of the park's constant beside it — REVIEW L15
  in a bound's dress) and left `since` to the registry's first sighting;
- while the board was out of view the source dropped the bound, and the registry's stamp OUTLIVED that unbounded
  spell: the half-minute in the hand was charged to the bound the moment it came back.
The same construction — a bound dropped in the player's state and put back, no `since` — stands in `claim:<host>`,
`flow:rally`, `flow:walk`, `flow:chairman-quest`; each was cured once, by dropping its bound; only `surface:<kind>`
restarted its age as well.
- **The law, once, in the registry** (`waitGraph.ts` § `stampOffClock`): for a node whose `since` is the registry's own
  guess, a span it stood with NO bound is booked to `unboundMs`, and its bound's clock skips it
  (`stoodOnBoundClock`) — on any clock; a source that says its own `since` keeps its own book. **The park reads its
  one book**: its ledger story's owed age as `since`, its due as the bound (`waitGraphSources.parkWaitNodes`); the copy
  is gone. The bottle's baseline row `wait-graph/overdue/park:board-beat` («NOT THERE in a browser») is falsified by
  this game and goes: the class is red again wherever it is named.
- *Red → green:* `tests/console/waitGraph.spec.ts` «a bound charged only for the time it was declared» (red: overdue
  at 29 s on the bound, 55 on the wall) and its control «a source that says its own since is the owner's book»;
  `tests/client/console/boardBeatPark.spec.ts` «the wait graph judges the park on the ledger's clock — game 3062's
  road» (the real park, ledger and graph on the suite's clock — red on the old graph: «named the park overdue at the
  ledger's 8 s of 30»; green, and at the thirtieth second on the board it is the LEDGER that speaks, once).
- **What the skeptic of the same root found in the first form (`0f648a43f0`), cured one commit later.** (a) Game 3091
  of the same pin filed the class TWICE from three short spells (15 s, 7 s, 6 s — no starved page, no long hand): the
  road is common, not rare. (b) `surface:<kind>` declares its own `since` (it re-stamps on its PHASE) and drops its
  12 s bound while a reveal stands over the beat — no change of phase — so the first form's «only for a guessed
  `since`» did not reach it: the registry's rule is for EVERY node now (a `since` that follows its owner's clock — the
  ledger's owed age, still while the story waits — moves through the spell, a new run each tick, and is booked
  nothing; the spec pins it). (c) The ledger grants a story being TOLD ten seconds past its due; the graph read the
  bare due: `presentationLedgerSnapshot()` hands out `boundMs` — the bound the ledger really keeps now — and `sinceMs`
  — the owed age as a moment taken on ONE read of the clock (two reads straddling a millisecond moved `since`, and the
  run's unpainted book with it); the story and park nodes read both. A booked spell, never a restart: a restart would
  forget the bounded time before it and make the graph looser than its owner.

**STAGE 9, THE FIRST TWO CLASSES — ROOTS BY RED REPLAY, EACH ATTACKED BY A SKEPTIC (2026-11-28).** The two families
handed to the program — the question nobody serves (#119 #170 #171 #172 #175 #177 #207) and the screen that takes the
pad and cannot be answered (#212, game 632) — were each given to an investigator (the road from the field's walk, the
path in the code, a replay in the bottle that is RED on today's code) and then to a skeptic told to refute it (re-run
the replay, compare it press by press with the walk, find the road the law would not close). Reports beside the
audit's: `R1-parliament-unanswerable`, `R2-stranded-after-refused-submit` and their `-attack`.

**① THE QUESTION NOBODY SERVES AFTER A SUBMIT THAT DID NOT LAND — «Завершить свою партию».** Games 630 and 621 of CI's
pass (and 648 on the pin) are ONE road and the same press: the finale's RT hold, whose submit did not land (`lost` in
630; a 400 `#stale-prompt` in 621 — the hand-over's «no direct link, 165 s earlier» was a misreading: a 400 prints no
`[net]` line). *The root:* `placementController.finishFinalGreenery` drops the board pick and raises
`finalGreeneryCommitting` for the press and declares no unwind for it — the two unwinds beside it (`task-space-commit`,
`final-offer-commit`, each a cure of this very family) are keyed on a variable only their own press sets. The latch was
the SESSION's, and its one release rode «a view was applied» — an edge that an unmade move never brings: the view
re-fetched after it is the same view, `nextViewSnapshot` hands back the previous object (against its own header: «the
root identity always changes»), and a plain 400 / a 5xx re-fetch nothing. The finale then held its own question down:
the bar's RT drawn disabled, B and the plate's A leading back to the same stage, the owner function naming a hold
(«scene: finale») that has no end — which is why the one-owner law read MISS 0 through both games. *The skeptic's
experiment* (the product's own `?patch=0` — an identical view becomes a new root object, nothing else changes): the
faults that re-fetch heal, the two that do not stay red — the latch IS the cause. And what the investigator missed: **a
merely LATE answer, no fault at all, files `stranded-prompt/choice` at +1.5 s of the flight** — the leak detector keeps
its own list of «why a question may stand with no surface», with no row «its answer is on the wire».

*The law — A LATCH OF A PRESS IS THE SUBMIT's* (`session/pressState.ts`): «a commit is on its way», raised before the
answer exists, is bound to the submit its press makes (the transport announces every ticket synchronously) and cannot
outlive it — the funnel did not take it: it falls at once; the submit ended without the move (`refused` · `failed` ·
`silent`): it falls at that end, and the level that re-opens the surface sees it down; `applied`: it falls; `staged` ·
`abandoned` (the move was made, its view comes by another road): it stays the module's; raised with no submit in the
same task: lowered and said (`[invariant] press-state:<label>`). `finalGreeneryCommitting` is one. *And the generic row
the judges lacked:* a question whose answer is on the wire is HELD BY ITS SUBMIT (`submitTicket.submitInFlight` —
bounded by the machine's own bounds; `pick-answered`, kept by hand, was its first instance).

*Red → green:* `tests/client/bottle/replayStrandedAfterRefusedSubmit.bottle.ts` — the control (the cell's commit, the
press that had its unwind) green before and after; the finish under `network` · `stale` · `refused` · `error500` ·
`silent` RED ×5 on the code as it stood (two independent runs: the three classes of game 630's file, class for class,
and one rebuild) and GREEN ×5 with the law. *Each half is needed:* with the detector's row taken out the `silent` row is
red again (`stranded-prompt/choice` filed inside the minute). *In a real browser (the box):* `console-final-greenery
.spec.ts` «the FINISH whose submit the network loses» — RED on the pin's build under the field's own signature (a
liveness stall, the page rebuilt under the test), GREEN on the cured build in 13 s; the finale's and the strand's
seventeen specs green; and the three storm games that had stranded — 630 · 621 · 648 — replayed on the cured build: 3
of 3 to the final scoring, 0 records, 14 faults over 321 submits, **the gate and the ZERO bar both passed** (their
weather did not fall on the finish this time — the spec is the road's own red, the games are three clean storms).
Guards: `tests/console/pressState.spec.ts` (8 — every end
of a submit), `tests/console/pressArmGuard.spec.ts` (the form, by the AST: a function that raises a latch and makes a
submit declares it `pressState`, or stands on a list with why — one row today; the list only shrinks).

*What this does NOT close — said by the skeptic, kept as the class's open rows:* (a) **the judges do not read the ONE
function** — `promptHeldReason` (the leak detector), the mandatory gate's rows, the bar's finale rung and the finale's
stage each keep their own list (REVIEW § 2 · L15), and `servingOwnerOf` names holds that are not live bounded scopes
(`finalePromptOwned`): stage 2's «one opinion», still owed — the family's own law is «for every applied view that asks
the viewer the function names a surface that renders and accepts, or a hold that is a live scope with a bound — and
every judge and every door reads THAT function»; (b) **a teardown that is not a latch** — a frame that left before its
answer (`handSelectController.leaveHandAfterAnswer`), the World Government panel closed before its submit
(`consoleGovScaleFocus.beginGovScaleClose` — ended on a refusal only by its private 5 s safety): by code, not replayed;
(c) **the road with no submit at all** — the box's game 3014 (B on a `parliament:committed` holding a `card` question →
the board, no plate; the support session's #200 family); (d) the table «every press × every fault of the wire × a late
answer» as the semantic guard. Each is a row of stage 9's worklist, not of this commit.

**② THE SCREEN THAT TAKES THE PAD AND CANNOT BE ANSWERED — game 632, «Парламент · A Выполняется…».** *The root:* **one
surface, two words.** The bar and the pad of the Parliament are driven by the section's STAGE (`parliamentFlow.stage`,
a module-level record reset only when the component unmounts); the arbiter, the beat judge, the leak detector, the
mandatory gate and the one-owner measure read the FRAME's phase. They are the same span — except during a LEAVE:
«Nationalist Movement» played from the hand hosts the Parliament for its outcome (the rally of the neutral delegates),
the rally ends and leaves `stage === 'rally'` standing (the shell is trusted to take the surface down), the hosted step
pops and the SAME instance stays mounted for its dissolve — and the chairman's gate (its question rode the play's own
answer) puts its plate on the bar in that very flush. A on «Открыть Парламент» inside the leave pushes a FRESH frame
`parliament:browse`; the re-show cancels the fade and folds nothing of the section's flow. From then on the frame says
«browse — reversible, accepts input», the stage says «rally — a beat in flight», A and B are TAKEN by the section and
answered with nothing, the bar is a status, the gate's own door (edge-triggered, browse-only, refused while hosted)
never opens — and no judge has a term for it: `accepting` is the frame's phase, a taken press is not a dropped one, B
is judged only on a `committed` frame. Not one line in thirty-five minutes. The class the journal closed on 2026-11-14
(«a second A inside the round trip of the chairman's quest») read the same word from the same function for another
reason; its guard cannot name this one — no hold stands. *Red:* `tests/client/bottle/replayUnanswerableParliament
.bottle.ts` — the walk's own door (the plate) RED, the wheel's door RED, the same A one second later (the section
gone) the green control; and in a real browser — game 632 itself, by one command (§ «STAGE M, STEP 2»).

*The law, two halves (the cure is the next commit — the replay lands with it):* **impossible** — a surface's flow stage
is state of its FRAME's scope and ends with the frame: a component that outlives its frame (a leave) holds no stage, and
a door asks the fourth home of a workspace («in its leave») as it asks the plate, the park and «aside for the board»;
**self-announcing** — the bar is the pad's own word: *the server asks, nothing is in flight, and the bar offers no
enabled verb* is a beat that the arbiter judges like any other, and an invariant in the supervisor's tick
(`status-without-beat` — a status-only bar over a frame that reports no beat) names the class the moment it stands, in
every unit test and every e2e spec. Siblings by the same construction: the card's WALK (`endWalkFlow` leaves `stage ===
'walk'`), eight stages of `parliamentCommandsOf` that answer with a sole disabled «Выполняется…», each ended by a
callback and none by a scope; of the same kind, not walked — the colonies hosted in the hand, «Выполняется…» off
`fleetDockUi.answered` / `colonyActAnswered` / `cardDiscardTransaction.active`, the composers' status past the press,
the start's `pressBlocked`.

**STAGE 9 ② CURED — A FLOW RECORD IS ITS FRAME's, AND A STATUS WITH NO BEAT IS NAMED (#212, game 632 — 2026-11-28).**
The stack already held the law (`consoleWorkspaceStack.ts` § FRAME IDENTITY: a flow record that outlives its frame
«must be presented by the frame that MADE it and by no other — … «Ⓐ Выполняется» as the only verb, B dead by phase»);
only the Hydronetwork stamped its record. The cure is that law as a primitive, the gate's door as a level, and the
judge the class had never had — written by an engineer under the red replay, read line by line by a skeptic («sound,
with fixes needed»: one major, mended before the commit).

- **① FRAME IDENTITY, as a declaration** (`console/frameOwnedRecords.ts`): a module declares its flow record
  frame-owned with its own reset; the record is stamped with the stack's epoch on the rising edge of «it stands»
  (derived, like a run — never written by the surface); «is this mine?» is an equality, never a guess about timing.
  The Parliament's four records are declared — the stage machine, the chairmanship, a card's walk, a card's rally.
  While a record of ANOTHER frame stands, the mounted section is that frame's PICTURE: it plays its leave out
  untouched (sealed at the refused edge), and the frame in the stack gets a FRESH section whose set-up reads a
  Parliament at rest (`parliamentMounted` reads the equality; the unmount is the records' rest). A surface with
  nothing standing goes on under the next frame as before. *Rejected:* resetting the records in place at the adoption
  (a hand copy of unmount + set-up inside a 4 000-line component, and the dissolving step would flip to the overview).
- **② THE DOORS BY LEVEL** — the chairman's gate and the seat pick open when their conjunction HOLDS (`questDoorStands`
  / `seatDoorStands`: the question stands, the overview is at rest, not hosted, not leaving, nothing of another answer
  owes the screen), whichever term moved last — not on the gate's one edge, which routinely came while the section was
  hosted. A FINISHED walk is no longer «in front» (the skeptic's WALK road: TR04 / TR37 hosted in the hand completing
  the quest — red by execution with identity off). The two doors are ONE reaction with its order written.
- **③ THE JUDGE — A SCREEN THAT OFFERS ONLY A STATUS IS A BEAT, WHOEVER's FLAG SAYS SO** (`supervisor/statusWithoutBeat
  .ts`, pure): *the server asks this seat ∧ nothing is in flight by ANY book (a declared beat, a hold, an answer on the
  wire, what the arbiter counts, what the wait graph and the kernel's table say ends by itself, a leave) ∧ the bar
  offers no enabled verb* — standing `LIVENESS_GRACE_MS` — is «not accepting»: `[invariant] status-without-beat:<kind>`
  once per spell, then the arbiter's own `stall (unserved) … holder: status` and its ladder. Game 632's state, put
  there by hand with identity off, is named at ten seconds and brought back by the ladder — where it had stood
  thirty-five minutes without a line. **The grace is the STATUS's own standing** (`observeStatusStanding` — unbroken,
  and still by the arbiter's signature of the picture): the first form read the arbiter's «time since the picture last
  moved», and the arbiter credits nothing while a player THINKS on an accepting screen — after a minute of thought the
  first second of a status would have been judged. Found by the review on the pure functions before any gate ran it;
  two cases of `statusWithoutBeat.spec` are red on that form.

- **④ THE PLACE IS HANDED OVER AT ONCE — what the box said of the cure's first form.** With ① alone the timing spec of
  the staged vote went red three runs of three (`console-martian-media-center`, «the stage was never empty while the
  hero + setup handed over»; green three of three on the build before the cure): a step entered again inside its own
  dissolve (B, then A 90 ms later) is a NEW frame in the SAME zone — the picture played its leave out to nothing under
  a frame that already stood, and only then was the fresh section born at opacity 0, the set-up released a second time
  meanwhile: one EMPTY frame. Read off a temporary witness of the mount's decision on the box (the door at 14 989 ms,
  the picture gone at 15 138, the fresh section at 15 149). The law keeps its form and gains its second half: **a
  frame that stands in the picture's own place ends that leave NOW** (`endParliamentLeaveNow` — the leave's own
  `release`, made once-only), and the fresh section is born into the phrase every entry plays; a picture in ANOTHER
  place (a step leaving with its host while a root frame comes — game 632's road) plays out where it stands. Green
  three of three after it. A blink is a defect of this program's own kind; no gate of the bottle could have seen it.

*Red → green:* `replayUnanswerableParliament.bottle.ts` — the plate's door and the wheel's door RED on the code as it
stood, the control green; with the cure six of six: rally × plate / wheel / control, walk × wheel / control, and the
judge's own positive control. With frame identity switched off for one run the rally and the WALK roads are red again.
Guards: `tests/console/frameOwnedRecords.spec.ts` (the law, and the FORM — every module record of a `parkOwnsFlow`
workspace is stamped or says why not: the worklist for the next record), `statusWithoutBeat.spec.ts` (14),
`tests/client/console/parliamentFrameIdentity.spec.ts`, `parliamentQuestionDoor.spec.ts`.

*The box, the cure's final form (beside the owner's game — the gentle mode):* the thirty Parliament specs and the
finale's — 198 passed, one red; game 632 itself reaches its final scoring (22 minutes, one worker); the staged vote's
timing spec 15 of 15. **The one red is NOT the cure's, and it cost half a night to prove**: `console-parliament-live`
«the law's setup never shows through the landing» read 0 of 24 on the builds before the hand-over and 5 of 26 on the
builds with it — and the code the hand-over changed does not run in that flow at all (a temporary witness in the
edge's handler came back empty). Run again, an hour later, with every trail printed: **3 of 12 on the build without
the hand-over, 5 of 12 with it, 2 of 14 on the build before the cure (today's main)**. The first split was chance
(a one-in-sixty one), and a verdict read off it would have thrown a correct half of the cure away. What stands on main
is a race of the PRODUCT: the law's setup is released by a GSAP fade (110 ms) over a CSS transition of the same
opacity (`con-composer--ledgerflow`, on for every political entry — «never a scripted chase», says the rule three
lines above it), and that fade ends 5 ms AFTER the lift hands the card to its arc (150 × 0.7) — a tick in that window
paints the card flying over a setup still standing. Stage 8's kind of defect, found by its own spec; the next commit.
*The lesson for the method:* a red that appears with a change is a hypothesis about the change only until the build
WITHOUT the change has run the same number of times in the same hour.

*Open, said by the review and kept as rows of the class:* **(a)** stamp 0 — a record that RISES on a leaving instance
while no frame of its kind is in the stack is nobody's until a set-up or an unveil (no road a player can walk was
found); **(b)** the successor rule spares an unopened walk / rally but not the answer's debts seeded for it (cubes,
queued bonuses) — a second play answered inside the first step's leave would replay what already stands; **(c)** the
nested instrument's leftover on the outer stage (the same epoch, by the stack's design); **(d)** `barVerbs()` reads the
painted bar (the DOM, beside `barOffersBack`) because the supervisor's port is frozen — a fact the debt ledger cannot
see; **(e)** the judge is blind to an ABSENT bar and to a LIT verb that does not answer (game 602 — colonies:browse, A
lit, 45 presses): the judge per QUESTION is the class's next step; **(f)** the same construction outside the
Parliament — the colonies hosted in the hand (`coloniesLeaving`, `colonyPickLatch`), the other «Выполняется…» flags.

**STAGE 8, THE FIRST DEFECT CURED — THE SETUP HAS LET GO WHEN THE CARD LEAVES ITS LIFT (2026-11-29).** The red that
was not stage 9 ②'s (above) is stage 8's kind exactly: a release PROMISED as a fade and SHOWN as a cut, and an order
of two motions kept by two clocks that happened to agree. Read off the spec's own recorded trail, every run printed
(38 runs on three builds, 10 red): a green run reads «setup gone» and «flying» on the SAME sample; a red one reads
`flying` 32 – 33 ms after the stage rose and the setup gone 44 – 63 ms later.

- *Two drivers of one opacity.* The law's surface carries `con-composer--ledgerflow` — a CSS transition of its opacity,
  200 ms, on for every political entry — and the landing released it by a GSAP fade written per frame: every write
  re-aimed the transition, the painted value trailed the tween by most of its length, and the tween's end
  (`visibility: hidden`) cut the column at whatever it had reached. The rule three lines above that selector says «a
  CSS transition … never a scripted chase»; the landing was added beside it later.
- *Two clocks for one order.* The fade is 110 ms; the lift hands the card to its arc at 150 × 0.7 = 105 ms
  (`HERO_LIFT_HANDOFF`). A tick that lands in the 5 ms between them publishes `flying` over a setup still standing —
  at 60 Hz about one run in six, more on a box that shares its GPU; the hand's play composer carries the same pair.
- **The law** (`console/played/landingSetupRelease.ts`): the release is ONE driver (`transition: none` on the layer
  for its whole length, the layer MARKED releasing by an attribute), and it is ENDED by the scene's own edge — the
  played-hero scene settles every release still playing in the very task it publishes the phase past the lift
  (`settleLandingSetupRelease`, one call before all three exits). The fade is created no later than the lift, on the
  same clock, so what is left at the hand-over is under a tenth of the opacity: never a visible cut, and right on a
  starved frame by construction. Both composers (the law's stage, the hand's play) call the one module; no module
  state — the registry is the DOM.
- *Red → green:* `consolePlayedHero.spec` § the workspace host — a synchronous watcher reads the layer at the
  PUBLICATION of the phase past the lift: «standing, releasing» on the code as it stood, «hidden» now;
  `composerLawPlay.spec` (the law's surface is released through the module, a refusal brings it back clean);
  `landingSetupRelease.spec` (5). In a real browser, the same box, the same hour, beside the owner's game: **40 of 40**
  where the three builds before read 10 red of 38.
- *What it says about the instruments (stage M / stage 8's book):* the defect was invisible to every net — no hold,
  no wait, no line; only a spec that RECORDS what is painted saw it, one run in four. Two witnesses the book should
  own, so the next one names itself: **(1) the double drive** — a script animating a property a CSS transition of the
  same element owns (checkable when a tween starts: `transition-property` × `transition-duration` of its target);
  **(2) an order kept by two durations** — two motions whose promised order is not an edge of one of them. Rows of
  stage 8's worklist, beside the design's slices.

**STAGE 8 — A MERGED CORPORATION's DRAW IS ONE FLIGHT INTO ITS SEAT, NEVER A TELEPORT (2026-11-29; the box's count,
game 3021 — `tm-fz-p-audit/reports/B7-*`).** A campaign merge (Ecoline the lineage, Pharmacy Union merged on top; CI
game 594 — Point Luna by Merger — the undeclared road): the merge card's preview was never asked, its draw undeclared at
the press, no seat mounted; the reveal-edge watcher asked the seat to EMERGE the card before the hero's reveal, from a
shelf face not painted yet — two ticks of retry, then `[start-emerge] degraded to teleport` (a NOTE) and the card stood
in its seat with no motion; when the face WAS found, two Pharmacy Unions for the whole flight. *The laws:* the draw is
DECLARED at the press (`pressPlaysCard` — one rule for the preview list; a corporation already on the tableau is never
previewed as a drawing play); ONE MOVER PER CARD (a card in a hero transaction is the transaction's until revealed —
`playedHeroHoldOf`; the emerge waits for that edge as a bounded kernel wait; an undeclared draw is seated by the ANSWER;
the seat card is unveiled at its landing and snaps under the proxy); an emerge that still cannot fly says
`[invariant] start-emerge:<…>`, counted. *The box's verdict on the first form, and what it taught:* two reds, both
true about the product — the merge's reward beat now plays after the reveal and a pill «A Оплатить» stood lit while
the pad refused (one gate `pressOffered` for every pill of the deployment; the rewards of a Merger-rule press checked
against the answer), and the seat's hand-over was a 160 ms crossfade beside the proxy (snapped). *Red → green:*
`consoleStartScene.spec` (the merge preview, the seat at the press, no take while the hero carries the card, one
picture through the loan, the gains beat), `consolePlayedHero.spec`, `cardPlayPreview.spec`, `startSeatOneMover.spec`.
*The box:* games 3021 · 594 · 653 · 629 to the final scoring with no `start-emerge` line; the start / campaign /
first-action specs, 118 tests, 0 red. *Open:* the Merger fee told only as the M€ row's net change (a departure token
after the gain needs a design); `waitQueueIdle` callers beyond the start read the hero's transaction now — no caller
changed.

**#198 · #215 — THE BOARD's GLIDE HAS AN OWNER, ITS WAIT IS BOUND TO ITS EVENT, AND A LOOK ASIDE OPENS NO WAIT CYCLE
(2026-11-29; the box's count, game 3097 — `tm-fz-p-audit/reports/B5-*`; the bottle's seeds 795 · 5239 — `R2-i215-*`).**
#198 (the curtain's `board-fit`, CI game 630) and 3097 (`wait-graph/ceiling/board-geometry:stable`): `boardTweening`
was lowered in ONE place, inside a look that stopped silently on a hidden stage, resumed by one branch of a
ResizeObserver callback; `waitBoardGeometryStable` was a hand-written 4 s wall poll; the remote landing held the
BLOCKING hold through it while the viewer's placement it would wake was held by that landing — a cycle through a
latch. *The laws:* the glide has an OWNER that ends it (`console/boardGlide.ts` — a child scope, one look a frame, a
look that cannot measure ends it by name, a motion-ceiling bound said only on a painted page); the wait is the
caller's kernel `until` on a reactive predicate; the HOLD is for the FLIGHT — the lead-in keeps the order by an entry
block and a notification-only hold, nothing blocks through a wait. Ratchets `ceilingPollRatchet` / `wallPollRatchet`:
a hand-written poll on a deadline only falls (the worklist: 31 rows in 25 files). #215
(`quiet:board-beat-settle`, deterministic in the bottle) was a real WAIT CYCLE the B5 cure did not touch, broken only
by the sitting rise's 15 s net: the player's Parliament LOOK aside for the board shut every door into the
generation's sitting; the stack's return waited for the sitting, the sitting for the board's story, the story for
another seat's landing behind the player's cover. The look aside no longer shuts the sitting's door, and a screen
hand-off counts the PLAYER's time only while every cover of the board is the player's. *The box (real browser):* 73
specs green (the glide, the landings, the camera, the sitting's doors, the generation scene); games 3097 and 795 to the
final scoring, 0 records, 0 doors; the bottle's 795 and 5239 — red on the head — clean. *The Moon* (a frontier board,
two `.board-cont`): each glide ends on its said bound — the frontier row `board-fit` becomes `board-glide:at-target`.

**THE ONE-OWNER LAW — #110 · #111, AND ITS TWO ROADS #218 · #219 AND #186 (2026-11-29; `tm-fz-p-audit/reports/O1…O4-*`,
`R2-i218-*`).** The measure's MISS / pad-MISS (the function «who serves the question» and the screen or the pad
disagreeing) and the box's B1 · B3 · B4 and two of B8's doors were ONE family: a question set aside with no door
back. *The laws* (built red-first by the property each field road broke, three skeptics, 30 findings — 21 fixed, 4
held as rows with reasons, 3 rejected with evidence): **L3** the plate of a set-aside question is its RESTORE card,
and the way back leads to the ANSWER, by level, for every host; **L2** a step is its host's — it parks and comes back
with it; **L1** a frame earns a question only through its door, and adoption is ONE verb and a LOAN (a borrowed look
is handed back by a frame-owned record); **L4** the gate by ENTRY for an owner still to enter. Guards: `ownerLawForm`
(the form of every law, no exception rows), `restoreWayBack` (hosts × kinds), the replays `replayOwnerLawAnnounceGate`
(10 roads, 1 green on the code as it stood) and `replayOwnerLawSittingStep`. *Open rows:* N1 (`routerController`), the
per-kind `parkOwnsFlow` term, `serves` tied to the anchor, the earlier per-kind cures.
**#218 · #219** (the bottle's 154036, deterministic): the board's RT wheel outlived the stack's return and its «Карты»
pushed the hand as a step over the Parliament's `executing` beat; the rally's ending popped the TOP — the hand — and
the beat stood with nothing in flight until the arbiter. *The laws:* THE RETURN TAKES THE SCREEN BACK WHOLE (both
return doors close what the board home opened; an unanswered pick the plate hosts folds through its own door) and AN
ENDING TAKES ITS OWN FRAME (`endWorkspaceStep` — never «one off the top»; the ratchet `stepEndingGuard`, no exception
rows, found two more flow endings of that shape). **#186** (the branch's own CI, red 3 of 3 — and, read in the
bottle, a hole of MAIN too): the hosted hand step answered ELSEWHERE stayed for ANY hostable next question; the
sitting's take (a resolution's draw — always the Parliament's) and its gate (`parliamentPhase`) kept the hand standing
over the sitting — the 90 s `[sitting stall]`. *The law:* a step lives for its question, and A QUESTION ITS HOST SERVES
IS THE HOST's — decided by the one-owner function (`servingOwner.hostedStepStaysFor`), never by the kind. The spec's
second red was its own probe (the restored section's entrance pose read as «the body stood empty»): the body is
judged inside a painted section, and a NEW claim keeps the probe from going blind — the section never stands
unpainted outside its entrance. *The box:* game 154036 and 53 specs of the roads the three changed — 0 red; the
colonial ×3; the support's 155032 / 155047 (#166 · #220) clean on the branch.

**STAGE 8 — «ФОРА» FOLDED WHILE ITS GAIN IS OWED: THE COVER PROOF READS THE OWED LIFE, THE PARK IS THE GAIN's STAGE
(2026-11-29; the box's night pass, game 5122 — `tm-fz-p-audit/reports/R2-cover-*`).** The book's first field red:
«Фора» promised on the board behind its own ocean, the player's B on the returning start, then the hand — the gain's
story ended `untold covered` as a DEFECT naming the hand, and no record could say whether its turn had ever come.
Two causes. **(1) The proof counted from the promise**: a story whose turn had not come yet (a scene of the same press
held the screen — the placement camera's exit) could never earn a cover the player opened after the wait. *The law:*
the cover proof is read over the story's OWED life — the presentation ledger's own measure (`owedAgeOf`): the looks
the story WAITED on somebody else's time are not of it (`StoryStage.turn()` → `waits`, answered from the SAME look the
ledger's `waitsOn` reads — `startBonusGain.lookOf`); one OPEN look breaks the proof for good and the defect's line
NAMES that look; a wait the visit's bound let go is no cover. **(2) The fold dropped the stage** — the reading the
skeptic proved in code: B parked the start, and the orphan path of its lifetime hold (`startHoldOrphaned`, #128) let
go in the same flush (the opening over by the server, nothing «owed» it asked about), the anchor died, the park's
dead-frame rule dropped the frame, and the gain's turn read «the start scene is not on screen». *The law:* the orphan
path waits for what the scene's own release waits for — an owed or flying gain (`bonusGainStands`); the parked start
IS the gain's stage, said in the park's own flush (the scene's unmount asks the turn). *The instruments:* every change
of the gain's turn is said once to the trail (`bonus-gain:turn`); the autopilot writes a story's first line with the
page's trail beside it; `__conReady().wsParked` tells a parked frame from a dropped one. *Red → green:*
`startBonusGainStory.spec` (the 5122 road planned; an open look and the owner's own time stay defects),
`storyBook.spec` (a wait keeps the proof standing), `consoleShell.spec` (B on the returning start under an owed gain —
`owed:parked`, never `owed:gone`). *The box:* the new `console-bonus-gain-fold.spec` — **RED on main at its own claim**
(the road `owed:live → owed:gone`), green on the cure; `console-bonus-action-handoff` 4 / 4; game 5122 to the final
scoring. *The method's lesson:* the first box run of the new spec was red on BOTH builds at its set-up — `corporationsExcluding()`
dealt Inventrix, and A on «the trip» was «Выполнить первое действие»; the two bonus-window specs now keep the
corporations with a mandatory first action out of the deal (`FIRST_ACTION_CORPORATIONS`), as their comment always
said. *Open:* the gain TOLD where the player is (the card-reaction stage) — slice 3, a design of its own.

**STAGE M — THE PILOTS' HANDS, ROUND 2, AND WHAT THEY FOUND (2026-11-29; `tm-fz-p-audit/reports/R3-hands2-*`).** The
rule has an INVERSE as binding as itself: a hand never walks around a screen no player could read — the skeptic moved
two of the round's rows from the pilot to the PRODUCT, and one first form of a product fix was thrown away (it worked
backwards on the field's real grid). *The product (CI game 153009, reproduced in the bottle):* a second B in the gap
before a finished workspace closed itself collapsed a flow that was OVER — «Вернуться к решению» for a decision that no
longer existed, the pass grey, Martian Census refusing A, the one-owner function saying «free». *The law:* a finished
flow over the free turn is not collapsible (`outcomeController.finishedOverFreeTurn`, the conclusion's own test) — no B,
no «Свернуть» on the bar. *A pick's first focus is a fact* (`__conReady().colonyFirstFocus`): both pilots file
`autopilot/first-focus-refused/colony` — a product defect — when it stands on a refused tile; 5114's road replayed whole
opens on a legal tile (the field's refused focus was the pilot's own ◀). *The hands:* commit only through the server's
`buttonLabel` or a known commit word, press only lit verbs, resume only at the board home, walk off a refused tile only
for a cursor the pilot moved. *The verdict:* the branch's whole E2E green; its Autopilot (46285440233, 24 + 24 games) —
the browser **0 records, 0 doors: THE ZERO BAR PASSES for the first time**; the bottle 0 defects, 0 doors (its bar held
by the layout-blind info classes — stage M ③). The box: games 5016 · 5114 · 153009 · 153040 to the final scoring, no
door; the 19 specs the product fix touches green.

**STAGE M — EVERY RUN OF A REPEATED TEST IS JUDGED (2026-11-30).** CI's Monkey 46320192470 (a cure's proof run: one
table, one seed, ×16) filed `stranded-prompt/projectcard` in TWELVE walks, and its report said «1 walk(s) · records 0 ·
defects 0»; only the one-owner measure, which reads every file, made it red. The report keyed the files by file and
title and kept one repeat — in the records, the stories and the whole games; a fourth loss stood at a writer (the
shadow findings' file, named by its retry alone). *The law:* A REPEAT IS A RUN OF ITS OWN, NEVER A RETRY OF ANOTHER —
one key, `lastAttempts`. The field's artifact re-judged: 16 walks, 12 defects. *What it had cost:* of the eight newest
dispatched proofs three had used repeats (45737267738 — 21 walks read as 7, the run #153 was closed on; 45324492006 —
6 as 1; 45160934305 — 4 as 1); re-judged whole, 0 records in each — they stand. **The older dispatched runs were not
checked.**

**#200 — A DEAD PHASE ROOT IS NO HOME FOR A FLOW, AND A FLOW BEAT's ACKNOWLEDGEMENT IS A LOAN (2026-11-30;
`tm-fz-p-audit/reports/R4-i200-*`).** The box's game 120: a draft asked, nothing serving it, `frames [], parked []`.
**How the restored sitting came to stand under the draft was NOT reproduced** (about forty bottle roads, 120 seeded
games); the last picture was reached by state three ways. *The cause of those:* `goBoardHome` kept a phase root whose
anchor was dead and stood the draft over it — it is kept only while the anchor lives. *The net, as a law:* a FLOW
beat's acknowledgement is a loan to what its door stood up; when nothing holds it the plate comes back, and
`mandatory-gate/loan-returned` names the ending that took it. No loan returned on ~70 legit roads. *Open:* the field's
first half; a closing phase root still takes a lateral frame that entered while the root was live.

**#216 — THE EDGE READS WHAT THE PLATE's DOOR READS (2026-11-29).** A held beat whose question's own home stands on
stage is served in place, a task's as a flow's (`heldBeatServedInPlace`, one predicate for the edge and the door).
*Under measurement since 2026-11-30:* it lies in the window in which the Monkey turned red on the second standard
project of Established Methods (#224 · #225). Shown: the strand happens WITHOUT it (its hunks reverted — 4 of 16
walks; unchanged, the same hour — 9 of 16; p = 0.15). The larger pair, its rule written before its data
(`reports/R6-probe-216.md`): 27 of 40 without it, 19 of 40 with it — p = 0.11, the OPPOSITE direction: **not shown to
move the rate** (never «no effect»), as predicted from the code (that question makes no beat in the prelude phase).
The strand's root is the turn rule, below. The task beat's own loan is below it («B means what it means»).

**CI #224 · #225 · #153 — THE END OF A TURN NEVER TAKES THE WAY BACK TO A QUESTION STILL ASKED (2026-11-30).** The
Monkey's `field-start-deploy-leave`: the second standard project of Established Methods, set aside with B, lost its
way back at once. **Two cures landed before this one and neither was it** (`83e553104f` — a neighbour; `029e224419` —
a real fold): each time CI's repeated walk said so, while the box read 0 strands of 36 — a green that proved nothing.
*The root:* the off-stage turn rule (#180 · #191) read «not the action phase» as «the turn is over», which the prelude
phase is not; the one line that names a drop was MUTED for this drop. *The laws:* every phase answers for itself
(`actionTurnsOver`, total over `Phase`); a park carries the identity of the question it was made over, and the turn's
end never takes it while that question is asked; a drop that takes a live question is a defect, said. *Red → green, by
state:* the bottle's `replayTurnRulePark` prints CI's trail to its last verb, its control green before the cure; each
law alone cures it, both off are red again. *Open:* no road of the product was found where only the second law saves
the question. *CI's verdict:* the ×16 walk on `31706cf38a` (46335219035) — 16 of 16 clean; the same count finds the 13
strands of the run before it. **What it rests on is 5 walks, not 16:** the strand needs the start GONE before the
question is set aside (the walk's span `opening|projectCard:projectCard … → out`), and how often that order comes is the
machine's race. In it, before the cure, 39 of 39 walks stranded (five runs: `83e553104f` 12 and 9, `029e224419` 5,
`7b057fb7b3` 13 — every one); with it, 0 of 5. In the other order (the start parked under the step) 0 of 25 before and
0 of 11 with it. **A clean repeat counts only the walks that
reached the state.** A first reading of the same numbers — «#200 may have raised the rate» (13 of 16 against 5) — is
WITHDRAWN: the share that moved is the order's, and `31706cf38a`, which carries #200 too, has 5 of 16 again.
*Found by the same walks:* in the walks whose question kept its way back over the parked start (11 of 16; before the
cure, exactly the 3 that did not strand) the one-owner measure reads `opening-disagree` once — `or:actionMenu ·
game>step · release → out`, 156 – 161 ms: the server asks the menu while the start still shows its step. It is not new;
the strands hid it (#239).

**#239 — A STEP'S LEAVE IS A BEAT, WHICHEVER STEP IT IS (2026-11-30).** «A hosted step on its own entry / leave is a
beat, never judged» was a rule already, read by both judges of the opening — each with its own spelling of it, and both
knew only the hand's. *The law:* one reading (`startStepInTransit`), and the leave of ANY step is a fact of the stack
(`hostedStepLeaving` — the TOP frame `completing`, by the phase it really stands in). Narrow on purpose: never
`executing` (the step owns its question until the answer comes), never a frame below the top. *Red → green:* the
bottle's `replayTurnRulePark`, its start under the screen — CI's very spans, red on `31706cf38a`. *Nothing is excused:*
a step planted in a leave that never ends is named by the liveness arbiter at 11 s and taken down at 13 s, with the
reading and without it alike, the start serving its question or not; the two rows are tests now. *Closed* by
the rule written before the data: over two ×16 runs (46351132731, 46353933129; `9d430ec2ca`) 4 + 2 = 6 walks had the
start under the screen and none reads `opening-disagree` — nor does any of the 32; the zero bar passed in both. Six
walks, by presses: it is the state that was reached, not a count of the screens that can reach it. *And #224's total
with its cure:* 0 of 31 walks that reached the state stranded (5 + 12 + 14: three runs on two
commits), against 39 of 39 before it.

**B MEANS WHAT IT MEANS WHILE ITS SCREEN OPENS, AND A TASK's BEAT IS LENT TO THE HOME ITS QUESTION IS ALIVE IN
(2026-11-30; `reports/R6-task-loan.md`).** The meeting of #216 and #200: a task's question acknowledged and its home gone
with no answer left nothing on screen that leads back to it. *Found by keys:* B while a hand that stands ALONE is still
opening (60 – 600 ms after the plate's A or the wheel's «Карты») reversed the flight and dropped the hand with nothing
set aside — 32 of 40 probe cells stranded, the generation open, the turn rule not involved. *The cause:* B in an opening
IS the screen's B («свернуть», as the bar says); the rule of a hosted hand (R15) is the rule of any hand its question is
answered in. *And the picture:* both used to SNAP the flight, so the whole hand stood open on the grid for a moment and
was gathered from it — now the pack turns back from where it is and the park comes in the press's own task (the form of
`collapseWithHandGather`). *The net, #200's own loan:* a task's acknowledgement is lent once its question is alive on
the exact surface that answers it; the player's set-aside, or an accepted answer, ends the loan in the same write; a
home gone in any other way gives the plate back and files `mandatory-gate/loan-returned/<kind>`, a defect. *Red →
green:* `replayTaskBeatLoan`, 46 rows — 25 red before (21 controls green); the cause alone leaves the 9 «home removed»
rows red, the net alone leaves 16 (the two ablations were run on the snap form, before the rebase); all 46 green on the
merged tree, the turn rule and the reversal included. *Not shown:* a rule road to a question in a hand standing alone
(its questions come from an engine seam); a product road that removes a home without the player. *Open:* the colonies' own door skips the plate; «served in
place» and the loan's hold read a home by its KIND, not by its mode (a standard project opened unannounced beside a
hand — a probe, not traced).

**THE HOME OF A QUESTION IS THE SCREEN THAT CAN ANSWER IT (2026-11-30).** Two workspaces serve the kind `projectCard`:
the hand plays a card, the Standard Projects choose a project. #216's «served in place» read the kind alone: a standard
project asked while the player looked at their HAND was acknowledged with no plate, and the Standard Projects took the
hand's place. Cured there alone, the wait graph — the kind again: «the hand waits for that question» — named a cycle of
the plate behind it after six seconds. *The law:* one function (`questionHome.frameAnswering` — the kind AND the mode,
`screenAnswersTask`), read by the plate's in-place rule and by the graph's two edges. *Red → green:*
`replayWrongHomePlate` — red on `9d430ec2ca`; with the cure the hand stands past every net's window with no line, B
brings the plate, its A the Standard Projects; the control (a card to play over the hand) is served in place before and
after. *Not shown:* a rule road (the question comes through an engine seam); the mirror, a card to play asked over the
Standard Projects (off-turn the wheel does not open them; the predicate's spec holds it); a browser. The
graph's source guard (`waitGraphClaimHold.spec`) now holds both edges to that one function. *Open:* 12 reads still find
a home by the kind alone (`tests/console/questionHome.spec.ts` counts them and only falls). Seven of them were READ on
`36715a5d68` by the support — read only, no red test, no rule road shown: `supervisorController` 868 / 878
(`reopenOrphanQuestion` — a frame of the kind in another mode reads as «already answered») and `outcomeController` 401
(`followUpStepOwed`) · 959 (`frameServesLiveQuestion`) are candidates, each with a red test first (the support's);
`supervisorController` 410 and 1287 decide nothing (the evidence, a test control); `outcomeController` 494 asks who
EARNED the prompt, another question. Not read yet: `mandatoryController` × 2, `routerController` × 2,
`ConsoleParliamentSection` × 1; the task loan's hold reads the kind too.

**…AND THE FORCED TEARDOWN SPARES THE SCREEN THAT CAN ANSWER (2026-12-01).** The candidate `frameServesLiveQuestion`
of the entry above, closed. It is one of the things that keep the ghost test (`stuckWorkspaceIsGhost`) from tearing a
workspace down: «this frame serves the live question». It read the kind alone, so with the hand and the Standard
Projects both on the stack, the one that stood first was protected whatever was asked, and the only one that could
answer was not. It asks `frameAnswering` now. *Red → green:* `ghostTestReadsTheMode.spec` asks the controller's own
predicate with both frames in both orders, for a standard project, a card from the hand and a generic question: 4 of 6
red on `818b9873b3` (each time the first frame had been protected), 6 of 6 green with it. A generic one is the task
host's and protects neither frame now. 11 reads by the kind alone are left (`questionHome.spec` counts them). *Not
shown:* a game that stands both frames with such a question, the forced teardown itself, a browser.

**A VISIBLE FAULT, FOUND IN THE FRAMES: THE VIEWER'S COLUMN RAN OFF THE DECK'S SCREEN (2026-12-01).** Not a freeze. On
the handheld profile at 1280×800 the right column of the card viewer ended at 1302 px, with the RB badge of its tabs
cut in half (a frame of 2026-10-23 has it too). Beside a 320 px card there are 480 px, and the Deck's 24rem took 502
with its margin. The fit did not know it: it read `--con-rules-w` on the HTML element (21rem), and the 24rem stood on
`.con-root`. *The cure:* the fit reads the width ON THE DIALOG, where the columns take it, so it sees a scene's own
width too (the Parliament and the party keep their 21rem). The Deck's column is 23rem, .6rem from the card, with .6rem
of air at its sides, and on the last rung of the rules the head gives up 11 px. *The first version failed the rule
written before its data:* 21rem for every column was inside the screen, but the sentences went from 436 px to 376, and
five of the ten longest rules began to scroll. *Red → green:* `cardZoomFitGutters.spec` (2 of 2 red: the fit read the
page); `viewerColumnToken.spec` (the token stands on the html level or on the dialog; over the styles of `818b9873b3`
it names exactly `.con-root`). *In a browser* (the box, no game seen; the rule's bar only got stricter): on the old
build the new check of `console-action-focus` is red on the Deck (1302 > 1280) and green at 4K. A throwaway probe of
the ten project cards with the longest rules, each read by its name, ended at 1302 on all ten, and three of them
scrolled. With this and the next fit fix (below) the check is green on both profiles, all ten end at 1272 and none
scrolls. The frames of the functional run were compared with those of the build before these changes: 104 of the
viewer's and its neighbours' frames. 91 are the same, and no frame of the viewer at 1080p or 4K differs by more than 6
px. The 13 that differ: the Deck's viewer (its column was meant to move, the tender's included), one of them with the
archive text caught mid-reveal before; three frames of a corporation card landing in its slot (a moment of a flight,
not of this change); and four differ by 3 to 88 px. *NOT fixed by this, and old:* a TENDER's certificate in this
viewer on the Deck. It is wider than a card (460 px), and the fit never makes a face smaller than its own size. So
there its rules still run off the right edge (a word of the first one is cut) and the command bar covers the
certificate's foot, as before. It gets a fix of its own. *Not shown:* other widths of the handheld profile, the
reading magnifier (115 and 130 %), the corporations' and preludes' texts.

**THE RETURN'S THIRD DOOR: A START THAT ONLY HID ITS SCENE TAKES THE SCREEN BACK WHOLE (2026-12-01; #25, the Monkey's
`start:reactor-face` on `venus-trade-unity-bonus-2p`, seed `fz-s1`: 5 search passes of 6, 3 repeats of 3 on the Steam
Machine and one traced walk).** All nine saved frames show one thing: the RT wheel stands over the start at «ПЕРВОЕ
ДЕЙСТВИЕ», and the bar has the START's verbs. In the traced walk the wheel covered the corporation's face for the
whole wait, which ended on its 2.4 s budget (the line prints the hard bound, 8,000: to be corrected apart). *Why:* the
first action's city sends the start aside by a PAINT yield. Its scene hides (`startSceneVisible`), its frame stays on
the live stack, the board is home, and RT opens its wheel. The law of #218 · #219 closes the board home's layers at
the stack's two return doors, and this return goes through neither. So the wheel stood over the returned start. A
trace of the pad's rungs in the bottle showed the start taking the press of B, of ArrowLeft and of A, and the wheel
only the release. (A notification card takes the first B by design, so the old walks' B can't be told apart from a
card's.) *The law:* the board's turn ends on the fall of ONE fact, `startAsideForBoard` (the scene hidden, its frame
alone on the live stack, the fact the board's own stories read too), while the start is still there: when the scene is
back, or a step was pushed onto it. The stack's third door, `endBoardHomeTurn`, closes what the other two close. A
start that ENDS while it's away leaves the board home, and its wheel stays. *The plan this replaced:* pausing the
wait's budget under an overlay of the player's would have kept a scene waiting behind a wheel that takes no presses.
*Red → green:* `replayStartReturnsWhole` (a synthetic layout; the moment is the board's own offer of the wheel while
the start is away): on the old code RT and LT are red, and with the law both are green. Four controls: no wheel; a
wheel over the placement stays, and B closes it; so does one after the opening is over; and the start's frame closed
by `closePhaseRoot` while it's away (the stack's own verb, no road of a game is known) leaves the wheel.
`hiddenSceneGuard` ⑦. Seven mutants turned the guard red. The replay is red for four: the door that closes nothing,
the edge nobody watches, the edge on the rise, and the edge that fires at the start's own end. That the frame must be
ALONE, that the board's stories read this same fact, and that the watch ends with the shell are held by the guard
alone. The watch stands in the wiring from the shell's mount to its end, not in the table of reactions: the table may
only shrink (`shellControllers`, which refused the first draft), and the fact reads the port, so the controller can't
watch it as it's built. *Read, or seen in a look, not tests:* a start minimised by B is parked, and the park's return
is one of the two doors. A prelude's oceans take the whole stack aside, and a wheel opened between them is gone when
the second is asked, the same on both codes. *Not shown:* what hid the start in the saved walks is inferred from this
road; the other things that hide it (a placement held behind a foreign tile, the government scale, a question's own
surface, the watchdog's yield) end on the same edge but were not walked, and what the player sees under a question's
own surface is another question; two placements in one paint yield (no road known); the older sightings of the class,
`field-start-sbp-triton` among them. The synthetic layout itself files two board classes, so a second record of those
two would not be seen.

**A WALK ENDS WHERE ITS PAGE LEFT, ONLY THE FINAL SCREEN IS A WAY OUT, AND A STUCK CURTAIN ENDS NOTHING (2026-12-01;
#257, the freeze gate's seed `d20261201`, `finale-diverted-bare`:
`liveness/stall/presses-no-effect/none/endgame:browse/deaf`).** Not a fault of the game. Press 29 of 60 was A on the
final screen. It asked the browser to leave (`navigateWithCurtain`: the curtain, then `location.assign`). A browser
does. The bottle can't navigate, so its curtain stood and absorbed the other 31 presses (`absorbed:scene-curtain`,
every one), and the arbiter rightly called that screen deaf. The same class came on `152f104d9c` and on
`a60eeb02df`, so the landing of that day didn't bring it. It is #115 again: that cure gave the autopilot a stop and
the Monkey none. And its stop read the curtain (`.con-load`), so a curtain that was really stuck would have ended the
game's finale unseen.

*The law, four parts.* (1) **The page's own REQUEST to navigate ends its walk, never its curtain** (`pageLeft`): the
Monkey's walk, the replay of its steps (so the shrinker) and the autopilot's whole game. A curtain with no request
ends nothing: the presses go on and the arbiter files it. (2) **A page's FIRST request counts whenever it is made:** as
the page boots, in the walk, in its last tick before a reload, or in its last word. A page that has left has no
last word of its own, because a browser would have no page to judge (`lastWord`). The one exception is the autopilot's
finished game, which still gets the spell its stories end in (`gameLastWord`). (3) **The one way out is the FINAL
SCREEN: the game is over on the SERVER and on the PAGE** (`leaveDefect`). Both phases are read inside the page's own
call (`openPage` → `pageLeaves()`), never later, so a game that ends in the meantime can't make a leave from its
middle look like the final one. A phase that can't be read is `unknown`, never `end`. Any other leave is a defect,
`bottle/page-left/server:<phase>/page:<phase>`, filed with where it happened. The shrinker looks for that same
leave, and the autopilot's game ends `left`, never `finished` or `capped`. (4) **The gate refuses such a walk or
game by a list of its own** (`totals.leftMidGame`, `autopilot.left`), whatever its baseline has, and a walk that
recorded no phase too. The filer files it (`<source>|page-left`), unless a new class already names that very leave.
A walk that left from the final screen is whole, and the report names it: PAGES THAT LEFT, after how many presses,
with both phases. A crash is still `harness`, and the gate is red on it.

*Four holes, each found before this landed.* The first version had part (1) and nothing else, and any leave ended a
walk as `[LEFT]` with the gate green; before #257 such a walk was red, because its curtain stood. The review found
that. Shown with the real gate on that version: `aerial-mappers`, made to leave by the product's own curtain before
its 6th press, gave exit 0, `GATE: pass` and no record, with 54 presses never made. The law's own first draft then
left three more: the autopilot filed no leave in its finale (a page that still played there gave `finished`) and
watched none before it (after a leave it made every press it had); a leave the gate refused but its baseline already had
opened no issue; and a page that asked to leave in its last word, or before its first press, was not judged. The last
one was shown with the gate too: a reload put 5 s into the last word gave exit 0 and `GATE: pass`, and the bottle
counted the request. (The first run of it had no such witness, so it says nothing.) With the law, the same two
leaves are refused: exit 3, for the leave and for its new class. Both lines were put in for a run and taken out again.

*Red → green:* the gate's own table and seed: RED on both commits, GREEN with the law (29 presses, `[LEFT]`,
nothing filed). The gate's report over a crash put there on purpose is RED. `monkeyReport.spec`'s new rows were red
for the weaknesses themselves (the gate passed a mid-game leave, and the report called a game that left «capped»),
and they refuse a leave whose class the baseline has. `findingsProof.spec` was red with nothing filed.
`replayPageLeaves` (23 tests) has: the gate's own walk and its replay; for each pilot, the page that asked and a
stuck curtain nobody asked to leave by; a mid-game leave by the curtain and by the product's own reload
(`INVALID_RUN_ID`), each again with the game ending in that very call; the server over while the page still plays;
a phase that can't be read; a request before the first press, in the old page's last tick and in the last word;
the shrinker; and the autopilot mid-game, on the press that reaches its cap, in its last word, and on the last
press of its finale. *Mutants:* 36 faults, one at a time on the final code, and each turned a named test red (9 in
the walk, its replay and the last word, 7 in the phase, the finding and the shrinker, 10 in the autopilot, 10 in
the report, the gate and the filer). *Not shown:* the autopilot never took the final screen's way out by itself in
250 presses of six streams, so its tests ask by the product's own verbs. No press of a real walk is known to ask to
leave mid-game: the tests and the two gate runs make it happen. On the curtain's road a test calls
`navigateWithCurtain` itself, because no mid-game press does. On the reload's road a test only gives the page
another run's id. The refusal, the alert and the reload are the game's own. A reload reads the same as a
navigation (jsdom says one thing for both), so a walk ends at either. (The last line's own rebuild of the page is
never such a leave: the bottle takes it by its own hook and counts it apart, `rebuildsAsked`, and its line is
filed before it.) The browser's Monkey has no such stop and was not looked at beyond its code.

**A STEP THAT COMES BACK IS PAINTED WHERE ITS HOST STANDS (2026-12-01; #110 and #134, one event in the autopilot's
bottle game 175043).** A freeze a player sees. The vote of «Sponsoring Nation», a Parliament step inside the hand, was
minimised and brought back: the stack was whole, and the vote was painted nowhere. The hand leaves WITH the vote's zone
in it, while the Parliament still plays its leave there; a new hand draws a new zone under the same selector.
`ConsoleTeleport` watched only the zone's PARENT, which does not change, so nobody asked the document again. Two earlier
readings of the cause (a zone published too early; a stale frame slot) were refuted by a trace. It watches every
ancestor now, and all fifteen step zones that lacked it carry `v-embed-zone`. *Red → green* (`replayRestoredStepPaints`,
10 rows): on clean main `152f104d9c` 4 green and 6 red (A 200, 60 and 20 ms after B, with and without a look at the
source first); with the cure 10. *What the first form of this fix did, found by the records of a browser run and not by
a check or a review:* four browser tests that end a Parliament step inside the colonies each wrote two planned lines, «…
is not in the document — the content waits (never mounted into nothing)». In two whole CI runs without this fix, those
specs' record files have no such line. It is law 1's line, and it is not true of content that stands: the colonies had
gone with its target while the Parliament still played its own leave. A target lost like that is looked for in silence
now. Five seconds without one, with the content still mounted, are still named as a strand. Three new rows were red on
the first form; three controls hold law 1's line for content that stands nowhere, content whose old target still stands,
and content in its own place (that one was not run on the first form). On the final code the four specs ran again on the
Steam Machine (7 record files), and they have no record of any tier. Twelve planted faults, one at a time on the final
code, each turn a test red: ten in the wrapper's 26 tests and two in the guard. The field's own game (175043) was played
again in the bottle, with the same table, stream and deal. On clean main `19885e78b3` it filed both of its records:
`console-leak-detector/stranded-prompt/party` (#134) and the one-owner law's MISS «misserved» (#110), in 875 presses.
With all six commits of this landing it filed no defect and no planned record, and the law has no MISS, EXTRA or LATCH
(898 presses). The walks differ, so it is that game without the fault, not the same presses answered.

**A FLIGHT OF THE HAND TAKES AWAY ONLY ITS OWN HAND (2026-12-01; #252, the autopilot's bottle game 175017).** A freeze a
player sees: the Reds' discard, minimised with B while its cards flew out and brought back with A half a second later,
was taken away by the end of the first flight. The server still asked, and no home of the question stood. Every stretch
a frame spends on the live stack has a number now (`workspaceFrameStand`); a flight is for one stand, its end names it,
and the shell does nothing once that stand is over. ANOTHER stand of the hand turns the flying cards round where they
are, and the hand stands before its album opens; the player's own B is never undone by a screen that only covered the
hand. *Red → green:* `replayRedsDiscardHandStays`, the field's own question by the player's keys: on clean main
`152f104d9c` the control is green and all five class rows are red, each filing `mandatory-gate/loan-returned/handselect`
and `wait-graph/dead-end/conclusion:card-actions`. In the one row whose trail was read, the stack restores the hand and
pops it 30 ms later. `replayRestoredHandStays`: the same road on Pluto's discard (on clean main, control green and five
red; there the album ended open with no hand). One row is at the stack's own verbs, not by keys: a hand that comes back
with its album put aside turns no flight, and the flight that ends at home must leave it standing. *A hole this fix
made, found before it landed by a guard and not by a review* (`moduleStateGuard`): the stand a flight is for was not put
back when the game screen leaves. `resetHandReveal` puts it back now. By reading, a stale number could not match a new
stand, because the numbers only grow; only the guard holds this. Eighteen planted faults on the final code each turn a
test red: thirteen in `handFlightStand.spec`, three in `replayRestoredHandStays` and two in
`replayRedsDiscardHandStays`. *Not shown by any keys:* the shell's check that the stand is the flight's own. I know of
no road where a flight ends at home over a hand that came back and did not turn it. The field's own game (175017) was
played again in the bottle, with the same table, stream and deal. On clean main `19885e78b3` it filed
`mandatory-gate/loan-returned/handselect` five times, as in the field, in 781 presses. With all six commits of this
landing it filed no defect and no planned record (820 presses). The walks differ, so it is that game without the fault,
not the same presses answered. (In both, the pilot answered one hand discard through the door, as in the field's game.)

**A PRESS THAT DID NOT LAND UNDOES ONLY WHAT IT ARMED ITSELF (2026-12-01; #255, the autopilot's storm game 175065).** A
freeze a player sees. Habitat Science's payout, begun by an accepted action, stood at its discard. The discard's answer
got a 503, and the pass over the unlanded press ran EVERY armed unwind: the payout was reset, the hand closed over a
question the server still asked, and the composer offered a finished action. Now an arm belongs to the submit its press
makes (`transport/pressUnwind.ts`: `mayArm` before the first write, `raise` in the task that submits; `raiseForAnswer`
for what an answer arms, `disown` for what no press of this task sends). An arm raised with no submit is nobody's, and
that is said. While another answer is on its way, nothing arms. THE DOORS ASK TOO (`transport/pressGate.ts`,
`pressMayBeSent`, after a door's own guards and before its first write), because a door changes the screen before its
arm does. With the heat conversion's answer held on the wire, a plant conversion confirmed on the board sent nothing on
main, and its cell pick was silently gone. `pressDoors.spec` finds every send, every arm, and every lock named
`submitting` or `committing`, by the syntax; what does not ask is a row there, with its reason, and what a door calls
before its question is an exact list, read by hand (40 functions; not all of theirs). A pick that only goes back into
its composer sends nothing, and asks nobody. The gate excuses nothing that stands: with a presentation that never ends
(lent, in the transport's own gate), A pressed once a second is taken by the gate every time, and the stall is filed
before the scene's 45 s bound; with the gate declared a pause, or unread, only the wait graph's overdue submit is. *Not
shown:* that no honest scene whose motion runs in its own module can raise this alarm; nor that no presentation waits
for a press (17 gates' awaits were listed and the doubtful ones read: none was found, and that is a search, not a
proof). An automatic answer (a colony bonus, an espionage with no target) reads `pressCanBeTaken()` in what triggers it.
*Red → green:* `replayRefusedAnswerKeepsFlow` (12 rows): on clean main `152f104d9c`, 5 controls green and 7 rows red,
with the field's class. `replayPressWhileAnswering`: on clean main, the control green and 2 red.
`replayDiscardWhileAnswering` (2 rows; a discard asked off-turn, its answer held): on clean main `15121e40e2` the
control is green and the other row is red. The funnel refused A on another card, but the discard's scene was already
armed with that card, though the server discards only the first. That row does not show, and this does not cure, two
faults beside it: the same question offered again while its answer is on its way, and the hand left open after that
answer. `replayCollectWaits`, 3 rows; it is not run on main, and replaces the one check the transport lends, because no
keys of the player's make the funnel busy there. `pressUnwindModules.spec` and the draft workspace's spec hold the six
modules whose flow outlives its press, each through its own arm: its own refusal, a later press's refusal, and an arm
made while another answer is on its way. Where the unwinds' own guard reads what stands before the question, it takes a
`const`, an early return or the flights' trail, as `pressDoors` does. *A hole this fix made, found before it landed by a
guard and not by a review* (`moduleStateGuard`): nothing put back its state when the game screen leaves. Two tests, red
first: the arm of a submit still on its way stayed armed after its game, and a press being made as the screen left went
to the next game's submit. The first test stopped there, so that the old submit itself also stayed live was not seen in
the red run. A planted fault that keeps only that submit alive turns the test red at its next check: what the next game
arms is the old submit's. All of it goes with the game now (`sessionState` «press-unwind»). *Not shown:* a game where
this was visible. Of 81 planted faults on the final code, 78 turn a test of their own set red. Three do not. «The
draft's purchase does not ask» is caught only by the guard that reads the source (`pressDoors`), not by a test of what
it does. «An arm is kept past its landing» (under a name that is no submit's) is caught by nothing; by reading, such an
arm undoes nothing. «A later press takes an arm another submit still owns» is caught by nothing either, and no road to
it is known: the transport takes one submit at a time. The field's own game (175065, a browser game with a storm on the
wire) is played as a pair, on a clean build and on this one, in turns, by a rule written before the first game. Its
result was not known when this entry was written. It stands in the commit's message, and it can say nothing if no clean
game meets the 503 at that discard. *Open: AN ANSWER THAT LEAVES LATER* is asked about at its press, not at its send. It
is refused as busy if another submit takes the funnel in between, and stamped with the current prompt if the question
has changed by itself; this is as main does it. What each has already changed by its send is named from reading the
code, and none was played. The task host's chosen or drafted card: the rejected ones have begun to leave and the flying
copy is made (for a draft, the tray's pending state too, with its table view unless motion is reduced). The draft
workspace's pick: the packet is frozen, the pass exit has begun, the tray's state stands. A start candidate: the
rejected ones have begun to leave and the copy is made; its hero and claim are armed only in the send. The start's seat
given back: it has been released, and the first action's stage may be «performing». The government support's scale: its
lock is up, the layers are closed, the question is marked answered, its closing state stands. The bot's attack and the
draft's purchase ask again as they send. *Open, found beside it:* a refused draft pick leaves its card in the tray until
the six-second safety (read, not played). (The plant conversion kept the menu's path it was opened with; that is cured
on its own: «the plants' pick follows the menu that stands».)

**A PAYMENT AFTER «WHERE» CAN BE PAID, AND LEFT (2026-12-01; found while testing the entry above).** A freeze, by the
rules alone: under «Diverted Research» (RX35) a standard project asks «on which card?» first, and a seat that may pay
with heat is asked how to pay next. The screen showed the payment (`hostTask` reads it first) while a press and B were
given to the pick under it: X sent nothing and asked again, B did nothing. Now both go to the step on screen; `answered`
means SENT (`noteClientPickSent`, said by the door that sends); the collected answer is its project's, and goes with the
payment that is taken back; and a pick that leaves unsent takes its receive scene with it. *Red → green*
(`replayCollectedWhere`, 8 rows): on clean main `152f104d9c` 3 green and 5 red; with the cure 8. Eight planted faults on
the final code each turn a row red. *Not shown:* a recorded game. The fixture's seat is given heat-as-M€ before it
boots.

**AN OFFER OF THE HYDRONETWORK IS LOCKED ONLY WHILE ITS ANSWER IS ON ITS WAY (2026-12-01; found by the review of #255:
the scan of the doors did not know a lock called `bonusSubmitting`).** A freeze a player sees, with nothing wrong on the
wire and nothing filed. «Динамический океанский барьер» offers a step for every ocean, and «Ледяной астероид» puts two
down, so two offers come one right after the other. After «Пропустить» on the first, both buttons of the second stood
locked: A did nothing, B only put the screen away. The lock was the section's own. It rose at the press and fell when
the offer CHANGED or a move's scene ended; the offer was known by its card, its stops and its price, and «Пропустить»
changes none of them and plays no scene. A refused or lost «Пропустить» did the same to its own offer. The lock says
SENT now, with the question it was sent to (`noteHydroOfferSent`, a `pressState`). The door that sends raises it in the
task of its send, so a press the shell does not take locks nothing; it belongs to that press, and holds only that
question. The question is part of the offer's identity (the second offer's cursor starts on «Продвинуться»). The scan
knows a lock by the end of its name now, set to anything but a resting value; what is no press's lock was read and has
its reason, and a lock by a name that is not on its list is still invisible to it. From the server's code, every
top-level question has a number. *Red → green* (`replayHydroOfferAnswered`; the table's cards are added by the test, the
offers are reached by the server's own answers, then the player's keys): on clean main `a60eeb02df` the two rows of two
offers and the five lost or refused «Пропустить» are red, and the controls and the four lost or refused «Продвинуться»
still in the file are green; with the cure, 15 of 15, two of which lend a busy funnel (no road by keys is known). Eight
planted faults on the final code each turn a test red: six in the unit specs, and two only in the guard that reads the
source. *Not shown:* the card's own way in (Storm Surge Barrier) was not played through, nor the shell's refusals for a
marker still moving and a menu that has moved on. A move still standing has no offer on the screen (a unit test at the
section); a marker that outlives its move's record could refuse A over a live-looking button (by reading; no road by
keys is known). *Open, found beside it:* «Продвинуться» × no answer at all files
`presentation-ledger/witness-heal/hydro-flow-stuck` on clean main too: the witness takes a move back without asking
whether its answer is still on its way. Traced on clean main `15121e40e2` (this offered step, its answer held 20 and 50
s): the marker stops at 10 s, and 3 s later the witness takes the move back, though the move is made, once. That the
marker's ten-second clock stopped it fits the time, but no stack names it. A direct move and a route lose their record
the same way, and leave the screen open. It is one of a CLASS, by reading: the scenes a press arms wait for its answer
by their own clocks (6 to 15 s, and the first action 20 s), while the wire waits a minute. That law, «the server's
silence is the transport's to bound», stands only in the awaiting hand-off (`cardActionsController`). On clean main
`15121e40e2`, in the bottle, a late answer was played for the tile, the Hydronetwork and the discard the server asks
for: each move is sent and made once, its scene does not play, and only the Hydronetwork files a line. The other scenes
were not played.

**THE PLANTS' PICK FOLLOWS THE MENU THAT STANDS (2026-12-01; one of the open findings of #255).** An error on a lawful
move, on clean main too. The plant conversion's cell is chosen before anything is sent, and the pick kept the place in
the action menu it was opened from. The heat conversion's answer, held on the wire meanwhile, made a milestone
claimable; the milestones stand before the plants, so the press answered them, and the server refused it. (By reading,
no other action can be made this way: an answer with a cell fits no other entry.) At every applied view the pick takes
the menu's own entry now, whole (`convertController.reconcileConvertPlants`): its place, its cells, why the others are
refused, its title. The chosen cell stays locked while it is still offered, because the board compares the cells, never
the question's object. A conversion that is gone, or that a law has made an option with no cells, drops the pick. *Red →
green:* `replayPressWhileAnswering` § «moves the menu under the pick» (the seat's rating is set to 28 before it boots):
red on clean main `a60eeb02df` and on the stack without the cure, in the same way (two answers sent, the plants still
there, the alert up); with the cure the replay's five rows are green, and every row that places the cell checks that it
is the one the player chose. `convertPlantsFollowsMenu.spec`: five planted faults on the final code each turn it red.
Its row «the same cells, another question» (a new title and a new price) was red on the cure's first form, which kept
the old question while its cells were the same. *Not shown:* a changed price in a real game or in the replay, and what
`cellController` then shows. *By reading:* the other doors take their place in the menu at the press. RX35's «where» on
a confirm plate keeps its place, and a question is told apart by its kind and title, not by its number; its door does
not open while an answer is on its way, so no road to a moved menu is known there.

**A UNIT TEST ENDS EVERY SUBMIT IT ANNOUNCED (2026-12-02; found by the whole client suite on this landing).** The six
commits' first whole client suite had sixteen reds, all in `screenShadow.spec`: each row read «held: submit» where it
expected its own reason. The product was not involved. A submit is on the wire until its ticket's promise ends, the
counts of it are module state (`pressState.submitInFlight()` — the leak detector holds a question by it — and
`pressUnwind`'s live submit), and the suite is one bundle: three new tests of the landing announced tickets and never
ended them (a row of `hydroOfferSent.spec`, three rows of the draft workspace's spec, fifteen of
`pressUnwindModules.spec`). They are fixed in their own commits (each ends what it announced, as the transport does).
**The class guard** is the in-bundle setup's ledger (`tests/client/testing/submitTicketLedger.ts`, wired in
`tests/client/components/bundleSetup.ts`): at the end of every test it names each ticket still open, with the test that
announced it, or with where it was announced outside any test, and the run fails at its end. It names; it does not
isolate. *Red → green:* with the guard and without the fixes, the whole client suite named exactly the 20 tickets of the
list written before the run, in 20 tests, and nothing else; `screenShadow` stayed red. With the fixes: 10,764 passing,
nothing named. With the hydro row's fix undone, the guard named exactly its two tickets and nothing else, the run failed
at its end, and `screenShadow` was red again (16 rows). The ledger's own spec (five rows) covers a ticket named once,
one ended in the test's last line, one announced outside any test, a refused press, and the run's list. *Not shown:* a ticket that ends only on a timer is
not waited for (a test ends what it announced before it ends). *By reading, not run:* a bottle's page has its own copy of
the app's modules, so its tickets don't reach the suite's ledger.

**A CEILING LINE NAMES THE LIMIT THAT ENDED THE WAIT (2026-12-02; found while reading #25).** The line of a wait that
ended on its ceiling named the wait's hard bound, even when another limit had ended it. In the traced walk of #25,
`start:reactor-face` ended on its 2.4 s budget, and the line said «did not come in 8000 ms». Its reader looks for
eight seconds that never were. *Why:* seven waits have two limits: a budget that restarts at every sign of the thing,
inside a hard bound. The graph's node has only the hard bound, and the line reads the node's. They are
`start:reactor-face` and `card-reaction:place-arrival` (`awaitArrivingFace`; `start:emerge-face` gives it one limit
twice, so its line is the same as before), `quiet:*` (`waitQuiet`, where it is given its story's progress),
`parliament-world:story-quiet`, `resource-transfer:visible-destination`, `colony-trade:cause`, `deck-draw:stage`, and
the deck pick's waits for its hero (`waitUntil`). An eighth wait, `ruling-change:alliance-impulse`, gives the impulse a
time to start and bounds its flight with a longer one. *The law:* a wait that its shorter limit ended says that limit,
the time the wait really stood on its OWN clock, and its bound beside them: «did not come in 2450 ms — the wait ended
on its ceiling: its budget of 2400 ms from the last sign of it; its bound is 8000 ms». The player's time isn't counted
(`waitQuiet`, the world beat). The bound only stands beside the limit: after one late frame both may have passed. The
first version said «before its bound of 8000 ms» after 10,000 ms. `endedByBudget` gives the first seven this from one
place; the impulse says its own limit. Where the bound is the only limit, or the one that ended it, the line is the
same as before. Nothing ends earlier or later. The node, the class, the tier and the closing `(planned: …)` don't
change. Repeats are joined by the class, never by the text (the journal's key), so the changing time splits no count; a
joined record keeps its FIRST line. *Red → green:* on the code without this, `awaitArrivingFace` said 8000 for 2,450
and for 5,450 ms, the quiet wait said 15,000 for its six-second cap with and without a minute of the player's time,
and the lines of the world beat and the impulse did not name their limit. The late-frame row was red on the first version of this change;
it was never run on the old code. The primitive's row was written after the fix and then was red on the old
module. The journal's row (three endings of one wait, one record of three) can't be red on the old code, because the
journal hasn't changed; its control is a mutant that joins by the whole text. Fourteen mutants of the final version
were red, and so was that one. `ceilingWaitGuard` finds the seven by the code they share, and it named exactly these
seven before they were given the shared end. *Not shown:* for the token, the colony, the draw and the deck pick, only
the guard checks that the shared end is called. No test runs those lines, and that the times they pass are right was
only read. A wait whose shorter limit is of another kind isn't found by the guard: the impulse was found by reading,
and the list of the other callers was read by their end calls, not one by one. The guard can also miss the same idiom written another
way, and a `.ceiling(` in a helper outside the function that has the limits (its comment says so). *Seen and not changed:* the sitting's
waits give the node `maxMs`, while their timer is `motionCeilingMs(maxMs)`. On a slower motion setting the node's bound
could be shorter than the real one, and the graph could call such a wait overdue. Neither was seen.

**A WAIT IS BOUNDED ON THE CLOCK OF WHAT IT WAITS FOR — A SUCCESSION OF SCENES IS PROGRESS, A SITTING IS ITS WALK (2026-12-03, #260).**
The nightly E2E filed `wait-graph/ceiling/card-reaction:blocking-quiet` in `console-terraforming-deal` (D), the timing
project: Terraforming Deal's +4 for the winner's two rating steps rides the sitting's own response, and a hunt on `main`
gave the class in 5 of 20 attempts, every test green. *Why:* two waits of the card-reaction chain measured the wrong
thing. Its generic blocking wait counted 12 s from its start while the sitting's own scenes (its stages, its reward
transfer, the board's scale story) stood back to back for 12.1 s without a gap. And its sitting wait read the stages'
hold LABELS, which stand only while a stage plays: between two stages and through the sitting's trip to the board none
stands, so the chain passed in such a gap and told the +4 under the returning sitting's reward and results (the test
checks the birth and the landing, not the order). *The laws:* (1) a bound over a SUCCESSION of different scenes runs from
the last change of what plays, under a hard bound; one set unchanged for the whole budget is said, naming it. (2) A
reaction the sitting CAUSED (its record's root is the political phase) waits for the sitting's WALK
(`parliament/sittingWalkOwed.ts`: owed from the applied view that carries the sitting until its walk has played the last
page of that position, or while the planet still owes it a move or a read) — never its labels — and is asked BEFORE the
generic wait. A run serves ONE kind: one whose queue holds any record the sitting did not cause serves those without
waiting for the walk, the sitting's own records wait for a run of their own; the run that waits yields to such a record,
at most three times in a row with nothing played (then it keeps its place — no run yields for good). The sitting wait's
clock counts the sitting's own time from the walk's last step (a stage begun, the trip to the board left or come back, the
end said) and stands still while the sitting waits for the PLAYER and the player can answer — the server asks this seat
(a decision in its stage, the winner's tile, stage up or aside for the board), a card it drew stands for the take, its
plate, a question it does not host, its stage folded. A hold with a word of its own in the present tense
(`heldForPlayer`) is the player's only by that word; one without is taken on its declaration (`waitsFor: 'player'`),
which costs at most the chain's own clock for that hold's life; the planet's trip is the sitting's own time. In the player's time the wait is
theirs (`waitingOnPlayer`; the feed is not held) and the chain still waits on another, so no `table-answer` block stands
on it; its hard bound counts own time only. (3) A hold covering several `motionCeilingMs` waits carries their sum at the
largest motion scale the page accepts. *Shown:* `reactionWaitsSitting.spec` (21 rows; each law planted out turns its own
rows red); `replaySittingWalkOwed.bottle` on the (D) table (the chain rises after the carrying position's last page; on
`main`'s director it rose 2944 ms before it); CI hunts of the (D) test after the cure, every one 0 of 40 with the class.
*Not shown:* a player aiming the winner's tile in a real browser (a unit drives it); the reach of the new ceiling lines in
the field.

**THE PASS A WAIT GRAPH'S DOOR ACTED IN IS NOT JUDGED BY THE ARBITER (2026-12-03, #261 · #262 · #263).**
The dispatched E2E's dead-end control (`console-wait-graph-dead-end`) went red once in 16 with
`liveness/stall/unserved/projectcard/hand:browse/stranded`, its retry green; #262 (`console-foreground-watchdog/expired/
animation:hand-open`) and #263 are the same event's records. *Why:* one supervisor pass read the screen (its signature,
whether anything accepts), then ran the wait graph, whose doors act at once — the dead end's «question-open» stood the
hand again and began its opening — and then asked the arbiter with the readings from BEFORE the door. When the stranded
question's grace ran out in that same pass, the arbiter called a stall, and its ladder's foreground rung ended the
opening a few milliseconds old (the test body still passed). The leak detector's tick and the supervisor's each re-arm
after their own tick, so the gap between them wanders; when the supervisor's look sees the strand before the detector's
tick does, the door and the grace meet in one pass, every time. *The law:* a stall due in a pass where a door acted (a
new entry in the graph's cures) is not called and no rung runs — the next look judges what the door left; its time still
counts (only a look that sees the screen move resets the clock, never a door); a door defers a call ONCE (after an
unjudged pass the next pass with a stall due is judged whatever acts in it, until the screen moves or a stall is called
— doors that come back, with whatever flickers between them, cannot blind the arbiter); an unjudged pass is no recovery
(the last line's clock goes on). The picture is NOT read again after the doors: a door undone before the next look would
read as two moves of the screen each time it came back, hiding the stall from the arbiter and the oscillation detector
alike. *Shown:* `consoleLiveness.spec` (eight rows: the door's pass, its time, every pass, a flicker between two doors,
every four passes beside the re-read that would hide it, the presses leg, the ladder's state untouched, the wiring);
`replayDoorOnTheArbiterTick.bottle` (the e2e's road; the detector's tick set half a second ahead, the strand before both
ticks — the control — and between them — the case; a witness read in the door's own pass that the grace and the latch
met there, or did not; main's supervisor red on the case only, with CI's two lines; both green with the law). *Not
shown:* the graph's other doors (cycle, dangling, overdue) in a bottle — they act in the same call, counted by the same
record. *Outside it:* the foreground rung ends a notification-only hold, which never holds a question.

**TWO SCENES OF ONE ANSWER NEVER WAIT FOR EACH OTHER, AND A FIRST PRESENTATION'S BOUND IS THE GAME's TIME OVER ITS WHOLE
WINDOW (2026-12-05; #264, #265, #116 — CI's Autopilot 47042010672).**
- *#264 · #265 (the bottle's game 185018):* the planet was finished in the answer that also ended the last generation.
  The generation scene's rise waits for the screen's handoff — every blocking hold but its own, the ARMED planet's
  scene's among them — and «МАРС ТЕРРАФОРМИРОВАН» waited for a quiet world whose probe required an IDLE generation scene:
  a mutual wait, under the final greenery's plate, until the gate's 15 s (`mandatory-gate/overdue/…final-greenery…`) and
  the scene's 20 s ceiling (`wait-graph/ceiling/terraformed:armed-quiet`). *The law:* a rise that waits for every hold of
  the screen HANDS THE SCREEN OVER and plays nothing; an owed scene plays under it, never waits for it
  (`generationScenePlaysOver` — `riseInto` decided in the stretch that enters the rise). A rise into the SITTING waits
  for the sitting's door reasons only, so the planet's scene still waits for it. *Red → green:* the field's seed in the
  bottle (main: both lines once; the cure: neither), `generationScene.spec`, and the replay
  `replayTerraformedUnderRise.bottle.ts` (the viewer's pass answered with MarsBot's last ocean and pass).
- *#116 (the browser's game 185012):* «whose time» was asked at ONE instant, the bound's — the pilot read the bot's turn
  review for 14.4 s of the 15, a feed card came, the bound fell inside its read beat, nobody's at that instant, and a
  defect was filed one beat before the plate. *The law:* the bound is fifteen seconds of the GAME's OWN time — the
  plate's clock looks every 500 ms (`ANNOUNCE_LOOK_MS`, the landing law's `boardWaitClock`), the player's share is given
  back, and past the bound the door runs only at a look that finds the game's time spent; a «player's time» that never
  ends meets the hard ceiling (`ANNOUNCE_HARD_CEILING_MS`, 2 min on the wall), whose line says so.
  `mandatoryAnnounceRun.spec` (4 red before — the hard ceiling is new —, 1 control green both ways).

**WORK THAT IS DECIDED IS IN FLIGHT FROM THE DECISION, NOT FROM ITS START (2026-12-02, #254).** The Monkey's walk on
`eden-alliance-enact-remote` filed `wait-graph/ceiling/ruling-change:alliance-impulse` in 10 walks of 10 on `main`: the
enactment's tail waited for the alliance's impulse, and the chamber, which shows it only at rest, never came to rest.
*Why:* the sitting's beat (4) decided the plaques' FLIP, kept the leaving ruler's state on its tile (`rulerSettling`) and
hopped to the next tick to start it; the flip was counted in the run's `pending` only once it started. In that one hop
the run read nothing in flight, its timeline was over, and it settled; the hop found the run finished and started
nothing, so nothing ever cleared the pose. *The law:* a beat that defers work across a hop counts it in flight before
the hop, and the work's own end gives the count back; a hop that finds its run finished releases what the decision set.
*Red → green:* `replayRulerFlipOwed` (the Monkey's own walk in the bottle, synthetic layout): no FLIP on `main`, the pose
standing 6.5 s; the FLIP played and the pose only while the tile travels with the cure; the count taken back out, red the
same way. On the Steam Machine the walk ×10: 10 of 10 with the class on `main`'s build, 0 of 10 with the cure. *Not
shown:* the impulse itself in the bottle (jsdom has no `document.elementsFromPoint`), and the hop's release for a run cut
inside that one tick. *Read, not changed:* the sitting's other three hops (the winner's move into the government, the deal,
the results' cascade) can meet a finished run too, typically when the player hurries the sitting, and then skip their
motion; but each releases what it set (the move's own `settle`, the deal's landing, the results' early return), so none
leaves a pose behind. Only beat (4)'s hop set state and did nothing when it found the run finished.

**A COLONY QUESTION'S CURSOR LANDS BY THE QUESTION, AND ONCE (2026-12-01; #253, the autopilot's browser games 175053
and 175076).** In both games the colony asked after the last final greenery opened on a tile its pick refuses. Two
admissions answer for one question: the colonies' DOOR opens on `admits('followUp')`, while the PICK stands only once
the section's task does (`admits('section')`). In the bottle's finale (`bootFinaleColony`, #216's table) the frame
opened for about 1.1 s with no pick, and a temporary trace named the opener: `whenColonyPromptOpenableChanges`, with
no `shellTask` and no pick. The landing read the missing pick, found nothing to land on, and fell back to the rail's
first tile. It now lands by `colonyAsked` (the question's own pick, whether or not it may be shown); what may be SHOWN
is gated as before, and so is the landing in every door that isn't the question's own (a card's step, the player's
visit from the wheel: a question set aside has no say in it). The trace then showed a second fault: admitting the pick
lands the cursor AGAIN, over a player who had walked in between. It is one landing a question now: a cursor on a tile
the pick takes stays. *Red → green* (`replayColonyFirstFocus`): on the old code both tests are red (on Miranda,
refused; thrown back from Europa to Luna); with only the first half the second test is red; with both they pass. *Not
shown:* which of the two games met exactly this (the bottle's old first focus was never recorded on the refused tile,
theirs was). Both games were played twice on the old code (the Steam Machine) and neither was reproduced, so #253
stays open. *Not cured:* for those 1.1 s the bar holds the trade screen's verbs over the question, and a roster
question whose rail changes when its pick appears.

**A REPEATED TRADE ENDS ITS ACTION (2026-12-01; #166, the autopilot's browser game 175020).** A freeze a player sees.
R&D Funding repeats a card's trade, and the SERVER asks for its colony, a step of «Действия карт». Once the trade was
made and the colonies had left, the workspace stayed: its composer still offered «Confirm action», its frame in the
executing beat, no claim, nothing flying. In the game it was quiet for 5.7 s, the next A found nothing to answer, and
the level door then closed the workspace. With no press the liveness arbiter tore it down after about eleven seconds.
*Cause:* `settleColonyFollowUp` let the host go through `foldWorkspaceAfterResult()` with no host named. It then
concludes the outcome CLAIM's host, and a repeated trade claims nothing, so nothing was concluded. The host is named
now, and the one guarded conclusion still decides. *Red → green* (the bottle, `replayRepeatedTradeLeaves`, on the
fixture `parliament-rdfunding-enacted` edited at its boot, so no new table): on the old code the repeated trade is red
and so is a repeated trade with Pluto (a draw, then a discard), both at «the workspace left», and the control (the
same card's other action repeated) is green. With the line all three pass, and on the Pluto road the action never goes
without its frame while a card is asked. *Not shown:* that game 175020 met exactly this: played twice on the old code
(the Steam Machine), it was not reproduced, and #166 stays open. Nor are its older sightings explained. *Open:* on
that road «hand-intake:no-source» is said before the leave on BOTH codes; whether it is this world without a layout or
a defect isn't judged.

**A SPARK TORN DOWN IN THE AIR IS NOT IN THE AIR (2026-12-01; found by reading #254).** Not shown to be what the
autopilot's game 175013 met. The enactment's tail waits for the alliance's spark through
`allianceImpulseState.flying`, a count kept beside the flights: up at the take-off, down only in `onLanded`.
`killParliamentFlights()` is the silent teardown and forgets every waiter unfired. Its callers are the section's
unmount and the sitting director forcing a stage's poses, and the second leaves the chamber standing. The count then
stayed at 1 until the sitting was seeded again: a later wait could run to its six-second ceiling, and a chamber still
standing never played its next activation (its «running» flag died with the spark). Now `flying` is read from the
flights (`parliamentFlights.sparksAloft`: from the take-off to the touchdown, taken off by every ending, the silent
ones too), and the flag covers only the wait for the seals. A flight that ends with nothing left in the air asks again
for whoever is owed: a silent teardown never lands, so nobody else would have asked (the first version of this fix
left a second owed party unplayed under a chamber that stood; the program found it in review. Three cards make
alliance pairs, so two parties can be owed at once). *Red → green:* `allianceSparkTeardown.spec`: on the old code five
of seven are red, each for its own reason (after the section goes; after the forced poses; the next activation; the
second of two owed; after one silent drop), and both controls are green (a spark nobody tore down still counts; a
landing counts out once). `rulingChangeImpulseClock.spec` raises its spark in that list, and its checks are the same.
*Not shown:* that the game met this: 175013 was played twice on the old code (the Steam Machine, no game seen there)
and its line did not come, so it is not reproduced and #254 stays open. Two parties owed at once is shown on the
mounted chamber only, never in a sitting's own tail (the enactment that waits for the spark). An alliance lost and
made again while one chamber stands isn't shown either. Not looked at: a spark that stops at one of its two pauses
(the second candidate), and the issue's other record (175071: the chamber did not show its spark within 1.6 s, with
nothing flying: another cause).

**…AND A TENDER'S CERTIFICATE STANDS WHOLE IN IT (2026-12-01; left open by the entry above, found by its /verify).**
Not a freeze. In the Deck's viewer the certificate was 23rem (460 px) wide, and no face is made smaller than its own
size. So its rules ended at 1342 px of 1280, the command bar (from y 672) covered its foot (y 748), and the archive
entry began at x −10. On the handheld profile it is a card's own width now (16rem, 320 px). Its type (22.9 px) is
still larger than on the table's certificate (20 px). The other profiles do not change. *And a trap under it:* the
viewer measured a face's natural size once for the whole page. A face drawn in rem has another size in another layout
profile, and the profile can be changed in the settings while the game runs, so a size kept from the old layout would
fit it for the new one. `naturalCardSizes()` forgets the sizes when the layout profile or the UI scale changes. *Red →
green:* `cardZoomNaturalSize.spec` (2 of 3 red before; the third is the control: in one layout a face is measured
once). *In a browser* (the box, no game seen, a rule written before the data): `console-campaign-overview` now
measures the certificate in the viewer, at rest, on both its profiles. The old build is red on the Deck («the rules
end inside the screen», 1342 > 1280) and green at 4K. The new one is green on both. On the Deck the certificate spans
x 480 – 800 and y 146 – 601, its rules end at 1272 and the archive entry starts at 60. At 4K every box it measures is
the same, to the pixel. The Deck's frame was looked at. *Not shown:* a live change of the profile in a browser, other
widths of the handheld profile, the reading magnifier.

**…AND A QUESTION IS AN ORPHAN WHEN NO SCREEN CAN ANSWER IT (2026-12-01).** The candidate `reopenOrphanQuestion` of
the same entry, closed. It brings a live question's surface back through the router's one door when nothing serves it
(the start's cure and the liveness recoveries call it). Read by the kind alone, a standing hand passed for the home of
a standard project, and the Standard Projects for the home of a card from the hand, and the door was never opened.
Both reads ask `frameAnswering` now, with one case kept as it was: a GENERIC `projectCard` is the task host's, and the
router's door closes the layers for it and opens nothing, so a standing frame of its kind still leaves it alone. *Red
→ green:* `orphanQuestionReadsTheMode.spec` asks the controller with a fake of that door: its own screen, the other
one, none, and the generic question. 2 of 9 red on `818b9873b3` (the other screen stands), 9 of 9 green. The control,
the plain replacement of both reads, fails the two generic cases. 10 reads by the kind alone are left, the generic
case among them. *Not shown:* a game that gets there, the real router's door, a browser.

**…AND THE STEP A FLOW OWES NEVER HAD MODES (2026-12-01).** The third candidate, `followUpStepOwed`, hid no defect: it
asks only about a step-shaped question, and no step is a `projectCard`, the one kind with modes. It asks
`frameAnswering` now all the same, and nothing changes. *The proof* (`questionHome.spec`): a `projectCard` has no step
stage, not by its kind and not as a resolution's ask (the control: the same ask as a card pick is a step), and the one
marker read before the tables, `agendaWalkPrompt`, is written to the model by two of the server's inputs only, and
neither of them asks a `projectCard`. 9 reads by the kind alone are left: 3 in the supervisor (two decide nothing, one
is the generic case), 1 in the outcome controller (who EARNED the prompt, another question), 2 in the mandatory
controller, 2 in the router and 1 in the Parliament's section.

**A SECOND VISIBLE FAULT OF THE SAME FRAMES: THE RULES STEP DENSER UNTIL THEY FIT (2026-12-01).** Not a freeze. The
viewer's rules answer an overflow with a denser rung, and only the last rung may scroll. But the panel heard only a
CHANGE of its scroll area's overflow: one rung, then silence while the denser body still overflowed, and none for a
card browsed to from one that overflowed too. On the Deck «Martian Census» after «Aquatic Research Station» stood at
its own size, 120 px short, with its last block cut. The re-ask meant to cover that (2026-09-30) read `overflowing`
off the area's ref, which has never exposed it, so it never did anything. It was not the Vapor conversion: the area
exposed the same five functions before it. Now the area says every measure (`measured`), and the panel steps one rung
a measure until the body fits or is on the last rung. It asks for the next measure itself, because a body whose height
did not change says nothing to an observer. No timer stands in for the signal any more. *Red → green:*
`consoleCardRulesFit.spec`, over the REAL area (the panel's own spec stands a stub there, which is why nobody saw it),
with an observer that speaks only when a height changed: 5 of 6 red before, 6 of 6 green, the sixth being the control
(never denser than it must be). *The class:* `handTypedRefs.spec` follows every ref whose type is written by hand (85
before this, 84 now) to its child's `defineExpose`. With the old panel it named exactly this one. A ref it can't
follow is red too. *In a browser* (the runs of the column's entry above): «Martian Census» and «Venusian Census»
scrolled by 120 and 89 px at their own size; they stand one rung denser now, with nothing to scroll. In the column's
first, too narrow version both took two rungs, which the old code could not do. *Not shown:* a starved page in a
browser.

**STAGE M — EVERY TEST SOURCE IS TYPE-CHECKED (2026-11-30).** Nothing that runs the tests checks a type (tsx, Vite and
Playwright transpile), and `tests/tsconfig.json` took the specs alone — so the bottle's replays (`*.bottle.ts`, the
proofs of this program), which no spec imports, and the server side behind them were read by no checker. 25 errors
stood there and in one helper, none of them found to have changed a result (a nullable model read unguarded, names
typed as plain strings, a field the type did not declare that is there at run time). What made it cost something: a
replay of the day was written against a field that does not exist; eslint had nothing to say, and only a re-read caught
it before it ran. *Now:* the whole of `tests/` but `e2e`, which has its own program, the 25 errors fixed by their
types (three casts of a wire's card names among them), and `testSourcesChecked.spec` — the COMPILER is asked what the
two programs of `build:test` read, and a source on the disk outside of both is red; its control names the replays and
the server host under the old include.

**STAGE M — AN INSTRUMENT'S GEOMETRIC PREMISE IS DECLARED, NEVER INHERITED (2026-12-05).** The bottle's synthetic
layout makes rects up from a hash of the element's path; «on the screen» was a coin of ~39 %, flipped by any element
added on the path (a replay went red when a ring was put beside the face it needed off the screen). A read of the 49
synthetic tests found eleven verdicts standing on that coin — and #199's replay DEAD: on the default layout the start
ends the face wait at once when it has no box, so the replay passed with its cure taken out. The bottle declares
where elements stand (`offscreen` / `onscreen`, subtree by `closest`, both ways refused), `expectGeometry` makes a
premise an assertion, #199's replay is revived (its wait asserted STANDING before the collapse) and seven more
verdicts are declared — every one red where its class is planted back, and the old #199 replay green with its class
planted (the vacuity, shown). *Not declared, with the reason:* three board walks (the hash chooses the route — cells by
the engine's coordinates is the option) and 29 allow-list tests (no single selector — hashing by identity). *Open
beside it:* `wait-graph/ceiling/board-geometry:stable` filed by the bottle on a remote ocean's road with and without
push 7's cure — the bottle's blindness or a class of its own; a `LAYOUT_BLIND` row needs a browser's evidence first.

**STAGE M — THE BOTTLE's REPLAYS RUN A PROCESS A FILE (2026-11-30).** `test:bottle` ran every replay in ONE process,
and a process keeps a part of every page it has stood: with the 4 GB heap of a plain run it died at its 125th test — an
abort (exit 134), no count. The freeze gate gives it 6 GB, where all 182 pass in 21 minutes (its header still said «2
min»); the next batches of replays would have met that end on CI. The monkey's pass was cut into processes for this
long ago. *Now* (`scripts/bottle-replays.mjs`, both doors): a process a file, however many there come to be; a process
that died without a count is red with its exit, a file that collected nothing is red, and all the files together clear
a floor. Each `--parallel` lane is a file (the freeze gate's two). *Shown:* a slice green; a run with a 250 MB heap —
red, `no count (exit 134)`; `bottleReplays.spec`. *The whole
set through it (2026-11-30, the laptop, one file at a time):* 191 passing in 15 files, 0 failing (2 tests pending: the `autopilot` and `monkey` files), about 27 minutes, no process out of heap. *Open:* WHAT a process
keeps from page to page — the cut bounds it, it does not cure it.

**THE START CLAIMS THE FOREGROUND BY THE ANSWER ITS WITNESS READS (2026-11-30;
`console-foreground-watchdog/expired/lease:mandatory-choice×n` under a green `console-start-held-placement`).** Seen only
on the Steam Machine: 6 of 10 runs on clean main, 8 of 10 on the next build (ten runs each do not tell the two apart),
and none in six whole runs on CI. While another seat plays its preludes, the server asks this seat nothing, and the
start stands on screen with nothing to serve (`data-start-serves="none"`). The shell held the foreground lease because
the start STANDS; the watchdog asks whether it SERVES. The feed shows one card at a time, so a second event waits its
turn as it should. The watchdog read that as a claim with nothing rendered and something waiting. Three looks later it
expired every foreground claim, the animation holds too, acknowledged the cards that hold the flow, and filed a defect:
a net acting on a healthy screen. *My first reading was wrong, and the probe said so:* that lease does not hold the feed
back (the policy leaves it out on purpose); the second card just waits its turn. *The law:* the start claims the
foreground by its own answer, the one its witness reads (`startPresents`). With a live question the claim stays whatever
the start serves, because a start that serves nothing over a question is a strand and has to be seen. The watchdog
itself is not touched. *Red → green:* `replayStartWaitLease` (the product's shell and server, the spec's own table: the
rival moves until one event is shown and another waits, then thinks; before, that very line) and the whole table of
answers in `startServing.spec` (with no question asked, the claim equals what the witness counts as served). The replay
also reads the claim itself: none while the seat waits, back at the first look (frame by frame) that holds the question,
and kept over a start that serves nothing while one is live. Two breaks are each caught: the old rule, and one that
ignores the question. *On the box, after the fix:* `console-start-held-placement` ×10, 0 of 10 with the record — ten record files for ten
attempts, in each of the three sets (without the fix: 6 of 10 and 8 of 10). *Not shown:* the order inside the one flush that brings a question; a flow-holding card on screen
at that moment is the place to look. *What it says about the cycles:* CI does not show every defect the Steam Machine does, and that is the owner's machine.

**A SEAT THAT PASSED OVER ITS FIRST ACTION HAS LEFT THE OPENING FOR THE WHOLE GENERATION (2026-11-30;
`mandatory-gate/loan-returned/parliament` under a green `console-parliament-water`: in all three whole E2E runs since
the line exists, and in the one box run of that spec without the fix).** The opening is
«generation 1, and the seat has not passed» (game 333). The server clears the passes when the action phase ends, and
generation 1 still has its sitting to come. From there to generation 2 the seat read as in its opening again: the start
stood up over the first sitting with «Play now» on a first action nobody asks, and only B led out of it. *The law:* the
opening ends with the seat's pass OR with the turns of the generation (`actionTurnsOver`, every phase answering for
itself), in the one function every rule of the start reads (`corpFirstActionInStartFlow`). *This root had been worked
around before:* `yieldStackToBoard` learned to step aside as a whole for [start, parliament], and the spec
`console-parliament-water` described the start coming back as the way into the sitting. The stack's rule stays (it is
true of any stack); the spec now fails if the start comes back. *Red → green:* a check of every phase in
`consoleCorpFirstAction.spec`, and `replayOpeningAfterPass` on the product's shell and server (before: the start
stands through the sitting, and it takes a B to get out; after: never, and A alone opens the sitting). *Read from CI's
trail and the code, not replayed:* the rest of that record. There the sitting stood OVER the start, so when generation 2
made the start's anchor dead, the cut at the first dead frame took the sitting as well, and its plate had to bring it
back. *The second reader of the cleared list* (the support's review, from the records of five whole runs): a pass that
ENDS the generation is on no list at all. The page's own pass over the first action, with the opening minimized, was
told as «finished where this page could not see it» (`start-stage/folded`), with its frame's end beside it. What
outlives the list is the first action's LEDGER: a pass leaves it, an action taken elsewhere drains it
(`firstActionPassedOver`). Both lines were reproduced word for word in the bottle and are gone; the real «elsewhere» is
still said once (`classReplays`), and a parked opening dropped while its first action can still be taken is said as
before. *Open:* that cut takes whatever stands above a dead frame, another phase's live root included. No road to such
a stack is known now.

**THE PLAYER AT A STOP AND THE HYDRONETWORK's OWN MOTION HAVE A CLOCK EACH (2026-11-30; the support session's runs of
`console-hydro-stage-bound-repeat`).** The table's answer waits for the Hydronetwork's story, and that is two waits in
turn: the marker's own motion (past 12 s a defect) and the player at a stop of the traversal (past 12 s planned). Both
were measured by ONE clock, started with the first, so the player's seconds were spent out of the story's bound, and
which of the two was named depended on where the twelve seconds ran out. Eight box runs of that spec on one product
code said a defect three times, planned four times and nothing once. *Found by the replay:* when the bound fell on the
first look of a turn, that turn's node did not stand yet and the wait ended with NO record — a bound nobody saw (the
run that said nothing fits it; that run itself is not shown to be one). *Now* a change of turn starts the clock of the
turn that begins (`hydroStoryStep`), so a bound is reached only with its node standing. A story that stalls after the
stop is still a defect, its bound counted from the answer. *Red → green:* `cardReactionModel.spec` (four of its six
cases red on the one clock) and the real director over a chain, with the page's clock and the frames driven by hand
(`hydroStoryClocks.spec`: three of four red with the old rule put back, two of them by the wait that ended unnamed).
The same spec eight times on the box with the fix: no record of either class.
*Not cured, stage 8's debt:* the player's own bound. Past it the chain still plays beside the stop, a PLANNED record
each time. Without a bound the rows it holds would show the values before the gain for as long as the player thinks;
with one, the order «the result, then the table's answer» (the owner, 2026-10-27) depends on how long they think. The
order has to come from the admission of the stop's question, not from a clock.

**THE START's SHELF FITS ITS FRAME, WHATEVER IT HOLDS (2026-11-30; seen on a frame while verifying gate 6).** On a
1280-wide screen (the Steam Deck, and the e2e default) the one line of the start's shelf was wider than its frame: 99px
past it with five tenders and two corporations (the last corporation off the screen), 390px with six tenders and two
carried projects. 1080p and 4K fit. *Now* it yields in a strict order, only as far as it must: the cards of a block
close into a fan (a SLOT yields, its card never does — the card is a flight's measured place; the last one stands
whole); a narrow shelf drops its decorative title; with the third block the gaps tighten and its caption takes two
lines. The piles keep their captions. *Measured first, the rule written before the data.* The first candidate passed
it and the frames refused it: a card out of its own block's kant, three piles reduced to bare counts. Both are part of
the rule now. *Red → green:* `console-start-dock-fit` (four screens, a usual shelf and a full one): red on
`f4df3f5411`'s product code in exactly the four narrow cases (99 and 391px), the wide ones green; 8 of 8 with the fix.

**#248 — WHAT A PAYMENT LEAVES MUST STILL PLAY WHAT IT PAYS FOR (2026-11-30; the engine fuzz's seed 2078700509).** A play
owes money AFTER its price: the cell its tile goes to (an Ares hazard, a neighbour's charge) and the Reds' tax on its
TR. The offer asked the whole sum, and the payment was then taken with no question about what it left. *One root, four
faces:* a card half-played and the turn dead («No available spaces», then «already exists»); under the Reds the TR
silently not raised, for a card and for a standard project alike; a city cancelled with no word; an aquifer offered
with no cell it could pay for. The placing projects' cells were filtered by what the payment leaves already
(`placementCanAffordOptions`); nothing refused the payment itself. *The law:* the offer's question asked again at the
payment, before anything is taken, with the payment out of the purse and no substitute (`playStandsAfter`, a card's and
a project's; a project's target is one predicate, `hasTarget`), else an `InputError` and nothing has happened. A debt
after the price is money's alone (`CanAffordOptions.moneyOnly`): the offer let steel cover a cell. It is a PART of the
sum, never more than the whole: MarsBot asks about a hex it cannot pay for with the price rebated, and the cell's share
stood apart from the rebate, so the hex was no longer legal for the bot (five MarsBot tests; the whole server suite
found it, my own runs had not). *The page* is told
the least money to keep (`playReserve` — M€, then heat, then titanium where they are money) and offers no mix that takes
it, saying how much and, for a card, what for; the server does not hold a payment to those units, it asks whether the
play stands. A BILL's reserve was only flagged (the old desktop form's reading) while the server refuses a payment that
touches it: never offered now, and the test that pinned the flag pins this. *Found on the way:* the aquifer's prompt
charged an ocean for a hazard beside it, which the rules never do — with no production to give, an allowed aquifer was
cancelled in silence. *The instrument:* the fuzz's I5-atomic — a refused answer may not change the table
(`tableFacts`, around every answer); it named this find at its cause. 250 games with it before the fix: this seed alone,
as I5-atomic and I4. *Red → green:* `paymentLeavesThePlay.spec` (17; the two controls never needed the fix; four, of the
card's reserve, could not have passed before — what they ask for did not exist), the three planted half-refusals and
the clean one, the seed held closed. *⚠ Not evidence:* the first red of both aquifer tests was a board with no ocean
cell; redone on Tharsis, where the second stays red with the offer alone fixed. *Cost:* the reserve of 88 playable
cards under the Reds and 25 hazards, 8.9 ms beside 18 ms for the playable list. *The price of the law:* a payment that
counted on money the play itself brings is refused; the offer never counted it, and an offered play always has a
payment that is taken. *Seen while checking the page:* the payment's column moved by a fraction of a pixel at the
first press — its pin was rounded, and a centred block stands on a fraction (0.3px at 4K before this work as well, 0.5px
at 1080p with the new line). It is pinned where it stands (`settledColumn.spec`, red before;
`console-payment-keeps` reads the boxes unrounded). *Found while closing it:* what a placement owes (Ares), the next
entry.

**ARES — WHAT A PLACEMENT OWES IS OWED FROM THAT MOMENT (2026-11-30; found closing #248).** A tile beside Nuclear Zone
costs its seat 2 M€ and a tile beside a hazard costs production. Both debts were queued when the tile landed, behind
the next placement of the same chain, so that placement was judged by a purse they had not left yet. *Probed on the
engine, charges and hazards put there by hand:* two oceans on one sum of 2 M€ — both placed, then a plain «Player does
not have 2 M€» from the queue; two cities on one unit of production — each owes one, and after the first loss nothing
is left to give while `SelectProductionToLose` takes exactly what it asks for (a frozen table; the probe stopped at the
first question, the dead end is read off the validator); and a card's ocean offered on a cell its seat cannot pay for,
the pick a plain «Placing here costs 2 M€». *The law:* the M€ are settled FIRST (`Priority.COST`, as the Reds' tax is);
a production loss stays after what the play gives (its choice is the player's), and every placement counts the queued
ones as spent (`AresHandler.owedProduction` — in the offer and in `assertCanPay`); the sea's cells are filtered by
price, like every land type, with the unpaid price of the card or action (`MarsBoard.payableOceans`), by the PAYER's
purse and never the chooser's (Icy Impactors); a tile on the sea that is no ocean (Mohole Area) owes for a hazard too.
A dear cell says «cannot afford» and its gap; with none to pay for, the ocean is skipped and the skip is named. The
aquifer project's target is the same derivation. *Red → green:* `placementDebts.spec` (8: six red on main; Mohole
Area red before its part), and removing each of the four parts turns its own test red. *Not shown:* a whole game that
reaches any of these; the aquifer vote's new skip has no test of its own. *Not touched:* the pay-to-use placement
bonuses, queued late — each is skipped and named when it cannot be paid.

**STAGE M — THE BLIND LEDGER: A SHARE IS JUDGED OVER A WHOLE PASS, AND EVERY GAME BY ITSELF (2026-11-30).** A share of
the ledger is measured over passes of 24 games and more and was applied to a pass of any size. Most games never reach
a class, and one that does names it several times at once: a clean single game was red (CI 46359476892 — 8 lines of
`start-flight:no-source` in 871 presses) with the MEDIAN count of the games that name the class (180 of the 288 games
of the seven passes; median 8, at most 12). The trend read such runs too, and of the last four it would have taken,
three were single games: they crowd the whole passes out. *Now:* THE GAME — in a pass of any size no game may name a
class more than the worst of those 288 did, plus the same band (`recordsInGame`, `linesInGame`; the report carries each
class's worst game) — that judges a small pass, and names a loop of one game that the sum of forty-eight would hide; a
share is judged over a whole pass alone (`wholePass`: 24), as before, no share ceiling raised; the creep and `--write`
read whole passes alone (the CI step picks them from the last 60 runs, not 15). *Over real records, the expectation
written first:* 16 of 16 — the seven passes pass (BY CONSTRUCTION: the ceilings are theirs), and so do the 24-game fix
arm and the two clean single games (not used to set them); four single games that loop (59 – 258 lines against 8) and
the two passes with the loop are red by THE GAME. *The counting under test, and a
game for each measure (the same day, from the support's review):* no test looked at how the report counts a class's
worst game, and two deliberate breaks of it passed with every test green — pinned now, each break turns the tests red;
and each measure names its own worst game (the one with the most lines was named for a records ceiling too, so the
wrong game would have been replayed). *Not shown:* a real pass of 2 – 23 games, whose sum is no longer
judged, only its games. *Open:* the row `board-card-bonus:hover` leaves with BOTH its ceilings' pairs after the next
whole pass on a commit with the loop's fix (`88619dbb57`).

**A GATE AND ITS SWALLOWS ARE ONE ANSWER — THE TENDER DOOR (2026-11-30; gate 6 of the stall work of #226 – #232).** The
activation sheet swallowed presses by its own phase while the door's gate (`tender-door-motion`) did not know the
sheet: carrying the certificate in and stamping it, it took presses behind a gate that read open. *The law:* the
gate's predicate holds the sheet's phases (`tenderDoorMoving`), and the sheet's handler asks that predicate. *Red →
green:* the browser's recording in `console-campaign-tenders` (the pair of the sheet's state and the gate, from before
the press to the screen handed over; `entering`, `stamped` and `leaving` must each be seen) — on the box, the build of
`56152b1c12`: red on exactly `entering` and `stamped`; with the cure 3 of 3 green.
*⚠ A third state was the PROBE's.* The first recording (`settled: true`) named `leaving` too, before the cure and after
it, and the gate had covered that state all along by the view's own phase. The sheet's end is written several
microtasks before its element goes, and `settled: true` samples behind exactly two. Measured, the rule written first
(what a task or a frame sees is the product's; what stands only behind two microtasks is the probe's): new build 3 of
3, old build 2 of 2 — `leaving` behind two microtasks alone (0.6 – 0.7 ms on the new build), never in a task or a frame.
A press is a task or a frame callback of its own, so a claim about what a press MEETS records with the recorder's new
`settled: 'task'`; `true` and the default are what they were (`transientRecorderModes.spec`: those two cases pass on the
recorder before the change and after it, the `'task'` case was red before it). *Its limit:* a state another task
overwrites before the message is read, with no frame between. *The general rule — a swallow by a gate that reads open
is a defect — is the absorbers' module's, the support's next change.*

**THE START's LAUNCH IS A PRESS, AND IT FALLS WITH ITS SUBMIT (2026-11-30; gate 5 of the stall work of #226 – #232).**
«Начать партию» raised `flow: 'committing'` — the summary frozen under its snapshot, every button absorbed — and only an
accepted answer or a safety 20 s later let it go: the refusal edge beside it (`start-tender`) unwinds the tender and
the first action, never the launch, and `pressArmGuard` does not see a latch that is a field of a module's state (its
own header says so). A refused launch was a still picture with a dead pad for twenty seconds. *The law:* the launch
raises a `pressState` (`startLaunchPending`), bound to the submit it makes; when it falls, the scene unwinds what the
launch put on the screen — unless the launch was taken (the mode flipped, or the table is waited for). The 20 s safety
stays as insurance. *Red → green, by state:* `replayStartLaunchUnlanded`, four of the wire's faults that leave the move
unmade (a 400, a stale question, a lost request, a 5xx) — red on `9d430ec2ca`; with the cure the summary lets go within
the two seconds the test gives it and its next A launches the game. The two faults where the server MADE the move and
the table of two that is waited for — green before and after. *Not shown:* «silent» (no answer for 60 s; no test
drives it); the `awaitingOthers` term — with it taken out the waiting-table control stays green (there `committing` is
let go by the view's own reaction, before the latch falls), it guards the other order; any of it in a browser. *Open:* a guard that
would have seen this latch — the table «every press × every fault of the wire».

**#238 — THE SEAT NOBODY PRESSES FOR HAS ONE ANSWERER, THE FUZZ's (2026-11-30; `reports/R7-rival-seat.md`).** CI's
browser game 159005 stood ten minutes on the second seat's «Фора» menu. *It was the harness:* the rival's driver knew one
answer to that menu (its first branch, in M€ alone), the server refused it, and nothing else was tried — on the same
menu, rebuilt by the same steps, the server takes an answer through each of its four branches. (That game's own stream
was not kept; its hand is not known.) *The law:* the generator (`randomAnswer`, total by its type) asks what a question does not carry of ONE port, `SeatFacts` — the engine's
(the fuzz, the bottle) or the page's own (the browser's other seats, `wireSeatFacts`: the page's payment functions over
the JSON of `/api/player`). The driver keeps what serves the coverage (where the seat goes) and loses the special cases
of one stuck game each. Up to 24 distinct answers, an OR's untried branches first, then the pass; a stale prompt is a
re-read. Nothing taken ends the game AT ONCE, red, with what was observed and no verdict on whose fault it is. *The
proof:* the engine's answers unchanged — 42 games, 12 764 questions, byte for byte; a seat played from its wire model
alone — 440 whole games, 45 642 questions, 1 refused attempt (a true rule), 0 unanswered. Red on the old driver's
code, its line the same as CI's. *Not shown:* the driver in a browser (the box is next); five of the 23 kinds
never came up (`delegate`, `globalEvent`, `claimedUndergroundToken`, `deltaStageReward`, `deltaBlockade`). **⚠ An old
game's number no longer replays its rival's moves.** *Found, not changed:* `checkPaymentAndPlayCard` throws a plain
`Error` over a wrong payment (the player gets a 400, the server's log an engine failure); `build:test` does not read
`bottleServerHost.ts` (13 type errors there, as before).

**STAGE M ③ — AN EXCUSED CLASS IS COUNTED BY ITS LINES TOO: A LOOP IS ONE RECORD (2026-11-30).** CI's Autopilot
46328549190 (`7b057fb7b3`), the bottle's game 159018 — stuck (#233 · #236 · #237, the same game as #116): the support read
in its log that the board's card-bonus scene armed itself again after every abort, and each time waited out the same
excused ceiling, `board-card-bonus:hover` (268 lines in one game; its cure is the support's). **The blind ledger said
«ok, 0.104 / 1000» over it.** *Why:* the page's journal folds a repeated line into ONE record with a count, and the
ratchet — written so that «an exploding blind class is red» — counted records: 3 of them, 355 lines. In the thirteen
other bottle reports kept here the class's lines never passed 11 (the ids differ; some may cover the same games).
*The rule:* each excused class has a ceiling of its records AND one of its lines, each falling only to its own worst;
a class with lines that were not counted is red. Nothing is looser: the line ceilings come from the same seven passes
whose records reproduce every record ceiling exactly; those seven pass, this one fails on that class alone. *The
lesson is the repeats' again:* **a count taken where repeats are folded is not a count — what is judged is the number
of times it happened.** *Not shown:* that this loop is all that holds 159018. *Open:* no bound PER GAME (one game's
lines read against a whole pass); `start:reactor-face` is still named by the bottle after B2 (2 games, 4 lines in this
pass), so its row falls only with a cure of that wait in a world with no layout, never by its deletion alone.

**A CARD SCENE THAT GAVE UP IS NOT STAGED AGAIN (#233 – #237, 2026-11-30).** CI's Autopilot 46328549190 (`7b057fb7b3`),
the bottle's games 159018 (stuck, 506 presses) and 159006 (the finale's two hand-over ceilings). The board's card-bonus
scene asked for a rect that never came still, gave the batch up — and armed itself again for the SAME batch, whose
overlay stayed veiled: 576 arms and 576 aborts of one batch in 159018, 133 and 133 in 159006 (132 of one batch). *Why:*
«this batch was staged» was cleared by the abort, so the memory that should have said «it was tried» was gone with the
try. *The rule:* what became of a batch's scene is ONE record (`cardScene/batchSceneRecord.ts`): played · given up, with
its reason · left. It is written BEFORE the run ends, the first decision stands, a give-up is said once
(`[net-ended] card-scene:…`), and nobody arms a scene for a batch the record already knows. *Red → green, the same
games with and without it:* 159018 finishes generation 9 with no defect (1 board arm, 1 abort, no hover line); 159006,
the same press count (3 034), no defect. A probed rerun of 159018: each give-up said once, the batch uncovered, then
acknowledged. *Not shown:* how often a real browser gives a scene up (jsdom has no layout); the loop's logic is older
than the wait conversions, and whether those changed how often it is met. *Pending:* the four games of
Autopilot 46335271026 (`31706cf38a`) with the loop's lines are the only four of its 24 with a defect (160001 · 160006 ·
160018 · 160022: #241 – #247 · #181 · #116). A control arm on `9d430ec2ca`, WITHOUT this fix, plays all four to the
same end, press count, defects and hover lines: what else changed on main cures none of them. The fix arm — the same 24
games on this commit — judges each game on its own; one that still fails has another cause.

**THE HERO'S WAIT FOR ITS REWARD PLACE IS A ROW OF THE KERNEL'S TABLE (2026-11-30).** It polled a wall clock of its own;
now it is `polled` in the hero's run, bounded by the same `motionCeilingMs(HERO_PLACE_PAINT_MAX_MS)`, over at once when
the scene is over. `wallPollBaseline.json`: that row falls to 0. The box, on `7b057fb7b3` plus this change: 30 of 30
(seven specs). *Not shown:* no spec ends the scene under the wait.

**A TRANSIENT INSIDE ONE FLUSH IS READ OFF THE PRODUCT'S RECORD, AND THE PRESS IS THE RECORDING'S (#240, 2026-11-30).**
`console-bonus-gain-fold` «flaked»: red, then green. The green was the OTHER branch. Ten attempts read back (nine CI
runs): nine told the gain before a press could land and never reached the claim, one parked the start under it — red.
The park, the gain's end and the frame's drop are one flush (`registerBonusGainStage` → `startHoldOrphaned`), so a
`settled` witness can never record `owed:parked`. The claim reads the product's own word now (`bonus-gain:covered`,
once, by the park; no wave), and B is pressed by the recording, in the page, on the first sample with the gain owed and
the start live, and again while it is absorbed. Ten repeats on the box (an older build, no retries): all ten in
the branch, all green, so the branch is REQUIRED now — the rule was written before the data. A temporary copy with the
old claim put back: 5 of 5 red, each on that branch. *The lesson:* **a
retry that took another branch proves nothing about the claim: count the runs that reached it.**

**THE GATE OVER «РАЗЫГРАНО»'S FLIGHT STOOD OVER NOTHING (#226 – #232, 2026-11-30).** The box's one stall in twenty
(`keep226`): three presses swallowed by `played-category-flight`, no hold, a page giving 190 ms of motion in 1 002. Three
stretches of the opening stood on timers the graph does not read — the floor's start and the cards' flight on a
`guarantee`, the frame beat on an `after` — and the close on one. *Red first, with the product's own arbiter:* one frame
a second, an ordinary opening, A pressed twice a second → `stalled`. *The cure is not a hold:* a hold's ceiling counts
PAINTED time (33 ms a frame: 8 s of it take about four minutes of such a page) and its supplier would be the gate's own
predicate, so a category truly stuck would be hidden for minutes. The stretches are kernel waits of family `motion`
with the SAME bounds, sampled every 20 ms in the test; a stuck phase with nothing moving is still named, on a page that
paints and on one that does not. The transition is one run: a step that throws ends its phase (three tests, red
before). A B with no flight to turn back is said to be swallowed. Five deliberate breaks of the fix, one at a time: each
fails at least one test. *Not shown:* that the five CI walks were this stall (their screenshots fit).

**THE CARD VIEWER'S OPENING NEVER LEAVES THE PAD SHUT (2026-11-30).** `zoomOpening` swallows every press, B too under a
MANDATORY viewer, and the opening was a bare async: a measure that threw, or `show()`, left it up with nothing on
screen. The opening is one run now: the card is shown without its flight, and a dialog that will not show closes the
viewer; `show()` is still called in the touchdown's own task (the one-frame hand-off). The menus' host has the same
sequence and the same cure. Four tests red before (three in the shell's viewer, one in the menu's). *Not seen in a game;
its flights are not yet declared.*

**THE NEXT BATCH IS NEVER DEAF (2026-11-30).** Two states of the reveal's gate nobody ended, each shown on the mounted
overlay. (1) `collecting`, raised by the collection of a batch taken in place and lowered by nobody: with nothing to fly
into the hand, the next batch took the same instance and every press was swallowed; a turned card of the old batch lay
face down in the new one; a collected batch that grew came back deaf. Both belong to their batch's id now, and only a
DRAWN stage is ever collecting: the same instance going on as the viewer swallowed its d-pad. (2) A place's turn owed in
the surface's set-up, before the watcher that starts it stood: it is started when the surface mounts. *Not shown:*
either one in the real shell.

**ONE CONDITION PER GATE — AND A GATE THAT SWALLOWS WHILE IT READS OPEN IS NAMED (2026-11-30).** A gate's registered
predicate is what the stall judge and every driver ask; a swallow decided by another condition is a press lost to a gate
that says it is open (gate 6, the tender sheet — found by reading). `noteInputAbsorbed` names such a gate once a page:
`[invariant] input-absorb:open-gate-<name>`. *Open BOTH times — as the press came and at the swallow:* two gates read the
clock (the commit row's arrival, the settle window), and one that ends while its press is handled was shut when it took
it; the first form looked only at the swallow and would have named that edge (red, then cured). So the dispatch's start
remembers the gates that read shut. Not judged: a swallow outside a dispatch, and a name nobody registered. 1.4 – 1.8 µs
a dispatch with 14 gates. *Its limit:* a gate that reads shut at one of the two moments is not named, whatever its
swallow asked. *Not shown:* any gate named in a game.

**THE LAW OF THE INPUT GATES — A SWALLOWED PRESS IS JUDGED AT THE SWALLOW (2026-11-30; the stall work of #226 – #232).**
The arbiter's look is wrong in both directions: it comes once a second and asks whether ANYTHING is in the air, so
another scene's motion excuses a stuck gate, and a gate whose own motion it cannot see is called stuck while it works.
*The law* (`inputGateLaw.ts`): a gate says what moves under it when it registers (the type requires it), and every press
it takes is judged in the press's own task. By its RUN: a scope's own motion (`motionUnder`), never a neighbour's, never
the gate's own predicate, never a hold (a hold's ceiling counts PAINTED time). By a declared PAUSE with a bound (the
settle window alone, 1.1 s). Or UNPROVEN: the old look judges it — 12 gates, a number that only falls
(`inputGateUnprovenBaseline.json`); «Разыграно» names its run. A declared beat excuses while its wait stands, for a
second at most; a plain sleep never; and one clock per gate for all its beats, so a LOOP of them buys nothing (a looping
`span` was never named without it — red, then cured). *⚠ A component's scope is a HANDLE, and the kernel could not see
through it:* `useFlowScope` hands out a lazy proxy, the kernel compares scopes by identity, and every press in a working
flight of «Разыграно» was judged «nothing moves» — this law would have shipped as a false stall in every component. Its
own component test found it; the kernel's specs only knew scopes opened by hand. On main the same hole kept the kernel
from refusing a wait for a component to leave that could never end (nobody asks one today). One `implOf` looks through
the handle for both (`componentScopeHandle.spec`, 4 of 6 red before). The differences from the old look are in the
module's header. *Not shown:* a stall named by the law in a game; what the 12 unread gates stand over — each is read
with a red test first, the card viewer's next (its flight is a GSAP tween under a `guarantee`, the same blind spot).
*The lesson:* **a law about a component is proven on a component, not only on the kernel's own objects.**

**A PAYOUT's NEXT CARD HAS THE COLUMN LIKE ITS FIRST (2026-11-30).** Habitat Science, Pluto's second pair: the card
turned in place on its settlement table, and the composer's own surface showed through under it («Будет списано»,
«Выполняется…»), with the crumb at «Бонусы колоний». The same frame of `console-draw-one-batch-sealed-ledger` shows it
on runs since 2026-11-10; nothing had looked at it. The take re-arms the claim (`awaiting`), and it presented again only
when `workspaceOutcomeEmbedded` ROSE — a table that parks and comes back never leaves its zone, so nothing rose. *The
law:* a claim presents when WHAT stands in its zone changes (`workspaceOutcomeOnStage`: a drawn batch by its id, any
other surface by its kind, a parked table as nothing), not when something rises; the fall, which may release a claim,
keeps the old signal. *Red → green:* `replayPayoutStageAfterDiscard` (the first card is the control); the e2e spec now
holds what the player sees. *The lesson:* **a screenshot nobody asserts on is not a check — read the frames of a run
before calling its surface right.**

**STAGE 5 — THE FUZZ PLAYS THE TABLE THE PRODUCT MAKES, AND JUDGES EVERY SAVE, READ AND BATCH OF IT (2026-11-30;
branch `fz/stage5`).** The audit's question of stage 5 was not «is it green» but «green over what»: the nights were
0.22 – 0.36 M answers on a table no player is dealt, and «0 violations» could not be told from «nothing was judged».
*The table:* the fuzz's configs have VERSIONS (`FuzzSpace`). Version 1 is frozen, so every held seed and every game of
the Autopilot stays the table it was: a digest of 600 tables is the same on `f752c8ecd1` and now. Version 2 is what the
console's creator can send: random milestones and awards and shuffled tiles (both ON by default there — never played
before), up to six seats (four beside MarsBot), the rating boost, the live points, the test mode, the Solar Phase only
with Venus and without MarsBot, no draft before the game; half of its tables deal the scope's cards in turn.
`fuzzCreator.spec` is a ledger typed by the creator's own state, so a new field does not compile until it is drawn, or
says why not. *The checks:* a save loaded, and saved again, is the same save (`R-save`); MarsBot's turns are paced as
the server paces them (16 games of 16 the same game as inline) and the saves taken with one pending are judged (556, no
difference); **of the saves the game had gone on from, one in four is loaded alone and must be a table somebody can play
(`R-alive`) — a restart comes back to exactly those**; 13 of the console's reads of the game page go through the
server's handlers, against loaded copies of judged saves, and must answer, change nothing and report nothing (1,586 in
the first sample; each route had a body); one game in ten is played again in batches (606 pairs: 578 landed whole, 28
waited for their own question); whole campaigns are played through `CampaignManager`, their choices between missions
with them, on a server of their own that is started anew before every mission. Judging a save no longer takes half the
run: the same eight games, 73 → 164 answers a second, the same 1,052 saves, 132 moved and 463 judged. Each judge has its
control. *The coverage* (`fuzzCoverage.ts`): what the games PLAYED, over nine axes whose lists are read off the game's
own code — and what was played and is in no list, which is how the first lists' gap (eight milestones and awards) was
found. Over 1,800 games of version 2: every name but the milestone Martian (Arabia Terra with the Parliament: four Mars
tags exist only in Redux's cards; in the ledger with that reason). *A finding is shrunk* (`shrink.ts`): a game is played
by its tape of draws, and what it can do without — rules, seats, questions — is taken out (not a page read's class, nor
a campaign's). *The night* (`engine-fuzz.yml`, `fuzz-gate.mjs`): six shards of ninety minutes over the day's own seeds, every check on
every answer, then the gate over all of them together. It is red for a shard that never came or was cut off, two shards
on one seed, two versions, a class the baseline does not hold; and, for a run held to a night's volume, for too few
answers (the floor is 1.5 M — an estimate until a night gives its own number), a check that judged nothing, or a name
nobody played without a reason. Each reason has its red test and is filed. A scheduled night that leaves NO findings
file — its plan failed, or its gate never spoke (the support's review) — is filed as a broken run
(`findings.mjs file --none-is-broken`), under one key for every night: the day's seed was in it. The `file` job runs for
`main` and for a pin (`fz/pin-…`: what the search pass finds must not be lost), never for a proof on a branch.
*What it found — eight defects of the server, each red first.* From reading the code of the two input routes: **(1)** a
refused batch left the draw batches closed on the seat's screen, and **(2)** a batch that answered a standing question
left the answer parked for it alive, so it landed on the card's NEXT question (both routes now apply an answer by one
function, `applySeatAnswer.ts`, and so does the fuzz; a guard keeps a second copy out). From the save check: **(3)** a
load of a sitting waiting on a law's question wrote its event a second time. From the paced games: **(4)** after a
restart, a player could choose from OTHER research cards: a turn of MarsBot's that ends a generation saves the game
after the next research is dealt, and outside the Parliament's tables a load went back to the phase's start. From the
search: **(5)** a table stood dead from its first minute when the deck ran out of corporations (six seats with no
expansion, in the ORDINARY mode: 2, 2, 2, 2, 2, 0). From the campaigns' first games: **(6)** the end of a game waited on
the write of its statistics: a failed write, and it never ended. From `R-alive`, in a held seed every other check had
called clean (90013): **(7)** THE SAVE A SITTING LEAVES BEHIND IT. `ParliamentPhase.finish` saves in the Parliament's
phase with the sitting already gone; what follows may be asked with no save of its own — the World Government's step,
of a first player who closed the sitting early. A restart came back to that save, and the load took it for the action
phase: an ordinary turn in the middle of the generation's end, over another seat's confirmation, and the World
Government never acted. (In the specs it throws; in production it was a warning in the log.) *The law:* **a load goes on
from a save as the live table did — a sitting that is over goes on to what follows it
(`continueAfterParliamentPhase`), never to «the action phase»** (`ReloadSolarPhase.spec` plays a real sitting and loads
the server's own last save). From the first search with it: **(8)** MARSBOT'S TURN BEGAN ON A QUEUE THAT WAS NOT DRAINED.
A player's turn runs what is queued before it asks; a turn of MarsBot's was made due at once. Where MarsBot opened a
generation, its Before-Action-Phase box (Spire's city) set off a seat's Tharsis Republic, which stood queued under the
bot's PENDING turn: paid only after it — and no save was taken in that pause (no save can keep a queued action), so a
restart there comes back to before the seats bought their research. *The law:* **the bot's turn is made due on a
drained queue, whatever began it; what asks a seat is answered first** (`startActionsForPlayer`;
`MarsBotTurnQueue.spec`; seed 970176 held, shrunk from 89 answers to 28). (4), (5) and (6) were then seen on the built server, through its API: on `f752c8ecd1` each
defect, on this branch none. (7): the game's own save out of seed 90013, put on the disk of a built server as a restart
finds it — on `f752c8ecd1` and on this branch before the cure the seat that owed its confirmation was asked «Take your first action» in
generation 10 and the first player nothing (the server said «Overwriting waitingFor»); with the cure, the confirmation
and the World Government's question. (8) likewise, over the save before the two last answers: before, the production
stays 6 and nothing is saved while the bot's turn is pending; with the cure, 7 at once, and that turn is saved. How
often a real game stands in (7) or (8) is not measured, and no restart inside (8)'s pause was played through.
*What the whole server suite found, and no check of the fuzz can:* (4)'s cure took away the save a load of research made,
and `GameLoader.restoreGameAt` came back one save late. It counts the saves to take back by `lastSaveId` — the next
save's number while a game is played, the number of the save it came from once it is loaded. The load saves again, what
it loaded over itself, at every table: at the Parliament's it never had, and the same restore was one save late there
on main before this branch (its own test is red on main's `Game.ts`). **The fuzz cannot see this kind**: its loaded
copies save nothing, and `lastSaveId` is left out of its comparisons. *Open:* in every other phase the number still has
its two meanings. That no player meets it is from reading the callers, not from a run: `restoreGameAt` serves undo alone,
which the creator always turns off, and the administrator's rollback counts the saves themselves. A cure for all phases
is its own work (SQLite counts behind the answer).
*The harness's own defect:* the in-memory database purged EVERY game at the end of every mission, whatever its age, and
one loader served all the specs; the same campaign played twice in one process was refused at its first launch («This
game no longer exists»). **The campaigns played before 2026-11-30, 22:58 ran on it and count for nothing.** Since: 94
whole campaigns of the tenders mode (70 and 24, up to four missions, without the reload check), every one to its finale
and none with a finding; one of them activated a legacy tender — its seed is held (1500301). And
13 more in the two searches below, with the reload check: each to its finale, no class of a campaign's
(1 was refused when it was made — nothing to play).
*The search:* before `R-alive`, 1,800 games and 475,631 answers of version 2 (113,731 saves judged): only (5), whose class
the earlier runs found, was named, and the last pair — 500 games, whole views, every save, paced turns, the reads —
named none. With `R-alive`, after the cure of (7): 239 games of version 2 from seed 970000, 64,184 answers, 29,970 saves judged and 695 of the 2,540 the game had gone on from loaded alone — one class, (8). After it, on
the code the whole suites ran on (only the workflow's filing condition came after it): 314 games of version 2 from seed 985000, 85,116 answers, 39,850 saves judged and 927 of the 3,257 the game had gone on from loaded alone — no class. In both, the ordinary games built the
seat's whole view before one answer in five (`TM_FUZZ_VIEW_EVERY=5`) and so did every campaign: their saves were all
judged, their views were not.
*The night, proven on CI by a rule written before its runs* (branch `fz/s5-proof`). P1: a seed without its version is
refused by the plan, with its own message, and nothing else runs. P2: two shards of three minutes are green. P3: the
same, asked for 100 M answers, is red by `volume`, with none of the run's own defects among its reasons and the finding
in its file. No issue changed. **Round 1 (`ddabb2621c`: 46527216175, 46527234058, 46527250486) was NOT proven, though
P2 was green on GitHub:** the view was built before 20,907 of 22,771 answers. A campaign's missions had one view in five
written into their draw, whatever their run asked — a night is held to a view before every answer (the gate's `views`),
so every night would have been red for the harness. A campaign takes its run's own now, and every answer's when nothing
is asked (red first: 31 views of 152 answers); **no campaign answer played before that counts as fully checked.** Round
2 (`d435a6f6d6`: 46530231158, 46530251778, 46530274516) holds on every point: 29,594 views of 29,594 answers, 31,220 of
31,220. *The volume:* round 1's shards answered 57 – 76 times a second by their wall time, and the floor, 1.5 M over
six shards of SIXTY minutes, asked 69: the speed of a runner would have turned a night red. The floor is not lowered —
a shard plays ninety minutes (about 104 of its job's 150 at the worst), and the floor asks 46. P4 (46530293578, two
shards of fifteen minutes, a view before every answer) measured 67.6 and 112.9 a second, and named nothing in 596 games and
162,815 answers (76,518 saves judged, 1,760 more loaded alone). *Not shown:* a
night's volume and its schedule; the filing on `main`, and a shard that never came or was cut off (each has its tests
alone); a browser for any of the eight. *What stays open for the number:* two whole nights of the new
gate on the final commit.
*The lesson:* **a save is judged by what it LOADS into, not only by whether it loads the same: the saves nobody stands
at any more are the ones a restart comes back to.**

**#249 — A CLAIM ON AN UNSEEDED DEAL IS A BET; THE DECKS ARE COUNTED (2026-11-30; the flake of the full E2E run
46387281239 on `47b43a395a`).** `console-prelude2-inclusion` D launches a bot table through the creator and wanted one
Prelude 2 card among the 38 dealt. The creator draws a new seed for every launch, and the spec's comment gave the odds
of none as under 0.1 %. They were counted for another table: the saved setup is merged over the creator's defaults, so
Promo, Ares and the Delta Project deal too. With the real decks (42 corporations, 67 preludes, 420 projects) the odds
are 0.28 %. Measured with `Game.newInstance` on the recorded launch: 10 of 4,000 deals held none (0.25 %; the rule,
on the issue before any data, allowed 4 to 21). *The check:* never the deal. `PUT /api/deck-composition`, asked with
the launch's own body, counts the decks: each of the three holds the set, and the prelude and project decks are larger
than without it. On the launched table, the preludes left + dealt, and the projects left + discarded + dealt + those in
MarsBot's action deck, are exactly those two decks. The projects' sum came from the program's review: the first form
would have stayed green on a launch that lost only the set's projects. Both sums held on all 4,000 launches. The seed
and the map now go into the report. *Red → green, in a real browser:* on one of the ten deals (seed 0.083375, Tharsis,
0 of 38) the old check is red with the flake's own line, and the new one is green. Two controls are red on their own
deck: the set's preludes banned (46, 67 expected), its projects banned (407, 420 expected). The whole spec on the box,
5 repeats, no retries: 30 of 30, and no record in its 30 files. *Not shown:* that the red run's deal was such a deal.
CI's trace is the retry's, and no seed was recorded. *Not covered:* the launched table's corporation deck, because no
model says how many are left in it. *The lesson:* **a check that can fail by luck is a flake even when its odds are
small, and the odds of a table must be counted for the table that is really launched.**

**STAGE M — EVERY TEST'S RECORDS HAVE A FILE OF THEIR OWN (2026-11-30; found reading the whole E2E on the box).** The
harvest named a test's file `<spec>--<title>-r<retry>`, and the title is not a name: the profiles of one test are one
title in two describe blocks, a long title is cut at 150, and every Russian letter becomes «-». On f752c8ecd1 1,902
tests had 1,595 names: the cause classes of 307 of them (16 %, in 75 specs) could be written over by another test's.
`console-parliament-gallery`'s 117 tests left 13 files on CI (46387281239), and «no defect in the records» said nothing
about the others. *What held:* a defect is also the test's own `cause-class` annotation, which nothing writes over.
Read for all 1,892 tests of that run, it names one unplanted defect, the known loan. Planned and info records have no
such copy, so a list of them made from such files can miss pairs. The Monkey was never concerned: each of its walks
has its own title (636 files for 636 walks). *The fix:* `testOutputName` (`tests/e2e/testOutputName.ts`) puts
Playwright's `testId` into the name: it is of the whole path (the project, the describe blocks, the title and the
repeat), and the same on every attempt. The id, the project and the describe path are fields of the file too, and
`monkey-report.mjs` § `lastAttempts` tells tests apart by the id (a file of before it by the file and the title, as
always). The guards' own findings (`fileShadowFindings` in `consoleTest.ts`) had the same names and go by the same rule.
*Red first:* 5 of the 7 tests of `testOutputName.spec` failed on the old naming (two profiles, a long title, Russian
letters, the report's key, and the names built aside from the one rule). On this tree's real tests: 1,902 tests, 1,902
names, none shared, the longest 151 characters. *The proof, by a rule written down before any data*
(CI 46458987899 on the fix's branch: `console-parliament-gallery` alone, every test twice, no retries): 117 tests, 234
attempts, all green, and exactly 234 record files. They have 234 different names and 234 different ids, each has the id,
the project and the describe path, and every test left two files. 18 `ws-stack/verb-trace` (info, the specs' own
opt-in trace) were filed there, 9 a round; whole runs had shown one. *Not shown:* the other 74 specs on a live run; the
naming was checked for all 1,902 tests, the files themselves for this spec. *The lesson:* **«nothing was filed» is proof only when every
test is known to have a file of its own: count the files against the tests, never only the records in them.**

**STAGE M, STEP ⑦ — THE SCRIPTED E2E SUITE IS JUDGED BY ITS RECORDS (2026-11-30).** A green test is not a clean one:
a net that cured a freeze, an untold story or an error of the page nobody caught leave it green. CI uploaded every
test's cause classes and judged none, and the guards' own findings (page errors, the shadows, still holds) were not even
uploaded: only a green test's annotation carries them. *The gate:* `scripts/ci/e2e-gate.mjs`, the last judging step of
the report job, is red, each by its name, for: an attempt that ran with no record file of its own (by the test's id and
the attempt); a file with no id, an unreadable one, a second one of one attempt; a shard's report that is missing or cut
off; a DEFECT class nobody planted (in the file or in the test's own annotation); a gate that swallowed a press while
open, at any tier; a guard's finding nobody explains. A wait's finding is judged by its record's tier, so no list of
specs excuses it. *It reads each shard's own report, never Playwright's merged JSON*, which files every repeat of a test
under one id: there, one repeat's lost file would be answered by its neighbour's (found on real data: 117 of the hunt
46458987899's 234 files looked like nobody's). *The excuses* (`tests/e2e/e2eGateBaseline.json`) name as little as they
can, each with its reason, and only shrink: 7 specs that plant defects, by their 19 CLASSES; 7 guards' findings, by 13
TEXTS; the Moon's one defect, by spec, title, class and count. The program's review found that the first form excused
every class of a planting spec and every finding of a listed guard: another one beside a planted one is now red. A WHOLE
run also lists the rows it never used, and is never red for them (a class can come on one machine only). *Filing:* what
the whole suite is red for becomes issues, one per class, one per guard's finding (the new kind `guard-finding`, each of
these two proven by its first test twenty times, with no retry), and one for records that are not whole or a missing
verdict. A hunt or a run narrowed by `grep` is judged and never filed.
*Red first:* the gate has 27 tests (7 of them red on its first form, the list's own one red before the list), the
filer 24 (4 of its 5 new ones red first; the fifth pins that no find is filed twice).
*On real reports:* the hunt 46458987899 passes (234 attempts, 234
files); 46387281239, from before the records had ids, is red for the files without one and for the loan, the one defect
there that nobody planted; it has no guard finding left unexplained and one unused row (a class that only the box has
filed). *Proven live twice, each time by a rule written down before any data, each time with a control.* The first form
(`e66250085b`): 46481065446 green; 46481085550, the same tests green and the gate red for `page-errors` alone. The
narrowed form (`29c459c106`; `console-diagnostics` and `console-stall-cause`, every test twice, no retries):
46483323157, 4 of 4 and the gate green, 4 planted records counted; 46483342904, which differs by two edits of the
baseline, 4 of 4 and the gate red for exactly those two (a planted class taken off its spec's row, and a guard's words
that no longer match), while the other class that the same test plants stayed excused. Nothing was filed by either. The
list of unused rows was added after that proof. Run by hand over both downloads, the final script gives the same
verdicts. *Not shown:* the filing on a live run; a missing shard in a live whole suite (tried by hand and in the unit
tests). Planned and info records are counted by class and spec, and not judged yet. *The lesson:* **an excuse goes by
what was planted, never by who planted it: a name on a list must not cover what it does not say.**

**…AND A PLANTED STALL IS PLANTED UNDER EVERY NAME ITS SPEC ACCEPTS (2026-12-01; found by the program in its box
run).** The gate takes a planted defect by its whole class, and a class names WHO held the wait.
`console-view-delivery` asserts either of two holders (`holder: view:(fetch|nobody)`), and the row had `view:fetch`
alone, so a healthy run could turn the gate red. Both names have come in green tests: `fetch` on CI (46540409682),
`nobody` on the box. When each comes is not shown. The row has both now, and nothing wider. That is 20 planted classes
instead of 19; the bound of the baseline says why. *Red → green:* a test of `e2eGate.spec` reads the names off the
spec's own assertion and holds the row to exactly them (red on the old row). The gate with the new row still passes
the whole run 46540409682. *Not shown:* a live run where the gate meets `view:nobody`.

**…AND A CLASS CUT AT ITS BOUND IS NAMED (2026-12-01; found by the support and the program together).** Every list of
excuses is keyed by a defect's class. `causePart` cuts each word of a class at 60 characters and `causeClass` the
whole at 180. Two defects whose names begin alike can then share a class, and a row that excuses the one excuses the
other. No such pair is known. `tests/ci/cutClasses.spec.ts` reads every committed list (baselines, ledgers, what is
unwalked, planned or in quarantine) and holds the classes that stand at a bound to the two there are, each with what
it is. A new one is red, and so is one that is gone. The bound is read off the code. One of the two excuses a DEFECT:
`…/animation:deck-draw-lease:mandatory-choice×n-result-modaldra` in the bottle's `monkeyBaseline.json` lists the holds
that stood together, and the cut hides the ones after it. The program found no record of it on the pin `f3ff215547`
(three seeds, 1,908 walks) and judges the row under M ③. *Checked:* a new cut class put into a real list, and a known
row taken out of the guard: each is red and named, and both files were put back exactly. *Not covered:* cuts elsewhere
(a fuzz key's message at 140 characters, a reader's own), and a list whose file is named otherwise.

**STAGE M, STEP ④ — A PASS OF THE MONKEY NAMES EVERY TABLE IT WAS ASKED FOR AND DID NOT WALK (2026-11-30).** Step 1 gave
the whole games a denominator (`--expect`). The Monkey and the freeze gate had none, though each walks every fixture. A
pass without one shard's walks read «GATE: pass»; a red job of that shard was all that told of it. The freeze gate named a
dead shard only by the heap's own words in its log, so one killed without a word was not. *The measure is the tables by
name, never their count:* `monkey-report.mjs --tables <the fixtures' folder> [--only <regex>] [--repeat <n>]` asks for
every fixture (cut as the walkers cut them) and names each one with too few walks, `table (1 of 2)` in a repeated pass. A
walk counts when it says which table it walked and pressed at least once. A count would let a stranger's file, a second
walk of one table or a walk that pressed nothing make up for a missing table. A walk whose harness threw keeps its own
reason, a retry is no second run, and a cut that names no fixture is red. `monkey.yml` and `freeze-gate.mjs` pass it, with
their own `--only` (and the Monkey its `--repeat`), so a narrowed pass is judged by what it asked for; `--report-only`
over a slice takes the same `--only`. The filer names the tables in the one «the pass is not whole» issue.
*One issue, not one a night:* the keys of that issue, of «no verdict», of «red with nothing named» and of a flood held the
whole context. It has the seed of the day or the games' range, so a trouble that lasted some nights would have
opened an issue on each. (Found by the program in its fuzz, and then here.) A key now holds what the pass is and no
number of one run (`keyContext`); the title and the «seen» line still have the whole context. The fuzz's own
no-report key is the program's.
*Red first:* 7 new tests of the report and 1 of the filer failed on the scripts as they stood; for the keys, 4 (1 new,
3 with the new keys). *On real artefacts:* the
Monkey 46428913693: 636 asked, 636 walked. *The control*, the same artefact without shard 5: the script on main reads
«GATE: pass» over the 596 walks left, the new one is red for the 40 missing and the filer makes one «not whole» finding.
The freeze gate 46351974225 (`9d430ec2ca`, four seeds): all four walked the 635 fixtures of their own commit. Against
today's 636 they are red for one, `payment-keeps-cell`, which came later (so an old pass is judged with its own commit's
fixtures). *Not shown:* a red on a live pass. *The lesson:* **a denominator is a list of names. A count can be met by the
wrong things.**

**STAGE M, STEP ⑧, THE FIRST HALF — THE AUTOPILOT PLAYS EVERY NIGHT (2026-11-30).** The workflow was started by hand
alone, because «a pass is hours of runners». Measured on 46144276012 (48 games of both worlds, 8 + 8 jobs): 617
job-minutes of the browser, 176 of the bottle, 1 h 51 min from start to end. *The night is half of it:* 24 fresh games,
each world on 8 shards and at most four of its jobs at a time, so eight runners in all, like every scheduled run. *A
run on a schedule has no inputs:* GitHub gives them empty, whatever their defaults say, and each job read them itself
(the games, the name, the deal, the worlds). They would have been empty, and the pass would have been judged by no
number of games. So every value is decided in one place, `scripts/ci/autopilot-plan.mjs` (`planOf`), and the jobs
read `needs.plan.outputs.*` alone. It refuses what cannot be a pass: a number out of its range, an unknown world or
deal, a name that is not a plain word. *A world that was asked for and left no report is filed* (a plan, a build or a
download that failed): the old loop skipped it without a word. A bad ask by hand is its asker's own mistake and files
nothing. *Red first:* 6 tests (`tests/ci/autopilotPlan.spec.ts`) failed on the workflow as it stood; they read the
workflow too, so an input read anywhere but in the plan is red. 
*Proven on CI by a rule written before any data* (`a5e84d7d05`, a proof commit with this code). P1 (46513568736,
`games=0`): the plan failed with its own words, no game job ran, the filing step said that nothing is filed, and no
issue changed. P2 (46513580280, 2 games on 2 shards, both worlds): the plan gave 169000 and 169001 (100000 + 1000 × the
run number, 69), then two jobs of each world with one game each. Both reports expect 2 and have 2 tests, and no issue
changed. (Beyond the rule: all four games reached their final scoring, both gates pass, and the browser's two pass the
zero bar.) *Not shown:* the schedule itself, which GitHub starts only on main; the filing of a night whose plan failed
or of a missing report (unit tests read only the workflow's text); a report job that dies before it files anything.
*Open of ⑧:* the lane that plays as a player
(a gamepad, the TV profile, motion ×1).

**STAGE M, STEP ⑧, THE SECOND HALF — A LANE THAT PLAYS AS A PLAYER (2026-12-01).** Every whole game typed on a keyboard
into a 1280×720 page with the driver's halved motion (audit A12). Now the Autopilot has a third world, the PLAYER: the
browser's own first games again, the same tables and the same stream of presses. Each press is a GAMEPAD's, on the TV
profile at 1920×1080 and at the product's own pace (`TM_E2E_MOTION=1`), so the game walks the whole road of a player's
press: the poll of the pad, its edges and repeat, its election, its labels. *The hands* (`tests/testing/padHands.ts`,
the switch `TM_E2E_AUTOPILOT_HANDS=pad`): switched off, the pilot makes exactly the calls it made and reads the same map
of labels (a test of both). The vocabulary is the product's (`CONSOLE_KEY_BUTTON`, `CONSOLE_KEY_NAV`, `GLYPH_SETS`), and
only the hardware's button numbers are written down: the product's own poll model judges each one. A pad of each family
is held in turn by the game's number. It keeps the browser's gate: hidden until its first press, which its event
announces with the button already down (the product takes the pad's labels from that event). *A press ends in the
page:* the button is let go by the first read of it 70 ms or more after the press, once its state has been read, so a
press is never lost, never doubled and never the hold's repeat, at any speed of the page. A label no glyph set has
(`autopilot/unknown-glyph/…`) and a press the page did not read (`autopilot/pad-not-read`) are the PILOT's own problems,
filed by name and never skipped. *The night* plays 6 of its 24 browser games as a player too. The browser and the player
share one cap of four jobs (with the bottle's four, at most eight), and the player has its own report, gate and zero bar.
*Red first:* the plan's 7 tests and 4 of the pad's; `tests/scripts/padHands.spec.ts` (15 tests) catches each of 24
breaks of the module. *On a real page, by a rule written before any data:* a press of the pad opens the wheel, B closes it, the bar takes the
pad's labels after its first press, no key is pressed, and a page starved ×6 reads every press once (CI 46528488117:
20 of 20 without a retry, the starved page 5 of 5). *The control*, the same pad that never announces itself: 4 of 4 red
at the opening of the wheel (46528493146). *Two
lessons, both cheap:* the first run on CI tested nothing (a type error: `build:test` goes before a push), and the second
found a real defect of MY pad, which only the starved page showed (the unit tests passed it): the product's line of a
connected pad reads the NUMBER of its buttons inside the event of the first press. My pad counted that look as a read of
the press, and the first poll of a slow page found the button let go. Only a read of a button's own state is a read now.
*The lane itself:* by a rule written before any data, three whole games by a pad (CI 46528509515; 171000 xbox, 171001
playstation, 171002 steam). Three jobs of one game each and no other world, one record file each (profile tv, motion 1,
each its own pad), no unknown label and no press left unread, 151 answers on the screen and none through the door, and
nothing filed. Beyond the rule: all three reached their final scoring, in 9 to 16 minutes, and both the gate and the zero
bar pass. (The three games of the run before, 46526334561, were played by the faulty pad: no proof of anything. All
reached their final scoring too, and one, 170002, named `opening-disagree` ×2, open.) *Not shown:* the schedule itself
(GitHub starts it only on main), a 4K page, the box, and a hold of the pad in a browser outside of what these games met
(a unit test holds its length). Three games are no rate.

**THE CARD VIEWER'S FLIGHTS ARE DECLARED — THE FIRST GATE CONVERTED AFTER «РАЗЫГРАНО» (2026-11-30; gate 14,
`zoom-flight`).** The gate shuts the pad while a card flies into the viewer, home, into the play composer or into the
hand. Each flight was a GSAP tween under a `guarantee` and the landing's measure waited in the modal's scope: the law
reads neither, and a gate that named its scope over them would have called every press of a working open or close
«nothing moves» (shown first, then cured). Now all of it is a wait of the viewer's own scope: `flightGuarantee`
(sessionWaits) — the same guarantee in a row the graph and the law read (the same bounds, one release, a landing that
ends it in its own task) — for the open, the close and the hand-off; the intake's whole promise for the depart (its
own net extends while its proxies move; 30 s insures it); the measure in the opening's scope; a painted frame, with
the probe's 50 ms fallback, while a late modal mounts. *Red → green:* `viewerFlightsMove.spec` judges a press every
100 ms of each flight at 60 fps and at one frame a second (all 11 cases red on main `f3ff215547`, all 11 green with
the change); a flag with no flight under it is «still» (the control). Eight deliberate breaks, one at a time: each is
caught. *In a real browser* (CI's software raster, a rule written before any data, a throwaway probe that presses A
every 60 ms of the open and of the close, 5 attempts): with the change 5 of 5 green, 34 presses taken (19 on the open,
15 on the close, some on each flight of each attempt), every one «moving» (46528498457); the same probe on main 5 of 5
red, all its 33 presses unread (46528503834). A first pair (46527091017, 46527096437) said nothing: the probe never
reached the viewer. *On the Steam Machine* (2026-12-01; the same probe on a build of that day, seven commits after the
landing of this gate, no game seen, 1 worker, 5 repeats): 5 of 5, 30 presses taken (15 on the open, 15 on the close,
some on each flight of each attempt), every one «moving». *Not shown:* the control on the box (it ran on CI alone);
4K; the flights into the play composer and into the hand in a browser (unit tests alone, where GSAP never ticks and a
flight ends on its bound). Next: the reveal, the task host's arrival, the start's two, the external draw — each with a
red test first (11 unread).

**THE SEARCH PASS ON `f3ff215547` — FOUR OF ITS RUNS, READ BY THEIR RECORDS (2026-12-01).** One pass, and no exit
cycle: it looks for classes on a pin (`fz/pin-1201`) while the fixes go on beside it, and its seeds are its own. *The
whole E2E* (46540409682): 1 902 tests are the pin's own list, 1 877 as expected, 25 skips all allowed, no flake; no
record but the planted ones, the Moon's one excused defect and the rows of the list. *The freeze gate* (46540615988):
three seeds, 636 walks and 196 replays each, nothing but the bottle's blind rows. *The reactive census* (46540620386):
no getter grew. *The engine fuzz* (46552920175): RED, and the red is the server's (below): 6 of 6 shards whole, 11 428
games, 3.09 M steps, the floor reached, and one reason in its gate, two classes of ONE game. **What none of these gates judges, and is not zero:** the
opening's measure, 62 disagreements in the E2E (read off 1 749 of its 1 882 files) and 11 · 14 · 13 in the gate's three
seeds, and one fallback of the pad's band, on two walks. Each class is below, with what is shown of its cure and what is
not. The measure of the box is off unless a run is given `TM_E2E_COVERAGE=1`: a box run without it says nothing of these
rows. *And an acceptance that knew one of two names:* ⑦'s baseline held one holder of the planted stall of
`console-view-delivery` where the spec allows two; a healthy run with the other would have been red. Found by
comparing the classes of two green runs; their counts were the same.

**STAGE 5 — A REFUSED ANSWER SUPERSEDES NOTHING (2026-12-01, the support's review).** A live answer supersedes the answer
parked for its question, and the parked one was dropped BEFORE the live one was applied; a refusal put nothing back, and
the cell chosen ahead was forgotten. Both routes: the single input always did so, the batch since it shares one way in.
Now what was superseded comes back with a refusal, and a plan parked since is never written over. *Red → green:* a test
for each route. The built server was walked over HTTP too, but that walk passes without the cure. *Not shown:* a game of
players that gets there (three cards tried, not all). **The engine fuzz cannot judge this:** its games answer one
question at a time and park nothing. *Open, from reading only:* when another seat's question comes between,
`replayBatch` drops the rest of a plan.

**STAGE 5 — A RANDOM HAZARD WITH NOWHERE TO STAND IS NOT PLACED (2026-12-01; #250, #251 — seed 1400020255 of space 2, the
one game of 11 428: Vastitas Borealis, Ares, MarsBot, test mode).** An ocean past the erosion threshold places two
erosions on random free land. With none left the placement THREW in the middle of the ocean: the tile was down, the
rating paid and a card discarded; the event was never spent, so every later ocean threw again. MarsBot's turn broke off
twice and then a seat's Aquifer, and the game stood (it was the run's one stuck game: the seed's whole game ends
«stuck» on the old code). **The engine puts the SAME question back after a throw and undoes nothing.** On the old code,
three answers to one question gave three oceans and +3 TR; the Aquifer, which charges before it places, took 18 M€ for
each, and a save made then held all of it. The same over HTTP on a built server: 400, the same prompt id, and a second
ocean charged for. *The law:* nowhere to stand: not placed, no card drawn, the event spent, and the journal says what
did not happen; the preview reads the placement's own filter, less the cell its ocean takes (it promised two erosions
on a full map). The extreme variant's `catch`, which hid every error (#7734), asks by name. *Red → green:* 10 unit
tests, 10 mutants, the whole game in `engineFuzz.spec`, the built server before and after. The set-up's two roads
cannot run out (12 boards, 1 – 5 seats: 30 free land cells at least; a test holds 20). *Not shown:* how often a
table of players gets there (the find is in test mode, where everybody is rich); more than three answers to the one
question; where the M€ between the Aquifer's charges came from; when the live server saves; what the console shows.
**OPEN — an answer that throws halfway is kept, whatever threw** (*closed for the answer routes 2026-12-05 — § «STAGE 5 —
AN ANSWER THAT THROWS HALF-WAY IS NOT KEPT»*). This removes one cause. `applySeatAnswer` says that a
refusal changes nothing, which is not true of an answer that fails halfway: a rollback (the engine's random numbers, the
deck, the log, the events, the queue, what other seats were already sent) and what to ask meanwhile are designs of
their own. Until then the fuzz names it: `I5-half`, a throw that had changed the table, is a class beside `I4`
(a commit of its own: a refusal is held to the whole state a save holds too, `I5-state`, by playing its game again;
+0.71 % of CPU time over 200 games as the night plays them).

**THE NIGHT OF 2026-12-08 — EVERY TICKET OF THE PROGRAM CURED AND LANDED, AND STAGE 8's SLICE 1b MEASURED.** Every
ticket on `taken:fz-program` was carried to a cure — red first, the laptop whole, the Steam Machine — and landed:
- **`3c0f319360` (1.2.3753) — the five cures of the census's open list:**
  - the city payout: a step that throws ends itself, never the sequence;
  - the colonies' level door: a trade that finishes while its frame is parked ends by its own ending (#365 — the player
    world's game 212005: 0 records);
  - a run's bound judged like a wait's (#362);
  - contract 2 keeps a book per verb (#360);
  - a start that paints nothing says none of the start's geometry invariants.
  Box: 64 tests, a record file each, no defect.
- **`d029b0e11d` (1.2.3754) — the two found that night:**
  - **#366**: the visual tour's stranded opening was the tour's own lineage in an OLD spelling, «Thorgate»
    (`CardRenames`). The server resolved it and the client compared it raw. The start's merge queue never found the
    corporation on the table, the purchase window stood open, the hand was withheld as «bought» cards.
    - The cure: the dev door writes the cards' own names and refuses an unknown one; a stored campaign is read
      canonical; `campaignLineageOf` answers canonical names; ONE client lineage reader says a name it has no card for
      (`invariant/broken/campaign-lineage:unknown-card`).
    - Its replay `replayCampaignLineageOldSpelling.bottle.ts` is red without the cure. The tour's `test.fail` left
      with it: 3 of 3 profiles, no record.
  - **#363**: the external draw's take began its refusal grace when the answer ARRIVED, not when it was APPLIED, so a
    take still under the transport's cinematic gates was called unanswered. The grace now starts over while the submit
    stands.

*Found in the morning, in flight:*
- **#113**, the one-owner law's `bar-APART · taskHost > played` — replayed on the Steam Machine (game 221002). Road:
  - Philares' reward distribution is asked inside the opening while the start has yielded for a placement;
  - «Разыграно» stands then, system-opened for the hero's landing;
  - the pad's ladder routes to «Разыграно» (above the host by design) while the bar named the host.
  The bar follows the ladder now (`playedOverHostRung.spec`); its proof is chain P21.
- **#368**, a start-bonus story untold (`no-source`): it did not recur on the box. A timing road; a browser rate first.

*Stage 8, slice 1b — nothing the player is shown is said behind a build flag* (branch `fz/stage8-1b-engine`, not
landed). A guard (`buildFlagPrintGuard.spec`, a per-file ratchet with a reason per row) and the first doors. Read 25 →
19:
- the story book's door with `mismatch` for the cell resource, the Venus bonus cell, the scale step's rating, the tile's
  price, the played card's capsules and shipment, and a swing's rating;
- `invariant/broken/score-cell:writer-disagrees`;
- three shaped defect lines printed in every build — the start director's «went backwards», the raw template, the
  unclassified notification;
- the cursor's backstop as a ceiling wait, `wait-graph/ceiling/cursor:ready`.

**The first CI measurement of the doors** (the whole e2e suite, run 47972890760) spoke in six specs. Its findings fall
in two kinds:
- **stories truly untold** — «including this» (Olympus Conference's science, Carbon Nanosystems' graphene) never flew
  onto the card just played: cured, a card that entered the table in this very response counts from zero;
- **a check that is not the only teller** — under Business Empire, P63's +2 is told by the card reaction stage while
  the played card's rail-answer check disagreed (the prelude's price is no chip of its preview).

**The law for the rest of the slice:** a site becomes a door only where its mismatch means that NOBODY shows the unit.
Where another teller may own it, the door waits for the one-teller ledger (slice 3); the rail answer and the law's
bill went back to the worklist by name. The preview of a prelude with a negative `startingMegacredits` carries no
price chip. Adding one would make that check agree and the played card hold the +2 the reaction stage already flies:
the preview, the check and the ledger move together, in slice 3.

*The lessons of the night:*
- a cure that touches `tests/` is type-checked (`npm run build:test`) before it is pushed — a branch's whole E2E died at
  «Compile the test tree» on a `CardName` literal;
- a new once-a-page `Set` is a row of `moduleStateGuard`'s page-lifetime table — the whole `tests/console/**` before a
  landing names it, a sample of guards does not.

*The evening of 2026-12-08 — stage 8's slice 1b lands, and four tickets of the program with it:*

**Stage 8, slice 1b — nothing the player is shown is said behind a build flag.** The whole slice lands in one push
with the evening's cures: 14 commits; the branch's CI, whole E2E and Freeze gate green; the laptop's whole bottle 377
of 377.
- The guard: `buildFlagPrintGuard.spec`, a per-file ratchet with a reason on every row.
- The doors whose mismatch means NOBODY shows the unit:
  - the cell's resource, the Venus bonus cell, the scale step's rating;
  - the played card's capsules and shipment, a swing's rating;
  - the rail reward's engine reasons and an origin not painted;
  - the commit's spend born on the satellite.
- The broken invariant `score-cell:writer-disagrees`.
- Three shaped lines printed in every build.
- The cursor's backstop as a ceiling wait (and its family left the stall list with its only line).

The slice's law — **a door only where the mismatch means that NOBODY shows the unit** — was read three times by
measured runs, and four checks went back to the worklist by name. Each one's row carries other tellers' units of the
same response:
- the table's rail answer (the card reaction stage);
- the law's bill;
- the rail reward's mismatch (the reaction stage, the party, a price split);
- **the tile's price**: the whole bottle, `replayPressWhileAnswering`. The conversion that ends the turn lets MarsBot
  play in the same response — B01 Meteor Shower took the cell's plant back, «plants 8 → 0, the price promised 1».
The cell's resource and the Venus bonus cell have the same view-diff shape. No measured run has reached them with a
bot's turn; if one does, they go back by the same law.

**A door that was right found a defect of the product** — the measure is what the slice is for. CI's whole e2e
(48125110440) filed `token:rail-reward/no-destination` on Applied Science «на карту» → Birds: the animal flew nowhere.
The commit's contract says every target card of a gain stands in a composer row as `data-composer-card`; the answered
wild row drew only a glyph and a name. Now the row is the card's end.

**Cured, red first:**
- **#374 · #375** (`B-parted` around «Neptunian Power Consultants») were the batch twin's JUDGE, not the engine.
  - A «pay» posted behind a play waits: it answers a question MarsBot's inline turn raised, not one the play raised.
  - Its price is deferred, so the two tables read alike, and the twin called the pair «landed». It went on a step out
    of step with its own game.
  - The table line now carries what the engine still owes every seat (its deferred queue). Both seeds play through.
  - The tools could not see it: neither the replay nor the proof played the twin. A B class is now replayed and
    proven with the reload check on.
- **#377 · #167**: the scale swing was the one board story whose debt aged behind the player's own screen.
  - The bottle's game 229015 replays deterministically: 38 s in the player's section and workspace, then the due fell
    1.1 s into the park's drain.
  - It now waits on `boardOutOfViewForStory` like every board story, and the park gliding its scales is its telling.
  - The run's own bound counts the debt's age (`OwedStoryHandle.owedMs`). The game replayed clean.

*The lessons:*
- **the laptop is quiet during one's own row** — written down, and broken in the same day. Four bottle replays beside
  the row's own whole bottle stretched it from about an hour to more than three, and the next session's row waited
  into the evening;
- **a removed shape row takes its family's place in the stall list with it** — the server run (`tests/common/**`)
  guards the classification, and the laptop's row runs only `tests/console/**`;
- **a judge that compares tables compares what it can SEE** — a twin, a reload or a replay that leaves the deferred
  queue out calls two places one.

*The night and the day of 2026-12-09 — stage 8's slice 2 and seven tickets of the program:*

**Stage 8, slice 2 — the nets name the story, the field counts** (main `a462bbebeb`, `88fb5d4e24`):
- the book's guard (`storyBookGuard.spec`: a bad id, an id twice, a class nothing tells, a `design(` outside the
  player's setting) and the story's line in `docs/claude/diagnostics.md` § 2.4;
- **the field counts the TOLD stories too** — the minute's pulse carries what the book counted, the session's ledger
  sums it, `npm run diag -- trend` prints «told / promised» per class per release: the field's first denominator;
- a ceiling wait carries the story it stood for (`CeilingWaitSpec.story`): one incident, one record;
- a story's page is judged over the spells its due counts: a page hidden behind the player's own screen no longer
  makes an owed story's defect «planned».

**Cured, each red first, on main** (`88fb5d4e24`, `89062f14e1`):
- **#368** «Фора»'s claim under the card viewer's lifting veil — the end and the birth judged one veil two ways; one
  paint rule now (`paintsOver`), and the claim's point is judged, never assumed.
- **#379** the board's calibration folded one offset twice — a glide's wall-clock bound ended before the compositor
  moved the board; a pass no longer measures a board the page is still moving.
- **#290** two halves: the commit's answer owes its surface from the apply block and «МАРС ТЕРРАФОРМИРОВАН»'s recede
  waits for tokens; and a commit answered by the claimed path keeps its CTA locked (Frontier Labs: the re-armed A
  re-submitted the spent action and folded the composer under its own chain).
- **#360** (its windows): of the nightly monkey's nine lines four were one real window — «Выбрать» on the extras'
  type already selected — and five were the witness booking presses made in the card viewer. The class stays info
  until the next hidden pass holds it at zero; then the rise.
- **#380** the engine: a turn counted itself before its queue drained, so a production queued ahead of the turn paid
  Suitable Infrastructure under the first action's count and that action paid nothing — a reload paid it. The action's
  identity now advances in one place (`Player.takeAction`, after the drain); `OncePerAction` keys on it.
- **#369** a unit row that slept five wall-clock milliseconds against the kernel's clock — it drives the kernel's
  clock now (the ratchet 21 → 20). **#51** closed (cured in `76934a957c`).

*The lessons:*
- **a chain waits on the LOCK, never on another chain's log** — P26b overwrote tm-ui's HELD; and `git push` is not
  «git»: its pre-push hook is ESLint on the shared laptop;
- **an agent's permission to run tests is «the lock is FREE»**, never «the lock names my session»: that is the
  session's own whole-suite row, and the agents' load gave it three 2 s timeouts;
- **a door that names a story untold where the old silence hid it is a finding, not a regression of the cure** — the
  #290 replay's new rail-reward line was an older road (the re-armed CTA) the slice-1b door had just made audible.

*The night of 2026-12-10 — the stack of the program's tickets, and the hidden pass's last class:*

**Cured, each red first, on main** (`775b5d93d1`):
- **Suitable Infrastructure is «once per action YOU take»** (the owner's reading, 2026-12-09: a production raised
  inside the BOT's action is the bot's action, not the owner's): the game's action identity carries its ACTOR
  (`Game.actionTaker()`), set where an action begins and cleared at every hand-over, at the action phase's start and
  on load; the card answers only an action its owner takes. The #380 spec rows follow.
- **#381** a clone handed over to a place that did not STAND yet — the draft's inspect flight ended into a slot still
  laying out; the hand-over waits for its place to stand (`whenPlaceStands`, its own ceiling), the inspect bound
  2.6 s → 4 s. The ×60 hunt green.
- **the hidden pass, three classes** (the nightly Monkey's `perturb=hidden` on main, 48360584475): the fold's wait for
  its tokens is a node of the wait graph from its START (its ceiling judged over the frames of its own wait — a page
  behind another window flies no token); the plate's first presentation is bounded by fifteen PAINTED frames; another
  seat's landing is a MOTION (its bound judged by the page's frames).
- **the hidden pass's fourth class — `workspace-conclusion/cadence/hand/live-outcome`**: the conclusion's row «tokens
  stand on its surface» read `surface.contains(end)` off the element a lookup returned that instant — a DOM term
  inside cached facts with no reactive edge. The composer's price still flying (the page hidden), the composer moved
  out from under the hand's root, nothing was written, and the owed debt's cadence closed the hand under its own token.
  The frame a token stands in is decided AT ITS REGISTRATION now (each end's ancestry, a debt's surface's), asked of
  the frame's root selector (`frameKeepsTokens`) — it moves only with the registry. And a clear wait's ceiling names a
  lost end only while its surface still holds one.
- **#360 does NOT rise yet**: the hidden pass of the Monkey read zero, but the scheduled Autopilot on `e4d429ab83`
  (48382632700, 24 browser games) still named the contract three times — «Skip» over the draft (games 235002, 235014)
  and «Back to plan» at the Hydronetwork's end (235015). The rise lands only once a whole Autopilot pass reads zero;
  the two windows are the next landing's.
- **THE ZERO BAR tells the bottle's border from the game's word**: a class every record of which carries its browser
  evidence (`LAYOUT_BLIND`, `dims.blind`) is the blind ledger's to hold, never the bar's debt — the bottle's bar had
  read FAIL every night on three such classes alone, and so could not be read, nor made CI's verdict.

*The lessons:*
- **`git worktree add` is not light git** — a full checkout beside my own row's server suite gave it two 2 s timeouts
  (and `tests/console` a third); a new tree is made before a row or after it;
- **CI is the laptop's twin for a proof during a row**: the red proof and the unit suite of a new commit ran on CI
  (a throwaway branch on the code before the cure — `fz/red-1210` — read RED by exactly the new rows) while the laptop
  ran the row; the laptop's row then proves the whole stack once.
- **…but CI compiles before it runs**: a red proof whose test names a field the cure introduces stops at `build:test`
  on the old code (`VenusBonusCellArm.known`) — such a red is read on the laptop's runner, which runs untyped.

*The morning of 2026-12-10 — the stories the scheduled Autopilot named, and #360's two windows:*

**Cured, each red first, on main** (`1df5c6e3e2`):
- **#386 · #387** the table's answer and the price taken off the SAME card are one ledger: Soil Enrichment spends a
  microbe of Decomposers, which answers its tags — the answer's check knew the play's gains alone (+1 read against +2),
  the price's check knew nothing of the answer; both read the play's whole moves on the holder now.
- **#389** a pre-selected Venus bonus rides the commit's batch, and so does the commit's price: the cell beat's check
  carries the batch's other moves on the rail (`VenusBonusCellArm.known` — the play composer's and the action
  composer's; the colony trade's stage still arms none, its door stays honest there).
- **#360's two windows**: the draft's bar offers «Пропустить» only while a press skips something (a landed pick waiting
  for its answer, a packet passing on — «Выполняется…», A disabled); the Hydronetwork's browse offers «К плану» only
  while a stage lies ahead.
- **#388, the first half**: a token the engine could not give birth to says WHY — each skipped end's verdict in the
  untold line. Its first reading named the cause at once: the rally's count chip `off-screen` at 1280×720 — the band's
  line yields the very subject of its beat. The layout is #371's (the band's ladder keeps the count); #388 closes on a
  green repeat of game 235019 after it.

*The lesson:* **a line that names no cause is read by guessing** — #388 stood a night on three theories (a crossfade,
the hosted Parliament's frame, the band's opacity); the verdict the engine already held, printed, ended it in one walk.

*The owner's game of 2026-12-11, three records of one minute (#401 · #402 · #403):* a trade on Venus with a settlement of
the trader's own there. ① The rating's due ran on the wall while the player read the drawn card, and fell 0.9 s into the
marker's glide. #377 had cured that for the swing alone, so the wait of all five tellers is ONE now
(`console/boardStoryStage.ts`, guard `boardStoryStageGuard.spec`). ② The pre-selected bonus waits PARKED on the server
behind the settlement's discard, and the client read the commit's response as the one that paid it: the view names whose
answers wait (`preselectParkedRoles`). The trade is a replay of the bottle (`replayVenusTradeBonus`), red on either half.

*The night of 2026-12-12 — «shown X, paid Y» is found by our passes, and the states no pass had walked:*

**The owner's word (2026-12-11):** a wrong number on the screen — a reward page that reads «× 0», a forecast that misses
the wild tags — is the program's to find, never a game of theirs. The engine fuzz holds four promises to the event
stream now, in every game of the night:
- **P-shown** — a seat's reward page, read while the sitting pays the seats in turn;
- **P-chip** — every number the composer prints before a play or an action;
- **P-reaction** — every answer of the table the composer names, or does not name;
- **P-cell** — the dossier of the cell a tile goes to, for every seat.

Each has a control (a planted lie is named), and the night is red when hardly anything was compared. The first runs
named dozens of classes. Most were the product's, cured by kind and never by card: ratings the funnel refuses, second
answers, another seat's ocean, a copied prelude, the cards a play draws. The rest were conventions of the record, taught
to the judge. Two were RULES: a city tier was paid as a new city by Mining Guild and the surveys, and MarsBot's Philares
laid its greenery in the middle of a human's placement and took the planet's last oxygen step.

**#360 rises to the defect tier at zero.** A whole Autopilot pass on the couch's layout (48886507218), a nightly monkey
of 638 walks (48857944933) and the whole e2e suite (48918400277) name no «offered A taken for nothing». The next window of
the class reddens every gate.

**Stage 6, the coverage ledger read by its union.** A window of four whole passes leaves ten keys that NO world walked and
nobody declared — the number to close, not the per-world counts, which move with chance. Three tables stand one step
before five of them, and each opened them in the bottle: `scenario-career`, `scenario-amazonis`, `scenario-preludes`.
The creator's screen is declared. Left:
- `step:colony-look-handed-back` — a look at the colonies lent to a rival's trade (walked since);
- `surface:virtual-keyboard` — the report of a problem, typed inside a game (declared 2026-12-13: a retry's scope);
- two moves of the claim: `live → released`, `live/stage: presenting → presentingOwed`.

*The lessons:*
- **a table that stands before a state proves nothing until a game opens it**: the first game of `scenario-career` pressed A
  forty times on a sheet it could not lay out, and the card the table was made for was never played (both pilots have
  the hand now);
- **a new judge is run on a runner before it lands**: the night's job never made the metadata the judge of the reward pages
  imports, and the whole night would have been red at its first line;
- **a retry that asks the same question is no retry**: three attempts to install the browser stood on one foreign apt list.

*The night of 2026-12-13 — the tier rises, and a table made for coverage finds a freeze:*

**«Shown X, paid Y» is a defect.** Raised on a branch, the tier named five places the whole E2E had walked past in silence
(the Venusian census, Development Craze, Arwind, the reprocessing plant, the ecological experiment). Each is cured and pinned
by a replay, and the whole E2E names none (49077889623). Four audits stand beside it: what the play sheet, an action's set-up,
a standard project and a trade SAY is what moves on the rail, for every card of the scope — four cards took production and did
not say so (#414).

**#419 — a question with no way to answer it**, met three times in two games of `scenario-career`, the table laid the day
before for its coverage. The enactment page is booked as played BEFORE its first beat, the winner's question opened on the
last beat's word, and a collapse of the sitting cut that word off for good. The question opens on the state now.
- *No witness had said it:* the Parliament painted, so every one of them agreed. `heldByNobody.ts` is the law they lacked: a
  held question has a mover. Ten looks with no claim, no beat and nothing on the wire are `question:held-by-nobody`, a defect.
- *The class was swept:* forty-four sittings collapsed again and again in the bottle, none stranded, no false word.

**A cure landed with a regression of its own.** «A question over a covered board lets the rail's rows go in 2.5 s» read the
server's ask alone. Palladin's step to 0 °C asks an ocean while «Действия карт» still covers the board: the rating was let
go, the scales' drain had nobody left to wait for, and the grid lit over a gliding marker. A question is asked once it STANDS
before the player (`questionStands`), and a drain asks the markers themselves.

**Stage 6 by the union of the worlds:** eight keys at the night's start. `surface:virtual-keyboard` was no gap — its scope is
the retry of its own mount, and the pilots' road to the keyboard is held by a replay now. Five are opened by two tables in a
real browser. Left: two rare moves of the claim, `live/host: bound → orphaned` and `live/stage: presenting → presentingOwed`.

*The lessons:*
- **a page booked as played before it plays owes its last word to nobody**: whatever waits for that word waits for a beat that
  may be cut — open on the state the beat leads to;
- **«the server asked» is not «the player is asked»**: one function says who serves a question and what holds it;
- **a green run proves no order that stands on seconds**: the regression's own test stood on the edge of the 2.5 s. It was green
  on CI for the branch and for main, red three of three on CI beside another batch, and red six of six on the box;
- **a gate's window is of one world**: four one-game runs of another world took the places of four whole nights, and a clean
  repeat read as a fall of coverage.

**The same day's engine fuzz: eight classes of 7 971 games (#422–#429), four of them read here.** Three were prices that met
nothing, one was the judge's own blindness:
- *A card's price stood behind the hazard's* (#425). Immigrant City, Noctis City, Urbanized Area and Frontier Town take a step of
  energy production once their city is down, and that step was queued BEHIND «choose what to lose» of a hazard beside the
  cell. The seat gave the hazard its last energy, and the card took nothing. The price is part of the placement now
  (`PlaceCityTile.productionPrice`): taken first, counted as owed, and a cell whose hazards the rest cannot pay is not
  offered (`CanAffordOptions.productionOwed` — a card that DECLARES its production is judged by what it leaves, too).
- *A covered cove paid for a city* (#429): a print under a hazard gives nothing, and the energy rule read the print.
- *A payment asked after the press* (#426): `docs/claude/action-prompt-audit.md` § 5, check 6.
- *The government's act has a root of its own* (#427): Aphrodite paid what was foretold, one chain further than the judge looked.

The lesson is the third one's: **a guard that skips what it cannot set up must say what it skipped.** «The list is empty» was
true of the cards it had walked.
Its two sisters were asked the same question the same evening. The truth of an action's set-up had skipped twenty branches of
fourteen cards; the replay of a play's answers had skipped 221 cards of 616, stopped by their printed requirement, and every
branch but the first. Both walk all of it now (895 replays instead of 519) and name what they cannot; neither found a defect.
Two more followed: the sweep of the replacing law (three actions and two plays nobody judged) and «a card offered always has a
branch» (every card its bare table let not act). Both are whole now, and clean.

**#421 — a walk of the Career set down early paid its last step alone** (the Freeze gate's seed of the day, Red Lawyers: ⑥ a
rating, ⑦ a card). Where the marker has nowhere to glide, outlives its ceiling or is displaced by a rival's, the tier sets it
down on the last step and calls its owner, and the owner gives the LAST step's reward. The rating of ⑥ stood held on the
rail while the card of ⑦ was shown and taken, until the play left the screen. The end of the phrase pays what it crossed
now (`AgendaWalkHandle.land`), and a step that cannot be measured lets go of its own hold, not of everybody's.
- *The hold had been hiding a second defect:* the arbiter called ten seconds of reading that card a stall and expired the
  reveal's claims. A look the player opened has been the player's time since November; a drawn card that offers its take is
  now, too (`drawnRevealOffersTake` — the reveal's own word, which the plates already asked).
  *It needed no early end of the walk:* on the Steam Machine the same card, played plainly and read for sixteen seconds on the
  build before the cure, brought two `stall (unserved)` lines, seven rungs of the ladder, and the Parliament taken down
  under the card («Добор карт» became «Карты» in the crumb). On the cured build — nothing. A player who reads would have met it.
- *The witness of #419 said one false word on its first gate:* a sitting's draw announced, its plate up, the player in their
  hand. A hold that names its mover is nobody's fault; `sitting` is the one name that names none (`holdHasAMover`).
- **The lesson: what a leaked hold covers is judged only once it is gone** — after a cure that lets a hold go, walk the same
  road again and stand on it for the arbiter's whole grace.

*The day of 2026-12-25 — the queue of the pilots, read from their own records:*

Twenty-odd tickets of the monkey, the autopilot and the freeze gate had waited since 2026-12-14, most with a verdict that named a
suspect and no artifact read. Read with the walks in hand they were nine causes, and in five of them the suspect was innocent.

- **#399, #468–#475 — a finished screen is left, never set aside.** The solo opening asks which colony tile leaves; the player sets
  it aside, answers in «Колонии» opened from the wheel, and B parked the finished Colonies OVER the opening. Twelve presses, and
  only a reload brought the start back. The other road of the same root: Pluto's last discard answered, the answer lost on the
  wire, the discard's hand standing over the next generation's purchase. The park keeps the root of a phase that lasts; a
  finished screen is left by B and by its own end; a phase's own question is nobody's continuation.
- **#89, #433, #434 — one age of a hold for every judge.** The watchdog counted a hold by the time the page painted, the arbiter by
  the wall: a rally told at a frame a second was a working scene to one and a stall to the other, whose ladder took it down.
- **#153, #154 — the pad and the bar ask one question about the play composer.** The bar had let go of it, the pad had not.
- **#443, #209 — a wait for the player is no clock's, and a wait behind a beat is the beat's.** A turn's review read for half a
  minute was «overdue»; a rival's tile behind the Hydronetwork's result was a «dead end». The suspects named in the tickets (the
  award's ceremony, a wedge) had nothing to do with either.
- **#464, #465 — Cyberia Systems.** The second pick kept a card the player had since moved into the first slot, and the batch sent one
  card twice. Beside it stood a second defect nobody had met: the preview read both lists before either copy, so a pair that
  needs the first box to bring the energy was never offered.
- **#481 — a law's composed play outlived the game's state.** A card played through Live Experiments in generation 7 stood in the
  law's slot again in generation 11 with «Confirm» lit; the seat paid the law's price for a card long on the table.
- **#395 — a view is a view, whichever road it came by.** The books that read questions heard of the answers alone; a menu that came
  by a WebSocket frame passed them by.
- **#387, #414 — two answers on one counter are read together, and a merge's fee over a paid answer is no untold story.**
- **#435, #439 — whose time a wait was.** A flight awaited as a bare promise had no name the kernel could excuse on a hidden page
  (`settledWaitFamily.spec` holds every bound that speaks); a token whose cell the player covered says so.

- **The coverage gate measured the deal, not the code.** Thirteen nights of one commit read the browser's window of four passes at
  11 … 31 against a ceiling of 14, so a clean wide pass was red by luck. The ledger remembers what was ever walked now
  (`autopilotRecord.json`, read off the 79 passes CI still held), and a key the passes used to walk and stopped walking is named by
  itself. What is left is a finite list: 12 keys in the bottle, 2 in the browser, 4 by a player. Seven rows a world had declared unwalkable were
  on the record as walked, and fell: «a claim reaches `released` only by its watchdog» had been untrue since #204, where a
  finished claim ends with its host.

- **Four more, found by replaying the games by their numbers** (the second half of the day; not one of them was a net's fault):
  - **The start knew its own tail everywhere but in its answer** (#119, bottle game 268002). Head Start's gain keeps the scene for
    a beat after the last prelude. The director and the strand's judge each knew it by a term of their own, the scene went
    on answering `none`, and the foreground watchdog expired every claim of the screen. The scene says it once now
    (`StartServingSignals.ownStory`), and the two terms are gone.
  - **A payment the page offers and the server refuses** (#484, player game 278005): Stratospheric Birds takes a floater off a card,
    and Dirigibles' floaters pay for it. Five presses of a lit verb, five refusals. Scientific Breakthrough beside
    Supercomputer was worse: the payment was taken, and the card did nothing. One declaration on the card
    (`takesOffACard`) serves the gate, the offer and the refusal; the spec finds the cards that must carry it by itself.
  - **A card hidden with nobody owing it** (#149, player game 278005): a scale's bonus card, covered by a screen the player opened
    before it was shown, was parked with no debt in the ledger, and the safety's «released» was not true of the card
    either. The debt is derived from the parking, and what the safety lets go it lets go by name.
  - **An answer behind the merge's fee** (#414, player game 279005): the server takes the fee, asks its next question, and only then
    pays what the merged corporation's own tag wakes. The fee hid that nothing of it had been paid yet; the rest is a debt
    now, judged when it is paid.
- **A refusal of the rules is a defect of the page, and the page says so itself** (`transport/answer-refused`). The five refusals of
  #484 were seen by the player's zero bar alone: the game showed an alert, its journal held nothing, and the walk was filed
  clean. A refusal with a name (the question moved on, another run, a question with no answer) is a recovery of its own;
  one with none means that the screen offered an answer that was never possible. It is a defect by the server's own words
  now, for the pilots, the gates and the field alike.
- **THE STATE SPACE, OVER THE THREE WORLDS TOGETHER** (79 passes, `autopilotRecord.json`): of the kernel's 369 keys 326 are walked by
  some world and the other 43 are declared with a reason: test switches, pages that are no game, pointer-only layers, the
  failure paths of a watchdog. All 20 input types are answered on the screen, and 671 of the 672 cards of the scope are
  played by a pilot's own hands on the record. What each world alone still lacks (12 · 2 · 4) another one has walked, but for
  `submit presenting → staged`, which only the bottle has.
- **A replay under the same number may walk another way.** Game 271021 was clean because the pilot merged Aphrodite, not Viron.
  A clean replay is a proof only where the walk met the moment again: the cards played and the presses are read before
  the word «cured».
- **The lesson: a ticket's «suspected cause» is a guess until the walk is read.** The verdicts were written without the artifacts, and
  five of nine pointed at the wrong module. The first hour goes to the record.
- **…and a line that names itself alone costs a whole game to reread.** Four lines say what stood now: a dead end behind a beat, the
  board's park, a foreground lease, a rail mismatch.

*2026-12-25, the third part of the day — two worklists read to their end:*

- **Stage 8 — the last tellers that spoke to the developer alone.** Eleven print sites behind the build flag were left of
  slice 1b, and the loudest teller of the game was among them: «a card answers» (`cardReactionDirector`) said «not shown as
  recorded» in the development build only. Six modules speak to the book now, each class ended once and in every build:
  `token:card-reaction` · `card:reactor-rise` · `token:vp-share` (a point of the score held for its token) ·
  `token:ruling-rating` · `token:ruling-table-answer` · `card:colony-cover` · `scale:colony-track-glide` ·
  `scale:colony-track-wave` · `token:colony-trade-answer` · `scene:colony-trade`; and `token:rail-reward` for a reward LET GO
  before its flight — fifteen owners, one closed vocabulary (`RAIL_RELEASES`: the word says the book's reason and who says it:
  the story, a net with a line of its own, or nobody, for a screen that left). Read on the way: a rating whose party's seal
  could not be measured simply ticked, in silence, in every build; the trade's sixty-second ceiling ended the scene with no
  word at all. *The book learned one thing:* a teller taken down inside the session's pass says its own true words
  («aborted»), and it is the player who left — `cut left`, in silence, for a story and for a door alike.
  The trade's glide not shown when the queue is parked on another seat (`TRADE_PARKED_NET_MS`): the server puts every foreign bonus
  behind the reset, and no whole game has come this way — one that does says it (the same story, by its ceiling).
- **Stage 3 — the flag latches: 152 rows «not yet read», read one by one.** For each: every road from the raise (a throw, a
  silence, an early return, an unmount, a newer call), and who waits on the flag. 143 are lowered on every road, and the row
  says by what. Nine were latches, in seven places: two holds of the transport (an answer that threw between a conversion's or
  a cleanup's gate and its commit left the board's binder unmounted — the refusal's pass named fourteen holds of nineteen by
  hand; every hold falls with its submit now) · the creator's two requests and the lobby's local one (a server that takes the
  request and never answers: no press was taken, B included) · the board's drain (the field's own case, #187 / #189: a step that
  throws had no next) · the final screen's «Game overview» after a replay pressed inside its commit beat · the tender deck after
  a refusal that landed while the cards still flew · the reactions' «waiting on another» standing through the wait behind it.
  Three stand on reading alone (the tender deck, the reactions' word, a cancelled unfold of the Parliament's stage); the rest
  have a row that is red on the old code. The guard refuses a row nobody read.
- **Stage 9 — the frame's protocol is prescriptive.** A phase moved where `FRAME_PROTOCOL` has no row was `info` since
  stage 4. The records of the last sixteen passes at hand (whole games in the three worlds, walks) hold not one such move, so one
  that comes is a flow going the wrong way: a defect of the class `workspace/off-protocol/<kind>/<from>/<to>`
  (`frameProtocolDefect.spec`). *Open of stage 9:* the judge per QUESTION (a lit verb that does not answer), the cursor's and the
  contract's rows.
- **Stage 8 — no flight of tokens without its teller.** The build-flag list held the lines that SPEAK; the silence was bigger.
  The transfer engine never fails: a token with nowhere to be born or to land is «degraded honestly», its counter ticks, and only a
  caller that hands an `onDegrade` in hears of it. Of the 53 calls in the tree 41 handed none. A flight is a story now:
  `runToldTransfers(CLASS, subject, run)` (`resourceTransfer/toldTransfers.ts`), the class beside its teller; the engine is called
  raw by the bridge and by four tellers whose story stands from the seed (`toldFlightGuard.spec`, a new raw call is red by its
  line). A host that finds nothing to be born on before it asks the engine says the same by `flightNotBegun`. The story is the
  FLIGHT's: a cut of its host kills no token in the air (`cardReactionRunLaw` refused the first form of it), and a token that waits
  for its surface to leave ends its unit at its own touchdown, after its run.
  *What it will say is not known yet:* the bottle has no layout, so the browser's first passes over it are the first reading.
- **A play's price, five times.** Project Inspection through a law read «expected −6, applied −7» and showed no price at all: the
  copied action's own cost is in the same answer, and the play's promises did not know it (the Hydronetwork's did —
  `repeatedActionMoves` serves both now). Of the five prices a play ships before it lifts, four kept «mismatch», «no row»,
  «degraded» in a probe's word alone; `token:law-bill` · `token:played-price` · `token:played-target-spend` ·
  `token:played-shipment` say them.
- **THE FIRST E2E OVER THE NEW TELLERS** (run 51758367903, all twelve shards): eleven reds, four causes, every one a story and
  nothing else — what the player had not been shown, and nobody had said.
  1. *The marker of a traded colony* (`scale:colony-track-glide`, five tests, each on every attempt). Forward (the Unity action):
     the card that receives the reward took the working area at the press, and the marker walked under it — the track is the
     marker's until the step is over (`cardlandWaits`), and a payout takes the area only when what pays it is over
     (`colonyPayoutPending`, `colonyTrackAdvancing` from the CLAIM that owes the step). Home (the delegates' vote): the stage was
     receded under the vote whose answer commits the reset — a receded stage is a busy one (`stageBusy`). The replay found a third
     by itself: the trade's 60 s ceiling counted the player's reading of the vote (`playersPartStands`).
     `replayColonyMarkerSeen.bottle`; the walk is a promise now, opened at its cue and told at its landing.
  2. *Development Craze* — by design: the law makes the CELL pay again and prints no steel; `repeatsTheHost`.
  3. *Eden Alliance* — a sitting that came by the poll: `App.update` took the reactions under «another seat's root», and the
     political phase's root is nobody's. The Greens paid with a number that changed. `replayWorldAnswerByThePoll.bottle`.
  4. *Medical Institute* — two holes. The pick its effect asks is paid on stage before the commit, and the record of the same effect
     came with it: the chain rose the card again to fly the same microbe (`seedPromptReceiveTold` — one unit, one teller). And the
     chain plays beside a decision after six seconds: Research's two drawn cards covered the holder and its satellite, the tokens
     had nowhere to land. Such units wait for the place itself (`waitPlaceToLand` — a wait counted from the take
     ended before the workspace had let the board back; `replayReactionWaitsItsPlace.bottle`).
- **THE SECOND E2E, over every flight** (run 51787701317): the four above cured in the browser but for one, and eight more causes.
  *The engine*: a token that waits for the surface over its row landed without a word (`flyDetached` never said `onTouchdown`) — its
  story stood open for good. *The walk of two ratings* (Green Allegiance): the Greens' answers of one walk are ONE merged record, and
  the first leg's flight took it whole — a leg takes its share now (`owes`, `splitReactionShare`). *An event paid off the standing
  card* (Special Permit): the holders' tokens flew before their cards had risen, to nowhere — they go with their reactors. *Titan's
  second card*: the owner's bonus was born on a berth the first card covered — the number in the result rail bears it too. *A trade
  answered to a prompt* (Enceladus inside the Hydronetwork): nobody named the card that received — the two views do, and the stage
  presents it (`nameTheTarget`). *The player's own look* over a sitting's payout: planned, by the book's own proof (the default stage of
  a told flight). *Colonization Funding*: the spec took the Greens' new chip for the law's. Open: Spire's own science, once in three —
  its face left the start's seat at the birth.
- **A scene that threw was silent in every one of our runs.** Mocha started from a script swallows an unhandled rejection (only its
  own CLI listens), and jsdom never fires the page's `unhandledrejection`: a payout whose first line threw left its own replay
  green. The runner fails on an error nobody awaited and names its test (the suite of 11 549 held none); the bottle hands the
  page's to the page (`listenForPageErrors`, the product's own road), so a walk of the autopilot files it as an error.
- **The ci-fix lane had been half dead since 2026-11-17** — `docs/claude/ci-findings.md` § 3b; a workflow GitHub refuses to
  start is filed by `CI findings` now, whichever it is.
- **THE THIRD E2E** (run 51801609169, the same stories): four reds and a flake, four causes.
  1. *The scales' cursors in the corner* (`console-effect-decision` — a rating token with nowhere to be born). A page that opens on
     a question asked from the hand mounts the board hidden; the cursor measured its path off boxes that were not there, every
     digit at one point, and the rings of all four scales stood under the top bar for the rest of the game. The observer meant to
     heal it watched a box of size zero, whose size never changes. The path is the dial's own geometry now (`ArcScale` hands it),
     nothing is measured; and every E2E test ends by asking that each ring stands on the digit it reads (`strayCursorGuard`).
  2. *Titan's second card, Miranda's animal*: the card that receives steps forward by a CSS pose, the wave left by a clock beside it.
     On a slow frame the card was still in the shade. A token sets out once its place is SEEN (`placeSeen.ts`; the trade, the build).
  3. *A look over a sitting's payout* (`console-step-zone-awaited`): the telling was said to begin at the call, so the book could
     never prove the player's own screen; it begins as the tokens leave.
  4. *The rating of the step that finishes Mars* (`console-amazonis-planitia`, every attempt): the ceremony takes the interface away and
     tells the last step on its own stage, so the token flew to a cell at zero ink. The three members of a scale step's story wait
     for the rail to come back (`terraformedInterfaceAway`); the ceremony waits for none of them.
- **THE BOOK AGES A PROMISE ONLY WHILE IT IS OWED** (the Freeze gate's seed fz1, `eden-alliance-enact-remote`: `story/never-ended/
  token:ruling-rating`). The player left the sitting's plate closed and read other things for a minute: the book held the proof that
  the stage was theirs, and named the promise abandoned all the same. The bound counts the painted time less the looks the stage was
  the player's or another's turn (`owedMs`); a story that has waited for the player all its life is said so (`aside`), and a harness
  neither waits for it nor calls it «left open». The rating's own turn is the enactment's tail, and it says it. And 135 milestone prices
  of the same gate were the bottle's blindness booked as seen: a wait for a PRINTED place is a measured one.
- **THE NIGHT'S AUTOPILOT** (run 51784819045), four tickets. #490 · #491: the Venus bonus is asked over the very marker its rating
  leaves from — the board is in view, so the law of an asked player did not see the cover, and the rail stood one short for 32 s: the
  board's wait looks at its own end (`endCovered`). #387: Decomposers under EcoTec — one microbe by its tag, one by the player's
  answer, and the capsule's check knew only the first (`answeredCardGains`). #149: the wait graph took the drain's pre-check for the
  park's debt, and named a card the player was reading overdue (`boardBeatParkHolds`; the bottle's game 298016 repeated it).
- **THE FIRST WIDE PASS OVER THE LANDED DAY** (CI's autopilot 51839136792, main 138d8e9e6f: 24 games in the bottle, the browser and the pad)
  named a regression of the day itself, and three stories.
  1. *A reaction that waits for its place held the next question* (the bottle's game 300018, ten seconds of a dead screen;
     `card-reaction:place-to-land` to its ceiling in three games). The place stood under an action's workspace, the workspace leaves
     once its next question is answered, the question's plate rises only over a page with no animation standing — and the chain
     kept its hold up while nothing of it played. It holds nobody now (`cardReactionState.waitsForPlace`); its own count pauses over
     the player's time instead of beginning again; a place that never came is said by the token alone.
  2. *A renewal's token that had nowhere to rise* threw before it had a name (`sittingDirector.launchCardEffectToken`, a `const` read
     inside its own call) and took the rest of the beat with it — under reduced motion every time. Heard for the first time: the page's
     errors have had a listener since that morning.
  3. *Ares pays the owner of a tile for a neighbour's* (Lava Flows, Metallic Asteroid, Mining Area: 1 M€ no card prints): the token is
     born off the face of the card that pays (`bornOfTheReactor`).
  4. *A sitting folded for the board and taken back inside its own leave* (the browser's game 300012, a page three times slower; #498 ·
     #499 · #500): the section is one instance through its leave, so nothing mounted and nothing published again, while the frame had
     come back with its zone taken off. The hosted hand had nowhere to stand: the sitting on screen, not a verb on the bar, B dead
     until a reload. Such a host publishes its zone per STAND of its frame (`workspaceFrameStand`; the colonies had the same hole);
     the latches are read off the shell by `latchedHostZoneGuard`. `replaySittingBackInsideItsLeave.bottle`, red at 60 ms before.
     *And why nobody said it:* the judge of a bar that offers nothing excused a bar with NOTHING on it. An empty bar that stands
     over a workspace is judged now; without the cure the arbiter names the screen and its ladder brings the sitting back.
  5. *Three tokens nobody saw, each within a moment of the player's own press* (#501 · #503 · #504). None is a hole of the game, and each has
     its own true word now. A card viewer closed by every book still painted over the rail as Colony Trade Hub's M€ left: a told
     flight waits for a look that is LIFTING (at most `VEIL_LIFT_MS`; one that stays is the player's own screen). A sitting folded
     under its payout: the numbers tick, and the story is the player's cut (`FlightStage.takenDown` → `collapse`). A rival's tile beside the
     viewer's city, its cell already let go: the point is born on the city that earned it, and a board covered between the
     landing and the flight is the player's time. `toldTransfers.spec`. (Read off the walks' own presses, not replayed: the three
     games run again in the browser on this head.)
  *And a line that stops at a name:* «held by `table-answer`» said nothing of what the chain waits for; it says its phase, its wait and
  its cards now (`cardReactionWords`). The untold token names what hid its place (`waveUnits`).
- **Stage 9 — the screen can be answered: three open rows have a judge.**
  1. *Every button the bar offers* (`inputEcho.openOfferedPress`): contract 2 judged a lit A alone. A lit X, Y, trigger or stick
     pressed and taken three times on one question with nothing moved is the same broken promise, and the same defect
     (`invariant/unanswered-intent/<button>-<verb>:<prompt>`). Judged from the press to its RELEASE — a tap and a hold part
     there. Never B (its own judge) nor the bumpers (a ring's wall). 160 walks of the bottle: not one word.
  2. *The cursor* (`supervisor/cursorWitness.ts`): one that stood on this very screen is gone, or none of it can be seen — no box,
     faded, off the screen, clipped by its scroller. Judged against the screen's own past, never a table of surfaces that should
     have one. A shadow (`cursor/lost`): 80 walks silent, and a planted loss is named once (`consoleBottle` 15b).
  3. *The carried object* (`setWorkspaceFrameSubject`): dropped or replaced past the commit, it is counted (`workspace/subject-moved`,
     a shadow). 81 walks and one whole game: not one.
  4. *The flow's one line* (`supervisor/crumbWitness.ts`): what is PAINTED of the crumb, against that flow's own past — gone, doubled, the
     workspace renamed, the object off it past the commit. A shadow; 58 walks silent, `consoleBottle` 15b plants the loss.
  5. *Where a finished flow lands* (`supervisor/landingWitness.ts`): a workspace seen past its commit stands on its own list again, the turn
     free and nothing owed. A shadow; 42 guided walks silent.
  6. *One stage, one instance* (`supervisor/twinWitness.ts`): a kind that stands once in the stack is painted twice. A shadow.
  *A shadow is counted, never printed* (`supervisor/shadowBook.ts`). The three first stood as `info` lines of the console, and that was a
  fault of the measure: a line of ANY tier fails the zero bar of the whole games, and a player's journal is no place for a
  measurement. The book is open on a pilot's page alone (`__conCoverage().shadows`), `monkey-report` prints its sum beside the lies of the
  instruments over a whole game (`truth/<instrument>` — `displayTruth.ts`, armed in the browser's autopilot), and no bar reads it.
  *The cursor's shadow, first read in a browser* (E2E 51850346525, seven shards, 1 090 records): `gone` not once; `unseen` some 550 times over
  screens the specs were driving, «clipped» and «faded» — a reading to be mistrusted before the screens are. Two of its rules were wrong by
  construction (a static ancestor does not clip a fixed or absolute element, nor does the page's body), and the line did not say WHO hides
  the cursor: it does now. *The second browser pass* (E2E 51863935138, nine shards, 1 383 records): some forty words where there were 550, and
  each with its cause — the hand's album draws its cursor on `--selected` (`cursorClassGuard` reads the classes off the sheets now), a tile
  hidden by its own surface while its twin stands as the hero, a workspace receding for a look at the board, a pick standing OVER its
  composer with a line of its own. The witnesses know all four. *The carried object*: every word but the sitting's was a step that
  names its own object (a corporation after another, a stage of a traversal) — by design, to be told apart before a tier.
  *The instruments against the server's view* are read over whole games and walks now, not only on the census's screens: the reader of
  `displayTruth.ts` stands in the browser's autopilot and in the bottle (`bottleTruth.ts`: text needs no layout). First two games: the
  rail read some 2 400 times a row with no word; one money row stood at 132 over a view of 123 for 12 s (game 300004), at a PASS by every sign: the bot's run is
  presented turn by turn (`marsBotStagedCommits`) and the view is applied with its last — the reader learns that window.
  *The shadows' tier (2026-12-26).* The line, the landing and the twin are laws of the screen: `[invariant] flow-line · flow-landing · stage-twice`, a
  defect, on every page. Measured before: about 23 000 looks at rest of the line and of the stage and some 400 past a commit (four freeze gates, a
  whole E2E, eleven whole games), and every word they said was the finale's, which is a ceremony (`CEREMONIES`). *The cursor and the hidden
  card followed the same evening* (`cursor-lost` · `card-hidden`), read over the E2E 51986358220: 9 156 and 10 783 looks at rest, two words and
  none. Both words were of a panel still fading in on a starved page, and what is being moved now has the time of the longest motion. The
  carried object's name was no law: 166 words of one E2E, all of flows that change hands by design; the painted line judges it.
- **A flight proves its own starvation** (CI's E2E 51873630526 — the second pass of the nine, red on ONE record of 1 956 green tests: `token:law-bill`
  of `console-board-of-directors` F at 4K, one frame of 595 ms in a wave of 2.3 s). The safety carried the second token to its end, as designed,
  and the story's watch read the page a hair over its share. The flight knows it exactly: more wall time since it left than the whole of
  its arc, and the arc not done (`TransferFlightReport.behindTheWall`). A token that was late to LEAVE has no such proof and stays a defect
  (`transferBehindTheWall.spec`); a token the page could not fly never speaks for one lost otherwise.
- **What the questions' gallery and the third pass named (2026-12-26).**
  1. *Two prices in one answer* (gallery 51883031974, question 127): Huge Asteroid played through the directors' verdict charged 12 M€ and its own
     printed 5, the bill's check knew the first alone — «expected −12, applied −17» — and neither price flew. The mid-game pick reads the
     price off the card (`preludePrintedPrice`; the server's preview does not say it), flies it after the verdict's, and each is a known move of
     the other's check. `replayVerdictOwnPrice.bottle`, red with the gallery's very words before.
  2. *A page reloaded on the verdict* (question 309) has the question and no workspace round it: the price goes into the card it pays for.
  3. *An interface that is coming back* (CI's E2E 51885217601, one record of 1 956 green tests — `token:scale-step-rating` of
     `console-amazonis-planitia`): the terraformed scene's flag falls by its beat, the rail's fade starts when the page paints. A home that stands
     and is only faded is waited for a moment (`toldTransfers` · `fading`), as a lifting look is.
- **What twelve fresh games named (2026-12-26, Autopilot 51904951597, `where=all`, on 29ef267678: 30 readings of 12 games, 22 without a defect).**
  1. *A gain with an amount and no resource* (game 305000, browser and player): Air-Scrapping Expedition's preview said «+3» and not of
     what, so the play promised its floaters to no card and they ticked unseen. Five cards of the scope did so. `selectCardStep` names
     the resource by itself — one kind as the step's own, several as the marker's map; `gainingPickNamesItsResource.spec.ts` asks every
     play and every action (red: the five by name). `resourceTransferModel.spec` had held the reading on a model carrying a
     `resourceType` the server never sends.
  2. *Stage 7 pays a card nobody sees* (game 305003): a copied «add 1 microbe to this card» had no face on the network to land on. The
     stop presents the card its closing wave pays, as stage 9 does (`presentReceiver`, `hydroMarkerState.receiving`). Behind it a worse
     one, silent on every instrument: `-1` is the number of an UNAVAILABLE branch as well as of the only one that can be played, and
     the first in order answered — the repeat was named «remove 2 microbes, raise oxygen», and nothing was promised at all
     (`previewBranchByIndex`). Both in `replayGainLandsOnItsCard.bottle.ts`, red without the cures.
  3. *A place the host names itself* (games 305011, 305004): the wait for an interface that is coming back, or for a look that lifts, knew
     the player's rail alone; a rival's chip in the strip was asked once (`transferHomeState`). The wire's alert is waited for as a look.
  4. *An offer that moves nothing* (games 305002, 305003, six times): RT «Farthest stage» with the cursor on it.
  5. *A sitting that has paid before a door nobody opens* (display truth, the seven `held/…` lies of three games in the bottle; two of the
     three replayed, the sitting owed and unopened in both): the rows waited for the walk for as long as the player looked at the board, the wheel, the played cards. Ten quiet seconds, then the rail tells the truth.
  6. *The bottle's reader* took a reactor's warm face, unpainted by a style sheet the bottle has not, for a shown one.
  7. *A verb lit under a scene that owns the pad* (game 305011, «Select» on the colonies' grid pressed three times): «Mars terraformed» had
     risen over the grid, and the bar kept the grid's verbs as the interface came back. It says the beat, as in the other scenes
     (`commandBarController`, held by `barBeatStatusGuard` and `replayTerraformedUnderRise.bottle`).
  8. *A band of a card lifted as the card* (the questions' gallery 51883031974, question 74): on the start shelf Recyclon's title strip, under
     the corporation a Merger had just brought, was taken for a place, and the card moved to the top slot in that very moment. A band is no
     face (`onlyABandShows`). The question was stood in the bottle off the atlas itself: `bottleServer().bootQuestion(seed, step)`.
  9. *A card that stays invisible after a lost answer* (games 305010 and 305004 — the shadow «a cursor on a card that is not painted», three
     times, the first of the witnesses' words to prove true). The flying copy stands over the picked card and the card is hidden on its
     element; the answer's render takes it away, and a press that did not land has none. In the draft the round came back by a six-second
     safety with the card still missing, in the purchase it never came back. A hidden source is its press's now (`cardFlight/hiddenSources.ts`
     — a ticket taken in the turn of the press; the transport's pass for an unlanded press gives the cards back), for every exit there is,
     and the draft's pick is taken back at once. The REJECTED cards of the same answer go by a mark too, and were as lost: at the start two
     preludes of three left the question that still offered them. `replayUnlandedPickGivesTheCardBack.bottle`: five scenes, all red before.
  *The hole has a judge of its own* (`hiddenCardWitness.ts`): the cursor named it only because it stood on one of the missing cards. At rest, a
  card's place still hidden for a flight or still marked as thrown away is said, a shadow for now; alone, over the old exits, it names all
  five scenes. Trying it showed the others half blind in the bottle's synthetic layout: the board gliding UNDER the workspace counted as
  unrest, one look in ten seconds. A covered board is no unrest of the screen over it (`stillOverTheBoard`).
  *Stage 9, measured:* over the thirty readings the crumb, the landing and the twin said nothing at all, the cursor three words, all true.
  Whether they had LOOKED was not told: each judge counts its looks at rest now (`looked/<judge>` among the shadows); after a pass that
  shows them the three silent ones become lines. The subject's word (300 times, nearly all of them the sitting's) is no law yet.
  *Two that were the readers' own:* `promise/stock/plants` of 305002 was the desk's popover over the cell under the cursor, which the console's
  style sheet never paints and the bottle has no sheet to know (`bottleTruth.ts`); `held/megacredits` 307 over 317 in 305004 was a beat of
  6.1 s against the reader's bound of 6 s.
- **The census of the faults (2026-12-26; the owner: «find as many as possible of those we have not found yet»).** Stage 4's ledger counted two
  keys open in the browser and hid what mattered: forty-three more were declared, with a reason, and walked by no pilot, and among the
  honest ones (playgrounds, a pointer's surfaces) stood the roads of a broken wire. A fault had been tried on scenes somebody thought of.
  Now the atlas of the questions gives the scenes and the pilot's own hands answer them: every KIND of question × the seven ways a request
  breaks (`faultCensus.bottle.ts`, `faultWalk.ts`). A walk is clean when the same hands answer the question again on the screen and no judge of
  the page has a word. The door's answers are held against the same hands with no fault: what they cannot do then is theirs.
  *The first 68 kinds, 136 walks, 31 with a finding:*
  1. *One lost answer, and the question is deaf for good.* The attack's target, the Venus bonus, Ares' thresholds, the production to lose, the
     heat to spend, everything the task host asks (a purchase, a resource's card, a distribution): each surface wrote «sent» on itself and
     lowered it on the next VIEW, which a move that was not made never brings. A was lit and took nothing. The law of 2026-11-28 («a latch
     of a press is the submit's», `pressState`) had been given to the three presses it was found on, and fourteen locks beside them stood on
     a plain `ref`. They are its own now, and `pressDoors.spec` holds EVERY lock of the client to it, or to a road back named by hand.
     Naming those roads found two more with none: the start's order step (an empty bar over the ceremony) and its gain's claim.
     `replayLostAnswerIsAnsweredAgain.bottle.ts`, red before.
  2. *A colony's live stage* (a tile of the roster, a city, a track): past its boundary for a press, with no way back. The arbiter took it down
     after five deaf seconds. `colony-stage-commit` returns it to its door.
  3. *Two waits for one thing* (`transport/promptMoved.ts`): the deck pick gave its cards back a second and a half after the press, while the
     answer was still on its way, and stood that long over a refusal already said. The drawn cards' wait, which hears the answer's own end,
     is both surfaces' now.
  *The next 91 kinds, 182 walks, eight with a finding:*
  4. *The hand folds with its answer* («Select cards to reveal»): nothing served the question until the leak detector stood the hand up two
     seconds later, with every chosen card forgotten. `hand-answer` brings it back as it was answered.
  5. *A prelude that burns* waited four seconds over a refusal already said (the third copy of the wait of item 3).
  6. *The hydronetwork's offer.* A server that took thirteen seconds had its move ROLLED BACK under it by the witness of a stuck flow; and an
     answer that came unreadable took the commit back and left the claim for its draw, so the draw's own question stood four seconds
     with no screen. The witness knows an answer on the wire now, and so does the foreground's watchdog, which had let the feed in over
     a choice being answered: a slow server is nobody's leak.
  *The Autopilot's browser on the same night* (51943348950, game 306018) named the class on a road no single question walks: a 503 on an award's
  sponsorship, an empty bar for the safety's fifteen seconds (`ma-claim`, `replayClaimThatDidNotLand.bottle.ts`). For those roads the
  bottle's whole games can be played in a storm (`TM_BOTTLE_AUTOPILOT_WEATHER`).
  After the cures the same questions are clean under the same faults. An eighth way is asked by name: `late`, a server that answers in
  twenty seconds and breaks nothing.
  *The storm of the bottle's whole games* (26.12, three games, some eighty broken answers): every game went on, no door, no question lost. Its
  answers broke wherever they fell, a draft's pick over and over and a trade never, so the storm asks the wire by WHAT an answer is now
  (`bottleNet` · `storm`): each kind of answer in every way it has not been broken in yet, and the game's file names them all. Eight games of it:
  139 broken answers, seven kinds of answer broken in at least six of the seven ways, no door. The nightly census plays eight more (job `storm`).
  *A slow server* (`late`, 159 kinds of question): no question was lost, and nothing was said of the screen.
  *A player who goes aside* (`faultWalk.ts` · `ASIDES`): nine ways more of the same census. The question is put aside and taken back, at leisure and in
  a flick; left for the viewer, the source, the journal, the information; answered twice; answered on another device.
  *What the first hours of it named (26.12, some 750 walks):*
  1. *A table of two humans and MarsBot* (question 44). The answer to a move that ends the turn hands control to the other human, and was buffered
     behind the bot's card with the result of the player's own move in it: plants flew over a rail of the old numbers, a city's points had
     no token. An answer with a scene of the player's own on it commits at once (`presentFreshBotTurns` · `ownScene`, `replayOwnMoveBeforeTheBot`).
  2. *A prelude pick set aside and taken back* (question 52) had lost its previews: they were asked with the deal (`replayVerdictOwnPrice`).
  *What the page ASKS had never been broken* (only what the player sends). One look of the poll that failed put a system error over the game and stopped
  the chain until somebody pressed A. It is asked again, an outage is said after eight seconds, and the word goes with the first answer
  (`transport/newsOutage.ts`, `replayNewsBroken`).
  *A regression of our own, caught by the gate* (E2E 51975654839): the owner's «skipped by their choice» was read of a workspace whose own action was
  still on stage, since its frame says `browse` all through the commit (`replayRatingWaitsForItsBoard`).
  *Said by the same night and cured beside it:* a page put to sleep before a token could leave files its own numbers instead of a story untold
  (#517, `transferBehindTheWall.spec`); the import cycle behind a landing's wait for the board is cut by a leaf
  (`remoteBoardWaitKeeper.ts`: which spec loaded first decided whether the module stood); the finale's one centred title is its own line for the
  crumb's witness (a workspace that closes onto it has left).
- **What the storms' tail and 120 fresh openings named (2026-12-26, in the evening).** Each red first, each a class:
  1. *Merger froze the opening in clear weather* (game 400120): the second corporation's first action was offered on an EDGE the scene had missed
     while it stood aside. A step a stage takes on an edge is asked at the mount and by the heal too (`firstActionRestandDue`,
     `replayMergerSecondFirstAction`; guard `startStepsAskedAtMount.spec`).
  2. *Two waits facing each other* (game 500002, Titan Holdings answering twice after the last prelude): the chain of the card reactions and a host's
     flight wrote ONE phase. The flight's `receding` stayed over the chain's `waiting`; the start waited for the reaction, the reaction for
     the board under that start, the first action's question behind both. A run writes its own phase, the word is read off the runs that stand.
  3. *A preview that failed was never asked again* (`utils/previewFetch.ts`: twice more, a silence is six seconds, a refusal is final); whole games with
     no previews at all are played by the nightly storm.
  4. *An alarm over a question that worked* (game 500065): the sitting folded and taken back twice inside a second, and the detector added two
     openings of its zone up to one strand. Every count of the detector is over ONE stack (`workspaceStackStand`).
  5. *A price that left with no token* (game 500009): Soil Enrichment takes a microbe off Decomposers, whose answer to that very play gives two. The price
     leaves before the commit and asked only for what the scene held after it. One reading for every price off a card (`cardMovesOfThisAnswer`).
  6. *A server that came back on its last save* (found by reading, not by a record): the console that hosts is restarted while the other player's page stays
     open. The game stands BEHIND the page's cursor, and «is there anything newer than mine?» was «no» for every move until the count caught up:
     a table that was no more, until the page's own press was refused. The page says which run of the server it was drawn from, and another run
     is a change (`ApiWaitingFor` · `runId`). `replayServerRestarted` reads a real save back under a standing page, on both seats' turns.
  7. *A page left open while its player went on from another device.* It woke thirty answers later and REPLAYED them: two generations of ceremonies,
     rallies and foreign tiles, one after another for forty seconds as if they were happening now, with the frame of the finished opening on its
     stack and an entry into a sitting that was over. The server counts the answers of a seat (`answersTaken`); a page that finds eight it never
     gave opens anew under the curtain, on the table as it is (`transport/seatElsewhere.ts`, `replayPageLeftOpen`). A handful is told, as ever.
- **Three ways more of the census (2026-12-27): `restart` and `away`.** The server comes back on its last save under a standing question; the page sleeps through
  thirty answers of its own seat. `restart` over the 159 kinds of the atlas: 158 restarted, no question lost.
  `away`: 158 of 158 woke on the table as it is.
- **…and the third: `lid`.** The machine is put to sleep for three hours, on the question and once more in the scene of its answer. At rest nothing is lost.
  In a scene every bound was over at once, and the nets counted the sleep against a healthy game. The clock of the kernel knows that it stood still
  (`wakefulClock`), and a page that slept in a scene opens anew before any of them speaks (`session/sessionSleep.ts`, `replayLidClosed`).
- **An evening beside the game (2026-12-27): what the pilots had never met.** The debt of the pilots' own limits is zero, so what is left unknown is
  what happens BESIDE a game. `TM_BOTTLE_AUTOPILOT_LIFE=<n>`: every n-th press, wherever the game stands, one of seven things in turn: the lid
  closed for three hours, the server restarted on its last save, the page opened anew, the game gone on with from another device, the network
  lost for a minute with the player pressing on, a second gamepad that dies with its button down, the settings gone through and changed. The
  nightly pass plays it in every second game (`14/2`). The first 31 games named, each cured red first:
  1. *A sleep was counted against whatever stood* (7 games: the bot's turn, told card by card). The kernel told one listener of the sleep, and everybody
     else read the wall. The page has one time now and a sleep is not on it: `pageNow()`, 46 readers moved, `pageTime.spec` keeps the list of who
     may read the wall. One reader had been wrong every day: a surface's hand-over was dated by one clock and judged by another.
  2. *A table that went back in time.* The server comes up on a save older than the page (`replayServerRestarted`), or the host takes a stuck
     game back (`ApiAdminRollback`). Following it, a page that had closed its opening could not show the opening cards. Every module remembers
     what it told, and none is built to unlearn it: another run of the server and a table taken back open the page anew (`opensAnewFor`).
     Beside it, on the server: the second rollback to one save said the first one's number, and no open page heard of it (`countTakenBack`).
  3. *A token with nowhere to land under the planet's ceremony* (#514, the browser's game): the interface stands aside at zero ink for five seconds,
     and three tellers of many knew it. It is the engine's rule now (`interfaceAside.ts`).
  4. *The network lost for a minute REBUILT THE PAGE* (the arbiter's last line, with nothing to rebuild it from), and a view that had come was
     thrown away with the failed fetch. One road out of a page, and only for a page that is served; the view already here is shown; the lost
     network is a holder with no bound; lost previews are asked again (`replayNetworkLost`).
  5. *The rail behind the game for as long as the player read their hand* (six games of sixty): the chain of the table's answers waited for the
     sitting, the sitting for the player. The rows go, by the owner's decision of 2026-12-26 (`keepPlayersTime`).
  6. *A sitting with no step in it* after any reload that found it owing a colony: the edge had been spent under the plate.
  7. *The flight of the cards ended by its own watchdog* (two games of forty-eight; two batches stood, the second waiting for the first's flight
     behind a claim the watchdog gave no grace to): while a live hold stands a scene plays, and it answers for what waits behind it
     (`replayUntakenBatches`).
  8. *«Not available in console mode yet» over a healthy screen*: the stranded guard did not know the shell's own door, which the shadow beside it did.
  9. *The rail behind the game, in the two ledgers that were left*: what a card answers to a change of power, and the points of a foreign tile behind
     the player's own screen. All five keep one law now: a glance beside a screen of theirs, a breath before a door.
  10. *A lie on the face of a card*: the reactor rose with a «0» over whatever was stored on it (the model was the caller's to hand over, and one of a
     dozen did).
  11. *A lost preview kept for «there is none»*, and a card played with its price on the chips and nothing of what it gives.
  12. Of the pilot's own: a sleeping game was «stuck»; a restart that did not reach a page in the middle of a scene. Of the nets': a quest's answer
     handed back before its beats had a run, the board's beats kept for a player in their hand, a trade that waited for the player's discard.
  13. *A discard with no screen* (#525): B, A, B in half a second over a hand asked to discard. The hand turned home twice, the first turn's end
     took the second's claim, and the question stood served by nobody for 25 seconds (`turnHandFlight`, `replayHandTurnedTwice`).
  14. *The opening back under a card still landing* (#531, #533): the last bonus action of «Head Start» is a card from the hand, the answer that ends
     the window brings the start back in the same flush, and the hand goes from under the card. It waits for a landing card as it waited for an
     outcome (`shell/startReturn.ts`, `replayLastBonusFromHand`).
  15. *«Error · Retry» no gamepad could press*: the shell of the game that was left still stood under the failed curtain and took every A.
  16. *The rail behind the game at a table that is never quiet*: the breath before a sitting's door began anew with every short scene of the board. It
     adds up the quiet now (`sittingBreath.spec`).
  17. *An empty page that owned the pad* (600426): «repeat an action» was over while the hand stood on it, and popped its frame only from the top of the
     stack. Five steps end by identity now, wherever they stand (`endOwnStep`, `pickFrameEnding.spec`).
  18. *«Head Start»'s gain on a page opened in the middle of the opening* (600418): nothing brought the start back, and the gain stood held for six seconds.
     The start is live while the gain stands (`replayLastBonusFromHand`, two pages).
  19. *The finale over a card nobody had taken*, and *one coin for four tenders bought back*: both seen by eye on the pictures of the visual tour, which no pass
     stands on. The screen is the reader's until they take the cards (`screenHandoff.ts`); the buyout is a run of its own (`startBuyout.ts`).
  20. *«Details» over an empty list* on the finale's cards (600321), found by a random walk over the tabs. The first walk found nothing: the low bits of its
     generator repeated every four steps. A walk that finds nothing is asked first whether it walked.
  21. Of the pilot's own: it read the bar by its letters, so A and B swapped or a DualSense's glyphs blinded it, and it could not use the wheel that waits
     for A. Of the judge's: a row waiting behind another's scene was called late (600329) with two seconds of its own breath left.
  22. *A press nobody received* (#534, the nightly random presses): X over «You discarded <colony>» in the journal marked a look open over a tile the game no
     longer holds. Nothing was drawn, and the open look owned the pad, B with it, until a second X. The tile is drawn as it lies in the box. The class is
     wider than the colony: the shell's router says when the surface it hands the pad to is not mounted, and forty places one level deeper did not
     (`ref?.handleIntent(intent)`). All of them go through one door now (`padHandOver.ts`; the bare form is refused by `padHandOver.spec`).
  23. *The tokens of a reaction the player skipped* flew out of nothing when their screen closed (#535, #536), and *a page the player folded* while its tokens
     were leaving ended in a defect of ours (#537, #538): both are the player's own choice, and end in silence.
  24. Of the judge's: the system card is owned above the router, so its presses were not the player's, and walking the settings read as a screen that
     turns by itself (600434).
  25. *The night of 28 December, forty-eight games nobody had played (314000–314047)*: every one of them to its end, thirty-seven with nothing to say, and ten
     things named:
     - **the law's payout lost the pick it lands on** (#512, two days unsolved): the surface of a question is held until its answer is sent and then judged
       anew; a viewer closing beside the answer took it away thirty milliseconds before the tokens asked for the card. The probe that found it asked the shell
       itself, on the browser's own page: `taskHostHeldBy` at every change. The silence of the record had cost the two days, and it speaks now;
     - **a card waiting for a folded workspace took down the way back to it** (314033): Pluto's second card, the colonies folded while it was on its way — the
       board offered nothing until a reload. The fourth park of a batch, by the same rule as the other three;
     - *«Select» lit over a card nobody could buy* (314046); *an opening answered on another device, told from this page's marks* (314004); *the cell's forecast
       lost with the network and never asked again* (314009); *a notification released half-told* twice (314010, 314026);
     - of the instruments': the system card (24, twice), the draft's closing scene the stranded guard did not know (314024).
     The two left open that night are closed: *a rival's colony bonus adopted by the player's own finished trade* (314035, #541: «a colony bonus is owed» never asked
     WHICH colony owes it), and the judge's word on a card receiving its own floaters (314006, #546).
  26. *What the pilots never did, and a person does* (28 December, after forty-eight more games, 315000–315047):
     - **the rivals think** (`autopilotHands.rivalThinkMs`). Every move of theirs used to land in the first half second after the viewer's press, all of them at
       once, so nothing ever arrived while a page was closing, a card was flying or a verdict was being read — #541 was found by one rival who happened to. Now a
       third move at once, most within five seconds, some long after, each in the middle of a pause (`TM_BOTTLE_AUTOPILOT_RIVAL=0` — as before);
     - **the hands are impatient** (`monkeyWalk.MonkeyHands`): bursts of one button, held buttons, one rolling into the next. On CI a seed says whose hands walk
       it — `mash…`, `mashg…` (guided) — and the nightly gate walks two of them;
     - *a live question of the Hydronetwork answered twice* (315023): the pick lets go in the press that answers, the question stands in the view until the answer
       is back, and «asked, and no pick is open» opened it again — B refused, A sent the answer a second time into the turn's menu. A door is shut while an answer
       is on its way, and a pick goes with its question (`replayBlockadeAnsweredOnce.bottle.ts`);
     - of the instruments': a token whose birth the page never painted, a price's ceiling whose line named no story (the two-seat walks of a page of one frame a
       second, #551 – #556); a reaction waiting for a place to land on a page that lays nothing out (315012).
  27. *What the thinking rivals and the impatient hands named first* (28 December: forty-eight games 315200–315247, five gates of impatient walks):
     - **two screens that waited for each other for thirty seconds, unnamed** (behind 315247): Venus L1 Shade played off the directors' verdict paid the scale's
       card. The workspace held on «a card is on its way», the board whose card it was waited for the workspace to leave — «Performing…» with no button lit. The
       hold asked whether a batch EXISTS, not whose it is (`batchAskedWhoseItIs.spec`). And no judge had a word for it: both said they waited for the player, and
       the board's covered story passed for a motion in the air. It waits for the screen that covers it now, and the defect put back is named at ten seconds
       (`status-without-beat`) and cured by the ladder (`replayVerdictThenScaleCard`);
     - *an advance on the Hydronetwork nobody could answer* (315203): begun on another device, its bare question offered steps payable with steel and sent the
       count alone — twenty refusals. The question states what each count is paid with, the dial shows it, the answer says it (`replayAdvancePaidWithSteel`);
     - *a walk of the Agenda track owed to a folded sitting that was dropped with its phase* (315210): the rating and every notice behind it for thirty-five
       seconds. A record says which frame it waits for, and goes with it (`frameOwnedRecords.owedTo`, `replayWalkOwedToADroppedSitting`);
     - *a question of the listed actions pushed into a list that was only read* (315113), and its first cure's own regression — a party's action was not seen as
       taken, the Reds' discard stood outside. The stack reads the phase a surface REALLY stands in (`surfacePhaseOf`), and the routing brings a live question
       back from under any workspace (`replayQuestionComesBack`);
     - *three quick presses into a change of pages took the milestones down* under a player who was reading (impatient hands, seven tables): the presses went to
       nobody and were counted as a deaf screen five seconds later. The change of pages is a gate over its own motion (`replayPressesIntoAPageChange`);
     - *«−12» for ten heat and a floater* (impatient hands): a heat price printed on the card is split before the branch, and the rail read the branch alone;
     - of the network's minute: a notice told by halves, its silence taken for a leak (315213).
     **Read the pass's artifact before a replay**: each job's `autopilot.log` holds, for every finding, the event before it, what stood and the page's last lines.
  28. *Three passes nobody had walked, and a campaign by the pad* (28 December, evening; forty-eight games 315300–315347 to their ends — two findings where the
     morning's forty-eight had nine):
     - **the brink** (`--brink`, seeds `brink…`): every saved table one step short of what its scales pay. Three seeds, 1,944 walks, two causes: *an answer of the
       table paid in part was held whole* — a card over 0 °C pays for its steps now and for the ocean once it is placed, and the rail read two less than the
       player ever had (`answersStillToCome`); *the step a scale makes by itself was told by nobody in the opening* — oxygen over 8 %, +2 promised, +3 paid
       (`scaleStepsMade`, one arithmetic for the field and the played card);
     - **the seat goes on on another device** (`--elsewhere <n>`, seeds `else…`): one to six moves of the seat between two looks of the page. 109 walks and 702 such
       events at home named one judge's error: an outcome in line behind another take was called overdue at twenty seconds of the player's reading;
     - **the measure «no lit button»** and its mirror, **a lit button over a shut gate**: once a second, by the page itself. Over sixteen games the longest question
       with nothing lit stood six seconds, each time under a named scene. The mirror found a real one: a deal whose scene gave up never told the claim its cards had
       arrived, «A Take card» stood lit for five seconds over a stage that took no press. And two gates that read shut where no pad comes (`padHere`);
     - **whole campaigns by the pad** (`campaignPilot.bottle.ts`, the workflow «Campaign pilot»): the bidding, the cards carried on, the map, the launch, every
       mission founded on merged corporations. In its first hour: the deal of the tenders and the stamp of a rival's pick waited for the end of an animation and
       for nothing else — one that never came kept the pad for thirty-five seconds.
     **A name a judge does not know is a judge that throws**: the wait graph's source threw at every look, its class (`wait-graph/source-threw`) was in the walk's
     file, and a reading that looked for other words took the walk for green. A walk is read by its classes, never by a search for the class one hopes is gone.
  29. *The seat goes on elsewhere, over every table; the page's own life; a broken wire* (28 – 29 December, the night). Eight seeds `else…` (5,200 walks), twelve
     campaigns, forty-eight games (315500–315547, all to their ends, two findings), the first slices of `page…` and `wire…`. Read with the walks in hand:
     - **a step outlives its question** — five of the night's classes are one shape. The page stands in a step of a flow; another device answers, and the edge that
       would have ended the step never comes to it: the colonies a trade opened inside an action (`foldStepsOf`), the hand of a discard over the sitting after it,
       the delegates of a played card (`whenHostedPartyQuestionChanges`), Pluto's second discard (`noticeColonyBonusSequence` — the turn's menu ends a payout), a
       sitting that came and went (`noteSittingRise`). **A step lives for its question, and a view that says the question is over ends it**;
     - **what the page had marked or frozen stays while the table moves**: the purchase showed the LAST generation's four cards over the next one's question, and the
       refusal repeated itself (`freezeBuyRow`); a sale counted a card played elsewhere (`letGoOfCardsThatLeft`). A frozen picture names the question it is of;
     - **held back for a teller there is none of**: a rally of neutral delegates was owed to a Parliament standing on its own, which has nobody to play it
       (`neutralRallyHostFor`): the bills stood without their delegates for as long as the player looked;
     - **the player's reading said as the game's lateness**, four times (a walk, a first presentation, a placement behind a landing, the opening's drawn cards): a
       wait says whose time it is, by asking what stands before the player — not by its own clock;
     - **the campaigns**: the oldest of four corporations had no strip on the shelf to rise from (`shelfStripsShown`); every later corporation of a lineage pays the
       fee again, and a debt was read as paid by what the next play brought (`notePlayGains`);
     - **the forecast**: a city that asks no cell is paid with the card, and stood under «After the tile is placed» (`landsWithTheCard`).
     Laws the page gained: `opening-outlived`, `choice-outlived`, `card-hidden:unasked`; the landing law looks at the turn's menu too (it read the menu as a task and
     judged only while nobody was asked). Seeds the nightly gate gained: `page…` (reloads, an unseen page, the machine asleep at any moment — in 24 processes, each
     holds a page more) and `wire…` (30 presses: a silence is waited out for a minute each time).
     **A walk recorded on cured code proves nothing**: guided hands press what the bar offers, so the cure changes the road. Steps are kept from the code that failed.
     **A slow laptop answers with yesterday's file**: a run that did not start leaves the last one's verdict in its place — read the time of the file, too.
  30. *The first whole pass of the page's own life, three seeds more of a life elsewhere, and a request with no end* (29 December, the day). `page1` and `page2`
     walked every table reloaded, unseen and asleep, and named nothing; `wire1` the same on a broken wire. `else7`, `else8`, `else9` named five things:
     - **a rule written for one caller is asked by others**: «a page still being laid out hosts no question of the server's» took the patent sale — the player's own
       step — for a question, and laid the hand under the panel that had asked for it: an empty screen with «Sell» on its bar. The browser said so, and no law did.
       Whose step an opening hand is (`HandStep`) is an argument no door can leave out; the law of the cursor asks what is painted over it (`covered`);
     - **the chamber is the sitting's too**: a choice, a told vote, a finished mode stayed on the stage of a sitting that rises only from the overview — fifteen to twenty
       seconds of a dead screen in three shapes. The door that folds a finished stage for the next question did not know a sitting for one (`sittingWaits`);
     - **a step over what the seat holds, when it holds it no more**: «Your effects» emptied under the player, «A Open» lit over nothing (`settleParliamentEffectsHost`);
     - **letting go is a verb, as taking is**: a park dropped by the stack's bare verb left «set aside» standing with nothing to come back to (`dropParkedChain`);
     - **what leaves after a press is that press's**: a pick off the deck sends first and clears its row later; the refusal came between, and one of two cards was gone
       (`SourcesTicket.leave`);
     - **a clock given to the wrong waiter**: a placement and the scales' story both waited for the player's take, and the story aged on the placement's behalf.
     **A request has an end** (`answerInTime`, the guard `requestBound.spec`): read by eye while proving an input gate, not by any walk — `fetch` has none of its own, and
     fourteen requests held the screen for as long as a host that had gone was silent: the campaign's bid, tender, carryover, launch, the menu's deletes, the
     rematch, the page's own words at boot. No walker had ever broken the campaign's requests: the campaign pilot has a quick mode now, the missions answered by the
     server and only the interludes pressed, on a wire that breaks (`TM_BOTTLE_CAMPAIGN_DOORS`, `TM_BOTTLE_CAMPAIGN_FAULT`).
     **A table holds one of each card** (`oneOfEachCard`): 264 fixtures of 648 kept a card in the deck that also lay on the table, and a walk was dealt it twice.
     **The whole of `tests/console` before a push**: a row of the supervisor's port, a module's new state, a file that names `fetch` — three guards said it after.
  31. *A cache that was asked between two lines* (29 December, the evening). A cure of entry 30 asked one question more of the board's story, and the colonies' discard
     broke: its answer had not changed by a word, only WHEN a chain of caches was read. The reveal's follow-up hold was a plain `let`, written after the last card was
     marked taken; whoever read between the two lines kept «no batch» for good, and A opened nothing. On 3 November the same hold had been paid for once, and the READER
     was moved away.
     - **what a cache reads is an edge** (`plainStateCacheGuard.spec`: the state is a ref, or a row says what re-asks the cache). Its first reading named two more: the
       Hydronetwork's plan, cleared after its cursor (a batch of cards kept for «a later step» of a walk that was over), and the chairman's beats, cut without a word to
       the bar that promises them;
     - **a move is made on whatever device** (`firstActionTaken`): the opening's stage went on only for an answer given HERE. Answered elsewhere it stood, and brought its
       finished briefing back over the cards just taken; a Merger's second corporation takes its seat from the same move (read in the code, not walked). The measure had said so in every gate with a life
       elsewhere — `opening-disagree`, one to five a seed — and I had read past it, for the classes beside it;
     - **a door that waits asks whether the phase still stands**, each of the three into the purchase (`sitting-into-draft`, #566);
     - **a measure names its own business**: a step reading its receipt under the turn's menu belongs to two other doors, and has a row of its own (`opening-step`).
     **A replay is run before the push that changes what it reads**: `replayVenusTradeBonus` was written for this very table, and stood unasked for a day.
  32. *A freeze that no judge named* (29 December, the night). `pr-office-locked` had been filed as a disagreement of a measure; left standing it was an empty bar over a
     sitting's question for as long as anybody looked — seventy-two seconds, and not a line. A trade opened from the ruler's action was still gliding when its
     generation ended on another device: the action's page went, the colonies' section went with its zone, and nobody was left to say that the trade was over.
     - **a step drawn nowhere takes no press** (`workspaceStackAwaitsZone` is a term of `accepting`), and **a zone withdrawn is waited for like one not come**;
     - **a story that waits is not in flight** (`storiesInFlight`): the board's story waited for that very screen to go, its age stood still, and the arbiter read it as
       a motion for good. With the cause left in, the arbiter brings the sitting back in eleven seconds; before, never;
     - **a cell picked for a question follows the question that stands** (`taskSpacePick.ts`, #569): the next final greenery is asked in the same words as the one whose
       answer was lost, and a latch of the question's identity lives on;
     - **a batch whose scene is decided has arrived, whoever claims it later** (`batchArrival.ts`): the scene had told the claim that stood then — none — and the cards lay
       under a dead bar until a backstop;
     - **a premise of the bottle's layout is declared, never tossed** (#568): the faces of the start stood on a coin in the fault census.
     `dense…` is a seed of the gate now: the other device moves once in four presses, two generations' scenes over one another. A screen with no way out while nobody
     here is asked is counted in the shadow book (`status-nobody-asked`): none in the first hundred walks.
     **A measure that disagrees is a screen to go and stand in front of**: the one-owner law had named this freeze the night before, and it was filed as bookkeeping.
  33. *The judge fell silent, and the player stood where they were* (1 January 2027). Five seeds of the other device and a fault census left twenty tickets. The first
     cure of #577 made the walk clean; pressed on to its end, the same walk stood at a discard nobody could answer, and behind that at a card nobody could take.
     - **what stands over the opening is seen and takes the press** (`workspaceFrameCovered`): a rival's trade with a colony the player has settled asks a discard inside
       the player's opening, and the opening kept its picture and the pad. On main that table waits until a reload (#580);
     - **«no answer came» is not said of an answer on the wire** (`afterAnswer`): fourteen scenes counted their safety from the press, which made it a verdict on the
       server's pace: a card was discarded with nobody to carry it, a deck pick let go of a card it had been given (#585, #586);
     - **cards that wait for the hand are the player's time, and it has one word** (`cardsWaitForPlayer`): the scales' story, the hand-over of the screen and the
       opening's watchdog each had a reading of their own (#587 … #590);
     - **the same question asked anew is another question**: a record of what was put by goes by the server's number (#576), and a step answered elsewhere gives its
       list back (#578);
     - **the camera of the player's own pick is no motion** (#575): a scene waited for it and took the presses that would have ended it;
     - **a view the server refused is asked again by its own road** (#581), never left to a look of the poll that is already on its way;
     - **B in a last look is its ending** (#579): a stage that only waits out its dwell has one way to close, whoever closes it;
     - **a press that is swallowed says by whom**: the discard's album took a second press in silence once its scene stood for the whole of the wire's time.
     **A cure is proved by the press that comes after it.** A recorded walk ends where the judge spoke; `ends` of `replayLifeElsewhere` presses on until the turn's menu
     is back, and two of this day's causes were found behind a walk that was already clean.
  34. *A bound counts a motion, and somebody was reading* (2 January 2027). The final gate of the seventh landing walked nine seeds and named ten classes; every one was red
     again on the laptop from its seed alone.
     - **a child asked in the flush that brought the view answers of the view before** (`frameQuestionDoorReads`): a Vapor child takes its props later in that flush. The
       Parliament refused the sitting by a view without one, and a told vote stood four seconds over it. What a door reads is a fact of whatever it refused;
     - **a sitting rises over nothing the player is still owed** (`riseInPlace`): the one way up that had never asked the screen's hand-over — it told the verdict, the
       law and the agenda under cards nobody had taken;
     - **the player's reading is no motion**, in four more places: the generation's scene keeps the door for them and its bound is given anew (#40); the walk of the Agenda
       claims no screen behind cards to take; the scales wait for the hand though a batch is parked behind it; a sitting behind its plate waits for the press, its owed
       move of the planet too (#591);
     - **a due that falls as the camera gives the board back cuts nothing** (`cameraGivesTheBoardBack`);
     - **a step that is over leaves by its own name, and under a guest it waits for the guest** (`colonyStepUncovered`): the colonies' step took the next question's screen off
       the top for its own, and stood on under the opening for the rest of the turn with a B nobody took;
     - **a surface leaves from the stage it stood in** (`deckPickLeavesFrom`): answered, the pick lost the claim's zone and stood up across the whole screen;
     - **a zone being taken down is no zone** (`suspectUndeclared`); **a start that handed the screen over claims nothing** (`startPresents`); **an unreadable answer ends the
       beat of the scenes it unwound** (`workspace-outcome-beat`), and the question stands at once;
     - **the record says what came**: Preservation Program ate the Agenda's rating inside the funnel, and the journal, the record and the rail said «+1» (`payStep` measures);
     - **the points of a tile go to the rail beside the player's own screen**, whoever has promised the landing its board (#570).
  35. *What nobody could see, and nobody said* (2 January 2027). The gate on the eighth landing named six walks more, the census of a storm one, and two finds came from
     reading a story the bottle had filed as its own blindness.
     - **a judge that is blind to a layout is not blind to the document** (`StoryWaitedOn: 'document'`): the Hydronetwork's ninth stage paid two animals onto a card it had
       not stood up yet, on every landing of every game, and the bottle booked each as «no layout here» (#515). Where a thing stands is the layout's; whether it stands is
       a fact of the page. The receiving card is rendered before its tokens leave (`receiverRendered`). (Not every absence is: a row draws its faces once it is solved, and a host may
       measure the landing itself — where the card's PLACE stands the word is the layout's, `placeStandsUnmeasured`. The eye was wrong in two scenes before it knew that);
     - **…and it was worth opening**: of 5 508 walks that had it, one real find — a resource whose holders split by role has no cell of its bare name, so every fighter a
       reaction paid to a card off the screen ticked in silence, in the browser too. One scene had learned the split two months before; the ladder is one for all now
       (`auxCellSelectors`);
     - **a table that was overtaken on its way is not shown** (`viewOvertaken`, the wire's weather `overtaken`): a re-fetch sent before a press and answered after it put the
       page back by a move, and a sitting just closed stood live again (#591). Asked for NOW and older it is the server's word, and the page follows it;
     - **what stood on the page at the press is no answer to it**: a second trade on one colony, on a page opened since the first, claimed the old trade's manifest for the
       question the colony asked first (the census's question 171 of range 6);
     - **a question of the workspace that stands is not put by with another's park** (`standingWorkspaceAsks`, #604); **a look over a question set aside is nobody's step**
       (`openHandWorkspace`): the hand opened from the wheel stood inside the opening that had hidden with its question — the board on screen, the pad in the cards;
     - **a reading page gives the stage to what is asked** («Your effects» inside the Parliament); **an answered choice folds though the chamber stays**;
     - **a step that waits for the board waits for its question, not for its own fold** (`targetGone`, `targetOn`): a greenery placed on another device while a scene held the
       placement here left the standard projects at «executing» with no verb lit — the one real stall of the six;
     - **the player may give a beat back** (`giveFlowBeatLoanBack`): B in a chamber where the sitting had not risen yet is no workspace taken from under its flow;
     - **two lawful waits are not one unlawful one** (`boardCoverWitness`), **a scene armed by a press waits for the wire** (the feed's starvation), **cards under a look at
       their source are still cards to take** (`opening-outlived`), **a swing told on the strip says so** (`data-strip-told`): four times the judge was wrong, and each is
       a row of its spec now.
     **A frame that stands, accepts and serves may still be invisible.** A whole sitting was played on a Parliament at opacity 0 (the pictures of the 4K census, `tm-ui`), and
     no law had looked: `unpaintedWitness.ts` asks it of the screen on the pad, as a shadow until a wide pass has shown which screens recede by design.
  *Two passes more, for what these had shown nobody looked at.* **Every lit button** (`litVerbs.bottle.ts`, the workflow «Lit verbs»): a random walk finds a
  dead button when it is lucky three times on one question, so this one is patient — every saved table, every screen it reaches, every row the cursor
  stands on, each command of the bar pressed and the page's own judge asked. **The menus** (`console-monkey.spec`, `menu-*`): the random walks stood on
  tables only; nine start from the plates of the main menu, and wherever one stops, B leads home.
  Twenty-seven games nobody had played (600410–600436): twenty-two clean at once, two that named 17 and 18, two the pilot's own, one the judge's (24).
  The census has the way `outage` beside them, on the question and in the scenes of its answer, and `fidget`: forty-five random presses on every kind of
  question, quicker than any scene, then the pilot answers what is left (159 kinds on 2026-12-27: 157 clean, one known reader's error).
- **Left for a screen of their own: skipped (the owner, 2026-12-26).** A token whose place the player's own screen covered for the whole of its
  owed life is the player's cut (`cut look`), in silence, and nothing is replayed when they come back. It was a «planned» record of the zero
  bar. A net that fires under such a screen still says its line.
  Since 2026-12-27 it holds at every moment of a flight and for every screen of theirs (`waveUnits.ts`, `hiddenByPlayer`): the quick wheel opened as
  the tokens condensed (#532), «Information» over points in the air (#528). What the engine says hid the place decides: a workspace of theirs answers
  for what it covers, never for a row of the rail beside it that is missing.
  The rail obeys it too: the five tellers of the board held its rows for as long as two minutes behind a hand the player had opened, beside
  that very hand. They let go in 2.5 s (`boardStoryStage.ts`, law 3).
- **A figure the player no longer has** — the first defect the display-truth reader found over the bottle's whole games (game 300004, a million
  readings of 98 tables beside it). The viewer has passed and stands in a screen of their own, another seat ends the round, and the sitting it
  brings has already paid: the rows of the rail were held for a walk whose door was still shut — 60 M€ over the 57 left by the levy, for as long
  as they stayed. A sitting that was LEFT lets its rows go; one never ENTERED does now (`parliamentController` · `sittingRewardsLeftBehind`).
  `replaySittingBehindItsDoor.bottle`: three tables, red without it.
- **The zero bar of the whole games — what holds it (the wide pass 51839136792).** Beside the defects cured above, 24 stories ended untold
  under the player's own screen: planned by the book's proof, and a line of the log all the same. Fourteen of them had left under a
  LOOK — a card the pilot had opened full-screen in that very second. A told flight waits for the look now, as long as a glance
  lasts (`LOOK_PATIENCE_MS`); whoever reads on has cut it with their own press (`cut look`), and no line is said of that.
  *Open:* the ones under a workspace the player opened — a paid card that did not rise under the hand, a colony's track, a rival's tile.

**STAGE 3 — THE CENSUS AT ZERO: EVERY WAIT OF THE CONSOLE IS IN THE KERNEL OR NAMES ITS REASON (2026-12-07).** The
census's exit clause holds on main `5250fa396d`. Every wait of the console client stands in the kernel or names its
reason: 213 sites, 162 in the kernel, 51 exempt with a reason, 0 open, and **0 rows «not yet classified»** (the
worklist was 170 on 2026-12-05, 68 at the night's start).

It took five waves; each site was cured red-first where the reading named a defect. Four pushes:
- `eff10ffb45` — stack 15: the board park's members, the colony track wave, the scale swing, the played card's place,
  the campaign's answer;
- `f45f851d44` — stack 16: the sitting's receipt, the colony roster's beats, the cell resource beat, the rating beat's
  budget;
- `5250fa396d` — waves 3 to 5 as one stack of 26 commits:
  - one shared `stableRect` instead of five copies, then `cardExitDirector` / `handDeliveryDirector` /
    `surfaceMotionDirector` on it;
  - the sitting's run; the neutral rally's phrase as a run; the terraformed scene; the Agenda walk;
  - the remote landings and the nomad hops as runs of their stage;
  - the action commit's rail; the deck draw and the deal;
  - the Parliament's one hurried clock (`hurriedParliamentWait`, the sitting's copy gone);
  - the hand intake's legs; the played card's absorbs; the reacting card's rise;
  - the printed-bonus passes; the Hydronetwork card exit; the start room's returns; the curtain; the menu viewer; the
    composer's hand-over.

*Defects the waves found beside the census, each red-first:*
- a landing or a hop that throws stranded the remote queue behind it;
- a covered board kept a foreign tile off the board for ever;
- a commit link's throw hung the price chain for nine seconds;
- the deck's tick pacer never released the composer on a page that does not paint;
- an old deal's probe finished the next deal;
- the hand intake's stack pulse stood to the hold's ceiling;
- a played card's old fold took a new play's absorbs;
- a Hydronetwork leave that never reported aborted the walk after 30 s;
- `killParliamentFlights` stranded the rally and the walk;
- a rally phrase played on after its session.

*The bottle stopped the stack twice, and each was cured as a law rather than as a case:*
1. The shared measure looked every 50 ms instead of on frames. The deck draw's stock reveal came 1.4 s late, and «the
   start minimized on the first action» stood. Cure: the kernel's own `polledOnFrames` — the probe tick's look, a frame
   or its fallback — and a count of forty looks.
2. The composer's new hand-over ceiling waited for a released claim's surface: «a drawing card action the server
   NEVER ANSWERS». Cure: the seek ends with the claim it serves.

*The nightly monkey's hidden pass on main named two instruments that did not know the page's paint:*
- the kernel's own motion bound, #361: it is now judged against the frames the page painted, like a ceiling (planned
  when starved);
- contract 2's press witness: 130 lines of `unanswered-intent`, all from the hidden pass. A press in an unpainted
  window is now unproven, never «taken for nothing».

*Open, by name:*
- looks that agree ACROSS a painted frame while something can move a box (the 2026-12-01 question; `stableRect`'s
  header);
- the city payout: a step that throws leaves the steps behind it unplayed (outside the census);
- `intakeAssemblyDirector`'s `kill` leaves a sequence's await unresolved (a leak, nothing waits on it);
- two client specs pass only in the suite's order (`consoleHydroFlow` alone; `consoleDraftWorkspace` +
  `taskHostDiscardExit` together) — CI support's lane;
- contract 2's waiting room (#360): measured anew by the next hidden pass, then raised to the defect tier only at zero.

**STAGE 3 — THE CENSUS READS THE KERNEL'S IDIOMS, NARROWLY, AND ITS LOOSEST RULE IS READ SITE BY SITE (2026-12-05).**
The census counted as open five idioms of the kernel: a scope's `.sleep`, a helper called in its own module (`motionSpan`
→ `motionBeatGuarantee` in `sessionWaits.ts`), a one-call wrapper (`gsapWait` → `motionSpan`, a view's `frame()` →
`whenPainted`), a deferred settled in its owner's `.defer` (the submit's ticket), a loop re-armed on a scope's `.after` /
`.afterFrame` (directly, or through one helper of its file: the hold's ceiling under a silent wire). Each is read
NARROWLY, because the loose form of each had already hidden a wait that stood for ever: a `.sleep` or a wrapper counts
only where the site is its argument or calls it (the played stage's emerge stood beside a `wait(ms)` of its function, and
four promises beside a `.sleep`); a `.defer` only when it settles the promise (a killed tween never completes — the start's
dock); an `.after` never settles a promise (an owner that ends drops the callback); a re-arm only when EVERY way it
re-arms is a scope's timer; one step, never a chain. Each refusal is a row of the detector (`IDIOMS`, 15 forms), and
each rule loosened by hand turns its own row red (eight controls). 29 sites move into the kernel; the worklist falls
162 → 133.
*The loosest rule, read:* «the function around the site calls a kernel wait» counts VISIBILITY, not a bound —
`beginCeilingWait` is a node of the graph, ended by its caller. A read of the 28 sites that stand in the kernel by it
alone: 20 honest, 5 visible only (a node or a ceiling makes the wait seen, an ending leaves it standing), 3 crediting an
unrelated call. The worst of them are cured in the entry below (the Venus bonus cell's stage wait — D5 —, the scale
swing's, the draft pick's carry, the played hero's reward loop); one is the census's own gap (`.sleep`, above); the
shell's mount curtain keeps a watcher armed past its hold's bound (benign: a no-op release) and the played hero's three
pay-back races wait out their ceilings on an abort and file false lines — both named, not yet worked. The rule stays:
dropping it reopens twenty honest sites; what it may still hide is this list.
*Next:* the L1 releases that ride an `after` (terraformedScene's waits, the trade fleet's parked dock, the trade's
advance safety, the deck draw's `handOver`) are now in the kernel by the census and stay a law of their own; the
`probeTick` promises (nine) convert to `whenPainted` on their owner's scope, wave by wave.

**STAGE 3 — WAVE E: FIVE WAITS AN ABORT DID NOT REACH, AND THE ZONE'S ARRIVAL DECLARED (2026-12-05).** The read of
the census's loosest rule (above) named the waits; each is cured red-first — its file as it stood planted back under
its spec, red for its own reason, the cure restored and compared byte for byte:
- *the Venus bonus cell* (D5, the eleventh of wave D, held until its red was honest — its first spec passed on the old
  code): a run aborted in the rating's wait walked into a stage wait whose first verdict was already «abort» and stood
  for ever, and the reset left the run's flag raised, so the NEXT bonus never ran. Two rows, premises asserted (a test
  seam says a run really started);
- *the scale swing*: the abort bumped a plain epoch only — a run in its stage wait under a covered board heard nothing,
  and its play loops wrote the board's display after the abort (module state that can carry into the next game). The
  abort is a reactive edge, a verdict settles its own debt, the loops re-read their epoch after every gap — five rows;
- *the draft pick's carry*: nothing killed the carry's timeline, so a skipped or expired pick flew on, asked the host
  again and faded a proxy nobody owned — the run's end kills its carries, the await is a kernel `motion` wait;
- *the start's deal glide* (`whenPageUncovered`): the look at once and the watcher read two conditions, so in the tender
  sheet's hand-over the glide waited its whole 4 s bound — a pause the player saw; one condition now;
- *the played hero's reward loop*: the abort reached neither the receive step in flight nor its scene — each step is a
  wait of the hero's run on the ceiling primitive, the abort ends the scene, and the receive scene's state has its own
  session reset (`card-receive`, 555), whichever host staged it;
- *the zone's arrival* (asked by the command bar's step (c)): a step that waits for its host's zone is a node of the wait
  graph on its own scope (target: a motion — `flightsInTheAir` names it), met when the zone stands, ended when the step
  leaves, said at 15 s. The bar may now say a beat over those seconds.
*Named, not worked:* `flyHeroReactions`'s loop has E4's shape (no red row yet — the reactions need a seeded path); a
skipped draft pick probes its host's slot for about 2 s more (bounded, a read).

**STAGE 3 — THE CENSUS READ SITE BY SITE, AND THE FIRST WAVE: TEN WAITS THAT COULD STAND FOR EVER (2026-12-05).** The
census's 170 open sites were read one by one against their callers: 36 bounded by every caller (a declared reason
is their road), 17 painting or measuring loops nothing awaits, 89 real waits with a bound of their own outside the
kernel (the waves of the worklist, by subsystem), 17 other — and 11 UNBOUNDED, the wave that went first: a promise
that settled on a tween's completion alone while every caller began with `killTweensOf` on the same element (the
start's dock park / unpark — the start scene had patched one path of it), a resolver no ending of its run settled (the
colony trade's advance leg: the reward run parked and the rail held at pre-trade values until the next trade), a
`nextTick` self-loop with no bound (the on-screen keyboard: unmounted before its first init, a microtask spin that
freezes the page), a fetch with no abort (the local campaigns list), legs whose timelines no ending killed (the hand
delivery, the played stage, the roster's reseat). TEN are cured, each red-first (its file as it stands on main
planted back under its spec): the wait settles on EVERY way its subject ends, on the kernel where the flow blocks on
it, with a ceiling the wait graph sees; the census falls 170 → 162. The eleventh (the Venus bonus cell's beat) is HELD:
its spec passed on the old code (the run never waited — the rating's quiet resolved before the reset), so its cure has
no red yet; a cure is not a closure without one. The box: 64 specs of the cured sites' families, no record of any tier.
*Found by the reading, not yet worked:* the census does not know `.defer`, a scope's `.after` or the session's
`sessionWaits.ts` as kernel sources, and wrappers (`gsapWait`, `frame()`, `probeTick`) hide bounded waits — the next
step of the worklist moves those sites by vocabulary, each read first.

**STAGE 3 — THE WAITS HAVE A DENOMINATOR, AND A SAFETY THAT ACTED IS COUNTED (2026-12-03).** The exit's last clause, «the
wait graph sees 100 % of waits», could not be stated: no guard counted the waits. `tests/console/waitCensus.ts` reads
every script of the console (980) through the TypeScript AST and finds every wait site by construct: a promise executor,
an await in a loop, a function that schedules itself again, a one-shot watcher (an alias of `watch` included). Each site
is in the kernel, or exempt with a reason, or open (red), and the baseline only falls. **Today: 276 sites, 106 in the
kernel (38 %), 170 on the worklist «not yet classified», 0 open.** That number is the clause's measure from now on: it
reaches 100 % when the worklist is empty. And `FlowScope.guarantee`, the kernel's safety, now writes a `guarantee` record
and bumps `flowTraceStats.guarantee` when it comes due BY ITS TIMER, which means the safety acted, not the thing it
backs. That way was silent over 135 calls. No line and no tier yet: those are decided after a pass has counted them.
*Not seen by the census:* a wait through a helper that itself waits on the kernel (counted open), a single await outside
a loop, `Promise.all`, `.then` chains, event and tween callbacks, the card reaction's generator steps; the classification
is lexical.
*The two silent waits* the audit named are on the kernel, each ceiling said: the draft's terminal beat
(`draft:terminal-delivery` — it let the frame go after a bare `Date.now() - started > 9000`) and the patent sale's payout
leg (`patent-sale:leg-in` — a `while (… < deadline) { await frame(); }`). The wall-poll ratchet missed both: it read a
NAMED bound only, and a re-arm handed to a scheduler only. It reads a bare number and a loop that awaits now, red before
the cure on both (and on two honest loops of `consolePlayedHero.ts`, which join its worklist). *The flag class* has a
guard by construct: `flagLatchGuard` reads every function of the client for a flag raised before an `await` and lowered
outside a `finally` (`unguarded`), or lowered only by a continuation it hands off (`split`). **154 rows, 34 unguarded and
120 split** — the worklist of the latch class, every row with its reason (boardBeatPark's `draining`, CI's 35 s, among
them). The first cure is the clearest latch it found: `rulingChangeDraw.deliverRulingChangeDraws` awaited the alliance's
impulse outside the `finally` that lowers `delivering`, which parks every ruling-change draw.

**STAGE 4 — THE PARLIAMENT'S `verdict → configure` IS DECIDED: A DEFECT, CURED (2026-12-03).** The frame made the move twice
on 2026-11-28 (the nightly Monkey 46140902727, the Autopilot's game 628), filed info, both runs passed. The trail of 628
shows what stood at the A: the frame at `verdict` (the results, the close asked) under the bar of the flow record's fresh
rest («A Открыть голосование · B Свернуть»), 0.7 s after B «Свернуть». Only `resetParliamentFlow()` leaves that state, and
the set-up's reset is followed at once by the sitting's own raise — so it was a section's TEARDOWN, run after another
instance had raised the sitting: a Vapor `onUnmounted` is a post-render effect, and a leave that overlaps a fresh mount
runs it after the successor's set-up. That teardown reset everything shared (the director, the walk, the rally, the
quest, the holds, the bar, the frame's names, the root). **The cure:** a section takes the flow at its set-up and its
teardown touches what is shared only while it still holds it; and «a sitting stands and the stage is browse» raises the
sitting from any edge, the sitting's own included. The protocol stays: `verdict` is terminal. Red on main, green after,
each part red when planted out alone (`consoleParliamentSection.spec`). *Not shown:* what brought the collapsed sitting
back by itself 0.7 s after B in game 628 — the overlap is inferred by elimination and from Vapor's hook order.

**STAGE 5 — THE EXIT, MET ON THE NIGHTS' OWN NUMBERS (2026-12-03).** The exit reads «N million engine steps nightly, 0
violations; every violation is a shrunk seed + a card fix». The nights of 2026-12-01 (`152f104d9c`, run 46634013197)
and 2026-12-02 (`6f3b77c318`, run 46934777596) each ran six shards. They answered 2.94 M and 2.79 M, every check on every
answer (each save loaded, each seat's whole view built), and finished 247 and 231 whole campaigns. Each named 0 classes,
and the gate was green. A new class is shrunk by the night itself (up to four a shard: `engineFuzz.spec` →
`shrink.ts`) and filed with its smallest game. The floor of a night was an estimate (1.5 M) until the nights gave their
own number. It is now 2 M: the smaller night less about a quarter for a slower runner (`engine-fuzz.yml`). *Not shown:*
a shard's fifth new class is filed unshrunk; a page read's class has no tape. *Still OPEN, a design of its own (above):*
an answer that throws halfway is kept. The fuzz makes any such throw a violation (`I4`, `I5-half`), and none came in
5.7 M answers. A correct rollback must return to the last save, since the deferred queue lives in no save. With undo
off, that save may lie before the seat's first action of its turn. (*Closed for the answer routes 2026-12-05 — the next
entry.*)

**STAGE 5 — AN ANSWER THAT THROWS HALF-WAY IS NOT KEPT (2026-12-05).** `applySeatAnswer` promised «a refusal changes
nothing»; a throw HALF-WAY (the card paid, a resource added, then a throw) answered 400, asked the seat again, and kept
the half-done change in the live table and its next save. A snapshot before every answer loses the deferred queue and
every standing question; the last save alone loses the seat's first action of its turn (undo off) and, in a
simultaneous phase, every other seat's answer since. **So the table is BUILT AGAIN** (`inputs/answerRollback.ts`): the
answers accepted since the last save are journaled (`answerJournal.ts`, cleared at every save); a throw that moved no
counted fact (`tableFacts.ts` — the fuzz's own predicate, now the server's: ONE definition) is today's refusal; one
that moved a fact loads the last save the loader's way, replays every journaled answer through the one function a
seat's answer goes through, the throwing one left out — and the rebuild is CHECKED, never trusted: its facts, log,
events and rng held to what they were before the answer, and a twin (the throwing answer replayed on it) must throw the
same error and serialize equal to the live table as the throw left it. A match takes the live table's place in the
loader's cache (`GameLoader.replaceResident`) carrying only what no rule decides and no save holds (the log's times,
the seats' clocks and reveal queues, the save counter); its questions are new prompts, every page is told once, and a
body read against the old table is refused as stale in both routes (`promptStaleness.validateResidentTable`). A
rebuild that throws or does not match is a DEFECT said once, the live table left as the answer left it, the journal off
until the next save. **Said as NOT COVERED, never as a defect:** an answer during which the table saved, a table with
no save behind it, a table the loader does not serve — the fuzz's own tables among them, so the fuzz's `I5-half` judge
is unchanged and keeps naming any such throw. *Red → green:* `answerRollback.spec` (10 — undo off on the second action
of a turn, a simultaneous phase, a throw that changed nothing, a rebuild that does not match and one that throws, a
table not served, the reveal queues taken and on screen, a batch, the journal at a save), `PlayerInputBatch.spec` (the
stale body after the swap). *Next, written in the module:* a throw OUTSIDE an answer (MarsBot's scheduled turn, a
timer-driven phase step, a dead table revived by the liveness net) — the same journal works there if those entry points
append to it.

**STAGE 5 — THE FUZZ'S TWO CLASSES OF 2026-12-03, EACH A SERVER CURE WITH ITS SEED (2026-12-05; #269, #270, #273).**
- `B-parted|option|card|.activePlayer` (the batch twin, seed 2079030890): a PARKED answer outlived its seat's step. The
  bound «a park dies with the action it was collected for» was kept by the seat's own `takeAction` only; the research
  buy hands the turn on by another road, MarsBot's inline turn asked the seat to discard (a trade with Pluto Redux), and
  the stale answer discarded for it. *The law:* a batch's answers end with the decision they answer — one era per seat
  (`deferredInputBatch.seatActionEnds` at the drained `takeAction`, `turnBegins` for every seat when a turn begins), and
  `replayBatch` stops the moment its seat's era moved, so a batch still IN FLIGHT obeys the same edge (reached only where
  a turn runs inline; closed by the edge, not by the pacing). `deferredInputBatch.spec` (2, both red before).
- `R-pending|action|seat|or «Take your first action»|or «Select one option»` (the campaign 2079040360, reload): a
  loaded seat's owed first action (`pendingInitialActions`) was rebuilt as new card objects, so `takeAction`'s identity
  filter (`card !== vitor`, the free award with none left) never matched: live, the action menu; loaded, «Select one
  option». *The cure:* the owed first actions are read back as the tableau's own corporation. `Vitor.spec` (2, red
  before); the campaign's replay ends all four missions clean. The next night filed the same root as #273 (a save
  with MarsBot's turn pending, Vitor's first action listed beside Tharsis Republic's): `TM_FUZZ=1
  TM_FUZZ_CAMPAIGN=2079221400` names it on the commit before and ends all five missions clean with the cure (without
  `TM_FUZZ=1` the replay does not name it — said, because the issue's own command is the one that reproduces).

**STAGE 5 — A THROW OUTSIDE AN ANSWER IS SAID AND PUT ON THE LOADER'S ROAD, NEVER ROLLED BACK (2026-12-05, decided).**
The answer rollback (push 7) rebuilds a table from its last save and the answers since. Outside an answer — MarsBot's
scheduled turn and the game's advance after it — a rebuild buys nothing: the turn and the advance are deterministic
from the save (its rng is in it), so the rebuilt table schedules the same turn and meets the same throw. What stands:
the turn's BODY ends honestly (`AutomaController.abandonTurn` — what it did stays, on the record, the card spent); the
advance's throw is caught by the scheduler, said, and a table left asking nobody is put back on the loader's road by
the liveness judge in the action phase. The DETECTOR is the engine fuzz (it paces MarsBot as the server does and judges
a dead table and a crash as violations): zero over the nights' millions, a find a card / engine fix with its seed.
*Open, said:* a non-action phase's dead table stays said, not revived (one attempt per death).

**STAGE 2b — THE START'S SEAT HANDS OVER IN ONE TURN (2026-12-01; the autopilot's game 170002, the bottle's 160018 and
169000, and 25 rows of the pin's E2E: `or:corporationInitialAction · firstAction>none`).** The first action's entry is
one phrase (the stage, the corporation's card rising into its seat, the briefing) told as separate writes with an
asynchronous turn between them, and a flush in such a turn read the start as serving nothing under a live question: the
state its watchdog and its director cure. *The law:* what takes over is written in the turn its predecessor ends. The
seat's funnel is a module (`startSeat.ts`): an operation says it is STARTING in its caller's turn, its flight takes
that over, a landing and a settle write what they mean, an end hands over to the operation that waits. A queued
operation says nothing, and `staging` is no motion, so a stage stuck behind one still reads as serving nothing and the
opening's door heals it (a control). The entry a mount owes is that mount's beat, up to the tick that asks it. *Red →
green:* `replayFirstActionEntry` (three roads and the control; the first is the browser's own two spans word for word);
16 mutants of the module, one of which first survived and got its test. One reaction for the entries and the mirror is
HARDENING: no behaviour test fails without it. *In a real browser* (CI's E2E
46559614919 on the pin plus this change, its rule written before any data, its bonus point corrected before any was
read): the 12 files that had the two classes on the pin, 17 tests and no skip, all passed. **29 spans on the pin, 0
with the change**, the first action and the bonus window asked again in every file; the one class it does not cure
(`game>none`, below) stood 1 and 1, so the measure still sees. The box ran the 60 start specs green (167 attempts),
with the measure off. *Not shown:* whether a frame is painted in a
gap; the start's other stages have not been read for this shape.

**STAGE 2b — ONE KEY, TWO STATES: `or:actionMenu · game>none · release` IS OPEN (2026-12-01).** One 4 ms span in the
whole E2E (`console-bonus-action-handoff`, every gain of «Фора» claimed first): it came while the submit was being
answered (`busy[transport:…]`). The first explanation (a scene that mounts with its release already due asks for it
one tick later) got a red replay with the very same key, and the fix did NOT turn it green; the product code went
back. The replay's gap is another state: between the hero's landing and the gain's story (`busy[story:bonus-gain]`),
with the gains unclaimed. Both are open, and neither is said gone. Nothing shows that a player saw either.

**STAGE 3 — A PRIMITIVE KEEPS ITS NAME, AND THE COLONIES' LANDINGS WAIT IN THE KERNEL (2026-12-01).** Every guard of the
waits finds them by the primitives' NAMES, so one renamed import hid a wait from all of them: the row «two unbounded
waits behind an import alias» of §0. *The law* (`waitGraphLaw.spec`): no framework name is given another one in the
client, in an import, through a namespace or in a variable. It was red on four places; with the names back the law that
already stood found the two hidden waits by itself. They were the colonies' roster and build landings, and the city's
awaited a bare promise: one-shot watchers with no owner or bound under a flag that keeps the colonies up (the roster's
keeps the pad too). `landingWaits.ts`: every such wait is the colonies frame's and ends with it. A scene's has a bound
and says so; the player's has no clock and stands while the frame that takes the press does. A landing cut short also
ends the staged play it was the last step of. *Red → green:* 13 mutants, and the old look put back is red twice. *Not
shown:* a real game where the frame left under its landing.

**STAGE 3 — THE POLLS THAT COUNT THEIR LOOKS ARE A LIST (2026-12-01).** A look that ends on a COUNT of its looks was seen
by neither ratchet. `countedPollBaseline.json` freezes the 33 places in 29 files: a worklist, not 33 defects, and it
does not grow. Five are the same function, `stableRect`, copied into five layers (a flight asks it where its source and
its destination stand, once they have stopped moving); it becomes one wait of the kernel. **READ, NOT SHOWN — these five
may call a moving box «at rest»:** two looks agree, and a look is «the next frame, or 50 ms, whichever comes first»
(`probeTick`). On a page whose frames take 300 ms both can fall between two frames, where nothing has moved yet. The
copies are not alone: by name at least eight more places agree two looks of `probeTick` (the hand's delivery, which
reads the tick's kind for its BUDGET only; the surface motion's «two agreeing frames»; the card exits, the reveal, the
batch arrival, the annotations, two of the colony trade's) — each still has to be read. *The shape of the cure (not
built):* a box is at rest when nothing can move it — no running tween or animation on it or on what it stands in — and
two looks agree; while something can, they agree only ACROSS a painted frame. A quiet screen, where nothing moves, waits
no longer than today. First a red on slow frames with a moving box.

**STAGE 2b — A LANDING IS ITS STEP'S LEAVE (2026-12-01; the gate's 30 walks `option:corporationPay · queue>step`, 1 432
ms, and 7 + 22 rows of the E2E).** The server asks the next question while the colonies still bring their result home
and read it, and their frame said `committed` all the way. A landing, and the read after it, report the leave
(`stepLeave.ts`) where `hostedStepLeaving` reads it: REPORTED, never written to the frame, since a phase there absorbs
the pad and a question can come back to a step that leaves. The player's own visit stays, a build's leave waits for its
player and stays off during the Parliament's vote. And a landing already read is not read twice: for 300 ms the grid
offered «A Выбрать» on a step that was leaving. *Red → green:* `replayLandingIsALeave` (two tables, and the trim
answered elsewhere, where the read alone is the leave: without it 300 ms, the shape of the E2E's 318 – 326 ms; the
functional specs run at `?motion=0.5`, and theirs is 166 – 172). *The box* (a build of the stack, the measure on, 79 spec files,
165 tests, all passed): over the 163 tests measured on the pin too, by id, `opening-disagree` is 62 → 1 (the one left
is `game>none`, below), and the colonies' 32 rows are 0, with the question asked again in 30 of their 31 tests
(`console-colony-roster` is not compared). The same machine without the changes: the 12 tests both box runs
measured had 10 rows, and have 0. The pin is another machine and another commit: no timing is compared. *Open:* a build with no
landing still shows the grid's verbs for its 300 ms read.

**STAGE 2 ② — THE BAND'S LAST FACT: A SURFACE ON ITS OUTGOING BEAT (2026-12-01; `band:actionMenu ·
band-fallback:free>deckPick`, all 4 fallbacks of the gate's 1 908 walks, on one table).** A deck pick whose answer is in
stands while its cards fly home and serves nothing: the function rightly says `free`, and the press reached it by the
ladder's old order, which is the fallback. The band's third fact (`beatNow`, the router's `deckPickOutgoing`) is asked
only where neither the function nor the topmost root names a surface that stands, and never when the function threw: a
beat may not take what the next question needs. What the press does is unchanged: the beat swallows it. *Red → green:*
`replayPickOutgoing` (the walk's own presses; its control plants a pick stuck in `clearing`: the hold's ceiling ends it
and says so, and after it the wheel and the card actions open); five tests of the rule; eight mutants red. *The gate's
two walks:* without the fact, the pin's counts; with it the 1 and the 3 fallbacks became `band-above`, and everything
else in their records is the same. *Not shown:* the gate has not been run again, so its row is not called zero.

**STAGE 8 — A CUT REACTION RUN NEVER ACTS AGAIN, AND THE DECLARATION OF A LIFT ENDS WITH ITS SETTLE (2026-11-30; the
box's games 3025 and 599 — `reports/B2-*`, `R3-b2-*`, `R5-599-*`).** 3025: a card reaction's run went on acting after it
was cut. *The law, by construction:* a run is a kernel scope and every function of the chain that waits is a GENERATOR
the run drives — asked and resumed in one synchronous call, so no cut lands between the check and the act (the first
form checked where the wait ENDED; a cut one microtask later passed, and its successor's rail rows stayed held). A cut
at every microtask of three roads: 25 of 229 red on that form, all green. 599, past the start strand: the chain's own
face, settling under a cut, read as a lift nobody declared. *The laws:* a lift's declaration ends with its settle; a
place that lifted is settled before the stage rises. **The first cure made the identity check WEAKER — it excused per
CARD; the review proved it, and the excuse is now per FACE, keyed, and true only while the settle tween runs**; the
sentinel and the e2e witness are held to one table of 19 states. The box, witness armed: 599 and 3025 to the final
scoring, 136 reaction and start tests, 0 red; the branch's whole E2E green (46305162107). *Open:* a hurry is still
judged by membership; the bottle cannot stand up an in-place lift.

**STAGE 8, SLICE 1a — THE BOOK's DOOR, LINE AND GATE; #161 IS ITS FIRST STORY (2026-11-29).** The audit's three
families with no owner began with the quietest one: *a story promised and not told* — a token that never flew, a
result shown by a tick — was known to the module that degraded and to nobody else (a NOTE, a line behind a build flag,
a net naming its WAIT). Three designs were drawn and judged (ledger-first · contract-first · observer-first); the one
built is the ledger-first chain and order, with the contract's handle and the observer's stack: **every presentation
the product promises is a STORY of ONE book, opened where the promise is made and ended EXACTLY ONCE** — told (only
with a value a witness mints), cut by the player, by design (reduced motion), UNTOLD with its reason and what the
player was shown instead, or BLIND (a measured story on a page whose harness declared no layout).

- **THE BOOK** (`console/story/storyBook.ts`, the words `common/diagnostics/stories.ts`, the witness `storyWitness.ts`):
  a class is declared at module scope beside its teller (`declareStory('<family>:<name>', …)` — the literal a finding
  greps); a story is a `story` scope; it OWNS its presented lie (`holds(release, shown)` — let go at ANY end, once,
  after the verdict is said); THE DOOR (`CLASS.untold`) opens and ends a promise that cannot begin in one call; a net
  that cuts a story keeps ITS line and appends the TAIL (` — story <id> untold <reason>, shown <instead>`) — one
  incident, one record, the story class its second key (`storyClassOf`). The tally (`opened = told + cut + design +
  blind + untold + open`) is read off every page (`window.__conStories()`). **The book is not a net**: its one bound
  (60 s of painted time) only names `[story] never ended`; nothing of the product reads its state — a teller keeps its
  own record of its story (it hears that story's end), and a NET's entry is idempotent (`untoldBy` on a story already
  over gives no tail), so a net never asks either. **A book never makes a net go quiet**: the net's line stands whatever
  the book says (a story booked blind, or over, simply gives it no tail) — the bottle's border is its harness's
  (`LAYOUT_BLIND`, by the record: a due's line that names no story).
- **THE LINE**: family `story` (`integrity`), `story/untold/<story>/<reason>` a DEFECT IN EVERY BUILD, `planned` only by
  the book's own proof (the page did not paint the story's window; the player's own screen stood over its stage at
  every look). `never-ended` · `cut-unlanded` · `[invariant] story-book:ended-twice:<story>` name a broken book.
- **THE GATE**: every e2e test files the tally (`storyGuard`) and is red on an undeclared untold on a painted page, a
  breach of the book, a story left open, a book out of balance, an untold no line said, blind with layout
  (`EXPECTS_UNTOLD` declares a spec's subject); the bottle files it too (`setStoryWorld({layout: false})` before the
  mount); `monkey-report` prints THE STORIES and `--gate` refuses a NEW story class (by `storyClassOf`, not by `cls`),
  a class out of balance, a story open at the final scoring, a tally unread, blind in a browser; `findings.mjs` files
  one finding per new untold class.

**#161 — `wait-graph/ceiling/start-bonus:visible-source` — IS THE BOOK's FIRST STORY, `token:start-bonus`.** The root
(games 317 · 602 · 682, CPU ×3, the last bonus action a project card played from the hand): one answer carried the
played card's presentation, «Фора»'s payout and the next question; the payout left its book the moment the start was
LOGICALLY on top, a hand-written wall-clock poll (1.2 s / 4 s, blind to GSAP) raced the played card's scene, and on its
expiry the wave was flown with no visible source — the rail ticked. *The law — ONE PRESS, SEVERAL EFFECTS: THE
SURFACES GO IN TURN, and a promise is a story with a lifetime:* opened at the commit (`seedBonusGainRewardHold` —
`GAIN.open` + `holds(release what is still held, 'ticked')` + ONE debt of the presentation ledger; reduced motion is
`design`, counted); **it waits its turn** (`bonusGainTurn`, pure — the frame the press was made in, a blocking scene of
the same press, the start's own entrance: the ledger's `waitsOn`, the debt does not age, and the owner says WHOSE time
each spell is, `waitsFor` — a MOTION of the game's is a flight for the wait graph; the press's OWN verdict the player
reads, a step of it, the start stood aside for the board are the PLAYER's, and that time is bounded:
`BONUS_GAIN_VISIT_MS`, 10 s — the rail does not lie for the length of a visit); a CLAIM flies at its commit, out of its
pressed row (no scene playing is its turn — `console-bonus-action-handoff` test 2: claim, claim, A at once); the
player's own screen over the opening ends it `untold covered`, shown ticked — said, the rail let go at once (told where
the player is — the card-reaction stage — is stage 8's next step); the reward is taken in the task that flies it, and
only when both ends are VISIBLE; every spec is a unit told by its own touchdown (`ResourceTransferRun.onTouchdown` →
`transferTouchdown` — the report outranks a lost end's degrade, and a promise its flight's GUARD resolved — a ceiling
with nothing to catch up, an abort, the game screen leaving — is never a touchdown: `TransferFlightReport.resolvedBy`);
the ledger's due (6 s of the owner's own time) ends it `untold ceiling` in the ledger's own line with the verdict that
refused the end — on a page with no layout that end is BLIND in the book when the due stood on ends it could not see,
JUDGED when it stood on the game's own state (the start scene never back — `StoryWaitedOn`), and the ledger's line
stands either way. Deleted: the wait, its poll and wall deadline, the private six-second backstop. Same diff: the
deployment's settle waits for an owed or flying gain (`bonusGainStands` — «Фора» played last with a gain unclaimed: the
returning scene's release would recede the shelf the chips come out of), and the ledger's due / rung lines carry the
tail of the story they owe, with their evidence taken before that story's end lets its lie go (diagnostics law 16).

*Red → green:* `tests/client/console/startBonusGainStory.spec.ts` — **19 of 21 red** on the module as it stood (its
names shimmed onto the old rule: the hero / a surface's tokens read «due», the frame the press was made in read
«covered», nothing opened, no line at the due, no `covered`), **21 green**; `tests/console/presentationLedger.spec.ts`
«the story it owes» — 3 of 4 red (no tail, no end, a blind due still printed), green; `tests/console/
waitGraphSources.spec.ts` — the gain's wait read as the player's, red → green. The book's and the harness's own reds
are in their reports (the story book spec 38, its property spec, `storyShapes` 18, `monkeyReport` «STAGE 8» 8,
`storyTally` 14, `findingsProof` +2, `storyBook.bottle.ts` 3). *Written, not yet run* (a real browser is the box's):
`console-bonus-action-handoff.spec.ts` «the LAST bonus is a card played from the hand» — the field's road: a chip born
inside «Фора»'s face on the shelf, the rails held under it (read by the row's own number, never its delta chip), the
story told in the page's book — at ×1 and at CPU ×3, set by the test itself over CDP; `console-story-guard.spec.ts`
(3 green + 8 `test.fail()` controls of the guard; its settle ends on the book's own word — a story ended, or named
`never ended` by its book, `storiesSettled`).

*The skeptics' round (the same day):* the press's own verdict read as the player's screen (`covered` on the healthy
road of `console-bonus-outcome-owner`, field game 906) → a wait for the player's A; a claim held behind the earlier
claim's wave and aged once the board was handed over → it flies at its commit; a post-commit maker standing with the
rail held unbounded → the visit's bound; the ledger read the book and went silent over a blind story → the net's entry
is idempotent and the net's line always stands; the book's cover proof judged the first press of a joined story → it
reads the joined record; a told end on a page with no layout → blind; the touchdown witness minted «told» for a promise
the guard resolved → `resolvedBy`; the tally kept the ended session's scope at module scope → keyed by its id and
declared page-lifetime. Reds and greens: `startBonusGainStory` (33), `storyBook` (+4), `transferGuardResolved` (3),
`presentationLedger` (+2), `waitGraphSources`, `storyTally` (+1), `monkeyReport` (+1), `findingsProof` (+2),
`storyBook.bottle.ts` (+1).

*The box, before it landed (a real browser, the build of this commit):* the field road «the LAST bonus is a card played
from the hand» green at ×1 and **5 of 5 at CPU ×3**; the blocker roads green (`console-bonus-outcome-owner` — the
press's own verdict; the claims test of `console-bonus-action-handoff`); the guard's eight controls fail as they must
and its three greens pass; and the gate is not a false alarm — a sample of 36 specs across the console (the
Parliament, the finale, the hand, the colonies, the Hydronetwork, the journal and the notifications, the draft, the
deck, the landings), **101 tests, 0 red** with every test filing its tally. (Rebased over «a bound has one book»: the
story and park nodes read the ledger's `sinceMs` / `boundMs`, the gain's motion target with them; the gain reads the
stack's own answer for a start aside — `hiddenSceneGuard` ①.)

*Open — slice 1b / 2, by design not here:* the 23 tagged print sites behind `NODE_ENV`, the NOTE lines that state a
degradation, the four `netEnded` degradations and the engine's own `onDegrade` lines → the door; the stack's verb
(`actingNow`) and the page verdict `blocked` / `hidden`; the nets' tally and the `guarantee` trace kind; `pulse.stories`
→ the session ledger → `diag trend`; `storyBookGuard` (a duplicated / family-less / never-opened id, `design(` outside
its setting); `docs/claude/diagnostics.md` § 2.4; the page verdict over the OWED spells only (the due counts owed time,
its page is judged over the whole life — one window for the ledger and the book, `pageVerdict`); a rebuild's leave told
apart from the player's (`host-gone` by `session-rebuild`, today `cut left`); a guard's `transfer:touchdown` ceiling
carrying the tail of the story its token was a unit of (today the guard's line and the story's own `safety` line are
two records). Of #161 itself: **which verdict refused the shelf card** in 602 / 682 is now in the due line's words —
the first red run names it; the `covered` road is told where the player is next (the card-reaction stage); closed when
the field's road is green at ×1 and ×3 on the box and the replays of
`ap0:602` / `ap0:682` in a real browser show the class told with no line. *The bottle* holds no replay of the road
yet: no fixture stands inside «Фора»'s window, and the bottle's own game 602 deals other preludes (its random two are
seeded per walk) — the logical half is held by the unit spec over the real book, ledger, stack and engine; a fixture of
the window (`generate.ts`) makes it a bottle replay.

**STAGE 1 — EXIT REACHED 2026-11-20 04:19 UTC.** The stage's number is met on ONE commit (`ab6ad53eba`): the
perturbation matrix — CPU ×4 · ×6, the net at 400 · 1500 ms, a reload, two windows, a hidden tab, plain — × 3 seeds ×
606 tables in a real browser, **0 defect records in each of the 24 cells** (§4, the matrix's row; fifteen cells on
CI, nine on the box at the same commit). What it took is §4's rows of 2026-11-17 … 19: bounds read on the clock of
the thing they bound, tiers decided by who OWNS the wait, a starved page as a state the judges know. «No GPU» is
CI's own condition (its runners have none); the box's nine cells are the GPU's half.

**STAGE 2 — EXIT REACHED 2026-11-23 20:13 UTC.** «Who serves the question» is ONE total function, the surfaces, the
pad's ladder and the bar are derived from it, and the nets that judged a second opinion are gone or observers: the
screen shadow observes, the start's two timers became the opening's and the strand's doors by level, and behind a
finished frame stand its owner's doors by level and nothing of seconds — the stale free-turn reaper is deleted, the
ghost's teardown is the debt's own door. CI's verdict on the head that carries the last of it (`af6a97cc9c`): **the
whole e2e suite green — run 45242383549, 1 497 passed · 5 skipped · 0 flaky, twelve shards and the burn-in; not one
line of `start-shadow` · `start-stranded` · `workspace-stall` (no ghost torn down anywhere), a debt reads «ghost» only
under a scene that is playing (616 ms at the longest, every one `busy[…]`), not one quiet beat; the freeze gate green
on both seeds (45242392823), and again one commit later with the beat law in it (45244613479).** The box's two-seat
pass on the same code is walking (`fzz-fz3-duo` → net 400 → CPU ×4). What the stage's literal row promised and did NOT
build, said plainly: «owed steps as children of their frame» — not planned (the decision of 2026-11-22): the ghost
TEST stays a sampled predicate, asked by one door, under quiet.

**STAGE 2, STEP 0 — the function exists, and nothing reads it yet (2026-11-19; the owner: «не простаивать, пока идут
прогоны» — while stage 1's matrix runs by itself).** The stage has two halves, and only the first may land before
stage 1 exits: the second changes what mounts, and the confirming pass must measure ONE code.

- **The map of today's decision** (read 2026-11-19, a working file `tm-fz-tools/stage2-shell-map.md`): who serves a
  question is decided in ≈ 25 computeds of the shell's controllers (each surface's own `v-if`), re-derived by the
  pad's ladder (33 ordered rungs) and twice by the command bar (≈ 35 and ≈ 60 ordered branches), and checked from
  outside by three nets. The copies are ALREADY apart: the pad and the bar write the task host's condition with half
  of the terms its own `v-if` has (`taskHeldForWorkspace`, `effectDecisionOwnsPrompt`, … are missing — the pad can
  go to a host that is not rendered); the bar and the pad order the composites differently; `corpFirstActionOpen`
  stands above the prompt surfaces in the pad and below them in the bar; `.con-sheet` is reached by elimination; a
  `composite` and an `unknown` prompt have NO surface at all.
- **`src/client/console/servingOwner.ts` — `servingOwnerOf(facts)`: ONE owner, at most ONE hold, never nobody.** The
  screen shadow's table (`screenDirector.ts` `EXPECTED` — sets of owners a suite of runs observed) narrowed to a
  decision: where a row holds two owners, the fact that chooses is an input (`effectDecision`, `draftFrame`,
  `draftClaims`, `startFlow`, `resolutionDraw`); a frame that EARNED the kind answers before the kind's row; a step
  of a flow stands in that flow's zone (for the kinds that can be a step — the shadow's `HOSTABLE`); the holds have
  ONE order (the player's park · the board under the task's own placement — an owner, not a hold · a scene · a claim
  whose zone is not standing · an admission block), and a hold never changes WHO serves.
- **`tests/console/servingOwner.spec.ts` — the stage's exit spec, already exhaustive:** every shape of a question
  (`Record<TaskKind, …>` — a new kind fails the build) × every choosing fact × every hold, ≈ 1.6 million points:
  total; a REFINEMENT of the shadow's table (the function never names an owner the evidence does not allow — the
  spec caught two rows written from the code's words instead of the evidence: a resolution's draw is the SAME
  surface hosted by the sitting, not the Parliament's; a colony bonus is never a step); one order of holds.
- **Next, in this order:** ① THE MEASURE — the leak detector's pass computes `servingOwnerOf` beside the shadow's
  verdict and counts agreement with what is PAINTED (stats only: no line, no behaviour — `__conServingOwner()`; the
  monkey's coverage harvest sums it), until the function agrees with the screen on every settled look of the 606
  tables — a disagreement is a bug of the function or an ambiguity of today's shell, and each is read; ② the pad's
  ladder and the bar READ the function for their prompt rungs (the copies become one — the first behaviour change,
  after stage 1's exit); ③ each surface's `v-if` becomes `owner === X && serves`; ④ the three nets are switched to
  observers, then retired (stage 7's rule: by evidence).

**STAGE 2, STEP ① — THE MEASURE, as it reads 2026-11-19 02:10 UTC.** The counter rides the leak detector's pass
(`servingOwnerMeasure.ts`; the walks carry it, `monkey-report.mjs` prints «THE ONE FUNCTION AGAINST THE SCREEN»).
What each round of disagreements taught the function — every one a fact today's shell knows in some OTHER copy:

| Round | Where | Looks | Read | What the function lacked |
| --- | --- | --- | --- | --- |
| 1 | the bottle, 4 tables | — | 1 EXTRA | admission is a DOOR, not a presence — a workspace whose frame stands is not held at it (`frames`) |
| 2 | the bottle, tables a–h (174 walks) | 475 | 5 MISS, 2 pictures | the draft's door is the announce's (its admission is the section's); a screen being handed over to the owner is a hold of the owner (`handoff`); a phase root is never a step in somebody's zone; the park (a parked workspace that serves) and the yield to the board |
| — | **CI, a real browser: `fz3` · `reload`, 606 walks** (run 44432972892, on round 1's code) | 3591 | agrees 28.1 % · held as said 66.5 % · MISS 3.7 % · EXTRA 1.7 % — 11 pictures | 6 of the 11 were round 2's; 3 were the MEASURE's own (a step in a flow's zone is seen by the probe as its HOST; the board always paints — a held board is held as said); 2 were new ↓ |
| 3 | the bottle, the 13 tables of those pictures | 747 | **0 MISS · 0 EXTRA** (plain); 525 looks, 0 · 0 (with reloads) | THE PLAYER'S OWN LOOK OVER A LIVE PLACEMENT (`lateral` — the hand opened over the cells: the board waits for the player); a step the function holds for its host's own beat is held WHILE that host paints (the sitting's ask waiting for the field — the very state of issue #70: the pad's press goes to nobody there, by the beat's design) |

**The second reading in a real browser — CI `fz1` · `duo`, 606 walks, on round 3** (run 44447967288): 3538 looks —
agrees 42.3 % · held as said 57.5 % · **MISS 0.1 % (4 looks) · EXTRA 0.1 % (3 looks)**, four pictures (it was 5.4 % in
eleven): a parked draft / a parked first action that still PAINT (`EXTRA:aside` — the measure reads a parked root's
`v-show`; to be read by the facts each kept picture now carries), and the Parliament not yet painted under
`admit:card-arrival` / an animation hold (2 looks each). The bottle's whole plain pass on the same code: 3296 looks —
2 MISS · 0 EXTRA.

**The third — CI `fz3` · `duo`, 606 walks** (run 44454977625; 0 defect records, the gate GREEN): 3619 looks — MISS 1 ·
EXTRA 53 (1.5 %), four pictures, each printed with its facts. Three are ONE thing — «set aside» said of a workspace
whose frame is on the live stack and paints (the shadow: `agree:table`): ROUND 4 — set aside holds an owner the
player is AWAY from, never the workspace they stand on. ⚠ For the wiring: `consoleState.task.deferred` does stand
for seconds over the surface that answers (the record is taken up «on-its-surface» late or not at all for a
workspace) — when surfaces are DERIVED from the function, «aside» has to be exact, so that take-up is the
record's to make at the frame's entry.

**The fourth — CI `fz0` · `hidden`, 606 walks** (run 44462057391, round 3's code; 0 defect records, the gate GREEN):
**4248 looks — MISS 0 · EXTRA 0.** The first whole cell of a real browser on which the function and the screen agree
at every look.

**The fifth — CI `fz0` · plain, 606 walks, on the exit commit** (run 44488402026; 0 defect records, the gate GREEN):
3408 looks — **MISS 1 look · EXTRA 0**. The one look: the Parliament's door a second from opening (`frames []`, the
shadow `held:admit:card-arrival`) — a surface mounting ACROSS a look. The stage's own words are «every SETTLED look»,
and one look alone is not one: **the measure counts the first look of a disagreement as `unsettled`**; the same
picture on the very next look is the disagreement (`servingOwnerMeasure.ts`). **And the fold's witness said nothing
in this cell** — 606 walks on a page that paints, `arwind-chairman-quest-solo` among them: the Parliament leaving
the stack under a flying token (§ 4, issue #72) has been seen only on the page BEHIND so far; the cpu cells decide it.

The next reading is the matrix's own (the nightly runs on `main` carry round 4; the confirming pass stands on
`fz/stage1-exit` and carries round 3). The wiring (②) does not
start before the function reads 0 · 0 on a whole cell AND stage 1 has exited.

**STAGE 2, STEP ② — STARTED 2026-11-19 night (the owner: «продвигаться по имплементации этапа 2»; the confirming pass
of stage 1 stands on its own branch, so `main` may move).**

- **②a — the first copies became ONE** (`94f1df12f2`): the task host's input condition stood written out in the
  pad's ladder and twice in the command bar, «to be kept in lock-step» with the template's `v-if`.
  `routerController.taskHostOwnsInput` is that condition, once; the template's `taskHostRendered` is it AND the holds.
  No behaviour changes.
- **The pad's own measure** (`5063e07bbb` — `servingOwnerMeasure.measurePadPress`; the ladder is `routeIntent`, each of
  its ≈ 50 rungs names itself): at every press the function is asked on the facts as they stood BEFORE it, and the
  rung that took the press is read against the answer — `pad-agree` · `pad-held` · `pad-look` · `pad-beat` · `pad-MISS`.
  **Its first reading** (the bottle, 13 tables, 333 presses under a question): the owner's rung 25.5 % · under a hold
  60.1 % · the player's own look 14.4 % · another rung **0**. What it taught before any rung was rewired:
  **the ladder has two halves** — the views the PLAYER opened over the question (the inspection, a card's zoom, the
  wheel, the journal, a sheet read before choosing a cell) and the game's absorbing beats stand ABOVE whoever serves,
  by design; the function needs no word for them. So the wiring's shape is `looks → beats → the function's owner →
  free navigation`, and only the third band is derived. (And one fact: a SHEET over a live placement is a `lateral`
  look as a section is.)
- **The pad's first WHOLE reading** (the bottle on `main`, 606 tables, 2026-11-20: 22 995 presses, 2210 under a
  question — the owner's rung 22.3 % · a hold 51.9 % · the player's look 19.7 % · a beat 6 % · **another rung 4**).
  The four presses were two pictures, each a fact the function did not know — **round 5** (`3152f9de1e`):
  **the router's door** (a workspace the router OPENS for a question enters through the arrival chain's `followUp`
  admission beside its own — `ServingOwner.door`: «says parliament, the pad gave the board» was the sitting's door
  behind a card still arriving) and **a flow's steps take the pad** (a workspace that owns the question hands the pad
  to the frames standing above its own — a prelude's colony pick inside the opening: `OwnerNow.steps`). Re-walked on
  the five tables that named them: another rung **0**.
- **THE MAP OF THE HOLDS** (half of all presses under a question fall under a hold, and a `switch` on the owner says
  nothing of them): the verdict keeps WHO took the press — `pad-held:<kind>:<who>`, `own` · `look` · `beat` · the rung
  by name — and the report prints the map by kind. Its first reading (five tables): under a hold the pad is the
  PLAYER's — their look, a beat, the section or the sheet they stand on; no prompt rung. If the whole reading says the
  same, the derived ladder is `looks → beats → (the owner SERVES ? its rung : the player's own surface)`.
- **THE BAR AGAINST THE PAD** — the second copy measured directly: each of the 57 branches of
  `commandBarController.commands` names itself in the pad's vocabulary (`noteBarRung`), and at every press the branch
  the bar stood on is read against the rung that took the press — `bar-agree` · `bar-look` (a view the press opened,
  or one with a strip of its own) · `bar-beat` (a beat absorbed under a standing bar — read by its pairs) ·
  `bar-APART:<bar>><pad>` (the two copies apart). Stats only.
  (`74adbcd57c`: a press that OPENS a view — `info:open` — is told from a view that STANDS; a standing view the bar
  does not stand on is `bar-APART`, never a `look`. Only a view with a strip of its own — the card viewer, a toast —
  is excused.)
- **THE SURFACES' OWN CONDITIONS against the function** (`c04e738e2a` — the measure step ③ needs): the thirteen
  conditions the prompt band reads (`deckPickServing` … `taskHostOwnsInput`, `corpFirstActionOpen`) are read on every
  look of the leak detector's pass, ALL that hold at once (the ladder stops at the first): `flag-agree` ·
  `flag-held` · `flag-MISS:<owner>` · `flag-EXTRA:<why>:<flags>` (a condition that holds with no surface the function
  gives it — two answers to one question). First reading: 146 looks, MISS 0 · EXTRA 0.
- **THE BAND, DERIVED** (`eb06bcb112` — the last measure before the swap): `derivedBandRung` is the switch itself,
  written as a pure function of the function's answer — `own:<rung>` · `step` · `ws` · `held:<kind>` · `free` — and at
  every press its ONE word is read against the rung the ladder took: `band-agree` · `band-above` (a look, a beat) ·
  `band-APART:<derived>><rung>`. First reading (five tables, 193 presses): APART 0.
- **THE RULE OF THE SWAP:** the switch replaces the ladder's prompt band when `band-APART`, `pad-MISS`, `flag-MISS`,
  `flag-EXTRA` and `bar-APART` are ZERO on the whole bottle (606 tables) AND in a real browser (the monkey on `main`,
  one whole pass) — or every pair left is read to its cause and written here. The pad goes first (it asks the
  function at the press — no cache); the bar and each `v-if` read it through a computed, so their facts must first be
  REACTIVE (invariant 17) — that is ③'s own work.
- **② THE PAD — SWAPPED** (`5ef9fc0fe2`, on `main` with `d27953d3f7`): the ladder's prompt band reads
  `servingOwner.bandRungOf` at the press (`promptBand.promptBandOf`) — the surface the function names takes it, the
  others yield; where it names none that stands the ladder's old order routes the press and SAYS so
  (`band-fallback`). Read whole: the bottle — 22 995 presses, fallback 40, every one a workspace root under «nothing
  asked»; a real browser — 23 156 presses, fallback 13, the same.

**STAGE 2, STEP ③ — THE PROMPT SURFACES ARE DERIVED (2026-11-21).** What had to be true first, and what the readings
taught on the way:

- **Round 6 of the function** (`d27953d3f7`, from the real browser's first reading of all five measures — the
  nightly monkey, 606 tables: screen MISS 0 · EXTRA 0, LATCH 0): **the client's own question** (`client` — a standard
  project's price, a law's «where»: the task host's, with no door) and **the opening that yielded its scene**
  (`startYielded` — it still owns its question, and waits). The exhaustive spec walks both (≈ 4.7 million points).
- **Three places the bar and the pad parted — each a promise the pad did not keep, each fixed in the product:**
  Information Mode over an external draw (the bar showed the draw's verbs); a journal left open when the draft
  arrived (it kept every press under the draft's bar — the draft and an external draw now close it); RT in the
  finale under an open sheet or the inspection (it began the FINISH nobody was shown — the rung stands only where
  the board's bar offers it).
- **The answer lives in the router** (`dc51335ecf`): `questionNow` (the client's question, else the server's),
  `questionFactsNow`, and the ONE answer in two layers of one function — `promptOwnership` (everything but the
  opening's yield: what a prompt surface reads; the start's own visibility reads the prompt surfaces, so this layer
  never reads it back) and `servingOwnership` (the whole). `ownerServes(owner)` is the word; asked while the answer is
  being decided it names the cycle (`serving-owner:cycle`).
- **THE SWAP** (`fz/derive` → `main`): the ten prompt surfaces — the task host, the decision, the WGT panel, the
  production loss, the deck pick, the Venus bonus, the spend-heat lanes, the Ares thresholds, the bot's attack, a
  corporation's first action — each is now «its prompt is CLASSIFIED (what would be drawn) ∧ `ownerServes(<owner>)`».
  **The mount, the pad's rung and the bar's branch read the SAME computed** (`taskHostOwnsInput` IS
  `taskHostRendered`). A surface can only stand where the function says its owner serves — never beside another.
  The facts learned what the old conditions knew: the Venus bonus's own door; each row's own «is it the opening's?»
  (`corpFirstActionInStartFlow`, `startPlacementOrderOf`); the WGT beat whole (`closing` as well as `holding`); **the
  claim that holds is the owner's own** (one OR over four waits held a resolution's deck pick behind the HOST's wait
  for the sitting's field — the derivation's witness named it on its first walk).
- **Round 7 — a frame that EARNED a kind a prompt surface draws HOSTS that surface** (the swap's first e2e on the
  box — ninety-six tests over the prompt surfaces, one red: Helion's heat payment after a research buy never rose).
  «The frame that earned the kind answers before the kind's row» is true where the row is a WORKSPACE's (the colony
  resolution's discard); a kind the task host or the deck pick draws is still drawn by it, in the earning frame's
  zone — the draft's pay slot, the Hydronetwork's bonus pick — a phase root too, where the stack names no host.
- **THE LAW IS LOUD — four doors:** a settled look where the function names an owner whose surface has nothing to
  draw is `[invariant] serving-owner:unserved`; a prompt surface standing that it does not name is
  `serving-owner:second-surface`; a fact that reads a condition derived from the answer is `serving-owner:cycle`;
  and **the cache is AUDITED** — once a second a fresh answer is read beside the one that stood at the last reactive
  edge, a move with no edge is `serving-owner:latch` (with the facts that moved) and an epoch re-asks the function.
  ⚠ NOT `reactivePredicate`: its witness reads the predicate synchronously at every reactive edge, mid-write, and this
  predicate reads half of the shell's computeds — the Pluto discard walked past its own reveal (eight specs red on the
  branch, thirteen of thirteen green on `main`'s head: an A/B on the box; the lesson of 2026-11-03 paid twice).
- **THE GATE HOLDS THE LAW** (`monkey-report --gate` — the nightly monkey, the freeze gate): `MISS` · `EXTRA` ·
  `pad-MISS` · `band-APART` · `bar-APART` · `flag-MISS` · `flag-EXTRA` · `edge-LATCH` above zero fail the run by name.
- **The swap's own witness:** the old conditions are kept ONE cycle, read by nothing but `noteDerivedRender` — every
  span in which a surface stood by its old condition and not by the function's word (or the other way) is counted and
  said into the waiting room (`[net-ended] derivation:<surface>:<side>`, tier info), so the whole e2e suite reads as
  what the swap changed. Before the swap: the bottle 606 tables — 0 spans; a real browser — only the deck pick's
  outgoing beat (which stands by its own hold, as designed).

**STAGE 2, STEP ④ — THE NETS (the rule is stage 7's: 0 fires over the matrix AND a law that closes the class).**
No line of `screen-shadow`, `start-shadow`, `console-leak-detector` or `start-stranded` — at any tier — stands in the
matrix's cells, in the nightly's real browser, or in the bottle's whole passes.
- **The screen shadow is an OBSERVER:** its one armed verb (`announce` — the blind announce) is closed by the announce
  machine's own bound (architecture v2, L4: a beat pending 15 s runs the plate's door), so
  `SCREEN_CURE_DEFAULT_ARMED` is empty — the shadow names what it finds, the arbiter's rung may still run its plan,
  a stand arms a verb by the URL as before. The leak detector's `STRANDED` / `COVERED PROMPT` only ever spoke.
- **The start shadow stays armed.** «Which STAGE of the opening» is not this function's question — the start is ONE
  owner here, and inside it stands its own director (`startDirector.ts`: a dozen latches, a shadow that acts). No law
  closes its class yet; deriving the opening's stage from its director is the stage's open tail — **2b**, below.

**STAGE 2 — WHERE IT STANDS.** Done: the function total and exhaustive; the pad's band, the bar's prompt branches and
the ten surfaces' mounts derived from ONE cached, witnessed answer; the screen shadow an observer. **Open — 2b: the
opening's own stage** (`consoleStartState.serves` and the yields, by `expectedStartOwner`), after which the start
shadow and `start-stranded` retire by the same rule. The workspace ROOTS (the draft, an external draw, the endgame,
the start as a whole) stand by their FRAMES — the stack's law, not a `v-if` to derive; the band's fallback rows that
are left are exactly those.
**LANDED 2026-11-21 — `main` `4c8d713f58` (v1.2.3394), and CI's verdict on it:** the whole e2e suite green (15 / 15
jobs — run 44934062542), the freeze gate green (44934065452), the real-browser monkey green on `fz1` (44934068038);
before the landing, on the branch: the gate's law at zero over 606 walks in the bottle and in the real browser (MISS 0
· EXTRA 0 · the pad on another rung 0 · derivation spans 0 · LATCH 0 · band APART 0 · bar APART 0). The legacy
conditions kept as witnesses (`*Legacy`, `noteDerivedRender`, the `derivation:` lines) go at the next cycle.
**What is still open of the stage's literal exit, said plainly:** *2b* — measured in the real browser too (the CI
monkey, 606 walks: 1512 judged states of the start, agree 231 · apart 35 · held 75; every disagreement the director
would act on is closed by the latches within 37 ms, one hosted step's leave at 154 ms; none reaches a net) — the swap
of the start's nets onto the motion's clock waits for the same spans read over the whole e2e suite (the fixture files
them on CI now); and *S5-rest* — owed steps as children of their frame (the ghost test, the forced teardown and the
stale free-turn reaper retire with it), a redesign slice of architecture v2 that this program has not started.

**STAGE 3 — EVERY WAIT BOUNDED AND OWNED, STATICALLY (2026-11-21).** The stage's three numbers, and what holds each:

- **`kernelCoverage` = 0** — raw timers / frames outside the kernel: at zero since architecture v2's perimeter, held by
  its ratchet. Its list «not a flow» (a flag-carrying module with no run of its own, each row with its reason) is
  four rows; a row whose module got a run leaves (`kernelCoverage.spec` ④).
- **A wait on a reactive condition is a node of the wait graph** — `waitGraphLaw.spec`: a one-shot watcher, or a
  promise over a watcher, stands in sight of `beginCeilingWait(` / `.guarantee(` / `.wait(` / `deferSceneReveal(`.
  One wait stood outside it (`consoleParliamentFlow.whenParliamentSurfaceGone` — now the ceiling wait
  `parliament:surface-gone`, 6 s on the motion's ceiling clock). At zero.
- **A FLAG IS ITS RUN'S LIFE** — `createFlowRun(label, {flag})` (`session/flowRun.ts`): `begin` raises the flag, the
  scope's END lowers it — the flow's own end, a new run over it, the game screen leaving, the run's ceiling — and
  LAST, after the module's recovery (every abort begins `if (!state.active) return`). What it replaced: `state.active
  = true` after `run.begin()` and `= false` in every exit path, where the path that throws before its lowering line
  leaves the flag up for good (the audit of 2026-11-15: each of the nine view scenes could stick so). Two guards:
  - `sceneFlagLaw.spec` — read off `components/viewScenes.ts`: no scene writes its flag by hand, the flag its
    predicate reads is a run's, and the hold's `expire` ends the run in a `finally`. A scene added to the list is read
    at once;
  - the debt ledger's row **`flag-by-hand`** (`architectureDebt.spec`: `<x>.active|live = true|false` in a module that
    owns a run) — frozen at 57 writes in 20 modules, **0 since 2026-11-21**, held there by the baseline.
  What the conversions found on the way: three recoveries that could throw before the flag fell (the trade's abort
  releasing held rows, the colony build's teardown, the played cards' return releasing the withhold) — each now ends
  its run in a `finally`; a track move awaited bare; and four flags that are NOT their run's whole life (the
  Hydronetwork's glide, the played cards' flights, the discard STAGE two drivers play on, a foreign tile's proxy) —
  each a run of its own, so it is a scope the tree names and the session's end takes down. A scene that only moves
  (the energy conversion, the hazard cleanup) also carries the kernel's own ceiling (`ceilingMs`, twice the hold
  registry's); a scene that lawfully waits for the player carries none.
- **What the law does NOT cover, said plainly:** the 31 runs DERIVED from a state record (`deriveFlowRun` — a phase
  machine several writers move; the run follows the record, by design). Their end stands on two other laws: the
  session's edge on the module-state guard (every record is a declared `sessionState`), a wedge inside a session on the
  hold registry's `expire`. And structural item 4's second half — the start scene and the Parliament taken apart like
  the shell — is the open redesign of architecture v2 (`../architecture-v2/PLAN.md` § 0), not this stage's number.

**STAGE 3, EXTENDED — THE BEAT LAW: A PAUSE INSIDE A BEAT IS A DECLARED WAIT (2026-11-23).** The stage's three
numbers are STATIC, and one kind of wait passed all three: a pause a flow gives the player inside a transient beat —
written as a net's timer (`guarantee`) or a controller's own clock. It is «inside the kernel» (the coverage ratchet is
content) and it is no reactive wait (the wait-graph law is content), yet nothing that asks «is anybody working?» can
see it: `flightsInTheAir` reads the wait graph and the kernel's MOTION waits, and a guarantee is neither. Three stood
on healthy tables when the BEAT track first read honestly — the standard project's read of its terminal commit
(304 ms), the action commit's minimum beat, the Hydronetwork's result read (1.07 – 1.23 s) — each cured as it was
found (a `span`, two ceiling waits: `0be1b6082f`, `b8be73721f`, `43dc5a3260`). Every door by level stands on that
reading, so the class is closed by a LAW, not by the next accident:
- **The form is decided: a law of the GATE, not a grep.** A static guard cannot tell a pause from a net's safety —
  both are `guarantee(ms, what, fn)`; what differs is whether `fn` advances a flow, which is the callee's business
  three calls away. What CAN be read exactly is the thing itself: every transient beat, by painted frame, with what
  is in flight under its own frame (`outcomeController.measureStandingBeat`). So `monkey-report.beatLawBroken`: a span
  `beat|<kind>:<beat> · QUIET{…}` whose longest standing reaches the doors' own bar (250 ms — past a hand-off between
  two flights) fails `--gate`, by name, with its tables; `scripts/ci/findings.mjs` files it under a kind of its own
  (`beat-law` — it is no cause class, and a red gate with nothing named would be read as a dead shard). The bottle's
  gate (606 tables per seed, a manual clock: a frame is 16 ms exactly) and the real-browser monkey's both run it.
- **It stands at zero where it is turned on:** the gate's corpora of run 45220700405 — `fz0` 230 spans of a
  transient beat, `fz1` 227: QUIET 0, the gate passes; the box's two-seat pass on `35657c6593` (456 walks) — 213
  spans, QUIET 0; the whole e2e suite of run 45220695930 (1 320 files) — not one quiet beat at ANY duration. The
  positive control is the track's own first reading (the three above) and the spec, which plants their keys.
- **The rule** is in `.claude/rules/console-flow.md` (the frame's section): a read is `await span(ms, flow)` or a
  ceiling wait met on its event — never a guarantee whose callback advances the flow.
- **What the law does NOT see, said plainly:** a pause inside a beat that is ALSO covered by something else in
  flight (a hold of the same scene, the wire) reads `busy` — it cannot be cut by a door either, so it is not this
  class; and the e2e suite's own tests are READ on this track, not gated by it (a span bracketing one long frame of a
  starved runner would read «quiet» in milliseconds — the suite is held by the doors' numbers in frames instead).

**STAGE 2b, STEP ① — THE OPENING, MEASURED (2026-11-21).** The start is ONE owner of the function; which STAGE of it
stands is the start director's word (`startDirector.expectedStartOwner` — pure, of the server's one question) and a
dozen latches' answer (`actualStartOwner`). Two nets stand over the pair, each behind a confirm of seconds — the start
shadow (3 s, then `heal` / `yield` / `release`) and the start watchdog (2.5 s, then `healStrand`). Before a latch is
derived from the director, what the confirms HIDE is read: `servingOwnerMeasure.noteOpeningLook` / `noteOpeningSpan`
— every judged state of the start, and every disagreement and every strand as a SPAN (who was expected, who stood,
what the director would have done AT ONCE, how long, what ended it; the strand with the doors its heal would open —
`ConsoleStartScene.strandPlan`, read through the scene's own diagnostic probe). `monkey-report`: «THE OPENING».
*The first reading* (the bottle, 96 tables of the opening, `fz0`): 356 judged states — agree 166 · apart 23 · held 62
· out of scope 105. Every REAL disagreement the latches close by themselves: 0 – 16 ms for most (the same flush — an
edge-triggered entry that fires a tick after the question), 300 ms for a hosted step's leave under the game's menu,
1.4 s for the corporation's payment under a leaving step; the `held` spans are beats behind their own admission
block (a hero landing, a card arriving, the table answering) — the function's «held», not a disagreement. No span
reached a net. *What it says about the derivation:* the director's word is right at once in every span read; what
differs is the latches' LATENCY (a hand-off the scene plays) — so the derivation is of the scene's DOORS, level-
triggered on the director's word and gated on «nothing of the start is in flight», never of its choreography. The
real browser's reading (the monkey on CI) is the next number; the swap of the three decisions (the paint / yield, the
release, the heal's doors by level) follows it. Until then the start shadow and the watchdog stay armed.

**STAGE 4, STEP 1 — THE WIRE BREAKS (2026-11-21).** «Fault injection for every transport outcome never seen today»
— the submit machine's moves no pass had walked (`sending → failed · refused · silent`, `presenting → failed`; whole
passes stood at 3 of 8):
- `bottleNet.faultNext(match, fault)`: the next matching request breaks as a wire breaks — `network` · `refused` ·
  `stale` (`STALE_PROMPT`) · `error500` · `silent` (lost before the server), and the two a page recovers from only by
  asking again: `lost` (the server MAKES the move, its answer never comes) and `malformed` (it makes the move, the
  answer does not parse).
- the monkey's walk takes a fault as a STEP (`faultEvery`, its own seeded stream; the submit mostly, the poll, the
  view) — recorded, replayed and shrunk like a press; a silence the walk took is waited out. `npm run gate:freeze --
  --guided --fault 6` (a pass of its own: `--write-baseline` is refused — its classes are findings).
- the judgement: the FAULT'S OWN WORD (the page's error line, «the server did not answer») is `info`; the screen is
  judged by what STANDS a minute and the last word after the walk (`BottleLiveness.standing` →
  `fault/standing-screen/<faults>`); what a walk names BESIDE them is the product not unwinding from a broken request.
- `consoleBottle.bottle.ts` § 16: each fault of a submit alone — the machine ends in the state that names it, the
  screen is served, the move was / was not made.
*The first reading* (guided, 54 tables, 114 faults taken): no screen left standing; three classes, each closed with
its law and a replay —

| class | what stood | the law |
| --- | --- | --- |
| `animation-hold/ceiling/parliament-chairman-quest` · `wait-graph/overdue/flow:chairman-quest` | the chairmanship's blocking hold and its node of the graph bounded the wait for the SERVER on clocks of their own (20 s · 30 s under the transport's 60) — a refused / stale / lost answer force-released the flow «without its beats» | a hold stands over what the flow PLAYS (the reading; the office and the step once the answer is in); a wait for the server is the transport's, a wait for the player (the answer handed back) holds nothing — `chairmanQuestDirector`, `chairmanQuestFlow.handedBack` |
| `wait-graph/ceiling/parliament:submit` · `wait-graph/dead-end/flow:chairman-quest` | the section's submit safety counted the server's silence into its 30 s; a submit that did not land was noticed by the safety's next tick, up to 6 s later | the thirty seconds are counted where the wait CAN be mutual (the answer is in, or parked); the section hands the stage back at the transport's own settle (`onSubmitSettled`) |
| `wait-graph/dead-end/question:actionmenu` · `…/surface:card-actions` | a card action's submit lost on the network: the AWAITING HAND-OFF the press had armed stood six seconds over an inert pad, the graph's door re-opened the question by closing the workspace — the configured action gone under the error alert | a press that did not land unwinds what was armed for it AT ONCE — the hand-off's wait declares its unwind beside its arm (`onPressUnlanded('awaiting-handoff', …)`) |

One family: *a wait armed for a press, bounded by a clock of its own instead of the press's own end.*

*THE WHOLE PASS* (`gate:freeze -- --guided --fault 6`, 606 tables, 1375 faults taken, 42 min at five shards): **no
screen left standing** (`fault/standing-screen` 0, no episode never cured) and eleven classes the baseline does not
hold. Nine are that family again, in what WAITS FOR THE ANSWER — closed in one commit, with replays:

| class | what stood | the law |
| --- | --- | --- |
| `wait-graph/dead-end/claim:hand` ×12 · `claim:start` ×6 · `claim:card-actions` | an outcome's claim is placed at the submit and waits for the answer's artifact; a press that did not land left it `awaiting` to its 20 s safety, and its fall then read as a FINISHED flow — the workspace folded under a player re-doing their move | the press's own unwind releases the claim at once (`unwindUnlandedClaim`) and the release says why (`workspaceOutcomeState.lastRelease` = `press-unlanded`): the one fall no host concludes on |
| `workspace-outcome/host-gone/card-actions/draw-pick` ×4 · `…/draw` | under a request the server never answers, the hand-off's private six seconds CLOSED THE LAYERS (the player on the board with a submit in flight, the claim orphaned); the claim's own twenty would have let it go under the same silence | the server's silence is the transport's to bound: the hand-off's expiry, the claim's safety and the claim's node of the graph stand down while the request is on the wire unanswered |
| `wait-graph/dead-end/question:actionmenu` · `…/surface:card-actions` ×5 | an answer that ARRIVED and would not parse: the move was MADE, but everything was unwound as «did not land» — the stage stood «Выполнение» with nobody left to fold it | the pass says which way the press did not land (`UnlandedPress.answered`); what waits for the answer declares itself (`onPressUnanswered`) and is unwound only when no answer is coming — the re-fetched view is the answer by another road |

*Open rows of the pass* (five tables, all under a server silent for the transport's minute — the same law, three more
registries): `wait-graph/overdue/surface:parliament` (a frame's `executing` beat keeps the graph's 12 s over a submit
on the wire) · `animation-hold/ceiling/parliament-reward-owed` and `wait-graph/overdue/admission:host:presentation`
(a hold's 35 s ceiling over the same silence) · `wait-graph/ceiling/external-draw:prompt-moved` (a 1.5 s grace for
«the server moved off the prompt»). The rule to carry there: *a bound over a wait for the server is the submit's own
settle — the graph's overdue judge, the hold registry's ceiling and a ceiling wait whose target is the server do not
run their clocks while the request is on the wire unanswered.*

**STAGE 4, STEP 2 — WALKED OR DECLARED, the instrument (2026-11-21).** The stage's number is «machine moves 100 %
walked-or-declared; flows 100 %». What it needed before it could be read:
- *a move is a REGION's move* (`monkey-report.regionMoves`): for a machine of orthogonal regions (the claim: stage ×
  beat × arrival × host) the explorer's universe was their PRODUCT — 242 «moves», nine walked, a number nobody could
  read. By region the claim has 17 moves and the four machines 83.
- *the union of the passes* (`scripts/kernel-walked.mjs`): every pass's directory at once — plain, guided, reload,
  the hidden page, the broken wire, each seed, the real browser's — against a ledger of declared reasons
  (`tests/client/bottle/kernelUnwalked.json`, `--write`; `--gate`). Over every bottle pass on disk: moves 33 of 83
  (submit 7 of 8 since the fault pass — the eighth, `presenting → abandoned`, needs a presentation that never ends),
  flows 158 of 285, frames 11 of 13.
- *the suite is the corpus:* a blind walk's sixty presses open half the declared flows — in the real browser exactly
  as in the bottle (the CI monkey's 606 walks: the same fifty scenes never opened). On CI every e2e test now marks
  the kernel's coverage and files it beside its cause classes; the ledger is written from the suite's run.
- *what the unwalked moves are:* the claim's are its own BOUNDS (`live → released` by its safety, `host: bound →
  orphaned`, `stage: awaiting → held`) — failure paths only a fault walks, and the fault pass now does; the frame's
  are pairs of an any-to-any machine the product never makes. The frame machine's protocol is to be written down as
  the set the product walks (an off-protocol move is then a line, not a silent permission) — the next step.

**STAGES 3 · 2b ① · 4 ①② — LANDED 2026-11-22 with CI's verdict on the branch** (`fz/s4` @ `5aff076067`): the whole
e2e suite green — 12 of 12 shards + the burn-in of the changed specs (run 44954171031), the freeze gate green
(44954173712), the units green (44954176303). The e2e run carried the kernel's coverage for the first time
(`e2e-cause-classes-*`): the ledger of declared moves and the reading of THE OPENING over the whole suite are read
from that run's artifacts — the next step of stage 4 and of 2b.

**STAGE 2 — THE WHOLE SUITE'S READING (2026-11-22; e2e run 44954171031 — 1 502 tests, 8 345 presses, 4 253 looks).**
The monkey presses at random; the suite walks what a monkey never reaches (the Hydronetwork's picks, the campaign,
every start). What the function's measure says there:
- *the conditions:* agree 3 010 · held 1 197 · **MISS 0** · EXTRA 13 (the legacy witness of the deck pick against a
  mount the function now holds behind `admission:played-hero` — the derived answer is the stricter one; the witnesses
  go at the next cycle);
- *the band, derived:* the ladder took the derived rung 6 090 · its upper half 2 196 · FALLBACK 38 (the workspace
  ROOTS — the start, the draft, an external draw: they stand by their frames, as §«where it stands» says) ·
  **APART 21**, and the bar **APART 21** — every one of the 42 ONE branch of the ladder: the Delta instruments' (the
  stage-reward pick, the espionage / blockade pick, the blockade's execution, a hydro frame over the hand) handed the
  press to the track's section and never NAMED its rung. Named by the bar's own cases (`deltaPick` · `deltaReward` ·
  `handCovered` · `section:hydro`), main `bfc748ac35`; the night's e2e reads it at zero or says what is left;
- *the edge:* LATCH 4 of 4 253 looks, all `choice:contextual` with «+ scene hand-pick» — a look taken inside the tick
  in which a client pick opens (its flag is reactive; the once-a-second invariant `serving-owner:latch`, which reads
  after the flush, never fired: e2e would be red);
- *the opening (2b):* 7 016 judged states — agree 1 221 · apart 208 · held 561 · out of scope 5 026. **The start's
  two nets: 0 fires in 1 502 tests** (and 0 in the CI monkey's 606 walks). Of the director's three cures, `heal` and
  `yield` were never the answer to a span at all; `release` 45 times — ≤ 72 ms for forty (the same flush), 307 / 919
  / 1 262 ms for five (a hosted step still leaving under the game's menu); the longest disagreement with no cure and
  no hold was 2 939 ms, 61 ms under the shadow's confirm — **the bonus action's trip to the board** («Фора»), which
  the table read as «expected the bonus stage, on screen the game»: a finding three seconds into every trip a PERSON
  makes. It is `trip` now — the start's own hand-over, never judged (`startDirector.actualStartOwner`). A strand rose
  and cleared by itself 58 times, the longest 1 261 ms (the watchdog confirms at 2 500).
*What the reading settles:* the director's word and the latches part only for the length of a hand-off the scene
plays, and every such span is short of the nets by a factor of two or more on CI's machines. *What it does not:* the
three doors (the paint / yield, the release, the heal) are still opened by latches on an EDGE, with the nets behind
them — «impossible by construction» needs them level-triggered on the director's word and gated on «nothing of the
start is in flight», and a hosted step that STANDS (not leaves) under the game's menu is the case to design first
(today the shadow would end the start under it after three painted seconds). That, and S5-rest, are the stage's
open exit.

**STAGE 2 — THE LAW'S FIRST RED, AND THE NIGHT's READING AT ZERO (2026-11-22).**
- *The night's e2e on `main` `a85c1efa50` (run 44998610817, 1 502 tests, 8 354 presses):* band **APART 0**, bar
  **APART 0** (were 21 + 21 — the one unnamed rung), conditions MISS 0, no move off the frame's protocol, no flaky
  test. What the measure still counted: FALLBACK 40 and EXTRA 11 — both closed below.
- *The one-owner law's first red — issue #84* (the nightly gate, seed `fz1` · `venus-l1-shade-start`:
  `pad-MISS:section:board`). The function said «the start serves, no hold» and was right. An opening entered past
  its summary has no lifetime hold (module state; a reload wipes it too): between a prelude's play and the next «pick
  a prelude» the question is held behind the play's presentation, the admission-gated `startTask` is nothing, and the
  scene — on screen over its own question — «served» nothing: RT opened the board's wheel under the queue.
  `startController.startQuestionHeld`: a start whose FRAME STANDS keeps serving a start question that is merely held.
  A replay of the gate's own walk holds it; the gate on `fz1` in the bottle: 606 walks, 23 119 presses — MISS 0 ·
  APART 0 · LATCH 0 · EXTRA 0. *What the red teaches:* the law is alive — it named, by a measure nobody had to read, a
  press that went to the wrong place for the length of one beat.
- *FALLBACK → the stack's word.* All 40 «fallback» presses were ONE case: the function names nobody (nothing asked,
  or the owner waits) and a workspace ROOT stands — the opening, the draft, an external draw. Whose press it is among
  the roots is now the STACK's word (`promptBand` `rootNow` — the topmost root on the live stack), never the order
  the ladder was written in; the ladder's order is left only where neither the function nor the stack names a rung
  that stands (the row is to read 0 over the suite, and then the `stands` table goes).
- *The swap's witnesses are deleted* (`*Legacy`, `noteDerivedRender`, the `derivation:` lines): one cycle of the
  whole suite and of the gate at zero difference spans is what they were kept for.
- *The doors, measured* (`servingOwnerMeasure` — the DOOR track): while the director would act (`heal` · `yield` ·
  `release`), what is IN FLIGHT is read every frame off the wait graph — each wait that stands for a motion or for
  the server, plus the wire. `…· busy[<waits>]` is a beat with an owner; `…· QUIET` for N ms is N ms by which a door
  opened on the director's word would go before the latches do.

**THE DESIGN OF THE LAST STEP — LEVEL DOORS, ONE CONSTRUCTION FOR BOTH OPEN ITEMS.** The start's nets (2b) and the
conclusion's nets (S5-rest: the ghost test, the forced teardown, the stale free-turn reaper) are the same shape: a
decision that is RIGHT as a pure function of the applied view and the stack («the game proper asks and the start
stands alone» · «the free turn is asked and a committed frame that does not serve it holds nothing»), executed today
by an EDGE somebody must remember to fire — and, behind it, a net on a clock of seconds that samples the same
function and acts when the edge was missed. «Impossible by construction» is the decision executed by LEVEL:
  1. the decision's function stays what it is (`startDirectorCure`; `conclusionFacts` → dismiss);
  2. its door opens the moment the function says so AND nothing is in flight — and «nothing is in flight» is not a
     list kept by hand: it is the wait graph (no node that waits for a motion or for the server), which stage 3 made
     complete by law (every wait bounded and owned, `flag-by-hand` 0);
  3. the net behind it keeps its clock for one cycle as a COUNTER («the net acted where the level door had not»), read
     over the suite and the gate; at zero it is deleted — stage 7's rule, with the law in place.
What has to be designed before the doors move, each from the DOOR track's reading over the whole suite (the e2e run
on `6af64736d8` files it): (a) how many frames of QUIET a door waits (the latches' own doors act in the tick the
state rises — the first reading, 16 opening tables: every `heal` span QUIET for 0 ms); (b) the one state where the
function is right and the level door must NOT act: a hosted step that STANDS under the game's menu for the player to
read (it is the player's time — the function must say so, as it does for a parked task and a player's own look, before
`release` is a level); (c) for the conclusion: the same track over its candidates (`[workspace-stale]` is red in
every e2e spec and `ghost-forced` is a defect class — both at 0 over the matrix today, which is the evidence half).
*S5-rest, said plainly:* the conversion of the four owed steps into scope children was sized again — `followUpStepOwed`
is already a pure derivation of the applied view (a child scope mirroring it would have to be opened synchronously
with every dependency, or the conclusion reads the structure a flush before the mirror — the very gap the hold
closes); the level door above reaches what the conversion was for (the three nets with nothing left to catch) without
turning a derivation into a lifecycle. The structural mirror is therefore NOT planned; the item closes with the
conclusion's level door.

**STAGE 2b ② — THE OPENING's DOORS OPEN BY LEVEL (2026-11-22).** The DOOR track, read where it counts — the real
browser, the e2e run on `6af64736d8` (1 376 tests of 11 shards; the twelfth lost its browser's download) — and the
gate's 606 walks in the bottle:

| the state the director would cure | QUIET (nothing in flight), the longest | what ended it |
| --- | --- | --- |
| the game asks, the start stands EMPTY (`release`) | 57 ms in the browser · 16 ms in the bottle | the scene's own release beat |
| the start's own question, nobody serving it (`heal`) | 13 ms · 0 ms | the scene's own door |
| the shell's step under a standing start (`yield`) | 31 ms · 0 ms | the scene yields by itself |
| the game asks and a STEP still stands on the start (`release`) | **1 236 ms** | the player parks it / it leaves |

So the latches' doors open in the tick the state rises, and the one state that stands quiet for a second is the one
the design named: a step on the start under the game's menu — the player's look, or a hand-off the wait graph does
not hold. **The door:** `startDirector.START_LEVEL_DOOR_QUIET_FRAMES` ∧ `…_MS` (the family's bar since 2026-11-23 —
twelve painted frames and a quarter of a second; first built as eight frames alone, which a real 60 Hz browser's
healthy 105 ms of `game > none` reached — the journal below) and `startLevelDoorMay` (every cure but that one state); the
frame-by-frame look that measures the track opens it (`startController.measureDoor` → `runStartDirectorCure(…,
'level')` — the doors that already exist, once per standing state). On a healthy table it never opens — the gate on
`fz1` in the bottle: 606 walks, not one `cure … by level`, defects 0 — and the e2e specs that are red on any
`[start-shadow] cure` line hold exactly that in the browser. On a strand it opens a hundred milliseconds in, where
the shadow confirmed at three seconds and the watchdog at two and a half.
*What stands of the two nets:* both keep their clocks for this cycle as COUNTERS — a `[start-shadow] disagree` or a
`[start-stranded] confirmed` line now means «the level door did not end it», a defect with its evidence, and both
were at 0 over the matrix before the door stood. *What is left of 2b:* the excluded state — the function has to say
whose time a step standing under the game's menu is (the player's look is already `parked`; a hosted result being
read is not named yet) before `release` is a level there; and the nets' deletion at the next reading (stage 7's
rule).
**CI's VERDICT on `901180a597`** (the level door, the witnesses' deletion, the band's root, the Solar phase's load):
the whole e2e suite green — 15 / 15 jobs, 1 822 tests (run 45023432455); the freeze gate green on `fz0` and `fz1`
(45023435125); the real-browser monkey green on `fz1`, 18 / 18 (45023437738). The suite's own reading: the band
**FALLBACK 0** (was 40), APART 0, the bar APART 0, MISS 0; **not one `cure … by level`, not one line of either start
net** in 1 503 tests; no move off the frame's protocol. Left in the measure: `flag-EXTRA` 10 — the deck pick standing
by its own hold through the beat of the play that follows it (`deckPickHolding`), a hand-off the function does not
name yet. One test FLAKED in that run (#87 — `console-start-legacy-quick-press`: its «early» press came after the
window it means to press in had closed — the spec races a motion; hunted on CI on this commit and on the one before
the door to learn whose it is).
*#87, read right (2026-11-22).* The hunt said the door was not it (base 20 / 20, main 19 / 20). I then read the red as
a window of the PRODUCT — the gate naming «delivered» by the ledger's names while the admission reads the flights —
and widened the gate (`startDeliveryInTheAir`, `06423816f7`). The proving hunt answered 38 / 40, the same signature:
wrong. The red repeat's SCREENSHOT told the truth the spans could not (they were identical in the red and the green
repeat): the start finished, four cards in the hand — the press was honoured, rightly, after the cascade had landed.
The cascade stands 0.8 s at the functional motion; the driver spent a poll, a focus read, a hop and the key between
the pay press and the «early» one. The fix is the spec's: the press is armed before the pay press and SENT BY THE
PAGE in the task that gives the row the ring (`tests/e2e/pressInWindow.ts`, the writing law 21) — the hunt on it:
**40 / 40**. The gate's widening stays (one fact for the gate and the admission is right by itself). The lesson is in
the flake journal: a red that does not name its cause gets its picture read BEFORE a hypothesis about the product.

**THE MONKEY'S SEED OF THE DAY, 2026-11-22 (run 45016321151 on `6af64736d8`) — two walks red, six findings, two laws.**
- *`red-lawyers` (#88 · #89 · #91 · #92) — the player's look is the player's time.* «Юристы Красных» played, the
  Parliament's walk on its card step, the player reading «ИНФОРМАЦИЯ › соперник» over it (the reveal held back so as
  not to pop over a screen they opened). The arbiter: «stall (unserved): 10s without progress, 0 presses … top:
  parliament:executing; holder: beat» — its ladder expired the reveal's claims, tore the walk's beat down under the
  screen, and the hand's frame was concluded as stale. Stage 1 had given such a view its B (`backJudged`); the
  unserved half still counted the player's reading as nobody's time. The law is in the pure core
  (`LivenessSample.playerLook`, `PLAYER_LOOK_SELECTOR` — the views only the player opens): under a look the screen is
  judged as an ACCEPTING one — never an unserved question or an owed beat, only a press nobody took (a deaf look is
  still a deaf screen) — and the clock starts when the look closes; the reaper of finished frames reads the same
  fact. *What it costs, said plainly:* a flow wedged for a reason of its own is not cured while the player keeps a
  look open over it — the judgment begins at the close. *Not replayed in the bottle:* without layout the walk
  collapses before its card step and the reveal keeps the pad; its proof is the same seed in a real browser.
  *The repeat on CI (run 45041099603) and the next net:* both walks passed — no stall, no teardown, no fold — and the
  wait graph spoke over the same state: «overdue flow:walk#1 — past its 40 s bound» (#94). The walk's node called a
  card standing before the player «the walk's motion, forty seconds»; the ledger had known better since TR37
  (`parliamentAgendaBonusHeld`). The node now names whom it waits for (`agendaCardInPlayersHands` → the PLAYER,
  unbounded, `accepts`) — `a54fa2e7bf`. *What the pair teaches:* one honest state is watched by several nets, each
  with its own reading of «whose time»; the law lands in the STATE's own word (the node, the sample), and the
  repeat of the seed is run until no net is left to speak.
- *`colony-trade-hub-bot` (#90 · #93) — a leave decided is a surface gone.* B closed «Разыграно»; 336 ms later a
  card's M€ took its printed icon on the LEAVING table as its source — the first half of a dissolve still reads
  «visible» — and by the token's pop the table was gone («surface folded under its token — the birth …»). The fold's
  law (`surfaceClear`) could not help: the frame left BEFORE the token existed (the walk has no `frame-left-holding`
  line). The law of visible ends gains its clause: an end inside a surface carrying the leave's own mark
  (`data-motion-leaving`) is refused by name (`leaving`) at any opacity, for exactly as long as the leave lasts — the
  ladder goes on; a flight already in the air keeps its object (LENIENT).

**THE WHOLE SUITE ON `1dd900fbde` (run 45041230685), AND WHAT ITS CORPUS FOUND (2026-11-22 evening).**
- *One red, and it was mine* (#95 — `console-card-reaction` HYDRO, 3 / 3): the clause «a leaving surface is no
  birthplace» answered a second question it was never meant for. The same verdict tells the reaction stage what to
  stand CLEAR of (a workspace's hero column), and a column on its leave still paints through the dissolve — the
  Greens' charter rose on top of it. Two questions, said apart: `TransferEndOptions.painted` — occupancy is judged by
  what still paints; every chooser of an END keeps the clause (`a834cd7eff`; the spec file twice on CI — 18 / 18).
  *The lesson:* a clause added to a verdict that several callers read is checked against EVERY caller's question,
  not only the one it was written for — the suite did that for me, an hour later.
- *One defect class in a test that PASSED* — `wait-graph/ceiling/card-reaction:blocking-quiet` in
  `console-terraforming-deal` (D): found only because the corpus of a green test is read too. By rate on CI: 0 of 30
  on `901180a597`, 8 of 78 after it; the line said «every blocking hold», so it was first made to NAME its holds
  (`8be5224e14` → `generation-scene[blocking]`). **A mutual wait ended only by a ceiling:** the generation scene keeps
  its blocking hold through the screen's handoff and waits there for every hold but its own — the card reaction's
  among them (its hold stands while the chain waits); the chain's first wait was «every blocking hold released», the
  scene's included. Twelve seconds, then the chain's ceiling. It needed a seat's reaction and the generation's change
  in ONE view — which stage 5's engine order (a reaction drained before the seats are asked) made possible: a server
  fix surfaced a client cycle that had always been there.
  **The law, in the registry** (`d81fa65e2a`): `AnimationHoldOptions.handsOver` — a hold whose owner has played and
  only holds the door through the handoff says so; `blockingHoldsPlaying()` is what a story owed to the player waits
  out — it never cuts into a scene that owns the screen, and it never waits for a scene that is waiting for IT. The
  proving hunt: **40 / 40, no record**.
  *Why the wait graph's cycle finder did not see it:* neither wait named the other as a NODE — one waited for «a
  count of holds», the other for «the reason `animation`». A wait on a count is an edge the graph cannot draw; that
  is a class to look for (the other `wait…Quiet` loops of the reaction's chain, the handoff's `animation` reason).

**THE SUITE's OWN CORPUS IS A WORKLIST — NETS THAT FIRE UNDER GREEN TESTS (found 2026-11-22; the reading of run
45041230685, `1dd900fbde`).** The e2e harness fails a test on its own markers; a defect-tier line of another net under
a test that passes went unread — the readings of this stage looked at the owner function's measure. Read by class
(`node C:/Projects/Mods/tm-fz-tools/read_suite.mjs <corpus> [<before>]`; the controls — `console-stall-cause`,
`-view-delivery`, `-wait-graph-control`, `-wait-graph-dead-end`, `-screen-shadow-control`, `-screen-director-cure` —
plant theirs on purpose and are left out), the suite holds thirteen classes in tests that PASS. Each is a wait that
ended on its BOUND in a scripted flow — seconds of a stuck story for a player, reproducible by its spec, proven by
rate on CI. Longest first:

| class | under (green) | what the line says |
| --- | --- | --- |
| ~~`animation-hold/ceiling/card-reaction`~~ | `console-atmospheric-enhancers` E | **closed `774cc85e4c`** — nothing leaked: the chain's hold took the DEFAULT 35 s ceiling, shorter than a wait it stands through (the rating's story on a covered stage, 32 + 12 s), and its `expire` ABORTED a healthy chain — the table's answer never told. The ceiling is the sum of the chain's own bounds now; the hold names the player's time (`waitingOnPlayer`). CI ×10: no defect line |
| ~~`presentation-ledger/story-due/board-beat-park`~~ | `console-start-held-placement` | **closed `7a2db1f733`** — the player was in their placement the whole 30 s; the camera of a LIVE placement is the player's cover (`boardCoversAreThePlayers`), the camera alone stays the game's. *Proof on CI: run 45064610096* |
| ~~`wait-graph/unshaped` (`quiet:city-payout:scales`)~~ | `console-arabia-terra` | **closed `4dbd84dd1d`** — first the line's shape (`3803de2988`: the owner carries a colon), then FOUR repeats on CI, each naming one more link, to the cause: **three waits in a ring** — the payout waits for the scales' story, the scales' drain for the rating, the rating for a marker the decision's plate covers, the plate for the payout. Fifteen seconds of a frozen plate after the player's answer, every run. A payout carried out of a plate does not wait for the story that plate holds (`boardStoryWaitsUnderACover`). *Proof on CI: run 45071344582* |
| ~~`wait-graph/ceiling/card-reaction:hydro-story-quiet`~~ | `console-hydro-copied-colony` · `-hydro-stage-bound-repeat` | **closed `a082066081`** — a traversal PARKED on an interactive stop is the player's time: its own node (`hydro-stop-answered`, planned), the glide and the ceremony keep theirs. CI ×10: planned in every repeat, no defect |
| ~~`wait-graph/ceiling/card-reaction:blocking-quiet`~~ | `console-terraforming-deal` (D) | **closed** — the mutual wait with the generation scene (`d81fa65e2a`) |
| ~~`scene-transition/hold-bound/start-scene`~~ | `console-rise-to-power` C | **closed `0d116127f7`** — the boot curtain waited for the start scene to be VISIBLE; a scene standing aside for its own guest (a reload inside a hosted step) never is. CI ×4: no line |
| ~~`scene-transition/hold-bound/board-fit`~~ | six tests | **closed `361d65378c`, five of six** — the hold was released in one branch only («no drift»): a framing replayed from memory, a board hidden a frame after its mount, a boot into a live placement each waited the whole bound. **Six seconds of loading curtain** for a reload into a pending decision. CI ×12: gone in five; the sixth (`console-rail-value-badges`) is the MOON's board, whose calibration does not converge — the frontier, out of the premium scope: left as a row of the day the Moon is adapted |
| ~~`wait-graph/dead-end/surface:card-actions`~~ | `console-draw-one-batch-sealed-ledger` | **closed `1c83620d96`** — the line, once it named the pad's holder, said `held by beat` (CI run 45077369811, 2 of 2): the card-actions workspace derives its phase inside the component and REPORTS its beat, its stack frame stays `browse`; the arbiter judged the report, the graph's node read the frame — «the player browses — B leaves» over a ledger asking for the player's take. ONE reading of «is this frame in a beat» for both (`beatPhase`); a reveal over the beat is the player's take. *Proof: the whole suite, run 45083892683* |
| ~~`wait-graph/ceiling/reveal:seal-gone`~~ | `console-effect-decision-embed` · `-draw-one-batch-sealed-question` | **closed `c51ea88084`** — the break's start was written for a trade's table (`place > 1`); a QUESTION's table seals its FIRST place, so its discard's touchdown started nothing and every question waited the whole net: **3.3 s between the discard's landing and the card's turn, every time**. Any sealed place breaks now; a break with nothing to play (an unpainted seal) is over at once. **CI run 45072623321: no line** |
| ~~`presentation-ledger/witness-heal/hydro-flow-stuck` + `wait-graph/dead-end/question:actionmenu`~~ | `console-hydro-terminal-landing` · `-social-heating` · `-corporate-espionage` ×2 | **closed `ea23406e48`** — the witness's own word, one run (45071654285), all four tests: `{"phase":"resolving","busy":false,…,"trail":[…,"3.1s ago: phase:resolving"]}`. The flow reaches its result on the busy signal's FALLING edge, and a movement with nothing to resolve enters `resolving` with the signal already down — nobody moved it for three seconds, and the free turn's question was a dead end beside it. Both ways into the phase ask the settle by LEVEL, two painted frames later (`hydroController.enterHydroResolving`). CI run 45077146407, the Hydronetwork's twenty tests: not one defect row · **the dead end's second half, `4cf3747c1d`:** two hydro tests still read `dead-end question:actionMenu … held by beat` for 2–3 s (run 45093794154) — the Hydronetwork's finish CEREMONY, a timeline and a 2.1 s read nobody declared to the wait graph (a node now: `hydro-flow:ceremony`), under a question that waited «for a press» while a frame's beat held the pad (the question's holder chain ends with the frame: `beatHoldsQuestion`) |
| ~~`invariant/broken/serving-owner:second-surface`~~ | nine tests | **closed `0f84a37619`** — stage 2's own residue (`flag-EXTRA`): the deck pick's OUTGOING beat (the picks flying, the played card rising out of it) read as a surface serving the next question. A presence finishing is not a second answer (`deckPickOutgoing`). CI ×15: no line |
| ~~`transfer/frame-left-holding/colonies`~~ | `console-parliament-colony` | **closed `101d7025fd`** — a hosted colony step waits for its build's tokens before it hands the screen back, for every host but the Parliament: inside a sitting the frame popped with a floater still landing on it. The pop is owed to the surface's tokens there too |
| ~~`wait-graph/ceiling/played-hero:target`~~ | `console-sponsor-colony` | **closed** — the line's own word, once it had one (run 45093794154): `workspace:lifting · no landing place registered`. It was the hero's PREWARM — a guess taken early, inside the round trip — whose last short look was a judged wait of its own; nothing stands on it: the flight asks for its place at its own time, with the whole budget, and that wait is the one the graph judges. The look stays, measured and never said |
| ~~`notifications/starvation/hand-delivery`~~ | `console-re-settlement` | **closed `1c83620d96`** — the line was false in its own words: the escape's clock runs while SOME animation blocks the queue, and whichever hold stood at the twelfth second was called «leaked». Every standing hold says its AGE now; when none has itself stood the bound it is a succession of scenes (`starvation-succession`, planned), and one that did is the defect it always was. The `hand-delivery` hold has its own word (`diagnose`) |
| ~~`wait-graph/ceiling/transfer:touchdown`~~ | `console-blue-action-receive` | named (`1c83620d96`); **not seen again** in the two whole-suite readings after it (runs 45083892683 · 45093794154) — a class of one run, kept named for the next time it speaks |

*And the two long ones were RINGS* — the generation scene and the reaction's chain (12 s), the payout, the scales and
the plate (15 s): mutual waits whose links were a count of holds, a count of members, a cover read off the DOM. The
wait graph's cycle finder walks NODES; a wait that names its target by a count or by a look at the screen is an edge
it cannot draw. Both were found the same way — a ceiling line under a green test, made to NAME what it waited for,
one repeat at a time. That is the method for whatever ring is left: no ceiling line may say only «did not come».
*What the first four rows had in common:* not one was a motion that failed to come. Each was a wait whose TIME was the
player's (a covered stage, a parked stop, a live placement, a decision in a workspace) carrying a bound and a word
written for a motion — and one of them, behind that word, a real loss: a hold whose ceiling aborted the story it was
holding. The question to ask of every bound is stage 1's, one level down: WHOSE time does this wait stand in right
now — and is the bound of the thing that holds it above the bounds of what it holds?
*The rule from here:* a whole-suite reading names every defect class under a green test, against the reading before
it; a class leaves this table with its law, its spec and its rate on CI — the table is to read EMPTY, and then the
harness fails a test on any defect-tier line it did not expect (the gate the monkey already has).

**STAGE 2 — WHAT IS OPEN AFTER 2026-11-22, AND HOW EACH IS TO BE TAKEN (the hand-over).**
- *2b, the door's one shut state* («the game asks and a STEP still stands on the start»): it is the solo colony step
  after its last answer (`console-colony-entry-probe` · `console-colony-roster` · `console-pristar` — QUIET 774 ms,
  then the step leaves; 1 239 ms, then the player's look). The DOOR track now writes WHAT STANDS there
  (`QUIET{frames · beats[the kernel's motion waits] · the kernel's tree}` — `startController.standingDigest`); the
  next whole-suite reading names whose time it is. Expected: a dwell the legacy graph holds no node for — the
  roster's landing and `colonyController.dwellColonyFollowUp` (the hand-off's wait, then `span`: one read on the
  motion clock). A `span` IS a wait of the kernel's own table (`delay` — family `motion`), so if the reading says
  `beats[…]` there, the door's «nothing in flight» reads the kernel's motion waits too (`flightNow` — only after the
  reading shows no motion wait that stands for good on a quiet table), the state reads `busy[…]`, and
  `startLevelDoorMay` loses its exception.
- *2b, the door's shut state — the SECOND reading (run 45071347931):* it stood QUIET once, 548 ms, `beats[]` — the
  colony ROSTER's read, written as a `guarantee` (a net's timer), not as a `span`; a span since `1c83620d96`, so the
  state is expected to read `busy[…]` whenever it stands. The door's «nothing in flight» reads the kernel's motion
  waits (`flightsInTheAir`). The exception itself is lifted only on a reading with NO quiet span of that state.
- *2b, the two start nets* (`start-shadow`'s confirm, the `start-stranded` watchdog). **NOT deleted on the zero
  reading (2026-11-23) — reading them against the level door first said no, in two places** (`02d556c48d`):
  ① the watchdog is not the director's twin: it reads a hosted step that does not answer the asked question as
  serving NOTHING (`hostedStepServes` — «a strand dressed as a step», the field hang of 2026-10-28 itself) and heals
  it; the director reads `step` and has no cure for it — deleted, that case falls to the arbiter's ladder, ten
  seconds in. ② the confirm is the only release of `game > shell` / `game > step`, the one state the door stays shut
  in (a start left yielded under the game's menu covers the board — the field of 2026-10-31 22:15). «Zero lines over
  three readings» proved the nets are SILENT on healthy tables, not that the door covers what they cure.
  **How they go:** the watchdog's own cure executed BY LEVEL (a third door: `startStrandedNow` ∧ nothing in flight
  for its frames → `healStrand` → `reopenStartStep` → the yield) and the shut state opened by what stands quiet —
  each after its measure. The STRAND-DOOR track reads what is in flight under a strand by frame (`STRAND-DOOR
  <question> · plan … · QUIET{…} | busy[…]`); the suite stands 52 strands of «the game asks» up to 1.26 s and 16 of
  the first action up to 0.24 s, every one ending by itself — the reading says how many frames of them were quiet,
  and so the door's number. Then both timers are deleted with every case they cured cured sooner, the e2e harness's
  `startStrandGuard` moves to the director's cure line (`[start-shadow] cure` — «a heal that had to run» stays red),
  and the bottle's four baselined rows of these nets (layout-less tables) are re-read on the same seeds.
- *S5-rest, the conclusion's level door.* **BUILT 2026-11-23 (`6725ceeb31`).** The second whole-suite reading (run
  45071347931, on `4dbd84dd1d` — the reader counting the kernel's motion waits): a dismissible candidate stood QUIET
  exactly TWICE in 1 502 tests, 550 and 582 ms — the colony ROSTER's read, a pause written as `guarantee` (a net's
  timer) where every other beat is a `span`; three dwells of `colonyController` are spans now (`1c83620d96`). So the
  door: candidate ∧ `dismiss` ∧ no look ∧ nothing in flight, for TWELVE painted frames and 250 ms → the ONE guarded
  conclusion, once per standing candidate (`staleFreeTurnClock.observeConclusionDoor` — pure;
  `outcomeController.lookAtConclusionDoor`). Its act is one counted line, `workspace-conclusion/level-door/<kind>`
  (info — WHICH flow left its ending to the level). Replayed in the bottle (a frame written past its commit with
  nothing inside leaves within a second, the reaper silent; RED with the door off); the bottle's monkey, 165 tables:
  the door opened nowhere on a healthy walk. **Next:** the reading of run 45083892683 (how often the door speaks in
  the suite, and for which kinds) and the gate's (45083901169) → the three nets behind it (the ghost test, the forced
  teardown, the reaper) are counters for one cycle, then retired by stage 7's rule. And the start door's one shut
  state is no longer a gap: a step standing on the start under the game's menu is the CONCLUSION door's to end when
  it is finished (`dismiss`) and the player's when it holds — the two doors compose, `startLevelDoorMay` keeps the
  boundary. *(The measure, as it was built:)* **Its MEASURE stands (`ee14aa2a67`).** The candidate is ONE pure predicate
  (`staleFreeTurnClock.freeTurnConclusionCandidate` — the free turn is asked and the stack's top is a frame past its
  commit that does not serve it); the reaper reads it once a second, and the measure reads it BY FRAME — a candidate
  that lives 200–900 ms is exactly what a level door of a few frames would act on, and a 1 Hz look never sees it.
  The look lives with the conclusion's OWNER (`outcomeController.measureConcludeDoor`, the controller's own scope):
  the first draft put it in the supervisor and the debt ledger refused it («the supervisor's PORT does not grow — a
  new net is a bound on its owner»), rightly. Each state is one span — `conclude|<kind> · dismiss|hold:<reason>[ ·
  look] · QUIET|busy[…]`, the verdict read purely. «What is in flight» is one reader for both doors now
  (`waitGraph/flightsInTheAir.ts`). First reading, the bottle (31 walks): `colonies · dismiss · busy[…]` up to 2.0 s,
  none QUIET. **Next:** the whole suite's reading (`node C:/Projects/Mods/tm-fz-tools/read_suite.mjs <corpus>`) →
  how many frames of quiet the door waits and which holds a candidate stands behind → the door in the outcome
  controller (candidate ∧ `dismiss` ∧ no look ∧ quiet K frames → the ONE guarded conclusion) → the three nets (the
  ghost test, the forced teardown, the reaper) as counters for one cycle.
- *The measure's residue — CLOSED 2026-11-23 (`25ccbedb5a`, `a3ab597429`).* Over the whole suite (run 45071347931)
  the function parted from the screen on fifteen looks of 1 502 tests, each named: nine `EXTRA:admission` — a
  PRESENCE THAT SERVES NOTHING (the deck pick's outgoing beat, a series' visit kept between its questions) read by
  the probe as a surface: the shell names them (`ScreenShadowContext.presences`) and the probe drops them; four
  `edge-LATCH` — the look read the watcher's edge inside the task in which a client pick opened: read past the flush
  now; two `band-fallback` — a resolution's draw embedded in the sitting's stage has no frame, so «admission is a
  door» did not reach it: a fact of the question (`QuestionFacts.standing`); one `MISS:held:optional` — the draft's
  waiting banner takes the host's admission. The gate's own reading on `6725ceeb31` (1 212 walks): MISS 0 · EXTRA 0
  · LATCH 0 · FALLBACK 2 (the pair just closed).
- **THE THREE DOORS STAND (2026-11-23, `57778d53ef`) — ONE RULE, `console/levelDoor.ts`.**
  *The conclusion's* (`6725ceeb31`) — read: the whole e2e suite (run 45083892683, 1 316 passed, all twelve shards
  green) — it opened NOWHERE and no dismissible candidate stood quiet at all; the freeze gate's 1 212 walks — ONCE
  (`fz1 · arwind-chairman-quest`: the Parliament left past its commit after the quest's answer, 256 ms, the player
  on the board — the reaper's class, replayed step by step); the box monkey in a real browser, 304 walks (plain,
  hidden) — nowhere. *The strand's* (`57778d53ef`): the watchdog's predicate and the watchdog's cure as two verbs,
  the heal at twelve quiet frames and 250 ms, the yield at twelve more — where the timers took 2.5 s + 2.5 s. Its
  bar comes from the STRAND-DOOR / STRAND-FRAMES tracks (runs 45085737951 · 45088611068): every long strand of a
  healthy table is busy, a healthy one is quiet for ONE frame at the most. The reading found a real thing on the
  way: **the scene's own mount was a strand** — its set-up published `none` before a node of it was in the DOM, 184 –
  207 ms of «the start serves nothing» on every boot into the opening (the measure's word, once it asked the scene
  why: «no scene»); the mount is a beat now (`ConsoleStartScene.sceneUp`, `54d394c4ac`). *The opening's* opens on
  `game > shell` too; it stays shut in ONE state, `game > step`, which is the other two doors' by composition.
  **THE TWO START NETS ARE RETIRED (`db69170c3e`, 2026-11-23) — by construction, each case with its door.** The
  reading before (run 45093794154, the whole suite on the three doors): 1 497 passed, all twelve shards; not one
  `[start-stranded]`, not one `[start-shadow] cure`, no door opened; a healthy strand quiet for ONE frame at the most;
  the opening's shut state and a dismissible conclusion candidate quiet nowhere. Deleted: the watchdog's two timers,
  the shadow's confirm with its painted-clock watch, their four constants, the findings' log and its `held-long`
  kind, the `start-shadow/finding` shape. The defect keeps its line: the director's cure BY LEVEL is `defect` now and
  the harness's `startStrandGuard` is red on it in every test, as on `[start-stranded]`. The bottle's four rows of
  the two nets on its one layout-less table are one row of the door that cures it. *Owed:* a replay of the strand's
  door on its OWN case (a hosted step left standing for a question it does not answer); the reading of run
  45101902265 and the gate 45101905535 on the retirement.
- **THE RETIREMENT, READ (2026-11-23).** The whole suite on `db69170c3e` (CI run 45101902265): 1 497 passed, all
  twelve shards — with every test now red on a `[start-shadow] cure … by level`; the freeze gate (45101905535): both
  seeds green; the box monkey in a real browser with a GPU (fz1 plain, 606 walks, the conclusion's door in the
  build): 0 defects, MISS 0 · EXTRA 0 · LATCH 0, no door opened; the box's own run of the whole suite (1 413
  functional tests): one red under a saturated box (`console-parliament-sitting-motion` — green 20 of 20 on the new
  head, re-run beside the chains), two reds of the TIMING project that a shared box cannot judge.
- **THE CONCLUSION's THREE NETS — read against the doors FIRST (the lesson of the start's).**
  *The reaper* — BOTH its cures are doors now: `dismiss` (`6725ceeb31`) and **a claim that answers for nothing
  (`713e8d0c30`)** — a frame held by its claim ALONE, no batch to take, no look, nothing in flight, for the same bar:
  reconciled, let go, concluded; the line is the defect's own (`workspace-outcome/claim-released-free-turn`).
  Built on the reading that there is no healthy twin: over the suite (45101902265) and the gate's 1 212 walks the
  only held-and-quiet candidates are the chairmanship's result standing for the player's press (a row of
  `FRAME_HOLDS` — named by the measure since `7a87fe6d1c`). Replayed in the bottle (released 256 ms in, the reaper
  silent). The reaper itself stays one cycle as a net that should not speak, then goes by construction.
  *The beat stall guard* (twelve seconds of a transient beat with nothing in flight → the frame torn down): the BEAT
  track (`d27a47f87b`) read NOT ONE quiet beat — the suite, the gate, the bottle. Its door is next; its cure is a
  teardown, so its bar is its own (longer than a conclusion's), and the reading to take first is the same track
  under the perturbations (the box's `fzu-*` passes: cpu×4, reload, duo, net 400 — on the head with the doors).
  *The ghost test / the forced teardown:* an owed conclusion refused by a hold that vouches for nothing — to be read
  with the owe's own escalation (`workspaceConclusionOwe.ts`), after the beat's.
- **THE BOX's PERTURBED PASSES ON THE HEAD WITH THE DOORS, READ (2026-11-23 morning — `649e500d8d`, a real browser
  with a GPU, 606 walks each).** `fz1` · cpu×4: defects 0, no door opened. `fz3` · duo (two seats on one table,
  68 400 presses): **two defects, both closed the same morning** —
  - **(CORRECTED the same day — the next reading, the same table on the new head: the state stood quiet 260 ms and
    the door on the family's bar cured it again. It was never «a healthy pause of 105 ms that ends by itself»: 105 ms
    WAS eight frames of that display, and the «beat» after it was the cure's own release. The table is NOT healthy —
    a start past its commit on a page with no lifetime hold (the second seat's page is opened into a deployment
    already begun), serving nothing under the game's menu after its first action's colony step has left; in the
    bottle the same seat's start leaves by itself the frame its first-action stage goes idle. The door is right to
    name it; the family's bar and «one state — one door» stand on their own reasons. What holds the start there is
    the strand's own word now (`startStandsBy` — every term of `startSceneServes` / `startFrameLive` by name), and the
    cure follows its reading. The paragraph below is kept as it was written.)**
  - *the opening's door opened on a HEALTHY table* (`parliament`, the second seat: `cure «release» by level —
    expected «game», on screen «none»: released`). The track named it: `game > none · release · QUIET` stands
    **105 ms** on that table by itself (the start past its commit, a hosted colony step gone, the game's menu asked,
    the scene's own release a beat away — twice `→ agree:game>beat`), six to seven frames at 60 Hz — and once the
    eighth. The door was the one door of the three built on frames ALONE (eight, «a state stands quiet one frame at
    the most» — true of CI and of the bottle, not of a real 60 Hz browser), and a bar in frames alone moves with the
    display: on a 144 Hz panel that healthy beat would open it every time. **The door stands on the family's bar now
    — twelve frames ∧ 250 ms, through `levelDoor.observeLevelDoor` like its sisters** — and, both doors being on one
    bar, **ONE STATE — ONE DOOR is by construction**: the strand's door does not stand for a state the director's
    door owns (`startController.directorDoorOwnsNow` — the same pure functions the door is armed by); until now the
    two were kept apart by eight frames against twelve, and on one bar both healed one strand in one frame (the
    bottle's replay named it at once). What the 105 ms ARE is still to be named: the strand's «why» printed the
    FIRST holder only, and «another prompt stands» is true of every strand under the game's menu — it names every
    holder and the settle's own terms now (the next duo pass reads it; a pause nobody declared is a `span` to add).
  - *`wait-graph/ceiling/played-hero:ship-absorb`* (560 ms, `parliament-diverted-enacted`): the bound ran out
    INSIDE a frame gap. The frame witness booked the gap still open as time the page gave (it is under GSAP's 500 ms
    threshold) — but a gap is booked when its frame comes, and a motion says it ended on a frame: **the time since
    the last painted frame is not time the page gave** (`frameWitness.watchFrames`; a short bound inside a gap is
    the wait's honest end, said `planned`; four frames a second is still a page that paints — the defect it was).
    And the bound itself was a duration (`motionMs`) where the law asks a ceiling: `motionCeilingMs`.
  The other two passes of the chain (`fz1` · reload, `fz3` · net 400) are still walking.
- **THE BEAT TRACK WAS BLIND — «not one quiet beat» was the measure answering its own question (found
  2026-11-23, reading the box's passes for the beat stall guard's door).** A frame in a transient beat is itself a
  node of the wait graph that waits for a motion (`surface:<kind>` → `<kind>:executing`, the supervisor's), and
  `flightsInTheAir` counted it: every beat read `busy[surface:…]`, whatever stood under it — over the suite, the
  gate, the bottle, the box's cpu×4 and duo. **Withdrawn: the sentence above («the BEAT track read NOT ONE quiet
  beat») proved nothing.** The reader takes the node it is asked about (`flightsInTheAir(now, under)`), and the
  beat's measure asks UNDER its own frame. The first honest reading, the same hour (the bottle, `fz1`, 118 tables):
  ONE quiet beat on healthy tables — `standard-projects:completing`, 304 ms, on every terminal commit: the read of
  the committed gold was paced by a bare timer (`flow.after`), and a timer is not a flight. It is a `span` now (a
  beat of stillness somebody wrote on purpose says so — the colony roster's dwell was the same class); re-walked:
  `busy[kernel:surface:std-projects-controller]`. **The beat's door is built on the NEXT readings, not on the old
  ones:** the whole suite and the gate on this head, then the box (a real browser lays out what the bottle cannot),
  each quiet beat either a pause to declare or the stall the door is for. And its «quiet» is not the conclusion's:
  the guard's own class — a claim whose stage can never arrive — stands `busy[claim:…]` (a wait for the server, by
  the graph's word) until the claim's own bound; the door has to read the beat the way the guard does (what MOVES:
  the wire, a blocking hold, a hand-off), which is the reading to take with it.
- **THE SECOND SEAT's STRAND — ITS CAUSE, AND ITS CURE BY CONSTRUCTION (2026-11-23, noon).** The strand's own word
  (`startStandsBy`, CI Monkey `fz3` · duo · `^parliament$` ×4 — run 45156087552, cured 4 of 4): `start:committed`,
  serving nothing under the game's menu, **«stands by NOTHING»** — not one term of `startSceneServes` /
  `startFrameLive` held it. The frame had simply not been closed: its leave was an EDGE (`startFrameLive` falling —
  a row of the shell's table), and a frame of the start that comes onto the live stack AFTER that edge met none.
  **The frame leaves by level** (`77f2c52edc` — `startController`: a start frame that APPEARS on the live stack while
  the start is not live is closed at once, by the verb the edge runs; the edge keeps its place in the tick). The same
  walk on the fix (run 45160934305): **4 of 4 green, `game > none` stands 25 ms and the start is gone — no cure
  said.** What the player had there before the doors: three seconds of a dead opening over their first turn.
- **A FLAKE OF THE SUITE, CLOSED IN THE HARNESS (`b5217ea088`).** `console-parliament-quest-plate` tv4k, flaky on
  the whole suite of `a244fdb717` (run 45140395156 — otherwise 1 497 passed): `socket hang up (ECONNRESET)` on the
  POST of a fixture — a keep-alive socket the server had just closed. Thirty-three specs carried a private retry and
  the SEED doors had none (108 sites of `/api/creategame`, every fixture). Once, in the `request` fixture
  (`tests/e2e/replaySafe.ts`): what is safe to send again — a GET, a POST to a seed door — is sent again when the
  connection was reset, and only then; a player's input never (`e2eReplaySafe.spec`).
- **THE WHOLE SUITE ON THE STACKS (`b8be73721f`, CI run 45148414617): 1 498 passed, no flaky, no net line; the gate
  45148420812 green.** `played-hero:target` is gone from the suite. Two readings out of it:
  - *`board-fit` said its case at last* — two green 4K tests (`console-flight-paint` A, `console-scientists-campaign`):
    «passes 2 of 6 · trail +330 drift size -37,-14 off 84,-45 > +561 banned by a tween > +3654 drift size 0,0 off
    2,-1». One calibration pass costs three seconds on a 4K software frame (the tween guard waits for painted frames
    at the target); the second pass found two pixels of offset and ran the curtain into its bound. **The curtain waits
    for a framing the player could see move, never for the last two pixels:** a residual OFFSET within 6 px lifts it
    (the pass still folds it, under an open curtain) — `ConsoleBoardSection.calibrate`, `boardFitHold.spec`. (The
    Moon's board is its own case, the frontier's: the tween guard never reads the transform at its target.)
  - *the honest BEAT track in a real browser, the whole suite:* ONE quiet beat on healthy tables —
    `hydro:completing`, 1.07 – 1.23 s, eleven tests: the result's read hold, a timer of the controller. A node of
    the wait graph beside it now (`hydro-flow:result-read`). With the standard project's read and the action
    commit's minimum beat that is three, each a beat of stillness somebody wrote and nobody declared — and no quiet
    beat that is a stall.
- **STAGE 2, THE TAIL — ⓐ ⓑ ⓒ ⓓ ARE DONE: NOTHING OF SECONDS STANDS BEHIND THE CONCLUSION's DOORS (2026-11-23, late
  evening).** The four steps of the entry below, in the order they were taken:
  - **ⓐ ⓑ (`f80f853c57`).** The ghost's teardown is the debt's own DOOR BY LEVEL (`workspaceConclusionOwe.drive`: owed
    ∧ ghost ∧ quiet under the debt's own waits ∧ no look, sixty painted frames and 1 000 ms — a teardown's bar; the
    two clocks, eight seconds and two and a half, are gone and `OWED_CONCLUSION_BOUND_MS` is only the graph's bound of
    the node). The conclusion's and the claim's doors ask «nothing in flight» UNDER THE FRAME's OWN WAITS, and the
    claim's door asks the funnel's own probe (`workspaceOutcomeServingNow`) — a claim that serves anything is never
    let go by it.
  - **ⓒ THE REAPER IS DELETED.** Read first, against the doors: the whole suite on `5306bfa1da` (45220695930), the
    gate (45220700405, 1 212 walks), the box's two-seat pass on `35657c6593` (`fzy-fz3-duo`, 462 walks read, 0 defect
    rows, no ghost and no `ONLY-ITS-OWN` span) — not one `[workspace-stale] concluded`. The only thing the reaper
    still SAID on a healthy table was its `held` line (info — `parliament` held by `live-outcome`, once on the box):
    a frame that waits for the player, which the conclude track of the measure reads by frame. Gone with it:
    `reapStaleFreeTurnFrame`, its candidate, key and clock (`STALE_FREE_TURN_MS`), the clock's five cases, the
    `workspace-stale` family of the diagnostics (shapes, the stall families, the journal's label, the RU line), the
    harness's `[workspace-stale] concluded` guard and the monkey's NET term (dead hooks — invariant 14). **The
    supervisor's port falls 29 → 27** (`concludeWorkspaceFlow`, `reconcileWorkspaceOutcome`): the supervisor concludes
    no finished frame any more. Pinned: the look's wiring on the three doors that read it; «the supervisor names
    neither the candidate nor the conclusion»; the bottle's two replays of the reaper's classes check the door opened
    ONCE (their «the reaper is silent» could no longer fail).
  - **ⓓ THE BEAT — decided: nothing is left to retire.** The beat stall guard's sampler went with `a244fdb717`; a
    frame's bound is the wait's own (`workspace/beat-expired` — the kernel's bounded wait, not a net beside it); what
    remains is rung 25 of the arbiter's ladder, and the arbiter stays by design (stage 7: «ONE arbiter»). No line of
    stage 2 names a second judge of a beat.
  - **WHAT STANDS BEHIND A FINISHED FRAME NOW:** its owner's doors (a quarter of a second; a second for a teardown) —
    and the arbiter's ladder. The ghost TEST itself (`stuckWorkspaceIsGhost`) is still a sampled predicate, by the
    decision of 2026-11-22 (the redesign «owed steps as children of their frame» is not planned): it is asked by ONE
    door, under quiet.
  - **THE VERDICT IS CI's** — the whole e2e suite and the gate on the head that carries this entry; the box's passes
    on it after. The stage is CLOSED by the entry that reads them, not by this one.
  - **Not of this stage, opened by reading a ceiling under green tests (the owner, 2026-11-23: «что видел игрок?»):**
    `wait-graph/ceiling/transfer:touchdown` — «its timeline at 100 %» and no touchdown, three tests of run
    45220695930 (`console-board-of-directors` B · F, the price «−12», 1 780 ms, planned — the page starved;
    `console-palladin-shipping` E·2·C, the price «−2», 2 160 ms, DEFECT — the page gave the motion its time). An arc
    that is complete and a beat held 1.2 s past its budget: the result is born only after its price lands (PL-099),
    so the player waited for it. The line named a flight and nothing to read the rest by — it now says where the
    touchdown stood (`touchdownWord`: never ran · the settle at N % [and not active] · touched down with no settle).
    The next reading names the cause; no cure is written on a guess.
- **STAGE 2, THE TAIL — WHAT IS LEFT, AND HOW IT IS BEING CLOSED (2026-11-23 evening; the owner: «сначала закроем
  этап 2 на 100 %»).** What the stage's exit still lacks is the retirement of the three nets behind the conclusion's
  door: the stale free-turn reaper (`supervisorController.reapStaleFreeTurnFrame`, eight seconds), the ghost test and
  the forced teardown (`workspaceConclusionOwe.drive` — eight seconds owed, two and a half read a ghost). (The
  structural mirror «owed steps as children of their frame» is NOT planned — decided 2026-11-22, above; the legacy
  witness conditions of step ③ are already gone from the tree; the strand's door is replayed on its own case —
  `35657c6593`, red with the door off.)
  - **READ AGAINST THE DOORS FIRST — they are NOT redundant yet, in three places.** ① The reaper lets a claim go
    whatever its stage; the claim's door needs «nothing in flight», and a claim that still awaits its answer IS a node
    that waits for the server (twenty seconds). ② The ghost test and the forced teardown act under ANY question; the
    doors only over the free turn. ③ **Under a DEBT no door could hear «quiet» at all:** an owed conclusion is a run
    with a cadence (a `sleep` every half second — a row of the kernel's motion waits), so while a debt stands
    `flightsInTheAir` is never empty; the frames the reaper and the escalation still cure are exactly the ones that
    owe. The BEAT track's blindness again — the measure counted its own subject (the gate's first reading of the new
    track, run 45201563602: every debt of 1 212 walks read `busy[kernel:task:conclusion owed]`).
  - **THE MEASURES (`266bcb860e`, `b459c8196b` — stats only):** the OWED track
    (`owed|<kind> · q:<asked> · held:<reason> · ghost|vouched · QUIET|busy[…]`, the flights read UNDER the debt's own
    waits — its conclusion's node, its claim's, its frame's, its cadence) and, on the conclude track, a candidate
    whose only flights are its own (`ONLY-ITS-OWN[…]`). `flightsInTheAir(now, under)` takes several nodes, and a
    kernel wait by its owner's name.
  - **THE FIRST READING IN A REAL BROWSER FOUND A DEFECT THE PLAYER SAW (the whole suite, CI run 45201555664 —
    1 497 passed, no flaky).** «Ghost» reads on healthy tables eight ways — seven of them under scenes that are
    playing (≤ 644 ms; the escalation's two and a half seconds are what keeps it off them, and a level door that asks
    «quiet under its own waits» would not act there at all) — and ONE with nothing in flight:
    `owed|hand · q:choice · held:live-outcome · ghost`, 0.6 – 1.0 s, `console-project-eden` C · D. That is «WG
    Project» → «Project Eden» → «which tile next» standing in the HAND's zone (P58 · FS): the claim holds the hand,
    and nothing said the claim was SERVING that step — the ghost test read the hand a phantom for as long as the
    player thought. Past the escalation **the workspace was torn down by force under the decision** («reported
    finished but could not dismiss for 11s with nothing served — forcing teardown»), the step fell out of the hand
    into a band of its own: three seconds of thought in a real play; the spec pressed inside one. **Cured
    (`5306bfa1da`):** the chain's step in the claim host's zone is the claim's served prompt
    (`workspaceOutcomePromptServed`) — replayed in the bottle (twenty seconds of thought: the hand stands; with the
    term off the teardown comes in three), and the e2e now lets the page live thirteen seconds on the step.
  - **NEXT, on the reading of run 45220695930 / the gate 45220700405 / the box's `fzy-*` passes (duo, net 400, cpu×4
    on `35657c6593`):** with no «ghost · QUIET» left on a healthy table — ⓐ the escalation becomes the debt's LEVEL
    DOOR (owed ∧ ghost ∧ quiet under its own waits, for the family's bar → the force path), its two clocks go;
    ⓑ the conclusion's and the claim's doors read the flights UNDER the frame's own waits (so they open under a debt
    and on a claim that only «awaits»), if no healthy `ONLY-ITS-OWN` span outlasts the bar; ⓒ the reaper is deleted
    (its predicate, its clock, the `[workspace-stale]` lines and their shapes, the harness's guard); ⓓ the beat: no
    net of its own is left to retire — the sampler is gone (`a244fdb717`), the frame's bound is the wait's own, and
    rung 25 is the arbiter's, which stays by design (stage 7: «ONE arbiter»).
- **THE READINGS OF THE AFTERNOON (2026-11-23).** The gate on `77f2c52edc` (45162258075) and on `43dc5a3260`
  (45171530623): both seeds green. The targeted suite on `43dc5a3260` (45164529687 — the Hydronetwork, the 4K boots,
  52 tests ×2): green, not one defect class; the two 4K tests carry no `board-fit` line, `hydro:completing` reads
  `busy[flow:ceiling:hydro-flow:result-read]`. The box, the new head `0be1b6082f`, `fz3` · duo, all 606 walks: one
  defect — the second seat's strand (cured one commit later) — and not one quiet beat. The strand is replayed in the
  bottle (`62564f1a37` — red with the reaction switched off, green with it).
- **THE WHOLE SUITE ON `43dc5a3260` (CI run 45171525046): 1 497 passed, no flaky, no net line, NOT ONE QUIET BEAT**
  (the honest track, the whole suite in a real browser — the three declared pauses read `busy`). The one net left
  under a green test is the MOON's `board-fit`, and its word names the cause: «tween on, 0 stable · owed nothing ·
  passes 1 of 6» — the tween guard (`scheduleBoardTweenCheck`) reads «painted at its target» as «THE `.board-cont`
  stands at the stage's centre plus the folded offset», which is true of one board in the stage's flex and not of
  two side by side (the calibration centres their UNION — «drift size 116 … off 73»): the guard never reads the
  target, `boardTweening` stands for the whole game, and with it the calibration's ban and `boardGeometryCalm`. A row
  of the day the Moon is adapted (the frontier — `expansion-adaptation-checklist.md`): the guard has to ask the
  board where it SHOULD be painted, not assume the one-board layout.
- **ONE FLAKE LEFT OPEN, WITH ITS TRACE (the whole suite on `77f2c52edc`, run 45162252640 — 1 497 passed).**
  `console-flight-paint` A · tv4k (the stand of «a token never paints under the surface it lands on»): the first
  attempt read token #3 `lit→under→lit · under hull 1× [aside.con-res]` — ONE sample under the rail; the retry
  passed, and so did the four whole runs before it today and a repeat of the spec ×8 on the next head (45176751359,
  32 runs, no retry). A frame the player could see, once in about fourteen 4K runs on CI's software raster. By the
  code the handover is decided in the very tick the token is moved (`transferTurnDue` in the flight's `onUpdate`),
  against the cover measured at the birth (`.con-shade`'s box) — so the one way left is a cover that was not the
  glass at that moment. **Not cured: not named yet.** The paint witness's report now says where and how each sample
  under the hull stood (the moment, the point, the layer, the paint) — the next occurrence tells a late handover
  (`under`) from a broken ladder (`lit`).
- **THE BOX's PERTURBED PASSES, CLOSED (the old head `649e500d8d`, 606 walks each):** cpu×4 — 0 defects; reload — 0;
  net 400 — 0; duo — 2, both cured above (the strand; the hero's absorb inside a frame gap).
- **THE NETS UNDER GREEN TESTS, AGAIN (the whole suite on `713e8d0c30`, CI run 45110190541 — 1 497 passed).**
  *`played-hero:target`* was not closed by taking the prewarm's word away: the FLIGHT's own wait then ran its whole
  budget after the prewarm had spent one — a card hanging 3.4 s over a place that was never coming (a play hosted by
  a step whose shelf is away, `console-sponsor-colony`). **One budget, counted from the arm** (`41f16b29f5`): the
  prewarm hands its deadline over with its answer, the flight waits what is left (a 320 ms floor).
  **…and with one budget the line named its CAUSE (the whole suite on `d575cd2cd7`, run 45131828798 — 1 316 of
  1 316 passed in eleven shards read): «Orbital Construction Yard · workspace:lifting · no landing place registered»
  — not the sponsor's project, the NEXT prelude.** The registry of landing places was ONE slot with three providers
  (the start's «РАЗЫГРАНО» shelf for its whole life; the table's overlay and a composer's receiving stage for one
  scene each): the second wrote over the first, and leaving it took the slot with it. After a play from the hand
  hosted inside the start the shelf's place was gone for the rest of the opening — every later prelude lifted, hung
  and dissolved where it stood instead of flying onto the shelf: a defect the PLAYER saw, read off a net under a
  green test. **A stack** (`providePlayedHeroTarget` — a provider that leaves gives the front back to the one before
  it; the hero's spec holds it).
- **THE CLASS, LOOKED FOR EVERYWHERE — «a registry of ONE slot with more than one provider» (the owner, 2026-11-23:
  not only freezes — the plain UI/UX defects too, and the same class in other places).** Twenty-three registries of
  that shape in the client (`if (slot === mine) slot = undefined`); all but two have one provider. The two:
  - **THE PAD's OWN HANDLER (`consoleRouter.registerConsoleIntentHandler`) — a dead screen, by reading and by a red
    spec.** The shell registers for the whole game; the campaign map standing INSIDE the endgame workspace installs
    its own menu pad over it; leaving, it cleared the slot — «B returns to the results» returned the player to a
    screen that heard NOTHING until a reload. No net could cure it (every rung of the arbiter «releases» surfaces; no
    surface was wrong), and the one e2e that walks the scene reloaded right after B and never pressed. A stack
    (`consoleIntentHandlers.spec` — red before, green after); `console-campaign-endgame` now walks the focus on the
    results after the map has left.
  - the receiving stage's effect hooks (`provideReceivingEffectHooks` — two composers mount the stage): a stack too.
  The setter-shaped registries (`register…(undefined)` at the leave — forty of them) were read the same way: three
  have two setters, each pair exclusive by construction (the draft's tray and its workspace's shelf; the start's dock
  layer and the carryover picker's; the campaign viewer's name) — nothing to cure there.
  **PROVEN IN A BROWSER (CI run 45146062455 on `bcb453efbc`, ×3):** `console-campaign-endgame` walks the focus on
  the results after the map has left — green; `console-sponsor-colony` — not one `played-hero:target` line, the
  next prelude lands on the shelf.
- **THE HONEST BEAT TRACK, READ WIDE (2026-11-23).** The bottle, `fz1`, ~590 of the 606 tables (five processes — one
  runs out of heap past ~165): **two quiet beats on healthy tables, both pauses somebody wrote and nobody declared**
  — the standard project's read (a span, `0be1b6082f`) and the action commit's minimum beat
  (`card-actions:executing`, 720 ms: the source card's impulse, a GSAP episode behind a timer's backstop — a node
  of the wait graph now, `action-commit:settle`, `b8be73721f`). The box, a real browser, the new head, `fz3` · duo
  (the first 152 walks): defects 0, not one quiet beat, not one quiet `game > none`. The gate on `ce4a44eb63`
  (45135036164) and on `a244fdb717` (45140399351): both seeds green. **The 1 Hz beat sampler is gone**
  (`a244fdb717` — `observeBeatStall` / `tickBeatStall` had no caller since architecture v2: the beat is judged by
  the frame's own bound and by the arbiter's `beatOwed`; what this journal called «the beat stall guard's door» is
  therefore a door over the ARBITER's rung 25, to be decided on the whole suite's honest reading — run 45148414617).
  *`scene-transition/hold-bound/board-fit`* stood under three more green tests (`console-old-mining-colony` B,
  `console-medical-institute` A·B, `console-rail-value-badges`) and NOT ONCE in thirty on a repeat of two of them
  (45128453374) — a race, and its line named nothing. **The hold says what it was waiting for** (`d575cd2cd7` —
  `deferSceneReveal(name, maxMs, standing)`: the stage, the fit, the tween, what is owed, the passes spent and the
  trail of what each calibration pass found). A measure; the cure follows the next whole run's reading.
  *Its first word (run 45131828798):* only the Moon's board spoke — `tween on, 0 stable · owed nothing · passes 1 of
  6 · trail +87 drift size 116,-14 off 73,-21 > +143 banned by a tween`: one pass found a drift, armed the tween
  guard, and the guard never read the transform at its target for the whole six seconds (the frontier's board —
  the tween check's own early returns leave `boardTweening` standing). The three tests of the premium scope did not
  fire in this run: the race is still unnamed, and the word is there for the run that catches it.
- **THE ENGINE FUZZ's FIRST NIGHT ON CI — finding #99, closed (`ed96b620b9`).** Seed 2078000753: Project Inspection,
  the last card of a hand, offered Ceres Tech Market's action again — «discard 1 card of 0», refused by the engine.
  A copier played from the hand is still IN the hand while it is judged, previewed and played; an action that needs
  a card in hand read the copier as that card. `repeatableActionCards` judges the hand the action will HAVE
  (`ProjectInspection.spec`; the seed in `engineFuzz.spec`; the CI proof run 45131833031).
- *THE GATE WENT RED ON MY OWN WORD (run 45083901169, `6725ceeb31`):* `wait-graph/unshaped`, eleven records — the
  detail the hero's target got that night carried brackets of its own, and the line's readers take the first `)` for
  the end of the owner's part. A wait's word is said without brackets now (`ceilingWait.ts`, `waitGraph.ts`), as a
  spec (`ceilingWait.spec`); issue #97, the gate re-run 45090714426. And the ratchet of bare ceiling waits is at
  ZERO (`2b9b03e328` — the last twenty-seven named, a delegated pass read line by line).

**STAGE 4, STEP 3 — WALKED OR DECLARED: 100 % OVER THE UNION (2026-11-22).** The corpus is the union of every pass
there is: the whole e2e suite on CI (1 502 tests — the fixture files the kernel's coverage since step 2), the monkey
in the bottle in every mode (plain, guided, reload, the hidden page, the broken wire, the shrink), the monkey in the
real browser — **3 421 walks**. Flows 247 of 285 opened, frame kinds 13 of 13, machine moves 43 of 83.
- *The frame's protocol* (`consoleWorkspaceFrame.FRAME_PROTOCOL`). The frame machine takes any phase from any phase,
  so its universe was every pair — 52 moves, 20 walked. The other 32 were never «unwalked»: 18 of them nothing in the
  product makes. The set it does make is written down (nineteen moves by phase, each read off the walks); a write
  outside it is still made (the record's one writer never refuses) and SAID — `[workspace] … off the frame's
  protocol` (shape `off-protocol`, info: a decision for the protocol, not an incident), and the coverage's universe
  is the protocol (`flowMachines.protocol` → `machineUniverse`), so such a move reads as `unlisted` in the walks'
  report and fails `kernel-walked --gate`.
- *The ledger* (`tests/client/bottle/kernelUnwalked.json`): every one of the 38 flows and 40 moves no pass walks,
  each with its reason — **debt 0**. By kind: 12 flows are DEAD declarations (the desktop endgame tree, which mounts
  only under `!consoleNative`; `start-setup-reveal`, `played-cards-pick`, the colony trade's `glide` answer — nothing
  arms them; a hold whose supplier no flush can see true), 9 stand outside a game or in a dev playground, 3 are
  failure paths, 14 are rare product paths with what a walk must do to reach them. A lazy component scope
  (`useFlowScope`) opens at its first WAIT, so «never opened» reads «its waits were never armed», not «never
  mounted» — the reading that makes the list short and true.
- *The guard* (`tests/scripts/kernelWalked.spec.ts`): no row without a reason; no row for a flow the sources no
  longer declare or a move its machine no longer has.
- *What the ledger names as work:* **the remote colony bonus** (`surface:colony-controller` — another seat trades
  where the viewer is settled and the bonus asks: a real product path no spec walks); the overlay-hosted played-card
  hero (`played-controller` / `played-overlay` — 3 421 walks never made it: reachable?); `presenting → abandoned` and
  the completing beat's bound (a story that hangs — the synthetic-layout pass); the claim's exits from `held` (a
  late answer behind a broken wire). The dead declarations are deletion candidates, the desktop ones with their wave.
Next: `kernel-walked --gate` on CI over the suite's corpus joined with the bottle gate's; the synthetic-layout pass;
socket faults; a spec for the remote colony bonus.

**STAGE 5, STEP 1 — THE ENGINE FUZZ (2026-11-21, branch `fz/s5`).** `tests/fuzz/`: random LEGAL games on the real
engine, in process, seeded — a random legal combination of the in-scope expansions, all twelve boards, 1 – 3 human
seats with or without MarsBot — and after EVERY answered question: I1 the table is alive (`tableStandsDead`), I2 no
seat holds a question nobody can answer (the engine's judge, and the generator over the WIRE model), I3 the deferred
queue is drained between answers, I4 an answer is taken or refused — never a crash; S nothing was said to the server's
error sink. `randomAnswer.ts` answers every prompt model type (a compile-time exhaustive switch). A smoke rides the
server suite (24 short games, a determinism test, five controls that plant a defect for each judge, a baseline of
known classes); `npm run fuzz:engine` is the long run (`TM_FUZZ_GAMES` · `_SEED` · `_STEPS` · `_MINUTES` · `_OUT`;
`TM_FUZZ_REPLAY=<seed>` stands one game up again).
*The first run:* 2 652 whole games, 685 084 answered questions (742 steps / s) — no crash, no dead table, no
unanswerable question — and ONE real defect, in two forms: **the effects of MarsBot's final greeneries were never
played out** (`Game.takeNextFinalGreeneryAction` went on to the end of the game with whatever the bot's placements
deferred still queued — the neighbour's Philares never asked which resources to take, a placement bonus counted and
never paid). Fixed in the engine (the queue runs out before the loop goes on), held by the two seeds replayed whole.
Next: reload equivalence (save → load → the SAME question), the batch route, shrinking, the nightly run.
*The second run* (fresh seeds 50000+, thirty minutes: 5 648 whole games, 1 452 618 answered questions, 817 steps a
second) named six classes, each in one or two games. **All six are closed** — five in the engine, one in the judge —
and each is held by its seed replayed whole (`engineFuzz.spec` «the second run's finds stay closed») beside a spec of
the defect itself; `TM_FUZZ_REPLAY=<seed> npm run fuzz:engine` replays any of them. **The baseline is EMPTY.**

| class (seed · step) | what happened | how it is closed |
| --- | --- | --- |
| `I2-none\|payment\|Neptunian Power Consultants` (55496 · 70) | two oceans of one chain are OFFERED while the purse holds the five; the second bill comes due on an emptied purse — a payment nobody can make | the bill is an offer (`skipIfUnaffordable`), judged by its own purse (steel counts) — `NeptunianPowerConsultants.spec` |
| `I4\|or\|world-government:solar-phase\|Overwriting waitingFor option with or` (50337 · 200) | the World Government's ocean wakes a card's question for a seat that still holds the sitting's soft confirmation: the engine throws, and the same answer throws for ever | `DeferredActionsQueue` — a question the queue raises takes the slot from the confirmation; the record is the server's, it is asked again when the slot is free |
| `I2-none\|or\|Head Start` (51456 · 7) | «both actions must be taken» on a menu with no «Pass»: a seat with no action left is asked a menu in which every row is refused | `Player.takeAction` — a bonus action nobody can take is FORFEITED by the engine and named in the journal; both judges of the unanswerable question learn «a list of cards to play with none enabled» — `HeadStart.spec` |
| `I3-refusal\|or\|Lake Marineris\|No available spaces` (50926 · 187) | MarsBot's three polders and a seat's Mohole Area took the ninth ocean's cell: `canAddOcean` said yes with nowhere to put one — a paid card refused half-played, and a table that could not END | THE SEA KEEPS ROOM FOR ITS OCEANS (`MarsBoard.seaKeepsItsCells` — a tile that is no ocean may not take a cell owed to an ocean; gate, named reason and grid read one set) + two floors: an ocean with no cell is skipped and said, a full sea is a finished sea — `SeaKeepsItsCells.spec` |
| `I3\|option\|start:corporationPay\|…PharmacyUnion.onCardPlayedByAnyPlayer` (50072 · 6) | a reaction queued for a seat that had ALREADY left the research phase: nobody ran it until the action phase, a reload lost it | `Game.playerIsFinishedWithResearchPhase` — each way out runs what the seats that are done are owed, and the phase turns only when no way out is still running — `ResearchBarrier.spec` |
| `I3\|card\|draft:standard\|…ArcticAlgae.onTilePlaced` (51755 · 102) | MarsBot's research step woke a seat's card while the seat still held its research question | NO DEFECT — the judge's law: the research phase drains per seat, work queued for a seat still in it is OWED on its way out (this also explains the first run's by-design row, which left the baseline) |

What the second run taught the instrument: a class whose key carries a CARD is a law the judge does not know yet —
it is written as the law (one line in the judge), never as a baseline row per card. Next: the third run on fresh
seeds over the fixed engine; reload equivalence (save → load → the SAME question — the research barrier's lost
reaction is exactly the class it will name); the batch route; shrinking; the nightly run.
*The third run* (the fixed engine, fresh seeds 60000+ and 80000+, thirty minutes each in two processes: about 6 400
whole games) named **no class at all**.

**STAGE 5, STEP 2 — RELOAD EQUIVALENCE (2026-11-22).** «Save → load → the SAME question», as a check of the fuzz
(`FuzzHooks.reload`, `TM_FUZZ_RELOAD=<n>`; the suite's smoke judges every save). The deferred queue is never
serialized and a prompt is not either: what a loaded game ASKS is re-derived from its phase. So the check stands
where a reload really lands — AT A SAVE, read where it reaches the database (`GameLoader.saveGame`), and only when
nothing moved after that save in the same answer (the engine going on past its last save is the upstream design: a
reload there goes back). The save is loaded into a copy by `Game.deserialize` — the very road a restarted server
takes; the copy saves nowhere, draws from a random stream of its own, and the spec holds that the live game plays the
same game with the check on. Every seat of the copy must stand on the question its seat of the live table stands on
(`R` — another question; `R-model` — the same question with another body; `R-load` — the save does not load).
*The first reading:* 120 whole games, 32 509 answers, **15 568 saves loaded** — and two families:
- **A SAVE UNDER A QUESTION ONLY THE QUEUE CAN ASK — a real loss.** In the Parliament a law's free colony was built on
  Europa; the build's ocean was still asked — by the queue — when another seat was offered its early close and the
  sitting SAVED. Loaded, the sitting adjourned with the ocean never placed; the same with a production to lose and a
  resource to choose (seeds 113 · 118 · 177). The Parliament's resumable driver covers a law's own STEPS; a
  consequence of a step's answer is the queue's. **The law is the engine's, in `Game.save`: no save is taken while a
  question the deferred queue raised stands** (`DeferredActionsQueue.asksAnyOf` — a weak set of the inputs it asked,
  so one that no longer stands holds nothing). The last save before it holds — a consistent point by construction:
  a reload goes back to the answer that led there, nothing is lost and nothing is paid twice — and the table is told
  all the same. The action phase always lived by this (`takeAction` saves once its queue has drained); now it is
  written where every save passes. `tests/liveness/SaveLaw.spec.ts`.
- **A CARD's `warnings` ARE THE HISTORY OF A PROCESS, NOT STATE.** They are written onto the card object by its last
  PLAY evaluation and read by every list that shows the card. A discarded card kept them; the discard pile is
  shuffled back into the deck — and the card came back in another seat's draft, or in the research buy, wearing a
  warning about a play nobody was weighing (the live table showed it, the same table loaded did not). `Deck.discard`
  clears them. What a seat's view leaves on cards by its HYPOTHETICAL evaluations (a law's discount, a staged play)
  is the same class and is still there: the check reads `warnings` apart, and the finding stands in this line.
- One more thing the check named and that is no reload's defect: a forecast fact without a fixed id is numbered by a
  counter of the process (`effectForecastPreviews.baseFact`) — two builds of one model never agree on it.
With the law and the fix the three seeds replay clean, and the smoke holds the check on every save.
*The long run with the check on* (`TM_FUZZ_RELOAD=2`, fresh seeds 90000+: 381 whole games, 98 761 answers) named one
more class, in one game (90013): **a save in the SOLAR phase loads without the World Government's step.** With the
Parliament the sittings save inside that phase — a seat closing its sitting while the first player still chooses —
and `Game.deserialize` knew the Solar phase only in its «owed» form (`sittingAcks.owedWorldStep`): the plain one fell
through to «the action phase», so the first player was asked their ordinary turn in the Solar phase and the World
Government never acted. A load now re-asks the step, as it does a draft's pick and the research buy
(`tests/liveness/ReloadSolarPhase.spec.ts`).
*The night's job* (`.github/workflows/engine-fuzz.yml`, 22:43 UTC): forty minutes of games on a range of seeds nobody
has played (the day's number × 100 000), the reload check on every second saving answer. A class the baseline does
not hold is FILED by its seed (`scripts/ci/findings.mjs from-fuzz` — `engine-fuzz|class|<class>`: what the judge
said, the seed and the answer, the command that replays the whole game on a laptop, and its proof — that seed played
again). The same filer now names the one-owner law's red by its verdict and tables (kind `owner-law`): the night #84
was found it was filed as «red with nothing named».
*Its first run on CI* (a five-minute trial, 107 games on the day's range) named a class nobody had seen and filed it
by itself (#85, #86 — seed 2077900043): the chairmanship SAVED the moment its quest was answered, with the trade's
colony bonus still waiting in the queue behind it — loaded, a settler's «Collect N cards» was never asked. **The save
law, whole:** no save is taken while a question only the queue could ask stands OR the queue still holds work a load
would not queue again (`DeferredActionsQueue.holdsWorkNoSaveKeeps`; the one exception is declared on the action —
`requeuedOnLoad`, the opening's colony removal); the colony bonus, which asks every settler around the queue's one
door, says its questions to the queue (`noteAsked`). The same range of seeds played again on CI: no class.
*What the law costs, said plainly:* a reaction left queued for a seat through a per-seat phase (the research buy —
MarsBot's research step waking a seat's card) now holds every save until that seat's way out; a server restarted in
that window comes back at the save before the phase. It trades a silently wrong table for a few answers to give
again — and it is the reason to drain such a reaction at once (the open half of «the research phase drains per
seat»). Next: that drain, the batch route, shrinking.

**STAGE 6, STEP 1 — THE AUTOPILOT: WHOLE GAMES THROUGH THE REAL CONSOLE, IN THE BOTTLE (2026-11-23).** The monkey
walks sixty presses from a fixture and never ends a game; what a game does only as a WHOLE — a stack opened and closed
two hundred times on one page, a research every generation, the finale after all of it — no pass had stood on.
- **The instrument** (`tests/client/bottle/autopilot.ts`, `autopilot.bottle.ts` — opt-in, `TM_BOTTLE_AUTOPILOT=1`):
  a table the engine fuzz draws from its number (`fuzzConfig(n)` — every in-scope expansion, MarsBot in three games of
  four, one to three humans, every board), played from its first press to the final scoring on the manual clock. THE
  VIEWER presses what the bar offers (the guided pick, with a pilot's weights — A and RT carry a flow on, a look is
  opened seldom and closed by the next press) and passes the way a player does — the basic wheel's ↓ and its confirm;
  THE OTHER SEATS answer by the fuzz's own generator through the server's door (`seatAnswersRandomly`); a question the
  walk did not get through in its budget is answered the same way FOR the viewer and COUNTED by type, with what stood
  on screen (`doors` — where the screen and a seeded thumb part). A game is filed as a walk is (`cause-classes/…` —
  the journal by class, the one-owner measure, the coverage) plus its own numbers, so `monkey-report` sums a pass of
  games and holds the same laws. By hand on CI: the workflow `Autopilot` (games dealt over shards; no schedule yet —
  the first passes are read before a baseline is written).
- **ITS FIRST GAME FOUND A WEDGE NO PASS HAD SEEN** (`ap0:1` — two humans, Vastitas Borealis Nova, generation 11).
  The viewer's corporation pays for the research with a resource; the server answers the buy with a `payment`; the
  player minimizes the workspace on that stage to read the board («Свернуть» — the most ordinary press there is) and
  returns. «Свернуть» parks the stack and UNMOUNTS the surface; the instance that mounts on the way back knew nothing
  of the purchase already committed: the terminal plate waited for a discard exit that had left with the first
  instance (`discardsSettled`, a ref of the component), the terminal beat was never armed, the completion latch
  (`draftWorkspaceState.completion` — module state, the frame's lifetime) never fell. **The research stood over the
  player's turn for ever, and the research of every later generation opened in a workspace whose only verb was
  «Свернуть» — the game was over for that seat until a reload.** No net could name it: a `browse` frame is the
  player's own time, a phase root is the anchor rule's, and the anchor rule read the phase alive off the same latch.
  - **The law** (`.claude/rules/console-flow.md`, the frame's section): a latch that extends a frame's life is finished
    by something that lives as long as the frame. Here: the receipt is module state (`receipt`); an instance that
    mounts inside a completion has no exit to wait for and arms the terminal beat itself; the zero-buy read is a wait
    of the FRAME's scope; and `draftFrameLive` holds the frame on a completion only while it stands on the live stack.
  - **Proved both ways, in both worlds:** the bottle's replay «a research surface that leaves inside its completion»
    — RED with the fix off (`completion: flights` for good), green with it; the e2e
    `console-draft-workspace` · «свернуть on the pay stage and back» on the box in a real browser — RED on a build
    without the fix (the workspace stood the whole sixty seconds of the poll), green with it; the same game played
    again: 12 passes by the wheel, none through the door.
- **What the first games say of the instrument itself:** with jsdom's 0×0 layout a game names one class of its own,
  `invariant/broken/start-flight:no-source` — a row of `LAYOUT_BLIND` now (a corporation carried from a measured
  face; the whole e2e suite walks that start in a real browser and has never named it). With the SYNTHETIC layout the
  board's framing probe never rests and everything behind it runs to a ceiling (`board-geometry:stable`, the remote
  landings, the finale's hand-over at 45 s) — the layout's artifact, read once and not chased: the autopilot's border
  is the gate's (`none`).
- **Next:** a pass of games on CI (`Autopilot`, 24 games), read class by class; the baseline and its gate; the same
  pilot in a real browser on the box (the stage's number is «100 whole games per map set, 0 episodes, 0 rebuilds»);
  the soak.

**STAGE 6, STEP 2 — THE FIRST PASS OF WHOLE GAMES, AND «A GATE THAT NEVER OPENS» (2026-11-24).** CI's verdict on
`c1531646fb` first: the whole e2e suite green (45258973293), the freeze gate green (45258980832), and the autopilot's
first pass — **24 whole games in the bottle (run 45258986188): 23 played to the final scoring, one stood at its cap;
no rebuild inside a game, no table nobody moved.** What the pass named, read class by class:
- **THE TABLES WERE NOT ALL THE PRODUCT's.** The fuzz draws the ENGINE's legal tables; three of twenty-four drafted
  BEFORE the game (`initialDraftVariant`), and the console has no surface for that question at all («expected draft,
  on screen nothing» — a stranded prompt, the arbiter curing it every few seconds). No screen of the creator sets it
  (`buildCreateGamePayload`: `initialDraft` is the default, false — as is the prelude draft, and Solar Phase goes
  with Venus and without the bot, never apart). The pilot's tables are narrowed to what the creator can make
  (`bootPilotTable`); the pre-game draft is FRONTIER, said here so nobody reads it as covered.
- **A GATE THAT NEVER OPENS — the deaf screen's third shape, and the arbiter could not see it.** Game 6 stood on
  «Добор карт» for six generations: «A Взять» on the bar, every press swallowed by `reveal-busy`. The surface's
  handler TOOK each press, nothing was dropped, the screen read `accepting` — the arbiter content, for good. Two
  things, both built:
  - **the arbiter counts an A / B a deliberate gate swallowed OVER NOTHING** (`inputEcho.verbAbsorbed` — counted at
    the router by the dispatch's own bracket; `supervisorController.quietAbsorbed` — only at a look where the graph
    names nothing in flight: `flightsInTheAir`, the doors' own reader). A gate over a declared flight is doing its
    work however long the flight takes; a gate over nothing will not open by itself — three presses, five seconds,
    `presses-no-effect`. (Counted bare, it named the bottle's `nobel-prize` falsely — a claim's arrival waiting for
    its surface, a declared state of the claim machine — within the hour: the reason the term reads the graph.)
  - **the gates it named, cured where they are.** ① The reveal's TAKE TURN ended only on the `animationend` of the
    slot's CSS turn — an event that does not come when the slot is re-made under the turn, the animation is
    cancelled, or the renderer has no CSS clock (the bottle: jsdom runs none — it stood there for good and said
    nothing). The turn's end is a declared ceiling wait now (`reveal:take-turn`, the sheet's 560 ms + a net, on the
    motion's ceiling clock): the event still ends it, a turn whose event never came commits at its ceiling and says
    so (a row of `LAYOUT_BLIND` in the bottle, where it always does). ② The fullscreen VIEWER's `zoom-flight` — named
    by the new term the hour it was written (the bottle's `fz1:aerospace-family`): «X → A Разыграть» flies the card
    into the composer and raises `zoomClosing`, whose only unwinder was the dialog's QUEUED 'close' event; late, the
    composer's «A Подтвердить» is swallowed for a task — never, the screen is deaf for good, B included. The plain
    close had learned this twice (CI 42223555435; the monkey's two-seat walk) and unwinds in a `finally`; the
    hand-off and the depart did not. Every flight that takes the viewer away unwinds it itself now
    (`unwindZoomFlight`, fenced by the open token). Replayed in the bottle — RED with the unwinding off.
  - With both: game 6 plays through its draws by itself (7 generations in 420 presses, no pass through the door).
- **THE SAME PILOT IN A REAL BROWSER** (`tests/e2e/console-autopilot.spec.ts`, `TM_E2E_AUTOPILOT=1`; the workflow
  `Autopilot`, `where: browser | both`): the bottle is minutes a game and is blind wherever a rect or a CSS clock is
  needed — half of what the first pass named cannot be told from that blindness by reading alone; the browser is ten
  to twenty minutes a game and sees everything. The solo player against MarsBot (three games of four) from the first
  press to the final scoring, a table the creator's own payload makes, judged by the harness's guards and filed by
  cause class like a walk. This is the instrument the stage's number is read on.
- **ⓐ CURED — A HOST ADOPTS ONLY WHAT IT CAN PRESENT (the ninth game, replayed at its own commit).** A card played
  from the hand whose play moves the Hydronetwork onto a stage with a choice, WHILE a draw is pending for the viewer:
  the reward choice stands as a step of the play (`hand:configure > hydro:configure`), «inside a flow» by its phase —
  and the adoption net (`consoleOutcomeAdoption`: «a batch belongs to the workspace the player stands in») gave the
  batch to `hydro`. The Hydronetwork's zone lives in its COMMIT scene alone; the claim stood `awaiting` with no zone,
  the hydro flow — which rightly does not count a batch that is not its own — walked on to its result, and the result
  could not conclude under a claim it «hosted»: **«A Продолжить» on the bar and nothing behind it, ten seconds,
  until the arbiter's ladder** (the probe at the standing beat: `claim {host: hydro, stage: awaiting, zone: ''}`, the
  section on its `--result` layer, no `[data-embed-slot="hydro"]` in the document). Not the bottle's blindness —
  nothing of it is measured. The law is the table's own («the card actions' composer is not in it: its zone never
  mounts for a foreign batch»), written for the Hydronetwork too: `outcomeAdoptionHost` gives `hydro` only while the
  frame's zone is published. With no host the batch keeps its standalone presenter, at once. The same game at the
  same commit with the fix: the play ends, «Карты · A Взять» stands over the board, the game names nothing.
- **THE SECOND PASS — BOTH WORLDS (CI run 45302846679, on `bdf3b9839e`).** *The bottle, sixteen games of the
  product's own tables:* **16 of 16 played to the final scoring**, and what they name fell from twenty-six classes to
  four (`board-card-bonus:hover` ×2 and `notifications/band-no-cause` — measured ends, to be confirmed blind;
  `stranded-prompt/parliamentphase`; one `covered-prompt/cardselect`). *The real browser, its first ten games:* six
  played the solo player against MarsBot to the final scoring (thirteen to twenty minutes each; 900 – 1 250
  presses), four stood at the cap of 1 400 in generations 13 – 17 — and five of the ten named NOTHING AT ALL. What the
  rest named: the same `stranded-prompt/parliamentphase` (so it is no blindness of the bottle), one
  `remote-placement:watchable-board` ceiling, one `board-beat-park` story — and two of the start director's cures,
  red by the harness's contract, which were the PILOT's: it answered the opening's questions over the API while the
  scene stood (states only a second device makes). The browser's pilot seeds the opening before the page opens now.
- **ⓑ CURED — THE SITTING's QUESTION LEFT BEHIND ON THE OVERVIEW.** The player stands on the Parliament's overview,
  opened by themselves to read, when the generation ends. The overview serves the sitting's question in place («A
  Открыть голосование»), so the gate acknowledges the beat — its home stands — and the plate is never shown; B said
  «На поле» and left: a board with no plate and no way back, the stranded guard three seconds later. The sheets'
  own law (`deferShellTask('board')` before a leave) was missing on the Parliament's close alone. Now B sets the
  question aside and says so («Свернуть» — `ParliamentCommandsInput.questionOwed`, by the stack's registry), and the
  board offers «Вернуться к заседанию». The same game, the same presses: nothing named.
- **OPEN, to be read on the next pass:** ⓒ the draft's plate «did not come in its bound» behind a start that still
  stood (the take turn's consequence — gone from the second pass); the two measured-end classes above; the one
  `covered-prompt/cardselect` (bottle game 8).
- **THE SOAK's FIRST NUMBERS** (`AutopilotOptions.sample` — once a generation, at the same place: the viewer's action
  menu with nothing on the stack): a sixteen-generation game against the bot grows from 1 158 DOM nodes to 2 309 and
  from 24 kernel scopes to 50 — read by kind, all of it the BOARD filling (a tile's ownership cube is forty SVG nodes:
  19 cubes by the end) and the scales' markers; waits and armed timers stand flat (12 – 22, no slope). No leak named
  by one game; the series rides every game's file now, so a pass says it of all of them.
- **THE BOX is unreachable since the night** (the chain of `fzz-*` passes died with the session's machine; four of
  the eight shards of `fzz-fz3-duo` on `af6a97cc9c` are in: 186 walks, 0 defect rows, no ghost, no quiet beat). CI
  carries the verdicts meanwhile.

**STAGE 6, STEP 3 — THE END OF THE GAME, AND TWO PROOFS THAT SAID «NOT YET» (2026-11-24, the night's second half).**
Six more whole games in the bottle (25 – 30, local): all six finished, four named nothing. What the other two and
the night's proof passes said:

- **THE ARBITER's NEW TERM, REFINED BY THE GATE** (`7667667ab7`). The gate on `8e547fd8cc`, seed `fz0`, named
  `liveness/stall/presses-no-effect/actionmenu/board/deaf` on `backroom-deal` (#105): three presses swallowed by the
  fullscreen viewer's open and close flights — a third of a second each, honest gates — scattered over a quarter of
  a minute of one unchanged board, summed into «three presses with no effect». A gate that never opens is, at every
  look, a gate that is closed NOW: `quietAbsorbed` counts what was swallowed since the last look only while a gate
  still STANDS, and the standing gates are part of the arbiter's picture (a gate opening is the screen changing
  state). With the viewer's unwinding off the dead gate is still named — the term keeps what it was written for.
- **ⓒ CURED — NOTHING IS ASKED AFTER THE END** (`7f65771514`; game 30, solo against the bot, Turmoil Redux). The
  generation the bot's clock allows last ends, its sitting runs — and an ordinary sitting does not wait for its
  confirmations (the soft gates), so the turn-over ended the game with «Закрыть заседание» standing in the slot of a
  FINISHED game. On the console: the sitting's page over the final scoring, A throwing («game transport used before
  startGameTransport» — the transport is over with the game), the frame on «Выполняется…» for good, a dead end the
  graph had no door for. And the answer, had it reached the server, would have saved the finished game back as a
  RUNNING one — a row the purge of unfinished games takes. The law is the server's: whatever a seat still owes the
  generation the game ends behind is a BARRIER of it — the game's last sitting waits for its confirmations
  (`sittingIsBarrier`: the final one, and the one MarsBot's clock ends the game behind —
  `Game.endsBehindThisGeneration`, record field `endsGame`); a save standing at the END with a record drops it on
  load. **The engine fuzz holds it — invariant `I2-end`** («a seat asked in a finished game», with its control): with
  the barrier off the long run names it in 6 games of 400 (seed 70034, pinned), with it 400 games end clean. The
  same game on the console, the same presses: A lands, the game ends behind it, nothing named.
- **ⓓ CURED — A MINIMIZED FINALE ALWAYS OFFERS ITS WAY BACK** (`9351d30cb7`; game 29,
  `wait-graph/dangling/deferred:n`). The final greeneries: a greenery lands, its bonus deals cards, the next
  greenery is asked while the cards are still on their way — «B Свернуть» — and the board comes back with NO plate
  for as long as the scene plays. The finale session keeps its own prompt from the gate while the player stands in
  it; the minimize gives that prompt a beat, born by the press, and the beat waited for its first presentation like
  an interruption from elsewhere — and, held, switched off the minimized finale's own restore plate. A beat of a
  minimized finale is presented at birth (the player set the question aside themselves); the graph's set-aside node
  of such a finale waits on that prompt's plate. Press 818 of the same game lands on «Поле · A Разместить
  озеленение». Class replay (`two-player-finale-trigger`, a scene planted as still playing): **the first two cuts of
  the replay were GREEN WITH THE LAW OFF** — the fixture's screen was quiet at the press, and then the prompt had
  already been admitted (the deferred road serves it); only the state the game was in — asked, not yet admitted —
  bites. A replay is proven by its red, never by its green.
- **THE PLATE's COVER — THE PROOF PASS SAID «NOT CLOSED», AND WHY** (`50b715edc0`). `424e30baa2` made the announce
  plate a cover of a flight's END; the proof (Monkey 45317014849 — the seed of the day on `venus-bonus-final-crowd`,
  six repeats) named «token painted under span.con-mandatory__open at the birth — stock:rating» six walks of six.
  The verdict judges an object source at its CENTRE; the token is born at the place the end names ON the object, and
  the plate stood over that place and not over the centre. The birth frame now asks the birth POINT itself
  (`birthPointCovered` — what the paint's sentinel asks a microtask later) in both flights. Proof: the same pass on
  `9351d30cb7` (45324492006).
- **CI ON `2c5819b8af`:** the whole e2e 45313799855 green — 1 498 passed, 0 flaky, no net line.
- **CI ON `9351d30cb7`** (ⓒ, ⓓ and the birth point): the whole e2e 45324483668 green — 1 498 passed, 0 flaky, no
  net line; the freeze gate 45324487629 green on `fz0` and `fz1`; the Monkey proof 45324492006 — the plate's table
  ×6: records 0, gate pass (#103 / #104 closed). The queue of `ci-finding` is EMPTY: #100 was the «socket hang up»
  class closed in the harness before (`b5217ea088`), #101 / #102 did not reproduce in a hunt of twenty repeats each
  (45328817117 on `077cb67f98`).
- **THE SECOND PASS, READ WHOLE (Autopilot 45313803575 on `2c5819b8af` — before the three cures above): 45 games,
  43 to the final scoring, 2 capped by the pilot's own bound, 0 stuck, 0 rebuilds; 53 787 presses, 625 minutes of
  play; 15 % of the answers through the door.** In the REAL BROWSER 21 games of 24 named no class at all, and the
  three that did named exactly ⓒ (two games — the bot's clock, in generation 18 with Prelude and 20 without) and ⓓ
  (one): the browser's half stands on what this night closed. The two jobs red by the harness were those two games.

**STAGE 6, STEP 4 — THE GATE OF WHOLE GAMES (2026-11-24).** The pass is one verdict now, the monkey's own report
taught the whole games' bar (`scripts/monkey-report.mjs` — `aggregateAutopilot`, «THE WHOLE GAMES»): N games, how
many reached the final scoring, which were capped and where, **a game STUCK and a rebuild each fail the gate by
name**, with the laws the monkey's gate already holds (no episode never cured, the one-owner law, the beat law, no
cause class the baseline does not hold). The workflow's `report` job sums each world against its own baseline —
`tests/client/bottle/autopilotBaseline.json` (what the bottle cannot see: two rows, each with why, each written only
because the browser's 24 games did not name it) and `tests/e2e/autopilotBaseline.json` (NONE: a real page sees
everything) — and files what it finds into the one queue (source `autopilot`; a finding is repeated by its GAME).
Run over the second pass it reads as it should: the browser red by the five classes of ⓒ / ⓓ, the bottle by three
open ones and by the one-owner law.
- **THE ONE-OWNER LAW OVER WHOLE GAMES IS NOT AT ZERO — two shapes the monkey's sixty presses never reached**
  (beside ⓒ's own rows): ① `band-APART · own:externalDraw > section:parliament` — a resolution's draw inside the
  Parliament, the function's band and the ladder's rung apart for a press (bottle game 18 AND browser game 19);
  ② `MISS · held:sitting` / `pad-MISS · section:colonies` — the sitting's tile asked while the player stands in the
  Colonies opened over the Parliament: the function says «board», the screen paints «colonies | parliament»
  (bottle game 18).
- **ⓔ CURED — ② READ PRESS BY PRESS WAS A LOOP NO PRESS LEFT** (the same game, replayed with its trace). The
  sitting steps aside for the board's story; the player opens the quick wheel and walks into the Colonies; the
  sitting comes back UNDER them (a phase root survives a lateral move) and asks — its tile, then its confirmation.
  The bar's title read «ПАРЛАМЕНТ» over the Colonies' commands and B read «На поле»; a shell task being live, the
  pad took that B for «minimize the workspace» wherever the player stood: BOTH frames parked, and «A Вернуться к
  заседанию» restored both — the Colonies on top again. The sitting's own page could not be reached; on a real
  table the seat, and with the sitting's tile the whole table, waits for good. **No net named it**: the door
  answered for the seat (the pilot's budget), and only the one-owner measure said that something was apart.
  «Back is one logical level», asked once — `workspaceLateralBackTarget`: on a lateral screen at its browse layer
  over another frame, B lands on that frame (the pad), says «Назад» (the bar — the same function), and such a
  screen names itself. Class replay (`parliament-aquifer-adjourn`): red with the function off, green with it.
- **THE THIRD PASS (Autopilot 45324765001 — games 25 – 48 on `9351d30cb7`, twenty-four NEW tables), held to the
  gate by hand:** the bottle 24 of 24 to the final scoring, the browser 20 of 21 read (one capped), none stuck, no
  rebuild — and the classes of ⓒ and ⓓ GONE from both worlds. What it named: ① again, and not as «one press» —
  thirty-three presses of one browser game. **① CURED AS A FACT OF THE FUNCTION:** a resolution's draw is a step of
  the sitting and renders nowhere until the stage's zone is published; until then the sitting walks its beats and
  the press is the sitting's — the draw is HELD BY ITS HOST's CLAIM (`claimHeld`, the band's word `held:claim`);
  the function had said «the draw serves» for the whole walk. The bottle's monkey over the twelve tables of the
  Parliament's draws: gate pass, the law at zero. And `story-due/board-beat-park` read at DEFECT tier in a browser
  (game 35 — three scale steps parked behind `workspace · sitting-rise`): a sitting on its way up beside a screen
  of the player's own rises behind that screen, bounded by its own net — the window was the player's; alone the
  rise stays the game's cover (`shapes.boardCoversAreThePlayers`).
- **STILL OPEN OF THE LAW:** `bar-APART · govSupport > played` (the World Government's choice under «Разыграно»: the
  bar stands on the prompt's commands, the press is the table's — one press of one game); the sitting's own tile
  under a lateral screen (the function says «board» where the sitting holds the tile behind «К полю»); in the
  bottle — `story-due/cell-resource`, `ceiling/cell-resource:stage`, `overdue/park:board-beat` (measured stages:
  to hold against the browser's games of the same pass before a baseline row is written).
- **WHAT THIS SAYS OF THE INSTRUMENT:** the pilot's DOOR hides exactly this kind of defect — a question the screen
  cannot be walked to is answered for the seat, and the game «finishes». The door's every answer is a row to read
  (`autopilot.doors` — where the seat stood, what the bar offered), and the one-owner law over whole games is the
  gate that does not let it pass in silence.
- **OPEN:** `wait-graph/ceiling/parliament-world:story-quiet` (bottle, three humans — the sitting's world step
  waited its whole 30 s for the board's story; being read on its own game); `notifications/band-no-cause` (the
  research purchase's payment is an ORPHAN event — `resource-changed`, source `payment`, no root and no category
  (probed on the engine: each seat's buy is a chain of one) — so a card that tells it has a band «−3 M€» and no cause
  to name; the page meets it only as an EXTERNAL event, i.e. the seat's own buy answered through the door / on a
  second device — three multi-human games of the pass. The cure is the producer's: the buy opens a root of its own
  with a category the journal and the cause line can name — a change of the journal's vocabulary, to do with its
  guards, not in passing); `console-leak-detector/covered-prompt/
  cardselect` (bottle: the opening answered through the door while the start stood — the pilot's own artifact, as
  it was in the browser before its opening was seeded).

**STAGE 6, STEP 5 — THE FIRST GATED PASS, AND THE BOX (2026-11-24, the day).** The box came back; its eight workers
play whole games in a real browser with a GPU all night (`tm-fz-tools/autopilot-lanes.mjs` — four detached lanes, two
games at a time each, games 101 … 300; results `tm-fz-box/.e2e-remote/fzp-ap`, summed at any moment by
`monkey-report.mjs … --against tests/e2e/autopilotBaseline.json --gate`). The first gated pass on CI (45334498030,
games 1 – 24 on `1e649acd2a`) did what it was built for: red BY NAME, six issues filed (#108 – #113).
- **ⓕ CURED — IN THE FINALE RT UNDER AN OPEN WHEEL FINISHED THE SEAT's GAME** (`61d50b6b92`; #113 — `bar-APART · quick
  > section:board`, the one-owner law's reading of the bar against the pad). At the finale's cell choice RT is the
  FINISH (a hold, irreversible) and its rung stands above the wheels; under the basic wheel opened over the pick —
  whose strip says «RT — the other wheel» — RT began the finish. The rung is the board's own verb where the board's
  bar stands, and never under an open wheel. Proof on the box (`console-final-greenery`, step ④): RED on the build
  before — the seat's game was finished — GREEN with it.
- **ⓖ CURED — A BOARD STORY BEING TOLD AT ITS DUE WAS CUT** (`10f0b3a5bc`; #112, and the box's games 107 · 108):
  «degraded after 30 s — {watchable: true, draining: true, drains: 1}». The board came into view at the end of the
  park's thirty seconds, the drain opened, and the due degraded it under its own motion — the scales snapping
  mid-glide. `OwedStory.telling`: a story whose release has begun finishes within a bounded grace (10 s).
- **THE LAW's LAST TWO ROWS OF THE PASS** — #110 / #111, the sitting's own tile behind its door to the board: the
  door is the placement's block in the question's facts (`c9e0449258`).
- **THE ENGINE FUZZ's NIGHT (#106 / #107), both closed in the engine (`1d2a5e4460`):** Solar Farm in the tableau with
  its cell still being chosen and Robotic Workforce in the same hand — the farm's production box threw and THE SEAT's
  WHOLE VIEW could not be built (a tile not on Mars yet produces nothing to copy); Psychrophiles' last microbe paid
  for Soil Enrichment — a plain Error (a 500 and a report) for the rules saying no: a refusal (`InputError`).
- **THE PILOTS GO HOME** (`1d2a5e4460`): at half a question's budget the pilot walks to the board, where the
  question's plate or its way back stands — «where the door answered» had named a habit of the pilot (it browsed the
  Parliament's delegate stage for four questions in a row), never a place of the product. Two bottle games: the door's
  card answers 5 – 8 → 1 – 2.
- **A HARNESS GAP THAT COST A GAME:** the API seeder answered «a production to lose» with zero of everything (game 103
  never began) — it pays the steps where the seat has them (`97230c9052`).
- **THE BOX SO FAR (build `c378f0de10`, the first 25 games): 25 of 25 to the final scoring, none stuck, no rebuild,
  the one-owner law at two stray presses.** Batches started after 08:28 UTC run the build of `1d2a5e4460` with the
  home-walking pilot (`fzp-ap/BUILD-CUT.txt`).
- **OPEN:** `wait-graph/dangling/deferred:n` in a real browser on a build that has ⓓ (the box's game 113 — a sitting
  parked, the question re-homed: another shape than the finale's, to read with a trace); `notifications/
  correlation-ceiling` in the same game («correlation 385 stayed open for over 90 s»); #109 — the bottle's
  `parliament-world:story-quiet` «in plain view for 11 s» (a story the bottle cannot tell — to hold against the
  box's games before a baseline row); #108 — `band-no-cause`.

**STAGE 6, STEP 6 — THE BOX's FORTY-FIVE WHOLE GAMES, READ (2026-11-24, later).** `fzp-ap`: 45 games in a real
browser, 43 to the final scoring, 2 capped, **0 stuck, 0 rebuilds**, 55 557 presses; the door answered 15.7 % of the
questions. What they named, and what was done:
- **ⓗ CURED — A QUESTION OF A PHASE STOOD UNDER ANOTHER SEAT's CHAIN** (`1e4fefc03d`; #108 and game 113's
  `correlation-ceiling`): a generation ending inside MarsBot's last turn asked the research buy and the draft pick in
  that turn's event scope — the seat's payment recorded in the bot's turn, the bot's correlation open for as long as
  the seats drafted. `Player.setPhaseQuestion`; the engine fuzz holds it (`C-phase`, with its control: 15 + 12 in 24
  smoke games with the law off).
- **ⓘ CURED — A RISE ARMED FOR A BUY THAT LEFT STOOD FOR THE REST OF THE GAME** (game 123 — three generations under
  «Планетолог · A Пропустить»; the bar is in 12 games of 45, both capped ones among them). The draft → research rise is
  armed by a VIEW and launched or finished by the screen that serves the buy as it mounts; a buy that left with no
  such screen mounting (here: answered at the pilot's door) left nobody to finish it, nothing heals an engaged scene
  and nothing re-arms over one — the bar read «A Пропустить» on every screen, the hand dock stayed hidden, the task
  frames kept their chrome dissolved, the shelf stood frozen on cards long bought. **An armed rise lives only as long
  as its buy prompt** (`observeDraftTransition`), and the bar says the rise's skip only on the screen that plays it
  (the pad has no rung of the rise's — over a lateral workspace the bar promised a verb A does not have). The
  real-player road to the standing form is narrow (the buy must leave without its screen); the transient one is
  multiplayer — a buy arriving over a lateral workspace before its plate takes the screen.
- **ⓙ CURED — A DRAIN STANDING AT ITS OWN GATE WAS CUT AT THE DUE** (game 143, on a build that has ⓖ: «watchable:
  true, looks 8/112, drains 0, gated ×10 by scene-settling»): the player came back to the board two seconds before the
  park's thirty ran out, a landing was still settling, and the due snapped three scales the drain was about to glide.
  The same class as ⓖ, one step earlier — the telling's grace covers a drain at a gate that ENDS BY ITSELF over a
  board in view (never a reveal standing for the player), the ledger keeps looking through the grace, and the gate now
  names its scene (`settling:<scene>` — it could not say behind WHICH).
- **THE PLATE's DOOR SAYS WHAT ITS FIRST PRESENTATION WAITED FOR** (`0612600dae`; game 127's `mandatory-gate/overdue/
  draft:gen2` named no cause).
- **THE BOTTLE's BASELINE, FOUR ROWS** (`8cc4675c3f`; #109 closed): `parliament-world:story-quiet`, the cell-resource
  story and its stage, the park's overdue drain — flights between MEASURED cells; the box's games name none of them at
  any tier.
- **THE DOOR's PLACES, READ WITH THE TRAIL — THE PILOT's HABITS, NOT THE PRODUCT's** (`fzr-rep`: games 113 and 123
  replayed on the new build — both to the final scoring, 0 defects; game 113's `dangling/deferred:n` and its
  correlation ceiling did not come back). At the board home, with the plate's «A Открыть» on the bar, the wandering
  pick chose the wheels four times of five; X at the sitting's results opened the viewer and eleven presses of A went
  INTO it while the bar under the dialog read «A К исследованию». **The pilots WALK TO THE QUESTION** in the second
  half of its budget (A at the home, what carries a flow on at the question's own screen, an open viewer closed) —
  two bottle games: every question but the start wizard's answered on the screen (card 55 – 61, option 17), the door
  5 – 8 → 1 – 2 → **0**. What the door answers from here on is a question the screen could not be walked to.
- **#114** (`console-campaign-tenders` «RT to the summary», once on a loaded shard; the hunt ×20 on CI — 45362158937 —
  none): the walk's window was four presses' worth of one machine — eight.
- **OPEN:** game 127's overdue plate (its door now says what the presentation waited for — to read on the next
  occurrence); the box's lanes move to the build of this step and the new pilot — stage 6's number is counted on them.

**STAGE 6, STEP 7 — TIME: THE SOAK AND THE FRAME BUDGET OF A PRESS (2026-11-24).** The stage's second number is «an
8-hour soak with flat memory and no long-frame growth», its row names «frame budgets of the key scenes on the box».
Both got their instrument, and their first readings:
- **THE SOAK** (`TM_E2E_AUTOPILOT_IDLE_MIN` — `console-autopilot.spec.ts`). A game enters and leaves by a full reload
  (`App.vue`), so one page's hours ARE one game's: the same whole game, and at every generation's sample point (the
  viewer's action menu, nothing on the stack) the page is LEFT ALONE; around each spell the browser itself is asked
  (CDP, after a collection of garbage) — the heap, the nodes, the listeners, the layouts and style recalculations the
  idle page did, its seconds of script, its long frames and warnings. The trial (1-minute spells) and the first spell
  of the real one (game 402, thirty minutes a generation — the box's lane `fzs-soak`, ≈ 8 h): **heap +0.36 MB in
  thirty minutes, +2 nodes, 0 listeners, 0 layouts, 1 style recalculation, 13 s of script (0.7 % of a core), no long
  frame, no warning.** A page at rest is at rest. The verdict is the whole series (`[autopilot-soak]` lines of
  `fzs-soak/batch-402.run.log`, `autopilot.spells` of the game's file).
- **THE LONG FRAMES OF THE WHOLE GAMES, READ**: 65 `[long-frame]` lines in 35 games of 70 — 0.5 – 0.94 s, «a press
  waited in it», four fifths of each a FORCED LAYOUT inside the press's own script. (The box played twelve games at
  once — every duration below is a loaded machine's, ×2 – 4 of a quiet one; the SHARES and the call sites are not.)
- **THE FRAME BUDGET's PROBE** (`console-frame-budget.spec.ts` + `frameBudgetEars.ts`, opt-in; the middle of a game by
  `TM_E2E_FRAME_BUDGET_GENERATIONS`): every everyday press of the board home, several times — the longest animation
  frame it made, the layout its scripts forced, EVERY layout-forcing read counted to its call site (stacks symbolized
  off the build's maps — `tm-fz-tools/symbolize_sites.mjs`), the writes onto the roots. Generation 7, 29 cards in hand:
  - the wheels, the pass confirm, the journal, «Разыграно», the information screen, a cursor move: **0 – 126 ms** —
    cheap at any size of the page;
  - **a SECTION that mounts is the heavy press: the hand 142 – 185 ms, the colonies 166 – 219, the Parliament
    388 – 437 ms (forced layout 312 – 348, 175 reads)**;
  - who: ① the shell publishes the stage's box as four custom properties ON `<html>` (`useWorkspaceBandGeometry` — the
    right rail leaves under a section, `--con-stage-r` changes) — an inherited property on the root restyles the WHOLE
    tree, and the next reader pays for it: the hand dock's `applyDockedPoses` (76 ms a Parliament open — for a dock
    that stands behind the workspace). Measured by experiment (the vars written once, on the box's worktree only):
    the colonies 166 → 100 ms, the hand 142 → 109, the Parliament 388 → 302. This is R16, with its number.
    ② the Parliament's own mount: `fitCondition` (the mount's first layout, 54 ms), then five read-after-write passes
    — `fitReading`, `fitParliamentCards` / `railOf`, `publishMidOffsets` twice (each offset read after a variable
    written on the field) — ≈ 110 ms more; ③ the board's `stageKey` on the clock (20 ms).
- **THE BOX ON THE BUILD OF STEP 6 (`d17564b913`, the pilot that walks to the question) — the first 22 games:**
  22 of 22 to the final scoring, 0 capped, 0 stuck, 0 rebuilds; **the door answered 2 questions of 842 (0.2 % — it
  was 13 – 16 %)**; the one-owner law, the band, the bar, the opening, the beat law, the edge — every APART / MISS /
  LATCH at zero over 12 400 presses. And the pilot that reaches the questions met what the wandering one never did:
  - **ⓚ CURED — THE ARBITER CALLED A HEALTHY DRAW «DEAF» AND TOOK THE PARLIAMENT HOME** (game 175 — the whole games'
    first EPISODE: «stall (presses-no-effect): 5s, 8 presses; task: externalDraw; top: parliament:committed; holder:
    deaf … stack-home»). The sitting stood on the «ПРИЁМКА» of one drawn card — «A Забрать карту · L3 Источник», no B
    — and B was pressed ten times; on a frame past its commit the arbiter judges every B a handler took, and its
    list of surfaces that own B knows a reveal by its shell's class — an embedded one has none. **B is owed only
    where the BAR offers it** (the bar is the pad's own word; `ConsoleCommandBar` names each command's control). The
    replay (`parliament-research-enact`): B ×10 on the last drawn card — nothing filed, the draw stands, A takes it;
    RED with the rule off.
  - **A COVER THAT ENDS AT ITS OWN BOUND** (game 181 — «held by the game's own scenes for the last 13 s:
    sitting-rise», a sitting left behind its plate): the rise gives the board back at its own net (15 s); the foreign
    tile's wait (20 s) came to its ceiling first and filed the rise as its own defect. `boardCoverWitness.
    SELF_BOUNDED_COVERS`: alone and inside its bound — the designed end; beside another scene, or past it — a defect.
- **R16, ITS FIRST HALF — DONE, WITH ITS NUMBER.** Read off the stylesheet: `.con-root--rail-replaced` — raised and
  lowered by EVERY workspace, sheet and drawer — set the policy token `--con-stage-r-eff: 0px` on the root, and a
  custom property is inherited: the whole tree restyled on every open and close, for a value two families read.
  `.con-stage-right()`: the rail's inset, and `.con-root--rail-replaced & { right: 0px }` — a rule on the twenty-one
  consumers (the compiled sheet read rule by rule). The same loaded box, before → after (the frame · the time inside
  layout-forcing reads): the Parliament 437 · 279 → 305 · 187 ms, the colonies 219 · 56 → 106 · 18, the hand
  185 · 132 → 161 · 92, the card actions 82 · 41 → 73 · 10, the journal's open and close 62 · 100 → under 50 ms
  both. The contract on the box: eight geometry specs, 18 passed.
- **THE SOAK's SERIES SO FAR** (game 402, thirty minutes a generation): three spells — 0 – 2 layouts and 1 – 19 style
  recalculations in thirty minutes, the heap's change inside a spell ≤ +0.4 MB, no long frame, no warning. BETWEEN
  the spells the browser's node count grows (5 078 · 8 118 · 14 535) while the attached elements at the same menu
  stand near 1 300: each spell now names the trees detached from the document and still held by a script, by root
  (`DOM.getDetachedDomNodes` — game 403, one-minute spells, reads them generation by generation).
- **R16, ITS SECOND HALF — DONE.** A SECTION takes the rail away and the shell wrote `--con-stage-r: 0px` on `<html>`
  — the page restyled on every open and close of the hand, the colonies, the Parliament. `<html>` now hears of the
  right edge only when the rail is LAID OUT (under the policy class nothing of the bands' family reads it); the edge
  as it is now rides `--con-stage-r-live` ON its one family of direct readers (the notifications' corner), and the
  reaction's opening asks `liveStageRightPx`. Before · the first half · both, the same loaded box: **the hand
  185 → 161 → 91 ms, the colonies 219 → 106 → 64, the Parliament 437 → 305 → 296** (its own mount is what is left).
  The contract on the box: fourteen specs (the notifications' corner, the card reaction, the bands' geometry) — 37
  passed.
- **THE SOAK's CENSUS, READ** (game 403, thirteen generations, one-minute spells): the trees detached from the
  document and still held grow from 3 nodes to 2 884 — `div.con-hand` ×4 (1 191) and `dialog.card-zoom-dialog` ×3
  (475) GROW with use (a tree a visit — a leak by name), one instance each of `.con-composer` (336),
  `.con-cardactions` (310), `.con-info` (268), `.con-stdp` (162), `.con-played-hero__proxy` (95) stands kept (a last
  reference somebody holds). Small against a game's own growth (the heap 25 → 40 MB over thirteen generations, a
  page a game) — and exact: the next step is WHO holds them (the retainers of a heap snapshot), then the cut.
- **THE BOX ON `6d4d7d549f` (the arbiter's rule in): 18 of 18 to the final scoring, EPISODES 0, the door 4 of 858
  (0.5 %), every law at zero** — and one class left, twice in the day's games (113, 232), now read with the trail:
  - **ⓛ CURED — A VOTE THE PLAYER MERELY HAD OPEN STOOD OVER A SITTING THAT STOOD NOWHERE** (`wait-graph/dangling/
    deferred:n`). The last pass found the player on the VOTE stage of a Parliament they had walked into; the
    sitting's rise is taken from the browse layer only, so the stage stayed — «A Отправить делегата» for a vote the
    server had closed, the sitting asking under it; B folded to an overview that offered «Открыть голосование», B
    again led to a board whose restore card came two seconds late, by the net's cure. A vote that is not in the air
    folds at the phase's start, and the browse layer of a Parliament in session is the sitting's whichever edge
    brings it (`raiseSittingFromBrowse`). Replay on `eden-alliance-enact-remote`, RED with the fold off.
- **THE SOAK, FIVE SPELLS IN** (game 402, 2.5 h of a page left alone in all): 0 – 2 layouts and 0 – 19 style
  recalculations a spell, 13 – 14 s of script in thirty minutes, the heap's change inside a spell between −1.7 and
  +0.4 MB, no long frame, no warning.
- **WHO HOLDS THE DETACHED TREES — READ, AND THE FIRST ONE CUT** (`console-heap-retainers.spec.ts` + `heapRetainers.ts`:
  a heap snapshot walked over strong edges from the roots to every detached node of a named tree, the chain printed
  link by link, each closure with its source line). The instrument corrected the census first — `DOM.
  getDetachedDomNodes` PINS what it reports, so a census taken spell after spell grows by its own hand (the snapshot
  is taken first; the growth of the browser's node count in game 402, which has no census, is real all the same).
  Then the chain: each kept `<dialog class="card-zoom-dialog">` hangs on `loreModel` (CardZoomModal.vue, a computed),
  subscribed to by `loreVisible`, which nobody subscribes to.
  **THE CAUSE IS THE CORE's — Vue 3.6, measured on rc.15:** every evaluation links a computed into its dependencies'
  subscriber lists, and only its last subscriber leaving takes it out — an effect, or the effect SCOPE active at the
  read. A computed whose reads are all plain script outside any effect and any active scope (a handler, a timer, a
  method a parent calls) is NEVER released; a dependency that outlives the component keeps its closure — the whole
  `setup` — and every element in it. (3.5 did not subscribe an unwatched computed.) **THE RULE: a derived value only
  plain script reads is a FUNCTION; an entry point that can arrive after the unmount returns at once on a component
  that is gone** — pinned in `vueReactivityContract.spec.ts` (three rows). The viewer: `loreVisible` a function, the
  fit deaf once gone — **688 detached nodes after four visits → 19, the dialogs 3 → 0**.
  THE CLASS IS THE CODEBASE's: a heuristic scan (a computed absent from the template, from every other computed,
  from every `watch` source, and read as `.value` in the script) names ≈ 100 computeds in 44 components of 461 —
  the action composer and the play confirm (a dozen each), the hydronetwork, the reveal, the start scene, the task
  host, the hand (`activePageRows`), the premium card (`fleetDockFace` — mounted by the hundred). A candidate is not
  a leak until its dependency outlives it: the probe decides, tree by tree.
- **THE GATED PASS ON `6d4d7d549f` (CI 45388373269, games 25 – 48): the real browser 24 of 24, NO defect class, no
  episode** (the overdue plate of the pass before now reads `planned` — the player's own review); the bottle one
  class more of its blind family (a baseline row). And the law's last row, twice in the day's browser games:
  - **ⓜ CURED — THE FALLBACK LATCH STOOD UNTIL THE NEXT PRESS** (`bar-APART:fallback>start`, #113 reopened).
    `consoleState.fallbackActive` («a layer the console does not own stands») was written only where a press falls
    through to the DOM scope resolver: the layer left by itself and the flag stood — the bar read the generic
    «Выбрать · Назад», the board home was «not idle» (its plate withheld), the hand dock inert — until somebody
    pressed something. A latched scope is looked at again until its root leaves; then the flag is the resolver's
    word now. `console-fallback-latch.spec.ts`: RED on the build before («Ваш ход · A Выбрать · B Назад» for the whole
    wait), GREEN with it — both on the box.
- **THE FRAME BUDGET ON A QUIET BOX — THE TRUE NUMBERS** (the four lanes had ended; load 1.2 – 1.9 of twelve threads;
  generation 7, 29 cards in hand, five repeats — the median · the worst of the longest animation frame a press made;
  «—» is no frame over 50 ms at all). The build before the restyle → the head:
  | the press | before | now |
  | --- | --- | --- |
  | the wheels, the pass confirm and its cancel, a cursor move | — | — |
  | the journal, «Разыграно», the standard projects, the information screen | — · 50 – 80 | — · 55 – 97 |
  | the card actions open | — · 79 | — · 52 |
  | the hand opens | 83 · 117 ms (forced layout 58) | — · 90 (forced 0) |
  | the colonies open | 80 · 87 ms (forced 51) | — · 63 (forced 0) |
  | the Parliament opens | 232 · 321 ms (forced 179; 162 ms inside 175 reads) | 144 · 191 ms (forced 103; 65 ms inside the reads) |
  One press of the everyday set is still a hitch a player can feel: the Parliament's mount, 144 ms (nine frames at
  60 Hz) — its own layout and five read-after-write passes of its fits. Everything else stands under three frames.
  (The 0.5 – 0.9 s frames the whole games named were this cost under twelve games played at once.)
- **NEXT, in this order:** the Parliament's mount as ONE measure and ONE write (the last press over three frames); the
  candidates of the class above, the mounted-by-the-hundred first, and a ratchet over the scan; the
  Parliament's mount as ONE measure and ONE write (five read-after-write passes are what its 296 ms is made of); who
  holds the hand and the viewer detached — each step read by its instrument before and after.

**STAGE 6, STEP 8 — THE COUNTING PASS, AND WHAT IT AND THE NEXT TWENTY-FOUR GAMES NAMED (2026-11-24, the evening).**
The stage's first number is «100 whole games on ONE build, the gate green». Two takes so far, neither clean — each
stopped by a class that is closed now, and each record read with «what did the player see?»:

- **TAKE ONE — `0e904fa3e9`, games 501 – 540 on the box (40 of 40 to the final scoring, 0 stuck, 0 rebuilds, the
  door 0.3 %): ONE defect-tier record.** Game 514, «board-beat-park degraded after 30 s —
  coveredBy: [section, workspace, planet-focus]». The player: a sitting owed a tile behind its «К полю», and for
  thirty seconds the pilot walked «Информация» instead. The scales' step waited for a board the player kept covered —
  the honest wait; the THIRD name made it a defect: the camera comes in for a placement as soon as its prompt stands,
  and a camera with no LIVE placement read as the game's own cover. **The camera has two names** (`24c42f454e`): in
  for a placement the player has not come to it is `placement-camera` — their time beside a screen of their own,
  the game's alone; leaving, or in for anything else, it stays `planet-focus`.
- **THE AUTOPILOT's NEXT TWENTY-FOUR (games 49 – 72 on CI, run 45433101055 on `0e904fa3e9`) — the bottle named
  THIRTEEN classes of ONE incident** (issues #119 … #132, the law's rows #110 #111 #113 reopened): game 50, replayed
  on a laptop the same evening. **The opening finished where the page could not see it.** The pilot minimized the
  start on the corporation's first action (the frame PARKED, the scene unmounted), and its door then answered the
  opening's remaining questions at the server — to the page, exactly what the same seat on a second device does. The
  first-action stage is module state, and what ENDS it is the scene's leave; with no scene it stood at `performing`
  for good, kept the start «serving», and its parked frame stayed the phase's root for the whole game. What a player
  would have had: «Вернуться к решению» over a decision that no longer exists, the pass refused with «сначала
  завершите текущее действие», and every draft after it opened only by the arbiter's cure. **The law: a stage nobody
  is there to run is over by the server's word** (`startController.startStagesOrphaned` → `foldStartActStages`; the
  start's anchor is dead by the same word — `startAnchorDead` in the shell's `deadPhaseAnchors` — so the parked frame
  is pruned at once; and «parked ⇒ set aside» has its other half — a record that stood for a parked CHAIN ends with
  the chain, `takeUpQuestion('chain-gone')`). The replay («the start minimized on the first action, the action
  answered elsewhere…») is RED with the fold off and GREEN with it; games 50 and 72 walk clean — every draft by the
  screen, every pass by the wheel. Game 63's `console-start:summary-tiles-unmeasured` is the bottle's own blindness
  (every summary tile reads 0×0 with no layout; no browser pass names it) — a row of the bottle's baseline, with why.
- **…and its browser half named two.** Game 58: «degraded after 30 s — coveredBy: [sitting-rise]», an ocean of the
  bot's parked under its turn, then under the sitting's rise; the player stood on the board home beside the
  sitting's plate and the ocean's marker snapped seconds before the board came back. Each cover was lawful and
  bounded — their SUM was not the story's to answer for. **A board about to be given back is waited for**
  (`boardBeatPark.boardGivenBackSoon`: the one cover is a self-bounded cover of the game's, inside its bound — the
  ledger's own grace, the one a telling in progress takes; a due that still comes inside the bound says so,
  `selfBounded`, and reads PLANNED). Game 71: `bar-APART:finale>section:board` ×1 — open.
- **TAKE TWO — `24c42f454e`, games 601 – 700 (running): at 24 games 24 to the final scoring, 0 stuck, the gate
  red by ONE record and one row of the law.** Game 618: the feed delivered at its twelve seconds «(leaked hold:
  vp-shares, parliament-sitting:enact/support)» — a score share thirteen seconds behind a bot's city that waited for
  a board the player kept covered by the sitting, beside the sitting's own beat 0.8 s old. «Every hold waits for the
  player» was refused by the young scene, «a succession of scenes» by the old hold: **the mixed case is said** — the
  holds that stood the bound all wait for the player, beside scenes younger than it (`starvationHolds(…,
  holdWaitsForPlayer)`), PLANNED. Game 619: `bar-APART:start>fallback` ×1 — the page's FIRST press met the loading
  curtain; a layer of the focus engine is learned by the press that meets it, so that press is its opening
  (`fallback:open`, a look), and a later one finds the bar on the layer's own commands.
- **THE LEAK CLASS OF VUE 3.6, MEASURED INSTEAD OF GUESSED** (`tests/e2e/console-reactive-census.spec.ts`,
  `heapRetainers.reactiveCensus`). The mechanism, read off the framework's own getter (`ComputedRefImpl.get value`,
  the same in rc.16): with a reader the computed is linked to it; under a STOPPED scope it unlinks itself; with
  NEITHER — a press handler, a timer — it returns its value and stays in its dependencies' subscriber lists for
  good. The scan had a hundred suspects in 44 components; the census says which of them a visit leaves behind. A
  tour of thirteen stops walked four times between two heap snapshots: computeds 8 638 → 10 630, and exactly TWO
  getters whose unwatched computeds grew by one a tour — `ConsoleHandSection.activePageRows` (read by the album's
  navigation: `div.con-hand` ×5 detached, 2 795 nodes, with its twelve cards of thirty computeds each) and
  `ConsoleJournalPanel.focusable` (`aside.con-journal` ×6, 2 034 nodes). Both are functions now. The tour does not
  yet stand on the composers, the reveal, the draft and the colonies' stages — its next stops.
- **THE SOAK, SECOND RUN** — game 514 with forty idle minutes a generation (thirteen generations: 8.7 h of one
  page) started on the box beside take two (`fzd-soak`).
- **STAGE 4's UNION, RE-READ** over the last green whole suite (45402975198) and every pass of the box: flows 245 of
  285 opened, frames 13 of 13 — and ONE move made off the frame machine's universe: `parliament: verdict →
  committed`, five games of 250 and one of take two. Read off game 618's trail: a sitting collapsed past its
  results and RESTORED («Вернуться к заседанию») re-seats its walk on the page it still owes — a lawful move the
  protocol did not hold. The row is written (`FRAME_PROTOCOL.verdict` — `executing · committed`), and the move left
  the ledger of the unwalked.

**STAGE 6, STEP 9 — THE NIGHT OF 2026-11-24: THE THIRD TAKE, THE CENSUS AS A GATE, AND STAGE 5's THREE RANGES.**

- **TAKE TWO, READ TO ITS END (`24c42f454e`, 42 games — 42 to the final scoring, 0 stuck, 0 episodes):** red by the
  record of game 618 (the feed's mixed case, step 8), by `bar-APART:start>fallback` (619) and by a third row —
  `bar-APART:finale>section:board`, one press in game 627 and one in CI's browser game 71. The finale context without
  a pick (a greenery landing, another seat deciding) shows its own two commands, and its rung takes exactly those and
  A: every other press is the section's by the rung's own word («the player may look around inside the context»). A
  d-pad step over the board under that bar is the pair the design makes — the announce's shape; the measure says so
  (`fb65cd4284`).
- **TAKE THREE — `fb65cd4284`, games 701 – 800 (`fze-count`): 16 games in, 16 to the final scoring, 0 defects, 0
  episodes, the door 0 %, GATE: pass** — and then the box was taken for a game of the owner's: by the standing rule
  the in-flight batches were stopped (717 – 724 are owed), the lanes wait for the box by themselves and go on. The
  second soak (game 514, two hours in) went with them — it is owed too.
- **…SO THE HUNDRED IS ALSO PLAYED ON CI:** Autopilot run 45471563686 — games 701 – 800 in a real browser, twenty
  runners, on `b724622738`.
  **IT CAME BACK WHOLE (2026-11-25, 00:40): 100 games — 100 to the final scoring, 0 capped, 0 STUCK, 0 rebuilds; 0
  defects, 0 episodes, 0 new classes; 97 941 presses, 1 230 minutes of play; GATE: pass.** The first hundred whole
  games on ONE build with nothing to name — the count the stage's exit asks for, once, on CI's browser. What it is
  NOT yet: «per map set» (a hundred on every board), and not the build that will be released (three fixes landed
  after `b724622738` — the Venus sitting was found by ANOTHER range, games 49 – 72, on the very next build). The 56
  records are four planned classes (a foreign placement watched to its ceiling, the board-beat park's due story). And
  the pilot answered 23 questions THROUGH THE DOOR (0.5 %): thirteen places where it did not walk the screen — the
  largest two are an information panel left open over the draft (5 games) and the «production to lose» layout (5
  games, `A −1 · X Принять убыток` on the bar). Each is the pilot's reach or the screen's: they are the next reading.
  **READ (the same night).** The «production to lose» layout has no driver in the pilot (a random walk of 45 presses
  does not lay out a loss) and the information panel is the pilot's own look left open — the pilot's reach, both. ONE
  was the product's: game 780, generation 14, «the pass by the wheel did not land three times» under a first action
  still owed. The server's menu there is «the first action | pass»; the plate offers only the action, the pass lives
  on the wheel — and the wheel withheld it from a player who had OPENED the plate and minimized it («a parked decision
  blocks every basic action»), though this pass is an answer to that very decision. Exempted by the server's marker
  (`passAnswersParked`); fixture `first-action-owed-late`, `console-first-action-pass.spec.ts` red without it. The
  rule the reading teaches: a green gate's «door» lines are read like a red's — the pilot going around a screen is
  either its own habit or a place where the screen would not let a player through.
- **THE RE-RUN OF GAMES 49 – 72 ON THE VENUS FIX (`b92ac87a5e`, run 45494668264): game 55 plays to its end in both
  worlds — #134 · #135 · #136 closed; the bottle's gate green; the browser's red by three OTHER games.** With it and
  the hundred, seventeen older findings were closed as not seen since their fixes (#110 – #112, #119 – #132). The
  three: **#137, game 56 — «"card-receive" held for over 35000ms»: CLOSED IN CODE.** The sitting's receipt scene
  awaited two beats of the hurried clock as bare promises; a hurried beat is dropped UNFIRED by the silent teardown
  of the flights (a stage's ceiling recovering its poses, an unmount) — nobody resolved the promise, the scene stood
  in «present» for the hold's whole 35 s, the notifications behind it, the receipt's counters half a minute late.
  `hurriedParliamentWait` ends by the clock, by «ДОЖАТЬ» or by its own net; a guard
  (`hurriedBeatPromiseGuard.spec.ts`) holds that no promise awaits a bare hurried beat — the class had exactly those
  two members. **#138, game 64 — the one-owner law, EXTRA:** a Parliament frame live while the stack that stepped
  aside for the board still held one serving the same question, for about a second under an open wheel; it resolved
  by itself, nothing was doubled on screen. ONE door that makes that very state was found by reading and walked:
  «Парламент» on the RT wheel while the sitting stands aside for the winner's tile — `enterOrRestoreWorkspace` asked
  the plate and the park and not the third home (`boardYielded`), and stood a SECOND sitting up over the placement
  (`console-parliament-aside-door.spec.ts` on `parliament-aquifer-enact`, red without the fix). Game 64 itself pressed
  no direction on the wheel — ITS door was the deferred one: `enterWorkspaceAfterHandoff` (the plate's and the gate's
  entry, deferred to the screen director's quiet) asked «known» — the live stack and the park — when it fired, so an
  entry owed from before fired beside a sitting that had meanwhile gone aside for the tile. Both doors ask the stack's
  «anywhere» now. **#113,
  game 71 — a new pair, `bar-APART:quick>finale`: CLOSED IN CODE.** In the finale's context without a pick the
  player may look around; a wheel opened there showed its own bar («B Закрыть») — and B minimized the FINALE under
  it, RT answered «the finish waits»: the finale's rung stood above the wheel's and took its presses. The rung no
  longer takes a press while a wheel is open; `console-final-greenery-trigger.spec.ts` step ②½, red without it.
  Three findings of one green-looking rerun, three real defects of the product — the measure of stage 2 earning its
  keep on whole games.
- **THE SECOND HUNDRED — games 801 – 900 on `687f5742ef` (run 45508027092, read off the shards): 100 to the final
  scoring, 0 capped, 0 STUCK, 0 rebuilds, 0 episodes; the one-owner law at zero on every line (MISS · EXTRA · ANOTHER
  RUNG · APART · QUIET · LATCH); 101 416 presses, 1 267 minutes. AND ITS GATE IS RED, by ONE class:
  `presentation-ledger/story-due/board-beat-park` — 15 records, 13 planned, TWO at defect tier** (games 805 and 856):
  «degraded after 30s — the release edge never came», the scales held (temperature · oxygen · Venus / oceans) under
  `sitting-rise`. In 856 the rise was the board's ONLY cover for all 119 looks of the story's thirty seconds — a cover
  whose own net is fifteen; in 805 the board was seen once, a drain opened, and the rise covered it again. So the
  class #112 was closed too early: the first hundred happened not to meet it. What the player has is a scale that
  stands on its old value and then snaps. NOT read to its cause yet — why a fifteen-second cover stood thirty is the
  next reading, before anything else of stage 6. The count is therefore: one hundred clean on `b724622738`, one
  hundred with one class on `687f5742ef`; the exit's «0» is not reached on the newer build.
- **«PER MAP SET», COUNTED.** The pilot's tables are spread over eleven boards; the box's passes so far hold 13 – 35
  games a board (295 in all, on five builds). A hundred on EVERY board is ≈ 1 100 games — nights of the box, not one:
  the number is reported per build and per board, and the gate must be green on the build that is released.
- **THE CENSUS, WIDENED AND TURNED INTO A GATE.** After the first two cuts the same tour read zero (computeds 7 956 →
  7 956, detached trees 4 where 15 stood). Walked one level DOWN — the play sheet of a card, a colony's stage, an
  action's setup, a stage of the Parliament, the legends, a played card — it named three more:
  `ConsoleParliamentVoteMode.sceneHandedOver` (`section.con-parl` ×5 detached — 9 612 nodes after five visits),
  `ConsolePlayCardConfirm.navMaxIndex` and `ConsoleActionComposer.navMaxIndex` (the composers and the card actions'
  section). Functions now (`d215dd97cf`); the widened tour reads computeds 8 266 → 8 266, 6 trees (579 nodes, not
  growing). Its first widened walk had BOUGHT a power plant a tour (A on a standard project with no target is the
  purchase) and measured the game's growth with the leak — that the tour answers nothing is asserted now. The census
  names each getter by its source line (the build's maps, the page's scripts by id), and has a gate mode — red when a
  getter's unwatched computeds grow by one a tour, every tour — run nightly by its own small workflow (`Reactive
  census`, filed by the watcher). The scan's «hundred suspects» is retired as a worklist: five were real, found by
  measuring; the rest are computeds a render or a watcher also reads.
- **STAGE 5 — THREE NIGHTS' RANGES PLAYED AHEAD, A HUNDRED MINUTES EACH (≈ 7 200 games, 1.85 million answers):**
  tonight's range and the one after tomorrow's — 0 classes; tomorrow's — ONE (finding #133): Ocean Farm (Ares) bought
  with the last M€, and the one ocean beside a tile that charges 2 M€ for building next to it offered all the same —
  the pick made the engine throw. Every land placement was filtered by what the player can pay; the covers of an
  ocean were not (`MarsBoard.affordableTops` — Ocean City / Farm / Sanctuary, New Holland's ocean, the city over an
  ocean; `b724622738`, the card's spec red without it, the seed among the closed finds). The range is being played
  again on the fix (run 45469211894).
- **STAGE 4 — THE LEDGER, RE-READ:** the union over the last green suite and the box's whole games walks
  `scene:hold:gov-scale-focus` and the announce machine's `late → presented` (both off the ledger), and makes
  `parliament: verdict → committed` (step 8 — a row of the protocol now). `surface:colony-controller` was declared
  «rare — a gap worth a spec»; read again it is a FAILURE PATH: the remote colony bonus is walked by three tests of
  every suite and arms neither of the scope's two nets (they wait only for evidence the server already sent and that
  did not arrive). What is still unwalked and REAL: the Mars Nomads moved by another seat, Astra Mechanica's return,
  a law that plays a card under a folding commit, the overlay-hosted hero, the rematch declined, the draft tray under
  the research rise — each owed a spec on a quiet box.
- **…AND THE FIRST OF THEM, WALKED — IT WAS BROKEN (`5d25c00a6d`).** Astra Mechanica's cards-return beat
  (`console-astra-mechanica.spec.ts`, fixture `astra-mechanica-return`): the hero went through «returning» and NOT
  ONE card rose. The beat lifts its packet from the events pile of the «Разыграно» table, and a play hosted by a
  workspace — the hand, every play since the workspace migration — opens no table: two events simply appeared in the
  pack. With no table open the packet now rises from the card that brought it back
  (`playedReturnModel.returnDeparture`); red without it, green with it, read off a burst of frames. The rule the
  walk teaches: an unwalked «rare» flow is not presumed healthy — the first walk of this one found it dead.
- **THE CLASS BEHIND IT, COUNTED (`7e81c18852`).** «A card that reaches the hand with no place to lift from» is said by
  two observers now — `net-ended/ended/hand-intake:no-source` (the dock's director: a delivery whose cards have no
  source on screen) and `played-return:no-departure` — at info tier, so the next passes name every other road that
  makes a card appear in the pack instead of travelling there.
- **THE SECOND, WALKED — HEALTHY (`1b57f8fa2b`).** Mars Nomads moved by ANOTHER seat
  (`console-nomads-remote-move.spec.ts`, fixture `nomads-remote-move` — two human seats, the card on the other one):
  on the viewer's board the camp leaves its cell, is carried and lands — one object, never on two cells, never gone
  with nothing in the air. `scene:nomad-move-remote` and its hold leave the ledger.
- **CI's BROWSER GAME 55 — A REAL FREEZE, CLOSED (run 45464328216 on `fb65cd4284`; findings #134 · #135 · #136).** A
  sitting enacted Colony Contest; the winner's free colony was built on the REDUX VENUS, whose tile pays «add 2
  delegates to a resolution». A colony's grant is the Parliament's vote step hosted INSIDE the colonies that paid it —
  and here those colonies stood inside the Parliament's own surface (the sitting's stage). The Parliament is ONE
  component: the door asked the DOM to move it into a node inside itself — `HierarchyRequestError: the new child
  element contains the parent`, the section stopped updating, the question on no surface, no verb on the bar. Three
  parts, each wrong on its own: (1) the stack let a frame be pushed where it would stand inside itself
  (`pushWouldNestInItself` — a chain of EMBEDDED frames down to the same kind; an overlay breaks the chain, which is
  why the Unity door's trade may nest); (2) the colony flow called the grant its own step and waited for a frame that
  could never stand (`grantServedBelow`); (3) the section's question door said «a standing sitting serves every door»
  — true only of the asks the sitting HOSTS (`sittingHostsQuestion`). The sitting now YIELDS its stage: the build
  lands, the colonies leave, the walk — between beats, the page quiet — folds the sitting and the overview's own door
  opens the vote in the same tick («ПАРЛАМЕНТ › ГОЛОСОВАНИЕ», B = «Свернуть», the same question on return); the
  answer landed, the stage watcher raises the sitting again and it walks on to its results. Reproduced on a fixture
  (`parliament-colony-venus-assembly`), `console-parliament-colony-venus.spec.ts` red on the build without the fix
  (the very `HierarchyRequestError`), green with it.
  *Left for the owner, a rule not a freeze:* the delegates are placed AFTER the vote was decided, on a resolution the
  renewal discards a moment later — they go home, and the vote stage's forecast («побеждает», «эффект ваш») reads as
  if the vote were still open. The server asks by the rules as written (a placement can still feed a quest or a card's
  reaction), so nothing was changed there.
- **THE THIRD, WALKED — ALIVE AND IN THE WRONG PLACE.** The journal's three chips under a POINTER (a played card, a
  colony, an award — armed by a hover or a click, which the pad never makes: `console-journal-chips.spec.ts`, fixture
  `journal-chips`). The flows ran; the colony's preview stood a hundred and fifty pixels ABOVE the name it explained,
  over an unrelated line, and a card's three gaps from its name: every popover placed itself by «the approximate
  rendered size», two constants its content had outgrown (286 × 360 for a tile that renders 155 × 118). The size is
  measured now (`components/journal/previewPlacement.ts` — laid out once hidden, measured in the same flush, shown
  where its own box says); the spec reads the place at rest — a gap from its chip, centred on its line, inside the
  screen — red on the build without the fix, green with it. Three more flows off the ledger (30 on it). The standard
  project's and the Hydronetwork's popovers still place by constants (theirs fit — a fixed width, a short text); they
  are the same class and want the same walk.
- **THE FOURTH, WALKED — A SILENT LOSS.** The rematch of two HUMAN seats, offered and DECLINED
  (`console-rematch-declined.spec.ts` on `finale-rich-2p`; no spec of the suite had touched the rematch at all — the
  pilot's games are solo or against the bot, where an offer creates the new game at once). The console's rematch
  layer is headless and the «declined the rematch» toast is the desktop's: the offerer's «Отменить · 1/2» turned back
  into «Предложить реванш» with no word of why — another player's answer, lost in silence. The action now says who
  declined («Предложить реванш · <name>: отказ от реванша», the server's own `declinedBy`); the spec walks offer →
  decline → offer → accept → the way into the new game by the server's model at every step, red with the note off.
  `surface:rematch-layer` is off the ledger (29 flows on it).
- **WHAT THE FIRST FOUR WALKS SAY, TOGETHER.** Of four «rare» flows walked for the first time in one night, ONE was healthy
  (the nomads moved by another seat); one did not exist where the card is played (Astra's return), one stood in the
  wrong place (the journal's previews), one lost another player's answer (the rematch). «Declared with a reason» meets
  the stage's letter and not its purpose: a flow nobody ever ran is unknown, not rare. Still unwalked and real: a
  law's card played under a folding commit, the overlay-hosted hero (the road unproven), the draft tray under the
  research rise (the overlap unproven), the tenders' bidding reveal.
- **THE FIFTH, WALKED — HEALTHY.** The rule blocks around a full-screen card (`surface:card-annotations-layer` — the
  one viewer that does not suppress the layer, opened by a click on a chip of the journal; the chips' spec goes on
  from its click): every block inside the screen, none over the card, a rule under the pointer lights the card's own
  element, and a window narrowed and restored under it lays them out again. 28 flows on the ledger.

**STAGE 6, STEP 10 — «LIKE A CLOCK, NOT ON ITS NETS» (the owner, 2026-11-25).** The second hundred's report was
answered with the program's bar restated: stage 4 to a real 100 %, and stage 6 — the stage that finds the most —
deepened until whole games meet EVERY case, so that a player meets neither a freeze nor a false alarm; «the nets and
the watchmen may stand only as insurance — in 99 % of cases everything must work by architecture». What that changes
in how the passes are read:

- **A «planned» fire of a net is DEBT, not a norm.** The two hundreds named two planned classes in a third of the
  games: `presentation-ledger/story-due/board-beat-park` and `wait-graph/ceiling/remote-placement:watchable-board`.
  Each planned line is a story the player did NOT get (a scale that snapped, a tile that appeared without its flight)
  — ended by a clock because nothing in the flow knew how to end it. The measure is «fires of every net per thousand
  presses», planned ones counted; the target is zero by changing the flow, never by re-reading the line.
- **THE BOARD's STORY — the first of them, changed at its root (#112).** The park held the scales for the board and
  gave the story thirty seconds of the WALL: a player reading their hand for half a minute lost it, and a player who
  came back in the last second watched the scales snap (games 805 · 856 — and in 856 the «defect» was a race of the
  grace's own bookkeeping with the due, one look apart). The law now: **the debt ages only while the board is in the
  player's view** (`OwedStory.waitsOn` — the ledger's new term; `boardBeatPark.boardOutOfView`: another screen, a
  sheet, a workspace). Behind a screen of the player's the story waits for its stage, however long; the held values
  lie to nobody there (the board is not on screen and every instrument outside it reads the truth), and the scales
  glide when the board is back. Three things keep the wall's clock, each for a reason: a cover that leaves the board
  ON SCREEN (the player's aim, the camera, a sitting on its way up — a lie in view is bounded), a parked BATCH (a card
  the player has drawn and does not hold), and a QUESTION OF THE GAME that waits for the story (the Venus bonus band,
  a placement held for the scales — `registerBoardStoryWaiter`). And nobody waits for a story that cannot be told:
  the transitions' gate (`boardBeatStoryPending`) reads a parked story only once the board is in view — the endgame
  is no longer held behind a hand left open.
- **Still to change the same way:** the remote landing's wait for the board (a tile «revealed without its flight» at
  its ceiling — 44 records in the second hundred), and the scale step's rail members, whose rating stands held on the
  RAIL (an instrument in view) for up to thirty-two seconds under a workspace.
- **Dead code that could only ever stand in a walk's way left with it** (`7ee984a4f9`): four flows no path opens — the
  desktop start-of-game reveal, the desktop played-cards pick bridge (with two twins), an owed answer that was only
  ever taken, a hold whose supplier no flush could see true. Stage 4's ledger: 24 flows.
- **PILOT 2** (`5ae78e07c4`): a turn has an INTENT (the wheel that leads to a section and the press that enters it,
  in rotation — the first two hundreds never built a colony and never took a party action), a look is closed before
  an answer, the layout of a production loss has its hands.
- **THE THIRD HUNDRED's FIRST THIRTY-EIGHT GAMES (the box, `823a151bc3`, the first pilot) AND GAME 906.** 38 to their
  final scoring, no defect record, no episode; the gate red by ONE press of one game: `pad-MISS:sheet:cardActions` ·
  `band-APART:own:start>sheet:cardActions`. Read to its end it is two things, neither a freeze:
  1. **A hold one reader knew.** «Фора» (two ordinary actions in the middle of the preludes) → the last of them is
     «Поиск жизни»: the answer that carries the verdict is the very one that ends the window, the server already asks
     for the second prelude. The product is right — the verdict is the player's to read and the start's frame stays
     off the stack until they have (`startFrameLive`'s first hold). But that condition was written inside the frame's
     door and nowhere else: the function of the one owner said «the start serves» over the verdict (the MISS), the
     band named a surface that was not there (the APART), and the start's shadow judged the same second «expected
     the queue, on screen the game». The law: **a hold is ONE named answer and every reader asks it**
     (`consoleWorkspaceOutcome.startReturnBehindOutcome` → the door, `QuestionFacts.startBehind` — held `scene ·
     outcome:<workspace>`, the shadow's `held`). Proof: `tests/e2e/console-bonus-outcome-owner.spec.ts` (green; RED
     with the fact taken out), a row of `servingOwner.spec`.
  2. **A habit of the pilot.** A bonus action's menu has no «Пас» — the pilot told a menu by its pass, read this one
     as a question the screen does not answer, thumbed the board for forty-five presses and let the door act (the
     pass's one «door» record). It reads the server's marker now (`bonusActionPrompt`): a turn with an intent, and a
     second one when the first led nowhere.
  The count goes on from the build that holds both, under pilot 2.
- **THE LANDING LAW — the second «planned» class goes the way of the first.** `wait-graph/ceiling/remote-placement:
  watchable-board`: fifteen lines in those thirty-eight games (forty-four in the second hundred), every one «planned:
  the viewer kept the board covered by workspace — the tile is revealed without its flight». What the player had:
  another seat places a tile while they read their hand; twenty seconds of the WALL later the tile is simply there —
  it never arrived — and an automatic transition (the generation's scene, the draft's door, the finale) that came in
  those twenty seconds WAITED for a landing nobody could be shown. The law now, the story law's twin:
  - **the wait's clock runs only while the board could show the landing** (`boardCoverWitness.boardWaitClock` — pure;
    `consoleRemotePlacement.watchableBoardAfterTick`). Behind the player's own workspace the tile waits for its stage
    however long, and flies when the board is back; the node of the wait graph says it waits on the PLAYER, with no
    bound (`CeilingWait.heldByPlayer`), and carries the wait's bound plus the player's time once it is on its own
    clock again. The ceiling stays for what it was written for — a board IN VIEW kept by the game's own scenes (a
    wave, the played card, a reveal's band: a hidden tile there is a lie the player can see) and a sitting that
    promised to yield (`boardWaitKeeper`, sixty seconds).
  - **an EVENT ends the wait behind a screen, never a clock:** the board coming back — or the screen HANDED OVER.
    `waitScreenHandoff` hands the parked landings over on its first look (`handRemoteLandingsOver`): they show
    without their flight at once, and the transition waits the queue's own tick. A door that does not wait for
    landings (the sitting's — `PARLIAMENT_DOOR_REASONS`) does not hand them over: the sitting tells them itself.
  - **what did not change:** the truth is on every instrument at once; a placement of the viewer's own still takes
    the board for a foreign landing first (`placementTakesBoardForLanding` — the block `remote-landing` exists only
    over a board in view, so its twenty seconds are honest).
  Proof: `tests/e2e/console-remote-landing-waits.spec.ts` (two seats; red plants a greenery over the API while blue
  stands in the hand — twenty-four seconds later the tile is still held and the landing «behind», B brings the board,
  the proxy takes the stage, the tile stands; no ceiling line). Unit: the clock's rows, the node's, five minutes in a
  workspace on a jumped wall, the hand-over (both tiles of a queue in a tick; the next landing not «handed over» by a
  flag left behind), the handoff's two rows. The nomads' remote hop is on the same clock (`consoleNomadMove.awaitWatchableBoard` — the
  tiles' twin; its own unit row). **Still on the wall's clock:** the scale step's rating held on the RAIL — an
  INSTRUMENT in view, so the answer there is not «wait longer» (see below when it is taken up).

**PILOT 2's FIRST TWENTY GAMES, AND WHAT THEY NAMED (the box, `0d93f6bd40`, 2026-11-25).** Twenty to their final
scoring, no defect record, no episode, four answers through the door of 1 201 (0.3 %) — and the gate red by game 1013:
«colony — MISS: says colonies, painted parliament». A law of the sitting builds a colony; the colonies' frame is pushed
the moment the flow owes the step and renders nowhere until its host's zone stands (embed rule 4 — ownership and
readiness are separate questions). In most hosts that gap is a frame; there it was three seconds (the player was
reading a card in the viewer; the sitting's stage had not published its field), and for those seconds `section` — the
projection of the deepest frame — named a screen that was not on screen: the bar offered «A Выбрать», and a press
after the viewer closed went to a grid nobody could see. The law: **`workspaceStackAwaitsZone()` — one answer for
everything that speaks for «the surface the player sees»**: the pad (the press is a beat's, absorbed), the bar
(quiet), the one-owner function (`QuestionFacts.zoneAwaited` → held `claim · zone of <step>`). Proof: the stack's and
the function's unit rows; `tests/e2e/console-step-zone-awaited.spec.ts` holds the claim over every look of the walk
(the plain walk publishes the zone with the frame, so the gap itself is the unit row's). The count restarts on the
build that holds this and the landing law.

**STAGE 4 — THE LEDGER FROM TWENTY-FOUR TO SIX, EVERY ROW BY EVIDENCE (2026-11-25).** The owner's bar for this
stage is a real hundred: a flow «declared with a reason» is not covered. The twenty-four rows left on
`kernelUnwalked.json` were read one by one, and most of the reasons did not survive the reading:
- **THE INSTRUMENT COULD NOT SEE EIGHT OF THEM.** The probe that marks a walk's coverage was installed by the GAME
  screen alone (`wiringController`), so every flow of a screen outside a game — the creator, the campaign map, the
  carryover picker and its album, the menu's card viewer, the tenders' stand — was walked by the suite's own specs
  and counted by nobody; they stood on the ledger as «OUTSIDE A GAME», «DEV ONLY», «RARE». `installFlowCoverageProbe()`
  is called at the app's root now (`App.vue`; still a no-op unless the harness asks). On the box, with coverage on,
  the existing specs opened SIX of the rows at once (`tender-bidding-reveal`, `card-album`, `console-campaign-map`,
  `console-carryover-picker`, `console-menu-zoom-host`, `console-tenders-playground`).
- **TWO WERE REAL GAPS — two refusals nobody had pressed.** `surface:console-create-game` waits only for the end of
  a REFUSED row's shake (`tests/e2e/console-create-refused.spec.ts`: solo against MarsBot keeps one human seat —
  «Добавить участника» stands disabled with its reason, A shakes the row once and opens nothing);
  `surface:gamepad-focus-ring` waits only for the DOM ring's refusal shake, and the DOM engine speaks only on the
  screens the console does not own (`tests/e2e/console-lobby-pad-refusal.spec.ts`: an injected pad on the lobby, B
  with nowhere to go back to).
- **SEVEN WERE DEAD CODE, AND LEFT.** The desktop end-of-game tree (`EndgameExperience` mounted its reveal, its
  results overlay and its pill only under `!consoleNative`, and `consoleModeState.enabled` has no way to be false)
  and the legacy `/the-end` page nothing links to: twenty-four components, their state modules, four whole style
  sheets, twenty specs. An old `/the-end` link lands on the player's own endgame. `endgameState.ts` is one function.
- **THE UNIT SUITE IS A CORPUS TOO** (`TM_UNIT_COVERAGE=<dir> npm run test:client` → one pass file for
  `scripts/kernel-walked.mjs`): a flow that stands only on a FAILURE PATH cannot be produced by a walk of a healthy
  product — the fault has to be injected, and the unit harness is where a fault is injected (the real component, the
  real runtime, the real kernel). 653 keys, 281 flows opened; of the ledger's rows it walks `console-teleport` (a
  target absent after the flush), `card-list` and `player-cube-playground`.
- **SIX LEFT, each named for what it is:** three more are DEAD by a reading that names the contradiction — the draft
  tray (mounted only in the initial draft, which no creation path of the product can ask for), the played hero's
  `overlay` host (two rows: every entry point of a play resolves to the workspace host), the law-play fold (the claim
  is placed before the commit, so the fold's branch is skipped) — they leave with their code next; and two are
  FAILURE PATHS no spec injects yet (`colony-resolution-release-owed`, the colony controller's two nets).

**STAGE 6, STEP 11 — «THE AUTOPILOT AT ZERO» (the owner, 2026-11-25 ≈ 11:20).** «Расширим autopilot по максимуму и сделаем
большую итерацию фикса того, что он находит — чтобы вывести ВСЕ запуски в 0 % ошибок, зависаний и даже ворнингов; когда
всё будет чисто — вернёмся к доведению этапов до 100 %.» The order of the work changes with it: the autopilot first, every
stage's last rows after. What «clean» means is now an instrument, not a reading:

- **THE ZERO BAR** (`7a1e2dedda`). A walk keeps the whole page's log (`LogBook` in `console-autopilot.spec.ts`: every
  console warning / error, every `pageerror`, every HTTP answer ≥ 400 — keyed by shape, numbers folded), marks it in the
  walk (`[!…]`) and leaves `autopilot-log.txt`; a door's record names its QUESTION (`questionWord`) and the one-owner
  function's word at that moment (`__conOwnerNow`). `monkey-report --zero` fails on ANY record of any tier (defect,
  planned, info), on any door, on any MISS / APART / fallback of the one-owner measure and on any line of the log.
  PILOT 3: the resource distribution has hands, a pick that commits by RT has hands, «six presses that changed nothing
  inside a workspace → HOME», and at home with no «A» the pilot waits (the fourth hundred's doors were mostly the
  pilot walking away from a question).
- **What the first zero-bar runs named, and what became of it:**
  - 26 self-hosted font faces answered 404 for a month on the web server (`fcdfafa385` — `ServeAsset` serves fonts by
    extension; the spec reads the faces off the styles).
  - `game transport used before startGameTransport` at the generation's last income (`3610f6d7a4` — the flights read
    the view through a getter of the standing root; guard `transportViewGetterGuard`), and «applied after confirming»
    under a sheet that asks its own question — the false preview gap (`playHasFollowUp` counts the sheet's decisions).
  - **A LOOK BESIDE ITS OWN PARK OWNS NO FLOW** (game 1210 — `wait-graph/dead-end/conclusion:card-actions`):
    `workspaceFlowFrameMounted(kind)` — spec `console-look-beside-park`, RED on the old build with the exact line.
  - **THE TOKENS KEEP THEIR FRAME** (game 1289, CI #140 — `transfer/frame-left-holding/card-actions`): the guarded
    conclusion's row «tokens stand on its surface» (`surfaceKeepsItsFrame`, reactive, bounded by `surfaceClear`) —
    spec `console-take-all-under-tokens` (B the moment «Взять всё» is offered), RED with the row off.
  - **THE STORY OF A STEP LETS GO WHEN THE PLAYER HAS GONE TO DO SOMETHING ELSE** (game 1209; CI #143 #145 #149 #150):
    each member keeps the screens its step was MADE under (`stepWitness`); `scaleStepStageAway(madeUnder)` — a screen
    entered after the step, no maker still standing, a reversible phase read where the surface derives it
    (`surfacePhaseOf` — card-actions' record says «browse» all flow long). The first cut read the top frame's record
    and was RED on `console-venus-bonus-hosts` H1/H4/H9 (a maker's own record steps back to «configure» between its
    resolution's end and its conclusion — the Venus bonus token was never born): the family is what caught it.
- **The fifth hundred, pilot 3 (`fzi-count`, build `7a1e2dedda`):** the first 36 games — 36 to their final scoring, 0
  defect records; one `planned` (`workspace-anchor/dropped/draft/parked`), one `info` (`net-ended/ruling-change-draw`);
  the doors are ONE class: the pilot opened a side screen while the draft / research plate stood, and waited there for
  a hold whose only door is the plate (`admission:announce-gate`) — the pilot now walks home out of it as out of a
  question set aside. The log: the 404 fonts and the transport rejection (both fixed after that build), and
  `[long-frame]` at boot in a third of the games (430 ms of script, 211 of it forced layout, in the console shell's
  first mount — `import.then`) — on the worklist as a performance class, not re-read as noise.

- **THE CI AUTOPILOT's OPEN FINDINGS (#138–#150), read to their roots from the walks** (five readings in parallel,
  each by its game) and closed by the mechanism — the commit after `ea9b840a00`:
  - #139 a trade's reset is a FACT (`resetCommitted` on its manifest, latched by the client) — the bot building on the
    traded tile moved the live track up again and the trade waited for a reset it had already seen;
  - #146 a surface leaves AFTER its tokens (`leaveAfterTokens` — the one funnel of every band surface's leave): the
    stack's verbs stay immediate, the surface keeps its pose, inert, for the token's pop; the fold's witness speaks
    only when a surface really went under its tokens;
  - #141 a hold is the FLIGHT, never the wait (the Amazonis cell beat), and the beat goes to rest with its session (it
    was not reached by the session's end at all);
  - #143–#145 #149 #150 the scale step's story: the «player has gone» law widened (a screen with no frame, a NEW
    screen's own committed flow, a maker in a verdict, another seat's step made under no screen of this page); the
    park's windows end with their board; a value seeded during a drain keeps its own story;
  - #147 the board is a landing's stage only when watchable AND calm, asked together (`awaitBoardStage`);
  - #148 each workspace keeps its own refused conclusion (`conclusionRefusalOf`);
  - #138 one instance of a kind — a door into a kind standing aside for the board is refused by the stack; a leaving
    surface does not paint for the one-owner measure; #142 the start's yield is a fact of the DOM; #110 was already
    closed by `zoneAwaited` (`1ed577938c`) — to be confirmed by a CI pass.
- **THE BOX RULE CHANGED (the owner, 2026-11-25):** Enshrouded running on the box no longer stops a run — it selects
  the gentle mode (≤ 3 workers in all, no timing, builds on the laptop). The iteration needs the box's findings.
  `scripts/e2e-remote.mjs` enforces it (`BUDGET_OWNER_PLAYS` — three tokens on the box in all, a timing run refused);
  the night lanes (`autopilot-lanes.mjs`) no longer wait for the game either.
- **THE SIXTH HUNDRED's first 48 games (`fzj-count`, build `08dfdff600` + the duo pilot) and what they named:** 40 to
  the final scoring; the stuck one and the capped duo drafts were the PILOT (a rival seat that never answered its
  `deltaProject` / its draft — the pilot now walks the second human, `943b14c7b9`). The product's lines, each closed:
  - a LEAVING Parliament answered (game 1401 — «К драфту» on the frozen verdict posted thirteen times against the live
    card pick, 400 «Error with input»): a surface reading its frozen view absorbs the press (`943b14c7b9`);
  - a ruling change's parked card outlived its enactment, then its sitting (game 1401 — `net-ended/untold-enactment`):
    the park lets go at the enactment and at the phase's end (`943b14c7b9` · `c481eabe7b`); a hosted hand step lives
    for ITS question; a deferred entry lives as long as its phase;
  - a card's reaction wrote its phase for a run already cut (game 1431 — the foreground watchdog's «busy with NOTHING
    rendered» + a starved feed): ONE writer of the phase refuses a stale run (`setReactionPhase`; static guard
    `cardReactionPhaseWriter`);
  - the alliance impulse waited 1.6 s for a chamber that could not show it (game 1439 — the viewer over the seals):
    the chamber says its PROSPECT (`unmounted · idle · resting · arming · covered`), and a spark that cannot start is
    owed to the next look — the card goes on at once;
  - CI #151 (re-settlement): the order of a move is STAMPED on the board (`data-vacated-seq` < `data-landed-seq`), the
    check stays strict;
  - **CI #153 · #154 — THE SURFACES GO IN TURN AT A PHASE's END:** the research's closing «ГОТОВО» with the server
    already asking the corporation's first action — the one function served it over the leaving research
    (`bar-APART:draft>corpFirst`, `pad-MISS:colonies`), and the board's announcement stood over it offering «A
    Открыть» for a door the screen did not open. ONE answer for both readers: `phaseWorkspaceConcluding` — the fact
    `concluding` of the one function (every other owner's question HELD by the scene) and the plate's first
    presentation and visibility. Spec `console-parliament-into-draft` «the research's closing beat keeps the screen»:
    RED with the fix off (`corp-first held admission:announce-gate | .con-mandatory | frames [draft]`), green with it.
- **THE BOOT's LONG FRAME, MEASURED (not re-read as noise):** `[long-frame]` 0.5 – 0.8 s at the page's start in one game
  of six on the box (six browsers at once) and on CI's starved runner (523 – 577 ms). The probe R16 now traces the
  boot (`KEY_TRACE_BOOT=1` — the reload under a Chromium trace + the CPU profile, every forced pass of the mount task in
  order with its stack): alone on the box the mount task is 170 – 190 ms; under ×4 CPU 887 ms — the console shell's
  setup ≈ 390 ms (the board's subtree a third of it), the `onMounted` hooks' FORCED layouts ≈ 220 ms (the scale
  markers' first anchors read the whole freshly built document, then the board's fit and the boot curtain's
  `fonts.ready` restyle ≈ 800 elements each, after root custom properties written in between). The cure is two
  steps: no geometry read inside the mount task (the first measurement where layout is already clean), and the mount
  itself spread over frames behind the curtain.
  - **Measured, the first step does nothing by itself** (built, traced, reverted): the first full pass is paid by
    whichever reader comes first — moving the scale markers' and the board's reads out handed it to the board's
    candidate geometry, then to the command bar's font read; the task stayed 870 – 898 ms. The dearest part is the
    script of ONE task.
  - **THE BOOT MOUNTS IN TWO HALVES** (`wiringController.boardHalfMounted`): behind the boot curtain the HULL mounts —
    every controller, the strip, the footer, the layers — and the BOARD's HALF one painted frame later in a task of its
    own (a frame callback, then a timer task): the two rails, the board, its cell binders, and with the board's binder
    the game transport — no view applied, no flight measured, while there is no board. The curtain holds until it
    stands (`boot-mount`); outside a curtain both halves mount at once (a spec's mount). Under ×4 CPU the one task of
    887 ms became two of ≈ 650 (with the box loaded by two other runs); on CI's runner that is ≈ 280 + 280 against the
    500 ms line. Guard `tests/console/bootHalves.spec.ts` (every board-bound element of the shell is in the half; the
    half mounts after a painted frame, never in the hull's task).
- **CI's autopilot on `943b14c7b9` (games 49 – 72, browser) and its e2e — read and closed:**
  - `console-sponsor-colony` red three times out of three — **a regression of the hosted-step rule** (`943b14c7b9`): the
    hand step hosted by the opening was taken down by the played card's own colony build (start ⊃ hand ⊃ colonies).
    A question that stands AS A STEP keeps the step (`hostableStep` — its own kind or a continuation it hosts); only a
    question that is never a step (the next turn's menu, an opening's own, a modal of its own) takes it down — and only
    from a step that stands on top, reversible, with nothing of its own running (a step answered ELSEWHERE): a step
    whose continuation still runs above it, or whose own commit is in flight, leaves through that flow's own ending
    (the box, first cut: the opening came back under the colony's cube still in the air);
  - #156 (game 57 STUCK) was the PILOT: the rival seat could not answer the replacement of a colony tile (TR10 —
    `{colonyName, replaces}`); the harness's `answerPrompt` now answers it, and a delegate's removal / exchange
    (`{partyName, delegate}` — the box's game 1501, seven minutes on «a delegate to remove from a resolution», its
    chain open the whole time) — and the rival seat TERRAFORMS when it can
    afford a standard project that raises a parameter (game 52 stood 28 generations, capped: a rival that only took the
    menu's first branch or passed never brought the table to its end);
  - #155 (game 52 — `notifications/starvation/vp-shares`): a receipt of the table seeded while its sitting was only
    AHEAD of the seat kept the Pristar points for the receipt, and the feed stood frozen twelve seconds behind a story
    that could not play until the player opened the sitting. A share its host keeps for the PLAYER (`heldForPlayer`)
    keeps the cell's number, never the feed (`vpShareLedger.shareParkedForPlayer`; the claims are reactive); the
    receipt's claim says so while no stage stands to play it.
- **A PLAYER THINKING IS NO LINE OF THE LOG** (the owner: «a planned firing is debt»): a notification chain the server
  names as held ONLY by a player's prompt stays held at its ninety-second ceiling as before — and the ceiling is
  re-armed in silence (`notifications/correlation-player` is gone from the shapes). The line stays for a chain held by
  anything else: the leak it exists for (`correlation-ceiling`, defect).
- **THE SIXTH COUNT ON `f58e7e4263` (`fzm-count`, 55 whole games on the box):** 0 defects, and NO boot long frame (eight
  games in 48 had one before the two halves). What stood between it and zero was the pilot (a rival seat that could not
  pay Stormcraft's heat split; the press budget of a long duo table with Venus; eleven doors with the pilot in the
  colonies' trade under the draft's plate — `8550a12f20`), and one product line:
  - **THE LANDING LAW, EVERY WAIT FOR THE BOARD's STORY** (game 1644 — `wait-graph/ceiling/quiet:city-payout:scales`,
    filed planned: the city's payout waited fifteen seconds for the scales' story under a section and a workspace). A
    quiet-wait's clock runs only while what keeps it is NOT the player (`rewardPayoutQuiet.waitQuiet` — `heldByPlayer`
    stops the clock, the node waits on the player, back on its clock the cap goes on from where it stopped); the card
    reaction's wait for the board's owed scenes keeps the same clock (otherwise IT would reach its defect ceiling
    behind the same cover); and the payout waiting under the player's cover holds no feed. A ceiling is now only a
    story that never came on a board the player could see.
- **Open after the first slice of the sixth count (`fzl-count`, two games on `2bddfb55c7`):** `workspace-conclusion/
  level-door/hand` (info — game 1504: three B presses through a played card's committed beat, then the hand did not
  conclude by its own edge and the level door closed it 250 ms later) — to read to its root. Seen again in the sixth
  count's game 1656 («hand:committed > parliament:executing», B three times). Two shapes built to reproduce it — a plain
  play and a play whose vote is hosted in the hand, B ×3 through the beat — are green three runs each and stand as
  guards (`console-hand-play-back-in-beat`); the field case is still open.
- **THE NIGHT OF 2026-11-26 (the owner: «большая стабилизирующая итерация … без уменьшения строгости проверок»).** CI's
  queue read against the evidence: the Autopilot 49–72 on `f58e7e4263` (0 records), the 100-game count 1101–1200 on
  `943b14c7b9` (none of the earlier classes kept), the Freeze gate on `974671bd10` and the Monkey on the adjourn tables
  (green) closed 20 of the 21 open findings; #150 was read to its root. The night's product lines:
  - **A SITTING TAKEN BACK STANDS ITS ANSWER LAYER** (the sixth count's game 1676 — `liveness/stall/presses-no-effect/
    cardselect/parliament:committed/deaf`, eight seconds): B over the table's answer to the Career's step (TR78 Arwind
    Inc. — «add 1 fighter to ANY card»), A on the plate — the sitting came back with the asker on its hero and an empty
    zone: the layer's ENTRANCE is the signal that publishes the zone (`paneIn` → `answerZone`), and a sitting mounted
    with the layer already up played none. The answer, the draw and the receipt layers enter on mount too (`appear`).
    Reproduced deterministically on `arwind-sitting-win` (`console-sitting-pick-collapse-restore`): red twice without
    the fix, green with it; the autopilot's own seed 1676 was red two runs in four.
  - **THE FEED NEVER WAITS FOR THE PLAYER** (#150 — the scales' rating stood thirteen seconds behind a board the player
    kept covered; the moment they uncovered it the reason was gone and the starvation line called it a leak): the
    rating's and the card reaction's feed holds stand only for a story that will PLAY — the law the score's shares
    already keep.
  - **THE BOUND OF A FIRST PRESENTATION IS THE GAME's** (`mandatory-gate/overdue` while the player keeps the bot's turn
    review open): no line, no door over the player's own look; the bound counts again from the game's time, and a latch
    it hid is still the door's, said as the defect it is.
  - The PILOT: at home, with the question set aside (or held by its plate) and «A» on the bar, it takes the way back —
    the dropped parked drafts of the count were all the door answering the parked research buy right after it.
  - The box: eight browsers at once (8 tokens) bring the boot's long frame back on the box (load 10 – 17 on 12
    threads); CI's runner (one browser) says nothing at boot since the two halves. Night counts run four at a time.
  - **A SIGNAL CARRIED BY AN ENTRANCE IS SAID ON MOUNT TOO — a law, read off every console component.** The same deaf
    class twice: after the sitting's layers, the section's own answer stage (the chairman quest's step, `reason:
    'quest'`) published its zone only from its `@enter`, and a section mounted with the stage already up said nothing.
    The section now says `noteTableAnswerPaneIn` / `noteParliamentDrawPaneIn` on mount for a stage present at its first
    render; the guard `tests/console/paneInEntranceGuard.spec.ts` reads every `<transition>` whose enter hook publishes a
    pane (`note*PaneIn(`, `x.paneIn = true`) and refuses one that is neither `appear` nor said by its component's mount
    (red on the section before the fix). The quest's own flow ends with its section by design (its beats have nowhere
    to play), so a quest taken back is served where any live pick is — the card target's surface: the spec asserts it
    stands AND answers.
  - **THE PILOT READS A GREY COMMIT** (the night count's games 1802 and 1803 — two doors on the Reds' party action,
    «discard exactly two»): the pick's RT («Сбросить») stays disabled until the second card, the pilot read only the
    verbs on offer, never took its RT rule and toggled one card on and off until the door answered. A pilot's hands,
    never a place of the product: the screen keeps its disabled commit (with its reason); the pilot reads the greyed
    verbs too (`Screen.greyed`).
  - **B IN A BEAT IS THE BEAT's — the level door's root** (`workspace-conclusion/level-door/hand`: seed 1656 one replay
    in four, «Юристы Красных»; the night count's game 1806, «Nationalist Movement» — the Career's walk hosted in the
    hand, B through it, the hand left `committed` ALONE and nobody asked its ending). The door now says its TRAIL
    (`workspaceVerbTrail`: the stack's last verbs and every fold of a frame back to browse, when, at what depth, a pop's
    and a fold's CALLERS as release-build positions — read back by the build's own frame symbols /
    `chunks/*.js.map`), and two readings named the road: `phase:parliament executing→browse` ←
    `ConsoleParliamentSection.handleStageIntent`, then `leaveWorkspace` ← `onParliamentClose` ← the section's browse B.
    The section's B branch ended in a FALLTHROUGH `closeStage()` — for the walk and the rally too, the beats whose own
    comment below said «B says nothing»: the walk was torn mid-flight (its run no longer alive, its ending never
    reported), the next B on the browse grid popped the step. B in a beat now says nothing (`walk` / `rally`, and any
    stage whose frame takes no input), and the browse grid answers only where its frame takes input (`acceptsInput`) —
    the bar's own contract. Seed 1656 on the box: four doors in six replays before, none in six after (Red Lawyers
    played in all six, the logs empty). The fixtures never reproduced it (green before the fix too — on them no B
    reached the walk's stage); the field seed is the proof.
  - **A TOKEN TOUCHING THE HULL IS LIT** (CI's chromium-timing flake, runs 45162252640 and 45746036892:
    `console-flight-paint` A — `lit→under→lit`, «2018 ms under aside.con-res»): a board-born token's cover is the
    shade's box measured ONCE at its birth, and the hull may stand wider by the time the token passes it — a token still
    «inside» that stale cover slid under the rail for a sample. `transferTurnDue` now turns a token UP the moment its box
    touches the hull as it stands (`measureTransferHull`, read live while the turn is owed — the paint witness's own
    list); unit row in `transferPaintPlan.spec`.
  - **THREE RACES OF THE CHECKS, never of the product:** `console-parliament-sponsored` read the table's receipt (a
    transient — ≈ 2 s from «enter» to «return») with three live polls one after another, and on a loaded box the receipt
    left between Fish and Dirigibles: its faces and their kinds are now read off the spec's own recording (the probe,
    armed before the press). CI's burn-in went red on «80 deals, none offering Power Plant»
    (`console-hand-play-back-in-beat` asked the shuffle for one card) — the spec now asks for ANY plain play
    (`createGameWithOneOf` + `PLAIN_PLAY_CARDS`: thirteen production-only cards, no target, no tile); and
    `commitImpulseLatch.spec` slept 1.5 s of real time against the motion's 1.4 s timer (red one run in three on a
    loaded laptop — the motion ticker lags a starved page by design): its stalled timeline is bounded by the latch's
    WALL ceiling, advanced on the kernel's manual clock (red without the ceiling, green with it).
- **CI's autopilot on `a3c1a4cd33` (games 201 – 248, browser: 45 to the final scoring, 1 capped, 2 STUCK) — read:**
  - **EVERY PANEL OWNER KEEPS ITS OWN CONTRACT** (game 248 — a product defect): the command bar's mirror
    (`consolePanelUi`) was ONE slot, on the belief that panels never coexist; the Info mode (Y) opens OVER a standing
    panel — the external draw's take in the Parliament's stage. Its publication overwrote the take's, its close cleared
    the slot, and the take (publishing only when its own commands change) never came back: the bar read «Парламент» and
    nothing else until the door took the card. A publication is now kept per owner until that owner clears it; the
    bar's branch asks the owner it shows. Unit `consolePanelUi.spec` (red on the one slot); e2e
    `console-parliament-sponsored` «the take under the Info» — red on the old build with the field's own picture
    («Парламент»), green on the fix.
  - **STUCK 209 and 246 — the harness's second seat**: the duo's API seat stood ten minutes on Delta Project's advance —
    its one answer paid every step in energy, and the step's budget counts Delta Works's steel and the steel on
    Modular Floodgates: refused, and no other answer. The seat now tries every legal step count and every steel
    share; a seat that still cannot answer names the server's last refusal (`RIVAL-STUCK … last refusal`).
  - The pilot's door place now names the bar's GREY verbs (game 220: a land claim whose «A Выбрать клетку» the pilot
    never took — on every cell it walked, the verb stood disabled).
  - **A QUESTION THAT ROSE WHILE THE OPENING WAS PARKED STANDS INSIDE IT ON THE RESTORE** (#160 = #111 — Vitor's first
    action, the bottle's game 206, deterministic; the triage's own reading). A on «fund an award, free» while a
    presentation still played held the funding's SECTION (`presentation`); the player minimized the opening meanwhile
    (B, twice); the task rose with the start parked (`deferred`, a park that never saw the question), and A «Вернуться к
    решению» brought back the start ALONE — the restore branch returned, the start stood serving nothing, the pad
    missed, until the start director's level door reopened the question four seconds later. Read by the stack's own
    verb trail (two `collapseWorkspaceStack` before the rise) and two instrumented runs of the seed. The restore now
    stands a section task no restored frame serves INSIDE the start (the router's one door, the no-park branch's).
    Replay: `classReplays.bottle.ts` «the free award funding rises while the opening is minimized» (the presentation is
    the replay's own hold) — the start director's door said without the fix, nothing with it; the seed's game green.
  - #161 / `board-card-bonus:hover` — the bottle's border (`LAYOUT_BLIND`, above).
  - The harness's second seat, three more doors it had no answer for: Delta Project's push-back / blockade / stage
    reward, Ares' thresholds and a delegate's owner (`answerPrompt` — read off the server's input classes against the
    harness's cases: `deltaEspionage` stood game 209 again at generation 19), and a payment its M€ alone could not
    make (game 246 at generation 24 — «… for the trade fleet»). Replayed: 209 to the final scoring (generation 23);
    246 no longer stuck — on the cap at generation 42, the table's clock reading `T8 · O11 · W2`: nobody places
    oceans (open — the duo's terraforming).
  - The box's night count (`fzo-count`, 1801 – 1830 on `a3c1a4cd33`, stopped at 30 games to give the box to the fixes'
    proofs): 28 to the final scoring, 2 duo tables on the cap (generations 92 and 43 — the second seat terraforms too
    little: the harness, open), the level door once (fixed above), three Reds doors (the pilot's grey RT, fixed), one
    distribution door with the «LB/RB −1/+1 · X Забрать» layout (the pilot's hands, open), `[long-frame]` ×10 in 3
    games while the box ran 7 – 8 browsers.
- **CI's autopilot on `c2a2e39418` (games 249 – 296) and the box's count on `1d5ff3cd53` — read and fixed (the owner,
  2026-11-26: «закончи … потом фиксы на оставшиеся открытые issues»):**
  - **AN OPENING THAT ENDED WHILE PARKED DOES NOT COME BACK** (#128 — the bottle's game 285, read by the stack's trail
    with two new verbs, `restoreWorkspaceStack` / `discardWorkspacePark`): minimized during the deployment, finished
    while parked — the scene's LIFETIME hold, let go only by the scene's own release beat that an unmounted scene
    never plays, kept `startSceneServes`, so the start's anchor never died and A «Вернуться» restored a start serving
    nothing until the start director's level door released it. A held scene whose frame is parked, the opening over by
    the server's word and nothing of it owed, lets its hold go (`startHoldOrphaned`); the anchor dies and the park's
    rule drops the frame (`[workspace-anchor] dropped start (parked)` — planned, the rule working; an off-stage start
    frame that does not come back takes the hold with it too). The start director's cure line now says the trail.
  - **THE ENERGY's TURN INTO HEAT HOLDS WHAT IS STILL TO ENTER** (#138 — the bottle's game 281, `EXTRA: says
    parliament held by scene:energy-conversion, painted parliament`): the conversion holds the next view's commit —
    every surface of the next phase still to enter — while the sitting already standing keeps its screen (the rail
    plays the conversion). The one function now reads it so (the door, not the presence); spec rows.
  - **THE SCALES' SWING WAITS ON THE PLAYER's CLOCK** (#164 / #165 — the bottle's game 270: the oxygen's swing owed
    behind the player's own section and workspace, «leaked hold?» at 35 s, «overdue» at 40 s): the owed hold no longer
    holds the feed while the story waits for a board only the player can uncover (`heldForPlayer`), and the stage's
    wait node carries no bound for that time (`heldByPlayer`) — the scale step's rating's law.
  - #166 (`card-actions:executing` quiet 652 ms, game 257): not reproduced on a replay with a diagnostic build; a quiet
    beat's row now names the owner's state (`claim:<stage>`, `fold`, `dismiss`, `composer`) so the next one says it.
    **It said it on the next CI run** (45815151010 on `b9254000a8`: `claim:- composer`, the tree holding
    `energy-conversion-overlay`): the energy's turn into heat, played over the action that caused it, is a frame loop
    and a safety — no row the wait table counts as motion, so the beat read «nothing in flight» for its 626 ms. The
    conversion's lead-in and glide are now one span of its run (`run.sleep`).
  - #167 (the same run's bottle, game 270 again — the swing's stage wait ended on its DUE over the player's own
    screen, now that the overdue and the hold no longer fired first): the due over a board the player keeps covered is
    the story they did not watch, applied untold — `ceiling(planned)` with the player's reason; in plain view it is
    still a defect. The run otherwise: #128, #138, #164, #165 gone (bottle 1 defect — this one; browser 0 defects,
    0 STUCK, the one-owner law at zero).
  - #150 closed (not seen since its fix in three runs); the bottle's border: `console-start:summary-tiles-unmeasured`
    (five games in the bottle, none in the browser on the same seeds).
  - The harness: the `400 STALE_PROMPT` of the box's game 2009 was the pilot pressing a tenth of a second after the
    second seat's API moves — the page now applies them first (bounded; `[PAGE-BEHIND]` names a page still behind);
    the heat composite's rule (moved above the home's wait) pressed X «Разыграно» at home — it reads `.con-heat` now and
    walks the lanes; the second seat tries every terraforming project it can afford and names a refusal; the table's
    clock carries the second seat's purse and its menu's projects (`sp[…✓/✗]`) — the duo tables still stand on the
    cap with the seat's TR frozen after the temperature's max (open: its menu offers what?).
- **The box's count on `b9254000a8` (84 games: 78 to the final scoring, 5 capped, 1 STUCK; records 1, the log 2
  classes, 14 answers through the door) and CI's #168:**
  - **THE BAND UNDER THE STRIP YIELDS TO A SEAT's INTAKE** (#168 — CI's game 269: a plants token «painted under
    span.con-mandatory__glyph at the approach»): a foreign gain is told on its owner's chip, the plaque hangs under the
    strip and the tokens rise to it through the band where the pending decision's card and the banner chips stand —
    a notification surface above every scene, so it cannot step under the lit layer. For the plaque's read it steps
    out of the column (`con-root--strip-intake`: a short fade, then `visibility: hidden`), back when the plaque folds.
  - **«GAIN YOUR OWN IN ORDER TO LOSE IT» IS ASKED BEFORE THE COMMIT** (game 2181 — `POST-COMMIT CHOICE: the player of
    Energy Tapping`): nobody holding energy production, the play gains first and then asks — and the preview said «no
    production can be reduced». `DecreaseAnyProduction.previewSelectPlayer(ownGain)` counts the gain: the picker the
    sheet hosts is the one the live path asks (the player themself, 1 → 0), the answer replays (Energy Tapping, Power
    Supply Consortium; spec rows).
  - **A SOLO ATTACK ON THE NEUTRAL OPPONENT SAYS SO** (game 2169 — `no computable preview for Sabotage`): Sabotage
    without Mons Insurance and Virus ask and move nothing in solo; their sheet now reads «the neutral opponent is the
    target — nothing changes» (Virus's preview no longer offers an own animal card the solo path never asks for).
  - The harness: the second seat pays from its own stock in both orders (M€ first / metals first) — a payment prompt,
    a standard project, and a card the prompt itself asks to play (game 2123's STUCK — «Play a card ignoring its global
    requirements», its one answer refused); a refusal names the server's word. The pilot lays out EVERY budget
    composite by its meter (`[data-prompt-meter]`: X lit → pay; short → pour on the lane in focus; over → take a unit
    back — twelve doors of the count on the heat and a payment's lanes), and walks a pick by what the cursor stands
    on (a card already taken or refused is passed by — the «2..2» doors of the Reds' discard and a deck's keep: a fixed
    A / RT / → whose → did not move at a row's end). The second seat's moves are named (`[RIVAL×n sp:Aquifer,…]`) and
    its action menu once a generation (`[RIVAL-MENU g…]`): the five capped duos stood with the temperature and oxygen
    at their max and the oceans at 1 – 7 for sixty generations, the seat holding 50 – 120 M€ and no
    `[RIVAL-SP-REFUSED]`. **The replay of game 2125 with the ledger said why**: `[RIVAL×2 sp:Asteroid:SP,sp:Asteroid:SP]`
    fifty times — the seat bought the asteroid every turn at +8 °C (the server's order puts it first, the fork lets a
    futile project be taken), and its M€ never reached the oceans. The harness's: the seat now takes only a project
    that terraforms (`standardProjectPreview.futile` absent), in an order of its own.
- **TOTAL COVERAGE — THE AXES GROW (the owner, 2026-11-26: «покрывал АБСОЛЮТНО все игровые ситуации … этап 6 не может
  быть завершён на 100 %, пока … все возможные математически кейсы не проверены»).** The box's 84 games walked 191 of
  the kernel's 274 flows, 12 of 13 frames — and two of the submit machine's eight moves: never `sending → failed`,
  never `sending → refused`. Every road a press takes when the network or the server lets it down was a road no game
  had walked; and the cards were what chance dealt. Two axes, each with its denominator from the code:
  - **THE WEATHER** (`TM_E2E_AUTOPILOT_WEATHER` — `auto`: one game in three is a storm): the submits meet what a couch
    on Wi-Fi meets — `lost` (the request never arrives), `lost-answer` (the server made the move, the answer is lost:
    the page's question is stale, its next press refused and the truth fetched again), `busy` (503), `stale` (the
    promptId of the prompt before) — and once a game, a RELOAD between two presses. What the page honestly says of a
    fault the weather made (`[net] the submit — …`, the refused POST) is booked as the weather's; every other line of
    the game is still the game's. The pilot reads the system alert and presses A, as a player does (`[ALERT …]`).
  - **THE DEAL** (`TM_E2E_AUTOPILOT_DEAL` — `rotate`): the 673 cards of the premium scope come to the opening hand in
    turn — game `n` deals the next five projects of the scope whose module its table plays, the next corporation and
    two preludes (on the decks' tops: `customProjectCards` / `customCorporationsList` / `customPreludes`), and the
    opening takes them. The report sums the cards the pilot then played through the console (the viewer's tableau);
    `npx tsx scripts/autopilot-cards.mts <monkey-report.json …>` prints the scope's never-played list by module.
  - **THE QUESTIONS' SHAPES**: every question the screen answered is summed by its type × the server's markers; the
    report sets the input types against the ones `common/input/PlayerInputType.ts` declares (read from the source —
    a new type is a new row of the denominator the day it lands).
  - **THE PILOT GOES WHERE THE GAPS ARE**: a visit of the standard projects goes to ONE project in rotation, the ones
    that open a flow of their own first (Build Colony, Aquifer, Greenery, City, …) — the 84 games never built a colony
    (`scene:colony-city`, `colony-roster`, a track's raise: never opened); and once a question past its commit, one in
    four, the pilot folds the workspace («B Свернуть») and comes back by its plate — the frame machine had never walked
    a committed frame off stage and back (`committed → *.away`).
  - **THE SLOW MACHINE** (`TM_E2E_AUTOPILOT_SLOW` — `auto`: one game in five at a third of the speed, CDP's CPU
    throttling): the announce machine had never walked an announce that came late; a handheld's CPU is not the box's,
    and the product's motions and nets are right on a slow frame by construction — a slow game's bar is the same zero.
  - The first games on the axes (`fzv3` / `fzv4`, eight games, three storms): GATE pass on every storm (the faults
    walked `sending → failed` and `→ refused`; every line the page said of them was the weather's), the deal taken,
    the projects and the hand's cards targeted — and two places of the PILOT: a Parliament resolution's draw held by
    the Parliament's claim while the pilot stood in another workspace (now: a question held by the claim of a frame
    it is not in is walked to by the home's plate), and a heat bill a pour alone cannot cover (a floater pays 2 heat,
    the rest was 1 — the cover is a unit taken off a lane first; the pilot now tries the lanes as a player does, and
    the walk carries the plate's meter, `|m<done>/<of>`).
  - **THE WEATHER's FIRST PRODUCT FINDING — A LOST ANSWER WAS TWO ERRORS**: a submit the network lost said «cannot
    contact the server» and left the page on the question; when the network had lost the ANSWER (the server made the
    move), the player's next press was refused `STALE_PROMPT` — a second error over one lost packet, a stale screen
    between the two. A network failure of a submit now fetches the truth again (`gameTransport`, as the server's
    silence and a throw of our own already did); a request that never arrived re-fetches the same question.
  - More of the space: the weather's BLIP (the whole network gone for six seconds, once a storm game — the poll, the
    socket, a press); WHAT THE SCREEN SENT (every response type of a submit, a composer's batch included — its
    sub-answers never stand as a question of their own — summed into the input-type axis); THE RULES THE CREATOR SETS
    on their own stream (random milestones and awards, fast mode, the others' points, the shuffled map, a starting-TR
    bonus); and ONE MORE HUMAN at one table in five of those that already seat another or MarsBot (the creator seats
    one to four humans against the bot). And THE DECK ASLEEP, once a storm game: the page not painted for 6 – 17 s
    (`pageAway.ts` — the frame queue held; half the spells a hidden tab, half a window behind another).
  - The first games of `fzw` (on `5b91495ec0`): the opening through the screen had no hands — the pilot toggled the
    start's cards on and off and stepped back with LT until the door answered (game 2403); it now walks the start as
    a player does (an untaken card is taken, a taken one passed by or the step done, never LT nor B). The slow game
    (2402, CPU ×3) said 44 `[long-frame]` lines — the machine's by construction, booked apart (`slowFrames`) — and
    three opening states APART for 3 – 41 ms (`card:preludeSelection · queue>none · heal → agree`, `or:actionMenu ·
    bonusAction>none · heal → agree`): the start director expected the queue / the bonus action a frame or two before
    its surface mounted. Open: a reactive order a slow page shows and a fast one hides — read on the next slow games.
  - **THE CAMPAIGN** (`TM_E2E_AUTOPILOT_CAMPAIGN` — `auto`: one game in eight): no game of the autopilot had sat at a
    campaign's mission. The second mission of a «Тендеры» campaign of two humans (mission 1 committed over the dev
    door, the viewer's seat granted three tenders in the catalog's rotation), the table's expansions and board, its
    opening through the screen — the tenders stand in the start scene.
  - `fzx` (on `8f0c410589`), the first slow storm (game 2502 — CPU ×3, Hollandia, Redux, fast mode, the shuffled map):
    one line — `[parliament] renewal: support cube of Reds onto <card> — settled without a flight`: a renewal's cube
    whose source or seat could not be measured when its flight launched (the parliament's own confession, never
    silent). The degrade now names the side it could not measure. And the slow game's 54 long frames are the press
    itself: `onkeydown` scripts of 0.5 – 1.2 s, 70 – 85 % of it FORCED LAYOUT — about 0.2 – 0.4 s a press at the box's
    speed. Open: a handheld's press — a CPU profile of the press's reaction. A first profile (27 presses on
    `played-table-50`, 1280×720, CPU ×3): the keydown's own reaction was light (88 ms in all); the forced layout was
    `getBoundingClientRect` — 1.1 s in all, 40 % of it `ConsoleHandRevealLayer.anchor()` under `applyDockedPoses`
    (the pack's pose watcher, synchronous on purpose, reading the dock's rect and the root's computed font size right
    after the press's writes), then `ConsoleParliamentVoteMode.fitReading` / `stands`, `rowLeaveRect.leavingRectOf`.
    The 0.5 – 1.2 s presses of the slow game are a richer table's; the next profile is taken there.
  - The opening through the screen found the START's own class at once (game 2503, `start-shadow/cure/release/game/
    none` — #128's class, by another road): Beginner Corporation's ten free cards taken by B («Взять всё»), the start
    folded by the next B's and brought back by its plate, the preludes played — and the deployment never settled: the
    start stood over the game's menu with an empty bar until the director's level door released it. Which term held it
    was nobody's word: the settle is now a list of NAMED terms (`DEPLOYMENT_SETTLE_TERMS`, one source), the scene
    exposes them, and the director's cure line says them (`unsettled: …`) — read on the next one.
  - The opening measure's new apart states (six in `fzx`'s first six games — the UI opening 2503 at the box's speed,
    the slow 2507): always `<question> · queue>none · heal → agree:queue>beat` for 14 – 65 ms — a question of the start
    (`card:preludeSelection`, `option:corporationPay`) judged in the frame before the scene had anything of it to
    focus or to move (`startServesOf`: focusables 0, no motion → `none`), healed by itself a frame later. The level
    door waits its quiet frames and never acts on them; the measure counts each judged state. Open: the scene's serve
    state should name a question it is still mounting (a bounded entry beat) — not the measure relaxed. **Done**
    (`ab15e5c624`): from a new question until the scene has painted twice under it, the scene is MOUNTING it.
- **CI on `8632b1f10e` (Autopilot 45895766688, E2E 45895771416):** the whole e2e GREEN; the autopilot's browser half
  48 games — #168 gone (game 269 to generation 59, the class absent: closed), three capped duos (the second seat's
  futile asteroid — fixed in the harness since), two doors (the heat bill, a resolution's draw held by its claim —
  the pilot's, fixed since) and ONE new class, #169 `console-leak-detector/batch-overlap` (game 260: Board of
  Directors' verdict played Soil Bacteria, whose own effect draws two microbe cards; B twice on the «Разыграно» beat;
  the leak tick saw the verdict's deck pick and the reveal of the drawn cards both visible). A fixture
  (`board-of-directors-draw`) and two guards (K at tv4k, K2 at 1280×720 with B through the beat) record every frame —
  green; the CI road (the server already back on its menu when the cards were shown) is not reproduced yet. Open.
  CI red on `8f0c410589` (#51): the autopilot's table-module set spelled as a literal `['base', 'corpera'` —
  `premiumScope.spec`'s guard; built from the table now. Closed on CI 45913287036 (`526aaa90d5`, green).
- **`fzy` (on `6593366912`, the start's named settle in the build):** the first ten games — no door, no capped, no
  STUCK; two defects and they SAID why:
  - `start-shadow/cure/release/game/none` (game 2607) — `unsettled: handDeliveryState.held.length === 0`: the
    start's bought cards are withheld from the dock until the pay confirm flies them, and the pay was answered while
    the start stood folded (B through its stages, the question taken from the plate) — the confirm never ran here,
    the hold stood for the rest of the opening. Past the payment the hold's reason is gone: a hold still standing is
    delivered (`deliverHeldRole` — a no-op when the confirm flew it; spec rows).
  - `transfer/painted-under/div.con-mandatory__ask/approach` (game 2608) — #168's sibling on the viewer's OWN token:
    a sitting's plants token under the plate «Вернуться к заседанию», which stood over the rail's row on a 1280×720
    screen. The band now yields for ANY token whose road crosses it (measured at the run's start —
    `TransferFlight.crossesBand`), not only for a seat's intake.
  - The opening's last apart state (`card:corporationPlay · queue>wizard`, 3 ms): the wizard's last frames under a
    question of the ceremony are the entry's beat.
- **CI's autopilot on `6593366912` (45911869971) — THE WEATHER FOUND A STALL**: game 303, the final greenery's cell
  submitted, the server answered 503, the alert said so — and the finale's own `or` stood with nothing serving it
  (`stranded: or`, the board out of placement, the bar only «RT Завершить» / «B», the ladder spent; a token born under
  the stranded backdrop). The commit had dropped the pick (`taskSpacePending`) and held the finale down
  (`finalGreeneryCommitting`) for an answer that never came. Reproduced deterministically
  (`console-final-greenery.spec` — a 503 on the first submit: red without the fix, the STALL), fixed by a press unwind
  (`task-space-commit`, place 145): a refused or lost nested-space commit puts the pick back out on the same question —
  the board re-enters its placement, the finale its pick (green twice; the placement/finale family green). The same run, the
  whole picture (48 browser games on the axes for the first time: 16 storms, 10 slow, the opening through the screen,
  campaigns; 180 cards played; 18 of 23 input types; E2E 45911873302 GREEN): the finale's 503 stall twice (303, 333 —
  fixed above); the start's held delivery once more (339, `unsettled: handDeliveryState.held` — fixed in
  `372536d24d`); one STUCK — the HARNESS's (323, three humans: the second seat refused on «Place 2 floaters on your
  cards», `Expecting 2 resources distributed, got 0` — `answerPrompt` now answers a card-resource distribution with the
  whole amount on the first holder); doors of the pilot (a stepping layout with no RT — the meter rule steps by RB/LB
  now). Open: `start-shadow/cure/yield/step/firstaction` + a dead-end (333, a campaign's mission whose first action
  outlived a generation), `wait-graph/ceiling/start-bonus:visible-source` IN A BROWSER (317, Head Start's played face
  unseen for its bonus gain — the bottle's blind row had said «not there in a browser»).
- **The two OPEN finds of 45911869971, read and cured (2026-11-27).**
  - `start-shadow/cure/yield/step/firstaction` (333) was not a campaign's — it was a PASS: Inventrix's «draw 3 cards»
    owed, the pilot passed over it by the wheel in generation 1 (the server's menu is «the first action | pass» for as
    long as it is owed), and the ledger stood. Every rule that read «generation 1 + owed» kept the opening alive past
    the pass — `openingOverByServer` asked the ledger BEFORE the generation, so the parked start's anchor never died:
    in generation 2 the bar offered the way back, the pilot took it, the draft opened OVER the start and the director
    cured it by level. A seat that passed has left the opening (`corpFirstActionInStartFlow` — generation 1, unpassed;
    the generation and the pass are read first; the scene's own stage and the «awaiting first action» summary read the
    same rule). Reproduced (`console-first-action-pass.spec` — fixture `first-action-owed-opening`: red without the
    fix, `parked:start` in generation 2; green with it). The 333's dead-end was 303's finale 503 (fixed in `6d2068b2bb`).
  - `wait-graph/ceiling/start-bonus:visible-source` (317) was not the machine's speed — at its ceiling the player stood
    in their HAND (`hand:configure`), opened over the opening while Head Start's window closed: the scene was mounted
    and not yielded, so the wave was due, and its ends stood under the hand's overlay for the whole 4 s. A frame over
    the start or a yield is somebody else's screen (`bonusGainWaveAway`): the wave is not due there, and a wave already
    waiting lets the gain go as a tick (the hold's own backstop does the same) — never a token out of a covered card.
  - The one-owner law's MISS (#110 · #111, game 325 — Turmoil Redux, the finale): a final greenery's cell pending, the
    player walked into the Parliament and set up «Отправить делегата»; the pad gave the sitting (as it must) and the
    law said «board» — its «look over a live placement» took the `browse` phase only. A look is any REVERSIBLE phase
    (`isReversible` — `configure` too), in the law and in the screen shadow alike.
  - `bar-APART:start>journal` (#113, the bottle's game 306): the journal opened over the opening took every press — its
    rungs stand above every band rung in the pad's ladder — while the bar's chain had the journal BELOW the band and
    kept the start's commands (the frame standing, serving nothing — a journal over a SERVING start is closed at once,
    so a press-made replay cannot reach that state without a race). The bar's journal branches stand where the pad's
    do, above the band.
- **The box's lanes on `00d2ef2a4e`'s code (2026-11-27), first find — `workspace-outcome/host-gone/card-actions`**
  (game 2624): Board of Directors' verdict «Разыграть» on Old Mining Colony — the prelude builds a colony, then
  discards. The colony is asked in the play's own answer, and the moment the foreground fell quiet the shell's
  `openShellTaskSurface` CLOSED THE LAYERS before routing the colony: «ДЕЙСТВИЯ КАРТ» (whose chain claim stood on top)
  was popped, the colonies found no host and opened as a root of their own, the claim outlived its host. A colony asked
  of the flow whose claim stands on top opens INSIDE it (`card-actions › colonies`, committed — the same push the
  colonies' own door makes). Reproduced deterministically (`console-board-of-directors` K4 — fixture
  `board-of-directors-colony`: red, `colonies` alone on the stack, with the pilot's ↑ / LB and without them; green
  with the fix). A per-frame stack witness and a temporary caller trace on the box named the road; a conclusion hold
  tried first changed nothing and was not kept.
- **`transport/refused-busy/sending` (info; CI's game 330, the box's 2624) — ONE COLLECT, TWO SUBMITS.** A on the
  plate «Забрать карту» of a colony owner bonus another seat's trade paid: the door (`openColonyBonusCollect`) stood
  the colony's stage up and answered the cube — and the stage it stood up was exactly what the NEXT cube's auto-collect
  waits for (its colony, an empty table), so the auto-collect answered the same cube a frame later and the transport
  refused it. Two reactions to one collect; the door's answer is now the cube's (`colonyBonusCollected`). Reproduced
  (`console-screen-shadow-rows` colonyBonus — «the collect was sent once»: red, three refused lines; green), a caller
  trace on the box naming the second sender.
- **THE SECOND SCENARIO (2026-11-27) — the rest of the input-type bar's gaps.** The CI pass on `4f01936956` left
  `amount`, `resource` and `deltaEspionage` unanswered on the screen in 48 games. `scenario-delta` gained Corporate
  Espionage in hand; `scenario-choices` (a 2p Promo table: Applied Science with science and Energy Market in play,
  Insulation in hand, heat production 2) stands on the other two; the rotation alternates them. Read on the box, two
  games of each: `resource` ×2, `amount` ×4 / ×10, `deltaEspionage` ×1, `deltaBlockade` ×1 / ×2 — and no record. (A
  GOTCHA of the generator: a new top-level card IMPORT moved the order the decks are composed in and every later
  fixture was dealt otherwise — the cards come through the factories, `newProjectCard` / `newPrelude`.)
- **`transfer/painted-under/div.con-alert__*` (the box's lanes on `fa37325692`, game 2805 — a storm game).** The
  system alert («Ошибка сети», z 12 900 over the flight layer, its backdrop the whole frame) rose over tokens in flight
  and they were named painted under it. The alert is a scene that takes the screen like the viewer and the system
  menu — called up by the wire, not the player: it joined `FULLSCREEN_OVERLAYS` (a token under it is no paint defect,
  an end under it is covered). Unit-tested red → green; the alert's e2e family green on the box.
- **The planned `start-stage/folded/*` · `workspace-anchor/dropped/start/parked` — two roots, read off CI's games 407
  and 419 on `4f01936956`.** (1) A PASS over the first action with the start parked (B, LT, the pass — 407, and the
  box's scenario 2971): since `00d2ef2a4e` the pass ends the opening, so the parked stage folding and the parked frame
  dropping are the pass's own end, never news «from elsewhere» — said by nobody now (both lines skip a seat that
  passed). (2) B during the first-action stage's RETURN BEAT (`leaving` — 419: Aridor's colony tile added inside the
  start, «Выполняется…», B ×3): the collapse parked the stack mid-leave, the scene unmounted, the stage could not
  finish and the director folded it. B's fourth verb is `none` there: the scene's own B and the stack's collapse
  (`collapseWorkspace` — the B of a step nested in the start) absorb the start's own beats (`staging`, `leaving`, a
  submit on the wire).
- **The bottle's `wait-graph/ceiling/parliament-world:story-quiet` (4f01936956's game 438) — TWO COPIES OF «IS THE
  BOARD COVERED».** A sitting's world beat waited for the board's story (a held temperature) «in plain view for 11 s»
  and ended on its ceiling: the player had opened the «РАЗЫГРАНО» table with X. The shell's watchability counted it a
  cover (`workspaceScreenUp` — the table, the information screen) and so never drained; the beat's own reading
  (`consoleRemotePlacement.boardCoverTerms`) knew only the stack's frames and called the board free. The shell now
  answers that reading too (`registerBoardCoveredByLook` — a screen of the player's own that is no frame is the
  `workspace` term, the player's time): replayed in the bottle, the class is gone. A temporary caller trace named the
  cover (`watchCover: workspace`, `played: true`).
- **CI's autopilot on `4f01936956` (45929203307), game 418 — A GAME DEAD FOR ITS PAGE (`GET api/player` 404 in
  generation 7).** The worker server's log (the box replayed the seed and failed the same way): `unable to find player
  … Error: Can't find space with id c80` — from `AuroraStation.canPlay` in the seat's playable cards. TR27 Aurora
  Station (a Redux card whose city stands by the VENUS track — `compatibility: ['colonies', 'venus']`) had been dealt to
  a Colonies + Redux table WITHOUT Venus: the deal rotation filtered by the card's own module only, and a custom list
  overrides the manifest's gates by upstream's design (its own tests pin it — custom preludes, `includedCards`). Every
  view of the seat threw, `ApiPlayer` answered 404 — a dead game. The rule's own engine now reads a named city cell
  this board does not have as «the city cannot be placed» (`Executor.canExecute` — the card unplayable, never a
  throw), unit-tested red → green on Aurora Station; and the deal rotation skips a card whose other modules are off
  (`ScopeCard.needs`). (A first cut that left such cards out of the deck broke upstream's override tests — reverted.)
- **THE SCENARIO AXIS (2026-11-27) — the input-type bar's two gaps closed.** A choice only a blue card's action asks
  (Dutch Mountains' stage reward, Modular Floodgates' blockade) was reached by no dealt game in a pass. Now one game
  in twelve (`n % 12 === 11`, never a campaign's) is a SCENARIO: a fixture standing on those choices (`scenario-delta`
  — generated with a dry run that proves both actions offered and the blockade legal), loaded through the dev door and
  played TO ITS END by the same pilot, in both pilots (`autopilotDeal.scenarioFor`). Two pilot rules made the choices
  reachable: «THE ACTION A TURN TAKES» — on a visit of «Действия карт» the pilot goes to ONE lit tile (the scenario's
  targets first, else in turn), walking the grid by its tiles' own order (a step along a row, across where it ends —
  never «turn at a wall», which an answer lagging a frame behind the press made oscillate); a card of two actions is
  TWO tiles (`card#n`), so the variants are taken in turn — and «THE VARIANT A TURN CHOOSES» for a composer's choice.
  Read on the box (four scenario games, `4f01936956`'s client): `deltaStageReward` ×1, `deltaBlockade` ×2, no defect.
- **`wait-graph/ceiling/external-draw:prompt-moved` (the box's lanes on `4f01936956`, game 2631) — A REFUSAL HEARD
  TOO LATE.** A take of a resolution's drawn card met the weather's stale answer (a 400 within 30 ms); its settle came
  while the card was still flying into the dock, and the wait that reads the settle was armed only after the flight —
  it sat out its grace and ended on its ceiling over a refusal the transport had already said. The take now catches
  its settle at the press (`catchSubmitSettle`), and a refusal already said ends the wait before it begins.
  Reproduced (`console-external-draw` — «a take the server refuses at once»: red, the ceiling line; green, the card
  back in the row).
- **THE INPUT TYPES' DENOMINATOR IS THE CODE's (2026-11-27).** The bar was every literal of `PlayerInputType` minus a
  hand list; now a type is in it when a server input that SENDS it (`toModel()` writes the type — an abstract input
  through its concrete children) is constructed outside the out-of-scope modules' card and engine directories and
  outside a classic card the Redux set replaces (`monkey-report.inputTypesReach`, unit-tested). Read on 45911869971:
  18 of 20 — the gaps are Delta Project's `deltaStageReward` and `deltaBlockade`; out of the bar, each named with its
  reason: `delegate` (only the classic Banned Delegate — Redux replaces it), `globalEvent` (only Community's Executive
  Order), `policy` (no server input sends it), `claimedUndergroundToken` (Underworld only).
- **The bottle's `screen-shadow/finding/misserved/colonies/card-actions` (CI's autopilot on `1578c8f4fd`, game 445) —
  A QUESTION SET ASIDE, PUSHED INTO A SIDE SCREEN.** The opening's colony pick stood behind the deal's reveal; the
  player folded the start to the board and opened «Действия карт»; the colony door opened on the admission's rising
  edge and pushed the pick INTO that browse (it hosts «always») — a step of a workspace that owed it nothing, with no
  zone to render in. The door asks the set-aside mark now, as the Parliament's does; the way back is the question's
  own (the board-home card, then the stranded heal the instant the mark clears). The bottle replay of seed 445: red
  before, the colony answered on the screen after. Found by a temporary caller trace in `openColoniesForPrompt`.
- **The box's lanes on `d79bdbd45a`, game 2821 — «ФОРА» PLAYED LAST, THE START NEVER LEFT.** Two roots in one game.
  (1) THE PILOT: the three targeted rules (the card a turn plays, the project, the action) read `standing.menu`, and a
  bonus action's menu is `standing.bonus` — the pilot thumbed the hand it had opened («A Разыграть» lit over a playable
  Virus) until the door played it. They read both now. (2) THE PRODUCT: the window closed on the board, the start came
  back to finish the preparation with nothing left to settle, and its release ran from an `immediate` watcher — at
  SETUP, with no root: `runSceneRelease` returned marking nothing, `true → true` fired no edge, and the start stood on
  its lifetime hold under the game's menu until the director's level door released it. The mount asks the release
  itself now, as it asks the two entry stages. Reproduced (`console-bonus-action-handoff` — «a return with nothing left
  to settle»: the start walked THROUGH THE SCREEN, since only the wizard's commit sets the lifetime hold — a page opened
  onto a seeded window never brings the start back; red on the old build with the field's very line, `START STRANDED
  … cure «release» by level — expected «game», on screen «none»`; green on the fix).
- **THE OPENING's MEASURE READ A HALF-APPLIED FLUSH.** `opening-disagree` stood at 35 + 27 over the box's two lanes on
  `1c0976df77`, most of them a few milliseconds long — `card:corporationPlay · queue>wizard` ×15, every one «agree» a
  moment later. Both judges of the opening (`startShadowSig`, `startStrandedNow`) are the shell's PRE-flush watchers and
  read the scene's answer through its mirror (`consoleStartState.serves`), which the scene's own pre-flush watcher
  writes — a CHILD's, so it runs after the shell's in the same flush: the server's new question was judged beside the
  scene's old answer. The judges run `post` now — on the frame the player will see.
- **«no computable preview for Productive Outpost» (the box's game 2805) — A PAYOUT OF NOTHING, UNSAID.** With not one
  colony on the table «gain all your colony bonuses» has nothing to pay, and the play sheet had nothing to state but its
  fallback (a line of the log in a clear game). The shared payout preview (`allColonyBonusesEffects` — Habitat Science
  reads it too) names the empty payout as a skipped effect: «Колоний нет», under «Все ваши бонусы колоний».
- **The bottle's `by the door: initialCards` (CI's game 445 — a handheld 1024 px bar) — THE STEP's WAY FORWARD WENT
  FIRST.** The projects step's five hints did not fit the bar; the fit plan drops whole low-priority hints, and
  «След. шаг» tied «Пред. шаг» (one control family, one width) and went first, being written later. The step stood
  with A, X, LT and B and no word of how to go on — the pilot toggled cards until the door bought them (a first reading
  blamed the purse; the debug replay showed RT absent at 0 cards too). The step's commit outranks the way back and the
  look now (`priority` 0 — only A and B, always kept, above it).
- **The planned `start-stage/folded/performing` · `workspace-anchor/dropped/start/parked` on `1c0976df77` (the box's
  game 2679) — B OVER A PERFORMED STAGE.** PolderTECH's first action: both tiles placed, the server already on the
  game's menu, the stage still `performing` while its chain presented on the way to the leave — B 1.5 s after the
  last confirm parked the start, its scene unmounted and the server's word folded the stage. A stage performed with
  nothing of it asked any more is the stage's own beat: B's `none` (`startFirstAction.firstActionBeatInFlight` — ONE
  predicate for the scene's B and the stack's collapse, with the rise, the wire and the return). A performing stage
  whose follow-up IS asked still collapses — the decision stays live.
- **`net-ended/hand-intake:no-source` (info; the box's lanes, six games — solo Colonies tables) — CARDS IN THE HAND
  BEFORE THEY WERE PAID.** The «pay for the cards you bought» beat is queued BEHIND the corporation's own effects, so
  the table's colony pick stands between the play and the bill; the start's pre-payment window read the live prompt
  alone, closed on the colony, delivered the bought cards into the hand unpaid (with no place to lift from) and lost
  the purchase row until the bill came. The server keeps the bill's ledger (`Player.cardPaymentOwed` — set at the
  deferral, cleared by the payment, transient) and sends it to its own seat (`PlayerViewModel.cardPaymentOwed`); the
  window reads it.
- **#113 `bar-APART:start>section:board` (CI's bottle, `1578c8f4fd`'s 455 and `1c0976df77`'s 491 — the delta scenario)
  — ONE PRESS, TWO OWNERS.** A temporary trace at the pad's door read it: the B entered the ladder with the start
  owning the pad and reached the band with the board's. The ladder's first act was to HURRY the table's reactions; a
  second press inside the window CUTS them synchronously, the table's answer let the held placement in, the start
  yielded — and the same B went to the board under a bar that showed the start's commands. The hurry now runs AFTER
  the press is routed (`padRouterController.handleIntent`): the press goes to the owner the player SAW, the reaction
  is hurried all the same.
- **…and what that route uncovered: A DEAF START (the same replay, ten seconds).** The B now collapsed the start
  mid-`performing` (Poseidon's first action, its follow-up still asked); the chain ended while parked, the restore
  re-seated the corporation, and the stage stood `performing` with nothing to wait for — its leave reads an EDGE
  (`firstActionLeaveDue`, not `immediate`) and `true → true` is none; the deployment never settled, the director's
  release could not end a stage still standing, and the arbiter parked the phase root at last. The MOUNT asks the
  stage's leave (`confirmFirstActionLeave`), as it asks the two entries and, since 2821, the release.
- **The planned `start-stage/folded/performing` · `workspace-anchor/dropped/start/parked` on `1bfeff8d9a` (the box's
  game 2901, the first of the new lanes) — THE PLAYER's OWN PATH, SAID AS NEWS.** B over the first action's own
  placement (asked, so the decision stayed live — the collapse is right), the placement answered on the board, the
  action finished while the opening stood folded: nothing of it was left to show, and the stage's fold and the frame's
  drop are that action's end — as a pass's are (`d79bdbd45a`). Both lines skip it now; a parked opening dropped WITH its
  first action still owed stays said.
- **The box's lanes on `1bfeff8d9a`, game 2907 (a storm game) — A CARD ACTION WHOSE ANSWER THE NETWORK LOST.** «Астероидный
  пояс»'s action was sent, the server made the move, the answer was lost; the press unwound, the truth was fetched —
  and the composer stood confirmable over an action the server no longer offered: fourteen 400s of «Card Main Belt
  Asteroids not found», and a «Выполнение» beat no one ended (the beat law's 3.5 s). Reproduced (`console-card-action-
  lost-answer` — the first submit fetched then aborted): red on the old build with the liveness arbiter tearing
  `card-actions:executing` down at ten seconds. Two roots, one rule (availability is the server's word): the SENT mark
  waits for an answer as the awaiting hand-off does (`onPressUnanswered` — the press no answer is coming for takes it
  with it), and a composer whose card the live menu no longer offers — the card absent from «action of a played card»,
  or that option gone from the menu — folds: CONCLUDED when the truth lists the card among this generation's actions
  (the move was made, the flow is finished), else back to the grid with «Этот вариант больше не предлагается»; the
  confirm never sends it.
- **The opening's last short disagreement on `ebe945d353` (the box's game 2915): `or:actionMenu · game>none`,
  16 – 20 ms.** The game's menu met a start whose first-action stage was on its way OUT — `performing` with its leave
  due (the leave is confirmed a painted frame later), then `leaving` — and the scene read both as «nothing served».
  The stage's own exit is its beat (`stageTransit`).
- **The box's lanes on `ebe945d353`, game 2917 (a campaign duo) — A LATE FIRST ACTION's PICK MARKED AS THE START's.**
  Valley Trust's «draw 3 preludes, play one» taken in a later generation: the server marked the pick
  `startGamePrompt: preludeSelection` (`PreludesExpansion.inStartSequence` read any `corporation-action` root as the
  opening), the console has no start scene past generation 1 (`[start] scene kind outside generation 1` ×141), and the
  question stood stranded until the door answered it. The first action is the start's only in generation 1; later its
  pick is the mid-game one (`deckPickPrompt` mode `play`). Unit-tested on Valley Trust.
- **`net-ended/hand-intake:no-source` once more (the box's game 2907, `1bfeff8d9a`) — A CORPORATION WITH NO BILL.**
  Beginner Corporation pays nothing for its cards: no pay press, so the delivery that lifts the bought cards off the
  purchase row never ran, and the fallback for «the hold's press went by another road» (`deliverHeldRole`) delivered
  them with no source. The fallback now lifts them off the row as well — read before the render that unmounts it.
- **(CURED below — the finale's offer under RX35, game 539's class) The box's game 2921 on `ebe945d353`, a Turmoil Redux + Ares table — THE FINALE's NEXT PICK DID NOT RISE.**
  After a final greenery landed, the prompt came back (`or[finalGreeneryPrompt]` #133) and the context stood with no
  board pick out (only «RT Завершить свою партию» — a hold), the last thing in flight the sitting's results
  (`parliament-sitting:results`): the leak detector, the screen shadow («expected task»), the foreground watchdog and
  the arbiter (`unserved`, ten seconds) all named it before B and the plate's way back restored the pick. A replay of
  the seed took another road; not fixed blind — watched in the lanes and CI.
- **Two pilot gaps.** CI's game 497 on `1c0976df77` — a whole table STUCK ten minutes: the harness's second human was
  asked the Venus track bonus (`GainResources` — six dials, the SUM exactly N) and answered every dial at its minimum;
  the seeder now puts N on the first. CI's bottle on `ea409111c3`, games 2 and 18 — the door answered the sitting's
  «К драфту»: past the commit, no A while the renewal played, the presses spent the question's budget before the A
  rose; a press over a committed frame offering neither A nor RT is a player WAITING, counted apart (bounded).
- **CI's autopilot on `c975ec4ff6`, game 11 (#184) — A REACTION's TOKEN BORN OVER A FOLDED START.** Poseidon's first
  action built Europa inside the start; Poseidon's effect answered it with +1 M€ production — the corporation's face rose
  IN ITS PLACE in the start and held its read beat, and the pilot's B (out of the colonies step, then «Свернуть»)
  collapsed the start in that beat: the token was born over a surface that was gone
  (`transfer/surface-folded/birth/production/megacredits`). The collapse already waits for a band surface that HOLDS
  tokens (R16) — but between the rise and the first birth nothing was registered on the surface. The face now owes its
  surface the tokens from the moment it is known (`rise` — `owe`, before its effect row is lit) until the last has LEFT
  it (`oweSurfaceTokens` / `settleSurfaceDebt`, the Parliament reward's book of debts). Proven in the module
  (`cardReactionDirector.spec` — red without the debt, green with it). The field's road (the start standing
  `committed` with the ocean asked INSIDE it) did not come on demand: on the box the placement yields the start to the
  board at once, and a yielded start is no band surface (`shellBounded`) — watched in CI.
- **CI's bottle on `1c0976df77`, game 535 (#181) — THE FINAL SITTING's PLATE BEHIND THE PLANET's CEREMONY.** The bot
  finished Mars in generation 18; the same view brought the FINAL sitting, whose «Mars First Budget» asked the player a
  city. The camera came in for that city at once (`planetFocusTarget` reads the raw prompt — by design: the board is
  focused when the player arrives), and the terraformed scene, armed, waited for a quiet world — `!isPlanetFocusEngaged`
  among its terms — while holding the prompts; the sitting's plate waited for the scene, the pick for the plate: a
  cycle only the armed wait's twenty seconds broke, past the plate's fifteen (`mandatory-gate/overdue/parliament:genn`).
  A camera AT REST for a placement nobody has come to (`cameraServesAnOwedPlacement`) is no camera in motion: the
  ceremony takes an engaged camera's mode and gives the pick its own focus back at its end. Reproduced to the line
  in the bottle on the CI commit (twice, instrumented — `focus: true`, `pf: active:placement`, `wf: space «Place a city
  tile (Mars First Budget)»`, phase `parliament`) and replayed with the fix.
- **STAGE 6 — FIVE MORE SCENARIO TABLES (the kernel's flow axis, 2026-11-27).** Of the 274 declared flows the lanes
  had opened 200; the 48 never opened were mapped to their triggers (42 reachable in a normal game, 1 campaign-only, 2
  test switches, 2 failure / dead paths). Three fixtures stand on them, played to their end by both pilots:
  `scenario-parliament` (the Parliament FROM THE HAND — Minority Representation, Nationalist Movement, Red Lawyers,
  Political Donation, Party Sanctions, Banned Delegate:redux, Recruitment:redux; Martian Census with 3 data; blue in the
  chair, the Reds ruling), `scenario-colonies` (Redux colonies — Nova City, Colony Sponsors, Fringe Colony, Exclusive
  Colony; Habitat Science with 4 data and Water Hauling; generation 4, Unity's access) and `scenario-board` (Butterfly
  Effect — the never-answered `aresGlobalParameters`, Ecological Experiment, Astra Mechanica with two events to return,
  Mars Nomads; Redux + Ares + Promo), and two OPENINGS whose corporation's first action is left owed — played through
  the start's own screen (`uiOpening` for every scenario): `scenario-opening` (Lotus Innovations' rail; Colony Sponsors
  beside blue's colony on Luna; Tharsis Alliance) and `scenario-banner` (Septem Tribus:redux's banner cube; the Reds'
  Diverted Research ENACTED — RX35's pick of the data card on a Greenery / Aquifer / Asteroid; Martian Census). Every
  card is the game's own copy (off the deck); Mars stands two thirds of the way (`halfwayMars` — −4 °C, 10 %, four
  oceans: from 0 % a two-seat table ran fifty generations in the bottle and its page ran out of memory, from halfway
  forty), and the bottle's other seat terraforms when it can, as the browser harness's rival does (`seatTerraforms`). Seven scenarios, one game in eight (`n % 8 === 3`, never a
  campaign's `n % 8 === 5`).
  The pilots go TO those cards: the browser's turn intent takes the game's own card first (`dealtIntent` — a card of
  `dealt` offered to play → the hand, a played one's action → «Действия карт»; the rotation otherwise), and the bottle's
  pilot steers too now (`targets` — home → the quick wheel's centre → the album's cursor to a playable target, as the
  browser's `seen.hand`): the bottle's Parliament table went from one targeted flow to seven (the walk, the rally, the
  support discard, the delegate removal, the staged vote, the Parliament's leave and the hand's dissolve). The first
  browser games of the three: 0 records, 0 doors, all to the final scoring; `aresGlobalParameters` answered ON THE
  SCREEN for the first time (the pilot's rule «LB / RB a step, ↓, X Применить» — CI's browser on `1c0976df77` had given
  it to the door twice). The autopilot's own axis is held by its own ledger now (`kernel-walked.mjs
  --ledger=autopilot` → `tests/client/bottle/autopilotUnwalked.json`): over the box's lanes and the scenario games on
  disk, flows 243 of 274, frames 13 of 13, machine moves 39 of 66 — of what stays unwalked 47 keys are declared with
  their reason (a failure path, a test switch, a playground, a pointer's, the campaign's interlude), 11 are the stage's
  debt, each named in the ledger. (A pass of the same snapshot replaces the one before it: keys one run walked and the
  next did not come back with CI's passes.)
- **OPEN (the box, `scenario-opening`, game 43 on `55b63c5204` + the pilots' work) — A SITTING ASIDE FOR THE BOARD THAT
  DID NOT COME BACK.** Water Export asked the first player «Снятие океана»; after the removal the sitting's close gate
  («The Mars Parliament of generation N adjourns») stood with the board home showing neither its plate nor an A — the
  owner model `parliament held scene:yielded-to-board`, the pilot waiting thirty seconds until the door answered. Not
  reproduced on demand: the Water Export spec with the wheels opened right after the removal (the player's own B then
  collapses the returned sitting — `Вернуться к заседанию` stands: right), with the rival closing its sitting and
  moving into the next generation's research (the sitting comes back), and two replays of the game with the resume path
  instrumented (`[diag-yield]` — the request, the quiet's end, the resume) — all green. Watched in CI and the lanes.
- **THE LEDGER's DEBT, WORKED (2026-11-27, later).** An eighth table, `scenario-bot-attack` (solo against MarsBot, its
  next card B02 Invasive Species over a TIE of blue's microbe cards — the attack becomes a question,
  `surface:bot-attack`); eight scenarios now take one game in FOUR (`n % 4 === 3`, a CI pass of 48 plays each at least
  once). The opening through the screen moved to the residue the scenarios left (`n % 4 === 1`, the campaign's games
  among them) — on `n % 4 === 3` no dealt game had opened through the screen any more. A prelude or project no fixture
  can stand on is dealt FIRST one game in three (`LEDGER_CARDS` — Early Colonization's raise is the start's own, Astra
  Mechanica's return), and a game dealt the ledger's prelude always opens through the screen.
- **THE AUTOPILOT's LEDGER, READ (2026-11-27).** The surfaces no whole game opens were read one by one: the card catalogue
  (`/cards`), the campaign's interlude (its map, the carryover picker and its album), the teleport's missing target, a
  window's resize — declared with their reason; the submit's `presenting → failed` / `sending → silent` and the claim's
  `awaiting → held` are failure paths. What stays the debt is reachable by a table or a pilot's rule: MarsBot's attack
  with two equal targets (`surface:bot-attack`), B on the loading curtain (`surface:gamepad-focus-ring`), a declined
  rematch between two humans (`surface:rematch-layer`), a claim re-homed after its host left (`orphaned → bound`),
  Early Colonization's raise, a rival's nomads, Astra Mechanica's return, RX35's pick.
- **CURED (CI's autopilot on `6ba4e117ff`, game 539 — the scenario of the board; the box's 2921) — THE FINALE's OFFER
  WITH NO VERB.** After the final sitting closed, the finale's plate opened (or#207 «Разместить озеленение»), and 256 ms
  later the server asked the same question anew (or#208) — the context «Конец партии · RT Завершить свою партию · B
  Свернуть» stood with no pick and no A, the leak detector named the `or` stranded, the arbiter rebuilt the page at
  eight seconds (`liveness/stall/unserved/choice/board/stranded`); 2921 is the same road to the press (the plate's A →
  or#133 half a second later, the same bar). The root: under a law that REPLACES the greenery (RX35 Diverted Research)
  the placing branch is a plain option — there is no cell, so the finale's «take the board» (`openFinalGreeneryOnBoard`,
  run on the EDGE of `finalGreeneryActive`) answered the branch itself. The plate's A made the first exchange; a table
  with no card that can hold the data forfeits it and the server asks the next offer AT ONCE — `finalGreeneryActive`
  stays true, no edge, and the bar's rung, written for «the one flush before the board pick», offered no A. With a data
  holder the law's «where» stands between two offers — and the next offer's edge answered it with NO press at all
  (invariant 3). The cure gives the offer a STAGE of its own: `finaleStageOf` → `'offer'` (the context's pill «Обмен»,
  its line «По закону растения покупают данные — клетку выбирать не нужно», `data-finale-offer`); the edge enters the
  finale session and answers nothing; A on the offer is the exchange (`convertFinalGreenery` — held down as the
  landing until the answer lands, a refused press puts the offer back: `final-offer-commit`); the bar offers «A
  Потратить растения · RT Завершить · B Свернуть»; the leak detector reads the offer's stage as the question's surface.
  Proven: `finale-diverted-bare` (no card to hold the data) is RED on the old build with exactly the field's line
  (`stall (unserved) … holder: stranded`) and GREEN with the cure; `finale-diverted` (Martian Census) now also holds
  «the next offer waits for its press»; the finale family on the box 24/24; unit pin in `finalGreeneryModel.spec`.
- **THE DOOR OF GAME 540 (CI's autopilot on `6ba4e117ff` — the run's one door): «A» GREY UNDER «ALL CELLS».** The ocean
  of a temperature step (convert heat, Terra Cimmeria Nova, Ares + Redux): the pilot's own R3 (a look key) widened the
  board to every cell, its next press left the look on, the cursor stood on a cell the ocean cannot take, and its arrows
  walked the board cell by cell until the door answered. Two halves, each a player's: R3 back to «Только доступные» now
  lands the cursor on the legal cell NEAREST where it stood (`ConsoleBoardSection` — it stayed on the illegal cell with
  «A» grey under «available cells only»; `consoleBoardSection.spec`, RED without, GREEN with), and both pilots read a
  grey «A» on a cell pick with R3 offering «Только доступные» as the way back (`[LEGAL-CELLS]`).
- **THE PILOT's LAST ROADS OF THE LEDGER.** A rematch the table DECLINES (`surface:rematch-layer` — at a table of one
  human an offer creates the game at once): at a finale of two humans or more the pilot walks the results' actions to
  «Предложить реванш» and offers it, another human says no at its own console (`[REMATCH-DECLINED]`). The camp moved by
  ANOTHER seat (`scene:nomad-move-remote` — no dealt game gives the rival Mars Nomads): `scenario-colonies` seats red's
  camp, and the rival takes its action now and then (`RIVAL_ACTIONS`). Declared with their reasons: the DOM focus
  engine's refusal shake (a page-level scope — the curtain; a game stands on console-owned scopes) and a claim's host
  re-entered inside its 1.5 s grace (a park keeps the scope; the machine's explorer and the monkey walk it).
- **THE INPUT-TYPE AXIS' LAST GAP, `resources` — AND THE COMMIT IT FOUND OFF THE BAR.** No whole game of a pass asked
  a free split of standard resources (CI's 48 games: «19 of 20 — never: resources»). Philares asks one every time a tile
  lands next to its own, so it is dealt one game in six (`LEDGER_CARDS.corporations`). Its first two bottle games
  answered nothing: «Получить 1 стандартный ресурс» on the handheld bar read «Распределение ресурсов · A Добавить сюда ·
  B Свернуть» — the layout's commit (X) at its default rank had dropped off the narrow bar, the pilot placed the unit
  and took it back until the door answered, three times in one game. The task host's X IS its answer on another glyph
  in every mode: it is kept like A and B now (`priority: 0` at its one definition — `consoleTaskHost.spec`, RED without,
  GREEN with), and the bottle's pilot lays a distribution out as the browser's does. Replayed: games 7 and 13 to the
  final scoring, three `resources` answered on the screen, no door.
- **CI's AUTOPILOT ON `4d74b4f9a0` (games 537–584): the browser 48 of 48 to the final scoring, 0 defects, gate pass —
  game 539 clean; the bottle's game 558, two NEW classes, one episode read to its root** (the bottle is deterministic on
  the CI commit, replayed with a diag in the watchdog's own line). Industrialists Campaign played in the start, the
  opening minimized over its placements with the campaign's neutral RALLY owed to it; the pass could not land («Finish
  your current action first»), the door passed. ① `wait-graph/overdue/flow:rally` — the graph bounded «the start opens
  the rally pose» at 12 s over a host the PLAYER had parked: a story owed to a parked host is the player's wait now
  (its way back is the plate), no bound — the walk's node the same (`flow:rally` · `flow:walk`). ② the start's scene hold
  stood to generation 18 (`startStandsBy: hold`) and held the foreground's mandatory lease with nothing rendered — the
  start frame had left BOTH stacks: the sitting stood up beside the parked opening and was minimized in turn, and
  `collapseWorkspaceStack` REPLACED the park in silence (the scene's hold is let go by its release beat or by the drop
  listener — neither ran). A park is never overwritten in silence now: what a collapse replaces goes through the one
  announced drop (`consoleWorkspaceStack.spec`, RED without, GREEN with), and a PARKED start holds no mandatory lease.
  The original road replayed with the cures: no line at all. The pilots: the bottle's pass whose slot is grey goes back
  to the unfinished action by the home's plate (`[WAY-BACK]`); the browser's — a prelude without its effect («A
  Разыграть без эффекта» — game 582's door), «Все» back on the hand's chip row over a pick of cards (582's discard of 3
  of 5 under a tag filter), and a lanes plate laid out by its rows (546's «8 heat» with floaters worth 2 — the random
  walk stood 7 ↔ 9).
- **THE PLANNED LINES OF THE BROWSER (CI on `4d74b4f9a0`), each cured at its root — a net that fires on a designed road
  is a false alarm, and the owner counts it as debt.** ① Game 570, a tab hidden twelve seconds under the sitting's
  verdict: the hold's ceiling and the feed's starvation escape both counted the WALL — a hold's ceiling now counts the
  time the page GAVE the motion (`animationHold.whenPaintedCeilingDue`: over a starved page it is armed again for what
  the motion has not been given; a painting page spends the budget and a leak ends as before — `holdRuns.spec`, RED
  without, GREEN with), and the feed's escape waits on a page that does not paint (nobody would read the toast —
  `consoleForegroundWatchdog.spec`, the old starvation cases on a page that paints). ② Game 581: «past the bound the
  chain plays beside the decision» is the design's own step — the reaction director's wait ends in silence there, never
  «on its ceiling». ③ Game 561: an opening dropped from the park WITH its own step standing on it (solo Colonies' «Убрать
  плитку» inside the start) ends with the opening like the bare one — not news when nothing of it is owed.
- **CI's AUTOPILOT ON `9b18aa2259` — the bottle's gate PASS (game 558 clean), the browser 48 of 48, ONE defect: game 553
  (#119's class `lease:mandatory-choice` on a new road).** Replayed on the box to the same three lines twice, then with a
  diagnostic in the watchdog's line: Philares' first action (a greenery) raised the oxygen, a rating reactor queued
  behind the step's TR, and the card-reaction director WAITED for the rating's story (`waitRatingStoryQuiet` — «the
  rating's stage is covered»); the rating's story waited for a board the START covered; and the start's first-action
  stage would not leave while `cardReactionState.phase !== 'idle'` — `startStandsBy: hold + first stage performing`, a
  circle only the story's 32 s due broke (and the foreground's lease stood over nothing rendered meanwhile). A chain that
  waits for the BOARD holds nothing the stage owes its leave to: the director says so (`cardReactionWaitsForTheBoard` —
  reactive, `cardReactionState.waitsForBoard`), and both of the start's barriers read it. Replayed: game 553 with NO
  record (was three); the start / first-action / reaction family on the box 29/29; client 10064/10064, guards 3080. A
  guard of Philares' first action at the opening was added on the way (`console-first-action-philares.spec`, fixture
  `first-action-philares-opening` — on the solo table its payout question comes first and the start leaves after it).
- **SUPPORT (2026-11-28): the confirming autopilot on `16f6bbef91` — the bottle's gate PASS (0 defects), the browser
  48 of 48, game 553's class again (the run predates its fix, `45f9bf2703`), and three doors.** ① Game 549: the research
  buy's answer refused once by the weather (`#stale-prompt`) and «Купить» dead after it — the purchase's commit begins
  the completion at the press (the receipt, the unbought cards tumbling out, the flights' timer) and a refusal gave none
  of it back: the stage stood empty. A refused purchase unwinds now (`onPressUnlanded('draft-purchase')` — the completion
  taken back, the cards back in their slots, the commit armed). `console-research-buy-stale.spec` (zero cards and one
  card, the first answer refused by an injected 400): RED on the build without it, GREEN with it; the draft family 26/26.
  ② Games 556 and 566: a workspace standing `committed` / `executing` (a colony from the hand inside the Parliament; the
  standard project's colony) while the server asked the menu — the pass could not be made from the screen. Replayed on
  the box on the head: no door; not fixed blind — watched in the next passes.
- **STAGE 6 — THE COVERAGE AT 100 % ON EVERY AXIS, AND THE QUEUE OF 2026-11-28 WORKED DOWN (the owner: «оставляю тебе
  на ночь бокс … довести задачу до стабильного состояния перед тем как отдавать работу другой сессии»).** *The axes:*
  the kernel's ledger debt 0 over 243 passes (frames 13 of 13), input types **20 of 20 in the browser** (CI on
  `9db45debcb` — `resources` walked there too, the Philares deal moved to dealt games), cards **672 of 672**. *The
  night:* the box's 64 whole games on `8395cdaf75` (63 green, game 45 red), the bottle's 24 (two defects), CI's
  autopilot and the freeze gate — every finding read and cured at its root, each with its red/green:
  - the finale's offer read by the screen's shadow as the board's (`3e34ede433`, #193 — the gate's `finale-diverted`
    walks red on fz0, pass on fz0 / fz1 / d20261128);
  - a held flow beat whose question a workspace on stage serves is acknowledged at the edge (`80f08d4209`, #192 — the
    bottle's game 11: the cycle before, the same walk clean after);
  - a claim whose answer the player owes waits on the question; the reveal's `place-standing` / `seal-gone` are the
    bottle's blindness — the same take in a real browser names neither (`3f9cd36d49`, #194 – #196; a class replay
    shrunk 65 → 8 steps, red on the old node);
  - the Hydronetwork commits no move over an answer on the wire (`a3ec39f652`, the bottle's game 18);
  - the one function holds the sitting's draw while another frame covers its host (#110 — game 545: MISS 6 → 0);
    #111 not reproduced on the head;
  - the arbiter judges a taken B by what it did (`backUnmoved` — the picture before its handler against the picture
    after its render): the box's game 45, «presses-no-effect · deaf» over a colony step whose A / B toggled a pick;
  - a parked frame of the turn dies once the viewer's turn is over (`f50a9f0721`, #180 / #191 — game 577: the plate
    restored a parked card action and nested the sitting's colony in it);
  - the pilots end a second action by «Пропустить ход» (`9db45debcb`), the bottle's applies «X Apply» (the hazard
    thresholds), the monkey has its reading aid (`TM_BOTTLE_MONKEY_DEBUG`).
  *Open, watched:* #187 / #189 (`board-beat-drain` 35 s with nothing held — one browser game; the hold's diagnosis now
  names the drain's step, `8395cdaf75`), #190 (two Greens reactions in one slot — one browser game). The confirming
  passes on the head: CI's autopilot and freeze gate (dispatched), the box's games 65 – 112.
- **THE DAY's QUEUE (2026-11-28, afternoon — the box's games 65 – 112 on `7752ea0189`: 47 of 48; CI's autopilot on the
  same head; the night's e2e):**
  - **A frame the wheel stands over the door's own frame earns the offer** — the box's game 88: Build Colony's ocean,
    «Динамический океанский барьер» offered its step; the player opened the wheel on the board while the placement's
    story held the door, the door stood the Hydronetwork up UNDER the wheel, and «Гидросеть» from it re-entered the
    kind: the door's frame popped, a fresh one pushed at the same depth with the registry's `serves: []`. The door's
    signal was `action|depth` — `queue|0` both times — so the screen showing the offer served nothing (STRANDED
    PROMPT, `stall (unserved)`). The signal carries the kind's EPOCH now (`workspaceFrameEpoch` — every push that is
    not a re-entry). A class replay on `hydro-terminal` (the server's own road to the offer — `seatAsksHydroBonus`):
    RED without (the new frame `serves []`), GREEN with; the suite 44 of 44 (`153a8c16e4`).
  - **One page of a browser paints — the one in front** (#197, the night's e2e on `8395cdaf75`, red on the head too):
    Water Export's CHOOSER stood a minute on «enact / support» behind the observer's newer page — two flights in the
    air, the hold re-armed. The question was named by the spec's own wait, which now says WHAT still moves
    (`waitSittingAtRest` → the motion, the flights, the holds; `__conReady().sitting` — the director's stage, beat,
    play, run and pauses; `.paint` — the frame witness's word): «the page gave the motion 0 of 1004 ms», on a page
    reporting `visible`. A hold's ceiling counts painted time (`4c867dbc20`) — a motion nobody looks at waits to be
    looked at; the old wall ceiling had ended the stage by force. Proven on the box: the same build with the wall
    ceiling passes, the head fails; the law stays and the spec brings the client a step drives or reads to the front
    (`bringToFront` — the pattern of every two-client spec; `862a61cc78`, 2 of 2 on the box).
  - **A deck pick past its answer is a beat, not a rung** (#111 reopened — CI's bottle game 566): a press under the
    opening's next question while the pick's last flight still stood was swallowed by the pick by design (a committed
    move is never sent twice) and counted `pad-MISS:deckPick`. The pad names the rung by what it is
    (`deckPickOutgoing` → `cinematic`, a beat of the game); the routing is unchanged. Game 566 is deterministic: two
    runs before, `pad-MISS:deckPick` ×1 each; after, the same press reads `pad-beat:cinematic`.
  - The bottle's rival never terraformed: its standard project was answered with `megaCredits` (the payment's key is
    `megacredits`) and refused every time — the two-seat tables ran long for it. Fixed with the helper that brings the
    Hydronetwork's offer onto the wire.
  - **A drain the terraformed scene cuts is a drain ended** (#187 / #189 — CI's browser game 1040, `4392fb1fc2`): the
    scene took the values mid-settle and cancelled the drain's only ends; `draining` stood 35 s over nothing.
    `boardBeatPark.spec`: RED without, GREEN with.
  - **The confirming passes on `983c3b60d0`:** the box's games 113 – 160 — 47 of 48; CI's autopilot 585 – 632 — every
    bottle lane green, two browser games red. Three games, two classes, all TAKEN BY THE SUPPORT SESSION at the
    hand-over: the box's 120 — after the sitting (its frame dropped aside, «its phase is over»), the draft's question
    `cardSelect` stood with no surface and no door, rebuilt at 8 s; CI's 621 and 630 — a `choice` stranded on the board
    with `foreground: expired lease:mandatory-choice` (621 beside the terraformed scene), the family of #119.
- **THE CARDS AXIS TO ITS LAST CARD (stage 6, 2026-11-28 — the owner: «довел до 100% покрытия перед передачей»).**
  The deal's `missing` windows took the axis from 512 to 595 of 673 (`autopilotCardsUnplayed.json`); the residue of 78
  was the cards of a REQUIREMENT no dealt game meets — a ruling party or two delegates on its resolution, seven science
  tags, Venus at 12 %, a city by an ocean, a removal this generation. Six SCENARIOS of the cards axis stand on those
  requirements (`generate.ts` · `cardsScenario`, the hands in `autopilotDeal.CARDS_SCENARIO_HANDS`, the dry run proves
  every card of the hand playable): `scenario-science` (11 science tags in play), `-venus` (Venus 12 %, the planets'
  tags, −4 °C), `-cities` (three cities, greeneries, a colony, every resource kind, red's removal and the plants removed
  this generation), `-ares`, `-politics` and `-politics-2` (a ruling party, blue's two delegates on all three
  resolutions, blue in the chair). Played to the end in the bottle: 13/13, 13/13, 18/18, 5/5, 17/17, 11/11 — no defect.
  The pilots' rule that made it so: a menu with a target PLAYABLE in the hand is never passed at once and stands the
  way to it (`TARGET_MENU_PRESSES` · the browser's `handOwed`) — a family whose window the sitting closes was passed by
  half. The cadence: fourteen scenarios now take three games in eight (`SCENARIO_SLOTS` — `n % 8` ∈ 1 · 3 · 7, never
  5, the campaign), a CI pass of 48 plays each; the browser's UI opening moved to `n % 8 === 2` and Philares' ledger
  deal to `n % 6 === 4` — both had fallen on odd games the scenarios now take (the guard `autopilotScenarios.spec`:
  every scenario's fixture, the hands one list, every ledger card in a DEALT game of 537 – 584 — red with the old
  offset). Two MEASURES corrected: the axis read the viewer's tableau at the end, and Law Suit lies in the SUED
  player's (it was played and never counted) — the cards a seat played are its tableau and its logged plays now
  (`seatPlayed`, the browser's `loggedPlays`); and the Delta Project prelude is no card to deal (`instantiate: false`
  — it names the Hydronetwork's action) — out of the denominator. And the union of passes collapsed games of one
  title (`monkey-report` keys a game by its file and title — the scenario's game 32 hid under the u13 pass's): the axis
  is summed over each pass's own report now (`autopilot-cards.mts <report of each pass …>`). **672 of 672 — 100 %
  played through the console, not one card declared** (`autopilotCardsUnplayed.json` is `[]`; the `missing` deal falls
  back to the scope's rotation). The bottle's v4 (201 – 212, the opening taking the dealt corporation and preludes): 12
  games, no defect, no door.
- **A D-PAD PRESS DURING THE HAND's OPENING IS KEPT (2026-11-28 — the bottle suite's one red, bisected to
  `4c867dbc20`):** the class replay «a pick dealt onto a stage that cannot be measured» went red when a hold's ceiling
  began to count painted time — its walk hid the page eleven seconds and pressed → as it came back, now during the
  hand's entry (a hidden page gives the entry nothing; it plays on the return). The probe found the product's defect
  the replay had walked around: → 50 – 600 ms into ANY opening said «consumed» and the cursor never moved —
  `handleSectionNav` drops navigation while the copies fly. The presses of the opening are KEPT (four at most) and
  walked in order when the album settles (`whenHandAlbumPoseChanges` — `open` with the cursor arrived); an opening
  that ends otherwise drops them. A new replay pins it (red on the head, green with); the old one is green again.
- **A SPENT BATCH IS FORGOTTEN by the «re-asked» witness (CI's autopilot with the `missing` deal, run 46079806794,
  game 1037 — its one red):** Focused Organization's resource landed in its play's batch, then Double Down copied the
  prelude with a plain pick and the copy asked its own resource — the witness, kept «until the action menu» (an
  opening has none), called the new question a re-ask. The server now says how many answers of the last batch it
  still holds parked (`preselectParked` on the player view — `deferredInputBatch.parkedBatchTailLength`), and a view
  past the batch's head that asks none of its questions with nothing parked spends it; a refusal in the batch's own
  answer and an answer parked behind an interloper stay reports (`preselectStamp.spec` — red without, green with).
- **THE PILOTS END A SECOND ACTION BY «ПРОПУСТИТЬ ХОД» (the bottle's scenario of the cities, game 41 — its one
  door):** the menus that played the game's cards ran into the turn's second action, where the rules offer no pass;
  both pilots read the grey pass as an unfinished action and passed through the door. The wheel's up slot ends the
  turn at once.
- **THE RALLY's NODE WAITS ON THE START's DOOR (the bottle's games 105 / 117 of the cards axis, 2026-11-28):** two
  campaigns in one opening (Scientists Campaign + Greens Campaign — the deal took both), and at twelve seconds the graph
  filed `wait-graph/overdue/flow:rally` over a rally the start had not opened. Replayed on the v3 source three times
  red; the diagnostic read the door's gate: `admits('followUp')` false for the whole spell — the second prelude's hero,
  the bought cards' flight and the reveal of a draw the PLAYER takes stood in front. The open is the start's FOLLOW-UP
  door; a held conclusion has delegated to that door's admission node since Э4, the rally's and the walk's nodes
  called it «the start opens the pose — 12 s». They delegate now (`startHostedHold.ts`, the supervisor's
  `startHostedStepHold` — the frame above, the question set aside, the admission's node published in the same tick, a
  card reaction first): that node's bound, a reveal the player's; only an open nothing holds is the orphan's twelve
  seconds (`neutralRally.spec` — the four edges).
- **STAGE 6 — WHERE IT STANDS (the hand-over, 2026-11-27 night; the owner: this session goes to CI's bugs, the program
  continues in another).** *Coverage:* the autopilot's ledger at ZERO debt over 223 passes (`tests/client/bottle/
  autopilotUnwalked.json` — flows 252 of 274 opened, frames 13 of 13, every key never walked declared with its reason);
  measured by `node scripts/kernel-walked.mjs <passes…> --ledger=autopilot` over the box's lanes, CI's browser and bottle
  shards and the scenario runs (kept in `tm-fz-tools/scen-acc/run-*` — a run on the same snapshot overwrites its
  `test-results`). Input types: 19 of 20 in the browser — `resources` walked in the bottle by the Philares deal (one game
  in six), the browser's pass still to say it. *Zero:* CI's autopilot on `4d74b4f9a0` — the browser 48 of 48 to the final
  scoring, 0 defects, gate pass; the bottle's one episode (game 558) cured at its roots (`9b18aa2259`); every door of
  that run and every planned line of the browser cured (`4c867dbc20`, `12b236a9e9`, `ccf32b108d`) and replayed without a
  door on the box and in the bottle. *Open:* the confirming CI pass on the head (the cures of the doors and planned lines
  are proven by replays, not yet by a whole pass); the bottle's INFO tier (jsdom has no layout: `start-flight:no-source`,
  `summary-tiles-unmeasured`, a handful of motion ceilings on its manual clock) — counted, never sent, still not zero; the
  exit's own numbers — 100 whole games per map set, the 8-hour soak — not re-measured since step 7; game 43 (the sitting
  aside for the board) watched, never reproduced.
- **THE DOORS OF THE LAST RUN, READ (CI on `4d74b4f9a0`).** The bottle's 538: the research buy's RT «Купить N» (and the
  keep-2 pick's «Подтвердить») dropped off the handheld bar at its default rank, before «X Осмотреть» — the workspace's
  own commit now kept like A and B (`priority: 0`, `consoleDraftFlow.spec` RED without, GREEN with; the draft family on
  the box 26/26). The bottle's pilot read a card as taken off A's label, which a multi pick never changes («Select /
  Deselect») — it reads the slot now, as the browser's does; and it closes its own looks (the information screen by Y)
  and lays a production loss out. The browser's 582: «A Разыграть без эффекта» is a HOLD (the safe default — a prelude
  is never burnt by a tap), and the pilot tapped it fourteen times: a command drawn with the hold's ring is held now.
  Replayed: the bottle's 556, 563, 572 without a door; the box's 546, 561, 570, 581 without a door or a line.
- **THE AUTOPILOT's LEDGER AT ZERO (stage 6, 2026-11-27 evening).** Over 223 passes (the box's lanes, CI's browser and
  bottle, the scenario runs): flows 252 of 274 opened, frames 13 of 13, every key never walked declared with its reason —
  the debt 0. The last keys walked by the new roads: Early Colonization's raise, Astra Mechanica's return, the remote
  nomads, the scale swing, the support discard, and the declined rematch (`[REMATCH-DECLINED]`, the box's game 11).
- **The full e2e on `4b2f0ed5b1`: 180 of 181 in its shard, `console-parliament-colonial` red 3/3 in the shard's tail**
  (the sitting at `reward` with the discard's hand frame standing after the API's answers) — green on the box on that
  product and on the head, under ×4 too, and green 3/3 in a CI hunt of the head alone (46038004219). Watched on the next
  full run.
- **A UNIT SPEC THAT SLEPT THE MOTION's SUM** (`consoleCarryoverPicker.spec`, the full client suite on a loaded laptop:
  `expected 'list' to equal 'album'`): fixed sleeps of 650 / 1500 / 3200 ms read the stage half-way. It waits for the
  STATE now (the stage, the picker's own `stageMoving`, the sheet's phase) under a ceiling that only says «never came».
- **THE PILOTS' ROADS TO THE GAME's CARDS, widened.** The browser's own intents rotate over every road the game's cards
  ask (`dealtIntents` — the hand, an action, a project of the list, the TRADE when a fleet dock of the list is in play),
  the album's target goes by the order of the list (a card whose window closes first stands first — Ecological
  Experiment while the Scientists rule), and on the trading grid the cursor walks on to the dock, standing last in its
  reading order, and trades there (`DOCK_CARDS`, «THE DOCK A TRADE GOES TO»).
- **A COMMIT NEVER LEAVES THE BAR (the bottle's scenario of the colonies, 2026-11-27).** Habitat Science's ledger paid
  Pluto's «draw 1, then discard 1» inside «Действия карт»; on the bottle's narrow bar the pick stood as «A Выбрать /
  Снять · B Свернуть» — its commit RT (`priority: 0`, «drops after every hint, never before one») dropped all the same
  once A, B and it did not fit, and the pilot toggled cards until the door answered (twelve doors in the game; twice the
  claim of the draw then outlived its host). A command whose priority is zero is the surface's own verb on another
  glyph — a multi pick's commit, a deck pick's «Разыграть сейчас», a distribution's LB / RB, an explorer's «Закрыть»: it
  is KEPT like A and B (`consoleCommandModel.commandKeeps`); the CSS clip stays the last resort.
- **CI on `f58e7e4263` (dispatched by this session — the owner, 2026-11-26: «ты имеешь доступ к СИ и можешь запускать
  сам»):** the full Playwright E2E GREEN — every shard and the burn-in, 0 failed, 0 flaky (the boot's two halves and the
  hosted-step fix confirmed; #151 #157 #158 closed). The freeze gate went red on the bottle's own clock (two frames read
  48 ms: a timer due on a frame's instant made the bottle skip the frame — the halves made it regular): the bottle's
  pending frames keep their instant (`bottleTime.framesAt`, `974671bd10`) — proven three ways (halves off: green; on with
  the old clock: red; on with the fixed one: green).

**THE TOUCHDOWN's CEILING, READ AND CURED (2026-11-23).** `touchdownWord` answered on its first whole suite (run
45242383549): every «its timeline at 100 %» stood on a SETTLE — at 0 % and not yet rendered (born in the very tick
the safety came due) or at 43 %. The arc ran late on a starved clock and the safety met the chip ON its destination, a
hundred milliseconds from its rest; the arc has a catch-up for exactly that, the settle had none, so the wait was said
as a ceiling — once at defect tier — over a token that had arrived. The settle is caught up like the arc
(`caughtUp: 'settle'`); the line stays for what is NOT that road (an arc complete whose touchdown never ran). What the
player saw: a token late by the page's own stall, nothing else.

**THE NIGHT RUNS, AND ONE QUEUE (the owner, 2026-11-17 — `docs/claude/ci-findings.md`).** CI is the main indicator and
it now runs by itself: the freeze gate (23:30 UTC — `fz0 fz1 fz3` + the seed of the day), the whole e2e suite (00:30),
the real-browser monkey (03:00 plain with the seed of the day; Sunday `cpu4` / `net400` / `reload` / `duo`), and a
watcher over every push's `CI` / release. **Every one of them files what it finds through ONE script
(`scripts/ci/findings.mjs`): one GitHub issue per cause class / test / failed job, touched when seen again, reopened as
a regression** — and a scheduled cloud agent triages the queue each morning: a verdict label + a comment for every finding, and a SIMPLE one (a wrong e2e check, a stale expectation, a trivial bug) fixed on a branch, re-run on CI and LANDED in `main` by the `Land ci-fix` workflow, which judges the pull request by a rule of the repository (`scripts/ci/landRules.mjs` — what a fix may touch, how large, what proves it) and bumps the version itself. A
working session starts from `gh issue list --label ci-finding --label triage:real`. No scheduled run shares a
concurrency group with the release, and each takes at most 8 – 10 runners at a time.

**The bar, stated honestly.** «No freeze ever» cannot be proven; what CAN be made true and checked: (1) every wait is
bounded and owned — statically, by guards at zero; (2) every question has exactly one server — by a total function;
(3) whatever is left is ended by the last line within seconds, once, behind the curtain the game already shows;
(4) all of it is measured — the matrix, whole games, the server fuzz, the field — and a release is refused on a
regression. **The owner's decisions on the way:** CI minutes for the gate (≈ 35 min a seed) and the nightly box
window; what the player reads when a question is refused (RU copy); R16's restyle of the root's state classes if the
box's frame budgets ask for it.
