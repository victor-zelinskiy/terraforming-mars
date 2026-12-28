/**
 * THE PILOT's HANDS — rules of a LAYOUT the two pilots share (the real browser's `tests/e2e/console-autopilot.spec.ts`,
 * the bottle's `tests/client/bottle/autopilot.ts`).
 *
 * FREEZE ZERO, stage M — «A DOOR IS FILED ONLY WHEN THE PILOT's HANDS ARE SPENT» (the box's count on 74910b95e2,
 * `tm-fz-p-audit/reports/B8-door-answers.md`): of the six places the door answered in a hundred games, four were
 * screens a player answers at once and the pilot had no hands for. A door the pilot answers for want of a hand is a
 * row the report reads as the PRODUCT's — the instrument lying. Each hand is a rule of the layout, never of a case.
 *
 * Pure — no import: both worlds bundle it.
 */

/** A card of a start step's row, as the page shows it (`.con-cards__slot[data-step-slot]`). */
export type PilotStepSlot = {name: string, picked: boolean, dim: boolean};

/**
 * THE TARGET WALK OF A START STEP, BY INDEX, IN BOTH DIRECTIONS (box games 3030 · 3036: the walk knew only →, the
 * corporation the game is for stood to the LEFT, and twenty presses at the row's end moved nothing before the door
 * answered). The press that brings the cursor to the NEAREST card the game is for that is not taken yet — and A on it.
 * `undefined`: nothing of the step is owed.
 */
// PILOT-RULE start-wanted
export function startTargetPress(slots: ReadonlyArray<PilotStepSlot>, focused: number, isTarget: (name: string) => boolean): 'Enter' | 'ArrowLeft' | 'ArrowRight' | undefined {
  const owed = slots.map((slot, i) => ({slot, i})).filter((x) => isTarget(x.slot.name) && !x.slot.picked);
  if (owed.length === 0) {
    return undefined;
  }
  if (owed.some((x) => x.i === focused)) {
    return 'Enter';
  }
  const nearest = owed.reduce((a, b) => (Math.abs(b.i - focused) < Math.abs(a.i - focused) ? b : a));
  return nearest.i < focused ? 'ArrowLeft' : 'ArrowRight';
}

/**
 * A PICK THAT WOULD DISPLACE A CARD THE GAME IS FOR (box game 3030: the corporation step takes ONE card, and A on the
 * other corporation REPLACED the dealt one — the target walk began again, and the two rules undid each other until the
 * door). A step at its max dims its unpicked cards (`con-cards__slot--dim`), and A on a dimmed card replaces a pick:
 * while a card the game is for stands taken there, the pilot never presses it.
 */
// PILOT-RULE start-no-swap
export function startPickDisplacesTarget(slots: ReadonlyArray<PilotStepSlot>, focused: number, isTarget: (name: string) => boolean): boolean {
  const here = slots[focused];
  return here !== undefined && !here.picked && here.dim && slots.some((slot) => slot.picked && isTarget(slot.name));
}

/**
 * A BOARD MODE IS LEFT BY ITS OWN EXIT (box game 3094: a random R3 at home entered the scale inspection; the walk home
 * pressed B eight times — in the mode, with a question set aside, B brings the question back and the next B folds it
 * again — and the wait at home nudged the stick round the scale's ring until the door answered; R3 «Выйти» was a look
 * key, never pressed). With no frame standing, a bar that offers a stick's «Exit» is a MODE of the board: that key is
 * the way home. The offers as `{key, label}` — the bottle's own; the browser's are read off its bar's text.
 */
// PILOT-RULE mode-exit
export function boardModeExitKey(frames: ReadonlyArray<string>, offers: ReadonlyArray<{key: string, label: string}>): 'KeyV' | 'KeyC' | undefined {
  if (frames.length > 0) {
    return undefined;
  }
  const exit = offers.find((o) => (o.key === 'KeyV' || o.key === 'KeyC') && /^(Exit|Выйти)$/.test(o.label.trim()));
  return exit === undefined ? undefined : exit.key as 'KeyV' | 'KeyC';
}

/** The stick exits a browser bar's TEXT offers (its glyph and its word run together: «…R3Выйти»). */
export function stickExitsOfBar(bar: string): Array<{key: string, label: string}> {
  const out: Array<{key: string, label: string}> = [];
  for (const [glyph, key] of [['R3', 'KeyV'], ['L3', 'KeyC']] as const) {
    const m = new RegExp(`${glyph}(Выйти|Exit)`).exec(bar);
    if (m !== null) {
      out.push({key, label: m[1]});
    }
  }
  return out;
}

/**
 * A COMMAND OF THE BAR as the pilot reads it (`.con-cmdbar__cmd`): the key of each glyph it shows, its word, and
 * whether it is LIT (`--disabled` is grey — the screen's own word for a press still to come). A command of two glyphs
 * (LB / RB «Раздача −1 / +1») is one row per glyph. Both pilots read their bar into these rows. The d-pad's glyphs are
 * rows too (`PILOT_DPAD_KEYS`): «✚» walks every way, «◄►» the row, «▲ ▼ ◄ ►» one way each.
 */
export type PilotCommand = {key: string, label: string, lit: boolean};

/** The d-pad's glyphs (the Xbox set's labels — `glyphSets.ts`) → the row's key: `Dpad` every way, `DpadH` the row, else the arrow. */
export const PILOT_DPAD_KEYS: Readonly<Record<string, string>> = {
  '✚': 'Dpad', '◄►': 'DpadH', '▲': 'ArrowUp', '▼': 'ArrowDown', '◄': 'ArrowLeft', '►': 'ArrowRight',
};

/** The bar offers this arrow LIT — on its own glyph, on the row's «◄►», or on the cross «✚». */
function arrowLit(commands: ReadonlyArray<PilotCommand>, arrow: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'): boolean {
  return commands.some((c) => c.lit && (c.key === arrow || c.key === 'Dpad' || (c.key === 'DpadH' && (arrow === 'ArrowLeft' || arrow === 'ArrowRight'))));
}

/** The bar offers this key LIT. */
function lit(commands: ReadonlyArray<PilotCommand>, key: string): boolean {
  return commands.some((c) => c.key === key && c.lit);
}

/**
 * THE COMMIT WORDS OF A STEPPED LAYOUT, besides the question's own `buttonLabel`: the verbs a layout's surface prints
 * on X whatever the question calls its button (the Venus bonus «Collect», the hazards' «Apply», a heat spend «Pay», a
 * loss «Confirm») — the bottle's positive list, as English keys; the browser pilot reads them translated, as its bar
 * prints them. Positive by construction: a word that is not on it is never a commit.
 */
export const LAYOUT_COMMIT_KEYS: ReadonlyArray<string> = ['Pay', 'Collect', 'Save', 'Confirm', 'Take', 'Accept', 'Apply'];

/** The key bridge's key of each button of the pad, by what the button DOES (`CONSOLE_KEY_BUTTON`). */
const CONTROL_KEYS = {
  confirm: 'Enter', back: 'Escape', secondary: 'KeyX', inspect: 'KeyY', bumperL: 'KeyQ', bumperR: 'KeyE', triggerL: 'Comma', triggerR: 'Period',
  stickL: 'KeyC', stickR: 'KeyV', view: 'KeyR',
} as const;
type ControlKey = typeof CONTROL_KEYS[keyof typeof CONTROL_KEYS];
/** The second glyph of a command («LB RB −1 / +1»; «L3 B» — either closes the board's inspection). */
const SECOND: Readonly<Record<string, keyof typeof CONTROL_KEYS>> = {bumperL: 'bumperR', triggerL: 'triggerR', stickL: 'back'};

/**
 * THE KEY OF A COMMAND ON THE BAR is the key of what it DOES (`data-cmd`), never of the letter it is printed with. The letters are the player's: a pilot
 * that swapped A and B in the middle of its game read «B Select» as the way back and toggled one card until the door answered (the bottle's
 * game 600408), and one whose bar turned to «✕ Select · ◯ Close · R2 Actions» with a DualSense read an empty bar, and could not pass
 * (600409). `nth` — which glyph of the command: a pair prints two. `undefined` — no button of the pad (the d-pad, the stick).
 */
export function commandKey(control: string | null, nth = 0): ControlKey | undefined {
  const own = nth === 0 ? control : SECOND[control ?? ''];
  return CONTROL_KEYS[own as keyof typeof CONTROL_KEYS];
}

/**
 * THE COMMIT OF A STEPPED LAYOUT IS THE QUESTION's OWN VERB (CI's Autopilot run 46215305296, game 153040 — «Spend 5 M€
 * for one energy production…», Neptunian Power Consultants' payment: the bar «Оплата ✚ LB −1 · RB +1 · RT МАКС. · X
 * Оплатить · B Свернуть», no coverage meter, no frame — the pilot took the bare task host for the board home, read X as a
 * look and nudged the stick until the door paid, twice in one game). A layout that STEPS an amount offers its own −1 /
 * +1 on the bumpers; its commit is X when X's word is a COMMIT WORD — `commitWords`: the server's `buttonLabel` of the
 * question (`Pay` → «Оплатить»), then `LAYOUT_COMMIT_KEYS`, as the bar prints them (a word, or a word and more:
 * «Подтвердить выполнение»). Lit → X. Grey → an amount the bar OFFERS lit first: RT (the most a lane may take —
 * «МАКС.»), else RB; then the next lane (↓) where the bar walks lanes (a lit «✚» / «▼»), in turn by `n`. `undefined`:
 * no stepped layout with a commit on X stands, or nothing lit to press before it — the other rules read the screen.
 */
// PILOT-RULE stepped-commit
export function steppedLayoutPress(commands: ReadonlyArray<PilotCommand>, n: number, commitWords: ReadonlyArray<string>): 'KeyX' | 'Period' | 'KeyE' | 'ArrowDown' | undefined {
  // (Either of the two: a bar too narrow for the run drops a hint, never the key — the bill was covered, «Pay» was lit, and nobody pressed it: #530.)
  const steps = commands.some((c) => (c.key === 'KeyQ' && /−1/.test(c.label)) || (c.key === 'KeyE' && /\+1/.test(c.label)));
  const x = commands.find((c) => c.key === 'KeyX');
  const word = x?.label.trim() ?? '';
  const commits = word !== '' && commitWords.some((w) => w.trim() !== '' && (word === w.trim() || word.startsWith(`${w.trim()} `)));
  if (!steps || x === undefined || !commits) {
    return undefined;
  }
  if (x.lit) {
    return 'KeyX';
  }
  const pour = lit(commands, 'Period') ? 'Period' : lit(commands, 'KeyE') ? 'KeyE' : undefined;
  const lane = arrowLit(commands, 'ArrowDown') ? 'ArrowDown' : undefined;
  return n % 2 === 0 ? pour ?? lane : lane ?? pour;
}

/** The first unfinished LAYOUT row of a composer (`[data-composer-lanes]`): the cursor on it, the cursor below it, and the units still to place. */
export type PilotLayoutRow = {focused: boolean, below: boolean, left: number};

/**
 * A LAYOUT INSIDE A COMPOSER IS LAID OUT BEFORE THE COMMIT (the bottle's game 9101 of `scenario-career`, 2026-12-12 —
 * Minority Representation under Arwind Inc. with a second holder: two fighters to lay out over two cards). The sheet's A
 * leads to the row while units are left and from the row to the commit, so a thumb that only presses A goes between the
 * two for the whole question — forty presses, and the card the game is for was never played. A player reads «Осталось: 2»:
 * the cursor to the row, RB a unit, → the next lane. `undefined` — nothing of the sheet is left to lay out.
 */
// PILOT-RULE composer-layout
export function composerLayoutPress(row: PilotLayoutRow | undefined, n: number): 'ArrowUp' | 'ArrowDown' | 'ArrowRight' | 'KeyE' | undefined {
  if (row === undefined || row.left <= 0) {
    return undefined;
  }
  return !row.focused ? (row.below ? 'ArrowUp' : 'ArrowDown') : n % 2 === 0 ? 'KeyE' : 'ArrowRight';
}

/**
 * WHERE A TURN GOES (both pilots'): the wheel that leads to a section and the press that enters it — RT's five and LT's
 * three that start something. In rotation by the game and the turn, so one game visits them all.
 *
 * The browser's pilot had it since its second version; the bottle's played its hand and passed — a seventeen-generation
 * game of fifteen passes that never traded, bought a project or opened the Parliament by its own turn. Twenty-four
 * browser games of 2026-12-12 named eighteen lies of the rail, the same twenty-four tables in the bottle none of them.
 */
export const TURN_SECTIONS: ReadonlyArray<{name: string, keys: ReadonlyArray<'Period' | 'Comma' | 'Enter' | 'ArrowUp' | 'ArrowRight' | 'ArrowDown' | 'ArrowLeft'>}> = [
  {name: 'hand', keys: ['Period', 'Enter']},
  {name: 'card-actions', keys: ['Period', 'ArrowUp']},
  {name: 'trading', keys: ['Period', 'ArrowRight']},
  {name: 'standard-projects', keys: ['Comma', 'Enter']},
  {name: 'parliament', keys: ['Period', 'ArrowDown']},
  {name: 'hand', keys: ['Period', 'Enter']},
  {name: 'hydro', keys: ['Period', 'ArrowLeft']},
  {name: 'convert-plants', keys: ['Comma', 'ArrowLeft']},
  {name: 'card-actions', keys: ['Period', 'ArrowUp']},
  {name: 'convert-heat', keys: ['Comma', 'ArrowRight']},
];
/** Three menus in four go to a section and are played there; the fourth is the thumb's. */
export const TURN_SECTION_SHARE = 0.75;

/**
 * WHERE A PLAYER LOOKS WHILE THE OTHERS MOVE. A person at a shared table opens a screen of their own between two turns and
 * reads it while another seat plays; the pilots went straight from their last press to the rivals' moves, so a foreign
 * move met a look only by chance — and the states that live there (a look at the colonies lent to a rival's trade, then
 * handed back) were walked by no pass of a whole window (2026-12-12). The road to each, by the board home's own wheel or
 * key, in turn by `n`; one opportunity in three is taken, so most foreign moves still land on the board.
 *
 * `stands` — what is on screen at the road's end. A road that leads nowhere is walked every night and proves nothing, so
 * the bottle walks each of them to its end and back (`replayLooksReachTheirPlace`).
 */
export const OFF_TURN_LOOKS: ReadonlyArray<{
  name: string, stands: string, keys: ReadonlyArray<'Period' | 'Enter' | 'ArrowUp' | 'ArrowRight' | 'ArrowDown' | 'ArrowLeft' | 'KeyY' | 'KeyR' | 'KeyM'>,
}> = [
  {name: 'colonies', stands: '.con-colonies', keys: ['Period', 'ArrowRight']},
  {name: 'hand', stands: '.con-hand', keys: ['Period', 'Enter']},
  {name: 'parliament', stands: '.con-parl', keys: ['Period', 'ArrowDown']},
  {name: 'colonies', stands: '.con-colonies', keys: ['Period', 'ArrowRight']},
  {name: 'card-actions', stands: '.con-cardactions', keys: ['Period', 'ArrowUp']},
  {name: 'journal', stands: '.con-journal', keys: ['KeyR']},
  {name: 'hydro', stands: '.con-hydro', keys: ['Period', 'ArrowLeft']},
  {name: 'info', stands: '.con-info', keys: ['KeyY']},
  // «Сообщить о проблеме» to its comment: Menu, the third plate, the first category, ↑ off «Отправить», A — the on-screen
  // keyboard, which no test of any suite had opened. Never sent: the pilot leaves the system's card by B alone
  // (`SYSTEM_CARD`), before its thumb is free again — «В главное меню» stands on the same list.
  {name: 'report', stands: '.cm-vk-overlay', keys: ['KeyM', 'ArrowDown', 'ArrowDown', 'Enter', 'Enter', 'ArrowUp', 'Enter']},
];
/** The system menu's card and everything it opens. */
export const SYSTEM_CARD = '.con-sys';
export const OFF_TURN_LOOK_SHARE = 1 / 3;

/** A slot of the basic wheel that ends a turn (`.con-quick [data-quick-id="pass" | "skipTurn"]`): lit, grey, or not in sight. */
export type PilotWheelSlot = 'lit' | 'grey' | 'none';

/**
 * THE TURN's END ON THE WHEEL: the pass (↓, then its confirm) when it is lit; «Пропустить ход» (↑, at once) when the
 * pass is grey and it is lit — a pass is a turn's FIRST action only. `undefined` — neither is open: something of the
 * player's own stands unfinished (`unfinishedPress`), and a ↓ there is a press the wheel refuses.
 */
// PILOT-RULE turn-end-wheel
export function turnEndKey(pass: PilotWheelSlot, skip: PilotWheelSlot): 'ArrowDown' | 'ArrowUp' | undefined {
  return pass === 'lit' ? 'ArrowDown' : pass === 'grey' && skip === 'lit' ? 'ArrowUp' : undefined;
}

/** A STAGED act's own way back — a tile placement (or a colony's construction) taken up before the server asked. */
const CANCEL_WORDS = /^(Cancel placement|Cancel construction|Отменить размещение|Отменить строительство)$/;

/**
 * WHAT STANDS UNFINISHED IS ENDED BY THE BAR's OWN VERB BEFORE THE TURN ENDS (box game 5016, the night's count on
 * `5b54aae876` — «passes 16 by the wheel / 1 by the door»: the pilot had walked the basic wheel's ◀ into a plant
 * conversion, a greenery STAGED on the board — «Размещение тайла · A Выбрать клетку · B Отменить размещение» — opened
 * the wheel over it, and its pass gesture pressed ↓ / A three times on a pass the wheel held grey, «сначала завершите
 * текущее действие»). The wheel is closed by its lit B; a staged act is CANCELLED by its own lit B («Отменить
 * размещение» — the player who passes gives the tile back); a decision the player set aside is taken up by the home's
 * lit A — `atHome` only (no frame, no look, no wheel: the plain board home offers no A, so a lit A there is the way into
 * what is owed, whatever its word — «Вернуться к решению», «Продолжить стартовый выбор»; CI's bottle game 558, the
 * opening minimized with a rally owed to it — `resume`: the turn's question stands again, the pass waits for it).
 * Every press is a verb the bar offers lit. `undefined` — nothing the bar names is unfinished.
 */
// PILOT-RULE unfinished-first
export function unfinishedPress(wheelOpen: boolean, commands: ReadonlyArray<PilotCommand>, atHome: boolean): {key: 'Escape' | 'Enter', does: 'close-wheel' | 'cancel' | 'resume'} | undefined {
  if (wheelOpen) {
    return lit(commands, 'Escape') ? {key: 'Escape', does: 'close-wheel'} : undefined;
  }
  if (commands.some((c) => c.key === 'Escape' && c.lit && CANCEL_WORDS.test(c.label.trim()))) {
    return {key: 'Escape', does: 'cancel'};
  }
  if (atHome && lit(commands, 'Enter')) {
    return {key: 'Enter', does: 'resume'};
  }
  return undefined;
}

/** A candidate of a pick's grid as the page shows it (a colony tile — `.con-colonies__slot`): its name, and whether the pick REFUSES it. */
export type PilotPickSlot = {name: string, refused: boolean};

/**
 * THE PICK's CURSOR ON A REFUSED CANDIDATE — A CURSOR THE PILOT MOVED THERE (box game 5114, the night's third count on
 * `a960a5d0c3` — Unity Campaign's colony in the start: the build's grid [Miranda ✕ · Pluto Redux · Vesta] opened on Pluto
 * Redux, the walk's own ◀ landed as the grid did and put the cursor on Miranda, «A Построить» grey, and twenty-one
 * presses on that one tile went by before the door built — the bottle's replay of the walk, `classReplays.bottle.ts`):
 * a player whose A is grey on the candidate under the cursor goes back to the pick (the stage's lit B — that
 * candidate's stage is one level down) and walks to the NEAREST candidate the pick takes, by index, both ways. The grid
 * is the reading of the arrows (the bar does not name a d-pad over a colony grid: its ring and its tiles do). Where
 * the cursor stood when the grid LANDED is the product's, never this hand's (`refusedFirstFocus`). `undefined` — the
 * focused candidate is taken, the pick takes none, or the stage offers no B.
 */
// PILOT-RULE refused-tile
export function refusedPickPress(slots: ReadonlyArray<PilotPickSlot>, focused: number, stageOpen: boolean, commands: ReadonlyArray<PilotCommand>): 'Escape' | 'ArrowLeft' | 'ArrowRight' | undefined {
  const here = slots[focused];
  if (here === undefined || !here.refused) {
    return undefined;
  }
  const taken = slots.map((slot, i) => ({slot, i})).filter((x) => !x.slot.refused);
  if (taken.length === 0) {
    return undefined;
  }
  if (stageOpen) {
    return lit(commands, 'Escape') ? 'Escape' : undefined;
  }
  const nearest = taken.reduce((a, b) => (Math.abs(b.i - focused) < Math.abs(a.i - focused) ? b : a));
  return nearest.i < focused ? 'ArrowLeft' : 'ArrowRight';
}

/** The colony pick's FIRST FOCUS as the product publishes it (`__conReady().colonyFirstFocus` — `src/client/console/colonyFirstFocus.ts`). */
export type PilotFirstFocus = {promptId: number, tile: string, taken: boolean, takes: number};

/** The cause class of the product row the pilots file for a first focus on a refused tile (the report counts it as a defect). */
export const FIRST_FOCUS_REFUSED_CLASS = 'autopilot/first-focus-refused/colony';

/**
 * A PICK OPENS ON A CANDIDATE IT TAKES — the composer law (CLAUDE.md invariant 3 · T14, `docs/claude/console/
 * composer-preselect.md`), held over the product by both pilots. The product publishes where the cursor stood when the
 * colony grid LANDED — before any press could move it; when that tile is one THIS question's pick refuses while it
 * takes another, the first A on the screen is a dead press, and that is the PRODUCT's row (`FIRST_FOCUS_REFUSED_CLASS`,
 * a defect), whatever the hand does next (`refusedPickPress` walks off it all the same — the row is filed first). Its
 * text, or `undefined` — the first focus is legal, belongs to another question, or the pick takes nothing.
 */
export function refusedFirstFocus(focus: PilotFirstFocus | undefined, promptId: number | undefined): string | undefined {
  if (focus === undefined || promptId === undefined || focus.promptId !== promptId || focus.taken || focus.takes === 0) {
    return undefined;
  }
  return `the colony pick #${promptId} opened on ${focus.tile === '' ? 'no tile' : `«${focus.tile}»`}, which it refuses, while it takes ` +
    `${focus.takes} tile(s) — the first A on the screen is a dead press`;
}

/**
 * HOW LONG A RIVAL THINKS over one question. The pilot's game 314035 found its defect because one rival happened to move while the viewer's trade was closing;
 * a person moves then every other turn. A third at once (a card already decided on), most within five seconds — the length of our endings, our flights and our
 * reading pauses — and some long after everything has come to rest.
 */
export function rivalThinkMs(roll: number, spread: number): number {
  return Math.round(roll < 0.3 ? 0 : roll < 0.85 ? 200 + spread * 4_800 : 5_000 + spread * 5_000);
}
