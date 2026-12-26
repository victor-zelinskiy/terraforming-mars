<template>
  <div class="con-hydro__plansteps">
    <!-- The ASK, named after the active decision's own stage. -->
    <div class="con-hydro__choice-ask" data-unfold-item>{{ $t('Choose the stage reward') }}</div>

    <!-- The ACTIVE decision — the physical D-pad row of its options. ONE
         object per option: the reward's icon is the hero, the honest
         «сейчас → станет» reading stands beside it. -->
    <div v-if="active !== undefined" class="con-hydro__choice-row" data-unfold-item>
      <template v-for="(opt, i) in active.options" :key="i">
        <span v-if="i > 0" class="con-hydro__choice-or" aria-hidden="true">{{ $t('or') }}</span>
        <button type="button"
                class="con-hydro__choice-card"
                :class="{
                  'con-hydro__choice-card--focused': stage === 'options' && focus === i,
                  'con-hydro__choice-card--selected': active?.chosen === i,
                  'con-hydro__choice-card--muted': stage === 'confirm' && active?.chosen !== i,
                }"
                @click="$emit('pick', i)">
          <template v-if="opt.line !== undefined">
            <span class="con-hydro__choice-socket"
                  :class="{'con-hydro__choice-socket--prod': opt.line.production}">
              <span class="con-hydro__choice-img" :class="iconClass(opt.line)" aria-hidden="true"></span>
            </span>
            <span class="con-hydro__choice-read">
              <span v-if="opt.line.labelKey" class="con-hydro__choice-name">{{ $t(opt.line.labelKey) }}</span>
              <span class="con-hydro__choice-values" :class="{'con-hydro__choice-values--wide': choiceValuesWide(opt.line.before, opt.line.after)}"
                    v-bind="promiseAttrs(poolPromise(opt.line.resource, opt.line.before, opt.line.after, opt.line.production))">
                <b>{{ opt.line.before }}</b>
                <i class="con-hydro__choice-arrow" aria-hidden="true">→</i>
                <b class="con-hydro__choice-after">{{ opt.line.after }}</b>
                <em v-if="opt.line.delta !== 0" class="con-hydro__plus">+{{ opt.line.delta }}</em>
              </span>
            </span>
          </template>
          <!-- A reward with no concrete delta still renders honestly through
               the shared chip renderer. -->
          <HydroReward v-else :chips="opt.chips" />
          <!-- The option's OWN «⚡ сработает» (iteration 6): what the table adds to THIS choice — the ruling Greens'
               M€ production for the heat step, nothing for the energy step — read before the pick. -->
          <ConsoleForecastReactions v-if="opt.reaction !== undefined && (opt.reaction.chips.length > 0 || opt.reaction.more > 0)"
                                    :reaction="opt.reaction" class="con-hydro__choice-fx" data-hydro-choice-fx />
          <span class="con-hydro__choice-mark" :class="{'con-hydro__choice-mark--on': active?.chosen === i}" aria-hidden="true"></span>
        </button>
      </template>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * THE DECISION STRIP — the reward decision a movement owes now: the physical D-pad row of its options, one decision at a time (a Delta Surge
 * plan keeps the others on the track's own stops). Presentation only: which decision it is and what each option gives is the caller's, and so
 * are the focus and the confirm; the strip draws the row and emits the pick.
 */
import {poolPromise, promiseAttrs} from '@/client/components/actions/poolPromise';
import {computed, PropType} from 'vue';
import HydroReward from '@/client/components/hydronetwork/HydroReward.vue';
import ConsoleForecastReactions from '@/client/components/console/ConsoleForecastReactions.vue';
import {$t} from '@/client/directives/i18n';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {HydroDeltaLine} from '@/client/components/hydronetwork/hydroReward';
import {choiceValuesWide, HydroPlanDecision} from '@/client/console/hydroFlow/hydroPlanSteps';

defineOptions({name: 'ConsoleHydroPlanSteps'});
const props = defineProps({
  steps: {type: Array as PropType<ReadonlyArray<HydroPlanDecision>>, required: true},
  /** The focused option INSIDE the active decision. */
  focus: {type: Number, default: 0},
  /** Where the cursor stands: on the options, or on the commit below. */
  stage: {type: String as PropType<'options' | 'confirm'>, default: 'options'},
});
defineEmits(['pick']);

/** The decision the row shows — a movement owes one at a time (a Delta Surge plan keeps its others on the track's own stops). */
const active = computed((): HydroPlanDecision | undefined => props.steps[0]);
function iconClass(l: HydroDeltaLine): string {
  if (l.special === 'jovian-tag') {
    return 'resource-tag tag-jovian';
  }
  if (l.special === 'animals') {
    return 'card-resource card-resource-animal';
  }
  return l.resource !== undefined ? iconClassFor(l.resource) : '';
}
</script>
