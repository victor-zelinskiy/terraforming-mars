import {expect} from 'chai';
import {mount} from '@vue/test-utils';
import {h, nextTick} from 'vue';
import {globalConfig} from '../getLocalVue';
import ConsoleVariantChoice from '@/client/components/console/foundation/ConsoleVariantChoice.vue';
import {VariantChoiceOption} from '@/client/console/variantChoiceModel';
import {CardRenderItemType} from '@/common/cards/render/CardRenderItemType';
import {ItemType} from '@/common/cards/render/Types';

/*
 * THE VARIANT CHOICE — the ONE grammar of «choose one of these» (TR51). The component renders the three facts as
 * three paints (the cursor, the answer — the ONE seal —, the rules with the reason inside the tile), the «ИЛИ»
 * medallion between mutually exclusive results only, the card's printed row when the host hands it, and the
 * radiogroup's ARIA; a click SELECTS (emits `pick`), never commits.
 */
const SCIENCE: ItemType = {is: 'item', type: CardRenderItemType.RESOURCE, amount: -1, resource: 'Science'} as unknown as ItemType;

function option(key: string, focused: boolean, selected: boolean, off: boolean, extra: Partial<VariantChoiceOption> = {}): VariantChoiceOption {
  return {key, state: {focused, selected, off}, title: key, ...extra};
}

function make(options: ReadonlyArray<VariantChoiceOption>, props: Record<string, unknown> = {}) {
  return mount(ConsoleVariantChoice, {...globalConfig, props: {options, label: 'Choose', ...props}});
}

describe('ConsoleVariantChoice', () => {
  it('«КУДА ЛЯЖЕТ» (TR56, П1): an option names its ADDRESSES — up to three holder faces and the count; one holder its name', () => {
    const holders = ['Dirigibles', 'Aerial Mappers', 'Floating Habs', 'Titan Shuttles'].map((name) => ({name, resources: 1}));
    const w = make([
      option('mechs', false, false, false, {destinations: {cards: [{name: 'Construction Mechs', resources: 2}] as never, count: 1}}),
      option('floaters', false, false, false, {destinations: {cards: holders as never, count: 4}}),
      option('fighters', false, false, true, {reason: 'No card'}),
    ]);
    const dest = w.findAll('[data-vchoice-dest]');
    expect(dest.map((d) => d.attributes('data-vchoice-dest-count')), 'a refused option has no addresses').deep.eq(['1', '4']);
    expect(dest[0].findAll('[data-vchoice-dest-card]').map((f) => f.attributes('data-vchoice-dest-card'))).deep.eq(['Construction Mechs']);
    expect(dest[0].find('[data-vchoice-dest-label]').text(), 'one holder names itself').eq('Construction Mechs');
    expect(dest[1].findAll('[data-vchoice-dest-card]'), 'the faces are capped — the count says the rest').has.length(3);
    expect(dest[1].find('[data-vchoice-dest-label]').text()).contains('4');
  });

  it('TR58 — the options are PRICES: the ONE good they all buy stands once AFTER the last option, its addresses once; not an option', () => {
    const floater: ItemType = {is: 'item', type: CardRenderItemType.RESOURCE, amount: 3, resource: 'Floater'} as unknown as ItemType;
    const holders = [{name: 'Dirigibles', resources: 1}, {name: 'Aerial Mappers', resources: 0}];
    const w = make([option('plants', true, false, false), option('heat', false, false, false)],
      {shared: {printed: [floater], destinations: {cards: holders as never, count: 2}}});
    const shared = w.findAll('[data-vchoice-shared]');
    expect(shared, 'printed ONCE').has.length(1);
    expect(shared[0].find('[data-vchoice-print]').exists(), 'the card\'s own result nodes').is.true;
    expect(shared[0].find('[data-vchoice-dest]').attributes('data-vchoice-dest-count')).eq('2');
    expect(w.findAll('.con-vchoice__opt [data-vchoice-dest]'), 'no option repeats the addresses').has.length(0);
    expect(w.findAll('[role="radio"]'), 'the good is not an option — two radios, no third stop').has.length(2);
    const kids = Array.from(w.find('.con-vchoice').element.children);
    const lastOpt = kids.map((k) => k.classList.contains('con-vchoice__opt')).lastIndexOf(true);
    expect(kids.indexOf(shared[0].element), 'after the last option').greaterThan(lastOpt);
    expect(make([option('a', false, false, false), option('b', false, false, false)]).find('[data-vchoice-shared]').exists(), 'absent without the prop').is.false;
  });

  it('a radiogroup of radios — aria-checked is the ANSWER, aria-disabled the rules', () => {
    const w = make([option('a', true, false, false), option('b', false, true, false), option('c', false, false, true, {reason: 'No card'})]);
    expect(w.find('.con-vchoice').attributes('role')).eq('radiogroup');
    const radios = w.findAll('[role="radio"]');
    expect(radios.map((r) => r.attributes('aria-checked'))).deep.eq(['false', 'true', 'false']);
    expect(radios.map((r) => r.attributes('aria-disabled'))).deep.eq(['false', 'false', 'true']);
  });

  it('ONE mark of the answer: the seal is on the selected option only, and it is paint, not text', () => {
    const w = make([option('a', true, false, false), option('b', false, true, false)]);
    expect(w.findAll('.con-vchoice__seal--on')).has.length(1);
    expect(w.findAll('.con-vchoice__opt')[1].find('.con-vchoice__seal--on').exists()).is.true;
    expect(w.text()).not.to.contain('✓');
  });

  it('a decided group RECEDES its other live options — never the cursor\'s, never a refused one', () => {
    const w = make([option('a', false, true, false), option('b', false, false, false), option('c', true, false, false), option('d', false, false, true)]);
    const recede = w.findAll('.con-vchoice__opt').map((o) => o.classes().includes('con-vchoice__opt--recede'));
    expect(recede).deep.eq([false, true, false, false]);
  });

  it('a refused option carries its reason INSIDE the tile; a refused option without one says nothing (one loss, one voice)', () => {
    const w = make([option('a', false, false, true, {reason: 'No card to add the resource to'}), option('b', false, false, true)]);
    const reasons = w.findAll('.con-vchoice__reason');
    expect(reasons).has.length(1);
    expect(reasons[0].text()).to.contain('No card to add the resource to');
  });

  it('«ИЛИ» stands between EXCLUSIVE results only — a pick list has none', () => {
    expect(make([option('a', false, false, false), option('b', false, false, false), option('c', false, false, false)]).findAll('.con-vchoice__or')).has.length(2);
    expect(make([option('a', false, false, false), option('b', false, false, false)], {exclusive: false, layout: 'list'}).findAll('.con-vchoice__or')).has.length(0);
  });

  it('the printed row renders the face nodes it is handed; a door draws its ›; the host\'s attributes ride the tile', () => {
    const w = make([
      option('a', false, false, false, {printed: [SCIENCE], title: ''}),
      option('b', false, false, false, {door: true, attrs: {'data-branch-pos': '1'}}),
    ]);
    const [a, b] = w.findAll('.con-vchoice__opt');
    expect(a.find('[data-vchoice-print]').exists()).is.true;
    expect(a.find('.con-vchoice__head').exists(), 'no words, no head — the print speaks alone').is.false;
    expect(b.find('.con-vchoice__door').exists()).is.true;
    expect(b.attributes('data-branch-pos')).eq('1');
  });

  it('a click SELECTS — it emits the option\'s index, it never commits', async () => {
    const w = make([option('a', false, false, false), option('b', false, false, false)]);
    await w.findAll('.con-vchoice__opt')[1].trigger('click');
    expect(w.emitted('pick')).deep.eq([[1]]);
  });

  it('the layout is a class of the group (compare · column · list)', () => {
    expect(make([option('a', false, false, false)], {layout: 'column'}).classes()).to.include('con-vchoice--column');
    expect(make([option('a', false, false, false)], {layout: 'list'}).classes()).to.include('con-vchoice--list');
    expect(make([option('a', false, false, false)]).classes()).to.include('con-vchoice--compare');
  });

  describe('THE PALETTE (TR54) — the hero, the number, the quiet zero, one kicker, no medallion', () => {
    const hero = (icon: string, amount: number): Partial<VariantChoiceOption> => ({title: '', hero: {kind: 'resource', icon, amount, direction: 'gain'}});
    const six = () => [
      option('m', false, false, false, {...hero('megacredits', 0), quiet: 'production 0'}),
      option('s', true, false, false, hero('steel', 2)),
      option('t', false, false, false, {...hero('titanium', 0), quiet: 'production 0'}),
      option('p', false, true, false, hero('plants', 3)),
      option('e', false, false, false, hero('energy', 1)),
      option('h', false, false, false, hero('heat', 4)),
    ];

    it('every tile leads with the own sprite of its resource and its number — no print, no words', () => {
      const w = make(six(), {layout: 'palette', kicker: 'One of 6', emblem: 'wild'});
      expect(w.classes()).to.include('con-vchoice--palette');
      const heroes = w.findAll('[data-vchoice-hero]');
      expect(heroes.map((h) => h.attributes('data-vchoice-hero-icon'))).deep.eq(['megacredits', 'steel', 'titanium', 'plants', 'energy', 'heat']);
      expect(heroes[1].find('.con-vchoice__heroicon').classes()).to.include.members(['resource_icon', 'resource_icon--steel']);
      expect(w.findAll('[data-vchoice-figure]').map((f) => f.text())).deep.eq(['0', '+2', '0', '+3', '+1', '+4']);
      expect(w.findAll('[data-vchoice-print]')).has.length(0);
      expect(w.findAll('.con-vchoice__title')).has.length(0);
    });

    it('a zero stays a full answer: quiet (its line inside), never refused, never hidden — six radios', () => {
      const w = make(six(), {layout: 'palette'});
      expect(w.findAll('[role="radio"]')).has.length(6);
      const tiles = w.findAll('.con-vchoice__opt');
      expect(tiles.map((t) => t.classes().includes('con-vchoice__opt--quiet'))).deep.eq([true, false, true, false, false, false]);
      expect(tiles.some((t) => t.classes().includes('con-vchoice__opt--off'))).is.false;
      expect(tiles[2].find('[data-vchoice-quiet]').text()).to.contain('production 0');
      expect(tiles[0].find('.con-vchoice__figure').classes()).to.include('con-vchoice__figure--zero');
    });

    it('a reason wraps by its WORDS in a palette — the translation\'s no-break space joins nothing there; elsewhere it stands', () => {
      const tight = [option('m', false, false, false, {...hero('megacredits', 0), quiet: 'production −1 → 0'}), option('s', false, false, false, hero('steel', 2))];
      const palette = make(tight, {layout: 'palette'});
      expect(palette.find('[data-vchoice-quiet]').text()).to.contain('production −1 → 0').and.not.contain(' ');
      const column = make(tight, {layout: 'column'});
      expect(column.find('[data-vchoice-quiet]').text()).to.contain('production −1');
    });

    it('ONE kicker with the printed «?» at its start, and no «ИЛИ» medallion between the tiles', () => {
      const w = make(six(), {layout: 'palette', kicker: 'One of 6', emblem: 'wild'});
      expect(w.findAll('[data-vchoice-kicker]')).has.length(1);
      expect(w.find('[data-vchoice-emblem="wild"]').attributes('src')).eq('assets/resources/wild.png');
      expect(w.find('[data-vchoice-kicker]').text()).eq('One of 6');
      expect(w.findAll('.con-vchoice__or')).has.length(0);
      expect(w.findAll('.con-vchoice__seal--on')).has.length(1);
    });

    it('the kicker belongs to the palette — a comparison draws none, and keeps its medallions', () => {
      const w = make([option('a', false, false, false), option('b', false, false, false)], {kicker: 'One of 2', emblem: 'wild'});
      expect(w.findAll('[data-vchoice-kicker]')).has.length(0);
      expect(w.findAll('.con-vchoice__or')).has.length(1);
    });

    it('a production hero stands on its bronze plate; a loss reads «−N»', () => {
      const w = make([
        option('a', false, false, false, {title: '', hero: {kind: 'production', icon: 'heat', amount: 1, direction: 'loss'}}),
        option('b', false, false, false, {title: '', hero: {kind: 'production', icon: 'steel', amount: 1, direction: 'loss'}}),
      ], {layout: 'palette'});
      expect(w.findAll('.con-vchoice__heroplate--prod')).has.length(2);
      expect(w.findAll('[data-vchoice-figure]').map((f) => f.text())).deep.eq(['−1', '−1']);
      expect(w.find('.con-vchoice__figure').classes()).to.include('con-vchoice__figure--loss');
    });

    it('a tile is no narrower than the WIDEST READING of the row: the group measures it and every tile takes it as its floor', async () => {
      // (A render function for the host's reading — the runtime compiler is not in this build.)
      const reading = () => h('span', {class: 'reading-probe'}, [h('b', {class: 'cur'}, '277'), h('i', '→'), h('b', {class: 'res'}, '278')]);
      // (ATTACHED: the measure reads paddings off computed styles, and this DOM computes nothing for a detached tree —
      // every padding of it reads «0».)
      const w = mount(ConsoleVariantChoice as any, {
        ...globalConfig,
        props: {options: six(), label: 'Choose', layout: 'palette'},
        slots: {body: reading},
        attachTo: document.body,
      });
      const group = w.element as HTMLElement;
      // No layout in this DOM (every box reads 0): nothing is measured, the sheet's own floor stands.
      expect(group.style.getPropertyValue('--vchoice-need')).to.eq('');

      // The first tile's reading AS LAID OUT: its members stand at 10…30 and 60…100 of their own pixels, inside a chip of
      // 6 + 8 px padding, on a tile of 8 + 8.
      const laid = (el: Element | null, left: number, width: number): void => {
        Object.defineProperty(el as HTMLElement, 'offsetLeft', {configurable: true, get: () => left});
        Object.defineProperty(el as HTMLElement, 'offsetWidth', {configurable: true, get: () => width});
      };
      const tiles = w.findAll('.con-vchoice__opt');
      const wide = tiles[0].find('.reading-probe').element as HTMLElement;
      wide.style.paddingLeft = '6px';
      wide.style.paddingRight = '8px';
      (tiles[0].element as HTMLElement).style.paddingLeft = '8px';
      (tiles[0].element as HTMLElement).style.paddingRight = '8px';
      laid(wide.querySelector('.cur'), 10, 20);
      laid(wide.querySelector('i'), 34, 20);
      laid(wide.querySelector('.res'), 60, 40);
      // …and a second tile with a short one.
      const short = tiles[1].find('.reading-probe').element as HTMLElement;
      laid(short.querySelector('.cur'), 0, 8);
      laid(short.querySelector('.res'), 20, 12);

      await w.setProps({options: six()});
      await nextTick();
      // 90 of members + 14 of the chip's padding + 16 of the tile's, and a pixel of air.
      expect(group.style.getPropertyValue('--vchoice-need'), 'the widest reading is every tile\'s floor').to.eq('121px');

      // A MEMBER THE READING DOES NOT DRAW IS NO PART OF IT: the chip's own icon, `display: none` in a palette, stands first
      // with a box of zeros (on the couch's 4K its «left» of 0 made a floor of 2935 px), and a member out of the flow
      // stands far away — neither moves the floor.
      const icon = document.createElement('span');
      icon.style.display = 'none';
      wide.insertBefore(icon, wide.firstChild);
      laid(icon, 0, 0);
      const away = document.createElement('span');
      away.style.position = 'absolute';
      wide.appendChild(away);
      laid(away, 1700, 40);
      await w.setProps({options: six()});
      await nextTick();
      expect(group.style.getPropertyValue('--vchoice-need'), 'a hidden or out-of-flow member changes nothing').to.eq('121px');

      // UNDER A ZOOM OF ITS OWN: the same chip at twice its own pixels on a tile at a zoom of 1 — its members' 90 and its
      // padding's 14 are 208 of the tile's pixels; the floor is in the TILE's.
      Object.defineProperty(wide, 'currentCSSZoom', {configurable: true, get: () => 2});
      await w.setProps({options: six()});
      await nextTick();
      expect(group.style.getPropertyValue('--vchoice-need'), 'a reading is brought into the tile\'s pixels by its zoom').to.eq('225px');
      expect(group.hasAttribute('data-vchoice-fold'), 'a group with no width of its own measured decides no fold').to.equal(false);

      // THE FOLD KEEPS ITS TILES EQUALS: a group 700 px wide (a gap of 8) holds three tiles of that floor in a line, so the
      // six fold as 3 + 3 — one width for every tile, the line's share (228 px), never 4 + 2 with the last two grown.
      Object.defineProperty(group, 'clientWidth', {configurable: true, get: () => 700});
      group.style.columnGap = '8px';
      await w.setProps({options: six()});
      await nextTick();
      expect([group.getAttribute('data-vchoice-fold'), group.style.getPropertyValue('--vchoice-tile')], 'six fold as 3 + 3, one width').to.deep.equal(['3', '228px']);
      // …and a group wide enough for all six in one line folds nothing: the tiles share the line as equals.
      Object.defineProperty(group, 'clientWidth', {configurable: true, get: () => 2000});
      await w.setProps({options: six()});
      await nextTick();
      expect([group.hasAttribute('data-vchoice-fold'), group.style.getPropertyValue('--vchoice-tile')], 'one line: no fold').to.deep.equal([false, '']);

      // Another layout has no such floor: the variable is taken back.
      await w.setProps({layout: 'compare'});
      await nextTick();
      expect(group.style.getPropertyValue('--vchoice-need')).to.eq('');
      w.unmount();
    });
  });
});
