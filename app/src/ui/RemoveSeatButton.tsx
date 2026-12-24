import { useEffect, useRef, useState } from 'react';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

/**
 * The host takes a remote player out of a seat. One click asks inline, with focus on the safe choice
 * (Keep); Esc keeps the player. The seat stays closed until the host opens it.
 */
export function RemoveSeatButton({ name, onRemove, disabled = false }: { name: string; onRemove: () => void; disabled?: boolean }) {
  useLanguage();
  const [asking, setAsking] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!asking) return;
    keep.current?.focus({ preventScroll: true });
    // The whole question must be in view: a destructive button half under a pinned bar is a trap.
    confirm.current?.scrollIntoView?.({ block: 'nearest' });
  }, [asking]);
  if (!asking) {
    return (
      <button className="btn danger remove-player" disabled={disabled} onClick={() => setAsking(true)} aria-label={t('ui.lobby.removeAria', { name })}>
        {t('ui.lobby.removePlayer')}
      </button>
    );
  }
  return (
    <span
      ref={confirm}
      className="remove-confirm"
      role="alertdialog"
      aria-label={t('ui.lobby.removeQuestion', { name })}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          e.preventDefault();
          setAsking(false);
        }
      }}
    >
      <span className="remove-ask">{t('ui.lobby.removeQuestion', { name })}</span>
      <button ref={keep} className="btn" onClick={() => setAsking(false)}>
        {t('ui.lobby.keep')}
      </button>
      <button
        className="btn danger confirm"
        onClick={() => {
          setAsking(false);
          onRemove();
        }}
      >
        {t('ui.lobby.removePlayer')}
      </button>
    </span>
  );
}
