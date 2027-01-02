/*
 * THE PAGE SIDE OF THE BOTTLE (FREEZE ZERO · B3, the spike) — the one module that imports the APPLICATION.
 *
 * `consoleBottle.ts` evaluates this module ANEW for every bottle (it drops the bundle's module cache for `src/**` and
 * the stateful libraries first — that file's § a pristine page), so every `import` below is a fresh instance: the
 * client's module state — the workspace stack, the hold registry, the transport, the kernel's tree, GSAP's ticker — is
 * exactly a freshly loaded page's. Nothing outside this file may import a module of `src/client` at run time.
 */
import {createVaporApp, nextTick} from 'vue';
import {gsap} from 'gsap';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {whenPainted} from '@/client/console/session/sessionWaits';
import App from '@/client/components/App.vue';
import {installVueErrorReport} from '@/client/console/vueErrorReport';
import {__setSessionRebuildNavigateForTesting} from '@/client/console/session/sessionRebuild';
import {listenForPageErrors, __installDiagnosticsJournalForTesting, __resetDiagnosticsCaptureForTesting} from '@/client/diagnostics/diagnosticsCapture';
import {DiagJournal} from '@/common/diagnostics/journal';
import type {DiagEntry} from '@/common/diagnostics/DiagnosticModel';
import {workspaceStackState} from '@/client/console/consoleWorkspaceStack';
import {consoleReadinessSnapshot, ConsoleReadinessSnapshot} from '@/client/console/e2eReadiness';
import {dumpFlowTree, waitTable} from '@/client/console/kernel/flowScope';
import {setFlowClock, wakefulClock} from '@/client/console/kernel/flowClock';
import {flowTraceStats} from '@/client/console/kernel/flowTrace';
import {transportState} from '@/client/console/transport/gameTransport';
import {inputEchoSnapshot, InputEchoSnapshot} from '@/client/console/inputEcho';
import {livenessStateSnapshot} from '@/client/console/consoleLiveness';
import {reactivityWitnessStats} from '@/client/components/presentation/reactivityWitness';
import type {PlayerViewModel} from '@/common/models/PlayerModel';
import type {BottleClock} from './bottleTime';
import {resetVaporTree} from '../testing/vaporTree';
import * as vue from 'vue';
import * as realtimeService from '@/client/components/realtime/realtimeService';
import * as consoleTradeFleet from '@/client/console/colonyFleet/consoleTradeFleet';
import * as deferredViewRefresh from '@/client/components/deferredViewRefresh';
import * as consoleWorkspaceStack from '@/client/console/consoleWorkspaceStack';
import * as consoleStartState from '@/client/console/consoleStartState';
import * as consoleWorkspaceOutcome from '@/client/console/consoleWorkspaceOutcome';
import * as consoleDraftFlow from '@/client/console/draft/consoleDraftFlow';
import * as animationHold from '@/client/components/presentation/animationHold';
import * as consoleParliamentFlow from '@/client/console/parliament/consoleParliamentFlow';
import * as parliamentWorldBeat from '@/client/console/parliament/parliamentWorldBeat';
import * as frameOwnedRecords from '@/client/console/frameOwnedRecords';
import * as consoleHydroFlow from '@/client/console/hydroFlow/consoleHydroFlow';
import * as consoleHydroMarker from '@/client/console/hydroMarker/consoleHydroMarker';
import * as storyBook from '@/client/console/story/storyBook';
import * as storyWitness from '@/client/console/story/storyWitness';
import * as consoleLiveness from '@/client/console/consoleLiveness';
import * as setAside from '@/client/console/setAside';
import * as consoleMandatoryGate from '@/client/console/consoleMandatoryGate';
import * as shellFlowState from '@/client/console/shell/shellFlowState';
import * as presentationFlow from '@/client/components/presentation/presentationFlow';
import * as consoleDeckPick from '@/client/console/deckPick/consoleDeckPick';
import * as loadingScreenState from '@/client/console/loadingScreenState';
import * as handRevealState from '@/client/console/handDock/handRevealState';
import * as colonyBonusPayout from '@/client/console/colonyLedger/colonyBonusPayout';
import * as placementFlow from '@/client/console/tilePlacement/placementFlow';
import * as promptReceive from '@/client/console/cardReceive/promptReceive';
import * as pressUnwind from '@/client/console/transport/pressUnwind';
import * as gameTransport from '@/client/console/transport/gameTransport';
import * as consoleCardDiscard from '@/client/console/cardDiscard/consoleCardDiscard';
import * as boardBeatPark from '@/client/console/boardBeatPark';
import * as scaleSwingDirector from '@/client/console/scaleSwing/scaleSwingDirector';
import * as consoleColonyTrade from '@/client/console/colonyTrade/consoleColonyTrade';
import * as consolePlayedHero from '@/client/console/played/consolePlayedHero';
import * as inputAbsorb from '@/client/console/inputAbsorb';
import * as consoleActionCommit from '@/client/console/consoleActionCommit';
import * as stagedPlay from '@/client/console/stagedPlay';
import * as flowScope from '@/client/console/kernel/flowScope';
import * as parliamentDisplayHolds from '@/client/console/parliament/parliamentDisplayHolds';
import * as vpShareLedger from '@/client/console/scoreCell/vpShareLedger';
import * as consoleRemotePlacement from '@/client/console/tilePlacement/consoleRemotePlacement';
import * as parliamentRewardBeat from '@/client/console/parliament/parliamentRewardBeat';
import * as allianceImpulse from '@/client/console/parliament/allianceImpulse';
import * as cardReactionStage from '@/client/console/cardReaction/cardReactionStage';
import * as sittingWalkOwed from '@/client/console/parliament/sittingWalkOwed';
import * as consoleLeakDetector from '@/client/console/consoleLeakDetector';
import * as consoleResourceTransfer from '@/client/console/resourceTransfer/consoleResourceTransfer';
import * as previewFetch from '@/client/utils/previewFetch';
import * as rulingChangeDraw from '@/client/console/parliament/rulingChangeDraw';
import * as cityDataPayoutBeat from '@/client/console/tilePlacement/cityDataPayoutBeat';

/**
 * The PAGE's own instances of the modules a replay reaches into (`classReplays.bottle.ts`). A bottle's page is a
 * fresh evaluation of its own bundle (`consoleBottle.ts` § a pristine page), so what a spec imports itself is the
 * SUITE's instance — never the one the page runs on. A replay that needs one more module names it here.
 * (`consoleLiveness` — the arbiter's ladder, its rungs run by name; `setAside` — the question's record;
 * `consoleMandatoryGate` — the plate's acknowledgement, as a door that took it writes it; `shellFlowState` — the
 * entries owed to the screen hand-over; `presentationFlow` — what claims the foreground; `consoleDeckPick` — a pick's
 * own beats; `loadingScreenState` — the curtain, raised with no navigation behind it; `handRevealState` — where the
 * hand's flight stands; `colonyBonusPayout` — the payout an accepted press
 * began; `placementFlow` — the cell a press has locked; `promptReceive` — a pick's answer sealed; `pressUnwind` — the
 * one busy check; `gameTransport` — an answer's presentation, lent a scene that never ends; `consoleCardDiscard` — the
 * card a discard's scene is armed with; `parliamentDisplayHolds` / `allianceImpulse` — the chamber's rest and the alliance it
 * owes, read by `replayRulerFlipOwed`; `cardReactionStage` / `sittingWalkOwed` — the chain's phase and the sitting's walk, read
 * by `replaySittingWalkOwed`; `consoleLeakDetector` — the detector's own tick, set at a phase of its own by
 * `replayDoorOnTheArbiterTick`; `parliamentRewardBeat` — the steps of the Career whose bonus the rail still holds back,
 * read by `replayWalkSetDownPaysItsSteps`.)
 */
export const PAGE_MODULES = {
  consolePlayedHero,
  vue, realtimeService, consoleTradeFleet, deferredViewRefresh, consoleWorkspaceStack, consoleStartState, consoleWorkspaceOutcome, consoleDraftFlow,
  animationHold, consoleParliamentFlow, parliamentWorldBeat, frameOwnedRecords, consoleHydroFlow, consoleHydroMarker, storyBook, storyWitness, consoleLiveness, setAside,
  consoleMandatoryGate, shellFlowState, presentationFlow, consoleDeckPick, loadingScreenState, handRevealState,
  colonyBonusPayout, placementFlow, promptReceive, pressUnwind, gameTransport, boardBeatPark, scaleSwingDirector, consoleCardDiscard, inputAbsorb, consoleActionCommit, stagedPlay, flowScope,
  parliamentDisplayHolds, allianceImpulse, cardReactionStage, sittingWalkOwed, consoleLeakDetector, consoleResourceTransfer, cityDataPayoutBeat, previewFetch, rulingChangeDraw,
  parliamentRewardBeat, consoleColonyTrade, vpShareLedger, consoleRemotePlacement,
};

export type PageBeat = {accepting: boolean, inFlight: ReadonlyArray<string>, frames: ReadonlyArray<string>, section: string, quietS: number, graph?: string};

export type BottlePageHandle = {
  screen(): string,
  view(): PlayerViewModel | undefined,
  frames(): Array<string>,
  journal(): ReadonlyArray<DiagEntry>,
  ready(): ConsoleReadinessSnapshot,
  tree(): Array<string>,
  waits(): number,
  stranded(): string | undefined,
  requestInProgress(): boolean,
  progressAt(): number,
  echo(): InputEchoSnapshot,
  /** The supervisor's last heartbeat (what the arbiter saw at its last tick). */
  beat(): PageBeat | undefined,
  /** Counters of the kernel's trace and the reactivity witness — a determinism fact. */
  counters(): Record<string, number>,
  /**
   * How many times THE LAST LINE asked for this page to be replaced (`session/sessionRebuild.ts`). A bottle's page
   * cannot navigate — the ask is counted, and the bottle's own `reload()` is what serves it.
   */
  rebuildsAsked(): number,
  /** How many times the page asked to NAVIGATE to another document (jsdom cannot; the ask is counted). */
  navigationsAsked(): number,
  /** THE PAGE's STORY BOOK, read (`storyBook.ts` `storyBookSnapshot` — the tally of its session, what stands open, its world). */
  stories(): storyBook.StoryBookSnapshot,
  /**
   * WHO KEEPS A CLOCK — one wait on each source of time the client has, started NOW; the returned reader says when
   * (in ms of the bottle's clock after the start) each of them came, `-1` while it has not.
   */
  timeProbe(): () => {gsapTween1000: number, gsapDelayedCall500: number, kernelAfter700: number, painted2: number, tweenValue: number, gsapTickerMs: number},
  /** The first frame: the route resolved, the view fetched and applied. */
  settle(): Promise<void>,
  close(): Promise<void>,
};

type RootPort = {screen: string, playerView: PlayerViewModel | undefined};
type FieldRecord = {heartbeats: Array<PageBeat>};

/** `onNavigation` is called INSIDE the page's own ask to navigate, so the bottle can read what the game was then. */
export function openPage(clock: BottleClock, lines: Array<string>, echo: boolean, onNavigation: () => void): BottlePageHandle {
  const previousClock = setFlowClock(wakefulClock(clock));
  // THE PAGE HAS NO LAYOUT, AND ITS HARNESS SAYS SO (stage 8 — the story book's world, `storyBook.ts` `setStoryWorld`):
  // jsdom lays nothing out (every rect 0×0, no animation clock; a `synthetic` rect is made up, never measured), so a
  // story of a class that needs layout to be told, ended for a reason such a page produces by itself, is booked BLIND —
  // a number the report prints, never «told» and never «untold». Said before the application mounts: a story its boot
  // tells is a story of this world too. (Never sniffed from the page — a synthetic rect would pass any sniff.)
  storyBook.setStoryWorld({layout: false});

  // ── the page's journal: the product's record path over a journal of this bottle ──
  __resetDiagnosticsCaptureForTesting();
  const journal = new DiagJournal({runtime: 'page', session: 'bottle', build: 'bottle'});
  const record = __installDiagnosticsJournalForTesting(journal);
  listenForPageErrors(); // (what the page's tasks and promises throw is a record of this journal, as in a browser)
  const realWarn = console.warn;
  const realError = console.error;
  let navigationsAsked = 0;
  const tap = (level: 'warn' | 'error', real: (...args: Array<unknown>) => void) => (...args: Array<unknown>): void => {
    const text = args.map((arg) => (arg instanceof Error ? arg.stack ?? arg.message : typeof arg === 'string' ? arg : safeJson(arg))).join(' ');
    // THE PAGE ASKED TO LEAVE (a game-boundary navigation — the finale's way out, a rematch): jsdom cannot navigate and
    // says so as an error of its own. It is the bottle's fact (`navigationsAsked`), never a record of the game's journal
    // (the monkey's first full pass filed it as `error/console` on `marsbot-random-set-ares-finale`).
    if (/Not implemented: navigation/.test(text)) {
      navigationsAsked++;
      lines.push(`bottle: the page asked to navigate (${navigationsAsked})`);
      onNavigation();
      return;
    }
    lines.push(`${level}: ${text}`);
    if (echo) {
      real.call(console, ...args);
    }
    try {
      record(level, args);
    } catch {
      // never into the console being recorded
    }
  };
  console.warn = tap('warn', realWarn);
  console.error = tap('error', realError);

  // ── the application, as `main.ts` builds it ──
  // THE BOTTLE HAS NO STYLE SHEET, and one rule of the console's is read back by a judge of its own: a reactor's WARM face stands in the
  // page before its rise, made ready and never painted (`console_card_reaction.less`). Over invented boxes it read as a card in plain view
  // (`reaction-identity/foreign-face/warm-painted` — the census of the restarts, question 153, and two storms before it).
  const sheet = document.createElement('style');
  sheet.textContent = '.con-reaction__face--warm { visibility: hidden; opacity: 0; }';
  document.head.appendChild(sheet);
  const host = document.createElement('div');
  host.id = 'app';
  document.body.appendChild(host);
  const app = createVaporApp(App as unknown as Parameters<typeof createVaporApp>[0]);
  installVueErrorReport(app as unknown as Parameters<typeof installVueErrorReport>[0]);
  // A handler that THROWS loses the error it was given (Vue then only warns «Unhandled error during execution of app
  // errorHandler»): the bottle keeps both — the original and what the handler threw — as a line of its own.
  const reportVueError = app.config.errorHandler;
  app.config.errorHandler = (err, instance, info) => {
    try {
      reportVueError?.(err, instance, info);
    } catch (inner) {
      console.error(`[bottle] the app's errorHandler threw (${inner instanceof Error ? inner.message : String(inner)}) while reporting «${info}»:`, err);
    }
  };
  let rebuildsAsked = 0;
  const restoreRebuild = __setSessionRebuildNavigateForTesting(() => {
    rebuildsAsked++;
  });
  const root = app.mount(host) as unknown as RootPort;

  return {
    screen: () => root.screen,
    view: () => root.playerView,
    frames: () => workspaceStackState.frames.map((f) => `${f.kind}:${f.phase}`),
    journal: () => journal.entries(),
    ready: () => consoleReadinessSnapshot(),
    tree: () => dumpFlowTree(clock.now()),
    waits: () => waitTable().length,
    stranded: () => consoleLeakDetector.leakDetectorState.stranded?.inputType,
    requestInProgress: () => transportState.requestInProgress,
    progressAt: () => livenessStateSnapshot().progressAt,
    echo: () => inputEchoSnapshot(),
    beat: () => (window as unknown as {__conFieldRecorder?: () => FieldRecord}).__conFieldRecorder?.().heartbeats.at(-1),
    counters: () => ({...flowTraceStats, reactivityLatches: reactivityWitnessStats.latches}),
    rebuildsAsked: () => rebuildsAsked,
    navigationsAsked: () => navigationsAsked,
    stories: () => storyBook.storyBookSnapshot(),
    timeProbe: () => {
      const started = clock.now();
      const tickerAt = gsap.ticker.time;
      const came = {gsapTween1000: -1, gsapDelayedCall500: -1, kernelAfter700: -1, painted2: -1};
      const subject = {x: 0};
      gsap.to(subject, {x: 100, duration: 1, ease: 'none', onComplete: () => {
        came.gsapTween1000 = clock.now() - started;
      }});
      gsap.delayedCall(0.5, () => {
        came.gsapDelayedCall500 = clock.now() - started;
      });
      consoleSessionScope().after(700, 'the bottle\'s time probe', () => {
        came.kernelAfter700 = clock.now() - started;
      });
      void whenPainted(2, 400).then(() => {
        came.painted2 = clock.now() - started;
      });
      return () => ({...came, tweenValue: subject.x, gsapTickerMs: Math.round((gsap.ticker.time - tickerAt) * 1000)});
    },
    settle: async () => {
      await nextTick();
      await clock.advance(0);
    },
    close: async () => {
      try {
        app.unmount();
      } catch (error) {
        lines.push(`error: [bottle] unmount threw ${error instanceof Error ? error.stack : String(error)}`);
      }
      await clock.drain();
      host.remove();
      sheet.remove();
      // THE SUITE'S OWN REGISTRY LETS THE PAGE GO. The unit bundle's `vue` remembers every component a Vapor render
      // created (`tests/client/testing/vaporTree.ts` — what `findComponent` reads) and forgets them after each TEST.
      // A bottle is a whole application: a test that stands several (a reload, a shrink's sixty replays) kept every
      // one of them alive until its end — 22 – 84 MB a page, measured; the shrink of a real walk died at 4 GB.
      resetVaporTree();
      restoreRebuild();
      console.warn = realWarn;
      console.error = realError;
      __resetDiagnosticsCaptureForTesting();
      setFlowClock(previousClock);
    },
  };
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
