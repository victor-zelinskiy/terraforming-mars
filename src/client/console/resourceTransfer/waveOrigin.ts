import {fullscreenCoverAt} from '@/client/console/resourceTransfer/transferEndVisible';
import type {TransferPoint} from '@/client/console/resourceTransfer/resourceTransferModel';

/**
 * A WAVE HAS ONE ORIGIN (#368, the player world's game 244000 — the start's «Фора» on the couch). The tokens of one wave
 * leave their source one after another, and each birth asked the source anew: gone means never born (T06). For the
 * FIRST token that is the law — a token never comes out of a pose its object had. For the ones behind it, it broke the
 * wave in two: the steel had left the card, the player pressed A on the next prelude a third of a second later, the
 * shelf receded under their own press, and the M€ was «source gone at the birth» — its row jumped with no token. The
 * player saw the stream begin; its second token leaves from where the stream left.
 *
 * Only a place a token of THIS wave was really born at, out of the SAME object — and never out from under a
 * full-screen layer (the birth's own question, asked again by the birth itself).
 */
export type WaveOrigins = {
  /** Where a token of the wave is born: its object's live point (`live`), else the point a sibling left it at. */
  birthPoint(ref: object, live: TransferPoint | undefined): TransferPoint | undefined;
};

export function createWaveOrigins(): WaveOrigins {
  const left = new Map<object, TransferPoint>();
  return {
    birthPoint(ref, live) {
      if (live === undefined) {
        return left.get(ref);
      }
      if (fullscreenCoverAt(live) === undefined) {
        left.set(ref, live);
      }
      return live;
    },
  };
}
