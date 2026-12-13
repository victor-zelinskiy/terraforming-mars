import {expect} from 'chai';
import {LogMessageData} from '@/common/logs/LogMessageData';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {punctuationRidesItsChip, resolveEntriesPluralGroups, withoutQuotedChips} from '@/client/components/journal/logLocalization';

const num = (v: string): LogMessageData => ({type: LogMessageDataType.RAW_STRING, value: v} as LogMessageData);
const player = (v: string): LogMessageData => ({type: LogMessageDataType.PLAYER, value: v} as LogMessageData);

describe('logLocalization (plural groups across token boundaries)', () => {
  it('a group agrees with the NUMBER TOKEN preceding it (ru three forms)', () => {
    // «…на <2> {деление|деления|делений}» — the number is its own token, the
    // group lives in the NEXT text fragment.
    const one = resolveEntriesPluralGroups([player('red'), ' поднял на ', num('1'), ' {деление|деления|делений}'], 'ru');
    expect(one[3]).to.eq(' деление');
    const few = resolveEntriesPluralGroups([player('red'), ' поднял на ', num('3'), ' {деление|деления|делений}'], 'ru');
    expect(few[3]).to.eq(' деления');
    const many = resolveEntriesPluralGroups([player('red'), ' поднял на ', num('11'), ' {деление|деления|делений}'], 'ru');
    expect(many[3]).to.eq(' делений');
  });

  it('an in-fragment number still wins over an earlier token (nearest-left rule)', () => {
    const out = resolveEntriesPluralGroups([num('7'), ' взял 2 {карту|карты|карт}'], 'ru');
    expect(out[1]).to.eq(' взял 2 карты');
  });

  it('English two-form groups resolve under the en rules (the key itself degrades gracefully)', () => {
    const one = resolveEntriesPluralGroups(['advanced ', num('1'), ' {row|rows} on the track'], 'en');
    expect(one[2]).to.eq(' row on the track');
    const many = resolveEntriesPluralGroups(['advanced ', num('4'), ' {row|rows} on the track'], 'en');
    expect(many[2]).to.eq(' rows on the track');
  });

  it('a non-numeric token (a card chip, a player) never becomes the agreement context', () => {
    const out = resolveEntriesPluralGroups([num('5'), ' — ', player('blue'), ' {деление|деления|делений}'], 'ru');
    // The nearest NUMBER is still 5 (the player token is transparent).
    expect(out[3]).to.eq(' делений');
  });

  it('a figure carried as a plain STRING counts too; a word carried that way does not', () => {
    const text = (v: string): LogMessageData => ({type: LogMessageDataType.STRING, value: v} as LogMessageData);
    expect(resolveEntriesPluralGroups([text('2'), ' {шаг|шага|шагов}'], 'ru')[1]).to.eq(' шага');
    expect(resolveEntriesPluralGroups([num('5'), ' — ', text('сталь'), ' {шаг|шага|шагов}'], 'ru')[3]).to.eq(' шагов');
  });

  it('a CHIP wears no quotation marks — the plate is the mark; a name drawn as plain text keeps them', () => {
    const card = {type: LogMessageDataType.CARD, value: 'Pets'} as LogMessageData;
    expect(withoutQuotedChips(['дан «', card, '»'])).to.deep.eq(['дан ', card]);
    expect(withoutQuotedChips(['«', card, '» и «', card, '» вместе'])).to.deep.eq([card, ' и ', card, ' вместе']);
    expect(withoutQuotedChips(['раунд «', num('Открытие'), '»'])).to.deep.eq(['раунд «', num('Открытие'), '»']);
    expect(withoutQuotedChips([card, ' сыграна'])).to.deep.eq([card, ' сыграна']);
  });

  it('THE MARK BEHIND A CHIP RIDES IT — a line never begins with «: 2 делегата»', () => {
    const party = {type: LogMessageDataType.PARTY, value: 'Mars First'} as LogMessageData;
    expect(punctuationRidesItsChip(['эффект партии ', party, ': ', num('2'), ' делегата'])).to.deep.eq(
      ['эффект партии ', {...party, tail: ':'}, ' ', num('2'), ' делегата']);
    expect(punctuationRidesItsChip(['Удачи, ', player('red'), '!'])).to.deep.eq(['Удачи, ', {...player('red'), tail: '!'}]);
    expect(punctuationRidesItsChip([party, ' — по альянсу']), 'a dash is a word of the line').to.deep.eq([party, ' — по альянсу']);
    const fan = {type: LogMessageDataType.CARDS, value: ['Pets', 'Ants']} as LogMessageData;
    expect(punctuationRidesItsChip([fan, ', затем']), 'a fan is drawn by the row — it carries nothing').to.deep.eq([fan, ', затем']);
    expect(punctuationRidesItsChip([num('2'), ', затем']), 'plain text needs no glue').to.deep.eq([num('2'), ', затем']);
  });

  it('entries without a single group pass through untouched (identity fast path)', () => {
    const entries = [player('red'), ' сыграл карту'];
    expect(resolveEntriesPluralGroups(entries, 'ru')).to.deep.eq(entries);
  });
});
