import {expect} from 'chai';
import {gsap} from 'gsap';
import {CardName} from '@/common/cards/CardName';
import {
  checkReactionIdentity, clearDeclaredReactors, declaredReactors, noteReactorRising, noteReactorSettled, noteReactorSettling, reactionIdentitySnapshot,
  reactionIdentityVerdicts, resetReactionIdentity,
} from '@/client/console/cardReaction/reactionIdentity';
import {liftInPlace, settleInPlace} from '@/client/console/cardReaction/reactorPlaces';
import {leaveConsoleSession} from '@/client/console/session/consoleSession';

/**
 * «ПОДНИМАЕТСЯ ТОЛЬКО ТА КАРТА, ЧТО СРАБОТАЛА» (P82 Special Permit's polish, the owner's report of 2026-10-31): the
 * identity of a rise is read off the live DOM against the director's DECLARATION — five verdicts, each named with its
 * card: a foreign face, two faces stacked in one box, a lift that moves another card, one card in two places, a warm
 * face painted. A pure read: nothing moves.
 */
describe('reactionIdentity — every face that moves is one the chain declared', () => {
  let root: HTMLElement;
  const box = (el: HTMLElement, rect: {left: number, top: number, width: number, height: number}) => {
    el.getBoundingClientRect = () => ({
      ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}),
    }) as DOMRect;
  };
  const layerFace = (key: string, card: string, rect = {left: 100, top: 100, width: 320, height: 460}, warm = false): HTMLElement => {
    const el = document.createElement('div');
    el.className = 'con-reaction__face';
    el.setAttribute('data-reaction-key', key);
    el.setAttribute(warm ? 'data-reaction-warm' : 'data-reaction-card', card);
    el.style.opacity = '1';
    el.style.visibility = 'visible';
    box(el, rect);
    root.appendChild(el);
    return el;
  };

  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
  });
  afterEach(() => {
    root.remove();
    resetReactionIdentity();
  });

  it('a declared seated face is no verdict; the same face undeclared is a FOREIGN face, named', () => {
    layerFace('7:1', CardName.DECOMPOSERS);
    noteReactorRising({key: '7:1', seq: 7, card: CardName.DECOMPOSERS, via: 'seat'});
    expect(reactionIdentityVerdicts(document)).deep.eq([]);
    noteReactorSettled('7:1');
    expect(reactionIdentityVerdicts(document).map((v) => `${v.kind}:${v.card}`)).deep.eq([`foreign-face:${CardName.DECOMPOSERS}`]);
  });

  it('a face at opacity ≤ .05 or hidden is not painted — no verdict (a rise that has not begun, a receded face)', () => {
    const el = layerFace('1:1', CardName.PETS);
    el.style.opacity = '0.002';
    expect(reactionIdentityVerdicts(document)).deep.eq([]);
    el.style.opacity = '1';
    el.style.visibility = 'hidden';
    expect(reactionIdentityVerdicts(document)).deep.eq([]);
  });

  it('a WARM face painted is named; two declared faces overlapping more than a fifth are STACKED', () => {
    layerFace('warm:3:1', CardName.ARKLIGHT, undefined, true);
    layerFace('4:1', CardName.DECOMPOSERS, {left: 100, top: 100, width: 320, height: 460});
    layerFace('5:1', CardName.MEDIA_GROUP, {left: 200, top: 120, width: 320, height: 460});
    noteReactorRising({key: '4:1', seq: 4, card: CardName.DECOMPOSERS, via: 'seat'});
    noteReactorRising({key: '5:1', seq: 5, card: CardName.MEDIA_GROUP, via: 'seat'});
    expect(reactionIdentityVerdicts(document).map((v) => v.kind).sort()).deep.eq(['stacked-faces', 'warm-painted']);
  });

  it('a LIFT that moves another card\'s face is named; one card lifted AND painted in the layer is TWO INSTANCES', () => {
    const wrap = document.createElement('div');
    wrap.setAttribute('data-played-key', CardName.PETS);
    wrap.setAttribute('data-reaction-lifted', '1');
    const under = document.createElement('div');
    under.setAttribute('data-played-key', CardName.DECOMPOSERS);
    wrap.appendChild(under);
    root.appendChild(wrap);
    noteReactorRising({key: '9:1', seq: 9, card: CardName.PETS, via: 'place'});
    expect(reactionIdentityVerdicts(document).map((v) => `${v.kind}:${v.card}`)).deep.eq([`lift-carries-another:${CardName.PETS}`]);
    layerFace('9:2', CardName.PETS);
    noteReactorRising({key: '9:2', seq: 9, card: CardName.PETS, via: 'seat'});
    expect(reactionIdentityVerdicts(document).map((v) => v.kind)).to.include('two-instances');
  });

  it('a lifted face no rise declared is FOREIGN; the sentinel says it out loud ONCE per step', () => {
    const lifted = document.createElement('div');
    lifted.setAttribute('data-composer-card', CardName.TARDIGRADES);
    lifted.setAttribute('data-reaction-lifted', '1');
    root.appendChild(lifted);
    const warn = console.warn;
    const said: Array<string> = [];
    console.warn = (...args: Array<unknown>) => said.push(args.join(' '));
    try {
      checkReactionIdentity('rise:x');
      checkReactionIdentity('rise:x');
    } finally {
      console.warn = warn;
    }
    expect(said).to.have.lengthOf(1);
    expect(said[0]).to.include('[reaction-identity] foreign face — foreign-face: Tardigrades at rise:x');
  });

  /*
   * THE DECLARATION OF A LIFT ENDS WITH ITS SETTLE (LAW C — CI's game 599, #199: `foreign-face:Poseidon×2 … a face lifted
   * in its place that no rise of the chain declared`). A settle of a place hands the reactor's declaration over: it is the
   * SETTLE's from then — a cut drops the chain's standing reactors and leaves it — and it ends with that settle, by its
   * EVENTS: the settle's end (completed or killed), the face leaving, a settle that never came. It excuses only a face
   * that visibly wears the settle; every other lift is read as before.
   */
  describe('a settle carries its declaration — to its own end, never past it', () => {
    const POSEIDON = CardName.POSEIDON;
    const KEY = '599:1';
    let face: HTMLElement;
    const verdicts = (): Array<string> => reactionIdentityVerdicts(document).map((v) => `${v.kind}:${v.card}`);
    const riseInPlace = (): void => {
      noteReactorRising({key: KEY, seq: 599, card: POSEIDON, via: 'place'});
      void liftInPlace(face);
    };
    beforeEach(() => {
      face = document.createElement('div');
      face.setAttribute('data-reaction-home', POSEIDON);
      root.appendChild(face);
      gsap.globalTimeline.pause(); // every tween here stands until the spec ends it
    });
    afterEach(() => {
      gsap.killTweensOf(face);
      gsap.globalTimeline.resume();
    });

    it('the cut drops the standing reactors and LEAVES a face it is settling: declared as settling, no verdict — and the settle\'s end takes the declaration with the mark', async () => {
      riseInPlace();
      const settle = settleInPlace(face);
      void noteReactorSettling(KEY, settle);
      clearDeclaredReactors(); // the cut's synchronous half
      expect(face.getAttribute('data-reaction-lifted'), 'the face wears its settle').eq('settling');
      expect(verdicts(), 'a face coming down under its settle is the chain\'s').deep.eq([]);
      expect(reactionIdentitySnapshot().declared, 'the witness reads it as settling').deep.eq([{key: KEY, seq: 599, card: POSEIDON, via: 'place', settling: true}]);
      gsap.getTweensOf(face).forEach((tween) => tween.progress(1)); // the settle's own end
      expect(face.hasAttribute('data-reaction-lifted'), 'the mark leaves with the settle').eq(false);
      expect(declaredReactors(), 'the declaration with it').deep.eq([]);
      await settle;
      face.setAttribute('data-reaction-lifted', '1');
      expect(verdicts(), 'a lift nobody declared after the settle is foreign').deep.eq([`foreign-face:${POSEIDON}`]);
    });

    it('NEGATIVE CONTROL — a settling declaration excuses only a face that wears the settle: another lift of the same card (no settle) is FOREIGN', () => {
      riseInPlace();
      void noteReactorSettling(KEY, settleInPlace(face));
      clearDeclaredReactors();
      const other = document.createElement('div');
      other.setAttribute('data-played-key', POSEIDON);
      other.setAttribute('data-reaction-lifted', '1');
      root.appendChild(other);
      expect(verdicts(), 'the settling face is excused, the other lift is not').deep.eq([`foreign-face:${POSEIDON}`]);
      // …and neither is a STANDING reactor of another card a cover for it.
      noteReactorRising({key: '7:1', seq: 7, card: CardName.PETS, via: 'place'});
      expect(verdicts()).deep.eq([`foreign-face:${POSEIDON}`]);
    });

    it('BOUNDED BY ITS EVENT — a KILLED settle ends its declaration at once (its `onInterrupt` takes the mark off); so does the face LEAVING the document', () => {
      riseInPlace();
      void noteReactorSettling(KEY, settleInPlace(face));
      clearDeclaredReactors();
      expect(declaredReactors().map((d) => d.card)).deep.eq([POSEIDON]);
      gsap.killTweensOf(face);
      expect(face.hasAttribute('data-reaction-lifted'), 'killed: the mark is off').eq(false);
      expect(declaredReactors(), 'killed: nothing declared').deep.eq([]);
      // The face leaving mid-settle.
      noteReactorRising({key: '599:2', seq: 599, card: POSEIDON, via: 'place'});
      void liftInPlace(face);
      void noteReactorSettling('599:2', settleInPlace(face));
      clearDeclaredReactors();
      expect(declaredReactors().map((d) => d.card)).deep.eq([POSEIDON]);
      face.remove();
      expect(declaredReactors(), 'the face left: nothing declared').deep.eq([]);
    });

    it('NO LEAK — a settle that never comes (a place whose settle hangs and never touches the face) or that settled ANOTHER face leaves nothing declared: the lift it left is FOREIGN', async () => {
      riseInPlace();
      void noteReactorSettling(KEY, new Promise<void>(() => {}));
      clearDeclaredReactors();
      expect(face.getAttribute('data-reaction-lifted'), 'the lift no settle carries').eq('1');
      expect(declaredReactors(), 'a hanging settle declares nothing').deep.eq([]);
      expect(verdicts(), 'the lift it left is caught').deep.eq([`foreign-face:${POSEIDON}`]);
      // A place that settled another face: its settle ends, the lifted one stays — caught.
      const elsewhere = document.createElement('div');
      root.appendChild(elsewhere);
      noteReactorRising({key: '599:3', seq: 599, card: POSEIDON, via: 'place'});
      const another = noteReactorSettling('599:3', settleInPlace(elsewhere));
      expect(declaredReactors(), 'the place settles another face: nothing of this card is declared').deep.eq([]);
      gsap.getTweensOf(elsewhere).forEach((tween) => tween.progress(1));
      await another;
      expect(declaredReactors()).deep.eq([]);
      expect(verdicts(), 'the lift it left is caught').deep.eq([`foreign-face:${POSEIDON}`]);
    });

    for (const end of ['completed', 'killed'] as const) {
      it(`a settle that ENDED (${end}) never comes back as a declaration — the same face lifted and settled again IN THE SAME TURN, with nobody handing it over, is foreign`, () => {
        riseInPlace();
        void noteReactorSettling(KEY, settleInPlace(face));
        if (end === 'completed') {
          gsap.getTweensOf(face).forEach((tween) => tween.progress(1));
        } else {
          gsap.killTweensOf(face);
        }
        // No turn passes, nothing is read: the same face lifted and settling again — no rise, no hand-over.
        void liftInPlace(face);
        void settleInPlace(face);
        expect(face.getAttribute('data-reaction-lifted')).eq('settling');
        expect(declaredReactors(), 'the old declaration ended with its own settle, in the call that ended it').deep.eq([]);
        expect(verdicts()).deep.eq([`foreign-face:${POSEIDON}`]);
      });
    }

    it('a reactor whose place shows no settling face (a host whose emergence wears no lift — the receiving stage) is let go at once; a SEATED reactor is never a settle\'s', () => {
      noteReactorRising({key: KEY, seq: 599, card: POSEIDON, via: 'place'});
      void noteReactorSettling(KEY, new Promise<void>(() => {}));
      expect(declaredReactors(), 'nothing lifted, nothing settling').deep.eq([]);
      noteReactorRising({key: '8:1', seq: 8, card: CardName.PETS, via: 'seat'});
      void noteReactorSettling('8:1', Promise.resolve());
      expect(declaredReactors()).deep.eq([]);
    });

    it('the game screen\'s end takes every declaration — the standing ones and the settling ones', () => {
      riseInPlace();
      void noteReactorSettling(KEY, settleInPlace(face));
      noteReactorRising({key: '9:1', seq: 9, card: CardName.PETS, via: 'seat'});
      expect(declaredReactors().length).eq(2);
      leaveConsoleSession(); // the declared module states' one pass
      expect(declaredReactors(), 'nothing outlives the session').deep.eq([]);
    });

    it('noteReactorSettled lets a settling declaration go too', () => {
      riseInPlace();
      void noteReactorSettling(KEY, settleInPlace(face));
      noteReactorSettled(KEY);
      expect(declaredReactors()).deep.eq([]);
    });

    /*
     * THE EXCUSE IS PER FACE, NEVER PER CARD. A settling declaration covers the ONE face its own settle marked — the
     * hand-over adopts what the settle it was handed marked, and both readers excuse a face only by the declaration's
     * key stamped on it (`data-reaction-settle-key`). Another face of the same card wearing a settle nobody handed over
     * (a stranded-lift settle, a mark written by hand) is read as before the law: a lift no rise declared.
     */
    const anotherFace = (): HTMLElement => {
      const el = document.createElement('div');
      el.setAttribute('data-played-key', POSEIDON);
      root.appendChild(el);
      return el;
    };
    const liftEnded = (el: HTMLElement): void => {
      gsap.getTweensOf(el).forEach((tween) => tween.progress(1));
    };

    it('NEGATIVE CONTROL — the hand-over of a place that settled NOTHING adopts no face, even while another face of its card wears a settle nobody handed over', () => {
      const other = anotherFace();
      void liftInPlace(other);
      void settleInPlace(other); // a settle no hand-over carries (a stranded lift coming down)
      expect(verdicts(), 'a settle nobody handed over is a lift no rise declared').deep.eq([`foreign-face:${POSEIDON}`]);
      noteReactorRising({key: KEY, seq: 599, card: POSEIDON, via: 'place'}); // a reactor whose place lifted nothing
      void noteReactorSettling(KEY, Promise.resolve());
      expect(declaredReactors(), 'nothing declared: its place settled nothing').deep.eq([]);
      expect(verdicts(), 'the other face is still foreign').deep.eq([`foreign-face:${POSEIDON}`]);
      gsap.killTweensOf(other);
    });

    it('NEGATIVE CONTROL — while one declared settle of the card runs, a SECOND face of the card settling with no hand-over, or wearing the settle mark without its key, is FOREIGN', () => {
      riseInPlace();
      void noteReactorSettling(KEY, settleInPlace(face));
      clearDeclaredReactors();
      const other = anotherFace();
      void liftInPlace(other);
      expect(verdicts(), 'a lift of the card nobody declared').deep.eq([`foreign-face:${POSEIDON}`]);
      void settleInPlace(other);
      expect(other.getAttribute('data-reaction-lifted'), 'the other face wears a settle').eq('settling');
      expect(verdicts(), 'a settle no hand-over adopted is not covered by the declaration of another face').deep.eq([`foreign-face:${POSEIDON}`]);
      gsap.killTweensOf(other);
      const marked = anotherFace();
      marked.setAttribute('data-reaction-lifted', 'settling');
      expect(verdicts(), 'the settle mark with no key of a settling declaration').deep.eq([`foreign-face:${POSEIDON}`]);
      expect(declaredReactors().map((d) => d.card), 'the declared settle itself stands').deep.eq([POSEIDON]);
    });

    for (const drop of ['removed from its timeline', 'its timeline cleared', 'paused'] as const) {
      it(`TRUE BY CONSTRUCTION — a settle ${drop} WITHOUT its callbacks excuses nothing: the face still lifted is a lift no settle carries, and nothing is declared`, () => {
        riseInPlace();
        liftEnded(face);
        void noteReactorSettling(KEY, settleInPlace(face));
        clearDeclaredReactors();
        expect(declaredReactors().map((d) => d.card), 'settling').deep.eq([POSEIDON]);
        const tween = gsap.getTweensOf(face)[0];
        if (drop === 'removed from its timeline') {
          gsap.globalTimeline.remove(tween);
        } else if (drop === 'its timeline cleared') {
          gsap.globalTimeline.clear();
        } else {
          tween.pause();
        }
        expect(face.getAttribute('data-reaction-lifted'), 'the mark stays — no callback took it').eq('settling');
        expect(declaredReactors(), 'a settle that no longer runs declares nothing').deep.eq([]);
        expect(verdicts(), 'the face it left lifted is caught').deep.eq([`foreign-face:${POSEIDON}`]);
      });
    }

    it('A KILLED SETTLE LEAVES NO LIFT — killed with nobody to continue it, the face comes to rest with its mark: never lifted and unmarked', () => {
      riseInPlace();
      liftEnded(face);
      expect(gsap.getProperty(face, 'scale'), 'lifted').eq(1.05);
      void noteReactorSettling(KEY, settleInPlace(face));
      gsap.killTweensOf(face); // somebody else's kill (an unmount, a motion of its own)
      expect(face.hasAttribute('data-reaction-lifted'), 'the mark is off').eq(false);
      expect(gsap.getProperty(face, 'scale'), 'and so is the lift — at rest').eq(1);
      expect(gsap.getProperty(face, 'y')).eq(0);
      expect(declaredReactors()).deep.eq([]);
    });

    it('a settle killed by a NEW LIFT hands its pose on (no jump to rest); a settle RESTARTED on a face mid-settle still wears its mark and carries the declaration it is handed', () => {
      riseInPlace();
      liftEnded(face);
      void noteReactorSettling(KEY, settleInPlace(face));
      gsap.getTweensOf(face).forEach((tween) => tween.progress(0.5));
      const midway = Number(gsap.getProperty(face, 'scale'));
      expect(midway, 'mid-settle').to.be.within(1.001, 1.049);
      noteReactorRising({key: '599:2', seq: 599, card: POSEIDON, via: 'place'});
      void liftInPlace(face);
      expect(Number(gsap.getProperty(face, 'scale')), 'the lift starts where the settle was').to.be.closeTo(midway, 1e-6);
      expect(face.getAttribute('data-reaction-lifted')).eq('1');
      expect(face.hasAttribute('data-reaction-settle-key'), 'a lift is no settle\'s').eq(false);
      liftEnded(face);
      // Two reactors of the card in one face, both settled by one cut: the second settle kills the first.
      noteReactorRising({key: '599:3', seq: 599, card: POSEIDON, via: 'place'});
      void noteReactorSettling('599:2', settleInPlace(face));
      void noteReactorSettling('599:3', settleInPlace(face));
      clearDeclaredReactors();
      expect(face.getAttribute('data-reaction-lifted'), 'the restarted settle wears its mark').eq('settling');
      expect(reactionIdentitySnapshot().declared.map((d) => d.key), 'the declaration of the settle that runs').deep.eq(['599:3']);
      expect(verdicts()).deep.eq([]);
      liftEnded(face);
      expect(face.hasAttribute('data-reaction-lifted')).eq(false);
      expect(gsap.getProperty(face, 'scale')).eq(1);
      expect(declaredReactors()).deep.eq([]);
    });
  });
});
