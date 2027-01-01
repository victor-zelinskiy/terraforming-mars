/*
 * @console-shared LIVE — console native stands on this file.
 *
 * WHO SERVES THE QUESTION — ONE pure, TOTAL function (FREEZE ZERO, the second phase, stage 2 —
 * docs/claude/console/freeze-zero/PLAN.md § 8: «one owner per question, by a total function»).
 *
 * The server asks a seat ONE question at a time. Who answers it on screen is decided today in about twenty-five
 * computeds of the shell's controllers (each surface's own `v-if`), re-derived in the pad's ladder (33 ordered rungs)
 * and twice more in the command bar (≈ 35 and ≈ 60 ordered branches) — and CHECKED from the outside by three nets that
 * hold a second opinion: the screen shadow (`screenDirector.ts` — a table of the owners that MAY serve each kind),
 * the start shadow, the leak detector's stranded check. Every disagreement between those copies is a freeze class
 * («the pad goes to a surface that is not mounted», «the start serves nothing», «misserved»), and the map of
 * 2026-11-19 found the copies already apart: the pad and the bar write the task host's condition with half of the
 * terms its own `v-if` has; the bar and the pad order the composites differently.
 *
 * This function is the ONE opinion: for the facts of a question it names EXACTLY ONE owner — never «unknown», never
 * a set — and, when that owner may not stand yet, the ONE reason it is held and by what. The surfaces, the pad and the
 * bar are to be DERIVED from it (the wiring is the stage's second half; until then nothing reads this module but its
 * spec and the shadow that measures it against the screen).
 *
 * WHAT IT IS MADE OF. The owner of a kind is the shadow's own table narrowed to a decision: where a row holds two
 * owners, the fact that chooses between them is an input here (`effectDecision`, `draftFrame`, `startFlow`, …) — the
 * spec proves the function never names an owner the table does not allow (`tests/console/servingOwner.spec.ts`). The
 * holds are the shell's own, in ONE order: the player's park first (their choice outranks everything), then the
 * task's own nested placement (the board answers a branch of the question), a bounded scene of the game, a claim
 * whose zone is not standing, an admission block.
 *
 * Pure: no Vue, no DOM, no clock.
 */
import type {ConsoleTask} from '@/client/console/consoleTaskRouter';
import type {PromptSurface} from '@/client/console/consolePromptAdmission';
import type {WorkspaceFrameKind} from '@/client/console/consoleWorkspaceStack';
import {hostableStep} from '@/client/console/screenDirector';
import type {ScreenOwner} from '@/client/console/screenDirector';

/** The facts of the question — everything the decision reads, as plain data (the shell gathers them once). */
export type QuestionFacts = {
  /** The server's one question as the router classifies it (`taskFor`) — `undefined`: nothing is asked of this seat, or only an optional input. */
  task: ConsoleTask | undefined;
  /**
   * THE QUESTION IS THE CLIENT's OWN — a payment or a pick the player's own composer raised (a standard project's
   * price, a law's «where»: `pendingClientPayment` / `pendingClientPick`). `task` is then that question, the task host
   * answers it, and NOTHING ADMITS IT: it is the next step of a press the player has just made, never an arrival.
   * (The real browser's first whole reading, 2026-11-20: «nothing is asked, and the task host took the press».)
   */
  client: boolean;
  /** The opening owns the question: the start's frame is live and the question is one of its own (`startOwned`). */
  startFlow: boolean;
  /**
   * THE OPENING HAS YIELDED ITS SCENE — its frame stands and its scene is hidden for a screen it cannot host (the
   * board's story of a placement it made, a band that stands on its own — `startSceneVisible`). The start still owns
   * its question, and it waits. (The same reading: «says start, the pad gave the board».)
   */
  startYielded: boolean;
  /**
   * THE OPENING's RETURN WAITS BEHIND A WORKSPACE's OUTCOME ('' — behind nobody's; else that workspace): a bonus-action
   * window ended on an answer that carries the acting workspace's outcome AND the opening's next question
   * (`startReturnBehindOutcome`). The start owns the question and waits; the press is the outcome's.
   */
  startBehind?: string;
  /**
   * THE STEP ON TOP OF THE STACK WAITS FOR ITS ZONE ('' — it renders; else its kind): its frame stands, so the question
   * is its — and it renders nowhere until its host's zone does (`workspaceStackAwaitsZone`; in a sitting: the flight
   * of the payout that came with the question). A frame on the stack was «let in» for the admission's purposes, but
   * a frame that does not render serves nobody yet.
   */
  zoneAwaited?: string;
  /**
   * A PHASE WORKSPACE STILL TELLS ITS CONCLUSION ('' — none; else its kind): its flow is over (the research is bought,
   * the draft packet taken) and its closing beat still reads on screen (the draft's «ГОТОВО» — `draftCompletionHolding`).
   * A question of ANOTHER owner waits for it to leave: the surfaces go in turn (invariant 16) — the corporation's first
   * action rose over the draft's receipt plate, its colony pick under it (CI #153 · #154, the monkey's `*-adjourn`
   * tables: the bar parted, the pad pressed into the leaving draft). Its own step (the post-buy payment) is its own.
   */
  concluding?: string;
  /** `buildEffectDecision` builds a decision for this prompt (a contextual choice with its marker). */
  effectDecision: boolean;
  /** The draft workspace's frame is known to the stack. */
  draftFrame: boolean;
  /** The draft claims this task (`draftClaimsTask` — the research buy inside the draft workspace). */
  draftClaims: boolean;
  /** An external draw asked by a resolution of the Parliament (the sitting hosts it). */
  resolutionDraw: boolean;
  /** A live or parked frame that EARNED the task's kind at runtime (its `serves` — the Hydronetwork's bonus offer, the
   *  colony resolution's discard, a party action's discard in the action centre) — `frameServing(kind)`. */
  servingFrame: WorkspaceFrameKind | undefined;
  /** The flow's host for a step right now (`workspaceHostForStep()` — the top frame while it hosts). */
  host: WorkspaceFrameKind | undefined;
  /** The workspaces whose frame STANDS on the live stack — admission is a door: one that is in is not held at it. */
  frames: ReadonlyArray<WorkspaceFrameKind>;
  /**
   * …and the owners whose surface STANDS BY ITS OWN LIFETIME OUTSIDE THE STACK — a resolution's draw embedded in the
   * sitting's stage has no frame of its own: its presence is the published zone (`externalDrawEmbedTarget`). It was
   * let in exactly as a frame is; a door that closes behind it (its own cards arriving — `followUp: card-arrival`)
   * does not take it off the screen. Read at the ADMISSION step only: «set aside» is still the stack's to answer.
   */
  standing?: ReadonlyArray<ScreenOwner>;
  /** The workspaces whose ENTRY waits for the screen's hand-over (`handoffPendingEntries` — the sitting handing the
   *  screen to the draft): the surface on screen is the one that is leaving. */
  handoff: ReadonlyArray<WorkspaceFrameKind>;
  /** The player set the question aside («свернуть» — `consoleState.task.deferred`, a collapsed stack that serves it). */
  aside: boolean;
  /** THE PLAYER'S OWN LOOK OVER A LIVE PLACEMENT — the reversible workspace they opened over the cells ('' — none):
   *  one B back to the board, and until then the cells wait for the player (the shadow's `lateral`). */
  lateral: string;
  /** The task's own nested placement stands on the board (`taskSpacePending` — the WGT ocean, the final greenery). */
  boardBranch: boolean;
  /** A bounded scene of the game holds the screen, by its name ('' — none): the final greenery, the scale focus, the
   *  energy conversion, a client hand pick, the finale. */
  scene: string;
  /** The question is claimed by a workspace whose zone does not stand yet, or whose beat still plays (`…HeldForWorkspace`). */
  claimHeld: boolean;
  /** The admission block of each surface that could admit an owner ('' or absent — admitted). */
  blocks: Partial<Record<PromptSurface, string>>;
  /**
   * …and the same surfaces by ENTRY — «may it COME ALIVE now?», never the presence latch of a surface that came up for
   * this prompt (`promptAdmissionBlock`, raw). Read for an owner the router OPENS (a `door`) whose frame does not
   * stand: a latch is a surface's that came up, and an owner still to enter has none (L4). REQUIRED: a builder of the
   * facts that forgot it would hand the function the presence latch for every door owner, silently.
   */
  entryBlocks: Partial<Record<PromptSurface, string>>;
};

/** Why the owner does not stand yet — ONE reason, the first of the order in `servingOwnerOf`. */
export type OwnerHoldKind = 'aside' | 'scene' | 'claim' | 'admission';

export type ServingOwner = {
  /** The ONE surface that answers this question. */
  owner: ScreenOwner;
  /** The workspace whose zone hosts it as a step of its flow — absent: it stands on its own. */
  host?: WorkspaceFrameKind;
  /** Why this owner: the kind's row · a frame that earned the kind · the opening · the board under a nested placement · a
   *  kind no surface was ever written for (the task host's native renderer takes it, never «nobody»). */
  basis: 'row' | 'serves' | 'start' | 'branch' | 'fallback';
  /** The admission surface that governs it (what `blocks` is read by) — absent: nothing admits it, it stands at once. */
  admission?: PromptSurface;
  /**
   * THE ROUTER's DOOR — a workspace the router OPENS for the question (`openShellTaskSurface`) enters through the
   * arrival chain's admission too (`followUp`: what came with the question plays first), beside its own. The pad's
   * first whole reading named it (the bottle, 606 tables, 2026-11-20 — «says parliament, the pad gave the board»: the
   * sitting's door behind a card still arriving); the look's measure had met the same picture a second at a time.
   */
  door?: PromptSurface;
  /** Held — and by what. Absent: it SERVES. */
  hold?: {kind: OwnerHoldKind, by: string};
};

export type Ownership = {asked: false} | ({asked: true} & ServingOwner);

/**
 * THE PROMPT SURFACES — the owners that exist only to DRAW a question (the task host, a decision, the deck pick, the
 * dedicated panels). Never a frame of the stack: when a workspace serves a question through one of them, the surface
 * is a step in that workspace's zone.
 */
const PROMPT_OWNERS: ReadonlySet<ScreenOwner> = new Set<ScreenOwner>([
  'task', 'decision', 'deck-pick', 'gov-support', 'prod-loss', 'lanes', 'ares', 'bot-attack', 'corp-first',
]);

/** The PHASE ROOTS — a screen of their own for a whole phase: never a step in somebody's zone, whatever stands on top. */
const ROOT_OWNERS: ReadonlySet<ScreenOwner> = new Set<ScreenOwner>(['draft', 'start', 'endgame']);

/** The owner of the kind — the table's row narrowed to ONE by the fact that chooses. */
function ownerOfKind(task: ConsoleTask, f: QuestionFacts): {owner: ScreenOwner, basis: ServingOwner['basis'], admission?: PromptSurface, door?: PromptSurface} {
  switch (task.kind) {
  case 'actionMenu':
    // (Never reached — the caller answers «not asked»: the player is free to stand anywhere.)
    return {owner: 'board', basis: 'row'};
  case 'space':
    return {owner: 'board', basis: 'row', admission: 'placement'};
  case 'choice':
    switch (task.flavor) {
    case 'wgt': return {owner: 'gov-support', basis: 'row', admission: 'host'};
    case 'contextual': return {owner: f.effectDecision ? 'decision' : 'task', basis: 'row', admission: 'host'};
    case 'deltaBonus':
    case 'espionage': return {owner: 'hydro', basis: 'row', admission: 'followUp'};
    // The start hosts it as its own step in the opening; past it, the task host (teleported into the chain's zone).
    case 'placementOrder': return f.startFlow ? {owner: 'start', basis: 'start', admission: 'scene'} : {owner: 'task', basis: 'row', admission: 'host'};
    default: return {owner: 'task', basis: 'row', admission: 'host'};
    }
  case 'awardFunding': return {owner: 'awards', basis: 'row', admission: 'section', door: 'followUp'};
  case 'player':
  case 'amount':
  case 'resource':
  case 'payment': return {owner: 'task', basis: 'row', admission: 'host'};
  case 'distribute': return {owner: task.mode === 'production' ? 'prod-loss' : 'task', basis: 'row', admission: 'host'};
  // (The draft workspace is entered through the announce's door — a flow beat: its admission is the section's.)
  // (…and with no draft frame the tray's banner is a surface of the HOST's family: under the announce's gate it waits
  // as every such surface does — the suite's one `MISS:held:optional`, `console-draft-workspace`: the function said
  // the banner serves at once where the shadow, rightly, read the question held.)
  case 'draftWait': return f.draftFrame ? {owner: 'draft', basis: 'row', admission: 'section'} : {owner: 'draft-wait', basis: 'row', admission: 'host'};
  case 'cardSelect':
    if (task.mode === 'draft') {
      return {owner: 'draft', basis: 'row', admission: 'section'};
    }
    return task.mode === 'buy' && f.draftClaims ? {owner: 'draft', basis: 'row', admission: 'section'} : {owner: 'task', basis: 'row', admission: 'host'};
  case 'deckSelect': return {owner: 'deck-pick', basis: 'row', admission: 'host'};
  case 'handSelect': return {owner: 'hand', basis: 'row', admission: 'section', door: 'followUp'};
  case 'projectCard':
    if (task.mode === 'playFromHand') {
      return {owner: 'hand', basis: 'row', admission: 'section', door: 'followUp'};
    }
    return task.mode === 'standardProject' ? {owner: 'standard-projects', basis: 'row', admission: 'section', door: 'followUp'} : {owner: 'task', basis: 'row', admission: 'host'};
  case 'colony':
  case 'colonyBonus': return {owner: 'colonies', basis: 'row', admission: 'section', door: 'followUp'};
  case 'party':
  case 'parliamentPhase':
  case 'chairmanQuest': return {owner: 'parliament', basis: 'row', admission: 'section', door: 'followUp'};
  // (A resolution's draw is the SAME surface, standing in the sitting's stage — `servingOwnerOf` names that host.)
  case 'externalDraw': return {owner: 'external-draw', basis: 'row', admission: 'section', door: 'followUp'};
  case 'venusBonus': return {owner: 'lanes', basis: 'row', admission: 'scaleBonus'};
  case 'spendHeat': return {owner: 'lanes', basis: 'row', admission: 'host'};
  case 'botAttack': return {owner: 'bot-attack', basis: 'row', admission: 'host'};
  case 'aresGlobal': return {owner: 'ares', basis: 'row', admission: 'host'};
  case 'initialDraft':
  case 'startSequence': return {owner: 'start', basis: 'start', admission: 'scene'};
  // Inside the opening the start serves it; past it (a merger) — its own confirm.
  case 'corpFirstAction': return f.startFlow ? {owner: 'start', basis: 'start', admission: 'scene'} : {owner: 'corp-first', basis: 'row', admission: 'standaloneModal'};
  // A KIND NO SURFACE WAS WRITTEN FOR is never «nobody»: the task host's native renderer takes it (a bare AndOptions,
  // a prompt type the router does not know) — the shell's own computeds answer `undefined` there today, which is a
  // question standing with no owner by construction.
  case 'composite':
  case 'unknown': return {owner: 'task', basis: 'fallback', admission: 'host'};
  }
}

/**
 * WHO SERVES THE QUESTION. TOTAL: every input names one answer — «not asked», or ONE owner with at most ONE hold.
 *
 * The order of the holds is the shell's own, written once:
 *   1. ASIDE     — the player parked the question: their choice outranks every scene and every block;
 *   2. the BOARD — the task's own nested placement stands: a branch of the question is answered on the board (that
 *                  is an owner, not a hold);
 *   3. a SCENE   — a bounded scene of the game has the screen (for the opening: it has yielded its own);
 *   4. a CLAIM   — a workspace owns the question and its zone does not stand yet;
 *   5. ADMISSION — the surface that admits the owner names a block, and the owner is still to ENTER (a workspace
 *                  whose frame already stands was let in: a block is a door, never a presence).
 */
export function servingOwnerOf(f: QuestionFacts): Ownership {
  const task = f.task;
  if (task === undefined || task.kind === 'actionMenu') {
    return {asked: false};
  }
  // (The client's own question is the task host's, with no door — whatever the server's kind of the same shape has.)
  const row: ReturnType<typeof ownerOfKind> = f.client ? {owner: 'task', basis: 'row'} : ownerOfKind(task, f);
  // A FRAME THAT EARNED THE KIND at runtime answers before the kind's own row (the Hydronetwork's bonus offer, the
  // colony resolution's discard): the flow that asked is the flow that hears the answer. Never over the opening's own.
  // …WHERE THE ROW IS A WORKSPACE's. A kind a PROMPT SURFACE draws is still drawn by that surface — the frame that
  // earned it is its HOST (the draft's post-buy payment is the task host in the draft's pay slot; the Hydronetwork's
  // bonus pick is the deck pick in its zone). Naming the frame the owner there took the surface down under the very
  // flow that embeds it (the swap's first e2e on the box, 2026-11-21: Helion's heat payment after a research buy).
  const promptRow = PROMPT_OWNERS.has(row.owner);
  const earned = !f.client && !promptRow && row.basis !== 'start' && f.servingFrame !== undefined && f.servingFrame !== row.owner;
  const base: ServingOwner = earned ?
    {owner: f.servingFrame as WorkspaceFrameKind, basis: 'serves', ...(row.admission !== undefined ? {admission: row.admission} : {}), ...(row.door !== undefined ? {door: row.door} : {})} :
    {owner: row.owner, basis: row.basis, ...(row.admission !== undefined ? {admission: row.admission} : {}), ...(row.door !== undefined ? {door: row.door} : {})};
  // A step of a flow stands in that flow's zone — for the kinds that CAN be a step (the shadow's `HOSTABLE`: a modal
  // or a screen of its own never is), never inside itself, never the opening's own surface. A resolution's draw is a
  // step of the SITTING whatever stands on top: the Parliament hosts it in its stage.
  // (…and the frame that EARNED a prompt surface's kind hosts it, even where the stack names no host: a phase root
  // hosts no step by the stack's rule, and embeds the task host all the same.)
  const host = task.kind === 'externalDraw' && f.resolutionDraw ? 'parliament' :
    promptRow && !f.client && f.servingFrame !== undefined ? f.servingFrame : f.host;
  // (THE SITTING IS ONE, and it is never a step inside itself: a trade made from the office stands over the Parliament — parliament ⊃ card-actions ⊃
  // colonies — when the sitting opens, and it opens on the Parliament below. Read as a step of the colonies, it waited for a zone that was leaving: the
  // gate's `EXTRA:claim`, #567.)
  const ownSitting = task.kind === 'parliamentPhase' && f.frames.includes('parliament');
  const hosted = host !== undefined && host !== base.owner && !ownSitting && base.basis !== 'start' && !ROOT_OWNERS.has(base.owner) && hostableStep(task.kind);
  const owner: ServingOwner = hosted ? {...base, host} : base;

  // SET ASIDE — unless the player STANDS ON THE SURFACE THAT ANSWERS IT (the record's own «on-its-surface»,
  // `setAside.ts`): a workspace whose frame is on the live stack serves its question whatever the record still says —
  // the third reading in a real browser (CI `fz3` · duo, 2026-11-19): the Parliament serving its sitting for eight
  // looks under a record nobody had taken up yet. A parked or a yielded frame is not on the live stack; the board
  // under the task's own placement is no frame at all — a placement set aside is aside.
  if (f.aside && (f.boardBranch || !f.frames.includes(owner.owner as WorkspaceFrameKind))) {
    return {asked: true, ...owner, hold: {kind: 'aside', by: 'the player set it aside'}};
  }
  if (f.lateral !== '') {
    const placed: ServingOwner = f.boardBranch ? {owner: 'board', basis: 'branch', admission: 'placement'} : owner;
    return {asked: true, ...placed, hold: {kind: 'aside', by: `lateral:${f.lateral}`}};
  }
  if (f.boardBranch) {
    return {asked: true, owner: 'board', basis: 'branch', admission: 'placement', ...holdOf('placement', f.blocks)};
  }
  // (…THE ENERGY's TURN INTO HEAT is a RAIL story that holds the NEXT view's commit — and with it every surface of the
  // next phase still to ENTER (`energyConversionTransition`): a workspace already standing on the stack keeps its screen
  // through it, as through a block of its own (the door, not the presence — below). The sitting's results stood while
  // the view that closes the Parliament waited for the conversion: «EXTRA: says parliament held by
  // scene:energy-conversion, painted parliament» — CI's bottle, game 281, #138.)
  if (f.scene !== '' && !(f.scene === 'energy-conversion' && f.frames.includes(owner.owner as WorkspaceFrameKind))) {
    return {asked: true, ...owner, hold: {kind: 'scene', by: f.scene}};
  }
  if (f.startYielded && owner.owner === 'start') {
    return {asked: true, ...owner, hold: {kind: 'scene', by: 'start-yielded'}};
  }
  // …AND THE OPENING THAT HAS NOT COME BACK YET: the workspace it lent the screen to still shows its outcome.
  if ((f.startBehind ?? '') !== '' && owner.owner === 'start') {
    return {asked: true, ...owner, hold: {kind: 'scene', by: f.startBehind ?? ''}};
  }
  // THE SCREEN IS BEING HANDED OVER to this very owner: what stands is the surface that is leaving (the measure's
  // second disagreement — the research buy the draft claims, with the sitting still on screen).
  if (f.handoff.includes(owner.owner as WorkspaceFrameKind)) {
    return {asked: true, ...owner, hold: {kind: 'scene', by: 'handoff'}};
  }
  // …AND THE SURFACE STILL TELLING ITS CONCLUSION: a question of another owner waits for it to leave (it absorbs the
  // press meanwhile — the draft's closing beat is the screen's).
  if ((f.concluding ?? '') !== '' && owner.owner !== f.concluding && owner.host !== f.concluding) {
    return {asked: true, ...owner, hold: {kind: 'scene', by: `concluding:${f.concluding}`}};
  }
  if (f.claimHeld) {
    return {asked: true, ...owner, hold: {kind: 'claim', by: owner.host ?? 'the claiming workspace'}};
  }
  // …AND A STEP WHOSE OWN FRAME STANDS WITH NO ZONE YET (the third hundred's game 1013 — the colony step of a law
  // inside the sitting, its frame pushed with the question, the stage's field still to stand: «says colonies,
  // painted parliament»): the claim is the frame's, the zone its host's.
  if ((f.zoneAwaited ?? '') !== '' && (f.zoneAwaited === owner.owner || f.zoneAwaited === owner.host)) {
    return {asked: true, ...owner, hold: {kind: 'claim', by: `zone of ${f.zoneAwaited}`}};
  }
  // …AND A STEP WHOSE HOST ANOTHER FRAME STILL COVERS (the bottle's game 545 — issue #110: the sitting's draw, hosted in
  // the Parliament's stage, while the sitting's colony step still stood ON TOP of it — «says external-draw@parliament,
  // painted colonies|parliament», the screen holding it behind the colony's own presentation): the step stands in a
  // zone nobody sees until that frame leaves — held by it, never served (its lifetime does not put it on screen).
  // (The sitting's draw alone — the one step whose host the function FORCES, whatever stands on top: `resolutionDraw`.)
  const top = f.frames[f.frames.length - 1];
  if (task.kind === 'externalDraw' && f.resolutionDraw && owner.host === 'parliament' && top !== undefined && top !== 'parliament' &&
      top !== owner.owner && f.frames.includes('parliament')) {
    return {asked: true, ...owner, hold: {kind: 'claim', by: `covered by ${top}`}};
  }
  // ADMISSION IS A DOOR, NOT A PRESENCE: a workspace whose frame already stands on the stack was let in — a scene that
  // begins beside it does not take it off the screen (the first disagreement the measure named, 2026-11-19: the
  // Parliament standing under a `presentation` block of its own sitting). Only an owner still to ENTER is held.
  // …AND SO IS A SURFACE THAT STANDS BY ITS OWN LIFETIME (`standing`): the measure's last standing FALLBACK of the pad's
  // band — «held: admission > externalDraw», the sitting's own draw held at a door behind which its cards were arriving
  // (`console-parliament-sitting` · `-softgates`, the whole suite on CI, 2026-11-22).
  if (owner.admission === undefined || f.frames.includes(owner.owner as WorkspaceFrameKind) || f.standing?.includes(owner.owner) === true) {
    return {asked: true, ...owner};
  }
  // …AND AN OWNER STILL TO ENTER THROUGH THE ROUTER's DOOR IS READ BY ENTRY (L4 — CI's browser game 678 generation 17:
  // `MISS:held:announce-gate ×17`). Its frame does not stand (above), so nothing of it came up: the presence latch of
  // its family — written for that prompt while another surface stood — says nothing about it. Under a plate re-born HELD
  // the family read «admitted» by its latch and the door never names the gate: «hand serves, no hold» beneath the very
  // plate that held it. The ONE answer this moves is the gate's (`section` \ `followUp` = {`announce-gate`}); an owner
  // with no door (the board under a latched placement) keeps its presence.
  const blocks = owner.door !== undefined ? f.entryBlocks : f.blocks;
  const own = holdOf(owner.admission, blocks);
  // (Its own admission first; then the door the router opens it through.)
  return {asked: true, ...owner, ...(own.hold !== undefined || owner.door === undefined ? own : holdOf(owner.door, blocks))};
}

/**
 * DOES THE QUESTION STAND BEFORE THE PLAYER — asked, and nothing of the GAME holds it. The server's ask alone is no
 * question to the player yet: a placement asked while the workspace that earned it still plays its own beat stands nowhere,
 * and waits for the scales' story itself (`board-story`). Put aside by the player it stands all the same: they have seen it
 * and choose with it in mind.
 */
export function questionStands(answer: Ownership): boolean {
  return answer.asked && (answer.hold === undefined || answer.hold.kind === 'aside');
}

function holdOf(surface: PromptSurface, blocks: QuestionFacts['blocks']): {hold?: {kind: OwnerHoldKind, by: string}} {
  const block = blocks[surface] ?? '';
  return block === '' ? {} : {hold: {kind: 'admission', by: block}};
}

/** The facts of one look, in one line — the evidence a disagreement of the measure is read by (only what is set). */
export function questionFactsDigest(f: QuestionFacts): string {
  const blocks = Object.entries(f.blocks).filter(([, by]) => by !== undefined && by !== '').map(([surface, by]) => `${surface}:${by}`);
  // (…and what ENTRY says where the presence latch says «admitted» — the gate a door owner is held by: a line reading
  //  «held admission:announce-gate» beside a `blocks` list without it named the hold's source nowhere.)
  const entry = (Object.entries(f.entryBlocks) as Array<[PromptSurface, string | undefined]>)
    .filter(([surface, by]) => by !== undefined && by !== '' && (f.blocks[surface] ?? '') === '').map(([surface, by]) => `${surface}:${by}`);
  return [
    `frames [${f.frames.join(',')}]`,
    f.host !== undefined ? `host ${f.host}` : '',
    f.servingFrame !== undefined ? `serving ${f.servingFrame}` : '',
    f.handoff.length > 0 ? `handoff [${f.handoff.join(',')}]` : '',
    f.standing !== undefined && f.standing.length > 0 ? `standing [${f.standing.join(',')}]` : '',
    blocks.length > 0 ? `blocks [${blocks.join(',')}]` : '',
    entry.length > 0 ? `entry [${entry.join(',')}]` : '',
    f.scene !== '' ? `scene ${f.scene}` : '',
    f.lateral !== '' ? `lateral ${f.lateral}` : '',
    (f.startBehind ?? '') !== '' ? `startBehind ${f.startBehind}` : '',
    (f.zoneAwaited ?? '') !== '' ? `zoneAwaited ${f.zoneAwaited}` : '',
    (f.concluding ?? '') !== '' ? `concluding ${f.concluding}` : '',
    ...(['client', 'startFlow', 'startYielded', 'effectDecision', 'draftFrame', 'draftClaims', 'resolutionDraw', 'aside', 'boardBranch', 'claimHeld'] as const).filter((k) => f[k]),
  ].filter((part) => part !== '').join(' · ');
}

/**
 * THE RUNG OF THE PAD's PROMPT BAND each owner is reached through — the surfaces that take a press by a rung of
 * their own (a workspace is reached through its section or its sheet, below the band). The lanes hold two composites.
 */
const BAND_RUNG_OF_OWNER: Readonly<Partial<Record<ScreenOwner, string>>> = {
  'task': 'taskHost', 'decision': 'effectDecision', 'deck-pick': 'deckPick', 'gov-support': 'govSupport', 'prod-loss': 'prodLoss',
  'ares': 'ares', 'bot-attack': 'botAttack', 'corp-first': 'corpFirst', 'draft': 'draft', 'start': 'start',
  'external-draw': 'externalDraw', 'endgame': 'endgame', 'repeat-pick': 'repeatPick',
};

/** The rungs of the pad's prompt band the owner is reached through (the lanes: both composites; a workspace: none). */
export function bandRungsOfOwner(owner: string): ReadonlyArray<string> {
  if (owner === 'lanes') {
    return ['spendHeat', 'venusBonus'];
  }
  const rung = BAND_RUNG_OF_OWNER[owner as ScreenOwner];
  return rung !== undefined ? [rung] : [];
}

/**
 * THE PAD's PROMPT BAND, AS ONE WORD (stage 2 ②) — whose press it is, by the function's answer:
 *   · `own:<rung>` — a surface with a rung of its own serves (the task host, a composite, a decision, the deck pick,
 *                    the draft, the opening, an external draw): the press is its;
 *   · `step`       — a workspace owns the question and a step of its flow stands above it: the press is that screen's;
 *   · `ws`         — a workspace owns the question and stands itself: the press is its section's / its sheet's;
 *   · `held:<kind>` · `free` — the owner waits, or nothing is asked: the press is the PLAYER's (where they stand).
 * `steps` — the frames standing above the owner's own on the live stack; `kind` — the task's kind (the lanes' two).
 */
export function bandRungOf(ownership: Ownership, steps: ReadonlyArray<string> = [], kind = ''): string {
  if (!ownership.asked) {
    return 'free';
  }
  if (ownership.hold !== undefined) {
    return `held:${ownership.hold.kind}`;
  }
  if (steps.length > 0) {
    return 'step';
  }
  if (ownership.owner === 'lanes') {
    return kind === 'spendHeat' ? 'own:spendHeat' : 'own:venusBonus';
  }
  const rung = BAND_RUNG_OF_OWNER[ownership.owner];
  return rung !== undefined ? `own:${rung}` : 'ws';
}

/** The function's ANSWER in one line — who, in whose zone, held by what (the measure's key of «the same answer»). */
export function ownershipDigest(o: Ownership): string {
  if (!o.asked) {
    return 'free';
  }
  return `${o.owner}${o.host !== undefined ? `@${o.host}` : ''}${o.hold !== undefined ? ` held ${o.hold.kind}:${o.hold.by}` : ''}`;
}

/** Does the question's owner SERVE right now (asked, and nothing holds it)? */
export function ownerServes(o: Ownership): o is {asked: true} & ServingOwner {
  return o.asked && o.hold === undefined;
}

/** What the hosted step's rule is asked with — the step, its host, the question, and the function's answer for it. */
export type HostedStepQuestion = {
  /** The step's kind (the hand pushed as a step of another workspace) and its registry's own kinds. */
  step: WorkspaceFrameKind,
  stepServes: ReadonlyArray<ConsoleTask['kind']>,
  /** The workspace the step stands in, and ITS registry's own kinds. */
  host: WorkspaceFrameKind,
  hostServes: ReadonlyArray<ConsoleTask['kind']>,
  /** The question the server asks now (undefined: nobody asks). */
  task: ConsoleTask | undefined,
  /** `servingOwnerOf` for that question — the one answer of «who serves it». */
  ownership: Ownership,
  /** The research between the generations is live (`betweenGenResearchLive`): the question is that phase's, whether its workspace has entered yet or not. */
  phaseAsks: boolean,
};

/**
 * DOES A HOSTED STEP STAY FOR THE NEXT QUESTION? — A STEP LIVES FOR ITS QUESTION, AND A QUESTION ITS HOST SERVES IS THE
 * HOST's (FREEZE ZERO, issue #186). A step answered elsewhere (another device, a reload, the API) stays only for a
 * question that is ITS OWN — its registry's kind (a second discard) — or a CONTINUATION it can host (the played card's
 * colony build: start ⊃ hand ⊃ colonies, CI #148). A question its HOST serves — the host's registry kind (the sitting's
 * own gate, `parliamentPhase`) or one the one-owner function puts in the host's zone whatever stands on top (a
 * resolution's draw is a step of the SITTING: `servingOwnerOf`) — takes the step down, so the host serves it in its own
 * zone; and a question that is never a step (the next turn's menu) takes it down too. Read only by kind, «hostable»
 * kept the hand standing over the sitting's take and its gate: the CI's Colonial Affairs, `[sitting stall] blue:
 * wf=option phase=done … wsFrames ["parliament:committed@…", "hand:browse"]` for 90 s; the bottle's
 * `replaySittingRestoreBody` — red on main and on the one-owner branch alike.
 */
export function hostedStepStaysFor(q: HostedStepQuestion): boolean {
  const task = q.task;
  if (task === undefined) {
    return false;
  }
  if (q.stepServes.includes(task.kind)) {
    return true;
  }
  if (q.hostServes.includes(task.kind)) {
    return false;
  }
  // …AND A PHASE's OWN QUESTION IS NOBODY's CONTINUATION (#399 — the bottle, and the browser's game 278019): the research
  // buy, the sitting's gate. Pluto's discard was answered and the answer was lost on the wire; the page learned the next
  // question by its poll, «hostable» kept the discard's hand standing in the colonies over the next phase, and a B there
  // set a finished screen aside as the way back to a question it does not serve.
  if (q.phaseAsks || task.kind === 'parliamentPhase' || (q.ownership.asked && ROOT_OWNERS.has(q.ownership.owner))) {
    return false;
  }
  if (q.ownership.asked && q.ownership.owner !== q.step && (q.ownership.owner === q.host || q.ownership.host === q.host)) {
    return false;
  }
  return hostableStep(task.kind);
}
