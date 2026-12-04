# CLAUDE.md

Guidance for Claude Code working in this repository — the `vize1215` private fork of the open-source `terraforming-mars` project.

**How instructions are organised (read this first).** This file holds only what applies in *every* session. Subsystem contracts live in `.claude/rules/*.md` (path-scoped — they load when you touch matching files). Full write-ups, architecture detail and history live in `docs/claude/**` and are **not** auto-loaded — open one on demand. The pre-split original is preserved verbatim at `CLAUDE.md.backup.md`. **Never @-import the big docs back into this file.**

---

## ⭐ North star — global `createVaporApp(App)`

**The destination of the client is ONE Vapor application — `createVaporApp(App).mount('#app')` on Vue 3.6: no virtual-DOM runtime, every component a Vapor component** (the owner / the architect, 2026-11-12). **REACHED 2026-11-14: `main.ts` is `createVaporApp(App)`, all 455 components are Vapor, the product installs no interop plugin** — what is left is to HOLD it. Rewriting the EXISTING components was in scope; the Options API is left behind. The road was staged, and a stage does not start before the one before it is green on the full CI e2e — the program, the counted inventory and the protocols are `docs/claude/vapor/ROADMAP.md`:

- **V0** the docs (done) → **V1** the PILOT (**done 2026-11-12**): Vue 3.6, pinned exactly (`3.6.0-rc.15` then, `3.6.0-rc.18` since 2026-12-04), IS the project's version; the build compiles Vapor, the unit runner mounts it, three leaves ship as `<script setup vapor>` through `vaporInteropPlugin`; what the new core changed and what Vapor takes is written in ROADMAP §3 and pinned by specs → **V2** architecture v2 to the end: 100 % of the console UI on the flow kernel (`docs/claude/console/architecture-v2/PLAN.md` §11 — **its base stands since 2026-11-12**: every decision row of the debt ledger is at zero and guarded there, `ConsoleShell.vue` is a template + `setup(props) { return useConsoleShell(props); }` with no instance behind its controllers; what the ledger still freezes is the nets, and PLAN §0 lists the redesigns still open) → **V3** the rework of ALL components to `<script setup>` / Vapor, wave by wave, every case proven by e2e on CI — **step A is COMPLETE (2026-11-13): no Options-API component is left (`options-api: 0`)**, and **step B is COMPLETE (2026-11-14): all 455 components are `<script setup vapor>`** — the last one, `ConsoleTeleport`, is a template on the Vapor `<Teleport>` (ROADMAP § 4d) → **V4 is DONE (2026-11-14): `main.ts` is `createVaporApp(App)`** — no virtual-DOM renderer behind the app, no `vaporInteropPlugin`, a lazy component is the Vapor async wrapper. What remains: the ledger HOLDS every row at zero, and Vue 3.6 itself is still a release candidate (the pin stays exact; the next RC is re-read by ROADMAP § 3.8).

What it means for EVERY client change, from now on:

- **A NEW component is `<script setup vapor lang="ts">`** — a Vapor component, like all 455 around it; never a new `defineComponent({data, computed, methods, watch})`, never a virtual-DOM one — **it would not mount: the app has no virtual-DOM renderer behind it** (the readiness ledger: a new file starts at zero, and its `virtual-dom` row fails `defineComponent` / `defineAsyncComponent` / `createApp` / `vaporInteropPlugin` by name). **A LAZY component is `lazyComponent(() => import(…))`** (`@/client/components/lazyComponent` — the Vapor async wrapper). A construct the capability table (`tests/client/vapor/vaporCapability.spec.ts`) has no green row for gets its row FIRST.
- **It IMPORTS what the Options API got from the app** — `$t` (`@/client/directives/i18n`), `vI18n` / `vTrimWhitespace` (`@/client/directives/vDirectives`: one binding per directive, good in both runtimes), every component it renders — and the APP ROOT comes down as a port (`useAppRoot()` — `@/client/components/appRoot`), never `vueRoot(this)`. Templates do not change.
- **ONE MUTATION — ONE REACTION.** Two reactions that read ONE collection and whose order matters are ONE `watch` with the order written in its body: which of them a single mutation wakes first is NOT a contract of Vue's reactivity (it flipped between 3.5 and 3.6 — ROADMAP §3.5; guard `tests/console/vueReactivityContract.spec.ts`).
- **WHAT A VAPOR TEMPLATE AND ITS PARENTS MAY NOT DO — each a guard, each paid for on the flip** (`docs/claude/vapor/RECIPES.md` § R12 · R12a · R27): a parent never reads a child's `$el` (the child exposes `rootEl` — `components/rootEl.ts`; `childRootEl.spec`); a component's ref is typed `ExposedOf<typeof Child>`, and a script's imports and exported types stand above its first statement (`exposedOf.spec`); a `v-for` row compared with an outer value under a `v-if` writes that value NULL-SAFE — `row.id === tip?.id` (up to rc.17 the assignment that closed the guard threw; rc.18 guards it, the rule stays — `vaporSelectorAudit.spec`); the branches of one `v-if` chain carry different key expressions; a guard that can fail is a root `v-if`, never a `throw` from the set-up; the template STARTS WITH ITS ROOT; **a `<Transition>` leave hook never MEASURES a layout another reaction of the same mutation changes** — a Vapor `v-show` is a render effect in the template's order, applied BEFORE a later sibling's leave hook (on the virtual DOM it came after the patch): a section frozen for its dissolve takes `leavingRectOf(el)` (`console/surfaceMotion/rowLeaveRect.ts` — the rect it had when its leave was DECIDED). The book stays the reference for every construct (`node scripts/vapor/inventory.mjs --component <path>`).
- **Do not add what the target has no place for**: a mixin, `$parent` / `$root`, a new `globalProperties` member, a new global `app.component` / `app.directive`, a render function where a template will do, a new `$refs` reach from one surface into another, a new `getCurrentInstance()` (it is `null` in a Vapor component — a lifetime binds to the effect scope, a context comes down by `inject`). Each is a row of the READINESS LEDGER (`tests/console/vaporReadiness.spec.ts`, `npm run ready:vapor`): a file may not gain one, a new file starts at zero.
- **Logic lives OUTSIDE the component** — in modules, controllers and composables on the flow kernel (architecture v2). A component is a template and its wiring; every method moved out today is a line nobody converts tomorrow.
- **The e2e hooks are the conversion's contract** (invariant 14) — they survive a conversion unchanged, or the spec moves in the same diff.

Console native is still what SHIPS — the north star is where the code under it is going:

## ⭐ The product — console native IS the product

The console-native shell (`?console=1` → `ConsoleShell.vue`) is **THE product of this fork and the DEFAULT experience** (couch + gamepad on a 4K TV). All new UI work ships there. **A feature is "done" when it works in console native — a desktop counterpart is NEVER required and must not block "done".**

The **desktop UI is BEING DELETED in waves** (policy change 2026-08-22; frozen since 2026-07-15). The future desktop UI will be built *from* the console one — the frozen code is dead weight (boot parse/eval, memory, tests, sync friction), not a fallback. **Waves 1–2 are done**: wave 1 made the console shell UNCONDITIONAL (`consoleModeState.enabled` always true; `?console=0`, stored opt-outs, the settings shell switch and the hold-Menu toggle are gone) and cut `PlayerHome` + the desktop overlays out of App.vue; wave 2 made `WaitingFor.vue` **HEADLESS** (poll chain + submit funnel + cinematic holds + the `SelectSpace` board binder — zero prompt rendering), deleted the whole radio/modal input stack (`PlayerInputFactory`, the leaf renderers, `MandatoryInputModal`, `ModalInputHost`, `PlayerHome`, the spectator feature), moved standard projects/actions onto the premium face, and gave the degenerate `projectCard` prompt a native console fallback in `ConsoleTaskHost` (pick → pay). **Waves 3–4 are done too**: wave 3 deleted the unreachable desktop subgraph (desktop journal/overlays, the TopBar chain, initialDraft, the desktop main menu + desktop create screens — their dead App branches cut, `/new-game` now lands in the console creator) and wave 4 moved CEOs onto the premium face (`ceo` theme + prose rule zone) and DELETED the legacy `Card.vue` renderer family (the render-DSL `CardRenderData` tree STAYS — shared by journal popovers / MarsBot faces). **The transport rework retired the last load-bearing legacy file**: `WaitingFor.vue` is DELETED — the poll chain / submit funnel / cinematic gates / view apply live in the **`console/transport/gameTransport.ts` MODULE** (`submitInput` / `submitBatch` / `cancelPlacement` — no `$refs` indirection), and `ConsoleBoardBinder.vue` owns the transport lifecycle + mounts `ConsoleBoardInput` (the console-native board cell-binder; the upstream `SelectSpace`/`GoToMap` are deleted). The WebSocket channel is the PRIMARY update signal (server + client default-ON; `?realtime=0` kill-switch), the poll is the bounded fallback (20 s while WS healthy, 1 s otherwise). Plus the entire SHARED layer below. A desktop-only bug: skip it — that code is scheduled for deletion.

**The SHARED layer is NOT deprecated** and keeps full quality bars, tests and guards: server markers/endpoints, `src/common/` models, pure view-models (`victoryPointsModel`, `effectSummary`, `insightEngine`, `endgameFacts`, `journalView`, …), module reactive state (`journalState`, `notificationState`, `presentationFlow`, …), the premium card face (`.pcard`), `motionTokens`. Console stands on it.

## ⭐ A WORKSPACE IS ONE FLOW — not a set of screens

**The reference is «Действия карт»: список действий → `› <карта> › НАСТРОЙКА` → `› <карта> › ПОКУПКА / ДОБОР КАРТ` → возврат.** Every stage the player reaches from inside a workspace must satisfy ALL FOUR, or it is not done:

1. **EMBEDDED, not a new surface.** The stage renders INSIDE the workspace (claim + `<Teleport>` of the SAME instance — never a second copy). A standalone band is only for what the player did NOT open: a board event, another player's turn, a result with no natural parent.
2. **The breadcrumb is CONTINUOUS.** One line, one place: `ДЕЙСТВИЯ КАРТ › <Имя карты> › <ЭТАП>` (stable context BEFORE the mutable stage — the tail is the only thing that advances). The workspace name and the card name NEVER disappear or restart. **An embedded surface must not title itself**: it hands its stage name UP (`setWorkspaceOutcomePhase`) instead of drawing its own kicker. A surface that announces itself inside someone else's frame reads as a modal that arrived.
3. **The transition is the SAME PHRASE, one level deeper.** COMMIT → RELEASE (the old content lets go ON THE SPOT) → UNFOLD (the new zone opens from the rect the old one occupied) → REVEAL (its content surfaces from inside). A `v-if` swap is a BLINK and is never acceptable. Frame, band, rail and the carried card do not move — one surface advances, a screen does not replace another.
4. **Back is one logical level**, and the carried object (the card) survives it.

### The COMMIT BOUNDARY (`consoleWorkspaceFlow.ts` — phases are typed, B is derived)
`browse` · `configure` are **reversible**. `executing` is a **transient beat, never a navigation destination** — a back stack that records it lets the player walk into a state whose only content is "wait", describing work that already finished. `committed` · `completing` are **past the boundary**: the move cannot be unmade.
- **B is four verbs, never one branch guessing**: `close` (browse) · `back` (configure) · **`collapse`** (committed — hide to read the board, the decision stays live) · `none` (a beat in flight, which also absorbs input so a double submit is impossible by construction). Label follows verb from the same function.
- **Collapse ≠ close.** The workspace hides (`v-show`) and keeps its state: same revealed card, same picks, no replayed cinematic, no second trip to the server. It rides the existing deferred-prompt flag, so «свернуть» stays ONE concept.
- **A FINISHED flow does not fold back to browse — it LEAVES** (`workspaceConclusionFor` → `ConsoleShell.concludeWorkspaceFlow`). A reversible cancel folds back (there is somewhere to go back TO, and the player asked); a completed operation has nothing to go back to — the browse grid would just show the action it just performed, greyed «Активирована», one more B from the board. Every ending of one workspace routes through **ONE** guarded conclusion, so the result's FLAVOUR can never decide where the player lands («Поиск жизни» shipped ending in the list while a plain reward ended on the board). It dismisses only when nothing inside is still owed, and each hold is a NAMED reason: `nested-step` · **`owed-step`** · `live-outcome` · `owned-prompt` · `parked`. On a hold the stage does nothing — the step that holds it is teleported into that very stage's zone.
- **ONE PRESS, SEVERAL EFFECTS — the surfaces go IN TURN.** One response routinely carries a finished effect AND the prompt for the next one («Научная колония»: draw 2 + build a colony). A prompt-routed DOOR therefore asks its own admission family (`followUp` — the whole arrival chain; for a draw «processed» means every card TAKEN), while the PRESENCE families deliberately wait for less (tearing a live section down mid-cinematic is worse than opening early). While that door waits the flow OWES a step: it may not conclude (`owed-step`), may not fold its descent, and its crumb already names the coming stage (`FOLLOW_UP_STEP_STAGES`) — the tail only ever moves forward. And a step's zone is a LAYER STACK, never a flex row: a departing surface paints through its whole leave, so «they never coexist» is true of the decision, not of the DOM (`.con-hand__stage` — the colony grid was laid out into 521px of a 1621px band and re-fitted when the composer left).

### The HEADER grammar (`consoleWorkspaceHeader.ts`)
**Stable context BEFORE mutable stage:** `ДЕЙСТВИЯ КАРТ › СОЮЗ ИЗОБРЕТАТЕЛЕЙ › ПОКУПКА`. The crumb only ever *gains a tail*; root and subject are the same vnodes all flow long, so **only the stage segment animates** (crossfade in a shared grid cell — `mode="out-in"` empties the slot and blinks). Putting the stage in the middle re-flows the line every phase and reads as arriving somewhere else. **Hierarchy is typographic, never positional:** the parent title keeps ONE style in browse and in flow (calm weight/solid colour — it behaves like the source card: never re-styled, never re-scaled, never re-animated); the CARD NAME is the line's brightest, heaviest voice; the stage is a compact tracked-caps accent (cyan pre-commit → amber past the commit boundary) that must survive desaturation by weight, not colour alone. Stage names are one word where possible («НАСТРОЙКА», not «НАСТРОЙКА ДЕЙСТВИЯ» — never echo the root's noun).

### Source inspection grammar (console-wide)
**X inspects the CURRENT object; L3 inspects the SOURCE that produced it.** Pre-commit the source IS the current object (X = source, no L3). Past the commit X belongs to the result, so every post-commit stage — deck-check verdict, drawn batch, embedded purchase — offers `L3 Источник` (the workspace claim's `sourceCard` is what knows it). The verb lives in the ONE command bar ONLY — a local label under the hero card once shipped and shifted the source between phases; the hero column's children must be identical in every phase (any future inspectability marker is `position: absolute`, zero layout). The fullscreen viewer opens over the stage without unmounting it — selection, cost and focus survive.

### Workspace identity symbol
A major workspace may carry ONE identity symbol in its parent anchor (`[символ] ДЕЙСТВИЯ КАРТ` — for card actions, the lightning shared with the action wheel's tile). It is part of the PARENT, not of any stage: constant box, size, position and gap through browse → setup → commit → result → restore; never re-animated by a stage change. The only motion that may touch it is the one-shot wheel-handoff echo, and that tween must be strand-proof (`onInterrupt` restores props — a killed echo once left the emblem invisible for the workspace's whole life).

### Physical causality
A card **always leaves from its real on-screen source** — an action that took the top card deals from `.con-deckstack__pile`, never from a synthetic dealer. A result **outlives the surface that produced it**: it detaches into an app-level layer, the workspace collapses, and only then does it fly to the *measured* destination (hand dock / discard). Every animation answers: where did this come from, why is it moving, where is it going.

**Every card action has ONE universal ACTION COMMIT** between «A Подтвердить» and the result (`consoleActionCommit*.ts`): button press → the source card mechanically fixes → an impulse runs the SELECTED variant's printed graphic and lands on its result icon → the category handoff (draw = the deck answers and the existing pull starts; resources = the reward wave materializes FROM the card's own icons into the rail, counters ticking on touchdown — and a PRICE paid off the rail leaves FIRST: its token off the row's digits — leaving SIDEWAYS, never over the rows above (PL-104) — INTO the printed cost icon, the row ticking on the departure, the result born only after (PL-099); tile/global = the existing flows). The commit never depicts the result; a fast server never cuts its minimum beat (the dismiss gates on the motion's settle); a rejected submit rolls it back cleanly. Anchors resolve from the real graphic (`data-graphic-node` + sprite URLs) — never a per-card coordinate table.

### Embedded step surfaces COMPOSE (the architecture's whole advantage)
A workspace may host a FULL existing screen as a step (the start workspace hosts «Карты в руке» for a play-from-hand prelude), and hosts NEST for free — because every hostable surface is **host-agnostic** (one `embedded` prop strips its shell; content/input/state untouched) and every host publishes its own `[data-embed-slot]` even while itself embedded, so depth is just the teleport chain. Guaranteed by the six-rule contract in `consoleWorkspaceStack.ts` (the former `consoleWorkspaceEmbed.ts`, folded into the stack 2026-08-08) + `.claude/rules/console-ui.md` § EMBEDDED STEP SURFACES — never by per-case wiring.

Mechanism + gotchas: `docs/claude/console/workspace-band.md` § EMBEDDED OUTCOMES / WORKSPACE DESCEND. Reference: `docs/CONSOLE_BLUE_ACTION_PARITY.md`; the same migration applied to a MENU-shaped surface (steps + pay-on-commit targets + a terminal commit beat): `docs/claude/console/standard-projects-workspace.md`.

Before UI work read `docs/CONSOLE_MODE_CONCEPT.md`; to decide whether a file is frozen or live, read `docs/DESKTOP_DEPRECATION_AUDIT.md`.

## Project goals — weigh decisions against these

1. **Single-screen, no-scroll play.** Active game state fits on screen. Content that doesn't fit becomes an overlay or a panel, never a scroll target.
2. **Steam-version visual feel.** Large central board, compact peripheral chrome (Asmodee Digital release as the density reference).
3. **Ark Nova (BGA) animation feel.** Short easings, subtle scale, no hard pop-ins. Default to calm; don't add flashy motion just because something changed.
4. **Active visual refresh — premium means RESTRAINED.** Prefer improving the look over matching upstream pixel-for-pixel: sci-fi typography for panels, crisp hairline borders on grouped blocks, consistent dark glass panels. **Premium is strict and legible, not luminous** (the owner, 2026-10-24: «перебор с эффектами свечения — UI потерял премиальный стиль»): an effect ships only when it measurably helps the player READ the game; glows, halos, blurs, light pools and glints «for the look» are not done — see invariant 15. When in doubt pick the calmer option that still respects 1–3.

When a change trades these off against closeness to upstream, code volume or edge cases, favour the goals unless the user says otherwise.

---

## Cross-cutting invariants (violating one of these is a bug, not a style choice)

1. **Never detect a prompt by its title text.** i18n mutates `Message.message` **in place** on render, so an English-text match silently stops matching after the first render. Use a server marker (`startGamePrompt`, `choiceContext`, `placementContext`, `awardFundingPrompt`, `reveal`, option metadata) or another structural signal. (The single surviving title check — the action menu — is safe only because that title isn't mutated.) **This covers prompt IDENTITY too** ("is this still the same prompt?"): a raw-title key flips mid-prompt and froze the console outright — use `promptIdentityKey(wf)`, never a hand-rolled `type|title`.
2. **Availability is server-authoritative.** A dedicated action button mirrors the matching option's PRESENCE in the `waitingFor` `OrOptions` tree, and submits via `gameTransport.submitInput()` with the nested `OrOptionsResponse` — byte-identical to the historical radio UI, no server change. Never re-derive availability client-side. Show blocked actions **disabled with a reason**, never hidden.
3. **No auto-select, no hidden target.** Every targetable choice is SHOWN even with a single candidate; the player must see who/which card is hit and its `current → resulting` before confirming. Exempt: a fixed self-target and `OrOptions.reduce()` picking the only OR branch. In a COMPOSER a sole enabled candidate is PRE-SELECTED and shown — the target, its `current → resulting` and the mark «единственная цель» — never applied silently; the server still asks, the batch answers (T14 · `docs/claude/console/composer-preselect.md`).
4. **No silent loss.** A skipped effect must name itself (which effect, and its magnitude when honest) — never a bare "no valid target", never a suppressed chip with no explanation.
5. **The native `title` attribute is banned in new UI.** Use `.premium-tooltip()` + `data-hint`, hosted on a **non-disabled wrapper** (a disabled button never fires `:hover`). Every disabled control carries a reason.
6. **One motion system.** JS durations through `motionMs()`, CSS through `calc(<base>ms * var(--motion-scale, 1))`, easing from `MOTION_EASE`. Honour `prefers-reduced-motion`. A critical animation registers an **animation hold** whose release is the flow's own completion signal — never a `setTimeout`.
7. **Read-only stays read-only.** Explainability engines, preview builders and aggregate/fact modules never mutate game state and never re-implement rules — they reuse the real rule sources (purity is test-guarded).
8. **Per-card hooks are CO-LOCATED in the card file**, never in a fork-only central table — when upstream changes a card, the hook must be in the same diff/conflict or it silently rots.
9. **English text IS the i18n key.** Grep the exact key across all of `src/locales/<lang>/*.json` before adding one — the build **throws** on a duplicate. Never rewrite the RU translation of a key you didn't introduce; coin a new, more specific English key instead. Canonical: TR → **РТ**, VP → **ПО**, tag → **метка**.
10. **The game transport is a MODULE, and it renders NOTHING.** `console/transport/gameTransport.ts` owns the poll chain, the submit funnel (`submitInput` / `submitBatch` / `cancelPlacement`), the cinematic holds (`transportHolds`) and the view apply; `ConsoleBoardBinder.vue` owns its lifecycle and mounts only the `SelectSpace` board cell-binder. Every prompt renders through the console surfaces — never add UI to the transport, never submit around it.
11. **Guard tests are the worklist.** Coverage specs enumerate the in-scope card set and fail with the exact list of cards needing attention. Widening expansion scope starts by widening their `SCOPE` sets — see `docs/claude/expansion-adaptation-checklist.md`.
13. **The Parliament speaks ONE glossary and stands still while the player points.** Every parliament surface names a concept by `docs/claude/parliament-glossary.md` (a RESOLUTION «принимается / принята», a PLAYER is the «победитель голосования», X is «ОСМОТРЕТЬ», the browse root is «ОБЗОР», the office is «председательство») — guard `tests/console/parliamentGlossary.spec.ts`; a d-pad walk over the overview moves nothing but the cursor and every party tile reserves one state-row height (`console-parliament-stability.spec.ts`); the crumb row stands on the shared workspace chassis (`console-parliament-chassis-parity.spec.ts`); a one-line status rail may cut a member only by an ellipsis in its OWN box, never by an ancestor, and a member yields width in a STRICT order (`expectRailHonest` / `expectDrawRailHierarchy` — `flex-basis: 0` + `min-width` + `max-width: max-content`, never a `flex-shrink` weight).
14. **An e2e hook is a product contract — the spec is fixed in the SAME diff that changes it.** Removing or renaming a `data-*` attribute, a class or a line of RU copy an e2e spec or driver waits for fails `tests/console/e2eLiveness.spec.ts` (server runner, 0.2 s): point the spec at the replacement, or delete a check whose subject is gone — never leave a selector that cannot match (a dead hook in a negative check or an `a, b` fallback passes forever and proves nothing; 110 of them had piled up by 2026-09-30). Before committing UI work run `npm run e2e:affected` and the specs it lists; **every e2e run goes to the Steam Machine — `npm run e2e:remote -- <task> <spec…>`; the laptop runs NO Playwright browser, ever (`playwright.config.ts` throws there; `TM_E2E_LAPTOP_OVERRIDE=1` only on the owner's explicit per-case word); exit 2/3/4 = the run did not happen → ask the owner, never a local fallback** — against your OWN snapshot (`npm run e2e:snapshot <task>`, which the wrapper picks up), because several sessions share `build/` — and read a red's `build` annotation (STALE = not your code) before calling it yours. Contract: `.claude/rules/tests.md`.
15. **VISUAL RESTRAINT — a standing state is a KANT, never a GLOW.** Active / mine / ready / owned / reached / available is drawn by MATERIAL: an inset hairline, a fill, weight, form, an icon, a word. A coloured halo (`box-shadow: 0 0 <blur> <light colour>`), a radial light pool behind an object, a tinted wash on a panel, an ambient breathing loop — none of these may carry a state. Light is allowed in exactly two places: the CURSOR (through `.con-cursor()`, scaled by `--con-cursor-on`) and a ONE-SHOT `@keyframes` marking an event the player must not miss (a landing, a gained access) that ends on its own. Before adding any effect, name what the player would misread without it; if you cannot, it does not ship. Guard: `tests/console/glowRestraintGuard.spec.ts` (the rail, the top strip and the Parliament at ZERO standing halos; every other console sheet on a per-file RATCHET — `glowRestraintBaseline.json`, growth fails). Contract: `.claude/rules/console-ui.md` § VISUAL RESTRAINT.
16. **TRUTH BEFORE STORY, and a SCREEN IS HANDED OVER** (the owner's production blocker, 2026-10-28). The applied view is the truth and every INSTRUMENT reads it at once — the top strip, every validation, a placement's legal cells (which the SERVER re-derives at every read: `SelectSpace.currentSpaces()`); a presented lie is allowed only on the board's STAGE, only while covered, only as the board's own bounded, ledgered story. A foreign tile owed to the board lands BEFORE a new placement grid lights (admission block `remote-landing`). Every AUTOMATIC screen-taking transition — the finale, the generation scene's rise, the plate's doors into the Parliament / the draft — asks ONE director what the player is still owed on the screen it leaves (`console/screenHandoff.ts`: a reveal not taken, a card flying into the dock, tokens, a foreign landing, any hold) and waits it out, bounded and named — never a raw server edge, never the board's story alone. Contract: `.claude/rules/console-ui.md` § STATE DELIVERY; `docs/claude/console/state-delivery-and-handoff.md`.
17. **A predicate a CACHE reads changes only at a REACTIVE edge — and that is CHECKED.** A plain `let` / array / Map term in a predicate that a `computed`, a `watch` or the hold registry caches is a LATCH (2026-10-30: `remoteLandingOwed`'s plain `draining` held the `remote-landing` block — no placement grid for the rest of the game). Declare such a predicate with `reactivePredicate` (`presentation/reactivityWitness.ts`; every hold supplier is declared by the registry itself): a value that moves with no reactive edge is named, healed within the 1 s tick, and RED after every client unit test and on every e2e spec. Contract: `.claude/rules/animations.md` § animation holds.
18. **AN E2E CHECK OBSERVES THE PRODUCT, NEVER THE MACHINE'S SPEED — and a spec's flake count is ZERO by law** (FLAKE ZERO, the owner 2026-11-15/16: all 571 specs migrated, CI 0 failed / 0 flaky). Every e2e check follows `.claude/rules/tests.md` § «КАК ПИСАТЬ E2E-ПРОВЕРКУ» (wait on STATE; act → verify → retry; a transient is RECORDED from before the press — `armWitness`; geometry at rest — `readSettled`; «done» is the SERVER moving on); no `waitForTimeout` / `setInterval` / `requestAnimationFrame` / one-shot live read / loose geometry in a `*.spec.ts` — guard `tests/console/e2eDriverGuard.spec.ts` ④ refuses any spec row in the ratchet baseline. The product side of the same law: a wait is bound to its EVENT, a «never happened» ceiling over a motion is `motionCeilingMs` (never motion-scaled down), and state written imperatively onto an element whose classes are bound is an ATTRIBUTE, never a class (`.claude/rules/animations.md` § A MOTION IS RIGHT ON A SLOW FRAME BY CONSTRUCTION). Journal: `docs/claude/e2e-flake-zero.md`.
12. **A controller button has a NAME only inside `glyphSets.ts`.** Everything else speaks semantics (`confirm` / `triggerL` / …) and renders through **`GamepadGlyph.vue`**; copy that must name a button interpolates the label (`translateTextWithParams` + `activeGlyphSet()`); a badge painted on DOM we don't own reads `content: var(--gp-label-<control>)` from the **glyph CSS bridge** (`glyphCssBridge.ts`). A literal `LT` / `RB` / `Y` — in markup, in a **translation value**, or in `content:` — freezes that one spot to Xbox and lies to every PlayStation/Steam player. Guard: `tests/gamepad/glyphLiteralGuard.spec.ts`.

---

## Build & Development Commands

The toolchain is **Vite 8** (Rolldown) for every build — the client, the unit-test bundle, the server and the Electron lanes; `tsc` / `vue-tsc` only CHECK. Node is exactly the one Electron carries (`.nvmrc`). Reference and decisions: `docs/claude/stack.md`.

```bash
npm run build                # make:static + the server bundle + the web client (vite build → build/)
npm run build:client         # the web client (runs make:cards first) — does NOT compile LESS
npm run build:client:desktop # the desktop renderer (vite build --mode desktop → build-desktop/)
npm run build:server         # the server bundle: build/src/server/server.js (scripts/build-node.mts)
npm run build:desktop        # make:static + desktop client + Electron main + hub + embedded server (+ its start check)
npm run build:test           # Type-check the test tree (tsc --noEmit) + the e2e tree
npm run make:css             # Compile LESS (required before any visual verification)
npm run make:cards           # Regenerate card metadata.information + genfiles/cardInfoAudit.json
npm run make:json            # Aggregate locales (throws on duplicate keys)
npm run lint                 # All lints: eslint + i18n audit + vue-tsc + typecheck
npm run lint:client          # Vue type checking: vue-tsc --noEmit (the ONLY check of .vue templates)
npm run typecheck            # tsc --noEmit for the server, the Electron lane and the build tools (vite.config.mts, scripts/*.mts)
npm run lint:server          # ESLint on src and tests
npm run lint:fix             # ESLint autofix
```

### Running tests

```bash
npm run test                 # All tests (server + client)
npm run test:server          # Mocha server tests (tsx)
npm run test:client          # Client unit tests: scripts/client-tests.mts — ONE Vite bundle of the specs → mocha, in jsdom

# Single server test file
npx mocha --import=tsx --require tests/testing/setup.ts "tests/cards/base/Algae.spec.ts"

# Single client test file (or a glob). The unit bundle compiles every .vue AS THE PRODUCT SHIPS IT (the template inline).
npm run test:client:one -- "tests/client/components/Board.spec.ts"
```

Both `npm run test:server` and `npm run test:client` run through `scripts/run-tests.mjs`, which **fails the run when fewer tests were collected than the declared floor** — a suite that quietly stops collecting can no longer report success.

`npm run build:test` is **mandatory** whenever you touch `tests/` — it is the only thing that typechecks the test tree and the thing that catches case-sensitive import paths that break CI. **The build type-checks nothing** (Vite transpiles): `npm run lint` is the type gate.

### Pushing

**Prefer `npm run push`; a bare `git push origin main` is allowed** (the owner, 2026-10-24). Two clones share `main`; the wrapper fetches, rebases, re-derives the release version against the remote and retries — but it refuses while the shared tree holds ANY uncommitted work, and other sessions' work in progress routinely sits there. Then push bare: the `pre-push` guard still refuses a push that claims an already-released version, is not a fast-forward (a force push on `main` stays impossible), or carries an ESLint error in its committed files (`scripts/pushLint.mjs` — CI's `lint:server`, caught before it goes red). A bare push refused as BEHIND needs a rebase, which needs a clean tree — that case goes back to `npm run push` once the tree is clean (or to the owner). Never `--no-verify`, never `--force`. Rationale: `docs/SHARED_MAIN_WORKFLOW.md`.

### Dev servers

```bash
npm run dev:server           # Server with hot reload (tsx watch) on :8080
npm run dev:client           # The Vite dev server with HMR on :5173 — open http://localhost:5173/ (it proxies the game server)
npm run watch:less           # CSS rebuild on change
npm run electron:dev         # The desktop window over the Vite dev server
```

---

## Architecture

### Three layers
- **`src/server/`** — game engine, card logic, routes, database (Node.js).
- **`src/client/`** — Vue 3 frontend, bundled with Vite (`vite.config.mts`); Less styles in `src/styles/`. On **Vue 3.6.0-rc.18** (exact pin + `overrides` — never a caret while it is an RC). **Today ALL 455 of its components are VAPOR components and the app is `createVaporApp(App)`** (V4, 2026-11-14): the product has no virtual-DOM renderer and installs no interop plugin; a lazy component is `components/lazyComponent.ts`. The unit suite mounts the components under the true runtime through its own layer (`tests/client/testing/`, ROADMAP § 4b) — the one place a virtual-DOM renderer still stands, as `@vue/test-utils`' scaffolding. A new component is a Vapor one.
- **`src/common/`** — types, enums and models shared by both. No runtime logic bound to either side.

`@/` maps to `./src/` (tsconfig.json `paths` — the one declaration; Vite reads it too).

### Card system
Cards are the core domain object (~1000 across 15 modules). Adding one touches five places: the **card class** (`src/server/cards/<module>/`, extending `Card` — or **`ActionCard`** for an ACTIVE card with a repeatable action), the **`CardName` enum** (`src/common/cards/CardName.ts`), the **module manifest** (aggregated in `AllManifests.ts`), **`metadata.renderData`** via the `CardRenderer.builder()` DSL, and a **spec** under `tests/cards/<module>/`.

Card types: `EVENT`, `ACTIVE`, `AUTOMATED`, `PRELUDE`, `CORPORATION`, `CEO`, `STANDARD_PROJECT`, `STANDARD_ACTION`.

**Prefer the declarative `behavior` DSL over imperative `bespokePlay()`** — declarative cards are auto-covered by the preview / card-information / reason subsystems; bespoke ones need co-located hooks.

### Effects and choices
- `Behavior` (`src/server/behavior/Behavior.ts`) declares production changes, resource gains/losses, tile placement, TR, global parameters, draws; `Executor` interprets it.
- Multi-step effects queue as `DeferredAction`s via `game.defer(action)` with a `Priority`, chained with `.andThen()`. **Emission order matters** — a preview's pre-collected steps must match the executor's defer order.
- Player choices are `PlayerInput`s (`SelectSpace`, `SelectCard`, `OrOptions`, …) in `src/server/inputs/`.

### Expansions
Each has a directory under `src/server/cards/` plus a manifest: `base`, `corporation`, `promo`, `venusNext`, `colonies`, `prelude`, `prelude2`, `turmoil`, `community`, `ares`, `moon`, `pathfinders`, `ceos`, `starwars`, `underworld`, `delta`. Test dirs mostly mirror these (note `tests/cards/ceo` vs `src/server/cards/ceos`). ⚠️ The `GameModule` **key** ≠ the source dir for two: key `ceo` ↔ dir `ceos`, key `deltaProject` ↔ dir `delta`.

Premium-subsystem scope today: `base`, `corpera`, `promo`, `venus`, `colonies`, `prelude`, `ares`, `deltaProject`, `turmoilRedux`, `turmoil` (classic Turmoil is PART of Redux since 2026-10-25: all 22 cards adapted in place or replaced — the module is in scope WHOLE, minus the classic cards the Redux set replaces, `src/common/cards/turmoilReduxReplacements.ts`), and `prelude2` WHOLE (since 2026-11-05: all 54 cards adapted one by one, the creator's plate ON by default and requiring Prelude; minus the classic card the Redux set replaces — `docs/PRELUDE2_ADAPTATION.md`). Everything else is the frontier — widening it is the `docs/claude/expansion-adaptation-checklist.md` procedure.

### MarsBot corporations
The bot's corporations (Rule Book B) are their OWN entities — the human card behind one gives only identity, art, lore and the selection-collision key. **Adding the next corporation is a checklist, and skipping a step is how one silently ships broken: `docs/claude/marsbot-corporation-checklist.md`** (contract: `docs/claude/marsbot-corporations.md`, official data: `docs/AUTOMA_DATA_AUDIT.md` §10). The short form loads itself as `.claude/rules/marsbot-corps.md` when you touch `src/server/automa/corps/**`.

### Database
Pluggable backends in `src/server/database/` (SQLite / PostgreSQL / LocalFilesystem) via `SerializedGame` / `SerializedPlayer`; `GameLoader` handles caching. New serialized fields must degrade gracefully on old saves.

### Logging
`game.log()` / `player.log()` take a template with `${player}` / `${card}` / `${amount}` placeholders plus typed `LogMessageData` tokens (never pre-rendered HTML) — the premium journal renders tokens as chips, and the event stream feeds notifications, stats and endgame facts. A direct field mutation bypasses the event recorder: go through `stock.add` / `production.add` / the recorder helpers.

### Testing essentials
`testGame(n, options?)` → `[game, ...players]`; `TestPlayer.popWaitingFor()`; `tests/TestingUtils.ts` (`runAllActions(game)` after anything that defers, `cast`, `setTemperature`, `addOcean`, `fakeCard`, …). Mocha + Chai (`expect`); client via the Vite unit bundle (`scripts/client-tests.mts`) + `@vue/test-utils`. Prefer a cheap unit/integration spec; e2e only when a bug can't be reproduced otherwise.

---

## Style guide

- Follow the style of the code around the file; for a new file, the style of its directory. **Exception: a new `.vue` component is `<script setup lang="ts">`** (§ North star), whatever its neighbours look like.
- ESLint uses flat config (`eslint.config.mjs`); `npm run lint:fix` autofixes. `eqeqeq` has **no** null exception here — `== null` fails lint.

---

## Where the rest lives

**`.claude/rules/`** — path-scoped contracts, loaded when you touch matching files:

| Rule | Applies to |
| --- | --- |
| `console-ui.md` | `src/client/console/**`, `src/client/components/console/**`, `src/styles/console*.less`, console + e2e tests |
| `console-flow.md` | architecture v2: `src/client/console/kernel/**`, `src/client/console/transport/**` — scopes, bounded waits, machines, the lifecycles on them (plan + hand-over: `docs/claude/console/architecture-v2/PLAN.md`; **the checklist for writing AND reviewing console code: `docs/claude/console/architecture-v2/REVIEW.md`** — read it before any console lifecycle work or audit) |
| `client-ui.md` | `src/client/**`, `src/styles/**` |
| `premium-card.md` | premium/legacy card face, card styles |
| `animations.md` | motion, presentation, feedback, surface-motion, ceremony, marsbot |
| `game-logic.md` | `src/server/cards/**`, behavior, deferred actions, `src/common/cards/**`, `tests/cards/**` |
| `marsbot-corps.md` | `src/server/automa/corps/**`, `MarsBotCorpData.ts`, the corp face/rules view-models, `tests/automa/MarsBot*.spec.ts` |
| `server.md` | `src/server/**`, `src/common/**`, route/event/model tests |
| `board.md` | board engine, board facts, board components |
| `localization.md` | `src/locales/**` |
| `diagnostics.md` | the in-game journal, «Сообщить о проблеме», the hub (the one sender to Sentry), the developer's notice: `src/{common,client,server}/diagnostics/**`, `electron/diagnosticsMain.ts`, `scripts/diag.mjs` (contract `docs/claude/diagnostics.md`; triage — the skill `diagnose-report`) |
| `tests.md` | `tests/**` |

**`docs/claude/`** — full reference, never auto-loaded. **The program of the north star is `docs/claude/vapor/ROADMAP.md`** (the stages, what is counted against the target, the pilot's protocol, how the rework is run). Start at `docs/claude/README.md` for the index (expansion checklist, architecture reference, board information, journal, notifications, presentation flow, the desktop overlays, the card subsystems, the console contracts). Long-standing sibling docs stay where they are: `docs/CONSOLE_MODE_CONCEPT.md`, `docs/CONSOLE_FOUNDATION.md`, `docs/CONSOLE_SURFACE_MOTION.md`, `docs/DESKTOP_UI_PHILOSOPHY.md`, `docs/MODAL_INPUTS.md`, `docs/EVENT_STAT_FOUNDATION.md`, `docs/ENDGAME_STORYTELLING.md`, plus the audit files (`DELAYED_TARGET_AUDIT`, `CHOICE_CONTEXT_AUDIT`, `PROMPT_PREMIUM_AUDIT`, `PENDING_ACTION_CANCEL_AUDIT`, `SPECIAL_TILE_AUDIT`, `DESKTOP_DEPRECATION_AUDIT`).

**Keep this file small.** New status notes, per-feature write-ups and completed-work history belong in `docs/claude/` (or `docs/claude/archive/`), not here.
