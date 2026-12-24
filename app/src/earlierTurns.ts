// "Load an earlier turn" (local games only): the rules both the desktop dialog (ui/EarlierTurnDialog.tsx) and the phone
// page (mobile/pages/EarlierTurnPage.tsx) follow. The turns this browser kept for one game, newest first, below the turn
// being left; choosing one opens it at its start, and the turns after it are discarded (store.ts rewindTo).
import { AUTOSAVE_SLOTS, listCampaignTurns, readAutosaveText, type AutosaveTurn } from './platform/autosaveStore';
import { endTurn } from './gameOutcome';
import { getLanguage, t } from './l10n';
import { counted } from './plural';
import { parseAutosave, useGame } from './store';
import type { PlayerView } from './types';

export { AUTOSAVE_SLOTS, type AutosaveTurn };

/** The kept turns of one game that are earlier than the one being left, newest first. */
export async function earlierTurns(campaign: string, current: number): Promise<AutosaveTurn[]> {
  return (await listCampaignTurns(campaign)).filter((row) => row.turn < current);
}

/** The turn being left, and where choosing one leads. A finished game names the turn it ended on, as its end plate does (the view has moved to the next). */
export const leavingTurn = (view: PlayerView | undefined, current: number): string =>
  view?.finished && !view.continued_after_victory ? t('ui.earlier.ended', { turn: endTurn(view) })
    : t('ui.earlier.onTurn', { turn: current });

/** Which turns are played again, and that what was done in them is lost. */
export function earlierTurnForecast(pick: number, current: number): string {
  return pick === current - 1
    ? t('ui.earlier.replayOne', { pick })
    : t('ui.earlier.replayMany', { from: pick, to: current - 1 });
}

/** How long ago a turn was saved: "just now", "12 min ago", "3 hours ago", then the day ("16 Dec"). */
export function savedAgo(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const min = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (min < 1) return t('ui.earlier.justNow');
  if (min < 60) return t('ui.earlier.minAgo', { n: min });
  const hours = Math.floor(min / 60);
  if (hours < 24) {
    if (getLanguage() === 'ru') {
      return t('ui.earlier.hoursAgoCounted', { hours: counted(hours, t('ui.earlier.hourOne'), t('ui.earlier.hourMany'), t('ui.earlier.hourFew')) });
    }
    return hours === 1 ? t('ui.earlier.hourAgo', { n: hours }) : t('ui.earlier.hoursAgo', { n: hours });
  }
  return at.toLocaleDateString(getLanguage() === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'short' });
}

/** What the list says when nothing earlier is kept. */
export const noEarlierTurn = (): string => t('ui.earlier.none', { slots: AUTOSAVE_SLOTS });

/**
 * Open a kept turn at its start. `problem` is the line to show when the save could not be read; a failed rewind
 * reports through the store's own error (no line here).
 */
export async function openEarlierTurn(campaign: string, pick: AutosaveTurn): Promise<{ ok: boolean; problem: string | null }> {
  const save = parseAutosave(await readAutosaveText(pick.id));
  if (!save) return { ok: false, problem: t('ui.earlier.couldNotOpen', { turn: pick.turn }) };
  await useGame.getState().rewindTo(campaign, save);
  return { ok: !useGame.getState().error, problem: null };
}
