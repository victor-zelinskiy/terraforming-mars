<template>
  <div class="con-dread" data-draft-reading :data-draft-reading-card="reading?.name">
    <template v-if="reading !== undefined">
      <span class="con-dread__name" :key="reading.name">{{ $t(reading.name) }}</span>
      <ConsoleCardAvailabilityPanel v-if="reading.availability !== undefined" class="con-dread__verdict"
                                    variant="line" :view="reading.availability" />
    </template>
    <span v-else-if="idle !== ''" class="con-dread__idle">{{ $t(idle) }}</span>
    <span v-if="wallet !== undefined" class="con-dread__wallet" data-draft-wallet>
      <span class="con-dread__wallet-kicker">{{ $t('Purchase') }}</span>
      <span class="con-dread__wallet-calc">
        <ConsoleFlipValue :value="wallet.count" flip-on-decrease class="con-dread__wallet-count" /><span class="con-dread__wallet-op">×</span><span class="con-price-hint" data-purchase-price :data-hint="wallet.priceHint">{{ wallet.perCard }}</span>
        <span class="con-dread__wallet-op">=</span>
        <b class="con-dread__wallet-total"><span class="con-dread__wallet-minus" :class="{'con-dread__wallet-minus--none': wallet.total === 0}">−</span><ConsoleFlipValue :value="wallet.total" flip-on-decrease accent="gold" /></b>
        <i class="resource_icon resource_icon--megacredits con-dread__mc" aria-hidden="true"></i>
      </span>
      <span class="con-dread__wallet-sep" aria-hidden="true"></span>
      <span class="con-dread__wallet-kicker">{{ $t('You have') }}</span>
      <span class="con-dread__wallet-calc" v-bind="promiseAttrs(poolPromise('megacredits', wallet.onHand, wallet.after))">
        {{ wallet.onHand }}<span class="con-dread__wallet-op">→</span><b class="con-dread__wallet-after"><ConsoleFlipValue :value="wallet.after" flip-on-decrease /></b>
        <i class="resource_icon resource_icon--megacredits con-dread__mc" aria-hidden="true"></i>
      </span>
      <span v-if="wallet.rest > 0" class="con-dread__wallet-rest" data-purchase-rest>{{ translateTextWithParams('The other ${0} M€ — at the payment step', [String(wallet.rest)]) }}</span>
    </span>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * THE PACKET SHOWCASE'S READING ROW (T10 · CE) — ONE quiet line under the
 * packet: the card under the cursor's NAME and, only when there is
 * something to say, the requirement's verdict in the hand's own language.
 * On the purchase the WALLET closes the row: «ПОКУПКА N × 3 = −M · У ВАС
 * A → B», each number flipping on change. Nothing bought yet is «= 0»,
 * never «= −0»: the minus keeps its place (the first pick moves nothing)
 * and is simply not drawn at zero.
 *
 * The row never repeats the face: cost (already discounted), tags, VP and
 * its condition are printed on the card right above it, large. The first
 * cut listed them all here and read as overload (the owner, 2026-10-23).
 * Nothing here is a control.
 */
import {poolPromise, promiseAttrs} from '@/client/components/actions/poolPromise';
import {PropType} from 'vue';
import {$t, translateTextWithParams} from '@/client/directives/i18n';
import {DraftReading, DraftWallet} from '@/client/console/draft/draftReadingModel';
import ConsoleCardAvailabilityPanel from '@/client/components/console/ConsoleCardAvailabilityPanel.vue';
import ConsoleFlipValue from '@/client/components/console/ConsoleFlipValue.vue';

defineOptions({name: 'ConsoleDraftReading'});
defineProps({
  reading: {type: Object as PropType<DraftReading | undefined>, default: undefined},
  wallet: {type: Object as PropType<DraftWallet | undefined>, default: undefined},
  /** The row's line when no card is under the cursor (the wait) — an i18n key, '' for none. */
  idle: {type: String, default: ''},
});
</script>
