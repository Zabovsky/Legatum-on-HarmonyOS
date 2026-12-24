import { useId, useLayoutEffect, useRef } from 'react';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import './EndTurnConfirmation.css';
import './ReplaceGameDialog.css';

/**
 * Starting a new game, or choosing a file with Load Game, when a saved game exists: asks once. It says "saved game", not "in progress": the newest autosave may be a finished game, and the record does not say. Go back is the safe
 * choice: it has focus and Esc means it, so a stray Return or Esc keeps the game. Start new game (or Load the file) is the one primary.
 */
export function ReplaceGameDialog({ saved, file = false, onStart, onCancel }: { saved: { label: string; turn: number }; /** A game chosen with Load Game, not a new game. */ file?: boolean; onStart: () => void; onCancel: () => void }) {
  useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const title = useId();
  const description = useId();
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    back.current?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return <dialog ref={dialog} className="modal end-turn-confirmation replace-game" data-testid="replace-game" aria-labelledby={title} aria-describedby={description}
    onCancel={(e) => { e.preventDefault(); onCancel(); }}>
    <h2 id={title}>{t('ui.replace.title')}</h2>
    <p id={description}>{saved.label ? t('ui.replace.hasSave', { label: saved.label, turn: saved.turn }) : t('ui.replace.hasSaveNoLabel', { turn: saved.turn })}{file ? t('ui.replace.fileReplaces') : t('ui.replace.newReplaces')}</p>
    <p>{t('ui.replace.keep')}</p>
    <div className="end-turn-actions">
      <button className="btn primary" onClick={onStart}>{file ? t('ui.replace.loadFile') : t('ui.replace.startNew')}</button>
      <button ref={back} className="btn" onClick={onCancel}>{t('ui.replace.goBack')}</button>
    </div>
  </dialog>;
}
