<template>
  <span class="action-effect-chip"
        :class="['action-effect-chip--' + effect.direction, {
          'action-effect-chip--insufficient': shortfall,
          'action-effect-chip--noeffect': noEffect,
          'action-effect-chip--steady': vpSteady,
          'action-effect-chip--skipped': skipped,
          'action-effect-chip--danger': danger && !shortfall,
          'action-effect-chip--bare': iconClass === '' && !isVictoryPoints,
          'action-effect-chip--timeline': moves !== undefined,
          'action-effect-chip--implied': effect.implied === true,
          'action-effect-chip--diverted': diverted || vetoed,
          'action-effect-chip--diverted-lost': diverted && effect.diverted?.lost === true,
          'action-effect-chip--vetoed': vetoed,
          'action-effect-chip--discounted': discount !== undefined,
          'premium-tooltip': vetoed,
        }]"
        :data-diverted="diverted ? effect.diverted?.data : undefined"
        :data-chip-pool="promise['data-chip-pool']" :data-chip-now="promise['data-chip-now']" :data-chip-then="promise['data-chip-then']"
        :data-chip-step="promise['data-chip-step']"
        :data-vetoed="vetoed ? effect.vetoed?.steps : undefined"
        :data-veto-source="vetoed ? vetoSource : undefined"
        :data-hint="vetoed ? vetoedHint : undefined">
    <!-- The icon is ALWAYS a real sprite (including `tr` → tr.png and `cards` →
         card.png, via iconClassFor) — never a drawn glyph, so it matches the game art.
         A few effects have NO honest single sprite (the Ares penalty lets the player
         pick WHICH production to lose); those drop the box rather than reserve an
         empty 22px hole. -->
    <!-- VICTORY POINTS carry their identity as TYPE, not art: the game draws them
         as the card's own printed badge, and there is no inline sprite for them
         (the colony trade panel already answers TR the same way). The badge is
         not decoration — it must survive `noEffect`, which REPLACES the note, or
         a capped reading renders as a bare «1 → 1 · нет эффекта» with no word
         about WHAT did not change. -->
    <span v-if="isVictoryPoints" class="action-effect-chip__vp" v-i18n>VP</span>
    <!-- A PRODUCTION reads in the face's own print (2026-10-25 — the owner's «производство» running out of its tile):
         the resource on the riveted bronze plate every card prints, never the resource plus a word. A pool the server
         leaves open («lower ANY production») is the printed «?» on the same plate. The plate IS the pool — the note's
         word goes (it answered «which pool» and the plate answers it in the game's own language). -->
    <span v-else-if="productionPlate" class="action-effect-chip__prod" data-chip-prod :data-chip-prod-icon="wildProduction ? 'wild' : effect.icon" aria-hidden="true">
      <img v-if="wildProduction" class="action-effect-chip__icon action-effect-chip__icon--wild" :src="wildUrl" alt="" draggable="false" />
      <!-- …of ONE of several kinds, the player's choice (the Industrialists: M€ or energy) — every kind on the one plate. -->
      <template v-else-if="kindIcons.length > 1">
        <template v-for="(cls, i) in kindIcons" :key="i">
          <span v-if="i > 0" class="action-effect-chip__kinds-sep">/</span>
          <span class="action-effect-chip__icon" :class="cls"></span>
        </template>
      </template>
      <span v-else class="action-effect-chip__icon" :class="iconClass"></span>
    </span>
    <!-- ONE unit of one of SEVERAL kinds (TRP8: «1 mech OR fighter to a card» — `effect.icons`): every kind's sprite in
         one chip, joined by «/». One unit lands, so the kinds share one amount — never two chips that read as a sum. -->
    <span v-else-if="kindIcons.length > 1" class="action-effect-chip__kinds" data-chip-kinds aria-hidden="true">
      <template v-for="(cls, i) in kindIcons" :key="i">
        <span v-if="i > 0" class="action-effect-chip__kinds-sep">/</span>
        <span class="action-effect-chip__icon" :class="cls"></span>
      </template>
    </span>
    <span v-else-if="iconClass !== ''" class="action-effect-chip__icon" :class="iconClass" aria-hidden="true"></span>

    <span class="action-effect-chip__value">
      <!-- Unaffordable cost → "have / need" so the shortfall is explicit. -->
      <template v-if="shortfall">
        <span class="action-effect-chip__cur">{{ effect.current }}</span>
        <span class="action-effect-chip__sep" aria-hidden="true">/</span>
        <span class="action-effect-chip__need">{{ effect.amount }}{{ unit }}</span>
      </template>
      <!-- A DISCOUNTED PRICE (P89 · SP1a — `effect.printed`): the price itself reads «printed → paid»; the wallet's own
           «current → resulting» is the rail's. -->
      <template v-else-if="discount !== undefined">
        <span class="action-effect-chip__cur action-effect-chip__printed" data-chip-printed>{{ effect.printed }}</span>
        <span class="action-effect-chip__arrow" aria-hidden="true">→</span>
        <span class="action-effect-chip__res" data-chip-paid>{{ effect.amount }}</span>
      </template>
      <!-- Points that do NOT move yet: the count once, and the note says how far the next one is — «0 → 0» under «You will
           receive», as loud as the real «1 → 2» beside it, was a change that is none. -->
      <span v-else-if="vpSteady" class="action-effect-chip__res" data-chip-steady>{{ effect.resulting }}</span>
      <template v-else-if="hasDelta">
        <span class="action-effect-chip__cur">{{ effect.current }}{{ unit }}</span>
        <span class="action-effect-chip__arrow" aria-hidden="true">→</span>
        <span class="action-effect-chip__res">{{ effect.resulting }}{{ unit }}</span>
      </template>
      <span v-else class="action-effect-chip__amount">{{ sign }}{{ effect.amount }}{{ unit }}</span>
    </span>

    <!-- …and its DISCOUNT as the standard projects' capsule (`.pcard__cost-delta` language): absolutely positioned on
         the chip's corner — zero row growth, nothing at zero discount. -->
    <span v-if="discount !== undefined" class="action-effect-chip__delta" data-chip-discount :data-chip-discount-n="discount"
          :aria-label="$t('Discount')">−{{ discount }}</span>

    <!-- A TIMELINE on one pool (TR28: «+1 here, then −2 here») — the pool's start and end above, its MOVEMENTS
         here, in order, each in its own direction's colour: two movements read as two, never as a bare net. -->
    <span v-if="moves !== undefined" class="action-effect-chip__moves">
      <span v-for="(m, i) in moves" :key="i" class="action-effect-chip__move"
            :class="m < 0 ? 'action-effect-chip__move--out' : 'action-effect-chip__move--in'">{{ m < 0 ? '−' : '+' }}{{ Math.abs(m) }}</span>
    </span>

    <!-- The note and "no effect" are BOTH shown: they answer different
         questions (WHICH pool this touches vs whether it moves). The note used
         to be replaced, which made a zero PRODUCTION chip indistinguishable
         from a zero STOCK chip of the same resource — the same hazard the VP
         badge above is spelled out for. -->
    <!-- A note with PARAMS is a sentence about this chip's number (TR42: «2 набора по 5 РТ сверх 20» on the
         Agenda chip — why the walk is this long); a plain note is vocabulary («на эту карту»). -->
    <span v-if="effect.note && !productionPlate" class="action-effect-chip__note" :class="{'action-effect-chip__note--sentence': effect.noteParams !== undefined}" v-i18n="effect.noteParams">{{ effect.note }}</span>
    <span v-if="noEffect" class="action-effect-chip__note action-effect-chip__note--noeffect" v-i18n>no effect</span>
    <!-- THE DOOR NAMED IN ADVANCE (P89 · ledger EE): a Venus step that reaches a bonus cell of the alternative board says
         so on its own chip — the setup, the play sheet and the standard projects read one fact (`altVenusBonus`, the
         engine's arithmetic). The bonus is the player's CHOICE, so no resource chip is promised — only the next stage. -->
    <span v-if="effect.altVenusBonus !== undefined" class="action-effect-chip__note action-effect-chip__note--sentence"
          data-chip-venus-bonus :data-chip-venus-bonus-wild="effect.altVenusBonus.wild ? '' : undefined">› {{ $t('Venus bonus') }}</span>
    <!-- A UNIT A LAW REPLACES (Turmoil Redux RX35 — `effect.diverted`): the printed value stays, STRUCK in the Reds'
         own red (never a grey «disabled»), and the tail says what it becomes — «→ +N [data]» on one of the player's
         cards, or the loss when none can take it. The law is named in the hint; the state reads by weight and the
         strike, never by colour alone. -->
    <span v-if="diverted" class="action-effect-chip__diverted premium-tooltip" :data-hint="divertedHint" data-chip-diverted>
      <span class="action-effect-chip__diverted-arrow" aria-hidden="true">→</span>
      <span class="action-effect-chip__diverted-amount">+{{ effect.diverted?.data }}</span>
      <span class="action-effect-chip__icon action-effect-chip__diverted-icon" :class="divertedIconClass" aria-hidden="true"></span>
      <span v-if="effect.diverted?.lost === true" class="action-effect-chip__note action-effect-chip__note--sentence action-effect-chip__diverted-lost" v-i18n>no card can hold it</span>
    </span>
    <!-- A VP reading short of the next threshold: the resource still lands — a neutral fact, never «no effect». The
         server's note says how many more buy the point; a reading without one still names itself. -->
    <span v-else-if="vpSteady && !effect.note" class="action-effect-chip__note action-effect-chip__note--sentence" data-chip-vp-steady v-i18n>VP unchanged</span>

    <!-- A FILTERED DRAW's RULE (PL-021) — «+3 взять | без меток [P̸][M̸][A̸]»: the
         server's search descriptor, behind its own hairline like the basis.
         The SAME rendering the reveal's summary and the discard viewer use. -->
    <span v-if="effect.search !== undefined" class="action-effect-chip__search">
      <ConsoleDrawSearchRule :search="effect.search" />
    </span>

    <!-- A DRAW THAT KEEPS FEWER THAN IT TURNS OVER (TR46 — «X cards from the
         deck, take 1, discard the rest»): the chip's amount is what lands in the
         hand; this segment names how many leave the deck and how many go to the
         discard pile — the rest's fate is said before the press. -->
    <span v-if="effect.look !== undefined" class="action-effect-chip__note action-effect-chip__note--sentence action-effect-chip__look" data-chip-look
          v-i18n="lookParams">of ${0} turned over · ${1} to the discard</span>

    <!-- Variable-amount BASIS — "why is it this much": the live count of each
         counted entity (e.g. Cities on Mars: 3). It comes LAST, behind its own
         hairline: the chip states the change first and the reason after, so the
         count never lands in the middle of the reading («0 → 0 производство ·
         без эффекта | Метки соперников: 0»). It is also what makes a ZERO
         legible rather than baffling — the answer to the question a bare 0 asks. -->
    <span v-if="basisTerms.length > 0 && !basisInStrip" class="action-effect-chip__basis">
      <span v-for="(b, i) in basisTerms" :key="i" class="action-effect-chip__basis-term">
        <span class="action-effect-chip__basis-label" v-i18n>{{ b.label }}</span>
        <!-- The counted TAG as its own icon: one label per SCOPE instead of one
             per tag, and no translation can get the tag's name wrong. -->
        <span v-if="b.tag !== undefined" class="resource-tag action-effect-chip__basis-tag"
              :class="'tag-' + b.tag" aria-hidden="true"></span>
        <span class="action-effect-chip__basis-sep" aria-hidden="true">:</span>
        <span class="action-effect-chip__basis-count">{{ b.count }}</span>
      </span>
    </span>
  </span>
</template>

<script setup vapor lang="ts">
/*
 * One premium cost/gain chip for an action's preview: an icon + a
 * `current → resulting` readout (or a signed amount when there's no single pool
 * to track). Colour conveys direction — amber for a cost, mint for a gain — so
 * the player reads "what changes, and to what value" at a glance, BEFORE they
 * confirm. Used in the action confirmation modal (branch options + summary).
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, PropType} from 'vue';
import {ActionEffect, ActionEffectBasis} from '@/common/models/ActionPreviewModel';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {wildIconUrl} from '@/client/components/premiumCard/premiumCardIcons';
import {chipPromiseOf, divertedChip, gainHasNoEffect, vetoedChip, victoryPointsSteady} from '@/client/components/actions/actionEffectReading';
import {promiseAttrs} from '@/client/components/actions/poolPromise';
import {getResolution} from '@/client/parliament/ClientParliamentManifest';
import {CARD_SKIP_CHIP_HINT, RatingRefusalSource, ratingRefusalSourceOf} from '@/client/console/ratingRefusal';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';
import {vI18n} from '@/client/directives/vDirectives';
import ConsoleDrawSearchRule from '@/client/components/console/foundation/ConsoleDrawSearchRule.vue';

defineOptions({name: 'ActionEffectChip'});
const props = defineProps({
  effect: {
    type: Object as PropType<ActionEffect>,
    required: true,
  },
  // This chip describes an effect that will NOT happen (no valid target) — it is
  // shown INSIDE a warning block purely to name the magnitude that is lost. Muted
  // + struck through so it can never be misread as something that applies.
  skipped: {
    type: Boolean,
    default: false,
  },
  // The chip speaks of the VIEWER's own pools (another player's share of a reaction does not) — its figures are a promise
  // the display-truth witness may hold to the server's word (`poolPromise.ts`).
  own: {
    type: Boolean,
    default: true,
  },
  // The hosting row is DANGER-severity (a forced, unavoidable loss). The chip
  // takes the row's red so the two read as one statement — an amber "cost" chip
  // under a red title read as a second, milder fact.
  danger: {
    type: Boolean,
    default: false,
  },
  // The pool's MOVEMENTS, in order (signed) — the chip reads a timeline on one pool rather than one change.
  moves: {
    type: Array as PropType<ReadonlyArray<number>>,
    default: undefined,
  },
  // The chip's basis is READ by a «ПОЧЕМУ» strip beside it (TR45 — a counted play's composition): the chip states the
  // change and the strip says why, so the pill would say the same count twice. The data is untouched.
  basisInStrip: {
    type: Boolean,
    default: false,
  },
});

const iconClass = computed((): string => {
  return iconClassFor(props.effect.icon);
});
/** The «of N turned over · M to the discard» numbers of a draw that keeps fewer than it turns over (none otherwise). */
const lookParams = computed((): Array<string> => {
  const look = props.effect.look;
  return look === undefined ? [] : [String(look.revealed), String(look.revealed - look.keep)];
});
/** The sprites of a unit of one of SEVERAL kinds (`effect.icons`), in the declared order; [] for the one-icon chip. */
const kindIcons = computed((): ReadonlyArray<string> => {
  return (props.effect.icons ?? []).map((icon) => iconClassFor(icon)).filter((cls) => cls !== '');
});
/** A production change (the server's `note: 'production'`) — drawn on the printed bronze plate. */
const productionPlate = computed((): boolean => {
  return props.effect.note === 'production' && props.effect.icon !== 'vp';
});
/** «ANY production» — the server names no single pool (`resources`), or nothing the sprite set can draw. */
const wildProduction = computed((): boolean => {
  return productionPlate.value && (props.effect.icon === 'resources' || props.effect.icon === 'production' || iconClass.value === '');
});
const wildUrl = computed((): string => {
  return wildIconUrl();
});
/** The unit is REPLACED by a standing law (RX35): struck, with the data it becomes beside it. */
const diverted = computed((): boolean => {
  return divertedChip(props.effect);
});
/**
 * The RATING is REFUSED by a standing law (RX42 UNMI Veto — the seat is first by terraform rating): struck in the
 * same register as a replaced unit, NO tail (nothing stands in its place), the law and the steps in the hint.
 */
const vetoed = computed((): boolean => {
  return vetoedChip(props.effect);
});
/** WHO refuses the rating — a law (RX42) or a card's standing skip (P57); the hint and `data-veto-source` read it. */
const vetoSource = computed((): RatingRefusalSource => {
  return ratingRefusalSourceOf(props.effect.vetoed);
});
const vetoedHint = computed((): string => {
  const mark = props.effect.vetoed;
  if (mark === undefined) {
    return '';
  }
  // A CARD's skip (P57 Preservation Program): the card named, the first raise of the generation — never the law's words.
  if (mark.card !== undefined) {
    return translateTextWithParams(CARD_SKIP_CHIP_HINT, [translateText(mark.card), String(mark.steps)]);
  }
  const law = getResolution(mark.resolution ?? '')?.text.name ?? mark.resolution ?? '';
  return translateTextWithParams('Vetoed by ${0}: your terraform rating is the highest — ${1} TR not gained', [translateTextWithParams(law, []), String(mark.steps)]);
});
/** The hint names the LAW (the manifest's own name, never the catalog id) and the data. */
const divertedHint = computed((): string => {
  const mark = props.effect.diverted;
  if (mark === undefined) {
    return '';
  }
  const law = getResolution(mark.resolution)?.text.name ?? mark.resolution;
  return translateTextWithParams(mark.lost === true ?
    'Replaced by ${0}: ${1} data — no card of yours can hold it' :
    'Replaced by ${0}: ${1} data on one of your cards', [translateTextWithParams(law, []), String(mark.data)]);
});
/** The data sprite of the struck chip's tail — what the replaced unit becomes. */
const divertedIconClass = computed((): string => {
  return iconClassFor('data');
});
/** A VP reading — rendered as a typographic badge, never a sprite. */
const isVictoryPoints = computed((): boolean => {
  return props.effect.icon === 'vp';
});
/** The discount a DISCOUNTED price wears (`printed − amount`, both the server's) — `undefined` without one. */
const discount = computed((): number | undefined => {
  const printed = props.effect.printed;
  return printed !== undefined && printed > props.effect.amount && props.effect.direction === 'cost' ? printed - props.effect.amount : undefined;
});
const basisTerms = computed((): ReadonlyArray<ActionEffectBasis> => {
  return props.effect.basis ?? [];
});
const hasDelta = computed((): boolean => {
  return props.effect.current !== undefined && props.effect.resulting !== undefined;
});
// An unaffordable cost (you have fewer than the amount required) — shown as
// "have / need" in an insufficient (red) style. Only ever true on a branch
// the server already marked unavailable.
// A pool that may legally go NEGATIVE (M€ production) carries its unclamped
// `resulting` — the builder's own statement that the move is legal — so
// «0 → −1» is not a shortfall; a clamped `resulting` (or none) still is.
const shortfall = computed((): boolean => {
  return props.moves === undefined && props.effect.direction === 'cost' &&
    props.effect.current !== undefined &&
    props.effect.current < props.effect.amount &&
    props.effect.resulting !== props.effect.current - props.effect.amount;
});
// A gain that changes nothing — because the pool is already capped (raising a
// maxed global parameter) or because the amount itself counted to zero (a
// "per X" reward on a board with no X). Shown muted with a "no effect" note.
// The POOL-LESS form ("+N to a card", "draw N") has no `current` to compare,
// so a zero amount is the only signal it has. A VP reading is never «no
// effect» (`actionEffectReading.ts`): the resource still lands.
const noEffect = computed((): boolean => {
  return props.moves === undefined && gainHasNoEffect(props.effect);
});
// What this chip promises, as a figure that can be checked (`chipPromiseOf`) — an effect that will NOT happen, or a price
// the player cannot pay, promises nothing.
const promise = computed((): Record<string, string | number | undefined> => {
  return props.skipped || shortfall.value || !props.own ? {} : promiseAttrs(chipPromiseOf(props.effect));
});
// A VP reading short of the next threshold — the neutral register.
const vpSteady = computed((): boolean => {
  return props.moves === undefined && victoryPointsSteady(props.effect);
});
const unit = computed((): string => {
  return props.effect.unit ?? '';
});
const sign = computed((): string => {
  return props.effect.direction === 'cost' ? '−' : '+';
});
</script>

<style scoped lang="less">
/*
 * SIZED BY ITSELF, for the couch: the type is the console's token, every part of the chip is counted in it (em). In pixels of the
 * desktop the chip was right only on the screens a list named (`console.less` § the effect chip) — the next host painted a rule
 * at 11 px of a 4K screen (the start's first action, «со значком аэростата», 2026-12-25).
 */
.action-effect-chip--discounted { position: relative; }
/* The discount capsule — the premium face's `.pcard__cost-delta` (dark pill, gold-deep hairline, mint figure), docked
   on the chip's upper-right corner. Material, never light (invariant 15). */
.action-effect-chip__delta {
  position: absolute;
  top: -.8em;
  right: -.6em;
  height: 1.45em;
  padding: 0 .5em;
  line-height: 1.3em;
  font-size: .8em;
  border-radius: .75em;
  background: rgba(8, 14, 11, 0.92);
  border: .05rem solid #8a6a24;
  color: #7de0a8;
  white-space: nowrap;
  pointer-events: none;
}
.action-effect-chip {
  display: inline-flex;
  align-items: center;
  gap: .35em;
  padding: .35em .75em .35em .47em;
  border-radius: 49.95rem;
  border: .05rem solid var(--chip-rim);
  background: var(--chip-bg);
  font-size: var(--con-chip-fs, .85rem);
  line-height: 1;
  white-space: nowrap;

  --chip-rim: rgba(120, 200, 255, 0.28);
  --chip-bg: rgba(22, 44, 64, 0.55);
  --chip-accent: #bfe6ff;

  &--gain {
    --chip-rim: rgba(110, 235, 180, 0.45);
    --chip-bg: rgba(20, 54, 44, 0.5);
    --chip-accent: #8ff0c4;
  }
  &--cost {
    --chip-rim: rgba(255, 196, 120, 0.5);
    --chip-bg: rgba(58, 42, 22, 0.5);
    --chip-accent: #ffce92;
  }
  // Unaffordable cost — a stronger red so the shortfall reads as a blocker.
  &--insufficient {
    --chip-rim: rgba(255, 120, 110, 0.6);
    --chip-bg: rgba(62, 26, 24, 0.55);
    --chip-accent: #ff9f96;
  }
  // A FORCED loss the player cannot plan around (the Ares hazard-adjacency
  // production penalty). Same red as the unaffordable case — it is blocker-grade
  // news, and its row title is already red.
  &--danger {
    --chip-rim: rgba(255, 120, 110, 0.6);
    --chip-bg: rgba(62, 26, 24, 0.55);
    --chip-accent: #ff9f96;
  }
  // A TIMELINE on one pool: neither a gain nor a cost as a whole — the neutral rim; its moves carry the colours.
  &--timeline {
    --chip-rim: rgba(120, 200, 255, 0.42);
    --chip-bg: rgba(22, 44, 64, 0.55);
    --chip-accent: #bfe6ff;
  }
  // No sprite → no reserved icon box, so the pill stays symmetric.
  &--bare {
    padding-left: .75em;
  }
  // A chip that RESTATES a step another chip of the row already pays — a scale step's own TR drawn after the scale
  // (PL-147): the quiet voice. Same chassis and baseline, a dimmer rim and glass, so the eye reads the scale first and
  // the rating as its consequence — never as a second thing the card adds.
  &--implied {
    --chip-rim: rgba(110, 235, 180, 0.24);
    --chip-bg: rgba(20, 54, 44, 0.3);
    --chip-accent: #9fdcc0;
  }
  // A VP reading that waits for the next threshold (VP 2 → 2): NEUTRAL steel — neither the mint of a gain (nothing
  // is scored yet) nor the muted «no effect» (the resource still lands). Its note says how many more buy the point.
  &--steady {
    --chip-rim: rgba(190, 210, 230, 0.36);
    --chip-bg: rgba(26, 36, 48, 0.55);
    --chip-accent: #dfe7f0;
  }
  // A UNIT A LAW REPLACES (RX35): the chip keeps its own gain glass — data still lands — but the printed VALUE is
  // struck in the Reds' red (the party's own emblem language, never a grey «disabled»), and the tail carries the
  // data. The state survives desaturation by the strike and the tail's weight, never by the red alone.
  &--diverted {
    --chip-rim: rgba(255, 128, 118, 0.55);
    --chip-bg: rgba(52, 26, 30, 0.5);

    .action-effect-chip__value {
      text-decoration: line-through;
      text-decoration-thickness: .12em;
      text-decoration-color: rgba(255, 96, 84, 0.95);
      opacity: 0.78;
    }
  }
  // …and when no card can take the data: the tail reads the loss, the tail's data is struck too.
  &--diverted-lost {
    .action-effect-chip__diverted-amount {
      text-decoration: line-through;
      text-decoration-color: rgba(255, 96, 84, 0.95);
    }
  }
  // No-op gain (capped at max) — muted, so it reads as "this won't do anything".
  &--noeffect {
    opacity: 0.62;
    filter: saturate(0.55);
  }
  // A SKIPPED effect (shown inside a warning): amber rim to match the warning
  // block, desaturated, and the value struck through — it names what is lost, so
  // it must never read as an applied change.
  &--skipped {
    --chip-rim: rgba(240, 184, 106, 0.5);
    --chip-bg: rgba(58, 42, 22, 0.42);
    --chip-accent: #f4d3a6;
    filter: saturate(0.7);

    .action-effect-chip__value {
      text-decoration: line-through;
      text-decoration-thickness: .07em;
      text-decoration-color: rgba(240, 184, 106, 0.75);
    }
  }
}

.action-effect-chip__icon {
  flex: 0 0 auto;
  width: 1.55em;
  height: 1.55em;
  background-size: contain;
  background-repeat: no-repeat;
  background-position: center;
  /* Normalise the three sprite families to a single box (mirrors
     .modal-input__option-icon) so resource / param / card-resource icons align. */
  transform: scale(1);
}

// SEVERAL KINDS of one unit («[mech] / [fighter]») — the sprites side by side at the chip's own icon size, the slash
// in the chip's muted text voice: one reading, one amount after it.
.action-effect-chip__kinds {
  display: inline-flex;
  align-items: center;
  gap: .15em;
  flex: 0 0 auto;
}
.action-effect-chip__kinds-sep {
  opacity: 0.7;
  font-weight: 600;
}

// THE PRODUCTION PLATE — the face's own riveted bronze frame (`.pcard-prod`, the palette's hero plate), the resource
// inside it a step smaller: «[▣ M€] 5 → 7» reads «M€ production 5 → 7» in the card's print, with no word to run out of
// the box. The «?» of «any production» sits on the same plate.
.action-effect-chip__prod {
  position: relative;
  flex: 0 0 auto;
  display: inline-flex;
  isolation: isolate;
  /* The PLATE IS A BACKING, never a box: the chip's line is laid out by the ICON (whatever size the host gives it), so
     a chip with a plate is exactly as tall as its neighbours; the plate paints behind it and the resource sits a step
     smaller on it (a transform — no layout). */
  &::before {
    content: '';
    position: absolute;
    inset: -.06em;
    z-index: -1;
    border-radius: .25em;
    background:
      radial-gradient(circle at .2em .2em, rgba(255, 235, 200, 0.5) 0 .055em, transparent .085em),
      radial-gradient(circle at calc(100% - .2em) .2em, rgba(255, 235, 200, 0.5) 0 .055em, transparent .085em),
      radial-gradient(circle at .2em calc(100% - .2em), rgba(255, 235, 200, 0.5) 0 .055em, transparent .085em),
      radial-gradient(circle at calc(100% - .2em) calc(100% - .2em), rgba(255, 235, 200, 0.5) 0 .055em, transparent .085em),
      linear-gradient(180deg, #7c5c3b 0%, #5d4128 55%, #47301c 100%);
    box-shadow:
      inset 0 0 0 .06em #2e1e10,
      inset 0 .06em 0 rgba(255, 235, 200, 0.28),
      inset 0 -.13em .2em rgba(20, 12, 5, 0.55);
  }
  > .action-effect-chip__icon { transform: scale(0.74); }
  > .action-effect-chip__icon--wild { object-fit: contain; }
}

// The REPLACEMENT tail («→ +N [data]») — the chip's brightest voice: the data is what the player gets.
.action-effect-chip__diverted {
  display: inline-flex;
  align-items: center;
  gap: .3em;
  margin-left: .15em;
  padding-left: .45em;
  border-left: .05rem solid rgba(255, 128, 118, 0.35);
  color: #ffd0c8;
  font-weight: 700;
}
.action-effect-chip__diverted-arrow {
  opacity: 0.75;
}
.action-effect-chip__diverted-icon {
  width: 1.45em;
  height: 1.45em;
}
.action-effect-chip__diverted-lost {
  font-weight: 500;
  color: #f4d3a6;
}

// The VP identity as type rather than art (see the template note). Sized to the
// icon box so a row mixing sprite chips and this one keeps ONE baseline, and
// tinted from the chip's own accent so gain / no-effect / skipped all carry it
// without a second colour rule.
.action-effect-chip__vp {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.3em;
  height: 2.3em;
  padding: 0 .35em;
  border-radius: .45em;
  border: .05rem solid var(--chip-rim);
  font-size: .66em;
  font-weight: 800;
  letter-spacing: 0.04em;
  color: var(--chip-accent);
}

.action-effect-chip__value {
  display: inline-flex;
  align-items: center;
  gap: .35em;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
.action-effect-chip__cur { color: rgba(220, 236, 247, 0.72); }
.action-effect-chip__arrow { color: var(--chip-accent); font-weight: 700; }
.action-effect-chip__res { color: var(--chip-accent); }
.action-effect-chip__amount { color: var(--chip-accent); }
.action-effect-chip__sep { color: rgba(220, 236, 247, 0.5); font-weight: 700; }
.action-effect-chip__need { color: var(--chip-accent); }

.action-effect-chip__moves {
  display: inline-flex;
  align-items: center;
  gap: .3em;
  padding-left: .45em;
  border-left: .05rem solid var(--chip-rim);
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  font-size: 1em;
}
.action-effect-chip__move--in { color: #8ff0c4; }
.action-effect-chip__move--out { color: #ffce92; }

.action-effect-chip__note {
  font-size: .82em;
  letter-spacing: 0.02em;
  text-transform: lowercase;
  color: rgba(180, 210, 230, 0.6);
}
/* A SENTENCE about the chip's number (TR42: «2 набора по 5 РТ сверх 20») keeps its own case — lowercasing it
   printed «рт», and an abbreviation is not vocabulary. */
.action-effect-chip__note--sentence {
  text-transform: none;
}

/* Variable-amount basis ("Cities on Mars: 3") — a quiet pill inside the chip,
   set off by a hairline so it reads as the reason for the amount. Several terms
   («Cities: 2 · Colonies: 1») share the one pill, separated by a middle dot. */
.action-effect-chip__basis {
  display: inline-flex;
  align-items: center;
  gap: .35em;
  padding-left: .6em;
  margin-left: .08em;
  border-left: .05rem solid var(--chip-rim);
  font-size: .82em;
  font-variant-numeric: tabular-nums;
  color: rgba(200, 224, 240, 0.66);
}
/* (In em: at 3 px of the couch's 4K the count stood against its colon — «делегатами:0». The colon belongs to its word.) */
.action-effect-chip__basis-term {
  display: inline-flex;
  align-items: center;
  gap: .3em;

  & + & {
    padding-left: .4em;
    &::before {
      content: '·';
      padding-right: .35em;
      opacity: 0.55;
    }
  }
}
.action-effect-chip__basis-label { letter-spacing: 0.01em; }
/* The counted tag, sized down to the basis line — the global `.resource-tag`
   is a 30px card badge with a card-face margin, neither of which belongs here. */
.action-effect-chip__basis-tag {
  width: 1.35em;
  height: 1.35em;
  background-size: 1.55em 1.55em;
  background-position: -.1em -.1em;
  line-height: 1.15em;
  margin-bottom: 0;
  box-shadow: none;
  vertical-align: middle;
}
.action-effect-chip__basis-sep { margin-left: -.25em; opacity: 0.6; }
/* The search rule — set off by the same hairline as the basis: the chip states
   the draw first, then WHAT the deck is searched for. */
.action-effect-chip__search {
  display: inline-flex;
  align-items: center;
  padding-left: .6em;
  margin-left: .08em;
  border-left: .05rem solid var(--chip-rim);
  font-size: .82em;
  color: rgba(200, 224, 240, 0.66);
}
/* The look — a NOTE sentence (so every host's note scale reaches it — a px size of its own read as a speck on the TV
   hero), behind the same hairline as the basis: the draw first, then how many it turned over. */
.action-effect-chip__look {
  display: inline-flex;
  align-items: center;
  padding-left: .6em;
  margin-left: .08em;
  border-left: .05rem solid var(--chip-rim);
  font-variant-numeric: tabular-nums;
  color: rgba(200, 224, 240, 0.78);
}
.action-effect-chip__basis-count {
  font-weight: 700;
  color: var(--chip-accent);
}
/* "no effect" sits AFTER the pool note, so it needs its own quieter voice —
   the note says WHAT this touches, this says that it does not move. */
.action-effect-chip__note--noeffect {
  font-style: italic;
  opacity: 0.85;
}
</style>
