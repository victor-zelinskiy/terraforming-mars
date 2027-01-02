/*
 * THE AUTOPILOT — A WHOLE GAME THROUGH THE REAL UI (FREEZE ZERO, stage 6 — «whole games and time»).
 *
 * The monkey walks sixty presses from a fixture and never ends a game: what a game does only as a WHOLE — fourteen
 * generations of research, turns, production and scenes on ONE page, a stack opened and closed two hundred times, the
 * finale after all of it — no walk ever stood on. The autopilot plays a table from its first press to the final
 * scoring, on the bottle's manual clock, the viewer's seat THROUGH THE CONSOLE:
 *
 *  · THE VIEWER presses what the screen offers (the guided pick of `monkeyWalk.ts` — the bar's verbs, the hot one
 *    first; some cursor moves; a few presses of anything). On its ACTION MENU it plays for a seeded while and then
 *    PASSES the way a player does — the basic wheel's ↓ and its confirm.
 *  · THE OTHER SEATS answer by the engine fuzz's generator — a random LEGAL answer through the server's own door
 *    (`bottleServerHost.seatAnswersRandomly`); MarsBot plays on the server's own timers, which are this clock's.
 *  · A QUESTION THE WALK DID NOT GET THROUGH in its budget of presses is answered the same way FOR the viewer — as
 *    another device of the same seat would — and COUNTED by the question's type (`byApi`): a game must end, and the
 *    count says where the screen and a seeded thumb part. It is a statistic of the walk, never a defect by itself; what
 *    judges the page is what always judges it — the journal by cause class, the liveness arbiter, the rebuilds.
 *
 * The whole run is a function of its seed: the table (`fuzzConfig(seed)`), the engine's rng, the presses, the pauses,
 * the other seats' answers.
 */
import type {BottleKey, ConsoleBottle, PageLeave, ScriptedKey} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {lastWord, leaveFinding, monkeyPick, monkeyRng, pageLeft} from './monkeyWalk';
import {createDoorRun} from '../../testing/autopilotDoor';
import {RIVAL_TRADES} from '../../testing/rivalSeat';
import {cardsTheDoorPlayed, CardsBy} from '../../testing/cardProvenance';
import {
  commandKey,
  boardModeExitKey, composerLayoutPress, FIRST_FOCUS_REFUSED_CLASS, LAYOUT_COMMIT_KEYS, OFF_TURN_LOOK_SHARE, OFF_TURN_LOOKS, PILOT_DPAD_KEYS, PilotCommand, PilotLayoutRow, PilotPickSlot, PilotWheelSlot,
  refusedFirstFocus, refusedPickPress, startPickDisplacesTarget, startTargetPress, steppedLayoutPress, SYSTEM_CARD, turnEndKey, unfinishedPress, TURN_SECTION_SHARE, TURN_SECTIONS,
  rivalThinkMs,
} from '../../testing/autopilotHands';

export type AutopilotOptions = {
  /** The walk's cap of presses — a game left standing at it is `capped`, read by where it stood. */
  maxPresses?: number,
  /** Presses on ONE question (not the action menu) before it is answered for the viewer through the server's door. */
  questionBudget?: number,
  /** Presses on one standing of the action menu before the viewer passes: drawn per menu from this range. */
  menuBudget?: readonly [number, number],
  /** The chance that a menu is passed at once (generations must end — the fuzz's own `pass` knob, a little higher). */
  passAtOnce?: number,
  /** Quiet seconds of the SERVER (nobody asked, nothing moving its age) after which the table is called stuck. */
  stuckAfterS?: number,
  /** Presses of the finale (the END phase: the ceremony's screens) before the last word. */
  finalePresses?: number,
  /** Called where the door is about to answer for the viewer — the screen still stands as the walk left it (a reading aid). */
  onDoor?: (what: string, lastPresses: ReadonlyArray<string>) => void,
  /**
   * THE SOAK's SAMPLE (stage 6 — «flat over a whole game»): called ONCE A GENERATION, at the same place every time —
   * the viewer's action menu with nothing on the stack (the board home) — so what it counts (DOM nodes, the kernel's
   * scopes and waits, armed timers, the heap) is comparable from generation to generation. A page that leaks grows.
   */
  sample?: () => Record<string, number>,
  /** A word about the page appended to every press of the log (a reading aid: what stood AFTER the press and its pause). */
  trace?: () => string,
  /**
   * THE CARDS THE GAME IS FOR (stage 6, total coverage — the browser pilot's `dealt`): the deal's projects, or a
   * scenario's targets. On the action menu the pilot goes to the hand when one of them stands in it, and walks the
   * album's cursor to a playable one.
   */
  targets?: ReadonlyArray<string>,
  /** …and every card the opening deals the game for (its corporation, its preludes, its projects): the start's steps take them. */
  startTargets?: ReadonlyArray<string>,
  /** Asked before every step: the walk has what it came for (the census of the faults stands on ONE question) — it ends `done`. */
  done?: () => boolean,
  /**
   * THE RIVALS THINK (2026-12-28 — `rivalThinkMs`): their moves arrive on their own clock, in the middle of whatever the viewer's page is doing. Off, every
   * move of theirs lands in the first half second after the viewer's press, all of them at once — and nothing ever arrives while a page is closing.
   */
  rivalThinks?: boolean,
  /** After every press and its pause: what the wire still owes the walk (a server gone silent is waited out — `monkeyWalk.waitOutSilence`). */
  afterPress?: () => Promise<void>,
};

export type AutopilotResult = {
  /**
   * `finished` — the server reached END and the finale was walked; `capped` — the press cap; `stuck` — nobody asked and
   * nothing moved; `left` — the page asked to leave, and not from the final screen (`leaveFinding`, #257); `done` — the caller's word.
   */
  end: 'finished' | 'capped' | 'stuck' | 'left' | 'done',
  /** The page asked to leave (`pageLeft`), and the game ended there: where it stood as the page asked. */
  leave?: PageLeave,
  /** Why the game is `stuck` when it was the SCREEN that stood — the door's run under one screen (`autopilotDoor.ts`) — and not the table. */
  stuckWhy?: string,
  presses: number,
  generation: number,
  phase: string,
  /** Questions of the viewer that went away under the walk's own presses, by type (`or:menu` — an action taken on the menu). */
  byUi: Record<string, number>,
  /** Questions answered FOR the viewer after the budget of presses, by type. */
  byApi: Record<string, number>,
  /**
   * THE INPUT-TYPE AXIS (stage M ⑥, as the browser's pilot files it — `tests/testing/questionShape.ts`): the SHAPES of the
   * questions the screen answered (never one the door answered), and what the page SENT by response type, a composer's
   * batch included.
   */
  shapes: Record<string, number>,
  sent: Record<string, number>,
  /** The viewer's passes: by the wheel, and through the door when the gesture did not land. */
  passes: {ui: number, api: number},
  /** The other seats' answers. */
  seatMoves: number,
  /** The clock the game took (ms of the bottle's time). */
  tookMs: number,
  /** The soak's samples, one a generation (`AutopilotOptions.sample`): `{gen, …counts}`. */
  soak: Array<Record<string, number>>,
  /** WHERE THE SCREEN STOOD each time the door answered for the viewer: the question, the frames, the bar — what the walk parted from. */
  doors: Array<string>,
  /**
   * THE PRODUCT's ROWS the pilot filed — a law of the screen the product broke under it (`refusedFirstFocus` — a pick
   * that opened on a tile it refuses): `autopilot.bottle.ts` files each as a DEFECT record of the game, by its class.
   */
  findings: Array<{cls: string, text: string}>,
  log: Array<string>,
  /** WHO PLAYED THE VIEWER's CARDS (`tests/testing/cardProvenance.ts`): the tableau at the first look, and what each door answer brought into play. */
  cardsBy: CardsBy,
};

const ARROWS: ReadonlyArray<BottleKey> = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
/** The keys that open a LOOK (a viewer, the journal, a dossier) — a player reads it and closes it; a walk that is going somewhere seldom opens one. */
const LOOK_KEYS: ReadonlySet<ScriptedKey> = new Set<ScriptedKey>(['KeyX', 'KeyR', 'KeyC', 'KeyV']);
/** The presses one question may spend WAITING a flow's own beat out (a committed frame offering neither A nor RT). */
const WAIT_PRESSES_MAX = 120;
/** The least a menu stands with a target playable in the hand: the wheel, the album's walk (16 at most), A, the composer. */
const TARGET_MENU_PRESSES = 45;
/** A bonus action's turn — never passed at once (it has no pass), and as long as the browser pilot's (`console-autopilot.spec`). */
const BONUS_TURN_PRESSES = 60;
/** What a turn that goes to a section stands for beyond the thumb's own menu: the two keys of its wheel and the first presses inside. */
const SECTION_MENU_PRESSES = 5;

/**
 * The guided pick (`monkeyWalk.guidedPick`, with the pilot's own weights: it is going somewhere — A and RT carry a
 * flow on, B leaves it and a look only reads, so both are rare; and a look just opened is mostly closed by the next
 * press, as a player closes it).
 */
function pilotPick(bottle: ConsoleBottle, g: () => number, last: ScriptedKey | undefined, toTheQuestion: boolean = false): BottleKey {
  // PILOT-RULE look-key-close
  if (last !== undefined && LOOK_KEYS.has(last) && g() < 0.75) {
    return 'Escape';
  }
  const offered = bottle.offered();
  // THE PILOT IS ANSWERING (`toTheQuestion` — the second half of a question's budget, after its walk home): at the
  // board home it takes the way the home offers (A — the plate's «Открыть», «Вернуться к заседанию»), and on the
  // question's own screen it presses what carries a flow on and next to never what leaves or only reads. (The box's
  // whole games with the trail, 2026-11-24: at home the wandering pick chose the wheels four times of five, and the
  // door answered questions whose way back stood on the bar the whole time.)
  const sees = (selector: string): boolean => (globalThis as unknown as {window: {document: {querySelector(q: string): unknown}}}).window.document.querySelector(selector) !== null;
  // A LOOK STANDS OPEN (the fullscreen viewer — it covers the bar, whose words under it are another screen's): a
  // player reads it, turns a page or two, and CLOSES it. (The same games: X at the sitting's results, then eleven
  // presses of A inside the viewer while the bar under it read «A К исследованию» — and the door answered.)
  // PILOT-RULE viewer-keys
  if (sees('dialog.con-zoom[open]')) {
    return toTheQuestion || g() < 0.5 ? 'Escape' : ARROWS[Math.floor(g() * ARROWS.length)];
  }
  // …AND EVERY OTHER LOOK OF THE PLAYER's OWN (the browser pilot's rule — CI's bottle on `4d74b4f9a0`: the door over
  // «Information · X Inspect · B Back · Y Close» standing on the draft, B only walking back inside the screen): the
  // information screen closes by Y, the journal and the «Played» table by B. Answering, at once; wandering, now and then.
  // PILOT-RULE own-look-close
  if (sees('.con-info') && (toTheQuestion || g() < 0.35)) {
    return 'KeyY';
  }
  if ((sees('.con-journal') || sees('.con-played:not(.con-played--hero):not(.con-played--embedded)')) && (toTheQuestion || g() < 0.35)) {
    return 'Escape';
  }
  // (…the board home, never a STANDALONE question's own host: with no frame it looked like home, and A — which on a
  // distribution only adds a unit — was pressed to the end of the budget while its commit stood on X: bottle game 1188,
  // three questions answered by the door. On a host the weighted pick below carries the flow on, X included.)
  const onTaskHost = sees('.con-task-host');
  // (…and a MODE of the board is not home: answering, its own exit first — the plate stands only on the board itself;
  //  the box's game 3094 nudged the stick round the scale inspection's ring until the door answered.)
  // PILOT-RULE mode-exit
  const modeExit = toTheQuestion && !sees('.con-quick') ? boardModeExitKey(bottle.frames(), offered) : undefined;
  if (modeExit !== undefined) {
    return modeExit;
  }
  // PILOT-RULE answer-mode
  if (toTheQuestion && offered.some((o) => o.key === 'Enter') && bottle.frames().length === 0 && !sees('.con-quick') && !onTaskHost) {
    return 'Enter';
  }
  const roll = g();
  // A LOOK JUST CLOSED IS NOT OPENED AGAIN AT ONCE (the bottle on the scenario of the Parliament, 2026-11-27: at the
  // sitting's verdict «X Осмотреть» opened a corporation's look, B closed it to a level that offered X again, and the
  // thumb walked X · B · X · B to the end of the question's budget — «A К исследованию» one B further up; the door
  // answered). After B, a player goes on — up, along, or with the flow — never straight back into the look.
  const reopens = (o: {key: BottleKey, label: string}): boolean => last === 'Escape' && LOOK_KEYS.has(o.key) && !commits(o);
  // (X IS THE FLOW's COMMIT AS OFTEN AS IT IS A LOOK — «Confirm trade», «Pay», «Collect»: its word says which.)
  const commits = (o: {key: BottleKey, label: string}): boolean => o.key === 'KeyX' && LAYOUT_COMMIT_KEYS.some((word) => o.label.startsWith(word));
  if (roll < (toTheQuestion ? 0.8 : 0.7) && offered.length > 0) {
    const carries = (o: {key: BottleKey, hot: boolean, label: string}): number => (o.hot ? 8 : 0) + (o.key === 'Enter' || commits(o) ? 6 : o.key === 'Period' ? 4 : 0);
    // PILOT-RULE no-look-reopen
    const weight = (o: {key: BottleKey, hot: boolean, label: string}): number => reopens(o) ? 0 : (toTheQuestion ?
      (carries(o) > 0 ? carries(o) + 4 : o.key === 'KeyX' ? (onTaskHost ? 8 : 2) : LOOK_KEYS.has(o.key) || o.key === 'Escape' || o.key === 'Comma' || o.key === 'KeyY' ? 0.1 : 1) :
      (LOOK_KEYS.has(o.key) && !commits(o) ? 0.5 : (o.hot ? 8 : 0) + (o.key === 'Enter' || commits(o) ? 6 : o.key === 'Period' ? 4 : o.key === 'Escape' ? 0.5 : 2)));
    let x = g() * offered.reduce((sum, o) => sum + weight(o), 0);
    for (const o of offered) {
      x -= weight(o);
      if (x < 0) {
        return o.key;
      }
    }
    return offered[0].key;
  }
  if (roll < 0.93) {
    return ARROWS[Math.floor(g() * ARROWS.length)];
  }
  return monkeyPick(g);
}

type PageEl = {textContent: string | null, classList: {contains(c: string): boolean}, getAttribute(a: string): string | null,
  querySelector(q: string): PageEl | null, querySelectorAll(q: string): Iterable<PageEl>};
type PageDoc = {querySelector(q: string): PageEl | null, querySelectorAll(q: string): Iterable<PageEl>};
const pageDoc = (): PageDoc => (globalThis as unknown as {window: {document: PageDoc}}).window.document;
/** Something of the page stands (a selector matches). */
export const pageSees = (selector: string): boolean => pageDoc().querySelector(selector) !== null;
/** THE BAR, READ AS ROWS (`autopilotHands.PilotCommand`) — lit and grey, the d-pad's glyphs as rows of their own: the browser pilot's reading. */
export function pageBarCommands(): Array<PilotCommand> {
  return [...pageDoc().querySelectorAll('.con-cmdbar__cmd')].flatMap((cmd) => {
    const label = (cmd.querySelector('.con-cmdbar__label')?.textContent ?? '').trim();
    const lit = !cmd.classList.contains('con-cmdbar__cmd--disabled');
    return [...cmd.querySelectorAll('.gp-glyph')].map((glyph, nth) => commandKey(cmd.getAttribute('data-cmd'), nth) ?? PILOT_DPAD_KEYS[(glyph.textContent ?? '').trim()])
      .filter((key) => key !== undefined).map((key) => ({key, label, lit}));
  });
}
/** The basic wheel's two ends of a turn — lit, grey, or not in sight. */
export function pageWheelSlot(id: string): PilotWheelSlot {
  const el = pageDoc().querySelector(`.con-quick [data-quick-id="${id}"]`);
  return el === null ? 'none' : el.classList.contains('con-quick__slot--disabled') ? 'grey' : 'lit';
}
/** The colony grid as it stands (`.con-colonies__slot`) — the tiles, the ones the pick refuses, the cursor, a stage over it. */
export function pageColonyGrid(): {focused: number, parked: boolean, slots: Array<PilotPickSlot>} | undefined {
  const slots = [...pageDoc().querySelectorAll('.con-colonies__grid .con-colonies__slot')];
  return slots.length === 0 ? undefined : {
    focused: slots.findIndex((s) => s.classList.contains('con-colonies__slot--focused')),
    parked: pageDoc().querySelector('.con-colonies__browse--parked') !== null,
    slots: slots.map((s) => ({name: (s.querySelector('.con-coltile')?.getAttribute('data-test') ?? '').replace('con-colony-', ''),
      refused: s.querySelector('.con-coltile--blocked') !== null})),
  };
}

/** The composer's first LAYOUT row with units left (`autopilotHands.PilotLayoutRow`); no row in focus — the commit below them all. */
export function pageLayoutRow(): PilotLayoutRow | undefined {
  const rows = [...pageDoc().querySelectorAll('.con-composer .con-composer__row')];
  const left = (row: PageEl): number => Number(row.querySelector('[data-composer-lanes]')?.getAttribute('data-lanes-left') ?? '0');
  const at = rows.findIndex((row) => left(row) > 0);
  const cursor = rows.findIndex((row) => row.classList.contains('con-composer__row--focused'));
  return at < 0 ? undefined : {focused: cursor === at, below: cursor < 0 || cursor > at, left: left(rows[at])};
}

/** The pilot's own PASS GESTURE and the walk home it starts from (`createPassGesture`). */
export type PassGesture = {
  walkHome(orPass: boolean): Promise<void>,
  /** `true` — the turn ended by the wheel (the server moved on); `'resumed'` — a decision set aside was taken up first; `false` — the gesture did not land. */
  passByWheel(promptId: number | undefined): Promise<boolean | 'resumed'>,
};

/**
 * THE PASS, AS A PLAYER MAKES IT — the bottle pilot's own gesture (the board home, the basic wheel, its ↓ slot, the
 * confirm; «Пропустить ход» on a second action; what stands unfinished ended by the bar's own lit verb first), made
 * here so a class replay runs EXACTLY the hand the pilot runs (`classReplays.bottle.ts`). `press` is the caller's own
 * (the pilot counts and logs its presses), `log` its walk.
 */
export function createPassGesture(bottle: ConsoleBottle, viewer: string, press: (key: BottleKey, pauseMs: number) => Promise<void>, log: Array<string>): PassGesture {
  const server = bottleServer();
  /** The question whose unfinished decision the pass gesture took up (once a question). */
  let resumedOn: number | undefined;
  /** The board home stands: no frame, no look, no wheel (what a decision set aside is taken up from). */
  const atHome = (): boolean => bottle.frames().length === 0 && !pageSees('dialog.con-zoom[open]') && !pageSees('.con-quick');
  /**
   * THE BOARD HOME — every level between it and the pilot is left the way a player leaves it: B where the bar offers B
   * (a workspace, a look, a wheel), Y where the bar closes only by Y (the information screen's top). The home is the
   * screen whose bar offers the basic wheel and no way back (`orPass` — the pass slot in sight is home enough).
   */
  const walkHome = async (orPass: boolean): Promise<void> => {
    for (let i = 0; i < 10; i++) {
      const offered = bottle.offered();
      const offers = (key: BottleKey): boolean => offered.some((o) => o.key === key);
      // (…the pass in sight is home enough only where the wheel would END the turn — `autopilotHands.turnEndKey`.)
      // PILOT-RULE turn-end-wheel
      if ((orPass && turnEndKey(pageWheelSlot('pass'), pageWheelSlot('skipTurn')) !== undefined) ||
          (bottle.frames().length === 0 && !pageSees('dialog.con-zoom[open]') && !pageSees('.con-quick') && offers('Comma') && !offers('Escape'))) {
        break;
      }
      // (A MODE OF THE BOARD is left by its own exit — `autopilotHands.boardModeExitKey`, the browser pilot's rule.)
      // PILOT-RULE mode-exit
      const modeExit = !pageSees('dialog.con-zoom[open]') && !pageSees('.con-quick') ? boardModeExitKey(bottle.frames(), offered) : undefined;
      await press(modeExit ?? (offers('Escape') || !offers('KeyY') ? 'Escape' : 'KeyY'), 600);
    }
  };
  /**
   * A SLOT OF THE WHEEL, whichever way the settings open it: the direction activates it at once, or only puts the cursor there and A opens it. The
   * pilot turned the second on in the middle of its game and could not pass from then on (game 600415, four generations by the door).
   */
  const takeSlot = async (dir: 'ArrowDown' | 'ArrowUp', pauseMs: number): Promise<void> => {
    await press(dir, pauseMs);
    if (!await bottle.until(() => !pageSees('.con-quick'), 1_500, 100) && bottle.offered().some((o) => o.key === 'Enter')) {
      await press('Enter', 400);
    }
  };
  const passByWheel = async (promptId: number | undefined): Promise<boolean | 'resumed'> => {
    for (let attempt = 0; attempt < 3; attempt++) {
      await walkHome(true);
      if (!pageSees('.con-quick [data-quick-id="pass"]')) {
        await press('Comma', 400);
        await bottle.until(() => pageSees('.con-quick [data-quick-id="pass"]'), 1_500, 100);
      }
      // THE TURN's SECOND ACTION ENDS BY «ПРОПУСТИТЬ ХОД», never by the pass (the rules: a pass is the turn's FIRST
      // action — the bottle's scenario of the cities, game 41: the menus that played the game's cards ran into the
      // second action, the pilot read the grey pass as an unfinished action and the door passed). The wheel's up slot
      // ends the turn at once — no confirm.
      if (pageSees('.con-quick [data-quick-id="pass"].con-quick__slot--disabled') &&
          pageSees('.con-quick [data-quick-id="skipTurn"]:not(.con-quick__slot--disabled)')) {
        await takeSlot('ArrowUp', 800);
        if (await bottle.until(() => server.seatTruth(viewer).promptId !== promptId, 6_000, 250)) {
          return true;
        }
        continue;
      }
      // THE PASS IS NOT OPEN YET — an action of the player's own stands unfinished (CI's bottle on `4d74b4f9a0`, game
      // 558: the opening minimized with Industrialists Campaign's rally still owed to it, the wheel's slots «Finish your
      // current action first»; the gesture could not land and the door passed). The bar's own lit verb ends it
      // (`autopilotHands.unfinishedPress` — the browser pilot's hand): the wheel closed, a STAGED tile cancelled by its
      // B (box game 5016 — the greenery from the wheel's ◀; this gesture used to give up there and the door passed), a
      // decision set aside taken up by the home's A, at home — once a question. Then the gesture again.
      if (pageSees('.con-quick [data-quick-id="pass"]') && turnEndKey(pageWheelSlot('pass'), pageWheelSlot('skipTurn')) === undefined) {
        log.push('[UNFINISHED]');
        for (let step = 0; step < 6; step++) {
          if (turnEndKey(pageWheelSlot('pass'), pageWheelSlot('skipTurn')) !== undefined) {
            break;
          }
          // PILOT-RULE unfinished-first
          const next = unfinishedPress(pageSees('.con-quick'), pageBarCommands(), atHome());
          if (next === undefined || (next.does === 'resume' && resumedOn === promptId)) {
            break;
          }
          await press(next.key as BottleKey, next.does === 'resume' ? 800 : 400);
          if (next.does === 'resume') {
            resumedOn = promptId;
            return 'resumed';
          }
        }
        continue;
      }
      await takeSlot('ArrowDown', 400);
      await bottle.until(() => pageSees('.con-confirm'), 1_500, 100);
      await press('Enter', 800);
      if (await bottle.until(() => server.seatTruth(viewer).promptId !== promptId, 6_000, 250)) {
        return true;
      }
    }
    return false;
  };
  return {walkHome, passByWheel};
}

/** The game's page has left (`pageLeft`): where it stood, and, if that was not the final screen, the game is `left` and it is a finding. */
function bookLeave(played: AutopilotResult, leave: PageLeave): void {
  played.leave = leave;
  const finding = leaveFinding(leave, `generation ${played.generation}, after ${played.presses} press(es)`);
  if (finding !== undefined) {
    played.end = 'left';
    played.findings.push(finding);
  }
}

/**
 * THE GAME'S LAST WORD (`monkeyWalk.lastWord`): the untouched spell after a game, whatever it left on screen — the finale's
 * last screen, or where a capped game stood. What the page asks in it is a leave like any other. A page that left before
 * its game was over has none.
 */
export async function gameLastWord(bottle: Pick<ConsoleBottle, 'advance' | 'pageLeaves'>, played: AutopilotResult, ms: number): Promise<void> {
  if (played.end === 'left') {
    return;
  }
  const leave = await lastWord({bottle, left: undefined}, ms);
  if (played.leave === undefined && leave !== undefined) {
    bookLeave(played, leave);
  }
}

/**
 * Play the table the bottle stands on to its end. `seats` — the table's seats in order (the viewer is `bottle.seatId`).
 * The caller boots the bottle, and afterwards gives the page its last word and reads the journal — as after a walk.
 */
export async function autopilotGame(bottle: ConsoleBottle, seats: ReadonlyArray<{id: string}>, seed: string, options: AutopilotOptions = {}): Promise<AutopilotResult> {
  const server = bottleServer();
  const maxPresses = options.maxPresses ?? 4_000;
  const questionBudget = options.questionBudget ?? 45;
  const [menuMin, menuMax] = options.menuBudget ?? [4, 26];
  const passAtOnce = options.passAtOnce ?? 0.18;
  const stuckAfterMs = (options.stuckAfterS ?? 180) * 1000;
  // PILOT-RULE finale-cut
  const finalePresses = options.finalePresses ?? 40;
  const g = monkeyRng(`${seed}:pilot`);
  const seatRng = monkeyRng(`${seed}:seats`);
  const lookRng = monkeyRng(`${seed}:looks`);
  const viewer = bottle.seatId;
  const others = seats.map((seat) => seat.id).filter((id) => id !== viewer);
  const startedAt = bottle.clock.now();
  // (What the page sent before this game is not this game's: the wire's count is read as a difference.)
  const sentBefore = {...bottle.wire.sent};
  const result: AutopilotResult = {
    end: 'capped', presses: 0, generation: 0, phase: '', byUi: {}, byApi: {}, shapes: {}, sent: {}, passes: {ui: 0, api: 0}, seatMoves: 0, tookMs: 0, soak: [], doors: [], findings: [], log: [],
    // (The cards on the viewer's tableau before the first press are the fixture's — never the pilot's.)
    cardsBy: {fixture: server.seatPlayed(viewer), door: []},
  };
  const bump = (into: Record<string, number>, key: string): void => {
    into[key] = (into[key] ?? 0) + 1;
  };
  // THE DOOR UNDER ONE SCREEN (`tests/testing/autopilotDoor.ts` — stage M: a screen the door has to answer for again and
  // again, with not one answer on the screen in between, cannot be answered — the game ends `stuck` there, the screen
  // named, instead of playing on behind it). Asked right after a door's row is written.
  const doorRun = createDoorRun();
  const doorStood = (): boolean => {
    const why = doorRun.door(result.doors[result.doors.length - 1] ?? '');
    if (why === undefined) {
      return false;
    }
    result.end = 'stuck';
    result.stuckWhy = why;
    result.log.push(`[STUCK-BY-DOOR ${why}]`);
    return true;
  };
  let lastKey: ScriptedKey | undefined;
  const press = async (key: ScriptedKey, pauseMs: number): Promise<void> => {
    const committing = key === 'KeyX' && bottle.offered().some((o) => o.key === 'KeyX' && LAYOUT_COMMIT_KEYS.some((word) => o.label.startsWith(word)));
    const echo = await bottle.press(key);
    // (A commit on X is no look to close: what follows it is the flow's own.)
    lastKey = key === 'KeyX' && committing ? undefined : key;
    result.presses++;
    await goOn(pauseMs);
    // (What the run does beside the game — a lid closed for three hours, an answer waited out — is no quiet of the game's.)
    const beside = bottle.clock.now();
    await options.afterPress?.();
    quietSince += bottle.clock.now() - beside;
    result.log.push(`${key}:${echo}${options.trace === undefined ? '' : `{+${pauseMs} ${options.trace()}}`}`);
  };
  /** A player's rhythm, a little brisker than the monkey's: the pilot is playing, not poking. */
  const pause = (): number => {
    const roll = g();
    // PILOT-RULE press-rhythm
    return Math.round(roll < 0.75 ? 150 + g() * 350 : roll < 0.97 ? 600 + g() * 1200 : 2500 + g() * 3000);
  };

  // The question the viewer stands on (the server's number), how it has been pressed at, and who answered it.
  // (`turn` — the thumb plays a TURN here: the menu, or a bonus action's menu, which has no pass.)
  let standing: {promptId: number | undefined, type: string, shape: string, menu: boolean, turn: boolean, presses: number, budget: number, byApi: boolean, waited: number,
    handVisits: number, handTarget?: string, handSteps: number, startTargetTries: number, section: Array<ScriptedKey>, toSection: boolean} | undefined;
  const targets = new Set(options.targets ?? []);
  const startTargets = new Set(options.startTargets ?? options.targets ?? []);
  let quietSince = bottle.clock.now();
  let lastAge = -1;
  let sampledGeneration = 0;
  /** The game's age at the last off-turn look considered, and how many were made. */
  let lookedAt = -1;
  let looks = Math.floor(lookRng() * OFF_TURN_LOOKS.length);
  /** The turns that went to a section so far (`autopilotHands.TURN_SECTIONS`) — a stream of their own, two games start apart. */
  const sectionRng = monkeyRng(`${seed}:sections`);
  let sections = Math.floor(sectionRng() * TURN_SECTIONS.length);
  const nextSection = (): Array<ScriptedKey> => {
    const section = TURN_SECTIONS[sections++ % TURN_SECTIONS.length];
    result.log.push(`[SECTION ${section.name}]`);
    return [...section.keys];
  };
  /** The start's last press gave a card back (see «THE START SCENE»). */
  let startTrimmed = false;

  const thinkRng = monkeyRng(`${seed}:thinks`);
  /** What each rival thinks over, and when they will have decided. */
  const thought = new Map<string, {promptId: number | undefined, at: number}>();
  /** How long this seat still thinks (0 — it moves now, or nobody asks it). */
  const thinksFor = (seat: string): number => {
    const {promptId, waitingFor} = server.seatTruth(seat);
    if (options.rivalThinks !== true || waitingFor === undefined) {
      return 0;
    }
    if (thought.get(seat)?.promptId !== promptId || !thought.has(seat)) {
      thought.set(seat, {promptId, at: bottle.clock.now() + rivalThinkMs(thinkRng(), thinkRng())});
    }
    return Math.max(0, (thought.get(seat)?.at ?? 0) - bottle.clock.now());
  };
  /** The page's time goes on — and a rival who has decided in it moves AT THAT MOMENT, never at the end of the pause. */
  const goOn = async (ms: number): Promise<void> => {
    let left = ms;
    while (left > 0) {
      const next = Math.min(...others.map(thinksFor).filter((wait) => wait > 0), Number.POSITIVE_INFINITY);
      if (next > left) {
        await bottle.advance(left);
        return;
      }
      await bottle.advance(next);
      left -= next;
      await othersMove();
    }
  };

  const othersMove = async (): Promise<void> => {
    for (const seat of others) {
      // (A seat may be asked again by its own answer — a card's follow-up; a few in a row, then the viewer's turn to look.)
      for (let i = 0; i < 6 && server.seatTruth(seat).waitingFor !== undefined && thinksFor(seat) === 0; i++) {
        // (A SEAT THAT CAN TERRAFORM MOSTLY DOES — `seatTerraforms`: the two-seat scenario tables ran fifty generations.)
        // (…and while the viewer looks at the colonies a seat that can trade does: what it pays lands under that look.)
        const watched = bottle.frames().some((frame) => frame.startsWith('colonies'));
        if (!watched && seatRng() < 0.7 && await server.seatTerraforms(seat, seatRng()) !== undefined) {
          result.seatMoves++;
          await bottle.clock.drain();
          continue;
        }
        // PILOT-RULE rivals-api
        const moved = await server.seatAnswersRandomly(seat, seatRng(), undefined, watched || seatRng() < RIVAL_TRADES);
        if (moved === undefined) {
          break;
        }
        result.seatMoves++;
        await bottle.clock.drain();
      }
    }
  };

  /** THE PASS, AS A PLAYER MAKES IT: the board home, the basic wheel (LT), its ↓ slot, the confirm (`createPassGesture`). */
  const sees = pageSees;
  const barCommands = pageBarCommands;
  /** A command the bar shows GREY (by its key: «RT») — the commit still to come. */
  const barGreys = (key: BottleKey): boolean => barCommands().some((command) => command.key === key && !command.lit);
  const {walkHome, passByWheel} = createPassGesture(bottle, viewer, press, result.log);
  /** The colony questions whose refused first focus is filed already (see «A PICK OPENS ON A CANDIDATE IT TAKES»). */
  const firstFocusFiled = new Set<number>();
  /**
   * THE HAND's ALBUM as it stands — by its own structure (a card's page, its row, its place in the row), never a rect:
   * the browser pilot's probe (`console-autopilot.spec.ts` — `seen.hand`), read off the bottle's document.
   */
  type AlbumCard = {name: string, playable: boolean, page: number, row: number, col: number};
  const album = (): {focused: number, cards: Array<AlbumCard>} | undefined => {
    type El = {classList: {contains(c: string): boolean}, getAttribute(a: string): string | null, closest(q: string): El | null,
      parentElement: El | null, querySelectorAll(q: string): Iterable<El>};
    const doc = (globalThis as unknown as {window: {document: {querySelectorAll(q: string): Iterable<El>}}}).window.document;
    const slots = [...doc.querySelectorAll('.con-hand__slot')];
    if (slots.length === 0 || !slots.some((el) => el.classList.contains('con-hand__slot--playable') || el.classList.contains('con-hand__slot--unplayable') ||
        el.classList.contains('con-hand__slot--notnow'))) {
      return undefined;
    }
    const index = (el: El | null, of: El | null | undefined, selector: string): number =>
      el === null || of === null || of === undefined ? -1 : [...of.querySelectorAll(`:scope > ${selector}`)].indexOf(el);
    return {
      focused: slots.findIndex((el) => el.classList.contains('con-hand__slot--selected')),
      cards: slots.map((el) => {
        const row = el.closest('.con-hand__row');
        const page = el.closest('.con-hand__page');
        return {name: el.getAttribute('data-zoom-slot') ?? '', playable: el.classList.contains('con-hand__slot--playable'),
          page: index(page, page?.parentElement, '.con-hand__page'), row: index(row, page, '.con-hand__row'), col: index(el, row, '.con-hand__slot')};
      }),
    };
  };
  /** What stands on screen, in a line (the frames, the bar) — read BEFORE the door answers. */
  const standsNow = (): string => `frames ${bottle.frames().join('>') || 'none'} · bar «${bottle.bar().replace(/\s+/g, ' ').slice(0, 160)}»`;

  /**
   * THE PAGE HAS LEFT («to the menu», a rematch — a full reload in a browser): the game ends there. It is read from the
   * page's own request (`pageLeft` — #115, #257), never from the curtain: a curtain with no request behind it is a
   * stuck screen, and the presses that follow are how the arbiter files it. The way out is the FINAL SCREEN
   * (`leaveFinding`). From anywhere else it is a finding, and the game is `left`: the pilot had no page to play on.
   */
  const hasLeft = (): boolean => {
    const leave = result.leave === undefined ? pageLeft(bottle) : undefined;
    if (leave !== undefined) {
      result.end = 'finished';
      result.log.push('[LEFT]');
      bookLeave(result, leave);
    }
    return result.leave !== undefined;
  };

  while (result.presses < maxPresses && !hasLeft()) {
    const truth = server.seatTruth(viewer);
    result.generation = truth.generation;
    result.phase = truth.phase;
    if (truth.phase === 'end') {
      break;
    }
    if (options.done?.() === true) {
      result.end = 'done';
      break;
    }
    if (truth.gameAge !== lastAge) {
      lastAge = truth.gameAge;
      quietSince = bottle.clock.now();
    }
    // A PLAYER LOOKS AROUND WHILE THE OTHERS MOVE (`autopilotHands.OFF_TURN_LOOKS` — both pilots'): from the board home, one
    // opportunity in three, a screen of their own is open when the rivals' moves arrive.
    if (truth.waitingFor === undefined && truth.phase === 'action' && truth.gameAge !== lookedAt && others.some((seat) => server.seatTruth(seat).waitingFor !== undefined)) {
      lookedAt = truth.gameAge;
      if (bottle.frames().length === 0 && !sees('.con-quick') && !sees('dialog.con-zoom[open]') && lookRng() < OFF_TURN_LOOK_SHARE) {
        const look = OFF_TURN_LOOKS[looks++ % OFF_TURN_LOOKS.length];
        result.log.push(`[LOOK ${look.name}]`);
        for (const key of look.keys) {
          await press(key, 500);
        }
        await goOn(900);
      }
    }
    await othersMove();
    for (let i = 0; i < 6 && sees(SYSTEM_CARD); i++) {
      await press('Escape', 500);
    }
    // (The question's own model is read ONCE per question — a seat's whole view is the costliest thing the server builds.)
    const asked = truth.waitingFor === undefined ? undefined :
      standing !== undefined && standing.promptId === truth.promptId ? {type: standing.type, promptId: standing.promptId, menu: standing.menu, bonus: standing.turn && !standing.menu, shape: standing.shape} :
        await server.seatQuestion(viewer);
    if (asked === undefined) {
      // PILOT-RULE nobody-asks
      // NOBODY ASKS THE VIEWER: another seat's turn, the bot's timer, a scene of the page's own. The clock moves it —
      // and a press may be owed all the same (a reveal's take, a plate, a result's acknowledge): the pilot looks on.
      if (standing !== undefined) {
        bump(standing.byApi ? result.byApi : result.byUi, standing.menu ? 'or:menu' : standing.type);
        if (!standing.byApi) {
          bump(result.shapes, standing.shape);
          doorRun.answeredOnScreen();
        }
        standing = undefined;
      }
      if (bottle.clock.now() - quietSince > stuckAfterMs && others.every((seat) => server.seatTruth(seat).waitingFor === undefined)) {
        result.end = 'stuck';
        result.log.push(`[STUCK gen ${truth.generation} ${truth.phase}]`);
        break;
      }
      if (g() < 0.5) {
        await press(pilotPick(bottle, g, lastKey), 400 + Math.round(g() * 600));
      } else {
        await goOn(900);
      }
      continue;
    }
    quietSince = bottle.clock.now();
    if (options.sample !== undefined && asked.menu && sampledGeneration !== truth.generation && bottle.frames().length === 0) {
      sampledGeneration = truth.generation;
      result.soak.push({gen: truth.generation, ...options.sample()});
    }
    if (standing === undefined || standing.promptId !== asked.promptId) {
      if (standing !== undefined) {
        bump(standing.byApi ? result.byApi : result.byUi, standing.menu ? 'or:menu' : standing.type);
        if (!standing.byApi) {
          bump(result.shapes, standing.shape);
          doorRun.answeredOnScreen();
        }
      }
      // (The opening is the whole start — a corporation, the preludes, a buy, the summary: four steps' presses, never one
      // question's.)
      // (THE CARD THE GAME IS FOR IS NOT PASSED BY — the cards axis' scenarios, a family of cards whose requirement
      // the sitting or the generation closes: the menus went by at once or on a budget shorter than the way to the
      // card, and the window shut on half the hand. A menu with a target playable in the hand stands at least the way
      // to it — the wheel, the album's walk, A — and its composer's steps.)
      const owed = asked.menu && targets.size > 0 && (bottle.view()?.cardsInHand ?? []).some((c) => targets.has(c.name) && c.isDisabled !== true);
      // PILOT-RULE menu-budget
      const onMenu = asked.menu ? (g() < passAtOnce ? 0 : menuMin + Math.floor(g() * (menuMax - menuMin + 1))) : 0;
      // (THREE MENUS IN FOUR GO TO A SECTION and are played there — `autopilotHands.TURN_SECTIONS`, the browser pilot's
      // rotation; a card the game is for is played first. The way in is no part of the budget: a section is the walk and
      // a few presses inside, or its door opens on nothing.)
      const goes = asked.bonus || asked.menu && !owed && sectionRng() < TURN_SECTION_SHARE;
      const budget = asked.menu ? (owed ? Math.max(TARGET_MENU_PRESSES, onMenu) : goes && onMenu > 0 ? onMenu + SECTION_MENU_PRESSES : onMenu) :
        asked.bonus ? BONUS_TURN_PRESSES :
          asked.type === 'initialCards' ? questionBudget * 4 : questionBudget;
      standing = {promptId: asked.promptId, type: asked.type, shape: asked.shape, menu: asked.menu, turn: asked.menu || asked.bonus, presses: 0, budget, byApi: false, waited: 0, handVisits: 0, handSteps: 0, startTargetTries: 0,
        section: goes && budget > 0 ? nextSection() : [], toSection: goes && budget > 0};
    }
    // A PICK OPENS ON A CANDIDATE IT TAKES — the product's own first focus, held to the composer law on every look of a
    // colony question (`autopilotHands.refusedFirstFocus`, the browser pilot's check): a first focus on a tile the pick
    // refuses is the PRODUCT's row, filed once a question by its class, whatever the hands do next.
    const focusRow = asked.type === 'colony' && asked.promptId !== undefined && !firstFocusFiled.has(asked.promptId) ?
      refusedFirstFocus(bottle.ready().colonyFirstFocus, asked.promptId) : undefined;
    if (focusRow !== undefined && asked.promptId !== undefined) {
      firstFocusFiled.add(asked.promptId);
      result.findings.push({cls: FIRST_FOCUS_REFUSED_CLASS, text: `${focusRow} (generation ${truth.generation})`});
      result.log.push(`[FIRST-FOCUS-REFUSED ${bottle.ready().colonyFirstFocus?.tile ?? '?'}]`);
    }
    if (standing.presses >= standing.budget) {
      if (standing.menu) {
        // THE TURN ENDS: by the wheel — and through the door when the gesture did not land (counted apart).
        const stood = standsNow();
        // (The turn is over when the SERVER says so: the seat had gone on on another device in the middle of the gesture, and the door was
        //  counted for a question nobody asked any more — game 600428.)
        const gesture = await passByWheel(asked.promptId);
        const landed = gesture === false && server.seatTruth(viewer).promptId !== asked.promptId ? true : gesture;
        if (landed === 'resumed') {
          // (…back into the unfinished action: the turn's question stands again, with a fresh budget, once it is done.)
          result.log.push('[WAY-BACK]');
          standing = undefined;
          continue;
        }
        if (!landed) {
          options.onDoor?.(`pass · gen ${truth.generation}`, result.log.slice(-30));
        }
        if (landed) {
          result.passes.ui++;
          doorRun.answeredOnScreen();
          result.log.push('[PASS]');
          // (The menu went by the pilot's own pass, not by an action: it is no row of `byUi`.)
          standing = undefined;
        } else {
          // PILOT-RULE pass-door
          const playedBefore = server.seatPlayed(viewer);
          const moved = await server.otherSeatMoves(viewer);
          await bottle.clock.drain();
          result.cardsBy.door.push(...cardsTheDoorPlayed(playedBefore, server.seatPlayed(viewer), result.cardsBy));
          result.passes.api++;
          result.log.push(`[PASS-BY-DOOR ${moved?.did ?? 'nothing'}]`);
          result.doors.push(`pass · gen ${truth.generation} · ${stood} → after the gesture: ${standsNow()}`);
          if (doorStood()) {
            break;
          }
          standing = undefined;
          await bottle.advance(1_500);
        }
      } else {
        result.doors.push(`${asked.type} · gen ${truth.generation} · ${standsNow()}`);
        options.onDoor?.(`${asked.type} · gen ${truth.generation}`, result.log.slice(-30));
        if (doorStood()) {
          break;
        }
        // (A question that is not the menu is never «passed»: the answer the door gives is a move, as the screen's would be.)
        // PILOT-RULE question-door
        const playedBefore = server.seatPlayed(viewer);
        const moved = await server.seatAnswersRandomly(viewer, seatRng(), 0);
        await bottle.clock.drain();
        // (A card the door's answer brought into play is the door's on the cards axis, never the pilot's.)
        result.cardsBy.door.push(...cardsTheDoorPlayed(playedBefore, server.seatPlayed(viewer), result.cardsBy));
        standing.byApi = true;
        result.log.push(`[BY-DOOR ${asked.type}${moved === undefined ? ' nothing' : ''}]`);
        // (The page learns of it as of any answer given elsewhere: by the wake, or its poll.)
        await bottle.advance(1_500);
      }
      continue;
    }
    // A FLOW PRESENTING ITS OWN BEAT IS WAITED OUT, never spent (CI's bottle on `ea409111c3`, games 2 and 18: a sitting
    // past its commit, the bar «X Осмотреть · B Свернуть» and no A while its renewal played — the pilot's presses there
    // used the question's whole budget, and the door answered the «К драфту» that rose a moment later). A press over a
    // committed frame whose bar offers neither A nor RT is a player waiting; such waits are counted apart, bounded.
    const top = bottle.frames()[bottle.frames().length - 1] ?? '';
    const waiting = /:(committed|executing|completing|verdict)/.test(top) && !bottle.offered().some((o) => o.key === 'Enter' || o.key === 'Period');
    if (waiting && standing.waited < WAIT_PRESSES_MAX) {
      standing.waited++;
    } else {
      standing.presses++;
    }
    // HALF THE QUESTION's BUDGET SPENT AND IT STILL STANDS: a player asked something the screen in front of them does
    // not answer GOES HOME — the board, where the question's plate or its way back stands. (The passes of
    // 2026-11-24: the pilot browsed the Parliament's delegate stage for four questions in a row, and the door
    // answered each — a row of «where the door answered» that named a habit of the pilot, never a place of the
    // product. What the door answers after this walk is a question the HOME could not serve either.)
    // PILOT-RULE half-budget-home
    if (!standing.turn && standing.type !== 'initialCards' && standing.presses === Math.floor(standing.budget / 2)) {
      await walkHome(false);
    }
    // (A bonus action that found nothing to do where it went goes SOMEWHERE ELSE — a new section every quarter of its budget.)
    // PILOT-RULE bonus-rotation
    if (standing.turn && !standing.menu && standing.presses > 1 && standing.presses % Math.max(1, Math.floor(standing.budget / 4)) === 0) {
      await walkHome(false);
      standing.section = nextSection();
    }
    // THE TURN's SECTION (the browser pilot's rule): from the board home, the wheel that leads to it and the press that
    // enters it — one after the other, nothing between.
    // PILOT-RULE section-intent
    if (standing.section.length > 0) {
      if (standing.presses === 1) {
        await walkHome(false);
      }
      const key = standing.section.shift() as ScriptedKey;
      await press(key, 500);
      if (standing.section.length > 0) {
        await bottle.until(() => sees('.con-quick'), 1_500, 100);
      }
      continue;
    }
    // THE START SCENE, WALKED AS A PLAYER WALKS IT (the browser pilot's rule — the bottle's games gave the opening to
    // the door every time, `by the door: initialCards 1`): a card under the cursor not yet taken is taken, a taken one
    // passed by or the step done (RT, lit), a lone verb pressed (the summary's launch, «Skip»); never LT nor B.
    // PILOT-RULE start-forward
    if (asked.type === 'initialCards' && /^start:/.test(bottle.frames()[bottle.frames().length - 1] ?? '')) {
      // THE CARDS THE GAME IS FOR ARE BOUGHT FIRST (stage 6, the cards axis — the `missing` deal: the projects step's RT
      // is lit at zero cards, and the walk below took one card, advanced, and the dealt cards never reached the hand:
      // one card played in twenty-four generations). On the projects step, a target not yet taken is walked to and taken
      // — the walk below goes on once every target stands taken (or the purse refuses the next).
      const doc = (globalThis as unknown as {window: {document: {querySelector(q: string): {getAttribute(a: string): string | null} | null,
        querySelectorAll(q: string): Iterable<{getAttribute(a: string): string | null, classList: {contains(c: string): boolean}}>}}}).window.document;
      // (…on every step of the opening that deals a card: the corporation, the preludes, the projects.)
      const focusedSlot = doc.querySelector('.con-start .con-cards__slot--focused[data-step-slot]')?.getAttribute('data-step-slot') ?? '';
      const step = focusedSlot.split('|')[0];
      const onDealingStep = focusedSlot !== '' && (step === 'projects' || step === 'corp' || step === 'prelude');
      const slots = onDealingStep ? [...doc.querySelectorAll(`.con-start .con-cards__slot[data-step-slot^="${step}|"]`)]
        .map((el) => ({
          name: (el.getAttribute('data-step-slot') ?? '').slice(step.length + 1),
          picked: el.classList.contains('con-cards__slot--picked'),
          dim: el.classList.contains('con-cards__slot--dim'),
        })) : [];
      const focusedAt = slots.findIndex((s) => `${step}|${s.name}` === focusedSlot);
      const isTarget = (name: string): boolean => startTargets.has(name);
      if (onDealingStep && startTargets.size > 0 && standing.startTargetTries < 40) {
        // (THE PILOT's HANDS — `tests/testing/autopilotHands.ts`: to the nearest owed card BY INDEX, both ways.)
        // PILOT-RULE start-wanted
        const toTarget = startTargetPress(slots, focusedAt, isTarget);
        if (toTarget !== undefined) {
          standing.startTargetTries++;
          // (…a press of this walk is PROGRESS with a bound of its own, never the question's budget — the browser pilot's rule.)
          standing.presses--;
          await press(toTarget, pause());
          continue;
        }
      }
      // (…and a card the game is for, once taken, is never DISPLACED by a pick the step's max turns into a replace.)
      const displaces = startPickDisplacesTarget(slots, focusedAt, isTarget);
      const offered = bottle.offered();
      const label = (key: BottleKey): string => offered.find((o) => o.key === key)?.label ?? '';
      const nextLit = offered.some((o) => o.key === 'Period');
      const a = label('Enter');
      // (…a taken card with the step's RT not lit — a buy over the purse, a pick over its count: one card given back
      // now and then, as a player trims the pile; the bottle's games picked every card and stood without an RT.)
      // (…and a card just given back is passed by, never taken again at once: a step that wants EXACTLY two stands without
      // its RT at one card taken as much as at all of them.)
      const taken = /^(Unpick|Deselect|Unselect)$/.test(a);
      // (A step's row ends — a → that does not move is answered by ← or a row away.)
      const roll = g();
      const move: BottleKey = roll < 0.55 ? 'ArrowRight' : roll < 0.85 ? 'ArrowLeft' : roll < 0.93 ? 'ArrowDown' : 'ArrowUp';
      const key: BottleKey = taken ? (nextLit ? (g() < 0.6 ? 'Period' : move) : (g() < 0.2 ? 'Enter' : move)) :
        // PILOT-RULE start-no-swap
        // PILOT-RULE start-no-retake
        /^(Select|Choose|Pick)$/.test(a) ? (startTrimmed || displaces ? (nextLit && displaces ? 'Period' : move) : 'Enter') :
          nextLit ? 'Period' : a !== '' ? 'Enter' : move;
      startTrimmed = taken && key === 'Enter';
      await press(key, pause());
      continue;
    }
    // THE CARD A TURN PLAYS (stage 6, total coverage — the browser pilot's rule, now the bottle's too: the bottle's games
    // of a scenario played its hand by chance, and the flows the scenario stands on stayed unopened — the Parliament's
    // walk, rally, sanctions, the staged vote). On the action menu, with a target in the hand: home → the quick wheel's
    // centre (the hand), and in the album the cursor walks to a playable target (a page, a row, along it) and A plays
    // it — the composer and its steps are the pilot's as for any card. Twice a menu at most; a target not reached in
    // sixteen steps is let go.
    // PILOT-RULE hand-target
    if (standing.turn && targets.size > 0 && !sees('dialog.con-zoom[open]')) {
      const top = bottle.frames()[bottle.frames().length - 1] ?? '';
      const hand = album();
      if (/^hand:browse/.test(top) && hand !== undefined && hand.focused >= 0) {
        const order = [...targets];
        const playable = hand.cards.filter((c) => c.playable && targets.has(c.name)).map((c) => c.name).sort((x, y) => order.indexOf(x) - order.indexOf(y));
        if (standing.handTarget === undefined || (standing.handTarget !== '' && !playable.includes(standing.handTarget))) {
          standing.handTarget = playable[0] ?? '';
          standing.handSteps = 0;
          if (standing.handTarget !== '') {
            result.log.push(`[HAND ${standing.handTarget}]`);
          }
        }
        const at = standing.handTarget === '' ? -1 : hand.cards.findIndex((c) => c.name === standing?.handTarget);
        if (at >= 0 && ++standing.handSteps <= 16) {
          const [from, to] = [hand.cards[hand.focused], hand.cards[at]];
          await press(to.page !== from.page ? (to.page > from.page ? 'ArrowRight' : 'ArrowLeft') :
            to.row !== from.row ? (to.row > from.row ? 'ArrowDown' : 'ArrowUp') :
              to.col !== from.col ? (to.col > from.col ? 'ArrowRight' : 'ArrowLeft') : 'Enter', pause());
          continue;
        }
      } else if (standing.handVisits < 2 && bottle.frames().length === 0 && !sees('.con-quick') &&
          (bottle.view()?.cardsInHand ?? []).some((c) => targets.has(c.name) && c.isDisabled !== true)) {
        standing.handVisits++;
        standing.handTarget = undefined;
        result.log.push('[TO THE HAND]');
        await press('Period', 400);
        await bottle.until(() => sees('.con-quick'), 1_500, 100);
        await press('Enter', 1_200);
        continue;
      }
    }
    // A LAYOUT INSIDE THE COMPOSER — laid out before the commit (`autopilotHands.composerLayoutPress`, both pilots').
    // PILOT-RULE composer-layout
    const layoutRow = !sees('dialog.con-zoom[open]') && !sees('.con-quick') ? composerLayoutPress(pageLayoutRow(), standing.presses) : undefined;
    if (layoutRow !== undefined) {
      await press(layoutRow, pause());
      continue;
    }
    // A PICK OF CARDS THAT COMMITS BY RT (the browser pilot's rule — CI's bottle on `1c0976df77`, game 521: «Корпоративные
    // архивы», keep two of seven, the commit standing GREY until exactly two were taken; the thumb toggled cards on and
    // off until the door answered). Once the question has stood a third of its budget: the lit commit is pressed, an
    // untaken card under the cursor taken, a taken one walked past — a player reading the grey RT as the commit to come.
    // (…the PICK's RT only: on a screen of no frame RT is the quick wheel — «RT Действия» at the board home, where the
    // question's way is the plate's A; the colonies' scenario on the bottle pressed the wheel open over a colony bonus's
    // «A Открыть» until the door answered.)
    const offeredNow = bottle.offered();
    const aNow = offeredNow.find((o) => o.key === 'Enter')?.label ?? '';
    const rtCommits = offeredNow.some((o) => o.key === 'Period' && !/^Actions/.test(o.label));
    // THE TAG FILTER OVER A PICK (the browser pilot's rule — the fault census on `6cb160ddb6`, #583 · #602: the thumb applied a tag over the Reds' «discard 2», the
    // album showed the one card already taken, and the walk over it went round until the door answered). A player whose cards ran out reads «Hidden by the filter»
    // and puts «All» back: up to the chip row, ◄ to «All», A, and down to the cards. Only once the question has stood a third of its budget: a pick MADE under a tag
    // is a player's way too.
    if (asked.type === 'card' && !standing.turn && standing.presses >= Math.floor(standing.budget / 3) && !rtCommits &&
        !sees('dialog.con-zoom[open]') && !sees('.con-quick')) {
      const onRow = sees('[data-hand-filters-focused]');
      const filtered = sees('[data-hand-filter-active]:not([data-hand-filter="all"])');
      if (onRow || filtered) {
        // PILOT-RULE filter-reset
        await press(!onRow ? 'ArrowUp' : !filtered ? 'ArrowDown' : sees('.con-hand__filter--focused[data-hand-filter="all"]') ? 'Enter' : 'ArrowLeft', pause());
        continue;
      }
    }
    if (asked.type === 'card' && !standing.turn && standing.presses >= Math.floor(standing.budget / 3) &&
        // (A pick off the deck stands with no frame of its own: «keep 2» toggled one card a hundred times — games 600408 and 600430.)
        (bottle.frames().length > 0 || sees('.con-deckpick') || sees('.con-task .con-cards__slot')) &&
        !sees('dialog.con-zoom[open]') && !sees('.con-quick') && (rtCommits || barGreys('Period')) && aNow !== '') {
      // (…the card under the cursor READ as a player reads it — its slot taken (the hand's «✓», a slot's band) or refused —
      // never off A's label: a multi pick's A reads «Select / Deselect» whatever stands under it, and the thumb took one
      // card on and off until the door answered (the Reds' «discard 2», CI's bottle on `4d74b4f9a0`, game 538).)
      const focusTaken = sees('.con-hand__slot--selected.con-hand__slot--select-picked, .con-hand__slot--selected.con-hand__slot--select-disabled, ' +
        '.con-cards__slot--focused.con-cards__slot--picked');
      // PILOT-RULE rt-card-commit
      const key: BottleKey = rtCommits ? 'Period' :
        !focusTaken && !/^(Unpick|Deselect|Unselect)/.test(aNow) ? 'Enter' : (['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft'] as const)[standing.presses % 4];
      await press(key, pause());
      continue;
    }
    // A SPREAD OVER CARDS (CI's bottle on `4d74b4f9a0`, game 538 replayed — «Place 4 floaters on your cards», a
    // resolution's effect inside the sitting: «LB/RB Distribute −1 / +1 · A Save», A grey until the four are placed, and
    // the thumb pressed A and the bumpers at random until the door answered): what is left onto the focused card (RT
    // «Rest here» — the narrow bar drops its hint, never its key), +1 where it fits, the next card — and A once it is lit.
    // (…and EVERY layout that steps by LB / RB — a payment's lanes «LB −1 · RB +1 · X Pay», a split of resources «LB/RB
    // Distribute · X Collect» (CI's bottle on `1d740f2ea5`, two doors): the commit is whichever verb is lit — A, or X
    // when X is the layout's own answer (Pay · Collect · Save · Confirm), never X «Inspect».)
    // (…and «Apply» — the hazard thresholds of Butterfly Effect, `aresGlobalParameters`: «LB −1 · RB +1 · X Apply», the
    // bottle's game 11 of the night pass stepped the stick over it until the door applied them.)
    // (…the commit read as the browser pilot reads it — `autopilotHands.steppedLayoutPress`: X whose word is the question's
    //  own `buttonLabel` or one of the layouts' commit words, a positive list; the bottle's bar is English.)
    // PILOT-RULE stepped-commit
    const layoutKey = steppedLayoutPress(barCommands(), standing.presses, [bottle.view()?.waitingFor?.buttonLabel ?? '', ...LAYOUT_COMMIT_KEYS]);
    const commitX = layoutKey === 'KeyX';
    // (…and the lanes of a bill are read off the plate itself: a bar too narrow for the run drops hints, never keys — «LB −1 · L3 Source · X Pay»,
    //  the +1 gone, and the hands that knew the layout by both words never laid the bill out: game 313020, #530.)
    if ((/Distribute\s*−1\s*\/\s*\+1/.test(bottle.bar()) || /LB\s*−1\s*RB\s*\+1/.test(bottle.bar().replace(/\s+/g, ' ')) || sees('.con-lanes .con-lanes__dial')) &&
        !sees('dialog.con-zoom[open]') && !sees('.con-quick')) {
      // …AND A BUDGET's LANES ARE READ, as the browser's pilot reads them (CI's bottle on `cf9b63f0ed`, game 717 — #213:
      // Stormcraft's «Select how to spend 8 heat», heat 0 / 8 and a floater 1 / 1 worth 2, «covered 2 / 8»: the cycle RT ·
      // RB · ↓ walked DOWN onto the floater row and stayed there — the rows are a rail, not a carousel — until the door
      // answered four times). Short of the bill: a unit where it fits, the cursor walking to that row (↓ / ↑); over it:
      // a unit off the row whose unit is the excess, else off the smallest.
      const doc = (globalThis as unknown as {window: {document: Document}}).window.document;
      const meterEl = doc.querySelector('.con-lanes [data-prompt-meter]');
      const done = Number(meterEl?.querySelector('b')?.textContent ?? 'NaN');
      const of = Number(/(\d+)/.exec(meterEl?.querySelector('.con-prompt-outcome__meter-of')?.textContent ?? '')?.[1] ?? 'NaN');
      const rows = [...doc.querySelectorAll('.con-lanes .con-lanes__row')].map((row) => ({
        value: Number(row.querySelector('.con-lanes__value')?.textContent ?? 'NaN'),
        max: Number(/(\d+)/.exec(row.querySelector('.con-lanes__of')?.textContent ?? '')?.[1] ?? 'NaN'),
        pays: Number(/(\d+)/.exec(row.querySelector('.con-lanes__pays')?.textContent ?? '')?.[1] ?? 'NaN'),
        focused: row.classList.contains('con-lanes__row--focused'),
      })).filter((row) => !Number.isNaN(row.value) && !Number.isNaN(row.max));
      const at = rows.findIndex((r) => r.focused);
      if (!commitX && !offeredNow.some((o) => o.key === 'Enter') && !Number.isNaN(done) && !Number.isNaN(of) && done !== of && at >= 0) {
        const unitOf = (r: {value: number, pays: number}): number | undefined => (r.value > 0 && !Number.isNaN(r.pays) ? r.pays / r.value : undefined);
        const over = done - of;
        let target = -1;
        if (over > 0) {
          const held = rows.map((r, i) => ({i, u: unitOf(r)})).filter((x): x is {i: number, u: number} => x.u !== undefined);
          target = (held.find((x) => x.u === over) ?? [...held].sort((a, b) => a.u - b.u)[0])?.i ?? -1;
        } else {
          const room = rows.map((r, i) => ({i, r, u: unitOf(r)})).filter((x) => x.r.value < x.r.max);
          target = (room.find((x) => x.u !== undefined && x.u <= -over) ?? room.find((x) => x.u === undefined) ?? room[0])?.i ?? -1;
        }
        if (target >= 0) {
          // PILOT-RULE bill-meter
          await press(target === at ? (over > 0 ? 'KeyQ' : 'KeyE') : target > at ? 'ArrowDown' : 'ArrowUp', pause());
          continue;
        }
      }
      const key: BottleKey = offeredNow.some((o) => o.key === 'Enter') ? 'Enter' :
        // PILOT-RULE card-spread
        layoutKey ?? (['Period', 'KeyE', 'ArrowDown', 'Period', 'KeyE', 'ArrowUp'] as const)[standing.presses % 6];
      await press(key, pause());
      continue;
    }
    // THE LAYOUT OF A LOSS (the browser pilot's rule — CI's bottle on `4d74b4f9a0`: the door on «Board · A −1 · X Accept
    // the loss · B Minimize»): a unit off the focused row, another, the next row, and «Accept the loss».
    if (asked.type === 'productionToLose' && sees('.con-prodloss') && !sees('dialog.con-zoom[open]') && !sees('.con-quick')) {
      // PILOT-RULE loss-cycle
      await press((['Enter', 'Enter', 'ArrowDown', 'KeyX'] as const)[standing.presses % 4], pause());
      continue;
    }
    // THE DISTRIBUTION OF RESOURCES (the browser pilot's rule — the bottle's Philares, games 7 and 13: «Gain 1 standard
    // resource», A placed the unit and took it back until the door answered): a unit onto the focused row (RB where the
    // layout steps by LB / RB, A where A adds), the next row, another — and X, the take.
    if (asked.type === 'resources' && bottle.frames().length === 0 && !sees('dialog.con-zoom[open]') && !sees('.con-quick') &&
        bottle.bar().replace(/\s+/g, ' ').trim().startsWith('Distribute resources')) {
      const add: BottleKey = offeredNow.some((o) => o.key === 'KeyE') ? 'KeyE' : 'Enter';
      // PILOT-RULE resource-split
      await press(([add, 'ArrowDown', add, 'KeyX'] as const)[standing.presses % 4], pause());
      continue;
    }
    // A CELL PICK WHOSE «A» IS GREY UNDER THE ALL-CELLS LOOK (the browser pilot's rule — CI's autopilot on `6ba4e117ff`,
    // game 540: the pilot's own R3 widened the board, the cursor stood on a cell the tile cannot take, the arrows walked
    // the board until the door answered): R3 «Available only» narrows it back, and the cursor lands on the nearest.
    if (asked.type === 'space' && bottle.frames().length === 0 && !sees('dialog.con-zoom[open]') && !sees('.con-quick') &&
        barGreys('Enter') && offeredNow.some((o) => o.key === 'KeyV' && o.label === 'Available only')) {
      result.log.push('[LEGAL-CELLS]');
      // PILOT-RULE legal-cells
      await press('KeyV', pause());
      continue;
    }
    // A PICK's CURSOR ON A TILE THE PICK REFUSES — a cursor the pilot moved there (`autopilotHands.refusedPickPress` — box
    // game 5114, the browser pilot's hand): the stage's lit B, then the nearest tile the pick takes, by index.
    const grid = asked.type === 'colony' && !sees('dialog.con-zoom[open]') && !sees('.con-quick') ? pageColonyGrid() : undefined;
    // PILOT-RULE refused-tile
    const toTaken = grid !== undefined && grid.focused >= 0 ? refusedPickPress(grid.slots, grid.focused, grid.parked, barCommands()) : undefined;
    if (toTaken !== undefined) {
      await press(toTaken, pause());
      continue;
    }
    // (A turn that went to a SECTION is played there: the thumb carries the flow on — the browser pilot's rule. Wandering, it
    // opened a colony and walked out of it again: two visits of the trading grid in seventeen generations, no trade.)
    await press(pilotPick(bottle, g, lastKey, standing.turn ? standing.toSection : standing.presses >= Math.floor(standing.budget / 2)), pause());
  }

  // (Asked again here: the press that reached the cap may have been the one.)
  if (!hasLeft() && result.phase === 'end') {
    // THE FINALE: the ceremony's screens are the page's own — pressed through like everything else, until its page leaves.
    for (let i = 0; i < finalePresses && result.presses < maxPresses + finalePresses && !hasLeft(); i++) {
      await press(pilotPick(bottle, g, lastKey), 700 + Math.round(g() * 1_300));
    }
    if (!hasLeft()) { // (…and so may its last press.)
      result.end = 'finished';
    }
  }
  const last = server.seatTruth(viewer);
  result.generation = last.generation;
  result.phase = last.phase;
  result.tookMs = bottle.clock.now() - startedAt;
  for (const [type, n] of Object.entries(bottle.wire.sent)) {
    const mine = n - (sentBefore[type] ?? 0);
    if (mine > 0) {
      result.sent[type] = mine;
    }
  }
  return result;
}
