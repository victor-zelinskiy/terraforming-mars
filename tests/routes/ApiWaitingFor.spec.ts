import {expect} from 'chai';
import {ApiWaitingFor} from '../../src/server/routes/ApiWaitingFor';
import {Game} from '../../src/server/Game';
import {TestPlayer} from '../TestPlayer';
import {MockResponse} from './HttpMocks';
import {RouteTestScaffolding} from './RouteTestScaffolding';
import {GameId} from '../../src/common/Types';
import {statusCode} from '../../src/common/http/statusCode';
import {Server} from '../../src/server/models/ServerModel';
import {runId} from '../../src/server/utils/server-ids';

describe('ApiWaitingFor', () => {
  let scaffolding: RouteTestScaffolding;
  let res: MockResponse;

  beforeEach(() => {
    scaffolding = new RouteTestScaffolding();
    res = new MockResponse();
  });

  it('fails when id is missing', async () => {
    scaffolding.url = '/api/waitingfor?gameAge=123&undoCount=0';
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.badRequest);
    expect(res.content).eq('Bad request: missing id parameter');
  });

  it('fails when game not found', async () => {
    scaffolding.url = '/api/waitingfor?id=p-some-player-id&gameAge=123&undoCount=0';
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.notFound);
    expect(res.content).eq('Not found: cannot find game for that player');
  });

  it('fails when player not found', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const game = Game.newInstance('g' + player.id as GameId, [player], player, 'spectatorid');
    await scaffolding.ctx.gameLoader.add(game);
    (game as any).getPlayerById = () => {
      throw new Error('player does not exist');
    };

    scaffolding.url = '/api/waitingfor?id=' + player.id + '&gameAge=50&undoCount=0';
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.notFound);
    expect(res.content).eq('Not found: player not found');
  });

  it('sends model for player', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const game = Game.newInstance('game-id', [player], player, 'spectatorid');
    await scaffolding.ctx.gameLoader.add(game);

    scaffolding.url = '/api/waitingfor?id=' + player.id + '&gameAge=50&undoCount=0';
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.ok);
    expect(res.content).eq('{"result":"GO","waitingFor":["black"],"changed":false}');
  });

  // The `changed` bit — the mid-prompt refresh cursor. `GO` fires on every
  // poll while the viewer holds a prompt, so the client needs the server's
  // own «did the game move past your cursor?» beside it: refresh exactly when
  // another player's action landed, never once per poll interval.
  it('marks GO as changed when the game moved past the advertised cursor', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const game = Game.newInstance('game-id', [player], player, 'spectatorid');
    await scaffolding.ctx.gameLoader.add(game);

    scaffolding.url = '/api/waitingfor?id=' + player.id + '&gameAge=0&undoCount=0';
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.ok);
    const model = JSON.parse(res.content);
    expect(model.result).eq('GO');
    expect(model.changed).eq(true);
  });

  it('REFRESH carries changed=true, WAIT carries changed=false', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const game = Game.newInstance('game-id', [player], player, 'spectatorid');
    await scaffolding.ctx.gameLoader.add(game);
    player.popWaitingFor(); // the viewer holds no prompt → REFRESH/WAIT path

    scaffolding.url = '/api/waitingfor?id=' + player.id + '&gameAge=0&undoCount=0';
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    let model = JSON.parse(res.content);
    expect(model.result).eq('REFRESH');
    expect(model.changed).eq(true);

    res = new MockResponse();
    scaffolding.url = `/api/waitingfor?id=${player.id}&gameAge=${game.gameAge}&undoCount=${game.undoCount}`;
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    model = JSON.parse(res.content);
    expect(model.result).eq('WAIT');
    expect(model.changed).eq(false);
  });

  // THE DISPLAYED PROMPT (2026-11-08): a prompt swapped under the page with no game-age move is a change — the
  // research phase moves no age, and a selection answered over the API left the open page on its old question for good.
  it('a client advertising a prompt the player no longer holds — or a different one — reads changed=true at the same game age', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const game = Game.newInstance('game-id', [player], player, 'spectatorid');
    await scaffolding.ctx.gameLoader.add(game);
    const shown = player.waitingForSerial;
    const age = `gameAge=${game.gameAge}&undoCount=${game.undoCount}`;

    scaffolding.url = `/api/waitingfor?id=${player.id}&${age}&promptId=${shown}`;
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    let model = JSON.parse(res.content);
    expect(model.result).eq('GO');
    expect(model.changed, 'the same prompt, the same age — nothing changed').eq(false);

    res = new MockResponse();
    scaffolding.url = `/api/waitingfor?id=${player.id}&${age}&promptId=${shown - 1}`;
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    model = JSON.parse(res.content);
    expect(model.result).eq('GO');
    expect(model.changed, 'the page shows an older prompt — a change at the same age').eq(true);

    // The prompt was answered elsewhere: the player holds none now, the page still shows it → a change.
    player.popWaitingFor();
    res = new MockResponse();
    scaffolding.url = `/api/waitingfor?id=${player.id}&${age}&promptId=${shown}`;
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    model = JSON.parse(res.content);
    expect(model.result).eq('REFRESH');
    expect(model.changed).eq(true);

    // An older client that sends no promptId keeps the age-only reading.
    res = new MockResponse();
    scaffolding.url = `/api/waitingfor?id=${player.id}&${age}`;
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    model = JSON.parse(res.content);
    expect(model.changed).eq(false);
  });

  // THE SERVER WENT BACK TO ITS LAST SAVE (its console restarted) while the page stayed open: the page's cursor is AHEAD of the
  // game, so «did the game move past it?» is «no» for every move until the count catches up, and the page stood on a table that
  // was no more. A page drawn from another run of the server reads a change, whatever the ages say.
  it('a page drawn from another run of the server reads changed=true, though its cursor is ahead of the game', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const game = Game.newInstance('game-id', [player], player, 'spectatorid');
    await scaffolding.ctx.gameLoader.add(game);
    const ahead = `id=${player.id}&gameAge=${game.gameAge + 9}&undoCount=${game.undoCount}`;
    const ask = async (query: string): Promise<{result: string, changed: boolean}> => {
      res = new MockResponse();
      scaffolding.url = `/api/waitingfor?${query}`;
      await scaffolding.get(ApiWaitingFor.INSTANCE, res);
      return JSON.parse(res.content);
    };
    expect(await ask(`${ahead}&runId=r-before`), 'the seat is asked').to.include({result: 'GO', changed: true});
    expect(await ask(`${ahead}&runId=${runId}`), 'this very run').to.include({result: 'GO', changed: false});
    expect(await ask(ahead), 'an older page says nothing of its run').to.include({result: 'GO', changed: false});
    player.popWaitingFor();
    expect(await ask(`${ahead}&runId=r-before`), 'the seat waits for another').to.include({result: 'REFRESH', changed: true});
    expect(await ask(`${ahead}&runId=${runId}`)).to.include({result: 'WAIT', changed: false});
  });

  // AN OPTIONAL INPUT IS NOT THE SEAT'S TURN (the draft re-pick, a sitting's early close — the owner, 2026-10-28):
  // never GO, never in the waited-on list, and the public model does not count the seat as asked.
  it('an OPTIONAL input in the slot is WAIT / REFRESH, never GO, and the seat is not waited on', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const game = Game.newInstance('game-id', [player], player, 'spectatorid');
    await scaffolding.ctx.gameLoader.add(game);
    const input = player.getWaitingFor();
    expect(input).is.not.undefined;
    input!.optional = true;

    scaffolding.url = `/api/waitingfor?id=${player.id}&gameAge=${game.gameAge}&undoCount=${game.undoCount}`;
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    const model = JSON.parse(res.content);
    expect(model.result).eq('WAIT');
    expect(model.waitingFor).deep.eq([]);
    expect(Server.getPlayerModel(player).thisPlayer.isWaitingForInput, 'the public model: not asked').is.false;
    expect(Server.getPlayerModel(player).waitingFor?.optional, 'the offer itself still reaches the client').is.true;
  });

  // The spectator feature was removed: a spectator id is no longer a valid
  // participant on this route, even when it belongs to a real loaded game.
  it('rejects a spectator id with not-found', async () => {
    const player = TestPlayer.BLACK.newPlayer();
    const player2 = TestPlayer.RED.newPlayer();
    const game = Game.newInstance('game-id', [player, player2], player, 's-spectatorid');
    await scaffolding.ctx.gameLoader.add(game);

    scaffolding.url = '/api/waitingfor?id=' + game.spectatorId + '&gameAge=50&undoCount=0';
    await scaffolding.get(ApiWaitingFor.INSTANCE, res);
    expect(res.statusCode).eq(statusCode.notFound);
    expect(res.content).eq('Not found: cannot find game for that player');
  });
});
