/**
 * THE SUBMITS A TEST LEFT ON THE WIRE — the in-bundle setup's class guard (`tests/client/components/bundleSetup.ts`).
 *
 * A submit ticket (`transport/submitTicket.ts`) is on the wire until its `settled` promise ends, and what counts the
 * submits on the wire is module state: `pressState.submitInFlight()` (the leak detector holds every question by it),
 * `pressUnwind`'s live submit (it owns the next arm). The client suite is ONE bundle, so a ticket announced and never
 * ended stays on the wire for EVERY later test (2026-12-02: three specs left their tickets open, and sixteen rows of
 * `screenShadow.spec` saw «held: submit» where each expected its own reason).
 *
 * The ledger keeps every accepted ticket with WHERE it was announced: inside a test (its title; a spec's `beforeEach`
 * counts, it runs after the root one), or outside any test (a module's load, a `before`, between two tests, named by
 * the tests around it: one bundle has no file names). At a test's end, after `SETTLE_MICROTASKS` microtasks:
 *  · a ticket announced in THAT test and still open is named with it;
 *  · a ticket announced OUTSIDE any test and still open is named too, with where it came from: it was on the wire
 *    during this test.
 * Each ticket is named once. A ticket that can end only on a timer (a faked clock) is not waited for: a test ends what
 * it announced before it ends, as the transport does (`settled` resolves on every road). A spec's own `afterEach` runs
 * before the root one, so it may end its tickets there; an `after` is too late.
 */

/** How long the end of a test waits for a ticket ended in its last line: a settle's `then` runs on these microtasks. */
export const SETTLE_MICROTASKS = 8;

type Ticket = {accepted: boolean, id: string, settled: Promise<unknown>};
type Open = {id: string, where: {test: string} | {outside: string}};

export type TicketLedger = {
  /** Every announced ticket (wired to `onSubmitTicket`). */
  announce(ticket: Ticket): void,
  /** A test begins (the root `beforeEach`). */
  testBegins(title: string): void,
  /** A test has ended (the root `afterEach`): the tickets named now. */
  testEnds(title: string): Promise<Array<string>>,
  /** Every line named so far. */
  named(): ReadonlyArray<string>,
};

export function createTicketLedger(): TicketLedger {
  const open = new Map<number, Open>();
  const lines: Array<string> = [];
  let serial = 0;
  let running: string | undefined;
  let lastEnded: string | undefined;
  let outside = 'outside any test, before the first test';
  return {
    announce(ticket) {
      if (!ticket.accepted) {
        return;
      }
      const token = ++serial;
      open.set(token, {id: ticket.id, where: running !== undefined ? {test: running} : {outside}});
      const ended = (): void => {
        open.delete(token);
      };
      void ticket.settled.then(ended, ended);
    },
    testBegins(title) {
      running = title;
    },
    async testEnds(title) {
      for (let i = 0; i < SETTLE_MICROTASKS; i++) {
        await Promise.resolve();
      }
      const now: Array<string> = [];
      for (const [token, ticket] of open) {
        if ('test' in ticket.where && ticket.where.test !== title) {
          continue; // another test's — named at that test's end
        }
        open.delete(token);
        now.push('test' in ticket.where ?
          `${title} — the submit «${ticket.id}» was announced and never ended` :
          `the submit «${ticket.id}» was announced ${ticket.where.outside} and never ended — it was on the wire during «${title}»`);
      }
      running = undefined;
      lastEnded = title;
      outside = `outside any test, after «${lastEnded}»`;
      lines.push(...now);
      return now;
    },
    named() {
      return lines;
    },
  };
}
