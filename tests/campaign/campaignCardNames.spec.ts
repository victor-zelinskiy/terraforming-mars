import {expect} from 'chai';
import {setTestDatabase, restoreTestDatabase} from '../testing/setup';
import {InMemoryDatabase} from '../testing/InMemoryDatabase';
import {CampaignManager} from '../../src/server/campaign/CampaignManager';
import {campaignLineageOf} from '../../src/server/campaign/CampaignMissionSetup';
import {CardName} from '../../src/common/cards/CardName';
import {testGame} from '../TestGame';
import {campaignTestConfig} from './CampaignManager.spec';

/**
 * A CAMPAIGN SPEAKS CANONICAL CARD NAMES (#366, `server/campaign/campaignCardNames.ts`). The engine resolves the old
 * spelling of a renamed card (`CardRenames` — «Thorgate» for «ThorGate»); the client has none of that and compares
 * names as they come. A lineage written «Thorgate» deployed «ThorGate» on the server, and the start's merge queue never
 * found it on the table: the hand stood withheld as «bought» cards and the start served nothing over the action menu.
 */
describe('Campaign card names are the cards\' own (#366)', () => {
  let db: InMemoryDatabase;
  let manager: CampaignManager;
  let keySeq = 0;
  const key = () => `names-key-${Date.now()}-${keySeq++}`;

  beforeEach(() => {
    db = new InMemoryDatabase();
    setTestDatabase(db);
    CampaignManager.resetForTesting();
    manager = CampaignManager.getInstance();
  });

  afterEach(() => {
    restoreTestDatabase();
    CampaignManager.resetForTesting();
  });

  it('the dev door writes an old spelling as the card spells it — the lineage, and the contract the next mission launches with', async () => {
    const campaign = await manager.createCampaign(key(), campaignTestConfig(), {missionCount: 3});
    await manager.devCommit(campaign.id, [0, 1], {
      lineages: {0: [CardName.ECOLINE, 'Thorgate' as CardName, CardName.PHOBOLOG], 1: ['EcoLine' as CardName]},
      carryover: {0: [], 1: []},
    });
    const loaded = (await manager.load(campaign.id))!;
    expect(loaded.progression.lineages[0]).deep.eq([CardName.ECOLINE, CardName.THORGATE, CardName.PHOBOLOG]);
    expect(loaded.progression.lineages[1]).deep.eq([CardName.ECOLINE]);
    const {gameId} = await manager.launchMission(campaign.id, 'Alice');
    const stored = await db.getGame(gameId);
    expect(stored.gameOptions.campaign?.grants.find((g) => g.seat === 0)?.corporations).deep.eq([CardName.ECOLINE, CardName.THORGATE, CardName.PHOBOLOG]);
  });

  it('the dev door refuses a name no card answers — a fixture typo is a refusal at the door, never a mission that cannot deploy', async () => {
    const campaign = await manager.createCampaign(key(), campaignTestConfig(), {missionCount: 3});
    let refused: unknown;
    try {
      await manager.devCommit(campaign.id, [0, 1], {lineages: {0: ['No Such Corporation' as CardName]}});
    } catch (err) {
      refused = err;
    }
    expect(String(refused)).to.match(/Unknown corporation card: No Such Corporation/);
    refused = undefined;
    try {
      await manager.devCommit(campaign.id, [0, 1], {carryover: {0: ['No Such Project' as CardName], 1: []}});
    } catch (err) {
      refused = err;
    }
    expect(String(refused)).to.match(/Unknown project card: No Such Project/);
    // (Nothing of a refused fixture was written: the slot is still open.)
    expect((await manager.load(campaign.id))!.pointer).eq(0);
  });

  it('a stored campaign is read canonical, whatever wrote it — its lineages and the standings it recorded', async () => {
    const campaign = await manager.createCampaign(key(), campaignTestConfig(), {missionCount: 3});
    await manager.devCommit(campaign.id, [0, 1], {lineages: {0: [CardName.ECOLINE], 1: [CardName.HELION]}, carryover: {0: [], 1: []}});
    // The store as an older writer left it: the old spelling in the lineage and in the recorded standings.
    const raw = db.campaigns.get(campaign.id)!;
    raw.progression.lineages[0] = [CardName.ECOLINE, 'Thorgate' as CardName];
    raw.missions[0].result!.standings = raw.missions[0].result!.standings.map((s) => s.seat === 0 ? {...s, corporations: ['Thorgate' as CardName]} : s);
    CampaignManager.resetForTesting();
    const read = (await CampaignManager.getInstance().load(campaign.id))!;
    expect(read.progression.lineages[0]).deep.eq([CardName.ECOLINE, CardName.THORGATE]);
    expect(read.missions[0].result!.standings.find((s) => s.seat === 0)?.corporations).deep.eq([CardName.THORGATE]);
  });

  it('the lineage the deployment and the self model read is canonical for a game launched before — the one reader resolves it', () => {
    const [/* game */, player] = testGame(2);
    player.campaignLineageOverride = ['Ecoline' as CardName, 'Thorgate' as CardName, 'Terralabs Research' as CardName];
    expect([...campaignLineageOf(player)]).deep.eq([CardName.ECOLINE, CardName.THORGATE, CardName.TERRALABS_RESEARCH]);
  });
});
