import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {MultiSet} from 'mnemonist';
import {adjacencyBonusText} from '../../src/server/ares/AresHandler';
import {SpaceBonus} from '../../src/common/boards/SpaceBonus';

/**
 * WHAT A NEIGHBOUR'S TILE GIVES HAS ITS WORDS. The log says the whole bonus as ONE string, and the string is the translation's key:
 * a tile with a pair nobody had written down read «получает 1 Asteroid, 1 Steel за размещение рядом с…» (Deimos Down of Ares, 2026-12-26).
 * The bonuses are read off the cards' own sources, so the next tile brings its pair here by itself.
 */
const ROOT = path.resolve(__dirname, '..', '..');
/** The modules of the offered game whose tiles give a bonus to a neighbour. */
const MODULES = ['ares', 'base', 'promo', 'prelude2', 'turmoilRedux'];

function printedBonuses(): Map<string, string> {
  const texts = new Map<string, string>();
  for (const module of MODULES) {
    const dir = path.join(ROOT, 'src', 'server', 'cards', module);
    for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.ts'))) {
      for (const match of fs.readFileSync(path.join(dir, file), 'utf-8').matchAll(/\{bonus: \[((?:SpaceBonus\.[A-Z_0-9]+(?:, )?)+)\]/g)) {
        const bonuses = new MultiSet<SpaceBonus>();
        for (const name of match[1].split(', ').map((part) => part.replace('SpaceBonus.', ''))) {
          bonuses.add(SpaceBonus[name as keyof typeof SpaceBonus] as SpaceBonus);
        }
        texts.set(adjacencyBonusText(bonuses), file);
      }
    }
  }
  return texts;
}

describe('the words of an adjacency bonus', () => {
  const texts = printedBonuses();

  it('the reader finds the tiles that give one (CONTROL)', () => {
    expect(texts.size).to.be.greaterThan(8);
    expect([...texts.keys()]).to.include.members(['1 Asteroid, 1 Steel', '1 Plant, 1 Microbe', '2 Energy', '1 Card']);
  });

  it('every bonus a tile gives its neighbour is said in Russian', () => {
    const dir = path.join(ROOT, 'src', 'locales', 'ru');
    const keys = new Set(fs.readdirSync(dir).flatMap((file) => Object.keys(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf-8')))));
    // «2 M€» is the same line in both languages.
    expect([...texts].filter(([text]) => !/^\d+ M€$/.test(text) && !keys.has(text)).map(([text, file]) => `${text} (${file})`)).to.deep.equal([]);
  });
});
