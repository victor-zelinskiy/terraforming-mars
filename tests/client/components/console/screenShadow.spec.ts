import {announceSubmitTicket} from '@/client/console/transport/submitTicket';
import {expect} from 'chai';
import {navigateWithCurtain, resetSceneTransitionForTest} from '@/client/console/loadingScreenState';
import {leakDetectorState, registerScreenCureExecutor, registerScreenShadowContext, runLeakDetection, runScreenCure, screenShadowHeldBy, screenShadowStanding, setConsoleTaskDeferred, setConsoleTaskSpacePlacement, stopConsoleLeakDetector} from '@/client/console/consoleLeakDetector';
import {ScreenCurePlan, resetScreenShadowLog, screenCureArming, screenShadowLog, SCREEN_SHADOW_CONFIRM_TICKS} from '@/client/console/screenDirector';
import {setMandatoryGateHeld, resetMandatoryGate} from '@/client/console/consoleMandatoryGate';
import {beginAnimationHold, expireActiveAnimationHolds, resetAnimationHoldsForTest} from '@/client/components/presentation/animationHold';
import {resetGovScaleFocus} from '@/client/console/consoleGovScaleFocus';
import {resetConsoleHandPick} from '@/client/console/consoleHandPick';
import {enterWorkspace, pushWorkspaceFrame, resetWorkspaceStack, setWorkspaceFramePhase} from '@/client/console/consoleWorkspaceStack';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/*
 * THE SCREEN SHADOW'S POSITIVE CONTROLS — the whole path the e2e harvest relies on (the shell's context → the leak
 * detector's 1 Hz pass → the DOM probe → the verdict → the confirmation → the `[screen-shadow]` line and the stats),
 * driven with a defect PUT IN on purpose. A suite that files no finding proves the product right only if these are
 * green: each class the shadow exists for is caught here, and each legitimate wait is NOT.
 *
 * The foreground is established idle before every case (the module state is bundle-shared — see the stranded-guard
 * spec beside this one), and every DOM node a case paints is removed after it.
 */
function clearForeground(): void {
  stopConsoleLeakDetector();
  setMandatoryGateHeld(false);
  resetMandatoryGate();
  resetGovScaleFocus();
  resetConsoleHandPick();
  resetWorkspaceStack();
  resetAnimationHoldsForTest();
  registerScreenShadowContext(undefined);
  registerScreenCureExecutor(undefined);
  screenCureArming.armed = new Set();
  screenCureArming.shadowActs = false;
  setConsoleTaskDeferred(false);
  resetScreenShadowLog();
}

/** A `handSelect` prompt — by the table, only the HAND may serve it. */
function handSelectView(promptId = 7): PlayerViewModel {
  return {
    waitingFor: {type: 'card', title: 'Select a card to discard', buttonLabel: 'Discard', cards: [{name: 'Birds'}], promptId},
    cardsInHand: [{name: 'Birds'}],
    thisPlayer: {selfReplicatingRobotsCards: []},
  } as unknown as PlayerViewModel;
}

describe('screen shadow — positive controls through the leak detector', () => {
  const painted: Array<HTMLElement> = [];
  const warns: Array<string> = [];
  let realWarn: typeof console.warn;
  let admission = '';
  let startOwned = false;
  let announce: 'none' | 'pending' | 'presented' = 'none';
  let claimHeld = false;

  /** A node with layout — what the probe counts as PAINTED. */
  function paint(cls: string): HTMLElement {
    const el = document.createElement('div');
    el.className = cls;
    el.getBoundingClientRect = () => ({left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0, toJSON: () => ({})}) as DOMRect;
    el.getClientRects = () => [el.getBoundingClientRect()] as unknown as DOMRectList;
    document.body.appendChild(el);
    painted.push(el);
    return el;
  }
  function passes(view: PlayerViewModel, n: number): void {
    for (let i = 0; i < n; i++) {
      runLeakDetection(view);
    }
  }
  /** The FINDING lines (the cure's own lines are read apart). */
  const shadowLines = () => warns.filter((w) => w.startsWith('[screen-shadow]') && !w.startsWith('[screen-shadow] cure'));
  const cureLines = () => warns.filter((w) => w.startsWith('[screen-shadow] cure'));

  beforeEach(() => {
    clearForeground();
    expireActiveAnimationHolds();
    admission = '';
    startOwned = false;
    announce = 'none';
    claimHeld = false;
    registerScreenShadowContext(() => ({startOwned, admission, announce, claimHeld}));
    warns.length = 0;
    realWarn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      warns.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = realWarn;
    painted.splice(0).forEach((el) => el.remove());
    clearForeground();
  });

  it('with no context from the shell nothing is judged — and the stats SAY so (a silent shadow is visible)', () => {
    registerScreenShadowContext(undefined);
    passes(handSelectView(), 4);
    expect(screenShadowLog.stats.verdicts['none:no-context']).eq(4);
    expect(screenShadowLog.judged).eq(0);
    expect(shadowLines()).deep.eq([]);
  });

  it('UNSERVED — nothing paints: confirmed on the third pass, logged ONCE, counted every pass', () => {
    const view = handSelectView();
    passes(view, SCREEN_SHADOW_CONFIRM_TICKS - 1);
    expect(screenShadowLog.findings).length(0);
    passes(view, 3);
    expect(screenShadowLog.findings).length(1);
    expect(screenShadowLog.findings[0]).include({kind: 'unserved', prompt: 'handSelect#7'});
    expect(shadowLines()).length(1);
    expect(shadowLines()[0]).match(/^\[screen-shadow\] unserved — expected «hand», on screen «nothing» for «handSelect#7» \{/);
    expect(screenShadowLog.stats.verdicts.unserved).eq(SCREEN_SHADOW_CONFIRM_TICKS + 2);
    expect(screenShadowLog.judged).eq(SCREEN_SHADOW_CONFIRM_TICKS + 2);
  });

  /*
   * ONE LIST OF EXCUSES (the pilot's game 600318, 2026-12-27): a rival's card asked the viewer whom it hits while the board still told the scale's
   * story; the shell kept the question's surface back for it, the shadow read «held», and the stranded guard beside it, which did not
   * know that door, put «This prompt is not available in console mode yet» over a healthy screen two seconds later.
   */
  it('a question the shell\'s own door holds is stranded for NEITHER judge; the door open and nothing there — for both', () => {
    const view = {
      waitingFor: {type: 'player', title: 'Select player', buttonLabel: 'Select', players: ['red'], promptId: 9},
      cardsInHand: [], thisPlayer: {selfReplicatingRobotsCards: []},
    } as unknown as PlayerViewModel;
    admission = 'board-story';
    passes(view, 6);
    expect({stranded: leakDetectorState.stranded, findings: screenShadowLog.findings.length}).deep.eq({stranded: undefined, findings: 0});
    admission = '';
    passes(view, SCREEN_SHADOW_CONFIRM_TICKS);
    expect({stranded: leakDetectorState.stranded?.taskKind, findings: screenShadowLog.findings.length}).deep.eq({stranded: 'player', findings: 1});
    admission = 'board-story';
    passes(view, 1);
    expect(leakDetectorState.stranded, 'and the guard comes down with it').eq(undefined);
  });

  /*
   * A PAGE THAT LEAVES (the pilot's games 600343 and 600316, 2026-12-27): the server was restarted, the page had asked to be opened anew and stood
   * under its curtain until the server answered, and the judges went on reading the screen under it: «misserved» over a table nobody
   * was to see again, and with a server slow to come back the panel of a lost question behind the curtain's own words.
   */
  it('a page that is leaving is judged by nobody, however long its way out is', () => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch;
    try {
      expect(navigateWithCurtain('/somewhere', 'sync')).eq(true);
      passes(handSelectView(), 12);
      expect({findings: screenShadowLog.findings.length, stranded: leakDetectorState.stranded, lines: shadowLines()}).deep.eq({findings: 0, stranded: undefined, lines: []});
    } finally {
      resetSceneTransitionForTest();
      globalThis.fetch = realFetch;
    }
    passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
    expect(screenShadowLog.findings, '(the control: the same screen in a page that stays)').length(1);
  });

  it('MISSERVED — a FOREIGN workspace stands (the class no other net judges): named with what stood', () => {
    enterWorkspace('colonies');
    paint('con-colonies');
    passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
    expect(screenShadowLog.findings).length(1);
    expect(screenShadowLog.findings[0]).deep.include({kind: 'misserved', present: ['colonies'], expected: ['hand']});
  });

  it('a LEAVING surface does not paint: the screen letting go of it is never an owner standing (CI #138)', () => {
    enterWorkspace('colonies');
    paint('con-colonies').setAttribute('data-motion-leaving', '1');
    passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS + 1);
    expect(screenShadowLog.findings.filter((f) => f.kind === 'misserved'), 'a foreign surface in its leave is not «misserved»').length(0);
  });

  it('AGREE — the expected workspace stands and paints: no finding, the observed owner counted', () => {
    enterWorkspace('hand');
    paint('con-hand');
    passes(handSelectView(), 5);
    expect(screenShadowLog.findings).length(0);
    expect(screenShadowLog.stats.verdicts.agree).eq(5);
    expect(screenShadowLog.stats.owners.handSelect).deep.eq({hand: 5});
  });

  it('a STEP of a flow in progress is served by the flow\'s HOST (an action\'s discard in the card centre) — told apart', () => {
    enterWorkspace('card-actions');
    setWorkspaceFramePhase('card-actions', 'configure');
    announceSubmitTicket({accepted: true, id: 'submit#1', settled: Promise.resolve({id: 'submit#1', status: 'applied'})});
    paint('con-cardactions');
    passes(handSelectView(), 4);
    expect(screenShadowLog.findings).length(0);
    expect(screenShadowLog.stats.owners.handSelect).deep.eq({'card-actions@host': 4});
  });

  it('…but a page still being LAID OUT, with nothing sent, is no host either: the question is another device\'s, and it is misserved there', () => {
    enterWorkspace('card-actions');
    setWorkspaceFramePhase('card-actions', 'configure');
    paint('con-cardactions');
    passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
    expect(screenShadowLog.findings.map((finding) => finding.kind)).deep.eq(['misserved']);
  });

  // (The fault census's question 65, #523: the bonus advance of the Hydronetwork had the player choose which action to repeat, on a page of its own
  //  over the track, and three looks at it were «expected hydro, on screen repeat-pick».)
  it('a PICK opened over the frame that answers is that frame\'s own step — never a foreign surface; past its commit, or over another frame, it is one', () => {
    enterWorkspace('hand');
    pushWorkspaceFrame({kind: 'repeat-pick', subject: '', stage: '', phase: 'configure', serves: [], anchor: {type: 'always'}, overlay: true});
    paint('con-cardactions');
    passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS + 1);
    expect({findings: screenShadowLog.findings, basis: screenShadowLog.stats.owners.handSelect}).deep.eq({findings: [], basis: {'repeat-pick@step': SCREEN_SHADOW_CONFIRM_TICKS + 1}});
    resetWorkspaceStack();
    enterWorkspace('colonies');
    pushWorkspaceFrame({kind: 'repeat-pick', subject: '', stage: '', phase: 'configure', serves: [], anchor: {type: 'always'}, overlay: true});
    passes(handSelectView(8), SCREEN_SHADOW_CONFIRM_TICKS);
    expect(screenShadowLog.findings.map((finding) => finding.kind), '(the control: under it stands nobody the question belongs to)').deep.eq(['misserved']);
  });

  it('…but a host only BROWSED is no flow: a question over a browsed list is misserved', () => {
    enterWorkspace('card-actions');
    paint('con-cardactions');
    passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
    expect(screenShadowLog.findings[0]).deep.include({kind: 'misserved', present: ['card-actions']});
  });

  it('a task\'s nested placement is the BOARD\'s while the shell says so (the final greenery\'s branch)', () => {
    paint('con-board--placing');
    setConsoleTaskSpacePlacement(true);
    passes(handSelectView(), 3);
    expect(screenShadowLog.stats.owners.handSelect).deep.eq({'board@branch': 3});
    setConsoleTaskSpacePlacement(false);
  });

  it('a root that paints WITHOUT its frame does not count — the stack decides presence (two kinds share a root)', () => {
    paint('con-hand'); // no frame entered
    passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
    expect(screenShadowLog.findings[0]?.kind).eq('unserved');
  });

  it('HELD — the announce gate and the shell\'s admission block explain the wait, each with its run length', () => {
    setMandatoryGateHeld(true);
    passes(handSelectView(), 4);
    setMandatoryGateHeld(false);
    admission = 'remote-landing';
    passes(handSelectView(), 2);
    expect(screenShadowLog.findings).length(0);
    expect(screenShadowLog.stats.held).deep.eq({'announce-gate': 4, 'admit:remote-landing': 2});
    expect(screenShadowLog.stats.heldMaxRun['announce-gate']).eq(4);
    expect(screenShadowLog.stats.masked.handSelect).deep.eq({'held:announce-gate | nothing': 4, 'held:admit:remote-landing | nothing': 2});
  });

  it('HELD BY AN OUTCOME CLAIM — a question its flow keeps for its own stage is never «misserved» by the host that stands meanwhile', () => {
    // (FREEZE ZERO §4: the card centre's claim holds the purchase for its stage through the executing beat — the
    // question renders nowhere by design, and the claim's own host is what paints.)
    paint('con-cardactions');
    claimHeld = true;
    passes(handSelectView(), 4);
    expect(screenShadowLog.findings, 'the claim\'s hold explains the wait').length(0);
    expect(screenShadowLog.stats.held).deep.eq({claim: 4});
    // …and the claim gone, the same screen IS a finding again: the hold was the only thing that explained it.
    claimHeld = false;
    passes(handSelectView(), 4);
    expect(screenShadowLog.findings.length, 'with no claim the question over a foreign host is named').greaterThan(0);
    // The order is ONE: a blind announce is never a hold; the detector's own reason, the claim, then the admission.
    expect(screenShadowHeldBy({blind: 'announce-gate', hold: 'announce-gate', claimHeld: true, admission: 'reveal'})).eq('');
    expect(screenShadowHeldBy({blind: '', hold: 'deferred', claimHeld: true, admission: 'reveal'})).eq('deferred');
    expect(screenShadowHeldBy({blind: '', hold: '', claimHeld: true, admission: 'reveal'})).eq('claim');
    expect(screenShadowHeldBy({blind: '', hold: '', claimHeld: false, admission: 'reveal'})).eq('admit:reveal');
    expect(screenShadowHeldBy({blind: '', hold: '', claimHeld: false, admission: ''})).eq('');
    // THE PLAYER'S OWN SURFACE OVER A LIVE PLACEMENT (the hand opened from the wheel to look before placing — the
    // monkey's second seed, `fz1 · parliament-skyscrapers-enact`): a hold of theirs, one B from the cells — after the
    // claim's, before the admission's; and never under a blind announce.
    expect(screenShadowHeldBy({blind: '', hold: '', claimHeld: false, admission: '', lateral: 'hand'})).eq('lateral:hand');
    expect(screenShadowHeldBy({blind: '', hold: '', claimHeld: false, admission: 'reveal', lateral: 'hand'})).eq('lateral:hand');
    expect(screenShadowHeldBy({blind: '', hold: '', claimHeld: true, admission: '', lateral: 'hand'})).eq('claim');
    expect(screenShadowHeldBy({blind: 'announce-gate', hold: '', claimHeld: false, admission: '', lateral: 'hand'})).eq('');
    expect(screenShadowHeldBy({blind: '', hold: '', claimHeld: false, admission: '', lateral: ''})).eq('');
  });

  it('a hold HIDES nothing from the stats — a foreign surface standing under it is recorded beside the reason', () => {
    enterWorkspace('colonies');
    paint('con-colonies');
    setMandatoryGateHeld(true);
    passes(handSelectView(), 3);
    expect(screenShadowLog.findings, 'a held prompt files no finding').length(0);
    expect(screenShadowLog.stats.masked.handSelect).deep.eq({'held:announce-gate | colonies': 3});
  });

  it('a BLOCKING hold holds; a NOTIFICATION-ONLY hold does not — while the stranded check stays masked by it', () => {
    const blocking = beginAnimationHold('control-blocking');
    passes(handSelectView(), 4);
    expect(screenShadowLog.findings).length(0);
    expect(screenShadowLog.stats.held['animation-hold']).eq(4);
    blocking.release();
    resetScreenShadowLog();
    beginAnimationHold('control-story', {scope: 'notification-only'});
    passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
    expect(leakDetectorState.stranded, 'the stranded check counts ANY hold').eq(undefined);
    expect(screenShadowLog.findings[0]?.kind, 'the shadow does not wait on a story').eq('unserved');
  });

  it('BEAT — a transient scene explains the wait and is counted by selector', () => {
    paint('con-reveal');
    passes(handSelectView(), 4);
    expect(screenShadowLog.findings).length(0);
    expect(screenShadowLog.stats.beats['.con-reveal']).eq(4);
  });

  it('the START\'s question is the start director\'s — counted as out of scope, never judged', () => {
    startOwned = true;
    passes(handSelectView(), 4);
    expect(screenShadowLog.stats.verdicts['none:start-owned']).eq(4);
    expect(screenShadowLog.findings).length(0);
  });

  it('a different prompt id is a different finding; the same one is never logged twice', () => {
    passes(handSelectView(7), 6);
    passes(handSelectView(8), 3);
    expect(screenShadowLog.findings.map((f) => f.prompt)).deep.eq(['handSelect#7', 'handSelect#8']);
  });

  /*
   * STEP 4, PREPARED — the cure. Planned on every confirmed finding and filed on it; EXECUTED only for an armed verb.
   * The dry run is the default, and it must change nothing: no door called, the finding left standing.
   */
  describe('the cure (step 4, prepared)', () => {
    let calls: Array<ScreenCurePlan>;
    beforeEach(() => {
      calls = [];
      registerScreenCureExecutor((plan) => {
        calls.push(plan);
        return 'door called';
      });
    });

    it('DRY RUN (nothing armed): the plan is named and filed, no door is called, the finding keeps standing', () => {
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
      expect(calls, 'no door called').deep.eq([]);
      expect(screenShadowLog.findings[0]?.cure).eq('plan:open:openShellTaskSurface');
      expect(cureLines()).length(1);
      expect(cureLines()[0]).match(/^\[screen-shadow\] cure-plan «open:openShellTaskSurface» by shadow \(dry run — not armed\) for «handSelect#7»/);
      expect(screenShadowStanding.plan?.verb, 'the finding stands — the liveness rung can read it').eq('open');
      // The rung on a stalled screen: the same dry run — nothing done, the ladder goes on, named ONCE per caller.
      expect(runScreenCure('liveness')).eq('');
      expect(runScreenCure('liveness')).eq('');
      expect(cureLines().filter((l) => l.includes('by liveness'))).length(1);
      expect(calls).deep.eq([]);
    });

    it('ARMED, AND THE SHADOW OBSERVES (stage 2 ④ — the default): the plan is filed by the shadow and EXECUTED by the arbiter\'s rung, once', () => {
      screenCureArming.armed = new Set(['open']);
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
      expect(calls, 'the shadow called no door').deep.eq([]);
      expect(screenShadowLog.findings[0]?.cure).eq('plan:open:openShellTaskSurface');
      expect(cureLines()[0]).match(/^\[screen-shadow\] cure-plan «open:openShellTaskSurface» by shadow \(dry run — the shadow observes: the plan is the arbiter's\) for «handSelect#7»/);
      expect(screenShadowStanding.plan?.verb, 'the finding stands for the rung').eq('open');
      expect(runScreenCure('liveness')).eq('open:openShellTaskSurface: door called');
      expect(calls.map((p) => p.verb)).deep.eq(['open']);
      expect(screenShadowLog.findings[0]?.cure).eq('cure:open:openShellTaskSurface');
      expect(cureLines().some((l) => /^\[screen-shadow\] cure «open:openShellTaskSurface» by liveness for «handSelect#7»: door called/.test(l))).eq(true);
      expect(runScreenCure('liveness'), 'cured once — nothing left standing').eq('');
    });

    it('ARMED ON A STAND (the URL names the set — the shadow acts in its own pass): the door is called once, the cure named and written on the finding, the standing finding cleared', () => {
      screenCureArming.armed = new Set(['open']);
      screenCureArming.shadowActs = true;
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
      expect(calls.map((p) => p.verb)).deep.eq(['open']);
      expect(screenShadowLog.findings[0]?.cure).eq('cure:open:openShellTaskSurface');
      expect(cureLines()[0]).match(/^\[screen-shadow\] cure «open:openShellTaskSurface» by shadow for «handSelect#7»: door called/);
      expect(screenShadowStanding.finding).eq(undefined);
      expect(runScreenCure('liveness'), 'nothing left standing for the rung').eq('');
    });

    it('a verb armed is not another verb armed: a misserved question stays a dry run while only «open» is armed', () => {
      screenCureArming.armed = new Set(['open']);
      enterWorkspace('colonies');
      paint('con-colonies');
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
      expect(calls).deep.eq([]);
      expect(screenShadowLog.findings[0]?.cure).eq('plan:yield:goBoardHome+openShellTaskSurface');
    });

    it('the standing finding goes the moment the screen agrees again — the rung never cures a healed screen', () => {
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
      expect(screenShadowStanding.plan).not.eq(undefined);
      enterWorkspace('hand');
      paint('con-hand');
      passes(handSelectView(), 1);
      expect(screenShadowStanding.plan).eq(undefined);
    });

    /*
     * THE BLIND ANNOUNCE (the Lagrange Observatory field lock, 2026-11-02): the gate holds a decision it already
     * PRESENTED, the hand stands committed as the flow's host, and neither the plate nor the chip's beacon paints. The
     * hold explains nothing and the host shows nothing — a finding, cured by lighting the chip's beacon (armed by default) — never by opening the question.
     */
    it('BLIND ANNOUNCE: a presented gate with no plate and no beacon is a finding — not held, not the host\'s — and the director lights the chip\'s beacon (never opens it)', () => {
      screenCureArming.armed = new Set(['announce']);
      enterWorkspace('card-actions');
      setWorkspaceFramePhase('card-actions', 'committed');
      paint('con-cardactions');
      setMandatoryGateHeld(true);
      announce = 'presented';
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS);
      expect(screenShadowLog.findings[0]).deep.include({kind: 'misserved', present: ['card-actions'], blind: 'announce-gate'});
      // (The shadow names it and files the plan; the ARBITER's rung lights the beacon — stage 2 ④.)
      expect(calls, 'the shadow observes').deep.eq([]);
      expect(runScreenCure('liveness')).eq('announce:forceMandatoryBeacon: door called');
      expect(calls.map((p) => p.verb), 'the beacon, never the plate\'s A').deep.eq(['announce']);
      expect(screenShadowLog.findings[0]?.cure).eq('cure:announce:forceMandatoryBeacon');
    });

    it('…but a gate whose plate paints, or one not yet presented, is a legitimate hold', () => {
      screenCureArming.armed = new Set(['announce']);
      enterWorkspace('card-actions');
      setWorkspaceFramePhase('card-actions', 'committed');
      paint('con-cardactions');
      setMandatoryGateHeld(true);
      announce = 'pending';
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS + 1);
      announce = 'presented';
      paint('con-mandatory');
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS + 1);
      expect(screenShadowLog.findings, 'held by an announce the player can see (or is about to)').length(0);
      expect(calls).deep.eq([]);
    });

    it('a question the player SET ASIDE is never planned at all — it is held, not stranded', () => {
      setConsoleTaskDeferred(true);
      passes(handSelectView(), SCREEN_SHADOW_CONFIRM_TICKS + 1);
      expect(screenShadowLog.findings).length(0);
      expect(cureLines()).deep.eq([]);
    });
  });
});
