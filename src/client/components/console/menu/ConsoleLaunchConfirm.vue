<template>
  <div class="cm-overlay cm-overlay--launch" role="dialog" :aria-label="$t(campaign ? 'Assemble the campaign' : 'Launch the party')">
    <div class="cm-overlay__card cm-overlay__card--launch">
      <span class="cm-launch__corner cm-launch__corner--tl" aria-hidden="true"></span>
      <span class="cm-launch__corner cm-launch__corner--tr" aria-hidden="true"></span>
      <div class="cm-launchc__kicker">{{ $t('Mission control') }}</div>
      <div class="cm-launchc__title">{{ $t(campaign ? 'Assemble the campaign' : 'Launch the party') }}</div>
      <div v-if="campaign" class="cm-launchc__note">{{ freezeNote }}</div>

      <!-- THE MISSION (TR68): the board the party will be played on is the plate's hero — the same miniature a
           campaign's mission card draws — with the crew and the expansions beside it. -->
      <div class="cm-launchc__mission">
        <span class="cm-launchc__board" :style="{'--map-accent': mapAccent}" aria-hidden="true">
          <premium-map-fingerprint :map-id="campaign ? undefined : mapBoardId" :random="campaign || mapRandom" :accent="mapAccent" variant="card" />
        </span>
      <div class="cm-launchc__grid">
        <div class="cm-launchc__block">
          <div class="cm-launch__label">{{ $t('Crew') }}</div>
          <div class="cm-launch__chips">
            <span v-for="p in humanChips" :key="'h' + p.index" class="cm-chip">
              <span class="cm-chip__cube" :class="'player_bg_color_' + p.color" aria-hidden="true"></span>
              <span class="cm-chip__name">{{ p.name }}</span>
            </span>
            <span v-if="bot" class="cm-chip cm-chip--bot">
              <span class="cm-chip__bot" aria-hidden="true"><span class="con-sign con-sign--gear">⚙</span></span>
              <span class="cm-chip__name">{{ $t('MarsBot') }} · {{ $t(botDifficultyLabel) }}</span>
            </span>
          </div>
        </div>
        <div class="cm-launchc__block">
          <div class="cm-launch__label">{{ $t(campaign ? 'Mission route' : 'Map') }}</div>
          <!-- The board itself is the plate's hero (left); here it is named. -->
          <div class="cm-launch__map">
            <span class="cm-launch__map-name">{{ campaign ? routeLine : $t(mapLabel) }}</span>
          </div>
        </div>
        <div class="cm-launchc__block">
          <div class="cm-launch__label">{{ $t('Expansions') }}</div>
          <div v-if="enabledExpansions.length > 0" class="cm-launch__icons">
            <img v-for="e in enabledExpansions" :key="e.id" :src="icon(e.id)" :alt="$t(e.labelKey)" draggable="false" />
          </div>
          <div v-else class="cm-launch__none">{{ $t('Base game only') }}</div>
          <!-- The decks, in one line — the same server count the creator's meter reads (T04). -->
          <div v-if="deckLine.length > 0" class="cm-launchc__decks" data-launch-decks>
            <span class="cm-launchc__decks-label">{{ $t('Decks') }}:</span>
            <span v-for="part in deckLine" :key="part.id" class="cm-launchc__deck" :data-launch-deck="part.id">{{ readPart(part) }}</span>
          </div>
        </div>
      </div>
      </div>

      <div v-if="error !== ''" class="cm-launch__error">{{ $t(error) }}</div>

      <div v-if="creating" class="cm-launchc__creating">
        <span class="cm-launchc__spinner" aria-hidden="true"></span>
        <span>{{ $t(campaign ? 'Assembling the campaign' : 'Creating the game') }}…</span>
      </div>
      <div v-else class="cm-confirm__pad">
        <button type="button" class="cm-confirm__btn cm-confirm__btn--launch" @click="$emit('confirm')">
          <GamepadGlyph control="confirm" /><span>{{ $t(campaign ? 'Assemble' : 'Launch') }}</span>
        </button>
        <button type="button" class="cm-confirm__btn" @click="$emit('cancel')">
          <GamepadGlyph control="back" /><span>{{ $t('Cancel') }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/**
 * LAUNCH CEREMONY (console create) — the final confirm overlay: the party at
 * a glance (crew / map / expansions), then ONE unambiguous context where
 * A = launch and B = cancel (the create request itself rides the shared
 * `submitPremiumCreateGame`, owned by the screen root). While creating, the
 * pad is swallowed by the root and the spinner owns the card.
 */
import {computed} from 'vue';
import {Color} from '@/common/Color';
import {createGameState, isCampaignMode} from '@/client/components/create/premium/createGameState';
import {botSeated, selectedMapKey} from '@/client/console/menu/consoleCreateModel';
import {
  PREMIUM_EXPANSIONS,
  PremiumExpansionMeta,
  botDifficultyMeta,
  expansionIcon,
  mapMeta,
} from '@/client/components/create/premium/createGameMeta';
import PremiumMapFingerprint from '@/client/components/create/premium/PremiumMapFingerprint.vue';
import GamepadGlyph from '@/client/components/gamepad/GamepadGlyph.vue';
import {BoardName} from '@/common/boards/BoardName';
import {Expansion} from '@/common/cards/GameModule';
import {deckCompositionState} from '@/client/console/menu/deckCompositionState';
import {deckLine as deckLineOf} from '@/client/console/menu/deckCompositionModel';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';

defineOptions({name: 'ConsoleLaunchConfirm'});
defineEmits(['confirm', 'cancel']);

const campaign = computed((): boolean => {
  return isCampaignMode();
});
const freezeNote = computed((): string => {
  return translateTextWithParams('The roster, rules and expansions freeze for the whole campaign (missions: ${0}); its route of unique boards is generated once.',
    [String(createGameState.config.campaignMissionCount)]);
});
/** The campaign's route in one line — its length (the creator's dial) and how the boards come. */
const routeLine = computed((): string => {
  return translateTextWithParams('Missions: ${0} · unique boards, generated at assembly', [String(createGameState.config.campaignMissionCount)]) +
    ' · ' + translateText(createGameState.config.campaignRewardMode === 'tenders' ? 'Tenders' : 'Titles');
});
const humanChips = computed((): ReadonlyArray<{index: number, name: string, color: Color}> => {
  return createGameState.config.players.map((p, index) => ({index, name: p.name.trim(), color: p.color}));
});
const bot = computed((): boolean => {
  return botSeated();
});
const botDifficultyLabel = computed((): string => {
  return botDifficultyMeta(createGameState.config.botDifficulty).labelKey;
});
const mapLabel = computed((): string => {
  return mapMeta(selectedMapKey()).labelKey;
});
const mapAccent = computed((): string => {
  return mapMeta(selectedMapKey()).accent;
});
const mapRandom = computed((): boolean => {
  return mapMeta(selectedMapKey()).random;
});
const mapBoardId = computed((): BoardName | undefined => {
  const meta = mapMeta(selectedMapKey());
  return meta.random ? undefined : meta.id as BoardName;
});
const enabledExpansions = computed((): ReadonlyArray<PremiumExpansionMeta> => {
  const selected = createGameState.config.selectedExpansions;
  return PREMIUM_EXPANSIONS.filter((e) => selected[e.id] === true);
});
const creating = computed((): boolean => {
  return createGameState.creating;
});
const error = computed((): string => {
  return createGameState.error;
});
const deckLine = computed((): ReturnType<typeof deckLineOf> => {
  const composition = deckCompositionState.composition;
  return composition === undefined ? [] : deckLineOf(composition);
});
function icon(id: Expansion): string {
  return expansionIcon(id);
}
function readPart(part: {key: string, amount: number}): string {
  return translateTextWithParams(part.key, [String(part.amount)]);
}
</script>
