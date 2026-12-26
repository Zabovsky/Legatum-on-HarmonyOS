// The menu: the sheet the menu medallion opens (docs/design/phone-native/02-spec.md, section 13). Your people and the
// turn at its head, then one 52 px row per place to go. Nothing in it is the next action, so it has no filled button;
// leaving the game is a quiet row at the end. Rows that open a dialog or page put the sheet away first.
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { endTurn } from '../../gameOutcome';
import { leaderPortraitUrl } from '../../brand/ornaments';
import { calendarLabel, factionName } from '../../data';
import { feel } from '../../feel';
import { speechRecognitionSupported } from '../../liveFeedback';
import { hostedRoomId } from '../../net/hosting';
import { listedRoomName } from '../../net/roomName';
import { accountsEnabled, getCampaignOwner, useAccount } from '../../platform/accounts';
import { shownSync } from '../../platform/accountFlow';
import { harmonyBridge, inHarmonyApp } from '../../platform/app';
import { exportRetainedHistories } from '../../platform/archive';
import { listCampaignTurns } from '../../platform/autosaveStore';
import { currentCampaign, isReadOnlyObserver, useGame } from '../../store';
import { Icon } from '../../ui/index';
import { LineIcon, type LineIconName } from '../kit/lineIcons';
import { openGuide, pickSaveFile, saveGameToFile, saveHostedGameToFile } from '../shared';
import { accountRow, keptLine, menuRows, type MenuDialog, type MenuRowId, type MoreRowId } from './menuRows';
import { currentGameUnchanged } from '../../saveErrors';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';

/** The menu medallion in the top row. */
export function MenuMedallion({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  useLanguage();
  return (
    <button type="button" className="m-fl m-med m-menu" aria-label={t('ui.common.menu')} aria-haspopup="dialog" aria-expanded={open} data-advisor-target="menu" data-testid="menu-medallion"
      onClick={() => { onOpen(); feel.select(); }}>
      <LineIcon name="menu" size={20} />
    </button>
  );
}

interface RowProps { icon: ReactNode; label: ReactNode; sub?: ReactNode; value?: ReactNode; onTap: () => void; className?: string; testid?: string; expanded?: boolean }

function Row({ icon, label, sub, value, onTap, className, testid, expanded }: RowProps) {
  return (
    <li>
      <button type="button" className={`m-row${className ? ` ${className}` : ''}`} data-testid={testid} aria-expanded={expanded} onClick={onTap}>
        <span className="m-row-art m-emblem">{icon}</span>
        <span className="m-row-text"><span className="m-row-line"><b>{label}</b></span>{sub && <small>{sub}</small>}</span>
        {value != null && <span className="m-row-val">{value}</span>}
        {expanded === undefined ? <Icon name="ui-chevron-down" size={14} className="m-chev" />
          : <Icon name={expanded ? 'ui-chevron-up' : 'ui-chevron-down'} size={14} className="m-chev-v" />}
      </button>
    </li>
  );
}

const line = (name: LineIconName) => <LineIcon name={name} />;

export function MenuSheet({ onClose, onDialog }: { onClose: () => void; onDialog: (which: MenuDialog) => void }) {
  useLanguage();
  const view = useGame((s) => s.views?.[s.seat]);
  const kind = useGame((s) => s.client?.kind);
  const hostHere = useGame((s) => !!s.net?.status.is_local);
  // God view hides the Research medallion's own tree, so the menu is its way in (as on desktop).
  const godView = useGame((s) => s.observer.active && s.observer.perspective === 'god');
  const readOnly = useGame(isReadOnlyObserver);
  const liveFeedbackEnabled = useGame((s) => s.liveFeedbackEnabled);
  const setLiveFeedbackEnabled = useGame((s) => s.setLiveFeedbackEnabled);
  const hash = useGame((s) => s.lastHash);
  const accountNow = useAccount();
  const { session } = accountNow;
  const syncState = shownSync(accountNow);
  const [moreOpen, setMoreOpen] = useState(false);
  const [armed, setArmed] = useState(false);
  const disarm = useRef<number | undefined>(undefined);
  const lastMore = useRef<HTMLLIElement>(null);
  // The earliest turn Load an earlier turn can go back to, so its line says what is true in this game.
  const [earliest, setEarliest] = useState<number | null | undefined>(undefined);
  const turnNow = view?.turn;
  useEffect(() => () => window.clearTimeout(disarm.current), []);
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  useEffect(() => {
    if (kind !== 'wasm' || turnNow === undefined || turnNow < 2) return;
    let live = true;
    void listCampaignTurns(currentCampaign()).then((list) => {
      const turns = list.map((row) => row.turn).filter((turn) => turn < turnNow);
      if (live) setEarliest(turns.length ? Math.min(...turns) : null);
    }).catch(() => { if (live) setEarliest(null); });
    return () => { live = false; };
  }, [kind, turnNow]);
  useEffect(() => { if (moreOpen) lastMore.current?.scrollIntoView?.({ block: 'nearest' }); }, [moreOpen]);
  if (!view) return null;

  const s = useGame.getState;
  const room = kind === 'remote' && hostHere ? hostedRoomId() : null;
  const listed = room ? listedRoomName(room) : null;
  const signedIn = !!session && accountsEnabled();
  const { rows, more } = menuRows({
    kind, hostHere, turn: view.turn, godView, accounts: accountsEnabled(), listed: !!listed, hash: !!hash,
    liveFeedback: !readOnly && kind !== 'remote' && speechRecognitionSupported(),
  });
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  const portrait = faction ? leaderPortraitUrl(faction, true) : null;
  const large = faction ? leaderPortraitUrl(faction) : null;
  const cities = view.cities.filter((c) => c.owner === view.me).length;
  const go = (then: () => void) => () => { onClose(); then(); feel.select(); };
  const dialog = (which: MenuDialog) => () => { onDialog(which); feel.select(); };
  const fail = (e: unknown) => s().set({ error: String(e) });
  const owned = getCampaignOwner(currentCampaign()) === session?.account.id;
  const account = accountRow(signedIn, owned, syncState);
  const moreLabel: Record<MoreRowId, string> = { load: t('ui.menu.loadFromFilePhone'), history: t('ui.menu.exportHistory') };
  // In the HarmonyOS app a file save is a system download over the game (see GameMenu.tsx): the menu keeps the
  // autosave instead, and the native file bridge is stage 4 (plan.md Ч-09).
  const harmony = inHarmonyApp();

  const row = (id: MenuRowId): ReactNode => {
    switch (id) {
      case 'settings': return <Row key={id} testid="menu-settings" icon={line('settings')} label={t('ui.menu.settings')} sub={t('ui.menu.settingsSub')} onTap={dialog('settings')} />;
      case 'liveFeedback': return <Row key={id} testid="menu-live-feedback" icon={line('mic')} label={t('ui.menu.liveFeedbackPhone')}
        sub={t('ui.menu.liveFeedbackSub')} value={liveFeedbackEnabled ? t('ui.common.on') : t('ui.common.off')}
        onTap={go(() => setLiveFeedbackEnabled(!liveFeedbackEnabled))} />;
      case 'account': return <Row key={id} testid="menu-account" icon={line('account')} label={account.label} sub={account.sub} onTap={dialog('account')} />;
      case 'guide': return <Row key={id} testid="menu-guide" icon={line('guide')} label={t('ui.menu.howToPlay')} sub={t('ui.menu.rulebook')} onTap={go(openGuide)} />;
      case 'research': return <Row key={id} icon={<Icon name="milestone-six-techs" size={20} />} label={t('ui.menu.research')} onTap={go(() => s().set({ techOpen: true }))} />;
      case 'cities': return <Row key={id} testid="menu-cities" icon={<Icon name="city" size={20} />} label={t('ui.menu.cities')} sub={t('ui.menu.citiesSub')} value={cities} onTap={go(() => s().set({ citiesOpen: true }))} />;
      case 'earlier': return <Row key={id} testid="menu-earlier" icon={line('earlier')} label={t('ui.menu.earlierPhone')} sub={earliest === undefined ? null : earliest === null ? t('ui.earlier.noneYet') : t('ui.earlier.backAsFar', { turn: earliest })} onTap={dialog('earlier')} />;
      case 'save': return harmony
        ? <Row key={id} testid="menu-save" icon={line('save')} label={t('ui.menu.saveGame')} onTap={go(() => s().saveNow())} />
        : <Row key={id} testid="menu-save" icon={line('save')} label={t('ui.menu.saveToFilePhone')} onTap={go(saveGameToFile)} />;
      case 'saveHosted': return <Row key={id} testid="menu-save" icon={line('save')} label={t('ui.menu.saveToFilePhone')} sub={t('ui.menu.saveHostedSub')} onTap={go(() => void saveHostedGameToFile())} />;
      case 'listed': return <li key={id}><div className="m-row" data-testid="menu-listed">
        <span className="m-row-art m-emblem">{line('listed')}</span>
        <span className="m-row-text"><span className="m-row-line">{t('ui.menu.listedAsLead')} <b>{t('ui.menu.listedQuoted', { name: listed ?? '' })}</b></span><small>{t('ui.menu.listedSub')}</small></span>
      </div></li>;
      case 'more': return <li key={id} className="m-menu-more" ref={lastMore}>
        <ul className="m-rows">
          <Row icon={line('more')} className="quiet" testid="menu-more" label={t('ui.menu.more')} expanded={moreOpen}
            sub={moreOpen || !more.length ? null : more.filter((m) => !(harmony && m === 'load')).map((m) => moreLabel[m]).join(', ')} onTap={() => setMoreOpen(!moreOpen)} />
          {moreOpen && more.filter((m) => !(harmony && m === 'load')).map((m) => <Row key={m} icon={line(m)} label={moreLabel[m]} testid={`menu-${m}`}
            sub={m === 'load' ? t('ui.menu.replacesGame') : t('ui.menu.historySub')}
            onTap={m === 'load'
              ? go(() => pickSaveFile((save) => s().loadSave(save, true), (msg) => s().set({ error: currentGameUnchanged(msg) })))
              : go(() => void exportRetainedHistories(s().client?.archive?.()).catch(fail))} />)}
        </ul>
        {moreOpen && (hash || kind === 'remote') && <p className="m-menu-state">{kind === 'remote' && t('ui.menu.onlineGame')}{kind === 'remote' && hash && ' · '}{hash && <span className="mono">{t('ui.menu.checkCode', { hash: hash.slice(0, 10) })}</span>}</p>}
      </li>;
      case 'exit': return <Fragment key={id}>
        <Row testid="menu-exit" className="quiet" icon={line('exit')} label={t('ui.menu.exit')} onTap={go(() => { s().saveNow(); s().goto('title'); })} />
        {harmony && <Row testid="menu-exit-app" className="quiet" icon={line('exit')} label={t('ui.menu.exitApp')}
          onTap={() => { onClose(); s().saveNow(); if (window.confirm(t('ui.menu.exitAppConfirm'))) harmonyBridge()?.exit?.(); }} />}
      </Fragment>;
      case 'leave': return <Row key={id} testid="menu-leave" className="quiet" icon={line('exit')} label={t('ui.menu.leave')} sub={t('ui.menu.leaveSub')} onTap={go(() => s().leaveOnline())} />;
      case 'end': return <Row key={id} testid="menu-end" className={`quiet${armed ? ' armed' : ''}`} icon={line('exit')}
        label={armed ? t('ui.menu.tapAgainEnd') : t('ui.menu.endEveryone')}
        sub={armed ? t('ui.menu.endArmedSub') : t('ui.menu.endSub')}
        onTap={() => {
          // Ending everyone's game asks first, as the desktop menu does: here the first tap arms it, the second ends it.
          if (!armed) { setArmed(true); feel.select(); window.clearTimeout(disarm.current); disarm.current = window.setTimeout(() => setArmed(false), 4000); return; }
          onClose(); s().leaveOnline(); feel.commit();
        }} />;
    }
  };

  return <>
    <div className="m-dim" aria-hidden="true" onClick={onClose} />
    <section className="m-fl m-sheet m-menu-sheet" role="dialog" aria-label={t('ui.common.menu')} data-testid="menu-sheet" data-game-overlay="">
      <header className="m-menu-head">
        {portrait ? <img className="m-menu-portrait" src={portrait} srcSet={large && large !== portrait ? `${portrait} 112w, ${large} 360w` : undefined} sizes="52px" alt="" width={52} height={52} draggable={false} />
          : <span className="m-menu-portrait" />}
        <span className="m-menu-who">
          <h2>{faction ? factionName(faction) : t('ui.common.menu')}</h2>
          <span className="m-mut">{t('ui.common.turn', { n: endTurn(view) })} · {calendarLabel(endTurn(view))}</span>
          <span className="m-mut" data-testid="menu-kept">{keptLine(kind, hostHere, signedIn, owned, syncState)}</span>
        </span>
        <button type="button" className="m-x" aria-label={t('ui.menu.closeMenu')} onClick={onClose}><Icon name="ui-cross" size={16} /></button>
      </header>
      <div className="m-sheet-body">
        <ul className="m-rows">{rows.map(row)}</ul>
      </div>
    </section>
  </>;
}
