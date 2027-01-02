<template>
  <div><VaporPropsLagChild ref="child" :n="n" /></div>
</template>

<script setup vapor lang="ts">
import {useTemplateRef, watch} from 'vue';
import VaporPropsLagChild from './VaporPropsLagChild.vue';

/** A parent whose pre-flush and post-flush reactions ask the child of the value that has just changed (`asked` — told to the spec). */
const props = defineProps<{n: number, asked: (when: string, own: number, childs: number) => void}>();
const child = useTemplateRef<{read: () => number}>('child');
watch(() => props.n, (n) => props.asked('pre', n, child.value?.read() ?? -1));
watch(() => props.n, (n) => props.asked('post', n, child.value?.read() ?? -1), {flush: 'post'});
</script>
