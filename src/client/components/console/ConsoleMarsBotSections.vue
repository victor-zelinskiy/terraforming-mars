<template>
  <div v-if="mode === 'botScreen'" ref="hub" class="con-botscr" :class="{'con-botscr--wide': extraPlates > 0}" :data-botscr-extras="extraPlates" data-botscr-fit="0">
    <section v-if="automa.corporation !== undefined" class="con-botscr__plate con-botscr__plate--corp con-info__block--botcorp">
      <h3 class="con-botscr__kicker">{{ $t(holdings.length > 0 ? 'Corporations' : 'Corporation') }}</h3>
      <div class="con-botscr__corpface">
        <MarsBotCorpFace :id="automa.corporation.id" :resources="automa.corporation.resources"
                         :resource="automa.corporation.resource" compact />
      </div>
      <!-- THE FURTHER CORPORATIONS (campaign): in a campaign the bot reads as one more player, so its holdings stand
           here as plain corporation faces — how they act differently is told by their rules, on inspection. -->
      <div v-if="holdings.length > 0" class="con-botscr__portfolio" data-bot-portfolio>
        <div class="con-botscr__holdings">
          <div v-for="h in holdings" :key="h.id" class="con-botscr__holding" :data-holding="h.id">
            <div class="con-botscr__holdface"><MarsBotCorpFace :id="h.id" compact /></div>
          </div>
        </div>
      </div>
      <span class="con-botscr__difficulty">{{ $t(difficultyLabel) }}</span>
      <p v-for="(body, i) in bodyOf('difficulty')" :key="i" class="con-botscr__prose" v-i18n>{{ body }}</p>
      <p v-for="(body, i) in bodyOf('clock')" :key="'c' + i" class="con-botscr__prose con-botscr__prose--warn" v-i18n>{{ body }}</p>
    </section>
    <section v-else class="con-botscr__plate con-botscr__plate--corp">
      <h3 class="con-botscr__kicker">{{ $t('Difficulty') }}</h3>
      <span class="con-botscr__difficulty">{{ $t(difficultyLabel) }}</span>
      <p v-for="(body, i) in bodyOf('difficulty')" :key="i" class="con-botscr__prose" v-i18n>{{ body }}</p>
      <p v-for="(body, i) in bodyOf('clock')" :key="'c' + i" class="con-botscr__prose con-botscr__prose--warn" v-i18n>{{ body }}</p>
    </section>

    <section class="con-botscr__plate con-botscr__plate--decks">
      <h3 class="con-botscr__kicker">{{ $t('Decks') }}</h3>
      <div class="con-botscr__objects">
        <span class="con-botscr__pile" data-bot-pile="action">
          <span class="con-botscr__backs" :class="{'con-botscr__backs--empty': automa.actionDeckSize === 0}" aria-hidden="true"><span></span><span></span><span></span></span>
          <b class="con-botscr__count">{{ automa.actionDeckSize }}</b>
          <span class="con-botscr__objlabel">{{ $t('Action deck') }}</span>
        </span>
        <span class="con-botscr__pile" data-bot-pile="bonus">
          <span class="con-botscr__backs" :class="{'con-botscr__backs--empty': automa.bonusDeckSize === 0}" aria-hidden="true"><span></span><span></span><span></span></span>
          <b class="con-botscr__count">{{ automa.bonusDeckSize }}</b>
          <span class="con-botscr__objlabel">{{ $t('Bonus deck') }}</span>
        </span>
      </div>
      <p v-for="(body, i) in bodyOf('actionDeck')" :key="i" class="con-botscr__prose" v-i18n>{{ body }}</p>
    </section>

    <!-- The two deep references — the focus ring's entries (the cursor's ring is the plate's own layer). -->
    <section class="con-botscr__plate con-botscr__plate--bonus con-botscr__entry"
             :class="{'con-botscr__entry--focused': focus === 'botBonus'}"
             data-bot-entry="botBonus">
      <h3 class="con-botscr__kicker">{{ $t('Bonus cards') }}</h3>
      <div class="con-botscr__objects">
        <span v-if="automa.recurringBonusCards.length > 0" class="con-botscr__token" data-bot-pile="recurring">
          <b class="con-botscr__count con-botscr__count--accent">{{ automa.recurringBonusCards.length }}</b>
          <span class="con-botscr__objlabel">{{ $t('Recurring') }}</span>
        </span>
        <span class="con-botscr__token" data-bot-pile="discard">
          <b class="con-botscr__count">{{ automa.bonusDiscard.length }}</b>
          <span class="con-botscr__objlabel">{{ $t('Discard pile') }}</span>
        </span>
        <span class="con-botscr__token" data-bot-pile="destroyed">
          <b class="con-botscr__count con-botscr__count--loss">{{ automa.destroyedBonusCards.length }}</b>
          <span class="con-botscr__objlabel">{{ $t('Destroyed cards') }}</span>
        </span>
      </div>
      <p v-for="(body, i) in bodyOf('bonusDeck')" :key="i" class="con-botscr__prose" v-i18n>{{ body }}</p>
    </section>

    <section class="con-botscr__plate con-botscr__plate--board con-botscr__entry"
             :class="{'con-botscr__entry--focused': focus === 'botBoard'}"
             data-bot-entry="botBoard">
      <h3 class="con-botscr__kicker">{{ $t('MarsBot board') }}</h3>
      <!-- The door's object: the printed board itself, in miniature (inert — the board's own screen is one A away). -->
      <div class="con-botscr__minboard" aria-hidden="true">
        <div class="con-botscr__minboard-scale">
          <MarsBotTracks :tracks="automa.tracks" :botColor="bot.color" :corporation="automa.corporation" :thresholds="automa.thresholds ?? []" :tokens="automa.tokens" />
        </div>
      </div>
      <p class="con-botscr__prose con-botscr__prose--door">{{ $t('The printed tracks, the cube and the teaching notes') }}</p>
    </section>

    <section class="con-botscr__plate con-botscr__plate--scoring">
      <h3 class="con-botscr__kicker">{{ $t('MarsBot scoring') }}</h3>
      <div class="con-botscr__objects">
        <span v-if="mcRate > 0" class="con-botscr__token" data-bot-ladder>
          <b class="con-botscr__count">{{ mcRate }}<i class="con-botscr__mc resource_icon resource_icon--megacredits" aria-hidden="true"></i></b>
          <span class="con-botscr__objlabel">{{ $t('M€ per VP at game end') }}</span>
        </span>
        <span v-if="automa.floaters > 0" class="con-botscr__token">
          <b class="con-botscr__count">{{ automa.floaters }}</b>
          <span class="con-botscr__objlabel">{{ $t('Floaters') }}</span>
        </span>
      </div>
      <p v-for="(body, i) in bodyOf('scoring')" :key="'s' + i" class="con-botscr__prose" v-i18n>{{ body }}</p>
    </section>

    <!-- A RANDOM milestone / award set: what the set changed on the bot's mat and in its placements — the server's
         briefing, one sentence each (docs/claude/marsbot-dynamic-ma-framework.md). -->
    <section v-if="(automa.briefing ?? []).length > 0" class="con-botscr__plate con-botscr__plate--extra" data-bot-briefing>
      <h3 class="con-botscr__kicker">{{ $t('The set of this game') }}</h3>
      <p v-for="(line, i) in automa.briefing" :key="'b' + i" class="con-botscr__prose">{{ briefingText(line) }}</p>
    </section>

    <section v-if="hasSection('shipping')" class="con-botscr__plate con-botscr__plate--extra">
      <h3 class="con-botscr__kicker">{{ $t('Shipping storage') }}</h3>
      <div v-if="storageEntries.length > 0 || (automa.tradeFleets ?? 1) > 1 || automa.secondFleetUnlocked" class="con-botscr__objects">
        <span v-for="s in storageEntries" :key="s.colony" class="con-botscr__token">
          <b class="con-botscr__count">{{ s.count }}</b>
          <span class="con-botscr__objlabel">{{ $t(s.colony) }}</span>
        </span>
        <span v-if="(automa.tradeFleets ?? 1) > 1 || automa.secondFleetUnlocked" class="con-botscr__token">
          <b class="con-botscr__count">{{ automa.tradeFleets ?? 2 }}</b>
          <span class="con-botscr__objlabel">{{ $t('Trade fleets') }}</span>
        </span>
      </div>
      <p v-for="(body, i) in bodyOf('shipping')" :key="i" class="con-botscr__prose" v-i18n>{{ body }}</p>
    </section>

    <section v-if="hasSection('hydronetwork')" class="con-botscr__plate con-botscr__plate--extra">
      <h3 class="con-botscr__kicker">{{ $t('Hydronetwork') }}</h3>
      <p v-for="(body, i) in bodyOf('hydronetwork')" :key="i" class="con-botscr__prose" v-i18n>{{ body }}</p>
    </section>
  </div>

  <div v-else-if="mode === 'botBoard'" class="con-botboard">
    <!-- ── «ПЛАНШЕТ БОТА» — the printed board at the SCENE's scale (its px-authored mat rides `zoom × --con-ui-scale`,
         the console's scale model for embedded px content) + the cube legend, and the three rules that READ this board
         (its turn, the trackers, the failed action) beside it. A nested route of «Экран бота»: B returns to the hub. -->
    <div class="con-botboard__stage">
      <MarsBotTracks :tracks="automa.tracks" :botColor="bot.color" :corporation="automa.corporation" :thresholds="automa.thresholds ?? []" :tokens="automa.tokens" large />
    </div>
    <div class="con-botboard__legend con-bot__legend">{{ $t('The frame marks the current position; ✕ marks regressed spaces whose action will not trigger again') }}</div>
    <div class="mb-guide con-botboard__guide">
      <div v-for="section in boardGuide" :key="section.id" class="con-botboard__rule" :data-guide="section.id">
        <h4 class="con-botscr__kicker con-botboard__ruletitle">
          <span class="con-botboard__glyph" aria-hidden="true">{{ section.glyph }}</span>
          <span v-i18n>{{ section.title }}</span>
        </h4>
        <p v-for="(body, i) in section.body" :key="i" class="con-botscr__prose" v-i18n>{{ body }}</p>
      </div>
    </div>
  </div>

  <div v-else-if="mode === 'botBonus'" ref="bonus" class="con-botbonus" :data-bonus-piles="bonusPiles.length" :style="{'--bonus-cols': bonusColumns}">
    <!-- ── «БОНУСНЫЕ КАРТЫ» — the open bonus piles as PILES (a nested route): the recurring cards (when the corporation
         has them), the discard, the destroyed — each a column with its rule; an empty pile is a composed object (its
         outline and one word), never a bare line. The faces are the SHARED `BonusCardFace` (px-authored, `zoom ×
         --con-ui-scale`). -->
    <section v-for="pile in bonusPiles" :key="pile.key" class="con-botbonus__pile" :data-bonus-pile="pile.key">
      <h4 class="con-botscr__kicker">{{ $t(pile.title) }} <b class="con-botbonus__count">{{ pile.ids.length }}</b></h4>
      <p class="con-botscr__prose">{{ $t(pile.note) }}</p>
      <div v-if="pile.ids.length === 0" class="con-botbonus__void">
        <span class="con-botbonus__outline" aria-hidden="true"></span>
        <span class="con-botbonus__voidline">{{ $t('Empty') }}</span>
      </div>
      <div v-else class="con-botbonus__faces" :data-faces="pile.ids.length">
        <BonusCardFace v-for="id in pile.ids" :key="id" :id="id" :ctx="ctx" large :destroyed="pile.key === 'destroyed'" />
      </div>
    </section>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * ── «ЭКРАН БОТА» — the bot's internals HUB, as a DOSSIER (the Information polish of 2026-10-19): every rule
 * stands WITH ITS OBJECT. One plate per thing the algorithm plays with — the corporation (and the difficulty that
 * bends it), the two decks, the bonus piles (a door), the printed board (a door, its miniature on the plate), the
 * scoring (the M€ → VP ladder and the clock), the shipping storage and the Hydronetwork when this game has them —
 * each plate its objects at the scene's scale and, under them, its paragraph of the SHARED teaching layer
 * (`marsBotGuide`, the desktop's own text). The plates are a grid solved to the opening: nothing scrolls, nothing
 * stands outside its plate. The two doors are the hub's focus ring — A descends, B returns here.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {Message} from '@/common/logs/Message';
import {$t, translateMessage} from '@/client/directives/i18n';
/**
 * «ЭКРАН БОТА» + its two nested routes — the MarsBot internals of the
 * console Information workspace. The participant SUMMARY shows the bot as
 * one more player at the table; THIS surface is where its machinery lives:
 * decks, discard/reshuffle, storage exchange, the M€→VP ladder, the
 * difficulty clause, the printed board and the open bonus piles.
 *
 * Bonus cards render through the SHARED `BonusCardFace` — the effect lines
 * are already resolved for THIS game's expansion set; the teaching blocks
 * come from the SHARED `marsBotGuide`, so console and desktop explain the
 * bot identically. Read-only public data; input routing stays in
 * ConsoleShell and button hints stay in the one command bar.
 */
import {computed, markRaw, onBeforeUnmount, onMounted, onUpdated, PropType, useTemplateRef} from 'vue';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {MarsBotModel} from '@/common/models/MarsBotModel';
import {BotScreenEntry} from '@/client/console/infoRoute';
import {GuideSection, MarsBotGuideContext, marsBotGuide} from '@/client/components/marsbot/marsBotGuide';
import {DIFFICULTY_LABEL} from '@/client/components/marsbot/marsBotView';
import MarsBotTracks from '@/client/components/marsbot/MarsBotTracks.vue';
import BonusCardFace from '@/client/components/marsbot/BonusCardFace.vue';
import MarsBotCorpFace from '@/client/components/marsbot/MarsBotCorpFace.vue';
import {BonusCardId, MarsBotCorpId} from '@/common/automa/AutomaTypes';
import {vI18n} from '@/client/directives/vDirectives';

/** The teaching sections that read the printed board (their home is the board's own screen). */
const BOARD_RULES: ReadonlyArray<string> = ['turn', 'tracks', 'failed'];
/** The prose's steps down the type ladder before the hub gives up fitting (secondary → caption → floor). */
const HUB_FIT_LEVELS = 2;
/** The sizes a pile of bonus faces is tried at, the largest first (`data-bonus-fit` — console_info_dossier.less holds one zoom per level). */
const BONUS_FIT_LEVELS = 8;

defineOptions({name: 'ConsoleMarsBotSections'});
const props = defineProps({
  mode: {type: String as PropType<'botScreen' | 'botBoard' | 'botBonus'>, required: true},
  bot: {type: Object as PropType<PublicPlayerModel>, required: true},
  automa: {type: Object as PropType<MarsBotModel>, required: true},
  /** The expansion context — resolves bonus-card faces + guide sections for THIS game. */
  ctx: {type: Object as PropType<MarsBotGuideContext>, required: true},
  /** The hub's focus ring — which deep entry the cursor stands on. */
  focus: {type: String as PropType<BotScreenEntry>, default: 'botBoard'},
  /** The bot seat's M€ supply (the scoring block's ladder input). */
  megacredits: {type: Number, default: 0},
});

const hub = useTemplateRef<HTMLElement>('hub');
const bonus = useTemplateRef<HTMLElement>('bonus');
/** The box watcher of the page that stands — the hub or the bonus piles (raw — a native observer never goes through a reactive proxy). */
let hubObserver: ResizeObserver | undefined;
let observed: HTMLElement | undefined;
const difficultyLabel = computed((): string => {
  return DIFFICULTY_LABEL[props.automa.difficulty];
});
/** The campaign portfolio's HOLDINGS (empty in every ordinary game). */
const holdings = computed((): ReadonlyArray<{id: MarsBotCorpId}> => {
  return (props.automa.holdings ?? []).map((h) => ({id: h.id}));
});
const storageEntries = computed((): Array<{colony: string, count: number}> => {
  const storage = props.automa.shippingStorage;
  if (storage === undefined) {
    return [];
  }
  return Object.entries(storage)
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && entry[1] > 0)
    .map(([colony, count]) => ({colony, count}));
});
/** The current M€→VP ladder rate (from the live breakdown's automa
 *  block — server truth; 0 hides the row on a pre-automa model). */
const mcRate = computed((): number => {
  return props.bot.victoryPointsBreakdown.automa?.mcPerVp ?? 0;
});
const guide = computed((): ReadonlyArray<GuideSection> => {
  return marsBotGuide(props.automa.difficulty, props.ctx);
});
/** The rules that READ the printed board — they stand beside it on its own screen. */
const boardGuide = computed((): ReadonlyArray<GuideSection> => {
  return guide.value.filter((s) => BOARD_RULES.includes(s.id));
});
/**
 * The hub's plates past the core five — EVERY ONE the template renders with `--extra`: the set's briefing, the shipping
 * storage, the Hydronetwork, when this game has them. THE GRID IS LAID OUT FOR THIS NUMBER (`data-botscr-extras`): a
 * plate it does not count has no area of its own, takes a track as wide as its longest line, and the plates of the
 * opening collapse into slivers (the briefing was not counted — a field table with a random set and Colonies,
 * 2026-12-06: the corporation's face lost 41 % of its width, most of the screen stood empty).
 */
const extraPlates = computed((): number => {
  return ((props.automa.briefing ?? []).length > 0 ? 1 : 0) + ['shipping', 'hydronetwork'].filter((id) => hasSection(id)).length;
});
/** The bonus route's piles, in the order a card travels: recurring (when any) · discard · destroyed. */
const bonusPiles = computed((): ReadonlyArray<{key: string, title: string, note: string, ids: ReadonlyArray<BonusCardId>}> => {
  const piles: Array<{key: string, title: string, note: string, ids: ReadonlyArray<BonusCardId>}> = [];
  if (props.automa.recurringBonusCards.length > 0) {
    piles.push({key: 'recurring', title: 'Recurring bonus cards', note: 'These cards never go to the discard — they are shuffled back into the action deck every generation', ids: props.automa.recurringBonusCards});
  }
  piles.push({key: 'discard', title: 'Bonus discard', note: 'Resolved bonus cards rest here and are shuffled back in when the bonus deck runs out', ids: props.automa.bonusDiscard});
  piles.push({key: 'destroyed', title: 'Destroyed bonus cards', note: 'Destroyed cards are removed from the game permanently — they are never reshuffled', ids: props.automa.destroyedBonusCards});
  return piles;
});

/** The piles' columns: a pile of faces takes the room, more of it when it is long; an empty one keeps its rule and its outline. */
const bonusColumns = computed((): string => {
  return bonusPiles.value.map((pile) => pile.ids.length === 0 ? '.85fr' : `${Math.min(2, 1 + (pile.ids.length - 1) * .25)}fr`).join(' ');
});

/** A briefing line — a server Message through the one translation road (a copy, never the model's object). */
function briefingText(line: Message): string {
  return translateMessage({message: line.message, data: line.data.map((d) => ({...d}))});
}
/**
 * THE HUB SITS IN ITS OPENING: every plate's content must stand inside its plate. The prose is the one part that
 * yields — measured, never guessed: the reading size steps down (`data-botscr-fit` 0 → 1 → 2, the type ladder's
 * own tokens) until no plate overflows. A handheld lays the plates out as a flowing two-column read instead (the
 * plates never clip there), so the walk ends at 0. Attribute writes only — no reactive state, no render loop.
 */
function fitHub(): void {
  const hubNow = hub.value;
  if (hubNow === null) {
    return;
  }
  const plates = Array.from(hubNow.querySelectorAll<HTMLElement>('.con-botscr__plate'));
  for (let level = 0; level <= HUB_FIT_LEVELS; level++) {
    hubNow.dataset.botscrFit = String(level);
    if (!plates.some((plate) => plate.scrollHeight > plate.clientHeight + 1)) {
      return;
    }
  }
}
/**
 * A PILE'S FACES ARE AS LARGE AS THE PILE IS SHORT: every face is prose, and a size chosen by the COUNT alone printed the one card of a pile
 * under the couch's floor beside half a column of nothing, while a long pile could run past its plate. Measured like the hub, the other way up:
 * the largest size at which the whole pile stands inside its column. Attribute writes only.
 */
function fitBonus(): void {
  for (const faces of bonus.value?.querySelectorAll<HTMLElement>('.con-botbonus__faces') ?? []) {
    for (let level = 0; level <= BONUS_FIT_LEVELS; level++) {
      faces.dataset.bonusFit = String(level);
      if (faces.scrollHeight <= faces.clientHeight + 1 && faces.scrollWidth <= faces.clientWidth + 1) {
        break;
      }
    }
  }
}
function fitPage(): void {
  fitHub();
  fitBonus();
}
function observeHub(): void {
  const page = hub.value ?? bonus.value ?? undefined;
  if (page !== observed) {
    hubObserver?.disconnect();
    hubObserver = undefined;
    observed = page;
  }
  if (page === undefined) {
    return;
  }
  if (hubObserver === undefined && typeof ResizeObserver !== 'undefined') {
    hubObserver = markRaw(new ResizeObserver(() => fitPage()));
    hubObserver.observe(page);
  }
  fitPage();
}
function hasSection(id: string): boolean {
  return guide.value.some((s) => s.id === id);
}
/** A teaching section's paragraphs (English i18n keys), by its id — empty when this game has no such section. */
function bodyOf(id: string): ReadonlyArray<string> {
  return guide.value.find((s) => s.id === id)?.body ?? [];
}

onMounted(() => {
  observeHub();
});
onUpdated(() => {
  observeHub();
});
onBeforeUnmount(() => {
  hubObserver?.disconnect();
  hubObserver = undefined;
  observed = undefined;
});
</script>
