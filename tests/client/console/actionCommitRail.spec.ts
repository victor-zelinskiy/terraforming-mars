import {expect} from 'chai';
import {watch} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ActionPreviewBranch} from '@/common/models/ActionPreviewModel';
import {blockingAnimationHoldCount} from '@/client/components/presentation/animationHold';
import {
  ActionCommitPlan, armActionCommit, commitRailPlan, releaseActionCommit, resetActionCommit,
} from '@/client/console/consoleActionCommit';
import {
  actionCommitRailHoldsCapsule, actionCommitRailState, armedRailLandsOnRow, flyActionCommitRail, resetActionCommitRail, seedActionCommitRail,
} from '@/client/console/consoleActionCommitRail';
import {
  clearPanelRewardHold, dropTransferEnds, heldCardCapsule, heldCardResource, heldProduction, heldStock, heldVictoryPoints, registerTransferEnds, resetTransferEnds,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY} from '@/client/console/resourceTransfer/resourceTransferModel';
import {railRewardPending, railRewardState, resetRailRewards} from '@/client/console/resourceTransfer/railReward';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {installMotionClock} from '../testing/motionClock';

/*
 * THE ACTION COMMIT'S RAIL HALF (`consoleActionCommitRail.ts`) — PL-001 for
 * actions and TR28's two beats on one card. Pinned here: the seed checks the
 * promise against the views and holds ONCE; a half nobody flies is released by
 * the commit's release; the chain releases its rows in the PRINTED order; and
 * the capsule arithmetic — the card reads c, then c + 1, then c − 1: never
 * c − 2, never below zero.
 */
const EAC = CardName.EARTH_ARMY_CONTRACT;
const UNMI = CardName.UNITED_NATIONS_MARS_INITIATIVE;

function view(p: {tr: number, mc?: number, fighters?: number, heat?: number}): PlayerViewModel {
  return {
    id: 'p-viewer',
    thisPlayer: {
      color: 'blue',
      terraformRating: p.tr,
      megacredits: p.mc ?? 0,
      energy: 0, steel: 0, titanium: 0, plants: 0, heat: p.heat ?? 0,
      megacreditProduction: 0, steelProduction: 0, titaniumProduction: 0, plantProduction: 0, energyProduction: 0, heatProduction: 0,
      tableau: p.fighters === undefined ? [] : [{name: EAC, resources: p.fighters}],
    },
  } as unknown as PlayerViewModel;
}

/** The server's chips of TR28's action at `c` fighters (≥ 1) — the printed order. */
function eacBranch(c: number): ActionPreviewBranch {
  return {
    index: -1, title: '', available: true, renderKeys: [], steps: [],
    effects: [
      {direction: 'gain', icon: 'fighter', amount: 1, current: c, resulting: c + 1, note: 'on this card'},
      {direction: 'cost', icon: 'fighter', amount: 2, current: c + 1, resulting: c - 1, note: 'on this card'},
      {direction: 'gain', icon: 'tr', amount: 1, current: 20, resulting: 21},
    ],
  } as ActionPreviewBranch;
}

function unmiBranch(): ActionPreviewBranch {
  return {
    index: -1, title: '', available: true, renderKeys: [], steps: [],
    effects: [{direction: 'cost', icon: 'megacredits', amount: 3, current: 20, resulting: 17}, {direction: 'gain', icon: 'tr', amount: 1, current: 20, resulting: 21}],
  } as ActionPreviewBranch;
}

/** A TR with NO price on the rail (a free action's shape): one link, nothing leaves the rail before it. */
function plainTrBranch(): ActionPreviewBranch {
  return {
    index: -1, title: '', available: true, renderKeys: [], steps: [],
    effects: [{direction: 'gain', icon: 'tr', amount: 1, current: 20, resulting: 21}],
  } as ActionPreviewBranch;
}

function arm(card: CardName, branch: ActionPreviewBranch, reactions: Array<{channel: 'stock', resource: string, amount: number}> = []): ActionCommitPlan {
  const rail = commitRailPlan(card, branch, {}, reactions)!;
  const plan: ActionCommitPlan = {
    sourceCard: card, kind: 'rating', specs: [], origins: [],
    rail: {...rail, origins: rail.reward.cause.map(() => ({x: 10, y: 10}))},
  };
  armActionCommit(plan);
  return plan;
}

describe('consoleActionCommitRail — the action commit\'s rail half', () => {
  afterEach(() => {
    reduceMotionOverrideState.enabled = false;
    resetActionCommitRail();
    resetActionCommit();
    resetRailRewards();
    clearPanelRewardHold();
    resetTransferEnds();
  });

  // TR53 iteration: a unit onto the card a composer ROW shows (the card the player CHOSE) — that row must stand for
  // the landing, so a draw's pending stage waits for the half's END (`ended` — every way out, a half that never began
  // included).
  describe('a landing on a composer row — the stage that would replace the row waits for the half', () => {
    const frontierBranch = (): ActionPreviewBranch => ({
      index: -1, title: '', available: true, renderKeys: [],
      effects: [{direction: 'cost', icon: 'megacredits', amount: 5, current: 20, resulting: 15}, {direction: 'gain', icon: 'resources', amount: 1, note: 'to a card'}],
      steps: [{kind: 'input', amount: 1, input: {type: 'card', cards: [{name: CardName.TARDIGRADES}], resourceGainPrompt: {amount: 1, cardResourceByCard: {[CardName.TARDIGRADES]: 'microbe'}}} as never}],
    } as ActionPreviewBranch);

    it('the last link lands on the CHOSEN card — not the hero — and the half says so', () => {
      const rail = commitRailPlan(CardName.FRONTIER_LABS, frontierBranch(), {0: {type: 'card', cards: [CardName.TARDIGRADES]}}, [])!;
      expect(rail.reward.cause.map((spec) => [spec.resource, spec.targetCard ?? '', spec.direction ?? 'gain'])).deep.eq([
        ['megacredits', '', 'loss'], ['microbe', CardName.TARDIGRADES, 'gain'],
      ]);
      armActionCommit({sourceCard: CardName.FRONTIER_LABS, kind: 'resources', specs: [], origins: [], rail: {...rail, origins: rail.reward.cause.map(() => ({x: 10, y: 10}))}});
      expect(armedRailLandsOnRow()).is.true;
    });

    it('a landing on the hero itself is no row; nothing armed is no row', () => {
      expect(armedRailLandsOnRow()).is.false;
      arm(EAC, eacBranch(1));
      expect(armedRailLandsOnRow()).is.false;
    });

    it('a half that never began ENDS all the same (a stage waiting on it opens)', () => {
      arm(UNMI, unmiBranch());
      const before = actionCommitRailState.ended;
      // The views do not bear the promise out (the price paid, no TR moved): the seed refuses — and counts the end.
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 20, mc: 17}));
      expect(actionCommitRailState.phase).eq('idle');
      expect(actionCommitRailState.ended).eq(before + 1);
    });

    it('a half whose paying view never came ENDS on the commit\'s release (T09 / BY — every way out, PL-430)', () => {
      arm(UNMI, unmiBranch());
      const before = actionCommitRailState.ended;
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 20, mc: 20}));
      expect(actionCommitRailState.ended, 'a view that paid nothing yet is no end — the plan waits').eq(before);
      releaseActionCommit('released');
      expect(actionCommitRailState.ended, 'released without its paying view: over all the same').eq(before + 1);
    });
  });

  describe('SEED — the promise against the views, once', () => {
    it('UNMI: the TR held (and with it the VP cell), the price held until it LEAVES, the Greens\' answer held after it', () => {
      arm(UNMI, unmiBranch(), [{channel: 'stock', resource: 'megacredits', amount: 2}]);
      // −3 (the price — the chain's first link, PL-099) + 2 (the Greens' answer): the row moved by −1.
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 19}));
      expect(actionCommitRailState.phase).eq('seeded');
      expect(heldStock(RATING_RAIL_KEY)).eq(1);
      expect(heldStock('megacredits'), 'the answer (+2) held and the price (−3) held, signed: the row reads 20 until the first token moves').eq(-1);
    });

    it('a view that does not keep the promise holds NOTHING and names itself', () => {
      arm(UNMI, unmiBranch());
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 20, mc: 17}));
      expect(actionCommitRailState.phase).eq('idle');
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(railRewardState.degraded?.why).eq('mismatch');
    });

    it('H5 (T09 / BY) — a view that has paid NOTHING yet (the press\'s own state: a poll / WS frame ahead of the answer) leaves the plan ARMED; the paying view seeds it', () => {
      arm(UNMI, unmiBranch());
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 20, mc: 20}));
      expect(actionCommitRailState.phase, 'nothing held on a view that paid nothing').eq('idle');
      expect(railRewardState.degraded, 'no mismatch named — it is OWED, not wrong').eq(undefined);
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 17}));
      expect(actionCommitRailState.phase, 'the paying view seeds the half').eq('seeded');
      expect(heldStock(RATING_RAIL_KEY)).eq(1);
    });

    it('a plan is seeded ONCE — a later frame cannot re-seed (and so release) the held rows', () => {
      arm(UNMI, unmiBranch());
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 17}));
      seedActionCommitRail(view({tr: 21, mc: 17}), view({tr: 21, mc: 17}));
      expect(heldStock(RATING_RAIL_KEY)).eq(1);
    });

    it('reduced motion holds nothing', () => {
      reduceMotionOverrideState.enabled = true;
      arm(UNMI, unmiBranch());
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 17}));
      expect(actionCommitRailState.phase).eq('idle');
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
    });

    it('a commit released WITHOUT its handoff releases the half — no hold nobody will fly', () => {
      arm(UNMI, unmiBranch());
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 17}));
      releaseActionCommit('released');
      expect(actionCommitRailState.phase).eq('idle');
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(blockingAnimationHoldCount()).eq(0);
    });
  });

  describe('FLY — the links in the printed order', () => {
    it('a plain TR (no price) may fold at once; its row ticks on the flight', async () => {
      const plan = arm(UNMI, plainTrBranch());
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 20}));
      const flight = flyActionCommitRail(plan);
      let folded = false;
      void flight.foldable.then(() => {
        folded = true;
      });
      await Promise.resolve();
      expect(folded, 'nothing of the card is a target or a source').is.true;
      await flight.done;
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(actionCommitRailState.phase).eq('idle');
    });

    it('PL-099 — THE PRICE ON THE RAIL IS A DEPARTURE: UNMI\'s 3 M€ leave the row first (it ticks on the departure), the TR after; the surface stands until the TR is born', async () => {
      const plan = arm(UNMI, unmiBranch());
      seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 17}));
      expect(actionCommitRailState.phase).eq('seeded');
      const shown = () => `mc${17 - heldStock('megacredits')}|tr${21 - heldStock(RATING_RAIL_KEY)}`;
      const seen: Array<string> = [shown()];
      const stop = watch(shown, (now) => seen.push(now), {flush: 'pre'});
      const flight = flyActionCommitRail(plan);
      let foldedAt = '';
      void flight.foldable.then(() => {
        foldedAt = seen[seen.length - 1];
      });
      await flight.done;
      stop();
      expect(seen, 'the row reads 20, then 17 on the departure, the rating only after').deep.eq(['mc20|tr20', 'mc17|tr20', 'mc17|tr21']);
      expect(foldedAt, 'the surface stood while the card was absorbing the price').not.eq('mc20|tr20');
      expect(actionCommitRailState.phase).eq('idle');
    });

    /* A PRODUCTION PRICE IS A DEPARTURE TOO (R33 Utopia Invest, 2026-10-23 — «[?-production] → 4 [?]»): the steel
       production badge ticks 1 → 0 on its token's departure, and the +4 steel is born only after — never the result
       before its cause, never the badge ticking with the commit. */
    it('R33 — THE PRODUCTION PRICE LEAVES FIRST: the badge ticks on the departure, the +4 steel only after', async () => {
      const branch = {
        index: 1, title: '', available: true, renderKeys: [], steps: [],
        effects: [
          {direction: 'cost', icon: 'steel', amount: 1, current: 1, resulting: 0, note: 'production'},
          {direction: 'gain', icon: 'steel', amount: 4, current: 2, resulting: 6},
        ],
      } as ActionPreviewBranch;
      const utopia = CardName.UTOPIA_INVEST;
      const plan = arm(utopia, branch);
      expect(plan.rail?.links, 'the price, then the result').deep.eq([[0], [1]]);
      const steelView = (stock: number, prod: number): PlayerViewModel => {
        const v = view({tr: 20});
        return {...v, thisPlayer: {...v.thisPlayer, steel: stock, steelProduction: prod}} as PlayerViewModel;
      };
      seedActionCommitRail(steelView(2, 1), steelView(6, 0));
      expect(actionCommitRailState.phase).eq('seeded');
      const shown = () => `pr${0 - heldProduction('steel')}|st${6 - heldStock('steel')}`;
      const seen: Array<string> = [shown()];
      const stop = watch(shown, (now) => seen.push(now), {flush: 'pre'});
      const flight = flyActionCommitRail(plan);
      await flight.done;
      stop();
      expect(seen, 'the badge reads 1, then 0 on the departure; the stock 2 → 6 only after').deep.eq(['pr1|st2', 'pr0|st2', 'pr0|st6']);
      expect(actionCommitRailState.phase).eq('idle');
    });

    /* THE PRICE IS THE LAST LINK (the TR41 walk, 2026-10-10): «8 heat → a Venus step», a tile's price before the board —
       no rail result follows, so the price link is the chain's last. It is absorbed at the hero's printed cost icon,
       and the surface stood on the POP: the «−8» touched down where the icon had been, over the bare board. Since T09
       (BY) the fold is not a beat of the clock after the touchdown either: the surface is let go when the ENGINE says no
       token is still landing on it (`surfaceClear`) — here a token still in the air onto the hero's cost icon. */
    it('PL-099 / BY — a price with NOTHING after it: the surface stands while a token still lands on it — told by the engine, never by a clock', async () => {
      // (The chain's clocks under the row's hand — «never by a clock» is then a claim no machine's speed can bend.)
      const motion = installMotionClock();
      try {
        await priceWithNothingAfter(motion);
      } finally {
        motion.uninstall();
      }
    });

    async function priceWithNothingAfter(motion: ReturnType<typeof installMotionClock>): Promise<void> {
      const surface = document.createElement('div');
      surface.className = 'con-cardactions con-ws';
      const costIcon = document.createElement('i');
      surface.appendChild(costIcon);
      document.body.appendChild(surface);
      const branch = {
        index: -1, title: '', available: true, renderKeys: [], steps: [],
        effects: [{direction: 'cost', icon: 'heat', amount: 8, current: 10, resulting: 2}],
      } as ActionPreviewBranch;
      const plan = arm(UNMI, branch);
      expect(plan.rail?.links, 'one link — the price').deep.eq([[0]]);
      expect(plan.rail?.holdsSurface, 'a price off the rail holds the surface').is.true;
      seedActionCommitRail(view({tr: 20, mc: 20, heat: 10}), view({tr: 20, mc: 20, heat: 2}));
      expect(actionCommitRailState.phase).eq('seeded');
      // The price's token, still in the air, drawn INTO the printed cost icon ON the surface.
      registerTransferEnds(90_001, {channel: 'stock', resource: 'heat', amount: 8, direction: 'loss'}, undefined, costIcon);
      const flight = flyActionCommitRail(plan, surface);
      let folded = false;
      void flight.foldable.then(() => {
        folded = true;
      });
      await motion.drive(flight.done, 'the chain');
      await motion.advance(20);
      expect(folded, 'the chain is over, but a token still lands on the surface — it stands').is.false;
      expect(heldStock('heat'), 'the row has ticked (on the departure)').eq(0);
      dropTransferEnds(90_001);
      await motion.advance(0);
      expect(folded, 'the token absorbed — the surface is clear, the fold may come').is.true;
      expect(actionCommitRailState.phase).eq('idle');
      surface.remove();
    }

    it('PL-099 — a price with nothing after it still flies before the table\'s answer (no surface on screen: the fold is the engine\'s at once)', async () => {
      const branch = {
        index: -1, title: '', available: true, renderKeys: [], steps: [],
        effects: [{direction: 'cost', icon: 'heat', amount: 8, current: 10, resulting: 2}],
      } as ActionPreviewBranch;
      const plan = arm(UNMI, branch);
      expect(plan.rail?.links, 'one link — the price').deep.eq([[0]]);
      expect(plan.rail?.holdsSurface, 'a price off the rail holds the surface').is.true;
      seedActionCommitRail(view({tr: 20, mc: 20, heat: 10}), view({tr: 20, mc: 20, heat: 2}));
      expect(actionCommitRailState.phase).eq('seeded');
      const flight = flyActionCommitRail(plan);
      let folded = false;
      let pendingAtFold = false;
      void flight.foldable.then(() => {
        folded = true;
        pendingAtFold = railRewardPending(plan.rail!.key);
      });
      await flight.done;
      expect(folded, 'folded').is.true;
      expect(pendingAtFold, 'the table\'s answer had not been flown yet when the surface was released: the fold sits between the price and the answer').is.true;
      expect(heldStock('heat'), 'the row has ticked').eq(0);
      expect(actionCommitRailState.phase).eq('idle');
    });

    /* PL-220 (the owner's decision 2026-10-12): the table's answer used to tick one beat after the cause — under a
       workspace already dissolving, its cause (the composer's «Сработает» chip) gone. With the chip standing, the
       answer is BORN on it and flies to its row; the surface stands until the token has LEFT the chip. */
    describe('PL-220 — the table\'s answer flies from the composer\'s «Сработает» chip', () => {
      let host: HTMLElement | undefined;
      const originalFromPoint = document.elementsFromPoint;
      const standChip = (row: string) => {
        host = document.createElement('div');
        host.className = 'con-cardactions';
        host.innerHTML = `<div class="con-composer"><div data-forecast-row><span class="con-forecast__bolt">⚡</span>` +
          `<span class="con-forecast__chip" data-forecast-rail="${row}">+2</span></div></div>`;
        document.body.appendChild(host);
        const chip = host.querySelector<HTMLElement>('[data-forecast-rail]')!;
        chip.getBoundingClientRect = () => ({left: 900, top: 300, width: 60, height: 30, right: 960, bottom: 330, x: 900, y: 300, toJSON: () => ({})}) as DOMRect;
        document.elementsFromPoint = () => [chip];
        Object.defineProperty(window, 'innerWidth', {value: 1920, configurable: true});
        Object.defineProperty(window, 'innerHeight', {value: 1080, configurable: true});
      };
      afterEach(() => {
        host?.remove();
        host = undefined;
        document.elementsFromPoint = originalFromPoint;
      });

      it('a chip standing: the flight holds the surface, the answer is born on the chip, the fold comes only after', async () => {
        standChip('stock:megacredits');
        const plan = arm(UNMI, plainTrBranch(), [{channel: 'stock', resource: 'megacredits', amount: 2}]);
        seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 22}));
        expect(heldStock('megacredits'), 'the answer is held from the apply block').eq(2);
        const flight = flyActionCommitRail(plan);
        expect(flight.holdsSurface, 'a plain TR now holds the surface — its answer will fly from the composer').is.true;
        let answerAtFold: unknown = 'not folded';
        void flight.foldable.then(() => {
          answerAtFold = railRewardState.lastAnswer === undefined ? undefined : {...railRewardState.lastAnswer};
        });
        await Promise.resolve();
        expect(answerAtFold, 'nothing folds before the answer has left its chip').eq('not folded');
        await flight.done;
        expect(answerAtFold, 'folded once the answer was BORN on its chip, never before').deep.eq({
          key: plan.rail!.key, flown: ['stock:megacredits'], ticked: [],
        });
        expect(heldStock('megacredits'), 'the row ticked on the touchdown').eq(0);
        expect(heldStock(RATING_RAIL_KEY)).eq(0);
        expect(actionCommitRailState.phase).eq('idle');
      });

      it('no chip on screen: the answer ticks a beat after the cause and the fold keeps its old moment', async () => {
        const plan = arm(UNMI, plainTrBranch(), [{channel: 'stock', resource: 'megacredits', amount: 2}]);
        seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 22}));
        const flight = flyActionCommitRail(plan);
        expect(flight.holdsSurface).is.false;
        let folded = false;
        void flight.foldable.then(() => {
          folded = true;
        });
        await Promise.resolve();
        expect(folded, 'a plain TR folds at once, as before').is.true;
        await flight.done;
        expect(railRewardState.lastAnswer?.ticked).deep.eq(['stock:megacredits']);
        expect(railRewardState.lastAnswer?.flown).deep.eq([]);
        expect(heldStock('megacredits')).eq(0);
      });

      it('a chip of ANOTHER row is no birth place — the answer falls back to the row\'s bolt', async () => {
        standChip('production:plants');
        const bolt = host!.querySelector<HTMLElement>('.con-forecast__bolt')!;
        bolt.getBoundingClientRect = () => ({left: 860, top: 300, width: 30, height: 30, right: 890, bottom: 330, x: 860, y: 300, toJSON: () => ({})}) as DOMRect;
        document.elementsFromPoint = (x: number) => [x < 895 ? bolt : host!.querySelector('[data-forecast-rail]')!];
        const plan = arm(UNMI, plainTrBranch(), [{channel: 'stock', resource: 'megacredits', amount: 2}]);
        seedActionCommitRail(view({tr: 20, mc: 20}), view({tr: 21, mc: 22}));
        const flight = flyActionCommitRail(plan);
        expect(flight.holdsSurface).is.true;
        await flight.done;
        expect(railRewardState.lastAnswer?.flown, 'born on the «⚡» of the row that promised it').deep.eq(['stock:megacredits']);
      });
    });

    it('an unseeded plan flies nothing and folds at once', async () => {
      const plan = arm(UNMI, unmiBranch());
      const flight = flyActionCommitRail(plan);
      await flight.foldable;
      await flight.done;
      expect(actionCommitRailState.lastEnd).eq('');
    });

    /* PL-063 — «+N на эту карту» with nothing spent before it: the token lands in the hero's own capsule, which reads
       the old count until that touchdown (never ticking with the view), and the workspace stands to it. */
    it('PL-063: a gain on THIS card with no spend — the capsule reads 0 until the touchdown; the surface held to it', async () => {
      const branch = {
        index: -1, title: '', available: true, renderKeys: [], steps: [],
        effects: [{direction: 'gain', icon: 'fighter', amount: 1, current: 0, resulting: 1, note: 'on this card'}],
      } as ActionPreviewBranch;
      const plan = arm(EAC, branch);
      expect(plan.rail?.holdsSurface, 'the workspace stands to the touchdown').is.true;
      seedActionCommitRail(view({tr: 20, fighters: 0}), view({tr: 20, fighters: 1}));
      expect(actionCommitRailHoldsCapsule(EAC)).is.true;
      const shown = () => 1 - heldCardCapsule(EAC);
      const seen: Array<number> = [shown()];
      const stop = watch(shown, (now) => seen.push(now), {flush: 'sync'});
      const flight = flyActionCommitRail(plan);
      let foldedAt = -1;
      void flight.foldable.then(() => {
        foldedAt = shown();
      });
      await flight.done;
      stop();
      expect(seen, 'the model already reads 1; the capsule says 0 until the fighter lands').deep.eq([0, 1]);
      expect(foldedAt, 'the surface folded only after the touchdown').eq(1);
      expect(heldCardResource('fighter'), 'nothing left for the satellite').eq(0);
    });

    for (const c of [1, 2, 3, 5]) {
      it(`TR28 at ${c}: the capsule reads ${c} → ${c + 1} → ${c - 1} — never ${c - 2}, never below zero; the TR last`, async () => {
        const plan = arm(EAC, eacBranch(c));
        // The model already holds the result: c − 1 fighters, +1 TR.
        seedActionCommitRail(view({tr: 20, fighters: c}), view({tr: 21, fighters: c - 1}));
        expect(actionCommitRailHoldsCapsule(EAC)).is.true;
        const model = c - 1;
        const shown = () => model - heldCardCapsule(EAC);
        const seen: Array<string> = [`${shown()}|tr${heldStock(RATING_RAIL_KEY)}`];
        const stop = watch(() => `${shown()}|tr${heldStock(RATING_RAIL_KEY)}`, (now) => seen.push(now), {flush: 'sync'});
        const flight = flyActionCommitRail(plan);
        let foldedAt = '';
        void flight.foldable.then(() => {
          foldedAt = seen[seen.length - 1];
        });
        await flight.done;
        stop();
        expect(seen, 'the capsule and the rating, sample by sample').deep.eq([`${c}|tr1`, `${c + 1}|tr1`, `${c - 1}|tr1`, `${c - 1}|tr0`]);
        expect(Math.min(...seen.map((s) => Number(s.split('|')[0]))), 'never below c − 1').eq(c - 1);
        expect(foldedAt.split('|')[0], 'the surface folds only once the two have left the card').eq(String(c - 1));
        expect(heldCardResource('fighter'), 'the satellite\'s holds are spent too').eq(0);
      });
    }
  });

  /*
   * PL-064 IN GENERAL — A SPEND IS A DEPARTURE FROM ITS REAL SOURCE (TR29 Spaceship Recycling): the fighter leaves the
   * card the source step chose — its capsule (and its point) tick on the DEPARTURE, never with the view — and the
   * result is born where it landed: the titanium ticks only after, the mech lands on the card the target step chose.
   */
  describe('a SPEND — the source ticks on the departure, the result after the spend lands', () => {
    const SR = CardName.SPACESHIP_RECYCLING;
    const FZ = CardName.FORMULA_ZERO;
    const MS = CardName.MECH_SPORTS;
    const preSteps = [{kind: 'input' as const, input: {type: 'card', title: '', cards: [], min: 1, max: 1} as never, amount: -1, cardResource: 'fighter',
      vpBox: {[FZ]: {from: 1, to: 0}}}];
    const tiView = (p: {fz: number, ms: number, ti: number, vp: number}): PlayerViewModel => {
      const v = view({tr: 20});
      const me = v.thisPlayer as unknown as {tableau: unknown, titanium: number, victoryPointsBreakdown: unknown};
      me.tableau = [{name: SR, resources: 2}, {name: FZ, resources: p.fz}, {name: MS, resources: p.ms}];
      me.titanium = p.ti;
      me.victoryPointsBreakdown = {total: p.vp};
      return v;
    };
    function armSpend(variant: 'A' | 'B'): ActionCommitPlan {
      const branch = variant === 'A' ? {
        index: 0, title: '', available: true, renderKeys: [], steps: [],
        effects: [{direction: 'cost', icon: 'fighter', amount: 1}, {direction: 'gain', icon: 'titanium', amount: 2, current: 0, resulting: 2}],
      } as ActionPreviewBranch : {
        index: 1, title: '', available: true, renderKeys: [],
        steps: [{kind: 'input', input: {type: 'card', title: '', cards: [], min: 1, max: 1} as never, amount: 1, cardResource: 'mech', vpBox: {[MS]: {from: 0, to: 1}}}],
        effects: [{direction: 'cost', icon: 'fighter', amount: 1}, {direction: 'gain', icon: 'mech', amount: 1, note: 'to a card'}],
      } as ActionPreviewBranch;
      const steps = variant === 'B' ? {0: {type: 'card', cards: [MS]}} : {};
      const rail = commitRailPlan(SR, branch, steps, [], {preSteps, preResponses: {0: {type: 'card', cards: [FZ]}}, ownCard: () => true})!;
      const plan: ActionCommitPlan = {sourceCard: SR, kind: 'resources', specs: [], origins: [], rail: {...rail, origins: rail.reward.cause.map(() => ({x: 10, y: 10}))}};
      armActionCommit(plan);
      return plan;
    }

    it('A: Formula Zero reads 1 (and its point) until the fighter leaves, then 0; the titanium only after — the surface folds once the result is born', async () => {
      const plan = armSpend('A');
      seedActionCommitRail(tiView({fz: 1, ms: 0, ti: 0, vp: 21}), tiView({fz: 0, ms: 0, ti: 2, vp: 20}));
      expect(actionCommitRailState.phase).eq('seeded');
      expect(actionCommitRailHoldsCapsule(FZ), 'the source\'s miniature reads the held capsule').is.true;
      const shown = () => `fz${0 - heldCardCapsule(FZ)}|ti${2 - heldStock('titanium')}|vp${20 - heldVictoryPoints()}`;
      const seen: Array<string> = [shown()];
      // 'pre' — what a render sees: the capsule and its point are released in ONE call, never painted apart.
      const stop = watch(shown, (now) => seen.push(now), {flush: 'pre'});
      const flight = flyActionCommitRail(plan);
      let foldedAt = '';
      void flight.foldable.then(() => {
        foldedAt = seen[seen.length - 1];
      });
      await flight.done;
      stop();
      expect(seen, 'the fighter leaves (its point with it), THEN the titanium lands').deep.eq(['fz1|ti0|vp21', 'fz0|ti0|vp20', 'fz0|ti2|vp20']);
      expect(foldedAt, 'the surface stood while the source was a source of a token').not.eq('fz1|ti0|vp21');
    });

    it('B: the mech lands on the card the target step chose — the surface folds only on its touchdown', async () => {
      const plan = armSpend('B');
      seedActionCommitRail(tiView({fz: 1, ms: 0, ti: 0, vp: 21}), tiView({fz: 0, ms: 1, ti: 0, vp: 21}));
      expect(actionCommitRailState.phase).eq('seeded');
      expect([actionCommitRailHoldsCapsule(FZ), actionCommitRailHoldsCapsule(MS)]).deep.eq([true, true]);
      const shown = () => `fz${0 - heldCardCapsule(FZ)}|ms${1 - heldCardCapsule(MS)}|vp${21 - heldVictoryPoints()}`;
      const seen: Array<string> = [shown()];
      // 'pre' — what a render sees: the capsule and its point are released in ONE call, never painted apart.
      const stop = watch(shown, (now) => seen.push(now), {flush: 'pre'});
      const flight = flyActionCommitRail(plan);
      let foldedAt = '';
      void flight.foldable.then(() => {
        foldedAt = seen[seen.length - 1];
      });
      await flight.done;
      stop();
      expect(seen, 'Formula Zero −1 (and its point) on the departure, Mech Sports +1 (and its point) on the touchdown')
        .deep.eq(['fz1|ms0|vp21', 'fz0|ms0|vp20', 'fz0|ms1|vp21']);
      expect(foldedAt, 'the workspace stood until the mech had landed on its card').eq('fz0|ms1|vp21');
      // (PL-138's quick beat after the touchdown is pinned by e2e — `console-spaceship-recycling` B: under jsdom no
      // composer card has a point, so this case runs the pop branch, not the landing one.)
    });

    it('reduced motion seeds nothing: the counters tick with the commit', () => {
      reduceMotionOverrideState.enabled = true;
      armSpend('A');
      seedActionCommitRail(tiView({fz: 1, ms: 0, ti: 0, vp: 21}), tiView({fz: 0, ms: 0, ti: 2, vp: 20}));
      expect(actionCommitRailState.phase).eq('idle');
      expect(heldCardCapsule(FZ)).eq(0);
    });

    it('a view that moved the source otherwise holds nothing (named) — the capsule ticks with the commit', () => {
      armSpend('A');
      seedActionCommitRail(tiView({fz: 1, ms: 0, ti: 0, vp: 21}), tiView({fz: 1, ms: 0, ti: 2, vp: 21}));
      expect(actionCommitRailState.phase).eq('idle');
      expect(railRewardState.degraded?.why).eq('mismatch');
    });
  });
});
