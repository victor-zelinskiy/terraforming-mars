import {expect} from 'chai';
import {CardName} from '@/common/cards/CardName';
import {createManualClock, ManualFlowClock, setFlowClock} from '@/client/console/kernel/flowClock';
import {PLACE_SEEN_CEILING_MS, PLACE_SEEN_LOOK_MS, PLACE_SEEN_STILL_MS, placesSeen} from '@/client/console/resourceTransfer/placeSeen';
import {ResourceTransferSpec} from '@/client/console/resourceTransfer/resourceTransferModel';
import {motionCeilingMs} from '@/client/components/motion/motionTokens';

/*
 * A TOKEN SETS OUT ONCE ITS PLACE IS SEEN (E2E 2026-12-25: Titan's settlement bonus on every attempt, Miranda's building bonus
 * on one of two). The receiving card steps forward out of the shade by a CSS pose of 280 ms; the wave was sent by a clock of
 * 340 beside it, and a slow frame put the token before a card still at 46 % of its ink — no place by the law of visible ends.
 */
const FLOATER: ResourceTransferSpec = {channel: 'card-resource', resource: 'floater', amount: 1, targetCard: CardName.AERIAL_MAPPERS};

describe('a token sets out once its place is seen', () => {
  let clock: ManualFlowClock;
  let restore: () => void;
  let host: HTMLElement;
  let looks: number;
  beforeEach(() => {
    clock = createManualClock();
    const previous = setFlowClock(clock);
    restore = () => setFlowClock(previous);
    host = document.createElement('div');
    host.className = 'con-colfocus';
    document.body.appendChild(host);
    looks = 0;
  });
  afterEach(() => {
    host.remove();
    restore();
  });
  /** The run's sleep: the clock moves by it, `on` sees the time. */
  const run = (on: (ms: number) => void = () => {}, stands = () => true) => ({
    sleep: async (ms: number) => {
      looks++;
      clock.advance(ms);
      on(clock.now());
      return stands();
    },
  });
  const card = (opacity: string, moving = false): HTMLElement => {
    const cell = document.createElement('div');
    cell.style.opacity = opacity;
    const face = document.createElement('div');
    face.dataset.playedKey = CardName.AERIAL_MAPPERS;
    face.getBoundingClientRect = () => ({left: 100, top: 100, width: 200, height: 280, right: 300, bottom: 380, x: 100, y: 100}) as DOMRect;
    cell.appendChild(face);
    host.appendChild(cell);
    (cell as unknown as {getAnimations: () => Array<unknown>}).getAnimations = () => moving ?
      [{playState: 'running', effect: {getComputedTiming: () => ({endTime: 280})}}] : [];
    return cell;
  };

  it('a card in the shade is waited for, however long its pose takes to begin on a slow frame — and not a look longer', async () => {
    const cell = card('0.46', true);
    const begun = clock.now();
    await placesSeen([FLOATER], run((now) => {
      if (now - begun >= 1_200) {
        cell.style.opacity = '1';
      }
    }));
    expect(clock.now() - begun).to.be.within(1_200, 1_200 + PLACE_SEEN_LOOK_MS);
  });

  it('a card that is seen, a token of the rail, a card that is nowhere on the page: no wait at all', async () => {
    await placesSeen([{channel: 'stock', resource: 'titanium', amount: 2}, FLOATER], run());
    expect(looks, 'the card is nowhere: it is not on its way').to.equal(0);
    card('1');
    await placesSeen([FLOATER], run());
    expect(looks).to.equal(0);
  });

  it('…and nothing holds the wave for ever: a card that stands still in the shade, one that never stops moving, a run that ended', async () => {
    const cell = card('0.46');
    let begun = clock.now();
    await placesSeen([FLOATER], run());
    expect(clock.now() - begun, 'still and unseen').to.be.within(motionCeilingMs(PLACE_SEEN_STILL_MS), motionCeilingMs(PLACE_SEEN_STILL_MS) + PLACE_SEEN_LOOK_MS);
    cell.remove();
    card('0.46', true);
    begun = clock.now();
    await placesSeen([FLOATER], run());
    expect(clock.now() - begun, 'always moving').to.be.within(motionCeilingMs(PLACE_SEEN_CEILING_MS), motionCeilingMs(PLACE_SEEN_CEILING_MS) + PLACE_SEEN_LOOK_MS);
    looks = 0;
    await placesSeen([FLOATER], run(() => {}, () => false));
    expect(looks, 'the run ended under it').to.equal(1);
  });
});
