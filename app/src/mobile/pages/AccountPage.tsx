// Account on a phone (the menu's Account or Sign in row, and Settings' Account row): a page, never the desktop dialog.
// Signed out it asks for an email, then the 6-digit code, with the step's one filled button in the dock. Signed in it
// lists the synced games as rows (a tap continues one; its × removes it on a second tap), then Sign out, and Delete
// account armed by a second tap. The steps are the desktop dialog's (platform/accountFlow.ts).
import { useEffect, useRef, useState } from 'react';
import { leaderPortraitUrl } from '../../brand/ornaments';
import { calendarLabel } from '../../data';
import { feel } from '../../feel';
import { refreshCloudSaves, signOut } from '../../platform/accounts';
import { accountStatusBad, accountStatusLabel, cloudPeoplesLabel, cloudSaveFaction, savedDay, savesListLine, useAccountFlow } from '../../platform/accountFlow';
import { PRIVACY_URL } from '../../platform/gameUpload';
import type { SaveFile } from '../../store';
import { Icon } from '../../ui/index';
import { LineIcon } from '../kit/lineIcons';
import { Page, Portrait } from '../kit/Page';
import { useTwoTap } from '../kit/useTwoTap';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';
import './turnPages.css';

export function AccountPage({ onClose, onHostSave, modal = true }: { onClose: () => void; onHostSave?: (save: SaveFile) => void; modal?: boolean }) {
  useLanguage();
  const flow = useAccountFlow({ onClose, onHostSave });
  const { session, cloudSaves, loadingSaves, step, email, code, devCode, busy, resumingId, importable, importing, error } = flow;
  // Delete account and a synced game's × are asked by a second tap (never a double tap: kit/useTwoTap.ts).
  const del = useTwoTap(5000);
  const [deleting, setDeleting] = useState(false);
  // The synced game whose × was tapped once: the second tap removes it (a save is never deleted by one tap).
  const remove = useTwoTap<string>();
  const removing = remove.armed;
  const emailField = useRef<HTMLInputElement>(null);
  // Signing in starts with the email: the field takes focus when the page opens (and when Change email goes back).
  const onEmailStep = !session && step === 'email';
  useEffect(() => { if (onEmailStep) emailField.current?.focus({ preventScroll: true }); }, [onEmailStep]);
  const removeTap = (id: string) => {
    if (!remove.tap(id)) return;
    feel.commit();
    void flow.removeSave(id);
  };
  const back = () => { if (!busy && !resumingId) onClose(); };

  const importRow = importable && <li data-testid="import-local-save">
    <div className="m-row">
      <span className="m-row-art m-emblem"><LineIcon name="save" /></span>
      <span className="m-row-text"><span className="m-row-line"><b>{t('ui.common.turn', { n: importable.turn })}</b> {t('ui.account.onThisPhone')}</span><small>{cloudPeoplesLabel(importable)} · {t('ui.account.notSynced')}</small></span>
      <button type="button" className="m-btn m-row-btn" disabled={importing || busy} onClick={() => void flow.importLocal()}>{importing ? t('ui.account.syncing') : t('ui.account.sync')}</button>
    </div>
  </li>;
  const alert = error && <p className="m-alert" role="alert">{error}</p>;

  if (!session) {
    const onEmail = step === 'email';
    const submit = (e: React.FormEvent) => { e.preventDefault(); feel.select(); void (onEmail ? flow.sendCode() : flow.submitCode()); };
    return (
      <Page modal={modal} title={t('ui.common.signIn')} backLabel={t('ui.account.closeSignIn')} onBack={back} className="m-account" testid="account-page"
        dock={<>
          {!onEmail && <button type="button" className="m-link m-dock-link" disabled={busy} onClick={flow.changeEmail}>{t('ui.account.changeEmail')}</button>}
          <button type="submit" form="m-account-form" className="m-go" data-primary-action disabled={busy}>{onEmail ? (busy ? t('ui.account.sending') : t('ui.account.sendCode')) : busy ? t('ui.account.signingIn') : t('ui.common.signIn')}</button>
        </>}>
        <form id="m-account-form" onSubmit={submit}>
          {onEmail ? <>
            <p className="m-hint">{t('ui.account.phoneLede')}</p>
            <label className="m-label" htmlFor="m-account-email">{t('ui.account.emailAddress')}</label>
            <div className="m-field"><input ref={emailField} id="m-account-email" className="m-input" type="email" autoComplete="email" placeholder="you@example.com" value={email} disabled={busy}
              aria-invalid={!!error || undefined} onChange={(e) => flow.setEmail(e.target.value)} /></div>
          </> : <>
            <p className="m-hint">{t('ui.account.codeSentLead')}<b>{email.trim()}</b>{t('ui.account.codeSentTail')}</p>
            {devCode && <p className="m-hint" data-testid="dev-code-hint">{t('ui.account.devCode')} <b>{devCode}</b></p>}
            <label className="m-label" htmlFor="m-account-code">{t('ui.account.codeLabel')}</label>
            <div className="m-field"><input id="m-account-code" className="m-input m-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="000000"
              value={code} disabled={busy} aria-invalid={!!error || undefined} onChange={(e) => flow.setCode(e.target.value)} /></div>
          </>}
        </form>
        {alert}
        <p className="m-foot-line">{t('ui.account.privacyNote')} <a className="m-privacy" href={PRIVACY_URL} target="_blank" rel="noreferrer">{t('ui.title.privacy')}</a></p>
      </Page>
    );
  }

  const listLine = savesListLine(flow, !!importable, 'Tap');
  return (
    <Page modal={modal} title={t('ui.common.account')} backLabel={t('ui.account.closeAccount')} onBack={back} side={<span role="status" className={accountStatusBad(flow) ? 'm-bad' : undefined}>{accountStatusLabel(flow, !!importable)}</span>} className="m-account" testid="account-page">
      <p className="m-hint m-account-email" data-testid="account-email">{session.account.email}</p>
      <h2 className="m-sec">{t('ui.account.syncedGames')}
        <span className="m-grow" />
        <button type="button" className="m-link m-sec-link" aria-disabled={loadingSaves} onClick={() => { if (!loadingSaves) void refreshCloudSaves(); }}>{loadingSaves ? t('ui.account.refreshing') : t('ui.account.refresh')}</button>
      </h2>
      {listLine && <p className="m-hint m-account-empty">{listLine}</p>}
      {(cloudSaves.length > 0 || importRow) && <ul className="m-rows" data-testid="cloud-saves-list">
          {cloudSaves.map((s) => {
            const name = cloudPeoplesLabel(s);
            const faction = cloudSaveFaction(s);
            const armed = removing === s.campaignId;
            const off = resumingId !== null || busy;
            return <li key={s.campaignId} data-testid="cloud-save">
              <div className={`m-row m-save${armed ? ' armed' : ''}`}>
                <button type="button" className="m-row m-save-go" disabled={off} aria-label={t('ui.account.continueAria', { name, turn: s.turn })} onClick={() => { feel.select(); void flow.resume(s); }}>
                  <Portrait url={faction ? leaderPortraitUrl(faction) : null} size={40} className="m-row-art" />
                  <span className="m-row-text"><span className="m-row-line"><b>{name}</b> · <span className="m-save-turn">{t('ui.common.turn', { n: s.turn })}</span></span>
                    <small>{resumingId === s.campaignId ? t('ui.account.loading') : armed ? t('ui.account.removeAgain', { press: t('ui.account.pressTap') }) : [calendarLabel(s.turn), savedDay(s.savedAt)].filter(Boolean).join(' · ')}</small></span>
                  <Icon name="ui-chevron-down" size={14} className="m-chev" />
                </button>
                <button type="button" className={`m-x${armed ? ' armed' : ''}`} data-testid="cloud-save-remove" disabled={off}
                  aria-label={armed ? t('ui.account.tapAgainRemove', { name }) : t('ui.account.removeAria', { name })} onClick={() => removeTap(s.campaignId)}><Icon name="ui-cross" size={14} /></button>
              </div>
            </li>;
          })}
          {importRow}
        </ul>}
      {alert}
      <ul className="m-rows m-account-foot">
        <li><button type="button" className="m-row" disabled={busy} onClick={() => { feel.select(); void signOut(); }}>
          <span className="m-row-art m-emblem"><LineIcon name="exit" /></span>
          <span className="m-row-text"><span className="m-row-line">{t('ui.account.signOut')}</span><small>{t('ui.account.signOutKeep')}</small></span>
        </button></li>
        <li><button type="button" className={`m-row m-danger-row${del.armed || deleting ? ' armed' : ''}`} data-testid="account-delete" disabled={busy}
          onClick={() => {
            if (!del.tap(true)) return;
            setDeleting(true);
            void flow.removeAccount().then(() => setDeleting(false));
          }}>
          <span className="m-row-art m-emblem"><Icon name="ui-cross" size={16} /></span>
          <span className="m-row-text"><span className="m-row-line">{busy && deleting ? t('ui.account.deleting') : del.armed ? t('ui.account.tapAgainDelete') : t('ui.account.deleteAccount')}</span>
            <small>{del.armed ? t('ui.account.deleteSubArmed') : t('ui.account.deleteSub')}</small></span>
        </button></li>
      </ul>
    </Page>
  );
}
