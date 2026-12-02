import {expect} from 'chai';
import {createTicketLedger} from './submitTicketLedger';

/** A ticket as the transport announces it, and how it ends. */
function ticket(id: string): {accepted: true, id: string, settled: Promise<unknown>, end(): void} {
  let end: () => void = () => {};
  const settled = new Promise<unknown>((resolve) => {
    end = () => resolve({id, status: 'applied'});
  });
  return {accepted: true, id, settled, end: () => end()};
}

describe('the submits a test left on the wire (the in-bundle setup\'s class guard)', () => {
  it('a ticket a test announces and never ends is named with that test, once', async () => {
    const ledger = createTicketLedger();
    ledger.testBegins('A');
    ledger.announce(ticket('submit#1'));
    expect(await ledger.testEnds('A')).to.deep.equal(['A — the submit «submit#1» was announced and never ended']);
    ledger.testBegins('B');
    expect(await ledger.testEnds('B'), 'named once').to.deep.equal([]);
  });

  it('a ticket ended by the test — in its last line too — is not named', async () => {
    const ledger = createTicketLedger();
    ledger.testBegins('A');
    const early = ticket('submit#1');
    ledger.announce(early);
    early.end();
    const last = ticket('submit#2');
    ledger.announce(last);
    last.end(); // its settle's `then` has not run yet: the end of the test waits for it
    expect(await ledger.testEnds('A')).to.deep.equal([]);
  });

  it('a ticket announced OUTSIDE any test (a `before`, between tests) is named at the end of the test it stood through', async () => {
    const ledger = createTicketLedger();
    ledger.announce(ticket('at-load'));
    ledger.testBegins('A');
    expect(await ledger.testEnds('A')).to.deep.equal(
      ['the submit «at-load» was announced outside any test, before the first test and never ended — it was on the wire during «A»']);
    ledger.announce(ticket('in-a-before'));
    ledger.testBegins('B');
    expect(await ledger.testEnds('B')).to.deep.equal(
      ['the submit «in-a-before» was announced outside any test, after «A» and never ended — it was on the wire during «B»']);
  });

  it('a press the funnel never took announces nothing to name', async () => {
    const ledger = createTicketLedger();
    ledger.testBegins('A');
    ledger.announce({accepted: false, id: '', settled: new Promise(() => {})});
    expect(await ledger.testEnds('A')).to.deep.equal([]);
  });

  it('every line named stays in the ledger for the run\'s end', async () => {
    const ledger = createTicketLedger();
    ledger.testBegins('A');
    ledger.announce(ticket('submit#1'));
    await ledger.testEnds('A');
    ledger.testBegins('B');
    ledger.announce(ticket('submit#2'));
    await ledger.testEnds('B');
    expect(ledger.named()).to.have.length(2);
  });
});
