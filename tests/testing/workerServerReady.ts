/*
 * A WORKER'S OWN SERVER IS READY — the e2e fixture's readiness (`tests/e2e/consoleTest.ts`), pure, so a unit spec holds it.
 *
 * A WORKER TESTS ITS OWN SERVER, NEVER A NEIGHBOUR'S (2026-12-02, the Steam Machine, two runs at once). The fixture asks the OS for a
 * free port, closes the probe, and spawns its server on it; between the two, another run's server took that port. Ours could not
 * listen (EADDRINUSE), the server's `uncaughtException` handler swallowed it and the process lived on, and the readiness poll — any
 * HTTP answer on the port — took the OTHER run's server for its own: a worker tested a foreign build, then met «cannot connect».
 * So readiness is the server's OWN word in its OWN log («Server is ready.», written since its spawn) AND an answer on the port; a
 * bind failure in that log is thrown as `ServerBindFailed`, for a retry on a fresh port.
 */

/** What a worker server's OWN log (written since its spawn) says of its start. */
export function ownServerVerdict(logSince: string): 'ready' | 'failed' | 'pending' {
  if (/EADDRINUSE|\blisten E[A-Z]+\b|Cannot start server/.test(logSince)) {
    return 'failed';
  }
  return /Server is ready\./.test(logSince) ? 'ready' : 'pending';
}

/** The worker's own server could not listen: the port is somebody else's. */
export class ServerBindFailed extends Error {}

export type OwnServerWait = {
  /** Something answers HTTP on the port. */
  answers: () => Promise<boolean>,
  /** The child's exit code, `null` while it runs. */
  exited: () => number | null,
  /** The child's own log, from its spawn on. */
  logSince: () => string,
  timeoutMs: number,
  /** Words for an error: the URL and the log file. */
  describe: string,
  sleep?: (ms: number) => Promise<void>,
  now?: () => number,
};

/** Resolves when the worker's OWN server said it is ready and answers; throws when it exited, failed to listen, or never came. */
export async function waitForOwnServer(w: OwnServerWait): Promise<void> {
  const now = w.now ?? Date.now;
  const sleep = w.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = now() + w.timeoutMs;
  while (now() < deadline) {
    const code = w.exited();
    if (code !== null) {
      throw new Error(`worker server exited with ${code} before answering — ${w.describe}`);
    }
    const verdict = ownServerVerdict(w.logSince());
    if (verdict === 'failed') {
      throw new ServerBindFailed(`worker server could not listen (its own log says so) — ${w.describe}`);
    }
    if (verdict === 'ready' && await w.answers()) {
      return;
    }
    await sleep(250);
  }
  throw new Error(`worker server never said it was ready and answered in ${w.timeoutMs} ms — ${w.describe}`);
}
