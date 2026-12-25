import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/**
 * A QUESTION'S WORDS HAVE A RUSSIAN LINE. The engine writes a prompt's title, its button and its options in English, and the dictionary answers —
 * or the player reads «Distribute 3 Microbe» in the middle of a Russian game: that title and three more stood without a line, found by
 * accident while another was being read (2026-12-25). The guard reads the words where the engine writes them; a line that no module of the
 * game raises is named below with whose it is. The JOURNAL's lines are read the same way: five of them had none.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const SERVER = path.join(ROOT, 'src', 'server');

/** The modules nobody plays here. */
const NOT_PLAYED = [
  'cards/moon', 'cards/pathfinders', 'cards/ceos', 'cards/starwars', 'cards/underworld', 'cards/community', 'moon', 'pathfinders', 'underworld', 'turmoil',
  'routes', 'database', 'tools',
];
/** Words of the shared engine that only those modules raise. */
const THEIRS: Readonly<Record<string, string>> = {
  'Increase the Moon logistic rate': 'the Moon',
  'Lose ${0} ${1}': 'Underworld — the question whether to block an attack',
  'lose ${0} ${1}': 'Underworld — the question whether to block an attack',
  'lose ${0} ${1} production': 'Underworld — the question whether to block an attack',
  '${0} ${1} from ${2}': 'Underworld — the question whether to block an attack',
  'Spend 1 corruption to replace 2 cards': 'Underworld',
  'Gain 1 corruption': 'Underworld',
  'Gain 1 card resource': 'Underworld',
  'Gain 1 standard resource': 'Underworld',
  'Select an allied party': 'Pathfinders',
  'Choose CEO card': 'the CEOs',
  'Select a ${0} bonus': 'the political agendas of the classic Turmoil',
  'Select a ${0} policy': 'the political agendas of the classic Turmoil',
  'Lose up to 10 M€': 'a global event of the classic Turmoil',
  'Select card to remove 2 floaters from': 'a global event of the classic Turmoil',
  'Select how to pay for Turmoil ${0} action': 'the classic Turmoil\'s party action',
};

const TEXT = `(?:'((?:[^'\\\\\\n]|\\\\.)*)'|"((?:[^"\\\\\\n]|\\\\.)*)")`;
/** Where the engine writes words for a player to read. */
const PLACES = [
  String.raw`\bmessage\(\s*`, String.raw`\bnew Select\w+\(\s*`, String.raw`\bnew Select\w+\(\s*[^,()'"]+,\s*`, String.raw`\bsetTitle\(\s*`,
  String.raw`\btitle:\s*`, String.raw`\btradeoff:\s*`, String.raw`\bbuttonLabel:\s*`,
  String.raw`\b(?:game|player|this|owner|bot|marsBot)\.log\(\s*`,
];

/** The words of one source, comments aside. A piece of a sentence built at run time («'Claim - ' + name») ends with a space: its whole is the key. */
export function questionWords(source: string): ReadonlyArray<string> {
  const bare = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  return PLACES.flatMap((place) => [...bare.matchAll(new RegExp(place + TEXT, 'g'))].map((m) => (m[1] ?? m[2]).replace(/\\(['"])/g, '$1')))
    .filter((text) => /[A-Za-z]/.test(text.replace(/\$\{\d+\}/g, '')) && !text.endsWith(' '));
}

function sources(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const at = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return NOT_PLAYED.includes(path.relative(SERVER, at).replace(/\\/g, '/')) ? [] : sources(at);
    }
    return entry.name.endsWith('.ts') ? [at] : [];
  });
}

function keysOf(value: unknown): Array<string> {
  return typeof value !== 'object' || value === null ? [] : Object.entries(value).flatMap(([key, inner]) => [key, ...keysOf(inner)]);
}

describe('a question\'s words and the journal\'s have a Russian line', () => {
  const locale = path.join(ROOT, 'src', 'locales', 'ru');
  const known = new Set(fs.readdirSync(locale).filter((f) => f.endsWith('.json')).flatMap((f) => keysOf(JSON.parse(fs.readFileSync(path.join(locale, f), 'utf8')))));
  const said = new Map<string, string>();
  for (const file of sources(SERVER)) {
    for (const words of questionWords(fs.readFileSync(file, 'utf8'))) {
      said.set(words, path.relative(SERVER, file).replace(/\\/g, '/'));
    }
  }

  it('every title, button, option and line of the journal the engine writes', () => {
    expect(said.size, 'the words are read').to.be.greaterThan(300);
    expect([...said].filter(([words]) => !known.has(words) && THEIRS[words] === undefined).map(([words, file]) => `${file}: «${words}»`)).to.deep.equal([]);
  });

  it('an exemption lives no longer than its words', () => {
    expect(Object.keys(THEIRS).filter((words) => !said.has(words) || known.has(words))).to.deep.equal([]);
  });

  it('CONTROL — what stood without a line is read in its own form', () => {
    expect(questionWords(`
      .setTitle(this.options.distributeTitle ?? message('Distribute \${0} \${1}', (b) => b.number(1)))
      new SelectPlayer(playersWithCards, 'Select player to discard a card', 'Select')
      new SelectColony('Select colony to gain trade income from', 'Select', open)
      // message('a comment says nothing')
      new SelectOption('Claim - ' + milestone.name)
      this.log('\${0} instantly wins', (b) => b.player(bot))
    `)).to.have.members(['${0} instantly wins', 'Distribute ${0} ${1}', 'Select player to discard a card', 'Select colony to gain trade income from']);
  });
});
