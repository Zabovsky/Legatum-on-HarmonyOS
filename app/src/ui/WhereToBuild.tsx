// "Where to build this" (user, 2026-10-17): the question "which of my cities builds this fastest?" answered where the
// item is chosen, so nobody opens every city to compare. One line says the fastest city and its turns; a small list
// shows every city with its turns (progress already made counted), why one can't build it yet, and Build here / Queue
// here. The turns are the core's own (`whereToBuild.ts` picks them from the view; nothing is forecast here).
import { useMemo, type ReactNode } from 'react';
import { useGame } from '../store';
import { isGreatWork, itemKey, itemName } from '../data';
import { showsWhereToBuild, siteOffers, turnsWord, whereOrders, whereSummary, whereToBuild, type BuildSite, type WhereToBuild as Where } from '../whereToBuild';
import type { ProductionItem } from '../types';
import { feel } from '../feel';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import './whereToBuild.css';

/** The sites of one item for the viewer, from the live view and the orders given this turn. */
function useWhereToBuild(item: ProductionItem): Where | null {
  const view = useGame((s) => (s.views ? s.views[s.seat] : null));
  const orders = useGame((s) => s.orders[s.seat]);
  const key = itemKey(item);
  return useMemo(() => (view ? whereToBuild(view, item, orders ?? []) : null), [view, orders, key]);
}

function siteNote(s: BuildSite, cost: number): ReactNode {
  if (s.state === 'blocked' || s.state === 'elsewhere') return <span className="wtb-reason">{s.reason}</span>;
  if (s.short) return <><span className="wtb-bit wtb-reason">{s.reason}</span><span className="wtb-bit wtb-sub">{t('ui.city.whereBuild.queuedPos', { n: s.position ?? 0 })}</span></>;
  const parts: ReactNode[] = [];
  parts.push(s.waits ? <span key="t" className="wtb-turns none">{t('ui.city.whereBuild.waitsTomb')}</span> : s.turns === null ? <span key="t" className="wtb-turns none">{t('ui.city.whereBuild.noOutput')}</span> : <b key="t" className="wtb-turns">{turnsWord(s.turns)}</b>);
  if (s.state === 'later') parts.push(<span key="s" className="wtb-sub">{t('ui.city.whereBuild.onceResearched')}</span>);
  else if (s.state === 'building' && !s.waits) parts.push(<span key="s" className="wtb-sub">{s.pending ? t('ui.city.whereBuild.choosingEnds') : t('ui.city.whereBuild.buildingNow')}</span>);
  // A stopped city with nothing else to make holds the choice at the head of its queue.
  else if (s.state === 'queued' || (s.waits && s.position)) parts.push(<span key="s" className="wtb-sub">{t('ui.city.whereBuild.queuedPos', { n: s.position ?? 0 })}</span>);
  else if (s.stored > 0) parts.push(<span key="s" className="wtb-sub">{t('ui.city.whereBuild.alreadyMade', { stored: s.stored, cost })}</span>);
  if (s.replaces) parts.push(<span key="r" className="wtb-sub" title={t('ui.city.whereBuild.pausesTip', { name: s.replaces })}>{t('ui.city.whereBuild.pauses', { name: s.replaces })}</span>);
  else if (s.idle && s.state === 'ready' && !s.waits) parts.push(<span key="i" className="wtb-sub">{t('ui.city.whereBuild.cityIdle')}</span>);
  return <>{parts.map((p, i) => <span key={i} className="wtb-bit">{p}</span>)}</>;
}

/**
 * The line and the list. `here` is the city whose panel it sits in; `preview` is the read-only version for a
 * technology not yet researched (no buttons); `hideNone` drops the line when no city can build it; `onEdit` lets the panel keep the pointer's row in place when the
 * queue above it grows.
 */
export function WhereToBuild({ item, here, preview = false, onEdit, open, hideNone = false }: { item: ProductionItem; here?: number; preview?: boolean; onEdit?: (from: Element) => void; open?: boolean; hideNone?: boolean }) {
  useLanguage();
  const w = useWhereToBuild(item);
  const editOrders = useGame((s) => s.editOrders);
  const finished = useGame((s) => !!s.views?.[s.seat]?.finished);
  const faction = useGame((s) => { const v = s.views?.[s.seat]; return v?.players.find((p) => p.id === v.me)?.faction; });
  if (!w || !showsWhereToBuild(w)) return null;
  // Short of its resource, the card above is greyed and already says why.
  const short = w.sites.some((s) => s.cityId === here && s.short);
  const summary = whereSummary(w, here, !short);
  // A greyed card already says why; "no city can build it" under it adds nothing.
  if ((hideNone || short) && summary.kind === 'none') return null;
  const name = itemName(item, faction);
  const needsTile = (item.kind === 'Building' || item.kind === 'Wonder') && (isGreatWork(item.building) || item.building === 'YamRelayStation');
  const edit = (site: BuildSite, mode: 'build' | 'queue', from: Element) => {
    onEdit?.(from);
    feel.select();
    editOrders((orders, view) => whereOrders(orders, view, site.cityId, item, mode), 'queue');
  };
  const goTo = (site: BuildSite) => useGame.getState().select({ kind: 'city', id: site.cityId }, true);
  return (
    <details className={`wtb ${summary.kind}`} data-testid="where-to-build" data-item={itemKey(item)} open={open}>
      <summary>
        {/* Once the list is open and scrolled, its sticky head still says which item it is about. */}
        <span className="wtb-item">{name}</span>
        <span className="wtb-line" data-testid="where-line">{summary.text}</span>
        <span className="wtb-toggle">{t('ui.city.whereBuild.compareAll', { n: w.sites.length })}</span>
      </summary>
      <ul className="wtb-list" aria-label={t('ui.city.whereBuild.listAria', { name })}>
        {w.sites.map((s) => {
          const offers = siteOffers(w, s);
          const canAct = !preview && !finished && (offers.build || offers.queue);
          return (
            <li key={s.cityId} className={`wtb-row ${s.state}`} data-testid="wtb-row" data-city={s.cityId} data-state={s.state}>
              <span className="wtb-who">
                <button type="button" className="wtb-city" onClick={() => goTo(s)} title={t('ui.city.whereBuild.goTo', { name: s.name })}>{s.name}</button>
                
              </span>
              <span className="wtb-what">{w.fastest && s.turns === w.fastest.turns && ['ready', 'building', 'queued', 'later'].includes(s.state) && <span className="wtb-tag">{t('ui.city.whereBuild.fastest')}</span>}{siteNote(s, w.cost)}</span>
              {canAct && <span className="wtb-actions">
                {needsTile ? (
                  <button type="button" className="wtb-act" aria-label={t('ui.city.whereBuild.chooseTileAria', { name: s.name, item: name })} onClick={() => goTo(s)}>{t('ui.city.whereBuild.chooseTile', { name: s.name })}</button>
                ) : <>
                  {offers.build && <button type="button" className="wtb-act" aria-label={t('ui.city.whereBuild.buildHereAria', { name: s.name, item: name })} onClick={(e) => edit(s, 'build', e.currentTarget)}>{t('ui.city.whereBuild.buildHere')}</button>}
                  {offers.queue && <button type="button" className="wtb-act" aria-label={t('ui.city.whereBuild.queueHereAria', { name: s.name, item: name })} onClick={(e) => edit(s, 'queue', e.currentTarget)}>{t('ui.city.whereBuild.queueHere')}</button>}
                </>}
              </span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** The read-only version for a hovercard: the line and the first few cities as plain text (a hovercard is never clicked). */
export function WhereToBuildLine({ item }: { item: ProductionItem }) {
  useLanguage();
  const w = useWhereToBuild(item);
  if (!w || !showsWhereToBuild(w)) return null;
  const summary = whereSummary(w);
  const shown = w.sites.slice(0, 4);
  return (
    <div className="uc-where" data-testid="uc-where">
      <div className="uc-vs">{t('ui.city.whereBuild.lineTitle')}</div>
      <p><b>{summary.text}</b></p>
      <ul>
        {shown.map((s) => <li key={s.cityId}>{s.name}: {s.turns !== null ? turnsWord(s.turns) : s.waits ? t('ui.city.whereBuild.waitsTombLower') : s.reason ?? t('ui.city.whereBuild.noOutput')}</li>)}
        {w.sites.length > shown.length && <li>{w.sites.length - shown.length === 1 ? t('ui.city.whereBuild.moreOne') : t((w.sites.length - shown.length) % 10 >= 2 && (w.sites.length - shown.length) % 10 <= 4 && ((w.sites.length - shown.length) % 100 < 12 || (w.sites.length - shown.length) % 100 > 14) ? 'ui.city.whereBuild.moreFew' : 'ui.city.whereBuild.moreMany', { n: w.sites.length - shown.length })}</li>}
      </ul>
    </div>
  );
}
