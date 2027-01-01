import {mount} from '@vue/test-utils';
import {defineComponent, h} from 'vue';
import {globalConfig} from '../getLocalVue';
import {expect} from 'chai';
import ConsoleResourcePanel from '@/client/components/console/ConsoleResourcePanel.vue';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {Tag} from '@/common/cards/Tag';
import {PartyName} from '@/common/turmoil/PartyName';
import {tagLabel} from '@/client/cards/tagLabel';
import {CardName} from '@/common/cards/CardName';
import {CONSOLE_TAG_ORDER, NO_TAG_CELL} from '@/client/components/console/consoleTagMatrix';
import {privateScoreState} from '@/client/components/overview/privateScoreState';
import {infoModeState} from '@/client/console/infoModeState';
import {extrasExplorerUi, resetExtrasExplorer} from '@/client/console/consoleExtrasExplorer';
import {beginPanelRewardHold, beginPanelVpHold, clearPanelRewardHold, releasePanelRewardHold, releasePanelVpHold} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {RATING_RAIL_KEY, ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {claimVpShares, releaseVpShares, resetVpShareLedgerForTests, seedVpShares} from '@/client/console/scoreCell/vpShareLedger';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

/** The clocks a row waits on — the kernel's and GSAP's, driven by the row (`motionClock`), never the wall's. */
let motion: MotionClock;

const BASE_GAME_TAGS: ReadonlyArray<Tag> = [
  Tag.BUILDING, Tag.SPACE, Tag.SCIENCE, Tag.POWER, Tag.EARTH, Tag.JOVIAN,
  Tag.PLANT, Tag.MICROBE, Tag.ANIMAL, Tag.CITY,
];
/** Every cell a DECK can print — the order minus the two deck-less counters. */
const ALL_PRINTED: ReadonlyArray<Tag> =
  CONSOLE_TAG_ORDER.filter((t): t is Tag => t !== Tag.EVENT && t !== NO_TAG_CELL);

const NO_PROTECTION = {megacredits: 'off', steel: 'off', titanium: 'off', plants: 'off', energy: 'off', heat: 'off'} as const;

function fakePlayer(tags: Partial<Record<Tag, number>> = {}, extra: Partial<Record<string, unknown>> = {}): PublicPlayerModel {
  return {
    color: 'red',
    protectedResources: {...NO_PROTECTION},
    protectedProduction: {...NO_PROTECTION},
    protectedCardResources: {},
    megacredits: 12, megacreditProduction: 1,
    steel: 0, steelProduction: 0,
    titanium: 0, titaniumProduction: 0,
    plants: 0, plantProduction: 0,
    energy: 0, energyProduction: 0,
    heat: 0, heatProduction: 0,
    steelValue: 2, titaniumValue: 3,
    canUseHeatAsMegaCredits: false,
    canUseTitaniumAsMegacredits: false,
    canUsePlantsAsMegacredits: false,
    terraformRating: 20,
    victoryPointsBreakdown: {total: 20},
    tags,
    noTagsCount: 0,
    tableau: [],
    ...extra,
  } as unknown as PublicPlayerModel;
}

function mountWith(tags: Partial<Record<Tag, number>>, gameTags: ReadonlyArray<Tag> = BASE_GAME_TAGS,
  extra: Partial<Record<string, unknown>> = {}) {
  return mount(ConsoleResourcePanel, {
    global: globalConfig.global,
    props: {player: fakePlayer(tags, extra), gameTags: gameTags as Array<Tag>},
  });
}

const cellTags = (w: ReturnType<typeof mountWith>) =>
  w.findAll('.con-tagmx__cell').map((c) => c.attributes('data-tag-cell'));

describe('ConsoleResourcePanel — МЕТКИ tag matrix', () => {
  it('renders EVERY available tag, zeros included and visible', () => {
    const w = mountWith({[Tag.BUILDING]: 2} as Partial<Record<Tag, number>>);
    expect(cellTags(w)).to.have.length(12); // 10 base printed + events + no-tags
    const zero = w.find('[data-tag-cell="space"]');
    expect(zero.exists()).to.be.true;
    expect(zero.find('.con-tagmx__num').text()).to.eq('0');
  });

  it('a cell names its tag with the console\'s ONE word for it (`tagLabel`), never the lowercase enum key (PL-096)', () => {
    const w = mountWith({[Tag.BUILDING]: 2, [Tag.MICROBE]: 1} as Partial<Record<Tag, number>>);
    expect(w.find('[data-tag-cell="building"]').attributes('aria-label')).to.eq(`${tagLabel(Tag.BUILDING)}: 2`);
    expect(w.find('[data-tag-cell="microbe"]').attributes('aria-label')).to.eq(`${tagLabel(Tag.MICROBE)}: 1`);
    expect(tagLabel(Tag.MICROBE)).to.not.eq('');
  });

  it('marks zero-count cells with the dimmed state, active ones without', () => {
    const w = mountWith({[Tag.BUILDING]: 2} as Partial<Record<Tag, number>>);
    expect(w.find('[data-tag-cell="building"]').classes()).to.not.include('con-tagmx__cell--zero');
    expect(w.find('[data-tag-cell="space"]').classes()).to.include('con-tagmx__cell--zero');
  });

  it('cell order is canonical and unaffected by counts', () => {
    const zeroes = cellTags(mountWith({}));
    const busy = cellTags(mountWith({[Tag.CITY]: 9, [Tag.JOVIAN]: 3} as Partial<Record<Tag, number>>));
    expect(busy).to.deep.eq(zeroes);
    expect(zeroes[0]).to.eq('building');
    expect(zeroes[zeroes.length - 1]).to.eq('none');
  });

  it('a game without an expansion never grows its tags; a full pool shows them all', () => {
    expect(cellTags(mountWith({}))).to.not.include('venus');
    expect(cellTags(mountWith({}, ALL_PRINTED))).to.deep.eq(CONSOLE_TAG_ORDER.map(String));
  });

  it('falls back to the base-game set when gameTags is absent (legacy save)', () => {
    const w = mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {player: fakePlayer({})},
    });
    const tags = cellTags(w);
    expect(tags).to.include('building');
    expect(tags).to.include('event');
    expect(tags).to.include('none');
    expect(tags).to.not.include('moon');
  });

  it('0 → 1 update keeps the SAME DOM cells — no grid rebuild, no reposition', async () => {
    const w = mountWith({});
    const before = w.findAll('.con-tagmx__cell').map((c) => c.element);
    await w.setProps({player: fakePlayer({[Tag.SCIENCE]: 1} as Partial<Record<Tag, number>>)});
    const after = w.findAll('.con-tagmx__cell');
    expect(after).to.have.length(before.length);
    after.forEach((cell, i) => expect(cell.element).to.eq(before[i]));
    const science = w.find('[data-tag-cell="science"]');
    expect(science.classes()).to.not.include('con-tagmx__cell--zero');
    expect(science.find('.con-tagmx__num').text()).to.eq('1');
  });

  it('renders two- and three-digit counts', () => {
    const w = mountWith({[Tag.EARTH]: 12, [Tag.PLANT]: 132} as Partial<Record<Tag, number>>);
    expect(w.find('[data-tag-cell="earth"] .con-tagmx__num').text()).to.eq('12');
    expect(w.find('[data-tag-cell="plant"] .con-tagmx__num').text()).to.eq('132');
  });

  /*
   * The no-tags counter — the one cell that counts the ABSENCE of a tag. It
   * rides its own server field, seats the printed medallion itself (not
   * Tag.vue), and otherwise behaves exactly like every other cell.
   */
  it('the no-tags cell reads the server count, not the tag map', () => {
    const w = mountWith({[Tag.BUILDING]: 2} as Partial<Record<Tag, number>>, BASE_GAME_TAGS, {noTagsCount: 3});
    const cell = w.find('[data-tag-cell="none"]');
    expect(cell.exists()).to.be.true;
    expect(cell.find('.con-tagmx__num').text()).to.eq('3');
    expect(cell.classes()).to.not.include('con-tagmx__cell--zero');
  });

  it('the no-tags cell dims at 0 like any other, and never renders a Tag medallion', () => {
    const w = mountWith({}, BASE_GAME_TAGS, {noTagsCount: 0});
    const cell = w.find('[data-tag-cell="none"]');
    expect(cell.classes()).to.include('con-tagmx__cell--zero');
    expect(cell.find('.con-tagmx__num').text()).to.eq('0');
    // The medallion is the shared `.tag-count` chassis + the no-tags face.
    const medal = cell.find('.con-tagmx__medal');
    expect(medal.classes()).to.include('tag-count');
    expect(medal.classes()).to.include('tag-none');
    expect(medal.classes()).to.include('con-tagmx__medal--none');
  });

  it('an absent noTagsCount (legacy model) reads 0 rather than blank', () => {
    const w = mountWith({}, BASE_GAME_TAGS, {noTagsCount: undefined});
    expect(w.find('[data-tag-cell="none"] .con-tagmx__num').text()).to.eq('0');
  });
});

/**
 * THE ADDITION A STANDING RULE MAKES (Turmoil Redux — R&D Funding: Science
 * tags equal to your influence; the Scientists' party effect: one wild tag).
 * The owner's grammar (2026-10-25): the cell's digit is the count COUNTED
 * right now, and the source is the party's EMBLEM pinned to the medallion's
 * corner — no «0 +1», no line of text over the matrix (the rail has no room
 * for one). The aria sentence still names the source and the amount.
 */
describe('ConsoleResourcePanel — the tag addition', () => {
  const LAW = 'RDX_SCIENTISTS_RD_FUNDING';
  // The unit runner mounts with no locale loaded, so a translated string IS
  // its English key here (the RU wording is the locale file's own guard).
  const LAW_NAME = 'R&D Funding';

  function mountWithLaw(amount: number, tag: Tag = Tag.SCIENCE) {
    return mountWith({[Tag.SCIENCE]: 2} as Partial<Record<Tag, number>>, BASE_GAME_TAGS,
      {tagBonuses: [{tag, amount, resolution: LAW}]});
  }

  it('the digit is the counted total, and the source party emblem stands on the medallion', () => {
    const w = mountWithLaw(2);
    const cell = w.find('[data-tag-cell="science"]');
    expect(cell.find('.con-tagmx__num').text(), 'printed 2 + the law 2').to.eq('4');
    const badge = cell.find('.con-tagmx__src');
    expect(badge.exists()).to.be.true;
    expect(badge.attributes('src')).to.contain('scientists');
    expect(badge.attributes('data-tag-bonus-source')).to.eq(LAW);
  });

  it('a party effect on a cell with no printed tag LIGHTS it — «0 +1» is a collected cell', () => {
    const w = mountWith({} as Partial<Record<Tag, number>>, [...BASE_GAME_TAGS, Tag.WILD],
      {tagBonuses: [{tag: Tag.WILD, amount: 1, party: PartyName.SCIENTISTS}]});
    const cell = w.find('[data-tag-cell="wild"]');
    expect(cell.find('.con-tagmx__num').text()).to.eq('1');
    expect(cell.classes(), 'never dimmed as «not collected»').not.to.include('con-tagmx__cell--zero');
    expect(cell.find('.con-tagmx__src').attributes('data-tag-bonus-source')).to.eq(PartyName.SCIENTISTS);
  });

  it('no other cell carries a badge, and no cell carries one without a rule', () => {
    const w = mountWithLaw(2);
    expect(w.find('[data-tag-cell="space"] .con-tagmx__src').exists()).to.be.false;
    expect(w.findAll('.con-tagmx__src')).to.have.length(1);

    const plain = mountWith({[Tag.SCIENCE]: 2} as Partial<Record<Tag, number>>);
    expect(plain.findAll('.con-tagmx__src')).to.have.length(0);
    expect(plain.find('[data-tag-cell="science"] .con-tagmx__num').text()).to.eq('2');
  });

  it('the cell own sentence carries the addition and its source', () => {
    const w = mountWithLaw(2);
    const label = w.find('[data-tag-cell="science"]').attributes('aria-label') ?? '';
    expect(label).to.contain('4');
    expect(label, 'the law is named, never a bare «+2»').to.contain(LAW_NAME);
  });

  it('the bot seat never shows one — MarsBot takes no seat in the parliament', () => {
    // The SAME model, inspected as the bot: the bot branch fills the cells
    // from its printed tracks, which carry no addition at all.
    const w = mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {
        player: fakePlayer({[Tag.SCIENCE]: 2} as Partial<Record<Tag, number>>,
          {tagBonuses: [{tag: Tag.SCIENCE, amount: 2, resolution: LAW}]}),
        gameTags: BASE_GAME_TAGS as Array<Tag>,
        own: false,
        automa: {
          difficulty: 'normal',
          tracks: [{tags: [Tag.SCIENCE], position: 2, maxPosition: 18, layout: [], regressed: []}],
          actionDeckSize: 10, bonusDeckSize: 7,
          bonusDiscard: [], recurringBonusCards: [], destroyedBonusCards: [],
          playedPile: [], floaters: 0, shippingStorage: {},
        } as never,
      },
    });
    expect(w.findAll('.con-tagmx__src')).to.have.length(0);
  });
});

/**
 * The INSPECTED-PLAYER context (Information Workspace, Y): while the mode is
 * open the shell overrides the rail's `player` to the inspected seat and
 * passes `own` / `vpHidden`. The VP cell must follow the SEAT's rules: the
 * local «Приватный счёт» pref masks only the OWN seat; the game-level
 * hidden-VP rule masks an inspected opponent.
 */
/*
 * THE SCORE HEADER UNDER A HELD RATING (docs/claude/gameplay-polish-ledger.md PL-014): the VP total includes the
 * rating point for point, so it is a DERIVED cell — while a rating step is held on its flight (a reward on the
 * rail, the Parliament's Agenda bonus) the VP cell keeps its pre-step value too, and both tick on the touchdown.
 */
describe('ConsoleResourcePanel — the VP cell is derived from the rating, and is held with it', () => {
  const step: ResourceTransferSpec = {channel: 'stock', resource: RATING_RAIL_KEY, amount: 1};
  const committed = () => fakePlayer({}, {terraformRating: 21, victoryPointsBreakdown: {total: 23}});
  const cells = (w: ReturnType<typeof mount>) => ({
    tr: w.find('.con-score__value--tr').text(),
    vp: w.find('.con-score__cell--vp .con-score__value').text(),
  });

  afterEach(() => clearPanelRewardHold());

  it('a held rating step holds BOTH cells at their pre-step values; the touchdown ticks both', async () => {
    const w = mount(ConsoleResourcePanel, {global: globalConfig.global, props: {player: committed(), gameTags: BASE_GAME_TAGS as Array<Tag>}});
    expect(cells(w)).deep.eq({tr: '21', vp: '23'});
    beginPanelRewardHold([step]);
    await w.vm.$nextTick();
    expect(cells(w), 'the derived cell never announces a point the rating has not shown arriving').deep.eq({tr: '20', vp: '22'});
    releasePanelRewardHold(step);
    await w.vm.$nextTick();
    expect(cells(w)).deep.eq({tr: '21', vp: '23'});
  });

  it('the points a CARD RESOURCE brings its card (TR27 — floaters onto «1 VP / 2») are held in the VP cell alone', async () => {
    const w = mount(ConsoleResourcePanel, {global: globalConfig.global, props: {player: committed(), gameTags: BASE_GAME_TAGS as Array<Tag>}});
    beginPanelVpHold(1);
    await w.vm.$nextTick();
    expect(cells(w), 'the rating is not touched; the score waits for the floater that brings the point').deep.eq({tr: '21', vp: '22'});
    releasePanelVpHold(1);
    await w.vm.$nextTick();
    expect(cells(w)).deep.eq({tr: '21', vp: '23'});
  });

  it('a hold of another row leaves the score header alone', async () => {
    const w = mount(ConsoleResourcePanel, {global: globalConfig.global, props: {player: committed(), gameTags: BASE_GAME_TAGS as Array<Tag>}});
    beginPanelRewardHold([{channel: 'stock', resource: 'megacredits', amount: 2}]);
    await w.vm.$nextTick();
    expect(cells(w)).deep.eq({tr: '21', vp: '23'});
  });

  it('an INSPECTED seat is never reduced by the viewer\'s own holds', async () => {
    const w = mount(ConsoleResourcePanel, {global: globalConfig.global, props: {player: committed(), gameTags: BASE_GAME_TAGS as Array<Tag>, own: false}});
    beginPanelRewardHold([step]);
    await w.vm.$nextTick();
    expect(cells(w)).deep.eq({tr: '21', vp: '23'});
  });
});

/*
 * THE SCORE CELL'S SHARES (TR55 — docs/claude/console/score-cell.md): a share the ledger holds for its host's token
 * keeps the cell at «total − held» until the touchdown; a share with no body ticks with the view and is NAMED in the
 * ticket under the cap — never while the own score is masked.
 */
describe('ConsoleResourcePanel — the VP cell ticks on its own tokens, and names a cause with no body', () => {
  const before = {terraformRating: 21, victoryPointsBreakdown: {total: 23, terraformRating: 21, victoryPoints: 2, detailsCards: [], detailsMilestones: [], detailsAwards: [], detailsCities: []}};
  const vpOf = (w: ReturnType<typeof mount>) => w.find('.con-score__cell--vp .con-score__value').text();
  const seat = () => mount(ConsoleResourcePanel, {
    global: globalConfig.global,
    props: {player: fakePlayer({}, {terraformRating: 21, victoryPointsBreakdown: {total: 25}}), gameTags: BASE_GAME_TAGS as Array<Tag>},
  });

  afterEach(() => {
    resetVpShareLedgerForTests();
    clearPanelRewardHold();
    privateScoreState.enabled = false;
  });

  it('a share held for its token: the cell reads «total − held», then the touchdown ticks it', async () => {
    const w = seat();
    claimVpShares('host', () => true, 10);
    const after = {...before, victoryPointsBreakdown: {...before.victoryPointsBreakdown, total: 25, victoryPoints: 4,
      detailsCards: [{cardName: 'Nuclear Warhead Utilization', victoryPoint: 2, kind: 'fixed'}]}};
    seedVpShares({id: 'p', thisPlayer: before} as never, {id: 'p', game: {phase: 'action'}, thisPlayer: after} as never);
    await w.vm.$nextTick();
    expect(vpOf(w), 'the printed points wait for their token').eq('23');
    releaseVpShares('host', {named: false});
    await w.vm.$nextTick();
    expect(vpOf(w)).eq('25');
  });

  it('a share with no body is NAMED in the ticket under the cap — and the masked score names nothing', async () => {
    const w = seat();
    const after = {...before, victoryPointsBreakdown: {...before.victoryPointsBreakdown, total: 24, victoryPoints: 3,
      detailsCards: [{cardName: 'Capital', victoryPoint: 1, kind: 'conditional'}]}};
    seedVpShares({id: 'p', thisPlayer: before} as never, {id: 'p', game: {phase: 'action'}, thisPlayer: after} as never);
    await w.vm.$nextTick();
    const ticket = w.find('[data-vp-reason]');
    expect(ticket.exists()).is.true;
    expect(ticket.find('.con-score__reason-pts').text()).eq('+1');
    expect(ticket.element.closest('.con-res'), 'the panel clips what leaves it — the ticket stands beside it').is.null;
    privateScoreState.enabled = true;
    await w.vm.$nextTick();
    expect(w.find('[data-vp-reason]').exists(), 'a masked cell tells nothing').is.false;
  });
});

describe('ConsoleResourcePanel — inspected-player VP masking', () => {
  function mountSeat(extra: {own?: boolean, vpHidden?: boolean} = {}) {
    return mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {player: fakePlayer({}), gameTags: BASE_GAME_TAGS as Array<Tag>, ...extra},
    });
  }

  afterEach(() => {
    // Module state is bundle-shared across specs — restore the pref.
    privateScoreState.enabled = false;
  });

  it('the own seat shows the VP number by default', () => {
    const w = mountSeat();
    expect(w.find('.con-score__cell--vp .con-score__value').text()).to.eq('20');
    expect(w.find('.vp-private').exists()).to.be.false;
  });

  it('the own seat masks under the private-score pref', () => {
    privateScoreState.enabled = true;
    const w = mountSeat();
    expect(w.find('.vp-private').exists()).to.be.true;
    expect(w.find('.con-score__cell--vp .con-score__value').exists()).to.be.false;
  });

  it('an inspected opponent masks by the GAME rule, not by the local pref', () => {
    const hidden = mountSeat({own: false, vpHidden: true});
    expect(hidden.find('.vp-private').exists()).to.be.true;

    // Open-VP game: the opponent's number shows even with the local pref on.
    privateScoreState.enabled = true;
    const open = mountSeat({own: false, vpHidden: false});
    expect(open.find('.vp-private').exists()).to.be.false;
    expect(open.find('.con-score__cell--vp .con-score__value').text()).to.eq('20');
  });

  it('carries the switch-motion anchor (data-insp-fade) on the rail root', () => {
    const w = mountSeat();
    expect(w.find('.con-res').attributes()).to.have.property('data-insp-fade');
  });
});

/**
 * The MarsBot PARTICIPANT presentation (Information Workspace inspects the
 * bot seat, the shell passes `automa`) — the PARITY contract: the SAME six
 * standard rows as a human (type-classified: colony storage + the corp
 * store land in their resource's row; the M€ supply keeps its meaning and
 * the separate M€ stores ride the cube capsule), production visually EMPTY
 * (reserved track, never «+0»), and the МЕТКИ zone is the SAME tag matrix,
 * filled from the printed tracks (an unmapped tag reads «—»).
 */
describe('ConsoleResourcePanel — the MarsBot participant rail', () => {
  const automa = {
    difficulty: 'normal',
    tracks: [
      {tags: [Tag.BUILDING], position: 2, maxPosition: 18, layout: [], regressed: []},
      {tags: [Tag.POWER, Tag.JOVIAN], position: 4, maxPosition: 18, layout: [], regressed: []},
    ],
    actionDeckSize: 10, bonusDeckSize: 7,
    bonusDiscard: [], recurringBonusCards: [], destroyedBonusCards: [],
    playedPile: [], floaters: 3,
    shippingStorage: {'Ceres': 4, 'Ganymede': 4, 'Callisto': 2, 'Io': 2, 'Luna': 3, 'Enceladus': 4},
  };

  function mountBot(extraProps: Record<string, unknown> = {}) {
    return mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {
        player: fakePlayer({}), gameTags: BASE_GAME_TAGS as Array<Tag>,
        own: false, automa: automa as never, ...extraProps,
      },
    });
  }

  it('the SAME six standard rows as a human — storage classified by type, zeros shown', () => {
    const w = mountBot();
    const rows = w.findAll('.con-res__row');
    expect(rows).to.have.length(6);
    expect(w.find('.con-res__row--megacredits .con-res__value').text(), 'the M€ SUPPLY, never Luna folded in').to.eq('12');
    expect(w.find('.con-res__row--steel .con-res__value').text(), 'Ceres steel is the steel row').to.eq('4');
    expect(w.find('.con-res__row--titanium .con-res__value').text(), 'no titanium anywhere — a definite 0, never a dash').to.eq('0');
    expect(w.find('.con-res__row--plants .con-res__value').text()).to.eq('4');
    expect(w.find('.con-res__row--energy .con-res__value').text()).to.eq('2');
    expect(w.find('.con-res__row--heat .con-res__value').text()).to.eq('2');
    expect(w.find('.con-res__rows--bot').exists(), 'the bot marker stays on the rows zone').to.be.true;
  });

  it('no production concept: every row keeps the reserved EMPTY track — no chip, no «+0», no dash', () => {
    const w = mountBot();
    const voids = w.findAll('.con-res__prod--void');
    expect(voids).to.have.length(6);
    voids.forEach((v) => expect(v.text()).to.eq(''));
  });

  it('the separate M€ store (Luna) rides the cube capsule, not the value and not a production', () => {
    const w = mountBot();
    const store = w.find('.con-res__row--megacredits [data-store="megacredits"]');
    expect(store.exists()).to.be.true;
    expect(store.find('.con-res__store-num').text()).to.eq('3');
    expect(store.attributes('aria-label')).to.contain('Luna');
    expect(store.attributes('aria-label')).to.contain('3');
    // Nothing stored on the other rows — no capsule anywhere else.
    expect(w.findAll('[data-store]')).to.have.length(1);
  });

  it('the МЕТКИ zone is the SAME matrix — cells from game.tags, counts from the tracks', () => {
    const w = mountBot();
    expect(w.findAll('.con-tagmx__grid'), 'the shared matrix renders').to.have.length(1);
    expect(w.findAll('.con-tagmx__trackrow'), 'the old track-row presentation is gone').to.have.length(0);
    expect(w.find(`[data-tag-cell="${Tag.BUILDING}"] .con-tagmx__num`).text()).to.eq('2');
  });

  it('one shared track fills EVERY of its tag cells with the same number', () => {
    const w = mountBot();
    expect(w.find(`[data-tag-cell="${Tag.POWER}"] .con-tagmx__num`).text()).to.eq('4');
    expect(w.find(`[data-tag-cell="${Tag.JOVIAN}"] .con-tagmx__num`).text()).to.eq('4');
  });

  it('a tag no track serves reads «—» with the not-applicable dim, never a lying 0', () => {
    const w = mountBot();
    // Science exists in the base tag set but this fixture board has no
    // science track — the cell must say «not tracked».
    const science = w.find(`[data-tag-cell="${Tag.SCIENCE}"]`);
    expect(science.find('.con-tagmx__num').text()).to.eq('—');
    expect(science.classes()).to.include('con-tagmx__cell--na');
    expect(science.classes()).to.not.include('con-tagmx__cell--zero');
  });

  it('without `automa` the human presentation is untouched', () => {
    const w = mountWith({});
    expect(w.find('.con-res__rows--bot').exists()).to.be.false;
    expect(w.findAll('.con-res__row')).to.have.length(6);
    expect(w.findAll('.con-res__prod').length).to.be.greaterThan(0);
    expect(w.find(`[data-tag-cell="${Tag.BUILDING}"]`).exists()).to.be.true;
  });
});

/**
 * The VALUE-BADGE layer (railValueModel → ConsoleValueBadge): passive MC-rate
 * coins on the payment resources + VP-coefficient shields on scoring tags.
 * The rows/cells never change their own geometry — the badge is an absolute
 * corner pin, present exactly while the displayed SEAT has the capability.
 */
describe('ConsoleResourcePanel — value badges', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  function mountPlayer(player: PublicPlayerModel, extraProps: Record<string, unknown> = {}) {
    return mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {player, gameTags: BASE_GAME_TAGS as Array<Tag>, ...extraProps},
    });
  }

  afterEach(() => {
    motion.uninstall();
  });

  it('base game: steel «2» and titanium «3»; M€/plants/energy/heat carry none', () => {
    const w = mountPlayer(fakePlayer());
    expect(w.find('[data-mc-badge="steel"] .con-valbadge__text').text()).to.eq('2');
    expect(w.find('[data-mc-badge="titanium"] .con-valbadge__text').text()).to.eq('3');
    expect(w.find('[data-mc-badge="megacredits"]').exists()).to.be.false;
    expect(w.find('[data-mc-badge="plants"]').exists()).to.be.false;
    expect(w.find('[data-mc-badge="energy"]').exists()).to.be.false;
    expect(w.find('[data-mc-badge="heat"]').exists()).to.be.false;
  });

  it('a modified value shows live, never the base (Advanced Alloys player)', () => {
    const w = mountPlayer(fakePlayer({}, {steelValue: 3, titaniumValue: 4}));
    expect(w.find('[data-mc-badge="steel"] .con-valbadge__text').text()).to.eq('3');
    expect(w.find('[data-mc-badge="titanium"] .con-valbadge__text').text()).to.eq('4');
  });

  it('heat gains the coin only under the standing grant (Helion)', () => {
    const w = mountPlayer(fakePlayer({}, {canUseHeatAsMegaCredits: true, heat: 4}));
    expect(w.find('[data-mc-badge="heat"] .con-valbadge__text').text()).to.eq('1');
  });

  it('Luna Trade Federation titanium reads both rates in the wide pill', () => {
    const w = mountPlayer(fakePlayer({}, {canUseTitaniumAsMegacredits: true}));
    const badge = w.find('[data-mc-badge="titanium"]');
    expect(badge.find('.con-valbadge__text').text()).to.eq('3/2');
    expect(badge.classes()).to.include('con-valbadge--wide');
  });

  it('an aux chip is badged only when its ENABLING card is in the tableau', () => {
    const dirigibles = mountPlayer(
      fakePlayer({}, {tableau: [{name: CardName.DIRIGIBLES, resources: 2}]}),
      {boardVisible: true});
    const badge = dirigibles.find('[data-aux-resource] [data-mc-badge]');
    expect(badge.exists()).to.be.true;
    expect(badge.find('.con-valbadge__text').text()).to.eq('3');

    // Same resource TYPE on a non-payment holder → chip yes, badge no.
    const stormcraft = mountPlayer(
      fakePlayer({}, {tableau: [{name: CardName.STORMCRAFT_INCORPORATED, resources: 3}]}),
      {boardVisible: true});
    expect(stormcraft.find('[data-aux-resource]').exists()).to.be.true;
    expect(stormcraft.find('[data-aux-resource] [data-mc-badge]').exists()).to.be.false;
  });

  it('two meanings of one resource are TWO chips (PL-030): the tender with the coin, the storage without — never one number under one coin', () => {
    const w = mountPlayer(
      fakePlayer({}, {tableau: [
        {name: CardName.DIRIGIBLES, resources: 2},
        {name: CardName.STORMCRAFT_INCORPORATED, resources: 3},
      ]}),
      {boardVisible: true});
    const cells = w.findAll('[data-aux-resource]');
    expect(cells.map((c) => c.attributes('data-aux-resource')), 'the tender apart, the storage under the resource\'s own address').to.deep.eq(['floater:payment', 'floater']);
    expect(cells.map((c) => c.find('.con-res-aux__value').text())).to.deep.eq(['2', '3']);
    expect(cells[0].find('[data-mc-badge]').exists(), 'the coin on the tender chip').to.be.true;
    expect(cells[1].find('[data-mc-badge]').exists(), 'no coin on the storage chip').to.be.false;
    const label = cells[0].find('[data-mc-badge]').attributes('aria-label') ?? '';
    expect(label).to.contain('3');
    expect(label, 'the tender chip holds only the tender — no «of» split left to name').not.to.contain(' of ');
  });

  it('a delegate holder beside the tender (TR34 beside EVA Mechs): the delegate chip wears the delegate badge and names its role', () => {
    const w = mountPlayer(
      fakePlayer({}, {tableau: [
        {name: CardName.EVA_MECHS, resources: 1},
        {name: CardName.MARS_ARMY_MECHS, resources: 2},
      ]}),
      {boardVisible: true});
    const cells = w.findAll('[data-aux-resource]');
    expect(cells.map((c) => c.attributes('data-aux-resource'))).to.deep.eq(['mech:payment', 'mech:delegate']);
    expect(cells[0].find('[data-mc-badge]').exists()).to.be.true;
    const badge = cells[1].find('[data-role-badge="delegate"]');
    expect(badge.exists(), 'the delegate badge').to.be.true;
    expect(badge.attributes('aria-label') ?? '').to.contain('A delegate on a resolution per unit');
    expect(cells[1].find('[data-mc-badge]').exists(), 'no coin on the delegates chip').to.be.false;
  });

  it('PL-484: TR57 beside TR40 — the CHOICE chip wears BOTH goods on one production plate, joined by the slant; TR40 keeps its one good', () => {
    const w = mountPlayer(
      fakePlayer({}, {tableau: [
        {name: CardName.MINING_MECHS, resources: 3},
        {name: CardName.FORESTRY_MECHS, resources: 2},
      ]}),
      {boardVisible: true});
    const cells = w.findAll('[data-aux-resource]');
    expect(cells.map((c) => c.attributes('data-aux-resource'))).to.deep.eq(['mech:action:production-steel|production-titanium', 'mech:action:production-plants']);
    const choice = cells[0].find('[data-role-badge="action"]');
    expect(choice.attributes('data-role-choice')).to.eq('2');
    expect(choice.attributes('data-role-plate')).to.eq('production');
    expect(choice.classes()).to.include('con-res-aux__rolebadge--choice');
    expect(choice.findAll('.con-res-aux__roleicon').map((i) => i.classes().find((c) => c.startsWith('resource_icon--')))).to.deep.eq(['resource_icon--steel', 'resource_icon--titanium']);
    expect(choice.findAll('.con-res-aux__roleor')).to.have.length(1);
    // The aria is the whole reading: the family word and «+1 production of your choice».
    expect(choice.attributes('aria-label') ?? '').to.contain('production of your choice');
    const single = cells[1].find('[data-role-badge="action"]');
    expect(single.attributes('data-role-choice')).to.eq(undefined);
    expect(single.classes()).not.to.include('con-res-aux__rolebadge--choice');
    expect(single.findAll('.con-res-aux__roleicon')).to.have.length(1);
  });

  it('a scoring tag carries the VP shield — zero-count cell included', () => {
    const w = mountPlayer(fakePlayer(
      {[Tag.JOVIAN]: 0} as Partial<Record<Tag, number>>,
      {tableau: [{name: CardName.IO_MINING_INDUSTRIES}]}));
    const cell = w.find('[data-tag-cell="jovian"]');
    expect(cell.classes()).to.include('con-tagmx__cell--zero');
    expect(cell.find('[data-tag-vp="jovian"] .con-valbadge__text').text()).to.eq('1');
    // No scoring source → no shield anywhere else.
    expect(w.findAll('.con-valbadge--vp')).to.have.length(1);
  });

  it('a ratio scorer renders the vulgar fraction on its tag', () => {
    const w = mountPlayer(fakePlayer(
      {[Tag.VENUS]: 3} as Partial<Record<Tag, number>>,
      {tableau: [{name: CardName.CULTIVATION_OF_VENUS}]}),
    );
    const wAll = mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {player: fakePlayer(
        {[Tag.VENUS]: 3} as Partial<Record<Tag, number>>,
        {tableau: [{name: CardName.CULTIVATION_OF_VENUS}]}),
      gameTags: ALL_PRINTED as Array<Tag>},
    });
    expect(w.findAll('[data-tag-vp]')).to.have.length(0); // Venus not in base tag set
    expect(wAll.find('[data-tag-vp="venus"] .con-valbadge__text').text()).to.eq('½');
  });

  it('switching the displayed player swaps every badge atomically', async () => {
    const w = mountPlayer(fakePlayer({}, {tableau: [{name: CardName.IO_MINING_INDUSTRIES}]}));
    expect(w.find('[data-mc-badge="steel"] .con-valbadge__text').text()).to.eq('2');
    expect(w.find('[data-tag-vp="jovian"]').exists()).to.be.true;

    await w.setProps({player: fakePlayer({}, {color: 'blue', steelValue: 3, canUseHeatAsMegaCredits: true})});
    expect(w.find('[data-mc-badge="steel"] .con-valbadge__text').text()).to.eq('3');
    expect(w.find('[data-mc-badge="heat"] .con-valbadge__text').text()).to.eq('1');
    expect(w.find('[data-tag-vp="jovian"]').exists()).to.be.false;
    // A seat switch is a context change — never a value pulse.
    expect(w.findAll('.con-valbadge--pulse')).to.have.length(0);
  });

  it('a value change pulses; mount alone never does', async () => {
    const w = mountPlayer(fakePlayer());
    expect(w.findAll('.con-valbadge--pulse')).to.have.length(0);
    await w.setProps({player: fakePlayer({}, {steelValue: 3})});
    await motion.advance(10);
    expect(w.find('[data-mc-badge="steel"]').classes()).to.include('con-valbadge--pulse');
  });

  it('the badge is a passive layer: aria label present, no focusable control', () => {
    const w = mountPlayer(fakePlayer());
    const badge = w.find('[data-mc-badge="steel"]');
    expect(badge.attributes('aria-label')).to.contain('M€');
    expect(badge.attributes('role')).to.eq('img');
    expect(badge.element.querySelector('button, [tabindex]')).to.eq(null);
  });

  it('the MarsBot rail carries no badges (the Automa has no economy of rates)', () => {
    const automa = {
      difficulty: 'normal',
      tracks: [{tags: [Tag.BUILDING], position: 2, maxPosition: 18, layout: [], regressed: []}],
      actionDeckSize: 10, bonusDeckSize: 7,
      bonusDiscard: [], recurringBonusCards: [], destroyedBonusCards: [],
      playedPile: [], floaters: 3,
    };
    const w = mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {
        player: fakePlayer(), gameTags: BASE_GAME_TAGS as Array<Tag>,
        own: false, automa: automa as never,
      },
    });
    expect(w.findAll('.con-valbadge')).to.have.length(0);
  });

  it('full house: every badge kind at once, one per host, stable data hooks', () => {
    const w = mountPlayer(
      fakePlayer(
        {[Tag.JOVIAN]: 2} as Partial<Record<Tag, number>>,
        {
          steelValue: 3, titaniumValue: 4,
          canUseHeatAsMegaCredits: true, canUsePlantsAsMegacredits: true,
          tableau: [
            {name: CardName.IO_MINING_INDUSTRIES},
            {name: CardName.DIRIGIBLES, resources: 1},
            {name: CardName.PSYCHROPHILES, resources: 2},
            {name: CardName.CARBON_NANOSYSTEMS, resources: 0},
          ],
        }),
      {boardVisible: true});
    expect(w.findAll('.con-res__row [data-mc-badge]')).to.have.length(4); // steel/ti/plants/heat
    expect(w.findAll('.con-res-aux__cell [data-mc-badge]')).to.have.length(3); // floaters/microbes/graphene
    expect(w.findAll('[data-tag-vp]')).to.have.length(1);
  });
});

/**
 * The PROTECTION layer (railProtectionModel → ConsoleProtectionMark): the
 * printed shield pinned to a guarded stock. It is passive, it is per SEAT
 * (an inspected opponent shows THEIR shields), and it never claims more than
 * the rules give — a halved effect and a partly-shielded chip each read as
 * their own material.
 */
describe('ConsoleResourcePanel — protection marks', () => {
  const NONE = NO_PROTECTION;

  function mountPlayer(player: PublicPlayerModel, extraProps: Record<string, unknown> = {}) {
    return mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {player, gameTags: BASE_GAME_TAGS as Array<Tag>, ...extraProps},
    });
  }

  it('an unprotected rail carries no shield anywhere', () => {
    const w = mountPlayer(fakePlayer());
    expect(w.findAll('.con-shieldmark')).to.have.length(0);
  });

  it('protected plants: a FULL shield on the plants row only', () => {
    const w = mountPlayer(fakePlayer({}, {
      protectedResources: {...NONE, plants: 'on'},
      plants: 7,
      tableau: [{name: CardName.PROTECTED_HABITATS}],
    }));
    const shield = w.find('[data-protection="plants"]');
    expect(shield.exists()).to.be.true;
    expect(shield.attributes('data-protection-kind')).to.eq('full');
    expect(w.findAll('.con-shieldmark')).to.have.length(1);
    // The mark states the RULE, not just «protected». (The unit runner has no
    // RU bundle: translateText yields the English key, which IS the source text.)
    expect(shield.attributes('aria-label')).to.contain('Opponents cannot remove it');
  });

  it('Botanical Experience: a HALF shield whose label says «lose half, rounded up»', () => {
    const w = mountPlayer(fakePlayer({}, {
      protectedResources: {...NONE, plants: 'half'},
      plants: 7,
      tableau: [{name: CardName.BOTANICAL_EXPERIENCE}],
    }));
    const shield = w.find('[data-protection="plants"]');
    expect(shield.attributes('data-protection-kind')).to.eq('half');
    expect(shield.find('.con-shieldmark__half').exists()).to.be.true;
    expect(shield.find('.con-shieldmark__check').exists()).to.be.false;
    expect(shield.attributes('aria-label')).to.contain('lose half of it, rounded up');
  });

  it('production protection rides the CHIP, not the icon', () => {
    const w = mountPlayer(fakePlayer({}, {
      protectedResources: {...NONE, steel: 'on', titanium: 'on'},
      protectedProduction: {...NONE, steel: 'on', titanium: 'on'},
      tableau: [{name: CardName.LUNAR_SECURITY_STATIONS}],
    }));
    expect(w.findAll('[data-protection="steel"]')).to.have.length(1);
    const prodMark = w.find('[data-protection-production="steel"]');
    expect(prodMark.exists()).to.be.true;
    expect(prodMark.element.closest('.con-res__prod')).to.not.eq(null);
    expect(prodMark.attributes('aria-label')).to.contain('Opponents cannot reduce it');
    // Two stocks + two productions, nothing else.
    expect(w.findAll('.con-shieldmark')).to.have.length(4);
  });

  it('an aux chip is shielded by the blanket type protection', () => {
    const w = mountPlayer(fakePlayer({}, {
      protectedCardResources: {Animal: 'on', Microbe: 'on'},
      tableau: [{name: CardName.PROTECTED_HABITATS}, {name: CardName.BIRDS, resources: 3}],
    }), {boardVisible: true});
    const shield = w.find('.con-res-aux__cell [data-protection]');
    expect(shield.exists()).to.be.true;
    expect(shield.attributes('data-protection-kind')).to.eq('full');
  });

  it('a mixed chip reads PARTIAL and its label names the split', () => {
    const w = mountPlayer(fakePlayer({}, {
      tableau: [{name: CardName.PETS, resources: 4, protectedResources: true}, {name: CardName.BIRDS, resources: 3}],
    }), {boardVisible: true});
    const shield = w.find('.con-res-aux__cell [data-protection]');
    expect(shield.attributes('data-protection-kind')).to.eq('partial');
    const label = shield.attributes('aria-label') ?? '';
    expect(label).to.contain('4');
    expect(label).to.contain('7');
  });

  it('an ordinary holder gets a chip but no shield', () => {
    const w = mountPlayer(fakePlayer({}, {tableau: [{name: CardName.BIRDS, resources: 3}]}), {boardVisible: true});
    expect(w.find('.con-res-aux__cell').exists()).to.be.true;
    expect(w.find('.con-res-aux__cell [data-protection]').exists()).to.be.false;
  });

  it('switching to an inspected opponent swaps the shields with the seat', async () => {
    const w = mountPlayer(fakePlayer({}, {protectedResources: {...NONE, plants: 'on'}, plants: 4}));
    expect(w.find('[data-protection="plants"]').exists()).to.be.true;
    await w.setProps({player: fakePlayer({}, {color: 'blue'}), own: false});
    expect(w.findAll('.con-shieldmark')).to.have.length(0);
    await w.setProps({player: fakePlayer({}, {
      color: 'green',
      protectedProduction: {megacredits: 'on', steel: 'on', titanium: 'on', plants: 'on', energy: 'on', heat: 'on'},
      tableau: [{name: CardName.PRIVATE_SECURITY}],
    }), own: false});
    expect(w.findAll('[data-protection-production]')).to.have.length(6);
    expect(w.findAll('[data-protection]')).to.have.length(0);
  });

  it('the mark is passive: role=img, a label, no focusable control', () => {
    const w = mountPlayer(fakePlayer({}, {protectedResources: {...NONE, plants: 'on'}}));
    const shield = w.find('[data-protection="plants"]');
    expect(shield.attributes('role')).to.eq('img');
    expect((shield.attributes('aria-label') ?? '').length).to.be.greaterThan(0);
    expect(shield.element.querySelector('button, [tabindex]')).to.eq(null);
  });

  it('the MarsBot rail carries no shields', () => {
    const automa = {
      difficulty: 'normal',
      tracks: [{tags: [Tag.BUILDING], position: 1, maxPosition: 18, layout: [], regressed: []}],
      actionDeckSize: 10, bonusDeckSize: 7,
      bonusDiscard: [], recurringBonusCards: [], destroyedBonusCards: [],
      playedPile: [], floaters: 2,
    };
    const w = mountPlayer(
      fakePlayer({}, {protectedResources: {...NONE, plants: 'on'}}),
      {own: false, automa: automa as never});
    expect(w.findAll('.con-shieldmark')).to.have.length(0);
  });
});

/* ── ДОП.РЕСУРСЫ satellite — the Information-workspace half ─────────────────
 * The column is the workspace's extras ZONE: it stays mounted through the
 * whole overlay (empty seats included — the honest «—» plate), fills from
 * the bot's real pools on the bot seat, and paints the ring/cursor states
 * the extras explorer owns. Geometry is never touched by any of it (the
 * caption and the backplate are absolutely seated) — the e2e pixel probe
 * guards the coordinates; these specs pin presence + state classes.
 */
describe('ConsoleResourcePanel — the extras satellite in info mode', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  // Module state is BUNDLE-SHARED — restore every flag we touch.
  afterEach(() => {
    infoModeState.open = false;
    infoModeState.closing = false;
    infoModeState.route = 'summary';
    infoModeState.summaryFocus = 'vp';
    resetExtrasExplorer();
  });

  function mountPlayer(player: PublicPlayerModel, extraProps: Record<string, unknown> = {}) {
    return mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {player, gameTags: BASE_GAME_TAGS as Array<Tag>, ...extraProps},
    });
  }
  const holder = (name: CardName, resources: number) => ({name, resources, calculatedCost: 0});

  afterEach(() => {
    motion.uninstall();
  });

  it('board view keeps the historical contract: unmounted without content', () => {
    const w = mountPlayer(fakePlayer(), {boardVisible: true});
    expect(w.find('.con-res-aux').exists(), 'no holders — no column on the board').to.be.false;
  });

  it('info mode: an EMPTY seat renders NO column — no ghost plate, no caption', () => {
    infoModeState.open = true;
    const w = mountPlayer(fakePlayer(), {boardVisible: false});
    // The zone is skipped by the focus ring (`ctx.extras === false`), so
    // nothing may stand where a chip would be — calm emptiness.
    expect(w.find('.con-res-aux').exists()).to.be.false;
    expect(w.find('.con-res-aux__none').exists()).to.be.false;
  });

  it('info mode mounts the column WITH content and marks the workspace context', () => {
    infoModeState.open = true;
    const w = mountPlayer(fakePlayer({}, {tableau: [holder(CardName.BIRDS, 3)]}), {boardVisible: false});
    expect(w.find('.con-res-aux').exists()).to.be.true;
    expect(w.find('.con-res-aux').classes()).to.include('con-res-aux--info');
    // NO caption (stable-chassis iteration): the chips are the label and
    // the command bar names the focused type — the column may not draw a
    // second heading of its own.
    expect(w.find('.con-res-aux__cap').exists(), 'the caption is retired').to.be.false;
  });

  it('the summary ring stands on ONE CHIP (per-chip ring stops)', () => {
    infoModeState.open = true;
    infoModeState.summaryFocus = 'extras';
    infoModeState.extrasCursor = 0;
    const w = mountPlayer(fakePlayer({}, {tableau: [holder(CardName.BIRDS, 3)]}), {boardVisible: false});
    expect(w.find('.con-res-aux').classes()).to.include('con-res-aux--focused');
    expect(w.findAll('.con-res-aux__cell')).to.have.length(1);
    // The cursor ring rides the CONCRETE chip, never a group plate.
    expect(w.find('.con-res-aux__cell').classes()).to.include('con-res-aux__cell--cursor');
  });

  it('the extras route paints cursor and selection on the CELLS (one owner: extrasExplorerUi)', () => {
    infoModeState.open = true;
    infoModeState.route = 'extras';
    extrasExplorerUi.typeKey = 'animal';
    extrasExplorerUi.typeCursor = 0;
    extrasExplorerUi.zone = 'types';
    const w = mountPlayer(fakePlayer({}, {tableau: [holder(CardName.BIRDS, 0)]}), {boardVisible: false});
    const cell = w.find('[data-exr-type="animal"]');
    expect(cell.exists()).to.be.true;
    expect(cell.classes()).to.include('con-res-aux__cell--active');
    expect(cell.classes()).to.include('con-res-aux__cell--cursor');
    expect(cell.find('.con-res-aux__value').text(), 'a zero holder still shows its honest 0').to.eq('0');
  });

  it('a seat switch keeps a shared TYPE\'s cell NODE (semantic identity) and arms the swap mode', async () => {
    infoModeState.open = true;
    const w = mountPlayer(fakePlayer({}, {tableau: [holder(CardName.BIRDS, 3)]}), {boardVisible: false});
    const before = w.find('[data-exr-type="animal"]').element;
    await w.setProps({player: fakePlayer({}, {color: 'blue', tableau: [holder(CardName.PETS, 5)]}), own: false});
    // The `player.color` watcher armed the in-place transition mode in the
    // SAME patch the cells swapped — leaves instant, enters fade in place,
    // so nothing can render below the old set and rise afterwards.
    expect((w.vm as unknown as {auxSwapMode: boolean}).auxSwapMode, 'the swap mode armed for the switch frame').to.be.true;
    const after = w.find('[data-exr-type="animal"]');
    expect(after.element, 'the SAME node — identity by type key, never a re-mounted subtree').to.eq(before);
    expect(after.find('.con-res-aux__value').text(), 'the number patched under the dip').to.eq('5');
    await motion.advance(360);
    expect((w.vm as unknown as {auxSwapMode: boolean}).auxSwapMode, 'the mode releases after the beat').to.be.false;
  });

  it('the bot seat fills the SAME cells from its CARD-TYPE pools only (standard storage lives in the rows)', () => {
    infoModeState.open = true;
    const automa = {
      difficulty: 'normal', tracks: [], actionDeckSize: 10, bonusDeckSize: 7,
      bonusDiscard: [], recurringBonusCards: [], destroyedBonusCards: [],
      playedPile: [], floaters: 3, shippingStorage: {'Ceres': 2, 'Enceladus': 4},
    };
    const w = mountPlayer(fakePlayer(), {boardVisible: false, own: false, automa: automa as never});
    const cells = w.findAll('.con-res-aux__cell');
    // Ceres steel is a STANDARD row, never an extras chip; the keys are the
    // human type-key space (semantic focus survives a seat switch).
    expect(cells.map((c) => c.attributes('data-exr-type'))).to.deep.eq(['floater', 'microbe']);
    expect(cells[0].attributes('data-aux-resource'), 'an inspected seat is never a flight anchor').to.be.undefined;
    expect(cells[0].find('.con-res-aux__value').text()).to.eq('3');
    expect(w.find('.con-res__row--steel .con-res__value').text(), 'the storage steel reads in the standard row').to.eq('2');
  });
});

/**
 * THE RATING CELL'S MARKS (R07 Pristar beside RX42's veto — `console/railMarks.ts`): the corporation's STATE is a
 * token in the icon wrap's own corner, read off the prop the shell derives from the server's flag; both marks may
 * stand at once, each in its own place, the hint naming both.
 */
describe('ConsoleResourcePanel — the rating cell\'s marks', () => {
  function mountMarks(props: Record<string, unknown>) {
    return mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {player: fakePlayer(), gameTags: BASE_GAME_TAGS as Array<Tag>, ...props},
    });
  }

  it('no corporation, no veto: a clean cell — no mark, no hint, no tooltip', () => {
    const cell = mountMarks({}).find('.con-score__cell--tr');
    expect(cell.find('.con-score__pristar').exists()).is.false;
    expect(cell.attributes('data-tr-pristar')).is.undefined;
    expect(cell.attributes('data-hint')).is.undefined;
    expect(cell.classes()).to.not.include('premium-tooltip');
  });

  it('«waiting»: the token stands in the wrap with its hint, and is the hook\'s birth point', () => {
    const cell = mountMarks({trPristar: 'waiting'}).find('.con-score__cell--tr');
    const mark = cell.find('.con-score__iconwrap .con-score__pristar');
    expect(mark.exists()).is.true;
    expect(mark.classes()).to.include('con-score__pristar--waiting');
    expect(mark.attributes('data-income-hook')).eq(CardName.PRISTAR);
    expect(cell.attributes('data-tr-pristar')).eq('waiting');
    expect(cell.classes()).to.include('premium-tooltip');
    expect(cell.attributes('data-hint')).to.contain('Pristar').and.contain('6 M€');
    expect(cell.attributes('data-hint')).to.not.contain('${');
  });

  it('«spent»: the SAME token in its struck state, the hint says the effect will not trigger', async () => {
    const w = mountMarks({trPristar: 'waiting'});
    const before = w.find('.con-score__pristar').element;
    await w.setProps({trPristar: 'spent'});
    const mark = w.find('.con-score__pristar');
    expect(mark.element, 'one node changes its state — a crossfade, never a re-mount').eq(before);
    expect(mark.classes()).to.include('con-score__pristar--spent');
    expect(w.find('.con-score__cell--tr').attributes('data-hint')).to.contain('will not trigger');
  });

  it('under the veto too: two marks in their own places, the hint names both (the veto first)', () => {
    const cell = mountMarks({trPristar: 'waiting', trVeto: {law: 'UNMI Veto', tr: 30}}).find('.con-score__cell--tr');
    expect(cell.find('.con-score__veto').exists()).is.true;
    expect(cell.find('.con-score__pristar').exists()).is.true;
    const hint = cell.attributes('data-hint') ?? '';
    expect(hint.split(' · ')).to.have.length(2);
    expect(hint.indexOf('UNMI Veto')).to.be.lessThan(hint.indexOf('Pristar'));
  });
});

/**
 * WHAT THE SHELL REACHES (the panel is `<script setup>` — docs/claude/vapor/RECIPES.md R11 · R12 · R3): the shell
 * stands ONE ref on the rail (`conRailEl`) and reads nothing of the script through it — only the element, for the
 * central stage's geometry (`useWorkspaceBandGeometry`: `host.rootEl`). So the panel exposes its ROOT and nothing else
 * (a Vapor child's ref answers no `$el` — components/rootEl.ts): `rootEl` is the rail's host; the one thing it hands UP
 * is the satellite's press.
 */
describe('ConsoleResourcePanel — what the shell reaches', () => {
  afterEach(() => {
    infoModeState.open = false;
    infoModeState.closing = false;
    infoModeState.route = 'summary';
    infoModeState.summaryFocus = 'vp';
    resetExtrasExplorer();
  });

  const holder = (name: CardName, resources: number) => ({name, resources, calculatedCost: 0});

  it('exposes its root and nothing else — `rootEl`: the rail\'s host, what the stage geometry measures', () => {
    const Host = defineComponent({
      render() {
        return h('div', [h(ConsoleResourcePanel, {ref: 'conRailEl', player: fakePlayer(), gameTags: BASE_GAME_TAGS as Array<Tag>})]);
      },
    });
    const host = mount(Host, {global: globalConfig.global});
    const rail = host.vm.$refs.conRailEl as {rootEl?: unknown};
    expect(Object.keys(rail), 'no member of the script is the shell\'s to read — only the root, by its one name').to.deep.eq(['rootEl']);
    expect(rail.rootEl, 'the host element itself').to.eq(host.find('.con-res-host').element);
    expect(rail.rootEl).to.be.instanceOf(HTMLElement);
  });

  it('a satellite cell\'s press is handed UP (`aux-press` with the type key and its index) — only while the info workspace is open', async () => {
    const w = mount(ConsoleResourcePanel, {
      global: globalConfig.global,
      props: {
        player: fakePlayer({}, {tableau: [holder(CardName.BIRDS, 3), holder(CardName.DIRIGIBLES, 2)]}),
        gameTags: BASE_GAME_TAGS as Array<Tag>,
        boardVisible: true,
      },
    });
    // On the board the column is a readout: a press routes nowhere.
    await w.find('[data-exr-type="floater"]').trigger('click');
    expect(w.emitted('aux-press'), 'the board view hands nothing up').to.eq(undefined);

    infoModeState.open = true;
    await w.find('[data-exr-type="floater"]').trigger('click');
    expect(w.emitted('aux-press')).to.deep.eq([[{key: 'floater', index: 1}]]);
  });
});
