import {expect} from 'chai';
import {
  buildRtQuickEntries,
  buildLtQuickEntries,
  buildStdProjectItems,
  QUICK_SLOT_GLYPH,
  SKIP_TURN_LAST_SEAT_REASON,
  SKIP_TURN_SOLO_REASON,
  skipTurnReasonOf,
} from '@/client/console/consoleQuickModel';
import {CardName} from '@/common/cards/CardName';
import {SELL_PATENTS_EXHAUSTED_REASON, SELL_PATENTS_ONCE_PER_GENERATION_NOTE, SKIP_TURN_FAST_MODE_REASON} from '@/common/game/fastMode';

/**
 * P27: the main-board command model view-models — the RT/LT quick-selector
 * entries (slot map + honest reasons) and the premium Standard-Projects rows
 * (Patent sale as a first-class basic action, M€ deficits named).
 * All pure — guarded here without a DOM.
 */
describe('consoleQuickModel (P27)', () => {
  describe('RT — action categories', () => {
    it('the card actions badge keeps its number and turns NEUTRAL when every counted action changes nothing', () => {
      const base = {cardsPlayable: 0, cardsTotal: 0, actionsAvailable: 2, tradesAvailable: 0, hydroAvailable: 0,
        hasColonies: false, hasParliament: false, votesAvailable: 0, hasHydro: false};
      const useful = buildRtQuickEntries(base).find((e) => e.id === 'cardActions');
      expect(useful?.badgeTone).to.eq(undefined);
      const futile = buildRtQuickEntries({...base, actionsFutile: true}).find((e) => e.id === 'cardActions');
      expect(futile?.badge).to.eq(2);
      expect(futile?.badgeTone).to.eq('neutral');
    });

    it('maps the spec slots: Cards center, Card actions up, Trading right, Parliament down, Hydro left', () => {
      const entries = buildRtQuickEntries({
        cardsPlayable: 3, cardsTotal: 5, actionsAvailable: 2, tradesAvailable: 2, hydroAvailable: 1,
        hasColonies: true, hasParliament: false, votesAvailable: 0, hasHydro: true,
      });
      const bySlot = new Map(entries.map((e) => [e.slot, e]));
      expect(bySlot.get('center')?.id).to.eq('cards');
      expect(bySlot.get('up')?.id).to.eq('cardActions');
      expect(bySlot.get('right')?.id).to.eq('trading');
      expect(bySlot.get('down')?.id).to.eq('parliament');
      expect(bySlot.get('left')?.id).to.eq('hydro');
      expect(bySlot.get('center')?.badge).to.eq(3);
      expect(bySlot.get('up')?.badge).to.eq(2);
    });

    /*
     * ONE MEANING FOR EVERY GREEN NUMBER (potential availability).
     *
     * «Карты» and «Действия карт» carried a count; «Гидросеть» and «Торговля»
     * carried none, so the same wheel spoke two languages — one half told the
     * player how much there was to do, the other half only that the category
     * existed. All four now read the same way, and the trade badge is the
     * number of TRADES still possible (min(colonies, free fleets)), never the
     * number of colonies on the board.
     */
    it('all four action categories carry a potential count', () => {
      const bySlot = new Map(buildRtQuickEntries({
        cardsPlayable: 4, cardsTotal: 7, actionsAvailable: 3, tradesAvailable: 2, hydroAvailable: 1,
        hasColonies: true, hasParliament: false, votesAvailable: 0, hasHydro: true,
      }).map((e) => [e.slot, e]));
      expect(bySlot.get('center')?.badge, 'cards').to.eq(4);
      expect(bySlot.get('up')?.badge, 'card actions').to.eq(3);
      expect(bySlot.get('right')?.badge, 'trading').to.eq(2);
      expect(bySlot.get('left')?.badge, 'hydronetwork').to.eq(1);
    });

    it('a category with nothing to do keeps its slot and shows no badge', () => {
      // The template renders a badge only for `badge > 0`, so a zero count
      // degrades to the plain tile — never a «0» chip screaming at the player.
      const bySlot = new Map(buildRtQuickEntries({
        cardsPlayable: 0, cardsTotal: 7, actionsAvailable: 0, tradesAvailable: 0, hydroAvailable: 0,
        hasColonies: true, hasParliament: false, votesAvailable: 0, hasHydro: true,
      }).map((e) => [e.slot, e]));
      expect(bySlot.get('right')?.badge).to.eq(0);
      expect(bySlot.get('left')?.badge).to.eq(0);
      // …and both categories are still REACHABLE (the player may inspect them).
      expect(bySlot.get('right')?.available).to.eq(true);
      expect(bySlot.get('left')?.available).to.eq(true);
    });

    it('keeps unavailable categories VISIBLE with honest reasons', () => {
      const entries = buildRtQuickEntries({
        cardsPlayable: 0, cardsTotal: 0, actionsAvailable: 0, tradesAvailable: 0, hydroAvailable: 0,
        hasColonies: false, hasParliament: false, votesAvailable: 0, hasHydro: false,
      });
      const bySlot = new Map(entries.map((e) => [e.slot, e]));
      expect(bySlot.get('right')?.available).to.eq(false);
      expect(bySlot.get('right')?.reason).to.eq('No colonies in this game');
      expect(bySlot.get('left')?.available).to.eq(false);
      // The Parliament is absent without Turmoil Redux — blocked WITH the reason.
      expect(bySlot.get('down')?.available).to.eq(false);
      expect(bySlot.get('down')?.reason).to.eq('Not in this game');
    });

    it('the Parliament opens with Turmoil Redux and carries the castable-vote badge', () => {
      const entries = buildRtQuickEntries({
        cardsPlayable: 0, cardsTotal: 0, actionsAvailable: 0, tradesAvailable: 0, hydroAvailable: 0,
        hasColonies: true, hasParliament: true, votesAvailable: 1, hasHydro: false,
      });
      const parliament = entries.find((e) => e.id === 'parliament');
      expect(parliament?.available).to.eq(true);
      expect(parliament?.badge).to.eq(1);
      expect(parliament?.label).to.eq('Parliament');
      expect(parliament?.badgeTone, 'the free lobby vote is an invitation (mint)').to.eq(undefined);
    });

    it('only a PAID vote left: the Parliament badge keeps its number and turns white (information, not a «go»)', () => {
      const entries = buildRtQuickEntries({
        cardsPlayable: 0, cardsTotal: 0, actionsAvailable: 0, tradesAvailable: 0, hydroAvailable: 0,
        hasColonies: true, hasParliament: true, votesAvailable: 1, votesPaidOnly: true, hasHydro: false,
      });
      const parliament = entries.find((e) => e.id === 'parliament');
      expect(parliament?.badge).to.eq(1);
      expect(parliament?.badgeTone).to.eq('neutral');
    });

    /*
     * THE POST-GAME KEEPS THE WHEEL, and that is the point: the collapsed
     * final scoring is a READ-ONLY free roam over the same screens, and the
     * two BOARD screens — «Торговля» and «Гидросеть» — are how the final
     * colony and track state is read at all. The two PERSONAL ones close with
     * the game: the hand no longer exists (dock and cards leave the shell at
     * the boundary, so the album would run a reveal over an empty pack) and
     * the Action Center has nothing left to perform. Blocked WITH A REASON,
     * never hidden — the same rule every other dead tile follows.
     */
    it('post-game: the personal categories are blocked with a reason, the screens stay open', () => {
      const bySlot = new Map(buildRtQuickEntries({
        cardsPlayable: 0, cardsTotal: 4, actionsAvailable: 0, tradesAvailable: 0, hydroAvailable: 0,
        hasColonies: true, hasParliament: false, votesAvailable: 0, hasHydro: true, postGame: true,
      }).map((e) => [e.slot, e]));
      expect(bySlot.get('center')?.available, 'cards').to.eq(false);
      expect(bySlot.get('center')?.reason, 'cards reason').to.eq('The game is over');
      expect(bySlot.get('up')?.available, 'card actions').to.eq(false);
      expect(bySlot.get('up')?.reason, 'card actions reason').to.eq('The game is over');
      expect(bySlot.get('right')?.available, 'trading').to.eq(true);
      expect(bySlot.get('left')?.available, 'hydronetwork').to.eq(true);
    });

    it('a LIVE game is untouched by the post-game flag being absent', () => {
      const bySlot = new Map(buildRtQuickEntries({
        cardsPlayable: 2, cardsTotal: 4, actionsAvailable: 1, tradesAvailable: 0, hydroAvailable: 0,
        hasColonies: true, hasParliament: false, votesAvailable: 0, hasHydro: true,
      }).map((e) => [e.slot, e]));
      expect(bySlot.get('center')?.available, 'cards').to.eq(true);
      expect(bySlot.get('center')?.reason, 'cards reason').to.eq('');
      expect(bySlot.get('up')?.available, 'card actions').to.eq(true);
    });

    it('every slot has a glyph mapping', () => {
      for (const e of buildRtQuickEntries({cardsPlayable: 0, cardsTotal: 0, actionsAvailable: 0, tradesAvailable: 0, hydroAvailable: 0, hasColonies: true, hasParliament: false, votesAvailable: 0, hasHydro: true})) {
        expect(QUICK_SLOT_GLYPH[e.slot]).to.not.eq(undefined);
      }
    });
  });

  describe('LT — basic actions', () => {
    const ctx = (over: Partial<Parameters<typeof buildLtQuickEntries>[0]> = {}) => ({
      myTurn: true,
      awaitingInput: true,
      stdAvailable: true,
      endTurnAvailable: false,
      passAvailable: true,
      convertPlantsAvailable: false,
      convertHeatAvailable: true,
      plantsNeeded: 8,
      heatNeeded: 8,
      ...over,
    });

    it('a heat conversion that changes nothing stays a live verb, quiet, with its reason in place of the price', () => {
      const heat = buildLtQuickEntries(ctx({convertHeatFutile: 'The temperature is at its maximum'})).find((e) => e.id === 'convertHeat');
      expect(heat?.available).to.eq(true);
      expect(heat?.futile).to.eq('The temperature is at its maximum');
      // Never on a heat conversion that cannot be taken — a refusal already says why.
      const off = buildLtQuickEntries(ctx({convertHeatAvailable: false, convertHeatFutile: 'The temperature is at its maximum'}))
        .find((e) => e.id === 'convertHeat');
      expect(off?.futile).to.eq(undefined);
    });

    it('maps the spec slots: Std projects center, Skip up, Pass down, Plants left, Heat right', () => {
      const bySlot = new Map(buildLtQuickEntries(ctx()).map((e) => [e.slot, e]));
      expect(bySlot.get('center')?.id).to.eq('standardProjects');
      expect(bySlot.get('up')?.id).to.eq('skipTurn');
      expect(bySlot.get('down')?.id).to.eq('pass');
      expect(bySlot.get('left')?.id).to.eq('convertPlants');
      expect(bySlot.get('right')?.id).to.eq('convertHeat');
    });

    /*
     * A MINIMIZED DECISION OUTRANKS EVERY PER-VERB REASON.
     *
     * Shipped bug: with the sponsor's play-from-hand set aside, this wheel read
     * «Сейчас недоступно» on Standard Projects and Pass, «Недостаточно
     * растений», «Недостаточно тепла», «Доступно после первого действия в этом
     * ходу». Each line was individually true and together they were a lie about
     * why the game would not move — the player was told five wrong things
     * instead of the one right one. Worse, `myTurn` was TRUE (the parked
     * prompt is itself a play-card offer), so the shared off-turn reason never
     * got a chance to speak.
     */
    it('a set-aside decision is the ONLY reason any basic action gives', () => {
      const entries = buildLtQuickEntries(ctx({
        blockedReason: 'Finish your current action first',
        // …including the ones the server genuinely still offers.
        stdAvailable: true,
        passAvailable: true,
        convertHeatAvailable: true,
      }));
      for (const e of entries) {
        expect(e.available, `'${e.id}' must not be startable`).to.eq(false);
        expect(e.reason, `'${e.id}' must name the real blocker`)
          .to.eq('Finish your current action first');
      }
    });

    /*
     * …EXCEPT THE PASS THAT ANSWERS THE PARKED QUESTION ITSELF. The corporation's first action is the seat's to take or
     * to pass over (the server's menu is «the first action | pass»); its plate offers only the action, so the pass
     * lives on the wheel. A player who opened the plate and minimized it found the pass withheld — the one legal
     * answer left was the one they had just declined to give (the autopilot's whole games, 2026-11-25 — game 780).
     */
    it('the pass that ANSWERS the parked question is not withheld by it — every verb around it still is', () => {
      const entries = buildLtQuickEntries(ctx({
        blockedReason: 'Finish your current action first',
        stdAvailable: true,
        passAvailable: true,
        passAnswersParked: true,
        convertHeatAvailable: true,
      }));
      const pass = entries.find((e) => e.id === 'pass');
      expect(pass?.available, 'the pass goes THROUGH the parked question').to.eq(true);
      expect(pass?.reason).to.eq('');
      for (const e of entries.filter((entry) => entry.id !== 'pass')) {
        expect(e.available, `'${e.id}' would go around the parked question`).to.eq(false);
        expect(e.reason, `'${e.id}' names the real blocker`).to.eq('Finish your current action first');
      }
    });

    it('…and only while the server really offers it: a marker with no pass in the menu opens nothing', () => {
      const pass = buildLtQuickEntries(ctx({blockedReason: 'Finish your current action first', passAvailable: false, passAnswersParked: true}))
        .find((e) => e.id === 'pass');
      expect(pass?.available).to.eq(false);
      expect(pass?.reason).to.eq('Finish your current action first');
    });

    it('…and says nothing extra once there is nothing set aside', () => {
      const entries = buildLtQuickEntries(ctx({blockedReason: ''}));
      const std = entries.find((e) => e.id === 'standardProjects');
      expect(std?.available, 'the server offers it, so it is offered').to.eq(true);
      const plants = entries.find((e) => e.id === 'convertPlants');
      expect(plants?.reason, 'and a real arithmetic blocker still speaks').to.eq('Not enough plants');
    });

    /*
     * A CARD-GRANTED BONUS ACTION withholds the two TURN-CONTROL verbs — and
     * ONLY those. Head Start's «immediately take 2 actions» is a live menu:
     * the player can build, buy and convert. What they cannot do is concede a
     * generation that has not started or end a turn slot the bonus does not
     * occupy, and the server therefore does not offer either verb.
     *
     * Without a reason of their own the two would fall back to «Сейчас
     * недоступно» / «Доступно после первого действия в этом ходу» over a menu
     * that is plainly live — arithmetic about a state the player is not in.
     */
    it('a bonus action blocks ONLY pass + skip turn, and names the rule', () => {
      const reason = 'Bonus actions must be spent — you cannot pass or end your turn during them';
      const entries = buildLtQuickEntries(ctx({
        turnControlReason: reason,
        // The server withholds both verbs on a bonus action.
        passAvailable: false,
        endTurnAvailable: false,
        stdAvailable: true,
        convertHeatAvailable: true,
      }));
      const byId = new Map(entries.map((e) => [e.id, e]));
      for (const id of ['pass', 'skipTurn']) {
        expect(byId.get(id)?.available, `'${id}' must be withheld`).to.eq(false);
        expect(byId.get(id)?.reason, `'${id}' must name the rule`).to.eq(reason);
        // TEMPORARY, not «never in this game» — the tile keeps its presence.
        expect(byId.get(id)?.soft, `'${id}' is a soft block`).to.eq(true);
      }
      expect(byId.get('standardProjects')?.available, 'the rest of the wheel is untouched').to.eq(true);
      expect(byId.get('convertHeat')?.available).to.eq(true);
    });

    /*
     * FAST MODE: «Пропустить ход» does not exist in this party. A STRUCTURAL
     * absence for the whole game — it outranks the first-action and bonus-action
     * reasons (both describe a turn the verb will never get) and the tile takes
     * the de-energized pose; only a parked decision speaks before it. Pass is
     * untouched — fast mode is «two actions or pass».
     */
    it('fast mode withholds Skip turn for the whole party, above the turn-control reasons, Pass untouched', () => {
      const byId = (over: Parameters<typeof ctx>[0]) => new Map(buildLtQuickEntries(ctx(over)).map((e) => [e.id, e]));
      const plain = byId({skipTurnReason: SKIP_TURN_FAST_MODE_REASON, endTurnAvailable: false, passAvailable: true});
      expect(plain.get('skipTurn')?.available).to.eq(false);
      expect(plain.get('skipTurn')?.reason).to.eq(SKIP_TURN_FAST_MODE_REASON);
      expect(plain.get('skipTurn')?.soft, 'never in this game — not a soft «не сейчас»').to.eq(undefined);
      expect(plain.get('pass')?.available, 'passing stays open').to.eq(true);
      // Above the bonus-action reason …
      const bonus = byId({skipTurnReason: SKIP_TURN_FAST_MODE_REASON, turnControlReason: 'Bonus actions must be spent', passAvailable: false});
      expect(bonus.get('skipTurn')?.reason).to.eq(SKIP_TURN_FAST_MODE_REASON);
      expect(bonus.get('pass')?.reason, 'the bonus reason still owns Pass').to.eq('Bonus actions must be spent');
      // … and below a parked decision.
      const parked = byId({skipTurnReason: SKIP_TURN_FAST_MODE_REASON, blockedReason: 'Finish your current action first'});
      expect(parked.get('skipTurn')?.reason).to.eq('Finish your current action first');
      // '' = no such rule: the ordinary gate speaks.
      expect(byId({skipTurnReason: ''}).get('skipTurn')?.reason).to.eq('Available after your first action this round');
    });

    it('a table where the turn cannot leave the seat says so: a solo game, everyone else passed', () => {
      const table = {fastMode: false, seats: ['red', 'blue', 'green'], passed: [], viewer: 'red'} as Parameters<typeof skipTurnReasonOf>[0];
      expect(skipTurnReasonOf(table), 'an open table — the ordinary gate speaks').to.eq('');
      expect(skipTurnReasonOf({...table, passed: ['blue']}), 'one seat still plays').to.eq('');
      expect(skipTurnReasonOf({...table, passed: ['blue', 'green']})).to.eq(SKIP_TURN_LAST_SEAT_REASON);
      expect(skipTurnReasonOf({...table, passed: ['blue', 'green', 'red']}), 'the seat itself has passed: its own words').to.eq('');
      expect(skipTurnReasonOf({...table, seats: ['red']})).to.eq(SKIP_TURN_SOLO_REASON);
      expect(skipTurnReasonOf({...table, fastMode: true, seats: ['red']}), 'the party\'s rule first').to.eq(SKIP_TURN_FAST_MODE_REASON);
    });

    it('a set-aside decision still outranks the bonus-action reason', () => {
      // Both are true; only one is the reason the game will not move.
      const entries = buildLtQuickEntries(ctx({
        blockedReason: 'Finish your current action first',
        turnControlReason: 'Bonus actions must be spent — you cannot pass or end your turn during them',
        passAvailable: false,
      }));
      for (const e of entries) {
        expect(e.reason, `'${e.id}'`).to.eq('Finish your current action first');
      }
    });

    it('every basic action carries a VISUAL (barIcon | iconClass) — no blank slot', () => {
      // Skip / Pass had none — blank squares in the wheel (visible on a TV).
      for (const e of buildLtQuickEntries(ctx())) {
        const hasVisual = e.barIcon !== undefined || e.iconClass !== undefined;
        expect(hasVisual, `slot '${e.id}' has no visual`).to.eq(true);
      }
    });

    it('skip turn is distinct from pass and explains its own availability', () => {
      const bySlot = new Map(buildLtQuickEntries(ctx()).map((e) => [e.slot, e]));
      expect(bySlot.get('up')?.available).to.eq(false);
      expect(bySlot.get('up')?.reason).to.eq('Available after your first action this round');
      expect(bySlot.get('down')?.available).to.eq(true);
    });

    it('genuine opponent turn: every blocked entry reads «not your turn»', () => {
      const entries = buildLtQuickEntries(ctx({
        myTurn: false, awaitingInput: false, stdAvailable: false, passAvailable: false, convertHeatAvailable: false,
      }));
      for (const e of entries.filter((x) => !x.available)) {
        expect(e.reason).to.eq('Not your turn to take any actions');
      }
    });

    it('mid a mandatory decision (menu withheld, server still awaits me): «finish your current action first»', () => {
      const entries = buildLtQuickEntries(ctx({
        myTurn: false, awaitingInput: true, stdAvailable: false, passAvailable: false, convertHeatAvailable: false,
      }));
      for (const e of entries.filter((x) => !x.available)) {
        expect(e.reason).to.eq('Finish your current action first');
      }
    });

    it('on-turn conversion blockers name the resource', () => {
      const bySlot = new Map(buildLtQuickEntries(ctx()).map((e) => [e.slot, e]));
      expect(bySlot.get('left')?.reason).to.eq('Not enough plants');
    });

    /* SOFT vs HARD blockers — presentation semantics, one source.
     * Every LT gate is an EXECUTION gate (turn order / parked decision /
     * arithmetic a turn changes) → `soft: true`: the tile keeps presence.
     * RT's structural absences («Not in this game», the reserved Voting
     * slot) stay hard — a de-energized plate is the honest pose there. */
    it('every LT blocker is SOFT; RT structural absences stay HARD', () => {
      for (const e of buildLtQuickEntries(ctx({
        blockedReason: 'Finish your current action first',
      }))) {
        expect(e.soft, `'${e.id}' is a temporary gate`).to.eq(true);
      }
      for (const e of buildLtQuickEntries(ctx({
        myTurn: false, awaitingInput: false, stdAvailable: false, passAvailable: false, convertHeatAvailable: false,
      })).filter((x) => !x.available)) {
        expect(e.soft, `'${e.id}' off-turn is a temporary gate`).to.eq(true);
      }
      const rt = buildRtQuickEntries({
        cardsPlayable: 0, cardsTotal: 0, actionsAvailable: 0, tradesAvailable: 0, hydroAvailable: 0,
        hasColonies: false, hasParliament: false, votesAvailable: 0, hasHydro: false,
      });
      for (const e of rt.filter((x) => !x.available)) {
        expect(e.soft, `'${e.id}' is a structural absence`).to.eq(undefined);
      }
    });
  });

  describe('Standard-Projects screen rows', () => {
    /* Same rule one surface over: the screen may be OPENED and read while a
     * decision is set aside, but no row on it may be started, and every row
     * says the same true thing instead of its own price arithmetic. */
    it('a set-aside decision blocks every row, patent sale included', () => {
      const items = buildStdProjectItems({
        cards: [{name: CardName.POWER_PLANT_STANDARD_PROJECT, calculatedCost: 11}],
        blockedReason: 'Finish your current action first',
        myTurn: true,
        awaitingInput: true,
        myMegacredits: 500,
        sellAvailable: true,
        cardsInHand: 4,
      });
      for (const item of items) {
        expect(item.available, `'${item.key}' must not be startable`).to.eq(false);
        expect(item.reason, `'${item.key}' must name the real blocker`)
          .to.eq('Finish your current action first');
      }
    });

    it('fast mode: the patent-sale row carries «раз за поколение», and the spent sale names itself before any turn arithmetic', () => {
      const base = {
        cards: [{name: CardName.POWER_PLANT_STANDARD_PROJECT, calculatedCost: 11}],
        myTurn: true, awaitingInput: true, myMegacredits: 20, cardsInHand: 4,
      };
      const live = buildStdProjectItems({...base, sellAvailable: true, sellOncePerGeneration: true, sellExhausted: false})[0];
      expect(live.key).to.eq('sell-patents');
      expect(live.available).to.eq(true);
      expect(live.note).to.eq(SELL_PATENTS_ONCE_PER_GENERATION_NOTE);
      // Spent: the server withholds the prompt (sellAvailable=false), yet the
      // row says the RULE, never «не ваш ход».
      const spent = buildStdProjectItems({...base, sellAvailable: false, sellOncePerGeneration: true, sellExhausted: true})[0];
      expect(spent.available).to.eq(false);
      expect(spent.reason).to.eq(SELL_PATENTS_EXHAUSTED_REASON);
      expect(spent.note, 'the note stands with the rule').to.eq(SELL_PATENTS_ONCE_PER_GENERATION_NOTE);
      // Without fast mode a sale already made this generation changes nothing.
      const ordinary = buildStdProjectItems({...base, sellAvailable: true, sellOncePerGeneration: false, sellExhausted: true})[0];
      expect(ordinary.available).to.eq(true);
      expect(ordinary.note).to.eq(undefined);
      // A parked decision still outranks the rule.
      const parked = buildStdProjectItems({...base, blockedReason: 'Finish your current action first', sellAvailable: false, sellOncePerGeneration: true, sellExhausted: true})[0];
      expect(parked.reason).to.eq('Finish your current action first');
    });

    it('leads with Patent sale, then the server cards (canonical order)', () => {
      const items = buildStdProjectItems({
        cards: [
          {name: CardName.POWER_PLANT_STANDARD_PROJECT, calculatedCost: 11},
          {name: CardName.ASTEROID_STANDARD_PROJECT, calculatedCost: 14, isDisabled: true},
        ],
        myTurn: true,
        awaitingInput: true,
        myMegacredits: 12,
        sellAvailable: true,
        cardsInHand: 4,
      });
      expect(items.map((i) => i.key)).to.deep.eq([
        'sell-patents',
        CardName.POWER_PLANT_STANDARD_PROJECT,
        CardName.ASTEROID_STANDARD_PROJECT,
      ]);
      const sell = items[0];
      expect(sell.available).to.eq(true);
      expect(sell.gain).to.eq('+1');
      expect(sell.title).to.eq('Patent sale');
    });

    it('a disabled project names the CONCRETE M€ deficit', () => {
      const items = buildStdProjectItems({
        cards: [{name: CardName.ASTEROID_STANDARD_PROJECT, calculatedCost: 14, isDisabled: true}],
        myTurn: true,
        awaitingInput: true,
        myMegacredits: 12,
        sellAvailable: false,
        cardsInHand: 0,
      });
      // items[0] is Patent sale now; the server project is items[1].
      expect(items[1].reason).to.eq('Need ${0} more M€');
      expect(items[1].reasonParams).to.deep.eq(['2']);
    });

    it('the SERVER reason wins over the client M€ guess', () => {
      const items = buildStdProjectItems({
        cards: [{
          name: CardName.BUILD_COLONY_STANDARD_PROJECT,
          calculatedCost: 17,
          isDisabled: true,
          // The real blocker: no open colony slot. The client's own guess would
          // have said "Need 5 more M€" and been wrong.
          actionReasons: [{type: 'target', message: 'Every colony tile is full', current: 5}],
        }],
        myTurn: true,
        awaitingInput: true,
        myMegacredits: 12,
        sellAvailable: false,
        cardsInHand: 0,
      });
      expect(items[1].reason).to.eq('Every colony tile is full');
      expect(items[1].reasonParams).to.eq(undefined);
    });

    it('carries the server reason PARAMS through', () => {
      const items = buildStdProjectItems({
        cards: [{
          name: CardName.BUILD_COLONY_STANDARD_PROJECT,
          calculatedCost: 17,
          isDisabled: true,
          actionReasons: [{
            type: 'target',
            message: 'No colony has a free slot for you: ${0} full, ${1} already yours',
            params: ['3', '2'],
          }],
        }],
        myTurn: true,
        awaitingInput: true,
        myMegacredits: 500,
        sellAvailable: false,
        cardsInHand: 0,
      });
      expect(items[1].reasonParams).to.deep.eq(['3', '2']);
    });

    it('passes the server preview/warnings through and derives the GENERIC discount', () => {
      const items = buildStdProjectItems({
        cards: [{
          // Venus-variant Air Scrapping: printed 15 (client manifest), the
          // server already folded the tag discount into calculatedCost — the
          // row derives `−3` from the one subtraction, no per-project case.
          name: CardName.AIR_SCRAPPING_STANDARD_PROJECT_VARIANT,
          calculatedCost: 12,
          warnings: ['maxvenus'],
          standardProjectPreview: {
            effects: [{direction: 'gain', icon: 'venus', amount: 2, current: 26, resulting: 28, unit: '%'}],
          },
        }],
        myTurn: true,
        awaitingInput: true,
        myMegacredits: 500,
        sellAvailable: false,
        cardsInHand: 0,
      });
      const row = items[1];
      expect(row.cost).to.eq(12);
      expect(row.discount).to.eq(3);
      expect(row.warnings).to.deep.eq(['maxvenus']);
      expect(row.preview?.effects[0].icon).to.eq('venus');
      // No saving → no capsule at all (never an empty/zero block).
      const plain = buildStdProjectItems({
        cards: [{name: CardName.ASTEROID_STANDARD_PROJECT, calculatedCost: 14}],
        myTurn: true, awaitingInput: true, myMegacredits: 500, sellAvailable: false, cardsInHand: 0,
      });
      expect(plain[1].discount).to.eq(undefined);
    });

    it('patent sale is blocked honestly (opponent turn vs mid-action vs empty hand)', () => {
      const noTurn = buildStdProjectItems({cards: [], myTurn: false, awaitingInput: false, myMegacredits: 0, sellAvailable: false, cardsInHand: 3});
      expect(noTurn[0].reason).to.eq('Not your turn to take any actions');
      const midAction = buildStdProjectItems({cards: [], myTurn: false, awaitingInput: true, myMegacredits: 0, sellAvailable: false, cardsInHand: 3});
      expect(midAction[0].reason).to.eq('Finish your current action first');
      const noCards = buildStdProjectItems({cards: [], myTurn: true, awaitingInput: true, myMegacredits: 0, sellAvailable: true, cardsInHand: 0});
      expect(noCards[0].reason).to.eq('No cards in hand');
    });
  });

  // (The right-rail Milestones/Awards HUD projection has its own model —
  // consoleMaHudModel — and its own spec: consoleMaHudModel.spec.ts.)
});
