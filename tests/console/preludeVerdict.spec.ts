import {expect} from 'chai';
import {initialVerdictFocus, PRELUDE_PRICE_TARGET_SELECTOR, preludePriceBill, spendsBesideBill, preludePriceCapsuleSelector, preludeVerdictOf, preludeVerdictRows, stepVerdictFocus} from '@/client/console/deckPick/preludeVerdict';
import {preludePrintedPrice, preludeSpendsOf} from '@/client/console/deckPick/preludePick';
import {DeckPickPromptMeta} from '@/common/models/PlayerInputModel';
import {CardResource} from '@/common/CardResource';
import {CardName} from '@/common/cards/CardName';

/*
 * P45 Board of Directors · ledger ET — THE VERDICT AFTER THE REVEAL: one drawn prelude, two outcome rows, read off the
 * server's marker (`price`, `min 0`, `max`), never a title.
 */
describe('preludeVerdict', () => {
  const price = {
    megacredits: 12,
    resourcesHere: {card: CardName.BOARD_OF_DIRECTORS, resource: CardResource.DIRECTOR, count: 1, have: 4},
    affordable: true,
  };
  const meta = (over: Partial<DeckPickPromptMeta>): DeckPickPromptMeta =>
    ({revealed: 1, min: 0, max: 1, origin: 'prelude', mode: 'play', price, ...over} as DeckPickPromptMeta);

  it('the grammar is on only for a PLAY pick with a price and min 0 — P91 and the keep family keep theirs', () => {
    expect(preludeVerdictOf(meta({}))).deep.eq(price);
    expect(preludeVerdictOf(meta({price: undefined})), 'P91 WG Project').is.undefined;
    expect(preludeVerdictOf(meta({min: 1})), 'a forced pick is not a verdict').is.undefined;
    expect(preludeVerdictOf(meta({mode: 'keep'}))).is.undefined;
    expect(preludeVerdictOf(undefined)).is.undefined;
  });

  it('affordable: the play row carries M€ and directors current → resulting; the discard row changes nothing', () => {
    const rows = preludeVerdictRows(price, {megacredits: 40, max: 1, burns: false});
    expect(rows.map((r) => r.key)).deep.eq(['play', 'discard']);
    expect(rows[0].available).is.true;
    expect(rows[0].chips).deep.eq([
      {kind: 'megacredits', from: 40, to: 28},
      {kind: 'card-resource', resource: CardResource.DIRECTOR, from: 4, to: 3},
    ]);
    expect(rows[1].chips).deep.eq([]);
    expect(rows[1].sole).is.false;
    expect(initialVerdictFocus(rows), 'the cursor opens on the play').eq(0);
  });

  it('an affordable price the M€ alone do not cover (Helion, the rest in heat) prints NO M€ chip — never a wallet below zero', () => {
    const rows = preludeVerdictRows(price, {megacredits: 5, max: 1, burns: false});
    expect(rows[0].available, 'the server offers the play').is.true;
    expect(rows[0].chips, 'the director\'s chip stands alone: how the 12 M€ are split is the payment step\'s').deep.eq([
      {kind: 'card-resource', resource: CardResource.DIRECTOR, from: 4, to: 3},
    ]);
    expect(rows[0].detail, 'the row still names the price').deep.eq({key: 'Pay ${0} M€ and 1 director to play it', params: ['12']});
    const exact = preludeVerdictRows(price, {megacredits: 12, max: 1, burns: false});
    expect(exact[0].chips[0], 'M€ that cover the price exactly promise «12 → 0»').deep.eq({kind: 'megacredits', from: 12, to: 0});
    const burning = preludeVerdictRows(price, {megacredits: 5, max: 1, burns: true});
    expect(burning[0].chips.filter((c) => c.kind === 'megacredits'), 'a burn the M€ do not cover promises no wallet either').deep.eq([]);
  });

  it('a burn is honest: −12 and +15 on one chip, the label says it burns', () => {
    const rows = preludeVerdictRows(price, {megacredits: 40, max: 1, burns: true});
    expect(rows[0].burns).is.true;
    expect(rows[0].label).eq('Play: it burns');
    expect(rows[0].chips[0]).deep.eq({kind: 'megacredits', from: 40, to: 43});
  });

  it('max 0: the play is REFUSED with its magnitude, the discard is the sole outcome — marked, not auto-answered', () => {
    const rows = preludeVerdictRows({...price, affordable: false, deficit: 5}, {megacredits: 7, max: 0, burns: false});
    expect(rows[0].available).is.false;
    expect(rows[0].reason).deep.eq({key: 'Need ${0} more M€', params: ['5']});
    expect(rows[0].chips, 'a refused row promises nothing').deep.eq([]);
    expect(rows[1].sole).is.true;
    expect(rows[1].available).is.true;
    expect(initialVerdictFocus(rows), 'the cursor opens on the one outcome there is').eq(1);
  });

  it('the PRICE leaves first as the hero’s bill: one M€ token of 12, the prelude’s own stock gains its known moves', () => {
    const bill = preludePriceBill(price, [
      {channel: 'stock', resource: 'megacredits', amount: 30},
      {channel: 'production', resource: 'megacredits', amount: 2, direction: 'loss'},
    ]);
    expect(bill.targetSelector).eq(PRELUDE_PRICE_TARGET_SELECTOR);
    expect(bill.reward.cause).deep.eq([
      {channel: 'stock', resource: 'megacredits', amount: 12, direction: 'loss'},
      // PL-1561: the director leaves the SOURCE card's capsule (born there, absorbed at its printed icon).
      {channel: 'card-resource', resource: 'director', amount: 1, direction: 'loss', targetCard: CardName.BOARD_OF_DIRECTORS},
    ]);
    expect(bill.reward.known).deep.eq({'stock:megacredits': 30});
    expect(bill.capsuleSelector).eq(preludePriceCapsuleSelector(CardName.BOARD_OF_DIRECTORS));
    expect(bill.capsuleSelector).contains('[data-zoom-slot="Board of Directors"] .pcard__res');
  });

  it('PL-1562: a price PAID otherwise (Helion’s heat) leaves the rows it was paid from', () => {
    const bill = preludePriceBill(price, [], {megacredits: 0, heat: 12, steel: 0, titanium: 0, microbes: 0});
    expect(bill.reward.cause.filter((s) => s.channel === 'stock')).deep.eq([{channel: 'stock', resource: 'heat', amount: 12, direction: 'loss'}]);
    const mixed = preludePriceBill(price, [], {megacredits: 5, heat: 7});
    expect(mixed.reward.cause.filter((s) => s.channel === 'stock').map((s) => `${s.resource}:${s.amount}`)).deep.eq(['megacredits:5', 'heat:7']);
  });

  it('a prelude with a price of its OWN: two prices of one answer, each a known move of the other (Huge Asteroid — «expected −12, applied −17»)', () => {
    const payer = {canUseHeatAsMegaCredits: false, canUseTitaniumAsMegacredits: false, heat: 0, titanium: 0};
    const printed = preludePrintedPrice(CardName.HUGE_ASTEROID, payer);
    expect(printed, 'read off the card').eq(5);
    expect(preludePrintedPrice(CardName.LOAN, payer), 'a prelude that asks nothing').eq(0);
    const spends = preludeSpendsOf(CardName.HUGE_ASTEROID, undefined, 0, printed);
    expect(spends?.cause).deep.eq([{channel: 'stock', resource: 'megacredits', amount: 5, direction: 'loss'}]);
    const bill = preludePriceBill(price, [], undefined, spends);
    expect(bill.reward.known).deep.eq({'stock:megacredits': -5});
    expect(spendsBesideBill(spends!, bill.reward).known).deep.eq({'stock:megacredits': -12});
    // Another currency at hand: the server asks how — a question of its own, never a move of this answer.
    expect(preludePrintedPrice(CardName.HUGE_ASTEROID, {...payer, canUseHeatAsMegaCredits: true, heat: 3})).eq(0);
    expect(preludePrintedPrice(CardName.HUGE_ASTEROID, {...payer, canUseHeatAsMegaCredits: true, heat: 3}, {heat: 3}), 'the verdict took the last of it').eq(5);
  });

  it('the d-pad walks the two rows without wrapping', () => {
    const rows = preludeVerdictRows(price, {megacredits: 40, max: 1, burns: false});
    expect(stepVerdictFocus(rows, 0, 1)).eq(1);
    expect(stepVerdictFocus(rows, 1, 1)).eq(1);
    expect(stepVerdictFocus(rows, 1, -1)).eq(0);
    expect(stepVerdictFocus(rows, 0, -1)).eq(0);
  });
});
