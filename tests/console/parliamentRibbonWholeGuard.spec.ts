import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A BILL'S RIBBON SHOWS EVERY DELEGATE WHOLE — ITS PIECES TAKE THEIR SIZE FROM ITS OWN ROOM. The static guard of the
 * delegate ribbon under a bill (the screen census on the Deck, 2026-12-08: «×1» of a five-seat table lost its whole
 * height to the ribbon — `text/cut/span.con-parl__vote-stack>b`, 32 screens; measured: a ribbon of 55×48 px that holds
 * four figures of a dozen and one owner's count of six, and on the wide frames a second row of figures cut by a third).
 *
 * The ribbon's box is the rail's: it never grows by what stands in it, so a piece that wraps under it is a delegate
 * that is on the bill and not on the screen. The cure is the cascade's own measure, and this guard keeps its parts:
 *   · the ribbon is a SIZE CONTAINER, and its rows are centred as one block;
 *   · a figure's and a count's size is DERIVED from the container (`cqw` / `cqh`) under the profile's own size —
 *     six figures a row, three counts a row, two rows — and the count of pieces is asked of the DOM (`:has`);
 *   · no profile ladder writes a size ON a piece (it would outrank the derived one — the Deck's did);
 *   · the Deck's rail stands in TWO floors: beside the tally no readable size fits six counts.
 *
 * What a browser shows is the contract's: `console-parliament-ribbon.spec.ts`, on the table `parliament-ribbon-crowd`
 * (twelve figures · six owners' counts · seven figures, and the place of the next delegate in the vote mode).
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (name: string): string => fs.readFileSync(path.join(ROOT, 'src', 'styles', name), 'utf8').replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
const chamber = read('console_parliament_chamber.less');
const base = read('console_parliament.less');

/** The block that opens at `head` (a line's own text) at or after `from` — `''` when there is none. */
function blockOf(text: string, head: string, from = 0): string {
  const at = text.indexOf(head, from);
  if (at < 0) {
    return '';
  }
  let depth = 0;
  for (let i = text.indexOf('{', at); i < text.length; i++) {
    depth += text[i] === '{' ? 1 : text[i] === '}' ? -1 : 0;
    if (depth === 0) {
      return text.slice(at, i + 1);
    }
  }
  return '';
}
/** Every block of a sheet that a profile opens (`html.con-profile-… .con-parl {`). */
function profileBlocks(text: string): Array<string> {
  const out: Array<string> = [];
  for (const match of text.matchAll(/\nhtml\.con-profile-[a-z]+ \.con-parl(?:\.con-parl--[a-z]+)? \{/g)) {
    out.push(blockOf(text, match[0], match.index));
  }
  return out;
}
/** The sizes a block writes ON a ribbon's piece (a figure or a count) — what would outrank the derived size. */
function pieceSizes(block: string): Array<string> {
  const out: Array<string> = [];
  for (const piece of ['vote-cube', 'vote-stack']) {
    for (const match of block.matchAll(new RegExp(`&__${piece}(?:--[a-z]+)? \\{([^{}]*)\\}`, 'g'))) {
      for (const decl of match[1].split(';').map((d) => d.trim()).filter((d) => /^(?:width|height|font-size|--pd-host)\s*:/.test(d))) {
        out.push(`&__${piece} { ${decl} }`);
      }
    }
  }
  return out;
}

describe('a bill\'s ribbon: its pieces take their size from its own room — a delegate is never under its edge', () => {
  const root = blockOf(chamber, '\n.con-parl {');
  const ribbon = blockOf(root, '\n    &__ribbon {');
  const pieces = blockOf(root, '\n    &__ribbon > * {');

  it('the ribbon is a size container whose rows stand as one centred block', () => {
    expect(ribbon, 'the chamber\'s ribbon block').to.not.equal('');
    expect(ribbon).to.match(/container-type: size;/);
    expect(ribbon).to.match(/align-content: center;/);
    expect(ribbon).to.match(/gap: var\(--con-parl-ribbon-gap\);/);
  });

  it('the room is the container\'s: six figures a row, three counts a row, two rows', () => {
    expect(pieces, 'the pieces\' block').to.not.equal('');
    expect(pieces).to.match(/--parl-six: calc\(\(100cqw - 5 \* var\(--con-parl-ribbon-gap\)\) \/ 6\);/);
    expect(pieces).to.match(/--parl-half: calc\(\(100cqh - var\(--con-parl-ribbon-gap\)\) \/ 2\);/);
    expect(pieces).to.match(/--parl-third: calc\(\(\(100cqw - 2 \* var\(--con-parl-ribbon-gap\)\) \/ 3 - var\(--parl-stack-own\)\) \/ var\(--parl-stack-k\)\);/);
    // …under the profile's own size, never over it.
    expect(pieces).to.match(/--parl-cube: max\([\d.]+rem, min\(var\(--con-parl-cube\), var\(--parl-cube-fit\)\)\);/);
    expect(pieces).to.match(/--parl-stack-fig: max\([\d.]+rem, min\(var\(--con-parl-stack-fig\), var\(--parl-stack-fit\)\)\);/);
  });

  it('the number of pieces is asked of the DOM: a fourth count and a seventh figure open the second row, a thirteenth piece sizes the rows for seven', () => {
    expect(root).to.match(/&__ribbon:has\(> :nth-child\(4\)\) > \* \{ --parl-stack-fit: min\(var\(--parl-third\), calc\(var\(--parl-half\) - [\d.]+rem\)\); \}/);
    const seventh = blockOf(root, '\n    &__ribbon:has(> :nth-child(7)) > * {');
    expect(seventh).to.match(/--parl-cube-fit: min\(var\(--parl-six\), var\(--parl-half\)\);/);
    expect(seventh, 'six counts and the place: three counts and a figure in the second row').to.match(/--parl-stack-fit: min\(calc\(\(100cqw - 3 \* var\(--con-parl-ribbon-gap\) - 3 \* var\(--parl-stack-own\)\) \/ \(3 \* var\(--parl-stack-k\) \+ 1\.1\)\)/);
    expect(root).to.match(/&__ribbon:has\(> :nth-child\(13\)\) > \* \{ --parl-cube-fit: min\(calc\(\(100cqw - 6 \* var\(--con-parl-ribbon-gap\)\) \/ 7\), var\(--parl-half\)\); \}/);
  });

  it('a figure and a count are drawn at the derived size — every length of a count from ONE figure height', () => {
    const cube = blockOf(root, '\n    &__ribbon > &__vote-cube {');
    expect(cube).to.match(/width: var\(--parl-cube\);/);
    expect(cube).to.match(/height: var\(--parl-cube\);/);
    expect(cube).to.match(/--pd-host: calc\(var\(--parl-cube\) \* var\(--con-parl-cube-fig\)\);/);
    const stack = blockOf(root, '\n    &__ribbon > &__vote-stack {');
    expect(stack).to.match(/--pd-host: var\(--parl-stack-fig\);/);
    expect(stack).to.match(/font-size: calc\(var\(--parl-stack-fig\) \* var\(--con-parl-stack-type\)\);/);
    expect(stack).to.match(/line-height: 1;/);
    expect(stack).to.match(/flex: none;/);
  });

  it('no profile ladder writes a size ON a piece — a profile says its size through the ribbon\'s variables', () => {
    const blocks = [...profileBlocks(base), ...profileBlocks(chamber)];
    expect(blocks.length, 'the profile ladders of the two sheets').to.be.above(3);
    expect(blocks.flatMap(pieceSizes), 'a size on a piece outranks the one its ribbon derives').to.deep.equal([]);
    // …and each of the three ladders the ribbon needs a word from says it in the variables.
    const deck = blockOf(chamber, '\nhtml.con-profile-handheld .con-parl {');
    expect(deck).to.match(/--con-parl-cube: [\d.]+rem;/);
    expect(deck).to.match(/--con-parl-ribbon-gap: [\d.]+rem;/);
    expect(blockOf(chamber, '\nhtml.con-profile-tv .con-parl {')).to.match(/--con-parl-stack-type: [\d.]+;/);
  });

  it('the Deck\'s rail stands in two floors — the delegates take the stand\'s whole width', () => {
    const deck = blockOf(chamber, '\nhtml.con-profile-handheld .con-parl {');
    expect(deck).to.match(/grid-template-areas: "card" "tally" "ribbon";/);
    expect(deck).to.match(/grid-template-rows: auto var\(--con-parl-slot-rail-h\) var\(--con-parl-slot-rail-h\);/);
    // …as ONE object: the lower floor rises over the gap of the two rows in its OWN box — by the very gap the slot
    // lays its rows with — and nothing is hung out of a block to bridge it (a pseudo-element under the tally made
    // «every parliament block fits» read a spill: 54 > 48).
    expect(deck).to.match(/--con-parl-slot-gap: [\d.]+rem;/);
    expect(deck).to.match(/row-gap: var\(--con-parl-slot-gap\);/);
    const floor = blockOf(deck, '\n    &__ribbon {', deck.indexOf('grid-template-areas: "card" "tally" "ribbon";'));
    expect(floor).to.match(/height: auto;/);
    expect(floor).to.match(/margin-top: calc\(-1 \* var\(--con-parl-slot-gap\)\);/);
    expect(floor).to.match(/padding-top: calc\(var\(--con-parl-slot-gap\) \+ [\d.]+rem\);/);
    expect(deck, 'no bridge hung under the tally').to.not.match(/&__tally \{[^{}]*&::(?:before|after)/);
  });

  it('CONTROL — a ladder that writes a size on a piece is told apart (the Deck\'s, as it stood)', () => {
    const stood = '\nhtml.con-profile-handheld .con-parl {\n    &__ribbon { padding: .1rem .25rem; gap: .12rem; }\n    &__vote-cube { width: 1.05rem; height: 1.05rem; --pd-host: .95rem; }\n}';
    expect(profileBlocks(stood).flatMap(pieceSizes)).to.deep.equal([
      '&__vote-cube { width: 1.05rem }', '&__vote-cube { height: 1.05rem }', '&__vote-cube { --pd-host: .95rem }',
    ]);
    expect(profileBlocks('\nhtml.con-profile-tv .con-parl {\n    &__vote-stack { font-size: .8rem; }\n}').flatMap(pieceSizes)).to.deep.equal(['&__vote-stack { font-size: .8rem }']);
    expect(profileBlocks('\nhtml.con-profile-tv .con-parl {\n    &__vote-cube--place { opacity: .5; }\n}').flatMap(pieceSizes)).to.deep.equal([]);
  });
});
