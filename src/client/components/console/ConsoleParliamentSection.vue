<template>
  <section class="con-parl"
           :class="{
             'con-ws': !embedded,
             'con-parl--embedded': embedded,
             'con-parl--warm': warm,
             'con-parl--handed-over': sceneHandedOver,
             'con-parl--stage': stagePanelUp,
             'con-parl--vote': voteUp,
             'con-parl--vote-leaving': flow.voteLeaving,
             'con-parl--hall': hall,
             'con-parl--flying': flightsAirborne,
             'con-parl--swapping': motion.swapping,
             'con-parl--sitting': sittingUp,
             'con-parl--sitting-field': flow.sittingField,
             'con-parl--walk': walkUp,
             'con-parl--rally': rallyUp,
             'con-parl--support': supportUp || bannerUp,
             'con-parl--banner': bannerUp,
             'con-parl--banner-stage': bannerStageUp,
             'con-parl--delegate': delegateUp || seatUp,
             ['con-parl--zone-' + flow.zone]: true,
           }"
           ref="rootEl"
           role="region"
           :aria-label="$t('Parliament')"
           :data-zone="flow.zone"
           :data-stage="flow.stage"
           :data-sitting-stage="sittingUp ? sittingStage : undefined"
           :data-sitting-walking="walking ? '' : undefined"
           :data-sitting-page="sittingUp ? String(flow.sittingPage) : undefined"
           :data-sitting-motion="motion.stage || undefined"
           :data-sitting-beat="motion.beat || undefined"
           :data-renewal-degraded="motion.renewalDegraded.length > 0 ? motion.renewalDegraded.join(' · ') : undefined"
           :data-quest-beat="questBeat || undefined"
           :data-walk-beat="walkBeat || undefined"
           :data-rally-beat="rallyBeat || undefined"
           :data-parl-rally-degraded="rallyDegraded !== '' ? rallyDegraded : undefined"
           :data-parl-reading-up="stagePanelUp ? '' : undefined"
           :data-parl-unfolding="stageEntering ? '' : undefined"
           :data-parl-leaving="leaving ? '' : undefined"
           :data-surface-warm="warm ? '' : undefined"
           :aria-hidden="warm ? 'true' : undefined"
           :data-parl-grant-degraded="flow.grantDegraded !== '' ? flow.grantDegraded : undefined"
           :data-parl-support-degraded="supportDegraded !== '' ? supportDegraded : undefined"
           :data-parl-delegate-degraded="delegateDegraded !== '' ? delegateDegraded : undefined"
           data-motion-panel>
    <!-- EMBEDDED (a step of another workspace — the delegate grant of the Redux
         Venus, hosted inside the colonies): the host draws the crumb (embed
         rule 5) and this surface hands its stage UP; only the DELEGATES ZONE
         stays — the bench is the physical SOURCE of every cube that flies, so
         it keeps its place at the head line's right edge, in a toolbar of its
         own. Never a second header. -->
    <ConsoleWsHead v-if="!embedded"
                   class="con-parl__head"
                   :root="headRoot"
                   :emblem="sceneStepOfStart ? undefined : 'parliament'"
                   :wheelAnchor="sceneStepOfStart ? undefined : 'parliament'"
                   :subject="headSubject"
                   :subjectRaw="false"
                   :stage="headStage"
                   :stageRaw="headSeries !== undefined"
                   :committed="headCommitted">
      <template #trailing>
        <!-- WHO ASKED, when it is a board cell (Vastitas Borealis' Viking): the same source plate as everywhere else. -->
        <console-source-dock v-if="cellGiverView !== undefined" class="con-parl__giver" chip
                             :view="cellGiverView" :boardName="pv.game.gameOptions.boardName" data-parl-cell-giver />
        <ConsoleParliamentSeats :view="view" :viewerColor="viewerColor" :benchSource="benchSource" :benchWarn="benchWarn" :neutralSource="neutralSource" />
      </template>
    </ConsoleWsHead>
    <div v-else class="con-parl__toolbar" data-parl-toolbar>
      <ConsoleParliamentSeats :view="view" :viewerColor="viewerColor" :benchSource="benchSource" :benchWarn="benchWarn" :neutralSource="neutralSource" />
    </div>

    <!-- THE FIELD — the overview's body and, over it, the vote mode's layer. -->
    <div class="con-parl__field" ref="fieldEl">
    <div class="con-parl__body">
      <!-- ══ THE CHAMBER (Парламент v8 «Пленарный зал», docs/TURMOIL_REDUX_PARLIAMENT_V8_PLAN.md): the CHAMBER plate —
           the OPPOSITION's benches beside the GOVERNMENT's dais, one plate, the two named on one head line; «ВАШИ
           ЭФФЕКТЫ» across both under them — and the TABLE right of it (the hero); the CAREER under everything. A change
           of government is a short move inside the plate (a bench ↔ the dais), and slot 1 stands next to the dais (the
           tie goes to the bill nearest the enacted law). ══ -->
      <div class="con-parl__chamber" :class="{'con-parl__chamber--step': flow.stage === 'effects'}" data-parl-chamber>
        <!-- The vote mode and a hosted step let the WHOLE plate recede (one object — its kickers, benches, dais and
             effects together; the v8 vote panel takes this rect in П3). -->
        <div class="con-parl__palata" data-parl-palata data-parl-recede>
          <span class="con-parl__palata-k con-parl__palata-k--opp">{{ $t('Opposition') }}</span>
          <span class="con-parl__palata-k con-parl__palata-k--gov">{{ $t('Government') }}</span>
          <!-- ══ THE OPPOSITION — the five parties without power, as BENCHES in a column (the ruler's medallion is the
               same DOM instance, teleported into the dais's slot; a change of government FLIPs it the short way).
               It never recedes for a step: the support's cubes land in its sockets. ══ -->
          <div class="con-parl__opposition con-parl__parties-tier" ref="partiesTierEl" data-parl-opposition>
            <ConsoleParliamentParties :view="view" :partyStates="partyStates" :partyActionStates="partyActionStates" :viewerColor="viewerColor"
                                      :awaitingInput="awaitingInput" :supportMeta="supportUp ? supportMeta : undefined" :delegateArea="delegateArea"
                                      :bannerGhost="bannerGhost" />
          </div>
          <ConsoleParliamentGovernment :view="view" :model="model" :players="pv.players" :viewerColor="viewerColor"
                                       :agendaVm="agendaVm" :sittingStage="sittingUp ? sittingStage : ''" />
          <ConsoleParliamentEffects :view="view" :viewerColor="viewerColor" :partyActionStates="partyActionStates"
                                    :resolutionActionState="resolutionActionState"
                                    :focused="flow.zone === 'effects' && flow.stage === 'browse'" />
        </div>

        <!-- THE INNER STEP «ВАШИ ЭФФЕКТЫ» (Парламент v8 § 6): A on the block opens the full list ON the chamber's rect —
             the chamber and the table recede under it, the career stays; B folds it back onto the block. -->
        <transition name="con-parl-fxstep">
          <div v-if="flow.stage === 'effects'" class="con-parl__fxstep" data-parl-fxstep>
            <ConsoleParliamentEffectsStep ref="effectsStep" :groups="effectsHostGroups" :entries="effectsHostEntries" :color="viewerColor ?? ''"
                                          :zone="effectsHost.zone" :actionCursor="effectsHost.actionCursor" :explorerUi="effectsExplorerUi" />
          </div>
        </transition>
        <div class="con-parl__mid" data-parl-mid ref="midEl">
          <!-- THE TABLE'S HEAD (v8): ONE cell of fixed height over the bills — the kicker «ГОЛОСОВАНИЕ» on the overview
               (the objects speak for themselves: the crown, the count, the access rings), the reading line of a beat in
               every other pose (the sitting, a card's walk / rally, the sanctions). Both stay mounted in the one cell
               and cross by opacity, so the head never changes height and the bills never move. -->
          <div class="con-parl__mid-head" :class="{'con-parl__mid-head--band': bandShown}" data-parl-mid-head>
            <span class="con-parl__mid-kicker con-parl__kicker" aria-hidden="true">{{ $t('Voting table') }}</span>
            <div class="con-parl__mid-band">
              <ConsoleParliamentBand :view="view" :model="model" :playerView="pv" :viewerColor="viewerColor"
                                     :position="sitting" :sittingUp="sittingUp" :stage="sittingStage" :support="supportBand" :banner="bannerBand" :delegate="delegateBand" :rally="rallyBand" :focus="bandFocus" />
            </div>
          </div>
          <div class="con-parl__bodyzone" data-parl-body>
            <div class="con-parl__table-tier" ref="tableTierEl"
                 :class="{'con-parl__table-tier--parked': rowParked}"
                 :data-parl-row-shown="rowParked ? undefined : ''"
                 :aria-hidden="rowParked ? 'true' : undefined">
              <ConsoleParliamentVotingArea :view="view" :model="model" :viewerColor="viewerColor" :viewerParticipates="viewerParticipates"
                                           :benchWarn="benchWarn" :seatCandidates="seatCandidates" :sittingStage="sittingUp ? sittingStage : ''"
                                           :delegateTarget="delegateTarget" />
            </div>
            <!-- «САНКЦИИ» (TR12): the support-area mode's reading stands over the TABLE — the bills recede under
                 it (nothing flies to or from them in this flow); the medallions it is about stay in place. -->
            <ConsoleParliamentSupportMode v-if="supportUp" ref="supportMode"
                                          :view="view" :playerView="pv" :viewerColor="viewerColor" :bridge="bridge"
                                          :cardReceipt="stagedVote !== undefined ? stagedReceipt : undefined" :stagedFlow="stagedFlow"
                                          @notice="$emit('notice', $event)" @inspect="$emit('inspect', $event)" @inspect-source="$emit('inspect-source', $event)"
                                          @send="send($event.response, $event.from)" @flow-complete="$emit('flow-complete', $event)"
                                          @play-walk="playSupportWalk($event)" />
            <!-- «ЗНАМЯ» (Septem Tribus:redux): the banner mode's reading stands over the TABLE the same way — the cursor
                 walks the plaques, the one under it wears the ghost of the viewer's cube. -->
            <ConsoleParliamentBannerMode v-if="bannerUp" ref="bannerMode"
                                         :view="view" :playerView="pv" :viewerColor="viewerColor" :bridge="bridge"
                                         @notice="$emit('notice', $event)" @inspect="$emit('inspect', $event)" @inspect-source="$emit('inspect-source', $event)"
                                         @send="send($event.response, $event.from)" @flow-complete="$emit('flow-complete', $event)" />
            <!-- THE CORPORATION RISES (Septem Tribus:redux): the card whose effect puts a cube on a banner stands up in the
                 table's own cell — the first action's answer and the sitting's «куб на знамя» alike — and the cube leaves it. -->
            <ConsoleBannerCubeStage />
            <transition :css="false" @enter="onStageEnter" @leave="onStageLeave" @enter-cancelled="onStageEnterCancelled" @leave-cancelled="onStageLeaveCancelled">
              <div v-if="stageKind === 'sitting' || answerStageUp || drawStageUp" v-show="stagePanelUp" class="con-parl__stage" :class="['con-parl__stage--' + stagePanelKind, {'con-parl__stage--field': flow.sittingField}]" :data-parl-stage="stagePanelKind" data-parl-reading>
                <ConsoleParliamentSitting v-if="stageKind === 'sitting' && sitting !== undefined" ref="sitting"
                                          :position="sitting" :stage="sittingStage" :summary="model?.phase?.summary"
                                          :view="view" :model="model" :playerView="pv" :viewerColor="viewerColor"
                                          :field="flow.sittingField" :fullStep="flow.sittingFullStep" :stepOpen="sittingStepOpen" :ledger="sittingLedger"
                                          :receipt="tableReceiptShown" :resultsHidden="resultsHidden" mode="live"
                                          :answer="tableAnswerShowing" :asking="tableAnswerAsking" :askerModel="answerAskerModel" :answerUp="sittingAnswerUp"
                                          :drawUp="sittingDrawUp" :drawSource="drawSource" :drawHero="drawHeroModel" />
                <!-- «ОТВЕТ СТОЛА» (TR78 Arwind Inc.): a card of the table answers a walk of the Career the QUEST or a CARD made —
                     the section's own stage kind, unfolded over the TABLE from the rect the bills stood in (the body swap's
                     one grammar); the asker on its hero, the receipt / the picker in its zone. Inside a sitting the same
                     stage is a LAYER of the sitting's reward chassis instead. -->
                <!-- «ПРИЁМКА» (2026-11-02): a card the quest or a card's walk DREW on the Career is received on the
                     section's own stage — unfolded over the TABLE (the body swap), the one reveal teleported into its
                     zone; inside a sitting the same stage is a LAYER of the reward chassis.
                     ONE STANDING STAGE, TWO LAYERS (P51 · FG): when the answer hands the stage to the draw (or back) while
                     the stage itself stands, the leaving layer folds down IN PLACE (taken out of the flow) and the
                     entering one rises from inside — the zone's own layer phrase, the sitting's grammar; a `v-if` swap of
                     the two was a blink. On the stage's own entry the layer plays nothing (the body swap is the phrase). -->
                <transition :css="false" @enter="onStageLayerEnter" @leave="onStageLayerLeave" @enter-cancelled="onStageLayerCancelled" @leave-cancelled="onStageLayerCancelled">
                  <div v-if="ownStageLayersFree && answerStageUp" class="con-parl__stage-layer" data-parl-stage-layer="answer">
                    <ConsoleParliamentTableAnswer ref="answerStage"
                                                  :answer="tableAnswerShowing" :asking="tableAnswerAsking" :askerModel="answerAskerModel" />
                  </div>
                </transition>
                <transition :css="false" @enter="onStageLayerEnter" @leave="onStageLayerLeave" @enter-cancelled="onStageLayerCancelled" @leave-cancelled="onStageLayerCancelled">
                  <div v-if="ownStageLayersFree && drawStageUp && !answerStageUp" class="con-parl__stage-layer" data-parl-stage-layer="draw">
                    <ConsoleParliamentDrawStage :source="drawSource" :heroLive="drawHeroModel" />
                  </div>
                </transition>
                <div v-embed-zone class="con-parl__embed" data-embed-slot="parliament"></div>
              </div>
            </transition>
          </div>
        </div>

      </div>

      <!-- ══ THE CAREER EDGE — the track is the floor the whole chamber stands on; its head is the ENGINE (the chair
           with its quest — completing it IS a step on this track). ══ -->
      <ConsoleParliamentAgenda ref="agenda" :view="view" :model="model" :agendaVm="agendaVm" :viewerParticipates="viewerParticipates"
                               :players="pv.players" :viewerColor="viewerColor" :sittingStage="sittingUp ? sittingStage : ''"
                               :sittingStep="sittingStep" :handedOver="sceneHandedOver" />
      <!-- «ИЗГНАНИЕ» (TR72): the delegate mode's reading stands over the CAREER's row — the one part of the chamber the
           pick is not about; the bills and the plaques, every figure the cursor walks, stay in view. -->
      <ConsoleParliamentDelegateMode v-if="delegateUp" ref="delegateMode"
                                     :view="view" :playerView="pv" :viewerColor="viewerColor" :bridge="bridge"
                                     :cardReceipt="stagedVote !== undefined ? stagedReceipt : undefined" :stagedFlow="stagedFlow"
                                     @notice="$emit('notice', $event)" @inspect="$emit('inspect', $event)" @inspect-source="$emit('inspect-source', $event)"
                                     @send="send($event.response, $event.from)" @flow-complete="$emit('flow-complete', $event)" />
      <!-- «КРЕСЛО» — which own resolution gives a delegate up for the seat: the same chassis over the same row, the bills
           and their figures in view. -->
      <transition name="con-parl-xfade">
        <ConsoleParliamentSeatPick v-if="seatUp && focusedSlot !== undefined" ref="seatPick"
                                   :view="view" :slot="focusedSlot" :viewerColor="viewerColor" :seatCandidates="seatCandidates"
                                   :targets="seatTargets" :ownerName="seatOwnerName"
                                   @submit="submitSeat($event)" @inspect="$emit('inspect', $event)" />
      </transition>
    </div>

    <!-- THE CHAIRMAN QUEST'S DOSSIER (Парламент v8 § 7): X on the quest reads the QUEST (the owner's point 5). -->
    <transition name="con-parl-qd">
      <ConsoleParliamentQuestDossier v-if="questDossierOpen && view.quest !== undefined" :view="view" :players="pv.players" :viewerColor="viewerColor" />
    </transition>
    <!-- THE CAREER'S DOSSIER (Парламент v8 § 7): X on the career reads the track — places, rewards, the rules. -->
    <transition name="con-parl-qd">
      <ConsoleParliamentCareerDossier v-if="careerDossierOpen" :view="view" :viewerColor="viewerColor" />
    </transition>
    <ConsoleParliamentVoteMode ref="voteMode"
                               :view="view" :model="model" :playerView="pv" :viewerColor="viewerColor" :viewerParticipates="viewerParticipates"
                               :awaitingInput="awaitingInput" :bridge="bridge" :voteTile="voteTile" :winningSlot="winningSlot"
                               :benchSource="benchSource" :benchWarn="benchWarn" :canActNow="canActNow" :canVoteNow="canVoteNow"
                               :cardReceipt="stagedVote !== undefined ? stagedReceipt : undefined"
                               :stagedFlow="stagedFlow"
                               @notice="$emit('notice', $event)" @inspect="$emit('inspect', $event)"
                               @send="send($event.response, $event.from)" @flow-complete="$emit('flow-complete', $event)" />
    </div>
  </section>
</template>
<script setup vapor lang="ts">
/*
 * «ПАРЛАМЕНТ» — the Mars Parliament workspace (Turmoil Redux): ONE flow,
 *       one GAME SCREEN. Three instruments under one fixed head line (the
 *       GOVERNMENT with the RULING PARTY's tile · the VOTING AREA · the five
 *       OPPOSITION parties), the read-only AGENDA track, the DELEGATES ZONE at
 *       fixed coordinates in every mode; the VOTE MODE is a phase descent of
 *       this frame, a PARTY ACTION nests the action workspace
 *       (`parliament ⊃ card-actions`), and the SITTING — the political phase's
 *       own flow («ЗАСЕДАНИЕ») — stands on the middle tier's stage chassis, its
 *       stage the SERVER's step and its pages a WALK the director turns
 *       (v2: docs/TURMOIL_REDUX_PARLIAMENT_SITTING_V2.md). THIS ROOT owns the
 *       stage machine (the shared flow record), the browse layer's grammar, the
 *       submit funnel and the crumb; every tier is its own component reading
 *       the same record. Nothing here re-derives a rule: availability is the
 *       PRESENCE of the server's option (its structural marker), the numbers
 *       are the server's projections, a submit is the byte-identical response.
 *       Anatomy and history: docs/TURMOIL_REDUX_PARLIAMENT_V6.md; the sitting:
 *       docs/TURMOIL_REDUX_PARLIAMENT_SITTING.md, the v2 rework above.
 *
 * (This comment opened the template; the template starts with its root now.)
 */

import {vEmbedZone} from '@/client/directives/vDirectives';
import {computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, PropType, ref, useTemplateRef, watch} from 'vue';
import {ExposedOf} from '@/client/components/exposedOf';
import {handPadTo} from '@/client/console/padHandOver';
import {beginCeilingWait} from '@/client/console/waitGraph/ceilingWait';
import {useFlowScope} from '@/client/console/session/useFlowScope';
import {Color} from '@/common/Color';
import {displayNameForColor, participantDisplayName} from '@/client/components/marsbot/marsBotDisplay';
import {PartyName} from '@/common/turmoil/PartyName';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ChoiceContextSource, PlayerInputModel} from '@/common/models/PlayerInputModel';
import ConsoleSourceDock from '@/client/components/console/ConsoleSourceDock.vue';
import {choiceSourceView, PromptSourceView} from '@/client/console/promptSource';
import {StagedVoteModel} from '@/common/models/ActionPreviewModel';
import {StagedReceipt} from '@/client/console/stagedPlay';
import {InputResponse} from '@/common/inputs/InputResponse';
import {ParliamentModel} from '@/common/models/ParliamentModel';
import {DelegateOwner, PartyActionId, partyActionOf, ReduxParty} from '@/common/parliament/ParliamentTypes';
import ConsoleWsHead from '@/client/components/console/foundation/ConsoleWsHead.vue';
import ConsoleParliamentSeats from '@/client/components/console/parliament/ConsoleParliamentSeats.vue';
import ConsoleParliamentGovernment from '@/client/components/console/parliament/ConsoleParliamentGovernment.vue';
import ConsoleParliamentVotingArea from '@/client/components/console/parliament/ConsoleParliamentVotingArea.vue';
import ConsoleParliamentBand from '@/client/components/console/parliament/ConsoleParliamentBand.vue';
import ConsoleParliamentParties from '@/client/components/console/parliament/ConsoleParliamentParties.vue';
import ConsoleParliamentAgenda from '@/client/components/console/parliament/ConsoleParliamentAgenda.vue';
import ConsoleParliamentVoteMode from '@/client/components/console/parliament/ConsoleParliamentVoteMode.vue';
import ConsoleParliamentEffects from '@/client/components/console/parliament/ConsoleParliamentEffects.vue';
import ConsoleParliamentEffectsStep from '@/client/components/console/parliament/ConsoleParliamentEffectsStep.vue';
import ConsoleParliamentQuestDossier from '@/client/components/console/parliament/ConsoleParliamentQuestDossier.vue';
import ConsoleParliamentCareerDossier from '@/client/components/console/parliament/ConsoleParliamentCareerDossier.vue';
import {EffectItemsInput, parliamentEffectItems} from '@/client/console/parliament/parliamentEffectsModel';
import {actionsZoneStep, closeParliamentEffectsHost, openParliamentEffectsHost, settleParliamentEffectsHost, parliamentEffectsExplorerUi, parliamentEffectsHost} from '@/client/console/parliament/parliamentEffectsHost';
import {buildConsoleActionsModel, ConsoleActionGroup} from '@/client/console/consoleCardActions';
import {actionPreviewMap} from '@/client/console/actionPreviewStore';
import {parliamentActionSources} from '@/client/console/parliament/parliamentActionSources';
import {politicalEffectEntries} from '@/client/console/parliament/politicalEffects';
import {PoliticalEffectEntry} from '@/client/components/effects/effectExtraction';
import {politicalSources} from '@/client/console/parliament/politicalSources';
import ConsoleParliamentSeatPick from '@/client/components/console/parliament/ConsoleParliamentSeatPick.vue';
import ConsoleParliamentSitting from '@/client/components/console/parliament/ConsoleParliamentSitting.vue';
import ConsoleParliamentTableAnswer from '@/client/components/console/parliament/ConsoleParliamentTableAnswer.vue';
import ConsoleParliamentSupportMode from '@/client/components/console/parliament/ConsoleParliamentSupportMode.vue';
import ConsoleParliamentBannerMode from '@/client/components/console/parliament/ConsoleParliamentBannerMode.vue';
import ConsoleBannerCubeStage from '@/client/components/console/parliament/ConsoleBannerCubeStage.vue';
import {bannerCubeStageUp} from '@/client/console/parliament/bannerCubeStage';
import {bannerReadingOf, bannerStartParty, bannerStepStageOf} from '@/client/console/parliament/bannerPickModel';
import ConsoleParliamentDelegateMode from '@/client/components/console/parliament/ConsoleParliamentDelegateMode.vue';
import {delegateRing, DelegateStop, delegateStepStageOf, delegateStartIndex} from '@/client/console/parliament/delegatePickModel';
import {delegateRemovalFlow, registerDelegateRemovalHost} from '@/client/console/parliament/delegateRemoval';
import {GamepadIntent} from '@/client/gamepad/gamepadPollModel';
import {consoleActionOf} from '@/client/console/composables/consoleActionModel';
import {payoutDetailsAvailable, sittingPayoutDetailsOf} from '@/client/console/parliament/payoutDetailsModel';
import {resetSittingPayoutDetails, sittingPayoutDetails} from '@/client/console/parliament/sittingPayoutDetailsState';
import {conUiScale} from '@/client/console/consoleLayoutProfile';
import {ConsoleCommand} from '@/client/console/consoleCommandModel';
import {acceptsInput, backLabelForVerb, backVerbFor, WorkspacePhase} from '@/client/console/consoleWorkspaceFlow';
import {
  agendaViewOf, AgendaVm, buildParliamentView, emptyParliamentView, grantSupportOf, ParliamentPartyVm, ParliamentPromptBridge, ParliamentSlotVm, ParliamentTileVm,
  ParliamentViewVm, parliamentPromptBridge, PARTY_EFFECT_PLACES, partyActionStateOf, PartyActionStateVm, partyStateOf, PartyStateVm, resolutionActionStateOf, seatResponse,
} from '@/client/console/parliament/consoleParliamentModel';
import {influenceReadingOf} from '@/client/console/parliament/influenceReading';
import {sittingRiseStood} from '@/client/console/parliament/sittingRise';
import {PARLIAMENT_DOOR} from '@/client/console/parliament/parliamentDoorHandoff';
import {screenHandoffOwed, waitScreenHandoff} from '@/client/console/screenHandoff';
import {noteSittingWalkAtEnd, noteSittingWalkStep, sittingKeyOf} from '@/client/console/parliament/sittingWalkOwed';
import {
  armDelegatePickFlow, armGrantVoteFlow, rememberGrantCursor, rememberedGrantCursor, armSupportPickFlow, armBannerPickFlow, parliamentBannerUp, parliamentDelegateUp, consoleParliamentUi, notePlayedSittingStage, parliamentSupportUp, parliamentCrumbCommitted, parliamentCrumbStage, parliamentCrumbSubject, WALK_SEAT_STAGE_KEY, ParliamentStage,
  parliamentFlow, parliamentFlowHeldBy, parliamentSittingUp, parliamentStageKind, parliamentVoteInFlight, parliamentVoteUp, pulseParliamentChair, resetParliamentFlow,
  setParliamentRootEl, sittingSessionKnown, sittingStagePlayed, takeParliamentFlow,
} from '@/client/console/parliament/consoleParliamentFlow';
import {
  parliamentRewardPending, parliamentRewardState, releaseParliamentRewards, takeTileReceipt,
} from '@/client/console/parliament/parliamentRewardBeat';
import {TableReceipt, tableReceiptState, tableReceiptsOwed} from '@/client/console/parliament/tableReceiptBeat';
import {deliverRulingChangeDraws, letRulingChangeParkGo, openRulingChangePark, releaseOrphanRulingRatings, releaseUntoldRulingRatings} from '@/client/console/parliament/rulingChangeDraw';
import ConsoleParliamentDrawStage from '@/client/components/console/parliament/ConsoleParliamentDrawStage.vue';
import {currentRevealEvent, DrawnCardEntry} from '@/client/components/drawnCards/drawnCardsState';
import {CardDrawRevealSource} from '@/common/models/CardDrawRevealModel';
import {
  noteParliamentDrawPaneIn, noteParliamentDrawPaneOut, PARLIAMENT_DRAW_READY_NET_MS, parliamentDrawsSettled,
  newParliamentDrawHostId, parliamentDrawStanding, parliamentDrawZone, parliamentOwnsRevealBatch, refuseParliamentDraw, setParliamentDrawHost,
} from '@/client/console/parliament/parliamentDraw';
import {sittingSeededLive} from '@/client/console/parliament/parliamentSittingSeed';
import {
  parliamentWorldBeatState, runTrackMoveBeat, runWorldMoveBeat, seatTileOwed, takeWorldReceipt, trackMoveOwed, worldMoveOwed, worldReceiptOwed,
} from '@/client/console/parliament/parliamentWorldBeat';
import {
  sittingPageAuto, sittingPositionOf, SittingPosition, sittingPrimaryKey, sittingRewardSettled, SittingStage, sittingStageAt, sittingStageKey,
  sittingBodyOf, SittingBody, sittingStartPage, sittingWorkspacePhase, verdictStandsAt, sittingStepTakesStage, sittingCloseKey, sittingCloseLeadsTo as sittingCloseLeadsToOf,
  parliamentSittingLive, SITTING_HOSTED_STEPS, sittingFieldOf, sittingStepHoldsThePad,
} from '@/client/console/parliament/consoleSittingFlow';
import {colonyLedgerOf, ColonyLedgerReading} from '@/client/console/parliament/colonyLedgerModel';
import {
  agendaReactionResourceKey, agendaReactionStageKey, careerAgendaTold, careerPausedAt, careerResumeOwed, noteCareerAgendaTold, noteCareerResumed, questReactionOf,
} from '@/client/console/parliament/agendaReaction';
import {
  askTableAnswer, endTableAnswerAsk, noteTableAnswerPaneIn, playTableAnswer, releaseTableAnswers, TABLE_ANSWER_BUDGET_MS, tableAnswerAskOf, tableAnswerOwedTo,
  tableAnswerState, TableAnswer, TableAnswerAsk,
} from '@/client/console/parliament/tableAnswerBeat';
import {CardModel} from '@/common/models/CardModel';
import {getResolution} from '@/client/parliament/ClientParliamentManifest';
import {parliamentHolds, resetParliamentHolds} from '@/client/console/parliament/parliamentDisplayHolds';
import {
  armChairmanQuestFlow, chairmanQuestFlow, chairmanQuestGateOf, chairmanQuestStageKey, releaseChairmanQuestHolds, resetChairmanQuestFlow,
} from '@/client/console/parliament/consoleChairmanQuest';
import {registerFrameQuestionDoor} from '@/client/console/frameQuestionDoor';
import {frameRecordsAreCurrent, liftFramePicture, presentFrameRecords, releaseFrameRecords} from '@/client/console/frameOwnedRecords';
import {
  chairmanQuestBeatActive, finishChairmanQuestBeats, killChairmanQuestBeats, noteChairmanQuestAnswer, noteChairmanQuestHandedBack, playChairHandover, startChairmanQuestBeats, CHAIRMAN_QUEST_BUDGET,
  chairmanQuestAwaitsReaction, noteChairmanQuestReactionAnswered, chairmanQuestStalled, settleChairmanQuestBeats, hurryChairmanQuestReaction,
} from '@/client/console/parliament/chairmanQuestDirector';
import {onSubmitSettled, transportRequestInProgress, transportState} from '@/client/console/transport/gameTransport';
import {SittingBeat, sittingBeats} from '@/client/console/parliament/sittingBeats';
import {
  finishSittingMotion, killSittingMotion, playSittingStage, resetSittingDirector, sittingMotion, sittingMotionActive, SittingDirectorContext,
} from '@/client/console/parliament/sittingDirector';
import {probeTick} from '@/client/console/probeTick';
import {AnimationHold, beginAnimationHold} from '@/client/components/presentation/animationHold';
import {agendaWalkFlow, releaseAgendaWalkHolds, releaseAgendaWalkQuest, takeQueuedAgendaWalk} from '@/client/console/parliament/agendaWalk';
import {
  NEUTRAL_RALLY_RAIL_KEY, neutralRallyFlow, rallyCounted, rallyCubeLifted, rallySupportLanded, rallySupportRead, rallyVoteLanded, releaseNeutralRallyHolds,
  takeQueuedNeutralRally,
} from '@/client/console/parliament/neutralRally';
import {NeutralRallyHandle, neutralRallyHoldMs, runNeutralRally} from '@/client/console/parliament/neutralRallyDirector';
import {flyRailReward} from '@/client/console/resourceTransfer/railReward';
import {plaquePlaceSelector} from '@/client/console/parliament/supportDiscardScene';
import {RALLY_COUNT_CHIP_ID} from '@/client/console/parliament/parliamentBand';
import {registerSupportDiscardHost, supportDiscardFlow} from '@/client/console/parliament/supportDiscard';
import {supportAreaOf, supportCursorOrder, supportStartParty, supportStepStageOf} from '@/client/console/parliament/supportPickModel';
import {BandBanner, BandDelegate, BandFocus, BandRally, BandSupport} from '@/client/console/parliament/parliamentBand';
import {BannerPromptMeta, DelegatePromptMeta, DelegateTargetProjection, GrantSeries, SupportPromptMeta} from '@/common/models/PlayerInputModel';
import {
  AGENDA_WALK_READ_MS, AgendaWalkHooks, AgendaWalkLeg, AgendaWalkRecordLike, AgendaWalkRewardStep, agendaWalkHoldMs, agendaWalkMotion, deliverAgendaStepReward,
} from '@/client/console/parliament/agendaWalkDirector';
import {ParliamentBeat} from '@/client/console/parliament/parliamentBeat';
import {
  finishParliamentFlights, flyDelegate, flySeatDelegate, hurriedParliamentWait, killParliamentFlights, parliamentFlightsAirborne, placeFigureRect, scheduleHurriedParliamentBeat,
  setParliamentFlightsHurried,
} from '@/client/console/parliament/parliamentFlights';
import {rivalVotes, runRivalVotes, settleRivalVotes} from '@/client/console/parliament/parliamentRivalVotes';
import {fitParliamentCards, freezeParliamentFit} from '@/client/console/parliament/parliamentCardFit';
import {parliamentCommandsOf} from '@/client/console/parliament/parliamentCommands';
import {ParliamentInspectRequest} from '@/client/console/parliament/parliamentInspect';
import {
  armPartyActionDescent, armResolutionActionDescent, navigateParliamentZones, parliamentBrowseInspectRequest, partyActionRefusal, resolutionActionRefusal,
} from '@/client/console/parliament/parliamentNavigation';
import {BenchSource, benchSourceOf, benchWarnOf} from '@/client/console/parliament/parliamentVoteView';
import {
  setWorkspaceFramePhase, setWorkspaceFrameSlot, setWorkspaceFrameStage, setWorkspaceFrameSubject, workspaceFrameAnchor,
  hostCarriesPlayersLook, workspaceFrameHasNested, workspaceFrameHost, workspaceFrameRenders, workspaceFrameStage, workspaceHostYieldsScene, workspaceStackCrumb,
  workspaceSceneHidden, workspaceFrameStand,
} from '@/client/console/consoleWorkspaceStack';
import {AGENDA_WALK_STEP_STAGE, DELEGATE_GRANT_STEP_STAGE, NEUTRAL_RALLY_STEP_STAGE, taskFor} from '@/client/console/consoleTaskRouter';
import {adoptWorkspaceFrame, frameServing, workspaceFrameIndex, workspaceFrameMounted, workspaceFrameParked, workspaceFramePhase, workspaceKindSpec} from '@/client/console/consoleWorkspaceStack';
import {Phase} from '@/common/Phase';
import {grantSeriesCountText, grantSeriesShown} from '@/client/console/parliament/grantSeries';
import {$t, translateText} from '@/client/directives/i18n';
import {promptIdentityKey} from '@/client/console/turnIntents';
import {useResizeObserver} from '@vueuse/core';
import {playBodyFold, playBodyUnfold, playZoneLayerEnter, pulseCarrier, settleRow} from '@/client/console/parliament/parliamentStageMotion';
import {killParliamentVoteMotion, Rect} from '@/client/console/parliament/consoleParliamentVoteMotion';
import {
  enactCarryRect, killParliamentEnactMotion, parkParliamentForEnact, playParliamentEnactEnter, playParliamentEnactFold,
} from '@/client/console/parliament/consoleParliamentEnactMotion';
// What this section DECIDES at its question door, the folds that door closes a finished stage by and a walk run's own
// identity live in the sibling module (the unit spec runs those bodies against a stub): each member below named like
// one of these is its one-line delegate over `port`.
import {
  closeStage as closeStageOf, foldFinishedStage as foldFinishedStageOf, overviewServesQuestion as overviewServesQuestionOf, ParliamentSectionPort,
  playWalkAnswer as playWalkAnswerOf, retireFinishedFlows as retireFinishedFlowsOf, retireQuestFlow as retireQuestFlowOf,
  serveStandingQuestion as serveStandingQuestionOf, standingQuestionReads, standingDoorOwed as standingDoorOwedOf, standingQuestionServed as standingQuestionServedOf,
  walkRunAlive as walkRunAliveOf, questDoorStands as questDoorStandsOf, seatDoorStands as seatDoorStandsOf, owedToTheNextFrame,
} from '@/client/components/console/consoleParliamentSectionLogic';
import {pageNow} from '@/client/console/kernel/flowClock';

/** How long a submit may stay unanswered before the stage gives the player back their hands (a net over a silent server — the tree's one wall-clock timer). */
const SUBMIT_SAFETY_MS = 6000;
/**
 * How long the safety may keep re-arming for a submit still parked behind the funnel or still on the wire (inventory P4):
 * past this the wait is a mutual one — the funnel's awaited gates read this very stage — and the stage is given back
 * (the press can be made again), said once on the wait graph's worklist.
 */
const SUBMIT_SAFETY_MAX_MS = 30_000;

/**
 * THE SITTING'S STAGE ZONE — the one selector every hosted step of the sitting is teleported into (the shell
 * names it for the picker / the take; the Parliament FRAME publishes it as its slot for a step that is a
 * workspace frame of its own — the hand in its discard mode).
 */
const STAGE_ZONE_SELECTOR = '.con-parl [data-embed-slot="parliament-stage"]';

/** One press of ↑/↓ (or a flick of the right stick) inside «ПОДРОБНОСТИ ВЫПЛАТ» — about one table row (logical px). */
const PAYOUT_DETAILS_SCROLL_PX = 120;

defineOptions({name: 'ConsoleParliamentSection'});
const props = defineProps({
  playerView: {type: Object as PropType<PlayerViewModel>, required: true},
  /** The shell plays this section's LEAVE (v3 В1): the surface is latched on the last coherent view until the unmount. */
  leaving: {type: Boolean, default: false},
  myTurn: {type: Boolean, default: false},
  awaitingInput: {type: Boolean, default: false},
  /**
   * HOSTED AS A STEP of another workspace (the embed contract, rule 1): the
   * shell strips the frame, the header and the `con-ws` marker; the crumb is
   * the host's (this surface hands its stage UP — «КОЛОНИИ › ВЕНЕРА ›
   * ГОЛОСОВАНИЕ»); logic, state and the submit path are untouched.
   */
  embedded: {type: Boolean, default: false},
  /**
   * WARMED (PL-127): mounted by the shell ahead of its frame — invisible in the hand's zone while a play's
   * landing ritual plays, so the hosted step's rise is one class flip and its CSS entry, never a mount. While
   * warm the surface is laid out and fitted but shows nothing, publishes no stage, opens no pose and plays no
   * beat (the owed record is read only once the frame stands — `walkOwedSeq` / `rallyOwedSeq`).
   */
  warm: {type: Boolean, default: false},
  /**
   * A STAGED VOTE (a card that places a delegate by being played — Turmoil Redux TR03): the play
   * preview's staged grant, held by the shell's staged-play store while the resolution is chosen HERE.
   * It is the bridge's SECOND source of a grant — the vote mode then serves it through its one code
   * path; nothing has been sent, and the confirm is the play's one submit (the shell's funnel).
   */
  stagedVote: {type: Object as PropType<StagedVoteModel | undefined>, default: undefined},
  /** …and what the commit charges for the card, as the composer settled it — the mode's locked receipt. */
  stagedReceipt: {type: Object as PropType<StagedReceipt | undefined>, default: undefined},
  /** …and the FLOW the staged door commits: a card's play (TR03) or a blue card's action (TR15 — A «Подтвердить»). */
  stagedFlow: {type: String as PropType<'play' | 'action'>, default: 'play'},
});
const emit = defineEmits(['close', 'submit', 'notice', 'inspect', 'inspect-source', 'open-action', 'open-resolution-action', 'flow-complete', 'collapse', 'staged-back', 'to-board']);

/**
 * THE PORT of `consoleParliamentSectionLogic.ts` — what its bodies read, write and call of this section. Accessors
 * and arrows, never values: it is read lazily (inside a function), so it stands above the declarations it names.
 */
const port: ParliamentSectionPort = {
  // ── props
  get warm() {
    return props.warm;
  },
  get leaving() {
    return props.leaving;
  },
  get embedded() {
    return props.embedded;
  },
  // ── computeds the bodies read
  get sittingUp() {
    return sittingUp.value;
  },
  get sittingWaits() {
    return sitting.value !== undefined && !sittingUp.value;
  },
  get sittingHostsQuestion() {
    return !sittingForeignQuestion.value;
  },
  get questGate() {
    return questGate.value;
  },
  get rallyOwedHere() {
    return rallyOwedSeq.value > 0 && neutralRallyFlow.beat !== 'done';
  },
  get bridge() {
    return bridge.value;
  },
  // ── state the bodies WRITE
  get reconciledKey() {
    return reconciledKey.value;
  },
  set reconciledKey(now) {
    reconciledKey.value = now;
  },
  get walkOwed() {
    return walkOwed.value;
  },
  set walkOwed(now) {
    walkOwed.value = now;
  },
  // ── the mode stages standing on their template refs, by their ref keys — what the module asks of each is
  //    `closeFinished()` (`foldFinishedStage`): a mode's `defineExpose` owes it to this line
  get refs() {
    return {supportMode: supportMode.value ?? undefined, bannerMode: bannerMode.value ?? undefined, delegateMode: delegateMode.value ?? undefined}; // → `.closeFinished()`
  },
  // ── the delegated members, called through the port
  standingDoorOwed: () => standingDoorOwed(),
  standingQuestionServed: () => standingQuestionServed(),
  overviewServesQuestion: () => overviewServesQuestion(),
  foldFinishedStage: () => foldFinishedStage(),
  retireFinishedFlows: () => retireFinishedFlows(),
  retireQuestFlow: () => retireQuestFlow(),
  closeStage: () => closeStage(),
  walkRunAlive: (seq) => walkRunAlive(seq),
  // ── the section's other members
  voteModeNow: () => voteModeNow(),
  reconcileStandingPrompts: () => reconcileStandingPrompts(),
  playHostedAnswer: (answer, alive, done) => playHostedAnswer(answer, alive, done),
  $nextTick: (fn) => nextTick(fn),
};

// The section's own scope (architecture v2 — PLAN §10 · C1): its two nets are timers of it, taken back with it.
const flowScope = useFlowScope('console-parliament-section');
/** This section has stood (it was mounted): a sitting that begins from here on rises in place (`riseInPlace`). */
let sectionStood = false;
/** …and its rise waits for what the screen still owes the player. */
let risingInPlace = false;
// …and its id as a draw host (`parliamentDraw.ts` — the answer of one section never erases another's).
const drawHostId = newParliamentDrawHostId();

// The flow record is the section's own: a fresh Parliament starts on its
// browse layer. ABOVE every declaration, so BEFORE the watchers: an
// `immediate` one (the sitting, a standing chairman-seat pick) opens its
// stage at setup — a reset standing after them wiped the stage they had
// just opened. The DISPLAY HOLDS are NOT reset here (v2): they outlive the
// section — a collapsed or yielded sitting resumes its walk over the table
// as it stood.
resetParliamentFlow();
// …AND THIS INSTANCE HOLDS IT from here — until a section set up after it takes it (`consoleParliamentFlow.ts`
// § WHICH SECTION HOLDS THE FLOW): a Vapor teardown is a post-render effect, so an instance that leaves in its
// successor's flush runs its teardown after the successor opened its stage, and must then touch nothing shared.
const flowToken = takeParliamentFlow();
// …AND THE RECORDS THIS INSTANCE PLAYS ARE ITS FRAME'S (frame identity — `frameOwnedRecords.ts`): each is stamped with
// the frame that stands when it leaves its rest, so this section takes its frame BEFORE any watcher below makes one —
// whatever another frame left standing is rested here by its module's own reset (nothing, on every road the shell
// knows: an instance that plays another frame's record is unmounted before this one is set up). A WARM mount stands
// for no frame yet: the pose it arms is nobody's until its unveil.
if (!props.warm) {
  presentFrameRecords('parliament', 'mount');
}

const supportMode = useTemplateRef<ExposedOf<typeof ConsoleParliamentSupportMode>>('supportMode');
const bannerMode = useTemplateRef<ExposedOf<typeof ConsoleParliamentBannerMode>>('bannerMode');
const delegateMode = useTemplateRef<ExposedOf<typeof ConsoleParliamentDelegateMode>>('delegateMode');
const rootEl = useTemplateRef<HTMLElement>('rootEl');
const voteMode = useTemplateRef<ExposedOf<typeof ConsoleParliamentVoteMode>>('voteMode');
const fieldEl = useTemplateRef<HTMLElement>('fieldEl');
const midEl = useTemplateRef<HTMLElement>('midEl');
const seatPick = useTemplateRef<ExposedOf<typeof ConsoleParliamentSeatPick>>('seatPick');
const sittingEl = useTemplateRef<{scrollDetails?: (dy: number) => void}>('sitting');
const agenda = useTemplateRef<ExposedOf<typeof ConsoleParliamentAgenda>>('agenda');
const effectsStep = useTemplateRef<ExposedOf<typeof ConsoleParliamentEffectsStep>>('effectsStep');
const tableTierEl = useTemplateRef<HTMLElement>('tableTierEl');
/**
 * The BOARD CELL that granted the delegate being placed (Vastitas Borealis' Viking) — latched from the live grant
 * so the head keeps naming it while the cube lands (the prompt is gone by then), let go when the vote ends.
 */
const cellGiverLatch = ref<ChoiceContextSource | undefined>(undefined);
/** «ПРИЁМКА»'s readiness net: armed while a hosted batch waits for a stage that has not entered. */
let cancelDrawNet: (() => void) | undefined;
/** The chairman quest's DOSSIER stands over the hall (X on the quest — Парламент v8 § 7). */
const questDossierOpen = ref(false);
/** …and the career's (X on the career). */
const careerDossierOpen = ref(false);
/** The seat / sitting stage is folding back — its DOM stays for the leave beat. */
const stageLeaving = ref(false);
/** THE HEAD'S LEAVE LATCH (TRP1): «this surface was the start's scene step» and the stack crumb it last drew —
 *  kept through the dissolve after the frame has left the stack, so the head leaves whole (never re-read). */
const sceneStepLatch = ref(false);
const headLatch = ref<ReturnType<typeof workspaceStackCrumb>>(undefined);
/** The series count the head showed last while the frame stood — the leave keeps it (the head leaves whole). */
const seriesLatch = ref<GrantSeries | undefined>(undefined);
/**
 * THE LEAVE LATCH (v3 В1): the last COHERENT player view, frozen when the surface starts leaving —
 * the phase's end (the sitting's data gone in the same response that closes the frame), the flow's
 * conclusion, B's «свернуть», the yield to the board. Every computed reads `pv` (this or the live
 * prop), so no tier re-computes on its way out: the surface leaves WHOLE, as one motion.
 */
const frozenView = ref<PlayerViewModel | undefined>(undefined);
/** The submit safety's cancel — `undefined` while no safety stands. */
let cancelSubmitSafety: (() => void) | undefined;
/** When the safety was first armed for the submit standing now (its re-arms are bounded — P4). */
const submitSafetySince = ref(0);
/** The server's answer key at the submit — the answer is whatever changes it. */
const submittedKey = ref('');
/**
 * A SUBMIT PARKED BEHIND A BUSY FUNNEL: the transport REFUSES a second submit while the previous one is still
 * being presented (`isServerSideRequestInProgress` stands through every cinematic gate) — and refuses it
 * SILENTLY. A Parliament door that opens in the very flush that applied the previous answer (the chairmanship
 * gate raised by the card that completed the quest) used to lose its answer there: the stage stood
 * «submitting» with nothing on the wire, and the flow froze until a reload. The response waits here instead and
 * goes out the moment the funnel is free (`transportBusy` watcher).
 */
const parkedSubmit = ref<InputResponse | undefined>(undefined);
/** The answer key a prompt-reconcile last ran for — one pass per server position, never a loop. */
const reconciledKey = ref('');
let stopFitObs: (() => void) | undefined;
/** The shell's question door for this section (`frameQuestionDoor.ts`) — retracted with the section. */
let stopQuestionDoor: (() => void) | undefined;
/** The running walk's ONE end (`playOwedWalk`) — what its hold's ceiling calls (ledger HC). */
let walkExpire: (() => void) | undefined;
/** The chairman-seat pick: the cube's rect on the card at the submit (the flight's source). */
const seatFrom = ref<Rect | undefined>(undefined);
/** The parties tier's rect at the press — the seat / sitting stage unfolds from it. */
const stageFromRect = ref<Rect | undefined>(undefined);
/** The stage is unfolding — a walk queued meanwhile starts on the unfold's end. */
const stageEntering = ref(false);
/**
 * The reward stage is TAKING THE FIELD (the overview recedes, the enacted card FLIPs onto its hero
 * slot): a wave that would leave the ledger's rows waits for the card to land — the cause before the
 * effect. Cleared by the entrance's own end, which re-queues the walk.
 */
const fieldSettling = ref(false);
/**
 * THE LEDGER CAME BACK after a hosted step (Colonial Affairs): its rows now read what the step paid, and
 * that reading is OWED a beat before the walk may leave the page — a ledger that flashes «получено» for one
 * frame and turns into the renewal has not been read. Cleared by the read beat the walk plays for it.
 */
const ledgerReadOwed = ref(false);
/** The step door as last PUBLISHED (post-flush) — what a pre-flush watcher may still read as «a step was open». */
const stepOpenMirror = ref(false);
/** «КАРЬЕРА»: the walk's animation hold (sized to the walk) and the read beat after the last landing. */
let walkHold: AnimationHold | undefined;
let walkReadBeat: ParliamentBeat | undefined;
/** «КРЕСЛО» (TR76): the seat beat's own waits — killed with the walk, fired at once by «дожать». */
const walkSeatBeats: Array<ParliamentBeat> = [];
/** «ДЕЛЕГАТЫ»: the rally's animation hold (sized to its cubes and marks) and the phrase in flight. */
let rallyHold: AnimationHold | undefined;
let rallyHandle: NeutralRallyHandle | undefined;
/** THE WALK is running (the director turning the sitting's pages) — a step that arrives meanwhile is picked up by its loop. */
const walking = ref(false);
/** A walk is queued for the next probe tick (idempotent). */
const walkQueued = ref(false);
/** Something asked for a walk WHILE one ran — re-run once it ends. */
const walkOwed = ref(false);

/** The Parliament's scene is off the screen (collapsed / parked / aside for the board, or its task set aside). */
const sceneHidden = computed((): boolean => {
  return workspaceSceneHidden('parliament');
});
const flow = parliamentFlow;
const flightsAirborne = computed((): boolean => {
  return parliamentFlightsAirborne();
});
/** Rival delegates queued to fly in (the watcher above flies them once the table has rendered). */
const rivalQueue = computed((): number => {
  return rivalVotes.queue.length;
});
/** THE VIEW THIS SURFACE READS: the leave latch while leaving, the live prop otherwise (v3 В1). */
const pv = computed((): PlayerViewModel => {
  return frozenView.value ?? props.playerView;
});
const model = computed((): ParliamentModel | undefined => {
  return pv.value.game.parliament;
});
const viewerColor = computed((): Color | undefined => {
  return pv.value.thisPlayer?.color;
});
const viewerParticipates = computed((): boolean => {
  return view.value.viewer?.participates === true;
});
const view = computed((): ParliamentViewVm => {
  const modelNow = model.value;
  return modelNow === undefined ? emptyParliamentView() : buildParliamentView(modelNow, viewerColor.value, pv.value.players);
});
const bridge = computed((): ParliamentPromptBridge => {
  return parliamentPromptBridge(pv.value.waitingFor, props.stagedVote);
});
/** A delegate GRANT whose giver is a BOARD CELL (the live prompt's `choiceContext.source`), else undefined. */
const liveCellGiver = computed((): ChoiceContextSource | undefined => {
  const source = bridge.value.grant?.model.choiceContext?.source;
  return source?.kind === 'space' ? source : undefined;
});
/**
 * WHO ASKED, when it is a board cell: the ONE source plate (`ConsoleSourceDock`) the payment, the task host and
 * the colony pick wear — «ИСТОЧНИК · Место посадки «Викинга-1» [делегат]» — at the head's right edge, standalone
 * only (hosted, the host's crumb carries the flow).
 */
const cellGiverView = computed((): PromptSourceView | undefined => {
  const source = liveCellGiver.value ?? cellGiverLatch.value;
  return source === undefined || props.embedded || parliamentFlow.stage !== 'vote' ? undefined : choiceSourceView(source);
});
/**
 * THE NEUTRAL SUPPLY IS A SOURCE TOO — while the vote mode stands behind a door that also pays the
 * selected card's party and at least one neutral delegate would land: two sources (the viewer's
 * reserve, the common supply), two addressees, both marked on the bench before the press.
 */
const neutralSource = computed((): boolean => {
  if (parliamentFlow.stage !== 'vote') {
    return false;
  }
  const slot = focusedSlot.value;
  return slot !== undefined && (grantSupportOf(bridge.value.grant, slot.party)?.gained ?? 0) > 0;
});
/**
 * A nested frame (the action workspace) took the SCENE — this screen yields and waits. A frame this
 * one hosts as an EMBEDDED step (the hand in its discard mode, inside the sitting's zone — the
 * registry's `frameSteps`) is not a hand-over: the screen stays, the step stands inside it.
 */
const sceneHandedOver = computed((): boolean => {
  return workspaceHostYieldsScene('parliament');
});
/**
 * ТЕЛО СРЕДНЕЙ ЗОНЫ (v5): the row of parties by default, an embedded STEP while the seat works, the
 * RESULTS panel at the end. Derived once (`sittingBodyOf`) — never decided per case.
 */
const sittingBody = computed((): SittingBody => {
  return sittingBodyOf(sittingStage.value, sittingField.value);
});
/**
 * THE ROW'S RESTING POSE. Parked means SHUT — invisible and untouchable — and it is applied only when
 * the drawer is not moving: during the swap the tiles are the director's, and a tier faded by CSS on
 * top of them would swallow the motion whole.
 */
const rowParked = computed((): boolean => {
  return stagePanelUp.value && !stageLeaving.value && !stageEntering.value;
});
/** The body has left the row: a step or the results panel stands in its place. */
const sittingReading = computed((): boolean => {
  return sittingUp.value && sittingBody.value !== 'parties';
});
/** The body is NOT the row: the sitting in a step / the results, the table's answer, a drawn card. */
const stagePanelUp = computed((): boolean => {
  const kind = parliamentStageKind();
  return (kind === 'sitting' && sittingReading.value) || answerStageUp.value || drawStageUp.value;
});
/**
 * THE HALL'S VOTE (Парламент v8 § 5) — on EVERY door (the owner, 2026-10-19: «голосование должно быть идентично
 * независимо от того, откуда оно открыто»): the viewer's own Parliament, the staged card doors hosted in the hand /
 * the action composer, the Redux Venus's grant in the colonies. Only a WARMING mount (invisible, no vote) is not.
 */
const hall = computed((): boolean => {
  return !props.warm;
});
const voteUp = computed((): boolean => {
  return parliamentVoteUp();
});
const stageKind = computed((): ParliamentStage => {
  return parliamentStageKind();
});
const sittingUp = computed((): boolean => {
  return parliamentSittingUp();
});
/** The director's live state (the peek, the playing stage). */
const motion = sittingMotion;
/** THE SITTING'S BEATS — pure over the phase's summary (`sittingBeats.ts`). */
const sittingBeatList = computed((): Array<SittingBeat> => {
  const summary = model.value?.phase?.summary;
  return summary === undefined ? [] : sittingBeats(summary, viewerColor.value, 'live');
});
// ── the SITTING (the political phase's own flow) ───────────────────
/**
 * WHERE THE SITTING STANDS — the server's step, the viewer's own gate
 * prompt, the seats still awaited, the seat's own ask (a pick / a take /
 * a tile) or the wait for another's; undefined outside a live political
 * phase the viewer takes part in. Every stage below derives from it.
 */
const sitting = computed((): SittingPosition | undefined => {
  return sittingPositionOf(model.value, pv.value.waitingFor, viewerColor.value);
});
/** The sitting's server step — its change re-seats the walk. */
const sittingStepKey = computed((): string => {
  const p = sitting.value;
  return p === undefined ? '' : `${p.generation}:${p.step}`;
});
/** The stage on screen: the position's pages under the local cursor. */
const sittingStage = computed((): SittingStage => {
  const p = sitting.value;
  return p === undefined ? 'verdict' : sittingStageAt(p, parliamentFlow.sittingPage);
});
/**
 * THE COLONY LEDGER the enacted resolution pays this seat (Colonial Affairs) — undefined for every
 * other resolution and for a seat outside the parliament. Read LIVE: the rows' states follow the
 * viewer's own records as they arrive (`colonyLedgerOf`, the one reading every surface shares).
 */
const sittingLedger = computed((): ColonyLedgerReading | undefined => {
  const id = model.value?.phase?.summary?.enacted.resolution;
  const resolution = id === undefined ? undefined : getResolution(id);
  return colonyLedgerOf(resolution, model.value, viewerColor.value, {enacted: true, live: true});
});
/**
 * THE FIELD AND THE STEP'S DOOR (`sittingFieldOf`): the reward stage HOLDS THE FIELD while a hosted
 * step (the pick, the take, the discard) stands in its zone — but not before the reward that arrived
 * WITH the ask has played: the payout's wave first, then the take deals (one press, several effects —
 * the surfaces go in turn) — and for the whole reward page when the resolution reads a LEDGER, whose
 * rows are the wave's own sources.
 */
const sittingFieldState = computed((): {pose: boolean, stepOpen: boolean} => {
  const p = sitting.value;
  if (!sittingUp.value || p === undefined) {
    return {pose: false, stepOpen: false};
  }
  const field = sittingFieldOf(sittingStage.value, p.rewardStep, rewardPending.value, sittingLedger.value !== undefined, stepFrameNested.value, tableReceiptOwed.value,
    sittingAnswerUp.value);
  // «ПРИЁМКА»: the draw layer stands on the reward chassis — the field takes the stage for it (the door stays the
  // hosted steps' own: a draw is the reveal's, never a step teleported through the frame's slot).
  return sittingDrawUp.value ? {pose: true, stepOpen: field.stepOpen} : field;
});
/** «ОТВЕТ СТОЛА» (TR78): the receipt on the answer stage / the question standing on it — the ONE stage's state (`tableAnswerBeat`). */
const tableAnswerShowing = computed((): TableAnswer | undefined => {
  return tableAnswerState.showing;
});
const tableAnswerAsking = computed((): TableAnswerAsk | undefined => {
  return tableAnswerState.asking;
});
/** The asker's LIVE model — the viewer's own tableau entry (its face, its count). */
const answerAskerModel = computed((): CardModel | undefined => {
  const asker = tableAnswerShowing.value?.asker ?? tableAnswerAsking.value?.asker;
  return asker === undefined ? undefined : pv.value.thisPlayer?.tableau?.find((c) => c.name === asker);
});
/** The section's own stage layers stand only where the sitting does not hold the stage. */
const ownStageLayersFree = computed((): boolean => {
  return !(stageKind.value === 'sitting' && sitting.value !== undefined);
});
/** The section's OWN answer stage kind (the quest's step, a card's walk): no sitting stands to host it as a layer. */
const answerStageUp = computed((): boolean => {
  return (tableAnswerShowing.value !== undefined || tableAnswerAsking.value !== undefined) && !sittingUp.value;
});
/**
 * THE SITTING HOSTS THE ANSWER AS A LAYER of its reward chassis: a receipt the director stands (whichever page), a
 * question on the reward page (a law's step — the hosted step's own door), or on the enactment page once its
 * ПОВЕСТКА has played (the winner's step — the chain's pause).
 */
const sittingAnswerUp = computed((): boolean => {
  if (!sittingUp.value) {
    return false;
  }
  if (tableAnswerShowing.value !== undefined) {
    return true;
  }
  if (tableAnswerAsking.value === undefined) {
    return false;
  }
  return sittingStage.value === 'reward' || (sittingStage.value === 'enact' && careerAgendaTold(sittingKey.value));
});
/** The stage panel's KIND class — the section's own answer stage wears its own paint. */
const stagePanelKind = computed((): string => {
  return answerStageUp.value ? 'answer' : drawStageUp.value ? 'draw' : stageKind.value;
});
/**
 * «ПРИЁМКА» — MAY THIS SECTION HOST A DRAW right now (`parliamentDraw.ts` ownership): a Parliament on screen —
 * the viewer's own, or the one a card's walk stands in the hand / the start (`embedded` — the walk's card step is
 * received where the marker walked, never in a band over the hand) — never a nested scene's yield or a warming
 * mount; and, inside a sitting, a page with a reward chassis to stand the layer on (the enactment's tail, the
 * Career's walks). Anywhere else the ordinary reveal presents the batch at once (never held for a stage that
 * cannot come).
 */
const drawHostable = computed((): boolean => {
  if (props.warm || sceneHandedOver.value) {
    return false;
  }
  return !sittingUp.value || sittingStage.value === 'enact' || sittingStage.value === 'reward';
});
/** The batch the Parliament hosts now — the reveal queue's head, when it is the Parliament's own family. */
const drawBatch = computed((): DrawnCardEntry | undefined => {
  const ev = currentRevealEvent();
  return parliamentOwnsRevealBatch(ev) ? ev : undefined;
});
const drawSource = computed((): CardDrawRevealSource | undefined => {
  return drawBatch.value?.source;
});
/** The card that drew (a card's answer to a change of power) as the viewer holds it — the hero's live face. */
const drawHeroModel = computed((): CardModel | undefined => {
  const source = drawSource.value;
  return source?.type === 'ruling-change' ? pv.value.thisPlayer?.tableau?.find((c) => c.name === source.cardName) : undefined;
});
/** The section's OWN draw stage kind (the quest, a card's walk): no sitting stands to host it as a layer. */
const drawStageUp = computed((): boolean => {
  return drawBatch.value !== undefined && !sittingUp.value;
});
/** …and the sitting's LAYER (the enactment's tail, the Career's walks on the reward page). */
const sittingDrawUp = computed((): boolean => {
  return drawBatch.value !== undefined && sittingUp.value;
});
/** A hosted batch waits for a stage that has not entered yet — the readiness net watches this. */
const drawAwaitingZone = computed((): number | undefined => {
  const batch = drawBatch.value;
  return batch !== undefined && parliamentDrawZone() === '' ? batch.id : undefined;
});
/**
 * THE QUESTION THE TABLE ASKS, with its host, as a stable KEY (a watcher's edge, never an object's identity): the
 * quest's once its flow holds for it (`beat === 'reaction'`), the sitting's winner step once its ПОВЕСТКА has
 * played, a law's step while the sitting stands. '' = nothing to stand on the stage.
 */
const hostedAnswerAskKey = computed((): string => {
  const ask = hostedAnswerAsk();
  return ask === undefined ? '' : `${ask.host}|${ask.cause}|${ask.asker}|${ask.resource}|${ask.amount}`;
});
/**
 * A RECEIPT OF THE TABLE is owed or standing (Sponsored Projects — a card payout that asked nobody): the reward
 * stage holds its field and its page for it, and the walk plays its beat (`sittingDirector.beatReceipt`).
 */
const tableReceiptOwed = computed((): boolean => {
  void tableReceiptState.owed.length;
  void tableReceiptState.showing;
  return tableReceiptsOwed();
});
/** The receipt standing in the zone now (the director stands it, the director takes it down). */
const tableReceiptShown = computed((): TableReceipt | undefined => {
  return tableReceiptState.showing;
});
/**
 * A hosted step that is a workspace FRAME still stands INSIDE the Parliament (the colonies of the winner's
 * free colony — Colony Contest — after its pick was answered: the build's cube in flight, the tile's own
 * bonus asking). The stack is the one witness (`workspaceFrameHasNested`), and it is reactive: the field
 * and the door stay open for as long as the frame stands, and the walk holds the reward page (`mayLeave`).
 */
const stepFrameNested = computed((): boolean => {
  // (…a STEP's frame: a screen the player went to themselves stands OVER the sitting, never in its zone. Counted as a
  // step, the Colonies opened to look around held the zone for as long as they stood, and the table's receipt waited for
  // it to its ceiling — the bottle's game 251043, `sitting:receipt-ready`.)
  return workspaceFrameHasNested('parliament') && !hostCarriesPlayersLook('parliament');
});
/**
 * THE REWARD PAGE MAY BE LEFT NOW — the walk's own stop condition (`mayLeave`), as a reactive fact. The walk
 * STOPS on the reward page while any term holds it (a wave owed or in the air, a receipt, the ledger's read, a
 * hosted frame, the world's move) and resumes only when queued; a term whose falling edge has no watcher of its
 * own (a wave's last flight landing after the beat resolved) left the sitting on «Награда» for good (CI-like
 * box run, `console-parliament-colonial`: the stage never reached the results). The rising edge re-queues.
 */
const rewardPageLeavable = computed((): boolean => {
  const position = sitting.value;
  return sittingUp.value && position !== undefined && sittingStage.value === 'reward' && mayLeave('reward', position);
});
/**
 * A QUESTION THE SITTING DOES NOT HOST stands under it: a door's prompt of this section — a live delegate grant, a
 * support / banner / delegate pick — while the sitting's position reads NO ask of this seat (the resolution's own
 * questions are its hosted steps and its door placements; this one came from somewhere else).
 *
 * The case that found it (the autopilot in a real browser, CI run 45464328216 — game 55, 2026-11-24): Colony
 * Contest's free colony built on the Redux Venus. The tile pays «add 2 delegates to a resolution» — the Parliament's
 * own VOTE step, whose source is the COLONY, not the resolution. The colonies stand inside this very sitting, so the
 * step cannot be nested in them (a Parliament inside itself), and the sitting read «получено» with the question on
 * no surface. ONE section, one stage at a time: the sitting gives its stage to the question's mode and takes it back
 * when the answer has landed (`yieldSittingToQuestion`).
 */
const sittingForeignQuestion = computed((): boolean => {
  const p = sitting.value;
  if (p === undefined || !sittingUp.value || props.embedded || props.warm || props.leaving) {
    return false;
  }
  if (SITTING_HOSTED_STEPS.has(p.rewardStep) || p.rewardStep === 'placement') {
    return false;
  }
  const b = bridge.value;
  return (b.grant !== undefined && b.grant.staged !== true) || (b.supportPick !== undefined && b.supportPick.staged !== true) ||
    b.bannerPick !== undefined || (b.delegatePick !== undefined && b.delegatePick.staged !== true);
});
/**
 * …AND ITS DOOR: the page is QUIET — the wave landed, no receipt being read, nothing hosted in the zone (the colonies
 * that raised the question have LEFT: a host never drops its zone under a step standing in it), no card standing for
 * a take. One press, several effects — the surfaces go in turn.
 */
const sittingQuestionDoor = computed((): boolean => {
  return sittingForeignQuestion.value && !rewardPending.value && !parliamentRewardState.receiptShowing && !ledgerReadOwed.value &&
    !stepFrameNested.value && !sittingStepOpen.value && !tableReceiptOwed.value && !parliamentDrawStanding();
});
/** The stage's FIELD pose stands (the overview receded, the card on the hero slot, the zone open). */
const sittingField = computed((): boolean => {
  return sittingFieldState.value.pose;
});
/** …and its step is a whole workspace (the colonies): the zone takes the stage, the card stays home. */
const sittingFullStep = computed((): boolean => {
  return sittingStepTakesStage(sittingField.value, sitting.value?.rewardStep ?? 'reading', workspaceFrameHost('colonies') === 'parliament');
});
/** A hosted step may teleport INTO the zone right now (the ledger, if any, yields to it). */
const sittingStepOpen = computed((): boolean => {
  return sittingFieldState.value.stepOpen;
});
/** A reward wave is owed or in the air for this seat (the ledger's reactive fact). */
const rewardPending = computed((): boolean => {
  void parliamentRewardState.owed.length;
  void parliamentRewardState.flying.length;
  return parliamentRewardPending();
});
/** The records the ledger still owes — the watcher below queues the walk on the rising edge. */
const rewardsOwed = computed((): number => {
  return parliamentRewardState.owed.length;
});
/**
 * The results card's ROWS are hidden until the director's cascade reveals them — the panel itself stands
 * from the page turn (the body swapped to it), and its rows come in by the results beat. The physical part
 * of the sitting is the RENEWAL page's, so nothing flies under this panel any more. A RELOAD onto a
 * finished sitting marks every stage played with nothing playing, so the card simply stands.
 */
const resultsHidden = computed((): boolean => {
  return sittingStage.value === 'results' && !sittingMotion.resultsRevealed;
});
/**
 * The crumb's tail for the sitting's stage (`sittingStageKey`). The tail
 * names the hosted step only once its field has opened: while the wave
 * that arrived with the ask still plays, the page IS the reward — one
 * animation of the tail, forward, when the take deals.
 */
const sittingTail = computed((): string => {
  const p = sitting.value;
  if (p === undefined) {
    return '';
  }
  // A hosted step that is a workspace FRAME (the hand's discard, the colonies of the winner's free colony)
  // names the tail for as long as it stands — its own stage, which only ever advances («КОЛОНИИ» → the
  // colony picked up → its build), and which outlives the server's answer: the position reads «received»
  // the moment the pick is answered, while the cube is still flying inside the frame.
  if (stepFrameNested.value) {
    const nested = workspaceStackCrumb()?.stage;
    if (nested !== undefined && nested !== '') {
      return nested;
    }
  }
  if (payoutDetailsDoor.value && sittingPayoutDetails.open) {
    return 'Results · payouts';
  }
  // «ОТВЕТ СТОЛА» (TR78): the answer stage stands as a layer of the sitting — the tail names WHAT is put down
  // («ИСТРЕБИТЕЛЬ»), one step past the page's own word, and goes back to it once the stage has folded.
  if (sittingAnswerUp.value) {
    const showing = tableAnswerShowing.value;
    return showing !== undefined ? agendaReactionResourceKey(showing.resource) : agendaReactionStageKey(pv.value.waitingFor);
  }
  const step = SITTING_HOSTED_STEPS.has(p.rewardStep) && !sittingStepOpen.value ? 'received' : p.rewardStep;
  const wf = pv.value.waitingFor;
  return sittingStageKey(sittingStage.value, step, wf?.type === 'space' && wf.placementEffect === 'remove');
});
/** The sitting's identity for the session's memory of played stages (`generation:seq`). */
const sittingKey = computed((): string => {
  return sittingKeyOf(model.value?.phase);
});
/** The Agenda step the enactment lights — the winner's new position, once the marker has reached it. */
const sittingStep = computed((): number | undefined => {
  const summary = model.value?.phase?.summary;
  return sittingUp.value && sittingStage.value !== 'verdict' && parliamentHolds.agendaAwaits === undefined ? summary?.agenda?.to : undefined;
});
/**
 * «ПОДРОБНОСТИ ВЫПЛАТ»'s DOOR stands: the results page, its card revealed, and a law that paid some seat
 * (a quiet law has nothing to explain — no door, no cursor).
 */
const payoutDetailsDoor = computed((): boolean => {
  return sittingStage.value === 'results' && !resultsHidden.value &&
    payoutDetailsAvailable(sittingPayoutDetailsOf(model.value, model.value?.phase?.summary));
});
/** The sitting's A verb (undefined = A does nothing here). */
const sittingPrimary = computed((): string | undefined => {
  const p = sitting.value;
  // A LEAVING SURFACE ANSWERS NOTHING (FREEZE ZERO — the fifth hundred's game 1401): it paints the frozen view it left
  // with, and that view's gate is not the server's question any more (the close was answered; the draft's pick stands).
  // «К драфту» stood on it: every press posted an option against the live card pick — 400, «Error with input», the
  // safety re-armed the verb, thirteen times.
  if (p === undefined || sittingStepOpen.value || frozenView.value !== undefined) {
    return undefined;
  }
  const key = sittingPrimaryKey(p, parliamentFlow.sittingPage, consoleParliamentUi.boardDoorOpen);
  // The door to the board opens only once the wave that arrived with the tile has landed (the surfaces go in turn).
  if (key === 'Onto the board' && (rewardPending.value || walking.value)) {
    return undefined;
  }
  // The close names WHERE it leads when the next workspace is known («К драфту» — one press, the screen goes there).
  if (key === 'Close the sitting' && sittingStage.value === 'results') {
    return sittingCloseKey(sittingCloseLeadsTo.value);
  }
  return key;
});
/** Where the results page's close leads (the draft / the research buy), or undefined for the plain close. */
const sittingCloseLeadsTo = computed((): 'draft' | 'research' | undefined => {
  return sittingCloseLeadsToOf(pv.value, sitting.value);
});
/** The sitting's B verb label — from the workspace phase, so B can never say one thing and do another. */
const sittingBack = computed((): string | undefined => {
  // One logical level inside the results page: the step folds back onto the card.
  if (payoutDetailsDoor.value && sittingPayoutDetails.open) {
    return 'Back';
  }
  return backLabelForVerb(backVerbFor(sittingWorkspacePhase(sittingStage.value, false)));
});
const winningSlot = computed((): ParliamentSlotVm | undefined => {
  return view.value.slots.find((s) => s.isWinning);
});
const focusedSlot = computed((): ParliamentSlotVm | undefined => {
  return view.value.slots[parliamentFlow.slotIndex];
});
/** The resolution a LIVE grant's cursor stands on — remembered per prompt as it moves (PL-023: any park keeps it). */
const grantCursorInstance = computed((): string | undefined => {
  return parliamentFlow.stage === 'vote' && bridge.value.grant !== undefined && bridge.value.grant.staged !== true ?
    focusedSlot.value?.instance : undefined;
});
/** «ВАШИ ЭФФЕКТЫ»'s sources as SHOWN (the sitting's holds keep the previous government until its beat) — the block's and the step's one input. */
const effectsInput = computed((): EffectItemsInput => {
  return {
    view: view.value,
    ruler: parliamentHolds.rulerBefore ?? view.value.rulingParty,
    enacted: parliamentHolds.govBefore !== undefined ? parliamentHolds.govBefore.enacted : view.value.enacted,
    partyActionStates: partyActionStates.value,
    resolutionActionState: resolutionActionState.value,
  };
});
const effectsCount = computed((): number => {
  return parliamentEffectItems(effectsInput.value).length;
});
/** The step's module state (ONE FRAMEWORK С6) — the zone, the actions cursor; the explorer keeps its own. */
const effectsHost = parliamentEffectsHost;
const effectsExplorerUi = parliamentEffectsExplorerUi;
/**
 * «ВАШИ ЭФФЕКТЫ» — the seat's Parliament ACTIONS as the «Действия карт» groups: the same sources and builder as the
 * live workspace and Information's «Действия» (the server's verdicts on each tile), read-only here.
 */
const effectsHostGroups = computed((): ReadonlyArray<ConsoleActionGroup> => {
  const sources = parliamentActionSources({
    parliament: pv.value.game.parliament,
    color: viewerColor.value,
    viewerColor: viewerColor.value,
    waitingFor: pv.value.waitingFor,
  });
  return buildConsoleActionsModel([], actionPreviewMap(), new Map(), {availability: 'all', activation: 'all'}, undefined, 2, sources).groups;
});
/** …and its STANDING EFFECTS as the explorer's political entries (the third host of the effects explorer). */
const effectsHostEntries = computed((): ReadonlyArray<PoliticalEffectEntry> => {
  const parliament = pv.value.game.parliament;
  const names: Record<string, string> = {};
  for (const p of pv.value.players) {
    names[p.color] = participantDisplayName(p);
  }
  return politicalEffectEntries(politicalSources(parliament, viewerColor.value), {parliament, viewerColor: viewerColor.value, playerNames: names});
});
/** The action group under the step's cursor (undefined outside the actions zone). */
const effectsFocusedGroup = computed((): ConsoleActionGroup | undefined => {
  if (parliamentFlow.stage !== 'effects' || parliamentEffectsHost.zone !== 'actions') {
    return undefined;
  }
  return effectsHostGroups.value[parliamentEffectsHost.actionCursor];
});
const focusedParty = computed((): ParliamentPartyVm | undefined => {
  return parliamentFlow.zone === 'ruler' ?
    view.value.parties.find((p) => p.party === view.value.rulingParty) :
    view.value.parties[parliamentFlow.partyIndex];
});
/**
 * The vote's tile (the server's option as the workspace projects it) — or,
 * while a DELEGATE GRANT stands (the Redux Venus's «add 2 delegates to a
 * resolution»), the grant's own reading: available (the prompt IS the
 * availability), from the reserve, free. Never the action menu's vote, which
 * is a different question the server answers separately.
 */
const voteTile = computed((): ParliamentTileVm | undefined => {
  if (bridge.value.grant !== undefined) {
    return {
      id: 'vote', party: undefined, label: 'Vote', available: true, reason: '',
      usesLeft: undefined, usesPerGeneration: undefined, preview: [], source: 'reserve', cost: 0,
    };
  }
  return view.value.tiles.find((t) => t.id === 'vote');
});
/**
 * The bench's marked source: the place the next delegate leaves, or none
 * when there is nothing to send. A GRANT's cubes leave the RESERVE (the
 * lobby's cube is the generation's free vote and is never a bonus's to
 * spend), whatever the vote's own source would be.
 */
const benchSource = computed((): BenchSource => {
  if (bridge.value.grant !== undefined && parliamentFlow.voteSnapshot === undefined) {
    return (view.value.viewer?.reserve ?? 0) > 0 ? 'reserve' : 'none';
  }
  return benchSourceOf(view.value, parliamentFlow.voteSnapshot);
});
const benchWarn = computed((): boolean => {
  return benchWarnOf(benchSource.value, voteTile.value, pv.value.thisPlayer?.megacredits ?? 0);
});
/** The execution gate — the viewer's own action window (never a reason of its own). */
const canActNow = computed((): boolean => {
  return props.myTurn && props.awaitingInput;
});
const canVoteNow = computed((): boolean => {
  // A DELEGATE GRANT is the very decision the server is waiting on: the
  // «finish your current action first» gate (`canActNow`) describes THIS
  // prompt, so it can never be the reason the prompt cannot be answered.
  if (bridge.value.grant !== undefined) {
    return true;
  }
  return bridge.value.vote !== undefined && canActNow.value;
});
const partyStates = computed((): Array<PartyStateVm> => {
  const enactedEmpty = view.value.enacted === undefined;
  return view.value.parties.map((p) => partyStateOf(p, enactedEmpty));
});
const partyActionStates = computed((): Array<PartyActionStateVm> => {
  return view.value.parties.map((p) => partyActionStateOf(p, canActNow.value));
});
/** THE ENACTED RESOLUTION'S ACTION for the viewer (Open IP Trade) — the server's own verdict, the party state's twin. */
const resolutionActionState = computed((): PartyActionStateVm => {
  return resolutionActionStateOf(pv.value.game.parliament?.viewer?.resolutionAction, canActNow.value);
});
const agendaVm = computed((): AgendaVm => {
  return agendaViewOf(view.value);
});
const seatCandidates = computed((): Array<number> => {
  const parties = (bridge.value.seat as {parties?: Array<PartyName>} | undefined)?.parties ?? [];
  return view.value.slots.map((slot, i) => ({slot, i})).filter(({slot}) => parties.includes(slot.party)).map(({i}) => i);
});
/** «КРЕСЛО» — the seat pick stands (its press in flight too). */
const seatUp = computed((): boolean => {
  return stageKind.value === 'seat';
});
/** What each candidate costs — the server's rows. */
const seatTargets = computed((): ReadonlyArray<DelegateTargetProjection> => {
  return bridge.value.seat?.votePrompt?.targets ?? [];
});
function seatOwnerName(owner: DelegateOwner): string {
  return owner === 'neutral' ? translateText('Neutral') : displayNameForColor(pv.value.players, owner);
}
/** The figure the seat would take — the viewer's NEWEST on the resolution under the cursor (the rule's own pick). */
const seatTarget = computed((): {party: string, seq: number} | undefined => {
  const slot = focusedSlot.value;
  if (!seatUp.value || slot === undefined) {
    return undefined;
  }
  const mine = slot.votes.filter((vote) => vote.owner === viewerColor.value).map((vote) => vote.seq);
  return mine.length === 0 ? undefined : {party: slot.party, seq: Math.max(...mine)};
});
/**
 * THE CHAIRMAN-QUEST GATE stands for this seat — the server's own marker,
 * never a title. While it stands NOTHING of the quest is applied: the
 * marker is on its old step, the office untouched, the rating unchanged.
 */
const questGate = computed((): {generation: number} | undefined => {
  return chairmanQuestGateOf(pv.value.waitingFor);
});
/** The chairmanship flow's crumb tail — one word per stage («ЗАДАНИЕ» → «ПОВЕСТКА»). */
const questTail = computed((): string => {
  return chairmanQuestStageKey(chairmanQuestFlow.stage);
});
/** The chairmanship flow's own beat, published on the root — read by the e2e probe, never by the product. */
const questBeat = computed((): string => {
  return chairmanQuestFlow.live ? chairmanQuestFlow.beat : '';
});
/** «КАРЬЕРА» — a card's walk is the section's subject (the walk pose stands). */
const walkUp = computed((): boolean => {
  return parliamentFlow.stage === 'walk';
});
/** «САНКЦИИ» — the SUPPORT-AREA mode stands (its pick, its press in flight, or its answer playing — TR12). */
const supportUp = computed((): boolean => {
  return parliamentSupportUp();
});
/** The support-area pick's projection — the bridge's (live or staged), or the mode's latch past the press. */
const supportMeta = computed((): SupportPromptMeta | undefined => {
  return bridge.value.supportPick?.meta ?? parliamentFlow.supportMeta;
});
/** A discard's flight that could not be measured — CONFESSED on the root (the probe demands its absence). */
const supportDegraded = computed((): string => {
  return supportDiscardFlow.degraded;
});
/** «САНКЦИИ»'s band line: the stage, the plaque under the cursor (the chosen one past the press), what leaves it. */
const supportBand = computed((): BandSupport | undefined => {
  if (!supportUp.value) {
    return undefined;
  }
  const f = parliamentFlow;
  const party = f.supportSnapshot?.party ?? (f.zone === 'ruler' ? (parliamentHolds.rulerBefore ?? view.value.rulingParty) : view.value.parties[f.partyIndex]?.party);
  const area = supportAreaOf(supportMeta.value, party);
  return {
    stage: f.supportStage,
    party,
    leaving: area === undefined ? 0 : Math.max(0, area.current - area.resulting),
    available: area?.available === true,
    ...(area?.reason === undefined ? {} : {reason: area.reason}),
    committed: f.supportCommitted || f.supportLive || f.stage === 'submitting',
  };
});
/** The corporation stands in the table's cell, its cube leaving it (Septem Tribus:redux) — the bills recede under it. */
const bannerStageUp = computed((): boolean => {
  return bannerCubeStageUp();
});
/** «ЗНАМЯ»'s band line: the stage word, the instruction while the pick is open, the chosen party past the press. */
const bannerBand = computed((): BandBanner | undefined => {
  if (!bannerUp.value) {
    return undefined;
  }
  const f = parliamentFlow;
  return {stage: bannerStepStageOf(bannerMeta.value) || 'Banner', party: f.bannerSnapshot?.party, committed: f.bannerCommitted};
});
/** «ЗНАМЯ» — the BANNER mode stands (its pick, its press in flight, or its answer playing — Septem Tribus:redux). */
const bannerUp = computed((): boolean => {
  return parliamentBannerUp();
});
/** The banner pick's projection — the bridge's, or the mode's latch past the press. */
const bannerMeta = computed((): BannerPromptMeta | undefined => {
  return bridge.value.bannerPick?.meta ?? parliamentFlow.bannerMeta;
});
/**
 * THE GHOST OF THE VIEWER'S CUBE on the plaque under the banner mode's cursor — the cube as it will stand, before
 * the press (a dashed contour + a pale cube, the arriving-place grammar); nothing on a refused banner, nothing past A.
 */
const bannerGhost = computed((): {party: ReduxParty, color: Color} | undefined => {
  const f = parliamentFlow;
  if (!bannerUp.value || f.bannerCommitted || f.stage !== 'banner' || viewerColor.value === undefined) {
    return undefined;
  }
  const party = f.zone === 'ruler' ? (parliamentHolds.rulerBefore ?? view.value.rulingParty) : view.value.parties[f.partyIndex]?.party;
  return bannerReadingOf(bannerMeta.value, party)?.available === true && party !== undefined ? {party, color: viewerColor.value} : undefined;
});
/** «ИЗГНАНИЕ» — the DELEGATE mode stands (its pick, its press in flight, or its answer playing — TR72). */
const delegateUp = computed((): boolean => {
  return parliamentDelegateUp();
});
/** The delegate pick's projection — the bridge's (live or staged), or the mode's latch past the press. */
const delegateMeta = computed((): DelegatePromptMeta | undefined => {
  return bridge.value.delegatePick?.meta ?? parliamentFlow.delegateMeta;
});
/** The mode's ring over the table as it stands — the bills' figures, then the plaques' areas. */
const delegateRingNow = computed((): Array<DelegateStop> => {
  if (!delegateUp.value) {
    return [];
  }
  const ruler = parliamentHolds.rulerBefore ?? view.value.rulingParty;
  return delegateRing(delegateMeta.value, {
    slots: view.value.slots.map((slot) => ({party: slot.party, votes: slot.votes})),
    areaOrder: supportCursorOrder(view.value.parties.map((p) => p.party), ruler),
  });
});
/**
 * THE FIGURE THE PRESS WOULD TAKE — the cursor's stop while the pick is open, the chosen one while the press is on
 * the wire; nothing once the answer plays (the flight then owns the figure: it stands on its place until it lifts).
 */
const delegateMarked = computed((): DelegateStop | undefined => {
  const f = parliamentFlow;
  if (!delegateUp.value || f.delegateCommitted) {
    return undefined;
  }
  const snap = f.delegateSnapshot;
  if (snap !== undefined) {
    return delegateRingNow.value.find((stop) => stop.target.place === snap.place && stop.target.party === snap.party && stop.target.owner === snap.owner);
  }
  return delegateRingNow.value[f.delegateCursor] ?? delegateRingNow.value[0];
});
const delegateTarget = computed((): {party: string, seq: number} | undefined => {
  if (seatTarget.value !== undefined) {
    return seatTarget.value;
  }
  const stop = delegateMarked.value;
  return stop?.zone === 'table' && stop.seq !== undefined ? {party: stop.target.party, seq: stop.seq} : undefined;
});
const delegateArea = computed((): ReduxParty | undefined => {
  const stop = delegateMarked.value;
  return stop?.zone === 'areas' ? stop.target.party as ReduxParty : undefined;
});
/** A removal's flight that could not be measured — CONFESSED on the root (the probe demands its absence). */
const delegateDegraded = computed((): string => {
  return delegateRemovalFlow.degraded;
});
/** «ИЗГНАНИЕ»'s band line: the stage, whose figure, and the place it stands in. */
const delegateBand = computed((): BandDelegate | undefined => {
  const slotUnder = focusedSlot.value;
  if (seatUp.value && slotUnder !== undefined && viewerColor.value !== undefined) {
    // «КРЕСЛО»: the viewer's own figure and the resolution it would leave — past the commit of the quest that raised it.
    return {stage: 'Seat', owner: viewerColor.value, place: 'resolution', party: slotUnder.party, resolution: slotUnder.resolutionId, committed: true};
  }
  if (!delegateUp.value) {
    return undefined;
  }
  const f = parliamentFlow;
  const target = f.delegateSnapshot ?? delegateMarked.value?.target;
  if (target === undefined) {
    return undefined;
  }
  const party = target.party as ReduxParty;
  const slot = view.value.slots.find((s) => s.party === party);
  return {
    stage: f.delegateStage,
    owner: target.owner,
    ...(target.arrives === undefined ? {} : {arrives: target.arrives.owner}),
    place: target.place,
    party,
    ...(target.place === 'resolution' && slot !== undefined ? {resolution: slot.resolutionId} : {}),
    committed: f.delegateCommitted || f.delegateLive || f.stage === 'submitting',
  };
});
/** The walk's own beat, published on the root — read by the e2e probe, never by the product. */
const walkBeat = computed((): string => {
  return agendaWalkFlow.live ? agendaWalkFlow.beat : '';
});
/** A card step's take is in the PLAYER's hands (TR37) — the walk's hold stands down for it. */
const walkAwaitingCard = computed((): boolean => {
  return agendaWalkMotion.awaitingCard !== undefined;
});
/** The walk the answer carried for THIS section to play (its serial; 0 = none) — the pose opens on it. */
const walkOwedSeq = computed((): number => {
  const owed = agendaWalkFlow.owed;
  return owed !== undefined && playsHostedStepOf(owed.host, AGENDA_WALK_STEP_STAGE) ? owed.seq : 0;
});
/** «ДЕЛЕГАТЫ» — a card's rally of neutral delegates is the section's subject (the rally pose stands, TR31). */
const rallyUp = computed((): boolean => {
  return parliamentFlow.stage === 'rally';
});
/** The rally's own beat, published on the root — read by the e2e probe, never by the product. */
const rallyBeat = computed((): string => {
  return neutralRallyFlow.live ? neutralRallyFlow.beat : '';
});
/** A rally's flight that could not be measured — CONFESSED on the root (the probe demands its absence). */
const rallyDegraded = computed((): string => {
  return neutralRallyFlow.degraded;
});
/** The rally the answer carried for THIS section to play (its serial; 0 = none) — the pose opens on it. */
const rallyOwedSeq = computed((): number => {
  const owed = neutralRallyFlow.owed;
  return owed !== undefined && playsHostedStepOf(owed.host, NEUTRAL_RALLY_STEP_STAGE) ? owed.seq : 0;
});
/** «ДЕЛЕГАТЫ»'s band line: the votes landed, the areas read, the recount's number once it has begun. */
const rallyBand = computed((): BandRally | undefined => {
  const flow = neutralRallyFlow;
  if (!flow.live || flow.owed === undefined) {
    return undefined;
  }
  // A rally that pays no recount (the Prelude campaigns) shows no «в игре» count at all — not even a 0 at its read.
  const counting = flow.owed.recount && (flow.beat === 'count' || flow.beat === 'coin' || flow.beat === 'read' || flow.beat === 'done');
  return {
    votes: flow.landedVotes.map((v) => ({resolution: v.resolution, party: v.party})),
    support: flow.readSupport.map((s) => ({party: s.party, gained: s.gained, ...(s.limit === undefined ? {} : {limit: s.limit})})),
    counted: counting ? flow.counted : undefined,
  };
});
/** The flow is holding at its seat beat with the server's own pick standing — the picker takes the stage. */
const questSeatStep = computed((): boolean => {
  return chairmanQuestFlow.live && chairmanQuestFlow.beat === 'seat' && bridge.value.seat !== undefined;
});
/** Its A verb: nothing while a beat is in flight (A «дожать» is unadvertised), «Закрыть» once everything has landed. */
const questCommands = computed((): {done: boolean, resend?: boolean} | undefined => {
  if (!chairmanQuestFlow.live) {
    return undefined;
  }
  // A stalled flow reads as finished: A (and B) close it — the honest end, never a dead stage.
  const done = chairmanQuestFlow.beat === 'done' || chairmanQuestStalled();
  const resend = !done && !chairmanQuestFlow.answered && !chairmanQuestFlow.sent && questGate.value !== undefined && parliamentFlow.stage === 'quest';
  return {done, ...(resend ? {resend: true} : {})};
});
/**
 * THE TABLE'S HEAD SHOWS THE READING LINE (v8) — every pose but the overview's browse: the sitting, a vote, a card's
 * walk / rally, the sanctions. On the overview the objects speak for themselves and the head is the kicker.
 */
const bandShown = computed((): boolean => {
  // The VOTE MODE is read on its own panel (v8 § 5): the table's head stays its calm kicker — the overview's
  // reading line («ОБЗОР · принимается …») under a vote would name the browse layer the player has left.
  // …and the ACCESS SCENE is read on the chamber itself (the seal travelling into «ВАШИ ЭФФЕКТЫ»): no reading line either.
  if (voteUp.value || parliamentFlow.stage === 'access') {
    return false;
  }
  return parliamentFlow.stage !== 'browse' || sittingUp.value || supportUp.value || bannerUp.value || delegateUp.value || rallyUp.value || walkUp.value;
});
/**
 * THE READING LINE'S SUBJECT («Зал» v7): the object under the browse cursor — a bill, the ruler, a row of the
 * opposition, the engine, the track — as DATA for the band (`BandFocus`); undefined outside the browse layer.
 */
const bandFocus = computed((): BandFocus | undefined => {
  if (parliamentFlow.stage !== 'browse') {
    return undefined;
  }
  const viewNow = view.value;
  switch (parliamentFlow.zone) {
  case 'voting': {
    const slot = viewNow.slots[parliamentFlow.slotIndex];
    if (slot === undefined) {
      return undefined;
    }
    return {
      kind: 'slot', resolution: slot.resolutionId, party: slot.party, winning: slot.isWinning, votes: slot.totalVotes,
      ...(slot.leader === undefined ? {} : {leader: slot.leader}),
      ...(viewerParticipates.value ? {mine: slot.viewerVotes, threshold: slot.viewerEffectDelegates} : {}),
    };
  }
  case 'government':
  case 'ruler':
    return {kind: 'ruler', party: viewNow.rulingParty, ...(viewNow.enacted === undefined ? {} : {resolution: viewNow.enacted.resolutionId})};
  case 'parties': {
    const index = parliamentFlow.partyIndex;
    const p = viewNow.parties[index];
    if (p === undefined) {
      return undefined;
    }
    const state = partyStates.value[index];
    const action = partyActionStates.value[index];
    return {
      kind: 'party', party: p.party, inArea: p.inArea, mine: state?.delegates ?? 0, threshold: state?.effectDelegates ?? PARTY_EFFECT_PLACES,
      held: state?.held === true, support: p.support, action: action?.kind ?? 'none', participates: viewerParticipates.value,
    };
  }
  case 'engine': {
    const quest = viewNow.quest;
    const mine = quest?.progress.find((row) => row.color === viewerColor.value)?.value;
    return {
      kind: 'engine',
      ...(quest === undefined ? {} : {text: quest.text, count: quest.definition.count, ...(quest.completedBy === undefined ? {} : {completedBy: quest.completedBy})}),
      ...(mine === undefined ? {} : {mine}),
      ...(viewNow.chairman === undefined ? {} : {chairman: viewNow.chairman}),
    };
  }
  case 'agenda': {
    const stop = view.value.agenda[parliamentFlow.agendaIndex - 1];
    const me = viewNow.viewer;
    const next = agendaVm.value.nextStep;
    return {
      kind: 'agenda', position: me?.agenda ?? 0, influence: influenceReadingOf(me), participates: viewerParticipates.value,
      ...(next === undefined ? {} : {next: {kind: next.kind, ...(next.kind === 'influence' ? {influence: next.influence} : {})}}),
      ...(stop === undefined ? {} : {stop: {index: stop.index, kind: stop.step.kind, ...(stop.step.kind === 'influence' ? {influence: stop.step.influence} : {})}}),
    };
  }
  default:
    return undefined;
  }
});
const crumbSubject = computed((): string => {
  return parliamentCrumbSubject(chairmanQuestFlow.live);
});
/**
 * A SCENE STEP OF THE START (Septem Tribus:redux's first action — the start row hands the Parliament the whole
 * scene): the head is the STACK's crumb («СТАРТ ПАРТИИ › SEPTEM TRIBUS › ЗНАМЯ», the ConsoleMaScreen precedent),
 * and the frame publishes only its stage — the corporation stays the subject.
 */
const sceneStepOfStart = computed((): boolean => {
  // …and it STAYS one while the surface LEAVES (TRP1 — the start's walk step popped): the frame is gone from
  // the stack in the very flush the dissolve starts, and a head that re-read the stack then flashed the
  // standalone words («ПАРЛАМЕНТ › ОБЗОР › КАРЬЕРА») over a surface the player saw as the start's own step.
  return sceneStepOfStartLive.value || (props.leaving && sceneStepLatch.value);
});
const sceneStepOfStartLive = computed((): boolean => {
  return workspaceFrameHost('parliament') === 'start';
});
const stackCrumbLive = computed((): ReturnType<typeof workspaceStackCrumb> => {
  return sceneStepOfStartLive.value ? workspaceStackCrumb() : undefined;
});
/** The stack's crumb while the frame stands; the LATCHED one while the surface leaves (the head leaves whole). */
const stackCrumb = computed((): ReturnType<typeof workspaceStackCrumb> => {
  if (!sceneStepOfStart.value) {
    return undefined;
  }
  return stackCrumbLive.value ?? headLatch.value;
});
const headRoot = computed((): string => {
  return stackCrumb.value?.root ?? 'Parliament';
});
const headSubject = computed((): string => {
  return stackCrumb.value !== undefined ? (stackCrumb.value.subject?.text ?? '') : crumbSubject.value;
});
const headStage = computed((): string => {
  const series = headSeries.value;
  if (series !== undefined) {
    return `${translateText(DELEGATE_GRANT_STEP_STAGE)} · ${grantSeriesCountText(series)}`;
  }
  return stackCrumb.value !== undefined ? (stackCrumb.value.stage ?? '') : crumbStage.value;
});
/**
 * P60 · FW — A SERIES OF GRANTS ASKED FROM THE START (Rise to Power: three delegates, each its own decision): the
 * start's scene step counts its decision the way the hand's tail does (`grantSeries.ts` — the decision on its way
 * while its cube flies, the standing one once the mode is back in its selection) — «СТАРТ ПАРТИИ › ВОСХОЖДЕНИЕ К
 * ВЛАСТИ › ГОЛОСОВАНИЕ · 2 / 3». Only the vote stage counts; a later stage of the step (a walk) counts nothing.
 */
const headSeries = computed((): GrantSeries | undefined => {
  if (stackCrumb.value === undefined || stackCrumb.value.stage !== DELEGATE_GRANT_STEP_STAGE) {
    return undefined;
  }
  return stackCrumbLive.value !== undefined ? headSeriesLive.value : seriesLatch.value;
});
const headSeriesLive = computed((): GrantSeries | undefined => {
  return stackCrumbLive.value?.stage !== DELEGATE_GRANT_STEP_STAGE ? undefined :
    grantSeriesShown(parliamentFlow.voteSnapshot?.series, props.playerView.waitingFor);
});
const headCommitted = computed((): boolean => {
  return stackCrumb.value?.committed ?? crumbCommitted.value;
});
const crumbStage = computed((): string => {
  // A card walk that took the chair first (TR76) names that beat «КРЕСЛО» before «КАРЬЕРА» — the quest's own words.
  // A card's walk: «КРЕСЛО» while the chair changes hands (TR76), the unit's word while the table answers (TR78).
  const walkTail = !agendaWalkFlow.live ? '' :
    agendaWalkFlow.beat === 'seat' ? WALK_SEAT_STAGE_KEY :
      agendaWalkFlow.beat === 'answer' && tableAnswerShowing.value !== undefined ? agendaReactionResourceKey(tableAnswerShowing.value.resource) : '';
  return parliamentCrumbStage(sittingTail.value, questTail.value, walkTail);
});
/**
 * WHAT THIS FRAME PUBLISHES TO THE STACK'S CRUMB. Standalone, the mode is
 * the SUBJECT («ПАРЛАМЕНТ › ГОЛОСОВАНИЕ») and a stage is its tail. HOSTED,
 * the subject belongs to the host's carried object (the colony that paid
 * the delegates) and this surface is only ever a STAGE of that flow: it
 * publishes no subject and hands its name up as the tail — «КОЛОНИИ ›
 * ВЕНЕРА › ГОЛОСОВАНИЕ», the root and the card never restarting.
 */
const frameCrumb = computed((): {subject: string, stage: string} => {
  if (props.embedded || sceneStepOfStart.value) {
    return {subject: '', stage: crumbStage.value !== '' ? crumbStage.value : crumbSubject.value};
  }
  return {subject: crumbSubject.value, stage: crumbStage.value};
});
const crumbCommitted = computed((): boolean => {
  return parliamentCrumbCommitted(chairmanQuestFlow.live);
});
/**
 * THE SERVER ASKS A QUESTION WHOSE HOME IS THIS SCREEN (the stack's own registry — `frameServing`): the overview's B
 * then sets it aside («Свернуть») instead of leaving it behind (`ParliamentCommandsInput.questionOwed`).
 */
const questionOwedHere = computed((): boolean => {
  const wf = props.playerView.waitingFor;
  const task = taskFor(props.playerView);
  return wf !== undefined && wf.optional !== true && task !== undefined && frameServing(task.kind)?.kind === 'parliament';
});
/** THE ONE COMMAND CONTRACT — published to the shell's bar. */
const commands = computed((): Array<ConsoleCommand> => {
  return parliamentCommandsOf({
    view: view.value,
    canVoteNow: canVoteNow.value,
    questionOwed: questionOwedHere.value,
    partyActionStates: partyActionStates.value,
    resolutionAction: resolutionActionState.value,
    sitting: {
      primary: sittingPrimary.value, inspect: sittingInspectable.value, back: sittingBack.value,
      payouts: !payoutDetailsDoor.value ? undefined : sittingPayoutDetails.open ? 'open' : 'door',
    },
    quest: questCommands.value,
    voteSubjects: voteSubjectCount.value,
    dossier: questDossierOpen.value || careerDossierOpen.value,
    leaving: props.leaving,
    effects: {
      // (The block shows what the hall still presents; the step opens on what the seat holds — with nothing of it, there is no door.)
      count: effectsHostGroups.value.length + effectsHostEntries.value.length > 0 ? effectsCount.value : 0,
      focused: parliamentEffectsExplorerUi.focusKey !== '',
      use: effectsFocusedGroup.value === undefined ? undefined : effectsFocusedGroup.value.status === 'available',
      zone: parliamentFlow.stage === 'effects' ? parliamentEffectsHost.zone : undefined,
      detail: parliamentEffectsExplorerUi.detail !== undefined,
    },
    support: bridge.value.supportPick === undefined && !supportUp.value ? undefined : {
      staged: bridge.value.supportPick?.staged === true && !parliamentFlow.supportCommitted,
      stagedFlow: props.stagedFlow,
      source: bridge.value.supportPick?.card !== undefined,
      available: supportAreaOf(supportMeta.value, parliamentFlow.zone === 'ruler' ? view.value.rulingParty : view.value.parties[parliamentFlow.partyIndex]?.party)?.available === true,
    },
    banner: bridge.value.bannerPick === undefined && !bannerUp.value ? undefined : {
      committed: parliamentFlow.bannerCommitted,
      source: bridge.value.bannerPick?.card !== undefined,
      available: bannerGhost.value !== undefined,
    },
    delegate: bridge.value.delegatePick === undefined && !delegateUp.value ? undefined : {
      staged: bridge.value.delegatePick?.staged === true && !parliamentFlow.delegateCommitted,
      stagedFlow: props.stagedFlow,
      source: bridge.value.delegatePick?.card !== undefined,
      available: delegateMarked.value !== undefined,
      exchange: delegateMeta.value?.source === 'exchange',
    },
    grant: bridge.value.grant === undefined ? undefined : {
      count: bridge.value.grant.count,
      // Staged only BEFORE the press: past it the door is committed like any other.
      staged: bridge.value.grant.staged === true && parliamentFlow.voteSnapshot === undefined,
      stagedFlow: props.stagedFlow,
      source: bridge.value.grant.card !== undefined,
    },
  });
});
/**
 * HOW MANY SEATS the vote mode's row of outcomes carries — what makes LB/RB
 * («ИГРОКИ») a real verb. The bot never counts: it takes no part in the
 * parliament, so there is no reading of it to move to.
 */
const voteSubjectCount = computed((): number => {
  return (model.value?.players ?? []).filter((p) => p.participates).length;
});
/** X on the sitting inspects the enacted resolution — the object every stage is about. */
const sittingInspectable = computed((): boolean => {
  return model.value?.phase?.summary?.enacted !== undefined && !sittingStepOpen.value;
});
/**
 * THE SERVER'S ANSWER KEY. A submit is answered by a state change (the
 * game age moves) OR by a new prompt with the state untouched — a paid
 * vote's bill is raised before anything is paid, so the age alone would
 * miss it. The identity is structural (`promptIdentityKey`), never a raw title.
 */
const answerKey = computed((): string => {
  return `${pv.value.game.gameAge}|${promptIdentityKey(pv.value.waitingFor)}`;
});
/** The submit funnel is busy (reactive) — a parked answer goes out on its falling edge. */
const transportBusy = computed((): boolean => {
  return transportRequestInProgress();
});

/**
 * Does THIS section play a record owed to `host` as the step `stage`? The hand's step is the EMBEDDED section
 * (the hand's own zone); the start's is the scene step the start PUSHED for that record — an OVERLAY frame, never
 * embedded (`workspaceFrameTarget` has no zone for it), read off the stack: hosted by the start AND standing at
 * the record's own stage (`ConsoleShell.enterStartHostedStep`). A vote step of the start (TRP1's grant) is not
 * one: its walk CONTINUES in place by the shell's hand (`continueStartWalkInPlace`), after the cubes land.
 * Never the warm mount — and never a section in its LEAVE (frame identity): the stack it would read by kind may
 * already hold the NEXT frame, and a record owed to that frame is its fresh section's to open, not this picture's.
 */
function playsHostedStepOf(host: string, stage: string): boolean {
  if (props.warm || props.leaving) {
    return false;
  }
  if (host === 'hand') {
    return props.embedded;
  }
  return host === 'start' && sceneStepOfStartLive.value && workspaceFrameStage('parliament') === stage;
}
function standingDoorOwed(): boolean {
  return standingDoorOwedOf(port);
}
function serveStandingQuestion(): boolean {
  return serveStandingQuestionOf(port);
}
function standingQuestionServed(): boolean {
  return standingQuestionServedOf(port);
}
function overviewServesQuestion(): boolean {
  return overviewServesQuestionOf(port);
}
function foldFinishedStage(): boolean {
  return foldFinishedStageOf(port);
}
function retireFinishedFlows(): void {
  retireFinishedFlowsOf();
}
/**
 * THE GATE'S DOOR BY LEVEL (`questDoorStandsOf` — the conjunction, in the logic module): the reaction's body, asked on
 * the door's own rising edge, whichever of its terms moved last, and once more by `reconcileStandingPrompts`.
 *
 * The gate opens its flow only in a Parliament the PLAYER walked into by the plate's A: a section pushed INTO another
 * workspace as a step («КАРЬЕРА» — a card's walk hosted by the hand, TR04) is not that door. The plate keeps
 * announcing the gate; it is answered after the walk, in the Parliament the player opens.
 *
 * …and a FINISHED walk or chairmanship still standing as a record is retired by this very reaction (it reads as
 * «not in front» in the level): the record is what the gate's old condition (`owed === undefined`) shut the door on
 * for good, after a walk that had completed the quest.
 */
function whenQuestGateChanges(gate: {generation: number} | undefined): void {
  if (gate !== undefined && questDoorStandsOf(port)) {
    retireFinishedFlows();
    openQuestFlow();
  }
}
/** THE SEAT PICK'S DOOR BY LEVEL (`seatDoorStandsOf`) — the reaction's body (also re-asked by `reconcileStandingPrompts`). */
function whenBridgeSeatChanges(seat: PlayerInputModel | undefined): void {
  if (seat !== undefined && seatDoorStandsOf(port)) {
    const parties = (seat as {parties: Array<PartyName>}).parties;
    const idx = view.value.slots.findIndex((slot) => parties.includes(slot.party));
    parliamentFlow.slotIndex = idx >= 0 ? idx : 0;
    parliamentFlow.zone = 'voting';
    openStage('seat');
  }
}
/** WATCH `bridge.grant` — the reaction's body (also re-asked by `reconcileStandingPrompts`). */
function whenBridgeGrantChanges(grant: ParliamentPromptBridge['grant']): void {
  // A WARMING mount (PL-127 — the play's live grant, P72 · CZ) is inert: it opens the vote on its UNVEIL (`warm`).
  if (grant === undefined || parliamentFlow.stage !== 'browse' || props.warm) {
    return;
  }
  openGrant(grant, false);
}
/** WATCH `bridge.supportPick` — the reaction's body (also re-asked by `reconcileStandingPrompts`). */
function whenBridgeSupportPickChanges(pick: ParliamentPromptBridge['supportPick']): void {
  if (pick === undefined || parliamentFlow.stage !== 'browse') {
    return;
  }
  const ruler = parliamentHolds.rulerBefore ?? view.value.rulingParty;
  const order = supportCursorOrder(view.value.parties.map((p) => p.party), ruler);
  const start = supportStartParty(pick.meta, order);
  const index = start === undefined ? 0 : view.value.parties.findIndex((p) => p.party === start);
  armSupportPickFlow({zone: start !== undefined && start === ruler ? 'ruler' : 'parties', partyIndex: Math.max(0, index)},
    supportStepStageOf(pick.meta), pick.staged !== true, pick.meta);
  setWorkspaceFramePhase('parliament', pick.staged === true ? 'configure' : 'committed');
}
/** WATCH `bridge.bannerPick` — the reaction's body (also re-asked by `reconcileStandingPrompts`). */
function whenBridgeBannerPickChanges(pick: ParliamentPromptBridge['bannerPick']): void {
  if (pick === undefined || parliamentFlow.stage !== 'browse') {
    return;
  }
  const ruler = parliamentHolds.rulerBefore ?? view.value.rulingParty;
  const order = supportCursorOrder(view.value.parties.map((p) => p.party), ruler);
  const start = bannerStartParty(pick.meta, order);
  const index = start === undefined ? 0 : view.value.parties.findIndex((p) => p.party === start);
  armBannerPickFlow({zone: start !== undefined && start === ruler ? 'ruler' : 'parties', partyIndex: Math.max(0, index)},
    bannerStepStageOf(pick.meta), pick.meta);
  setWorkspaceFramePhase('parliament', 'committed');
}
/** WATCH `bridge.delegatePick` — the reaction's body (also re-asked by `reconcileStandingPrompts`). */
function whenBridgeDelegatePickChanges(pick: ParliamentPromptBridge['delegatePick']): void {
  if (pick === undefined || parliamentFlow.stage !== 'browse') {
    return;
  }
  const ruler = parliamentHolds.rulerBefore ?? view.value.rulingParty;
  const ring = delegateRing(pick.meta, {
    slots: view.value.slots.map((slot) => ({party: slot.party, votes: slot.votes})),
    areaOrder: supportCursorOrder(view.value.parties.map((p) => p.party), ruler),
  });
  armDelegatePickFlow(Math.max(0, delegateStartIndex(ring)), delegateStepStageOf(pick.meta), pick.staged !== true, pick.meta);
  setWorkspaceFramePhase('parliament', pick.staged === true ? 'configure' : 'committed');
}
/**
 * THE OVERVIEW IS BACK — does a MANDATORY prompt stand that nothing opened? Each door opens its stage from browse,
 * on its own watcher; a prompt that arrived while another stage stood (the gate riding the vote's answer, a grant
 * a party action raised) did not change again when the stage returned here, so it stood unserved. The SAME
 * handlers are asked once more — live doors only (a staged door the player just walked back out of is theirs to
 * reopen), once per server position.
 */
function reconcileStandingPrompts(): void {
  if (parliamentFlow.stage !== 'browse' || props.warm || props.leaving || reconciledKey.value === answerKey.value) {
    return;
  }
  reconciledKey.value = answerKey.value;
  // Each door's own reaction, asked once more — in the watchers' order, and only while the overview still stands.
  const ask = <T>(value: T | undefined, door: (value: T) => void): void => {
    if (parliamentFlow.stage === 'browse' && value !== undefined) {
      door(value);
    }
  };
  ask(questGate.value, (gate) => whenQuestGateChanges(gate));
  ask(bridge.value.seat, (seat) => whenBridgeSeatChanges(seat));
  ask(bridge.value.grant?.staged === true ? undefined : bridge.value.grant, (grant) => whenBridgeGrantChanges(grant));
  ask(bridge.value.supportPick?.staged === true ? undefined : bridge.value.supportPick, (pick) => whenBridgeSupportPickChanges(pick));
  ask(bridge.value.bannerPick, (pick) => whenBridgeBannerPickChanges(pick));
  ask(bridge.value.delegatePick?.staged === true ? undefined : bridge.value.delegatePick, (pick) => whenBridgeDelegatePickChanges(pick));
}
/**
 * OPEN THE GRANT'S VOTE on the card the viewer's own delegates already stand on (the likeliest address), else the
 * first. At SETUP — or on a warm mount's UNVEIL (`fresh`) — the mode is ARMED and born in its pose; over a
 * standing overview it opens with the ordinary phrase.
 */
function openGrant(grant: NonNullable<ParliamentPromptBridge['grant']>, fresh: boolean): void {
  const parties = grant.model.parties;
  const candidates = view.value.slots.map((slot, i) => ({slot, i})).filter(({slot}) => parties.includes(slot.party));
  const own = candidates.filter(({slot}) => slot.viewerVotes > 0).sort((a, b) => b.slot.viewerVotes - a.slot.viewerVotes)[0];
  // Back from «Свернуть» on the SAME prompt: the cursor returns to the resolution the player stood on (PL-023).
  const remembered = grant.staged === true ? undefined : rememberedGrantCursor(pv.value.waitingFor?.promptId);
  const back = remembered === undefined ? undefined : candidates.find(({slot}) => slot.instance === remembered);
  const idx = back?.i ?? own?.i ?? candidates[0]?.i ?? 0;
  const mode = voteModeNow();
  if (mode === undefined || fresh) {
    armGrantVoteFlow(idx);
    if (mode !== undefined) {
      void nextTick(() => mode.enterArmedVote());
    }
  } else {
    mode.openVote({index: idx});
  }
}
/** The answer's stage handling (see the `answerKey` watcher). */
function onAnswerKey(key: string): void {
  const f = parliamentFlow;
  // THE CHAIRMANSHIP'S ANSWER, WHENEVER IT COMES: its gate is gone from the view while the flow still waits for it
  // (a slow answer whose stage the safety already handed back, a submit parked through a busy funnel). The gate's
  // ABSENCE is the server's word — the office and the step are applied — and the beats may run.
  if (chairmanQuestFlow.live && !chairmanQuestFlow.answered && f.stage !== 'submitting' && questGate.value === undefined &&
    (chairmanQuestFlow.sent || f.stage === 'quest')) {
    f.stage = 'quest';
    setWorkspaceFramePhase('parliament', 'committed');
    noteChairmanQuestAnswer();
    return;
  }
  if (f.stage === 'paying') {
    voteModeNow()?.answerWhilePaying();
    return;
  }
  if (f.stage === 'submitting' && key !== submittedKey.value) {
    clearSubmitTimer();
    // A mode that decides «this key is not my answer — keep waiting» returns with the stage still submitting: the
    // safety must stand again, or nothing but the shell's refusal watcher could ever hand the stage back.
    void nextTick(() => {
      // A PARKED answer keeps its bound too (P4): the funnel that holds it may never free.
      if (parliamentFlow.stage === 'submitting' && cancelSubmitSafety === undefined) {
        armSubmitSafety();
      }
    });
    if (f.stageBeforeSubmit === 'vote') {
      voteModeNow()?.answerAfterSubmit();
      return;
    }
    if (f.stageBeforeSubmit === 'support') {
      supportMode.value?.answerAfterSubmit();
      return;
    }
    if (f.stageBeforeSubmit === 'banner') {
      bannerMode.value?.answerAfterSubmit();
      return;
    }
    if (f.stageBeforeSubmit === 'delegate') {
      delegateMode.value?.answerAfterSubmit();
      return;
    }
    if (f.stageBeforeSubmit === 'quest') {
      // THE GATE IS ANSWERED — the flow STAYS: its beats play the office
      // and the Agenda step the answer produced. The holds were seeded in
      // the response's own commit block; the director consumes them.
      f.stage = 'quest';
      setWorkspaceFramePhase('parliament', 'committed');
      noteChairmanQuestAnswer();
      return;
    }
    if (f.stageBeforeSubmit === 'sitting') {
      // THE GATE IS ANSWERED — the sitting stays on its stage: the position
      // re-derives (the wait pose, the chain's beats, the results) and the
      // `sitting` watcher ends the flow only when the phase itself is over.
      f.stage = sitting.value === undefined ? 'browse' : 'sitting';
      setWorkspaceFramePhase('parliament', f.stage === 'sitting' ? sittingWorkspacePhase(sittingStage.value, false) : 'browse');
      if (f.stage === 'browse') {
        emit('flow-complete', 'sitting');
      }
      return;
    }
    // The chairman's delegate leaves the card for the seat.
    const wasSeat = f.stageBeforeSubmit === 'seat';
    if (wasSeat && chairmanQuestFlow.live) {
      // …and inside the chairmanship flow it goes back to it: the office
      // beat plays the cube onto the chair, then the Agenda step.
      f.stage = 'quest';
      setWorkspaceFramePhase('parliament', 'committed');
      seatFrom.value = undefined;
      noteChairmanQuestAnswer();
      return;
    }
    f.stage = 'browse';
    setWorkspaceFramePhase('parliament', 'browse');
    if (wasSeat) {
      void nextTick(() => {
        const from = seatFrom.value;
        seatFrom.value = undefined;
        flySeatDelegate(rootEl.value ?? undefined, viewerColor.value, from, () => pulseParliamentChair());
      });
    }
    emit('flow-complete', f.stageBeforeSubmit);
  }
}
function voteModeNow(): ExposedOf<typeof ConsoleParliamentVoteMode> | undefined {
  return voteMode.value ?? undefined;
}
/**
 * THE STEP'S DOOR, published (see the `sittingStepOpen` watcher): the shell's teleports read
 * `fieldStanding`; a step that is a workspace FRAME (the hand) reads the Parliament frame's slot.
 * Both retract together — a door left open names a zone the pose has already closed.
 */
function publishStepDoor(on: boolean): void {
  const open = on && parliamentFlow.stage === 'sitting';
  consoleParliamentUi.fieldStanding = open;
  setWorkspaceFrameSlot('parliament', open ? STAGE_ZONE_SELECTOR : '');
}
/**
 * THE MIDDLE TIER'S OFFSETS inside the field, as px tokens on the field —
 * what the stage's FIELD pose grows by (`.con-parl__stage--field`, one
 * element, two poses). Measured, never assumed: the top tier's height is
 * the grid's own answer.
 */
function publishMidOffsets(): void {
  const field = fieldEl.value ?? undefined;
  const mid = midEl.value ?? undefined;
  const zone = mid?.querySelector<HTMLElement>('.con-parl__bodyzone') ?? undefined;
  if (field === undefined || zone === undefined) {
    return;
  }
  // Парламент v8: the stage stands in the TABLE's body zone, and the field pose grows it over the whole floor —
  // left over the (receded) chamber, down over the career — never up over the table's head (the reading line
  // stands there). Rects, never `offsetTop`: the chamber row is a positioned box now, so an offset would be
  // relative to it, not to the field. Layout boxes (no FLIP is on these elements).
  const f = field.getBoundingClientRect();
  const z = zone.getBoundingClientRect();
  field.style.setProperty('--con-parl-mid-top', `${Math.max(0, Math.round(z.top - f.top))}px`);
  field.style.setProperty('--con-parl-mid-bottom', `${Math.max(0, Math.round(f.bottom - z.bottom))}px`);
  field.style.setProperty('--con-parl-mid-left', `${Math.max(0, Math.round(z.left - f.left))}px`);
  // THE CHAMBER'S RECT (v8 § 5): the hall's vote panel unfolds exactly on it. LAYOUT offsets up the offsetParent
  // chain, never a painted rect — the vote mode RECEDES this very plate (a transform), and a re-publish while it
  // stands receded (a resize mid-vote) must still name the place it recedes FROM.
  const pal = field.querySelector<HTMLElement>('[data-parl-palata]');
  if (pal !== null) {
    let x = 0;
    let y = 0;
    let el: HTMLElement | null = pal;
    while (el !== null && el !== field) {
      x += el.offsetLeft;
      y += el.offsetTop;
      el = el.offsetParent as HTMLElement | null;
    }
    if (el === field) {
      // ONE MEASURE, THEN THE WRITES (the frame budget of a press — the Parliament's mount): the width used to be read
      // after the left / top were written and the height after the width — a property written on the field restyles
      // the whole section, so each of those two reads paid for a layout of its own, twice a mount.
      const w = pal.offsetWidth;
      const h = pal.offsetHeight;
      field.style.setProperty('--con-parl-pal-l', `${Math.round(x)}px`);
      field.style.setProperty('--con-parl-pal-t', `${Math.round(y)}px`);
      field.style.setProperty('--con-parl-pal-w', `${Math.round(w)}px`);
      field.style.setProperty('--con-parl-pal-h', `${Math.round(h)}px`);
    }
  }
}
// ── input ──────────────────────────────────────────────────────────
function handleIntent(intent: GamepadIntent): void {
  const f = parliamentFlow;
  // A LEAVING SURFACE IS A PICTURE, NEVER A PARTICIPANT (frame identity): its frame is out of the stack, and the pad
  // reaches it only when a frame of ANOTHER epoch was pushed inside its leave — that frame's own section is not up
  // yet (it mounts the moment this picture is gone). A press here belongs to nobody on this instance: not its browse
  // grid (an A would open a vote on a surface that is dissolving), not its stage.
  if (props.leaving) {
    return;
  }
  // THE QUEST'S DOSSIER is a read-only layer: B or X closes it, nothing else reaches the hall under it.
  if (questDossierOpen.value || careerDossierOpen.value) {
    const action = consoleActionOf(intent);
    if (action === 'back' || action === 'inspect') {
      questDossierOpen.value = false;
      careerDossierOpen.value = false;
    }
    return;
  }
  // A beat in flight absorbs input by phase; a hosted step owns the pad
  // while it STANDS in the sitting's zone (the shell routes to it first): a press that reaches the section under an
  // open door is one no step took, and its B is the sitting's own, the bar's «Свернуть» (`sittingStepHoldsThePad`).
  if (f.stage === 'submitting' || f.stage === 'landed' || f.stage === 'paying' || f.stage === 'access' ||
      (f.stage === 'sitting' && sittingStepHoldsThePad(sittingStepOpen.value, stepFrameNested.value, consoleActionOf(intent) === 'back'))) {
    return;
  }
  if (f.stage === 'browse') {
    // THE BROWSE GRID ANSWERS ONLY WHERE ITS FRAME TAKES INPUT — the verb is the FRAME's (`backVerbFor`, as every other
    // workspace reads it), never the grid's own guess. The grid's B is «close»: a step's frame standing past browse
    // under it (a hosted walk whose stage has not opened, or was folded — the seed 1656's level door, below in
    // `handleStageIntent`) would be popped out of its host. The press is the beat's, as the bar says («Выполняется…»,
    // no B) — and the beat has its own bound (`beatExpired`).
    if (!acceptsInput(workspaceFramePhase('parliament') ?? 'browse')) {
      return;
    }
    handleBrowseIntent(intent);
    return;
  }
  handleStageIntent(intent);
}
function handleBrowseIntent(intent: GamepadIntent): void {
  if (intent.kind === 'nav') {
    navigateParliamentZones(intent.dir, view.value);
    return;
  }
  switch (consoleActionOf(intent)) {
  case 'primary':
    primary();
    return;
  case 'inspect': {
    // X on the QUEST opens the quest's own dossier (Парламент v8 § 7 — the owner's point 5), never its law's.
    if (parliamentFlow.zone === 'engine' && view.value.quest !== undefined) {
      questDossierOpen.value = true;
      return;
    }
    // …and X on the CAREER reads the track's own dossier.
    if (parliamentFlow.zone === 'agenda') {
      careerDossierOpen.value = true;
      return;
    }
    const request = parliamentBrowseInspectRequest(view.value, rootEl.value ?? undefined);
    if (request !== undefined) {
      emit('inspect', request);
    }
    return;
  }
  case 'back':
    emit('close');
    return;
  default:
    return;
  }
}
function primary(): void {
  switch (parliamentFlow.zone) {
  case 'voting':
    voteModeNow()?.openVote();
    return;
  case 'parties':
  case 'ruler': {
    // The ruling party's medallion in the government is a party's like the five of the column: the same door —
    // and, when the party has no action of its own, the ENACTED LAW's action (Open IP Trade) is the ruler's A.
    const party = focusedParty.value;
    const index = party === undefined ? -1 : view.value.parties.findIndex((p) => p.party === party.party);
    const state = index === -1 ? undefined : partyActionStates.value[index];
    if (party?.actionId === undefined || state === undefined || state.kind === 'none') {
      if (parliamentFlow.zone === 'ruler' && resolutionActionState.value.kind !== 'none') {
        openResolutionAction();
        return;
      }
      emit('notice', translateText('This party has no action'));
      return;
    }
    openAction(party.party, party.actionId, state);
    return;
  }
  case 'engine':
  case 'agenda':
    // Nothing to decide on the edge: the quest is the player's play, the track moves by itself.
    return;
  case 'effects':
    openEffectsStep();
    return;
  case 'government':
    emit('notice', translateText(view.value.enacted === undefined ?
      'No resolution is enacted yet — the Greens rule by the starting rule' :
      'The enacted resolution has no action of its own'));
    return;
  default:
    return;
  }
}
/** The stages' own verbs: B folds the vote / collapses the seat and the sitting; everything else is the stage's. */
function handleStageIntent(intent: GamepadIntent): void {
  const f = parliamentFlow;
  if (f.stage === 'sitting') {
    handleSittingIntent(intent);
    return;
  }
  if (f.stage === 'quest') {
    handleQuestIntent(intent);
    return;
  }
  if (f.stage === 'effects') {
    handleEffectsIntent(intent);
    return;
  }
  if (consoleActionOf(intent) === 'back') {
    if (f.stage === 'seat') {
      emit('collapse');
      return;
    }
    if (f.stage === 'support') {
      // «САНКЦИИ» (TR12): a STAGED door is ONE reversible level — back to the play composer, every capture
      // intact; a LIVE door is mandatory («Свернуть» — the whole hosting stack parks); past the press a beat
      // is in flight and B says nothing.
      if (f.supportCommitted) {
        return;
      }
      emit(bridge.value.supportPick?.staged === true ? 'staged-back' : 'collapse');
      return;
    }
    if (f.stage === 'banner') {
      // «ЗНАМЯ»: the first action is mandatory and already confirmed — B «Свернуть» (the whole hosting stack parks);
      // past the press a beat is in flight and B says nothing.
      if (!f.bannerCommitted) {
        emit('collapse');
      }
      return;
    }
    if (f.stage === 'delegate') {
      // «ИЗГНАНИЕ» (TR72): the support pick's law — a STAGED door is one reversible level back to the play composer,
      // a LIVE door «Свернуть», past the press B says nothing.
      if (f.delegateCommitted) {
        return;
      }
      emit(bridge.value.delegatePick?.staged === true ? 'staged-back' : 'collapse');
      return;
    }
    if (f.stage === 'vote') {
      // A STAGED door (a card's own play — nothing sent yet): B is ONE
      // reversible level — back to the play composer, every capture intact.
      // The shell owns the way back (the frame leaves, the composer returns).
      if (bridge.value.grant?.staged === true) {
        emit('staged-back');
        return;
      }
      // A DELEGATE GRANT is mandatory and stands past the commit of the
      // flow that paid it: there is no browse layer to fold back to — B
      // is «Свернуть», the whole hosting stack parks (the board-home
      // card is the way back). The player's own vote folds home.
      if (bridge.value.grant !== undefined) {
        rememberGrantCursor(pv.value.waitingFor?.promptId, focusedSlot.value?.instance);
        emit('collapse');
        return;
      }
      voteModeNow()?.closeVote();
      return;
    }
    // A BEAT IN FLIGHT — the Career's walk, the rally — has nothing to go back to: the flow leaves by its own hand
    // (`flow-complete`), and B says nothing (`backVerbFor('executing')` — the bar offers none). This fallthrough folded
    // the stage instead: the walk was torn mid-flight (its run no longer alive, its ending never reported), a walk
    // hosted in the hand left the hand committed with nobody to end its play, and the next B — now on the browse grid —
    // popped the step; the guarded conclusion's level door took the hand (the autopilot's seed 1656, «Юристы
    // Красных», four replays in six; the night count's game 1806 — named by the door's own trail: `phase:parliament
    // executing→browse` from here, then `leaveWorkspace`). Whatever the stage, a frame that takes no input folds nothing.
    if (f.stage === 'walk' || f.stage === 'rally' || !acceptsInput(workspaceFramePhase('parliament') ?? 'browse')) {
      return;
    }
    closeStage();
    return;
  }
  // L3 «ИСТОЧНИК» — the CARD whose play (or effect) places this delegate: opened over the mode, which
  // stays mounted under it (X belongs to the selected resolution — the staged dossier's own split).
  if (f.stage === 'vote' && intent.kind === 'press' && intent.button === 'stickL') {
    const card = bridge.value.grant?.card;
    if (card !== undefined) {
      emit('inspect-source', card);
    }
    return;
  }
  switch (f.stage) {
  case 'vote':
    handPadTo(voteModeNow(), 'parliamentVote', intent);
    return;
  case 'support':
    handPadTo(supportMode.value, 'parliamentSupport', intent);
    return;
  case 'delegate':
    handPadTo(delegateMode.value, 'parliamentDelegate', intent);
    return;
  case 'banner':
    handPadTo(bannerMode.value, 'parliamentBanner', intent);
    return;
  case 'seat':
    handPadTo(seatPick.value, 'parliamentSeat', intent);
    return;
  case 'walk':
    // A beat in flight: nothing to confirm, nothing to go back to — the flow leaves by its own hand. A = «дожать»
    // (К-W1): the walk's waits collapse, its legs and rewards play whole.
    if (consoleActionOf(intent) === 'primary') {
      hurryOwedWalk();
    }
    return;
  case 'rally':
    // A beat in flight: nothing to confirm, nothing to go back to — the flow leaves by its own hand.
    return;
  default:
    return;
  }
}
/**
 * THE SITTING'S GRAMMAR (the soft gates): the walk turns every page from the
 * VERDICT on by itself — nothing to press until the results; A on the
 * reward's PLACEMENT step is the ONE door to the board («К полю»); A on the
 * RESULTS answers the confirmation («Закрыть заседание» — the seat's own
 * close, its door into the next generation); A during a beat = «дожать»
 * (never a skipped stage); X inspects the enacted
 * resolution; B obeys the workspace phase — «свернуть» past the commit
 * (the whole stack parks, the board-home card restores this very page),
 * nothing on the terminal results page.
 */
function handleSittingIntent(intent: GamepadIntent): void {
  const position = sitting.value;
  if (position === undefined) {
    return;
  }
  if (payoutDetailsDoor.value && handlePayoutDetailsIntent(intent)) {
    return;
  }
  switch (consoleActionOf(intent)) {
  case 'primary': {
    if (sittingMotionActive()) {
      finishSittingMotion();
      return;
    }
    const stage = sittingStage.value;
    if (stage === 'reward' && position.rewardStep === 'placement' && sittingPrimary.value !== undefined) {
      emit('to-board');
      return;
    }
    if (stage === 'results' && position.gateStanding) {
      // (The close ends the sitting: a card still parked for its enactment's tail takes the ordinary road now.)
      letRulingChangeParkGo(sittingKey.value);
      // «К ДРАФТУ»: the shell takes the press's answer as the door into the next workspace (its falling edge).
      consoleParliamentUi.closeInto = sittingCloseLeadsTo.value;
      send({type: 'option'}, 'sitting');
      return;
    }
    // THE EARLY CLOSE (the soft gates): the chain waits on another seat, nothing is asked of this one — A leaves.
    if (stage === 'reward' && position.earlyClose === true && !sittingStepOpen.value) {
      send({type: 'option'}, 'sitting');
    }
    return;
  }
  case 'inspect':
    inspectSitting();
    return;
  case 'back':
    if (backVerbFor(sittingWorkspacePhase(sittingStage.value, false)) === 'collapse') {
      emit('collapse');
    }
    return;
  default:
    return;
  }
}
/**
 * «ПОДРОБНОСТИ ВЫПЛАТ» on the results page — true when the press was its own. The console's inspection grammar
 * (the owner, 2026-10-24): X INSPECTS the current object — on the results page that is the payouts, so X opens the
 * step (and X / B fold it back); L3 reads the SOURCE that produced them, the enacted law; A keeps its one meaning,
 * onward (the sitting closes — from inside the step too). Inside, ↑/↓ and the right stick scroll the table.
 */
function handlePayoutDetailsIntent(intent: GamepadIntent): boolean {
  const details = sittingPayoutDetails;
  const sitting = sittingEl.value ?? undefined;
  if (intent.kind === 'press' && intent.button === 'stickL') {
    inspectSitting();
    return true;
  }
  const action = consoleActionOf(intent);
  if (!details.open) {
    if (action === 'inspect') {
      if (sittingMotionActive()) {
        finishSittingMotion();
      }
      details.open = true;
      return true;
    }
    return false;
  }
  if (intent.kind === 'scroll') {
    sitting?.scrollDetails?.(Math.sign(intent.dy) * PAYOUT_DETAILS_SCROLL_PX * conUiScale());
    return true;
  }
  if (intent.kind === 'nav') {
    if (intent.dir === 'up' || intent.dir === 'down') {
      sitting?.scrollDetails?.((intent.dir === 'up' ? -1 : 1) * PAYOUT_DETAILS_SCROLL_PX * conUiScale());
    }
    return true;
  }
  if (action === 'inspect' || action === 'back') {
    details.open = false;
    return true;
  }
  // A — onward, as on the card (the sitting's own handler answers the gate).
  return false;
}
/**
 * «ПРЕДСЕДАТЕЛЬСТВО»: A «дожать» while a beat is in flight, A «Закрыть»
 * once everything has landed. B says nothing for the whole flow — it is
 * past the commit and there is no reversible level to go back to; a beat
 * in flight absorbs input by construction (the phase is `executing`).
 */
function handleQuestIntent(intent: GamepadIntent): void {
  const action = consoleActionOf(intent);
  // THE FLOW HOLDS FOR THE TABLE'S QUESTION (TR78) and the press reached the Parliament — so no pick on the answer
  // stage took it (the shell routes a standing pick first). Never a deaf screen (wait graph R3): B closes the flow as
  // a finished one closes (the question, if it still stands, is then served where any live pick is); A «дожать» —
  // the flow ends at once when the question is gone, settles when it stands with nothing serving it.
  if (chairmanQuestAwaitsReaction()) {
    if (action === 'back') {
      endQuestFlow();
    } else if (action === 'primary' && hurryChairmanQuestReaction() && chairmanQuestFlow.beat === 'done') {
      endQuestFlow();
    }
    return;
  }
  // B CLOSES A FINISHED (or stalled) FLOW — the one logical level there is past the commit; during a beat it says
  // nothing (the beat absorbs it), and the bar never advertises a B it would not honour.
  if (action === 'back' && (chairmanQuestFlow.beat === 'done' || chairmanQuestStalled())) {
    endQuestFlow();
    return;
  }
  if (action !== 'primary') {
    return;
  }
  if (chairmanQuestStalled()) {
    // Nothing will ever play the office and the step (the beats never started, or were cut): the flow ends
    // honestly — the holds let go, the counters tick now — instead of a stage A and B both ignore.
    settleChairmanQuestBeats('no run of the beats');
    endQuestFlow();
    return;
  }
  if (!chairmanQuestFlow.answered && !chairmanQuestFlow.sent && questGate.value !== undefined) {
    // A refused or silenced submit gave the stage back: the gate still
    // stands, so A means what it meant — send it again (the flow holds again when the answer is in).
    chairmanQuestFlow.sent = true;
    chairmanQuestFlow.handedBack = false;
    send({type: 'option'}, 'quest');
    return;
  }
  if (chairmanQuestBeatActive()) {
    finishChairmanQuestBeats();
    return;
  }
  if (chairmanQuestFlow.beat === 'done') {
    endQuestFlow();
  }
}
/**
 * OPEN the chairmanship flow: arm it from the model as it stands BEFORE
 * the answer (the office, the delegate's own place), unfold the stage,
 * start the reading beat and send the gate's confirm under it.
 */
function openQuestFlow(): void {
  armChairmanQuestFlow(model.value, viewerColor.value);
  parliamentFlow.zone = 'government';
  openStage('quest');
  startQuestBeatsWhenMounted(8);
  if (questGate.value !== undefined) {
    chairmanQuestFlow.sent = true;
    send({type: 'option'}, 'quest');
  }
}
/**
 * The beats start on the MOUNTED DOM — a tick and a probe tick after the open. A root that is not there yet (the
 * section opened at setup, its transition still entering) is asked again; one that never comes leaves the flow
 * STALLED, never silent: the bar offers A «Закрыть» and the flow ends honestly (`chairmanQuestStalled`).
 */
function startQuestBeatsWhenMounted(tries: number): void {
  void nextTick(() => probeTick(() => {
    if (!chairmanQuestFlow.live) {
      return;
    }
    const root = rootEl.value ?? undefined;
    if (root === undefined) {
      if (tries > 1) {
        startQuestBeatsWhenMounted(tries - 1);
      } else {
        console.warn('[parliament] chairmanship: no mounted root to play the beats on');
      }
      return;
    }
    startChairmanQuestBeats({
      root,
      viewer: viewerColor.value,
      generation: pv.value.game.generation,
      playAgendaWalk: (record: AgendaWalkRecordLike, hooks: AgendaWalkHooks) => {
        const agendaNow = agenda.value ?? undefined;
        if (agendaNow === undefined) {
          hooks.onLanded();
          return;
        }
        void agendaNow.playAgendaWalk(record, hooks);
      },
      owesSeatPick: () => bridge.value.seat !== undefined,
      // A card of the viewer's table answers the step (TR78 Arwind Inc.) — its stage word, when its question stands.
      owesReaction: () => {
        const wf = pv.value.waitingFor;
        return questReactionOf(wf) !== undefined ? agendaReactionStageKey(wf) : undefined;
      },
      // …SERVED only once this section has asked it on the quest's answer stage (the shell teleports the pick there):
      // a question that never reaches the stage is a pick nobody can press — the director bounds that wait (R3).
      reactionServed: () => hostedAnswerAskKey.value.startsWith('quest|'),
      // …and its RECEIPT (the units landed on the asker — no question): played on the section's own answer stage.
      playTableAnswer: (answer: TableAnswer, done: () => void) => playHostedAnswer(answer, () => chairmanQuestFlow.live, done),
      onStage: () => {
        setWorkspaceFrameStage('parliament', crumbStage.value);
      },
      onDone: () => undefined,
    });
  }));
}
/**
 * «КАРЬЕРА» — OPEN the walk pose on the record the answer carried: the
 * track is the hero, the tiers recede, the band grows a chip per landing.
 * Started on the mounted DOM (a tick + a probe tick, as the quest's beats
 * are): the tier walks the marker leg by leg, each INTERMEDIATE step's
 * reward delivered from that very step and waited for; the LAST step's
 * reward follows the settle; then one read beat, and the flow ends by its
 * own hand (the shell takes the hosted step and its hand down as ONE
 * surface). Every release is a real callback or a beat on the motion
 * clock; the whole walk holds an animation hold sized to its steps.
 */
function openWalkFlow(): void {
  const seat = agendaWalkFlow.owed?.seat;
  startOwedWalk(seat === undefined ? 'walk' : 'seat');
  parliamentFlow.zone = 'government';
  if (seat !== undefined) {
    // The new chairman's delegate leaves the RESERVE (printed «from the reserve»): its stack keeps painting it and
    // saying its count from the first frame of the pose until it has visibly left (the handover clears both).
    parliamentFlow.sourceHold = 'reserve';
    parliamentFlow.sourceLeaving = 'reserve';
  }
  openStage('walk');
  void nextTick(() => probeTick(() => (seat === undefined ?
    playOwedWalk(() => endWalkFlow()) :
    playWalkSeat(() => playOwedWalk(() => endWalkFlow())))));
}
/**
 * «КРЕСЛО» (TR76 Vote Of No Confidence:redux) — the office the play took, BEFORE the walk it pays for (the quest's
 * order: причина раньше следствия). The quest's own phrase (`playChairHandover`): the outgoing delegate goes home to
 * its owner's reserve first, then the player's own leaves the reserve stack and sits down; the chair answers on the
 * touchdown, and only then does the crumb's tail advance to «КАРЬЕРА» and the marker walk. The waits ride the
 * hurriable clock (A = «дожать»); a section with nothing to measure lets the beat go and walks at once.
 */
function playWalkSeat(onSeated: () => void): void {
  const root = rootEl.value ?? undefined;
  const owed = agendaWalkFlow.owed;
  const seat = owed?.seat;
  // THE RUN'S OWN IDENTITY (wait graph R5): every ending below is keyed on the record this beat started on, never
  // on the global `live` another walk's start raises again.
  const seq = owed?.seq;
  const beat = (ms: number, fn: () => void): void => {
    walkSeatBeats.push(scheduleHurriedParliamentBeat(ms, fn));
  };
  const seated = (): void => {
    if (seq === undefined ? !agendaWalkFlow.live : !walkRunAlive(seq)) {
      return;
    }
    agendaWalkFlow.beat = 'walk';
    beat(CHAIRMAN_QUEST_BUDGET.gap, onSeated);
  };
  if (root === undefined || owed === undefined || seat === undefined || !agendaWalkFlow.live) {
    parliamentHolds.chairAwaits = undefined;
    parliamentFlow.sourceHold = undefined;
    parliamentFlow.sourceLeaving = undefined;
    seated();
    return;
  }
  raiseWalkHold(agendaWalkHoldMs(owed) + CHAIRMAN_QUEST_BUDGET.seatRead + CHAIRMAN_QUEST_BUDGET.seat + CHAIRMAN_QUEST_BUDGET.gap);
  setParliamentFlightsHurried(false);
  // THE LEAD: the chair is READ with its holder before anything moves — the pose rises through its own entry, and a
  // cube lifting off inside that fade is a beat the player never saw start (the law «ни один такт не начинается,
  // пока сцена не видна»). On the walk's hurriable clock: A «дожать» cuts it like every other wait.
  beat(CHAIRMAN_QUEST_BUDGET.seatRead, () => {
    if (walkRunAlive(owed.seq)) {
      playChairHandover({root, change: seat, viewer: viewerColor.value, source: 'reserve', beat, onSeated: seated});
    }
  });
}
function walkRunAlive(seq: number): boolean {
  return walkRunAliveOf(seq);
}
/** The walk the answer carried becomes the section's subject (the band grows its chips, the conclusion reads it live). */
function startOwedWalk(beat: 'seat' | 'walk' = 'walk'): void {
  agendaWalkFlow.live = true;
  agendaWalkFlow.beat = beat;
  agendaWalkFlow.landed = [];
}
/**
 * «САНКЦИИ»'s SECOND BEAT (TR12): the card's Agenda step after its cubes have left the area — the SAME walk,
 * played on the support pose as it stands (no pose change between the two beats: law 8). `done` is the
 * mode's continuation once the step's reward has landed and been read.
 */
function playSupportWalk(done: () => void): void {
  startOwedWalk();
  playOwedWalk(() => {
    finishOwedWalk();
    // A walk queued behind this one is owed now; the overview's door opens it once the support mode is done.
    takeQueuedAgendaWalk();
    done();
  });
}
/**
 * THE ONE WALK of an owed card record, on the mounted DOM: the tier walks the marker leg by leg, each
 * INTERMEDIATE step's reward delivered from that very step and waited for; the LAST step's reward follows the
 * settle; then one read beat, and `onDone` — the caller decides what the end of the walk means (the walk pose
 * ends its flow, the support-area mode its own).
 */
function playOwedWalk(onDone: () => void): void {
  const root = rootEl.value ?? undefined;
  const agendaNow = agenda.value ?? undefined;
  const owed = agendaWalkFlow.owed;
  if (root === undefined || agendaNow === undefined || owed === undefined || !agendaWalkFlow.live) {
    onDone();
    return;
  }
  // THE RUN'S OWN IDENTITY (wait graph R5): every inner ending below is keyed on the record this run started on —
  // never on the global `live`, which the next walk's start raises again (a stale callback of a released or
  // replaced run would otherwise read the next walk's flag and end, or advance, THAT walk).
  const seq = owed.seq;
  const alive = (): boolean => walkRunAlive(seq);
  // ONE end for this run, whoever reaches it first — its own last beat or the hold's ceiling (ledger HC).
  let ended = false;
  const finish = (): void => {
    if (!ended) {
      ended = true;
      walkExpire = undefined;
      onDone();
    }
  };
  walkExpire = finish;
  // …the table's answer to the walk (TR78 — «ОТВЕТ СТОЛА») adds its own budget to the walk's hold.
  raiseWalkHold(agendaWalkHoldMs(owed) + (tableAnswerOwedTo('walk') ? TABLE_ANSWER_BUDGET_MS : 0));
  const generation = owed.generation;
  // «ДОЖАТЬ» (К-W1, the owner's decision 2026-10-10): the walk's own WAITS — the lead before each leg, the gap
  // after each landed reward, the read — ride the sitting's hurriable clock, so A during the walk pose moves the
  // marker NOW (`hurryOwedWalk`); the legs and the rewards' flights are never cut. A fresh walk starts unhurried.
  setParliamentFlightsHurried(false);
  void agendaNow.playAgendaWalk(owed, {
    pause: hurriedParliamentWait,
    rewardStep: ((leg, done, walk) => deliverAgendaStepReward(root, generation, leg.to, done, walk)) satisfies AgendaWalkRewardStep,
    onStep: (leg: AgendaWalkLeg) => {
      if (alive()) {
        agendaWalkFlow.landed.push(leg.step);
      }
    },
    onLanded: () => {
      // The LAST step's reward, off the settled marker; then the read.
      deliverAgendaStepReward(root, generation, owed.to, () => {
        if (!alive()) {
          return;
        }
        // Every reward has landed: the chairman quest the walk's TR closed reads its answer NOW — inside the
        // read beat, where the player sees the consequence of the walk on the very surface it played on.
        releaseAgendaWalkQuest();
        agendaWalkFlow.beat = 'read';
        walkReadBeat?.kill();
        walkReadBeat = scheduleHurriedParliamentBeat(AGENDA_WALK_READ_MS, () => {
          walkReadBeat = undefined;
          if (alive()) {
            // «ОТВЕТ СТОЛА» (TR78): the table's receipt of the walk plays on the section's own stage before the end.
            playWalkAnswer(seq, finish);
          }
        });
      });
    },
  });
}
/** «ОТВЕТ СТОЛА» (TR78): a receipt owed to the flow on screen plays on the answer stage; `done` once the stage has folded. */
function playHostedAnswer(answer: TableAnswer, alive: () => boolean, done: () => void): void {
  void playTableAnswer(answer, {alive}).then(done, done);
}
function playWalkAnswer(seq: number, onDone: () => void): void {
  playWalkAnswerOf(port, seq, onDone);
}
/** THE QUESTION THE TABLE ASKS right now, with its host — undefined until that host stands ready for it. */
function hostedAnswerAsk(): TableAnswerAsk | undefined {
  const ask = tableAnswerAskOf(pv.value.waitingFor);
  if (ask === undefined) {
    return undefined;
  }
  if (ask.cause === 'quest') {
    return chairmanQuestFlow.live && chairmanQuestFlow.beat === 'reaction' ? {...ask, host: 'quest'} : undefined;
  }
  if (!sittingUp.value || (ask.cause === 'phase' && !careerAgendaTold(sittingKey.value))) {
    return undefined;
  }
  return {...ask, host: 'sitting'};
}
/**
 * «ДОЖАТЬ» the card's walk (К-W1): every wait still ahead — the next lead, the gaps, the read — fires at once,
 * a pending one now; the marker's legs and every reward's flight play whole (a reward is a cause the player must
 * see land). Unadvertised, as the sitting's: the bar stays the walk's status (`parliamentCommandsOf`).
 */
function hurryOwedWalk(): void {
  if (!agendaWalkFlow.live) {
    return;
  }
  setParliamentFlightsHurried(true);
  finishParliamentFlights();
}
/**
 * THE WALK'S HOLD, with its owner's recovery (ledger HC): a run that outlives its ceiling ENDS through the run's own
 * end (`walkExpire` — the walk pose's flow ending, the support mode's continuation), or — before the run took its
 * end (the КРЕСЛО beat) — the walk pose's ending. Never a hold dropped from the count over a frame left `executing`.
 */
function raiseWalkHold(maxHoldMs: number): void {
  walkHold?.release();
  const seq = agendaWalkFlow.owed?.seq;
  walkHold = beginAnimationHold('parliament-agenda-walk', {
    maxHoldMs,
    expire: () => {
      if (!agendaWalkFlow.live || agendaWalkFlow.owed?.seq !== seq) {
        return;
      }
      console.warn(`[parliament] walk #${seq ?? '?'}: outlived its ceiling — ended`);
      const end = walkExpire;
      if (end !== undefined) {
        end();
      } else {
        endWalkFlow();
      }
    },
  });
}
/** The owed walk is over: its hold lets go, its read beat is cut, the flow reads «done». */
function finishOwedWalk(): void {
  setParliamentFlightsHurried(false);
  for (const beat of walkSeatBeats.splice(0)) {
    beat.kill();
  }
  walkReadBeat?.kill();
  walkReadBeat = undefined;
  walkHold?.release();
  walkHold = undefined;
  walkExpire = undefined;
  agendaWalkFlow.beat = 'done';
}
/** The walk is over (or could not play): the hold lets go, and the workspace's ONE guarded ending is asked. */
function endWalkFlow(): void {
  finishOwedWalk();
  // THE NEXT WALK PLAYS IN PLACE (ledger HC): a record that arrived while this one played waited its turn.
  if (takeQueuedAgendaWalk()) {
    openWalkFlow();
    return;
  }
  emit('flow-complete', 'walk');
}
/**
 * «ДЕЛЕГАТЫ» — OPEN the rally pose on the record the answer carried (TR31): the voting area and the party
 * plaques are the objects, the Agenda track and the government's blocks recede, the band grows a chip per
 * touchdown. Started on the mounted DOM (a tick + a probe tick, as the walk is): the director flies the
 * votes, then the support, runs the recount mark by mark, births the coin at the kicker's counter; then one
 * read beat, and the flow ends by its own hand (the shell takes the hosted step and its hand down as ONE
 * surface). Every wait is a real callback or a beat on the motion clock; the whole rally holds an animation
 * hold sized to its cubes and marks.
 */
function openRallyFlow(): void {
  neutralRallyFlow.live = true;
  neutralRallyFlow.beat = 'votes';
  // The voting area even for a support-only rally (a Prelude campaign): a cursor on the PARTIES zone opens the
  // focused party's dossier over the column — over the very plaques the cubes land on.
  parliamentFlow.zone = 'voting';
  openStage('rally');
  void nextTick(() => probeTick(() => playOwedRally()));
}
/** THE ONE RALLY of an owed card record, on the mounted DOM. */
function playOwedRally(): void {
  const root = rootEl.value ?? undefined;
  const owed = neutralRallyFlow.owed;
  if (owed === undefined || !neutralRallyFlow.live) {
    endRallyFlow();
    return;
  }
  rallyHold?.release();
  // The owner's recovery (ledger HC): a run that outlives its ceiling ENDS — the flow's own ending, never a hold
  // dropped from the count while the frame stands `executing` with nothing left to play.
  rallyHold = beginAnimationHold('parliament-neutral-rally', {
    maxHoldMs: neutralRallyHoldMs(owed),
    expire: () => {
      if (neutralRallyFlow.owed?.seq === owed.seq) {
        console.warn(`[parliament] rally #${owed.seq}: outlived its ceiling — ended`);
        endRallyFlow();
      }
    },
  });
  const measure = (selector: string) => (root === undefined ? undefined : placeFigureRect(root, selector));
  rallyHandle?.skip();
  rallyHandle = runNeutralRally(owed, {
    pool: () => measure('[data-parl-neutral-cube]'),
    votePlace: (vote) => measure(`.con-parl__slot[data-instance="${vote.instance}"] [data-seq="${vote.seq}"]`),
    supportPlace: (party, place) => measure(plaquePlaceSelector(party, place)),
    fly: (from, to, onLanded, onLifted) => flyDelegate('neutral', from, to, 0, onLanded, {onLifted}),
    coinOrigin: () => {
      const node = root?.querySelector<HTMLElement>(`[data-parl-count-id="${RALLY_COUNT_CHIP_ID}"] .con-band__num`) ??
        root?.querySelector<HTMLElement>(`[data-parl-count-id="${RALLY_COUNT_CHIP_ID}"]`);
      const r = node?.getBoundingClientRect();
      return r === undefined || r.width < 2 ? undefined : {x: r.left + r.width / 2, y: r.top + r.height / 2};
    },
    // The coin: the M€ row held since the answer (`seedNeutralRallyHolds`) ticks on the touchdown; a hold
    // nobody seeded (reduced motion, a standalone host without the price known) resolves at once — honestly early.
    // …born on the count chip as an OBJECT (ledger HC): the flight's own verdict judges it painted at the birth — a
    // section leaving under a B degrades the coin to the counter's tick, never a token born over nothing.
    coin: (origin) => {
      const chip = root?.querySelector<HTMLElement>(`[data-parl-count-id="${RALLY_COUNT_CHIP_ID}"] .con-band__num`) ??
        root?.querySelector<HTMLElement>(`[data-parl-count-id="${RALLY_COUNT_CHIP_ID}"]`) ?? undefined;
      return flyRailReward(NEUTRAL_RALLY_RAIL_KEY, () => (chip !== undefined ? {el: chip, fx: 0.5, fy: 0.5} : origin));
    },
    onBeat: (beat) => {
      neutralRallyFlow.beat = beat;
    },
    onLifted: () => rallyCubeLifted(),
    onVoteLanded: (vote) => rallyVoteLanded(vote),
    onSupportLanded: (entry) => rallySupportLanded(entry),
    onSupportRead: (entry) => rallySupportRead(entry),
    onCounted: (item) => rallyCounted(item.key),
    onDegraded: (why) => {
      if (neutralRallyFlow.degraded === '') {
        neutralRallyFlow.degraded = why;
        console.warn(`[parliament] rally: ${why} — settled without a flight`);
      }
    },
    // THE RUN OWNS ITS END (ledger HC): keyed on its own record, never on the global flag — a second record
    // arriving mid-run waits in the queue and plays after this one ends.
    onDone: () => {
      if (neutralRallyFlow.live && neutralRallyFlow.owed?.seq === owed.seq) {
        endRallyFlow();
      }
    },
  });
}
/** The owed rally is over: its hold lets go, its beats are cut, the flow reads «done». */
function finishOwedRally(): void {
  rallyHandle?.skip();
  rallyHandle = undefined;
  rallyHold?.release();
  rallyHold = undefined;
  neutralRallyFlow.beat = 'done';
}
/** The rally is over (or could not play): the hold lets go, and the workspace's ONE guarded ending is asked. */
function endRallyFlow(): void {
  finishOwedRally();
  // THE NEXT RALLY PLAYS IN PLACE (ledger HC — two Prelude campaigns back to back): same stage, same frame, its
  // pieces already hidden; the flow ends only after the last one.
  if (takeQueuedNeutralRally()) {
    neutralRallyFlow.live = true;
    neutralRallyFlow.beat = 'votes';
    void nextTick(() => probeTick(() => playOwedRally()));
    return;
  }
  emit('flow-complete', 'rally');
}
/** The flow is over: the holds are gone with their beats, and the workspace concludes. */
function endQuestFlow(): void {
  retireQuestFlow();
  emit('flow-complete', 'quest');
}
function retireQuestFlow(): void {
  retireQuestFlowOf(port);
}
/** X: the enacted resolution lifts out of the government's card (or the stage's hero, while carried). */
function inspectSitting(): void {
  const id = model.value?.phase?.summary?.enacted.resolution;
  if (id === undefined) {
    return;
  }
  const root = rootEl.value ?? undefined;
  const request: ParliamentInspectRequest = {
    kind: 'resolution', ids: [id], index: 0,
    origin: () => root?.querySelector<HTMLElement>('.con-parl__gov-card .pcard') ?? root?.querySelector<HTMLElement>('.con-parl__gov-card') ?? null,
  };
  emit('inspect', request);
}
/**
 * A PARTY ACTION from its plaque — the Parliament's door into the ONE
 * execution point (the action workspace, nested inside this screen). The
 * pressed plaque is the descent's origin; a closed door names its reason.
 */
// ── «ВАШИ ЭФФЕКТЫ», the inner step (Парламент v8 § 6) ──────────────
function openEffectsStep(): void {
  if (openParliamentEffectsHost(effectsHostGroups.value.length, effectsHostEntries.value.length)) {
    parliamentFlow.stage = 'effects';
  }
}
function closeEffectsStep(): void {
  closeParliamentEffectsHost();
  parliamentFlow.stage = 'browse';
  parliamentFlow.zone = 'effects';
}
/** The DOM tile of an action group of the step — the descent's origin and the inspector's lift. */
function effectsTileOf(key: string): HTMLElement | undefined {
  const root = rootEl.value ?? undefined;
  return root?.querySelector<HTMLElement>('[data-parl-fx-entry="' + key + '"]') ?? undefined;
}
/**
 * «ВАШИ ЭФФЕКТЫ» (ONE FRAMEWORK С6): the ACTIONS zone is the section's own (↑↓ walk the tiles, → crosses into the
 * explorer, A is the bench's door, X inspects the source); the EFFECTS zone is the explorer's — every intent goes to
 * it, and ← at its first column (the cursor did not move) comes back to the actions. B folds the explorer's detail
 * first, then the step.
 */
function handleEffectsIntent(intent: GamepadIntent): void {
  const host = parliamentEffectsHost;
  const groups = effectsHostGroups.value;
  const entries = effectsHostEntries.value;
  if (host.zone === 'effects') {
    const explorer = effectsStep.value?.explorer();
    if (consoleActionOf(intent) === 'back') {
      if (explorer?.consumeEffectsBack() !== true) {
        closeEffectsStep();
      }
      return;
    }
    const before = parliamentEffectsExplorerUi.focusKey;
    handPadTo(explorer, 'parliamentEffects', intent);
    if (intent.kind === 'nav' && intent.dir === 'left' && groups.length > 0 && parliamentEffectsExplorerUi.detail === undefined &&
        parliamentEffectsExplorerUi.focusKey === before) {
      host.zone = 'actions';
    }
    return;
  }
  if (intent.kind === 'nav') {
    const next = actionsZoneStep(host.actionCursor, groups.length, entries.length, intent.dir);
    host.zone = next.zone;
    host.actionCursor = next.cursor;
    return;
  }
  const group = effectsFocusedGroup.value;
  switch (consoleActionOf(intent)) {
  case 'back':
    closeEffectsStep();
    return;
  case 'primary': {
    if (group === undefined) {
      return;
    }
    if (group.resolutionAction !== undefined) {
      openResolutionAction();
      return;
    }
    const party = group.party;
    const index = view.value.parties.findIndex((p) => p.party === party);
    const state = partyActionStates.value[index];
    const actionId = party === undefined ? undefined : partyActionOf(party);
    if (party === undefined || actionId === undefined || state === undefined) {
      return;
    }
    openAction(party, actionId, state, effectsTileOf(group.key));
    return;
  }
  case 'inspect': {
    if (group === undefined) {
      return;
    }
    const origin = () => effectsTileOf(group.key)?.querySelector<HTMLElement>('img') ?? null;
    const law = group.resolutionAction !== undefined ? effectsInput.value.enacted : undefined;
    const party = group.party ?? group.resolutionParty;
    if (law !== undefined) {
      emit('inspect', {kind: 'resolution', ids: [law.resolutionId], index: 0, origin} as ParliamentInspectRequest);
    } else if (party !== undefined) {
      emit('inspect', {kind: 'party', party, origin} as ParliamentInspectRequest);
    }
    return;
  }
  default:
    return;
  }
}
function openAction(party: ReduxParty, id: PartyActionId, state: PartyActionStateVm, from?: HTMLElement): void {
  const refusal = partyActionRefusal(state, id === 'unity-trade' || bridge.value.actions[id] !== undefined, props.awaitingInput);
  if (refusal !== undefined) {
    emit('notice', refusal);
    return;
  }
  armPartyActionDescent(rootEl.value ?? undefined, party, from);
  emit('open-action', party);
}
/**
 * THE ENACTED RESOLUTION'S ACTION from the government (Open IP Trade) —
 * the party door's twin: the law's card is the descent's origin; a closed
 * door names its reason (the server's own, the state's word).
 */
function openResolutionAction(): void {
  const action = pv.value.game.parliament?.viewer?.resolutionAction;
  const state = resolutionActionState.value;
  if (action === undefined || state.kind === 'none') {
    emit('notice', translateText('The enacted resolution has no action of its own'));
    return;
  }
  const offered = bridge.value.resolutionAction !== undefined && bridge.value.resolutionAction.resolution === action.resolution;
  const refusal = resolutionActionRefusal(state, offered, props.awaitingInput);
  if (refusal !== undefined) {
    emit('notice', refusal);
    return;
  }
  armResolutionActionDescent(rootEl.value ?? undefined);
  emit('open-resolution-action', {resolution: action.resolution, party: action.party});
}
// ── the seat / sitting stage phrase ─────────────────────────────────
function openStage(stage: ParliamentStage): void {
  const tier = tableTierEl.value ?? undefined;
  const rect = tier?.getBoundingClientRect();
  stageFromRect.value = rect !== undefined && rect.width > 0 ? {left: rect.left, top: rect.top, width: rect.width, height: rect.height} : undefined;
  parliamentFlow.stage = stage;
  // A WALK is a transient beat, never a navigation destination (the workspace flow's commit boundary):
  // its frame is `executing` — B and A are `none` for its length, and a double press is impossible.
  setWorkspaceFramePhase('parliament', stage === 'sitting' ? sittingWorkspacePhase(sittingStage.value, false) : stage === 'walk' || stage === 'rally' ? 'executing' : 'configure');
}
function closeStage(): void {
  closeStageOf(port);
}
/**
 * THE PHASE IS OVER. A PHASE-anchored root leaves WITH its stage standing
 * (the shell's `closeWorkspaceRoot` on the falling edge — one motion of
 * the whole surface, never a stage folding to browse under a leaving
 * frame). A Parliament the player walked into on their own is the PHASE's
 * from the moment the sitting rose in it (`raiseSittingFromBrowse` adopts
 * the root with the phase's anchor), so it leaves with the phase the same
 * way; only a Parliament the sitting never stood in — a hosted step on its
 * host's time — folds its stage back to the browse layer.
 */
/**
 * IS THIS ROOT ON ITS WAY OUT? (v3 В1) The phase's end closes a PHASE-anchored Parliament — and the
 * SHELL's own watcher gets there FIRST, in the same flush, so by the time this section is asked the
 * frame is already gone and its anchor with it. Both facts mean the same thing and both must count:
 * the frame no longer renders, or it still does and is the phase's. The walked-in Parliament the
 * sitting rose in carries the phase's anchor since that rise (the adoption), so it closes too; a
 * frame on another anchor (a hosted Parliament, an `always` frame the sitting never stood in) is NOT
 * closing — it folds back to browse and goes on living on the live view.
 */
function rootIsClosing(): boolean {
  return !workspaceFrameRenders('parliament') || workspaceFrameAnchor('parliament')?.type === 'phase';
}
function endSitting(): void {
  killSittingMotion();
  if (rootIsClosing()) {
    // The surface leaves WITH its stage: folding to browse under a leaving frame shows the player the
    // overview for the length of a dissolve — a screen they never asked for (v3 В1).
    walkOwed.value = false;
  } else {
    closeStage();
  }
  emit('flow-complete', 'sitting');
}
/**
 * THE OPENING (the section mounts with the sitting standing, or the stage
 * unfolds over the browse layer): where the walk starts and what it plays.
 *  · a sitting whose chain this session SAW arrive (the transport seeded its
 *    holds from the table as it stood — `sittingSeededLive`) and that no
 *    page of has played yet: the VERDICT page, and the walk goes on from it;
 *  · with NO memory of this sitting (a reload inside the sequence): the
 *    step's last page in its final poses — nothing replays, the holds are
 *    dropped;
 *  · past the barrier with a memory (a collapsed sitting coming back, the
 *    frame back from the board): the first unplayed page, with the holds
 *    the transport seeded while the section was away — the walk goes on
 *    from there (the tile's RECEIPT is read first when one is owed).
 */
/**
 * THE SITTING RISES IN THE PARLIAMENT THE PLAYER ALREADY STANDS IN — by the handoff of every door into it (`PARLIAMENT_DOOR`, invariant 16: an automatic
 * taking of the screen waits for what the player is still owed there). A section being BORN is not asked: the door that opened it has been.
 *
 * WHY (the gate's dense3, 2027-01-02): the player was reading a batch they had drawn, one card still to take, when the generation ended elsewhere; the
 * verdict, the law and the agenda were all told under those cards, and the sitting was at its close by the time they were taken.
 */
async function riseInPlace(position: SittingPosition): Promise<void> {
  if (parliamentFlow.stage !== 'browse' || !sectionStood || !screenHandoffOwed(PARLIAMENT_DOOR)) {
    raiseSittingFromBrowse(position);
    return;
  }
  if (risingInPlace) {
    return; // one wait for one rise; it reads the position as it stands at its end
  }
  risingInPlace = true;
  const may = (): boolean => flowScope.ended === undefined && sitting.value !== undefined && parliamentFlow.stage === 'browse' && !props.leaving;
  try {
    await waitScreenHandoff('parliament-in-place', {...PARLIAMENT_DOOR, alive: may});
  } finally {
    risingInPlace = false;
  }
  const now = sitting.value;
  if (now !== undefined && may()) {
    raiseSittingFromBrowse(now);
    setWorkspaceFramePhase('parliament', sittingWorkspacePhase(sittingStage.value, false));
  }
}
/** The sitting takes the stage from the browse layer (the phase's rising edge, or a stage folded back under it). */
function raiseSittingFromBrowse(position: SittingPosition): void {
  if (parliamentFlow.stage !== 'browse') {
    return;
  }
  parliamentFlow.zone = 'government';
  planOpening(position);
  openStage('sitting');
  // THE SITTING ADOPTS THE FRAME IT STANDS IN — AND TAKES ITS ANCHOR IN THE SAME WRITE (L1 — the box's 3038 · 3014): a
  // Parliament the player walked into from the wheel (`always` — the anchor of the player's TURN) became the sitting's
  // home with that anchor kept, and every reader of the anchor judged a sitting by the turn: the turn's rule dropped its
  // park under the player's B, `goBoardHome` / `discardWorkspacePark` took it as a look, the phase's end left it
  // standing. The ROOT frame the phase did not make is the phase's from here (`adoptWorkspaceFrame`), and it ends with
  // the phase like every phase root (`closePhaseRoot`); a Parliament hosted as a step keeps its host's time.
  const phase = sittingWorkspacePhase(sittingStage.value, false);
  if (workspaceFrameIndex('parliament') === 0 && workspaceFrameAnchor('parliament')?.type !== 'phase') {
    adoptWorkspaceFrame('parliament', {phase, serves: workspaceKindSpec('parliament').serves, anchor: {type: 'phase', phase: Phase.PARLIAMENT}, lend: false});
  } else {
    setWorkspaceFramePhase('parliament', phase);
  }
}
function planOpening(position: SittingPosition): void {
  const key = sittingKey.value;
  const played = (stage: SittingStage) => sittingStagePlayed(key, stage);
  if (verdictStandsAt(position.step) || (sittingSeededLive(key) && !sittingSessionKnown(key))) {
    parliamentFlow.sittingPage = 0;
    // A CARD'S ANSWER TO THE CHANGE OF POWER (TR62) is owed to the enactment's tail: its batch rides the response
    // that brought the chain and waits for the seals to change places (`rulingChangeDraw.ts` — the seed opened
    // the park in that response's apply block; opening it again is idempotent).
    openRulingChangePark(key);
    return;
  }
  if (!sittingSessionKnown(key)) {
    for (const stage of position.pages) {
      notePlayedSittingStage(key, stage);
    }
    // (Nothing will play: the walk stands at its end — nothing of this sitting is owed to a chain after it, #260.)
    noteSittingWalkAtEnd(key, position.pages.length);
    // …and the results card is simply STANDING for a sitting re-read at its final poses: nothing will play,
    // so nothing will reveal it, and `resultsHidden` (which keeps the panel off the table while the renewal
    // moves) must not hold it hidden for ever.
    sittingMotion.resultsRevealed = true;
    resetParliamentHolds();
    // …and a rating owed to the enactment's tail (TR63) has no tail left to ride: it ticks now — the card too (TR62).
    releaseUntoldRulingRatings({reason: 'superseded', what: 'the sitting is re-read past its enactment'});
    letRulingChangeParkGo(key);
    parliamentRewardState.receiptShowing = false;
    parliamentFlow.sittingPage = position.pages.length - 1;
    return;
  }
  // Past an enactment this session already told: the tail will not replay — an owed rating ticks now.
  if (played('enact')) {
    releaseUntoldRulingRatings({reason: 'superseded', what: 'the enactment was told already — the walk goes on past it'});
    letRulingChangeParkGo(key);
  }
  const receipt = takeTileReceipt(key);
  // …and the WORLD's own receipt: the frame is back from the board and the
  // reward page owes one read of the planet line before the walk goes on
  // (the tile's receipt grammar, for a move that belongs to no seat).
  const worldReceipt = takeWorldReceipt(key);
  const worldOwed = worldReceipt !== undefined || worldMoveOwed(key);
  parliamentFlow.sittingPage = sittingStartPage(position, played, receipt !== undefined || worldOwed);
  // «ИСТРЕБИТЕЛЬ» (TR78): the enactment page held for a table's answer and the answer let the chain through — it
  // owes its ПОДДЕРЖКА and ПРИНЯТИЕ before anything past it.
  if (careerResumeOwed(key, model.value?.phase) && position.pages.includes('enact')) {
    parliamentFlow.sittingPage = position.pages.indexOf('enact');
  }
  const onReward = position.pages[parliamentFlow.sittingPage] === 'reward';
  // The receipt is READ on the reward page; a walk that cannot start there (the gate already answered) owes no read.
  parliamentRewardState.receiptShowing = receipt !== undefined && onReward;
  parliamentWorldBeatState.receiptShowing = worldReceipt !== undefined && onReward;
}
/** A new server step: the walk re-seats on the step's first unplayed page and goes on. */
function enterServerStep(): void {
  const position = sitting.value;
  if (position === undefined) {
    return;
  }
  const key = sittingKey.value;
  // THE LEDGER'S READ IS OWED ACROSS A STEP CHANGE (Colonial Affairs): the last hosted step's answer carries the
  // server straight to the sitting's end, and the walk would re-seat past the reward page — the page whose ledger
  // now reads what every step paid. A step that was open a flush ago (`stepOpenMirror` — the post-flush door
  // watcher has not run yet) and is open no more seats the walk on the reward page first, like a tile's receipt.
  const ledgerRead = sittingLedger.value !== undefined && stepOpenMirror.value && !sittingStepOpen.value;
  if (ledgerRead) {
    ledgerReadOwed.value = true;
  }
  // A hosted FRAME still standing IN THE OPEN ZONE (the colonies of the winner's free colony — the server moved
  // to the sitting's end the moment the pick was answered, the cube is still flying) seats the walk on the
  // reward page too: the step is where the player is, and the page holds until the frame has left. The door
  // must have been OPEN (`stepOpenMirror`): the frame is pushed the moment its prompt is admitted — in the very
  // update that brings the enactment — and a frame merely PUSHED must not skip the enactment's own beats.
  const hostedFrameStands = stepOpenMirror.value && stepFrameNested.value;
  // The WORLD's move (and the read of its result) is owed on the reward page too — a move STILL TO PLAY only
  // once the enactment has played: seated straight on the reward page at the step's ENTRY, the walk skipped
  // ПРИНЯТИЕ (the enacted card never reached the hero slot) and the seat's wave was released as «nothing to
  // fly from» — measured on Mohole Contest (the same step change Gas Export / Heat Capture arrive by). An
  // unplayed enactment starts the walk anyway, and the reward page follows it by itself.
  const worldOwed = (worldMoveOwed(key) && sittingStagePlayed(key, 'enact')) || worldReceiptOwed(key) || parliamentWorldBeatState.receiptShowing;
  // …and a RECEIPT OF THE TABLE still owed (the seat's take answered as the last ask of the step): the reward page first.
  parliamentFlow.sittingPage = sittingStartPage(position, (stage) => sittingStagePlayed(key, stage), ledgerRead || hostedFrameStands || worldOwed || tableReceiptsOwed());
  // «ИСТРЕБИТЕЛЬ» (TR78): the answer let the chain through — the walk goes BACK to nothing: it stands on the enactment
  // page it held, which now owes its ПОДДЕРЖКА and ПРИНЯТИЕ (never the reward page past them).
  if (careerResumeOwed(key, model.value?.phase) && position.pages.includes('enact')) {
    parliamentFlow.sittingPage = position.pages.indexOf('enact');
  }
  queueWalk();
}
// ── the director's walk ─────────────────────────────────────────────
/** Run the walk once the DOM (and the stage's unfold) stands — idempotent. */
function queueWalk(): void {
  if (walkQueued.value) {
    return;
  }
  walkQueued.value = true;
  void nextTick(() => probeTick(() => {
    walkQueued.value = false;
    void runWalk();
  }));
}
function directorContext(): SittingDirectorContext | undefined {
  const root = rootEl.value ?? undefined;
  const summary = model.value?.phase?.summary;
  if (root === undefined || summary === undefined) {
    return undefined;
  }
  const key = sittingKey.value;
  return {
    root, view: view.value, model: model.value, summary, viewer: viewerColor.value,
    // «ИСТРЕБИТЕЛЬ» (TR78): the chain waits on a table's answer to the winner's step — read LIVE, the server's.
    careerPaused: () => careerPausedAt(model.value?.phase),
    agendaTold: careerAgendaTold(key),
    onCareerTold: () => noteCareerAgendaTold(key),
    playAgendaWalk: (record: AgendaWalkRecordLike, hooks: AgendaWalkHooks) => {
      const agendaNow = agenda.value ?? undefined;
      if (agendaNow === undefined) {
        hooks.onLanded();
        return;
      }
      void agendaNow.playAgendaWalk(record, hooks);
    },
  };
}
/**
 * MAY THE SITTING STEP ASIDE FOR THE PLANET right now? Only once nothing of
 * this seat's is standing in the stage: the wave has landed, no ask of the
 * viewer's is open, no hosted frame is still inside. The world's move is a
 * beat of the sitting, never an interruption of the player's own work.
 */
/** The readiness net fired: the stage never entered for `id` — the ordinary reveal takes the batch. */
function onDrawNet(id: number): void {
  cancelDrawNet = undefined;
  if (drawAwaitingZone.value === id) {
    refuseParliamentDraw(id, 'stage-never-entered');
  }
}
function mayYieldForWorld(position: SittingPosition): boolean {
  // …or the seat's own step set off a placement on the board (the ocean of 0 °C — a TAIL, never a door):
  // the planet's story and that placement share ONE trip to the board, so the frame steps aside now and
  // the placement takes over there (`runWorldMoveBeat` leaves the stack aside while the board is busy).
  const settled = sittingRewardSettled(position) || (position.rewardStep === 'placement' && position.tail === true) ||
    // …or ANOTHER SEAT placed its tile BEFORE this seat in the law's order (PL-764 — the bot first): the board shows
    // that tile land BEFORE this seat's own door is offered (the door stays shut while the frame is away).
    (position.rewardStep === 'placement' && seatTileOwed(sittingKey.value) && !consoleParliamentUi.boardDoorOpen);
  return settled && !rewardPending.value && !parliamentRewardState.receiptShowing &&
    !ledgerReadOwed.value && !stepFrameNested.value && !sittingStepOpen.value && !tableReceiptOwed.value && !parliamentDrawStanding();
}
/** May the walk leave `stage` by itself? The verdict (read — the soft gates), the enactment and the renewal always; the reward once nothing of this seat's is open there. */
function mayLeave(stage: SittingStage, position: SittingPosition): boolean {
  if (stage === 'verdict' || stage === 'renewal') {
    return true;
  }
  // «ПРИЁМКА»: a card the sitting drew stands for the player — the walk waits for the take, on the page that drew it.
  if (stage === 'enact') {
    return !parliamentDrawStanding();
  }
  if (stage === 'reward') {
    // …and never while a hosted FRAME still stands in the zone (the colonies' build chain after the pick).
    return sittingRewardSettled(position) && !rewardPending.value && !parliamentRewardState.receiptShowing && !ledgerReadOwed.value && !tableReceiptOwed.value &&
      // …and never while the PLANET's own move is still owed to the board, or its read to the page.
      !worldMoveOwed(sittingKey.value) && !parliamentWorldBeatState.receiptShowing && !stepFrameNested.value && !parliamentDrawStanding();
  }
  return false;
}
/**
 * THE WALK — the director turns the sitting's pages: every page's beats
 * play ONCE per session (a page turned back and forth replays nothing),
 * the reward page replays for what arrived since (a wave owed, the tile's
 * receipt), and the walk advances by itself over the auto pages until a
 * STOP: the verdict, an ask of this seat, a wait on another, the results.
 * The position is re-read after every beat, so a step that arrived
 * mid-beat (a poll, the viewer's own answer) is picked up where it lands.
 */
async function runWalk(): Promise<void> {
  if (walking.value) {
    // A walk queued while one is RUNNING is OWED, never dropped: the running loop may already have passed the
    // check its trigger changed (a reward that arrived mid-beat — the API answering the last pairs of Colonial
    // Affairs while the ledger read), and only the `finally` below re-queues on `walkOwed`.
    walkOwed.value = true;
    return;
  }
  if (stageEntering.value || !sittingUp.value) {
    return;
  }
  walking.value = true;
  try {
    for (let guard = 0; guard < 16; guard++) {
      const position = sitting.value;
      if (position === undefined || !sittingUp.value) {
        break;
      }
      const cursor = Math.max(0, Math.min(position.pages.length - 1, parliamentFlow.sittingPage));
      parliamentFlow.sittingPage = cursor;
      const stage = position.pages[cursor];
      const ctx = directorContext();
      if (ctx === undefined) {
        break;
      }
      // A BEAT IS PLAYED ONLY ON ITS OWN SURFACE (v4, kept): a beat whose objects live in the BODY may
      // not start while the body is still swapping, and a beat that measures inside a panel may not
      // start before that panel stands. One flush is what starts the swap (the page changed in this very
      // loop, with no patch in between), so the walk asks for it and then reads the leave; the swap's
      // completion re-queues the walk, and nothing is marked played, so nothing is skipped. Measured in
      // v4: without it the renewal's first beat played under a panel still fading over the very table it
      // was moving things on, and the reward's wave measured a hidden panel — its hold then sat to the
      // 12 s ceiling, `rewardPending` never cleared, and the walk never left the reward at all.
      await nextTick();
      if (sittingBody.value === 'parties' && stageLeaving.value) {
        break;
      }
      // …and a beat whose objects live in a body still UNFOLDING (the ledger's rows, the card landing on
      // its hero slot) waits for the entrance to end — its end re-queues the walk (nothing is marked
      // played, so nothing is skipped). A wave measured mid-unfold leaves a row that is still moving.
      if (stageEntering.value || fieldSettling.value) {
        break;
      }
      const key = sittingKey.value;
      const receipt = stage === 'reward' && parliamentRewardState.receiptShowing;
      // The ledger's READ after a hosted step (Colonial Affairs): a beat of its own, like the tile's receipt.
      const ledgerRead = stage === 'reward' && ledgerReadOwed.value;
      // …and the PLANET's own read, once the frame is back from the board.
      const worldRead = stage === 'reward' && parliamentWorldBeatState.receiptShowing;
      // «ИСТРЕБИТЕЛЬ» (TR78): the enactment page held after its ПОВЕСТКА while the chain waited on a table's answer —
      // the answer has let the support and the enactment through, and the page plays them now (the same page).
      // …and a page CUT inside that ПОВЕСТКА (the player collapsed the sitting while the step played) has said nothing: it
      // is booked as played from its first beat, so nothing of it plays again, and the question waited for a word nobody
      // was left to say (#419 — `X Inspect · B Collapse` for as long as the player stayed). The walk stands on a played
      // page the chain is paused at: there is nothing more to tell before the question.
      if (stage === 'enact' && sittingStagePlayed(key, stage) && careerPausedAt(model.value?.phase) && !careerAgendaTold(key)) {
        noteCareerAgendaTold(key);
      }
      const careerResume = stage === 'enact' && careerResumeOwed(key, model.value?.phase);
      if (!sittingStagePlayed(key, stage) || receipt || ledgerRead || worldRead || careerResume || (stage === 'reward' && (rewardPending.value || tableReceiptOwed.value))) {
        notePlayedSittingStage(key, stage);
        // (The walk moves — a wait for the sitting's story counts its budget from here, #260.)
        noteSittingWalkStep(key);
        if (await playSittingStage(stage, sittingBeatList.value, ctx, {compact: false}) === 'killed') {
          // THE PLAY WAS CUT (a close, the phase's end, a newer play — wait graph R4): it RESOLVED, so this walk
          // ends here and its `finally` lowers `walking`; whoever cut it owns what comes next (`walkOwed` re-queues).
          break;
        }
        if (stage === 'enact' && careerAgendaTold(key) && !careerPausedAt(model.value?.phase)) {
          noteCareerResumed(key);
        }
        // «ПРИЁМКА»: a card this page drew (the ПОВЕСТКА's card step, released at the page's rest) stands in the
        // Parliament's draw stage — the walk waits for the player's take before the next beat.
        await parliamentDrawsSettled();
        if (stage === 'enact') {
          // THE ENACTMENT'S TAIL (TR62): the seals have changed places — a card that answered the change of power is
          // handed to the draw stage now (off the deck into the reveal), and the walk goes on from the player's take.
          await deliverRulingChangeDraws();
        }
        if (receipt) {
          parliamentRewardState.receiptShowing = false;
        }
        if (ledgerRead) {
          ledgerReadOwed.value = false;
        }
        if (worldRead) {
          parliamentWorldBeatState.receiptShowing = false;
        }
      }
      // THE ENGINE'S TAIL of the seat's own step (the 0 °C ocean the winner's temperature step set off —
      // Mohole Contest) stands behind the same door as the winner's tile, and the WALK opens it — once
      // the page is quiet (the wave landed, nothing hosted, nothing still to read) — never a press: the
      // shell's `placementActive` edge then yields the stack, or the planet beat below does first and the
      // placement takes over on the board (one trip for the glide and the ocean).
      if (stage === 'reward' && position.rewardStep === 'placement' && position.tail === true && !rewardPending.value &&
          !parliamentRewardState.receiptShowing && !ledgerReadOwed.value && !stepFrameNested.value && !sittingStepOpen.value) {
        consoleParliamentUi.boardDoorOpen = true;
      }
      // THE WORLD MOVES ON THE BOARD, so the sitting steps aside for it —
      // the winner-tile door's own grammar, driven by the walk instead of
      // by a press (nobody chose this; the law did). The frame unmounts
      // here, so the walk stops: the board-beat park tells the planet's
      // story, the module puts the stack back, and the section's own mount
      // re-queues the walk on the reward page with the receipt owed.
      // (A QUESTION THE SITTING DOES NOT HOST comes first — the walk stops for it on whatever page it stands, and
      // once that page is quiet the sitting gives its stage to the question's own mode: `yieldSittingToQuestion`.)
      if (sittingForeignQuestion.value) {
        if (sittingQuestionDoor.value) {
          yieldSittingToQuestion();
        }
        break;
      }
      if (stage === 'reward' && worldMoveOwed(key) && mayYieldForWorld(position)) {
        if (trackMoveOwed(key)) {
          // THE COLONY TABLE MOVES ON THE COLONIES SCREEN (Unity Budget), so the sitting HOSTS that screen
          // as its own SHOW step — the winner's-colony frame, pushed by the record instead of a question.
          // The frame stands in the stage zone (`stepFrameNested` opens the field), the wave rolls over
          // every track, the frame leaves by itself, and its departure re-queues this walk on the reward
          // page with the colonies line owed a read. The walk stops here for exactly that.
          void runTrackMoveBeat(key);
        } else {
          // A beat the stack REFUSED (no root that steps aside) is over at once — the records are marked
          // shown, the results' planet line states the move — and the walk must go on from here: it once
          // stood on the reward page for good, waiting for a remount that never came (an observer whose
          // sitting stood over its start root, Water Export's ocean).
          // The board keeps the seat's business only for a TAIL placement (the 0 °C ocean): a DOOR placement standing
          // behind «К полю» (PL-764 — the trip went before it) is the stage's, so the frame comes back for it.
          const doorStands = position.rewardStep === 'placement' && position.tail !== true;
          void runWorldMoveBeat(key, {boardBusy: () => !doorStands && pv.value.waitingFor?.type === 'space'}).then((played) => {
            if (!played && parliamentFlow.stage === 'sitting') {
              queueWalk();
            }
          });
        }
        break;
      }
      if (!sittingUp.value) {
        break;
      }
      const now = sitting.value;
      if (now === undefined) {
        break;
      }
      const idx = Math.min(cursor, now.pages.length - 1);
      if (now.pages[idx] !== stage) {
        // The step changed under the walk: re-seat on the first unplayed page of the new step.
        parliamentFlow.sittingPage = sittingStartPage(now, (st) => sittingStagePlayed(key, st));
        continue;
      }
      if (idx < now.pages.length - 1 && sittingPageAuto(stage) && mayLeave(stage, now)) {
        if (now.pages[idx + 1] === 'results') {
          // The results' rows wait for their own cascade: hidden from the frame the panel opens.
          sittingMotion.resultsRevealed = false;
        }
        parliamentFlow.sittingPage = idx + 1;
        continue;
      }
      // THE WALK STOPS. On the LAST page of the position, with its beats played, it has played everything this position
      // owes the screen — what comes after the sitting's story may come now (`sittingWalkOwed.ts`, #260). A stop on an
      // earlier page (a beat still landing, a question) is not an end.
      if (idx === now.pages.length - 1 && sittingStagePlayed(key, stage)) {
        noteSittingWalkAtEnd(key, now.pages.length);
      }
      break;
    }
  } finally {
    walking.value = false;
  }
  if (walkOwed.value) {
    walkOwed.value = false;
    queueWalk();
  }
}
/**
 * THE SITTING YIELDS ITS STAGE TO A QUESTION IT DOES NOT HOST (`sittingForeignQuestion`) — called by the WALK, between
 * beats, with the page quiet. The stage folds to the overview and the overview's own doors are asked in the same
 * tick (`reconcileStandingPrompts` — the grant opens its vote, a pick its mode): the overview never paints, one
 * stage hands over to the next. The sitting is NOT over — the phase stands, its position stands; when the answer has
 * landed and the mode folds back to the overview, the stage watcher raises the sitting again («a sitting stands and
 * the stage is browse») and the walk goes on from the page it held: «получено», the renewal, the results.
 *
 * ONCE PER SERVER POSITION: a door that did not open is not asked in a loop — the sitting takes its stage back and
 * the question stays OWED (`standingQuestionServed` says so), for the nets to name.
 */
let sittingYieldedAt = '';
function yieldSittingToQuestion(): void {
  const key = answerKey.value;
  if (sittingYieldedAt === key) {
    return;
  }
  sittingYieldedAt = key;
  closeStage();
  reconciledKey.value = '';
  reconcileStandingPrompts();
  const position = sitting.value;
  if (parliamentFlow.stage === 'browse' && position !== undefined) {
    raiseSittingFromBrowse(position);
  }
}
/**
 * СМЕНА ТЕЛА (v5 §3): the row is pushed shut downward as one group while the new body unfolds from
 * under the band, and the carrier card gives its one impulse — the cause of the work that is opening.
 * The band itself does not take part: it stands still and changes only its text.
 */
function onStageEnter(el: Element, done: () => void): void {
  stageEntering.value = true;
  pulseCarrier(rootEl.value instanceof HTMLElement ?
    rootEl.value.querySelector<HTMLElement>('[data-parl-gov-carry] .con-parl__gov-card') ?? undefined : undefined);
  playBodyUnfold(el as HTMLElement, tableTierEl.value ?? undefined, stageFromRect.value, () => {
    stageEntering.value = false;
    done();
    if (parliamentFlow.stage === 'sitting') {
      queueWalk();
    }
    // «ОТВЕТ СТОЛА» on the section's own stage (TR78): it has entered — the flight may measure, the picker may come.
    if (answerStageUp.value) {
      noteTableAnswerPaneIn();
    }
    // «ПРИЁМКА» on the section's own stage: it has entered — the reveal may be teleported into its zone.
    if (drawStageUp.value) {
      noteParliamentDrawPaneIn();
    }
  });
}
function onStageLeave(el: Element, done: () => void): void {
  stageLeaving.value = true;
  playBodyFold(el as HTMLElement, tableTierEl.value ?? undefined, () => {
    stageLeaving.value = false;
    done();
    // The row is back: a beat whose objects live in it can play now.
    if (parliamentFlow.stage === 'sitting') {
      queueWalk();
    }
  });
}
function onStageEnterCancelled(el: Element): void {
  stageEntering.value = false;
  (el as HTMLElement).style.clipPath = '';
  settleRow(tableTierEl.value ?? undefined, !stagePanelUp.value);
}
function onStageLeaveCancelled(): void {
  stageLeaving.value = false;
  settleRow(tableTierEl.value ?? undefined, !stagePanelUp.value);
}
/** A layer of the STANDING stage rises from inside (the zone's layer phrase); its end is the pane's readiness. */
function onStageLayerEnter(el: Element, done: () => void): void {
  const kind = (el as HTMLElement).dataset.parlStageLayer;
  playZoneLayerEnter(el as HTMLElement, () => {
    if (kind === 'answer') {
      noteTableAnswerPaneIn();
    } else if (kind === 'draw') {
      noteParliamentDrawPaneIn();
    }
    done();
  });
}
/** …and the leaving one folds down IN PLACE — out of the flow, so the entering layer keeps its box. */
function onStageLayerLeave(el: Element, done: () => void): void {
  const layer = el as HTMLElement;
  layer.style.position = 'absolute';
  layer.style.inset = '0';
  playBodyFold(layer, undefined, done);
}
function onStageLayerCancelled(el: Element): void {
  const layer = el as HTMLElement;
  layer.style.position = '';
  layer.style.inset = '';
  layer.style.opacity = '';
}
// ── submits (byte-identical to the live prompt) ─────────────────────
/** The seat pick's A — `from` is the rect of the cube that leaves the card (the flight's source after the answer). */
function submitSeat(from: Rect | undefined): void {
  const slot = focusedSlot.value;
  if (slot === undefined) {
    return;
  }
  seatFrom.value = from;
  send(seatResponse(bridge.value, slot.party), 'seat');
}
function send(response: InputResponse | undefined, from: ParliamentStage): void {
  // (A surface reading its FROZEN view — leaving — composes against a question that is gone: the press is absorbed,
  // never posted against whatever the server asks now.)
  if (frozenView.value !== undefined) {
    return;
  }
  if (response === undefined) {
    emit('notice', translateText('This option is no longer offered'));
    if (from === 'vote') {
      parliamentFlow.voteSnapshot = undefined;
    } else if (from !== 'sitting') {
      closeStage();
    }
    return;
  }
  parliamentFlow.stageBeforeSubmit = from;
  submittedKey.value = answerKey.value;
  parliamentFlow.stage = 'submitting';
  setWorkspaceFramePhase('parliament', from === 'sitting' ? 'executing' : 'committed');
  if (transportRequestInProgress()) {
    // The funnel would DROP it: park it, it goes out the moment the funnel is free (the stage already reads its
    // commit — the press is not lost, it is late by one presentation).
    parkedSubmit.value = response;
    // …and the parked answer is bounded from HERE (P4 — a funnel that never frees would hold it with no timer at all).
    submitSafetySince.value = pageNow();
    armSubmitSafety();
    return;
  }
  emitSubmit(response);
}
/** The ONE place a Parliament answer leaves for the wire — the key and the safety are taken HERE, at the real send. */
function emitSubmit(response: InputResponse): void {
  parkedSubmit.value = undefined;
  submitSafetySince.value = pageNow();
  // The key the answer is told apart from is the one standing NOW: a previous answer applied while this one was
  // parked must never read as this one's.
  submittedKey.value = answerKey.value;
  emit('submit', response);
  armSubmitSafety();
}
/**
 * THE SAFETY gives the stage back only to a submit nothing is answering. While the funnel still carries a
 * request the answer IS coming (or its refusal, which the shell's refusal watcher hands back) — a reset then
 * left a slow answer to land on a stage that no longer waited for it (a vote re-opened under its own landed
 * cube; the chairmanship's office never played), so the safety re-arms instead.
 */
function armSubmitSafety(): void {
  clearSubmitTimer();
  cancelSubmitSafety = flowScope.after(SUBMIT_SAFETY_MS, 'the Parliament submit\'s safety', () => onSubmitSafety());
}
function onSubmitSafety(): void {
  cancelSubmitSafety = undefined;
  if (parliamentFlow.stage === 'submitting' && (transportRequestInProgress() || parkedSubmit.value !== undefined)) {
    // THE SERVER'S SILENCE IS THE TRANSPORT'S TO BOUND (its own minute — `submitMachine.SUBMIT_NO_RESPONSE_MS`). While
    // OUR answer is on the wire and unanswered no gate of the funnel runs, so there is no mutual wait to cut (P4's
    // reason) — and a stage given back under a request still in flight is the very thing this safety exists to
    // prevent. The thirty seconds are counted where the wait CAN be mutual: the answer is in (its presentation's
    // gates) or parked behind the funnel. (FREEZE ZERO, stage 4 — the fault pass: an answer lost on the network gave
    // the stage back at 30 s, half a minute before the transport said «the server did not answer».)
    const onTheWire = parkedSubmit.value === undefined && transportState.phase === 'sending';
    if (onTheWire) {
      submitSafetySince.value = pageNow();
    }
    if (onTheWire || pageNow() - submitSafetySince.value < SUBMIT_SAFETY_MAX_MS) {
      armSubmitSafety();
      return;
    }
    // P4: the answer never left the funnel (or never came back) in 30 s — a wait on gates that read this stage. The
    // stage goes back to the player, the line names it.
    beginCeilingWait({id: 'parliament:submit', owner: 'parliamentSection', what: 'the Parliament answer leaving the funnel and answered',
      maxMs: SUBMIT_SAFETY_MAX_MS, detail: parkedSubmit.value !== undefined ? 'parked behind the funnel' : 'on the wire'}).ceiling();
  }
  resetSubmitting();
}
/**
 * THE ANSWER'S OWN END HANDS THE STAGE BACK (ticket-first — the press unwind's law, for a stage a COMPONENT owns): a
 * submit that did not land — refused, failed on the network, never answered — is over the moment the transport
 * settles it, and so is the stage's wait for it. It used to be noticed by the safety's next tick, up to six seconds
 * later: the stage read «submitting», the chairmanship's flow «the answer is on the wire», over a wire with nothing
 * on it (FREEZE ZERO, stage 4 — the fault pass: `wait-graph/dead-end/flow:chairman-quest … server: the answer … cannot
 * come`). An answer that ARRIVED (applied, staged, or abandoned mid-presentation) is the view's to tell — not this.
 */
const offSubmitSettled = onSubmitSettled((settle) => {
  if (parliamentFlow.stage === 'submitting' && parkedSubmit.value === undefined &&
      (settle.status === 'refused' || settle.status === 'failed' || settle.status === 'silent')) {
    resetSubmitting();
  }
});
/** A REFUSED submit gives the stage back (the shell calls it on a transport error too). */
function resetSubmitting(): void {
  clearSubmitTimer();
  parkedSubmit.value = undefined;
  // A refused close leads nowhere: the next press asks again.
  consoleParliamentUi.closeInto = undefined;
  const f = parliamentFlow;
  if (f.stage === 'submitting') {
    f.stage = f.stageBeforeSubmit === 'seat' ? 'seat' : f.stageBeforeSubmit;
    f.voteSnapshot = undefined;
    f.supportSnapshot = undefined;
    f.delegateSnapshot = undefined;
    seatFrom.value = undefined;
    if (f.stage !== 'landed' && f.stage !== 'paying') {
      freezeParliamentFit(false);
    }
    if (f.stage === 'quest' || (f.stage === 'seat' && chairmanQuestFlow.live)) {
      // The chairmanship's answer never left (or was refused): A means what it meant — send it again. Kept
      // `sent`, the re-send branch could never run and the flow stood on its reading for good.
      chairmanQuestFlow.sent = false;
      // …and what stands now is the PLAYER's press: the flow's blocking hold lets go until the answer leaves again.
      noteChairmanQuestHandedBack();
    }
    setWorkspaceFramePhase('parliament', phaseAfterRefusal(f.stage));
  }
}
/**
 * The phase a stage stands in once its submit is handed back — the one it had BEFORE the press. A LIVE door (a
 * mandatory pick, the chairmanship) is past its commit and parks the stack on B; only a staged door or a
 * voluntary vote is reversible again (`configure`).
 */
function phaseAfterRefusal(stage: ParliamentStage): WorkspacePhase {
  switch (stage) {
  case 'browse':
    return 'browse';
  case 'sitting':
    return sittingWorkspacePhase(sittingStage.value, false);
  case 'quest':
  case 'seat':
  case 'banner':
    return 'committed';
  case 'support':
    return bridge.value.supportPick?.staged === true ? 'configure' : 'committed';
  case 'delegate':
    return bridge.value.delegatePick?.staged === true ? 'configure' : 'committed';
  case 'vote':
    return bridge.value.grant !== undefined && bridge.value.grant.staged !== true ? 'committed' : 'configure';
  default:
    return 'configure';
  }
}
function clearSubmitTimer(): void {
  if (cancelSubmitSafety !== undefined) {
    cancelSubmitSafety();
    cancelSubmitSafety = undefined;
  }
}

/**
 * A BEAT NEVER WAITS ON A SCENE THE PLAYER CANNOT SEE (inventory R16 — the monkey's DUO walk of
 * `arwind-chairman-quest`: B collapsed the Parliament mid-quest, the office / the step's flights could not land on a
 * hidden section, and the quest's BLOCKING hold kept every prompt waiting to its 20 s ceiling). The scene leaving the
 * screen DRIVES the quest's beats to their end — «ДОЖАТЬ», the A path: every flight lands, every step is taken — and a
 * run that still cannot end is settled honestly. The counters the holds kept tick now; the return shows the outcome.
 */
watch(() => sceneHidden.value, (hidden: boolean): void => {
  if (!hidden) {
    return;
  }
  // Every figure in the air lands where it is going (a vote's landing hold expired at its 4 s ceiling behind a
  // collapse — the monkey's DUO shard 2): the hidden section never keeps a flight waiting for frames it cannot see.
  if (parliamentFlightsAirborne()) {
    finishParliamentFlights();
  }
  if (!chairmanQuestFlow.live) {
    return;
  }
  if (chairmanQuestBeatActive()) {
    finishChairmanQuestBeats();
  }
  if (chairmanQuestBeatActive() || chairmanQuestStalled()) {
    settleChairmanQuestBeats('the scene left the screen mid-beat');
  }
});
/** «ПРИЁМКА»: the section publishes whether it may host a draw (the ownership half — `parliamentDraw.ts`). */
watch(() => drawHostable.value, (on: boolean): void => {
  setParliamentDrawHost(drawHostId, on);
}, {immediate: true});
/**
 * …the section's own stage that was ALREADY standing (another kind folded into it, no body swap played) has entered
 * by construction — read a tick later, after the transition hooks of this very patch have run.
 */
watch(() => drawStageUp.value, (on: boolean): void => {
  if (on) {
    void nextTick(() => {
      if (drawStageUp.value && !stageEntering.value) {
        noteParliamentDrawPaneIn();
      }
    });
  }
}, {flush: 'post'});
/**
 * THE READINESS NET: a batch the Parliament claimed waits NOWHERE for a stage that has not entered — bounded. A
 * stage that never comes (a pose nobody foresaw) lets the batch go to the ordinary reveal, named; never a card
 * lost behind a zone that does not exist.
 */
watch(() => drawAwaitingZone.value, (id: number | undefined): void => {
  if (cancelDrawNet !== undefined) {
    cancelDrawNet();
    cancelDrawNet = undefined;
  }
  if (id !== undefined && typeof window !== 'undefined') {
    cancelDrawNet = flowScope.after(PARLIAMENT_DRAW_READY_NET_MS, 'the draw stage\'s readiness net', () => onDrawNet(id));
  }
}, {immediate: true});
watch(() => liveCellGiver.value, (source: ChoiceContextSource | undefined): void => {
  if (source !== undefined) {
    cellGiverLatch.value = source;
  }
}, {immediate: true});
/**
 * A read-only dossier never outlives the browse layer it was opened from (a sitting, a vote, a step take the hall).
 * …and BACK ON THE BROWSE LAYER WITH A MANDATORY PROMPT STANDING: the doors below open their stage only from
 * browse, and a value that did not change never fires again — so a gate that arrived DURING another stage (the vote
 * that completed the chairman quest — the gate rides the vote's own answer; a grant raised by a party action taken
 * from «ВАШИ ЭФФЕКТЫ») stood unanswered over an overview nothing on screen served. One pass per server position.
 */
watch(() => flow.stage, (stage: ParliamentStage): void => {
  if (stage !== 'vote') {
    cellGiverLatch.value = undefined; // the cell's grant is over — the head stops naming it
  }
  if (stage !== 'browse') {
    questDossierOpen.value = false;
    careerDossierOpen.value = false;
    return;
  }
  void nextTick(() => reconcileStandingPrompts());
});
/**
 * ANOTHER SEAT'S DELEGATE ARRIVED (a rival's vote, MarsBot's Party Politics / Lobbying): the seed hid its
 * ribbon cube in the apply block; now that the table has rendered, its flight is flown from the seat's
 * real place — one cube after another (`parliamentRivalVotes`).
 */
watch(() => rivalQueue.value, (count: number): void => {
  if (count > 0) {
    void nextTick(() => runRivalVotes());
  }
});
/**
 * THE PHASE'S END IS THE SURFACE'S END (v3 В1): the response that carries the sitting's data away is
 * the one that closes the frame (the shell's `parliamentSittingFrameLive` watcher) — the surface must
 * never render THAT view. Pre-flush, before this very render: latch the view the sitting stood with.
 * Declared first: the `leaving` watcher below keeps whatever this one froze.
 */
watch(() => props.playerView, (now: PlayerViewModel, was: PlayerViewModel | undefined): void => {
  if (frozenView.value === undefined && was !== undefined && parliamentSittingLive(was) && !parliamentSittingLive(now) && rootIsClosing()) {
    frozenView.value = was;
  }
});
/**
 * СТОЛ → ЧТЕНИЕ (v4 §1): the panel unfolds FROM THE ROW'S OWN RECT, so that rect is read at the
 * handoff and not at `openStage` — the sitting's panel goes up stages later (the reward, the results
 * card), by which time the row has been re-fitted at least once (the tile token, a profile change).
 * A `pre`-flush watcher runs BEFORE this render, so the row is still standing when it is measured.
 */
watch(() => stagePanelUp.value, (up: boolean): void => {
  if (!up) {
    return;
  }
  const tier = tableTierEl.value ?? undefined;
  const rect = tier?.getBoundingClientRect();
  if (rect !== undefined && rect.width > 0) {
    stageFromRect.value = {left: rect.left, top: rect.top, width: rect.width, height: rect.height};
  }
});
/** The shell plays the leave: freeze on the live view (a flow's conclusion, «свернуть», the yield); a cancelled leave lets go. */
watch(() => props.leaving, (on: boolean): void => {
  if (on) {
    frozenView.value ??= props.playerView;
  } else {
    frozenView.value = undefined;
    // A leave that is over (or cancelled) with the frame gone: the head latch has served; a frame still standing
    // (the leave was cancelled — a restore) keeps reading the live stack and re-latches on its next change.
    if (!sceneStepOfStartLive.value) {
      sceneStepLatch.value = false;
      headLatch.value = undefined;
      seriesLatch.value = undefined;
    }
  }
});
/**
 * THE HEAD'S LEAVE LATCH, taken SYNCHRONOUSLY while the frame stands (TRP1): the pop that starts the leave and
 * the `leaving` prop land in one flush, and a latch taken by an ordinary (post-flush) watcher would read the
 * stack AFTER the frame has left it — the standalone words, exactly what the latch exists to keep out.
 */
watch(() => sceneStepOfStartLive.value, (on: boolean): void => {
  if (on) {
    sceneStepLatch.value = true;
  }
}, {immediate: true, flush: 'sync'});
watch(() => headSeriesLive.value, (series: GrantSeries | undefined): void => {
  if (series !== undefined) {
    seriesLatch.value = series;
  } else if (stackCrumbLive.value !== undefined) {
    // The frame stands and counts nothing (a lone grant, a later stage): no count to keep for its leave.
    seriesLatch.value = undefined;
  }
}, {immediate: true, flush: 'sync'});
watch(() => stackCrumbLive.value, (crumb: ReturnType<typeof workspaceStackCrumb>): void => {
  if (crumb !== undefined) {
    headLatch.value = crumb;
  }
}, {immediate: true, flush: 'sync'});
watch(() => commands.value, (cmds: ReadonlyArray<ConsoleCommand>): void => {
  consoleParliamentUi.commands = [...cmds];
}, {immediate: true});
/** THE HALL (v8 § 5): a Parliament that is its own screen keeps the bills on the table for the vote. */
watch(() => hall.value, (on: boolean): void => {
  consoleParliamentUi.hall = on;
}, {immediate: true});
/** The vote mode's PAYMENT zone — published once the mode's DOM stands (post-flush: a teleport into a zone not yet rendered drops its content). */
watch(() => voteUp.value, (on: boolean): void => {
  consoleParliamentUi.voteStanding = on;
}, {immediate: true, flush: 'post'});
/** The SITTING's stage zone — published on the same terms (the picker / the take teleport into it only once it is in the DOM). */
watch(() => sittingUp.value, (on: boolean): void => {
  consoleParliamentUi.stageStanding = on;
  // The sitting STANDS: one on its way up no longer covers the board or holds the door — the stage does now (the soft
  // gates). The same edge as the stage's own, so no frame lies between the two holders.
  if (on && !props.warm) {
    sittingRiseStood();
  }
  // The stage STANDS again: the door the world trip held shut is the stage's again (PL-764). Only on the rising
  // edge — a section re-mounting after the trip reads «not up» for a flush first, and an open door there admitted
  // the seat's own placement under the returning sitting.
  if (on) {
    consoleParliamentUi.worldTripHoldsDoor = false;
  }
}, {immediate: true, flush: 'post'});
/**
 * A REWARD ARRIVED while the sitting stands (the ledger seeded its hold in
 * the transport's own commit block): the walk plays its wave on the reward
 * page. The door is the STANDING of the sitting (its stage, or its gate
 * answer in flight — `parliamentSittingUp`), never the section's transient
 * flow stage: the viewer's own answer comes back while the stage is still
 * `submitting`, the other seat's through the poll while it is `sitting`,
 * and both must reach the same walk.
 */
watch(() => rewardsOwed.value, (n: number, was: number): void => {
  if (n > 0 && n > was && parliamentSittingUp()) {
    queueWalk();
  }
});
/** A receipt of the table became owed (the response to the seat's take, a poll): the walk plays it on the reward page. */
watch(() => tableReceiptOwed.value, (on: boolean, was: boolean): void => {
  if (on && !was && parliamentSittingUp()) {
    queueWalk();
  }
});
/**
 * THE SITTING OPENS WITH THE PHASE and closes with it. The position's
 * rising edge unfolds the stage from the parties tier (from the browse
 * layer only — a vote in flight finishes its own phrase first, then the
 * answer-key watcher lands here); the falling edge (the phase is over) is
 * the flow's ending: the shell's ONE guarded conclusion decides whether
 * the workspace leaves. Never a title, never a client memory — the
 * server's phase record is the only witness.
 */
watch(() => sitting.value, (position: SittingPosition | undefined, was: SittingPosition | undefined): void => {
  if (position !== undefined) {
    // THE VOTE THE PLAYER MERELY HAD OPEN IS OVER WITH THE PHASE'S START (the box's whole games in a real browser,
    // 2026-11-24 — game 232, and the bottle on `eden-alliance-enact-remote`): the last pass of the generation found
    // the player on the vote stage of a Parliament they had walked into — the stage stayed, «A Отправить делегата»
    // for a vote the server had closed, the sitting asking under it and standing nowhere; B, B led to a board whose
    // restore card came two seconds late, by a net's cure. A vote that is not in the air folds, and the sitting
    // takes the stage it folds to.
    if (was === undefined && parliamentFlow.stage === 'vote' && !parliamentVoteInFlight()) {
      closeStage();
    }
    void riseInPlace(position);
    if (parliamentFlow.stage === 'sitting') {
      setWorkspaceFramePhase('parliament', sittingWorkspacePhase(sittingStage.value, false));
    }
  } else if (parliamentFlow.stage === 'sitting') {
    endSitting();
  }
}, {immediate: true});
/**
 * …AND WHENEVER THE SECTION COMES BACK TO ITS BROWSE LAYER UNDER A SITTING THAT STANDS (a stage the phase's start did
 * not fold — a party's effects being read, a seat inspected — closed by the player's B later): the browse layer of a
 * Parliament in session is the sitting's, at once — never an overview that offers «Открыть голосование» while the
 * sitting asks. ONE reaction for the one fact «a sitting stands and the stage is browse», whichever edge brought it —
 * the sitting's own stage brought to browse under a position that still stands included (a reset of the record by
 * another hand: the overview came up over the results' close and A walked the frame `verdict → configure` —
 * Monkey 46140902727, the Autopilot's game 628). Every road of the section's own that leaves the sitting for browse
 * either ends with no position (`endSitting`) or raises the sitting itself in the same stretch
 * (`yieldSittingToQuestion`), so the level costs them nothing. A leaving section latches its view and acts on nothing.
 */
watch(() => parliamentFlow.stage, (stage: ParliamentStage, was: ParliamentStage): void => {
  const position = sitting.value;
  if (stage === 'browse' && was !== 'browse' && position !== undefined && !props.leaving) {
    void riseInPlace(position);
  }
});
/** A new server step re-seats the walk: from its first unplayed page (a gate this seat already answered: its wait pose). */
watch(() => sittingStepKey.value, (_now: string, was: string): void => {
  if (was === '' || !parliamentSittingUp()) {
    return;
  }
  if (walking.value) {
    // The walk's own loop re-reads the position after every beat; a step that arrives mid-beat is picked up there.
    walkOwed.value = true;
    return;
  }
  enterServerStep();
});
watch(() => sittingStage.value, (stage: SittingStage): void => {
  if (parliamentFlow.stage === 'sitting') {
    setWorkspaceFramePhase('parliament', sittingWorkspacePhase(stage, false));
  }
  // «ПОДРОБНОСТИ ВЫПЛАТ» belong to the results page alone — leaving it leaves them (never a stale «open»).
  if (stage !== 'results') {
    resetSittingPayoutDetails();
  }
});
watch(() => payoutDetailsDoor.value, (on: boolean): void => {
  if (!on) {
    resetSittingPayoutDetails();
  }
});
/**
 * THE REWARD STAGE TAKES THE FIELD for a hosted step — the overview recedes
 * and the enacted card FLIPs onto the stage's hero slot (its government
 * rect is read BEFORE the teleport moves it); when the step is answered
 * the card FLIPs home and the overview breathes back. The flow record
 * mirrors it synchronously for the tiers (the carry) and the stylesheet
 * (the pose); the motion follows on the next tick, after the layout.
 */
/** Mirrored SYNCHRONOUSLY beside the field (pre-flush): the government reads it to keep the card home, in the same render. */
watch(() => sittingFullStep.value, (on: boolean): void => {
  parliamentFlow.sittingFullStep = on;
}, {immediate: true});
watch(() => sittingField.value, (on: boolean): void => {
  parliamentFlow.sittingField = on;
  const root = rootEl.value ?? undefined;
  const cardFrom = enactCarryRect(root);
  publishMidOffsets();
  void nextTick(() => {
    if (root === undefined) {
      return;
    }
    fitParliamentCards();
    if (on) {
      // A wave that leaves the ledger waits for the card to LAND on its hero slot (the cause before the effect).
      fieldSettling.value = true;
      playParliamentEnactEnter({root, cardFrom, onDone: () => {
        fieldSettling.value = false;
        if (parliamentFlow.stage === 'sitting') {
          queueWalk();
        }
      }});
    } else {
      fieldSettling.value = false;
      playParliamentEnactFold({root, cardFrom});
    }
  });
});
/**
 * THE STEP'S DOOR (Colonial Affairs, block C): a hosted step may teleport into the zone — published
 * POST-FLUSH (the zone node is in the DOM) as `fieldStanding` for the shell's teleports (the picker, the
 * take) and as the Parliament FRAME's slot for a step that is a workspace FRAME (the hand in its
 * discard mode). For every step but the ledger's the door flips WITH the pose; with a ledger body the
 * field stands from the page's start and the door opens only once the wave has landed.
 */
watch(() => sittingStepOpen.value, (on: boolean, was: boolean): void => {
  publishStepDoor(on);
  stepOpenMirror.value = on;
  // The step left and the LEDGER returns under it: its updated rows are read for a beat before the walk goes on.
  if (!on && was && sittingStage.value === 'reward' && sittingLedger.value !== undefined) {
    ledgerReadOwed.value = true;
    queueWalk();
  }
}, {flush: 'post'});
/**
 * …AND THE DOOR IS PUBLISHED PER STAND OF THE FRAME (#498): folded for the board and taken back inside its own leave, this
 * section is the same instance — nothing above changes, nothing mounts — and the frame that returned has no zone.
 */
watch(() => workspaceFrameStand('parliament'), (stand: number): void => {
  if (stand !== 0) {
    publishStepDoor(sittingStepOpen.value);
  }
}, {flush: 'post'});
/**
 * THE HOSTED FRAME LEFT (Colony Contest): the shell popped the colonies once the build chain finished. The
 * position moved on long ago (the response after the build), so nothing else re-queues the walk — the
 * stage's door closes with the frame (`sittingStepOpen` falls), the hero card folds home, and the walk
 * goes on from the reward page: «получено», the renewal, the results. The sitting is never concluded here.
 */
/** The reward page's stop lifted (every term the walk waited on has let go): the walk goes on from it. */
watch(() => rewardPageLeavable.value, (on: boolean, was: boolean): void => {
  if (on && !was && parliamentFlow.stage === 'sitting') {
    queueWalk();
  }
});
watch(() => stepFrameNested.value, (on: boolean, was: boolean): void => {
  if (!on && was && parliamentFlow.stage === 'sitting') {
    queueWalk();
  }
});
/** The door of a question the sitting does not host has opened (its page went quiet): the walk hands the stage over. */
watch(() => sittingQuestionDoor.value, (on: boolean, was: boolean): void => {
  if (on && !was && parliamentFlow.stage === 'sitting') {
    queueWalk();
  }
});
watch(() => sceneHandedOver.value, (on: boolean): void => {
  if (!on && parliamentFlow.stage === 'browse') {
    // (the falling edge of a SCENE hand-over — the browse layer republishes its own crumb)
    setWorkspaceFrameSubject('parliament', crumbSubject.value);
    setWorkspaceFrameStage('parliament', crumbStage.value);
    setWorkspaceFramePhase('parliament', 'browse');
    void nextTick(() => fitParliamentCards());
  }
});
watch(() => view.value, (): void => {
  void nextTick(() => fitParliamentCards());
});
/**
 * The server answered: the stage it committed is over — a vote LANDS first, a paid vote PAYS first, a gate answer stays on its stage.
 * POST-flush on purpose: the answer is read by the vote-mode CHILD off its `playerView` PROP, and a parent's pre-flush
 * watcher runs one patch BEFORE that prop is updated — the child then read the OLD prompt, saw no bill, closed the vote
 * and reported the flow complete, and the shell concluded the workspace out from under the payment (the stranded
 * «Выберите, как оплатить …» over the board). The Э0 split moved `paymentStands` from this component into the child;
 * this is the seam it crossed.
 */
watch(() => answerKey.value, (key: string): void => {
  onAnswerKey(key);
}, {flush: 'post'});
/** The funnel is free: an answer parked behind it goes out now (post — after the applied view's own flush). */
watch(() => transportBusy.value, (busy: boolean): void => {
  const parked = parkedSubmit.value;
  if (!busy && parked !== undefined && parliamentFlow.stage === 'submitting') {
    emitSubmit(parked);
  }
}, {flush: 'post'});
/**
 * THE CHAIRMAN-QUEST GATE takes the stage the moment it stands. The
 * player has ALREADY pressed A — on the mandatory announce plate, which is
 * what mounted this section — so the flow opens, starts its reading beat
 * and sends the answer under it: the reading is the minimum beat a fast
 * server never cuts, and everything past it waits for the response.
 *
 * A LEVEL (`questDoorStandsOf` — FREEZE ZERO, issue #212), never the gate's own edge: the gate changes once, with the
 * answer that raises it, and that edge routinely comes while this section is hosted for another reason (a card's
 * walk, the rally of the play that completed the quest) — refused there by design, and then owed for good. The
 * reaction is asked whenever the conjunction comes true, whichever term moved last: the stage back on the overview,
 * the walk in front of it ended, the section no longer hosted, the leave cancelled — or the set-up itself.
 */
const questDoorOpen = computed((): boolean => {
  return questDoorStandsOf(port);
});
// (Asked by the ONE reaction of the overview's two doors, below — beside the seat pick's.)
/**
 * «КАРЬЕРА» (TR04): the section was pushed INTO the hand's zone with a walk
 * owed to it — the pose opens on the record, at SETUP (so the first name
 * this surface publishes is the walk's stage, never «Обзор» for a render),
 * and its beats start on the mounted DOM.
 */
watch(() => walkOwedSeq.value, (seq: number): void => {
  if (seq > 0 && parliamentFlow.stage === 'browse' && !agendaWalkFlow.live) {
    openWalkFlow();
  }
}, {immediate: true});
/**
 * A CARD STEP'S TAKE (TR37): the walk's hold stands DOWN while the card is
 * the player's to take (the cover scene and the viewer own that moment —
 * a ceiling over a player's reading would fire as a «leaked hold») and
 * stands UP again, with the walk's own budget, once the card has landed.
 */
watch(() => walkAwaitingCard.value, (waiting: boolean): void => {
  const owed = agendaWalkFlow.owed;
  if (!agendaWalkFlow.live || owed === undefined || agendaWalkFlow.beat !== 'walk') {
    return;
  }
  if (waiting) {
    walkHold?.release();
    walkHold = undefined;
  } else if (walkHold === undefined) {
    raiseWalkHold(agendaWalkHoldMs(owed));
  }
});
/**
 * «ДЕЛЕГАТЫ» (TR31): the section was pushed INTO the hand's zone with a rally owed to it — the pose opens
 * on the record at SETUP (declared before `frameCrumb`, so the first name this surface publishes is the
 * rally's stage, never «Обзор» for a render), and its beats start on the mounted DOM.
 */
watch(() => rallyOwedSeq.value, (seq: number): void => {
  if (seq > 0 && parliamentFlow.stage === 'browse' && !neutralRallyFlow.live) {
    openRallyFlow();
  }
}, {immediate: true});
/**
 * «ОТВЕТ СТОЛА» (TR78): the table's QUESTION stands with its host ready → the answer stage asks it (the shell
 * teleports the pick / the layout in once the stage has entered); the prompt falls (the receive scene played with
 * the commit held, so it falls only once the units are on their cards) → the stage folds, and the quest's flow —
 * which held for it — goes on.
 */
watch(() => hostedAnswerAskKey.value, (key: string, was: string | undefined): void => {
  if (key !== '') {
    const ask = hostedAnswerAsk();
    if (ask !== undefined) {
      askTableAnswer(ask);
    }
    return;
  }
  if (was !== undefined && was !== '') {
    endTableAnswerAsk();
    if (was.startsWith('quest|') && chairmanQuestAwaitsReaction()) {
      noteChairmanQuestReactionAnswered();
    }
  }
}, {immediate: true});
/**
 * THE CHAIRMANSHIP FLOW HOLDS FOR THE DELEGATE PICK (the corner case: every
 * delegate of this seat stands on a resolution). The DIRECTOR decides that
 * — not the prompt's arrival — so the picker opens on its own beat, and the
 * crumb keeps «ПРЕДСЕДАТЕЛЬСТВО» with only the tail advancing.
 */
watch(() => questSeatStep.value, (open: boolean): void => {
  if (!open || parliamentStageKind() !== 'quest') {
    return;
  }
  const seat = bridge.value.seat;
  const parties = seat === undefined ? [] : (seat as {parties: Array<PartyName>}).parties;
  const idx = view.value.slots.findIndex((slot) => parties.includes(slot.party));
  parliamentFlow.slotIndex = idx >= 0 ? idx : 0;
  parliamentFlow.zone = 'voting';
  openStage('seat');
});
/**
 * A stand-alone chairman-seat pick is MANDATORY: it takes the stage as soon as its door stands — a LEVEL like the
 * gate's beside it (`seatDoorStandsOf`): a pick that arrived while another stage stood is asked when the overview
 * comes back, with no edge of its own to wait for.
 */
const seatDoorOpen = computed((): boolean => {
  return seatDoorStandsOf(port);
});
/**
 * THE OVERVIEW's TWO DOORS ARE ONE REACTION (CLAUDE.md — «one mutation — one reaction»): both levels hang on the same
 * stage coming back to rest, and which of two watchers a single write wakes first is no contract of Vue's reactivity.
 * The order is written here, and it is `reconcileStandingPrompts`' own: the gate, then the seat pick. (One question of
 * the server never carries both; each body asks its level again before it opens anything — the second is then a no-op.)
 */
watch(() => [questDoorOpen.value, seatDoorOpen.value] as const, ([gateOpen, seatOpen]): void => {
  if (gateOpen) {
    whenQuestGateChanges(questGate.value);
  }
  if (seatOpen) {
    whenBridgeSeatChanges(bridge.value.seat);
  }
}, {immediate: true});
/**
 * A DELEGATE GRANT is MANDATORY too (Turmoil Redux — the Venus tile): the
 * vote mode opens on it as soon as it stands. At SETUP (the section
 * mounting FOR the grant — hosted inside the colonies, or re-entered after
 * a reload) the mode is ARMED before the first render, so the surface is
 * born in its vote pose and the overview never shows (`armGrantVoteFlow` →
 * the mode's own `mounted` plays the fresh entrance). Arriving LATER, over
 * a standing overview, it opens with the ordinary phrase — the cards FLIP
 * out of the table into the row. The mode opens on the card the viewer's
 * own delegates already stand on (the likeliest address), else the first.
 */
watch(() => grantCursorInstance.value, (instance: string | undefined): void => {
  if (instance !== undefined) {
    rememberGrantCursor(pv.value.waitingFor?.promptId, instance);
  }
});
/**
 * …AND NEVER OVER A QUESTION THE OVERVIEW WOULD OPEN. The step is reading, and the overview it stands in gives its stage to a sitting — to the chairman's gate,
 * a seat, a grant — the moment one is asked. Under the step nothing rose and nothing said so: the frame is the question's own home, so no plate announces it,
 * and the player read their effects beside a law that waited for them (the gate's else20, 2027-01-02: `question:held-by-nobody`). It folds, and the overview's
 * own doors take the stage from there.
 * (Never under an action opened from one of its own tiles: that one is still concluding, and its answer's question is asked once it has gone.)
 */
watch(() => parliamentFlow.stage === 'effects' && !props.leaving && !workspaceFrameHasNested('parliament') &&
  (sitting.value !== undefined || standingDoorOwed() && overviewServesQuestion()), (owed: boolean): void => {
  if (owed) {
    closeEffectsStep();
  }
});
/** «ВАШИ ЭФФЕКТЫ» stands over what the seat holds NOW: emptied under the player, its cursor moves to what is left, or the step folds. */
watch(() => (parliamentFlow.stage === 'effects' ? `${effectsHostGroups.value.length}|${effectsHostEntries.value.length}` : ''), (held: string): void => {
  if (held !== '' && !settleParliamentEffectsHost(effectsHostGroups.value.length, effectsHostEntries.value.length)) {
    closeEffectsStep();
  }
});
watch(() => bridge.value.grant, (grant: ParliamentPromptBridge['grant']): void => {
  whenBridgeGrantChanges(grant);
}, {immediate: true});
/**
 * THE WARM MOUNT UNVEILED (P72 · CZ): the play's live grant was asked while this surface was still warming under the
 * landing (invisible, inert) — the step rises NOW, born in its vote pose like a section mounted for the grant, the
 * mode playing its fresh entrance (never the overview's cards flipping into the row: the overview was never seen).
 */
watch(() => props.warm, (now: boolean, was: boolean): void => {
  // …and the UNVEIL is where a warm mount takes its frame (frame identity): the pose it armed while it stood for
  // nobody is the taking frame's own — kept, and stamped.
  if (was && !now) {
    presentFrameRecords('parliament', 'unveil');
  }
  const grant = bridge.value.grant;
  if (was && !now && grant !== undefined && grant.staged !== true && parliamentFlow.stage === 'browse') {
    openGrant(grant, true);
  }
});
/**
 * A SUPPORT-AREA PICK (TR12 Party Sanctions) — staged (the card's door, hosted in the hand) or live (re-asked,
 * a reload): the mode opens on it. At SETUP the flow is ARMED before the first render, so the surface is born
 * in its pose and the overview never shows; arriving over a standing overview it opens there. The cursor
 * starts on the ring's first area on offer — a cursor, never a selection.
 */
watch(() => bridge.value.supportPick, (pick: ParliamentPromptBridge['supportPick']): void => {
  whenBridgeSupportPickChanges(pick);
}, {immediate: true});
/**
 * A BANNER PICK (Septem Tribus:redux — the first action's cube): the mode opens on it, ARMED before the first
 * render like the support pick; the cursor starts on the ring's first banner on offer — a cursor, never a selection.
 * Mandatory and LIVE: the frame stands past its commit (B «Свернуть»).
 */
watch(() => bridge.value.bannerPick, (pick: ParliamentPromptBridge['bannerPick']): void => {
  whenBridgeBannerPickChanges(pick);
}, {immediate: true});
/**
 * A DELEGATE PICK (TR72 Banned Delegate:redux) — staged (the card's door, hosted in the hand) or live (re-asked, a
 * reload): the mode opens on it, ARMED before the first render like the support pick. The cursor starts on the
 * ring's first figure — a cursor, never a selection.
 */
watch(() => bridge.value.delegatePick, (pick: ParliamentPromptBridge['delegatePick']): void => {
  whenBridgeDelegatePickChanges(pick);
}, {immediate: true});
/**
 * THE CRUMB, handed UP. Declared LAST on purpose: every `immediate` watcher
 * above that opens a stage at SETUP (the sitting, a seat pick, a delegate
 * grant's vote) has already done so, and the first name this surface
 * publishes is the stage it is BORN on. Published earlier, a step mounting
 * for a grant named itself «Обзор» for one render before «Голосование» —
 * the host's crumb animated its tail twice, through a stage nobody entered.
 */
watch(() => frameCrumb.value, (crumb: {subject: string, stage: string}): void => {
  // A PICTURE OF ANOTHER FRAME PUBLISHES NOTHING (frame identity): the two writes below resolve by KIND, and the frame
  // of this kind in the stack is then the one pushed inside this section's leave — it carries the names its door gave
  // it, for the fresh section about to mount.
  if (!frameRecordsAreCurrent('parliament')) {
    return;
  }
  // A scene step of the START carries the corporation as its subject (pushed by the shell) — never overwritten.
  if (!sceneStepOfStart.value) {
    setWorkspaceFrameSubject('parliament', crumb.subject);
  }
  setWorkspaceFrameStage('parliament', crumb.stage);
}, {immediate: true, deep: true});

onMounted(() => {
  sectionStood = true;
  setParliamentRootEl(rootEl.value ?? undefined);
  // «САНКЦИИ» (TR12): the apply block seeds a discard's holds only while this section's support-area mode
  // stands to fly them.
  registerSupportDiscardHost(() => parliamentSupportUp());
  // «ИЗГНАНИЕ» (TR72): the apply block owes a removal's flight only while the delegate mode stands to fly it.
  registerDelegateRemovalHost(() => parliamentDelegateUp());
  // A finished flow held for a question THIS screen serves hands the screen to it in place (ledger HC).
  stopQuestionDoor = registerFrameQuestionDoor('parliament', () => serveStandingQuestion(), () => standingQuestionReads(port));
  // A sitting already holding the field at mount (a reload, a restore) has
  // no entrance to play — the overview is parked at once.
  parliamentFlow.sittingField = sittingField.value;
  // A step's door already open at mount is published from the mounted DOM
  // (the watcher above cannot fire for a value that never changed).
  publishStepDoor(sittingStepOpen.value);
  stepOpenMirror.value = sittingStepOpen.value;
  publishMidOffsets();
  if (sittingField.value) {
    parkParliamentForEnact(rootEl.value ?? undefined);
  }
  fitParliamentCards();
  const field = fieldEl.value ?? undefined;
  if (field !== undefined) {
    stopFitObs = useResizeObserver(field, () => {
      publishMidOffsets();
      fitParliamentCards();
    }).stop;
  }
  // A SITTING STANDING AT MOUNT (the usual door — the plate's A mounts the
  // section with the stage already in its first render): the stage's
  // `<transition>` never plays an enter for an element present at the
  // initial render, so the walk starts here, on the mounted DOM.
  if (parliamentFlow.stage === 'sitting' && !stageEntering.value) {
    queueWalk();
  }
  // …AND THE STAGE's PANE IS IN, for the same reason: the section's own answer stage (the quest's step, a card's walk)
  // or its draw, standing at the first render, played no entrance — and its entrance is the signal that publishes the
  // zone the question / the reveal is teleported into. Unsaid, the zone never stood and the screen was deaf (the
  // sitting's twin of this — the answer LAYER taken back from «Свернуть» — the sixth count's game 1676).
  if (!stageEntering.value) {
    if (answerStageUp.value) {
      noteTableAnswerPaneIn();
    }
    if (drawStageUp.value) {
      noteParliamentDrawPaneIn();
    }
  }
});
onBeforeUnmount(() => {
  offSubmitSettled();
  stopFitObs?.();
  stopQuestionDoor?.();
  parkedSubmit.value = undefined;
  // A SECTION SET UP AFTER THIS ONE HOLDS THE FLOW (its leave overlapped the successor's mount): everything below is
  // the Parliament's SHARED state — the sitting's director, the walk / rally / quest, the holds, the bar, the stage's
  // standing, the frame's names — and all of it is the successor's now. This instance lets go of what is its own (its
  // beats and its holds, its draw-host id) and nothing else: a teardown that reset them brought the sitting the
  // successor had just opened back to a fresh overview (the frame's `verdict → configure`, Monkey 46140902727).
  if (!parliamentFlowHeldBy(flowToken)) {
    walkReadBeat?.kill();
    walkReadBeat = undefined;
    walkHold?.release();
    walkHold = undefined;
    rallyHandle?.skip();
    rallyHandle = undefined;
    rallyHold?.release();
    rallyHold = undefined;
    setParliamentDrawHost(drawHostId, false);
    return;
  }
  resetSittingDirector();
  // «ПРЕДСЕДАТЕЛЬСТВО» ends with its section: a beat has nowhere to play and
  // a hold nobody would consume would freeze the track for the rest of the
  // game (its counters tick with this block instead — honestly late).
  if (chairmanQuestFlow.live) {
    killChairmanQuestBeats();
    releaseChairmanQuestHolds('unmount');
    resetChairmanQuestFlow();
  }
  // THE FRAME IN THE STACK IS ANOTHER ONE (frame identity — a frame of another epoch was pushed inside this
  // instance's leave, or in place of its own): a fresh section mounts for it the moment this one is gone, and what
  // was seeded FOR that frame — a walk / a rally nobody has opened yet, the names its door pushed it with — is that
  // section's, not this teardown's.
  const successor = !frameRecordsAreCurrent('parliament') && workspaceFrameMounted('parliament');
  // «КАРЬЕРА» ends with its section too: the beats are cut, the poses go to their end, every hold the walk
  // seeded is released (the rail ticks with this block — honestly late, never lost).
  if ((agendaWalkFlow.owed !== undefined || agendaWalkFlow.live) && !owedToTheNextFrame(agendaWalkFlow, successor)) {
    walkReadBeat?.kill();
    walkReadBeat = undefined;
    walkHold?.release();
    walkHold = undefined;
    agenda.value?.stopAgendaGlide();
    releaseAgendaWalkHolds('unmount');
  }
  // «ДЕЛЕГАТЫ» ends with its section too (TR31): the beats are cut, every hold the rally seeded is released (the
  // cubes show, the plaques and the pool read the server, the rail ticks with this block — honestly late, never lost).
  if ((neutralRallyFlow.owed !== undefined || neutralRallyFlow.live) && !owedToTheNextFrame(neutralRallyFlow, successor)) {
    rallyHandle?.skip();
    rallyHandle = undefined;
    rallyHold?.release();
    rallyHold = undefined;
    releaseNeutralRallyHolds('unmount');
  }
  // The phase is over (the section unmounts after its latched leave — v3 В1): the sitting's display
  // holds end here, never in the apply block that carried the phase away (the surface still needed
  // them for its leave). A park / a yield keeps them: the walk resumes over them.
  if (!parliamentSittingLive(props.playerView)) {
    resetParliamentHolds();
  }
  // A reward whose wave has not left with the sitting leaving (a park, the
  // board taking the screen, the phase's end) is announced by its counter
  // now — never held for a stage that is gone. The DISPLAY holds stay: the
  // walk resumes over them when the section comes back.
  releaseParliamentRewards('unmount');
  // A rival's cube still queued or in the air settles where the model says: the table is leaving.
  settleRivalVotes();
  killParliamentFlights();
  killParliamentVoteMotion(rootEl.value ?? undefined);
  killParliamentEnactMotion(rootEl.value ?? undefined);
  freezeParliamentFit(false);
  consoleParliamentUi.commands = [];
  consoleParliamentUi.hall = false;
  consoleParliamentUi.voteStanding = false;
  consoleParliamentUi.stageStanding = false;
  consoleParliamentUi.fieldStanding = false;
  consoleParliamentUi.answerZone = false;
  // «ПРИЁМКА»: no stage stands any more — a batch still owed takes the ordinary reveal (the ownership falls with it).
  setParliamentDrawHost(drawHostId, false);
  noteParliamentDrawPaneOut();
  // «ОТВЕТ СТОЛА» (TR78): a receipt no stage will play ticks now, honestly late; a question's stage is gone with the section.
  releaseTableAnswers();
  endTableAnswerAsk();
  // …and a rating owed to the enactment's tail (TR63), under the same law as the rewards above: never held for a
  // stage that is gone (a delivery in flight finishes its own touchdowns).
  // …folded by the PLAYER (the frame is parked) it is their cut; the section taken away under it is the product's own.
  releaseOrphanRulingRatings(workspaceFrameParked('parliament') ? {cut: 'collapse'} :
    {reason: 'host-gone', what: 'the Parliament left the screen before the enactment\'s tail told it'});
  // The zone's host retracts its frame slot unconditionally (the embed contract): a nested frame
  // pointed at a destroyed node would mount outside the document.
  // …ITS OWN frame's — the three writes resolve by KIND, and a frame of another epoch standing in the stack carries
  // the names its door pushed it with (a hosted step's stage, the start's corporation as the subject) for the section
  // that is about to mount: this instance never published into that frame and has nothing of it to retract.
  if (!successor) {
    setWorkspaceFrameSlot('parliament', '');
    setWorkspaceFrameSubject('parliament', '');
    setWorkspaceFrameStage('parliament', '');
  }
});
onUnmounted(() => {
  // …AND WHEN A SUCCESSOR HOLDS THE FLOW (above), what stands is ITS: its set-up already rested whatever another frame
  // had left (`presentFrameRecords`), the root element and the hosts registered are its own. The picture this instance
  // was is gone all the same.
  if (!parliamentFlowHeldBy(flowToken)) {
    liftFramePicture('parliament');
    return;
  }
  // THE INSTANCE IS GONE — FIRST, before anything below can go wrong: nobody presents the Parliament's records any
  // more, and whatever its frame left standing is at rest by each module's own reset (`frameOwnedRecords.ts`). The
  // shell's presence reads this very fact: a frame of another epoch that waited for this picture to leave gets its
  // fresh section in the next flush.
  releaseFrameRecords('parliament', 'unmount');
  registerSupportDiscardHost(undefined);
  registerDelegateRemovalHost(undefined);
  setParliamentRootEl(undefined);
  resetParliamentFlow();
});
// What the shell's controllers reach through the surface registry (`'parliamentSection'`): the pad router hands it every
// intent (`handleIntent`), the start opens a walk owed to its scene step (`openWalkFlow`), a refused staged vote gives
// the stage back (`resetSubmitting`), the leave's motion takes the section's root (`rootEl`) — and nothing else.
defineExpose({handleIntent, openWalkFlow, resetSubmitting, rootEl});
</script>
