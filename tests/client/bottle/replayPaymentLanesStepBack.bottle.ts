/*
 * PILOT-RULE stepped-commit, WALKED (FREEZE ZERO, stage M ⑨ — `tests/e2e/pilotRuleLedger.json`).
 *
 * On a layout that steps by LB / RB with no meter, the autopilots read the commit off the bar and press it once it is
 * lit: never LB, never B (CI's game 153040: a card effect's payment on the bare task host, «LB −1 · RB +1 · RT MAX ·
 * X Pay»). Walked nowhere. This replay walks it by the player's keys on a REAL payment the server asks: Helion (heat
 * pays as M€) with Galilean Mining, whose play asks to pay 5 M€. On the payment the player steps a lane down with LB
 * (nothing sent), B minimizes (the question stays the server's, nothing sent), the player comes back and pays with the
 * lit commit. The server takes exactly 5 M€ of value, and Galilean Mining's titanium production stands.
 *
 * …AND THE STEP STANDS IN ONE ROOM, whichever way the player came to it: its source (Galilean Mining) in the seat, the
 * shelf «РАЗЫГРАНО» stepped back. A step was seated by a DRAW's event alone — a payment has none: on the first showing
 * the seat was empty and the shelf lay over the lanes, and after B and back the same step stood as it should (found by
 * the page itself, the freeze gate of 2026-12-13).
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';

/** The synthetic layout's own geometry: what a bottle cannot measure is never this walk's. */
const GEOMETRY = /^wait-graph\/ceiling\/board-glide|^scene-transition\/hold-bound\/board-fit/;
const isInput = (method: string, url: string): boolean => method === 'POST' && url.includes('player/input');

describe('replay · LB and B on a payment\'s lanes (pilot rule stepped-commit)', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;
  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => isInput(r.method, r.url)).length;
  const broken = (live: ConsoleBottle): Array<string> => live.liveness().defects.map((d) => `${d.cls}×${d.count}`).filter((d) => !GEOMETRY.test(d));

  it('Helion pays Galilean Mining\'s 5 M€: LB, B, back, the lit commit — the server takes 5 M€ of value', async () => {
    const server = bottleServer();
    const table = server.bootNewGame(1, {
      // (The test mode's starting stock: heat in hand, so the 5 M€ is a choice of lanes — with M€ alone the server pays it.)
      preludeExtension: true, corporateEra: true, testMode: true,
      customCorporationsList: [CardName.HELION], customPreludes: [CardName.GALILEAN_MINING, CardName.ALLIED_BANK],
    }, '-payment-lanes');
    const viewer = table.seats[0].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(3_000);
    const opened = await server.answerAs(viewer, {type: 'initialCards', responses: [
      {type: 'card', cards: [CardName.HELION]}, {type: 'card', cards: [CardName.GALILEAN_MINING, CardName.ALLIED_BANK]}, {type: 'card', cards: []},
    ]} as never);
    expect(opened.status, opened.body.slice(0, 200)).to.equal(200);
    const truth = () => server.seatTruth(viewer);
    // The preludes: A on what the screen offers until the server asks the payment (Galilean Mining's 5 M€).
    const trail: Array<string> = [];
    for (let i = 0; i < 30 && truth().waitingFor !== 'payment'; i++) {
      await live.advance(1_000);
      const a = live.offered().find((o) => o.key === 'Enter');
      if (a !== undefined) {
        trail.push(`A «${a.label}» (${truth().waitingFor})`);
        await live.press('Enter');
      }
    }
    expect(truth().waitingFor, `the payment is asked (${trail.slice(-6).join(' / ')}; bar «${live.bar()}»)`).to.equal('payment');
    const payBar = (): boolean => /Pay|Оплатить/.test(live.bar()) && live.offered().some((o) => o.key === 'KeyQ' || o.key === 'KeyE');
    for (let i = 0; i < 15 && !payBar(); i++) {
      await live.advance(1_000);
      if (!payBar() && live.frames().length === 0 && live.offered().some((o) => o.key === 'Enter')) {
        await live.press('Enter'); // (the plate that announces the decision, when the screen holds one)
      }
    }
    expect(payBar(), `the lanes stand (bar «${live.bar()}», frames ${live.frames().join(' > ')})`).to.equal(true);
    await live.advance(1_500);
    const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
    const room = () => ({
      source: doc().querySelector('[data-embed-source-slot]')?.getAttribute('data-start-seat-card') ?? 'nobody',
      // (The release is a tween's own inline visibility — `runPlayedDockRelease`.)
      shelf: doc().querySelector<HTMLElement>('.con-splayed')?.style.visibility === 'hidden' ? 'released' : 'stands',
    });
    const STEP_ROOM = {source: CardName.GALILEAN_MINING, shelf: 'released'};
    expect(await live.until(() => room().source === STEP_ROOM.source && room().shelf === STEP_ROOM.shelf, 6_000, 100),
      `the payment stands beside its source, the shelf has stepped back (${JSON.stringify(room())})`).to.equal(true);
    const me = () => live.view()?.thisPlayer;
    const before = {megacredits: me()?.megacredits ?? 0, heat: me()?.heat ?? 0, titanium: me()?.titaniumProduction ?? 0};
    const sentBefore = posts(live);
    const steps: Array<string> = [];
    const press = async (key: BottleKey, what: string, gap = 800): Promise<void> => {
      await live.press(key);
      await live.advance(gap);
      steps.push(`${what}: bar «${live.bar().replace(/\s+/g, ' ').slice(0, 70)}»`);
    };
    // The lanes as the payment shows them: which unit, how many leave, which row the cursor is on.
    const lanes = (): Array<{unit: string, used: number, focused: boolean}> => [...doc().querySelectorAll('.con-payrow[data-pay-unit]')].map((row) => ({
      unit: row.getAttribute('data-pay-unit') ?? '',
      used: Number(row.querySelector('.con-payrow__used')?.textContent?.trim() ?? 'NaN'),
      focused: row.classList.contains('con-payrow--focused'),
    }));
    const mix = (): string => lanes().map((lane) => `${lane.unit}:${lane.used}${lane.focused ? '*' : ''}`).join(' ');
    const openMix = mix();
    // RB puts one unit on the lane in focus (the payment rebalances), and LB takes it back: the mix the player opened on.
    await press('KeyE', 'RB');
    const stepped = mix();
    expect(stepped, `RB moves the mix (${openMix} → ${stepped})`).to.not.equal(openMix);
    // WALKS PILOT-RULE stepped-commit
    await press('KeyQ', 'LB');
    expect({mix: mix(), sent: posts(live) - sentBefore, asked: truth().waitingFor},
      `LB takes the unit back off the lane in focus, nothing is sent (${openMix} → ${stepped} → …; ${steps.join(' / ')})`)
      .to.deep.equal({mix: openMix, sent: 0, asked: 'payment'});
    await press('Escape', 'B', 1_500);
    expect({lanes: payBar(), sent: posts(live) - sentBefore, asked: truth().waitingFor}, `B minimizes: the question stays the server's, nothing is sent (${steps.join(' / ')})`)
      .to.deep.equal({lanes: false, sent: 0, asked: 'payment'});
    for (let i = 0; i < 6 && !payBar(); i++) {
      await press(live.offered().some((o) => o.key === 'Enter') ? 'Enter' : 'Escape', 'back', 1_200);
    }
    expect(payBar(), `the player is back on the lanes (${steps.join(' / ')})`).to.equal(true);
    expect(room(), 'the same room as on the first showing').to.deep.equal(STEP_ROOM);
    // The commit the bar lights: X «Pay» once lit; otherwise RT (MAX) pours the lane in focus first.
    const age = truth().gameAge;
    for (let i = 0; i < 6 && truth().gameAge === age; i++) {
      const lit = live.offered().some((o) => o.key === 'KeyX' && /Pay|Оплатить/.test(o.label));
      await press(lit ? 'KeyX' : 'Period', lit ? 'X' : 'RT', 1_500);
    }
    expect(truth().gameAge, `the lit commit pays (${steps.join(' / ')})`).to.not.equal(age);
    await live.advance(12_000);
    const after = {megacredits: me()?.megacredits ?? 0, heat: me()?.heat ?? 0, titanium: me()?.titaniumProduction ?? 0};
    expect({paid: (before.megacredits - after.megacredits) + (before.heat - after.heat), titanium: after.titanium, sends: posts(live) - sentBefore},
      `the server took 5 M€ of value, from one answer (${JSON.stringify(before)} → ${JSON.stringify(after)})`)
      .to.deep.equal({paid: 5, titanium: before.titanium, sends: 1});
    expect(broken(live), 'nothing broke on the way').to.deep.equal([]);
  });
});
