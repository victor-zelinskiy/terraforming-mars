import {expect} from 'chai';
import {
  abandonStartSceneRelease,
  abortStartTender,
  beginFirstActSubmit,
  beginStartSceneRelease,
  completeStartSceneRelease,
  endFirstActSubmit,
  armStartRedealRestore,
  buildInitialCardsResponse,
  campaignLineageOfView,
  campaignStartMoney,
  campaignWizardExtra,
  clearDockDrift,
  clearStartRedealRestore,
  committedStartJourneyItems,
  consoleStartState,
  deploymentCrumb,
  deploymentJourneyItems,
  driftDockPile,
  ensureStartWizard,
  holdStartScene,
  initialCardsSignature,
  markStartDeploymentBegun,
  picksForStep,
  releaseStartScene,
  restoreStartPicksAfterRedeal,
  setStartHeroPlaying,
  startAwaitingOthers,
  startCardAvailability,
  startCardPrice,
  startCorporationPlayed,
  startDeferredSummary,
  startDeploymentBegun,
  startDockPiles,
  startFlowBusy,
  startHeroPlaying,
  startJourneyItems,
  startLaunchState,
  startParticipants,
  startRailCommitted,
  startRedealRestoreArmed,
  startSceneHeld,
  stepComplete,
  stepShowsAvailability,
  wizardCrumb,
  wizardSteps,
} from '@/client/console/consoleStartState';
import {FORWARD_PHASES, StartTransitionPhase} from '@/client/console/startStageDirector';
import {SelectInitialCardsModel} from '@/common/models/PlayerInputModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {Phase} from '@/common/Phase';
import * as titles from '@/common/inputs/SelectInitialCards';
import {CardModel} from '@/common/models/CardModel';
import {UnplayableReason} from '@/common/cards/UnplayableReason';
import {cardCostForCorp, startingMegacredits} from '@/client/components/initialDraft/initialDraftMoney';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

/** The clocks a row waits on — the kernel's and GSAP's, driven by the row (`motionClock`), never the wall's. */
let motion: MotionClock;

/**
 * CTS T5: the start-scene wizard logic. The step identification and the
 * aggregated `{type:'initialCards', responses}` submit must stay
 * BYTE-IDENTICAL to the desktop InitialDraftFlowOverlay (which itself
 * replicates the legacy SelectInitialCards.vue shape) — one response per
 * PRESENT option, in the SERVER's option order.
 */

function cardOption(title: string, names: ReadonlyArray<CardName>, min: number, max: number) {
  return {
    type: 'card' as const,
    title,
    min,
    max,
    cards: names.map((name) => ({name})),
  };
}

function input(withPrelude: boolean, withCeo = false): SelectInitialCardsModel {
  const options: Array<unknown> = [
    cardOption(titles.SELECT_CORPORATION_TITLE, [CardName.THARSIS_REPUBLIC, CardName.CREDICOR], 1, 1),
  ];
  if (withPrelude) {
    options.push(cardOption(titles.SELECT_PRELUDE_TITLE,
      [CardName.BUSINESS_EMPIRE, CardName.DONATION, CardName.GALILEAN_MINING, CardName.LOAN], 2, 2));
  }
  if (withCeo) {
    options.push(cardOption(titles.SELECT_CEO_TITLE, [CardName.ENDER], 1, 1));
  }
  options.push(cardOption(titles.SELECT_PROJECTS_TITLE,
    [CardName.BIRDS, CardName.ANTS, CardName.FISH], 0, 10));
  return {type: 'initialCards', title: 'Select initial cards', options} as unknown as SelectInitialCardsModel;
}

describe('consoleStartState (T5 wizard logic)', () => {
  it('wizardSteps: identified by the STABLE server title constants, in order', () => {
    const steps = wizardSteps(input(true, true));
    expect(steps.map((s) => s.id)).to.deep.eq(['corp', 'prelude', 'ceo', 'projects']);
    const noPrelude = wizardSteps(input(false));
    expect(noPrelude.map((s) => s.id)).to.deep.eq(['corp', 'projects']);
  });

  it('#272 · the start\'s money is the pick\'s plus the lineage\'s, NEVER BELOW ZERO — the server caps the fees a lineage cannot pay', () => {
    // A finale deploying Terralabs + PhoboLog + Mining Guild (no pick): 14 + 23 + 30 + 5 − 2 × 42 = −12.
    expect(campaignStartMoney(0, {megaCredits: -12})).eq(0);
    // An ordinary purse is untouched: the pick's own money, plus a lineage that adds.
    expect(campaignStartMoney(42, {megaCredits: 0})).eq(42);
    expect(campaignStartMoney(30, {megaCredits: 20})).eq(50);
    // A lineage that takes away less than the pick brings keeps the rest.
    expect(campaignStartMoney(48, {megaCredits: -20})).eq(28);
  });

  it('campaignWizardExtra mirrors the server budget: lineage M€ + bonus − the merge fee', () => {
    const viewOf = (campaign: unknown) => ({
      thisPlayer: {color: 'red'},
      game: {gameOptions: {campaign}},
    } as unknown as PlayerViewModel);

    // Ordinary game: zeros — the wizard money stays byte-identical.
    expect(campaignWizardExtra(viewOf(undefined))).to.deep.eq({megaCredits: 0, cardCostDelta: 0, mergeFee: 0, subsidies: 0});

    // Mission 2: CrediCor lineage (57) + comeback 5 − the Merger-rule 42.
    const mission2 = {
      final: false, missionSlot: 1,
      grants: [{seat: 0, color: 'red', bonusMegaCredits: 5, corporations: [CardName.CREDICOR], titlePoints: []}],
    };
    expect(campaignWizardExtra(viewOf(mission2))).to.deep.eq({megaCredits: 57 + 5 - 42, cardCostDelta: 0, mergeFee: 42, subsidies: 0});

    // Mission 3 (2-corp lineage + the pick): TWO additional corps → 2×42 —
    // the wizard money must carry ALL the fees the deployment will charge.
    const mission3 = {
      final: false, missionSlot: 2,
      grants: [{seat: 0, color: 'red', bonusMegaCredits: 10, corporations: [CardName.CREDICOR, CardName.THORGATE], titlePoints: []}],
    };
    expect(campaignWizardExtra(viewOf(mission3))).to.deep.eq({megaCredits: 57 + 48 + 10 - 2 * 42, cardCostDelta: 0, mergeFee: 2 * 42, subsidies: 0});

    // Mission 1 (empty lineage): zeros — the pick is the base, no merge.
    const mission1 = {
      final: false, missionSlot: 0,
      grants: [{seat: 0, color: 'red', bonusMegaCredits: 0, corporations: [], titlePoints: []}],
    };
    expect(campaignWizardExtra(viewOf(mission1))).to.deep.eq({megaCredits: 0, cardCostDelta: 0, mergeFee: 0, subsidies: 0});
  });

  it('the ONE lineage reader (#366): the self model first, the grant after — and a name no card answers is SAID once, never silently kept', () => {
    const viewOf = (corporations: Array<string>, selfModel?: Array<string>) => ({
      thisPlayer: {color: 'red'},
      ...(selfModel !== undefined ? {campaignLineage: selfModel} : {}),
      game: {gameOptions: {campaign: {final: false, missionSlot: 1, grants: [{seat: 0, color: 'red', bonusMegaCredits: 0, corporations, titlePoints: []}]}}},
    } as unknown as PlayerViewModel);
    const said: Array<string> = [];
    const warn = console.warn;
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    try {
      // The cards' own names: read as they are, nothing said.
      expect(campaignLineageOfView(viewOf([CardName.ECOLINE, CardName.THORGATE]))).deep.eq([CardName.ECOLINE, CardName.THORGATE]);
      // The self model outranks the grant (a «Реструктуризация» rewrites the lineage this mission deploys).
      expect(campaignLineageOfView(viewOf([CardName.ECOLINE], [CardName.HELION]))).deep.eq([CardName.HELION]);
      expect(said).deep.eq([]);
      // An old spelling — the name the server resolves and the client has no card for — is a broken contract, said ONCE.
      expect(campaignLineageOfView(viewOf([CardName.ECOLINE, 'Thorgate']))).deep.eq([CardName.ECOLINE, 'Thorgate']);
      campaignLineageOfView(viewOf(['Thorgate']));
      expect(said).to.have.length(1);
      expect(said[0]).to.match(/^\[invariant\] campaign-lineage:unknown-card — the lineage names «Thorgate»/);
    } finally {
      console.warn = warn;
    }
  });

  it('«Тендеры»: an ARMED restore carries the picks the redeal still holds across the new deal identity, clamps to the new limits and keeps the page', () => {
    const before = input(true);
    ensureStartWizard('p1', initialCardsSignature(before), wizardSteps(before).map((st) => st.id));
    consoleStartState.corp = CardName.CREDICOR;
    consoleStartState.preludes = [CardName.LOAN, CardName.DONATION];
    consoleStartState.projects = [CardName.ANTS];
    consoleStartState.stepIdx = 2;
    expect(startRedealRestoreArmed()).to.eq(false);
    armStartRedealRestore();
    expect(startRedealRestoreArmed()).to.eq(true);
    // A view that still carries the OLD deal (a poll ahead of the answer) is not the redeal: the record stays armed.
    restoreStartPicksAfterRedeal(before);
    expect(startRedealRestoreArmed(), 'the old deal never consumes the restore').to.eq(true);
    // The server redealt the preludes (a «Пересмотр прологов» that kept Loan) and served the selection again.
    const after = {
      ...before,
      options: [
        cardOption(titles.SELECT_CORPORATION_TITLE, [CardName.THARSIS_REPUBLIC, CardName.CREDICOR], 1, 1),
        cardOption(titles.SELECT_PRELUDE_TITLE, [CardName.LOAN, CardName.BUSINESS_EMPIRE, CardName.ECCENTRIC_SPONSOR, CardName.GALILEAN_MINING], 2, 2),
        cardOption(titles.SELECT_PROJECTS_TITLE, [CardName.BIRDS, CardName.ANTS, CardName.FISH], 0, 10),
      ],
    } as unknown as SelectInitialCardsModel;
    ensureStartWizard('p1', initialCardsSignature(after), wizardSteps(after).map((st) => st.id));
    // The redeal is the SAME table, its deal changed in place — never a fresh start (a reset re-dealt every card already
    // lying there: the owner's frames of 2026-11-09). The page, the picks and the visited steps stand…
    expect(consoleStartState.signature, 'the new deal identity is adopted').to.eq(initialCardsSignature(after));
    expect(consoleStartState.corp, 'the table survives the redeal').to.eq(CardName.CREDICOR);
    expect(consoleStartState.stepIdx).to.eq(2);
    restoreStartPicksAfterRedeal(after);
    expect(consoleStartState.corp, '…and the restore keeps what the deal still holds').to.eq(CardName.CREDICOR);
    expect(consoleStartState.preludes).to.deep.eq([CardName.LOAN]);
    expect(consoleStartState.projects).to.deep.eq([CardName.ANTS]);
    expect(consoleStartState.stepIdx).to.eq(2);
    expect(startRedealRestoreArmed(), 'one restore per arm').to.eq(false);
    // A restore with nothing armed changes nothing.
    consoleStartState.corp = undefined;
    restoreStartPicksAfterRedeal(after);
    expect(consoleStartState.corp).to.eq(undefined);
    clearStartRedealRestore();
  });

  it('«Тендеры» (§19): a selection with tenders has NO step of its own — the door is the dock block; the steps are the server ones', () => {
    const plain = input(true);
    expect(wizardSteps(plain).map((st) => st.id), 'no tenders').to.deep.eq(['corp', 'prelude', 'projects']);
    const withTenders = {...plain, tenders: [{instance: 't0', id: 'openCall', status: 'held', window: 'start'}]} as unknown as SelectInitialCardsModel;
    const steps = wizardSteps(withTenders);
    expect(steps.map((st) => st.id), 'the tender executes on the page it changes — never before it').to.deep.eq(['corp', 'prelude', 'projects']);
    const piles = startDockPiles(steps, {corp: undefined, preludes: [], ceo: undefined, projects: []}, 0);
    expect(piles.map((pile) => pile.id)).to.deep.eq(['corp', 'prelude', 'projects']);
    expect(initialCardsSignature(withTenders), 'the deal identity never reads the tenders').to.eq(initialCardsSignature(plain));
  });

  it('«Субсидия на исследования»: every EXECUTED copy takes 1 M€ off the starting-hand card in the money mirror, priced by the same rule as the server (floor included)', () => {
    const viewOf = (tenders: unknown) => ({
      thisPlayer: {color: 'red'},
      game: {gameOptions: {campaign: {
        final: true, missionSlot: 3, rewardMode: 'tenders',
        grants: [{seat: 0, color: 'red', bonusMegaCredits: 0, corporations: [CardName.CREDICOR, CardName.THORGATE, CardName.HELION], titlePoints: []}],
      }}},
      campaignTenders: tenders,
    } as unknown as PlayerViewModel);
    expect(campaignWizardExtra(viewOf(undefined)).subsidies).to.eq(0);
    expect(campaignWizardExtra(viewOf([{instance: 'a', id: 'researchSubsidy', status: 'held'}])).subsidies, 'held is not executed').to.eq(0);
    const two = campaignWizardExtra(viewOf([{instance: 'a', id: 'researchSubsidy', status: 'executed'}, {instance: 'b', id: 'researchSubsidy', status: 'executed'}]));
    expect(two.subsidies).to.eq(2);
    expect(two.cardCostDelta, 'the lineage stacks no price').to.eq(0);
    expect(startCardPrice(3, two.cardCostDelta, two.subsidies)).to.eq(1);
    expect(startCardPrice(3, 0, 3), 'never below the 1 M€ floor').to.eq(1);
    // #281 · a company already at 1 M€ (Terralabs) keeps it: the server prices this hand at 1 (`startingHandCardPrice`)
    // — a wizard that said 0 offered a free hand the opening's check refused.
    expect(startCardPrice(1, 0, 2), 'a subsidy never makes the hand free').to.eq(1);
    expect(startCardPrice(1, 0, 0)).to.eq(1);
    expect(startCardPrice(-1, 0, 0), 'never below zero').to.eq(0);
    // The effective lineage (a restructuring rewrote it) outranks the frozen grant in the money mirror.
    const view = viewOf(undefined) as unknown as {campaignLineage?: ReadonlyArray<CardName>};
    view.campaignLineage = [CardName.ECOLINE, CardName.THORGATE, CardName.HELION];
    expect(campaignWizardExtra(view as unknown as PlayerViewModel).megaCredits).to.eq(36 + 48 + 42 - 2 * 42);
  });

  it('#281 · the wizard prices the opening from the purse the hand is BILLED from: the price of the whole company, the losses of its own deployment — the pick included', () => {
    // The wizard's purse and price for a mission-2 seat (`lineage` + the `pick` on the corporation step), read the way
    // the start scene reads them (`startCorpMc` / `campaignExtra` / `cardCost`). Each row is the SERVER's
    // `campaignStartingBudget` for the same company (tests/campaign/CampaignMissionSetup.spec.ts, #281).
    const wizardPurse = (lineage: Array<CardName>, pick: CardName, tenders?: unknown) => {
      const view = {
        thisPlayer: {color: 'red'},
        game: {gameOptions: {campaign: {
          final: false, missionSlot: 1,
          grants: [{seat: 0, color: 'red', bonusMegaCredits: 0, corporations: lineage, titlePoints: []}],
        }}},
        campaignTenders: tenders,
      } as unknown as PlayerViewModel;
      const extra = campaignWizardExtra(view, pick);
      return {megaCredits: campaignStartMoney(startingMegacredits(pick, 0) ?? 0, extra), cardCost: startCardPrice(cardCostForCorp(pick), extra.cardCostDelta, extra.subsidies)};
    };
    // The field's company: Ecoline 36 + Terralabs 14 − 42 = 8 M€ at Terralabs' stacked 1 M€ a card.
    expect(wizardPurse([CardName.ECOLINE], CardName.TERRALABS_RESEARCH)).to.deep.eq({megaCredits: 8, cardCost: 1});
    expect(wizardPurse([CardName.POLYPHEMOS], CardName.TERRALABS_RESEARCH)).to.deep.eq({megaCredits: 22, cardCost: 3});
    // «Pharmacy Union» in the company — led by it or merged — loses 4 M€ per microbe tag of its own before the bill:
    // 54 + 23 − 42 − 8 = 27, never the printed 35.
    expect(wizardPurse([CardName.PHARMACY_UNION], CardName.PHOBOLOG)).to.deep.eq({megaCredits: 27, cardCost: 3});
    expect(wizardPurse([CardName.PHOBOLOG], CardName.PHARMACY_UNION)).to.deep.eq({megaCredits: 27, cardCost: 3});
    // A subsidy executed before the pick made the company Terralabs-cheap: the hand stays at the 1 M€ floor.
    expect(wizardPurse([CardName.CREDICOR], CardName.TERRALABS_RESEARCH, [{instance: 'a', id: 'researchSubsidy', status: 'executed'}]).cardCost).to.eq(1);
  });

  it('stepComplete honors the SERVER min/max per step', () => {
    const steps = wizardSteps(input(true));
    const picks = {corp: CardName.CREDICOR, preludes: [CardName.LOAN], ceo: undefined, projects: []};
    expect(stepComplete(steps[0], picks)).to.eq(true); // corp: exactly 1
    expect(stepComplete(steps[1], picks)).to.eq(false); // preludes: 1 of 2
    expect(stepComplete(steps[2], picks)).to.eq(true); // projects: 0 is legal (min 0)
    expect(picksForStep(picks, 'prelude')).to.deep.eq([CardName.LOAN]);
  });

  it('response: one {type:card} per PRESENT option, server order (byte parity)', () => {
    const picks = {
      corp: CardName.CREDICOR,
      preludes: [CardName.LOAN, CardName.DONATION],
      ceo: undefined,
      projects: [CardName.BIRDS],
    };
    expect(buildInitialCardsResponse(input(true), picks)).to.deep.eq({
      type: 'initialCards',
      responses: [
        {type: 'card', cards: [CardName.CREDICOR]},
        {type: 'card', cards: [CardName.LOAN, CardName.DONATION]},
        {type: 'card', cards: [CardName.BIRDS]},
      ],
    });
    // No prelude expansion → 2 responses; buying nothing is an EMPTY cards
    // array (never an omitted response) — the desktop overlay contract.
    expect(buildInitialCardsResponse(input(false), {...picks, preludes: [], projects: []})).to.deep.eq({
      type: 'initialCards',
      responses: [
        {type: 'card', cards: [CardName.CREDICOR]},
        {type: 'card', cards: []},
      ],
    });
  });

  it('module state resets ONLY when the deal identity changes', () => {
    const sig = initialCardsSignature(input(true));
    ensureStartWizard('p1', sig);
    consoleStartState.corp = CardName.CREDICOR;
    consoleStartState.stepIdx = 2;
    // Same owner + same deal → picks survive (defer / re-render safety).
    ensureStartWizard('p1', sig);
    expect(consoleStartState.corp).to.eq(CardName.CREDICOR);
    expect(consoleStartState.stepIdx).to.eq(2);
    // A different player (hot-seat) or a new deal → clean slate.
    ensureStartWizard('p2', sig);
    expect(consoleStartState.corp).to.eq(undefined);
    expect(consoleStartState.stepIdx).to.eq(0);
  });

  it('signature covers every dealt set (a re-deal is a new wizard)', () => {
    const a = initialCardsSignature(input(true));
    const b = initialCardsSignature(input(false));
    expect(a).to.not.eq(b);
    expect(a).to.contain(titles.SELECT_PRELUDE_TITLE);
  });
});

/**
 * The SUMMARY's launch readout: the screen doubles as the setup's waiting
 * room, so it must say honestly whether the game is still waiting on somebody
 * — and whether the viewer's confirm is the LAST input it needs.
 */
function seat(color: Color, waiting: boolean, isMarsBot = false) {
  return {color, name: color, isWaitingForInput: waiting, isActive: false, isMarsBot: isMarsBot ? true : undefined};
}

/** Gen-1 RESEARCH = the initial-cards setup (see playerLabels). */
function view(seats: ReadonlyArray<ReturnType<typeof seat>>): PlayerViewModel {
  return {
    thisPlayer: seats[0],
    players: seats,
    game: {phase: Phase.RESEARCH, generation: 1, passedPlayers: []},
  } as unknown as PlayerViewModel;
}

describe('consoleStartState (T5 summary launch readout)', () => {
  it('a bot never owes a pick → the confirm LAUNCHES from the first frame', () => {
    // The fork's console target (1 human + 1 bot): MarsBot is never given a
    // waitingFor, so the summary opens straight on the «Begin the game» CTA.
    const state = startLaunchState(view([seat('blue', true), seat('red', false, true)]), ['blue']);
    expect(state.launches).to.eq(true);
    expect(state.pending).to.be.empty;
    expect(state.others.map((m) => m.status.category)).to.deep.eq(['ready']);
    expect(state.others[0].isMarsBot).to.eq(true);
  });

  it('solo: nobody else at the table → launches', () => {
    expect(startLaunchState(view([seat('blue', true)]), ['blue']).launches).to.eq(true);
  });

  it('another player still picking → waiting; the viewer never counts', () => {
    const state = startLaunchState(view([seat('blue', true), seat('red', true)]), ['blue', 'red']);
    expect(state.launches).to.eq(false);
    expect(state.pending.map((m) => m.color)).to.deep.eq(['red']);
    // The viewer IS in waitingFor (they hold the prompt) but is not somebody
    // to wait FOR — gating on them would block the summary against itself.
    expect(state.others.map((m) => m.color)).to.deep.eq(['red']);
    expect(state.others[0].picking).to.eq(true);
  });

  it('an un-landed poll falls back to the model — never a premature CTA', () => {
    // `waitingOnPlayers` sits at its [] default until the first (timer-armed)
    // poll returns. A bare [] reads to actionLabelForPlayer as "the server is
    // waiting on nobody", which would flash the launch CTA while red is still
    // choosing. The viewer is provably owed (they hold the summary), so a list
    // without them cannot be current — fall back to the model snapshot.
    const stillPicking = view([seat('blue', true), seat('red', true)]);
    expect(startLaunchState(stillPicking, []).launches).to.eq(false);
    expect(startLaunchState(stillPicking, undefined).launches).to.eq(false);
    // …and the same guard must not invent a wait against a ready bot.
    const botGame = view([seat('blue', true), seat('red', false, true)]);
    expect(startLaunchState(botGame, []).launches).to.eq(true);
  });

  it('the LIVE poll wins over the stale view: their pick landed → launches', () => {
    // While the viewer holds the initialCards prompt the playerView is NOT
    // refreshed (it would drop their partial picks), so red's model snapshot
    // still says "waiting". Only the poll knows red has since submitted — this
    // is exactly why waitingOnPlayers is threaded down to the scene.
    const stale = view([seat('blue', true), seat('red', true)]);
    expect(startLaunchState(stale, ['blue', 'red']).launches).to.eq(false);
    expect(startLaunchState(stale, ['blue']).launches).to.eq(true);
  });

  it('two humans on their summaries are BOTH pending (why the confirm is never gated)', () => {
    // Each sees the other as pending. If `launches === false` hard-blocked the
    // submit, neither could ever send — the wait would never end. The verb
    // changes, the press does not: this is the invariant that keeps it honest.
    const live: ReadonlyArray<Color> = ['blue', 'red'];
    const blue = startLaunchState(view([seat('blue', true), seat('red', true)]), live);
    const red = startLaunchState(view([seat('red', true), seat('blue', true)]), live);
    expect(blue.launches).to.eq(false);
    expect(red.launches).to.eq(false);
  });


  // ── the GAME START WORKSPACE view models ────────────────────────────────
  describe('the journey rail + selection dock models', () => {
    const steps = [
      {id: 'corp', input: {type: 'card', min: 1, max: 1, cards: []}},
      {id: 'prelude', input: {type: 'card', min: 2, max: 2, cards: []}},
      {id: 'projects', input: {type: 'card', min: 0, max: 10, cards: []}},
    ] as unknown as Parameters<typeof startJourneyItems>[0];

    it('preparation TABS: prerequisites gate the future, the summary unlocks last', () => {
      const none = {corp: undefined, preludes: [], ceo: undefined, projects: []};
      let items = startJourneyItems(steps, none, 0, new Set());
      expect(items.map((i) => i.state)).to.deep.eq(['current', 'locked', 'locked', 'locked']);
      const done = {corp: 'X' as never, preludes: ['A', 'B'] as never, ceo: undefined, projects: []};
      items = startJourneyItems(steps, done, 1, new Set([0, 1]));
      expect(items[0].state).to.eq('completed');
      expect(items[1].state).to.eq('current');
      expect(items[2].state).to.eq('available');
      expect(items[3].id).to.eq('summary');
      expect(items[3].state).to.eq('locked'); // zero projects is valid, but its screen is unseen

      items = startJourneyItems(steps, done, 2, new Set([0, 1, 2]));
      expect(items[2].state).to.eq('current');
      expect(items[3].state).to.eq('available');
    });

    it('deployment PROGRESS: a linear readout, never tabs', () => {
      const items = deploymentJourneyItems({
        corpPending: false, payPending: true, boughtCards: true, preludesLeft: 2, hasPreludes: true,
      });
      expect(items.map((i) => i.id)).to.deep.eq(['corp', 'pay', 'preludes', 'ready']);
      expect(items[0].state).to.eq('completed');
      expect(items[1].state).to.eq('current');
      expect(items[2].state).to.eq('locked');
      expect(items[3].state).to.eq('locked');
    });

    it('CAMPAIGN chapters: corp → BONUS → MERGE → payment → legacy, in the canonical press order', () => {
      // Base played, the bonus press stands; everything else WAITS behind it.
      const bonusing = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: true,
        hasBonus: true, bonusPending: true,
        hasMerge: true, mergePending: false, hasLegacy: true, legacyPending: false,
        preludesLeft: 1, hasPreludes: true,
      });
      expect(bonusing.map((i) => i.id)).to.deep.eq(['corp', 'bonus', 'merge', 'pay', 'legacy', 'preludes', 'ready']);
      expect(bonusing[1].state, 'the bonus press is CURRENT').to.eq('current');
      expect(bonusing[2].state, 'the merge waits behind the bonus').to.eq('locked');
      expect(bonusing[3].state, 'the payment waits behind the merge').to.eq('locked');

      // Bonus taken → the merge press is CURRENT; the payment still waits
      // (the hand was budgeted against the whole merged stack).
      const merging = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: true,
        hasBonus: true, bonusPending: false,
        hasMerge: true, mergePending: true, hasLegacy: true, legacyPending: false,
        preludesLeft: 1, hasPreludes: true,
      });
      expect(merging[1].state).to.eq('completed');
      expect(merging[2].state, 'the merge press is CURRENT').to.eq('current');
      expect(merging[3].state, 'the payment waits behind the merge').to.eq('locked');
      expect(merging[4].state, 'the legacy waits behind both').to.eq('locked');

      // Merge answered → the payment is the current press.
      const paying = deploymentJourneyItems({
        corpPending: false, payPending: true, boughtCards: true,
        hasBonus: true, bonusPending: false,
        hasMerge: true, mergePending: false, hasLegacy: true, legacyPending: false,
        preludesLeft: 1, hasPreludes: true,
      });
      expect(paying[2].state).to.eq('completed');
      expect(paying[3].state).to.eq('current');
      expect(paying[4].state).to.eq('locked');

      // Paid → the legacy press is CURRENT, preludes still locked.
      const receiving = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: true,
        hasBonus: true, bonusPending: false,
        hasMerge: true, mergePending: false, hasLegacy: true, legacyPending: true,
        preludesLeft: 1, hasPreludes: true,
      });
      expect(receiving[3].state).to.eq('completed');
      expect(receiving[4].state).to.eq('current');
      expect(receiving[5].state).to.eq('locked');

      // Everything answered → the preludes chapter opens as usual.
      const done = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: true,
        hasBonus: true, bonusPending: false,
        hasMerge: true, mergePending: false, hasLegacy: true, legacyPending: false,
        preludesLeft: 1, hasPreludes: true,
      });
      expect(done[4].state).to.eq('completed');
      expect(done[5].state).to.eq('current');
    });

    it('EVERY middle deployment stage is conditional — absent when its work is absent', () => {
      // No bought projects → no payment stage; no first action → no stage.
      const bare = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: false, preludesLeft: 0, hasPreludes: false,
      });
      expect(bare.map((i) => i.id)).to.deep.eq(['corp', 'ready']);
      expect(bare[1].state, 'nothing pending → READY is current').to.eq('current');
    });

    it('the FIRST ACTION is a conditional stage between the preludes and READY', () => {
      // Owed + preludes still playing → the stage exists, locked behind them.
      const during = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: false, preludesLeft: 2, hasPreludes: true,
        hasFirstAction: true, firstActionPending: true,
      });
      expect(during.map((i) => i.id)).to.deep.eq(['corp', 'preludes', 'firstAction', 'ready']);
      expect(during[2].state).to.eq('locked');
      expect(during[3].state).to.eq('locked');

      // Preludes done → the stage is CURRENT (waiting or live), READY locked:
      // the flow cannot complete around a mandatory action.
      const standing = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: false, preludesLeft: 0, hasPreludes: true,
        hasFirstAction: true, firstActionPending: true,
      });
      expect(standing[2].state).to.eq('current');
      expect(standing[3].state).to.eq('locked');

      // Resolved → completed, READY current — and the chapter STAYS visible.
      const done = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: false, preludesLeft: 0, hasPreludes: true,
        hasFirstAction: true, firstActionPending: false,
      });
      expect(done.map((i) => i.id)).to.deep.eq(['corp', 'preludes', 'firstAction', 'ready']);
      expect(done[2].state).to.eq('completed');
      expect(done[3].state).to.eq('current');
    });

    /*
     * THE BONUS CHAPTER (Head Start's «immediately take 2 actions») cannot be
     * declared in advance the way a corporation's first action can — which
     * prelude the player draws is not known until it is played — so it JOINS
     * the rail when the grant happens and stays, completed, afterwards. It
     * also LOCKS the first action and READY behind it: the flow cannot report
     * itself finished while the player is out on the board spending bonuses.
     */
    it('BONUS ACTIONS are a conditional chapter that locks everything after it', () => {
      const during = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: false, preludesLeft: 1, hasPreludes: true,
        hasBonusActions: true, bonusActionsPending: true,
        hasFirstAction: true, firstActionPending: true,
      });
      expect(during.map((i) => i.id)).to.deep.eq(['corp', 'preludes', 'bonusActions', 'firstAction', 'ready']);
      expect(during[2].state, 'the bonuses are what the player is doing').to.eq('current');
      expect(during[3].state, 'the first action waits behind them').to.eq('locked');
      expect(during[4].state).to.eq('locked');

      const spent = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: false, preludesLeft: 0, hasPreludes: true,
        hasBonusActions: true, bonusActionsPending: false,
      });
      expect(spent.map((i) => i.id)).to.deep.eq(['corp', 'preludes', 'bonusActions', 'ready']);
      expect(spent[2].state, 'the chapter STAYS, completed').to.eq('completed');
      expect(spent[3].state, 'nothing else owed → READY').to.eq('current');
    });

    it('a chapter only DECLARED by the pick is AHEAD — never a ✓ over bonuses nobody has granted yet', () => {
      const declared = (granted: boolean, left: number) => deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: false, preludesLeft: left, hasPreludes: true,
        hasBonusActions: true, bonusActionsPending: false, bonusActionsGranted: granted,
      })[2].state;
      expect(declared(false, 2), '«Фора» still waits in the queue').to.eq('locked');
      expect(declared(true, 1), 'spent, with another prelude still to play').to.eq('completed');
    });

    it('no bonus grant → no chapter at all (every middle stage is conditional)', () => {
      const items = deploymentJourneyItems({
        corpPending: false, payPending: false, boughtCards: false, preludesLeft: 0, hasPreludes: true,
      });
      expect(items.map((i) => i.id)).to.not.include('bonusActions');
    });

    it('committed selection preserves the exact dealt category map', () => {
      const items = committedStartJourneyItems(['corp', 'prelude', 'ceo', 'projects']);
      expect(items.map((item) => item.id)).to.deep.eq(['corp', 'prelude', 'ceo', 'projects', 'summary']);
      expect(items.every((item) => item.state === 'completed')).to.eq(true);
    });

    it('the SELECTION DOCK pre-mounts EVERY pile; cards lie only in the collected ones', () => {
      const picks = {corp: 'X' as never, preludes: ['A', 'B'] as never, ceo: undefined, projects: ['P'] as never};
      // A pile is a physical flight destination — it must exist from the
      // very first frame (an element that mounts after the flight is the
      // teleport bug this model change removed).
      const atStart = startDockPiles(steps, picks, 0);
      expect(atStart.map((pl) => pl.id)).to.deep.eq(['corp', 'prelude', 'projects']);
      expect(atStart.map((pl) => pl.count)).to.deep.eq([0, 0, 0]);
      expect(atStart.map((pl) => pl.collected)).to.deep.eq([false, false, false]);
      const atProjects = startDockPiles(steps, picks, 2);
      expect(atProjects.map((pl) => pl.count)).to.deep.eq([1, 2, 0]);
      expect(atProjects.map((pl) => pl.collected)).to.deep.eq([true, true, false]);
      const atSummary = startDockPiles(steps, picks, 3);
      expect(atSummary.map((pl) => pl.count)).to.deep.eq([1, 2, 1]);
    });

    it('the SUMMARY keeps only the informational trace — the backs physically left', () => {
      const picks = {corp: 'X' as never, preludes: ['A', 'B'] as never, ceo: undefined, projects: ['P'] as never};
      const atSummary = startDockPiles(steps, picks, 3);
      // Counts stay (the «КОРПОРАЦИЯ · 1» trace) — but NO physical backs may
      // duplicate the cards lying open in the summary tiles.
      expect(atSummary.map((pl) => pl.count)).to.deep.eq([1, 2, 1]);
      expect(atSummary.map((pl) => pl.backs)).to.deep.eq([0, 0, 0]);
    });

    it('dockDrift: the backs follow the FLYING cards, never the state flip', () => {
      const picks = {corp: 'X' as never, preludes: [], ceo: undefined, projects: []};
      // The collect pre-drifts −1: the flip to collected shows an EMPTY pile…
      const mid = startDockPiles(steps, picks, 1, {corp: -1});
      expect(mid[0].backs).to.eq(0);
      // …and the touchdown raises the drift — the back lands WITH the card.
      const landed = startDockPiles(steps, picks, 1, {corp: 0});
      expect(landed[0].backs).to.eq(1);
      driftDockPile('corp', 2);
      expect(consoleStartState.dockDrift['corp']).to.eq(2);
      clearDockDrift('corp');
      expect(consoleStartState.dockDrift['corp']).to.eq(undefined);
    });

    it('a fresh deal resets the VISITED set (first-visit stagger plays once per session)', () => {
      consoleStartState.visited.add(1);
      ensureStartWizard('p-other', 'sig-other');
      expect(consoleStartState.visited.size).to.eq(0);
    });

    it('a fresh deal resets the flow AND the lifetime hold (a rematch never inherits a stale claim)', () => {
      holdStartScene();
      consoleStartState.flow = 'deploying';
      ensureStartWizard('p-rematch', 'sig-rematch');
      expect(startSceneHeld()).to.eq(false);
      expect(consoleStartState.flow).to.eq('idle');
    });

    it('startFlowBusy: transitions lock input; idle and the live deployment do not', () => {
      consoleStartState.flow = 'idle';
      expect(startFlowBusy()).to.eq(false);
      consoleStartState.flow = 'deploying';
      expect(startFlowBusy()).to.eq(false);
      for (const flow of ['docking', 'returning', 'revealing-summary', 'stowing-summary', 'committing', 'materializing', 'completing', 'releasing'] as const) {
        consoleStartState.flow = flow;
        expect(startFlowBusy(), flow).to.eq(true);
      }
      consoleStartState.flow = 'idle';
    });

    it('the lifetime hold arms and releases explicitly', () => {
      releaseStartScene();
      expect(startSceneHeld()).to.eq(false);
      holdStartScene();
      expect(startSceneHeld()).to.eq(true);
      releaseStartScene();
      expect(startSceneHeld()).to.eq(false);
    });

    it("the start's own play keeps the frame alive apart from the lifetime hold, and a fresh deal clears it (P57 · FQ)", () => {
      releaseStartScene();
      setStartHeroPlaying(true);
      expect(startHeroPlaying(), 'a play the start armed is running').to.eq(true);
      expect(startSceneHeld(), 'never the lifetime hold — a reloaded start still leaves after its last prelude').to.eq(false);
      setStartHeroPlaying(false);
      expect(startHeroPlaying()).to.eq(false);
      setStartHeroPlaying(true);
      ensureStartWizard('p-rematch-2', 'sig-rematch-2');
      expect(startHeroPlaying(), 'a fresh deal never inherits a play').to.eq(false);
    });
  });

  describe('startParticipants (the preparation crew strip)', () => {
    it('every seat through the shared status brain, the viewer first', () => {
      const blue = 'blue' as Color;
      const red = 'red' as Color;
      const view = {
        thisPlayer: {color: blue},
        id: 'p1',
        game: {phase: Phase.RESEARCH, generation: 1, passedPlayers: []},
        players: [
          {color: red, name: 'Rival', isActive: false, isWaitingForInput: false},
          {color: blue, name: 'Me', isActive: false, isWaitingForInput: true},
        ],
      } as unknown as PlayerViewModel;
      const crew = startParticipants(view, [blue]);
      expect(crew.length).to.eq(2);
      expect(crew[0].self).to.eq(true);
      expect(crew[0].color).to.eq(blue);
      expect(crew[1].self).to.eq(false);
      // The live poll says only BLUE is still owed — RED reads ready.
      expect(crew[0].status.category).to.eq('active');
      expect(crew[1].status.category).to.not.eq('active');
    });
  });

  describe('the workspace breadcrumb (СТАРТ ПАРТИИ › <ГРУППА> › <ЭТАП>)', () => {
    it('wizard: subject = the step GROUP, stage = Selection / Purchase', () => {
      expect(wizardCrumb('corp')).to.deep.eq({subject: 'Corporation', stage: 'Selection'});
      expect(wizardCrumb('prelude')).to.deep.eq({subject: 'Preludes', stage: 'Selection'});
      expect(wizardCrumb('ceo')).to.deep.eq({subject: 'CEO', stage: 'Selection'});
      // The projects step IS a purchase — its stage says so.
      expect(wizardCrumb('projects')).to.deep.eq({subject: 'Projects', stage: 'Purchase'});
      // The summary is a subject of its own, no mutable stage.
      expect(wizardCrumb(undefined)).to.deep.eq({subject: 'Summary', stage: ''});
    });

    it('deployment: a prelude’s «ВАРИАНТ» step names the card and the stage (P44) — over every other beat', () => {
      const base = {embedActive: false, corpPending: false, payPending: false, corpPick: false};
      expect(deploymentCrumb({...base, variantSubject: 'Atmospheric Enhancers'}))
        .to.deep.eq({subject: 'Atmospheric Enhancers', stage: 'Variant'});
      expect(deploymentCrumb({...base, variantSubject: ''})).to.deep.eq({subject: 'Preludes', stage: 'Playing'});
    });

    it('deployment: an OWED step names the coming stage under its card (PC05 Spire · GW) — the embed still outranks it, the first action never takes it back', () => {
      const base = {embedActive: false, corpPending: false, payPending: false, corpPick: false};
      const owedStep = {subject: 'Spire', stage: 'Card discard'};
      expect(deploymentCrumb({...base, owedStep, firstAction: true})).to.deep.eq({subject: 'Spire', stage: 'Card discard'});
      expect(deploymentCrumb({...base, owedStep, embedActive: true, embedSubject: 'Spire', embedPhase: 'Card draw'}))
        .to.deep.eq({subject: 'Spire', stage: 'Card draw'});
    });

    it('deployment: the beat drives the tail — corp play / payment / preludes', () => {
      const base = {embedActive: false, corpPending: false, payPending: false, corpPick: false};
      expect(deploymentCrumb({...base, corpPending: true}))
        .to.deep.eq({subject: 'Corporation', stage: 'Playing'});
      // Merger's corporation pick is still the CORPORATION group.
      expect(deploymentCrumb({...base, corpPick: true}))
        .to.deep.eq({subject: 'Corporation', stage: 'Playing'});
      expect(deploymentCrumb({...base, payPending: true}))
        .to.deep.eq({subject: 'Projects', stage: 'Purchase'});
      expect(deploymentCrumb(base)).to.deep.eq({subject: 'Preludes', stage: 'Playing'});
      // …and a game with none never names them: the line stays where the corporation was played.
      expect(deploymentCrumb({...base, hasPreludes: false})).to.deep.eq({subject: 'Corporation', stage: 'Playing'});
      expect(deploymentCrumb({...base, hasPreludes: true})).to.deep.eq({subject: 'Preludes', stage: 'Playing'});
    });

    it('the FIRST-ACTION stage: the subject returns to the corporation, one-word tail', () => {
      const base = {embedActive: false, corpPending: false, payPending: false, corpPick: false};
      expect(deploymentCrumb({...base, firstAction: true}))
        .to.deep.eq({subject: 'Corporation', stage: 'First action'});
      // An embedded follow-up of the action still outranks it (deeper step).
      expect(deploymentCrumb({...base, firstAction: true, embedActive: true, embedSubject: 'Valley Trust'}))
        .to.deep.eq({subject: 'Valley Trust', stage: 'Card draw'});
    });

    it('the BONUS-ACTION stage: the subject is the card that granted them', () => {
      const base = {embedActive: false, corpPending: false, payPending: false, corpPick: false};
      expect(deploymentCrumb({...base, bonusAction: true, bonusSource: 'Head Start'}))
        .to.deep.eq({subject: 'Head Start', stage: 'Action'});
      // No source known yet → the honest generic group, never a blank subject.
      expect(deploymentCrumb({...base, bonusAction: true}))
        .to.deep.eq({subject: 'Preludes', stage: 'Action'});
    });

    it('the NESTED first action keeps the WINDOW as the subject', () => {
      // The corp's mandatory move spent as bonus action #1: the crumb stays in
      // «Фора» and only the tail names the item — the workspace never appears
      // to leave the window for a chapter of its own.
      const base = {embedActive: false, corpPending: false, payPending: false, corpPick: false};
      expect(deploymentCrumb({...base, bonusAction: true, firstAction: true, bonusSource: 'Head Start'}))
        .to.deep.eq({subject: 'Head Start', stage: 'First action'});
      // A standalone first action (no window) keeps its own grammar.
      expect(deploymentCrumb({...base, firstAction: true}))
        .to.deep.eq({subject: 'Corporation', stage: 'First action'});
    });

    it('an embedded reveal advances ONLY the tail: the source group keeps the subject', () => {
      const base = {embedActive: true, corpPending: false, payPending: false, corpPick: false};
      // No published phase → the honest generic «ДОБОР КАРТ».
      expect(deploymentCrumb({...base, embedSubject: 'Preludes'}))
        .to.deep.eq({subject: 'Preludes', stage: 'Card draw'});
      // The embedded surface hands its stage name UP — the crumb says it.
      expect(deploymentCrumb({...base, embedSubject: 'Corporation', embedPhase: 'Card draw'}))
        .to.deep.eq({subject: 'Corporation', stage: 'Card draw'});
      // The embed outranks a simultaneously-live pay beat (it is the deeper step).
      expect(deploymentCrumb({...base, payPending: true, embedSubject: 'Preludes'}).stage)
        .to.eq('Card draw');
    });
  });
  /**
   * THE MULTIPLAYER HAND-OVER. A submitted setup is NOT a started game: the
   * server holds the table until the last player confirms, so between the
   * commit and the real start sequence the viewer has NO prompt. Deriving
   * «the deployment began» from the missing wizard input turned that gap
   * into an EMPTY deployment (no queue, no hand dock, no way back once
   * minimized) — the latch below is the honest signal.
   */
  describe('the deployment LATCH + the waiting state', () => {
    const view = (waitingFor: unknown): PlayerViewModel => ({
      id: 'p1', thisPlayer: {color: 'red' as Color}, players: [], waitingFor,
    } as unknown as PlayerViewModel);

    beforeEach(() => {
      ensureStartWizard('owner', 'sig-await'); // a fresh deal clears the latch
      releaseStartScene();
    });
    afterEach(() => {
      ensureStartWizard('owner', 'sig-reset');
      releaseStartScene();
    });

    it('a fresh deal starts un-latched, and the latch survives the deployment prompt gaps', () => {
      expect(startDeploymentBegun()).to.be.false;
      markStartDeploymentBegun();
      expect(startDeploymentBegun()).to.be.true;
      // A prompt gap (no waitingFor at all) must NOT undo it.
      expect(startAwaitingOthers(view(undefined)), 'a latched deployment is never «awaiting»').to.be.false;
    });

    it('AWAITING = committed (the hold is armed), no wizard input, and the deployment has not begun', () => {
      // Before the commit there is no hold — the player is still picking.
      expect(startAwaitingOthers(view(undefined))).to.be.false;
      holdStartScene();
      expect(startAwaitingOthers(view(undefined)), 'sent, and the table is still confirming').to.be.true;
      // …and never while the viewer still holds their own wizard input.
      const wizard = {type: 'initialCards', options: []};
      expect(startAwaitingOthers(view(wizard)), 'the viewer still owes their own picks').to.be.false;
    });

    it('the minimized start names ITSELF (the shared task summary has no task to describe)', () => {
      const waiting = startDeferredSummary('awaiting-table');
      const live = startDeferredSummary('in-progress');
      const firstAction = startDeferredSummary('awaiting-first-action');
      expect(waiting.kickerKey).to.not.eq(live.kickerKey);
      expect(waiting.askKey).to.eq('Waiting for the rest of the table');
      expect(live.askKey).to.eq('Continue the start of the game');
      // The first-action wait names the ONE thing left honestly.
      expect(firstAction.kickerKey).to.eq('Start of the game · first action');
      expect(firstAction.askKey).to.eq('The first corporation action awaits your turn');
      // All offer the same way back — A returns to the start workspace.
      expect(waiting.returnKey).to.eq(live.returnKey);
      expect(firstAction.returnKey).to.eq(live.returnKey);
    });
  });

  /**
   * THE PERSONAL READING OF GEN-1 RESEARCH. The phase is a TABLE state: the
   * research barrier holds it until the LAST seat has played and paid, so a
   * multiplayer player who is done sits in gen-1 RESEARCH with no prompt —
   * owning a real hand whose paid cards are flying into the dock. The hand
   * dock's presence gate reads THIS, never the bare phase triple (which hid
   * the dock mid-delivery and left the flights with no landing rect; solo vs
   * MarsBot never showed it, the bot pre-seeds the barrier).
   */
  describe('startCorporationPlayed (the viewer\'s own setup is on the table)', () => {
    const view = (picked: ReadonlyArray<CardName>, tableau: ReadonlyArray<CardName>): PlayerViewModel => ({
      id: 'p1',
      pickedCorporationCard: picked.map((name) => ({name})),
      thisPlayer: {color: 'red' as Color, tableau: tableau.map((name) => ({name}))},
      players: [],
    } as unknown as PlayerViewModel);

    it('picked but NOT played (the deferred corporationPlay window) → false', () => {
      expect(startCorporationPlayed(view([CardName.THARSIS_REPUBLIC], []))).to.be.false;
    });

    it('played → true, and it stays true through the wait for the other seats', () => {
      expect(startCorporationPlayed(view([CardName.THARSIS_REPUBLIC], [CardName.THARSIS_REPUBLIC]))).to.be.true;
    });

    it('nothing picked yet (the wizard is still live) → false', () => {
      expect(startCorporationPlayed(view([], [])), 'no corporation chosen').to.be.false;
    });

    it('a tableau holding someone ELSE\'s cards but not the picked corp → false', () => {
      // The tableau is never matched loosely — only the corporation the
      // viewer actually chose counts as «my setup is played».
      expect(startCorporationPlayed(view([CardName.THARSIS_REPUBLIC], [CardName.ANTS]))).to.be.false;
    });
  });
});

/**
 * THE STARTING HAND'S REQUIREMENT HEAD-UP. The initial buy is a pick FOR
 * LATER, so it speaks the very same DRAFT voice the between-generation draft
 * workspace does — through the SAME shared `cardAvailability` model, never a
 * second filter of its own. These two helpers are what the start scene's
 * status rail and its fullscreen viewer read.
 */
describe('consoleStartState (start-hand availability)', () => {
  function card(name: CardName, reasons?: ReadonlyArray<UnplayableReason>): CardModel {
    return (reasons === undefined ? {name} : {name, unplayableReasons: reasons}) as CardModel;
  }
  const oxygen: UnplayableReason = {
    type: 'globalParameter', globalParameter: 'oxygen',
    message: 'Requires ${0}% oxygen', params: ['4'], current: 0, requirement: true,
  };
  const lostOcean: UnplayableReason = {
    type: 'globalParameter', globalParameter: 'oceans',
    message: 'Requires ${0} ocean(s) or fewer', params: ['3'], current: 9,
    requirement: true, unattainable: true,
  };
  // The M€ line the engine also produces at the start (no corporation, no
  // money YET) — NOT a printed requirement, so the draft voice drops it.
  const money: UnplayableReason = {type: 'megacredits', message: 'Requires ${0} M€', params: ['9']};

  it('an unmet printed requirement is PENDING (amber) — the game can still get there', () => {
    const view = startCardAvailability(card(CardName.ANTS, [oxygen, money]));
    expect(view?.severity).eq('pending');
    expect(view?.tone).eq('warning');
    // Only the requirement speaks — the money line is this moment's problem.
    expect(view?.reasons.map((r) => r.type)).to.deep.eq(['globalParameter']);
  });

  it('a provably lost requirement is MISSED (red)', () => {
    const view = startCardAvailability(card(CardName.ANTS, [lostOcean]));
    expect(view?.severity).eq('missed');
    expect(view?.tone).eq('danger');
  });

  it('affordability ALONE says nothing — the player has no corporation yet', () => {
    expect(startCardAvailability(card(CardName.ANTS, [money]))).is.undefined;
  });

  it('a card with no reasons at all says nothing', () => {
    expect(startCardAvailability(card(CardName.ANTS))).is.undefined;
    expect(startCardAvailability(undefined)).is.undefined;
  });

  it('the two-row zone is reserved for the WHOLE step, so a focus move never resizes the grid', () => {
    const projects = [card(CardName.BIRDS), card(CardName.ANTS, [oxygen, money]), card(CardName.FISH)];
    expect(stepShowsAvailability(projects), 'one card with something to say reserves it').is.true;
    // …and a step nothing speaks for keeps the compact rail: the corporation
    // step (no project cards, no reasons) and a fully-reachable project set.
    expect(stepShowsAvailability([card(CardName.BIRDS), card(CardName.FISH)])).is.false;
    expect(stepShowsAvailability([card(CardName.ANTS, [money])]), 'money is not a requirement').is.false;
    expect(stepShowsAvailability([])).is.false;
  });
});

/**
 * THE STATUS RAIL'S FOCUS COMMIT. Card-specific rail payload (name +
 * availability + pick state) may publish only when the stage transition has
 * settled AND the deal cinematic is not holding the cards — the exact
 * boundary that removes the «появилось → исчезло → появилось» flash on the
 * prelude → projects hop (the rail is a sibling of the step pane, so no pane
 * hold ever covered it).
 */
describe('consoleStartState (startRailCommitted — the rail focus commit)', () => {
  const committed = (dealActive: boolean, transitionPhase: StartTransitionPhase) =>
    startRailCommitted({dealActive, transitionPhase});

  it('idle scene, no deal → committed (the rail reacts to every ordinary d-pad move at once)', () => {
    expect(committed(false, 'idle')).is.true;
  });

  it('the deal cinematic HOLDS the rail — a card still under `.con-deal-hold` has no name here', () => {
    expect(committed(true, 'idle')).is.false;
  });

  it('EVERY input-locked transition phase holds the rail — including the commit frame, deal or not', () => {
    // The flash's exact window: `stepIdx` flips in 'committing-stage', three
    // phases before the new surface may paint — and the no-deal re-entry
    // (LT back, reduced motion) has no deal to hide behind at all.
    for (const phase of FORWARD_PHASES) {
      if (phase === 'stabilizing-focus') {
        continue;
      }
      expect(committed(false, phase), phase).is.false;
    }
  });

  it('releases on the SETTLE phase — the same beat that reopens selection input', () => {
    // 'stabilizing-focus' is «the entrance settled»: the surface is revealed,
    // focus is real, the player may act — so the rail speaks immediately
    // (never a debounce, never a timer past this point).
    expect(committed(false, 'stabilizing-focus')).is.true;
    // …unless the deal is still dealing (the projects step): then the deal's
    // own end is the release edge.
    expect(committed(true, 'stabilizing-focus')).is.false;
  });
});

describe('consoleStartState (abortStartTender — a refused tender answer lets go)', () => {
  it('the busy instance, the opening restructuring and the armed pick restore are cleared by the refusal battery of the transport', () => {
    armStartRedealRestore();
    consoleStartState.tenderBusy = 't-1';
    consoleStartState.restructureOpening = 't-1';
    expect(startRedealRestoreArmed()).to.be.true;
    abortStartTender();
    expect(startRedealRestoreArmed(), 'a deal that never changed restores nothing').to.be.false;
    expect(consoleStartState.tenderBusy).to.be.undefined;
    expect(consoleStartState.restructureOpening).to.be.undefined;
  });
});

describe('consoleStartState (wait graph R12 — the first action’s submit latch has an ending)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  const wait = (ms: number): Promise<void> => motion.advance(ms);
  beforeEach(() => ensureStartWizard('r12', `sig-${Math.random()}`));

  afterEach(() => {
    motion.uninstall();
  });

  it('a plain REFUSAL (no view at all) lets the latch go through the transport’s refusal battery', () => {
    beginFirstActSubmit();
    expect(consoleStartState.firstAct.submitting).to.be.true;
    abortStartTender(); // the battery’s start entry
    expect(consoleStartState.firstAct.submitting, 'A re-arms').to.be.false;
  });

  it('the answer ends it once; a later ending of the same submit is a no-op', () => {
    const seq = beginFirstActSubmit();
    expect(endFirstActSubmit(undefined, 'answered')).to.be.true;
    expect(endFirstActSubmit(seq, 'safety')).to.be.false;
    expect(consoleStartState.firstAct.submitting).to.be.false;
  });

  it('a submit nobody answers is BOUNDED by its own safety', async () => {
    beginFirstActSubmit(30);
    await wait(80);
    expect(consoleStartState.firstAct.submitting).to.be.false;
  });

  it('an older press’s safety never releases a newer submit', async () => {
    const first = beginFirstActSubmit(30);
    consoleStartState.firstAct.submitting = false; // the scene let it go (the stage left)
    beginFirstActSubmit(500); // the next press
    await wait(80);
    expect(endFirstActSubmit(first, 'safety'), 'the old id names nothing').to.be.false;
    expect(consoleStartState.firstAct.submitting, 'the new press still stands').to.be.true;
  });
});

describe('consoleStartState (wait graph R8 — a release that could not run is owed, never latched)', () => {
  beforeEach(() => {
    ensureStartWizard('r8', `sig-${Math.random()}`);
    holdStartScene();
    consoleStartState.flow = 'deploying';
  });

  it('a release abandoned by a torn-down scene hands the flow back — the next mount may run it', () => {
    const run = beginStartSceneRelease();
    expect(consoleStartState.flow).to.eq('completing');
    expect(abandonStartSceneRelease(run)).to.be.true;
    expect(consoleStartState.flow, 'no longer «already releasing»').to.eq('deploying');
    expect(startSceneHeld(), 'the hold is still owed a release').to.be.true;
    // …and the next release completes it.
    const again = beginStartSceneRelease();
    completeStartSceneRelease(again);
    expect(startSceneHeld()).to.be.false;
    expect(consoleStartState.flow).to.eq('idle');
  });

  it('an OLD run’s abandon never undoes a NEWER release in flight', () => {
    const old = beginStartSceneRelease();
    consoleStartState.flow = 'deploying'; // the unmount reset the busy flow
    const fresh = beginStartSceneRelease(); // the restored scene releases
    expect(abandonStartSceneRelease(old)).to.be.false;
    expect(consoleStartState.flow).to.eq('completing');
    completeStartSceneRelease(fresh);
    expect(startSceneHeld()).to.be.false;
  });

  it('a release of an earlier DEAL never touches the new one (rematch)', () => {
    const run = beginStartSceneRelease();
    ensureStartWizard('r8', 'a-new-deal');
    consoleStartState.flow = 'completing'; // whatever the new deal is doing
    expect(abandonStartSceneRelease(run)).to.be.false;
    expect(consoleStartState.flow).to.eq('completing');
  });
});
