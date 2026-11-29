/**
 * IS THE DEPLOYMENT QUEUE STILL WORKING — the one reading `waitQueueIdle` (consoleStart.ts) asks of the page, and a
 * client spec asks of the scene it mounts (`consoleStartScene.spec.ts` «A MERGE TELLS ITS CORPORATION'S GAINS»): a
 * function the page runs (`page.evaluate(startQueueBusy)` — serialized: self-contained, it imports nothing).
 *
 * IDLE IS THE TRANSACTION'S END, NEVER A PICTURE (FREEZE ZERO stage 8): the played hero's RESULT BEAT stands past its
 * reveal with no proxy in the air — the campaign merge's gains flying off the landed card onto the rail — and through
 * it the pad is the scene's (a press hurries the beat). Read by the proxy alone, «idle» came with the reveal, and the
 * one pay press of `console-start-legacy-quick-press` fell into the beat (the box, 3 of 3). So a played card's
 * transaction that stands (`__conReady().playedHero.phase`, anything but `idle`) is the queue still working.
 */
export function startQueueBusy(): boolean {
  const ready = (window as unknown as {__conReady?: () => {playedHero?: {phase?: string}}}).__conReady;
  return (ready?.()?.playedHero?.phase ?? 'idle') !== 'idle' ||
    // Scope the "something is flying" check to the START scene: a `con-deal-hold` elsewhere (a dock face away for an
    // unrelated beat) would keep a wait on this spinning until its budget dies.
    document.querySelectorAll('.con-played-hero__proxy, .con-startdock-proxy, .con-start__queue .con-deal-hold').length > 0 ||
    // A DECK-DRAW SCENE IS THE QUEUE STILL WORKING. It is armed a beat after the play it belongs to, so without this
    // term «idle» can be true in the window between the response and the scene's first proxy — and the reveal it hands
    // off to then lands ON TOP of the next press.
    document.querySelector('.con-deckdraw') !== null ||
    document.querySelector('.con-start__status-inner--held') !== null;
}
