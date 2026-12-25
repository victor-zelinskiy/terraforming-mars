/*
 * THE ATLAS OF THE NOTICES — one real moment for every KIND of notice a seat is shown (beside the atlas of the questions). A notice is what
 * ANOTHER seat's answer does to the one who looks: it stands a few seconds in the corner of a screen, and a pilot playing its own game meets
 * the common ones. Here random legal games are played by the engine, and after every answer each human seat is told what its page would tell
 * it — by the page's own builder (`notificationModel.diffRootNotifications`), from the same journal and events the routes serve. The place of
 * the first notice of each kind is kept: the gallery stands the seat on the table one answer BEFORE it, and the answer then comes.
 *
 * A kind is what the card DRAWS: its voice (kind · variant · sign · importance), the parts it has, how many of each — never its names or amounts.
 */
import {IGame} from '../../src/server/IGame';
import {GameLogs} from '../../src/server/routes/GameLogs';
import {diffRootNotifications} from '../../src/client/components/notifications/notificationModel';
import {NotificationModel} from '../../src/client/components/notifications/notificationTypes';
import {atlasConfig, AtlasPage, skeleton} from './questionAtlas';
import {runFuzzGame} from './engineFuzz';

/** Tags the journal's route keeps to itself (`ApiGameJournalEvents` — the analytics of the overlays). */
const ANALYTICS_ONLY: ReadonlyArray<string> = ['resource-payment', 'payment-bonus', 'colony-track', 'trade-discount', 'global-parameter', 'reveal'];

/** What a notice's page is told from a question's by. */
export const NOTICE = 'notice ';

export function noticeKind(model: NotificationModel): string {
  const {kind, variant, sign, importance, viewerImpact, negative, eased, skipped, reveal, effectSource, summaryLines, summaryOverflow, pillGroups, pills, typeLabelCard, category} = model;
  return `${NOTICE}${kind}/${variant}/${sign}/${importance}/${category ?? ''}${skeleton({
    viewerImpact, negative, eased, skipped, reveal, summaryLines, summaryOverflow, pillGroups, pills: pillGroups === undefined ? pills : undefined, typeLabelCard,
    source: effectSource === undefined ? undefined : {kind: effectSource.kind},
  }, 3)}`;
}

/** The notices of a range of games: where the first of each kind is shown, in the order the games showed them. */
export function noticeAtlas(seeds: ReadonlyArray<number>): Array<AtlasPage> {
  const pages = new Map<string, AtlasPage>();
  const logs = new GameLogs();
  for (const seed of seeds) {
    const seen = new Map<string, Set<number>>();
    let told = 0;
    const look = (game: IGame, step: number): void => {
      if (game.gameLog.length === told) {
        return;
      }
      told = game.gameLog.length;
      const open = new Set(game.openEventCorrelations());
      const events = game.events.events.filter((event) => event.generation === game.generation && !ANALYTICS_ONLY.some((tag) => event.tags?.some((own) => own === tag) === true));
      for (const player of game.players.filter((one) => !one.isMarsBot)) {
        const known = seen.get(player.id) ?? new Set<number>();
        seen.set(player.id, known);
        const {models, encounteredIds} = diffRootNotifications({
          messages: logs.getLogsForGameView(player.id, game, String(game.generation)), events, seen: known, viewerColor: player.color, generation: game.generation, createdAt: 0,
        });
        // (A chain still open is told when it closes: its card is built then, whole.)
        encounteredIds.filter((id) => !open.has(id)).forEach((id) => known.add(id));
        for (const model of models.filter((one) => one.correlationId === undefined || !open.has(one.correlationId))) {
          const kind = noticeKind(model);
          if (step > 0 && !pages.has(kind)) {
            pages.set(kind, {kind, seed, step, seat: player.id});
          }
        }
      }
    };
    runFuzzGame(atlasConfig(seed), {afterAnswer: look});
  }
  return [...pages.values()];
}
