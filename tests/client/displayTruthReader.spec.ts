import {expect} from 'chai';
import {apiUrl} from '@/client/utils/runtimeConfig';
import {paths} from '@/common/app/paths';
import {displayTruthReader, plantViewWitness, TruthConfig, TruthLie, truthScreens} from '../e2e/displayTruthReader';

/*
 * DISPLAY TRUTH — the page half (`tests/e2e/displayTruthReader.ts`), on a scripted document and clock: an instrument that
 * STANDS telling another figure than the server's last view is a lie; one that follows it, or waits out a beat, is not.
 */
describe('the display-truth reader — a figure on the screen against the server\'s last word', () => {
  const CFG: TruthConfig = {everyMs: 250, standMs: 4000, max: 10};
  const page = window as unknown as Record<string, unknown>;
  const OWN = ['__tmTruthView', '__tmTruthState', '__tmTruthPlanted', '__tmTruthPool', '__tmTruthChips', '__tmTruthWhere', '__tmTruthBroken', '__tmTruthRead', '__tmTruthSheet', '__tmTruthSpent', '__tmTruthOwed'];
  let clock = 0;
  let ownNow: typeof performance.now;
  let ownFetch: typeof fetch;
  const forget = (): void => {
    OWN.forEach((name) => delete page[name]);
  };
  const view = (over: Record<string, unknown> = {}, game: Record<string, unknown> = {}) => ({
    thisPlayer: {color: 'blue', megacredits: 20, plants: 5, plantProduction: 1, terraformRating: 21, victoryPointsBreakdown: {total: 30}, tags: {plant: 2}, ...over},
    players: [{color: 'red', megacredits: 7}], cardsInHand: [1, 2, 3], game: {temperature: -30, ...game},
  });
  let n = 0;
  const served = (v: unknown): void => {
    page.__tmTruthView = {view: v, at: clock, n: ++n};
  };
  const rail = (o: {seat?: string, plants?: string, chip?: string, tag?: string} = {}): void => {
    document.body.innerHTML =
      `<aside class="con-res" data-rail-seat="${o.seat ?? 'blue'}"><span class="con-score__value con-score__value--tr">21</span><span class="con-score__value">30</span>` +
      `<div class="con-res__row con-res__row--plants"><span class="con-res__digits">${o.plants ?? '5'}<b>${o.chip ?? ''}</b></span><span class="con-res__prod"> +1 <i>4</i></span></div>` +
      `<span data-tag-cell="plant"><span class="con-tagmx__num">${o.tag ?? '2'}</span></span></aside>` +
      '<div class="con-status"><span class="con-status__param--temperature"><span class="con-status__value">-30°C</span></span></div>' +
      '<div class="con-handdock" data-hand-total="3"></div>';
  };
  const run = (ms: number): Array<TruthLie> => {
    const out: Array<TruthLie> = [];
    for (let t = 0; t < ms; t += 50) {
      clock += 50;
      const lie = displayTruthReader(CFG);
      if (lie !== null) {
        out.push(lie);
      }
    }
    return out;
  };

  beforeEach(() => {
    forget();
    clock = 0;
    n = 0;
    ownNow = performance.now;
    performance.now = () => clock;
    ownFetch = window.fetch;
  });
  afterEach(() => {
    performance.now = ownNow;
    window.fetch = ownFetch;
    forget();
    document.body.innerHTML = '';
  });

  it('every instrument that says the server\'s word is silent — the delta chip and the protection mark beside a figure are not its words', () => {
    served(view());
    rail({chip: '+3'});
    expect(run(20_000)).to.deep.equal([]);
  });

  it('a figure that STANDS apart is a lie — said once, with both figures and how long', () => {
    served(view({plants: 7}));
    rail({plants: '6'});
    expect(run(3_900), 'a beat is no lie').to.deep.equal([]);
    const lies = run(6_000);
    expect(lies.map((l) => [l.instrument, l.shown, l.applied])).to.deep.equal([['rail/plants', '6', '7']]);
    expect(lies[0].heldMs).to.be.at.least(4000);
    expect(run(20_000), 'one lie, one line').to.deep.equal([]);
  });

  it('a page that hardly DRAWS is given its time: one look a second counts for half of one, never for the whole gap', () => {
    served(view({plants: 7}));
    rail({plants: '6'});
    const slow = (looks: number): Array<TruthLie> => {
      const out: Array<TruthLie> = [];
      for (let i = 0; i < looks; i++) {
        clock += 1000;
        const lie = displayTruthReader(CFG);
        if (lie !== null) {
          out.push(lie);
        }
      }
      return out;
    };
    expect(slow(8), 'eight seconds of a page behind another — not yet four of its own').to.deep.equal([]);
    expect(slow(2).map((l) => l.instrument), 'it is still a lie when it goes on').to.deep.equal(['rail/plants']);
  });

  it('a story being told is given its time: what moves is three times as patient — and the sitting keeps its own generation', () => {
    page.__tmMotion = {live: {size: 1}};
    served(view({plants: 7}));
    rail({plants: '5'});
    expect(run(11_000), 'something is moving').to.deep.equal([]);
    expect(run(2_000).map((l) => [l.instrument, l.moving])).to.deep.equal([['rail/plants', true]]);
    delete page.__tmMotion;
    document.body.innerHTML = '<div class="con-status"><span class="con-status__gen"><span class="con-status__value">1</span></span></div>';
    served(view({}, {generation: 2, parliament: {phase: {generation: 1}}}));
    expect(run(6_000), 'the sitting belongs to the generation it closes').to.deep.equal([]);
    served(view({}, {generation: 2}));
    expect(run(6_000).map((l) => l.instrument), 'the sitting is over').to.deep.equal(['strip/generation']);
  });

  it('THE BOT\'S RUN is told turn by turn: the clock of a difference is the turn\'s — and one turn that stands is a lie', () => {
    let turns = 9;
    page.__conReady = () => ({botRun: turns});
    try {
      rail({plants: '14'});
      served(view());
      const lies: Array<TruthLie> = [];
      for (; turns > 1; turns--) {
        lies.push(...run(2_000));
      }
      expect(lies, 'sixteen seconds of a run: the figure waits for its last turn').to.deep.equal([]);
      expect(run(6_000).map((l) => l.instrument), 'one turn of it stands').to.deep.equal(['rail/plants']);
    } finally {
      delete page.__conReady;
    }
  });

  it('A SITTING is told beat by beat: the clock of a difference is the beat\'s — and one beat that stands is a lie', () => {
    served(view({terraformRating: 24}));
    rail();
    document.body.insertAdjacentHTML('beforeend', '<div class="con-parl" data-sitting-stage="resolution" data-sitting-motion="resolution" data-sitting-beat="law"></div>');
    const sitting = document.querySelector('.con-parl')!;
    for (const beat of ['law', 'money', 'career', 'chair']) {
      sitting.setAttribute('data-sitting-beat', beat);
      expect(run(9_000), `the chain plays its ${beat}`).to.deep.equal([]);
    }
    expect(run(2_000).map((l) => [l.instrument, l.shown, l.applied]), 'one beat stood eleven seconds').to.deep.equal([['rail/tr', '21', '24']]);
  });

  it('A PLAYED CARD\'S FACE counts what lies on it — on either seat\'s table; a card on no table is its print', () => {
    const face = (name: string, count: number): string => `<div class="pcard__res" data-res-of="${name}"><span class="pcard__res-count">${count}</span></div>`;
    const table = (fighters: number, floaters: number, birds: number): void => {
      document.body.innerHTML = face('Fighters', fighters) + face('Dirigibles', floaters) + face('Birds', birds);
    };
    served({...view({tableau: [{name: 'Fighters', resources: 2}]}), players: [{color: 'red', tableau: [{name: 'Dirigibles', resources: 4}]}]});
    table(2, 4, 0);
    expect(run(20_000), 'every figure the server\'s; Birds is in the hand').to.deep.equal([]);
    table(0, 4, 0);
    expect(run(6_000).map((l) => [l.instrument, l.shown, l.applied]), 'a face drawn without its model prints 0').to.deep.equal([['face/Fighters', '0', '2']]);
  });

  it('A CARD A PLACED TILE IS PAYING stands with the count it had until the tokens land — and one that never gets them is a lie', () => {
    served(view({tableau: [{name: 'Fighters', resources: 2}]}));
    document.body.innerHTML = '<div data-city-payout="rising"></div><div class="pcard__res" data-res-of="Fighters"><span class="pcard__res-count">0</span></div>';
    expect(run(8_000), 'the scene is telling it').to.deep.equal([]);
    expect(run(8_000).map((l) => [l.instrument, l.shown, l.applied])).to.deep.equal([['face/Fighters', '0', '2']]);
  });

  /* The pilot's game 315327, 2026-12-28: Enceladus paid two microbes to a card, its track went first, and the player had opened the settings over it. */
  it('…and so does the card a COLONY\'S TRADE pays, on the trade\'s own stage; what stands under the player\'s own system card waits for them', () => {
    const page = window as unknown as {__conReady?: () => unknown};
    const own = page.__conReady;
    const face = '<div class="con-colfocus__landcard"><div class="pcard"><div class="pcard__res" data-res-of="Fighters"><span class="pcard__res-count">0</span></div></div></div>';
    const said = (html: string, holds: ReadonlyArray<string>, ms: number): Array<string> => {
      served(view({tableau: [{name: 'Fighters', resources: 2}]}));
      document.body.innerHTML = html;
      page.__conReady = () => ({holds});
      return run(ms).map((l) => l.instrument);
    };
    try {
      expect(said(face, ['colony-trade[blocking]'], 8_000), 'the track goes first').to.deep.equal([]);
      expect(run(8_000).map((l) => l.instrument), 'a wave that never came').to.deep.equal(['face/Fighters']);
      expect(said(face, [], 8_000), 'CONTROL: no trade stands').to.deep.equal(['face/Fighters']);
      expect(said(`${face}<div class="con-sys"></div>`, ['colony-trade[blocking]'], 60_000), 'a minute in the settings').to.deep.equal([]);
      document.querySelector('.con-sys')!.remove();
      expect(run(16_000).map((l) => l.instrument), 'closed: the scene has its own time').to.deep.equal(['face/Fighters']);
    } finally {
      page.__conReady = own;
    }
  });

  it('THE RACES: a count of a milestone or an award is the server\'s — and a count it never told is a lie of its own', () => {
    const races = (scores: ReadonlyArray<{color: string, score: number}>) => view({}, {milestones: [{name: 'Gardener', scores}], awards: [{name: 'Banker', scores: [{color: 'red', score: 4}]}]});
    const told = [{color: 'blue', score: 3}, {color: 'red', score: 0}];
    document.body.innerHTML = '<b data-ma-score="milestone/Gardener/blue">3</b><span data-ma-score="milestone/Gardener/red">0</span><b data-ma-score="award/Banker/red">4</b>';
    served(races(told));
    expect(run(10_000)).to.deep.equal([]);
    document.body.innerHTML = '<b data-ma-score="milestone/Gardener/blue">0</b>';
    served(races(told));
    expect(run(6_000).map((l) => [l.instrument, l.shown, l.applied])).to.deep.equal([['race/milestone', '0', '3']]);
    served(races([]));
    expect(run(6_000).map((l) => [l.instrument, l.shown, l.applied]), 'nobody told it').to.deep.equal([['race/milestone', '0', 'NaN']]);
  });

  it('the hand: what the dock shows and what it says is still on its way are the server\'s hand together', () => {
    served(view());
    document.body.innerHTML = '<div class="con-handdock" data-hand-total="1" data-hand-held="2"></div>';
    expect(run(6_000)).to.deep.equal([]);
    document.body.innerHTML = '<div class="con-handdock" data-hand-total="1" data-hand-held="1"></div>';
    expect(run(6_000).map((l) => [l.instrument, l.shown, l.applied])).to.deep.equal([['dock/hand', '2', '3']]);
  });

  it('a figure the rail HOLDS BACK for tokens in flight is told apart — a hold that stands is a class of its own', () => {
    served(view({plants: 7}));
    rail({plants: '5'});
    document.querySelector('.con-res')!.setAttribute('data-rail-held', '');
    expect(run(11_000), 'a wave of several tokens is still its own story').to.deep.equal([]);
    expect(run(2_000).map((l) => l.instrument)).to.deep.equal(['held/plants']);
  });

  it('THE DECK KEEPS ITS COUNT until a drawn card leaves it: while it says so it has a hold\'s time — a deck that says nothing is behind, and a hold that stands is named', () => {
    const deck = (held: boolean) => {
      document.body.innerHTML = `<div class="con-status"><span class="con-deckstack"${held ? ' data-deck-held' : ''}><span class="con-deckstack__count">33</span></span></div>`;
    };
    served({...view(), game: {...view().game, deckSize: 32}} as ReturnType<typeof view>);
    deck(false);
    expect(run(5_000).map((l) => [l.instrument, l.shown, l.applied]), 'CONTROL').to.deep.equal([['strip/deck', '33', '32']]);
    served({...view(), game: {...view().game, deckSize: 32}} as ReturnType<typeof view>);
    deck(true);
    expect(run(11_000), 'the scene that earned the draw tells its story first').to.deep.equal([]);
    expect(run(2_000).map((l) => l.instrument)).to.deep.equal(['held/deck']);
  });

  it('…AND IT SAYS WHO HELD IT: the animation holds that stood when it was said', () => {
    served(view({plants: 7}));
    rail({plants: '5'});
    document.querySelector('.con-res')!.setAttribute('data-rail-held', '');
    const page = window as unknown as {__conReady?: () => unknown};
    const own = page.__conReady;
    const began = performance.now() - 2_000;
    page.__conReady = () => ({holds: ['resource-transfer', 'award-ceremony'], playedHero: {phase: 'land', shipment: ''}, transfer: {trail: [{t: began, ev: 'run:start'}]}});
    try {
      const [lie] = run(13_000);
      expect(lie.holds).to.deep.equal(['resource-transfer', 'award-ceremony']);
      expect((truthScreens([lie])[0].findings as Array<{detail: string}>)[0].detail).to.contain('held by resource-transfer, award-ceremony · hero:land · run:start@');
    } finally {
      page.__conReady = own;
    }
  });

  /* Game 314006, 2026-12-27 (#546): «0» over the five floaters on their way to the card just played, its beat 3.7 s old and its place found 1.7 s ago. */
  it('…and so does the figure of a card BEING PLAYED: its units are on their way — with no play on the stage, or a story that says nothing more, it is a lie', () => {
    const page = window as unknown as {__conReady?: () => unknown};
    const own = page.__conReady;
    const said = (phase: string, beats: boolean): Array<[string, string, string]> => {
      served({...view(), thisPlayer: {...view().thisPlayer, tableau: [{name: 'Saturn Surfing', resources: 5}]}} as unknown as ReturnType<typeof view>);
      document.body.innerHTML = '<div class="con-recv__face"><div class="pcard"><span class="pcard__res" data-res-of="Saturn Surfing"><b class="pcard__res-count">0</b></span></div></div>';
      const trail: Array<{t: number, ev: string}> = [];
      page.__conReady = () => ({playedHero: {phase}, transfer: {trail}});
      return ['hero:arm', 'hero:beat', 'hero:place'].flatMap((ev) => {
        if (beats) {
          trail.push({t: performance.now(), ev});
        }
        return run(3_000);
      }).map((l) => [l.instrument, l.shown, l.applied]);
    };
    try {
      expect(said('showing-result', true), 'nine seconds of a play, a beat every three').to.deep.equal([]);
      expect(run(6_000).map((l) => l.instrument), '…and the wave never came').to.deep.equal(['face/Saturn Surfing']);
      expect(said('idle', true), 'CONTROL: somebody else\'s beats').to.deep.equal([['face/Saturn Surfing', '0', '5']]);
      expect(said('showing-result', false), 'CONTROL: a play that says nothing').to.deep.equal([['face/Saturn Surfing', '0', '5']]);
    } finally {
      page.__conReady = own;
    }
  });

  it('…and a hold behind a DRAWN REVEAL waits for the player: their reading is not the story\'s time, the rest of it is', () => {
    served(view({plants: 7}));
    rail({plants: '5'});
    document.querySelector('.con-res')!.setAttribute('data-rail-held', '');
    const reveal = document.createElement('div');
    reveal.className = 'con-reveal';
    reveal.setAttribute('data-take', 'ready');
    document.body.append(reveal);
    expect(run(60_000), 'a minute over the card').to.deep.equal([]);
    reveal.setAttribute('data-take', 'busy');
    expect(run(11_000), 'taken: the payout has its own time').to.deep.equal([]);
    expect(run(2_000).map((l) => l.instrument)).to.deep.equal(['held/plants']);
  });

  it('…and behind a PICK of cards too; the deal and the flight after it are the story\'s own', () => {
    served(view({plants: 7}));
    rail({plants: '5'});
    document.querySelector('.con-res')!.setAttribute('data-rail-held', '');
    const pick = document.createElement('div');
    pick.className = 'con-deckpick';
    pick.setAttribute('data-flow', 'choosing');
    document.body.append(pick);
    expect(run(60_000), 'a minute over the cards').to.deep.equal([]);
    pick.setAttribute('data-flow', 'sending');
    expect(run(11_000)).to.deep.equal([]);
    expect(run(2_000).map((l) => l.instrument)).to.deep.equal(['held/plants']);
  });

  /*
   * A ROW THAT WAITS ITS TURN BEHIND SOMEBODY ELSE'S SCENE (the pilot's game 600329: a paid sitting behind its shut door, 12.0 s, a rival's tile landing
   * for 4.0 of them; the rail's own breath counts the quiet, and had two seconds left).
   */
  describe('a row kept back while scenes play', () => {
    const page = window as unknown as {__conReady?: () => unknown};
    let own: (() => unknown) | undefined;
    let holds: Array<string>;
    beforeEach(() => {
      own = page.__conReady;
      page.__conReady = () => ({holds});
      served(view({plants: 7}));
      rail({plants: '5'});
      document.querySelector('.con-res')!.setAttribute('data-rail-held', '');
    });
    afterEach(() => {
      page.__conReady = own;
    });

    it('another\'s scene is not its time: twelve seconds of quiet make the lie, and it says how long the scene was', () => {
      holds = ['remote-placement[blocking]'];
      expect(run(5_000)).to.deep.equal([]);
      holds = [];
      expect(run(10_000), 'fifteen seconds in all, ten of them quiet').to.deep.equal([]);
      const [lie] = run(4_000);
      expect(lie?.instrument).to.equal('held/plants');
      expect(lie?.busyMs, `of ${lie?.heldMs} ms`).to.be.within(4_000, 5_600);
    });

    it('its OWN coins in the air are its time: a wave that never lands is a lie at twelve seconds, whoever plays beside it', () => {
      holds = ['resource-transfer[blocking]', 'award-ceremony[blocking]'];
      expect(run(11_000)).to.deep.equal([]);
      expect(run(2_000).map((l) => l.instrument)).to.deep.equal(['held/plants']);
    });

    it('and no scene hides it for good: past the longest a hold may stand, the row is said all the same', () => {
      holds = ['remote-placement[blocking]'];
      expect(run(45_000)).to.deep.equal([]);
      expect(run(4_000).map((l) => l.instrument)).to.deep.equal(['held/plants']);
    });
  });

  it('A STORY THAT MOVES ON is being told: each beat of the rail\'s trail begins the clock anew — and one that says nothing more is a lie', () => {
    served(view({plants: 7}));
    rail({plants: '5'});
    document.querySelector('.con-res')!.setAttribute('data-rail-held', '');
    const page = window as unknown as {__conReady?: () => unknown};
    const own = page.__conReady;
    const trail: Array<{t: number, ev: string}> = [];
    page.__conReady = () => ({transfer: {trail}});
    try {
      for (const ev of ['camera:arrives', 'reaction:rise', 'run:start']) {
        trail.push({t: performance.now(), ev});
        expect(run(9_000), ev).to.deep.equal([]);
      }
      expect(run(4_000).map((l) => l.instrument), 'the last beat was 13 s ago').to.deep.equal(['held/plants']);
    } finally {
      page.__conReady = own;
    }
  });

  it('an instrument that is FOLLOWING is not standing: another figure, or a newer view, begins the difference anew', () => {
    served(view({plants: 9}));
    for (let shown = 5; shown < 9; shown++) {
      rail({plants: String(shown)});
      expect(run(3_000)).to.deep.equal([]);
    }
    rail({plants: '8'});
    for (let i = 0; i < 4; i++) {
      served(view({plants: 9}));
      expect(run(3_000), 'a newer view: the product has something new to tell').to.deep.equal([]);
    }
  });

  it('the rail is read on the seat it SHOWS; a seat the view does not hold is not judged', () => {
    served(view({plants: 5}));
    rail({seat: 'red', plants: '99'});
    expect(run(10_000), 'red\'s plants are not in this view').to.deep.equal([]);
    served({...view(), players: [{color: 'red', plants: 4}]});
    expect(run(10_000).map((l) => l.applied)).to.deep.equal(['4']);
  });

  // (The addresses are the PRODUCT's own — relative. Written by hand with a slash before them, they proved a witness that
  //  heard none of the product's requests.)
  it('the truth is the last WHOLE view the page\'s own requests brought — the product\'s read of the answer is untouched', async () => {
    const answers: Record<string, unknown> = {
      [`${apiUrl(paths.API_PLAYER)}?id=p1`]: view({plants: 11}), [`${apiUrl(paths.API_WAITING_FOR)}?id=p1`]: {result: 'GO'}, [`${apiUrl(paths.PLAYER_INPUT)}?id=p1`]: {id: 'ERR'},
    };
    window.fetch = (async (url: string) => {
      const body = JSON.stringify(answers[url]);
      const make = (): unknown => ({ok: true, json: async () => JSON.parse(body), clone: make});
      return make();
    }) as unknown as typeof fetch;
    plantViewWitness();
    const model = await (await window.fetch(`${apiUrl(paths.API_PLAYER)}?id=p1`)).json() as {thisPlayer: {plants: number}};
    expect(model.thisPlayer.plants, 'the product reads its own answer').to.equal(11);
    await window.fetch(`${apiUrl(paths.API_WAITING_FOR)}?id=p1`);
    await window.fetch(`${apiUrl(paths.PLAYER_INPUT)}?id=p1`);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const kept = page.__tmTruthView as {view: {thisPlayer: {plants: number}}, n: number};
    expect([kept.view.thisPlayer.plants, kept.n], 'a refusal and a ping are no views').to.deep.equal([11, 1]);
  });

  describe('the forecast chips — «now» is the applied value, «then» is what the answer brings', () => {
    /** `[pool, now, then]` — a forecast of two figures; `[pool, step]` — a bare delta. */
    const chips = (list: Array<[string, number, number] | [string, number]>, more = false): void => {
      document.body.innerHTML = list.map(([pool, a, b]) => (b === undefined ?
        `<span data-chip-pool="${pool}" data-chip-step="${a}"></span>` :
        `<span data-chip-pool="${pool}" data-chip-now="${a}" data-chip-then="${b}"></span>`)).join('') + (more ? '<span data-chips-more>+2</span>' : '');
    };
    /** One press: the chips stand, the answer leaves and brings `after`. */
    const press = async (after: unknown, before: unknown = view(), standing: () => void = () => undefined, body?: unknown): Promise<Array<TruthLie>> => {
      window.fetch = (async () => {
        const make = (): unknown => ({ok: true, json: async () => JSON.parse(JSON.stringify(after)), clone: make});
        return make();
      }) as unknown as typeof fetch;
      delete page.__tmTruthPlanted;
      plantViewWitness();
      served(before as ReturnType<typeof view>);
      standing();
      await window.fetch(`${apiUrl(paths.PLAYER_INPUT)}?id=p1`, body === undefined ? undefined : {method: 'POST', body: JSON.stringify(body)});
      await new Promise((resolve) => setTimeout(resolve, 0));
      return run(300);
    };

    it('a stage that is over promises nothing to the next press: its screen on the way out, its receipt already answered — standing, it does', async () => {
      // (A trade is answered, its tokens still hold the colonies on the page, and the next press pays one energy elsewhere.)
      const stage = (mark: string, now: number): void => {
        document.body.innerHTML = `<section data-motion-surface="section" ${mark}><em data-chip-pool="stock/energy" data-chip-now="${now}" data-chip-then="${now + 7}"></em></section>`;
      };
      const step = (): Promise<Array<TruthLie>> => press(view({energy: 8}), view({energy: 9}));
      const said = async (): Promise<Array<string>> => (await step()).map((lie) => `${lie.instrument} ${lie.shown} ${lie.applied}`);
      stage('data-leave-waits-tokens="1"', 9);
      expect(await said(), 'it waits for its tokens to leave').to.deep.equal([]);
      stage('data-motion-leaving="1"', 9);
      expect(await said(), 'it is leaving').to.deep.equal([]);
      stage('data-chip-receipt=""', 2);
      expect(await said(), 'a receipt of the press before: 2 → 9 has come').to.deep.equal([]);
      stage('data-leave-waits-tokens="1"', 9);
      document.body.innerHTML += '<em data-chip-pool="stock/energy" data-chip-now="9" data-chip-then="7"></em>';
      expect(await said(), 'beside a promise of this press: only that one is read').to.deep.equal(['promise/stock/energy -2 -1']);
      stage('data-chip-receipt=""', 9);
      expect(await said(), 'CONTROL — a receipt of THIS press').to.deep.equal(['promise/stock/energy +7 -1']);
      stage('', 9);
      expect(await said(), 'CONTROL — the stage stands').to.deep.equal(['promise/stock/energy +7 -1']);
    });

    it('an answer is held to the view its press was made on, whatever a poll brought before it', async () => {
      /** One press whose answer is overtaken: the poll says `polled` while it is on its way, then it comes and says `after`. */
      const overtaken = async (then: number, polled: [number, number], after: [number, number]): Promise<Array<string>> => {
        const at = ([energy, taken]: [number, number]): unknown => ({...view({energy}), answersTaken: taken});
        let answer: () => void = () => undefined;
        const says = (v: unknown): unknown => ({ok: true, json: async () => v, clone: () => says(v)});
        window.fetch = ((url: string) => String(url).includes(paths.PLAYER_INPUT) ?
          new Promise((resolve) => {
            answer = () => resolve(says(at(after)));
          }) : Promise.resolve(says(at(polled)))) as unknown as typeof fetch;
        delete page.__tmTruthPlanted;
        plantViewWitness();
        served(at([2, 40]));
        chips([['stock/energy', 2, then]]);
        const pressed = window.fetch(`${apiUrl(paths.PLAYER_INPUT)}?id=p1`);
        await window.fetch(`${apiUrl(paths.API_PLAYER)}?id=p1`);
        await new Promise((resolve) => setTimeout(resolve, 0));
        answer();
        await pressed;
        await new Promise((resolve) => setTimeout(resolve, 0));
        return run(300).map((lie) => `${lie.instrument} ${lie.shown} ${lie.applied}`);
      };
      // (Game 600308: a trade gave seven, the seat paid one on another device, and the trade's own answer came last.)
      expect(await overtaken(9, [9, 41], [8, 42]), 'the seat went on elsewhere before the answer came').to.deep.equal([]);
      expect(await overtaken(9, [9, 41], [9, 41]), 'the poll brought the same word first').to.deep.equal([]);
      expect(await overtaken(7, [9, 41], [9, 41]), 'CONTROL — …and a broken promise is named all the same').to.deep.equal(['promise/stock/energy +5 +7']);
    });

    it('an answer the seat gave on another device is not this press\'s: two were taken between the views — with one, the promise is judged', async () => {
      const step = async (taken: number | undefined): Promise<Array<string>> => {
        chips([['stock/energy', 9, 16]]);
        const lies = await press({...view({energy: 8}), answersTaken: taken}, {...view({energy: 9}), answersTaken: 40});
        return lies.map((lie) => `${lie.instrument} ${lie.shown} ${lie.applied}`);
      };
      expect(await step(42), 'one here, one elsewhere').to.deep.equal([]);
      expect(await step(41), 'CONTROL — this press alone (a batch is one answer too)').to.deep.equal(['promise/stock/energy +7 -1']);
      expect(await step(undefined), 'CONTROL — a server that counts nothing').to.deep.equal(['promise/stock/energy +7 -1']);
    });

    it('a payment\'s row that takes nothing promises nothing; one that takes is held to what it takes', async () => {
      const row = (heat: number): void => {
        document.body.innerHTML = `<div class="con-payrow"><em class="con-payrow__stock" data-chip-pool="stock/heat" data-chip-now="8" data-chip-then="${heat}"></em></div>` +
          '<div class="con-payrow"><em class="con-payrow__stock" data-chip-pool="stock/megacredits" data-chip-now="20" data-chip-then="11"></em></div>';
      };
      row(8);
      expect(await press(view({megacredits: 11, heat: 14}), view({heat: 8})), 'the trade brought six heat').to.deep.equal([]);
      // (…and inside a surface with a name of its own: the row was known by its host's, and the host was the question then.)
      document.body.innerHTML = `<div data-motion-surface="task">${document.body.innerHTML}</div>`;
      expect(await press(view({megacredits: 11, heat: 14}), view({heat: 8})), 'the same bill in a window').to.deep.equal([]);
      row(6);
      expect((await press(view({megacredits: 11, heat: 14}), view({heat: 8}))).map((l) => [l.instrument, l.shown, l.applied])).to.deep.equal([['promise/stock/heat', '-2', '+6']]);
    });

    it('a step of a scale ANOTHER seat raised inside the answer is taken off, and not a unit more', async () => {
      const paid = (by: string | undefined, seq = 2) => ({seq, owner: 'blue', ...(by === undefined ? {} : {by}), gain: {kind: 'stock', resource: 'megacredits', amount: 2}});
      const before = view({}, {scaleStepRewards: [paid('red', 1)]});
      const after = (megacredits: number, by: string | undefined) => view({megacredits}, {scaleStepRewards: [paid('red', 1), paid(by)]});
      chips([['stock/megacredits', 20, 11]]);
      expect(await press(after(13, 'red'), before), '−9, and the bot\'s Venus paid 2').to.deep.equal([]);
      chips([['stock/megacredits', 20, 11]]);
      expect((await press(after(14, 'red'), before)).map((l) => l.applied), 'one more than that is still a lie').to.deep.equal(['-8']);
      chips([['stock/megacredits', 20, 11]]);
      expect((await press(after(13, 'blue'), before)).map((l) => l.applied), 'the viewer\'s own raise is the press\'s').to.deep.equal(['-7']);
    });

    it('…and so is what ANOTHER seat\'s tile paid the owner of the tile beside it', async () => {
      // (The pilot's game 351000: no card bought, «+0» — and the bot's corporation laid a city beside the viewer's tile in the same answer.)
      const grant = (placerColor: string, megacredits: number, seq = 2) => ({seq, spaceId: '47', placerColor, grants: [], ownerPayouts: [{sourceSpaceId: '19', ownerColor: 'blue', megacredits}]});
      const before = view({}, {aresAdjacencyGrants: [grant('red', 1, 1)]});
      const after = (megacredits: number, placer: string) => view({megacredits}, {aresAdjacencyGrants: [grant('red', 1, 1), grant(placer, 1)]});
      chips([['stock/megacredits', 20, 20]]);
      expect(await press(after(21, 'red'), before), 'nothing spent, and one for the tile').to.deep.equal([]);
      chips([['stock/megacredits', 20, 20]]);
      expect((await press(after(22, 'red'), before)).map((l) => l.applied), 'one more than that is still a lie').to.deep.equal(['+1']);
      chips([['stock/megacredits', 20, 20]]);
      expect((await press(after(21, 'blue'), before)).map((l) => l.applied), 'the viewer\'s own tile is the press\'s').to.deep.equal(['+1']);
    });

    it('a stage still unfolding is held to nothing: its price waits at nought under the reward that already stands', async () => {
      const stage = (opacity: string): void => {
        document.body.innerHTML = '<div class="con-colfocus"><em data-unfold-late style="opacity: 1" data-chip-pool="stock/megacredits" data-chip-now="11" data-chip-then="12"></em>' +
          `<div data-unfold-late style="opacity: ${opacity}"><em data-chip-pool="stock/megacredits" data-chip-now="20" data-chip-then="11"></em></div></div>`;
      };
      stage('0');
      expect(await press(view({megacredits: 13})), 'the price is not out yet').to.deep.equal([]);
      stage('1');
      expect((await press(view({megacredits: 13}))).map((l) => l.instrument), 'the whole of it stands').to.deep.equal(['promise/stock/megacredits']);
      expect(await press(view({megacredits: 12})), 'kept').to.deep.equal([]);
    });

    it('a promise the answer does not keep is named: «+1» said, +2 paid', async () => {
      chips([['stock/plants', 5, 6]]);
      const lies = await press(view({plants: 7}));
      expect(lies.map((l) => [l.instrument, l.shown, l.applied])).to.deep.equal([['promise/stock/plants', '+1', '+2']]);
      expect((truthScreens(lies)[0].findings as Array<{detail: string}>)[0].detail).to.equal('the chips on the screen said +1, the answer brought +2');
    });

    it('…and WHICH PRESS IT WAS: the names in the answer that was sent — its card, its cell', async () => {
      chips([['stock/plants', 5, 6]]);
      const sent = {type: 'or', index: 2, response: {type: 'projectCard', card: 'Immigrant City', placement: {spaceId: '34'}, payment: {megaCredits: 13}}};
      const [lie] = await press(view({plants: 7}), view(), undefined, sent);
      expect(lie.pressed).to.equal('Immigrant City · 34');
      expect((truthScreens([lie])[0].findings as Array<{detail: string}>)[0].detail).to.equal('the chips on the screen said +1, the answer brought +2 · pressed: Immigrant City · 34');
    });

    it('THE BOT\'S TURN INSIDE THE ANSWER: what the viewer has after it is not the press\'s alone — a turn of its own later hides nothing', async () => {
      const turn = (id: number | undefined, plants: number) => ({...view({plants}), game: {...(view() as {game?: object}).game, automa: id === undefined ? {} : {lastTurn: {id}}}});
      chips([['stock/plants', 5, 7]]);
      expect((await press(turn(4, 3) as never, turn(3, 5) as never)).map((l) => l.instrument), 'the cell paid two, a meteor shower took four').to.deep.equal([]);
      chips([['stock/plants', 5, 7]]);
      expect((await press(turn(3, 3) as never, turn(3, 5) as never)).map((l) => [l.instrument, l.shown, l.applied]), 'CONTROL — the same turn as before the press')
        .to.deep.equal([['promise/stock/plants', '+2', '-2']]);
    });

    it('A SCREEN PUT AWAY PROMISES NOTHING — in a document with no layout too: `v-show` writes its word on the element, and the bottle reads it there', async () => {
      const under = (hide: string) => {
        document.body.innerHTML = `<div class="con-boardwrap"${hide}><span data-chip-pool="stock/megacredits" data-chip-step="2"></span></div>`;
      };
      under(' style="display: none"');
      expect((await press(view({megacredits: 5}), view({megacredits: 10}))).map((l) => l.instrument)).to.deep.equal([]);
      under('');
      expect((await press(view({megacredits: 5}), view({megacredits: 10}))).map((l) => [l.instrument, l.shown, l.applied]), 'CONTROL — standing, it is held to its word')
        .to.deep.equal([['promise/stock/megacredits', '+2', '-5']]);
    });

    it('(the page\'s own root is nobody: its classes say the mode and the profile)', async () => {
      const own = document.body.className;
      document.body.className = 'console-mode con-profile-tv';
      try {
        chips([['stock/plants', 5, 6]]);
        expect((await press(view({plants: 7})))[0].by).to.equal(undefined);
      } finally {
        document.body.className = own;
      }
    });

    it('…and WHOSE CHIPS SAID IT: the surface they stand on, so a lie of another screen is not looked for on this one', async () => {
      document.body.innerHTML = '<div class="con-colfocus" data-motion-surface="colony-stage"><span data-chip-pool="stock/plants" data-chip-now="5" data-chip-then="6"></span></div>' +
        '<aside class="con-context"><b data-chip-pool="stock/plants" data-chip-step="3"></b></aside>';
      const [lie] = await press(view({plants: 7}));
      expect(lie.by).to.equal('colony-stage · con-context');
      expect((truthScreens([lie])[0].findings as Array<{detail: string}>)[0].detail).to.equal('the chips on the screen said +1 · +3, the answer brought +2 · chips of: colony-stage · con-context');
    });

    it('kept: one chip, a chain of two, one of two alternatives — and a pool that did not move is another press', async () => {
      chips([['stock/plants', 5, 7]]);
      expect(await press(view({plants: 7}))).to.deep.equal([]);
      expect((page.__tmTruthRead as Record<string, number>)['promise/stock/plants'], 'a kept promise is a COMPARED one — told from one nobody looked at').to.equal(1);
      chips([['stock/plants', 5, 6], ['stock/plants', 6, 9]]);
      expect(await press(view({plants: 9}))).to.deep.equal([]);
      chips([['stock/plants', 5, 6], ['stock/plants', 5, 8]]);
      expect(await press(view({plants: 8}))).to.deep.equal([]);
      chips([['stock/plants', 5, 6], ['tr', 21, 22]]);
      expect(await press(view())).to.deep.equal([]);
    });

    it('A STAGED PLAY LEAVES FROM THE BOARD: its promise is the sheet\'s and the cell\'s together, never the cell\'s alone', async () => {
      const board = '<div data-staged-plate></div><span data-chip-pool="tr" data-chip-step="1"></span>';
      const lies = async (sheet: string, after: number): Promise<Array<[string, string, string]>> => {
        const walked = (): void => {
          document.body.innerHTML = `<div class="con-composer con-composer--play">${sheet}</div>`;
          expect(run(1_000)).to.deep.equal([]);
          document.body.innerHTML = board;
        };
        return (await press(view({terraformRating: after}), view(), walked)).map((l) => [l.instrument, l.shown, l.applied]);
      };
      const two = '<span data-chip-pool="tr" data-chip-step="1"></span><span data-chip-pool="tr" data-chip-step="1"></span>';
      expect(await lies(two, 24), 'the sheet\'s two steps and the ocean\'s').to.deep.equal([]);
      expect(await lies(two, 25)).to.deep.equal([['promise/tr', '+1 · +1 · +1', '+4']]);
      expect(await lies(`${two}<i data-chips-more></i>`, 25), 'a sheet that folded some of its chips promised more than they say').to.deep.equal([]);
    });

    it('A PLAY THAT ENDS ON A COLONY OR A RESOLUTION: the step stands in the card\'s own workspace, and the sheet is half of the promise', async () => {
      const lies = async (step: string, after: number): Promise<Array<[string, string, string]>> => {
        const walked = (): void => {
          document.body.innerHTML = '<div class="con-composer con-composer--play"><span data-chip-pool="production/megacredits" data-chip-step="-2"></span></div>';
          run(1_000);
          document.body.innerHTML = `<div data-embed-slot><div class="${step}"><span data-chip-pool="production/megacredits" data-chip-step="1"></span></div></div>`;
          run(1_000);
        };
        return (await press(view({megacreditProduction: after}), view({megacreditProduction: 5}), walked)).map((l) => [l.instrument, l.shown, l.applied]);
      };
      expect(await lies('con-colfocus', 4), 'the card\'s two down, the colony\'s one up').to.deep.equal([]);
      expect(await lies('con-parl', 4)).to.deep.equal([]);
      expect(await lies('con-colfocus', 7)).to.deep.equal([['promise/production/megacredits', '-2 · +1', '+2']]);
      expect(await lies('con-plate', 4), 'CONTROL: another surface owes nothing to that sheet').to.deep.equal([['promise/production/megacredits', '+1', '-1']]);
    });

    it('THE PLATE LEAVES WITH THE PRESS, a beat before the request: the sheet it stood for is still the promise', async () => {
      const lies = async (phase: string, after: number): Promise<Array<[string, string, string]>> => {
        const cell = '<span data-chip-pool="stock/megacredits" data-chip-step="-8"></span>';
        const walked = (): void => {
          document.body.innerHTML = '<div class="con-composer con-composer--play"><span data-chip-pool="stock/megacredits" data-chip-now="60" data-chip-then="50"></span></div>';
          run(1_000);
          document.body.innerHTML = `<div data-placement-phase="locked"><div data-staged-plate></div>${cell}</div>`;
          run(1_000);
          document.body.innerHTML = `<div data-placement-phase="${phase}">${cell}</div>`;
        };
        return (await press(view({megacredits: after}), view({megacredits: 60}), walked)).map((l) => [l.instrument, l.shown, l.applied]);
      };
      expect(await lies('committing', 42), 'the card\'s 10 and the cell\'s 8').to.deep.equal([]);
      expect(await lies('committing', 41)).to.deep.equal([['promise/stock/megacredits', '-10 · -8', '-19']]);
      expect(await lies('navigate', 42), 'CONTROL: another pick on the board owes nothing to that sheet').to.deep.equal([['promise/stock/megacredits', '-8', '-18']]);
    });

    /* The autopilot's game 315107, 2026-12-28: the Asteroid's degree opened the ocean of 0 °C, and the ruling Greens' «+2» for ITS rating came with the
       cell. «−14 · +4» was held to the −12 of the first answer, the server already asking where the ocean goes. */
    it('A PROMISE PAID IN TWO ANSWERS is held to the end of its chain: the first asks for a cell, and what it left owed comes with the cell', async () => {
      const [START, ASKED] = [view({megacredits: 20}), {...view({megacredits: 8}), waitingFor: {type: 'space'}}];
      const chain = async (cell: string, after: number, asked: unknown = ASKED): Promise<Array<[string, string, string]>> => {
        const first = await press(asked, START, () => chips([['stock/megacredits', 20, 6], ['stock/megacredits', 4]]));
        const second = await press(view({megacredits: after}), asked, () => {
          document.body.innerHTML = `<div data-placement-phase="committing"><div class="con-context">${cell}</div></div>`;
        });
        return [...first, ...second].map((l) => [l.instrument, l.shown, l.applied]);
      };
      const names = '<span data-chip-pool="stock/megacredits" data-chip-step="2"></span>';
      expect(await chain('', 10), 'a cell that says nothing of it').to.deep.equal([]);
      expect(await chain(names, 10), 'a cell that names the two again').to.deep.equal([]);
      expect(await chain('', 9), 'the chain is over, and one is missing').to.deep.equal([['promise/stock/megacredits', '-14 · +4', '-11']]);
      expect((await chain('', 8, view({megacredits: 8})))[0], 'CONTROL: nothing asked after it, nothing owed').to.deep.equal(['promise/stock/megacredits', '-14 · +4', '-12']);
    });

    it('A STANDARD PROJECT pays with its cell, one view after its row was pressed: the row\'s promise and the cell\'s', async () => {
      const row = '<article data-stdp-card="Greenery"></article><span data-chip-pool="stock/megacredits" data-chip-now="500" data-chip-then="481"></span>';
      const board = '<div data-placement-phase="committing"><span data-due-price data-chip-pool="stock/megacredits" data-chip-step="-23"></span>' +
        '<span data-chip-pool="stock/megacredits" data-chip-step="-5"></span></div>';
      const lies = async (after: number, steps: number): Promise<Array<[string, string, string]>> => {
        const walked = (): void => {
          document.body.innerHTML = row;
          run(1_000);
          (page.__tmTruthView as {n: number}).n += steps;
          document.body.innerHTML = board;
        };
        return (await press(view({megacredits: after}), view({megacredits: 500}), walked)).map((l) => [l.instrument, l.shown, l.applied]);
      };
      expect(await lies(476, 1), 'the project less the corporation\'s 4, and the cell\'s 5').to.deep.equal([]);
      expect(await lies(470, 1)).to.deep.equal([['promise/stock/megacredits', '-19 · -23 · -5', '-30']]);
      expect(await lies(470, 3), 'a row read views ago says nothing of this press').to.deep.equal([]);
    });

    it('A CARD PLAYED BY A LAW is pressed from the LAW\'s stage: its price holds both, and it is the last sheet that stood', async () => {
      const lies = async (stage: string): Promise<Array<[string, string, string]>> => {
        const walked = (): void => {
          document.body.innerHTML = '<div class="con-composer con-composer--play"><span data-chip-pool="stock/megacredits" data-chip-step="-12"></span></div>';
          run(1_000);
          document.body.innerHTML = `<div class="con-composer"><div data-law-play-slot data-law-play-card="Mangrove">${stage}</div></div>`;
          run(2_000);
          document.body.innerHTML = '<div data-staged-plate></div>';
        };
        return (await press(view({megacredits: 2}), view({megacredits: 20}), walked)).map((l) => [l.instrument, l.shown, l.applied]);
      };
      expect(await lies('<span data-chip-pool="stock/megacredits" data-chip-now="20" data-chip-then="2"></span>'), 'the law\'s 6 and the card\'s 12').to.deep.equal([]);
      expect(await lies('<span data-chip-pool="stock/megacredits" data-chip-now="20" data-chip-then="14"></span>'), 'CONTROL: the law\'s price alone').to.deep.equal([['promise/stock/megacredits', '-6', '-18']]);
    });

    it('A STAGED CELL WHOSE SHEET WAS NEVER LOOKED AT is judged by nothing: its own chips are a part of the price', async () => {
      const walked = (plate: string) => (): void => {
        document.body.innerHTML = `${plate}<span data-chip-pool="stock/megacredits" data-chip-step="-8"></span>`;
      };
      expect(await press(view({megacredits: 2}), view({megacredits: 20}), walked('<div data-staged-plate></div>')), 'the card\'s 10 and the cell\'s 8').to.deep.equal([]);
      expect((await press(view({megacredits: 2}), view({megacredits: 20}), walked(''))).map((l) => [l.shown, l.applied]), 'CONTROL: no staged card').to.deep.equal([['-8', '-18']]);
    });

    it('A SHEET ALREADY PRESSED says nothing of the next press, however long it stands under the new view', async () => {
      const sheet = '<div class="con-composer con-composer--play"><span data-chip-pool="stock/steel" data-chip-step="-9"></span></div>';
      const played = (): void => {
        document.body.innerHTML = sheet;
        run(1_000);
      };
      expect(await press(view({steel: 11}), view({steel: 20}), played), 'the card itself: its nine steel').to.deep.equal([]);
      // …and, the sheet still leaving, the next press goes from the board: an action staged there, paid with four.
      const next = (): void => {
        run(1_000);
        document.body.innerHTML = '<div data-staged-plate></div>';
      };
      expect(await press(view({steel: 7}), view({steel: 11}), next), 'the action\'s four are not the card\'s nine').to.deep.equal([]);
    });

    it('A SHEET THAT LETS ITS CHIPS GO on its way out keeps the promise it was read with', async () => {
      const walked = (): void => {
        document.body.innerHTML = '<div class="con-composer con-composer--play"><span data-chip-pool="stock/megacredits" data-chip-step="-10"></span></div>';
        run(1_000);
        document.body.innerHTML = '<div class="con-composer con-composer--play"></div>';
        run(1_000);
        document.body.innerHTML = '<div data-staged-plate></div><span data-chip-pool="stock/megacredits" data-chip-step="-8"></span>';
      };
      expect(await press(view({megacredits: 2}), view({megacredits: 20}), walked), 'the card\'s 10 and the cell\'s 8').to.deep.equal([]);
      expect((await press(view({megacredits: 1}), view({megacredits: 20}), walked)).map((l) => [l.shown, l.applied]), 'CONTROL: one more was paid').to.deep.equal([['-10 · -8', '-19']]);
    });

    it('a bare delta beside the forecast is part of the promise: the payment says −3, the corporation\'s answer +4', async () => {
      chips([['stock/megacredits', 20, 17], ['stock/megacredits', 4]]);
      expect(await press(view({megacredits: 21}))).to.deep.equal([]);
      expect((await press(view({megacredits: 22}))).map((l) => [l.shown, l.applied])).to.deep.equal([['-3 · +4', '+2']]);
      chips([['stock/megacredits', 4]]);
      expect(run(10_000).filter((l) => l.instrument.startsWith('chip-now/')), 'a delta names no «now»').to.deep.equal([]);
      // A CHAIN THAT BEGINS WITH A BARE STEP — Nitrogen-Rich Asteroid: the degree's own «+1», then «22 → 24» over a rating of 21.
      const nowLies = (list: Array<[string, number, number] | [string, number]>): Array<string> => {
        served(view());
        chips(list);
        return run(10_000).filter((l) => l.instrument.startsWith('chip-now/')).map((l) => `${l.shown}/${l.applied}`);
      };
      expect(nowLies([['tr', 1], ['tr', 22, 24]]), 'what was named before it is taken off').to.deep.equal([]);
      expect(nowLies([['tr', 22, 24]]), 'CONTROL: with nothing before it').to.deep.equal(['22/21']);
      expect(nowLies([['tr', 22, 24], ['tr', 1]]), 'CONTROL: a step after it explains nothing').to.deep.equal(['22/21']);
    });

    it('ONE OF THE FIGURES IS THE ONE THE POOL COMES TO: a price «20 → 15» beside a gain «20 → 25» keeps the sum and shows 20 nowhere', async () => {
      chips([['stock/megacredits', 20, 12], ['stock/megacredits', 20, 25]]);
      const lies = await press(view({megacredits: 17}));
      expect(lies.map((l) => [l.instrument, l.shown, l.applied])).to.deep.equal([['end/stock/megacredits', '12 · 25', '17']]);
      expect((truthScreens(lies)[0].findings as Array<{detail: string}>)[0].detail).to.equal('the figures on the screen ended at 12 · 25, the pool came to 17');
      // Counted on from what the price left — the step and the end it comes to.
      document.body.innerHTML = '<span data-chip-pool="stock/megacredits" data-chip-now="20" data-chip-then="12"></span>' +
        '<span data-chip-pool="stock/megacredits" data-chip-step="5" data-chip-end="17"></span>';
      expect(await press(view({megacredits: 17}))).to.deep.equal([]);
      // …with a bare delta of a corporation's answer beside them.
      document.body.innerHTML += '<span data-chip-pool="stock/megacredits" data-chip-step="4"></span>';
      expect(await press(view({megacredits: 21}))).to.deep.equal([]);
      // Two alternatives: the one taken is on the screen.
      chips([['stock/megacredits', 20, 22], ['stock/megacredits', 20, 25]]);
      expect(await press(view({megacredits: 25}))).to.deep.equal([]);
    });

    it('what the press did not speak of is no broken promise: the end of a generation, and the bot moving the same scale further', async () => {
      chips([['stock/plants', 5, 6]]);
      expect(await press(view({plants: 9}, {generation: 2})), 'the income of a new generation').to.deep.equal([]);
      expect(await press(view({plants: 9}, {phase: 'parliament'})), 'the production before the sitting').to.deep.equal([]);
      expect(await press(view({plants: 9}, {phase: 'action'})), 'into the action phase nothing is paid').to.have.length(1);
      chips([['stock/plants', 5, 6]], true);
      expect(await press(view({plants: 9})), 'a line folded into «+N» says only a part of its promise').to.deep.equal([]);
      chips([['stock/megacredits', 4]]);
      document.body.innerHTML += '<span data-chips-partial></span>';
      expect(await press(view({megacredits: 55})), 'the start\'s rail says the table\'s answer alone — the corporation prints its own M€').to.deep.equal([]);
      chips([['stock/megacredits', 20, 14]]);
      const owing = {...view(), waitingFor: {bonusActionPrompt: {gains: [{resource: 'megacredits'}]}}};
      expect(await press(view({megacredits: 18}), owing), '«Фора» pays what it owes in the same answer').to.deep.equal([]);
      chips([['stock/plants', 5, 7]]);
      expect(await press(view({plants: 8}), {...view(), stagedPlacementPending: {card: 'Nuclear Zone', spaceId: '28'}}), 'the parked cell pays with the ocean asked before it').to.deep.equal([]);
      chips([['global/temperature', -30, -26]]);
      expect(await press(view({}, {temperature: -24})), 'the bot raised it too').to.deep.equal([]);
      expect((await press(view({}, {temperature: -28}))).map((l) => [l.instrument, l.shown, l.applied]), 'less than promised')
        .to.deep.equal([['promise/global/temperature', '+4', '+2']]);
    });

    it('a chip whose «now» is not the applied value stands on a stale forecast; the second chip of a chain does not', () => {
      window.fetch = (async () => undefined) as unknown as typeof fetch; // (this document has none: nothing is planted without it)
      plantViewWitness();
      served(view());
      chips([['stock/plants', 5, 6], ['stock/plants', 6, 7], ['production/plants', 1, 2]]);
      expect(run(10_000)).to.deep.equal([]);
      chips([['production/plants', 3, 4]]);
      expect(run(10_000).map((l) => [l.instrument, l.shown, l.applied])).to.deep.equal([['chip-now/production/plants', '3', '1']]);
    });
    it('A RECEIPT SAYS WHAT WAS PRESSED: past its press a stage keeps «before → after» — the same chips on a stage still to be pressed are a stale forecast', () => {
      window.fetch = (async () => undefined) as unknown as typeof fetch;
      plantViewWitness();
      served(view());
      const stage = (receipt: boolean) => {
        chips([['production/plants', 3, 4]]);
        document.body.innerHTML = `<div class="con-colfocus"${receipt ? ' data-chip-receipt' : ''}>${document.body.innerHTML}</div>`;
      };
      stage(true);
      expect(run(10_000), 'the trade plays, its receipt stands').to.deep.equal([]);
      stage(false);
      expect(run(10_000).map((l) => l.instrument), 'CONTROL — before the press it is a lie').to.deep.equal(['chip-now/production/plants']);
    });
    it('A FALL AFTER A RAISE starts at the peak: «THEN 7 → 6» over five oceans is no stale forecast, and the way up to it breaks nothing', async () => {
      const fall = '<span data-phase="Then"></span><i data-chip-pool="global/oceans" data-chip-now="7" data-chip-then="6"></i>';
      const five = view({}, {oceans: 5});
      const sheet = (html: string): void => {
        document.body.innerHTML = `<div class="con-composer--play">${html}</div>`;
      };
      sheet(fall);
      expect(await press(view({}, {oceans: 6}), five), 'the first of the two oceans on the way to seven').to.deep.equal([]);
      expect((await press(view({}, {oceans: 4}), five)).map((l) => l.instrument), 'the fall\'s own step, a table that raised nothing').to.deep.equal([]);
      expect((await press(view({}, {oceans: 8}), five)).map((l) => l.instrument), 'above the peak it named').to.deep.equal(['promise/global/oceans']);
      served(five);
      expect(run(9_000).map((l) => l.instrument), 'the peak is no «now»').to.deep.equal([]);
      // The control: the same figures with no «THEN» before them stand on a forecast of another planet.
      sheet(fall.slice(fall.indexOf('<i')));
      expect(run(9_000).map((l) => l.instrument)).to.deep.equal(['chip-now/global/oceans']);
    });
  });

  it('a lie is a screen of the census: its class and its figures, filed like any other', () => {
    const [screen] = truthScreens([{instrument: 'rail/plants', shown: '6', applied: '7', heldMs: 4100, moving: false, where: '1920×1080 |  |  | ГИДРОСЕТЬ', profile: 'tv'}]);
    expect([screen.key, screen.profile, screen.blocks]).to.deep.equal(['1920×1080 |  |  | ГИДРОСЕТЬ', 'tv', []]);
    expect((screen.findings as Array<{cls: string, detail: string}>)[0]).to.deep.include({cls: 'truth/rail/plants', detail: 'rail/plants shows 6, the server\'s last view says 7 — apart for 4.1 s'});
  });
});
