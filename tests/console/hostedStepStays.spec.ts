import {expect} from 'chai';
import {ConsoleTask} from '../../src/client/console/consoleTaskRouter';
import {WorkspaceFrameKind, workspaceKindSpec} from '../../src/client/console/consoleWorkspaceStack';
import {hostedStepStaysFor, QuestionFacts, servingOwnerOf} from '../../src/client/console/servingOwner';

/*
 * A HOSTED STEP LIVES FOR ITS QUESTION — AND A QUESTION ITS HOST SERVES IS THE HOST's (issue #186).
 *
 * The hand stands as a step of another workspace (the sitting's discard, the Reds' discard inside «Действия карт», the
 * start's play-from-hand prelude) and its question is answered ELSEWHERE (another device, a reload, the API). The next
 * question decides whether the step stays: its own kind, or a continuation it hosts — it stays; its HOST's question, or
 * a question that is never a step — it leaves. Each row asks the REAL one-owner function with the facts the product
 * builds for that stack (the hand in browse on top: it hosts nothing — `hosts: 'inFlow'`).
 * The field: CI's Colonial Affairs on the one-owner branch, and the bottle's `replaySittingRestoreBody` — red on main and
 * on the branch alike: the sitting's take (a resolution's draw) and its gate (`parliamentPhase`) are HOSTABLE kinds,
 * and read by kind alone they kept the hand standing over the sitting — `[sitting stall] … wsFrames
 * ["parliament:committed@…", "hand:browse"]` for 90 s.
 */

const QUIET: Omit<QuestionFacts, 'task' | 'frames'> = {
  client: false, startYielded: false, startFlow: false, effectDecision: false, draftFrame: false, draftClaims: false, resolutionDraw: false,
  servingFrame: undefined, host: undefined, handoff: [], aside: false, lateral: '', boardBranch: false, scene: '', claimHeld: false, blocks: {},
  entryBlocks: {},
};

/** The step's verdict for `task`, with the hand standing as a step of `host` (`frames`: the live stack, outermost first). */
function staysFor(host: WorkspaceFrameKind, task: ConsoleTask | undefined, facts: Partial<QuestionFacts> = {}, phaseAsks = false): boolean {
  const frames: ReadonlyArray<WorkspaceFrameKind> = [host, 'hand'];
  const ownership = task === undefined ? {asked: false as const} : servingOwnerOf({...QUIET, frames: [...frames], task, ...facts});
  return hostedStepStaysFor({
    step: 'hand', stepServes: workspaceKindSpec('hand').serves, host, hostServes: workspaceKindSpec(host).serves, task, ownership, phaseAsks,
  });
}

describe('hostedStepStaysFor — a hosted step lives for its question; a question its host serves is the host\'s (#186)', () => {
  it('the step\'s OWN kind keeps it — a second discard inside the sitting, inside the card actions', () => {
    expect(staysFor('parliament', {kind: 'handSelect'}, {servingFrame: 'hand'}), 'the sitting').to.equal(true);
    expect(staysFor('card-actions', {kind: 'handSelect'}, {servingFrame: 'hand'}), 'the card actions').to.equal(true);
  });

  it('the sitting\'s TAKE — a resolution\'s draw, the Parliament\'s own step whatever stands on top — takes the step down', () => {
    expect(staysFor('parliament', {kind: 'externalDraw'}, {resolutionDraw: true}), 'the take is the sitting\'s').to.equal(false);
  });

  it('the sitting\'s own GATE — a kind the host\'s registry serves — takes the step down', () => {
    expect(staysFor('parliament', {kind: 'parliamentPhase', stage: 'close'}, {servingFrame: 'parliament'}), 'parliamentPhase').to.equal(false);
    expect(staysFor('parliament', {kind: 'party'}, {servingFrame: 'parliament'}), 'party').to.equal(false);
  });

  it('a CONTINUATION the step hosts keeps it — the played card\'s colony build: start ⊃ hand ⊃ colonies (CI #148)', () => {
    expect(staysFor('start', {kind: 'colony'}), 'the colony build').to.equal(true);
  });

  it('a question that is never a step — the next turn\'s menu, nobody asking — takes the step down', () => {
    expect(staysFor('card-actions', {kind: 'actionMenu'}), 'the next turn\'s menu').to.equal(false);
    expect(staysFor('parliament', undefined), 'nobody asks').to.equal(false);
  });

  it('a PHASE\'s own question is nobody\'s continuation: the research buy and the sitting\'s gate take the step down (#399)', () => {
    const buy: ConsoleTask = {kind: 'cardSelect', mode: 'buy'};
    expect(staysFor('colonies', buy, {}, true), 'the research buy, before its workspace has entered').to.equal(false);
    expect(staysFor('colonies', buy, {draftClaims: true}), 'the research buy its workspace claims').to.equal(false);
    expect(staysFor('colonies', {kind: 'parliamentPhase', stage: 'close'}), 'the sitting over another flow\'s step').to.equal(false);
    expect(staysFor('colonies', buy), 'a buy of the step\'s own flow is still its continuation').to.equal(true);
  });

  it('a draw that is NOT a resolution\'s stays a continuation of the step (the Parliament does not claim it)', () => {
    expect(staysFor('card-actions', {kind: 'externalDraw'}), 'a card action\'s draw').to.equal(true);
  });
});
