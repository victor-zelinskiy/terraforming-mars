<template>
  <i class="lag-child">{{ n }}</i>
</template>

<script setup vapor lang="ts">
/** A child that is ASKED through its ref: what it reads of its own prop at that moment (`vaporCapability.spec` — the lag row). */
const props = defineProps<{n: number}>();
defineExpose({read: (): number => props.n});
</script>
