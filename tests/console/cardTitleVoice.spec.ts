import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {CardName} from '@/common/cards/CardName';
import {CAPS_LINE_MAX, longestWordLength, nameplateFit, titleTierFor, twoLineMeasure} from '@/client/components/premiumCard/titleFit';

/*
 * A CARD'S NAME SPEAKS IN ONE VOICE — the nameplate's fit (`src/client/components/premiumCard/titleFit.ts`) and the
 * census of every card name it decides.
 *
 * The plate's engraved caps were given by the name's TOTAL length, and the border fell between «Металлургический
 * завод» (22 — caps, two lines of 16 and 5) and «Гражданские истребители» (23 — mixed case, smaller), whose two lines
 * are 11 and 11: in one stack of the played table the two read as cards of two different decks (found by eye on the
 * Steam Machine's 4K frames, 2026-12-05; 182 of the Russian names spoke in the second voice). The voice is the NAME's
 * and its LINES decide it: caps whenever the best break into two lines has no line over `CAPS_LINE_MAX`.
 *
 * WHERE THAT BORDER STANDS IS THE PLATE'S ARITHMETIC: the widest caps line must fit above the shrink-to-fit's floor on
 * the narrowest plate a card meets in play — a discount beside its cost and two or three tags (120 px): 18 characters.
 * It first stood at 20 — what the PRINTED plate carries — and a line of 19–20 would have taken a third line the
 * frame a discount arrived (found by a reader of the diff before it landed).
 *
 * What a browser shows is pinned on the Steam Machine (`premium-card-title-voice.spec.ts`: the whole catalog in the
 * real font; `console-played-table.spec.ts`). Here: the fit as a pure function, the census of the two locales the fork
 * ships its copy in — the names left in mixed case are PINNED BY NAME, so a new one arrives as a decision — and the
 * sheet and the face that carry the tiers.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const read = (...parts: Array<string>): string => fs.readFileSync(path.join(ROOT, ...parts), 'utf8').replace(/\r\n/g, '\n');

function dictionary(locale: string): Record<string, string> {
  const dir = path.join(ROOT, 'src', 'locales', locale);
  const out: Record<string, string> = {};
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith('.json'))) {
    Object.assign(out, JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')));
  }
  return out;
}
const NAMES = Object.values(CardName) as Array<string>;
/** Every card's name as the locale prints it (English is the key itself). */
const printed = (locale: string): Array<{name: string, title: string}> => {
  const dict = locale === 'en' ? {} : dictionary(locale);
  return NAMES.map((name) => ({name, title: dict[name] ?? name}));
};

/** The voice: the tier and the run it is decided by (`run` — what the type shrinks for — is `titleGlyphWidths.spec`'s). */
const voiceOf = (title: string): {tier: number, measure: number} => {
  const {tier, measure} = nameplateFit(title);
  return {tier, measure};
};

describe('a card\'s name speaks in one voice — the nameplate\'s fit', () => {
  describe('the widest line of the best break into two', () => {
    it('two words break between them; the wider line is the measure', () => {
      expect(twoLineMeasure('Гражданские истребители')).to.equal(11);
      expect(twoLineMeasure('Металлургический завод')).to.equal(16);
      expect(twoLineMeasure('Углекислый газ с Венеры')).to.equal(12); // «Углекислый / газ с Венеры»
    });

    it('a name with no place to break is its own length', () => {
      expect(twoLineMeasure('Электрокатапульта')).to.equal(17);
      expect(twoLineMeasure('  Шахта ')).to.equal(5);
    });

    it('a hyphen is a place to break (after it); a no-break space is not — and neither is a hyphen before a DIGIT', () => {
      expect(twoLineMeasure('Antischwerkraft-Technologie')).to.equal(16); // «Antischwerkraft-» / «Technologie»
      expect(twoLineMeasure('Road Infrastructure')).to.equal(19);
      // «Формула-0» is one run for the browser: measured across the hyphen it would read 8, and stand a line long.
      expect(twoLineMeasure('Формула-0')).to.equal(9);
    });
  });

  describe('the fit: the tier and the run the type shrinks for', () => {
    it('a short name is what it was: large caps, measured by its longest word', () => {
      expect(voiceOf('Шахта')).to.deep.equal({tier: 1, measure: 5});
      expect(voiceOf('Офис на Земле')).to.deep.equal({tier: 1, measure: 5});
    });

    it('a name of up to 22 characters stays in the caps tier it had — measured by its widest LINE now', () => {
      expect(voiceOf('Металлургический завод')).to.deep.equal({tier: 2, measure: 16});
      expect(voiceOf('Электрокатапульта')).to.deep.equal({tier: 2, measure: 17});
      // Three short words: the longest WORD is 6, and the type shrunk for it alone let a narrow plate take a third line.
      expect(voiceOf('Центр физики плазмы')).to.deep.equal({tier: 2, measure: 12});
    });

    it('THE CURE: a longer name whose two lines are no wider than the caps tier already carries is CAPS', () => {
      expect(voiceOf('Гражданские истребители')).to.deep.equal({tier: 3, measure: 11});
      expect(voiceOf('Марсианский университет')).to.deep.equal({tier: 3, measure: 11});
      expect(voiceOf('Каторжные рудники на Каллисто')).to.deep.equal({tier: 3, measure: 17});
    });

    it('a name no two-line break keeps under the width falls to mixed case', () => {
      expect(voiceOf('Подводная исследовательская станция')).to.deep.equal({tier: 4, measure: 25});
      expect(voiceOf('Бактерия, перерабатывающая нитриты')).to.deep.equal({tier: 4, measure: 24});
      // A line of 19 fits the printed plate in caps — and not the plate a discount has narrowed.
      expect(voiceOf('Огромное космическое зеркало')).to.deep.equal({tier: 4, measure: 19});
    });

    it('the border is the LINE: exactly the maximum is caps, one character more is not', () => {
      const line = 'Я'.repeat(CAPS_LINE_MAX);
      expect(nameplateFit(`${line} ${line}`).tier).to.equal(3);
      expect(nameplateFit(`${line}Я ${line}`).tier).to.equal(4);
    });

    it('…and it stands where a DISCOUNTED three-tag plate can still carry caps above the floor', () => {
      // The plate's own numbers (PremiumCard.vue · tagLayout.ts · premium_card.less): 286 px wide; a cost with its
      // discount takes 84, two or three tags take 82; caps of the third tier are 0.71 em a character; the floor is 9 px.
      const room = 286 - 84 - 82;
      const perCharacterAtTheFloor = 0.71 * 9;
      expect(Math.floor(room / perCharacterAtTheFloor)).to.equal(CAPS_LINE_MAX);
      // CONTROL — the border as it first stood: a line of 20 needs more than that plate has.
      expect(20 * perCharacterAtTheFloor).to.be.greaterThan(room);
    });

    it('CONTROL — the tier by length (the bill\'s and the charter\'s, unchanged) is what split the two neighbours', () => {
      expect(titleTierFor('Металлургический завод')).to.equal(2);
      expect(titleTierFor('Гражданские истребители')).to.equal(3);
    });
  });

  describe('the census — every card name of the two shipped copies', () => {
    for (const locale of ['ru', 'en']) {
      it(`${locale}: the measure of a name is never under its longest word, and never under its best line once it may take two`, () => {
        for (const {title} of printed(locale)) {
          const fit = nameplateFit(title);
          expect(fit.measure, title).to.be.at.least(longestWordLength(title));
          if (fit.tier > 1) {
            expect(fit.measure, title).to.be.at.least(twoLineMeasure(title));
          }
        }
      });
    }

    /** The names a locale still sets in mixed case, sorted. */
    const mixed = (locale: string): Array<string> => printed(locale).filter(({title}) => nameplateFit(title).tier === 4).map(({name}) => name).sort();

    it('ru: the names left in mixed case are twenty-one — pinned by name (a new one is a decision, not a drift)', () => {
      expect(mixed('ru')).to.deep.equal([
        'Aerobraked Ammonia Asteroid', 'Aquatic Research Station', 'Aquifer Pumping', 'Archimedes Hydroponics Station', 'Extreme-Cold Fungus',
        'Forestry Mechs', 'GHG Producing Bacteria', 'Giant Solar Collector', 'Giant Space Mirror', 'Hypersensitive Silicon Chip Factory',
        'Martian Lumber Corp', 'Martian Transhipment Station', 'New Colony Planning Initiatives', 'Nitrite Reducing Bacteria', 'Political Think Tank',
        'Rad-Suits', 'Return to Abandoned Technology', 'Road Infrastructure (var. 1)', 'Road Infrastructure (var. 2)',
        'The Archaic Foundation Institute', 'Titan Manufacturing Colony',
      ]);
    });

    it('en: ten', () => {
      expect(mixed('en')).to.deep.equal([
        'Anti-desertification Techniques', 'Archimedes Hydroponics Station', 'Hypersensitive Silicon Chip Factory', 'Martian Transhipment Station',
        'New Colony Planning Initiatives', 'Return to Abandoned Technology', 'Road Infrastructure (var. 1)', 'Road Infrastructure (var. 2)',
        'The Archaic Foundation Institute', 'Titan Manufacturing Colony',
      ]);
    });

    it('CONTROL — by total length the second voice took more than a hundred names in each', () => {
      for (const locale of ['ru', 'en']) {
        expect(printed(locale).filter(({title}) => titleTierFor(title) >= 3).length, locale).to.be.greaterThan(100);
      }
    });
  });

  describe('the sheet and the face that carry the tiers', () => {
    const sheet = read('src', 'styles', 'premium_card.less');
    /** The declarations of the rule whose selector is exactly this one. */
    const ruleOf = (text: string, selector: string): string => {
      const at = text.indexOf(`\n${selector} {`);
      expect(at, `the rule «${selector}»`).to.be.greaterThan(-1);
      return text.slice(at + selector.length + 3, text.indexOf('}', at));
    };
    const caps = (rule: string): boolean => /text-transform:\s*uppercase/.test(rule);
    const tier = (n: number): string => `.pcard__title--t${n} span`;
    const nameplate = (n: number): string => `.pcard-nameplate__text.pcard__title--t${n} span`;

    it('on the project\'s nameplate t1, t2 and t3 are the plate\'s caps; t4 alone is mixed case', () => {
      expect([caps(ruleOf(sheet, tier(1))), caps(ruleOf(sheet, tier(2))), caps(ruleOf(sheet, nameplate(3))), caps(ruleOf(sheet, nameplate(4)))])
        .to.deep.equal([true, true, true, false]);
    });

    it('THE THIRD TIER\'S CAPS ARE THE NAMEPLATE\'S ALONE: the bill and the charter wear the same tier classes on titles of their own', () => {
      // The tier's own rule is what it was (their base) — no caps in it, and the mixed tier's old size.
      expect(caps(ruleOf(sheet, tier(3)))).to.equal(false);
      expect(ruleOf(sheet, tier(3))).to.contain('--pcard-title-cw: 0.63');
      expect(ruleOf(sheet, tier(4))).to.contain('--pcard-title-size: 11.2px');
      // …and the even break is the nameplate's too.
      expect(sheet).to.contain(`\n${nameplate(2)},\n${nameplate(3)},\n${nameplate(4)} {\n  text-wrap: balance;`);
      expect(sheet, 'no balance on the bare tier classes').to.not.match(/\n\.pcard__title--t[234] span[,\s][^{]*\{\s*text-wrap/);
    });

    it('the nameplate\'s rules set NO font-size — a rule of their weight would outrank the shrink-to-fit', () => {
      for (const n of [3, 4]) {
        const rule = ruleOf(sheet, nameplate(n));
        expect(rule, `t${n}`).to.not.match(/(^|[\s;])font-size:/);
        expect(rule, `t${n}: the clamp reads the variable`).to.contain('--pcard-title-size: 12.8px');
      }
      expect(ruleOf(sheet, nameplate(3))).to.contain('--pcard-title-cw: 0.71');
    });

    it('CONTROL — the third tier as it first stood (caps on the bare tier class) is told apart', () => {
      const stood = '\n.pcard__title--t3 span {\n  font-size: 12.8px; --pcard-title-size: 12.8px; --pcard-title-cw: 0.71;\n  text-transform: uppercase; letter-spacing: 0.03em;\n}\n';
      expect(caps(ruleOf(stood, tier(3)))).to.equal(true);
    });

    it('the project\'s nameplate reads the fit; the bill and the charter keep the tier by length', () => {
      const face = read('src', 'client', 'components', 'premiumCard', 'PremiumCard.vue');
      expect(face).to.contain('<div class="pcard__title pcard-nameplate__text" :class="\'pcard__title--t\' + nameplate.tier">');
      expect(face).to.match(/'--pcard-title-longest': String\(isResolution\.value \|\| isCharter\.value \? longestWordLength\(translatedTitle\.value\) : nameplate\.value\.run\)/);
      expect(face.match(/:titleTier="titleTier"/g) ?? [], 'the bill\'s and the charter\'s').to.have.length(2);
      for (const other of ['PremiumResolutionFace.vue', 'PremiumPartyFace.vue']) {
        expect(read('src', 'client', 'components', 'premiumCard', other), other).to.not.contain('pcard-nameplate__text');
      }
    });
  });
});
