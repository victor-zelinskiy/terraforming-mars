import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';

/*
 * A FACE DRAWN WITHOUT ITS CARD'S MODEL PRINTS A FRESH CARD — «0» on a capsule that holds eight. That is right for a card
 * of a deck, a hand, a discard or a journal, and a lie for one lying on somebody's table. So every host that draws the
 * lite face without `:card` is NAMED here with the reason its card carries nothing; a new one states its own, or passes
 * the model.
 */
const ROOT = path.resolve(__dirname, '../../src/client');
const FRESH: Record<string, string> = {
  'ConsoleActionComposer.vue': 'a card a deck check or a pick turns up — it lies on no table yet',
  'ConsoleArmedEffectsSection.vue': 'an effect armed by a card the next play spends — the caption under it says what it does',
  'ConsoleHandDeliveryLayer.vue': 'a card on its way into the hand',
  'ConsoleRevealOverlay.vue': 'a card the deck turned up',
  'ConsoleBoardCardBonusLayer.vue': 'a card drawn from a cell',
  'ConsoleCardDiscardLayer.vue': 'a card on its way to the discard',
  'ConsoleColonyTradeLayer.vue': 'a card the trade draws',
  'ConsoleDeckDrawLayer.vue': 'a card the deck deals',
  'ConsoleDeckPickLayer.vue': 'a card the deck offers',
  'ConsolePatentSaleLayer.vue': 'a card sold out of the hand',
  'ConsoleWildChoiceStep.vue': 'the fallback beside the branch that passes the model',
  'ConsolePlayedCardLite.vue': 'the fallback beside the branch that passes the model',
  'ConsolePlayedHeroLayer.vue': 'a card flying out of the hand to its first place on the table',
  'JournalCardFan.vue': 'cards a line of the journal names',
};

function vueFiles(dir: string): Array<string> {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) =>
    e.isDirectory() ? vueFiles(path.join(dir, e.name)) : e.name.endsWith('.vue') ? [path.join(dir, e.name)] : []);
}
/** The lite faces of a template that name no model. */
export function facesWithoutModel(source: string): number {
  return Array.from(source.matchAll(/<ConsoleCardFaceLite\b[^>]*>/g)).filter((m) => !/\s:card=/.test(m[0])).length;
}

describe('a face drawn without its card\'s model — only where the card carries nothing', () => {
  it('the reader tells a face with a model from one without', () => {
    expect(facesWithoutModel('<ConsoleCardFaceLite :name="a" />')).to.eq(1);
    expect(facesWithoutModel('<ConsoleCardFaceLite v-if="x"\n  :name="a" :card="m" />')).to.eq(0);
  });
  it('every host without a model is named with its reason — and every name still has such a face', () => {
    const found = new Set(vueFiles(ROOT).filter((f) => facesWithoutModel(fs.readFileSync(f, 'utf8')) > 0).map((f) => path.basename(f)));
    expect(Array.from(found).filter((f) => FRESH[f] === undefined), 'pass `:card` — the card lies on a table and its capsule would print 0').to.deep.eq([]);
    expect(Object.keys(FRESH).filter((f) => !found.has(f)), 'no such face is left here — drop the row').to.deep.eq([]);
  });
});
