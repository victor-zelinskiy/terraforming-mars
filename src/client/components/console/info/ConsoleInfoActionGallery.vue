<template>
  <div ref="root" class="con-dgal" :class="{'con-dgal--sparse': sparse.few, 'con-roomy': roomy, 'con-roomy-page': roomyPage, 'con-dgal--three': sparse.cols === 3}" :data-dossier-gallery="groups.length"
       :style="{'--dgal-cols': sparse.cols, '--dgal-rows': rows, '--dgal-zoom': sparse.zoom}">
    <div v-if="groups.length > 0" class="con-dgal__page" :key="page">
      <div v-for="at in pageIndices" :key="groups[at].key" class="con-dgal__tile"
           :class="{'con-dgal__tile--focused': at === cursor, 'con-dgal__tile--wide': groups[at].tiles.length > 1, 'con-dgal__tile--alone': at === aloneAt}"
           :data-zoom-slot="zoomName(groups[at])" :data-dgal-index="at">
        <ConsoleActionGroupView :group="groups[at]" readonly />
      </div>
    </div>
    <div v-else class="con-dgal__void" data-dossier-empty="actions-zone">
      <span class="con-dgal__ghost" aria-hidden="true"><span></span><span></span></span>
      <span class="con-dgal__voidline">{{ $t('No action cards on the table') }}</span>
    </div>
    <div v-if="groups.length > 0" class="con-dgal__legend con-dacts__legend">
      <span v-for="c in counts" :key="c.state" class="con-dacts__count" :class="'con-dacts__count--' + c.state" :data-action-count="c.state">
        <span class="con-dacts__countmark" aria-hidden="true">{{ MARK[c.state] }}</span>
        <b>{{ c.count }}</b>
        <span>{{ $t(LABEL[c.state]) }}</span>
      </span>
      <span v-if="pages > 1" class="con-dgal__pager" data-dgal-pager>{{ page + 1 }} / {{ pages }}</span>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * «ДЕЙСТВИЯ» IN DEPTH (TR60, decision 6a): the seat's actions as the «Действия карт» TILES themselves — the SAME
 * group component (`ConsoleActionGroupView`) the acting workspace renders, hosted READ-ONLY: the card plate and its
 * printed action on the canvas, the action's own sentence, the state chip and the diagnostics line. The viewer's own
 * seat reads the server's reasons (a rules refusal, a used action; the turn is no news here — «МОГ БЫ ≠ МОГУ ПРЯМО
 * СЕЙЧАС»); another seat's cards say only what is public — used this generation, or nothing. Strict PAGES, never a
 * scroll (the d-pad walks the cards, the page is derived from the cursor, as the hand album's). The cursor stands on
 * a card's group in the cursor grammar; X (and the A alias) opens the card's face in the ONE zoom viewer — nothing
 * here submits, by construction. An empty table is a composed state, never a line in a void.
 *
 * (This comment opened the template; the template starts with its root now.)
 */
import {computed, nextTick, onBeforeUnmount, onMounted, PropType, useTemplateRef, watch} from 'vue';
import {$t} from '@/client/directives/i18n';
import {CardName} from '@/common/cards/CardName';
import {CardModel} from '@/common/models/CardModel';
import {CardResource} from '@/common/CardResource';
import {PlayerViewModel, PublicPlayerModel} from '@/common/models/PlayerModel';
import {ActionPreview} from '@/common/models/ActionPreviewModel';
import {getCard} from '@/client/cards/ClientCardManifest';
import {buildActionEntries} from '@/client/components/actions/actionModel';
import {buildConsoleActionsModel, ConsoleActionGroup} from '@/client/console/consoleCardActions';
import {actionPreviewFingerprint, actionPreviewMap, ensureActionPreviews} from '@/client/console/actionPreviewStore';
import {findPerformActionCard} from '@/client/console/turnIntents';
import {DossierActionState, dossierActionCounts, dossierActionTiles, withPoliticalActionTiles} from '@/client/console/infoDossierModel';
import {ParliamentActionSource} from '@/client/console/consoleCardActions';
import {dossierPoliticalActions, parliamentActionSources} from '@/client/console/parliament/parliamentActionSources';
import {partyEffectZoomEntry, resolutionZoomEntry, ZoomCard} from '@/client/components/card/cardZoomTypes';
import {cardHasAction} from '@/client/components/actions/actionExtraction';
import {fitActionCanvases} from '@/client/console/consoleActionCanvasFit';
import {fitDescTiers, roomyCaptions} from '@/client/console/descTier';
import {openConsoleCardZoom, slotZoomOrigin} from '@/client/console/consoleCardZoom';
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {consoleActionOf} from '@/client/console/composables/consoleActionModel';
import {infoActionsUi} from '@/client/console/infoActionsUi';
import {slotRuleText} from '@/client/console/actionTileView';
import ConsoleActionGroupView from '@/client/components/console/ConsoleActionGroupView.vue';

const MARK: Readonly<Record<DossierActionState, string>> = {ready: '▶', blocked: '✕', used: '✓', idle: '○'};
const LABEL: Readonly<Record<DossierActionState, string>> = {
  ready: 'Available now',
  blocked: 'Not available',
  used: 'Used this generation',
  idle: 'Not used yet',
};

defineOptions({name: 'ConsoleInfoActionGallery'});
const props = defineProps({
  playerView: {type: Object as PropType<PlayerViewModel>, required: true},
  /** The inspected seat. */
  player: {type: Object as PropType<PublicPlayerModel>, required: true},
  isSelf: {type: Boolean, required: true},
});

const root = useTemplateRef<HTMLElement>('root');
const ui = infoActionsUi;
/**
 * THE PARLIAMENT'S ACTIONS this seat holds (Turmoil Redux «один фреймворк») — the same sources «Действия карт»
 * lists, by the same builder: the viewer's own with the server's verdicts, another seat's by its public uses.
 */
const parliamentSources = computed((): ReadonlyArray<ParliamentActionSource> => {
  return parliamentActionSources({
    parliament: props.playerView.game.parliament,
    color: props.player.color,
    viewerColor: props.playerView.thisPlayer?.color,
    waitingFor: props.isSelf ? props.playerView.waitingFor : undefined,
  });
});
const groups = computed((): ReadonlyArray<ConsoleActionGroup> => {
  const offered = props.isSelf ?
    new Set((findPerformActionCard(props.playerView.waitingFor)?.model.cards ?? []).map((c) => c.name)) :
    new Set<CardName>();
  const entries = buildActionEntries(props.player, {
    availableNames: offered,
    isViewerSeat: props.isSelf,
    awaitingInput: props.playerView.waitingFor !== undefined,
    usedNames: new Set(props.player.actionsThisGeneration ?? []),
  });
  // The previews are the VIEWER's (a seat's availability is its own server's): another seat's tiles read the
  // printed action alone.
  const previews: ReadonlyMap<CardName, ActionPreview> = props.isSelf ? actionPreviewMap() : new Map();
  const cardResources = new Map<CardName, {type: CardResource, count: number}>();
  for (const c of props.player.tableau) {
    const type = getCard(c.name)?.resourceType;
    if (type !== undefined && c.resources !== undefined) {
      cardResources.set(c.name, {type, count: c.resources});
    }
  }
  return buildConsoleActionsModel(entries, previews, cardResources, {availability: 'all', activation: 'all'}, undefined, 2, parliamentSources.value).groups;
});
/** The legend's counts — the dossier plate's own reading, so the plate and the zone never disagree. */
const counts = computed((): ReadonlyArray<{state: DossierActionState, count: number}> => {
  const hasAction = (name: CardName) => {
    try {
      return cardHasAction(name);
    } catch (err) {
      return false;
    }
  };
  const cards = dossierActionTiles(props.player.tableau, hasAction, new Set(props.player.actionsThisGeneration ?? []), props.isSelf);
  return dossierActionCounts(withPoliticalActionTiles(cards, dossierPoliticalActions(parliamentSources.value)));
});
const columns = computed((): number => {
  return consoleLayoutState.profile === 'handheld' ? 2 : 3;
});
const rows = computed((): number => {
  return consoleLayoutState.profile === 'handheld' ? 2 : 3;
});
/**
 * STRICT PAGES by the grid's own cells: a card with two variants takes two columns (as in the acting workspace),
 * so a page holds at most columns × rows cells AND at most one wide card a row (two never share a row of three).
 * Pure arithmetic over the model — no measurement, no scroll.
 */
const pageOf = computed((): ReadonlyArray<ReadonlyArray<number>> => {
  const pages: Array<Array<number>> = [];
  let page: Array<number> = [];
  let cells = 0;
  let wide = 0;
  groups.value.forEach((g, i) => {
    const isWide = g.tiles.length > 1;
    const span = isWide ? Math.min(2, columns.value) : 1;
    if (page.length > 0 && (cells + span > columns.value * rows.value || (isWide && wide + 1 > rows.value))) {
      pages.push(page);
      page = [];
      cells = 0;
      wide = 0;
    }
    page.push(i);
    cells += span;
    wide += isWide ? 1 : 0;
  });
  if (page.length > 0) {
    pages.push(page);
  }
  return pages;
});
const pages = computed((): number => {
  return Math.max(1, pageOf.value.length);
});
/**
 * A FEW cards are not a corner of an empty grid: when the whole table is one page that fills at most two rows, the
 * page lays out only the columns it uses, centred, and the tiles stand at a scene's scale (the same tile, one
 * `zoom` larger — its formula fit is a ratio of two painted rects, so it is zoom-blind). The handheld keeps its
 * 2 × 2 at 1.
 *
 * …AND A TILE IS ENLARGED ONLY WITH ITS COLUMN. The formula's stage has a width of its own, so a scale the column does not
 * follow is taken from the rule beside it: at three columns the page's are as narrow as a full grid's, and the rule was left
 * two syllables a line — «До-бавьте 1 аэро-стат на л…» (the visual tour, 4K). Three and four cells stand in TWO columns; five
 * and six keep the ordinary tile, and a long rule takes the height (`roomy`).
 */
const sparse = computed((): {cols: number, zoom: number, few: boolean} => {
  const cols = columns.value;
  if (consoleLayoutState.profile === 'handheld' || pageOf.value.length !== 1) {
    return {cols, zoom: 1, few: false};
  }
  const cells = groups.value.reduce((sum, g) => sum + (g.tiles.length > 1 ? Math.min(2, cols) : 1), 0);
  if (cells <= 4) {
    return {cols: Math.min(2, Math.max(1, cells)), zoom: 1.4, few: true};
  }
  return {cols, zoom: 1, few: cells <= cols * 2};
});
/** The single tile left without a neighbour in two columns — it stands in the middle of its row (−1: none). */
const aloneAt = computed((): number => {
  const singles = groups.value.flatMap((g, i) => g.tiles.length > 1 ? [] : [i]);
  return sparse.value.few && sparse.value.cols === 2 && singles.length % 2 === 1 ? singles[singles.length - 1] : -1;
});
/**
 * …AND ONE OR TWO ROWS WITH A LONG RULE TAKE THE HEIGHT THAT STOOD EMPTY (`descTier.roomyCaptions`, the acting workspace's own
 * law): «Перед торговлей можно продвину…» ended there on an empty screen, and this page has no column beside it that would say
 * the rest (the census, 4K). (The rows are the grid's own: two wide cards never share one.)
 */
const roomy = computed((): boolean => {
  const cells = groups.value.reduce((sum, g) => sum + (g.tiles.length > 1 ? Math.min(2, columns.value) : 1), 0);
  const lines = Math.max(Math.ceil(cells / sparse.value.cols), groups.value.filter((g) => g.tiles.length > 1).length);
  return sparse.value.few && lines <= 2 && roomyCaptions(lines, groups.value.flatMap((g) => g.tiles.map(slotRuleText)));
});
/**
 * …AND A FULL PAGE HAS ROOM TOO, a smaller one: three rows of the ordinary tile leave a quarter of the couch's page empty under
 * them, and «Понизьте одно своё производство на 1 и повысьте произво…» ended over it (the stand's picture, 4K). A page with a
 * long rule takes a tile of five lines — three such rows are what the page holds. (Every page of the seat alike: the tiles keep
 * their height when the page turns.)
 */
const roomyPage = computed((): boolean => {
  return sparse.value.zoom === 1 && !roomy.value && consoleLayoutState.profile !== 'handheld' &&
    roomyCaptions(rows.value, groups.value.flatMap((g) => g.tiles.map(slotRuleText)));
});
const cursor = computed((): number => {
  return Math.min(ui.cursor, Math.max(0, groups.value.length - 1));
});
/** The page is DERIVED from the cursor (the hand album's law) — no second page state to desync. */
const page = computed((): number => {
  const at = pageOf.value.findIndex((p) => p.includes(cursor.value));
  return at < 0 ? 0 : at;
});
const pageIndices = computed((): ReadonlyArray<number> => {
  return pageOf.value[page.value] ?? [];
});
/** The printed formulas fit their fixed stage, the captions their tier — the acting workspace's own passes. */
function fit(): void {
  const rootNow = root.value;
  fitActionCanvases(rootNow);
  fitDescTiers(rootNow, {selector: '.con-cardactions__desc', classPrefix: 'con-cardactions__desc', group: '.con-cardactions__group'});
}
/** The bar for this screen — honest to what the pad does here (no verb nothing accepts). */
function publish(): void {
  const any = groups.value.length > 0;
  infoActionsUi.barCommands = [
    {control: 'bumperL', control2: 'bumperR', label: 'Players', priority: 1},
    ...(any ? [{control: 'secondary' as const, label: 'Inspect'}] : []),
    {control: 'back', label: 'To overview'},
    {control: 'inspect', label: 'Close', priority: 0},
  ];
}
/** The shell forwards the pad here while the route is up (the global chords stay the shell's). */
function handleIntent(intent: GamepadIntent): void {
  const n = groups.value.length;
  if (n === 0) {
    return;
  }
  if (intent.kind === 'nav') {
    const step = intent.dir === 'left' ? -1 : intent.dir === 'right' ? 1 : intent.dir === 'up' ? -sparse.value.cols : sparse.value.cols;
    const next = cursor.value + step;
    if (next >= 0 && next < n) {
      ui.cursor = next;
    } else if (intent.dir === 'down' && Math.floor(cursor.value / step) < Math.floor((n - 1) / step)) {
      // (The row below is shorter: its last tile.)
      ui.cursor = n - 1;
    }
    return;
  }
  if (intent.kind !== 'press') {
    return;
  }
  const action = consoleActionOf(intent);
  if (action === 'inspect' || action === 'primary') {
    inspect();
  }
}
/** A group's zoom-slot key — the card's name, a party's / the law's zoom entry name. */
function zoomName(g: ConsoleActionGroup): string {
  if (g.resolutionAction !== undefined) {
    return resolutionZoomEntry(g.resolutionAction).name;
  }
  return g.party !== undefined ? partyEffectZoomEntry(g.party).name : g.cardName;
}
/** The focused source's face in the ONE zoom viewer — a card, a party's effect, the law's face. */
function inspect(): void {
  const cards: Array<ZoomCard> = groups.value.map((g): ZoomCard => {
    if (g.resolutionAction !== undefined) {
      return resolutionZoomEntry(g.resolutionAction);
    }
    if (g.party !== undefined) {
      return partyEffectZoomEntry(g.party);
    }
    return props.player.tableau.find((c) => c.name === g.cardName) ?? ({name: g.cardName} as CardModel);
  });
  openConsoleCardZoom(cards, cursor.value, undefined, undefined, {
    contextLabel: 'Actions',
    origin: slotZoomOrigin(
      () => root.value,
      (i) => (groups.value[i] === undefined ? '' : zoomName(groups.value[i])),
      (i) => {
        ui.cursor = i;
      },
    ),
  });
}

watch(() => pageIndices.value, (): void => {
  void nextTick(() => fit());
}, {flush: 'post'});
watch(() => groups.value, (): void => {
  publish();
}, {immediate: true});
// THE VIEWER'S OWN SEAT READS THE SERVER'S VERDICT OF EVERY VARIANT — so it ASKS for it. The wheel and «Действия карт» did, the
// dossier only read what they had left: opened first, it drew «Потратьте 2 бактерии на кислород» as available over ONE bacterium.
watch(() => props.isSelf ? actionPreviewFingerprint(props.playerView) : undefined, (asked): void => {
  if (asked !== undefined) {
    ensureActionPreviews(props.playerView);
  }
}, {immediate: true});
onMounted(() => {
  fit();
  publish();
});
onBeforeUnmount(() => {
  infoActionsUi.barCommands = undefined;
});

// What `ConsoleInfoMode` reaches through its `ref="actionsView"`: `handleIntent` — and nothing else (the shell
// forwards the pad's intents here while the «Действия» route is up).
defineExpose({handleIntent});
</script>
