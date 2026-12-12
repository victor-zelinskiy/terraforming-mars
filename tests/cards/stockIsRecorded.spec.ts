import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * NOTHING MOVES A SEAT'S STOCK PAST THE RECORD. The event stream is what the journal, the effect statistics, the endgame
 * facts and the fuzz's own judges read; it is written by the stock's doors (`stock.add` / `deduct` / `lose` / `steal`). A
 * field changed by hand moves the number on the rail and is in no sum: the engine fuzz's chip judge (P-chip, 2026-12-12)
 * named Moss — «the play showed stock:plants -1 and paid 0» — and beside it Nitrophilic Moss, Potatoes and the greenery
 * conversion's eight plants.
 *
 * A row below is a place that changes the field by hand, WITH ITS REASON. A new one is a defect; the cards outside the
 * premium scope wait for their adaptation (`docs/claude/expansion-adaptation-checklist.md`), and the list only shrinks.
 */
const ROOT = path.join(__dirname, '..', '..', 'src', 'server');
const CHANGE = '\\s*(?:\\+\\+|--|[-+]=|=(?![=>]))';
const BY_HAND: ReadonlyArray<RegExp> = [
  new RegExp(`\\b(?:player|owner|target|cardOwner|recipient|bot|opponent|this)\\.(?:stock\\.)?(?:plants|megaCredits|megacredits|steel|titanium|energy|heat)${CHANGE}`),
  // …and a card's own pool (`player.addResourceTo` / `removeResourceFrom`): Saturn Surfing, Comet Aiming, Red Spot
  // Observatory, Directed Impactors, Bioengineering Enclosure and the launch pad's trade fee paid a unit nobody recorded.
  new RegExp(`\\.resourceCount${CHANGE}`),
];

const WITH_REASON: Readonly<Record<string, string>> = {
  'player/StockBase.ts': 'the store itself',
  'Player.ts': 'the recorded doors themselves; a save loaded into the seat; the corporation\'s starting M€, which is no income',
  'cards/cardSerialization.ts': 'a save loaded into the card',
  'cards/promo/SelfReplicatingRobots.ts': 'the pool of a card it hosts — printed as the discount of that card, no card in play',
  'delta/deltaAdvancePlan.ts': 'a trial purse, put back before anybody reads it',
  'cards/prelude/EcologyExperts.ts': 'a trial of the +1 plant the card is about to give, taken back in the same check',
};
/** The modules outside the premium scope: adapted one by one, each card with its doors. */
const OUT_OF_SCOPE = /^cards\/(?:ceos|community|moon|pathfinders|starwars|underworld)\//;

function filesUnder(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(full) : entry.name.endsWith('.ts') ? [full] : [];
  });
}

describe('a seat\'s stock moves only through its recorded doors', () => {
  const found = filesUnder(ROOT).filter((file) => fs.readFileSync(file, 'utf8').split('\n')
    .some((line) => !/^\s*(?:\*|\/\/|\/\*)/.test(line) && BY_HAND.some((change) => change.test(line.replace(/\/\/.*$/, '')))))
    .map((file) => path.relative(ROOT, file).split(path.sep).join('/')).sort();

  it('no place outside the list changes the field by hand', () => {
    expect(found.filter((file) => WITH_REASON[file] === undefined && !OUT_OF_SCOPE.test(file)),
      'go through `player.stock` — `add` / `deduct`, or `lose` for what a card demands of its own play — and `player.removeResourceFrom` / `addResourceTo` for a card\'s pool').deep.eq([]);
  });

  it('every row of the list is still true', () => {
    expect(Object.keys(WITH_REASON).filter((file) => !found.includes(file)), 'strike the row').deep.eq([]);
  });
});
