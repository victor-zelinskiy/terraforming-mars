import {expect} from 'chai';
import {watch, WatchStopHandle} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ActionPreviewBranch} from '@/common/models/ActionPreviewModel';
import {ActionCommitPlan, armActionCommit, commitRailPlan, consumeActionCommitPlan, releaseActionCommit, resetActionCommit} from '@/client/console/consoleActionCommit';
import {actionCommitRailState, commitWaveStarted, flyActionCommitRail, resetActionCommitRail, seedActionCommitRail} from '@/client/console/consoleActionCommitRail';
import {
  bandSurfacesHoldTokens, clearPanelRewardHold, registerResourceTransferStage, resetTransferEnds, runResourceTransfers, surfaceHoldsTokens, transferTrailTail,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetRailRewards} from '@/client/console/resourceTransfer/railReward';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {
  registerTerraformedSceneProbes, resetTerraformedScene, seedTerraformedScene, terraformedSceneState,
} from '@/client/console/terraformedScene/terraformedScene';
import {registerBoardBeatLiveParams, registerBoardWatchableProbe, resetBoardBeatPark} from '@/client/console/boardBeatPark';
import {resetPlanetFocus} from '@/client/console/planetFocus';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * FREEZE ZERO · #290 — «surface folded under its token — the birth of card-resource:mech@Mining Mechs off div.pcard__res
 * (div.con-cardactions.con-ws faded)» (CI's autopilot, the player world, game 192003 — two replays of five on
 * `afe9517060`). Both red walks: the player confirms Mining Mechs' action («2 mechs from here → +1 steel production»), and
 * the response that answers it carries the rival's last terraforming projects (`sp:Greenery`, `sp:Asteroid:SP` — the
 * game ends at that generation's end). In ONE apply block of the transport:
 *   · `seedActionCommitRail` seeds the action's rail half — its spend's token is OWED, but born only when the shell
 *     flies the chain (the commit beat's settle, a frame or more later): nothing stood on the surface's account;
 *   · `seedTerraformedScene` arms «МАРС ТЕРРАФОРМИРОВАН», finds a quiet world and RECEDES at once —
 *     `.con-root--terraformed` fades every `.con-ws` (opacity 0, a 500 ms transition), «ДЕЙСТВИЯ КАРТ» among them.
 * The chain's spend was registered while the band still painted, and born on a band past half its fade: the sentinel.
 *
 * The cure, pinned here: the half OWES its surface its tokens from the block that seeds it (`oweSurfaceTokens`) until
 * the chain hands the surface to its started tokens; and the recede — a fold of every band surface — asks the law of
 * the fold (`bandSurfacesHoldTokens`): armed by the answer, the scene waits for the commit's tokens, then plays.
 *
 * The recede's PAINT is the stylesheet's (jsdom applies none): stood in by the band's own opacity, written when the
 * scene's `receded` reaches the render (`flush: 'post'` — after the apply block and the shell's pre-flush resolution,
 * as the class lands in the patch).
 */
const MM = CardName.MINING_MECHS;

function rect(left: number, top: number, w: number, h: number): () => DOMRect {
  return () => ({left, top, width: w, height: h, right: left + w, bottom: top + h, x: left, y: top, toJSON: () => ({})}) as DOMRect;
}

/** One seat's view of the table: Mining Mechs' mechs, the steel production, and the planet's word. */
function view(p: {mechs: number, steelProduction: number, terraformed: boolean}): PlayerViewModel {
  return {
    id: 'p-viewer',
    game: {
      temperature: p.terraformed ? 8 : 6, oxygenLevel: 14, oceans: 9, venusScaleLevel: 0, isTerraformed: p.terraformed,
      generation: 8, lastSoloGeneration: 14, scaleBonusClaims: {},
    },
    players: [{color: 'red'}, {color: 'blue'}],
    thisPlayer: {
      color: 'blue',
      terraformRating: 30,
      megacredits: 20,
      energy: 0, steel: 0, titanium: 0, plants: 0, heat: 0,
      megacreditProduction: 0, steelProduction: p.steelProduction, titaniumProduction: 0, plantProduction: 0, energyProduction: 0, heatProduction: 0,
      tableau: [{name: MM, resources: p.mechs}],
    },
  } as unknown as PlayerViewModel;
}

/** The server's chips of Mining Mechs' steel variant at 4 mechs: the printed price «2 mechs from here», then the good. */
function miningMechsBranch(): ActionPreviewBranch {
  return {
    index: 0, title: '', available: true, renderKeys: [], steps: [],
    effects: [
      {direction: 'cost', icon: 'mech', amount: 2, current: 4, resulting: 2, note: 'on this card'},
      {direction: 'gain', icon: 'steel', amount: 1, current: 0, resulting: 1, note: 'production'},
    ],
  } as ActionPreviewBranch;
}

describe('#290 — the answer of an action commit is on its surface\'s account from the apply block, and the terraformed recede asks the law', () => {
  let motion: MotionClock | undefined;
  let surface: HTMLElement;
  let composer: HTMLElement;
  let capsule: HTMLElement;
  let resultIcon: HTMLElement;
  let unstage: (() => void) | undefined;
  let stopPaint: WatchStopHandle | undefined;
  const placed: Array<HTMLElement> = [];
  const lines: Array<string> = [];
  const realWarn = console.warn;

  beforeEach(() => {
    resetTerraformedScene();
    resetBoardBeatPark();
    resetPlanetFocus();
    lines.splice(0);
    console.warn = (...args: Array<unknown>) => {
      lines.push(args.map(String).join(' '));
    };
    // «ДЕЙСТВИЯ КАРТ» with Mining Mechs standing in its composer: the hero's capsule (where the spend is born) and the
    // variant's printed result (where it is drawn in, and the production is born).
    surface = document.createElement('div');
    surface.className = 'con-cardactions con-ws';
    composer = document.createElement('div');
    composer.setAttribute('data-motion-surface', 'action-composer');
    const wrap = document.createElement('div');
    wrap.className = 'con-composer__actcardwrap';
    wrap.setAttribute('data-zoom-slot', MM);
    capsule = document.createElement('div');
    capsule.className = 'pcard__res';
    capsule.getBoundingClientRect = rect(300, 300, 40, 40);
    wrap.appendChild(capsule);
    resultIcon = document.createElement('i');
    resultIcon.getBoundingClientRect = rect(480, 300, 30, 30);
    composer.append(wrap, resultIcon);
    surface.appendChild(composer);
    document.body.appendChild(surface);
    // The flight layer: one piece per token.
    const pieces = new Map<number, {chip: HTMLElement, beat: HTMLElement}>();
    unstage = registerResourceTransferStage({piece: (id) => {
      let piece = pieces.get(id);
      if (piece === undefined) {
        const chip = document.createElement('div');
        chip.className = 'con-transfer__chip';
        const beat = document.createElement('div');
        document.body.append(chip, beat);
        placed.push(chip, beat);
        piece = {chip, beat};
        pieces.set(id, piece);
      }
      return piece;
    }});
    // The scene's own probes: the field's story told, no section over the board — the world is otherwise quiet.
    registerTerraformedSceneProbes({quiet: () => true, sectionCovered: () => false, playerOwned: () => false});
    registerBoardWatchableProbe(() => true);
    registerBoardBeatLiveParams(() => ({temperature: 8, oxygenLevel: 14, oceans: 9, venusScaleLevel: 0}));
    seedTerraformedScene(undefined, view({mechs: 4, steelProduction: 0, terraformed: false}));
    // The recede's paint: `.con-root--terraformed .con-ws {opacity: 0}`, landing with the render.
    stopPaint = watch(() => terraformedSceneState.receded, (on) => {
      surface.style.opacity = on ? '0' : '';
    }, {flush: 'post'});
  });

  afterEach(async () => {
    stopPaint?.();
    stopPaint = undefined;
    resetActionCommitRail();
    resetActionCommit();
    resetRailRewards();
    clearPanelRewardHold();
    resetTransferEnds();
    resetTerraformedScene();
    resetBoardBeatPark();
    resetPlanetFocus();
    registerTerraformedSceneProbes(undefined);
    unstage?.();
    unstage = undefined;
    // (The scene's runs end with its reset — the clock is given back only after their continuations settled.)
    await motion?.advance(100);
    motion?.uninstall();
    motion = undefined;
    console.warn = realWarn;
    surface.remove();
    placed.splice(0).forEach((el) => el.remove());
  });

  function arm(): ActionCommitPlan {
    const rail = commitRailPlan(MM, miningMechsBranch(), {}, [])!;
    const plan: ActionCommitPlan = {
      sourceCard: MM, kind: 'resources', specs: [], origins: [],
      rail: {...rail, origins: rail.reward.cause.map(() => ({el: resultIcon, fx: 0.5, fy: 0.5}))},
    };
    armActionCommit(plan);
    return plan;
  }

  const before = () => view({mechs: 4, steelProduction: 0, terraformed: false});
  const after = () => view({mechs: 2, steelProduction: 1, terraformed: true});
  const folded = () => lines.filter((line) => line.includes('[transfer] surface folded under its token'));

  it('the seeded half owes its surface from the block that seeds it — a fold that asks the law sees the spend before it exists', () => {
    const plan = arm();
    expect(plan.rail?.spendLinks, 'the premise: the price «2 mechs from here» is its own link, born on the capsule').deep.eq([0]);
    seedActionCommitRail(before(), after());
    expect(actionCommitRailState.phase, 'the premise: the half is seeded').eq('seeded');
    expect(surfaceHoldsTokens(surface), 'the band is owed the spend\'s token from the apply block').eq(true);
    expect(surfaceHoldsTokens(composer), '…and so is the composer the shell folds').eq(true);
    expect(bandSurfacesHoldTokens(), 'a fold of every band surface reads it too').eq(true);
    resetActionCommitRail();
    expect(surfaceHoldsTokens(surface), 'a half that ended owes nothing').eq(false);
  });

  it('armed by the very view that answers the action, «МАРС ТЕРРАФОРМИРОВАН» recedes only once the commit\'s tokens left the band — the spend is born on a painted surface', async () => {
    motion = installMotionClock();
    const plan = arm();
    // (The trail outlives a test: only what comes after this mark is this row's.)
    const mark = transferTrailTail(1)[0];
    // THE TRANSPORT's APPLY BLOCK, in its order: the action's rail half, then the planet's word.
    seedActionCommitRail(before(), after());
    seedTerraformedScene(before(), after());
    // THE SHELL's RESOLUTION, pre-flush, the commit beat already settled: the chain flies (its first link registered now).
    const flight = flyActionCommitRail(plan, composer);
    const atTheAnswer = {phase: terraformedSceneState.phase, receded: terraformedSceneState.receded};
    expect(flight.holdsSurface, 'the premise: the spend holds the surface').eq(true);
    let folds = false;
    void flight.foldable.then(() => {
      folds = true;
    });
    await motion.drive(flight.done, 'the rail chain', 9000);
    await motion.until(() => folds && !bandSurfacesHoldTokens(), 'the band clear of the commit\'s tokens', 6000);
    expect(folded(), 'never a token born on (or landing on) a receding band').deep.eq([]);
    const tail = transferTrailTail(80);
    const births = tail.slice(tail.indexOf(mark) + 1).filter((e) => e.ev === 'flight:ends').map((e) => (e.detail as {born?: string}).born);
    expect(births[0], 'the spend was BORN — on its capsule, painted').eq('painted');
    expect(atTheAnswer, 'armed by the answer, the scene waited for the commit\'s surface — nothing receded under the owed spend')
      .deep.eq({phase: 'armed', receded: false});
    await motion.until(() => terraformedSceneState.phase !== 'armed', 'the scene plays once the band is clear', 2000);
    expect(terraformedSceneState.receded, 'and then the interface steps aside').eq(true);
    expect(folded(), 'still nothing folded under a token').deep.eq([]);
  });

  /*
   * #290's RESIDUAL — THE COMMIT's PLAIN WAVE (`ActionCommitPlan.specs`, no rail half): born on the composer's printed
   * icons only when the shell flies it (`finishDismiss` → `runCommitRewardWave`), while the view that pays it — and arms
   * the terraformed scene — is applied in the transport's block. Owed from that view, handed to its tokens when the shell
   * starts it (`commitWaveStarted`), settled by any release.
   */
  const waveSpec: ResourceTransferSpec = {channel: 'production', resource: 'steel', amount: 1};
  const paysTheWave = () => view({mechs: 4, steelProduction: 1, terraformed: true});
  function armWave(): ActionCommitPlan {
    const plan: ActionCommitPlan = {sourceCard: MM, kind: 'resources', specs: [waveSpec], origins: [{el: resultIcon, fx: 0.5, fy: 0.5}]};
    armActionCommit(plan);
    return plan;
  }

  it('the plain wave is owed from the view that pays it: the recede waits, the shell\'s start hands it to its tokens — born on a painted band', async () => {
    motion = installMotionClock();
    // The rail row the wave lands on — outside the band.
    const row = document.createElement('div');
    row.getBoundingClientRect = rect(40, 520, 80, 30);
    document.body.appendChild(row);
    placed.push(row);
    const plan = armWave();
    const mark = transferTrailTail(1)[0];
    // THE TRANSPORT's APPLY BLOCK, in its order: the commit's seeder, then the planet's word.
    seedActionCommitRail(before(), paysTheWave());
    const owedAtTheAnswer = surfaceHoldsTokens(surface);
    seedTerraformedScene(before(), paysTheWave());
    const atTheAnswer = {phase: terraformedSceneState.phase, receded: terraformedSceneState.receded};
    // THE SHELL's RESOLUTION, the beat settled: the plan consumed, the wave STARTED (its tokens registered), handed over.
    consumeActionCommitPlan();
    let left = false;
    const wave = runResourceTransfers({
      specs: plan.specs, origins: plan.origins, source: {}, destination: {el: row, fx: 0.5, fy: 0.5}, arrival: 'auto',
      onLeft: () => {
        left = true;
      },
    });
    commitWaveStarted();
    await motion.until(() => left && !bandSurfacesHoldTokens(), 'the wave\'s token left the band', 6000);
    await motion.drive(wave, 'the wave\'s touchdown', 6000);
    expect(folded(), 'never a token born on a receding band').deep.eq([]);
    const tail = transferTrailTail(80);
    const births = tail.slice(tail.indexOf(mark) + 1).filter((e) => e.ev === 'flight:ends').map((e) => (e.detail as {born?: string}).born);
    expect(births[0], 'the wave\'s token was BORN — on its printed icon, painted').eq('painted');
    expect(owedAtTheAnswer, 'the band is owed the wave from the apply block').eq(true);
    expect(atTheAnswer, 'armed by the answer, the scene waited for the wave').deep.eq({phase: 'armed', receded: false});
    await motion.until(() => terraformedSceneState.phase !== 'armed', 'the scene plays once the band is clear', 2000);
    releaseActionCommit();
  });

  it('…a view that paid NOTHING of the wave owes nothing, and a commit released without its wave (a hosted result, a refusal) owes the band nothing', () => {
    armWave();
    seedActionCommitRail(before(), before());
    expect(surfaceHoldsTokens(surface), 'a poll of the state the press was made in is not the wave\'s answer').eq(false);
    seedActionCommitRail(before(), paysTheWave());
    expect(surfaceHoldsTokens(surface), 'the paying view: owed').eq(true);
    releaseActionCommit();
    expect(surfaceHoldsTokens(surface), 'released: nothing owed').eq(false);
  });
});
