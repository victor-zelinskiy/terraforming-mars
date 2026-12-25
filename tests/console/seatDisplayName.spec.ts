import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A SEAT IS NAMED BY ONE HELPER (`marsBotDisplay.ts` — `displayNameForColor` / `participantDisplayName`).
 *
 * The bot's saved name is «MarsBot» and every surface calls it «Бот». A surface that looks a seat up by its colour and takes
 * `?.name` off it prints the saved one: the journal's filter, the picker of a delegate's seat, a rival's caption beside its card
 * and the winner's caption of the Parliament each did, one by one, until this guard.
 *
 * What it does NOT see: a row built as `players.map((p) => ({name: p.name}))`. Those are asked by the specs of their models.
 */

const CLIENT = path.resolve(__dirname, '..', '..', 'src', 'client');
const ROOTS: ReadonlyArray<string> = [path.join(CLIENT, 'console'), path.join(CLIENT, 'components', 'console')];

const RAW_LOOKUP = /\.find\(\(?(\w+)\)? => \1\.color === [^)]*\)\?\.name\b/;

/** Lookups in a list that is not the table's raw one — each with its reason. */
const LICENSED: Readonly<Record<string, string>> = {
  'components/console/ConsoleEndgameWorkspace.vue': 'the votes for a rematch: people vote, the bot has no vote',
  'components/console/consoleMaInspectModel.ts': 'the caller hands the players over with their display names',
};

function sources(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => {
    const at = path.join(dir, e.name);
    return e.isDirectory() ? sources(at) : /\.(ts|vue)$/.test(e.name) ? [at] : [];
  });
}

function rawLookups(): Array<{file: string, line: number}> {
  return ROOTS.flatMap(sources).flatMap((at) => fs.readFileSync(at, 'utf8').split('\n').flatMap((text, i) =>
    RAW_LOOKUP.test(text) ? [{file: path.relative(CLIENT, at).split(path.sep).join('/'), line: i + 1}] : []));
}

describe('A seat is named by the one helper', () => {
  it('no console surface takes the saved name off a seat it looked up by colour', () => {
    const found = rawLookups().filter((r) => LICENSED[r.file] === undefined).map((r) => `${r.file}:${r.line}`);
    expect(found, 'use displayNameForColor(players, color)').to.deep.eq([]);
  });

  it('every licence still has its line', () => {
    const files = new Set(rawLookups().map((r) => r.file));
    expect(Object.keys(LICENSED).filter((file) => !files.has(file)), 'a licence without a line is dropped').to.deep.eq([]);
  });

  it('the eye sees the shape it was written for', () => {
    expect(RAW_LOOKUP.test('players.find((p) => p.color === owner)?.name ?? owner')).to.eq(true);
    expect(RAW_LOOKUP.test('displayNameForColor(players, owner)')).to.eq(false);
  });
});
