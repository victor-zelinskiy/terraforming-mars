/*
 * AN AUTOMATIC ANSWER WAITS FOR A FREE FUNNEL (FREEZE ZERO — issue #255).
 *
 * Another seat's trade pays the viewer a card on Miranda. A on its plate opens the colonies on that stage AND collects
 * it; a next cube there collects itself. Both marked the cube as collected before they sent the answer. Had the funnel
 * been busy then, the answer would have been refused, nobody would have pressed it again, and the server would have kept
 * asking.
 *
 * WHAT IS OURS HERE, beside the other seat's move: the busy funnel. The player has no other question of their own while
 * this one stands, so no keys of theirs make it busy. What is replaced is the ONE check the transport lends
 * (`pressesCanBeMade`): every door, every arm and every automatic answer reads it. The funnel itself stays free, so a
 * collect that did not wait would really be sent, and is counted.
 *
 *  · THE CONTROL: the funnel is free: A collects the card, with one request.
 *  · HELD, THEN FREE: A opens the stage and sends nothing; once the funnel is free the collect goes out by itself, once.
 *  · HELD, AND THE QUESTION GOES FIRST (answered elsewhere): nothing is ever sent.
 */
import {expect} from 'chai';
import {ColonyName} from '@/common/colonies/ColonyName';
import type {PlayerInputModel} from '@/common/models/PlayerInputModel';
import {bootBottle, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {armFault} from './monkeyWalk';

describe('AN AUTOMATIC ANSWER WAITS FOR A FREE FUNNEL — a colony bonus collected off the viewer\'s turn', function() {
  // A bottle boots a whole application; a budget for that, never a timing.
  // eslint-disable-next-line no-invalid-this
  this.timeout(300_000);
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    restoreRandom?.();
    await disposeLiveBottle();
  });

  const asks = (live: ConsoleBottle) => bottleServer().seatTruth(live.seatId);
  const collect = (live: ConsoleBottle): boolean => live.view()?.waitingFor?.colonyBonusPrompt !== undefined;
  const hand = (live: ConsoleBottle): number => live.view()?.cardsInHand.length ?? -1;
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => r.method === 'POST' && r.url.includes('/player/input')).length;
  const told = (live: ConsoleBottle): string =>
    `frames [${live.frames().join(' > ')}] asks ${asks(live).waitingFor}#${asks(live).promptId} posts ${posts(live)} hand ${hand(live)} ` +
    `collect ${collect(live)} bar «${live.bar().slice(0, 90)}»`;

  /** The funnel reads busy; the returned function makes it read free again. */
  function holdFunnel(live: ConsoleBottle): () => void {
    const {pressCanBeTaken, pressesCanBeMade} = live.pageModules.pressUnwind;
    expect(pressCanBeTaken(), 'the funnel was free').to.equal(true);
    const free = live.pageModules.vue.shallowRef(false);
    pressesCanBeMade(() => free.value);
    expect(pressCanBeTaken(), 'and reads busy now').to.equal(false);
    return () => {
      free.value = true;
    };
  }

  /** The other seat trades with Miranda; the viewer's plate announces the card it pays. */
  async function plateStands(): Promise<ConsoleBottle> {
    const server = bottleServer();
    const table = await server.bootFixture('miranda-remote-bonus');
    const live = await bootBottle(table);
    await live.advance(6_000);
    const other = table.seats[1].id;
    const asked = (JSON.parse((await server.request('GET', `/api/player?id=${other}`)).body) as {waitingFor?: PlayerInputModel}).waitingFor;
    const index = asked?.type === 'or' ? asked.options.findIndex((option) => option.title === 'Trade with a colony tile') : -1;
    expect(index, 'the other seat can trade').to.be.greaterThan(-1);
    expect((await server.answerAs(other, {type: 'or', index, response: {type: 'and', responses: [
      {type: 'or', index: 0, response: {type: 'option'}}, {type: 'colony', colonyName: ColonyName.MIRANDA}]}})).status,
    'the other seat traded with Miranda').to.equal(200);
    expect(await live.until(() => collect(live), 15_000, 100), `the viewer is asked to collect · ${told(live)}`).to.equal(true);
    expect(await live.until(() => /Collect the card/.test(live.bar()), 15_000, 100), `the plate announces it · ${told(live)}`).to.equal(true);
    return live;
  }

  /** A on the plate: the stage opens on the paying colony. */
  async function pressThePlate(live: ConsoleBottle): Promise<void> {
    await live.press('Enter');
    expect(await live.until(() => live.frames().some((frame) => frame.startsWith('colonies')), 5_000, 50), `the stage opens · ${told(live)}`).to.equal(true);
  }

  it('THE CONTROL: the funnel is free — A collects the card with one request', async () => {
    const live = await plateStands();
    const before = {posts: posts(live), prompt: asks(live).promptId};
    await pressThePlate(live);
    expect(await live.until(() => asks(live).promptId !== before.prompt, 15_000, 100), `the server moves on · ${told(live)}`).to.equal(true);
    await live.advance(15_000);
    expect(posts(live) - before.posts, `one request · ${told(live)}`).to.equal(1);
  });

  it('HELD, THEN FREE: A opens the stage and sends nothing — and once the funnel is free the collect goes out, once', async () => {
    const live = await plateStands();
    const before = {posts: posts(live), prompt: asks(live).promptId};
    const free = holdFunnel(live);
    await pressThePlate(live);
    await live.advance(5_000);
    expect({posts: posts(live), prompt: asks(live).promptId, collect: collect(live)}, `nothing is sent, and the server still asks · ${told(live)}`)
      .to.deep.equal({...before, collect: true});
    free();
    expect(await live.until(() => asks(live).promptId !== before.prompt, 5_000, 50), `the collect goes out by itself · ${told(live)}`).to.equal(true);
    await live.advance(15_000);
    expect(posts(live) - before.posts, `one request · ${told(live)}`).to.equal(1);
  });

  /*
   * SENT, AND NOT LANDED (#558 — the census of the faults, question 54, 2026-12-28): the cube stayed read as collected, and «Colonies» stood with B alone over a
   * question of the server's that nobody could answer — two hundred and forty presses of the pilot.
   */
  for (const fault of ['refused', 'network', 'error500'] as const) {
    it(`SENT, AND NOT LANDED (${fault}): the stage offers the collect, sends nothing by itself, and the next A brings the card`, async () => {
      const live = await plateStands();
      const before = {posts: posts(live), prompt: asks(live).promptId};
      armFault(live, fault, 'submit');
      await pressThePlate(live);
      await live.advance(3_000);
      expect(live.wire.faulted.map((row) => row.fault), 'the premise: the collect broke on the wire').to.deep.equal([fault]);
      // (The word about the lost answer stands above everything until it is read.)
      for (let i = 0; i < 3 && live.frames().some((frame) => frame.startsWith('colonies')) && !/Colonies.*Collect the card/.test(live.bar()); i++) {
        await live.press('Enter');
        await live.advance(1_500);
      }
      expect(live.bar(), told(live)).to.match(/Collect the card/);
      const sent = posts(live);
      await live.advance(20_000);
      expect({posts: posts(live), prompt: asks(live).promptId}, `nobody sends it by itself · ${told(live)}`).to.deep.equal({posts: sent, prompt: before.prompt});
      expect(live.liveness().defects.filter((row) => !/caught by the submit/.test(row.text)).map((row) => row.cls), 'and nothing calls the screen stuck').to.deep.equal([]);
      await live.press('Enter');
      expect(await live.until(() => asks(live).promptId !== before.prompt, 15_000, 100), `the next A collects · ${told(live)}`).to.equal(true);
      await live.advance(15_000);
      expect(posts(live) - sent, 'with one request').to.equal(1);
    });
  }

  it('HELD, AND THE QUESTION GOES FIRST: answered elsewhere, nothing is ever sent for it', async () => {
    const live = await plateStands();
    const before = {posts: posts(live), prompt: asks(live).promptId};
    const free = holdFunnel(live);
    await pressThePlate(live);
    await bottleServer().answerAs(live.seatId, {type: 'option'});
    expect(asks(live).promptId, 'answered on the server').to.not.equal(before.prompt);
    expect(await live.until(() => !collect(live), 30_000, 100), `the page learns it · ${told(live)}`).to.equal(true);
    free();
    await live.advance(15_000);
    expect(posts(live) - before.posts, `nothing was sent · ${told(live)}`).to.equal(0);
  });
});
