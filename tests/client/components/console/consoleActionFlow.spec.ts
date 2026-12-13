import {expect} from 'chai';
import {
  actionFlowStage,
  focusKicker,
  focusCommandRun,
  browseCommandRun,
} from '@/client/console/consoleActionFlow';

describe('consoleActionFlow', () => {
  describe('actionFlowStage', () => {
    it('derives browse / focus / pick / committing from the live signals', () => {
      expect(actionFlowStage({draftOpen: false, pickActive: false, awaiting: false})).to.eq('browse');
      expect(actionFlowStage({draftOpen: true, pickActive: false, awaiting: false})).to.eq('focus');
      expect(actionFlowStage({draftOpen: true, pickActive: true, awaiting: false})).to.eq('pick');
      expect(actionFlowStage({draftOpen: true, pickActive: false, awaiting: true})).to.eq('committing');
    });

    it('the committed hold outranks a pick (input is absorbed regardless)', () => {
      expect(actionFlowStage({draftOpen: true, pickActive: true, awaiting: true})).to.eq('committing');
    });

    it('no draft → browse, whatever the other signals claim', () => {
      expect(actionFlowStage({draftOpen: false, pickActive: true, awaiting: false})).to.eq('browse');
    });
  });

  describe('focusKicker', () => {
    it('names the stage by its PHASE — a CTA does not make the setup screen a separate «confirmation» step', () => {
      // «Настройка», not «Настройка действия»: the crumb already fixes the
      // «ДЕЙСТВИЯ КАРТ › <карта> ›» context, so repeating «действия» made the
      // one mutable word read as a third heading.
      expect(focusKicker('setup')).to.eq('Setup');
      expect(focusKicker('reveal')).to.eq('Reveal result');
    });

    it('PL-062: a SENT action with no outcome stage of its own is «Выполнение», never the setup it left', () => {
      expect(focusKicker('executing')).to.eq('Performing');
    });
  });

  describe('focusCommandRun', () => {
    it('awaiting: ONE honest in-flight beat — nothing else is possible', () => {
      const run = focusCommandRun({state: 'awaiting'});
      expect(run).to.deep.eq([{control: 'confirm', label: 'Performing…', enabled: false}]);
    });

    it('reveal phase: face-down narrates the beat; the shown outcome offers OK + Inspect + L3 Source', () => {
      expect(focusCommandRun({state: 'reveal-pending'}))
        .to.deep.eq([{control: 'confirm', label: 'Revealing the card…', enabled: false}]);
      const shown = focusCommandRun({state: 'reveal-shown'});
      expect(shown.map((c) => c.label)).to.deep.eq(['OK', 'Inspect', 'Source']);
      expect(shown[2].control).to.eq('stickL');
    });

    it('sub-list: A selects, X inspects ONLY a card list, B backs', () => {
      const cards = focusCommandRun({state: 'sub-list', cardList: true});
      expect(cards.map((c) => c.label)).to.deep.eq(['Select', 'Inspect', 'Back']);
      const players = focusCommandRun({state: 'sub-list', cardList: false});
      expect(players.map((c) => c.label)).to.deep.eq(['Select', 'Back']);
    });

    it('an OPTIONAL list names its DECLINE on RT — never a row, never B (2026-10-13)', () => {
      const run = focusCommandRun({state: 'sub-list', cardList: false, decline: 'Do not remove'});
      expect(run.map((c) => c.control)).to.deep.eq(['confirm', 'triggerR', 'back']);
      expect(run[1].label).to.eq('Do not remove');
      // A single table pick of an optional choice declines on RT too; a multi pick keeps RT for its submit.
      const single = focusCommandRun({state: 'sub-played-target', ownerTabs: false, decline: 'Do not remove'});
      expect(single.find((c) => c.control === 'triggerR')?.label).to.eq('Do not remove');
      const multi = focusCommandRun({state: 'sub-played-target', ownerTabs: false, multi: {count: 0, valid: false, verb: 'Select'}, decline: 'Do not remove'});
      expect(multi.filter((c) => c.control === 'triggerR').map((c) => c.label)).to.deep.eq(['Select']);
    });

    /**
     * The EMBEDDED played-target step, reached from a blue action. It replaced
     * the hand-off to the «Разыграно» pick surface, so its contract has to be
     * published from HERE — while the pick lived on the other screen, the bar
     * showed the composer's own A/X/B and the RT that COMMITS a multi pick went
     * completely unnamed.
     */
    it('sub-played-target: d-pad + A + X + B, and owner tabs ONLY in tabbed mode', () => {
      const tabs = focusCommandRun({state: 'sub-played-target', ownerTabs: true});
      expect(tabs.map((c) => c.label)).to.deep.eq(['Navigate', 'Player', 'Select', 'Inspect', 'Back']);
      // SPLIT view puts both owner groups on screen and the d-pad crosses
      // between them — advertising the bumpers would offer a second way to do
      // what the stick already does.
      const split = focusCommandRun({state: 'sub-played-target', ownerTabs: false});
      expect(split.map((c) => c.label)).to.deep.eq(['Navigate', 'Select', 'Inspect', 'Back']);
    });

    it('sub-played-target: a MULTI ask names its COMMIT and gates it on validity', () => {
      const half = focusCommandRun({
        state: 'sub-played-target', ownerTabs: false,
        multi: {count: 1, valid: false, verb: 'Return'},
      });
      expect(half.find((c) => c.control === 'confirm')?.label).to.eq('Select / Deselect');
      const rt = half.find((c) => c.control === 'triggerR');
      expect(rt?.label, 'the commit is named by the server\'s own verb').to.eq('Return');
      expect(rt?.enabled, 'a half-built selection cannot be sent').to.eq(false);
      const ready = focusCommandRun({
        state: 'sub-played-target', ownerTabs: false,
        multi: {count: 2, valid: true, verb: 'Return'},
      });
      expect(ready.find((c) => c.control === 'triggerR')?.enabled).to.eq(true);
      // …and a SINGLE ask never offers a commit trigger: A resolves it.
      const single = focusCommandRun({state: 'sub-played-target', ownerTabs: false});
      expect(single.some((c) => c.control === 'triggerR')).to.eq(false);
    });

    it('sub-payment: lanes chords + Done gated on coverage', () => {
      const run = focusCommandRun({state: 'sub-payment', covers: false});
      const done = run.find((c) => c.label === 'Done');
      expect(done?.enabled).to.eq(false);
      expect(run.some((c) => c.label === 'MAX')).to.eq(true);
      expect(run[run.length - 1].label).to.eq('Back');
      expect(focusCommandRun({state: 'sub-payment', covers: true}).find((c) => c.label === 'Done')?.enabled).to.eq(true);
    });

    it('main / amount row: LB/RB + MAX + Next — A never silently confirms', () => {
      const run = focusCommandRun({state: 'main', focused: 'amount', canConfirm: true, dial: {kind: 'amount'}});
      expect(run.map((c) => c.label)).to.deep.eq(['−1 / +1', 'MAX', 'Next', 'Inspect', 'Cancel']);
    });

    it('main / spend-heat row: LB/RB + Next (no MAX)', () => {
      const run = focusCommandRun({state: 'main', focused: 'spendHeat', canConfirm: false, dial: {kind: 'spendHeat'}});
      expect(run.map((c) => c.label)).to.deep.eq(['−1 / +1', 'Next', 'Inspect', 'Cancel']);
    });

    it('a FOCUS-FREE dial keeps LB/RB + MAX while A stays the CONFIRM (the sole-stepper case)', () => {
      // The cursor sits on the CTA (the stepper left the nav list), yet the dial
      // is fully live: «покрутил LB/RB → A подтвердил», one press instead of two.
      const run = focusCommandRun({state: 'main', focused: 'cta', canConfirm: true, dial: {kind: 'amount'}});
      expect(run.map((c) => c.label)).to.deep.eq(['−1 / +1', 'MAX', 'Confirm', 'Inspect', 'Cancel']);
      expect(run.find((c) => c.control === 'confirm')).to.deep.eq({control: 'confirm', label: 'Confirm', enabled: true});
    });

    /**
     * The SINGLE-alt payment: the dial is the whole payment UI, so it owns MAX
     * too — and there is NO «Настроить оплату», because the editor it would open
     * is this same block with a cursor that cannot move.
     */
    it('payment is REVIEW-level (never a focus row): on the CTA, split LB/RB + MAX while A stays Confirm', () => {
      const run = focusCommandRun({
        state: 'main', focused: 'cta', canConfirm: true,
        dial: {kind: 'payment', canDecrease: true, canIncrease: false},
      });
      // LB/RB split (per-side enabled) + MAX → A Confirm (NOT hijacked) → Inspect/Cancel.
      expect(run.map((c) => c.label)).to.deep.eq(['−1', '+1', 'MAX', 'Confirm', 'Inspect', 'Cancel']);
      expect(run.find((c) => c.control === 'bumperL')?.enabled).to.eq(true);
      expect(run.find((c) => c.control === 'bumperR')?.enabled).to.eq(false);
      // MAX follows the SAME «up» limit as +1 — a dead button never appears.
      expect(run.find((c) => c.control === 'triggerR')?.enabled).to.eq(false);
      expect(run.map((c) => c.label)).to.not.include('Configure payment');
    });

    it('a focused STEPPER owns LB/RB (the payment dial yields) but a MULTI-lane LT stays available', () => {
      const run = focusCommandRun({
        state: 'main', focused: 'amount', canConfirm: true,
        paymentEditor: true, dial: {kind: 'amount'},
      });
      expect(run.map((c) => c.label)).to.deep.eq(['−1 / +1', 'MAX', 'Next', 'Configure payment', 'Inspect', 'Cancel']);
    });

    it('no dial at all (AUTO M€ / pure picks): neither LB/RB nor MAX nor LT ever shows', () => {
      const run = focusCommandRun({state: 'main', focused: 'cta', canConfirm: true});
      expect(run.map((c) => c.label)).to.deep.eq(['Confirm', 'Inspect', 'Cancel']);
    });

    it('main / branch + pick rows: A names Select / Change (resolved re-opens)', () => {
      expect(focusCommandRun({state: 'main', focused: 'branch', canConfirm: false})
        .map((c) => c.label)).to.deep.eq(['Select', 'Inspect', 'Cancel']);
      expect(focusCommandRun({state: 'main', focused: 'pick', resolved: false, canConfirm: false})[0].label).to.eq('Select');
      expect(focusCommandRun({state: 'main', focused: 'pick', resolved: true, canConfirm: false})[0].label).to.eq('Change');
    });

    /**
     * A DEAD CONFIRM IS NOT PUBLISHED AT ALL. It used to appear greyed —
     * `{label: 'Confirm', enabled: false}` — which reads as «press A to
     * confirm, but not yet» beside a screen whose real next step is opening a
     * card selector. The bar names what A DOES now; when A does nothing here,
     * the honest answer is silence, and the commit row is not a cursor stop in
     * that state anyway (`consoleCommitGate`).
     */
    it('main / CTA: A = Confirm when runnable, and ABSENT when it is not', () => {
      const cta = focusCommandRun({state: 'main', focused: 'cta', canConfirm: true});
      expect(cta[0]).to.deep.eq({control: 'confirm', label: 'Confirm', enabled: true});
      expect(cta.some((c) => c.label === 'Inspect' && c.control === 'secondary')).to.eq(true);
      const bare = focusCommandRun({state: 'main', focused: 'none', canConfirm: false});
      expect(bare.some((c) => c.control === 'confirm')).to.eq(false);
      // …and the rest of the contract is untouched.
      expect(bare.some((c) => c.label === 'Inspect')).to.eq(true);
      expect(bare[bare.length - 1].label).to.eq('Cancel');
    });

    /** The effect forecast's R3 «Эффекты» — setup-level only, forecast-gated. */
    it('main: R3 «Effects» is published only when the forecast has something to show', () => {
      const on = focusCommandRun({state: 'main', focused: 'cta', canConfirm: true, forecast: true});
      expect(on.map((c) => c.label)).to.deep.eq(['Confirm', 'Inspect', 'Effects', 'Cancel']);
      expect(on.find((c) => c.label === 'Effects')?.control).to.eq('stickR');
      const off = focusCommandRun({state: 'main', focused: 'cta', canConfirm: true, forecast: false});
      expect(off.some((c) => c.control === 'stickR')).to.eq(false);
      expect(focusCommandRun({state: 'sub-payment', covers: true}).some((c) => c.control === 'stickR')).to.eq(false);
    });

    it('X is NEVER a confirm — the quick-confirm X is retired for grammar consistency', () => {
      const states = [
        focusCommandRun({state: 'main', focused: 'amount', canConfirm: true}),
        focusCommandRun({state: 'main', focused: 'pick', resolved: true, canConfirm: true}),
        focusCommandRun({state: 'main', focused: 'cta', canConfirm: true}),
        focusCommandRun({state: 'sub-list', cardList: true}),
      ];
      for (const run of states) {
        const x = run.filter((c) => c.control === 'secondary');
        expect(x.every((c) => c.label === 'Inspect')).to.eq(true);
      }
    });
  });

  describe('browseCommandRun', () => {
    it('the grid contract: A Perform (gated), X Inspect, R3 Reset filter (lit while there is one to reset), B Close', () => {
      const run = browseCommandRun({empty: false, focusedAvailable: true});
      expect(run.map((c) => c.label)).to.deep.eq(['Perform', 'Inspect', 'Reset filter', 'Close']);
      expect(run[2].enabled, 'the filter stands where the surface opened it').to.eq(false);
      expect(browseCommandRun({empty: false, focusedAvailable: true, filtered: true})[2].enabled).to.eq(true);
      expect(run[0].enabled).to.eq(true);
      expect(browseCommandRun({empty: false, focusedAvailable: false})[0].enabled).to.eq(false);
    });

    it('the empty state leads with the filters that emptied the grid', () => {
      const run = browseCommandRun({empty: true, focusedAvailable: false});
      expect(run.map((c) => c.label)).to.deep.eq(['Reset filter', 'Availability', 'Activation', 'Close']);
    });

    it('NOTHING TO FILTER is not a filtered-out list: with no action card on the table the one verb is Close', () => {
      const run = browseCommandRun({empty: true, focusedAvailable: false, none: true});
      expect(run.map((c) => `${c.control}:${c.label}`)).to.deep.eq(['back:Close']);
      // …and the filters stay the way out of a list THEY emptied.
      expect(browseCommandRun({empty: true, focusedAvailable: false, none: false}).map((c) => c.label))
        .to.deep.eq(['Reset filter', 'Availability', 'Activation', 'Close']);
    });
  });
});
