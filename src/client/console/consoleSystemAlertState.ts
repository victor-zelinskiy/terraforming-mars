/*
 * Console-native SYSTEM ALERT state.
 *
 * The desktop `App.showAlert()` opens a native <dialog> with an OK button —
 * a mouse-only surface the pad cannot reach, so in console mode a server
 * error ("Unable to reach the server…") froze the shell: the message was
 * visible but its dismiss button was unclickable (see the field report).
 *
 * When console mode is enabled, `App.showAlert()` routes here instead. The
 * ConsoleSystemAlert overlay renders it as an honest ABNORMAL-situation
 * panel (red accent, error kicker) that the pad dismisses with A/B — the
 * same "own the pad, dismiss to continue" contract as the other console
 * foreground surfaces.
 *
 * Alerts QUEUE (an outage can fire several in a row): a new alert while one
 * is showing is appended, and each dismiss runs that alert's callback before
 * advancing — so a callback like WaitingFor's `waitForUpdate` is never lost.
 *
 * …and whoever showed it may take it DOWN again when what it said is over (the server answers — `transport/newsOutage.ts`): no callback, no
 * press asked. The player's A may be on its way to it at that very moment, and is nobody else's (`consoleAlertSettling`).
 */

import {reactive, toRaw} from 'vue';
import {flowClock} from '@/client/console/kernel/flowClock';
import {noteInputAbsorbed, registerInputAbsorber} from '@/client/console/inputAbsorb';
import {pageErrorLine, reportDiagnosticError} from '@/client/diagnostics/diagnosticsCapture';

export type ConsoleSystemAlert = {
  title: string;
  message: string;
  cb: () => void;
};

export const consoleSystemAlertState = reactive({
  /** The alert currently shown, or undefined when the queue is empty. */
  current: undefined as ConsoleSystemAlert | undefined,
  /** Alerts waiting behind `current` (FIFO). */
  queue: [] as Array<ConsoleSystemAlert>,
  /** When the last one went by itself (the kernel's clock). */
  withdrawnAt: Number.NEGATIVE_INFINITY,
});

/** A press meant for an alert that went by itself is swallowed for this long. */
export const ALERT_WITHDRAWN_SETTLE_MS = 400;
const ALERT_WITHDRAWN_GATE = 'alert-withdrawn';

export function consoleAlertSettling(): boolean {
  return flowClock().now() - consoleSystemAlertState.withdrawnAt < ALERT_WITHDRAWN_SETTLE_MS;
}

registerInputAbsorber(ALERT_WITHDRAWN_GATE, consoleAlertSettling, {
  moves: {by: 'pause', why: 'the alert went by itself, and the press that was to dismiss it is on its way', maxMs: ALERT_WITHDRAWN_SETTLE_MS}, scope: 'verbs', global: true,
});

/** The router's A or B: was it on its way to an alert that has just gone by itself? Then it is taken, and does nothing. */
export function swallowPressOfWithdrawnAlert(): boolean {
  if (!consoleAlertSettling()) {
    return false;
  }
  noteInputAbsorbed(ALERT_WITHDRAWN_GATE);
  return true;
}

/** True while a console-native alert owns the foreground. */
export function isConsoleAlertActive(): boolean {
  return consoleSystemAlertState.current !== undefined;
}

/**
 * Enqueue a console-native alert. Called from `App.showAlert()` when console
 * mode is on. If nothing is showing, it becomes `current` immediately. Returns the way to take it down.
 */
export function showConsoleAlert(title: string, message: string, cb: () => void = () => {}): () => void {
  const alert: ConsoleSystemAlert = {title, message, cb};
  if (consoleSystemAlertState.current === undefined) {
    consoleSystemAlertState.current = alert;
  } else {
    consoleSystemAlertState.queue.push(alert);
  }
  return () => {
    if (toRaw(consoleSystemAlertState.current) === alert) {
      consoleSystemAlertState.current = consoleSystemAlertState.queue.shift();
      consoleSystemAlertState.withdrawnAt = flowClock().now();
      return;
    }
    const at = consoleSystemAlertState.queue.findIndex((one) => toRaw(one) === alert);
    if (at >= 0) {
      consoleSystemAlertState.queue.splice(at, 1);
    }
  };
}

/**
 * Acknowledge the current alert (A/B). Runs its callback, then advances to
 * the next queued alert (if any).
 */
export function dismissConsoleAlert(): void {
  const alert = consoleSystemAlertState.current;
  if (alert === undefined) {
    return;
  }
  consoleSystemAlertState.current = consoleSystemAlertState.queue.shift();
  try {
    alert.cb();
  } catch (err) {
    // A faulty callback must never wedge the alert queue — and what it threw is an error, by the one door.
    reportDiagnosticError(pageErrorLine('caught by a system alert\'s callback', err), err);
  }
}
