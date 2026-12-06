import {expect} from 'chai';
import {
  abortBoardCardBonus, agendaCoverWaitsForSettle, agendaTrackOnScreen, armBoardCardBonus, boardCardBonusState, bonusHoldingSingleZoom,
  bonusZoomOriginEl, endBoardCardBonus, isBoardCardBonusActive, isBonusRevealStaged,
  isVenusScaleReveal, markBonusZoomEntryReady, registerBoardCardBonusHandle,
  registerBonusZoomOrigin, resetBoardCardBonus, revealMatchesSource, setBoardCardBonusPhase,
  boardCardBonusClaimsReveal,
  stageBoardCardBonusReveal, BoardCardBonusAbortMode,
} from '@/client/console/boardCardBonus/consoleBoardCardBonus';
import {collapseWorkspaceStack, enterWorkspace, resetWorkspaceStack, restoreWorkspaceStack} from '@/client/console/consoleWorkspaceStack';

const CELL = {kind: 'board-cell', spaceId: '05'} as const;
const VENUS = {kind: 'venus-scale'} as const;

describe('consoleBoardCardBonus', () => {
  beforeEach(() => resetBoardCardBonus());
  afterEach(() => resetBoardCardBonus());

  it('arm sets the scene live synchronously (input gate closes at once)', () => {
    expect(isBoardCardBonusActive()).to.be.false;
    armBoardCardBonus(CELL);
    expect(isBoardCardBonusActive()).to.be.true;
    expect(boardCardBonusState.phase).to.eq('lift');
    expect(boardCardBonusState.source).to.deep.eq({kind: 'board-cell', spaceId: '05'});
    const nonce = boardCardBonusState.nonce;
    // A second arm while live is a no-op (one scene at a time).
    armBoardCardBonus({kind: 'board-cell', spaceId: '07'});
    expect(boardCardBonusState.source).to.deep.eq({kind: 'board-cell', spaceId: '05'});
    expect(boardCardBonusState.nonce).to.eq(nonce);
  });

  it('matches a reveal to its scene source (board=tile, venus=globalParameter)', () => {
    expect(isVenusScaleReveal({type: 'globalParameter', parameter: 'venus'} as any)).to.be.true;
    expect(isVenusScaleReveal({type: 'tile'})).to.be.false;
    expect(isVenusScaleReveal(undefined)).to.be.false;
    expect(revealMatchesSource({type: 'tile'}, CELL)).to.be.true;
    expect(revealMatchesSource({type: 'globalParameter', parameter: 'venus'} as any, CELL)).to.be.false;
    expect(revealMatchesSource({type: 'globalParameter', parameter: 'venus'} as any, VENUS)).to.be.true;
    expect(revealMatchesSource({type: 'tile'}, VENUS)).to.be.false;
  });

  it('a spaceId-tagged reveal matches ONLY its own cell (adjacency draws stay apart)', () => {
    // The armed cell claims its own draw; the neighbouring Restricted Area's
    // adjacency draw (a different spaceId) waits for its own scene.
    expect(revealMatchesSource({type: 'tile', spaceId: '05'} as any, CELL)).to.be.true;
    expect(revealMatchesSource({type: 'tile', spaceId: '08'} as any, CELL)).to.be.false;
    // A legacy source without spaceId keeps the old blanket match.
    expect(revealMatchesSource({type: 'tile'}, CELL)).to.be.true;
  });

  it('a board-tile scene (the paying neighbour) claims exactly its own draw', () => {
    const TILE = {kind: 'board-tile', spaceId: '08'} as const;
    expect(revealMatchesSource({type: 'tile', spaceId: '08'} as any, TILE)).to.be.true;
    expect(revealMatchesSource({type: 'tile', spaceId: '05'} as any, TILE)).to.be.false;
    // An untagged legacy reveal cannot claim a neighbour scene — the
    // board-tile arm only ever comes FROM a tagged reveal.
    expect(revealMatchesSource({type: 'tile'}, TILE)).to.be.false;
    expect(revealMatchesSource({type: 'globalParameter', parameter: 'venus'} as any, TILE)).to.be.false;
  });

  it('matches a colony-cell scene to its OWN colony reveal (Pluto build bonus)', () => {
    const pluto = {kind: 'colony-cell', colonyName: 'Pluto', slotIndex: 0} as const;
    expect(revealMatchesSource({type: 'colony', colonyName: 'Pluto'} as any, pluto)).to.be.true;
    // A reveal from a DIFFERENT colony never claims this scene.
    expect(revealMatchesSource({type: 'colony', colonyName: 'Titan'} as any, pluto)).to.be.false;
    // Neither a tile nor a venus reveal claims a colony-cell scene.
    expect(revealMatchesSource({type: 'tile'}, pluto)).to.be.false;
    expect(revealMatchesSource({type: 'colony', colonyName: 'Pluto'} as any, CELL)).to.be.false;
  });

  it('matches an agenda-step scene to the Agenda card reward only (Turmoil Redux)', () => {
    const step = {kind: 'agenda-step', step: 7} as const;
    expect(revealMatchesSource({type: 'agenda'} as any, step)).to.be.true;
    // Neither a tile, a venus nor a colony reveal claims the Agenda step; an agenda reveal claims no other scene.
    expect(revealMatchesSource({type: 'tile'}, step)).to.be.false;
    expect(revealMatchesSource({type: 'globalParameter', parameter: 'venus'} as any, step)).to.be.false;
    expect(revealMatchesSource({type: 'colony', colonyName: 'Pluto'} as any, step)).to.be.false;
    expect(revealMatchesSource({type: 'agenda'} as any, CELL)).to.be.false;
    expect(revealMatchesSource({type: 'agenda'} as any, VENUS)).to.be.false;
  });

  it('agendaCoverWaitsForSettle — a cover the WALK armed at the marker\'s lock lifts at once; one the reveal self-armed waits for the track to settle (TR37)', () => {
    expect(agendaCoverWaitsForSettle({kind: 'agenda-step', step: 7, landed: true}), 'the marker is standing on the node — no wait').to.be.false;
    expect(agendaCoverWaitsForSettle({kind: 'agenda-step', step: 7}), 'self-armed from the reveal — the walk\'s end is its only signal').to.be.true;
    expect(agendaCoverWaitsForSettle(CELL), 'a board cell never waits for the track').to.be.false;
    expect(agendaCoverWaitsForSettle(VENUS)).to.be.false;
    // The arm carries the signal through to the scene's source.
    armBoardCardBonus({kind: 'agenda-step', step: 7, landed: true});
    expect(boardCardBonusState.source).to.deep.eq({kind: 'agenda-step', step: 7, landed: true});
    expect(revealMatchesSource({type: 'agenda'} as any, boardCardBonusState.source), 'the walk-armed scene claims the agenda batch like any agenda-step scene').to.be.true;
  });

  it('agendaTrackOnScreen — the Parliament\'s track is on screen only while its FRAME stands on stage and its section stands, not handed over (one predicate for the scene and the deck-draw verdict)', () => {
    const parl = document.createElement('div');
    parl.className = 'con-parl';
    const track = document.createElement('div');
    track.setAttribute('data-parl-agenda', '');
    parl.appendChild(track);
    try {
      expect(agendaTrackOnScreen(), 'no parliament at all').to.be.false;
      enterWorkspace('parliament', {anchor: {type: 'always'}});
      expect(agendaTrackOnScreen(), 'the frame stands, its section is not in the document yet').to.be.false;
      document.body.appendChild(parl);
      expect(agendaTrackOnScreen(), 'the track stands').to.be.true;
      parl.classList.add('con-parl--handed-over');
      expect(agendaTrackOnScreen(), 'handed over to a nested scene — not on screen').to.be.false;
      parl.classList.remove('con-parl--handed-over');
      // THE PLAYER FOLDS THE PARLIAMENT AWAY («Свернуть»): the frame is parked at once, while its section is still in the
      // document for its whole leave — a card reward arriving in that leave is NOT the cover's (CI's Autopilot, games
      // 192011 · 193019 · 205003: the cover armed off the leaving step, probed a rect that never stood and gave up).
      collapseWorkspaceStack();
      expect(agendaTrackOnScreen(), 'folded away — the section still in the document, playing its leave').to.be.false;
      restoreWorkspaceStack();
      expect(agendaTrackOnScreen(), 'restored — on screen again').to.be.true;
    } finally {
      parl.remove();
      resetWorkspaceStack();
    }
  });

  it('boardCardBonusClaimsReveal — the deck-draw defers to an active colony-cell scene', () => {
    const plutoReveal = {type: 'colony', colonyName: 'Pluto'} as any;
    // No scene → the deck-draw owns a colony reveal (e.g. a Pluto TRADE bonus).
    expect(boardCardBonusClaimsReveal(plutoReveal)).to.be.false;
    // An active colony-cell BUILD scene claims its own colony reveal.
    armBoardCardBonus({kind: 'colony-cell', colonyName: 'Pluto', slotIndex: 0});
    expect(boardCardBonusClaimsReveal(plutoReveal)).to.be.true;
    expect(boardCardBonusClaimsReveal({type: 'colony', colonyName: 'Titan'} as any)).to.be.false;
    expect(boardCardBonusClaimsReveal({type: 'tile'})).to.be.false;
  });

  it('a venus-scale scene arms from its own descriptor', () => {
    armBoardCardBonus(VENUS);
    expect(boardCardBonusState.source).to.deep.eq({kind: 'venus-scale'});
    setBoardCardBonusPhase('hover');
    expect(stageBoardCardBonusReveal(11, 1)).to.be.true;
    expect(bonusHoldingSingleZoom(11)).to.be.true;
  });

  it('a FINISHED venus batch stays remembered (guards the layer re-arm loop)', () => {
    // The layer's venus self-arm is gated on `e.id !== stagedEventId`. After
    // the scene ends, the (still-untaken) venus reveal must NOT re-match — else
    // it would re-arm endlessly and keep the input gate locked so the take
    // never fires. The persisted `stagedEventId` is what makes that guard work.
    armBoardCardBonus(VENUS);
    setBoardCardBonusPhase('hover');
    stageBoardCardBonusReveal(11, 1);
    setBoardCardBonusPhase('frame');
    endBoardCardBonus();
    expect(isBoardCardBonusActive()).to.be.false;
    // The batch id is remembered → the layer's `e.id !== stagedEventId` guard
    // holds, so the same untaken reveal is not re-armed.
    expect(boardCardBonusState.stagedEventId).to.eq(11);
    expect(isBonusRevealStaged(11)).to.be.true;
  });

  it('stage claims the reveal EXACTLY once, only while at the cell', () => {
    armBoardCardBonus(CELL);
    setBoardCardBonusPhase('hover');
    expect(stageBoardCardBonusReveal(3, 2)).to.be.true;
    expect(boardCardBonusState.stagedEventId).to.eq(3);
    expect(boardCardBonusState.stagedCount).to.eq(2);
    expect(isBonusRevealStaged(3)).to.be.true;
    expect(isBonusRevealStaged(4)).to.be.false;
    // Already staged → a second batch is NOT claimed.
    expect(stageBoardCardBonusReveal(4, 1)).to.be.false;
    expect(boardCardBonusState.stagedEventId).to.eq(3);
  });

  it('stage refuses mid-transfer and when idle (standard reveal instead)', () => {
    expect(stageBoardCardBonusReveal(3, 2)).to.be.false; // not armed
    armBoardCardBonus(CELL);
    setBoardCardBonusPhase('gather');
    expect(stageBoardCardBonusReveal(3, 2)).to.be.false; // cover already travelling
    expect(boardCardBonusState.stagedEventId).to.be.undefined;
  });

  it('single-card: the fullscreen auto-open is held until the cover arrives', () => {
    armBoardCardBonus(CELL);
    setBoardCardBonusPhase('hover');
    stageBoardCardBonusReveal(7, 1);
    expect(bonusHoldingSingleZoom(7)).to.be.true;
    expect(bonusHoldingSingleZoom(8)).to.be.false; // a different batch is never held
    markBonusZoomEntryReady();
    expect(bonusHoldingSingleZoom(7)).to.be.false;
  });

  it('a multi-card batch never holds the single-card auto-open', () => {
    armBoardCardBonus(CELL);
    stageBoardCardBonusReveal(7, 3);
    expect(bonusHoldingSingleZoom(7)).to.be.false;
  });

  it('end keeps the staged batch id (bonus-mode persists for the batch)', () => {
    armBoardCardBonus(CELL);
    stageBoardCardBonusReveal(7, 2);
    setBoardCardBonusPhase('handoff');
    endBoardCardBonus();
    expect(isBoardCardBonusActive()).to.be.false;
    expect(boardCardBonusState.phase).to.eq('done');
    expect(isBonusRevealStaged(7)).to.be.true; // the overlay's entrance stays suppressed
    // …until the NEXT arm supersedes it.
    armBoardCardBonus({kind: 'board-cell', spaceId: '09'});
    expect(isBonusRevealStaged(7)).to.be.false;
  });

  it('abort recalls the scene AND releases every hold (never a stranded UI)', () => {
    const aborts: Array<BoardCardBonusAbortMode> = [];
    armBoardCardBonus(CELL);
    registerBoardCardBonusHandle({abort: (mode) => aborts.push(mode)});
    stageBoardCardBonusReveal(7, 1);
    expect(bonusHoldingSingleZoom(7)).to.be.true;
    abortBoardCardBonus('return');
    expect(aborts).to.deep.eq(['return']);
    expect(isBoardCardBonusActive()).to.be.false;
    // Staging cleared → the overlay unveils/releases instantly…
    expect(isBonusRevealStaged(7)).to.be.false;
    // …and the held single-card auto-open is released.
    expect(bonusHoldingSingleZoom(7)).to.be.false;
    // Idempotent: a second abort neither throws nor re-fires the handle.
    abortBoardCardBonus('instant');
    expect(aborts).to.have.length(1);
  });

  it('phase transitions only apply to a live scene (zombie-safe)', () => {
    setBoardCardBonusPhase('fan');
    expect(boardCardBonusState.phase).to.eq('idle');
    armBoardCardBonus(CELL);
    setBoardCardBonusPhase('fan');
    expect(boardCardBonusState.phase).to.eq('fan');
    endBoardCardBonus();
    setBoardCardBonusPhase('lift');
    expect(boardCardBonusState.phase).to.eq('done');
  });

  it('zoom origin resolver is registered/cleared with the scene', () => {
    expect(bonusZoomOriginEl()).to.eq(null);
    armBoardCardBonus(CELL);
    const el = {} as HTMLElement;
    registerBonusZoomOrigin(() => el);
    expect(bonusZoomOriginEl()).to.eq(el);
    endBoardCardBonus();
    expect(bonusZoomOriginEl()).to.eq(null);
  });
});
