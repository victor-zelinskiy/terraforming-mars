/*
 * THE FREE AWARD FUNDING IS THE QUESTION'S, NEVER THE ADMISSION'S (the class of CI #224 / #225). Vitor's start action asks
 * a FREE award funding (`awardFundingPrompt.free` — a server marker); the awards screen hosts it: no price, never blocked,
 * B minimizes, the detail draft survives a fold. The flag read `shellTask` — `undefined` while a presentation gate holds
 * the section (a reveal, a card arriving, an announce: `admits('section')`) — so for the gap the screen of the server's own
 * question priced the award, showed it blocked by the turn's reason, and `whenAwardFundingActiveChanges(false)` threw the
 * player's detail draft away. The flag now reads the question itself (`taskFor(playerView)`).
 */
import {expect} from 'chai';
import {effectScope, EffectScope} from 'vue';
import {createMaController, MaPort} from '@/client/console/shell/maController';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/** `shellTask` — what the shell's ADMITTED task would read (undefined under a presentation gate); the controller must not care. */
function controllerOver(waitingFor: unknown, shellTask: unknown): {free: () => boolean, stop: () => void} {
  const port = {
    game: {awards: [], milestones: [], gameAge: 9, undoCount: 0},
    surfaces: {at: () => undefined},
    actionBlockedReason: 'Not your turn',
    awaitingInput: true,
    concludeWorkspaceFlowOrOwe: () => true,
    myTurn: true,
    playerView: {waitingFor, cardsInHand: [], thisPlayer: {megacredits: 40, selfReplicatingRobotsCards: []}} as unknown as PlayerViewModel,
    shellTask,
    submit: () => ({accepted: true}),
    submitBatch: () => ({accepted: true}),
    thisPlayer: {megacredits: 40},
    viewerPassed: false,
  } as unknown as MaPort;
  const es: EffectScope = effectScope();
  const controller = es.run(() => createMaController(port))!;
  return {free: () => controller.awardFundingActive.value, stop: () => es.stop()};
}

describe('awards · the free funding is the question\'s — never the admission\'s', () => {
  const ASKED = {type: 'or', promptId: 7, title: '', options: [], awardFundingPrompt: {free: true}};

  it('the free funding asked, the section admitted: free', () => {
    const c = controllerOver(ASKED, {kind: 'awardFunding'});
    try {
      expect(c.free()).to.eq(true);
    } finally {
      c.stop();
    }
  });

  it('the free funding asked while a presentation gate holds the section (`shellTask` undefined): STILL free', () => {
    const c = controllerOver(ASKED, undefined);
    try {
      expect(c.free(), 'the gate is presentation; the question is the server\'s').to.eq(true);
    } finally {
      c.stop();
    }
  });

  it('a dashboard visit (the action menu asked, no free funding): not free', () => {
    const c = controllerOver({type: 'or', promptId: 4, title: '', options: []}, undefined);
    try {
      expect(c.free()).to.eq(false);
    } finally {
      c.stop();
    }
  });
});
