import {mount, shallowMount} from '@vue/test-utils';
import {expect} from 'chai';
import {defineComponent, h, nextTick} from 'vue';
import {globalConfig} from '../getLocalVue';
import ConsoleContextPanel from '@/client/components/console/ConsoleContextPanel.vue';
import ConsolePlacementFactRow from '@/client/components/console/ConsolePlacementFactRow.vue';
import BoardFactGroups from '@/client/components/board/BoardFactGroups.vue';
import ConsoleCellPortrait from '@/client/components/console/ConsoleCellPortrait.vue';
import {SpaceType} from '@/common/boards/SpaceType';
import {SpaceBonus} from '@/common/boards/SpaceBonus';
import {CardName} from '@/common/cards/CardName';
import {SpaceId} from '@/common/Types';
import GamepadGlyph from '@/client/components/gamepad/GamepadGlyph.vue';
import {BoardCellInfo, BoardFact, BoardPlacementPreview} from '@/common/boards/BoardInformationFacts';
import {DossierRow} from '@/client/console/placementDossier';
import {TileType} from '@/common/TileType';

const hazardPenalty: BoardFact = {
  id: 'cost-production',
  category: 'placement-penalty',
  timing: 'cost',
  severity: 'danger',
  recipient: {kind: 'current-player'},
  title: 'Reduce production by ${0}',
  params: ['1'],
};

const oxygenGain: BoardFact = {
  id: 'effect-oxygen',
  category: 'placement-effect',
  timing: 'immediate',
  severity: 'positive',
  recipient: {kind: 'current-player'},
  title: 'Raises oxygen',
  delta: {icon: 'oxygen', amount: 1, direction: 'gain', unit: '%', current: 2, resulting: 3},
};

const preview: BoardPlacementPreview = {
  space: '05',
  kind: 'greenery',
  // A LEGAL cell — the panel only ever previews a placement the server allows;
  // an illegal one carries `illegalReason` and falls back to the hover facts.
  legal: true,
  costFacts: [hazardPenalty],
  immediateFacts: [oxygenGain],
  recipientFacts: [],
  futureScoringFacts: [],
  warningFacts: [],
  ruleFacts: [],
};

const info: BoardCellInfo = {
  space: '05',
  // An EMPTY land cell carrying a printed bonus — matches the `facts` below
  // (a printed-placement-bonus) and the header this fixture asserts on.
  status: {content: 'empty', header: 'Land with a bonus'},
  facts: [{id: 'f', category: 'printed-placement-bonus', timing: 'immediate', severity: 'positive', recipient: {kind: 'current-player'}, title: 'f'}],
};

/** The stand-in of the lazy source dock: the chip's own classes, and the view the panel handed it. */
const SourceDockStub = defineComponent({
  name: 'VaporAsyncComponentWrapper',
  props: {view: {type: Object, default: undefined}, chip: {type: Boolean, default: false}},
  render() {
    return h('div', {class: 'con-src con-src--chip'});
  },
});

function mountPanel(props: Record<string, unknown>) {
  return shallowMount(ConsoleContextPanel, {
    ...globalConfig,
    global: {
      ...globalConfig.global,
      // `console-source-dock` is the LAZY binding of `asyncComponents` (it renders
      // the card face, whose import chain is not this spec's subject) — so it is
      // stubbed here rather than resolved, under the name that binding answers to
      // (`VaporAsyncComponentWrapper`: neither the import's name nor its tag matches a
      // `<script setup>` component's lazy import). Its own contract lives in
      // `promptSource.spec.ts` + the placement e2e probe.
      stubs: {
        'VaporAsyncComponentWrapper': SourceDockStub,
        // THE ONE sections renderer both modes share (TR67) renders for real — its rows stay shallow stubs.
        'console-dossier-sections': false,
        'ConsoleDossierSections': false,
      },
    },
    props: {mode: 'placement', viewerColor: 'red', players: [], ...props},
  });
}

describe('ConsoleContextPanel', () => {
  // The console panel used to render ONLY the hover facts (`boardCellInfo`),
  // which never carry the CONSEQUENCES of placing — so the Ares
  // hazard-adjacency "reduce a production" penalty was invisible on console.
  it('placement mode renders the dossier sections from the preview', () => {
    const wrapper = mountPanel({preview, info, selectedLegal: true});
    const rows = wrapper.findAllComponents(ConsolePlacementFactRow);
    expect(rows.map((r) => (r.props('row') as DossierRow).key))
      .to.deep.eq(['cost-production', 'effect-oxygen']);
    // The cell's own toll is the FIRST section; the reused desktop groups
    // never render in placement mode.
    const heads = wrapper.findAll('.con-context__sec');
    expect(heads[0].classes()).to.include('con-context__sec--effect');
    expect(heads[1].classes()).to.include('con-context__sec--gain');
    expect(wrapper.findComponent(BoardFactGroups).exists()).to.be.false;
  });

  it('falls back to the hover facts when there is no preview (illegal cell)', () => {
    const wrapper = mountPanel({info});
    const rows = wrapper.findAllComponents(ConsolePlacementFactRow);
    expect(rows).to.have.lengthOf(1);
    expect((rows[0].props('row') as DossierRow).key).to.eq('f');
    expect(wrapper.find('.con-context__sec--cellinfo').exists()).to.be.true;
  });

  /**
   * TR67 «КЛЕТКА — ОДНО ДОСЬЕ»: the inspection is the placement's dossier — the hover's facts on the SAME rows, by
   * intent, the cell's OBJECT as the title, the portrait as the head; never the desktop fact groups under a zoom.
   */
  describe('inspection — the same dossier (TR67)', () => {
    it('renders the hover facts on the placement\'s rows, by intent (a preview is placement-only)', () => {
      const wrapper = mountPanel({mode: 'cell', info, preview});
      const rows = wrapper.findAllComponents(ConsolePlacementFactRow);
      expect(rows.map((r) => (r.props('row') as DossierRow).key)).to.deep.eq(['f']);
      expect(wrapper.find('.con-context__sec--gain').exists(), 'a printed bonus is «when placing here»').to.be.true;
      expect(wrapper.findComponent(BoardFactGroups).exists(), 'never the desktop groups').to.be.false;
      expect(wrapper.find('.con-inspector__facts').exists()).to.be.false;
      expect(wrapper.find('[data-cell-title]').text()).to.eq('Land with a bonus');
      expect(wrapper.findAllComponents(GamepadGlyph), 'no controller prompt in the panel').to.have.lengthOf(0);
    });

    it('the portrait heads the column; its ring is lit by the hover facts that name a neighbour; the placing card is a chip', () => {
      const ocean = {space: '06' as SpaceId, spaceType: SpaceType.OCEAN, bonus: [], tileType: TileType.OCEAN};
      const withPortrait: BoardCellInfo = {
        ...info,
        status: {content: 'city', header: 'City', ownerColor: 'blue', tileLabel: CardName.CAPITAL},
        facts: [{
          id: 'ocean-adjacency', category: 'ocean-adjacency-bonus', timing: 'immediate', severity: 'positive',
          recipient: {kind: 'current-player'}, title: 'Adjacent to ocean',
          delta: {icon: 'megacredits', amount: 2, direction: 'gain'}, spaces: ['06' as SpaceId],
          each: {delta: {icon: 'megacredits', amount: 2, direction: 'gain'}},
        }],
        portrait: {
          space: '05' as SpaceId, spaceType: SpaceType.LAND, bonus: [SpaceBonus.PLANT], tileType: TileType.CITY, ownerColor: 'blue',
          sourceCard: CardName.CAPITAL, neighbours: [null, null, ocean, null, null, null],
        },
      };
      const wrapper = mountPanel({mode: 'cell', info: withPortrait});
      const portrait = wrapper.findComponent(ConsoleCellPortrait);
      expect(portrait.exists()).to.be.true;
      const ring = portrait.props('ring') as ReadonlyArray<{piece?: {space: string}, tone?: string}>;
      expect(ring.filter((r) => r.tone !== undefined).map((r) => `${r.piece?.space}:${r.tone}`)).to.deep.eq(['06:ocean']);
      expect(wrapper.find('[data-cell-source]').attributes('data-cell-source-card')).to.eq(CardName.CAPITAL);
    });

    it('a placement\'s ring is lit by the PREVIEW, never by the hover', () => {
      const lit: BoardCellInfo = {...info, portrait: {space: '05' as SpaceId, spaceType: SpaceType.LAND, bonus: [], neighbours: [null, null, {space: '06' as SpaceId, spaceType: SpaceType.OCEAN, bonus: []}, null, null, null]}};
      const wrapper = mountPanel({info: lit, preview, selectedLegal: true});
      const ring = wrapper.findComponent(ConsoleCellPortrait).props('ring') as ReadonlyArray<{tone?: string}>;
      expect(ring.every((r) => r.tone === undefined), 'nothing in this preview names a neighbour').to.be.true;
    });
  });

  /**
   * The IDENTITY block: the big title is the OBJECT (from the tile), the
   * server sentence is demoted, and the conversion formula replaces it when
   * the exchange is structurally known.
   */
  describe('identity', () => {
    it('titles the object from the tile, not from the server sentence', () => {
      const wrapper = mountPanel({
        preview, info, selectedLegal: true,
        placementTitle: 'Select space for greenery tile',
        placementShape: {tileType: TileType.GREENERY, placementType: 'greenery'},
      });
      expect(wrapper.find('.con-context__title').text()).to.eq('Greenery');
      // The generic sentence is redundant — no action line renders.
      expect(wrapper.find('.con-context__action-line').exists()).to.be.false;
      // The identity swatch draws the REAL board tile art.
      expect(wrapper.find('.con-context__tile-art').classes().join(' '))
        .to.contain('board-space-tile--greenery');
    });

    it('keeps a constraint sentence as the quiet action line', () => {
      const wrapper = mountPanel({
        preview, info, selectedLegal: true,
        placementTitle: 'Select a space adjacent to one of your tiles',
        placementShape: {tileType: TileType.CITY},
      });
      expect(wrapper.find('.con-context__action-line').text())
        .to.eq('Select a space adjacent to one of your tiles');
    });

    it('renders the conversion formula instead of the sentence', () => {
      const wrapper = mountPanel({
        preview, info, selectedLegal: true,
        placementTitle: 'Convert 8 plants into greenery',
        placementShape: {tileType: TileType.GREENERY, placementType: 'greenery'},
        conversion: {amount: 8, icon: 'plants'},
      });
      const formula = wrapper.find('.con-context__formula');
      expect(formula.exists()).to.be.true;
      expect(formula.text()).to.contain('8');
      expect(wrapper.find('.con-context__action-line').exists()).to.be.false;
      const spent = wrapper.find('.con-context__formula [data-chip-pool]');
      expect([spent.text(), spent.attributes('data-chip-pool'), spent.attributes('data-chip-step')], 'the price is a promise of the press').to.deep.eq(['8', 'stock/plants', '-8']);
    });
  });

  /**
   * The panel grew several fact blocks, so everything that did NOT carry its
   * own weight had to go — and with the dossier rework the panel now renders
   * ZERO controller prompts: the confirm CTA, the L3 source hint and the
   * cancel legend all live in the ONE bottom command bar and only there.
   */
  describe('the panel renders no controller prompts', () => {
    it('carries no confirm CTA and no L3 hint', () => {
      const wrapper = mountPanel({preview, info, sourceView: {kindKey: 'Card', card: 'Solar Farm', inspectable: true}, selectedLegal: true});
      expect(wrapper.findAll('.con-inspector__placement')).to.have.lengthOf(0);
      expect(wrapper.findAll('.con-context__source-hint')).to.have.lengthOf(0);
      // NO BUTTON GLYPH AT ALL while nothing overflows — the panel's only
      // remaining glyph is the overflow affordance (`stickR Прокрутка`), which
      // renders solely when content is cut. (A text match cannot state this:
      // «Нельзя разместить здесь» legitimately lives in the always-mounted
      // reason well — that is what keeps legal ↔ illegal shift-free.)
      expect(wrapper.findAllComponents(GamepadGlyph)).to.have.lengthOf(0);
    });

    it('renders NO command rows — every verb lives in the command bar', () => {
      const wrapper = mountPanel({preview, info, selectedLegal: true});
      expect(wrapper.findAll('.con-context__cmd')).to.have.lengthOf(0);
      expect(wrapper.findAll('.con-context__commands')).to.have.lengthOf(0);
      expect(wrapper.text()).to.not.match(/Cancel placement/i);
    });
  });

  /**
   * Legal ↔ illegal is a PAINT change plus the reason well — the cell bar is
   * always mounted (fixed line), so the flip never reflows the identity.
   */
  describe('cell state', () => {
    it('a legal cell reads calm; the reason well stays closed', () => {
      const wrapper = mountPanel({preview, info, selectedLegal: true});
      expect(wrapper.find('.con-context__cellbar').classes()).to.include('con-context__cellbar--ok');
      expect(wrapper.find('.con-context__reason-well').classes())
        .to.not.include('con-context__reason-well--open');
    });

    it('an illegal cell flips the bar and opens the reason well', () => {
      const wrapper = mountPanel({info, selectedLegal: false, illegalReason: 'Occupied'});
      expect(wrapper.find('.con-context__cellbar').classes()).to.include('con-context__cellbar--no');
      const well = wrapper.find('.con-context__reason-well');
      expect(well.classes()).to.include('con-context__reason-well--open');
      expect(well.text()).to.contain('Occupied');
    });
  });

  /**
   * THE PANEL IS A HUD, AND THE PLAYER IS POINTING WITH THE D-PAD. A section
   * that grows, collapses or slides on every cursor step makes the panel the
   * moving object on screen and pulls the eye off the hex being chosen — so
   * per-cell navigation may change VALUES and nothing else.
   */
  describe('per-cell navigation is motion-free', () => {
    it('renders sections plainly — no transition group, no height animation', () => {
      const wrapper = mountPanel({preview, info, selectedLegal: true});
      // A `<TransitionGroup>` would leave its own wrapper/classes in the tree.
      expect(wrapper.html()).to.not.match(/con-dsec-/);
      expect(wrapper.findAll('.con-context__body > .con-context__sec').length).to.be.greaterThan(0);
    });

    it('«без штрафа» is one word on the cell line, never a section', () => {
      // A toll-free cell: NO «ЭФФЕКТ КЛЕТКИ» block at all — the absence of an
      // effect is not worth a head + a row — and the cell bar carries the
      // one-word confirmation instead.
      const noToll = mountPanel({
        preview: {...preview, costFacts: [], warningFacts: []}, info, selectedLegal: true,
      });
      expect(noToll.find('.con-context__sec--effect').exists()).to.be.false;
      expect(noToll.find('.con-context__cell-tail').exists()).to.be.true;
      // A taxed cell: the block is back and the tail is gone.
      const taxed = mountPanel({preview, info, selectedLegal: true});
      expect(taxed.find('.con-context__sec--effect').exists()).to.be.true;
      expect(taxed.find('.con-context__cell-tail').exists()).to.be.false;
      // An ILLEGAL cell never claims «без штрафа» — its line carries the refusal.
      const illegal = mountPanel({info, selectedLegal: false});
      expect(illegal.find('.con-context__cell-tail').exists()).to.be.false;
    });

    it('keeps the value node of a row whose value did NOT change', async () => {
      const wrapper = mountPanel({preview, info, selectedLegal: true});
      const before = wrapper.findAllComponents(ConsolePlacementFactRow)
        .map((r) => (r.props('row') as DossierRow).key + ':' + JSON.stringify((r.props('row') as DossierRow).delta));
      // A NEW cell whose oxygen gain is identical: the row model — and with
      // it the value node's key — must come out byte-identical, so nothing
      // re-mounts and nothing animates.
      await wrapper.setProps({preview: {...preview, space: '06'}});
      const after = wrapper.findAllComponents(ConsolePlacementFactRow)
        .map((r) => (r.props('row') as DossierRow).key + ':' + JSON.stringify((r.props('row') as DossierRow).delta));
      expect(after).to.deep.equal(before);
    });
  });

  /**
   * The panel scrolls with the right stick. On a TV the 3 px rail is invisible,
   * so the overflow has to announce itself — otherwise the player cannot tell
   * whether anything is below the fold.
   */
  describe('scroll affordance', () => {
    it('stays silent while everything fits', () => {
      const wrapper = mountPanel({preview, info});
      expect(wrapper.find('.con-inspector__more').exists()).to.be.false;
      expect(wrapper.classes()).to.not.include('con-inspector--more');
    });

    it('a dossier that still does not fit lowers the voice of its task before it asks for the stick — and names the stick TILTED, not its click', async () => {
      const wrapper = mountPanel({
        preview, info, selectedLegal: true, placementTitle: 'Select a space adjacent to one of your tiles', placementShape: {tileType: TileType.CITY},
      });
      const line = wrapper.find('.con-context__action-line');
      const root = wrapper.element as HTMLElement;
      // JSDOM measures nothing: the panel is told it is a hundred pixels short, until the task's sentence gives them back.
      Object.defineProperty(root, 'clientHeight', {configurable: true, value: 500});
      Object.defineProperty(root, 'scrollHeight', {configurable: true, get: () => wrapper.find('.con-context__action-line--quiet').exists() ? 500 : 600});
      await wrapper.trigger('scroll');
      await nextTick();
      await nextTick();
      await nextTick();
      expect(line.exists(), 'the prompt has a task to say').to.be.true;
      expect(line.classes()).to.include('con-context__action-line--quiet');
      expect(wrapper.find('.con-inspector__more').exists(), 'it fits now').to.be.false;
      Object.defineProperty(root, 'scrollHeight', {configurable: true, value: 700});
      await wrapper.trigger('scroll');
      await nextTick();
      await nextTick();
      expect(wrapper.find('.con-inspector__more').findComponent({name: 'GamepadGlyph'}).props('control')).to.eq('stickScroll');
    });

    it('names the control and fades the cut edge once content overflows', async () => {
      const wrapper = mountPanel({preview, info});
      // JSDOM reports every element as zero-height, so drive the measured state
      // directly — the measurement itself is a three-property DOM read. (The
      // component is `<script setup>` — step A of docs/claude/vapor/RECIPES.md:
      // its state is refs, and the spec writes them where it used to `setData`.)
      (wrapper.vm as any).moreBelow = true;
      (wrapper.vm as any).scrolledDown = true;
      await nextTick();
      expect(wrapper.find('.con-inspector__more').exists()).to.be.true;
      expect(wrapper.classes()).to.include('con-inspector--more');
      expect(wrapper.classes()).to.include('con-inspector--scrolled');
    });
  });

  /**
   * What the conversion to `<script setup>` must keep: the lazy source dock still stands where a prompt has a source
   * (and steps aside for the staged play's plate), and the shell — which drives the panel by props alone and stands
   * no ref on it — reaches nothing through one.
   */
  describe('the converted surface', () => {
    it('WHO asked: the source chip takes the prompt\'s view — and yields its place to the staged play\'s plate', () => {
      const sourceView = {kindKey: 'Card', card: CardName.CAPITAL, inspectable: true};
      const asked = mountPanel({preview, info, selectedLegal: true, sourceView});
      const dock = asked.findComponent(SourceDockStub);
      expect(dock.exists(), 'the lazy binding renders under the panel').to.be.true;
      expect(dock.props('view')).to.deep.eq(sourceView);
      expect(dock.props('chip')).to.eq(true);
      expect(asked.find('.con-context__id > .con-context__source > .con-src--chip').exists(), 'in the identity block').to.be.true;

      const staged = mountPanel({
        preview, info, selectedLegal: true, sourceView,
        stagedPlate: {card: CardName.CAPITAL, flow: 'play', price: {amount: 26, icon: 'megacredits'}},
      });
      expect(staged.findComponent(SourceDockStub).exists(), 'the plate names the card — no second chip').to.be.false;
      expect(staged.find('[data-staged-plate] [data-staged-card]').text()).to.eq(CardName.CAPITAL);
      expect(staged.find('[data-staged-price] b').text()).to.eq('26');

      expect(mountPanel({preview, info, selectedLegal: true}).findComponent(SourceDockStub).exists(), 'nobody asked').to.be.false;
    });

    it('THE CELL COUNTS ON FROM WHAT THE PAYMENT LEAVES: a city of 21 M€ paid with one steel leaves 13 of 32 — never the 11 of its price alone', () => {
      // (Domed Crater beside Tharsis Republic, the gallery of the presses, 2026-12-26: the panel said «11 → 14», the rail came to 16.)
      const tharsis: BoardFact = {...oxygenGain, id: 'tharsis', title: 'M€', tableAnswer: true,
        delta: {icon: 'megacredits', amount: 3, direction: 'gain', current: 32, resulting: 35}} as BoardFact;
      const plate = {card: CardName.DOMED_CRATER, flow: 'play', price: {amount: 21, icon: 'megacredits'}};
      const read = (stagedPlate: object | undefined) => {
        const w = mountPanel({preview: {...preview, costFacts: [], immediateFacts: [tharsis]}, info, selectedLegal: true, stagedPlate});
        const row = w.findAllComponents(ConsolePlacementFactRow).map((each) => each.props('row')).find((each) => each.key === 'tharsis');
        return [row?.delta?.current, row?.delta?.resulting];
      };
      expect(read({...plate, paid: {megacredits: 19, steel: 1}})).to.deep.eq([13, 16]);
      expect(read({...plate, paid: {megacredits: 21}}), 'paid in M€ alone').to.deep.eq([11, 14]);
      expect(read(undefined), 'CONTROL — nothing is staged').to.deep.eq([32, 35]);
    });

    it('a STANDARD PROJECT is paid for by the pick: its price stands by its name, a token per row it is paid from', () => {
      const sourceView = {kindKey: 'Standard project', inspectable: false};
      const due = mountPanel({preview, info, selectedLegal: true, sourceView, duePrice: {megacredits: 20, heat: 3}});
      const tokens = due.findAll('.con-context__source [data-due-price]');
      expect(tokens.map((t) => t.find('b').text())).to.deep.eq(['20', '3']);
      expect(tokens.map((t) => [t.attributes('data-chip-pool'), t.attributes('data-chip-step')]), 'a promise the press keeps')
        .to.deep.eq([['stock/megacredits', '-20'], ['stock/heat', '-3']]);
      expect(mountPanel({preview, info, selectedLegal: true, sourceView}).find('[data-due-price]').exists(), 'a placement paid for already says nothing').to.be.false;
    });

    it('a parent\'s ref reaches nothing — the panel exposes no member', () => {
      const Host = defineComponent({
        render: () => h('div', [h(ConsoleContextPanel, {ref: 'panel', mode: 'placement', viewerColor: 'red', players: [], preview, info})]),
      });
      const host = mount(Host, {
        ...globalConfig,
        global: {...globalConfig.global, stubs: {VaporAsyncComponentWrapper: SourceDockStub, ConsoleCellPortrait: true, ConsolePlacementFactRow: true}},
      });
      expect(host.find('.con-context').exists(), 'the panel stands under the host').to.be.true;
      expect(Object.keys((host.vm.$refs.panel ?? {}) as object), 'every value is a prop; the shell stands no ref on it').to.deep.eq([]);
    });
  });
});
