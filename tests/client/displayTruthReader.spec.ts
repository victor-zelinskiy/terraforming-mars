import {expect} from 'chai';
import {displayTruthReader, plantViewWitness, TruthConfig, TruthLie, truthScreens} from '../e2e/displayTruthReader';

/*
 * DISPLAY TRUTH — the page half (`tests/e2e/displayTruthReader.ts`), on a scripted document and clock: an instrument that
 * STANDS telling another figure than the server's last view is a lie; one that follows it, or waits out a beat, is not.
 */
describe('the display-truth reader — a figure on the screen against the server\'s last word', () => {
  const CFG: TruthConfig = {everyMs: 250, standMs: 4000, max: 10};
  const page = window as unknown as {__tmTruthView?: unknown, __tmTruthState?: unknown, __tmTruthPlanted?: unknown, __tmMotion?: unknown};
  let clock = 0;
  let ownNow: typeof performance.now;
  let ownFetch: typeof fetch;
  const forget = (): void => {
    delete page.__tmTruthView;
    delete page.__tmTruthState;
    delete page.__tmTruthPlanted;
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

  it('the truth is the last WHOLE view the page\'s own requests brought — the product\'s read of the answer is untouched', async () => {
    const answers: Record<string, unknown> = {'/api/player?id=p1': view({plants: 11}), '/api/waitingfor?id=p1': {result: 'GO'}, '/player/input?id=p1': {id: 'ERR'}};
    window.fetch = (async (url: string) => {
      const body = JSON.stringify(answers[url]);
      const make = (): unknown => ({ok: true, json: async () => JSON.parse(body), clone: make});
      return make();
    }) as unknown as typeof fetch;
    plantViewWitness();
    const model = await (await window.fetch('/api/player?id=p1')).json() as {thisPlayer: {plants: number}};
    expect(model.thisPlayer.plants, 'the product reads its own answer').to.equal(11);
    await window.fetch('/api/waitingfor?id=p1');
    await window.fetch('/player/input?id=p1');
    await new Promise((resolve) => setTimeout(resolve, 0));
    const kept = page.__tmTruthView as {view: {thisPlayer: {plants: number}}, n: number};
    expect([kept.view.thisPlayer.plants, kept.n], 'a refusal and a ping are no views').to.deep.equal([11, 1]);
  });

  it('a lie is a screen of the census: its class and its figures, filed like any other', () => {
    const [screen] = truthScreens([{instrument: 'rail/plants', shown: '6', applied: '7', heldMs: 4100, moving: false, where: '1920×1080 |  |  | ГИДРОСЕТЬ', profile: 'tv'}]);
    expect([screen.key, screen.profile, screen.blocks]).to.deep.equal(['1920×1080 |  |  | ГИДРОСЕТЬ', 'tv', []]);
    expect((screen.findings as Array<{cls: string, detail: string}>)[0]).to.deep.include({cls: 'truth/rail/plants', detail: 'rail/plants shows 6, the server\'s last view says 7 — apart for 4.1 s'});
  });
});
