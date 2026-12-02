import {expect} from 'chai';
import {ownServerVerdict, ServerBindFailed, waitForOwnServer} from './workerServerReady';

/*
 * A WORKER TESTS ITS OWN SERVER, NEVER A NEIGHBOUR'S (2026-12-02, the Steam Machine: two runs at once). The fixture asks the OS for a
 * free port, closes the probe, and spawns its server on it; between the two, another run's server took the same port. Ours could
 * not listen (EADDRINUSE), its `uncaughtException` handler swallowed that, the process lived on, and the readiness poll got an HTTP
 * answer from the OTHER run's server: worker 3 tested a foreign build for eight minutes, then met «cannot connect».
 */
const THE_FIELD = [
  '[e2e worker 3] build a0a3e143c9 · port 36259',
  '[2026-12-02 13:20:18 GMT+0200] Starting server on port 36259',
  '[2026-12-02 13:20:18 GMT+0200] Preloaded 0 IDs.',
  '[2026-12-02 13:20:18 GMT+0200] UNCAUGHT EXCEPTION Error: listen EADDRINUSE: address already in use :::36259',
].join('\n');
const HEALTHY = '[2026-12-02 13:40:33 GMT+0200] Preloaded 0 IDs.\n[2026-12-02 13:40:33 GMT+0200] Server is ready.';

describe('a worker tests its own server, never a neighbour\'s', () => {
  it('its own log says it: ready, failed to listen, or not yet', () => {
    expect(ownServerVerdict(HEALTHY)).to.equal('ready');
    expect(ownServerVerdict(THE_FIELD), 'the field: a bind failure the handler swallowed').to.equal('failed');
    expect(ownServerVerdict('[...] Starting server on port 8100'), 'still starting').to.equal('pending');
  });

  it('an answer on the port from ANOTHER server is no readiness: the bind failure is thrown, for a retry on a fresh port', async () => {
    let clock = 0;
    let failed: unknown;
    try {
      await waitForOwnServer({
        answers: () => Promise.resolve(true), // the neighbour's server answers on that port
        exited: () => null, // ours lives on, listening nowhere
        logSince: () => THE_FIELD,
        timeoutMs: 5_000, describe: 'port 36259', sleep: (ms) => Promise.resolve(void (clock += ms)), now: () => clock,
      });
    } catch (error) {
      failed = error;
    }
    expect(failed, 'it never takes the foreign answer for its own').to.be.instanceOf(ServerBindFailed);
  });

  it('its own server answering after its own «ready» is ready; an answer before it is not yet', async () => {
    let clock = 0;
    let log = '[...] Starting server on port 8100';
    let looks = 0;
    await waitForOwnServer({
      answers: () => Promise.resolve(true),
      exited: () => null,
      logSince: () => {
        looks++;
        if (looks === 3) {
          log += '\n[...] Server is ready.';
        }
        return log;
      },
      timeoutMs: 5_000, describe: 'port 8100', sleep: (ms) => Promise.resolve(void (clock += ms)), now: () => clock,
    });
    expect(looks, 'it waited for its own word, not for the first answer').to.equal(3);
  });
});
