/**
 * THE PAGE HALF OF THE DISPLAY-TRUTH AUDIT (`displayTruth.ts` arms it and judges what it read) — every INSTRUMENT of the
 * console against the last view the SERVER gave this page. It imports nothing of the runner: the client suite plays it
 * on a scripted document (`tests/client/displayTruthReader.spec.ts`).
 */

/** One instrument that stood telling something else than the applied view — said when it has stood long enough. */
export type TruthLie = {
  /** `rail/plants` · `rail/plants-production` · `rail/tr` · `tags/plant` · `strip/temperature` · `dock/hand` … */
  instrument: string,
  shown: string,
  applied: string,
  /** How long the two had stood apart, with no newer view, when it was said (ms). */
  heldMs: number,
  /** Something moved on the screen at that moment (the motion witness's movers). */
  moving: boolean,
  /** Where: `<viewport> | <surfaces> | <scene> | <crumb>` — the screen census's own key, short. */
  where: string,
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
};
type ViewRead = {
  thisPlayer?: PlayerRead, players?: Array<PlayerRead>, cardsInHand?: Array<unknown>,
  game?: Record<string, unknown> & {milestones?: Array<{name: string, scores?: Array<{color?: string, playerColor?: string, score?: number, playerScore?: number}>}>},
};

/**
 * THE TRUTH IS WHAT THE SERVER SAID LAST: planted before the page's first script, it keeps the newest whole view any of
 * the page's own requests brought back (`api/player`, `player/input`, `player/input-batch`) — read off a CLONE of the
 * answer, so the product's own read of it is untouched. Self-contained (it is serialized).
 */
export function plantViewWitness(): void {
  const w = window as unknown as {__tmTruthView?: {view: unknown, at: number, n: number}, __tmTruthPlanted?: boolean, fetch: typeof fetch};
  if (w.__tmTruthPlanted === true || typeof w.fetch !== 'function') {
    return;
  }
  w.__tmTruthPlanted = true;
  const own = w.fetch.bind(window);
  w.fetch = (async (...args: Parameters<typeof fetch>) => {
    const res = await own(...args);
    const first = args[0];
    const url = typeof first === 'string' ? first : first instanceof URL ? first.href : (first as Request).url;
    if (res.ok && /\/(api\/player|player\/input|player\/input-batch)(\?|$)/.test(url)) {
      void res.clone().json().then((view: {thisPlayer?: unknown, game?: unknown} | undefined) => {
        if (view?.thisPlayer !== undefined && view.game !== undefined) {
          w.__tmTruthView = {view, at: performance.now(), n: (w.__tmTruthView?.n ?? 0) + 1};
        }
      }, () => undefined);
    }
    return res;
  }) as typeof fetch;
}

/** The page's look — self-contained. `null`: nothing new to say. */
export function displayTruthReader(args: TruthConfig): TruthLie | null {
  type State = {at: number, apart: Record<string, {shown: string, applied: string, n: number, since: number, said: boolean}>, said: number};
  const w = window as unknown as {
    __tmTruthView?: {view: ViewRead, at: number, n: number},
    __tmTruthState?: State,
    __tmMotion?: {live?: {size: number}},
  };
  const now = performance.now();
  const s = (w.__tmTruthState ??= {at: -Infinity, apart: {}, said: 0});
  const truth = w.__tmTruthView;
  if (truth === undefined || now - s.at < args.everyMs || s.said >= args.max || document.querySelector('.boot-loader, .con-load') !== null) {
    return null;
  }
  s.at = now;
  const view = truth.view;
  const seen = (el: Element | null): el is Element => {
    if (el === null) {
      return false;
    }
    const ask = (el as Element & {checkVisibility?: (o: Record<string, boolean>) => boolean}).checkVisibility;
    return typeof ask !== 'function' || ask.call(el, {visibilityProperty: true, opacityProperty: true});
  };
  /** The words an element itself prints — its own text nodes (a delta chip inside the digits is another element). */
  const own = (el: Element): string => Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue ?? '').join('').trim();
  const numberOf = (text: string): number | undefined => {
    const m = /[+\-−]?\d+/.exec(text.replace(/\s+/g, ''));
    return m === null ? undefined : Number(m[0].replace('−', '-'));
  };
  const reads: Array<{instrument: string, shown: number, applied: number}> = [];
  const compare = (instrument: string, el: Element | null, text: (e: Element) => string, applied: unknown): void => {
    if (!seen(el) || typeof applied !== 'number') {
      return;
    }
    const shown = numberOf(text(el));
    if (shown !== undefined) {
      reads.push({instrument, shown, applied});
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
    for (const key of ['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat']) {
      const row = rail.querySelector(`.con-res__row--${key}`);
      compare(`rail/${key}`, row?.querySelector('.con-res__digits') ?? null, own, player[key]);
      const production = key === 'megacredits' ? 'megacreditProduction' : `${key.replace(/s$/, '')}Production`;
      compare(`rail/${key}-production`, row?.querySelector('.con-res__prod') ?? null, own, player[production] ?? player[`${key}Production`]);
    }
    compare('rail/tr', rail.querySelector('.con-score__value--tr'), own, player.terraformRating);
    if (mine) {
      compare('rail/vp', rail.querySelector('.con-score__value:not(.con-score__value--tr)'), own, player.victoryPointsBreakdown?.total);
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
    compare('strip/temperature', param('temperature'), all, view.game?.temperature);
    compare('strip/oxygen', param('oxygen'), all, view.game?.oxygenLevel);
    compare('strip/oceans', param('oceans'), all, view.game?.oceans);
    compare('strip/venus', param('venus'), all, view.game?.venusScaleLevel);
    compare('strip/deck', strip.querySelector('.con-deckstack__count'), all, view.game?.deckSize);
    compare('strip/generation', strip.querySelector('.con-status__gen .con-status__value'), all, view.game?.generation);
  }

  // ── THE HAND DOCK — how many cards the viewer holds. ──
  const dock = document.querySelector('.con-handdock[data-hand-total]');
  compare('dock/hand', dock, (e) => e.getAttribute('data-hand-total') ?? '', view.cardsInHand?.length);

  const surfaces = Array.from(document.querySelectorAll('[data-motion-surface]')).map((el) => el.getAttribute('data-motion-surface') ?? '').filter((v) => v !== '').sort().join('+');
  const scene = Array.from(document.querySelector('.con-root')?.classList ?? []).filter((c) => /--(?:terraformed|finale|endgame|generation|scene|planet-focus|board-peek)/.test(c)).sort().join('+');
  const crumb = (document.querySelector('.con-wshead')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const profile = Array.from(document.documentElement.classList).find((c) => c.startsWith('con-profile-'))?.slice('con-profile-'.length);

  let said: TruthLie | null = null;
  const apartNow = new Set<string>();
  for (const r of reads) {
    if (r.shown === r.applied) {
      continue;
    }
    apartNow.add(r.instrument);
    const shown = String(r.shown);
    const applied = String(r.applied);
    const was = s.apart[r.instrument];
    // (Another figure or a newer view begins the difference anew: the instrument is following, not standing.)
    const at = was !== undefined && was.shown === shown && was.applied === applied && was.n === truth.n ? was : {shown, applied, n: truth.n, since: now, said: false};
    s.apart[r.instrument] = at;
    if (said === null && !at.said && now - at.since >= args.standMs) {
      at.said = true;
      s.said++;
      said = {
        instrument: r.instrument, shown, applied, heldMs: Math.round(now - at.since), moving: (w.__tmMotion?.live?.size ?? 0) > 0,
        where: `${window.innerWidth}×${window.innerHeight} | ${surfaces} | ${scene} | ${crumb}`,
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
      cls: `truth/${lie.instrument}`, kind: 'truth', sig: lie.instrument, label: '', px: 0,
      detail: `${lie.instrument} shows ${lie.shown}, the server's last view says ${lie.applied} — apart for ${(lie.heldMs / 1000).toFixed(1)} s${lie.moving ? ' (something was moving)' : ''}`,
    }],
  }));
}
