<template>
  <div class="con-colfocus"
       ref="rootEl"
       data-forecast-host
       :data-chip-receipt="pinnedConfig !== undefined ? '' : undefined"
       :class="['con-colfocus--' + presentMode, {
         'con-colfocus--resolving': resolving,
         'con-colfocus--gliding': trackGliding,
         /* OWNERSHIP — the stage is a follow-up's host, so it holds its
            geometry (the action height) from submit time. It paints NOTHING:
            a claim that turns out to have nothing to present must leave no
            trace, and a zone that dressed itself on ownership alone is what
            stood as an empty dimmed box over Луна's finished trade.
            …and it GROWS the panel to the band only for a claim that will STAND something in the zone (a card
            payout — `draw` — or a question re-asked live, presenting): a Titan trade claims `pick` only in case
            its pre-collected target is re-asked, and growing for that slid the whole stage — the planet, the berth
            the fleet was landing on — under the flight (the owner's 2026-10-25 «компоновка дергается»). */
         'con-colfocus--claimed': claimGrows,
         /* READINESS — a payout is genuinely STANDING in the zone, so the
            working area is handed over. It comes BACK the moment the payout
            leaves (see `workingAreaYielded`): the closing beat — the track
            reset — plays on the track this pose hides.
            In the BONUS composition there is no working area to hand over —
            the zone IS the stage's body — so readiness is simply «the zone
            exists»: it must paint its volume and take input from the first
            frame, with nothing to fade out first. */
         'con-colfocus--handing': workingAreaYielded || (bonusMode && outcomeZone),
         /* THE TARGET STEP — the trade's working area yields to the embedded
            played-card selector (one level deeper, reversible: B returns and
            everything under the pose is untouched). The hero planet stays. */
         'con-colfocus--targeting': sub === 'targets',
         /* THE SCENE AT ITS SIZE — a trade or a look whose rows leave the room (`colonyStageRoom.ts`); the rail beside it, while its own sections stand in that size. */
         'con-colfocus--roomy': roomy,
         'con-colfocus--roomy-rail': roomy && !railDense,
         /* THE FINISH OF THE VENUS SCALE — three zones one under another: the OR, its card, the six. The colony's berths are
            no part of that question and lend it their room; the track, which says what the trade pays, stays. */
         'con-colfocus--venus-finish': sub === 'venus' && venusBonusMetaOf(venusStepInput)?.kind === 'final',
         /* THE PRESENTED TARGETS — the chosen host card(s) stand while the
            reward physically lands on them. A TRADE yields its working area
            (the track and the configuration are spent); a BUILD may NOT —
            its cube is landing in the berth row right there — so the card
            takes the summary rail's column instead and both physical events
            stay visible at once. */
         'con-colfocus--carding': cardlandVisible && !cardlandWaits && intent !== 'build',
         'con-colfocus--carding-rail': cardlandVisible && intent === 'build',
         /* THE ROSTER ACT (a tile replaced / added / removed): the build's or the
            pick's composition plus the roster's own reading. Before the dock the
            entering planet stands in its PROJECTION pose. */
         'con-colfocus--roster': roster !== undefined,
         'con-colfocus--roster-projected': rosterProjected,
         /* THE CITY ACT (a city laid on this colony tile — TR22): the pick's composition, the working half
            standing as it is, plus the city's own reading in the result rail. */
         'con-colfocus--city': city !== undefined,
         /* THE DISCARD STEP owns the room — the stage recedes in place (mounted, inert, invisible) and comes
            back the same instance with the same table (see the `receded` prop). */
         'con-colfocus--receded': receded,
         'con-colfocus--unreceding': unreceding,
       }]"
       :data-colony-intent="city !== undefined ? 'city' : intent"
       :data-colony-roster="roster !== undefined ? roster.kind : undefined"
       :data-colony-track-degraded="intent === 'track' && trackMoveFlow.degraded !== '' ? trackMoveFlow.degraded : undefined"
       :style="fitNeedPx > 0 ? {'--colfocus-need': fitNeedPx + 'px'} : undefined">
    <div class="con-colfocus__surface" data-unfold-surface>
      <!-- THE EDGE IS NOT THE SUBJECT. The stage's boundary is a separate,
           inert layer so it can be brought up AFTER the surface has finished
           opening and the colony's own objects have taken their places —
           «the frame forms around what unfolded», never «a finished bordered
           rectangle grew out of a tile». Being its own element is also what
           lets the light be DIRECTIONAL (lit seam at the head, almost nothing
           at the foot) instead of one equally loud rule all the way round,
           which is what read as a panel-inside-a-panel. -->
      <span class="con-colfocus__edge" data-unfold-edge aria-hidden="true"></span>
      <!-- ═══ HERO — the colony as a physical object ═══ -->
      <section class="con-colfocus__hero">
        <div class="con-colfocus__planetwrap">
          <!-- THE CARD SOURCE. A card payout is BORN AT THE COLONY: physical
               causality says the cards leave the planet the fleet just traded
               with, not the number in the summary rail that happens to count
               them. (Resource rewards still leave their own printed value —
               those ARE the value moving; a card is a thing the colony hands
               over.) -->
          <ConsolePlanetDisc class="con-colfocus__planet"
                             :colony="colony.name"
                             :lit="true"
                             data-colony-focus-planet
                             :data-colony-card-source="colony.name">
            <!-- The ORBITAL BERTH — the live landing anchor of the trade
                 fleet while the stage is up (same data key as the tile's
                 dock; the directors prefer the stage's match). -->
            <span class="con-colfocus__orbit"
                  :class="[
                    colony.visitor !== undefined ? ['con-colfocus__orbit--occupied', 'fleet-hue--' + colony.visitor] : [],
                    {'con-colfocus__orbit--just-docked': fleetJustDockedHere},
                  ]"
                  aria-hidden="true">
              <!-- THE SLOT is the docked ship's own box — the flight's landing anchor, PIXEL-PERFECT: the proxy settles
                   at exactly this size, so the real ship materializes in the rect it already fills (the ring around it
                   is larger; landing on the ring's box and fading into a smaller ship was a visible size snap). -->
              <span class="con-colfocus__orbit-slot" :data-fleet-berth="colony.name">
                <ColonyFleetIcon v-if="colony.visitor !== undefined" :color="colony.visitor" />
              </span>
            </span>
            <!-- THE ORBIT of a planet that has not docked yet (the roster's projection pose) — a dashed ring
                 around the DISC itself (inside it: a circle, never the wrap's box), closed by the ceremony's
                 dock. Absolute: zero layout. -->
            <span v-if="roster !== undefined" class="con-colfocus__planet-orbit" aria-hidden="true"></span>
            <!-- THE CITY'S SEAT (TR22) — at the disc's lower LEFT (the fleet's orbit is its lower right), absolute:
                 zero layout, so the hero column's children are the same in every phase. It stands in EVERY act
                 (a trade, a build, a pick): a city on the tile is part of what the colony IS. In a «city» act it
                 wears the projection; the landing plays on it. -->
            <ConsoleColonyCitySeat :colony="colony" :projection="cityProjection" size="stage" />
          </ConsolePlanetDisc>
          <span class="con-colfocus__state" :class="colony.isActive ? 'con-colfocus__state--on' : 'con-colfocus__state--off'"
                data-unfold-late>
            {{ $t(heroStateKey) }}
          </span>
        </div>
        <!-- THE OUTGOING SEAT (a replacement): the tile that LEAVES, small, in the corner of the hero column —
             absolute, zero layout. The ceremony's first beat lets it go (`seatGone`). -->
        <div v-if="roster !== undefined && roster.kind === 'replace' && roster.leaves !== undefined && !rosterState.seatGone"
             class="con-colfocus__rosterseat" data-roster-outgoing-seat :data-roster-outgoing="roster.leaves">
          <ConsolePlanetDisc :colony="roster.leaves" />
          <span class="con-colfocus__rosterseat-caption" data-roster-seat-caption>
            <span class="con-colfocus__rosterseat-kicker">{{ $t('Leaves') }}</span>
            <span class="con-colfocus__rosterseat-name">{{ $t(roster.leaves) }}</span>
          </span>
        </div>
        <!-- WHAT THIS COLONY IS, in the vocabulary of what is happening. On a
             TRADE that is the trade income; on a BONUS the player is not
             trading at all, so the trade line would describe an action that
             is not theirs — the colony's OWN bonus is what they are being
             paid, and how many of their settlements are paying it. -->
        <div class="con-colfocus__idmeta" data-unfold-late>
          <div class="con-colfocus__desc">{{ idDescription }}</div>
          <!-- …and how many of the viewer's OWN settlements are paying it
               (`bonusMath` falls back to the largest holder when the viewer
               owns none — that number is not «yours» and must not be labelled
               so). -->
          <div v-if="bonusMode && bonusMath !== undefined && bonusMath.color === viewerColor"
               class="con-colfocus__bonusmult">
            <span class="con-colfocus__bonusmult-label">{{ $t('Your colonies here') }}</span>
            <b>×{{ bonusMath.count }}</b>
          </div>
          <!-- Past the press the line keeps what it said AT the press (`heldFleetLine`): the fleet docking under the
               trade would otherwise add «Здесь стоит ваш флот» to the centred column and lift the planet — and the
               berth the ship is settling into — by half a line (the ship on the berth says it already). -->
          <div v-if="!bonusMode && fleetLineView.text !== ''" class="con-colfocus__fleetline">
            <ColonyFleetIcon v-if="fleetLineView.color !== undefined" :color="fleetLineView.color" />
            <span>{{ fleetLineView.text }}</span>
          </div>
        </div>
        <!-- The honest verdict, under the identity it judges — never a
             stranded red bar at the bottom of an empty page.
             It is a PRE-COMMIT judgement («can I do this?»), so it stops
             existing at the commit boundary — and once THIS stage session has
             crossed it, it never comes back (`commitLatched`): the resolution's
             final beats drop `pastCommit` one signal at a time (transaction
             ends → claim releases → workspace closes), and the live
             re-derivation flashed «✕ Здесь стоит ваш флот» in red for the
             last second before the close — the screen refusing an action it
             had already carried out. -->
        <!-- …and it never appears in the BONUS composition at all: «can I
             trade here?» is not the question the player was brought here to
             answer, and a red «✕ Здесь стоит ваш флот» over a reward they are
             owed is the screen refusing something nobody asked for. -->
        <!-- …and in EVERY act its BOX outlives the commit, unpainted (`--reserved`), with the words it had at the
             press (`heldVerdict`): the hero column is centred, so a chip that vanished at the press dropped the planet —
             and the orbital berth the trade fleet is landing on, the seat a city lands on — by half its height, and a
             verdict re-worded under a frozen stage re-wrapped it. The place a thing lands on does not move under it
             (the TR22 city first, the trade's own landing since 2026-10-25). -->
        <!-- THE VERDICT'S SEAT carries the resolution context past the press as a FLOAT under it (`--float`): the
             column is centred, and a source chip arriving in flow lifted the planet and its berth by half its height
             while the fleet was descending onto it. In the BONUS composition the context leads, in flow. -->
        <div v-if="!bonusMode" class="con-colfocus__verdictseat">
        <div class="con-colfocus__verdict"
             :class="['con-colfocus__verdict--' + verdictView.tone, {'con-colfocus__verdict--reserved': verdictReserved}]"
             data-unfold-late>
          <!-- The turn gate is not a refusal: every trade rule is satisfied and
               the colony would take the fleet — it is simply not this player's
               moment. Amber ⏳, never the red ✕ that reads as «эта колония вас
               не принимает». (AvailabilityBlocker: tone 'warning'.) -->
          <span v-if="verdictView.tone === 'ok'" class="con-coltile__status-dot" aria-hidden="true"></span>
          <span v-else :class="{'con-sign con-sign--hourglass': verdictView.tone === 'notnow'}" aria-hidden="true">{{ verdictView.tone === 'notnow' ? '⏳' : '✕' }}</span>
          <span>{{ $t(verdictView.text) }}</span>
        </div>
        <div v-if="presentedContext !== undefined" class="con-colfocus__srcctx con-colfocus__srcctx--float">
          <span class="con-colfocus__srcchip">
            <span class="con-colfocus__srcchip-mark" aria-hidden="true">◈</span>
            <span>{{ $t('Source') }}</span>
          </span>
          <span class="con-colfocus__srcctx-role"
                :class="{'con-colfocus__srcctx-role--bonus': presentedContext.bonus}">
            {{ $t(presentedContext.roleKey) }}
          </span>
          <span v-if="presentedContext.traderLine !== ''" class="con-colfocus__srcctx-trader">
            <span v-if="presentedContext.traderColor !== ''"
                  :class="'con-status__dot player_bg_color_' + presentedContext.traderColor"
                  aria-hidden="true"></span>
            <span>{{ presentedContext.traderLine }}</span>
          </span>
        </div>
        </div>
        <!-- ═══ THE RESOLUTION CONTEXT — past the commit the colony IS the
             SOURCE of what the player is receiving. A calm chip under the
             planet names the role the hero plays right now («Награда за
             торговлю» → «Бонус владельца» as the waves advance), and a bonus
             triggered by ANOTHER player's trade names that player — the whole
             entry story lives in the identity column, never a second panel,
             and the planet itself stays lit (the source must read as active). -->
        <!-- In the BONUS composition this is not a footnote to a screen about
             something else — it is the WHY of the whole surface, so it leads
             (`--lead`: the role reads as the title, the trigger as its
             subtitle, on their own plate). -->
        <div v-if="bonusMode && presentedContext !== undefined" class="con-colfocus__srcctx con-colfocus__srcctx--lead">
          <span class="con-colfocus__srcchip">
            <span class="con-colfocus__srcchip-mark" aria-hidden="true">◈</span>
            <span>{{ $t('Source') }}</span>
          </span>
          <span class="con-colfocus__srcctx-role"
                :class="{'con-colfocus__srcctx-role--bonus': presentedContext.bonus}">
            {{ $t(presentedContext.roleKey) }}
          </span>
          <span v-if="presentedContext.traderLine !== ''" class="con-colfocus__srcctx-trader">
            <span v-if="presentedContext.traderColor !== ''"
                  :class="'con-status__dot player_bg_color_' + presentedContext.traderColor"
                  aria-hidden="true"></span>
            <span>{{ presentedContext.traderLine }}</span>
          </span>
        </div>
        <!-- (The «СБРОШЕНО» seat lives at SECTION level — one spot that
             survives the focus ⇄ full-stage-discard recompositions without a
             jump; see ConsoleColoniesSection.) -->
      </section>

      <!-- ═══ MAIN — the game object: track › guard rail › berths › setup ═══
           NOT RENDERED IN THE BONUS COMPOSITION. A player being paid by
           somebody else's trade has no track to read and nothing to configure;
           the payout zone below takes this whole area (see `bonusMode`). -->
      <div v-if="!bonusMode" class="con-colfocus__main" ref="mainEl">
        <!-- ── THE TRADE-TRACK INSTRUMENT — the expanded 7-cell track with its
             marker rail, the return stop, the three berths and the owner-bonus
             lane: ONE component, shared with the dossier (X = «Осмотреть»), so
             the object the action resolves on and the object the player reads
             are the same DOM (ConsoleColonyTrackInstrument). The stage passes
             what it PRESENTS (the frozen marker, the pinned offset) and its
             transient beats (the latch, the settle, the build preview). ── -->
        <ConsoleColonyTrackInstrument :colony="colony"
                                      :metadata="metadata"
                                      :markerPosition="markerPosition"
                                      :effectivePosition="effectivePosition"
                                      :ownerNames="ownerNames"
                                      :bonusMath="bonusMath"
                                      :viewerColor="viewerColor"
                                      :latchCell="latchCell"
                                      :settledCell="settledCell"
                                      :touchedCell="touchedCell"
                                      :offsetCaption="intent === 'track' ? 'The marker moves to the top' : 'Your trade advances the track first'"
                                      :buildPreview="buildPreview"
                                      :buildSlot="buildPreview ? nextBuildSlot : -1"
                                      :projectedColor="buildProjected && viewerColor !== undefined ? viewerColor : ''"
                                      :admitCell="admitCell" />

        <!-- ── THE ACTION CONFIGURATION — adaptive by mode: never an empty
             «СПОСОБ ОПЛАТЫ» skeleton when there is nothing to choose. ── -->
        <section class="con-colfocus__config" data-unfold-item>
          <!-- ── THE «ЭФФЕКТЫ» LAYER (R3) — a LEVEL of this stage, the composers' own (PL-066): the configuration
               column PARKS in place, the explorer unfolds out of the «⚡ сработает» door on the result rail, B / R3
               fold it back with the chosen path intact; the crumb gains «· ЭФФЕКТЫ». The track instrument stays. ── -->
          <ConsoleForecastLayer ref="forecastLayer"
                                host="colony"
                                :forecast="forecast"
                                :cards="forecastCards"
                                :color="viewerColor ?? ''"
                                :players="players"
                                :statsByColor="forecastStatsByColor" />
          <!-- SUB: the M€ lanes mix — the SHARED payment panel, expanded. -->
          <template v-if="sub === 'lanes' && paymentView !== undefined">
            <ConsolePaymentPanel :view="paymentView"
                                 mode="expanded"
                                 hint-mode="none"
                                 :focus-unit="payFocusUnit"
                                 :flash-nonce="payFlashNonce" />
          </template>

          <!-- SUB: the Delta Works COMPOSITION substep — the working area
               handed over to the premium payment selector. Everything the
               player already decided stays pinned as CONTEXT (the chosen
               target card, the reward — the right rail keeps the live
               summary); the bumpers dial the ONE draft; X is the same final
               trade confirm; B walks back to Configure with every selection
               and the draft intact. Never a modal, never a fourth method. -->
          <template v-else-if="sub === 'mix' && energyMixInfo !== undefined">
            <div class="con-colfocus__mixstep">
              <div v-if="cardTargetLines.length > 0" class="con-colfocus__mixstep-ctx">
                <span class="con-colfocus__mixstep-ctxlabel">{{ $t(cardTargetLines.length > 1 ? 'To these cards:' : 'To this card:') }}</span>
                <span v-for="line in cardTargetLines" :key="line.card" class="con-colfocus__mixstep-target">
                  <i v-if="line.iconClass !== ''" :class="line.iconClass" aria-hidden="true"></i>
                  <span>{{ $t(line.card) }}</span>
                  <em>{{ line.before }} → {{ line.after }}</em>
                </span>
              </div>
              <ConsolePaymentPanel :view="tradeMixView"
                                   mode="compact"
                                   hint-mode="none"
                                   title-key="Payment mix"
                                   :source-card="energyMixInfo.card"
                                   :flash-nonce="mixFlashNonce" />
            </div>
          </template>

          <!-- SUB: THE VENUS BONUS'S INNER STEP (P89 · ledgers EL / EM) — the trade's fixed Venus step earns the alternative
               board's bonus, pre-selected here like a card target: the composers' ONE inner step (the 30 % wild's OR, its
               card, the 2 × 3 standard grid); its own confirm / B come back to the decisions with the layout intact. -->
          <template v-else-if="sub === 'venus' && venusStepInput !== undefined">
            <ConsoleVenusBonusStep ref="venusStep" :input="venusStepInput" :parts="venusParts" :focus="venusFocus" :stock="venusStock"
                                   :viewer="{name: thisPlayer?.name ?? '', color: thisPlayer?.color ?? 'viewer'}" />
          </template>

          <!-- SUB: track advance choice (IncreaseColonyTrack). -->
          <template v-else-if="sub === 'track' && trackStep !== undefined">
            <!-- THE QUESTION LINE — and «don't increase» as a BUTTON (RT) repeated by its plate, never a row. -->
            <div class="con-colfocus__sub-head">
              <div class="con-colfocus__sub-title">{{ $t('Increase colony track before trade') }}</div>
              <ConsoleDeclinePlate v-if="trackDecline !== ''" class="con-colfocus__sub-decline" :label="trackDecline" :forgone="[]" />
            </div>
            <div v-for="(opt, i) in trackOptions" :key="'tr' + i"
                 class="con-task__option"
                 :class="{
                   'con-task__option--focused': subIdx === i,
                   'con-colfocus__option--chosen': captures['track'] === opt.steps,
                 }"
                 :ref="subIdx === i ? 'focusedEl' : undefined">
              <div class="con-task__option-main">
                <span class="con-task__opt-title">{{ opt.title }}</span>
                <span class="con-colfocus__track-reward">
                  <span v-if="opt.quantity > 1 || (opt.levy && opt.quantity > 0)" class="con-colfocus__track-rewardqty"
                        :class="{'con-colfocus__track-rewardqty--levy': opt.levy}">{{ opt.levy ? '−' : '' }}{{ opt.quantity }}</span>
                  <BenefitGlyph :benefit="tradeBenefitAt(opt.position)" :idx="opt.position" :cardResources="cardResourceKinds" />
                </span>
                <span v-if="captures['track'] === opt.steps" class="con-colfocus__opt-check" aria-hidden="true">✓</span>
              </div>
            </div>
          </template>

          <!-- (The card-target pick is NOT a config sub-list any more: it is
               the EMBEDDED TARGET STEP — a deeper level of this same flow over
               the whole working area, hosting the SHARED played-card selector.
               See `__targetstage` below the config section.) -->

          <!-- THE REVIEW — the payment paths (trade only) + the decisions this
               act must collect BEFORE the confirm. A BUILD composes here too
               whenever its placement bonus asks something (Titan: «положи 3
               аэростата на карту»): same rows, same picker, same batch — the
               prompt may never arrive after the cube has landed. A build with
               nothing to ask still renders NO panel (`stepRows` is empty and
               the payment block is trade-only). -->
          <template v-else-if="configLive && (tradeConfigLive || stepRows.length > 0)">
            <ConsoleScrollArea class="con-colfocus__configscroll" ref="scroll" data-forecast-browse>
              <!-- The heading belongs to the ROWS, not to the mode: past the
                   commit the server takes the options away and a bare
                   «СПОСОБ ОПЛАТЫ» over nothing read as a broken panel. -->
              <!-- THE ROWS THEMSELVES are the shared component — the fleet-dock stage
                   (a trade whose fleet goes to a CARD) draws the very same ones
                   from the same model (`tradePayModel.ts`). -->
              <ConsoleTradePayRows ref="payRows"
                                   :heading="tradeConfigLive && visiblePayEntries.length + visibleDisabledEntries.length > 0"
                                   :rows="tradeConfigLive ? visiblePayEntries : []"
                                   :disabled="tradeConfigLive ? visibleDisabledEntries : []"
                                   :chosenIndex="payIdx"
                                   :lockedIndex="lockedPayIdx"
                                   :focusedIndex="focusedPayIndex"
                                   :energyIndex="energyEntryIdx"
                                   :energyMixLive="energyMixLive"
                                   :mix="payRowMix"
                                   :mixAdjustable="tradeMixAdjustable"
                                   :held="tradeConfigLive ? heldPayment : undefined" />

              <template v-if="stepRows.length > 0">
                <div class="con-colfocus__sec-title con-colfocus__sec-title--steps">{{ $t('Your choices') }}</div>
                <div v-for="(row, i) in stepRows" :key="row.key"
                     class="con-colfocus__steprow"
                     :class="{
                       'con-colfocus__steprow--focused': isFocused('step', i),
                       'con-colfocus__steprow--missing': rowMissing(row),
                     }"
                     :ref="isFocused('step', i) ? 'focusedEl' : undefined">
                  <!-- THE VENUS BONUS is the composers' ONE row (its label, the raise, the answer in chips — P89 · EM). -->
                  <ConsoleVenusBonusRow v-if="row.kind === 'venusBonus' && venusStepInput !== undefined" class="con-colfocus__venusrow"
                                        :input="venusStepInput" :parts="venusParts" />
                  <div v-else class="con-colfocus__steprow-label">{{ $t(row.label) }}</div>
                  <div v-if="row.kind !== 'venusBonus'" class="con-colfocus__steprow-value">
                    <template v-if="row.kind === 'payment'">
                      <span v-if="paymentSummary !== ''">{{ paymentSummary }}</span>
                      <span v-else class="con-colfocus__steprow-empty">{{ $t('Configure payment') }}…</span>
                    </template>
                    <template v-else-if="row.kind === 'trackChoice'">
                      <span v-if="captures['track'] !== undefined">{{ trackSummary }}</span>
                      <span v-else class="con-colfocus__steprow-empty">{{ $t('Choose the track advance') }}…</span>
                    </template>
                    <!-- The SHARED reading of a «КУДА» row (the fleet-dock stage draws the same). -->
                    <ConsoleTradeTargetValue v-else-if="row.kind === 'cardTarget' && row.step !== undefined"
                                             :iconClass="row.iconClass"
                                             :card="captures[row.key] !== undefined ? String(captures[row.key]) : undefined"
                                             :impact="targetImpact(row)"
                                             :changeable="isFocused('step', i)" />
                  </div>
                </div>
              </template>
            </ConsoleScrollArea>
          </template>

          <!-- BUILD / PICK: NOTHING HERE EITHER — there is no configuration to
               make. The brief that used to stand here restated, word for word,
               what the summary rail says one column to the right («НАГРАДА ЗА
               ПОСТРОЙКУ +2», «НОВАЯ КОЛОНИЯ · Слот 1») while the destination
               berth was already lit on the row above and the verb was already
               under the planet and on the A chip: the same sentence in four
               places. It also cost the stage ~7rem of height it does not have
               inside a shorter host — a prelude's Build Colony step in the
               start workspace pushed it straight out of the frame. -->

          <!-- INSPECT / UNAVAILABLE: NOTHING. The dossier is the physical
               scene above — the track states every reward, the guard rail and
               the berths state the return rule, the result column states the
               colony's rate. A «how it works» panel here was a manual bolted
               onto a game surface: it appeared exactly when the player could
               NOT act, which made the screen change genre at the worst moment.
               The stage is simply SHORTER in this mode (see `--colfocus-h`). -->
          <template v-else />
        </section>
      </div>

      <!-- ═══ RESULT — «WHAT HAPPENS IF I CONFIRM NOW?», nothing else ═══
           ONE card per SOURCE of value, and ONLY sources this action moves:
           the trade income / the owners' cut / the payment — or the build
           grant / the new colony. Rules, the return point and the colony's
           standing rate are NOT restated here: the track and the guard rail
           above already carry them physically. The income's tight VALUE
           carries `data-colony-trade-source` — the reward chips and card
           covers leave that exact number. -->
      <!-- THE FOLLOW-UP'S OWN ZONE. It stands INSIDE the stage's frame, so a
           Pluto payout is not «cards flying over the old screen»: the
           configuration RELEASES in place, the zone UNFOLDS from the rect the
           configuration occupied, and the reveal's content surfaces from
           inside it (`consoleActionOutcomeMotion` — the same phrase the blue
           action flow speaks). The destination therefore exists, measured and
           on screen, before a single card moves. -->
      <section v-if="outcomeZone" v-embed-zone class="con-colfocus__outcome"
               data-outcome-zone data-embed-slot="colonies-focus-reveal"></section>

      <!-- ═══ THE TARGET STEP — «куда положить награду» as a DEEPER LEVEL of
           this same flow. The planet stays the anchor (hero column untouched);
           the track, the configuration and the summary rail RELEASE in place
           (`--targeting`), and the SHARED played-card selector — the very
           surface the blue-action and play composers descend into — unfolds
           over the working area with physical candidate faces, ownership and
           the honest `current → resulting` on each. B folds back one level
           with every trade decision intact. -->
      <!-- (No ask line of our own: the selector's contract header already
           states the server's ask and the target scope — a second statement
           above it was the tripled-title screenshot.) -->
      <ConsoleTradeTargetStep v-if="sub === 'targets' && targetStepModel !== undefined"
                              ref="targetStep"
                              :model="targetStepModel"
                              :lockedCard="targetLockedCard"
                              @pick="targetPicked($event)" />

      <!-- ═══ THE PRESENTED TARGETS — the chosen host card(s), physically ON
           STAGE for the resolution. The reward chip is born at the income
           value in the summary rail (its launch anchor) and lands on the
           card's own stored-resource capsule; the counter is FROZEN at the
           pre-trade value and ticks — with a pop — at each touchdown:
           «было → прилетел → стало», never a number that silently changed.
           The scene recedes before the closing track glide (the conclusion
           waits for the working area through `stageBusy`). -->
      <ConsoleTradeReceivingCards v-if="cardlandVisible"
                                  :targets="presentedTargets"
                                  :landings="landings.by"
                                  :players="players"
                                  :leaving="cardlandReleased"
                                  :waiting="cardlandWaits"
                                  :rail="intent === 'build'"
                                  :activeRole="cardlandActiveRole" />

      <!-- (The reward package answers «what happens if I confirm now?» — a
           question the BONUS composition does not pose: nothing is being
           weighed, the payout itself is on stage.) -->
      <section v-if="!bonusMode" class="con-colfocus__result" data-unfold-item>
        <div class="con-colfocus__sec-title" data-unfold-late>{{ $t(resultTitle) }}</div>

        <!-- TRADE / INSPECT / PICK — THE REWARD PACKAGE. Three questions in
             the order a player asks them: what do I END UP with, what is that
             made of, and what does everyone else get. The middle block is the
             arithmetic made visible; the last one is deliberately OUTSIDE the
             total (it used to sit beside it, reading as part of the payout). -->
        <!-- A CHOSEN TRACK'S MOVE (TR07): «ТОРГОВЛЯ ЗДЕСЬ» — what a trade with this tile pays with the
             marker where it stands, and where it will stand. The owners' bonus does not depend on the track
             and is not printed; a tile's fixed income part stands at both ends. The readout above it is the
             tile's own («3/7 → 7/7»): it flips on the landing, and the «after» end answers once then. -->
        <!-- THE ROSTER ACT — what happens if the player confirms NOW: three facts, each once (the server's
             projection, `ColonyRosterPrompt`): who leaves, who arrives and how it enters, whether the colony
             stands. The berth row above already shows WHERE the cube lands; this states that it does. -->
        <!-- THE CITY ACT — «РАЗМЕЩЕНИЕ ГОРОДА»: what confirming does, read off the server's `tileSite` marker
             (the stage counts nothing): the city and whose it is, the player's space cities now → after, the
             card's VP with its formula, and ONE calm line — the city takes no berth and changes nothing about
             the trade. The count flips and the VP line lights ONCE, on the cube's touchdown. -->
        <template v-if="city !== undefined">
          <div class="con-colfocus__rsec con-colfocus__rsec--lead con-colfocus__cityfacts" data-colony-city-facts>
            <div class="con-colfocus__cityfact" data-city-fact="city">
              <span class="con-colfocus__cityfact-label" data-unfold-late>{{ $t('City') }}</span>
              <span class="con-colfocus__cityfact-value">
                <PremiumCountGlyph class="con-colfocus__cityfact-glyph" :glyph="spaceCityGlyph" />
                <span>{{ $t(city.reading.card) }}</span>
                <span v-if="city.reading.color === viewerColor" class="con-colfocus__cityfact-owner">· {{ $t('your city') }}</span>
              </span>
            </div>
            <div class="con-colfocus__cityfact" :class="{'con-colfocus__cityfact--lit': cityCounted}"
                 data-city-fact="cities" :data-city-counted="cityCounted ? '' : undefined">
              <span class="con-colfocus__cityfact-label" data-unfold-late>{{ $t('Space cities') }}</span>
              <span class="con-colfocus__cityfact-value">
                <ConsoleFlipValue :value="cityCitiesShown" :text="String(cityCitiesShown)" accent="cyan" />
                <template v-if="!cityCounted">
                  <span class="con-colfocus__cityfact-arrow" aria-hidden="true">→</span>
                  <b data-city-after>{{ city.reading.cities.after }}</b>
                </template>
              </span>
            </div>
            <div v-if="city.reading.victoryPoints !== undefined" class="con-colfocus__cityfact"
                 :class="{'con-colfocus__cityfact--lit': cityCounted}" data-city-fact="vp">
              <span class="con-colfocus__cityfact-label" data-unfold-late>{{ $t('Card VP') }}</span>
              <span class="con-colfocus__cityfact-value">
                <b data-city-vp>{{ city.reading.victoryPoints }}</b>
                <span v-if="cityVpFormula !== ''" class="con-colfocus__cityfact-formula">{{ cityVpFormula }}</span>
              </span>
            </div>
            <div class="con-colfocus__citynote" data-city-note data-unfold-late>{{ $t(city.reading.note) }}</div>
          </div>
        </template>
        <template v-else-if="roster !== undefined">
          <div class="con-colfocus__rsec con-colfocus__rsec--lead con-colfocus__rosterfacts" data-colony-roster-facts>
            <div v-if="roster.reading.leaves !== undefined" class="con-colfocus__rosterfact" data-roster-fact="leaves">
              <span class="con-colfocus__rosterfact-label">{{ $t('Leaves') }}</span>
              <span class="con-colfocus__rosterfact-value">{{ $t(roster.reading.leaves) }}</span>
            </div>
            <div v-if="roster.reading.arrives !== undefined" class="con-colfocus__rosterfact"
                 :class="roster.reading.arrives.entersActive ? 'con-colfocus__rosterfact--ok' : 'con-colfocus__rosterfact--lost'"
                 data-roster-fact="arrives" :data-roster-enters="roster.reading.arrives.entersActive ? 'active' : 'inactive'">
              <span class="con-colfocus__rosterfact-label">{{ $t('Arrives') }}</span>
              <span class="con-colfocus__rosterfact-value">
                {{ $t(roster.reading.arrives.colony) }}
                <span class="con-colfocus__rosterfact-note">{{ rosterEntryNote }}</span>
              </span>
            </div>
            <div v-if="roster.reading.build !== undefined" class="con-colfocus__rosterfact"
                 :class="roster.reading.build.lands ? 'con-colfocus__rosterfact--ok' : 'con-colfocus__rosterfact--lost'"
                 data-roster-fact="build" :data-roster-build="roster.reading.build.lands ? 'lands' : 'skipped'">
              <span class="con-colfocus__rosterfact-label">{{ $t('Colony') }}</span>
              <span v-if="roster.reading.build.lands" class="con-colfocus__rosterfact-value">
                {{ rosterBuildSlotText }}
                <span v-if="rosterGrantQty > 0" class="con-colfocus__rglyph">
                  <!-- (A gain, signed: beside the slot's own number «Место 1 2» read as one figure.) -->
                  <b>+{{ rosterGrantQty }}</b>
                  <BenefitGlyph :benefit="rosterGrantBenefit" :idx="0" :cardResources="cardResourceKinds" />
                </span>
              </span>
              <span v-else class="con-colfocus__rosterfact-value">
                {{ $t('Will not be built') }}
                <span class="con-colfocus__rosterfact-note">{{ $t(roster.reading.build.reason) }}</span>
              </span>
            </div>
          </div>
        </template>
        <template v-else-if="intent === 'track' && trackReading !== undefined">
          <div class="con-colfocus__rsec con-colfocus__rsec--lead" data-colony-track-reading>
            <div class="con-colfocus__trackpos" data-colony-track-readout data-unfold-late>
              <ConsoleFlipValue :value="markerPosition" :text="markerDisplay" accent="cyan" />
              <template v-if="markerPosition < trackReading.after.position">
                <span class="con-colfocus__trackpos-arrow" aria-hidden="true">→</span>
                <b class="con-colfocus__trackpos-to">{{ trackReading.after.display }}</b>
                <span class="con-colfocus__trackpos-steps">+{{ trackReading.steps }}</span>
              </template>
            </div>
            <div class="con-colfocus__rsec-label" data-unfold-late>{{ $t('Trade here') }}</div>
            <div class="con-colfocus__trackread">
              <span v-for="end in trackReadingEnds" :key="end.key"
                    class="con-colfocus__trackread-end"
                    :class="['con-colfocus__trackread-end--' + end.key, {'con-colfocus__trackread-end--answer': end.key === 'after' && trackLanded}]"
                    :data-colony-track-end="end.key">
                <span v-if="trackFixedBenefit !== undefined" class="con-colfocus__trackread-fixed">
                  <BenefitGlyph :benefit="trackFixedBenefit" :idx="0" :cardResources="cardResourceKinds" />
                  <span v-if="!end.end.levy && end.end.quantity > 0" aria-hidden="true">+</span>
                </span>
                <b v-if="end.end.quantity > 1 || unitOnce || (end.end.levy && end.end.quantity > 0)"
                   :class="{'con-colfocus__trackread-qty--levy': end.end.levy}">{{ end.end.levy ? '−' : '' }}{{ end.end.quantity }}</b>
                <span v-if="!unitOnce || end.key === 'after'" class="con-colfocus__rglyph con-colfocus__rglyph--lg">
                  <BenefitGlyph :benefit="end.end.benefit" :idx="end.end.position" :cardResources="cardResourceKinds" />
                </span>
                <span v-if="end.key === 'before'" class="con-colfocus__trackread-arrow" aria-hidden="true">→</span>
              </span>
            </div>
          </div>
        </template>
        <template v-else-if="intent !== 'build'">
          <div class="con-colfocus__rsec con-colfocus__rsec--lead">
            <div class="con-colfocus__rsec-label" data-unfold-late>{{ $t(presentAvailable && intent !== 'pick' ? 'Your total' : 'On the current level') }}</div>
            <template v-for="total in rewardPackage.totals" :key="total.key">
              <div class="con-colfocus__rrow con-colfocus__rrow--gain con-colfocus__rrow--big" :class="{'con-colfocus__rrow--unit': total.icons !== undefined}">
                <span class="con-colfocus__rvalue">
                  <b>{{ total.exchange ? '' : '+' }}{{ total.amount }}</b>
                  <span class="con-colfocus__rglyph con-colfocus__rglyph--lg"
                        :class="{'con-colfocus__rglyph--prod': total.production, 'con-colfocus__rglyph--cycle': total.exchange}">
                    <!-- A unit of SEVERAL kinds (the Redux Vesta) is the icons «or»-joined — one unit, never one sprite for three. -->
                    <template v-if="total.icons !== undefined"><template v-for="(ic, k) in total.icons" :key="k"><small v-if="k > 0" class="con-colfocus__ror" aria-hidden="true">{{ $t('or') }}</small><i :class="rewardIconClass(ic)" aria-hidden="true"></i></template></template>
                    <i v-else-if="total.icon !== undefined" :class="rewardIconClass(total.icon)" aria-hidden="true"></i>
                    <ConsoleVpBadge v-else-if="total.label === 'VP'" class="con-colfocus__rvp" :label="$t('VP')" />
                    <span v-else class="con-colfocus__rlabel">{{ $t(total.label ?? '') }}</span>
                  </span>
                </span>
                <!-- The NUMBER when the viewer's stock has one, otherwise WHERE
                     it goes: «+2 животных» with no destination is an amount the
                     player cannot place. A CARD destination answers with the
                     card list right below instead of a phrase (see under). -->
                <em v-if="total.current !== undefined" data-unfold-late v-bind="promiseAttrs(poolPromise(total.icon, total.current, total.resulting, total.production))">{{ total.current }} → {{ total.resulting }}</em>
                <em v-else-if="total.destinationKey !== undefined && !(total.cardDestination && cardTargetLines.length > 0)" data-unfold-late>{{ $t(total.destinationKey) }}</em>
              </div>
              <!-- …AND THE CARDS THEMSELVES, under the total they explain. One
                   row per PHYSICAL CARD (an income and a bonus aimed at the
                   same card are one row whose amounts add up — two identical
                   «Карта ветров 0 → 1» lines were the report), read as the
                   same before → after the picker promised. They belong to «ВАШ
                   ИТОГ», not to «СОСТАВ НАГРАДЫ»: this is WHERE the total
                   lands, not what it is made of. -->
              <div v-if="total.cardDestination && cardTargetLines.length > 0" class="con-colfocus__rcards" data-unfold-late>
                <span class="con-colfocus__rcards-label">{{ $t(cardTargetLines.length > 1 ? 'To these cards:' : 'To this card:') }}</span>
                <div v-for="line in cardTargetLines" :key="line.card" class="con-colfocus__rcard">
                  <i v-if="line.iconClass !== ''" :class="line.iconClass" aria-hidden="true"></i>
                  <span class="con-colfocus__rcard-name">{{ $t(line.card) }}</span>
                  <small v-if="line.only" class="con-colfocus__rcard-only" data-sole-target>{{ $t('The only target') }}</small>
                  <em>{{ line.before }} → {{ line.after }}</em>
                </div>
              </div>
            </template>
            <div v-if="rewardPackage.totals.length === 0" class="con-colfocus__muted" data-unfold-late>{{ $t('No reward at this level') }}</div>
            <div v-if="resourceLost" class="con-colfocus__notice con-colfocus__notice--warn" data-unfold-late>
              <span class="con-colfocus__notice-sign" aria-hidden="true">⚠</span>
              <span>{{ $t('Resource will be lost — no card') }}</span>
            </div>
            <!-- WHAT THE TABLE ANSWERS to the income — the composers' «⚡ сработает» group, and the DOOR of the R3
                 «Эффекты» layer (PL-066): read BEFORE the press, never a surprise after it. -->
            <ConsoleForecastDoor :reaction="forecastReaction" :included="forecastIncluded" :canOpen="forecastCanOpen" :pulse="forecastPulse" data-unfold-late @open="openForecastLayer()" />
          </div>

          <!-- THE COMPOSITION — where each part came from. The track's own
               value keeps `data-colony-trade-source`: the reward chips and
               card covers physically leave THAT number. The owner's part keeps
               `data-colony-bonus-source` too: its berth stands in the working
               area, which a receiving card covers — the wave then leaves the
               number the player reads here (Titan's second card, 2026-12-25). -->
          <div v-if="rewardPackage.sources.length > 0" class="con-colfocus__rsec con-colfocus__rsec--parts" data-unfold-late>
            <div class="con-colfocus__rsec-label">{{ $t('Reward breakdown') }}</div>
            <div v-for="row in rewardPackage.sources" :key="row.key" class="con-colfocus__rrow con-colfocus__rrow--part" :class="{'con-colfocus__rrow--unit': row.icons !== undefined}">
              <span class="con-colfocus__rpart">{{ sourceRowLabel(row) }}</span>
              <span class="con-colfocus__rvalue"
                    :data-colony-trade-source="row.kind === 'track' || row.kind === 'trackFixed' ? colony.name : undefined"
                    :data-colony-bonus-source="row.kind === 'ownColony' ? colony.name : undefined">
                <b>{{ row.exchange ? '' : '+' }}{{ row.amount }}</b>
                <span class="con-colfocus__rglyph" :class="{'con-colfocus__rglyph--prod': row.production, 'con-colfocus__rglyph--cycle': row.exchange}">
                  <template v-if="row.icons !== undefined"><template v-for="(ic, k) in row.icons" :key="k"><small v-if="k > 0" class="con-colfocus__ror" aria-hidden="true">{{ $t('or') }}</small><i :class="rewardIconClass(ic)" aria-hidden="true"></i></template></template>
                  <i v-else-if="row.icon !== undefined" :class="rewardIconClass(row.icon)" aria-hidden="true"></i>
                  <span v-else class="con-colfocus__rlabel">{{ $t(row.label ?? '') }}</span>
                </span>
              </span>
            </div>
            <!-- (The chosen host cards moved UP, under «ВАШ ИТОГ» — they are
                 the total's DESTINATION, not a term of its arithmetic, and
                 stating them here printed one line per STEP: the same card
                 twice when the income and the bonus both landed on it.) -->
          </div>

          <!-- THE OTHER OWNERS — what the trade pays everyone else. Their
               names, their amounts, and nothing of theirs in your total. -->
          <div class="con-colfocus__rsec" :class="{'con-colfocus__rsec--none': otherOwnerRows.length === 0}" data-unfold-late>
            <div class="con-colfocus__rsec-label">{{ $t('To other players') }}</div>
            <div v-for="row in otherOwnerRows" :key="row.color" class="con-colfocus__rrow con-colfocus__rrow--gain">
              <span class="con-colfocus__rowner">
                <span :class="'con-status__dot player_bg_color_' + row.color"></span>
                <span>{{ row.name }}</span>
                <em v-if="row.count > 1">×{{ row.count }}</em>
              </span>
              <span class="con-colfocus__rvalue">
                <b>{{ row.exchange ? '' : '+' }}{{ row.amount }}</b>
                <span class="con-colfocus__rglyph" :class="{'con-colfocus__rglyph--prod': row.production, 'con-colfocus__rglyph--cycle': row.exchange}">
                  <template v-if="row.icons !== undefined"><template v-for="(ic, k) in row.icons" :key="k"><small v-if="k > 0" class="con-colfocus__ror" aria-hidden="true">{{ $t('or') }}</small><i :class="rewardIconClass(ic)" aria-hidden="true"></i></template></template>
                  <i v-else-if="row.icon !== undefined" :class="rewardIconClass(row.icon)" aria-hidden="true"></i>
                  <span v-else class="con-colfocus__rlabel">{{ $t(row.label ?? '') }}</span>
                </span>
              </span>
            </div>
            <div v-if="otherOwnerRows.length === 0" class="con-colfocus__muted">{{ $t('No other owners here') }}</div>
          </div>

          <div v-if="noticeRows.length > 0" class="con-colfocus__rsec" data-unfold-late>
            <div class="con-colfocus__rsec-label">{{ $t('Extras') }}</div>
            <div v-for="(notice, i) in noticeRows" :key="'n' + i"
                 class="con-colfocus__notice" :class="'con-colfocus__notice--' + notice.tone">
              <span aria-hidden="true">{{ notice.tone === 'warn' ? '!' : '›' }}</span>
              <i v-if="notice.iconClass !== ''" :class="notice.iconClass" aria-hidden="true"></i>
              <span>{{ notice.text }}</span>
            </div>
          </div>

          <div v-if="intent === 'trade' && presentAvailable && outcome.cost.length > 0"
               class="con-colfocus__rsec con-colfocus__rsec--pay" data-unfold-late>
            <div class="con-colfocus__rsec-label">{{ $t('Payment') }}</div>
            <div v-for="(chip, k) in outcome.cost" :key="'c' + k" class="con-colfocus__rrow con-colfocus__rrow--cost">
              <i v-if="chip.icon" :class="chipIconClass(chip)" aria-hidden="true"></i>
              <!-- A trade somebody else pays for («Союз»'s action, a card's free fleet) costs NOTHING — said in a word: «−0 · 83 → 83»
                   read as a fee that had been counted. -->
              <b v-if="chip.amount === 0" data-trade-free>{{ $t('Free') }}</b>
              <b v-else>−{{ chip.amount }}</b>
              <em v-if="chip.current !== undefined && chip.amount !== 0" v-bind="promiseAttrs(poolPromise(chip.icon, chip.current, chip.resulting, chip.production))">{{ chip.current }} → {{ chip.resulting }}</em>
            </div>
          </div>
        </template>

        <!-- BUILD: the placement grant, the new colony, the future bonus. -->
        <template v-else>
          <div class="con-colfocus__rsec con-colfocus__rsec--lead">
            <div class="con-colfocus__rsec-label" data-unfold-late>{{ $t('Build grant') }}</div>
            <div v-if="buildQty > 0" class="con-colfocus__rrow con-colfocus__rrow--gain con-colfocus__rrow--big">
              <span class="con-colfocus__rvalue" :data-colony-trade-source="colony.name">
                <b>+{{ buildQty }}</b>
                <span class="con-colfocus__rglyph con-colfocus__rglyph--lg">
                  <BenefitGlyph :benefit="nextBuildBenefit" :idx="0" :cardResources="cardResourceKinds" />
                </span>
              </span>
              <em v-if="buildReading !== undefined" data-unfold-late v-bind="promiseAttrs(buildReading.chained ? poolStep(buildReading.icon, buildReading.then - buildReading.now, false, buildReading.then) : poolPromise(buildReading.icon, buildReading.now, buildReading.then, buildReading.production))">{{ buildReading.now }} → {{ buildReading.then }}</em>
            </div>
            <div v-else class="con-colfocus__muted" data-unfold-late>{{ $t('No placement bonus') }}</div>
            <!-- WHAT THE TABLE ANSWERS to the build — the berth's bonus AND the colony itself («when any colony is
                 placed»): the same door as the trade's (PL-066). -->
            <ConsoleForecastDoor :reaction="forecastReaction" :canOpen="forecastCanOpen" :pulse="forecastPulse" data-unfold-late @open="openForecastLayer()" />
            <!-- …and WHERE it lands, the same reading the trade gives: the
                 card the player chose (or the only eligible one) with its
                 honest before → after. -->
            <template v-if="cardTargetLines.length > 0">
              <div class="con-colfocus__rrow con-colfocus__rrow--gain" data-unfold-late>
                <em>{{ $t(cardTargetLines.length > 1 ? 'To these cards:' : 'To this card:') }}</em>
              </div>
              <div class="con-colfocus__rcards" data-unfold-late>
                <div v-for="line in cardTargetLines" :key="line.card" class="con-colfocus__rcard">
                  <i v-if="line.iconClass !== ''" :class="line.iconClass" aria-hidden="true"></i>
                  <span class="con-colfocus__rcard-name">{{ $t(line.card) }}</span>
                  <em>{{ line.before }} → {{ line.after }}</em>
                </div>
              </div>
            </template>
            <div v-if="buildLost" class="con-colfocus__notice con-colfocus__notice--warn" data-unfold-late>
              <span class="con-colfocus__notice-sign" aria-hidden="true">⚠</span>
              <span>{{ $t('Resource will be lost — no card') }}</span>
            </div>
          </div>
          <div class="con-colfocus__rsec" data-unfold-late>
            <div class="con-colfocus__rsec-label">{{ $t('New colony') }}</div>
            <div class="con-colfocus__rrow">
              <PlayerCube v-if="viewerColor !== undefined" class="con-colfocus__rcube" :color="viewerColor" :size="18" />
              <span v-if="buildOverLimit" data-colony-build-overlimit>{{ newColonyOverLimitText }}</span>
              <span v-else>{{ $t('Slot') }} {{ nextBuildSlot + 1 }}</span>
            </div>
          </div>
          <!-- WHAT THE PICK PAYS FOR IT (the standard project is unpaid until a colony is chosen) — the trade's own block. -->
          <div v-if="buildPayRows.length > 0" class="con-colfocus__rsec con-colfocus__rsec--pay" data-unfold-late data-colony-build-pay>
            <div class="con-colfocus__rsec-label">{{ $t('Payment') }}</div>
            <div v-for="row in buildPayRows" :key="row.icon" class="con-colfocus__rrow con-colfocus__rrow--cost">
              <i :class="row.iconClass" aria-hidden="true"></i>
              <b>−{{ row.amount }}</b>
              <em v-if="row.now !== undefined" v-bind="promiseAttrs(poolPromise(row.icon, row.now, row.now - row.amount))">{{ row.now }} → {{ row.now - row.amount }}</em>
            </div>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<script setup vapor lang="ts">
/*
 * COLONY FOCUS STAGE (iteration 3 — the premium detail scene). The
 * workspace's DEEPER state for ONE colony; the crumb above already says
 * «КОЛОНИИ › <colony> › <этап>», so the stage never titles itself.
 *
 * COMPOSITION — ONE surface, three columns, read left → right:
 *
 *   HERO      the colony as a physical object: the big planet with its
 *             orbital berth (the fleet's live landing anchor), the active
 *             state, what the colony IS, who is parked here, and the honest
 *             verdict beside the identity it judges.
 *
 *   MAIN      the GAME OBJECT, top to bottom:
 *             · the EXPANDED TRADE TRACK — one big cell per position with
 *               its reward, and a real marker SEAT on a rail underneath
 *               (the seat is what the glide proxy lands on, so the flying
 *               marker is the same size as the resting one);
 *             · the RETURN BASE — the rule made visible: a bracket from
 *               position 1 to the built-colony count with the ⟲ anchor
 *               under the exact cell the track falls back to, the built
 *               cubes inline, and (in build mode) the +1 ghost one cell
 *               further right;
 *             · the COLONY BERTHS — three real places, each carrying the
 *               return step it would buy («⟲ 2/3/4»), so «building raises
 *               my trade floor» is read, never deduced;
 *             · the ACTION CONFIGURATION (payment paths + decisions for
 *               trade; the confirm brief for build/pick; the colony's own
 *               rules for inspect — never an empty payment skeleton).
 *
 *   RESULT    the outcome grouped BY SOURCE, one card per source: the trade
 *             reward / the owners' bonus / extras / payment — or the build
 *             grant / the new colony / the future owner bonus.
 *
 *   (The command verbs live ONLY in the shell's bottom bar.)
 *
 * RESOLUTION HAPPENS HERE: the hero planet carries the live
 * `data-fleet-berth`, every track cell's SEAT carries
 * `data-colony-track-cell`, the tight reward values carry
 * `data-colony-trade-source` / `data-colony-bonus-source` and each berth's
 * cube seat carries `data-colony-build-slot` + `data-colony-build-seat` —
 * so the fleet, the reward chips, the marker glide and the build cube all
 * land on THIS stage at THIS stage's real geometry.
 *
 * MOTION: `data-unfold-item` marks the structural groups (they surface from
 * inside the opened panel) and `data-unfold-late` the FINE PRINT — text and
 * numbers arrive only once the geometry has settled (consoleColonyFocusMotion).
 *
 * (This comment opened the template; the template starts with its root now.)
 */

/**
 * The COLONY FOCUS STAGE — the ONE detail surface behind every overview verb
 * (A = act, X = inspect; intents `trade` / `build` / `pick` / `inspect`), and
 * — iteration 2 — the surface the action RESOLVES ON: the confirm keeps the
 * stage open, the fleet docks at the hero planet's orbital berth, the marker
 * glides along the expanded track, the rewards launch from their own result
 * groups and the build cube lands in the big destination slot.
 *
 * All numbers come from the same pure modules every colony surface reads
 * (`colonyTradePlan`, `paymentPlan`, the server `ColonyTradePreviewModel`) —
 * one source of truth; the presentation GROUPS them by source instead of
 * pouring them into one list.
 *
 * Input arrives via `handleIntent` (the shell routes the pad here while the
 * stage is open): d-pad walks payment/decision rows, A picks/opens (trade) or
 * CONFIRMS (build/pick — there is nothing else to choose), X = the one final
 * trade confirm, RT = max the focused lane, B = close a sub-editor / fold
 * back. The bar mirrors через consoleColoniesUi.
 */
import {priceWithCosts, stockAfterPrice} from '@/client/console/afterPrice';
import {poolPromise, poolStep, promiseAttrs} from '@/client/components/actions/poolPromise';
import {computed, nextTick, onBeforeUnmount, onMounted, PropType, ref, useTemplateRef, watch} from 'vue';
import {ExposedOf} from '@/client/components/exposedOf';
import {useResizeObserver} from '@vueuse/core';
import {ColonyModel} from '@/common/models/ColonyModel';
import {buildBenefitAt, ColonyMetadata, colonyCardResources, tradeBenefitAt as tradeBenefitAtOf} from '@/common/colonies/ColonyMetadata';
import {CardResource} from '@/common/CardResource';
import {holdsAnyOf} from '@/client/console/parliament/influenceYieldModel';
import {ColonyBenefit} from '@/common/colonies/ColonyBenefit';
import {getCard} from '@/client/cards/ClientCardManifest';
import {Color} from '@/common/Color';
import {PublicPlayerModel} from '@/common/models/PlayerModel';
import {SelectOptionModel, OrOptionsModel, PlayerInputModel} from '@/common/models/PlayerInputModel';
import {ColonyTradeFollowUpRole, ColonyTradePreviewModel} from '@/common/models/ColonyTradePreviewModel';
import {Message} from '@/common/logs/Message';
import {SpendableResource} from '@/common/inputs/Spendable';
import {getColony} from '@/client/colonies/ClientColonyManifest';
import {iconClassFor} from '@/client/components/modalInputs/optionIcons';
import type {StockPrice} from '@/client/console/afterPrice';
import {participantDisplayName} from '@/client/components/marsbot/marsBotDisplay';
import {$t, translateMessage, translateText, translateTextWithParams} from '@/client/directives/i18n';
import {GamepadIntent, NavDirection} from '@/client/gamepad/gamepadPollModel';
import {consoleActionOf, ConsoleAction} from '@/client/console/composables/consoleActionModel';
import {consoleColoniesUi, setColonyFocusStage, ColonyFocusIntent} from '@/client/console/consoleColoniesModel';
import {consoleLayoutState} from '@/client/console/consoleLayoutProfile';
import {resolveDetailFit} from '@/client/console/consoleDetailFit';
import {
  paymentLanes,
  megacreditsAvailable,
  paymentFromCounts,
  initialCounts,
  dialLaneCount,
  buildPaymentView,
  buildEnergyMixView,
  clampEnergyMixSteel,
  editableRows,
  PaymentLane,
  PaymentView,
} from '@/client/console/paymentPlan';
import {
  ColonyRewardPackage,
  RewardOtherRow,
  RewardSourceRow,
  TradeStep,
  colonyOwnerCounts,
  colonyRewardPackage,
  effectiveTradePosition,
  rewardAtPosition,
  tradeNotices,
  tradeOutcome,
  TradeOutcomeChip,
  tradeSteps,
  buildSteps,
  buildNotices,
  lostResourceNotices,
} from '@/client/components/colonies/colonyTradePlan';
import {
  presentedColonyModel, colonyPayoutPending, colonyTradeState, colonyTrackAdvancing, colonyTrackWaveState, setColonyStageYielded,
  colonyTradeReceiptBase, noteColonyTradeReceiptBase,
} from '@/client/console/colonyTrade/consoleColonyTrade';
import {TradeReceiptBase, tradeReceiptBaseOf} from '@/client/console/colonyTrade/colonyTradeReceipt';
import {workingAreaSettled} from '@/client/console/colonyTrade/workingAreaBack';
import {
  ColonyTradePresentedTarget, buildColonyTradeTargetModel, colonyTradeCardDestinations, openTradeTargetFocus,
} from '@/client/console/colonyTrade/colonyTradeTargetStep';
import {ColonyTradeTargets, tradeIncomeLine} from '@/client/console/colonyTrade/colonyTradeModel';
import {PlayedTargetModel, PlayedTargetNavDir} from '@/client/console/played/consolePlayedTargetModel';
import {cardResourceLandings, resourceTransferState} from '@/client/console/resourceTransfer/consoleResourceTransfer';
import {motionCeilingMs, motionMs} from '@/client/components/motion/motionTokens';
import {readingText} from '@/client/console/readingText';
import {colonyStageStandsLarge} from '@/client/console/colonyTrade/colonyStageRoom';
import {settlementTable} from '@/client/console/colonyTrade/settlementTable';
import {colonyBonusEntry, colonyResolutionUi, colonyRevealSourceOf, revealIsOwnerBonus} from '@/client/console/colonyTrade/colonyResolution';
import {cardColonyTradeCard, lockedTradePaymentIndex, partyColonyTradeParty} from '@/client/console/colonyTrade/colonyTradeEntry';
import {cardDiscardColonyBonus} from '@/client/console/cardDiscard/consoleCardDiscard';
import {currentRevealEvent} from '@/client/components/drawnCards/drawnCardsState';
import {tradeFleetState} from '@/client/console/colonyFleet/consoleTradeFleet';
import {colonyBuildState} from '@/client/console/colonyBuild/consoleColonyBuild';
import {berthBuildBenefit, BerthBenefit, colonyBerthsOf, nextBuildSlot as nextBuildSlotOf} from '@/client/console/colonyBuild/colonyBerths';
import {ColonyBuildSite} from '@/common/colonies/ColonyBuildSite';
import {berthIsOverLimit} from '@/common/colonies/colonyBerths';
import {workspaceOutcomeState} from '@/client/console/consoleWorkspaceOutcome';
import {
  armOutcomeOriginFrom, playConfigRelease, playOutcomePhase, playOutcomeContent,
} from '@/client/console/consoleActionOutcomeMotion';
import BenefitGlyph from '@/client/components/colonies/BenefitGlyph.vue';
import ConsoleDeclinePlate from '@/client/components/console/foundation/ConsoleDeclinePlate.vue';
import ConsoleVpBadge from '@/client/components/console/ConsoleVpBadge.vue';
import ConsoleColonyTrackInstrument from '@/client/components/console/ConsoleColonyTrackInstrument.vue';
import ConsoleFlipValue from '@/client/components/console/ConsoleFlipValue.vue';
import {ColonyTrackMove} from '@/common/parliament/colonyTrackAdvance';
import {ColonyTrackMoveReading, colonyTrackMoveReading, TrackMoveBenefit, TrackMoveEnd, trackUnitOnce} from '@/client/console/colonyTrade/colonyTrackMoveModel';
import {colonyTrackMoveFlow} from '@/client/console/colonyTrade/colonyTrackMove';
import {colonyRosterState} from '@/client/console/colonyRoster/consoleColonyRoster';
import {ColonyRosterStageView} from '@/client/console/colonyRoster/colonyRosterModel';
import ConsolePlanetDisc from '@/client/components/console/ConsolePlanetDisc.vue';
import ConsoleColonyCitySeat from '@/client/components/console/colonyCity/ConsoleColonyCitySeat.vue';
import {colonyCityState} from '@/client/console/colonyCity/consoleColonyCity';
import {ColonyCityStageView} from '@/client/console/colonyCity/colonyCityModel';
import PremiumCountGlyph from '@/client/components/premiumCard/PremiumCountGlyph.vue';
import {CountedObjectGlyph} from '@/client/components/premiumCard/premiumCardIcons';
import {formulaOperandsText} from '@/client/console/scoreExplorerModel';
import ColonyFleetIcon from '@/client/components/colonies/ColonyFleetIcon.vue';
import PlayerCube from '@/client/components/PlayerCube.vue';
import ConsoleScrollArea from '@/client/components/console/foundation/ConsoleScrollArea.vue';
import ConsolePaymentPanel from '@/client/components/console/ConsolePaymentPanel.vue';
import ConsoleTradePayRows from '@/client/components/console/ConsoleTradePayRows.vue';
import {
  TradePayEntry, tradePayDisabledEntries, tradePayEntries, visibleTradePayDisabled, visibleTradePayRows,
} from '@/client/console/colonyTrade/tradePayModel';
import ConsoleTradeTargetStep from '@/client/components/console/ConsoleTradeTargetStep.vue';
import ConsoleTradeTargetValue from '@/client/components/console/ConsoleTradeTargetValue.vue';
import ConsoleTradeReceivingCards from '@/client/components/console/ConsoleTradeReceivingCards.vue';
import ConsoleForecastDoor from '@/client/components/console/ConsoleForecastDoor.vue';
import ConsoleForecastLayer from '@/client/components/console/ConsoleForecastLayer.vue';
import {EffectForecast} from '@/common/models/EffectForecastModel';
import {CardModel} from '@/common/models/CardModel';
import {EffectOverlayStat} from '@/common/events/aggregate';
import {forecastLayerAvailable, reactionBesideTotal, VariantReaction} from '@/client/console/effectForecastModel';
import {closeEffectForecastLayer, effectForecastOpen} from '@/client/console/consoleEffectForecast';
import {
  foldForecastHost, forecastHostIntent, forecastOwnerColors as forecastOwnerColorsOf, forecastStatsByColor as forecastStatsByColorOf, openForecastHost, pulseForecastDoor,
} from '@/client/console/consoleForecastHost';
import {VersionedView} from '@/client/console/gameStateVersion';
import ConsoleVenusBonusRow from '@/client/components/console/foundation/ConsoleVenusBonusRow.vue';
import ConsoleVenusBonusStep, {VenusBonusStepApi} from '@/client/components/console/foundation/ConsoleVenusBonusStep.vue';
import {
  VENUS_SPREAD_LANES, VenusBonusParts, venusBatchKnown, venusBonusMetaOf, venusPreselectArm, venusPreselectResponse,
} from '@/client/console/venusBonus/venusBonusPreselect';
import {
  VenusInnerCommand, VenusInnerFocus, venusInnerBar, venusInnerClamp, venusInnerFootHints, venusInnerNav, venusInnerOpen, venusInnerPress, venusInnerStageKey,
} from '@/client/console/venusBonus/venusBonusInner';
import {armVenusBonusCell} from '@/client/console/scaleStepReward/venusBonusCellBeat';
import {tradeKnownRailMoves} from '@/client/console/colonyTrade/tradeRailMoves';
import {reactionRailSpecs} from '@/client/console/colonyTrade/fleetDockModel';
import {Payment} from '@/common/inputs/Payment';
import {consoleSessionScope} from '@/client/console/session/consoleSession';
import {useFlowScope} from '@/client/console/session/useFlowScope';
import {vEmbedZone} from '@/client/directives/vDirectives';

/** What the stage asks of its target step's host (`ConsoleTradeTargetStep`). */
type TradeTargetStepHandle = {nav: (dir: NavDirection) => void, cycleOwner: (delta: number) => void, confirm: () => void, inspect: () => void};

function textOf(v: string | Message | undefined): string {
  if (v === undefined) {
    return '';
  }
  return typeof v === 'string' ? translateText(v) : translateMessage(v);
}

/** One usable payment path as the shared row draws it (`tradePayModel.ts`). */
type PayEntry = TradePayEntry;
/** The row's icon: the shared option icon, sized like every sprite on this stage. */
function payIconClass(icon: string): string {
  return iconClassFor(icon) + ' con-task__opt-res';
}
type StepRow = {
  key: string,
  kind: 'payment' | 'trackChoice' | 'cardTarget' | 'venusBonus',
  label: string,
  iconClass: string,
  step?: Extract<TradeStep, {kind: 'cardTarget'}>,
};
/**
 * How long the working area takes to come BACK once the payout leaves — the
 * `--handing` release transition in `console.less` (260 ms opacity / 320 ms
 * transform, the result rail 90 ms behind). The closing beat waits it out, so
 * the marker never launches into a fading track.
 */
const WORKING_AREA_BACK_MS = 340;
/** The bound on waiting for the working area's own return transitions past that dwell (`workingAreaSettled`). */
const WORKING_AREA_BACK_CEILING_MS = 1200;
/** The landed reading's calm beat: the counter just ticked, the player sees
 *  the new number, THEN the presented scene gives the working area back. */
const CARDLAND_READ_MS = 680;
/**
 * The scene's own NET: how long a released transaction may keep the card on
 * screen waiting for a chip that never touches down (an unmeasurable
 * destination, a killed flight). Long enough for the slowest honest landing,
 * short enough never to read as a stuck screen.
 */
const CARDLAND_NET_MS = 2200;
/**
 * THE CARD'S DEPARTURE IS A BEAT, NOT A CROSSFADE. The presented scene used to
 * flip `cardlandReleased` and, in the SAME flush, drop `--carding` — so the
 * card's 280 ms fade-out and the working area's 280 ms fade-in ran over each
 * other, and the closing glide launched into that overlap: «карта продолжает
 * висеть посреди экрана в момент анимации трека». The stage now hands back in
 * ORDER — the card leaves, THEN the interface materializes, THEN the marker
 * moves — and this is how long the leave itself takes (paired with
 * `.con-colfocus__cardland--leaving`, never re-stated in LESS).
 */
const CARDLAND_LEAVE_MS = 300;

/** The stage's nested sub-screens. `mix` is the Delta Works COMPOSITION
 *  step — entered from the trade's own confirm, ONLY while the server model
 *  admits at least two valid energy/steel mixes (`minSteel < maxSteel`). */
type Sub = undefined | 'lanes' | 'track' | 'targets' | 'mix' | 'venus';
/** The hero's verdict: its tone and its words (an English key). */
type StageVerdict = {tone: 'ok' | 'notnow' | 'no', text: string};
/** The hero's visitor line: its words and the fleet's colour. */
type StageFleetLine = {text: string, color: Color | undefined};
type NoticeRow = {tone: 'warn' | 'info', iconClass: string, text: string};
type Focusable = {zone: 'pay' | 'step', index: number};
/**
 * THE COMMIT-BOUNDARY SNAPSHOT — everything the working area PRESENTS while
 * the move it describes is still resolving on this stage.
 *
 * ⚠️ IT PINS THE SERVER'S OWN INPUTS, not just the derived mode. The stage
 * used to keep only `{mode, available, payment}` and re-derive the rest from
 * the LIVE props, on the assumption stated beside the held payment row: «past
 * the commit the server takes the options away». That assumption holds for the
 * «Колонии» door and is FALSE for every other one — a card-action trade
 * («Летающая платформа» → Ио) is answered while the player still owns the
 * action, so the very next response offers the NEXT trade: a fresh
 * `OrOptions` (with the spent card now carrying «уже использовано в этом
 * поколении»), a fresh preview, a fresh step list. The configuration then
 * RE-LIT under the reward it had just paid for — three live payment rows and a
 * new «ИТОГ ТОРГОВЛИ» standing over a marker still gliding home.
 *
 * So the boundary pins the OPTIONS and the PREVIEW too, and every derivation
 * of the working area reads the pinned pair (`presentedOptions` /
 * `presentedPreview`). Past the commit the stage describes exactly one trade:
 * the one that was made on it.
 */
type HeldView = {
  mode: string,
  /** The scene's size as it stood at the press: nothing the action lands on changes its size under it. */
  roomy: boolean,
  available: boolean,
  payment?: PayEntry,
  options: ReadonlyArray<SelectOptionModel>,
  disabledOptions: NonNullable<OrOptionsModel['disabledOptions']>,
  preview: ColonyTradePreviewModel | undefined,
  /** The pre-trade track offset the committed move was read at. */
  tradeOffset: number,
  /**
   * What every `current → resulting` of the receipt is measured FROM — the
   * stocks, productions and card resources AS THE PLAYER PRESSED. The live
   * model already holds the paid fee and the credited income once the
   * answer lands, and a receipt read off it counts the trade twice.
   */
  receipt: TradeReceiptBase,
  /**
   * THE BERTH A BUILD WAS COMMITTED INTO. Past the answer the tile holds one
   * cube more, and a live read («the next berth») would name the berth AFTER
   * the one the cube is landing in — «Слот 4» under a third colony.
   */
  buildSlot: number,
  /** What the build was paid with (`placementContext.price`) — the prompt that said it is gone with the answer. */
  buildPrice?: StockPrice,
  /** …and what the card that builds it was paid with. */
  cardPrice?: StockPrice,
};

defineOptions({name: 'ConsoleColonyFocusStage'});
const props = defineProps({
  colony: {type: Object as PropType<ColonyModel>, required: true},
  /** What the player came to DO (`consoleColoniesModel.ColonyFocusIntent`). */
  intent: {type: String as PropType<ColonyFocusIntent>, default: 'inspect'},
  /** The action is genuinely offerable HERE (server truth, per intent). */
  actionAvailable: {type: Boolean, default: false},
  /** Honest reason when the action is impossible ('' when available). */
  blockReason: {type: String, default: ''},
  /** That reason's REGISTER (`AvailabilityBlocker.tone`): 'warning' = the
   *  trade is legal and merely out of the player's window right now. */
  blockTone: {type: String as PropType<'warning' | 'danger'>, default: 'danger'},
  /**
   * THE SERVER'S PROJECTION OF A BUILD ON THIS TILE (`SelectColonyModel.buildSites` — the berth the cube takes,
   * beyond the printed limit or not). `undefined` off a build door; past the commit the stage reads its own
   * pinned berth.
   */
  buildSite: {type: Object as PropType<ColonyBuildSite | undefined>, default: undefined},
  /** The build is a CARD's own door (TR25): the berth beyond the limit wears the cube's ghost. */
  buildProjected: {type: Boolean, default: false},
  /** The pick's server verb ('Build' / 'Remove colony' …, pick intent). */
  pickLabel: {type: String, default: ''},
  /**
   * The workspace holds an OUTCOME CLAIM and this stage is its host: the
   * stage gives the follow-up its own zone and steps back. The SECTION owns
   * the publication of the slot selector (one writer), so this prop is the
   * only thing the stage needs to know.
   */
  outcomeZone: {type: Boolean, default: false},
  /**
   * THE DISCARD STEP STANDS OVER THE STAGE — the stage RECEDES, it does not close (colony polish 1). The
   * resolution's mandatory discard takes the whole room (the hand, iteration 4's decision), and the stage — with
   * the settlement table parked in its zone — waits underneath, mounted and invisible, for the hand to give the
   * room back. Closing it here (the old way) unmounted the very table whose next card the player was waiting on:
   * the colony re-materialized from its chip, and the next card flew in AGAIN to a place that had just held it.
   */
  receded: {type: Boolean, default: false},
  /** The inner "Pay trade fee" OrOptions options (server-affordable). */
  options: {type: Array as PropType<ReadonlyArray<SelectOptionModel>>, default: () => []},
  disabledOptions: {type: Array as PropType<NonNullable<OrOptionsModel['disabledOptions']>>, default: () => []},
  players: {type: Array as PropType<ReadonlyArray<PublicPlayerModel>>, default: () => []},
  preview: {type: Object as PropType<ColonyTradePreviewModel | undefined>, default: undefined},
  thisPlayer: {type: Object as PropType<PublicPlayerModel | undefined>, default: undefined},
  /** What the pick charges for a build (a standard project's price), by stock row. */
  duePrice: {type: Object as PropType<StockPrice | undefined>, default: undefined},
  /** What the card behind a STAGED door takes from the stock with the same press (its composer showed it): the berth's bonus counts on from it. */
  cardPrice: {type: Object as PropType<StockPrice | undefined>, default: undefined},
  viewerColor: {type: String as PropType<Color | undefined>, default: undefined},
  /** The viewer's versioned view — the R3 «Эффекты» layer asks the reacting seats' effect stats with it (PL-066). */
  statsView: {type: Object as PropType<VersionedView | undefined>, default: undefined},
  tradeOffset: {type: Number, default: 0},
  /** The chosen payment path's own advance the PREVIEW was fetched with (the section echoes `path-offset` back). */
  pathOffset: {type: Number, default: 0},
  /**
   * THE SERVER'S PROJECTION of this tile's marker (`track` intent — TR07:
   * `SelectColonyModel.trackMoves`): where it stands and where the pick puts
   * it. The instrument's ghost, the «+N» and the «торговля здесь» reading
   * are drawn from it; the stage computes none of it.
   */
  trackMove: {type: Object as PropType<ColonyTrackMove | undefined>, default: undefined},
  /**
   * THE ROSTER ACT (`intent` is then the build's or the pick's — the section maps it): this pick replaces,
   * adds or removes a colony tile. The SERVER's reading of what confirming does (`rosterStageReading`), the
   * tile that leaves, the verb and the crumb's stage; the stage computes none of it.
   */
  roster: {type: Object as PropType<ColonyRosterStageView | undefined>, default: undefined},
  /**
   * THE CITY ACT (`intent` is then the pick's — the section maps it): this pick lays a city on the colony tile
   * (TR22 Nova City). The SERVER's reading off its `tileSite` marker, the verb and the crumb's stage; the stage
   * computes none of it.
   */
  city: {type: Object as PropType<ColonyCityStageView | undefined>, default: undefined},
});
const emit = defineEmits(['confirm', 'build-confirm', 'pick-confirm', 'cancel', 'path-offset', 'inspect']);

const flow = useFlowScope('colony-focus-stage');
const rootEl = useTemplateRef<HTMLElement>('rootEl');
const forecastLayer = useTemplateRef<ExposedOf<typeof ConsoleForecastLayer>>('forecastLayer');
const venusStep = useTemplateRef<VenusBonusStepApi>('venusStep');
const targetStep = useTemplateRef<TradeTargetStepHandle & {close?: (done: () => void) => void}>('targetStep');
const focusedEl = useTemplateRef<HTMLElement | Array<HTMLElement>>('focusedEl');
const payRows = useTemplateRef<{focusedEl?: () => HTMLElement | undefined}>('payRows');
const scroll = useTemplateRef<{ensureVisible?: (el: Element | null | undefined) => void}>('scroll');
const mainEl = useTemplateRef<HTMLElement>('mainEl');
const payIdx = ref(0);
/** The one-shot COMMIT flare on the «⚡ сработает» door (PL-066). */
const forecastPulse = ref(false);
/** The flare's clock — a plain handle, never the tween in reactive data. */
let pulseCall: {kill: () => void} | undefined;
/** The dialed Delta Works steel share (clamped live in `tradeSteelMix`);
 *  0 keeps the energy-first default — steel covers only the deficit. */
const steelMixPreference = ref(0);
/** Re-keys the mix panel's one-shot pulse on each dial press. */
const mixFlashNonce = ref(0);
/** Where the cursor stood when the composition substep opened — B
 *  restores it, so the walk back lands on the family row it left. */
const mixReturnFocusIdx = ref(0);
const focusIdx = ref(0);
const subIdx = ref(0);
const sub = ref<Sub>(undefined);
const captures = ref<Record<string, unknown>>({});
/** The pre-selected Venus bonus (P89 · EL) — its two parts and the spread's lane cursor; the composed answer is `captures.venus`. */
const venusParts = ref<VenusBonusParts>({});
/** The inner step's cursor (`venusBonusInner.ts`). */
const venusFocus = ref({zone: 'lane', index: 0} as VenusInnerFocus);
/** The MEASURED height the panel's columns want (see `measureFit`). */
const fitNeedPx = ref(0);
/** The host's height in rem (0 — not measured yet) — what the scene's size is counted against (`colonyStageRoom.ts`). */
const hostRem = ref(0);
/** The summary rail asked for more than the host has at the scene's size: it reads at its own, until another composition asks. */
const railDense = ref(false);
/** The pending measure frame's cancel (`flow.afterFrame`) — `undefined` when none is owed. */
let fitRaf: (() => void) | undefined;
let stopFitObs: (() => void) | undefined;
/**
 * THE PRESENTED TARGETS — the card-resource destinations of the
 * confirmed trade (picked + auto), snapshotted at the commit boundary
 * beside `heldView`. The resolution scene renders these as physical
 * faces; the transfer chips land on them; both read ONE list.
 */
const presentedTargets = ref<ReadonlyArray<ColonyTradePresentedTarget>>([]);
/** The presented scene has finished (all chips landed + a read beat, or
 *  a card payout took the area over) and is receding. */
const cardlandReleased = ref(false);
/** The press promised the marker a STEP FORWARD before the reward (read at the boundary: past it the offer is spent). */
const stepPromised = ref(false);
/** The read beat's cancel (a timer of `flow`) — `undefined` when no dwell stands. */
let cardlandDwell: (() => void) | undefined;
/** The departure's own timer (its cancel) — the card is unmounted when it lands. */
let cardlandLeave: (() => void) | undefined;
const paymentCounts = ref<Partial<Record<SpendableResource, number>>>({});
const payFlashNonce = ref(0);
/** The ONE track mechanism's flow (a chosen track's move plays here — TR07; its wave is `colonyTrackWaveState`, read as imported). */
const trackMoveFlow = colonyTrackMoveFlow;
/** The roster ceremony's poses (the seat gone, the hero docked). */
const rosterState = colonyRosterState;
/** A city's landing on this tile (TR22): the cube has touched — the count flips. */
const cityState = colonyCityState;
/** The remote-entry context (module reactive — the stage's name for it). */
const bonusEntry = colonyBonusEntry;
/** The resolution's presentation facts — the payout LIFT-OFF cue lives
 *  here (module reactive — the stage's name for it). */
const resolutionUi = colonyResolutionUi;
/** The transfer framework's card-resource touchdown tally (module
 *  reactive — the presented counters tick from it). */
const landings = cardResourceLandings;
/** The transfer layer's live flights (module reactive). */
const transferState = resourceTransferState;
/** ONE-SHOT: the outcome handoff (config release + zone unfold) has
 *  played for the current claim — drives the `--handing` pose too, so
 *  the CSS dissolve can never run ahead of the phrase. */
const outcomeHandoffPlayed = ref(false);
/** The stage is coming BACK from the discard step — the return's own transition runs (see `receded`). */
const unreceding = ref(false);
/** The «working area is back» dwell (see the `workingAreaYielded` watcher) — its cancel. */
let stageBackTimer: (() => void) | undefined;
/** Each rise / fall of `stageBusy` — a release waiting on the working area's transitions is THIS fall's only. */
const stageBackToken = ref(0);
/**
 * THIS STAGE SESSION HAS CROSSED THE COMMIT. Latched on `pastCommit`'s
 * rising edge and never dropped (a new colony / a fresh mount resets):
 * the resolution's final beats release `pastCommit`'s terms one at a
 * time, and the pre-commit verdict re-deriving in that gap is the red
 * «Здесь стоит ваш флот» flash over a payout the fleet just earned.
 */
const commitLatched = ref(false);
/** The verdict as it read AT THE PRESS — its reserved box keeps these words (and so its height). */
const heldVerdict = ref<StageVerdict | undefined>(undefined);
/** The visitor line as it read AT THE PRESS (the fleet docking under the trade adds nothing to the column). */
const heldFleetLine = ref<StageFleetLine | undefined>(undefined);
/** The last non-empty resolution context — held through the close so
 *  the hero keeps naming the SOURCE role to the final frame. */
const heldContext = ref<{roleKey: string, bonus: boolean, traderColor: string, traderLine: string} | undefined>(undefined);
/**
 * The COMMIT-BOUNDARY freeze: at the confirm the stage pins WHAT it was
 * showing ({mode, available}), because the server's answer flips the
 * props (the pick is gone, the trade is spent) while the resolution is
 * still physically playing on this stage — recomputing live re-titled
 * the crumb «Осмотр» and swapped the verdict under a flying cube.
 * Released by the transaction's own falling edge, never a timer.
 */
const heldView = ref<HeldView | undefined>(undefined);
/**
 * …AND THE PART OF THAT SNAPSHOT THAT OUTLIVES IT.
 *
 * `heldView` is released on the transaction's FALLING edge — deliberately,
 * because the crumb and the mode should re-derive once the resolution is
 * over. The working area may NOT: the stage is still mounted for the
 * conclusion's own beat, and re-deriving its options there is the same
 * re-lit menu one frame later. What has been committed on this stage is
 * committed for the stage's whole life (the `commitLatched` law, applied
 * to the configuration), so this snapshot is cleared only by a new colony
 * or a fresh mount.
 */
const pinnedConfig = ref<HeldView | undefined>(undefined);

/** The card resource(s) the tile's card benefits add — the ONE list every glyph on this surface draws (several for the Redux Vesta). */
const cardResourceKinds = computed((): ReadonlyArray<CardResource> => {
  return colonyCardResources(metadata.value);
});
/** The flown proxy just handed off to the REAL docked ship on this
 *  stage's orbital berth — the one-shot arrival acknowledgment ring
 *  (the tile's `justDocked` seat glow, spoken on the stage). */
const fleetJustDockedHere = computed((): boolean => {
  return tradeFleetState.dockedColonyName === props.colony.name;
});
/** The action is RESOLVING on this stage (fleet flying / rewards landing
 *  / marker gliding / the BUILD cube seating) — chrome inert, anchors
 *  live, nothing folds. */
const resolving = computed((): boolean => {
  return (tradeFleetState.active && tradeFleetState.colonyName === props.colony.name) ||
    (colonyTradeState.active && colonyTradeState.colonyName === props.colony.name) ||
    (colonyBuildState.active && colonyBuildState.colonyName === props.colony.name) ||
    // …and a CHOSEN TRACK's move playing on this very stage (TR07).
    (colonyTrackWaveState.active && colonyTrackWaveState.anchors === 'stage' &&
      colonyTrackWaveState.moves.some((move) => move.colony === props.colony.name));
});
/**
 * THE SOURCE CONTEXT of the running resolution (the hero's chip). The
 * role advances with the waves — trade income first, then the owner
 * bonus (the batch's own `role` tag / the discard step both say so) —
 * and a REMOTE entry (another player's trade) names that player from
 * the fleet parked on the colony. `undefined` pre-commit: the verdict
 * owns that space.
 */
const resolutionContext = computed((): {roleKey: string, bonus: boolean, traderColor: string, traderLine: string} | undefined => {
  const claimed = workspaceOutcomeState.host === 'colonies' &&
    workspaceOutcomeState.sourceCard === props.colony.name;
  const own = colonyTradeState.active && colonyTradeState.colonyName === props.colony.name;
  // ⚠️ THE VIEWER'S OWN TRANSACTION OUTRANKS THE ENTRY CONTEXT. The entry is
  // a CLIENT-armed fact about a FOREIGN trade; the transaction is proof the
  // viewer is trading here right now. Asking the entry first is how «Бот
  // торговал с этой колонией» stood over the player's own fleet on their
  // own trade — the entry belonged to an earlier payout on the same colony.
  // A trader who IS the viewer is likewise never named: «you traded here»
  // is not context, it is the thing they just did.
  const isEntry = !own && bonusEntry.colonyName === props.colony.name;
  if (!isEntry && !claimed && !own) {
    return undefined;
  }
  if (isEntry) {
    const foreign = bonusEntry.traderColor !== '' && bonusEntry.traderColor !== props.viewerColor;
    const line = foreign && bonusEntry.traderName !== '' ?
      translateTextWithParams('${0} traded with this colony', [bonusEntry.traderName]) : '';
    return {
      roleKey: 'Owner bonus triggered', bonus: true,
      traderColor: foreign ? bonusEntry.traderColor : '', traderLine: line,
    };
  }
  // THE INCOME LANDS FIRST. The owner bonus's batch arrives in the SAME
  // response as the trade income (the Redux Venus), so its presence alone
  // named the bonus while the income's chip was still flying onto the
  // presented card — «ИСТОЧНИК · БОНУС ВЛАДЕЛЬЦА» over a trade reward in
  // the air. While a presented target of the INCOME stands, the chip in
  // flight is the trade reward; the bonus takes the name once it has left.
  const incomeLanding = presentedTargets.value.some((t) => t.role !== 'colonyBonus');
  const bonusWave = !incomeLanding && (revealIsOwnerBonus(colonyRevealSourceOf(currentRevealEvent())) ||
    cardDiscardColonyBonus() !== undefined);
  if (bonusWave) {
    return {roleKey: 'Owner bonus', bonus: true, traderColor: '', traderLine: ''};
  }
  // A BUILD's payout is the PLACEMENT bonus, not trade income. Keyed on the
  // stage's own intent rather than on the build transaction, which ends at
  // the commit while its cards are still on the table — the label would
  // otherwise turn into «Торговая награда» halfway through a payout no
  // trade produced. (Only readable at all since the stage now stays up
  // through the flight, which is exactly when the player reads it.)
  const build = props.intent === 'build';
  return {
    roleKey: build ? 'Colony placement bonus' : 'Trade reward',
    bonus: false, traderColor: '', traderLine: '',
  };
});
/**
 * What the SOURCE chip actually shows: the live context, or — past the
 * commit — the LAST one, held to the final frame. The live derivation's
 * terms (transaction, claim, entry) release one signal at a time at the
 * resolution's end, and the chip vanishing a second before the workspace
 * closes read as the screen forgetting whose payout it just presented.
 */
const presentedContext = computed((): {roleKey: string, bonus: boolean, traderColor: string, traderLine: string} | undefined => {
  return resolutionContext.value ?? (commitLatched.value ? heldContext.value : undefined);
});
/**
 * THE HANDOFF CUE — when the configuration may let go. ⚠️ Deliberately NOT
 * the claim (the submit), and — iteration 4 — deliberately NOT the covers'
 * take-off either: the fan and the departures play OVER the still-standing
 * scene (the player must read the count and the source), and only the
 * layer's `ascend` beat — the first cover deep into its travel, almost
 * grown — starts the dissolve underneath. Releasing at `fly` was
 * «интерфейс уже исчез в момент отделения карт».
 *  · or — for a flow with no covers of its own (a build's board lift, a
 *    served remote batch, reduced motion, a degrade) — the content
 *    genuinely landing in the zone is the cue.
 */
const outcomeHandoffDue = computed((): boolean => {
  if (!props.outcomeZone) {
    return false;
  }
  // A CARD IS RECEIVING. The presented target stands until every chip has
  // touched it, is read for one calm beat and LEAVES on its own — only then
  // may the payout take the room. Measured without this: the owner
  // bonus's batch teleported into the zone in the very response that
  // paid the trade, `outcomeContentIn` called the handoff due, the card
  // was unmounted under the reward that had not even left its source,
  // and the chip flew onto nothing (`run:no-dest`). The cover scene waits
  // for the same fact from its side (`waitForCause` · `cardSceneLive`).
  if (presentedTargets.value.length > 0) {
    return false;
  }
  // THE TRACK IS STILL MOVING. The payout is a CONSEQUENCE of the marker
  // arriving at the cell it is read at, so nothing of it — least of all
  // this dissolve — may begin while the marker is still crossing the very
  // track it would take with it. (`outcomeContentIn` goes true as soon as
  // the batch teleports into the zone, which is exactly mid-glide: the
  // reveal was mounting, veiled, while the interface evaporated under a
  // marker still in flight.)
  // …AND NOT BEFORE WHAT PAYS IT IS OVER: the reward's own tokens leave THIS area's cells (`colonyPayoutPending` — the
  // fact the covers wait on, from the press to the last token).
  if ((colonyTrackAdvancing() || colonyPayoutPending()) && colonyTradeState.colonyName === props.colony.name) {
    return false;
  }
  // THE CARDS ARE ON THE MOVE — the one fact every cover scene raises
  // (`colonyResolutionUi.payoutLiftOff`): the trade's covers at their
  // separation, the build's cover-lift when its proxies take over. The
  // stage dissolves WITH them, over the whole rise-and-turn, which is what
  // makes the departure one phrase instead of a cut. Per-scene phase
  // reads are deliberately gone: the build path had none, so its stage
  // could only let go once the cards had already landed.
  if (resolutionUi.payoutLiftOff) {
    return true;
  }
  if (colonyTradeState.active &&
      colonyTradeState.colonyName === props.colony.name &&
      (colonyTradeState.cardScene === 'ascend' ||
        colonyTradeState.cardScene === 'frame' ||
        colonyTradeState.cardScene === 'handoff')) {
    return true;
  }
  return outcomeContentIn.value;
});
/** The availability the stage PRESENTS — pinned across the commit
 *  boundary (see `heldView`), live everywhere else. */
const presentAvailable = computed((): boolean => {
  return heldView.value !== undefined ? heldView.value.available : props.actionAvailable;
});
// ── THE EFFECT FORECAST (rides inside the colony preview) — the R3 «Эффекты» layer, the composers' own (PL-066) ──
/** The TRADE's answer for a trade, the BUILD's for a build; a card's door (pick / track / roster / city) has its own forecast in its composer. */
const forecast = computed((): EffectForecast | undefined => {
  return props.intent === 'trade' ? props.preview?.forecast : props.intent === 'build' ? props.preview?.buildForecast : undefined;
});
/** …read beside the trade's own total: what the total has summed is no addition to it (`reactionBesideTotal`). */
const forecastBesideTotal = computed((): {reaction: VariantReaction, included: boolean} => {
  const summed = props.intent !== 'trade' ? [] : rewardPackage.value.sources.flatMap((row) => row.kind === 'card' && row.card !== undefined ? [row.card] : []);
  return reactionBesideTotal(forecast.value?.facts ?? [], new Set<string>(summed));
});
const forecastReaction = computed((): VariantReaction => {
  return forecastBesideTotal.value.reaction;
});
const forecastIncluded = computed((): boolean => {
  return forecastBesideTotal.value.included;
});
const forecastAvailable = computed((): boolean => {
  return forecastLayerAvailable(forecast.value);
});
/** R3 is the SETUP level's verb — silent in a sub-step, past the commit and while the resolution plays. */
const forecastCanOpen = computed((): boolean => {
  return forecastAvailable.value && sub.value === undefined && heldView.value === undefined && !resolving.value;
});
const fxOpen = computed((): boolean => {
  return effectForecastOpen('colony');
});
const forecastOwnerColors = computed((): ReadonlyArray<string> => {
  return forecastOwnerColorsOf(forecast.value, props.players);
});
const forecastStatsByColor = computed((): Partial<Record<string, ReadonlyArray<EffectOverlayStat> | undefined>> => {
  return forecastStatsByColorOf(forecastOwnerColors.value);
});
const forecastCards = computed((): ReadonlyArray<CardModel> => {
  return props.thisPlayer?.tableau ?? [];
});
/** The payment path the player actually chose, pinned at the commit —
 *  what the config zone keeps showing while the trade resolves. */
const heldPayment = computed((): PayEntry | undefined => {
  return pinnedConfig.value?.payment;
});
/** The presentation mode the adaptive layout keys off. */
const presentMode = computed((): string => {
  if (heldView.value !== undefined) {
    return heldView.value.mode;
  }
  if (props.intent === 'build') {
    return props.actionAvailable ? 'build' : 'inspect';
  }
  if (props.intent === 'trade') {
    return props.actionAvailable ? 'trade' : 'inspect';
  }
  if (props.intent === 'pick') {
    return 'pick';
  }
  if (props.intent === 'track') {
    return 'track';
  }
  if (props.intent === 'bonus') {
    return 'bonus';
  }
  return 'inspect';
});
/**
 * THE BONUS COMPOSITION — somebody else's trade is paying us here.
 *
 * The stage keeps its identity column and its payout zone and drops
 * EVERYTHING that describes an action: the trade track, the guard rail,
 * the berths, the configuration and the reward package. None of it is a
 * decision the player has in front of them (they are not trading — they
 * are being paid), and standing it up made the actual choice look like a
 * detail of the trading screen.
 */
const bonusMode = computed((): boolean => {
  return props.intent === 'bonus';
});
/** The colour of the city this act would lay on the tile ('' outside a «city» act) — the seat draws the ghost. */
const cityProjection = computed((): Color | '' => {
  return props.city?.reading.color ?? '';
});
/** The counted object of the city's reading — the space city RX08's readings draw. */
const spaceCityGlyph = computed((): CountedObjectGlyph => {
  return {kind: 'tile', tile: 'spaceCity'};
});
/** The cube has touched down — the count has flipped and the VP line has lit (the scene's own signal). */
const cityCounted = computed((): boolean => {
  return props.city !== undefined && cityState.counted;
});
/** The player's space cities AS SHOWN: «before» until the cube lands, «after» from then on (one number that flips). */
const cityCitiesShown = computed((): number => {
  const cities = props.city?.reading.cities;
  return cities === undefined ? 0 : (cityCounted.value ? cities.after : cities.before);
});
/**
 * The VP's formula in the score's own words («2 × 2 ПО») — the card's PRINTED rate (its declaration) over the
 * server's count; the one formatter the score explorer and the play composer speak. '' when the card prints
 * no per-city rate.
 */
const cityVpFormula = computed((): string => {
  const reading = props.city?.reading;
  if (reading === undefined || reading.victoryPoints === undefined) {
    return '';
  }
  const declared = getCard(reading.card)?.victoryPoints;
  if (typeof declared !== 'object' || declared.cities === undefined) {
    return '';
  }
  return formulaOperandsText({
    kind: 'per', vp: reading.victoryPoints, counted: reading.cities.after,
    each: declared.each ?? 1, per: declared.per ?? 1, unit: 'cities',
  });
});
const resultTitle = computed((): string => {
  if (props.city !== undefined) {
    return 'City placement';
  }
  // A ROSTER act states its own subject — the build's «Build outcome» would name half of it.
  if (props.roster !== undefined) {
    return 'Outcome';
  }
  if (props.intent === 'build') {
    return 'Build outcome';
  }
  // Pick / inspect: the first group inside is ALREADY labelled «On the
  // current level» — repeating it as the section title read as a stutter
  // (the 4K removal-pick frame). The section states its subject instead.
  if (props.intent === 'track') {
    return 'Colony track';
  }
  return props.intent === 'trade' && presentAvailable.value ? 'Trade outcome' : 'Colony rewards';
});
/** The server's projected move read the way the surfaces print it (`track` intent only). */
const trackReading = computed((): ColonyTrackMoveReading | undefined => {
  return props.intent === 'track' && props.trackMove !== undefined ? colonyTrackMoveReading(metadata.value, props.trackMove) : undefined;
});
const trackReadingEnds = computed((): Array<{key: 'before' | 'after', end: TrackMoveEnd}> => {
  const r = trackReading.value;
  return r === undefined ? [] : [{key: 'before', end: r.before}, {key: 'after', end: r.after}];
});
/** The choice of several kinds is printed at the far end alone (`trackUnitOnce`). */
const unitOnce = computed((): boolean => {
  return trackUnitOnce(trackReading.value, cardResourceKinds.value.length);
});
const trackFixedBenefit = computed((): TrackMoveBenefit | undefined => {
  const fixed = trackReading.value?.fixed;
  return fixed === undefined ? undefined : {type: fixed.type, quantity: [fixed.quantity], resource: fixed.resource};
});
/** The marker's readout — the tile's own «3/7». */
const markerDisplay = computed((): string => {
  return `${markerPosition.value + 1}/${trackMax.value + 1}`;
});
/** The chosen track's marker has LANDED at the top (the hold released under the settled proxy). */
const trackLanded = computed((): boolean => {
  return trackReading.value !== undefined && settledCell.value === trackReading.value.after.position;
});
/** The furthest cell a moving marker has touched on THIS tile — −1 when nothing moves. */
const touchedCell = computed((): number => {
  return colonyTrackWaveState.active ? (colonyTrackWaveState.touched[props.colony.name] ?? -1) : -1;
});
const metadata = computed((): ColonyMetadata => {
  return getColony(props.colony.name);
});
const presented = computed((): ColonyModel => {
  return presentedColonyModel(props.colony);
});
const trackMax = computed((): number => {
  return metadata.value.trade.quantity.length - 1;
});
/**
 * THE CHOSEN PATH'S OWN REACH — the Unity action's «advance 1 step first»
 * (`OptionMetadata.tradeOffset`), read off the payment row the cursor
 * picked. It moves the marker on this very press: the effective cell, the
 * caption and the reward package all describe the trade THAT path makes,
 * and the section re-asks the preview with it (`path-offset`).
 */
const chosenPathOffset = computed((): number => {
  return presentedOptions.value[payIdx.value]?.metadata?.tradeOffset ?? 0;
});
/** The offset the stage PRESENTS — the standing one (Trading Colony) plus
 *  the chosen path's; pinned past the commit, so the spent «+N» of the
 *  move that was made is never replaced by the next one's. */
const presentedOffset = computed((): number => {
  return pinnedConfig.value !== undefined ? pinnedConfig.value.tradeOffset : props.tradeOffset + chosenPathOffset.value;
});
const effectivePosition = computed((): number => {
  // A CHOSEN TRACK's move: the cell is the server's projection (the top), never a trade's offset.
  if (props.intent === 'track' && props.trackMove !== undefined) {
    return Math.min(props.trackMove.after, trackMax.value);
  }
  // A CITY laid on the tile (TR22) reads no trade: the track STANDS AS IT IS — a trade's standing offset is not
  // projected into an act that does not touch the track (no ghost cell, no «+N» caption).
  if (props.city !== undefined) {
    return Math.min(presented.value.trackPosition, trackMax.value);
  }
  const offset = props.colony.isActive ? presentedOffset.value : 0;
  return effectiveTradePosition(presented.value, metadata.value, offset);
});
/** The marker's DISPLAYED position — the presented one, so a committed
 *  reset stays frozen behind the transaction and only the glide moves it
 *  (the same `presentedColonyModel` the overview tile reads). */
const markerPosition = computed((): number => {
  return Math.min(presented.value.trackPosition, trackMax.value);
});
/** THE CITY ACT past its commit: the verdict's box stays (unpainted) so the hero column — the seat — stands still. */
/** The visitor line as it reads — the press-time words past the commit (see the template). */
const fleetLineView = computed((): StageFleetLine => {
  if (verdictReserved.value && heldFleetLine.value !== undefined) {
    return heldFleetLine.value;
  }
  return {text: visitorLine.value, color: props.colony.visitor};
});
/** Past the press the verdict's box stays, unpainted — in every act (see the template). */
const verdictReserved = computed((): boolean => {
  return !bonusMode.value && (pastCommit.value || commitLatched.value);
});
/** The verdict the live props state (an English key + its tone). */
const liveVerdict = computed((): StageVerdict => {
  if (presentAvailable.value) {
    return {
      tone: 'ok',
      text: props.city !== undefined ? 'Can place the city here' : props.roster !== undefined ? props.roster.verbKey :
        props.intent === 'build' ? 'Build here' : props.intent === 'track' ? 'Can select' :
          props.intent === 'pick' ? (props.pickLabel || 'Can select') : 'Trade available',
    };
  }
  return {tone: props.blockTone === 'warning' ? 'notnow' : 'no', text: props.blockReason !== '' ? props.blockReason : 'Trade unavailable'};
});
/** What the verdict's box holds: the press-time words past the commit (so its height cannot change), else live. */
const verdictView = computed((): StageVerdict => {
  return verdictReserved.value && heldVerdict.value !== undefined ? heldVerdict.value : liveVerdict.value;
});
/**
 * The build preview is LIVE: the door offers this tile, and the berth the build is aimed at is still empty
 * (the answer's cube ends the preview — the commit is held through the scene, so the berth stays the
 * destination for the whole flight). WHO may build is the server's door; nothing here counts cubes.
 */
const buildPreview = computed((): boolean => {
  return props.intent === 'build' && presentAvailable.value && props.colony.colonies[nextBuildSlot.value] === undefined;
});
/** The build lands in a berth BEYOND THE PRINTED LIMIT (a card's door lifted it — TR25). */
const buildOverLimit = computed((): boolean => {
  return berthIsOverLimit(nextBuildSlot.value);
});
/** «Место 4 · сверх лимита» — the «Новая колония» line of a build beyond the limit. */
const newColonyOverLimitText = computed((): string => {
  return translateTextWithParams('Berth ${0} · over the limit', [String(nextBuildSlot.value + 1)]);
});
/**
 * THE ADMISSION BEAT — the berth whose limit this build has just lifted: from the press (the build
 * transaction is armed before the POST) until the cube stands there. ONE fact from the transaction's own
 * state, never a timer: the limit mark lets go and the dashed contour closes off this class. An ORDINARY
 * berth admits nothing — the instrument's props stand still through an ordinary build, as they always did.
 */
const admitCell = computed((): number => {
  const b = colonyBuildState;
  return b.active && b.colonyName === props.colony.name && berthIsOverLimit(b.slotIndex) ? b.slotIndex : -1;
});
/**
 * The cell/berth pair currently being LATCHED by a landing build — the
 * one-shot beat that makes «I just protected this position» a physical
 * event rather than a number that silently changed. Driven by the build
 * transaction's own phase, never a timer.
 */
const latchCell = computed((): number => {
  const b = colonyBuildState;
  if (!b.active || b.colonyName !== props.colony.name) {
    return -1;
  }
  return b.phase === 'landed' || b.phase === 'done' ? b.slotIndex : -1;
});
/**
 * The claim GROWS the panel to the band (`--claimed`): only one that will stand something in the zone — a card
 * payout (`draw`), or whatever is presenting there now. A `pick`-only claim (the reward's target may be re-asked)
 * keeps the action height until the question genuinely stands.
 */
const claimGrows = computed((): boolean => {
  return props.outcomeZone && (workspaceOutcomeState.kinds.includes('draw') || workspaceOutcomeState.stage === 'presenting');
});
/** This colony's marker is mid-glide — the resting marker yields to the
 *  flying proxy (the overview tile's `--marker-gliding` contract, now
 *  honoured on the stage the trade actually resolves on). */
const trackGliding = computed((): boolean => {
  return (colonyTradeState.phase === 'glide' && colonyTradeState.colonyName === props.colony.name) ||
    // …or the ONE track mechanism moving this tile's marker (a chosen track set to its top — TR07).
    colonyTrackWaveState.gliding[props.colony.name] === true;
});
/** The teleported follow-up has actually landed in our zone. */
const outcomeContentIn = computed((): boolean => {
  return props.outcomeZone && workspaceOutcomeState.stage === 'presenting';
});
/**
 * IS THE PAYOUT STANDING ON OUR WORKING AREA RIGHT NOW?
 *
 * The handoff is one-shot (`outcomeHandoffPlayed` — the phrase plays once
 * per claim), but the POSE is not: `--handing` takes
 * `.con-colfocus__main` to `opacity: 0`, and the TRACK is drawn there. The
 * claim outlives the batch by design (the resolution owns the workspace
 * until the reset commits), so keeping the pose on the claim left the
 * colony blank for the closing beat — the white marker glided across an
 * invisible track. The pose therefore rides the payout ITSELF: while a
 * reveal batch is on the table (or on its way), and not a frame longer.
 */
const workingAreaYielded = computed((): boolean => {
  return props.outcomeZone && (outcomeHandoffPlayed.value && currentRevealEvent() !== undefined || settlementTableOwesArea.value);
});
/**
 * …AND A SETTLEMENT TABLE WITH A PLACE STILL TO TAKE IS THE PAYOUT TOO (colony polish 1). Between two cycles there
 * is no batch on the table — cycle N's was acknowledged at its discard, cycle N+1's is held until the room is
 * back — so the pose dropped exactly while the stage came back from under the hand: the TRADE TRACK surfaced
 * over the table for the return and faded out again a beat later. The table owes the area until its LAST place
 * is taken; from then on the track is the closing glide's stage, as before.
 */
const settlementTableOwesArea = computed((): boolean => {
  const t = settlementTable;
  return t.nonce !== 0 && t.presented && t.colony === props.colony.name && t.taken.length < t.total;
});
/**
 * THE COMMIT BOUNDARY, as this stage sees it: the move is being made or
 * has been made. Everything that answers «can I do this?» — the verdict
 * chip, the availability dot — belongs strictly BEFORE it; everything
 * after describes what happened.
 */
const pastCommit = computed((): boolean => {
  return resolving.value || props.outcomeZone || heldView.value !== undefined;
});
/** One-shot: the cell the reset marker just landed on (the settle glow). */
const settledCell = computed((): number => {
  if (colonyTradeState.colonyName === props.colony.name) {
    return colonyTradeState.settledCell;
  }
  return colonyTrackWaveState.settled[props.colony.name] ?? -1;
});
/** THE PROJECTION POSE: the entering planet has not docked yet (dropped by the ceremony's dock, and past the commit). */
const rosterProjected = computed((): boolean => {
  // (NOT `pastCommit`: the pose must stand from the press THROUGH the answer — the dock is what ends it.)
  return props.roster !== undefined && props.roster.kind !== 'remove' && !rosterState.docked;
});
/** The hero's state line: an ENTERING tile says how it will enter (the server's projection); any other, how it stands. */
const heroStateKey = computed((): string => {
  const arrives = props.roster?.reading.arrives;
  if (arrives !== undefined && !rosterState.docked) {
    return arrives.entersActive ? 'Enters active' : 'Enters inactive';
  }
  return props.colony.isActive ? 'Active colony' : 'Not active yet';
});
/** «войдёт активной» / «войдёт неактивной — нужна карта с [ресурс]» — the entry, in the server's projection. */
const rosterEntryNote = computed((): string => {
  const arrives = props.roster?.reading.arrives;
  if (arrives === undefined) {
    return '';
  }
  if (arrives.entersActive) {
    return translateText('Enters active');
  }
  const needs = arrives.needs.map((resource) => translateText(resource)).join(' / ');
  return needs === '' ? translateText('Enters inactive') : translateTextWithParams('Enters inactive — needs a card with ${0}', [needs]);
});
/** «слот 1» — the berth the colony lands in (1-based, as the berth row counts). */
const rosterBuildSlotText = computed((): string => {
  const build = props.roster?.reading.build;
  return build !== undefined && build.lands ? translateTextWithParams('Berth ${0}', [String(build.slot + 1)]) : '';
});
/** The build grant the landing colony pays (the tile's own printed reward for that berth). */
const rosterGrantQty = computed((): number => {
  const build = props.roster?.reading.build;
  return build !== undefined && build.lands ? buildBenefitAt(metadata.value, build.slot).quantity : 0;
});
/** The same grant, resolved for a glyph (a list of one — read with `idx: 0`). */
const rosterGrantBenefit = computed((): BerthBenefit => {
  const build = props.roster?.reading.build;
  return berthBuildBenefit(metadata.value, build !== undefined && build.lands ? build.slot : 0);
});
const focusedBonusQty = computed((): number => {
  return metadata.value.colony.quantity ?? 1;
});
/**
 * The identity line under the planet: on a bonus the colony's OWN bonus (what is being paid), otherwise its
 * trade income — read AT THE MARKER on a trade (К-2: «Доберите 2 карты», never the tile's variable «X»).
 */
const idDescription = computed((): string => {
  // (…and on a TRADE whose payout has come to the owner's bonus: the stage is named «OWNER BONUS», and the trade's own rule
  //  stood under its planet — «Add X animals to ANY card» beside a drawn card.)
  if (bonusMode.value || presentedContext.value?.bonus === true) {
    return readingText({label: metadata.value.colony.description, params: []});
  }
  // (A BUILD reads what the berth pays — the trade's rule stood under the planet of a settlement being built.)
  return readingText(props.intent === 'trade' ? tradeIncomeLine(metadata.value, rewardPosition.value) :
    {label: props.intent === 'build' ? metadata.value.build.description : metadata.value.trade.description, params: []});
});
/**
 * The berth a build here lands in — the ONE reading
 * (`colonyBerths.nextBuildSlot`), never a clamp; past the commit, the berth
 * the build was committed into (pinned for the stage's life).
 */
const nextBuildSlot = computed((): number => {
  return pinnedConfig.value?.buildSlot ?? nextBuildSlotOf(props.colony, props.buildSite);
});
/** The bonus that berth pays, resolved for a glyph (a list of one — read with `idx: 0`). */
const nextBuildBenefit = computed((): BerthBenefit => {
  return berthBuildBenefit(metadata.value, nextBuildSlot.value);
});
const buildQty = computed((): number => {
  return buildBenefitAt(metadata.value, nextBuildSlot.value).quantity;
});
const buildLost = computed((): boolean => {
  return benefitResourceLost(metadata.value.build.type);
});
/** The names seated in the berths (index-aligned with the berths model) — the instrument's prop. */
const ownerNames = computed((): Array<string> => {
  return colonyBerthsOf(props.colony).map((berth) => ownerNameAt(berth.index));
});
const owners = computed((): Array<{color: Color, count: number, name: string}> => {
  return colonyOwnerCounts(props.colony).map((owner) => {
    const player = props.players.find((p) => p.color === owner.color);
    return {...owner, name: player !== undefined ? participantDisplayName(player) : owner.color};
  });
});
/**
 * THE ARITHMETIC WORTH DRAWING. A single seat needs none — the rate IS the
 * payout, and «1 ×» is noise. It appears only where the number genuinely
 * differs from the rate, and it belongs to ONE holder: the viewer when
 * they stand here (it is their bonus), otherwise the largest holder (the
 * one whose stake the scene has to explain).
 */
const bonusMath = computed((): {color: Color, count: number, total: number} | undefined => {
  const mine = props.viewerColor === undefined ?
    undefined :
    owners.value.find((o) => o.color === props.viewerColor);
  const subject = mine ?? [...owners.value].sort((a, b) => b.count - a.count)[0];
  if (subject === undefined || subject.count < 2 || focusedBonusQty.value <= 0) {
    return undefined;
  }
  return {color: subject.color, count: subject.count, total: subject.count * focusedBonusQty.value};
});
const visitorLine = computed((): string => {
  const visitor = props.colony.visitor;
  if (visitor === undefined) {
    return '';
  }
  if (visitor === props.viewerColor) {
    return translateText('Your trade fleet is currently here');
  }
  const player = props.players.find((p) => p.color === visitor);
  if (player !== undefined) {
    return translateTextWithParams('Trade fleet of ${0} is currently here', [participantDisplayName(player)]);
  }
  return translateText('Trade fleet currently here');
});
/**
 * THE CONFIGURATION IS PINNED — this stage is past its own commit and the
 * working area is a RECEIPT, not a form. One flag, three sources (see
 * `HeldView`): after the boundary the options, the disabled paths and the
 * preview all come from the snapshot, so a NEXT trade offered in the very
 * response that answered this one can never re-light the panel.
 */
const configPinned = computed((): boolean => {
  return pinnedConfig.value !== undefined;
});
/** The «Pay trade fee» options the stage PRESENTS (pinned past commit). */
const presentedOptions = computed((): ReadonlyArray<SelectOptionModel> => {
  return pinnedConfig.value?.options ?? props.options;
});
/** …and the refused ones. */
const presentedDisabled = computed((): NonNullable<OrOptionsModel['disabledOptions']> => {
  return pinnedConfig.value?.disabledOptions ?? props.disabledOptions;
});
/**
 * The trade/build preview the stage PRESENTS. Pinned past the commit, so
 * the reward package, the step list and every «current → resulting» keep
 * describing the move that was made here — never the next one the server
 * has already offered.
 */
const presentedPreview = computed((): ColonyTradePreviewModel | undefined => {
  return pinnedConfig.value !== undefined ? pinnedConfig.value.preview : props.preview;
});
// THE ROW MODEL IS SHARED (`tradePayModel.ts`) — the fleet-dock stage reads
// the same one, so a payment path can never be drawn two ways.
const payEntries = computed((): Array<PayEntry> => {
  return tradePayEntries(presentedOptions.value, textOf, payIconClass);
});
const disabledEntries = computed((): Array<{title: string, iconClass: string, reason: string}> => {
  return tradePayDisabledEntries(presentedDisabled.value, textOf, payIconClass);
});
/** The pay row under the cursor (the server's option index), `-1` while the cursor is elsewhere. */
const focusedPayIndex = computed((): number => {
  return sub.value === undefined && focused.value?.zone === 'pay' ? focused.value.index : -1;
});
/** The chosen flexible family's draft as the row prints it («⚡2 + 🔩1»). */
const payRowMix = computed((): {energy: number, steel: number} | undefined => {
  const mix = energyMixInfo.value;
  return mix === undefined ? undefined : {energy: (mix.cost ?? 0) - tradeSteelMix.value, steel: tradeSteelMix.value};
});
/**
 * THE PATHS THE PLAYER CAN ACTUALLY TAKE.
 *
 * With the fee fixed by the entry there is exactly one, and the rest are
 * not choices at all — a card action walked in through THIS path and
 * cannot switch. A dimmed list of four would be a menu whose every other
 * item refuses the press; the header already says where the trade came
 * from, and that is the whole explanation the player needs.
 *
 * The original index rides along: `payIdx`, the focus ring and the submit
 * all speak the SERVER's option order, and a filtered list must never
 * renumber it.
 */
const visiblePayEntries = computed((): Array<PayEntry & {index: number}> => {
  // PAST THE COMMIT there is no list at all — the chosen path alone stands
  // as the receipt (the held row below the loop). A menu of alternatives
  // over a move that has already been made is an offer the player cannot
  // take, and — when the server has already re-offered the trade — one
  // whose numbers describe a DIFFERENT transaction.
  return visibleTradePayRows(payEntries.value, lockedPayIdx.value, configPinned.value);
});
/** …and a REFUSED path is equally irrelevant once the fee is fixed. */
const visibleDisabledEntries = computed((): Array<{title: string, iconClass: string, reason: string}> => {
  return [...visibleTradePayDisabled(disabledEntries.value, lockedPayIdx.value, configPinned.value)];
});
/**
 * THE FEE IS FIXED — this trade was entered from a card's own action, so
 * its payment path is the entry, not a decision. `-1` = the ordinary
 * «Колонии» entry, where every path is the player's to pick.
 *
 * Resolved from the option's `metadata.card` (a card's door) or
 * `metadata.party` (the Unity party action's door), never its label.
 */
const lockedPayIdx = computed((): number => {
  return lockedTradePaymentIndex(presentedOptions.value, cardColonyTradeCard(), partyColonyTradeParty());
});
const isMcSelected = computed((): boolean => {
  return presentedOptions.value[payIdx.value]?.metadata?.icon === 'megacredits';
});
/** The energy payment family is the chosen path (Delta Works mix applies). */
const isEnergySelected = computed((): boolean => {
  return presentedOptions.value[payIdx.value]?.metadata?.icon === 'energy';
});
/** The live Delta Works mix of the energy fee, or undefined without one. */
const energyMixInfo = computed((): ColonyTradePreviewModel['energyMix'] => {
  const mix = presentedPreview.value?.energyMix;
  if (mix === undefined || !isEnergySelected.value || !tradeConfigLive.value) {
    return undefined;
  }
  return mix;
});
/** The substitution is live in THIS trade (server capability — present iff
 *  Delta Works widens the family), regardless of which row is chosen:
 *  what puts the ⚡/🔩 pair on the family row BEFORE any selection. */
const energyMixLive = computed((): boolean => {
  return tradeConfigLive.value && presentedPreview.value?.energyMix !== undefined;
});
/** The energy family's own option index (metadata-keyed, never a title). */
const energyEntryIdx = computed((): number => {
  return presentedOptions.value.findIndex((o) => o.metadata?.icon === 'energy');
});
/** The EFFECTIVE steel share — THE canonical draft value: the dialed
 *  preference clamped by the ONE shared rule to the SERVER's own bounds
 *  (energy-first by default — preference 0 is the bare deficit). The
 *  family row, the composition panel, the right «ОПЛАТА» summary and the
 *  submitted batch all read THIS number. */
const tradeSteelMix = computed((): number => {
  const mix = energyMixInfo.value;
  if (mix === undefined) {
    return 0;
  }
  return clampEnergyMixSteel(steelMixPreference.value, mix);
});
const tradeMixAdjustable = computed((): boolean => {
  const mix = energyMixInfo.value;
  return mix !== undefined && mix.maxSteel > mix.minSteel;
});
/** The whole energy-family fee as the SHARED PaymentView — the same rows /
 *  captions / verdict grammar the card-play selector renders. */
const tradeMixView = computed((): PaymentView => {
  const mix = energyMixInfo.value;
  if (mix === undefined) {
    return buildEnergyMixView({cost: 0, energyAvailable: 0, steelAvailable: 0, minSteel: 0, maxSteel: 0, steelUsed: 0});
  }
  return buildEnergyMixView({
    cost: mix.cost,
    energyAvailable: mix.energyAvailable,
    steelAvailable: mix.steelAvailable,
    minSteel: mix.minSteel,
    maxSteel: mix.maxSteel,
    steelUsed: tradeSteelMix.value,
  });
});
const tradeConfigLive = computed((): boolean => {
  return props.intent === 'trade' && presentAvailable.value;
});
/** A BUILD whose placement bonus asks something (Titan: «положи 3
 *  аэростата на карту») composes on this stage too — same rows, same
 *  picker, same batch: the prompt must never arrive after the cube. */
const buildConfigLive = computed((): boolean => {
  return props.intent === 'build' && presentAvailable.value;
});
/** Either act is composing decisions on this stage right now. */
const configLive = computed((): boolean => {
  return tradeConfigLive.value || buildConfigLive.value;
});
/** This act asks the player something before it can be committed. */
const hasDecisions = computed((): boolean => {
  return stepRows.value.length > 0;
});
const steps = computed((): Array<TradeStep> => {
  if (tradeConfigLive.value) {
    return tradeSteps(presentedPreview.value, isMcSelected.value, isEnergySelected.value);
  }
  return buildConfigLive.value ? buildSteps(presentedPreview.value) : [];
});
const stepKeys = computed((): Array<string> => {
  let target = 0;
  return steps.value.map((step) => {
    if (step.kind === 'payment') {
      return 'payment';
    }
    if (step.kind === 'energyMix') {
      return 'energyMix';
    }
    if (step.kind === 'trackChoice') {
      return 'track';
    }
    if (step.kind === 'venusBonus') {
      return 'venus';
    }
    return `target:${target++}`;
  });
});
/** The Venus bonus step's own prompt (the server's — `ColonyTradeFollowUpModel` `venusBonus`), when the trade earns one. */
const venusStepInput = computed((): PlayerInputModel | undefined => {
  const step = steps.value.find((s) => s.kind === 'venusBonus');
  return step?.kind === 'venusBonus' ? step.input : undefined;
});
/** The stock the trade's fee (and its printed loss) LEFT — the bonus lands on that: «80 → 81» stood beside «ОПЛАТА −9 · 80 → 71». */
const venusStock = computed((): Partial<Record<string, number>> => {
  const stock = Object.fromEntries(VENUS_SPREAD_LANES.map((key) => [key, receiptBase.value.stocks[key] ?? 0]));
  return stockAfterPrice(stock, priceWithCosts({}, outcome.value.cost));
});
/** THE INNER STEP'S BAR (P89 · EM) — mirrored to the shell's trade bar while the step stands. */
const venusBar = computed((): ReadonlyArray<VenusInnerCommand> => {
  const meta = venusBonusMetaOf(venusStepInput.value);
  return sub.value !== 'venus' || meta === undefined ? [] : venusInnerFootHints(venusInnerBar(meta, venusParts.value, venusFocus.value));
});
const stepRows = computed((): Array<StepRow> => {
  return steps.value.flatMap((step, i): Array<StepRow> => {
    const key = stepKeys.value[i];
    if (step.kind === 'payment') {
      return [{key, kind: 'payment' as const, label: 'Payment', iconClass: ''}];
    }
    // The Delta Works mix is answered IN the energy pay row (its dial +
    // summary live there) — never a second decision row, so an always-valid
    // default costs the player no extra focus stop.
    if (step.kind === 'energyMix') {
      return [];
    }
    if (step.kind === 'trackChoice') {
      return [{key, kind: 'trackChoice' as const, label: 'Colony track', iconClass: ''}];
    }
    // THE VENUS BONUS (P89 · EL / EM): ONE row — the 30 % wild, its card and the spread are answered inside it.
    if (step.kind === 'venusBonus') {
      return [{key, kind: 'venusBonus' as const, label: 'Venus bonus', iconClass: ''}];
    }
    return [{
      key,
      kind: 'cardTarget' as const,
      label: step.role === 'tradeReward' ?
        'Trade reward target' :
        (step.role === 'buildBonus' ? 'Build bonus target' : 'Owner bonus target'),
      iconClass: resourceIconClass(step.resource),
      step,
    }];
  });
});
const focusables = computed((): Array<Focusable> => {
  // A RECEIPT HAS NO CURSOR STOPS. Past the commit the rows still render
  // (the decision stays readable) but nothing on them can be pressed —
  // the move is made, and a focus ring travelling over it would advertise
  // an edit that does not exist.
  if (!configLive.value || configPinned.value) {
    return [];
  }
  // A BUILD has no payment paths — only its decisions are cursor stops.
  if (buildConfigLive.value) {
    return stepRows.value.map((_, index) => ({zone: 'step' as const, index}));
  }
  // A LOCKED fee is not a choice, so it is not a cursor stop: the entry
  // came through the card that pays, and «выбрать другой способ» would be
  // a control that refuses every press. The rows still RENDER (the player
  // sees the whole structure of the trade) — they just cannot be reached.
  const out: Array<Focusable> = lockedPayIdx.value >= 0 ?
    [] : payEntries.value.map((_, i) => ({zone: 'pay' as const, index: i}));
  stepRows.value.forEach((_, i) => out.push({zone: 'step', index: i}));
  return out;
});
const focused = computed((): Focusable | undefined => {
  return focusables.value[focusIdx.value];
});
const trackStep = computed((): Extract<TradeStep, {kind: 'trackChoice'}> | undefined => {
  const step = steps.value.find((s) => s.kind === 'trackChoice');
  return step?.kind === 'trackChoice' ? step : undefined;
});
const trackOptions = computed((): Array<{steps: number, position: number, quantity: number, levy: boolean, title: string}> => {
  const step = trackStep.value;
  const current = presentedPreview.value?.track.current ?? 0;
  if (step === undefined) {
    return [];
  }
  const options: Array<{steps: number, position: number, quantity: number, levy: boolean, title: string}> = [];
  // Down to the plan's FLOOR: below it the colony refuses this player its
  // income (the Redux Pluto's data with no holder) — the server lists those
  // steps disabled, and «don't increase» exists only when 0 is legal — as
  // the list's DECLINE (RT + the plate, `trackDecline`), never a row.
  for (let n = step.steps; n >= Math.max(step.minSteps, 1); n--) {
    const position = Math.min(current + n, metadata.value.trade.quantity.length - 1);
    options.push({
      steps: n,
      position,
      quantity: rewardAtPosition(metadata.value, position).quantity,
      levy: rewardAtPosition(metadata.value, position).type === ColonyBenefit.LOSE_RESOURCES,
      title: n > 0 ?
        translateTextWithParams('Increase colony track ${0} step(s)', [String(n)]) :
        translateText('Don\'t increase colony track'),
    });
  }
  return options;
});
/** «Don't increase» — the optional advance's refusal as a button (RT), when 0 steps is legal; '' = none. */
const trackDecline = computed((): string => {
  const step = trackStep.value;
  return step !== undefined && step.minSteps === 0 ? 'Don\'t increase colony track' : '';
});
const trackSummary = computed((): string => {
  const chosen = captures.value['track'];
  if (typeof chosen !== 'number') {
    return '';
  }
  return chosen > 0 ?
    translateTextWithParams('Advance ${0} step(s)', [String(chosen)]) :
    translateText('Don\'t increase colony track');
});
const activeTargetStep = computed((): Extract<TradeStep, {kind: 'cardTarget'}> | undefined => {
  const focusedNow = focused.value;
  if (focusedNow?.zone !== 'step') {
    return undefined;
  }
  const row = stepRows.value[focusedNow.index];
  return row?.kind === 'cardTarget' ? row.step : undefined;
});
const activeTargetKey = computed((): string => {
  const focusedNow = focused.value;
  return focusedNow?.zone === 'step' ? (stepRows.value[focusedNow.index]?.key ?? '') : '';
});
const targetSubTitle = computed((): string => {
  const step = activeTargetStep.value;
  if (step === undefined) {
    return '';
  }
  return textOf(step.pick.title) || translateText('Choose the receiving card');
});
/**
 * THE SHARED SELECTOR'S MODEL for the focused card-target step — the same
 * pure model the blue-action and play composers build, translated from the
 * trade preview's own shapes (`buildColonyTradeTargetModel`). No
 * `sourceCardName`: the hero of this stage is the PLANET, so every
 * candidate renders as its own physical face and the «ЭТА КАРТА» proxy
 * never appears here.
 */
const targetStepModel = computed((): PlayedTargetModel | undefined => {
  const step = activeTargetStep.value;
  if (step === undefined || props.viewerColor === undefined) {
    return undefined;
  }
  return buildColonyTradeTargetModel({
    step,
    ask: targetSubTitle.value,
    players: props.players,
    viewerColor: props.viewerColor,
    typeOf: (name) => getCard(name)?.type,
    resourceOf: (name) => getCard(name)?.resourceType,
  });
});
const targetLockedCard = computed((): string => {
  const captured = captures.value[activeTargetKey.value];
  return typeof captured === 'string' ? captured : '';
});
/**
 * THE PRESENTED SCENE IS UP — the chosen host card(s) own the working
 * area while the reward physically arrives. It stands from the commit
 * (the fleet is still flying — the player reads WHERE the reward will
 * land) and yields the moment a CARD payout takes the area over
 * (`workingAreaYielded` — the covers' scene outranks it).
 */
/**
 * The act whose wave is in the air on THIS colony's trade — the receiving card it pays stands forward
 * (the transaction's own beat: the income wave, then the bonus wave; '' between and after).
 */
const cardlandActiveRole = computed((): ColonyTradeFollowUpRole | '' => {
  const t = colonyTradeState;
  if (!t.active || t.colonyName !== props.colony.name) {
    return '';
  }
  return t.beat === 'income' ? 'tradeReward' : t.beat === 'bonus' ? 'colonyBonus' : '';
});
const cardlandVisible = computed((): boolean => {
  // The snapshot IS the proof of «past the commit» (it is taken at the
  // boundary and cleared at the release), so this must NOT re-ask
  // `pastCommit`: that term drops when the transaction ends, which for a
  // BUILD is several hundred ms before its floaters land — the card
  // vanished from under its own reward.
  return presentedTargets.value.length > 0 && !workingAreaYielded.value;
});
/**
 * …BUT THE MARKER GOES FIRST. A trade that advances its track before it pays (the Unity action, Trading Colony) reads its
 * reward at the cell the step ENDS on: from the press that promised the step until the marker stands there the working
 * area is the track's, and the card that receives waits its turn unseen — it surfaces with the wave that pays it
 * (`runColonyTradeRewards`). It used to take the area at the press, and the marker walked under it: no standing track, a
 * marker at its new cell at once (E2E 2026-12-25, `scale:colony-track-glide`, on every attempt).
 */
const cardlandWaits = computed((): boolean => {
  const t = colonyTradeState;
  return t.active && t.colonyName === props.colony.name && (colonyTrackAdvancing() || t.phase === 'armed' && stepPromised.value);
});
/**
 * …and while it is ON STAGE AT ALL it BLOCKS the closing beat: the track is
 * drawn under it, and a marker gliding under a standing scene is the same
 * fault the payout pose already guards (`stageBusy`).
 *
 * ⚠️ THE DEPARTURE COUNTS. This used to drop on `cardlandReleased`, i.e.
 * on the frame the card only BEGAN to leave — so the working area faded
 * back through the departing card and the glide started inside that
 * crossfade. The hold ends when the card is GONE (its leave clears
 * `presentedTargets`), which is what makes the hand-back a sequence.
 */
const cardlandHolds = computed((): boolean => {
  return cardlandVisible.value;
});
/**
 * THE ONE «working area is busy» fact the conclusion waits on — the card
 * payout standing in the outcome zone OR the presented-target scene. The
 * closing track glide may start only once BOTH have receded (published
 * through `setColonyStageYielded`, with the pose's own return dwell).
 */
const stageBusy = computed((): boolean => {
  // (…OR THE STAGE ITSELF IS AWAY, receded under a full-stage step: the resolution's discard, the vote on a trade's
  // delegates. The vote's answer is what commits the reset, so the marker set out for home under the vote's own cubes —
  // over a track nobody could see.)
  return workingAreaYielded.value || cardlandHolds.value || props.receded;
});
/**
 * The card-resource DESTINATIONS of this configuration — the picked
 * targets AND the single-candidate AUTO ones the server applies without a
 * prompt, merged per physical card.
 *
 * ONE derivation feeds THREE consumers (the summary rail's «На карту(ы):»
 * list, the transfer flight's `targets`, and the presented resolution
 * scene), so what the player is shown, what the chip flies onto and what
 * the batch answers can never be three different answers.
 */
/** What the preview says beside the reward itself — the one reading of the trade's and of the build's notices. */
const notices = computed(() => {
  return tradeConfigLive.value ? tradeNotices(presentedPreview.value) : (buildConfigLive.value ? buildNotices(presentedPreview.value) : []);
});
const cardDestinations = computed((): {targets: ColonyTradeTargets, presented: ReadonlyArray<ColonyTradePresentedTarget>} => {
  return colonyTradeCardDestinations({
    steps: steps.value,
    stepKeys: stepKeys.value,
    captures: captures.value,
    notices: notices.value,
    resourceOf: (name) => getCard(name)?.resourceType,
    beforeOf: (name) => receiptBase.value.cardResources[name] ?? 0,
  });
});
/** A reward chip of this payout is still in the air. */
const chipsInFlight = computed((): boolean => {
  return transferState.flights.length > 0 || transferState.runActive;
});
/** Every presented card has received its full landing tally. */
const cardlandAllLanded = computed((): boolean => {
  return presentedTargets.value.length > 0 &&
    presentedTargets.value.every((t) => landedOf(t) >= t.amount);
});
const paymentStep = computed((): Extract<TradeStep, {kind: 'payment'}> | undefined => {
  const step = steps.value.find((s) => s.kind === 'payment');
  return step?.kind === 'payment' ? step : undefined;
});
const payLanes = computed((): ReadonlyArray<PaymentLane> => {
  const step = paymentStep.value;
  const player = props.thisPlayer;
  return step === undefined || player === undefined ? [] : paymentLanes(step.model, player);
});
const paymentView = computed((): PaymentView | undefined => {
  const step = paymentStep.value;
  const player = props.thisPlayer;
  if (step === undefined || player === undefined) {
    return undefined;
  }
  return buildPaymentView({
    cost: step.model.amount,
    lanes: payLanes.value,
    counts: paymentCounts.value,
    mcAvailable: megacreditsAvailable(player),
  });
});
const payFocusUnit = computed((): string | undefined => {
  const v = paymentView.value;
  return v === undefined || sub.value !== 'lanes' ? undefined : editableRows(v)[subIdx.value]?.unit;
});
const paymentSummary = computed((): string => {
  const view = paymentView.value;
  if (view === undefined) {
    return '';
  }
  const parts: Array<string> = [];
  for (const row of view.rows) {
    if (row.auto) {
      continue;
    }
    if (row.used > 0) {
      parts.push(`${row.used} ${translateText(row.labelKey)}`);
    }
  }
  const mc = view.rows.find((r) => r.auto)?.used ?? 0;
  if (mc > 0 || parts.length === 0) {
    parts.push(`${mc} M€`);
  }
  return parts.join(' + ');
});
const rewardPosition = computed((): number => {
  const track = presentedPreview.value?.track;
  const chosen = captures.value['track'];
  if (typeof chosen === 'number') {
    const current = track?.current ?? props.colony.trackPosition;
    return Math.min(current + chosen, metadata.value.trade.quantity.length - 1);
  }
  // A preview asked for ANOTHER path's reach is not this one's: the stage's
  // own mirror of the plan stands in until the re-ask lands.
  if (track !== undefined && (pinnedConfig.value !== undefined || props.pathOffset === chosenPathOffset.value)) {
    return track.effective;
  }
  return effectivePosition.value;
});
const ownColonyCount = computed((): number => {
  if (props.viewerColor === undefined) {
    return 0;
  }
  return props.colony.colonies.filter((c) => c === props.viewerColor).length;
});
/**
 * The ACTUAL payment parts of the chosen path — THE one place the right
 * «ОПЛАТА» summary, its `current → resulting` pairs and the running-stock
 * sequence read the fee from. For the energy family under Delta Works the
 * parts come from the CANONICAL mix draft (`tradeSteelMix`), so a dial
 * press updates the row, the composition panel and this summary in the
 * same reactive flush — an energy-first «−3» over a dialed mix was the
 * stale-summary bug this computed exists to kill.
 */
const outcomePayments = computed((): Array<{icon: string, amount: number, resource?: {current: number, resulting: number}}> => {
  if (!tradeConfigLive.value) {
    return [];
  }
  const mix = energyMixInfo.value;
  if (mix !== undefined) {
    const steel = tradeSteelMix.value;
    const energy = Math.max(0, mix.cost - steel);
    const parts: Array<{icon: string, amount: number}> = [];
    if (energy > 0) {
      parts.push({icon: 'energy', amount: energy});
    }
    if (steel > 0) {
      parts.push({icon: 'steel', amount: steel});
    }
    return parts;
  }
  const meta = presentedOptions.value[payIdx.value]?.metadata;
  return meta?.icon !== undefined && meta.amount !== undefined ?
    // `resource` rides along: for a CARD-paid fee it is the ONLY source of
    // the before → after (the viewer's rail has no floaters on it).
    [{icon: meta.icon, amount: meta.amount, resource: meta.resource}] :
    [];
});
/**
 * The base every `current → resulting` of the outcome reads — the live
 * models before the commit, the boundary snapshot after it (see
 * `HeldView.receipt`).
 */
const receiptBase = computed((): TradeReceiptBase => {
  return pinnedConfig.value?.receipt ?? tradeReceiptBaseOf(props.thisPlayer, props.players);
});
const buildPrice = computed((): StockPrice => {
  return (pinnedConfig.value !== undefined ? pinnedConfig.value.buildPrice : props.duePrice) ?? {};
});
/** The build's payment, a row per stock it is taken from — from the stocks as the player pressed. */
const buildPayRows = computed(() => Object.entries(buildPrice.value).flatMap(([icon, amount]) => amount === undefined || amount <= 0 ? [] :
  [{icon, amount, iconClass: payIconClass(icon), now: receiptBase.value.stocks[icon]}]));
/** The berth's bonus over a pool of the viewer's, «now → then» — counted from what the price has left of it. */
const buildReading = computed((): {icon: string, now: number, then: number, production: boolean, chained: boolean} | undefined => {
  const {type, quantity, resource} = buildBenefitAt(metadata.value, nextBuildSlot.value);
  const production = type === ColonyBenefit.GAIN_PRODUCTION;
  if (resource === undefined || (!production && type !== ColonyBenefit.GAIN_RESOURCES)) {
    return undefined;
  }
  const base = (production ? receiptBase.value.production : receiptBase.value.stocks)[resource];
  // (A card not yet paid takes its titanium with this very press: «1 → 4» on Triton stood over a stock that came to 3.)
  const card = production ? 0 : (pinnedConfig.value !== undefined ? pinnedConfig.value.cardPrice : props.cardPrice)?.[resource] ?? 0;
  const now = base === undefined ? undefined : production ? base : base - (buildPrice.value[resource] ?? 0) - card;
  return now === undefined ? undefined : {icon: resource, now, then: now + quantity, production, chained: card > 0};
});
const outcome = computed((): {cost: Array<TradeOutcomeChip>, gains: Array<TradeOutcomeChip>} => {
  return tradeOutcome({
    metadata: metadata.value,
    rewardPosition: rewardPosition.value,
    payments: outcomePayments.value,
    ownColonyCount: ownColonyCount.value,
    flatBonuses: presentedPreview.value?.flatBonuses,
    scaleRating: presentedPreview.value?.scaleRating,
    stocks: receiptBase.value.stocks,
    production: receiptBase.value.production,
  });
});
/**
 * THE REWARD PACKAGE the summary rail renders — «ВАШ ИТОГ» / «СОСТАВ
 * НАГРАДЫ» / «ДРУГИМ ИГРОКАМ», all three from the ONE pure derivation
 * every colony surface shares (`colonyRewardPackage`).
 */
const rewardPackage = computed((): ColonyRewardPackage => {
  return colonyRewardPackage({
    gains: outcome.value.gains,
    metadata: metadata.value,
    colony: props.colony,
    viewer: props.viewerColor,
  });
});
/** The other owners' rows with their display names resolved. */
const otherOwnerRows = computed((): Array<RewardOtherRow & {name: string}> => {
  return rewardPackage.value.others.map((row) => {
    const player = props.players.find((p) => p.color === row.color);
    return {...row, name: player !== undefined ? participantDisplayName(player) : row.color};
  });
});
/**
 * WHERE THE CARD-RESOURCE TOTAL LANDS — one row per PHYSICAL CARD.
 *
 * The SAME derivation the flight and the landing scene read
 * (`cardDestinations`): merged per card (an income and a bonus aimed at
 * one card add up instead of printing it twice) and including the
 * single-candidate AUTO targets the server applies without asking. A
 * second, step-by-step derivation here is exactly what printed «Карта
 * ветров 0 → 1» twice under one «+2».
 */
const cardTargetLines = computed((): Array<{card: string, before: number, after: number, iconClass: string, only: boolean}> => {
  return cardDestinations.value.presented.map((t) => ({
    card: t.card,
    only: autoTargets.value.has(t.card),
    before: t.before,
    after: t.before + t.amount,
    iconClass: t.icon !== '' ? rewardIconClass(t.icon) : '',
  }));
});
const resourceLost = computed((): boolean => {
  // Read at the position the trade will PAY — the Redux Pluto's data
  // positions can be lost, its card positions cannot.
  return benefitResourceLost(rewardAtPosition(metadata.value, rewardPosition.value).type);
});
/** The cards the server aims a reward at by itself — the one eligible card of its kind. */
const autoTargets = computed((): ReadonlySet<string> => {
  return new Set(notices.value.flatMap((n) => (n.kind === 'autoTarget' ? [n.card] : [])));
});
const noticeRows = computed((): Array<NoticeRow> => {
  const rows: Array<NoticeRow> = [];
  for (const notice of notices.value) {
    if (notice.kind === 'autoTarget') {
      // (The outcome's own row names it with its «before → after» and the mark: said again under «ALSO», one animal
      //  read as a second one.)
      if (cardTargetLines.value.some((line) => line.card === notice.card)) {
        continue;
      }
      rows.push({
        tone: 'info',
        iconClass: resourceIconClass(notice.resource),
        text: translateTextWithParams('+${0} to ${1} (the only eligible card)', [String(notice.amount), translateText(notice.card)]),
      });
    } else if (notice.kind === 'afterConfirm') {
      // (Two settlements ask the same question twice: ONE line and its count, never the sentence printed again.)
      const text = translateText(notice.note);
      const times = notices.value.filter((n) => n.kind === 'afterConfirm' && n.note === notice.note).length;
      const line = times > 1 ? `${text} ×${times}` : text;
      if (!rows.some((row) => row.text === line)) {
        rows.push({tone: 'info', iconClass: '', text: line});
      }
    }
  }
  for (const resource of lostResourceNotices(notices.value, resourceLost.value)) {
    rows.push({tone: 'warn', iconClass: resourceIconClass(resource), text: translateText('No eligible card — this resource is not added.')});
  }
  return rows;
});
const canConfirm = computed((): boolean => {
  // A COMMITTED MOVE IS NOT CONFIRMABLE. `actionAvailable` is the LIVE
  // prop, and a door that keeps the player's action (a card-action trade)
  // is re-offered the trade in the very response that answered it — the
  // command bar then advertised «Подтвердить» over a marker still gliding
  // home, for a press `handleIntent` absorbs anyway.
  if (configPinned.value) {
    return false;
  }
  if (!props.actionAvailable) {
    return false;
  }
  if (props.intent === 'pick' || props.intent === 'track') {
    return true;
  }
  if (props.intent === 'build') {
    // A build with a decision (its placement bonus needs a card) is not
    // confirmable until that decision is made — the whole point of
    // pre-collecting it. A build with none confirms as it always did.
    return steps.value.every((_step, i) => captures.value[stepKeys.value[i]] !== undefined);
  }
  if (props.intent !== 'trade') {
    return false;
  }
  if (paymentView.value !== undefined && !paymentView.value.status.ok) {
    return false;
  }
  return steps.value.every((step, i) => {
    // The M€ payment answers from the live lane counts and the Delta
    // Works mix from the canonical draft — both are captured AT SUBMIT
    // (emitConfirm) and always hold a valid value, so neither is a
    // missing answer. Requiring a capture for the mix kept the trade's
    // confirm dead for as long as the composition choice existed.
    if (step.kind === 'payment' || step.kind === 'energyMix') {
      return true;
    }
    return captures.value[stepKeys.value[i]] !== undefined;
  });
});
/**
 * WHAT A WOULD DO ON THE FOCUSED ROW — the bar's «Выбрать» reads it, and it says exactly what `onConfirmPress` does there
 * (#360 — the TV Monkey on `fz/profile-tv`, run 48519216097, table `party-sanctions`: «A "Select" was offered enabled,
 * pressed and taken 4×, and no press of it moved the picture»). A payment path that is already the chosen one, or a
 * path the trade has locked, moves nothing; a card target with no seat to land on opens no step; a Venus bonus with no
 * prompt opens no inner step.
 */
const focusedRowEditable = computed((): boolean => {
  const focusedNow = focused.value;
  if (focusedNow === undefined) {
    return false;
  }
  if (focusedNow.zone === 'pay') {
    return lockedPayIdx.value < 0 && payIdx.value !== focusedNow.index;
  }
  const row = stepRows.value[focusedNow.index];
  if (row === undefined) {
    return false;
  }
  switch (row.kind) {
  case 'payment':
    return payLanes.value.length > 0;
  case 'trackChoice':
    return true;
  case 'cardTarget':
    return openTradeTargetFocus(targetStepModel.value, targetLockedCard.value) !== undefined;
  case 'venusBonus':
    return venusBonusMetaOf(venusStepInput.value) !== undefined;
  }
});

function ownerNameAt(idx: number): string {
  const color = props.colony.colonies[idx];
  if (color === undefined) {
    return '';
  }
  const player = props.players.find((p) => p.color === color);
  return player !== undefined ? participantDisplayName(player) : color;
}
function benefitResourceLost(type: ColonyBenefit): boolean {
  // The holders of ANY of the tile's kinds (the WARE wildcard included) —
  // the same reading the parliament's «no recipient» note takes.
  const kinds = cardResourceKinds.value;
  if (kinds.length === 0) {
    return false;
  }
  if (type !== ColonyBenefit.ADD_RESOURCES_TO_CARD && type !== ColonyBenefit.ADD_RESOURCES_TO_VENUS_CARD) {
    return false;
  }
  const viewer = props.players.find((p) => p.color === props.viewerColor);
  return !holdsAnyOf(viewer?.tableau ?? [], kinds);
}
function isFocused(zone: 'pay' | 'step', index: number): boolean {
  return sub.value === undefined && focused.value?.zone === zone && focused.value.index === index;
}
function chipIconClass(chip: TradeOutcomeChip): string {
  // `con-task__opt-res` is what SIZES the sprite. A standard-resource class
  // carries a box of its own and happened to survive without it; a
  // card-resource class is only a background-image, so the floater's icon
  // was a 0×0 element — present in the DOM, invisible on screen. Every
  // other icon on this stage goes through `resourceIconClass`; this was the
  // one exception, and it is why the fee row lost its icon.
  return chip.icon !== undefined ? iconClassFor(chip.icon) + ' con-task__opt-res' : '';
}
/** A reward line's sprite — the SAME sizing every icon on this stage gets
 *  (a bare card-resource class is only a background-image: a 0×0 element
 *  without `con-task__opt-res`, which is how the fee row lost its icon). */
function rewardIconClass(icon: string): string {
  return iconClassFor(icon) + ' con-task__opt-res';
}
/**
 * WHO PAYS this part, in words: the colony's own track, the viewer's
 * settlements (with the multiplier that makes «2 колонии × 1 карта» read
 * as one line), or a card that pays on every trade.
 */
function sourceRowLabel(row: RewardSourceRow): string {
  if (row.kind === 'card') {
    return translateText(row.card ?? 'Card effect');
  }
  if (row.kind === 'ownColony') {
    return translateTextWithParams('Your colony ×${0}', [String(row.count)]);
  }
  // A COMPOSITE income has two track rows — the part paid on every trade and
  // the part the marker's position decides — and «Торговый трек» twice said
  // nothing about which was which. The pair is named only where both exist;
  // a plain colony keeps the one established label.
  const composite = rewardPackage.value.sources.some((s) => s.kind === 'trackFixed');
  if (row.kind === 'trackFixed') {
    return translateText('Every trade');
  }
  return translateText(composite ? 'Under the marker' : 'Trade track');
}
function resourceKey(resource: string | undefined): string | undefined {
  return resource?.toString().toLowerCase().replace(/ /g, '-');
}
function resourceIconClass(resource: string | undefined): string {
  const key = resourceKey(resource);
  return key !== undefined ? iconClassFor(key) + ' con-task__opt-res' : '';
}
function tradeBenefitAt(position: number): {type: ColonyBenefit, quantity: ReadonlyArray<number>, resource?: unknown} {
  const income = tradeBenefitAtOf(metadata.value, position);
  return {type: income.type, quantity: metadata.value.trade.quantity, resource: income.resource};
}
function targetImpact(row: StepRow): string {
  const step = row.step;
  if (step === undefined) {
    return '';
  }
  const captured = captures.value[row.key];
  const name = typeof captured === 'string' ? captured : undefined;
  const card = step.pick.cards.find((c) => c.name === name);
  if (card === undefined) {
    return '';
  }
  const before = card.resources ?? 0;
  return `${before} → ${before + step.amount}`;
}
/**
 * PIN THE FEE to the entry's own path. Called wherever `payIdx` could
 * otherwise drift (mount, a new colony, a fresh option list): the entry
 * IS the payment, so the selection is not seeded — it is fixed.
 */
function syncLockedPayment(): void {
  if (lockedPayIdx.value >= 0) {
    payIdx.value = lockedPayIdx.value;
  }
}
function seedPaymentDefault(): void {
  const step = paymentStep.value;
  const player = props.thisPlayer;
  if (step === undefined || player === undefined) {
    paymentCounts.value = {};
    return;
  }
  const lanes = paymentLanes(step.model, player);
  paymentCounts.value = initialCounts(step.model.amount, lanes, megacreditsAvailable(player));
}
/** The stage names its crumb tail (rule 5 — never a header of its own).
 *  Reads the PRESENTED availability, so the tail cannot re-title itself
 *  «Осмотр» while a committed action is still resolving on the stage. */
function publishStageName(): void {
  // The target step is one level DEEPER in the same flow — only the tail
  // advances («…› ТОРГОВЛЯ» → «…› ЦЕЛЬ НАГРАДЫ»), and B walks it back.
  if (sub.value === 'targets') {
    setColonyFocusStage('Reward target');
    return;
  }
  // …and so is the Venus bonus's INNER step («…› ТОРГОВЛЯ» → «…› БОНУС ВЕНЕРЫ», P89 · EM).
  if (sub.value === 'venus') {
    setColonyFocusStage(venusInnerStageKey(venusFocus.value));
    return;
  }
  // THE CITY ACT names its own stage («… › ЛУНА · ГОРОД»).
  if (props.city !== undefined) {
    setColonyFocusStage(props.city.stageKey);
    return;
  }
  // THE ROSTER ACT names its own stage («ЗАМЕНА» / «ДОБАВЛЕНИЕ» / «СНЯТИЕ») — whichever composition it wears.
  if (props.roster !== undefined) {
    setColonyFocusStage(props.roster.stageKey);
    return;
  }
  if (props.intent === 'build') {
    setColonyFocusStage(presentAvailable.value ? 'Construction' : 'Inspection');
    return;
  }
  if (props.intent === 'pick') {
    setColonyFocusStage('Selection');
    return;
  }
  // A CHOSEN TRACK's stage — «… › ЛУНА · ТРЕК» (the host folds the colony and the stage into one tail).
  if (props.intent === 'track') {
    setColonyFocusStage('Track');
    return;
  }
  if (props.intent === 'bonus') {
    // The stage the player is on is the BONUS itself; the payout's own
    // surface renames the tail as it advances («ДОБОР КАРТ», «СБРОС КАРТЫ»)
    // exactly as it does inside a trade.
    setColonyFocusStage('Owner bonus');
    return;
  }
  setColonyFocusStage(props.intent === 'trade' && presentAvailable.value ? 'Trading' : 'Inspection');
}
function syncUiMirror(): void {
  consoleColoniesUi.composerSub = sub.value === undefined ?
    '' :
    (sub.value === 'lanes' ? 'lanes' :
      (sub.value === 'targets' ? 'targets' :
        (sub.value === 'mix' ? 'mix' : (sub.value === 'venus' ? 'venus' : 'list'))));
  consoleColoniesUi.composerDecline = sub.value === 'track' ? trackDecline.value : '';
  consoleColoniesUi.composerReady = canConfirm.value;
  consoleColoniesUi.composerEditable = configLive.value && focusedRowEditable.value;
  // The BAR follows the act's real grammar: a build that composes gets the
  // trade's two verbs (A opens the decision, X builds) instead of the bare
  // «A Построить», which would silently commit an unanswered decision.
  consoleColoniesUi.composerDecisions = hasDecisions.value;
  // «X will open the composition step, not commit» — what relabels the
  // Configure bar's confirm to «Продолжить к оплате». True exactly while
  // the server model admits several mixes and no commit is in flight.
  consoleColoniesUi.composerMixAdjustable =
    tradeMixAdjustable.value && heldView.value === undefined;
  consoleColoniesUi.forecastAvailable = forecastCanOpen.value;
  consoleColoniesUi.forecastOpen = fxOpen.value;
}
/** The shell routes every intent here while the stage is open. */
function handleIntent(intent: GamepadIntent): void {
  // The resolution — or a commit still on the wire (`heldView`) — owns
  // the moment: input is ABSORBED, so a double submit is impossible by
  // construction (the workspace-flow 'none' verb).
  if (resolving.value || heldView.value !== undefined) {
    return;
  }
  // THE «ЭФФЕКТЫ» LAYER owns the pad while it is open; R3 at the setup level opens it (PL-066).
  if (fxOpen.value) {
    onForecastIntent(intent);
    return;
  }
  if (intent.kind === 'press' && intent.button === 'stickR') {
    openForecastLayer();
    return;
  }
  if (intent.kind === 'nav') {
    onNav(intent.dir);
    return;
  }
  const action = consoleActionOf(intent);
  if (action !== undefined) {
    onPress(action);
  }
}
/** R3 / a click on the «⚡ сработает» door — the WORKSPACE DESCEND into the layer (PL-066). */
function openForecastLayer(): void {
  if (!forecastCanOpen.value || fxOpen.value) {
    return;
  }
  pulseCall = pulseForecastDoor((on) => {
    forecastPulse.value = on;
  }, pulseCall);
  openForecastHost('colony', rootEl.value ?? undefined, forecastOwnerColors.value, props.statsView);
}
/** Input while the layer is open: B folds one level (the explorer's dossier first), R3 closes the whole layer. */
function onForecastIntent(intent: GamepadIntent): void {
  forecastHostIntent('colony', intent, forecastLayer.value ?? undefined);
}
function onNav(dir: NavDirection): void {
  if (sub.value === 'lanes') {
    onLanesNav(dir);
    return;
  }
  if (sub.value === 'targets') {
    targetNav(dir);
    return;
  }
  if (sub.value === 'venus') {
    // THE NESTED CARD PICK walks the selector's own boxes (`ConsoleVenusBonusStep.pickNav`).
    if (venusFocus.value.zone === 'pick') {
      venusStep.value?.pickNav(dir as PlayedTargetNavDir);
      return;
    }
    const meta = venusBonusMetaOf(venusStepInput.value);
    if (meta !== undefined) {
      venusFocus.value = venusInnerNav(meta, venusParts.value, venusFocus.value, dir);
    }
    return;
  }
  if (sub.value !== undefined) {
    if (dir === 'up' || dir === 'down') {
      const n = subListLength();
      subIdx.value = Math.min(n - 1, Math.max(0, subIdx.value + (dir === 'down' ? 1 : -1)));
    }
    return;
  }
  if (dir === 'up' || dir === 'down') {
    focusIdx.value = Math.min(focusables.value.length - 1, Math.max(0, focusIdx.value + (dir === 'down' ? 1 : -1)));
    scrollFocusedIntoView();
  }
}
function onLanesNav(dir: NavDirection): void {
  const view = paymentView.value;
  if (view === undefined) {
    return;
  }
  if (dir === 'up' || dir === 'down') {
    subIdx.value = Math.min(payLanes.value.length - 1, Math.max(0, subIdx.value + (dir === 'down' ? 1 : -1)));
    return;
  }
  adjustPayLane(subIdx.value, dir === 'right' ? 1 : -1);
}
function adjustPayLane(idx: number, step: number, toMax = false): void {
  const view = paymentView.value;
  const lane = payLanes.value[idx];
  if (view === undefined || lane === undefined) {
    return;
  }
  const before = paymentCounts.value[lane.unit] ?? 0;
  // AGGREGATE anti-overpay limit (the pure `dialLaneCount`) — «+» and
  // «МАКС.» both count what the other alternatives already pay.
  const next = dialLaneCount(view.cost, lane, payLanes.value, paymentCounts.value, toMax ? 'max' : step);
  if (next === before) {
    return;
  }
  paymentCounts.value = {...paymentCounts.value, [lane.unit]: next};
  payFlashNonce.value += 1;
}
function subListLength(): number {
  if (sub.value === 'track') {
    return trackOptions.value.length;
  }
  return 0;
}
/** One bumper press = one unit of the energy fee moved between energy and
 *  Delta Works steel. The dial lives ONLY on the composition substep —
 *  on Configure the selector is not active, so LB/RB must be inert (a
 *  hidden control is the forbidden shape). */
function adjustTradeMix(delta: number): void {
  if (sub.value !== 'mix' || !tradeMixAdjustable.value) {
    return;
  }
  const mix = energyMixInfo.value;
  if (mix === undefined) {
    return;
  }
  const next = clampEnergyMixSteel(tradeSteelMix.value + delta, mix);
  if (next === tradeSteelMix.value) {
    return;
  }
  steelMixPreference.value = next;
  // Re-keys the one-shot pulse on the steel row — the shared payment
  // acknowledgement, so the panel and the summary move as one beat.
  mixFlashNonce.value += 1;
}
/**
 * CONFIGURE → PAYMENT: every obligatory decision is captured (the same
 * `canConfirm` gate the direct confirm passes) and the server model
 * admits at least two mixes. Nothing is submitted; the focus seat is
 * remembered so B lands back on the family row.
 */
function openMixStep(): void {
  mixReturnFocusIdx.value = focusIdx.value;
  sub.value = 'mix';
}
/** PAYMENT → CONFIGURE: B — colony, track, targets, family and the
 *  dialed draft all intact; the cursor returns where it left. */
function closeMixStep(): void {
  sub.value = undefined;
  focusIdx.value = Math.min(mixReturnFocusIdx.value, Math.max(0, focusables.value.length - 1));
  scrollFocusedIntoView();
}
// ── the Venus bonus, PRE-SELECTED (P89 · EL) ────────────────────────
/** One write for both parts, then the step's ONE answer (`captures.venus`) — or none, which holds the confirm. */
function setVenusParts(parts: VenusBonusParts): void {
  venusParts.value = parts;
  const meta = venusBonusMetaOf(venusStepInput.value);
  const response = meta === undefined ? undefined : venusPreselectResponse(meta, parts);
  const next = {...captures.value};
  if (response === undefined) {
    delete next['venus'];
  } else {
    next['venus'] = response;
  }
  captures.value = next;
}
/** A verb inside the inner step — the pure model decides; a confirm / B come back to the decisions. */
function venusStepPress(verb: 'primary' | 'back' | 'prevSection' | 'nextSection' | 'nextTab'): void {
  const meta = venusBonusMetaOf(venusStepInput.value);
  if (meta === undefined) {
    sub.value = undefined;
    return;
  }
  // THE NESTED CARD PICK: LB/RB turn its page, A answers with the selector's focused card.
  const step = venusStep.value ?? undefined;
  if (venusFocus.value.zone === 'pick' && (verb === 'prevSection' || verb === 'nextSection')) {
    step?.pickTurn(verb === 'nextSection' ? 1 : -1);
    return;
  }
  const picked = venusFocus.value.zone === 'pick' && verb === 'primary' ? step?.pickFocused() : undefined;
  const result = venusInnerPress(meta, venusParts.value, venusFocus.value, verb, picked);
  if (result.parts !== venusParts.value) {
    setVenusParts(result.parts);
  }
  if (result.exit !== undefined) {
    sub.value = undefined;
    return;
  }
  venusFocus.value = venusInnerClamp(meta, result.parts, result.focus);
  publishStageName();
}
/**
 * The cell beat's promise (PL-1437) for the trade's pre-selected bonus — armed at the confirm, WITH the trade's other moves on
 * the rail: its fee, its income and the table's answer ride the same response (the play's and the action's law — #389).
 */
function armVenusPreselect(paid: Payment | undefined): void {
  const meta = venusBonusMetaOf(venusStepInput.value);
  if (meta !== undefined && venusPreselectResponse(meta, venusParts.value) !== undefined) {
    const fee = outcomePayments.value.reduce((sum, p) => sum + (p.icon === 'megacredits' ? p.amount : 0), 0);
    armVenusBonusCell(venusPreselectArm(meta, venusParts.value, venusBatchKnown(
      tradeKnownRailMoves(outcome.value, paid !== undefined ? {fee, paid} : undefined),
      reactionRailSpecs(forecast.value?.facts))));
  }
}
function onPress(action: ConsoleAction): void {
  // THE TARGET STEP SPEAKS THE SHARED SELECTOR'S GRAMMAR — A chooses,
  // X inspects the focused candidate fullscreen (never a second confirm
  // verb), LB/RB the owner axis, B one level back with the previous
  // pre-select intact. Routed before the generic sub handling: the
  // generic branch reads X as «confirm», which is exactly the collision
  // the console-wide «X = осмотреть» grammar forbids here.
  if (sub.value === 'targets') {
    switch (action) {
    case 'primary': targetConfirm(); return;
    case 'inspect': targetInspect(); return;
    case 'prevSection': cycleTargetOwner(-1); return;
    case 'nextSection': cycleTargetOwner(1); return;
    case 'back': closeTargetStep(); return;
    default: return;
    }
  }
  // THE VENUS BONUS'S INNER STEP (P89 · EM): the pure model's verbs — A the zone's verb (confirm leaves), LB/RB one
  // unit, RT the rest, B back to the decisions with the draft kept.
  if (sub.value === 'venus') {
    if (action === 'inspect' && venusFocus.value.zone === 'pick') {
      venusStep.value?.pickInspect();
      return;
    }
    if (action === 'primary' || action === 'back' || action === 'prevSection' || action === 'nextSection' || action === 'nextTab') {
      venusStepPress(action);
    }
    return;
  }
  // THE COMPOSITION SUBSTEP owns its own three verbs: the dial, the same
  // final trade confirm, and B back to Configure (draft intact).
  if (sub.value === 'mix') {
    switch (action) {
    case 'prevSection':
      adjustTradeMix(-1);
      return;
    case 'nextSection':
      adjustTradeMix(1);
      return;
    case 'inspect':
      if (canConfirm.value) {
        emitConfirm();
      }
      return;
    case 'back':
      closeMixStep();
      return;
    default:
      return;
    }
  }
  switch (action) {
  // (No LB/RB on Configure: the dial belongs to the payment substep —
  // a hidden control the screen never advertised is the forbidden shape.)
  case 'primary':
    // BUILD / PICK with nothing to choose: A IS the confirm (the
    // destination slot and the grant are already shown). A build that DOES
    // ask something (its placement bonus needs a card) speaks the trade's
    // grammar instead — A opens the focused decision, X commits — so one
    // press can never mean «выбрать» and «построить» on the same screen.
    if (sub.value === undefined && (props.intent === 'pick' || props.intent === 'track' || (props.intent === 'build' && !hasDecisions.value))) {
      if (canConfirm.value) {
        emit(props.intent === 'build' ? 'build-confirm' : 'pick-confirm');
      }
      return;
    }
    onConfirmPress();
    return;
  case 'inspect':
    // A CHOSEN TRACK's stage (TR07) and a CITY's (TR22): X is the console's ordinary «Осмотреть» — the colony's
    // dossier. The confirm here is A; there is nothing composed for X to commit.
    if ((props.intent === 'track' || props.city !== undefined) && sub.value === undefined) {
      if (!pastCommit.value) {
        emit('inspect');
      }
      return;
    }
    // …and a CARD's own build door (TR25) with nothing to compose: A is its confirm, so X is free to read the
    // dossier exactly as on the other two staged acts. (A build that composes keeps X as its one commit.)
    if (props.intent === 'build' && props.buildProjected && !hasDecisions.value && sub.value === undefined) {
      if (!pastCommit.value) {
        emit('inspect');
      }
      return;
    }
    // X = the one final confirm of a composed act (only when every
    // decision is in) — the trade, and a build that had decisions.
    if (sub.value === undefined && canConfirm.value &&
        (props.intent === 'trade' || (props.intent === 'build' && hasDecisions.value))) {
      // CONFIGURE → PAYMENT, only while the server model admits at least
      // two valid mixes of the chosen energy family; a single valid
      // allocation (and every other family) goes straight to Resolve.
      if (props.intent === 'trade' && tradeMixAdjustable.value) {
        openMixStep();
        return;
      }
      emitConfirm();
    } else if (sub.value !== undefined) {
      onConfirmPress();
    }
    return;
  case 'nextTab':
    if (sub.value === 'lanes') {
      adjustPayLane(subIdx.value, 0, true);
    } else if (sub.value === 'track' && trackDecline.value !== '') {
      // RT — the advance's DECLINE: 0 steps, answered like any row.
      captures.value = {...captures.value, track: 0};
      sub.value = undefined;
    }
    return;
  case 'back':
    if (sub.value !== undefined) {
      sub.value = undefined;
      return;
    }
    emit('cancel');
    return;
  default:
    return;
  }
}
function onConfirmPress(): void {
  if (sub.value === 'lanes') {
    if (paymentView.value?.status.ok === true) {
      sub.value = undefined;
    }
    return;
  }
  if (sub.value === 'track') {
    const option = trackOptions.value[subIdx.value];
    if (option !== undefined) {
      captures.value = {...captures.value, track: option.steps};
      sub.value = undefined;
    }
    return;
  }
  const focusedNow = focused.value;
  if (focusedNow === undefined) {
    return;
  }
  if (focusedNow.zone === 'pay') {
    if (lockedPayIdx.value < 0) {
      payIdx.value = focusedNow.index;
    }
    return;
  }
  const row = stepRows.value[focusedNow.index];
  if (row === undefined) {
    return;
  }
  if (row.kind === 'payment') {
    sub.value = 'lanes';
    subIdx.value = 0;
    return;
  }
  if (row.kind === 'trackChoice') {
    sub.value = 'track';
    subIdx.value = 0;
    return;
  }
  if (row.kind === 'cardTarget') {
    openTargetStep();
    return;
  }
  if (row.kind === 'venusBonus') {
    const meta = venusBonusMetaOf(venusStepInput.value);
    if (meta !== undefined) {
      venusFocus.value = venusInnerOpen(meta, venusParts.value);
      sub.value = 'venus';
    }
    return;
  }
}
// ── the embedded TARGET STEP (the shared selector — `ConsoleTradeTargetStep`) ─
/**
 * DESCEND into the target step — one level deeper in the same flow. The
 * cursor lands on the previously chosen card when there is one (a re-entry
 * through «Изменить выбор» — already target-locked), else on the model's
 * own first seat; with nothing to point at the step does not open. The
 * step measures its own room once it stands and solves its cards on it.
 */
function openTargetStep(): void {
  if (openTradeTargetFocus(targetStepModel.value, targetLockedCard.value) === undefined) {
    return;
  }
  sub.value = 'targets';
}
/** The couch's scene at its own size (`colonyStageRoom.ts`) — counted from the rows, and held from the press to the end. */
const roomy = computed((): boolean => {
  return pinnedConfig.value?.roomy ?? (consoleLayoutState.profile === 'tv' && colonyStageStandsLarge({
    mode: presentMode.value,
    payRows: tradeConfigLive.value ? visiblePayEntries.value.length + visibleDisabledEntries.value.length : 0,
    stepRows: stepRows.value.length,
    trackRows: trackStep.value === undefined ? 0 : trackOptions.value.length,
    mixes: energyMixInfo.value !== undefined || stepRows.value.some((row) => row.kind === 'payment'),
    venus: venusStepInput.value !== undefined,
    hostRem: hostRem.value,
  }));
});
function measureHost(): void {
  const host = rootEl.value?.clientHeight ?? 0;
  hostRem.value = host === 0 ? 0 : host / parseFloat(getComputedStyle(document.documentElement).fontSize);
}
/**
 * THE PANEL TAKES THE ROOM IT NEEDS — measured, because CSS cannot see it.
 *
 * The configuration lives inside a `ConsoleScrollArea` whose viewport is
 * `flex: 1` (basis 0), so its content height is invisible to every
 * ancestor: the panel stayed at its token, drew a scroll rail, and left a
 * third of the band empty above and below it (the report).
 *
 * The number published is CONTENT-DERIVED, never a delta — `panel − box +
 * content` is a FIXPOINT (applying it makes the box exactly the content,
 * and re-measuring yields the same number), so the panel neither
 * oscillates nor stays inflated once the content shrinks. `max-height:
 * 100%` still caps it: on a genuinely short host (the Deck) the scroll
 * comes back as the honest last resort.
 */
function measureFit(): void {
  if (fitRaf !== undefined) {
    return;
  }
  fitRaf = flow.afterFrame('the colony stage\'s fit measure', () => {
    fitRaf = undefined;
    const root = rootEl.value ?? undefined;
    const surface = root?.querySelector<HTMLElement>('.con-colfocus__surface');
    if (root === undefined || root === null || surface === null || surface === undefined) {
      return;
    }
    const panelH = surface.clientHeight;
    if (panelH <= 0) {
      return;
    }
    let need = 0;
    // The configuration's own scroll area (the deep one).
    const viewport = root.querySelector<HTMLElement>('.con-colfocus__configscroll .con-scroll-area__viewport');
    const content = viewport?.querySelector<HTMLElement>('.con-scroll-area__content');
    if (viewport !== null && viewport !== undefined && content !== null && content !== undefined) {
      need = Math.max(need, panelH - viewport.clientHeight + content.scrollHeight);
    }
    // …and the SUMMARY RAIL, which has no scroller and would simply clip. The room it ASKS for is its comfortable
    // composition's (rung 0 of its ladder), whatever rung it stands on — a need read off a folded rail would shrink
    // the stage under the very sections it folded.
    const rail = root.querySelector<HTMLElement>('.con-colfocus__result');
    if (rail !== null && rail !== undefined) {
      const rung = rail.getAttribute('data-fit');
      rail.setAttribute('data-fit', '0');
      need = Math.max(need, panelH - rail.clientHeight + rail.scrollHeight);
      rail.setAttribute('data-fit', rung ?? '0');
    }
    const rounded = Math.ceil(need);
    if (roomy.value && !railDense.value && rounded > root.clientHeight) {
      railDense.value = true; // (one way: a rail that is small again fits, and asked again it would hunt)
      measureFit();
      return;
    }
    // A tolerance, so sub-pixel layout noise can never re-write the token
    // every frame (each write is a layout the next measure reads back).
    if (Math.abs(rounded - fitNeedPx.value) > 2) {
      fitNeedPx.value = rounded;
      // The stage has not been given this request yet: the rail's ladder is judged on the NEXT measure, in the box the
      // request produced — never on the box that stood before it (a stage that can grow would fold for a frame).
      measureFit();
      return;
    }
    // THE RAIL'S LADDER — only what the stage could NOT give (a hosted stage's box is its workspace's band): the
    // gentlest rung at which the rail's content stands inside it (the shared composer; the rungs are the sheet's).
    if (rail !== null && rail !== undefined) {
      resolveDetailFit(rail, rail, (level) => rail.setAttribute('data-fit', String(level)));
    }
  });
}
/**
 * B — fold ONE level back. The previous pre-select is deliberately kept:
 * closing the step is «передумал смотреть», never «передумал выбирать» —
 * a confirmed target survives every visit that ends with B.
 */
function closeTargetStep(): void {
  const drop = (): void => {
    if (sub.value === 'targets') {
      sub.value = undefined;
    }
    scrollFocusedIntoView();
  };
  const step = targetStep.value ?? undefined;
  if (step?.close !== undefined) {
    step.close(drop);
  } else {
    drop();
  }
}
/** The step's own grammar, reached through its host (the shared selector lives there). */
function targetStepHost(): TradeTargetStepHandle | undefined {
  return targetStep.value ?? undefined;
}
function targetNav(dir: NavDirection): void {
  targetStepHost()?.nav(dir);
}
/** LB/RB — the owner axis, tabbed mode only (the shared grammar; colony
 *  targets are normally the viewer's own single group, so this is quiet). */
function cycleTargetOwner(delta: number): void {
  targetStepHost()?.cycleOwner(delta);
}
/** A — lock the focused candidate in as this step's target (the host answers with `pick`). */
function targetConfirm(): void {
  targetStepHost()?.confirm();
}
/** The host's answer: the capture is the SAME shape the batch always sent
 *  (`{type:'card', cards:[name]}` downstream) — the selector is
 *  presentation, never a second source of truth. */
function targetPicked(card: string): void {
  const key = activeTargetKey.value;
  if (key === '') {
    return;
  }
  captures.value = {...captures.value, [key]: card};
  closeTargetStep();
}
/** X — the focused candidate fullscreen, lifting from its own slot (the
 *  console-wide «X inspects the current object»). */
function targetInspect(): void {
  targetStepHost()?.inspect();
}
/**
 * THE CONFIG HALF of the boundary snapshot — what the working area
 * PRESENTS from here on. Two callers: the shell's accept (the ordinary
 * path) and the stage's own commit latch (the one that cannot be missed).
 */
/**
 * The receipt's base for the snapshot. Before the server's answer the live
 * models ARE the pre-trade state — read them and leave them with the trade
 * transaction, which outlives this instance. Past the answer (a stage
 * MOUNTING mid-resolution) the live models already hold the payout, so the
 * transaction's remembered base is the truth; with nothing remembered the
 * live read is the honest degrade.
 */
function boundaryReceipt(): TradeReceiptBase {
  const remembered = colonyTradeReceiptBase(props.colony.name);
  if (remembered !== undefined) {
    return remembered;
  }
  const live = tradeReceiptBaseOf(props.thisPlayer, props.players);
  noteColonyTradeReceiptBase(props.colony.name, live);
  return live;
}
function pinConfig(): void {
  const held: PayEntry | undefined = payEntries.value[payIdx.value];
  const mix = energyMixInfo.value;
  heldView.value = {
    mode: presentMode.value,
    roomy: roomy.value,
    available: presentAvailable.value,
    payment: held === undefined ? undefined : {
      ...held,
      ...(mix !== undefined ?
        {mix: {energy: Math.max(0, mix.cost - tradeSteelMix.value), steel: tradeSteelMix.value}} :
        {}),
    },
    // …AND THE SERVER'S OWN INPUTS. Everything the working area derives
    // comes from these two, so pinning them is what makes the whole zone
    // stop describing the NEXT trade the moment this one is answered
    // (see `HeldView`).
    options: props.options.slice(),
    disabledOptions: props.disabledOptions.slice(),
    preview: props.preview,
    tradeOffset: props.tradeOffset + chosenPathOffset.value,
    receipt: boundaryReceipt(),
    buildSlot: nextBuildSlot.value,
    ...(props.duePrice === undefined ? {} : {buildPrice: props.duePrice}),
    ...(props.cardPrice === undefined ? {} : {cardPrice: props.cardPrice}),
  };
  pinnedConfig.value = heldView.value;
}
/** The presented-target helpers (the resolution scene). */
function landedOf(t: ColonyTradePresentedTarget): number {
  // ONE tally for every payout shape — the transfer framework's own
  // contact record, so a TRADE reward and a BUILD bonus tick identically.
  return landings.by[t.card] ?? 0;
}
function clearCardlandDwell(): void {
  if (cardlandDwell !== undefined) {
    cardlandDwell();
    cardlandDwell = undefined;
  }
}
/** ⚠️ Separate from the dwell on purpose: several paths clear the dwell and
 *  re-arm it without touching `cardlandReleased`, and killing a DEPARTURE
 *  there would strand the card on stage with no edge left to restart it. */
function clearCardlandLeave(): void {
  if (cardlandLeave !== undefined) {
    cardlandLeave();
    cardlandLeave = undefined;
  }
}
/**
 * A fresh preview re-judges every capture (the invalidation half of the
 * pre-select contract): a target no longer offered is dropped, a track
 * step that vanished releases its choice, and a target sub whose step
 * disappeared folds back to the review.
 */
function pruneStaleCaptures(): void {
  const next: Record<string, unknown> = {...captures.value};
  let changed = false;
  const keys = stepKeys.value;
  steps.value.forEach((step, i) => {
    const key = keys[i];
    if (step.kind !== 'cardTarget') {
      return;
    }
    const captured = next[key];
    if (typeof captured === 'string' && !step.pick.cards.some((c) => c.name === captured)) {
      delete next[key];
      changed = true;
    }
  });
  // Captures whose STEP is gone entirely (a re-shaped preview).
  const live = new Set(keys);
  for (const key of Object.keys(next)) {
    if ((key.startsWith('target:') || key === 'track') && !live.has(key)) {
      delete next[key];
      changed = true;
    }
  }
  if (changed) {
    captures.value = next;
  }
  if (sub.value === 'targets' && activeTargetStep.value === undefined) {
    sub.value = undefined;
  }
}
function rowMissing(row: StepRow): boolean {
  if (row.kind === 'trackChoice') {
    return captures.value['track'] === undefined;
  }
  if (row.kind === 'cardTarget') {
    return captures.value[row.key] === undefined;
  }
  if (row.kind === 'venusBonus') {
    return captures.value['venus'] === undefined;
  }
  if (row.kind === 'payment') {
    return paymentView.value !== undefined && !paymentView.value.status.ok;
  }
  return false;
}
function scrollFocusedIntoView(): void {
  void nextTick(() => {
    const el = focusedEl.value ?? undefined;
    // A focused PAY row lives in the shared rows component — it hands its own element over.
    const payRow = payRows.value?.focusedEl?.();
    const node = payRow ?? (Array.isArray(el) ? el[0] : el);
    scroll.value?.ensureVisible?.(node);
  });
}
function emitConfirm(): void {
  const capturesByIndex: Record<number, unknown> = {};
  let paid: Payment | undefined;
  steps.value.forEach((step, i) => {
    const key = stepKeys.value[i];
    if (step.kind === 'payment') {
      const view = paymentView.value;
      const player = props.thisPlayer;
      if (view !== undefined && player !== undefined) {
        paid = paymentFromCounts(view.cost, payLanes.value, paymentCounts.value, megacreditsAvailable(player));
        capturesByIndex[i] = paid;
      }
    } else if (step.kind === 'energyMix') {
      // The linked Delta Works dial always holds a valid answer (the
      // clamped steel share; energy is the remainder) — captured like the
      // M€ payment, so the mix prompt never surfaces standalone.
      capturesByIndex[i] = tradeSteelMix.value;
    } else if (captures.value[key] !== undefined) {
      capturesByIndex[i] = captures.value[key];
    }
  });
  armVenusPreselect(paid);
  const payload = {
    paymentIndex: payIdx.value,
    steps: steps.value,
    captures: capturesByIndex,
    targets: cardDestinations.value.targets,
  };
  // ONE payload shape, two acts: the build's own confirm carries the very
  // same pre-collected steps, so the shell answers both with one batch
  // builder and both land their reward on the card the player chose.
  emit(props.intent === 'build' ? 'build-confirm' : 'confirm', payload);
}
/**
 * The follow-up's stage handoff, in the shared grammar: the configuration
 * lets go ON THE SPOT, the outcome zone opens FROM ITS RECT, and the
 * teleported content surfaces from inside once it actually lands. The
 * origin is armed at the commit, while the configuration still stands.
 */
/** ARM the handoff once per zone session: the POSE (`--handing`, which is
 *  what takes the track out from under the payout) plus — when there is a
 *  surface to release — the release phrase. One writer, three callers (the
 *  cue's edge, the mount, the next cycle's zone). */
function armOutcomeHandoff(due: boolean): void {
  if (!due || outcomeHandoffPlayed.value) {
    return;
  }
  outcomeHandoffPlayed.value = true;
  playOutcomeHandoff();
}
function playOutcomeHandoff(): void {
  const root = rootEl.value ?? undefined;
  if (root === undefined || root === null) {
    return;
  }
  playConfigRelease(root);
  void nextTick(() => playOutcomePhase(root, () => undefined));
}
/** THE COMMIT BOUNDARY: pin what the stage shows before the props flip
 *  (the answer removes the pick / spends the trade while the resolution
 *  still plays HERE). Called by the SHELL only after ITS guards accepted
 *  the confirm (a hold with no submit behind it would gate input forever
 *  — the transaction that releases it would never start). Released by
 *  the transaction's falling edge. */
/**
 * THE COMMIT DID NOT HOLD (a refused answer; the server re-asked the
 * pick live): the pinned presentation lets go, so the stage is a door
 * again — its verdict, its confirm and its configuration re-derive from
 * the live props. Nothing of a move was shown, so nothing is undone.
 */
function releasePresentation(): void {
  heldVerdict.value = undefined;
  heldFleetLine.value = undefined;
  heldView.value = undefined;
  pinnedConfig.value = undefined;
  commitLatched.value = false;
  publishStageName();
  syncUiMirror();
}
function holdPresentation(): void {
  stepPromised.value = props.intent === 'trade' && effectivePosition.value > markerPosition.value;
  // The verdict's words at the press — its box outlives the commit with exactly these (no re-wrap, no shift).
  heldVerdict.value = liveVerdict.value;
  heldFleetLine.value = {text: visitorLine.value, color: props.colony.visitor};
  // Arm the outcome origin while the configuration surface still stands —
  // its rect is what the follow-up's zone will unfold from.
  // The WORKING AREA is what hands over — the identity column stays, so
  // the follow-up opens from the track/config box, not from the whole
  // panel (an origin larger than the zone clips to nothing and the unfold
  // silently degrades into a fade).
  armOutcomeOriginFrom(mainEl.value ?? undefined);
  // A mix fee pins the ACTUAL dialed composition into the held row — the
  // entry's own preview is the energy-first default and would misreport
  // a commit that spends steel.
  pinConfig();
  // THE PRESENTED TARGETS — snapshotted AT the boundary, like everything
  // else in the held view: the server's answer will rewrite the preview
  // and the tableau under the resolution, and the scene must keep showing
  // the decision as it was made («было → прилетело → стало»).
  presentedTargets.value = cardDestinations.value.presented;
  cardlandReleased.value = false;
  clearCardlandDwell();
  clearCardlandLeave();
}

/**
 * THE RETURN FROM THE DISCARD STEP is the recede played backwards, in place: the stage rises back into view
 * under the gathering hand with the same table in its zone. The return's own (shorter) transition is a class
 * of its own — the root's opacity belongs to the descend phrase's GSAP the rest of the time, and a standing CSS
 * transition there would fight every tween. Cleared on the transition's own end; the bounded net only frees a
 * class (nothing waits on it).
 */
watch(() => props.receded, (now: boolean, was: boolean): void => {
  if (now || !was) {
    unreceding.value = false;
    return;
  }
  unreceding.value = true;
  const root = rootEl.value ?? undefined;
  const done = () => {
    unreceding.value = false;
    root?.removeEventListener('transitionend', onEnd);
  };
  const onEnd = (ev: TransitionEvent) => {
    if (ev.target === root && ev.propertyName === 'opacity') {
      done();
    }
  };
  root?.addEventListener('transitionend', onEnd);
  consoleSessionScope().guarantee(motionMs(700), 'ConsoleColonyFocusStage: a release\'s bound', done);
});
/** The «Эффекты» layer lives ONLY on the setup level — a sub-step, the commit boundary and the resolution fold it instantly. */
watch(() => forecastCanOpen.value, (can: boolean): void => {
  syncUiMirror();
  if (!can) {
    foldForecastHost('colony');
  }
});
watch(() => fxOpen.value, (): void => {
  syncUiMirror();
});
watch(() => venusBar.value, (bar: ReadonlyArray<VenusInnerCommand>): void => {
  consoleColoniesUi.composerVenusBar = bar;
}, {immediate: true});
watch(() => isMcSelected.value, () => {
  seedPaymentDefault();
});
watch(() => props.preview, () => {
  measureFit();
  seedPaymentDefault();
  // THE GAME STATE MOVED UNDER A CAPTURE. The preview is the candidates'
  // source of truth, so a fresh one INVALIDATES anything it no longer
  // offers: a captured target whose card left the eligible set is dropped
  // (the row returns to «Выберите карту…», the confirm re-locks), and a
  // vanished track choice goes with its step. Silently submitting a stale
  // pick — or showing it as still chosen — is the one forbidden outcome.
  pruneStaleCaptures();
  syncUiMirror();
});
watch(() => sub.value, () => {
  publishStageName();
  syncUiMirror();
  measureFit();
});
// Every composition change re-asks how much room the columns want.
watch(() => stepRows.value, () => {
  measureFit();
});
watch(() => presentMode.value, () => {
  measureFit();
});
watch(() => `${props.colony.name}|${presentMode.value}|${stepRows.value.length}|${props.preview === undefined}`, () => {
  if (pinnedConfig.value === undefined) {
    railDense.value = false;
  }
}, {flush: 'sync'});
watch(() => cardTargetLines.value, () => {
  measureFit();
});
watch(() => canConfirm.value, () => {
  syncUiMirror();
});
// The chosen family gates the confirm's gateway label — a switch to
// M€/titanium must drop it in the same flush (the value the mirror
// publishes is derived, so only this edge re-publishes it).
watch(() => payIdx.value, () => {
  syncUiMirror();
});
// The chosen path's reach is the section's to re-ask the preview with
// (`immediate`: a stage mounting straight onto a locked path — the Unity
// door — names it before the first preview is fetched).
watch(() => chosenPathOffset.value, (offset: number) => {
  emit('path-offset', offset);
}, {immediate: true});
// The WORLD moved under the composition substep (undo, a refreshed
// preview, the card leaving the tableau) and the choice is gone — the
// step folds honestly back to Configure; a single valid allocation needs
// no step, and a dead one must not stand.
watch(() => tradeMixAdjustable.value, (adjustable: boolean) => {
  if (!adjustable && sub.value === 'mix') {
    closeMixStep();
  }
  syncUiMirror();
});
// The fee options arrive with the prompt, which can land a frame after the
// stage mounts (and re-lands on every response) — re-pin, never re-seed.
watch(() => lockedPayIdx.value, () => {
  syncLockedPayment();
}, {immediate: true});
watch(() => focusedRowEditable.value, () => {
  syncUiMirror();
});
watch(() => props.intent, () => {
  publishStageName();
  syncUiMirror();
});
/** The city act arrives / is pinned with the prompt — the crumb's stage follows it. */
watch(() => props.city, () => {
  publishStageName();
});
watch(() => props.colony.name, () => {
  captures.value = {};
  sub.value = undefined;
  subIdx.value = 0;
  payIdx.value = 0;
  focusIdx.value = 0;
  heldView.value = undefined;
  pinnedConfig.value = undefined;
  commitLatched.value = false;
  heldVerdict.value = undefined;
  heldContext.value = undefined;
  presentedTargets.value = [];
  cardlandReleased.value = false;
  clearCardlandDwell();
  clearCardlandLeave();
  seedPaymentDefault();
  syncLockedPayment();
  publishStageName();
  syncUiMirror();
});
// The commit latch: once this stage session crossed the boundary, the
// pre-commit verdict never returns (see `commitLatched`). `immediate`:
// a stage that MOUNTS mid-resolution (the post-discard restore, a remote
// entry) is past the commit from its first frame.
watch(() => pastCommit.value, (now: boolean) => {
  if (now) {
    commitLatched.value = true;
    // ⚠️ WHOEVER NOTICES THE BOUNDARY FIRST TAKES THE SNAPSHOT. The
    // ordinary pin runs at the shell's accept, through an OPTIONAL-CHAINED
    // template ref of the section (`focusStage` → `stage?.holdPresentation()`), so a
    // frame in which that ref is not resolved yet silently pins NOTHING —
    // and the working area then re-derives from the live props for the
    // whole resolution, which is the exact defect the pin exists for
    // (measured: 62 of 273 post-commit samples showing a three-row payment
    // menu). This is the same fact from the stage's own side, so it cannot
    // be missed. Deliberately only the CONFIG half: the presented targets
    // are a decision-time snapshot and re-taking them here would read the
    // server's answer instead.
    if (pinnedConfig.value === undefined) {
      pinConfig();
    }
  }
}, {immediate: true});
// Hold the last SOURCE context through the close (see `presentedContext`).
watch(() => resolutionContext.value, (ctx: {roleKey: string, bonus: boolean, traderColor: string, traderLine: string} | undefined) => {
  if (ctx !== undefined) {
    heldContext.value = {...ctx};
  }
}, {immediate: true});
watch(() => props.actionAvailable, () => {
  publishStageName();
  syncUiMirror();
});
// THE CONFIGURATION LETS GO only when the flow's physical bridge is on
// stage (covers airborne / content landing) — never at the bare claim.
// One-shot per outcome; re-arms when the zone folds (the next cycle's
// batch opens its own phrase).
// ⚠️ IMMEDIATE, because a stage that MOUNTS mid-resolution (the
// post-discard restore, a remote entry, a reload) is handed over from its
// FIRST FRAME — there is no rising edge left to wait for. Without it the
// pose never armed for such a mount and the payout stood ON TOP of a fully
// lit track and summary rail: two surfaces in one zone (the reported
// «reveal отрендерился поверх интерфейса колоний»). The animation cannot
// fire during setup (`playOutcomeHandoff` has no root element yet), which is
// exactly right: there is nothing to release, only a pose to be in.
watch(() => outcomeHandoffDue.value, (due: boolean) => {
  armOutcomeHandoff(due);
}, {immediate: true});
watch(() => props.outcomeZone, (on: boolean) => {
  if (!on) {
    outcomeHandoffPlayed.value = false;
    return;
  }
  // …AND THE NEXT CYCLE RE-ARMS IT. The cue is RESOLUTION-scoped
  // (`payoutLiftOff` is raised once per payout, and the content can already
  // be in the zone), so when the zone re-opens for the second colony's
  // bonus the watcher above has nothing to change — true→true fires
  // nothing, and the one-shot would stay unplayed for the rest of the flow.
  armOutcomeHandoff(outcomeHandoffDue.value);
});
/**
 * THE CLOSING BEAT WAITS FOR THIS STAGE. The trade's conclusion (the track
 * reset) may not start while the track is hidden under the payout — and
 * not on the frame the pose drops either: the working area fades back over
 * its own transition, and a marker launched into that fade is the same
 * «белая точка по пустому интерфейсу», just shorter. The RISE is published
 * at once (nothing may slip in behind it); the FALL is published after the
 * pose has settled — the dwell is the FLOOR, and past it the working
 * area's OWN return transitions must have run out (`workingAreaSettled`,
 * bounded): on a starved frame a composited fade is still pending when a
 * wall-clock dwell ends (CI 2026-11-11, `glideOverBlankStage`).
 */
watch(() => stageBusy.value, (busy: boolean) => {
  if (stageBackTimer !== undefined) {
    stageBackTimer();
    stageBackTimer = undefined;
  }
  const back = ++stageBackToken.value;
  if (busy) {
    setColonyStageYielded(true);
    return;
  }
  // PACING (the stage's own dwell): a stage that is gone lowers the flag itself, in `onBeforeUnmount`.
  stageBackTimer = flow.after(motionMs(WORKING_AREA_BACK_MS), 'the working area is back — its dwell', () => {
    stageBackTimer = undefined;
    // (The area's own return — and the whole stage's, risen from under a step.)
    const ceiling = motionCeilingMs(WORKING_AREA_BACK_CEILING_MS);
    void Promise.all([workingAreaSettled(mainEl.value ?? undefined, ceiling), workingAreaSettled(rootEl.value ?? undefined, ceiling)]).then(() => {
      // Only THIS fall may release — a pose re-raised meanwhile (a second colony's payout) owns the stage again.
      if (back === stageBackToken.value && !stageBusy.value) {
        setColonyStageYielded(false);
      }
    });
  });
}, {immediate: true});
/** The answer named the card the press could not (`nameTheTarget`): it is presented exactly as a picked one. */
watch(() => colonyTradeState.landsOn, (target: ColonyTradePresentedTarget | undefined): void => {
  if (target !== undefined && colonyTradeState.colonyName === props.colony.name && presentedTargets.value.length === 0) {
    presentedTargets.value = [target];
    cardlandReleased.value = false;
    clearCardlandDwell();
    clearCardlandLeave();
  }
});
/**
 * EVERY CHIP HAS TOUCHED ITS CARD — hold the landed reading for one calm
 * beat (the counter just ticked; the player must see the new number), then
 * recede and give the working area back. A read beat, not a gate: nothing
 * is being waited for.
 */
/**
 * THE DEPARTURE. `cardlandReleased` starts the leave pose; when it has
 * played the card is UNMOUNTED, and only that drops `--carding` (the
 * working area returns to an empty room) and `stageBusy` (the marker may
 * finally move). One writer for the whole hand-back order.
 */
watch(() => cardlandReleased.value, (released: boolean) => {
  clearCardlandLeave();
  if (!released || presentedTargets.value.length === 0) {
    return;
  }
  cardlandLeave = flow.after(motionMs(CARDLAND_LEAVE_MS), 'the presented card\'s departure', () => {
    cardlandLeave = undefined;
    presentedTargets.value = [];
    cardlandReleased.value = false;
  });
});
watch(() => cardlandAllLanded.value, (landed: boolean) => {
  if (!landed || !cardlandVisible.value || cardlandReleased.value) {
    return;
  }
  clearCardlandDwell();
  cardlandDwell = flow.after(motionMs(CARDLAND_READ_MS), 'the landed reward\'s read beat', () => {
    cardlandDwell = undefined;
    cardlandReleased.value = true;
  });
});
/** A CARD payout took the working area over (Miranda: animals landed,
 *  now the drawn card's covers own the room) — the presented scene must
 *  not stand under it, and its counters must not stay frozen. */
watch(() => outcomeHandoffPlayed.value, (played: boolean) => {
  if (played && presentedTargets.value.length > 0) {
    clearCardlandDwell();
    cardlandReleased.value = true;
  }
});
/**
 * THE SCENE'S OWN NET. `onArrive` fires on every transfer path (flight,
 * reduced motion, degrade, safety), so the landings normally release the
 * scene — but a presented target whose chip the MANIFEST never produced
 * (a plan/actual divergence) would hold the working area forever. Once
 * the transaction's chip phase is over, whatever has not landed is not
 * coming: release after the same read beat, honestly.
 */
watch(() => colonyTradeState.phase, (phase: string) => {
  const chipsOver = phase === 'awaiting' || phase === 'glide' || phase === 'settle' || phase === 'idle';
  if (!chipsOver || !cardlandVisible.value || cardlandReleased.value ||
      cardlandAllLanded.value || cardlandDwell !== undefined) {
    return;
  }
  cardlandDwell = flow.after(motionMs(CARDLAND_READ_MS), 'the presented scene\'s own net — the chip phase is over', () => {
    cardlandDwell = undefined;
    cardlandReleased.value = true;
  });
});
watch(() => outcomeContentIn.value, (landed: boolean) => {
  if (landed) {
    void nextTick(() => {
      // (the tick may land after the stage left: nothing stands to play on then)
      const rootNow = rootEl.value;
      if (rootNow !== null) {
        playOutcomeContent(rootNow);
      }
    });
  }
});
watch(() => resolving.value, (now: boolean, was: boolean) => {
  if (!now && was) {
    // The transaction ended — SUCCESS or a clean rollback. The pinned
    // presentation lets go, UNLESS the payout is still physically
    // arriving on a card: the panel would re-derive to `inspect` and
    // shrink by a third under the very scene it is hosting.
    if (heldView.value !== undefined && !cardlandHolds.value) {
      heldView.value = undefined;
      publishStageName();
      syncUiMirror();
    }
    // …but the PRESENTED CARD does NOT: a colony BUILD's own transaction
    // ends when the cube lands, several hundred ms before its floaters
    // touch down, and tearing the card out here left the reward flying at
    // a scene that no longer existed. Nothing owed → clear at once (a
    // refusal must leave no success scene); something owed → the landing
    // watcher releases it, with a bounded net so a chip that never
    // arrives can never strand the card on screen.
    if (presentedTargets.value.length === 0) {
      return;
    }
    if (cardlandAllLanded.value || cardlandReleased.value) {
      return; // the landed watcher (or the departure) owns the beat
    }
    if (!presentedTargets.value.some((t) => landedOf(t) > 0) && !chipsInFlight.value) {
      clearCardlandDwell();
      presentedTargets.value = [];
      cardlandReleased.value = false;
      return;
    }
    clearCardlandDwell();
    cardlandDwell = flow.after(motionCeilingMs(CARDLAND_NET_MS), 'the presented card\'s net — a chip that never arrives', () => {
      cardlandDwell = undefined;
      cardlandReleased.value = true;
    });
  }
});
/** The scene's own presence, published for the SECTION's completion: the
 *  colony may not route home while a reward is still arriving on a card. */
watch(() => cardlandVisible.value, (live: boolean) => {
  colonyResolutionUi.cardSceneLive = live;
  // The scene was the last thing holding the pinned presentation (see
  // the `resolving` falling edge) — release it now that it is done.
  if (!live && heldView.value !== undefined && !resolving.value) {
    heldView.value = undefined;
    publishStageName();
    syncUiMirror();
  }
}, {immediate: true});

onMounted(() => {
  measureHost(); // (in the mount's own task: the first frame already stands at its size)
  measureFit();
  // The RESPONSIVE path: the band itself changing (a profile switch, the
  // rail lifting, a font settling) — never a manual window listener.
  const root = rootEl.value ?? undefined;
  if (root !== undefined && root !== null) {
    stopFitObs = useResizeObserver(root, () => {
      measureHost();
      measureFit();
    }).stop;
  }
  seedPaymentDefault();
  syncLockedPayment();
  publishStageName();
  syncUiMirror();
});
onBeforeUnmount(() => {
  stopFitObs?.();
  stopFitObs = undefined;
  // (The measure frame, the stage-back dwell and the presented card's two timers are `flow`'s — taken back with it.)
  consoleColoniesUi.composerSub = '';
  consoleColoniesUi.composerReady = false;
  consoleColoniesUi.composerEditable = false;
  consoleColoniesUi.composerDecisions = false;
  consoleColoniesUi.composerMixAdjustable = false;
  consoleColoniesUi.forecastAvailable = false;
  consoleColoniesUi.forecastOpen = false;
  closeEffectForecastLayer('colony');
  pulseCall?.kill();
  pulseCall = undefined;
  // A stage that is GONE hides nothing: the closing beat must never wait on
  // a screen that no longer exists (the discard closes this stage mid-flow,
  // and the reset then plays on the restored one — or on the overview tile).
  stageBackToken.value++;
  colonyResolutionUi.cardSceneLive = false;
  setColonyStageYielded(false);
});
defineExpose({handleIntent, releasePresentation, holdPresentation});
</script>
