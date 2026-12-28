/*
 * A WALK OWED TO A SITTING THAT WILL NOT COME BACK (the pilot's game 315210, 2026-12-28). The player folds the sitting to look at the board and goes on on
 * another device: the sitting is closed there, the generation begins, and Minority Representation walks the marker two steps. The answer that brings it all to
 * this page finds the folded Parliament and seeds the walk for it — and the next line drops that Parliament with its phase. Nobody was left to play the walk:
 * the rating, and every notice behind it, stood for thirty-five seconds.
 */
import {expect} from 'chai';
import {bootBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {CardName} from '@/common/cards/CardName';
import {Payment} from '@/common/inputs/Payment';

type Option = {title?: string | {message?: string}, cards?: Array<{name: string, calculatedCost?: number}>};
type Model = {waitingFor?: {type: string, options?: Array<Option>}, thisPlayer: {terraformRating: number}};
const titleOf = (option: Option): string => (typeof option.title === 'string' ? option.title : option.title?.message) ?? '';

describe('replay · a walk of the Agenda track owed to a folded sitting whose phase is over', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  const server = bottleServer();
  afterEach(async () => {
    await disposeLiveBottle();
  });
  const modelOf = async (seat: string): Promise<Model> => JSON.parse((await server.request('GET', `/api/player?id=${seat}`)).body) as Model;

  it('Minority Representation played elsewhere: the rating is told at once, and nothing waits for the sitting', async () => {
    const table = await server.bootFixture('parliament-aquifer-enact', (game) => {
      const seat = game.players[0] as unknown as {id: string, cardsInHand: Array<string>};
      seat.cardsInHand.push(CardName.MINORITY_REPRESENTATION);
      // (The card asks for an influence of one at most: the marker stands on the first step, and the walk pays a rating on the second.)
      (game as unknown as {parliament: {agenda: Record<string, number>}}).parliament.agenda[seat.id] = 1;
    });
    const [viewer, rival] = table.seats.map((seat) => seat.id);
    const live = await bootBottle(table);
    await live.advance(8_000);
    for (let i = 0; i < 4 && !live.frames().join('>').includes('parliament'); i++) {
      await live.press('Enter');
      await live.advance(3_000);
    }
    expect(live.frames().join('>'), `the premise: the sitting stands («${live.bar()}» · asked ${server.seatTruth(viewer).waitingFor} · ${JSON.stringify((await modelOf(viewer)).waitingFor?.options?.map(titleOf))} · rival ${server.seatTruth(rival).waitingFor})`).to.contain('parliament');
    for (let i = 0; i < 4 && live.frames().length > 0; i++) {
      await live.press('Escape');
      await live.advance(1_500);
    }
    expect(live.frames(), `the premise: the player folds it («${live.bar()}» · asked ${server.seatTruth(viewer).waitingFor})`).to.deep.equal([]);
    const rating = (await modelOf(viewer)).thisPlayer.terraformRating;

    // THE OTHER DEVICE: the sitting closed, the research, and the card.
    const walked: Array<string> = [];
    let played = false;
    for (let i = 0; i < 40 && !played; i++) {
      const asked = (await modelOf(viewer)).waitingFor;
      const play = asked?.options?.findIndex((option) => titleOf(option) === 'Play project card') ?? -1;
      const card = play === -1 ? undefined : asked?.options?.[play].cards?.find((one) => one.name === CardName.MINORITY_REPRESENTATION);
      walked.push(asked?.type ?? '-');
      if (card !== undefined) {
        expect((await server.answerAs(viewer, {type: 'or', index: play, response: {type: 'projectCard', card: CardName.MINORITY_REPRESENTATION, payment: Payment.of({megacredits: card.calculatedCost ?? 6})}})).status).to.equal(200);
        played = true;
      } else if (asked?.type === 'option') {
        await server.answerAs(viewer, {type: 'option'});
      } else if (asked?.type === 'card') {
        if ((await server.answerAs(viewer, {type: 'card', cards: []})).status !== 200) {
          await server.seatAnswersRandomly(viewer, 3 + i, 0);
        }
      } else if (asked !== undefined && asked.type !== 'or') {
        await server.seatAnswersRandomly(viewer, 3 + i, 0);
      } else if (server.seatTruth(rival).waitingFor !== undefined) {
        await server.seatAnswersRandomly(rival, 7 + i, 1);
      } else {
        break;
      }
    }
    expect(played, `the premise: the card is played (${walked.join(' › ')} · asked ${JSON.stringify((await modelOf(viewer)).waitingFor?.options?.map((option) => [titleOf(option), option.cards?.map((one) => one.name)]))})`).to.equal(true);
    const now = (await modelOf(viewer)).thisPlayer.terraformRating;
    expect(now, 'the premise: a step of the walk pays a rating').to.be.greaterThan(rating);

    let stood = 0;
    for (let ms = 0; ms < 30_000; ms += 500) {
      await live.advance(500);
      stood += live.ready().holds.some((hold) => hold.includes('parliament-agenda-bonus-owed')) ? 500 : 0;
    }
    expect(live.view()?.thisPlayer.terraformRating, 'the page has the answer').to.equal(now);
    expect(stood, `the rating waits for nobody (${live.frames().join('>') || 'the board'} · «${live.bar()}»)`).to.be.lessThan(2_000);
    expect(live.lines().filter((line) => /\[wait-graph\]|\[animation-hold\]|ANIMATION hold|\[invariant\]/.test(line) && !line.includes('(planned: ')).map((line) => line.slice(0, 220))).to.deep.equal([]);
  });
});
