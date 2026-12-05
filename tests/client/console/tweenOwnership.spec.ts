import {expect} from 'chai';
import {gsap} from 'gsap';
import {isOwnedForTween, owned, ownForTween, ownLeave, releaseLeave} from '@/client/console/surfaceMotion/tweenOwnership';

/*
 * A TWEEN OWNS ITS PROPERTY — the script side (`src/client/console/surfaceMotion/tweenOwnership.ts`).
 *
 * While a script writes an element frame by frame, the element's stylesheet transition is suspended (the attribute
 * `data-tween-owned`, read by one rule of the sheet) and given back where the writing ENDS — completed, interrupted, or with its timeline. What a
 * browser shows of the class is the motion witness's (`fought`); this spec pins the ownership itself: it is taken
 * before the first write, counted, and never left behind — a hold that outlived its tween would silently take a
 * state's transition (a cursor's lift, a dim) away from the element for good.
 */
describe('a tween owns its property — the script side', () => {
  const made: Array<HTMLElement> = [];
  const box = (): HTMLElement => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    made.push(el);
    return el;
  };
  afterEach(() => {
    for (const el of made.splice(0, made.length)) {
      gsap.killTweensOf(el);
      el.remove();
    }
  });

  it('taken NOW — the mark `data-tween-owned` — and given back once, however often the release is called', () => {
    const el = box();
    const release = ownForTween([el, null, undefined]);
    expect(el.hasAttribute('data-tween-owned')).to.eq(true);
    expect(isOwnedForTween(el)).to.eq(true);
    release();
    expect(el.hasAttribute('data-tween-owned')).to.eq(false);
    expect(isOwnedForTween(el)).to.eq(false);
    // …and a second owner's hold is not undone by the first one's release being called again.
    const second = ownForTween([el]);
    release();
    expect(el.hasAttribute('data-tween-owned'), 'the second owner still holds it').to.eq(true);
    second();
    expect(el.hasAttribute('data-tween-owned')).to.eq(false);
  });

  it('the mark is an ATTRIBUTE: nothing inline is written, and an inline transition the element carries is left alone', () => {
    // (A bound `:style` replaces the inline style at its next patch; the attribute survives it — and the sheet's
    // `[data-tween-owned] { transition: none !important; }` outranks whatever a binding writes inline.)
    const el = box();
    el.style.setProperty('transition', 'opacity 0.2s');
    el.style.setProperty('opacity', '0.5');
    const release = ownForTween([el]);
    expect(el.getAttribute('style'), 'the inline style is left to the template').to.contain('opacity 0.2s').and.to.contain('0.5');
    // The patch of a string-bound style: the whole inline style replaced — the hold stands.
    el.setAttribute('style', 'opacity: 1');
    expect(el.hasAttribute('data-tween-owned'), 'the hold survives a style patch').to.eq(true);
    release();
    expect(el.hasAttribute('data-tween-owned')).to.eq(false);
    expect(el.getAttribute('style'), 'and the release wrote nothing inline').to.eq('opacity: 1');
  });

  it('COUNTED: a tween that takes over from another never has the transition returned under it', () => {
    const el = box();
    const first = ownForTween([el]);
    const second = ownForTween([el]);
    first();
    expect(el.hasAttribute('data-tween-owned'), 'the second still writes').to.eq(true);
    second();
    expect(el.hasAttribute('data-tween-owned')).to.eq(false);
  });

  it('an owned tween gives the element back when it COMPLETES — and the caller\'s own callback is still called', () => {
    const el = box();
    let completed = 0;
    const tl = gsap.timeline({paused: true});
    tl.to(el, owned(tl, [el], {opacity: 0, duration: 0.2, onComplete: () => completed++}), 0);
    expect(isOwnedForTween(el), 'taken before the first write').to.eq(true);
    tl.progress(1);
    expect(isOwnedForTween(el)).to.eq(false);
    expect(el.hasAttribute('data-tween-owned')).to.eq(false);
    expect(completed).to.eq(1);
  });

  it('…when it is INTERRUPTED — a tween killed mid-way leaves nothing held', () => {
    const el = box();
    let interrupted = 0;
    const tween = gsap.to(el, owned(undefined, [el], {opacity: 0, duration: 0.2, paused: true, onInterrupt: () => interrupted++}));
    tween.progress(0.5);
    expect(isOwnedForTween(el)).to.eq(true);
    tween.kill();
    expect(isOwnedForTween(el)).to.eq(false);
    expect(interrupted).to.eq(1);
  });

  it('…and with its TIMELINE: killed before a late child ever rendered, the timeline gives the elements back', () => {
    const el = box();
    const late = box();
    let timelineInterrupted = 0;
    const tl = gsap.timeline({paused: true, onInterrupt: () => timelineInterrupted++});
    tl.to(el, owned(tl, [el], {opacity: 0, duration: 0.2}), 0);
    tl.to(late, owned(tl, [late], {opacity: 0, duration: 0.2}), 5);
    tl.time(0.1);
    expect([isOwnedForTween(el), isOwnedForTween(late)]).to.deep.eq([true, true]);
    tl.kill();
    expect([isOwnedForTween(el), isOwnedForTween(late)], 'nothing held after the kill').to.deep.eq([false, false]);
    expect(late.hasAttribute('data-tween-owned')).to.eq(false);
    expect(timelineInterrupted, 'the timeline\'s own callback is kept').to.eq(1);
  });

  it('the timeline\'s own `onComplete` is kept and called once — the releases only go first', () => {
    const el = box();
    const seen: Array<string> = [];
    const tl = gsap.timeline({paused: true, onComplete: () => seen.push(isOwnedForTween(el) ? 'held' : 'free')});
    tl.to(el, owned(tl, [el], {opacity: 0, duration: 0.2}), 0);
    tl.to(el, owned(tl, [el], {x: 10, duration: 0.2}), 0.1);
    tl.progress(1);
    expect(seen, 'the caller sees an element already given back').to.deep.eq(['free']);
    expect(el.hasAttribute('data-tween-owned')).to.eq(false);
  });

  it('an end set LATER on the timeline is kept BESIDE the releases — a kill still gives back a child that never rendered', () => {
    // (`eventCallback` REPLACES a callback: with the release living in the callback itself, a director that set its
    // completion after the owned tweens were added dropped it — a latch on every child killed before its first frame.)
    const el = box();
    const late = box();
    const said: Array<string> = [];
    const tl = gsap.timeline({paused: true});
    tl.to(el, owned(tl, [el], {opacity: 0, duration: 0.2}), 0);
    tl.to(late, owned(tl, [late], {opacity: 0, duration: 0.2}), 5);
    tl.eventCallback('onInterrupt', () => said.push(isOwnedForTween(late) ? 'held' : 'free'));
    tl.time(0.1);
    tl.kill();
    expect([isOwnedForTween(el), isOwnedForTween(late)]).to.deep.eq([false, false]);
    expect(said, 'the late callback is called, after the releases').to.deep.eq(['free']);
  });

  it('…and so is a completion set late: called once, read back as the caller set it; other callbacks pass through', () => {
    const el = box();
    let completed = 0;
    let updates = 0;
    const done = () => completed++;
    const tl = gsap.timeline({paused: true});
    tl.to(el, owned(tl, [el], {opacity: 0, duration: 0.2}), 0);
    tl.eventCallback('onComplete', done);
    tl.eventCallback('onUpdate', () => updates++);
    expect(tl.eventCallback('onComplete'), 'a read answers the caller’s own callback').to.eq(done);
    tl.progress(1);
    expect(completed).to.eq(1);
    expect(updates, 'another callback type is the timeline’s as ever').to.be.greaterThan(0);
    expect(isOwnedForTween(el)).to.eq(false);
    // A cleared completion clears the caller's callback only — the releases stay.
    const again = box();
    const tl2 = gsap.timeline({paused: true, onComplete: done});
    tl2.to(again, owned(tl2, [again], {opacity: 0, duration: 0.2}), 0);
    tl2.eventCallback('onComplete', null);
    tl2.progress(1);
    expect(completed, 'the cleared callback is not called').to.eq(1);
    expect(isOwnedForTween(again)).to.eq(false);
  });

  it('a LEAVE owns its panels to its end — or to its CANCEL, found on the leaving element by another hook', () => {
    const surface = box();
    const panel = box();
    const end = ownLeave(surface, [panel]);
    expect(isOwnedForTween(panel)).to.eq(true);
    releaseLeave(surface);
    expect(isOwnedForTween(panel), 'the cancel gave it back').to.eq(false);
    end();
    releaseLeave(surface);
    expect(panel.hasAttribute('data-tween-owned'), 'and nothing is given back twice').to.eq(false);
    // A second leave of the same surface (it was shown again and leaves again) holds on its own.
    const again = ownLeave(surface, [panel]);
    expect(isOwnedForTween(panel)).to.eq(true);
    again();
    expect(isOwnedForTween(panel)).to.eq(false);
  });

  it('a STAGGERED tween is one owner of all its elements, to the end of the last one', () => {
    const a = box();
    const b = box();
    const tl = gsap.timeline({paused: true});
    tl.fromTo([a, b], {opacity: 0}, owned(tl, [a, b], {opacity: 1, duration: 0.2, stagger: 0.1}), 0);
    tl.time(0.25);
    expect([isOwnedForTween(a), isOwnedForTween(b)], 'the first has landed, the second still moves').to.deep.eq([true, true]);
    tl.progress(1);
    expect([isOwnedForTween(a), isOwnedForTween(b)]).to.deep.eq([false, false]);
  });
});
