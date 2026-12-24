import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { calendarLabel } from '../data';
import { earlierTurnForecast, earlierTurns, leavingTurn, noEarlierTurn, openEarlierTurn, type AutosaveTurn } from '../earlierTurns';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { useGame } from '../store';
import './EndTurnConfirmation.css';
import './ReplaceGameDialog.css';
import './EarlierTurnDialog.css';

/**
 * "Load an earlier turn" (local games only): the turns this browser kept for one game, newest first, below the turn
 * being left. Choosing one opens it at its start; the turns after it are discarded (store.ts rewindTo).
 */
export function EarlierTurnDialog({ campaign, current, onClose }: { campaign: string; /** The turn being left: shown turns are earlier. */ current: number; onClose: () => void }) {
  useLanguage();
  const leaving = useGame((s) => leavingTurn(s.views?.[s.seat], current));
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const title = useId();
  const [turns, setTurns] = useState<AutosaveTurn[] | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    back.current?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  useEffect(() => {
    let live = true;
    void earlierTurns(campaign, current).then((earlier) => {
      if (!live) return;
      setTurns(earlier);
      setChosen(earlier[0]?.id ?? null);
    });
    return () => { live = false; };
  }, [campaign, current]);
  const pick = turns?.find((row) => row.id === chosen) ?? null;
  const goBack = async () => {
    if (!pick) return;
    setOpening(true);
    setProblem(null);
    const { ok, problem } = await openEarlierTurn(campaign, pick);
    if (ok) { onClose(); return; }
    setOpening(false);
    setProblem(problem);
  };
  return <dialog ref={dialog} className="modal end-turn-confirmation replace-game earlier-turn" data-testid="earlier-turn" aria-labelledby={title}
    onCancel={(e) => { e.preventDefault(); if (!opening) onClose(); }}>
    <h2 id={title}>{t('ui.earlier.title')}</h2>
    {turns === null ? <p>{t('ui.earlier.looking')}</p>
      : !turns.length ? <p>{noEarlierTurn()}</p>
      : <>
        <p>{leaving}</p>
        <div className="earlier-turn-list" role="radiogroup" aria-label={t('ui.earlier.savedTurns')}>
          {turns.map((row) => (
            <label key={row.id} className={`earlier-turn-row ${row.id === chosen ? 'chosen' : ''}`}>
              <input type="radio" name="earlier-turn" checked={row.id === chosen} disabled={opening} onChange={() => setChosen(row.id)} />
              <span className="earlier-turn-name">{t('ui.common.turn', { n: row.turn })}</span>
              <span className="earlier-turn-when">{calendarLabel(row.turn)}</span>
            </label>
          ))}
        </div>
      </>}
    {pick && <p className="earlier-turn-forecast">{earlierTurnForecast(pick.turn, current)}</p>}
    {problem && <p className="earlier-turn-problem" role="alert">{problem}</p>}
    <div className="end-turn-actions">
      {pick && <button className="btn primary" disabled={opening} onClick={() => void goBack()}>{opening ? t('ui.common.opening') : t('ui.earlier.goBackTo', { turn: pick.turn })}</button>}
      <button ref={back} className="btn" disabled={opening} onClick={onClose}>{t('ui.common.cancel')}</button>
    </div>
  </dialog>;
}
