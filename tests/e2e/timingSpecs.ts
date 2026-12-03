/**
 * THE TIMING / STORYBOARD CLASS (the e2e speed iteration, `docs/claude/e2e-speed-iteration.md`).
 *
 * Every spec runs in the FUNCTIONAL configuration by default — `?fastboot=1` (no GPU warm-up phases, no
 * curtain minima), the adaptive press, the product's motion at ×0.5 — because what those specs assert is
 * LOGIC, and the first instrumented samples put the product at 9 % of a run. The specs listed here assert
 * MOTION itself: a storyboard, a flight's ends, a cursor that must not jump, a tick riding a touchdown, a
 * frame budget. For them the driver passes none of the fast flags (real boot, the fixed press settle, motion
 * ×1), and they are run `--exclusive` (`npm run e2e:remote -- <task> <spec> --exclusive --workers=1`): a
 * neighbour's run beside a timing is no timing.
 *
 * HOW THE LIST GROWS — empirically, never by a grep: a spec that goes red in the fast configuration for a
 * TIMING reason (a witness that samples motion, a frame budget, a dwell) is added here with the reason; a
 * spec that goes red for a LOGIC reason is fixed. The seed: every `*probe*` (perf / landing / pose / entry
 * probes), the motion-grammar guards, and the four the first broad sample named.
 */
export const TIMING_SPECS: ReadonlySet<string> = new Set([
  // Campaign «Тендеры» (2026-11-09): the start's every tender scene at TV 4K — a CDP-screencast storyboard per beat (the
  // list's rise, the sheets, the growing deals' glide and deal, the ledger's tick); frames are the subject.
  'console-tenders-storyboard.spec.ts',
  // PC05 Spire (2026-11-05): the first action «+4 / −3» is ONE phrase — the draw's batch inside the start, then the album
  // of the discard in the start's own hand slot, sampled from before the press (a transient record and a storyboard).
  'console-spire.spec.ts',
  // PC03 Sagitta Frontier Services (2026-11-05): the corporation's reveal is THREE stories in turn — the M€ row's ticks
  // between the printed start and its own +4, the search's tape and every token's ends are sampled from before the press.
  'console-sagitta.spec.ts',
  // PC04 Ecotec (2026-11-05): a question per tag is ONE visit — the host's node identity sampled between question k and
  // k + 1 of a live series, and the start's token flight witnessed; a transient record, never logic.
  'console-ecotec.spec.ts',
  // PC02 Palladin Shipping (2026-11-05): the event the table answered is ONE phrase — the titanium row's ticks between the
  // price and the answer, the births before the lift and the reactor's rise are sampled from before the press.
  'console-palladin-shipping.spec.ts',
  // PC01 Nirgal Enterprises (2026-11-05): a waived price flies NOTHING — the transfer witness and the M€ row's transient
  // record over the claim's whole ceremony are the subject; a frame budget, never logic.
  'console-nirgal-enterprises.spec.ts',
  // TR80 Hartlan Heating + «СРАБАТЫВАНИЕ КАРТЫ — ОДИН ФРЕЙМВОРК» (2026-10-26): the reactor's rise, the births on its effect
  // row and the chain's wall-clock ceiling are the subject — storyboards and timing, never logic.
  'console-hartlan-heating.spec.ts',
  'console-card-reaction.spec.ts',
  // P90 Venus Trade Hub (2026-11-02): the card's answer to a trade — its rise and the births on its printed effect.
  'console-venus-trade-hub.spec.ts',
  // P48 Early Colonization (2026-11-03): the hold of every tile at BEFORE, the wave's order against the pick, the
  // step's mount count — sampled from before the press.
  'console-early-colonization.spec.ts',
  // P55 Old Mining Colony (2026-11-04): two hosted steps of one start play — the order claims (no plate, the album never
  // nested in the colonies, the deployment node kept) are sampled from before the press.
  'console-old-mining-colony.spec.ts',
  // P58 Project Eden (2026-11-04): three placements in the player's order — the order step's host, the start's returns
  // (timed), no band, no plate, the ceremony body never removed — sampled from before the press.
  'console-project-eden.spec.ts',
  // P46 Colony Trade Hub (2026-11-03): the card's answer to ANY colony built — its rise, the cause plate, the births.
  'console-colony-trade-hub.spec.ts',
  // TR81 Lotus Innovations (2026-10-26): the rating off the printed plates, the corporation rising in its start seat and
  // out of the receiving stage, its tokens born on its effect row — sampled motion (the seat probe, the transfer witness).
  'console-lotus-innovations.spec.ts',
  // TR82 Proteus (2026-10-27): the corporation rising in its slot on the start shelf and in its place for a hand play, the
  // data token born on its effect row, the capsule ticking on the touchdown — sampled motion (the shelf probe, the witness).
  'console-proteus.spec.ts',
  // TR83 The Deimos Group (2026-10-27): the first action's delegate CARRIED from the reserve onto the chosen card inside the
  // start's Parliament step — a sampled flight (the probe's first / last painted centres), never logic.
  'console-the-deimos-group.spec.ts',
  // TR84 Titan Holdings (2026-10-27): the corporation rising when it pays itself at the start and for a hand play, its
  // leverage born on its effect row, the vote's price and figures flown — sampled motion (the rise probe, the witness).
  'console-titan-holdings.spec.ts',
  // TRP1 Lobbying Campaign (2026-10-27): the Prelude's vote and walk inside the start's one Parliament step — the walk's
  // beats and the «never leaving between the two» claim are sampled from before the press, never logic.
  'console-lobbying-campaign.spec.ts',
  // P51 High Circles (2026-11-03): the named search seen on the reveal and «one Parliament all along» are sampled from
  // before the press, never logic.
  'console-high-circles.spec.ts',
  // P60 Rise to Power (2026-11-04): the same road with a SERIES of three decisions — the probe samples the vote door, the
  // crumb and the cubes' touchdowns from before each press (the series' «no fold» is an ORDER claim), never logic.
  'console-rise-to-power.spec.ts',
  // P61 Soil Bacteria (2026-11-04): the plants row's two touchdowns (+3, then the own +1), the reactor's rise on its shelf vs
  // at the stage and the token's births are recorded off the product's writes from before the press, never logic.
  'console-soil-bacteria.spec.ts',
  // P62 Space Lanes (2026-11-04): the titanium row's tick against the token's touchdown and the MOMENT the hand's prices
  // fall against the transport's applied answer are recorded off the product's writes from before the press, never logic.
  'console-space-lanes-start.spec.ts',
  // P63 Suitable Infrastructure (2026-11-04): the M€ row's two touchdowns (the price, then the reactor's +2), the reactor's
  // rise in its place vs at the stage and the token's births are recorded off the product's writes from before the press.
  'console-suitable-infrastructure.spec.ts',
  // P64 Terraforming Deal (2026-11-04): the empty play's «nothing flies, nothing waits», the M€ row's touchdowns (the rating's
  // answer; the Greens and the card as two answers of one raise) and the reactor's births are recorded off the product's writes.
  'console-terraforming-deal.spec.ts',
  // TRP2 Unity Campaign (2026-10-28): the campaign's rally inside the start — the plaque drawn cube by cube, the beats
  // with no count / coin, «no Parliament while the colonies step stands» are sampled from before the press, never logic.
  'console-unity-campaign.spec.ts',
  // TRP3 Mars First Campaign (2026-10-28): the same rally after the board's city placement — the same sampled claims.
  'console-mars-first-campaign.spec.ts',
  // P72 Envoys from Venus (2026-10-30): a grant's cubes as ONE phrase — the starts' rhythm and the press → last touchdown
  // → flow-leave budget, A/B against HEAD (ledger CZ) — a sampled flight at motion ×1, never logic.
  'console-delegate-grant-pace.spec.ts',
  // TRP4 Reds Campaign (2026-10-28): the rally after the start's draw (one answer, the printed order) — sampled claims.
  'console-reds-campaign.spec.ts',
  // TRP5 Greens Campaign (2026-10-28): the rally onto the RULER's plaque after the table's answer — sampled claims.
  'console-greens-campaign.spec.ts',
  // TRP6 Scientists Campaign (2026-10-28): the rally after the start's draw of THREE (one batch) — sampled claims.
  'console-scientists-campaign.spec.ts',
  // TRP7 Industrialists Campaign (2026-10-28): the rally after the play's production, nothing asked — sampled claims.
  'console-industrialists-campaign.spec.ts',
  // the four the first broad sample named (28 specs at motion ×0.5, 2026-10-21)
  'console-aerial-mappers.spec.ts', // the transfer witness: endsOverGlass at tv4k
  'console-supercomputer.spec.ts', // the transfer witness: endsOverGlass at tv4k
  'console-action-price-fold.spec.ts', // T09 bench: a storyboard + the fold measured against the tokens' touchdowns (BY)
  'console-cursor.spec.ts', // «a face that jumped with no motion» — the cursor grammar's sampler
  'console-parliament-sitting-reward.spec.ts', // «the tick rides the touchdown» — a touchdown/tick window
  'console-plasma-fans.spec.ts', // «the Greens' +2 ticks a beat AFTER the rating» — the gap is `motionMs(90)`, 45 ms at ×0.5 (T09 regression, 2026-10-22: 43 ms vs the spec's 60)
  'console-flight-paint.spec.ts', // T12 / CA stand: the paint of every token sampled on its whole path (birth · approach · touchdown) against the rail, the strip and the plaques — motion itself
  'console-tile-language.spec.ts', // W1–W7 stand: the city's dust is a 230 ms transient at ×0.5 that a starved 4K SwiftShader frame paints NEVER (CI 2026-10-30, 3 / 3 red: no sample above 0.1), the marker's let-go measured against it in ms, «several tokens in the air at once», the glide inside the camera's exit — motion itself
  'console-composer-preselect.spec.ts', // T14 / CC stand: the commit's ARRIVAL sampled (focus witness) and presses INSIDE the arrival window — motion itself
  'console-staged-board-clarity.spec.ts', // T15 / CD stand: B pressed INSIDE the staged ritual's windows (0 · 400 · 1200 · 2100 ms) and the bar's «Возвращаемся…» sampled while a hold owes it — motion itself
  'console-vote-of-no-confidence.spec.ts', // TR76 stand: the chair EMPTY between the two figures, red's reserve ticking on its touchdown before blue sits, the marker's step only after — the order of motion itself
  'console-martian-media-center.spec.ts', // T07 / CH stand: the «−3» M€ token's birth on the row, its SIDEWAYS path and absorb, the row's tick on the departure and the cube's lift AFTER the absorb — motion itself
  'console-utopia-invest.spec.ts', // R33 stand: the production price's token off the badge BEFORE the +4 (the badge's tick on the departure, the stock's on the touchdown) and an A inside the sole variant's commit arrival — motion itself
  'console-finale-podium.spec.ts', // T08 «the count arrives as light»: the ignition cascade's stagger, the hurry's share of a natural category, the ranking / crowning FLIPs at the full pace — motion itself
  'console-finale-flash-budget.spec.ts', // Lakefront / CI stand: the light budget sampled on both paces (ignitions/s, the shortest luminous event, lights at once) and the podium's brightness off the screencast — motion itself
  // the full functional baseline on Chromium 156 (2026-10-22, four workers on the Steam Machine)
  'console-delta-card-advance.spec.ts', // «the whole leg must play»: span > 600 ms of the marker's glide — 518–534 ms at ×0.5
  'console-expedition-mechs.spec.ts', // the transfer witness: endsOverGlass at tv4k (the data's token born on its pay row as the composer leaves) — green at ×1
  'console-ichtiology-grant.spec.ts', // the transfer witness: endsOverGlass at tv4k (the +2 born on the printed animal) — red 2 / 2 at ×0.5, green 3 / 3 at ×1
  'console-habitat-science.spec.ts', // a DETACHED token's landing on the satellite where it stands — flaky at ×0.5, 3 / 3 at ×1
  'console-overclocked-equipment.spec.ts', // the transfer witness: the −3 off the rail and the +1 born on the printed «?» — red 2 / 2 at ×0.5, 5 / 5 at ×1
  'console-parliament-colonial.spec.ts', // «the read beat lasted» ≥ its floor — the ledger's read is motion-scaled; red 2 / 2 at ×0.5, green at ×1
  'console-parliament-reds-budget.spec.ts', // «the payout's +4 flew» — a flight sampled on the reward page; red 2 / 2 at ×0.5, green at ×1
  'console-parliament-research.spec.ts', // the walk's stage sampled at the reward page; red 2 / 2 at ×0.5, green at ×1
  'console-parliament-sitting-v4.spec.ts', // «ПОВЕСТКА is the segment lead plus the shared marker glide» — a duration; green at ×1
  'console-parliament-marsfirst-budget.spec.ts', // a CDP-screencast storyboard (a frame per beat) and the bot's city scene — load-sensitive at ×0.5 and ×1
  'console-parliament-renewal.spec.ts', // the renewal's tact sampled object by object (order, plaque release) — flaky beside a loaded box even at ×1: exclusive
  'console-parliament-urban.spec.ts', // «the arriving card names …» — read while the card is in flight; red 2 / 2 at ×0.5, green at ×1
  'console-planet-focus.spec.ts', // the camera's phases waited for by `waitForFunction` windows; red 2 / 2 at ×0.5, green at ×1
  'console-aerospace-company.spec.ts', // the transfer witness on the fighter's flight onto Mars Army Ships (B) and the 4K frames of «КУДА»
  'console-medical-institute.spec.ts', // TRP9: the Institute's rise sampled on its shelf vs at the stage, the token's ends witnessed
  'console-robotics-factory.spec.ts', // the transfer witness: a token born on the composer's pay row as it leaves (A) — flaky at ×0.5, 5 / 5 at ×1
  'console-x87-shipment-to-earth.spec.ts', // «the card lifted only after the shipment was absorbed» — an order in time; flaky at ×0.5, green at ×1
  'wheel-rework.spec.ts', // the quick wheel's press → hold → release grammar sampled after fixed holds — red 2 / 2 at ×0.5, green at ×1
  'hand-album-continuity.spec.ts', // the album's continuity witness (dock jumps between frames) — flaky at ×0.5, 8 / 8 at ×1
  'console-social-heating.spec.ts', // the Hydronetwork's RESULT layer stands a motion-scaled beat; at ×0.5 it comes and goes inside the commit's press
  'console-ma-states.spec.ts', // a storyboard of the milestone ceremony: at ×0.5 it has ENDED by the time the 4K «42-committing» frame is taken — green with only TM_E2E_MOTION=1
  'console-prompt-family.spec.ts', // Philares: «the answered plate is seen LETTING GO» — a 130 ms fade (65 ms at ×0.5) caught by a 12 ms sampler, and a press INSIDE the settle window; red at 4 workers, green at 2 (2026-10-30)
  // the motion-grammar guards
  'console-smoothness.spec.ts',
  'console-scene-transition.spec.ts',
  'console-surface-motion.spec.ts',
  'console-wheel-commit-geometry.spec.ts',
  'console-variant-settle.spec.ts',
  'console-delta-chip-anchor.spec.ts',
  'console-rail-landing.spec.ts',
  'console-play-landing-geometry.spec.ts',
  'console-event-pays-face-up.spec.ts', // P84 · DK — the face-up flight (sampled per frame), the turn INSIDE the reading pause and the A/B scene length vs HEAD: motion ×1, the real boot, alone
  'console-discard-pile-truth.spec.ts', // P86 — the pile's last count before it leaves, sampled per mutation under CPU ×6: alone, as a rate (--repeat-each)
  'console-stdp-open-stability.spec.ts', // the owner 2026-11-01 — stdp tiles / the sale's album opacity and the top strip's cells sampled per 16 ms from before each press: alone
  'console-hosted-hand-open.spec.ts', // P86 — the bodies' flight dock → album under a HOSTING panel (the patent sale): the intake lease and the layer's z sampled per frame, alone
  'console-start-motion.spec.ts',
  'console-start-field-deploy-leave.spec.ts', // the first FIELD cure of the start director (2026-10-31 21:48): the empty start over the menu was timing-shaped — the real boot and motion ×1 are the stand's point
  'console-start-hold-param-leave.spec.ts', // the same field shape through the WHOLE opening (the wizard's summary arms the lifetime hold) — the real boot and motion ×1
  'console-start-field-tharsis-park.spec.ts', // the owner's 2026-11-01 13:50 export (a 30 s board-beat park over Tharsis's first action) — the field's pace, motion ×1
  'console-hand-open-parity.spec.ts',
  // the probes (perf, landing, pose, entry, lifecycle)
  'console-colony-entry-probe.spec.ts',
  'console-colony-focus-probe.spec.ts',
  'console-colony-inspect-probe.spec.ts',
  'console-colony-trade-probe.spec.ts',
  'console-firstact-entry-probe.spec.ts',
  'console-firstact-lifecycle-probe.spec.ts',
  'console-longgame-perf-probe.spec.ts',
  'console-play-landing-probe.spec.ts',
  'console-played-perf-probe.spec.ts',
  'console-played-landing-probe.spec.ts', // the category's landing: every frame of the proxies and the real slots — motion x1
  'console-recv-perf-probe.spec.ts',
  'draft-finale-probe.spec.ts',
  'hand-album-probe.spec.ts',
  'hand-chrome-flash-probe.spec.ts',
  'hand-delivery-probe.spec.ts',
  'hand-dock-pose-transitions-probe.spec.ts',
  'hand-dock-probe.spec.ts',
  'hand-pose-sequence-probe.spec.ts',
  // P65 Venus Contract (2026-11-04): the M€ row's touchdowns (the price, then the card's +3 beside the Greens' +2), the
  // reactor's births off its printed «3 M€», the «ВАРИАНТ» row's «Сработает» are recorded off the product's writes.
  'console-venus-contract.spec.ts',
  // P66 Venus L1 Shade (2026-11-04): a scale step's rating on the START HOST — the tokens' births on the printed Venus
  // icons and the rating cell's touchdowns, the Greens' answer after the last, are recorded off the product's writes.
  'console-venus-l1-shade.spec.ts',
  'hand-reveal-probe.spec.ts',
  'mat-stage-probe.spec.ts',
  'start-effect-flow-probe.spec.ts',
  'start-flow-polish-probe.spec.ts',
  'trade-fleet-probe.spec.ts',
  // The motion-continuity witness (2026-12-03): its controls are planted flights judged frame by frame (a jump is
  // judged only between frames at most 50 ms apart), its scenes film the start's landings — motion is the subject.
  'console-motion-continuity.spec.ts',
]);

/** True for a spec file of the timing class (by its base name). */
export function isTimingSpec(file: string): boolean {
  const base = file.replace(/\\/g, '/').split('/').pop() ?? file;
  return TIMING_SPECS.has(base);
}
