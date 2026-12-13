<template>
  <aside class="cm-launch">
    <span class="cm-launch__corner cm-launch__corner--tl" aria-hidden="true"></span>
    <span class="cm-launch__corner cm-launch__corner--tr" aria-hidden="true"></span>

    <h2 class="cm-launch__title">{{ $t(campaign ? 'Campaign briefing' : 'Launch briefing') }}</h2>

    <ConsoleScrollArea class="cm-launch__scroll" :fill="true" content-class="cm-launch__body">
      <!-- Crew summary -->
      <div class="cm-launch__block">
        <div class="cm-launch__label">{{ $t('Crew') }} <span class="cm-launch__count">{{ participantCount }}</span></div>
        <div class="cm-launch__chips">
          <span v-for="p in humanChips" :key="'h' + p.index" class="cm-chip">
            <span class="cm-chip__cube" :class="'player_bg_color_' + p.color" aria-hidden="true"></span>
            <span class="cm-chip__name" :class="{'cm-chip__name--missing': p.name === ''}">{{ p.name !== '' ? p.name : $t('Name not set') }}</span>
          </span>
          <span v-if="bot" class="cm-chip cm-chip--bot">
            <span class="cm-chip__bot" aria-hidden="true"><span class="con-sign con-sign--gear">⚙</span></span>
            <span class="cm-chip__name">{{ $t('MarsBot') }} · {{ $t(botDifficultyLabel) }}</span>
          </span>
        </div>
      </div>

      <!-- Map / campaign route -->
      <div class="cm-launch__block">
        <div class="cm-launch__label">{{ $t(campaign ? 'Mission route' : 'Map') }}</div>
        <div class="cm-launch__map">
          <span class="cm-launch__map-thumb" aria-hidden="true">
            <premium-map-fingerprint :map-id="campaign ? undefined : mapBoardId" :random="campaign || mapRandom" :accent="mapAccent" variant="card" />
          </span>
          <span class="cm-launch__map-name">{{ campaign ? routeLine : $t(mapLabel) }}</span>
        </div>
      </div>

      <!-- Expansions -->
      <div class="cm-launch__block">
        <div class="cm-launch__label">{{ $t('Expansions') }}</div>
        <div v-if="enabledExpansions.length > 0" class="cm-launch__icons">
          <!-- No native title tooltip (banned): the pad has no hover, alt carries a11y. -->
          <img v-for="e in enabledExpansions" :key="e.id" :src="icon(e.id)" :alt="$t(e.labelKey)" draggable="false" />
        </div>
        <div v-else class="cm-launch__none">{{ $t('Base game only') }}</div>
        <!-- …and what the decks will hold with them — the server's count (T04), the same meter the deck's head reads. -->
        <ConsoleDeckMeter variant="brief" class="cm-launch__decks" />
      </div>

      <!-- Rules -->
      <div class="cm-launch__block">
        <div class="cm-launch__label">{{ $t('Game rules') }}</div>
        <div v-if="activeRules.length > 0" class="cm-launch__rules">
          <span v-for="r in activeRules" :key="r.id" class="cm-launch__rule">{{ $t(r.labelKey) }}</span>
        </div>
        <div v-else class="cm-launch__none">{{ $t('None') }}</div>
      </div>

      <!-- Readiness -->
      <div class="cm-launch__block cm-launch__block--status">
        <template v-if="issues.length > 0">
          <div class="cm-launch__status cm-launch__status--blocked">
            <span class="cm-launch__status-glyph" aria-hidden="true">!</span>
            <span>{{ $t('Blocking issues') }}: {{ issues.length }}</span>
          </div>
          <div class="cm-issues">
            <div v-for="issue in issues" :key="issue.id" class="cm-issues__row">{{ $t(issue.textKey) }}</div>
          </div>
        </template>
        <div v-else class="cm-launch__status cm-launch__status--ready">
          <span class="cm-launch__status-dot" aria-hidden="true"></span>
          <span>{{ $t(campaign ? 'Ready to assemble the campaign' : 'Ready to launch') }}</span>
        </div>
        <div v-if="error !== ''" class="cm-launch__error">{{ $t(error) }}</div>
        <div v-if="restored" class="cm-launch__restored">
          <span>{{ $t('Restored your last settings') }}</span>
          <span class="cm-launch__restored-hint"><GamepadGlyph control="view" />{{ $t('Reset') }}</span>
        </div>
      </div>
    </ConsoleScrollArea>
  </aside>
</template>

<script setup vapor lang="ts">
/**
 * LAUNCH BRIEFING panel (console create, right column) — the live mission
 * readout: crew chips, map, expansions, rules, then the READINESS block
 * (blocking issues list OR the mint "ready to launch" plate). A READOUT only:
 * the launch verb lives in the command bar (X — «Запуск партии» / «К первой
 * проблеме»), never a second button here (the owner, 2026-10-21 — the CTA
 * duplicated the bar and cost the column its no-scroll fit). Reads the shared
 * create model directly; the root screen owns the launch flow.
 */
import {computed} from 'vue';
import {Color} from '@/common/Color';
import {createGameState, isCampaignMode, visiblePremiumRules} from '@/client/components/create/premium/createGameState';
import {
  LaunchIssue,
  botSeated,
  consoleCreateUi,
  launchIssues,
  selectedMapKey,
} from '@/client/console/menu/consoleCreateModel';
import {
  PREMIUM_EXPANSIONS,
  PremiumExpansionMeta,
  botDifficultyMeta,
  expansionIcon,
  mapMeta,
} from '@/client/components/create/premium/createGameMeta';
import PremiumMapFingerprint from '@/client/components/create/premium/PremiumMapFingerprint.vue';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';
import GamepadGlyph from '@/client/components/gamepad/GamepadGlyph.vue';
import ConsoleScrollArea from '@/client/components/console/foundation/ConsoleScrollArea.vue';
import ConsoleDeckMeter from '@/client/components/console/menu/ConsoleDeckMeter.vue';
import {BoardName} from '@/common/boards/BoardName';
import {Expansion} from '@/common/cards/GameModule';

defineOptions({name: 'ConsoleLaunchPanel'});

const campaign = computed((): boolean => {
  return isCampaignMode();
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
const participantCount = computed((): number => {
  return createGameState.config.players.length + (bot.value ? 1 : 0);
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
const activeRules = computed((): ReadonlyArray<{id: string, labelKey: string}> => {
  const config = createGameState.config;
  return visiblePremiumRules(config)
    .filter((meta) => config.rules[meta.id])
    .map((meta) => ({id: meta.id, labelKey: meta.labelKey}));
});
const issues = computed((): ReadonlyArray<LaunchIssue> => {
  return launchIssues();
});
const error = computed((): string => {
  return createGameState.error;
});
const restored = computed((): boolean => {
  return consoleCreateUi.restored;
});
function icon(id: Expansion): string {
  return expansionIcon(id);
}
</script>
