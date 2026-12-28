import {expect} from 'chai';
import {flightNotBegun, FlightStage, LOOK_PATIENCE_MS, runToldTransfers, VEIL_LIFT_MS} from '@/client/console/resourceTransfer/toldTransfers';
import {declareStory, storyBookSnapshot} from '@/client/console/story/storyBook';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {PLACE_NOT_MOUNTED} from '@/client/console/resourceTransfer/transferEndVisible';
import {remoteVpOrigin} from '@/client/console/tilePlacement/consoleRemotePlacement';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * THE MOMENT THE PLAYER CHANGES THE SCREEN (CI's autopilot 51839136792, 2026-12-25 — #501 · #503 · #504). Whole games named three
 * tokens nobody saw, each in the fraction of a second around a press of the player's: a viewer closing over the rail, a sitting
 * folded under its payout, a board covered as a rival's tile landed. Each has its own true word, and none of them is a hole.
 */
const FLIGHT = declareStory('token:spec-told-flight', {says: 'a token of the spec', witness: 'touchdown', measured: true});
const MC: ResourceTransferSpec = {channel: 'stock', resource: 'megacredits', amount: 2};

describe('a told flight at the moment the player changes the screen', () => {
  let motion: MotionClock;
  let rail: HTMLElement;
  const at = (el: HTMLElement, left: number, top: number, w: number, h: number): HTMLElement => {
    el.getBoundingClientRect = () => ({left, top, width: w, height: h, right: left + w, bottom: top + h, x: left, y: top}) as DOMRect;
    return el;
  };
  beforeEach(() => {
    motion = installMotionClock();
    rail = document.createElement('div');
    rail.className = 'con-res__row--megacredits';
    rail.appendChild(at(document.createElement('span'), 40, 100, 60, 24)).className = 'con-res__digits';
    document.body.appendChild(rail);
  });
  afterEach(() => {
    rail.remove();
    motion.uninstall();
  });
  const tally = () => storyBookSnapshot().tally['token:spec-told-flight'];
  const untold = (): number => Object.values(tally()?.untold ?? {}).reduce((sum, n) => sum + n, 0);

  it('#503 — the surface was folded by the player: the numbers tick at once, the story is THEIR cut, nothing is untold', async () => {
    const landed: Array<ResourceTransferSpec> = [];
    let left = 0;
    const folded: FlightStage = {coveredByPlayer: () => undefined, takenDown: () => 'collapse'};
    const before = {untold: untold(), cut: tally()?.cut ?? 0};
    await motion.drive(runToldTransfers(FLIGHT, 'steel', {specs: [MC], source: {}, arrival: 'auto', onArrive: (spec) => landed.push(spec), onLeft: () => {
      left++;
    }}, folded), 'the folded flight');
    expect(landed, 'the counter ticked').to.deep.equal([MC]);
    expect(left, 'whoever waits for the departure is let go').to.equal(1);
    expect({untold: untold() - before.untold, cut: (tally()?.cut ?? 0) - before.cut}).to.deep.equal({untold: 0, cut: 1});
    // (The control: with nobody to have folded it, a flight with nowhere to be born is untold.)
    flightNotBegun(FLIGHT, 'no-source', 'the control');
    expect(untold() - before.untold).to.equal(1);
  });

  it('#501 — a look that is LIFTING is waited for: the tokens ask for the rail once the veil is gone — and never longer than its moment', async () => {
    const veil = document.createElement('div');
    veil.className = 'con-zoom-veil';
    document.body.appendChild(veil);
    const doc = document as unknown as {elementsFromPoint?: (x: number, y: number) => Array<Element>};
    const own = doc.elementsFromPoint;
    doc.elementsFromPoint = () => veil.isConnected ? [veil, rail] : [rail];
    let asked: number | undefined;
    const started = motion.now();
    const fly = (): Promise<void> => runToldTransfers(FLIGHT, 'the hub', {specs: [MC], source: {}, arrival: 'auto', onDegrade: () => {
      asked ??= motion.now();
    }});
    try {
      const flight = fly();
      await motion.advance(200);
      expect(asked, 'the veil still paints: nothing is asked of the engine').to.equal(undefined);
      veil.remove();
      await motion.drive(flight, 'the flight after the veil');
      expect((asked ?? 0) - started, 'asked in the moment it lifted').to.be.within(200, 400);
      // A veil of nobody's that STAYS (a plate of the game): the flight goes on without it, and says what it says.
      document.body.appendChild(veil);
      asked = undefined;
      const again = motion.now();
      await motion.drive(fly(), 'the flight under a standing veil');
      expect((asked ?? 0) - again).to.be.within(VEIL_LIFT_MS, VEIL_LIFT_MS + 200);
    } finally {
      doc.elementsFromPoint = own;
      veil.remove();
    }
  });

  it('A HOME THAT IS COMING BACK is waited for: the interface still faded after a ceremony, a moment from being a place — never longer', async () => {
    rail.style.opacity = '0.2';
    let asked: number | undefined;
    const fly = (): Promise<void> => runToldTransfers(FLIGHT, 'the last step', {specs: [MC], source: {}, arrival: 'auto', onDegrade: () => {
      asked ??= motion.now();
    }});
    const started = motion.now();
    const flight = fly();
    await motion.advance(200);
    expect(asked, 'the rail is at a fifth of its ink').to.equal(undefined);
    rail.style.opacity = '';
    await motion.drive(flight, 'the flight after the return');
    expect((asked ?? 0) - started, 'asked in the moment it is back').to.be.within(200, 400);
    rail.style.opacity = '0.2';
    asked = undefined;
    const again = motion.now();
    await motion.drive(fly(), 'the flight under an interface that stays away');
    expect((asked ?? 0) - again).to.be.within(VEIL_LIFT_MS, VEIL_LIFT_MS + 800);
  });

  it('A LOOK THE PLAYER OPENED is waited for as long as a glance lasts; whoever reads on has cut the tokens with their own press', async () => {
    const look = document.createElement('div');
    look.className = 'con-zoom';
    const veil = look.appendChild(document.createElement('div'));
    veil.className = 'con-zoom-veil';
    document.body.appendChild(look);
    const doc = document as unknown as {elementsFromPoint?: (x: number, y: number) => Array<Element>};
    const own = doc.elementsFromPoint;
    doc.elementsFromPoint = () => look.isConnected ? [veil, look, rail] : [rail];
    let asked: number | undefined;
    const fly = (): Promise<void> => runToldTransfers(FLIGHT, 'the glance', {specs: [MC], source: {}, arrival: 'auto', onDegrade: () => {
      asked ??= motion.now();
    }});
    try {
      const started = motion.now();
      const flight = fly();
      await motion.advance(1_500);
      expect(asked, 'a glance of a second and a half: nothing has left').to.equal(undefined);
      look.remove();
      await motion.drive(flight, 'the flight after the glance');
      expect((asked ?? 0) - started, 'the tokens leave as it closes').to.be.within(1_500, 1_700);
      document.body.appendChild(look);
      asked = undefined;
      const again = motion.now();
      const before = {untold: untold(), cut: tally()?.cut ?? 0};
      await motion.drive(fly(), 'the flight under a card that is read');
      // (…and the engine's own look for a home that shows itself, on top.)
      expect((asked ?? 0) - again, 'the game never waits for a reader').to.be.within(LOOK_PATIENCE_MS, LOOK_PATIENCE_MS + 800);
      expect({untold: untold() - before.untold, cut: (tally()?.cut ?? 0) - before.cut}).to.deep.equal({untold: 0, cut: 1});
    } finally {
      doc.elementsFromPoint = own;
      look.remove();
    }
  });

  /*
   * THE PLAYER ENDED THE SCENE WHILE ITS TOKENS WAITED FOR THEIR LOOK TO CLOSE (the monkey's `board-of-directors-draw`, #535: two presses over a risen
   * card — skipped —, the numbers there at once, and a moment later its tokens left a card that was gone).
   */
  it('a scene the player has ended meanwhile: nothing leaves after the wait, and it is their cut', async () => {
    const look = document.createElement('div');
    look.className = 'con-zoom';
    const veil = look.appendChild(document.createElement('div'));
    veil.className = 'con-zoom-veil';
    document.body.appendChild(look);
    const doc = document as unknown as {elementsFromPoint?: (x: number, y: number) => Array<Element>};
    const own = doc.elementsFromPoint;
    doc.elementsFromPoint = () => look.isConnected ? [veil, look, rail] : [rail];
    let ended: 'hurry' | undefined;
    let asked = 0;
    const landed: Array<ResourceTransferSpec> = [];
    try {
      const before = {untold: untold(), cut: tally()?.cut ?? 0};
      const flight = runToldTransfers(FLIGHT, 'the risen card', {specs: [MC], source: {}, arrival: 'auto', onArrive: (spec) => landed.push(spec), onDegrade: () => {
        asked++;
      }}, {coveredByPlayer: () => undefined, takenDown: () => ended});
      await motion.advance(500);
      ended = 'hurry';
      look.remove();
      await motion.drive(flight, 'the flight nobody waits for');
      expect({asked, landed: landed.length}, 'the engine is not asked; what was held is let go').to.deep.equal({asked: 0, landed: 1});
      expect({untold: untold() - before.untold, cut: (tally()?.cut ?? 0) - before.cut}).to.deep.equal({untold: 0, cut: 1});
    } finally {
      doc.elementsFromPoint = own;
      look.remove();
    }
  });

  it('A PLACE THE HOST NAMES ITSELF is waited for as the rail is: a rival\'s chip that is fading back in, or under the wire\'s alert', async () => {
    // (Autopilot 51904951597: a rival's plants, game 305011 — the strip was coming back in; game 305004 — «Ошибка сети» stood over it.)
    const chip = at(document.createElement('span'), 400, 10, 20, 20);
    chip.className = 'con-status__dot';
    document.body.appendChild(chip);
    const alert = document.createElement('div');
    alert.className = 'con-alert';
    const doc = document as unknown as {elementsFromPoint?: (x: number, y: number) => Array<Element>};
    const own = doc.elementsFromPoint;
    doc.elementsFromPoint = () => alert.isConnected ? [alert, chip] : [chip];
    let landed: number | undefined;
    const fly = (): Promise<void> => runToldTransfers(FLIGHT, 'a rival\'s token', {
      specs: [MC], source: {point: {x: 200, y: 200}}, destinationOf: () => ({el: chip, fx: 0.5, fy: 0.5}), arrival: 'auto',
      onArrive: () => {
        landed ??= motion.now();
      },
      onDegrade: (_spec, why) => missed.push(why),
    });
    const missed: Array<string> = [];
    try {
      chip.style.opacity = '0.2';
      const back = fly();
      await motion.advance(300);
      expect(landed, 'the strip is still coming back').to.equal(undefined);
      chip.style.opacity = '';
      await motion.drive(back, 'the flight once the strip is back');
      // (No layer to fly in under jsdom: what is asked is that the place was THERE when the tokens asked for it.)
      expect(missed, 'the chip was a place to land on').to.not.include('no-destination');
      landed = undefined;
      document.body.appendChild(alert);
      const under = fly();
      await motion.advance(1_500);
      expect(landed, 'the alert still stands').to.equal(undefined);
      alert.remove();
      await motion.drive(under, 'the flight once the alert is dismissed');
      expect(missed, 'and so it was here').to.not.include('no-destination');
      expect(landed !== undefined, 'the numbers ticked').to.equal(true);
    } finally {
      doc.elementsFromPoint = own;
      alert.remove();
      chip.remove();
    }
  });

  it('#512 — nowhere to land says WHY: the place was not in the document, or it stood there with no size', async () => {
    const card: ResourceTransferSpec = {channel: 'card-resource', resource: 'microbe', amount: 3, targetCard: 'Extremophiles' as never};
    const why: Array<string | undefined> = [];
    const fly = (): Promise<void> => runToldTransfers(FLIGHT, 'the law', {
      specs: [card], source: {point: {x: 50, y: 50}}, arrival: 'auto', onDegrade: (_spec, reason, detail) => why.push(`${reason}: ${detail}`)});
    await motion.drive(fly(), 'no card on screen');
    const slot = at(document.createElement('div'), 300, 200, 0, 0);
    slot.className = 'con-cards__slot';
    slot.setAttribute('data-zoom-slot', 'Extremophiles');
    document.body.appendChild(slot);
    try {
      await motion.drive(fly(), 'a card with no box');
    } finally {
      slot.remove();
    }
    expect(why[0]).eq(`no-destination: ${PLACE_NOT_MOUNTED}`);
    expect(why[1]).contains('.con-cards__slot[data-zoom-slot="Extremophiles"] (empty');
  });

  it('#504 — a city\'s point with no landed neighbour on record is born on the city itself', () => {
    const cell = at(document.createElement('div'), 300, 200, 60, 70);
    cell.className = 'board-space';
    cell.setAttribute('data_space_id', '16');
    document.body.appendChild(cell);
    try {
      const share = {source: {kind: 'city' as const, space: '16'}, points: 1};
      expect(remoteVpOrigin(share, []), 'the city that earned it').to.deep.equal({x: 330, y: 235});
      expect(remoteVpOrigin({source: {kind: 'greenery' as const}, points: 1}, []), 'no cell of its own: nothing is made up').to.equal(undefined);
    } finally {
      cell.remove();
    }
  });
});
