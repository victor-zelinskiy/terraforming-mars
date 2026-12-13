<template>
  <section v-if="effects.length > 0" class="con-armsec" :aria-label="$t('Armed for your next card')" data-armed-section>
    <header class="con-armsec__head">
      <span class="con-armsec__spark con-sign con-sign--bolt" aria-hidden="true">⚡</span>
      <span class="con-armsec__kicker">{{ $t('Armed for your next card') }}</span>
      <span class="con-armsec__sub">{{ $t('Spent by the next card played this generation, lost on the pass') }}</span>
    </header>
    <div class="con-armsec__row">
      <div v-for="e in effects" :key="e.key" class="con-armsec__item" :data-armed-kind="e.kind" :data-armed-source="e.sourceKey">
        <div class="con-armsec__face" aria-hidden="true">
          <!-- A LAW (RX36 Live Experiments) shows its own face — the government's card, not a card of the table. -->
          <premium-card-face v-if="e.law !== undefined && lawVm(e.law) !== undefined" :vmOverride="lawVm(e.law)" :lightweight="true" :inert="true" />
          <ConsoleCardFaceLite v-else-if="e.source !== undefined" :name="e.source" lightweight />
        </div>
        <div class="con-armsec__why">
          <b class="con-armsec__name">{{ e.sourceName }}</b>
          <span class="con-armsec__formula">
            <span v-if="e.kind === 'requirementWaiver'" class="con-armed__struck" aria-hidden="true">{{ $t('Global requirements') }}</span>
            <!-- the PARTY family (TR70): the printed party plate, struck — the face's own glyph of the waiver -->
            <PremiumPartyRequirementGlyph v-else-if="e.kind === 'partyWaiver'" class="pprq--waived con-armed__pprq" />
            <span v-else class="con-armed__badge">{{ e.badge }}</span>
            {{ e.formula }}
          </span>
          <span class="con-armsec__expiry">{{ $t('One play') }} · {{ e.expiry }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup vapor lang="ts">
/*
 * «ВЗВЕДЕНО НА СЛЕДУЮЩУЮ КАРТУ» in the Information mode's «ЭФФЕКТЫ»
 * (TR49 class) — the armed one-play effects of the INSPECTED seat (the
 * public model: a rival's are as visible as the viewer's own, the arming
 * card lies face-up on their table). It stands above the effects
 * explorer, the party strip's precedent: one tile per effect — the
 * SOURCE card's own face, what it does to the next card, and when it
 * ends. Absent when nothing is armed.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, PropType} from 'vue';
import {$t} from '@/client/directives/i18n';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {ArmedEffectView, armedEffectsOf} from '@/client/console/armedEffects';
import {ResolutionId} from '@/common/parliament/ParliamentTypes';
import {PremiumCardVM} from '@/client/components/premiumCard/premiumCardViewModel';
import {resolutionPremiumVmById} from '@/client/components/premiumCard/resolutionPremiumVm';
import {PremiumCardFace} from '@/client/components/asyncComponents';
import ConsoleCardFaceLite from '@/client/components/console/cardDeal/ConsoleCardFaceLite.vue';
import PremiumPartyRequirementGlyph from '@/client/components/premiumCard/PremiumPartyRequirementGlyph.vue';

defineOptions({name: 'ConsoleArmedEffectsSection'});
const props = defineProps({
  /** The INSPECTED seat (its public model). */
  player: {type: Object as PropType<Pick<PublicPlayerModel, 'armedPlayEffects'>>, required: true},
});

const effects = computed((): ReadonlyArray<ArmedEffectView> => {
  return armedEffectsOf(props.player);
});
function lawVm(id: ResolutionId): PremiumCardVM | undefined {
  return resolutionPremiumVmById(id);
}
</script>
