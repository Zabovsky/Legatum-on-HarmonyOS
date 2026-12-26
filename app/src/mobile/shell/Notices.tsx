// The phone's one notice pattern (02-spec.md, section 6): what happened, or what the game is doing, as a line over the
// map just above the bottom surface, never over a tray's buttons or the top row. A notice is a one-line toast of 38 px;
// one that holds an action (Undo, Save to file) is a short plate whose action wraps under its line when both do not
// fit. Every notice the desktop draws as a toast or an overlay is here: a refused order, the G17 undo after a
// decision, the autosave failure, the engine at work (and the Training AI's search), the Ping aim, and a teammate's
// ping (Go moves the map to it; the ring stays on the map until the turn ends).
// MobileShell publishes where it sits (--m-note-bottom).
import { useEffect, useState, type ReactNode } from 'react';
import { plainOrderError } from '../../format';
import { feel } from '../../feel';
import { undoNotice, useNoticeLifetime } from '../../notice';
import { useGame } from '../../store';
import { pingsFor } from '../../teamPing';
import { cardText } from '../../training';
import { Icon } from '../../ui/index';
import { LineIcon } from '../kit/lineIcons';
import { saveGameToFile } from '../shared';
import { inHarmonyApp } from '../../platform/app';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';

const Close = ({ label, onClose, testid }: { label: string; onClose: () => void; testid?: string }) => (
  <button type="button" className="m-x m-note-x" aria-label={label} data-testid={testid} onClick={() => { feel.select(); onClose(); }}><Icon name="ui-cross" size={14} /></button>
);

/** The Training AI's search after End Turn: what it studies, and how far along (training.ts::cardText, as on desktop). */
function TrainingWait() {
  const training = useGame((s) => s.training);
  const view = useGame((s) => (s.views ? s.views[s.seat] ?? null : null));
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => { const id = setInterval(() => setNow(performance.now()), 500); return () => clearInterval(id); }, []);
  if (!training) return null;
  const { title, line, fraction } = cardText(training, view, now);
  return <>
    <span className="m-note-text"><b>{title}</b> · {line}</span>
    <span className="m-note-track" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraction * 100)}><i style={{ width: `${Math.round(fraction * 100)}%` }} /></span>
  </>;
}

/** A teammate's live ping, one notice each until you go to it or put it away (a newer ping of theirs comes back). */
function TeammatePings() {
  const view = useGame((s) => (s.views ? s.views[s.seat] ?? null : null));
  const pings = useGame((s) => s.pings);
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  if (!view) return null;
  const theirs = pingsFor(view, pings).filter((p) => p.from !== view.me && !gone.has(`${p.from}:${p.seq}`));
  const hide = (key: string) => setGone((was) => new Set(was).add(key));
  return <>{theirs.map((p) => {
    const key = `${p.from}:${p.seq}`;
    // It stays all turn, so it is one short line; the name is in Go's label.
    const name = view.players.find((x) => x.id === p.from)?.name ?? t('ui.game.notices.teammate');
    return <div key={key} className="m-fl m-note" role="status" data-testid="ping-notice">
      <LineIcon name="ping" size={18} />
      <span className="m-note-text">{t('ui.game.notices.teammatePing')}</span>
      <button type="button" className="m-btn m-note-act" data-testid="ping-go" aria-label={t('ui.game.notices.goToPing', { name })} onClick={() => { feel.select(); useGame.getState().jumpTo(p.hex); hide(key); }}>{t('ui.game.notices.go')}</button>
      <Close label={t('ui.game.common.dismiss')} onClose={() => hide(key)} />
    </div>;
  })}</>;
}

/** G17's line steps back (shell/shared.css) while your city's tray is the bottom surface: its status line carries it and Undo. */
export function Notices({ children }: { children?: ReactNode }) {
  useLanguage();
  const error = useGame((s) => s.error);
  const notice = useGame((s) => s.notice);
  const autosave = useGame((s) => s.autosaveNotice);
  const busy = useGame((s) => s.busy);
  const training = useGame((s) => !!s.training?.waiting);
  const resolvingToEnd = useGame((s) => s.resolvingToEnd);
  const pinging = useGame((s) => s.pingMode);
  const set = useGame((s) => s.set);
  // Another window holds this seat: its banner says so, and a refusal from here would only confuse it.
  const taken = useGame((s) => s.client?.kind === 'remote' && s.net?.conn === 'taken');
  useNoticeLifetime();
  const good = !!error?.startsWith('Save updated:');
  return <>
    {/* The engine is at work: the map takes no orders until it is done, as under the desktop's busy card. */}
    {busy && <div className="m-busy" data-testid="phone-busy-block" />}
    <div className="m-notes" data-testid="phone-notices">
      {/* The shell's other lines in this one column: a rival's point or era (moments/RivalNotice.tsx); a timed moment's
          strip and the loss notice come in by portal (moments/PhoneMoment.tsx MomentStrip, celebrate/LossesCard.tsx). */}
      {children}
      {busy && <div className={`m-fl m-note${training ? ' plate' : ''}`} role="status" data-testid="phone-busy">
        <span className="spinner" aria-hidden="true" />
        {training ? <TrainingWait /> : <span className="m-note-text">{busy}</span>}
        {resolvingToEnd && <button type="button" className="m-btn m-note-act" onClick={() => { feel.select(); useGame.getState().stopResolving(); }}>{t('ui.game.shell.stopAfterTurn')}</button>}
      </div>}
      {/* A refusal flows under its icon and × (kit/mobile.css, .flow) so it keeps to three lines at the 320 floor. */}
      {error && !taken && <div className={`m-fl m-note flow ${good ? 'good' : 'bad'}`} role="alert" data-testid="phone-error">
        <Icon name={good ? 'ui-check' : 'ui-alert'} size={16} />
        <span className="m-note-text wrap">{plainOrderError(error)}</span>
        <Close label={t('ui.game.common.dismiss')} testid="phone-error-close" onClose={() => set({ error: null })} />
      </div>}
      {notice && <div className="m-fl m-note done" role="status" data-testid="phone-decision">
        <Icon name="ui-check" size={16} />
        <span className="m-note-text wrap">{notice.text}</span>
        <button type="button" className="m-btn m-note-act" aria-label={t('ui.game.notices.undo')} onClick={() => { feel.select(); undoNotice(); }}>{t('ui.game.notices.undo')}</button>
      </div>}
      {autosave && <div className="m-fl m-note plate" role="status" data-testid="save-notice">
        <Icon name="ui-alert" size={16} />
        <span className="m-note-text wrap">{t('ui.game.notices.notSavedShort')}</span>
        {!inHarmonyApp() && <button type="button" className="m-btn m-note-act" onClick={() => { feel.select(); saveGameToFile(); set({ autosaveNotice: false }); }}>{t('ui.save.saveToFile')}</button>}
        <Close label={t('ui.game.common.dismiss')} onClose={() => set({ autosaveNotice: false })} />
      </div>}
      {pinging && <div className="m-fl m-note" role="status" data-testid="ping-hint">
        <LineIcon name="ping" size={18} />
        <span className="m-note-text">{t('ui.game.notices.tapPing')}</span>
        <Close label={t('ui.game.maptools.pingCancel')} onClose={() => useGame.getState().setPingMode(false)} />
      </div>}
      <TeammatePings />
    </div>
  </>;
}
