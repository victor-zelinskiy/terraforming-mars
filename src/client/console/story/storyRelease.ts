/*
 * @console-shared LIVE — console native stands on this file.
 *
 * A HOST LETS GO OF WHAT IT PROMISED (FREEZE ZERO, stage 8 — docs/claude/console/freeze-zero/PLAN.md § 8). A module that
 * holds a counter for its token has many ways out — the next arm, an abort, the stage folding, the phase ending — and
 * each used to be a word of a trail (`why: 'unmount'`), printed behind a build flag or nowhere. A release is now one of
 * two things, and the type asks which: the PLAYER ended it (a cut, in silence) or the product did (untold, with the
 * book's reason and the host's own words for the line).
 */
import type {Story} from '@/client/console/story/storyBook';
import type {PlayerCut, StoryInstead, UntoldReason} from '@/common/diagnostics/stories';

/** The product did not show it: the book's reason, and the host's words for the line. */
export type UntoldRelease = {readonly reason: UntoldReason, readonly what: string};
/** …or the player ended it: their own collapse, their way back, their hurry. */
export type StoryRelease = UntoldRelease | {readonly cut: PlayerCut};

/** End `story` as its host says. A story already over takes no second end: the caller forgets it at its end (`scope.onEnd`). */
export function endReleased(story: Story, release: StoryRelease, shown: StoryInstead, subject: string): void {
  if ('cut' in release) {
    story.cut(release.cut);
    return;
  }
  story.untold(release.reason, shown, `${subject} — ${release.what}`);
}
