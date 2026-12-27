import {expect} from 'chai';
import {watch} from 'vue';
import {buyoutCashing, buyoutCertificates, BuyoutCertificate, buyTendersOut, holdBuyoutRows, resetStartBuyout, startBuyoutStands} from '@/client/console/startBuyout';
import {clearPanelRewardHold, heldStock, registerResourceTransferStage} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {collapseWorkspaceStack, enterWorkspace, resetWorkspaceStack} from '@/client/console/consoleWorkspaceStack';
import {storyBookSnapshot} from '@/client/console/story/storyBook';
import {TENDER_COMPENSATION_MC, TENDER_IDS} from '@/common/campaign/tenders';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {installMotionClock, MotionClock} from '../testing/motionClock';

/*
 * THE COMMITTEE BUYS SEVERAL TENDERS BACK (the visual tour of 2026-12-27, a finale with three of them): one press, one answer that cashes
 * them all, and a coin a certificate. The plate left with the answer and the second coin had nowhere to be born; the rail had the whole sum
 * by the first. (`replayCampaignShapes.bottle` walks the screen itself.)
 */
describe('the buyout of a campaign\'s unexecuted tenders', () => {
  let motion: MotionClock;
  const three: ReadonlyArray<BuyoutCertificate> = [0, 1, 2].map((i) => ({instance: `t${i}`, id: TENDER_IDS[i]}));
  const view = (status: 'held' | 'cashed'): PlayerViewModel =>
    ({campaignTenders: three.map((t) => ({...t, status}))}) as unknown as PlayerViewModel;
  const held = (): number => heldStock('megacredits');

  const placed: Array<HTMLElement> = [];
  let unstand: () => void;
  const place = (cls: string, x: number, y: number, inner = ''): HTMLElement => {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = inner;
    for (const part of [el, ...el.querySelectorAll('*')]) {
      part.getBoundingClientRect = () => ({left: x, top: y, width: 60, height: 24, right: x + 60, bottom: y + 24, x, y}) as DOMRect;
    }
    document.body.append(el);
    placed.push(el);
    return el;
  };
  const story = () => storyBookSnapshot().tally['token:start-compensation'];
  const untold = (): number => Object.values(story()?.untold ?? {}).reduce((sum, n) => sum + n, 0);

  beforeEach(() => {
    motion = installMotionClock();
    // The rail's row, the three certificates on their plate, and the layer the coins fly in.
    place('con-res__row--megacredits', 40, 100, '<span class="con-res__digits"></span>');
    three.forEach((t, i) => place('con-tchip', 300 + i * 80, 300).setAttribute('data-buyout-card', t.instance));
    const pieces = new Map<number, {chip: HTMLElement, beat: HTMLElement}>();
    unstand = registerResourceTransferStage({piece: (id) => {
      const piece = pieces.get(id) ?? {chip: place('con-transfer__chip', 0, 0), beat: place('con-transfer__beat', 0, 0)};
      pieces.set(id, piece);
      return piece;
    }});
    resetStartBuyout();
    clearPanelRewardHold();
  });
  afterEach(() => {
    resetStartBuyout();
    clearPanelRewardHold();
    unstand();
    placed.splice(0).forEach((el) => el.remove());
    motion.uninstall();
  });

  it('the certificates pay in turn: the plate stands until the last, and the rail lets the sum go coin by coin', async () => {
    const seen: Array<number> = [];
    const before = untold();
    const stop = watch(held, (now) => seen.push(now), {flush: 'sync'});
    const paid = buyTendersOut(three);
    expect({stands: startBuyoutStands(), plate: buyoutCertificates(), stamped: three.map((t) => buyoutCashing(t.instance))})
      .to.deep.equal({stands: true, plate: three, stamped: [true, false, false]});
    holdBuyoutRows(view('held'), view('cashed'));
    expect(held(), 'the answer cashed all three, and none has landed').to.equal(3 * TENDER_COMPENSATION_MC);
    expect(startBuyoutStands(), 'the answer does not take the plate away').to.equal(true);
    await motion.drive(paid, 'the three coins');
    stop();
    expect(seen, 'held whole, then three less with every coin').to.deep.equal([9, 6, 3, 0].map((n) => n * TENDER_COMPENSATION_MC / 3));
    expect({stands: startBuyoutStands(), plate: buyoutCertificates()}).to.deep.equal({stands: false, plate: undefined});
    expect(untold() - before, 'every certificate had its coin').to.equal(0);
  });

  it('a scene that drops every hold of the rail leaves this one: its coins are still to land', async () => {
    const paid = buyTendersOut(three);
    holdBuyoutRows(view('held'), view('cashed'));
    clearPanelRewardHold();
    expect(held()).to.equal(3 * TENDER_COMPENSATION_MC);
    // (Every row waits its own coins out: one still in the air was counted in the next row's cuts.)
    await motion.drive(paid, 'the three coins');
  });

  it('the player sets the start aside while the certificates pay: the rest is their cut, and the rail lets the whole sum go at once', async () => {
    resetWorkspaceStack();
    enterWorkspace('start');
    const before = {untold: untold(), cut: story()?.cut ?? 0};
    const paid = buyTendersOut(three);
    holdBuyoutRows(view('held'), view('cashed'));
    collapseWorkspaceStack();
    await motion.drive(paid, 'the coins that are left');
    expect({held: held(), stands: startBuyoutStands(), untold: untold() - before.untold}).to.deep.equal({held: 0, stands: false, untold: 0});
    expect((story()?.cut ?? 0) - before.cut, 'the second and the third').to.equal(2);
    resetWorkspaceStack();
  });

  it('CONTROLS: a press the server refused holds nothing; an answer with no buyout behind it holds nothing; the game screen left — nothing stays held', async () => {
    holdBuyoutRows(view('held'), view('cashed'));
    expect(held(), 'no press').to.equal(0);
    const paid = buyTendersOut(three);
    holdBuyoutRows(view('held'), view('held'));
    expect(held(), 'refused').to.equal(0);
    holdBuyoutRows(view('held'), view('cashed'));
    resetStartBuyout();
    expect({held: held(), stands: startBuyoutStands()}).to.deep.equal({held: 0, stands: false});
    await motion.drive(paid, 'the coin that was in the air');
  });
});
