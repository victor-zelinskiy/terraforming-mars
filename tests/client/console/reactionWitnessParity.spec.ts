import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {
  clearDeclaredReactors, noteReactorRising, noteReactorSettling, reactionIdentitySnapshot, reactionIdentityVerdicts, resetReactionIdentity,
} from '@/client/console/cardReaction/reactionIdentity';
import {liftInPlace, settleInPlace} from '@/client/console/cardReaction/reactorPlaces';
import {armReactionWitness} from '../../e2e/reactionWitness';

/*
 * ONE LAW, TWO READERS (FREEZE ZERO · stage 8 — CI's game 599). The identity of a rise is read twice: by the product's
 * sentinel (`reactionIdentityVerdicts`, said out loud after every step of a chain) and by the e2e witness
 * (`tests/e2e/reactionWitness.ts` — the same five rules, serialized into every document the page loads and run against
 * `__conReady().reaction`). A rule loosened in one of them alone is a check that got weaker where nobody looks: the
 * witness's own copy of the settling excuse once took a mutation past every committed spec. Here the witness's reader is
 * the one the page runs — the source `armReactionWitness` hands the recorder, rebuilt the way the page rebuilds it — and
 * both readers read ONE table of states, each with the verdicts it must give.
 */
type WitnessReading = {verdicts: Array<[string, string, string]>};

/** The witness's page half, exactly as the page gets it: the reader's source handed to the recorder's init script. */
async function witnessReader(): Promise<() => WitnessReading> {
  let src = '';
  const page = {
    exposeBinding: async () => undefined,
    addInitScript: async (_install: unknown, arg: {src: string}) => {
      src = arg.src;
    },
    evaluate: async () => Date.now(),
  };
  await armReactionWitness(page as never);
  expect(src, 'the witness hands its reader to the recorder').to.include('data-reaction-lifted');
  return new Function(`return (${src});`)() as () => WitnessReading;
}

const X = CardName.POSEIDON;
const Y = CardName.PETS;

describe('the reaction witness and the sentinel read ONE law — the same verdicts on every state', () => {
  let reader: () => WitnessReading;
  let root: HTMLElement;
  const hadConReady = Object.prototype.hasOwnProperty.call(window, '__conReady');
  const win = window as unknown as {__conReady?: () => unknown};
  const previous = win.__conReady;

  before(async () => {
    reader = await witnessReader();
    win.__conReady = () => ({reaction: reactionIdentitySnapshot()});
  });
  after(() => {
    if (hadConReady) {
      win.__conReady = previous;
    } else {
      delete win.__conReady;
    }
  });
  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
    gsap.globalTimeline.pause(); // every tween stands until the row ends it
  });
  afterEach(() => {
    gsap.globalTimeline.getChildren(true, true, true).forEach((tween) => tween.kill());
    gsap.globalTimeline.resume();
    root.remove();
    resetReactionIdentity();
  });

  const faceOf = (attr: string, card: string): HTMLElement => {
    const el = document.createElement('div');
    el.setAttribute(attr, card);
    root.appendChild(el);
    return el;
  };
  const layerFace = (key: string, card: string, left = 100): HTMLElement => {
    const el = document.createElement('div');
    el.className = 'con-reaction__face';
    el.setAttribute('data-reaction-key', key);
    el.setAttribute('data-reaction-card', card);
    el.style.opacity = '1';
    el.getBoundingClientRect = () => ({left, top: 100, width: 320, height: 460, right: left + 320, bottom: 560, x: left, y: 100, toJSON: () => ({})}) as DOMRect;
    root.appendChild(el);
    return el;
  };
  const ended = (el: HTMLElement): void => {
    gsap.getTweensOf(el).forEach((tween) => tween.progress(1));
  };
  /** A reactor of `card` risen in its place on `el` and lifted to the end of its lift. */
  const risenInPlace = (key: string, card: string, el: HTMLElement): void => {
    noteReactorRising({key, seq: 599, card: card as CardName, via: 'place'});
    void liftInPlace(el);
    ended(el);
  };
  /** …then handed to its place's settle (in flight), and the cut's half: the standing reactors dropped. */
  const settlingUnderCut = (key: string, card: string, el: HTMLElement): void => {
    risenInPlace(key, card, el);
    void noteReactorSettling(key, settleInPlace(el));
    clearDeclaredReactors();
  };

  const rows: Array<{state: string, set: () => void, verdicts: Array<string>}> = [
    {state: 'a face the cut is settling (its declaration handed over)', verdicts: [], set: () => {
      settlingUnderCut('k1', X, faceOf('data-reaction-home', X));
    }},
    {state: 'a face lifted under a standing declaration of its card', verdicts: [], set: () => {
      risenInPlace('k1', X, faceOf('data-reaction-home', X));
    }},
    {state: 'a fresh undeclared lift', verdicts: [`foreign-face:${X}`], set: () => {
      void liftInPlace(faceOf('data-reaction-home', X));
    }},
    {state: 'a face of ANOTHER card wearing a settle while one card\'s settle is declared', verdicts: [`foreign-face:${Y}`], set: () => {
      settlingUnderCut('k1', X, faceOf('data-reaction-home', X));
      const other = faceOf('data-played-key', Y);
      void liftInPlace(other);
      void settleInPlace(other);
    }},
    {state: 'a settle that never came (the place\'s settle hangs and never touches the face)', verdicts: [`foreign-face:${X}`], set: () => {
      risenInPlace('k1', X, faceOf('data-reaction-home', X));
      void noteReactorSettling('k1', new Promise<void>(() => {}));
      clearDeclaredReactors();
    }},
    {state: 'a settle of ANOTHER face (the place settled an element it never lifted)', verdicts: [`foreign-face:${X}`], set: () => {
      risenInPlace('k1', X, faceOf('data-reaction-home', X));
      void noteReactorSettling('k1', settleInPlace(faceOf('data-composer-card', X)));
      clearDeclaredReactors();
    }},
    {state: 'a SECOND face of the card wearing the settle mark without the key, while the card\'s settle is declared', verdicts: [`foreign-face:${X}`], set: () => {
      settlingUnderCut('k1', X, faceOf('data-reaction-home', X));
      faceOf('data-played-key', X).setAttribute('data-reaction-lifted', 'settling');
    }},
    {state: 'a SECOND face of the card settling with no hand-over, while the card\'s settle is declared', verdicts: [`foreign-face:${X}`], set: () => {
      settlingUnderCut('k1', X, faceOf('data-reaction-home', X));
      const other = faceOf('data-played-key', X);
      void liftInPlace(other);
      void settleInPlace(other);
    }},
    {state: 'the hand-over of a place that settled NOTHING while another face of the card settles undeclared', verdicts: [`foreign-face:${X}`], set: () => {
      const other = faceOf('data-played-key', X);
      void liftInPlace(other);
      void settleInPlace(other);
      noteReactorRising({key: 'k9', seq: 9, card: X, via: 'place'});
      void noteReactorSettling('k9', Promise.resolve());
    }},
    {state: 'a settle DROPPED without its callbacks (removed from its timeline)', verdicts: [`foreign-face:${X}`], set: () => {
      const face = faceOf('data-reaction-home', X);
      settlingUnderCut('k1', X, face);
      gsap.globalTimeline.remove(gsap.getTweensOf(face)[0]);
    }},
    {state: 'a settle DROPPED without its callbacks (paused)', verdicts: [`foreign-face:${X}`], set: () => {
      const face = faceOf('data-reaction-home', X);
      settlingUnderCut('k1', X, face);
      gsap.getTweensOf(face)[0].pause();
    }},
    {state: 'a KILLED settle (its mark, its declaration and its lift end with it)', verdicts: [], set: () => {
      const face = faceOf('data-reaction-home', X);
      settlingUnderCut('k1', X, face);
      gsap.killTweensOf(face);
    }},
    {state: 'a settling face that starts to SHOW another card', verdicts: [`foreign-face:${Y}`], set: () => {
      const face = faceOf('data-played-key', X);
      settlingUnderCut('k1', X, face);
      face.setAttribute('data-played-face', Y);
    }},
    {state: 'a declared seated face, and an undeclared one beside it', verdicts: [`foreign-face:${Y}`], set: () => {
      layerFace('7:1', X, 100);
      noteReactorRising({key: '7:1', seq: 7, card: X, via: 'seat'});
      layerFace('8:1', Y, 900);
    }},
    {state: 'one card lifted in its place AND seated in the layer', verdicts: [`two-instances:${X}`], set: () => {
      risenInPlace('k1', X, faceOf('data-reaction-home', X));
      layerFace('7:1', X);
      noteReactorRising({key: '7:1', seq: 7, card: X, via: 'seat'});
    }},
    {state: 'a face settling (declared) while the same card is seated in the layer', verdicts: [`two-instances:${X}`], set: () => {
      settlingUnderCut('k1', X, faceOf('data-reaction-home', X));
      layerFace('7:1', X);
      noteReactorRising({key: '7:1', seq: 7, card: X, via: 'seat'});
    }},
    {state: 'two declared seated faces stacked in one box', verdicts: [`stacked-faces:${X}+${Y}`], set: () => {
      layerFace('7:1', X, 100);
      layerFace('8:1', Y, 160);
      noteReactorRising({key: '7:1', seq: 7, card: X, via: 'seat'});
      noteReactorRising({key: '8:1', seq: 8, card: Y, via: 'seat'});
    }},
    {state: 'a warm face painted', verdicts: [`warm-painted:${X}`], set: () => {
      const warm = layerFace('warm:7:1', X);
      warm.removeAttribute('data-reaction-card');
      warm.setAttribute('data-reaction-warm', X);
    }},
    {state: 'a lift that carries another card\'s face', verdicts: [`lift-carries-another:${X}`], set: () => {
      const wrap = faceOf('data-played-key', X);
      const under = document.createElement('div');
      under.setAttribute('data-played-key', Y);
      wrap.appendChild(under);
      risenInPlace('k1', X, wrap);
    }},
  ];

  const norm = (list: ReadonlyArray<string>): Array<string> => [...new Set(list)].sort();

  for (const row of rows) {
    it(`${row.state} — both readers: ${row.verdicts.length === 0 ? 'no verdict' : row.verdicts.join(', ')}`, () => {
      row.set();
      const sentinel = norm(reactionIdentityVerdicts(document).map((v) => `${v.kind}:${v.card}`));
      const witness = norm(reader().verdicts.map(([kind, card]) => `${kind}:${card}`));
      expect(sentinel, 'the sentinel').deep.eq(norm(row.verdicts));
      expect(witness, 'the witness (its page half, as the page runs it)').deep.eq(norm(row.verdicts));
    });
  }

  it('the table is the law\'s, not a sample of it: every negative control is in it, and every verdict kind the settle can be read under', () => {
    const states = rows.map((r) => r.state).join('\n');
    for (const must of ['fresh undeclared lift', 'ANOTHER card', 'never came', 'ANOTHER face', 'without the key', 'no hand-over', 'settled NOTHING', 'DROPPED', 'KILLED']) {
      expect(states, must).to.include(must);
    }
  });
});
