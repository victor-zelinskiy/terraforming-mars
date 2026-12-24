import {expect} from 'chai';
import {campaignFinalePicksCorporation} from '../../src/common/campaign/CampaignTypes';
import {Game} from '../../src/server/Game';
import {Player} from '../../src/server/Player';
import {GameOptions} from '../../src/server/game/GameOptions';
import {CardName} from '../../src/common/cards/CardName';
import {cast} from '../../src/common/utils/utils';
import {SelectCard} from '../../src/server/inputs/SelectCard';
import {ICorporationCard, isICorporationCard} from '../../src/server/cards/corporation/ICorporationCard';
import {Server} from '../../src/server/models/ServerModel';
import {newCorporationCard} from '../../src/server/createCard';
import {
  campaignCorporationQueue,
  campaignStartingBudget,
  expectedCorporationCount,
  campaignSetupResumeInput,
  grantCarriedProjectCards,
  runCampaignDeploymentChain,
} from '../../src/server/campaign/CampaignMissionSetup';
import {computeMissionStandings} from '../../src/server/campaign/missionStandings';
import {Merger} from '../../src/server/cards/promo/Merger';
import {CAMPAIGN_MERGE_COST} from '../../src/common/campaign/CampaignTypes';
import {SelectInitialCards} from '../../src/server/inputs/SelectInitialCards';
import {IGame} from '../../src/server/IGame';

const CARRIED = CardName.ACQUIRED_COMPANY;

function missionOptions(overrides: Partial<GameOptions['campaign'] & {final: boolean}> = {}, lineage0: Array<CardName> = [CardName.CREDICOR]): Partial<GameOptions> {
  const final = overrides.final ?? false;
  return {
    corporateEra: true,
    bannedCards: [CardName.MERGER, ...lineage0],
    campaign: {
      campaignId: 'ctest',
      campaignName: 'Test Campaign',
      missionSlot: final ? 3 : 1,
      missionCount: 4,
      final,
      grants: [
        {seat: 0, color: 'blue', bonusMegaCredits: 5, corporations: lineage0, titlePoints: []},
        {seat: 1, color: 'red', bonusMegaCredits: 0, corporations: [], titlePoints: []},
      ],
    },
  };
}

function newMissionGame(options: Partial<GameOptions>, carried: Array<CardName> = []): {game: IGame, p1: Player, p2: Player} {
  const p1 = new Player('Alice', 'blue', false, 0, 'p-camp-a');
  const p2 = new Player('Bruno', 'red', false, 0, 'p-camp-b');
  p1.campaignSeat = 0;
  p2.campaignSeat = 1;
  if (carried.length > 0) {
    p1.campaignCarriedCards = [...carried];
  }
  const game = Game.newInstance('g-camp-mission', [p1, p2], p1, 's-camp', options, 0.42);
  return {game, p1, p2};
}

describe('CampaignMissionSetup', () => {
  it('reservation: a carried project card is removed from the deck before any deal', () => {
    const {game, p1, p2} = newMissionGame(missionOptions(), [CARRIED]);
    expect(game.projectDeck.drawPile.map((c) => c.name)).not.includes(CARRIED);
    expect(game.projectDeck.discardPile.map((c) => c.name)).not.includes(CARRIED);
    expect(p1.dealtProjectCards.map((c) => c.name)).not.includes(CARRIED);
    expect(p2.dealtProjectCards.map((c) => c.name)).not.includes(CARRIED);
  });

  it('expected corporation counts: lineage + pick for missions 2-3, lineage only for a final that deploys a full company', () => {
    const m2 = newMissionGame(missionOptions());
    expect(expectedCorporationCount(m2.p1)).eq(2);
    expect(expectedCorporationCount(m2.p2)).eq(1);

    const m4 = newMissionGame(missionOptions({final: true}, [CardName.CREDICOR, CardName.THORGATE, CardName.PHOBOLOG]));
    expect(expectedCorporationCount(m4.p1)).eq(3);
  });

  it('the deployment chain is STAGED: base → bonus → merge(+fee) → legacy', () => {
    const {game, p1} = newMissionGame(missionOptions(), [CARRIED]);
    p1.pickedCorporationCard = newCorporationCard(CardName.THORGATE)!;
    // Two bought starting cards (the affordability the deployment must honor).
    p1.cardsInHand.push(...p1.dealtProjectCards.slice(0, 2));

    runCampaignDeploymentChain(p1, {deferCardPayment: false});

    // Stage 1 — only the base is on the tableau; the bonus press stands next.
    expect(p1.playedCards.filter(isICorporationCard).map((c) => c.name)).deep.eq([CardName.CREDICOR]);
    // Credicor 57 − 2×3 M€ hand purchase (synchronous in this variant); the
    // BONUS has not arrived yet — its press owns it.
    expect(p1.megaCredits).eq(57 - 6);
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('campaignBonus');
    expect((p1.getWaitingFor() as any).startGamePrompt?.bonus?.megaCredits).eq(5);
    expect((game as any).researchedPlayers.has(p1.id)).is.false;

    // Stage 2 — the bonus press grants the comeback M€.
    p1.process({type: 'option'});
    expect(p1.megaCredits).eq(57 - 6 + 5);
    expect(p1.campaignBonusGranted).is.true;
    const merge = cast(p1.getWaitingFor(), SelectCard<ICorporationCard>);
    expect(merge.cards.map((c) => c.name)).deep.eq([CardName.THORGATE]);
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('corporationMerge');

    // Stage 3 — the merge press plays the pick on top of the base AND charges
    // the Merger-rule fee (42 M€, auto-paid in the same drain when only M€
    // can pay) — AFTER the new corp's own resources, exactly as Merger does.
    p1.process({type: 'card', cards: [CardName.THORGATE]});
    expect(p1.playedCards.filter(isICorporationCard).map((c) => c.name)).deep.eq([CardName.CREDICOR, CardName.THORGATE]);
    expect(p1.megaCredits).eq(57 - 6 + 5 + 48 - 42);
    expect(p1.campaignMergeFeesPaid).eq(1);
    // The carried card has NOT arrived yet — the legacy stage owns it.
    expect(p1.cardsInHand).has.length(2);
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('campaignLegacy');
    expect((p1.getWaitingFor() as any).startGamePrompt?.legacy?.cards).eq(1);

    // Stage 4 — the legacy press: the carried card joins the hand FREE, with
    // NO reveal batch (the owner sees it face-up in the queue; the client
    // flies it into the dock exactly like the bought projects).
    p1.process({type: 'option'});
    expect(p1.cardsInHand.map((c) => c.name)).includes(CARRIED);
    expect(p1.cardsInHand).has.length(3);
    expect(p1.campaignCarriedGranted).is.true;
    expect(p1.cardDrawReveals).is.empty;
    // Exactly once: a re-grant is a no-op.
    grantCarriedProjectCards(p1);
    expect(p1.cardsInHand).has.length(3);
    // The queue is empty after the full chain (idempotent by tableau).
    expect(campaignCorporationQueue(p1)).is.empty;
    // Only the LAST stage released the player into the research barrier.
    expect((game as any).researchedPlayers.has(p1.id)).is.true;
  });

  it('the CANONICAL deferred order: base → bonus → merge(+fee) → hand payment', () => {
    const {p1} = newMissionGame(missionOptions());
    p1.pickedCorporationCard = newCorporationCard(CardName.THORGATE)!;
    // Two bought starting cards, paid by their own press (the deferred beat).
    p1.cardsInHand.push(...p1.dealtProjectCards.slice(0, 2));

    runCampaignDeploymentChain(p1, {deferCardPayment: true});

    // Base's own resources first; the BONUS press is the next beat.
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('campaignBonus');
    expect(p1.megaCredits).eq(57);

    p1.process({type: 'option'});
    expect(p1.megaCredits).eq(57 + 5);
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('corporationMerge');

    // The merge press: the pick plays, its fee auto-pays from the assembled
    // capital, and only THEN the hand payment press is offered — the bill
    // arrives after every corporation's capital and every fee.
    p1.process({type: 'card', cards: [CardName.THORGATE]});
    expect(p1.megaCredits).eq(57 + 5 + 48 - 42);
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('corporationPay');

    p1.process({type: 'option'});
    expect(p1.megaCredits).eq(57 + 5 + 48 - 42 - 6);
  });

  it('the hand\'s bill asks for no more than the seat holds: a rival\'s microbe took from the purse after the opening was checked', () => {
    const {game, p1} = newMissionGame(missionOptions());
    p1.pickedCorporationCard = newCorporationCard(CardName.THORGATE)!;
    p1.cardsInHand.push(...p1.dealtProjectCards.slice(0, 2));
    runCampaignDeploymentChain(p1, {deferCardPayment: true});
    p1.process({type: 'option'});
    p1.process({type: 'card', cards: [CardName.THORGATE]});
    p1.megaCredits = 4;
    const marker = Server.getWaitingFor(p1, p1.getWaitingFor()!)?.startGamePrompt;
    expect([marker?.kind, marker?.payment?.megacredits], 'the prompt names what will be charged').deep.eq(['corporationPay', 4]);
    p1.process({type: 'option'});
    expect(p1.megaCredits).eq(0);
    expect(game.gameLog.some((line) => line.message.includes('had left the purse before the bill')), 'the rest is named').is.true;
  });

  it('a crash mid-sequence resumes exactly where it stopped (queue skips played corps)', () => {
    const {p1} = newMissionGame(missionOptions());
    const picked = newCorporationCard(CardName.THORGATE)!;
    p1.pickedCorporationCard = picked;
    // Simulate the crash: only the lineage base got played.
    p1.playCorporationCard(newCorporationCard(CardName.CREDICOR)!, {holdResearchRelease: true});
    const queue = campaignCorporationQueue(p1);
    expect(queue.map((c) => c.name)).deep.eq([CardName.THORGATE]);
  });

  it('reload recovery reconstructs the exact owed STAGE (base → bonus → merge → fee → legacy → done)', () => {
    const {p1} = newMissionGame(missionOptions(), [CARRIED]);
    p1.pickedCorporationCard = newCorporationCard(CardName.THORGATE)!;

    // Fresh mission 2: the BASE press is owed first.
    const base = campaignSetupResumeInput(p1);
    expect((base as any)?.startGamePrompt?.kind).eq('corporationPlay');
    expect(cast(base, SelectCard<ICorporationCard>).cards[0].name).eq(CardName.CREDICOR);

    // Base played, crash: the BONUS press is what's owed.
    p1.playCorporationCard(newCorporationCard(CardName.CREDICOR)!, {holdResearchRelease: true});
    const bonus = campaignSetupResumeInput(p1);
    expect((bonus as any)?.startGamePrompt?.kind).eq('campaignBonus');
    expect((bonus as any)?.startGamePrompt?.bonus?.megaCredits).eq(5);

    // Bonus granted, crash: the MERGE press is what's owed.
    p1.campaignBonusGranted = true;
    const merge = campaignSetupResumeInput(p1);
    expect((merge as any)?.startGamePrompt?.kind).eq('corporationMerge');
    expect(cast(merge, SelectCard<ICorporationCard>).cards[0].name).eq(CardName.THORGATE);

    // Merge played but the FEE not yet charged (a reload can land exactly
    // there — the payment is a deferred beat): the recovery re-raises the
    // merge stage, whose press now only completes it (charges the 42 M€).
    p1.playCorporationCard(newCorporationCard(CardName.THORGATE)!, {holdResearchRelease: true});
    const fee = campaignSetupResumeInput(p1);
    expect((fee as any)?.startGamePrompt?.kind).eq('corporationMerge');

    // Fee charged: the LEGACY press is what's owed.
    p1.campaignMergeFeesPaid = 1;
    const legacy = campaignSetupResumeInput(p1);
    expect((legacy as any)?.startGamePrompt?.kind).eq('campaignLegacy');
    expect((legacy as any)?.startGamePrompt?.legacy?.cards).eq(1);

    // Cards granted: the chain is done — nothing left to resume.
    grantCarriedProjectCards(p1);
    expect(campaignSetupResumeInput(p1)).is.undefined;
  });

  it('campaignStartingBudget matches what the deployment actually grants (a fee per ADDITIONAL corp)', () => {
    const {p1} = newMissionGame(missionOptions());
    const picked = newCorporationCard(CardName.THORGATE)!;
    const budget = campaignStartingBudget(p1, picked);
    expect(budget.megaCredits).eq(57 + 5 + 48 - 42);
    expect(budget.cardCost).eq(3);

    // Final mission (3-corp lineage, no pick): TWO additional corps → 2×42.
    const m4 = newMissionGame(missionOptions({final: true}, [CardName.CREDICOR, CardName.THORGATE, CardName.PHOBOLOG]));
    const finalBudget = campaignStartingBudget(m4.p1, undefined);
    expect(finalBudget.megaCredits).eq(57 + 5 + 48 + 23 - 2 * 42);
  });

  it('#272 · a lineage that cannot pay its merger fees still STARTS: the budget never goes below zero, the empty pick is taken, a fee is capped at what the seat holds and its waived rest named', () => {
    // 14 (Terralabs) + 23 (PhoboLog) + 30 (Mining Guild) + 5 (the bonus) − 2 × 42 = −12: the fees outrun the stacks.
    const lineage = [CardName.TERRALABS_RESEARCH, CardName.PHOBOLOG, CardName.MINING_GUILD];
    const options = missionOptions({final: true}, lineage);
    (options.campaign!.grants[1] as any).corporations = [CardName.HELION, CardName.TERACTOR, CardName.INTERPLANETARY_CINEMATICS];
    const {game, p1} = newMissionGame(options);
    expect(campaignStartingBudget(p1, undefined).megaCredits, 'never below zero').eq(0);

    // THE OPENING: the empty pick of projects is taken (a budget below zero refused every answer, this one too).
    const opening = cast(p1.getWaitingFor(), SelectInitialCards);
    const responses = opening.options.map((part) => {
      const pick = cast(part, SelectCard);
      return {type: 'card' as const, cards: part === opening.inputs.project ? [] : pick.cards.slice(0, pick.config.min).map((card) => card.name)};
    });
    p1.process({type: 'initialCards', responses});
    expect(p1.initialCardSelectionDone, 'the opening is answered').is.true;

    // THE DEPLOYMENT: base → bonus → two merges. PhoboLog's stack pays its fee whole (19 + 23 = 42); Mining Guild's
    // brings 30 against 42 — the seat pays 30, and the 12 it cannot pay are named, never silently lost.
    (game as any).playerHasPickedCorporationCard(p1, undefined);
    runCampaignDeploymentChain(p1, {deferCardPayment: false});
    p1.process({type: 'option'});
    p1.process({type: 'card', cards: [CardName.PHOBOLOG]});
    p1.process({type: 'card', cards: [CardName.MINING_GUILD]});
    expect(p1.playedCards.filter(isICorporationCard).map((c) => c.name)).deep.eq(lineage);
    expect(p1.megaCredits, 'everything it held went to the fees').eq(0);
    expect(p1.campaignMergeFeesPaid, 'both fees settled').eq(2);
    const capped = game.gameLog.filter((line) => line.message.includes('capped merger fee'));
    expect(capped.length, 'one fee was capped, and said so').eq(1);
    expect(capped[0].data[1]?.value, 'the waived rest').eq('12');
  });

  it('#272 · a fee short at ITS stage is OWED, not waived: the next merge\'s stack pays it, nothing is named, and the carry survives a save', () => {
    // 14 (Terralabs) + 23 (PhoboLog) + 60 (Teractor), no bonus, against 2 × 42: the lineage CAN pay (97 − 84 = 13) —
    // but the first fee meets only 37 M€ on the seat.
    const lineage = [CardName.TERRALABS_RESEARCH, CardName.PHOBOLOG, CardName.TERACTOR];
    const options = missionOptions({final: true}, lineage);
    (options.campaign!.grants[0] as any).bonusMegaCredits = 0;
    (options.campaign!.grants[1] as any).corporations = [CardName.HELION, CardName.CREDICOR, CardName.INTERPLANETARY_CINEMATICS];
    const {game, p1} = newMissionGame(options);
    expect(campaignStartingBudget(p1, undefined).megaCredits, 'what the lineage keeps').eq(13);

    const opening = cast(p1.getWaitingFor(), SelectInitialCards);
    p1.process({type: 'initialCards', responses: opening.options.map((part) => {
      const pick = cast(part, SelectCard);
      return {type: 'card' as const, cards: part === opening.inputs.project ? [] : pick.cards.slice(0, pick.config.min).map((card) => card.name)};
    })});
    (game as any).playerHasPickedCorporationCard(p1, undefined);
    runCampaignDeploymentChain(p1, {deferCardPayment: false});
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind, 'no bonus press: the first merge').eq('corporationMerge');
    p1.process({type: 'card', cards: [CardName.PHOBOLOG]});
    // The first stage paid all it held (37) and CARRIES the 5 it could not — in the save, since the queue is not saved.
    expect(p1.megaCredits).eq(0);
    expect(p1.campaignMergeFeeOwed, 'carried').eq(5);
    expect(p1.serialize().campaignMergeFeeOwed, 'in the save').eq(5);
    p1.process({type: 'card', cards: [CardName.TERACTOR]});
    // Teractor's 60 pay the second fee AND the carried 5 (47): the seat keeps what the lineage keeps.
    expect(p1.megaCredits, 'capital − both fees').eq(13);
    expect(p1.campaignMergeFeeOwed, 'nothing left owed').eq(0);
    expect(game.gameLog.filter((line) => line.message.includes('capped merger fee')), 'nothing waived — nothing named').deep.eq([]);
  });

  describe('#281 · the starting hand\'s bill is paid from the purse its opening was checked against — one price, one capital', () => {
    // A mission-2 seat with no comeback bonus: `lineage` deploys first (its first corporation is the base), `pick` is
    // the corporation chosen at the opening and merged on top. Every illegal state the engine reports is collected: a
    // bill larger than the seat holds is CLAMPED by the stock — the seat loses all it has and the rest is forgiven.
    function openMission(lineage: Array<CardName>, pick: CardName) {
      const options = missionOptions({}, lineage);
      (options.campaign!.grants[0] as any).bonusMegaCredits = 0;
      const {game, p1} = newMissionGame(options);
      const illegal: Array<string> = [];
      (game as any).logIllegalState = (description: string) => illegal.push(description);
      const picked = newCorporationCard(pick)!;
      p1.dealtCorporationCards.push(picked);
      return {p1, illegal, purse: campaignStartingBudget(p1, picked)};
    }

    /** The opening through the server's own check: the pick and the first `bought` dealt projects. */
    function answerOpening(p1: Player, pick: CardName, bought: number): Array<CardName> {
      const opening = cast(p1.getWaitingFor(), SelectInitialCards);
      const projects = p1.dealtProjectCards.slice(0, bought).map((card) => card.name);
      p1.process({type: 'initialCards', responses: opening.options.map((part) => {
        if (part === opening.inputs.corp) {
          return {type: 'card' as const, cards: [pick]};
        }
        const select = cast(part, SelectCard);
        return {type: 'card' as const, cards: part === opening.inputs.project ? projects : select.cards.slice(0, select.config.min).map((card) => card.name)};
      })});
      return projects;
    }

    /** The opening, then the deployment to the hand's bill, paid. */
    function openAndPay(lineage: Array<CardName>, pick: CardName, bought: number) {
      const {p1, illegal, purse} = openMission(lineage, pick);
      const projects = answerOpening(p1, pick, bought);
      expect(p1.cardsInHand.map((card) => card.name), 'the opening is accepted').deep.eq(projects);
      runCampaignDeploymentChain(p1, {deferCardPayment: true});
      p1.process({type: 'card', cards: [pick]});
      const capital = p1.megaCredits;
      const bill = (p1.getWaitingFor() as any).startGamePrompt;
      expect(bill?.kind, 'the hand\'s bill is the next stage').eq('corporationPay');
      p1.process({type: 'option'});
      return {purse, capital, billed: bill.payment.megacredits as number, after: p1.megaCredits, illegal};
    }

    it('the field\'s evening: a 3 M€ base merging Terralabs is checked at 1 M€ a card — the bill charges 1, never 3', () => {
      // Ecoline 36 + Terralabs 14 − the 42 M€ merge fee = 8 M€ at the bill; the opening priced the stacked company
      // (Terralabs' 1 M€) and let 4 cards through. The bill priced the BASE alone (3 M€): «Adjusting -12 megacredits
      // when player has 8» — the seat lost its 8 M€ and the other 4 were forgiven.
      const {purse, capital, billed, after, illegal} = openAndPay([CardName.ECOLINE], CardName.TERRALABS_RESEARCH, 4);
      expect(purse).deep.eq({megaCredits: 8, cardCost: 1});
      expect(capital, 'the capital at the bill is the purse').eq(purse.megaCredits);
      expect(billed, 'the bill is the opening\'s own price').eq(4 * purse.cardCost);
      expect(after).eq(8 - 4);
      expect(illegal, 'nothing clamped').deep.eq([]);
    });

    it('a 5 M€ base merging Terralabs: the purse stacks 3 M€ a card, and so does the bill', () => {
      // Polyphemos 50 + Terralabs 14 − 42 = 22 M€; 7 cards at the stacked 3 M€ = 21 fit — at Polyphemos' 5 M€ alone
      // the bill would be 35.
      const {purse, capital, billed, after, illegal} = openAndPay([CardName.POLYPHEMOS], CardName.TERRALABS_RESEARCH, 7);
      expect(purse).deep.eq({megaCredits: 22, cardCost: 3});
      expect(capital).eq(22);
      expect(billed).eq(21);
      expect(after).eq(1);
      expect(illegal).deep.eq([]);
    });

    it('the other way round — a Terralabs base merging Polyphemos — is not billed BELOW the price the purse promised', () => {
      // Terralabs 14 + Polyphemos 50 − 42 = 22 M€ at 3 M€ a card: the wizard and the check said 21 for 7 cards; the
      // base's own 1 M€ billed 7 — the same disagreement, forgiving the seat the other 14.
      const {purse, billed, after, illegal} = openAndPay([CardName.TERRALABS_RESEARCH], CardName.POLYPHEMOS, 7);
      expect(purse).deep.eq({megaCredits: 22, cardCost: 3});
      expect(billed).eq(21);
      expect(after).eq(1);
      expect(illegal).deep.eq([]);
    });

    const unionCompanies: Array<[CardName, CardName]> = [[CardName.PHARMACY_UNION, CardName.PHOBOLOG], [CardName.PHOBOLOG, CardName.PHARMACY_UNION]];
    for (const [lineage, pick] of unionCompanies) {
      it(`Pharmacy Union in the company (${lineage} + ${pick}): the purse is what stands on the seat at the bill — its own diseases took 8 M€`, () => {
        // 54 + 23 − 42 = 35 printed; the Union's own two microbe tags («incl. this») take 4 M€ each before the bill:
        // 27. A purse of 35 let 10 cards (30 M€) through, and the bill met 27: «Adjusting -30 megacredits when player
        // has 27».
        const refused = openMission([lineage], pick);
        expect(refused.purse).deep.eq({megaCredits: 27, cardCost: 3});
        expect(() => answerOpening(refused.p1, pick, 10), 'an opening the bill could not take is refused').throws(/Too many cards selected/);
        expect(refused.p1.cardsInHand).is.empty;

        const {purse, capital, billed, after, illegal} = openAndPay([lineage], pick, 9);
        expect(capital, 'the capital at the bill IS the purse (the common mirror pins the card)').eq(purse.megaCredits);
        expect(billed).eq(27);
        expect(after).eq(0);
        expect(illegal).deep.eq([]);
      });
    }
  });

  it('the merge fee IS the Merger prelude\'s own cost — the common mirror may never drift', () => {
    expect(CAMPAIGN_MERGE_COST).eq(Merger.mergerCost);
  });

  it('final mission: no corporations dealt, the selection has no corp step, «Штаб» plays the whole lineage', () => {
    const lineage = [CardName.CREDICOR, CardName.THORGATE, CardName.PHOBOLOG];
    const options = missionOptions({final: true}, lineage);
    // Both seats hold a full 3-corp lineage by mission 4.
    (options.campaign!.grants[1] as any).corporations = [CardName.HELION, CardName.TERACTOR, CardName.INTERPLANETARY_CINEMATICS];
    const {game, p1, p2} = newMissionGame(options);
    expect(p1.dealtCorporationCards).is.empty;
    // Preludes/projects steps are untouched; the corp step is omitted.
    const selection = new SelectInitialCards(p1, () => undefined);
    expect(selection.inputs.corp).is.undefined;
    expect(selection.inputs.project).is.not.undefined;

    // Complete both selections (no corp pick) through the game's own barrier.
    (game as any).playerHasPickedCorporationCard(p1, undefined);
    (game as any).playerHasPickedCorporationCard(p2, undefined);
    expect(p1.initialCardSelectionDone).is.true;
    // The deployment prompt's subject is the FIRST lineage corporation.
    const waiting = cast(p1.getWaitingFor(), SelectCard<ICorporationCard>);
    expect(waiting.cards[0].name).eq(CardName.CREDICOR);

    // The «Штаб» deployment is the SAME canonical sequence: base press →
    // bonus press → one MERGE press per remaining lineage corp, each charging
    // the Merger-rule fee AGAIN (missions 3–4 pay for corp №3 too).
    runCampaignDeploymentChain(p1, {deferCardPayment: false});
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('campaignBonus');
    p1.process({type: 'option'});
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('corporationMerge');
    expect(cast(p1.getWaitingFor(), SelectCard<ICorporationCard>).cards[0].name).eq(CardName.THORGATE);
    p1.process({type: 'card', cards: [CardName.THORGATE]});
    expect((p1.getWaitingFor() as any).startGamePrompt?.kind).eq('corporationMerge');
    expect(cast(p1.getWaitingFor(), SelectCard<ICorporationCard>).cards[0].name).eq(CardName.PHOBOLOG);
    p1.process({type: 'card', cards: [CardName.PHOBOLOG]});

    const corps = p1.playedCards.filter(isICorporationCard).map((c) => c.name);
    expect(corps).deep.eq(lineage);
    // All three starting M€ stacks (D4) + the 5 M€ bonus − TWO merge fees.
    expect(p1.megaCredits).eq(57 + 48 + 23 + 5 - 2 * 42);
    expect(p1.campaignMergeFeesPaid).eq(2);
  });

  it('a THREE-mission finale (a lineage of two) still DRAFTS its third corporation: corps dealt, the corp step kept, three expected', () => {
    // The owner, 2026-11-07: the finale's company is THREE corporations; a route of three missions grows only two.
    const lineage = [CardName.CREDICOR, CardName.THORGATE];
    const options = missionOptions({final: true}, lineage);
    (options.campaign as any).missionSlot = 2;
    (options.campaign as any).missionCount = 3;
    (options.campaign!.grants[1] as any).corporations = [CardName.HELION, CardName.TERACTOR];
    const {p1, p2} = newMissionGame(options);
    expect(campaignFinalePicksCorporation(lineage.length)).is.true;
    expect(campaignFinalePicksCorporation(3)).is.false;
    expect(p1.dealtCorporationCards).is.not.empty;
    expect(p2.dealtCorporationCards).is.not.empty;
    const selection = new SelectInitialCards(p1, () => undefined);
    expect(selection.inputs.corp).is.not.undefined;
    // Lineage of two + the pick = the company of three; the pick merges like every additional corporation.
    expect(expectedCorporationCount(p1)).eq(3);
  });

  it('an ordinary game is untouched: no reservation, no bonus, expected count 1', () => {
    const p1 = new Player('Solo1', 'blue', false, 0, 'p-ord-a');
    const p2 = new Player('Solo2', 'red', false, 0, 'p-ord-b');
    const game = Game.newInstance('g-ordinary', [p1, p2], p1, 's-ord', {corporateEra: true}, 0.42);
    expect(game.gameOptions.campaign).is.undefined;
    expect(expectedCorporationCount(p1)).eq(1);
    const before = p1.megaCredits;
    p1.playCorporationCard(newCorporationCard(CardName.CREDICOR)!);
    expect(p1.megaCredits).eq(before + 57);
    expect(p1.campaignCarriedGranted).is.false;
  });

  it('computeMissionStandings: shared places (competition ranking) via the shared comparator', () => {
    const fakePlayer = (seat: number, total: number, megaCredits: number) => ({
      campaignSeat: seat,
      megaCredits,
      getVictoryPoints: () => ({total}),
      playedCards: {filter: () => []},
    });
    const game = {players: [
      fakePlayer(0, 60, 20),
      fakePlayer(1, 60, 20), // full tie with seat 0
      fakePlayer(2, 60, 10), // same VP, lower M€ — the M€ tie-break decides
      fakePlayer(3, 40, 99),
    ]} as unknown as IGame;
    const standings = computeMissionStandings(game);
    expect(standings.map((s) => [s.seat, s.place])).deep.eq([[0, 1], [1, 1], [2, 3], [3, 4]]);
    expect(standings[0].tiedWith).deep.eq([1]);
    expect(standings[1].tiedWith).deep.eq([0]);
    expect(standings[2].tiedWith).is.empty;
  });
});
