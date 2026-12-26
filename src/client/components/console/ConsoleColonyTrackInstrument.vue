<template>
  <section class="con-colfocus__trackzone"
           :style="{'--stop-col': resetPosition, '--ghost-col': resetPositionAfterBuild}">
    <header v-if="head" class="con-colfocus__zonehead" data-unfold-late>
      <span class="con-colfocus__sec-title">{{ $t('Trade track') }}</span>
      <span v-if="offsetSteps > 0" class="con-colfocus__tracknote-adv" data-colony-track-offset>
        {{ $t(offsetCaption) }} <b>+{{ offsetSteps }}</b>
      </span>
    </header>

    <div class="con-colfocus__xtrack" data-colony-focus-track>
      <div v-for="cell in cells" :key="cell.index"
           class="con-colfocus__xcell"
           :class="{
             'con-colfocus__xcell--marker': cell.marker,
             'con-colfocus__xcell--effective': cell.effective,
             'con-colfocus__xcell--passed': cell.passed,
             'con-colfocus__xcell--protected': cell.index < resetPosition,
             'con-colfocus__xcell--latching': cell.index === latchCell,
             'con-colfocus__xcell--willprotect': buildPreview && cell.index === resetPosition,
             'con-colfocus__xcell--settled': cell.index === settledCell,
             'con-colfocus__xcell--answer': cell.index === touchedCell && touchedCell > markerPosition,
           }">
        <span class="con-colfocus__xcell-num">{{ cell.index + 1 }}</span>
        <!-- THE FIXED PART OF A COMPOSITE INCOME (the Redux Venus: «[Venus] +
             the bonus under the marker») stands in EVERY cell, above the
             bonus — the step IS the tile's main income, and a track that
             printed only the per-position bonus read as if the levy cell paid
             nothing but a fee. -->
        <span v-if="fixedBenefit !== undefined" class="con-colfocus__xcell-fixed" data-colony-track-fixed>
          <span class="con-colfocus__xcell-fixed-glyph">
            <BenefitGlyph :benefit="fixedBenefit" :idx="0" :cardResources="cardResourceKinds" />
          </span>
          <!-- (Nothing is ADDED where the position takes or holds nothing: «+» over «−4» read as «+ −4». Its room stays — the marks stand in one line.) -->
          <span class="con-colfocus__xcell-plus" :style="{visibility: cell.levy || cell.quantity === 0 ? 'hidden' : undefined}" aria-hidden="true">+</span>
        </span>
        <!-- THE CARD LAUNCH CELL: a card payout physically separates from
             the CARD BACK printed on the REWARD cell — the exact glyph whose
             number the player just read — never from «somewhere in the
             planet's area». Post-commit (when the covers actually measure)
             the EFFECTIVE flag has already collapsed with the spent offer,
             and the frozen MARKER cell (presentedColonyModel holds the
             pre-reset position) IS the cell the reward was paid at — so both
             flags anchor. -->
        <span class="con-colfocus__xcell-body"
              :data-colony-card-cell="(cell.effective || cell.marker) ? colony.name : undefined">
          <span class="con-colfocus__xcell-glyph" :class="{'con-colfocus__xcell-glyph--multi': multiKindCell(cell.index)}">
            <BenefitGlyph :benefit="tradeBenefitAt(cell.index)" :idx="cell.index" :cardResources="cardResourceKinds" compact />
          </span>
          <!-- A LEVY prints its SIGN — «−4», never a bare 4 in the gain's own
               register (the sign lives on the glyph's badge, which this box
               hides, so the cell states it itself). -->
          <b v-if="cell.quantity > 0" class="con-colfocus__xcell-qty" :class="{'con-colfocus__xcell-qty--levy': cell.levy}">{{ cell.levy ? '−' : '' }}{{ cell.quantity }}</b>
          <!-- ONE mark for one nothing: a printed EMPTY position is a levy of zero,
               and `BenefitGlyph` already draws its quiet dash in the glyph's own box
               (an icon with no number would read as a gain). A second dash under it
               made the empty 2nd Venus cell say «nothing» twice. -->
          <span v-else-if="!cell.levy" class="con-colfocus__xcell-void">—</span>
        </span>
        <!-- THE MARKER RAIL SEAT — the glide's landing geometry. -->
        <span class="con-colfocus__xcell-rail" aria-hidden="true">
          <span class="con-colfocus__xcell-seat"
                :data-colony-track-cell="colony.name + '#' + cell.index"></span>
          <!-- The GUARD: this position is held by a colony below. -->
          <span class="con-colfocus__xcell-guard"></span>
        </span>
      </div>

      <!-- THE STOP — the mechanical end of the return travel. It rides
           `--stop-col`, so building a colony SLIDES it one cell right
           (transform only) instead of re-rendering a new marker. WORDLESS on
           purpose: the bracket + the anchor under a real cell ARE the reading. -->
      <span class="con-colfocus__stop" aria-hidden="true"></span>
      <span v-if="buildPreview && resetPositionAfterBuild !== resetPosition"
            class="con-colfocus__stop con-colfocus__stop--ghost" aria-hidden="true"></span>
    </div>

    <!-- THE BERTHS — the physical foundation of the positions a colony
         holds, read from the ONE berths model (`colonyBerths.ts`): the three
         a tile prints, plus a berth for every cube that stands (or is
         projected by a build door) beyond them. Nothing stands under the
         cells no cube protects, and the empty span says so. -->
    <div class="con-colfocus__berths" data-colony-focus-slots data-unfold-item
         :class="{'con-colfocus__berths--revealing': berthRevealing}"
         :style="{'--berths': berths.length}"
         @animationend="onBerthRevealEnd">
      <div v-for="berth in berths" :key="berth.index"
           class="con-colfocus__berth"
           :class="{
             'con-colfocus__berth--taken': berth.state === 'taken',
             'con-colfocus__berth--mine': berth.owner === viewerColor,
             'con-colfocus__berth--dest': buildPreview && berth.index === destSlot,
             'con-colfocus__berth--latching': berth.index === latchCell,
             'con-colfocus__berth--overlimit': berth.overLimit,
             'con-colfocus__berth--projected': berth.overLimit && berth.state === 'projected',
             'con-colfocus__berth--admitted': berthAdmitted(berth),
           }"
           :data-colony-berth-overlimit="berth.overLimit ? (berthAdmitted(berth) ? 'passed' : 'standing') : undefined">
        <!-- A BERTH BEYOND THE PRINTED LIMIT (Turmoil Redux TR25 Exclusive
             Colony) says so by FORM, never by colour: the LIMIT MARK — the end
             stop of the printed row, standing in the gap before it — and a
             PLATE of its own (a double hairline contour with a cut corner
             instead of the rounded dock). Both exist only where a cube stands
             or is projected beyond the limit; an ordinary tile renders neither.
             Once the build is ADMITTED the mark lets go into its heel and the
             dashed contour closes — one class, the transaction's own phase. -->
        <template v-if="berth.overLimit">
          <span v-if="berth.index === limitIndex" class="con-colfocus__limitmark" aria-hidden="true"></span>
          <svg class="con-colfocus__limitplate" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polygon class="con-colfocus__limitplate-fill" points="1,1 82,1 99,18 99,99 1,99" />
            <polygon class="con-colfocus__limitplate-line con-colfocus__limitplate-line--dashed" points="1,1 82,1 99,18 99,99 1,99" />
            <polygon class="con-colfocus__limitplate-line con-colfocus__limitplate-line--outer" points="1,1 82,1 99,18 99,99 1,99" />
            <polygon class="con-colfocus__limitplate-line con-colfocus__limitplate-line--inner" points="6,6.5 80,6.5 94,20.5 94,93.5 6,93.5" />
          </svg>
          <!-- The ONE word, in the mechanism lane over the berth's own column — never on the berth or a cell. -->
          <span v-if="berth.index === limitIndex" class="con-colfocus__limitword" data-unfold-late>{{ $t('Over the limit') }}</span>
        </template>
        <!-- The LATCH: an occupied berth is physically bolted to the track
             cell above it. -->
        <span class="con-colfocus__berth-latch" aria-hidden="true"></span>
        <span class="con-colfocus__berth-seat"
              :data-colony-build-slot="colony.name + '#' + berth.index"
              data-colony-build-seat
              :data-colony-bonus-source="berth.state === 'taken' ? colony.name : undefined">
          <PlayerCube v-if="berth.owner !== undefined" :color="berth.owner" :size="44" />
          <!-- The bonus THIS berth pays, resolved (a list of one — never the row and an index past its end). -->
          <BenefitGlyph v-else :benefit="berthBenefit(berth.index)" :idx="0" :cardResources="cardResourceKinds" />
          <!-- The cube the door would place beyond the limit — a ghost in the builder's colour over the
               bonus it would pay (the grid tile's own projection pose). -->
          <span v-if="berth.overLimit && berth.state === 'projected' && projectedColor !== ''"
                class="con-colfocus__berth-ghost" :class="'player_translucent_bg_color_' + projectedColor"
                aria-hidden="true"></span>
        </span>
        <!-- Only an OCCUPIED berth has something to say: an empty seat
             already reads as empty, and «Свободное место» in a one-column
             box could only ever be clipped. But the name's LINE is reserved in
             every berth, so the seat stands where it stands whoever holds it:
             a name arriving with the cube re-centred the seat ~10 px in the
             very frame the build's cube handed over to the real one. -->
        <span class="con-colfocus__berth-namebox">
          <span v-if="berth.state === 'taken'" class="con-colfocus__berth-name" data-unfold-late>
            {{ ownerNames[berth.index] ?? '' }}
          </span>
        </span>
      </div>
      <!-- THE OWNER BONUS — the CONTINUATION of the ownership row: it takes
           exactly the span the berths do not, so «who stands here» and «what
           standing here pays» are one horizontal statement. It states the
           MECHANISM, and only the mechanism: the rate, and — when a holder
           has more than one seat — the arithmetic drawn from the REAL tokens.
           WHO receives how much is the host's own sentence (the stage's
           summary rail, the dossier's rules panel). -->
      <div class="con-colfocus__ownerbonus"
           :class="{
             'con-colfocus__ownerbonus--math': bonusMath !== undefined,
             'con-colfocus__ownerbonus--narrow': bonusNarrow,
             'con-colfocus__ownerbonus--ranks': bonusNarrow && bonusMath !== undefined && bonusMath.count >= 3,
           }"
           :data-colony-bonus-source="colony.colonies.length === 0 ? colony.name : undefined">
        <span class="con-colfocus__ob-label" data-unfold-late>{{ $t('Owner bonus') }}</span>
        <!-- The BONUS card's own launch anchor — the bonus cover separates
             from THIS zone's printed card, a beat after the income wave. -->
        <span class="con-colfocus__ob-value" :data-colony-bonus-cell="colony.name">
          <b v-if="bonusQty > 0">{{ bonusQty }}</b>
          <span class="con-colfocus__rglyph con-colfocus__rglyph--lg">
            <BenefitGlyph :benefit="colonyBenefit" :idx="0" :cardResources="cardResourceKinds" />
          </span>
        </span>
        <template v-if="bonusMath !== undefined">
          <span class="con-colfocus__ob-op" aria-hidden="true">×</span>
          <!-- The multiplier is not a number the player has to trust — it is
               the very cubes seated in the berths to the left. -->
          <span class="con-colfocus__ob-tokens">
            <PlayerCube v-for="n in bonusMath.count" :key="n" :color="bonusMath.color" :size="20" />
          </span>
          <span class="con-colfocus__ob-op" aria-hidden="true">=</span>
          <span class="con-colfocus__ob-total">
            <b>{{ bonusMath.total }}</b>
            <span class="con-colfocus__rglyph con-colfocus__rglyph--lg">
              <BenefitGlyph :benefit="colonyBenefit" :idx="0" :cardResources="cardResourceKinds" />
            </span>
          </span>
        </template>
        <span class="con-colfocus__ob-note" data-unfold-late>{{ $t('Each trade here') }}</span>
      </div>
    </div>
  </section>
</template>

<script setup vapor lang="ts">
/*
 * THE TRADE-TRACK INSTRUMENT — the colony's game object, drawn ONCE for
 * every console surface that shows a colony at full size: the trade stage
 * (`ConsoleColonyFocusStage`, where the action RESOLVES on it) and the
 * dossier (`ConsoleColonyInspect`, where it is read). A future colony
 * screen renders THIS component or it is not the same object.
 *
 * THE TRACK AND THE BERTHS SHARE ONE 7-COLUMN GRID. Berth `i` sits under
 * track cell `i` because that is literally the rule: an occupied berth
 * PROTECTS that position — the marker can never return past it. The reset
 * number is therefore never written anywhere; it is where the guard rail
 * stops (docs/claude/console/colony-focus-stage.md § 2).
 *
 * The class names are the stage's (`con-colfocus__trackzone` and below —
 * flat BEM, no `.con-colfocus` ancestor required) and every data anchor
 * is the one the trade layers' ladders already read: the marker SEATS
 * (`data-colony-track-cell`), the cube SEATS (`data-colony-build-slot` +
 * `data-colony-build-seat`), the card launch cell (`data-colony-card-cell`),
 * the bonus origins (`data-colony-bonus-source` / `-cell`), and the two
 * CARRY targets of the descend choreography (`data-colony-focus-track` /
 * `data-colony-focus-slots`). Extracting the markup changed none of them.
 *
 * The host passes the two positions it PRESENTS (the marker's, and the one
 * a trade would read — pinned past a commit on the stage, live on the
 * dossier) and its transient beats (`latchCell`, `settledCell`,
 * `buildPreview`); everything else derives from the colony's own metadata
 * through the same pure `colonyTradePlan` every colony surface reads.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, PropType, ref, watch} from 'vue';
import {$t} from '@/client/directives/i18n';
import {ColonyModel} from '@/common/models/ColonyModel';
import {ColonyMetadata, colonyCardResources, tradeBenefitAt as tradeBenefitAtOf, tradeFixedIncome} from '@/common/colonies/ColonyMetadata';
import {CardResource} from '@/common/CardResource';
import {ColonyBenefit} from '@/common/colonies/ColonyBenefit';
import {Color} from '@/common/Color';
import {trackResetAfterBuild, trackResetPosition} from '@/client/components/colonies/colonyTradePlan';
import {berthBuildBenefit, BerthBenefit, ColonyBerth, colonyBerthsOf, nextBuildSlot} from '@/client/console/colonyBuild/colonyBerths';
import {printedBerths} from '@/common/colonies/colonyBerths';
import BenefitGlyph from '@/client/components/colonies/BenefitGlyph.vue';
import PlayerCube from '@/client/components/PlayerCube.vue';

/** One position of the 7-cell track, as the instrument draws it. */
export type ColonyTrackCell = {
  index: number,
  quantity: number,
  /** A LOSE_RESOURCES cell — the quantity is a levy and prints its sign. */
  levy: boolean,
  /** The resting marker stands here (the PRESENTED position). */
  marker: boolean,
  /** The position a trade would READ (a standing offset moved it past the marker). */
  effective: boolean,
  passed: boolean,
};

/** The owner-bonus arithmetic worth drawing: `rate × the seated cubes`. */
export type ColonyTrackBonusMath = {color: Color, count: number, total: number};

type Benefit = {type: ColonyBenefit, quantity: ReadonlyArray<number>, resource?: unknown};

defineOptions({name: 'ConsoleColonyTrackInstrument'});
const props = defineProps({
  colony: {type: Object as PropType<ColonyModel>, required: true},
  metadata: {type: Object as PropType<ColonyMetadata>, required: true},
  /** The marker's DISPLAYED position (the host presents it — frozen mid-trade). */
  markerPosition: {type: Number, required: true},
  /** The position a trade would read right now (the standing offset applied). */
  effectivePosition: {type: Number, required: true},
  /** The names seated in the berths (index-aligned with the berths model; '' for an empty seat). */
  ownerNames: {type: Array as PropType<ReadonlyArray<string>>, default: () => []},
  /** The multiplier row (`rate × cubes = total`) — undefined draws just the rate. */
  bonusMath: {type: Object as PropType<ColonyTrackBonusMath | undefined>, default: undefined},
  viewerColor: {type: String as PropType<Color | undefined>, default: undefined},
  /** The stage's transient beats. The dossier passes none of them. */
  latchCell: {type: Number, default: -1},
  settledCell: {type: Number, default: -1},
  buildPreview: {type: Boolean, default: false},
  /**
   * THE BERTH A BUILD DOOR PROJECTS ITS CUBE INTO — the server's
   * (`ColonyBuildSite.slot`, the pick's `buildSites` marker), handed down by
   * the host. −1 = no door names one: the next berth.
   */
  buildSlot: {type: Number, default: -1},
  /**
   * THE BERTH WHOSE LIMIT A BUILD IN FLIGHT HAS JUST LIFTED — the stage's
   * beat, driven by the build transaction's own phase (never a timer). −1 on
   * the dossier and at rest: a berth beyond the limit is then «passed»
   * exactly when a cube stands in it.
   */
  admitCell: {type: Number, default: -1},
  /** The colour of the cube a build door projects (the answering player's) — '' = no ghost. */
  projectedColor: {type: String, default: ''},
  /** The zone head («ТОРГОВЫЙ ТРЕК» + the standing-offset caption). */
  head: {type: Boolean, default: true},
  /**
   * WHY the effective cell is ahead of the marker — the caption's KIND, set
   * by the host's mode (never read off a text): a trade's standing offset
   * moves the track first; a track-moving pick (TR07) puts the marker at the
   * top. An i18n key.
   */
  offsetCaption: {type: String, default: 'Your trade advances the track first'},
  /**
   * The furthest cell a MOVING marker has touched (a track move in flight —
   * `colonyTrackWaveState.touched`): the crossed cells light up as passed on
   * the touch, the last one's income answers once. −1 when nothing moves.
   */
  touchedCell: {type: Number, default: -1},
});

/**
 * A WATCHER'S MOMENT: a colony was built beyond the limit while this instrument stood (somebody else's
 * build — the viewer's own berth is projected before its cube, so its count never changes under it). The
 * berth is revealed by ONE transition and the cube surfaces after it; the class goes with the animation.
 */
const berthRevealing = ref(false);

/** The card resource(s) the tile's card benefits add — the ONE list every glyph on this surface draws (several for the Redux Vesta). */
const cardResourceKinds = computed((): ReadonlyArray<CardResource> => {
  return colonyCardResources(props.metadata);
});
const trackMax = computed((): number => {
  return props.metadata.trade.quantity.length - 1;
});
const offsetSteps = computed((): number => {
  return Math.max(0, props.effectivePosition - props.markerPosition);
});
/** THE RULE, as a number: after a trade the track falls back to the
 *  built-colony count — read from the ONE pure source every surface reads. */
const resetPosition = computed((): number => {
  return trackResetPosition(props.colony, props.metadata);
});
const resetPositionAfterBuild = computed((): number => {
  return trackResetAfterBuild(props.colony, props.metadata);
});
/**
 * THE OWNER BONUS HAS GIVEN A COLUMN to a berth beyond the limit: its row
 * stands in three columns instead of four, and it yields in a DECLARED
 * order (console_colony_berths.less) — the fine-print note first, then
 * the cubes close ranks, then the rate term; the cubes and the total
 * never yield.
 */
const bonusNarrow = computed((): boolean => {
  return berths.value.length > limitIndex.value;
});
/** The first berth beyond the printed ones — where the limit mark stands. */
const limitIndex = computed((): number => {
  return printedBerths();
});
/** The berth the build preview points at — the door's own, else the next one. */
const destSlot = computed((): number => {
  return props.buildSlot >= 0 ? props.buildSlot : nextBuildSlot(props.colony);
});
/** THE BERTHS — the one model every colony surface draws (a previewed build projects its berth). */
const berths = computed((): Array<ColonyBerth> => {
  return colonyBerthsOf(props.colony, props.buildPreview ? {slot: destSlot.value} : undefined);
});
const cells = computed((): Array<ColonyTrackCell> => {
  const cells: Array<ColonyTrackCell> = [];
  for (let i = 0; i <= trackMax.value; i++) {
    cells.push({
      index: i,
      quantity: props.metadata.trade.quantity[i] ?? 0,
      levy: tradeBenefitAtOf(props.metadata, i).type === ColonyBenefit.LOSE_RESOURCES,
      marker: i === props.markerPosition,
      effective: i === props.effectivePosition && props.effectivePosition !== props.markerPosition,
      passed: i < props.markerPosition || (i > props.markerPosition && i <= props.touchedCell),
    });
  }
  return cells;
});
/** The income paid on EVERY trade beside the marker's bonus (the Redux Venus's step) — undefined for every other tile. */
const fixedBenefit = computed((): Benefit | undefined => {
  const fixed = tradeFixedIncome(props.metadata);
  return fixed === undefined ? undefined : {type: fixed.type, quantity: [fixed.quantity], resource: fixed.resource};
});
const colonyBenefit = computed((): Benefit => {
  const c = props.metadata.colony;
  return {type: c.type, quantity: [c.quantity ?? 1], resource: c.resource};
});
const bonusQty = computed((): number => {
  return props.metadata.colony.quantity ?? 1;
});

/** A card-resource cell over SEVERAL kinds (the Redux Vesta) — the glyph box opens to the row's width. */
function multiKindCell(position: number): boolean {
  return cardResourceKinds.value.length > 1 && tradeBenefitAtOf(props.metadata, position).type === ColonyBenefit.ADD_RESOURCES_TO_CARD;
}
/** The reveal's last beat (the cube surfacing) has played — the one-shot class goes. */
function onBerthRevealEnd(event: AnimationEvent): void {
  if (event.animationName === 'con-berth-reveal-cube') {
    berthRevealing.value = false;
  }
}
/**
 * A berth beyond the limit whose limit has been LIFTED: a cube stands in
 * it, or the build that will seat one has been committed (`admitCell`).
 * The mark is then in its «passed» pose and the contour is closed — for good.
 */
function berthAdmitted(berth: ColonyBerth): boolean {
  return berth.overLimit && (berth.state === 'taken' || berth.index === props.admitCell);
}
/** The build bonus the berth `slot` pays — resolved through the ONE reading (`buildBenefitAt`). */
function berthBenefit(slot: number): BerthBenefit {
  return berthBuildBenefit(props.metadata, slot);
}
/** The cell's income — kind AND resource at that position (the Redux Pluto: data cells, then card cells). */
function tradeBenefitAt(position: number): Benefit {
  const income = tradeBenefitAtOf(props.metadata, position);
  return {type: income.type, quantity: props.metadata.trade.quantity, resource: income.resource};
}

watch(() => berths.value, (now: ReadonlyArray<ColonyBerth>, was: ReadonlyArray<ColonyBerth>): void => {
  const last = now[now.length - 1];
  if (now.length > was.length && last !== undefined && last.overLimit && last.state === 'taken') {
    berthRevealing.value = true;
  }
});
</script>
