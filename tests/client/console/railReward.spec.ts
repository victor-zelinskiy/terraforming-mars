import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {ActionEffect} from '@/common/models/ActionPreviewModel';
import {activeAnimationHoldLabels, blockingAnimationHoldCount} from '@/client/components/presentation/animationHold';
import {PLACE_NOT_MOUNTED} from '@/client/console/resourceTransfer/transferEndVisible';
import {clearPanelRewardHold, heldCardResource, heldProduction, heldStock, heldVictoryPoints} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY, ResourceTransferSpec, railRewardSpecs, railRowKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  flyRailReward, railRewardPending, railRewardState, releaseRailReward, resetRailRewards, seedRailReward, verifyRailReward,
} from '@/client/console/resourceTransfer/railReward';
import {RATING_RAIL_KEY as PARLIAMENT_KEY} from '@/client/console/parliament/parliamentRewardBeat';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {storyBookSnapshot} from '@/client/console/story/storyBook';
import {unbalanced} from '@/common/diagnostics/stories';
import {workspaceStackState} from '@/client/console/consoleWorkspaceStack';

/*
 * A REWARD ON THE RAIL (`railReward.ts`) — the class beat behind «the TR
 * arrives as a reward, not as a number that changed» (TR26 UNMI Liner is its
 * first owner outside the Parliament). Pinned here: which chips are rail
 * gains, the promise checked against the DIFF of two views, the holds and the
 * ORDER of their release (the cause first, the table's answer one beat after),
 * the named degradation, and that nothing can stay held.
 */
const TR: ResourceTransferSpec = {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1};
const GREENS: ResourceTransferSpec = {channel: 'stock', resource: 'megacredits', amount: 2};
const KEY = 'test-owner';

function view(player: {tr?: number, mc?: number, energy?: number, mcProd?: number}, id = 'p-viewer'): PlayerViewModel {
  return {
    id,
    thisPlayer: {
      color: 'blue',
      terraformRating: player.tr ?? 20,
      megacredits: player.mc ?? 0,
      energy: player.energy ?? 0,
      megacreditProduction: player.mcProd ?? 0,
      steel: 0, titanium: 0, plants: 0, heat: 0,
      steelProduction: 0, titaniumProduction: 0, plantProduction: 0, energyProduction: 0, heatProduction: 0,
    },
  } as unknown as PlayerViewModel;
}

const gain = (icon: string, amount: number, extra: Partial<ActionEffect> = {}): ActionEffect => ({direction: 'gain', icon, amount, ...extra});

describe('railReward — a gain arrives on the rail as a reward', () => {
  afterEach(() => {
    reduceMotionOverrideState.enabled = false;
    resetRailRewards();
    clearPanelRewardHold();
  });

  describe('railRewardSpecs — which of a reward\'s chips are rail gains', () => {
    it('a TR gain rides the stock channel under the rail\'s rating key — the ONE key the Parliament flies too', () => {
      expect(railRewardSpecs([gain('tr', 1, {current: 20, resulting: 21})])).deep.eq([TR]);
      expect(PARLIAMENT_KEY, 'one key, two owners').eq(RATING_RAIL_KEY);
    });

    it('a standard resource: stock on its row, production on its production zone', () => {
      expect(railRewardSpecs([gain('megacredits', 3), gain('titanium', 1, {note: 'production'})])).deep.eq([
        {channel: 'stock', resource: 'megacredits', amount: 3},
        {channel: 'production', resource: 'titanium', amount: 1},
      ]);
    });

    it('never a cost, a card resource, a card draw, a global parameter, an «any resource» unit, a zero, an implied chip', () => {
      expect(railRewardSpecs([
        {direction: 'cost', icon: 'megacredits', amount: 9},
        gain('floater', 2, {note: 'to a card'}),
        gain('cards', 1),
        gain('oceans', 1),
        gain('megacredits', 2, {unit: 'each'} as Partial<ActionEffect>),
        gain('tr', 0),
        // …and a chip that RESTATES a scale's own step (Water Hauling's TR beside its ocean): the board's story, not the rail's (PL-066).
        gain('tr', 1, {implied: true}),
      ])).deep.eq([]);
    });

    it('two chips of one row are one token', () => {
      expect(railRewardSpecs([gain('tr', 1), gain('tr', 1)])).deep.eq([{...TR, amount: 2}]);
    });
  });

  describe('verifyRailReward — the promise against the applied view', () => {
    it('the row moved by exactly the promise: held', () => {
      const verdict = verifyRailReward({cause: [TR], reactions: []}, view({tr: 20}), view({tr: 21}));
      expect(verdict).deep.eq({cause: [TR], reactions: [], vp: [], mismatches: [], owed: false});
    });

    it('the owner\'s KNOWN moves on a row are allowed for: a 9 M€ fee, a +3 flat bonus and the Greens\' +2 are −4', () => {
      const reward = {cause: [TR], reactions: [GREENS], known: {[railRowKey(GREENS)]: -9 + 3}};
      const verdict = verifyRailReward(reward, view({tr: 20, mc: 12}), view({tr: 21, mc: 8}));
      expect(verdict.mismatches).deep.eq([]);
      expect(verdict.reactions).deep.eq([GREENS]);
    });

    it('a REACTION row that disagrees is not held and is named — the cause still is', () => {
      const verdict = verifyRailReward({cause: [TR], reactions: [GREENS]}, view({tr: 20, mc: 0}), view({tr: 21, mc: 5}));
      expect(verdict.cause).deep.eq([TR]);
      expect(verdict.reactions).deep.eq([]);
      expect(verdict.mismatches).deep.eq(['stock:megacredits: expected +2, applied +5']);
    });

    /*
     * A CARD THAT ASKS BEFORE IT DOES ANYTHING (the pilot's game 315400, 2026-12-28 — Minority Refuge under Poseidon: «Select colony», and only then −2 production
     * and the +1 the built colony wakes). The price had not left the row either, so it read as a promise broken, not as one still to be kept.
     */
    it('a row none of the play has touched yet is owed: neither its price nor its answer — and one that moved otherwise is not', () => {
      const refuge = {cause: [], reactions: [{channel: 'production' as const, resource: 'megacredits', amount: 1}], known: {'production:megacredits': -2}};
      const produced = (amount: number): PlayerViewModel => view({mcProd: amount});
      expect(verifyRailReward(refuge, produced(3), produced(3)).unpaid, 'nothing is paid yet').to.deep.eq({'production:megacredits': 1});
      expect(verifyRailReward(refuge, produced(3), produced(1)).unpaid, 'the price has left, the answer has not come').to.deep.eq({'production:megacredits': 1});
      expect(verifyRailReward(refuge, produced(3), produced(5)).unpaid, 'moved otherwise').to.deep.eq({});
      expect(verifyRailReward(refuge, produced(3), produced(2)).mismatches, 'and paid whole it is kept').to.deep.eq([]);
    });

    it('a CAUSE row that disagrees holds NOTHING — an answer is never shown after a cause that was not', () => {
      const verdict = verifyRailReward({cause: [TR], reactions: [GREENS]}, view({tr: 20, mc: 0}), view({tr: 22, mc: 2}));
      expect(verdict.cause).deep.eq([]);
      expect(verdict.reactions).deep.eq([]);
      expect(verdict.mismatches).deep.eq(['stock:rating: expected +1, applied +2']);
    });

    it('a production row reads the production field', () => {
      const spec: ResourceTransferSpec = {channel: 'production', resource: 'megacredits', amount: 1};
      expect(verifyRailReward({cause: [spec], reactions: []}, view({mcProd: 2}), view({mcProd: 3})).cause).deep.eq([spec]);
    });

    it('a CARD THAT ENTERED THE TABLE in this very response counts from zero — «including this» lands on the card just played (stage 8: Olympus Conference, Carbon Nanosystems)', () => {
      // The card's own effect answers its own tag: the table's answer targets the card the play just put down. The view
      // before has no such card on the tableau — it was «not a rail row», the token never flew, the capsule ticked.
      const spec: ResourceTransferSpec = {channel: 'card-resource', resource: 'science', amount: 1, targetCard: CardName.OLYMPUS_CONFERENCE};
      const withTableau = (tableau: Array<{name: CardName, resources?: number}>): PlayerViewModel => {
        const v = view({});
        (v.thisPlayer as unknown as {tableau: typeof tableau}).tableau = tableau;
        return v;
      };
      const entered = verifyRailReward({cause: [spec], reactions: []}, withTableau([]), withTableau([{name: CardName.OLYMPUS_CONFERENCE, resources: 1}]));
      expect(entered.mismatches, 'read from zero').deep.eq([]);
      expect(entered.cause).deep.eq([spec]);
      // …and only then: a card on neither view is still no row the page can read.
      const nowhere = verifyRailReward({cause: [spec], reactions: []}, withTableau([]), withTableau([]));
      expect(nowhere.mismatches).deep.eq(['card-resource:science@Olympus Conference: not a rail row']);
      // A card that moved otherwise after entering is still named.
      const otherwise = verifyRailReward({cause: [spec], reactions: []}, withTableau([]), withTableau([{name: CardName.OLYMPUS_CONFERENCE, resources: 2}]));
      expect(otherwise.mismatches).deep.eq(['card-resource:science@Olympus Conference: expected +1, applied +2']);
    });

    it('no pair of views of ONE seat (a first view, another seat\'s): nothing is held', () => {
      expect(verifyRailReward({cause: [TR], reactions: []}, undefined, view({tr: 21})).cause).deep.eq([]);
      expect(verifyRailReward({cause: [TR], reactions: []}, view({tr: 20}, 'p-other'), view({tr: 21})).cause).deep.eq([]);
    });
  });

  describe('the holds — seeded in the apply block, released in order, never left standing', () => {
    it('SEED holds every verified row on the rail and raises a BLOCKING hold that names itself', () => {
      const before = blockingAnimationHoldCount();
      expect(seedRailReward(KEY, {cause: [TR], reactions: [GREENS]}, view({tr: 20, mc: 0}), view({tr: 21, mc: 2}))).is.true;
      expect(heldStock(RATING_RAIL_KEY)).eq(1);
      expect(heldStock('megacredits')).eq(2);
      expect(railRewardPending(KEY)).is.true;
      expect(blockingAnimationHoldCount()).eq(before + 1);
      expect(activeAnimationHoldLabels().some((label) => label.startsWith('rail-reward'))).is.true;
      releaseRailReward(KEY, 'reset');
      expect(blockingAnimationHoldCount()).eq(before);
    });

    it('a mismatch seeds nothing and is NAMED — the counters tick with the commit', () => {
      expect(seedRailReward(KEY, {cause: [TR], reactions: []}, view({tr: 20}), view({tr: 20}))).is.false;
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(railRewardPending(KEY)).is.false;
      expect(railRewardState.degraded).deep.eq({key: KEY, why: 'mismatch', detail: 'stock:rating: expected +1, applied +0'});
    });

    it('a reward let go before its flight is a story: untold by its owner\'s word, counted for a net, nothing for a screen that left', () => {
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      const untold = (column: string) => storyBookSnapshot().tally['token:rail-reward']?.untold[column] ?? 0;
      const seed = () => seedRailReward(KEY, {cause: [TR], reactions: [GREENS]}, view({tr: 20, mc: 0}), view({tr: 21, mc: 2}));
      const [gone, ceiling] = ['host-gone@painted', 'ceiling@painted'].map(untold);
      try {
        seed();
        releaseRailReward(KEY, 'unmount');
        expect(said.join('\n')).to.contain('[story] untold token:rail-reward — host-gone, shown ticked — 2 units — test-owner: stock:rating+1, stock:megacredits+2 — let go while held (unmount)');
        expect(untold('host-gone@painted')).eq(gone + 1);
        said.length = 0;
        // The hold's ceiling has a line of its own: the story is counted, never said twice.
        seed();
        releaseRailReward(KEY, 'ceiling');
        expect(untold('ceiling@painted')).eq(ceiling + 1);
        // The game screen left: nobody is owed anything.
        seed();
        releaseRailReward(KEY, 'reset');
        expect(said.filter((line) => line.startsWith('[story]'))).deep.eq([]);
        // The player folded the workspace that pays it: skipped by their choice, in silence.
        const skipped = storyBookSnapshot().tally['token:rail-reward']?.cut ?? 0;
        workspaceStackState.parked = [{kind: 'card-actions'}] as unknown as typeof workspaceStackState.parked;
        seed();
        releaseRailReward(KEY, 'unmount');
        expect(storyBookSnapshot().tally['token:rail-reward']?.cut).eq(skipped + 1);
        expect(said.filter((line) => line.startsWith('[story]'))).deep.eq([]);
      } finally {
        console.warn = warn;
        workspaceStackState.parked = [];
      }
      expect(unbalanced(storyBookSnapshot().tally, storyBookSnapshot().open)).deep.eq([]);
    });

    it('an interrupt releases every row at once, idempotently, and a later flight finds nothing', async () => {
      seedRailReward(KEY, {cause: [TR], reactions: [GREENS]}, view({tr: 20, mc: 0}), view({tr: 21, mc: 2}));
      releaseRailReward(KEY, 'unmount');
      releaseRailReward(KEY, 'unmount');
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(heldStock('megacredits')).eq(0);
      expect(railRewardPending(KEY)).is.false;
      expect(await flyRailReward(KEY, () => ({x: 10, y: 10}))).eq('none');
    });

    it('reduced motion: nothing is held and nothing is owed — the final values at once', async () => {
      reduceMotionOverrideState.enabled = true;
      expect(seedRailReward(KEY, {cause: [TR], reactions: [GREENS]}, view({tr: 20, mc: 0}), view({tr: 21, mc: 2}))).is.false;
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(railRewardPending(KEY)).is.false;
      expect(await flyRailReward(KEY, () => ({x: 1, y: 1}))).eq('none');
      expect(railRewardState.degraded, 'reduced motion is not a degradation').is.undefined;
    });

    it('a second seed of one owner never doubles the hold', () => {
      seedRailReward(KEY, {cause: [TR], reactions: []}, view({tr: 20}), view({tr: 21}));
      seedRailReward(KEY, {cause: [TR], reactions: []}, view({tr: 20}), view({tr: 21}));
      expect(heldStock(RATING_RAIL_KEY)).eq(1);
      expect(railRewardState.entries).has.lengthOf(1);
    });

    it('two owners hold one row together and release only their own', () => {
      seedRailReward('a', {cause: [TR], reactions: []}, view({tr: 20}), view({tr: 21}));
      seedRailReward('b', {cause: [TR], reactions: []}, view({tr: 20}), view({tr: 21}));
      expect(heldStock(RATING_RAIL_KEY)).eq(2);
      releaseRailReward('a', 'reset');
      expect(heldStock(RATING_RAIL_KEY), 'the other owner\'s token is still owed').eq(1);
    });
  });

  describe('the flight — the cause ticks first, the table\'s answer one beat after; a lost flight names itself', () => {
    it('no measurable row (no rail in this DOM): the token is not flown, the reason is named, the cause ticks NOW and the reaction LATER', async () => {
      seedRailReward(KEY, {cause: [TR], reactions: [GREENS]}, view({tr: 20, mc: 0}), view({tr: 21, mc: 2}));
      const flown = flyRailReward(KEY, () => ({x: 100, y: 100}));
      // The framework resolves a lost flight in its own microtasks: let them run, but no timer.
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      expect(heldStock(RATING_RAIL_KEY), 'the cause has ticked').eq(0);
      expect(heldStock('megacredits'), 'the answer waits for its own beat — never the same tick as its cause').eq(2);
      expect(railRewardPending(KEY)).is.true;
      expect(await flown).eq('degraded');
      expect(heldStock('megacredits')).eq(0);
      expect(railRewardPending(KEY)).is.false;
      expect(railRewardState.degraded).deep.eq({key: KEY, why: 'no-destination', detail: `stock:rating+1 — ${PLACE_NOT_MOUNTED}`});
    });

    it('no origin (the paying icon could not be measured): named `no-origin`, nothing hangs — and SAID through the story book\'s door, in every build (stage 8, slice 1b)', async () => {
      seedRailReward(KEY, {cause: [TR], reactions: []}, view({tr: 20}), view({tr: 21}));
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      try {
        expect(await flyRailReward(KEY, () => undefined)).eq('degraded');
      } finally {
        console.warn = warn;
      }
      // (Nobody else shows a token that has nowhere to be born: the door — no-source, the counter ticked.)
      expect(said.filter((line) => line.startsWith(`[story] untold token:rail-reward — no-source, shown ticked — ${KEY}: no origin painted to be born on`)), 'the door said it once').to.have.length(1);
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(railRewardState.degraded).deep.eq({key: KEY, why: 'no-origin', detail: 'stock:rating+1'});
      expect(railRewardPending(KEY)).is.false;
    });

    /*
     * #388 — the scheduled Autopilot 48382632700 (game 235019, deterministic on a repeat): «[story] untold
     * token:rail-reward — no-source, shown ticked — neutral-rally: nothing on screen to be born on —
     * stock:megacredits+10». The rally HAD handed the run its count chip; the engine judged it not painted and said
     * only THAT. The line names the verdict of the very element now — what made it not painted is the finding.
     */
    it('an origin handed as an OBJECT and judged not painted: the line names that element\'s verdict (#388)', async () => {
      seedRailReward(KEY, {cause: [TR], reactions: []}, view({tr: 20}), view({tr: 21}));
      const chip = document.createElement('span');
      chip.className = 'con-band__num';     // never attached: the verdict reads it unmounted
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      try {
        expect(await flyRailReward(KEY, () => ({el: chip, fx: 0.5, fy: 0.5}))).eq('degraded');
      } finally {
        console.warn = warn;
      }
      expect(said.filter((line) => line.startsWith(`[story] untold token:rail-reward — no-source, shown ticked — ${KEY}: nothing on screen to be born on — stock:rating+1 — span.con-band__num (unmounted)`)),
        'the door names the origin and its verdict').to.have.length(1);
      expect(railRewardState.degraded).deep.eq({key: KEY, why: 'no-source', detail: 'stock:rating+1 — span.con-band__num (unmounted)'});
    });

    it('an interrupt DURING the answer\'s beat releases the reaction and settles the flight\'s promise', async () => {
      seedRailReward(KEY, {cause: [TR], reactions: [GREENS]}, view({tr: 20, mc: 0}), view({tr: 21, mc: 2}));
      const flown = flyRailReward(KEY, () => ({x: 100, y: 100}));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      expect(heldStock('megacredits')).eq(2);
      releaseRailReward(KEY, 'unmount');
      expect(heldStock('megacredits')).eq(0);
      expect(await flown).eq('degraded');
    });

    it('a reward is flown once: a second call for the same owner is `none`', async () => {
      seedRailReward(KEY, {cause: [TR], reactions: []}, view({tr: 20}), view({tr: 21}));
      const first = flyRailReward(KEY, () => ({x: 1, y: 1}));
      expect(await flyRailReward(KEY, () => ({x: 1, y: 1}))).eq('none');
      await first;
    });

    it('a production cause holds the production zone', () => {
      const spec: ResourceTransferSpec = {channel: 'production', resource: 'megacredits', amount: 1};
      seedRailReward(KEY, {cause: [spec], reactions: []}, view({mcProd: 0}), view({mcProd: 1}));
      expect(heldProduction('megacredits')).eq(1);
    });
  });

  /**
   * A REWARD THAT LANDS ON A CARD (TR27 Aurora Station: two floater tokens onto
   * the chosen Venus card, then +1 M€ production): the card's own counter is
   * the row the promise is checked against, the two printed icons stay two
   * tokens, the points the floaters bring the card ride the rail's VP cell and
   * are released with the token that brings them — and a response that paid
   * nothing of it yet is OWED, not wrong.
   */
  describe('a card-resource cause — the card pays a card', () => {
    const HABS = 'Floating Habs';
    const token = (): ResourceTransferSpec => ({channel: 'card-resource', resource: 'floater', amount: 1, targetCard: HABS as never});
    const PROD: ResourceTransferSpec = {channel: 'production', resource: 'megacredits', amount: 1};
    const cardView = (floaters: number, mcProd: number, vp: number): PlayerViewModel => {
      const v = view({mcProd});
      (v.thisPlayer as unknown as {tableau: unknown}).tableau = [{name: HABS, resources: floaters}];
      (v.thisPlayer as unknown as {victoryPointsBreakdown: unknown}).victoryPointsBreakdown = {total: vp};
      return v;
    };

    it('the card\'s counter is the row: two tokens of one each, kept apart; the points held with the token that brings them', () => {
      const a = token();
      const b = token();
      const verdict = verifyRailReward({cause: [a, b, PROD], reactions: [], vp: [1, 0, 0]}, cardView(1, 0, 20), cardView(3, 1, 21));
      expect(verdict.mismatches).deep.eq([]);
      expect(verdict.cause, 'two printed icons are two flights — never merged').deep.eq([a, b, PROD]);
      expect(verdict.vp).deep.eq([1, 0, 0]);
      expect(verdict.owed).is.false;
    });

    it('a card that moved otherwise holds nothing and names the row', () => {
      const verdict = verifyRailReward({cause: [token(), token(), PROD], reactions: [], vp: [1, 0, 0]}, cardView(1, 0, 20), cardView(2, 1, 20));
      expect(verdict.cause).deep.eq([]);
      expect(verdict.mismatches).deep.eq([`card-resource:floater@${HABS}: expected +2, applied +1`]);
    });

    it('a score that moved otherwise keeps the tokens and holds no point — named', () => {
      const verdict = verifyRailReward({cause: [token(), token(), PROD], reactions: [], vp: [1, 0, 0]}, cardView(1, 0, 20), cardView(3, 1, 22));
      expect(verdict.cause).has.lengthOf(3);
      expect(verdict.vp).deep.eq([]);
      expect(verdict.mismatches).deep.eq(['vp: expected +1, applied +2']);
    });

    it('OWED: nothing of the cause applied yet (the target asked live, or parked) — not a mismatch to hold, an answer to wait for', () => {
      const verdict = verifyRailReward({cause: [token(), token(), PROD], reactions: [], vp: [1, 0, 0]}, cardView(1, 0, 20), cardView(1, 0, 20));
      expect(verdict.owed).is.true;
      expect(verdict.cause).deep.eq([]);
    });

    it('a SPEND takes its card\'s points WITH it (TR29: a fighter off Formula Zero) — the VP cell held signed, released on the departure', async () => {
      const FZ = 'Formula Zero';
      const spend: ResourceTransferSpec = {channel: 'card-resource', resource: 'fighter', amount: 1, targetCard: FZ as never, direction: 'loss'};
      const fzView = (fighters: number, vp: number): PlayerViewModel => {
        const v = view({});
        (v.thisPlayer as unknown as {tableau: unknown}).tableau = [{name: FZ, resources: fighters}];
        (v.thisPlayer as unknown as {victoryPointsBreakdown: unknown}).victoryPointsBreakdown = {total: vp};
        return v;
      };
      expect(verifyRailReward({cause: [spend], reactions: [], vp: [-1]}, fzView(1, 20), fzView(0, 19)).mismatches).deep.eq([]);
      expect(seedRailReward(KEY, {cause: [spend], reactions: [], vp: [-1]}, fzView(1, 20), fzView(0, 19))).is.true;
      expect(heldCardResource('fighter'), 'the satellite reads the fighter until it leaves').eq(-1);
      expect(heldVictoryPoints(), 'the cell reads the point until it leaves').eq(-1);
      reduceMotionOverrideState.enabled = true;
      expect(await flyRailReward(KEY, () => ({x: 1, y: 1}))).eq('landed');
      expect(heldCardResource('fighter')).eq(0);
      expect(heldVictoryPoints()).eq(0);
    });

    it('seeded: the satellite\'s floaters, the production and the VP cell held; each token releases its own share on its touchdown', async () => {
      const a = token();
      const b = token();
      expect(seedRailReward(KEY, {cause: [a, b, PROD], reactions: [], vp: [1, 0, 0]}, cardView(1, 0, 20), cardView(3, 1, 21))).is.true;
      expect(heldCardResource('floater')).eq(2);
      expect(heldProduction('megacredits')).eq(1);
      expect(heldVictoryPoints(), 'the point the first floater brings is withheld with it').eq(1);
      reduceMotionOverrideState.enabled = true; // no geometry here: every token «lands» at once, in order
      expect(await flyRailReward(KEY, () => ({x: 1, y: 1}))).eq('landed');
      expect(heldCardResource('floater')).eq(0);
      expect(heldVictoryPoints()).eq(0);
      expect(heldProduction('megacredits')).eq(0);
    });
  });

  /*
   * THE REACTOR'S ANSWER («СРАБАТЫВАНИЕ КАРТЫ — ОДИН ФРЕЙМВОРК»): the answer flight may PREPARE (the reactor rises)
   * before the origins are asked, SPLIT a held row into its own tokens (a wave of six off the printed heat — the sum the
   * held amount, each ticking on its own touchdown), and is told ONCE when every token has landed or the answer ticked.
   */
  describe('the answer flight prepares, splits and is told it is done', () => {
    const HEAT: ResourceTransferSpec = {channel: 'stock', resource: 'heat', amount: 6};
    const heatView = (heat: number, tr: number) => ({...view({tr}), thisPlayer: {...view({tr}).thisPlayer, heat}} as unknown as PlayerViewModel);

    it('prepare runs before any origin is asked; tokensOf splits the row; onDone fires once after the last touchdown', async () => {
      const log: Array<string> = [];
      expect(seedRailReward(KEY, {cause: [TR], reactions: [HEAT]}, heatView(0, 20), heatView(6, 21))).is.true;
      expect(heldStock('heat')).eq(6);
      reduceMotionOverrideState.enabled = true; // no geometry: every token «lands» at once, in order
      const asked: Array<number> = [];
      await flyRailReward(KEY, () => ({x: 1, y: 1}), {
        prepare: async () => {
          log.push('prepare');
        },
        tokensOf: (spec) => Array.from({length: spec.amount}, () => ({...spec, amount: 1})),
        originOf: (spec) => {
          log.push('origin');
          asked.push(spec.amount);
          return {x: 2, y: 2};
        },
        onLeft: () => log.push('left'),
        onDone: () => log.push('done'),
      });
      expect(log[0], 'the reactor rose before a token was born').eq('prepare');
      expect(asked, 'six tokens of one, each asked its own origin').deep.eq([1, 1, 1, 1, 1, 1]);
      expect(log.filter((e) => e === 'done'), 'told once').to.have.lengthOf(1);
      expect(heldStock('heat')).eq(0);
      expect(railRewardState.lastAnswer?.flown).to.have.lengthOf(6);
    });

    it('a split whose sum is not the held amount is refused — the row keeps its one token', async () => {
      expect(seedRailReward(KEY, {cause: [TR], reactions: [HEAT]}, heatView(0, 20), heatView(6, 21))).is.true;
      reduceMotionOverrideState.enabled = true;
      const asked: Array<number> = [];
      await flyRailReward(KEY, () => ({x: 1, y: 1}), {
        tokensOf: () => [{...HEAT, amount: 2}],
        originOf: (spec) => {
          asked.push(spec.amount);
          return {x: 2, y: 2};
        },
        onLeft: () => {},
      });
      expect(asked).deep.eq([6]);
      expect(heldStock('heat')).eq(0);
    });

    it('an entry released while the reactor prepares launches nothing — and is still told it is done', async () => {
      const log: Array<string> = [];
      expect(seedRailReward(KEY, {cause: [TR], reactions: [HEAT]}, heatView(0, 20), heatView(6, 21))).is.true;
      reduceMotionOverrideState.enabled = true;
      await flyRailReward(KEY, () => ({x: 1, y: 1}), {
        prepare: async () => {
          releaseRailReward(KEY, 'stage left');
        },
        originOf: () => {
          log.push('origin');
          return {x: 2, y: 2};
        },
        onLeft: () => log.push('left'),
        onDone: () => log.push('done'),
      });
      expect(log).to.not.include('origin');
      expect(log.filter((e) => e === 'done')).to.have.lengthOf(1);
      expect(heldStock('heat')).eq(0);
    });
  });
});
