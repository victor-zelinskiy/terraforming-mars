<template>
  <span v-if="!mechanics.textOnly" class="con-pformula con-pformula--bare" data-card-formula>
    <span class="con-pformula__mech"><PremiumMechanicsPanel :mechanics="mechanics" /></span>
  </span>
  <span v-else :class="textClass">{{ words }}</span>
</template>

<script setup vapor lang="ts">
/*
 * A CARD'S PRINTED FORMULA OUTSIDE ITS CARD — an action's tile, an effect's tile, the dossier's rule, the action a card
 * repeats. ONE drawing with the premium face (the same nodes through the same renderer), so the formula beside a card is the
 * formula ON the card: the browse tiles drew it with the old face's red arrow and cardboard plate while the card next to them
 * wore the gold arrow and the bronze one.
 *
 * The HOST owns the well around it; this block draws no frame of its own (`--bare`) — a frame inside a frame took a tenth of
 * the stage. A source with no drawable formula says its own words (`text`).
 */
import {computed, PropType} from 'vue';
import {ICardRenderEffect, ICardRenderRoot} from '@/common/cards/render/Types';
import PremiumMechanicsPanel from '@/client/components/premiumCard/PremiumMechanicsPanel.vue';
import {buildMechanics, MechanicsVM} from '@/client/components/premiumCard/mechanicsModel';
import {translateText} from '@/client/directives/i18n';

defineOptions({name: 'ConsoleCardFormula'});
const props = defineProps({
  /** The one effect / action box to draw. */
  node: {type: Object as PropType<ICardRenderEffect | undefined>, default: undefined},
  /** …or the whole printed block (a card whose rule is a plain row, a law's action rows). */
  root: {type: Object as PropType<ICardRenderRoot | undefined>, default: undefined},
  /** What a source without a formula says instead (an English key or ready words). */
  text: {type: String, default: ''},
  textClass: {type: String, default: ''},
});

/** Nothing here is being played: no «при розыгрыше» rail (the parliament's formulas read the same way). */
const mechanics = computed((): MechanicsVM => buildMechanics(
  props.node !== undefined ? {is: 'root', rows: [[props.node]]} as ICardRenderRoot : props.root,
  {noPlayZone: true}));
const words = computed((): string => translateText(props.text));
</script>
