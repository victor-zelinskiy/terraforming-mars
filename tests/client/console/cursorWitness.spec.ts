import {expect} from 'chai';
import {gsap} from 'gsap';
import {setStoryWorld} from '@/client/console/story/storyBook';
import {CURSOR_LOST_LOOKS, CURSOR_MOVING_LOOKS, CursorLook, initialCursorSpell, observeCursor, readCursors} from '@/client/console/supervisor/cursorWitness';

/*
 * A CURSOR THAT WAS THERE IS THERE, AND IS SEEN (FREEZE ZERO, stage 9). Judged against the very screen's own past — a stage with no
 * cursor owes none — at rest, for looks in a row, once per screen.
 */
describe('the cursor of a standing screen', () => {
  const LOOK: CursorLook = {screen: 'hand:browse/|card#4', cls: 'hand:browse', rest: true, marked: 1, painted: 1};
  const said = (looks: ReadonlyArray<Partial<CursorLook>>): Array<string> => {
    let spell = initialCursorSpell();
    const out: Array<string> = [];
    for (const look of looks) {
      const next = observeCursor(spell, {...LOOK, ...look});
      spell = next.state;
      if (next.say !== undefined) {
        out.push(`${next.say.kind} ${next.say.cls} · ${next.say.what}`);
      }
    }
    return out;
  };
  const times = (n: number, look: Partial<CursorLook>): Array<Partial<CursorLook>> => Array.from({length: n}, () => look);
  const NONE = {marked: 0, painted: 0};
  const BELOW = {marked: 1, painted: 0, unseen: {why: 'clipped' as const, what: 'div.con-hand__slot--focused'}};

  it('a cursor that stood here and is gone is said — once, after its looks in a row', () => {
    expect(said([{}, ...times(CURSOR_LOST_LOOKS - 1, NONE)])).to.deep.eq([]);
    expect(said([{}, ...times(20, NONE)])).to.deep.eq(['gone hand:browse · no element of the surface carries the cursor any more']);
  });

  it('one the surface put by itself — its twin is the hero, its row\'s pick stands in its place — is not lost', () => {
    expect(said([{}, ...times(20, {...NONE, putBy: true})])).to.deep.eq([]);
    const root = document.createElement('div');
    root.innerHTML = '<i class="con-colonies__slot--focused" style="visibility: hidden"></i>';
    document.body.append(root);
    try {
      expect(readCursors(root)).to.deep.eq({marked: 0, painted: 0, putBy: true});
    } finally {
      root.remove();
    }
  });

  /* The pilot's game 315103, 2026-12-28: the chronology of a finished game in a page that measures nothing. */
  it('one a chart has no box to draw in yet is put by — the chart says so, and says it no more once it is measured', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div class="con-ovchart" data-cursor-unmeasured=""></div>';
    expect(readCursors(root)).to.deep.eq({marked: 0, painted: 0, putBy: true});
    root.querySelector('.con-ovchart')!.removeAttribute('data-cursor-unmeasured');
    expect(readCursors(root)).to.deep.eq({marked: 0, painted: 0});
  });

  it('one that nobody can see is said even where none was seen before', () => {
    expect(said(times(5, BELOW))).to.deep.eq(['unseen hand:browse · div.con-hand__slot--focused carries it (clipped)']);
  });

  /* E2E 51986358220, 2026-12-26: two words in 9 156 looks, and both of a panel still fading in on a page whose frames took seconds. */
  it('one that is still being MOVED is given the time of the longest motion, and is said when it is stuck', () => {
    const FADING = {marked: 1, painted: 0, unseen: {why: 'faded' as const, what: 'div.con-start__firstact-cta--focused', moving: true as const}};
    expect(said([...times(CURSOR_MOVING_LOOKS - 1, FADING), {}])).to.deep.eq([]);
    expect(said(times(CURSOR_MOVING_LOOKS, FADING)).length).to.eq(1);
  });

  /* The monkey, 2026-12-27 (#549): B on a card's stage, and its flight home lasts longer than three looks on a page of one frame a second. */
  it('one on a place whose card is on loan is on its way: the hand holds the slot empty until the card is home', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div class="con-hand__slot con-hand__slot--selected" data-on-loan="" style="opacity: 0"></div>';
    document.body.append(root);
    const slot = root.querySelector<HTMLElement>('.con-hand__slot')!;
    root.getBoundingClientRect = slot.getBoundingClientRect = () => new DOMRect(10, 10, 100, 100);
    try {
      expect(readCursors(root).unseen).to.include({why: 'faded', moving: true});
      slot.removeAttribute('data-on-loan');
      expect(readCursors(root).unseen?.moving, 'the same slot, the card home and unseen').to.eq(undefined);
    } finally {
      root.remove();
    }
  });

  it('a screen that never had one owes none; a screen that moves is not judged; a cursor back in time starts the count again', () => {
    expect(said(times(20, NONE)), 'a verdict to read').to.deep.eq([]);
    expect(said([{}, ...times(20, {...NONE, rest: false})]), 'its list is being dealt').to.deep.eq([]);
    expect(said([{}, NONE, NONE, {}, NONE, NONE, {}])).to.deep.eq([]);
    expect(said([{}, ...times(2, NONE), ...times(20, {...NONE, screen: 'hand:committed/|card#5', cls: 'hand:committed'})]), 'another screen').to.deep.eq([]);
  });

  it('one under ANOTHER workspace\'s surface is not seen — under its own host, or where the pointer says nothing, it is', () => {
    const box = (el: HTMLElement): HTMLElement => {
      el.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0}) as DOMRect;
      return el;
    };
    const sheet = box(document.createElement('div'));
    sheet.className = 'con-stdp';
    const row = document.createElement('div');
    sheet.append(row);
    const hand = box(document.createElement('div'));
    hand.className = 'con-hand';
    const slot = box(document.createElement('div'));
    slot.className = 'con-hand__slot con-hand__slot--selected';
    hand.append(slot);
    document.body.append(hand, sheet);
    const page = document as unknown as {elementsFromPoint?: (x: number, y: number) => ReadonlyArray<Element>};
    const was = page.elementsFromPoint;
    const read = (hits: ReadonlyArray<Element>) => {
      page.elementsFromPoint = () => hits;
      return readCursors(hand, '.con-stdp, .con-hand');
    };
    try {
      expect(read([row, sheet, slot, hand]).unseen, 'the panel lies over the card').to.deep.eq({why: 'covered', by: 'div.con-stdp', what: 'div.con-hand__slot--selected'});
      expect(read([slot, hand, row, sheet]).painted, 'the card lies over the panel').to.eq(1);
      expect(read([row, sheet]).painted, 'the card takes no pointer: nothing can be said').to.eq(1);
      sheet.append(hand);
      expect(read([row, slot, hand, sheet]).painted, 'the panel is the hand\'s own host').to.eq(1);
    } finally {
      page.elementsFromPoint = was;
      hand.remove();
      sheet.remove();
    }
  });

  it('the page is read: the mark, its box, the viewport, the scroller, the fade', () => {
    const root = document.createElement('div');
    const at = (el: HTMLElement, left: number, top: number, width: number, height: number): HTMLElement => {
      el.getBoundingClientRect = () => ({left, top, width, height, right: left + width, bottom: top + height, x: left, y: top}) as DOMRect;
      return el;
    };
    const list = at(document.createElement('div'), 0, 0, 400, 300);
    const row = document.createElement('div');
    row.className = 'con-sheet__row con-sheet__row--focused';
    const other = document.createElement('div');
    other.className = 'con-stage--focus-within con-colfocus';
    list.append(row, other);
    root.append(list);
    document.body.append(root);
    try {
      expect(readCursors(root), 'no layout: what is carried is what is shown').to.deep.eq({marked: 1, painted: 1});
      at(root, 0, 0, 800, 600);
      at(row, 10, 10, 100, 40);
      expect(readCursors(root)).to.deep.eq({marked: 1, painted: 1});
      list.style.overflow = 'hidden';
      at(row, 10, 400, 100, 40);
      expect(readCursors(root).unseen, 'and WHO hides it, with both boxes').to.deep.include({why: 'clipped', what: 'div.con-sheet__row--focused'});
      expect(readCursors(root).unseen?.by).to.match(/^\S+ 0,0–400,300 over 60,420$/);
      // An ancestor clips what it CONTAINS: a fixed element has left its static ancestors, and a box that is not there clips nothing.
      row.style.position = 'fixed';
      expect(readCursors(root), 'fixed: the scroller holds it no more').to.deep.eq({marked: 1, painted: 1});
      list.style.transform = 'translateX(1px)';
      expect(readCursors(root).unseen?.why, '…unless it is moved itself').to.eq('clipped');
      list.style.transform = '';
      row.style.position = 'absolute';
      expect(readCursors(root), 'absolute in a static scroller').to.deep.eq({marked: 1, painted: 1});
      list.style.position = 'relative';
      expect(readCursors(root).unseen?.why, '…and in one that contains it').to.eq('clipped');
      list.style.position = '';
      row.style.position = '';
      list.style.display = 'contents';
      expect(readCursors(root)).to.deep.eq({marked: 1, painted: 1});
      list.style.display = '';
      list.style.overflow = '';
      list.style.opacity = '0.2';
      expect(readCursors(root).unseen).to.deep.include({why: 'faded'});
      expect(readCursors(root).unseen?.by).to.match(/ 0\.20$/);
      expect(readCursors(root).unseen?.moving, 'nobody moves it').to.eq(undefined);
      list.className = 'con-start-firstact-enter-active';
      expect(readCursors(root).unseen?.moving, 'its own transition is on the way').to.eq(true);
      list.className = '';
      const tween = gsap.to(list, {opacity: 1, duration: 5});
      expect(readCursors(root).unseen?.moving, 'a tween is').to.eq(true);
      tween.kill();
      list.style.opacity = '';
      at(row, 10, 5_000, 100, 40);
      expect(readCursors(root).unseen).to.deep.include({why: 'off-screen'});
      expect(readCursors(root).unseen?.moving, 'it stands there').to.eq(undefined);
      // (The hand's album: a page still sliding in, its slot past the edge — E2E 52018594808.)
      const slide = gsap.to(list, {x: 100, duration: 5});
      expect(readCursors(root).unseen?.moving, 'its strip is on the way').to.eq(true);
      slide.kill();
      gsap.set(list, {clearProps: 'all'});
      setStoryWorld({layout: false});
      expect(readCursors(root), 'a page whose boxes are made up measures none').to.deep.eq({marked: 1, painted: 1});
      setStoryWorld({layout: true});
      at(row, 10, 10, 0, 0);
      expect(readCursors(root)).to.deep.eq({marked: 1, painted: 0, unseen: {why: 'no-box', by: '', what: 'div.con-sheet__row--focused'}});
    } finally {
      setStoryWorld({layout: true});
      root.remove();
    }
  });
});
