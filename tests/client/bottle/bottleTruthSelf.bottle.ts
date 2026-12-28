import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

/*
 * THE BOTTLE'S READER OF THE SCREEN SEES WHAT IS SHOWN, AND ONLY THAT (`bottleTruth.ts`). A reactor's face made ready stands in the page
 * unpainted by the style sheet the bottle has not; read as shown it was three false lies of one whole game (305005, «Vermin 6» beside
 * an applied 7). The control is the same face shown: it must still be named.
 */
describe('THE BOTTLE\'S READER: a face made ready is not a face shown', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);

  it('a warm face with a stale count is passed by; the same face shown is a lie', async () => {
    const live = await bootBottle(await bottleServer().bootFixture('scenario-venus'));
    try {
      await live.advance(5_000);
      const card = live.view()!.thisPlayer.tableau.find((c) => c.resources !== undefined)!;
      const face = (cls: string): HTMLElement => {
        const el = document.createElement('div');
        el.className = cls;
        el.innerHTML = `<div class="pcard__res" data-res-of="${card.name}"><span class="pcard__res-count">${(card.resources ?? 0) + 7}</span></div>`;
        return document.body.appendChild(el);
      };
      const lies = (): Array<string> => live.truth().lies.map((lie) => lie.instrument).filter((name) => name.startsWith('face/'));
      const warm = face('con-reaction__face con-reaction__face--warm');
      await live.advance(8_000);
      expect(lies(), 'made ready').to.deep.equal([]);
      warm.remove();
      // (…and a face on a surface put away: the element says so itself.)
      const away = face('con-reaction__face');
      away.style.display = 'none';
      await live.advance(8_000);
      expect(lies(), 'put away').to.deep.equal([]);
      away.remove();
      // (…and the desk's popover over a cell.)
      const popover = document.body.appendChild(document.createElement('div'));
      popover.className = 'board-cell-popover';
      const inside = popover.appendChild(face('con-reaction__face'));
      await live.advance(8_000);
      expect(lies(), 'a popover the console never paints').to.deep.equal([]);
      popover.remove();
      inside.remove();
      // (…and the journal's fan of a draw: the cards as they were drawn, not as they stand now — the pilot's game 315318.)
      const fan = document.body.appendChild(document.createElement('div'));
      fan.className = 'journal-fan';
      fan.appendChild(face('journal-fan__face'));
      await live.advance(8_000);
      expect(lies(), 'a page of the record').to.deep.equal([]);
      fan.remove();
      const shown = face('con-reaction__face');
      await live.advance(8_000);
      shown.remove();
      expect(lies(), 'shown').to.deep.equal([`face/${card.name}`]);
    } finally {
      await disposeLiveBottle();
    }
  });
});
