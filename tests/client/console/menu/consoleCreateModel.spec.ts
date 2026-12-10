import {expect} from 'chai';
import {BoardName} from '@/common/boards/BoardName';
import {CardName} from '@/common/cards/CardName';
import {
  createGameState,
  resetCreateGameState,
  setGameMode,
  setPlayerCount,
  setSessionMode,
  setSlotName,
} from '@/client/components/create/premium/createGameState';
import {buildCreateGamePayloadFromPremiumState} from '@/client/components/create/premium/buildCreateGamePayload';
import {RandomMAOptionType} from '@/common/ma/RandomMAOptionType';
import {
  addDisabledReason,
  addHuman,
  botSeated,
  botSecondShiftCap,
  clampCreateCursors,
  consoleCreateUi,
  CREATE_DECKS,
  crewRows,
  cycleCreateDeck,
  cycleSlotColor,
  deckNavStep,
  deckRowCount,
  devCardsAvailable,
  devCardsCount,
  editorAdjust,
  editorFields,
  expansionRows,
  jumpToFirstIssue,
  launchIssues,
  launchReady,
  mapRows,
  participantTypeOptions,
  removeHuman,
  resetConsoleCreateUi,
  ruleRows,
  rulesDeckRows,
  seatBot,
  seatBotNeedsConfirm,
  selectMap,
  stepCampaignChance,
  stepCampaignMissionCount,
  stepCampaignRewardMode,
  stepCampaignTenderOffer,
  campaignSeatCount,
  campaignTenderOfferReading,
  campaignChanceAvailable,
  setCreateLayoutWide,
  toggleBotSecondShift,
  toggleBotExtraCorporations,
  toggleExpansion,
  toggleRule,
  unseatBot,
  RULES_WIDE_GRID_COLS,
} from '@/client/console/menu/consoleCreateModel';

describe('consoleCreateModel', () => {
  beforeEach(() => {
    resetCreateGameState();
    resetConsoleCreateUi();
    createGameState.config.players.forEach((_, i) => setSlotName(i, `Player ${i + 1}`));
  });

  describe('deck ring + navigation', () => {
    it('cycles decks in both directions with wrap-around', () => {
      expect(cycleCreateDeck('crew', 1)).to.eq('rules');
      expect(cycleCreateDeck('map', 1)).to.eq('crew');
      expect(cycleCreateDeck('crew', -1)).to.eq('map');
    });

    it('steps vertical lists and clamps at the edges', () => {
      expect(deckNavStep('crew', 0, 'down', 3)).to.eq(1);
      expect(deckNavStep('crew', 0, 'up', 3)).to.eq(0);
      expect(deckNavStep('crew', 2, 'down', 3)).to.eq(2);
      // left/right are not meaningful on a vertical deck → undefined.
      expect(deckNavStep('crew', 0, 'left', 3)).to.eq(undefined);
    });

    it('walks the 2-column expansions grid without row wrap', () => {
      // 7 items → rows: [0,1], [2,3], [4,5], [6].
      expect(deckNavStep('expansions', 0, 'right', 7)).to.eq(1);
      expect(deckNavStep('expansions', 1, 'right', 7)).to.eq(1); // right edge
      expect(deckNavStep('expansions', 2, 'left', 7)).to.eq(2); // left edge
      expect(deckNavStep('expansions', 1, 'down', 7)).to.eq(3);
      expect(deckNavStep('expansions', 5, 'down', 7)).to.eq(5); // would exit grid
      expect(deckNavStep('expansions', 4, 'down', 7)).to.eq(6);
      expect(deckNavStep('expansions', 6, 'up', 7)).to.eq(4);
      // The WIDE creator walks three columns (nine plates — Prelude 2): ▼ a whole row of three, the right edge at 2.
      expect(deckNavStep('expansions', 1, 'down', 9, {wide: true})).to.eq(4);
      expect(deckNavStep('expansions', 2, 'right', 9, {wide: true})).to.eq(2);
      expect(deckNavStep('expansions', 1, 'right', 9, {wide: true})).to.eq(2);
      expect(deckNavStep('expansions', 7, 'down', 9, {wide: true})).to.eq(7);
    });

    it('the WIDE creator (TR68): the crew is a ROW (◀ ▶ walk it, felt edges, ▲ ▼ stay), the rules a two-column grid', () => {
      const wide = {wide: true};
      expect(deckNavStep('crew', 0, 'right', 3, wide)).to.eq(1);
      expect(deckNavStep('crew', 2, 'right', 3, wide)).to.eq(2);
      expect(deckNavStep('crew', 0, 'left', 3, wide), 'the edge is felt — the deck ring is LB / RB').to.eq(0);
      expect(deckNavStep('crew', 1, 'down', 3, wide)).to.eq(1);
      expect(deckNavStep('rules', 0, 'right', 7, wide)).to.eq(1);
      expect(deckNavStep('rules', 1, 'down', 7, wide)).to.eq(3);
      expect(deckNavStep('rules', 5, 'down', 7, wide), 'would exit the grid').to.eq(5);
      expect(deckNavStep('rules', 6, 'up', 7, wide)).to.eq(4);
      // The Deck keeps its vertical lists.
      expect(deckNavStep('rules', 0, 'down', 7, {wide: false})).to.eq(1);
      expect(deckNavStep('crew', 0, 'left', 3, {wide: false})).to.eq(undefined);
    });

    it('walks the map SHOWCASE grid (P44 · ER): ◀ ▶ the ring, ▲ ▼ a row with a wall, ▼ into a short row lands on the last', () => {
      const grid = {mapCols: 4};
      expect(deckNavStep('map', 0, 'right', 11, grid)).to.eq(1);
      expect(deckNavStep('map', 10, 'right', 11, grid), 'the ring wraps').to.eq(0);
      expect(deckNavStep('map', 0, 'left', 11, grid)).to.eq(10);
      expect(deckNavStep('map', 1, 'down', 11, grid)).to.eq(5);
      expect(deckNavStep('map', 1, 'up', 11, grid), 'a wall').to.eq(1);
      expect(deckNavStep('map', 7, 'down', 11, grid), 'into the short last row → its last map').to.eq(10);
      expect(deckNavStep('map', 9, 'down', 11, grid), 'nothing below — a wall').to.eq(9);
    });
  });

  describe('crew roster', () => {
    it('lists humans + the ADD plate for a fresh multiplayer party', () => {
      const rows = crewRows();
      expect(rows).to.have.length(3); // 2 default players + add
      expect(rows[0].kind).to.eq('human');
      expect(rows[2].kind).to.eq('add');
      expect(botSeated()).to.eq(false);
    });

    it('adds a human up to the max, then disables the ADD plate', () => {
      for (let i = createGameState.config.players.length; i < 6; i++) {
        expect(addHuman()).to.eq(i);
        setSlotName(i, `P${i}`);
      }
      expect(createGameState.config.players).to.have.length(6);
      expect(addHuman()).to.eq(undefined);
      expect(addDisabledReason()).to.eq('The party is full');
      const add = crewRows().at(-1);
      expect(add?.kind).to.eq('add');
      expect(add?.kind === 'add' && add.enabled).to.eq(false);
    });

    it('removes a specific non-creator participant and re-slots', () => {
      addHuman();
      const names = createGameState.config.players.map((p) => p.name);
      removeHuman(1);
      const after = createGameState.config.players;
      expect(after).to.have.length(2);
      expect(after[0].name).to.eq(names[0]);
      expect(after[1].name).to.eq(names[2]);
      expect(after[1].slot).to.eq(1);
      expect(after[0].isCreator).to.eq(true);
    });

    it('never removes the creator or shrinks below the minimum', () => {
      removeHuman(0);
      expect(createGameState.config.players).to.have.length(2);
      removeHuman(1);
      expect(createGameState.config.players).to.have.length(2);
    });

    it('keeps colours unique when cycling into a taken colour (swap)', () => {
      const [a, b] = createGameState.config.players;
      const colorA = a.color;
      const colorB = b.color;
      cycleSlotColor(0, 1); // red → green (taken by b) → swap
      expect(createGameState.config.players[0].color).to.eq(colorB);
      expect(createGameState.config.players[1].color).to.eq(colorA);
    });
  });

  describe('MarsBot participant', () => {
    it('a seated bot lets the party shrink to a LONE human — the server runs that as official solo', () => {
      seatBot(); // 2 humans → the multiplayer bot seat.
      removeHuman(1);
      expect(createGameState.config.players).to.have.length(1);
      expect(botSeated()).to.eq(true);
      expect(crewRows().map((r) => r.kind)).to.deep.eq(['human', 'bot', 'add']);
      // A second bot is still impossible; humans can be re-added (up to 4).
      const options = participantTypeOptions();
      expect(options[0].enabled).to.eq(true);
      expect(options[1].enabled).to.eq(false);
      expect(options[1].disabledReasonKey).to.eq('Only one MarsBot per party');
    });

    it("the desktop 'marsbot' mode reads as a seated bot with the solo add-seat reason", () => {
      setGameMode('marsbot');
      expect(botSeated()).to.eq(true);
      expect(addDisabledReason()).to.eq('Solo vs MarsBot keeps one human seat — unseat the bot to grow the party');
      const options = participantTypeOptions();
      expect(options[0].enabled).to.eq(false);
    });

    it('seating the bot never shrinks the roster (mode B) — no confirm needed', () => {
      expect(seatBotNeedsConfirm()).to.eq(false);
      const names = createGameState.config.players.map((p) => p.name);
      seatBot(); // 2 humans → the multiplayer bot seat.
      expect(createGameState.config.gameMode).to.eq('multiplayer');
      expect(createGameState.config.players.map((p) => p.name)).to.deep.eq(names);
      unseatBot();
      expect(botSeated()).to.eq(false);
    });

    it('exposes difficulty + second shift + extra corporations + remove fields for the bot editor', () => {
      seatBot();
      const fields = editorFields({kind: 'bot'}).map((f) => f.id);
      expect(fields).to.deep.eq(['difficulty', 'secondShift', 'extraCorporations', 'remove']);
    });

    it('«дополнительные корпорации бота» is a switch beside the difficulty: OFF for a new setup, ◄/► and A flip it, the bot row names it', () => {
      seatBot();
      expect(createGameState.config.botExtraCorporations).to.eq(false);
      expect(crewRows().find((r) => r.kind === 'bot')).to.include({extraCorporations: false});
      expect(editorAdjust({kind: 'bot'}, 'extraCorporations', 1)).to.eq(true);
      expect(createGameState.config.botExtraCorporations).to.eq(true);
      expect(crewRows().find((r) => r.kind === 'bot')).to.include({extraCorporations: true});
      toggleBotExtraCorporations();
      expect(createGameState.config.botExtraCorporations).to.eq(false);
    });

    it('«вторая смена» is a switch beside the difficulty: ◄/► flip it, the cap follows the difficulty, Easy has it too', () => {
      seatBot();
      expect(createGameState.config.botSecondShift).to.eq(true);
      expect(crewRows().find((r) => r.kind === 'bot')).to.include({secondShift: true});
      expect(editorAdjust({kind: 'bot'}, 'secondShift', 1)).to.eq(true);
      expect(createGameState.config.botSecondShift).to.eq(false);
      expect(crewRows().find((r) => r.kind === 'bot')).to.include({secondShift: false});
      toggleBotSecondShift();
      expect(createGameState.config.botSecondShift).to.eq(true);
      expect(botSecondShiftCap()).to.eq(4); // the ladder's top rung — Normal reaches 4 in a long game (the 16+ band, 2026-11-07)
      createGameState.config.botDifficulty = 'brutal';
      expect(botSecondShiftCap()).to.eq(4);
      // Easy has the rule too (one card from the 7th generation): the row names it.
      createGameState.config.botDifficulty = 'easy';
      expect(botSecondShiftCap()).to.eq(3);
      expect(crewRows().find((r) => r.kind === 'bot')).to.include({secondShift: true});
      // A LONG map pinned (Amazonis Planitia, 2026-11-08): the top rung reads one higher; a random map reads the printed ladder.
      createGameState.config.mapMode = 'specific';
      createGameState.config.mapId = BoardName.AMAZONIS_PLANITIA;
      expect(botSecondShiftCap()).to.eq(4);
      createGameState.config.botDifficulty = 'hard';
      expect(botSecondShiftCap()).to.eq(6); // one card higher on every difficulty
      createGameState.config.mapMode = 'random-all';
      expect(botSecondShiftCap()).to.eq(5);
    });

    it('hides trBoost editor field until the rule is on', () => {
      expect(editorFields({kind: 'human', index: 0}).map((f) => f.id)).to.deep.eq(['name', 'color']);
      createGameState.config.rules.trBoostEnabled = true;
      expect(editorFields({kind: 'human', index: 1}).map((f) => f.id)).to.deep.eq(['name', 'color', 'trBoost', 'remove']);
    });
  });

  describe('rules / expansions / map decks', () => {
    it('toggles rules and hides the alt-Venus rule without the Venus expansion', () => {
      expect(ruleRows().map((r) => r.meta.id)).to.include('alternativeVenusBoard');
      toggleExpansion('venus');
      expect(ruleRows().map((r) => r.meta.id)).to.not.include('alternativeVenusBoard');
      const before = createGameState.config.rules.draftVariant;
      toggleRule('draftVariant');
      expect(createGameState.config.rules.draftVariant).to.eq(!before);
    });

    it('offers fast mode in every setup (no expansion gate), off by default, and toggles it', () => {
      const row = ruleRows().find((r) => r.meta.id === 'fastMode');
      expect(row, 'fast mode is a rule row').to.not.eq(undefined);
      expect(row?.value).to.eq(false);
      toggleExpansion('venus');
      expect(ruleRows().map((r) => r.meta.id), 'not tied to an expansion').to.include('fastMode');
      toggleRule('fastMode');
      expect(createGameState.config.rules.fastMode).to.eq(true);
    });

    it('shows the test-mode rule only while a seat is taken by admin', () => {
      expect(ruleRows().map((r) => r.meta.id)).to.not.include('testMode');
      setSlotName(0, ' Admin ');
      expect(ruleRows().map((r) => r.meta.id)).to.include('testMode');
      setSlotName(0, 'Player 1');
      expect(ruleRows().map((r) => r.meta.id)).to.not.include('testMode');
    });

    it('offers the guaranteed-cards sub-row only for admin WITH test mode on', () => {
      const devRows = () => rulesDeckRows().filter((r) => r.kind === 'devCards');
      expect(devCardsAvailable()).to.be.false;
      expect(devRows()).to.have.length(0);

      // Admin alone is not enough — it is a SUB-setting of test mode.
      setSlotName(0, 'admin');
      expect(devCardsAvailable()).to.be.false;

      toggleRule('testMode');
      expect(devCardsAvailable()).to.be.true;
      expect(devRows()).to.have.length(1);

      // Losing the admin seat withdraws the sub-row even with the flag left on.
      setSlotName(0, 'Player 1');
      expect(devCardsAvailable()).to.be.false;
      expect(devRows()).to.have.length(0);
    });

    it('appends the sub-row, so every rule keeps its jump-to-issue index', () => {
      setSlotName(0, 'admin');
      toggleRule('testMode');
      const rows = rulesDeckRows();
      const rules = ruleRows();
      expect(rows).to.have.length(rules.length + 1);
      rules.forEach((rule, i) => {
        const row = rows[i];
        expect(row.kind).to.eq('rule');
        expect(row.kind === 'rule' && row.rule.meta.id).to.eq(rule.meta.id);
      });
      expect(rows[rows.length - 1].kind).to.eq('devCards');
      expect(deckRowCount('rules')).to.eq(rows.length);
    });

    it('CAMPAIGN: each rolled rule\u2019s chance dial stands right under it, only while it is on', () => {
      const dialAt = (id: string) => rulesDeckRows().findIndex((r) => r.kind === 'chance' && r.id === id);
      const ruleAt = (id: string) => rulesDeckRows().findIndex((r) => r.kind === 'rule' && r.rule.meta.id === id);
      createGameState.config.rules.randomMilestonesAwards = true;
      createGameState.config.rules.randomBoardTiles = true;
      // A single game rolls nothing — the rule is the rule.
      expect(campaignChanceAvailable('randomMA')).to.be.false;
      expect(campaignChanceAvailable('shuffleMap')).to.be.false;
      expect(dialAt('randomMA')).to.eq(-1);
      expect(dialAt('shuffleMap')).to.eq(-1);

      setSessionMode('campaign');
      expect(dialAt('randomMA')).to.eq(ruleAt('randomMilestonesAwards') + 1);
      expect(dialAt('shuffleMap')).to.eq(ruleAt('randomBoardTiles') + 1);
      expect(rulesDeckRows()[dialAt('randomMA')]).to.deep.eq({kind: 'chance', id: 'randomMA', chance: 20});
      // «Случайные места для тайлов» rolls at 10 % by default.
      expect(rulesDeckRows()[dialAt('shuffleMap')]).to.deep.eq({kind: 'chance', id: 'shuffleMap', chance: 10});

      // The WIDE creator's grid: one whole row of columns further — each dial in its parent's own column, both standing.
      setCreateLayoutWide(true);
      expect(dialAt('randomMA')).to.eq(ruleAt('randomMilestonesAwards') + 2);
      expect(dialAt('shuffleMap')).to.eq(ruleAt('randomBoardTiles') + 2);
      setCreateLayoutWide(false);

      toggleRule('randomMilestonesAwards');
      expect(dialAt('randomMA')).to.eq(-1);
      expect(dialAt('shuffleMap')).to.eq(ruleAt('randomBoardTiles') + 1);
      toggleRule('randomBoardTiles');
      expect(dialAt('shuffleMap')).to.eq(-1);
    });

    it('CAMPAIGN: ◄ ► clamp along 10 · 15 · 20 · 30 · 40 · 50, A cycles with wrap — per dial; the rules still freeze as on', () => {
      setSessionMode('campaign');
      createGameState.config.rules.randomMilestonesAwards = true;
      createGameState.config.rules.randomBoardTiles = true;
      const seen: Array<number> = [];
      for (let i = 0; i < 6; i++) {
        stepCampaignChance('randomMA', 1, false);
        seen.push(createGameState.config.campaignRandomMAChance);
      }
      expect(seen).to.deep.eq([30, 40, 50, 50, 50, 50]);
      stepCampaignChance('randomMA', 1, true);
      expect(createGameState.config.campaignRandomMAChance).to.eq(10);
      stepCampaignChance('randomMA', -1, false);
      expect(createGameState.config.campaignRandomMAChance).to.eq(10);
      stepCampaignChance('randomMA', -1, true);
      expect(createGameState.config.campaignRandomMAChance).to.eq(50);

      // The shuffle dial moves its OWN value only.
      expect(createGameState.config.campaignShuffleMapChance).to.eq(10);
      stepCampaignChance('shuffleMap', 1, false);
      expect(createGameState.config.campaignShuffleMapChance).to.eq(15);
      stepCampaignChance('shuffleMap', -1, true);
      stepCampaignChance('shuffleMap', -1, true);
      expect(createGameState.config.campaignShuffleMapChance).to.eq(50);
      expect(createGameState.config.campaignRandomMAChance).to.eq(50);

      // The chances never enter the game config — the frozen rules are still «on».
      const payload = buildCreateGamePayloadFromPremiumState(createGameState.config);
      expect(payload.randomMA).to.eq(RandomMAOptionType.ALL);
      expect(payload.shuffleMapOption).to.eq(true);
    });

    it('CAMPAIGN: the route length dials 3 · 4 · 5 · 6 (four by default) — ◄ ► clamp, A cycles; never the game config', () => {
      setSessionMode('campaign');
      expect(createGameState.config.campaignMissionCount).to.eq(4);
      const seen: Array<number> = [];
      for (let i = 0; i < 4; i++) {
        stepCampaignMissionCount(1, false);
        seen.push(createGameState.config.campaignMissionCount);
      }
      expect(seen).to.deep.eq([5, 6, 6, 6]);
      stepCampaignMissionCount(1, true);
      expect(createGameState.config.campaignMissionCount).to.eq(3);
      stepCampaignMissionCount(-1, false);
      expect(createGameState.config.campaignMissionCount).to.eq(3);
      stepCampaignMissionCount(-1, true);
      expect(createGameState.config.campaignMissionCount).to.eq(6);
      // The campaign's map deck stays ONE row (the route briefing IS the dial).
      expect(deckRowCount('map')).to.eq(1);
      expect(buildCreateGamePayloadFromPremiumState(createGameState.config)).to.not.have.property('campaignMissionCount');
    });

    it('CAMPAIGN: the reward mode heads the rules deck — titles by default, ◄ ► / A flip it, never in a single game, never in the game config', () => {
      setSessionMode('single');
      expect(rulesDeckRows().some((r) => r.kind === 'rewardMode'), 'a single game knows no reward mode').to.be.false;
      setSessionMode('campaign');
      const rows = rulesDeckRows();
      expect(rows[0]).to.deep.eq({kind: 'rewardMode', mode: 'titles'});
      expect(deckRowCount('rules')).to.eq(rows.length);
      stepCampaignRewardMode(1, false);
      expect(createGameState.config.campaignRewardMode).to.eq('tenders');
      stepCampaignRewardMode(1, false);
      expect(createGameState.config.campaignRewardMode, '◄ ► clamp').to.eq('tenders');
      stepCampaignRewardMode(1, true);
      expect(createGameState.config.campaignRewardMode, 'A cycles').to.eq('titles');
      stepCampaignRewardMode(-1, true);
      expect(createGameState.config.campaignRewardMode).to.eq('tenders');
      expect(rulesDeckRows()[0]).to.deep.eq({kind: 'rewardMode', mode: 'tenders'});
      expect(buildCreateGamePayloadFromPremiumState(createGameState.config)).to.not.have.property('campaignRewardMode');
      stepCampaignRewardMode(-1, false);
    });

    it('CAMPAIGN · «Тендеры»: the offer dial stands right under the mode — «all but the last» by default, «all but the last two» only with a third seat, the sentence in this table\'s numbers', () => {
      setSessionMode('campaign');
      expect(rulesDeckRows().some((r) => r.kind === 'tenderOffer'), 'a titles campaign has no offer dial').to.be.false;
      stepCampaignRewardMode(1, false);
      let rows = rulesDeckRows();
      expect(rows[0]).to.deep.eq({kind: 'rewardMode', mode: 'tenders'});
      const seats = campaignSeatCount();
      expect(rows[1]).to.deep.eq({kind: 'tenderOffer', offer: 'minusOne', seats});
      expect(deckRowCount('rules')).to.eq(rows.length);
      // Two seats: the ring is minusOne ↔ all — «all but the last two» is not offered.
      expect(seats).to.eq(2);
      stepCampaignTenderOffer(-1, false);
      expect(createGameState.config.campaignTenderOffer, 'no «minus two» on a two-seat table').to.eq('minusOne');
      stepCampaignTenderOffer(1, false);
      expect(createGameState.config.campaignTenderOffer).to.eq('all');
      stepCampaignTenderOffer(1, true);
      expect(createGameState.config.campaignTenderOffer, 'A cycles within the table\'s ring').to.eq('minusOne');
      // The sentence prints the table: two seats under the default deal TWO cards for ONE picker (D2).
      expect(campaignTenderOfferReading('minusOne', 2).params).to.deep.eq(['2', '1', '2']);
      expect(campaignTenderOfferReading('all', 2).params).to.deep.eq(['2', '2', '2']);
      // A third seat opens «all but the last two»: one card, one picker.
      seatBot();
      expect(campaignSeatCount()).to.eq(3);
      stepCampaignTenderOffer(-1, false);
      expect(createGameState.config.campaignTenderOffer).to.eq('minusTwo');
      rows = rulesDeckRows();
      expect(rows[1]).to.deep.eq({kind: 'tenderOffer', offer: 'minusTwo', seats: 3});
      expect(campaignTenderOfferReading('minusTwo', 3).params).to.deep.eq(['1', '1', '3']);
      // The bot leaves: the stored «minus two» reads as the default on the two-seat table (the row says so).
      unseatBot();
      expect(rulesDeckRows()[1]).to.deep.eq({kind: 'tenderOffer', offer: 'minusOne', seats: 2});
      // THE WIDE creator's grid (the TV): the offer stands UNDER the mode — one whole row of columns further, the mode's
      // own column — so ▼ from the mode lands on it (beside the mode, ▼ walked past it and ► turned the mode's dial).
      setCreateLayoutWide(true);
      try {
        const wide = rulesDeckRows();
        const at = wide.findIndex((r) => r.kind === 'tenderOffer');
        expect(at, 'one row of columns under the mode').to.eq(RULES_WIDE_GRID_COLS);
        expect(deckNavStep('rules', 0, 'down', wide.length, {wide: true}), '▼ from the mode lands on the offer').to.eq(at);
      } finally {
        setCreateLayoutWide(false);
      }
      expect(buildCreateGamePayloadFromPremiumState(createGameState.config)).to.not.have.property('campaignTenderOffer');
      stepCampaignRewardMode(-1, false);
    });

    it('counts the picks across all three target lists', () => {
      setSlotName(0, 'admin');
      toggleRule('testMode');
      expect(devCardsCount()).to.eq(0);
      const picks = createGameState.config.guaranteedCards;
      picks.corporations.push(CardName.ECOLINE);
      picks.preludes.push(CardName.DONATION);
      picks.projects.push(CardName.ALGAE, CardName.BUSHES);
      expect(devCardsCount()).to.eq(4);
      expect(rulesDeckRows()[rulesDeckRows().length - 1]).to.deep.eq({kind: 'devCards', count: 4});
    });

    it('selects a specific map and the random rotation', () => {
      selectMap(BoardName.HELLAS);
      expect(createGameState.config.mapMode).to.eq('specific');
      expect(createGameState.config.mapId).to.eq(BoardName.HELLAS);
      expect(mapRows().find((m) => m.selected)?.meta.id).to.eq(BoardName.HELLAS);
      selectMap('random-all');
      expect(createGameState.config.mapMode).to.eq('random-all');
    });

    it('flags MarsBot conflicts on the exact rows', () => {
      seatBot();
      // Promo is SUPPORTED with MarsBot (official FAQ p.11) — never flagged.
      // Every OFFERED expansion is now automa-compatible, so the flaggable
      // conflicts left in the console decks are the map and the rules.
      toggleExpansion('promo');
      const promoRow = expansionRows().find((r) => r.meta.id === 'promo');
      expect(promoRow?.conflictKey).to.eq(undefined);
      // Every map of the catalog plays with MarsBot since Hollandia (the last one, 2026-11-06) — none wears a conflict.
      for (const map of [BoardName.HELLAS, BoardName.ELYSIUM, BoardName.HOLLANDIA]) {
        selectMap(map);
        expect(mapRows().find((m) => m.selected)?.conflict, map).to.eq(false);
      }
      expect(mapRows().filter((m) => m.conflict), 'no map of the catalog is refused with the bot').to.deep.eq([]);
    });
  });

  describe('Prelude 2 — the ninth plate (the full inclusion, 2026-11-05)', () => {
    it('stands right after Prelude, ON by default (the owner, 2026-11-06), its chip naming Prelude', () => {
      const rows = expansionRows();
      const ids = rows.map((r) => r.meta.id);
      expect(ids.indexOf('prelude2')).to.eq(ids.indexOf('prelude') + 1);
      const row = rows.find((r) => r.meta.id === 'prelude2')!;
      expect(row.value).to.eq(true);
      expect(row.requires.map((r) => r.id)).to.deep.eq(['prelude']);
    });

    it('with Prelude off the launch is blocked by a NAMED reason; with Prelude on it is ready', () => {
      createGameState.config.selectedExpansions.prelude2 = true;
      createGameState.config.selectedExpansions.prelude = false;
      expect(launchIssues().map((i) => i.textKey)).to.include('Prelude 2 requires Prelude');
      expect(launchReady()).to.eq(false);
      toggleExpansion('prelude');
      expect(launchIssues().map((i) => i.textKey)).to.not.include('Prelude 2 requires Prelude');
    });

    it('with MarsBot seated, Prelude 2 is no conflict (the full inclusion — the bot plays the set)', () => {
      seatBot();
      createGameState.config.selectedExpansions.prelude = true;
      createGameState.config.selectedExpansions.prelude2 = true;
      expect(expansionRows().find((r) => r.meta.id === 'prelude2')?.conflictKey).to.eq(undefined);
      expect(launchIssues().filter((i) => i.target.deck === 'expansions')).to.deep.eq([]);
    });
  });

  describe('launch readiness + jump-to-issue', () => {
    it('is ready with a clean default party', () => {
      expect(launchIssues()).to.deep.eq([]);
      expect(launchReady()).to.eq(true);
    });

    it('reports an empty name as a crew issue targeting the row', () => {
      setSlotName(1, '');
      const issues = launchIssues();
      expect(issues).to.have.length(1);
      expect(issues[0].textKey).to.eq('Fill in every player name');
      expect(issues[0].target).to.deep.eq({deck: 'crew', row: 1});
      expect(launchReady()).to.eq(false);
    });

    it('reports duplicate names', () => {
      setSlotName(1, 'Player 1');
      expect(launchIssues().some((i) => i.textKey === 'Player names must be unique')).to.eq(true);
    });

    it('seating the bot with several humans KEEPS the roster (mode B) and caps it at 4', () => {
      expect(createGameState.config.players.length).to.be.gte(2);
      const before = createGameState.config.players.length;
      seatBot();
      expect(createGameState.config.gameMode).to.eq('multiplayer');
      expect(createGameState.config.seatMarsBot).to.eq(true);
      expect(createGameState.config.players).to.have.length(before);
      expect(crewRows().some((r) => r.kind === 'bot')).to.eq(true);
      // The bot takes the fifth seat: humans cap at 4.
      setPlayerCount(5);
      expect(createGameState.config.players).to.have.length(4);
      unseatBot();
      expect(createGameState.config.seatMarsBot).to.eq(false);
      expect(crewRows().some((r) => r.kind === 'bot')).to.eq(false);
    });

    it('maps automa conflicts to their decks', () => {
      seatBot();
      // Promo and the shuffled map are automa-supported now — the one RULES conflict left is a random set beside a
      // map the bot does not cover, which is also the MAP conflict.
      createGameState.config.rules.randomMilestonesAwards = true;
      selectMap('Nowhere Planitia' as BoardName); // A map MarsBot does not cover — no real one is left (2026-11-06).
      const issues = launchIssues();
      const decks = issues.map((i) => i.target.deck);
      expect(decks).to.include('rules');
      expect(decks).to.include('map');
    });

    it('the official Amazonis Planitia is a bot map (phase 2, 2026-11-07): the bot seated, no map issue', () => {
      seatBot();
      selectMap(BoardName.AMAZONIS_PLANITIA);
      expect(launchIssues().map((i) => i.target.deck)).to.not.include('map');
    });

    it('jump-to-issue lands the cursor on the first problem', () => {
      setSlotName(1, '');
      consoleCreateUi.deck = 'map';
      expect(jumpToFirstIssue()).to.eq(true);
      expect(consoleCreateUi.deck).to.eq('crew');
      expect(consoleCreateUi.cursor.crew).to.eq(1);
      expect(consoleCreateUi.shakeNonce).to.eq(1);
    });

    it('jump-to-issue is a no-op when ready', () => {
      expect(jumpToFirstIssue()).to.eq(false);
    });
  });

  describe('cursor hygiene', () => {
    it('clamps cursors after a mutation shrinks a deck', () => {
      addHuman();
      consoleCreateUi.cursor.crew = crewRows().length - 1;
      seatBot(); // roster shrinks to 1 human + bot + add
      clampCreateCursors();
      expect(consoleCreateUi.cursor.crew).to.be.lessThan(crewRows().length);
      for (const deck of CREATE_DECKS) {
        expect(consoleCreateUi.cursor[deck.id]).to.be.at.least(0);
      }
    });
  });
});
