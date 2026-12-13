<template>
  <div class="con-colinspect"
       ref="rootEl"
       :class="{
         'con-ws': !embedded,
         'con-colinspect--standalone': !embedded,
         'con-colinspect--embedded': embedded,
         'con-colinspect--readonly': readonly,
       }"
       role="dialog"
       :aria-label="$t(colony.name)"
       :data-motion-surface="embedded ? undefined : 'colony-inspect'">
    <div class="con-colinspect__frame" :data-motion-panel="embedded ? undefined : ''">
      <!-- The standalone head — the host's crumb when hosted (rule 5). -->
      <ConsoleWsHead v-if="!embedded"
                     class="con-colinspect__head"
                     :root="hostRoot"
                     :subject="colony.name"
                     stage="Inspection" />

      <div class="con-colinspect__surface" data-unfold-surface>
        <!-- THE EDGE — a separate inert layer, formed AFTER the opening (see
             the focus stage: a ring painted from the first frame can only
             arrive as a finished rectangle). -->
        <span class="con-colinspect__edge" data-unfold-edge aria-hidden="true"></span>

        <!-- ═══ SIDE — the archive entry above, the act's reading below ═══ -->
        <aside class="con-colinspect__side">
          <!-- The archive entry has TWO seats and ONE is shown (the host's
               width decides, in CSS): here, at the top of the side column;
               on a narrow host inside the rules panel's scroll, after the
               rules — a starved column clipped it to one line, and a cut
               archive entry is worse than one a scroll reaches. -->
          <div class="con-colinspect__lore con-colinspect__lore--side" data-unfold-late>
            <CardLoreAside :model="loreModel" :nonce="loreNonce" />
          </div>

          <!-- WHAT LIES ON THE TILE (TR22 — a city laid on this colony tile): ONE line of fact, in the act column —
               «На плитке: [город] Нова-Сити · <игрок>». Never in the rules panel (its law is the tile's three
               printed rules), and only once the piece is really seated (the seat's own presented reading). -->
          <div v-if="tileOnTile !== undefined" class="con-colinspect__ontile" data-colony-on-tile data-unfold-late>
            <span class="con-colinspect__ontile-label">{{ $t('On the tile') }}</span>
            <PremiumCountGlyph class="con-colinspect__ontile-glyph" :glyph="spaceCityGlyph" />
            <span class="con-colinspect__ontile-name">{{ tileOnTile.name }}</span>
            <span v-if="tileOnTile.owner !== ''" class="con-colinspect__ontile-owner">· {{ tileOnTile.owner }}</span>
          </div>

          <!-- A COLONY BEYOND THE PRINTED LIMIT (TR25 Exclusive Colony): ONE line of fact, in the act column —
               «Сверх лимита: 4-я колония · <игрок>». The instrument draws the berth, its plate and the limit
               mark; the words stand here once, never in the rules panel (the tile's three printed rules). -->
          <div v-if="overLimitFact !== undefined" class="con-colinspect__ontile con-colinspect__ontile--overlimit"
               data-colony-over-limit data-unfold-late>
            <span class="con-colinspect__ontile-label">{{ $t('Over the limit') }}</span>
            <span class="con-colinspect__ontile-name">{{ overLimitFact.name }}</span>
            <span v-if="overLimitFact.owner !== ''" class="con-colinspect__ontile-owner">· {{ overLimitFact.owner }}</span>
          </div>

          <!-- THE ACT'S READING — what A leads to. The verdict is the
               SERVER's (tone and reason), stated as a fact beside the act's
               name; the reward is the reward package every colony surface
               shares. History (the journal) keeps only the level's income. -->
          <section v-if="showAct"
                   class="con-colinspect__act"
                   :class="'con-colinspect__act--' + actIntent"
                   :aria-label="$t(actTitleKey)"
                   data-unfold-late>
            <div class="con-colinspect__act-head">
              <span class="con-colinspect__act-kind">{{ $t(actTitleKey) }}</span>
              <span v-if="!readonly"
                    class="con-colinspect__verdict"
                    :class="actionAvailable ? 'con-colinspect__verdict--ok' :
                      (blockTone === 'warning' ? 'con-colinspect__verdict--notnow' : 'con-colinspect__verdict--no')">
                <template v-if="actionAvailable">
                  <span class="con-colinspect__verdict-dot" aria-hidden="true"></span>
                  <span>{{ $t(verdictKey) }}</span>
                </template>
                <template v-else>
                  <span :class="{'con-sign con-sign--hourglass': blockTone === 'warning'}" aria-hidden="true">{{ blockTone === 'warning' ? '⏳' : '✕' }}</span>
                  <span>{{ blockReason !== '' ? $t(blockReason) : $t('Trade unavailable') }}</span>
                </template>
              </span>
            </div>

            <!-- ВЫ ПОЛУЧИТЕ — the totals at the level the act reads. -->
            <div v-if="actIntent !== 'city'" class="con-colinspect__act-sec con-colinspect__act-sec--gain">
              <span class="con-colinspect__act-label">{{ $t(readonly ? 'On the current level' : 'You receive') }}</span>
              <template v-for="total in rewardTotals" :key="total.key">
                <div class="con-colinspect__gain">
                  <b class="con-colinspect__gain-amount">{{ total.exchange ? '' : '+' }}{{ total.amount }}</b>
                  <span class="con-colinspect__gain-glyph" :class="{'con-colinspect__gain-glyph--prod': total.production, 'con-colinspect__gain-glyph--cycle': total.exchange}">
                    <template v-if="total.icons !== undefined"><template v-for="(ic, k) in total.icons" :key="k"><small v-if="k > 0" class="con-colinspect__gain-or" aria-hidden="true">{{ $t('or') }}</small><i :class="rewardIconClass(ic)" aria-hidden="true"></i></template></template>
                    <i v-else-if="total.icon !== undefined" :class="rewardIconClass(total.icon)" aria-hidden="true"></i>
                    <span v-else class="con-colinspect__gain-label">{{ $t(total.label ?? '') }}</span>
                  </span>
                  <em v-if="total.cardDestination && cardTargetLines.length > 0" class="con-colinspect__gain-dest">
                    {{ $t(cardTargetLines.length > 1 ? (cardTargetChosen ? 'To one of these cards:' : 'To these cards:') : 'To this card:') }}
                  </em>
                  <em v-else-if="total.destinationKey !== undefined" class="con-colinspect__gain-dest">{{ $t(total.destinationKey) }}</em>
                </div>
                <!-- …and the cards themselves, under the total they explain
                     (the shared preview's own before → after). -->
                <div v-if="total.cardDestination && cardTargetLines.length > 0" class="con-colinspect__gain-cards">
                  <span v-for="line in cardTargetLines" :key="line.card" class="con-colinspect__gain-card">
                    <i v-if="line.iconClass !== ''" :class="line.iconClass" aria-hidden="true"></i>
                    <span class="con-colinspect__gain-card-name">{{ cardLabel(line.card) }}</span>
                    <em>{{ line.before }} → {{ line.after }}</em>
                  </span>
                </div>
              </template>
              <p v-if="rewardTotals.length === 0" class="con-colinspect__muted">{{ $t('No reward at this level') }}</p>
              <div v-if="lostCount > 0" class="con-colinspect__lost">
                <span aria-hidden="true">!</span>
                <span>{{ $t('Resource will be lost — no card') }}</span>
              </div>
              <p v-if="actIntent !== 'build' && offsetSteps > 0" class="con-colinspect__note con-colinspect__note--gain">
                {{ $t('Your trade advances the track first') }} <b>+{{ offsetSteps }}</b>
              </p>
            </div>
          </section>
        </aside>

        <!-- ═══ HERO — the colony as a physical object ═══ -->
        <section class="con-colinspect__hero">
          <div class="con-colinspect__planetwrap">
            <!-- THE CARD SOURCE: a card payout that lands while the dossier is
                 up (a remote trade's delivery) is born at the colony, exactly
                 as on the stage. -->
            <ConsolePlanetDisc class="con-colinspect__planet"
                               :colony="colony.name"
                               :lit="true"
                               data-colony-focus-planet
                               :data-colony-card-source="colony.name">
              <!-- THE ORBITAL BERTH — the fleet's live landing anchor while
                   the dossier is up (the same data key the tile's dock and
                   the stage's orbit carry; the ladders prefer the big one). -->
              <span class="con-colinspect__orbit"
                    :data-fleet-berth="colony.name"
                    :class="colony.visitor !== undefined ? ['con-colinspect__orbit--occupied', 'fleet-hue--' + colony.visitor] : []"
                    aria-hidden="true">
                <ColonyFleetIcon v-if="colony.visitor !== undefined" :color="colony.visitor" />
              </span>
              <!-- THE CITY'S SEAT (TR22) — the same side as on the stage (lower left; the fleet's berth is lower
                   right), absolute: zero layout. The one seat component of the tile and the stage. -->
              <ConsoleColonyCitySeat :colony="colony" :projection="cityProjection" size="dossier" />
            </ConsolePlanetDisc>
          </div>
          <div class="con-colinspect__status" data-unfold-late>
            <span class="con-colinspect__state"
                  :class="colony.isActive ? 'con-colinspect__state--on' : 'con-colinspect__state--off'">
              {{ $t(colony.isActive ? 'Active colony' : 'Not active yet') }}
            </span>
            <span class="con-colinspect__fleetline" :class="{'con-colinspect__fleetline--none': colony.visitor === undefined}">
              <ColonyFleetIcon v-if="colony.visitor !== undefined" :color="colony.visitor" />
              <span>{{ colony.visitor === undefined ? $t('No trade fleet here') : visitorLine }}</span>
            </span>
          </div>
          <!-- THE INSTRUMENT — the resting object: no latch, no settle, no
               build preview; the marker and the read position are the live
               ones (frozen behind a running transaction like everywhere). -->
          <ConsoleColonyTrackInstrument class="con-colinspect__instrument"
                                        :colony="colony"
                                        :metadata="metadata"
                                        :markerPosition="markerPosition"
                                        :effectivePosition="effectivePosition"
                                        :ownerNames="ownerNames"
                                        :bonusMath="bonusMath"
                                        :viewerColor="viewerColor" />
        </section>

        <!-- ═══ RULES — the reading panel: the tile's three printed rules ═══ -->
        <aside class="con-colinspect__rules" data-unfold-item :aria-label="$t('Rules')">
          <div class="con-colinspect__rules-head" data-unfold-late>
            <span class="con-colinspect__rules-mark" aria-hidden="true">§</span>
            <span class="con-colinspect__rules-title">{{ $t('Rules') }}</span>
          </div>
          <ConsoleScrollArea ref="scroll" class="con-colinspect__rules-scroll" axis="y">
            <div class="con-colinspect__rules-body"
                 :class="{
                   'con-colinspect__rules-body--pairglyph': tradeFixedBenefit !== undefined,
                   'con-colinspect__rules-body--unitglyph': tradeFixedBenefit === undefined && cardResourceKinds.length > 1,
                 }">
              <!-- ПОСТРОЙКА — the placement grant (the berths draw the seats). -->
              <section class="con-colinspect__group con-colinspect__group--build" data-unfold-late>
                <span class="con-colinspect__kind">{{ $t('Construction') }}</span>
                <div class="con-colinspect__line">
                  <span class="con-colinspect__glyph">
                    <BenefitGlyph :benefit="nextBuildBenefit" :idx="0" :cardResources="cardResourceKinds" />
                  </span>
                  <p class="con-colinspect__text" v-i18n>{{ metadata.build.description }}</p>
                </div>
              </section>

              <!-- ТОРГОВЫЙ ДОХОД — the printed rule, ONE sentence (the instrument
                   shows the level). A tile with a FIXED part (the Redux Venus:
                   «Продвиньте трек Венеры на 1 шаг И получите бонус под маркером»)
                   prints ONE rule that already names both halves, so printing the
                   fixed part as its own line repeated the sentence word for word —
                   the reported duplication. The COMPOSITE GLYPH says it instead, in
                   the tile's own grammar («[Венера] + [бонус]» — the same pair the
                   plate's trade cell and every track cell draw). -->
              <section class="con-colinspect__group con-colinspect__group--trade" data-unfold-late>
                <span class="con-colinspect__kind">{{ $t('Trade income') }}</span>
                <div class="con-colinspect__line">
                  <span class="con-colinspect__glyph" :class="{'con-colinspect__glyph--pair': tradeFixedBenefit !== undefined}">
                    <template v-if="tradeFixedBenefit !== undefined">
                      <span class="con-colinspect__glyph-part" data-colinspect-fixed>
                        <BenefitGlyph :benefit="tradeFixedBenefit" :idx="0" :cardResources="cardResourceKinds" />
                      </span>
                      <span class="con-colinspect__glyph-plus" aria-hidden="true">+</span>
                    </template>
                    <span class="con-colinspect__glyph-part">
                      <!-- A unit of SEVERAL kinds speaks the COMPACT register here, as on the
                           track right under it: the panel's ONE glyph column widens for it
                           (`--unitglyph`), and a 32 px column showed only the middle icon. -->
                      <BenefitGlyph :benefit="tradeBenefitNow" :idx="effectivePosition" :cardResources="cardResourceKinds" compact />
                    </span>
                  </span>
                  <p class="con-colinspect__text" v-i18n>{{ metadata.trade.description }}</p>
                </div>
              </section>

              <!-- БОНУС ВЛАДЕЛЬЦА — the printed rule + WHO receives what. -->
              <section class="con-colinspect__group con-colinspect__group--bonus" data-unfold-late>
                <span class="con-colinspect__kind">{{ $t('Owner bonus') }}</span>
                <div class="con-colinspect__line">
                  <span class="con-colinspect__glyph">
                    <BenefitGlyph :benefit="colonyBenefit" :idx="0" :cardResources="cardResourceKinds" />
                  </span>
                  <p class="con-colinspect__text" v-i18n>{{ metadata.colony.description }}</p>
                </div>
                <div class="con-colinspect__owners">
                  <div v-for="owner in owners" :key="owner.color"
                       class="con-colinspect__owner"
                       :class="{'con-colinspect__owner--you': owner.color === viewerColor}">
                    <span :class="'con-status__dot player_bg_color_' + owner.color" aria-hidden="true"></span>
                    <span class="con-colinspect__owner-name">{{ owner.name }}</span>
                    <em v-if="owner.count > 1" class="con-colinspect__owner-mult">×{{ owner.count }}</em>
                    <b v-if="bonusQty > 0" class="con-colinspect__owner-total">+{{ owner.count * bonusQty }}</b>
                  </div>
                  <p v-if="owners.length === 0" class="con-colinspect__muted">{{ $t('No colonies built here yet') }}</p>
                </div>
              </section>

              <!-- The track rule, as a closing note — the instrument DRAWS it
                   (the guard bars, the stop); this is the one sentence for a
                   player who wants it in words. -->
              <p class="con-colinspect__note con-colinspect__note--rule" data-unfold-late>
                {{ $t('The marker returns to the built-colony count after a trade and advances each generation') }}
              </p>
              <!-- The archive entry's NARROW-HOST seat (see the side column). -->
              <div class="con-colinspect__lore con-colinspect__lore--inline" data-unfold-late>
                <CardLoreAside :model="loreModel" :nonce="loreNonce" />
              </div>
            </div>
          </ConsoleScrollArea>
        </aside>
      </div>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * THE COLONY DOSSIER (X = «Осмотреть») — the ONE read of a colony, hosted in
 * two places (docs/claude/console/colony-inspect.md):
 *
 *   · INSIDE the colony workspace (`embedded`): the X stage of the colonies
 *     section, in the very region the trade stage opens in. The host draws
 *     the crumb («КОЛОНИИ › ЛУНА › ОСМОТР»); B folds back to the grid; A
 *     goes ON — «К торговле» — into the trade / build / pick stage for this
 *     colony, with the planet, the track and the berths physically carried
 *     over. A is NEVER gated here: the dossier reads, the stage decides.
 *   · OVER the journal (standalone): a band surface with its own head
 *     («ЖУРНАЛ › ЛУНА › ОСМОТР»), read-only history — B closes it.
 *
 * THE JOB: the LORE, the RULES and the BIG ART — and, since the player is
 * one press from acting, WHAT THE ACT WOULD GIVE AND COST. Four zones, no
 * scroll on the TV (the composition's whole budget is «fits at 4K and 1080»):
 *
 *   SIDE (left)     the ARCHIVE ENTRY (the SAME block the card viewer and
 *                   the party inspect use, fed by colonyLore.ts) with the
 *                   ACT'S READING right under it: the server's verdict AS
 *                   INFORMATION (never a gate), what the player receives at
 *                   the current level and where a card resource lands. The
 *                   payment paths are deliberately NOT here — they are the
 *                   trade stage's own configuration (and a card can add
 *                   paths without limit; a list that grows crowds the lore).
 *                   The two stand as ONE group centred on the planet's axis,
 *                   mirrored by the rules panel on the right.
 *   PLANET (centre) the colony as a physical object: the disc at the size
 *                   the room allows, the state + the fleet under it, and the
 *                   TRADE-TRACK INSTRUMENT — the exact component the trade
 *                   stage resolves on — pinned to the column's foot.
 *   RULES (right)   the cold-cyan reading panel: the THREE printed rules of
 *                   the tile (construction, trade income, owner bonus) in
 *                   the reading face, the recipients under the bonus, and
 *                   the track rule in one sentence. NOTHING the instrument
 *                   already draws is restated here (seats, the live reading,
 *                   the fleet) — two surfaces share a subject only when
 *                   they answer different questions.
 *
 * READ-ONLY by construction: it submits nothing and captures nothing; A only
 * re-routes into the stage the grid's A would have opened. Button hints live
 * ONLY in the shell's bottom command bar.
 *
 * MOTION: the dossier publishes exactly the marks the colony descend
 * choreography reads (`data-unfold-surface` / `-edge` / `-item` / `-late`,
 * `data-colony-focus-planet` / `-track` / `-slots`), so the grid → dossier
 * unfold, the carry of the three identities, the two reveal waves and the
 * fold back are the focus stage's own hooks — no dossier-specific director.
 *
 * (This comment opened the template; the template starts with its root now.)
 */

import {computed, nextTick, onMounted, PropType, ref, useTemplateRef, watch} from 'vue';
import {ColonyModel} from '@/common/models/ColonyModel';
import {buildBenefitAt, ColonyMetadata, colonyCardResources, tradeBenefitAt, tradeFixedIncome} from '@/common/colonies/ColonyMetadata';
import {CardResource} from '@/common/CardResource';
import {ColonyBenefit} from '@/common/colonies/ColonyBenefit';
import {ColonyName} from '@/common/colonies/ColonyName';
import {Color} from '@/common/Color';
import {CardModel} from '@/common/models/CardModel';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {ColonyTradeFollowUpModel, ColonyTradePreviewModel} from '@/common/models/ColonyTradePreviewModel';
import {getColony} from '@/client/colonies/ClientColonyManifest';
import {getCard} from '@/client/cards/ClientCardManifest';
import {buildColonyLoreModel} from '@/client/colonies/colonyLore';
import {LoreModel} from '@/client/cards/cardLore';
import {translateLore} from '@/client/cards/loreTranslate';
import {fetchColonyTradePreview} from '@/client/components/colonies/colonyTradePreviewFetch';
import {
  colonyOwnerCounts, colonyRewardPackage, describeBenefit, effectiveTradePosition, isCardDestination, isExchange,
  rewardDestinationKey, RewardTotal, tradeOutcome,
} from '@/client/components/colonies/colonyTradePlan';
import {presentedColonyModel} from '@/client/console/colonyTrade/consoleColonyTrade';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {participantDisplayName} from '@/client/components/marsbot/marsBotDisplay';
import {$t, translateText, translateTextWithParams, translateCardName} from '@/client/directives/i18n';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {consoleActionOf} from '@/client/console/composables/consoleActionModel';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {ColonyFocusIntent, setColonyFocusStage} from '@/client/console/consoleColoniesModel';
import BenefitGlyph from '@/client/components/colonies/BenefitGlyph.vue';
import ColonyFleetIcon from '@/client/components/colonies/ColonyFleetIcon.vue';
import CardLoreAside from '@/client/components/card/CardLoreAside.vue';
import ConsoleWsHead from '@/client/components/console/foundation/ConsoleWsHead.vue';
import ConsoleScrollArea from '@/client/components/console/foundation/ConsoleScrollArea.vue';
import ConsolePlanetDisc from '@/client/components/console/ConsolePlanetDisc.vue';
import ConsoleColonyCitySeat from '@/client/components/console/colonyCity/ConsoleColonyCitySeat.vue';
import {colonyCitySeatView} from '@/client/console/colonyCity/consoleColonyCity';
import PremiumCountGlyph from '@/client/components/premiumCard/PremiumCountGlyph.vue';
import {CountedObjectGlyph} from '@/client/components/premiumCard/premiumCardIcons';
import ConsoleColonyTrackInstrument, {ColonyTrackBonusMath} from '@/client/components/console/ConsoleColonyTrackInstrument.vue';

import {berthBuildBenefit, colonyBerthsOf, nextBuildSlot as nextBuildSlotOf} from '@/client/console/colonyBuild/colonyBerths';
import {vI18n} from '@/client/directives/vDirectives';

type Benefit = {type: ColonyBenefit, quantity: ReadonlyArray<number>, resource?: unknown};
type CardTargetLine = {card: string, iconClass: string, before: number, after: number};

/** One d-pad / stick step of the rules panel (logical px; scaled by the profile). */
const SCROLL_STEP_PX = 140;

defineOptions({name: 'ConsoleColonyInspect'});
const props = defineProps({
  colony: {type: Object as PropType<ColonyModel>, required: true},
  players: {type: Array as PropType<ReadonlyArray<PublicPlayerModel>>, default: () => []},
  viewerColor: {type: String as PropType<Color | undefined>, default: undefined},
  /** The colour of the city a standing «city» door would lay on this tile ('' = no such door / not a candidate). */
  cityProjection: {type: String as PropType<Color | ''>, default: ''},
  /** The viewer's own player id — enables the server target preview. */
  playerId: {type: String, default: ''},
  tradeOffset: {type: Number, default: 0},
  /**
   * A STEP of a workspace (rule 1 — host-agnostic): the shell chrome (the
   * band, the plate, the head, the `con-ws` marker, the motion id) comes
   * off; the composition, the input path and every anchor are untouched.
   */
  embedded: {type: Boolean, default: false},
  /** The crumb root of the STANDALONE host (the journal door). */
  hostRoot: {type: String, default: 'Journal'},
  /** READ-ONLY history (the journal door): no verdict, no target planning
   *  — and no A. The level's income still reads. */
  readonly: {type: Boolean, default: false},
  /** The act A leads to (the workspace door): names the block, picks the reward. */
  actIntent: {type: String as PropType<ColonyFocusIntent>, default: 'trade'},
  /** That act is genuinely offerable HERE (server truth) — INFORMATION, not a gate. */
  actionAvailable: {type: Boolean, default: false},
  /** The honest reason when it is not ('' when available). */
  blockReason: {type: String, default: ''},
  /** That reason's REGISTER (`AvailabilityBlocker.tone`). */
  blockTone: {type: String as PropType<'warning' | 'danger'>, default: 'danger'},
  /** A pick's DISPLAY label («Build» / «Select»), for the verdict. */
  pickLabel: {type: String, default: ''},
});
const emit = defineEmits(['cancel', 'enter']);

const scroll = useTemplateRef<{scrollByPx?: (dy: number) => void}>('scroll');
const preview = ref<ColonyTradePreviewModel | undefined>(undefined);
/** The archive block's settle signal: 0 until the dossier has mounted,
 *  then 1 — the block reveals once, under the entrance's late wave. */
const loreNonce = ref(0);

/** The card resource(s) the tile's card benefits add — the ONE list every glyph on this surface draws (several for the Redux Vesta). */
const cardResourceKinds = computed((): ReadonlyArray<CardResource> => {
  return colonyCardResources(metadata.value);
});
const metadata = computed((): ColonyMetadata => {
  return getColony(props.colony.name);
});
const loreModel = computed((): LoreModel => {
  return buildColonyLoreModel(props.colony.name, translateLore);
});
/** The colony as PRESENTED: a running transaction keeps the committed
 *  track reset frozen (the same helper the tile and the stage read). */
const presented = computed((): ColonyModel => {
  return presentedColonyModel(props.colony);
});
const trackMax = computed((): number => {
  return metadata.value.trade.quantity.length - 1;
});
const markerPosition = computed((): number => {
  return Math.min(presented.value.trackPosition, trackMax.value);
});
const effectivePosition = computed((): number => {
  const offset = props.colony.isActive ? props.tradeOffset : 0;
  return effectiveTradePosition(presented.value, metadata.value, offset);
});
const offsetSteps = computed((): number => {
  return Math.max(0, effectivePosition.value - markerPosition.value);
});
const tradeBenefitNow = computed((): Benefit => {
  const income = tradeBenefitAt(metadata.value, effectivePosition.value);
  return {type: income.type, quantity: metadata.value.trade.quantity, resource: income.resource};
});
/** The FIXED part of the trade income, paid on every trade before the marker's bonus (undefined for a tile without one). */
const tradeFixedBenefit = computed((): Benefit | undefined => {
  const fixed = tradeFixedIncome(metadata.value);
  return fixed === undefined ? undefined : {type: fixed.type, quantity: [fixed.quantity], resource: fixed.resource};
});
/** The berth a build here lands in — the ONE reading (`colonyBerths.nextBuildSlot`), never a clamp. */
const nextBuildSlot = computed((): number => {
  return nextBuildSlotOf(props.colony);
});
/** The bonus that berth pays, resolved for a glyph (a list of one — read with `idx: 0`). */
const nextBuildBenefit = computed((): Benefit => {
  return berthBuildBenefit(metadata.value, nextBuildSlot.value);
});
const colonyBenefit = computed((): Benefit => {
  const c = metadata.value.colony;
  return {type: c.type, quantity: [c.quantity ?? 1], resource: c.resource};
});
const bonusQty = computed((): number => {
  return metadata.value.colony.quantity ?? 1;
});
const owners = computed((): Array<{color: Color, count: number, name: string}> => {
  return colonyOwnerCounts(props.colony).map((owner) => {
    const player = props.players.find((p) => p.color === owner.color);
    return {...owner, name: player !== undefined ? participantDisplayName(player) : owner.color};
  });
});
/** The names seated in the berths (index-aligned with the berths model) — the instrument's prop. */
const ownerNames = computed((): Array<string> => {
  return colonyBerthsOf(props.colony).map((berth) => {
    const color = berth.owner;
    if (color === undefined) {
      return '';
    }
    const player = props.players.find((p) => p.color === color);
    return player !== undefined ? participantDisplayName(player) : color;
  });
});
/** The viewer's own settlements here — each pays the colony bonus. */
const ownColonyCount = computed((): number => {
  if (props.viewerColor === undefined) {
    return 0;
  }
  return props.colony.colonies.filter((c) => c === props.viewerColor).length;
});
/** The multiplier row the instrument draws — the same rule as the stage:
 *  the viewer's own stake when they stand here, else the largest holder;
 *  only when the count genuinely changes the number. */
const bonusMath = computed((): ColonyTrackBonusMath | undefined => {
  const mine = props.viewerColor === undefined ? undefined : owners.value.find((o) => o.color === props.viewerColor);
  const subject = mine ?? [...owners.value].sort((a, b) => b.count - a.count)[0];
  if (subject === undefined || subject.count < 2 || bonusQty.value <= 0) {
    return undefined;
  }
  return {color: subject.color, count: subject.count, total: subject.count * bonusQty.value};
});
const visitorLine = computed((): string => {
  const visitor = props.colony.visitor;
  if (visitor === undefined) {
    return '';
  }
  if (visitor === props.viewerColor) {
    return translateText('Your trade fleet is currently here');
  }
  const player = props.players.find((p) => p.color === visitor);
  if (player !== undefined) {
    return translateTextWithParams('Trade fleet of ${0} is currently here', [participantDisplayName(player)]);
  }
  return translateText('Trade fleet currently here');
});
/** The act block stands on the interactive door always; the journal keeps
 *  the level's income only when the colony is in play (a catalog tile —
 *  not in this game — has no level to read). */
const showAct = computed((): boolean => {
  return !props.readonly || props.colony.isActive || props.colony.colonies.length > 0;
});
/** The counted object of the «on the tile» line — the space city RX08's readings draw. */
const spaceCityGlyph = computed((): CountedObjectGlyph => {
  return {kind: 'tile', tile: 'spaceCity'};
});
/**
 * WHAT LIES ON THE TILE, by name — the city's card and its owner. Read through the seat's own presented
 * reading, so the line appears with the SEATED piece and never before its landing.
 */
const tileOnTile = computed((): {name: string, owner: string} | undefined => {
  const view = colonyCitySeatView(props.colony, undefined);
  if (view.pose !== 'seated') {
    return undefined;
  }
  const player = props.players.find((p) => p.color === view.color);
  return {
    name: translateText(view.card ?? 'City'),
    owner: player !== undefined ? participantDisplayName(player) : '',
  };
});
/**
 * THE COLONY STANDING BEYOND THE PRINTED LIMIT, by its ordinal and its owner — read from the berths model
 * (the first berth that is both beyond the limit and taken). `undefined` on every ordinary tile.
 */
const overLimitFact = computed((): {name: string, owner: string} | undefined => {
  const berth = colonyBerthsOf(props.colony).find((b) => b.overLimit && b.owner !== undefined);
  if (berth === undefined) {
    return undefined;
  }
  const player = props.players.find((p) => p.color === berth.owner);
  return {
    name: translateTextWithParams('Colony no. ${0}', [String(berth.index + 1)]),
    owner: player !== undefined ? participantDisplayName(player) : '',
  };
});
/** The act's NAME on the block («ТОРГОВЛЯ» / «ПОСТРОЙКА» / «РАЗМЕЩЕНИЕ ГОРОДА» / the pick's verb). */
const actTitleKey = computed((): string => {
  if (props.actIntent === 'city') {
    return 'City placement';
  }
  if (props.actIntent === 'build') {
    return 'Construction';
  }
  if (props.actIntent === 'pick' && props.pickLabel !== '') {
    return props.pickLabel;
  }
  return 'Trading';
});
/** The verdict's word when the act IS offerable — the act's own verb. */
const verdictKey = computed((): string => {
  if (props.actIntent === 'city') {
    return 'Can place the city here';
  }
  if (props.actIntent === 'build') {
    return 'Build here';
  }
  if (props.actIntent === 'pick') {
    return props.pickLabel !== '' ? props.pickLabel : 'Can select';
  }
  return 'Trade available';
});
/**
 * WHAT THE PLAYER RECEIVES — the ONE reward derivation every colony
 * surface shares (`tradeOutcome` → `colonyRewardPackage`): the track's
 * income at the level the act reads PLUS the viewer's own settlements'
 * bonuses, merged per type and destination. No payment is chosen yet, so
 * no `current → resulting` is claimed — the stage owns that once a path
 * is dialed. A BUILD reads the placement grant of the next free berth.
 */
const rewardTotals = computed((): ReadonlyArray<RewardTotal> => {
  if (props.actIntent === 'build') {
    const b = metadata.value.build;
    const resource = Array.isArray(b.resource) ? b.resource[nextBuildSlot.value] : b.resource;
    const per = describeBenefit(b.type, buildBenefitAt(metadata.value, nextBuildSlot.value).quantity, typeof resource === 'string' ? resource : undefined, metadata.value);
    if (per === undefined || per.amount <= 0) {
      return [];
    }
    return [{
      key: 'build',
      icon: per.icon,
      ...(per.icons !== undefined ? {icons: per.icons} : {}),
      label: per.label,
      amount: per.amount,
      production: per.production,
      destinationKey: rewardDestinationKey(b.type),
      cardDestination: isCardDestination(b.type),
      ...(isExchange(b.type) ? {exchange: true} : {}),
    }];
  }
  const outcome = tradeOutcome({
    metadata: metadata.value,
    rewardPosition: effectivePosition.value,
    payments: [],
    ownColonyCount: ownColonyCount.value,
    flatBonuses: preview.value?.flatBonuses,
    scaleRating: preview.value?.scaleRating,
    stocks: {},
    production: {},
  });
  return colonyRewardPackage({
    gains: outcome.gains,
    metadata: metadata.value,
    colony: props.colony,
    viewer: props.viewerColor,
  }).totals;
});
/** The follow-ups of the act A leads to (the shared server preview). */
const actFollowUps = computed((): ReadonlyArray<ColonyTradeFollowUpModel> => {
  if (preview.value === undefined) {
    return [];
  }
  return props.actIntent === 'build' ? (preview.value.buildFollowUps ?? []) : preview.value.followUps;
});
/** The card is still the player's to choose: the lines are CANDIDATES — «На карты: … 0 → 2 · … 0 → 2» promised both. */
const cardTargetChosen = computed((): boolean => {
  return actFollowUps.value.some((followUp) => followUp.kind === 'cardTarget' && !followUp.lost && (followUp.pick?.cards.length ?? 0) > 1);
});
/** WHERE a card resource lands — one line per PHYSICAL card, amounts
 *  merged (an income and a bonus aimed at the same card are one row). */
const cardTargetLines = computed((): Array<CardTargetLine> => {
  const lines = new Map<string, CardTargetLine>();
  for (const followUp of actFollowUps.value) {
    if (followUp.kind !== 'cardTarget' || followUp.lost) {
      continue;
    }
    // The unit each card takes: the step's ONE kind, else — a step over
    // several kinds (the Redux Vesta) or any — the card's OWN.
    const namedIcon = followUp.resource?.toString().toLowerCase().replace(/ /g, '-');
    const cards: ReadonlyArray<CardModel> = followUp.pick?.cards ??
      (followUp.auto !== undefined ? [{name: followUp.auto, resources: autoTargetResources(followUp.auto)} as CardModel] : []);
    for (const card of cards) {
      const before = card.resources ?? 0;
      const line = lines.get(card.name);
      const icon = namedIcon ?? getCard(card.name)?.resourceType?.toString().toLowerCase().replace(/ /g, '-');
      const iconClass = icon !== undefined ? iconClassFor(icon) + ' con-colinspect__gain-card-icon' : '';
      if (line === undefined) {
        lines.set(card.name, {card: card.name, iconClass, before, after: before + followUp.amount});
      } else {
        line.after += followUp.amount;
      }
    }
  }
  return [...lines.values()];
});
const lostCount = computed((): number => {
  return actFollowUps.value.filter((f) => f.kind === 'cardTarget' && f.lost).length;
});

/** Localized card name, tolerating a `Name:variant` id (drops the suffix). */
function cardLabel(name: string): string {
  return translateCardName(name);
}
function rewardIconClass(icon: string): string {
  return iconClassFor(icon) + ' con-colinspect__gain-icon';
}
async function loadPreview(): Promise<void> {
  preview.value = undefined;
  if (props.readonly || props.playerId === '') {
    return;
  }
  const previewNow = await fetchColonyTradePreview(props.playerId, props.colony.name as ColonyName);
  if (previewNow !== undefined && previewNow.colonyName === props.colony.name) {
    preview.value = previewNow;
  }
}
function autoTargetResources(cardName: string): number {
  // The auto target is one of the viewer's own tableau cards; its live
  // resource count rides the players model.
  const viewer = props.players.find((p) => p.color === props.viewerColor);
  const card = viewer?.tableau.find((c) => c.name === cardName);
  return card?.resources ?? 0;
}
/** The rules panel's one scroll path (↑/↓ and the right stick alike). */
function scrollRules(dy: number): void {
  const scrollNow = scroll.value ?? undefined;
  scrollNow?.scrollByPx?.(Math.sign(dy) * SCROLL_STEP_PX * conUiScale());
}
/**
 * The pad, while the dossier owns it: ↑/↓ and the right stick scroll the
 * rules panel (a safety net — the composition fits on the TV without
 * one), B leaves (the host decides where to — the grid, or the journal),
 * A goes ON into the act's stage. A is never gated by the dossier: the
 * verdict stands here as information, the stage carries the refusal.
 */
function handleIntent(intent: GamepadIntent): void {
  if (intent.kind === 'scroll') {
    scrollRules(intent.dy);
    return;
  }
  if (intent.kind === 'nav') {
    if (intent.dir === 'up' || intent.dir === 'down') {
      scrollRules(intent.dir === 'down' ? 1 : -1);
    }
    return;
  }
  if (intent.kind !== 'press') {
    return;
  }
  const action = consoleActionOf(intent);
  if (action === 'back') {
    emit('cancel');
    return;
  }
  if (action === 'primary' && !props.readonly) {
    emit('enter');
  }
}

watch(() => props.colony.name, () => {
  loadPreview();
});

onMounted(() => {
  // Hosted: the dossier hands its stage name UP (rule 5 — it never draws
  // its own kicker): «КОЛОНИИ › ЛУНА › ОСМОТР».
  if (props.embedded) {
    setColonyFocusStage('Inspection');
  }
  loadPreview();
  // The archive block reveals once the dossier stands (the entrance's late
  // wave holds the whole lore column until the geometry has stopped).
  void nextTick(() => {
    loreNonce.value = 1;
  });
});
defineExpose({handleIntent});
</script>
