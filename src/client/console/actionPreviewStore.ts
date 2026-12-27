/*
 * ACTION PREVIEW STORE — the module-level SWR cache of `/api/action-preview`
 * responses for the console Action Center.
 *
 * WHY A MODULE STORE (the "jumping tiles" fix): the browse grid's per-variant
 * refinement (branch availability, reasons, choice markers) rides these
 * previews. When they lived in component data, EVERY open refetched from
 * scratch and each per-card response landed at its own moment — tiles grew
 * their meta lines one by one and the status sort re-ranked groups mid-look
 * (the visible "buttons rebuild and jump"). Here the cache SURVIVES the
 * overlay's mount/unmount, and the SHELL pre-warms it the moment the RT
 * wheel opens — by the time the player commits «Действия карт» (~300 ms of
 * human time later) the data is already complete, so the grid renders its
 * final geometry and order on the FIRST frame.
 *
 * Contract:
 *  - keyed by the SERVER'S OWN STATE VERSION (`gameStateVersion`) plus a
 *    structural net — see `actionPreviewFingerprint`. A real game-state change
 *    re-asks for EVERY preview; a poll replay of the same state is a no-op;
 *  - freshness is PER ENTRY (`versions`). An entry answered under an older
 *    version keeps PAINTING while its replacement is on the wire and is
 *    overwritten as it lands — true SWR. Blanking the cache instead would
 *    strip every tile's meta line and re-rank the status sort several times
 *    per opponent turn, which is the defect this store was built to remove;
 *  - in-flight de-dup (ensure() is idempotent and cheap to call often);
 *  - a STALE response (the version moved while the request flew) is dropped;
 *  - a fetch failure seeds the confirm-only dynamic fallback — activation is
 *    never blocked by a lost request, and a stale entry never survives its own
 *    failed refetch.
 */

import {reactive} from 'vue';
import {CardName} from '@/common/cards/CardName';
import {ActionPreview, PoliticalActionPreview} from '@/common/models/ActionPreviewModel';
import {AllColonyBonusesModel} from '@/common/models/ColonyBonusLedgerModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {paths} from '@/common/app/paths';
import {apiUrl} from '@/client/utils/runtimeConfig';
import {fetchPreview} from '@/client/utils/previewFetch';
import {buildActionEntries} from '@/client/components/actions/actionModel';
import {findPerformActionCard} from '@/client/console/turnIntents';
import {previewStateVersion} from '@/client/console/gameStateVersion';
import {isResolutionActionSource, partyTileKey, resolutionTileKey} from '@/client/console/consoleCardActions';
import {parliamentActionSources} from '@/client/console/parliament/parliamentActionSources';
import {sessionState} from '@/client/console/session/consoleSession';

export const actionPreviewStore = reactive({
  /** The version the LATEST ensure() asked about. */
  key: '',
  previews: {} as Record<string, ActionPreview | undefined>,
  /**
   * Per card: the version its cached preview was FETCHED under. An entry whose
   * version is behind `key` is stale-in-flight — still painted (see below),
   * already re-requested, replaced the moment its answer lands.
   */
  versions: {} as Record<string, string>,
  /**
   * THE PARLIAMENT'S ACTIONS (Turmoil Redux «один фреймворк»): a party's / the enacted law's action previewed in the
   * card action's own shape (`/api/action-preview?source=…`), keyed by the source's tile key — the same version
   * law, the same per-entry freshness, the same fallback as a card's.
   */
  politicalPreviews: {} as Record<string, PoliticalActionPreview | undefined>,
  politicalVersions: {} as Record<string, string>,
});

/** Requests queued OR on the wire (per card) — ensure() never double-fetches. */
const inflight = new Set<string>();

/**
 * Bounded fan-out. The wheel-open pre-warm used to fire one fetch per action
 * source in a single synchronous burst (10-20 late game). On the Deck the
 * embedded server shares the APU with the renderer, so N simultaneous preview
 * computations landed exactly under the wheel's entry animation. A small
 * concurrency window drains the same set well inside the human
 * «press → descend» pause without the thundering herd — and the N reactive
 * writes arrive in a few flushes instead of N.
 */
const MAX_CONCURRENT_PREVIEW_FETCHES = 4;
/** `cardName` is the STORE key: a card's name, or a political source's tile key (`political`). */
type PreviewFetchJob = {cardName: string, key: string, url: string, political?: PoliticalWire};
/** A political job's wire source and its fallback shape. */
type PoliticalWire = {source: PoliticalActionPreview['source']};
const fetchQueue: Array<PreviewFetchJob> = [];
let activeFetches = 0;
/** In-flight aborts — a key change cancels stale requests at the socket, so
 *  fresh previews never queue behind answers nobody will read. */
const activeAborts = new Set<AbortController>();

function abortActiveFetches(): void {
  for (const controller of [...activeAborts]) {
    controller.abort();
  }
}

function runPreviewFetch(job: PreviewFetchJob): void {
  activeFetches++;
  const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
  if (controller !== undefined) {
    activeAborts.add(controller);
  }
  const done = () => {
    activeFetches--;
    if (controller !== undefined) {
      activeAborts.delete(controller);
    }
    inflight.delete(job.cardName);
  };
  // ONE ROAD FOR EVERY OUTCOME (`fetchPreview` never rejects): a preview, a
  // 204 «no preview for that subject» (the card left the tableau), a failed
  // request and an abort all arrive here as `undefined` — and all four end this
  // entry's grace period identically. The key guard makes the abort case a
  // no-op, since an abort only ever follows a key change.
  if (job.political !== undefined) {
    const wire = job.political;
    fetchPreview<PoliticalActionPreview>(job.url, controller !== undefined ? {signal: controller.signal} : undefined)
      .then((p) => {
        done();
        if (actionPreviewStore.key === job.key) {
          if (p !== undefined) {
            actionPreviewStore.politicalPreviews[job.cardName] = p;
            actionPreviewStore.politicalVersions[job.cardName] = job.key;
          } else {
            seedPoliticalFallback(job.cardName, wire.source, job.key);
          }
        }
        pumpPreviewFetches();
      });
    return;
  }
  fetchPreview<ActionPreview>(job.url, controller !== undefined ? {signal: controller.signal} : undefined)
    .then((p) => {
      done();
      if (actionPreviewStore.key === job.key) {
        if (p !== undefined) {
          actionPreviewStore.previews[job.cardName] = p;
          actionPreviewStore.versions[job.cardName] = job.key;
        } else {
          seedFallback(job.cardName as CardName, job.key);
        }
      }
      pumpPreviewFetches();
    });
}

function pumpPreviewFetches(): void {
  while (activeFetches < MAX_CONCURRENT_PREVIEW_FETCHES && fetchQueue.length > 0) {
    const job = fetchQueue.shift();
    if (job === undefined) {
      return;
    }
    if (actionPreviewStore.key !== job.key) {
      // The state moved on while this sat in the queue — a stale ask.
      inflight.delete(job.cardName);
      continue;
    }
    runPreviewFetch(job);
  }
}

/**
 * THE cache key — read by the store AND by every surface that watches for
 * "should these previews be refetched?". There is exactly one recipe; a second
 * copy at a call site is how the Action Center's watcher silently stopped
 * agreeing with the store it was driving.
 *
 * TERM 1 — THE SERVER'S OWN STATE VERSION, and it is the one that makes this
 * complete. A preview is a SERVER verdict computed off the server's whole live
 * state, so the client cannot enumerate its inputs: `Factorum`'s first branch
 * reads `player.energy`, `Viron`'s reads the played tableau, a requirement-
 * gated action reads a global parameter, an opponent-targeting action reads
 * another seat. Every hand-listed term below is an allow-list of what somebody
 * remembered, and the cache used to survive changes to its own input — the
 * player spent their energy, none of the structural terms moved, and «Фактотум»
 * stayed blocked with «Только когда у вас нет энергии» for the rest of the
 * game. `gameAge`/`undoCount` cannot miss it: the server bumps one of them for
 * every log event and once per fully-resolved action.
 *
 * TERMS 2+ — the STRUCTURAL NET, kept deliberately. It covers the one window
 * the version does not: state the server has already changed and shown us
 * inside a still-unresolved action (a deferred step mid-chain logs nothing and
 * bumps nothing). It is a net, not the guarantee — never "fix" a staleness bug
 * by adding a term here alone.
 */
export function actionPreviewFingerprint(playerView: PlayerViewModel): string {
  const p = playerView.thisPlayer;
  const cards = p.tableau
    .map((c) => `${c.name}:${c.actionReasons?.length ?? 0}:${c.resources ?? ''}:${c.isDisabled === true ? 'd' : ''}`)
    .join('|');
  const available = (findPerformActionCard(playerView.waitingFor)?.model.cards ?? [])
    .map((c) => c.name).sort().join(',');
  // The viewer's ECONOMY — what most action previews actually price themselves
  // against (`canAfford`, «только когда у вас нет энергии», production steps).
  const stock = `${p.megacredits},${p.steel},${p.titanium},${p.plants},${p.energy},${p.heat},${p.terraformRating}`;
  const prod = `${p.megacreditProduction},${p.steelProduction},${p.titaniumProduction},${p.plantProduction},${p.energyProduction},${p.heatProduction}`;
  // The viewer's OWN Hydronetwork position: a preview may carry a track move's
  // whole verdict (Storm Surge Barrier's `DeltaAdvanceOffer` — from, to, the
  // landing stage), and the ordinary track advance changes NONE of the terms
  // above.
  const delta = p.deltaProject?.position ?? '';
  return `${previewStateVersion(playerView)}#${cards}#${available}#${stock}#${prod}#dp${delta}`;
}

/**
 * A lost request must never block an activation — and, just as importantly,
 * must never leave a STALE verdict standing for good. So the confirm-only
 * dynamic preview replaces an entry from an older version (the failure is the
 * end of that entry's grace period), and is stamped under the current version
 * so ensure() stops re-asking within this state. A fresh entry is kept: it is
 * already the answer for this very version.
 */
function seedFallback(cardName: CardName, key: string): void {
  if (actionPreviewStore.versions[cardName] === key &&
      actionPreviewStore.previews[cardName] !== undefined) {
    return;
  }
  actionPreviewStore.previews[cardName] = {
    card: cardName,
    isCorporation: false,
    kind: 'dynamic',
    branches: [{index: -1, title: '', available: true, renderKeys: [], effects: [], steps: []}],
  };
  actionPreviewStore.versions[cardName] = key;
}

/** The political twin of `seedFallback`: a lost request leaves ONE confirm branch, never a stale verdict. */
function seedPoliticalFallback(storeKey: string, source: PoliticalActionPreview['source'], key: string): void {
  if (actionPreviewStore.politicalVersions[storeKey] === key && actionPreviewStore.politicalPreviews[storeKey] !== undefined) {
    return;
  }
  actionPreviewStore.politicalPreviews[storeKey] = {
    source,
    answer: 'option',
    kind: 'dynamic',
    branches: [{index: -1, title: '', available: true, renderKeys: [], effects: [], steps: []}],
  };
  actionPreviewStore.politicalVersions[storeKey] = key;
}

/**
 * Make sure every action source's preview is cached (or on the wire) for the
 * CURRENT game state. Called by the shell when the RT wheel opens (the
 * pre-warm) and by the Action Center on mount / fingerprint change.
 */
export function ensureActionPreviews(playerView: PlayerViewModel): void {
  if (String(playerView.id) === '' || typeof fetch !== 'function') {
    return;
  }
  const key = actionPreviewFingerprint(playerView);
  if (actionPreviewStore.key !== key) {
    // A VERSION CHANGE RE-ASKS; IT DOES NOT BLANK THE GRID. Wiping `previews`
    // here was correct while the key only ever moved on the viewer's OWN
    // committed action (the workspace is mid-commit then, and its `committedPreview`
    // latch hides the gap). The key now moves on ANY server-side change — an
    // opponent's turn included — and the Action Center is explicitly a PLANNING
    // instrument read during opponents' turns, so a wipe would drop every
    // tile's meta line and re-rank the status sort several times per opponent
    // turn: exactly the «jumping tiles» this store exists to remove. The
    // previous answers keep painting for the few hundred ms their replacements
    // are on the wire, per-entry, and each is overwritten as it lands.
    actionPreviewStore.key = key;
    inflight.clear();
    fetchQueue.length = 0;
    abortActiveFetches();
  }
  const entries = buildActionEntries(playerView.thisPlayer, {
    availableNames: new Set((findPerformActionCard(playerView.waitingFor)?.model.cards ?? []).map((c) => c.name)),
    isViewerSeat: true,
    awaitingInput: playerView.waitingFor !== undefined,
    usedNames: new Set(playerView.thisPlayer.actionsThisGeneration ?? []),
  });
  // Drop what is no longer an action source at all (a card left the tableau) —
  // without the wipe, nothing else would ever evict it.
  const live = new Set<string>(entries.map((e) => String(e.cardName)));
  for (const cached of Object.keys(actionPreviewStore.previews)) {
    if (!live.has(cached)) {
      delete actionPreviewStore.previews[cached];
      delete actionPreviewStore.versions[cached];
    }
  }
  for (const entry of entries) {
    const cardName = entry.cardName;
    // FRESHNESS IS PER ENTRY, not «is anything cached»: an entry answered under
    // an older version is exactly what has to be re-asked.
    if (actionPreviewStore.versions[cardName] === key || inflight.has(cardName)) {
      continue;
    }
    inflight.add(cardName);
    const url = apiUrl(paths.API_ACTION_PREVIEW) +
      '?id=' + encodeURIComponent(playerView.id) +
      '&card=' + encodeURIComponent(cardName);
    fetchQueue.push({cardName, key, url});
  }
  // THE PARLIAMENT'S ACTIONS the viewer holds (Turmoil Redux «один фреймворк») — the same queue, the same version law.
  const political = parliamentActionSources({
    parliament: playerView.game.parliament,
    color: playerView.thisPlayer.color,
    viewerColor: playerView.thisPlayer.color,
    waitingFor: playerView.waitingFor,
  });
  const livePolitical = new Set<string>();
  for (const source of political) {
    const law = isResolutionActionSource(source);
    const storeKey = law ? resolutionTileKey(source.resolution) : partyTileKey(source.party);
    livePolitical.add(storeKey);
    if (actionPreviewStore.politicalVersions[storeKey] === key || inflight.has(storeKey)) {
      continue;
    }
    inflight.add(storeKey);
    const wire = law ? `law:${source.resolution}` : `party:${source.party}`;
    const url = apiUrl(paths.API_ACTION_PREVIEW) +
      '?id=' + encodeURIComponent(playerView.id) +
      '&source=' + encodeURIComponent(wire);
    fetchQueue.push({cardName: storeKey, key, url, political: {source: law ? {kind: 'law', resolution: source.resolution} : {kind: 'party', party: source.party}}});
  }
  for (const cached of Object.keys(actionPreviewStore.politicalPreviews)) {
    if (!livePolitical.has(cached)) {
      delete actionPreviewStore.politicalPreviews[cached];
      delete actionPreviewStore.politicalVersions[cached];
    }
  }
  pumpPreviewFetches();
}

/** A political source's cached preview, by its tile key (undefined while on the wire / not held). */
export function politicalActionPreviewOf(storeKey: string): PoliticalActionPreview | undefined {
  return actionPreviewStore.politicalPreviews[storeKey];
}

/**
 * The preview branch a RUNTIME OrOptions index names.
 *
 * `ActionPreviewBranch.index` is the server's runtime OR-index over the
 * FILTERED behavior list, and `-1` for a single-action card — a KEY, never an
 * array position. Subscripting `branches[branchIndex]` reads the wrong branch
 * whenever an unavailable branch shifts the numbering, and reads NOTHING for
 * every single-action card (`[-1]`) — which is exactly how a stage-7 copy of
 * «Центр ИИ» armed no outcome claim and its draw escaped to the standalone
 * band. One resolver, so no call site can subscript again (guarded by
 * `tests/console/previewBranchLookupGuard.spec.ts`).
 *
 * …and `-1` is not one branch's own: an UNAVAILABLE branch carries it too, and so does the sole available one beside it (the
 * server asks no question then). What a runtime index names is what was PLAYED, so the available branch answers first — by order
 * alone Regolith Eaters' «+1 microbe» read as «remove 2 microbes, raise oxygen»: the repeat on the Hydronetwork was named so and
 * its microbe was told by nobody (Autopilot 51904951597, game 305003).
 */
export function previewBranchByIndex(
  preview: Pick<ActionPreview, 'branches'> | undefined, branchIndex: number,
): ActionPreview['branches'][number] | undefined {
  const named = preview?.branches.filter((b) => b.index === branchIndex) ?? [];
  return named.find((b) => b.available) ?? named[0];
}

/**
 * WHAT A CONFIRMED BRANCH'S OUTCOME CLAIM SHOULD ADMIT — the ONE structural
 * derivation every claim site uses (kinds off the branch preview, never a card
 * table): `reveal` present → a deck-check verdict; a `cards` GAIN effect → the
 * action puts cards in play (drawn batch or a buy/keep pick — the server
 * decides, so the claim admits both). `expectedCards` is the preview's
 * server-computed amount, sizing the prepared arrival.
 *
 * This block used to be copy-pasted at five claim sites (three hydro doors,
 * the delta reward entry, the action composer's confirm), each addressing the
 * branch by subscript — one recipe, one lookup, so they can no longer drift.
 */
export function branchOutcomeClaimPlan(
  preview: Pick<ActionPreview, 'branches'> | undefined, branchIndex: number,
  /**
   * The cards the composer's own steps ANSWERED (its `card` responses): a candidate's own tail is the SERVER's
   * (`resourceGainPrompt.extraByCard` — TR53 Frontier Labs draws a card unless the chosen card's resource is
   * science), so a draw the CHOICE decides is claimed by the choice — never by a client «is it science».
   */
  answered: ReadonlyArray<CardName> = [],
): {kinds: Array<'deck-check' | 'draw' | 'pick' | 'effect' | 'venus-bonus'>, expectedCards: number, scope?: 'chain'} {
  const branch = previewBranchByIndex(preview, branchIndex);
  const kinds: Array<'deck-check' | 'draw' | 'pick' | 'effect' | 'venus-bonus'> = [];
  let expectedCards = 0;
  for (const e of branch?.effects ?? []) {
    if (e.direction === 'gain' && e.icon === 'cards') {
      // A LOOK («X off the deck, keep 1» — TR46) turns over `revealed` cards and keeps `amount`: the prepared
      // stage is the TABLE those cards lie on, so it is sized by what leaves the deck. Sized by the kept count it
      // dealt ONE slot, «Вскрываем карту», and — on an answer slower than the launch — flew one card before the
      // pick laid out five.
      expectedCards += Math.max(1, Math.round(e.look?.revealed ?? e.amount));
    }
  }
  for (const step of branch?.steps ?? []) {
    const extra = step.kind === 'input' && step.input.type === 'card' ? step.input.resourceGainPrompt?.extraByCard : undefined;
    for (const card of answered) {
      for (const e of extra?.[card] ?? []) {
        if (e.direction === 'gain' && e.icon === 'cards' && e.amount > 0) {
          expectedCards += Math.round(e.amount);
        }
      }
    }
  }
  if (branch?.reveal !== undefined) {
    kinds.push('deck-check');
  }
  // A SPLIT REVEAL (P88 — «reveal 2: Venus cards free, buy or discard the rest») is a DRAW the player
  // then decides on: every revealed card leaves the deck as a physical object (`count`), and the
  // purchase that may follow is the same embedded stage («ПОКУПКА» — a buy is a pick). Never a
  // deck-check: there is no single verdict, and that claim is never routed into the draw stage.
  if (branch?.revealSplit !== undefined) {
    expectedCards += Math.max(1, branch.revealSplit.count);
  }
  // «ALL YOUR COLONY BONUSES» (the branch's `colonyBonuses` ledger — TR23 Habitat
  // Science): a row that hands cards over DRAWS, whether or not a chip says so
  // — Pluto's «take 1, then discard 1» is «decided after the confirm» and wears
  // no `cards` chip at all, yet its batch is this action's as surely as a
  // plain draw's. `expectedCards` stays the chips' (the prepared arrival of the
  // composer's own beat); a ledger's cards come off the deck row by row.
  if (expectedCards > 0 || ledgerDraws(branch?.colonyBonuses)) {
    kinds.push('draw', 'pick');
  }
  // THE ALTERNATIVE VENUS BOARD'S BONUS this branch's Venus step earns (P89 · EE): the server stamped it on the chip —
  // the bonus is asked in the commit's own response and is this workspace's next stage.
  // …unless the composer PRE-SELECTED it (P89 · EL — the branch's own `venusBonus` step, which the commit cannot pass
  // unanswered): the answer rides the batch and no bonus is asked, so a claimed stage would only stand empty until the
  // reconcile let it go. A refused answer is asked live and stands as the band, after the board told the step.
  if ((branch?.effects ?? []).some((e) => e.icon === 'venus' && e.altVenusBonus !== undefined) &&
      !(branch?.steps ?? []).some((step) => step.kind === 'venusBonus')) {
    kinds.push('venus-bonus');
  }
  // A VERDICT REVEAL over the PRELUDE deck (P45 Board of Directors — «draw 1 prelude: discard it, or pay 12 M€ and 1
  // director to play it»): the decision is a deck PICK the stage hosts (its own deal off the prelude deck object — no HUD
  // pile, no prepared arrival, so `expectedCards` stays the chips'), and the prelude it PLAYS is this action's next
  // stages — its draw, its own pick, the effect it wakes, the Venus bonus it earns — claimed OPTIMISTICALLY over the
  // whole causal chain (`chain`: the server credits the played prelude, never this card), exactly as a play claims.
  if (branch?.revealVerdict !== undefined) {
    for (const k of ['pick', 'draw', 'effect', 'venus-bonus'] as const) {
      if (!kinds.includes(k)) {
        kinds.push(k);
      }
    }
    return {kinds, expectedCards, scope: 'chain'};
  }
  return {kinds, expectedCards};
}

/** Does this ledger hand cards over — a take (Miranda) or Pluto's pair — on a row that can land? */
export function ledgerDraws(model: AllColonyBonusesModel | undefined): boolean {
  return (model?.entries ?? []).some((row) => row.skipped === undefined && (row.asks === 'draw' || row.asks === 'draw-discard'));
}

/** The cached previews as the Map the pure model consumes. */
export function actionPreviewMap(): Map<CardName, ActionPreview> {
  const m = new Map<CardName, ActionPreview>();
  for (const [k, v] of Object.entries(actionPreviewStore.previews)) {
    if (v !== undefined) {
      m.set(k as CardName, v);
    }
  }
  return m;
}

/** Game-switch reset (mirrors the other module stores). */
export function resetActionPreviews(): void {
  actionPreviewStore.key = '';
  actionPreviewStore.previews = {};
  actionPreviewStore.versions = {};
  actionPreviewStore.politicalPreviews = {};
  actionPreviewStore.politicalVersions = {};
  inflight.clear();
  fetchQueue.length = 0;
  abortActiveFetches();
}

// THE GAME SCREEN LEAVES: this state goes with it — declared here, taken down by the session's ordered pass
// (architecture v2 — PLAN §10 · C5; the number is its place in that pass — `leaveConsoleSession`).
// Per-game preview cache dies with the shell
sessionState('action-previews', resetActionPreviews, 430);
