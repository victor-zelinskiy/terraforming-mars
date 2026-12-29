import {expect} from 'chai';
import {DOMWrapper, mount} from '@vue/test-utils';
import {defineComponent, h} from 'vue';
import ConsoleStartPlayedDock from '@/client/components/console/ConsoleStartPlayedDock.vue';
import {startShelfFaceSelector} from '../../../e2e/startShelfFace';
import {armPlayedHero, abortPlayedHero, playedHeroState} from '@/client/console/played/consolePlayedHero';
import {CardName} from '@/common/cards/CardName';
import {Color} from '@/common/Color';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {installMotionClock, MotionClock} from '../../testing/motionClock';

/** The clocks a row waits on — the kernel's and GSAP's, driven by the row (`motionClock`), never the wall's. */
let motion: MotionClock;

function view(tableau: Array<CardName>): PlayerViewModel {
  const me = {color: 'red' as Color, name: 'Вы', tableau: tableau.map((n) => ({name: n}))};
  return {
    thisPlayer: me,
    players: [me],
    game: {automa: undefined},
  } as unknown as PlayerViewModel;
}

function settle(ms: number): Promise<void> {
  return motion.advance(ms);
}

function make(v: PlayerViewModel) {
  return mount(ConsoleStartPlayedDock, {
    props: {playerView: v},
    global: {
      mocks: {$t: (s: string) => s},
      stubs: {ConsolePlayedCardLite: true},
    },
  });
}

describe('ConsoleStartPlayedDock (the compact «РАЗЫГРАНО · owner» destination)', () => {
  beforeEach(() => {
    motion = installMotionClock();
  });
  afterEach(async () => {
    abortPlayedHero();
    await settle(5);
  });

  afterEach(() => {
    motion.uninstall();
  });

  it('is the COMPACT destination shelf — owner line + both start families standing, never the tableau overview', () => {
    const wrapper = make(view([]));
    // Never the full «Разыграно» overview (its layout answers a different question).
    expect(wrapper.find('.con-played').exists()).to.be.false;
    // The owner line: «РАЗЫГРАНО · <owner>».
    expect(wrapper.find('.con-splayed__title').text()).to.eq('Played');
    expect(wrapper.find('.con-splayed__owner-name').text()).to.eq('Вы');
    // Both start families stand from the first frame; an empty one shows the
    // PREPARED CARD PLACE — card-shaped, real geometry, quiet inner ring.
    const corp = wrapper.find('[data-splayed-fam="corporation"]');
    const pre = wrapper.find('[data-splayed-fam="prelude"]');
    expect(corp.exists()).to.be.true;
    expect(pre.exists()).to.be.true;
    expect(corp.find('.con-splayed__top--empty .con-splayed__place-ring').exists()).to.be.true;
    expect(pre.find('.con-splayed__top--empty .con-splayed__place-ring').exists()).to.be.true;
    // Idle: nothing is inbound — no armed front anchor.
    expect(wrapper.find('[data-start-front]').exists()).to.be.false;
    // The root keeps the legacy physical address of the transfer chains.
    expect(wrapper.classes()).to.contain('con-start__played');
    wrapper.unmount();
  });

  it('a game that deals no preludes prepares no place for them — until one is on the table anyway', () => {
    const noPreludes = (tableau: Array<CardName>) => {
      const v = view(tableau);
      (v as unknown as {game: unknown}).game = {automa: undefined, gameOptions: {expansions: {prelude: false}}};
      return v;
    };
    const empty = make(noPreludes([]));
    expect(empty.find('[data-splayed-fam="corporation"]').exists()).to.be.true;
    expect(empty.find('[data-splayed-fam="prelude"]').exists(), 'an empty «ПРОЛОГИ» promised a card that never comes').to.be.false;
    empty.unmount();
    const held = make(noPreludes([CardName.DONATION]));
    expect(held.find('[data-splayed-fam="prelude"]').exists(), 'a prelude a card brought').to.be.true;
    held.unmount();
  });

  it('RECEIVING an empty family (the corporation play): the top slot becomes the armed front anchor, fills at the reveal, the count ticks 0 → 1', async () => {
    armPlayedHero(CardName.THARSIS_REPUBLIC, false, {manualTableOpen: false, host: 'workspace'});
    playedHeroState.phase = 'preparing';
    const wrapper = make(view([]));
    await wrapper.vm.$nextTick();
    const fam = wrapper.find('[data-splayed-fam="corporation"]');
    expect(fam.classes()).to.contain('con-splayed__fam--receiving');
    // Pre-dock: the top slot IS the front anchor — armed, card-shaped, EMPTY.
    const top = fam.find('.con-splayed__top');
    expect(top.attributes('data-start-front')).to.not.be.undefined;
    expect(top.classes()).to.contain('con-splayed__top--armed');
    expect(top.attributes('data-played-key')).to.be.undefined;
    expect(top.find('.con-splayed__face').exists()).to.be.false;
    expect(top.find('.con-splayed__place-ring').exists()).to.be.true;
    expect(fam.find('.con-splayed__cap-count').exists()).to.be.false;
    // THE DOCK: the landed card occupies the slot and STAYS; the count ticks.
    playedHeroState.revealed = true;
    await wrapper.vm.$nextTick();
    expect(top.attributes('data-start-front')).to.be.undefined;
    expect(top.attributes('data-played-key')).to.eq(CardName.THARSIS_REPUBLIC);
    expect(top.find('.con-splayed__face').exists()).to.be.true;
    // Occupied slots are never `--armed` — see the stacking note on the
    // prelude case below (that class is what parks the slot behind the pile).
    expect(top.classes()).to.not.contain('con-splayed__top--armed');
    expect(fam.find('.con-splayed__cap-count').text()).to.eq('1');
    wrapper.unmount();
  });

  it('RECEIVING onto a standing stack (a prelude): geometric Top Card Handoff — the previous top waits open on its future strip, crops at the reveal; the other family recedes aside', async () => {
    armPlayedHero(CardName.BIOLAB, false, {manualTableOpen: false, host: 'workspace'});
    playedHeroState.phase = 'preparing';
    const wrapper = make(view([CardName.THARSIS_REPUBLIC, CardName.ECOLOGY_EXPERTS]));
    await wrapper.vm.$nextTick();
    const fam = wrapper.find('[data-splayed-fam="prelude"]');
    expect(fam.classes()).to.contain('con-splayed__fam--receiving');
    // The lying top waits on its FUTURE strip slot, face still open (peek=false).
    const prev = fam.find('.con-splayed__strip--prev');
    expect(prev.attributes('data-played-key')).to.eq(CardName.ECOLOGY_EXPERTS);
    expect(prev.findComponent({name: 'ConsolePlayedCardLite'}).props('peek')).to.be.false;
    // The corporation family is context now — receded, never unmounted.
    expect(wrapper.find('[data-splayed-fam="corporation"]').classes()).to.contain('con-splayed__fam--aside');
    // The reveal: the new card covers the previous top back to a strip.
    playedHeroState.revealed = true;
    await wrapper.vm.$nextTick();
    expect(prev.findComponent({name: 'ConsolePlayedCardLite'}).props('peek')).to.be.true;
    expect(fam.find('.con-splayed__top').attributes('data-played-key')).to.eq(CardName.BIOLAB);
    expect(fam.find('.con-splayed__cap-count').text()).to.eq('2');
    /*
     * …and the landed card is now the TOP OF THE PILE. `--armed` is the only
     * state that puts the slot BEHIND the previous top (it is the empty
     * prepared place then); dropping it at the reveal is what raises the
     * landed card over that card's still-open, still-overflowing face.
     * Keep this in step with console.less (`__top` z5 vs `__strip--prev` z4)
     * — inverted, the card visibly lands on top and then sinks under the
     * older card's art.
     */
    expect(fam.find('.con-splayed__top').classes()).to.not.contain('con-splayed__top--armed');
    wrapper.unmount();
  });

  it('A HOLDER WEARS ITS LIVE COUNT on every place of the stack: under another card, open while the next one flies, on top (the gallery, 4K: «0» on a card holding units)', async () => {
    const holding = view([CardName.ARCTIC_ALGAE, CardName.CARGO_MECHS, CardName.ELECTRO_CATAPULT]);
    (holding.thisPlayer.tableau.find((card) => card.name === CardName.CARGO_MECHS) as {resources?: number}).resources = 1;
    const faceOf = (w: ReturnType<typeof make>, name: CardName) => w.findAllComponents({name: 'ConsolePlayedCardLite'})
      .find((face) => face.props('name') === name)?.props('card') as {resources?: number} | undefined;
    const covered = make(holding);
    expect(faceOf(covered, CardName.CARGO_MECHS)?.resources, 'under the top card').to.eq(1);
    expect(faceOf(covered, CardName.ELECTRO_CATAPULT), 'a card that stores nothing keeps the name-only face').to.eq(undefined);
    covered.unmount();

    armPlayedHero(CardName.ELECTRO_CATAPULT, false, {manualTableOpen: false, host: 'workspace'});
    playedHeroState.phase = 'preparing';
    const waiting = view([CardName.CARGO_MECHS]);
    (waiting.thisPlayer.tableau[0] as {resources?: number}).resources = 1;
    const wrapper = make(waiting);
    await wrapper.vm.$nextTick();
    const prev = wrapper.find('.con-splayed__strip--prev').findComponent({name: 'ConsolePlayedCardLite'});
    expect(prev.props('peek'), 'it lies open').to.be.false;
    expect((prev.props('card') as {resources?: number} | undefined)?.resources, 'and says what it holds').to.eq(1);
    wrapper.unmount();
  });

  it('THE ART CANNOT BLINK: the face node of the landed card is REUSED across the receiving → idle transition (same element, no remount)', async () => {
    armPlayedHero(CardName.THARSIS_REPUBLIC, false, {manualTableOpen: false, host: 'workspace'});
    playedHeroState.phase = 'preparing';
    playedHeroState.revealed = true;
    const wrapper = make(view([CardName.THARSIS_REPUBLIC]));
    await wrapper.vm.$nextTick();
    const faceBefore = wrapper.find('[data-splayed-fam="corporation"] .con-splayed__top .con-splayed__face').element;
    // The transaction closes (hero returns to idle) — the SAME top slot now
    // presents the same card as the family's lying top.
    abortPlayedHero();
    await wrapper.vm.$nextTick();
    const faceAfter = wrapper.find('[data-splayed-fam="corporation"] .con-splayed__top .con-splayed__face').element;
    expect(faceAfter).to.eq(faceBefore);
    wrapper.unmount();
  });

  it('the docked card is addressable as `.con-start__played [data-played-key]` — the reward-source / transfer-target chain resolves on the dock', async () => {
    armPlayedHero(CardName.THARSIS_REPUBLIC, false, {manualTableOpen: false, host: 'workspace'});
    playedHeroState.phase = 'preparing';
    playedHeroState.revealed = true;
    const wrapper = make(view([]));
    await wrapper.vm.$nextTick();
    const hit = wrapper.element.matches('.con-start__played') &&
      wrapper.element.querySelector(`[data-played-key="${CardName.THARSIS_REPUBLIC}"]`) !== null;
    expect(hit).to.be.true;
    wrapper.unmount();
  });

  it('AFTER the transaction: the landed card stays physically as the open top of its stack — the shelf is compact again', async () => {
    // No live hero (the transaction closed); the tableau now carries the corp.
    const wrapper = make(view([CardName.THARSIS_REPUBLIC]));
    const fam = wrapper.find('[data-splayed-fam="corporation"]');
    expect(fam.classes()).to.not.contain('con-splayed__fam--receiving');
    expect(fam.find('[data-start-front]').exists()).to.be.false;
    const top = fam.find('.con-splayed__top');
    expect(top.attributes('data-played-key')).to.eq(CardName.THARSIS_REPUBLIC);
    // Open face (peek=false): the corporation stays readable in the tableau.
    expect(top.findComponent({name: 'ConsolePlayedCardLite'}).props('peek')).to.be.false;
    expect(fam.find('.con-splayed__cap-count').text()).to.eq('1');
    wrapper.unmount();
  });
  it('A STACK OF THREE RECEIVES A FOURTH: the strip count is the landed state\'s from the first frame — the finish changes nothing but the prev flag (no one-frame shrink, no remount)', async () => {
    const lying = [CardName.ECOLOGY_EXPERTS, CardName.BIOLAB, CardName.DOME_FARMING];
    armPlayedHero(CardName.LOAN, false, {manualTableOpen: false, host: 'workspace'});
    playedHeroState.phase = 'preparing';
    const wrapper = make(view([CardName.THARSIS_REPUBLIC, ...lying]));
    await wrapper.vm.$nextTick();
    const fam = wrapper.find('[data-splayed-fam="prelude"]');
    // Receiving: the cap's worth of strips INCLUDING the previous top on its future strip — never one more.
    const stripsBefore = fam.findAll('.con-splayed__strip');
    expect(stripsBefore.map((s) => s.attributes('data-played-key'))).to.deep.eq([CardName.BIOLAB, CardName.DOME_FARMING]);
    expect(stripsBefore[1].classes()).to.contain('con-splayed__strip--prev');
    const prevEl = stripsBefore[1].element;
    playedHeroState.revealed = true;
    await wrapper.vm.$nextTick();
    // The server's answer (the landed card in the tableau), then the transaction closes: the same two strips, the
    // same nodes, the prev flag gone — the stack never moved.
    await wrapper.setProps({playerView: view([CardName.THARSIS_REPUBLIC, ...lying, CardName.LOAN])});
    abortPlayedHero();
    await wrapper.vm.$nextTick();
    const stripsAfter = fam.findAll('.con-splayed__strip');
    expect(stripsAfter.map((s) => s.attributes('data-played-key'))).to.deep.eq([CardName.BIOLAB, CardName.DOME_FARMING]);
    expect(stripsAfter[1].element, 'the previous top keeps its node across the handoff').to.eq(prevEl);
    expect(stripsAfter[1].classes()).to.not.contain('con-splayed__strip--prev');
    expect(stripsAfter[1].findComponent({name: 'ConsolePlayedCardLite'}).props('peek')).to.be.true;
    expect(fam.find('.con-splayed__top').attributes('data-played-key')).to.eq(CardName.LOAN);
    wrapper.unmount();
  });

  it('THE TOP OUT ON LOAN (awayCard): the card beneath is promoted into the slot and leaves a SPACER on its strip — the stack keeps its height away and back, the slot keeps the away card\'s key', async () => {
    const wrapper = make(view([CardName.THARSIS_REPUBLIC, CardName.ECOLOGY_EXPERTS, CardName.BIOLAB]));
    const fam = wrapper.find('[data-splayed-fam="prelude"]');
    const heightOf = () => fam.findAll('.con-splayed__strip').length;
    expect(heightOf(), 'one strip under the top').to.eq(1);
    await wrapper.setProps({awayCard: CardName.BIOLAB});
    // Away: the slot shows Ecology Experts (promoted, open) under Biolab's KEY; its own strip stands EMPTY.
    const top = fam.find('.con-splayed__top');
    expect(top.attributes('data-played-key')).to.eq(CardName.BIOLAB);
    expect(top.find('[data-splayed-topface]').findComponent({name: 'ConsolePlayedCardLite'}).props('name')).to.eq(CardName.ECOLOGY_EXPERTS);
    const strips = fam.findAll('.con-splayed__strip');
    expect(strips).has.lengthOf(1);
    expect(strips[0].classes()).to.contain('con-splayed__strip--spacer');
    expect(strips[0].attributes('data-zoom-slot'), 'a spacer is not a card').to.be.undefined;
    expect(strips[0].find('.con-splayed__face').exists()).to.be.false;
    const spacerEl = strips[0].element;
    // Back: the same strip node paints Ecology Experts again, Biolab lies open in the slot — nothing moved.
    await wrapper.setProps({awayCard: undefined});
    const back = fam.findAll('.con-splayed__strip');
    expect(back).has.lengthOf(1);
    expect(back[0].element).to.eq(spacerEl);
    expect(back[0].attributes('data-played-key')).to.eq(CardName.ECOLOGY_EXPERTS);
    expect(fam.find('.con-splayed__top').attributes('data-played-key')).to.eq(CardName.BIOLAB);
    wrapper.unmount();
  });

  it('THE TOP OUT ON LOAN of a deeper pile: the cards beneath close up under the promoted one — no hole in the middle, the same height', async () => {
    const strips = (fam: ReturnType<ReturnType<typeof make>['find']>) =>
      fam.findAll('.con-splayed__strip').map((s) => s.attributes('data-played-key') ?? '—');
    const three = [CardName.ECOLINE, CardName.THORGATE, CardName.VALLEY_TRUST];
    const wrapper = make(view(three));
    const fam = wrapper.find('[data-splayed-fam="corporation"]');
    expect(strips(fam)).to.deep.eq([CardName.ECOLINE, CardName.THORGATE]);
    await wrapper.setProps({awayCard: CardName.VALLEY_TRUST});
    expect(strips(fam), 'the free room stands at the head').to.deep.eq(['—', CardName.ECOLINE]);
    expect(fam.find('.con-splayed__top').attributes('data-played-face')).to.eq(CardName.THORGATE);
    await wrapper.setProps({awayCard: undefined});
    expect(strips(fam)).to.deep.eq([CardName.ECOLINE, CardName.THORGATE]);
    // A FOURTH: the oldest one, hidden by the cap, shows its strip — the pile is whole.
    await wrapper.setProps({playerView: view([CardName.HELION, ...three]), awayCard: CardName.VALLEY_TRUST});
    expect(strips(fam)).to.deep.eq([CardName.HELION, CardName.ECOLINE]);
    wrapper.unmount();
  });

  it('A LINEAGE OF FOUR, the first action of its oldest: its strip stands while the action is owed, while the card is away, and for its way home', async () => {
    const strips = (): Array<string> => wrapper.findAll('[data-splayed-fam="corporation"] .con-splayed__strip').map((s) => s.attributes('data-played-key') ?? '—');
    const four = [CardName.THARSIS_REPUBLIC, CardName.ECOLINE, CardName.THORGATE, CardName.VALLEY_TRUST];
    const wrapper = make(view(four));
    expect(strips(), 'nothing is owed: the newest two').to.deep.eq([CardName.ECOLINE, CardName.THORGATE]);
    await wrapper.setProps({playerView: {...view(four), pendingInitialActions: [CardName.THARSIS_REPUBLIC]}});
    expect(strips()).to.deep.eq([CardName.THARSIS_REPUBLIC, CardName.THORGATE]);
    // The seat calls it, the action is answered, the card is still out — and then comes home onto its own strip.
    await wrapper.setProps({called: CardName.THARSIS_REPUBLIC, awayCard: CardName.THARSIS_REPUBLIC, playerView: view(four)});
    expect(strips()).to.deep.eq([CardName.THARSIS_REPUBLIC, CardName.THORGATE]);
    await wrapper.setProps({awayCard: undefined});
    expect(strips()).to.deep.eq([CardName.THARSIS_REPUBLIC, CardName.THORGATE]);
    wrapper.unmount();
  });

  /**
   * THE FACE A WITNESS READS IS THE FACE THE SHELF PAINTS (FREEZE ZERO stage 8 — `console-campaign-merge-seat`, both of
   * its roads red on the box with ONE «twin» each). While the merged card presides in the start's source seat it is on
   * LOAN (`awayCard`): its slot keeps the card's KEY — the settle's flight home needs a destination — and paints the
   * card beneath it, promoted (`data-played-face` names that face). The witness asked for the face under the slot keyed
   * by the merged card and read Ecoline as a second Pharmacy Union in the frames of the shelf's RETURN before the settle
   * (`runStartEffectReturn`: the shelf comes back first, and only then does the seat let its card go home). The one
   * selector of «the card's face on the shelf» is the face the shelf PAINTS — the top slot by `data-played-face`, a
   * depth strip by its own key — and it still finds the card wherever the shelf really paints it.
   */
  it('THE FACE A WITNESS READS IS THE FACE THE SHELF PAINTS — the slot an away card keeps by its key paints the card beneath, never a second copy of it', async () => {
    const shownBy = (root: Element, card: CardName): Array<string> => Array.from(root.querySelectorAll<HTMLElement>(startShelfFaceSelector(card)))
      .map((el) => String(new DOMWrapper(el).findComponent({name: 'ConsolePlayedCardLite'}).props('name')));
    // Pharmacy Union merged on top of Ecoline: its face lies open on the corporation stack — the selector finds it.
    const merged = make(view([CardName.ECOLINE, CardName.PHARMACY_UNION]));
    expect(shownBy(merged.element, CardName.PHARMACY_UNION), 'the face of the card on top of its stack').to.deep.eq([CardName.PHARMACY_UNION]);
    // On loan to the seat: the slot keeps Pharmacy Union's key and paints Ecoline, promoted out of its strip.
    await merged.setProps({awayCard: CardName.PHARMACY_UNION});
    const top = merged.find('[data-splayed-fam="corporation"] .con-splayed__top');
    expect(top.attributes('data-played-key'), 'the slot keeps the away card\'s key').to.eq(CardName.PHARMACY_UNION);
    expect(top.attributes('data-played-face'), 'and paints the card beneath it').to.eq(CardName.ECOLINE);
    expect(shownBy(merged.element, CardName.PHARMACY_UNION), 'no face of Pharmacy Union stands on the shelf while it presides in the seat')
      .to.deep.eq([]);
    // Back from the loan: its face is the top's again.
    await merged.setProps({awayCard: undefined});
    expect(shownBy(merged.element, CardName.PHARMACY_UNION), 'home again').to.deep.eq([CardName.PHARMACY_UNION]);
    merged.unmount();
    // A card lying UNDER another is a depth strip with its own face — found there too.
    const under = make(view([CardName.PHARMACY_UNION, CardName.ECOLINE]));
    expect(shownBy(under.element, CardName.PHARMACY_UNION), 'the strip of a card under the top').to.deep.eq([CardName.PHARMACY_UNION]);
    under.unmount();
  });

  /**
   * THE ARTS STAY. The full tableau crops a covered card to its title band
   * (`peek`) — with dozens of piled cards their arts are pure cost. The START
   * shelf holds a handful (one corporation, a couple of preludes), so the
   * crop buys nothing and costs the card's own picture: a covered card reads
   * as a blank sliver, and every peek ↔ full swap re-mounts the art subtree
   * so the picture flashes in late. The opt-out is a FLAG, and it is set
   * HERE ONLY — the tableau and the piles keep the crop.
   */
  it('every face on the start shelf keeps its art (keepArt) — the peek crop is opted OUT of here', () => {
    // Two cards of the SAME family (both preludes) — that is what produces a
    // covered strip; SF Memorial, despite the name, is an AUTOMATED card and
    // would open its own family instead.
    const wrapper = make(view([CardName.THARSIS_REPUBLIC, CardName.BIOLAB, CardName.ACQUIRED_SPACE_AGENCY]));
    const faces = wrapper.findAllComponents({name: 'ConsolePlayedCardLite'});
    expect(faces.length, 'the shelf rendered faces').to.be.greaterThan(0);
    for (const face of faces) {
      expect(face.props('keepArt'), `${String(face.props('name'))} must keep its art`).to.be.true;
    }
    // …and a COVERED one is still a peek by geometry — the flag changes what
    // is mounted inside the band, never the band itself.
    const covered = faces.filter((f) => f.props('peek') === true);
    expect(covered.length, 'a covered card is still cropped to its strip').to.be.greaterThan(0);
    wrapper.unmount();
  });

  /**
   * WHAT THE SCENE REACHES THROUGH ITS REF. `ConsoleStartScene.playedDockRoot` reads the shelf's root element off the
   * dock's ref (`playedDockEl.rootEl`) — the descent's recede / return animate that node. A Vapor child's ref answers
   * no `$el`, so the dock exposes its root by the ONE name `rootEl` (components/rootEl.ts) and nothing else of its
   * script — the ONE root the template starts with (a top-level comment before it would make that a fragment's
   * anchor instead of the shelf).
   */
  it('a PARENT\'s ref answers `rootEl` — the shelf\'s root element — and carries nothing else of the script', () => {
    const Host = defineComponent({
      render: () => h('div', [h(ConsoleStartPlayedDock, {ref: 'playedDockEl', playerView: view([CardName.THARSIS_REPUBLIC])})]),
    });
    const wrapper = mount(Host, {global: {stubs: {ConsolePlayedCardLite: true}}});
    const dock = (wrapper.vm.$refs.playedDockEl ?? undefined) as {rootEl?: HTMLElement | null} | undefined;
    expect(dock, 'the host holds a ref to the dock').to.not.be.undefined;
    expect(Object.keys(dock ?? {}), 'exposes its root and nothing else').to.deep.eq(['rootEl']);
    const shelf = wrapper.find('.con-start__played').element;
    expect(dock?.rootEl).to.eq(shelf);
    expect(dock?.rootEl?.tagName).to.eq('ASIDE');
    // (Its first node and its only ELEMENT: an anchor a runtime leaves after a root is its own business.)
    expect((wrapper.element as Element).firstChild, 'the shelf is the dock\'s first node').to.eq(shelf);
    expect((wrapper.element as Element).children).to.have.length(1);
    wrapper.unmount();
  });
});
