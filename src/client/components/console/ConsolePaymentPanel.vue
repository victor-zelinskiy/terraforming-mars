<template>
  <div class="con-pay"
       :class="['con-pay--' + mode, {'con-pay--configurable': view.configurable && !free, 'con-pay--blocked': !view.status.ok && !free, 'con-pay--free': free, 'con-pay--dense': dense}]"
       :data-pay-density="mode"
       role="group"
       :aria-label="panelLabel">
    <div class="con-pay__head">
      <span class="con-pay__title">{{ $t(titleKey) }}</span>

      <!-- The PRICE leads the block — everything below explains how it is met.
           A DISCOUNTED price reads «ЦЕНА 10 → 8» in the console's «was →
           becomes» vocabulary plus a mint «−2» pill — the printed cost, what
           is actually paid, and the saving, at the SAME head height (the
           layout-shift contract: the pill is line-height bound). The sources
           of the discount live in the R3 «Эффекты» layer, never here. -->
      <span class="con-pay__price" :class="{'con-pay__price--discounted': discount !== undefined}">
        <span v-if="mode !== 'line'" class="con-pay__price-label">{{ $t('Cost') }}</span>
        <template v-if="discount !== undefined">
          <span class="con-pay__price-base" data-pay-base>{{ discount.base }}</span>
          <span class="con-pay__price-arrow" aria-hidden="true">→</span>
        </template>
        <b class="con-pay__price-value">{{ view.cost }}</b>
        <i class="resource_icon con-pay__price-icon" :class="'resource_icon--' + costUnit" aria-hidden="true"></i>
        <span v-if="discount !== undefined" class="con-pay__price-saved" data-pay-saved>−{{ discount.base - discount.final }}</span>
        <!-- A ONE-PLAY discount this play SPENDS is named (TR49 class, К-E2): «⚡ 1× Наёмные рабочие» — the play uses
             it up, so the player must see whose it is; a standing discount's sources stay in the R3 layer. -->
        <span v-if="discount?.armedSource !== undefined" class="con-pay__price-armed" data-pay-armed><span class="con-sign con-sign--bolt" aria-hidden="true">⚡</span> 1× {{ $t(discount.armedSource) }}</span>
      </span>

      <!-- FREE — the price came to ZERO (the printed cost, or discounts that
           ate all of it): the block is ONE line, the head, and this is its
           verdict. A tracked-caps mint accent in the crumb stage's own voice;
           no rows, no ledger, no editor — there is nothing to pay with. -->
      <span v-if="free" class="con-pay__free" data-pay-free>{{ $t('Free') }}</span>

      <!-- THE LINE's second half — what the one lane KEEPS: «[M€] 15 → 4», quieter than the price (the price is the
           fact, the wallet its consequence). -->
      <span v-if="lineKeep !== undefined" class="con-pay__keep" data-pay-keep v-bind="lineKeep.attrs">
        <span class="con-pay__keep-sep" aria-hidden="true">·</span>
        <i class="resource_icon con-pay__keep-icon" :class="'resource_icon--' + lineKeep.unit" aria-hidden="true"></i>
        <span class="con-pay__keep-before">{{ lineKeep.before }}</span>
        <span class="con-pay__keep-arrow" aria-hidden="true">→</span>
        <b class="con-pay__keep-after">{{ lineKeep.after }}</b>
      </span>

      <!-- The mode switch as a SECONDARY action OF THIS BLOCK (never a
           free-floating command): LT opens the editor, B folds it back. It is
           absent when the editor would show the same block a second time (a
           single alt lane — see `editorEligible`). -->
      <span v-if="hint !== undefined" class="con-pay__hint">
        <GamepadGlyph :control="hint.control" /><span>{{ $t(hint.label) }}</span>
      </span>
    </div>

    <!-- The FREE composition ends with the head: a free play has no sources
         to list and no verdict to state — rendering the M€ row and «ОПЛАЧЕНО
         0 / 0 · ТОЧНАЯ ОПЛАТА» would be a ledger about nothing. The whole
         block below is absent, not hidden (`payment-panel.md`: `free` is a
         DIFFERENT composition, static for the composer's session). -->
    <template v-if="!free && mode !== 'line'">
      <div class="con-pay__rows">
        <ConsolePaymentSourceRow v-for="row in view.rows" :key="row.unit"
                                 :row="row"
                                 :mode="mode"
                                 :cost-unit="costUnit"
                                 :focused="mode === 'expanded' && row.unit === focusUnit"
                                 :flash-nonce="flashNonce" />
      </div>

      <!-- The payment MODIFIER's source — a secondary badge naming the card that
           widened this price's sources («Delta Works · 1 steel = 1 energy»),
           never a term of the arithmetic rows above. Rendered only when a host
           passes one, and constant for the flow's whole life (no layout shift). -->
      <div v-if="sourceCard !== undefined" class="con-pay__source" :aria-label="sourceLabel">
        <span class="con-pay__source-card">{{ $t(sourceCard) }}</span>
        <span class="con-pay__source-rule" aria-hidden="true">
          · 1<i class="resource_icon resource_icon--steel con-pay__source-icon"></i>
          = 1<i class="resource_icon resource_icon--energy con-pay__source-icon"></i>
        </span>
      </div>

      <!-- WHAT THE PAYMENT MAY NOT TAKE — the M€ this play still owes beside its price (its tile's cell, the Reds' tax, the law's bill):
           why the M€ row stops short of the wallet. Constant for the prompt's whole life (no layout shift). -->
      <div v-if="view.keep !== undefined" class="con-pay__source" data-pay-kept :aria-label="keptLabel">
        <span class="con-pay__source-card">{{ $t('Keep back') }} {{ view.keep.amount }}<i class="resource_icon resource_icon--megacredits con-pay__source-icon" aria-hidden="true"></i></span>
        <span class="con-pay__source-rule">· {{ $t(view.keep.labelKey) }}</span>
      </div>

      <ConsolePaymentStatus :status="view.status" :mode="mode" />
    </template>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * THE console-native payment surface — ONE component, THREE densities.
 * `line` (P81 · DJ) is the price said ONCE when there is nothing to shape: one lane (M€), chosen by itself, the
 * mix exact — «ОПЛАТА · 11 [M€] · 15 → 4» on one line, no ledger, no «✓ Оплачено» beside «ТОЧНАЯ ОПЛАТА» (one
 * fact, said once). A second lane, an alternative or a shortfall is `compact`, as it always was.
 * `compact` is the summary that lives inside a composer next to the CTA;
 * `expanded` is the same block opened up by LT for manual editing. Same
 * rows, same order, same icons, same numbers, same captions, same verdict,
 * same reserved geometry — the ONLY differences are how loud the captions
 * read, the cursor and which rows can be dialed. That is what makes LT
 * read as "this block unfolding" rather than a jump into a separate
 * technical form.
 *
 * Purely presentational: the host owns every input (LB/RB quick-adjust,
 * LT/B mode switch, ←→ and RT inside the editor). This component NEVER
 * mutates and NEVER emits — so no payment surface can drift from the
 * pure `buildPaymentView` rules.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
/**
 * ConsolePaymentPanel — the ONE premium payment panel for every console-native
 * payment prompt: playing a project card, activating a blue-card action, the
 * standalone `SelectPayment` task and the colony trade. Each host feeds it the
 * pure `PaymentView` from `buildPaymentView` and picks a density:
 *
 *   compact  — the summary inside a composer (LB/RB + RT МАКС. drive the single
 *              alt lane; LT opens the editor when there is more than one);
 *   expanded — the same block with the micro captions lifted, a cursor, and
 *              every lane dialable by hand.
 *
 * `titleKey` / `hintMode` let a host relabel the block for its context (a card
 * play vs a blue action vs a standalone prompt) WITHOUT forking the rows, the
 * verdict or the geometry.
 */
import {computed, PropType} from 'vue';
import {PaymentDensity, PaymentView, paymentRowAttrs, paymentUnitLabel} from '@/client/console/paymentPlan';
import {GlyphControl} from '@/client/gamepad/glyphSets';
import GamepadGlyph from '@/client/components/gamepad/GamepadGlyph.vue';
import ConsolePaymentSourceRow from '@/client/components/console/ConsolePaymentSourceRow.vue';
import ConsolePaymentStatus from '@/client/components/console/ConsolePaymentStatus.vue';
import {$t, translateText} from '@/client/directives/i18n';

type PanelHint = {control: GlyphControl, label: string};

defineOptions({name: 'ConsolePaymentPanel'});
const props = defineProps({
  /** The pure payment view-model — rows + verdict + editability. */
  view: {type: Object as PropType<PaymentView>, required: true},
  /** Density: the one-line price (one lane, nothing to shape — `paymentLineEligible`), the composer summary, or the
   *  LT editor. */
  mode: {type: String as PropType<PaymentDensity>, default: 'compact'},
  /** Expanded only — the unit the cursor sits on (LB/RB drive it). */
  focusUnit: {type: String, default: undefined},
  /** Bumped by the host on each adjust to re-key the one-shot pulse. */
  flashNonce: {type: Number, default: 0},
  /** The block heading — a host may name its own context. */
  titleKey: {type: String, default: 'Payment'},
  /**
   * `auto` renders the LT/B mode-switch hint inside the head (a composer,
   * where payment is one block among several); `none` suppresses it for a
   * host whose whole screen IS the payment (the standalone task), where the
   * bottom command bar already carries the controls.
   */
  hintMode: {type: String as PropType<'auto' | 'none'>, default: 'auto'},
  /**
   * The card that MODIFIES this payment's sources (Delta Works widening the
   * energy fee to steel) — rendered as a secondary source badge under the
   * rows. The English card name IS its i18n key.
   */
  sourceCard: {type: String, default: undefined},
  /**
   * The DISCOUNT this price carries (the effect forecast's
   * `discounts.base/final`): the head reads «ЦЕНА base → final» plus a
   * «−saved» pill. Undefined (no discount) renders the head exactly as it
   * always did; the pill never changes the head's height.
   */
  discount: {type: Object as PropType<{base: number, final: number, armedSource?: string} | undefined>, default: undefined},
  /**
   * The price is ZERO (the server's `calculatedCost === 0` — a printed zero,
   * or discounts that ate the whole cost): the block collapses to its head
   * plus the «БЕСПЛАТНО» accent. No rows, no verdict, no editor hint — the
   * ONE composition change this panel allows, and it is static for the
   * composer's session (it flips back only when a state change re-prices
   * the card above zero).
   */
  free: {type: Boolean, default: false},
});

/** The price's denomination — every icon/aria in the panel follows it. */
const costUnit = computed((): string => {
  return props.view.costUnit ?? 'megacredits';
});
/**
 * A LEDGER OF MANY LANES (five or more — steel, titanium, heat, the card-bound units, M€) sets its rows denser in
 * BOTH the summary and the editor (P81 · DJ, the owner's extreme payment): the same rows, the same order, the same
 * geometry between the two densities — only the row's height is the profile's dense token.
 */
const dense = computed((): boolean => {
  return props.mode !== 'line' && !props.free && props.view.rows.length >= 5;
});
/** The LINE's wallet: the one lane, what it holds before → what it keeps (undefined in any other density). */
const lineKeep = computed((): {unit: string, before: number, after: number, attrs: Record<string, string | number>} | undefined => {
  const row = props.mode === 'line' && !props.free ? props.view.rows[0] : undefined;
  return row === undefined ? undefined : {unit: row.unit, before: row.available, after: row.remaining, attrs: paymentRowAttrs(row)};
});
const hint = computed((): PanelHint | undefined => {
  if (props.hintMode === 'none' || props.free || props.mode === 'line') {
    return undefined;
  }
  if (props.mode === 'expanded') {
    return {control: 'back', label: 'Back to quick payment'};
  }
  // ONLY when the editor is a real second stage. A single alt lane is
  // already fully dialable right here, so the entry would promise depth
  // that does not exist — the pure model owns that rule, never the host.
  return props.view.editorEligible ? {control: 'triggerL', label: 'Configure payment'} : undefined;
});
const panelLabel = computed((): string => {
  const unit = props.view.costUnit !== undefined ? translateText(paymentUnitLabel(props.view.costUnit)) : 'M€';
  const price = props.discount === undefined ? `${props.view.cost}` : `${props.discount.base} → ${props.view.cost}`;
  const tail = props.free ? ` · ${translateText('Free')}` : '';
  return `${translateText(props.titleKey)}: ${translateText('Cost')} ${price} ${unit}${tail}`;
});
const sourceLabel = computed((): string => {
  return props.sourceCard === undefined ?
    '' :
    `${translateText(props.sourceCard)}: 1 ${translateText('Steel')} = 1 ${translateText('Energy')}`;
});
/** The kept M€ and why, for a reader that has no icon. */
const keptLabel = computed((): string => {
  const keep = props.view.keep;
  return keep === undefined ? '' : `${translateText('Keep back')} ${keep.amount} M€: ${translateText(keep.labelKey)}`;
});
</script>
