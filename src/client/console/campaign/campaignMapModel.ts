// Campaign Map — the PURE view model (no Vue, no DOM, unit-tested under the
// server runner). Builds everything the map renders from the wire
// CampaignModel + the viewer resolution the server already did.

import {CampaignRewardMode, TenderId} from '@/common/campaign/tenders';
import {campaignRewardModeOf, seatTenderAtMission, seatTenderHoldings, TenderHoldingView, tenderNoteKey} from '@/client/console/campaign/tenderHoldings';
import {CampaignModel, CampaignMissionModel, CarryoverTenderModel} from '@/common/campaign/CampaignModel';
import {CampaignSeat, MissionSlotState, TitleName} from '@/common/campaign/CampaignTypes';
import {Color} from '@/common/Color';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {PlayerId} from '@/common/Types';
import {biddingTurnSeat} from '@/common/campaign/tenders';

export type CmapResultRow = {
  seat: number;
  color: Color;
  name: string;
  place: number;
  score: number;
  /** Shared place partners (competition ranking) — rendered as «делят место». */
  tied: boolean;
  title?: TitleName;
  /** The «Тендеры» mode: the lot this seat took at the mission's bidding. */
  tender?: TenderId;
};

export type CmapMissionVm = {
  slot: number;
  board: BoardName;
  final: boolean;
  state: MissionSlotState;
  isCurrent: boolean;
  /** English i18n state plate («завершена» / «идёт» / «готова» / «впереди»). */
  stateLabel: string;
  blockedReason?: string;
  gameId?: string;
  yourPlayerId?: PlayerId;
  /** Compact result strip, place-ordered (present when committed). */
  results?: ReadonlyArray<CmapResultRow>;
  generations?: number;
};

export type CmapRailRow = {
  seat: number;
  color: Color;
  name: string;
  isBot: boolean;
  isYou: boolean;
  /** Earned titles in mission order (compact icon row). */
  titles: ReadonlyArray<{title: TitleName, missionSlot: number}>;
  titlePoints: number;
  /** The campaign's reward mode — the row speaks titles or tenders, never both. */
  rewardMode: CampaignRewardMode;
  /** The «Тендеры» mode: the seat's holdings in acquisition order (the title row's place). */
  tenders: ReadonlyArray<TenderHoldingView>;
  /** The seat's corporation LINEAGE («Наследие») — acquisition-ordered, on
   *  the rail row itself (the old campaign-dossier modal folded in here). */
  lineage: ReadonlyArray<CardName>;
  /** Bonus M€ pending for the NEXT mission (0 = none shown). */
  pendingBonus: number;
  /** Interlude only: this seat's carryover status line. */
  carry?: {status: 'pending' | 'confirmed', count: number};
  /**
   * The interlude READINESS chip — rendered on this very row while the
   * current slot is `ready` and a carryover round is open, so «кто готов и
   * кого ждём» is tracked in the ONE player zone every viewer already
   * reads (never a separate roster panel). Humans only; the creator's chip
   * flips to `launching` once everyone is ready.
   */
  readiness?: 'ready' | 'choosing' | 'launching' | 'tendering';
  isChampion: boolean;
};

export type CmapCta =
  | {kind: 'launch', label: string, missionSlot: number, enabled: boolean, reason?: string}
  | {kind: 'join', label: string, playerId: PlayerId}
  /** (`bar` — the command bar's word for it: the bar names a verb or a short state, the sentence stands on the screen.) */
  | {kind: 'waiting', label: string, bar?: string, ready?: boolean}
  | {kind: 'carryover', label: string}
  /** The «Тендеры» mode: the open bidding waits for the VIEWER's pick. */
  | {kind: 'bidding', label: string}
  | {kind: 'chronicle', label: string}
  | {kind: 'none'};


export type CampaignMapVm = {
  name: string;
  phase: CampaignModel['phase'];
  /** «Миссия N из M» header line (chronicle: «Кампания завершена»). */
  progressLabel: string;
  progressParams: ReadonlyArray<string>;
  currentSlot: number;
  missions: ReadonlyArray<CmapMissionVm>;
  rail: ReadonlyArray<CmapRailRow>;
  youSeat?: number;
  isCreator: boolean;
  cta: CmapCta;
  /**
   * The viewer stands READY in the interlude waiting room: their carryover is
   * confirmed and the launch is somebody else's press. The surface renders
   * the waiting plate and ARMS the auto-join — when the current slot flips to
   * `active` with a seat link, the client enters the mission by itself.
   */
  readyWaiting: boolean;
  /** The «Тендеры» mode: a bidding is OPEN this interlude (any seat's turn) — the map offers the table. */
  biddingOpen: boolean;
  /** The viewer's own carryover door (interlude, unconsumed). */
  carryoverOpen: boolean;
  carryoverConfirmed: boolean;
  yourCarryCards: ReadonlyArray<CardName>;
  yourEligibleCards: ReadonlyArray<CardName>;
  /**
   * The viewer's CARRY LIMIT — a variable of the seat, the server's number (`CampaignCarryoverModel.yourLimit`). THE one
   * reader every carryover surface asks (the toggle, the manifest, the question line, the summary); 0 when the window
   * names no limit for the viewer.
   */
  yourCarryLimit: number;
  /** The «Тендеры» mode: how many of `yourCarryLimit` are seats a held «Расширенное наследие» adds (the manifest marks them). */
  yourTenderSeats: number;
  /** The «Тендеры» mode: the viewer's played preludes of the source mission — a «Продление программы» may carry one. */
  yourEligiblePreludes: ReadonlyArray<CardName>;
  /** The «Тендеры» mode: how many preludes the viewer may carry (one per held «Продление программы»); 0 = no band. */
  yourPreludeLimit: number;
  yourPreludes: ReadonlyArray<CardName>;
  /** The «Тендеры» mode: EVERY holding of the viewer with its availability on this carryover step (the portfolio stage). */
  yourTenders: ReadonlyArray<CarryoverTenderModel>;
  championSeats: ReadonlyArray<number>;
  /** The campaign's reward mode and, for tenders, the rail's one-line note (an i18n key). */
  rewardMode: CampaignRewardMode;
  tenderNote: string;
};

function stateLabelOf(mission: CampaignMissionModel, phase: CampaignModel['phase']): string {
  switch (mission.state) {
  case 'committed': return 'Mission complete';
  case 'active': return 'Mission in progress';
  case 'ready': return phase === 'generated' ? 'Ready to launch' : 'Next mission';
  default: return 'Ahead';
  }
}

function seatOf(seats: ReadonlyArray<CampaignSeat>, index: number): CampaignSeat | undefined {
  return seats.find((s) => s.seat === index);
}

export function buildCampaignMapVm(model: CampaignModel): CampaignMapVm {
  const youSeat = model.you?.seat;
  const isCreator = youSeat === 0;
  const championSeats = model.championSeats ?? [];

  const missions: Array<CmapMissionVm> = model.missions.map((m) => {
    const results = m.result === undefined ? undefined :
      [...m.result.standings].sort((a, b) => a.place - b.place).map((s) => {
        const seat = seatOf(model.seats, s.seat);
        return {
          seat: s.seat,
          color: seat?.color ?? 'neutral' as Color,
          name: seat?.name ?? '',
          place: s.place,
          score: s.score,
          tied: s.tiedWith.length > 0,
          title: m.result?.titles.find((t) => t.seat === s.seat)?.title,
          tender: seatTenderAtMission(model, m.slot, s.seat)?.id,
        };
      });
    return {
      slot: m.slot,
      board: m.board,
      final: m.final,
      state: m.state,
      isCurrent: m.slot === model.pointer && model.phase !== 'finished',
      stateLabel: stateLabelOf(m, model.phase),
      blockedReason: m.blockedReason,
      gameId: m.gameId,
      yourPlayerId: m.yourPlayerId,
      results,
      generations: m.result?.generations,
    };
  });

  const carry = model.carryover;
  const yourCarry = youSeat !== undefined ? carry?.bySeat.find((s) => s.seat === youSeat) : undefined;
  // The «Тендеры» mode: an open bidding comes BEFORE the carryover round — the
  // turn seat is «picking a tender», everybody else waits for the table.
  const bidding = model.bidding !== undefined && !model.bidding.done ? model.bidding : undefined;
  const biddingTurn = bidding !== undefined ? biddingTurnSeat(bidding) : undefined;
  // The READINESS round is open: current slot ready, interlude, carryover live.
  const currentMission = model.missions[model.pointer];
  const readinessOpen = currentMission?.state === 'ready' &&
    model.phase === 'interlude' && carry !== undefined;
  const allReady = carry !== undefined && carry.bySeat.every((s) => s.status === 'confirmed');
  const rail: Array<CmapRailRow> = model.seats.map((seat) => {
    const entry = carry?.bySeat.find((s) => s.seat === seat.seat);
    let readiness: CmapRailRow['readiness'];
    if (bidding !== undefined && model.phase === 'interlude') {
      readiness = seat.seat === biddingTurn ? 'tendering' : undefined;
    } else if (readinessOpen && seat.kind === 'human' && entry !== undefined) {
      readiness = entry.status === 'confirmed' ?
        (seat.seat === 0 && allReady ? 'launching' : 'ready') : 'choosing';
    }
    return {
      seat: seat.seat,
      color: seat.color,
      name: seat.name,
      isBot: seat.kind === 'bot',
      isYou: seat.seat === youSeat,
      titles: model.progression.titles.filter((t) => t.seat === seat.seat)
        .map((t) => ({title: t.title, missionSlot: t.missionSlot})),
      titlePoints: model.progression.titlePoints[seat.seat] ?? 0,
      rewardMode: campaignRewardModeOf(model),
      tenders: seatTenderHoldings(model, seat.seat),
      lineage: model.progression.lineages[seat.seat] ?? [],
      pendingBonus: model.progression.pendingBonuses[seat.seat] ?? 0,
      carry: seat.kind === 'human' && model.phase === 'interlude' && entry !== undefined ?
        {status: entry.status, count: entry.count} : undefined,
      readiness,
      isChampion: championSeats.includes(seat.seat),
    };
  });

  const current = missions[model.pointer];
  let cta: CmapCta = {kind: 'none'};
  if (model.phase === 'finished') {
    cta = {kind: 'chronicle', label: 'Final mission results'};
  } else if (model.phase === 'abandoned') {
    cta = {kind: 'none'};
  } else if (current?.state === 'active') {
    cta = current.yourPlayerId !== undefined ?
      {kind: 'join', label: current.gameId !== undefined ? 'Continue the mission' : 'Join the mission', playerId: current.yourPlayerId} :
      {kind: 'waiting', label: 'Mission in progress'};
  } else if (current?.state === 'ready') {
    // The viewer's own unresolved carryover outranks the launch/wait line —
    // it is the one thing THEY can do to move the campaign.
    if (bidding !== undefined) {
      // The «Тендеры» mode: the bidding stands before everything else of the interlude.
      cta = biddingTurn === youSeat ?
        {kind: 'bidding', label: 'Pick your tender'} :
        {kind: 'waiting', label: 'Waiting for the tender bidding'};
    } else if (yourCarry !== undefined && yourCarry.status === 'pending') {
      // READINESS: every human confirms explicitly — an empty hand confirms
      // «готов» with zero cards, and the door must name that honestly.
      cta = (model.carryover?.yourEligible ?? []).length === 0 ?
        {kind: 'carryover', label: 'Confirm readiness for the next mission'} :
        {kind: 'carryover', label: 'Choose projects to carry over'};
    } else if (isCreator) {
      cta = {
        kind: 'launch',
        label: 'Launch the mission',
        missionSlot: current.slot,
        enabled: model.canLaunch,
        reason: model.launchBlockers[0],
      };
    } else if (yourCarry?.status === 'confirmed') {
      // READY: the confirmation was the readiness press — the waiting room
      // now promises the auto-join, honestly.
      cta = {kind: 'waiting', label: 'You are ready — the mission starts when the host launches it', bar: 'Waiting for the launch', ready: true};
    } else {
      cta = {kind: 'waiting', label: 'Waiting for the campaign creator to launch the mission', bar: 'Waiting for the launch'};
    }
  }

  const readyWaiting = current?.state === 'ready' && !isCreator &&
    youSeat !== undefined && yourCarry?.status === 'confirmed';

  return {
    name: model.name,
    phase: model.phase,
    progressLabel: model.phase === 'finished' ? 'Campaign complete' : 'Mission ${0} of ${1}',
    progressParams: model.phase === 'finished' ? [] : [String(model.pointer + 1), String(model.missionCount)],
    currentSlot: model.pointer,
    missions,
    rail,
    youSeat,
    isCreator,
    cta,
    readyWaiting,
    biddingOpen: bidding !== undefined,
    carryoverOpen: yourCarry !== undefined && !isCarryLocked(model),
    carryoverConfirmed: yourCarry?.status === 'confirmed',
    yourCarryCards: model.carryover?.yourCards ?? [],
    yourEligibleCards: model.carryover?.yourEligible ?? [],
    yourCarryLimit: model.carryover?.yourLimit ?? 0,
    yourTenderSeats: model.carryover?.yourTenderSeats ?? 0,
    yourEligiblePreludes: model.carryover?.yourEligiblePreludes ?? [],
    yourPreludeLimit: model.carryover?.yourPreludeLimit ?? 0,
    yourPreludes: model.carryover?.yourPreludes ?? [],
    yourTenders: model.carryover?.yourTenders ?? [],
    championSeats,
    rewardMode: campaignRewardModeOf(model),
    tenderNote: tenderNoteKey(model),
  };
}

function isCarryLocked(model: CampaignModel): boolean {
  // The selection window closes when the next mission exists (consumed).
  return model.phase !== 'interlude';
}
