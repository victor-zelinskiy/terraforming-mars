import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ActionPreviewBranch} from '@/common/models/ActionPreviewModel';
import {ActionCommitPlan, armActionCommit, commitRailPlan, resetActionCommit} from '@/client/console/consoleActionCommit';
import {actionCommitRailState, flyActionCommitRail, resetActionCommitRail, seedActionCommitRail} from '@/client/console/consoleActionCommitRail';
import {clearPanelRewardHold, dropTransferEnds, heldCardCapsule, heldStock, registerTransferEnds, resetTransferEnds} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetRailRewards} from '@/client/console/resourceTransfer/railReward';
import {dumpFlowTree, waitTable} from '@/client/console/kernel/flowScope';
import {createOutcomeController, OutcomePort} from '@/client/console/shell/outcomeController';
import {resetWorkspaceOutcome} from '@/client/console/consoleWorkspaceOutcome';
import {resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * THE ACTION COMMIT's WAITS HAVE OWNERS (FREEZE ZERO, stage 3 — the census rows of `consoleActionCommitRail.ts` and the
 * shell's reward wave). The flight's chain is a run of the half's own run (`scene:action-commit-rail`), each of its
 * links a step of that run; the fold is a debt of its own that the surface's clear answers; the reward wave's departure
 * is a wait of the commit's own run (`scene:action-commit`).
 *
 * The defect cured (the 2026-12-05 reading, ⚠ `land`): the last link that lands ON the surface waited for its tokens'
 * ABSORB inside a promise whose run was `void`-ed. A run that threw before its own `try` (an end that could not be
 * measured) rejected with no absorb: the rejection went unheard, the chain stood for ever, `done` and `foldable` with it
 * — the hold's ceiling (9 s) let the half go, the owed fold's net (20 s) the workspace, and the chain's continuation
 * leaked. Now the throw ends the step, the chain fails (said once), every row it held ticks and the surface may fold.
 */
const EAC = CardName.EARTH_ARMY_CONTRACT;

function view(p: {tr: number, fighters?: number, heat?: number}): PlayerViewModel {
  return {
    id: 'p-viewer',
    thisPlayer: {
      color: 'blue',
      terraformRating: p.tr,
      megacredits: 20,
      energy: 0, steel: 0, titanium: 0, plants: 0, heat: p.heat ?? 0,
      megacreditProduction: 0, steelProduction: 0, titaniumProduction: 0, plantProduction: 0, energyProduction: 0, heatProduction: 0,
      tableau: p.fighters === undefined ? [] : [{name: EAC, resources: p.fighters}],
    },
  } as unknown as PlayerViewModel;
}

function arm(card: CardName, branch: ActionPreviewBranch): ActionCommitPlan {
  const rail = commitRailPlan(card, branch, {}, [])!;
  const plan: ActionCommitPlan = {
    sourceCard: card, kind: 'rating', specs: [], origins: [],
    rail: {...rail, origins: rail.reward.cause.map(() => ({x: 10, y: 10}))},
  };
  armActionCommit(plan);
  return plan;
}

/** The scope a scope stands in, read off the tree's indentation (`''` when it is a root or not in the tree). */
function parentOf(id: string): string {
  const tree = dumpFlowTree();
  const at = tree.findIndex((line) => line.trimStart().startsWith(`${id} `));
  if (at < 0) {
    return '';
  }
  const depth = tree[at].length - tree[at].trimStart().length;
  for (let i = at - 1; i >= 0; i--) {
    const d = tree[i].length - tree[i].trimStart().length;
    if (d < depth) {
      return tree[i].trimStart().split(' ')[0];
    }
  }
  return '';
}

describe('the action commit\'s waits — owned by the commit\'s runs, bounded, and ended with them', () => {
  let motion: MotionClock | undefined;
  let surface: HTMLElement | undefined;

  afterEach(() => {
    surface?.remove();
    surface = undefined;
    resetActionCommitRail();
    resetActionCommit();
    resetRailRewards();
    clearPanelRewardHold();
    resetTransferEnds();
    motion?.uninstall();
    motion = undefined;
  });

  /** The composer's hero standing on the action band: its capsule is where a gain «on this card» lands. */
  function standHero(measure: () => DOMRect): HTMLElement {
    surface = document.createElement('div');
    surface.className = 'con-cardactions con-ws';
    const wrap = document.createElement('div');
    wrap.className = 'con-composer__actcardwrap';
    wrap.setAttribute('data-zoom-slot', EAC);
    const capsule = document.createElement('span');
    capsule.className = 'pcard__res';
    capsule.getBoundingClientRect = measure;
    wrap.appendChild(capsule);
    surface.appendChild(wrap);
    document.body.appendChild(surface);
    return capsule;
  }

  it('a landing link whose run THROWS before its own `try` ends the chain: the throw is heard, every held row ticks, the surface may fold', async () => {
    motion = installMotionClock();
    // The hero's capsule is measured once where the link is decided (its landing point), and then cannot be measured
    // again: the transfer run's own measure of its destination — before its `try` — throws.
    let measures = 0;
    standHero(() => {
      measures++;
      if (measures > 1) {
        throw new Error('the capsule cannot be measured');
      }
      return {left: 100, top: 100, width: 40, height: 40, right: 140, bottom: 140, x: 100, y: 100, toJSON: () => ({})} as DOMRect;
    });
    const branch = {
      index: -1, title: '', available: true, renderKeys: [], steps: [],
      effects: [{direction: 'gain', icon: 'fighter', amount: 1, current: 0, resulting: 1, note: 'on this card'}],
    } as ActionPreviewBranch;
    const plan = arm(EAC, branch);
    seedActionCommitRail(view({tr: 20, fighters: 0}), view({tr: 20, fighters: 1}));
    expect(actionCommitRailState.phase, 'the premise: the half is seeded').eq('seeded');
    expect(heldCardCapsule(EAC), 'the premise: the capsule reads the old count').eq(1);
    const leaked: Array<unknown> = [];
    const watch = (reason: unknown): void => void leaked.push(reason);
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => void said.push(args.map(String).join(' '));
    process.on('unhandledRejection', watch);
    const ended = {done: false, folded: false};
    try {
      const flight = flyActionCommitRail(plan);
      expect(flight.holdsSurface, 'the premise: the landing holds the surface').eq(true);
      void flight.done.then(() => {
        ended.done = true;
      });
      void flight.foldable.then(() => {
        ended.folded = true;
      });
      // Far less than any net of the half (its hold's ceiling is 9 s): only the chain's own ending can end it here.
      await motion.advance(2000);
    } finally {
      process.off('unhandledRejection', watch);
      console.warn = warn;
    }
    expect(measures, 'the premise: the landing was decided on the capsule and its run measured it again').gte(2);
    expect(ended.done, 'the chain ended — the link\'s throw is its end, never an absorb nobody will hear').eq(true);
    expect(ended.folded, 'the surface may fold').eq(true);
    expect(heldCardCapsule(EAC), 'the capsule ticked — honestly late, never lost').eq(0);
    expect(actionCommitRailState.phase).eq('idle');
    expect(actionCommitRailState.lastEnd, 'the half names how it ended').eq('failed');
    expect(said.filter((line) => line.includes('task:the rail chain') && line.includes('threw')), 'the throw is said once, by the kernel').to.have.length(1);
    expect(leaked.map(String), 'never an unhandled rejection').deep.eq([]);
  });

  it('the chain is a run of the half\'s run, its link a step of it; the fold is a debt of its own the surface\'s clear answers', async () => {
    motion = installMotionClock();
    surface = document.createElement('div');
    surface.className = 'con-cardactions con-ws';
    const costIcon = document.createElement('i');
    surface.appendChild(costIcon);
    document.body.appendChild(surface);
    // A price with nothing after it (PL-099): one link, drawn INTO the hero's printed cost icon on the surface.
    const branch = {
      index: -1, title: '', available: true, renderKeys: [], steps: [],
      effects: [{direction: 'cost', icon: 'heat', amount: 8, current: 10, resulting: 2}],
    } as ActionPreviewBranch;
    const plan = arm(EAC, branch);
    seedActionCommitRail(view({tr: 20, heat: 10}), view({tr: 20, heat: 2}));
    expect(actionCommitRailState.phase, 'the premise: the half is seeded').eq('seeded');
    // The price's token, still in the air, drawn into the printed cost icon ON the surface.
    registerTransferEnds(90_101, {channel: 'stock', resource: 'heat', amount: 8, direction: 'loss'}, undefined, costIcon);
    const flight = flyActionCommitRail(plan, surface);
    const chainRows = waitTable().filter((row) => row.owner.startsWith('task:the rail chain#'));
    expect(chainRows.map((row) => row.what), 'the link is a step of the chain, standing in the kernel\'s table').deep.eq(['the price off the rail']);
    expect(chainRows[0].boundMs, '…bounded').to.be.a('number');
    expect(parentOf(chainRows[0].owner), 'the chain is a run of the half\'s own run').to.match(/^scene:action-commit-rail#\d+$/);
    const debt = (): string | undefined => dumpFlowTree().map((line) => line.trimStart().split(' ')[0]).find((id) => id.startsWith('step:action-commit-rail:fold#'));
    expect(debt(), 'the fold is a debt of its own while owed').to.not.eq(undefined);
    let folded = false;
    void flight.foldable.then(() => {
      folded = true;
    });
    await motion.drive(flight.done, 'the chain');
    await motion.advance(20);
    expect(heldStock('heat'), 'the row ticked on the departure').eq(0);
    expect(waitTable().filter((row) => row.owner.startsWith('task:the rail chain#')), 'the chain is over: none of its steps stands').deep.eq([]);
    expect(folded, 'a token still lands on the surface — the debt is owed').eq(false);
    expect(waitTable().filter((row) => row.owner === debt()).map((row) => row.what), 'the debt waits for the surface\'s clear, as a row of its own')
      .deep.eq(['the surface clear of the chain\'s tokens']);
    dropTransferEnds(90_101);
    await motion.advance(0);
    expect(folded, 'the surface is clear: the debt is answered').eq(true);
    expect(debt(), 'and the debt is gone from the tree').eq(undefined);
  });

  it('the half\'s end ends its chain\'s step at once, and nothing of the chain stands after it', async () => {
    motion = installMotionClock();
    const branch = {
      index: -1, title: '', available: true, renderKeys: [], steps: [],
      effects: [{direction: 'cost', icon: 'heat', amount: 8, current: 10, resulting: 2}],
    } as ActionPreviewBranch;
    const plan = arm(EAC, branch);
    seedActionCommitRail(view({tr: 20, heat: 10}), view({tr: 20, heat: 2}));
    const flight = flyActionCommitRail(plan);
    let done = false;
    void flight.done.then(() => {
      done = true;
    });
    expect(waitTable().filter((row) => row.owner.startsWith('task:the rail chain#')), 'the premise: a step stands').to.have.length(1);
    resetActionCommitRail();
    expect(waitTable().filter((row) => row.owner.startsWith('task:the rail chain#')), 'the half\'s end took the step with it, in the same stroke').deep.eq([]);
    await motion.advance(0);
    expect(done, 'the flight is over').eq(true);
    expect(heldStock('heat'), 'its row ticked').eq(0);
  });

  describe('the shell\'s reward wave', () => {
    let es: EffectScope;
    beforeEach(() => {
      resetWorkspaceStack();
      resetWorkspaceOutcome();
      es = effectScope();
    });
    afterEach(() => {
      es.stop();
      resetWorkspaceOutcome();
      resetWorkspaceStack();
    });

    it('«the wave has left its icons» is a wait of the commit\'s own run, bounded by its ceiling', async () => {
      const port = {
        playerView: {thisPlayer: {tableau: []}, cardsInHand: [], waitingFor: undefined},
        lastLivenessAccepting: true,
      } as unknown as OutcomePort;
      const outcome = es.run(() => createOutcomeController(port))!;
      const plan: ActionCommitPlan = {sourceCard: 'Test Card', kind: 'resources', specs: [{channel: 'stock', resource: 'megacredits', amount: 2}], origins: [undefined]};
      armActionCommit(plan);
      const left = outcome.runCommitRewardWave(plan);
      const rows = waitTable().filter((row) => row.what === 'every token of the commit\'s wave left its printed icon');
      expect(rows.map((row) => row.owner.replace(/#\d+$/, '')), 'a row of the commit\'s own run').deep.eq(['scene:action-commit']);
      expect(rows[0].boundMs, '…bounded by its ceiling').to.be.a('number');
      await left;
      expect(waitTable().filter((row) => row.what === 'every token of the commit\'s wave left its printed icon'), 'met — the row is gone').deep.eq([]);
    });
  });
});
