/*
 * A SURFACE ON ITS OUTGOING BEAT TAKES A PRESS BY THAT FACT, NEVER BY THE LADDER's ORDER (FREEZE ZERO, stage 2 ② — the
 * search pass on `f3ff215547`: `band:actionMenu · band-fallback:free>deckPick` on `scientific-breakthrough-bot`, seed
 * `fz-s1` three times and `fz1` once; these are that walk's own presses).
 *
 * The player confirms a card's action, keeps a card off the deck, and the pick is answered: its card flies home, the
 * bar says «Received», and the server asks the player's free turn already. The deck pick serves nothing then, and the
 * one function says so (`free`). The pad's band found no surface to name, and the press went where the old ladder's
 * order sent it: the fallback, whose row stage 2 brings to zero. The surface stands by a fact (`deckPickOutgoing`),
 * and that fact is asked where neither the function nor the stack names a surface that stands.
 *
 * Nothing the player gets changes: the beat swallows the press, as it did, so a committed move is never sent twice.
 * The control is what makes that safe: a beat whose cards never land is ended by its own ceiling, and the pad is the
 * player's again.
 */
import {expect} from 'chai';
import {bootBottle, BottleKey, ConsoleBottle, disposeLiveBottle} from './consoleBottle';
import {bottleServer} from './bottleNode';

describe('A PICK ON ITS WAY OUT takes the press as the beat it is', function() {
  // eslint-disable-next-line no-invalid-this
  this.timeout(600_000);
  let restoreRandom: (() => void) | undefined;

  beforeEach(() => {
    restoreRandom = bottleServer().seedProcessRandom(0.42);
  });
  afterEach(async () => {
    await disposeLiveBottle();
    restoreRandom?.();
  });

  const offers = (live: ConsoleBottle, key: BottleKey): string | undefined => live.offered().find((offer) => offer.key === key)?.label;
  const band = (live: ConsoleBottle): Record<string, number> => Object.assign({}, ...Object.entries(live.servingOwner()?.rows ?? {})
    .filter(([row]) => row.startsWith('band:')).map(([, verdicts]) => verdicts));
  const fellBack = (live: ConsoleBottle): Array<string> => Object.keys(band(live)).filter((verdict) => verdict.startsWith('band-fallback'));
  const asks = (live: ConsoleBottle): string => live.view()?.waitingFor?.type ?? 'nothing';

  /** A card's action taken, its card kept off the deck and answered: the picks fly home under the player's free turn. */
  async function standOnTheOutgoingPick(): Promise<ConsoleBottle> {
    const live = await bootBottle(await bottleServer().bootFixture('scientific-breakthrough-bot'));
    await live.advance(3_000);
    for (const key of ['Period', 'ArrowUp'] as const) {
      expect(await live.press(key)).to.equal('consumed');
      await live.advance(600);
    }
    expect(live.frames(), 'the card actions').to.deep.equal(['card-actions:browse']);
    await live.press('ArrowRight');
    await live.advance(300);
    await live.press('Enter');
    expect(await live.until(() => /Confirm action/.test(live.bar()), 3_000, 50), `the action's set-up — «${live.bar()}»`).to.equal(true);
    // (The walk's own rhythm: the set-up opens, the cursor goes up, and A confirms.)
    await live.advance(500);
    await live.press('ArrowUp');
    await live.advance(300);
    await live.press('Enter');
    expect(await live.until(() => asks(live) === 'card' && offers(live, 'Enter') === 'Select', 8_000, 50), `the deck pick — «${live.bar()}», ${asks(live)}`).to.equal(true);
    await live.advance(300);
    await live.press('Enter');
    expect(await live.until(() => asks(live) === 'or', 4_000, 16), `the pick is answered — «${live.bar()}»`).to.equal(true);
    await live.advance(150);
    expect(live.bar(), 'and its card is on its way').to.match(/Received/);
    return live;
  }

  it('answered, its cards in the air: every press is the beat\'s, by its own fact — and it does nothing', async () => {
    const live = await standOnTheOutgoingPick();
    const before = band(live);
    for (const key of ['KeyE', 'ArrowDown', 'Escape'] as const) {
      expect(await live.press(key), key).to.equal('consumed');
      expect(live.frames(), `${key}: nothing is left, nothing is opened`).to.deep.equal(['card-actions:browse']);
      expect(asks(live), key).to.equal('or');
      await live.advance(60);
    }
    expect(band(live)['band-above'] ?? 0, 'they were pressed over the beat').to.be.greaterThan(before['band-above'] ?? 0);
    expect(fellBack(live), 'the ladder\'s order chose nothing').to.deep.equal([]);
    expect(await live.until(() => !/Received/.test(live.bar()), 8_000, 50), 'the beat ends by itself').to.equal(true);
    expect(live.offered().length, `and the pad is the player's — «${live.bar()}»`).to.be.greaterThan(0);
  });

  it('control — a beat whose cards never land is ended by its own ceiling: the pad is the player\'s again', async () => {
    const live = await standOnTheOutgoingPick();
    expect(await live.until(() => !/Received/.test(live.bar()), 8_000, 50), 'the real beat ends first').to.equal(true);
    // THE CLASS, PLANTED: a committed pick still «clearing», and nothing in flight to end it.
    const pick = live.pageModules.consoleDeckPick.deckPickState;
    pick.committing = true;
    pick.phase = 'clearing';
    await live.advance(1_000);
    const stood = live.frames();
    expect(await live.press('Escape'), 'its press is swallowed').to.equal('consumed');
    expect(live.frames()).to.deep.equal(stood);
    const ended = await live.until(() => !pick.committing, 60_000, 250);
    expect(ended, 'the ceiling ends it').to.equal(true);
    expect(live.lines().some((line) => line.includes('[deck-pick]') && line.includes('outlived its ceiling')), 'and says so').to.equal(true);
    await live.advance(1_000);
    expect(live.offered().length, `the pad is the player's again — «${live.bar()}», frames ${live.frames().join(' > ')}`).to.be.greaterThan(0);
    // (…by its presses, not by the bar's words alone: the wheel opens, and the card actions under it.)
    expect(live.frames(), 'the board').to.deep.equal([]);
    for (const key of ['Period', 'ArrowUp'] as const) {
      expect(await live.press(key), key).to.equal('consumed');
      await live.advance(600);
    }
    expect(live.frames(), 'the presses work').to.deep.equal(['card-actions:browse']);
    expect(fellBack(live), 'and the ladder\'s order chose nothing').to.deep.equal([]);
  });
});
