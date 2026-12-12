import {expect} from 'chai';
import {buildNarrativeTokens} from '@/client/components/endgame/endgameRichText';
import {Color} from '@/common/Color';
import type {ChipDetail} from '@/client/components/endgame/insightDetail';

const detail = (): ChipDetail => ({title: 'x', explanation: 'y', evidence: []});

describe('endgameRichText.buildNarrativeTokens (Iteration 17 §4)', () => {
  it('splits a template into text + term tokens by ${n}', () => {
    const tokens = buildNarrativeTokens('Plans: ${0} vs ${1}.', [
      {text: 'Nastya', kind: 'player', color: 'red' as Color},
      {text: 'Cities & greenery', kind: 'strategy', detail: detail()},
    ], 'en');
    expect(tokens.map((t) => t.type)).to.deep.eq(['text', 'term', 'text', 'term', 'text']);
    expect(tokens[1]).to.include({type: 'term', kind: 'player', text: 'Nastya'});
    expect(tokens[3]).to.include({type: 'term', kind: 'strategy', text: 'Cities & greenery'});
  });

  it('inlines a param without a kind as plain text (no term)', () => {
    const tokens = buildNarrativeTokens('A ${0} B', [{text: 'plain'}], 'en');
    expect(tokens).to.deep.eq([{type: 'text', text: 'A '}, {type: 'text', text: 'plain'}, {type: 'text', text: ' B'}]);
  });

  it('leaves an out-of-range placeholder literal (never throws)', () => {
    const tokens = buildNarrativeTokens('x ${5} y', [], 'en');
    expect(tokens.some((t) => t.type === 'text' && t.text === '${5}')).to.be.true;
  });

  it('handles a template with no placeholders', () => {
    expect(buildNarrativeTokens('just text', [], 'en')).to.deep.eq([{type: 'text', text: 'just text'}]);
  });

  it('a word that agrees with a number takes its form from the number last said — a plain param, a term, or the template itself', () => {
    const said = (template: string, params: Array<{text: string, kind?: 'player' | 'card'}>) =>
      buildNarrativeTokens(template, params, 'ru').map((t) => t.text).join('');
    const idle = '${0} простаивала ${1} {поколение|поколения|поколений} после того, как ${2} её разыграл';
    expect(said(idle, [{text: 'Viron', kind: 'card'}, {text: '4'}, {text: 'Анна', kind: 'player'}])).to.eq('Viron простаивала 4 поколения после того, как Анна её разыграл');
    expect(said(idle, [{text: 'Viron', kind: 'card'}, {text: '11'}, {text: 'Анна', kind: 'player'}])).to.contain('11 поколений');
    expect(said(idle, [{text: 'Viron', kind: 'card'}, {text: '1', kind: 'card'}, {text: 'Анна', kind: 'player'}])).to.contain('1 поколение после');
    expect(said('после 3 {карта|карты|карт}', [])).to.eq('после 3 карты');
    // No number anywhere: the first form — never the raw group.
    expect(said('{карта|карты|карт}', [])).to.eq('карта');
  });
});
