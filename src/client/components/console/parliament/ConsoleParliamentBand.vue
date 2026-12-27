<template>
  <div class="con-band"
       ref="bandEl"
       :class="{'con-band--committed': line.committed}"
       :data-parl-band="line.key"
       :data-parl-band-kicker="line.kicker"
       :data-parl-band-quiet="line.quiet"
       :data-parl-career-seat="careerPhase === undefined ? undefined : career?.player"
       :data-parl-career-phase="careerPhase"
       data-parl-band-zone>
    <transition name="con-band-fade">
      <div :key="line.key" class="con-band__line" data-parl-band-line>
        <span class="con-band__kicker" data-parl-band-crumb :data-kicker-short="line.kickerShort === undefined ? undefined : $t(line.kickerShort)">{{ $t(line.kicker) }}</span>
        <span v-if="stateKey !== undefined"
              class="con-band__state"
              :class="{'con-band__state--received': stateKey === 'Received' || stateKey === 'Taken'}"
              :data-parl-band-state="stateKey">{{ $t(stateKey) }}</span>
        <span class="con-band__chips">
          <!-- A walk's step chip is keyed on its STEP: the line stands for the whole walk and a landing inserts one
               node, whose own entrance is the step's arrival (PL-119) — the chips already read keep theirs. -->
          <template v-for="(chip, index) in line.chips" :key="chip.kind === 'agenda' ? 'agenda:' + chip.to : index">
            <span v-if="chip.kind === 'label'" class="con-band__chip con-band__chip--label"
                  :class="{'con-band__chip--quiet': chip.tone === 'quiet'}" data-parl-band-chip="label" :data-parl-band-caption="chip.captionOf">
              <span class="con-band__text">{{ $t(chip.key) }}</span>
            </span>
            <span v-else-if="chip.kind === 'text'" class="con-band__chip con-band__chip--mark" :class="{'con-band__chip--quiet': chip.tone === 'dim'}" data-parl-band-chip="text">
              <b v-if="chip.tone === 'strong'" class="con-band__num">{{ chip.text }}</b>
              <span v-else class="con-band__text">{{ chip.text }}</span>
            </span>
            <span v-else-if="chip.kind === 'resolution'" class="con-band__chip con-band__chip--res" data-parl-band-chip="resolution">
              <img class="con-band__emblem" :src="emblemUrl(chip.party)" alt="" />
              <b class="con-band__text con-band__text--strong">{{ $t(resolutionTitle(chip.resolution)) }}</b>
            </span>
            <span v-else-if="chip.kind === 'party'" class="con-band__chip" data-parl-band-chip="party">
              <img class="con-band__emblem" :src="emblemUrl(chip.party)" alt="" />
              <b class="con-band__text">{{ $t(partyNameKey(chip.party)) }}</b>
            </span>
            <!-- THE SUPPORT WAVE (Парламент v8 Р2): the seals' roll-call mark leads the rule, the gain is the cube itself. -->
            <span v-else-if="chip.kind === 'supportWave'" class="con-band__chip" data-parl-band-chip="supportWave" :data-parl-band-wave="chip.wave">
              <span class="con-band__ring" :class="'con-band__ring--' + chip.wave" aria-hidden="true"></span>
              <b class="con-band__text">{{ $t(chip.key) }}</b>
            </span>
            <span v-else-if="chip.kind === 'neutralGain'" class="con-band__chip con-band__chip--gain" data-parl-band-chip="neutralGain">
              <span class="con-band__arrow" aria-hidden="true">→</span>
              <PlayerDelegate color="neutral" steel :size="figurePx(18)" :glow="false" />
              <b class="con-band__num">+{{ chip.amount }}</b>
            </span>
            <span v-else-if="chip.kind === 'player'" class="con-band__chip" data-parl-band-chip="player">
              <PlayerDelegate v-if="chip.player !== 'neutral'" :color="chip.player" :size="figurePx(18)" :glow="false" />
              <PlayerDelegate v-else color="neutral" steel :size="figurePx(18)" :glow="false" />
              <b class="con-band__text con-band__text--strong">{{ nameOf(chip.player) }}</b>
            </span>
            <span v-else-if="chip.kind === 'count'" class="con-band__chip" data-parl-band-chip="count" :data-parl-count-id="chip.id">
              <span class="con-band__text con-band__text--dim">{{ $t(chip.key) }}</span>
              <!-- A NAMED count ticks IN PLACE (the rally's recount — one mark per task): its own key, never the line's. -->
              <b v-if="chip.id !== undefined" :key="'n' + chip.amount" class="con-band__num con-parl__tick" :data-parl-count="chip.amount">{{ chip.amount }}</b>
              <b v-else class="con-band__num">{{ chip.amount }}</b>
              <ConsoleInfluenceMod v-if="chip.modifier !== undefined" :reading="chip.modifier" />
            </span>
            <span v-else-if="chip.kind === 'agenda'" class="con-band__chip con-band__chip--agenda" data-parl-band-chip="agenda"
                  :data-parl-band-step="chip.to" :data-parl-band-level="chip.level">
              <!-- (A long walk stands here step by step under the kicker «КАРЬЕРА»: at the fifth «ШАГ КАРЬЕРЫ» the line lost its head and its last figure.) -->
              <span class="con-band__text con-band__text--dim" :data-text-short="$t('Step')">{{ $t('Agenda step') }}</span>
              <b class="con-band__num">{{ chip.to }}</b>
              <!-- A rating the law REFUSED (RX42 — the step's `vetoed`): the marker moved, the «+1» reads struck. -->
              <span v-if="chip.bonus !== undefined" class="con-band__bonus" :class="{'con-band__bonus--vetoed': chip.vetoed === true}"
                    :data-parl-band-bonus="chip.bonus" :data-parl-band-vetoed="chip.vetoed === true ? 'tr' : undefined">
                <b>+1</b><i class="con-band__unit" :class="bonusClass(chip.bonus)" aria-hidden="true"></i>
              </span>
              <!-- An INFLUENCE step: the glyph with the level in one disc (law 14 — a bare numeral reads as an ordinal). -->
              <template v-else-if="chip.level !== undefined">
                <!-- T05: a seat with influence beyond the Career reads the step as «уровень N · влияние M +k» — the level
                     is the cell's reward, the influence what the seat votes with there (the server's bonus on top). -->
                <span v-if="chip.influence !== undefined" class="con-band__text con-band__text--dim">{{ $t('level') }}</span>
                <span class="con-band__bonus con-band__bonus--inf">
                  <i class="con-band__unit con-band__unit--inf" aria-hidden="true"></i><b>{{ chip.level }}</b>
                </span>
                <span v-if="chip.influence !== undefined" class="con-band__inf-final" data-parl-band-influence :data-parl-band-influence-total="chip.influence.total">
                  <span class="con-band__text con-band__text--dim">{{ $t('Influence') }}</span>
                  <span class="con-band__bonus con-band__bonus--inf"><i class="con-band__unit con-band__unit--inf" aria-hidden="true"></i><b>{{ chip.influence.total }}</b></span>
                  <ConsoleInfluenceMod :reading="chip.influence" />
                </span>
              </template>
            </span>
            <ConsoleInfluenceYield v-else-if="chip.kind === 'yield'"
                                   class="con-band__yield"
                                   :yields="chip.yields"
                                   :levy="chip.levy"
                                   size="compact"
                                   :formula="false"
                                   :captions="false"
                                   data-parl-sit-yield
                                   data-parl-band-chip="yield" />
            <ConsolePartyReaction v-else-if="chip.kind === 'reaction' && reactionOf(chip.party) !== undefined"
                                  class="con-band__reaction"
                                  :reading="reactionOf(chip.party)!"
                                  size="compact"
                                  :withCaption="false"
                                  data-parl-band-chip="reaction" />
            <ConsoleWinnerReward v-else-if="chip.kind === 'tile' && winnerReading !== undefined"
                                 class="con-band__winner"
                                 :reading="winnerReading"
                                 :viewerColor="viewerColor"
                                 :nameOf="nameOfColor"
                                 size="compact"
                                 variant="inline"
                                 :reasonElsewhere="true"
                                 data-parl-band-chip="tile" />
            <!-- A TILE A LAW GRANTS THE SEATS (Skyscrapers' tier, Mars First Budget's city): the viewer's own — theirs
                 by the vote, the line or simply being seated, its destinations, the stack it became. ONE line: the
                 party's answer is left to the panels. A skipped seat reads its skip chip instead. -->
            <ConsoleTileGrant v-else-if="chip.kind === 'grant' && grantReading !== undefined"
                              class="con-band__grant"
                              :reading="grantReading"
                              size="compact"
                              variant="inline"
                              :reasonElsewhere="true"
                              :withAnswer="false"
                              :withCaption="grantCaptioned"
                              data-parl-band-chip="grant" />
            <!-- THE PLANET'S OWN MOVE: no seat, no chip in anybody's hands — the
                 parameter, the step it made, and «РТ никому». A lowering is
                 stated in the LOSS tone; nothing here celebrates. -->
            <span v-else-if="chip.kind === 'world'" class="con-band__chip con-band__chip--world"
                  :class="{'con-band__chip--world-down': chip.steps < 0, 'con-band__chip--world-blocked': chip.skipped !== undefined}"
                  data-parl-band-chip="world" :data-parl-band-world="chip.parameter"
                  v-bind="chip.skipped === undefined ? promiseAttrs(poolPromise(chip.parameter, chip.before, chip.after)) : {}">
              <i class="con-band__unit" :class="worldUnitClass(chip.parameter)" aria-hidden="true"></i>
              <span v-if="chip.skipped !== undefined" class="con-band__text con-band__text--quiet">{{ $t(chip.skipped) }}</span>
              <template v-else>
                <b class="con-band__num">{{ chip.before }}{{ worldSuffix(chip.parameter) }}</b>
                <span class="con-band__text con-band__text--dim">→</span>
                <b class="con-band__num">{{ chip.after }}{{ worldSuffix(chip.parameter) }}</b>
                <span v-if="chip.unrewarded" class="con-band__text con-band__text--quiet">{{ $t('nobody gets the TR') }}</span>
              </template>
            </span>
            <!-- THE COLONY TABLE'S OWN MOVE (Unity Budget): no seat, no chip in anybody's hands — the declared
                 steps, then every tile with its marker before → after; a track at its end is NAMED on its own
                 member («на максимуме»), never dropped. Nothing here celebrates: it is a budget programme. -->
            <span v-else-if="chip.kind === 'tracks'" class="con-band__chip con-band__chip--tracks"
                  :class="{'con-band__chip--tracks-blocked': chip.skipped !== undefined}"
                  data-parl-band-chip="tracks" :data-parl-band-tracks="chip.steps">
              <span v-if="chip.skipped !== undefined" class="con-band__text con-band__text--quiet">{{ $t(chip.skipped) }}</span>
              <template v-else>
                <span class="con-band__text con-band__text--dim">{{ tracksLabel(chip.steps) }}</span>
                <span v-for="tile in chip.tiles" :key="tile.colony" class="con-band__track" :class="{'con-band__track--max': tile.atMax}"
                      data-parl-band-track :data-parl-band-track-colony="tile.colony" :data-parl-band-track-steps="tile.steps">
                  <span class="con-band__planet" :class="planetClass(tile.colony)" aria-hidden="true"></span>
                  <span v-if="tile.atMax" class="con-band__text con-band__text--quiet" :data-text-short="$t('Max.')">{{ $t('track at its maximum') }}</span>
                  <template v-else>
                    <b class="con-band__num">{{ tile.before }}</b>
                    <span class="con-band__text con-band__text--dim">→</span>
                    <b class="con-band__num">{{ tile.after }}</b>
                  </template>
                </span>
              </template>
            </span>
            <span v-else-if="chip.kind === 'skip'" class="con-band__chip con-band__chip--skip"
                  data-parl-band-chip="skip" data-sit-skip :data-sit-skip-amount="chip.amount">
              <!-- (The winner's part stands on this line already, crossed out and «Пропущено»: said twice, it left the REASON seven letters.) -->
              <span v-if="!skipNamed(chip.title)" class="con-band__text con-band__text--dim">{{ $t('Skipped') }} · {{ $t(chip.title) }}</span>
              <span v-if="chip.amount !== undefined" class="con-band__lost con-iyield__out con-iyield__out--lost">
                <b>✕ +{{ chip.amount }}</b><ConsoleYieldUnit :classes="chip.units ?? [chip.unit ?? '']" />
              </span>
              <span class="con-band__text con-band__text--quiet">{{ $t(chip.reason) }}</span>
            </span>
            <!-- A PARTY'S SUPPORT LEAVING (TR12 «САНКЦИИ»): the emblem, the neutral cube, the count — the cubes the press
                 sends back to the common supply. -->
            <span v-else-if="chip.kind === 'supportDelta'" class="con-band__chip con-band__chip--support" data-parl-band-chip="supportDelta"
                  :data-parl-band-support="chip.party" :data-parl-band-support-delta="chip.amount">
              <img class="con-band__emblem" :src="emblemUrl(chip.party)" alt="" />
              <b class="con-band__text">{{ $t(partyNameKey(chip.party)) }}</b>
              <PlayerDelegate color="neutral" steel :size="figurePx(18)" :glow="false" />
              <b class="con-band__num">−{{ chip.amount }}</b>
            </span>
            <span v-else-if="chip.kind === 'asking'" class="con-band__chip con-band__chip--await" :class="{'con-band__chip--lead': chip.lead}"
                  data-parl-band-chip="asking" data-sit-asking>
              <!-- A chip that IS the line's subject (the kicker already says «Ожидание») does not say it twice. -->
              <span v-if="chip.lead !== true" class="con-band__text con-band__text--dim" data-sit-asking-word>{{ $t('Waiting for the other seats') }}</span>
              <span v-for="c in chip.seats" :key="c" class="con-band__seat">
                <PlayerDelegate :color="c" :size="figurePx(18)" :glow="false" /><span class="con-band__text">{{ nameOfColor(c) }}</span>
              </span>
              <!-- WHAT the asked seat answers (by its prompt's input type) and what the wait means for THIS seat (the soft
                   gates: its part ahead — it may still be asked — or done; A on the bar then closes the sitting). -->
              <span v-if="chip.what !== undefined" class="con-band__text con-band__text--dim con-band__text--keep" data-sit-asking-what>· {{ $t(chip.what) }}</span>
              <span v-if="chip.viewer !== undefined" class="con-band__text con-band__text--dim" :data-sit-asking-viewer="chip.viewer">
                · {{ $t(chip.viewer === 'ahead' ? 'You may still be asked' : 'Nothing more is asked of you') }}</span>
            </span>
          </template>
        </span>
      </div>
    </transition>
  </div>
</template>
<script setup vapor lang="ts">
/*
 * ══ ЛЕНТА ЧТЕНИЯ («Заседание v5») — the middle zone's upper strip.
 *       It EXISTS ALWAYS: in the overview, at every beat of the sitting, behind
 *       the vote layer. Its height and its position never change on any profile;
 *       only its CONTENT crossfades, in one shared grid cell (`mode="out-in"`
 *       would empty the cell and blink — the crumb's tail grammar).
 *       It says WHY what is on the table is happening, and never repeats what an
 *       object already says itself. The model is pure (`parliamentBand.ts`);
 *       this file binds it and owns the reward's own reading. ══
 *
 * (This comment opened the template; the template starts with its root now.)
 */

import {poolPromise, promiseAttrs} from '@/client/components/actions/poolPromise';
import {computed, onMounted, PropType, useTemplateRef, watch} from 'vue';
import {useResizeObserver} from '@vueuse/core';
import {Color} from '@/common/Color';
import {PlayerViewModel} from '@/common/models/PlayerModel';
import {ParliamentEnactOutcomeModel, ParliamentModel, ParliamentPhaseSummaryModel} from '@/common/models/ParliamentModel';
import {ReduxParty} from '@/common/parliament/ParliamentTypes';
import {IClientResolution} from '@/common/parliament/IClientResolution';
import {InfluenceYield} from '@/common/parliament/influenceScaling';
import {REWARD_ADDRESS, rewardAddressOf} from '@/common/parliament/rewardAddress';
import PlayerDelegate from '@/client/components/playerToken/PlayerDelegate.vue';
import ConsoleInfluenceYield from '@/client/components/console/parliament/ConsoleInfluenceYield.vue';
import ConsoleYieldUnit from '@/client/components/console/parliament/ConsoleYieldUnit.vue';
import ConsolePartyReaction from '@/client/components/console/parliament/ConsolePartyReaction.vue';
import ConsoleWinnerReward from '@/client/components/console/parliament/ConsoleWinnerReward.vue';
import ConsoleTileGrant from '@/client/components/console/parliament/ConsoleTileGrant.vue';
import {partyEmblemUrl} from '@/client/components/premiumCard/partyEmblems';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import {delegateFigurePx} from '@/client/components/playerToken/delegateFigureSize';
import {getResolution} from '@/client/parliament/ClientParliamentManifest';
import {parliamentPlayerName, ParliamentViewVm, resolutionTitleOf} from '@/client/console/parliament/consoleParliamentModel';
import {partyNameKey} from '@/client/console/parliament/partyNames';
import {
  BandBanner, BandFocus, BandLine, BandQuest, BandRally, BandRewardReading, BandRewardState, bandRewardTakes, BandSitting, BandDelegate, BandStanding, BandSupport, BandWalk, parliamentBandLine,
} from '@/client/console/parliament/parliamentBand';
import {chairmanQuestFlow} from '@/client/console/parliament/consoleChairmanQuest';
import {agendaWalkFlow} from '@/client/console/parliament/agendaWalk';
import {careerGrantState} from '@/client/console/parliament/careerGrantBeat';
import {rulingChangeDrawState} from '@/client/console/parliament/rulingChangeDraw';
import {influenceAtAgenda} from '@/common/parliament/ParliamentTypes';
import {InfluenceReading, influenceReadingAtStep} from '@/client/console/parliament/influenceReading';
import ConsoleInfluenceMod from '@/client/components/console/parliament/ConsoleInfluenceMod.vue';
import {quietRewardPoseOf, SittingPosition, SittingStage} from '@/client/console/parliament/consoleSittingFlow';
import {enactedLevyOf, enactedYieldsOf, resolvingLevyOf, resolvingYieldsOf} from '@/client/console/parliament/influenceYieldModel';
import {LevyReading} from '@/common/parliament/resolutionLevy';
import {parliamentRewardState, rewardLanded} from '@/client/console/parliament/parliamentRewardBeat';
import {parliamentWorldBeatState} from '@/client/console/parliament/parliamentWorldBeat';
import {sittingMotion} from '@/client/console/parliament/sittingDirector';
import {cardResourceKey} from '@/client/console/resourceTransfer/resourceTransferModel';
import {PartyReactionReading, partyReactionsOf, viewerHasSeat} from '@/client/console/parliament/partyReactionModel';
import {WinnerRewardReading, winnerRewardGlyph, winnerRewardReadingOf, winnerRewardTableOf} from '@/client/console/parliament/winnerRewardModel';
import {TileGrantReading, tileGrantReadingOf} from '@/client/console/parliament/tileGrantModel';
import {worldMoveReadingOf, worldParameterUnit} from '@/client/console/parliament/worldMoveModel';
import {COLONY_TRACK_SUMMARY_KEY, ColonyTrackMoveChip, colonyTrackChipsOf, colonyTrackReadingOf} from '@/client/console/parliament/colonyTrackModel';
import {tileRemovalChipOf, tileRemovalReadingOf, tileRemovalTableOf} from '@/client/console/parliament/tileRemovalModel';
import {$t, translateTextWithParams} from '@/client/directives/i18n';
import {resolveLineFit} from '@/client/console/consoleDetailFit';
import {ParameterMoveId} from '@/common/parliament/parameterMove';

defineOptions({name: 'ConsoleParliamentBand'});
const props = defineProps({
  view: {type: Object as PropType<ParliamentViewVm>, required: true},
  model: {type: Object as PropType<ParliamentModel | undefined>, default: undefined},
  playerView: {type: Object as PropType<PlayerViewModel>, required: true},
  viewerColor: {type: String as PropType<Color | undefined>, default: undefined},
  /** Where the sitting stands — absent outside a live political phase this seat takes part in. */
  position: {type: Object as PropType<SittingPosition | undefined>, default: undefined},
  /** The sitting is the zone's subject right now (the section's own flow state). */
  sittingUp: {type: Boolean, default: false},
  stage: {type: String as PropType<SittingStage>, default: 'verdict'},
  /** «САНКЦИИ»'s own context — the support-area mode's cursor and its press (undefined outside the mode). */
  support: {type: Object as PropType<BandSupport | undefined>, default: undefined},
  /** «ИЗГНАНИЕ»'s own context — the delegate mode's cursor and its press (undefined outside the mode, TR72). */
  delegate: {type: Object as PropType<BandDelegate | undefined>, default: undefined},
  /** «ЗНАМЯ»'s own context — the banner mode's stage word and, past the press, the chosen party (undefined outside it). */
  banner: {type: Object as PropType<BandBanner | undefined>, default: undefined},
  /** «ДЕЛЕГАТЫ»'s own context — a card's rally of neutral delegates, live in this section (undefined outside it). */
  rally: {type: Object as PropType<BandRally | undefined>, default: undefined},
  /** «Зал» v7: the object under the browse cursor — the overview's line reads IT (undefined outside the browse layer). */
  focus: {type: Object as PropType<BandFocus | undefined>, default: undefined},
});

const line = computed((): BandLine => {
  return parliamentBandLine({sitting: sitting.value, quest: quest.value, walk: walk.value, rally: props.rally, support: props.support, delegate: props.delegate, banner: props.banner, standing: standing.value});
});
/**
 * «КАРЬЕРА»'s own context — a card's walk, live in this section: the seat and the steps LANDED so far.
 * An influence step carries the level it set (the track's own arithmetic), a paying step its bonus.
 */
const walk = computed((): BandWalk | undefined => {
  const flow = agendaWalkFlow;
  if (!flow.live || flow.owed === undefined) {
    return undefined;
  }
  const player = flow.owed.player;
  const seat = flow.owed.seat;
  return {
    player,
    ...(seat === undefined ? {} : {seat: {from: seat.from, beat: flow.beat === 'seat' ? 'seat' as const : 'walk' as const}}),
    landed: flow.landed.map((step) => step.bonus === undefined ?
      {to: step.to, level: influenceAtAgenda(step.to), ...influenceOn(player, step.to)} :
      {to: step.to, bonus: step.bonus, ...(step.vetoed === true ? {vetoed: true as const} : {})}),
  };
});
/**
 * «ПРЕДСЕДАТЕЛЬСТВО»'s own context — the flow is never live during a
 * sitting (its gate is answered inside the player's own action phase), so
 * the two can never disagree about the zone.
 */
const quest = computed((): BandQuest | undefined => {
  if (!chairmanQuestFlow.live) {
    return undefined;
  }
  const move = chairmanQuestFlow.move;
  return {
    beat: chairmanQuestFlow.beat,
    ...(chairmanQuestFlow.player === undefined ? {} : {player: chairmanQuestFlow.player}),
    ...(chairmanQuestFlow.seatWas === undefined ? {} : {seatWas: chairmanQuestFlow.seatWas}),
    ...(move === undefined ? {} : {move: {from: move.from, to: move.to, ...(chairmanQuestFlow.bonus === undefined ? {} : {bonus: chairmanQuestFlow.bonus}),
      ...(chairmanQuestFlow.vetoed ? {vetoed: true as const} : {})}}),
  };
});
/** The sitting's own context, or `undefined` for the overview's line. */
const sitting = computed((): BandSitting | undefined => {
  const position = props.position;
  if (!props.sittingUp || position === undefined) {
    return undefined;
  }
  return {
    stage: props.stage,
    rewardStep: position.rewardStep,
    beat: sittingMotion.beat,
    supportWave: sittingMotion.supportWave,
    ...(sittingMotion.renewal === undefined ? {} : {renewal: sittingMotion.renewal}),
    ...(career.value === undefined ? {} : {career: career.value}),
    ...(rulingChangeDrawState.presenting === undefined ? {} : {rulingDraw: rulingChangeDrawState.presenting}),
    ...(careerWait.value === undefined ? {} : {careerWait: careerWait.value}),
    generation: position.generation,
    summary: summary.value,
    reward: reward.value,
  };
});
const summary = computed((): ParliamentPhaseSummaryModel | undefined => {
  return props.model?.phase?.summary;
});
/**
 * «ИСТРЕБИТЕЛЬ» (TR78): the chain waits on a table's answer to the winner's step of the Career — WHO answers (the
 * server's `pending`, published for every seat) and whether it is this seat.
 */
const careerWait = computed((): BandSitting['careerWait'] => {
  const position = props.position;
  if (position?.career !== true) {
    return undefined;
  }
  const pending = props.model?.phase?.pending;
  if (pending === undefined) {
    return undefined;
  }
  return {player: pending.player, ...(pending.input === undefined ? {} : {input: pending.input}), self: pending.player === props.viewerColor};
});
/** КАРЬЕРА's own context — the law's walk playing now (Reds Budget): the seat, the step it reaches and its gift. */
const career = computed((): BandSitting['career'] => {
  const walk = careerGrantState.current;
  if (walk === undefined) {
    return undefined;
  }
  const last = walk.steps[walk.steps.length - 1];
  return {
    player: walk.player,
    to: walk.to,
    ...(last?.bonus === undefined ? {level: influenceAtAgenda(walk.to), ...influenceOn(walk.player, walk.to)} : {bonus: last.bonus}),
    ...(last?.vetoed === true ? {vetoed: true as const} : {}),
  };
});
/**
 * THE VIEWER'S OWN STEP OF THE CAREER (Reds Budget), once recorded AND no longer owed to the track (the sitting's
 * КАРЬЕРА beat has walked it): the step reached and what it paid. A skip reads as its own skip chip.
 */
const careerRecorded = computed((): BandRewardReading['career'] => {
  const record = mine.value.find((o) => o.kind === 'agenda' && o.walk !== undefined && o.walk.steps.length > 0);
  const walk = record?.walk;
  if (record === undefined || walk === undefined || careerGrantState.owed.some((owed) => owed.player === props.viewerColor) ||
      careerGrantState.current?.player === props.viewerColor) {
    return undefined;
  }
  const last = walk.steps[walk.steps.length - 1];
  return {
    to: walk.to,
    ...(last.bonus === undefined ? {level: influenceAtAgenda(walk.to), ...(props.viewerColor === undefined ? {} : influenceOn(props.viewerColor, walk.to))} : {bonus: last.bonus}),
    ...(last.vetoed === true ? {vetoed: true as const} : {}),
  };
});
/** The law's walk now playing — its phase (`impulse` · `walk` · `landed`), the e2e probe's witness of «the marker leaves only after the impulse». */
const careerPhase = computed((): string | undefined => {
  return careerGrantState.current?.phase;
});
/** The table AS IT STANDS: the resolution that would be enacted now and who would win it. */
const standing = computed((): BandStanding => {
  const focus = props.focus === undefined ? {} : {focus: props.focus};
  const slot = props.view.slots.find((s) => s.isWinning);
  if (slot === undefined) {
    return {votes: 0, ...focus};
  }
  return {
    resolution: {resolution: slot.resolutionId, party: slot.party},
    ...(slot.leader === undefined ? {} : {player: slot.leader}),
    votes: slot.totalVotes,
    ...focus,
  };
});
// ── the reward's reading (moved here from the sitting surface: the band is where it is read) ──
const resolution = computed((): IClientResolution | undefined => {
  const id = summary.value?.enacted.resolution;
  return id === undefined ? undefined : getResolution(id);
});
/** The viewer's OWN records among the phase's outcomes (the effects so far). */
const mine = computed((): Array<ParliamentEnactOutcomeModel> => {
  const outcomes = props.model?.phase?.outcomes;
  return props.viewerColor === undefined ? [] : (outcomes ?? []).filter((o) => o.player === props.viewerColor);
});
/**
 * THE READING: once the seat's record is in, the server's own amounts
 * (`resolving` while the phase pays, `applied` after); before that, the
 * declaration read at the seat's final influence — never a payout
 * recomputed on the client.
 */
const yields = computed((): Array<InfluenceYield> => {
  const resolutionNow = resolution.value;
  const position = props.position;
  if (resolutionNow === undefined || position === undefined) {
    return [];
  }
  const recorded = mine.value.length > 0 || position.step === 'adjourn' || position.step === 'done';
  if (!recorded) {
    return resolvingYieldsOf(resolutionNow, props.model, props.viewerColor);
  }
  return enactedYieldsOf(resolutionNow, props.model, props.viewerColor, {live: rewardResolving.value});
});
/** THE LEVY a budget takes first — the same moments as `yields`: the estimate as «this payout», then the seat's record. */
const levy = computed((): LevyReading | undefined => {
  const resolutionNow = resolution.value;
  const position = props.position;
  if (resolutionNow === undefined || position === undefined || resolutionNow.levy === undefined) {
    return undefined;
  }
  const recorded = mine.value.length > 0 || position.step === 'adjourn' || position.step === 'done';
  if (!recorded) {
    return resolvingLevyOf(resolutionNow, props.model, props.viewerColor);
  }
  return enactedLevyOf(resolutionNow, props.model, props.viewerColor, {live: rewardResolving.value});
});
/** A chip owed or in the air, or the seat's own step still standing: the reading then says «this payout». */
const rewardResolving = computed((): boolean => {
  void parliamentRewardState.owed.length;
  void parliamentRewardState.flying.length;
  void parliamentRewardState.landed.length;
  const position = props.position;
  if (position === undefined) {
    return false;
  }
  const step = position.rewardStep;
  if (position.step === 'effects' && (step === 'reading' || step === 'choice' || step === 'distribution' || step === 'intake' || step === 'placement')) {
    return true;
  }
  return mine.value.some((o) => !rewardLanded(o));
});
const reactions = computed((): Array<PartyReactionReading> => {
  return viewerHasSeat(props.model, props.viewerColor) ? partyReactionsOf(resolution.value, yields.value) : [];
});
const winnerReading = computed((): WinnerRewardReading | undefined => {
  return winnerRewardReadingOf(resolution.value, props.model, winnerRewardTableOf(props.playerView.game));
});
/**
 * The band's grant chip carries its caption where the caption IS the reading: a threshold's standing (yours by
 * the vote / the line) and any record. A grant to EVERYONE still owed says nothing a caption must add — the
 * crumb names the placement and the door's verb the move — and beside a budget's whole plate the line has no
 * room for it on any profile (RX38: the kicker was cut to «ВА…» at 4K).
 */
const grantCaptioned = computed((): boolean => {
  const reading = grantReading.value;
  return reading === undefined || reading.grant.recipients.kind === 'threshold' || reading.context === 'applied';
});
/** A tile granted by threshold (Skyscrapers): the viewer's own reading — the same model the vote block and the inspector read. */
const grantReading = computed((): TileGrantReading | undefined => {
  const reading = tileGrantReadingOf(resolution.value, props.model, props.viewerColor);
  return reading === undefined || reading.context === 'reference' ? undefined : reading;
});
/**
 * DOES THIS SEAT HAVE A PART OF ITS OWN on the reward line — a reading that pays or takes (a SKIP is
 * not a part: it names what did not happen), a levy, a party's answer, a granted tier, the quiet
 * standing effect, or the winner's part when this seat IS the winner. Without one the line is the
 * WINNER'S (docs/TURMOIL_REDUX_MARSBOT.md §8.6 — a bot's win draws the spectator no «Ваша награда»),
 * and no state word («получено») is said about a reward nobody here received.
 */
const ownPartOnLine = computed((): boolean => {
  if (yields.value.some((y) => y.skipped === undefined) || levy.value !== undefined || reactions.value.length > 0) {
    return true;
  }
  if (grantReading.value !== undefined && grantReading.value.skipped === undefined) {
    return true;
  }
  if (yields.value.length === 0 && quietRewardPoseOf(resolution.value) !== undefined) {
    return true;
  }
  const winner = props.model?.phase?.summary?.winner.player;
  return winnerReading.value !== undefined && winner !== undefined && winner === props.viewerColor;
});
/** The reward's reading as the band's own data (the model orders it, this builds it). */
const reward = computed((): BandRewardReading => {
  const position = props.position;
  const quiet = quietRewardPoseOf(resolution.value);
  const yieldsNow = yields.value;
  const out: BandRewardReading = {
    yields: yieldsNow,
    reactions: reactions.value.map((r) => ({party: r.party, amount: r.amount})),
    skips: skips.value,
  };
  const levyNow = levy.value;
  if (levyNow !== undefined) {
    out.levy = levyNow;
  }
  if (winnerReading.value !== undefined) {
    out.tile = winnerRewardGlyph(winnerReading.value.reward);
    if (!ownPartOnLine.value) {
      out.winnerElsewhere = true;
    }
  }
  // A SKIPPED grant reads as its skip chip (the record's reason) — the grant chip is for a tier owed or placed.
  if (grantReading.value !== undefined && grantReading.value.skipped === undefined) {
    out.grant = grantReading.value.grant.tile;
  }
  const career = careerRecorded.value;
  if (career !== undefined) {
    out.career = career;
  }
  const world = worldMoves.value;
  if (world.length > 0) {
    out.world = world;
  }
  const tracks = trackMoves.value;
  if (tracks !== undefined) {
    out.tracks = tracks;
  }
  if (yieldsNow.length === 0 && quiet !== undefined) {
    out.quiet = {kicker: quiet.kicker, kind: quiet.kind};
  }
  if (payoutState.value !== undefined) {
    out.state = payoutState.value;
  }
  if (position?.waitingFor !== undefined) {
    out.waitingFor = position.waitingFor.player;
    if (position.waitingFor.input !== undefined) {
      out.waitingInput = position.waitingFor.input;
    }
    out.waitingViewer = position.askedLater === true ? 'ahead' : 'done';
    if (parliamentRewardState.receiptShowing || parliamentWorldBeatState.receiptShowing) {
      out.receiptRead = true;
    }
  }
  return out;
});
/**
 * THE WORLD'S OWN MOVES, from the phase's records — the ones that name no
 * seat. Read by every viewer alike; a move that could not happen carries
 * its reason instead of an arrow (no silent loss).
 */
const worldMoves = computed((): Array<{parameter: ParameterMoveId, before: number, after: number, steps: number, unrewarded: boolean, skipped?: string}> => {
  const outcomes = props.model?.phase?.outcomes ?? [];
  const out: Array<{parameter: ParameterMoveId, before: number, after: number, steps: number, unrewarded: boolean, skipped?: string}> = [];
  for (const reading of worldMoveReadingOf(resolution.value, winnerRewardTableOf(props.playerView.game), {enacted: true, outcomes})) {
    const applied = reading.applied;
    if (applied === undefined && reading.room === undefined) {
      continue;
    }
    out.push({
      parameter: reading.parameter,
      before: applied?.before ?? reading.room?.current ?? 0,
      after: applied?.after ?? reading.room?.resulting ?? 0,
      steps: applied?.steps ?? reading.room?.applied ?? 0,
      unrewarded: reading.unrewarded,
      ...(reading.skipped === undefined ? {} : {skipped: reading.skipped}),
    });
  }
  // …and a TILE TAKEN OFF THE BOARD (Water Export): the ocean count as the planet's own chip — the
  // record's before → after once the first player has chosen, the live room while the question stands,
  // or the named edge (the maximum, nothing to remove).
  const removal = tileRemovalReadingOf(resolution.value, tileRemovalTableOf(props.playerView.game.spaces, props.playerView.game.gameOptions.boardName), {enacted: true, outcomes});
  const chip = removal === undefined ? undefined : tileRemovalChipOf(removal);
  if (chip !== undefined) {
    out.push(chip);
  }
  return out;
});
/**
 * THE COLONY TABLE'S OWN MOVE (Unity Budget), from the phase's record — the
 * one that names no seat. Read by every viewer alike, once the server has
 * recorded it: before that the line has nothing honest to print (the
 * table is still to move), and the declaration reads on the card itself.
 */
const trackMoves = computed((): {steps: number, tiles: ReadonlyArray<ColonyTrackMoveChip>, skipped?: string} | undefined => {
  const outcomes = props.model?.phase?.outcomes ?? [];
  const reading = colonyTrackReadingOf(resolution.value, undefined, {enacted: true, outcomes});
  if (reading === undefined || reading.context !== 'applied') {
    return undefined;
  }
  return {steps: reading.advance.steps, tiles: colonyTrackChipsOf(reading), ...(reading.skipped === undefined ? {} : {skipped: reading.skipped})};
});
/**
 * THE SKIPS — every record of the viewer's that paid nothing, named: a
 * `skipped` record by its own part and reason, a paying kind that paid zero
 * by its address's title. A scaled effect's skip is already read in the
 * yields block, so it is not repeated.
 */
const WINNER_PART = 'Reward for the winner of the vote';
/** The line's own `tile` chip names this skip: the winner's part, struck through, with «Пропущено» of its own. */
function skipNamed(title: string): boolean {
  return title === WINNER_PART && winnerReading.value?.skipped !== undefined;
}
const skips = computed((): Array<{id: string, title: string, reason: string, amount?: number, unit?: string, units?: Array<string>}> => {
  const scaledIds = new Set((resolution.value?.scaled ?? []).map((e) => e.id));
  const out: Array<{id: string, title: string, reason: string, amount?: number, unit?: string, units?: Array<string>}> = [];
  for (const outcome of mine.value) {
    const delivery = rewardAddressOf(outcome, props.viewerColor);
    if (delivery.skipped === undefined || (outcome.effect !== undefined && scaledIds.has(outcome.effect))) {
      continue;
    }
    const title = outcome.kind === 'skipped' ?
      (outcome.part === 'winner' ? WINNER_PART : 'Resolution effect') :
      REWARD_ADDRESS[outcome.kind].skipTitle;
    const amount = delivery.payload.amount;
    // A card-resource skip over SEVERAL kinds («data or microbe») names its unit by both icons, joined by «or».
    const units = outcome.resource === undefined && outcome.resources !== undefined && outcome.resources.length > 1 ?
      outcome.resources.map((r) => iconClassFor(cardResourceKey(String(r)))) : undefined;
    out.push({
      id: `${outcome.step}:${outcome.part ?? ''}`, title, reason: delivery.skipped,
      ...(amount !== undefined && amount > 0 ? {amount, unit: skipUnitClass(outcome), ...(units === undefined ? {} : {units})} : {}),
    });
  }
  return out;
});
/**
 * ONE WORD OF STATE beside the kicker, on the reward beat only: «эта
 * выплата» while the numbers are what the law is about to pay, «получено»
 * once every chip has landed. Absent everywhere else — and once THE WAIT HAS TAKEN THE LINE (the payout landed, the
 * law asks another seat): «получено» beside «ОЖИДАНИЕ» would name a reward the line no longer shows (the rail reads
 * it). Read off the line, which is built from `payoutState` — never from this word, or the two chase each other.
 */
const stateKey = computed((): BandRewardState | undefined => {
  if (line.value.chips.some((chip) => chip.kind === 'asking' && chip.lead === true)) {
    return undefined;
  }
  return payoutState.value;
});
/** The payout's own two moments («эта выплата» → «получено», a cut's pair) — an INPUT of the line. */
const payoutState = computed((): BandRewardState | undefined => {
  const position = props.position;
  if (position === undefined || !props.sittingUp || props.stage !== 'reward') {
    return undefined;
  }
  // КАРЬЕРА names its own walk (the seat, the step, its gift): the payout's «получено» beside it read as the STEP
  // received while the marker was still on its old node — and of the bot's walk, as the bot's.
  if (careerGrantState.current !== undefined) {
    return undefined;
  }
  if (yields.value.length === 0 && mine.value.length === 0 && winnerReading.value === undefined && grantReading.value === undefined) {
    return undefined;
  }
  // Nothing of this seat's own on the line (the winner's part is another seat's, its own part a skip at
  // most): no «эта выплата» / «получено» about a reward nobody here received.
  if (!ownPartOnLine.value) {
    return undefined;
  }
  const recorded = mine.value.length > 0 || position.step === 'adjourn' || position.step === 'done';
  const live = !recorded || rewardResolving.value;
  // A CUT keeps the same two moments and names them its own way — «эта потеря» while the
  // chips are still leaving, «отнято» once they are gone: never «получено».
  if (bandRewardTakes(yields.value)) {
    return live ? 'This loss' : 'Taken';
  }
  return live ? 'This payout' : 'Received';
});

/**
 * THE SEAT'S FINAL INFLUENCE ON A STEP (T05): spread into a step's chip only for a seat holding influence beyond
 * the Career — the chip then reads «уровень N · влияние M +k» (`influenceReadingAtStep`; the level is the cell's).
 */
function influenceOn(color: Color, step: number): {influence?: InfluenceReading} {
  const reading = influenceReadingAtStep(props.model?.players.find((p) => p.color === color && p.participates), step);
  return reading === undefined ? {} : {influence: reading};
}
function reactionOf(party: ReduxParty): PartyReactionReading | undefined {
  return reactions.value.find((r) => r.party === party);
}
function figurePx(logical: number): number {
  return delegateFigurePx(logical);
}
function emblemUrl(party: ReduxParty): string {
  return partyEmblemUrl(party);
}
function resolutionTitle(id: string): string {
  return resolutionTitleOf(props.view, id);
}
function nameOf(color: Color | 'neutral'): string {
  return parliamentPlayerName(props.playerView.players, color);
}
function nameOfColor(color: Color): string {
  return parliamentPlayerName(props.playerView.players, color);
}
function bonusClass(bonus: 'tr' | 'card'): string {
  return iconClassFor(bonus === 'tr' ? 'tr' : 'cards');
}
/** The icon of what a skipped record would have paid — the console's own sprite families. */
/** The parameter's own icon — the game's vocabulary, the same asset the HUD's status strip prints. */
function worldUnitClass(parameter: ParameterMoveId): string {
  switch (parameter) {
  case 'oxygen': return 'wgt-icon wgt-icon--oxygen';
  case 'oceans': return 'wgt-icon wgt-icon--ocean';
  case 'venus': return 'wgt-icon wgt-icon--venus';
  case 'temperature': return 'wgt-icon wgt-icon--temperature';
  }
}
/** …and its unit suffix («5 %», «−30 °C», a bare count of oceans). */
function worldSuffix(parameter: ParameterMoveId): string {
  return worldParameterUnit(parameter);
}
/** «Все треки колоний +2» — the ONE sentence of the colony table's part. */
function tracksLabel(steps: number): string {
  return translateTextWithParams(COLONY_TRACK_SUMMARY_KEY, [String(steps)]);
}
/** A tile's planet medallion — the colonies' own background class (the results panel prints the same). */
function planetClass(colony: string): string {
  return colony.replace(' ', '-') + '-background';
}
function skipUnitClass(outcome: ParliamentEnactOutcomeModel): string {
  if (outcome.kind === 'skipped' || outcome.kind === 'production' || outcome.kind === 'stock' || outcome.kind === 'reaction') {
    const production = outcome.production;
    if (production !== undefined) {
      return iconClassFor(String(production)) + ' con-iyield__unit--prod';
    }
    if (outcome.stock !== undefined) {
      return iconClassFor(String(outcome.stock));
    }
  }
  if (outcome.resource !== undefined) {
    return iconClassFor(cardResourceKey(String(outcome.resource)));
  }
  return outcome.kind === 'cards' ? iconClassFor('cards') : '';
}

/*
 * THE LINE'S LADDER — measured, because a rail cannot know its own words. The band is ONE line in a strip of a fixed
 * width, and what a line says is the game's: a budget's reward («−10 → 1 + 2 + 2 + 2 → +7 = −3», then two «каждому
 * игроку» readings) is 920 px of members in a 744 px row on a 1920×1080 desk. The handheld gave up the plate's inputs
 * and a reaction's party name by a PROFILE rule; every other frame had no rung at all — the readings shrank under
 * their own content and stood over each other, the kicker at «ВА…» (the screen census, `text/cut/span.con-iyield__who`).
 *
 * The same two concessions are RUNGS now, taken by the line that needs them on any frame (`resolveLineFit` — the
 * gentlest rung at which the members stand inside their row; the rungs themselves are the sheet's, on the line's own
 * `data-band-fit`). Every line of the strip is read — the entering one and, for the length of its crossfade, the one
 * that leaves — so a rung never re-composes a line the player is still reading out.
 *
 * (Here, under every `const` the line reads: a watcher evaluates its source when it is created.)
 */
// (Rung 3 — what a wait means for the viewer: the bar's own verb says it. Rung 4 — the caption before a seat, whose figure and name say it; so does a wait's.
// Rungs 5 and 6 — a party's name, then a seat's — for a line whose COUNT stood past the band: the rally's recount on 720.
// Rung 7 — the kicker beside a word of state: the crumb over the line says it, and «ВА…» says nothing.)
const BAND_FIT_MAX = 7;
const bandEl = useTemplateRef<HTMLElement>('bandEl');
function fitLines(): void {
  const band = bandEl.value ?? undefined;
  if (band === undefined || band === null) {
    return;
  }
  for (const lineEl of Array.from(band.querySelectorAll<HTMLElement>('[data-parl-band-line]'))) {
    const row = lineEl.querySelector<HTMLElement>('.con-band__chips');
    if (row !== null) {
      const words = Array.from(lineEl.querySelectorAll<HTMLElement>('.con-band__kicker, .con-band__text'));
      resolveLineFit(row, (level) => lineEl.setAttribute('data-band-fit', String(level)), BAND_FIT_MAX,
        () => words.reduce((px, word) => px + (word.clientWidth > 0 ? Math.max(0, word.scrollWidth - word.clientWidth - 1) : 0), 0));
    }
  }
}
watch(line, fitLines, {flush: 'post'});
onMounted(fitLines);
useResizeObserver(bandEl, fitLines);
</script>
