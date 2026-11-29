import {expect} from 'chai';
import {
  AdmissionBlock,
  AdmissionSignals,
  LATCHED_SURFACES,
  PRESENCE_WITHDRAWS,
  PromptSurface,
  isPromptAdmitted,
  isPromptPresent,
  latchPromptPresence,
  presenceOutlivesAnswer,
  promptPresenceState,
  releasePromptPresence,
  promptAdmissionBlock,
  setConsolePlacementHeld,
  isConsolePlacementHeld,
  resetPromptAdmission,
} from '@/client/console/consolePromptAdmission';

/** Nothing is happening — every surface is admitted. */
function idle(): AdmissionSignals {
  return {
    revealOpen: false,
    revealPending: false,
    playedHero: false,
    tileHero: false,
    cardArrival: false,
    boardBonus: false,
    cardDiscard: false,
    presentation: false,
    announceGate: false,
    stageGated: false,
    anyAnimation: false,
    boardStory: false,
    remoteLanding: false,
    landingLeadIn: false,
    tableAnswer: false,
  };
}

const SURFACES: ReadonlyArray<PromptSurface> =
  ['host', 'section', 'standaloneModal', 'scene', 'placement', 'followUp', 'scaleBonus'];

describe('consolePromptAdmission (the one prompt-surface admission gate)', () => {
  beforeEach(() => resetPromptAdmission());
  afterEach(() => resetPromptAdmission());

  it('the scale bonus band waits for the board story of the step that earned it; the host does not (P89 · DZ)', () => {
    const s = {...idle(), boardStory: true};
    expect(promptAdmissionBlock('scaleBonus', s)).to.equal('board-story');
    expect(promptAdmissionBlock('host', s), 'every other host prompt is untouched').to.be.undefined;
    // …and everything the host waits for, it waits for too.
    expect(promptAdmissionBlock('scaleBonus', {...idle(), playedHero: true})).to.equal('played-hero');
  });

  it('admits every surface when nothing is running', () => {
    for (const surface of SURFACES) {
      expect(promptAdmissionBlock(surface, idle()), surface).to.be.undefined;
      expect(isPromptAdmitted(surface, idle()), surface).to.be.true;
    }
  });

  describe('THE BUG: a draw and a placement arriving in ONE response', () => {
    /*
     * Experimental Forest — the executor draws synchronously and only DEFERS the
     * greenery, so one payload carries the drawn-cards reveal AND the SelectSpace.
     * The board must NOT go live while the reveal is up.
     */
    it('holds the placement while the drawn-cards reveal owns the foreground', () => {
      const s = {...idle(), revealOpen: true, revealPending: true};
      expect(promptAdmissionBlock('placement', s)).to.equal('reveal');
      expect(isPromptAdmitted('placement', s)).to.be.false;
    });

    it('holds the placement for the WHOLE draw beat, link by link', () => {
      // 1. The deck-draw search: cards are still peeling off the deck, the
      //    reveal has not assembled yet.
      expect(promptAdmissionBlock('placement', {...idle(), cardArrival: true})).to.equal('card-arrival');
      // 2. The reveal batch is pending even before its overlay mounts.
      expect(promptAdmissionBlock('placement', {...idle(), revealPending: true})).to.equal('reveal');
      // 3. The overlay is up and the player is taking cards.
      expect(promptAdmissionBlock('placement', {...idle(), revealOpen: true})).to.equal('reveal');
      // 4. The reveal is answered but the last card is still flying to the dock —
      //    the intake flight keeps `cardArrival` raised. THIS is the link that
      //    made "the prompt ends when the last card lands" true rather than
      //    "when the modal closes".
      expect(promptAdmissionBlock('placement', {...idle(), cardArrival: true})).to.equal('card-arrival');
      // 5. Everything landed → the board finally comes alive.
      expect(isPromptAdmitted('placement', idle())).to.be.true;
    });

    it('holds the placement behind every other foreground cinematic too', () => {
      const cases: ReadonlyArray<[keyof AdmissionSignals, AdmissionBlock]> = [
        ['playedHero', 'played-hero'],
        ['tileHero', 'tile-hero'],
        ['cardDiscard', 'card-discard'],
        ['presentation', 'presentation'],
      ];
      for (const [signal, block] of cases) {
        expect(promptAdmissionBlock('placement', {...idle(), [signal]: true}), signal).to.equal(block);
      }
    });
  });

  describe('THE STAGE GATE: a prompt whose own step has not been reached', () => {
    /*
     * A Hydronetwork traversal resolves atomically on the server and PRESENTS as
     * a walk, so a stage-7 «reuse a card action» reward puts its prompt on the
     * wire while the marker is still on cell 5. This block is about OWNERSHIP,
     * not timing — no amount of waiting for animations makes it fall.
     */
    it('holds every prompt-serving family, and reports itself as the reason', () => {
      const s = {...idle(), stageGated: true};
      for (const surface of SURFACES) {
        if (surface === 'scene') {
          continue; // the opening ceremony predates any traversal
        }
        expect(promptAdmissionBlock(surface, s), surface).to.equal('stage-gate');
        expect(isPromptAdmitted(surface, s), surface).to.be.false;
      }
    });

    it('OUTRANKS every timing block — the honest reason is the step, not the motion', () => {
      const s = {
        ...idle(), stageGated: true, revealOpen: true, cardArrival: true,
        playedHero: true, presentation: true, anyAnimation: true,
      };
      expect(promptAdmissionBlock('host', s)).to.equal('stage-gate');
      expect(promptAdmissionBlock('followUp', s)).to.equal('stage-gate');
    });

    it('a section is held by it too — waiting for less never means «not owned»', () => {
      // `section` skips `card-arrival` on purpose (the hydro draw lands INSIDE
      // a section pick); ownership is a different question and is not skipped.
      expect(isPromptAdmitted('section', {...idle(), cardArrival: true})).to.be.true;
      expect(isPromptAdmitted('section', {...idle(), stageGated: true})).to.be.false;
    });
  });

  describe('the per-family policy differences are deliberate', () => {
    /*
     * The hydro draw lands its cards INSIDE a section pick and the card deal
     * plays inside the host — holding a section for an arrival would unmount the
     * very stage the cinematic runs on.
     */
    it('a section is NOT held by a card arrival, the host and placement are', () => {
      const s = {...idle(), cardArrival: true};
      expect(isPromptAdmitted('section', s)).to.be.true;
      expect(isPromptAdmitted('host', s)).to.be.false;
      expect(isPromptAdmitted('placement', s)).to.be.false;
    });

    /*
     * The board card-bonus cover lift is armed BY a placement's own confirm (A on
     * the cell, before the POST). Folding it into `cardArrival` would make a
     * placement cancel ITSELF the instant the player pressed A.
     */
    it('the board card-bonus lift holds the host but NEVER the placement that arms it', () => {
      const s = {...idle(), boardBonus: true};
      expect(promptAdmissionBlock('host', s)).to.equal('board-bonus');
      expect(isPromptAdmitted('placement', s)).to.be.true;
    });

    /*
     * PL-336 (TR47 «ВВЕРХ И ОБРАТНО»): the park owes a scale story over a board in plain view — only a NEW
     * placement waits for it (the raise is told, THEN the next board demand comes alive); no other family does.
     */
    it('an owed board story holds ONLY the placement', () => {
      const s = {...idle(), boardStory: true};
      expect(promptAdmissionBlock('placement', s)).to.equal('board-story');
      for (const surface of ['host', 'section', 'scene', 'followUp', 'standaloneModal'] as const) {
        expect(isPromptAdmitted(surface, s), surface).to.be.true;
      }
    });

    /*
     * STATE DELIVERY (2026-10-28): another seat's tile owed to the board lands BEFORE the placement grid lights —
     * only a NEW placement waits for it, and the board's TRUTH (the tile) outranks the board's STORY (the scales).
     */
    it('a foreign tile owed to the board holds ONLY the placement, and before the board story', () => {
      const s = {...idle(), remoteLanding: true};
      expect(promptAdmissionBlock('placement', s)).to.equal('remote-landing');
      for (const surface of ['host', 'section', 'scene', 'followUp', 'standaloneModal'] as const) {
        expect(isPromptAdmitted(surface, s), surface).to.be.true;
      }
      expect(promptAdmissionBlock('placement', {...s, boardStory: true}), 'the tile lands, then the scales tell').to.equal('remote-landing');
      expect(promptAdmissionBlock('placement', {...s, revealOpen: true}), 'a reveal standing still outranks it').to.equal('reveal');
    });

    /*
     * …AND WHILE THE BOARD IN VIEW COMES TO REST UNDER IT (FREEZE ZERO — the box's game 3097): the landing waits for a
     * calm coordinate space holding NO blocking hold (the hold is for the flight), yet the board's truth still lands
     * before ANY new surface comes alive — the order that hold used to keep for every family — and the placement
     * reads THIS block, never `remote-landing`: the shell's «the placement takes the board» edge rises when the
     * landing PARKS behind a cover, never over a board in view (it closes the player's layers and yields the stack).
     */
    it('a foreign landing\'s LEAD-IN holds the ENTRY of every family, outranks `remote-landing` for the placement, and withdraws nothing', () => {
      const s = {...idle(), landingLeadIn: true, remoteLanding: true};
      for (const surface of SURFACES) {
        expect(promptAdmissionBlock(surface, s), surface).to.equal('landing-lead-in');
      }
      expect(promptAdmissionBlock('placement', {...idle(), remoteLanding: true}), 'parked for a cover: the block the takes-board edge rises on')
        .to.equal('remote-landing');
      expect(promptAdmissionBlock('placement', {...s, presentation: true}), 'a blocking scene still names itself first').to.equal('presentation');
      expect(PRESENCE_WITHDRAWS.has('landing-lead-in'), 'an ENTRY block').to.equal(false);
      for (const surface of LATCHED_SURFACES) {
        expect(isPromptPresent(surface, s, true), `${surface}: once on screen it stays`).to.equal(true);
      }
    });

    /*
     * The corp first-action confirm hosts none of the running cinematics, so it
     * alone also waits out the 'notification-only' holds (intake / card deal).
     */
    it('only the standalone modal waits out a notification-only animation hold', () => {
      const s = {...idle(), anyAnimation: true};
      expect(promptAdmissionBlock('standaloneModal', s)).to.equal('animation');
      for (const surface of ['host', 'section', 'scene', 'placement'] as const) {
        expect(isPromptAdmitted(surface, s), surface).to.be.true;
      }
    });

    it('the opening scene yields only to a reveal or a blocking presentation', () => {
      expect(promptAdmissionBlock('scene', {...idle(), revealPending: true})).to.equal('reveal');
      expect(promptAdmissionBlock('scene', {...idle(), presentation: true})).to.equal('presentation');
      for (const signal of ['playedHero', 'tileHero', 'cardArrival', 'cardDiscard', 'announceGate'] as const) {
        expect(isPromptAdmitted('scene', {...idle(), [signal]: true}), signal).to.be.true;
      }
    });

    it('the announce gate holds every task family but not the opening scene', () => {
      const s = {...idle(), announceGate: true};
      for (const surface of ['host', 'section', 'standaloneModal', 'placement'] as const) {
        expect(isPromptAdmitted(surface, s), surface).to.be.false;
      }
      expect(isPromptAdmitted('scene', s)).to.be.true;
    });
  });

  /*
   * ONE PRESS, SEVERAL EFFECTS — «Научная колония» draws 2 cards AND defers a
   * `SelectColony`, so one response carries a batch to work through and the next
   * surface's prompt. `followUp` is the DOOR that surface opens through.
   */
  describe('the FOLLOW-UP door (a step of the flow that produced it)', () => {
    it('waits out the WHOLE arrival chain — which is what `section` does not', () => {
      // The deck is still dealing: `section` is admitted here BY DESIGN (holding
      // a live section would unmount the stage the cinematic plays on), and that
      // gap is exactly where the colony grid used to stand up under the batch.
      const dealing = {...idle(), cardArrival: true};
      expect(isPromptAdmitted('section', dealing), 'section keeps its surface').to.be.true;
      expect(promptAdmissionBlock('followUp', dealing)).to.equal('card-arrival');
      // …and every other link of the same chain.
      expect(promptAdmissionBlock('followUp', {...idle(), playedHero: true})).to.equal('played-hero');
      expect(promptAdmissionBlock('followUp', {...idle(), revealPending: true})).to.equal('reveal');
      expect(promptAdmissionBlock('followUp', {...idle(), revealOpen: true})).to.equal('reveal');
      expect(promptAdmissionBlock('followUp', {...idle(), tileHero: true})).to.equal('tile-hero');
      expect(promptAdmissionBlock('followUp', {...idle(), boardBonus: true})).to.equal('board-bonus');
      expect(promptAdmissionBlock('followUp', {...idle(), cardDiscard: true})).to.equal('card-discard');
      expect(promptAdmissionBlock('followUp', {...idle(), presentation: true})).to.equal('presentation');
    });

    /*
     * The announce gate holds a prompt CLOSED until the player's press, and that
     * press IS this door — a door that also opened on the gate's falling edge
     * would open twice.
     */
    it('is NOT held by the announce gate (the press is the door)', () => {
      expect(isPromptAdmitted('followUp', {...idle(), announceGate: true})).to.be.true;
    });

    /* A 'notification-only' hold (the intake / the deal) is covered by
     * `card-arrival` already; the ambient scope must not hold a door on its own. */
    it('is not held by an ambient animation hold', () => {
      expect(isPromptAdmitted('followUp', {...idle(), anyAnimation: true})).to.be.true;
    });
  });

  it('reports the most foreground reason when several are raised', () => {
    // A reveal outranks the ambient holds — the reason feeds the ?gpDebug readout,
    // so it must be deterministic rather than "whichever was checked first".
    const s = {...idle(), revealOpen: true, presentation: true, cardArrival: true};
    expect(promptAdmissionBlock('placement', s)).to.equal('reveal');
    expect(promptAdmissionBlock('host', {...idle(), presentation: true, cardArrival: true})).to.equal('card-arrival');
  });

  describe('the placement mirror (read by the legacy WaitingFor)', () => {
    it('is false by default, so DESKTOP mode is a no-op', () => {
      expect(isConsolePlacementHeld()).to.be.false;
    });

    it('round-trips the shell verdict and is cleared by the reset', () => {
      setConsolePlacementHeld(true);
      expect(isConsolePlacementHeld()).to.be.true;
      setConsolePlacementHeld(false);
      expect(isConsolePlacementHeld()).to.be.false;
      setConsolePlacementHeld(true);
      resetPromptAdmission(); // the shell's unmount path
      expect(isConsolePlacementHeld()).to.be.false;
    });
  });

  /*
   * THE PARLIAMENT'S SITTING (Turmoil Redux, Э3) — the political phase's
   * prompts and the families that serve them:
   *   · the two GATES (`parliamentPhase`) are SECTION prompts: the Parliament
   *     workspace serves them, held only behind the sitting's one announce;
   *   · the enacted resolution's PICK / TAKE open as steps INSIDE the open
   *     sitting through the `followUp` door — never through the announce gate
   *     (the sitting was announced once; its steps arrive on their own
   *     admission) — and their surfaces then stand by the `host` presence;
   *   · the winner's TILE is a `placement`: it waits out every cinematic and
   *     the announce gate, exactly like every other board placement.
   */
  describe('THE SITTING: the political phase\'s prompts, family by family', () => {
    it('a gate is a SECTION prompt — served at once when idle, held behind the sitting\'s one announce', () => {
      expect(isPromptAdmitted('section', idle())).to.be.true;
      expect(promptAdmissionBlock('section', {...idle(), announceGate: true})).to.equal('announce-gate');
      // …and never behind a card arriving elsewhere (a section hosts its own cinematics).
      expect(isPromptAdmitted('section', {...idle(), cardArrival: true})).to.be.true;
    });

    it('a resolution\'s pick / take arrive INSIDE the open sitting through the follow-up DOOR — which never waits on the announce gate', () => {
      // The sitting was announced once; its steps open on their own admission.
      expect(isPromptAdmitted('followUp', {...idle(), announceGate: true})).to.be.true;
      // …but a door waits out the whole arrival chain of the previous effect
      // (a take's cards still flying to the dock, a reveal still up).
      expect(promptAdmissionBlock('followUp', {...idle(), cardArrival: true})).to.equal('card-arrival');
      expect(promptAdmissionBlock('followUp', {...idle(), revealOpen: true})).to.equal('reveal');
      expect(isPromptAdmitted('followUp', idle())).to.be.true;
    });

    it('the standing pick / take are HOST presence: held behind the gate until the sitting is opened, then by the cinematics only', () => {
      expect(promptAdmissionBlock('host', {...idle(), announceGate: true})).to.equal('announce-gate');
      expect(isPromptAdmitted('host', idle())).to.be.true;
      expect(promptAdmissionBlock('host', {...idle(), cardDiscard: true})).to.equal('card-discard');
    });

    it('the winner\'s tile is a PLACEMENT — the board goes live only past every cinematic and the gate', () => {
      expect(promptAdmissionBlock('placement', {...idle(), announceGate: true})).to.equal('announce-gate');
      expect(promptAdmissionBlock('placement', {...idle(), tileHero: true})).to.equal('tile-hero');
      expect(isPromptAdmitted('placement', idle())).to.be.true;
    });
  });
});

describe('consolePromptAdmission — ENTRY IS NOT PRESENCE (the decision that blinked, 2026-11-01)', () => {
  beforeEach(() => resetPromptAdmission());
  afterEach(() => resetPromptAdmission());

  it('a decision of the same response waits for the table\'s answer — every family the player is HANDED after something', () => {
    const s = {...idle(), tableAnswer: true};
    for (const surface of ['host', 'scaleBonus', 'placement', 'followUp'] as const) {
      expect(promptAdmissionBlock(surface, s), surface).to.equal('table-answer');
    }
    // A SECTION stands through its own cinematics by design — a reaction never holds it.
    expect(promptAdmissionBlock('section', s)).to.be.undefined;
  });

  it('once admitted, a surface STANDS through a later scene — Neptunian\'s question under the Greens\' token flight', () => {
    const flight = {...idle(), presentation: true, anyAnimation: true, tableAnswer: true};
    expect(isPromptPresent('host', flight, false), 'not yet on screen: the scene holds its entry').to.equal(false);
    expect(isPromptPresent('host', flight, true), 'on screen: the scene plays beside it').to.equal(true);
    for (const block of ['tileHero', 'playedHero', 'cardArrival', 'boardBonus', 'boardStory', 'remoteLanding'] as const) {
      expect(isPromptPresent('host', {...idle(), [block]: true}, true), block).to.equal(true);
    }
  });

  it('only a modal of its own, an answer in flight or a prompt not of this stage WITHDRAW a standing surface', () => {
    for (const [signal, block] of [['revealOpen', 'reveal'], ['cardDiscard', 'card-discard'], ['stageGated', 'stage-gate']] as const) {
      expect(PRESENCE_WITHDRAWS.has(block), block).to.equal(true);
      expect(isPromptPresent('host', {...idle(), [signal]: true}, true), block).to.equal(false);
    }
  });

  it('the DOOR is never latched; the latch is per prompt and lets go as a whole', () => {
    expect(LATCHED_SURFACES.has('followUp')).to.equal(false);
    expect(isPromptPresent('followUp', {...idle(), presentation: true}, true)).to.equal(false);
    latchPromptPresence('host', 'or#7');
    latchPromptPresence('followUp', 'or#7');
    expect(promptPresenceState.latched).to.deep.equal({host: 'or#7'});
    releasePromptPresence();
    expect(promptPresenceState.latched).to.deep.equal({});
  });

  it('an answer played IN PLACE keeps its surface through the send — Arabia Terra\'s data pick, the plate the field carries the card out of', () => {
    expect(presenceOutlivesAnswer('host', true), 'an armed receive: the plate is the answer\'s stage').to.equal(true);
    expect(presenceOutlivesAnswer('host', false), 'an ordinary answer leaves its surface').to.equal(false);
    for (const surface of ['section', 'standaloneModal', 'scaleBonus', 'placement', 'followUp', 'scene'] as const) {
      expect(presenceOutlivesAnswer(surface, true), surface).to.equal(false);
    }
    latchPromptPresence('host', 'card#3');
    latchPromptPresence('section', 'card#3');
    releasePromptPresence(['host']);
    expect(promptPresenceState.latched, 'the send keeps only the in-place family').to.deep.equal({host: 'card#3'});
    // …standing beside the board's story the send would otherwise have re-judged by entry.
    expect(isPromptPresent('host', {...idle(), presentation: true, anyAnimation: true, boardStory: true}, true)).to.equal(true);
    releasePromptPresence(['scaleBonus']);
    expect(promptPresenceState.latched, 'a kept family that was never latched keeps nothing').to.deep.equal({});
  });
});
