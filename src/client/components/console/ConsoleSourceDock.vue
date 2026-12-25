<template>
  <div ref="root" class="con-src" :class="{
         'con-src--compact': compact,
         'con-src--chip': chip,
         'con-src--plate': plateOnly,
         'con-src--hazard': view.tone === 'hazard',
       }">
    <div v-if="!chip" class="con-src__label">{{ $t('Source') }}</div>

    <!-- `motionAnchor` rides the CARD's own slot, never the dock: a surface
         motion FLIP carries ONE object and scales it uniformly, so the two
         boxes it maps between must BE that object. The dock is a caption plus
         a card inside a column the host may stretch — mapping a hero card onto
         that box lands the picture at a fraction of its size, below where the
         eye left it. `.con-src__card` is the unzoomed tight wrapper of the
         face (the composer's `actcardwrap` idiom), so the two rects differ by
         scale alone. -->
    <div v-if="cardName !== undefined" class="con-src__card" :data-motion-anchor="motionAnchor">
      <Card :card="faceModel ?? {name: cardName}" :key="cardName" />
    </div>

    <!-- A TURMOIL REDUX RESOLUTION is not a project card and must never be
         drawn as one: its own premium face (the parliament family — party
         emblem, code, chairman quest) stands in the very same card slot, so
         the grammar and the position never move; the inspect verb opens the
         resolution inspector, never a card viewer. -->
    <div v-else-if="resolutionVm !== undefined && !chip" class="con-src__card con-src__card--resolution" :data-motion-anchor="motionAnchor">
      <PremiumCard :name="resolutionVm.name" :vmOverride="resolutionVm" :key="resolutionVm.name" inert />
    </div>

    <!-- A MARSBOT BONUS CARD is not a project card and must never be drawn as
         one: it has its own printed identity, and the SHARED `BonusCardFace` is
         the one that already draws it (bot board, turn theater, fullscreen
         inspect). It sits in the very same dock slot as a card face, so the
         grammar and the position never move. -->
    <div v-else-if="bonusCard !== undefined" class="con-src__bonus">
      <BonusCardFace :id="bonusCard.id" :ctx="bonusCard.ctx" :key="bonusCard.id" />
    </div>

    <!-- A non-card source keeps the dock's shape: same label, same slot, a
         plate instead of a card. Never an empty column and never silence.
         The CHIP layout renders this same plate for a CARD source too — one
         line naming it — because a surface with no room for a card face still
         owes the player the answer, and a second visual vocabulary for the
         same sentence is how four of these drifted apart in the first place. -->
    <div v-else class="con-src__plate">
      <span class="con-src__plate-mark" aria-hidden="true">◈</span>
      <span class="con-src__plate-kind">{{ $t(chip ? 'Source' : view.kindKey) }}</span>
      <span v-if="nameText !== ''" class="con-src__plate-sep" aria-hidden="true">·</span>
      <span v-if="nameText !== ''" class="con-src__plate-name">{{ nameText }}</span>
      <!-- A CELL is named by its printed face too — the received-cards scene's grammar (the icons it prints). -->
      <span v-if="cellIcons.length > 0" class="con-src__plate-cell" data-source-cell aria-hidden="true">
        <i v-for="(icon, i) in cellIcons" :key="i" class="con-src__plate-ico resource_icon" :class="icon"></i>
      </span>
      <span v-if="view.code !== undefined && showCardNumber" class="con-src__plate-code" :data-source-code="view.code">{{ view.code }}</span>
    </div>

    <div v-if="view.ruleKey !== undefined && !chip" class="con-src__rule">{{ $t(view.ruleKey) }}</div>

    <!-- WHAT THIS SOURCE PAYS — an optional reading the host hangs under the
         source (a resolution's influence-scaled yield). It belongs to the
         source, not to the decision beside it, so it stands in the dock. -->
    <slot name="under" />
  </div>
</template>

<script setup vapor lang="ts">
/*
 * THE SOURCE DOCK — the console's ONE answer to «почему этот промт пришёл?».
 *
 * Every decision surface that can name an origin renders THIS, so the answer
 * always looks the same and always sits in the same place:
 *
 *   ИСТОЧНИК
 *   [ the real premium card face ]        ← the source IS a card
 *     …or…
 *   [ ◈ КОЛОНИЯ · Ганимед ]              ← the source is not a card
 *
 * Two sizes, one grammar. `full` is for a surface whose SUBJECT is the card
 * (a contextual choice — the decision is about that card). `compact` is for a
 * surface whose subject is something else — a resource dial, a production
 * row, a list — which the card merely PRODUCED; there the card must be
 * recognisable and never out-weigh the thing being answered.
 *
 * It draws NO inspect affordance of its own: the verb lives in the ONE bottom
 * command bar (X on a choice, L3 everywhere else), and a second badge under
 * the art said the same thing in a different word.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
/**
 * Presentation only. WHICH source a prompt has and how to describe it is
 * decided by the pure model (`promptSource.ts`), so this file contains no
 * marker knowledge and no text heuristics — and a new server marker is wired
 * in exactly one place.
 */
import {computed, PropType, useTemplateRef} from 'vue';
import Card from '@/client/components/card/CardFace.vue';
import BonusCardFace from '@/client/components/marsbot/BonusCardFace.vue';
import {BonusCardId} from '@/common/automa/AutomaTypes';
import {BonusCardContext} from '@/common/automa/BonusCardData';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {Message} from '@/common/logs/Message';
import {$t, translateMessage, translateText} from '@/client/directives/i18n';
import {PromptSourceView} from '@/client/console/promptSource';
import PremiumCard from '@/client/components/premiumCard/PremiumCard.vue';
import {PremiumCardVM} from '@/client/components/premiumCard/premiumCardViewModel';
import {resolutionPremiumVmById} from '@/client/components/premiumCard/resolutionPremiumVm';
import {cardNumberDisplayState} from '@/client/components/premiumCard/cardNumberDisplay';
import {BoardName} from '@/common/boards/BoardName';
import {getSpecialCellInfo} from '@/client/components/board/specialCellInfo';

defineOptions({name: 'ConsoleSourceDock'});
const props = defineProps({
  view: {type: Object as PropType<PromptSourceView>, required: true},
  /** The card is CONTEXT, not the subject (a dial / a list / a distribution). */
  compact: {type: Boolean, default: false},
  /**
   * ONE LINE instead of a dock — for a host with no room for a card face
   * (the board's placement-context panel, which is ~17rem wide and already
   * carries a variable-height consequences preview). The card is named, not
   * drawn; the command bar still opens the real face fullscreen.
   */
  chip: {type: Boolean, default: false},
  /**
   * The card as it stands on the table — what lies on it is printed on its face. Without it a source that holds resources reads
   * «0» («a card face needs its live model»). A model of another card is not taken.
   */
  model: {type: Object as PropType<CardModel>, default: undefined},
  /**
   * The surface-motion anchor id (`card:<name>`) this dock's card face
   * ANSWERS TO — set by a host whose card TRAVELS into it from another
   * surface (the Hydronetwork's card-action door). Opt-in: a dock nobody
   * carries into stays unmarked, so no unrelated phase FLIP can claim it.
   */
  motionAnchor: {type: String, default: undefined},
  /**
   * The board in play — lets a CELL source be named by its proper name («Место посадки «Викинга-1»») where the
   * map prints one (`specialCellInfo`). Without it a cell reads by its kind and its printed icons alone.
   */
  boardName: {type: String as PropType<BoardName>, default: undefined},
});

/** The printed catalog number is an opt-in (`cardNumberDisplay.ts`) — the face's stamp and this plate follow one flag. */
const showCardNumber = computed((): boolean => {
  return cardNumberDisplayState.enabled;
});
/** The plate is the CHIP's only body, and a non-card source's always. */
const plateOnly = computed((): boolean => {
  return cardName.value === undefined && bonusCard.value === undefined && (props.chip || resolutionVm.value === undefined);
});
/** The resolution face to draw (Turmoil Redux) — built from the parliament manifest, never a card. */
const resolutionVm = computed((): PremiumCardVM | undefined => {
  return props.view.resolution === undefined ? undefined : resolutionPremiumVmById(props.view.resolution);
});
/** The card face to draw — none in chip mode (it names, never draws). */
const cardName = computed((): CardName | undefined => {
  return props.chip ? undefined : props.view.card;
});
const faceModel = computed((): CardModel | undefined => {
  return props.model?.name === cardName.value ? props.model : undefined;
});
/** The MarsBot bonus card face to draw — same rule as `cardName`. */
const bonusCard = computed((): {id: BonusCardId, ctx: BonusCardContext} | undefined => {
  return props.chip ? undefined : props.view.bonusCard;
});
/** A cell's proper name, when the map prints one (Viking 1, MSL Curiosity) — an English key. */
const cellName = computed((): string | undefined => {
  const cell = props.view.cell;
  return cell === undefined || props.boardName === undefined ? undefined : getSpecialCellInfo(cell.space, props.boardName)?.title;
});
/** The cell's printed icons (`resource_icon--*`), when the source is a cell. */
const cellIcons = computed((): ReadonlyArray<string> => {
  return props.view.cell?.icons ?? [];
});
const nameText = computed((): string => {
  // The chip is ONE line, so its value must always say something: the card
  // when there is one, else the source's own name, else its kind. A chip
  // reading a bare «ИСТОЧНИК» with nothing after it is worse than none.
  const name: string | Message | undefined =
    props.chip && props.view.card !== undefined ? props.view.card : (cellName.value ?? props.view.name);
  if (name === undefined) {
    return props.chip ? translateText(props.view.kindKey) : '';
  }
  return typeof name === 'string' ? translateText(name) : translateMessage(name);
});
// Its root: a host hands the card standing in it to the viewer as the zoom's physical origin (components/rootEl.ts).
const root = useTemplateRef<HTMLElement>('root');
defineExpose({rootEl: root});
</script>
