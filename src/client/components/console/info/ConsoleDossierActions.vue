<template>
  <div ref="root" class="con-dacts" :data-dossier-actions="tiles.length" :data-dacts-cols="fit.columns">
    <div v-if="tiles.length > 0" class="con-dacts__grid" :style="{'--dact-cols': fit.columns, ...(nameLost ? {'--dact-art': LOW_ART} : {})}">
      <div v-for="t in shown" :key="t.name" class="con-dact" :class="'con-dact--' + t.state"
           :data-dossier-action="t.name" :data-action-state="t.state">
        <span v-if="t.political !== undefined" class="con-dact__art con-dact__art--party" :style="{'--parl-accent': accentOf(t.political.party)}" aria-hidden="true">
          <img class="con-dact__emblem" :src="emblemOf(t.political.party)" alt="" />
        </span>
        <span v-else class="con-dact__art" :style="artStyle(t.name)" aria-hidden="true"></span>
        <span class="con-dact__mark" aria-hidden="true">{{ MARK[t.state] }}</span>
        <span class="con-dact__name"><span class="con-dact__nametext">{{ softHyphenate($t(t.political?.title ?? t.name), 9) }}</span></span>
      </div>
      <div v-if="hidden > 0" class="con-dact con-dact--more" data-dossier-action-more>
        <span class="con-dact__morenum">+{{ hidden }}</span>
      </div>
    </div>
    <div v-else class="con-dacts__void" data-dossier-empty="actions">
      <span class="con-dact con-dact--ghost" aria-hidden="true"><span class="con-dact__art"></span></span>
      <span class="con-dacts__voidline">{{ $t('No action cards on the table') }}</span>
    </div>
    <div v-if="counts.length > 0" class="con-dacts__legend" data-dossier-action-legend>
      <span v-for="c in counts" :key="c.state" class="con-dacts__count" :class="'con-dacts__count--' + c.state" :data-action-count="c.state">
        <span class="con-dacts__countmark" aria-hidden="true">{{ MARK[c.state] }}</span>
        <b>{{ c.count }}</b>
        <span>{{ $t(LABEL[c.state]) }}</span>
      </span>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * THE DOSSIER'S ACTIONS PLATE (TR60): the seat's action cards as TILES — the card's own art, its name, and its STATE
 * as a SHAPE, never a colour alone: ▶ on a mint disc = the viewer can take it now (the server's offer); ✕ on an
 * amber disc under a dark scrim = the viewer's own card refused (the server's reason is the zone's, one A away);
 * ✓ on a steel disc over a sunk art = used this generation (public); ○ hollow = another seat's card not yet used
 * (its availability is that seat's verdict — invariant 2, never derived here). The legend under the tiles says the
 * same counts in the same shapes. Read-only: the zone is the ring stop, a tile is not.
 * Empty: the silhouette of a tile and one line — no action cards on this table.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, nextTick, onMounted, PropType, ref, useTemplateRef, watch} from 'vue';
import {useResizeObserver} from '@vueuse/core';
import {dossierActionsFit, DossierActionsLayout} from '@/client/console/dossierActionsFit';
import {$t} from '@/client/directives/i18n';
import {softHyphenate} from '@/client/console/softHyphen';
import {CardName} from '@/common/cards/CardName';
import {DossierActionState, DossierActionTile, dossierActionCounts, dossierPlateTiles} from '@/client/console/infoDossierModel';
import {cardArtUrl, cardArtUrlAtTier, CARD_ART_FALLBACK_URL} from '@/client/cards/cardArt';
import {ReduxParty} from '@/common/parliament/ParliamentTypes';
import {partyAccent, partyEmblemUrl} from '@/client/components/premiumCard/partyEmblems';

/** The state's SHAPE — a symbol that reads in every language and without colour. */
const MARK: Readonly<Record<DossierActionState, string>> = {ready: '▶', blocked: '✕', used: '✓', idle: '○'};
/** The legend's words (i18n keys). */
const LABEL: Readonly<Record<DossierActionState, string>> = {
  ready: 'Available now',
  blocked: 'Not available',
  used: 'Used this generation',
  idle: 'Not used yet',
};

defineOptions({name: 'ConsoleDossierActions'});
const props = defineProps({
  tiles: {type: Array as PropType<ReadonlyArray<DossierActionTile>>, required: true},
  /** At most this many tiles stand on the plate; the rest are counted («+K») — the zone shows them all. */
  max: {type: Number, default: 8},
  /** At most this many columns — fewer where the plate is too narrow for a tile's name (`dossierActionsFit`). */
  columns: {type: Number, default: 4},
});

/*
 * THE PLATE DECIDES ITS GRID (#378 — the Deck's tier of four plates made a tile of 50 px and its name two letters):
 * measured off the plate's own box and one tile's art and name line, solved by `dossierActionsFit`, re-asked on a new
 * box or a new count. Until it is measured — and whenever it cannot be (a plate with no box) — the plate stands as its
 * props say (`columns`, `max`): an answer measured for other props is never kept past them.
 */
const root = useTemplateRef<HTMLElement>('root');
const measured = ref<DossierActionsLayout | undefined>(undefined);
/** A name of these tiles lost its end in the dense grid: they stand in the width a name reads whole at, fewer of them, the rest counted. One way for one list. */
const nameLost = ref(false);
/** …and their picture is this much wider than high, so that the wider tiles stand in as many rows. */
const LOW_ART = 3.1;
const fit = computed((): DossierActionsLayout => measured.value ?? {columns: props.columns, max: props.max});
function wideTileOf(cs: CSSStyleDeclaration, rem: number): number | undefined {
  const stated = parseFloat(cs.getPropertyValue('--dact-wide'));
  return stated > 0 ? stated * rem : undefined;
}
function measurePlate(): void {
  const el = root.value ?? undefined;
  if (el === undefined || el === null || !el.isConnected || el.clientWidth === 0 || typeof window === 'undefined') {
    measured.value = undefined;
    return;
  }
  const grid = el.querySelector<HTMLElement>('.con-dacts__grid');
  const legend = el.querySelector<HTMLElement>('.con-dacts__legend');
  const tile = grid?.querySelector<HTMLElement>('.con-dact:not(.con-dact--more)') ?? null;
  const art = tile?.querySelector<HTMLElement>('.con-dact__art') ?? null;
  const cs = window.getComputedStyle(el);
  const gs = grid === null ? undefined : window.getComputedStyle(grid);
  const rem = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
  const wideTile = wideTileOf(cs, rem);
  const next = dossierActionsFit({
    width: el.clientWidth,
    height: el.clientHeight - (legend === null ? 0 : legend.offsetHeight + (parseFloat(cs.rowGap) || 0)),
    gap: parseFloat(gs?.columnGap ?? '') || 0,
    rowGap: parseFloat(gs?.rowGap ?? '') || 0,
    // (FOUR root rem — a word of a name and its ellipsis. Five took the Deck's three-plate tier to two columns of tall
    // tiles: three of nine stood on the plate and its legend went past its edge — the whole suite's E2E, 2026-12-09.)
    minTile: nameLost.value && wideTile !== undefined ? wideTile : 4 * rem,
    // (The couch's own: the width, in root rem, a name reads whole at — stated by its stylesheet.)
    wideTile,
    artRatio: nameLost.value ? 1 / LOW_ART : art !== null && art.offsetWidth > 0 ? art.offsetHeight / art.offsetWidth : 9 / 16,
    nameH: tile !== null && art !== null ? Math.max(0, tile.offsetHeight - art.offsetHeight) : 1.4 * rem,
  }, props.tiles.length, props.columns, props.max);
  if (measured.value === undefined || next.columns !== measured.value.columns || next.max !== measured.value.max) {
    measured.value = next;
    void nextTick(() => readNames(wideTile));
    return;
  }
  readNames(wideTile);
}
/** «Гражданские истреби-…»: a word longer than the dense tile takes a fourth line, which has no room there. */
function readNames(wideTile: number | undefined): void {
  if (nameLost.value || wideTile === undefined) {
    return;
  }
  const names = Array.from(root.value?.querySelectorAll<HTMLElement>('.con-dact__nametext') ?? []);
  if (names.some((name) => name.scrollHeight - name.clientHeight > 2)) {
    nameLost.value = true;
    measurePlate();
  }
}
onMounted(() => {
  measurePlate();
  watch(() => `${props.tiles.map((tile) => tile.name).join('|')}|${props.columns}|${props.max}`, () => {
    if (!nameLost.value) {
      measurePlate();
      return;
    }
    // (Another list asks anew — and is measured once its pictures stand at their own height again: read off the low ones, two rows were promised a plate that
    //  holds one, and the legend under them stood past its edge.)
    nameLost.value = false;
    void nextTick(measurePlate);
  }, {flush: 'post'});
});
useResizeObserver(root, () => {
  measurePlate();
});

const shown = computed((): ReadonlyArray<DossierActionTile> => {
  return dossierPlateTiles(props.tiles, fit.value.max);
});
const hidden = computed((): number => {
  return props.tiles.length - shown.value.length;
});
const counts = computed((): ReadonlyArray<{state: DossierActionState, count: number}> => {
  return dossierActionCounts(props.tiles);
});
function emblemOf(party: ReduxParty): string {
  return partyEmblemUrl(party);
}
function accentOf(party: ReduxParty): string {
  return partyAccent(party);
}
function artStyle(name: string): Record<string, string> {
  const url = cardArtUrl(name as CardName);
  return {backgroundImage: `url(${url === undefined ? CARD_ART_FALLBACK_URL : cardArtUrlAtTier(url, 'thumb')})`};
}
</script>
