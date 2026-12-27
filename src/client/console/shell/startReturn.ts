/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE OPENING's RETURN WAITS FOR WHOEVER IT LENT THE SCREEN TO («Фора»: two ordinary actions in the middle of the preludes). The answer that
 * ends the window is the very one that carries the workspace's own result, and `enterWorkspace('start')` truncates the stack: the start back
 * on it a moment early takes the ground from under that result. Two results there are:
 *  · an OUTCOME a workspace claimed — a verdict, a drawn batch, a colony's payout (`startReturnBehindOutcome`);
 *  · A CARD PLAYED FROM THE HAND, still landing and paying (`playedHeroState`): no claim, and nobody waited for it. The hand went, its play
 *    composer jumped out of its zone over the start, and the card's gains had nowhere to be born: «+3» with no token (#531, #533). Bounded by
 *    the hero's own ceilings; a play the START armed itself is its own (`startHeroPlaying`), and its frame stands on the stack.
 *
 * ONE ANSWER, EVERY READER: the frame's door, the start director's shadow, the question's facts.
 */
import {startReturnBehindOutcome} from '@/client/console/consoleWorkspaceOutcome';
import {workspaceFrameKnown} from '@/client/console/consoleWorkspaceStack';
import {playedHeroState} from '@/client/console/played/consolePlayedHero';

/** Whose result the start's return waits behind (`undefined` — nobody's), in the words of the hold's name. */
export function startReturnBehind(): string | undefined {
  const outcome = startReturnBehindOutcome();
  if (outcome !== undefined) {
    return `outcome:${outcome}`;
  }
  return playedHeroState.active && playedHeroState.host === 'workspace' && workspaceFrameKnown('hand') && !workspaceFrameKnown('start') ?
    'play:hand' : undefined;
}
