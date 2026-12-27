<template>
  <div class="con-iyield" :class="['con-iyield--' + size, {'con-iyield--reference': readings.length === 0, 'con-iyield--parts': groups.length > 1, 'con-iyield--onenum': oneNumber, 'con-iyield--zero': zeroOnly}]" data-influence-yield>
    <span v-if="kicker !== undefined" class="con-iyield__kicker">{{ $t(kicker) }}</span>
    <!-- A LEVY with no payout in its currency to net against stands alone, first — the printed order. -->
    <div v-if="levy !== undefined && levyAlone" class="con-iyield__group con-iyield__group--levy" data-yield-effect="levy">
      <div class="con-iyield__readings">
        <div class="con-iyield__reading con-iyield__reading--levy" :data-yield-context="levy.context" data-yield-levy-alone>
          <span class="con-iyield__levy" :class="{'con-iyield__levy--short': levy.short}" data-yield-levy :data-yield-levy-paid="levy.paid" :data-yield-levy-owed="levy.owed">
            <b>−{{ levy.paid }}</b><i class="con-iyield__unit" :class="levyUnitClass"></i>
            <small v-if="levy.short" class="con-iyield__levy-of">{{ ofText(levy.owed) }}</small>
          </span>
          <span v-if="captions && levy.note !== undefined" class="con-iyield__caption">{{ $t(levy.note) }}</span>
        </div>
      </div>
    </div>
    <!-- WHICH WAY a level part moves the seat is a property of the EFFECT, so it rides the group — the formula
         row is absent whenever a reading stands, and a reading must still be able to say «this one takes». -->
    <!-- A ZERO BLOCK (one-number mode, every number a plain 0 — a grant read at no influence): the word in the
         number's place, never «0 → +0». What the win adds still stands under it, on its own line. -->
    <span v-if="zeroOnly" class="con-iyield__zero" data-yield-zero>{{ $t(zeroKey) }}</span>
    <div v-for="group in groups" :key="group.effect.id" class="con-iyield__group"
         :data-yield-effect="group.effect.id" :data-yield-direction="group.effect.level?.direction">
      <!-- A SEQUENTIAL part states its own rule: «1 [card] / 3 [heat
           production]» — the divisor and the TOTAL it divides, never the
           influence (which is already inside that total). -->
      <div v-if="(formula || group.readings.length === 0) && group.effect.sequel !== undefined" class="con-iyield__formula" aria-hidden="true">
        <b class="con-iyield__num">1</b>
        <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
        <span class="con-iyield__slash">/</span>
        <b class="con-iyield__num">{{ group.effect.sequel.per }}</b>
        <i class="con-iyield__unit" :class="totalClassOf(group.effect)"></i>
        <span class="con-iyield__who">{{ $t('For every player') }}</span>
      </div>
      <!-- A LEVEL part states the TARGET it brings the player to: «up to 6 [card] + 1 [card] / [influence]»,
           «max 2 [plant] + 1 [plant] / [influence]» — the base is a LEVEL, never a number paid or taken. The
           word before it is the term's own (the card's printed «max» for a cut). -->
      <div v-else-if="(formula || group.readings.length === 0) && group.effect.level !== undefined" class="con-iyield__formula"
           data-yield-level :data-yield-level-direction="group.effect.level.direction" aria-hidden="true">
        <span class="con-iyield__upto">{{ $t(levelWord(group.effect)) }}</span>
        <b class="con-iyield__num">{{ group.effect.base ?? 0 }}</b>
        <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
        <span class="con-iyield__plus">+</span>
        <b class="con-iyield__num">{{ group.effect.perInfluence }}</b>
        <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
        <span class="con-iyield__slash">/</span>
        <i class="con-iyield__inf"></i>
        <span class="con-iyield__who" :class="{'con-iyield__who--winner': group.effect.recipient === 'winner'}">
          {{ $t(group.effect.recipient === 'winner' ? 'Winner of the vote' : 'For every player') }}
        </span>
      </div>
      <!-- A FLAT part states its base alone: «+4 [M€ production] · every player» — no rate per influence. -->
      <div v-else-if="(formula || group.readings.length === 0) && isFlat(group.effect)" class="con-iyield__formula" data-yield-flat aria-hidden="true">
        <b class="con-iyield__num">+{{ group.effect.base }}</b>
        <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
        <span class="con-iyield__who" :class="{'con-iyield__who--winner': group.effect.recipient === 'winner'}">
          {{ $t(group.effect.recipient === 'winner' ? 'Winner of the vote' : 'For every player') }}
        </span>
      </div>
      <div v-else-if="formula || group.readings.length === 0" class="con-iyield__formula" :data-yield-count-rate="group.effect.count?.per"
           :data-yield-influence-term="influenceEnters(group.effect) ? 'true' : 'false'" aria-hidden="true">
        <!-- THE FLAT PART the rates are added to («2 [times] + 1 [time] / 2 [influence]» — Colonial Affairs): the rule's line
             printed the rate alone, «1 / [influence]», under a card that says «twice, +1 per 2 influence». -->
        <template v-if="(group.effect.base ?? 0) !== 0">
          <b class="con-iyield__num" data-yield-base>{{ group.effect.base }}</b>
          <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
          <span class="con-iyield__plus">+</span>
        </template>
        <!-- A COUNTED term at its OWN rate («2 [unit] / [city*] + 1 [unit] / [influence]» —
             Colonization Funding): both rates are stated, or the row would promise the
             influence's rate for the count. -->
        <template v-if="countGlyphOf(group.effect) !== undefined && group.effect.count?.per !== group.effect.perInfluence">
          <b class="con-iyield__num">{{ group.effect.count?.per }}</b>
          <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
          <span class="con-iyield__slash">/</span>
          <PremiumCountGlyph class="con-iyield__glyph" :glyph="countGlyphOf(group.effect)!" />
          <span v-if="influenceEnters(group.effect)" class="con-iyield__plus">+</span>
        </template>
        <!-- THE INFLUENCE TERM — absent where influence is not a term of the part at all («1 [M€ production] /
             [colony]», Jovian Tax Rights: a rate of 0 per influence beside a count): a «+ 0 [unit] / [influence]»
             would claim a term the card does not print. -->
        <template v-if="influenceEnters(group.effect)">
          <b class="con-iyield__num">{{ group.effect.perInfluence }}</b>
          <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
          <span class="con-iyield__slash">/</span>
          <!-- A COUNTED term sharing the rate («1 [unit] / [counted object] + [influence]»):
               the counted object is exactly what the face prints — the card glyph
               for a card count, the printed tag medallion for a tag count, the city
               tile with its spark for a board count. -->
          <template v-if="countGlyphOf(group.effect) !== undefined && group.effect.count?.per === group.effect.perInfluence">
            <PremiumCountGlyph class="con-iyield__glyph" :glyph="countGlyphOf(group.effect)!" />
            <span class="con-iyield__plus">+</span>
          </template>
          <!-- …per so many points of influence («/ 2 [influence]»). -->
          <b v-if="(group.effect.influenceStep ?? 1) > 1" class="con-iyield__num" data-yield-influence-step>{{ group.effect.influenceStep }}</b>
          <i class="con-iyield__inf"></i>
        </template>
        <span v-if="group.effect.cap !== undefined" class="con-iyield__cap">{{ capText(group.effect) }}</span>
        <span class="con-iyield__who" :class="{'con-iyield__who--winner': group.effect.recipient === 'winner'}">
          {{ $t(group.effect.recipient === 'winner' ? 'Winner of the vote' : 'For every player') }}
        </span>
      </div>
      <div v-if="group.readings.length > 0 && !zeroOnly" class="con-iyield__readings">
        <div v-for="y in group.readings" :key="y.context"
             class="con-iyield__reading"
             :class="['con-iyield__reading--' + y.context, {'con-iyield__reading--skipped': y.skipped !== undefined && !levelNone(y), 'con-iyield__reading--none': levelNone(y), 'con-iyield__reading--max': atCap(y)}]"
             :data-yield-context="y.context"
             :data-yield-influence="y.influence"
             :data-yield-count="y.count"
             :data-yield-target="y.target"
             :data-yield-metric="y.countedMetric?.value"
             :data-yield-uncapped="y.uncapped"
             :data-yield-max="atCap(y) ? 'true' : undefined"
             :data-yield-amount="y.amount"
             :data-yield-total-before="y.total?.before"
             :data-yield-total-after="y.total?.after"
             :data-yield-delivered="y.delivered"
             :data-yield-skipped="y.skipped"
             :data-yield-net="levyOn(group, y) ? netOf(y) : undefined">
          <!-- THE LEVY at the HEAD of the plate: what leaves FIRST («−10 [M€]», «−4 [M€] of 10» for a short seat) —
               in the printed order, before the inputs that earn the payout. -->
          <template v-if="levyOn(group, y)">
            <span class="con-iyield__levy" :class="{'con-iyield__levy--short': levy!.short}" data-yield-levy :data-yield-levy-paid="levy!.paid" :data-yield-levy-owed="levy!.owed">
              <b>−{{ levy!.paid }}</b><ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
              <small v-if="levy!.short" class="con-iyield__levy-of">{{ ofText(levy!.owed) }}</small>
            </span>
            <!-- (Two terms, not a change: «−12 → 1 + 0» read as if the levy became the count.) -->
            <span class="con-iyield__arrow con-iyield__arrow--levy" aria-hidden="true">·</span>
          </template>
          <!-- THE INPUTS as one cluster: «[counted object] 2 + [influence] 2» — the
               count is the player's own (the server's), then the influence. -->
          <!-- A LEVEL reading shows all three numbers on one line: the TARGET the
               formula brings the player up to, the LEVEL they stand at, and the
               difference — «up to 9 [card] · 5 in hand → +4 [card]». The target
               alone would promise nine cards to a player owed four. -->
          <span v-if="y.target !== undefined && y.total !== undefined" class="con-iyield__in con-iyield__in--level">
            <span class="con-iyield__upto">{{ $t(levelWord(group.effect)) }}</span>
            <b data-yield-in="target">{{ y.target }}</b>
            <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
            <span class="con-iyield__sep" aria-hidden="true">·</span>
            <span class="con-iyield__level" data-yield-in="level" :data-yield-level="y.total.before">{{ levelText(group.effect, y.total.before) }}</span>
          </span>
          <!-- A SEQUENTIAL reading shows the CHAIN: the total before the
               earlier part moved it, the total after, and the result. The
               player never has to add the influence back in themselves. -->
          <span v-else-if="y.total !== undefined" class="con-iyield__in con-iyield__in--seq">
            <i class="con-iyield__unit" :class="totalClassOf(group.effect)"></i>
            <b data-yield-in="total-before">{{ y.total.before }}</b>
            <span class="con-iyield__arrow" aria-hidden="true">→</span>
            <b data-yield-in="total-after">{{ y.total.after }}</b>
          </span>
          <span v-else-if="readsInputs(group.effect, y)" class="con-iyield__in">
            <!-- A count over SEVERAL tags reads TAG BY TAG («[Venus] 1 + [Jovian] 2 + [influence] 1»):
                 the breakdown the server recorded, each tag with its own medallion — never one
                 number the player has to take apart. A single-tag count keeps the one glyph. -->
            <template v-if="y.count !== undefined && y.countedByTag !== undefined && y.countedByTag.length > 1">
              <template v-for="entry in y.countedByTag" :key="entry.tag">
                <PremiumCountGlyph class="con-iyield__glyph" :glyph="{kind: 'tag', tag: entry.tag}" /><b :data-yield-in="'tag:' + entry.tag">{{ entry.count }}</b>
                <span class="con-iyield__plus" aria-hidden="true">+</span>
              </template>
            </template>
            <!-- A count over PRODUCTION STEPS reads RESOURCE BY RESOURCE («[steel] 2 + [titanium] 1 + [energy] 3 +
                 [influence] 2»): each term in its production plate, a zero listed — the twin of the tag breakdown. -->
            <template v-else-if="y.count !== undefined && y.countedByResource !== undefined">
              <template v-for="entry in y.countedByResource" :key="entry.resource">
                <i class="con-iyield__unit con-iyield__unit--prod con-iyield__unit--term" :class="productionUnitClass(entry.resource)" aria-hidden="true"></i><b :data-yield-in="'production:' + entry.resource">{{ entry.count }}</b>
                <span class="con-iyield__plus" aria-hidden="true">+</span>
              </template>
            </template>
            <!-- A THRESHOLD count reads the VALUE and what it came to («[TR] 24 → 1 set + [influence] 3»):
                 the rating is the player's own number, the sets are what the rule made of it — the
                 player never divides in their head. The breakdown in full is the inspector's row. -->
            <template v-else-if="y.count !== undefined && y.countedMetric !== undefined && countGlyphOf(group.effect) !== undefined">
              <PremiumCountGlyph class="con-iyield__glyph" :glyph="countGlyphOf(group.effect)!" /><b data-yield-in="metric">{{ y.countedMetric.value }}</b>
              <span class="con-iyield__arrow con-iyield__arrow--in" aria-hidden="true">→</span>
              <b data-yield-in="count">{{ y.count }}</b><span class="con-iyield__sets">{{ setsNounOf(y.count) }}</span>
              <span class="con-iyield__plus" aria-hidden="true">+</span>
            </template>
            <template v-else-if="y.count !== undefined && countGlyphOf(group.effect) !== undefined">
              <PremiumCountGlyph class="con-iyield__glyph" :glyph="countGlyphOf(group.effect)!" /><b data-yield-in="count">{{ y.count }}</b>
              <span v-if="influenceEnters(group.effect)" class="con-iyield__plus" aria-hidden="true">+</span>
            </template>
            <!-- The influence input stands only where influence is a TERM of the part («[colony] 4 → +4»: Jovian Tax
                 Rights's production prints no «+ [influence] 3» — the record carries the influence, the formula does not use it). -->
            <template v-if="y.influence !== undefined && influenceEnters(group.effect)"><i class="con-iyield__inf"></i><b data-yield-in="influence">{{ y.influence }}</b></template>
            <!-- THE SUM BEFORE THE CAP («3 + 3 = 6 → +5 MAX»): where the cap bit, the inputs add up to more than is paid —
                 the sum closes the inputs' own cluster, quiet, so the MAX beside the amount explains a number the player
                 can check. Only where the cap actually cut (a sum AT the cap prints nothing extra). -->
            <span v-if="capSumOn(group, y)" class="con-iyield__sum" data-yield-sum :data-yield-sum-value="y.uncapped">
              <span class="con-iyield__eq" aria-hidden="true">=</span><b>{{ y.uncapped }}</b>
            </span>
          </span>
          <span v-if="(y.total !== undefined && !isFlat(group.effect)) || readsInputs(group.effect, y)" class="con-iyield__arrow" aria-hidden="true">→</span>
          <!-- A forfeited payout keeps its SIZE and says it did not land (✕ + struck amount); the caption names why.
               A capped sum says MAX beside the amount — the limit is part of the number, never a footnote. -->
          <span class="con-iyield__result">
            <!-- A LEVEL part at or above its target pays nothing, and says so CALMLY in the result's own slot —
                 the rule working, never a struck amount and never a forfeit. -->
            <span v-if="levelNone(y)" class="con-iyield__out con-iyield__out--none" data-yield-none><b>{{ $t(levelNoneKey(group.effect)) }}</b></span>
            <span v-else class="con-iyield__out" :class="{'con-iyield__out--lost': y.skipped !== undefined && (y.amount ?? 0) > 0, 'con-iyield__out--loss': takesAway(group.effect), 'con-iyield__out--zero': y.skipped === undefined && y.amount === 0}"><b>{{ outText(y) }}</b><ConsoleYieldUnit :classes="unitClassesOf(group.effect)" /><em v-if="atCap(y)" class="con-iyield__max">{{ $t('Max.') }}</em></span>
            <!-- THE NET at the tail — the day's balance once the levy and the payout are both known:
                 «= −3 [M€]». Signed, and in the loss tone when the seat ends poorer today. -->
            <span v-if="levyOn(group, y)" class="con-iyield__net" :class="{'con-iyield__net--minus': netOf(y) < 0}" data-yield-net-line :data-yield-net-amount="netOf(y)">
              <span class="con-iyield__eq" aria-hidden="true">=</span><b>{{ signedText(netOf(y)) }}</b><ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
            </span>
          </span>
          <!-- THE HORIZON of a production part beside a levy: it first PAYS in the next generation — never
               summed with the day's pocket. -->
          <span v-if="horizonOn(group)" class="con-iyield__horizon" data-yield-horizon>{{ $t(horizonKey) }}</span>
          <span v-if="captions && captionOf(y) !== ''" class="con-iyield__caption">{{ captionOf(y) }}</span>
        </div>
      </div>
      <!-- THE SUFFIX — what the win ADDS to this row, ONE quiet line under its number: «+1 [unit] если победите ·
           [нашивка] ③» (the Career node on the block's first suffix only). The witnesses (`data-parl-vote-suffix` =
           the delta, `data-suffix-step`) stand on every line a win changes; a row it leaves as it is has none. -->
      <span v-if="oneNumber && group.suffix !== undefined && group.readings.length > 0" class="con-iyield__suffix"
            :class="{'con-iyield__suffix--max': group.suffix.atCap === true}"
            :data-parl-vote-suffix="group.suffix.delta"
            :data-suffix-step="group.suffix.agendaStep"
            :data-hint="suffixHint(group.suffix)">
        <b class="con-iyield__suffix-num">{{ suffixText(group) }}</b>
        <ConsoleYieldUnit :classes="unitClassesOf(group.effect)" />
        <em v-if="group.suffix.atCap === true" class="con-iyield__max">{{ $t('Max.') }}</em>
        <span class="con-iyield__suffix-words">{{ $t(suffixWords) }}</span>
        <span v-if="group.suffix.agendaStep !== undefined && group.effect.id === firstSuffixEffect" class="con-iyield__suffix-step">
          <span class="con-iyield__suffix-sep" aria-hidden="true">·</span>
          <i class="career-step-glyph con-iyield__suffix-glyph" aria-hidden="true"></i>
          <i class="con-iyield__suffix-node" aria-hidden="true">{{ group.suffix.agendaStep }}</i>
        </span>
      </span>
    </div>
    <span v-if="note !== undefined" class="con-iyield__note" data-yield-note>{{ $t(note) }}</span>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * INFLUENCE → RESULT (Turmoil Redux) — the ONE graphic block for an effect
 * that scales with influence, wherever a surface needs it: the vote
 * surface's own-effect block, the fullscreen inspector's footer, the
 * recipient picker's source dock, the results scene, the playground.
 *
 * Two tiers, one hierarchy. THE FORMULA is the card's constant rule, drawn
 * in the card's own vocabulary («1 [animal] / [influence] · every player»),
 * small and steady. THE READING is the player's own number for the context
 * the surface is in — «[influence] 3 → +3 [animal]» — large, and captioned
 * by WHICH question it answers (current influence · if you win the vote ·
 * this payout · received). Two readings may stand side by side (the
 * estimate and the «if you win» forecast); a forecast that changes nothing
 * is never drawn. No player → the formula alone, no invented number.
 *
 * ONE NUMBER (`oneNumber`) — the vote panel's law: the forecast is not a
 * second plate. Where the win raises a number (`winSuffixesOf`) the effect's
 * row gains ONE quiet line UNDER its number — what the win ADDS, «+1 [unit]
 * если победите · [нашивка] ③» (P77 · DH: the old two-column table with a
 * head of its own read as a second, louder number — the model promised a
 * suffix and the panel drew a plate). The Career node is said once, on the
 * first such line. A row the win does not change has no line at all. A block
 * whose every number is a plain ZERO prints no «0 → +0»: one calm word in
 * the number's place («при принятии ничего»), the suffix still under it. The
 * block's host supplies the caption (its kicker), so the plates print none.
 *
 * THE LEVY (the Budgets — «lose 10 M€» FIRST): a card that TAKES before it
 * pays reads as ONE line, in the printed order, with the day's balance at
 * its end — «[−10 M€] → [inputs] → +7 M€ = −3 M€». The levy stands at the
 * HEAD of the plate of the payout in its own currency (`levy.payout`), the
 * net at its tail; a short seat's levy prints what would be taken «of 10».
 * A production part beside it carries its HORIZON («pays from the next
 * generation»): today's pocket and next generation's income are never one
 * sum. A FLAT part («+4 M€ production», a rate of 0 per influence) prints
 * its base alone — no inputs cluster claims the influence bought it.
 *
 * Nothing here computes: the numbers arrive from `influenceYieldModel.ts`
 * (the client reading of the common `scaledAmount`), the icons are the
 * console's own sprite families, the influence badge is the same asset the
 * card face prints.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, PropType} from 'vue';
import {Resource} from '@/common/Resource';
import {InfluenceScaledEffect, InfluenceYield, levelTakesAway as yieldTakesAway, yieldAtCap, yieldCapped} from '@/common/parliament/influenceScaling';
import {LevyReading} from '@/common/parliament/resolutionLevy';
import {
  LEVEL_IN_HAND_KEY, LEVEL_UP_TO_KEY, levelPresentation, levelYieldIsNone, METRIC_SETS_PLURAL_KEY, oneNumberYieldsOf, PRODUCTION_HORIZON_KEY,
  productionHorizonOn, ReadingPerson, sequelTotalIcon, WinSuffix, winSuffixesOf, yieldCaptionOf, yieldCountPresentation, yieldIconClass, yieldIconClasses,
  yieldIconOf, yieldInfluenceEnters, yieldIsFlat, yieldIsMultiplier, YieldCountGlyph, YieldIcon,
} from '@/client/console/parliament/influenceYieldModel';
import {suffixHintKey, suffixWinKey, ZERO_READING_KEY} from '@/client/console/parliament/voteInfoModel';
import PremiumCountGlyph from '@/client/components/premiumCard/PremiumCountGlyph.vue';
import ConsoleYieldUnit from '@/client/components/console/parliament/ConsoleYieldUnit.vue';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';

type Group = {effect: InfluenceScaledEffect, readings: Array<InfluenceYield>, suffix: WinSuffix | undefined};

defineOptions({name: 'ConsoleInfluenceYield'});
const props = defineProps({
  /** The readings to draw — one or more per scaled effect (the model groups them by effect). */
  yields: {type: Array as PropType<ReadonlyArray<InfluenceYield>>, required: true},
  /** `compact` under a dock / in a footer, `normal` in a block, `hero` on a stage. */
  size: {type: String as PropType<'compact' | 'normal' | 'hero'>, default: 'normal'},
  /** Draw the constant formula above the readings (off where the card's own graphic stands beside the block). */
  formula: {type: Boolean, default: true},
  /**
   * ONE NUMBER: fold every «if you win» forecast into a suffix of its
   * effect's estimate (the vote panel, the playground's proposal context).
   * Off, the forecast stands as its own captioned plate (the inspector).
   */
  oneNumber: {type: Boolean, default: false},
  /**
   * The suffixes to draw in one-number mode, when the host has already
   * separated them from the readings (`voteInfoModel`); absent, they are
   * read off `yields` here — the same `winSuffixesOf` either way.
   */
  suffixes: {type: Array as PropType<ReadonlyArray<WinSuffix> | undefined>, default: undefined},
  /** Print each reading's caption (off inside a block whose own kicker states the question). */
  captions: {type: Boolean, default: true},
  /** An i18n key over the block. */
  kicker: {type: String as PropType<string | undefined>, default: undefined},
  /** An i18n key under the block — the honest «no recipient» note, never a promise. */
  note: {type: String as PropType<string | undefined>, default: undefined},
  /**
   * THE LEVY the card takes FIRST (a budget), read for the same seat and context as `yields`
   * (`voteLevyOf` / `enactedLevyOf`): drawn at the head of the plate of the payout in its
   * currency, with the net at the tail; alone when no such payout exists.
   */
  levy: {type: Object as PropType<LevyReading | undefined>, default: undefined},
  /**
   * WHOSE reading this is — the viewer's own («если победите», «у вас 7») or
   * another seat's («если победит», «в запасе 7»). The SUBJECT itself is
   * named by the host's kicker; the block never repeats it.
   */
  person: {type: String as PropType<ReadingPerson>, default: 'you'},
});

const groups = computed((): Array<Group> => {
  const out: Array<Group> = [];
  const shown = props.oneNumber ? oneNumberYieldsOf(props.yields) : props.yields;
  const suffixes = props.oneNumber ? (props.suffixes ?? winSuffixesOf(props.yields)) : [];
  for (const y of shown) {
    let group = out.find((g) => g.effect.id === y.effect.id);
    if (group === undefined) {
      group = {effect: y.effect, readings: [], suffix: suffixes.find((s) => s.effectId === y.effect.id)};
      out.push(group);
    }
    if (y.context !== 'reference') {
      group.readings.push(y);
    }
  }
  return out;
});
const readings = computed((): Array<InfluenceYield> => {
  return groups.value.flatMap((g) => g.readings);
});
const suffixWords = computed((): string => {
  return suffixWinKey(props.person);
});
/** The effect whose suffix line names the Career node — the first one (the node is one per seat and win). */
const firstSuffixEffect = computed((): string | undefined => {
  return groups.value.find((g) => g.suffix?.agendaStep !== undefined && g.readings.length > 0)?.effect.id;
});
/**
 * A ONE-NUMBER block with nothing to say: every number a plain zero (no levy, no level, no chain, no forfeit, no
 * multiplier) — a grant read at no influence. «0 → +0» would say «nothing» twice; the word says it once.
 */
const zeroOnly = computed((): boolean => {
  const readingsNow = readings.value;
  return props.oneNumber && props.levy === undefined && readingsNow.length > 0 && readingsNow.every((y) =>
    y.skipped === undefined && (y.amount ?? 0) === 0 && y.total === undefined && y.target === undefined && y.delivered === undefined &&
    !yieldIsMultiplier(y.effect) && !levelYieldIsNone(y));
});
const zeroKey = ZERO_READING_KEY;
/** The levy has no payout of its currency among the groups to stand at the head of — it stands alone. */
const levyAlone = computed((): boolean => {
  const levy = props.levy;
  return levy !== undefined && (levy.payout === undefined || !groups.value.some((g) => g.effect.id === levy.payout?.effectId && g.readings.length > 0));
});
/** The levy's own unit icon (a standalone plate) — the console's stock sprite of its resource. */
const levyUnitClass = computed((): string => {
  return props.levy === undefined ? '' : iconClassFor(props.levy.resource);
});
const horizonKey = PRODUCTION_HORIZON_KEY;

/** A LEVEL reading at or above its target: nothing is paid, and the result slot says so calmly. */
function levelNone(y: InfluenceYield): boolean {
  return levelYieldIsNone(y);
}
/** The calm phrase of a level part's zero («no draw needed» / «nothing to lose») — the level term's own word. */
function levelNoneKey(effect: InfluenceScaledEffect): string {
  return effect.level === undefined ? '' : levelPresentation(effect.level, props.person).noneKey;
}
/** The part TAKES instead of paying (a level term going down) — the minus and the loss tone follow the DECLARATION, never the record's sign. */
function takesAway(effect: InfluenceScaledEffect): boolean {
  return yieldTakesAway(effect);
}
/** The word before the TARGET — «up to» for a top-up, the card's printed «max» for a cut. */
function levelWord(effect: InfluenceScaledEffect): string {
  return effect.level === undefined ? LEVEL_UP_TO_KEY : levelPresentation(effect.level, props.person).wordKey;
}
/** «5 in hand» / «7 of yours» — the level the move is read against, in the term's own words. */
function levelText(effect: InfluenceScaledEffect, level: number): string {
  const key = effect.level === undefined ? LEVEL_IN_HAND_KEY : levelPresentation(effect.level, props.person).levelKey;
  return translateTextWithParams(key, [String(level)]);
}
/** The levy heads THIS group's readings: the group pays the levy's currency, and the reading is a number (never the reference). */
function levyOn(group: Group, y: InfluenceYield): boolean {
  const levy = props.levy;
  return levy !== undefined && levy.payout !== undefined && levy.payout.effectId === group.effect.id && y.context !== 'reference';
}
/** The day's balance of ONE reading: its payout (0 when forfeited) minus what the levy takes. */
function netOf(y: InfluenceYield): number {
  const paid = props.levy?.paid ?? 0;
  const payout = y.skipped !== undefined ? 0 : (y.amount ?? 0);
  return payout - paid;
}
function signedText(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}
/** «of 10» — the owed sum beside a short seat's take. */
function ofText(owed: number): string {
  return translateTextWithParams('of ${0}', [String(owed)]);
}
function isFlat(effect: InfluenceScaledEffect): boolean {
  return yieldIsFlat(effect);
}
/**
 * A production part beside something paid TODAY — a levy, or a supply part of the same card (Jovian Tax
 * Rights's titanium) — carries its horizon: it first pays in the next generation (`productionHorizonOn`, the
 * one predicate the panel's word budget reads too). A host that prints neither captions nor the formula and
 * folds nothing (the sitting's one-line BAND) has no room for a caption-sized note — the panel, the inspector
 * and the stand print it.
 */
function horizonOn(group: Group): boolean {
  return productionHorizonOn(groups.value.map((g) => g.effect), group.effect, props.levy !== undefined) && group.readings.length > 0 &&
    (props.oneNumber || props.captions || props.formula);
}
/**
 * The reading has an input to PRINT — a count with its glyph or its breakdown, or an influence that is a term of the part. The record alone is not
 * enough: the bot has no production to count, and its cards of Climate Research read «→ +2» with nothing before the arrow.
 */
function readsInputs(effect: InfluenceScaledEffect, y: InfluenceYield): boolean {
  const counted = y.count !== undefined && ((y.countedByTag?.length ?? 0) > 1 || y.countedByResource !== undefined || countGlyphOf(effect) !== undefined);
  return !isFlat(effect) && (counted || (y.influence !== undefined && influenceEnters(effect)));
}
/** Influence is a TERM of this part (a rate above 0 per influence) — else the formula and the reading print no influence. */
function influenceEnters(effect: InfluenceScaledEffect): boolean {
  return yieldInfluenceEnters(effect);
}
/** One term of a production breakdown: the resource's sprite in the production plate. */
function productionUnitClass(resource: Resource): string {
  return iconClassFor(resource);
}
/** The counted object's glyph (a card with a VP icon, or a printed tag), undefined for an effect without a count term. */
function countGlyphOf(effect: InfluenceScaledEffect): YieldCountGlyph | undefined {
  return effect.count === undefined ? undefined : yieldCountPresentation(effect.count.id).glyph;
}
/**
 * The NOUN beside a threshold count («set» / «набора»): the plural key resolves its word forms against the
 * number to its left, so the number is rendered into the key and stripped again — the count itself stands
 * in its own `data-yield-in="count"` element, the way every other reading prints it.
 */
function setsNounOf(count: number): string {
  const numbered = translateTextWithParams(METRIC_SETS_PLURAL_KEY, [String(count)]);
  const digits = String(count);
  return numbered.startsWith(digits) ? numbered.slice(digits.length).trim() : numbered;
}
/** The reading stands at the effect's maximum — the MAX mark (reached or passed; the uncapped sum rides the data attribute). */
function atCap(y: InfluenceYield): boolean {
  return yieldAtCap(y);
}
/**
 * The sum before the cap is printed: the cap CUT this reading (the inputs add up to more than is paid), its inputs
 * stand as a cluster (a count or an influence term — never a level, a sequel or a flat part) and the payout lands.
 */
function capSumOn(group: Group, y: InfluenceYield): boolean {
  return yieldCapped(y) && y.skipped === undefined && y.total === undefined && y.target === undefined && !isFlat(group.effect) &&
    (y.count !== undefined || (y.influence !== undefined && influenceEnters(group.effect)));
}
function capText(effect: InfluenceScaledEffect): string {
  return effect.cap === undefined ? '' : translateTextWithParams('max ${0}', [String(effect.cap)]);
}
/**
 * THE UNIT'S ICON CLASSES — one per kind: one for every ordinary unit, several for a unit of several kinds
 * (Medical Database's «data or microbe»), which `ConsoleYieldUnit` draws as ONE unit joined by «or».
 */
function unitClassesOf(effect: InfluenceScaledEffect): Array<string> {
  return iconClasses(yieldIconOf(effect));
}
/** The icon of the TOTAL a sequential part divides (the production frame included). */
function totalClassOf(effect: InfluenceScaledEffect): string {
  const term = effect.sequel;
  return term === undefined ? '' : iconClass(sequelTotalIcon(term));
}
/** The unit's classes — the ONE mapping (`yieldIconClasses`), shared with every other surface that draws a unit. */
function iconClasses(icon: YieldIcon): Array<string> {
  return yieldIconClasses(icon);
}
function iconClass(icon: YieldIcon): string {
  return yieldIconClass(icon);
}
function outText(y: InfluenceYield): string {
  const amount = y.amount ?? 0;
  // A MULTIPLIER reads «×k» — it is not a count of anything until the ledger multiplies it.
  if (yieldIsMultiplier(y.effect)) {
    // (A lost one is struck through by its ink — «✕ ×2» under that stroke was two crosses and a line.)
    return '×' + amount;
  }
  if (y.skipped !== undefined && amount > 0) {
    return '✕ ' + amount;
  }
  // A DRAW the deck could not fill completely names BOTH numbers — what
  // was owed and what landed — rather than quietly printing the smaller.
  if (y.delivered !== undefined && y.delivered < amount) {
    return '+' + y.delivered + ' / ' + amount;
  }
  // A CUT reads with its MINUS: the declaration says which way it goes, so
  // the same magnitude is «−3» here and «3 would be taken» in the sentence.
  return (yieldTakesAway(y.effect) ? '−' : '+') + amount;
}
function captionOf(y: InfluenceYield): string {
  const caption = yieldCaptionOf(y);
  if (caption === undefined) {
    return '';
  }
  return caption.params === undefined ? translateText(caption.key) : translateTextWithParams(caption.key, [...caption.params]);
}
/**
 * THE SUFFIX's number — what the win ADDS (never recomputed: `winSuffixesOf` already took the difference), signed
 * the way the row's own number is: a cut takes more («−1»), a multiplier reads its new factor («×3»).
 */
function suffixText(group: Group): string {
  const suffix = group.suffix;
  const y = group.readings[0];
  if (suffix === undefined || y === undefined) {
    return '';
  }
  if (yieldIsMultiplier(group.effect)) {
    return '×' + ((y.amount ?? 0) + suffix.delta);
  }
  return (yieldTakesAway(group.effect) ? '−' : '+') + suffix.delta;
}
/** The suffix's one-phrase explanation (the premium tooltip; a step-less forecast explains nothing more than it says). */
function suffixHint(suffix: WinSuffix): string | undefined {
  return suffix.agendaStep === undefined ? undefined : translateTextWithParams(suffixHintKey(props.person), [String(suffix.agendaStep)]);
}
</script>
