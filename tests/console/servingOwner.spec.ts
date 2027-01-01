import {expect} from 'chai';
import {ConsoleTask, TaskKind} from '../../src/client/console/consoleTaskRouter';
import {PromptSurface} from '../../src/client/console/consolePromptAdmission';
import {WorkspaceFrameKind} from '../../src/client/console/consoleWorkspaceStack';
import {ALL_WORKSPACE_KINDS, expectedScreenOwners, hostableStep, OWNER_SURFACES, ScreenOwner} from '../../src/client/console/screenDirector';
import {bandRungOf, Ownership, ownerServes, QuestionFacts, questionFactsDigest, questionStands, servingOwnerOf} from '../../src/client/console/servingOwner';

/*
 * WHO SERVES THE QUESTION — ONE TOTAL FUNCTION (FREEZE ZERO, stage 2 — docs/claude/console/freeze-zero/PLAN.md § 8).
 *
 * The exit of the stage is «an exhaustive spec of the function over the whole product of its inputs». This is that
 * spec: every SHAPE of a question (the compiler refuses a kind missing from `SHAPES`) × every fact that can choose an
 * owner × every hold. What is proven for each point of the product:
 *
 *   · TOTAL — it answers, and the answer is «not asked» or exactly ONE owner with at most ONE hold;
 *   · A REFINEMENT OF THE TABLE — the owner is one the screen shadow's table allows for that shape (the table is
 *     what a whole suite of runs OBSERVED — `screenDirectorEvidence.json`), or a frame that earned the kind, or the
 *     board under the task's own placement: the function never invents an owner;
 *   · ONE ORDER OF HOLDS — aside · the board's branch · a scene · a claim · admission — and a hold never changes WHO
 *     serves, only whether they stand;
 *   · NOBODY IS NEVER THE ANSWER — the two kinds no surface was written for have the task host.
 */

/** Every shape of a question. A `Record` over `TaskKind`: a kind added to the router and missed here fails the build. */
const SHAPES: {[K in TaskKind]: ReadonlyArray<Extract<ConsoleTask, {kind: K}>>} = {
  actionMenu: [{kind: 'actionMenu'}],
  space: [{kind: 'space'}],
  choice: (['generic', 'contextual', 'wgt', 'confirm', 'deltaBonus', 'espionage', 'placementOrder'] as const).map((flavor) => ({kind: 'choice', flavor})),
  awardFunding: [{kind: 'awardFunding'}],
  player: [{kind: 'player'}],
  amount: [{kind: 'amount', flavor: 'generic'}, {kind: 'amount', flavor: 'delta'}],
  resource: [{kind: 'resource'}],
  distribute: [{kind: 'distribute', mode: 'resources'}, {kind: 'distribute', mode: 'production'}],
  payment: [{kind: 'payment'}],
  draftWait: [{kind: 'draftWait'}],
  cardSelect: (['draft', 'buy', 'target', 'distribute'] as const).map((mode) => ({kind: 'cardSelect', mode})),
  deckSelect: [{kind: 'deckSelect'}],
  handSelect: [{kind: 'handSelect'}],
  projectCard: (['playFromHand', 'standardProject', 'generic'] as const).map((mode) => ({kind: 'projectCard', mode})),
  colony: [{kind: 'colony'}],
  colonyBonus: [{kind: 'colonyBonus'}],
  party: [{kind: 'party'}],
  parliamentPhase: [{kind: 'parliamentPhase', stage: 'close'}],
  chairmanQuest: [{kind: 'chairmanQuest'}],
  externalDraw: [{kind: 'externalDraw'}],
  venusBonus: [{kind: 'venusBonus', mode: 'standard'}, {kind: 'venusBonus', mode: 'final'}],
  spendHeat: [{kind: 'spendHeat'}],
  botAttack: [{kind: 'botAttack'}],
  composite: [{kind: 'composite'}],
  initialDraft: [{kind: 'initialDraft'}],
  startSequence: [{kind: 'startSequence', prompt: 'corporationPlay'}, {kind: 'startSequence', prompt: 'preludeSelection'}],
  corpFirstAction: [{kind: 'corpFirstAction'}],
  aresGlobal: [{kind: 'aresGlobal'}],
  unknown: [{kind: 'unknown', inputType: 'somethingNew'}],
};
const ALL_SHAPES: ReadonlyArray<ConsoleTask> = Object.values(SHAPES).flat();

const QUIET: Omit<QuestionFacts, 'task'> = {
  client: false, startYielded: false, startFlow: false, effectDecision: false, draftFrame: false, draftClaims: false, resolutionDraw: false,
  servingFrame: undefined, host: undefined, frames: [], handoff: [], aside: false, lateral: '', boardBranch: false, scene: '', claimHeld: false, blocks: {},
  entryBlocks: {},
};

/**
 * THE FACTS AS THE PRODUCT BUILDS THEM (`routerController.questionFacts`): what PRESENCE holds, ENTRY holds too — a
 * surface not admitted by its latch is not admitted by entry either (`admits` ⇐ `isPromptAdmitted`), save a presence
 * merely WITHDRAWN (a modal of its own, an answer in flight) — and a LATCH adds to entry what presence no longer says.
 * The fixed points below name `blocks` (and, where the latch is their subject, `entryBlocks`); this is the one
 * place both are made the product's shape.
 */
function asBuilt(f: QuestionFacts): QuestionFacts {
  const entry: Partial<Record<PromptSurface, string>> = {};
  for (const [surface, by] of Object.entries(f.blocks) as Array<[PromptSurface, string | undefined]>) {
    if (by !== undefined && by !== '' && by !== 'withdrawn') {
      entry[surface] = by;
    }
  }
  for (const [surface, by] of Object.entries(f.entryBlocks) as Array<[PromptSurface, string | undefined]>) {
    if (by !== undefined && by !== '') {
      entry[surface] = by;
    }
  }
  return {...f, entryBlocks: entry};
}
const ownerOf = (f: QuestionFacts): Ownership => servingOwnerOf(asBuilt(f));

/**
 * THE ADMISSION AXIS of the walk: nothing blocks · every surface's PRESENCE latched for this prompt while the gate is
 * up by ENTRY (the plate re-born held over a family that came up — CI's browser game 678 generation 17, L4) · every
 * surface blocked. The latch reaches the surfaces whose policy holds the gate (followUp never latches, the scene's
 * policy has no gate).
 */
const SURFACES: ReadonlyArray<PromptSurface> = ['host', 'scaleBonus', 'section', 'standaloneModal', 'scene', 'placement', 'followUp'];
const ADMISSIONS: ReadonlyArray<{blocks: QuestionFacts['blocks'], entryBlocks: QuestionFacts['entryBlocks']}> = [
  {blocks: {}, entryBlocks: {}},
  {blocks: {}, entryBlocks: Object.fromEntries(SURFACES.filter((s) => s !== 'followUp' && s !== 'scene').map((s) => [s, 'announce-gate']))},
  {blocks: Object.fromEntries(SURFACES.map((s) => [s, 'reveal'])), entryBlocks: Object.fromEntries(SURFACES.map((s) => [s, 'reveal']))},
];

const BOOLS = [false, true];
const FRAMES: ReadonlyArray<WorkspaceFrameKind | undefined> = [undefined, 'hand', 'card-actions', 'parliament', 'hydro', 'colonies', 'start'];

/** The two facts that stand apart from the rest of the product: the client's own question · the opening's yielded scene. */
const APART: ReadonlyArray<{client: boolean, startYielded: boolean}> = [
  {client: false, startYielded: false}, {client: true, startYielded: false}, {client: false, startYielded: true},
];

/** The whole product of the facts (the holds are walked one at a time and all together). */
function* everyFacts(task: ConsoleTask | undefined): Generator<QuestionFacts> {
  for (const apart of APART) {
    yield* everyFactsOf(task, apart);
  }
}

function* everyFactsOf(task: ConsoleTask | undefined, apart: {client: boolean, startYielded: boolean}): Generator<QuestionFacts> {
  for (const startFlow of BOOLS) {
    for (const effectDecision of BOOLS) {
      for (const draftFrame of BOOLS) {
        for (const draftClaims of BOOLS) {
          for (const resolutionDraw of BOOLS) {
            for (const servingFrame of FRAMES) {
              for (const host of FRAMES) {
                for (const aside of BOOLS) {
                  for (const boardBranch of BOOLS) {
                    for (const scene of ['', 'final-greenery']) {
                      for (const claimHeld of BOOLS) {
                        for (const {blocks, entryBlocks} of ADMISSIONS) {
                          // (The stack that stands: nothing, or exactly the frames the facts name — both are walked.)
                          for (const standing of BOOLS) {
                            const frames = standing ? [...new Set([servingFrame, host].filter((k): k is WorkspaceFrameKind => k !== undefined))] : [];
                            yield {task, ...apart, startFlow, effectDecision, draftFrame, draftClaims, resolutionDraw, servingFrame, host, frames, handoff: [], aside, lateral: '', boardBranch, scene, claimHeld, blocks, entryBlocks};
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}

const EVERY_OWNER: ReadonlySet<string> = new Set<string>([...ALL_WORKSPACE_KINDS, ...Object.keys(OWNER_SURFACES)]);
const shapeOf = (t: ConsoleTask): string => JSON.stringify(t);

/** The asked shapes — the table the hold walk covers. */
const ASKED_SHAPES: ReadonlyArray<ConsoleTask> = ALL_SHAPES.filter((t) => t.kind !== 'actionMenu');
/** How many deterministic slices the hold walk is cut into (each its own `it`, its own budget). */
const HOLD_ORDER_SLICES = 6;
/** The shapes of slice `k`: their index in the table mod `HOLD_ORDER_SLICES` — every shape in exactly one slice. */
function shapesOfSlice(k: number): ReadonlyArray<ConsoleTask> {
  return ASKED_SHAPES.filter((_, i) => i % HOLD_ORDER_SLICES === k);
}
let factsPerShapeMemo: number | undefined;
/** The points of the product per shape — the same for every shape (the facts never read the task). */
function factsPerShape(): number {
  if (factsPerShapeMemo === undefined) {
    let n = 0;
    for (const _facts of everyFacts(undefined)) {
      n++;
    }
    factsPerShapeMemo = n;
  }
  return factsPerShapeMemo;
}

describe('servingOwner — who serves the question: one total function', function() {
  // (The product is ≈ 7 million points — the admission axis walks the latch too; a budget for the walk, never a timing.)
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);

  it('A QUESTION STANDS when it is asked and the game holds it no more — the server\'s ask alone is none yet (CI 49086681054: the ocean of Palladin\'s step)', () => {
    const space: QuestionFacts = {...QUIET, task: {kind: 'space'}};
    expect(questionStands(ownerOf(space)), 'the placement has the board').to.eq(true);
    for (const block of ['board-story', 'presentation', 'remote-landing', 'sitting-door']) {
      expect(questionStands(ownerOf({...space, blocks: {placement: block}})), `held by ${block}: it stands nowhere, and may wait for that very story`).to.eq(false);
    }
    expect(questionStands(ownerOf({...QUIET, task: {kind: 'party'}})), 'a choice on its own surface').to.eq(true);
    expect(questionStands(ownerOf({...QUIET, task: {kind: 'party'}, aside: true})), 'put aside by the player: seen, and chosen with in mind').to.eq(true);
    expect(questionStands({asked: false}), 'nothing is asked').to.eq(false);
  });

  it('NOT ASKED: nothing asked, and the free action menu — whatever else is true', () => {
    for (const task of [undefined, {kind: 'actionMenu'} as ConsoleTask]) {
      for (const facts of everyFacts(task)) {
        expect(ownerOf(facts)).to.deep.eq({asked: false});
      }
    }
  });

  it('THE SITTING IS NEVER A STEP INSIDE ITSELF: opened under a trade of the office, it is the Parliament\'s below, and waits for no zone that leaves (#567)', () => {
    const sitting: QuestionFacts = {...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, host: 'colonies', zoneAwaited: 'colonies', frames: ['parliament', 'card-actions', 'colonies']};
    expect(ownerOf(sitting)).to.include({owner: 'parliament'}).and.to.not.have.any.keys('host', 'hold');
    expect(ownerOf({...sitting, task: {kind: 'party'}}), 'a delegate of that trade IS its step, a second Parliament inside it').to.include({owner: 'parliament', host: 'colonies'});
  });

  it('TOTAL: every shape × every fact × every hold names exactly ONE known owner — never nobody, never a set, never a throw', () => {
    let points = 0;
    for (const task of ALL_SHAPES.filter((t) => t.kind !== 'actionMenu')) {
      for (const facts of everyFacts(task)) {
        points++;
        const o = ownerOf(facts);
        if (!o.asked || !EVERY_OWNER.has(o.owner) || (o.hold !== undefined && o.hold.by === '')) {
          expect.fail(`${shapeOf(task)} with ${JSON.stringify({...facts, task: undefined})} → ${JSON.stringify(o)}`);
        }
      }
    }
    expect(points, 'the product was walked').to.be.greaterThan(1_000_000);
  });

  it('A REFINEMENT OF THE TABLE: the owner is one the screen shadow\'s row allows — or a frame that earned the kind, the board\'s branch, the opening', () => {
    for (const task of ALL_SHAPES.filter((t) => t.kind !== 'actionMenu')) {
      const row = expectedScreenOwners(task);
      for (const facts of everyFacts(task)) {
        const o = ownerOf(facts) as Extract<Ownership, {asked: true}>;
        const allowed =
          (typeof row !== 'string' && (row as ReadonlyArray<ScreenOwner>).includes(o.owner)) ||
          (o.basis === 'serves' && o.owner === facts.servingFrame) ||
          (o.basis === 'branch' && o.owner === 'board' && facts.boardBranch) ||
          // The table scopes the opening's own questions OUT (`'start'`) — the function names the start for them.
          (o.basis === 'start' && o.owner === 'start') ||
          // …and the kinds it calls `unknown` have the task host here: nobody is never the answer.
          (o.basis === 'fallback' && o.owner === 'task') ||
          // THE CLIENT's OWN QUESTION is the task host's (or a frame's that hosts it), whatever shape it borrows.
          (facts.client && o.owner === 'task');
        if (!allowed) {
          expect.fail(`${shapeOf(task)}: «${o.owner}» (${o.basis}) is not in the row ${JSON.stringify(row)} — facts ${JSON.stringify({...facts, task: undefined})}`);
        }
      }
    }
  });

  /*
   * THE WALK IN SLICES — the FULL product on every run, cut into deterministic `it`s (CI run 46297956786: the one walk
   * of ≈ 7 million points stood 208 s on a good runner and ran past its 600 s budget on a slow one). Every asked shape
   * belongs to exactly one slice (its index mod `HOLD_ORDER_SLICES`); each slice has its own budget and checks it walked
   * every point of its shapes; one more test proves the slices partition the table — a slice can never drop a row.
   */
  for (let k = 0; k < HOLD_ORDER_SLICES; k++) {
    it(`ONE ORDER OF HOLDS — slice ${k + 1}/${HOLD_ORDER_SLICES}: aside · the board's branch · a scene · a claim · admission — the first that is true, and only that one`, () => {
      const shapes = shapesOfSlice(k);
      let points = 0;
      for (const task of shapes) {
        for (const facts of everyFacts(task)) {
          points++;
          expectOneOrderOfHolds(task, facts);
        }
      }
      expect(points, `slice ${k + 1} walked every point of its ${shapes.length} shapes`).to.eq(shapes.length * factsPerShape());
    });
  }

  it('ONE ORDER OF HOLDS — the slices partition the table: every asked shape in exactly one slice, none dropped, none twice', () => {
    const sliced = Array.from({length: HOLD_ORDER_SLICES}, (_, k) => shapesOfSlice(k)).flat().map(shapeOf);
    const whole = ASKED_SHAPES.map(shapeOf);
    expect(sliced.length, 'as many as the table').to.eq(whole.length);
    expect(new Set(sliced).size, 'none twice').to.eq(sliced.length);
    expect([...sliced].sort(), 'the union is the whole table').to.deep.eq([...whole].sort());
    expect(whole.length, 'the table is the asked shapes').to.be.greaterThan(10);
  });

  /** One point of the walk: the first hold that is true, and only that one. */
  function expectOneOrderOfHolds(task: ConsoleTask, facts: QuestionFacts): void {
    const o = ownerOf(facts) as Extract<Ownership, {asked: true}>;
    // (Admission is a door: an owner whose frame already stands is not held at it — the board's branch always enters.)
    const inAlready = !facts.boardBranch && (facts.frames as ReadonlyArray<string>).includes(o.owner);
    // (…and an owner the router OPENS, still to enter, is admitted by ENTRY — nothing of it came up, so no latch of
    //  its family is its own (L4); an owner with no door — the board — keeps presence.)
    const read = o.door !== undefined ? facts.entryBlocks : facts.blocks;
    const admitted = o.admission === undefined || inAlready ||
      ((read[o.admission] ?? '') === '' && (o.door === undefined || (read[o.door] ?? '') === ''));
    // (…the board under the question's own placement is an owner of its own, with the board's door.)
    if (facts.client && o.owner !== 'board') {
      expect(o.admission, 'nothing admits the client\'s own question').to.eq(undefined);
    }
    const yielded = facts.startYielded && o.owner === 'start';
    // (…and so is «set aside»: the player standing on the surface that answers is not away from it.)
    const onItsSurface = (facts.frames as ReadonlyArray<string>).includes(o.owner);
    // (…and the sitting's draw, hosted in the Parliament's stage, while another frame still covers it — the claim of
    // that frame: issue #110, the sitting's colony step on top.)
    const top = facts.frames[facts.frames.length - 1];
    const coveredDraw = task.kind === 'externalDraw' && facts.resolutionDraw && o.host === 'parliament' && top !== undefined &&
      top !== 'parliament' && top !== o.owner && (facts.frames as ReadonlyArray<string>).includes('parliament');
    const expected =
      facts.aside && (facts.boardBranch || !onItsSurface) ? 'aside' :
        facts.boardBranch ? (admitted ? undefined : 'admission') :
          facts.scene !== '' || yielded ? 'scene' :
            facts.claimHeld || coveredDraw ? 'claim' :
              admitted ? undefined : 'admission';
    if (o.hold?.kind !== expected) {
      expect.fail(`${shapeOf(task)}: held by ${JSON.stringify(o.hold)} — expected «${expected}» for ${JSON.stringify({...facts, task: undefined})}`);
    }
    expect(ownerServes(o)).to.eq(expected === undefined);
  }

  it('A HOLD NEVER CHANGES WHO SERVES — only whether they stand (the board\'s branch is an owner, not a hold)', () => {
    for (const task of ALL_SHAPES.filter((t) => t.kind !== 'actionMenu')) {
      for (const startFlow of BOOLS) {
        for (const servingFrame of FRAMES) {
          for (const host of FRAMES) {
            const facts: QuestionFacts = {...QUIET, task, startFlow, servingFrame, host, effectDecision: true, draftFrame: true, draftClaims: true};
            const free = ownerOf(facts) as Extract<Ownership, {asked: true}>;
            for (const held of [{aside: true}, {scene: 'gov-scale-focus'}, {claimHeld: true}, {blocks: {[free.admission ?? 'host']: 'played-hero'}}] as Array<Partial<QuestionFacts>>) {
              const o = ownerOf({...facts, ...held}) as Extract<Ownership, {asked: true}>;
              expect({owner: o.owner, host: o.host, basis: o.basis}, `${shapeOf(task)} held by ${JSON.stringify(held)}`)
                .to.deep.eq({owner: free.owner, host: free.host, basis: free.basis});
            }
            const branch = ownerOf({...facts, boardBranch: true}) as Extract<Ownership, {asked: true}>;
            expect(branch).to.deep.include({owner: 'board', basis: 'branch'});
          }
        }
      }
    }
  });

  it('the fact that CHOOSES is read, one row at a time', () => {
    const owner = (task: ConsoleTask, over: Partial<QuestionFacts> = {}) => {
      const o = ownerOf({...QUIET, task, ...over});
      return o.asked ? `${o.owner}${o.host !== undefined ? `@${o.host}` : ''}` : 'free';
    };
    // A contextual choice is the decision's when a decision can be built for it — else the task host's.
    expect(owner({kind: 'choice', flavor: 'contextual'}, {effectDecision: true})).to.eq('decision');
    expect(owner({kind: 'choice', flavor: 'contextual'})).to.eq('task');
    // The opening's own questions are the start's; the same kinds past it have their own surfaces.
    expect(owner({kind: 'corpFirstAction'}, {startFlow: true})).to.eq('start');
    expect(owner({kind: 'corpFirstAction'})).to.eq('corp-first');
    expect(owner({kind: 'choice', flavor: 'placementOrder'}, {startFlow: true})).to.eq('start');
    expect(owner({kind: 'choice', flavor: 'placementOrder'}, {host: 'hand'}), 'mid-game: the task host, in the chain\'s zone').to.eq('task@hand');
    // The research buy is the draft's while the draft claims it.
    expect(owner({kind: 'cardSelect', mode: 'buy'}, {draftClaims: true})).to.eq('draft');
    expect(owner({kind: 'cardSelect', mode: 'buy'})).to.eq('task');
    expect(owner({kind: 'draftWait'}, {draftFrame: true})).to.eq('draft');
    expect(owner({kind: 'draftWait'})).to.eq('draft-wait');
    // A resolution's draw is the sitting's; any other has its own workspace.
    expect(owner({kind: 'externalDraw'}, {resolutionDraw: true}), 'the same surface, in the stage of the sitting').to.eq('external-draw@parliament');
    expect(owner({kind: 'externalDraw'})).to.eq('external-draw');
    // A colony bonus another seat's trade paid is never a step of somebody's flow.
    expect(owner({kind: 'colonyBonus'}, {host: 'hand'})).to.eq('colonies');
    expect(owner({kind: 'distribute', mode: 'production'})).to.eq('prod-loss');
    // A step of a flow stands in that flow's zone; a frame never hosts itself.
    expect(owner({kind: 'payment'}, {host: 'card-actions'})).to.eq('task@card-actions');
    expect(owner({kind: 'colony'}, {host: 'hand'})).to.eq('colonies@hand');
    expect(owner({kind: 'handSelect'}, {host: 'hand'})).to.eq('hand');
    // A frame that EARNED the kind answers before the kind's own row (the colony resolution's discard).
    expect(owner({kind: 'handSelect'}, {servingFrame: 'colonies'})).to.eq('colonies');
    // …but a kind a PROMPT SURFACE draws is drawn by that surface, hosted by the frame that earned it — a phase root too.
    expect(owner({kind: 'payment'}, {servingFrame: 'draft', draftFrame: true, frames: ['draft']}), 'the draft\'s post-buy payment').to.eq('task@draft');
    expect(owner({kind: 'deckSelect'}, {servingFrame: 'hydro', host: 'card-actions'}), 'the Hydronetwork\'s bonus pick').to.eq('deck-pick@hydro');
    expect(owner({kind: 'cardSelect', mode: 'target'}, {servingFrame: 'hydro'})).to.eq('task@hydro');
    // (A modal of its own is never a step, whoever earned its kind.)
    expect(owner({kind: 'botAttack'}, {servingFrame: 'parliament'})).to.eq('bot-attack');
    // ADMISSION IS A DOOR, NOT A PRESENCE: the Parliament already on the stack stands through a scene of its own sitting;
    // one still to enter waits at the door.
    const blocked = {blocks: {section: 'presentation'}};
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, ...blocked, frames: ['parliament']})).to.not.have.property('hold');
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, ...blocked})).to.deep.include({hold: {kind: 'admission', by: 'presentation'}});
    // THE ENERGY's TURN INTO HEAT holds what is still to enter, never a workspace standing (CI's bottle game 281, #138).
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, scene: 'energy-conversion', frames: ['parliament']}),
      'the sitting standing keeps its screen through the conversion').to.not.have.property('hold');
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, scene: 'energy-conversion'}),
      'a sitting still to enter waits for it').to.deep.include({hold: {kind: 'scene', by: 'energy-conversion'}});
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, scene: 'final-greenery', frames: ['parliament']}),
      'a scene that takes the screen whole holds the standing one too').to.deep.include({hold: {kind: 'scene', by: 'final-greenery'}});
    // THE SCREEN BEING HANDED OVER to the owner is a hold of the owner — the leaving surface is what stands.
    expect(ownerOf({...QUIET, task: {kind: 'cardSelect', mode: 'buy'}, draftClaims: true, host: 'parliament', handoff: ['draft']}))
      .to.deep.include({owner: 'draft', hold: {kind: 'scene', by: 'handoff'}});
    // THE PLAYER'S OWN LOOK OVER A LIVE PLACEMENT (the hand opened over the cells): the board is still the owner, and
    // it waits for the player — whatever else would hold it.
    expect(ownerOf({...QUIET, task: {kind: 'space'}, boardBranch: true, lateral: 'hand', blocks: {placement: 'remote-landing'}}))
      .to.deep.include({owner: 'board', basis: 'branch', hold: {kind: 'aside', by: 'lateral:hand'}});
    expect(ownerOf({...QUIET, task: {kind: 'space'}, lateral: 'hand'})).to.deep.include({hold: {kind: 'aside', by: 'lateral:hand'}});
    // SET ASIDE holds an owner the player is AWAY from — never the workspace they stand on.
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, aside: true})).to.deep.include({owner: 'parliament', hold: {kind: 'aside', by: 'the player set it aside'}});
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, aside: true, frames: ['parliament']})).to.not.have.property('hold');
    // THE ROUTER's DOOR: a workspace the router opens enters through the arrival chain's admission too — and a
    // workspace that already stands is past both.
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, blocks: {followUp: 'card-arrival'}}))
      .to.deep.include({owner: 'parliament', hold: {kind: 'admission', by: 'card-arrival'}});
    expect(ownerOf({...QUIET, task: {kind: 'parliamentPhase', stage: 'close'}, blocks: {followUp: 'card-arrival'}, frames: ['parliament']})).to.not.have.property('hold');
    expect(ownerOf({...QUIET, task: {kind: 'colony'}, blocks: {section: 'reveal', followUp: 'card-arrival'}}))
      .to.deep.include({hold: {kind: 'admission', by: 'reveal'}});
    // …AND A SURFACE THAT STANDS BY ITS OWN LIFETIME OUTSIDE THE STACK IS PAST THE DOOR TOO (`standing`): a
    // resolution's draw embedded in the sitting's stage has no frame — its cards arriving raise the door's block
    // behind it and it keeps the screen (the band's last FALLBACK of the suite: «held: admission > externalDraw»).
    const sittingDraw = {...QUIET, task: {kind: 'externalDraw'} as const, resolutionDraw: true, frames: ['parliament'] as const, blocks: {followUp: 'card-arrival'}};
    expect(ownerOf(sittingDraw), 'still to enter: held at the door').to.deep.include({owner: 'external-draw', host: 'parliament', hold: {kind: 'admission', by: 'card-arrival'}});
    expect(ownerOf({...sittingDraw, standing: ['external-draw']}), 'standing in the stage: let in').to.deep.include({owner: 'external-draw', host: 'parliament'}).and.not.have.property('hold');
    // (It answers the ADMISSION step only: a question set aside is aside, whatever stands outside the stack.)
    expect(ownerOf({...sittingDraw, standing: ['external-draw'], aside: true})).to.deep.include({hold: {kind: 'aside', by: 'the player set it aside'}});
    // (…and only for the owner it names.)
    expect(ownerOf({...QUIET, task: {kind: 'colony'}, blocks: {section: 'reveal'}, standing: ['external-draw']})).to.deep.include({hold: {kind: 'admission', by: 'reveal'}});
    expect(questionFactsDigest({...sittingDraw, standing: ['external-draw']}), 'the fact is in the evidence a disagreement is read by').to.contain('standing [external-draw]');
    // …AND BEFORE THE STAGE's ZONE IS PUBLISHED THE DRAW IS HELD BY ITS HOST's CLAIM (the embed contract, rule 4 — it
    // renders nowhere; the sitting walks its beats and the press is the sitting's). The shell's fact is `claimHeld`
    // (`routerController.questionFacts` — a resolution's draw with no embed target yet). Without it the function said
    // «the draw serves» for the whole walk: thirty-three presses of one whole game under `own:externalDraw` on the
    // Parliament's rung (the autopilot's passes, bottle and browser alike, 2026-11-24).
    // …AND THE SITTING's OWN TILE waits behind its door to the board («К полю» — `parliamentPlacementDoorClosed`, the
    // placement's second hold): the shell names it as the placement's block, and the board is held as said — whatever
    // screen of the player's own stands over the sitting.
    const behindTheDoor = ownerOf({...QUIET, task: {kind: 'space'}, frames: ['parliament', 'colonies'], blocks: {placement: 'sitting-door'}});
    expect(behindTheDoor).to.deep.include({owner: 'board', hold: {kind: 'admission', by: 'sitting-door'}});
    expect(bandRungOf(behindTheDoor), 'the press is the player\'s, where they stand').to.eq('held:admission');
    const walking = {...QUIET, task: {kind: 'externalDraw'} as const, resolutionDraw: true, frames: ['parliament'] as const, claimHeld: true};
    expect(ownerOf(walking)).to.deep.include({owner: 'external-draw', host: 'parliament', hold: {kind: 'claim', by: 'parliament'}});
    expect(bandRungOf(ownerOf(walking)), 'the press is the player\'s — the sitting\'s section takes it').to.eq('held:claim');
    expect(bandRungOf(ownerOf({...walking, claimHeld: false, standing: ['external-draw']})), 'the zone stands: the draw\'s own rung').to.eq('own:externalDraw');
    // THE DRAFT's WAITING BANNER (no draft frame) is a surface of the host's family: under the announce's gate it waits.
    expect(ownerOf({...QUIET, task: {kind: 'draftWait'}})).to.deep.include({owner: 'draft-wait'}).and.not.have.property('hold');
    expect(ownerOf({...QUIET, task: {kind: 'draftWait'}, blocks: {host: 'announce-gate'}})).to.deep.include({owner: 'draft-wait', hold: {kind: 'admission', by: 'announce-gate'}});
    // THE PLAYER'S OWN LOOK OVER THE OPENING: the start is still the owner, and it waits for the player.
    expect(ownerOf({...QUIET, task: ALL_SHAPES.find((t) => t.kind === 'startSequence'), startFlow: true, frames: ['start', 'colonies'], lateral: 'colonies'}))
      .to.deep.include({owner: 'start', hold: {kind: 'aside', by: 'lateral:colonies'}});
    // THE CLIENT's OWN QUESTION: the task host's, in the flow's zone, with no door — and the player may still set it aside.
    expect(ownerOf({...QUIET, task: {kind: 'payment'}, client: true, blocks: {host: 'card-arrival'}})).to.deep.eq({asked: true, owner: 'task', basis: 'row'});
    expect(ownerOf({...QUIET, task: {kind: 'payment'}, client: true, host: 'standard-projects', frames: ['standard-projects']}))
      .to.deep.eq({asked: true, owner: 'task', basis: 'row', host: 'standard-projects'});
    expect(ownerOf({...QUIET, task: {kind: 'cardSelect', mode: 'target'}, client: true, aside: true})).to.deep.include({hold: {kind: 'aside', by: 'the player set it aside'}});
    // THE OPENING THAT YIELDED ITS SCENE still owns its question, and waits; nobody else is touched by it.
    expect(ownerOf({...QUIET, task: ALL_SHAPES.find((t) => t.kind === 'startSequence'), startFlow: true, startYielded: true, frames: ['start']}))
      .to.deep.include({owner: 'start', hold: {kind: 'scene', by: 'start-yielded'}});
    expect(ownerOf({...QUIET, task: {kind: 'payment'}, startFlow: true, startYielded: true, host: 'start', frames: ['start']})).to.not.have.property('hold');
    // THE OPENING THAT HAS NOT COME BACK YET — a bonus-action window ended on an answer that carries the acting
    // workspace's outcome and the opening's next question («Фора» → «Поиск жизни»: the verdict stands, the second
    // prelude is already asked — game 906 of the third hundred): the start owns it and waits behind that outcome.
    expect(ownerOf({...QUIET, task: ALL_SHAPES.find((t) => t.kind === 'startSequence'), startBehind: 'outcome:card-actions', host: 'card-actions', frames: ['card-actions']}))
      .to.deep.include({owner: 'start', hold: {kind: 'scene', by: 'outcome:card-actions'}});
    expect(ownerOf({...QUIET, task: {kind: 'payment'}, startBehind: 'outcome:card-actions', host: 'card-actions', frames: ['card-actions']})).to.not.have.property('hold');
    // A STEP WHOSE OWN FRAME STANDS WITH NO ZONE YET (game 1013 — the colony step of a law, pushed under a card the
    // player was reading, the sitting's stage still to publish its field): the question is the frame's, and it waits.
    expect(ownerOf({...QUIET, task: {kind: 'colony'}, servingFrame: 'colonies', host: 'colonies', frames: ['parliament', 'colonies'], zoneAwaited: 'colonies'}))
      .to.deep.include({owner: 'colonies', hold: {kind: 'claim', by: 'zone of colonies'}});
    expect(ownerOf({...QUIET, task: {kind: 'colony'}, servingFrame: 'colonies', host: 'colonies', frames: ['parliament', 'colonies']})).to.not.have.property('hold');
    // A PHASE WORKSPACE STILL TELLING ITS CONCLUSION (CI #153 · #154 — the draft's closing beat over the next generation's
    // first questions): another owner's question waits for it to leave; its own step is its own.
    const receipt = {...QUIET, draftFrame: true, frames: ['draft'] as Array<WorkspaceFrameKind>, concluding: 'draft'};
    expect(ownerOf({...receipt, task: {kind: 'corpFirstAction'}})).to.deep.include({owner: 'corp-first', hold: {kind: 'scene', by: 'concluding:draft'}});
    expect(bandRungOf(ownerOf({...receipt, task: {kind: 'corpFirstAction'}})), 'the pad goes to the screen that stands').to.eq('held:scene');
    expect(ownerOf({...receipt, task: {kind: 'colony'}})).to.deep.include({owner: 'colonies', hold: {kind: 'scene', by: 'concluding:draft'}});
    expect(ownerOf({...receipt, task: {kind: 'cardSelect', mode: 'buy'}, draftClaims: true}), 'the draft\'s own question').to.not.have.property('hold');
    expect(questionFactsDigest({...receipt, task: {kind: 'colony'}})).to.contain('concluding draft');
    // A PHASE ROOT is never a step in somebody's zone.
    expect(owner({kind: 'cardSelect', mode: 'buy'}, {draftClaims: true, host: 'parliament'})).to.eq('draft');
    expect(owner({kind: 'cardSelect', mode: 'draft'}, {host: 'hand'})).to.eq('draft');
    // A modal of its own is never a step of somebody's flow.
    expect(owner({kind: 'botAttack'}, {host: 'parliament'})).to.eq('bot-attack');
    expect(owner({kind: 'spendHeat'}, {host: 'card-actions'})).to.eq('lanes');
  });

  /*
   * L4 — THE GATE REACHES THE FUNCTION BY ENTRY FOR AN OWNER STILL TO ENTER (CI's browser game 678 generation 17 —
   * `MISS:held:announce-gate ×17`, `pad-MISS:section:board ×6`; the SEAM of O1-owner-law-plan): the question's frame was
   * gone and the beat re-born HELD — the plate stood — while the family that admits the owner had been LATCHED in for
   * that prompt: its presence read «admitted», and the router's door (`followUp`) never names the gate. «hand serves, no
   * hold» under the very plate that held it. A presence latch is for a surface that came up; an owner the router OPENS
   * and whose frame does not stand is read by its ENTRY. Only that answer moves: a frame that stands is in (the door is
   * behind it), and an owner with no door (the board under a latched placement) keeps its presence.
   */
  it('L4 — a door owner whose frame does not stand is read by ENTRY: its family latched in, the gate up ⇒ held by the gate; standing ⇒ served; no door ⇒ unmoved', () => {
    const doorOwners: Array<string> = [];
    for (const task of ALL_SHAPES.filter((t) => t.kind !== 'actionMenu')) {
      const quiet = ownerOf({...QUIET, task}) as Extract<Ownership, {asked: true}>;
      if (quiet.door === undefined || quiet.admission === undefined || quiet.basis === 'start') {
        continue;
      }
      doorOwners.push(task.kind);
      // Latched in by presence (the family's block reads '' for this prompt), the gate up by entry.
      const latched: QuestionFacts = {...QUIET, task, blocks: {[quiet.admission]: '', [quiet.door]: ''}, entryBlocks: {[quiet.admission]: 'announce-gate'}};
      expect(ownerOf(latched), `${shapeOf(task)}: the plate holds it — by entry`).to.deep.include({owner: quiet.owner, hold: {kind: 'admission', by: 'announce-gate'}});
      // (…and the facts' own line says where the hold comes from — a `blocks` list without the gate beside «held
      //  admission:announce-gate» named its source nowhere.)
      expect(questionFactsDigest(asBuilt(latched)), `${shapeOf(task)}: the digest names the gate by entry`).to.match(/entry \[[^\]]*announce-gate/);
      const standing: QuestionFacts = {...latched, frames: [quiet.owner as WorkspaceFrameKind]};
      expect(ownerServes(ownerOf(standing)), `${shapeOf(task)}: a frame that stands was let in`).to.eq(true);
    }
    expect(doorOwners, 'the door owners are read').to.include.members(['handSelect', 'colony', 'parliamentPhase', 'externalDraw']);
    const board: QuestionFacts = {...QUIET, task: {kind: 'space'} as ConsoleTask, blocks: {placement: ''}, entryBlocks: {placement: 'announce-gate'}};
    expect(ownerServes(ownerOf(board)), 'the board has no door — its cells stay live under a latched placement').to.eq(true);
  });

  it('the hosted owners are the kinds the shadow calls hostable — a host never carries what cannot be a step', () => {
    for (const task of ALL_SHAPES.filter((t) => t.kind !== 'actionMenu')) {
      const o = ownerOf({...QUIET, task, host: 'card-actions'}) as Extract<Ownership, {asked: true}>;
      if (o.host !== undefined) {
        expect(hostableStep(task.kind), `${shapeOf(task)} is hosted as a step`).to.eq(true);
      }
    }
  });
});
