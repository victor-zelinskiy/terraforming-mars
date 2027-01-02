import {expect} from 'chai';
import {CardType} from '@/common/cards/CardType';
import {CardModel} from '@/common/models/CardModel';
import {CardName} from '@/common/cards/CardName';
import {
  PLAYED_TARGET_MAX_PER_ROW,
  playedTargetPage,
  playedTargetPageOf,
  playedTargetTurnPage,
  buildPlayedTargetModel,
  planPlayedTargetLayout,
  playedTargetSections,
  playedTargetShowsCategoryRails,
  stepPlayedTargetFocus,
  stepPlayedTargetOwner,
  reseatPlayedTargetFocus,
  findPlayedTargetFocus,
  playedTargetAt,
  planPlayedTargetSizing,
  stepPlayedTargetFocusAt,
  playedTargetQuickImpacts,
  playedTargetShowsOwnerTargetCount,
  playedTargetShowsResource,
  playedTargetSourceCardName,
  PLAYED_TARGET_RAIL_IMPACT_CAP,
  PLAYED_TARGET_FOCUS_SCALE,
  playedTargetTagStacked,
  PlayedTargetCell,
  PlayedTargetPreviewSection,
  playedTargetResultOf,
  playedTargetResultLive,
  togglePlayedTargetPick,
  playedTargetPicksValid,
  prunePlayedTargetPicks,
  playedTargetShortfalls,
  PlayedTargetOwner,
  PlayedTargetLayout,
  playedTargetPayloadOf,
} from '@/client/console/played/consolePlayedTargetModel';
import {playChoiceMode} from '@/client/console/consolePlayCardComposer';
import {playedTargetDossierOf} from '@/client/console/played/playedTargetDossier';

const card = (name: string): CardModel => ({name} as CardModel);

const TYPES: Record<string, CardType> = {
  'Tectonic Stress Power': CardType.AUTOMATED,
  'Mars Hydro Turbines': CardType.ACTIVE,
  'Nuclear Zone': CardType.EVENT,
  'Predators': CardType.ACTIVE,
  'Ecoline': CardType.CORPORATION,
};

function build(opts: {
  candidates: ReadonlyArray<string>,
  admin?: ReadonlyArray<string>,
  victor?: ReadonlyArray<string>,
  bot?: ReadonlyArray<string>,
  resourceContext?: (name: CardName, model: CardModel) => {icon: string, count: number, showZero?: boolean} | undefined,
  sourceCardName?: string,
  takesFromTarget?: boolean,
}) {
  return buildPlayedTargetModel({
    candidates: opts.candidates.map(card),
    players: [
      {name: 'admin', color: 'red', tableau: (opts.admin ?? []).map((n) => ({name: n}))},
      {name: 'victor', color: 'blue', tableau: (opts.victor ?? []).map((n) => ({name: n}))},
      {name: 'Bot', color: 'green', tableau: (opts.bot ?? []).map((n) => ({name: n}))},
    ],
    viewerColor: 'red',
    ask: 'Choose a building card',
    typeOf: (n) => TYPES[n],
    preview: (n) => [{key: 'copy', title: 'Will be copied', entity: 'target', impacts: [{label: n}]}],
    resourceContext: opts.resourceContext,
    sourceCardName: opts.sourceCardName as CardName | undefined,
    takesFromTarget: opts.takesFromTarget,
  });
}

const LAYOUT: PlayedTargetLayout = {mode: 'split', perRow: 2};
const TABS: PlayedTargetLayout = {mode: 'tabs', perRow: 3};

/** A measured candidate box, the way the component publishes it. */
const cell = (ownerId: string, index: number, left: number, top: number): PlayedTargetCell =>
  ({ownerId, index, left, top, width: 200, height: 290});

describe('consolePlayedTargetModel — the embedded played-card target step', () => {
  /**
   * SELF-HARM — the rules permit it, so the UI must never remove the option;
   * it must only make it impossible to take by accident.
   *
   * Both halves of the condition are load-bearing. Without «it TAKES», every
   * «add a resource to a card» pick would warn about the player's own tableau —
   * the normal, correct target — and a marker shown on the ordinary case is one
   * the eye learns to skip before it ever means anything. Without «an opponent
   * was available», a card whose own resource IS the cost (Air Raid spends your
   * floater; every candidate is yours) would warn on every row about a price the
   * player already agreed to by activating it.
   */
  describe('self-harm marking', () => {
    const players = [
      {color: 'blue', name: 'Me', tableau: [{name: 'Predators'}, {name: 'Birds'}]},
      {color: 'red', name: 'Red', tableau: [{name: 'Ants'}]},
    ] as never;
    const cards = [{name: 'Birds'}, {name: 'Ants'}] as never;

    it('marks the viewer group when the step TAKES and an opponent was available', () => {
      const model = buildPlayedTargetModel({
        candidates: cards, players, viewerColor: 'blue', ask: 'Take one',
        takesFromTarget: true,
        typeOf: () => undefined, preview: () => [],
      } as never);
      const mine = model.owners.find((o) => o.self);
      const theirs = model.owners.find((o) => !o.self);
      expect(mine?.selfHarm, 'your own block is flagged').to.eq(true);
      expect(theirs?.selfHarm, 'an opponent block never is').to.eq(false);
    });

    it('does NOT mark a step that GIVES to the chosen card', () => {
      const model = buildPlayedTargetModel({
        candidates: cards, players, viewerColor: 'blue', ask: 'Add one',
        takesFromTarget: false,
        typeOf: () => undefined, preview: () => [],
      } as never);
      expect(model.owners.find((o) => o.self)?.selfHarm, 'adding to your own card is the normal move').to.eq(false);
    });

    it('does NOT mark when every candidate is yours — that is the card price', () => {
      const model = buildPlayedTargetModel({
        candidates: [{name: 'Birds'}] as never, players, viewerColor: 'blue', ask: 'Spend one',
        takesFromTarget: true,
        typeOf: () => undefined, preview: () => [],
      } as never);
      expect(model.owners).to.have.length(1);
      expect(model.owners[0].selfHarm, 'a forced self-cost is not a mistake to prevent').to.eq(false);
    });
  });

  /**
   * THE DIRECTION AXIS — `add` vs `remove`, published on the contract so every
   * host (and the paint under it) can say which way the resource moves.
   *
   * The old boolean `takesFromTarget` is the same fact under a narrower name,
   * so it must keep working byte-for-byte: both existing hosts derive it from
   * the sign of a step's amount, and a regression there would silently un-warn
   * every «выберите чужую карту» pick in the game.
   */
  describe('direction', () => {
    const players = [
      {color: 'blue', name: 'Me', tableau: [{name: 'Birds'}]},
      {color: 'red', name: 'Red', tableau: [{name: 'Ants'}]},
    ] as never;
    const cards = [{name: 'Birds'}, {name: 'Ants'}] as never;

    const build = (extra: Record<string, unknown>) => buildPlayedTargetModel({
      candidates: cards, players, viewerColor: 'blue', ask: '',
      typeOf: () => undefined, preview: () => [], ...extra,
    } as never);

    it('defaults to `add` — a host that says nothing is giving, not taking', () => {
      expect(build({}).contract.direction).to.eq('add');
      expect(build({}).owners.find((o) => o.self)?.selfHarm).to.eq(false);
    });

    it('the legacy boolean still means `remove` (no regression for the two composers)', () => {
      const model = build({takesFromTarget: true});
      expect(model.contract.direction).to.eq('remove');
      expect(model.owners.find((o) => o.self)?.selfHarm).to.eq(true);
    });

    it('an explicit direction drives the same self-harm rule', () => {
      const model = build({direction: 'remove'});
      expect(model.contract.direction).to.eq('remove');
      expect(model.owners.find((o) => o.self)?.selfHarm).to.eq(true);
      expect(build({direction: 'add'}).owners.find((o) => o.self)?.selfHarm).to.eq(false);
    });

    it('the explicit direction WINS over the legacy boolean', () => {
      expect(build({direction: 'add', takesFromTarget: true}).contract.direction).to.eq('add');
    });
  });

  /**
   * THE CARD BEING PLAYED HAS NO TABLEAU ROW YET — and is still a candidate.
   *
   * Titan Floating Launch-pad puts its own two floaters on any Jovian card and
   * IS one, so with nothing else in play the rules leave exactly one target:
   * itself. The model dropped it as «nobody's tableau claims this», so the
   * picker came up empty for a choice the printed rules plainly allow. It is
   * seated with the VIEWER — they are the one playing it — and marked
   * `source-card`, which is what renders the arrow HANDLE pointing at the card
   * already standing in the hero slot instead of a second copy of one object.
   */
  it('seats the card being played with the viewer, as the source-card handle', () => {
    const model = buildPlayedTargetModel({
      candidates: [{name: 'Titan Floating Launch-pad'}] as never,
      players: [
        {color: 'red', name: 'admin', tableau: []},
        {color: 'blue', name: 'victor', tableau: [{name: 'Pets'}]},
      ] as never,
      viewerColor: 'red',
      sourceCardName: 'Titan Floating Launch-pad' as never,
      ask: 'Add 2 floaters',
      typeOf: () => undefined,
      preview: () => [],
    } as never);
    expect(model.owners, 'the candidate is not dropped').to.have.length(1);
    expect(model.owners[0].self, 'and it belongs to the player playing it').to.eq(true);
    expect(model.owners[0].candidates[0].relation, 'rendered as the handle, not a second card')
      .to.eq('source-card');
  });


  describe('the model', () => {
    /**
     * THE CORE PROMISE: the step costs what the CHOICES cost, never what the
     * table costs. A player with a big tableau and two legal targets must
     * build a two-candidate model — that is what keeps this from being a
     * second «Разыграно».
     */
    it('carries ONLY the eligible candidates, never the tableau', () => {
      const m = build({
        candidates: ['Mars Hydro Turbines'],
        admin: ['Mars Hydro Turbines', 'Nuclear Zone', 'Ecoline', 'Tectonic Stress Power'],
      });
      expect(m.owners).to.have.length(1);
      expect(m.owners[0].candidates.map((c) => c.cardName)).to.deep.eq(['Mars Hydro Turbines']);
      // …while still telling the truth about how big that table really is.
      expect(m.owners[0].totalPlayed).to.eq(4);
      expect(m.contract.targetCount).to.eq(1);
    });

    /**
     * An owner with no eligible card is not an empty group and not a disabled
     * tab — they are ABSENT. That is why the component needs no knowledge that
     * a bot's tableau is usually off-limits.
     */
    it('omits owners with no candidates entirely (no empty groups, no dead tabs)', () => {
      const m = build({
        candidates: ['Mars Hydro Turbines', 'Tectonic Stress Power'],
        admin: ['Mars Hydro Turbines'],
        victor: ['Tectonic Stress Power'],
        bot: ['Nuclear Zone', 'Ecoline'],
      });
      expect(m.owners.map((o) => o.name)).to.deep.eq(['victor', 'admin']);
      expect(m.contract.ownerCount).to.eq(2);
    });

    it('puts OPPONENTS first and the viewer last — a self-target is deliberate', () => {
      const m = build({
        candidates: ['Mars Hydro Turbines', 'Tectonic Stress Power'],
        admin: ['Mars Hydro Turbines'],
        victor: ['Tectonic Stress Power'],
      });
      expect(m.owners[0].self).to.eq(false);
      expect(m.owners[1].self).to.eq(true);
      expect(m.contract.selfAllowed).to.eq(true);
      expect(m.contract.opponentsInvolved).to.eq(true);
    });

    it('keeps the PHYSICAL anchor and the injected preview on every candidate', () => {
      const m = build({candidates: ['Mars Hydro Turbines'], admin: ['Mars Hydro Turbines']});
      const c = m.owners[0].candidates[0];
      expect(c.slotKey).to.eq('Mars Hydro Turbines');
      expect(c.ownerId).to.eq('red');
      expect(c.preview[0].title).to.eq('Will be copied');
    });

    it('drops a candidate no tableau claims — this surface is ABOUT origin', () => {
      const m = build({candidates: ['Ghost Card'], admin: ['Mars Hydro Turbines']});
      expect(m.owners).to.have.length(0);
      expect(m.contract.targetCount).to.eq(0);
    });
  });

  /**
   * TR52 — «a card with 1 data is not a target: shown unavailable with its reason, never hidden». The step shows the
   * NEAR MISSES of a step that takes more than one; the ordinary empty / protected holders stay out as before.
   */
  describe('shown near misses (TR52)', () => {
    const data = (name: string, resources: number): CardModel => ({name, resources, disabledReason: 'Not enough resources on this card'} as unknown as CardModel);

    it('playedTargetShortfalls keeps only holders that HOLD the resource but fewer than the step takes', () => {
      const disabled = [data('Supercomputer', 1), data('Research Startups', 0)];
      const got = playedTargetShortfalls(disabled, -2, (c) => String(c.disabledReason));
      expect(got.map((b) => [b.model.name, b.have, b.need, b.reason])).to.deep.eq([['Supercomputer', 1, 2, 'Not enough resources on this card']]);
      expect(playedTargetShortfalls(disabled, -1, () => ''), 'a step taking ONE has no near miss').to.deep.eq([]);
      expect(playedTargetShortfalls(disabled, 2, () => ''), 'a GAIN has none').to.deep.eq([]);
      expect(playedTargetShortfalls(undefined, -2, () => '')).to.deep.eq([]);
    });

    it('an ADDING step with a floor (TR53 «a card that already has one») shows every holder below it, empty ones included', () => {
      const disabled = [data('Data Vault', 0), data('Supercomputer', 0)];
      const got = playedTargetShortfalls(disabled, 1, (c) => String(c.disabledReason), 1);
      expect(got.map((b) => [b.model.name, b.have, b.need])).to.deep.eq([['Data Vault', 0, 1], ['Supercomputer', 0, 1]]);
      expect(playedTargetShortfalls(disabled, 1, () => ''), 'no floor — an ordinary gain has no near miss').to.deep.eq([]);
      expect(playedTargetShortfalls(disabled, 1, () => '', 0)).to.deep.eq([]);
    });

    it('a near miss stands in its owner\'s group, after the takeable ones, never counted as a target', () => {
      const m = buildPlayedTargetModel({
        candidates: [card('Predators')],
        blocked: [{model: card('Mars Hydro Turbines'), reason: 'Not enough', have: 1, need: 2}],
        players: [{name: 'victor', color: 'blue', tableau: [{name: 'Mars Hydro Turbines'}, {name: 'Predators'}]}],
        viewerColor: 'red',
        ask: '',
        typeOf: (n) => TYPES[n],
        preview: () => [{key: 'x', title: 't', entity: 'target', impacts: [{label: 'x'}]}],
      });
      expect(m.owners[0].candidates.map((c) => [c.cardName, c.blocked?.have ?? null])).to.deep.eq([['Predators', null], ['Mars Hydro Turbines', 1]]);
      expect(m.contract.targetCount, 'a near miss is not a target').to.eq(1);
      expect(m.owners[0].candidates[1].preview, 'it previews no move it cannot make').to.deep.eq([]);
    });

    it('a group with ONLY near misses stands after every group that has a target — the cursor starts on a takeable card', () => {
      const m = buildPlayedTargetModel({
        candidates: [card('Predators')],
        blocked: [{model: card('Mars Hydro Turbines'), reason: 'Not enough', have: 1, need: 2}],
        players: [
          {name: 'admin', color: 'red', tableau: [{name: 'Predators'}]},
          {name: 'victor', color: 'blue', tableau: [{name: 'Mars Hydro Turbines'}]},
        ],
        viewerColor: 'red',
        ask: '',
        typeOf: (n) => TYPES[n],
        preview: () => [],
      });
      expect(m.owners.map((o) => o.id), 'the viewer\'s takeable group first, the rival\'s near miss after').to.deep.eq(['red', 'blue']);
    });
  });

  describe('categories', () => {
    it('emits only categories that HAVE candidates, in tableau order', () => {
      const m = build({
        candidates: ['Tectonic Stress Power', 'Mars Hydro Turbines'],
        admin: ['Tectonic Stress Power', 'Mars Hydro Turbines'],
      });
      const sections = playedTargetSections(m.owners[0]);
      expect(sections.map((s) => s.category)).to.deep.eq(['active', 'automated']);
      expect(sections.every((s) => s.candidates.length > 0)).to.eq(true);
    });

    /** One block → the rail would repeat what the contract and the cards
     *  already say, and spend the surface's scarcest dimension doing it. */
    it('suppresses the category rail when there is only ONE block', () => {
      const one = build({candidates: ['Mars Hydro Turbines'], admin: ['Mars Hydro Turbines']});
      expect(playedTargetShowsCategoryRails(playedTargetSections(one.owners[0]))).to.eq(false);
      const two = build({
        candidates: ['Tectonic Stress Power', 'Mars Hydro Turbines'],
        admin: ['Tectonic Stress Power', 'Mars Hydro Turbines'],
      });
      expect(playedTargetShowsCategoryRails(playedTargetSections(two.owners[0]))).to.eq(true);
    });
  });

  describe('owner presentation', () => {
    const owners = (a: number, b: number): ReadonlyArray<PlayedTargetOwner> => [
      {id: 'blue', name: 'victor', color: 'blue', self: false, selfHarm: false, totalPlayed: 9, candidates: new Array(a).fill(0).map((_x, i) => ({cardName: `A${i}` as CardName, category: 'active', relation: 'external-card', ownerId: 'blue', slotKey: `A${i}`, preview: [], model: card(`A${i}`)}))},
      {id: 'red', name: 'admin', color: 'red', self: true, selfHarm: false, totalPlayed: 4, candidates: new Array(b).fill(0).map((_x, i) => ({cardName: `B${i}` as CardName, category: 'active', relation: 'external-card', ownerId: 'red', slotKey: `B${i}`, preview: [], model: card(`B${i}`)}))},
    ];

    it('splits TWO owners when the band genuinely affords two readable columns', () => {
      expect(planPlayedTargetLayout({owners: owners(2, 2), availW: 1400, ui: 1, handheld: false}).mode).to.eq('split');
    });

    /** The Deck's band has no width to halve — tabs, always. */
    it('never splits on the Deck', () => {
      expect(planPlayedTargetLayout({owners: owners(2, 2), availW: 1400, ui: 1, handheld: true}).mode).to.eq('tabs');
    });

    it('never splits for one owner or for more than two — three owners stand as BANDS of one zone', () => {
      expect(planPlayedTargetLayout({owners: owners(3, 0).slice(0, 1), availW: 1600, ui: 1, handheld: false}).mode).to.eq('tabs');
      const three = [...owners(2, 2), {id: 'green', name: 'Bot', color: 'green', self: false, selfHarm: false, totalPlayed: 3, candidates: owners(1, 0)[0].candidates}];
      // «ЦЕЛЬ НА СТОЛЕ — ОДНА ЗОНА» (the owner, 2026-10-28): every group on screen, never one tab at a time on the TV.
      expect(planPlayedTargetLayout({owners: three, availW: 1600, ui: 1, handheld: false}).mode).to.eq('board');
      expect(planPlayedTargetLayout({owners: three, availW: 1600, ui: 1, handheld: true}).mode, 'the Deck keeps its tabs').to.eq('tabs');
    });

    /**
     * The decision is a SPACE BUDGET, not a count check: two owners on a
     * narrow band, or two owners with too many candidates each, produce two
     * cramped grids — worse than one comfortable group.
     */
    it('falls back to BANDS (every group still on screen) when splitting would shrink the cards', () => {
      expect(planPlayedTargetLayout({owners: owners(2, 2), availW: 420, ui: 1, handheld: false}).mode).to.eq('board');
      expect(planPlayedTargetLayout({owners: owners(8, 8), availW: 1600, ui: 1, handheld: false}).mode).to.eq('board');
    });

    it('BANDS share the height: each band is sized for its own cards, never one band for all', () => {
      const three = [...owners(4, 4), {id: 'green', name: 'Bot', color: 'green', self: false, selfHarm: false, totalPlayed: 3, candidates: owners(4, 0)[0].candidates}];
      const board = planPlayedTargetSizing({owners: three, mode: 'board', availW: 1600, availH: 900, ui: 1, handheld: false});
      const tab = planPlayedTargetSizing({owners: three, mode: 'tabs', availW: 1600, availH: 900, ui: 1, handheld: false});
      expect(board.cardZoom, 'three bands in one height draw smaller cards than one tab').to.be.lessThan(tab.cardZoom);
      expect(board.overflows, 'four cards a band fit three bands of 900').to.eq(false);
    });

    it('ALWAYS bands (the owner, B2): a wide, short host shrinks the cards or scrolls honestly — never a row of groups', () => {
      const three = [...owners(2, 2), {id: 'green', name: 'Bot', color: 'green', self: false, selfHarm: false, totalPlayed: 0, candidates: owners(1, 0)[0].candidates}];
      const short = planPlayedTargetSizing({owners: three, mode: 'board', availW: 2100, availH: 520, ui: 1, handheld: false});
      const tall = planPlayedTargetSizing({owners: three, mode: 'board', availW: 2100, availH: 1800, ui: 1, handheld: false});
      expect(short.cardZoom, 'the short host draws the bands smaller (or at the floor)').to.be.at.most(tall.cardZoom);
    });

    it('is deterministic for a given model + viewport', () => {
      const a = planPlayedTargetLayout({owners: owners(2, 2), availW: 1400, ui: 1, handheld: false});
      const b = planPlayedTargetLayout({owners: owners(2, 2), availW: 1400, ui: 1, handheld: false});
      expect(a).to.deep.eq(b);
    });
  });

  describe('navigation', () => {
    const m = build({
      candidates: ['Tectonic Stress Power', 'Mars Hydro Turbines', 'Predators'],
      admin: ['Mars Hydro Turbines', 'Predators'],
      victor: ['Tectonic Stress Power'],
    });
    const owners = m.owners; // [victor(1), admin(2)]

    it('moves inside an owner group and holds at its edges', () => {
      const start = {ownerId: 'red', index: 0};
      expect(stepPlayedTargetFocus(start, 'right', owners, TABS).index).to.eq(1);
      expect(stepPlayedTargetFocus({ownerId: 'red', index: 1}, 'right', owners, TABS).index).to.eq(1);
      expect(stepPlayedTargetFocus(start, 'left', owners, TABS)).to.deep.eq(start);
    });

    /** In SPLIT the groups are spatial neighbours, so the cursor crosses the
     *  gap horizontally — never an index-based teleport. */
    it('crosses between owner groups in SPLIT mode, and never in TABS', () => {
      const leftEdge = {ownerId: 'blue', index: 0};
      expect(stepPlayedTargetFocus(leftEdge, 'right', owners, LAYOUT).ownerId).to.eq('red');
      expect(stepPlayedTargetFocus(leftEdge, 'right', owners, TABS).ownerId).to.eq('blue');
      const back = stepPlayedTargetFocus({ownerId: 'red', index: 0}, 'left', owners, LAYOUT);
      expect(back.ownerId).to.eq('blue');
    });

    it('LB/RB cycles owners in tabbed mode, wrapping both ways', () => {
      expect(stepPlayedTargetOwner('blue', 1, owners)).to.eq('red');
      expect(stepPlayedTargetOwner('red', 1, owners)).to.eq('blue');
      expect(stepPlayedTargetOwner('blue', -1, owners)).to.eq('red');
    });

    it('finds and reads a candidate by name (the «restore my target» path)', () => {
      const focus = findPlayedTargetFocus('Predators', owners);
      expect(focus).to.not.eq(undefined);
      expect(playedTargetAt(focus, owners)?.cardName).to.eq('Predators');
      expect(findPlayedTargetFocus('Nuclear Zone', owners)).to.eq(undefined);
    });
  });

  describe('stale state', () => {
    const m = build({candidates: ['Mars Hydro Turbines'], admin: ['Mars Hydro Turbines']});
    const result = playedTargetResultOf(m.owners[0].candidates[0], m.owners, 'v1');

    it('the result carries the physical origin, not just a name', () => {
      expect(result.slotKey).to.eq('Mars Hydro Turbines');
      expect(result.ownerName).to.eq('admin');
      expect(result.self).to.eq(true);
      expect(result.category).to.eq('active');
      expect(result.preview).to.have.length(1);
    });

    /** A target that disappeared, or a game state that moved, must never be
     *  silently confirmable. */
    it('a remembered target dies with its game-state version OR with its card', () => {
      expect(playedTargetResultLive(result, m.owners, 'v1')).to.eq(true);
      expect(playedTargetResultLive(result, m.owners, 'v2')).to.eq(false);
      const without = build({candidates: ['Predators'], admin: ['Predators']});
      expect(playedTargetResultLive(result, without.owners, 'v1')).to.eq(false);
    });

    it('re-seats a focus onto the nearest surviving candidate', () => {
      const shrunk = build({candidates: ['Mars Hydro Turbines'], admin: ['Mars Hydro Turbines']});
      const reseated = reseatPlayedTargetFocus({ownerId: 'red', index: 7}, shrunk.owners);
      expect(reseated).to.deep.eq({ownerId: 'red', index: 0});
      expect(reseatPlayedTargetFocus({ownerId: 'gone', index: 3}, shrunk.owners)?.ownerId).to.eq('red');
      expect(reseatPlayedTargetFocus({ownerId: 'red', index: 0}, [])).to.eq(undefined);
    });
  });

  /**
   * ONE derivation behind the focus rail, the answered summary and (through the
   * host's fold) the Result. Three UI places computing "what does this card
   * give me" three times is how a screen ends up saying the same thing in three
   * slightly different ways — which is exactly what the rail did.
   */
  describe('quick impacts — the ONE-LINE reading', () => {
    const sections: ReadonlyArray<PlayedTargetPreviewSection> = [
      {key: 'copy', title: 'Will be copied', entity: 'player',
        impacts: [{label: 'Titanium production', icon: 'titanium', amount: 1}]},
      {key: 'src', title: '', entity: 'source', impacts: [], note: 'The source card stays unchanged'},
      {key: 'res', title: 'Target card', entity: 'target',
        impacts: [{label: 'Resources on this card', from: 4, to: 3}]},
    ];

    /** The rail is one line. A section TITLE next to the very chip that states
     *  the fact, plus a note restating it in prose, is three readings of one
     *  thing — so the flattening drops both by construction. */
    it('drops section titles and notes, and keeps WHAT the change happens to', () => {
      const quick = playedTargetQuickImpacts(sections);
      expect(quick.map((i) => i.label))
        .to.deep.eq(['Titanium production', 'Resources on this card']);
      expect(quick.map((i) => i.entity)).to.deep.eq(['player', 'target']);
      expect(quick.every((i) => !('title' in i) && !('note' in i))).to.eq(true);
    });

    /** A note-only section (the «источник не изменится» clarifier) contributes
     *  nothing to a line whose job is the delta. */
    it('emits nothing for a section that carries no impact', () => {
      expect(playedTargetQuickImpacts([sections[1]])).to.have.length(0);
      expect(playedTargetQuickImpacts([])).to.have.length(0);
    });

    it('keeps both delta shapes intact — before→after and a bare amount', () => {
      const quick = playedTargetQuickImpacts(sections);
      expect(quick[0].amount).to.eq(1);
      expect(quick[1].from).to.eq(4);
      expect(quick[1].to).to.eq(3);
    });

    /** Keys are stable and unique so the rail can re-render on a focus move
     *  without remounting chips (a remount is a blink at 4K). */
    it('gives every impact a stable unique key', () => {
      const keys = playedTargetQuickImpacts(sections).map((i) => i.key);
      expect(new Set(keys).size).to.eq(keys.length);
      expect(playedTargetQuickImpacts(sections).map((i) => i.key)).to.deep.eq(keys);
    });

    it('the rail cap is a real bound the host can honour', () => {
      expect(PLAYED_TARGET_RAIL_IMPACT_CAP).to.be.greaterThan(0);
    });
  });

  /**
   * THE GOLD «0». Every candidate used to wear its `model.resources`, so
   * Industrial Robots' building cards each showed a zero that is true, has no
   * bearing on the choice, and reads as a cost.
   */
  describe('resource overlays — context-driven, never inferred', () => {
    it('carries NO resource context unless the host supplies one', () => {
      const m = build({candidates: ['Mars Hydro Turbines'], admin: ['Mars Hydro Turbines']});
      expect(m.owners[0].candidates[0].resourceContext).to.eq(undefined);
      expect(playedTargetShowsResource(undefined)).to.eq(false);
    });

    it('shows an explicit context, and hides a zero unless it was asked for', () => {
      expect(playedTargetShowsResource({icon: 'animals', count: 4})).to.eq(true);
      expect(playedTargetShowsResource({icon: 'animals', count: 0})).to.eq(false);
      expect(playedTargetShowsResource({icon: 'animals', count: 0, showZero: true})).to.eq(true);
    });

    it('passes the host\'s context through onto the candidate', () => {
      const m = build({
        candidates: ['Predators'], admin: ['Predators'],
        resourceContext: () => ({icon: 'animals', count: 4}),
      });
      expect(m.owners[0].candidates[0].resourceContext).to.deep.eq({icon: 'animals', count: 4});
    });
  });

  /**
   * «Доступных целей: 2», «ДОСТУПНО 2» and «АКТИВНЫЕ 1 · АВТОМАТИЧЕСКИЕ 1» were
   * three statements of one count, each read as if it might mean something the
   * others did not.
   */
  describe('count suppression', () => {
    it('drops the owner bar\'s eligible count when there is only ONE owner', () => {
      const one = build({candidates: ['Mars Hydro Turbines'], admin: ['Mars Hydro Turbines']});
      expect(playedTargetShowsOwnerTargetCount(one.owners)).to.eq(false);
    });

    /** With several owners the number stops repeating the total and starts
     *  answering «where are they» — so it comes back. */
    it('brings it back when the count answers a question the total cannot', () => {
      const two = build({
        candidates: ['Mars Hydro Turbines', 'Tectonic Stress Power'],
        admin: ['Mars Hydro Turbines'],
        victor: ['Tectonic Stress Power'],
      });
      expect(playedTargetShowsOwnerTargetCount(two.owners)).to.eq(true);
    });
  });

  /**
   * SIZE IS A MEASUREMENT, NOT A PROFILE CONSTANT. The first cut drew a
   * two-card choice at the size a ten-card choice needs, because the zoom came
   * from a per-profile CSS ladder.
   */
  describe('sizing — the surface is spent on the cards that exist', () => {
    const owner = (n: number, cats: ReadonlyArray<string> = ['active']): PlayedTargetOwner => ({
      id: 'red', name: 'admin', color: 'red', self: true, selfHarm: false, totalPlayed: 12,
      candidates: new Array(n).fill(0).map((_x, i) => ({
        cardName: `C${i}` as CardName,
        category: cats[i % cats.length] as PlayedTargetOwner['candidates'][number]['category'],
        relation: 'external-card', ownerId: 'red', slotKey: `C${i}`, preview: [], model: card(`C${i}`),
      })),
    });
    const plan = (o: PlayedTargetOwner, availW = 1600, availH = 800) =>
      planPlayedTargetSizing({owners: [o], mode: 'tabs', availW, availH, ui: 1, handheld: false});

    // THE ROW CAP (the owner, 2026-11-02 — eight holders in one line read as a strip of stamps).
    it('lays eight candidates out in ROWS of at most PLAYED_TARGET_MAX_PER_ROW when the band holds a second row', () => {
      const sized = plan(owner(8), 1600, 900);
      expect(sized.perRow, 'never a frieze of eight').to.be.at.most(PLAYED_TARGET_MAX_PER_ROW);
      expect(sized.rows).to.be.greaterThan(1);
    });

    it('a band too short for a readable second row PAGES the set (never a frieze past the cap, never a shrink)', () => {
      const sized = plan(owner(8), 2400, 300);
      expect(sized.rows, 'one row a page').to.eq(1);
      expect(sized.pageSize, 'eight in pages').to.be.lessThan(8);
      expect(sized.perRow).to.be.at.most(PLAYED_TARGET_MAX_PER_ROW);
    });

    // Within the regime of ROWS a taller band never draws smaller cards. The switch from the frieze to the rows is a
    // deliberate step DOWN in size (the owner's call: a composition of rows over a strip of stamps) — once, at the band
    // where a capped shape first reaches the comfortable size; past it the cards grow with the band again.
    it('the cap is monotonic within its rows: a taller band never draws smaller cards', () => {
      let last = 0;
      for (let h = 600; h <= 1400; h += 40) {
        const zoom = plan(owner(8), 1800, h).cardZoom;
        expect(zoom, `at ${h}px`).to.be.at.least(last - 1e-9);
        last = zoom;
      }
    });

    it('gives FEWER candidates BIGGER cards — the whole point', () => {
      const two = plan(owner(2)).cardZoom;
      const eight = plan(owner(8)).cardZoom;
      expect(two).to.be.greaterThan(eight);
    });

    /**
     * THE MONOTONIC INVARIANT — `size(1) ≥ size(2) ≥ size(3+)`.
     *
     * It shipped INVERTED: a lone candidate came out visibly SMALLER than each
     * of a pair, which read as a compact fallback for the single case. The
     * cause was not this function (its constraints are strictly tighter with
     * more cards, so the ordering holds by construction) — it was the vertical
     * budget it was fed, measured off a content-sized box that one stacked
     * block made shorter than two. Pinning the ordering here means a future
     * budget mistake fails a test instead of a screenshot.
     */
    it('never draws FEWER candidates SMALLER — at any box, on any profile', () => {
      for (const handheld of [false, true]) {
        for (const [w, h] of [[1600, 800], [1100, 620], [900, 420], [2600, 1400]]) {
          const sizes = [1, 2, 3, 5, 9].map((n) => planPlayedTargetSizing({
            owners: [owner(n)], mode: 'tabs', availW: w, availH: h, ui: 1, handheld,
          }).cardZoom);
          for (let i = 1; i < sizes.length; i++) {
            expect(sizes[i], `${w}x${h} handheld=${handheld}: ${sizes.join(' ')}`)
              .to.be.at.most(sizes[i - 1] + 1e-9);
          }
        }
      }
    });

    /** A lone target is a confident card, not a stamp adrift in empty space —
     *  it takes its own (higher) ceiling, still short of the source card. */
    it('gives a LONE candidate its own, larger ceiling', () => {
      const one = plan(owner(1)).cardZoom;
      const two = plan(owner(2)).cardZoom;
      expect(one).to.be.greaterThan(two);
      expect(one).to.be.closeTo(1.12, 0.03);
      // …and still visibly under the source card's own 1.24·ui: the target is
      // never the subject of the screen.
      expect(one).to.be.lessThan(1.24);
    });

    /** A candidate never out-sizes the SOURCE card (`1.24·ui`): the source is
     *  the subject of the screen, not a rival. */
    it('never exceeds the ceiling, however much room there is', () => {
      expect(plan(owner(2), 6000, 4000).cardZoom).to.be.at.most(1);
      expect(plan(owner(1), 6000, 4000).cardZoom).to.be.at.most(1.12);
    });

    /**
     * The category rail is SUPPRESSED for a single block — and suppressing a
     * label must not shrink a card. (It would be an easy accident: the rail's
     * height is an input to the fit, so a branch that kept reserving it while
     * hiding it, or a "one category → compact" shortcut, would both show up
     * here.)
     */
    it('a single category does not cost the card any size', () => {
      const oneCat = plan(owner(4, ['active'])).cardZoom;
      const twoCat = plan(owner(4, ['active', 'automated'])).cardZoom;
      expect(oneCat).to.be.at.least(twoCat);
    });

    /**
     * TARGET LOCK IS PAINT-ONLY. The sizing has no notion of a selected card at
     * all — which is the point: re-entering through «Изменить выбор» with a
     * target already locked must land on exactly the geometry the first entry
     * had, or the card would appear to resize when it was merely remembered.
     */
    it('is identical on a repeated entry with a target already chosen', () => {
      const first = plan(owner(2, ['active', 'automated']));
      const again = plan(owner(2, ['active', 'automated']));
      expect(again).to.deep.eq(first);
      expect(plan(owner(1))).to.deep.eq(plan(owner(1)));
    });

    /** Two categories and a wide band: the blocks stand side by side, which is
     *  the arrangement that spends the width the complaint was about. */
    it('stands category blocks SIDE BY SIDE when that buys bigger cards', () => {
      const s = plan(owner(2, ['active', 'automated']));
      expect(s.sectionFlow).to.eq('columns');
      expect(s.sectionColumns).to.eq(2);
    });

    it('stacks them when there is only one block to lay out', () => {
      expect(plan(owner(2, ['active'])).sectionFlow).to.eq('rows');
      expect(plan(owner(2, ['active'])).sectionColumns).to.eq(1);
    });

    /**
     * A narrow band cannot hold both categories side by side, so the grid gets
     * DEEPER — the same cards over more rows — rather than cramming them into
     * a width that would make them unreadable. (Under the old model this was
     * expressed as a «flow» flag; the row count is the honest carrier, because
     * it is the thing that actually changes.)
     */
    it('deepens the grid on a band too narrow to lay the set out flat', () => {
      // FOUR cards in ONE category: on a wide band they share a row; on a
      // narrow one a second row HALVES the column count, which buys a bigger
      // card than cramming four across — so the solver takes it. (Two cards in
      // two categories cannot benefit: one card is always one column, so no
      // number of rows reduces the width they need.)
      const wide = plan(owner(4, ['active']), 1600, 900);
      const narrow = plan(owner(4, ['active']), 420, 900);
      expect(wide.rows).to.eq(1);
      expect(narrow.rows).to.be.greaterThan(wide.rows);
      expect(narrow.overflows, 'and it still fits — deeper, not scrolled').to.eq(false);
    });

    /** A tab switch that re-sized the cards would be a layout jump — so the
     *  size is solved against EVERY owner, not just the visible one. */
    it('sizes tabs against the busiest owner so switching never resizes', () => {
      const quiet: PlayedTargetOwner = {...owner(1), id: 'blue', name: 'victor', color: 'blue', self: false};
      const busy = owner(9);
      const both = planPlayedTargetSizing({owners: [quiet, busy], mode: 'tabs', availW: 1600, availH: 800, ui: 1, handheld: false});
      const busyAlone = plan(busy);
      expect(both.cardZoom).to.be.closeTo(busyAlone.cardZoom, 0.001);
    });

    it('scales the whole ladder with the TV rem factor', () => {
      const at1 = planPlayedTargetSizing({owners: [owner(2)], mode: 'tabs', availW: 1600, availH: 800, ui: 1, handheld: false});
      const at2 = planPlayedTargetSizing({owners: [owner(2)], mode: 'tabs', availW: 3200, availH: 1600, ui: 2, handheld: false});
      expect(at2.cardZoom).to.be.greaterThan(at1.cardZoom);
    });

    /** The Deck's ceiling is its own — its band has neither the width nor the
     *  viewing distance for a couch-sized face. */
    it('keeps the Deck under its own ceiling', () => {
      const s = planPlayedTargetSizing({owners: [owner(2)], mode: 'tabs', availW: 900, availH: 420, ui: 1, handheld: true});
      expect(s.cardZoom).to.be.at.most(0.6);
    });

    /**
     * The gap is the LARGER of a readable minimum and the focused card's own
     * clearance, so a ring can never grow over its neighbour at any size. At
     * today's deliberately tiny emphasis the minimum wins every time — the
     * clearance term is what keeps that true if the emphasis is ever raised,
     * rather than turning into a silent overlap nobody re-checked.
     */
    it('always clears the focused card\'s overhang, at every size and scale', () => {
      for (const ui of [1, 2]) {
        for (const n of [1, 2, 4, 9]) {
          const s = planPlayedTargetSizing({
            owners: [owner(n)], mode: 'tabs', availW: 1600 * ui, availH: 800 * ui, ui, handheld: false,
          });
          const overhang = 320 * s.cardZoom * (PLAYED_TARGET_FOCUS_SCALE - 1) / 2;
          expect(s.gapPx, `n=${n} ui=${ui}`).to.be.at.least(overhang);
          expect(s.gapPx, `n=${n} ui=${ui}`).to.be.at.least(11 * ui);
        }
      }
    });

    /**
     * …and UPWARD (PL-170). The sides were safe and the top was a constant `.3rem`:
     * a solo 4K card's focus growth plus its lift and ring climbed into the owner's
     * name above it. The headroom clears the drawn card's rise (half its height's
     * growth + the de-zoomed lift 4.4 + ring 3.2 rem-px) at every size and scale, and
     * the room it takes is room the cards do not get — a solved card plus its
     * headroom never exceeds the box the solver was handed.
     */
    it('always clears the focused card\'s RISE above the first row, and pays for it out of the cards', () => {
      for (const ui of [1, 2]) {
        for (const n of [1, 2, 4, 9]) {
          const availH = 800 * ui;
          const s = planPlayedTargetSizing({
            owners: [owner(n)], mode: 'tabs', availW: 1600 * ui, availH, ui, handheld: false,
          });
          const cardH = 460 * s.cardZoom;
          const rise = cardH * (PLAYED_TARGET_FOCUS_SCALE - 1) / 2 + 7.6 * ui;
          expect(s.headroomPx, `n=${n} ui=${ui}`).to.be.at.least(rise);
          expect(s.headroomPx, `n=${n} ui=${ui} — never below the stylesheet's .3rem`).to.be.at.least(6 * ui);
          if (!s.overflows) {
            const used = s.rows * cardH + (s.rows - 1) * s.gapPx + s.headroomPx;
            expect(used, `n=${n} ui=${ui}: the cards and their headroom fit the box`).to.be.at.most(availH);
          }
        }
      }
    });

    /** Honest failure: it says the zone must scroll rather than shrinking the
     *  cards past legibility. */
    it('reports overflow instead of shrinking past the floor', () => {
      const s = planPlayedTargetSizing({owners: [owner(40)], mode: 'tabs', availW: 300, availH: 200, ui: 1, handheld: false});
      expect(s.overflows).to.eq(true);
      expect(s.cardZoom).to.be.at.least(0.3);
    });

    it('is deterministic for a given model + box', () => {
      expect(plan(owner(3))).to.deep.eq(plan(owner(3)));
    });

    /**
     * A TAG THAT SAYS TWO THINGS READS ON TWO LINES (TR56): seven mech holders at 4K cut «[мех] 2 → 3 · [M€] +5
     * [Космос]» to the card's width. The count and its consequence stack, and the solver reserves the second line
     * out of the cards — a height-bound zone gives the cards no more than it did with one line.
     */
    it('a tag with a lead AND a consequence stacks; the two lines are paid out of the cards', () => {
      expect(playedTargetTagStacked({lead: {icon: 'mech', text: '2 → 3'}, icon: 'megacredits', text: '+5', tone: 'gain'})).to.eq(true);
      expect(playedTargetTagStacked({lead: {text: '0 → 6'}, icon: 'cards', text: '', reached: true, tone: 'opens'})).to.eq(true);
      expect(playedTargetTagStacked({icon: 'floater', text: '0 → 6', tone: 'static'}), 'the count alone is one line').to.eq(false);
      expect(playedTargetTagStacked(undefined)).to.eq(false);
      for (const n of [1, 3, 7]) {
        const box = {owners: [owner(n)], mode: 'tabs' as const, availW: 1600, availH: 600, ui: 1, handheld: false, tags: true};
        const one = planPlayedTargetSizing({...box, tagLines: 1});
        const two = planPlayedTargetSizing({...box, tagLines: 2});
        expect(two.cardZoom, `n=${n}`).to.be.at.most(one.cardZoom);
        if (!two.overflows) {
          const used = two.rows * 460 * two.cardZoom + (two.rows - 1) * two.gapPx + two.headroomPx + two.rows * 54;
          expect(used, `n=${n}: the cards, their headroom and two tag lines per row fit the box`).to.be.at.most(600 + 1);
        }
      }
    });

    it('answers safely for an empty model', () => {
      const s = planPlayedTargetSizing({owners: [], mode: 'tabs', availW: 1600, availH: 800, ui: 1, handheld: false});
      expect(s.perRow).to.eq(1);
      expect(s.overflows).to.eq(false);
    });
  });

  /**
   * THE REPORTED DEFECT. Two candidates in two category blocks sit one ABOVE
   * the other, but the index walk assumed one uniform grid with `perRow: 3` —
   * so Down did nothing and Right moved between cards the player sees stacked.
   * Direction is now resolved against the measured boxes.
   */
  describe('geometry navigation — by where the cards ARE', () => {
    /** ACTIVE over AUTOMATED, one card each: the exact reported layout. */
    const stacked: ReadonlyArray<PlayedTargetCell> = [cell('red', 0, 100, 100), cell('red', 1, 100, 460)];

    it('moves DOWN and UP through a vertical layout (the reported bug)', () => {
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'down', stacked))
        .to.deep.eq({ownerId: 'red', index: 1});
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 1}, 'up', stacked))
        .to.deep.eq({ownerId: 'red', index: 0});
    });

    /** …and Left/Right do NOTHING there, because nothing lies that way. An
     *  edge holds; it never wraps and never teleports to an array neighbour. */
    it('holds Left/Right when the layout is vertical', () => {
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'right', stacked)).to.eq(undefined);
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'left', stacked)).to.eq(undefined);
    });

    /** The same model laid out horizontally navigates horizontally — with no
     *  change anywhere but the rects. That is what "geometry-aware" buys. */
    it('moves LEFT and RIGHT through a horizontal layout', () => {
      const side: ReadonlyArray<PlayedTargetCell> = [cell('red', 0, 100, 100), cell('red', 1, 400, 100)];
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'right', side))
        .to.deep.eq({ownerId: 'red', index: 1});
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 1}, 'left', side))
        .to.deep.eq({ownerId: 'red', index: 0});
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'down', side)).to.eq(undefined);
    });

    /** Category blocks side by side: crossing between them is a horizontal
     *  move, and the row it lands on is the one the eye is already on. */
    it('crosses between CATEGORY blocks by geometry', () => {
      const cols: ReadonlyArray<PlayedTargetCell> = [
        cell('red', 0, 100, 100), cell('red', 1, 100, 420), // «Активные» column
        cell('red', 2, 500, 100), cell('red', 3, 500, 420), // «Автоматические»
      ];
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 1}, 'right', cols))
        .to.deep.eq({ownerId: 'red', index: 3});
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 3}, 'left', cols))
        .to.deep.eq({ownerId: 'red', index: 1});
    });

    /** SPLIT owners are spatial neighbours, so the cursor crosses the gap the
     *  way the eye does — never by array order. */
    it('crosses between SPLIT owner groups by geometry, symmetrically', () => {
      const split: ReadonlyArray<PlayedTargetCell> = [
        cell('blue', 0, 100, 100), cell('blue', 1, 340, 100),
        cell('red', 0, 900, 100),
      ];
      expect(stepPlayedTargetFocusAt({ownerId: 'blue', index: 1}, 'right', split))
        .to.deep.eq({ownerId: 'red', index: 0});
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'left', split))
        .to.deep.eq({ownerId: 'blue', index: 1});
    });

    /** In TABS only one group is on screen, so its cells are the only ones
     *  published — the horizontal edges hold and LB/RB stay the ONLY owner
     *  axis. No second, silent way to change tab. */
    it('cannot leave the visible owner in tabbed mode', () => {
      const oneTab: ReadonlyArray<PlayedTargetCell> = [cell('red', 0, 100, 100), cell('red', 1, 400, 100)];
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 1}, 'right', oneTab)).to.eq(undefined);
    });

    /**
     * A wrapped grid's LAST ROW is short. Down from a column that has nothing
     * directly beneath it reaches the nearest card of the row below rather than
     * stranding the cursor — a short last row must stay reachable from every
     * column above it. What it never does is slide sideways WITHIN a row.
     */
    it('reaches a short last row from any column above it', () => {
      const ragged: ReadonlyArray<PlayedTargetCell> = [
        cell('red', 0, 100, 100), cell('red', 1, 340, 100), cell('red', 2, 580, 100),
        cell('red', 3, 100, 420),
      ];
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'down', ragged))
        .to.deep.eq({ownerId: 'red', index: 3});
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 2}, 'down', ragged))
        .to.deep.eq({ownerId: 'red', index: 3});
      // …and the row below is the FLOOR: there is nothing under it.
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 3}, 'down', ragged)).to.eq(undefined);
    });

    /** No geometry, or a focus the map does not know → the caller must fall
     *  back to the index walk rather than moving somewhere arbitrary. */
    it('declines when it has nothing to answer with', () => {
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'down', [])).to.eq(undefined);
      expect(stepPlayedTargetFocusAt({ownerId: 'gone', index: 0}, 'down', stacked)).to.eq(undefined);
      expect(stepPlayedTargetFocusAt({ownerId: 'red', index: 0}, 'down', [cell('red', 0, 100, 100)]))
        .to.eq(undefined);
    });
  });
});

describe('playChoiceMode — routing a played-card target to the embedded step', () => {
  const choice = (cards: ReadonlyArray<string>, max = 1): any => ({
    id: 's0', scope: 'step', index: 0, kind: 'card',
    input: {type: 'card', cards: cards.map((n) => ({name: n})), max, min: 1},
  });
  const set = (...n: ReadonlyArray<string>) => new Set<string>(n);

  /** The case this migration exists for: candidates on the table, but not all
   *  on the viewer's own — it used to fall through to a generic text list. */
  it('routes a MIXED-owner played-card pick to the embedded step', () => {
    expect(playChoiceMode(choice(['Mine', 'Theirs']), set(), set('Mine', 'Theirs')))
      .to.eq('playedTarget');
  });

  /**
   * THE REGRESSION THIS ORDERING FIXES. «Промышленные роботы»
   * (RoboticWorkforce) duplicates the production of one of the player's OWN
   * buildings — so an own-table-first check sent the flagship case straight
   * back to the old lift-out-of-the-tableau surface and the new step never
   * appeared. The boundary is the CAPABILITY (point at a played card), never
   * the owner.
   */
  it('routes an OWN-table SINGLE pick to the embedded step too', () => {
    expect(playChoiceMode(choice(['Mine']), set(), set('Mine', 'Theirs')))
      .to.eq('playedTarget');
  });

  /**
   * THE MIGRATION IS COMPLETE. Both composers descend into the embedded step,
   * so `tableauPick` has no caller left and is DELETED — there is no shape of
   * either flow that can reach the old lift-out-of-the-tableau surface, because
   * that surface no longer accepts a decision at all.
   */
  it('leaves NO shape on the old tableau surface — single OR multi', () => {
    const played = set('Mine', 'Mine2');
    expect(playChoiceMode(choice(['Mine']), set(), played)).to.eq('playedTarget');
    expect(playChoiceMode(choice(['Mine', 'Mine2'], 2), set(), played)).to.eq('playedTarget');
  });

  it('never claims a hand pick, and never candidates it cannot place', () => {
    expect(playChoiceMode(choice(['InHand']), set('InHand'), set('InHand'))).to.eq('handPick');
    // A candidate on nobody's table (an SRR-hosted card) has no physical
    // origin to show, and this surface is ABOUT origin — the honest follow-up.
    expect(playChoiceMode(choice(['Mine', 'Hosted'], 3), set(), set('Mine'))).to.eq('followup');
    // …and a single such pick stays an inline sub-list.
    expect(playChoiceMode(choice(['Mine', 'Theirs']), set(), set('Mine'))).to.eq('inline');
  });
});

describe('multi selection — the server\'s merged up-to-N ask', () => {
  /**
   * The merged ask (Astra Mechanica's «return up to 2 events») is ONE question
   * the server sends with one title and one `min`. It is hosted inside the step
   * rather than split into rows, because splitting would invent a sequence the
   * rules do not have. Cards that genuinely ARE several asks (Cyberia's two
   * copy steps) already arrive as separate steps and get a zone each.
   */
  it('toggles picks and respects the cap', () => {
    let picked: ReadonlyArray<string> = [];
    picked = togglePlayedTargetPick(picked, 'A', 2);
    picked = togglePlayedTargetPick(picked, 'B', 2);
    expect(picked).to.deep.eq(['A', 'B']);
    // At the cap a third add is a NO-OP that returns the same list, so the
    // caller can tell «blocked» from «picked» and say so.
    const blocked = togglePlayedTargetPick(picked, 'C', 2);
    expect(blocked).to.eq(picked);
    // …and de-selecting always works, whatever the cap.
    expect(togglePlayedTargetPick(picked, 'A', 2)).to.deep.eq(['B']);
  });

  it('validates against min/max — never submits a half-built selection', () => {
    expect(playedTargetPicksValid({mode: 'multi', min: 1, max: 2, picked: []})).to.eq(false);
    expect(playedTargetPicksValid({mode: 'multi', min: 1, max: 2, picked: ['A']})).to.eq(true);
    // Astra's `min: 0` — returning nothing is a legal choice, so RT stays live.
    expect(playedTargetPicksValid({mode: 'multi', min: 0, max: 2, picked: []})).to.eq(true);
    // A single ask has nothing to validate: A chooses and the step closes.
    expect(playedTargetPicksValid({mode: 'single'})).to.eq(true);
  });

  it('prunes picks whose cards left the table (the realtime path)', () => {
    const m = build({candidates: ['Mars Hydro Turbines'], admin: ['Mars Hydro Turbines']});
    expect(prunePlayedTargetPicks(['Mars Hydro Turbines', 'Gone'], m.owners)).to.deep.eq(['Mars Hydro Turbines']);
    expect(prunePlayedTargetPicks(['Gone'], m.owners)).to.deep.eq([]);
  });

  /** MULTI now lives in the embedded step too, so card play has no shape left
   *  that needs the old lift-out-of-the-tableau surface. */
  it('routes a MULTI played-card pick to the embedded step as well', () => {
    const c: any = {
      id: 's0', scope: 'step', index: 0, kind: 'card',
      input: {type: 'card', cards: [{name: 'Mine'}, {name: 'Mine2'}], max: 2, min: 0},
    };
    expect(playChoiceMode(c, new Set(), new Set(['Mine', 'Mine2']))).to.eq('playedTarget');
  });
});

/**
 * THE SELF-TARGET RELATION.
 *
 * «Обстрел кометами» adds its asteroid to ANY card, and it is a card — so it is
 * its own legal target. The selector drew it as a SECOND full-size face beside
 * the one already standing in the workspace's hero slot: two copies of one
 * physical object on one screen, which is the continuity this fork spends its
 * whole motion budget defending. The relation is what lets every consumer —
 * the candidate, the answered summary — point at the real card instead.
 */
describe('self-target — one physical object, never two', () => {
  const selfModel = () => build({
    candidates: ['Predators', 'Mars Hydro Turbines'],
    admin: ['Predators', 'Mars Hydro Turbines'],
    sourceCardName: 'Predators',
  });

  it('marks the SOURCE card as `source-card` and everything else external', () => {
    const m = selfModel();
    const by = new Map(m.owners[0].candidates.map((c) => [c.cardName as string, c.relation]));
    expect(by.get('Predators')).to.eq('source-card');
    expect(by.get('Mars Hydro Turbines')).to.eq('external-card');
  });

  /** No source card supplied (card PLAY — the card is not on a tableau yet):
   *  every candidate is external, and nothing changes for that whole family. */
  it('is inert when no source card is supplied', () => {
    const m = build({candidates: ['Predators'], admin: ['Predators']});
    expect(m.owners[0].candidates[0].relation).to.eq('external-card');
  });

  /** The handle is a NORMAL candidate: same group, same order, same navigation
   *  vocabulary. It must never become a special mode. */
  it('keeps the self-target in the ordinary candidate list and navigation', () => {
    const m = selfModel();
    expect(m.contract.targetCount).to.eq(2);
    const focus = findPlayedTargetFocus('Predators', m.owners);
    expect(focus, 'the handle is reachable like any other target').to.not.eq(undefined);
    expect(playedTargetAt(focus, m.owners)?.relation).to.eq('source-card');
  });

  /** The answered summary needs the relation too — that is what lets it drop
   *  the thumbnail for a card that is still on screen. */
  it('carries the relation into the confirmed result', () => {
    const m = selfModel();
    const self = m.owners[0].candidates.find((c) => c.relation === 'source-card');
    const result = playedTargetResultOf(self as never, m.owners, 'v1');
    expect(result.relation).to.eq('source-card');
  });

  /** SELF-TARGET ONLY: one handle, and the sizing must not try to fill the band
   *  with a giant card — there is no card here to size. */
  it('a self-target-only step is still a one-candidate model', () => {
    const m = build({candidates: ['Predators'], admin: ['Predators'], sourceCardName: 'Predators'});
    expect(m.contract.targetCount).to.eq(1);
    expect(m.owners[0].candidates[0].relation).to.eq('source-card');
  });

  /**
   * THE ONE READ OF «which card raised this prompt», for the hosts that need to
   * route X away from the proxy and onto the real card. It is a read of the
   * relation the model already decided — never a second derivation from a card
   * name, which is what would let the two disagree.
   */
  it('names the source card for the hosts, and only when there is one', () => {
    expect(playedTargetSourceCardName(selfModel().owners)).to.eq('Predators');
    const external = build({candidates: ['Predators'], admin: ['Predators']});
    expect(playedTargetSourceCardName(external.owners),
      'no self-target means no source to redirect to').to.eq('');
    expect(playedTargetSourceCardName([]), 'and an empty model is not a crash').to.eq('');
  });

  /** The lookup walks EVERY group — it may never assume which one holds the
   *  source (the promotion below makes it first today, but the read is of the
   *  model's decision, not of a position). */
  it('finds the source card whichever group it sits in', () => {
    const m = build({
      candidates: ['Predators', 'Mars Hydro Turbines'],
      admin: ['Predators'],
      victor: ['Mars Hydro Turbines'],
      sourceCardName: 'Predators',
    });
    expect(m.owners.length).to.eq(2);
    expect(playedTargetSourceCardName(m.owners)).to.eq('Predators');
  });

  /**
   * THE PAIR RULE — «ЭТА КАРТА» is FIRST among the targets and spatially
   * NEAREST the source card standing in the hero column on the left.
   *
   * The reported defect: the proxy sorted by its card TYPE, so another target
   * stood between the source and its own handle and the visual wire read as
   * pointing across a stranger. Three orderings carry the fix, all in the
   * model (never a CSS patch):
   */
  describe('the source+«ЭТА КАРТА» pair leads', () => {
    it('pins the self-target FIRST inside its owner, keeping the rest untouched', () => {
      // The source is an AUTOMATED card, so by category alone it sorted LAST —
      // behind both ACTIVE targets. Only the proxy moves to the front.
      const m = build({
        candidates: ['Mars Hydro Turbines', 'Predators', 'Tectonic Stress Power'],
        admin: ['Mars Hydro Turbines', 'Predators', 'Tectonic Stress Power'],
        sourceCardName: 'Tectonic Stress Power',
      });
      const names = m.owners[0].candidates.map((c) => c.cardName as string);
      expect(names[0], 'the handle leads the row').to.eq('Tectonic Stress Power');
      expect(names.slice(1), 'the OTHER candidates keep today\'s category order')
        .to.deep.eq(['Mars Hydro Turbines', 'Predators']);
    });

    it('hoists the proxy into its own LEADING block, ahead of every category', () => {
      // The source is ACTIVE while a CORPORATION target exists — left inside
      // its category the proxy would render BEHIND the corporation block.
      const m = build({
        candidates: ['Ecoline', 'Predators'],
        admin: ['Ecoline', 'Predators'],
        sourceCardName: 'Predators',
      });
      const sections = playedTargetSections(m.owners[0]);
      expect(sections[0].self).to.eq(true);
      expect(sections[0].key).to.eq('self');
      expect(sections[0].label, 'a handle is not a card family — no rail text').to.eq('');
      expect(sections[0].candidates.map((c) => c.cardName)).to.deep.eq(['Predators']);
      expect(sections.slice(1).map((s) => s.category), 'the real categories keep their order')
        .to.deep.eq(['corporation']);
      expect(sections.slice(1).every((s) => s.candidates.every((c) => c.relation === 'external-card')),
        'and never re-draw the proxy').to.eq(true);
    });

    /** The hoist adds a block, and the rails' earn rule must not read that as
     *  «several categories»: a single-family row stays rail-less. */
    it('the self block never conjures category rails', () => {
      const one = build({
        candidates: ['Predators', 'Mars Hydro Turbines'],
        admin: ['Predators', 'Mars Hydro Turbines'],
        sourceCardName: 'Predators',
      });
      expect(playedTargetShowsCategoryRails(playedTargetSections(one.owners[0]))).to.eq(false);
      const two = build({
        candidates: ['Predators', 'Ecoline', 'Tectonic Stress Power'],
        admin: ['Predators', 'Ecoline', 'Tectonic Stress Power'],
        sourceCardName: 'Predators',
      });
      expect(playedTargetShowsCategoryRails(playedTargetSections(two.owners[0])),
        'two REAL families still earn their rails').to.eq(true);
    });

    /** With several owners the pair still wins the front: the group carrying
     *  the source leads, and ONLY while a self-target exists — the ordinary
     *  no-self prompt keeps opponents first (the test above this family). */
    it('promotes the source-carrying group to the front of the owners', () => {
      const m = build({
        candidates: ['Predators', 'Mars Hydro Turbines'],
        admin: ['Predators'],
        victor: ['Mars Hydro Turbines'],
        sourceCardName: 'Predators',
      });
      expect(m.owners[0].self, 'the viewer leads while their group holds the handle').to.eq(true);
      expect(m.owners[0].candidates[0].relation).to.eq('source-card');
      expect(m.owners[1].self).to.eq(false);
    });

    /** An ATTACK never leads with the viewer (the owner, 2026-11-02: «цель атаки — сам игрок — где-то в конце»). */
    it('an attack keeps the viewer LAST even while its group holds the handle', () => {
      const m = build({
        candidates: ['Predators', 'Mars Hydro Turbines'],
        admin: ['Predators'],
        victor: ['Mars Hydro Turbines'],
        sourceCardName: 'Predators',
        takesFromTarget: true,
      });
      expect(m.owners.map((o) => o.self), 'the opponent first, the viewer last').deep.eq([false, true]);
    });
  });
});

/**
 * HORIZONTAL SURFACE BEFORE VERTICAL STACK.
 *
 * Three candidates on a 4K band — one Active, two Automated — stacked the two
 * Automated cards vertically and pushed the status rail toward the fold, while
 * the Active column sat on half the band holding a single card. Equal columns
 * were the cause: a category with twice the cards needs twice the room.
 */
describe('layout — the width is spent before the height', () => {
  const mixed = (active: number, automated: number): PlayedTargetOwner => ({
    id: 'red', name: 'admin', color: 'red', self: true, selfHarm: false, totalPlayed: 12,
    candidates: [
      ...new Array(active).fill(0).map((_x, i) => ({
        cardName: `A${i}` as CardName, category: 'active' as const, relation: 'external-card' as const,
        ownerId: 'red', slotKey: `A${i}`, preview: [], model: card(`A${i}`),
      })),
      ...new Array(automated).fill(0).map((_x, i) => ({
        cardName: `M${i}` as CardName, category: 'automated' as const, relation: 'external-card' as const,
        ownerId: 'red', slotKey: `M${i}`, preview: [], model: card(`M${i}`),
      })),
    ],
  });
  const plan = (o: PlayedTargetOwner, availW = 1700, availH = 760) =>
    planPlayedTargetSizing({owners: [o], mode: 'tabs', availW, availH, ui: 1, handheld: false});

  /** THE REPORTED CASE: 1 Active + 2 Automated on a wide band must NOT overflow
   *  — the two Automated cards belong side by side, in the width that was
   *  sitting empty next to the single Active one. */
  it('fits 1 + 2 across two categories on a 4K band without overflow', () => {
    const s = plan(mixed(1, 2));
    expect(s.overflows, 'three candidates on a wide band must fit').to.eq(false);
    expect(s.sectionFlow).to.eq('columns');
    // The busiest category lays its two cards in ONE row.
    expect(s.perRow).to.be.at.least(2);
  });

  /** The proportional split is the mechanism: the two-card category has to end
   *  up wide enough for two cards, which an equal halving would not give it. */
  it('gives the busier category the room its cards need', () => {
    const even = plan(mixed(2, 2));
    expect(even.perRow).to.be.at.least(2);
    const lopsided = plan(mixed(1, 3));
    expect(lopsided.perRow, 'three in one block still share a row').to.be.at.least(2);
  });

  /** …and the priority order holds: shrinking happens BEFORE overflow. */
  it('shrinks the cards before it reports overflow', () => {
    const roomy = plan(mixed(1, 2), 1700, 760);
    const tight = plan(mixed(1, 2), 900, 520);
    expect(tight.cardZoom).to.be.lessThan(roomy.cardZoom);
    expect(tight.overflows).to.eq(false);
  });
});

/**
 * THE RAIL IS NOT NEGOTIABLE.
 *
 * With a large table the cards genuinely have to scroll — they may not be
 * shrunk to unreadable sizes to avoid it. What must NOT scroll with them is the
 * reading of the card under the cursor: the rail states what choosing the
 * focused candidate does, so it has to stay where the eye already is. The
 * structure guarantees it (the rail lives outside the candidate viewport), and
 * the SIZING guarantees the budget: the rail's height comes out of the
 * available box before a single card is measured.
 */
describe('sizing — the rail is reserved before the cards', () => {
  const many = (n: number): PlayedTargetOwner => ({
    id: 'red', name: 'admin', color: 'red', self: true, selfHarm: false, totalPlayed: 40,
    candidates: new Array(n).fill(0).map((_x, i) => ({
      cardName: `C${i}` as CardName, category: 'active' as const, relation: 'external-card' as const,
      ownerId: 'red', slotKey: `C${i}`, preview: [], model: card(`C${i}`),
    })),
  });

  /** The caller subtracts the rail from the budget; the planner must SPEND
   *  only what it was given. A smaller budget can never yield bigger cards. */
  it('never sizes cards past the budget it was handed', () => {
    const withRail = planPlayedTargetSizing({owners: [many(6)], mode: 'tabs', availW: 1700, availH: 600, ui: 1, handheld: false});
    const withoutRail = planPlayedTargetSizing({owners: [many(6)], mode: 'tabs', availW: 1700, availH: 700, ui: 1, handheld: false});
    expect(withRail.cardZoom).to.be.at.most(withoutRail.cardZoom);
  });

  /**
   * DOZENS OF CARDS. The answer is scroll, not illegibility: the planner stops
   * at the readable floor and REPORTS the overflow, and the viewport takes it.
   * A layout that kept shrinking would trade the one thing the surface exists
   * for — being able to read the candidates — to avoid a scrollbar.
   */
  it('shrinks toward the floor for a big set, and only then reports overflow', () => {
    // Forty cards on a WIDE band still fit — at a much smaller size than six.
    // Shrinking before scrolling is the contract; the scroll is the last step,
    // not the first.
    const big = planPlayedTargetSizing({owners: [many(40)], mode: 'tabs', availW: 1700, availH: 600, ui: 1, handheld: false});
    const small = planPlayedTargetSizing({owners: [many(6)], mode: 'tabs', availW: 1700, availH: 600, ui: 1, handheld: false});
    expect(big.cardZoom).to.be.lessThan(small.cardZoom);
    expect(big.cardZoom, 'and never past the readable floor').to.be.at.least(0.3);

    // …and when even the FLOOR cannot hold the set, it says so rather than
    // shrinking on: the cards stay readable and the viewport scrolls.
    const impossible = planPlayedTargetSizing({owners: [many(40)], mode: 'tabs', availW: 420, availH: 320, ui: 1, handheld: false});
    // PAGES (the owner, 2026-11-02): a set the floor cannot hold whole is paged at the floor — never shrunk past it.
    expect(impossible.overflows, 'paged, not scrolled').to.eq(false);
    expect(impossible.pageSize, 'a page of what fits').to.be.lessThan(40);
    expect(impossible.cardZoom).to.be.at.least(0.4);
  });

  /** …and the floor is the SAME size the fitting path would have produced, so
   *  crossing into overflow is not a visual jolt. */
  it('the overflow floor is a real size, not a collapse', () => {
    const over = planPlayedTargetSizing({owners: [many(40)], mode: 'tabs', availW: 420, availH: 320, ui: 1, handheld: false});
    expect(over.pageSize, 'paged').to.not.eq(undefined);
    // A page still shows READABLE cards — that is the whole reason the floor exists.
    expect(over.cardZoom).to.be.at.least(0.4);
  });

  /** Overflow is a LAST resort: the same set on a taller band fits. */
  it('does not overflow when the band genuinely affords the set', () => {
    const roomy = planPlayedTargetSizing({owners: [many(6)], mode: 'tabs', availW: 1700, availH: 900, ui: 1, handheld: false});
    expect(roomy.overflows).to.eq(false);
  });
});

/**
 * «КУДА ЛЯЖЕТ» (TR56, П3 / П4) — the step names WHAT lands («КУДА: 3 [мех]»), and a lone candidate is the scene's
 * protagonist on every profile.
 */
describe('consolePlayedTargetModel — the payload and the protagonist (TR56)', () => {
  const players = [{color: 'blue', name: 'Me', tableau: [{name: 'Construction Mechs'}, {name: 'Dirigibles'}]}] as never;
  const cards = [{name: 'Construction Mechs'}] as never;

  it('a GAIN pick carries its payload — the step’s amount and resource, or the server’s marker on a live pick', () => {
    expect(playedTargetPayloadOf({amount: 3, cardResource: 'mech'}, undefined)).to.deep.eq({amount: 3, icon: 'mech'});
    expect(playedTargetPayloadOf(undefined, {amount: 6, cardResource: 'floater'})).to.deep.eq({amount: 6, icon: 'floater'});
    const printed = [{type: 'resource'}] as never;
    expect(playedTargetPayloadOf({amount: 3, cardResource: 'mech'}, undefined, printed)).to.deep.eq({amount: 3, icon: 'mech', printed});
  });

  it('no payload for a removal or a pick with no number', () => {
    expect(playedTargetPayloadOf({amount: -1, cardResource: 'mech'}, undefined)).to.eq(undefined);
    expect(playedTargetPayloadOf(undefined, undefined)).to.eq(undefined);
  });

  it('several kinds with no print speak the server\'s own list — «КУДА: 1 [мех] / [истребитель]» (TRP8)', () => {
    expect(playedTargetPayloadOf(undefined, {amount: 1, cardResources: ['mech', 'fighter']}))
      .to.deep.eq({amount: 1, icon: '', icons: ['mech', 'fighter']});
    expect(playedTargetPayloadOf({amount: 1}, {amount: 1, cardResources: ['data', 'microbe']}))
      .to.deep.eq({amount: 1, icon: '', icons: ['data', 'microbe']});
  });

  it('the contract carries the payload of an ADD only — a taking step keeps the generic ask', () => {
    const payload = {amount: 3, icon: 'mech'};
    const give = buildPlayedTargetModel({candidates: cards, players, viewerColor: 'blue', ask: '', typeOf: () => undefined, preview: () => [], payload});
    expect(give.contract.payload).to.deep.eq(payload);
    const take = buildPlayedTargetModel({candidates: cards, players, viewerColor: 'blue', ask: '', typeOf: () => undefined, preview: () => [], payload, takesFromTarget: true});
    expect(take.contract.payload).to.eq(undefined);
  });

  it('PL-126 / П4 — a LONE candidate stands at least a third of the step’s height in every zone; three share one row', () => {
    const owner = (n: number): PlayedTargetOwner => ({
      id: 'blue', name: 'Me', color: 'blue', self: true, totalPlayed: n, selfHarm: false,
      candidates: Array.from({length: n}, (_v, i) => ({
        cardName: ('C' + i) as CardName, category: 'active', relation: 'external-card', ownerId: 'blue', slotKey: 'C' + i, preview: [],
      })),
    } as unknown as PlayedTargetOwner);
    const zones = [
      {name: 'fhd', availW: 1000, availH: 700, ui: 1},
      {name: 'tv4k', availW: 2100, availH: 1500, ui: 2},
      {name: 'short', availW: 1000, availH: 480, ui: 1},
    ];
    for (const z of zones) {
      const solo = planPlayedTargetSizing({owners: [owner(1)], mode: 'tabs', availW: z.availW, availH: z.availH, ui: z.ui, handheld: false, tags: true});
      expect(solo.cardZoom * 460, `${z.name}: the lone card is the protagonist`).to.be.greaterThan(z.availH / 3);
      expect(solo.overflows).to.eq(false);
      const three = planPlayedTargetSizing({owners: [owner(3)], mode: 'tabs', availW: z.availW, availH: z.availH, ui: z.ui, handheld: false, tags: true});
      expect(three.rows, `${z.name}: three candidates share one row`).to.eq(1);
      const seven = planPlayedTargetSizing({owners: [owner(7)], mode: 'tabs', availW: z.availW, availH: z.availH, ui: z.ui, handheld: false, tags: true});
      expect(seven.overflows, `${z.name}: seven still fit without a scroll`).to.eq(false);
    }
  });
});

describe('playedTargetDossier — X on a candidate reads the card AS A TARGET', () => {
  const model = build({
    candidates: ['Predators', 'Mars Hydro Turbines'],
    admin: ['Predators'],
    victor: ['Mars Hydro Turbines'],
    resourceContext: (name) => name === 'Predators' ? {icon: 'animal', count: 3} : undefined,
  });

  it('names whose card it is, what lies on it now and the step’s own reading — never a second derivation', () => {
    const d = playedTargetDossierOf(model, 'Predators' as CardName);
    expect(d?.owner).deep.eq({name: 'admin', color: 'red', self: true});
    expect(d?.holding).deep.eq({icon: 'animal', count: 3});
    expect(d?.sections.map((x) => x.title)).deep.eq(['Will be copied']);
    expect(d?.sections[0].impacts[0].label).eq('Predators');
  });

  it('a card holding nothing of the kind has no «now» reading; a name the step lacks has no dossier', () => {
    expect(playedTargetDossierOf(model, 'Mars Hydro Turbines' as CardName)?.holding).is.undefined;
    expect(playedTargetDossierOf(model, 'Ecoline' as CardName)).is.undefined;
  });
});

describe('the target selector’s PAGES (the owner, 2026-11-02)', () => {
  const owner = (n: number) => ({
    id: 'red', name: 'admin', color: 'red', self: true, selfHarm: false, totalPlayed: n,
    candidates: new Array(n).fill(0).map((_x, i) => ({
      cardName: `C${i}` as CardName, category: 'active' as const, relation: 'external-card' as const, ownerId: 'red',
      slotKey: `C${i}`, preview: [], model: card(`C${i}`),
    })),
  });

  it('a page is the render order sliced; the last page holds the rest', () => {
    const o = owner(10);
    expect(playedTargetPage(o, 4, 0).candidates.map((c) => c.cardName)).deep.eq(['C0', 'C1', 'C2', 'C3']);
    expect(playedTargetPage(o, 4, 2).candidates.map((c) => c.cardName)).deep.eq(['C8', 'C9']);
    expect(playedTargetPage(o, undefined, 3), 'no paging — the owner itself').eq(o);
  });

  it('the cursor’s page follows its card; the turn lands at the same place, the near edge, or the far edge', () => {
    const o = owner(10);
    expect(playedTargetPageOf(o, 5, 4)).eq(1);
    expect(playedTargetTurnPage({ownerId: 'red', index: 5}, [o], 4, 1, 'same')).deep.eq({ownerId: 'red', index: 9});
    expect(playedTargetTurnPage({ownerId: 'red', index: 6}, [o], 4, 1, 'same'), 'clamped to the last card there').deep.eq({ownerId: 'red', index: 9});
    expect(playedTargetTurnPage({ownerId: 'red', index: 3}, [o], 4, 1, 'first')).deep.eq({ownerId: 'red', index: 4});
    expect(playedTargetTurnPage({ownerId: 'red', index: 4}, [o], 4, -1, 'last')).deep.eq({ownerId: 'red', index: 3});
    expect(playedTargetTurnPage({ownerId: 'red', index: 9}, [o], 4, 1), 'no page beyond').is.undefined;
  });

  /** The bands share the height BY NEED — a table that fits whole is never paged for an equal share. */
  it('a board of 8 + 2 stands on ONE page — each band its own rows, the small one flat (an equal share paged it)', () => {
    const band = (id: string, n: number) => ({...owner(n), id, color: id, self: id === 'red'});
    const owners = [band('blue', 8), band('red', 2)];
    const sized = planPlayedTargetSizing({owners, mode: 'board', availW: 2900, availH: 1600, ui: 2, handheld: false, tags: true});
    expect(sized.pageSize, 'one page for the whole table').is.undefined;
    expect(sized.overflows).eq(false);
    expect(sized.ownerRows, 'the busy band takes two rows, the small one lies flat').deep.eq({blue: 2, red: 1});
    expect(sized.cardZoom * 320, 'at no less than the readable floor').gte(0.4 * 2 * 320 - 0.01);
  });

  /** Ants against a table with the bot at 4K: a rival's two cards, the bot's tile, the player's own one, over a composer's formula. */
  it('three bands in a low zone: the names stand BESIDE the cards, each band is one line, and all three are in sight', () => {
    const band = (id: string, n: number) => ({...owner(n), id, color: id, self: id === 'blue'});
    const owners = [band('red', 2), band('green', 1), band('blue', 1)];
    const at = (availH: number) => planPlayedTargetSizing({owners, mode: 'board', availW: 1860, availH, ui: 2, handheld: false});
    const low = at(1010);
    expect([low.overflows, low.bar, low.ownerRows]).deep.eq([false, 'beside', {red: 1, green: 1, blue: 1}]);
    // …and where even that does not stand, a band is still a LINE of cards, never a column of them in an empty zone.
    const lower = at(800);
    expect([lower.overflows, lower.rows]).deep.eq([true, 1]);
    // A taller zone never draws a smaller card — whichever side the name is on.
    let last = 0;
    for (let h = 1000; h <= 2600; h += 50) {
      const zoom = at(h).cardZoom;
      expect(zoom, `${h}`).gte(last - 1e-6);
      last = zoom;
    }
    expect(at(5000).bar, 'room for the largest card either way: the name over its cards').is.undefined;
  });

  it('the shared height never draws a card SMALLER than the equal share did', () => {
    const band = (id: string, n: number) => ({...owner(n), id, color: id, self: false});
    for (const [w, h] of [[2900, 1250], [2400, 900], [3400, 1600]]) {
      const owners = [band('blue', 6), band('green', 3), band('yellow', 1)];
      const sized = planPlayedTargetSizing({owners, mode: 'board', availW: w, availH: h, ui: 2, handheld: false, tags: true});
      const flat = planPlayedTargetSizing({owners: [band('blue', 6)], mode: 'board', availW: w, availH: h / 3, ui: 2, handheld: false, tags: true});
      expect(sized.cardZoom, `${w}×${h}`).gte(Math.min(flat.cardZoom, 1) - 1e-6);
    }
  });

  /** TWO ROWS ON A 4K PAGE (the owner, 2026-11-02): the tag lies on one line where the card holds it, a lone band
   *  without a bar reserves no bar — together the height a second row lacked. */
  it('a 4K page stands TWO ROWS: eight on one page, 2 × 4, at the readable floor (0.36 × ui) or above', () => {
    const sized = planPlayedTargetSizing({owners: [owner(8)], mode: 'tabs', availW: 1900, availH: 990, ui: 2, handheld: false, tags: true, tagLines: 2, ownerBar: false});
    expect(sized.pageSize, 'one page').is.undefined;
    expect(sized.rows).eq(2);
    expect(sized.cardZoom / 2, 'no smaller than the floor').gte(0.36);
  });

  it('a tag the card holds on one line gives its second line back to the cards — a bigger card, the same page', () => {
    const base = {owners: [owner(8)], mode: 'tabs' as const, availW: 1900, availH: 990, ui: 2, handheld: false, tags: true, tagLines: 2 as const, ownerBar: false};
    const stacked = planPlayedTargetSizing(base);
    const flat = planPlayedTargetSizing({...base, tagOneLineW: 240});
    expect(flat.pageSize).eq(stacked.pageSize);
    expect(flat.tagLines, 'drawn on one line').eq(1);
    expect(flat.cardZoom).gt(stacked.cardZoom);
    expect(flat.cardZoom * 320, 'and the card holds the line').gte(240);
    const wide = planPlayedTargetSizing({...base, tagOneLineW: 420});
    expect(wide.tagLines, 'a line no card here holds stays stacked').not.eq(1);
  });

  it('thirteen read two pages of seven, two rows each — never three pages of a single row', () => {
    const sized = planPlayedTargetSizing({owners: [owner(13)], mode: 'tabs', availW: 1900, availH: 990, ui: 2, handheld: false, tags: true, tagLines: 2, tagOneLineW: 240, ownerBar: false});
    expect(sized.pageSize).eq(7);
    expect(sized.rows).eq(2);
  });

  it('a lone band without a bar reserves no bar', () => {
    const base = {owners: [owner(3)], mode: 'tabs' as const, availW: 3000, availH: 700, ui: 2, handheld: false};
    expect(planPlayedTargetSizing({...base, ownerBar: false}).cardZoom).gt(planPlayedTargetSizing(base).cardZoom);
  });

  it('balanced pages: eight cards at a capacity of six read four and four', () => {
    const sized = planPlayedTargetSizing({owners: [owner(8)], mode: 'tabs', availW: 1900, availH: 880, ui: 2, handheld: false, tags: true, tagLines: 2});
    expect(sized.pageSize).eq(4);
  });
});
