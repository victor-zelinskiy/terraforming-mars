<template>
  <div class="con-pseal"
       :class="[
         'con-pseal--' + size,
         state !== undefined ? 'con-pseal--' + state.kind : '',
         state !== undefined ? 'con-pseal--tone-' + state.tone : '',
         {
           'con-pseal--held': state?.held === true,
           'con-pseal--focus': focused,
           'con-pseal--dim': state !== undefined && !state.held && state.kind === 'absent',
           'con-pseal--used': actionState?.kind === 'used',
           'con-pseal--allied': state?.ring === 'allied',
           'con-pseal--long-name': longName,
         },
         roll !== '' ? 'con-pseal--roll-' + roll : '',
       ]"
       :style="sealStyle"
       :data-party="party"
       :data-pseal-ring="state?.ring"
       :data-pseal-ally="state?.ally?.badge"
       :data-pseal-ally-partner="state?.ally?.partner"
       :data-pseal-roll="roll !== '' ? roll : undefined">
    <div class="con-pseal__seal">
      <span class="con-pseal__ring" aria-hidden="true"></span>
      <img class="con-pseal__emblem" :src="emblemUrl" alt="" />
      <!-- THE ALLIANCE BADGE (TR62 Tharsis Alliance) — on the seals of BOTH parties of the pair: two interlocked links in
           the seal's lower-left corner, the action badge's mirror. `dormant` (the pair stands, the partner does not) is
           an outline; `active` (the alliance holds) is lit gold. Absolute in the seal's own box: it moves nothing, it
           rides with the seal to the dais and into the vote, and it is never a focus stop. -->
      <span v-if="state?.ally !== undefined" class="con-pseal__ally" :class="'con-pseal__ally--' + state.ally.badge" aria-hidden="true"></span>
      <!-- THE BANNER CUBES (Septem Tribus:redux — a seat's cube on this party's banner = the party's EFFECT for that seat):
           one inset socket per seat in the seal's lower-RIGHT corner (the alliance badge's mirror), each holding the
           seat's own cube — a player's colour appears only as a cube. Absolute in the seal's box: it moves nothing, it
           rides the medallion everywhere. Material only (an inset hairline, no halo — invariant 15). A cube whose
           landing is still in the air (the first action, the sitting's beat) is held back until its flight touches down. -->
      <span v-if="shownBannerCubes.length > 0 || bannerGhost !== undefined" class="con-pseal__banner" :data-pseal-banner="shownBannerCubes.join(' ')" aria-hidden="true">
        <span v-for="color in shownBannerCubes" :key="color" class="con-pseal__banner-socket" :data-banner-cube="color" :class="{'con-pseal__banner-socket--landed': justLanded(color)}" @animationend="onSeated(color)">
          <PlayerCube :color="color" :size="14" :glow="false" :shadow="false" />
        </span>
        <!-- THE GHOST (the banner mode's cursor): the viewer's cube as it WILL stand — a dashed contour, a pale cube; the
             arriving-place grammar, never a light. -->
        <span v-if="bannerGhost !== undefined" class="con-pseal__banner-socket con-pseal__banner-socket--ghost" data-banner-cube-ghost>
          <PlayerCube :color="bannerGhost" :size="14" :glow="false" :shadow="false" />
        </span>
      </span>
    </div>
    <div class="con-pseal__head">
      <span class="con-pseal__name" :class="{'con-pseal__name--long': longName}" :data-pseal-name-long="longName ? 'true' : undefined">{{ $t(partyNameKey(party)) }}</span>
      <!-- THE ACTION BADGE — one object, five states told by FORM, never colour alone:
           available (a lit plate) · not now (yours, a solid ring — wait for your turn) ·
           blocked (yours, a rule refuses — the ✕ seal) · used (the ✓ seal) ·
           no access (not yours — a dashed ghost). The bolt is an SVG on
           `currentColor`: the old ⚡ emoji ignored the state's colour. -->
      <span v-if="actionState !== undefined && actionState.kind !== 'none'"
            class="con-pseal__action"
            :class="'con-pseal__action--' + actionState.kind"
            :data-action-state="actionState.kind"
            aria-hidden="true">
        <svg class="con-pseal__action-bolt" viewBox="0 0 16 16"><path d="M9.6 1 3.4 9.1h3.9L6.2 15l6.4-8.4H8.6z" fill="currentColor" /></svg>
        <span v-if="actionState.kind === 'used'" class="con-pseal__action-mark">✓</span>
        <span v-else-if="actionState.kind === 'blocked'" class="con-pseal__action-mark con-pseal__action-mark--blocked">✕</span>
      </span>
    </div>
    <!-- THE CONTEXT LINE (the `aside` size): what the party's effect means
         for the resolution on the stage — a condition or a standing fact,
         translated by the host. -->
    <div v-if="note !== undefined" class="con-pseal__note">{{ note }}</div>
    <!-- THE MECHANIC — the plate's centre, the readable object. -->
    <ConsolePartyFormula v-if="formula" class="con-pseal__formula" :party="party" :size="size === 'tile' ? 'compact' : 'wide'" :dim="state !== undefined && !state.held" />
    <!-- THE FOOT — the viewer's relation to the party in the fewest marks:
         the delegate places (the viewer's OWN cubes; hollow = still needed)
         with the count, ONE short word only where a word says more than the
         places (ruling / held), and POPULAR SUPPORT closing the line: three
         places, a steel cube per neutral delegate waiting for the party's
         next resolution. A party outside the vote states nothing — the dim
         ring is its state. -->
    <!-- While the plaque is FOCUSED and its action cannot be taken, the foot
         says the ONE reason instead of the state (the ring and the badge keep
         saying the state) — the reason stands where the eye already is, and
         the row never reserves an empty line for it. -->
    <div v-if="state !== undefined" class="con-pseal__state" :class="['con-pseal__state--' + state.tone, {'con-pseal__state--reason': reason !== ''}]" :data-state-kind="state.kind">
      <!-- THE SUPPORT-AREA MODE (TR12 «САНКЦИИ») takes the same reserved row: a candidate reads what the press
           leaves in its area («3 → 0»), a refused one its ONE reason — the server's own row, nothing computed. -->
      <span v-if="pick !== undefined" class="con-pseal__pick" :class="{'con-pseal__pick--refused': !pick.available}"
            data-pseal-pick :data-pick-available="pick.available ? '' : undefined">
        <template v-if="pick.available"><b>{{ pick.current }}</b><span class="con-pseal__pick-arrow" aria-hidden="true">→</span><b>{{ pick.resulting }}</b></template>
        <template v-else>{{ $t(pickRefusal) }}</template>
      </span>
      <span v-if="pick === undefined && reason !== ''" class="con-pseal__reason" :class="'con-pseal__reason--' + reasonTone" data-pseal-reason>{{ reason }}</span>
      <!-- THE THRESHOLD PLACES are the PRINTED two, always in the flow; a place past the viewer's OWN threshold
           (a card lowered it — TR36 «Место в совете») is VOID: hidden, its room kept, so the law changing under a
           standing cube lights the place and moves nothing (the support sockets' own idiom). The count reads the
           viewer's threshold — «1/1», never «1/2» — beside a single live place. -->
      <span v-if="pick === undefined && reason === '' && showPlaces && viewerColor !== undefined" class="con-pseal__places" :data-pseal-places="liveCount" :data-pseal-count="Math.min(state?.delegates ?? 0, liveCount) + '/' + liveCount" aria-hidden="true">
        <span v-for="n in placesCount" :key="n" class="con-pseal__place"
              :class="{'con-pseal__place--on': n <= (state?.delegates ?? 0) && n <= liveCount, 'con-pseal__place--void': n > liveCount, 'con-pseal__place--ally': state?.ring === 'allied' && n <= liveCount}"
              :data-pseal-place="n" :data-pseal-place-void="n > liveCount ? '' : undefined">
          <PlayerDelegate v-if="n <= (state?.delegates ?? 0) && n <= liveCount" :color="viewerColor" :glow="false" />
        </span>
        <!-- THE BORROWED RING (TR62): both arcs lit in the PARTNER's accent, the link at the seam — the effect and the
             cards are the viewer's through the other party, never by cubes of their own and never by the crown. -->
        <span v-if="state?.ring === 'allied'" class="con-pseal__ring-link" data-pseal-ring-link aria-hidden="true"></span>
        <!-- «Зал» v7: the MEDALLION sizes read the places alone (the digits are the dossier's). -->
        <span v-if="size !== 'row' && size !== 'ruler'" class="con-pseal__places-count">{{ Math.min(state?.delegates ?? 0, liveCount) }}/{{ liveCount }}</span>
      </span>
      <!-- The held WORD enters as a phrase when it ARRIVES on a standing tile (a one-shot on its own node — the node is keyed on
           its text; a tile mounted already holding plays nothing): the moment the effect becomes the viewer's is read, not blinked. -->
      <span v-if="pick === undefined && reason === '' && stateText !== ''" :key="stateText" class="con-pseal__state-text" :class="{'con-pseal__state-text--held': state?.held === true && heldAtMount === false}">{{ stateText }}</span>
      <!-- POPULAR SUPPORT — three places, ALWAYS reserved (v3 В3): a socket that appears when the first
           cube lands would make the arrival its own layout jump. Empty sockets read as empty sockets; the
           landing socket answers ONCE, on contact (`--landed`, the director adds it at the touchdown).
           …AND THE RULING PARTY'S EMPTY PLACES CAN NEVER FILL. Nothing pays a party that rules by an
           ENACTED CARD for as long as it rules — an empty socket there promises something that cannot
           happen, which is v4 §2.5 («0/2» стояло на месте правителя) all over again. So its EMPTY places
           are VOID and stay IN THE FLOW (`voidEmpty`, `visibility` per place): the ruler's plaque must
           keep the row's height, that being the condition of the physical swap (v3–v5). The proof, over
           every place support can be paid (`grantSupport` in the phase, a card's grant):
             ① the first wave skips it — it is represented by the card in ENACTED;
             ② the second wave skips it — it pays the area's UNENACTED cards, and the deal never puts a
                card of the enacted party (nor a second card of any party) into the area (`dealSlot` in
                `ParliamentPhase.ts`, the rule stated in `ResolutionCatalog.ts`; guarded by
                `ParliamentPhase.spec.ts` § ПРАВИТЕЛЬ БЕЗ ПОДДЕРЖКИ);
             ③ a card pays the party of a resolution IN the area (TR03 Political Donation) — never the
                ruler's, whose card is never there.
           …BUT A STANDING CUBE IS A FACT AND IS ALWAYS DRAWN. Only the deal of the party's next card takes
           a stock (`moveSupportToSlot`), so a stock the card of ③ paid to a resolution that then WON
           rides into the government with its tile and waits there for the refresh after the party steps
           down (`PoliticalDonation.spec.ts` § rule 5 across the sittings). Hiding it was three neutral
           delegates gone from the supply with nowhere to see them; drawn, they travel with the tile in
           the swap and later leave its sockets for the party's fresh card like any other stock. Without
           a card of ③ the stock is zero and the whole block is void (`data-support-void`).
           THE ONE PARTY THAT RULES WITHOUT AN ENACTED CARD is the starting-rule Greens of generation 1
           (rulebook p.8: an empty ENACTED slot). The rule is the CARD's, not the office's: the support
           step pays every party «not present on any card in the Voting Area or Enacted slot» (p.11), and
           a printed slot is not a card — so once a fourth party's resolution can leave the Greens out of
           the generation-1 area, the server pays them as absent while they still rule. Their plaque
           therefore KEEPS its empty sockets in the government (`rulesByCard` false — the host reads it
           off the enacted card, lagging the swap exactly as `ruling` does), and the sitting's support
           wave lands there. -->
      <ConsoleSupportPlaces v-if="support !== undefined"
                            :filled="support" :outgoing="supportOutgoing" :counted="supportCounted" :voidEmpty="ruling && rulesByCard"
                            :data-support="support" :data-parl-support="party"
                            :data-support-void="ruling && rulesByCard && support <= 0 ? '' : undefined" />
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * THE PARTY PLAQUE (Turmoil Redux) — the ONE visual family of a party, in
 * four sizes. A party is not a project card: it has no cost, no art window
 * and no play; what identifies it is its SEAL (the emblem), and what matters
 * about it is its printed MECHANIC and its STATE for the viewer. So the
 * plaque is a dark alloy plate with ONE anatomy in every size:
 *
 *   ┌──────────────────────────────────┐
 *   │ (seal)  NAME              [act]  │   the seal with its STATE RING, the
 *   │                                  │   name in bright tracked caps, the
 *   │       [ mechanic module ]        │   action's badge; the MECHANIC owns
 *   │                                  │   the plate's centre at reading
 *   │ ○○ 1/2 · state       [support]   │   size; the foot is the viewer's
 *   └──────────────────────────────────┘   compact state + popular support.
 *
 * Three facts about the viewer are three DIFFERENT objects, never a row of
 * look-alike dots: ACCESS BY DELEGATES is the mint ring + the viewer's own
 * cubes in the two places of the threshold; POPULAR SUPPORT is the steel
 * neutral cubes in the party's three places; a USED ACTION is the action
 * badge itself, stamped. Colour discipline: the party's ACCENT is a
 * material (the plate's seam, the seal's rim); the STATE colours are the
 * console's (gold / mint / cyan); a PLAYER's colour appears only as a cube.
 * A party the viewer does NOT hold keeps its mechanic READABLE — the state
 * is what dims (ring, foot), never the formula.
 *
 *   · `tile` — the Parliament's parties row (the mechanic in the centre);
 *   · `hero` — the action composer's source column;
 *   · `aside` — the party BESIDE a resolution in the fullscreen inspector:
 *     the tile's anatomy at reading size (rem-authored like the tile), the
 *     viewer's state replaced by ONE context line the host hands in
 *     (`note` — «if enacted, every player gets its effect»): the personal
 *     access is the footer's, never repeated on the plate.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {partyNameKey} from '@/client/console/parliament/partyNames';
import {computed, onMounted, PropType, ref} from 'vue';
import {Color} from '@/common/Color';
import {ReduxParty} from '@/common/parliament/ParliamentTypes';
import ConsolePartyFormula from '@/client/components/console/parliament/ConsolePartyFormula.vue';
import ConsoleSupportPlaces from '@/client/components/console/parliament/ConsoleSupportPlaces.vue';
import PlayerDelegate from '@/client/components/playerToken/PlayerDelegate.vue';
import PlayerCube from '@/client/components/PlayerCube.vue';
import {bannerCubeJustLanded, bannerCubesShown, forgetBannerCubeLanding} from '@/client/console/parliament/bannerCubeScene';
import {partyAccent, partyEmblemUrl} from '@/client/components/premiumCard/partyEmblems';
import {PARTY_EFFECT_PLACES, PartyActionStateVm, PartyStateVm} from '@/client/console/parliament/consoleParliamentModel';
import {$t, translateText, translateTextWithParams} from '@/client/directives/i18n';

/**
 * `row` and `ruler` are the MEDALLION sizes of «Зал» v7 (the overview's party object: the seal, the name, the
 * viewer's places, the support — no formula, the dossier prints it); `tile` was the plaque row of v2–v6 and
 * stays for the playground; `hero` / `aside` are the dossier's faces (the fullscreen subject and every card slot wear the
 * party's CHARTER — `PremiumPartyFace`, 2026-10-25).
 */
export type PartyPlaqueSize = 'tile' | 'hero' | 'aside' | 'row' | 'ruler';

/** The seal name's LENGTH TIER: a word longer than this (11 letters — «Марс вперёд» wraps by its space) is a long word. */
const PSEAL_NAME_LONG_WORD = 11;

defineOptions({name: 'ConsolePartyPlaque'});
const props = defineProps({
  party: {type: String as PropType<ReduxParty>, required: true},
  /** The seats whose cube stands on this party's BANNER (Septem Tribus:redux — `ParliamentPartyVm.bannerCubes`). */
  bannerCubes: {type: Array as PropType<ReadonlyArray<Color>>, default: () => []},
  /** The banner mode's GHOST — the viewer's cube as it will stand here (Septem Tribus:redux's pick, before A). */
  bannerGhost: {type: String as PropType<Color | undefined>, default: undefined},
  size: {type: String as PropType<PartyPlaqueSize>, default: 'tile'},
  /** The viewer's access state (undefined = a plain identity plaque). */
  state: {type: Object as PropType<PartyStateVm | undefined>, default: undefined},
  /** The party action's state for the viewer (undefined = not shown). */
  actionState: {type: Object as PropType<PartyActionStateVm | undefined>, default: undefined},
  /** Popular support (0–3); undefined hides the places. */
  support: {type: Number as PropType<number | undefined>, default: undefined},
  /** The viewer's colour — their own delegate cubes in the threshold places. */
  viewerColor: {type: String as PropType<Color | undefined>, default: undefined},
  /** Draw the printed mechanic module. */
  formula: {type: Boolean, default: true},
  focused: {type: Boolean, default: false},
  /** ONE translated context line under the name (the `aside` size) — undefined draws none. */
  note: {type: String as PropType<string | undefined>, default: undefined},
  /** The ONE translated reason the party's action cannot be taken right now (the focused tile's foot); '' draws the state. */
  reason: {type: String, default: ''},
  reasonTone: {type: String as PropType<'dim' | 'warn'>, default: 'dim'},
  /**
   * This tile WEARS the ruler's state: it is the ruling party's, so its state row says «правит» instead
   * of an access counter (v4 §2.5) and its EMPTY support sockets are void (they could never fill). During
   * the government's swap this deliberately lags the tile's PLACE by the length of the flight — the host
   * passes «the ruler as settled», so a plaque changes state in the frame it arrives, never in flight.
   */
  ruling: {type: Boolean, default: false},
  /**
   * The ruler's state is BY AN ENACTED CARD — its empty sockets are void (nothing can pay it while it
   * rules; a stock a card paid before it came to power stays drawn). False for the one ruler without a
   * card, generation 1's starting-rule Greens, whose empty sockets stay drawn in the government. Read
   * with `ruling`, lagging the swap the same way.
   */
  rulesByCard: {type: Boolean, default: true},
  /**
   * THE ROLL CALL's status for this party while the support scene runs (v3 В3; `SupportStatus`, '' outside it) — Парламент
   * v8 Р2: a MARK on the seal (`con-pseal--roll-*`), never a phrase in the foot; the foot keeps its live content.
   */
  roll: {type: String, default: ''},
  /**
   * THE SUPPORT-AREA MODE's reading of this plaque (TR12): what the pick leaves in its area — or its ONE
   * refusal — in the state row; undefined outside the mode.
   */
  pick: {type: Object as PropType<{current: number, resulting: number, available: boolean, reason?: string} | undefined>, default: undefined},
  /** …and how many of its standing cubes the press under the cursor would send away (outlines on the places). */
  supportOutgoing: {type: Number, default: 0},
  /** THE RECOUNT'S MARKS on this plaque's places (TR31): the first N standing cubes counted so far. */
  supportCounted: {type: Number, default: 0},
});

/** Was the effect the viewer's when this tile MOUNTED? The held word's entry plays only for a change the tile witnessed. */
const heldAtMount = ref<boolean | undefined>(undefined);
/** The banner's cubes as drawn: the table's, minus one whose landing is still in the air (`bannerCubeScene`). */
/** The refusal on the plaque's one reserved row: an empty area in ONE word (the two lines of «Область пуста» lost the first
 *  to the row's top on the couch's 4K) — the panel beside the list says the sentence for the party under the cursor. */
const EMPTY_AREA = 'The support area is empty';
const pickRefusal = computed((): string => {
  const why = props.pick?.reason ?? EMPTY_AREA;
  return why === EMPTY_AREA ? 'Empty' : why;
});
const shownBannerCubes = computed((): Array<Color> => {
  return bannerCubesShown(props.party, props.bannerCubes);
});
const accent = computed((): string => {
  return partyAccent(props.party);
});
/**
 * THE NAME IS ONE LONG WORD (the length tier of the seal's name — «ИНДУСТРИАЛИСТЫ», «Industrialists»): a word does
 * not wrap, so the ruler's seat (as wide as its seal plus two lines of a SHORT name — the stability law: one box for
 * whoever rules) cannot hold it at the name's size, and an ancestor cut it («…ДУСТРИАЛИСТЫ» on the dais, PL-801).
 * Such a word takes the tier's tighter size instead — read off the TRANSLATED name's longest word, never a party.
 */
const longName = computed((): boolean => {
  const words = translateText(partyNameKey(props.party)).split(/\s+/);
  return words.some((word) => word.length > PSEAL_NAME_LONG_WORD);
});
/** The party's accent — and, under an alliance (TR62), the PARTNER's for the borrowed ring and the badge. */
const sealStyle = computed((): Record<string, string> => {
  const partner = props.state?.ally?.partner;
  return partner === undefined ? {'--parl-accent': accent.value} : {'--parl-accent': accent.value, '--pseal-ally-accent': partyAccent(partner)};
});
const emblemUrl = computed((): string => {
  return partyEmblemUrl(props.party);
});
/** The threshold places show while the party is IN the vote and the effect is not yet the viewer's by other means. */
const showPlaces = computed((): boolean => {
  const state = props.state;
  // A tile STANDING IN THE GOVERNMENT is the ruling party's: its state is «правит» and its support
  // sockets, never the access counter of an opposition tile (v4 §2.5 — «0/2» стояло на месте правителя).
  return !props.ruling && state !== undefined && (state.kind === 'progress' || state.kind === 'in-area' || state.kind === 'delegates' || state.kind === 'alliance');
});
/** The PRINTED places (always drawn, in the flow). */
const placesCount = PARTY_EFFECT_PLACES;
/** …and how many of them are LIVE for this viewer — the state's own threshold (the model's number, never a constant here). */
const liveCount = computed((): number => {
  return Math.max(1, Math.min(PARTY_EFFECT_PLACES, props.state?.effectDelegates ?? PARTY_EFFECT_PLACES));
});
/**
 * ONE short word where a word says more than the places: the ruling
 * party, a held effect. A party in the vote is said by its places and
 * their count alone; a party outside the vote says nothing (its dim ring
 * is the state) — the fewest marks a glance can read.
 */
const stateText = computed((): string => {
  const state = props.state;
  if (state === undefined) {
    return '';
  }
  switch (state.kind) {
  // «ПРАВИТ» alone: the government block beside the tile already names the basis («СТАРТОВОЕ ПРАВИЛО» /
  // the enacted card) — saying it twice on one screen was registry row R-03.
  case 'ruling-default': return translateText('Ruling');
  case 'ruling': return translateText('Ruling');
  // The same word order as the voting columns' «ЭФФЕКТ ВАШ» (glossary §3, R-04) — the keys' RU line.
  // «Зал» v7: a MEDALLION row says «yours» by its mint ring, its plate and its filled places — the words stay
  // for the plaque's larger sizes (the dossier, the composer) and for the reading line.
  case 'delegates': return props.size === 'row' ? '' : translateText('Your effect');
  case 'granted': return props.size === 'row' ? '' : translateText(state.label);
  // TR62 — the BORROWED effect: the row says it by its ring (the partner's accent, the link); the larger faces name the partner.
  case 'alliance': return props.size === 'row' ? '' : translateTextWithParams(state.label, [...state.params]);
  default: return '';
  }
});
/** The socket's ONE answer on the touchdown of a cube that just flew in (a one-shot, never a standing state). */
function justLanded(color: Color): boolean {
  return bannerCubeJustLanded(props.party, color);
}
function onSeated(color: Color): void {
  forgetBannerCubeLanding(props.party, color);
}

onMounted(() => {
  heldAtMount.value = props.state?.held === true;
});
</script>
