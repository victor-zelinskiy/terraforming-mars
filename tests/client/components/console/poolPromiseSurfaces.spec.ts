/*
 * A «now → then» reading prints what it PROMISES (`components/actions/poolPromise.ts`) — the attributes the display-truth
 * witness of the e2e census holds to the server's word. Here: the surfaces that draw one put it on the element with the
 * figures, and stay silent where the reading is not about the viewer's own pool (a card's animals, another player's row, a
 * lane the card keeps units from).
 */
import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {globalConfig} from '../getLocalVue';
import {Resource} from '@/common/Resource';
import {CardName} from '@/common/cards/CardName';
import {DossierRow} from '@/client/console/placementDossier';
import {ConversionPromptVm} from '@/client/console/conversionPromptModel';
import {paymentRowAttrs} from '@/client/console/paymentPlan';
import ActionEffectChip from '@/client/components/actions/ActionEffectChip.vue';
import ConsoleHydroGains from '@/client/components/console/hydroFlow/ConsoleHydroGains.vue';
import ConsolePlacementFactRow from '@/client/components/console/ConsolePlacementFactRow.vue';
import ConsoleAmountOperation from '@/client/components/console/foundation/ConsoleAmountOperation.vue';

type Mounted = {findAll: (selector: string) => Array<{attributes: (name: string) => string | undefined}>};

describe('the surfaces print what they promise', () => {
  const said = (w: unknown): Array<string> => (w as Mounted).findAll('[data-chip-pool]').map((el) =>
    `${el.attributes('data-chip-pool')} ${el.attributes('data-chip-now')}→${el.attributes('data-chip-then')}`);

  it('the Hydronetwork\'s «Вы получите»: a stock, a production and a card\'s bonus — a card\'s animals are no pool of the rail', () => {
    const w = mount(ConsoleHydroGains, {
      ...globalConfig,
      props: {
        view: {lines: [
          {resource: Resource.PLANTS, before: 5, after: 7, delta: 2},
          {resource: Resource.MEGACREDITS, production: true, before: 1, after: 2, delta: 1},
          {special: 'animals', before: 0, after: 2, delta: 2, cardName: CardName.BIRDS},
        ], rawChips: []},
        extras: [{card: CardName.SOCIAL_HEATING, resource: Resource.HEAT, amount: 3, before: 4, after: 7}],
      },
    } as never);
    expect(said(w)).to.deep.equal(['stock/plants 5→7', 'production/megacredits 1→2', 'stock/heat 4→7']);
  });

  it('a dossier row: the viewer\'s own figures only — a recipient\'s block and a statement about the cell are silent', () => {
    const row = (over: Partial<DossierRow> = {}): DossierRow => ({
      key: 'fact', label: 'Plants', severity: 'positive', count: 1, reasons: [],
      delta: {icon: 'plants', amount: 2, direction: 'gain', current: 3, resulting: 5}, ...over,
    });
    const of = (model: DossierRow, own: boolean): Array<string> => said(mount(ConsolePlacementFactRow, {...globalConfig, props: {row: model, own}} as never));
    expect(of(row(), true)).to.deep.equal(['stock/plants 3→5']);
    expect(of(row(), false), 'another player\'s row').to.deep.equal([]);
    expect(of(row({neutralDelta: true}), true), 'a statement about the cell').to.deep.equal([]);
  });

  it('an amount operation: both sides, following the dial', async () => {
    const vm = (value: number): ConversionPromptVm => ({
      kind: 'conversion', headlineKey: undefined, neutral: value === 0, binary: false, min: 0, max: 5, value,
      from: {icon: 'energy', labelKey: '', production: false, current: 5, after: 5 - value, delta: -value},
      to: {icon: 'heat', labelKey: '', production: false, current: 2, after: 2 + value, delta: value},
    });
    const w = mount(ConsoleAmountOperation, {...globalConfig, props: {vm: vm(0)}} as never);
    expect(said(w)).to.deep.equal(['stock/energy 5→5', 'stock/heat 2→2']);
    await (w as unknown as {setProps: (p: object) => Promise<void>}).setProps({vm: vm(3)});
    expect(said(w)).to.deep.equal(['stock/energy 5→2', 'stock/heat 2→5']);
  });

  it('the chip: two figures, a bare delta — and nothing for another player\'s share or an effect that will not happen', () => {
    const chip = (props: object): Array<string | undefined> => {
      const el = mount(ActionEffectChip, {...globalConfig, props} as never) as unknown as {attributes: (name: string) => string | undefined};
      return ['pool', 'now', 'then', 'step'].map((name) => el.attributes(`data-chip-${name}`));
    };
    const gain = {direction: 'gain', icon: 'megacredits', amount: 4};
    expect(chip({effect: {...gain, current: 10, resulting: 14}})).to.deep.equal(['stock/megacredits', '10', '14', undefined]);
    expect(chip({effect: gain})).to.deep.equal(['stock/megacredits', undefined, undefined, '4']);
    expect(chip({effect: {...gain, icons: ['megacredits', 'energy'], note: 'production'}}), 'one of several kinds — no single pool').to.deep.equal([undefined, undefined, undefined, undefined]);
    expect(chip({effect: gain, own: false}), 'another player\'s').to.deep.equal([undefined, undefined, undefined, undefined]);
    expect(chip({effect: gain, skipped: true}), 'what is lost').to.deep.equal([undefined, undefined, undefined, undefined]);
  });

  it('a payment row: what the lane leaves — a lane the card keeps units from counts less than the rail, and is silent', () => {
    const lane = {unit: 'steel' as const, available: 4, remaining: 1, reserved: false};
    expect(paymentRowAttrs(lane)).to.deep.equal({'data-chip-pool': 'stock/steel', 'data-chip-now': 4, 'data-chip-then': 1});
    expect(paymentRowAttrs({...lane, reserved: true})).to.deep.equal({});
  });
});
