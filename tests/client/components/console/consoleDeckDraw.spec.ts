import {expect} from 'chai';
import {
  abortDeckDraw, armDeckDraw, DECK_DRAW_STAGE_CEILING_MS, deckDrawDealing, deckDrawHolds, deckDrawHoldingSingleZoom, deckDrawState,
  deckDrawVerdict, deckDrawZoomOriginEl, endDeckDraw, isDeckDrawActive, isDeckDrawForeign,
  isDeckDrawSource, isDeckDrawStaged, markDeckCardDrawn, markDeckDrawDealing, markDeckDrawDiscarded, markDeckDrawStageReady,
  markDeckDrawZoomReady, noteDeckDrawForeign, registerDeckDrawHandle, registerDeckDrawZoomOrigin,
  releaseDeckDrawSeed, resetDeckDraw, seedDeckDrawHold, setDeckDrawPhase,
} from '@/client/console/deckDraw/consoleDeckDraw';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {displayedDeckSize, holdDeckDisplay, isDeckDisplayHeld, isDeckDisplaySeeded} from '@/client/console/consoleDeckDisplay';
import {drawnCardsState, reconcileDrawnCards} from '@/client/components/drawnCards/drawnCardsState';
import {claimWorkspaceOutcome, markWorkspaceOutcomeArrivalFlown, markWorkspaceOutcomePresenting, releaseWorkspaceOutcome, workspaceOutcomeArrivalPending} from '@/client/console/consoleWorkspaceOutcome';
import {batchStillArrives} from '@/client/console/cardScene/batchArrival';
import type {PlayerViewModel} from '@/common/models/PlayerModel';
import type {CardDrawRevealModel} from '@/common/models/CardDrawRevealModel';
import {CardName} from '@/common/cards/CardName';
import {ColonyName} from '@/common/colonies/ColonyName';

/**
 * The deck-draw controller: the gates the scene rests on. The two that must
 * never break are (1) the reveal modal cannot exist while cards are still
 * coming off the deck, and (2) every exit — clean or aborted — releases every
 * gate, so a stalled animation can never strand the reveal.
 */
describe('consoleDeckDraw', () => {
  const arm = (id = 1, hasDiscards = true, preDraw = 180) =>
    armDeckDraw(id, {hasDiscards, preDrawSize: preDraw, reducedMotion: false});

  afterEach(() => {
    resetDeckDraw();
  });

  describe('source ownership — the two scenes can never claim one batch', () => {
    it('claims the batches whose cards came off the deck', () => {
      expect(isDeckDrawSource({type: 'card', cardName: 'Acquired Space Agency' as never})).to.eq(true);
      expect(isDeckDrawSource({type: 'colony', colonyName: 'Luna' as never})).to.eq(true);
      expect(isDeckDrawSource({type: 'other'})).to.eq(true);
      expect(isDeckDrawSource(undefined)).to.eq(true);
    });

    it('leaves the board card-bonus sources alone (that cover lifts off a cell / a marker)', () => {
      expect(isDeckDrawSource({type: 'tile'})).to.eq(false);
      expect(isDeckDrawSource({type: 'globalParameter', parameter: 'venus' as never})).to.eq(false);
    });
  });

  describe('arm', () => {
    it('closes the gates synchronously and claims the batch', () => {
      expect(arm(7)).to.eq(true);
      expect(isDeckDrawActive()).to.eq(true);
      expect(deckDrawState.phase).to.eq('search');
      expect(isDeckDrawStaged(7)).to.eq(true);
      expect(isDeckDrawStaged(8)).to.eq(false);
    });

    it('holds the deck counter at the PRE-DRAW size — the server already dropped it', () => {
      arm(1, true, 180);
      expect(isDeckDisplayHeld()).to.eq(true);
      // The authoritative value is already 176; the player still sees 180.
      expect(displayedDeckSize(176)).to.eq(180);
    });

    it('one scene at a time — a second batch never interrupts a live one', () => {
      expect(arm(1)).to.eq(true);
      expect(arm(2)).to.eq(false);
      expect(isDeckDrawStaged(1)).to.eq(true);
    });
  });

  describe('the reveal-mount hold', () => {
    it('withholds the modal while cards are coming off the deck', () => {
      arm();
      expect(deckDrawHolds()).to.eq(true);
      setDeckDrawPhase('settle');
      expect(deckDrawHolds()).to.eq(true);
    });

    it('releases it at assemble — the modal mounts veiled so its slots can be measured', () => {
      arm();
      setDeckDrawPhase('assemble');
      expect(deckDrawHolds()).to.eq(false);
      setDeckDrawPhase('frame');
      expect(deckDrawHolds()).to.eq(false);
      setDeckDrawPhase('handoff');
      expect(deckDrawHolds()).to.eq(false);
    });

    it('never holds while idle (desktop / no scene)', () => {
      expect(deckDrawHolds()).to.eq(false);
    });
  });

  describe('the counter ticks with the cards physically leaving', () => {
    it('follows each peel-off, then releases to the server truth at the end', () => {
      arm(1, true, 180);
      markDeckCardDrawn(179);
      expect(displayedDeckSize(176)).to.eq(179);
      markDeckCardDrawn(178);
      expect(displayedDeckSize(176)).to.eq(178);
      endDeckDraw();
      expect(isDeckDisplayHeld()).to.eq(false);
      expect(displayedDeckSize(176)).to.eq(176);
    });

    it('a dead scene can never move the counter (zombie-safe)', () => {
      arm(1, true, 180);
      endDeckDraw();
      markDeckCardDrawn(10);
      expect(isDeckDisplayHeld()).to.eq(false);
    });
  });

  describe('the tray count', () => {
    it('grows one card at a time, as each lands', () => {
      arm();
      expect(deckDrawState.trayCount).to.eq(0);
      markDeckDrawDiscarded();
      markDeckDrawDiscarded();
      expect(deckDrawState.trayCount).to.eq(2);
    });

    it('a plain draw has no discards to tray', () => {
      arm(1, false);
      expect(deckDrawState.hasDiscards).to.eq(false);
    });

    it('a dead scene never grows the tray', () => {
      arm();
      endDeckDraw();
      markDeckDrawDiscarded();
      expect(deckDrawState.trayCount).to.eq(0);
    });
  });

  describe('single-card handoff — the viewer lifts the card that flew', () => {
    it('holds the fullscreen auto-open while the card is still travelling', () => {
      arm(3);
      expect(deckDrawHoldingSingleZoom(3)).to.eq(true);
      // Another batch's reveal is never held by our scene.
      expect(deckDrawHoldingSingleZoom(4)).to.eq(false);
    });

    it('releases it the moment the card stands in the hold zone', () => {
      arm(3);
      markDeckDrawZoomReady();
      expect(deckDrawHoldingSingleZoom(3)).to.eq(false);
    });

    it('resolves the flown proxy as the viewer\'s physical origin', () => {
      const proxy = {} as HTMLElement;
      registerDeckDrawZoomOrigin(() => proxy);
      expect(deckDrawZoomOriginEl()).to.eq(proxy);
      registerDeckDrawZoomOrigin(undefined);
      expect(deckDrawZoomOriginEl()).to.eq(null);
    });

    it('an abort releases the held auto-open — the reveal can never be stranded', () => {
      arm(3);
      abortDeckDraw();
      expect(deckDrawHoldingSingleZoom(3)).to.eq(false);
      expect(deckDrawZoomOriginEl()).to.eq(null);
    });

    it('a fresh scene re-arms the hold', () => {
      arm(3);
      markDeckDrawZoomReady();
      endDeckDraw();
      arm(4);
      expect(deckDrawHoldingSingleZoom(4)).to.eq(true);
    });
  });

  describe('exits always release every gate', () => {
    it('a clean end keeps the staged id — the modal must not replay its entrance', () => {
      arm(5);
      endDeckDraw();
      expect(isDeckDrawActive()).to.eq(false);
      expect(deckDrawHolds()).to.eq(false);
      expect(isDeckDrawStaged(5)).to.eq(true);
    });

    it('an abort unveils the reveal immediately — it can never be left invisible', () => {
      arm(5);
      abortDeckDraw();
      expect(isDeckDrawActive()).to.eq(false);
      expect(deckDrawHolds()).to.eq(false);
      // Staging dropped → the overlay stops suppressing itself and shows.
      expect(isDeckDrawStaged(5)).to.eq(false);
      expect(isDeckDisplayHeld()).to.eq(false);
    });

    it('an abort tears the live scene down through the registered handle', () => {
      let aborted = 0;
      arm();
      registerDeckDrawHandle({abort: () => aborted++});
      abortDeckDraw();
      expect(aborted).to.eq(1);
    });

    /*
     * THE PILOTS' MEASURE of 2026-12-28 (one play in two of a page whose deck has no place to deal from): the scene gave up, the cards stood open in the hand's
     * workspace with «A Take card» lit — and the claim's gate took every press until its own backstop, five seconds later.
     */
    it('a claimed batch whose scene gave up can be taken at once — unless the workspace deals it itself', () => {
      const deal = (host: 'hand' | 'card-actions'): void => {
        reconcileDrawnCards([{id: 9, cards: [{name: CardName.ANTS}], source: {type: 'card', cardName: CardName.RESEARCH}}] as never);
        claimWorkspaceOutcome(host, CardName.RESEARCH, ['draw']);
        markWorkspaceOutcomePresenting();
        arm(9);
        expect(workspaceOutcomeArrivalPending(), 'the premise: the stage waits for its cards').to.eq(true);
        abortDeckDraw({kind: 'given-up', why: 'no-deck-anchor'});
      };
      try {
        deal('hand');
        expect(workspaceOutcomeArrivalPending(), 'they stand there').to.eq(false);
        releaseWorkspaceOutcome('spec', {force: true});
        deal('card-actions');
        expect(workspaceOutcomeArrivalPending(), 'the composer\'s own flight says when').to.eq(true);
      } finally {
        releaseWorkspaceOutcome('spec', {force: true});
        drawnCardsState.events = [];
      }
    });

    /* …AND BY A CLAIM TAKEN AFTERWARDS (2026-12-29, a draw made on another device while the opening stood): the start heard nothing of the scene, and its bar was out. */
    it('a batch claimed after its scene gave up has arrived all the same — for the stage and for the bar', () => {
      const batch = {id: 9, cards: [{name: CardName.ANTS}], source: {type: 'card', cardName: CardName.RESEARCH}};
      const late = (host: 'start' | 'card-actions'): boolean => {
        reconcileDrawnCards([batch] as never);
        arm(9);
        abortDeckDraw({kind: 'given-up', why: 'no-deck-anchor'});
        claimWorkspaceOutcome(host, CardName.RESEARCH, ['draw']);
        markWorkspaceOutcomePresenting();
        expect(workspaceOutcomeArrivalPending(), 'the premise: the claim itself has heard of no landing').to.eq(true);
        return batchStillArrives(batch as never);
      };
      try {
        expect(late('start'), 'the cards lie there').to.eq(false);
        releaseWorkspaceOutcome('spec', {force: true});
        expect(late('card-actions'), 'the composer\'s own flight says when').to.eq(true);
        expect(batchStillArrives({...batch, id: 10} as never), 'a batch no scene has decided about').to.eq(true);
      } finally {
        releaseWorkspaceOutcome('spec', {force: true});
        drawnCardsState.events = [];
      }
    });

    it('abort is idempotent and safe with no scene', () => {
      abortDeckDraw();
      arm();
      abortDeckDraw();
      abortDeckDraw();
      expect(isDeckDrawActive()).to.eq(false);
    });

    it('a phase change after the scene died is ignored', () => {
      arm();
      abortDeckDraw();
      setDeckDrawPhase('frame');
      expect(deckDrawState.phase).to.eq('idle');
    });

    it('a fresh arm supersedes the previous batch memory', () => {
      arm(1);
      endDeckDraw();
      expect(isDeckDrawStaged(1)).to.eq(true);
      arm(2);
      expect(isDeckDrawStaged(2)).to.eq(true);
      expect(isDeckDrawStaged(1)).to.eq(false);
    });
  });

  /**
   * WHOSE ARRIVAL IS IT — the entry decision, and the one property that makes
   * it safe: ownership is decided ONCE PER BATCH and can only harden.
   *
   * THE BUG THIS EXISTS FOR. Every «not ours» answer is derived from something
   * LIVE, and a reveal batch outlives all of them — it stays
   * `currentRevealEvent()` until the last card has been taken, while the
   * workspace that owns it deliberately drops its claim ONE TICK EARLIER
   * (`result-detached`: the card lifts, the frame folds under it). In that one
   * window a batch that had already been dealt, landed and read looked unowned
   * — so the scene dealt it again: the HUD counter jumped back up to the
   * pre-draw number, a second «−1» chip fired, and a ghost card flew off the
   * pile across the take that was already in the air.
   */
  describe('ownership is decided once and only hardens', () => {
    const own = (eventId: number, foreign: boolean, waiting = false) =>
      deckDrawVerdict({eventId, foreign, waiting});

    it('claims a batch nobody else is flying', () => {
      expect(own(9, false)).to.deep.eq({kind: 'claim', eventId: 9});
    });

    it('hands a foreign batch back — and REMEMBERS it, so an owner letting go cannot re-open the door', () => {
      // The workspace's own execution beat is flying batch 9.
      expect(own(9, true)).to.deep.eq({kind: 'foreign', eventId: 9});
      noteDeckDrawForeign(9);
      expect(isDeckDrawForeign(9)).to.eq(true);
      // The take: the claim is released one tick before the batch is dismissed.
      // The live answer is now «nobody owns it» — the memory is what holds.
      expect(own(9, false)).to.deep.eq({kind: 'foreign', eventId: 9});
      // …and only for THAT batch: the next draw is still ours.
      expect(own(10, false)).to.deep.eq({kind: 'claim', eventId: 10});
    });

    it('never remembers a WAITING batch — «not yet» must stay re-askable', () => {
      // A foreign trade's owner bonus behind its mandatory announce.
      expect(own(11, false, true)).to.eq(undefined);
      expect(isDeckDrawForeign(11)).to.eq(false);
      // The door opened — the scene serves it.
      expect(own(11, false)).to.deep.eq({kind: 'claim', eventId: 11});
    });

    it('decides ownership BEFORE «are we busy» — a batch arriving mid-scene is still recorded as theirs', () => {
      arm(1);
      expect(own(2, true)).to.deep.eq({kind: 'foreign', eventId: 2});
      noteDeckDrawForeign(2);
      endDeckDraw();
      // The scene is free now, and the claim that made batch 2 foreign is gone.
      expect(own(2, false)).to.deep.eq({kind: 'foreign', eventId: 2});
    });

    it('one scene at a time, and a finished scene never re-arms its own batch', () => {
      arm(3);
      expect(own(4, false)).to.eq(undefined);
      endDeckDraw();
      // 3 is this scene's own, finished batch — the reveal is still on screen.
      expect(own(3, false)).to.eq(undefined);
      expect(own(4, false)).to.deep.eq({kind: 'claim', eventId: 4});
    });

    it('nothing on screen is nothing to do', () => {
      expect(deckDrawVerdict(undefined)).to.eq(undefined);
    });

    /**
     * THE BLINKING REVEAL (FREEZE ZERO · `liveness/oscillating`, 2026-11-17). An abort clears the staging — it must,
     * the overlay unveils on it — and the staging was all that said «this batch has had its scene». So a batch the
     * scene had just given up on was claimed again, the arm closed the reveal's gate again, the scene found the same
     * reason to abort again: the reveal band up for a quarter of a second every second or two, for as long as the
     * batch stood untaken.
     */
    it('a batch the scene GAVE UP on is never claimed again — an abort decides the batch too', () => {
      expect(own(5, false)).to.deep.eq({kind: 'claim', eventId: 5});
      arm(5);
      expect(deckDrawHolds()).to.eq(true);
      // No deck anchor to deal from, a deal that could not start, a stall: the scene gives the batch up.
      abortDeckDraw();
      expect(isDeckDrawStaged(5)).to.eq(false);
      expect(deckDrawHolds()).to.eq(false);
      // The reveal is still on screen, untaken — and it is the stock modal's now, for good.
      expect(own(5, false)).to.eq(undefined);
      expect(own(5, false)).to.eq(undefined);
      // …for THAT batch only: the next draw gets its scene.
      expect(own(6, false)).to.deep.eq({kind: 'claim', eventId: 6});
    });

    it('a clean end and a given-up batch are both final; only a full reset forgets', () => {
      arm(8);
      abortDeckDraw();
      arm(9);
      endDeckDraw();
      expect(own(8, false)).to.eq(undefined);
      expect(own(9, false)).to.eq(undefined);
      resetDeckDraw();
      expect(own(8, false)).to.deep.eq({kind: 'claim', eventId: 8});
    });

    it('the memory is bounded and survives every exit but a full reset', () => {
      for (let id = 100; id < 120; id++) {
        noteDeckDrawForeign(id);
      }
      // Only the recent batches are kept — the old ones can no longer be asked
      // about (their reveals are long gone).
      expect(isDeckDrawForeign(119)).to.eq(true);
      expect(isDeckDrawForeign(100)).to.eq(false);
      arm(119);
      abortDeckDraw();
      expect(isDeckDrawForeign(119)).to.eq(true);
      resetDeckDraw();
      expect(isDeckDrawForeign(119)).to.eq(false);
    });
  });

  /**
   * PL-088 — THE APPLY-BLOCK SEED. A response that drew cards off the deck
   * commits the smaller count in the same block the batch arrives in; the
   * scene's own hold comes a render later. Seeded with the commit, the
   * pre-draw number never leaves the counter (no «+N» flip back up).
   */
  describe('the apply-block seed (PL-088)', () => {
    const view = (deckSize: number, reveals: Array<Partial<CardDrawRevealModel>>): PlayerViewModel =>
      ({id: 'p1', game: {deckSize}, cardDrawReveals: reveals}) as unknown as PlayerViewModel;
    const batch = (id: number, cards: number, revealed?: number, source?: CardDrawRevealModel['source']): Partial<CardDrawRevealModel> => ({
      id, source: source ?? {type: 'card', cardName: 'Red Tech Convention' as never},
      cards: Array.from({length: cards}, () => ({name: 'x'})) as never,
      sequence: revealed === undefined ? undefined : Array.from({length: revealed}, (_, i) => ({card: {name: 'x'}, matched: i < cards})) as never,
    });

    it('a NEW deck batch keeps every card it turned over on the counter — the six the search turned over, not the kept three', () => {
      seedDeckDrawHold(view(268, []), view(262, [batch(4, 3, 6)]));
      expect(isDeckDisplaySeeded()).to.eq(true);
      expect(displayedDeckSize(262)).to.eq(268);
    });

    it('the flight that deals it TAKES the seed over (same value) — a later foreign release no longer touches it', () => {
      seedDeckDrawHold(view(268, []), view(262, [batch(4, 3, 6)]));
      arm(4, true, 268);
      expect(isDeckDisplaySeeded()).to.eq(false);
      releaseDeckDrawSeed();
      expect(displayedDeckSize(262)).to.eq(268);
    });

    it('a foreign verdict drops the seed: the cards leave the counter now', () => {
      seedDeckDrawHold(view(268, []), view(262, [batch(4, 3, 6)]));
      releaseDeckDrawSeed();
      expect(isDeckDisplayHeld()).to.eq(false);
      expect(displayedDeckSize(262)).to.eq(262);
    });

    it('never replaces a standing hold (a composer that held before its own submit)', () => {
      holdDeckDisplay(270);
      seedDeckDrawHold(view(268, []), view(262, [batch(4, 3, 6)]));
      expect(isDeckDisplaySeeded()).to.eq(false);
      expect(displayedDeckSize(262)).to.eq(270);
    });

    it('seeds nothing for the batch its workspace has ALREADY flown — the cards left the pile before the answer', () => {
      const source: CardDrawRevealModel['source'] = {type: 'card', cardName: CardName.FOCUSED_ORGANIZATION};
      claimWorkspaceOutcome('card-actions', 'Focused Organization', ['draw'], 0, 1);
      // Claimed, not flown yet: the flight that will deal it takes the seed over.
      seedDeckDrawHold(view(185, []), view(184, [batch(4, 1, undefined, source)]));
      expect(displayedDeckSize(184)).to.eq(185);
      releaseDeckDrawSeed();
      markWorkspaceOutcomeArrivalFlown();
      seedDeckDrawHold(view(185, []), view(184, [batch(5, 1, undefined, source)]));
      expect(isDeckDisplayHeld(), 'nobody is left to let it go').to.eq(false);
      expect(displayedDeckSize(184)).to.eq(184);
      // A batch of another owner in the same moment is still owed its flight.
      seedDeckDrawHold(view(185, []), view(184, [batch(6, 1, undefined, {type: 'colony', colonyName: ColonyName.LUNA})]));
      expect(displayedDeckSize(184)).to.eq(185);
      releaseWorkspaceOutcome('the test is over', {force: true});
    });

    it('seeds nothing for a first view, a known batch, another seat view or a board-cell bonus', () => {
      seedDeckDrawHold(undefined, view(262, [batch(4, 3, 6)]));
      seedDeckDrawHold(view(262, [batch(4, 3, 6)]), view(262, [batch(4, 3, 6)]));
      seedDeckDrawHold({...view(268, []), id: 'p2'} as PlayerViewModel, view(262, [batch(4, 3, 6)]));
      seedDeckDrawHold(view(268, []), view(267, [batch(5, 1, undefined, {type: 'tile'})]));
      expect(isDeckDisplayHeld()).to.eq(false);
    });
  });

  /*
   * FLAKE ZERO Ф4 (class N) — the deal's start window is counted from the moment the STAGE is ours, never from the
   * claim: the deal first waits for the scene that earned it (the layer's stage wait), and a six-second window armed at
   * the claim ran out inside a hero scene a slow frame had stretched — the abort opened the reveal with no deck flight.
   */
  describe('the deal\'s start window opens when the stage is ours', () => {
    let clock: ManualFlowClock;
    beforeEach(() => {
      clock = createManualClock(0);
      setFlowClock(clock);
    });
    afterEach(() => {
      resetDeckDraw();
      setFlowClock(undefined);
    });

    it('the claim does not open it — a scene still waiting for the scene that earned it is not aborted at six seconds', () => {
      arm(40);
      clock.advance(7_000);
      expect(isDeckDrawActive(), 'the earning scene is still on screen — nothing is withheld from a dead one').to.eq(true);
    });

    it('it runs from the stage: six seconds after the stage is ours with no deal, the scene gives up', () => {
      arm(41);
      clock.advance(7_000);
      markDeckDrawStageReady();
      clock.advance(5_900);
      expect(isDeckDrawActive()).to.eq(true);
      clock.advance(200);
      expect(isDeckDrawActive(), 'a deal that never starts never withholds the reveal').to.eq(false);
      // …and it never withholds it AGAIN: the batch it gave up on is not claimed a second time (the blinking reveal).
      expect(deckDrawVerdict({eventId: 41, foreign: false, waiting: false})).to.eq(undefined);
    });

    it('a stage never reported ends on the «never happened» net — the stage wait\'s ceiling plus the window', () => {
      arm(42);
      clock.advance(DECK_DRAW_STAGE_CEILING_MS + 5_900);
      expect(isDeckDrawActive()).to.eq(true);
      clock.advance(200);
      expect(isDeckDrawActive()).to.eq(false);
    });

    it('a deal that began takes the window back — the whole-scene safety guards the rest', () => {
      arm(43);
      markDeckDrawStageReady();
      markDeckDrawDealing();
      clock.advance(DECK_DRAW_STAGE_CEILING_MS + 7_000);
      expect(isDeckDrawActive()).to.eq(true);
      expect(deckDrawDealing()).to.eq(true);
    });
  });
});
