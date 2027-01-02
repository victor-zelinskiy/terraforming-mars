import {expect} from 'chai';
import {CardName} from '../../src/common/cards/CardName';
import {
  GROUP_ALONE_MAX_ZOOM, GROUP_ZOOM, startGroupsAloneZoom,
  QUEUE_AIR, QUEUE_CARD_FOOT_REM, QUEUE_CARD_HEAD_REM, QUEUE_FX_EDGE_REM, QUEUE_FX_GAP_REM, QUEUE_GAP_REM, QUEUE_HARD_MIN_ZOOM, QUEUE_LINE_SLACK, QUEUE_MAX_ZOOM, QUEUE_MIN_ZOOM, QUEUE_SECOND_LINE_WORTH,
  SHELF_MIN_ZOOM, SHELF_STRIPS_KEPT, SHELF_ZOOM, shelfDesignZoom, shelfStackHeight, shelfStripsShown, STAGE_SEAT_MIN_ZOOM, STAGE_SEAT_ZOOM, stageSeatZoom, startQueueFloorHeight, startQueueFxLane,
  largerQueuePlan, startQueueLayout, startQueuePlan, startQueueRowChoices, startQueueReading, startShelfLayout,
} from '../../src/client/console/startQueueLayout';
import {seedInside} from '../../src/client/console/consoleForecastFocusMotion';
import {preludeRisk} from '../../src/client/console/startPreludeRisk';

/**
 * TRP0 · DE — «РАЗВЁРТЫВАНИЕ ПРОЛОГОВ — ОДНИМ ВЗГЛЯДОМ»: the queue card's size solved from the box (the album's law —
 * a row capacity, never the cards of the moment) and the one reading line under every card (a verdict, never a fact of
 * the face).
 */
describe('startQueueLayout — the queue card sized from the box', () => {
  // The tv4k queue: ~3300 × 1075 px at 40 px per rem, uiScale 2.
  const TV = {width: 3300, height: 1075, othersWidth: 0, others: 0};

  it('fills the column on a TV: the card takes over half of the queue\'s height', () => {
    const plan = startQueueLayout(TV, 2, 40, 2);
    expect(plan.rows).eq(1);
    expect(plan.cardH / TV.height).to.be.above(0.55);
    // …and the room under it (the pill, the reading line) is never eaten.
    expect(plan.cardH + 4.2 * 40).to.be.at.most(TV.height);
  });

  it('one to four cards share ONE geometry — a card that leaves never makes the rest grow', () => {
    const sizes = [1, 2, 3, 4].map((n) => startQueueLayout(TV, n, 40, 2).zoom);
    expect(new Set(sizes).size).eq(1);
  });

  it('five and more take a second row, smaller', () => {
    const one = startQueueLayout(TV, 4, 40, 2);
    const two = startQueueLayout(TV, 5, 40, 2);
    expect(two.rows).eq(2);
    expect(two.zoom).to.be.below(one.zoom);
  });

  it('…WHERE TWO ROWS HOLD THEM LARGER: on the couch six stand in ONE line, twice the size two rows gave them — on a square box the two rows win', () => {
    // As measured (the finale of a tenders' campaign, 2026-12-26): a queue of 1645 × 567, two corporations to merge and three preludes beside the first.
    const couch = {width: 1645, height: 567, others: 0, othersComfortable: 0, othersTight: 0};
    const plans = (box: typeof couch, n: number) => startQueueRowChoices(n).map((rows) => startQueuePlan(box, n, 20, 1, rows));
    const six = largerQueuePlan(plans(couch, 6));
    expect(six.rows).eq(1);
    expect(six.zoom, 'two rows of three left every card at the hard minimum or near it').to.be.above(plans(couch, 6)[1].zoom * 2);
    expect(6 * six.cardW + 5 * QUEUE_GAP_REM * 20, 'the six stand in the line, with the focused card\'s hair of room').to.be.below(couch.width);
    const square = {...couch, width: 900, height: 1100};
    expect(largerQueuePlan(plans(square, 6)).rows).eq(2);
    expect(startQueueRowChoices(4), 'up to the capacity nothing is asked').to.deep.eq([1]);
  });

  it('the row\'s other blocks (the bought projects) take their measured width first', () => {
    const narrow = {width: 1600, height: 1075, othersWidth: 0, others: 0};
    const alone = startQueueLayout(narrow, 3, 40, 2);
    const withBuy = startQueueLayout({...narrow, othersWidth: 700, others: 1}, 3, 40, 2);
    expect(withBuy.zoom).to.be.below(alone.zoom);
  });

  it('clamped: never past the natural frame × uiScale; a NARROW column keeps the old notch; a box too LOW goes under it, down to the hard floor', () => {
    expect(startQueueLayout({width: 20000, height: 20000, othersWidth: 0, others: 0}, 1, 20, 1).zoom).eq(QUEUE_MAX_ZOOM);
    expect(startQueueLayout({width: 200, height: 2000, othersWidth: 0, others: 0}, 1, 20, 1).zoom, 'narrow, tall').eq(QUEUE_MIN_ZOOM);
    expect(startQueueLayout({width: 200, height: 120, othersWidth: 0, others: 0}, 1, 20, 1).zoom, 'far too low').eq(QUEUE_HARD_MIN_ZOOM);
    expect(startQueueLayout({width: 20000, height: 20000, othersWidth: 0, others: 0}, 1, 40, 2).zoom).eq(QUEUE_MAX_ZOOM * 2);
  });

  it('THE FLOOR IS HELD WHILE IT FITS, never instead of fitting: in a box too low for the floor card, the card and its reserves take exactly the box', () => {
    // The Deck's queue as it was measured (294 px at 16 px per rem): the floor card (239 px) with its pill and its line
    // (5 rem = 80 px) needs 319 — the line lay 19 px over the shelf.
    const low = startQueueLayout({width: 1075, height: 294, othersWidth: 0, others: 0}, 3, 16, 1);
    expect(low.zoom).to.be.below(QUEUE_MIN_ZOOM);
    expect(low.cardH + (QUEUE_CARD_FOOT_REM + QUEUE_CARD_HEAD_REM) * 16, 'the card, its pill and its line').to.be.at.most(294 + 0.001);
    // A box that holds the floor card keeps every number it had (the rule this change is judged by on 1080 and 4K).
    for (const [box, rem, s] of [[{width: 1645, height: 567, othersWidth: 0, others: 0}, 20, 1], [{width: 3240, height: 1066, othersWidth: 0, others: 0}, 40, 2]] as const) {
      const before = Math.max(QUEUE_MIN_ZOOM * s, Math.min(QUEUE_MAX_ZOOM * s, (box.width - 3 * QUEUE_GAP_REM * rem) / (4 * 320), ((box.height - 5 * rem) * QUEUE_AIR) / 460));
      expect(startQueueLayout(box, 3, rem, s).zoom).to.be.closeTo(before, 1e-12);
    }
  });

  it('…AND IT YIELDS TO THE WIDTH TOO, by the cards of the moment: cards at the floor that would WRAP stand smaller in ONE line — a line that holds them keeps the floor', () => {
    // The Deck, a campaign's second mission with a merger, as it was measured (#373): a row of 1075 px, «Куплено карт»
    // and «Наследие» 668 px of it, three cards. At the floor they fell into a second row nobody had solved for.
    const deck = {width: 1075, height: 347, othersWidth: 668, others: 2};
    const gap = QUEUE_GAP_REM * 20;
    const line = (zoom: number, n: number): number => n * 320 * zoom + deck.othersWidth + (n - 1 + deck.others) * gap;
    expect(line(QUEUE_MIN_ZOOM, 3), 'the premise: at the floor the three do not stand in one line').to.be.above(deck.width);
    const three = startQueueLayout(deck, 3, 20, 1);
    expect(three.rows).eq(1);
    expect(three.zoom).to.be.below(QUEUE_MIN_ZOOM).and.to.be.at.least(QUEUE_HARD_MIN_ZOOM);
    expect(line(three.zoom, 3), 'the three stand in one line').to.be.at.most(deck.width);
    // …with a hair of room for the focused card's step up.
    expect(deck.width - line(three.zoom, 3)).to.be.at.least(3 * 320 * three.zoom * (1 - QUEUE_LINE_SLACK) - 0.001);
    // Two cards stand in that line at the floor: the floor is kept.
    expect(line(QUEUE_MIN_ZOOM, 2)).to.be.at.most(deck.width);
    expect(startQueueLayout(deck, 2, 20, 1).zoom).eq(QUEUE_MIN_ZOOM);
    // A line that cannot hold its cards even at the hard minimum stops there (it wraps; its blocks follow the card's size — the sheet's).
    expect(startQueueLayout({...deck, width: 900}, 4, 20, 1).zoom).eq(QUEUE_HARD_MIN_ZOOM);
    // THE ROW IS «TIGHT» ONLY AT THE HARD MINIMUM — the solver's word for the sheet (the groups stand smaller with
    // it); a card that merely yielded to its line is not: the plates' width is what the solver measured, and a size
    // that followed its answer would be a loop.
    expect([three.tight, startQueueLayout(deck, 2, 20, 1).tight, startQueueLayout({...deck, width: 900}, 4, 20, 1).tight]).to.deep.equal([false, false, true]);
    // Five cards on the same Deck: two rows, the height binds, the card is at its minimum — tight.
    const five = startQueueLayout(deck, 5, 20, 1);
    expect([five.rows, five.zoom, five.tight]).to.deep.equal([2, QUEUE_HARD_MIN_ZOOM, true]);
    // The couch is untouched: its width binds ABOVE the floor, by the row's capacity.
    const couch = {width: 3240, height: 1066, othersWidth: 700, others: 1};
    const before = Math.max(QUEUE_MIN_ZOOM * 2, Math.min(QUEUE_MAX_ZOOM * 2, (couch.width - 700 - 4 * QUEUE_GAP_REM * 40) / (4 * 320), ((couch.height - 5 * 40) * QUEUE_AIR) / 460));
    expect(startQueueLayout(couch, 3, 40, 2).zoom).to.be.closeTo(before, 1e-12);
  });

  it('THE ROW IS DECIDED ON ITS COMFORTABLE GEOMETRY AND FITTED ON THE ONE IT DECIDED — one answer from either state (the twelve-project row flickered)', () => {
    // As measured on 1920 × 1080 (the probe of 2026-12-08): a queue of 1645 px, three cards, ONE group — «Куплено карт · 12»,
    // 1437 px comfortable and 991 px while the queue is tight.
    const box = {width: 1645, height: 567, others: 1};
    // The old question — asked of the width the group HAS — answers itself away: each answer makes the other true.
    expect(startQueueLayout({...box, othersWidth: 1437}, 3, 20, 1).tight, 'asked of the comfortable group: tight').to.equal(true);
    expect(startQueueLayout({...box, othersWidth: 991}, 3, 20, 1).tight, 'asked of the group it made smaller: not tight — the loop').to.equal(false);
    // The plan: decided on the comfortable row, fitted on the tight one. The same inputs whatever stands on the screen.
    const plan = startQueuePlan({...box, othersComfortable: 1437, othersTight: 991}, 3, 20, 1);
    expect(plan.tight, 'the row is tight').to.equal(true);
    expect(plan.zoom, 'its card takes the room the smaller group gave — the floor').to.be.closeTo(QUEUE_MIN_ZOOM, 1e-9);
    expect(3 * plan.cardW + 991 + 3 * QUEUE_GAP_REM * 20, 'three cards, the tight group and their gaps stand in ONE line').to.be.at.most(1645);
    // A tight row whose groups leave little even when tight keeps what its line holds, never under the hard floor.
    const narrow = startQueuePlan({...box, othersComfortable: 1437, othersTight: 1300}, 3, 20, 1);
    expect(narrow.tight).to.equal(true);
    expect(narrow.zoom).to.be.closeTo(QUEUE_HARD_MIN_ZOOM, 1e-9);
  });

  it('A SECOND LINE IS PAID FOR: a hair of size does not break the row, a fifth does', () => {
    // As it stood at 4K (a campaign's second mission at its first press, 2026-12-29): six cards beside two groups of 748 px. In two lines the shelf
    // yields and the queue is higher — the cards 3.03 % larger, and one prelude alone under the row.
    const groups = {width: 3240, others: 2, othersComfortable: 1496, othersTight: 700};
    const one = startQueuePlan({...groups, height: 1054}, 6, 40, 2, 1);
    const two = startQueuePlan({...groups, height: 1162}, 6, 40, 2, 2);
    expect(two.zoom / one.zoom, 'the premise: two lines are larger, by a hair over the old bar').to.be.within(1.03, 1.04);
    expect(largerQueuePlan([one, two]).rows).to.equal(1);
    // CONTROL: where the second line is worth it, it is opened.
    expect(largerQueuePlan([{...one, zoom: 0.7}, {...two, zoom: 0.7 * QUEUE_SECOND_LINE_WORTH * 1.01}]).rows).to.equal(2);
  });

  it('ONE LINE, AND IT HOLDS WHAT STANDS IN IT: the plan says so, and only then may the sheet refuse to break the row', () => {
    // As it stood on the couch (a campaign's second mission at its merger, the census of 2026-12-29): a queue of 3240 × 1054, «Карты к оплате» and
    // «Наследие» 748 px each. Four cards solved to the last pixel of the line, and the fourth fell over «РАЗЫГРАНО».
    const couch = {width: 3240, height: 1054, others: 2, othersComfortable: 1496, othersTight: 700};
    const solved = (n: number) => largerQueuePlan(startQueueRowChoices(n).map((rows) => startQueuePlan(couch, n, 40, 2, rows)));
    for (const n of [2, 4, 5, 6]) {
      const plan = solved(n);
      expect([plan.rows, plan.line], `${n} cards beside the two groups`).to.deep.equal([1, true]);
      expect(n * plan.cardW + 1496 + (n + 1) * QUEUE_GAP_REM * 40, `${n} cards, the groups and their gaps`).to.be.at.most(couch.width + 1e-6);
    }
    // CONTROL: a row of two lines is no line, and neither is one that its cards overrun even at the hard minimum — those wrap.
    expect(startQueueLayout({width: 900, height: 1100, others: 0, othersWidth: 0}, 6, 20, 1, 2).line).to.equal(false);
    expect(startQueueLayout({width: 900, height: 347, othersWidth: 668, others: 2}, 4, 20, 1).line).to.equal(false);
  });

  it('a row that is not tight with its groups comfortable is solved as it always was — the tight width is never read', () => {
    const box = {width: 1645, height: 567, others: 1};
    const plain = startQueueLayout({...box, othersWidth: 700}, 3, 20, 1);
    expect(plain.tight).to.equal(false);
    expect(startQueuePlan({...box, othersComfortable: 700, othersTight: 1}, 3, 20, 1)).to.deep.equal(plain);
    // …and a row with no groups at all.
    expect(startQueuePlan({width: 1645, height: 567, others: 0, othersComfortable: 0, othersTight: 0}, 3, 20, 1))
      .to.deep.equal(startQueueLayout({width: 1645, height: 567, others: 0, othersWidth: 0}, 3, 20, 1));
  });
});

describe('startShelfLayout — the height of the deployment is shared by ONE rule: the shelf yields first', () => {
  const NATURAL = {cardNaturalH: 460, stripNaturalH: 75};
  /** The deployments as they were measured (2026-12-03): the queue's box + the gap + the shelf, per screen. */
  const FHD = {deployHeight: 567 + 14 + 240, gap: 14, chrome: 240 - 193, ...NATURAL};
  const TV = {deployHeight: 1066 + 28 + 480, gap: 28, chrome: 480 - 386, ...NATURAL};
  const DECK = {deployHeight: 294 + 11.2 + 238, gap: 11.2, chrome: 238 - 193, ...NATURAL};
  const HD = {deployHeight: 468, gap: 11.2, chrome: 238 - 193, ...NATURAL};

  it('the screens it was drawn for keep the shelf of the design: its STACK to the pixel — a card and a strip of room inside it', () => {
    for (const [box, rem, s, stack] of [[FHD, 20, 1, 193], [TV, 40, 2, 386]] as const) {
      const shelf = startShelfLayout(box, 1, rem, s);
      expect(shelf).to.deep.equal({zoom: shelfDesignZoom(s, 460, 75), tight: false});
      // The stack the shelf was drawn with (a card at 0.42 × uiScale, rounded): the same pixels — now a card AND the
      // room a depth strip takes, so a family's second card grows INSIDE it.
      expect(Math.round(460 * SHELF_ZOOM * s)).eq(stack);
      expect(shelfStackHeight(shelf.zoom, 460, 75), 'the stack, as the shelf rounds it').eq(stack);
      expect(Math.round(460 * shelf.zoom), 'the card leaves the strip its room').to.be.below(stack);
    }
  });

  it('THE QUEUE IS SOLVED FROM WHAT THE SHELF LEAVES — the same height whether or not a strip stands: the card under the thumb never changes at a press', () => {
    // 1080 and 4K as measured: the queue's box was 567 / 1066 px with no strip on the shelf — and 31 / 63 px less in
    // the frame the shelf armed a second Prelude's place (the card was re-solved 13 % smaller in that frame).
    for (const [box, rem, s, queueBox] of [[FHD, 20, 1, 567], [TV, 40, 2, 1066]] as const) {
      const shelf = startShelfLayout(box, 1, rem, s);
      const height = box.deployHeight - box.gap - box.chrome - shelfStackHeight(shelf.zoom, 460, 75);
      expect(height, 'what the shelf leaves the queue').eq(queueBox);
    }
  });

  /** What the two parts take of a low deployment once both are solved (the scene's own arithmetic). */
  const shared = (box: typeof DECK, rem: number) => {
    const shelf = startShelfLayout(box, 1, rem, 1);
    const shelfH = box.chrome + (box.cardNaturalH + SHELF_STRIPS_KEPT * box.stripNaturalH) * shelf.zoom;
    const queueH = box.deployHeight - box.gap - shelfH;
    const queue = startQueueLayout({width: 1075, height: queueH, othersWidth: 0, others: 0}, 3, rem, 1);
    return {shelf, shelfH, queueH, queue, need: queue.cardH + (QUEUE_CARD_FOOT_REM + QUEUE_CARD_HEAD_REM) * rem};
  };

  it('the Deck (1280 × 800): the shelf yields, the queue card keeps its floor size, and both stand inside the deployment', () => {
    const d = shared(DECK, 16);
    expect(d.shelf.tight).eq(true);
    expect(d.shelf.zoom).to.be.below(SHELF_ZOOM).and.at.least(SHELF_MIN_ZOOM);
    expect(d.queue.cardH, 'the queue card (239 px before)').to.be.closeTo(460 * QUEUE_MIN_ZOOM, 1);
    expect(d.need, 'the card, its pill and its line end above the shelf').to.be.at.most(d.queueH + 0.001);
    expect(d.queueH + DECK.gap + d.shelfH).to.be.at.most(DECK.deployHeight + 0.001);
  });

  it('720p (1280 × 720): the shelf stands at its own floor, the queue card goes under its notch — and nothing lies over anything', () => {
    const d = shared(HD, 16);
    expect(d.shelf).to.deep.equal({zoom: SHELF_MIN_ZOOM, tight: true});
    expect(d.queue.zoom).to.be.below(QUEUE_MIN_ZOOM).and.above(QUEUE_HARD_MIN_ZOOM);
    expect(d.need).to.be.at.most(d.queueH + 0.001);
    expect(d.queueH + HD.gap + d.shelfH).to.be.at.most(HD.deployHeight + 0.001);
  });

  it('A CARD THE START WILL STILL CALL KEEPS ITS STRIP under any pile — the newer ones with nothing left to do give way; they lie in their order', () => {
    const pile = ['oldest', 'second', 'third'];
    expect(shelfStripsShown(pile, 2, []), 'nobody is called: the newest two, as ever').to.deep.eq(['second', 'third']);
    expect(shelfStripsShown(pile, 2, ['oldest'])).to.deep.eq(['oldest', 'third']);
    expect(shelfStripsShown(pile, 2, ['third'])).to.deep.eq(['second', 'third']);
    expect(shelfStripsShown(pile, 1, ['second', 'oldest']), 'the most pressing first').to.deep.eq(['second']);
    expect(shelfStripsShown(pile, 2, ['elsewhere', 'oldest', 'oldest']), 'a card of another family changes nothing').to.deep.eq(['oldest', 'third']);
    expect(shelfStripsShown(['only'], 2, [])).to.deep.eq(['only']);
    expect(shelfStripsShown([], 2, ['oldest'])).to.deep.eq([]);
  });
  it('the height the queue needs at its floor is the floor card with its reserves, per row', () => {
    expect(startQueueFloorHeight(1, 16, 1)).to.be.closeTo(460 * QUEUE_MIN_ZOOM + 5 * 16, 1e-9);
    expect(startQueueFloorHeight(2, 16, 1)).to.be.closeTo(2 * (460 * QUEUE_MIN_ZOOM + 5 * 16) + QUEUE_GAP_REM * 16, 1e-9);
  });
});

describe('startQueueReading — the line under every queue card', () => {
  const name = (n: CardName) => `«${n}»`;

  it('a playable card reads «Можно разыграть»; a candidate and a card not yet pressable read nothing', () => {
    expect(startQueueReading({kind: 'prelude', playable: true, risk: undefined}, name)).deep.include({verdict: 'playable', text: 'Playable now', tone: 'ok'});
    expect(startQueueReading({kind: 'corp', playable: true, risk: undefined}, name).verdict).eq('playable');
    expect(startQueueReading({kind: 'candidate', playable: true, risk: undefined}, name)).deep.include({verdict: 'none', text: undefined});
    expect(startQueueReading({kind: 'prelude', playable: false, risk: undefined}, name)).deep.include({verdict: 'none', text: undefined});
  });

  it('a prelude waiting on ONE other names it; on several, names what it lacks', () => {
    const one = preludeRisk({state: 'deferred', certainty: 'guaranteed', enablers: [CardName.MOHOLE]} as never, (n) => n);
    expect(startQueueReading({kind: 'prelude', playable: true, risk: one}, name)).deep.eq({verdict: 'waiting', text: 'First: ${0}', params: ['«Mohole»'], tone: 'wait'});
    const two = preludeRisk({state: 'deferred', certainty: 'possible', enablers: [CardName.MOHOLE, CardName.LOAN]} as never, (n) => n);
    expect(startQueueReading({kind: 'prelude', playable: true, risk: two}, name)).deep.include({verdict: 'waiting', text: two?.title, tone: 'wait'});
  });

  it('a prelude that will lose its effect names what nothing can meet — the badge on the card names the loss', () => {
    const final = preludeRisk({state: 'noEffect', need: 'playableCard'} as never, (n) => n);
    const reading = startQueueReading({kind: 'prelude', playable: true, risk: final}, name);
    expect(reading).deep.include({verdict: 'lost', tone: 'loss', text: final?.title});
    expect(reading.text).not.eq(final?.badge);
  });
});

/**
 * P79 · DI — «СРАБОТАЕТ» ON THE PRELUDES' DEPLOYMENT: the layer opens in the QUEUE's space beside the hero (the focused
 * card stands; the panel takes the wider side), and its unfold is seeded on the panel's edge right over the rail's row.
 */
describe('startQueueFxLane — the «Эффекты» lane beside the hero (P79 · DI)', () => {
  const REM = 40;
  const zone = {left: 500, top: 300, width: 3200, height: 1500};

  it("a centred hero: the panel opens on its right, the hero's box never covered", () => {
    const hero = {left: 1800, top: 400, width: 600, height: 900};
    const lane = startQueueFxLane(zone, hero, REM)!;
    expect(lane.side).eq('right');
    expect(lane.left).eq(hero.left + hero.width - zone.left + QUEUE_FX_GAP_REM * REM);
    expect(lane.right).eq(QUEUE_FX_EDGE_REM * REM);
    expect(zone.left + lane.left, 'the panel starts past the hero').greaterThan(hero.left + hero.width);
  });

  it('CONTROL: a hero centred to within a pixel is a TIE — the door\'s side (right), never the noise of its box (the Deck, as measured)', () => {
    // A queue of ONE card on the Deck (1280 × 800): the zone and the hero as the page measured them. The two rooms are
    // 449.65247 and 449.65253 px — the comparison alone sent the panel LEFT, away from the «Сработает» row it grows
    // out of; a card 0.7 px wider (the same scene before the deployment's fit changed) had sent it right.
    const deck = {left: 185, top: 119.5, width: 1075, height: 338.5};
    const after = {left: 634.6525268554688, top: 155.3, width: 175.69500732421875, height: 252.6};
    const before = {left: 634.30517578125, top: 130.5, width: 176.3740234375, height: 253.5};
    expect(deck.left + deck.width - (after.left + after.width), 'the measured rooms: the right one is the SMALLER by noise')
      .lessThan(after.left - deck.left);
    expect(startQueueFxLane(deck, after, 20)!.side, 'the card as it stands now').eq('right');
    expect(startQueueFxLane(deck, before, 20)!.side, 'the card as it stood before').eq('right');
    // …and a hero that really stands off centre still gives the wider room: two pixels are not a tie.
    expect(startQueueFxLane(deck, {...after, left: after.left + 2}, 20)!.side, 'two pixels to the right').eq('left');
    expect(startQueueFxLane(deck, {...after, left: after.left - 2}, 20)!.side, 'two pixels to the left').eq('right');
  });

  it("a hero at the row's right end: the panel takes the LEFT side (the wider room)", () => {
    const hero = {left: 3000, top: 400, width: 600, height: 900};
    const lane = startQueueFxLane(zone, hero, REM)!;
    expect(lane.side).eq('left');
    expect(lane.left).eq(QUEUE_FX_EDGE_REM * REM);
    expect(zone.left + zone.width - lane.right, 'the panel ends before the hero').lessThan(hero.left);
  });

  it('narrow when the lane cannot hold the dossier beside the list (< 50 rem); wide otherwise', () => {
    expect(startQueueFxLane(zone, {left: 1800, top: 0, width: 600, height: 900}, REM)!.narrow, '≈ 31 rem').is.true;
    expect(startQueueFxLane(zone, {left: 560, top: 0, width: 400, height: 900}, REM)!.narrow, '≈ 74 rem').is.false;
  });

  it("a zoomed zone: the insets are in the zone's own px", () => {
    const hero = {left: 1800, top: 400, width: 600, height: 900};
    const plain = startQueueFxLane(zone, hero, REM)!;
    const zoomed = startQueueFxLane(zone, hero, REM, 0.5)!;
    expect(zoomed.left).eq(Math.round((hero.left + hero.width - zone.left) * 0.5 + QUEUE_FX_GAP_REM * REM));
    expect(zoomed.left).lessThan(plain.left);
  });

  it('a zone with no width has no lane', () => {
    expect(startQueueFxLane({...zone, width: 0}, {left: 0, top: 0, width: 10, height: 10}, REM)).is.undefined;
  });
});

describe('seedInside — the unfold grows OUT of a row standing outside the panel (P79 · DI)', () => {
  const panel = {left: 1000, top: 200, width: 1200, height: 1400};

  it("a row on the rail BELOW the panel: its own size, on the panel's foot, at its own x", () => {
    const row = {left: 1800, top: 1640, width: 300, height: 60};
    expect(seedInside(row, panel)).deep.eq({left: 1800, top: 1540, width: 300, height: 60});
  });

  it("a row reaching past the panel's side: slid inside, never wider than the panel", () => {
    expect(seedInside({left: 2100, top: 1700, width: 400, height: 60}, panel)).deep.eq({left: 1800, top: 1540, width: 400, height: 60});
    expect(seedInside({left: 0, top: 1700, width: 5000, height: 60}, panel).width).eq(1200);
  });

  it('a row that meets the panel (every composer\'s): untouched', () => {
    const row = {left: 1100, top: 900, width: 300, height: 60};
    expect(seedInside(row, panel)).eq(row);
  });
});

describe('stageSeatZoom — the hero seat of a stage panel is fitted to its zone (#286)', () => {
  const CARD_H = 460;

  it('the design\'s size wherever the zone holds it — the couch at 1080p and at 4K keep their seat to the pixel', () => {
    // 1080p: a zone of 533 px (the deployment less the whole shelf), the caption and the column's air 44 px.
    expect(stageSeatZoom(533, 44, CARD_H, 1)).to.equal(STAGE_SEAT_ZOOM);
    // 4K: everything doubles.
    expect(stageSeatZoom(1066, 88, CARD_H, 2)).to.equal(STAGE_SEAT_ZOOM * 2);
  });

  it('THE CURE: a zone lower than the design\'s card holds a card that fits it — the handheld\'s 323 px', () => {
    const zoom = stageSeatZoom(323, 44, CARD_H, 1);
    expect(zoom).to.be.lessThan(STAGE_SEAT_ZOOM);
    expect(zoom * CARD_H + 44, 'the card and its column stand inside the zone').to.be.at.most(323 + 1e-9);
    expect(zoom * CARD_H + 44, '…and take all of it').to.be.closeTo(323, 1e-9);
  });

  it('never under the context size (an embedded step\'s seat): a zone too low for that shows the seat at its floor', () => {
    expect(stageSeatZoom(120, 44, CARD_H, 1)).to.equal(STAGE_SEAT_MIN_ZOOM);
    expect(stageSeatZoom(240, 88, CARD_H, 2)).to.equal(STAGE_SEAT_MIN_ZOOM * 2);
  });

  it('a zone not laid out yet (no height) is answered by the design, never by a seat of nothing', () => {
    expect(stageSeatZoom(0, 44, CARD_H, 1)).to.equal(STAGE_SEAT_ZOOM);
    expect(stageSeatZoom(Number.NaN, 44, CARD_H, 1)).to.equal(STAGE_SEAT_ZOOM);
  });

  it('CONTROL — the seat as it stood (one size on every screen) stands 144 px past the handheld\'s zone', () => {
    expect(STAGE_SEAT_ZOOM * CARD_H + 44 - 323).to.be.closeTo(144.2, 0.01);
  });
});

/**
 * THE GROUPS STAND ALONE (2027-01-02, the couch's true 4K): the purchase of a game without preludes, a campaign's legacy — the step itself — stood as
 * small as beside the queue's cards, a fifth of its stage.
 */
describe('startQueueLayout — the groups with the stage to themselves', () => {
  // The couch at 4K: the queue's box under the rail and over the shelf, 40 px a rem.
  const COUCH = {width: 3200, height: 1060};

  it('a few cards stand at the largest size, and a full purchase takes the width of its line', () => {
    expect(startGroupsAloneZoom(COUCH, [4], 0, 40, 2)).to.equal(GROUP_ALONE_MAX_ZOOM * 2);
    const ten = startGroupsAloneZoom(COUCH, [10], 0, 40, 2)!;
    expect(ten).to.be.greaterThan(GROUP_ZOOM * 2).and.lessThan(GROUP_ALONE_MAX_ZOOM * 2);
    expect(10 * 320 * ten, 'ten cards in one line').to.be.lessThan(COUCH.width);
  });

  it('two groups share the line, and a plate with no cards keeps its room', () => {
    const two = startGroupsAloneZoom(COUCH, [5, 4], 0, 40, 2)!;
    expect(two).to.be.lessThan(startGroupsAloneZoom(COUCH, [5], 0, 40, 2)!);
    expect(startGroupsAloneZoom(COUCH, [5, 4], 1, 40, 2) ?? GROUP_ZOOM * 2).to.be.lessThan(two);
    expect(startGroupsAloneZoom(COUCH, [], 1, 40, 2), 'a compensation by itself').to.equal(GROUP_ALONE_MAX_ZOOM * 2);
  });

  it('never smaller than beside the cards: where the stage gives no more, nothing changes', () => {
    expect(startGroupsAloneZoom(COUCH, [14], 0, 40, 2)).to.equal(undefined);
    expect(startGroupsAloneZoom({width: 3200, height: 480}, [3], 0, 40, 2), 'a low box').to.equal(undefined);
  });
});
