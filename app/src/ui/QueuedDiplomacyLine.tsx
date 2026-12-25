import { useEffect, useRef, type ReactNode } from 'react';
import { useJustQueued } from '../useJustQueued';
import { Icon } from './bits';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import './DiplomacyPanel.css';

/** Moved to `useJustQueued.ts` (shared with the phone's diplomacy pages). */
export { useJustQueued };

/** A queued diplomacy order's ready line, with one explicit way to cancel it. */
export function QueuedDiplomacyLine({ name, children, onCancel, testId, focus = false }: { name: string; children: ReactNode; onCancel: () => void; testId: string; focus?: boolean }) {
  useLanguage();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (focus) cancel.current?.focus(); }, [focus]);
  return <p className="diplomacy-queued" data-testid={testId}>
    <Icon name="ui-check" size={13} className="diplomacy-queued-check" fallback="✓" />{' '}
    <strong>{name}:</strong> {children}{' '}
    <button ref={cancel} className="link" onClick={onCancel}>{t('ui.diplo.queuedCancel')}</button>
  </p>;
}
