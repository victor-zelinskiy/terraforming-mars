import {expect} from 'chai';
import {CardResource} from '@/common/CardResource';
import {Message} from '@/common/logs/Message';
import {LogMessageDataType} from '@/common/logs/LogMessageDataType';
import {Resource} from '@/common/Resource';
import {translateMessage} from '@/client/directives/i18n';
import {PreferencesManager} from '@/client/utils/PreferencesManager';
import prompts from '../../../src/locales/ru/play_prompts.json';
import iconography from '../../../src/locales/ru/help_iconography.json';

/**
 * A resource named right after a number is COUNTED. The attack's window asked «удалить 1 Животное» — the dictionary's caption put into a
 * sentence, and «удалить 2 Животное» for two (the gallery of the questions, 2026-12-25).
 */
const ru: Record<string, string> = {...iconography, ...prompts};
const line = (template: string, count: number, what: string): Message =>
  ({message: template, data: [{type: LogMessageDataType.RAW_STRING, value: String(count)}, {type: LogMessageDataType.STRING, value: what}]});

/** The kinds of the modules in the game; the rest belong to modules nobody plays here. */
const OUT_OF_SCOPE: ReadonlyArray<CardResource> = [
  CardResource.SYNDICATE_FLEET, CardResource.VENUSIAN_HABITAT, CardResource.SPECIALIZED_ROBOT, CardResource.SEED, CardResource.AGENDA, CardResource.ORBITAL,
  CardResource.CLONE_TROOPER, CardResource.TOOL, CardResource.WARE, CardResource.JOURNALISM, CardResource.ACTIVIST, CardResource.SUPPLY_CHAIN,
];

describe('a resource right after its number is counted (Russian)', () => {
  let before: unknown;
  beforeEach(() => {
    before = (window as any)._translations;
    (window as any)._translations = ru;
    PreferencesManager.INSTANCE.set('lang', 'ru');
  });
  afterEach(() => {
    (window as any)._translations = before;
    PreferencesManager.INSTANCE.set('lang', 'en');
  });

  it('the attack\'s window: one, two and five', () => {
    const ask = (count: number) => translateMessage(line('Select card to remove ${0} ${1}', count, CardResource.ANIMAL));
    expect([1, 2, 5].map(ask)).to.deep.eq(['Выберите карту, чтобы удалить 1 животное', 'Выберите карту, чтобы удалить 2 животных', 'Выберите карту, чтобы удалить 5 животных']);
    expect(translateMessage(line('Select card to spend ${0} ${1} from', 3, CardResource.FLOATER))).to.eq('Выберите карту, с которой потратить 3 аэростата');
  });

  it('a limit asks for another case than the count: «до 4 растений»', () => {
    expect(translateMessage(line('Select player to steal up to ${0} ${1} from', 4, Resource.PLANTS))).to.eq('Выберите игрока, у которого украсть до 4 растений');
    expect(translateMessage(line('Select player to steal ${0} ${1} from', 4, Resource.PLANTS))).to.eq('Выберите игрока, у которого украсть 4 растения');
  });

  it('a word that follows no number keeps its caption, and a kind with no forms keeps its plain word', () => {
    expect(translateMessage({message: '${0}', data: [{type: LogMessageDataType.STRING, value: CardResource.ANIMAL}]})).to.eq('Животное');
    expect(translateMessage(line('Select card to remove ${0} ${1}', 2, 'M€'))).to.eq('Выберите карту, чтобы удалить 2 M€');
  });

  it('THE CUBE IS NOT THE TAG: «Microbe» after a dash is «Микроб», though the dictionary keeps the word for the tag', () => {
    // Ecotec asked «Выберите карту: +1 · Бактерия» — the tag's name (the pass of 2026-12-26).
    expect(ru['Microbe'], 'CONTROL — the shared word is the tag\'s').to.eq('Бактерия');
    expect(translateMessage(line('Select a card — ${1}: +${0}', 1, CardResource.MICROBE))).to.eq('Выберите карту: +1 · Микроб');
    expect(translateMessage(line('Select a card — ${1}: +${0}', 2, CardResource.ANIMAL)), 'a word nobody shares').to.eq('Выберите карту: +2 · Животное');
    PreferencesManager.INSTANCE.set('lang', 'en');
    expect(translateMessage(line('Select a card — ${1}: +${0}', 1, CardResource.MICROBE)), 'English has no second word').to.eq('Select a card — Microbe: +1');
  });

  it('every kind of the modules in the game has both sets of forms', () => {
    const kinds = [...Object.values(CardResource).filter((kind) => !OUT_OF_SCOPE.includes(kind)), Resource.STEEL, Resource.TITANIUM, Resource.PLANTS, Resource.ENERGY, Resource.HEAT, 'resources'];
    const wrong = kinds.flatMap((kind) => ['counted', 'counted up to'].filter((form) => !/^\{[^|{}]+\|[^|{}]+\|[^|{}]+\}$/.test(ru[`${form}: ${kind}`] ?? '')).map((form) => `${form}: ${kind}`));
    expect(wrong).to.deep.eq([]);
  });
});
