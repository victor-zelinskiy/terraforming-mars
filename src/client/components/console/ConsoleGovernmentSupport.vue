<template>
  <div class="con-govsupport con-ws" role="dialog" :aria-label="$t('Government Support')" data-motion-surface="gov-support">

    <!-- A plate of the PROMPT-MODAL FAMILY (`console_prompt.less`), the `l` tier (a 2×2 briefing): a free choice —
         the NEUTRAL tone. Each tile states its own `current → resulting`, so there is no consequence footer. -->
    <div class="con-govsupport__panel con-prompt con-prompt--l con-prompt--neutral" data-motion-panel data-prompt-panel data-stick-scroll>
      <!-- ── Briefing header — the family's ONE head. The KICKER is the decision's category (the same key the
           deferred chip and the command bar read — `consoleTaskSummary`), never the generic «Ожидает решения». ── -->
      <ConsolePromptHead class="con-govsupport__head" tone="neutral" :kicker="$t('Government Support')"
                         :title="$t('A planetary initiative will raise one global parameter.')" :prompt-key="sequenceKey">
        <!-- The one calm rule strip — never repeated as a "TR +0" per card. -->
        <div class="con-govsupport__rule">
          <span class="con-govsupport__rule-mark" aria-hidden="true">i</span>
          <span>{{ $t('Government action: TR and track bonuses are not awarded to players.') }}</span>
        </div>
      </ConsolePromptHead>

      <!-- ── 2×2 action grid ─────────────────────────────────────────── -->
      <div class="con-govsupport__grid" ref="grid" :class="{'con-govsupport__grid--wide': cards.length > 4}">
        <div v-for="(card, i) in cards" :key="card.key"
             class="con-govsupport__card"
             :class="[
               'con-govsupport__card--' + card.accent,
               {
                 'con-govsupport__card--focused': focusIdx === i,
                 'con-govsupport__card--disabled': !card.available,
                 'con-govsupport__card--space': card.isSpace && card.available,
               },
             ]">
          <div class="con-govsupport__card-top">
            <i class="con-govsupport__card-icon" :class="card.iconClass" aria-hidden="true"></i>
            <span v-if="focusIdx === i && card.available" class="con-govsupport__card-a">
              <GamepadGlyph control="confirm" />
            </span>
          </div>
          <div class="con-govsupport__card-name">{{ textOf(card.title) }}</div>
          <!-- The heart of the panel: the current → resulting change, large.
               The animated scale VISUAL lives on the board scale after
               confirm (one focused place) — not duplicated here. -->
          <div v-if="card.currentText !== ''" class="con-govsupport__preview">
            <span class="con-govsupport__pv-cur">{{ card.currentText }}</span>
            <template v-if="card.hasPreview">
              <span class="con-govsupport__pv-arrow" aria-hidden="true">→</span>
              <span class="con-govsupport__pv-next">{{ card.nextText }}</span>
            </template>
          </div>
          <div class="con-govsupport__card-type">
            <template v-if="!card.available">
              <span class="con-govsupport__card-blocked">✕ {{ $t(card.disabledReason) }}</span>
            </template>
            <template v-else-if="card.isSpace">
              <span class="con-govsupport__card-place">◈ {{ $t('Tile placement required') }}</span>
            </template>
            <template v-else>{{ $t('Global parameter') }}</template>
          </div>
        </div>
      </div>

      <!-- Focused-card briefing line (fixed height → never shifts the grid). -->
      <div class="con-govsupport__detail">{{ focusedDetail }}</div>

      <!-- The command contract publishes to the shell's ONE bottom command
           bar via consolePanelUi (CONSOLE_TV_PREMIUM_PLAN §3.2). -->
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * data-motion-*: rides the shared `.con-shade` dim + the surface-motion
 * director — no own backdrop.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
/**
 * ConsoleGovernmentSupport — the console-native premium DECISION BRIEFING
 * for World Government Terraforming (the "Правительственная поддержка"
 * prompt). Replaces the generic ConsoleTaskHost `choice` list for this ONE
 * prompt (router flavor 'wgt'): a mission-control 2×2 of premium action
 * tiles — themed parameter icon, a large `current → resulting` preview + a
 * segmented mini-scale, and an honest type / placement line — under one
 * calm rules strip ("TR and track bonuses are not awarded to players").
 *
 * It changes NO game logic: the pure model (consoleGovernmentSupport.ts)
 * derives the tiles from the SAME WGT OrOptions; a leaf pick emits the
 * byte-identical `{type:'or', index, response:{type:'option'}}` the desktop
 * WGT modal POSTs (`@submit` → shell.onTaskSubmit), and the ocean/hazard
 * pick emits `@space-pick` (shell.onTaskSpacePick → the existing headless
 * SelectSpace placement flow). B defers to the amber chip (`@defer`).
 *
 * Control grammar (deliberately minimal — A is the one verb, no X confirm):
 *   D-pad / L-stick = navigate the 2×2 · A / X = apply the focused action
 *   (ocean → go to board placement) · B = minimize (inspect the board).
 */
import {pressMayBeSent} from '@/client/console/transport/pressGate';
import {pressState} from '@/client/console/session/pressState';
import {computed, onBeforeUnmount, PropType, ref, watch} from 'vue';
import GamepadGlyph from '@/client/components/gamepad/GamepadGlyph.vue';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {OrOptionsModel, PlayerInputModel} from '@/common/models/PlayerInputModel';
import {Message} from '@/common/logs/Message';
import {$t, translateMessage, translateText} from '@/client/directives/i18n';
import {GamepadIntent, NavDirection} from '@/client/gamepad/gamepadPollModel';
import {consoleActionOf} from '@/client/console/composables/consoleActionModel';
import type {ConsoleCommand} from '@/client/console/consoleCommandModel';
import {setPanelCommands, clearPanelCommands} from '@/client/console/consolePanelUi';
import {orOptionResponse} from '@/client/console/taskResponses';
import {buildGovSupportCards, firstAvailableIndex, GovCard, GovParam} from '@/client/console/consoleGovernmentSupport';
import {SCALE_FOCUS_PARAMS} from '@/client/console/consoleGovScaleFocus';
import ConsolePromptHead from '@/client/components/console/foundation/ConsolePromptHead.vue';
import {promptSequenceKey} from '@/client/console/promptSequence';
import {promptIdentityKey} from '@/client/console/turnIntents';
import {getGlobalParameterMaximums} from '@/common/boards/GlobalParameterMaximums';

/** Two columns → up/down step by a row, left/right by one card. */
const COLS = 2;

/** Per-parameter focused briefing sentence (i18n keys). */
const DETAIL_KEY: Partial<Record<GovParam, string>> = {
  temperature: 'The world government raises the planet temperature.',
  oxygen: 'The world government raises the atmospheric oxygen.',
  oceans: 'Choose an available ocean space on the board.',
  venus: 'The world government raises the Venus scale.',
};

function textOf(v: string | Message | undefined): string {
  if (v === undefined) {
    return '';
  }
  return typeof v === 'string' ? translateText(v) : translateMessage(v);
}

defineOptions({name: 'ConsoleGovernmentSupport'});
const props = defineProps({
  playerView: {type: Object as PropType<PlayerViewModel>, required: true},
});
const emit = defineEmits(['submit', 'defer', 'space-pick', 'gov-confirm']);

const focusIdx = ref(0);
/** Blocks a duplicate leaf submit between the emit and the next response. */
const submitting = pressState('government-answer', false, 'later');
const options = computed((): ReadonlyArray<PlayerInputModel> => {
  const wf = props.playerView.waitingFor;
  return wf?.type === 'or' ? (wf as OrOptionsModel).options : [];
});
const cards = computed((): Array<GovCard> => {
  const game = props.playerView.game;
  return buildGovSupportCards(options.value, {
    temperature: game.temperature,
    oxygenLevel: game.oxygenLevel,
    oceans: game.oceans,
    venusScaleLevel: game.venusScaleLevel,
    venusInGame: game.gameOptions.expansions.venus === true,
    maxima: getGlobalParameterMaximums(game.gameOptions.boardName),
  });
});
/** The decision's identity in the press's sequence (`promptSequence.ts`). */
const sequenceKey = computed((): string => {
  const wf = props.playerView.waitingFor;
  return wf === undefined ? '' : promptSequenceKey(wf, promptIdentityKey(wf));
});
/** Prompt identity — a change is a genuinely new server ask (reset focus). */
const promptKey = computed((): string => {
  const wf = props.playerView.waitingFor;
  return `${textOf(wf?.title)}|${options.value.length}`;
});
const focusedCard = computed((): GovCard | undefined => {
  return cards.value[focusIdx.value];
});
const focusedDetail = computed((): string => {
  const card = focusedCard.value;
  if (card === undefined) {
    return '';
  }
  if (!card.available) {
    return translateText(card.disabledReason);
  }
  const key = DETAIL_KEY[card.param];
  return key !== undefined ?
    translateText(key) :
    translateText('A planetary initiative will raise one global parameter.');
});
/** The live command contract — published to the shell's ONE bottom
 *  command bar through consolePanelUi (the footCommands watch below). */
const footCommands = computed((): Array<ConsoleCommand> => {
  const card = focusedCard.value;
  const applyLabel = card?.isSpace === true && card.available ? 'Select ocean space' : 'Apply';
  return [
    {control: 'dpad', label: 'Navigate'},
    {control: 'confirm', label: applyLabel, enabled: card?.available === true},
    {control: 'back', label: 'Minimize'},
  ];
});

/** The shell routes every intent here while the panel is active.
 *  Foundation: presses resolve to SEMANTIC actions (no raw button names). */
function handleIntent(intent: GamepadIntent): void {
  if (intent.kind === 'nav') {
    onNav(intent.dir);
    return;
  }
  switch (consoleActionOf(intent)) {
  case 'primary':
  case 'inspect': // X mirrors A (forgiving; no separate confirm step)
    apply();
    return;
  case 'back':
    emit('defer');
    return;
  default:
    return;
  }
}
function onNav(dir: NavDirection): void {
  const n = cards.value.length;
  if (n === 0) {
    return;
  }
  let next = focusIdx.value;
  switch (dir) {
  case 'left': next = focusIdx.value - 1; break;
  case 'right': next = focusIdx.value + 1; break;
  case 'up': next = focusIdx.value - COLS; break;
  case 'down': next = focusIdx.value + COLS; break;
  }
  if (next >= 0 && next < n) {
    focusIdx.value = next;
  }
}
function apply(): void {
  const card = focusedCard.value;
  if (card === undefined || !card.available) {
    return; // a maxed/disabled card is readable, never applied
  }
  if (card.isSpace && card.option !== undefined) {
    // Ocean / hazard: hand off to the board placement flow (the shell
    // mounts the headless SelectSpace + shows the placement banner).
    emit('space-pick', {index: card.optionIndex, spacePrompt: card.option});
    return;
  }
  if (submitting.value) {
    return; // guard rapid A presses — no double submit
  }
  if (!pressMayBeSent()) {
    return; // (another answer is on its way: this press would be refused, so it changes nothing — pressGate.ts)
  }
  submitting.value = true;
  const response = orOptionResponse(card.optionIndex);
  // Scale params (temp/oxygen/venus): hand the shell the CHOREOGRAPHED
  // path — close this modal FIRST, then submit, so the board scale glide
  // + accent play on a clean board before the next modal opens. Other
  // leaf options (Moon rates) submit immediately (no arc scale to accent).
  if (SCALE_FOCUS_PARAMS.has(card.param)) {
    emit('gov-confirm', {response, param: card.param});
  } else {
    emit('submit', response);
  }
}

watch(() => promptKey.value, () => {
  focusIdx.value = firstAvailableIndex(cards.value);
  submitting.value = false;
}, {immediate: true});
/** Every server response re-arms submission (root identity always changes). */
watch(() => props.playerView, () => {
  submitting.value = false;
});
/** Publish the CONTEXTUAL command contract to the shell's ONE bottom
 *  command bar (consolePanelUi) — hints live only there, never in a
 *  panel-local footer (CONSOLE_TV_PREMIUM_PLAN §3.2). */
watch(() => footCommands.value, (cmds: ReadonlyArray<ConsoleCommand>) => {
  setPanelCommands('govSupport', cmds);
}, {immediate: true, deep: true});
onBeforeUnmount(() => {
  clearPanelCommands('govSupport');
});
// What the shell's pad router reaches through the surface registry (`surfaces.at('govSupport')` → `handedTo`): the
// pad's entry — and nothing else.
defineExpose({handleIntent});
</script>
