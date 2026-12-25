import {expect} from 'chai';
import * as fs from 'fs';
import {ClientCard} from '../../src/common/cards/ClientCard';
import {CardInformation} from '../../src/common/cards/CardInformation';
import {deriveGraphicIds} from '../../src/common/cards/render/cardGraphicIds';
import {CardType} from '../../src/common/cards/CardType';
import {PREMIUM_SCOPE_MODULES, inPremiumScope} from '../../src/common/cards/premiumScope';

/*
 * CARD INFORMATION MODEL — the acceptance guards.
 *
 * Protects the structured per-graphic-block text model (generated at
 * make:cards into ClientCard.metadata.information) from degradation:
 * coverage, id stability, ru localization, requirement separation,
 * graphic linkage, no duplication, and the flagship Asteroid split.
 */

const SCOPE_MODULES = PREMIUM_SCOPE_MODULES;
const SCOPE_TYPES = new Set<CardType>([CardType.AUTOMATED, CardType.ACTIVE, CardType.EVENT, CardType.PRELUDE, CardType.CORPORATION]);

function loadCards(): Array<ClientCard> {
  return JSON.parse(fs.readFileSync('src/genfiles/cards.json', 'utf8'));
}

function scopeCards(): Array<ClientCard> {
  return loadCards().filter((c) => inPremiumScope(c, SCOPE_MODULES) && SCOPE_TYPES.has(c.type));
}

function info(card: ClientCard): CardInformation | undefined {
  return card.metadata.information;
}

function ruKeys(): Set<string> {
  const keys = new Set<string>();
  for (const file of fs.readdirSync('src/locales/ru')) {
    if (!file.endsWith('.json')) {
      continue;
    }
    const json = JSON.parse(fs.readFileSync(`src/locales/ru/${file}`, 'utf8'));
    for (const key of Object.keys(json)) {
      keys.add(key);
    }
  }
  return keys;
}

describe('card information model', function() {
  const cards = scopeCards();

  it('covers EVERY in-scope card (incl. corporations) with at least one group', () => {
    expect(cards.length).to.be.gte(400);
    // Trans-Neptune Probe is the ONE honest empty: fixed VP + cost + tags
    // only — pure self-explanatory metadata, nothing to describe. A NEW
    // card landing here must be triaged, never silently accepted.
    const NO_INFO_ACCEPTED = new Set(['Trans-Neptune Probe']);
    const missing = cards
      .filter((c) => (info(c) === undefined || info(c)!.groups.length === 0) && !NO_INFO_ACCEPTED.has(c.name))
      .map((c) => c.name);
    expect(missing, `cards without information:\n${missing.join('\n')}`).to.deep.eq([]);
  });

  it('block ids are unique and stable within each card; groups are never empty', () => {
    for (const card of cards) {
      const groups = info(card)?.groups ?? [];
      const ids = groups.flatMap((g) => g.blocks.map((b) => b.id));
      expect(new Set(ids).size, `duplicate block ids on ${card.name}`).to.eq(ids.length);
      for (const group of groups) {
        expect(group.blocks.length, `empty group ${group.id} on ${card.name}`).to.be.greaterThan(0);
      }
    }
  });

  it('every block text has a Russian translation', () => {
    const ru = ruKeys();
    const missing = new Set<string>();
    for (const card of cards) {
      for (const group of info(card)?.groups ?? []) {
        for (const block of group.blocks) {
          if (!ru.has(block.text)) {
            missing.add(`${card.name}: ${block.text.slice(0, 80)}`);
          }
        }
      }
    }
    expect([...missing], 'untranslated block texts').to.deep.eq([]);
  });

  it('every card with requirements has requirement blocks; none without gets an empty group', () => {
    for (const card of cards) {
      const groups = info(card)?.groups ?? [];
      const reqGroup = groups.find((g) => g.kind === 'requirements');
      if ((card.requirements ?? []).length > 0) {
        expect(reqGroup, `no requirements group on ${card.name}`).to.not.eq(undefined);
        expect(reqGroup!.blocks.length).to.be.greaterThan(0);
        // every requirement block is a 'requirement' and links to a req graphic
        for (const block of reqGroup!.blocks) {
          expect(block.kind).to.eq('requirement');
          expect(block.graphicId, `${card.name} requirement without graphic link`).to.match(/^req:/);
        }
      } else {
        expect(reqGroup, `phantom requirements group on ${card.name}`).to.eq(undefined);
      }
    }
  });

  it('requirement text is never duplicated inside effect/action/immediate blocks', () => {
    for (const card of cards) {
      for (const group of info(card)?.groups ?? []) {
        if (group.kind === 'requirements') {
          continue;
        }
        for (const block of group.blocks) {
          expect(/^Requires/.test(block.text), `requirement prose leaked into ${block.id} on ${card.name}: ${block.text.slice(0, 60)}`).to.eq(false);
        }
      }
    }
  });

  it('no two identical texts within one card (no duplicated rules)', () => {
    for (const card of cards) {
      const texts = (info(card)?.groups ?? []).flatMap((g) => g.blocks.map((b) => b.text));
      expect(new Set(texts).size, `duplicated rule text on ${card.name}`).to.eq(texts.length);
    }
  });

  it('effects and actions live in their own groups, never mixed', () => {
    for (const card of cards) {
      for (const group of info(card)?.groups ?? []) {
        if (group.kind === 'effect') {
          expect(group.blocks.every((b) => b.kind === 'effect'), card.name).to.eq(true);
        }
        if (group.kind === 'action') {
          expect(group.blocks.every((b) => b.kind === 'action' || b.kind === 'action-cost' || b.kind === 'action-result'), card.name).to.eq(true);
        }
      }
    }
  });

  it('special VP: exactly one canonical block; plain numeric VP: no block at all', () => {
    for (const card of cards) {
      const vpGroups = (info(card)?.groups ?? []).filter((g) => g.kind === 'victory-points');
      expect(vpGroups.length, `multiple VP groups on ${card.name}`).to.be.lte(1);
      if (typeof card.victoryPoints === 'number' || card.victoryPoints === undefined) {
        expect(vpGroups.length, `redundant VP block for plain VP on ${card.name}`).to.eq(0);
      }
    }
  });

  it('every linked graphicId resolves against the SHARED row-id derivation', () => {
    for (const card of cards) {
      const rowIds = new Set(deriveGraphicIds(card.metadata.renderData).map((r) => r.id));
      for (const group of info(card)?.groups ?? []) {
        for (const block of group.blocks) {
          const id = block.graphicId;
          if (id === undefined || id.startsWith('req:') || id === 'vp' || id === 'tags') {
            continue; // requirements bar / VP badge / tag cluster — reserved address spaces
          }
          expect(rowIds.has(id), `${card.name}: block ${block.id} links to unknown graphic ${id}`).to.eq(true);
        }
      }
    }
  });

  it('no mechanic DRAWN on the card face is left undescribed', () => {
    // The reverse direction of the linkage guard above: not «does every block
    // point at a real graphic» but «does every graphic have a block». Saturn
    // Surfing shipped with an EMPTY «при розыгрыше» — its printed «add 1 floater
    // per Earth tag» row was drawn on the face and described by nothing, because
    // an `action-short` caption counted as authoring the on-play zone and
    // switched the behavior derivation off. Eleven more cards were in the same
    // state (Business Network, Red Spot Observatory, Teslaract, Law Suit …).
    //
    // Text-only rows (the vpText fine print, a plate header) carry no mechanic
    // and are not matched.
    //
    // ACCEPTED = ONE mechanic the render draws across SEVERAL rows: the block
    // describes the whole thing and can only anchor to one of them. Every entry
    // needs its reason; a NEW card here is a real gap — author `infoText` or
    // add the generator field, never extend this map silently.
    const ACCEPTED = new Map<string, string>([
      ['Desperate Measures', 'the or-branches (temperature / oxygen) are the second row of the cube rule'],
      ['Olympus Conference', 'the "remove a science resource → draw" branch is the second row of the one effect'],
      ['Viral Enhancers', 'the bare tag row is the trigger half of the effect drawn below it'],
      ['Neptunian Power Consultants', 'the production/resource row is the payoff half of the ocean effect'],
      ['Io Sulphur Research', 'the "3 Venus tags → 3 cards" row is the second branch of the one draw rule'],
      ['Atmospheric Enhancers', 'the three-way choice prints across two rows (temperature / oxygen, then / Venus) — one block describes it'],
    ]);
    const offenders: Array<string> = [];
    for (const card of cards) {
      if (ACCEPTED.has(card.name)) {
        continue;
      }
      const described = new Set((info(card)?.groups ?? []).flatMap((g) => g.blocks.map((b) => b.graphicId)));
      for (const row of deriveGraphicIds(card.metadata.renderData)) {
        if (row.kind !== 'row' || described.has(row.id)) {
          continue;
        }
        if (row.tokens.every((token) => token === 'text' || token === 'plate')) {
          continue;
        }
        offenders.push(`${card.name}: graphic ${row.id} is drawn on the face but no block describes it`);
      }
    }
    expect(offenders,
      `undescribed mechanic — author infoText, add a generator field, or justify in ACCEPTED:\n${offenders.join('\n')}`,
    ).to.deep.eq([]);
  });

  it('an augmenting infoText entry never switches the on-play derivation off', () => {
    // The mechanism behind the guard above, pinned directly: a card whose ONLY
    // authored text is an `action-short` caption or a `victory-points` line
    // still derives its «при розыгрыше» from `behavior` / its description.
    const expected: ReadonlyArray<[string, string]> = [
      ['Saturn Surfing', 'Add 1 floater here for every Earth tag you have, including this.'],
      ['Business Network', 'Decrease your M€ production 1 step.'],
      ['Red Spot Observatory', 'Draw 2 cards.'],
      ['Teslaract', 'Gain 1 TR.'],
      ['Industrial Center', 'Place this tile adjacent to a city tile.'],
      ['Law Suit', 'Place this card face down in THAT PLAYER\'S EVENT PILE.'],
    ];
    for (const [name, text] of expected) {
      const card = cards.find((c) => c.name === name)!;
      const onPlay = (info(card)?.groups ?? []).find((g) => g.kind === 'immediate');
      expect(onPlay?.blocks.map((b) => b.text), `${name}: on-play zone`).to.include(text);
    }
    // …and it must NOT invent one where the card draws no on-play mechanic:
    // these two print their VP rule as the description.
    for (const name of ['St. Joseph of Cupertino Mission', 'Vermin']) {
      const card = cards.find((c) => c.name === name)!;
      const kinds = (info(card)?.groups ?? []).map((g) => g.kind);
      expect(kinds, `${name}: VP-only description must not seed a phantom on-play block`).to.not.include('immediate');
    }
  });

  it('a `remainder` entry ADDS the bespoke line to the derived bonuses — never replaces them', () => {
    // The Redux campaigns shipped their rules as the delegate line ALONE: it
    // was authored as `immediate`, which switched the behavior derivation off
    // and dropped every declared bonus («gain 3 titanium · place a colony»).
    // The whole on-play zone, in the printed (render) order, per card. Lobbying
    // Campaign authors its zone whole (its delegate line refines the derived
    // one) and lost its production the same way.
    const expected: ReadonlyArray<[string, ReadonlyArray<string>]> = [
      ['Lobbying Campaign', ['Increase your M€ production 2 steps.', 'Add 2 delegates from your reserve to one resolution in the Voting Area.', 'Advance your Agenda marker 1 step and collect its bonus.']],
      ['Unity Campaign', ['Gain 3 titanium.', 'Place a colony.', 'Add 3 neutral delegates to Unity\'s Popular Support Area.']],
      ['Mars First Campaign', ['Place a city tile.', 'Increase your steel production 1 step.', 'Add 3 neutral delegates to Mars First\'s Popular Support Area.']],
      ['Reds Campaign', ['Gain 18 M€.', 'Draw 1 card.', 'Add 3 neutral delegates to the Reds\' Popular Support Area.']],
      ['Greens Campaign', ['Gain 2 TR.', 'Increase your plants production 1 step.', 'Add 3 neutral delegates to the Greens\' Popular Support Area.']],
      ['Scientists Campaign', ['Draw 3 cards.', 'Add 3 neutral delegates to the Scientists\' Popular Support Area.']],
      ['Industrialists Campaign', ['Increase your energy production 3 steps.', 'Add 3 neutral delegates to the Industrialists\' Popular Support Area.']],
    ];
    for (const [name, texts] of expected) {
      const card = loadCards().find((c) => c.name === name);
      expect(card, name).to.not.eq(undefined);
      const onPlay = (info(card!)?.groups ?? []).find((g) => g.kind === 'immediate');
      expect(onPlay?.blocks.map((b) => b.text), `${name}: on-play zone`).to.deep.eq(texts);
    }
  });

  it('the Asteroid card carries its three separate mechanic blocks, each linked', () => {
    const asteroid = cards.find((c) => c.name === 'Asteroid')!;
    const immediate = info(asteroid)!.groups.find((g) => g.kind === 'immediate')!;
    const texts = immediate.blocks.map((b) => b.text);
    expect(texts).to.include('Raise the temperature 1 step.');
    expect(texts).to.include('Gain 2 titanium.');
    expect(texts).to.include('Remove up to 3 plants from any player.');
    expect(immediate.blocks.length).to.eq(3);
    for (const block of immediate.blocks) {
      expect(block.graphicId, `Asteroid block ${block.id} unlinked`).to.not.eq(undefined);
    }
  });

  it('multi-requirement cards keep separate, correctly-linked requirement blocks', () => {
    const solarnet = cards.find((c) => c.name === 'Solarnet')!;
    const reqGroup = info(solarnet)!.groups.find((g) => g.kind === 'requirements')!;
    expect(reqGroup.blocks.length).to.be.greaterThan(1);
    const ids = reqGroup.blocks.map((b) => b.id);
    expect(new Set(ids).size).to.eq(ids.length);
  });

  it('a corporation starts with the money its face prints (Vitor: 45 and the 3 of its own effect — never «Start with 48»)', () => {
    const moneyOn = (node: unknown): Array<number> => {
      if (node === null || typeof node !== 'object') {
        return [];
      }
      const own = node as {type?: unknown, amount?: unknown};
      return [...(typeof own.amount === 'number' && own.type !== undefined ? [own.amount] : []), ...Object.values(node).flatMap(moneyOn)];
    };
    const said = cards.flatMap((card) => (info(card)?.groups ?? []).flatMap((group) => group.blocks)
      .flatMap((block) => /^Start with (\d+) M€\.$/.exec(block.text)?.[1] ?? []).map((sum) => ({card, sum: Number(sum)})));
    expect(said.length).to.be.greaterThan(30);
    expect(said.filter(({card, sum}) => !moneyOn(card.metadata.renderData).includes(sum)).map(({card, sum}) => `${card.name}: ${sum}`)).to.deep.equal([]);
    expect(said.find(({card}) => card.name === 'Vitor')?.sum).to.equal(45);
  });

  it('group order is stable: requirements → actions → effects → on-play → VP', () => {
    // Matches the reordered premium mechanics panel (mechanicsModel.orderMechGroups):
    // «при розыгрыше» (immediate) always reads LAST, actions above effects.
    const orderOf = (kind: string) =>
      ({'requirements': 0, 'action': 1, 'effect': 2, 'immediate': 3, 'victory-points': 4}[kind] ?? 9);
    for (const card of cards) {
      const kinds = (info(card)?.groups ?? []).map((g) => orderOf(g.kind));
      const sorted = [...kinds].sort((a, b) => a - b);
      expect(kinds, `group order broken on ${card.name}`).to.deep.eq(sorted);
    }
  });

  // ── ORDER IS THE ONLY CARRIER OF SEQUENCE (hard requirement) ──────────
  // The player must READ the on-play order top-to-bottom. So (a) a block never
  // leans on a connective word ("then", "afterwards", …) to state sequence, and
  // (b) the block order follows the card's render reading order — which is
  // authored to match the real on-play execution order. See the "Card
  // Information Model" section in CLAUDE.md.

  it('no block leans on a sequencing connective word (order carries sequence)', () => {
    // ONLY pure ordering connectives — NOT "next" ("the next card you play"),
    // "after"/"before" (effect triggers) or ordinals ("first player", "second
    // standard project"), which are legitimate rule wording.
    const BANNED = /\b(then|afterwards?|finally|subsequently|firstly|secondly|thirdly|lastly)\b/i;
    const offenders: Array<string> = [];
    for (const card of cards) {
      for (const group of info(card)?.groups ?? []) {
        for (const block of group.blocks) {
          if (BANNED.test(block.text)) {
            offenders.push(`${card.name}: ${block.text}`);
          }
        }
      }
    }
    expect(offenders, `sequencing word — convey order by BLOCK ORDER instead:\n${offenders.join('\n')}`).to.deep.eq([]);
  });

  it('immediate blocks are in RENDER READING ORDER (row-monotone, never interleaved)', () => {
    const offenders: Array<string> = [];
    for (const card of cards) {
      const rowOf = new Map(deriveGraphicIds(card.metadata.renderData).map((r) => [r.id, r.rowIndex]));
      const immediate = info(card)?.groups.find((g) => g.kind === 'immediate');
      if (immediate === undefined) {
        continue;
      }
      // The render-row index of each block that links to a mechanic row, in
      // block order. Must be non-decreasing: reading the blocks top-to-bottom
      // walks the card's rows once, never jumping back up.
      const rows = immediate.blocks
        .map((b) => (b.graphicId !== undefined ? rowOf.get(b.graphicId) : undefined))
        .filter((r): r is number => r !== undefined);
      for (let i = 1; i < rows.length; i++) {
        if (rows[i] < rows[i - 1]) {
          offenders.push(`${card.name}: block rows ${rows.join(',')} jump backwards`);
          break;
        }
      }
    }
    expect(offenders, `immediate blocks out of render order:\n${offenders.join('\n')}`).to.deep.eq([]);
  });

  // ── NO KEY RULE MAY BE SILENTLY DROPPED (the loss guard) ──────────────
  // The generator derives a behavior-derived card's `information` from its
  // `behavior` — and MUST NOT drop a rule the printed description states
  // (Artificial Lake's «on an area not reserved for ocean», Ocean City's
  // «counts as a city as well as an ocean», Nuclear Zone's adjacency penalty).
  // This compares every behavior-derived card's generated text against its
  // description word-for-word (synonym-folded) and FAILS on any uncovered
  // content word — the exact regression that lost Artificial Lake's rule.

  it('behavior-derived cards do not drop any KEY rule from the description', () => {
    const audit = JSON.parse(fs.readFileSync('src/genfiles/cardInfoAudit.json', 'utf8'));
    type Entry = {name: string, status: string, onPlay: string};
    const statusOf = new Map<string, string>(audit.cards.map((c: Entry) => [c.name, c.status]));
    // `status` alone under-covers: a card can carry authored text for ANOTHER
    // zone (an action caption) and still have a GENERATED on-play zone, which is
    // exactly the prose this guard exists to word-diff. `onPlay: 'derived'` is
    // the honest condition — a strict widening of the old `status === 'ok'`.
    const onPlayOf = new Map<string, string>(audit.cards.map((c: Entry) => [c.name, c.onPlay]));

    // Fold wording/stemming differences so only a GENUINE missing rule trips it.
    const SYN: Record<string, string> = {
      plants: 'plant', terraforming: 'terraform', rating: 'terraform', terraform: 'tr',
      which: 'that', provides: 'grant', provide: 'grant', grants: 'grant',
      prod: 'production', reduce: 'decrease', lower: 'decrease',
      two: '2', three: '3', four: '4', five: '5', six: '6',
      another: 'any', other: 'any', others: 'any', adjacent: 'adjacency',
      placed: 'place', playing: 'play', plus: 'gain',
      revealed: 'reveal', discarding: 'discard',
    };
    const STOP = new Set(('a an the to of your you and or on for this that with may can if at in is are be it as ' +
      'by from up per each all not into one them get pay step steps tile tiles place raise increase decrease ' +
      'gain lose add remove production tr oxygen have those').split(/\s+/));
    const norm = (w: string) => {
      w = w.toLowerCase(); return SYN[w] ?? w;
    };
    const words = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9€°\- ]/gi, ' ')
      .split(/\s+/).map(norm).filter((w) => w.length > 2 && !STOP.has(w));
    const REQ = /^(Requires?|It must|Oxygen must|Temperature must|Venus must|Must have)([^.]*\.|[^.]*$)\s*/;
    const stripReq = (t: string) => {
      let o = t || ''; while (REQ.test(o)) {
        o = o.replace(REQ, '');
      } return o.trim();
    };

    // Cards where the residual words are NOT a lost rule — the rule is carried
    // elsewhere (a printed TAG, board geography, or only the wording differs).
    // Each needs an explicit reason; a NEW card must be fixed (infoText / a
    // generator field) or justified here, never silently accepted.
    const ACCEPTED = new Map<string, string>([
      ['Research', '"counts as 2 science cards" IS the two printed SCIENCE tags (frame metadata)'],
      ['Ferrus Academy', '"Then place your player cube" — the order IS the block order (the city block, then the cube block); a sequencing word is banned inside a block'],
      ['Research Network', 'the wild-tag rule IS the printed WILD tag (frame metadata)'],
      ['Nuclear Zone:ares', 'the adjacency penalty IS shown ("Other players pay 2 M€ more…"); only wording differs'],
      ['Lava Flows', 'the volcano NAMES are board geography; "on a volcanic area" is the rule'],
      ['Lava Flows:ares', 'the volcano NAMES are board geography; "on a volcanic area" is the rule'],
      ['Stanford Torus', '"in space, outside the planet" is flavor; "on the reserved area" is the mechanical rule'],
      ['Release of Inert Gases', '"terraforming rating" = TR, shown as "Gain 2 TR."'],
      ['Deimos Down:promo', '"adjacent to no city tile" = "not next to a city", shown'],
      ['Neutralizer Factory', '"Venus track" = "Raise Venus …", shown'],
      ['AstroDrill', '"3 asteroid resources" = "3 asteroids on this card" — same starting card-resources, only the noun differs'],
      ['Spaceship Recycling', '"2 fighter resources" = "Add 2 fighters to this card." — the play\'s card resources, only the noun differs'],
      ['Biological Simulations', '"2 data resources" = "Add 2 data to this card." — the play\'s card resources (TR38, the Spaceship Recycling class), only the noun differs'],
      ['Proteus', '"2 data resources on this card" = "2 data on this card" — the starting card resources of a holder (TR82, the TR38 class), only the noun differs'],
      ['Lotus Innovations', '"1 VP per 4 data resources here" = "1 VP per 4 data on this card." — the printed VP noun of a holder (TR81, the TR38 class), only the noun differs'],
      ['Research Startups', '"3 data resources" = "Add 3 data to this card." — the play\'s card resources (TR46, the TR38 class), only the noun differs'],
      ['Nuclear Warhead Utilization', '"9 energy resources" = "Gain 9 energy." — the printed noun of a stock gain (TR55), only the wording differs'],
      ['Mining Mechs', '"4 mech resources" = "Add 4 mechs to this card." — the play\'s card resources (TR57, the TR38 class), only the noun differs'],
      ['Civilian Spacefighters', '"1 fighter resource" = "Add 1 fighter to this card." — the play\'s card resource (TR60, the TR38 class), only the noun differs'],
      ['Floating Biodomes', '"2 floater resources" = "Add 2 floaters to this card." — the play\'s card resources (TR69, the TR38 class), only the noun differs'],
      ['Cultural Metropolis', '"place 2 delegates in 1 party" = "Add 2 delegates to one resolution." — the Turmoil Redux reading (T03): a party is reached through its resolution in the voting area; only the noun differs'],
      ['PolderTECH Dutch', '"next to each other" = "an adjacent greenery tile", shown; only the wording differs'],
      ['Aqueduct Systems', 'the printed "draw 3 cards with a building tag" IS a search (the engine reveals until 3 match — `DrawCards`), and the generated text says so from the ONE search descriptor: "Reveal … until you reveal 3 cards with a building tag. Take them into your hand"; only the verb differs'],
      ['Ishtar Expedition', 'the printed "draw 2 Venus cards" IS a search (P76 — `drawCard: {count: 2, tag: VENUS}`, the Aqueduct Systems class): the generated text says so from the ONE search descriptor, "Reveal … until you reveal 2 cards with a venus tag. Take them into your hand"; only the verb differs'],
      ['Stratospheric Expedition', 'the printed "Draw 2 Venus cards" IS the same search (P84 — `drawCard: {count: 2, tag: VENUS}`, the Ishtar Expedition class); only the verb differs'],
      ['Soil Bacteria', 'the printed "Draw 2 microbe cards" IS the same search (P61 — `drawCard: {count: 2, tag: MICROBE}`, the Ishtar Expedition class); only the verb differs'],
      ['Nobel Prize', 'the printed "Draw 2 cards with requirements" IS a search (P54 — `drawCard: {count: 2, requirement: true}`, the Aqueduct Systems class): the generated text says so from the ONE search descriptor, "Reveal … until you reveal 2 cards with a requirement. Take them into your hand"; only the verb and the number of the noun differ'],
      ['Venus Contract', 'the printed "Draw 1 Venus card" IS a search (P65 — `drawCard: {count: 1, tag: VENUS}`, the Ishtar Expedition class): the generated text names it from its ONE search descriptor, "Reveal … until you reveal a card with a venus tag. Take it into your hand"; only the verb differs'],
      ['Sagitta Frontier Services', 'the printed "Draw a card that has no tag" IS a search (PC03 — `drawCard: {count: 1, noTags: true}`, the Nobel Prize class): the corporation\'s start names it from its ONE search descriptor, "Reveal … until you reveal a card with no tags. Take it into your hand"; only the verb and «has» / «with» differ'],
      ['Spire', 'the printed "draw 4 cards, then discard 3 cards" = "draw 4 cards and discard 3 cards" (PC05) — the infoText law forbids the sequencing «then»; the block keeps both steps in the printed order, only the connective differs'],
      ['Planetary Alliance', 'the printed "Draw 1 Jovian card and 1 Venus card" IS two searches (P56 — `drawCard: [{count: 1, tag: JOVIAN}, {count: 1, tag: VENUS}]`, the Ishtar Expedition class): the generated text names each from its ONE search descriptor, "Reveal … until you reveal a card with a jovian tag / a venus tag. Take it into your hand"; only the verb differs'],
    ]);

    const offenders: Array<string> = [];
    for (const card of cards) {
      if (statusOf.get(card.name) !== 'ok' && onPlayOf.get(card.name) !== 'derived') {
        continue; // authored = hand-written; seeded = full description verbatim
      }
      const desc = typeof card.metadata.description === 'string' ? card.metadata.description : card.metadata.description?.text;
      if (desc === undefined) {
        continue;
      }
      const generated = new Set(words((info(card)?.groups ?? []).flatMap((g) => g.blocks.map((b) => b.text)).join(' ')));
      const missing = [...new Set(words(stripReq(desc)))].filter((w) => !generated.has(w));
      if (missing.length > 0 && !ACCEPTED.has(card.name)) {
        offenders.push(`${card.name}: description words not in generated info → ${missing.join(', ')}`);
      }
    }
    expect(offenders,
      `KEY rule dropped from generated card text — author infoText, add a generator field, or justify in ACCEPTED:\n${offenders.join('\n')}`,
    ).to.deep.eq([]);
  });

  it('the victory-points block carries ONLY the VP rule (no immediate/tile rule crammed in)', () => {
    // A `vpText` node sometimes BUNDLES a non-VP rule into the VP line
    // (Ecological Zone:ares crammed «The tile grants an adjacency bonus of 1
    // animal» in with «1 VP per 2 animals»). Every SENTENCE of a VP block must
    // be about victory points; a sentence with no VP that states an immediate/
    // tile rule belongs in an `immediate`/`effect` infoText block instead.
    const RULE_VERB = /\b(adjacency bonus|place a|place this|placing|you gain|gain \d|raise the|raise your|increase your|decrease your|draw \d|when you play|on top of)\b/i;
    const offenders: Array<string> = [];
    for (const card of cards) {
      const vp = (info(card)?.groups ?? []).find((g) => g.kind === 'victory-points');
      if (vp === undefined) {
        continue;
      }
      for (const block of vp.blocks) {
        for (const sentence of block.text.split(/[.!?]+/)) {
          const s = sentence.trim();
          if (s.length > 0 && !/\bVP\b/i.test(s) && RULE_VERB.test(s)) {
            offenders.push(`${card.name}: non-VP rule in the VP block → "${s}"`);
          }
        }
      }
    }
    expect(offenders, `move the non-VP rule to an immediate/effect infoText block:\n${offenders.join('\n')}`).to.deep.eq([]);
  });

  it('a block ABOUT the card\'s own tile is TETHERED (never a floating note)', () => {
    // New Holland's «The tile counts as a city and an ocean» rode as an
    // unlinked `note` — it points at NOTHING on the card, though it is a
    // property of the placed tile and belongs tethered to it (inside «При
    // розыгрыше»). Any block that talks about THIS card's own tile must carry a
    // graphicId; a graphic-less clarification about something ELSE (a restriction
    // on which cards, a fallback) is fine and not matched here.
    const OWN_TILE = /\b(this tile|the tile (counts|grants|provides)|counts as (a |an )?(city|ocean|greenery))\b/i;
    const offenders: Array<string> = [];
    for (const card of cards) {
      for (const group of info(card)?.groups ?? []) {
        for (const block of group.blocks) {
          if (block.graphicId === undefined && OWN_TILE.test(block.text)) {
            offenders.push(`${card.name}: «${block.text}» is about the tile but tethers to nothing — add tokens:['tile-']`);
          }
        }
      }
    }
    expect(offenders, offenders.join('\n')).to.deep.eq([]);
  });

  it('out-of-scope cards carry NO information (scope is explicit)', () => {
    const outside = loadCards().filter((c) => !inPremiumScope(c, SCOPE_MODULES) || !SCOPE_TYPES.has(c.type));
    for (const card of outside) {
      expect(info(card), `unexpected information on out-of-scope ${card.name}`).to.eq(undefined);
    }
  });
});
