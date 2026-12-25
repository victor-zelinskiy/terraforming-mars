<template>
  <button
    type="button"
    class="cm-lcard cm-game"
    :class="rootClasses"
    :data-lobby-card="view.kind"
    :data-lobby-key="view.key"
    :data-lobby-tone="view.state.tone"
    :style="{'--map-accent': accent}"
    @click="$emit('activate')"
    @mousemove="$emit('hover')"
  >
    <!-- THE BOARD — the same miniature the campaign's mission cards draw (PremiumMapFingerprint, SVG of the real
         layout): a game is recognised by its board before its name is read. -->
    <span class="cm-lcard__map" aria-hidden="true">
      <PremiumMapFingerprint :map-id="view.board" variant="card" :accent="accent" :reveal="reveal" :reveal-delay-ms="revealDelayMs" />
    </span>

    <span ref="body" class="cm-lcard__body">
      <span v-if="kickerText !== ''" class="cm-lcard__kicker" :class="{'cm-game__campaign': view.kind === 'game'}">{{ kickerText }}</span>
      <span class="cm-lcard__name cm-game__name">{{ view.name }}</span>

      <span class="cm-lcard__chips">
        <span class="cm-lcard__state" :class="'cm-lcard__state--' + view.state.tone" data-lobby-state>
          <span class="cm-lcard__state-mark" aria-hidden="true"></span>{{ stateText }}
        </span>
        <span v-if="view.isNew" class="cm-lcard__new cm-game__new">{{ $t('New') }}</span>
        <span v-if="view.hostLabel !== undefined" class="cm-lcard__host cm-game__lanhost">{{ view.hostLabel }}</span>
      </span>
      <span v-if="view.note !== undefined" class="cm-lcard__note">{{ textOf(view.note) }}</span>

      <!-- THE ROUTE (a campaign): one node per mission, the current one lit — the map's own grammar, in small. -->
      <span v-if="view.progress !== undefined" class="cm-lcard__route cm-camp__rail" aria-hidden="true">
        <span v-for="(m, k) in view.progress" :key="k" class="cm-lcard__node cm-camp__seg" :class="['cm-lcard__node--' + m, 'cm-camp__seg--' + m]">
          <span class="cm-lcard__node-num">{{ k + 1 }}</span>
        </span>
      </span>

      <span class="cm-lcard__meta">
        <template v-if="view.generation !== undefined">
          <span class="cm-lcard__gen">{{ $t('Generation') }} {{ view.generation }}</span>
        </template>
        <!-- (The dot goes WITH the map's name: one between them stayed at the end of a line the name had left.) -->
        <span class="cm-lcard__board" :class="{'cm-lcard__board--after': view.generation !== undefined}">{{ boardLabel }}</span>
        <!-- (A line of its own: beside the map's name it fell to the next one and left its dot hanging at the end.) -->
        <span v-if="view.titlePoints !== undefined" class="cm-lcard__tp">{{ titlePointsText }}</span>
      </span>

      <span class="cm-lcard__crew cm-game__crew">
        <span
          v-for="p in view.crew"
          :key="p.color + p.name"
          class="cm-lcard__member cm-game__player"
          :class="{'cm-game__player--you': p.isYou, 'cm-game__player--active': p.isActive}"
        >
          <span v-if="p.isActive" class="cm-game__pturn" aria-hidden="true"></span>
          <span class="cm-lcard__cube cm-game__pcube" :class="'player_bg_color_' + p.color" aria-hidden="true"></span>
          <span class="cm-lcard__pname cm-game__pname">{{ p.name }}</span>
          <span v-if="p.champion" class="cm-lcard__crown" aria-hidden="true">♛</span>
          <span v-if="p.isYou" class="cm-lcard__you cm-game__ptag">{{ $t('You') }}</span>
        </span>
      </span>

      <span class="cm-lcard__foot">
        <!-- The age leads: the list is sorted by it, so it is what explains the order. -->
        <span class="cm-lcard__age cm-game__age">{{ age }}</span>
        <span v-if="expansions.length > 0" class="cm-lcard__exp cm-game__exp">
          <!-- No native title tooltip (banned): the pad has no hover, alt carries a11y. -->
          <img v-for="e in expansions.slice(0, 9)" :key="e.id" :src="e.url" :alt="$t(e.label)" draggable="false" />
          <span v-if="expansions.length > 9" class="cm-lcard__exp-more cm-game__exp-more">+{{ expansions.length - 9 }}</span>
        </span>
      </span>
    </span>
  </button>
</template>

<script setup vapor lang="ts">
/**
 * ONE CARD of the pregame showcase (TR68 «ПРЕДИГРОВОЕ — ЭТО ВИТРИНА»): a game or a campaign shown as an OBJECT —
 * its board miniature, its name in the hero voice (never cut while the card has room), one state chip by form and
 * colour, the generation, the crew with whose turn it is, the expansions and its age. The view is the pure
 * `lobbyCardModel`; the host owns the cursor and every verb (the card renders zero controller hints). The legacy
 * `.cm-game__*` hooks ride the same nodes, so the lobby's e2e contracts read the card as they read the row.
 */
import {computed, onMounted, PropType, useTemplateRef, watch} from 'vue';
import {useResizeObserver} from '@vueuse/core';
import PremiumMapFingerprint from '@/client/components/create/premium/PremiumMapFingerprint.vue';
import {LobbyCardView, LobbyText} from '@/client/console/menu/lobbyCardModel';
import {mapLabelKey, mapMeta} from '@/client/components/create/premium/createGameMeta';
import {expansionIconUrl, expansionLabel} from '@/client/components/mainMenu/expansionMeta';
import {Expansion} from '@/common/cards/GameModule';
import {$t, translateTextWithParams} from '@/client/directives/i18n';

defineOptions({name: 'ConsoleLobbyCard'});
const props = defineProps({
  view: {type: Object as PropType<LobbyCardView>, required: true},
  cursor: {type: Boolean, default: false},
  /** The age label — the screen's ONE clock (`lobbyState.nowMs`), never a per-card timer. */
  age: {type: String, default: ''},
  reveal: {type: Boolean, default: false},
  revealDelayMs: {type: Number, default: 0},
});
defineEmits(['activate', 'hover']);

const rootClasses = computed((): Record<string, boolean> => {
  return {
    'cm-lcard--cursor': props.cursor,
    'cm-game--cursor': props.cursor,
    'cm-lcard--campaign': props.view.kind === 'campaign',
    'cm-camp': props.view.kind === 'campaign',
    'cm-camp--archived': props.view.kind === 'campaign' && props.view.archived,
    'cm-lcard--archived': props.view.archived,
    'cm-lcard--refused': !props.view.enterable,
    'cm-game--disabled': !props.view.enterable,
    'cm-game--lan': props.view.hostLabel !== undefined,
  };
});
const accent = computed((): string => {
  return mapMeta(props.view.board).accent;
});
const boardLabel = computed((): string => {
  return $t(mapLabelKey(props.view.board));
});
const kickerText = computed((): string => {
  return props.view.kicker === undefined ? '' : props.view.kicker.map((part) => textOf(part)).join(' · ');
});
const stateText = computed((): string => {
  return textOf(props.view.state);
});
const titlePointsText = computed((): string => {
  return translateTextWithParams('Title Points: ${0}', [String(props.view.titlePoints ?? 0)]);
});
const expansions = computed((): ReadonlyArray<{id: Expansion, url: string, label: string}> => {
  return props.view.expansions.map((e) => ({id: e, url: expansionIconUrl(e), label: expansionLabel(e)}));
});
function textOf(text: LobbyText): string {
  return text.params !== undefined && text.params.length > 0 ? translateTextWithParams(text.key, [...text.params]) : $t(text.key);
}

/*
 * THE CARD'S COLUMN GIVES WAY BY WHOLE ROWS, BY MEASURE (the screen census on the couch's 4K, 2026-12-08 — «Мои
 * кампании»: under a name of two lines and a state of two lines the crew's pills stood CUT IN HALF).
 *
 * The card's height is the grid's (two rows fill the stage — `showcaseGrid`), so the column cannot grow; and its one
 * row that may shrink — the crew — shrank by whatever the others overran, 27 px of its 55. A row of pills cut at the
 * waist is neither shown nor hidden. So the column is measured, and it concedes in an order, each rung a whole thing:
 *   0  as composed;
 *   1  the AIR between its rows goes first — the cheapest room of the card, invisible when taken;
 *   2  the crew leaves WHOLE (the state chip still says whose turn it is; the map, the name and the route stay).
 * One element, one attribute (`data-fit`), the sheet below it — the same ladder the detail panel stands on.
 */
const LCARD_FIT_MAX = 2;
const body = useTemplateRef<HTMLElement>('body');
function fitBody(): void {
  const column = body.value ?? undefined;
  if (column === undefined) {
    return;
  }
  // The crew is the one row that can be squeezed: «it does not fit» is a crew shorter than its own content — or,
  // once it is gone, a column longer than its box.
  const short = (): boolean => {
    const crew = column.querySelector<HTMLElement>('.cm-lcard__crew');
    const shown = crew !== null && typeof window !== 'undefined' && window.getComputedStyle(crew).display !== 'none';
    return column.scrollHeight > column.clientHeight + 1 || (shown && crew.scrollHeight > crew.clientHeight + 1);
  };
  let level = 0;
  column.setAttribute('data-fit', '0');
  while (level < LCARD_FIT_MAX && short()) {
    level += 1;
    column.setAttribute('data-fit', String(level));
  }
}
watch(() => [props.view, props.age], (): void => {
  fitBody();
}, {flush: 'post'});
onMounted(() => {
  fitBody();
});
// (A rung changes what the column HOLDS, never its box — the observer has nothing new to tell after it.)
useResizeObserver(body, () => {
  fitBody();
});
</script>
