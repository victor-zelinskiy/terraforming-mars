/*
 * The start-scene's bottom command-bar mirror + the ONE command-contract
 * builder of the initial setup.
 *
 * Hints live ONLY in the shell's ONE bottom command bar (never inline) — same
 * contract as the play-card composer (`consolePlayCardUi`) and the colony-trade
 * composer (`consoleColoniesUi`). ConsoleStartScene derives its live state into
 * a `StartSceneCommandState` and publishes `startSceneCommands(state)` here;
 * the shell's `commands()` reads them verbatim for the `startTask` surface —
 * the bar can never diverge from what the buttons actually do.
 *
 * The setup grammar (the 2026-07 polish pass):
 *  - A is CONTEXT-EXACT: «Выбрать» on a pickable card, «Снять выбор» on a
 *    picked card, ABSENT while the pick limit blocks the focused card (the
 *    context rail explains the limit), the launch verb on the summary.
 *  - LT / RT are the ONE symmetric step navigation (prev / next step). RT is
 *    gated on the step being valid; it stops AT the summary — starting the
 *    game is ONLY the explicit A commit there. LB / RB are NOT used anywhere
 *    in the initial setup (they keep their in-game role untouched).
 *  - No generic «Навигация» hint: d-pad browsing is base behaviour.
 */
import {reactive} from 'vue';
import type {GlyphControl} from '@/client/gamepad/glyphSets';

// A structural subset of the command bar's `ConsoleCommand`, so the shell can
// render these verbatim.
export type StartCommand = {
  control: GlyphControl,
  label: string,
  enabled?: boolean,
  highlight?: boolean,
  /** The press is a HOLD (the shared confirm gate) — the bar draws the ring. */
  hold?: boolean,
  /** The TV fit model's drop priority (higher drops first; `defaultDropPriority` when omitted). */
  priority?: number,
};

/** The scene facts the command contract is derived from (pure — testable). */
export type StartSceneCommandState = {
  /** The deal cinematic is running — any press only skips it. */
  dealActive: boolean,
  mode: 'wizard' | 'ceremony',
  /** Wizard: on the final summary (no live card step). */
  onSummary: boolean,
  // ── wizard card step ──
  /** min === max === 1 (corporation / CEO): A selects AND advances. */
  singlePick: boolean,
  /** The focused card is currently picked (multi-pick steps). */
  focusedPicked: boolean,
  /** A can pick the focused card right now (limit not reached / replace). */
  canPickFocused: boolean,
  /** The step has cards to inspect. */
  hasCards: boolean,
  /** The step satisfies the server's min/max (+ budget) → RB may advance. */
  stepComplete: boolean,
  /** A previous wizard step exists (LT). */
  hasPrevStep: boolean,
  // ── wizard summary ──
  /** «Begin the game» / «Submit your choice» (the launch readout's verb). */
  launchVerb: string,
  /** This press is the LAST input the game needs (earns the highlight). */
  launches: boolean,
  /** Every step complete → the summary A can submit. */
  wizardReady: boolean,
  /**
   * SENT — the setup is confirmed and the table is still finishing. Nothing
   * is asked of this player, so the bar must not offer a verb it cannot
   * honour: only «свернуть» (and the inspect that is always base behaviour).
   */
  awaiting: boolean,
  // ── ceremony ──
  /** The card-payment beat is the one live decision. */
  payBeat: boolean,
  /** The ceremony A verb (Play now / Copy / Select). */
  ceremonyVerb: string,
  /** The ceremony has an actionable focus target. */
  hasFocusables: boolean,
  /**
   * THE RISK STAGE is up — A was pressed on a prelude whose effect cannot
   * resolve right now, so the press did NOT commit: it opened the stage that
   * says what is missing and what could still fix it.
   *
   * `undefined` = not in that stage. Otherwise it carries the VERB of the
   * committing press, and that verb comes from the same function as the
   * warning text (`preludeRisk`) — which is the whole point. The bar used to
   * read «A — Подтвердить» beside «Сначала разыграйте другой пролог»: two true
   * sentences whose only possible joint reading was «press A to go to the
   * other prelude», and pressing A burned the card instead. A generic verb is
   * therefore not merely vague here, it is WRONG, and it can no longer be
   * supplied — this field IS the label.
   */
  riskCommitLabel?: string,
  /** …and whether that press is a HOLD (the shared gate) or a second tap. */
  riskHold?: boolean,
  /**
   * The FIRST-ACTION stage (the deployment's conditional last stage):
   *  · 'off'     — no stage (the queue grammar owns the bar);
   *  · 'waiting' — standing, but it is not the player's turn yet: NO active
   *    CTA is advertised (a verb the press cannot honour is a lie) — only
   *    the inspect and the minimize;
   *  · 'ready'   — the marked prompt is live: A performs the first action;
   *  · 'busy'    — the rise / the submit round trip: nothing is pressable,
   *    the bar goes honestly quiet for the beat.
   */
  firstAction: 'off' | 'waiting' | 'ready' | 'busy',
  /** Several corporations owe their opening move and the stage stands on
   *  one of them: LB/RB hand the seat to another (the player's order). */
  firstActionChoice?: boolean,
  /**
   * The standing briefing draws the table's answer («Сработает») — R3 opens the «Эффекты» layer (TR81; the forecast's
   * law 9: every surface that draws the answer is a door). Advertised only while the door may open.
   */
  firstActionEffects?: boolean,
  /** The focused Prelude of the deployment queue draws the table's answer (TR82) — R3 opens the same layer. */
  queueEffects?: boolean,
  /**
   * The BONUS-ACTION stage («Фора» — «immediately take 2 actions»):
   *  · 'off'      — no stage;
   *  · 'waiting'  — the bonuses are owed but the prompt has not arrived /
   *    something of the deployment is still in flight: no CTA is advertised,
   *    because the press could not be honoured;
   *  · 'ready'    — A hands the screen to the BOARD, where the actions are
   *    actually taken. The verb says where the press GOES, not what it does
   *    to the card: it is a hand-off, and the player must know that the
   *    workspace is not being dismissed.
   *
   * B is deliberately absent from this stage's own additions: the stage is a
   * hand-off announcement, and the ordinary minimize is what B already means
   * everywhere in this workspace.
   */
  bonusAction?: 'off' | 'waiting' | 'ready',
  /**
   * The stage-panel cursor stands on a CLAIMABLE GAIN row (Head Start's
   * «получить до или после»): A claims that gain instead of the stage's own
   * CTA, and the bar must say so — a label the press will not honour is a lie.
   */
  stageGainFocused?: boolean,
  /** …and it is worth NOTHING at this moment («2 M€ per card in hand» over an empty hand): taking it now would only lose it. */
  stageGainEmpty?: boolean,
  /** The window overview's CTA leads into the corp SUB-STAGE («Перейти к
   *  первому действию») instead of the board hand-off. */
  bonusFirstPending?: boolean,
  /** The corp briefing is the window's SUB-STAGE — B is one logical level
   *  («Назад» to the overview), never the workspace minimize. */
  bonusSub?: boolean,
  /**
   * CAMPAIGN: legacy cards (the corporation lineage and/or the carried
   * projects) exist for this seat — R3 opens the LEGACY OVERVIEW from EVERY
   * wizard page (corp step through the summary, the awaiting summary
   * included). The information can change the player's picks, so the door is
   * advertised everywhere the picks are made.
   */
  legacyAvailable?: boolean,
  /**
   * The LEGACY OVERVIEW stage is open — a read-only sub-stage of the wizard
   * (the workspace descends into «НАСЛЕДИЕ › ОБЗОР»). It owns the bar: X
   * inspects the focused legacy card, B is ONE logical level back to the
   * page the player descended from (never the workspace minimize).
   */
  legacyOverview?: boolean,
  /**
   * CAMPAIGN «ТЕНДЕРЫ» (the finale's start) — THE DOOR (§19): the dock's «ТЕНДЕРЫ» block opens on L3 from every wizard
   * page; `ready` = how many tenders execute on THIS page (the verb is lit and says so — «Тендеры · можно исполнить»).
   */
  tenderDoor?: {ready: number},
  /** …the door's LIST stands: A executes the focused certificate (disabled, never hidden, when it is not this page's). */
  tenderList?: {enabled: boolean},
  /**
   * …the ACTIVATION SHEET stands (§20): A is the tender's verb (or, for «Целевой запрос», A names the focused tag and RT
   * asks), X reads the certificate, B goes back to the list.
   */
  tenderSheet?: {verb: string, enabled: boolean, tag: boolean, pickLabel: string, pickEnabled: boolean},
  /**
   * …or a tender's MODE stands on its page (§16.3 · §19): a CONFIRM (A executes the previewed effect, B cancels), an
   * EXCHANGE (A marks / unmarks the focused card, RT exchanges, B cancels — nothing sent), the REQUEST (A names a tag,
   * RT asks) or the RESTRUCTURING (one row — A takes one lineage corporation out / one candidate in, RT resolves a
   * whole lineage: the swap or the lineage kept; no decline — B only folds the workspace).
   */
  tenderMode?: {kind: 'confirm' | 'review' | 'restructure' | 'tag', commitLabel: string, canCommit: boolean, pickLabel: string, pickEnabled: boolean},
  /**
   * The press on the focused item WOULD BE REFUSED right now (`startPressRefusal` over the live signals) — the bar
   * dims A and names the wait, so a press that does nothing is never advertised.
   */
  pressBlocked?: StartPressRefusal,
};

/**
 * THE TENDER DOOR's verb (§19): always «Тендеры» on L3; on a page where a tender executes the verb is LIT (the bar's
 * hot glyph) while the block it opens says so in words («МОЖНО ИСПОЛНИТЬ · N» under a kant). The label stays SHORT and
 * the lit verb drops with the step triggers, never before them: a long lit label once pushed RT «След. шаг» off the
 * 4K bar — the one verb this page newly offers must not cost the page its own way forward.
 */
function tenderDoorHint(door: {ready: number}): StartCommand {
  return door.ready > 0 ?
    {control: 'stickL', label: 'Tenders', highlight: true, priority: 2} :
    {control: 'stickL', label: 'Tenders'};
}

/**
 * The initial-setup command contract — ONE pure derivation for the bar.
 * Order follows the console convention: A · X · LB · RB · B.
 */
export function startSceneCommands(s: StartSceneCommandState): Array<StartCommand> {
  // While the deal cinematic runs, selection is NOT interactive yet — the
  // bar advertises only the skip (any button skips).
  if (s.dealActive) {
    return [{control: 'confirm', label: 'Skip'}];
  }
  if (s.mode === 'wizard') {
    // THE LEGACY OVERVIEW owns the bar while it is open — a read-only
    // sub-stage: X inspects, B goes ONE level back to the page the player
    // descended from (picks and focus untouched by construction).
    if (s.legacyOverview === true) {
      return [
        {control: 'secondary', label: 'Inspect'},
        {control: 'back', label: 'Back'},
      ];
    }
    // THE ACTIVATION SHEET owns the bar while it stands: the tender's ONE verb, the hero's inspection, one level back.
    if (s.tenderSheet !== undefined) {
      const sheet: Array<StartCommand> = s.tenderSheet.tag ? [
        {control: 'confirm', label: s.tenderSheet.pickLabel, enabled: s.tenderSheet.pickEnabled},
        {control: 'triggerR', label: s.tenderSheet.verb, enabled: s.tenderSheet.enabled, highlight: s.tenderSheet.enabled},
      ] : [
        {control: 'confirm', label: s.tenderSheet.verb, enabled: s.tenderSheet.enabled, highlight: s.tenderSheet.enabled},
      ];
      sheet.push({control: 'secondary', label: 'Inspect'});
      sheet.push({control: 'back', label: 'Back'});
      return sheet;
    }
    // THE TENDER DOOR's LIST owns the bar while it stands: A executes the focused certificate of this page, X reads,
    // B goes ONE level back to the page (L3 too — the door's own stick).
    if (s.tenderList !== undefined) {
      return [
        {control: 'confirm', label: 'Execute', enabled: s.tenderList.enabled, highlight: s.tenderList.enabled},
        {control: 'secondary', label: 'Inspect'},
        {control: 'back', label: 'Back'},
      ];
    }
    // A CONFIRM mode: the tender's effect is previewed on its page — A executes it, B cancels with nothing sent.
    if (s.tenderMode !== undefined && s.tenderMode.kind === 'confirm') {
      return [
        {control: 'confirm', label: s.tenderMode.commitLabel, enabled: s.tenderMode.canCommit, highlight: s.tenderMode.canCommit},
        {control: 'secondary', label: 'Inspect'},
        {control: 'back', label: 'Cancel the tender'},
      ];
    }
    // A tender's MODE on a deal step owns the bar: A the pick, RT the one commit, B (and LT for the restructuring)
    // the way out with nothing applied.
    if (s.tenderMode !== undefined) {
      const mode: Array<StartCommand> = [
        {control: 'confirm', label: s.tenderMode.pickLabel, enabled: s.tenderMode.pickEnabled},
        {control: 'triggerR', label: s.tenderMode.commitLabel, enabled: s.tenderMode.canCommit, highlight: s.tenderMode.canCommit},
      ];
      mode.push({control: 'secondary', label: 'Inspect'});
      // The RESTRUCTURING has no way back — its cards are drawn (the owner, 2026-11-09): B folds the workspace as on
      // any page, the decision stays; the exchange and the request are previews, B cancels them.
      mode.push({control: 'back', label: s.tenderMode.kind === 'restructure' ? 'Minimize' : s.tenderMode.kind === 'tag' ? 'Cancel the request' : 'Cancel the exchange'});
      return mode;
    }
    if (s.awaiting) {
      // The player's part is done — an A here would advertise a press that
      // does nothing. B minimizes (the board announces the wait, and the
      // deployment invites everyone back at the same moment).
      const hints: Array<StartCommand> = [
        {control: 'secondary', label: 'Inspect'},
      ];
      if (s.tenderDoor !== undefined) {
        hints.push(tenderDoorHint(s.tenderDoor));
      }
      if (s.legacyAvailable === true) {
        hints.push({control: 'stickR', label: 'Legacy'});
      }
      hints.push({control: 'back', label: 'Minimize'});
      return hints;
    }
    if (s.onSummary) {
      // The launch is the explicit A commit — RT deliberately does NOT
      // exist here (step navigation stops AT the summary; a second,
      // less obvious way to start the game is exactly what this removed).
      const hints: Array<StartCommand> = [
        {control: 'confirm', label: s.launchVerb, enabled: s.wizardReady, highlight: s.launches && s.wizardReady},
      ];
      if (s.hasCards) {
        hints.push({control: 'secondary', label: 'Inspect'});
      }
      if (s.tenderDoor !== undefined) {
        hints.push(tenderDoorHint(s.tenderDoor));
      }
      if (s.legacyAvailable === true) {
        hints.push({control: 'stickR', label: 'Legacy'});
      }
      hints.push({control: 'triggerL', label: 'Prev step'});
      hints.push({control: 'back', label: 'Minimize'});
      return hints;
    }
    // A card step. A carries its EXACT verb — TOGGLE on every step (a pick
    // stays in the grid with its «Выбрана» band; RT is what advances and
    // physically collects it into the Selection Dock) — or is absent when
    // the limit blocks the focused card (the context rail explains).
    const hints: Array<StartCommand> = [];
    if (s.focusedPicked) {
      hints.push({control: 'confirm', label: 'Deselect'});
    } else if (s.singlePick || s.canPickFocused) {
      hints.push({control: 'confirm', label: 'Select'});
    }
    if (s.hasCards) {
      hints.push({control: 'secondary', label: 'Inspect'});
    }
    if (s.tenderDoor !== undefined) {
      hints.push(tenderDoorHint(s.tenderDoor));
    }
    if (s.legacyAvailable === true) {
      hints.push({control: 'stickR', label: 'Legacy'});
    }
    if (s.hasPrevStep) {
      hints.push({control: 'triggerL', label: 'Prev step'});
    }
    // THE STEP's WAY FORWARD IS THE LAST HINT TO GO (CI's bottle on `1578c8f4fd`, game 445 — a handheld 1024 px bar):
    // a bar too narrow for its five hints drops whole low-priority ones, and «След. шаг» ties «Пред. шаг» (one control
    // family, one width) and went FIRST, being written later — the projects step stood with A, X, LT and B and no word
    // of how to go on; the player toggled cards until the door bought them. The step's commit outranks the way back
    // and the look (`priority` 0 — only A and B, always kept, stand above it).
    hints.push({control: 'triggerR', label: 'Next step', enabled: s.stepComplete, priority: 0});
    hints.push({control: 'back', label: 'Minimize'});
    return hints;
  }
  // The ceremony (the DEPLOYMENT). B = MINIMIZE (the committed-workspace
  // collapse verb): the deployment is irreversible, but hiding it to READ
  // THE BOARD is a legitimate wish — the amber deferred chip brings the
  // player back to the exact same beat. The scene's own input gate still
  // swallows B mid-flight / mid-embed (never mid-motion).
  if (s.payBeat) {
    return [
      // The pay press right after the corporation's landing meets a busy funnel — or the landing's own scene, still
      // telling the merged corporation's gains — too: the bar says so (dim, the wait).
      s.pressBlocked === 'request' || s.pressBlocked === 'hero' ?
        {control: 'confirm', label: 'Performing…', enabled: false} : {control: 'confirm', label: 'Pay'},
      {control: 'back', label: 'Minimize'},
    ];
  }
  // THE BONUS-ACTION STAGE — checked BEFORE the first action, because the
  // bonuses are taken first (the card grants them «immediately») and, when a
  // corporation also owes its opening move, that move is served on the BOARD as
  // one of them. One clear CTA that names the destination; the waiting beat
  // advertises no A at all, exactly like the first-action stage.
  if (s.bonusAction !== undefined && s.bonusAction !== 'off') {
    const hints: Array<StartCommand> = [];
    if (s.bonusAction === 'ready') {
      const cta = s.bonusFirstPending === true ? 'Go to the first action' : 'Go to the board';
      hints.push(s.stageGainFocused === true ?
        {control: 'confirm', label: 'Claim now', highlight: s.stageGainEmpty !== true, enabled: s.stageGainEmpty !== true} :
        {control: 'confirm', label: cta, highlight: true});
    }
    hints.push({control: 'secondary', label: 'Inspect'});
    hints.push({control: 'back', label: 'Minimize'});
    return hints;
  }
  // THE FIRST-ACTION STAGE. One clear CTA when the turn has genuinely
  // arrived; the waiting state deliberately advertises NO A at all.
  if (s.firstAction !== 'off') {
    if (s.firstAction === 'busy') {
      return [];
    }
    const hints: Array<StartCommand> = [];
    if (s.firstAction === 'ready') {
      hints.push(s.stageGainFocused === true ?
        {control: 'confirm', label: 'Claim now', highlight: s.stageGainEmpty !== true, enabled: s.stageGainEmpty !== true} :
        {control: 'confirm', label: 'Take first action', highlight: true});
    }
    // The player's ORDER among several owed corporations — advertised only
    // while a press can honour it (the stage stands, nothing on the wire).
    if (s.firstActionChoice === true) {
      hints.push({control: 'bumperL', label: 'Other corporation'});
    }
    hints.push({control: 'secondary', label: 'Inspect'});
    if (s.firstActionEffects === true) {
      hints.push({control: 'stickR', label: 'Effects'});
    }
    hints.push(s.bonusSub === true ?
      {control: 'back', label: 'Back'} :
      {control: 'back', label: 'Minimize'});
    return hints;
  }
  // THE RISK STAGE — the one ceremony beat where B is not «свернуть» and A is
  // not «подтвердить». The bar states, in the player's own words, exactly what
  // the next input does: it plays the card WITHOUT its effect (held, so a
  // reflex tap cannot produce it), and B goes back to choosing. Never the
  // highlight — the setup's highlight means «this press is what the game is
  // waiting for», and a lost effect is never that.
  if (s.riskCommitLabel !== undefined) {
    return [
      {control: 'confirm', label: s.riskCommitLabel, hold: s.riskHold === true},
      {control: 'secondary', label: 'Inspect'},
      {control: 'back', label: 'Back to selection'},
    ];
  }
  // THE PRESS WOULD BE REFUSED (`startPressRefusal` — the funnel is busy, the bought cards are still arriving, a
  // played card's transaction still stands): the bar SAYS so instead of advertising a verb that does nothing — A is
  // dim and reads the wait («Выполняется…» while the previous answer or the played card's landing is still being
  // performed, «Карты прилетают…» while the dock is receiving); the next press, once the fact has passed, is honoured
  // and the verb comes back. The HERO's wait is named here too: the shell's quiet rung covers its scene only from the
  // lift on (`playedHeroHolding` — never while the submit is in flight), and the ringed item's own pill is the scene's
  // (`pressOffered`) — the merge's landing scene stood under «A Оплатить» while the pad hurried it with the press
  // (`console-start-legacy-quick-press`, the box, 3 of 3). Only `shell` renames nothing: the stage it belongs to reads it.
  if (s.pressBlocked === 'request' || s.pressBlocked === 'delivery' || s.pressBlocked === 'hero') {
    return [
      {control: 'confirm', label: s.pressBlocked === 'delivery' ? 'Cards arriving…' : 'Performing…', enabled: false},
      {control: 'secondary', label: 'Inspect', enabled: s.hasFocusables},
      ...(s.queueEffects === true ? [{control: 'stickR' as const, label: 'Effects'}] : []),
      {control: 'back', label: 'Minimize'},
    ];
  }
  return [
    {control: 'confirm', label: s.ceremonyVerb, enabled: s.hasFocusables},
    {control: 'secondary', label: 'Inspect', enabled: s.hasFocusables},
    ...(s.queueEffects === true ? [{control: 'stickR' as const, label: 'Effects'}] : []),
    {control: 'back', label: 'Minimize'},
  ];
}

/**
 * WHY A DEPLOYMENT PRESS IS REFUSED — the ONE reading of the queue's gate (`ConsoleStartScene.actByName`), pure and
 * spec'd. The deployment honours a press only when what it would start can actually happen:
 *  - `hero`      — a hero transaction is in flight (the press is already being honoured; never a double arm);
 *  - `shell`     — the deployment shell is not revealed / an embedded outcome is presenting / a card is still arriving
 *                  (the destination is not ready — mid-materialization the source card must not release);
 *  - `request`   — the submit funnel is BUSY (`transportRequestInProgress`): the press would launch its cinematic and
 *                  the transport would DROP its submit — a flight for nothing. The «Наследие» row pressed right after
 *                  the bought cards' payment was this: the carried cards lifted off, the grant was never sent, they
 *                  hung in the air until the intake's budget dipped them, and the row still stood;
 *  - `delivery`  — the carried cards' press while the BOUGHT cards are still on their way into the dock: two
 *                  cascades of one dock at once, the second measured against a pose the first is still changing.
 * `undefined` = the press is honoured. The order is the order of the facts' precedence (a hero outranks a shell
 * state, a busy funnel outranks a role's own delivery).
 */
export type StartPressRefusal = 'hero' | 'shell' | 'request' | 'delivery';
export type StartPressSignals = {
  heroActive: boolean,
  /** The deployment is the scene (`mode === 'ceremony'`) — the shell and funnel gates apply there only. */
  ceremony: boolean,
  shellRevealed: boolean,
  embedPresenting: boolean,
  queueArriving: boolean,
  requestInProgress: boolean,
  /** The bought cards' delivery (or the payment itself) is still pending. */
  deliveryPending: boolean,
};
/**
 * ARE CARDS STILL ON THEIR WAY INTO THE DOCK — as the PRESS's gate reads it. Two facts, and the wider one is the
 * admission's: the start's own delivery episode (its payment standing, its cards held or in flight by NAME), and ANY
 * flight still in the air (`handDeliveryState.flights` — what the admission's `card-arrival` block reads). A card's
 * name leaves the ledger at its touchdown; its flight object lives through the tail of the landing — and for that
 * tail the server's next question was still HELD behind the arrival while the gate already said «delivered»: a press
 * on «Наследие» there was honoured, and the carried cards lifted off under a cascade that had not finished (issue
 * #87 — one repeat in twenty on CI's frames; the spec named it as «the early press is REFUSED»).
 * ONE answer for the gate and the admission: nothing is delivered while anything is in the air.
 */
export function startDeliveryInTheAir(episodePending: boolean, flightsInTheAir: number): boolean {
  return episodePending || flightsInTheAir > 0;
}

export function startPressRefusal(kind: string, s: StartPressSignals): StartPressRefusal | undefined {
  if (s.heroActive) {
    return 'hero';
  }
  if (!s.ceremony) {
    return undefined;
  }
  if (!s.shellRevealed || s.embedPresenting || s.queueArriving) {
    return 'shell';
  }
  if (s.requestInProgress) {
    return 'request';
  }
  if (kind === 'legacy' && s.deliveryPending) {
    return 'delivery';
  }
  return undefined;
}

export const consoleStartUi = reactive({
  /** The scene's live footer hints, ready for the command bar. */
  commands: [] as ReadonlyArray<StartCommand>,
});

export function setConsoleStartCommands(commands: ReadonlyArray<StartCommand>): void {
  consoleStartUi.commands = commands;
}

export function resetConsoleStartUi(): void {
  consoleStartUi.commands = [];
}
