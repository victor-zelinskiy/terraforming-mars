/*
 * CardZoomModal's MODULE state (docs/claude/vapor/RECIPES.md § R25). Inside `<script setup>` every top-level statement
 * runs once per INSTANCE, so the cache every viewer of the page shares lives here — one per page, as it was.
 */
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';

/*
 * perf: a card's NATURAL (zoom = 1) size is deterministic per card name, so it
 * is cached module-wide and survives reopen. A cached card fits with a pure
 * calc + one style write — NO `zoom` reset and NO forced synchronous reflow on
 * the LB/RB navigation frame (the reflow was the second half of the console
 * fullscreen jank, after the per-step remount). A card is measured at most once
 * ever; every later visit — including the very common browse-back-and-forth —
 * is free.
 */
const naturalCardSizeCache = new Map<string, {width: number, height: number}>();
/** The layout those sizes were measured in. */
let measuredIn = '';

/**
 * …IN THE LAYOUT THAT STANDS NOW. A face drawn in rem (a campaign tender's certificate) is another size in another
 * layout profile, or at another UI scale of the TV's, and the profile can be changed in the settings while the game
 * runs. A size kept from the old layout would fit the face for the new one, so a change of either forgets them all.
 */
export function naturalCardSizes(): Map<string, {width: number, height: number}> {
  const layout = `${consoleLayoutState.profile}|${consoleLayoutState.uiScale}`;
  if (layout !== measuredIn) {
    naturalCardSizeCache.clear();
    measuredIn = layout;
  }
  return naturalCardSizeCache;
}
