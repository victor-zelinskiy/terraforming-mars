import {expect} from 'chai';
import {HIDDEN_SOURCE_CLASS, leavesWithThePress, sourcesOfThePress} from '@/client/console/cardFlight/hiddenSources';
import {applyDiscardExit, clearDiscardExit, DISCARD_EXIT_ATTR} from '@/client/console/cardDeal/cardExitDirector';
import {pressesCanBeMade, unwindUnlandedPress} from '@/client/console/transport/pressUnwind';
import {announceSubmitTicket, SubmitSettle} from '@/client/console/transport/submitTicket';

/*
 * WHOSE CARDS COME BACK (`cardFlight/hiddenSources.ts`; the scenes themselves — `replayUnlandedPickGivesTheCardBack.bottle`). The cards an
 * answer hides, and the ones it throws away, are that answer's: refused, they are the question's again; landed, nobody touches them; and one
 * press's refusal never undoes another's.
 */
describe('a card hidden for a press that did not land is given back', () => {
  let free = true;
  let serial = 0;
  const card = (): HTMLElement => document.createElement('div');
  const hidden = (el: HTMLElement): boolean => el.classList.contains(HIDDEN_SOURCE_CLASS);
  /** A press the transport took, and how it ends. */
  function press(): {ends: (status: SubmitSettle['status']) => Promise<void>} {
    const id = `submit#hidden-${++serial}`;
    let settle: (result: SubmitSettle) => void = () => {};
    announceSubmitTicket({accepted: true, id, settled: new Promise<SubmitSettle>((resolve) => {
      settle = resolve;
    })});
    free = false;
    return {ends: async (status) => {
      if (status === 'refused' || status === 'failed') {
        unwindUnlandedPress({submit: id, answered: false});
      }
      settle({id, status});
      free = true;
      for (let i = 0; i < 5; i++) {
        await Promise.resolve();
      }
    }};
  }
  beforeEach(() => {
    free = true;
    pressesCanBeMade(() => free);
  });
  afterEach(() => {
    pressesCanBeMade(undefined);
  });

  it('refused or lost, they come back at once; landed, they stay the answer\'s', async () => {
    for (const status of ['refused', 'failed', 'applied'] as const) {
      const el = card();
      sourcesOfThePress().hide([el]);
      const sent = press();
      expect(hidden(el), 'its copy stands over it').to.equal(true);
      await sent.ends(status);
      expect(hidden(el), status).to.equal(status === 'applied');
    }
  });

  it('hidden three frames AFTER the press was sent, it is still that press\'s — and one already refused hides nothing', async () => {
    const late = card();
    const ticket = sourcesOfThePress();
    const sent = press();
    ticket.hide([late]);
    await sent.ends('refused');
    expect(hidden(late), 'given back').to.equal(false);
    const tooLate = card();
    ticket.hide([tooLate]);
    expect(hidden(tooLate), 'its press is gone: nothing would give it back').to.equal(false);
  });

  it('an exit takes the ticket as it lifts and its host as it sends: one press, one ticket', async () => {
    const [lifted, sentWith] = [card(), card()];
    sourcesOfThePress().hide([lifted]);
    sourcesOfThePress().hide([sentWith]);
    await press().ends('failed');
    expect([hidden(lifted), hidden(sentWith)]).to.deep.equal([false, false]);
  });

  it('the rejected cards tumble before the press is made, with a ticket or without one: refused, they are the question\'s again', async () => {
    for (const ticketed of [true, false]) {
      const [a, b] = [card(), card()];
      void applyDiscardExit([a, b]);
      expect([a, b].map((el) => el.hasAttribute(DISCARD_EXIT_ATTR))).to.deep.equal([true, true]);
      if (ticketed) {
        sourcesOfThePress().hide([card()]);
      }
      await press().ends('refused');
      expect([a, b].map((el) => el.hasAttribute(DISCARD_EXIT_ATTR)), ticketed ? 'beside a lifted card' : 'alone').to.deep.equal([false, false]);
    }
  });

  it('…or leave once it is SENT: with nothing taken they are the press\'s on the wire; by its ticket, and it already refused, they do not leave at all', async () => {
    const late = card();
    const sent = press();
    void applyDiscardExit([late]);
    await sent.ends('refused');
    expect(late.hasAttribute(DISCARD_EXIT_ATTR), 'given back').to.equal(false);
    const [first, second] = [card(), card()];
    const ticket = sourcesOfThePress();
    const own = press();
    void applyDiscardExit([first], {press: ticket});
    await own.ends('failed');
    await applyDiscardExit([second], {press: ticket});
    expect([first, second].map((el) => el.hasAttribute(DISCARD_EXIT_ATTR))).to.deep.equal([false, false]);
    const [landed] = [card()];
    const good = sourcesOfThePress();
    const answered = press();
    void applyDiscardExit([landed], {press: good});
    await answered.ends('applied');
    expect(landed.hasAttribute(DISCARD_EXIT_ATTR), 'landed, it stays the answer\'s').to.equal(true);
  });

  it('the control — one press\'s refusal undoes nothing of a press that landed before it', async () => {
    const [first, second] = [card(), card()];
    void applyDiscardExit([first]);
    await press().ends('applied');
    sourcesOfThePress().hide([second]);
    await press().ends('refused');
    expect({landed: first.hasAttribute(DISCARD_EXIT_ATTR), refused: hidden(second)}).to.deep.equal({landed: true, refused: false});
    clearDiscardExit(first);
  });

  it('…and an exit played while a press is on its way takes nothing from it', async () => {
    const [own, foreign] = [card(), card()];
    sourcesOfThePress().hide([own]);
    const sent = press();
    sourcesOfThePress().hide([foreign]);
    await sent.ends('refused');
    expect({own: hidden(own), foreign: hidden(foreign)}).to.deep.equal({own: false, foreign: true});
    leavesWithThePress(() => {});
  });
});
