<template>
  <span :class="empty ? 'con-cmdbar__slot' : ['con-cmdbar__cmd', {
          'con-cmdbar__cmd--disabled': cmd.enabled === false,
          'con-cmdbar__cmd--hot': cmd.highlight === true,
          'con-cmdbar__cmd--danger': cmd.tone === 'danger',
          'con-cmdbar__cmd--held': reserve !== undefined,
        }]"
        :data-cmd="empty ? undefined : cmd.control">
    <template v-if="cmd.spread === true && cmd.control2 !== undefined">
      <GamepadGlyph :control="cmd.control" />
      <span class="con-cmdbar__spread-arrow" aria-hidden="true">◀</span>
      <span class="con-cmdbar__label" :style="reserve">{{ label }}</span>
      <span class="con-cmdbar__spread-arrow" aria-hidden="true">▶</span>
      <GamepadGlyph :control="cmd.control2" />
    </template>
    <template v-else>
      <!-- A HOLD press wears the shared progress ring around its glyph, so
           «удерживать» is something the player watches happen instead of a
           word they have to take on trust. One ring for the whole console
           (consoleHoldConfirm) — never a per-surface affordance. -->
      <span v-if="cmd.hold === true" class="con-cmdbar__hold"
            :style="{'--con-hold-progress': empty ? 0 : holdProgress}"
            :class="{'con-cmdbar__hold--live': !empty && holdProgress > 0}">
        <GamepadGlyph :control="cmd.control" />
      </span>
      <GamepadGlyph v-else :control="cmd.control" />
      <GamepadGlyph v-if="cmd.control2 !== undefined" :control="cmd.control2" />
      <span class="con-cmdbar__label" :style="reserve">{{ label }}</span>
      <span v-if="!empty && cmd.badge !== undefined && cmd.badge > 0" class="con-cmdbar__badge" :class="{'con-cmdbar__badge--neutral': cmd.badgeTone === 'neutral'}" :data-badge-tone="cmd.badgeTone ?? 'go'">{{ cmd.badge }}</span>
    </template>
  </span>
</template>

<script setup vapor lang="ts">
/**
 * ONE CELL of the console command bar — a command the bar offers, or the EMPTY SLOT of a control the screen has shown
 * and does not offer now (`consoleCommandModel.rememberBar`: every control keeps its slot while its screen lasts).
 *
 * An empty slot keeps the cell's SHAPE and nothing a reader of the bar can take for a command: the same glyph boxes
 * and the label's reserved width — so the cells beside it stand where they stood — under `.con-cmdbar__slot`
 * (unseen), with no `data-cmd`, no word and no badge. The offered cell is what the bar always drew.
 *
 * The label reserves the widest word its control has shown on this screen (`reservePx`): a cell's glyph stands at its
 * left edge in a run packed from the right, and it must not move by its own words.
 */
import {computed, PropType} from 'vue';
import GamepadGlyph from '@/client/components/gamepad/GamepadGlyph.vue';
import {ConsoleCommand} from '@/client/console/consoleCommandModel';

defineOptions({name: 'ConsoleCommandCell'});
const props = defineProps({
  cmd: {type: Object as PropType<ConsoleCommand>, required: true},
  /** The cell's rendered word ('' in an empty slot). */
  label: {type: String, required: true},
  /** The label's reserved width, px — `undefined` while no label has been measured. */
  reservePx: {type: Number as PropType<number | undefined>, default: undefined},
  /** The slot stands EMPTY: its control is not offered now. */
  empty: {type: Boolean, default: false},
  /** The live progress of the shared hold gate (the bar reads it once for every cell). */
  holdProgress: {type: Number, default: 0},
});

const reserve = computed((): {minWidth: string} | undefined => {
  return props.reservePx === undefined || props.reservePx <= 0 ? undefined : {minWidth: `${props.reservePx}px`};
});
</script>
