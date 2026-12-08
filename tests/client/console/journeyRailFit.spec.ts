import {expect} from 'chai';
import {railCrowded, railNaturalWidth, railOwnContext, railRoomOf, RAIL_FIT_SLACK_PX} from '@/client/console/fit/journeyRailFit';
import type {JourneyPhase} from '@/client/components/console/foundation/ConsoleJourneyRail.vue';

/*
 * THE JOURNEY RAIL STANDS IN ITS ROW, OR SPEAKS COMPACT (`fit/journeyRailFit`) — #302: a campaign's opening composed
 * more steps than the head's row held on a 7-inch frame, and the rail's clip took the last of them.
 *
 * The decision is measured; what is pinned here is the measure (a composition's natural width is read whatever its
 * fold is doing — a body's hidden part counts; the room is the ROW's, never the rail's own box) and the words a rail
 * that went compact by itself speaks (the open chapter, the step the player stands on).
 */
describe('the journey rail\'s fit — a composition wider than its row is shown compact', () => {
  /** A block of the view with a laid-out box (jsdom lays nothing out: the geometry is the row's own, written). */
  const block = (cls: string, left: number, width: number): HTMLElement => {
    const el = document.createElement('span');
    el.className = cls;
    Object.defineProperty(el, 'offsetLeft', {value: left});
    Object.defineProperty(el, 'offsetWidth', {value: width});
    return el;
  };
  /** A view of two chapters: the first closed (its head alone), the second open with a body of `client` of `scroll`. */
  const viewOf = (o: {openLeft: number, openWidth: number, client: number, scroll: number}): HTMLElement => {
    const view = document.createElement('div');
    const closed = block('con-jrail__phase con-jrail__phase--completed', 0, 110);
    const bridge = block('con-jrail__bridge', 110, 20);
    const open = block('con-jrail__phase con-jrail__phase--current con-jrail__phase--open', o.openLeft, o.openWidth);
    const body = document.createElement('div');
    body.className = 'con-jrail__phase-body';
    Object.defineProperty(body, 'clientWidth', {value: o.client});
    Object.defineProperty(body, 'scrollWidth', {value: o.scroll});
    open.appendChild(body);
    const beam = block('con-jrail__commit-beam', 0, 5000); // (the commit's light pass is no block of the composition)
    view.append(closed, bridge, open, beam);
    return view;
  };

  describe('the width a composition needs', () => {
    it('a composition that stands whole needs what it is laid out in', () => {
      expect(railNaturalWidth(viewOf({openLeft: 130, openWidth: 700, client: 600, scroll: 600}))).to.equal(830);
    });

    it('a body the row cut needs its hidden part too', () => {
      // The chapter was squeezed to 500 px: its body shows 400 of the 712 its steps take.
      expect(railNaturalWidth(viewOf({openLeft: 130, openWidth: 500, client: 400, scroll: 712}))).to.equal(630 + 312);
    });

    it('a body in the middle of its fold needs the same as the body it will be', () => {
      const folding = railNaturalWidth(viewOf({openLeft: 130, openWidth: 220, client: 120, scroll: 600}));
      const open = railNaturalWidth(viewOf({openLeft: 130, openWidth: 700, client: 600, scroll: 600}));
      expect(folding).to.equal(open);
    });

    it('a view with no block needs nothing', () => {
      expect(railNaturalWidth(document.createElement('div'))).to.equal(0);
    });
  });

  describe('the room a rail is given', () => {
    it('is its ROW\'s content box — never the rail\'s own (that one follows the presentation being decided)', () => {
      const row = document.createElement('div');
      row.style.paddingLeft = '12px';
      row.style.paddingRight = '8px';
      Object.defineProperty(row, 'clientWidth', {value: 1065});
      const rail = document.createElement('div');
      Object.defineProperty(rail, 'clientWidth', {value: 240}); // (the compact rail's own box)
      row.appendChild(rail);
      document.body.appendChild(row);
      try {
        expect(railRoomOf(rail)).to.equal(1045);
      } finally {
        row.remove();
      }
    });

    it('a rail with no row has no room', () => {
      expect(railRoomOf(document.createElement('div'))).to.equal(0);
    });
  });

  describe('the verdict', () => {
    it('a composition its row holds is not crowded — to the half pixel a layout is forgiven', () => {
      expect(railCrowded(1000, 1065)).to.equal(false);
      expect(railCrowded(1065, 1065)).to.equal(false);
      expect(railCrowded(1065 + RAIL_FIT_SLACK_PX, 1065)).to.equal(false);
    });

    it('a composition wider than its row is crowded', () => {
      expect(railCrowded(1177, 1065)).to.equal(true);
    });

    it('a row that is not laid out crowds nothing (a rail under a hidden head, the unit runner)', () => {
      expect(railCrowded(1177, 0)).to.equal(false);
    });
  });

  describe('the words of a rail that went compact by itself', () => {
    const phases = (items: JourneyPhase['items'], state: JourneyPhase['state'] = 'current'): ReadonlyArray<JourneyPhase> => [
      {id: 'selection', ordinal: '01', label: 'Selection', state: 'completed', mode: 'tabs', items: [{id: 'corp', label: 'Corporation', state: 'completed'}]},
      {id: 'deployment', ordinal: '02', label: 'Playing', state, mode: 'progress', items},
    ];

    it('the open chapter and the step the player stands on — the label the expanded view would have lit', () => {
      expect(railOwnContext(phases([
        {id: 'corp', label: 'Corporation', state: 'completed'},
        {id: 'merge', label: 'Merger', state: 'current'},
        {id: 'legacy', label: 'Project legacy', state: 'locked'},
      ]))).to.deep.equal({ordinal: '02', phaseLabel: 'Playing', itemLabel: 'Merger'});
    });

    it('between two steps (none is current) it names the next one not done', () => {
      expect(railOwnContext(phases([
        {id: 'corp', label: 'Corporation', state: 'completed'},
        {id: 'legacy', label: 'Project legacy', state: 'available'},
        {id: 'ready', label: 'Ready', state: 'locked'},
      ]))?.itemLabel).to.equal('Project legacy');
    });

    it('a chapter whose every step is done names its last', () => {
      expect(railOwnContext(phases([
        {id: 'corp', label: 'Corporation', state: 'completed'},
        {id: 'ready', label: 'Ready', state: 'completed'},
      ]))?.itemLabel).to.equal('Ready');
    });

    it('a WAITING chapter is the open one; with no open chapter the rail has no words of its own', () => {
      expect(railOwnContext(phases([{id: 'ready', label: 'Ready', state: 'current'}], 'waiting'))?.ordinal).to.equal('02');
      expect(railOwnContext(phases([{id: 'ready', label: 'Ready', state: 'locked'}], 'locked'))).to.equal(undefined);
    });
  });
});
