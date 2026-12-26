import {expect} from 'chai';
import {censusOwes, screenReader, ScreenCensusConfig, ScreenSeen} from '../e2e/screenReader';
import {createPilotPad, PAD_TAP_MS} from '../testing/padHands';
import type {LayoutRead} from '../e2e/layoutAuditJudge';

/*
 * THE PAGE HALF OF THE SCREEN CENSUS, on a document whose clock and pad are scripted (`tests/e2e/screenReader.ts`; what
 * a read MEANS is the layout audit's judge — `tests/console/layoutAuditJudge.spec.ts`).
 *
 * A SCREEN AFTER A PRESS IS ANOTHER STATE OF IT — and a press is not always a key. The census re-read a screen after a
 * `keydown`; a pilot that plays with a GAMEPAD (`tests/testing/padHands.ts`) emits none — the page polls its pad — so
 * under those hands a notice that surfaced under the pressed button, on the crumb it was pressed on, was never read.
 * The census hears a pad by the hardware's own word that its state moved (`Gamepad.timestamp`), and it NEVER reads a
 * button: a read of a button's state is what lets the pilot's press go, and a census that took it would take the press
 * away from the product.
 */
describe('the screen census\'s page reader — a screen is read at rest, and again after a press', () => {
  const FRAME = 16.7;
  const CFG: ScreenCensusConfig = {restFrames: 3, standMs: 1500, sceneStandMs: 400, confirmMs: 250, maxScreens: 40, max: 4000, units: '.pcard', unitsNotAsked: '.con-handreveal-layer'};
  type Pad = {index: number, timestamp?: number, buttons?: unknown};
  let clock = 1000;
  let reads = 0;
  let pads: Array<Pad | null> = [];
  let ownGetGamepads: PropertyDescriptor | undefined;

  const page = window as unknown as {__tmScreens?: unknown, __tmMotion?: {live: Set<number>}, __tmLayoutRead?: () => LayoutRead, __tmCensusShot?: (name: string) => unknown};
  const forget = () => {
    delete page.__tmScreens;
    delete page.__tmMotion;
    delete page.__tmLayoutRead;
    delete page.__tmCensusShot;
  };

  beforeEach(() => {
    forget();
    clock = 1000;
    reads = 0;
    pads = [];
    document.body.innerHTML = '<div class="con-root"><div class="con-wshead">ДЕЙСТВИЯ КАРТ › ПОКУПКА</div></div>';
    Object.defineProperty(document, 'timeline', {configurable: true, value: {get currentTime() {
      return clock;
    }}});
    page.__tmMotion = {live: new Set()};
    page.__tmLayoutRead = () => {
      reads++;
      return {viewport: [1920, 1080], page: [1920, 1080], texts: [], skipped: 0};
    };
    ownGetGamepads = Object.getOwnPropertyDescriptor(navigator, 'getGamepads');
    Object.defineProperty(navigator, 'getGamepads', {configurable: true, writable: true, value: () => pads});
  });
  afterEach(() => {
    // (The page's own globals go back as they were: this suite shares its document with every spec after it.)
    if (ownGetGamepads === undefined) {
      delete (navigator as unknown as {getGamepads?: unknown}).getGamepads;
    } else {
      Object.defineProperty(navigator, 'getGamepads', ownGetGamepads);
    }
    delete (document as unknown as {timeline?: unknown}).timeline;
    forget();
    document.body.innerHTML = '';
  });

  /** `n` frames of the page, a look of the census in each; the screens it read. */
  const frames = (n: number, cfg = CFG): Array<ScreenSeen> => {
    const seen: Array<ScreenSeen> = [];
    for (let i = 0; i < n; i++) {
      clock += FRAME;
      const v = screenReader(cfg);
      if (v !== null) {
        seen.push(v);
      }
    }
    return seen;
  };
  const key = (): void => {
    window.dispatchEvent(new window.KeyboardEvent('keydown', {key: 'Enter'}));
  };

  it('a screen at rest is read ONCE — and not again while nobody pressed anything', () => {
    const seen = frames(40);
    expect(seen.map((s) => s.moving)).to.deep.equal([false]);
    expect(seen[0].key).to.contain('ДЕЙСТВИЯ КАРТ › ПОКУПКА');
    expect(reads).to.equal(1);
  });

  it('a screen that never rests is read once its key has STOOD, said to be moving — and looked at ONCE MORE', () => {
    page.__tmMotion!.live.add(1);
    expect(frames(60)).to.deep.equal([]);
    const seen = frames(60);
    expect(seen.map((s) => [s.moving, s.confirm === true])).to.deep.equal([[true, false], [true, true]]);
    expect(seen[1].f - seen[0].f, 'the second look comes `confirmMs` after the first').to.equal(Math.ceil(CFG.confirmMs / FRAME));
    expect(frames(120), 'two looks, and no third').to.deep.equal([]);
  });

  describe('A SCENE HOLDS THE SCREEN FOR A BEAT, NOT FOR A REST', () => {
    const scene = (cls: string): void => {
      document.querySelector('.con-root')!.className = `con-root ${cls}`;
    };
    const camera = (cls: string): void => {
      let board = document.querySelector('.con-board');
      if (board === null) {
        board = document.createElement('div');
        document.querySelector('.con-root')!.appendChild(board);
      }
      board.className = `con-board ${cls}`;
    };

    it('a screen that wears a scene is read after the stand of a scene — long before the stand of an ordinary screen', () => {
      page.__tmMotion!.live.add(1);
      scene('con-root--terraformed');
      const sceneFrames = Math.ceil(CFG.sceneStandMs / FRAME);
      expect(frames(sceneFrames - 1)).to.deep.equal([]);
      const seen = frames(6);
      expect(seen.map((s) => s.moving)).to.deep.equal([true]);
      expect(seen[0].key).to.contain('con-root--terraformed');
    });

    it('the camera is part of what stands: the HELD frame of a scene is a screen of its own', () => {
      page.__tmMotion!.live.add(1);
      scene('con-root--terraformed');
      camera('con-board--pfocus con-board--pfocus-anim con-board--pfocus-ceremony');
      frames(10); // the flight in: too short to be read
      camera('con-board--pfocus con-board--pfocus-settled con-board--pfocus-ceremony');
      const seen = frames(Math.ceil((CFG.sceneStandMs + CFG.confirmMs) / FRAME) + 6);
      expect(seen.map((s) => [s.key.includes('pfocus-settled'), s.confirm === true])).to.deep.equal([[true, false], [true, true]]);
    });

    it('a scene that moved on before the second look leaves its first look alone (the judge says «unconfirmed»)', () => {
      page.__tmMotion!.live.add(1);
      scene('con-root--terraformed');
      const first = frames(Math.ceil(CFG.sceneStandMs / FRAME) + 2);
      expect(first.length).to.equal(1);
      scene('con-root--terraformed-returning');
      const next = frames(Math.ceil(CFG.sceneStandMs / FRAME) + 2);
      expect(next.map((s) => [s.key.includes('returning'), s.confirm === true]), 'the next read is the first look of the NEW screen').to.deep.equal([[true, false]]);
    });

    it('a screen read at rest owes no second look', () => {
      scene('con-root--terraformed');
      expect(frames(60).map((s) => [s.moving, s.confirm === true])).to.deep.equal([[false, false]]);
    });

    it('a key read only while MOVING is read once more when the page RESTS — the browse that stands under a scene\'s class', () => {
      page.__tmMotion!.live.add(1);
      scene('con-root--endgame');
      const beat = frames(Math.ceil((CFG.sceneStandMs + CFG.confirmMs) / FRAME) + 4);
      expect(beat.map((s) => [s.moving, s.confirm === true]), 'the beat: a look and its second look').to.deep.equal([[true, false], [true, true]]);
      page.__tmMotion!.live.delete(1); // the overview's pane has slid in: nothing moves any more
      const rest = frames(CFG.restFrames + 4);
      expect(rest.map((s) => [s.moving, s.key.includes('con-root--endgame')]), 'read once more, at rest').to.deep.equal([[false, true]]);
      expect(frames(60), 'and not again').to.deep.equal([]);
    });
  });

  it('a look says the LAYOUT PROFILE that drew it — the tv profile is the 4K mode on any viewport', () => {
    const had = Array.from(document.documentElement.classList).filter((c) => c.startsWith('con-profile-'));
    had.forEach((c) => document.documentElement.classList.remove(c));
    document.documentElement.classList.add('con-profile-tv');
    try {
      const seen = frames(40);
      expect(seen.map((s) => s.profile)).to.deep.equal(['tv']);
    } finally {
      document.documentElement.classList.remove('con-profile-tv');
      had.forEach((c) => document.documentElement.classList.add(c));
    }
  });

  it('the PANE a surface shows is part of the key: another tab of the overview is another screen', () => {
    document.querySelector('.con-root')!.insertAdjacentHTML('beforeend', '<div class="con-egov" data-screen-pane="egov:score"></div>');
    const first = frames(40);
    expect(first.map((s) => s.key.endsWith(' · egov:score'))).to.deep.equal([true]);
    document.querySelector('.con-egov')!.setAttribute('data-screen-pane', 'egov:cards');
    const next = frames(40);
    expect(next.map((s) => s.key.endsWith(' · egov:cards')), 'the next tab is read as a screen of its own').to.deep.equal([true]);
  });

  it('after a KEY the same screen is read again — once the page has rested after the press, never in its frame', () => {
    frames(10);
    key();
    expect(frames(CFG.restFrames - 1), 'the press begins a new rest').to.deep.equal([]);
    expect(frames(10).length).to.equal(1);
    expect(reads).to.equal(2);
  });

  it('after a PAD\'s press the same screen is read again — the pad\'s own word that its state moved', () => {
    const pad: Pad = {index: 0, timestamp: 1};
    pads = [pad, null, null, null];
    frames(10);
    expect(reads, 'the screen was read before the press').to.equal(1);
    pad.timestamp = 2; // (a button went down)
    expect(frames(CFG.restFrames - 1), 'the press begins a new rest').to.deep.equal([]);
    expect(frames(10).length).to.equal(1);
    expect(reads).to.equal(2);
    // …and a pad that says nothing new is no press.
    expect(frames(40)).to.deep.equal([]);
  });

  it('a look names the components it saw DRAWN, by their BEM blocks — the coverage map\'s evidence', () => {
    document.body.insertAdjacentHTML('beforeend',
      '<div class="con-dacts"><span class="con-dact con-dact--ready"><b class="con-dact__name">Птицы</b></span></div>' +
      '<div class="con-ptsel__rail con-ptsel--tight"></div><i class="con-hidden-plate"></i>');
    // (No layout in this document: an element that says it is not drawn is the one the browser would not draw.)
    (document.querySelector('.con-hidden-plate') as unknown as {checkVisibility: () => boolean}).checkVisibility = () => false;
    // (The page's own flags on `<html>` are no component — a whole suite leaves its profile there.)
    const hadFlag = document.documentElement.classList.contains('con-profile-probe');
    document.documentElement.classList.add('con-profile-probe');
    try {
      const seen = frames(40);
      expect(seen).to.have.length(1);
      expect(seen[0].blocks).to.deep.equal(['con-dact', 'con-dacts', 'con-ptsel', 'con-root', 'con-wshead']);
      expect(seen[0].states, '…and their states').to.deep.equal(['con-dact--ready', 'con-dact__name', 'con-ptsel--tight', 'con-ptsel__rail']);
      // Another look of the same document says what it had not stood on yet — and nothing twice.
      document.querySelector('.con-wshead')!.textContent = 'ДРУГОЙ ЭКРАН';
      document.querySelector('.con-dact')!.classList.replace('con-dact--ready', 'con-dact--blocked');
      const next = frames(40);
      expect(next.map((v) => v.states)).to.deep.equal([['con-dact--blocked']]);
    } finally {
      if (!hadFlag) {
        document.documentElement.classList.remove('con-profile-probe');
      }
    }
  });

  it('a declared MOTION layer drawn on any frame is said by a FLIGHT LOOK — once a profile, with no layout read, past the screens\' bound', () => {
    const cfg: ScreenCensusConfig = {...CFG, maxScreens: 1, flights: ['con-armfly']};
    document.body.insertAdjacentHTML('beforeend', '<div class="con-armfly con-armfly--idle"><i class="con-armfly__chip"></i></div>');
    const layer = document.querySelector('.con-armfly') as unknown as {checkVisibility: () => boolean};
    const chip = document.querySelector('.con-armfly__chip') as unknown as {checkVisibility: () => boolean};
    layer.checkVisibility = () => false;
    chip.checkVisibility = () => false;
    const first = frames(40, cfg);
    expect(first.map((v) => v.flight), 'the idle layer is not drawn: the screen alone, read once — the bound reached').to.deep.equal([undefined]);
    layer.checkVisibility = () => true; // the flight: the layer's root is drawn
    chip.checkVisibility = () => true;
    const flight = frames(3, cfg);
    expect(flight.map((v) => [v.flight, v.moving, v.blocks]), 'said at once, as the layer drawn moving').to.deep.equal([[true, true, ['con-armfly']]]);
    expect(reads, 'no layout read for it').to.equal(1);
    expect(frames(20, cfg), 'said once in this document').to.deep.equal([]);
  });

  it('a pad that APPEARS is a press (the browser shows a pad at its first press)', () => {
    frames(10);
    pads = [{index: 0, timestamp: 1}, null, null, null];
    expect(frames(10).length).to.equal(1);
    expect(reads).to.equal(2);
  });

  it('a pad with no timestamp of its own (a spec\'s plain stub) is never a press, and never an error', () => {
    pads = [{index: 0}, null, null, null];
    expect(frames(40).length).to.equal(1);
    expect(reads).to.equal(1);
  });

  it('a screen is read three times at most, whatever is pressed on it', () => {
    const pad: Pad = {index: 0, timestamp: 1};
    pads = [pad];
    frames(10);
    for (let i = 0; i < 6; i++) {
      pad.timestamp = (pad.timestamp ?? 0) + 1;
      key();
      frames(10);
    }
    expect(reads).to.equal(3);
  });

  it('…but a state nobody stood on is looked at whatever the count — once the page rests, and once', () => {
    for (let i = 0; i < 6; i++) {
      key();
      frames(10);
    }
    expect(reads, 'the key\'s count is spent').to.equal(3);
    document.querySelector('.con-root')!.insertAdjacentHTML('beforeend', '<div class="cm-maps__stage"><i class="cm-map--cursor"></i></div>');
    page.__tmMotion!.live.add(1);
    expect(frames(20), 'not while it moves in').to.have.length(0);
    page.__tmMotion!.live.clear();
    expect(frames(40).map((v) => v.states)).to.deep.equal([['cm-map--cursor', 'cm-maps__stage']]);
    // …and of a page that never rests: once it has STOOD, said to be moving.
    document.querySelector('.con-root')!.insertAdjacentHTML('beforeend', '<div class="con-tagpick__chip"></div>');
    page.__tmMotion!.live.add(2);
    key();
    const restless = frames(200);
    expect(restless.filter((v) => v.confirm !== true).map((v) => [v.moving, v.states])).to.deep.equal([[true, ['cm-map--cursor', 'cm-maps__stage', 'con-tagpick__chip']]]);
    page.__tmMotion!.live.clear();
    expect(frames(40).map((v) => v.states), 'and once more when it does').to.deep.equal([['con-tagpick__chip']]);
    // A state that stands undrawn, and a class that names no state of the console, are no news.
    document.querySelector('.con-root')!.insertAdjacentHTML('beforeend', '<div class="con-plate__hidden"></div><div class="pcard__title"></div>');
    (document.querySelector('.con-plate__hidden') as unknown as {checkVisibility: () => boolean}).checkVisibility = () => false;
    key();
    expect(frames(40)).to.have.length(0);
  });

  it('…and a state that comes BY ITSELF, with no key and no motion, is stood on while the rest goes on', () => {
    key();
    frames(60);
    document.querySelector('.con-root')!.insertAdjacentHTML('beforeend', '<div class="cmap__load cmap__load--error"></div>');
    const seen = frames(40);
    expect(seen.map((v) => [v.moving, v.states]), 'the refusal in the place of its waiting line').to.deep.equal([[false, ['cmap__load', 'cmap__load--error']]]);
    expect(frames(200), 'and once').to.have.length(0);
  });

  describe('A SCENARIO LETS ITS SCREEN BE SEEN — before it presses on, the census says whether it still owes this screen a look', () => {
    // (The journey of the points explorer opened an award's dossier on the couch, read it and pressed B inside the second a slow machine
    // needs for twelve quiet frames: the map listed the whole dossier as never stood on, 2026-12-25.)
    const stand = (html: string): void => {
      document.querySelector('.con-root')!.insertAdjacentHTML('beforeend', html);
    };

    it('owed while a state nobody stood on is drawn: `moving` while something moves, `resting` when nothing does — and paid by the look', () => {
      stand('<div class="con-vpx__inspect"></div>');
      page.__tmMotion!.live.add(1);
      frames(1);
      expect(censusOwes({waive: false})).to.equal('moving');
      page.__tmMotion!.live.clear();
      frames(1);
      expect(censusOwes({waive: false})).to.equal('resting');
      expect(frames(20)).to.have.length(1);
      expect(censusOwes({waive: false}), 'it was looked at').to.equal('');
    });

    it('a look taken while it moved is no look at rest: the screen is owed one still', () => {
      stand('<div class="con-vpx__inspect"></div>');
      page.__tmMotion!.live.add(1);
      expect(frames(200).length).to.be.greaterThan(0);
      expect(censusOwes({waive: false})).to.equal('moving');
    });

    it('a state is waited for once: what the hand gave up on never holds it again, a newer one does', () => {
      stand('<div class="con-vpx__inspect"></div>');
      page.__tmMotion!.live.add(1);
      frames(1);
      expect(censusOwes({waive: true})).to.equal('');
      expect(censusOwes({waive: false})).to.equal('');
      stand('<div class="con-vpx__preview-cells"></div>');
      expect(censusOwes({waive: false})).to.equal('moving');
    });

    it('nothing is owed by a page with no census, by the boot\'s veil, by a state that is not drawn, or past the screens\' bound', () => {
      stand('<div class="con-vpx__inspect"></div>');
      expect(censusOwes({waive: false}), 'no census has looked at this document').to.equal('');
      frames(1);
      stand('<div class="con-load"></div>');
      expect(censusOwes({waive: false}), 'the veil').to.equal('');
      document.querySelector('.con-load')!.remove();
      (document.querySelector('.con-vpx__inspect') as unknown as {checkVisibility: () => boolean}).checkVisibility = () => false;
      expect(censusOwes({waive: false}), 'undrawn').to.equal('');
      stand('<div class="con-vpx__rule"></div>');
      expect(censusOwes({waive: false})).to.equal('resting');
      frames(1, {...CFG, maxScreens: 0});
      expect(censusOwes({waive: false}), 'the bound is spent').to.equal('');
    });
  });

  describe('«WALK IT AGAIN, WITH PICTURES» — a look names its picture only where a camera stands', () => {
    it('with no camera a look carries no picture', () => {
      const seen = frames(10);
      expect(seen.length).to.equal(1);
      expect('shot' in seen[0]).to.equal(false);
    });

    it('with a camera every look asks for ITS picture once — after its read — and carries the name of that picture', () => {
      const asked: Array<{name: string, readsThen: number}> = [];
      page.__tmCensusShot = (name) => {
        asked.push({name, readsThen: reads});
      };
      const first = frames(10);
      key();
      const second = frames(10);
      expect([first.length, second.length]).to.deep.equal([1, 1]);
      expect(asked.map((a) => a.name)).to.deep.equal([first[0].shot, second[0].shot]);
      expect(asked.map((a) => a.readsThen), 'the read is taken before the picture is asked').to.deep.equal([1, 2]);
      expect(first[0].shot).to.not.equal(second[0].shot);
      // (A name a file can wear: the viewport, a stamp, the look's own number — nothing else.)
      expect(first[0].shot).to.match(/^\d+x\d+-[0-9a-z]+-1$/);
      expect(second[0].shot).to.match(/^\d+x\d+-[0-9a-z]+-2$/);
    });

    it('a camera that throws costs the look nothing but its picture', () => {
      page.__tmCensusShot = () => {
        throw new Error('the page closed under the camera');
      };
      const seen = frames(10);
      expect(seen.length).to.equal(1);
      expect('shot' in seen[0]).to.equal(false);
      expect(reads).to.equal(1);
    });
  });

  describe('THE CENSUS TAKES NO PRESS AWAY — it never reads a button', () => {
    it('the pilot\'s pad, pressed under the census, is still DOWN for the product\'s first read of it', () => {
      const pad = createPilotPad('Xbox 360 Controller (XInput STANDARD GAMEPAD)', () => clock);
      pads = [pad];
      frames(10);
      pad.press(0, PAD_TAP_MS);
      // The census looks at the page for far longer than a tap lasts…
      frames(Math.ceil(PAD_TAP_MS / FRAME) + 20);
      expect(pad.idle(), 'the press is still the product\'s to read').to.equal(false);
      // …and the product's poll, coming late, still finds the button down.
      expect(pad.buttons[0].pressed).to.equal(true);
      expect(reads, 'the press was heard all the same').to.equal(2);
    });

    it('a pad whose buttons count their reads is read zero times', () => {
      let buttonReads = 0;
      const pad = {index: 0, timestamp: 1, get buttons() {
        buttonReads++;
        return [];
      }};
      pads = [pad];
      frames(10);
      pad.timestamp = 2;
      frames(20);
      expect(buttonReads).to.equal(0);
    });

    it('CONTROL — a look that DID read the button lets the press go before the product has seen it', () => {
      const pad = createPilotPad('Xbox 360 Controller (XInput STANDARD GAMEPAD)', () => clock);
      pad.press(0, PAD_TAP_MS);
      expect(pad.buttons[0].pressed, 'the look that is not the product\'s').to.equal(true);
      clock += PAD_TAP_MS + FRAME;
      expect(pad.buttons[0].pressed, 'the product\'s poll comes late — and finds nothing').to.equal(false);
    });
  });
});
