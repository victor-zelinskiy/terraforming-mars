/*
 * A RIVAL'S CITY PAYS TWO OF THE VIEWER'S CARDS — each in its turn, at the same pace (issue #410).
 *
 * Martian Census and Pets answer one city of another seat. The 4K pass measured the viewer's page on the Steam Machine:
 * the first card's counter 2.5 s after its token was born, the second's 16–20 s after. The same table here, on the
 * clocks of the bottle, says whose time that was: the scene itself plays both cards at one pace — the page of that spec
 * stood BEHIND the rival's, where a browser hands it a frame a second.
 *
 * The law this replay keeps: from the birth of a card's token to the tick of its counter there is the flight, the read
 * and the way home — never a wait that ends on its ceiling.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {Payment} from '@/common/inputs/Payment';
import {PlayerInputModel} from '@/common/models/PlayerInputModel';

/** A clean cell: the city there is paid for by nobody but the two cards (`census-pets-rival` — `RIVAL_SITE.clean`). */
const CLEAN = '17';
/** The flight, the read beat and the way home, with the births' lead — and a look of slack on each side. */
const TOKEN_TO_TICK_MS = 3_000;

describe('replay · a rival\'s city pays two of the viewer\'s cards', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  afterEach(async () => {
    await disposeLiveBottle();
  });

  it('each card\'s counter ticks within its own scene — the second at the pace of the first', async () => {
    const host = bottleServer();
    const table = await host.bootFixture('census-pets-rival');
    const red = table.seats[1].id;
    const live = await bootBottle(table, {layout: 'synthetic'});
    await live.advance(8_000);

    // RED buys the City standard project and lays it on the clean cell, over the wire like its own page.
    const menu = (JSON.parse((await host.request('GET', `/api/player?id=${red}`)).body) as {waitingFor: PlayerInputModel}).waitingFor;
    const options = menu.type === 'or' ? menu.options : [];
    const index = options.findIndex((o) => o.type === 'projectCard' && o.cards.some((c) => c.name === 'City'));
    const grid = options[index];
    const cost = grid?.type === 'projectCard' ? grid.cards.find((c) => c.name === 'City')?.calculatedCost ?? 0 : 0;
    const bought = await host.answerAs(red, {type: 'or', index, response: {type: 'projectCard', card: 'City', payment: {...Payment.EMPTY, megacredits: cost}}} as never);
    expect(bought.status, bought.body.slice(0, 200)).to.equal(200);
    expect((await host.answerAs(red, {type: 'space', spaceId: CLEAN} as never)).status).to.equal(200);

    const scene = live.pageModules.cityDataPayoutBeat.cityPayoutState;
    const held = (resource: string): number => live.pageModules.consoleResourceTransfer.panelRewardHold.cardRes[resource] ?? 0;
    const marks: Record<string, {born?: number, ticked?: number}> = {data: {}, animal: {}};
    for (let t = 0; t < 30_000 && (marks.data.ticked === undefined || marks.animal.ticked === undefined); t += 50) {
      for (const resource of ['data', 'animal']) {
        if (scene.phase === 'paying' && scene.resource === resource) {
          marks[resource].born ??= t;
        }
        if (marks[resource].born !== undefined && held(resource) === 0) {
          marks[resource].ticked ??= t;
        }
      }
      await live.advance(50);
    }
    const said = JSON.stringify(marks);
    for (const resource of ['data', 'animal']) {
      expect(marks[resource].ticked, `the ${resource} counter ticked (${said})`).to.not.equal(undefined);
      expect(marks[resource].ticked! - marks[resource].born!, `${resource}: from its token's birth to its counter (${said})`).to.be.at.most(TOKEN_TO_TICK_MS);
    }
    expect(marks.animal.born! - marks.data.ticked!, `the second card follows the first at once (${said})`).to.be.within(0, 1_500);
    // (…and Martian Fiber's M€ for the data is told by this scene alone: held twice, it read «+2, the server paid +1».)
    expect(live.lines().filter((line) => /\[wait-graph\] ceiling city-payout|\[story\] untold|rail-truth/.test(line)),
      'no wait of the scene ended on its ceiling, and no scene held more than was paid').to.deep.equal([]);
  });
});
