/*
 * @console-shared LIVE — console native stands on this file.
 *
 * MAY A PRESS BE SENT NOW? — asked by every door that answers the server, before its first write (FREEZE ZERO — issue
 * #255).
 *
 * The funnel takes one submit at a time, and it is busy until that answer is PRESENTED — through every cinematic gate.
 * A press made meanwhile is refused — AFTER its door has already changed the screen for it: the cells lost their
 * handlers, the surface its own «submitting» lock went up, the layers closed, the first press's outcome was claimed
 * over. Nothing of that came back with the refusal, so a placement confirmed in that stretch left the board dead.
 *
 * So the door asks, and a press that could not be sent changes nothing. It asks the funnel's own check
 * (`pressCanBeTaken` — lent by the transport), never a flag that could disagree with it.
 *
 * WHERE IN THE DOOR: after its own guards (not ready, already sent, a step that only opens), right before the first
 * thing it writes. A press its own lock refuses is not this gate's: it would be named «wait and press again», and a
 * driver that did would answer the NEXT question.
 *
 * A DOOR THAT ONLY OPENS A STEP asks too, where its one question stands before its branches (a composer's doors, a
 * staged play, RX35's «where», the board's dialog). Nothing has been written, so the same press can be made again once
 * the answer stands. No presentation was found that waits for such a press, and each one is bounded. A pick that only
 * goes back into its composer sends nothing, and asks nobody (`handPickSends`; a pick that is not `mandatory`).
 *
 * The press is NAMED as absorbed (the input echo), so it reads as «waited out», never as a dead key: the next press,
 * once the answer stands, is taken. What moves under the gate is the submit's own run — the arbiter judges the press
 * by that (`inputGateLaw.ts`). B is in its scope too: a cancel answers the server like any other press.
 *
 * AN ANSWER THAT LEAVES LATER (a chosen or a drafted card lifts first, the government support closes first, the start's
 * seat is given back first) is asked about AT ITS PRESS ONLY. Were the funnel taken between the press and the send, that
 * send would still be refused as busy, with the card already in the air. Only the bot's attack, the draft's pick and its purchase
 * ask again as they send, and take their press back. An open point, not a property of this gate.
 *
 * AN AUTOMATIC ANSWER has no press to repeat: what triggers it reads `automaticAnswerMayLeave()`, so it goes out once the
 * transport stands and nothing is on its way, and only while its own question still stands.
 *
 * Guard: `tests/console/pressDoors.spec.ts` — every send, every arm and every surface's own lock.
 */
import {noteInputAbsorbed, registerInputAbsorber} from '@/client/console/inputAbsorb';
import {pressCanBeTaken, runKeepingPressesBack} from '@/client/console/transport/pressUnwind';

/** The name of a press the funnel would have refused (the input echo). */
const PRESS_GATE_ABSORBER = 'answer-on-its-way';

registerInputAbsorber(PRESS_GATE_ABSORBER, () => !pressCanBeTaken(), {moves: {by: 'run', scope: runKeepingPressesBack}, scope: 'verbs'});

export function pressMayBeSent(): boolean {
  if (pressCanBeTaken()) {
    return true;
  }
  noteInputAbsorbed(PRESS_GATE_ABSORBER);
  return false;
}
