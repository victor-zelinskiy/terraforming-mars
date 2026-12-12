<template>
  <div ref="root" class="con-vchoice"
       :class="['con-vchoice--' + layout, {'con-vchoice--decided': decided}]"
       role="radiogroup"
       :aria-label="label">
    <!-- THE VARIANT CHOICE — the ONE grammar of «choose one of these» (TR51, `variantChoiceModel.ts`; reworked as
         OUTCOME TILES 2026-10-14). A tile answers one question — «what do I get if I choose this» — in one glance:
         its HERO is the card's own printed graphic of THAT outcome (face node references), bare on the tile's glass
         (never a plate inside a tile inside a group: one frame), at the scene's scale; under it the live reading
         (the host's chips) a step quieter; words only where the print cannot speak. Three facts, three paints, never
         one ring for two of them: the CURSOR (a cold lift + cyan ring), the CHOICE (the SEAL in the corner + a mint
         kant — it stays while the cursor walks away; the unchosen options RECEDE, never hide) and the RULES (a faded
         print and the reason INSIDE the tile — opacity and colour only, never a `filter`: the console strips it).
         The seal's slot is absolute (zero layout) — choosing re-flows nothing. «ИЛИ» is a medallion on the seam,
         the printed OR-connector of the card's own face.
         THE PALETTE (TR54, 2026-10-16) — N options of ONE kind («which of the six standard resources»): one row of equal
         tiles, each led by its resource's own sprite (the HERO) and the number it moves; no medallions — the group's
         kicker, with the printed «?» at its start, carries the exclusion. -->
    <div v-if="layout === 'palette' && kicker !== ''" class="con-vchoice__kicker" data-vchoice-kicker>
      <img v-if="emblem === 'wild'" class="con-vchoice__emblem" :src="wildUrl" alt="" aria-hidden="true" data-vchoice-emblem="wild">
      <span class="con-vchoice__kicker-text">{{ kicker }}</span>
    </div>
    <template v-for="(opt, i) in options" :key="opt.key">
      <div v-if="exclusive && layout !== 'palette' && i > 0" class="con-vchoice__or" aria-hidden="true">
        <span class="con-vchoice__or-medal">{{ $t('or') }}</span>
      </div>
      <div class="con-vchoice__opt"
           :class="optionClasses(opt)"
           role="radio"
           :aria-checked="opt.state.selected"
           :aria-disabled="opt.state.off"
           :data-vchoice-key="opt.key"
           :data-vchoice-index="i"
           v-bind="opt.attrs ?? {}"
           @click="$emit('pick', i)">
        <!-- The seal's ✓ is painted (`::after`), never text: an option's words are its own, a probe reading them reads no mark. -->
        <span class="con-vchoice__seal" :class="{'con-vchoice__seal--on': opt.state.selected}" aria-hidden="true"></span>
        <!-- THE PALETTE's HERO: the resource's own sprite at the scene's scale (a production on its bronze plate), then
             the number — the tile's loudest text. -->
        <div v-if="opt.hero !== undefined" class="con-vchoice__hero" data-vchoice-hero
             :data-vchoice-hero-icon="opt.hero.icon" :data-vchoice-hero-kind="opt.hero.kind">
          <span class="con-vchoice__heroplate" :class="{'con-vchoice__heroplate--prod': opt.hero.kind === 'production'}">
            <i class="con-vchoice__heroicon" :class="heroIconClass(opt.hero.icon)" aria-hidden="true"></i>
          </span>
          <span v-if="opt.hero.amount !== undefined" class="con-vchoice__figure" :class="'con-vchoice__figure--' + figureTone(opt.hero)" data-vchoice-figure>{{ figure(opt.hero) }}</span>
        </div>
        <div v-else-if="opt.printed !== undefined && opt.printed.length > 0" class="con-vchoice__print" data-vchoice-print>
          <!-- The face's own px-authored nodes at the face's own scale, zoomed as ONE object (the asterisk's spark, a
               digit, a production plate's rivets keep their proportions — rem would size only the icons). -->
          <span class="con-vchoice__ink">
            <PremiumMechNode v-for="(node, n) in opt.printed" :key="n" :node="node" />
          </span>
        </div>
        <!-- «КУДА ЛЯЖЕТ» (TR56, П1): the option's ADDRESSES — the holders the server offers for ITS «put N on ANY card»,
             their faces fanned (up to three) beside their count, or the one holder's name. The decision between kinds is a
             decision between these sets, so the tile shows them before the step that asks. Zero layout on a choice: the
             fan is a fixed box, choosing repaints the tile and moves nothing. -->
        <div v-if="opt.destinations !== undefined" class="con-vchoice__dest" data-vchoice-dest
             :data-vchoice-dest-count="opt.destinations.count">
          <span class="con-vchoice__dest-fan" :data-fan="faces(opt).length">
            <span v-for="(card, k) in faces(opt)" :key="card.name" class="con-vchoice__dest-face"
                  :style="{'--k': String(k)}" :data-vchoice-dest-card="card.name">
              <ConsoleCardFaceLite :name="card.name" :card="card" lightweight />
            </span>
          </span>
          <span class="con-vchoice__dest-label" data-vchoice-dest-label>{{ destinationLabel(opt) }}</span>
        </div>
        <!-- The words and the reading — one column beside (a row) or under (a tile) the print. -->
        <div v-if="hasText(opt)" class="con-vchoice__text">
          <div v-if="opt.title !== '' || opt.color !== undefined || opt.door" class="con-vchoice__head">
            <span v-if="opt.color !== undefined" class="con-vchoice__dot" :class="'player_bg_color_' + opt.color" aria-hidden="true"></span>
            <span v-if="opt.title !== ''" class="con-vchoice__title">{{ opt.title }}</span>
            <span v-if="opt.door" class="con-vchoice__door" aria-hidden="true">›</span>
          </div>
          <div v-if="$slots.body !== undefined" class="con-vchoice__body">
            <slot name="body" :option="opt" :index="i" />
          </div>
          <div v-if="opt.state.off && opt.reason !== undefined && opt.reason !== ''" class="con-vchoice__reason">
            <span class="con-vchoice__reason-mark" aria-hidden="true">✕</span>{{ reasonText(opt.reason ?? '') }}
          </div>
          <!-- LIVE and changing nothing right now: a calm fact on the same plate shape, never a refusal. -->
          <div v-else-if="quiet(opt)" class="con-vchoice__reason con-vchoice__reason--quiet" data-vchoice-quiet>
            <span class="con-vchoice__reason-mark" aria-hidden="true">○</span>{{ reasonText(opt.quiet ?? '') }}
          </div>
          <!-- DONE in an earlier step of this very choice: a fact, neither an offer nor a refusal. -->
          <div v-else-if="opt.done !== undefined" class="con-vchoice__reason con-vchoice__reason--done" data-vchoice-done>
            <span class="con-vchoice__reason-mark" aria-hidden="true">✓</span>{{ reasonText(opt.done) }}
          </div>
        </div>
      </div>
    </template>
    <!-- THE RESULT EVERY OPTION BUYS (TR58 — «3 [plant] OR 5 [heat] → 3 [floater]*»: the card's «OR» stands on the PRICE
         side, so the options are the prices and the good is ONE). Printed ONCE after the last option, the card's own
         result nodes behind the arrow, its addresses once (the law of TR56: the variants share their holders, so no
         tile repeats them). Not an option: no cursor stop, no seal. -->
    <template v-if="shared !== undefined">
      <div class="con-vchoice__arrow" aria-hidden="true"><span class="con-vchoice__arrow-mark">→</span></div>
      <div class="con-vchoice__shared" data-vchoice-shared>
        <div class="con-vchoice__print" data-vchoice-print>
          <span class="con-vchoice__ink">
            <PremiumMechNode v-for="(node, n) in shared.printed" :key="n" :node="node" />
          </span>
        </div>
        <div v-if="shared.destinations !== undefined" class="con-vchoice__dest" data-vchoice-dest
             :data-vchoice-dest-count="shared.destinations.count">
          <span class="con-vchoice__dest-fan" :data-fan="sharedFaces.length">
            <span v-for="(card, k) in sharedFaces" :key="card.name" class="con-vchoice__dest-face"
                  :style="{'--k': String(k)}" :data-vchoice-dest-card="card.name">
              <ConsoleCardFaceLite :name="card.name" :card="card" lightweight />
            </span>
          </span>
          <span class="con-vchoice__dest-label" data-vchoice-dest-label>{{ destinationsLabel(shared.destinations) }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup vapor lang="ts">
import {computed, onMounted, PropType, useSlots, useTemplateRef, watch} from 'vue';
import {useResizeObserver} from '@vueuse/core';
import PremiumMechNode from '@/client/components/premiumCard/PremiumMechNode.vue';
import ConsoleCardFaceLite from '@/client/components/console/cardDeal/ConsoleCardFaceLite.vue';
import {
  groupDecided, heroFigure, variantOptionClasses, variantQuiet, VariantChoiceOption, VariantDestinations, VariantHero, VariantSharedResult,
  VARIANT_DESTINATION_FACES,
} from '@/client/console/variantChoiceModel';
import {CardModel} from '@/common/models/CardModel';
import {CardName} from '@/common/cards/CardName';
import {$t, translateCardName, translateTextWithParams} from '@/client/directives/i18n';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {wildIconUrl} from '@/client/components/premiumCard/premiumCardIcons';

defineOptions({name: 'ConsoleVariantChoice'});
const props = defineProps({
  options: {type: Array as PropType<ReadonlyArray<VariantChoiceOption>>, required: true},
  /**
   * `compare` — tiles side by side (a column when the cluster is narrow; the host measures the axis off
   * `.con-vchoice__opt` and walks ←→ in a row); `column` — the same tiles always stacked, each a row with the print
   * leading (a host whose cursor walks rows with ↑↓); `list` — one row per option (a pick list); `palette` — N
   * equal tiles of ONE kind in one row, each led by its hero (`VariantChoiceOption.hero`), no medallions (TR54).
   */
  layout: {type: String as PropType<'compare' | 'column' | 'list' | 'palette'>, default: 'compare'},
  /** The palette's own line above its tiles (already translated) — what is asked; empty = none. */
  kicker: {type: String, default: ''},
  /** The printed glyph at the kicker's start — `wild`: the face's «?» (`wild.png`), «any one standard resource». */
  emblem: {type: String as PropType<'wild' | 'none'>, default: 'none'},
  /** Mutually exclusive results — the «ИЛИ» medallion between the options. */
  exclusive: {type: Boolean, default: true},
  /** The radiogroup's accessible name (already translated). */
  label: {type: String, default: ''},
  /** The ONE result every option buys (TR58 — the options are prices), printed once after them with its addresses. */
  shared: {type: Object as PropType<VariantSharedResult | undefined>, default: undefined},
});
defineEmits(['pick']);
const slots = useSlots();

const decided = computed((): boolean => {
  return groupDecided(props.options);
});
const wildUrl = computed((): string => {
  return wildIconUrl();
});
const sharedFaces = computed((): ReadonlyArray<CardModel> => {
  return (props.shared?.destinations?.cards ?? []).slice(0, VARIANT_DESTINATION_FACES);
});
function optionClasses(opt: VariantChoiceOption): Record<string, boolean> {
  return {...variantOptionClasses(opt.state, decided.value), 'con-vchoice__opt--quiet': variantQuiet(opt)};
}
function quiet(opt: VariantChoiceOption): boolean {
  return variantQuiet(opt);
}
/*
 * IN A PALETTE A REASON WRAPS BY ITS WORDS. The translation keeps a number with its word by a no-break space
 * («производство 0», «производство −1 → 0») — right in a line of prose, and in a tile a sixth of the couch's row wide it
 * made «производство −1» one unbreakable run: the palette's floor took its width (342 px of a 310 px share) and folded
 * TR54's row of six into two (the probe on the stand's build, 2026-12-09). In a palette the reason may break there;
 * elsewhere it reads as written.
 */
function reasonText(text: string): string {
  return props.layout === 'palette' ? text.replace(/\u00a0/g, ' ') : text;
}
function heroIconClass(icon: string): string {
  return iconClassFor(icon);
}
function figure(hero: VariantHero): string {
  return heroFigure(hero);
}
function figureTone(hero: VariantHero): string {
  return hero.amount === 0 ? 'zero' : hero.direction;
}
/** The holder faces a tile fans out — the server's first ones, capped (the count says the rest). */
function faces(opt: VariantChoiceOption): ReadonlyArray<CardModel> {
  return (opt.destinations?.cards ?? []).slice(0, VARIANT_DESTINATION_FACES);
}
/** One holder names itself; several are a count «N карты на выбор». */
function destinationLabel(opt: VariantChoiceOption): string {
  return destinationsLabel(opt.destinations);
}
function destinationsLabel(d: VariantDestinations | undefined): string {
  if (d === undefined) {
    return '';
  }
  return d.count === 1 ? translateCardName(d.cards[0].name as CardName) :
    translateTextWithParams('${0} card(s) to choose from', [String(d.count)]);
}
/** Anything beside the print — words, the host's body, a refusal. */
function hasText(opt: VariantChoiceOption): boolean {
  return opt.title !== '' || opt.color !== undefined || opt.door === true || slots.body !== undefined ||
    (opt.state.off && opt.reason !== undefined && opt.reason !== '') || variantQuiet(opt) || opt.done !== undefined;
}
// Its root: the host reads the group's AXIS off the rendered tiles (components/rootEl.ts).
const root = useTemplateRef<HTMLElement>('root');

/*
 * A PALETTE'S TILES ARE NO NARROWER THAN THEIR WIDEST READING (the screen census at 4K, 2026-12-08 — «Выберите
 * стандартный ресурс» with 277 M€ in the pool: the tile's reading «277 → 278» stood as «'77 → 27(», both numbers cut
 * by the chip's own box).
 *
 * The tiles share one row as equals (`flex: 1 1 0` between a floor and a cap), and a reading «shrinks with its tile,
 * never past it» — which is right for a word and wrong for the `current → resulting` a choice is made on: a number has
 * no part that may go. A sheet cannot size six equal tiles to the widest content of one of them and still fold them
 * 3 + 3; so the group MEASURES: the widest reading of any tile (its members' own layout boxes — a clipped chip's
 * scroll width forgets the half that overflows to the left of a centred line) plus the tile's own padding is the floor
 * of EVERY tile (`--vchoice-need`). Equal tiles still, a fold still, and a number whole.
 */
function fitPalette(): void {
  const group = root.value ?? undefined;
  if (group === undefined || typeof window === 'undefined') {
    return;
  }
  let need = 0;
  if (props.layout === 'palette') {
    // THE READING'S OWN MEMBERS, AS LAID OUT. Only the members a reading DRAWS in its line: the chip's own icon is
    // `display: none` in a palette (the tile draws the big one), and a box of zeros made «left» the screen's edge — the
    // couch's 4K asked a floor of 2935 px for «277 → 278» (the stand's probe, 2026-12-09). An out-of-flow member is no
    // part of the line either. Layout pixels (offsets — no unfolding transform ever shrinks them), the members' own,
    // brought into the tile's space by the ratio of their zoom to the tile's.
    const zoomOf = (el: Element): number => (el as Element & {currentCSSZoom?: number}).currentCSSZoom ?? 1;
    for (const tile of Array.from(group.querySelectorAll<HTMLElement>('.con-vchoice__opt'))) {
      const cs = window.getComputedStyle(tile);
      const pad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const tileZoom = zoomOf(tile) || 1;
      for (const reading of Array.from(tile.querySelectorAll<HTMLElement>('.con-vchoice__body > *'))) {
        let lo = Infinity;
        let hi = -Infinity;
        for (const member of Array.from(reading.children) as Array<HTMLElement>) {
          const ms = window.getComputedStyle(member);
          if (ms.display === 'none' || ms.position === 'absolute' || ms.position === 'fixed') {
            continue;
          }
          lo = Math.min(lo, member.offsetLeft);
          hi = Math.max(hi, member.offsetLeft + member.offsetWidth);
        }
        if (!(hi > lo)) {
          continue;
        }
        const rs = window.getComputedStyle(reading);
        const own = (parseFloat(rs.paddingLeft) || 0) + (parseFloat(rs.paddingRight) || 0);
        need = Math.max(need, (hi - lo + own) * (zoomOf(reading) / tileZoom) + pad);
      }
      // …AND A REFUSED TILE'S REASON KEEPS ITS LONGEST WORD («Невозможно уменьшить производство» wraps by its words, and
      // on the couch's 4K «Невозможно» stood 10 px past its plate — the census, Utopia Invest). The plate's MIN-CONTENT
      // width is that word with the plate's padding — a width of the words, never of the tile, so the floor never reads
      // its own answer.
      for (const reason of Array.from(tile.querySelectorAll<HTMLElement>('.con-vchoice__reason'))) {
        const was = reason.style.width;
        reason.style.width = 'min-content';
        const word = reason.offsetWidth;
        reason.style.width = was;
        if (word > 0) {
          need = Math.max(need, word * (zoomOf(reason) / tileZoom) + pad);
        }
      }
    }
  }
  if (need > 0) {
    group.style.setProperty('--vchoice-need', `${Math.ceil(need) + 1}px`);
  } else {
    group.style.removeProperty('--vchoice-need');
  }
  foldPalette(group, need > 0 ? Math.ceil(need) + 1 : 0);
}

/*
 * THE FOLD KEEPS ITS TILES EQUALS. Six tiles that do not stand in one line wrap, and a wrapping flex line lets its last
 * tiles grow: on the couch's 4K, once the floor held «277 → 278» whole, the row stood 318 · 318 · 318 · 318 · 440 · 440
 * (the floor's own stand, 2026-12-09). Where the floor folds the row, the group decides the fold: as many lines as it
 * takes, the tiles spread evenly over them (six in two lines are 3 + 3, never 4 + 2), and ONE width for every tile
 * (`--vchoice-tile`, `data-vchoice-fold`) — wide enough that one more never joins a line, never past the line's share.
 * The width a line has is the group's own (it never depends on the tiles), so the answer is a fixed point.
 */
function foldPalette(group: HTMLElement, need: number): void {
  const tiles = Array.from(group.querySelectorAll<HTMLElement>('.con-vchoice__opt'));
  const zoomOf = (el: Element): number => (el as Element & {currentCSSZoom?: number}).currentCSSZoom ?? 1;
  const gs = window.getComputedStyle(group);
  const scale = tiles.length > 0 ? zoomOf(group) / (zoomOf(tiles[0]) || 1) : 1;
  const inner = (group.clientWidth - (parseFloat(gs.paddingLeft) || 0) - (parseFloat(gs.paddingRight) || 0)) * scale;
  const gap = (parseFloat(gs.columnGap) || 0) * scale;
  const n = tiles.length;
  const perLine = need > 0 && inner > 0 ? Math.max(1, Math.floor((inner + gap) / (need + gap))) : n;
  if (props.layout !== 'palette' || need <= 0 || n < 2 || perLine >= n) {
    group.style.removeProperty('--vchoice-tile');
    group.removeAttribute('data-vchoice-fold');
    return;
  }
  const lines = Math.ceil(n / perLine);
  const per = Math.ceil(n / lines);
  const share = (inner - (per - 1) * gap) / per;
  const roomForOneMore = (inner - per * gap) / (per + 1);
  const cap = parseFloat(window.getComputedStyle(tiles[0]).maxWidth);
  const comfortable = Number.isFinite(cap) ? Math.min(cap, share) : share;
  const width = Math.min(Math.floor(share), Math.max(need, Math.floor(roomForOneMore) + 1, Math.floor(comfortable)));
  group.style.setProperty('--vchoice-tile', `${width}px`);
  group.setAttribute('data-vchoice-fold', String(per));
}
watch(() => [props.options, props.layout], (): void => {
  fitPalette();
}, {flush: 'post'});
onMounted(() => {
  fitPalette();
});
// (The floor it writes sizes the tiles, never a reading's own members: a second pass measures the same need.)
useResizeObserver(root, () => {
  fitPalette();
});
defineExpose({rootEl: root});
</script>
