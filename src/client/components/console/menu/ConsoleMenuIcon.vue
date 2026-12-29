<template>
  <svg class="cm-icon" :class="'cm-icon--' + name" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path v-for="d in PATHS[name]" :key="d" :d="d" />
  </svg>
</template>

<script setup vapor lang="ts">
/*
 * @console-shared LIVE — console native stands on this file.
 *
 * THE MAIN MENU'S SIGNS — line glyphs of one family with the action wheel's (`BarButtonIcon`: a 24 grid, a stroke of 1.6, round ends).
 * They were characters of whatever font held them («◈ ⧉ ⚑ ◉ ⚙ ✉»), each with a weight and a size of its own.
 */
import type {PropType} from 'vue';
import type {MainMenuItemId} from '@/client/components/console/menu/mainMenuItem';

/** A circle as a path, so that a sign is one list of strokes. */
const ring = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const PATHS: Readonly<Record<MainMenuItemId, ReadonlyArray<string>>> = {
  continue: ['M8 5.2v13.6l11-6.8z'],
  create: ['M12 3.2l7.6 4.4v8.8L12 20.8 4.4 16.4V7.6z', 'M12 8.8v6.4', 'M8.8 12h6.4'],
  games: ['M8.6 4.4h9.2a1.8 1.8 0 0 1 1.8 1.8v9.2', 'M6.2 8h7.6a1.8 1.8 0 0 1 1.8 1.8v7.6a1.8 1.8 0 0 1-1.8 1.8H6.2a1.8 1.8 0 0 1-1.8-1.8V9.8A1.8 1.8 0 0 1 6.2 8z'],
  campaigns: [ring(5.6, 17.4, 2.1), ring(12, 6.8, 2.1), ring(18.4, 14.2, 2.1), 'M6.8 15.4l4-6.8', 'M13.5 8.5l3.4 4'],
  profile: [ring(12, 8.2, 3.7), 'M4.8 19.8c1-3.7 3.7-5.5 7.2-5.5s6.2 1.8 7.2 5.5'],
  options: ['M4 7h8.6', ring(14.8, 7, 2.1), 'M17 7h3', 'M4 12h2.6', ring(8.8, 12, 2.1), 'M11 12h9', 'M4 17h7', ring(13.2, 17, 2.1), 'M15.4 17H20'],
  report: ['M5.4 6h13.2a1.8 1.8 0 0 1 1.8 1.8v8.4a1.8 1.8 0 0 1-1.8 1.8H5.4a1.8 1.8 0 0 1-1.8-1.8V7.8A1.8 1.8 0 0 1 5.4 6z', 'M4.4 7.4L12 13l7.6-5.6'],
  admin: ['M4.7 9.2a7.8 7.8 0 1 1-.4 4.6', 'M4.2 4.8v4.6h4.6', 'M12 8.2v4.2l3 1.8'],
  playground: ['M4.4 4.4h6v6h-6z', 'M13.6 4.4h6v6h-6z', 'M4.4 13.6h6v6h-6z', 'M16.6 13.6v6', 'M13.6 16.6h6'],
  steam: ['M12 4.2v9.2', 'M8.4 10l3.6 3.6 3.6-3.6', 'M4.6 15.8v2.4a1.8 1.8 0 0 0 1.8 1.8h11.2a1.8 1.8 0 0 0 1.8-1.8v-2.4'],
  quit: ['M12 3.8v7.4', 'M7 6.4a7.7 7.7 0 1 0 10 0'],
};

defineOptions({name: 'ConsoleMenuIcon'});
defineProps({
  name: {type: String as PropType<MainMenuItemId>, required: true},
});
</script>
