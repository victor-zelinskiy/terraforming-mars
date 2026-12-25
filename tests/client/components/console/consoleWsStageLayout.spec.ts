import {expect} from 'chai';
import {
  WS_STAGE_FOCUS_SCALE, focusHeadroomPx, sourceSeatReservePx, wsStageLayout, wsStageLayoutStyle,
} from '@/client/console/consoleWsStageLayout';

/**
 * THE EMBEDDED STAGE LAYOUT — the one geometry brain behind the buy pick and
 * the drawn reveal.
 *
 * `fitRowZoom` (its predecessor, still the standalone band's) solved SIZE only
 * and took the gap as a CSS constant, which is how a focused card's ring ended
 * up growing over its neighbour and how a large batch could only ever get
 * smaller. Here the gap is an OUTPUT solved together with the zoom, and the row
 * shape is chosen by measurement. These specs pin the properties the two stages
 * are required to share; a change moves BOTH, which is the point.
 */
describe('wsStageLayout — one geometry for buy and reveal', () => {
  const slot = {slotW: 320, slotH: 460};
  const band = {availW: 1200, availH: 700, ui: 1};

  describe('focus safety', () => {
    it('the gap always clears the focused card\'s own emphasis and ring', () => {
      for (const n of [1, 2, 3, 4, 5, 6]) {
        const l = wsStageLayout({...band, ...slot, n});
        expect(l.gapPx, `n=${n}`).to.be.greaterThanOrEqual(
          focusHeadroomPx(slot.slotW * l.zoom, 1) - 1e-9);
      }
    });

    it('the solved row still FITS its band — the gap is not bought on credit', () => {
      for (const n of [2, 3, 4, 5]) {
        const l = wsStageLayout({...band, ...slot, n});
        const used = l.perRow * slot.slotW * l.zoom + (l.perRow - 1) * l.gapPx;
        expect(used, `n=${n}`).to.be.lessThanOrEqual(band.availW + 1e-6);
      }
    });

    it('the height budget is spent on the CARD — the row padding carries the emphasis', () => {
      // The caller subtracts the row's own padding before handing over
      // `availH`, and that padding is where the focused card's growth (and its
      // pick band) live. Reserving the emphasis here as well was a double
      // count that quietly cost the hero ~4.5 % of its height.
      const l = wsStageLayout({...band, ...slot, n: 1});
      // Within the published grid + the sub-pixel guard — the hero spends the
      // band, it does not merely approach it.
      expect(slot.slotH * l.zoom).to.be.closeTo(band.availH, 1.5);
      expect(slot.slotH * l.zoom).to.be.lessThanOrEqual(band.availH);
      // The vertical clearance a focused card actually needs stays small
      // enough for any authored row padding to absorb.
      const grow = slot.slotH * l.zoom * (WS_STAGE_FOCUS_SCALE - 1) / 2;
      expect(grow).to.be.lessThan(20);
    });

    it('the gap never collapses, even on a starved handheld band', () => {
      const l = wsStageLayout({availW: 420, availH: 260, ...slot, n: 4, ui: 0.7});
      expect(l.gapPx).to.be.greaterThan(0);
    });
  });

  describe('adaptive composition', () => {
    it('a lone card gets the biggest hero the band can afford', () => {
      const one = wsStageLayout({...band, ...slot, n: 1});
      const two = wsStageLayout({...band, ...slot, n: 2});
      expect(one.rows).to.eq(1);
      expect(one.perRow).to.eq(1);
      // A wide band is HEIGHT-bound for both, so a lone card is not smaller…
      expect(one.zoom).to.be.greaterThanOrEqual(two.zoom);
      // …and the moment width binds, the lone hero is strictly bigger.
      const narrow = {availW: 760, availH: 900, ui: 1};
      expect(wsStageLayout({...narrow, ...slot, n: 1}).zoom)
        .to.be.greaterThan(wsStageLayout({...narrow, ...slot, n: 2}).zoom);
    });

    it('a small batch stays ONE reading line', () => {
      for (const n of [2, 3, 4]) {
        expect(wsStageLayout({...band, ...slot, n}).rows, `n=${n}`).to.eq(1);
      }
    });

    it('every card in the batch gets the SAME base size', () => {
      // The layout returns one zoom for the whole row on purpose: the only
      // thing that ever differs between two cards on this stage is which one
      // holds the focus, and that is a ring, not a size.
      const l = wsStageLayout({...band, ...slot, n: 3});
      expect(l).to.have.property('zoom');
      expect(Object.keys(l).filter((k) => k.startsWith('zoom'))).to.have.length(1);
    });

    it('wraps only when the second row makes the cards VISIBLY bigger', () => {
      // A wide, short band: a single row of 8 is already width-starved, so
      // wrapping genuinely buys size.
      const wide = wsStageLayout({availW: 900, availH: 900, ...slot, n: 8, ui: 1});
      expect(wide.rows).to.be.greaterThan(1);
      const single = (900 * 0.98) / (8 * 320);
      expect(wide.zoom).to.be.greaterThan(single * 1.18);
    });

    it('does not wrap a batch a single row serves well', () => {
      expect(wsStageLayout({availW: 2400, availH: 900, ...slot, n: 4, ui: 1}).rows).to.eq(1);
    });

    it('rows × perRow always covers the batch', () => {
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        const l = wsStageLayout({...band, ...slot, n});
        expect(l.rows * l.perRow, `n=${n}`).to.be.greaterThanOrEqual(n);
      }
    });
  });

  describe('profile scaling', () => {
    it('the CAP rides the TV rem factor', () => {
      const tv = wsStageLayout({availW: 8000, availH: 8000, ...slot, n: 1, ui: 2});
      expect(tv.zoom).to.be.closeTo(3.8, 1e-9); // 1.9 × ui
    });

    it('THE SOLVED SHAPE ALWAYS FITS — a card is never clipped, at any size', () => {
      // There is deliberately no floor. A floor is a readability courtesy, and
      // `shapeZoom` already returns the largest zoom that FITS — so raising a
      // result to one is by definition asking for a card that does not. That
      // shipped: a seven-card reveal at 4K solved three rows whose raw zoom was
      // under the old floor, got clamped UP to it, out-scored the feasible
      // two-row shape, and rendered cut off at the top AND bottom with nothing
      // to scroll to. Small honest cards beat cropped ones every time.
      //
      // Swept rather than sampled: this is the guarantee the whole engine
      // exists to make, and it has to hold for a starved Steam Deck band and a
      // 4K one alike.
      for (const ui of [1, 2]) {
        for (const availW of [120, 640, 1200, 1650, 2400, 3200]) {
          for (const availH of [80, 300, 560, 700, 1100, 1500]) {
            for (const n of [1, 2, 3, 5, 7, 9, 12]) {
              const l = wsStageLayout({availW, availH, ...slot, n, ui});
              const where = `ui=${ui} ${availW}x${availH} n=${n}`;
              const usedH = l.rows * slot.slotH * l.zoom + (l.rows - 1) * l.rowGapPx;
              const usedW = l.perRow * slot.slotW * l.zoom + (l.perRow - 1) * l.gapPx;
              expect(usedH, `height ${where}`).to.be.lessThanOrEqual(availH + 0.5);
              expect(usedW, `width ${where}`).to.be.lessThanOrEqual(availW + 0.5);
              expect(l.rows * l.perRow, `capacity ${where}`).to.be.greaterThanOrEqual(n);
            }
          }
        }
      }
    });

    it('a 4K band yields a bigger card than a 1080p one for the same batch', () => {
      const fhd = wsStageLayout({availW: 1200, availH: 700, ...slot, n: 2, ui: 1});
      const tv = wsStageLayout({availW: 2400, availH: 1400, ...slot, n: 2, ui: 2});
      expect(tv.zoom).to.be.greaterThan(fhd.zoom);
    });
  });

  describe('the WRAP CAP — a solved shape must be the shape that renders', () => {
    it('a multi-row shape publishes the exact planned row width (incl. the padding)', () => {
      // A TALL band: seven cards wrap to 4+3, and the solved row is far
      // narrower than the band — which is precisely when `flex-wrap` would
      // otherwise fit five on the first line and orphan two.
      const l = wsStageLayout({availW: 1400, availH: 900, ...slot, n: 7, ui: 1, padXPx: 26});
      expect(l.rows, 'seven cards in a tall band wrap').to.eq(2);
      expect(l.perRow).to.eq(4);
      const line = l.perRow * slot.slotW * l.zoom + (l.perRow - 1) * l.gapPx + 26;
      const next = line + slot.slotW * l.zoom + l.gapPx;
      // The cap only has to separate "perRow fits" from "perRow + 1 fits", and
      // those are a whole card apart — so it sits at the MIDPOINT, not on the
      // line itself. Pinned to the line, the entire tolerance sat on the wrong
      // side and 0.06 px of rounding broke a card off (see the engine).
      expect(l.rowMaxPx, 'wide enough for the planned row').to.be.greaterThan(line);
      expect(l.rowMaxPx, 'never wide enough for one more').to.be.lessThan(next);
      expect(wsStageLayoutStyle(l)['--con-ws-stage-rowmax'])
        .to.eq(`${(l.rowMaxPx ?? 0).toFixed(2)}px`);
    });

    it('THE PUBLISHED STRINGS ARE THE SHAPE — the cascade gets what was solved', () => {
      // The bug this pins is the whole reason the engine snaps: a layout is
      // only real once it is a STRING, and `toFixed` ROUNDS UP. The solver used
      // to check its budgets against 1.136957 / 26.186 while the browser laid
      // out 1.137 / 26.19 — 0.06 px wider than the cap computed beside them, so
      // `flex-wrap` broke the fourth card off and the 4+3 the engine chose
      // rendered as 3+3+1, clipped top and bottom, on every 4K TV.
      //
      // So this reads the numbers back the way the browser does — off the
      // published strings — and re-runs both budgets on them.
      for (const ui of [1, 2]) {
        for (const availW of [640, 1200, 1650, 2420, 3200]) {
          for (const availH of [300, 560, 700, 1074, 1500]) {
            for (const n of [2, 3, 4, 5, 7, 9]) {
              const padX = 32 * ui;
              const l = wsStageLayout({availW, availH, ...slot, n, ui, padXPx: padX});
              const s = wsStageLayoutStyle(l);
              const where = `ui=${ui} ${availW}x${availH} n=${n}`;
              const zoom = parseFloat(s['--con-cards-zoom']);
              const gap = parseFloat(s['--con-ws-stage-gap']);
              const rowGap = parseFloat(s['--con-ws-stage-rowgap']);
              const perRow = parseInt(s['--con-ws-stage-per-row'], 10);
              // Nothing was lost in serialization — the solver checked these.
              expect(zoom, `zoom ${where}`).to.eq(l.zoom);
              expect(gap, `gap ${where}`).to.eq(l.gapPx);
              expect(rowGap, `rowgap ${where}`).to.eq(l.rowGapPx);
              expect(perRow, `perRow ${where}`).to.eq(l.perRow);
              const line = perRow * slot.slotW * zoom + (perRow - 1) * gap;
              expect(line, `line fits the band ${where}`)
                .to.be.lessThanOrEqual(availW + 1e-6);
              expect(l.rows * slot.slotH * zoom + (l.rows - 1) * rowGap,
                `column fits the band ${where}`).to.be.lessThanOrEqual(availH + 1e-6);
              // …and the row that renders is the row that was solved: the cap
              // admits `perRow` cards and can never admit one more.
              const cap = s['--con-ws-stage-rowmax'];
              if (cap !== '100%') {
                const content = parseFloat(cap) - padX;
                expect(content, `cap holds the shape ${where}`)
                  .to.be.greaterThan(line);
                expect(content, `cap refuses one more ${where}`)
                  .to.be.lessThan(line + slot.slotW * zoom + gap);
              }
            }
          }
        }
      }
    });

    it('a SINGLE row is never capped — there is nothing to break', () => {
      const l = wsStageLayout({availW: 1400, availH: 420, ...slot, n: 2, ui: 1, padXPx: 26});
      expect(l.rows).to.eq(1);
      expect(wsStageLayoutStyle(l)['--con-ws-stage-rowmax']).to.eq('100%');
    });

    it('a caller that passes NO padding keeps the historical uncapped row', () => {
      const l = wsStageLayout({availW: 1400, availH: 900, ...slot, n: 7, ui: 1});
      expect(l.rowMaxPx).to.eq(undefined);
      expect(wsStageLayoutStyle(l)['--con-ws-stage-rowmax']).to.eq('100%');
    });
  });

  describe('the published contract', () => {
    it('is ONE writer — both hosts apply the same custom properties', () => {
      const style = wsStageLayoutStyle(wsStageLayout({...band, ...slot, n: 3}));
      expect(Object.keys(style).sort()).to.deep.eq([
        '--con-cards-zoom',
        '--con-ws-focus-scale',
        '--con-ws-stage-gap',
        '--con-ws-stage-per-row',
        '--con-ws-stage-rowgap',
        '--con-ws-stage-rowmax',
      ]);
    });

    it('publishes the focus scale the layout actually reserved room for', () => {
      // The LESS reads this; if the two ever disagree the reserved headroom
      // stops matching the emphasis and the row re-flows on focus.
      const style = wsStageLayoutStyle(wsStageLayout({...band, ...slot, n: 2}));
      expect(style['--con-ws-focus-scale']).to.eq(`${WS_STAGE_FOCUS_SCALE}`);
    });
  });

  describe('a SMALL batch is a PRESENTED hero, never a thumbnail row', () => {
    // The embedded reveal's REAL numbers (measured off the hydro zone's
    // `data-fit` at 1080: an immersive band of ~1571×460 over the standard
    // console slot). The premium claim: with one or two cards the card must
    // spend the band's height — «compact thumbnails in a huge empty scene»
    // (20260830201638) is exactly what this pins out.
    const zone = {availW: 1571, availH: 460, slotW: 320, slotH: 460, ui: 1};

    it('1–2 cards stand at least 60% of the band tall (they use ~100% here)', () => {
      for (const n of [1, 2]) {
        const l = wsStageLayout({...zone, n});
        expect(l.rows, `n=${n} single row`).to.eq(1);
        expect(l.zoom * zone.slotH, `n=${n} card height uses the band`)
          .to.be.greaterThan(0.6 * zone.availH);
      }
    });

    it('3–4 cards shrink only as far as the row needs — and still fit', () => {
      for (const n of [3, 4]) {
        const l = wsStageLayout({...zone, n});
        const rowW = l.perRow * zone.slotW * l.zoom + (l.perRow - 1) * l.gapPx;
        expect(rowW, `n=${n} fits the width`).to.be.at.most(zone.availW);
        expect(l.rows * zone.slotH * l.zoom + (l.rows - 1) * l.rowGapPx,
          `n=${n} fits the height`).to.be.at.most(zone.availH);
        expect(l.zoom * zone.slotH, `n=${n} still a readable card`)
          .to.be.greaterThan(0.5 * zone.availH);
      }
    });

    it('the same law at the 4K scale (ui 2 — every budget doubles)', () => {
      const l = wsStageLayout({availW: 3142, availH: 920, slotW: 320, slotH: 460, n: 2, ui: 2});
      expect(l.zoom * 460).to.be.greaterThan(0.6 * 920);
    });

    /*
     * ── THE SOURCE RAIL COSTS WIDTH, NEVER HEIGHT ─────────────────────────
     *
     * A host may stand a compact SOURCE card beside an embedded prompt (the
     * Hydronetwork's repeated action). It is CONTEXT: the centre of the scene
     * belongs to the prompt, so the seat's reserve rides `availW` — twice, so
     * the centred group's margin can never be narrower than the seat — and the
     * height budget is untouched. A seat that shrank the cards would recreate
     * the very «маленькие thumbnails» defect it stands beside.
     */
    describe('a SOURCE RAIL beside the cards', () => {
      // The seat's real box at 1080: a 320px card at zoom .42 ≈ 134px, plus the
      // 18px clearance (`sourceSeatReservePx`), reserved on both sides.
      const SEAT = 134 + 18;
      const zone = {availW: 1571, availH: 460, slotW: 320, slotH: 460, ui: 1};
      const withRail = {...zone, availW: zone.availW - SEAT * 2};

      it('leaves 1–2 cards over 70% of the usable height', () => {
        for (const n of [1, 2]) {
          const l = wsStageLayout({...withRail, n});
          expect(l.rows, `n=${n} single line`).to.eq(1);
          expect(l.zoom * zone.slotH, `n=${n} hero height with the rail`)
            .to.be.greaterThan(0.7 * zone.availH);
        }
      });

      it('costs 1–2 cards NOTHING — the rail is width, the hero is height', () => {
        for (const n of [1, 2]) {
          const bare = wsStageLayout({...zone, n});
          const railed = wsStageLayout({...withRail, n});
          expect(railed.zoom, `n=${n} unchanged by the rail`).to.eq(bare.zoom);
        }
      });

      it('keeps 3–4 cards in ONE row and off the seat entirely', () => {
        for (const n of [3, 4]) {
          const l = wsStageLayout({...withRail, n});
          expect(l.rows, `n=${n} adapts as a row, not a stack`).to.eq(1);
          const rowW = l.perRow * zone.slotW * l.zoom + (l.perRow - 1) * l.gapPx;
          expect(rowW, `n=${n} clears the reserved band`).to.be.at.most(withRail.availW);
        }
      });

      it('a LARGE batch still fits — it wraps/compacts, it never overflows', () => {
        for (const n of [5, 6, 7, 8]) {
          const l = wsStageLayout({...withRail, n});
          const rowW = l.perRow * zone.slotW * l.zoom + (l.perRow - 1) * l.gapPx;
          expect(rowW, `n=${n} width`).to.be.at.most(withRail.availW);
          expect(l.rows * zone.slotH * l.zoom + (l.rows - 1) * l.rowGapPx, `n=${n} height`)
            .to.be.at.most(zone.availH);
        }
      });

      it('holds at 4K too (ui 2 — the seat scales with the rem layout)', () => {
        const seat4k = SEAT * 2;
        const l = wsStageLayout({
          availW: 3142 - seat4k * 2, availH: 920, slotW: 320, slotH: 460, n: 2, ui: 2,
        });
        expect(l.zoom * 460).to.be.greaterThan(0.7 * 920);
      });
    });
  });

  /**
   * THE SHELVES (colony polish 2) — a settlement table is two GROUPS of objects: the track's income cards and the
   * colony's places. The owner's 4K frame had five of them (3 + 2) wrapped 4 + 1 by count and cropped; by meaning
   * they stand on two shelves, every card bigger, and a group is never cut in half.
   */
  describe('shelves — a semantic break, never a count-wrap', () => {
    // The 4K payout zone with the stage on the whole band (measured: w2408 after the zone furniture, ~1300 of row).
    const tv = {availW: 2408, availH: 1300, slotW: 320, slotH: 460, ui: 2};

    it('five objects (3 income + 2 places) stand on two shelves at 4K — the cards no smaller than one line\'s', () => {
      const line = wsStageLayout({...tv, n: 5});
      const shelved = wsStageLayout({...tv, n: 5, groups: [3, 2]});
      expect(shelved.shelves).to.deep.eq([3, 2]);
      expect(shelved.rows).to.eq(2);
      expect(shelved.perRow).to.eq(3);
      // One line of five is width-bound at ~1.40 here, the shelves height-bound at ~1.36: a difference nobody sees,
      // against a composition everybody does — so the shelves win the near-tie, and the line must EARN itself.
      expect(shelved.zoom).to.be.greaterThan(line.zoom / 1.08);
      // …and they fill the band: two shelves + the break spend the height.
      expect(2 * 460 * shelved.zoom + shelved.rowGapPx).to.be.closeTo(tv.availH, 12);
      expect(shelved.rowMaxPx, 'a shelved shape has no wrap cap — the host renders the break').to.eq(undefined);
    });

    it('one line wins only when it makes the cards VISIBLY bigger (a wide, short band)', () => {
      const short = {availW: 2408, availH: 700, slotW: 320, slotH: 460, ui: 2};
      const l = wsStageLayout({...short, n: 5, groups: [3, 2]});
      expect(l.shelves).to.eq(undefined);
      expect(l.rows).to.eq(1);
    });

    it('seven objects (4 income + 3 places) never cut a group: 4 + 3, not 4 + 3 by count that happens to match', () => {
      const l = wsStageLayout({...tv, n: 7, groups: [4, 3]});
      expect(l.shelves).to.deep.eq([4, 3]);
      // The first shelf binds the width: four cards + three gaps fit the row.
      expect(4 * 320 * l.zoom + 3 * l.gapPx).to.be.at.most(tv.availW);
      // …and both shelves + the break fit the height.
      expect(2 * 460 * l.zoom + l.rowGapPx).to.be.at.most(tv.availH);
    });

    it('a group split that a count-wrap would cut (2 income + 3 places) stays whole', () => {
      const l = wsStageLayout({...tv, n: 5, groups: [2, 3]});
      expect(l.shelves).to.deep.eq([2, 3]);
      expect(l.perRow, 'the wider shelf sets the per-row figure').to.eq(3);
    });

    it('four objects (2 + 2) stay ONE line — a break has to earn itself', () => {
      const l = wsStageLayout({...tv, n: 4, groups: [2, 2]});
      expect(l.shelves).to.eq(undefined);
      expect(l.rows).to.eq(1);
    });

    it('groups that do not describe the batch are ignored', () => {
      for (const groups of [[5], [3, 3], [0, 5], [2, 2]]) {
        const l = wsStageLayout({...tv, n: 5, groups});
        expect(l.shelves, JSON.stringify(groups)).to.eq(undefined);
      }
    });

    it('the published style says how many stand per row, and no cap, for a shelved shape', () => {
      const style = wsStageLayoutStyle(wsStageLayout({...tv, n: 5, groups: [3, 2]}));
      expect(style['--con-ws-stage-per-row']).to.eq('3');
      expect(style['--con-ws-stage-rowmax']).to.eq('100%');
    });
  });

  it('THE SEAT\'S ROOM is kept for a card that sits there — never for a seat its host has let go', () => {
    const host = document.createElement('div');
    host.innerHTML = '<div class="deploy"><div data-embed-source-slot></div></div>';
    const seat = host.querySelector<HTMLElement>('[data-embed-source-slot]')!;
    seat.getBoundingClientRect = () => ({width: 134}) as DOMRect;
    document.body.appendChild(host);
    try {
      expect(sourceSeatReservePx(1)).to.be.greaterThan(134);
      host.firstElementChild!.setAttribute('data-seat-released', '');
      expect(sourceSeatReservePx(1), 'hidden behind a step, its box kept').to.eq(0);
    } finally {
      host.remove();
    }
  });
});
