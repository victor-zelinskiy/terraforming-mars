import {expect} from 'chai';
import {readFileSync} from 'node:fs';

/**
 * THE SCREEN CENSUS WORKFLOW (.github/workflows/screen-census.yml) — a census, never a verdict, and never a pass of the
 * coverage ledger: its games are the Autopilot's pilot on the couch's layout, their screens read by the census, what
 * it saw filed by `findings.mjs from-census` against the baseline. The text is the contract — read here, so an edit
 * that quietly turns it into another Autopilot pass (a ledger, a gate) or a census that reads nothing is red.
 */
describe('the screen census workflow', () => {
  const workflow = readFileSync('.github/workflows/screen-census.yml', 'utf8').replace(/\r\n/g, '\n');

  it('its name is the one the census findings tell a reader to run', () => {
    expect(workflow).to.match(/^name: Screen census$/m);
    expect(readFileSync('scripts/ci/findings.mjs', 'utf8')).to.contain('gh workflow run "Screen census"');
  });

  it('every game and the tour run UNDER the census, on the couch\'s layout, by the keyboard\'s hands', () => {
    expect(workflow.match(/TM_E2E_VISUAL_CENSUS: '1'/g), 'the games, the tour, the suite, the gallery and the stand').to.have.length(5);
    expect(workflow).to.contain('TM_E2E_AUTOPILOT_PROFILE: tv');
    expect(workflow, 'a press is what re-reads a screen: the census listens for keys').to.contain('TM_E2E_AUTOPILOT_HANDS: keys');
    expect(workflow).to.contain('TM_E2E_AUTOPILOT_CAMPAIGN: ${{ matrix.campaign }}');
  });

  it('a game asked for with pictures stands on the page of the couch — and the nightly\'s keeps its own', () => {
    const at = workflow.indexOf('\n  census:\n');
    const game = workflow.slice(at, workflow.indexOf('\n  tour:\n', at));
    expect(at, 'the job').to.be.greaterThan(0);
    expect(game).to.contain('TM_E2E_TV_RASTER: ${{ inputs.shots == \'yes\' && inputs.raster != \'1080\' && \'2160\' || \'\' }}');
    expect(game).to.contain('TM_E2E_SCREEN_CENSUS_SHOTS: ${{ inputs.shots == \'yes\' && \'1\' || \'0\' }}');
    // (The pilot sets its page's size itself, after the fixture: the raster holds through a later resize, on every page of the test.)
    const harness = readFileSync('tests/e2e/consoleTest.ts', 'utf8');
    expect(readFileSync('tests/e2e/console-autopilot.spec.ts', 'utf8')).to.contain('page.setViewportSize({width: 1920, height: 1080})');
    expect(harness).to.contain('page.setViewportSize = (size) => resize(rasterViewport(size));');
    expect(harness.match(/^\s+keepRaster\((?:page|p)\);$/gm), 'the test\'s own page, and those of a second seat').to.have.length(2);
  });

  it('it is no pass of the coverage ledger and no verdict of the games', () => {
    expect(workflow, 'no coverage ledger is written').not.to.contain('TM_E2E_COVERAGE');
    expect(workflow, 'no gate of the Autopilot').not.to.match(/coverage-ledger|monkey-report|--gate/);
    expect(workflow.match(/continue-on-error: true/g), 'a red game, tour, spec or fixture is not the census\'s verdict').to.have.length(4);
  });

  it('the whole suite, when asked, runs the time-balanced shards under the census — and `file: no` reports without filing', () => {
    expect(workflow).to.contain('if: ${{ inputs.suite == \'yes\' }}');
    expect(workflow).to.contain('node scripts/e2e-shard-files.mjs ${{ matrix.shard }} 12');
    expect(workflow, 'the census per test is bounded on the suite').to.contain('TM_E2E_SCREEN_CENSUS_MAX: \'120\'');
    expect(workflow, 'the suite reads the 4K mode: the tv profile where a spec chooses none, the field\'s page where it chooses no viewport')
      .to.contain('TM_E2E_CENSUS_PROFILE: tv').and.to.contain('TM_E2E_DEFAULT_VIEWPORT: 1920x1080');
    expect(workflow, 'the report reads the suite too').to.contain('needs: [plan, census, tour, suite, gallery, stand]');
    expect(workflow, 'the first reading of a new source files nothing').to.contain('if: ${{ !cancelled() && inputs.file != \'no\' && inputs.specs == \'\' }}');
  });

  it('the gallery, when asked, looks at every saved game in parts that cover them all', () => {
    const at = workflow.indexOf('\n  gallery:\n    name:');
    const gallery = workflow.slice(at, workflow.indexOf('\n  stand:\n', at));
    expect(at, 'the job').to.be.greaterThan(0);
    expect(gallery).to.contain('if: ${{ inputs.gallery == \'yes\' || inputs.gallery == \'sample\' || inputs.gallery == \'wide\' || inputs.gallery == \'questions\' || inputs.gallery == \'presses\' || inputs.gallery == \'campaigns\' }}')
      .and.to.contain('TM_E2E_FIXTURE_GALLERY: \'1\'');
    const parts = /part: \$\{\{ .* \|\| '\[([\d, ]+)\]'\) \}\}/.exec(gallery)![1].split(',').length;
    expect(gallery, 'as many parts as the walk is told').to.contain(`TM_E2E_GALLERY_PART: \${{ matrix.part }}/\${{ inputs.gallery == 'sample' && '${parts * 7}' || '${parts}' }}`);
    // The wide walk takes a seventh at a time and, by the run's own number, another seventh each time: seven runs walk every table once.
    expect(gallery, 'the walk is told').to.contain('TM_E2E_GALLERY_WALK: ${{ inputs.gallery }}');
    expect(gallery).to.contain(`export TM_E2E_GALLERY_PART="$(( (RUN % 7) * ${parts} + PART ))/${parts * 7}"`);
    expect(gallery, 'or these tables alone').to.contain('TM_E2E_GALLERY_TABLES: ${{ inputs.tables }}');
    expect(readFileSync('tests/e2e/console-fixture-gallery.spec.ts', 'utf8'), 'the suite carries no test of it').to.match(/^if \(ENABLED\) \{$/m);
  });

  it('the gallery of the QUESTIONS, and of the PRESSES: the atlas of fresh games, its own server behind the page, the same six parts — and no test of it in the suite', () => {
    const at = workflow.indexOf('if [ "$TM_E2E_GALLERY_WALK" = \'questions\' ] || [ "$TM_E2E_GALLERY_WALK" = \'presses\' ] || [ "$TM_E2E_GALLERY_WALK" = \'campaigns\' ]; then');
    const walk = workflow.slice(at, workflow.indexOf('\n            exit $?\n          fi\n', at));
    expect(at, 'the walk').to.be.greaterThan(0);
    expect(walk).to.contain('npx tsx tests/fuzz/atlasServer.ts $ATLAS_OF --from "$((5000000 + 1000 * RUN))"').and.to.contain('TM_E2E_SHARED_SERVER=1');
    expect(walk, 'the questions and the notices').to.contain('ATLAS_OF=\'--games 900 --notices 80\'');
    expect(walk, 'the sheets a turn opens').to.contain('= \'presses\' ]; then ATLAS_OF=\'--games 0 --presses 160\'; fi');
    expect(walk, 'the screens of a campaign').to.contain('= \'campaigns\' ]; then ATLAS_OF=\'--games 0 --campaigns 24\'; fi');
    expect(walk, 'every part').to.contain('TM_E2E_GALLERY_PART="$PART/6"');
    // (Playwright empties `test-results` as it starts: what it is to read stands elsewhere.)
    expect(walk, 'the atlas stands outside the results').to.contain('TM_E2E_ATLAS="$RUNNER_TEMP/atlas.json"');
    expect(readFileSync('tests/e2e/console-question-gallery.spec.ts', 'utf8')).to.match(/^if \(ATLAS !== ''\) \{$/m);
  });

  it('questions asked by NUMBER: the atlas of the run that named them, on one machine — and the spec opens those alone', () => {
    expect(workflow).to.contain('part: ${{ fromJSON((inputs.gallery == \'questions\' || inputs.gallery == \'presses\' || inputs.gallery == \'campaigns\') && inputs.tables != \'\' && \'[1]\' ||');
    expect(workflow, '`59: 22 422` — the run, then its questions')
      .to.contain('case "$TM_E2E_GALLERY_TABLES" in *:*) RUN="${TM_E2E_GALLERY_TABLES%%:*}"; export TM_E2E_GALLERY_TABLES="${TM_E2E_GALLERY_TABLES#*:}";; esac');
    expect(workflow.indexOf('case "$TM_E2E_GALLERY_TABLES"'), 'before the atlas is made').to.be.lessThan(workflow.indexOf('--from "$((5000000 + 1000 * RUN))"'));
    expect(readFileSync('tests/e2e/console-question-gallery.spec.ts', 'utf8')).to.contain('asked.length > 0 ? pages.filter((page) => asked.includes(page.at))');
  });

  it('what went RED under a census is said by the report — its jobs are green whatever their tests said', () => {
    expect(workflow).to.contain('node scripts/ci/censusReds.mjs census | tee census-reds.txt');
    expect(workflow, 'in the summary').to.contain('head -n 60 census-reds.txt');
    expect(workflow, 'and in the artifact').to.match(/census-report\.txt\s*\n\s*census-reds\.txt/);
  });

  it('a stand of named specs: pictures, the suite\'s own 4K frame, a name no spec answers is red — and nothing is filed', () => {
    const at = workflow.indexOf('\n  stand:\n');
    const stand = workflow.slice(at, workflow.indexOf('\n  report:\n', at));
    expect(at, 'the job').to.be.greaterThan(0);
    expect(stand).to.contain('if: ${{ inputs.specs != \'\' }}').and.to.contain('TM_E2E_SCREEN_CENSUS_SHOTS: \'1\'');
    expect(stand).to.contain('TM_E2E_CENSUS_PROFILE: tv').and.to.contain('TM_E2E_DEFAULT_VIEWPORT: 1920x1080');
    expect(stand, 'the names come by the environment, never into the script\'s text').to.contain('SPECS: ${{ inputs.specs }}').and.to.contain('no such spec');
    expect(stand.slice(stand.indexOf('run: |'))).not.to.contain('${{ inputs.specs');
  });

  it('what it saw is filed by the census reader against the baseline', () => {
    expect(workflow).to.contain('findings.mjs from-census census --baseline tests/e2e/censusScreensBaseline.json --issue-states issue-states.json');
    expect(workflow).to.contain('findings.mjs file ci-findings-census.json');
    expect(workflow, 'the filer may write issues').to.match(/permissions:\s*\n\s*contents: read\s*\n\s*issues: write/);
  });

  it('the report maps what the census REACHED — the console\'s components drawn at rest, by frame — and never fails on it', () => {
    expect(workflow).to.contain('node scripts/ci/censusCoverage.mjs census --only console/ --frame tv --unseen --json census-coverage.json > census-coverage.txt ||');
    expect(workflow, 'the map is in the run\'s summary').to.contain('head -n 17 census-coverage.txt');
    expect(workflow, 'and in the report\'s artifact').to.match(/census-coverage\.json\s*\n\s*census-coverage\.txt/);
    expect(workflow, '…and by state').to.contain('node scripts/ci/censusCoverage.mjs census --states --only console/ --frame tv --unseen --json census-states.json > census-states.txt ||');
    expect(workflow).to.contain('head -n 2 census-states.txt').and.to.match(/census-states\.json\s*\n\s*census-states\.txt/);
  });
});
