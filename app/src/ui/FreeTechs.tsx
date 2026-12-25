// A rival's Share the Learning left this empire free technologies to choose. Two pieces: the prompt,
// Civ 6's leader screen with the broadcasting leader's portrait (the alarm pattern of a war
// declaration, as it is good news), which comes back every turn until the choice is made; and the
// picker, where every currently researchable technology is lit (free picks use `tech_available`) and the
// choice is confirmed. Nothing is chosen for a human. Rules: core `rules::actions`; the order is
// `Action::ChooseFreeTechs`, which resolves when the turn ends.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { PlayerBadge } from './PlayerBadge';
import { FACTION_INFO, TECH_NAME } from '../data';
import { empireOfPlayer, empireTitle, unmetPlayer } from '../empires';
import { chooseFreeTechs, freeTechAllowed, freeTechGrant, freeTechTarget, pickState, techCount, togglePick } from '../goalActions';
import { t } from '../l10n';
import { possessiveName } from '../plural';
import { eraName, eraNumeral, researchCatalog } from './eraResearch';
import { answerDecision } from '../notice';
import { pendingAlarms, useGame } from '../store';
import { playerColor, playerInk } from '../theme';
import type { TechId } from '../types';
import { Amount } from './Amounts';
import { Icon, Kbd } from './bits';
import { PortraitFrame, PortraitRoundel } from './premium';
import { closeTips } from './Tip';
import { useCoarsePointer } from './useCoarsePointer';
import '../celebrate/alarm.css';
import './goalActions.css';

/** The viewer's pending free-technology grant that no ordered choice has spent yet. */
function useFreeTechs() {
  const view = useGame((s) => (s.views ? s.views[s.seat] : null));
  const orders = useGame((s) => s.orders[s.seat] ?? []);
  return { view, ...freeTechGrant(view, orders) };
}

/** Keys wait this long after the prompt appears, so a Return already on its way can't skip it. */
const ARM_MS = 600;

/** The prompt: the broadcaster's portrait over "Choose 3 technologies". It reopens every turn until chosen. */
export function FreeTechsPrompt() {
  const { view, free, ordered } = useFreeTechs();
  const observerActive = useGame((s) => s.observer.active);
  const seat = useGame((s) => s.seat);
  const prompted = useGame((s) => s.freeTechsPrompted[s.views?.[s.seat]?.me ?? -1]);
  const open = useGame((s) => s.freeTechsOpen);
  const alarms = useGame(pendingAlarms);
  const set = useGame((s) => s.set);
  const touch = useCoarsePointer();
  const primary = useRef<HTMLButtonElement>(null);
  const [armed, setArmed] = useState(false);
  const title = useId();
  const up = !observerActive && !!view && !!free && !ordered && !open && !view.finished && prompted !== view.turn && alarms.length === 0;
  const dismiss = () => { if (view) set({ freeTechsPrompted: { ...useGame.getState().freeTechsPrompted, [view.me]: view.turn } }); };
  const choose = () => { dismiss(); set({ freeTechsOpen: true }); };
  useEffect(() => {
    if (!up) return;
    closeTips();
    setArmed(false);
    primary.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setArmed(true), ARM_MS);
    return () => clearTimeout(timer);
  }, [up, seat]);
  useEffect(() => {
    if (!up) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return;
      const onControl = e.key === 'Enter' && (e.target as HTMLElement | null)?.closest?.('button, a[href]');
      if (onControl && armed) return;
      e.preventDefault();
      e.stopPropagation();
      if (!armed || e.repeat || e.isComposing) return;
      if (e.key === 'Enter') choose(); else dismiss();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  });
  if (!up || !view || !free) return null;
  const from = free.from !== null ? view.players.find((p) => p.id === free.from) : undefined;
  // A broadcast from an empire you haven't met: no portrait, people or motto, only "an unknown empire".
  const hidden = !!from && unmetPlayer(view, from.id);
  const n = freeTechTarget(view);
  const captured = free.captured != null && free.choices?.length ? view.cities.find((c) => c.id === free.captured)?.name ?? t('ui.tech.free.aCity') : null;
  return <div className="alarm-screen ally signal" role="alertdialog" aria-modal="true" aria-labelledby={title} data-game-overlay data-testid="free-techs-prompt" data-armed={armed ? '' : undefined}>
    <div className="alarm-sheet">
      <div className="alarm-crests portraits solo" aria-hidden="true" style={{ ['--pc' as string]: playerInk(from?.id ?? view.me) }}>
        <span className="alarm-banner" />
        <span className="alarm-rays" />
        {from && !hidden && <span className="alarm-crest alarm-leader" style={{ ['--pc' as string]: playerColor(from.id) }}>
          <PortraitFrame faction={from.faction} crestSize={46} crestColor={playerColor(from.id)}><PlayerBadge id={from.id} /></PortraitFrame>
        </span>}
      </div>
      <div className="alarm-title">
        <h1 id={title}>{t('ui.tech.free.choose', { count: techCount(n) })}</h1>
        {captured && <p className="alarm-empire">{t('ui.tech.free.captured', { city: captured })}</p>}
        {from && !captured && <p className="alarm-empire">{t('ui.tech.free.shared', { who: hidden ? t('ui.tech.free.unknown') : empireTitle(view, from.team), count: techCount(free.pending) })}</p>}
        {from && !hidden && <p className="alarm-motto">“{FACTION_INFO[from.faction].motto}”</p>}
      </div>
      <div className="alarm-actions">
        <button ref={primary} className="btn primary alarm-primary" onClick={choose}>
          {t('ui.tech.free.choose', { count: techCount(n) })}{!touch && <Kbd>Return</Kbd>}
        </button>
        {!touch && <span className="alarm-esc"><Kbd>Esc</Kbd>{t('ui.tech.free.later')}</span>}
      </div>
      <div className="alarm-body">
        <ul className="alarm-facts free-techs-facts">
          <li className="alarm-fact good strong"><Icon name="ui-trend-up" size={12} className="ui-mark" /> {t('ui.tech.free.factFree')}</li>
          <li className="alarm-fact neutral">{captured ? t('ui.tech.free.pickAthens') : t('ui.tech.free.pickAny')}</li>
          <li className="alarm-fact neutral">{t('ui.tech.free.stays')}</li>
        </ul>
      </div>
    </div>
  </div>;
}

/** The picker: every technology you can take now, grouped by era, your picks numbered. */
export function FreeTechPicker() {
  const { view, free } = useFreeTechs();
  const observerActive = useGame((s) => s.observer.active);
  const open = useGame((s) => s.freeTechsOpen);
  const set = useGame((s) => s.set);
  const [chosen, setChosen] = useState<TechId[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const touch = useCoarsePointer();
  const title = useId();
  const up = !observerActive && open && !!view && !!free && !view.finished;
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!up || !el) return;
    setChosen([]);
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeTips();
    el.showModal();
    // Always opens at the first era's heading, never wherever a previous visit or the focus left it.
    el.querySelector('.ftp-body')?.scrollTo(0, 0);
    return () => { el.close(); if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, [up]);
  if (!up || !view || !free) return null;
  const research = view.research;
  const from = free.from !== null ? view.players.find((p) => p.id === free.from) : undefined;
  const hidden = !!from && unmetPlayer(view, from.id);
  const allowed = freeTechAllowed(view);
  const target = freeTechTarget(view);
  const left = target - chosen.length;
  const cost = (t: TechId) => view.research.catalog.find((o) => o.tech === t)?.cost.total ?? null;
  const close = () => set({ freeTechsOpen: false });
  const take = () => {
    if (left !== 0) return;
    const techs = chosen;
    set({ freeTechsOpen: false });
    answerDecision(t('ui.tech.free.ordered', { count: techCount(techs.length), names: techs.map((tech) => TECH_NAME[tech]).join(', ') }),
      (orders) => chooseFreeTechs(orders, techs), undefined, 'queue');
  };
  const visibleCatalog = researchCatalog(research);
  const eras = [...new Set([research.era, ...visibleCatalog.filter((o) => o.researchable).map((o) => o.era)])].sort((a, b) => a - b);
  return <dialog ref={dialog} className="modal free-tech-picker" aria-labelledby={title} data-testid="free-tech-picker"
    onCancel={(e) => { e.preventDefault(); close(); }}
    onKeyDown={(e) => { if (e.key === 'Enter' && left === 0 && !(e.target as HTMLElement).closest('.ftp-tech')) { e.preventDefault(); take(); } }}>
    <header className="ftp-head">
      {from && !hidden && <PortraitRoundel faction={from.faction} size={44} color={playerColor(from.id)} />}
      <div>
        <h2 id={title}>{t('ui.tech.free.pickerTitle', { count: techCount(target) })}</h2>
        <p>{allowed ? t('ui.tech.free.spoils') : `${from ? (hidden ? t('ui.tech.free.fromUnknown') : t('ui.tech.free.fromBroadcast', { who: possessiveName(empireOfPlayer(view, from.id)) })) : ''}${t('ui.tech.free.chooseMet')}`}</p>
      </div>
      <div className="ftp-count" role="status" aria-live="polite">
        <span className="ftp-pips" aria-hidden="true">{Array.from({ length: target }, (_, i) => <i key={i} className={i < chosen.length ? 'on' : ''} />)}</span>
        <b>{t('ui.tech.free.chosenOf', { n: chosen.length, total: target })}</b>{t('ui.tech.free.chosen')}
      </div>
    </header>
    <div className="ftp-body">
      {eras.map((era) => {
        const eraTechs = visibleCatalog.filter((o) => o.era === era && (era === research.era || o.researchable));
        const knownInEra = eraTechs.filter((o) => research.known.includes(o.tech)).length;
        return <section key={era} className="ftp-era" aria-label={t('ui.tech.eraOf', { era: eraName(era) })}>
          <h3>{t('ui.tech.eraOf', { era: eraName(era) })} <span className="muted">· {era === research.era ? t('ui.tech.free.eraKnown', { known: research.era_known, total: research.era_total }) : t('ui.tech.free.openBranch', { known: knownInEra })}</span></h3>
          <div className="ftp-list">
            {eraTechs.map(({ tech, researchable }) => {
              const state = pickState(research, chosen, tech, allowed);
              const full = state === 'open' && chosen.length >= target;
              const price = cost(tech);
              return <button key={tech} className={`ftp-tech ${state}${full ? ' full' : ''}`} aria-pressed={state === 'chosen'} aria-disabled={state === 'known' || state === 'blocked' || full}
                data-tech={tech} data-state={state}
                title={state === 'known' ? t('ui.tech.free.alreadyKnown') : full ? t('ui.tech.free.chosenFull', { n: target }) : undefined}
                onClick={() => { if (state !== 'known' && state !== 'blocked') setChosen((c) => togglePick(research, c, tech, target, allowed)); }}>
                <span className="ftp-mark" aria-hidden="true">
                  {state === 'chosen' ? <b>{chosen.indexOf(tech) + 1}</b> : state === 'known' ? <Icon name="ui-check" size={12} /> : <b>{eraNumeral(era)}</b>}
                </span>
                <span className="ftp-name">{TECH_NAME[tech]}</span>
                <span className="ftp-note">
                  {state === 'known' ? t('ui.tech.free.known')
                    : state === 'blocked' ? (allowed && researchable ? t('ui.tech.free.notAthens') : t('ui.tech.free.learnEarlier'))
                    : <>{price !== null && <s><Amount n={price} unit="Science" /></s>}{t('ui.tech.free.free')}</>}
                </span>
              </button>;
            })}
          </div>
        </section>;
      })}
    </div>
    <footer className="ftp-foot">
      <button ref={confirm} className="btn primary" disabled={left !== 0} onClick={take}>
        {t('ui.tech.free.take', { count: techCount(target) })}{!touch && left === 0 && <> <Kbd>Return</Kbd></>}
      </button>
      <span className="ftp-why" role="status">{left > 0 ? t('ui.tech.free.chooseMore', { n: left }) : t('ui.tech.free.arrive')}</span>
      <button className="btn" onClick={close}>{t('ui.tech.free.laterBtn')}{!touch && <> <Kbd>Esc</Kbd></>}</button>
    </footer>
  </dialog>;
}
