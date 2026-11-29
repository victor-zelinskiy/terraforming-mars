import {expect} from 'chai';
import {flushPromises} from '@vue/test-utils';
import {
  armBonusGainClaim, askBonusGainTurn, BONUS_GAIN_DUE_MS, BONUS_GAIN_VISIT_MS, bonusGainRewardState, bonusGainStands, BonusGainFacts, bonusGainTurn,
  bonusGainWaveUnits, noteBonusGainRows, registerBonusGainStage, resetBonusGainReward, seedBonusGainRewardHold,
} from '@/client/console/startBonusGain';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {beginConsoleSession, endConsoleSession, leaveConsoleSession} from '@/client/console/session/consoleSession';
import {gsap} from 'gsap';
import {
  clearPanelRewardHold, heldStock, registerResourceTransferStage, resourceTransferState, transferTrailState, transferTrailTail,
} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {resetPresentationLedger, presentationLedgerSnapshot} from '@/client/console/presentationLedger';
import {declareStory, setStoryWorld, storyBookSnapshot} from '@/client/console/story/storyBook';
import {registerAnimationHoldSupplier, unregisterAnimationHoldSupplier} from '@/client/components/presentation/animationHold';
import {
  collapseWorkspaceStack, enterWorkspace, popWorkspaceFrame, resetWorkspaceStack, setWorkspaceFramePhase,
} from '@/client/console/consoleWorkspaceStack';
import {reportSurfaceBeat, resetBeatStall} from '@/client/console/workspaceBeatStall';
import {reduceMotionOverrideState} from '@/client/utils/reducedMotion';
import {BonusGainRow} from '@/client/console/bonusAction';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {CardName} from '@/common/cards/CardName';
import {causeOf} from '@/common/diagnostics/cause';
import {StoryCount, unbalanced} from '@/common/diagnostics/stories';

/*
 * ISSUE #161 IS THE STORY BOOK's FIRST STORY (FREEZE ZERO, stage 8 — slice 1a; CI's browser games 317 · 602 · 682,
 * `wait-graph/ceiling/start-bonus:visible-source`). «Фора» (Head Start) pays its unclaimed steel and M€ when its bonus
 * window closes, and the product promises that payout as a wave of tokens out of the card on «РАЗЫГРАНО» into the rail.
 * The promise left its book the moment the start was LOGICALLY on top, a hand-written 1.2 s / 4 s wall-clock poll raced
 * the played card's own presentation, and on its expiry the wave was flown with no visible source: the rail ticked.
 *
 * Pinned here (the kernel's manual clock — a frame is 16 ms of it; the ledger's own clock is `Date.now`, bound to it):
 *  · THE DECISION, pure: the start on top with the played card's hero / a surface's tokens still on the screen is NOT
 *    due — it waits its turn, and the debt does not age; the player's own screen over the opening is `covered`;
 *  · THE STORY: opened ONCE at the commit (a re-promise while owed is the same story), ended ONCE on every exit — told
 *    only by the transfer's touchdown witness, `covered` / `ceiling` / `cut left` with their words, by design under
 *    reduced motion — and its lie (the rail's held rows) let go at that end, whatever it is;
 *  · NEVER TAKEN under a foreign presentation, and NO WAVE without a visible source;
 *  · the ledger's due names the story in its own line (the tail) — and a page with no layout books it BLIND, no line;
 *  · the deployment's settle sees an owed gain (`bonusGainStands`).
 */

const STEEL: BonusGainRow = {resource: 'steel', amount: 2, index: 1};
const MC: BonusGainRow = {resource: 'megacredits', amount: 6, index: 2, perCardInHand: 2};
const ID = 'token:start-bonus';

function view(opts: {bonus?: number, hand?: number, gains?: ReadonlyArray<BonusGainRow>} = {}): PlayerViewModel {
  return {
    thisPlayer: {bonusActions: opts.bonus ?? 0, bonusActionSource: CardName.HEAD_START},
    cardsInHand: new Array(opts.hand ?? 0).fill(0).map((_, i) => ({name: `card-${i}`})),
    waitingFor: opts.gains === undefined ? undefined : {
      type: 'or', title: 'Take your next action', options: [],
      bonusActionPrompt: {source: CardName.HEAD_START, remaining: opts.bonus ?? 1, granted: 2, gains: opts.gains},
    },
  } as unknown as PlayerViewModel;
}

/** THE WINDOW CLOSES with both gains unclaimed: the auto-resolve, 2 steel + 2 M€ × 3 cards. */
function closeTheWindow(): void {
  noteBonusGainRows(view({bonus: 1, gains: [STEEL, MC]}));
  seedBonusGainRewardHold(view({bonus: 1}), view({hand: 3}));
}

/** The start's own word, as the scene would register it. */
const sceneAt = (over: Partial<{yielded: boolean, entering: boolean, shelfAway: boolean}> = {}) => ({
  yielded: () => over.yielded ?? false,
  entering: () => over.entering ?? false,
  shelfAway: () => over.shelfAway ?? false,
});

const facts = (over: Partial<BonusGainFacts> = {}): BonusGainFacts => ({
  claim: false, top: undefined, topIsMaker: false, makerBelow: false, start: 'live',
  scene: {yielded: false, entering: false, shelfAway: false}, playing: [], ...over,
});

const count = (over: Partial<StoryCount> = {}): StoryCount => ({opened: 0, told: {}, late: 0, cut: 0, design: 0, blind: 0, untold: {}, ...over});

describe('#161 · the bonus gain\'s turn (bonusGainTurn — PURE)', () => {
  it('the start on top, the played card\'s hero still flying: NOT DUE — it waits on that scene, by name', () => {
    expect(bonusGainTurn(facts({playing: ['played-hero']}))).to.deep.eq({is: 'waits', on: 'a scene of the same press holds the screen: played-hero', whose: 'motion'});
  });

  it('…a surface still waiting for its tokens (the play\'s own price / reward in the air): NOT DUE either', () => {
    expect(bonusGainTurn(facts({playing: ['resource-transfer']})).is).to.eq('waits');
  });

  it('the start on top, nothing of the press on the screen: DUE', () => {
    expect(bonusGainTurn(facts())).to.deep.eq({is: 'due'});
  });

  it('the frame the press was made in still on top (the hand, executing): it leaves by itself — waits', () => {
    expect(bonusGainTurn(facts({top: {kind: 'hand', phase: 'executing'}, topIsMaker: true})).is).to.eq('waits');
    expect(bonusGainTurn(facts({top: {kind: 'hand', phase: 'committed'}, topIsMaker: true})).is, 'past the commit, still the press\'s').to.eq('waits');
  });

  it('THE PRESS\'S OWN VERDICT is the press\'s outcome, not a screen of the player\'s: it WAITS for the player\'s A — never `covered` (field game 906)', () => {
    // «Фора» → «Поиск жизни» (`console-bonus-outcome-owner.spec.ts`): the answer that carries the verdict of the revealed
    // card is the one that closes the window. The verdict leaves by the player's single A, and the start comes back.
    expect(bonusGainTurn(facts({top: {kind: 'card-actions', phase: 'verdict'}, topIsMaker: true}))).to.deep.eq(
      {is: 'waits', on: 'the player reads the «card-actions» (verdict) the press was made in — it leaves by their A', whose: 'player'});
  });

  it('WHOSE TIME each wait is: a presentation of the game\'s is a MOTION; the player\'s own decision is the PLAYER\'s', () => {
    const whose = (over: Partial<BonusGainFacts>): string => {
      const turn = bonusGainTurn(facts(over));
      return turn.is === 'waits' ? turn.whose : turn.is;
    };
    expect(whose({playing: ['played-hero']}), 'the played card\'s hero').to.eq('motion');
    expect(whose({top: {kind: 'hand', phase: 'executing'}, topIsMaker: true}), 'the maker in its beat').to.eq('motion');
    expect(whose({top: {kind: 'card-actions', phase: 'executing'}}), 'a beat in flight on top').to.eq('motion');
    expect(whose({scene: {yielded: false, entering: true, shelfAway: false}}), 'the start\'s own entrance').to.eq('motion');
    expect(whose({scene: undefined, start: 'live'}), 'the start scene mounting').to.eq('motion');
    expect(whose({scene: undefined, start: 'none', playing: ['played-hero']}), 'the press still presenting').to.eq('motion');
    expect(whose({top: {kind: 'hand', phase: 'committed'}, topIsMaker: true}), 'the maker past its commit, waiting for a press').to.eq('player');
    expect(whose({top: {kind: 'colonies', phase: 'configure'}, makerBelow: true}), 'a step over the maker, the player choosing').to.eq('player');
    expect(whose({scene: {yielded: true, entering: false, shelfAway: false}}), 'the start yielded to the board').to.eq('player');
    expect(whose({scene: undefined, start: 'aside'}), 'the start aside for the board').to.eq('player');
  });

  it('THE RAIL DOES NOT LIE FOR THE LENGTH OF A VISIT: a wait on the player\'s own time past its bound is the player\'s screen — `covered`', () => {
    const verdict = facts({top: {kind: 'card-actions', phase: 'verdict'}, topIsMaker: true});
    expect(bonusGainTurn({...verdict, visitMs: BONUS_GAIN_VISIT_MS - 1}).is, 'inside the bound: it waits for the A').to.eq('waits');
    expect(bonusGainTurn({...verdict, visitMs: BONUS_GAIN_VISIT_MS})).to.deep.eq({is: 'covered', by: 'the player reads the «card-actions» (verdict) the press ' +
      `was made in — it leaves by their A — for ${BONUS_GAIN_VISIT_MS / 1000} s of the player's own time: the rail does not lie for the length of a visit`});
    // A motion of the game's is never a visit, however long it plays (its own net bounds it).
    expect(bonusGainTurn(facts({playing: ['played-hero'], visitMs: 10 * BONUS_GAIN_VISIT_MS})).is).to.eq('waits');
  });

  it('A CLAIM flies at its commit, out of its pressed row: it waits on NO scene playing — not even the earlier claim\'s own wave', () => {
    expect(bonusGainTurn(facts({claim: true, playing: ['resource-transfer']}))).to.deep.eq({is: 'due'});
    expect(bonusGainTurn(facts({claim: false, playing: ['resource-transfer']})).is, 'the card\'s wave goes after the press\'s scenes').to.eq('waits');
  });

  it('a screen the player opened AFTER the commit, over the opening: COVERED, by name — never a wave out of a covered card', () => {
    expect(bonusGainTurn(facts({top: {kind: 'hand', phase: 'browse'}}))).to.deep.eq({is: 'covered', by: 'the player\'s «hand» (browse) stands over the opening'});
    expect(bonusGainTurn(facts({top: {kind: 'card-actions', phase: 'executing'}})).is, 'a beat in flight on it is not the player\'s look').to.eq('waits');
    expect(bonusGainTurn(facts({top: {kind: 'colonies', phase: 'browse'}, makerBelow: true})).is, 'a maker still stands under it').to.eq('waits');
  });

  it('the start not on screen: aside for the board / mounting — waits; parked by the player — covered; nowhere — the owner\'s own time', () => {
    expect(bonusGainTurn(facts({scene: undefined, start: 'aside'})).is).to.eq('waits');
    expect(bonusGainTurn(facts({scene: undefined, start: 'live'})).is).to.eq('waits');
    expect(bonusGainTurn(facts({scene: undefined, start: 'parked'}))).to.deep.eq({is: 'covered', by: 'the player set the start workspace aside'});
    expect(bonusGainTurn(facts({scene: undefined, start: 'none'})).is, 'the debt ages: the ledger\'s due bounds it').to.eq('unseen');
    expect(bonusGainTurn(facts({scene: undefined, start: 'none', playing: ['played-hero']})).is, '…unless the press still presents').to.eq('waits');
  });

  it('the scene yielded / making its entrance: waits; the shelf receded — unseen for the card\'s wave, due for a claim\'s', () => {
    expect(bonusGainTurn(facts({scene: {yielded: true, entering: false, shelfAway: false}})).is).to.eq('waits');
    expect(bonusGainTurn(facts({scene: {yielded: false, entering: true, shelfAway: false}})).is).to.eq('waits');
    expect(bonusGainTurn(facts({scene: {yielded: false, entering: false, shelfAway: true}})).is).to.eq('unseen');
    expect(bonusGainTurn(facts({claim: true, scene: {yielded: false, entering: false, shelfAway: true}}))).to.deep.eq({is: 'due'});
  });
});

describe('#161 · the bonus gain is ONE story of the book — opened at the commit, ended once', () => {
  let clock: ManualFlowClock;
  let said: Array<string> = [];
  let unregisterStage: (() => void) | undefined;
  let heroUp = false;
  const warn = console.warn;
  const realNow = Date.now;
  const originalFromPoint = document.elementsFromPoint;
  const placed: Array<HTMLElement> = [];

  const stories = (): Array<string> => said.filter((line) => line.startsWith('[story]'));
  const ledgerLines = (): Array<string> => said.filter((line) => line.startsWith('[presentation-ledger]'));
  const invariants = (): Array<string> => said.filter((line) => line.startsWith('[invariant]'));
  const tally = () => storyBookSnapshot().tally[ID];
  const balanced = (): void => {
    const now = storyBookSnapshot();
    expect(unbalanced(now.tally, now.open), 'conservation').to.deep.eq([]);
  };
  /** The waves THIS test flew — the flights' trail is the module's, kept across tests (read from this test's mark on). */
  let trailMark = 0;
  const waves = (): number => {
    const since = transferTrailState.seq - trailMark;
    return since <= 0 ? 0 : transferTrailTail(since).filter((e) => e.ev === 'bonus-gain:wave').length;
  };
  /** The ledger's heartbeat, the kernel's clock, the ledger's `Date.now` — one time. */
  const step = async (ms: number): Promise<void> => {
    for (let left = ms; left > 0; left -= 50) {
      clock.advance(Math.min(50, left));
      await flushPromises();
    }
  };

  function box(el: HTMLElement, left: number, top: number, width: number, height: number): HTMLElement {
    el.getBoundingClientRect = () => ({left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({})}) as DOMRect;
    return el;
  }
  /**
   * «РАЗЫГРАНО» with «Фора» on it, and the rail's two rows — every end of the wave PAINTED (`ends` paints only one side:
   * `shelf` — the card and no rail, `rail` — the rail and no card).
   */
  function paintEnds(ends: 'both' | 'shelf' | 'rail' = 'both'): void {
    if (ends !== 'rail') {
      const shelf = document.createElement('div');
      shelf.className = 'con-start__played';
      const card = box(document.createElement('div'), 400, 300, 160, 230);
      card.setAttribute('data-played-key', CardName.HEAD_START);
      const face = box(document.createElement('div'), 400, 300, 160, 230);
      face.className = 'con-splayed__face';
      card.appendChild(face);
      shelf.appendChild(card);
      document.body.appendChild(shelf);
      placed.push(shelf);
    }
    if (ends !== 'shelf') {
      const rail = document.createElement('aside');
      rail.className = 'con-res';
      for (const resource of ['steel', 'megacredits']) {
        const row = box(document.createElement('div'), 20, resource === 'steel' ? 300 : 400, 200, 40);
        row.className = `con-res__row con-res__row--${resource}`;
        const digits = box(document.createElement('span'), 140, resource === 'steel' ? 305 : 405, 60, 30);
        digits.className = 'con-res__digits';
        row.appendChild(digits);
        rail.appendChild(row);
      }
      document.body.appendChild(rail);
      placed.push(rail);
    }
  }

  /**
   * THE TRANSFER LAYER, STOOD IN (the engine flies into whatever pieces its stage hands it): a chip and its contact beat
   * per flight, in the document. With it the wave FLIES — to a touchdown the engine reports itself.
   */
  let unstandLayer: (() => void) | undefined;
  function standTheLayer(): void {
    const pieces = new Map<number, {chip: HTMLElement, beat: HTMLElement}>();
    unstandLayer = registerResourceTransferStage({piece: (id) => {
      let piece = pieces.get(id);
      if (piece === undefined) {
        const chip = document.createElement('div');
        chip.className = 'con-transfer__chip';
        const beat = document.createElement('div');
        document.body.append(chip, beat);
        placed.push(chip, beat);
        piece = {chip, beat};
        pieces.set(id, piece);
      }
      return piece;
    }});
  }
  /**
   * GSAP's FRAMES, GIVEN BY HAND until `done` holds: its clock runs a thousand times the wall's (`timeScale` in the
   * set-up), every frame a real task after the one before — a flight of a second is a few frames. The kernel's clock is
   * not moved: no safety of the wave can come due while the motion plays.
   */
  async function playFrames(done: () => boolean, most = 400): Promise<boolean> {
    for (let i = 0; i < most && !done(); i++) {
      gsap.ticker.tick();
      await new Promise((resolve) => setTimeout(resolve, 1));
      await flushPromises();
    }
    return done();
  }

  beforeEach(() => {
    clock = createManualClock(1_000);
    setFlowClock(clock);
    Date.now = () => clock.now();
    beginConsoleSession();
    setStoryWorld({layout: true});
    Object.defineProperty(window, 'innerWidth', {value: 1920, configurable: true});
    Object.defineProperty(window, 'innerHeight', {value: 1080, configurable: true});
    document.elementsFromPoint = () => [];
    heroUp = false;
    registerAnimationHoldSupplier('spec-played-hero', () => heroUp);
    trailMark = transferTrailState.seq;
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
    gsap.ticker.sleep();
    gsap.globalTimeline.timeScale(1_000);
  });

  afterEach(() => {
    gsap.globalTimeline.timeScale(1);
    gsap.ticker.wake();
    unstandLayer?.();
    unstandLayer = undefined;
    resourceTransferState.flights = [];
    unregisterStage?.();
    unregisterStage = undefined;
    unregisterAnimationHoldSupplier('spec-played-hero');
    resetBonusGainReward();
    resetPresentationLedger();
    clearPanelRewardHold();
    resetWorkspaceStack();
    resetBeatStall();
    reduceMotionOverrideState.enabled = false;
    for (const el of placed.splice(0)) {
      el.remove();
    }
    console.warn = warn;
    endConsoleSession('the spec is over');
    setStoryWorld({layout: true});
    document.elementsFromPoint = originalFromPoint;
    Date.now = realNow;
    setFlowClock(undefined);
  });

  it('OPENED AT THE COMMIT, once: the rail is held, the story stands, the ledger owes it', () => {
    closeTheWindow();
    expect(tally(), 'the commit opened the story').to.deep.eq(count({opened: 1}));
    expect(storyBookSnapshot().open).to.deep.eq({[ID]: 1});
    expect(heldStock('steel'), 'the rail renders committed − held').to.eq(2);
    expect(heldStock('megacredits')).to.eq(6);
    expect(presentationLedgerSnapshot().stories.map((s) => s.id), 'ONE debt of the ledger — no private backstop beside it').to.deep.eq(['bonus-gain']);
    expect(bonusGainStands(), 'the deployment\'s settle sees it').to.eq(true);
    balanced();
  });

  it('…and a RE-PROMISE while it is still owed is the SAME story: a claim not flown yet, then the window\'s close', () => {
    armBonusGainClaim(STEEL, CardName.HEAD_START, {x: 30, y: 40});
    seedBonusGainRewardHold(view({bonus: 2, gains: [STEEL, MC]}), view({bonus: 2, hand: 3, gains: [MC]}));
    expect(tally()).to.deep.eq(count({opened: 1}));
    noteBonusGainRows(view({bonus: 1, gains: [MC]}));
    seedBonusGainRewardHold(view({bonus: 1}), view({hand: 3}));
    expect(tally(), 'still one story').to.deep.eq(count({opened: 1}));
    expect(storyBookSnapshot().open).to.deep.eq({[ID]: 1});
    expect(heldStock('steel'), 'both promises held').to.eq(2);
    expect(heldStock('megacredits')).to.eq(6);
    expect(bonusGainRewardState.owed?.specs.map((s) => `${s.resource}:${s.amount}`), 'one wave owes them all').to.deep.eq(['steel:2', 'megacredits:6']);
    expect(bonusGainRewardState.owed?.point, 'the card is the honest source of the window\'s payout').to.eq(undefined);
    balanced();
  });

  it('BY DESIGN under reduced motion: counted, no hold, no story standing — never «recorded nowhere»', () => {
    reduceMotionOverrideState.enabled = true;
    closeTheWindow();
    expect(tally()).to.deep.eq(count({opened: 1, design: 1}));
    expect(storyBookSnapshot().open).to.deep.eq({});
    expect(heldStock('megacredits'), 'the chips fire with the commit').to.eq(0);
    expect(said).to.deep.eq([]);
    balanced();
  });

  it('NEVER TAKEN UNDER A FOREIGN PRESENTATION: the played card\'s hero holds the screen — the gain waits its turn, its debt does not age; the hero lands — it flies, with no layer to fly in (the engine\'s own word ends every unit)', async () => {
    paintEnds();
    unregisterStage = registerBonusGainStage(sceneAt());
    heroUp = true;
    closeTheWindow();
    askBonusGainTurn();
    // Twice the ledger's due on somebody else's time: no wave, no due, no line — the rail still held.
    await step(BONUS_GAIN_DUE_MS * 2);
    expect(waves(), 'not one wave under the hero').to.eq(0);
    expect(storyBookSnapshot().open, 'still owed').to.deep.eq({[ID]: 1});
    expect(heldStock('megacredits')).to.eq(6);
    expect(presentationLedgerSnapshot().stories[0], 'the ledger names whose time it is — a motion of the game\'s, never the player\'s')
      .to.deep.include({id: 'bonus-gain', waitsOn: 'a scene of the same press holds the screen: spec-played-hero', waitsFor: 'motion'});
    expect(ledgerLines(), 'the debt did not age').to.deep.eq([]);
    // The hero lands: the next look flies it — out of the painted card, in the task that takes it.
    heroUp = false;
    await step(300);
    expect(waves(), 'the wave flew once').to.eq(1);
    expect(bonusGainRewardState.owed, 'taken in the task that flies it').to.eq(undefined);
    // (No transfer layer in a unit: the engine names its own end — every unit untold, the story ended ONCE with them.)
    await step(500);
    expect(storyBookSnapshot().open).to.deep.eq({});
    expect(storyEnds(), 'ended once').to.eq(1);
    expect(invariants()).to.deep.eq([]);
    expect(heldStock('megacredits'), 'the lie let go at the end').to.eq(0);
    expect(bonusGainStands()).to.eq(false);
    balanced();
  });

  it('NO WAVE WITHOUT A VISIBLE SOURCE: the ends never come — the ledger\'s due ends it UNTOLD «ceiling», its own line carrying the story', async () => {
    unregisterStage = registerBonusGainStage(sceneAt());
    closeTheWindow();
    askBonusGainTurn();
    await step(BONUS_GAIN_DUE_MS + 1_000);
    expect(waves(), 'never flown out of nothing').to.eq(0);
    expect(said.filter((line) => line.startsWith('[wait-graph]')), 'the wait #161 named is gone').to.deep.eq([]);
    expect(ledgerLines()).to.have.length(1);
    const line = ledgerLines()[0];
    expect(line).to.match(/^\[presentation-ledger\] story «bonus-gain» degraded after \d+s — the release edge never came — .* — story token:start-bonus untold ceiling, shown ticked$/);
    expect(line, 'the verdict that refused the end is in its words').to.match(/ends unseen: shelf face absent · .* · megacredits row absent/);
    const cause = causeOf(line, 'warn');
    expect(cause).to.deep.include({cls: 'presentation-ledger/story-due/bonus-gain', tier: 'defect'});
    expect(cause?.dims).to.deep.include({story: ID, untold: 'ceiling', instead: 'ticked'});
    expect(stories(), 'the book printed nothing of its own beside the net\'s line').to.deep.eq([]);
    expect(tally()).to.deep.eq(count({opened: 1, untold: {'ceiling@painted': 1}}));
    expect(heldStock('megacredits'), 'the rail tells the truth').to.eq(0);
    expect(heldStock('steel')).to.eq(0);
    balanced();
  });

  it('…the RAIL painted and the card not: no wave — the due\'s line names the shelf\'s refusal', async () => {
    paintEnds('rail');
    unregisterStage = registerBonusGainStage(sceneAt());
    closeTheWindow();
    askBonusGainTurn();
    await step(BONUS_GAIN_DUE_MS + 1_000);
    expect(waves(), 'never a token out of a card that is not painted').to.eq(0);
    expect(ledgerLines()).to.have.length(1);
    expect(ledgerLines()[0]).to.match(/ends unseen: shelf face absent · shelf slot absent · source seat absent · played table absent · steel row seen · megacredits row seen — /);
    expect(tally()).to.deep.eq(count({opened: 1, untold: {'ceiling@painted': 1}}));
  });

  it('…the CARD painted and the rail not: no wave — the due\'s line names the rows\' refusal (#161 seen from the other end)', async () => {
    paintEnds('shelf');
    unregisterStage = registerBonusGainStage(sceneAt());
    closeTheWindow();
    askBonusGainTurn();
    await step(BONUS_GAIN_DUE_MS + 1_000);
    expect(waves(), 'never a token into a row that is not painted').to.eq(0);
    expect(ledgerLines()).to.have.length(1);
    expect(ledgerLines()[0]).to.match(/ends unseen: shelf face seen · .* · steel row absent · megacredits row absent — /);
    expect(tally()).to.deep.eq(count({opened: 1, untold: {'ceiling@painted': 1}}));
  });

  it('…and on a page with NO LAYOUT (the bottle) the same due is BLIND in the book — the ledger\'s OWN line stands, with no story to carry', async () => {
    setStoryWorld({layout: false});
    unregisterStage = registerBonusGainStage(sceneAt());
    closeTheWindow();
    await step(BONUS_GAIN_DUE_MS + 1_000);
    // (The net keeps its line, its family and its class — a book never makes a net go quiet. The bottle's border is the
    // harness's: `LAYOUT_BLIND` takes this class while its record names no story.)
    expect(ledgerLines(), 'the net\'s own line').to.have.length(1);
    expect(ledgerLines()[0]).to.match(/the release edge never came — .* ends unseen: .*megacredits row absent$/);
    expect(causeOf(ledgerLines()[0], 'warn')?.dims, 'no story on it: the book did not judge one').to.not.have.property('story');
    expect(stories()).to.deep.eq([]);
    expect(tally()).to.deep.eq(count({opened: 1, blind: 1}));
    expect(heldStock('megacredits')).to.eq(0);
    balanced();
  });

  it('…but a due over the game\'s OWN state — the start not on screen at all — is JUDGED there too: no rect was ever asked', async () => {
    setStoryWorld({layout: false});
    closeTheWindow();
    await step(BONUS_GAIN_DUE_MS + 1_000);
    expect(ledgerLines()).to.have.length(1);
    expect(ledgerLines()[0]).to.match(/the start scene is not on screen; .* — story token:start-bonus untold ceiling, shown ticked$/);
    expect(tally(), 'a logical wait, never blind').to.deep.eq(count({opened: 1, untold: {'ceiling@painted': 1}}));
    balanced();
  });

  it('THE PRESS\'S OWN VERDICT: the gain waits for the player\'s A on it — the PLAYER\'s time, the debt does not age — and flies when the start is back (field game 906)', async () => {
    paintEnds();
    enterWorkspace('card-actions');
    reportSurfaceBeat('card-actions', 'executing');
    closeTheWindow();
    unregisterStage = registerBonusGainStage(sceneAt());
    askBonusGainTurn();
    await step(300);
    reportSurfaceBeat('card-actions', 'verdict');
    askBonusGainTurn();
    await step(BONUS_GAIN_DUE_MS);
    expect(stories(), 'the verdict is the press\'s own outcome — never «covered»').to.deep.eq([]);
    expect(ledgerLines(), 'its time is not the debt\'s').to.deep.eq([]);
    expect(storyBookSnapshot().open).to.deep.eq({[ID]: 1});
    expect(presentationLedgerSnapshot().stories[0], 'a wait for the player\'s press — never a motion\'s').to.deep.include({
      id: 'bonus-gain', waitsOn: 'the player reads the «card-actions» (verdict) the press was made in — it leaves by their A'});
    expect(presentationLedgerSnapshot().stories[0]).to.not.have.property('waitsFor');
    expect(heldStock('megacredits'), 'held while the player reads').to.eq(6);
    // A — the verdict is taken, the card actions leave, the start is the screen: it flies.
    reportSurfaceBeat('card-actions', undefined);
    popWorkspaceFrame('A');
    await step(300);
    expect(waves()).to.eq(1);
  });

  it('…and the player\'s own time is BOUNDED: past the visit bound the rail lets go — `covered`, said — never a rail held for as long as they read', async () => {
    paintEnds();
    enterWorkspace('card-actions');
    reportSurfaceBeat('card-actions', 'committed');
    closeTheWindow();
    unregisterStage = registerBonusGainStage(sceneAt());
    askBonusGainTurn();
    await step(BONUS_GAIN_VISIT_MS - 1_000);
    expect(stories(), 'inside the bound').to.deep.eq([]);
    expect(heldStock('megacredits')).to.eq(6);
    await step(2_000);
    expect(stories()).to.have.length(1);
    expect(stories()[0]).to.eq('[story] untold token:start-bonus — covered, shown ticked — the player reads the «card-actions» (committed) the press was ' +
      `made in — it leaves by their A — for ${BONUS_GAIN_VISIT_MS / 1000} s of the player's own time: the rail does not lie for the length of a visit`);
    expect(heldStock('megacredits'), 'the rail tells the truth').to.eq(0);
    expect(tally()).to.deep.eq(count({opened: 1, untold: {'covered@painted': 1}}));
    // …and nothing more: never a minute of a held rail, never «never ended».
    await step(70_000);
    expect(stories()).to.have.length(1);
    expect(ledgerLines()).to.deep.eq([]);
    balanced();
  });

  it('CLAIM, CLAIM, HAND-OFF (`console-bonus-action-handoff` test 2): the second claim flies at its commit while the first one\'s wave is in the air — nothing is left to age once the board is handed over', async () => {
    paintEnds();
    standTheLayer();
    unregisterStage = registerBonusGainStage(sceneAt());
    // The first claim's wave holds the screen (a blocking scene) when the second claim's answer comes.
    heroUp = true;
    armBonusGainClaim(STEEL, CardName.HEAD_START, {x: 120, y: 160});
    seedBonusGainRewardHold(view({bonus: 2, gains: [STEEL, MC]}), view({bonus: 2, hand: 3, gains: [MC]}));
    askBonusGainTurn();
    expect(waves(), 'flown at its commit, out of the pressed row').to.eq(1);
    // A on the CTA at once: the board is handed over, the scene unmounts.
    unregisterStage();
    unregisterStage = undefined;
    expect(await playFrames(() => storyBookSnapshot().open[ID] === undefined), 'the wave lands').to.eq(true);
    heroUp = false;
    await step(BONUS_GAIN_DUE_MS + 1_000);
    expect(ledgerLines(), 'nothing owed — nothing ages').to.deep.eq([]);
    expect(stories()).to.deep.eq([]);
    expect(tally()).to.deep.eq(count({opened: 1, told: {touchdown: 1}}));
    expect(heldStock('steel')).to.eq(0);
    balanced();
  });

  it('TOLD — through the engine\'s own touchdown: the wave leaves the painted card, every unit lands, the rail lets go AT the touchdowns', async () => {
    paintEnds();
    standTheLayer();
    unregisterStage = registerBonusGainStage(sceneAt());
    closeTheWindow();
    askBonusGainTurn();
    expect(waves()).to.eq(1);
    expect(await playFrames(() => storyBookSnapshot().open[ID] === undefined), 'the wave lands').to.eq(true);
    expect(tally(), 'told by the touchdown witness — the engine\'s own report of every flight').to.deep.eq(count({opened: 1, told: {touchdown: 1}}));
    expect([...stories(), ...ledgerLines(), ...invariants()]).to.deep.eq([]);
    expect(heldStock('megacredits')).to.eq(0);
    expect(heldStock('steel')).to.eq(0);
    expect(bonusGainStands()).to.eq(false);
    balanced();
  });

  it('A RE-PROMISE JOINS THE STORY — and the book\'s cover proof reads the JOINED press, never the first one\'s alone', async () => {
    // The start parked by the player; a claim's answer comes (no frame stands: the stage is the player's — covered).
    enterWorkspace('start');
    collapseWorkspaceStack();
    armBonusGainClaim(STEEL, CardName.HEAD_START, {x: 30, y: 40});
    seedBonusGainRewardHold(view({bonus: 2, gains: [STEEL, MC]}), view({bonus: 2, hand: 3, gains: [MC]}));
    // The player plays a card from the hand: the window closes UNDER the hand — the hand is the press's own frame now.
    enterWorkspace('hand');
    noteBonusGainRows(view({bonus: 1, gains: [MC]}));
    seedBonusGainRewardHold(view({bonus: 1}), view({hand: 3}));
    expect(tally(), 'one story').to.deep.eq(count({opened: 1}));
    // The hand stands — it leaves by itself — then the start is the player's parked screen again.
    await step(1_000);
    expect(stories()).to.deep.eq([]);
    popWorkspaceFrame('the play is over');
    askBonusGainTurn();
    expect(stories()).to.have.length(1);
    // The joined press stood over the opening for a second: the player's own screen did NOT cover it at every look.
    expect(causeOf(stories()[0], 'warn')?.tier, 'no proof of a cover the gain did not stand under').to.eq('defect');
    expect(tally()).to.deep.eq(count({opened: 1, untold: {'covered@painted': 1}}));
  });

  it('THE PLAYER\'S OWN SCREEN over the opening, opened after the commit: UNTOLD «covered», shown ticked — said at once, the rail let go', async () => {
    paintEnds();
    unregisterStage = registerBonusGainStage(sceneAt());
    heroUp = true;
    closeTheWindow();
    enterWorkspace('hand');
    askBonusGainTurn();
    await step(300);
    expect(waves()).to.eq(0);
    expect(stories()).to.deep.eq(['[story] untold token:start-bonus — covered, shown ticked — the player\'s «hand» (browse) stands over the opening']);
    expect(causeOf(stories()[0], 'warn')).to.deep.include({cls: 'story/untold/token:start-bonus/covered', tier: 'defect'});
    expect(heldStock('megacredits'), 'the rail does not lie for the length of a visit').to.eq(0);
    expect(tally()).to.deep.eq(count({opened: 1, untold: {'covered@painted': 1}}));
    // Nothing more: the ledger owes nothing, the due never comes.
    await step(BONUS_GAIN_DUE_MS * 2);
    expect(ledgerLines()).to.deep.eq([]);
    expect(invariants()).to.deep.eq([]);
    balanced();
  });

  it('…the hand the play was MADE in is not the player\'s look: it leaves by itself, and the gain is told on the start after it', async () => {
    paintEnds();
    standTheLayer();
    enterWorkspace('hand');
    setWorkspaceFramePhase('hand', 'executing');
    closeTheWindow();
    unregisterStage = registerBonusGainStage(sceneAt());
    askBonusGainTurn();
    await step(BONUS_GAIN_DUE_MS * 2);
    expect(waves(), 'not under the hand that made the press').to.eq(0);
    expect(stories()).to.deep.eq([]);
    resetWorkspaceStack();
    await step(300);
    expect(waves(), 'the start is the screen again — it flies').to.eq(1);
    expect(await playFrames(() => storyBookSnapshot().open[ID] === undefined), 'the wave lands').to.eq(true);
    expect(tally(), 'TOLD — by the engine\'s own touchdown of every unit').to.deep.eq(count({opened: 1, told: {touchdown: 1}}));
    expect([...stories(), ...ledgerLines(), ...invariants()]).to.deep.eq([]);
  });

  it('THE GAME SCREEN LEAVES under an owed gain: `cut left`, in silence — its lie let go', () => {
    unregisterStage = registerBonusGainStage(sceneAt());
    closeTheWindow();
    leaveConsoleSession();
    expect(tally()).to.deep.eq(count({opened: 1, cut: 1}));
    expect(storyBookSnapshot().open).to.deep.eq({});
    expect(said).to.deep.eq([]);
    expect(heldStock('megacredits')).to.eq(0);
  });

  it('the deployment\'s settle term is REACTIVE (invariant 17): an owed gain, then none', () => {
    expect(bonusGainStands()).to.eq(false);
    closeTheWindow();
    expect(bonusGainRewardState.owed?.kind).to.eq('auto');
    expect(bonusGainStands()).to.eq(true);
    resetBonusGainReward();
    expect(bonusGainStands()).to.eq(false);
  });

  /** How many stories of the class have ENDED (told + cut + design + blind + untold). */
  function storyEnds(): number {
    const row = tally();
    const sum = (r: Record<string, number | undefined>) => Object.values(r).reduce<number>((a, n) => a + (n ?? 0), 0);
    return row === undefined ? 0 : sum(row.told) + row.cut + row.design + row.blind + sum(row.untold);
  }
});

describe('#161 · the wave\'s units — each ends ONCE, told only by its own touchdown (bonusGainWaveUnits)', () => {
  const SPEC_GAIN = declareStory('token:spec-gain', {says: 'a spec wave of the bonus gain', witness: 'touchdown', measured: true});
  let clock: ManualFlowClock;
  let said: Array<string> = [];
  const warn = console.warn;
  const steel: ResourceTransferSpec = {channel: 'stock', resource: 'steel', amount: 2};
  const mc: ResourceTransferSpec = {channel: 'stock', resource: 'megacredits', amount: 6};

  beforeEach(() => {
    clock = createManualClock(1_000);
    setFlowClock(clock);
    beginConsoleSession();
    setStoryWorld({layout: true});
    said = [];
    console.warn = (...args: Array<unknown>) => {
      said.push(args.map(String).join(' '));
    };
  });
  afterEach(() => {
    console.warn = warn;
    endConsoleSession('the spec is over');
    setFlowClock(undefined);
  });

  it('every unit at its own touchdown: TOLD by the touchdown witness, one count, no line', () => {
    const story = SPEC_GAIN.open({units: 2});
    const units = bonusGainWaveUnits(story, [steel, mc]);
    units.touchedDown(steel, {born: 'painted', end: 'live'}, false);
    expect(story.ended).to.eq(undefined);
    units.touchedDown(mc, {born: 'painted', end: 'live'}, false);
    expect(story.ended).to.deep.eq({is: 'told', by: 'touchdown'});
    units.close();
    expect(said).to.deep.eq([]);
  });

  it('the wave\'s safety, then the late touchdowns: the safety\'s word stands — never a second end', () => {
    const story = SPEC_GAIN.open({units: 2});
    const units = bonusGainWaveUnits(story, [steel, mc]);
    units.degraded(steel, 'stalled');
    units.degraded(mc, 'stalled');
    units.touchedDown(steel, {born: 'painted', end: 'live'}, true);
    units.close();
    expect(story.ended).to.deep.include({is: 'untold', reason: 'safety', shown: 'ticked'});
    expect(said.filter((line) => line.startsWith('[invariant]')), 'not one second end').to.deep.eq([]);
  });

  it('the engine\'s «destination gone» beside its report of a token that never left its source: the REPORT is the word (safety)', () => {
    const story = SPEC_GAIN.open({units: 1});
    const units = bonusGainWaveUnits(story, [mc]);
    units.degraded(mc, 'destination-gone');
    units.touchedDown(mc, {born: 'painted', end: 'lost', caughtUp: 'unflown'}, false);
    expect(story.ended).to.deep.include({is: 'untold', reason: 'safety'});
  });

  it('a run that resolved with a unit no verdict reached: that unit is ended `interrupted` at the close — never left standing', () => {
    const story = SPEC_GAIN.open({units: 2});
    const units = bonusGainWaveUnits(story, [steel, mc]);
    units.touchedDown(steel, {born: 'painted', end: 'live'}, false);
    units.close();
    expect(story.ended).to.deep.include({is: 'untold', reason: 'interrupted', shown: 'ticked'});
    expect(said.filter((line) => line.startsWith('[story]'))[0]).to.match(/^\[story\] untold token:spec-gain — interrupted, shown ticked — 1 of 2 units told/);
  });
});
