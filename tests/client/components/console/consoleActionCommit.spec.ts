import {expect} from 'chai';
import {
  actionCommitState, armActionCommit, markActionCommitSettled, actionCommitHolding,
  consumeActionCommitPlan, releaseActionCommit, abortConsoleActionCommit, resetActionCommit,
  commitKindForBranch, commitRewardSpecs, onActionCommitRelease, actionCommitOwnsEnding,
} from '@/client/console/consoleActionCommit';
import {CardName} from '@/common/cards/CardName';
import {ActionPreviewBranch, ActionEffect} from '@/common/models/ActionPreviewModel';

function branchWith(over: Partial<ActionPreviewBranch>): ActionPreviewBranch {
  return {
    index: 0, title: '', available: true, renderKeys: [], effects: [], steps: [],
    ...over,
  } as ActionPreviewBranch;
}

function gain(icon: string, amount: number, note?: string, unit?: string): ActionEffect {
  return {direction: 'gain', icon, amount, note, unit};
}

const PLAN = {sourceCard: CardName.BUSINESS_NETWORK, kind: 'generic' as const, specs: [], origins: []};

describe('consoleActionCommit — the universal activation beat', () => {
  afterEach(() => resetActionCommit());

  describe('lifecycle (the min-beat gate a fast server must not cut)', () => {
    it('arms at submit and HOLDS until the motion settles', () => {
      expect(actionCommitHolding()).to.eq(false);
      armActionCommit(PLAN);
      expect(actionCommitHolding()).to.eq(true);
      markActionCommitSettled();
      expect(actionCommitHolding()).to.eq(false);
      expect(actionCommitState.active).to.eq(true); // still active until release
    });

    it('the plan is consumed exactly once (the shell resolution)', () => {
      armActionCommit(PLAN);
      expect(consumeActionCommitPlan()?.sourceCard).to.eq(CardName.BUSINESS_NETWORK);
      expect(consumeActionCommitPlan()).to.eq(undefined);
    });

    it('release drops every hold and the plan', () => {
      armActionCommit(PLAN);
      releaseActionCommit();
      expect(actionCommitHolding()).to.eq(false);
      expect(actionCommitState.active).to.eq(false);
      expect(consumeActionCommitPlan()).to.eq(undefined);
    });

    it('a release tells its listeners WHY (the rail half lets go of a flight nobody will fly)', () => {
      const heard: Array<string> = [];
      onActionCommitRelease((why) => heard.push(why));
      armActionCommit(PLAN);
      releaseActionCommit('released');
      abortConsoleActionCommit();
      expect(heard.slice(-2)).to.deep.eq(['released', 'aborted']);
    });

    it('a REJECTED submit aborts: released + abortNonce tells the composer to unlock', () => {
      const nonce = actionCommitState.abortNonce;
      armActionCommit(PLAN);
      abortConsoleActionCommit();
      expect(actionCommitHolding()).to.eq(false);
      expect(actionCommitState.abortNonce).to.eq(nonce + 1);
      expect(consumeActionCommitPlan()).to.eq(undefined);
    });

    it('T09 / BY — the commit OWNS its surface\'s ending from the arm to the release, while its handoff stands — past the beat\'s settle too', () => {
      expect(actionCommitOwnsEnding(true), 'nothing armed').to.eq(false);
      armActionCommit(PLAN);
      expect(actionCommitOwnsEnding(true), 'armed, the handoff standing').to.eq(true);
      expect(actionCommitOwnsEnding(false), 'no handoff (it never stood, or expired before the answer) — no fold is coming').to.eq(false);
      markActionCommitSettled();
      expect(actionCommitOwnsEnding(true), 'the beat settled, the dismissal still owed: the wave and the fold are still to come').to.eq(true);
      releaseActionCommit();
      expect(actionCommitOwnsEnding(true), 'released by its fold — the flow may end').to.eq(false);
      armActionCommit(PLAN);
      abortConsoleActionCommit();
      expect(actionCommitOwnsEnding(true), 'a refusal lets go too').to.eq(false);
    });
  });

  describe('commitKindForBranch — structural, never card identity', () => {
    it('a reveal branch is a deck-check', () => {
      expect(commitKindForBranch(branchWith({reveal: {} as never}))).to.eq('deck-check');
    });

    it('a cards gain is a draw (Business Network / Inventors Guild archetype)', () => {
      expect(commitKindForBranch(branchWith({effects: [gain('cards', 1)]}))).to.eq('draw');
    });

    it('a SPLIT reveal (P88) is a draw — the impulse lands on the printed cards, the deck answers', () => {
      expect(commitKindForBranch(branchWith({revealSplit: {} as never}))).to.eq('draw');
    });

    it('a board placement step is a tile', () => {
      expect(commitKindForBranch(branchWith({
        steps: [{kind: 'boardPlacement', placementType: 'land'}],
      }))).to.eq('tile');
    });

    it('a global-parameter gain is global', () => {
      expect(commitKindForBranch(branchWith({effects: [gain('temperature', 1, undefined, '°C')]}))).to.eq('global');
    });

    /**
     * PL-001 for actions: a DIRECT TR (nothing ahead owns it) is the RATING
     * category — the impulse lands on the printed TR and the handoff flies a
     * token to the rail. A TR beside a scale stays the scale's (global); a
     * timeline lands on its first beat (resources).
     */
    it('a direct TR is rating; beside a scale it stays global; a capsule timeline lands on its first beat', () => {
      expect(commitKindForBranch(branchWith({effects: [{direction: 'cost', icon: 'megacredits', amount: 3}, gain('tr', 1)]}))).to.eq('rating');
      expect(commitKindForBranch(branchWith({effects: [gain('oxygen', 1, undefined, '%'), gain('tr', 1)]}))).to.eq('global');
      expect(commitKindForBranch(branchWith({effects: [
        gain('fighter', 1, 'on this card'), {direction: 'cost', icon: 'fighter', amount: 2, note: 'on this card'}, gain('tr', 1),
      ]}))).to.eq('resources');
    });

    it('a standard-resource gain is resources; production too; a card resource too', () => {
      expect(commitKindForBranch(branchWith({effects: [gain('plants', 2)]}))).to.eq('resources');
      expect(commitKindForBranch(branchWith({effects: [gain('energy', 1, 'production')]}))).to.eq('resources');
      expect(commitKindForBranch(branchWith({effects: [gain('microbe', 1, 'on this card')]}))).to.eq('resources');
    });

    it('a cost-only / empty branch is generic', () => {
      expect(commitKindForBranch(branchWith({}))).to.eq('generic');
      expect(commitKindForBranch(branchWith({
        effects: [{direction: 'cost', icon: 'megacredits', amount: 1}],
      }))).to.eq('generic');
      expect(commitKindForBranch(undefined)).to.eq('generic');
    });
  });

  describe('commitRewardSpecs — every transfer channel rides the one wave', () => {
    it('stock + production gains become specs (server-computed amounts, merged)', () => {
      const specs = commitRewardSpecs(CardName.BUSINESS_NETWORK, branchWith({
        effects: [gain('plants', 2), gain('plants', 1), gain('heat', 3, 'production')],
      }), {});
      expect(specs).to.deep.eq([
        {channel: 'stock', resource: 'plants', amount: 3},
        {channel: 'production', resource: 'heat', amount: 3},
      ]);
    });

    /**
     * The CARD-RESOURCE channel RIDES (the 3-path parity fix): an action that
     * puts a resource on its own card presents the same premium transfer a
     * card PLAY does — one language for the ДЕЙСТВИЯ КАРТ commit, the normal
     * activation and the Hydronetwork repeat; the framework resolves the
     * landing honestly (painted face, else the satellite). Global-parameter
     * and draw gains stay out — their own flows (HUD scale / the deck) own
     * them.
     */
    it('a card-resource gain rides the wave, aimed at its own card; global / draw stay out', () => {
      const specs = commitRewardSpecs(CardName.BUSINESS_NETWORK, branchWith({
        effects: [
          gain('microbe', 1, 'on this card'),
          gain('temperature', 1, undefined, '°C'),
          gain('cards', 2),
        ],
      }), {});
      expect(specs).to.deep.eq([
        {channel: 'card-resource', resource: 'microbe', amount: 1, targetCard: CardName.BUSINESS_NETWORK},
      ]);
    });

    it('costs never fly', () => {
      const specs = commitRewardSpecs(CardName.BUSINESS_NETWORK, branchWith({
        effects: [{direction: 'cost', icon: 'plants', amount: 2}],
      }), {});
      expect(specs).to.deep.eq([]);
    });
  });

  /*
   * A branch whose RESULT is picked in a step («получите любой стандартный
   * ресурс» — Astrodrill) states nothing in its own chips: at preview time the
   * resource does not exist yet. Read without the captures the category is
   * `generic` and the wave is empty, so the rail counters tick with nothing
   * flying to them — the one thing every other gain in the console does not do.
   */
  describe('an OR STEP\'s chosen option is part of the result', () => {
    const orBranch = branchWith({
      steps: [{
        kind: 'input',
        input: {
          type: 'or',
          title: 'Gain a standard resource',
          buttonLabel: 'Gain',
          options: [
            {type: 'option', title: 'Gain 1 titanium', buttonLabel: 'Gain titanium',
              metadata: {kind: 'resourceGain', icon: 'titanium', amount: 1,
                effects: [{direction: 'gain', icon: 'titanium', amount: 1, current: 10, resulting: 11}]}},
            {type: 'option', title: 'Gain 1 plant', buttonLabel: 'Gain plant',
              metadata: {kind: 'resourceGain', icon: 'plants', amount: 1,
                effects: [{direction: 'gain', icon: 'plants', amount: 1, current: 4, resulting: 5}]}},
          ],
        } as never,
      }],
    });
    const pickPlants = {0: {type: 'or', index: 1, response: {type: 'option'}}};

    it('with no answer yet the branch is generic and carries no wave', () => {
      expect(commitKindForBranch(orBranch)).to.eq('generic');
      expect(commitRewardSpecs(CardName.ASTRODRILL, orBranch, {})).to.deep.eq([]);
    });

    it('the CHOSEN option decides the category and what flies', () => {
      expect(commitKindForBranch(orBranch, pickPlants)).to.eq('resources');
      expect(commitRewardSpecs(CardName.ASTRODRILL, orBranch, pickPlants)).to.deep.eq([
        {channel: 'stock', resource: 'plants', amount: 1},
      ]);
    });

    it('the OTHER option flies the OTHER resource — never a fixed guess', () => {
      expect(commitRewardSpecs(CardName.ASTRODRILL, orBranch, {0: {type: 'or', index: 0, response: {type: 'option'}}}))
        .to.deep.eq([{channel: 'stock', resource: 'titanium', amount: 1}]);
    });
  });
});
