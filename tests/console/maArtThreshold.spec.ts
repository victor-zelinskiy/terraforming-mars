import {expect} from 'chai';
import * as fs from 'fs';
import * as path from 'path';
import {MilestoneName} from '../../src/common/ma/MilestoneName';
import {milestoneThreshold} from '../../src/server/milestones/IMilestone';
import {milestoneManifest} from '../../src/server/milestones/Milestones';
import {maArtPath, maArtSlug, provideMaArtTable, THRESHOLD_MA_ART} from '@/client/console/maArt';
import {testGame} from '../TestGame';

/**
 * THE NUMBER PRINTED ON AN EMBLEM IS THE THRESHOLD THE SERVER CHECKS. The Architect's shield said 8 beside «0/3» on
 * the rail (its rule is three city tags), and the Terraformer's said 35 in a game with Turmoil, whose rule is 26.
 *
 * A picture cannot be asked what it says, so this table is the pictures READ BY EYE: whoever draws or replaces an
 * emblem writes here the number it prints. A number of another kind (2 OF EACH resource) stands in the second table with
 * what it counts.
 */
const PRINTED: Readonly<Record<string, number>> = {
  'Activist': 3, 'Aeronaut': 4, 'Agronomist': 4, 'Architect': 3, 'Builder': 8, 'Builder7': 7, 'C. Forester': 3,
  'Capitalist': 64, 'Coastguard': 3, 'Colonizer': 4, 'Dataminer': 7, 'Diversifier': 8, 'Ecologist': 4, 'Economizer': 5,
  'Energizer': 6, 'Engineer': 10, 'Farmer': 5, 'Firestarter': 20, 'Forester': 4, 'Fundraiser': 12, 'Gambler': 2,
  'Gardener': 3, 'Geologist': 3, 'Hoverlord': 7, 'Hydrologist': 4, 'Irrigator': 4, 'Land Specialist': 3, 'Legend': 5,
  'Legend4': 4, 'Lunarchitect': 6, 'Martian': 4, 'Mayor': 3, 'Metallurgist': 6, 'Networker': 3, 'One Giant Step': 6,
  'Philantropist': 5, 'Pioneer': 3, 'Pioneer4': 4, 'Planner': 16, 'Polar Explorer': 3, 'Producer': 16, 'Purifier': 3,
  'Researcher': 4, 'Rim Settler': 3, 'Smith': 6, 'T. Spacefarer': 6, 'Spacefarer4': 4, 'Specialist': 10, 'Sponsor': 3,
  'T. Collector': 3, 'Tactician': 5, 'Tactician4': 4, 'Terra Pioneer': 5, 'Terraformer29': 29, 'Terran': 6,
  'Terran5': 5, 'Thawer': 5, 'Trader': 3, 'Tradesman': 3, 'Tropicalist': 3, 'Tunneler': 7, 'Tycoon': 15, 'Tycoon10': 10,
  'V. Electrician': 4, 'V. Spacefarer': 4,
};

/** The number is of another kind: what it counts, so the next reader does not «correct» it. */
const PRINTED_OTHERWISE: Readonly<Record<string, string>> = {
  'Briber': '12 — the M€ paid, the milestone has no count',
  'Generalist': '+1 — of each production',
  'Landshaper': '1 — of each tile',
  'Merchant': '2 — of each resource',
  'Merchant3': '3 — of each resource',
  'Minimalist': '≤2 — cards in hand',
  'Planetologist': '2 — tags of each planet',
  'Risktaker': '-3 — the underworld\'s own scale',
  'Terraformer': 'the table decides: 35, or 26 with Turmoil (checked below)',
};

/** No emblem is drawn yet: the surfaces fall back to the calm trophy. */
const NO_ART: ReadonlyArray<string> = ['Lobbyist'];

const ALL = Object.keys(milestoneManifest.all) as ReadonlyArray<MilestoneName>;

describe('MA art · the number an emblem prints is the milestone\'s threshold', () => {
  for (const name of ALL) {
    it(name, () => {
      const milestone = milestoneManifest.createOrThrow(name);
      const onDisk = fs.existsSync(path.resolve(maArtPath(maArtSlug(name), 'en')));
      expect(onDisk, `${name}: the emblem's file`).eq(!NO_ART.includes(name));
      if (!onDisk || PRINTED_OTHERWISE[name] !== undefined) {
        return;
      }
      expect(PRINTED[name], `${name}: its emblem is read by nobody — open the file and write the number it prints`).is.not.undefined;
      const [game] = testGame(2);
      expect(PRINTED[name], `${name}: printed vs checked`).eq(milestoneThreshold(milestone, game));
    });
  }

  it('the Terraformer prints the number of ITS table: 35, and 26 where Turmoil is in play', () => {
    const terraformer = milestoneManifest.createOrThrow('Terraformer');
    const read = (turmoilExtension: boolean) => {
      const [game] = testGame(2, {turmoilExtension});
      const threshold = milestoneThreshold(terraformer, game);
      provideMaArtTable(() => [{name: 'Terraformer', threshold}]);
      return {threshold, file: maArtPath(maArtSlug('Terraformer'), 'ru')};
    };
    try {
      expect(read(false)).deep.eq({threshold: 35, file: 'assets/ma/terraformer.png'});
      expect(read(true)).deep.eq({threshold: 26, file: 'assets/ma/terraformer-26.png'});
    } finally {
      provideMaArtTable(() => undefined);
    }
  });

  it('every listed threshold variant exists on disk', () => {
    for (const [slug, thresholds] of Object.entries(THRESHOLD_MA_ART)) {
      for (const t of thresholds) {
        expect(fs.existsSync(path.resolve(`assets/ma/${slug}-${t}.png`)), `${slug}-${t}.png`).is.true;
      }
    }
  });
});
