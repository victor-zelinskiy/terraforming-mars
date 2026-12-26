import {expect} from 'chai';
import * as taskHost from '@/client/components/console/consoleTaskHostLogic';
import * as draft from '@/client/components/console/draft/consoleDraftWorkspaceLogic';
import {PlayerViewModel} from '@/common/models/PlayerModel';

/**
 * THE BUY PRICE IS SERVER-AUTHORITATIVE — the console never recomputes it.
 *
 * `PublicPlayerModel.cardCost` is what the server will actually charge
 * (`ChooseCards` → `selected.length × player.cardCost`, whose value already
 * carries the base price AND every permanent modifier — Polyphemos 5,
 * Terralabs 1, Quantum Research −1). Both console purchase surfaces must read
 * exactly that field, so the total the player sees, the affordability gate and
 * the charge can never disagree. The trap this guards is the historical
 * "2 × 17 = −34" bug: reading a card's PLAY cost instead of the buy price.
 *
 * The computeds are exercised directly against a stub `this` — the point is
 * WHICH number they read, and a mount of these two large surfaces would test
 * everything except that. (Both surfaces are `<script setup>` components —
 * neither has a `computed` option to call: their bodies are the functions of
 * `consoleTaskHostLogic.ts` and `consoleDraftWorkspaceLogic.ts`, the stub
 * handed in as their port.)
 */

function view(cardCost: number, megacredits: number): PlayerViewModel {
  return {thisPlayer: {cardCost, megacredits}} as unknown as PlayerViewModel;
}

describe('console buy cost (server-authoritative)', () => {
  describe('ConsoleTaskHost (research / deck-pick purchase)', () => {
    function host(cardCost: number, megacredits: number, picks: number) {
      return {
        playerView: view(cardCost, megacredits),
        picks: new Array(picks).fill('card'),
        isBuyMode: true,
      };
    }

    it('takes the per-card price straight off the player model', () => {
      expect(taskHost.buyCostPerCard(host(3, 40, 0))).to.eq(3);
      expect(taskHost.buyCostPerCard(host(2, 40, 0))).to.eq(2);
      expect(taskHost.buyCostPerCard(host(0, 40, 0))).to.eq(0);
    });

    it('totals picks × that price — every card discounted, not just one', () => {
      const ctx = host(2, 40, 3);
      const self = {...ctx, buyCostPerCard: taskHost.buyCostPerCard(ctx)};
      expect(taskHost.buyTotal(self)).to.eq(6);
    });

    it('the readout says what the M€ leave and what they do not cover — and judges nobody: how many may be bought is the prompt\'s `max`', () => {
      // 4 M€ in hand, 2 cards: at 3 M€ each two of the six are paid by something else (Helion's heat), at 2 the four are enough.
      for (const [cardCost, rest, remaining] of [[3, 2, 0], [2, 0, 0], [1, 0, 2]] as const) {
        const ctx = host(cardCost, 4, 2);
        const self = {
          ...ctx,
          buyCostPerCard: taskHost.buyCostPerCard(ctx),
          get buyTotal(): number {
            return taskHost.buyTotal(this);
          },
          get megacreditsOnHand(): number {
            return taskHost.megacreditsOnHand(this);
          },
        };
        expect(self.buyTotal).to.eq(cardCost * 2);
        expect(taskHost.buyRest(self)).to.eq(rest);
        expect(taskHost.megacreditsAfterPurchase(self)).to.eq(remaining);
      }
    });
  });

  describe('ConsoleDraftWorkspace (between-generation draft buy)', () => {
    function ws(cardCost: number, megacredits: number, picks: number) {
      const ctx = {
        playerView: view(cardCost, megacredits),
        picks: new Array(picks).fill('card'),
        zone: 'buy' as const,
      };
      return {
        ...ctx,
        buyCostPerCard: draft.buyCostPerCard(ctx),
        get buyTotal(): number {
          return draft.buyTotal(this);
        },
        get megacreditsOnHand(): number {
          return draft.megacreditsOnHand(this);
        },
      };
    }

    it('takes the per-card price straight off the player model', () => {
      expect(ws(3, 40, 0).buyCostPerCard).to.eq(3);
      expect(ws(2, 40, 0).buyCostPerCard).to.eq(2);
    });

    it('agrees with the task host on total and remainder — never below nothing', () => {
      const cheap = ws(2, 4, 2);
      expect(cheap.buyTotal).to.eq(4);
      expect(draft.megacreditsAfterPurchase(cheap)).to.eq(0);

      const full = ws(3, 4, 2);
      expect(full.buyTotal).to.eq(6);
      expect(draft.megacreditsAfterPurchase(full)).to.eq(0);
    });
  });
});
