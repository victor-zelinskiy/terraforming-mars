import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {
  armPatentSale,
  detectPatentSale,
  runPatentSale,
  endPatentSale,
  abortPatentSale,
  isPatentSaleActive,
  patentSaleHolding,
  patentSaleState,
} from '@/client/console/patentSale/consolePatentSale';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

/** The server's rate the sale prompt carries (`PatentSaleModel.megacreditsPerCard`) — the caller passes it. */
const SELL_PATENTS_RATE = 1;

function viewWithHand(names: Array<CardName>): PlayerViewModel {
  return {
    cardsInHand: names.map((n) => ({name: n})),
    waitingFor: undefined,
  } as unknown as PlayerViewModel;
}

/*
 * THE PHRASE'S CLOCKS ARE THE ROW'S: its beats chain the kernel's clock and GSAP's, and every row drives both
 * (`motionClock`) — never the wall clock.
 */
let motion: MotionClock;

/** `ms` of the motion clock, frame by frame. */
function settle(ms: number): Promise<void> {
  return motion.advance(ms);
}

/** The clocks move until a phrase settles. */
function drive<T>(phrase: Promise<T>): Promise<T> {
  return motion.drive(phrase, 'a phrase of the sale');
}

describe('consolePatentSale (the animation transaction)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(async () => {
    abortPatentSale();
    await settle(5); // the abort lowers 'failed' → 'idle' on nextTick
    motion.uninstall();
  });

  it('arm closes the input gate at once and starts the client leg', async () => {
    armPatentSale({cards: [CardName.TREES, CardName.FISH], payoutPerCard: SELL_PATENTS_RATE});
    expect(isPatentSaleActive()).to.be.true;
    // No live hand slots in this DOM → the client leg degrades and may have
    // already advanced past 'gathering' synchronously; the ladder order holds.
    expect(['gathering', 'inserting', 'processing']).to.include(patentSaleState.phase);
    expect(patentSaleState.cards).to.deep.eq([CardName.TREES, CardName.FISH]);
    expect(patentSaleState.payout).to.eq(2 * SELL_PATENTS_RATE);
    expect(patentSaleHolding()).to.be.true;
    // No live hand slots in this DOM → the degraded ladder still walks the
    // SAME phases (inserting → processing) so the shell watcher stays in step.
    await settle(15);
    expect(patentSaleState.phase).to.eq('processing');
  });

  it('detect consumes the arm ONCE and requires the server-proven removal', async () => {
    armPatentSale({cards: [CardName.TREES], payoutPerCard: SELL_PATENTS_RATE});
    await settle(15);
    const hit = detectPatentSale(viewWithHand([CardName.FISH])); // Trees is gone
    expect(hit).to.deep.eq({payout: SELL_PATENTS_RATE});
    // One-shot per response — a re-detect never double-runs the payout.
    expect(detectPatentSale(viewWithHand([CardName.FISH]))).to.be.undefined;
  });

  it('a sale the server did NOT process aborts with zero visual state', async () => {
    armPatentSale({cards: [CardName.TREES], payoutPerCard: SELL_PATENTS_RATE});
    await settle(15);
    const hit = detectPatentSale(viewWithHand([CardName.TREES])); // still in hand
    expect(hit).to.be.undefined;
    expect(isPatentSaleActive()).to.be.false;
    expect(patentSaleState.phase).to.eq('failed'); // one flush for the shell watcher
    await settle(5);
    expect(patentSaleState.phase).to.eq('idle');
    expect(patentSaleState.flights).to.deep.eq([]);
  });

  it('the full happy path walks the phase ladder and the commit gate resolves', async () => {
    armPatentSale({cards: [CardName.TREES, CardName.FISH, CardName.BIRDS], payoutPerCard: SELL_PATENTS_RATE});
    await settle(15);
    expect(detectPatentSale(viewWithHand([]))).to.deep.eq({payout: 3 * SELL_PATENTS_RATE});

    // The payout leg: no stage / no M€ anchor in this DOM → the graceful
    // degraded beat; the promise resolves (the commit gate NEVER hangs).
    await drive(runPatentSale());
    expect(patentSaleState.phase).to.eq('paying');
    expect(patentSaleHolding()).to.be.true; // the follow-up prompt stays held

    // POST-COMMIT settle → idle, transaction fully released.
    await drive(endPatentSale());
    expect(patentSaleState.phase).to.eq('idle');
    expect(isPatentSaleActive()).to.be.false;
    expect(patentSaleState.cards).to.deep.eq([]);
    expect(patentSaleState.payout).to.eq(0);
  });

  it('abort mid-run frees the commit gate and leaves no lock behind', async () => {
    armPatentSale({cards: [CardName.TREES], payoutPerCard: SELL_PATENTS_RATE});
    await settle(15);
    expect(detectPatentSale(viewWithHand([]))).to.not.be.undefined;
    const gate = runPatentSale();
    abortPatentSale();
    await drive(gate); // resolves — WaitingFor can always commit
    expect(isPatentSaleActive()).to.be.false;
    await settle(5);
    expect(patentSaleState.phase).to.eq('idle');
  });

  it('endPatentSale after an abort is a clean no-op', async () => {
    armPatentSale({cards: [CardName.TREES], payoutPerCard: SELL_PATENTS_RATE});
    abortPatentSale();
    await drive(endPatentSale());
    await settle(5);
    expect(patentSaleState.phase).to.eq('idle');
  });

  it('a second arm re-keys the transaction (nonce bumps, claim resets)', async () => {
    armPatentSale({cards: [CardName.TREES], payoutPerCard: SELL_PATENTS_RATE});
    const firstNonce = patentSaleState.nonce;
    await settle(15);
    expect(detectPatentSale(viewWithHand([]))).to.not.be.undefined;
    await drive(runPatentSale());
    await drive(endPatentSale());
    armPatentSale({cards: [CardName.FISH], payoutPerCard: SELL_PATENTS_RATE});
    expect(patentSaleState.nonce).to.eq(firstNonce + 1);
    await settle(15);
    // The fresh arm is detectable again (the one-shot claim was reset).
    expect(detectPatentSale(viewWithHand([]))).to.deep.eq({payout: SELL_PATENTS_RATE});
  });
});

describe('consolePatentSale — the enacted resolution\'s action runs the SAME terminal at its own rate (Open IP Trade)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(async () => {
    abortPatentSale();
    await settle(5);
    motion.uninstall();
  });

  it('the standard project keeps its flat rate and kicker by default', () => {
    armPatentSale({cards: [CardName.TREES, CardName.FISH], payoutPerCard: SELL_PATENTS_RATE});
    expect(patentSaleState.payout).to.eq(2 * SELL_PATENTS_RATE);
    expect(patentSaleState.source).to.eq('standard-project');
    expect(patentSaleState.kicker).to.eq('Patent sale');
  });

  it('a resolution arms the terminal with its own rate, source and kicker — the payout is the rate times the cards, verified by the commit', async () => {
    armPatentSale({cards: [CardName.TREES, CardName.FISH, CardName.BIRDS], payoutPerCard: 3, source: 'resolution', kicker: 'Open IP Trade'});
    expect(patentSaleState.payout).to.eq(9);
    expect(patentSaleState.source).to.eq('resolution');
    expect(patentSaleState.kicker).to.eq('Open IP Trade');
    await settle(15);
    expect(detectPatentSale(viewWithHand([])), 'the server removed every sold card').to.deep.eq({payout: 9});
    expect(detectPatentSale(viewWithHand([])), 'one-shot').to.be.undefined;
  });
});
