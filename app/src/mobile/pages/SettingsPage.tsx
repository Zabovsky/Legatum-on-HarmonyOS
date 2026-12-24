// Settings on a phone (docs/design/phone-native/02-spec.md, section 13): a page of grouped rows with crafted switches
// and sliders, never browser checkboxes or a dialog frame. Language, Sound, Play, Account; the version line at the foot.
// The same preferences as the desktop dialog (ui/SettingsDialog.tsx), read from the same stores.
import { useEffect, useState } from 'react';
import { buildLabel } from '../../buildLabel';
import { buildTime } from '../../buildTime';
import { CAMPAIGN_OFFER_AT, useCampaignOffers } from '../../campaigns';
import { playSound, useCombatFx, useHaptics, useSound, type SoundPrefs } from '../../feel';
import { hapticsAvailable } from '../../feel/haptics';
import { settingsSyncLine, shownSync, useUnsyncedGame } from '../../platform/accountFlow';
import { accountsEnabled, useAccount } from '../../platform/accounts';
import { fullscreenSupported, installApp, runningInstalled, setFullscreen, useDisplay } from '../../platform/display';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';
import { useAdvisor } from '../../ui/advisorModel';
import { Icon } from '../../ui/index';
import { LanguageSettingsPhone } from '../../ui/LanguageSettings';
import { useReducedMotion } from '../../ui/useReducedMotion';
import { inNativeApp } from '../../platform/phone';
import { LineIcon } from '../kit/lineIcons';
import { Page, SliderRow, SwitchRow } from '../kit/Page';

/** In the iPhone app the window is the app: Full screen and Install mean nothing there. */
const inApp = inNativeApp;

export function SettingsPage({ onClose, onAccount, modal = false }: { onClose: () => void; onAccount?: () => void; modal?: boolean }) {
  useLanguage();
  const sound = useSound();
  const update = (p: Partial<SoundPrefs>) => sound.update(p);
  const advisor = useAdvisor();
  const practised = Object.values(advisor.practice).some((n) => (n ?? 0) > 0);
  const [reset, setReset] = useState(false);
  useEffect(() => { if (!reset) return; const timer = window.setTimeout(() => setReset(false), 2500); return () => window.clearTimeout(timer); }, [reset]);
  const campaigns = useCampaignOffers();
  const fx = useCombatFx();
  const reduced = useReducedMotion();
  const haptics = useHaptics();
  const fullscreen = useDisplay((s) => s.fullscreen);
  const canInstall = useDisplay((s) => s.installPrompt !== null) && !runningInstalled() && !inApp();
  const canFullscreen = fullscreenSupported() && !inApp();
  const accountNow = useAccount();
  const { session } = accountNow;
  const syncState = shownSync(accountNow);
  const signedIn = !!session;
  const [unsynced] = useUnsyncedGame();
  // An older "off" switch reads as a slider at zero; moving it up turns that part back on.
  const part = (on: 'sfxOn' | 'musicOn', volume: 'sfx' | 'music') => sound[on] ? Math.round(sound[volume] * 100) : 0;

  return (
    <Page title={t('ui.settings.title')} onBack={onClose} backLabel={t('ui.settings.close')} modal={modal} className="m-settings" testid="settings-page">
      <h2 className="m-sec">{t('ui.lang.label')}</h2>
      <LanguageSettingsPhone />

      <h2 className="m-sec">{t('ui.settings.sound')}</h2>
      <ul className="m-rows">
        <li><SwitchRow label={t('ui.settings.sound')} on={!sound.muted} onChange={(on) => update({ muted: !on })} testid="settings-sound" /></li>
        <li><SliderRow label={t('ui.settings.effects')} ariaLabel={t('ui.settings.effectsVolume')} value={part('sfxOn', 'sfx')} disabled={sound.muted}
          onChange={(v) => update({ sfx: v / 100, sfxOn: v > 0 })} onRelease={() => playSound('commit')} /></li>
        <li><SliderRow label={t('ui.settings.music')} ariaLabel={t('ui.settings.musicVolume')} value={part('musicOn', 'music')} disabled={sound.muted}
          onChange={(v) => update({ music: v / 100, musicOn: v > 0 })} /></li>
      </ul>

      <h2 className="m-sec">{t('ui.settings.play')}</h2>
      <ul className="m-rows">
        <li><SwitchRow label={t('ui.settings.showAdvisor')} sub={t('ui.settings.advisorTips')} on={advisor.enabled} onChange={advisor.setEnabled} testid="settings-advisor" /></li>
        {(practised || reset) && <li>
          {reset ? <div className="m-row"><span className="m-row-text"><span className="m-status" role="status">{t('ui.settings.stepsAgain')}</span></span></div>
            : <button type="button" className="m-row" onClick={() => { advisor.resetPractice(); setReset(true); }}>
              <span className="m-row-text"><span className="m-row-line">{t('ui.settings.showEveryStep')}</span><small>{t('ui.settings.stepsKnown')}</small></span>
              <Icon name="ui-chevron-down" size={14} className="m-chev" />
            </button>}
        </li>}
        <li><SwitchRow label={t('ui.settings.offerCampaigns')} sub={t('ui.settings.campaignsNotePhone', { n: CAMPAIGN_OFFER_AT })} on={campaigns.enabled} onChange={campaigns.setEnabled} /></li>
        <li><SwitchRow label={t('ui.settings.mapAnimations')} sub={reduced ? t('ui.settings.reducedPhone') : t('ui.settings.animationsNote')}
          on={fx.enabled && !reduced} disabled={reduced} onChange={(on) => fx.update({ enabled: on })} testid="settings-animations" /></li>
        {hapticsAvailable() && <li><SwitchRow label={t('ui.settings.vibration')} on={haptics.enabled} onChange={haptics.setEnabled} testid="settings-vibration" /></li>}
        {canFullscreen && <li><SwitchRow label={t('ui.settings.fullScreen')} on={fullscreen} onChange={(on) => void setFullscreen(on)} /></li>}
        {canInstall && <li><button type="button" className="m-row" onClick={() => void installApp()}>
          <span className="m-row-text"><span className="m-row-line">{t('ui.settings.install')}</span><small>{t('ui.settings.ownWindow')}</small></span>
          <Icon name="ui-chevron-down" size={14} className="m-chev" />
        </button></li>}
      </ul>

      {accountsEnabled() && onAccount && <>
        <h2 className="m-sec">{t('ui.settings.account')}</h2>
        <ul className="m-rows">
          <li><button type="button" className="m-row" data-testid="settings-account" onClick={onAccount}>
            <span className="m-row-art m-emblem"><LineIcon name="account" /></span>
            <span className="m-row-text">
              <span className="m-row-line"><b>{signedIn ? session.account.email : t('ui.common.signIn')}</b></span>
              <small>{signedIn ? settingsSyncLine(syncState, !!unsynced) : t('ui.settings.keepAcross')}</small>
            </span>
            <Icon name="ui-chevron-down" size={14} className="m-chev" />
          </button></li>
        </ul>
      </>}

      <p className="m-foot-line" data-testid="settings-version">{buildTime ? `${buildLabel} · ${t('ui.common.lastUpdated', { time: buildTime })}` : buildLabel}</p>
    </Page>
  );
}
