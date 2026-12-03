import {gsap} from 'gsap';
import {FlowScope} from '@/client/console/kernel/flowScope';
import {flightGuarantee} from '@/client/console/session/sessionWaits';

/**
 * A CARD'S COPY IS BORN — painted where its card stood — AND ONLY THEN FLOWN (the resource chips' law,
 * `resourceTransferDirector.bornThenFlown`, for the cards).
 *
 * GSAP's global time advances ONLY at a tick, and a timeline created between two ticks starts at the LAST one. A
 * card's flying copy is mounted in the task of the press (the proxy's face is a real card: tens of ms of script at
 * 4K), so the timeline built right after it was already that long into its first tween at the first frame the player
 * saw: the 150 ms lift of a picked card showed 60–73 % of its travel in ONE frame — a pop, not a lift (the
 * motion-continuity witness, 2026-12-03: `motion/jump/…con-exit-proxy--hero`, 50–61 px from rest, eight of eight).
 *
 * So the copy stands for one tick first: the promise resolves INSIDE the next tick of GSAP's ticker — its time is
 * the frame's own there — and a timeline built in its continuation starts at that frame: the first painted step of the
 * motion is one frame's, whatever the task that made the copy cost. The cost is one frame.
 *
 * BOUNDED (a wait is bound to its event AND to a ceiling): a page whose frames have stopped still lets the flow go on
 * — the flight is then built on the stale clock, exactly as it was before this law. Nothing is submitted, held or
 * released here: a caller fires its own `onLift` BEFORE it waits.
 *
 * ITS OWNER IS THE NARROWEST TRUE ONE: a component that waits for the birth of its own motion names ITS scope
 * (`owner` — the wait ends with the component); a director that outlives every surface leaves the session's.
 */
export const BIRTH_FRAME_BOUND_MS = 400;

export function birthFrame(what = 'a card copy\'s birth frame', owner?: FlowScope): Promise<void> {
  return new Promise<void>((resolve) => {
    let over = false;
    let disarm: () => void = () => {};
    const born = (): void => {
      if (over) {
        return;
      }
      over = true;
      gsap.ticker.remove(born);
      disarm();
      resolve();
    };
    disarm = owner === undefined ?
      flightGuarantee(BIRTH_FRAME_BOUND_MS, what, born) :
      flightGuarantee(BIRTH_FRAME_BOUND_MS, what, born, owner);
    gsap.ticker.add(born);
  });
}
