import {expect} from 'chai';
import {unplayableReasonChip, unplayableReasonCompact, unplayableReasonEmblem, unplayableReasonLine, unplayableReasonText, reasonParts} from '@/client/components/handCards/unplayableReasonFormat';
import {Resource} from '@/common/Resource';
import {PartyName} from '@/common/turmoil/PartyName';
import {UnplayableReason} from '@/common/cards/UnplayableReason';
import {resolutionName} from '@/client/parliament/ClientParliamentManifest';

// Three real resolutions of the catalog (the client never imports a resolution module — the ids are data).
const AQUIFER_CONTEST_ID = 'RDX_GREENS_AQUIFER_CONTEST';
const ARCHITECTURE_AWARD_ID = 'RDX_MARS_ARCHITECTURE_AWARD';
const CENTRAL_POWER_GRID_ID = 'RDX_INDUSTRIALISTS_CENTRAL_POWER_GRID';

/**
 * THE COMPACT COUNTER FORM of an unplayable reason («<label> <now>/<bound>») —
 * the one-row status rails speak it, the fullscreen panel keeps the sentence.
 * A COUNT reason has a counter presentation only when its message is in the
 * label table; a message the table does not know keeps the full line (never a
 * bare number with no subject).
 */
/** The line, its joints read as plain spaces (`client/text/dots`: the line may break before a dot, never after it). */
const lineOf = (reason: UnplayableReason): string => unplayableReasonLine(reason).replace(/\u00a0/g, ' ');

describe('unplayableReasonFormat — the compact counter form', () => {
  it('«delegates on resolutions» (Turmoil Redux, TR02) reads as the parliament panel\'s own counter — «On resolutions 1/3»', () => {
    const reason: UnplayableReason = {type: 'count', message: 'Requires ${0} delegate(s) on resolutions', params: ['3'], current: 1, requirement: true};
    expect(unplayableReasonCompact(reason)).eq('On resolutions 1/3');
    expect(lineOf(reason)).eq('Requires 3 delegate(s) on resolutions · Now: 1');
  });

  it('a PRODUCTION reads WHICH one — «Income of steel 0/1» (a player of 500 steel read «Production 0/1» under a bare steel icon)', () => {
    const reason: UnplayableReason = {type: 'production', message: 'Requires ${0} production', params: ['1'], resource: Resource.STEEL, current: 0, requirement: true};
    expect(unplayableReasonCompact(reason)).eq('Income of steel 0/1');
    expect(unplayableReasonCompact({...reason, resource: undefined}), 'a reason that names none').eq('Production 0/1');
  });

  it('«tags of one type» (Turmoil Redux, TR01) reads as the tag counter — «Tags 7/10», never a tag name in place of the number', () => {
    const reason: UnplayableReason = {type: 'count', message: 'Requires ${0} tags of one type', params: ['10'], current: 7, requirement: true};
    expect(unplayableReasonCompact(reason)).eq('Tags 7/10');
    expect(lineOf(reason)).eq('Requires 10 tags of one type · Now: 7');
  });

  it('«influence» (Turmoil Redux, TR04) reads as one counter for the ceiling and the floor — «Influence 2/≤1» draws the ≤ off the template\'s «or less»', () => {
    const ceiling: UnplayableReason = {type: 'count', message: 'Requires influence ${0} or less', params: ['1'], current: 2, requirement: true};
    expect(unplayableReasonCompact(ceiling)).eq('Influence 2/≤1');
    expect(lineOf(ceiling)).eq('Requires influence 1 or less · Now: 2');
    const floor: UnplayableReason = {type: 'count', message: 'Requires ${0} influence', params: ['2'], current: 1, requirement: true};
    expect(unplayableReasonCompact(floor)).eq('Influence 1/2');
  });

  it('«generation» (Turmoil Redux, TR10) reads as one counter — the clock of the game against the printed floor, «Gen 2/4»', () => {
    const floor: UnplayableReason = {type: 'count', message: 'Requires generation ${0} or later', params: ['4'], current: 2, requirement: true};
    expect(unplayableReasonCompact(floor)).eq('Gen 2/4');
    expect(lineOf(floor)).eq('Requires generation 4 or later · Now: 2');
    const ceiling: UnplayableReason = {type: 'count', message: 'Requires generation ${0} or less', params: ['2'], current: 3, requirement: true};
    expect(unplayableReasonCompact(ceiling)).eq('Gen 3/≤2');
  });

  it('«cards with requirements played» (Turmoil Redux, TR68) reads as the GLYPH and the counter — «[card] 4/5»: the plate\'s own badge names the subject, the label never doubles it', () => {
    const floor: UnplayableReason = {type: 'count', message: 'Requires ${0} played cards with requirements', params: ['5'], current: 4, requirement: true};
    expect(unplayableReasonEmblem(floor)).eq('assets/misc/card-requirement.webp');
    expect(unplayableReasonCompact(floor)).eq('4/5');
    expect(unplayableReasonChip([floor])).deep.eq({emblem: 'assets/misc/card-requirement.webp', text: '4/5'});
    expect(lineOf(floor)).eq('Requires 5 played cards with requirements · Now: 4');
    const ceiling: UnplayableReason = {type: 'count', message: 'Requires ${0} or less played cards with requirements', params: ['2'], current: 3, requirement: true};
    expect(unplayableReasonCompact(ceiling)).eq('3/≤2');
  });

  /*
   * THE LEADERSHIP REQUIREMENT (Turmoil Redux — TR73 Political Alliance the first): on a rail the TWO-figure badge
   * and the counter («[two figures] 1/2»); the line names where the player leads, and for every other resolution how
   * many delegates are short, who leads it and how a tie falls — the server's numbers, the resolutions' own names.
   */
  it('«leadership» (TR73) reads as the two-figure badge and the counter; the line says WHERE', () => {
    const reason: UnplayableReason = {
      type: 'count', message: 'Requires leading ${0} resolution(s) at once', params: ['2'], current: 1, requirement: true,
      leadership: {
        leading: [{resolution: AQUIFER_CONTEST_ID}],
        trailing: [
          {resolution: ARCHITECTURE_AWARD_ID, short: 1, leader: {name: 'Rival', color: 'red'}, tie: 'theirs'},
          {resolution: CENTRAL_POWER_GRID_ID, short: 1, leader: 'neutral'},
        ],
      },
    };
    expect(unplayableReasonEmblem(reason)).eq('assets/misc/delegate-pair.svg');
    expect(unplayableReasonCompact(reason)).eq('1/2');
    expect(unplayableReasonChip([reason])).deep.eq({emblem: 'assets/misc/delegate-pair.svg', text: '1/2'});
    const q = (id: string) => '«' + resolutionName(id) + '»';
    expect(lineOf(reason)).eq(
      'Requires leading 2 resolution(s) at once · you lead: ' + q(AQUIFER_CONTEST_ID) +
      ' · ' + q(ARCHITECTURE_AWARD_ID) + ': delegates short 1 (leads: Rival; a tie is not enough — the rival\'s first delegate is earlier)' +
      ' · ' + q(CENTRAL_POWER_GRID_ID) + ': delegates short 1 (neutral delegates only)');
    const none: UnplayableReason = {...reason, current: 0, leadership: {leading: [], trailing: [{resolution: AQUIFER_CONTEST_ID, short: 1, tie: 'yours'}]}};
    expect(lineOf(none)).eq('Requires leading 2 resolution(s) at once · you lead no resolution · ' +
      q(AQUIFER_CONTEST_ID) + ': delegates short 1 (a tie is enough — your first delegate is earlier)');
  });

  /*
   * A NAMED PARTY REQUIREMENT (Turmoil Redux — TR15 the set's first): the party is read by its parliament name
   * (never the raw English param) and its EMBLEM on a rail; the line states both roads with their «now», and
   * a resolution that is not up for a vote is a CLOSED road — never «0 of 2».
   */
  describe('a PARTY requirement', () => {
    const base: UnplayableReason = {
      type: 'party', message: 'Requires ${0} to be ruling or ${1} of your delegates on the resolution of that party',
      params: [PartyName.MARS, '2'], party: PartyName.MARS, current: 1, requirement: true,
    };

    it('the rule speaks the parliament name for the party (the key, not the raw param)', () => {
      expect(unplayableReasonText(base)).eq('Requires party name: Mars First to be ruling or 2 of your delegates on the resolution of that party');
    });

    it('the line: «not ruling · your delegates on the resolution of that party: 1 of 2»', () => {
      expect(lineOf(base)).eq('party name: Mars First does not hold power · your delegates on the resolution of that party: 1 of 2');
    });

    it('the compact counter: «1/2», read with the party emblem', () => {
      expect(unplayableReasonCompact(base)).eq('1/2');
      expect(unplayableReasonEmblem(base)).eq('assets/parties/redux/mars-first.png');
    });

    it('the resolution of that party is not up for a vote: the CLOSED road is named, in the line and on the rail', () => {
      const off: UnplayableReason = {...base, current: 0, partyOffVote: true};
      expect(lineOf(off)).eq('party name: Mars First does not hold power · the resolution of that party is not up for a vote');
      expect(unplayableReasonCompact(off)).eq('Not in the vote');
    });

    it('the classic engine keeps its faceless line — no emblem, no counter', () => {
      const classic: UnplayableReason = {type: 'party', message: 'Requires a specific political situation', requirement: true};
      expect(unplayableReasonEmblem(classic)).eq(undefined);
      expect(unplayableReasonCompact(classic)).eq('Requires a specific political situation');
    });
  });

  /*
   * THE NAMED CHAIRMAN REQUIREMENT (Turmoil Redux — TR12 the set's first): the rule, then who holds the seat
   * now — on the rail, the chairman's badge and the holder's name.
   */
  describe('a CHAIRMAN requirement', () => {
    const held: UnplayableReason = {
      type: 'party', message: 'Requires you to be the chairman', chairmanNow: {name: 'Rival', color: 'red'}, requirement: true,
    };
    const vacant: UnplayableReason = {...held, chairmanNow: 'vacant'};

    it('the line: the rule · who holds the seat now', () => {
      expect(lineOf(held)).eq('Requires you to be the chairman · chairman now: Rival');
      expect(lineOf(vacant)).eq('Requires you to be the chairman · the chair is vacant');
    });

    it('the rail: THE CHAIR (the plate\'s own mark, T10) and the holder (or «vacant»)', () => {
      expect(unplayableReasonEmblem(held)).eq('assets/misc/chair.svg');
      expect(unplayableReasonCompact(held)).eq('Rival');
      expect(unplayableReasonCompact(vacant)).eq('Seat empty');
    });
  });

  it('the Hydronetwork precedent keeps its counter, and an unknown count message keeps the full line', () => {
    expect(unplayableReasonCompact({type: 'count', message: 'Requires ${0} step(s) advanced on the Hydronetwork', params: ['4'], current: 3})).eq('Hydronetwork 3/4');
    const unknown: UnplayableReason = {type: 'count', message: 'Not enough resources on this card', current: 2};
    expect(unplayableReasonCompact(unknown)).eq(unplayableReasonLine(unknown));
  });
});

describe('unplayableReasonFormat — the hand blocker chip of a NAMED reason (PL-479)', () => {
  const party: UnplayableReason = {
    type: 'party', message: 'Requires ${0} to be ruling or that you have ${1} delegates there',
    params: [PartyName.INDUSTRIALISTS, '2'], party: PartyName.INDUSTRIALISTS, current: 0, requirement: true,
  };

  it('a party reason first: the chip says what the verdict bar says — the emblem and «0/2», never «Политика»', () => {
    const chip = unplayableReasonChip([party]);
    expect(chip?.emblem).eq(unplayableReasonEmblem(party));
    expect(chip?.text).eq('0/2');
  });

  it('any other primary reason keeps the plain label (undefined) — even with a party reason behind it', () => {
    expect(unplayableReasonChip([{type: 'megacredits', message: 'Not enough M€'}, party])).is.undefined;
    expect(unplayableReasonChip([])).is.undefined;
  });
});

describe('a reason as the full page says it', () => {
  it('the rule, then each thing that is missing; a reason of two parts is a sentence and stays one', () => {
    expect(reasonParts('Lead two resolutions · you lead «A» · «B»: one short')).to.deep.eq(['Lead two resolutions', 'you lead «A»', '«B»: one short']);
    expect(reasonParts('Lead two resolutions ·\u00a0you lead «A»\u00a0· «B»: one short'), 'a dot tied by a no-break space is the same dot')
      .to.deep.eq(['Lead two resolutions', 'you lead «A»', '«B»: one short']);
    expect(reasonParts('Tags needed: 3 · Now: 1')).to.deep.eq(['Tags needed: 3 · Now: 1']);
    expect(reasonParts('Not your turn')).to.deep.eq(['Not your turn']);
  });
});
