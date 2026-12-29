import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ActionPreviewBranch} from '@/common/models/ActionPreviewModel';
import {Payment} from '@/common/inputs/Payment';
import {blockingAnimationHoldCount} from '@/client/components/presentation/animationHold';
import {Tag} from '@/common/cards/Tag';
import {playRailReward} from '@/client/console/consoleActionCommit';
import {
  abortPlayedHero, armPlayedHero, playedHeroCardGainTotals, playedHeroCardTargets, playedHeroState, rewardBeatOwed, seedPlayedHeroRewardHold,
} from '@/client/console/played/consolePlayedHero';
import {PlayReaction} from '@/client/console/played/receivingStageModel';
import {beginPanelRewardHold, cardResourceLanded, clearPanelRewardHold, heldCardCapsule, heldProduction, heldStock, releasePanelRewardHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY} from '@/client/console/resourceTransfer/resourceTransferModel';
import {railRewardState, resetRailRewards} from '@/client/console/resourceTransfer/railReward';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {closeTellerBlock, openTellerBlock} from '@/client/console/resourceTransfer/oneTeller';
import {snapshotRailHolds} from '@/client/console/cardReaction/cardReactionDirector';

/*
 * PL-001 FOR PLAYS — the landing scene's RAIL HALF (`consolePlayedHero.ts`):
 * the play's direct TR and the table's answer to it, promised at the arm,
 * checked against the two views in the apply block (`seedPlayedHeroRewardHold`
 * → `railReward.seedRailReward`), held until the reward beat flies them — and
 * released by every ending that does not. The flight itself is the reward
 * beat's (DOM — pinned end to end by `console-play-tr-reward`).
 */
const BRIBED = CardName.BRIBED_COMMITTEE;
const DOME = CardName.MAGNETIC_FIELD_DOME;

function view(p: {tr: number, mc: number, plantProd?: number, energyProd?: number}): PlayerViewModel {
  return {
    id: 'p-viewer',
    thisPlayer: {
      color: 'blue',
      terraformRating: p.tr,
      megacredits: p.mc,
      energy: 0, steel: 0, titanium: 0, plants: 0, heat: 0,
      megacreditProduction: 0, steelProduction: 0, titaniumProduction: 0,
      plantProduction: p.plantProd ?? 0, energyProduction: p.energyProd ?? 0, heatProduction: 0,
      tableau: [],
    },
  } as unknown as PlayerViewModel;
}

const pay = (megacredits: number): Payment => ({megacredits} as Payment);

/** The server's chips of Bribed Committee («Raise your TR 2 steps»). */
function bribedBranch(): ActionPreviewBranch {
  return {
    index: -1, title: '', available: true, renderKeys: [], steps: [],
    effects: [{direction: 'gain', icon: 'tr', amount: 2, current: 20, resulting: 22}],
  } as ActionPreviewBranch;
}

/** Magnetic Field Dome: −2 energy production, +1 plant production, +1 TR. */
function domeBranch(): ActionPreviewBranch {
  return {
    index: -1, title: '', available: true, renderKeys: [], steps: [],
    effects: [
      {direction: 'cost', icon: 'energy', amount: 2, current: 2, resulting: 0, note: 'production'},
      {direction: 'gain', icon: 'plants', amount: 1, current: 0, resulting: 1, note: 'production'},
      {direction: 'gain', icon: 'tr', amount: 1, current: 20, resulting: 21},
    ],
  } as ActionPreviewBranch;
}

const greens = (amount: number) => [{channel: 'stock' as const, resource: 'megacredits', amount}];

describe('the played-card scene\'s rail half — PL-001 for plays', () => {
  afterEach(() => {
    reduceMotionOverrideState.enabled = false;
    abortPlayedHero();
    resetRailRewards();
    clearPanelRewardHold();
  });

  describe('the PLAN (pure)', () => {
    it('a direct TR is the cause; the play\'s price and the branch\'s own moves are KNOWN', () => {
      const rail = playRailReward(domeBranch(), domeBranch().effects, {}, {}, pay(5), greens(2));
      expect(rail?.cause).deep.eq([{channel: 'stock', resource: RATING_RAIL_KEY, amount: 1}]);
      expect(rail?.reactions).deep.eq(greens(2));
      expect(rail?.known).deep.eq({'production:energy': -2, 'production:plants': 1, 'stock:megacredits': -5});
    });

    it('no direct TR and no answer: no rail half', () => {
      const noTr = {...domeBranch(), effects: domeBranch().effects.filter((e) => e.icon !== 'tr')};
      expect(playRailReward(noTr, noTr.effects, {}, {}, pay(5), [])).is.undefined;
    });

    it('PL-035 — no direct TR but an answer of the table: the rail half holds the answer alone (no cause), the price and the branch\'s moves KNOWN', () => {
      const noTr = {...domeBranch(), effects: domeBranch().effects.filter((e) => e.icon !== 'tr')};
      const rail = playRailReward(noTr, noTr.effects, {}, {}, pay(5), [{channel: 'production', resource: 'megacredits', amount: 1}]);
      expect(rail?.cause).deep.eq([]);
      expect(rail?.reactions).deep.eq([{channel: 'production', resource: 'megacredits', amount: 1}]);
      expect(rail?.known).deep.eq({'production:energy': -2, 'production:plants': 1, 'stock:megacredits': -5});
    });

    it('a DRAW does not own a play\'s TR (UNMI Contractor) — an action\'s draw still does', () => {
      const branch = {...bribedBranch(), effects: [...bribedBranch().effects, {direction: 'gain', icon: 'cards', amount: 1, note: 'draw'}]} as ActionPreviewBranch;
      expect(playRailReward(branch, branch.effects, {}, {}, undefined, [])?.cause).deep.eq([{channel: 'stock', resource: RATING_RAIL_KEY, amount: 2}]);
    });

    it('a scale or a placement owns the TR — nothing for the rail', () => {
      const scale = {...bribedBranch(), effects: [{direction: 'gain', icon: 'temperature', amount: 2, unit: '°C'}, ...bribedBranch().effects]} as ActionPreviewBranch;
      expect(playRailReward(scale, scale.effects, {}, {}, undefined, [])).is.undefined;
      const tile = {...bribedBranch(), steps: [{kind: 'boardPlacement'}]} as unknown as ActionPreviewBranch;
      expect(playRailReward(tile, tile.effects, {}, {}, undefined, [])).is.undefined;
    });
  });

  describe('SEED — in the apply block, against the two views', () => {
    it('Bribed Committee: the rating held (+2), the Greens\' answer held, the price ticks with the commit', () => {
      armPlayedHero(BRIBED, true, {manualTableOpen: false, rail: playRailReward(bribedBranch(), bribedBranch().effects, {}, {}, pay(7), greens(4))});
      // 60 − 7 (the price, known) + 4 (the Greens' answer): the row moved by −3.
      seedPlayedHeroRewardHold(view({tr: 20, mc: 60}), view({tr: 22, mc: 57}));
      expect(heldStock(RATING_RAIL_KEY)).eq(2);
      expect(heldStock('megacredits'), 'the answer is held; the price is not').eq(4);
      expect(railRewardState.entries.map((e) => e.key)).deep.eq([`played-hero:${BRIBED}`]);
      expect(blockingAnimationHoldCount(), 'a held reward holds the foreground').greaterThan(0);
    });

    /*
     * A SCALE STEPS ON BY ITSELF (the pass at the brink, 2026-12-28 — Atmospheric Enhancers at 7 % of oxygen, in the opening): two steps are printed, the mark of
     * 8 % raises the temperature, and the rating rises by three. Two were promised, the check refused them all, and nobody told any.
     */
    it('the step a scale\'s own mark makes is told by the card that crossed it — on its printed icon, with the rest', () => {
      const branch = {...bribedBranch(), effects: [
        {direction: 'gain', icon: 'oxygen', amount: 2, unit: '%'}, {direction: 'gain', icon: 'tr', amount: 2, implied: true},
      ]} as ActionPreviewBranch;
      const at = (tr: number, oxygenLevel: number, temperature: number) => {
        const seen = view({tr, mc: 60});
        return {...seen, game: {...seen.game, oxygenLevel, temperature, venusScaleLevel: 6}} as typeof seen;
      };
      const play = (): void => armPlayedHero(BRIBED, true, {manualTableOpen: false, rail: playRailReward(branch, branch.effects, {}, {}, undefined, [], {startHost: true})});
      const born = (): Array<string | undefined> => railRewardState.entries.flatMap((e) => e.cause.map((spec) => spec.bornOn));
      play();
      seedPlayedHeroRewardHold(at(20, 7, -2), at(23, 9, 0));
      expect(heldStock(RATING_RAIL_KEY)).eq(3);
      expect(born()).deep.eq(['oxygen', 'oxygen', 'oxygen']);
      // (A rise that is not the scales' own arithmetic is held by nobody, as before.)
      abortPlayedHero();
      resetRailRewards();
      clearPanelRewardHold();
      play();
      seedPlayedHeroRewardHold(at(20, 7, -2), at(24, 9, 0));
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
    });

    it('the card\'s own gains and its TR are held side by side (the Dome: the production wave, then the TR)', () => {
      armPlayedHero(DOME, false, {
        manualTableOpen: false,
        rewards: [{channel: 'production', resource: 'plants', amount: 1}],
        rail: playRailReward(domeBranch(), domeBranch().effects, {}, {}, pay(5), greens(2)),
      });
      seedPlayedHeroRewardHold(view({tr: 20, mc: 60, energyProd: 2}), view({tr: 21, mc: 57, plantProd: 1}));
      expect(heldProduction('plants')).eq(1);
      expect(heldStock(RATING_RAIL_KEY)).eq(1);
      expect(heldStock('megacredits')).eq(2);
    });

    /*
     * THE ONE-TELLER LEDGER (stage 8, slice 3): the table's rail answer of a play with no rating to ride (PL-035) that the
     * views did not keep is SUSPECTED, and the apply block's end judges it — a row another teller held after the check is
     * told by it (P63 under Business Empire: the card-reaction stage flies the reactor nobody held), a row nobody held is
     * said untold. Off the block, the developer's line as before.
     */
    it('the rail answer the views did not keep, and nobody held after its check: said untold at the apply block\'s end', () => {
      const noTr = {...domeBranch(), effects: domeBranch().effects.filter((e) => e.icon !== 'tr')};
      const answer = {channel: 'production' as const, resource: 'megacredits', amount: 1};
      const arm = () => armPlayedHero(DOME, false, {manualTableOpen: false, rail: playRailReward(noTr, noTr.effects, {}, {}, pay(5), [answer])});
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      const before = view({tr: 20, mc: 60, energyProd: 2});
      const after = view({tr: 20, mc: 55, plantProd: 1}); // the answer's M€ production never came
      try {
        arm();
        openTellerBlock(after, snapshotRailHolds);
        seedPlayedHeroRewardHold(before, after);
        expect(said.filter((line) => line.startsWith('[story]')), 'judged at the block\'s end, never at the check').deep.eq([]);
        closeTellerBlock();
        expect(said.filter((line) => line.startsWith('[story]'))).deep.eq([
          `[story] untold token:played-rail-answer — mismatch, shown ticked — ${DOME}: the rail answer — production:megacredits: expected +1, applied +0`,
        ]);
        abortPlayedHero();
        said.splice(0);
        arm();
        seedPlayedHeroRewardHold(before, after); // off the apply block
        expect(said.filter((line) => line.startsWith('[story]')), 'off the block: the developer\'s line').deep.eq([]);
      } finally {
        console.warn = warn;
        closeTellerBlock();
      }
    });

    /*
     * THE MERGE's FEE GOES OFF THE SAME ROW IN THE SAME ANSWER (#414 — the browser's game 271021: Viron merged into the
     * lineage, +48 M€ and an answer of 2, then the merge's 42). The answer was paid; a held 2 would read the row at a
     * number no state of the game had, so it is not held — and nobody owes its story. The server's own count of what it
     * paid decides (`railGains`): an answer it did not pay is still said, and says what the expectation is made of.
     */
    it('a merge\'s fee over a PAID answer is the row ticking once; an answer that was not paid is still said untold', () => {
      const merged = {cause: [], reactions: [{channel: 'stock' as const, resource: 'megacredits', amount: 2}], known: {'stock:megacredits': 48}};
      const counted = (mc: number, paid: number) => ({...view({tr: 20, mc}), railGains: {'stock:megacredits': paid}} as PlayerViewModel);
      const saidOf = (after: PlayerViewModel, rewardsAgainstAnswer = true): Array<string> => {
        const said: Array<string> = [];
        const warn = console.warn;
        console.warn = (...args: Array<unknown>) => {
          said.push(args.map(String).join(' '));
        };
        try {
          armPlayedHero(CardName.VIRON, false, {manualTableOpen: false, rail: merged, rewardsAgainstAnswer});
          openTellerBlock(after, snapshotRailHolds);
          seedPlayedHeroRewardHold(counted(60, 0), after);
          expect(heldStock('megacredits'), 'never held over a fee').eq(0);
          closeTellerBlock();
        } finally {
          console.warn = warn;
          abortPlayedHero();
        }
        return said.filter((line) => line.startsWith('[story]'));
      };
      expect(saidOf(counted(68, 50)), '+48 +2 −42: paid, and the fee over it').deep.eq([]);
      expect(saidOf(counted(66, 48)), 'the 2 never came').deep.eq([
        '[story] untold token:played-rail-answer — mismatch, shown ticked — Viron: the rail answer — stock:megacredits: expected +50, applied +6 [promised 2, known 48, others 0]',
      ]);
      expect(saidOf(counted(68, 50), false), 'CONTROL — a play that declared no charge').to.have.length(1);
    });

    /*
     * …AND AN ANSWER THE SERVER PAYS AFTER ITS NEXT QUESTION IS A DEBT UNDER THE FEE TOO (#414 — the player's game 279005: Splice
     * merged into the lineage, +44 M€ and the merge's 42 with the press; the purchase asked; and only then the 4 M€ its own
     * tag wakes). The fee hid that nothing of the answer had been paid, and the story was called untold over money the
     * player was about to be shown.
     */
    it('an answer paid behind the fee and the next question is owed until it is paid: told there, or said there', () => {
      const merged = {cause: [], reactions: [{channel: 'stock' as const, resource: 'megacredits', amount: 4}], known: {'stock:megacredits': 44}};
      const counted = (mc: number, paid: number) => ({...view({tr: 20, mc}), railGains: {'stock:megacredits': paid}} as PlayerViewModel);
      const saidOver = (secondHolds: boolean, second: PlayerViewModel, chainOver: boolean): {first: Array<string>, then: Array<string>} => {
        const said: Array<string> = [];
        const warn = console.warn;
        console.warn = (...args: Array<unknown>) => {
          said.push(args.map(String).join(' '));
        };
        const stories = () => said.splice(0).filter((line) => line.startsWith('[story]'));
        const answer = {channel: 'stock' as const, resource: 'megacredits', amount: 4};
        try {
          armPlayedHero(CardName.SPLICE, false, {manualTableOpen: false, rail: merged, rewardsAgainstAnswer: true});
          const after = counted(62, 44);
          openTellerBlock(after, snapshotRailHolds, {gains: after.railGains, chainOver: false});
          seedPlayedHeroRewardHold(counted(60, 0), after);
          expect(heldStock('megacredits'), 'nothing is held over a fee').eq(0);
          closeTellerBlock();
          const first = stories();
          openTellerBlock(second, snapshotRailHolds, {gains: second.railGains, chainOver});
          if (secondHolds) {
            beginPanelRewardHold([answer]);
          }
          closeTellerBlock();
          return {first, then: stories()};
        } finally {
          console.warn = warn;
          if (secondHolds) {
            releasePanelRewardHold(answer);
          }
          abortPlayedHero();
        }
      };
      expect(saidOver(true, counted(66, 48), true), 'paid in the next answer, and a teller held it').deep.eq({first: [], then: []});
      const untold = ['[story] untold token:played-rail-answer — mismatch, shown ticked — Splice: the rail answer — stock:megacredits: expected +48, applied +2 [promised 4, known 44, others 0]'];
      expect(saidOver(false, counted(66, 48), true), 'paid, and nobody showed it').deep.eq({first: [], then: untold});
      expect(saidOver(false, counted(62, 44), true), 'never paid').deep.eq({first: [], then: untold});
    });

    it('a rating that moved by anything else holds NOTHING and names itself', () => {
      armPlayedHero(BRIBED, true, {manualTableOpen: false, rail: playRailReward(bribedBranch(), bribedBranch().effects, {}, {}, pay(7), greens(4))});
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      try {
        seedPlayedHeroRewardHold(view({tr: 20, mc: 60}), view({tr: 23, mc: 57}));
      } finally {
        console.warn = warn;
      }
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(heldStock('megacredits')).eq(0);
      expect(railRewardState.degraded?.why).eq('mismatch');
      // …and NO DOOR for a mismatch (stage 8's worklist): the rows the reward is checked on carry other tellers' units
      // too, so «not the applied view» there is not «nobody showed it» — CI read stories told as untold (48024622506).
      expect(said.filter((line) => line.startsWith('[story]')), 'no story line for a mismatch').to.deep.eq([]);
    });

    it('an answer that disagrees is dropped alone — the TR stays held', () => {
      armPlayedHero(BRIBED, true, {manualTableOpen: false, rail: playRailReward(bribedBranch(), bribedBranch().effects, {}, {}, pay(7), greens(4))});
      seedPlayedHeroRewardHold(view({tr: 20, mc: 60}), view({tr: 22, mc: 53}));
      expect(heldStock(RATING_RAIL_KEY)).eq(2);
      expect(heldStock('megacredits')).eq(0);
    });

    it('a gain the press\'s answer did not pay is not held: whoever pays it tells it («Фора» keeps its steel and M€ for the claim)', () => {
      const twoEach = [{channel: 'stock' as const, resource: 'steel', amount: 2}, {channel: 'stock' as const, resource: 'megacredits', amount: 2}];
      const counted = (mc: number, gains: Record<string, number> | undefined) => ({...view({tr: 20, mc}), railGains: gains} as PlayerViewModel);
      const heldOf = (before: PlayerViewModel, after: PlayerViewModel) => {
        armPlayedHero(CardName.HEAD_START, false, {manualTableOpen: false, rewards: twoEach});
        seedPlayedHeroRewardHold(before, after);
        const held = {steel: heldStock('steel'), megacredits: heldStock('megacredits')};
        abortPlayedHero();
        clearPanelRewardHold();
        return held;
      };
      expect(heldOf(counted(40, {}), counted(40, {})), 'nothing was paid').deep.eq({steel: 0, megacredits: 0});
      expect(heldOf(counted(40, {}), counted(40, {'stock:steel': 2, 'stock:megacredits': 1})), 'row by row: the M€ were paid in part').deep.eq({steel: 2, megacredits: 0});
      expect(heldOf(counted(40, {'stock:steel': 5}), counted(31, {'stock:steel': 7, 'stock:megacredits': 2})), 'paid beside a price of 11').deep.eq({steel: 2, megacredits: 2});
      expect(heldOf(counted(40, undefined), counted(42, undefined)), 'a server that does not count says nothing').deep.eq({steel: 2, megacredits: 2});
    });

    it('seeded ONCE per transaction', () => {
      armPlayedHero(BRIBED, true, {manualTableOpen: false, rail: playRailReward(bribedBranch(), bribedBranch().effects, {}, {}, pay(7), [])});
      seedPlayedHeroRewardHold(view({tr: 20, mc: 60}), view({tr: 22, mc: 53}));
      seedPlayedHeroRewardHold(view({tr: 22, mc: 53}), view({tr: 22, mc: 53}));
      expect(heldStock(RATING_RAIL_KEY)).eq(2);
    });

    describe('THE TABLE\'S ANSWER ON THE CARDS (К-S1 — PL-124): a promised holder is held only when its counter moved by the promise', () => {
      const HOLDER = CardName.VECTOR_COMPUTATIONS;
      const withHolder = (p: {tr: number, mc: number, data: number}): PlayerViewModel => {
        const v = view(p);
        (v.thisPlayer as unknown as {tableau: Array<{name: CardName, resources: number}>}).tableau = [{name: HOLDER, resources: p.data}];
        return v;
      };
      const reaction = (amount: number): PlayReaction => ({spec: {channel: 'card-resource', resource: 'data', amount, targetCard: HOLDER}, tag: Tag.SCIENCE});

      it('a play with NO direct TR and no own gains: the holder\'s capsule is held by exactly the promise; the price ticks with the commit', () => {
        armPlayedHero(CardName.RESEARCH, false, {manualTableOpen: false, reactions: [reaction(2)]});
        seedPlayedHeroRewardHold(withHolder({tr: 20, mc: 60, data: 0}), withHolder({tr: 20, mc: 49, data: 2}));
        expect(heldCardCapsule(HOLDER)).eq(2);
        expect(playedHeroState.reactions).eq('held');
      });

      it('the promised holder is listed among the beat\'s card targets and totals — the stage prewarms it and latches its count', () => {
        armPlayedHero(CardName.RESEARCH, false, {manualTableOpen: false, reactions: [reaction(2)]});
        expect(playedHeroCardTargets()).deep.eq([HOLDER]);
        expect(playedHeroCardGainTotals()).deep.eq({[HOLDER]: 2});
      });

      it('a counter that moved OTHERWISE is not held: it names itself and is tallied as landed (the capsule reads the commit at once)', () => {
        armPlayedHero(CardName.RESEARCH, false, {manualTableOpen: false, reactions: [reaction(2)]});
        const said: Array<string> = [];
        const warn = console.warn;
        console.warn = (...args: Array<unknown>) => {
          said.push(args.map(String).join(' '));
        };
        try {
          seedPlayedHeroRewardHold(withHolder({tr: 20, mc: 60, data: 0}), withHolder({tr: 20, mc: 49, data: 3}));
        } finally {
          console.warn = warn;
        }
        expect(heldCardCapsule(HOLDER)).eq(0);
        expect(playedHeroState.reactions).match(/^mismatch: card-resource:data@Vector Computations/);
        expect(cardResourceLanded(HOLDER), 'tallied as landed without a flight').eq(2);
        // …and SAID in every build, through the story book's door (stage 8, slice 1b — it was a line behind a build flag).
        expect(said.filter((line) => line.startsWith('[story] untold token:played-answer — mismatch, shown ticked')), 'the door said it once').to.have.length(1);
      });

      it('each holder on its own: one that disagrees is dropped alone, the other stays held', () => {
        const other = CardName.DECOMPOSERS;
        const v = (data: number, microbes: number): PlayerViewModel => {
          const x = view({tr: 20, mc: 60});
          (x.thisPlayer as unknown as {tableau: Array<{name: CardName, resources: number}>}).tableau = [{name: HOLDER, resources: data}, {name: other, resources: microbes}];
          return x;
        };
        armPlayedHero(CardName.RESEARCH, false, {manualTableOpen: false, reactions: [
          reaction(2), {spec: {channel: 'card-resource', resource: 'microbe', amount: 1, targetCard: other}},
        ]});
        seedPlayedHeroRewardHold(v(0, 0), v(2, 0));
        expect(heldCardCapsule(HOLDER)).eq(2);
        expect(heldCardCapsule(other)).eq(0);
        expect(playedHeroState.reactions).match(/^mismatch: card-resource:microbe@Decomposers/);
      });

      it('the play\'s OWN gain on the same holder is a KNOWN move beside the promise', () => {
        armPlayedHero(HOLDER, false, {
          manualTableOpen: false,
          rewards: [{channel: 'card-resource', resource: 'data', amount: 2, targetCard: HOLDER}],
          reactions: [reaction(2)],
        });
        // «Including this»: the play puts 2 on itself, the trigger 2 more — the counter moved by 4.
        seedPlayedHeroRewardHold(withHolder({tr: 20, mc: 60, data: 0}), withHolder({tr: 20, mc: 54, data: 4}));
        expect(heldCardCapsule(HOLDER)).eq(4);
        expect(playedHeroState.reactions).eq('held');
      });

      /*
       * THE PRICE OFF A CARD THE COMPOSER CHOSE IS THE PLAY's OWN MOVE TOO (#386 · #387 — the scheduled Autopilot
       * 48382632700, game 235003, the bottle and the browser alike: «Soil Enrichment: the capsules —
       * card-resource:microbe@Decomposers: expected +2, applied +1»). Soil Enrichment spends a microbe of the card the
       * composer's step chose — Decomposers — and Decomposers answers the play's Microbe and Plant tags: −1 and +2 on ONE
       * counter. The answer's check knew only the play's own GAINS, so the +1 it read was «not the promise» and the
       * answer ticked with no token; the spend's own check knew nothing of the answer, so its token never flew either.
       */
      it('the price off a card the composer CHOSE, on the same holder, is a KNOWN move beside the promise — and the promise beside the price', () => {
        const DECOMPOSERS = CardName.DECOMPOSERS;
        const withMicrobes = (mc: number, microbes: number): PlayerViewModel => {
          const v = view({tr: 20, mc});
          (v.thisPlayer as unknown as {tableau: Array<{name: CardName, resources: number}>}).tableau = [{name: DECOMPOSERS, resources: microbes}];
          return v;
        };
        armPlayedHero(CardName.SOIL_ENRICHMENT, true, {
          manualTableOpen: false,
          targetSpends: [{channel: 'card-resource', resource: 'microbe', amount: 1, targetCard: DECOMPOSERS, direction: 'loss'}],
          reactions: [{spec: {channel: 'card-resource', resource: 'microbe', amount: 2, targetCard: DECOMPOSERS}, tag: Tag.MICROBE}],
        });
        const said: Array<string> = [];
        const warn = console.warn;
        console.warn = (...args: Array<unknown>) => {
          said.push(args.map(String).join(' '));
        };
        try {
          // −1 the play spent, +2 the table answered: the counter moved by +1.
          seedPlayedHeroRewardHold(withMicrobes(60, 3), withMicrobes(54, 4));
        } finally {
          console.warn = warn;
        }
        expect(playedHeroState.reactions, 'the answer is held — the spend is a known move beside it').eq('held');
        expect(heldCardCapsule(DECOMPOSERS)).eq(2);
        expect(said.filter((line) => line.startsWith('[story]')), 'no story untold').to.deep.eq([]);
        // A counter that moved otherwise still names itself (the spend known, the answer not what was promised):
        armPlayedHero(CardName.SOIL_ENRICHMENT, true, {
          manualTableOpen: false,
          targetSpends: [{channel: 'card-resource', resource: 'microbe', amount: 1, targetCard: DECOMPOSERS, direction: 'loss'}],
          reactions: [{spec: {channel: 'card-resource', resource: 'microbe', amount: 2, targetCard: DECOMPOSERS}, tag: Tag.MICROBE}],
        });
        console.warn = () => {};
        try {
          seedPlayedHeroRewardHold(withMicrobes(60, 3), withMicrobes(54, 5));
        } finally {
          console.warn = warn;
        }
        expect(playedHeroState.reactions).match(/^mismatch: card-resource:microbe@Decomposers: expected \+1, applied \+2/);
      });

      it('TWO answers on ONE counter are read together: Decomposers wakes on each of its own two tags, a microbe a time (#387 — game 281006)', () => {
        const woken = (tag: Tag): PlayReaction => ({spec: {channel: 'card-resource', resource: 'data', amount: 1, targetCard: HOLDER}, tag});
        armPlayedHero(HOLDER, false, {manualTableOpen: false, reactions: [woken(Tag.SCIENCE), woken(Tag.EARTH)]});
        seedPlayedHeroRewardHold(withHolder({tr: 20, mc: 60, data: 0}), withHolder({tr: 20, mc: 54, data: 2}));
        expect(playedHeroState.reactions, 'each beside the other: the counter moved by both').eq('held');
        expect(heldCardCapsule(HOLDER)).eq(2);
        // …and a counter that took only one of them holds neither: which of the two came is nobody's to say.
        abortPlayedHero();
        const warn = console.warn;
        console.warn = () => {};
        try {
          armPlayedHero(HOLDER, false, {manualTableOpen: false, reactions: [woken(Tag.SCIENCE), woken(Tag.EARTH)]});
          seedPlayedHeroRewardHold(withHolder({tr: 20, mc: 60, data: 0}), withHolder({tr: 20, mc: 54, data: 1}));
        } finally {
          console.warn = warn;
        }
        expect(playedHeroState.reactions).match(/^mismatch: card-resource:data@Vector Computations: expected \+2, applied \+1/);
        expect(heldCardCapsule(HOLDER)).eq(0);
      });

      it('reduced motion holds nothing; an abort lets go', () => {
        reduceMotionOverrideState.enabled = true;
        armPlayedHero(CardName.RESEARCH, false, {manualTableOpen: false, reactions: [reaction(2)]});
        seedPlayedHeroRewardHold(withHolder({tr: 20, mc: 60, data: 0}), withHolder({tr: 20, mc: 49, data: 2}));
        expect(heldCardCapsule(HOLDER)).eq(0);
        reduceMotionOverrideState.enabled = false;
        armPlayedHero(CardName.RESEARCH, false, {manualTableOpen: false, reactions: [reaction(2)]});
        seedPlayedHeroRewardHold(withHolder({tr: 20, mc: 60, data: 0}), withHolder({tr: 20, mc: 49, data: 2}));
        expect(heldCardCapsule(HOLDER)).eq(2);
        abortPlayedHero();
        expect(heldCardCapsule(HOLDER)).eq(0);
      });
    });

    it('reduced motion holds nothing', () => {
      reduceMotionOverrideState.enabled = true;
      armPlayedHero(BRIBED, true, {manualTableOpen: false, rail: playRailReward(bribedBranch(), bribedBranch().effects, {}, {}, pay(7), greens(4))});
      seedPlayedHeroRewardHold(view({tr: 20, mc: 60}), view({tr: 22, mc: 57}));
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(railRewardState.entries).is.empty;
    });

    it('no transaction, no hold', () => {
      seedPlayedHeroRewardHold(view({tr: 20, mc: 60}), view({tr: 22, mc: 57}));
      expect(playedHeroState.active).is.false;
      expect(railRewardState.entries).is.empty;
    });
  });

  describe('RELEASE — every ending lets go of what it seeded', () => {
    it('an abort ticks the held rows now', () => {
      armPlayedHero(BRIBED, true, {manualTableOpen: false, rail: playRailReward(bribedBranch(), bribedBranch().effects, {}, {}, pay(7), greens(4))});
      seedPlayedHeroRewardHold(view({tr: 20, mc: 60}), view({tr: 22, mc: 57}));
      abortPlayedHero();
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(heldStock('megacredits')).eq(0);
      expect(railRewardState.entries).is.empty;
      expect(blockingAnimationHoldCount()).eq(0);
    });

    it('a new arm never inherits the last transaction\'s promise', () => {
      armPlayedHero(BRIBED, true, {manualTableOpen: false, rail: playRailReward(bribedBranch(), bribedBranch().effects, {}, {}, pay(7), [])});
      armPlayedHero(DOME, false, {manualTableOpen: false});
      seedPlayedHeroRewardHold(view({tr: 20, mc: 60}), view({tr: 22, mc: 53}));
      expect(heldStock(RATING_RAIL_KEY)).eq(0);
      expect(railRewardState.entries).is.empty;
    });
  });
});

describe('consolePlayedHero · the reward beat is owed by ANY held result (P61 · FZ)', () => {
  const none = {rewards: 0, reactions: 0, answers: 0, rail: false, vp: false};

  it('nothing held — no beat', () => {
    expect(rewardBeatOwed(none)).eq(false);
  });

  it('the table rail answer ALONE owes the beat (Ants with Soil Bacteria on the table — no gain, no rating, no points)', () => {
    expect(rewardBeatOwed({...none, answers: 1})).eq(true);
  });

  it('every other member still owes it on its own', () => {
    expect(rewardBeatOwed({...none, rewards: 1})).eq(true);
    expect(rewardBeatOwed({...none, reactions: 1})).eq(true);
    expect(rewardBeatOwed({...none, rail: true})).eq(true);
    expect(rewardBeatOwed({...none, vp: true})).eq(true);
  });
});
