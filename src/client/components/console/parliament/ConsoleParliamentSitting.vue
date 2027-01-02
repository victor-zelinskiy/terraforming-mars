<template>
  <div class="con-sit"
       :class="{'con-sit--field': field}"
       :data-sit-stage="stage"
       :data-sit-step="position.rewardStep"
       :data-sit-mode="mode"
       data-parl-sitting>

    <!-- ── ВСТРОЕННЫЙ ШАГ (v5): the ONE body state the player WORKS in — a pick of a card for a
         resource, a take of drawn cards, a discard from hand. The readings of the reward itself are NOT
         here: the payout's formula, the ruling party's answer, a skip with its reason and the honest wait
         all live in the READING BAND above the zone, which never moves and is never taken by anything.
         What stands here is the work: the carrier card as the visible source, and the zone the enacted
         resolution's own ask is teleported into.
         …AND THE COLONY LEDGER (Colonial Affairs): a resolution that pays the seat's colony bonuses reads
         its ledger IN THE ZONE for the whole reward page — its rows are the wave's sources (a chip leaves
         the printed bonus of the tile that pays it), so the body stands BEFORE the wave. The zone is a
         LAYER STACK: the ledger and the hosted step's slot share one rect; the ledger yields (folds down)
         while a step stands and comes back when it has left — never a `v-if` cut. ── -->
    <section class="con-sit__panel con-sit__panel--reward" :class="{'con-sit__panel--on': stage === 'reward' || answerUp || drawUp}" data-sit-panel="reward"
             :data-sit-answer="answerUp ? '' : undefined" :data-sit-draw="drawUp ? '' : undefined">
      <div class="con-sit__reward" :class="{'con-sit__reward--field': field, 'con-sit__reward--fullstep': field && fullStep}" :data-sit-fullstep="field && fullStep ? '' : undefined">
        <div class="con-sit__hero" :class="{'con-sit__hero--field': field}">
          <!-- The carried enacted card lands here (one DOM instance, teleported by the government) while the step holds the field. -->
          <div class="con-sit__card" data-parl-sit-hero v-embed-zone></div>
        </div>
        <div class="con-sit__zone" :class="{'con-sit__zone--on': field, 'con-sit__zone--ledger': ledger !== undefined}" :data-sit-zone-step="stepOpen ? '' : undefined">
          <div v-embed-zone class="con-sit__embed" :class="{'con-sit__embed--on': stepOpen}" data-embed-slot="parliament-stage"></div>
          <transition :css="false" @enter="onLedgerEnter" @leave="onLedgerLeave" @enter-cancelled="onLedgerCancelled" @leave-cancelled="onLedgerCancelled">
            <div v-if="ledger !== undefined" v-show="!stepOpen" class="con-sit__ledgerpane" data-sit-ledger>
              <ConsoleColonyLedger :reading="ledger" size="hero" :activeColony="activeColony" :landedColonies="landedColonies" />
            </div>
          </transition>
          <!-- …AND THE RECEIPT OF THE TABLE (Sponsored Projects): a card payout that asked nobody — the seat's receiving
               cards stand here once the draw's take has left the zone, the tokens land on them in turn, and the
               receipt folds away (the zone's own layer phrase both ways). The director stands it and takes it down. -->
          <transition :css="false" appear @enter="onReceiptEnter" @leave="onReceiptLeave" @enter-cancelled="onLedgerCancelled" @leave-cancelled="onLedgerCancelled">
            <div v-if="receipt !== undefined" class="con-sit__receiptpane" data-sit-receipt :data-sit-receipt-key="receipt.key">
              <ConsoleTableReceipt :receipt="receipt" :phase="receiptPhase" />
            </div>
          </transition>
        </div>
        <!-- «ОТВЕТ СТОЛА» (TR78 Arwind Inc.): a card of the table answers the step of the Career the sitting walked — the
             winner's own on the enactment page (after its ПОВЕСТКА), a law's on the reward page (after the Career's
             walks). A LAYER over the reward chassis: the asker on its hero, the receipt / the picker in its zone; it
             enters by the zone's own layer phrase and folds down when its work is over (never a `v-if` cut of the
             chassis under it). -->
        <!-- (APPEAR: the layer's ENTRANCE is its signal — the zone is published, the picker teleported in, only once it has
             entered. A sitting mounted with the layer already up — taken back from «Свернуть», a reload — played no
             entrance: the zone never stood, the question had nowhere to stand, and the screen was deaf until the liveness
             ladder parked the sitting — FREEZE ZERO, the sixth count's game 1676, reproduced on `arwind-sitting-win`.) -->
        <transition :css="false" appear @enter="onAnswerEnter" @leave="onAnswerLeave" @enter-cancelled="onLedgerCancelled" @leave-cancelled="onLedgerCancelled">
          <div v-if="answerUp" class="con-sit__answer" data-sit-answer-layer>
            <ConsoleParliamentTableAnswer :answer="answer" :asking="asking" :askerModel="askerModel" embedded />
          </div>
        </transition>
        <!-- «ПРИЁМКА» (2026-11-02): a card the sitting DREW (the enactment's tail — a card answering the change of power;
             a step of the Career) is received HERE — the one reveal teleported into the stage's zone, the player's take
             awaited by the walk. A LAYER over the reward chassis, the answer's own phrase both ways. -->
        <transition :css="false" appear @enter="onDrawEnter" @leave="onAnswerLeave" @enter-cancelled="onLedgerCancelled" @leave-cancelled="onLedgerCancelled">
          <div v-if="drawUp" class="con-sit__draw" data-sit-draw-layer>
            <ConsoleParliamentDrawStage :source="drawSource" :heroLive="drawHero" />
          </div>
        </transition>
      </div>
    </section>

    <!-- ── ПАНЕЛЬ ИТОГОВ (v5 §4) — the sitting's last reading, and the one surface that does NOT fold
         back: the sitting ends after it. TWO sections and nothing beside them, because the panel shows
         only what is nowhere else on the screen — the generation's number is in the band above it, the
         voting area is the voting area, and the enacted card, the party that rules by it and the new
         chairman quest all stand in the GOVERNMENT's zone, richer there than any line here could be.
         ① ВЫПЛАТЫ (a row per seat — a player saw its OWN chips fly and has never been shown anybody
         else's) · ② СТОЛ (what changed and is already out of sight). ── -->
    <section class="con-sit__panel con-sit__panel--results" :class="{'con-sit__panel--on': stage === 'results'}" data-sit-panel="results">
      <div v-if="results !== undefined" ref="results" class="con-sit__results" :class="{'con-sit__results--hidden': resultsHidden, 'con-sit__results--details': detailsOpen, 'con-sit__results--nonext': !hasNextVote}" :style="resultsStyle" data-sit-results :data-sit-results-hidden="resultsHidden ? '' : undefined" :data-sit-tier="layout?.tier">
        <!-- ⓪ ПРИНЯТА (Парламент v8, the mock `e1`): the card stands over the CHAMBER ROW, so the government under it is out
             of sight — the enacted resolution's face and the party that rules by it lead the card (the law «never what is
             visible elsewhere» holds: the zone that shows them is the one this card covers). -->
        <div v-if="enactedVm !== undefined && resolution !== undefined" class="con-sit__enacted" data-sit-section="enacted" :data-sit-enacted="resolution.id">
          <span class="con-parl__chip-dim con-sit__section-kicker">{{ $t('Enacted') }}</span>
          <div class="con-sit__enacted-card"><premium-card-face :vmOverride="enactedVm" :lightweight="true" :inert="true" /></div>
          <!-- THE HANDOVER (PL-112, the owner's decision 2026-10-09 — the party effect CHANGED HANDS for everyone at this
               sitting): told by the SEALS, old › new, under the law that did it — never a sentence in the table's column. -->
          <span class="con-sit__enacted-ruler" :data-sit-row="results.table.rulingEffect !== undefined ? 'results-party-effect' : undefined">
            <template v-if="results.table.rulingEffect?.lost !== undefined">
              <img class="con-sit__emblem con-sit__emblem--lost" :src="emblemUrl(results.table.rulingEffect.lost)" alt=""
                   data-sit-party-effect="lost" :data-sit-party-effect-party="results.table.rulingEffect.lost" />
              <svg class="con-sit__handover" viewBox="0 0 10 14" aria-hidden="true"><path d="M2 2l5 5-5 5" /></svg>
            </template>
            <img class="con-sit__emblem" :src="emblemUrl(resolution.party)" alt=""
                 :data-sit-party-effect="results.table.rulingEffect !== undefined ? 'gained' : undefined"
                 :data-sit-party-effect-party="results.table.rulingEffect?.gained" />
            <b>{{ $t(partyNameKey(resolution.party)) }}</b>
            <span class="con-sit__enacted-rule">{{ $t('rules · everyone\'s') }}</span>
          </span>
        </div>
        <!-- ① ВЫПЛАТЫ — THE LEDGER (P71 · ledger CY): ONE ROW PER SEAT, rows of equal height, what each seat GOT in
             TOTALS (`resultsTotalsOf` — one token per unit, a levy netted into its unit, the party's answer flowing
             into it), never a chip per record — the records are the breakdown's, one level deeper (X). The card is
             SOLVED (`resultsLayout.ts`: the zones' widths, the faces' sizes, the tokens' tier) and never lets a row's
             content out of its row. The world's lines (ПЛАНЕТА, КОЛОНИИ) stand under the ledger in its column. -->
        <div class="con-sit__paycol">
          <div class="con-sit__payouts" data-sit-section="payouts">
            <span class="con-parl__chip-dim con-sit__section-kicker">{{ $t('Payouts') }}</span>
            <span v-if="results.quiet !== undefined" class="con-sit__payout-quiet" data-sit-payout-quiet>{{ $t(results.quiet.kicker) }}</span>
            <!-- A RATING-VETOING law (RX42): who it binds as the sitting closes — the server's live leaders. -->
            <span v-if="results.veto !== undefined" class="con-sit__veto" data-sit-veto>
              <span class="con-sit__veto-kicker">{{ $t('Under the veto') }}</span>
              <span v-for="l in results.veto" :key="l.color" class="con-sit__veto-seat" :data-sit-veto-seat="l.color">
                <i class="con-parl__seat-dot" :class="'player_bg_color_' + l.color" aria-hidden="true"></i>
                <b>{{ nameOfColor(l.color) }}</b>
                <span class="con-sit__veto-tr">{{ l.tr }}</span>
              </span>
            </span>
            <div v-else class="con-sit__ledger" :style="{'--sit-seats': results.payouts.length}">
              <div v-for="(row, index) in results.payouts" :key="row.player" class="con-sit__payout"
                   :class="{'con-sit__payout--winner': isWinner(row.player), 'con-sit__payout--me': row.player === viewerColor}"
                   data-sit-payout :data-sit-payout-seat="row.player">
                <span class="con-sit__payout-who">
                  <span class="con-sit__payout-nameline">
                    <i class="con-parl__seat-dot" :class="'player_bg_color_' + row.player" aria-hidden="true"></i>
                    <b class="con-sit__payout-name">{{ nameOfColor(row.player) }}</b>
                  </span>
                  <!-- The seat that WON the vote: its role in a word, with the crown, on a line of its own under the name. -->
                  <span v-if="isWinner(row.player)" class="con-sit__payout-winner" data-sit-payout-winner>
                    <svg class="con-sit__payout-crown" viewBox="0 0 24 16" aria-hidden="true"><path d="M2 13 3.5 4l5 4.5L12 1.5l3.5 7L20.5 4 22 13z" /><rect x="2" y="13.6" width="20" height="2" rx="1" /></svg>{{ $t('Winner of the vote') }}
                  </span>
                </span>
                <span v-if="row.parts.length === 0" class="con-parl__chip-dim con-sit__payout-none" data-sit-payout-none>{{ $t('No reward') }}</span>
                <ConsoleSitTotals v-else brief class="con-sit__payout-totals" :totals="row.totals" :marks="row.marks" :fold="layout?.fold[index]"
                                  :skipsFolded="layout?.skipsFolded[index] === true" />
              </div>
            </div>
          </div>

          <!-- ПЛАНЕТА — what the enactment did to the WORLD (Gas Export): one line, and only what is not
               visible anywhere else. The scales themselves have already moved on the board (the sitting
               stepped aside and came back for exactly that), so the line does not celebrate them: it states
               the step and the fact nobody was credited for it. A move that could not happen carries its
               own reason — the panel's law, and no silent loss. -->
          <div v-if="results.planet !== undefined" class="con-sit__row con-sit__planet" data-sit-section="planet" data-sit-row="results-planet">
            <span class="con-parl__chip-dim">{{ $t('The planet') }}</span>
            <span class="con-sit__chips">
              <span v-for="move in results.planet" :key="move.id" class="con-sit__chip con-sit__world"
                    :class="{'con-sit__world--down': move.steps < 0, 'con-sit__world--blocked': move.skipped !== undefined}"
                    data-sit-planet :data-sit-planet-param="move.parameter" :data-sit-planet-steps="move.steps">
                <i class="con-sit__world-icon" :class="worldUnitClass(move.parameter)" aria-hidden="true"></i>
                <span v-if="move.skipped !== undefined" class="con-parl__chip-dim">{{ $t(move.skipped) }}</span>
                <template v-else>
                  <b>{{ move.before }}{{ worldSuffix(move.parameter) }}</b>
                  <span class="con-parl__chip-dim">→</span>
                  <b>{{ move.after }}{{ worldSuffix(move.parameter) }}</b>
                </template>
              </span>
              <span v-if="planetUnrewarded" class="con-parl__chip-dim" data-sit-planet-notr>{{ $t('nobody gets the TR') }}</span>
            </span>
          </div>

          <!-- КОЛОНИИ — what the enactment did to the COLONY TABLE (Unity Budget): one line, each tile's marker
               before → after. The markers themselves have already glided on the colonies screen (the sitting
               hosted it for exactly that), so the line does not replay them: it states the step, and names the
               one thing the screen cannot keep saying — a track at its end did not move. No silent loss. -->
          <div v-if="results.tracks !== undefined" class="con-sit__row con-sit__tracks" data-sit-section="tracks" data-sit-row="results-tracks" :data-sit-tracks-steps="results.tracks.steps">
            <span class="con-parl__chip-dim">{{ $t('Colony tracks') }}</span>
            <span class="con-sit__chips">
              <span v-if="results.tracks.skipped !== undefined" class="con-parl__chip-dim" data-sit-tracks-skipped>{{ $t(results.tracks.skipped) }}</span>
              <span v-for="tile in results.tracks.tiles" v-else :key="tile.id" class="con-sit__chip con-sit__track"
                    :class="{'con-sit__track--max': tile.atMax}"
                    data-sit-track :data-sit-track-colony="tile.colony" :data-sit-track-steps="tile.steps">
                <span class="con-sit__part-planet" :class="planetClass(tile.colony)" aria-hidden="true"></span>
                <b class="con-sit__part-colony-name">{{ $t(tile.colony) }}</b>
                <span v-if="tile.atMax" class="con-parl__chip-dim">{{ $t('track at its maximum') }}</span>
                <template v-else>
                  <b>{{ tile.before }}</b>
                  <span class="con-parl__chip-dim">→</span>
                  <b>{{ tile.after }}</b>
                </template>
              </span>
            </span>
          </div>
        </div>

        <!-- ② СЛЕДУЮЩЕЕ ГОЛОСОВАНИЕ (Парламент v8 Р2 «объект вместо подписи») — the table the next generation votes on, by
             its OBJECTS: the fresh resolutions as FACES of the size the solver decided (their captions read; three that do
             not fit go 2 + 1), the support STOCK as cube silhouettes at the seals, the one lobby exception. A state with
             nothing to say renders nothing: no fresh resolutions — no row (the «Новые резолюции —» placeholder held a
             third of the card for a dash). -->
        <div v-if="hasNextVote" class="con-sit__table" data-sit-section="table">
          <span class="con-parl__chip-dim con-sit__section-kicker">{{ $t('The next vote') }}</span>
          <div v-if="results.table.fresh.length > 0" class="con-sit__row con-sit__fresh-row" data-sit-row="results-fresh"
               :style="{'--sit-fresh-per-row': layout?.freshPerRow ?? 3}">
            <div v-for="fresh in results.table.fresh" :key="fresh.instance" class="con-sit__fresh"
                 data-sit-fresh :data-sit-fresh-party="fresh.party" :aria-label="$t(resolutionTitle(fresh.resolution))">
              <div class="con-sit__fresh-card"><premium-card-face v-if="freshVm(fresh.resolution) !== undefined" :vmOverride="freshVm(fresh.resolution)" :lightweight="true" :inert="true" /></div>
            </div>
          </div>
          <!-- НАРОДНАЯ ПОДДЕРЖКА — the STOCK after the deal, in the plaques' OWN vocabulary: filled and
               empty places out of three, so a zero reads as three empty sockets and the ceiling shows
               itself. A bare number could not say whether it was an increment or a stock, nor of what.
               This sitting's arrivals keep the brighter socket — one row answers «how much now» and
               «what changed» at once. The ruling party is absent by construction (its stock is always
               zero) and is read in the government's zone. -->
          <div class="con-sit__row con-sit__support-row" data-sit-row="results-support">
            <span class="con-parl__chip-dim">{{ $t('Popular support') }}</span>
            <span class="con-sit__chips">
              <span v-for="entry in results.table.support" :key="entry.party" class="con-sit__chip con-sit__support"
                    data-sit-support :data-sit-support-party="entry.party"
                    :data-sit-support-total="entry.total" :data-sit-support-fresh="entry.fresh">
                <img class="con-sit__emblem" :src="emblemUrl(entry.party)" alt="" />
                <span class="con-sit__support-places" aria-hidden="true">
                  <span v-for="n in supportPlaces" :key="n" class="con-sit__support-place"
                        :class="{
                          'con-sit__support-place--on': n <= entry.total,
                          'con-sit__support-place--fresh': n <= entry.total && n > entry.total - entry.fresh,
                        }"
                        :data-support-place="n">
                    <PlayerDelegate v-if="n <= entry.total" color="neutral" steel :glow="false" />
                  </span>
                </span>
              </span>
            </span>
          </div>
          <!-- БЕЗ СВОБОДНОГО ДЕЛЕГАТА — the EXCEPTION, and the one lobby fact that is nowhere else. The
               delegates ledger at the top of the screen already shows, seat by seat, the lobby socket and
               the reserve stack with its count and name — so «who got one back» was a restatement of it
               (and a poorer one: `lobbyRefilled` records whose lobby was EMPTY and got filled, never who
               HAS a delegate). What the ledger never says out loud is the consequence: an empty socket
               over an empty reserve means this seat cannot vote at all next generation. Almost never
               true, so almost never on screen — and when it is, it is stated, never left silent. -->
          <div v-if="results.table.noDelegate.length > 0" class="con-sit__row con-sit__row--warn" data-sit-row="results-nodelegate">
            <span class="con-parl__chip-dim">{{ $t('Without a free delegate') }}</span>
            <span class="con-sit__chips">
              <span v-for="color in results.table.noDelegate" :key="color" class="con-sit__chip" data-sit-nodelegate :data-sit-nodelegate-seat="color">
                <i class="con-parl__seat-dot" :class="'player_bg_color_' + color" aria-hidden="true"></i><b class="con-sit__seat-name">{{ nameOfColor(color) }}</b>
              </span>
            </span>
          </div>
        </div>
        <!-- ЕЩЁ В ЗАСЕДАНИИ (the soft gates, decision Р2) — a quiet FACT, never a wait: the seats that have not
             closed this sitting yet (the server's record, `ParliamentModel.sitting`). Nobody waits for them here —
             the confirmation admits the viewer to the next generation on its own; they meet again only at the
             barriers they share (the draft round, the research). No verb, no motion, no timer. -->
        <div v-if="othersInSitting.length > 0" class="con-sit__row con-sit__in-sitting con-sit__foot" data-sit-row="results-in-sitting">
          <span class="con-parl__chip-dim">{{ $t('Still in the sitting') }}</span>
          <span class="con-sit__chips">
            <span v-for="color in othersInSitting" :key="color" class="con-sit__chip" data-sit-in-sitting :data-sit-in-sitting-seat="color">
              <i class="con-parl__seat-dot" :class="'player_bg_color_' + color" aria-hidden="true"></i><b class="con-sit__seat-name">{{ nameOfColor(color) }}</b>
            </span>
          </span>
        </div>
        <!-- «ПОДРОБНОСТИ ВЫПЛАТ» — ONE LEVEL DEEPER on the same card: the enacted law (the carried object) keeps its column,
             the payouts / world / next-vote columns RELEASE in place (`--details`), and the table UNFOLDS out of the rect
             the payouts held, its sections surfacing in turn. X / B fold it back into the block. -->
        <transition name="con-sitpd">
          <ConsoleSittingPayoutDetails v-if="detailsOpen && payoutDetails !== undefined" ref="details" class="con-sit__details"
                                       :details="payoutDetails" :players="playerView.players" :viewerColor="viewerColor" />
        </transition>
      </div>
    </section>
  </div>
</template>
<script setup vapor lang="ts">
/*
 * ══ THE SITTING (Turmoil Redux, v2) — «ПАРЛАМЕНТ › ЗАСЕДАНИЕ»: the political
 *       phase's ONE flow, four STAGES as POSES of this one always-mounted
 *       surface (verdict · enactment · reward · results). A stage change swaps a
 *       modifier, never a subtree — the director animates between the poses and
 *       turns the middle two by itself; here they are static and honest. Every
 *       object on every panel is the SERVER's own record (the phase summary, the
 *       recorded outcomes, the awaited seats), never a recomputation.
 *
 *       HOST-AGNOSTIC (the embed contract): the surface titles NOTHING of its
 *       own — its stage name goes UP to the host's crumb («ЗАСЕДАНИЕ › ВЕРДИКТ»),
 *       its verbs live on the ONE command bar (the host publishes them), and its
 *       reward zone `[data-embed-slot="parliament-stage"]` is where the shell
 *       teleports the enacted resolution's own asks (the payout pick, the take).
 *       `mode: 'review'` reads a finished phase's summary the same way (the
 *       protocol's re-inspection, later); today only `live` is used. ══
 *
 * (This comment opened the template; the template starts with its root now.)
 */

import {computed, onBeforeUnmount, onMounted, onUpdated, PropType, ref, useTemplateRef} from 'vue';
import {vEmbedZone} from '@/client/directives/vDirectives';
import {Color} from '@/common/Color';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParliamentModel, ParliamentPhaseSummaryModel, seatEnacts, seatRestricted} from '@/common/models/ParliamentModel';
import {PARLIAMENT_MAX_POPULAR_SUPPORT, ReduxParty} from '@/common/parliament/ParliamentTypes';
import {IClientResolution} from '@/common/parliament/IClientResolution';
import PlayerDelegate from '@/client/components/playerToken/PlayerDelegate.vue';
import {partyEmblemUrl} from '@/client/components/premiumCard/partyEmblems';
import ConsoleSittingPayoutDetails from '@/client/components/console/parliament/ConsoleSittingPayoutDetails.vue';
import {PayoutDetails, sittingPayoutDetailsOf} from '@/client/console/parliament/payoutDetailsModel';
import {sittingPayoutDetails} from '@/client/console/parliament/sittingPayoutDetailsState';
import {getResolution} from '@/client/parliament/ClientParliamentManifest';
import {consoleParliamentUi} from '@/client/console/parliament/consoleParliamentFlow';
import {parliamentPlayerName, ParliamentViewVm, resolutionTitleOf} from '@/client/console/parliament/consoleParliamentModel';
import {quietRewardPoseOf, SittingPosition, SittingStage} from '@/client/console/parliament/consoleSittingFlow';
import ConsoleColonyLedger from '@/client/components/console/parliament/ConsoleColonyLedger.vue';
import ConsoleTableReceipt from '@/client/components/console/parliament/ConsoleTableReceipt.vue';
import {CardModel} from '@/common/models/CardModel';
import ConsoleParliamentTableAnswer from '@/client/components/console/parliament/ConsoleParliamentTableAnswer.vue';
import ConsoleParliamentDrawStage from '@/client/components/console/parliament/ConsoleParliamentDrawStage.vue';
import {CardDrawRevealSource} from '@/common/models/CardDrawRevealModel';
import {noteParliamentDrawPaneIn} from '@/client/console/parliament/parliamentDraw';
import {noteTableAnswerPaneIn, TableAnswer, TableAnswerAsk} from '@/client/console/parliament/tableAnswerBeat';
import {TableReceipt, TableReceiptPhase, tableReceiptState} from '@/client/console/parliament/tableReceiptBeat';
import {ColonyLedgerReading} from '@/client/console/parliament/colonyLedgerModel';
import {parliamentRewardState, rewardLanded} from '@/client/console/parliament/parliamentRewardBeat';
import {sittingMotion} from '@/client/console/parliament/sittingDirector';
import {playBodyFold, playZoneLayerEnter} from '@/client/console/parliament/parliamentStageMotion';
import {ResultsReading, resultsReadingOf, ResultsTotal} from '@/client/console/parliament/parliamentResultsModel';
import {FACE_PX, ResultsBox, ResultsLayout, resultsLayoutOf, ResultsProfile} from '@/client/console/parliament/resultsLayout';
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import ConsoleSitTotals from '@/client/components/console/parliament/ConsoleSitTotals.vue';
import {worldParameterUnit} from '@/client/console/parliament/worldMoveModel';
import {partyNameKey} from '@/client/console/parliament/partyNames';
import {PremiumCardVM} from '@/client/components/premiumCard/premiumCardViewModel';
import {resolutionPremiumVmById} from '@/client/components/premiumCard/resolutionPremiumVm';
import {ParameterMoveId} from '@/common/parliament/parameterMove';
import {$t, translateText} from '@/client/directives/i18n';
import {PremiumCardFace} from '@/client/components/asyncComponents';

defineOptions({name: 'ConsoleParliamentSitting'});
const props = defineProps({
  /** Where the sitting stands on the server (`consoleSittingFlow.sittingPositionOf`). */
  position: {type: Object as PropType<SittingPosition>, required: true},
  /** The stage on screen — the host's page cursor over the position's pages. */
  stage: {type: String as PropType<SittingStage>, required: true},
  /** The phase's summary — the live sitting's `phase.summary`, a review's finished summary. */
  summary: {type: Object as PropType<ParliamentPhaseSummaryModel | undefined>, default: undefined},
  view: {type: Object as PropType<ParliamentViewVm>, required: true},
  model: {type: Object as PropType<ParliamentModel | undefined>, default: undefined},
  playerView: {type: Object as PropType<PlayerViewModel>, required: true},
  viewerColor: {type: String as PropType<Color | undefined>, default: undefined},
  /** The step holds the FIELD (a hosted step stands in its zone, or the colony ledger reads there). */
  field: {type: Boolean, default: false},
  /** The field's step is a WHOLE workspace (the colonies): it takes the stage, no hero column beside it. */
  fullStep: {type: Boolean, default: false},
  /** A hosted step may teleport INTO the zone right now (`consoleSittingFlow.sittingFieldOf`): the ledger layer yields to it. */
  stepOpen: {type: Boolean, default: false},
  /** THE COLONY LEDGER the enacted resolution pays (Colonial Affairs) — undefined for every other resolution. */
  ledger: {type: Object as PropType<ColonyLedgerReading | undefined>, default: undefined},
  /** THE RECEIPT OF THE TABLE standing in the zone (Sponsored Projects) — the director stands it and takes it down. */
  receipt: {type: Object as PropType<TableReceipt | undefined>, default: undefined},
  /** The results panel waits for the renewal's beats (the director reveals it). */
  resultsHidden: {type: Boolean, default: false},
  /** «ОТВЕТ СТОЛА» (TR78 Arwind Inc.): the receipt on the answer stage (the units landed) — undefined while a question stands. */
  answer: {type: Object as PropType<TableAnswer | undefined>, default: undefined},
  /** …the QUESTION standing on it (the pick / the layout teleported into its zone). */
  asking: {type: Object as PropType<TableAnswerAsk | undefined>, default: undefined},
  /** …the asker's live model (its face, its count). */
  askerModel: {type: Object as PropType<CardModel | undefined>, default: undefined},
  /** …and whether the stage STANDS as a layer of this chassis right now (the section decides by page and beat). */
  answerUp: {type: Boolean, default: false},
  /** «ПРИЁМКА»: a batch the sitting drew is received on this chassis (the section decides — `parliamentDraw.ts`). */
  drawUp: {type: Boolean, default: false},
  /** …the batch's root source (the hero names the card that drew, if a card did). */
  drawSource: {type: Object as PropType<CardDrawRevealSource | undefined>, default: undefined},
  /** …and that card's live model. */
  drawHero: {type: Object as PropType<CardModel | undefined>, default: undefined},
  /** `live` — the phase in progress; `review` — a finished sitting re-read (the protocol, later). */
  mode: {type: String as PropType<'live' | 'review'>, default: 'live'},
});

const details = useTemplateRef<{scrollBy?: (dy: number) => void}>('details');
const resultsEl = useTemplateRef<HTMLElement>('results');
/** THE RESULTS CARD'S BOX in rem, measured once per pose (a ResizeObserver on the card — the stage, never the viewport). */
const resultsBox = ref<ResultsBox | undefined>(undefined);
const resultsProfile = ref('fhd' as ResultsProfile);
/** The card's observer — a handle, never reactive state (a measuring device, not a fact the view reads). */
let resultsObserver: {el: HTMLElement, observer: ResizeObserver} | undefined;

/** «СЛЕДУЮЩЕЕ ГОЛОСОВАНИЕ» has something to say: fresh faces, the support stock, the no-delegate exception. */
const hasNextVote = computed((): boolean => {
  const table = results.value?.table;
  return table !== undefined && (table.fresh.length > 0 || table.support.length > 0 || table.noDelegate.length > 0);
});
/**
 * THE CARD, SOLVED (`resultsLayout.ts`): the zones' widths, the faces' sizes and the ledger's tier, from what the
 * card has to say and the box it has — never a constant zoom, never a squeeze in the browser.
 */
const layout = computed((): ResultsLayout | undefined => {
  const resultsNow = results.value;
  const box = resultsBox.value;
  if (resultsNow === undefined || box === undefined) {
    return undefined;
  }
  const winner = shownSummary.value?.winner.player;
  return resultsLayoutOf({
    seats: resultsNow.payouts.map((row) => ({
      numbers: row.totals.filter((t) => t.kind === 'unit' || t.kind === 'discard').map((t) => t.amount ?? 0),
      objects: row.totals.filter((t) => t.kind === 'object').length,
      skips: row.totals.filter((t) => t.kind === 'skipped').length + (row.parts.length === 0 ? 1 : 0),
      ...(row.totals.some((t) => t.kind === 'skipped') ? {skipChars: skipCharsOf(row.totals)} : {}),
      marks: row.marks.length > 0,
      name: nameOfColor(row.player),
      winner: winner === row.player,
    })),
    fresh: resultsNow.table.fresh.length,
    support: resultsNow.table.support.length > 0,
    noDelegate: resultsNow.table.noDelegate.length > 0,
    worldLines: (resultsNow.planet !== undefined ? 1 : 0) + (resultsNow.tracks !== undefined ? 1 : 0) + (resultsNow.veto !== undefined ? 1 : 0) +
      (resultsNow.quiet !== undefined ? 1 : 0),
    inSitting: othersInSitting.value.length > 0,
  }, box, resultsProfile.value);
});
/** The letters of a seat's skips as its row prints them: a name once for the run that shares it, then the reasons (`ConsoleSitTotals`). */
function skipCharsOf(totals: ReadonlyArray<ResultsTotal>): number {
  let named = '';
  return totals.reduce((sum, total) => {
    const part = total.kind === 'skipped' ? total.part : undefined;
    if (part?.skipped === undefined) {
      return sum;
    }
    const name = part.none !== undefined ? translateText(part.none) : `${translateText('Skipped')} · ${translateText(part.skipped.title)}`;
    const said = name === named ? 0 : name.length * 1.25; // (tracked capitals)
    named = name;
    return sum + said + translateText(part.skipped.reason).length + 3;
  }, 0);
}
/** The solver's numbers as the card's CSS variables — one source for the type, the faces and the columns. */
const resultsStyle = computed((): Record<string, string> => {
  const layoutNow = layout.value;
  if (layoutNow === undefined) {
    return {};
  }
  return {
    '--sit-total-size': `${layoutNow.totalSize}rem`,
    '--sit-row-pad': `${layoutNow.rowPad}rem`,
    '--sit-enacted-zoom': String(layoutNow.enactedZoom),
    '--sit-fresh-zoom': String(layoutNow.freshZoom),
    '--sit-enacted-w': `${layoutNow.enactedWidth}rem`,
    '--sit-next-w': `${layoutNow.nextWidth}rem`,
  };
});
/** The OTHER seats that have not closed this sitting yet — the record's fact for the quiet line (never the viewer). */
const othersInSitting = computed((): ReadonlyArray<Color> => {
  if (props.mode !== 'live') {
    return [];
  }
  return (props.model?.sitting?.pending ?? []).filter((color) => color !== props.viewerColor);
});
/** Any of the planet's moves was made with nobody credited — the line says so ONCE, not per move. */
const planetUnrewarded = computed((): boolean => {
  return (results.value?.planet ?? []).some((move) => move.unrewarded && move.skipped === undefined && move.steps !== 0);
});
/** The enacted resolution's FACE for the results card's first column (v8 `e1`) — the catalog's own view-model. */
const enactedVm = computed((): PremiumCardVM | undefined => {
  const id = shownSummary.value?.enacted.resolution;
  return id === undefined ? undefined : resolutionPremiumVmById(id);
});
const resolution = computed((): IClientResolution | undefined => {
  const id = shownSummary.value?.enacted.resolution;
  return id === undefined ? undefined : getResolution(id);
});
const shownSummary = computed((): ParliamentPhaseSummaryModel | undefined => {
  return props.mode === 'review' ? props.summary : props.model?.phase?.summary ?? props.summary;
});
/**
 * ПАНЕЛЬ ИТОГОВ — the pure reading (`parliamentResultsModel.ts`): a payout row per seat, and the
 * table. The SEAT ORDER is the parliament model's own — the same one the seats zone in the head line
 * already shows, so the panel has one visible ordering key and no other. The SUPPORT is the LIVE
 * stock (`view.parties`), read after the deal — never the summary's own total, which the deal has
 * since turned into votes on the fresh cards.
 */
const results = computed((): ResultsReading | undefined => {
  const summary = shownSummary.value;
  if (summary === undefined) {
    return undefined;
  }
  const quiet = quietRewardPoseOf(resolution.value);
  // The seats a RATING-VETOING law binds as the sitting closes (RX42) — the server's live leaders, in its aspect.
  const trVeto = props.model?.enacted?.resolution === summary.winner.resolution ? props.model?.enacted?.trVeto : undefined;
  const veto = trVeto?.leaders.filter((l) => {
    const seat = props.model?.players.find((p) => p.color === l.color);
    return seat === undefined || seatRestricted(seat);
  });
  return resultsReadingOf(
    summary,
    // The LIVE participating seats, after the lobby step: the payout order AND what each of them will
    // have to vote with when the next generation opens.
    (props.model?.players ?? []).filter((p) => p.participates)
      .map((p) => ({player: p.color, lobby: p.lobby, reserve: p.reserve, enacts: seatEnacts(p)})),
    props.view.parties.map((party) => ({party: party.party, support: party.support})),
    {
      ...(quiet === undefined ? {} : {quiet: {kicker: quiet.kicker, kind: quiet.kind}}),
      ...(veto === undefined || veto.length === 0 ? {} : {veto}),
    },
  );
});
/** «ПОДРОБНОСТИ ВЫПЛАТ» stands. */
const detailsOpen = computed((): boolean => {
  return props.mode === 'live' && props.stage === 'results' && sittingPayoutDetails.open;
});
/** The step's table — built only while it stands (a computed is read lazily). */
const payoutDetails = computed((): PayoutDetails | undefined => {
  return detailsOpen.value ? sittingPayoutDetailsOf(props.model, shownSummary.value) : undefined;
});
/** The places one party's support row reserves — the plaques' own count, so the two read as one vocabulary. */
const supportPlaces = PARLIAMENT_MAX_POPULAR_SUPPORT;
/** The receipt's phase (`tableReceiptBeat`) — the pose of its faces (the lift while they receive). */
const receiptPhase = computed((): TableReceiptPhase => {
  return tableReceiptState.phase;
});
/** THE ROW NOW PAYING — the director marks the tile whose chips are in the air (one row, never a blink). */
const activeColony = computed((): string | undefined => {
  return sittingMotion.colonyRow === '' ? undefined : sittingMotion.colonyRow;
});
/**
 * THE TILES WHOSE PAYOUT HAS LANDED — a row reads «получено» on its chips' TOUCHDOWN, never on the
 * record's arrival (the counter and the row turn together). A record without a rail wave (a card
 * resource laid out in the hosted step, a Pluto pair) counts as landed once it is recorded.
 */
const landedColonies = computed((): ReadonlySet<string> => {
  void parliamentRewardState.landed.length;
  void parliamentRewardState.owed.length;
  void parliamentRewardState.flying.length;
  const out = new Set<string>();
  for (const outcome of props.model?.phase?.outcomes ?? []) {
    if (outcome.player === props.viewerColor && outcome.colony !== undefined && outcome.kind !== 'reaction' && rewardLanded(outcome)) {
      out.add(outcome.colony);
    }
  }
  return out;
});

/** The right stick / ↑↓ inside «ПОДРОБНОСТИ ВЫПЛАТ» — the host's input path drives the step's one scroll area. */
function scrollDetails(dy: number): void {
  details.value?.scrollBy?.(dy);
}
/** The ledger layer comes back under a step that has left — the drawer phrase, on the zone's own layer. */
function onLedgerEnter(el: Element, done: () => void): void {
  playZoneLayerEnter(el as HTMLElement, done);
}
/** …and yields to a step that is opening: pushed shut downward while the step's surface paints beside it. */
function onLedgerLeave(el: Element, done: () => void): void {
  playBodyFold(el as HTMLElement, undefined, done);
}
/** The answer stage enters as a layer over the chassis — the zone's phrase; its end lets the flight measure its faces
 *  and the shell teleport the picker in (`noteTableAnswerPaneIn`). */
function onAnswerEnter(el: Element, done: () => void): void {
  playZoneLayerEnter(el as HTMLElement, () => {
    noteTableAnswerPaneIn();
    done();
  });
}
/** «ПРИЁМКА» enters as a layer over the chassis — the same phrase; its end lets the shell teleport the reveal in. */
function onDrawEnter(el: Element, done: () => void): void {
  playZoneLayerEnter(el as HTMLElement, () => {
    noteParliamentDrawPaneIn();
    done();
  });
}
/** …and folds down when its work is over. */
function onAnswerLeave(el: Element, done: () => void): void {
  playBodyFold(el as HTMLElement, undefined, done);
}
/** The receipt unfolds in the zone — the same layer phrase; its end lets the wave measure the capsules. */
function onReceiptEnter(el: Element, done: () => void): void {
  playZoneLayerEnter(el as HTMLElement, () => {
    tableReceiptState.paneIn = true;
    done();
  });
}
/** …and folds down when the director takes it away — the field folds back after it. */
function onReceiptLeave(el: Element, done: () => void): void {
  playBodyFold(el as HTMLElement, undefined, done);
}
function onLedgerCancelled(el: Element): void {
  (el as HTMLElement).style.opacity = '';
  (el as HTMLElement).style.transform = '';
}
function emblemUrl(party: ReduxParty): string {
  return partyEmblemUrl(party);
}
function resolutionTitle(id: string): string {
  return resolutionTitleOf(props.view, id);
}
function nameOfColor(color: Color): string {
  return parliamentPlayerName(props.playerView.players, color);
}
/** A fresh resolution's FACE for «СЛЕДУЮЩЕЕ ГОЛОСОВАНИЕ» — the catalog's own view-model (the slot draws the same). */
function freshVm(id: string): PremiumCardVM | undefined {
  return resolutionPremiumVmById(id);
}
/** The seat won the vote (the crown on its own line under the name). */
function isWinner(color: Color): boolean {
  return shownSummary.value !== undefined && shownSummary.value.winner.player === color;
}
/**
 * Measure the card once per pose: a ResizeObserver on the card itself (it exists only while a summary stands —
 * re-attached when the node changes). The box is read in REM, so one budget holds on every profile.
 */
function observeResults(): void {
  const el = resultsEl.value ?? undefined;
  const current = resultsObserver;
  if (current?.el === el) {
    return;
  }
  current?.observer.disconnect();
  resultsObserver = undefined;
  if (el === undefined || typeof ResizeObserver === 'undefined') {
    return;
  }
  const measure = () => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const width = el.clientWidth / rem;
    const height = el.clientHeight / rem;
    if (width <= 0 || height <= 0) {
      return;
    }
    const classes = document.documentElement.classList;
    resultsProfile.value = classes.contains('con-profile-handheld') ? 'deck' : classes.contains('con-profile-tv') ? 'tv' : 'fhd';
    const before = resultsBox.value;
    // A sub-pixel jitter is not a new pose (the solver must not flip a tier on a rounding).
    const scale = consoleLayoutState.uiScale > 0 ? consoleLayoutState.uiScale : 1;
    const face = {width: FACE_PX.width * scale / rem, height: FACE_PX.height * scale / rem};
    if (before === undefined || Math.abs(before.width - width) > .25 || Math.abs(before.height - height) > .25 ||
      Math.abs((before.face?.height ?? 0) - face.height) > .1) {
      resultsBox.value = {width, height, face};
    }
  };
  const observer = new ResizeObserver(measure);
  observer.observe(el);
  resultsObserver = {el, observer};
  measure();
}
/** The parameter's own icon — the game's vocabulary, the same sprite the status strip prints. */
function worldUnitClass(parameter: ParameterMoveId): string {
  switch (parameter) {
  case 'oxygen': return 'wgt-icon wgt-icon--oxygen';
  case 'oceans': return 'wgt-icon wgt-icon--ocean';
  case 'venus': return 'wgt-icon wgt-icon--venus';
  case 'temperature': return 'wgt-icon wgt-icon--temperature';
  }
}
function worldSuffix(parameter: ParameterMoveId): string {
  return worldParameterUnit(parameter);
}
function planetClass(colony: string): string {
  return colony.replace(' ', '-') + '-background';
}

onMounted(() => {
  // THE ZONE IS PUBLISHED BY ITS OWN HOST (v4) — see `consoleParliamentUi.stageZone`. The live surface only:
  // a review / gallery copy owns no teleport target.
  if (props.mode === 'live') {
    consoleParliamentUi.stageZone = true;
  }
  observeResults();
});
onUpdated(() => {
  observeResults();
});
onBeforeUnmount(() => {
  if (props.mode === 'live') {
    consoleParliamentUi.stageZone = false;
  }
  resultsObserver?.observer.disconnect();
  resultsObserver = undefined;
});
// What `ConsoleParliamentSection` reaches through its `ref="sitting"`: `scrollDetails()` alone (the stick and ↑↓ inside
// «ПОДРОБНОСТИ ВЫПЛАТ» — its `sittingEl`).
defineExpose({scrollDetails});
</script>
