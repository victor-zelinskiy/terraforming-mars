import {expect} from 'chai';
import {playCardReactionPrices, playCardReactions} from '@/client/console/played/receivingStageModel';
import {EffectForecastFact} from '@/common/models/EffectForecastModel';
import {watch} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {Tag} from '@/common/cards/Tag';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {
  armPlayedHero,
  detectPlayedHero,
  runPlayedHero,
  endPlayedHero,
  abortPlayedHero,
  skipPlayedHeroResult,
  isPlayedHeroActive,
  playedHeroHolding,
  playedHeroLandingPrewarm,
  playedHeroLandingUp,
  playedHeroIncomingCard,
  playedHeroCardTargets,
  playedHeroState,
  playedHeroTargetCount,
  providePlayedHeroTarget,
  provideReceivingEffectHooks,
  registerPlayedHeroStage,
  seedPlayedHeroRewardHold,
} from '@/client/console/played/consolePlayedHero';
import {panelRewardHold, heldStock, heldProduction} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {stagePlayedCardReturns, resetPlayedCardReturns} from '@/client/console/played/playedCardReturn';
import {handDeliveryState} from '@/client/console/handDock/handDeliveryState';
import {cardReceiveActive} from '@/client/console/cardReceive/cardReceiveDirector';
import {LANDING_SETUP_RELEASING_ATTR, releaseSetupUnderLanding, restoreSetupAfterLanding} from '@/client/console/played/landingSetupRelease';
import {installMotionClock, MotionClock} from '../../testing/motionClock';
import {actionPreviewStore, resetActionPreviews} from '@/client/console/actionPreviewStore';
import {addRailMoves} from '@/client/console/consoleActionCommit';
import {repeatedActionMoves} from '@/client/console/repeatedActionMoves';

function viewWithTableau(names: Array<CardName>): PlayerViewModel {
  return {
    thisPlayer: {tableau: names.map((n) => ({name: n}))},
    waitingFor: undefined,
  } as unknown as PlayerViewModel;
}

/**
 * THE TRANSACTION'S CLOCKS ARE THE ROW'S: its lift, flight, hand-off and result beat chain the kernel's clock AND
 * GSAP's, and the row drives both (`motionClock`) — a wall-clock sleep sized to «how long this usually takes» was a bet
 * on the machine (it held locally and lost under a loaded CI runner, where the hooks simply had not fired yet).
 */
let motion: MotionClock;

/** `ms` of the motion clock, frame by frame. */
function settle(ms: number): Promise<void> {
  return motion.advance(ms);
}

/** The clocks move frame by frame to a FACT — at most `budgetMs` of them; one that never comes fails the row. */
async function until(what: () => boolean, budgetMs = 5000): Promise<void> {
  await motion.until(what, 'the fact the row waits for', budgetMs);
}

/** The clocks move until a phrase of the transaction (a run, an end, a gate) settles. */
function drive<T>(phrase: Promise<T>): Promise<T> {
  return motion.drive(phrase, 'a phrase of the transaction');
}

describe('consolePlayedHero (the animation transaction)', function() {
  // THE SUBJECT IS A REAL TRANSACTION, so its timers ARE the contract and
  // nothing is faked here but the time — `runPlayedHero` walks the whole
  // lift → flight → handoff chain on the motion clock the row drives.
  // eslint-disable-next-line no-invalid-this
  this.timeout(15_000);

  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(async () => {
    abortPlayedHero();
    resetPlayedCardReturns(); // module state — never leak a beat into the next spec
    handDeliveryState.held = [];
    await settle(5); // the abort lowers 'failed' → 'idle' on nextTick
    motion.uninstall();
  });

  it('arm is invisible: active, phase=armed, but NOT yet holding surfaces', () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    expect(isPlayedHeroActive()).to.be.true;
    expect(playedHeroState.phase).to.eq('armed');
    expect(playedHeroHolding()).to.be.false;
    expect(playedHeroState.tableOpen).to.be.false;
  });

  it('detect consumes the arm ONCE and requires the server-proven tableau', () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    const hit = detectPlayedHero(viewWithTableau([CardName.TREES]));
    expect(hit).to.deep.eq({card: CardName.TREES});
    // One-shot per response — a re-detect never double-runs the scene.
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.be.undefined;
  });

  it('a play the server did NOT land aborts with zero visual state', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    const hit = detectPlayedHero(viewWithTableau([])); // card never arrived
    expect(hit).to.be.undefined;
    expect(isPlayedHeroActive()).to.be.false;
    expect(playedHeroState.phase).to.eq('failed'); // one flush for the shell watcher
    await settle(5);
    expect(playedHeroState.phase).to.eq('idle');
    expect(playedHeroState.tableOpen).to.be.false;
    expect(playedHeroState.proxy).to.be.undefined;
  });

  it('the full happy path walks the explicit phase ladder and commits gates in order', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;

    // PRE-COMMIT half: no composer / no stage in this DOM → the graceful
    // no-flight path; the promise resolves (the commit gate NEVER hangs).
    await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
    expect(playedHeroState.phase).to.eq('landing');
    expect(playedHeroState.tableOpen).to.be.true; // the table opened for the scene
    expect(playedHeroState.revealed).to.be.false; // reveal strictly post-commit
    expect(playedHeroHolding()).to.be.true; // follow-up surfaces stay held

    // POST-COMMIT half: reveal → result beat (skippable) → auto-close → idle.
    const end = endPlayedHero();
    await settle(30);
    expect(playedHeroState.revealed).to.be.true;
    expect(playedHeroState.phase).to.eq('showing-result');
    skipPlayedHeroResult(); // a press accelerates — never cancels
    await drive(end);
    expect(playedHeroState.phase).to.eq('idle');
    expect(isPlayedHeroActive()).to.be.false;
    expect(playedHeroState.tableOpen).to.be.false; // the system-opened table closed itself
  });

  it('a play that sent cards BACK to hand closes through the return beat', async () => {
    // Astra Mechanica: the played card lands, then the events it returned
    // leave the table for the dock — and only then does the scene finish.
    const before = viewWithTableau([CardName.ASTEROID]);
    const after = viewWithTableau([CardName.ASTRA_MECHANICA]);
    (after as unknown as {cardsInHand: Array<{name: CardName}>}).cardsInHand = [{name: CardName.ASTEROID}];

    armPlayedHero(CardName.ASTRA_MECHANICA, false, {manualTableOpen: false});
    expect(detectPlayedHero(after)).to.not.be.undefined;
    stagePlayedCardReturns(before, after);
    // Withheld from the commit on: the pack must not show the card before it
    // has physically flown there.
    expect(handDeliveryState.held).to.deep.eq([CardName.ASTEROID]);

    await drive(runPlayedHero(after));
    // Every transition (sync flush — the beat can be sub-frame in JSDOM,
    // where the intake degrades instantly with no dock to fly to).
    const phases: Array<string> = [];
    const stop = watch(() => playedHeroState.phase, (p) => phases.push(p), {flush: 'sync'});
    const end = endPlayedHero();
    await settle(30);
    skipPlayedHeroResult();
    await drive(end);
    stop();

    expect(phases, 'the beat is a phase of the scene, before the close').to.include('returning');
    expect(phases.indexOf('returning')).to.be.lessThan(phases.indexOf('closing'));
    expect(playedHeroState.phase).to.eq('idle');
    // The cards are in the pack the moment the transaction is over.
    expect(handDeliveryState.held).to.be.empty;
  });

  it('a manually-open table is NEVER auto-closed by the scene', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: true});
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
    await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
    // play-animation never claimed table ownership — the player's own stays.
    expect(playedHeroState.tableOpen).to.be.false;
    expect(playedHeroState.autoClose).to.be.false;
    const end = endPlayedHero();
    await settle(30);
    skipPlayedHeroResult();
    await drive(end);
    expect(playedHeroState.phase).to.eq('idle');
  });

  it('abort mid-scene frees the commit gate and leaves no lock behind', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
    const gate = runPlayedHero(viewWithTableau([CardName.TREES]));
    abortPlayedHero();
    await drive(gate); // resolves — WaitingFor can always commit
    expect(isPlayedHeroActive()).to.be.false;
    await settle(5);
    expect(playedHeroState.phase).to.eq('idle');
  });

  /**
   * A DEAD EPISODE MAY NOT DRIVE THE NEXT ONE.
   *
   * The abort frees the commit gate IMMEDIATELY (WaitingFor must never wait on
   * an animation), so `executeFlight` routinely outlives the transaction that
   * started it — suspended on the source-rect poll, which in JSDOM never
   * succeeds and therefore runs its full ~26 frames. `active` is not a lifetime:
   * the next `armPlayedHero()` raises it again, and the stale continuation then
   * woke up inside SOMEBODY ELSE'S play and published `phase = 'lifting'` — the
   * phase the shell watches to tear `pendingPlayCard` down.
   *
   * This shipped as a CI-only failure of the neighbouring spec («expected
   * 'lifting' to equal 'idle'»), i.e. it was found by luck of scheduling. Here it
   * is pinned on purpose: arm a second play while the first is still suspended,
   * and let the abandoned poll run past its whole budget.
   */
  it('an aborted flight never drives the NEXT play (its continuation is episode-scoped)', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
    const gate = runPlayedHero(viewWithTableau([CardName.TREES]));
    abortPlayedHero();
    await drive(gate); // frees at once, with the flight still suspended mid-poll

    // A NEW transaction, while the old continuation is still pending.
    armPlayedHero(CardName.ASTEROID, false, {manualTableOpen: false});
    const phases: Array<string> = [];
    const stop = watch(() => playedHeroState.phase, (p) => phases.push(p), {flush: 'sync'});
    // Longer than the abandoned poll's remaining budget (26 × 16ms), so a
    // continuation that still believed it owned the scene would have spoken.
    await settle(520);
    stop();

    expect(phases, `the dead episode published ${JSON.stringify(phases)}`).to.be.empty;
    expect(playedHeroState.phase, 'the new play is untouched, still merely armed').to.eq('armed');
    expect(playedHeroState.card).to.eq(CardName.ASTEROID);
  });

  /*
   * A FOLD THAT OUTLIVED ITS PLAY NEVER FOLDS THE NEXT ONE (FREEZE ZERO, stage 3 — the stage's absorbs are the play's).
   * Past its reveal the fold asked «is A play active?» after every wait, never «is it MINE?» — and the flag is the run's
   * life, raised again by the next arm. A play armed while the previous one read its result: the old fold woke from its
   * pause, took the new play's stage absorbs (the list it waits on before it closes), published `closing` over it and
   * FINISHED it — the new play gone before its answer had come.
   */
  it('a play armed while the previous one reads its result is never folded by the previous one', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
    await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
    void endPlayedHero();
    await until(() => playedHeroState.phase === 'showing-result');
    // The NEXT play is armed while the first one still reads its result (its pause stands).
    armPlayedHero(CardName.ASTEROID, false, {manualTableOpen: false});
    expect({phase: playedHeroState.phase, card: playedHeroState.card}, 'premise: the next play is armed').to.deep.eq({phase: 'armed', card: CardName.ASTEROID});
    // Past the first play's result beat (620 ms) — and short of the new arm's own safety (6 s).
    await settle(1000);
    expect({phase: playedHeroState.phase, card: playedHeroState.card, active: isPlayedHeroActive()}, 'the new play is untouched, still merely armed')
      .to.deep.eq({phase: 'armed', card: CardName.ASTEROID, active: true});
  });

  it('endPlayedHero after an abort is a clean no-op', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    abortPlayedHero();
    await drive(endPlayedHero());
    await settle(5);
    expect(playedHeroState.phase).to.eq('idle');
    expect(playedHeroState.revealed).to.be.false;
  });

  it('the REWARD BEAT: metrics held from the commit gate, released by the transfers, clean end', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false, rewards: [
      {channel: 'stock', resource: 'plants', amount: 3},
      {channel: 'production', resource: 'plants', amount: 1},
    ]});
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
    await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
    // NOTHING is held until the commit path seeds it — the panel renders
    // `committed − held`, so a hold living through the flight would dip the
    // PRE-commit value and fire a phantom −N chip.
    expect(panelRewardHold.active).to.be.false;
    // The commit path seeds it in the SAME synchronous block as the commit.
    seedPlayedHeroRewardHold();
    // The commit will NOT fire the reward chips — each transfer's touchdown
    // releases its metric (stock and production of the same resource held
    // INDEPENDENTLY).
    expect(panelRewardHold.active).to.be.true;
    expect(heldStock('plants')).to.eq(3);
    expect(heldProduction('plants')).to.eq(1);
    // Idempotent: a second seed can never double-hold (which would leave the
    // metric stuck low after the single release).
    seedPlayedHeroRewardHold();
    expect(heldProduction('plants')).to.eq(1);
    // Under JSDOM the transfers degrade (no measurable geometry) and release
    // immediately — the scene still walks to a clean idle with nothing held.
    await drive(endPlayedHero());
    expect(panelRewardHold.active).to.be.false;
    expect(heldStock('plants')).to.eq(0);
    expect(playedHeroState.phase).to.eq('idle');
    expect(isPlayedHeroActive()).to.be.false;
  });

  it('abort mid-scene drops the reward hold with the transaction (no stale hold, ever)', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false, rewards: [
      {channel: 'stock', resource: 'megacredits', amount: 5},
    ]});
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
    await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
    seedPlayedHeroRewardHold(); // the commit path's seed
    expect(heldStock('megacredits')).to.eq(5);
    abortPlayedHero();
    expect(panelRewardHold.active).to.be.false;
    expect(heldStock('megacredits')).to.eq(0);
    await settle(5);
    expect(playedHeroState.phase).to.eq('idle');
  });

  it('a card with NO immediate reward seeds no hold and keeps the plain result beat', async () => {
    armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
    expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
    await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
    seedPlayedHeroRewardHold(); // no rewards → nothing to hold
    expect(panelRewardHold.active).to.be.false;
    const end = endPlayedHero();
    await settle(30);
    expect(playedHeroState.phase).to.eq('showing-result');
    skipPlayedHeroResult();
    await drive(end);
    expect(playedHeroState.phase).to.eq('idle');
  });

  // ── THE SHIPMENT BEAT (PL-107 — the rail-spend law at the play door) ─────
  describe('the shipment beat — the price a play takes OFF THE RAIL leaves before the lift', () => {
    const shipment = () => ({
      cause: [
        {channel: 'stock', resource: 'plants', amount: 3, direction: 'loss'},
        {channel: 'stock', resource: 'steel', amount: 3, direction: 'loss'},
      ] as Array<ResourceTransferSpec>,
      reactions: [],
      known: {'stock:megacredits': -17},
    });
    const seat = (plants: number, steel: number, megacredits: number, tableau: Array<CardName>): PlayerViewModel => ({
      id: 'p-blue',
      thisPlayer: {plants, steel, megacredits, tableau: tableau.map((n) => ({name: n}))},
      waitingFor: undefined,
    } as unknown as PlayerViewModel);
    /**
     * A STANDING CARD in the composer — the beat's source. JSDOM measures every box at zero, so the card's own
     * rect is stubbed (the lift's source poll reads the same box); the rail rows are not in this DOM, so each
     * token DEGRADES (`no-destination`) — and a loss releases at its launch either way, which is the contract
     * under test: the departure hold, not the geometry.
     */
    let standing: HTMLElement | undefined;
    const mountStandingCard = () => {
      standing = document.createElement('div');
      standing.className = 'con-composer con-composer--play';
      standing.innerHTML = '<div data-zoom-handoff="play-card"><div class="pcard"><div class="pcard__mech"></div></div></div>';
      document.body.appendChild(standing);
      const pcard = standing.querySelector<HTMLElement>('.pcard')!;
      pcard.getBoundingClientRect = () => ({x: 100, y: 100, width: 200, height: 300, left: 100, top: 100, right: 300, bottom: 400, toJSON: () => ({})}) as DOMRect;
    };
    afterEach(() => {
      standing?.remove();
      standing = undefined;
    });

    it('the rows tick on the DEPARTURE (a departure hold against the not-yet-applied view), the commit releases it without a transition', async () => {
      mountStandingCard();
      armPlayedHero(CardName.SHIPMENT_TO_EARTH, true, {manualTableOpen: false, spends: shipment()});
      const before = seat(5, 4, 30, []);
      const after = seat(2, 1, 13, [CardName.SHIPMENT_TO_EARTH]);
      expect(detectPlayedHero(after)).to.not.be.undefined;
      expect(panelRewardHold.active, 'nothing held at the arm').to.be.false;
      // A LOSS releases at its launch: the departure holds are seeded inside the run — the rows read
      // `committed − amount` from the moment the tokens leave, long before the commit.
      const run = runPlayedHero(after, before);
      await until(() => heldStock('plants') === 3 && heldStock('steel') === 3);
      expect(heldStock('plants'), 'the plants row ticked at the departure — 5 → 2 on the pre-commit view').to.eq(3);
      expect(heldStock('steel')).to.eq(3);
      expect(['shipping', 'preparing', 'lifting', 'landing']).to.include(playedHeroState.phase);
      await drive(run);
      expect(playedHeroState.shipment, 'the beat names itself: it flew (degraded tokens still count as flown here)').to.match(/^(flown|degraded)/);
      expect(heldStock('plants'), 'still held through the flight — the commit has not happened').to.eq(3);
      // THE COMMIT'S BLOCK: the applied view already carries the shipment, so the release is no transition.
      seedPlayedHeroRewardHold(before, after);
      expect(heldStock('plants')).to.eq(0);
      expect(heldStock('steel')).to.eq(0);
      expect(panelRewardHold.active).to.be.false;
      await drive(endPlayedHero());
      expect(playedHeroState.phase).to.eq('idle');
    });

    it('a mismatch (the answer did not take what was promised) ships nothing and names itself — the rows tick with the commit', async () => {
      mountStandingCard();
      armPlayedHero(CardName.SHIPMENT_TO_EARTH, true, {manualTableOpen: false, spends: shipment()});
      const before = seat(5, 4, 30, []);
      const after = seat(5, 4, 13, [CardName.SHIPMENT_TO_EARTH]); // the plants and the steel never left
      expect(detectPlayedHero(after)).to.not.be.undefined;
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      try {
        await drive(runPlayedHero(after, before));
      } finally {
        console.warn = warn;
      }
      expect(playedHeroState.shipment).to.match(/^mismatch:/);
      // …SAID in every build, through the story book's door (stage 8, slice 1b — it was a line behind a build flag).
      expect(said.filter((line) => line.startsWith('[story] untold token:played-shipment — mismatch, shown ticked')), 'the door said it once').to.have.length(1);
      expect(panelRewardHold.active, 'no departure hold on a promise the answer broke').to.be.false;
      seedPlayedHeroRewardHold(before, after);
      await drive(endPlayedHero());
      expect(playedHeroState.phase).to.eq('idle');
    });

    /*
     * THE COPIED ACTION'S PRICE IS A MOVE OF THE SAME ANSWER (2026-12-25). Project Inspection played through Live Experiments:
     * the law takes 6 M€, the card its own price, and the action it repeats one more. CI had named it — «expected −6, applied
     * −7» — and nothing of the price was shown: the check did not know the copied action was there.
     */
    it('a law\'s bill beside a REPEATED action\'s own price: known, it flies; not known, it is untold — and says so', async () => {
      const law = document.createElement('div');
      law.className = 'con-cardactions';
      law.innerHTML = '<div class="con-composer__actlaw"><div class="pcard"><div class="pcard__mech"></div></div></div>';
      document.body.appendChild(law);
      law.querySelectorAll<HTMLElement>('div').forEach((el) => {
        el.getBoundingClientRect = () => ({x: 100, y: 100, width: 200, height: 300, left: 100, top: 100, right: 300, bottom: 400, toJSON: () => ({})}) as DOMRect;
      });
      const COPIED = CardName.SEARCH_FOR_LIFE;
      actionPreviewStore.previews = {[COPIED]: {branches: [{index: 0, available: true, steps: [],
        effects: [{direction: 'cost', icon: 'megacredits', amount: 1}]}]}} as unknown as typeof actionPreviewStore.previews;
      const pick = {chosenCard: COPIED, nodeIndex: 0, composed: {branchIndex: 0, preResponses: [], optionResponse: undefined, stepResponses: []}};
      const played = async (copied: Record<string, number>): Promise<{bill: string, lines: Array<string>}> => {
        mountStandingCard();
        armPlayedHero(CardName.PROJECT_INSPECTION, true, {manualTableOpen: false, bill: {
          reward: {
            cause: [{channel: 'stock', resource: 'megacredits', amount: 6, direction: 'loss'}], reactions: [],
            known: addRailMoves({'stock:megacredits': -17}, copied),
          },
          targetSelector: '.con-cardactions .con-composer__actlaw',
        }});
        const before = seat(0, 0, 50, []);
        const after = seat(0, 0, 50 - 6 - 17 - 1, [CardName.PROJECT_INSPECTION]);
        detectPlayedHero(after);
        const said: Array<string> = [];
        const warn = console.warn;
        console.warn = (...args: Array<unknown>) => {
          said.push(args.map(String).join(' '));
        };
        try {
          await drive(runPlayedHero(after, before));
        } finally {
          console.warn = warn;
        }
        const {bill} = playedHeroState;
        seedPlayedHeroRewardHold(before, after);
        await drive(endPlayedHero());
        standing?.remove();
        return {bill, lines: said.filter((line) => line.startsWith('[story] untold token:law-bill'))};
      };
      try {
        const known = await played(repeatedActionMoves(pick));
        expect(known.bill, 'the token left the row').to.match(/^(flown|degraded)/);
        expect(known.lines.filter((line) => line.includes('mismatch'))).to.deep.eq([]);
        const blind = await played({});
        expect(blind.bill).to.eq('mismatch: stock:megacredits: expected -23, applied -24 [promised -6, known -17, others 0]');
        expect(blind.lines, 'untold, in every build').to.have.length(1);
        expect(blind.lines[0]).to.contain('mismatch, shown ticked — Project Inspection: ');
      } finally {
        law.remove();
        resetActionPreviews();
      }
    });

    /* The questions' gallery, 2026-12-26 (question 309): a page reloaded on the directors' verdict has no source card standing round it. */
    it('a verdict\'s price with its source card NOT standing goes into the card it pays for; with neither, it is untold', async () => {
      const slot = document.createElement('div');
      slot.className = 'spec-slot';
      slot.innerHTML = '<div class="pcard"><div class="pcard__mech"></div></div>';
      slot.querySelectorAll<HTMLElement>('div').forEach((el) => {
        el.getBoundingClientRect = () => ({x: 100, y: 100, width: 200, height: 300, left: 100, top: 100, right: 300, bottom: 400, toJSON: () => ({})}) as DOMRect;
      });
      const played = async (): Promise<Array<string>> => {
        mountStandingCard();
        armPlayedHero(CardName.PROJECT_INSPECTION, true, {manualTableOpen: false, bill: {
          reward: {cause: [{channel: 'stock', resource: 'megacredits', amount: 12, direction: 'loss'}], reactions: [], known: {}},
          targetSelector: '.con-cardactions .con-composer__actcardwrap',
          playedSelector: '.spec-slot .pcard',
        }});
        const before = seat(0, 0, 50, []);
        const after = seat(0, 0, 38, [CardName.PROJECT_INSPECTION]);
        detectPlayedHero(after);
        const said: Array<string> = [];
        const warn = console.warn;
        console.warn = (...args: Array<unknown>) => {
          said.push(args.map(String).join(' '));
        };
        try {
          await drive(runPlayedHero(after, before));
        } finally {
          console.warn = warn;
        }
        seedPlayedHeroRewardHold(before, after);
        await drive(endPlayedHero());
        standing?.remove();
        return said.filter((line) => line.includes('to take it in'));
      };
      expect(await played(), 'neither stands').to.have.length(1);
      document.body.appendChild(slot);
      try {
        expect(await played(), 'the card being played takes it').to.deep.eq([]);
      } finally {
        slot.remove();
      }
    });

    /*
     * #386 · #387 — THE ORDER IS THE TRANSPORT'S: the scheduled Autopilot (game 235003) and the first pass on the couch's
     * layout (48519209732 · 48571639010, game 240007) — «Soil Enrichment: the capsules — card-resource:microbe@Decomposers:
     * expected +2, applied +1». Soil Enrichment takes a microbe off the card the composer chose, Decomposers, and Decomposers
     * answers the play's Microbe and Plant tags: −1 and +2 on ONE counter. The answer's check counts the price as the play's
     * own move — but the price is SHIPPED first (the run, on the answer, before the gate opens) and the table's answer is
     * checked only in the commit's block after it. The shipment emptied what the check read: in this order the price was
     * never known, the check read +1 against +2, the answer ticked with no token and the book said it untold.
     */
    it('a price off a chosen card SHIPPED before the commit is still a known move when the table\'s answer is checked', async () => {
      mountStandingCard();
      const decomposers = CardName.DECOMPOSERS;
      const view = (megacredits: number, microbes: number, tableau: Array<CardName>): PlayerViewModel => {
        const seat = {megacredits, tableau: [{name: decomposers, resources: microbes}, ...tableau.map((n) => ({name: n}))]};
        return {id: 'p-blue', thisPlayer: seat, players: [seat], waitingFor: undefined} as unknown as PlayerViewModel;
      };
      armPlayedHero(CardName.SOIL_ENRICHMENT, true, {
        manualTableOpen: false,
        targetSpends: [{channel: 'card-resource', resource: 'microbe', amount: 1, targetCard: decomposers, direction: 'loss'}],
        reactions: [{spec: {channel: 'card-resource', resource: 'microbe', amount: 2, targetCard: decomposers}, tag: Tag.MICROBE}],
      });
      // −1 the play took, +2 the table answered: the counter moved by +1.
      const before = view(30, 3, []);
      const after = view(24, 4, [CardName.SOIL_ENRICHMENT]);
      expect(detectPlayedHero(after)).to.not.be.undefined;
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      try {
        await drive(runPlayedHero(after, before)); // the shipment beat: the price leaves first
        seedPlayedHeroRewardHold(before, after); // the commit's block: the table's answer is checked here
      } finally {
        console.warn = warn;
      }
      expect(playedHeroState.reactions, 'the answer is held — the shipped price is a known move beside it').eq('held');
      expect(said.filter((line) => line.startsWith('[story] untold token:played-answer')), 'no story untold').to.deep.eq([]);
      // …AND THE PRICE KNOWS THE ANSWER (the bottle's opening 500009, 2026-12-26): shipped before the commit, it asked only for
      // what the scene HELD — nothing yet — read 3 → 4 against «−1», and the microbe left Decomposers with no token.
      expect(playedHeroState.targetSpend, 'the price is checked beside the answer that is still to be told').to.not.match(/mismatch/);
      expect(said.filter((line) => /untold token:played-target-spend — mismatch/.test(line))).to.deep.eq([]);
      await drive(endPlayedHero());
      expect(playedHeroState.phase).to.eq('idle');
    });

    it('two prices off ONE card are read together: Psychrophiles pays for Soil Enrichment and gives its microbe', async () => {
      mountStandingCard();
      const holder = CardName.PSYCHROPHILES;
      const view = (microbes: number, tableau: Array<CardName>): PlayerViewModel => {
        const seat = {megacredits: 20, tableau: [{name: holder, resources: microbes}, ...tableau.map((n) => ({name: n}))]};
        return {id: 'p-blue', thisPlayer: seat, players: [seat], waitingFor: undefined} as unknown as PlayerViewModel;
      };
      const off = (amount: number): ResourceTransferSpec => ({channel: 'card-resource', resource: 'microbe', amount, targetCard: holder, direction: 'loss'});
      armPlayedHero(CardName.SOIL_ENRICHMENT, true, {
        manualTableOpen: false,
        targetSpends: [off(1)],
        price: {reward: {cause: [off(3)], reactions: [], known: {}}, units: ['microbes']},
      });
      const before = view(5, []);
      const after = view(1, [CardName.SOIL_ENRICHMENT]); // −3 paid, −1 taken
      expect(detectPlayedHero(after)).to.not.be.undefined;
      await drive(runPlayedHero(after, before));
      expect(playedHeroState.price, 'the payment knows what the play takes').to.not.match(/mismatch/);
      expect(playedHeroState.targetSpend, 'and the other way round').to.not.match(/mismatch/);
      await drive(endPlayedHero());
    });

    /* #387, the player's game 298000 — Decomposers played under EcoTec: +1 for its own tag, +1 the player's answer put on it. */
    it('what the player\'s answer laid on the same capsule is a known move: the holder\'s own answer is held, never refused', async () => {
      const decomposers = CardName.DECOMPOSERS;
      const view = (tableau: ReadonlyArray<{name: CardName, resources: number}>): PlayerViewModel => ({
        id: 'p-blue', thisPlayer: {megacredits: 30, tableau}, waitingFor: undefined,
      } as unknown as PlayerViewModel);
      const arm = (answered: boolean) => armPlayedHero(decomposers, true, {
        manualTableOpen: false,
        reactions: [{spec: {channel: 'card-resource', resource: 'microbe', amount: 1, targetCard: decomposers}, tag: Tag.MICROBE}],
        ...(answered ? {answeredGains: [{channel: 'card-resource' as const, resource: 'microbe', amount: 1, targetCard: decomposers}]} : {}),
      });
      const warn = console.warn;
      console.warn = () => {};
      try {
        mountStandingCard();
        for (const [answered, reads] of [[false, /^mismatch/], [true, /^held$/]] as const) {
          arm(answered);
          const after = view([{name: decomposers, resources: 2}]);
          expect(detectPlayedHero(after)).to.not.be.undefined;
          await drive(runPlayedHero(after, view([])));
          seedPlayedHeroRewardHold(view([]), after);
          expect(playedHeroState.reactions, answered ? 'known' : 'the control: unknown, the check refuses').to.match(reads);
          await drive(endPlayedHero());
        }
      } finally {
        console.warn = warn;
      }
    });

    /* The campaign's pilot, 2026-12-28 — Regolith Eaters under Pharmacy Union: the science tag takes a disease off it, the microbe tag lays one on. */
    it('what the table\'s own answers take off a card is known to the answer that lands on it', async () => {
      const union = CardName.PHARMACY_UNION;
      const view = (tableau: ReadonlyArray<{name: CardName, resources: number}>): PlayerViewModel => ({
        id: 'p-blue', thisPlayer: {megacredits: 30, tableau}, waitingFor: undefined,
      } as unknown as PlayerViewModel);
      const answer = (tag: Tag, direction: 'gain' | 'cost'): EffectForecastFact => ({
        id: tag, source: {kind: 'corporation', name: union, owner: 'blue', channel: 'card-played-by-any'}, certainty: 'exact', recipient: {kind: 'you'}, timing: 'before-card-choices',
        effects: [{direction, icon: 'disease', amount: 1, current: 1, resulting: direction === 'cost' ? 0 : 2, note: 'on this card'}], reasonTag: tag,
      } as unknown as EffectForecastFact);
      const facts = [answer(Tag.SCIENCE, 'cost'), answer(Tag.MICROBE, 'gain')];
      const warn = console.warn;
      console.warn = () => {};
      try {
        mountStandingCard();
        for (const [prices, reads] of [[[], /^mismatch/], [playCardReactionPrices(facts), /^held$/]] as const) {
          armPlayedHero(CardName.REGOLITH_EATERS, false, {manualTableOpen: false, reactions: playCardReactions(facts), answeredGains: prices});
          const before = view([{name: union, resources: 1}]);
          const after = view([{name: union, resources: 1}, {name: CardName.REGOLITH_EATERS, resources: 0}]);
          expect(detectPlayedHero(after)).to.not.be.undefined;
          await drive(runPlayedHero(after, before));
          seedPlayedHeroRewardHold(before, after);
          expect(playedHeroState.reactions, prices.length > 0 ? 'known' : 'the control: unknown, the check refuses').to.match(reads);
          await drive(endPlayedHero());
        }
      } finally {
        console.warn = warn;
      }
    });

    it('without the two views (a staged ceremony, a caller that has none) nothing ships', async () => {
      armPlayedHero(CardName.SHIPMENT_TO_EARTH, true, {manualTableOpen: false, spends: shipment()});
      expect(detectPlayedHero(viewWithTableau([CardName.SHIPMENT_TO_EARTH]))).to.not.be.undefined;
      await drive(runPlayedHero(viewWithTableau([CardName.SHIPMENT_TO_EARTH])));
      expect(playedHeroState.shipment).to.match(/^mismatch:/);
      expect(panelRewardHold.active).to.be.false;
      await drive(endPlayedHero());
    });

    it('an abort before the commit refunds the departure — the rows return to the truth, nothing stays held', async () => {
      mountStandingCard();
      armPlayedHero(CardName.SHIPMENT_TO_EARTH, true, {manualTableOpen: false, spends: shipment()});
      const before = seat(5, 4, 30, []);
      const after = seat(2, 1, 13, [CardName.SHIPMENT_TO_EARTH]);
      expect(detectPlayedHero(after)).to.not.be.undefined;
      const run = runPlayedHero(after, before);
      await until(() => heldStock('plants') === 3);
      expect(heldStock('plants'), 'the departure was held').to.eq(3);
      abortPlayedHero();
      await drive(run);
      expect(panelRewardHold.active).to.be.false;
      expect(heldStock('plants')).to.eq(0);
      expect(heldStock('steel')).to.eq(0);
      await settle(5);
      expect(playedHeroState.phase).to.eq('idle');
    });

    it('a play that takes nothing off the rail has no beat and no name', async () => {
      armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
      expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
      await drive(runPlayedHero(viewWithTableau([CardName.TREES]), viewWithTableau([])));
      expect(playedHeroState.shipment).to.eq('');
      expect(panelRewardHold.active).to.be.false;
      await drive(endPlayedHero());
    });

    it('a standing card nobody can measure ships nothing and says so (`no-source`)', async () => {
      armPlayedHero(CardName.SHIPMENT_TO_EARTH, true, {manualTableOpen: false, spends: shipment()});
      const before = seat(5, 4, 30, []);
      const after = seat(2, 1, 13, [CardName.SHIPMENT_TO_EARTH]);
      expect(detectPlayedHero(after)).to.not.be.undefined;
      await drive(runPlayedHero(after, before));
      expect(playedHeroState.shipment).to.eq('no-source');
      expect(panelRewardHold.active).to.be.false;
      seedPlayedHeroRewardHold(before, after);
      await drive(endPlayedHero());
    });

    it('the shipment phase is BEFORE the landing stage: the workspace stage stays in prewarm, nothing incoming yet', async () => {
      mountStandingCard();
      armPlayedHero(CardName.SHIPMENT_TO_EARTH, true, {manualTableOpen: false, host: 'workspace', spends: shipment()});
      const before = seat(5, 4, 30, []);
      const after = seat(2, 1, 13, [CardName.SHIPMENT_TO_EARTH]);
      expect(detectPlayedHero(after)).to.not.be.undefined;
      let sawShipping = false;
      let stageUpWhileShipping = false;
      let incomingWhileShipping: unknown = undefined;
      const stop = watch(() => playedHeroState.phase, (p) => {
        if (p === 'shipping') {
          sawShipping = true;
          stageUpWhileShipping = playedHeroLandingUp();
          incomingWhileShipping = playedHeroIncomingCard();
          expect(playedHeroLandingPrewarm(), 'the stage stays MOUNTED (prewarm) while the price leaves').to.be.true;
          expect(playedHeroHolding(), 'the beat holds the foreground').to.be.true;
        }
      }, {flush: 'sync'});
      try {
        await drive(runPlayedHero(after, before));
      } finally {
        stop();
      }
      expect(sawShipping, 'the beat published its phase').to.be.true;
      expect(stageUpWhileShipping, 'the landing stage is NOT up while the card still stands').to.be.false;
      expect(incomingWhileShipping, 'the tableau reserves no slot yet').to.be.undefined;
      seedPlayedHeroRewardHold(before, after);
      await drive(endPlayedHero());
    });
  });

  // ── the WORKSPACE host (the Card Play Workspace landing stage) ──────────
  describe('the workspace host', () => {
    it('NEVER opens the standalone table — the workspace stage owns the scene', async () => {
      armPlayedHero(CardName.TREES, false, {manualTableOpen: false, host: 'workspace'});
      expect(playedHeroState.host).to.eq('workspace');
      // The prewarm window: the embedded tableau mounts hidden during the
      // submit round trip; nothing presents yet.
      expect(playedHeroLandingPrewarm()).to.be.true;
      expect(playedHeroLandingUp()).to.be.false;
      expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
      await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
      // The external overlay NEVER opens for a workspace play — that is the
      // whole migration.
      expect(playedHeroState.tableOpen).to.be.false;
      expect(playedHeroLandingUp()).to.be.true;
      expect(playedHeroLandingPrewarm()).to.be.false;
      expect(playedHeroHolding()).to.be.true; // follow-up surfaces stay held
      const end = endPlayedHero();
      await settle(30);
      expect(playedHeroState.phase).to.eq('showing-result');
      skipPlayedHeroResult();
      await drive(end);
      expect(playedHeroState.tableOpen).to.be.false; // never, at any phase
      expect(playedHeroState.phase).to.eq('idle');
      expect(playedHeroState.host).to.eq('overlay'); // reset for the next arm
      expect(playedHeroLandingUp()).to.be.false;
    });

    /**
     * THE SETUP HAS LET GO WHEN THE CARD LEAVES ITS LIFT (FREEZE ZERO, stage 8 — `landingSetupRelease.ts`). The
     * composer starts the release when the stage rises (`preparing` / `lifting`); the scene ends it in the very task
     * it publishes the phase past the lift — an ORDER, never two clocks that happen to agree. The watcher below is
     * synchronous: it reads what the layer shows at the PUBLICATION, before any tick of the fade's own clock.
     */
    it('a setup still letting go is SETTLED in the task the scene leaves its lift — never a card in the air over it', async () => {
      const layer = document.createElement('div');
      document.body.appendChild(layer);
      const seen: Array<string> = [];
      const stop = watch(() => playedHeroState.phase, (phase) => {
        if (phase === 'lifting') {
          releaseSetupUnderLanding([layer]); // the composer's own moment (the stage is up)
        }
        if (phase === 'flying' || phase === 'landing') {
          seen.push(`${layer.style.visibility}|${layer.style.opacity}|${layer.hasAttribute(LANDING_SETUP_RELEASING_ATTR)}`);
        }
      }, {flush: 'sync'});
      try {
        armPlayedHero(CardName.TREES, false, {manualTableOpen: false, host: 'workspace'});
        expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
        await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
        expect(seen.length, 'the scene left its lift').to.be.greaterThan(0);
        expect(seen[0], 'hidden — and no longer «releasing» — at the very publication of the phase past the lift').to.eq('hidden|0|false');
      } finally {
        stop();
        restoreSetupAfterLanding([layer]);
        layer.remove();
      }
    });

    /**
     * THE DESTINATION IS THE ANSWER'S (FREEZE ZERO stage 8 — box game 3021, CI game 594): the card lifts only after the
     * server has answered, so the host may name its landing place from the answer — a draw the press could not know
     * lands the card in the start's effect-source seat in one flight. Asked ONCE, with the answer and the view it
     * replaces, before the card leaves its armed pose; an arm that never got an answer forgets the question.
     */
    it('the arm\'s question to the ANSWER about its landing is asked once, with the answer, before the card lifts', async () => {
      const asked: Array<string> = [];
      const answer = viewWithTableau([CardName.TREES]);
      const before = viewWithTableau([]);
      armPlayedHero(CardName.TREES, false, {
        manualTableOpen: false, host: 'workspace',
        landingByAnswer: (a, b) => {
          asked.push(`${a === answer}|${b === before}|${playedHeroState.phase}`);
          return undefined;
        },
      });
      expect(asked, 'never at the arm — the press only guesses').to.deep.eq([]);
      expect(detectPlayedHero(answer)).to.not.be.undefined;
      await drive(runPlayedHero(answer, before));
      expect(asked, 'once, with the answer and the view it replaces, while the card still stands armed').to.deep.eq(['true|true|armed']);
      const end = endPlayedHero();
      await settle(30);
      skipPlayedHeroResult();
      await drive(end);
      expect(asked, 'never again for the same transaction').to.have.length(1);

      // An arm the server refused is never asked — its question goes with the abort.
      armPlayedHero(CardName.TREES, false, {manualTableOpen: false, host: 'workspace', landingByAnswer: () => {
        asked.push('refused');
        return undefined;
      }});
      expect(detectPlayedHero(viewWithTableau([]))).to.be.undefined;
      await drive(runPlayedHero(viewWithTableau([])));
      expect(asked, 'the refused arm asked nothing').to.have.length(1);
    });

    /**
     * THE HAND-OVER PLACE STANDS (FREEZE ZERO stage 8 — the seat every campaign merge and every answer-seated play
     * lands in): the start's effect-source seat stands in the embed zone, whose entry (opacity 0 → 1, a rise) begins at
     * the step's presenting edge — a tick before the hero's reveal. Revealed then, the card was painted at ~0.2 and
     * still short of its rest when the proxy went two frames later (`start-effect-flow-probe`'s own measure): a dip
     * and a settle, where two identical frames were owed. The reveal waits for the place's own motion to END — the
     * proxy standing on the place meanwhile, the only picture of the card.
     */
    it('THE HAND-OVER PLACE STANDS — the card is revealed in its seat only once the zone around it has ended its entry', async () => {
      const box = (x: number) => ({left: x, top: 60, width: 120, height: 168, right: x + 120, bottom: 228, x, y: 60, toJSON: () => ({})}) as DOMRect;
      const source = document.createElement('div');
      source.setAttribute('data-hero-source', '');
      source.getBoundingClientRect = () => box(40);
      const zone = document.createElement('div');
      const seat = document.createElement('div');
      seat.setAttribute('data-hero-seat', '');
      seat.getBoundingClientRect = () => box(400);
      zone.appendChild(seat);
      const proxy = document.createElement('div');
      proxy.getBoundingClientRect = () => box(400); // the proxy stands where it landed: on the seat's rest
      document.body.append(source, zone, proxy);
      // THE ZONE'S ENTRY — a live CSS animation that fades and raises the place the card lands in, ending on its clock.
      let entryEnds: () => void = () => undefined;
      const entry = {
        playState: 'running',
        effect: {
          getKeyframes: () => [{opacity: '0', transform: 'translateY(7px)'}, {opacity: '1', transform: 'none'}],
          getTiming: () => ({iterations: 1}),
        },
        finished: new Promise<void>((resolve) => {
          entryEnds = resolve;
        }),
      };
      let entering = true;
      (zone as unknown as {getAnimations: () => Array<unknown>}).getAnimations = () => (entering ? [entry] : []);
      const offStage = registerPlayedHeroStage({els: () => ({proxy, flip: undefined, shade: undefined, sweep: undefined})});
      // The flight's motions run to their ends on their own clock — the motion clock's frames (jsdom paints nothing).
      try {
        armPlayedHero(CardName.TREES, false, {
          manualTableOpen: false, host: 'workspace', sourceSelector: '[data-hero-source]', targetSelector: '[data-hero-seat]',
        });
        expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
        await drive(runPlayedHero(viewWithTableau([CardName.TREES])));
        expect(playedHeroState.proxy, 'the card flew — its proxy stands on the seat').to.not.be.undefined;
        const end = endPlayedHero();
        await until(() => playedHeroState.phase === 'committing');
        await settle(150);
        expect(playedHeroState.revealed, 'not revealed while the place it lands in still rises out of transparency').to.be.false;
        expect(playedHeroState.proxy, 'the proxy stays the one picture of the card').to.not.be.undefined;
        // The zone's entry ends on its own clock — and only then is the card handed over.
        entering = false;
        entryEnds();
        await until(() => playedHeroState.revealed);
        expect(playedHeroState.revealed, 'revealed in a place that stands').to.be.true;
        await until(() => playedHeroState.phase === 'showing-result');
        skipPlayedHeroResult();
        await drive(end);
        expect(playedHeroState.phase).to.eq('idle');
      } finally {
        offStage();
        source.remove();
        zone.remove();
        proxy.remove();
      }
    });

    /*
     * THE LANDING PLACE IS ASKED FOR ON THE KERNEL'S CLOCK (FREEZE ZERO, stage 3 — every wait bounded and owned). The
     * prewarm's look and the flight's ask were loops of the kernel's frames against a deadline of the WALL's clock — two
     * clocks: where the wall stood still the lifted card stayed in the air for ever. Here the wall stands still and only
     * the kernel's clock moves — the ask still ends where its budget says: the arm's 1.6 s, then the flight's 320 ms
     * floor, the card dissolving where it stands and the line said once. And a place that came and measured no slot
     * ended the ask by its ANSWER: the line says that, not «did not come in <the budget>».
     */
    describe('the landing place is asked for on the kernel\'s clock — the wall\'s may stand still', () => {
      const box = (x: number) => ({left: x, top: 60, width: 120, height: 168, right: x + 120, bottom: 228, x, y: 60, toJSON: () => ({})}) as DOMRect;
      let source: HTMLElement;
      let proxy: HTMLElement;
      let offStage: () => void = () => {};
      let warns: Array<string>;
      const ownWarn = console.warn;
      const ownNow = Date.now;

      beforeEach(() => {
        source = document.createElement('div');
        source.setAttribute('data-hero-source', '');
        source.getBoundingClientRect = () => box(40);
        proxy = document.createElement('div');
        proxy.getBoundingClientRect = () => box(40);
        document.body.append(source, proxy);
        offStage = registerPlayedHeroStage({els: () => ({proxy, flip: undefined, shade: undefined, sweep: undefined})});
        warns = [];
        console.warn = (...args: Array<unknown>) => {
          warns.push(args.map(String).join(' '));
        };
        const frozen = ownNow();
        Date.now = () => frozen;
      });
      afterEach(() => {
        Date.now = ownNow;
        console.warn = ownWarn;
        offStage();
        source.remove();
        proxy.remove();
      });

      const targetLines = () => warns.filter((w) => w.startsWith('[wait-graph] ceiling played-hero:target'));

      it('a seat that never stands: the ask ends at the arm\'s budget and the flight\'s floor, the card dissolves in place', async () => {
        const armedAt = motion.now();
        armPlayedHero(CardName.TREES, false, {
          manualTableOpen: false, host: 'workspace', sourceSelector: '[data-hero-source]', targetSelector: '[data-hero-nowhere]',
        });
        expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
        void runPlayedHero(viewWithTableau([CardName.TREES]));
        await until(() => playedHeroState.awaitingTarget, 1000);
        expect(playedHeroState.proxy, 'premise: the card lifted and waits in the air for its place').to.not.be.undefined;
        await until(() => playedHeroState.phase === 'landing', 2600);
        expect(motion.now() - armedAt, 'the arm\'s 1.6 s, then the flight\'s 320 ms floor — on the kernel\'s clock').to.be.within(1920, 1920 + 3 * 16);
        expect(playedHeroState.awaitingTarget, 'the card waits for its place no more').to.be.false;
        expect(targetLines(), 'said once — by the flight\'s ask, never by the prewarm\'s guess').to.have.length(1);
        expect(targetLines()[0]).to.include('«a measurable landing slot for the card» did not come in 320 ms — the wait ended on its ceiling');
      });

      it('a place that came and measured no slot: the line names the answer, and the node\'s bound kept the place\'s own measure', async () => {
        const offPlace = providePlayedHeroTarget(() => Promise.resolve(undefined), () => undefined);
        try {
          armPlayedHero(CardName.TREES, false, {manualTableOpen: false, host: 'workspace', sourceSelector: '[data-hero-source]'});
          expect(detectPlayedHero(viewWithTableau([CardName.TREES]))).to.not.be.undefined;
          void runPlayedHero(viewWithTableau([CardName.TREES]));
          await until(() => playedHeroState.phase === 'landing', 2000);
          expect(targetLines(), 'said once').to.have.length(1);
          expect(targetLines()[0]).to.include('did not come in 0 ms — the wait ended on its ceiling: the landing place came and measured no slot; its bound is 1500 ms');
        } finally {
          offPlace();
        }
      });
    });

    it('the default host is the overlay — every existing arm is untouched', () => {
      armPlayedHero(CardName.TREES, false, {manualTableOpen: false});
      expect(playedHeroState.host).to.eq('overlay');
      expect(playedHeroLandingPrewarm()).to.be.false;
    });

    it('a play the server refused resets the host with the failure', async () => {
      armPlayedHero(CardName.TREES, false, {manualTableOpen: false, host: 'workspace'});
      expect(detectPlayedHero(viewWithTableau([]))).to.be.undefined; // refused
      expect(playedHeroLandingUp()).to.be.false; // the stage retracts at once
      await settle(5);
      expect(playedHeroState.host).to.eq('overlay');
      expect(playedHeroState.phase).to.eq('idle');
    });

    it('EFFECT RESOLUTION: a card target emerges → receives → settles, strictly after the dock', async () => {
      const calls: Array<string> = [];
      const unregister = provideReceivingEffectHooks({
        emergeTarget: async (c) => {
          calls.push(`emerge:${c}`);
        },
        settleTarget: async (c) => {
          calls.push(`settle:${c}`);
        },
      });
      try {
        armPlayedHero(CardName.LOCAL_HEAT_TRAPPING, true, {manualTableOpen: false, host: 'workspace', rewards: [
          {channel: 'card-resource', resource: 'animal', amount: 2, targetCard: CardName.BIRDS},
          {channel: 'stock', resource: 'heat', amount: 1},
        ]});
        expect(playedHeroCardTargets()).to.deep.eq([CardName.BIRDS]); // prewarm data
        expect(detectPlayedHero(viewWithTableau([CardName.LOCAL_HEAT_TRAPPING]))).to.not.be.undefined;
        await drive(runPlayedHero(viewWithTableau([CardName.LOCAL_HEAT_TRAPPING])));
        expect(calls, 'nothing delivers before the dock').to.be.empty;
        const end = endPlayedHero();
        // The READ beat + the degraded (geometry-less) transfers — waited for by
        // their own observable, the second hook call.
        await until(() => calls.length >= 2);
        skipPlayedHeroResult();
        await drive(end);
        expect(calls).to.deep.eq([`emerge:${CardName.BIRDS}`, `settle:${CardName.BIRDS}`]);
        expect(playedHeroState.phase).to.eq('idle');
      } finally {
        unregister();
      }
    });

    /*
     * A PLAY ABORTED WHILE ITS REWARD BEAT STANDS IN A TARGET'S STEP (FREEZE ZERO, stage 3 — every wait bounded and
     * owned). The beat awaits each receive step (the target emerges, is paid, goes home) on the receiving stage's own
     * moves, and the abort reached none of them: the step's receive scene stood on stage (its notification hold with it)
     * and the hero's end stood behind it until the stage's move settled by itself — on a page that does not paint, when
     * GSAP's clock moved again. The stage's move here is such a move: it settles only when the row lets it go.
     */
    it('a play ABORTED while a target emerges ends its reward beat at once — and the receive scene it put on stage', async () => {
      let emerging = false;
      let letGo: () => void = () => {};
      const unregister = provideReceivingEffectHooks({
        emergeTarget: () => {
          emerging = true;
          return new Promise<void>((resolve) => {
            letGo = resolve;
          });
        },
        settleTarget: async () => {},
      });
      try {
        armPlayedHero(CardName.LOCAL_HEAT_TRAPPING, true, {manualTableOpen: false, host: 'workspace', rewards: [
          {channel: 'card-resource', resource: 'animal', amount: 2, targetCard: CardName.BIRDS},
        ]});
        expect(detectPlayedHero(viewWithTableau([CardName.LOCAL_HEAT_TRAPPING])), 'premise: the play landed').to.not.be.undefined;
        await drive(runPlayedHero(viewWithTableau([CardName.LOCAL_HEAT_TRAPPING])));
        let ended = false;
        void endPlayedHero().then(() => {
          ended = true;
        });
        await until(() => emerging);
        expect({emerging, receiving: cardReceiveActive(), ended}, 'premise: the beat stands in the target\'s emergence, its scene on stage')
          .to.deep.eq({emerging: true, receiving: true, ended: false});

        abortPlayedHero();
        await until(() => ended, 1000);

        expect({ended, receiving: cardReceiveActive()}, 'the abort ends the beat and its scene — never waits for the stage\'s move')
          .to.deep.eq({ended: true, receiving: false});
      } finally {
        letGo();
        unregister();
      }
    });

    it('the OVERLAY host never drives the hooks — its classic single wave stays', async () => {
      const calls: Array<string> = [];
      const unregister = provideReceivingEffectHooks({
        emergeTarget: async (c) => {
          calls.push(`emerge:${c}`);
        },
        settleTarget: async (c) => {
          calls.push(`settle:${c}`);
        },
      });
      try {
        armPlayedHero(CardName.LOCAL_HEAT_TRAPPING, true, {manualTableOpen: false, rewards: [
          {channel: 'card-resource', resource: 'animal', amount: 2, targetCard: CardName.BIRDS},
        ]});
        expect(detectPlayedHero(viewWithTableau([CardName.LOCAL_HEAT_TRAPPING]))).to.not.be.undefined;
        await drive(runPlayedHero(viewWithTableau([CardName.LOCAL_HEAT_TRAPPING])));
        const end = endPlayedHero();
        await settle(700);
        skipPlayedHeroResult();
        await drive(end);
        expect(calls).to.be.empty;
      } finally {
        unregister();
      }
    });
  });
});

/*
 * THE LANDING PLACES ARE A STACK (2026-11-23). Three surfaces provide the hero's landing place — the start's
 * «РАЗЫГРАНО» shelf for its whole life, the table's overlay and a composer's receiving stage for one scene each. In
 * ONE slot the second wrote over the first, and leaving it took the slot with it: after a play from the hand hosted
 * inside the start (Eccentric Sponsor's project) the shelf's place was gone for the rest of the opening, and the next
 * prelude had nowhere to land — it hung, then dissolved where it stood.
 */
describe('consolePlayedHero — the landing places are a stack', () => {
  const place = () => Promise.resolve({x: 0, y: 0, w: 100, h: 140});

  it('a provider that leaves gives the front back to the one that stood before it', () => {
    const before = playedHeroTargetCount();
    const shelf = providePlayedHeroTarget(place);
    const stage = providePlayedHeroTarget(place);
    expect(playedHeroTargetCount()).to.eq(before + 2);
    // The scene's stage leaves: the shelf still stands (in one slot it was gone with the stage).
    stage();
    expect(playedHeroTargetCount()).to.eq(before + 1);
    // …and leaving twice takes nobody else's place.
    stage();
    expect(playedHeroTargetCount()).to.eq(before + 1);
    shelf();
    expect(playedHeroTargetCount()).to.eq(before);
  });

  it('the FIRST may leave while the second stands — each takes only its own', () => {
    const before = playedHeroTargetCount();
    const shelf = providePlayedHeroTarget(place);
    const stage = providePlayedHeroTarget(place);
    shelf();
    expect(playedHeroTargetCount()).to.eq(before + 1);
    stage();
    expect(playedHeroTargetCount()).to.eq(before);
  });
});
