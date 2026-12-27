import {expect} from 'chai';
import {Color} from '@/common/Color';
import {CardName} from '@/common/cards/CardName';
import {CardResource} from '@/common/CardResource';
import {PartyName} from '@/common/turmoil/PartyName';
import {ParliamentPhaseSummaryModel} from '@/common/models/ParliamentModel';
import {
  BandChip, BandContext, BandRewardReading, bandRewardTakes, BandSitting, BandSupport, parliamentBandLine,
} from '@/client/console/parliament/parliamentBand';

/*
 * ЛЕНТА ЧТЕНИЯ («Заседание v5» §1–2) — the middle zone's upper strip, as DATA.
 *
 * The band exists in every mode and never disappears, so the model NEVER returns `undefined`: an empty
 * table still reads. Its one job is to say WHY what is on the table is happening — so what an object
 * already says itself (the enacted card's printed effect, a tile's own support word, the marker's step)
 * must not be repeated here, and there is no prose in it at all.
 */
const AQUIFER = 'RDX_GREENS_AQUIFER_CONTEST';
const ARCHITECTURE = 'RDX_MARS_ARCHITECTURE_AWARD';
const BLUE = 'blue' as Color;
const RED = 'red' as Color;

function summary(over: Partial<ParliamentPhaseSummaryModel> = {}): ParliamentPhaseSummaryModel {
  return {
    generation: 3,
    final: false,
    winner: {instance: `${AQUIFER}#0`, resolution: AQUIFER, party: PartyName.GREENS, votes: 4, player: BLUE, slot: 0},
    agenda: {player: BLUE, from: 1, to: 2},
    support: [],
    enacted: {instance: `${AQUIFER}#0`, resolution: AQUIFER, party: PartyName.GREENS},
    refreshed: [],
    lobbyRefilled: [],
    ...over,
  } as ParliamentPhaseSummaryModel;
}

const NO_REWARD: BandRewardReading = {yields: [], reactions: [], skips: []};

function sitting(over: Partial<BandSitting> = {}): BandSitting {
  return {
    stage: 'verdict',
    rewardStep: 'reading',
    beat: '',
    supportWave: '',
    generation: 3,
    summary: summary(),
    reward: NO_REWARD,
    ...over,
  };
}

function line(over: Partial<BandSitting> | undefined, standing: BandContext['standing'] = {votes: 0}) {
  return parliamentBandLine({...(over === undefined ? {} : {sitting: sitting(over)}), standing});
}

const kinds = (chips: ReadonlyArray<BandChip>): Array<string> => chips.map((c) => c.kind);

describe('parliamentBand — the reading band says the REASON, in objects', () => {
  describe('ОБЗОР — the table as it stands', () => {
    it('names the resolution that is being enacted and who would be the winner of the vote', () => {
      const band = line(undefined, {resolution: {resolution: ARCHITECTURE, party: PartyName.MARS}, player: RED, votes: 3});
      expect(band.kicker).eq('Parliament overview');
      expect(band.committed, 'nothing has been decided: the accent is pre-commit').eq(false);
      expect(kinds(band.chips)).deep.eq(['label', 'resolution', 'label', 'player']);
    });
    it('an UNTOUCHED vote says so instead of naming a winner nobody earned', () => {
      const band = line(undefined, {resolution: {resolution: ARCHITECTURE, party: PartyName.MARS}, votes: 0});
      expect(kinds(band.chips)).deep.eq(['label', 'resolution', 'label']);
      expect((band.chips[2] as {key: string}).key).eq('No delegates on the table');
    });
    it('an EMPTY voting area still has a line — the band never disappears', () => {
      const band = line(undefined, {votes: 0});
      expect(band.chips.length).eq(1);
      expect((band.chips[0] as {key: string}).key).eq('No resolution is up for a vote');
    });
  });

  describe('ВЕРДИКТ — the winner of the vote BY NAME, before the marker moves', () => {
    it('names the resolution, its delegates, the winning PLAYER and that they take an Agenda step', () => {
      const band = line({stage: 'verdict'});
      expect(band.kicker).eq('Verdict');
      expect(kinds(band.chips)).deep.eq(['resolution', 'count', 'label', 'player', 'label']);
      // The Agenda step is stated at the VERDICT — v4 moved the marker with nothing saying why.
      expect((band.chips[4] as {key: string}).key).eq('+1 Career step');
      expect(band.committed, 'gate 1 stands before anything changes').eq(false);
    });
    it('the NEUTRAL player advances nothing, so nothing is claimed — the chip is the RULE, not the record', () => {
      // At gate 1 the server has not run the Agenda step yet (`summary.agenda` is undefined for every
      // verdict): a chip conditioned on the record would be absent exactly where it is needed.
      const seat = line({stage: 'verdict', summary: summary({agenda: undefined})});
      expect(kinds(seat.chips)).deep.eq(['resolution', 'count', 'label', 'player', 'label']);
      const neutral = line({stage: 'verdict', summary: summary({winner: {...summary().winner, player: 'neutral'}, agenda: undefined})});
      expect(kinds(neutral.chips)).deep.eq(['resolution', 'count', 'label', 'player']);
    });
    it('a broken TIE names the rule that broke it — and nobody is listed as «still reading» (the soft gates: nobody waits for that)', () => {
      const band = line({
        stage: 'verdict',
        rewardStep: 'received',
        summary: summary({winner: {...summary().winner, tieBreak: 'slot-priority'}}),
      });
      expect(kinds(band.chips)).deep.eq(['resolution', 'count', 'label', 'player', 'label', 'label']);
      expect((band.chips[5] as {key: string}).key).eq('Tie broken by the slot order');
    });
  });

  describe('КАРЬЕРА — a card walk of the Agenda track (TR04), one chip per LANDED step', () => {
    it('reads the seat and the steps as they land — nothing before the first landing, the chips growing in the order of the walk', () => {
      const none = parliamentBandLine({standing: {votes: 0}, walk: {player: BLUE, landed: []}});
      expect(none.kicker).eq('Agenda track');
      expect(none.committed, 'the play is made — the record is the answer').is.true;
      expect(kinds(none.chips)).deep.eq(['player']);
      const one = parliamentBandLine({standing: {votes: 0}, walk: {player: BLUE, landed: [{to: 2, bonus: 'tr'}]}});
      expect(kinds(one.chips)).deep.eq(['player', 'agenda']);
      expect(one.chips[1]).deep.eq({kind: 'agenda', to: 2, bonus: 'tr'});
      const two = parliamentBandLine({standing: {votes: 0}, walk: {player: BLUE, landed: [{to: 2, bonus: 'tr'}, {to: 3, level: 2}]}});
      expect(kinds(two.chips)).deep.eq(['player', 'agenda', 'agenda']);
      expect(two.chips[2], 'an influence step is the glyph with its level — never a bare ordinal (law 14)').deep.eq({kind: 'agenda', to: 3, level: 2});
      expect(new Set([none.key, one.key, two.key]).size,
        'the line stands for the whole walk — a landing grows a chip, never re-crossfades the line (PL-119)').eq(1);
    });
    it('TR76 — the play took the CHAIR first: «КРЕСЛО» with the line of the quest «[вы] · делегат возвращается в резерв · [X]», then «КАРЬЕРА» growing its steps — one crossfade between', () => {
      const seat = parliamentBandLine({standing: {votes: 0}, walk: {player: BLUE, seat: {from: RED, beat: 'seat'}, landed: []}});
      expect(seat.kicker).eq('Seat');
      expect(seat.chips).deep.eq([
        {kind: 'player', player: BLUE}, {kind: 'label', key: 'The delegate returns to the reserve', tone: 'quiet'}, {kind: 'player', player: RED},
      ]);
      const walked = parliamentBandLine({standing: {votes: 0}, walk: {player: BLUE, seat: {from: RED, beat: 'walk'}, landed: [{to: 2, bonus: 'tr'}]}});
      expect(walked.kicker).eq('Agenda track');
      expect(walked.chips[3]).deep.eq({kind: 'agenda', to: 2, bonus: 'tr'});
      expect(seat.key, 'the beat change crossfades the line once').not.eq(walked.key);
    });
    it('«ДЕЛЕГАТЫ» (TR31) outranks the overview the same way: the neutral cube, the landed votes, the read areas, the count', () => {
      const rally = parliamentBandLine({standing: {votes: 2, player: RED, resolution: {resolution: ARCHITECTURE, party: PartyName.MARS}}, rally: {votes: [{resolution: ARCHITECTURE, party: PartyName.MARS}], support: [{party: PartyName.REDS, gained: 0, limit: 'supply'}], counted: 11}});
      expect(rally.kicker).eq('Neutral delegates');
      expect(rally.kickerShort, 'the head of a line of five chips has a short word').eq('Delegates');
      expect(rally.committed).is.true;
      expect(rally.chips).deep.eq([
        {kind: 'player', player: 'neutral'},
        {kind: 'resolution', resolution: ARCHITECTURE, party: PartyName.MARS},
        {kind: 'party', party: PartyName.REDS},
        {kind: 'label', key: 'no neutral delegates left', tone: 'quiet'},
        {kind: 'count', key: 'in use', amount: 11, id: 'rally'},
      ]);
    });

    it('outranks the overview and the quest (a walk is never live during either)', () => {
      const walk = parliamentBandLine({standing: {votes: 2, player: RED, resolution: {resolution: ARCHITECTURE, party: PartyName.MARS}}, quest: {beat: 'task', player: RED}, walk: {player: BLUE, landed: []}});
      expect(walk.kicker).eq('Agenda track');
    });
  });

  describe('САНКЦИИ — the support-area mode (TR12): the plaque under the cursor and what leaves it', () => {
    const support = (over: Partial<BandSupport>): BandSupport => ({stage: 'Sanctions', party: PartyName.MARS, leaving: 3, available: true, committed: false, ...over});

    it('a candidate: «[emblem] [cube] −3» under the stage\'s own kicker, cyan until A, amber past it', () => {
      const open = parliamentBandLine({standing: {votes: 0}, support: support({})});
      expect(open.kicker).eq('Sanctions');
      expect(open.chips).deep.eq([{kind: 'supportDelta', party: PartyName.MARS, amount: 3}]);
      expect(open.committed).is.false;
      const pressed = parliamentBandLine({standing: {votes: 0}, support: support({committed: true})});
      expect(pressed.committed).is.true;
      expect(pressed.key, 'the commit crossfades the line once').not.eq(open.key);
    });

    it('a refused area: the party and its ONE reason in the quiet register — never a «−0»', () => {
      const refused = parliamentBandLine({standing: {votes: 0}, support: support({party: PartyName.REDS, leaving: 0, available: false, reason: 'The support area is empty'})});
      expect(refused.chips).deep.eq([{kind: 'party', party: PartyName.REDS}, {kind: 'label', key: 'The support area is empty', tone: 'quiet'}]);
    });

    it('the walk that follows it in the same flow outranks it — the step is then the beat on the table', () => {
      const both = parliamentBandLine({standing: {votes: 0}, support: support({committed: true}), walk: {player: BLUE, landed: []}});
      expect(both.kicker).eq('Agenda track');
    });
  });

  describe('ПОВЕСТКА · ПОДДЕРЖКА · ПРИНЯТИЕ — one line per beat of the enactment', () => {
    it('the AGENDA beat says whose step it is and what the step gave', () => {
      const band = line({stage: 'enact', beat: 'agenda', summary: summary({agenda: {player: BLUE, from: 1, to: 4, bonus: 'tr'}})});
      expect(band.kicker).eq('Agenda track');
      expect(kinds(band.chips)).deep.eq(['player', 'agenda']);
      expect(band.chips[1]).deep.eq({kind: 'agenda', to: 4, bonus: 'tr'});
    });
    it('the SUPPORT beat states the rule of the wave now playing — never both rules at once', () => {
      const absent = line({stage: 'enact', beat: 'support', supportWave: 'absent'});
      const lost = line({stage: 'enact', beat: 'support', supportWave: 'lost'});
      expect(absent.kicker).eq('Popular support');
      expect((absent.chips[0] as {key: string}).key).eq('Not in the vote');
      expect((lost.chips[0] as {key: string}).key).eq('Unenacted resolutions');
      // v8 Р2: the rule wears the seals' own roll-call mark, and the gain is the cube itself — no sentence.
      expect(kinds(lost.chips)).deep.eq(['supportWave', 'neutralGain']);
      expect(lost.chips[0]).deep.include({wave: 'lost'});
      expect(absent.chips[0]).deep.include({wave: 'absent'});
      expect(absent.key, 'the two waves are two lines: the crossfade fires between them').not.eq(lost.key);
    });
    it('at REST the enactment names the law that now stands and the party that rules by it', () => {
      const band = line({stage: 'enact'});
      expect(band.kicker).eq('Enactment');
      expect(kinds(band.chips)).deep.eq(['resolution', 'label', 'party']);
      expect(band.committed, 'past the commit boundary the accent is amber').eq(true);
    });
    it('the enactment\'s TAIL (TR62): a card answering the change of power — which card, how many cards, which party came to power', () => {
      const band = line({stage: 'enact', rulingDraw: {card: CardName.THARSIS_ALLIANCE, party: PartyName.MARS, count: 1}});
      expect(band.kicker, 'still the enactment\'s line — the tail of its tact').eq('Enactment');
      expect(kinds(band.chips)).deep.eq(['label', 'count', 'party', 'label']);
      expect(band.chips[0]).deep.eq({kind: 'label', key: CardName.THARSIS_ALLIANCE, tone: 'accent'});
      expect(band.chips[1]).deep.eq({kind: 'count', key: 'Cards', amount: 1});
      expect(band.key, 'its own line: the crossfade fires into it and out of it').not.eq(line({stage: 'enact'}).key);
      // TR63: a RATING answer reads its own count («РТ 1»), never «Карты».
      const rating = line({stage: 'enact', rulingDraw: {card: CardName.EDEN_ALLIANCE, party: PartyName.GREENS, tr: 1}});
      expect(rating.chips[1]).deep.eq({kind: 'count', key: 'TR', amount: 1});
      // TR64: a PRODUCTION answer reads its own count («Производство М€ 2»).
      const production = line({stage: 'enact', rulingDraw: {card: CardName.PROMETHEAN_ALLIANCE, party: PartyName.SCIENTISTS, production: 2}});
      expect(production.chips[1]).deep.eq({kind: 'count', key: 'M€ production', amount: 2});
      // …and only at rest: a beat of the enactment still playing keeps its own line.
      expect(line({stage: 'enact', beat: 'support', supportWave: 'absent', rulingDraw: {card: CardName.THARSIS_ALLIANCE, party: PartyName.MARS, count: 1}}).kicker).eq('Popular support');
    });
  });

  describe('НАГРАДА — the payout formula whole, while the chips fly', () => {
    it('prints the yields, the ruling party\'s answer and a SKIP with its reason (never a silent loss)', () => {
      const band = line({
        stage: 'reward',
        rewardStep: 'received',
        reward: {
          yields: [{context: 'applied', effect: {id: 'x', unit: {kind: 'cards'}, perInfluence: 1, recipient: 'each'}} as never],
          reactions: [{party: PartyName.GREENS, amount: 1}],
          skips: [{id: 's', title: 'Skipped: cards', reason: 'The deck is empty'}],
          state: 'Received',
        },
      });
      expect(band.kicker).eq('Your reward');
      expect(kinds(band.chips)).deep.eq(['yield', 'reaction', 'skip']);
    });
    /*
     * THE WINNER'S PART IS ANOTHER SEAT'S and this seat has nothing of its own (a skip at most) — a MarsBot's
     * ★ ocean read by the spectator (docs/TURMOIL_REDUX_MARSBOT.md §8.6): the line is the WINNER'S reward, the
     * tile leads it, the seat's own skip still names itself after it, and it never calls itself «ваша награда».
     */
    it('a winner elsewhere with no part of this seat\'s own — the winner\'s line, the tile first, never «ваша награда»', () => {
      const band = line({
        stage: 'reward', rewardStep: 'received',
        reward: {
          yields: [{context: 'applied', amount: 0, skipped: 'No influence', effect: {id: 'x', unit: {kind: 'cardResource', resource: 'animals'}, perInfluence: 1, recipient: 'each'}} as never],
          reactions: [], skips: [], tile: 'ocean', winnerElsewhere: true,
        },
      });
      expect(band.kicker).eq('Reward for the winner of the vote');
      expect(kinds(band.chips)).deep.eq(['tile', 'yield']);
      // …and with a part of the seat's own the same tile rides the seat's line, after its own part.
      const own = line({
        stage: 'reward', rewardStep: 'received',
        reward: {yields: [{context: 'applied', amount: 2, effect: {id: 'x', unit: {kind: 'cardResource', resource: 'animals'}, perInfluence: 1, recipient: 'each'}} as never], reactions: [], skips: [], tile: 'ocean'},
      });
      expect(own.kicker).eq('Your reward');
      expect(kinds(own.chips)).deep.eq(['yield', 'tile']);
    });
    /*
     * A CUT IS NOT A REWARD (Plant Ban, RX25): the band's kicker names what LEAVES. Decided by the
     * DECLARATION the readings carry, never by a record's sign — the line stands before the first
     * chip has left the rail.
     */
    it('a part that TAKES renames the line — «что вы теряете», never «ваша награда»', () => {
      const cut = {id: 'plants', unit: {kind: 'stock', resource: 'plants'}, base: 2, perInfluence: 1,
        level: {total: {kind: 'stock', resource: 'plants'}, direction: 'down'}, recipient: 'each'};
      const band = line({
        stage: 'reward', rewardStep: 'received',
        reward: {yields: [{context: 'applied', amount: 3, effect: cut} as never], reactions: [], skips: []},
      });
      expect(band.kicker).eq('What you lose');
      expect(bandRewardTakes([{context: 'applied', effect: cut} as never])).is.true;
      // …and a payout of the very same shape keeps the reward's word: the direction is the only difference.
      const topUp = {...cut, level: {total: {kind: 'cards'}, direction: 'up'}};
      expect(bandRewardTakes([{context: 'applied', effect: topUp} as never])).is.false;
      expect(bandRewardTakes([]), 'a line with no reading of its own is not a loss').is.false;
    });
    it('a QUIET resolution names what remains instead — and never the card\'s own wording (the government prints that)', () => {
      const band = line({stage: 'reward', rewardStep: 'received', reward: {...NO_REWARD, quiet: {kicker: 'Resolution action', kind: 'action'}}});
      expect(kinds(band.chips)).deep.eq(['label', 'label']);
      expect((band.chips[0] as {key: string}).key).eq('Resolution action');
      expect((band.chips[1] as {key: string}).key).eq('Available in Card actions');
    });
    /*
     * THE PLANET IS A MEMBER OF THE SAME LINE (Gas Export, RX12) — after the
     * seat's own part, in the card's own order, and with «nobody gets the TR»
     * carried on the chip itself: that is the one thing the scales cannot say.
     */
    it('the WORLD’s own moves ride the reward line, after the seat’s part', () => {
      const band = line({
        stage: 'reward',
        rewardStep: 'received',
        reward: {
          yields: [{context: 'applied', effect: {id: 'x', unit: {kind: 'cards'}, perInfluence: 1, recipient: 'each'}} as never],
          reactions: [],
          skips: [],
          world: [
            {parameter: 'oxygen', before: 5, after: 4, steps: -1, unrewarded: true},
            {parameter: 'venus', before: 10, after: 14, steps: 2, unrewarded: true},
          ],
        },
      });
      expect(kinds(band.chips)).deep.eq(['yield', 'world', 'world']);
      expect(band.chips[1]).deep.include({kind: 'world', parameter: 'oxygen', before: 5, after: 4, steps: -1, unrewarded: true});
      expect(band.chips[2]).deep.include({kind: 'world', parameter: 'venus', steps: 2});
    });
    /*
     * THE COLONY TABLE IS A MEMBER OF THE SAME LINE TOO (Unity Budget, RX29) —
     * the declared steps and a member per tile, a tile at the end of its
     * track named on its own member; a table with no tile carries its reason.
     */
    it('the COLONY TABLE’s own move rides the reward line after the seat’s part — one chip, every tile inside it', () => {
      const band = line({
        stage: 'reward', rewardStep: 'received',
        reward: {...NO_REWARD, yields: [{context: 'applied', effect: {id: 'x', unit: {kind: 'stock', resource: 'megacredits'}, perInfluence: 1, recipient: 'each'}} as never],
          tracks: {steps: 2, tiles: [
            {colony: 'Luna' as never, before: 3, after: 5, steps: 2, atMax: false},
            {colony: 'Io' as never, before: 6, after: 6, steps: 0, atMax: true},
          ]}},
      });
      expect(kinds(band.chips)).deep.eq(['yield', 'tracks']);
      expect(band.chips[1]).deep.include({kind: 'tracks', steps: 2});
      expect((band.chips[1] as {tiles: ReadonlyArray<{colony: string, atMax: boolean}>}).tiles.map((t) => `${t.colony}:${t.atMax}`)).deep.eq(['Luna:false', 'Io:true']);
      const skipped = line({stage: 'reward', rewardStep: 'received', reward: {...NO_REWARD, tracks: {steps: 2, tiles: [], skipped: 'No colony tile is in play'}}});
      expect(kinds(skipped.chips)).deep.eq(['tracks']);
      expect(skipped.chips[0]).deep.include({skipped: 'No colony tile is in play'});
      expect(skipped.key).not.eq(band.key);
    });
    it('a world move that could NOT happen carries its reason on the same chip', () => {
      const band = line({
        stage: 'reward', rewardStep: 'received',
        reward: {...NO_REWARD, world: [{parameter: 'oxygen', before: 14, after: 14, steps: 0, unrewarded: true, skipped: 'Oxygen is at its maximum — it is not reduced'}]},
      });
      expect(kinds(band.chips)).deep.eq(['world']);
      expect(band.chips[0]).deep.include({skipped: 'Oxygen is at its maximum — it is not reduced'});
    });
    /*
     * A TILE GRANTED BY THRESHOLD (Skyscrapers, RX20) is its own member of the
     * line — after the winner's tile, before the planet — for a tier OWED or
     * PLACED; a seat the rule passed over reads its skip chip instead (the band
     * component withholds the grant for a skipped record).
     */
    it('a tile granted by threshold rides the reward line as its own chip, in the tile\'s place', () => {
      const band = line({stage: 'reward', rewardStep: 'placement', reward: {...NO_REWARD, grant: 'city'}});
      expect(kinds(band.chips)).deep.eq(['grant']);
      expect(band.chips[0]).deep.eq({kind: 'grant', tile: 'city'});
      expect(band.key, 'the grant is part of the line\'s identity').not.eq(line({stage: 'reward', rewardStep: 'placement'}).key);
      const withWorld = line({stage: 'reward', rewardStep: 'received', reward: {...NO_REWARD, tile: 'greenery', grant: 'city', world: [{parameter: 'oxygen', before: 5, after: 6, steps: 1, unrewarded: false}]}});
      expect(kinds(withWorld.chips)).deep.eq(['tile', 'grant', 'world']);
    });
    it('a wait on ANOTHER seat (the law asks it — the one honest wait of a sitting) is the line, and a seat with nothing at all still reads', () => {
      expect(kinds(line({stage: 'reward', reward: {...NO_REWARD, waitingFor: RED}}).chips)).deep.eq(['asking']);
      // …and it says WHAT the asked seat answers (by its input type) and what the wait means for THIS seat (the soft gates).
      expect(line({stage: 'reward', reward: {...NO_REWARD, waitingFor: RED, waitingInput: 'card', waitingViewer: 'done'}}).chips[0])
        .deep.eq({kind: 'asking', seats: [RED], what: 'Choosing cards', viewer: 'done', lead: true});
      expect(line({stage: 'reward', reward: {...NO_REWARD, waitingFor: RED, waitingInput: 'space', waitingViewer: 'ahead'}}).chips[0])
        .deep.eq({kind: 'asking', seats: [RED], what: 'Tile placement', viewer: 'ahead', lead: true});
      expect(line({stage: 'reward', reward: {...NO_REWARD, waitingFor: RED, waitingInput: 'payment'}}).chips[0], 'an input with no word names none')
        .deep.eq({kind: 'asking', seats: [RED], lead: true});
    });
    it('THE WAIT TAKES THE LINE once the payout has landed — beside flying chips it rides after them', () => {
      const yields = [{context: 'applied', amount: 2, effect: {id: 'x', unit: {kind: 'cards'}, perInfluence: 1, recipient: 'each'}} as never];
      const flying = line({stage: 'reward', reward: {...NO_REWARD, yields, state: 'This payout', waitingFor: RED, waitingInput: 'card', waitingViewer: 'done'}});
      expect(kinds(flying.chips), 'the wave still flies: the formula, then the wait').deep.eq(['yield', 'asking']);
      expect(flying.kicker).eq('Your reward');
      const landed = line({stage: 'reward', reward: {...NO_REWARD, yields, state: 'Received', waitingFor: RED, waitingInput: 'card', waitingViewer: 'done'}});
      expect(landed.kicker, 'the kicker says the wait').eq('Waiting for the other seats');
      expect(landed.chips).deep.eq([{kind: 'asking', seats: [RED], what: 'Choosing cards', viewer: 'done', lead: true}]);
      expect(landed.key, 'a line of its own — the band crossfades to it').not.eq(flying.key);
      // …but never over a RECEIPT being read (the winner's tile back from the board): «получено» is read first.
      const reading = line({stage: 'reward', reward: {...NO_REWARD, yields, state: 'Received', waitingFor: RED, receiptRead: true}});
      expect(reading.kicker).eq('Your reward');
      expect(kinds(reading.chips)).deep.eq(['yield', 'asking']);
      const empty = line({stage: 'reward', rewardStep: 'received'});
      expect((empty.chips[0] as {key: string}).key).eq('Your record is in');
    });
  });

  describe('ОБНОВЛЕНИЕ · ИТОГИ', () => {
    it('on the RENEWAL page with no event playing, the band states the renewal\'s own rule', () => {
      const band = line({stage: 'renewal'});
      expect(band.kicker).eq('Renewal');
      expect((band.chips[0] as {key: string}).key).eq('Popular support becomes votes');
    });
    it('while an EVENT of the journal plays, the band says what happens on the table — the objects and the reason, one line per event', () => {
      const leave = line({stage: 'renewal', renewal: {index: 0, kind: 'leave', resolution: 'RDX_B', party: PartyName.REDS, returned: [{owner: RED, count: 1}]}});
      expect(leave.kicker).eq('Renewal');
      expect(kinds(leave.chips)).deep.eq(['label', 'resolution', 'label', 'player']);
      expect((leave.chips[0] as {key: string}).key).eq('Leaves the table');
      const reshuffle = line({stage: 'renewal', renewal: {index: 2, kind: 'reshuffle', count: 2}});
      expect((reshuffle.chips[0] as {key: string}).key).eq('The deck is empty');
      const reject = line({stage: 'renewal', renewal: {index: 3, kind: 'reject', resolution: 'RDX_C', party: PartyName.GREENS, reason: 'party-enacted'}});
      expect(kinds(reject.chips)).deep.eq(['label', 'resolution', 'label']);
      expect((reject.chips[2] as {key: string}).key).eq('its party rules — back to the discard');
      expect((line({stage: 'renewal', renewal: {index: 3, kind: 'reject', resolution: 'RDX_C', party: PartyName.GREENS, reason: 'party-in-area'}}).chips[2] as {key: string}).key)
        .eq('its party is already on the table — back to the discard');
      const deal = line({stage: 'renewal', renewal: {index: 4, kind: 'deal', resolution: 'RDX_B', party: PartyName.REDS}});
      expect(kinds(deal.chips)).deep.eq(['label', 'resolution']);
      const support = line({stage: 'renewal', renewal: {index: 5, kind: 'support', party: PartyName.REDS, count: 2}});
      expect(kinds(support.chips)).deep.eq(['party', 'label', 'count']);
      expect(support.chips[2]).deep.eq({kind: 'count', key: 'Delegates', amount: 2});
      const empty = line({stage: 'renewal', renewal: {index: 6, kind: 'empty'}});
      expect((empty.chips[1] as {key: string}).key).eq('The deck has no resolution of another party');
      const lobby = line({stage: 'renewal', renewal: {index: 7, kind: 'lobby', player: BLUE}});
      expect(kinds(lobby.chips)).deep.eq(['label', 'player']);
      // A CARD ANSWERED A LEAVE (TR02 Political Science): the seat, the resource under its own word, the card by name — no prose.
      const cardEffect = line({stage: 'renewal', renewal: {index: 1, kind: 'card-effect', player: BLUE, card: CardName.POLITICAL_SCIENCE, resource: CardResource.DATA, count: 2}});
      expect(kinds(cardEffect.chips)).deep.eq(['player', 'count', 'label']);
      expect(cardEffect.chips[1]).deep.eq({kind: 'count', key: 'Data', amount: 2});
      expect((cardEffect.chips[2] as {key: string}).key).eq('Political Science');
      // Every event is its own line: the crossfade fires per event, never within one.
      expect(new Set([leave, reshuffle, reject, deal, support, empty, lobby, cardEffect].map((l) => l.key)).size).eq(8);
      expect(line({stage: 'renewal', renewal: {index: 0, kind: 'leave', resolution: 'RDX_B', party: PartyName.REDS}}).key).eq(leave.key);
    });
    it('the FINAL phase has no renewal page at all — its results line is the heading, nothing renews', () => {
      const band = line({stage: 'results', summary: summary({final: true})});
      expect(band.kicker).eq('Results');
      expect(band.chips[0]).deep.eq({kind: 'count', key: 'Generation', amount: 3});
    });
    it('the revealed panel gets its heading from the band: the generation, once', () => {
      const band = line({stage: 'results'});
      expect(band.kicker).eq('Results');
      expect(band.chips[0]).deep.eq({kind: 'count', key: 'Generation', amount: 3});
    });
  });

  it('a line is IDENTIFIED by its own key — the crossfade fires exactly when the content changes', () => {
    const a = line({stage: 'enact'});
    const b = line({stage: 'enact'});
    expect(a.key, 'the same beat is the same line: nothing animates').eq(b.key);
    expect(line({stage: 'reward', rewardStep: 'received'}).key).not.eq(a.key);
  });
});
