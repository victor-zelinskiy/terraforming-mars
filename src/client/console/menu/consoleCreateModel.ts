/*
 * Console-native CREATE GAME view-model — the "Mission Bridge" screen brain.
 *
 * PURE STATE, NO DOM: the screen is four DECKS (tabs) — Crew / Rules /
 * Expansions / Map — cycled with the bumpers, one cursor per deck, plus a
 * single optional OVERLAY (participant type picker / participant editor /
 * name entry / confirm / launch briefing). Vue components render this state
 * and forward semantic pad intents into it; DOM focus never drives anything.
 *
 * DATA is the EXISTING premium create-game store (`createGameState` +
 * mutators + validation + persistence) — this module is a roster-first
 * PROJECTION over it, not a parallel store:
 *  - human participants = `config.players`;
 *  - the MarsBot participant = `config.gameMode === 'marsbot'` (the server
 *    seats the actual bot player);
 *  - seating/unseating the bot rides `setGameMode`, which already snapshots
 *    and restores the multiplayer roster — removing the bot brings the
 *    humans back untouched.
 *
 * SERVER LIMIT (honest, surfaced, not hidden): an Automa game is exactly one
 * human vs MarsBot (Game.newInstance guard). The roster model here is already
 * "bot is a participant, max one" — when the server learns mixed parties the
 * seat-bot confirm step is deleted and nothing else moves.
 */

import {biddingOfferSize, biddingPickers, CampaignRewardMode, CampaignTenderOffer, CAMPAIGN_TENDER_OFFERS, effectiveTenderOffer} from '@/common/campaign/tenders';
import {showcaseStep} from '@/client/console/menu/lobbyCardModel';
import {reactive} from 'vue';
import {Color, PLAYER_COLORS} from '@/common/Color';

/** The player-colour ring widened for `.indexOf` over `Color` values. */
const COLOR_RING: ReadonlyArray<Color> = PLAYER_COLORS;
import {Expansion} from '@/common/cards/GameModule';
import {BoardName} from '@/common/boards/BoardName';
import {DifficultyLevel} from '@/common/automa/AutomaTypes';
import {NavDirection} from '@/client/gamepad/gamepadPollModel';
import {
  HUMANS_WITH_BOT_MAX,
  PLAYER_COUNT_MAX,
  PremiumPlayerSlot,
  SlotNameIssue,
  TR_BOOST_MAX,
  TR_BOOST_MIN,
  SessionMode,
  adminUnlocked,
  automaBlockerText,
  botSeatedInState,
  campaignRosterBlocker,
  createGameState,
  hasDuplicateColors,
  isCampaignMode,
  removePlayerSlot,
  setGameMode,
  setPlayerCount,
  setSeatMarsBot,
  setBotSecondShift,
  setBotExtraCorporations,
  setSlotColor,
  setSlotTrBoost,
  slotNameIssue,
  stateAutomaConflicts,
  visiblePremiumRules,
} from '@/client/components/create/premium/createGameState';
import {
  BOT_DIFFICULTIES,
  EXPANSION_REQUIRES,
  PREMIUM_EXPANSIONS,
  expansionLabelKey,
  PREMIUM_MAPS,
  PremiumExpansionMeta,
  PremiumMapMeta,
  PremiumRuleMeta,
} from '@/client/components/create/premium/createGameMeta';
import {secondShiftMaxCap, secondShiftRuleApplies} from '@/common/automa/SecondShift';
import {isLongMapForBot} from '@/common/automa/botPace';
import {CAMPAIGN_MODIFIER_CHANCES, CampaignModifierChance} from '@/common/campaign/missionModifiers';
import {CAMPAIGN_MISSION_COUNTS, MissionModifierId} from '@/common/campaign/CampaignTypes';

// ── Decks (LB/RB ring) ──────────────────────────────────────────────────────

export type CreateDeckId = 'crew' | 'rules' | 'expansions' | 'map';

export type CreateDeckMeta = {id: CreateDeckId, labelKey: string};

export const CREATE_DECKS: ReadonlyArray<CreateDeckMeta> = [
  {id: 'crew', labelKey: 'Crew'},
  {id: 'rules', labelKey: 'Game rules'},
  {id: 'expansions', labelKey: 'Expansions'},
  {id: 'map', labelKey: 'Map'},
];

/**
 * The decks for the ACTIVE session mode: a campaign replaces the manual map
 * pick with the route briefing (four boards are generated server-side). Ids
 * stay the same, so the LB/RB ring, cursors and jump-to-issue all keep
 * working unchanged.
 */
export function createDecks(): ReadonlyArray<CreateDeckMeta> {
  if (!isCampaignMode()) {
    return CREATE_DECKS;
  }
  return CREATE_DECKS.map((d) => d.id === 'map' ? {id: 'map' as const, labelKey: 'Mission route'} : d);
}

// ── The session-mode stage (stage 0 of the creator) ─────────────────────────

export type SessionModeOption = {
  id: SessionMode,
  labelKey: string,
  descKey: string,
};

export const SESSION_MODE_OPTIONS: ReadonlyArray<SessionModeOption> = [
  {
    id: 'single',
    labelKey: 'Single game',
    descKey: 'One ordinary party — set up the players, map and rules.',
  },
  {
    id: 'campaign',
    labelKey: 'Campaign',
    descKey: 'Linked missions on one generated route: corporations merge, titles accumulate, the finale crowns the champion.',
  },
];

export function cycleCreateDeck(current: CreateDeckId, step: 1 | -1): CreateDeckId {
  const idx = CREATE_DECKS.findIndex((d) => d.id === current);
  const next = (idx + step + CREATE_DECKS.length) % CREATE_DECKS.length;
  return CREATE_DECKS[next].id;
}

/** Columns of the expansions grid. */
export const EXPANSIONS_GRID_COLS = 2;
/** Columns of the rules grid on a WIDE creator (TR68 — the rules stand in two columns of full-height rows). */
export const RULES_WIDE_GRID_COLS = 2;
/**
 * Columns of the expansions grid on a WIDE creator — three since Prelude 2 joined (the full inclusion, 2026-11-05): nine
 * plates in two columns ran a fifth row past the 4K opening (a scroll — measured 2082 > 1815 px); three by three fit.
 * The Deck keeps two (`EXPANSIONS_GRID_COLS`). The stylesheet says the same in `@cm-wide-creator`.
 */
export const EXPANSIONS_WIDE_GRID_COLS = 3;
/**
 * THE WIDE CREATOR (TR68 «СОЗДАТЕЛЬ — БРИФИНГ МИССИИ»): from this viewport width (the logical 1920 layout — FHD and
 * the 4K TV alike) the crew stands as a ROW of seat cards and the rules in two columns; the Deck (1280×800) keeps its
 * vertical lists. ONE predicate for the stylesheet (`@cm-wide-creator`) and the cursor's walk (`creatorWide`): this
 * width and up, OR the tv profile at any width (its logical space is 1920 on any viewport).
 */
export const CREATE_WIDE_MIN_WIDTH = 1900;

export type DeckNavLayout = {
  /** The wide creator's layout (`CREATE_WIDE_MIN_WIDTH`): the crew is a row, the rules a two-column grid, the expansions three. */
  wide?: boolean;
  /** The map showcase's MEASURED columns (`mapGridPlan` — P44 · ER); absent before the first measurement. */
  mapCols?: number;
};

/** A row-major grid of `cols` with felt edges (no wrap): ◀ ▶ within a row, ▲ ▼ a whole row. */
function gridStep(cursor: number, dir: NavDirection, count: number, cols: number): number {
  const clamp = (v: number) => Math.min(count - 1, Math.max(0, v));
  if (dir === 'left') {
    return cursor % cols === 0 ? cursor : clamp(cursor - 1);
  }
  if (dir === 'right') {
    return cursor % cols === cols - 1 || cursor + 1 >= count ? cursor : clamp(cursor + 1);
  }
  const delta = dir === 'up' ? -cols : cols;
  const next = cursor + delta;
  return next < 0 || next >= count ? cursor : next;
}

/**
 * PURE deck-local cursor stepping. Returns the new cursor, or undefined when
 * the direction is not meaningful for this deck (the edge is felt — no wrap).
 */
export function deckNavStep(deck: CreateDeckId, cursor: number, dir: NavDirection, count: number, layout: DeckNavLayout = {}): number | undefined {
  if (count <= 0) {
    return undefined;
  }
  const clamp = (v: number) => Math.min(count - 1, Math.max(0, v));
  if (deck === 'expansions') {
    return gridStep(cursor, dir, count, layout.wide === true ? EXPANSIONS_WIDE_GRID_COLS : EXPANSIONS_GRID_COLS);
  }
  if (deck === 'rules' && layout.wide === true) {
    return gridStep(cursor, dir, count, RULES_WIDE_GRID_COLS);
  }
  if (deck === 'crew' && layout.wide === true) {
    // The seats stand in a ROW: ◀ ▶ walk it (felt edges); ▲ ▼ go nowhere.
    if (dir === 'left') {
      return clamp(cursor - 1);
    }
    if (dir === 'right') {
      return clamp(cursor + 1);
    }
    return cursor;
  }
  if (deck === 'map') {
    // THE MAP SHOWCASE (P44 · ER): the lobby's grammar — ◀ ▶ walk the ring (wrapping), ▲ ▼ a whole row with a wall,
    // ▼ into a shorter last row lands on its last map. A page is a run of rows, so the walk crosses pages by itself.
    return showcaseStep(cursor, dir, count, layout.mapCols ?? count);
  }
  // crew / rules: vertical lists.
  if (dir === 'up') {
    return clamp(cursor - 1);
  }
  if (dir === 'down') {
    return clamp(cursor + 1);
  }
  return undefined;
}

// ── Crew roster (participants projection) ───────────────────────────────────

export type CrewRow =
  | {
      kind: 'human',
      index: number,
      slot: PremiumPlayerSlot,
      isCreator: boolean,
      removable: boolean,
      nameIssue: SlotNameIssue | undefined,
    }
  | {kind: 'bot', difficulty: DifficultyLevel, secondShift: boolean, extraCorporations: boolean}
  | {kind: 'add', enabled: boolean, reasonKey: string | undefined};

export function botSeated(): boolean {
  return botSeatedInState();
}

/** Why "Add participant" is disabled right now, or undefined when it works. */
export function addDisabledReason(): string | undefined {
  const config = createGameState.config;
  if (config.gameMode === 'marsbot') {
    // The solo preset keeps exactly one human; a bigger party seats the bot
    // from the ordinary multiplayer roster instead (mode B).
    return 'Solo vs MarsBot keeps one human seat — unseat the bot to grow the party';
  }
  const max = botSeated() ? HUMANS_WITH_BOT_MAX : PLAYER_COUNT_MAX;
  if (config.players.length >= max) {
    return 'The party is full';
  }
  return undefined;
}

export function crewRows(): ReadonlyArray<CrewRow> {
  const config = createGameState.config;
  const rows: Array<CrewRow> = config.players.map((slot, index) => ({
    kind: 'human' as const,
    index,
    slot,
    isCreator: index === 0,
    removable: index > 0,
    nameIssue: slotNameIssue(index),
  }));
  if (botSeated()) {
    rows.push({
      kind: 'bot',
      difficulty: config.botDifficulty,
      secondShift: config.botSecondShift && secondShiftRuleApplies(config.botDifficulty),
      extraCorporations: config.botExtraCorporations,
    });
  }
  const reason = addDisabledReason();
  rows.push({kind: 'add', enabled: reason === undefined, reasonKey: reason});
  return rows;
}

/** Add a human seat; returns its index (cursor follow-up), or undefined. */
export function addHuman(): number | undefined {
  if (addDisabledReason() !== undefined) {
    return undefined;
  }
  const before = createGameState.config.players.length;
  setPlayerCount(before + 1);
  return createGameState.config.players.length > before ? before : undefined;
}

/**
 * Seat the MarsBot. One human at the table → the official solo mode; a bigger
 * party → mode B: the bot joins as an EXTRA multiplayer participant (§12 Q14) —
 * the human roster is KEPT (capped at 4).
 */
export function seatBot(): void {
  if (createGameState.config.players.length === 1) {
    setGameMode('marsbot');
  } else {
    setSeatMarsBot(true);
  }
}

/** Remove the MarsBot (either the solo mode or the multiplayer bot seat). */
export function unseatBot(): void {
  if (createGameState.config.gameMode === 'marsbot') {
    setGameMode('multiplayer');
  } else {
    setSeatMarsBot(false);
  }
}

export function removeHuman(index: number): void {
  removePlayerSlot(index);
}

/** Seating the bot never shrinks the roster anymore (mode B keeps the party). */
export function seatBotNeedsConfirm(): boolean {
  return false;
}

// ── Participant type picker ─────────────────────────────────────────────────

export type ParticipantTypeOption = {
  id: 'human' | 'bot',
  labelKey: string,
  descKey: string,
  noteKey: string | undefined,
  enabled: boolean,
  disabledReasonKey: string | undefined,
  /** Amber pre-warning (seating the bot will shrink the roster). */
  warnKey: string | undefined,
};

export function participantTypeOptions(): ReadonlyArray<ParticipantTypeOption> {
  const humanReason = addDisabledReason();
  const botAlready = botSeated();
  return [
    {
      id: 'human',
      labelKey: 'Player',
      descKey: 'A live player at this table.',
      noteKey: 'Invites are coming later — for now, enter the name manually.',
      enabled: humanReason === undefined,
      disabledReasonKey: humanReason,
      warnKey: undefined,
    },
    {
      id: 'bot',
      labelKey: 'MarsBot',
      descKey: 'The official Automa opponent. It takes its turns automatically.',
      // Mode B (§12 Q15): the sober house-rule note, lobby-only.
      noteKey: createGameState.config.players.length > 1 ?
        'Automa in multiplayer: the official rules are designed for solo play. This mode adapts the Automa as an additional participant of a multiplayer party.' :
        undefined,
      enabled: !botAlready,
      disabledReasonKey: botAlready ? 'Only one MarsBot per party' : undefined,
      warnKey: undefined,
    },
  ];
}

// ── Participant editor ──────────────────────────────────────────────────────

export type EditorTarget = {kind: 'human', index: number} | {kind: 'bot'};

export type EditorFieldId = 'name' | 'color' | 'trBoost' | 'difficulty' | 'secondShift' | 'extraCorporations' | 'remove';

export type EditorField = {
  id: EditorFieldId,
  labelKey: string,
  danger?: boolean,
};

export function editorFields(target: EditorTarget): ReadonlyArray<EditorField> {
  if (target.kind === 'bot') {
    return [
      {id: 'difficulty', labelKey: 'Difficulty'},
      {id: 'secondShift', labelKey: 'Dynamic balance'},
      {id: 'extraCorporations', labelKey: 'Extra MarsBot corporations'},
      {id: 'remove', labelKey: 'Remove MarsBot', danger: true},
    ];
  }
  const fields: Array<EditorField> = [
    {id: 'name', labelKey: 'Player name'},
    {id: 'color', labelKey: 'Player color'},
  ];
  if (createGameState.config.rules.trBoostEnabled) {
    fields.push({id: 'trBoost', labelKey: 'Starting TR bonus'});
  }
  if (target.index > 0) {
    fields.push({id: 'remove', labelKey: 'Remove participant', danger: true});
  }
  return fields;
}

export function cycleSlotColor(index: number, step: 1 | -1): void {
  const slot = createGameState.config.players[index];
  if (slot === undefined) {
    return;
  }
  const idx = COLOR_RING.indexOf(slot.color);
  const next = COLOR_RING[(idx + step + COLOR_RING.length) % COLOR_RING.length];
  setSlotColor(index, next);
}

export function cycleBotDifficulty(step: 1 | -1): void {
  const config = createGameState.config;
  const idx = BOT_DIFFICULTIES.findIndex((d) => d.id === config.botDifficulty);
  const next = BOT_DIFFICULTIES[(idx + step + BOT_DIFFICULTIES.length) % BOT_DIFFICULTIES.length];
  config.botDifficulty = next.id;
}

/** «Динамический баланс» (the option key stays `secondShift`) — the switch beside the difficulty (◄/► and A flip it). */
export function toggleBotSecondShift(): void {
  setBotSecondShift(!createGameState.config.botSecondShift);
}

/** «Дополнительные корпорации бота» (option `extraCorporations`) — the fork's own CF series in the bot's pool (◄/► and A flip it). */
export function toggleBotExtraCorporations(): void {
  setBotExtraCorporations(!createGameState.config.botExtraCorporations);
}

/**
 * The creator's reading of the rule for the CURRENT difficulty: the most it can ever draw in one generation (the
 * ladder's top rung — one higher when a LONG map is pinned, `isLongMapForBot`).
 */
export function botSecondShiftCap(): number {
  const longMap = createGameState.config.mapMode === 'specific' && isLongMapForBot(createGameState.config.mapId);
  return secondShiftMaxCap(createGameState.config.botDifficulty, longMap);
}

export function adjustTrBoost(index: number, step: 1 | -1): void {
  const slot = createGameState.config.players[index];
  if (slot === undefined) {
    return;
  }
  setSlotTrBoost(index, Math.min(TR_BOOST_MAX, Math.max(TR_BOOST_MIN, slot.trBoost + step)));
}

/** ◄/► on an editor field. Returns true when the field is adjustable. */
export function editorAdjust(target: EditorTarget, field: EditorFieldId, step: 1 | -1): boolean {
  if (target.kind === 'bot') {
    if (field === 'difficulty') {
      cycleBotDifficulty(step);
      return true;
    }
    if (field === 'secondShift') {
      toggleBotSecondShift();
      return true;
    }
    if (field === 'extraCorporations') {
      toggleBotExtraCorporations();
      return true;
    }
    return false;
  }
  if (field === 'color') {
    cycleSlotColor(target.index, step);
    return true;
  }
  if (field === 'trBoost') {
    adjustTrBoost(target.index, step);
    return true;
  }
  return false;
}

// ── Rules / expansions / map decks ──────────────────────────────────────────

export type RuleRow = {meta: PremiumRuleMeta, value: boolean, conflictKey: string | undefined};

export function ruleRows(): ReadonlyArray<RuleRow> {
  const config = createGameState.config;
  const conflicts = stateAutomaConflictKeysSafe();
  return visiblePremiumRules(config)
    .map((meta) => {
      const key = `rule:${meta.id}`;
      return {meta, value: config.rules[meta.id], conflictKey: conflicts.has(key) ? key : undefined};
    });
}

/**
 * The rules DECK is the toggles plus SUB-settings: in a campaign, every rule
 * that is ROLLED per mission (`CAMPAIGN_CHANCE_RULES`) carries its CHANCE
 * dial right under it while it is on; when «Тестовый режим» is on for the
 * admin seat, a dev card picker (a count and a drill-in, appended).
 * Jump-to-issue resolves a rule's row by its id (`automaConflictTarget`),
 * never by a fixed index.
 */
export type RulesDeckRow =
  | {kind: 'rule', rule: RuleRow}
  | {kind: 'chance', id: MissionModifierId, chance: CampaignModifierChance}
  | {kind: 'rewardMode', mode: CampaignRewardMode}
  | {kind: 'tenderOffer', offer: CampaignTenderOffer, seats: number}
  | {kind: 'devCards', count: number};

/** The reward modes in dial order — titles first (the default), the «Тендеры» bidding second. */
export const CAMPAIGN_REWARD_MODES: ReadonlyArray<CampaignRewardMode> = ['titles', 'tenders'];

/** The dial's printed value (an i18n key). */
export function campaignRewardModeLabel(mode: CampaignRewardMode): string {
  return mode === 'tenders' ? 'Tenders' : 'Titles';
}

/** The dial's one sentence (an i18n key) — what a place EARNS under this mode. */
export function campaignRewardModeDesc(mode: CampaignRewardMode): string {
  return mode === 'tenders' ?
    'The places pick tenders — reward cards executed before the finale and at its start; an unexecuted one pays 3 M€; no comeback bonus.' :
    'The places earn titles — title points that count in the finale\'s VP.';
}

/**
 * CAMPAIGN ONLY: how a mission's places are rewarded. Two values, so every step flips it (◄ ► and A alike); a single
 * game knows no reward mode (`isCampaignMode` gates the row).
 */
export function stepCampaignRewardMode(step: 1 | -1, wrap: boolean): void {
  const config = createGameState.config;
  const values = CAMPAIGN_REWARD_MODES;
  const at = Math.max(0, values.indexOf(config.campaignRewardMode));
  const next = wrap ? (at + step + values.length) % values.length : Math.min(values.length - 1, Math.max(0, at + step));
  config.campaignRewardMode = values[next];
}

/** The campaign's SEATS as the creator stands — every human slot plus the bot's seat when it is seated. */
export function campaignSeatCount(): number {
  return createGameState.config.players.length + (botSeated() ? 1 : 0);
}

/** The offer dial's values for THIS table — `minusTwo` needs a third seat (the owner, 2026-11-08). */
export function campaignTenderOfferValues(seats: number): ReadonlyArray<CampaignTenderOffer> {
  return CAMPAIGN_TENDER_OFFERS.filter((o) => o !== 'minusTwo' || seats >= 3);
}

/** The dial's printed value (an i18n key) — WHO takes a tender. */
export function campaignTenderOfferLabel(offer: CampaignTenderOffer): string {
  switch (offer) {
  case 'all': return 'Every seat';
  case 'minusTwo': return 'All but the last two';
  default: return 'All but the last';
  }
}

/**
 * The dial's one sentence — the table's numbers under the rule: how many cards the Register deals and how many of
 * the seats take one (a two-seat default table deals TWO so the winner has a choice — D2).
 */
export function campaignTenderOfferReading(offer: CampaignTenderOffer, seats: number): {key: string, params: ReadonlyArray<string>} {
  const effective = effectiveTenderOffer(offer, seats);
  return {
    key: 'After every mission the Register deals ${0} tender card(s); ${1} of ${2} seats take one, in the order of the places.',
    params: [String(biddingOfferSize(seats, effective)), String(biddingPickers(seats, effective)), String(seats)],
  };
}

/**
 * CAMPAIGN ONLY (the «Тендеры» mode): how many tenders a bidding deals. `wrap` cycles (A), else clamps (◄ ►); the
 * ring is the values THIS table admits, so a two-seat campaign never lands on «all but the last two».
 */
export function stepCampaignTenderOffer(step: 1 | -1, wrap: boolean): void {
  const config = createGameState.config;
  const values = campaignTenderOfferValues(campaignSeatCount());
  const at = Math.max(0, values.indexOf(effectiveTenderOffer(config.campaignTenderOffer, campaignSeatCount())));
  const next = wrap ? (at + step + values.length) % values.length : Math.min(values.length - 1, Math.max(0, at + step));
  config.campaignTenderOffer = values[next];
}

/** A rule a campaign ROLLS per mission — the mission modifier it becomes, and where its chance lives. */
export type CampaignChanceRule = {
  id: MissionModifierId;
  rule: PremiumRuleMeta['id'];
  /** The creator state field the chance is kept in. */
  field: 'campaignRandomMAChance' | 'campaignShuffleMapChance';
  /** The row's e2e hook (`data-rule-sub`). */
  sub: string;
  /** The dial's one sentence (English i18n key). */
  descKey: string;
};

export const CAMPAIGN_CHANCE_RULES: ReadonlyArray<CampaignChanceRule> = [
  {
    id: 'randomMA', rule: 'randomMilestonesAwards', field: 'campaignRandomMAChance', sub: 'maChance',
    descKey: 'Each mission of the route rolls random milestones and awards at this chance. Hollandia always plays with them.',
  },
  {
    id: 'shuffleMap', rule: 'randomBoardTiles', field: 'campaignShuffleMapChance', sub: 'shuffleChance',
    descKey: 'Each mission of the route rolls a shuffled board layout at this chance.',
  },
];

export function campaignChanceRule(id: MissionModifierId): CampaignChanceRule {
  const found = CAMPAIGN_CHANCE_RULES.find((c) => c.id === id);
  if (found === undefined) {
    throw new Error(`No campaign chance for ${id}`);
  }
  return found;
}

/** CAMPAIGN ONLY: the rule is ROLLED per mission at a chosen chance — its dial stands while the rule is on. */
export function campaignChanceAvailable(id: MissionModifierId): boolean {
  const config = createGameState.config;
  return isCampaignMode() && config.rules[campaignChanceRule(id).rule];
}

/** Step a campaign chance along `CAMPAIGN_MODIFIER_CHANCES`; `wrap` cycles (A), else clamps (◄ ►). */
export function stepCampaignChance(id: MissionModifierId, step: 1 | -1, wrap: boolean): void {
  const config = createGameState.config;
  const field = campaignChanceRule(id).field;
  const values = CAMPAIGN_MODIFIER_CHANCES;
  const at = Math.max(0, values.indexOf(config[field]));
  const next = wrap ? (at + step + values.length) % values.length : Math.min(values.length - 1, Math.max(0, at + step));
  config[field] = values[next];
}

/**
 * CAMPAIGN ONLY: the route's LENGTH (3…6 missions, the last the finale) — the
 * campaign's map deck is the route briefing, and that briefing is this dial.
 * `wrap` cycles (A), else clamps (◄ ►).
 */
export function stepCampaignMissionCount(step: 1 | -1, wrap: boolean): void {
  const config = createGameState.config;
  const values = CAMPAIGN_MISSION_COUNTS;
  const at = Math.max(0, values.indexOf(config.campaignMissionCount));
  const next = wrap ? (at + step + values.length) % values.length : Math.min(values.length - 1, Math.max(0, at + step));
  config.campaignMissionCount = values[next];
}

/** True while the test-mode sub-setting is reachable at all. */
export function devCardsAvailable(): boolean {
  const config = createGameState.config;
  return adminUnlocked(config) && config.rules.testMode;
}

export function devCardsCount(): number {
  const picks = createGameState.config.guaranteedCards;
  return picks.corporations.length + picks.preludes.length + picks.projects.length;
}

export function rulesDeckRows(): ReadonlyArray<RulesDeckRow> {
  const rows: Array<RulesDeckRow> = ruleRows().map((rule) => ({kind: 'rule' as const, rule}));
  // (One row DOWN in the deck: the next index in the vertical list, one whole row of columns in the wide creator's grid.)
  const down = createLayout.wide ? RULES_WIDE_GRID_COLS : 1;
  // CAMPAIGN: the reward mode heads the deck — a campaign-wide choice, never a rule's sub-setting; under the «Тендеры»
  // mode its ONE sub-setting follows at once — how many tenders a bidding deals (the owner, 2026-11-08). UNDER it on
  // every layout: in the wide creator's grid (the TV — 1920 px and up) the offer was spliced in BESIDE the mode, where
  // ▼ walked past it and ► turned the mode's own dial — the offer could not be reached from the mode (the 4K census
  // pass, 2026-12-10: «one step down lands on the dial» red on the field's 1920×1080 page, green on 1280×720).
  if (isCampaignMode()) {
    const mode = createGameState.config.campaignRewardMode;
    rows.unshift({kind: 'rewardMode', mode});
    if (mode === 'tenders') {
      const seats = campaignSeatCount();
      rows.splice(Math.min(down, rows.length), 0, {kind: 'tenderOffer', offer: effectiveTenderOffer(createGameState.config.campaignTenderOffer, seats), seats});
    }
  }
  // Each chance dial stands RIGHT UNDER its parent rule — in the wide
  // creator's grid that is one whole row of columns further, so the dial
  // shares its parent's column (the d-pad's grid walk reads the same order).
  // Dials go in in their parents' order: a later insertion lands past every
  // earlier dial, so no dial is pushed out of its column.
  const step = down;
  const parentAt = (c: CampaignChanceRule) => rows.findIndex((r) => r.kind === 'rule' && r.rule.meta.id === c.rule);
  const dials = CAMPAIGN_CHANCE_RULES.filter((c) => campaignChanceAvailable(c.id) && parentAt(c) >= 0)
    .sort((a, b) => parentAt(a) - parentAt(b));
  for (const c of dials) {
    rows.splice(Math.min(rows.length, parentAt(c) + step), 0, {kind: 'chance', id: c.id, chance: createGameState.config[c.field]});
  }
  if (devCardsAvailable()) {
    rows.push({kind: 'devCards', count: devCardsCount()});
  }
  return rows;
}

export function toggleRule(id: PremiumRuleMeta['id']): void {
  const rules = createGameState.config.rules;
  rules[id] = !rules[id];
}

/** An expansion this one depends on (`EXPANSION_REQUIRES`) — `met` while it is selected too. */
export type ExpansionRequirement = {id: Expansion, labelKey: string, met: boolean};

export type ExpansionRow = {
  meta: PremiumExpansionMeta,
  value: boolean,
  conflictKey: string | undefined,
  /** What the tile needs — printed ON the tile (T04), red only while the tile is on and the need is not met. */
  requires: ReadonlyArray<ExpansionRequirement>,
};

export function expansionRows(): ReadonlyArray<ExpansionRow> {
  const config = createGameState.config;
  const conflicts = stateAutomaConflictKeysSafe();
  return PREMIUM_EXPANSIONS.map((meta) => {
    const key = `expansion:${meta.id}`;
    const requires = (EXPANSION_REQUIRES[meta.id] ?? []).map((id) => ({id, labelKey: expansionLabelKey(id), met: config.selectedExpansions[id] === true}));
    return {meta, value: config.selectedExpansions[meta.id] === true, conflictKey: conflicts.has(key) ? key : undefined, requires};
  });
}

export function toggleExpansion(id: Expansion): void {
  const config = createGameState.config;
  config.selectedExpansions[id] = config.selectedExpansions[id] !== true;
}

export type MapRow = {meta: PremiumMapMeta, selected: boolean, conflict: boolean};

export function selectedMapKey(): BoardName | 'random-all' {
  const config = createGameState.config;
  return config.mapMode === 'random-all' ? 'random-all' : config.mapId;
}

export function mapRows(): ReadonlyArray<MapRow> {
  const selected = selectedMapKey();
  const boardConflict = stateAutomaConflictKeysSafe().has('board');
  return PREMIUM_MAPS.map((meta) => ({
    meta,
    selected: meta.id === selected,
    // Only the SELECTED map can be the conflict — MarsBot pins Tharsis.
    conflict: boardConflict && meta.id === selected,
  }));
}

export function selectMap(id: BoardName | 'random-all'): void {
  const config = createGameState.config;
  if (id === 'random-all') {
    config.mapMode = 'random-all';
  } else {
    config.mapMode = 'specific';
    config.mapId = id;
  }
}

function stateAutomaConflictKeysSafe(): ReadonlySet<string> {
  return new Set(stateAutomaConflicts().map((c) => c.key));
}

// ── Launch readiness ────────────────────────────────────────────────────────

export type LaunchIssueTarget = {deck: CreateDeckId, row?: number};

export type LaunchIssue = {
  id: string,
  /** English i18n source. */
  textKey: string,
  target: LaunchIssueTarget,
};

export function launchIssues(): ReadonlyArray<LaunchIssue> {
  const issues: Array<LaunchIssue> = [];
  const players = createGameState.config.players;
  for (let i = 0; i < players.length; i++) {
    const issue = slotNameIssue(i);
    if (issue === 'empty' || issue === 'invalid') {
      issues.push({id: `name:${i}`, textKey: 'Fill in every player name', target: {deck: 'crew', row: i}});
    } else if (issue === 'duplicate') {
      issues.push({id: `name:${i}`, textKey: 'Player names must be unique', target: {deck: 'crew', row: i}});
    }
  }
  if (hasDuplicateColors()) {
    issues.push({id: 'colors', textKey: 'A colour is already used by another player', target: {deck: 'crew', row: 0}});
  }
  const campaignBlocker = campaignRosterBlocker();
  if (campaignBlocker !== '') {
    issues.push({id: 'campaign-roster', textKey: campaignBlocker, target: {deck: 'crew', row: 0}});
  }
  for (const conflict of stateAutomaConflicts()) {
    issues.push({id: `automa:${conflict.key}`, textKey: automaBlockerText(conflict.key), target: automaConflictTarget(conflict.key)});
  }
  // An expansion that depends on another (Turmoil Redux needs Colonies) — the
  // same rule the server enforces in Game.newInstance, named before launch.
  const selected = createGameState.config.selectedExpansions;
  for (const [id, requires] of Object.entries(EXPANSION_REQUIRES) as Array<[Expansion, ReadonlyArray<Expansion>]>) {
    if (selected[id] !== true) {
      continue;
    }
    for (const required of requires) {
      if (selected[required] !== true) {
        const row = PREMIUM_EXPANSIONS.findIndex((e) => e.id === required);
        issues.push({id: `requires:${id}:${required}`, textKey: expansionRequirementText(id, required), target: {deck: 'expansions', row: row >= 0 ? row : 0}});
      }
    }
  }
  return issues;
}

function expansionRequirementText(id: Expansion, required: Expansion): string {
  if (id === 'turmoilRedux' && required === 'colonies') {
    return 'Turmoil Redux requires Colonies';
  }
  if (id === 'prelude2' && required === 'prelude') {
    return 'Prelude 2 requires Prelude';
  }
  return 'An enabled expansion requires another one';
}

function automaConflictTarget(key: string): LaunchIssueTarget {
  if (key === 'board') {
    const row = mapRows().findIndex((m) => m.selected);
    return {deck: 'map', row: row >= 0 ? row : 0};
  }
  if (key.startsWith('expansion:')) {
    const id = key.substring('expansion:'.length);
    const row = PREMIUM_EXPANSIONS.findIndex((e) => e.id === id);
    return {deck: 'expansions', row: row >= 0 ? row : 0};
  }
  if (key.startsWith('rule:')) {
    const id = key.substring('rule:'.length);
    const row = rulesDeckRows().findIndex((r) => r.kind === 'rule' && r.rule.meta.id === id);
    return {deck: 'rules', row: row >= 0 ? row : 0};
  }
  return {deck: 'rules'};
}

export function launchReady(): boolean {
  return launchIssues().length === 0 && !createGameState.creating;
}

// ── Screen UI state (deck / cursors / overlay) ──────────────────────────────

export type ConfirmId = 'seat-bot' | 'remove-human' | 'unseat-bot' | 'reset';

export type CreateOverlay =
  | {kind: 'typePicker', cursor: number}
  | {kind: 'editor', target: EditorTarget, cursor: number}
  | {kind: 'nameEntry', index: number}
  | {kind: 'confirm', id: ConfirmId, index?: number, cursor: number}
  | {kind: 'devCards'}
  | {kind: 'launch'};

/**
 * The creator's LAYOUT fact the model needs (the wide two-column decks, TR68 —
 * `CREATE_WIDE_MIN_WIDTH`), published by the screen. Read where the ORDER of
 * rows follows the grid (the rules deck's sub-setting under its parent).
 */
export const createLayout = reactive<{wide: boolean}>({wide: false});

export function setCreateLayoutWide(wide: boolean): void {
  createLayout.wide = wide;
}

export const consoleCreateUi = reactive<{
  /** Stage 0 = the session-mode pick («Отдельная партия» / «Кампания»); then the decks. */
  stage: 'mode' | 'decks',
  modeCursor: number,
  deck: CreateDeckId,
  cursor: Record<CreateDeckId, number>,
  overlay: CreateOverlay | undefined,
  /** Bumped on jump-to-issue — the target row plays a deny shake. */
  shakeNonce: number,
  /** "Restored your last settings" chip (View = reset). */
  restored: boolean,
}>({
  stage: 'mode',
  modeCursor: 0,
  deck: 'crew',
  cursor: {crew: 0, rules: 0, expansions: 0, map: 0},
  overlay: undefined,
  shakeNonce: 0,
  restored: false,
});

export function resetConsoleCreateUi(): void {
  consoleCreateUi.stage = 'mode';
  consoleCreateUi.modeCursor = SESSION_MODE_OPTIONS.findIndex((o) => o.id === createGameState.config.sessionMode);
  if (consoleCreateUi.modeCursor < 0) {
    consoleCreateUi.modeCursor = 0;
  }
  consoleCreateUi.deck = 'crew';
  consoleCreateUi.cursor = {crew: 0, rules: 0, expansions: 0, map: 0};
  consoleCreateUi.overlay = undefined;
  consoleCreateUi.shakeNonce = 0;
  consoleCreateUi.restored = false;
}

export function deckRowCount(deck: CreateDeckId): number {
  switch (deck) {
  case 'crew': return crewRows().length;
  case 'rules': return rulesDeckRows().length;
  case 'expansions': return expansionRows().length;
  // Campaign: the map deck is the single route-briefing row.
  case 'map': return isCampaignMode() ? 1 : mapRows().length;
  }
}

/** Clamp every deck cursor after a mutation changed row counts. */
export function clampCreateCursors(): void {
  for (const deck of CREATE_DECKS) {
    const count = deckRowCount(deck.id);
    const cur = consoleCreateUi.cursor[deck.id];
    consoleCreateUi.cursor[deck.id] = Math.min(Math.max(0, count - 1), Math.max(0, cur));
  }
}

/**
 * X with blockers: land the player ON the first problem — switch deck, move
 * the cursor, play a shake. Returns false when there is nothing to jump to.
 */
export function jumpToFirstIssue(): boolean {
  const issue = launchIssues()[0];
  if (issue === undefined) {
    return false;
  }
  consoleCreateUi.overlay = undefined;
  consoleCreateUi.deck = issue.target.deck;
  if (issue.target.row !== undefined) {
    const count = deckRowCount(issue.target.deck);
    consoleCreateUi.cursor[issue.target.deck] = Math.min(Math.max(0, count - 1), issue.target.row);
  }
  consoleCreateUi.shakeNonce++;
  return true;
}
