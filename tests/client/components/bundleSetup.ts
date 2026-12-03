/**
 * IN-BUNDLE test setup — the FIRST module of the client test bundle (`scripts/client-tests.mjs`), so it runs
 * INSIDE the Vite bundle (unlike `setup.ts`, which node loads before mocha's
 * globals even exist) and therefore shares ONE `@vue/test-utils` instance with
 * every spec.
 *
 * ── WHY: A MOUNT THAT IS NEVER UNMOUNTED IS A LIVE SUBSCRIBER ──────────────
 *
 * `mount()` leaves the component mounted until somebody unmounts it, and most
 * specs never do. The whole client suite is ONE bundle in ONE process,
 * so those wrappers accumulate: by the end of a full run several thousand live
 * components are still subscribed to the module-level reactive state this fork
 * is built on (`consoleState`, `journalState`, `notificationState`,
 * `presentationFlow`, `workspaceOutcomeState`, …). Every later spec that writes
 * to any of it re-renders all of them.
 *
 * That is not a slow test — it is a WRONG one. Measured before this hook:
 *
 *   console specs alone         2126 passing,   2 failing,  32s
 *   everything else alone       1977 passing,  17 failing,  23s
 *   both together               3712 passing, 432 failing,  6m
 *
 * ~410 failures and a 6× wall-clock blow-up that exist only when the groups
 * share a process — stale components throwing from their own re-render, inside
 * whatever test happened to be running. The one thing a unit suite must never
 * do is make a spec's verdict depend on which other specs ran first.
 *
 * ⚠️ CONSEQUENCE FOR SPEC AUTHORS: a wrapper does NOT survive into the next
 * `it()`. Mount in `beforeEach`, never in `before`.
 */
import {config, disableAutoUnmount, enableAutoUnmount} from '@vue/test-utils';
import {vaporInteropPlugin} from 'vue';
import {auditReactivity} from '@/client/components/presentation/reactivityWitness';
import {flowCoverage, installFlowCoverage} from '@/client/console/kernel/flowCoverage';
import {onSubmitTicket} from '@/client/console/transport/submitTicket';
import {createTicketLedger} from '../testing/submitTicketLedger';
import {resetPromptDrafts} from '@/client/console/promptDraft';

/**
 * Teardown failures collected during the run, so ONE of them cannot take the
 * suite down with it.
 *
 * `@vue/test-utils`' own cleanup unmounts the tracked wrappers in a plain loop
 * and clears its list only afterwards, so a component that throws while
 * unmounting (a real defect — see the known issue below) fails the root
 * `afterEach`, and mocha treats a failing root hook as FATAL: the run stops
 * where it stands. Measured: 853 of 4144 tests before everything else was
 * simply never attempted, reported as a pass-looking early exit.
 *
 * So each wrapper is unmounted on its own and a thrower is recorded instead of
 * propagating. This is isolation, NOT suppression: the failure is printed the
 * moment it happens, named with the test that produced it, and the run FAILS at
 * the end through the `after` hook below. Nothing green ever hides one.
 *
 * The one component that used to land here (`ModuleItemFilter.vue`, «Cannot read
 * properties of null (reading 'style')» out of Vue's `v-show` teardown) was a
 * REAL defect reachable through the product's own close path, and is fixed at
 * the source. This net stays because the next one is a matter of time.
 */
const teardownFailures: Array<string> = [];

/*
 * ── EVERY MOUNT CAN HOST A VAPOR COMPONENT ──────────────────────────────────
 *
 * The PRODUCT is one Vapor application — `createVaporApp(App)`, no virtual-DOM renderer and no interop plugin
 * (docs/claude/vapor/ROADMAP.md, V4). The UNIT SUITE is the one place where a virtual-DOM renderer still stands, and
 * only as scaffolding: `@vue/test-utils` mounts through `createApp`, its stubs and its hosts are virtual-DOM
 * components — and a Vapor component mounts NOTHING under a plain virtual-DOM renderer (it is an unknown kind of
 * component to it). So `vaporInteropPlugin` is installed here, once, for every `mount()` of the bundle. It is the
 * suite's own business: nothing in `src/client` may name it (the readiness ledger's `virtual-dom` row).
 *
 * And a spec never has to know that its OWN component was converted either: the `@vue/test-utils` and the `vue` of
 * this bundle are the suite's layer (`tests/client/testing/vaporTestUtils.ts` · `vueForTests.ts`, aliased by
 * `scripts/client-tests.mts`) — a Vapor root is mounted under a host and wrapped, the mount's stubs reach the children a
 * Vapor render creates, `findComponent` walks one tree over both runtimes.
 */
config.global.plugins = [...(config.global.plugins ?? []), vaporInteropPlugin];

/**
 * ⚠️ AND A THROWER MUST NOT BE RETRIED. `@vue/test-utils` clears its tracked list
 * only AFTER the loop, so a wrapper that throws stays in it and is unmounted
 * again by every later test — one offender then reports as thousands (measured:
 * 3264 «failures» from a single component). `disableAutoUnmount()` is the only
 * exported way to empty that list, so a failure resets tracking and re-arms it.
 * The `afterEach` below is registered ONCE; re-arming only re-captures `cleanUp`.
 */
let cleanUp: () => void = () => {};
const arm = () => enableAutoUnmount((fn) => {
  cleanUp = fn;
});
arm();

/** Just the slice of mocha's hook context this file reads. */
type HookContext = {currentTest?: {fullTitle(): string}};

afterEach(function(this: HookContext) {
  const title = this.currentTest?.fullTitle() ?? '(unknown test)';
  try {
    cleanUp();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    teardownFailures.push(`${title} — ${message}`);

    console.error(`\n  ⚠ auto-unmount FAILED after «${title}»: ${message}\n`);
    disableAutoUnmount();
    arm();
  }
});

/**
 * ── EVERY TEST IS A REACTIVITY SCAN ─────────────────────────────────────────
 *
 * A module predicate that a cache reads (every animation-hold supplier, the shell's admission terms — declared
 * through `reactivePredicate`, `src/client/components/presentation/reactivityWitness.ts`) must change ONLY through
 * reactive state, or every cache of it latches (the dead board of 2026-10-30: a placement grid that never lit). The
 * witness keeps a cache of its own per predicate; after every test it is compared with a fresh read, and a
 * difference — a predicate that moved without a reactive edge during THIS test — is recorded with the test's name
 * and fails the run at the end (a failing root hook would be fatal — see the teardown net above).
 */
const reactivityFailures: Array<string> = [];

afterEach(function(this: HookContext) {
  const latches = auditReactivity();
  if (latches.length > 0) {
    const title = this.currentTest?.fullTitle() ?? '(unknown test)';
    for (const latch of latches) {
      const line = `${title} — «${latch.label}» changed without a reactive edge (cached ${String(latch.cached)} → now ${String(latch.now)})`;
      reactivityFailures.push(line);
      console.error(`\n  ⚠ REACTIVITY LATCH after «${title}»: «${latch.label}» ${String(latch.cached)} → ${String(latch.now)}\n`);
    }
  }
});

/*
 * ── EVERY TEST ENDS THE SUBMITS IT ANNOUNCED ───────────────────────────────
 *
 * A submit ticket is on the wire until its promise ends, and what counts the submits on the wire is module state
 * (`pressState.submitInFlight()`, `pressUnwind`'s live submit): a ticket a test leaves open stays on the wire for every
 * later test of this bundle (2026-12-02: sixteen rows of `screenShadow.spec` read «held: submit»). The ledger
 * (`tests/client/testing/submitTicketLedger.ts` — the law, and what counts as «outside any test») names every ticket
 * still open at the end of a test, with the test or with where it was announced, and the run fails at the end (a
 * failing root hook would be fatal — see the teardown net above). It NAMES; it does not isolate: the module state isn't
 * reset from here, so a later row may still fail, and the first line of the failure is the one who left the ticket.
 */
const ticketLedger = createTicketLedger();
onSubmitTicket((ticket) => ticketLedger.announce(ticket));

beforeEach(function(this: HookContext) {
  ticketLedger.testBegins(this.currentTest?.fullTitle() ?? '(unknown test)');
});

afterEach(async function(this: HookContext) {
  const title = this.currentTest?.fullTitle() ?? '(unknown test)';
  for (const line of await ticketLedger.testEnds(title)) {
    console.error(`\n  ⚠ A SUBMIT LEFT ON THE WIRE: ${line}\n`);
  }
});

/*
 * ── A UNIT ROW IS A GAME, AND THE PROMPT DRAFTS DIE WITH IT (`src/client/console/promptDraft.ts`) ────────────────
 *
 * The store of what a player laid out on a set-aside question is reset when the game screen leaves (a declared session
 * state). A unit row never leaves a game screen: rows that mount the SAME numbered question (one seat, one `promptId`)
 * would carry one row's layout into the next — the thresholds' spec did, on the store's first run. Each row ends its
 * «game» here, the store with it. (This isolates one store whose life IS the game's; the module state at large is
 * still not reset from here — see above.)
 */
afterEach(() => {
  resetPromptDrafts();
});

/*
 * ── THE UNIT SUITE AS A CORPUS OF THE KERNEL's STATE SPACE (FREEZE ZERO, stage 4 — «walked or declared») ──────────
 *
 * Asked for by the runner (`TM_UNIT_COVERAGE=<dir>` → `scripts/client-tests.mts` lends `__TM_UNIT_COVERAGE__`): every
 * step of the kernel's trace marks its key for the whole run (`kernel/flowCoverage.ts` — the same keys a page marks
 * for the monkey and the e2e suite), and the set is filed once, at the end, as ONE pass
 * (`<dir>/cause-classes/unit-suite.json`) that `scripts/kernel-walked.mjs` unions with the others.
 *
 * WHY THE UNIT SUITE COUNTS, AND FOR WHAT. A flow that stands only on a FAILURE PATH — a teleport whose target is
 * absent after the flush, a release refused at a resolution's end, a net of an entry that never arrived — cannot be
 * produced in a healthy product by any walk: a spec has to INJECT the fault, and the unit harness is where a fault is
 * injected (the real component, the real runtime, the real kernel). The corpus says which of those the suite really
 * runs; what it walks leaves the ledger of the unwalked by evidence, as everything else does.
 */
const fileUnitCoverage = (globalThis as {__TM_UNIT_COVERAGE__?: (keys: ReadonlyArray<string>) => void}).__TM_UNIT_COVERAGE__;
if (fileUnitCoverage !== undefined) {
  installFlowCoverage();
  after(function() {
    fileUnitCoverage(flowCoverage());
  });
}

after(function() {
  const ticketsLeftOpen = ticketLedger.named();
  if (ticketsLeftOpen.length > 0) {
    throw new Error(
      `${ticketsLeftOpen.length} submit ticket(s) left on the wire — module state every later test reads as a submit in ` +
      'flight; end every ticket a test announces (settle its promise):\n  ' + ticketsLeftOpen.join('\n  '));
  }
  if (reactivityFailures.length > 0) {
    throw new Error(
      `${reactivityFailures.length} reactivity latch(es) — a predicate that caches read changed without a reactive ` +
      'edge (a plain let / array / Map term); make the term reactive at its source:\n  ' + reactivityFailures.join('\n  '));
  }
  if (teardownFailures.length > 0) {
    throw new Error(
      `${teardownFailures.length} component(s) threw while unmounting — a teardown ` +
      'defect, not a flake:\n  ' + teardownFailures.join('\n  '));
  }
});
