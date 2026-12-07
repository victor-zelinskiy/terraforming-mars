<template>
  <div class="con-hydromarker-layer" aria-hidden="true">
    <div v-if="hydroMarkerState.active"
         ref="marker"
         class="con-hydromarker"
         :class="['player_bg_color_' + (hydroMarkerState.color || 'blue'), 'con-hydromarker--' + hydroMarkerState.phase]"></div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * HYDRO MARKER LAYER — the app-level stage the hydronetwork marker-advance
 * glides on (mounted once in ConsoleShell). A single small token proxy in
 * the viewer's colour glides from the old stop to the new stop and locks in;
 * the flight survives the confirm modal closing beneath it (the controller
 * owns the beats, the director the GSAP). Pointer-inert, clipped.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {nextTick, onBeforeUnmount, useTemplateRef, watch} from 'vue';
import {
  hydroMarkerOwner, hydroMarkerState, registerHydroMarkerHandle, setHydroMarkerPhase,
} from '@/client/console/hydroMarker/consoleHydroMarker';
import {runHydroMarkerGlide, MarkerPhaseName} from '@/client/console/hydroMarker/hydroMarkerDirector';
import {stableRect} from '@/client/console/stableRect';

defineOptions({name: 'ConsoleHydroMarkerLayer'});

const marker = useTemplateRef<HTMLElement>('marker');

async function glide(): Promise<void> {
  if (!hydroMarkerState.active || typeof window === 'undefined') {
    return;
  }
  await nextTick();
  const markerNow = marker.value;
  if (markerNow === null) {
    return;
  }
  // Both stops measured at rest, as waits of the advance's run: a recall ends them at once (`stableRect`).
  const owner = hydroMarkerOwner();
  const [from, to] = await Promise.all([
    stableRect(owner, 'the marker\'s old stop standing still',
      () => document.querySelector<HTMLElement>(`[data-hydro-marker="${hydroMarkerState.fromPosition}"]`)),
    stableRect(owner, 'the marker\'s new stop standing still',
      () => document.querySelector<HTMLElement>(`[data-hydro-marker="${hydroMarkerState.toPosition}"]`)),
  ]);
  if (!hydroMarkerState.active) {
    return; // aborted while probing
  }
  if (from === undefined || to === undefined) {
    // No believable anchors (edge layout): skip the visual, but the
    // controller phases still advance so the gate resolves on lock.
    setHydroMarkerPhase('arrive');
    return;
  }
  const handle = runHydroMarkerGlide({
    marker: markerNow,
    from,
    to,
    reduced: hydroMarkerState.reducedMotion,
    onPhase: (phase: MarkerPhaseName) => setHydroMarkerPhase(phase),
  });
  registerHydroMarkerHandle(handle);
}

/** A fresh advance (armHydroMarker bumped the nonce): run the glide. */
watch(() => hydroMarkerState.nonce, () => {
  void glide();
});
onBeforeUnmount(() => {
  registerHydroMarkerHandle(undefined);
});
</script>
