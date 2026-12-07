import {expect} from 'chai';
import {gsap} from 'gsap';
import {flushPromises} from '@vue/test-utils';
import {CardName} from '@/common/cards/CardName';
import {
  cardReactionState, dropWarmFacesOf, dropWarmReactors, registerCardReactionStage, riseReactor, seatReactor, unseatAllReactors, warmReactorFaces,
} from '@/client/console/cardReaction/cardReactionStage';
import {createManualClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {FlowScope, waitTable} from '@/client/console/kernel/flowScope';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/**
 * A RISE STARTS ON A PAINTED FACE (iteration 3 — the Steam Deck's one-frame rise): the faces a chain will rise are
 * WARMED at the seed — mounted hidden in the layer — and the rise TAKES THE WARM FACE OVER with the same key, so the
 * element the browser already laid out is the one that tweens; a face nobody rose is dropped when the chain ends.
 */
describe('cardReactionStage — warm faces and their take-over', () => {
  const els = new Map<string, HTMLElement>();
  let unregister: (() => void) | undefined;
  const seat = {left: 100, top: 100, width: 320, height: 460};

  beforeEach(() => {
    unregister = registerCardReactionStage({
      faceEl: (key) => {
        if (!els.has(key)) {
          const el = document.createElement('div');
          el.setAttribute('data-key', key);
          document.body.appendChild(el);
          els.set(key, el);
        }
        return els.get(key) ?? null;
      },
      stageRect: () => ({left: 0, top: 0, width: 1920, height: 1080}),
    });
  });
  afterEach(() => {
    unregister?.();
    unseatAllReactors();
    els.forEach((el) => el.remove());
    els.clear();
  });

  it('warms a face once per card, hidden; the rise takes it over under the SAME key (no remount); the rest are dropped', async () => {
    warmReactorFaces([{name: CardName.THARSIS_REPUBLIC}, {name: CardName.PETS}], seat);
    warmReactorFaces([{name: CardName.THARSIS_REPUBLIC}], seat);
    expect(cardReactionState.faces.filter((f) => f.warm === true).map((f) => f.name)).deep.eq([CardName.THARSIS_REPUBLIC, CardName.PETS]);
    const warmKey = cardReactionState.faces.find((f) => f.name === CardName.THARSIS_REPUBLIC)?.key;
    expect(warmKey).to.match(/^warm:/);

    const seated = await seatReactor({key: 'live:1', name: CardName.THARSIS_REPUBLIC, seat: {...seat, left: 700}});
    expect(seated?.key, 'the warm face is taken over, its key kept').eq(warmKey);
    const face = cardReactionState.faces.find((f) => f.key === warmKey);
    expect(face?.warm, 'no longer warm').is.false;
    expect(face?.seat.left, 'the seat is the rise\'s').eq(700);
    expect(cardReactionState.faces.filter((f) => f.name === CardName.THARSIS_REPUBLIC), 'ONE face of the card').to.have.lengthOf(1);
    expect(seated?.el.getAttribute('data-key')).eq(warmKey);

    dropWarmReactors();
    expect(cardReactionState.faces.map((f) => f.name), 'the unrisen warm face is gone, the live one stays').deep.eq([CardName.THARSIS_REPUBLIC]);
  });

  it('a face with no warm twin is seated under its own key', async () => {
    const seated = await seatReactor({key: 'live:2', name: CardName.ROVER_CONSTRUCTION, seat});
    expect(seated?.key).eq('live:2');
    expect(cardReactionState.faces.map((f) => f.key)).deep.eq(['live:2']);
  });
  // ── P82 · «ПОДНИМАЕТСЯ ТОЛЬКО ТА КАРТА, ЧТО СРАБОТАЛА» — § WARM (H2) ──

  it('WARM · a warm face belongs to ONE group: two groups of one card get two warm faces, and each rise takes its OWN (never the other\'s by name)', async () => {
    warmReactorFaces([{name: CardName.PETS, seq: 7}, {name: CardName.PETS, seq: 9}], seat);
    const warm = cardReactionState.faces.filter((f) => f.warm === true);
    expect(warm.map((f) => f.seq), 'one warm face per group').deep.eq([7, 9]);
    const seated = await seatReactor({key: 'live:9', name: CardName.PETS, seq: 9, seat});
    expect(seated?.key, 'group 9 takes group 9\'s face').eq(warm[1].key);
    expect(cardReactionState.faces.find((f) => f.key === warm[0].key)?.warm, 'group 7\'s face stays warm, untouched').is.true;
  });

  it('WARM · the moment a group is decided NOT to rise at the stage (lifted in its place, summarized, let go), its warm face leaves — the layer never keeps a face of a card that is not still to rise', () => {
    warmReactorFaces([{name: CardName.PETS, seq: 7}, {name: CardName.DECOMPOSERS, seq: 8}], seat);
    dropWarmFacesOf([7]);
    expect(cardReactionState.faces.map((f) => f.name), 'only the dropped group\'s face left').deep.eq([CardName.DECOMPOSERS]);
    dropWarmFacesOf([]);
    expect(cardReactionState.faces).to.have.lengthOf(1);
  });

  it('WARM · a warm face is never painted: the layer\'s CSS hides it and the take-over is the only door to paint', () => {
    warmReactorFaces([{name: CardName.PETS, seq: 3}], seat);
    const face = cardReactionState.faces[0];
    expect(face.warm, 'warm').is.true;
    expect(face.key).to.match(/^warm:3:/);
  });

  /*
   * A CUT RUN NEVER ACTS AGAIN (FREEZE ZERO · B2): the rise waits two PAINTED frames before its tween (the Steam Deck's
   * one-frame rise) — a wait the chain's cut can land in. The run's signal is handed to the rise: a rise whose run ended
   * meanwhile starts no tween (it would surface a face the cut has already let go of).
   */
  it('a rise whose run ended during its painted frames starts no tween — the face stays posed at zero', async () => {
    const clock = createManualClock(0);
    setFlowClock(clock);
    const face = document.createElement('div');
    document.body.appendChild(face);
    try {
      const run = new AbortController();
      let risen = false;
      const t = {riseMs: 420, holdMs: 480, settleMs: 240, recedeMs: 320, overlapMs: 0, staggerMs: 0};
      void riseReactor(face, seat, t, false, run.signal).then(() => {
        risen = true;
      });
      expect(Number(gsap.getProperty(face, 'opacity')), 'posed at (almost) zero').to.be.lessThan(0.01);
      run.abort(); // the chain is cut while the rise waits for its painted frames
      for (let i = 0; i < 8 && !risen; i++) {
        clock.advance(16);
        await flushPromises();
      }
      expect(risen, 'the rise is over').eq(true);
      expect(gsap.getTweensOf(face), 'no tween for a run that ended').to.have.lengthOf(0);
      expect(Number(gsap.getProperty(face, 'opacity')), 'the face never surfaced').to.be.lessThan(0.01);
    } finally {
      gsap.killTweensOf(face);
      face.remove();
      setFlowClock(undefined);
    }
  });

  /*
   * THE RISE IS A WAIT OF ITS OWNER (FREEZE ZERO, stage 3 — every wait bounded and owned). The rise ended on its tween's
   * own callbacks alone: on a page that stopped painting GSAP's clock stands, and the intake assembly — which awaits its
   * trigger's rise with no owner of its own — stood on it with nothing to end it. Now the rise is a `motion` row of its
   * owner (the reaction run's scope; the session's for the assembly), bounded by a ceiling: past it the face is put where
   * its rise ends; the owner's end ends it at once. Both clocks are the spec's (`motionClock`) and only the KERNEL's
   * moves: GSAP renders nothing (the page paints nothing), its `set` still applies at once.
   */
  describe('the rise is a wait of its owner', () => {
    const t = {riseMs: 420, holdMs: 480, settleMs: 240, recedeMs: 320, overlapMs: 0, staggerMs: 0};
    const RISE = 'a reacting card rising at its seat';
    let motion: MotionClock;
    let owner: FlowScope;
    let face: HTMLElement;

    const rows = () => waitTable().filter((row) => row.owner === owner.id).map((row) => ({family: row.family, what: row.what, boundMs: row.boundMs}));
    /** The kernel's clock alone, in frames — GSAP's stands. */
    async function pass(ms: number, step = 16): Promise<void> {
      for (let at = 0; at < ms; at += step) {
        motion.flow.advance(step);
        await flushPromises();
      }
    }

    beforeEach(() => {
      motion = installMotionClock();
      owner = consoleSessionScope().open('scene', 'reaction-rise-spec');
      face = document.createElement('div');
      document.body.appendChild(face);
    });
    afterEach(() => {
      owner.end();
      gsap.killTweensOf(face);
      face.remove();
      motion.uninstall();
    });

    it('a rise the page never plays ends at its ceiling — the face put where its rise ends', async () => {
      const warnWas = console.warn;
      console.warn = () => {};
      try {
        let risen = false;
        void riseReactor(face, seat, t, false, undefined, owner).then(() => {
          risen = true;
        });
        await pass(1_700);
        expect({risen, opacity: Number(gsap.getProperty(face, 'opacity')) < 0.01}, 'premise: the rise stands posed, its tween unplayed').to.deep.eq({risen: false, opacity: true});
        // Its ceiling: the rise's own 420 ms and the slack of a starved page's frames (1.4 s).
        await pass(200);
        expect({risen, opacity: Number(gsap.getProperty(face, 'opacity')), y: Number(gsap.getProperty(face, 'y'))}, 'over at its ceiling — the face where its rise ends')
          .to.deep.eq({risen: true, opacity: 1, y: seat.top});
      } finally {
        console.warn = warnWas;
      }
    });

    it('its painted frames and its tween are rows of the owner; the owner\'s end ends the rise at once', async () => {
      let risen = false;
      void riseReactor(face, seat, t, false, undefined, owner).then(() => {
        risen = true;
      });
      expect(rows(), 'the first painted frame — a row of the owner').to.deep.eq([{family: 'motion', what: 'the next frame', boundMs: 50}]);
      await pass(48);
      expect(rows(), 'the tween — a motion row of the owner, bounded by its ceiling').to.deep.eq([{family: 'motion', what: RISE, boundMs: 420 + 1_400}]);
      owner.end();
      await flushPromises();
      expect({risen, rows: rows()}, 'over with its owner, the clock unmoved').to.deep.eq({risen: true, rows: []});
    });
  });
});
