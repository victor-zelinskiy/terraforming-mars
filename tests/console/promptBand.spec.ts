import {expect} from 'chai';
import {promptBandOf} from '../../src/client/console/promptBand';

/*
 * THE PAD's PROMPT BAND READS THE ONE FUNCTION (FREEZE ZERO, stage 2 ②): the surface the function names takes the
 * press and the others yield; where it names none that stands, the ladder's own order routes the press — and says so.
 */
describe('promptBand — who of the pad\'s prompt band takes a press', () => {
  // (The ladder asks its rungs in this order.)
  const LADDER = ['deckPick', 'start', 'effectDecision', 'taskHost'];

  function press(standing: ReadonlyArray<string>, word: string | (() => string)): {took: string, fellBack: Array<string>, asked: number} {
    const fellBack: Array<string> = [];
    let asked = 0;
    const stands = Object.fromEntries(LADDER.map((rung) => [rung, () => standing.includes(rung)]));
    const band = promptBandOf(stands, () => {
      asked++;
      return typeof word === 'function' ? word() : word;
    }, (w, rung) => fellBack.push(`${w}>${rung}`));
    const took = LADDER.find((rung) => band.takes(rung)) ?? '';
    return {took, fellBack, asked};
  }

  it('the surface the function names takes the press — whatever the ladder\'s order', () => {
    expect(press(['taskHost'], 'own:taskHost')).to.deep.eq({took: 'taskHost', fellBack: [], asked: 1});
    // TWO prompt surfaces stand: the order used to give it to the first; the function's word decides.
    expect(press(['start', 'taskHost'], 'own:taskHost')).to.deep.eq({took: 'taskHost', fellBack: [], asked: 1});
    expect(press(['start', 'taskHost'], 'own:start')).to.deep.eq({took: 'start', fellBack: [], asked: 1});
    expect(press(['deckPick', 'effectDecision', 'taskHost'], 'own:effectDecision').took).to.eq('effectDecision');
  });

  it('nothing of the band stands: nobody takes it, and the function is not even asked', () => {
    expect(press([], 'own:taskHost')).to.deep.eq({took: '', fellBack: [], asked: 0});
  });

  it('the function names no standing surface: the ladder\'s order routes the press, and says so', () => {
    // The owner waits / a workspace serves / nothing is asked — and a prompt surface stands all the same.
    expect(press(['start', 'taskHost'], 'held:admission')).to.deep.eq({took: 'start', fellBack: ['held:admission>start'], asked: 1});
    expect(press(['taskHost'], 'ws')).to.deep.eq({took: 'taskHost', fellBack: ['ws>taskHost'], asked: 1});
    expect(press(['taskHost'], 'free').fellBack).to.deep.eq(['free>taskHost']);
    // It names a surface that does NOT stand (or a rung that is not the band's): never a press into nothing.
    expect(press(['start'], 'own:taskHost')).to.deep.eq({took: 'start', fellBack: ['own:taskHost>start'], asked: 1});
    expect(press(['taskHost'], 'own:corpFirst')).to.deep.eq({took: 'taskHost', fellBack: ['own:corpFirst>taskHost'], asked: 1});
  });

  it('a function that throws never takes the pad away: the ladder routes, counted', () => {
    expect(press(['taskHost'], () => {
      throw new Error('a fact that could not be read');
    })).to.deep.eq({took: 'taskHost', fellBack: ['error>taskHost'], asked: 1});
  });

  it('one intent asks the function once, however many rungs stand', () => {
    const fellBack: Array<string> = [];
    let asked = 0;
    const band = promptBandOf({a: () => true, b: () => true, c: () => true}, () => {
      asked++;
      return 'own:c';
    }, (w, rung) => fellBack.push(`${w}>${rung}`));
    expect([band.takes('a'), band.takes('b'), band.takes('c')]).to.deep.eq([false, false, true]);
    expect(asked).to.eq(1);
    expect(fellBack).to.deep.eq([]);
  });

  /*
   * THE ROOTS STAND BY THEIR FRAMES (the whole e2e suite's reading, 2026-11-22: every «fallback» press was «free» →
   * the opening / the draft). Where the function names nobody that stands, the press is the player's where they
   * stand — the topmost workspace root on the stack — and that is the stack's word, not the ladder's order.
   */
  describe('where the function names nobody: the stack\'s topmost root takes the press — no fallback', () => {
    const rooted = (standing: ReadonlyArray<string>, word: string, root: string) => {
      const fellBack: Array<string> = [];
      const stands = Object.fromEntries(['deckPick', 'draft', 'externalDraw', 'start', 'taskHost'].map((rung) => [rung, () => standing.includes(rung)]));
      const band = promptBandOf(stands, () => word, (w, rung) => fellBack.push(`${w}>${rung}`), () => root);
      const took = ['deckPick', 'draft', 'externalDraw', 'start', 'taskHost'].find((rung) => band.takes(rung)) ?? '';
      return {took, fellBack};
    };

    it('nothing is asked and the opening stands: the press is the opening\'s, by the stack', () => {
      expect(rooted(['start'], 'free', 'start')).to.deep.eq({took: 'start', fellBack: []});
      expect(rooted(['start'], 'held:admission', 'start')).to.deep.eq({took: 'start', fellBack: []});
    });

    it('two roots stand: the TOPMOST takes it — the other yields, whatever the ladder\'s order', () => {
      // (The ladder asks the draft before the opening; the stack says the opening is on top.)
      expect(rooted(['draft', 'start'], 'free', 'start')).to.deep.eq({took: 'start', fellBack: []});
      expect(rooted(['draft', 'start'], 'free', 'draft')).to.deep.eq({took: 'draft', fellBack: []});
    });

    it('the function\'s own word comes first: a surface it names and that stands takes the press over any root', () => {
      expect(rooted(['deckPick', 'start'], 'own:deckPick', 'start')).to.deep.eq({took: 'deckPick', fellBack: []});
    });

    it('a root the stack names that does NOT stand (it yielded its pad) is nobody: the ladder\'s order, counted', () => {
      expect(rooted(['taskHost'], 'free', 'start')).to.deep.eq({took: 'taskHost', fellBack: ['free>taskHost']});
      expect(rooted(['draft'], 'free', '')).to.deep.eq({took: 'draft', fellBack: ['free>draft']});
    });

    it('a function that throws never reads the stack: the ladder as it was', () => {
      const fellBack: Array<string> = [];
      const band = promptBandOf({start: () => true}, () => {
        throw new Error('the facts could not be read');
      }, (w, rung) => fellBack.push(`${w}>${rung}`), () => 'start');
      expect(band.takes('start')).to.eq(true);
      expect(fellBack).to.deep.eq(['error>start']);
    });
  });

  /*
   * A SURFACE ON ITS OUTGOING BEAT (the search pass on `f3ff215547`: `free>deckPick`, all 4 fallbacks of 1 908 walks):
   * its answer is in, it serves nothing, and it stands by a fact of its own. Asked LAST: a beat may not swallow what the
   * next question's surface, or the opening under it, has to take.
   */
  describe('where neither the function nor the stack names one that stands: a surface on its outgoing beat takes the press', () => {
    const RUNGS = ['deckPick', 'draft', 'start', 'effectDecision', 'taskHost'];
    const leaving = (standing: ReadonlyArray<string>, word: string, root: string, beat: string | (() => string)) => {
      const fellBack: Array<string> = [];
      const stands = Object.fromEntries(RUNGS.map((rung) => [rung, () => standing.includes(rung)]));
      const band = promptBandOf(stands, () => word, (w, rung) => fellBack.push(`${w}>${rung}`), () => root, typeof beat === 'function' ? beat : () => beat);
      const took = RUNGS.find((rung) => band.takes(rung)) ?? '';
      return {took, fellBack};
    };

    it('nobody is named, and its cards are still flying: the press is the beat\'s — no fallback', () => {
      for (const word of ['free', 'ws', 'step', 'held:admission']) {
        expect(leaving(['deckPick'], word, '', 'deckPick'), word).to.deep.eq({took: 'deckPick', fellBack: []});
      }
      // (…and the function's word for a surface that does not stand names nobody either.)
      expect(leaving(['deckPick'], 'own:taskHost', '', 'deckPick')).to.deep.eq({took: 'deckPick', fellBack: []});
    });

    it('it swallows nothing that is somebody else\'s: a surface the function names takes the press, and so does the root', () => {
      expect(leaving(['deckPick', 'effectDecision'], 'own:effectDecision', '', 'deckPick')).to.deep.eq({took: 'effectDecision', fellBack: []});
      expect(leaving(['deckPick', 'start'], 'free', 'start', 'deckPick')).to.deep.eq({took: 'start', fellBack: []});
    });

    it('it names only ITSELF: beside another surface nobody names, the beat takes the press and the other yields', () => {
      expect(leaving(['deckPick', 'taskHost'], 'free', '', 'deckPick')).to.deep.eq({took: 'deckPick', fellBack: []});
      expect(leaving(['draft', 'taskHost'], 'free', '', 'taskHost')).to.deep.eq({took: 'taskHost', fellBack: []});
    });

    it('a beat that does not stand, or whose fact cannot be read, is nobody: the ladder\'s order, counted', () => {
      expect(leaving(['taskHost'], 'free', '', 'deckPick')).to.deep.eq({took: 'taskHost', fellBack: ['free>taskHost']});
      expect(leaving(['deckPick'], 'free', '', () => {
        throw new Error('a fact that could not be read');
      })).to.deep.eq({took: 'deckPick', fellBack: ['free>deckPick']});
      expect(leaving(['deckPick'], 'free', '', ''), 'a surface that stands and is on no beat is still counted').to.deep.eq({took: 'deckPick', fellBack: ['free>deckPick']});
    });

    it('a function that throws reads no beat either: the ladder as it was, counted', () => {
      const fellBack: Array<string> = [];
      const band = promptBandOf({deckPick: () => true}, () => {
        throw new Error('the facts could not be read');
      }, (w, rung) => fellBack.push(`${w}>${rung}`), () => '', () => 'deckPick');
      expect(band.takes('deckPick')).to.eq(true);
      expect(fellBack).to.deep.eq(['error>deckPick']);
    });
  });
});
