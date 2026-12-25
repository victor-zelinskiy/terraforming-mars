<template>
  <header ref="head" class="con-ws-stage-head" :class="{'con-ws-stage-head--badged': hasBadges}">
    <span ref="titleEl" class="con-ws-stage-head__title con-ws-stage-title">{{ title }}</span>
    <span v-if="hasBadges" ref="badgesEl" class="con-ws-stage-head__badges"><slot name="badges" /></span>
  </header>
</template>

<script setup vapor lang="ts">
import {computed, onMounted, useSlots, useTemplateRef, watch} from 'vue';
import {useResizeObserver} from '@vueuse/core';
import {discardPileClearance, discardPilePlateBox, discardPileState} from '@/client/console/discardPile/discardPile';

/**
 * @console-shared LIVE — console native stands on this file.
 *
 * THE EMBEDDED WORKSPACE STAGE HEADER — one component, every card result a
 * workspace shows.
 *
 * «Получены карты · ПОЛУЧЕНО 2» and «Купить открытые карты? · ВЫБРАНО 0/1 ·
 * ПОКУПКА −0» are the same moment («вот карта(ы) — решай»), so they are one
 * heading with one hierarchy: the stage's sentence on the left, its live state
 * as compact badges beside it. Two things follow from making it a COMPONENT
 * rather than two matching rule sets:
 *
 *  · the state can never take a second ROW. The title occupied one line and the
 *    count chip another, which cost the result stage a whole band of vertical
 *    space for two short strings — the cards paid for it in size.
 *  · the two stages cannot drift again. A shared class still leaves two
 *    markup trees, and every past divergence in this flow (title tier, kicker,
 *    chip placement, head height) was a markup divergence, not a style one.
 *
 * The host still owns the OUTER element's identity (`.con-reveal__head` /
 * `.con-task__head` arrive as fall-through classes onto this root), because the
 * shared chassis rules are written compound against those base classes on
 * purpose — see `.con-ws-stage-head` in console.less.
 *
 * Height is reserved, not content-driven: a batch that goes from one card to
 * several must not move the row underneath it.
 */
defineOptions({name: 'ConsoleWsStageHead'});
defineProps({
  /** The stage's own sentence — ALREADY translated by the host. */
  title: {type: String, required: true},
});

const slots = useSlots();
const hasBadges = computed((): boolean => {
  return slots.badges !== undefined;
});

/*
 * THE HEAD STANDS CLEAR OF THE DISCARD PILE (the screen census on the Deck, 2026-12-08 — a drawn reveal of Red Tech
 * Convention: «ВСКРЫТО 6 · ПОЛУЧЕНО 3 · СБРОШЕНО 3 — БЕЗ МЕТОК» ran under the plate «СБРОШЕННЫЕ 3» with the very
 * tags the line is there to name).
 *
 * The pile is a fixed object of the HUD: it hangs under the status strip, over the top right corner of whatever
 * workspace stands there. The cards of a stage keep clear of it by the stage's own solve; its HEAD is a centred line
 * that knew nothing of it. So the head asks the pile's module how far a centred line must draw in
 * (`discardPileClearance` — the least that clears the plate, nothing when the content already ends before it: on
 * the wide frames the head keeps its centre) and takes that as its right padding. Its own box never changes by it
 * (the padding is inside), so the measure cannot feed itself.
 *
 * THE SENTENCE IS THE LAST TO YIELD. Where the members do not fit, the badges give up first what a mark beside them says again
 * (`data-tight` — the search's word next to its own icon); the title read «Полу…» beside «СО ЗНАЧКОМ АЭРОСТАТА [аэростат]» (the
 * gallery, 4K, 2026-12-25). Measured from the untightened line at every pass, in one task: the answer cannot feed the measure.
 */
const HEAD_CLEAR_GAP_REM = 0.5;
const head = useTemplateRef<HTMLElement>('head');
const titleEl = useTemplateRef<HTMLElement>('titleEl');
const badgesEl = useTemplateRef<HTMLElement>('badgesEl');
function standClear(): void {
  const line = head.value ?? undefined;
  if (line === undefined || typeof window === 'undefined') {
    return;
  }
  line.removeAttribute('data-tight');
  clearThePlate(line);
  const title = titleEl.value ?? undefined;
  if (title !== undefined && title.scrollWidth > title.clientWidth + 1) {
    line.setAttribute('data-tight', '');
    clearThePlate(line); // (a shorter line may need less room given up)
  }
}
function clearThePlate(line: HTMLElement): void {
  const plate = discardPilePlateBox();
  if (plate === undefined) {
    line.style.removeProperty('--con-ws-head-clear');
    return;
  }
  // Measured with the head at its own centre: where the content ends when nothing is given up.
  line.style.removeProperty('--con-ws-head-clear');
  const last = line.lastElementChild;
  const box = line.getBoundingClientRect();
  const rem = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
  const clear = discardPileClearance({
    line: {left: box.left, top: box.top, width: box.width, height: box.height},
    contentRight: last === null ? box.left : last.getBoundingClientRect().right,
    plate,
    gapPx: HEAD_CLEAR_GAP_REM * rem,
  });
  if (clear > 0) {
    line.style.setProperty('--con-ws-head-clear', `${clear}px`);
  }
}
watch(() => `${discardPileState.visible}|${discardPileState.anchor?.left ?? ''}|${discardPileState.anchor?.top ?? ''}`, (): void => {
  standClear();
}, {flush: 'post'});
onMounted(() => {
  standClear();
});
// The line's box, and what it holds: a badge that arrives or grows moves the content's end without moving the line.
// (The measure's own padding moves the members, never sizes them — but for a title it pushes into its ellipsis: one
// more pass then reads the same end and writes the same padding, and the observer has nothing new to tell.)
useResizeObserver([head, titleEl, badgesEl], () => {
  standClear();
});
</script>
