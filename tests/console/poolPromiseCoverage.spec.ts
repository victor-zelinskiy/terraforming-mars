import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A «NOW → THEN» READING IS CHECKABLE, OR IT SAYS WHY IT IS NOT (DISPLAY TRUTH — `components/actions/poolPromise.ts`).
 *
 * «Shown X, paid Y» was found twice in played games (the Hydronetwork's plants, the Parliament's colony ledger) and by no
 * pass: every surface was drawn, every press was taken, and nothing held the printed figure to what came. The e2e census
 * now compares the two — for a reading that prints what it promises (`promiseAttrs`: the viewer's own pool and its two
 * figures). So a console template that draws `{{ x }} → {{ y }}` either prints its promise, or stands in the table below
 * with the pool it speaks of. A new surface fails here by name; a row whose surface no longer draws an arrow fails too.
 */
const ROOT = path.resolve(__dirname, '../../src/client/components/console');
/** Two printed figures joined by an arrow — the arrow bare or in its own span / i, the figures bare or wrapped. */
const READING = /\}\}\s*(?:<\/[\w-]+>\s*)*(?:<(?:template|span)[^>]*>\s*)?(?:<(span|i)\b[^>]*>\s*→\s*<\/\1>|→)\s*(?:<[\w-]+[^>]*>\s*)*\{\{/;
/** …or made into ONE ready string by the script: the trade fleet's whole total was drawn so, and no pattern of the template saw it. */
const READY = /`[^`\n]*\}[^`\n]* → \$\{[^`\n]*`/;
const WIRED = /\bpromiseAttrs\(|\bpaymentRowAttrs\(/;

const CARD = 'a pool of a CARD — the rail has no row for it';
const SITTING = 'the sitting\'s own payout — its page is held to the record by the engine fuzz (ShownIsPaid)';
const PLACES = 'places, delegates and support — the Parliament\'s own pools, no row of the rail';
const NOT_THE_VIEWERS: Readonly<Record<string, string>> = {
  'ConsoleAresGlobals.vue': 'a hazard\'s threshold — no pool of anybody\'s',
  'ConsoleCardActions.vue': 'the arrow stands between a cost and a gain — each is an ActionEffectChip, and prints its own',
  'ConsoleColoniesSection.vue': 'a colony track\'s place and the count of space cities',
  'ConsoleColonyInspect.vue': CARD,
  'ConsoleEffectsExplorer.vue': 'a card\'s price before and after a discount',
  'ConsoleCountedWhy.vue': 'the count and what it makes — the «why» of a chip that prints its own',
  'ConsoleGovernmentSupport.vue': 'the World Government\'s step: its answer ends the generation, and is not compared',
  'ConsoleHydroSection.vue': 'places on the track, and the record of a move that has already landed',
  'ConsoleScoreExplorer.vue': 'a running sum of the score',
  'ConsoleTradeReceivingCards.vue': CARD,
  'foundation/ConsolePromptOutcome.vue': 'the consequence line repeats the lanes above it — they print the promise',
  'foundation/ConsoleRevealVerdict.vue': 'a card and where it goes',
  'foundation/ConsoleTargetImpactRows.vue': 'ANOTHER player\'s pools',
  'hydroFlow/ConsoleHydroPickRow.vue': CARD,
  'parliament/ConsoleAgendaGrant.vue': 'places on the Agenda',
  'parliament/ConsoleInfluenceYield.vue': SITTING,
  'parliament/ConsoleLawStanding.vue': 'the VALUE of a resource under a law',
  'parliament/ConsoleParliamentDelegateMode.vue': PLACES,
  'parliament/ConsoleParliamentSeatPick.vue': PLACES,
  'parliament/ConsoleParliamentSitting.vue': SITTING,
  'parliament/ConsoleParliamentSupportMode.vue': PLACES,
  'parliament/ConsoleParliamentTableAnswer.vue': 'places on the Agenda',
  'parliament/ConsoleParliamentVoteMode.vue': PLACES,
  'parliament/ConsoleParliamentParties.vue': PLACES,
  'parliament/ConsolePartyPlaque.vue': PLACES,
  'parliament/ConsoleResolutionStatus.vue': 'a state and the next one, in words',
  'parliament/ConsoleResolutionsPlayground.vue': 'a developer\'s page — no game behind it',
  'parliament/ConsoleSitPayoutPart.vue': SITTING,
  'parliament/ConsoleTableReceipt.vue': SITTING,
  'parliament/ConsoleWinnerReward.vue': SITTING,
  'played/ConsoleComposerTargetRow.vue': CARD,
  'played/ConsolePlayedTargetStep.vue': CARD,
  'played/ConsoleTargetDossierPanel.vue': CARD,
  'tilePlacement/ConsoleCityPayoutLayer.vue': CARD,
};

function walk(dir: string, out: Array<string> = []): Array<string> {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(p, out);
    } else if (entry.name.endsWith('.vue')) {
      out.push(p);
    }
  }
  return out;
}

describe('a «now → then» reading of the console is checkable, or names the pool it speaks of', () => {
  const drawn: Array<string> = [];
  const wired: Array<string> = [];
  before(() => {
    for (const file of walk(ROOT)) {
      const source = fs.readFileSync(file, 'utf8');
      const template = source.slice(0, source.indexOf('<script')).replace(/<!--[\s\S]*?-->/g, '');
      const name = path.relative(ROOT, file).replace(/\\/g, '/');
      const script = source.slice(source.indexOf('<script')).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, ' ');
      if (READING.test(template) || READY.test(script)) {
        drawn.push(name);
      }
      if (WIRED.test(source)) {
        wired.push(name);
      }
    }
  });

  it('every surface that draws one prints its promise or stands in the table with its reason', () => {
    expect(drawn.length, 'anti-vacuous: the pattern finds the readings').to.be.greaterThan(30);
    const silent = drawn.filter((name) => !wired.includes(name) && NOT_THE_VIEWERS[name] === undefined);
    expect(silent, 'print it: v-bind="promiseAttrs(poolPromise(icon, now, then, production))" on the element that draws the figures').to.deep.equal([]);
  });

  it('the table holds no stale row: each names a surface that still draws a reading and prints none', () => {
    const stale = Object.keys(NOT_THE_VIEWERS).filter((name) => !drawn.includes(name) || wired.includes(name));
    expect(stale).to.deep.equal([]);
  });
});
