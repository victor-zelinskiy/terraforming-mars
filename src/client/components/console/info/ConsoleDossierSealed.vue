<template>
  <div class="con-dsealed" data-dossier-sealed>
    <div class="con-dsealed__cell">
      <span class="con-dsealed__seal" aria-hidden="true">
        <ConsoleVpBadge class="con-dsealed__shield" :label="$t('VP')" />
        <span class="con-dsealed__lock"><PrivateScoreMask /></span>
      </span>
      <span class="con-dsealed__title">{{ $t('The score opens at the final scoring') }}</span>
      <span class="con-dsealed__why">{{ $t('The game settings keep other players\' points hidden until the end') }}</span>
    </div>
    <div class="con-dsealed__public" data-dossier-public>
      <span class="con-dsealed__kicker">{{ $t('Already on the table') }}</span>
      <div class="con-dsealed__facts">
        <div class="con-dsealed__fact" data-dossier-public-fact="rating">
          <span class="con-dsealed__disc"><i class="con-dsealed__glyph" :class="iconClass('tr')" aria-hidden="true"></i></span>
          <b class="con-dsealed__value">{{ facts.rating }}</b>
          <span class="con-dsealed__label">{{ $t('TR') }}</span>
          <!-- UNDER THE RATING VETO (RX42): the seat is first by rating and gains none — the law named, the seat's own
               fact beside its rating (a rival's dossier says it too). -->
          <span v-if="facts.veto !== undefined" class="con-dsealed__veto" data-dossier-veto>{{ vetoText }}</span>
        </div>
        <div class="con-dsealed__fact" data-dossier-public-fact="milestones">
          <span class="con-dsealed__disc con-dsealed__disc--ma">
            <img v-for="m in facts.milestones.slice(0, 3)" :key="m.slug" class="con-dsealed__emblem" :src="maArt(m.slug)" :alt="$t(m.name)" />
            <BarButtonIcon v-if="facts.milestones.length === 0" class="con-dsealed__glyph con-dsealed__glyph--none" name="milestones" />
          </span>
          <b class="con-dsealed__value">{{ facts.milestones.length }}</b>
          <span class="con-dsealed__label">{{ $t('Milestones') }}</span>
        </div>
        <div class="con-dsealed__fact" data-dossier-public-fact="awards">
          <span class="con-dsealed__disc con-dsealed__disc--ma">
            <img v-for="a in facts.awards.slice(0, 3)" :key="a.slug" class="con-dsealed__emblem" :src="maArt(a.slug)" :alt="$t(a.name)" />
            <BarButtonIcon v-if="facts.awards.length === 0" class="con-dsealed__glyph con-dsealed__glyph--none" name="awards" />
          </span>
          <b class="con-dsealed__value">{{ facts.awards.length }}</b>
          <span class="con-dsealed__label">{{ $t('Awards') }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * THE SEALED SCORE (TR60, decision 7a): another seat's score that the game's options keep hidden is a SEALED CELL at
 * the scene's scale — the award shield under its seal, the one sentence of what is sealed and WHY (the game's
 * settings, never a bare «hidden») — and, beside it, what that seat has already put ON THE TABLE for everybody: its
 * rating (the rail prints it), the milestones it claimed and the awards it funded (the strategy rail shows them), as
 * objects. Not one VP number, no total, no share: `vpVisible` is the only gate and it said no; the facts here are
 * `dossierSealedFacts`, which reads no score at all.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, PropType} from 'vue';
import {DossierSealedFacts} from '@/client/console/infoDossierModel';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {$t, translateTextWithParams} from '@/client/directives/i18n';
import ConsoleVpBadge from '@/client/components/console/ConsoleVpBadge.vue';
import BarButtonIcon from '@/client/components/overview/BarButtonIcon.vue';
import PrivateScoreMask from '@/client/components/overview/PrivateScoreMask.vue';
import {maArtPath} from '@/client/console/maArt';
import {getPreferences} from '@/client/utils/PreferencesManager';

defineOptions({name: 'ConsoleDossierSealed'});
const props = defineProps({
  facts: {type: Object as PropType<DossierSealedFacts>, required: true},
});

const vetoText = computed((): string => {
  const veto = props.facts.veto;
  return veto === undefined ? '' : translateTextWithParams('under the veto of ${0}', [translateTextWithParams(veto.law, [])]);
});

function iconClass(icon: string): string {
  return iconClassFor(icon);
}
function maArt(slug: string): string {
  return maArtPath(slug, getPreferences().lang);
}
</script>
