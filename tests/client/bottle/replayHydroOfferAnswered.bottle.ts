/*
 * AN OFFER OF THE HYDRONETWORK STAYS ANSWERABLE UNTIL ITS ANSWER IS SENT (FREEZE ZERO — issue #255).
 *
 * «Динамический океанский барьер» offers a step for every ocean: «Продвинуться» or «Пропустить». Both buttons lock at
 * the press. The lock used to be the screen's own, raised before anybody knew whether the answer would go out, and let
 * go only when the OFFER changed or a move's scene ended. «Пропустить» plays no scene and moves nothing, so after it
 * the next offer can be the very same one:
 *
 *  · TWO OFFERS IN A ROW («Ледяной астероид» puts two oceans down): nothing was wrong with the wire at all;
 *  · AN ANSWER THAT DID NOT LAND, by the ways the wire leaves the move unmade: the same offer still stands;
 *  · A PRESS THE SHELL DID NOT TAKE (another answer is on its way): nothing was sent, and it can be made again.
 *
 * The first two are the player's keys; only the wire is ours. The third lends the page its busy check for the press:
 * no road by keys is known to an offer that stands while another answer is on its way.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';
import {armFault} from './monkeyWalk';
import type {WireFault} from './bottleNet';

/** Past everything that judges a standing screen. */
const JUDGED_MS = 20_000;

describe('THE HYDRONETWORK\'S OFFER — answered, refused, asked again', function() {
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

  const SKIP = '.con-hydro__bonus-action--decline';
  const doc = (): Document => (globalThis as unknown as {window: {document: Document}}).window.document;
  const has = (selector: string): boolean => doc().querySelector(selector) !== null;
  const busy = (live: ConsoleBottle): boolean => live.ready().transport?.requestInProgress === true;
  const asked = (live: ConsoleBottle) => {
    const wf = live.view()?.waitingFor;
    return {offer: wf?.deltaBonusPrompt !== undefined, promptId: wf?.promptId};
  };
  const position = (live: ConsoleBottle): number | undefined => live.view()?.thisPlayer.deltaProject?.position;
  const posts = (live: ConsoleBottle): number => live.wire.log.filter((r) => r.method === 'POST' && r.url.includes('/player/input')).length;
  const filed = (live: ConsoleBottle): Array<string> =>
    live.liveness().defects.filter((defect) => defect.cls !== 'transport/server-silent').map((defect) => defect.cls);
  const told = (live: ConsoleBottle): string =>
    `asked ${JSON.stringify(asked(live))} at ${position(live)} posts ${posts(live)} busy ${busy(live)} ` +
    `skip locked ${doc().querySelector(SKIP)?.hasAttribute('disabled')} frames [${live.frames().join(' > ')}] bar «${live.bar().slice(0, 90)}»`;

  async function press(live: ConsoleBottle, key: BottleKey, ms: number): Promise<string> {
    const echo = await live.press(key);
    await live.advance(ms);
    return echo;
  }

  /** The offer on the screen of its own workspace; `oceans` — how many of them wait in a row. */
  async function standOnTheOffer(oceans: 1 | 2): Promise<ConsoleBottle> {
    const table = await bottleServer().bootFixture('hydro-terminal');
    expect(await bottleServer().seatAsksHydroBonus(table.seats[0].id, oceans), 'the barrier\'s offer is asked').to.equal('or');
    const live = await bootBottle(table);
    await live.advance(3_000);
    // (The corporation's first action drew its cards before the page came: B takes them all.)
    for (let i = 0; i < 6 && !has(SKIP); i++) {
      if (/^Cards/.test(live.bar())) {
        await live.press('Escape');
      }
      await live.until(() => has(SKIP), 5_000);
    }
    await live.advance(2_000);
    expect({skip: has(SKIP), ...asked(live)}, `the offer stands · ${told(live)}`).to.include({skip: true, offer: true});
    return live;
  }

  /** The cursor on one of the two answers (they stand side by side). */
  async function focusOn(live: ConsoleBottle, answer: 'take' | 'skip'): Promise<void> {
    const onSkip = (): boolean => has(`${SKIP}.con-hydro__bonus-action--focused`);
    for (let i = 0; i < 4 && onSkip() !== (answer === 'skip'); i++) {
      await press(live, answer === 'skip' ? 'ArrowRight' : 'ArrowLeft', 400);
    }
    expect(onSkip(), `the cursor is on «${answer}» · ${told(live)}`).to.equal(answer === 'skip');
  }

  /** One answer, by its key, to its end: the server has moved on from this offer. */
  async function answer(live: ConsoleBottle, what: 'take' | 'skip'): Promise<void> {
    const before = {asked: asked(live).promptId, posts: posts(live), at: position(live) ?? 0};
    await focusOn(live, what);
    const echo = await press(live, 'Enter', 500);
    expect(posts(live), `the press is sent («${echo}») · ${told(live)}`).to.equal(before.posts + 1);
    expect(await live.until(() => !busy(live) && asked(live).promptId !== before.asked, 60_000, 100),
      `the answer is in · ${told(live)}`).to.equal(true);
    expect(position(live), `the marker · ${told(live)}`).to.equal(before.at + (what === 'take' ? 1 : 0));
  }

  async function nothingIsFiled(live: ConsoleBottle): Promise<void> {
    await live.advance(JUDGED_MS);
    expect(filed(live), `nothing is filed · ${told(live)}`).to.deep.equal([]);
  }

  for (const what of ['take', 'skip'] as const) {
    it(`THE CONTROL: one offer, «${what}»`, async () => {
      const live = await standOnTheOffer(1);
      await answer(live, what);
      expect(asked(live).offer, `no offer is left · ${told(live)}`).to.equal(false);
      await nothingIsFiled(live);
    });

    it(`TWO OFFERS IN A ROW: the first is skipped, and the second takes «${what}»`, async () => {
      const live = await standOnTheOffer(2);
      await answer(live, 'skip');
      expect(asked(live).offer, `the second offer is asked · ${told(live)}`).to.equal(true);
      expect(await live.until(() => has(SKIP), 10_000), `it stands · ${told(live)}`).to.equal(true);
      await live.advance(2_000);
      await answer(live, what);
      expect(asked(live).offer, `no offer is left · ${told(live)}`).to.equal(false);
      await nothingIsFiled(live);
    });
  }

  const UNMADE: ReadonlyArray<WireFault> = ['network', 'error500', 'refused', 'stale', 'silent'];
  for (const what of ['skip', 'take'] as const) {
    // NOT COVERED: «take» × silent. Both answers come back, but a net of the MOVE's own gives up long before the minute
    // the wire waits (`hydro-flow-stuck` rolls the move back while its answer may still come): another defect, still open.
    for (const fault of what === 'skip' ? UNMADE : UNMADE.filter((f) => f !== 'silent')) {
      it(`«${what}» did not land (${fault}): the same offer stands, and it takes both answers again`, async () => {
        const live = await standOnTheOffer(1);
        const before = {asked: asked(live).promptId, at: position(live)};
        await focusOn(live, what);
        armFault(live, fault, 'submit');
        await press(live, 'Enter', 1_000);
        expect(live.wire.faulted.map((f) => f.fault), `the answer took the fault · ${told(live)}`).to.deep.equal([fault]);
        expect(await live.until(() => !busy(live), 90_000, 250), `the submit is over · ${told(live)}`).to.equal(true);
        await live.advance(2_000);
        // (A refusal and a lost request raise the alert: it takes the pad until its OK.)
        for (let i = 0; i < 3 && /OK/.test(live.bar()); i++) {
          await press(live, 'Enter', 1_500);
        }
        expect({...asked(live), at: position(live)}, `the move is not made, the offer still stands · ${told(live)}`)
          .to.deep.equal({offer: true, promptId: before.asked, at: before.at});
        await nothingIsFiled(live);
        expect(await live.until(() => has(SKIP), 10_000), `the offer is on the screen · ${told(live)}`).to.equal(true);
        await focusOn(live, what === 'skip' ? 'take' : 'skip'); // (neither answer is dead: the cursor reaches both…)
        await answer(live, what); // (…and the one that was lost goes out)
        await nothingIsFiled(live);
      });
    }
  }

  for (const what of ['skip', 'take'] as const) {
    it(`LENT (another answer is on its way): «${what}» is named as waited out, changes nothing, and the next press is sent`, async () => {
      const live = await standOnTheOffer(1);
      await focusOn(live, what);
      const before = posts(live);
      // (The funnel's own check, lent. It reads nothing of the page: the page's own reading of it would ask it again.
      // From «free» on it says free; the test makes one more press, and the funnel itself still takes one at a time.)
      let free = false;
      live.pageModules.pressUnwind.pressesCanBeMade(() => free);
      expect(await live.press('Enter'), `who took the press · ${told(live)}`).to.include('answer-on-its-way');
      expect(posts(live), `nothing is sent · ${told(live)}`).to.equal(before);
      free = true;
      await live.advance(1_500);
      await answer(live, what);
      await nothingIsFiled(live);
    });
  }
});
