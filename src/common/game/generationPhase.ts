import {Phase} from '../Phase';
import {WorldGovernmentActModel} from '../models/GameModel';

/**
 * THE GENERATION'S PHASE — the ONE reading every presenter of «which phase of the generation is this» stands on
 * (P67 World Government Advisor · ledger GL).
 *
 * `GameModel.phase` is the ENGINE's truth, and SOLAR is also its suppression flag: a card's action that makes the
 * player the World Government for one action (`IGame.temporarySolarPhase` — World Government Advisor, the Terra
 * colony's bonus) borrows it in the MIDDLE of the action phase. Read raw, the console took that borrowed SOLAR for the
 * end of the generation: the active seat's «ходит» went dark, the turn hand-off lost its owner, the off-turn reading
 * failed. While the server publishes `worldGovernmentAct` the generation is still in its ACTION phase.
 *
 * Who reads `phase` raw instead is a reader of the ENGINE's flag (the scale-step rating beat — silent in SOLAR, and
 * rightly: the government pays no rating) or of a save's phase (the admin rollback) — each listed with its reason in
 * `tests/console/generationPhaseGuard.spec.ts`, which fails any other client comparison with `Phase.ACTION` /
 * `Phase.SOLAR`. Pure — both sides may import it.
 */
export function generationPhaseOf(game: {phase: Phase, worldGovernmentAct?: WorldGovernmentActModel}): Phase {
  return game.worldGovernmentAct !== undefined ? Phase.ACTION : game.phase;
}

/**
 * EVERY PHASE ANSWERS FOR ITSELF: are the turns of the generation's ACTION phase behind the table in it? A total table,
 * never «not the action phase»: a phase that comes BEFORE the actions has ended nobody's turn. A new phase is a compile
 * error here until it is answered for.
 */
const TURNS_BEHIND: Readonly<Record<Phase, (generation: number) => boolean>> = {
  // The opening — before the first generation's actions.
  [Phase.INITIALDRAFTING]: () => false,
  [Phase.PRELUDES]: () => false,
  [Phase.CEOS]: () => false,
  // In the first generation the opening's own research; from the second one — between two generations' actions.
  [Phase.RESEARCH]: (generation) => generation > 1,
  [Phase.DRAFTING]: (generation) => generation > 1,
  [Phase.ACTION]: () => false,
  // The generation's end.
  [Phase.PRODUCTION]: () => true,
  [Phase.SOLAR]: () => true,
  [Phase.PARLIAMENT]: () => true,
  [Phase.INTERGENERATION]: () => true,
  [Phase.END]: () => true,
};

/**
 * ARE THE TURNS OF THE ACTION PHASE OVER — for what lives «while a player has a turn» and ends with it (the console's
 * parked action composer). It reads the GENERATION's phase (a borrowed SOLAR is mid-action), and the phases before the
 * first actions are not their end: read as «not the action phase», the prelude phase ended a turn that had not begun,
 * and a question set aside in it lost its way back (CI #224 — Established Methods' second standard project).
 */
export function actionTurnsOver(game: {phase: Phase, generation: number, worldGovernmentAct?: WorldGovernmentActModel}): boolean {
  return TURNS_BEHIND[generationPhaseOf(game)](game.generation);
}
