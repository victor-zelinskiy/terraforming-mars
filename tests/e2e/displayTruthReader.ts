/**
 * THE PAGE HALF OF THE DISPLAY-TRUTH AUDIT (`displayTruth.ts` arms it and judges what it read) — every INSTRUMENT of the
 * console against the last view the SERVER gave this page. It imports nothing of the runner: the client suite plays it
 * on a scripted document (`tests/client/displayTruthReader.spec.ts`).
 */

/** One instrument that stood telling something else than the applied view — said when it has stood long enough. */
export type TruthLie = {
  /**
   * `rail/plants` · `rail/plants-production` · `rail/tr` · `tags/plant` · `strip/temperature` · `dock/hand` … — a figure
   * that stands (`held/plants`: while the rail holds a reward back, `data-rail-held` — a wave that never ends); `chip-now/<pool>` — a forecast chip whose «now» is not the applied value; `promise/<pool>` — a forecast
   * whose «then» is not what the answer brought.
   */
  instrument: string,
  shown: string,
  applied: string,
  /** How long the two had stood apart, with no newer view, when it was said (ms). */
  heldMs: number,
  /** …of them, how long somebody ELSE's scene was playing: a row kept back waits its turn behind it. Its own coins in the air are its own time. */
  busyMs?: number,
  /** Something moved on the screen at that moment (the motion witness's movers). */
  moving: boolean,
  /** Where: `<viewport> | <surfaces> | <scene> | <crumb>` — the screen census's own key, short. */
  where: string,
  /** What the press sent, for a promise the answer did not keep: the names in it — a card, a colony, a cell. */
  pressed?: string,
  /** …and WHOSE chips said it: the surfaces they stand on — a lie of another screen is not looked for on this one. */
  by?: string,
  /** The animation holds standing at that moment, by their labels (`__conReady().holds`) — WHO kept the figure back. */
  holds?: Array<string>,
  /** …and what the page says of its own stories then: the scenes that are on, the rail's debts, the last flights with their age. */
  story?: string,
  profile?: string,
};
export type TruthConfig = {
  /** The instruments are read once in this long (ms) — a look is some sixty short reads. */
  everyMs: number,
  /** A difference is a LIE once it has stood this long with no newer view (ms): a flight's hold is a beat, never a state. */
  standMs: number,
  /** Lies said per document at most. */
  max: number,
};

type PlayerRead = Record<string, unknown> & {
  color?: string, tags?: Record<string, number>, victoryPointsBreakdown?: {total?: number}, cardsInHandNbr?: number,
  selfReplicatingRobotsCards?: Array<unknown>,
};
type RaceRead = {name: string, scores?: Array<{color?: string, score?: number}>};
type ViewRead = {
  thisPlayer?: PlayerRead, players?: Array<PlayerRead>, cardsInHand?: Array<unknown>,
  /** A staged cell waiting behind a question of the same play: the next answer lays it, with everything it pays. */
  stagedPlacementPending?: unknown,
  waitingFor?: {type?: string, bonusActionPrompt?: {gains?: ReadonlyArray<{resource: string}>}},
  /** How many answers of this seat the server has taken (`PlayerViewModel.answersTaken`; a batch is one). */
  answersTaken?: number,
  game?: Record<string, unknown> & {milestones?: Array<RaceRead>, awards?: Array<RaceRead>, automa?: {lastTurn?: {id?: number}},
    /** What cards paid for a step of a scale, with the seat that raised it (`GameModel.scaleStepRewards`). */
    scaleStepRewards?: ReadonlyArray<{seq: number, owner: string, by?: string, gain: {kind: string, resource: string, amount: number}}>,
    /** What a tile laid beside another seat's tile paid its owner (`GameModel.aresAdjacencyGrants`). */
    aresAdjacencyGrants?: ReadonlyArray<{seq: number, placerColor: string, ownerPayouts: ReadonlyArray<{ownerColor: string, megacredits: number}>}>},
};

/** A forecast as the page printed it (`poolPromise.ts`): its two figures, or the bare delta alone. `fall`: it stands after the card's
 *  own «THEN» — it starts at the PEAK of a raise whose steps a sheet may tell in words (a tile to place, a bonus ocean). `bill`: a row of the
 *  PAYMENT, whatever window it stands in — it says what the bill takes, never what is bought. `leaving`: its screen is on the way out (or waits for
 *  its last tokens to be) — what it says is of the press before. */
type ChipRead = {pool: string, now?: number, step: number, end?: number, fall?: true, receipt?: true, bill?: true, leaving?: true, by?: string};
/** A promise the answer did not keep: the chips stood on the screen the press left from. */
type BrokenPromise = {pool: string, said: string, brought: string, where: string, pressed?: string, end?: true, by?: string};
type TruthWindow = {
  __tmTruthView?: {view: ViewRead, at: number, n: number},
  __tmTruthPlanted?: boolean,
  /** A pool of the viewer's, as the view holds it (`stock/plants` · `production/plants` · `tr` · `global/oxygen`). */
  __tmTruthPool?: (view: ViewRead, pool: string) => number | undefined,
  __tmTruthChips?: (of?: string) => Array<ChipRead>,
  /** A forecast line folded some of its chips into «+N», or says only the table's answer beside a card that prints its own
   *  gains on its face (`data-chips-partial`, the start's queue) — what stands on the screen is not the whole promise. */
  __tmTruthPartial?: () => boolean,
  /** THE SHEET'S PROMISE, kept over the walk to the board: a staged play is ONE press (the card, its price, its cell), and it
   *  leaves from the board, where only the cell's own chips stand. `n` — the view the sheet was read on; `carried` — its card
   *  has stood on the board's plate since (the plate leaves with the press, a beat before the request does); `project` — a
   *  STANDARD PROJECT's row, whose press only asks for the cell: the view after it holds the same stock, and the cell pays. */
  __tmTruthSheet?: {chips: ReadonlyArray<ChipRead>, partial: boolean, n: number, carried?: boolean, project?: boolean},
  /** The last look at the lines of the cell under a standing placement, and the view they stood on. */
  __tmTruthCell?: {chips: ReadonlyArray<ChipRead>, n: number},
  /** What a press promised and its answer brought only a part of, by pool: the server asks for a cell of the same play, and the rest comes with it. */
  __tmTruthOwed?: Record<string, {was: number, chips: ReadonlyArray<ChipRead>, byOthers: number}>,
  /** A play stands on its LAST reversible step — its cell on the board, its colony, its resolution — and the press there sends the
   *  whole of it: the sheet's own lines are half of the promise. */
  __tmTruthStaged?: () => boolean,
  /** The play sheet a press has left from, while it still stands: its chips are the last press's, not the next one's. */
  __tmTruthSpent?: Element,
  __tmTruthWhere?: () => string,
  __tmTruthBroken?: Array<BrokenPromise>,
  /** The instruments that were READ with both words in hand (the figure and the server's), and how often — an instrument
   *  missing here is one the witness is blind to, which no list of lies can say. */
  __tmTruthRead?: Record<string, number>,
};

/**
 * THE TRUTH IS WHAT THE SERVER SAID LAST: planted before the page's first script, it keeps the newest whole view any of
 * the page's own requests brought back (`api/player`, `player/input`, `player/input-batch`) — read off a CLONE of the
 * answer, so the product's own read of it is untouched. Self-contained (it is serialized).
 *
 * AND WHAT THE PRESS PROMISED: the forecast chips standing on the screen the moment an answer leaves are held to what
 * the answer brings. A pool that moved by an amount NO reading of its chips gives — one chip, a chain, any of them
 * together (alternatives stand side by side) — is a broken promise: «+1» said, +2 paid (the Hydronetwork's plants, the
 * owner's game of 2026-12-10). A pool that did not move is no finding: the press was another one, or the effect is owed
 * to a later step.
 *
 * AND ONE OF THE FIGURES A SCREEN SHOWS IS THE ONE THE POOL COMES TO (`end/<pool>`): a payment «80 → 65» beside a gain «80 → 85»
 * keeps every sum and tells the player two ends, neither of them the 70 the rail then reads (the play sheet, the trade, the
 * Hydronetwork's steel — three surfaces of one class, seen on pictures of 2026-12-12 and by no rule above).
 */
export function plantViewWitness(): void {
  const w = window as unknown as TruthWindow & {fetch: typeof fetch};
  if (w.__tmTruthPlanted === true || typeof w.fetch !== 'function') {
    return;
  }
  w.__tmTruthPlanted = true;
  w.__tmTruthPool = (view, pool) => {
    const [kind, name] = pool.split('/');
    const me = view.thisPlayer ?? {};
    const stem = name === 'megacredits' ? 'megacredit' : name === 'plants' ? 'plant' : name;
    const value = kind === 'stock' ? me[name] : kind === 'production' ? me[`${stem}Production`] : kind === 'tr' ? me.terraformRating :
      view.game?.[({oxygen: 'oxygenLevel', venus: 'venusScaleLevel'} as Record<string, string>)[name] ?? name];
    return typeof value === 'number' ? value : undefined;
  };
  /** What of `selector` is on the screen. A document with no layout (a unit spec, the bottle) knows only what is written on the elements
   *  themselves — `v-show`'s own word among them: a screen put away under another one promises nothing there either. */
  const shown = (selector: string): Array<Element> => Array.from(document.querySelectorAll(selector)).filter((el) => {
    const ask = (el as Element & {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    if (typeof ask === 'function') {
      return ask.call(el, {visibilityProperty: true, opacityProperty: true});
    }
    for (let at: Element | null = el; at !== null; at = at.parentElement) {
      if ((at as HTMLElement).style?.display === 'none' || at.hasAttribute('hidden')) {
        return false;
      }
    }
    return true;
  });
  w.__tmTruthChips = (of = '[data-chip-pool]') => shown(of).map((el) => {
    const pool = el.getAttribute('data-chip-pool') ?? '';
    const bare = el.getAttribute('data-chip-step');
    const end = el.getAttribute('data-chip-end');
    const now = Number(el.getAttribute('data-chip-now'));
    const then = Number(el.getAttribute('data-chip-then'));
    let fall = false;
    for (let sib = el.previousElementSibling; sib !== null && !fall; sib = sib.previousElementSibling) {
      fall = sib.getAttribute('data-phase') === 'Then'; // (`THEN_PHASE`, actionPreviews.ts — the word is the key, never the print)
    }
    // (A RECEIPT — a stage past its press that keeps «before → after» as it was pressed — says no «now» of this moment: a colony's trade, 2026-12-26.)
    const receipt = el.closest('[data-chip-receipt]') !== null ? {receipt: true as const} : {};
    // (Of the page's own surfaces: the classes of its root and its body say the mode, the profile — nobody's figure.)
    const host = el.closest('[data-motion-surface]')?.getAttribute('data-motion-surface') ||
      Array.from(el.closest('body [class*="con-"]')?.classList ?? []).find((c) => c.startsWith('con-'));
    const by = {...(host === undefined ? {} : {by: host}), ...(el.closest('.con-payrow') === null ? {} : {bill: true as const}),
      ...(el.closest('[data-motion-leaving], [data-leave-waits-tokens]') === null ? {} : {leaving: true as const})};
    return bare !== null ? {pool, step: Number(bare), ...(end === null ? {} : {end: Number(end)}), ...by} :
      {pool, now, step: then - now, end: then, ...(fall ? {fall: true as const} : {}), ...receipt, ...by};
  });
  /** A STAGE STILL UNFOLDING HAS NOT SAID ITS WHOLE PROMISE: its late lines wait at nought until the geometry lands (`[data-unfold-late]`). Europa's trade
   *  was confirmed 0.4 s after its stage opened: the reward stood, the price under it did not, and «+1» was held to −8 (2026-12-26). */
  const unfolding = (): boolean => Array.from(document.querySelectorAll<HTMLElement>('[data-unfold-late]')).some((el) => {
    if ((!el.matches('[data-chip-pool]') && el.querySelector('[data-chip-pool]') === null) || Number(getComputedStyle(el).opacity) !== 0) {
      return false;
    }
    const ask = (el as Element & {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    return typeof ask !== 'function' || ask.call(el, {visibilityProperty: false});
  });
  w.__tmTruthPartial = () => shown('[data-chips-more], [data-chips-partial]').length > 0 || unfolding();
  w.__tmTruthWhere = () => {
    const surfaces = Array.from(document.querySelectorAll('[data-motion-surface]')).map((el) => el.getAttribute('data-motion-surface') ?? '').filter((v) => v !== '').sort().join('+');
    const scene = Array.from(document.querySelector('.con-root')?.classList ?? []).filter((c) => /--(?:terraformed|finale|endgame|generation|scene|planet-focus|board-peek)/.test(c)).sort().join('+');
    const crumb = (document.querySelector('.con-wshead')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    return `${window.innerWidth}×${window.innerHeight} | ${surfaces} | ${scene} | ${crumb}`;
  };
  /** The names an answer carries (its card, its colony, its cell), in its own order: which press it was. */
  const namesIn = (body: unknown): string => {
    const out: Array<string> = [];
    const walk = (value: unknown, key: string): void => {
      if (typeof value === 'string') {
        if (/^(?:card|cards|name|colonyName|spaceId|party|player|resolution)$/.test(key) && !out.includes(value)) {
          out.push(value);
        }
      } else if (Array.isArray(value)) {
        value.forEach((item) => walk(item, key));
      } else if (typeof value === 'object' && value !== null) {
        Object.entries(value).forEach(([member, item]) => walk(item, member));
      }
    };
    try {
      walk(typeof body === 'string' ? JSON.parse(body) : undefined, '');
    } catch {
      // (A body that is no JSON names nothing.)
    }
    return out.slice(0, 6).join(' · ');
  };
  const broken = (looked: ReadonlyArray<ChipRead>, before: ViewRead, after: ViewRead, where: string, pressed: string): void => {
    // (A PROMISE PAID IN SEVERAL ANSWERS: the Asteroid's degree opens an ocean, and what the table pays for ITS rating comes with the cell. A pool
    //  short of its promise while the server asks for a cell is judged when that chain is over, by all its chips from the first press on. Whatever
    //  below judges this answer by nothing drops what was owed as well.)
    const owedBefore = w.__tmTruthOwed ?? {};
    w.__tmTruthOwed = undefined;
    // (The answer that ends a generation — or takes the game past its production, into the solar phase, the Parliament, the
    //  end — pays the table's income beside the press; no chip spoke of that. Into the ACTION phase nothing is paid.)
    const phase = after.game?.phase;
    if (after.game?.generation !== before.game?.generation || (phase !== before.game?.phase && phase !== 'action')) {
      return;
    }
    // (THE SEAT ANSWERED ON ANOTHER DEVICE between the two views: the server took more answers than this one, and what they moved is no press of
    //  this page.)
    if (before.answersTaken !== undefined && after.answersTaken !== undefined && after.answersTaken - before.answersTaken > 1) {
      return;
    }
    // (THE BOT'S TURN CAME WITH THE ANSWER — a server that gives it no pace of its own, the atlas's: «Meteor Shower» took four of the plants the
    //  cell had just paid, and said so. What the answer alone brought to the viewer is not in the view; the planet's scales are asked as ever.)
    const turnOf = (view: ViewRead): number | undefined => view.game?.automa?.lastTurn?.id;
    const botMoved = turnOf(after) !== turnOf(before);
    // (THE PARKED CELL lands with this answer: the ocean of 0 °C was asked first, and the cell confirmed before it pays now — its
    //  gains were told on the press before, where the player chose it.)
    if (before.stagedPlacementPending !== undefined) {
      return;
    }
    // (THE SERVER'S OWN PROMPT OWES THIS POOL: «Фора»'s M€ and steel arrive by themselves after its actions — in the answer
    //  to the last of them, beside whatever was played, told on that card's own face.)
    const owed = new Set((before.waitingFor?.bonusActionPrompt?.gains ?? []).map((g) => `stock/${g.resource}`));
    // (A ROW OF THE PAYMENT that takes nothing — «heat 8 → 8» — says what the bill takes, never what the thing paid for brings: a trade paid in M€
    //  as a question of its own then gave six heat, told on the stage before it.)
    // (A RECEIPT ALREADY ANSWERED — its «now» is no more what the viewer has — is of the press before, and so is a screen on its way out: a section
    //  keeps the page until its last tokens have flown, and the next press may already go from another.)
    const over = (c: ChipRead): boolean => c.leaving === true ||
      (c.receipt === true && c.now !== undefined && c.pool.startsWith('stock/') && c.now !== w.__tmTruthPool!(before, c.pool));
    const chips = looked.filter((c) => !over(c));
    const told = chips.filter((c) => c.step !== 0 || c.bill !== true);
    for (const pool of Array.from(new Set([...Object.keys(owedBefore), ...told.map((c) => c.pool)]))) {
      const first = owedBefore[pool];
      const all = [...(first?.chips ?? []), ...chips.filter((c) => c.pool === pool)];
      if (owed.has(pool) || (botMoved && !pool.startsWith('global/'))) {
        continue;
      }
      const was = first?.was ?? w.__tmTruthPool!(before, pool);
      // (ANOTHER SEAT RAISED THE SCALE inside this answer, and the viewer's own card was paid for it: a trade gave the bot its colony's bonus, the
      //  fifth unit of its storage moved a track, the track Venus — «−9» of the trade came to −7 under Aphrodite. The server says whose raise it
      //  was; what it paid is taken off, and not a unit more — a raise of the viewer's own is the press's, and the sheet owes it.)
      const paidBefore = new Set((before.game?.scaleStepRewards ?? []).map((r) => r.seq));
      const byOthers = (after.game?.scaleStepRewards ?? []).filter((r) => !paidBefore.has(r.seq) && r.owner === after.thisPlayer?.color && r.by !== undefined && r.by !== r.owner &&
        r.gain.kind === 'stock' && pool === `stock/${r.gain.resource}`).reduce((sum, r) => sum + r.gain.amount, first?.byOthers ?? 0) +
        // (…AND SO IS A TILE another seat laid beside the viewer's own: its owner is paid in the same answer — «+0» of a purchase came to +1, game 351000.)
        (pool !== 'stock/megacredits' ? [] : after.game?.aresAdjacencyGrants ?? []).filter((g) => g.placerColor !== after.thisPlayer?.color &&
          !(before.game?.aresAdjacencyGrants ?? []).some((known) => known.seq === g.seq)).flatMap((g) => g.ownerPayouts)
          .filter((payout) => payout.ownerColor === after.thisPlayer?.color).reduce((sum, payout) => sum + payout.megacredits, 0);
      const now = w.__tmTruthPool!(after, pool);
      const is = now === undefined ? undefined : now - byOthers;
      if (was === undefined || is === undefined || is === was) {
        continue;
      }
      const read = (w.__tmTruthRead ??= {});
      read[`promise/${pool}`] = (read[`promise/${pool}`] ?? 0) + 1;
      const steps = all.map((c) => c.step);
      const hosts = Array.from(new Set(all.filter((c) => c.by !== undefined).map((c) => c.by))).join(' · ');
      const by = hosts === '' ? {} : {by: hosts};
      // (Every reading of the chips together: the sums of their subsets — a chain is all of them, an alternative is one.)
      const readings = new Set([0]);
      for (const step of steps.slice(0, 10)) {
        for (const sum of Array.from(readings)) {
          readings.add(sum + step);
        }
      }
      // (The planet is everybody's: one answer carries the bot's turns too, so a scale may move FURTHER than promised —
      //  a promise is broken there only by moving less.)
      const moved = is - was;
      // (A fall names the peak it starts from: the raise that leads there may come in more answers than one.)
      const climbing = all.some((c) => c.fall === true && c.now !== undefined && (is - was) * (is - c.now) <= 0);
      const kept = climbing || readings.has(moved) || (pool.startsWith('global/') &&
        (steps.every((step) => step === 0) || Array.from(readings).some((r) => r !== 0 && Math.sign(r) === Math.sign(moved) && Math.abs(r) <= Math.abs(moved))));
      if (!kept && after.waitingFor?.type === 'space') {
        (w.__tmTruthOwed ??= {})[pool] = {was, chips: all, byOthers};
        continue;
      }
      if (!kept) {
        const sign = (d: number): string => (d >= 0 ? `+${d}` : `${d}`);
        (w.__tmTruthBroken ??= []).push({pool, said: steps.map(sign).join(' · '), brought: sign(is - was), where, pressed, ...by});
        continue;
      }
      // (The viewer's own stock: a scale is everybody's, and a rating's two reasons are two lines of one sum. A bare delta
      //  beside the figures — «сработает +4» — is added to any of them.)
      const ends = Array.from(new Set(chips.filter((c) => c.pool === pool && c.end !== undefined).map((c) => c.end as number)));
      if (first === undefined && pool.startsWith('stock/') && ends.length > 1) {
        const bare = new Set([0]);
        for (const chip of chips.filter((c) => c.pool === pool && c.end === undefined).slice(0, 10)) {
          for (const sum of Array.from(bare)) {
            bare.add(sum + chip.step);
          }
        }
        if (!ends.some((end) => Array.from(bare).some((sum) => end + sum === is))) {
          (w.__tmTruthBroken ??= []).push({pool, said: ends.join(' · '), brought: `${is}`, where, pressed, end: true, ...by});
        }
      }
    }
  };
  // (The colony and the resolution stand INSIDE the workspace the card is played from; a question of a play already sent stands
  //  there too, and its sheet is of an older view: it is judged by nothing. «Minority Refuge» of game 311003: the colony said
  //  «+1», the card «−2» a step before it, and the «−1» they make was called a broken promise.)
  w.__tmTruthStaged = () => document.querySelector('[data-staged-plate], [data-embed-slot] .con-colfocus, [data-embed-slot] .con-parl') !== null;
  const own = w.fetch.bind(window);
  w.fetch = (async (...args: Parameters<typeof fetch>) => {
    const first = args[0];
    // (Resolved against the document: the product asks by a RELATIVE path — `player/input?id=…` — and a pattern that wants
    //  the slash before it heard none of them: 168 tests of a first shard compared every figure with nothing.)
    const asked = typeof first === 'string' ? first : first instanceof URL ? first.href : (first as Request).url;
    const url = new URL(asked, document.baseURI === 'about:blank' ? 'http://localhost/' : document.baseURI).pathname;
    const answering = /\/player\/input(-batch)?$/.test(url);
    const kept = w.__tmTruthSheet;
    const project = document.querySelector('[data-due-price]') !== null;
    const staged = w.__tmTruthStaged!() ||
      (kept?.carried === true && document.querySelector('[data-placement-phase="committing"]') !== null);
    const sheet = staged || project ? kept : undefined;
    const onView = w.__tmTruthView?.n ?? -1;
    const whole = project ? sheet !== undefined && !sheet.partial && sheet.project === true && sheet.n === onView - 1 :
      // (A staged cell whose sheet was never looked at, or only with its chips gone — a starved page went from the hand to the board between two looks —
      //  promised more than the cell's own chips say: it is judged by nothing.)
      sheet === undefined ? !staged : sheet.chips.length > 0 && !sheet.partial && sheet.n === onView;
    if (answering) {
      // (THE SHEET THIS PRESS LEFT FROM IS SPENT: it stands a moment longer under the answer's view, its chips on it, and the
      //  next press — another card's action, staged on the board — was judged by the price of the card before.)
      w.__tmTruthSpent = document.querySelector('.con-composer--play, [data-law-play-card]') ?? undefined;
    }
    // (THE CELL'S LINES LEAVE WITH THE PRESS: on a starved page the panel had folded by the moment the answer was sent, and a play
    //  was judged by its price alone — «−15» for the −11 the ruling Greens' «+4» beside it had named. The last look stands for it.)
    const told = w.__tmTruthChips!();
    const cell = staged && document.querySelector('.con-context [data-chip-pool]') === null && w.__tmTruthCell?.n === onView ? w.__tmTruthCell.chips : [];
    const judged = answering && whole && !w.__tmTruthPartial!();
    const chips = judged ? [...(sheet?.chips ?? []), ...told, ...cell] : [];
    const where = answering ? w.__tmTruthWhere!() : '';
    // (THE VIEW THE PRESS WAS MADE ON, never the last one before its answer: a poll that overtakes the answer brings what the press did, and the
    //  answer behind it was held to nothing — or, the seat gone on elsewhere, to a move that was not its own.)
    const left = w.__tmTruthView?.view;
    const res = await own(...args);
    if (res.ok && /\/(api\/player|player\/input|player\/input-batch)$/.test(url)) {
      void res.clone().json().then((view: ViewRead | undefined) => {
        if (view?.thisPlayer !== undefined && view.game !== undefined) {
          if (answering && !judged) {
            w.__tmTruthOwed = undefined;
          } else if ((chips.length > 0 || (answering && w.__tmTruthOwed !== undefined)) && left !== undefined) {
            broken(chips, left, view, where, namesIn(args[1]?.body));
          }
          w.__tmTruthView = {view, at: performance.now(), n: (w.__tmTruthView?.n ?? 0) + 1};
        }
      }, () => undefined);
    }
    return res;
  }) as typeof fetch;
}

/** The page's look — self-contained. `null`: nothing new to say. */
export function displayTruthReader(args: TruthConfig): TruthLie | null {
  type State = {at: number, apart: Record<string, {shown: string, applied: string, n: number, stood: number, busy: number, said: boolean}>, said: number, beat?: string, run?: number, told?: number};
  const w = window as unknown as TruthWindow & {__tmTruthState?: State, __tmMotion?: {live?: {size: number}}};
  const now = performance.now();
  const s = (w.__tmTruthState ??= {at: -Infinity, apart: {}, said: 0});
  const profile = Array.from(document.documentElement.classList).find((c) => c.startsWith('con-profile-'))?.slice('con-profile-'.length);
  const promise = s.said < args.max ? w.__tmTruthBroken?.shift() : undefined;
  if (promise !== undefined) {
    s.said++;
    return {
      instrument: `${promise.end === true ? 'end' : 'promise'}/${promise.pool}`, shown: promise.said, applied: promise.brought, heldMs: 0, moving: false, where: promise.where,
      ...(promise.pressed !== undefined && promise.pressed !== '' ? {pressed: promise.pressed} : {}),
      ...(promise.by === undefined ? {} : {by: promise.by}),
      ...(profile !== undefined ? {profile} : {}),
    };
  }
  const truth = w.__tmTruthView;
  if (truth === undefined || now - s.at < args.everyMs || s.said >= args.max || document.querySelector('.boot-loader, .con-load') !== null) {
    return null;
  }
  // THE TIME A FIGURE STOOD IS THE TIME THE PAGE DREW IT: a look that comes late — a page behind another draws a frame a
  // second, a runner starved — counts for two of its own steps, never for the whole gap. (A rival's page in front of the
  // viewer's made a scene of two seconds read «held for twelve», 2026-12-12.)
  const stretch = Number.isFinite(s.at) ? Math.min(now - s.at, 2 * args.everyMs) : 0;
  s.at = now;
  const view = truth.view;
  const seen = (el: Element | null): el is Element => {
    if (el === null) {
      return false;
    }
    const ask = (el as Element & {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    if (typeof ask === 'function') {
      return ask.call(el, {visibilityProperty: true, opacityProperty: true});
    }
    for (let at: Element | null = el; at !== null; at = at.parentElement) {
      if ((at as HTMLElement).style?.display === 'none' || at.hasAttribute('hidden')) {
        return false;
      }
    }
    return true;
  };
  /** The words an element itself prints — its own text nodes (a delta chip inside the digits is another element). */
  const own = (el: Element): string => Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue ?? '').join('').trim();
  const numberOf = (text: string): number | undefined => {
    const m = /[+\-−]?\d+/.exec(text.replace(/\s+/g, ''));
    return m === null ? undefined : Number(m[0].replace('−', '-'));
  };
  const reads: Array<{instrument: string, shown: number, applied: number, by?: string}> = [];
  const note = (instrument: string, shown: number, applied: number, by?: string): void => {
    reads.push({instrument, shown, applied, ...(by === undefined ? {} : {by})});
    const read = (w.__tmTruthRead ??= {});
    read[instrument] = (read[instrument] ?? 0) + 1;
  };
  const compare = (instrument: string, el: Element | null, text: (e: Element) => string, applied: unknown): void => {
    if (!seen(el) || typeof applied !== 'number') {
      return;
    }
    const shown = numberOf(text(el));
    if (shown !== undefined) {
      note(instrument, shown, applied);
    }
  };
  const all = (el: Element): string => el.textContent ?? '';

  // ── THE RAIL — of the seat it shows (`data-rail-seat`): the viewer's, or the one being inspected. ──
  const rail = document.querySelector('.con-res[data-rail-seat]');
  const seat = rail?.getAttribute('data-rail-seat') ?? '';
  const mine = view.thisPlayer?.color === seat;
  const player = mine ? view.thisPlayer : (view.players ?? []).find((p) => p.color === seat);
  // (A bot's rail reads the Automa's own rows — other instruments, not asked here.)
  if (rail !== null && player !== undefined && rail.querySelector('.con-res__row--bot') === null) {
    const of = rail.hasAttribute('data-rail-held') ? 'held' : 'rail';
    for (const key of ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat']) {
      const row = rail.querySelector(`.con-res__row--${key}`);
      compare(`${of}/${key}`, row?.querySelector('.con-res__digits') ?? null, own, player[key]);
      const production = key === 'megacredits' ? 'megacreditProduction' : `${key.replace(/s$/, '')}Production`;
      compare(`${of}/${key}-production`, row?.querySelector('.con-res__prod') ?? null, own, player[production] ?? player[`${key}Production`]);
    }
    compare(`${of}/tr`, rail.querySelector('.con-score__value--tr'), own, player.terraformRating);
    if (mine) {
      compare(`${of}/vp`, rail.querySelector('.con-score__value:not(.con-score__value--tr)'), own, player.victoryPointsBreakdown?.total);
    }
    // (A cell that prints a law's own addition is the effective count — another figure than the printed tags.)
    for (const cell of Array.from(rail.querySelectorAll('[data-tag-cell]'))) {
      const tag = cell.getAttribute('data-tag-cell') ?? '';
      if (cell.querySelector('[data-tag-bonus]') === null && player.tags !== undefined && Object.prototype.hasOwnProperty.call(player.tags, tag)) {
        compare(`tags/${tag}`, cell.querySelector('.con-tagmx__num'), own, player.tags[tag]);
      }
    }
  }

  // ── THE TOP STRIP — the planet's instruments, the deck, the generation. ──
  const strip = document.querySelector('.con-status');
  if (strip !== null) {
    const param = (name: string): Element | null => strip.querySelector(`.con-status__param--${name} .con-status__value`);
    // (A SWING OF THE SCALES IS TOLD ON THE STRIP TOO: up to twelve and back to eleven, leg by leg. The strip says so, as the rail and the deck do — and a
    //  swing that never ends is still a lie, by the longer bound of what is held: the census's question 146 of range 7, 2027-01-02.)
    const planet = strip.hasAttribute('data-strip-told') ? 'held' : 'strip';
    compare(`${planet}/temperature`, param('temperature'), all, view.game?.temperature);
    compare(`${planet}/oxygen`, param('oxygen'), all, view.game?.oxygenLevel);
    compare(`${planet}/oceans`, param('oceans'), all, view.game?.oceans);
    compare(`${planet}/venus`, param('venus'), all, view.game?.venusScaleLevel);
    // (A drawn card has not left the pile yet: the scene that earned the draw is told first, nine seconds of it at most.)
    compare(strip.querySelector('[data-deck-held]') === null ? 'strip/deck' : 'held/deck', strip.querySelector('.con-deckstack__count'), all, view.game?.deckSize);
    // (A sitting belongs to the generation it closes: the server names it per seat, and the strip turns over with it.)
    const sitting = (view.game?.parliament as {phase?: {generation?: number}} | undefined)?.phase?.generation;
    compare('strip/generation', strip.querySelector('.con-status__gen .con-status__value'), all, sitting ?? view.game?.generation);
  }

  // ── THE HAND DOCK — how many cards the viewer holds. ──
  const dock = document.querySelector('.con-handdock[data-hand-total]');
  // (…and the cards the dock itself says are still on their way to it: on the reveal, in flight.)
  compare('dock/hand', dock, (e) => `${Number(e.getAttribute('data-hand-total')) + Number(e.getAttribute('data-hand-held') ?? 0)}`,
    view.cardsInHand === undefined ? undefined : view.cardsInHand.length + (view.thisPlayer?.selfReplicatingRobotsCards?.length ?? 0));

  // ── A PLAYED CARD'S OWN FACE — the units its capsule counts are the units stored on it, whoever's table it lies on. (A
  //    card of the hand is on no tableau: its «0» is its print. The «Разыграно» table drew every face without its model and
  //    printed 0 on a card holding two fighters, beside a rail that said 2. The journal's fan is a page of the record: the
  //    cards as that search drew them, whatever became of them since. And a play's sheet that has been pressed is on its way out
  //    under the card's own scene: its faces, as its chips, are the decision that was made.) ──
  const spent = w.__tmTruthSpent;
  for (const capsule of Array.from(document.querySelectorAll('.pcard__res[data-res-of]')).filter((c) => c.closest('.journal-fan') === null && !(spent?.contains(c) ?? false))) {
    const name = capsule.getAttribute('data-res-of') ?? '';
    const held = [view.thisPlayer, ...(view.players ?? [])]
      .flatMap((p) => ((p as {tableau?: ReadonlyArray<{name: string, resources?: number}>} | undefined)?.tableau ?? [])).find((c) => c.name === name);
    if (held !== undefined) {
      // (WHOSE surface holds the face: a card is drawn in a dozen places, and «Decomposers 2 over 1» over an open board named none of them.)
      const host = Array.from(capsule.closest('.pcard')?.parentElement?.closest('[class*="con-"], [class*="journal"], [class*="notif"]')?.classList ?? [])
        .find((c) => /^(?:con-|journal|notif)/.test(c));
      const shownNow = capsule.querySelector('.pcard__res-count');
      if (seen(shownNow)) {
        const figure = numberOf(all(shownNow));
        if (figure !== undefined) {
          note(`face/${name}`, figure, held.resources ?? 0, host);
        }
      }
    }
  }

  // ── THE RACES — a milestone's and an award's counts, on the overview, its lanes and the page (`data-ma-score` names the
  //    item and the seat). A figure the server told NOTHING of is a lie of its own: an empty list was drawn as «You 0/3»
  //    beside the three greeneries that had just claimed the Gardener. (The ceremony keeps the view it was pressed on.)
  for (const el of Array.from(document.querySelectorAll('[data-ma-score]'))) {
    const [kind, name, color] = (el.getAttribute('data-ma-score') ?? '').split('/');
    const item = (kind === 'award' ? view.game?.awards : view.game?.milestones)?.find((m) => m.name === name);
    if (item !== undefined) {
      compare(`race/${kind}`, el, all, item.scores?.find((score) => score.color === color)?.score ?? Number.NaN);
    }
  }

  // ── THE FORECAST CHIPS — a chip's «now» is the applied value. (A chain's second chip starts where the first ends: a
  //    pool is judged by its chips together — one of them must stand on the applied value. A chain may begin with a BARE step, too:
  //    a degree's own rating is «+1», and the card's «+2» after it reads «21 → 23» over a rating of 20 — `withImpliedRating`. What
  //    was named before a reading is taken off it; what is named after it is not.) ──
  const chips = w.__tmTruthChips?.() ?? [];
  // (THE SHEET A STAGED CELL IS PRESSED FROM is the LAST one that stood: a card's own, or — a law that plays a card — the law's stage with
  //  the card in its slot, whose price holds both. Only the first was kept: the cell was judged by a sheet two screens back.)
  const playSheet = document.querySelector('.con-composer--play, [data-law-play-card]');
  if (playSheet === null) {
    w.__tmTruthSpent = undefined;
  }
  if (w.__tmTruthStaged?.() === true) {
    if (w.__tmTruthSheet?.n === truth.n) {
      w.__tmTruthSheet.carried = true;
    }
  } else if (playSheet !== null && playSheet === w.__tmTruthSpent) {
    // (Pressed, and on its way out — or refused, and then it is judged by nothing.)
  } else if (playSheet !== null) {
    // (A sheet on its way out has let its chips go and still stands: the last look at it, on a starved page, read a promise of
    //  nothing over the one that was read.)
    if (chips.length > 0 || w.__tmTruthSheet?.n !== truth.n) {
      w.__tmTruthSheet = {chips, partial: w.__tmTruthPartial?.() === true, n: truth.n};
    }
  } else if (document.querySelector('[data-stdp-card]') !== null && document.querySelector('[data-placement-phase]') === null) {
    w.__tmTruthSheet = {chips, partial: w.__tmTruthPartial?.() === true, n: truth.n, project: true};
  }
  // (…and the cell's own lines, while a placement stands: the press may take them down before it is sent.)
  if (document.querySelector('[data-placement-phase]') !== null && document.querySelector('.con-context [data-chip-pool]') !== null) {
    w.__tmTruthCell = {chips: w.__tmTruthChips?.('.con-context [data-chip-pool]') ?? [], n: truth.n};
  }
  for (const pool of Array.from(new Set(chips.map((c) => c.pool)))) {
    const applied = w.__tmTruthPool?.(view, pool);
    let ahead = 0;
    const starts: Array<number> = [];
    const nows: Array<number> = [];
    for (const chip of chips.filter((c) => c.pool === pool)) {
      if (chip.now === undefined) {
        ahead += chip.step;
      } else if (chip.fall !== true && chip.receipt !== true) {
        nows.push(chip.now);
        starts.push(chip.now, chip.now - ahead);
      }
    }
    if (applied !== undefined && nows.length > 0) {
      // (WHOSE chips, the words they stand in, and in what order: a play sheet draws the pool in half a dozen places.)
      const words = Array.from(document.querySelectorAll('[data-chip-now]')).filter((el) => el.getAttribute('data-chip-pool') === pool)
        .map((el) => (el.parentElement?.parentElement?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60));
      const read = chips.filter((c) => c.pool === pool).map((c) => `${c.by ?? '?'} ${c.now === undefined ? (c.step < 0 ? c.step : `+${c.step}`) : `${c.now}→${c.now + c.step}`}`);
      note(`chip-now/${pool}`, starts.includes(applied) ? applied : nows[0], applied, [...read, ...words.map((said) => `«${said}»`)].join(' · '));
    }
  }

  // A SITTING TELLS ITS CHAIN BEAT BY BEAT, with nobody pressing: the rating of its last one waits for the four before it
  // (14.8 s, measured on an honest chain whose beats stood 0.3 s apart). The clock of a difference is the BEAT's, then: a
  // beat that changes begins it anew, and what stands under ONE beat longer than any of them plays is a lie.
  // (How long that is, the product says: the neutral parties' rally holds the rail longest — its base and an item for each of the five parties
  //  (`neutralRallyDirector`; `tests/console/displayTruthBeat.spec.ts` keeps the two together). «Six seconds» was a measured one, and an honest
  //  enactment stood 6.1.)
  const SITTING_BEAT_MS = 9_500;
  /** The longest a scene may hold the screen (`animationHold.DEFAULT_MAX_HOLD_MS`; this function runs in the page and imports nothing). */
  const HOLD_STANDS_MS = 35_000;
  const sitting = document.querySelector('[data-sitting-motion]');
  const beat = sitting === null ? undefined :
    ['stage', 'motion', 'beat'].map((name) => sitting.getAttribute(`data-sitting-${name}`) ?? '').concat(sitting.getAttribute('data-quest-beat') ?? '', sitting.getAttribute('data-walk-beat') ?? '').join('/');
  if (beat !== undefined && beat !== s.beat) {
    for (const at of Object.values(s.apart)) {
      at.stood = 0;
    }
  }
  s.beat = beat;

  type Ready = {
    botRun?: number,
    holds?: Array<string>, playedHero?: {phase?: string, shipment?: string}, actionCommitRail?: {card?: string, phase?: string}, railReward?: {pending?: ReadonlyArray<unknown>},
    scaleStory?: {camera?: string}, remoteLanding?: {queued?: number, active?: boolean, behind?: boolean, geometry?: boolean},
    transfer?: {trail?: ReadonlyArray<{t: number, ev: string}>},
  };
  const ready = (): Ready => (window as unknown as {__conReady?: () => Ready}).__conReady?.() ?? {};
  // THE BOT'S RUN IS TOLD TURN BY TURN (a pass, and the round played out without the viewer): the page shows the turn on the board and
  // applies the server's view with the last one. The clock of a difference is the TURN's then, as a sitting's is its beat's: the
  // next turn begins it anew, and what stands under one turn longer than any of them plays is a lie. (The M€ of game 300004,
  // 2026-12-26: 132 over a view of 123, 12 s of a run.)
  const run = ready().botRun ?? 0;
  if (run > 0 && run !== s.run) {
    for (const at of Object.values(s.apart)) {
      at.stood = 0;
    }
  }
  s.run = run;
  // A STORY THAT MOVES ON IS BEING TOLD: a chain of answers — the raise, the camera, the card that pays for it — on frames of a third of a second kept
  // «+2» back for 12.2 s, its last beat half a second old (Plasma Fans on the 4K of a runner, 2026-12-27). The rail's own trail says each beat, and the
  // clock of what the rail HOLDS is the last one's; a wave that never ends says nothing more, and stays the lie it was.
  // (…and so is the figure of a card being PLAYED: its own units leave for it once its place stands, and the same trail says each beat.)
  const told = ready().transfer?.trail?.at(-1)?.t;
  const playing = !['', 'idle'].includes(ready().playedHero?.phase ?? '');
  if (told !== undefined && told !== s.told) {
    for (const [instrument, at] of Object.entries(s.apart)) {
      if (instrument.startsWith('held/') || (playing && instrument.startsWith('face/'))) {
        at.stood = 0;
      }
    }
  }
  s.told = told;
  const holds = (): Array<string> => (ready().holds ?? []).slice(0, 5);
  /** Read only when a held figure or a card's own is said: the scenes of the moment, in the page's own words. */
  const story = (): string => {
    const r = ready();
    const on = (name: string, phase: string | undefined): string => phase === undefined || phase === '' || phase === 'idle' ? '' : `${name}:${phase}`;
    const landing = r.remoteLanding;
    return [
      on('hero', r.playedHero?.phase), on('shipment', r.playedHero?.shipment), on(`commit(${r.actionCommitRail?.card ?? ''})`, r.actionCommitRail?.phase),
      on('camera', r.scaleStory?.camera),
      landing !== undefined && (landing.active === true || (landing.queued ?? 0) > 0) ? `landing:${landing.queued ?? 0}${landing.behind === true ? ' behind' : ''}${landing.geometry === true ? ' geometry' : ''}` : '',
      (r.railReward?.pending ?? []).length === 0 ? '' : `rail:${JSON.stringify(r.railReward?.pending).slice(0, 160)}`,
      (r.transfer?.trail ?? []).slice(-5).map((e) => `${e.ev}@${Math.round((now - e.t) / 100) / 10}s`).join(' '),
    ].filter((part) => part !== '').join(' · ');
  };
  let said: TruthLie | null = null;
  const apartNow = new Set<string>();
  const moving = (w.__tmMotion?.live?.size ?? 0) > 0;
  // THE PLAYER'S TIME IS NOT A STORY'S: a payout queued behind a drawn reveal waits for the player to take the card — the
  // row it holds is told when they do (the party's steel under a drawn card, 12.1 s of a test reading the screen).
  // (…and behind a PICK of cards: the Hydronetwork's «+2» waited 12 s for a card to be chosen, 2026-12-27.)
  const theirTake = document.querySelector('.con-reveal[data-take="ready"], .con-deckpick[data-flow="choosing"]') !== null;
  // (…and so is the time under a card the player opened over the game — the system menu, the settings: a payout waits for it to be closed.)
  const theirLook = document.querySelector('.con-sys') !== null;
  for (const r of reads) {
    if (r.shown === r.applied) {
      continue;
    }
    apartNow.add(r.instrument);
    const shown = String(r.shown);
    const applied = String(r.applied);
    const was = s.apart[r.instrument];
    // (Another figure or a newer view begins the difference anew: the instrument is following, not standing.)
    const at = was !== undefined && was.shown === shown && was.applied === applied && was.n === truth.n ? was : {shown, applied, n: truth.n, stood: -stretch, busy: 0, said: false};
    at.stood += (theirTake && r.instrument.startsWith('held/')) || (theirLook && /^(?:held|face)\//.test(r.instrument)) ? 0 : stretch;
    const playing = ready().holds ?? [];
    at.busy = Math.min(Math.max(0, at.stood), at.busy + (playing.length > 0 && !playing.some((hold) => hold.startsWith('resource-transfer')) ? stretch : 0));
    s.apart[r.instrument] = at;
    // (A figure held back, or one behind while something MOVES, is a story being told — a wave of several tokens, the deck
    //  counting down a search of forty cards: 4.1 and 4.2 s measured in honest ones. It is a lie when it outlives any.)
    // (…and so is the face of a card A PLACED TILE IS PAYING: the card rises and stands with the count it had until the
    //  tokens land, 4.1 s on the couch's 4K — the scene says so itself, for as long as it plays.)
    // (…and of the one a COLONY'S TRADE pays, on the trade's own stage: the track goes first, then the tokens.)
    const paidOnBoard = r.instrument.startsWith('face/') && (document.querySelector('[data-city-payout]') !== null ||
      (r.by === 'con-colfocus__landcard' && holds().some((hold) => hold.startsWith('colony-trade'))));
    const need = beat !== undefined ? SITTING_BEAT_MS : r.instrument.startsWith('held/') || paidOnBoard || moving ? 3 * args.standMs : args.standMs;
    // (A ROW KEPT BACK WAITS ITS TURN behind another's scene, and that is not its time — but never longer than a hold may stand at all.)
    const behind = r.instrument.startsWith('held/') ? Math.min(at.busy, HOLD_STANDS_MS) : 0;
    if (said === null && !at.said && at.stood - behind >= need) {
      at.said = true;
      s.said++;
      said = {
        instrument: r.instrument, shown, applied, heldMs: Math.round(at.stood), busyMs: Math.round(at.busy), moving,
        where: w.__tmTruthWhere?.() ?? `${window.innerWidth}×${window.innerHeight} |  |  | `,
        ...(r.by === undefined ? {} : {by: r.by}),
        ...(holds().length > 0 ? {holds: holds()} : {}),
        ...(/^(?:held|face)\//.test(r.instrument) && story() !== '' ? {story: story()} : {}),
        ...(profile !== undefined ? {profile} : {}),
      };
    }
  }
  for (const instrument of Object.keys(s.apart)) {
    if (!apartNow.has(instrument)) {
      delete s.apart[instrument];
    }
  }
  return said;
}

/** A lie as a screen of the census — its class, its figures, the screen it stood on (the filer's own shape). */
export function truthScreens(lies: ReadonlyArray<TruthLie>): Array<Record<string, unknown>> {
  return lies.map((lie) => ({
    key: lie.where, moving: lie.moving, truth: true, texts: 0, units: 0, blocks: [],
    ...(lie.profile !== undefined ? {profile: lie.profile} : {}),
    findings: [{
      // (One class for every card's face: the defect is the host that draws it, not the card.)
      cls: `truth/${lie.instrument.startsWith('face/') ? 'face' : lie.instrument}`, kind: 'truth', sig: lie.instrument, label: '', px: 0,
      detail: lie.instrument.startsWith('promise/') ?
        `the chips on the screen said ${lie.shown}, the answer brought ${lie.applied}${lie.pressed === undefined ? '' : ` · pressed: ${lie.pressed}`}${lie.by === undefined ? '' : ` · chips of: ${lie.by}`}` :
        lie.instrument.startsWith('end/') ? `the figures on the screen ended at ${lie.shown}, the pool came to ${lie.applied}` :
          `${lie.instrument} shows ${lie.shown}, the server's last view says ${lie.applied} — apart for ${(lie.heldMs / 1000).toFixed(1)} s${lie.moving ? ' (something was moving)' : ''}${lie.holds === undefined ? '' : ` · held by ${lie.holds.join(', ')}`}${lie.story === undefined ? '' : ` · ${lie.story}`}`,
    }],
  }));
}
