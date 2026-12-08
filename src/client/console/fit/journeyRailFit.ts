/*
 * THE JOURNEY RAIL STANDS IN ITS ROW, OR SPEAKS COMPACT — never an expanded rail cut at its end.
 *
 * The rail's expanded view names every step of the open chapter. Its row is the head's second tier — the width of the
 * workspace — and a campaign's opening on a 7-inch frame composes more steps than that row holds: the rail's own clip
 * then took the LAST of them, the step the player was walking to (and, at the end of the opening, the one stood on —
 * #302; the screen census on the tour's handheld pass, 2026-12-08: «Готово» 112 px past the rail).
 *
 * The rail already has a presentation for «the row is not the map's»: COMPACT — the chapter and the step the player
 * stands on, in words. So the rule is a measured one, the same family as the shared zoom and the stage seat: the
 * composition's NATURAL width is read off the view (whatever its fold is doing), the ROOM is the row the rail is given
 * (never the rail's own box — that one changes with the presentation it is deciding), and a composition wider than its
 * room is shown compact. Pure but for the two readers of geometry.
 */
import type {JourneyCompactContext, JourneyPhase} from '@/client/components/console/foundation/ConsoleJourneyRail.vue';

/** What a sub-pixel layout is forgiven (px). */
export const RAIL_FIT_SLACK_PX = 0.5;

/**
 * The width the expanded composition NEEDS (px): from its first block's left to its last block's right, plus what an
 * open chapter's body holds beyond its own box — a body is the rail's one member that shrinks (and the one a fold
 * animates), so its hidden part is the whole difference between «laid out» and «needed».
 */
export function railNaturalWidth(view: HTMLElement): number {
  const blocks = Array.from(view.children).filter((el): el is HTMLElement => el instanceof HTMLElement && !el.classList.contains('con-jrail__commit-beam'));
  if (blocks.length === 0) {
    return 0;
  }
  const first = blocks[0];
  const last = blocks[blocks.length - 1];
  let need = last.offsetLeft + last.offsetWidth - first.offsetLeft;
  view.querySelectorAll<HTMLElement>('.con-jrail__phase--open .con-jrail__phase-body').forEach((body) => {
    need += Math.max(0, body.scrollWidth - body.clientWidth);
  });
  return need;
}

/** The width the rail's ROW gives it (px): its parent's content box — what the rail's own `100 %` resolves against. */
export function railRoomOf(root: HTMLElement): number {
  const row = root.parentElement;
  if (row === null) {
    return 0;
  }
  const cs = getComputedStyle(row);
  return row.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
}

/** A composition that needs more than its row has is CROWDED. A row not laid out (no room at all) crowds nothing. */
export function railCrowded(need: number, room: number): boolean {
  return room > 0 && need > room + RAIL_FIT_SLACK_PX;
}

/**
 * The compact line of a rail that went compact BY ITSELF: the chapter that is open and the step the player stands on,
 * by the rail's own map — the very label the expanded view would have lit. (A host that asks for compact gives its
 * own context: a nested step names itself.) `undefined`: no chapter is open.
 */
export function railOwnContext(phases: ReadonlyArray<JourneyPhase>): JourneyCompactContext | undefined {
  const open = phases.find((phase) => phase.state === 'current' || phase.state === 'waiting');
  if (open === undefined) {
    return undefined;
  }
  const standing = open.items.find((item) => item.state === 'current') ??
    open.items.find((item) => item.state !== 'completed') ??
    open.items[open.items.length - 1];
  return {ordinal: open.ordinal, phaseLabel: open.label, itemLabel: standing?.label ?? ''};
}
