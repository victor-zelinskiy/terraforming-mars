import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {
  beginAnimationHold, expireAnimationHoldNow, refreshAnimationHolds, registerAnimationHoldSupplier, unregisterAnimationHoldSupplier,
} from '@/client/components/presentation/animationHold';
import {holdWaitNodes, storyWaitNodes} from '@/client/console/waitGraph/waitGraphSources';
import {owePresentation, resetPresentationLedger} from '@/client/console/presentationLedger';

/*
 * THE WAIT GRAPH's SOURCES BY CONSTRUCTION (Э4): a hold is a node the moment it stands — its label, its scope, since
 * when, its ceiling as the bound and `hold-expire` as the door — and that door ends it through the owner's own recovery.
 */
describe('waitGraphSources — the registries enter the graph by construction', () => {
  it('a hold is a node with its ceiling as the bound; the door ends it through its owner\'s expire, once', () => {
    let expired = 0;
    const hold = beginAnimationHold('wg-test-hold', {maxHoldMs: 7_000, scope: 'notification-only', expire: () => {
      expired++;
    }});
    try {
      const node = holdWaitNodes().find((n) => n.id === 'hold:wg-test-hold');
      expect(node).to.include({family: 'hold', boundMs: 7_000, recovery: 'hold-expire', detail: 'notification-only'});
      expect(expireAnimationHoldNow('wg-test-hold')).eq(true);
      expect(expired).eq(1);
      expect(holdWaitNodes().some((n) => n.id === 'hold:wg-test-hold'), 'gone with its wait').eq(false);
      expect(expireAnimationHoldNow('wg-test-hold'), 'nothing left to end').eq(false);
    } finally {
      hold.release();
    }
  });
});

/*
 * WHOSE TIME A STORY WAITS ON IS ITS OWN WORD (FREEZE ZERO, stage 8 — issue #161, the bonus gain). A ledger story that
 * waits on somebody else's time (`OwedStory.waitsOn`) was read as a wait for the PLAYER — true of the board's story
 * behind a screen of the player's, false of «Фора»'s payout behind the played card's own presentation: that is a
 * MOTION of the game's. Read as the player's, it is no flight for the level doors (the opening's door could release the
 * start the gain still owes its payout to) and a «dead end» on any screen that takes no press.
 */
describe('a hold that says it stands on the player RIGHT NOW waits for the player too (its dynamic word)', () => {
  // CI's autopilot, browser games 157005 / 157014: the scales' story behind the transport's alert — a hold whose own
  // `heldForPlayer` named the player was a node of a still MOTION alone, and a page standing still judged it dead.
  it('a supplier\'s `heldForPlayer` puts a PLAYER target on its node beside the motion — and only while it says so', () => {
    let holding = true;
    let why: string | undefined = 'the scales\' story waits for a marker the player\'s own con-alert covers';
    registerAnimationHoldSupplier('wg-test-player-now', () => holding, {heldForPlayer: () => why});
    try {
      refreshAnimationHolds();
      const node = holdWaitNodes().find((n) => n.id === 'hold:wg-test-player-now');
      expect(node?.targets.map((t) => t.kind), 'the player AND the motion').to.deep.eq(['player', 'motion']);
      expect(node?.targets[0]).to.include({what: why});
      why = undefined;
      const motionOnly = holdWaitNodes().find((n) => n.id === 'hold:wg-test-player-now');
      expect(motionOnly?.targets.map((t) => t.kind), 'its word withdrawn: a motion again').to.deep.eq(['motion']);
    } finally {
      holding = false;
      unregisterAnimationHoldSupplier('wg-test-player-now');
    }
  });
});

describe('a ledger story\'s wait is the player\'s, or a motion\'s — by the story\'s own word', () => {
  afterEach(() => resetPresentationLedger());

  it('by default the PLAYER\'s (the board\'s story under a screen of the player\'s own); a story that says MOTION is a flight', () => {
    owePresentation({id: 'wg-board', ready: () => false, redrive: () => {}, dueMs: 30_000, waitsOn: () => 'a screen of the player\'s'});
    owePresentation({id: 'wg-gain', ready: () => false, redrive: () => {}, dueMs: 6_000, waitsOn: () => 'a scene of the same press', waitsFor: () => 'motion'});
    owePresentation({id: 'wg-verdict', ready: () => false, redrive: () => {}, dueMs: 6_000, waitsOn: () => 'the player reads the verdict', waitsFor: () => 'player'});
    owePresentation({id: 'wg-own', ready: () => false, redrive: () => {}, dueMs: 6_000});
    const target = (id: string) => storyWaitNodes().find((n) => n.id === `story:${id}`)?.targets;
    expect(target('wg-board')).to.deep.eq([{kind: 'player', what: 'a screen of the player\'s'}]);
    expect(target('wg-gain')).to.deep.eq([{kind: 'motion', what: 'a scene of the same press'}]);
    // (One owner, two kinds of spell: the gain behind the press's own verdict waits for the player's A — never a flight.)
    expect(target('wg-verdict'), 'a spell the owner says is the player\'s').to.deep.eq([{kind: 'player', what: 'the player reads the verdict'}]);
    expect(target('wg-own'), 'the owner\'s own time: its motion').to.deep.eq([{kind: 'motion', what: 'wg-own'}]);
  });
});

/*
 * ONE READING OF «IS THIS FRAME IN A BEAT» (`wait-graph/dead-end/surface:card-actions — held by beat` under a green
 * `console-draw-one-batch-sealed-ledger`, CI 2026-11-22). The card-actions workspace derives its phase inside the
 * component and REPORTS its beat (`reportSurfaceBeat`) — its stack frame stays `browse`. The arbiter judged the
 * reported beat (the pad absorbed), the graph's surface node read the frame: «the player browses — B leaves», a wait
 * for a press no surface could take. A node that describes a wait nobody has is a false finding by construction.
 */
describe('the standing frame\'s node reads the frame\'s beat as the arbiter judges it', () => {
  const supervisor = fs.readFileSync(path.resolve(__dirname, '../../src/client/console/supervisor/supervisorController.ts'), 'utf8');

  it('the node\'s beat is the frame\'s own transient phase, else the surface\'s report — the arbiter\'s two sources', () => {
    // The arbiter's reading…
    expect(supervisor).to.match(/function judgedTransientBeat\(\): string \| undefined \{[\s\S]{0,500}isTransientBeat\(top\.phase\)[\s\S]{0,200}transientSurfaceBeats\(\)\.find\(\(\[kind\]\) => kind === top\.kind\)/);
    // …and the node's — the same two, in the same order.
    expect(supervisor).to.contain('const beatPhase = isTransientBeat(top.phase) ? top.phase : transientSurfaceBeats().find(([kind]) => kind === top.kind)?.[1];');
    const node = supervisor.slice(supervisor.indexOf('const beatPhase = '), supervisor.indexOf('// A HELD / OWED CONCLUSION'));
    expect(node.length, 'the node\'s body is read').to.be.greaterThan(600);
    // Nothing in the node asks the frame's raw phase «is it a beat» any more: a reported beat would be missed again.
    expect(node.slice(node.indexOf('const inBeat')), 'the raw phase decides nothing past the one reading').to.not.contain('isTransientBeat(top.phase)');
    // A frame in a beat never says «the player browses»; a reveal over the beat is the player's take, accepted by itself.
    expect(node).to.contain('const reversible = !inBeat && top.phase !== \'committed\';');
    expect(node).to.match(/revealOverBeat \? \[\{kind: 'player', what: 'take the revealed cards', accepts: true\}\] :\s+inBeat \? \[\{kind: 'motion', what: `\$\{top\.kind\}:\$\{beatPhase\}`\}\]/);
    // …and the node's age and word are the BEAT's (a reported beat re-stamps it, as a frame's phase change does).
    expect(node).to.contain('const phaseKey = `${top.kind}:${beatPhase ?? top.phase}`;');
    expect(node).to.contain('detail: beatPhase ?? top.phase,');
  });
});
