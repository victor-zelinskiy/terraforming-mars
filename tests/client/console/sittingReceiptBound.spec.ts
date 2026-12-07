import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {setReduceMotionOverride} from '@/client/utils/reducedMotion';
import {consoleMotionMs} from '@/client/console/composables/useConsoleReducedMotion';
import {
  finishSittingMotion, killSittingMotion, playSittingStage, resetSittingDirector, SittingDirectorContext, sittingDirectorDiag, SittingStageEnd,
} from '@/client/console/parliament/sittingDirector';
import {resetTableReceiptBeat, TableReceipt, tableReceiptState} from '@/client/console/parliament/tableReceiptBeat';
import {resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {abortActionCommitMotion} from '@/client/console/consoleActionCommitMotion';
import {commitImpulseLive} from '@/client/console/consoleActionCommit';
import {activeAnimationHoldLabels} from '@/client/components/presentation/animationHold';
import {waitTable} from '@/client/console/kernel/flowScope';
import type {SittingBeat} from '@/client/console/parliament/sittingBeats';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * THE SITTING'S WAITS END WITH WHAT OWNS THEM (FREEZE ZERO, stage 3 — the wait census, `sittingDirector.ts`).
 *
 * ① КВИТАНЦИЯ СТОЛА: the receipt's walk awaited the law's commit impulse through a promise only the motion's own
 *    callbacks resolved — on GSAP's clock. The beat's hold CEILING ends the run (`expire` → `settle`) without running its
 *    kills, so a ceiling that came while GSAP did not tick left the walk suspended past its beat; on the next tick it
 *    woke, and its `finally` released the receipts of whatever stood THEN. The walk is now the beat's: every wait of it
 *    is a row of the run's hold scope, and the beat's end — the ceiling, a kill, the session leaving — ends it at once
 *    and takes the impulse off the card.
 * ② THE GAP between two beats was a promise kept in a module list a kill had to remember to resolve. It is now a declared
 *    beat of the PLAY's scope (`motionSpan`): the kill ends the scope, the kernel releases the gap.
 *
 * Both clocks are the spec's (`installMotionClock`): GSAP renders only when the spec advances it, so «GSAP does not
 * tick» is a paused root, not a hope.
 */

const IMPULSE_LAYER = '.con-commit-layer';

function receipt(key: string): TableReceipt {
  return {
    key, player: 'red', generation: 3,
    cards: [{card: CardName.BIRDS, resource: 'Animal', iconKey: 'animal', before: 1, amount: 1}],
    specs: [{channel: 'card-resource', resource: 'animal', amount: 1, targetCard: CardName.BIRDS}],
  };
}

function sittingHolds(): Array<string> {
  return activeAnimationHoldLabels().filter((label) => label.startsWith('parliament-sitting'));
}

/** The rows of the wait table a PLAY of the director owns (its scope is `scene:parliament-sitting#n`). */
function playRows(): Array<string> {
  return waitTable().filter((row) => row.owner.startsWith('scene:parliament-sitting#')).map((row) => `${row.family} «${row.what}»`);
}

/** Resolves with the promise's value, or `'pending'` if it has not settled after a few microtask turns. */
async function settledOrPending<T>(p: Promise<T>): Promise<T | 'pending'> {
  let out: T | 'pending' = 'pending';
  void p.then((v) => {
    out = v;
  });
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
  return out;
}

describe('sitting director — its waits end with what owns them (stage 3)', () => {
  let clock: MotionClock;
  let mounted: Array<HTMLElement> = [];

  function mount(el: HTMLElement): HTMLElement {
    document.body.appendChild(el);
    mounted.push(el);
    return el;
  }

  /** The carried law on screen (`enactedCardEl`): the impulse plays over it on GSAP's clock. */
  function mountHero(): void {
    const hero = document.createElement('div');
    hero.setAttribute('data-parl-sit-hero', '');
    hero.innerHTML = '<div class="con-parl__gov-card"><div class="pcard"></div></div>';
    mount(hero);
  }

  beforeEach(() => {
    resetSittingDirector();
    resetTableReceiptBeat();
    resetParliamentHolds();
    setReduceMotionOverride(false);
    clock = installMotionClock();
  });

  afterEach(() => {
    if (gsap.globalTimeline.paused()) {
      gsap.globalTimeline.resume();
    }
    resetSittingDirector();
    abortActionCommitMotion();
    resetTableReceiptBeat();
    resetParliamentHolds();
    for (const el of mounted.splice(0)) {
      el.remove();
    }
    clock.uninstall();
    mounted = [];
  });

  describe('① the receipt\'s walk is the beat\'s', () => {
    /** The reward page with one receipt owed, played up to the law's impulse in flight. */
    async function toTheImpulse(): Promise<{ended: () => SittingStageEnd | 'pending'}> {
      mountHero();
      const root = mount(document.createElement('div'));
      tableReceiptState.owed.push(receipt('red:1::cardResource'));
      let ended: SittingStageEnd | 'pending' = 'pending';
      void playSittingStage('reward', [], {root} as unknown as SittingDirectorContext, {compact: false}).then((end) => {
        ended = end;
      });
      await clock.until(() => tableReceiptState.showing !== undefined, 'the receipt stands in the zone');
      // (The pane's entrance is the zone component's; here it has played.)
      tableReceiptState.paneIn = true;
      await clock.until(() => tableReceiptState.phase === 'impulse', 'the law\'s commit impulse is in flight');
      expect(document.querySelector(IMPULSE_LAYER), 'the impulse paints over the card').not.eq(null);
      expect(commitImpulseLive()).eq(true);
      return {ended: () => ended};
    }

    it('the hold\'s CEILING ends the walk while GSAP does not tick — the impulse goes with the beat, and nothing of it wakes later', async () => {
      const play = await toTheImpulse();
      // GSAP STOPS: the impulse can no longer end by its own motion (a window that does not paint its tweens).
      gsap.globalTimeline.pause();
      // The receipt beat's hold ceiling (24 s), on the kernel's clock — the page painting all the while.
      await clock.advance(25_000);
      expect(play.ended(), 'the ceiling brought the stage to rest').eq('settled');
      expect(sittingHolds(), 'the beat\'s hold let go').deep.eq([]);
      expect(document.querySelector(IMPULSE_LAYER), 'the impulse was taken off the card with its beat').eq(null);
      expect(commitImpulseLive(), 'its latch landed — nobody chained on it is left behind').eq(false);
      // THE NEXT RECEIPT is somebody else's: the cut walk must not be standing to wake on GSAP's next tick and sweep it.
      tableReceiptState.owed.push(receipt('red:2::cardResource'));
      gsap.globalTimeline.resume();
      await clock.advance(2_000);
      expect(tableReceiptState.owed.map((r) => r.key), 'the cut walk ended at its beat\'s end — it never woke').deep.eq(['red:2::cardResource']);
    });

    it('a KILL ends the walk at the impulse as well — the impulse off the card, nothing woken later', async () => {
      const play = await toTheImpulse();
      killSittingMotion();
      await clock.advance(32);
      expect(play.ended()).eq('killed');
      expect(document.querySelector(IMPULSE_LAYER)).eq(null);
      expect(commitImpulseLive()).eq(false);
      tableReceiptState.owed.push(receipt('red:2::cardResource'));
      await clock.advance(2_000);
      expect(tableReceiptState.owed.map((r) => r.key)).deep.eq(['red:2::cardResource']);
    });
  });

  describe('② the gap between two beats is the play\'s own beat', () => {
    const enact: SittingBeat = {kind: 'enact', stage: 'enact', id: 'enact', compact: false} as SittingBeat;
    /** An enactment with nothing on its table: the support and the move have nothing to fly, so the gaps are the time it takes. */
    function enactCtx(): SittingDirectorContext {
      return {
        root: mount(document.createElement('div')), agendaTold: true,
        view: {slots: [], rulingParty: undefined, enacted: undefined},
        summary: {winner: {instance: 'w-1', resolution: 'r-1'}, support: []},
      } as unknown as SittingDirectorContext;
    }

    it('it stands as a row of the PLAY\'s scope, and a KILL releases it at once — no clock moved', async () => {
      const play = playSittingStage('enact', [enact], enactCtx(), {compact: false});
      expect(await settledOrPending(play), 'the enactment waits in its first gap').eq('pending');
      expect(playRows(), 'the gap is a declared beat of the play, not of the session').to.have.length(1);
      expect(sittingDirectorDiag().gaps).eq(1);
      killSittingMotion();
      expect(await settledOrPending(play), 'the cut released its gap at once').eq('killed');
      expect(playRows(), 'nothing of the play stands').deep.eq([]);
      expect(sittingDirectorDiag().gaps).eq(0);
    });

    it('«дожать» makes every gap still to come instant (the one standing keeps its time)', async () => {
      const gapMs = consoleMotionMs(250);
      const t0 = clock.now();
      expect(await clock.drive(playSittingStage('enact', [enact], enactCtx(), {compact: false}), 'the calm enactment')).eq('settled');
      const calm = clock.now() - t0;
      expect(calm, 'calm: both gaps of the enactment are waited out').at.least(2 * gapMs);

      const t1 = clock.now();
      const hurried = playSittingStage('enact', [enact], enactCtx(), {compact: false});
      expect(await settledOrPending(hurried)).eq('pending');
      finishSittingMotion();
      expect(await clock.drive(hurried, 'the hurried enactment')).eq('settled');
      expect(clock.now() - t1, 'hurried: the first gap stood, the next one was instant').below(2 * gapMs);
      expect(playRows()).deep.eq([]);
    });
  });
});
