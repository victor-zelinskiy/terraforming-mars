<template>
  <span class="vp-swap">
    <Transition name="vp-fade" @enter="entered" @after-leave="left">
      <span class="vp-swap__word" :key="state.word">{{ state.word }}</span>
    </Transition>
  </span>
</template>

<script setup vapor lang="ts">
// The shape of the crumb cell of `console/foundation/ConsoleWsHead.vue`: ONE keyed word under a `<Transition>` with no
// mode — the new word enters while the old one leaves, both in ONE parent.
const props = defineProps<{state: {word: string}, log: Array<string>}>();

function wordsOf(parent: Element | null): string {
  return parent === null ? '—' : [...parent.children].map((child) => child.textContent).join('+');
}

function entered(el: Element): void {
  props.log.push(`enter ${el.textContent}: ${wordsOf(el.parentElement)}`);
}

function left(el: Element): void {
  props.log.push(`after-leave ${el.textContent}: ${el.isConnected ? 'still in the document' : 'out'}`);
}
</script>
