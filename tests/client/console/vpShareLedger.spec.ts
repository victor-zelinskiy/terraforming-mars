import {expect} from 'chai';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {VictoryPointsBreakdown} from '@/common/game/VictoryPointsBreakdown';
import {
  beginPanelRewardHold, clearPanelRewardHold, heldVictoryPoints, noteCardResourceLanding, releasePanelRewardHold,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {VP_RAIL_KEY, isVpTransfer, vpTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  claimVpShares, flyVpShares, holdsVpShares, isBoardVpShare, noteVpHeldElsewhere, releaseVpShares,
  resetVpShareLedgerForTests, seedVpShares, vpShareState, vpSharesHoldTheFeed,
} from '@/client/console/scoreCell/vpShareLedger';
import {vpReasonViews} from '@/client/console/scoreCell/vpReasonText';
import {privateScoreState} from '@/client/components/overview/privateScoreState';
import {computed, reactive} from 'vue';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession} from '@/client/console/session/consoleSession';
import {setStoryWorld, storyBookSnapshot} from '@/client/console/story/storyBook';
import {causeOf} from '@/common/diagnostics/cause';
import {unbalanced} from '@/common/diagnostics/stories';

/*
 * THE SCORE CELL'S SHARE LEDGER (TR55 — docs/claude/console/score-cell.md): the VP token is one kind of the shared
 * transfer language, held in the panel's ONE victory-point hold; the ledger attributes the server's two breakdowns,
 * nets what other writers hold, holds a share a host claimed and NAMES every other one. Pinned here: the token's
 * spec and hold, the seed (claimed / unclaimed / netted / masked / reduced), every release road, the board matcher
 * and the cause's words.
 */

function breakdown(parts: Partial<VictoryPointsBreakdown> = {}): VictoryPointsBreakdown {
  const base: VictoryPointsBreakdown = {
    terraformRating: 20,
    terraformRatingBreakdown: {base: 20, temperature: 0, oxygen: 0, oceans: 0, venus: 0, cards: 0},
    milestones: 0, awards: 0, greenery: 0, city: 0, escapeVelocity: 0, moonHabitats: 0, moonMines: 0, moonRoads: 0,
    planetaryTracks: 0, deltaProject: 0, victoryPoints: 0, total: 0,
    detailsCards: [], detailsMilestones: [], detailsAwards: [], detailsPlanetaryTracks: [], detailsCities: [], negativeVP: 0,
    ...parts,
  };
  const total = base.terraformRating + base.milestones + base.awards + base.greenery + base.city + base.victoryPoints;
  return {...base, total};
}

function view(vp: VictoryPointsBreakdown, id = 'p-viewer'): PlayerViewModel {
  return {id, game: {phase: 'action'}, thisPlayer: {color: 'blue', terraformRating: vp.terraformRating, victoryPointsBreakdown: vp}} as unknown as PlayerViewModel;
}

const card = (cardName: string, victoryPoint: number) => ({cardName, victoryPoint, kind: 'fixed' as const});
const BEFORE = breakdown();
/** The viewer played a «2 VP» card. */
const AFTER_CARD = breakdown({victoryPoints: 2, detailsCards: [card('Nuclear Warhead Utilization', 2)]});
const isCard = (name: string) => (share: {source: {kind: string, card?: string}}) => share.source.kind === 'card' && share.source.card === name;

describe('vpShareLedger — the score cell obeys the law of causality', () => {
  afterEach(() => {
    resetVpShareLedgerForTests();
    clearPanelRewardHold();
    privateScoreState.enabled = false;
    reduceMotionOverrideState.enabled = false;
  });

  describe('the VP token — one kind of the shared transfer language', () => {
    it('rides the stock channel under the rail\'s VP key; a loss walks the same token backwards', () => {
      expect(vpTransferSpec(2)).deep.eq({channel: 'stock', resource: VP_RAIL_KEY, amount: 2});
      expect(vpTransferSpec(-3)).deep.eq({channel: 'stock', resource: VP_RAIL_KEY, amount: 3, direction: 'loss'});
      expect(isVpTransfer(vpTransferSpec(1))).is.true;
      expect(isVpTransfer({channel: 'stock', resource: 'megacredits'})).is.false;
    });

    it('is held in the ONE victory-point hold, signed — never a second map', () => {
      beginPanelRewardHold([vpTransferSpec(2)]);
      expect(heldVictoryPoints()).eq(2);
      beginPanelRewardHold([vpTransferSpec(-3)]);
      expect(heldVictoryPoints(), 'brought minus taken away').eq(-1);
      releasePanelRewardHold(vpTransferSpec(2));
      releasePanelRewardHold(vpTransferSpec(-3));
      expect(heldVictoryPoints()).eq(0);
    });
  });

  describe('the seed — attribute, net, hold what a host claimed, name the rest', () => {
    it('no claim: nothing is held, the share is NAMED beside the cell', () => {
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.reason?.lines).deep.eq([{source: {kind: 'card', card: 'Nuclear Warhead Utilization'}, points: 2}]);
      expect(vpShareState.last?.ticked).deep.eq(['card:Nuclear Warhead Utilization +2']);
    });

    it('a claimed share is HELD for its host\'s token — the cell reads «total − held»', () => {
      claimVpShares('host', isCard('Nuclear Warhead Utilization'), 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(heldVictoryPoints()).eq(2);
      expect(holdsVpShares('host')).is.true;
      expect(vpShareState.reason, 'a share with a body is never named').is.undefined;
    });

    it('the TR is the rating cell\'s own business — never a share of the ledger', () => {
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE), view(breakdown({terraformRating: 22})));
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.reason).is.undefined;
    });

    it('what another writer holds in this response is NETTED out — a card resource\'s points are never held twice', () => {
      claimVpShares('host', () => true, 10);
      noteVpHeldElsewhere({kind: 'card', card: 'Nuclear Warhead Utilization'}, 2);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.last?.netted).deep.eq(['card:Nuclear Warhead Utilization +2']);
      expect(vpShareState.last?.mismatches).deep.eq([]);
    });

    it('a writer that holds more than the score moved is a NAMED mismatch (К-V3 — the client\'s count checked)', () => {
      noteVpHeldElsewhere({kind: 'card', card: 'Nuclear Warhead Utilization'}, 3);
      noteVpHeldElsewhere({kind: 'card', card: 'Birds'}, 1);
      const said: Array<string> = [];
      const warn = console.warn;
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
      try {
        seedVpShares(view(BEFORE), view(AFTER_CARD));
      } finally {
        console.warn = warn;
      }
      expect(vpShareState.last?.mismatches).to.have.length(2);
      // Two ledgers of one apply block disagreeing is a BROKEN INVARIANT, said in every build (stage 8, slice 1b).
      expect(said.filter((line) => line.startsWith('[invariant] score-cell:writer-disagrees — ')), 'said once, by the one door').to.have.length(1);
    });

    it('the higher RANK wins a share two claims match; equal ranks — the later claim', () => {
      claimVpShares('tile', () => true, 1);
      claimVpShares('hero', isCard('Nuclear Warhead Utilization'), 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(vpShareState.held.map((h) => h.owner)).deep.eq(['hero']);
    });

    it('the PRIVATE SCORE seeds nothing — no hold, no token, no named cause', () => {
      privateScoreState.enabled = true;
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.reason).is.undefined;
    });

    it('reduced motion holds nothing: every share is named', () => {
      reduceMotionOverrideState.enabled = true;
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.reason?.lines).to.have.length(1);
    });

    it('two views of different seats seed nothing', () => {
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE, 'p-a'), view(AFTER_CARD, 'p-b'));
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.reason).is.undefined;
    });
  });

  describe('every release road', () => {
    it('survives a scene\'s belt-and-braces clear — the ledger keeps what it holds', () => {
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      clearPanelRewardHold();
      expect(heldVictoryPoints(), 'the tile scene\'s clear never ticks a card\'s printed points early').eq(2);
    });

    it('a host\'s ending releases what it did not fly — NAMED, unless its own token brought the points', () => {
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      releaseVpShares('host', {named: false});
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.reason).is.undefined;
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      releaseVpShares('host', {untold: {reason: 'interrupted', what: 'test'}});
      expect(vpShareState.reason?.lines).to.have.length(1);
    });

    /*
     * A SHARE KEPT FOR THE PLAYER keeps the cell, never the feed (CI's autopilot, game 52 — a receipt of the table seeded
     * while its sitting was only ahead of the seat: the toasts stood frozen twelve seconds behind a story that could not
     * play until the player opened the sitting). The moment the host's scene can play, the share paces the feed again.
     */
    it('a share its host keeps for the PLAYER holds the cell\'s number, never the feed — until the host\'s scene can play', () => {
      const away = reactive({player: true});
      // (Read through a cache, as the hold registry reads its supplier: the predicate moves at a reactive edge.)
      const holds = computed(() => vpSharesHoldTheFeed());
      claimVpShares('receipt', () => true, 10, {heldForPlayer: () => away.player ? 'the sitting is not open' : undefined});
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(heldVictoryPoints(), 'the cell still reads «total − held»').eq(2);
      expect(holds.value, 'nothing of it plays while the player is away — the feed flows').is.false;
      away.player = false;
      expect(holds.value, 'the host\'s scene can play: the share paces the feed again').is.true;
      releaseVpShares('receipt', {named: false});
      expect(holds.value).is.false;
    });

    it('«on landing»: the touchdown of a card resource onto its card releases that card\'s share', () => {
      claimVpShares('chain', isCard('Security Fleet'), 5, {releaseOnLanding: true});
      seedVpShares(view(BEFORE), view(breakdown({victoryPoints: 1, detailsCards: [card('Security Fleet', 1)]})));
      expect(heldVictoryPoints()).eq(1);
      noteCardResourceLanding({channel: 'card-resource', resource: 'fighter', amount: 1, targetCard: 'Birds' as never});
      expect(heldVictoryPoints(), 'another card\'s landing releases nothing').eq(1);
      noteCardResourceLanding({channel: 'card-resource', resource: 'fighter', amount: 1, targetCard: 'Security Fleet' as never});
      expect(heldVictoryPoints()).eq(0);
    });

    it('a flight with no measurable score cell degrades honestly: the hold is released, nothing hangs', async () => {
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      const outcome = await flyVpShares('host', () => ({x: 10, y: 10}));
      expect(['landed', 'degraded']).to.include(outcome);
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.held).deep.eq([]);
    });

    it('a share with NO origin is released at once and named', async () => {
      claimVpShares('host', () => true, 10);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(await flyVpShares('host', () => undefined)).eq('degraded');
      expect(heldVictoryPoints()).eq(0);
      expect(vpShareState.reason?.lines).to.have.length(1);
    });

    it('a host that asked is told — after the seed\'s block — that shares were held for it', async () => {
      let told = 0;
      claimVpShares('remote', () => true, 1, {onSeeded: () => told++});
      seedVpShares(view(BEFORE), view(AFTER_CARD));
      expect(told, 'never inside the apply block').eq(0);
      await Promise.resolve();
      expect(told).eq(1);
    });
  });

  /*
   * EVERY SHARE HELD FOR A TOKEN IS A STORY (FREEZE ZERO, stage 8, slice 1b): «the number ticked with no token» stood
   * behind a build flag — compiled out of the box, of CI's games and of the field. Now it is `token:vp-share`, opened at
   * the seed and ended once, a DEFECT in every build unless the player's own screen kept it.
   */
  describe('a share held for a token is a story — ended once, said in every build', () => {
    let clock: ManualFlowClock;
    let restore: () => void;
    let warn: typeof console.warn;
    let said: Array<string>;
    beforeEach(() => {
      clock = createManualClock();
      const previous = setFlowClock(clock);
      restore = () => setFlowClock(previous);
      beginConsoleSession();
      setStoryWorld({layout: true});
      warn = console.warn;
      said = [];
      console.warn = (...args: Array<unknown>) => {
        said.push(args.map(String).join(' '));
      };
    });
    afterEach(() => {
      console.warn = warn;
      endConsoleSession('the spec is over');
      setStoryWorld({layout: true});
      restore();
    });
    const row = () => storyBookSnapshot().tally['token:vp-share'];
    const lines = () => said.filter((line) => line.startsWith('[story]'));
    const seed = (opts: Parameters<typeof claimVpShares>[3] = {}) => {
      claimVpShares('host', () => true, 10, opts);
      seedVpShares(view(BEFORE), view(AFTER_CARD));
    };

    it('the host lets it go with no token: ONE line of the class, with the host\'s reason — a defect', () => {
      seed();
      expect(row()).to.include({opened: 1});
      releaseVpShares('host', {untold: {reason: 'interrupted', what: 'the scene ended before its score beat'}});
      expect(lines()).to.have.length(1);
      expect(lines()[0]).to.contain('[story] untold token:vp-share — interrupted, shown ticked — host: card:Nuclear Warhead Utilization +2');
      expect(causeOf(lines()[0], 'warn')).to.deep.include({cls: 'story/untold/token:vp-share/interrupted', tier: 'defect'});
      expect(row()?.untold).to.deep.eq({'interrupted@painted': 1});
      expect(unbalanced(storyBookSnapshot().tally, storyBookSnapshot().open)).to.deep.eq([]);
    });

    it('its resource\'s own touchdown brought the points: told, in silence', () => {
      seed();
      releaseVpShares('host', {named: false});
      expect(lines()).to.deep.eq([]);
      expect(row()?.told).to.deep.eq({edge: 1});
    });

    it('a share a resource brings with it promises no token: no story, whoever lets it go', () => {
      seed({releaseOnLanding: true});
      releaseVpShares('host', {untold: {reason: 'host-gone', what: 'the receipts were let go'}});
      expect(row()).to.eq(undefined);
      expect(lines()).to.deep.eq([]);
    });

    it('nothing to be born on: untold `no-source` at the flight, once', async () => {
      seed();
      await flyVpShares('host', () => undefined);
      expect(row()?.untold).to.deep.eq({'no-source@painted': 1});
      expect(lines()).to.have.length(1);
    });

    it('a share the PLAYER kept covered at every look is planned; one look with its turn come and the stage open is a defect', async () => {
      let cover: string | undefined = undefined;
      let turn: string | undefined = 'the tile it answers is still to land';
      const opts = {heldForPlayer: () => cover, waitsOn: () => turn};
      seed(opts);
      await clock.advance(600); // …the landing's own time: no look of the share's life
      cover = 'a board the viewer keeps covered';
      turn = undefined;
      await clock.advance(600);
      releaseVpShares('host', {untold: {reason: 'ceiling', what: 'its host never flew it'}});
      expect(lines()).to.have.length(1);
      expect(lines()[0]).to.contain('(planned: the player\'s own screen stood over its stage');
      said = [];
      cover = undefined;
      seed(opts);
      await clock.advance(600);
      cover = 'a board the viewer keeps covered';
      releaseVpShares('host', {untold: {reason: 'ceiling', what: 'its host never flew it'}});
      expect(lines()[0]).to.contain('no proof of a cover').and.not.to.contain('(planned:');
    });

    it('the game screen left under it: the story is over, and the host\'s late word ends nothing a second time', () => {
      seed();
      endConsoleSession('the player left');
      releaseVpShares('host', {untold: {reason: 'host-gone', what: 'the landing was aborted'}});
      expect(said).to.deep.eq([]);
    });
  });

  describe('the board\'s shares — what a tile scene may show', () => {
    const after = breakdown({detailsCards: [
      {cardName: 'Capital', victoryPoint: 3, kind: 'conditional', mechanics: {shape: 'per', unit: 'oceans', adjacent: true}},
      {cardName: 'Reds News Outlet', victoryPoint: 2, kind: 'conditional', mechanics: {shape: 'per', unit: 'tags'}},
      {cardName: 'Vermin', victoryPoint: -2, kind: 'penalty'},
    ]});
    it('a city, the greenery tiles and a card that READS THE BOARD — never a card counting its tags', () => {
      expect(isBoardVpShare({source: {kind: 'city', space: '22'}, points: 1}, after)).is.true;
      expect(isBoardVpShare({source: {kind: 'greenery'}, points: 1}, after)).is.true;
      expect(isBoardVpShare({source: {kind: 'card', card: 'Capital'}, points: 1}, after)).is.true;
      expect(isBoardVpShare({source: {kind: 'card', card: 'Vermin'}, points: -1}, after)).is.true;
      expect(isBoardVpShare({source: {kind: 'card', card: 'Reds News Outlet'}, points: 1}, after)).is.false;
      expect(isBoardVpShare({source: {kind: 'milestone', name: 'Mayor'}, points: 5}, after)).is.false;
    });
  });

  describe('the named cause — the cell\'s words', () => {
    it('signs every line with the true minus, flags a loss and says «and N more» past two', () => {
      const views = vpReasonViews([
        {source: {kind: 'card', card: 'Capital'}, points: 1},
        {source: {kind: 'award', name: 'Landlord', place: {before: '1st', after: '2nd'}}, points: -3},
        {source: {kind: 'milestone', name: 'Mayor'}, points: 5},
      ]);
      expect(views.lines.map((l) => [l.points, l.loss])).deep.eq([['+1', false], ['−3', true]]);
      expect(views.more).eq(1);
      expect(views.lines[1].label, 'the places by number, no raw template').to.not.match(/\$\{\d\}/);
      expect(views.lines[1].label).to.contain('1').and.contain('2');
    });
  });
});
