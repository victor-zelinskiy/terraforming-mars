import {expect} from 'chai';
import {computed} from 'vue';
import {
  boundFrameTokenHold, dropTransferEnds, frameKeepsTokens, markTransferEndLeft, oweSurfaceTokens, registerTransferEnds, resetTransferEnds, settleSurfaceDebt,
  surfaceClear, surfaceHoldsTokens, witnessFrameLeft, SURFACE_CLEAR_CEILING_MS,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {causeOf} from '@/common/diagnostics/cause';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {LEAVE_WAITS_TOKENS_ATTR, leaveAfterTokens, takeBackWaitingLeave} from '@/client/console/surfaceMotion/leaveAfterTokens';
import {createManualClock, FlowClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {__resetFrameWitnessForTesting} from '@/client/console/kernel/frameWitness';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';

/*
 * THE LAW OF THE FOLD (T09 «ПОВЕРХНОСТЬ НЕ СКЛАДЫВАЕТСЯ ПОД СВОИМ ЖЕТОНОМ», ledger BY) — the engine's half. A surface may
 * fold when it is neither the SOURCE of a token still to leave it nor the DESTINATION of a token still to be absorbed on
 * it; `surfaceClear` says when, from the ends the run registered as OBJECTS. A price leaving the rail INTO a printed cost
 * icon on the surface holds it to its absorb (its departure off the rail says nothing about the surface); a gain born on
 * the surface holds it to its pop; both, to both.
 */
describe('surfaceClear — a surface never folds under its own token', () => {
  let surface: HTMLElement;
  let icon: HTMLElement;
  let rail: HTMLElement;
  const price: ResourceTransferSpec = {channel: 'stock', resource: 'plants', amount: 1, direction: 'loss'};
  const gain: ResourceTransferSpec = {channel: 'stock', resource: 'megacredits', amount: 7};

  const settled = async (p: Promise<void>): Promise<boolean> => {
    let done = false;
    void p.then(() => {
      done = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    return done;
  };

  beforeEach(() => {
    surface = document.createElement('div');
    surface.className = 'con-ws con-cardactions';
    icon = document.createElement('i');
    surface.appendChild(icon);
    rail = document.createElement('div');
    rail.className = 'con-res__row';
    document.body.append(surface, rail);
  });

  afterEach(() => {
    resetTransferEnds();
    surface.remove();
    rail.remove();
  });

  /*
   * A SURFACE LEAVES AFTER ITS TOKENS (`leaveAfterTokens` — CI #146, game 1183): whichever verb took the frame off (the
   * generation scene's rise into a sitting, 67 ms after the play), the surface's LEAVE waits for the token born on it.
   */
  it('THE LEAVE WAITS: a gain still being born on the surface keeps it standing, inert, marked — its leave plays after the pop', async () => {
    registerTransferEnds(5, gain, icon, rail);
    let left = false;
    leaveAfterTokens(surface, false, () => {
      left = true;
    });
    expect(left, 'the surface stays for its token').is.false;
    expect(surface.hasAttribute(LEAVE_WAITS_TOKENS_ATTR), 'marked — the fold\'s witness reads it').is.true;
    expect(surface.style.pointerEvents, 'and answers no pointer').eq('none');
    markTransferEndLeft(5);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(left, 'popped — the leave plays').is.true;
    expect(surface.hasAttribute(LEAVE_WAITS_TOKENS_ATTR)).is.false;
  });

  it('…and a surface with nothing standing on it leaves at once (the ordinary road is untouched)', () => {
    let left = false;
    leaveAfterTokens(surface, true, () => {
      left = true;
    });
    expect(left).is.true;
    expect(surface.style.position, 'never pinned for nothing').eq('');
  });

  it('…and a surface shown again while its leave waits does not leave: the token pops, and the surface stands', async () => {
    registerTransferEnds(5, gain, icon, rail);
    let left = 0;
    const leave = () => leaveAfterTokens(surface, true, () => {
      left++;
    });
    leave();
    takeBackWaitingLeave(surface);
    expect(surface.hasAttribute(LEAVE_WAITS_TOKENS_ATTR), 'its mark went with the wait').is.false;
    markTransferEndLeft(5);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(left, 'the leave it was waiting for is never played').eq(0);
    // A LATER LEAVE IS ITS OWN: taken back once, folded again under another token, it leaves once.
    registerTransferEnds(6, gain, icon, rail);
    leave();
    takeBackWaitingLeave(surface);
    leave();
    markTransferEndLeft(6);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(left).eq(1);
  });

  it('a PRICE drawn into an icon on the surface holds it to the ABSORB — its departure off the rail is no release', async () => {
    registerTransferEnds(1, price, rail, icon);
    markTransferEndLeft(1);
    expect(surfaceHoldsTokens(surface), 'the token left the rail and is still flying INTO the surface').is.true;
    const clear = surfaceClear(surface);
    expect(await settled(clear)).is.false;
    dropTransferEnds(1);
    expect(await settled(clear), 'absorbed — the surface is clear').is.true;
  });

  it('a GAIN born on the surface holds it to its POP, not to its touchdown on the rail', async () => {
    registerTransferEnds(2, gain, icon, rail);
    const clear = surfaceClear(surface);
    expect(await settled(clear)).is.false;
    markTransferEndLeft(2);
    expect(await settled(clear), 'popped out of its icon — the surface may go while it flies to the rail').is.true;
    expect(surfaceHoldsTokens(rail), 'the rail still receives it').is.true;
  });

  it('both ends on the surface hold it to BOTH (a landing on a composer row born on the hero)', async () => {
    const row = document.createElement('div');
    surface.appendChild(row);
    registerTransferEnds(3, {channel: 'card-resource', resource: 'microbe', amount: 1, targetCard: 'Tardigrades'} as ResourceTransferSpec, icon, row);
    const clear = surfaceClear(surface);
    markTransferEndLeft(3);
    expect(await settled(clear), 'left the hero, still landing on the row').is.false;
    dropTransferEnds(3);
    expect(await settled(clear)).is.true;
  });

  /*
   * A SERIES OF RUNS IS ONE DEBT (CI, `fz3` · CPU ×4 · `arwind-sitting-win-solo`, 2026-11-18): the Parliament pays the
   * steel's wave, then the titanium's — one run each, and no token at all between them. The B owed since the steel left
   * folded the surface in that gap, under the titanium's birth.
   */
  it('a host that pays IN TURN holds the surface between two of its runs — to the last wave, not to the first', async () => {
    oweSurfaceTokens('parliament-reward', surface);
    registerTransferEnds(5, gain, icon, rail);
    const clear = surfaceClear(surface);
    markTransferEndLeft(5);
    dropTransferEnds(5);
    expect(surfaceHoldsTokens(surface), 'the first wave landed, the second is not born yet: the surface is still owed').is.true;
    expect(await settled(clear), 'a fold that waited for the first wave waits on').is.false;
    registerTransferEnds(6, gain, icon, rail);
    markTransferEndLeft(6);
    dropTransferEnds(6);
    expect(await settled(clear), 'the host has not said the series is over').is.false;
    settleSurfaceDebt('parliament-reward');
    expect(await settled(clear), 'the last wave landed: the surface is clear').is.true;
    expect(surfaceHoldsTokens(surface)).is.false;
    // A debt on ANOTHER surface holds nothing here; settling twice is nothing.
    oweSurfaceTokens('parliament-reward', rail);
    expect(surfaceHoldsTokens(surface)).is.false;
    settleSurfaceDebt('parliament-reward');
    settleSurfaceDebt('parliament-reward');
    // No surface to owe (the carrier is not on screen): nothing is held.
    oweSurfaceTokens('parliament-reward', null);
    expect(surfaceHoldsTokens(surface)).is.false;
  });

  it('several tokens: the LAST one decides', async () => {
    registerTransferEnds(4, price, rail, icon);
    registerTransferEnds(5, gain, icon, rail);
    const clear = surfaceClear(surface);
    markTransferEndLeft(5);
    expect(await settled(clear)).is.false;
    dropTransferEnds(4);
    expect(await settled(clear)).is.true;
  });

  it('an end elsewhere holds nothing; a surface that is gone or absent answers at once (the sentinel speaks for it)', async () => {
    registerTransferEnds(6, gain, rail, rail);
    expect(await settled(surfaceClear(surface))).is.true;
    registerTransferEnds(7, price, rail, icon);
    surface.remove();
    expect(surfaceHoldsTokens(surface)).is.false;
    expect(await settled(surfaceClear(surface))).is.true;
    expect(await settled(surfaceClear(null))).is.true;
    expect(await settled(surfaceClear(undefined))).is.true;
  });

  /*
   * THE FOLD's OWN WITNESS, IN SHADOW (freeze zero — CI `fz0` · duo, `arwind-chairman-quest-solo`, 2026-11-19): the
   * sentinel judges a fold at the token's END and cannot say which verb took the surface away. This one is asked at
   * the fold: a frame left the live stack while its surface held a token's end or an owed series. Counted, by the
   * workspace and with the verb in the line — never an event until its walks are read.
   */
  /*
   * THE TOKENS KEEP THEIR FRAME (the zero bar, game 1289 of the fourth hundred — «Точная организация»: «Взять всё» on
   * the drawn batch released the claim, the one thing that kept the frame, and the workspace left under a price still
   * landing and a gain still being born). The guarded conclusion asks the surface — through a CACHE (its facts are a
   * computed's), so the answer must move at a reactive edge (invariant 17), and it is bounded.
   */
  const FRAME = '.con-cardactions';

  it('THE QUESTION OF THE FRAME is reactive: a cached reader hears a token arrive, leave its source and be absorbed', () => {
    const keeps = computed(() => frameKeepsTokens(FRAME));
    expect(keeps.value, 'a quiet surface keeps nothing').to.eq(false);
    registerTransferEnds(31, price, rail, icon);   // the price: lands on the printed icon
    registerTransferEnds(32, gain, icon, rail);    // the gain: born on it
    expect(keeps.value, 'the cache heard the tokens').to.eq(true);
    markTransferEndLeft(32);
    expect(keeps.value, 'the gain has popped off — the price still lands here').to.eq(true);
    dropTransferEnds(32);
    dropTransferEnds(31);
    expect(keeps.value, 'the last token absorbed: the frame may go').to.eq(false);
    // …and a series a host still owes holds it the same way.
    oweSurfaceTokens('host', surface);
    expect(keeps.value).to.eq(true);
    settleSurfaceDebt('host');
    expect(keeps.value).to.eq(false);
  });

  it('…and BOUNDED: the hold is the frame\'s own clear wait — when the tokens land it is over, and a frame with none is never bounded', async () => {
    const keeps = computed(() => frameKeepsTokens(FRAME));
    boundFrameTokenHold(FRAME);                     // nothing stands: a no-op
    expect(keeps.value).to.eq(false);
    registerTransferEnds(41, price, rail, icon);
    boundFrameTokenHold(FRAME);
    boundFrameTokenHold(FRAME);                     // idempotent
    expect(keeps.value, 'held while the price lands').to.eq(true);
    dropTransferEnds(41);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(keeps.value, 'landed: the hold is over').to.eq(false);
    // The next token on the same surface holds it again (nothing was «waited out»).
    registerTransferEnds(42, gain, icon, rail);
    expect(keeps.value).to.eq(true);
    dropTransferEnds(42);
  });

  /*
   * THE FRAME A TOKEN STANDS IN IS DECIDED AT ITS REGISTRATION (the nightly `hidden` pass on main, run 48360584475 —
   * `terralabs-research`: «"hand" concluded on the re-ask cadence, 3s after its ending was owed — nothing its facts read
   * had moved; it last held on: live-outcome», and the play composer's price, still flying into its printed icon on a
   * page behind another window, waited out its own fold to the ceiling AFTER the hand had gone). The frame's answer was
   * `surface.contains(end)` over the element a lookup returned that instant: the composer moved out from under the hand's
   * root (or the root re-mounted), nothing was written, and the cached facts kept a «holds» the next fresh read denied —
   * the debt's cadence read the difference as «free» and closed the hand under its own token.
   */
  it('a step moved out from under its host, or a host that re-mounts, does not unmake the hold — the token still flies, the frame still owes it, and only the registry moves the answer', () => {
    const keeps = computed(() => frameKeepsTokens(FRAME));
    registerTransferEnds(51, price, rail, icon);    // the price, flying into the composer's printed icon inside the host
    expect(keeps.value).to.eq(true);
    // The composer (the icon's surface) is moved out from under the host — and the host re-mounts as a new element:
    const elsewhere = document.createElement('div');
    document.body.append(elsewhere);
    elsewhere.appendChild(icon);
    const remounted = document.createElement('div');
    remounted.className = surface.className;
    surface.replaceWith(remounted);
    try {
      expect(frameKeepsTokens(FRAME), 'a FRESH read: the token has not landed, its frame still owes it').to.eq(true);
      expect(keeps.value, 'and the cached reader agrees with it — no DOM term moved underneath').to.eq(true);
      dropTransferEnds(51);
      expect(keeps.value, 'absorbed: the frame may go — heard at the registry\'s edge').to.eq(false);
      // A token born on the host BEFORE it re-mounted holds the frame by the root it stood under, not by the element:
      registerTransferEnds(52, gain, remounted, rail);
      remounted.replaceWith(surface);
      expect(frameKeepsTokens(FRAME)).to.eq(true);
      markTransferEndLeft(52);
      expect(keeps.value, 'popped off: its source no longer holds the frame').to.eq(false);
      // …and an end that never stood in the frame holds nothing of it.
      registerTransferEnds(53, gain, rail, elsewhere);
      expect(keeps.value).to.eq(false);
    } finally {
      if (remounted.isConnected) {
        remounted.replaceWith(surface);
      }
      elsewhere.remove();
    }
  });

  it('THE FOLD IS WITNESSED WHERE IT HAPPENS: a frame that leaves holding a token is named with its verb — a defect on a page that paints, the honest end of one that does not', () => {
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => said.push(args.map(String).join(' '));
    try {
      // Nothing on the surface: a frame may leave.
      witnessFrameLeft('card-actions', 'leaveWorkspace', surface);
      witnessFrameLeft('card-actions', 'leaveWorkspace', null);
      expect(said).to.deep.eq([]);
      // A price still to be absorbed on it:
      registerTransferEnds(8, price, rail, icon);
      witnessFrameLeft('card-actions', 'closePhaseRoot:parliament', surface);
      expect(said).to.have.length(1);
      expect(said[0]).to.match(/^\[transfer\] a frame left with tokens on its surface — «card-actions» by closePhaseRoot:parliament, holding /);
      const cause = causeOf(said[0], 'warn');
      expect(cause?.cls).to.eq('transfer/frame-left-holding/card-actions');
      // On a page that PAINTS a frame leaving under its own token is the law broken — a defect, with the verb…
      expect(cause?.tier).to.eq('defect');
      // …and on a page that does not paint (the line says so) no flight was ever started: that page's honest end.
      expect(causeOf(`${said[0]} (planned: the page gave the motion 33 of 1780 ms — a motion cannot keep its bound on a page that does not paint)`, 'warn')?.tier)
        .to.eq('planned');
      // …and a series the host still owes holds it as a token does.
      dropTransferEnds(8);
      oweSurfaceTokens('reward', surface);
      witnessFrameLeft('card-actions', '', surface);
      expect(said[1]).to.match(/by an unnamed verb, holding owed by reward/);
      settleSurfaceDebt('reward');
    } finally {
      console.warn = warn;
    }
  });
});

/*
 * THE CEILING OF `surfaceClear` IS JUDGED OVER THE FRAMES OF ITS OWN WAIT (the nightly monkey's `hidden` pass on main,
 * run 48360584475 — `terralabs-research`: «ceiling transfer:surface-clear … did not come in 9000 ms», a DEFECT, over a
 * wait that stood WHOLLY on a page behind another window). The tokens a fold waits for fly on frames: a page that does
 * not paint flies none, and the ceiling is the wait's honest end there (law 25 — `ceilingWait.ts` reads the frames). The
 * wait's node was begun AT its ceiling, so its frame witness watched nothing and could never say so: every ceiling read
 * «the page painted». The node stands for the wait's whole life now, and its frames are the wait's.
 */
describe('surfaceClear — its ceiling is judged over the frames of its OWN wait', () => {
  let manual: ManualFlowClock;
  let hidden = false;
  const parked: Array<() => void> = [];
  let surface: HTMLElement;
  let icon: HTMLElement;
  let rail: HTMLElement;
  const said: Array<string> = [];
  const warn = console.warn;
  const price: ResourceTransferSpec = {channel: 'stock', resource: 'steel', amount: 3, direction: 'loss'};
  const ceilings = (): Array<string> => said.filter((line) => line.startsWith('[wait-graph] ceiling transfer:surface-clear'));

  beforeEach(() => {
    manual = createManualClock(1_000);
    hidden = false;
    parked.length = 0;
    // A PAGE WHOSE FRAMES CAN STOP — a hidden tab: the clock goes on, no frame is painted until it is shown again.
    const page: FlowClock = {...manual, nextFrame: (fn) => (hidden ? (parked.push(fn), () => {}) : manual.nextFrame(fn))};
    setFlowClock(page);
    __resetFrameWitnessForTesting();
    surface = document.createElement('div');
    surface.className = 'con-ws con-hand';
    icon = document.createElement('i');
    surface.appendChild(icon);
    rail = document.createElement('div');
    rail.className = 'con-res__row';
    document.body.append(surface, rail);
    said.splice(0);
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });

  afterEach(() => {
    console.warn = warn;
    resetTransferEnds();
    surface.remove();
    rail.remove();
    __resetFrameWitnessForTesting();
    setFlowClock(undefined);
  });

  it('a frame that waited its tokens out to the CEILING is let go by them — a token registered after holds it anew, and a series owed again too', async () => {
    const keeps = computed(() => frameKeepsTokens('.con-hand'));
    registerTransferEnds(64, price, rail, icon);
    oweSurfaceTokens('series', surface);
    boundFrameTokenHold('.con-hand');
    expect(keeps.value).to.eq(true);
    manual.advance(SURFACE_CLEAR_CEILING_MS + 100);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ceilings(), 'the frame\'s wait said its ceiling once').to.have.length(1);
    expect(ceilings()[0]).to.contain('frame .con-hand');
    expect(keeps.value, 'past the ceiling: the lost end and the stuck series hold the frame no longer').to.eq(false);
    registerTransferEnds(65, {channel: 'stock', resource: 'megacredits', amount: 2}, icon, rail);
    expect(keeps.value, 'a new token holds it again').to.eq(true);
    markTransferEndLeft(65);
    expect(keeps.value).to.eq(false);
    oweSurfaceTokens('series', surface);
    expect(keeps.value, 'a series owed again is a new promise').to.eq(true);
    settleSurfaceDebt('series');
  });

  it('a surface that stopped holding with nothing written — the end moved off it — is MET at the ceiling, never a lost end of its own', async () => {
    registerTransferEnds(66, price, rail, icon);
    const clear = surfaceClear(surface);
    document.body.appendChild(icon);   // the icon moved out from under the surface; the registry heard nothing
    manual.advance(SURFACE_CLEAR_CEILING_MS + 100);
    await clear;
    expect(ceilings(), 'no end of THIS surface was lost').to.deep.eq([]);
    icon.remove();
  });

  it('a page that does not paint while a price is still to land on the surface: the ceiling is PLANNED, with the page\'s reason', async () => {
    hidden = true; // the page went behind another window — and then the fold asked for its surface
    registerTransferEnds(61, price, rail, icon);
    const clear = surfaceClear(surface);
    manual.advance(SURFACE_CLEAR_CEILING_MS + 100);
    await clear;
    expect(ceilings(), 'the ceiling said once').to.have.length(1);
    expect(ceilings()[0], 'the page gave the tokens no frame to fly on').to.contain('(planned: the page gave the motion 0 of');
    expect(causeOf(ceilings()[0], 'warn')?.tier, 'counted, never an event').to.eq('planned');
  });

  it('…and on a page that PAINTS, a token that never lands is the lost end it always was: a DEFECT', async () => {
    registerTransferEnds(62, price, rail, icon);
    const clear = surfaceClear(surface);
    manual.advance(SURFACE_CLEAR_CEILING_MS + 100);
    await clear;
    expect(ceilings()).to.have.length(1);
    expect(ceilings()[0]).to.not.contain('(planned:');
    expect(causeOf(ceilings()[0], 'warn')?.tier).to.eq('defect');
  });

  it('the tokens landing in time end the wait with nothing said; the game screen leaving abandons it — nothing said either', async () => {
    registerTransferEnds(63, price, rail, icon);
    const landed = surfaceClear(surface);
    manual.advance(2_000);
    dropTransferEnds(63);
    await landed;
    manual.advance(SURFACE_CLEAR_CEILING_MS);
    expect(ceilings(), 'met: no ceiling').to.deep.eq([]);

    const session = beginConsoleSession();
    try {
      registerTransferEnds(64, price, rail, icon);
      const abandoned = surfaceClear(surface);
      manual.advance(1_000);
      endConsoleSession('the spec leaves the game screen', session);
      await abandoned;
      expect(ceilings(), 'its owner ended: nothing was owed any more, no ceiling to name').to.deep.eq([]);
    } finally {
      endConsoleSession('the spec is over', session);
    }
  });
});
