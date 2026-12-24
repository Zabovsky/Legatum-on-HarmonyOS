// The Cities overview (user, 2026-10-17): "which cities have the highest population... which has the highest
// production". One screen for every empire-wide question about your cities: a table with a sticky header, sortable by
// any column, a row per city, and a click on a row takes you to that city (the map centres on it and its panel
// opens). Every number is the one the city's own panel shows (`citiesOverview.ts` reads it from the view).
import { CityMeter } from './CityMeter';
import { endTurn } from '../gameOutcome';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../store';
import { Star } from '../brand/ornaments';
import { YieldIcon, Icon, signed } from './bits';
import { ItemArt } from './ItemArt';
import { closeTips, Tip } from './Tip';
import type { CityBuildFocus, Faction } from '../types';
import { costYield, isNoGoldPlayer } from '../data';
import { setCityAutomation } from '../automation';
import { cityRows, DEFAULT_CITY_SORT, nextSort, sortRows, type CityRow, type CitySort, type CitySortKey } from '../citiesOverview';
import { growThenText } from '../cityProgress';
import { tombCityNote, tombOnAfterOrders, tombShort } from '../goalCities';
import './citiesOverview.css';
import { ArmyOverview } from './ArmyOverview';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { counted, pluralWord } from '../plural';

const turnWord = (n: number) => counted(n, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few'));

const SORT_KEY = 'legatum.cities-sort.v1';
const KEYS: CitySortKey[] = ['name', 'population', 'food', 'production', 'gold', 'science', 'defence', 'build'];

function loadSort(): CitySort {
  try {
    const raw = JSON.parse(localStorage.getItem(SORT_KEY) ?? 'null') as CitySort | null;
    if (raw && KEYS.includes(raw.key) && (raw.dir === 'asc' || raw.dir === 'desc')) return raw;
  } catch { /* storage blocked: the default stands */ }
  return DEFAULT_CITY_SORT;
}
function saveSort(sort: CitySort) {
  try { localStorage.setItem(SORT_KEY, JSON.stringify(sort)); } catch { /* storage blocked */ }
}

function cityColumns(): { key: CitySortKey; label: string; yield?: 'food' | 'production' | 'gold' | 'science'; hint: string }[] {
  return [
    { key: 'name', label: t('ui.city.overview.columns.city'), hint: t('ui.city.overview.hint.city') },
    { key: 'population', label: t('ui.city.overview.columns.population'), hint: t('ui.city.overview.hint.population') },
    { key: 'food', label: t('ui.city.overview.columns.food'), yield: 'food', hint: t('ui.city.overview.hint.food') },
    { key: 'production', label: t('ui.city.overview.columns.production'), yield: 'production', hint: t('ui.city.overview.hint.production') },
    { key: 'gold', label: t('ui.city.overview.columns.gold'), yield: 'gold', hint: t('ui.city.overview.hint.gold') },
    { key: 'science', label: t('ui.city.overview.columns.science'), yield: 'science', hint: t('ui.city.overview.hint.science') },
    { key: 'defence', label: t('ui.city.overview.columns.defence'), hint: t('ui.city.overview.hint.defence') },
    { key: 'build', label: t('ui.city.overview.columns.build'), hint: t('ui.city.overview.hint.build') },
  ];
}

function BuildCell({ row, faction, tomb }: { row: CityRow; faction?: Faction; tomb?: boolean }) {
  // Egypt's Royal Tomb work stops every city: the row says so rather than "Idle".
  if (tomb) {
    const finishes = row.build?.turns === 1;
    return <Tip content={tombCityNote(row.growth?.state === 'growing', finishes)}><span className="co-building co-tomb" data-testid="city-tomb"><span className="co-build-top"><Icon name="goal-royal-tomb" size={14} /><span className="co-build-name">{t('ui.city.goal.tombTitle')}</span></span><span className="co-sub">{row.build ? `${row.build.name}${finishes ? t('ui.city.overview.tombSubOne', { name: '' }) : t('ui.city.overview.tombSubWaits', { name: '' })}` : t('ui.city.overview.nothingQueued')}</span></span></Tip>;
  }
  if (row.focus && !row.build) return <span className="co-building" data-testid="city-auto-wait">{t('ui.city.overview.choosingReady')}</span>;
  if (row.idle || !row.build) {
    return <span className="co-idle" data-testid="city-idle"><span className="co-idle-mark" aria-hidden="true">!</span><b>{t('ui.city.overview.idle')}</b><span className="co-sub">{t('ui.city.overview.chooseWhatBuilds')}</span></span>;
  }
  const b = row.build;
  if (b.rate) {
    // A project never finishes: no fraction, no bar, no "stalled"; the per-turn result stands in. Grow with an item
    // queued after it is the exception: it ends when the city grows, so it says what starts next.
    return (
      <span className="co-building" data-testid="city-build">
        <span className="co-build-top">
          <ItemArt item={b.item} faction={faction} size={16} />
          <span className="co-build-name">{b.name}</span>
          <b className="co-turns">{b.state === 'waiting' ? t('ui.city.overview.waiting') : b.then ? t('ui.city.overview.growOnce') : t('ui.city.overview.ongoing')}</b>
          {b.pending && <span className="co-pending">{t('ui.city.overview.pending')}</span>}
        </span>
        <span className="co-sub">{b.then ? growThenText(b.rate, b.then) : b.rate}</span>
      </span>
    );
  }
  const left = b.state === 'waiting' ? t('ui.city.overview.waiting') : b.turns === null ? t('ui.city.overview.stalled') : turnWord(b.turns);
  const f = b.cost > 0 ? Math.max(0, Math.min(1, b.stored / b.cost)) : 0;
  const costUnit = faction ? t(costYield(faction) === 'Food' ? 'ui.city.yields.food' : 'ui.city.yields.production') : t('ui.city.yields.production');
  return (
    <span className="co-building" data-testid="city-build">
      <span className="co-build-top">
        <ItemArt item={b.item} faction={faction} size={16} />
        <span className="co-build-name">{b.name}</span>
        <b className="co-turns">{left}</b>
        {b.pending && <span className="co-pending">{t('ui.city.overview.pending')}</span>}
      </span>
      <span className="co-bar" role="progressbar" aria-label={t('ui.city.overview.progressAria', { name: b.name })} aria-valuemin={0} aria-valuemax={b.cost} aria-valuenow={b.stored}><i style={{ width: `${f * 100}%` }} /></span>
      <span className="co-sub">{b.stored}/{b.cost} {costUnit}</span>
    </span>
  );
}

export function CitiesOverview() {
  useLanguage();
  const view = useGame((s) => (s.views ? s.views[s.seat] : null));
  const orders = useGame((s) => s.orders[s.seat]);
  const open = useGame((s) => s.citiesOpen);
  const set = useGame((s) => s.set);
  const [tab, setTab] = useState<'cities' | 'army'>('cities');
  const errors = useGame((s) => s.errors[s.seat]);
  const humans = useGame((s) => s.humans);
  const [sort, setSort] = useState<CitySort>(loadSort);
  const [selected, setSelected] = useState<number[]>([]);
  const editOrders = useGame((s) => s.editOrders);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const shown = open && !!view;
  const noGold = !!view && isNoGoldPlayer(view);
  const effectiveSort = noGold && sort.key === 'gold' ? DEFAULT_CITY_SORT : sort;
  const rows = useMemo(() => (view ? sortRows(cityRows(view, orders ?? []), effectiveSort) : []), [view, orders, effectiveSort]);
  useEffect(() => setSelected([]), [view?.me]);
  const chosen = selected.filter((id) => rows.some((row) => row.id === id));
  useEffect(() => {
    const el = dialog.current;
    if (!el || !shown) return;
    closeTips();
    if (!el.open) el.showModal();
    closeButton.current?.focus();
    return () => { if (el.open) el.close(); };
  }, [shown]);
  if (!shown || !view) return null;
  const readOnly = view.finished || !humans.includes(view.me) || !view.players.find((p) => p.id === view.me)?.is_human;
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  const COLUMNS = cityColumns();
  const visibleColumns = noGold ? COLUMNS.filter((c) => c.key !== 'gold') : COLUMNS;
  const close = () => set({ citiesOpen: false });
  const tomb = tombOnAfterOrders(view, orders ?? []);
  const tombNow = view.actions?.tomb;
  const idle = tomb ? 0 : rows.filter((r) => r.idle).length;
  const sortBy = (key: CitySortKey) => { const next = nextSort(effectiveSort, key); setSort(next); saveSort(next); };
  const go = (row: CityRow) => {
    set({ citiesOpen: false });
    useGame.getState().select({ kind: 'city', id: row.id }, true);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-game-map]')?.focus({ preventScroll: true }));
  };
  const apply = (next: CityBuildFocus | null) => editOrders((list) => chosen.reduce((orders, id) => setCityAutomation(orders, id, next), list));
  return (
    <dialog ref={dialog} className="co-sheet paper-grain" aria-labelledby="co-title" data-dismissible="cities" data-testid="cities-overview"
      onCancel={(e) => { e.preventDefault(); close(); }}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
      }}
      onKeyDown={(e) => {
        // Keep game shortcuts out of the sheet, but retain native control keys; Tab loops inside it.
        e.stopPropagation();
        if (e.key === 'Escape' || ((e.key === 'c' || e.key === 'C') && !e.metaKey && !e.ctrlKey && !e.altKey)) { e.preventDefault(); close(); return; }
        if (e.key !== 'Tab') return;
        const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
        const first = stops[0], last = stops.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }}>
      <header className="co-head">
        <div className="co-brand">
          <span className="co-kick"><Star size={8} /> {t('ui.city.overview.yourEmpireTurn', { turn: endTurn(view) })}</span>
          <h2 id="co-title">{tab === 'cities' ? t('ui.city.overview.cities') : t('ui.city.overview.army')}</h2>
        </div>
        <p hidden={tab !== 'cities'} className="co-count" data-testid="cities-count"><b>{rows.length}</b> {pluralWord(rows.length, t('ui.city.counted.city.one'), t('ui.city.counted.city.many'), t('ui.city.counted.city.few'))}{idle > 0 && <> · <b className="co-idle-count">{t('ui.city.overview.idleCount', { n: idle })}</b></>}{tomb && tombNow && <> · <span className="co-tomb-count" data-testid="cities-tomb">{t('ui.city.overview.tombNoCityBuilds', { tomb: tombShort({ working: true, turns: tombNow.turns, target: tombNow.target, left: tombNow.target - tombNow.turns }) })}{rows.some((r) => r.growth?.state === 'growing') ? '' : t('ui.city.overview.tombOrGrows')}</span></>}</p>
        <nav className="co-tabs" aria-label={t('ui.city.overview.empireOverview')}>
          <button type="button" className={`btn${tab === 'cities' ? ' active' : ''}`} aria-pressed={tab === 'cities'} onClick={() => setTab('cities')}>{t('ui.city.overview.cities')}</button>
          <button type="button" className={`btn${tab === 'army' ? ' active' : ''}`} aria-pressed={tab === 'army'} onClick={() => setTab('army')}>{t('ui.city.overview.army')}</button>
        </nav>
        <button ref={closeButton} className="btn quiet co-close" onClick={close} aria-label={tab === 'cities' ? t('ui.city.overview.closeCities') : t('ui.city.overview.closeArmy')}>{t('ui.city.overview.close')} <kbd className="kbd">Esc</kbd></button>
      </header>
      {tab === 'army' ? <ArmyOverview view={view} orders={orders ?? []} errors={errors ?? []} readOnly={readOnly} /> : <>
      <div className="co-automation" aria-label={t('ui.city.overview.automateSelected')} data-chosen={chosen.length || undefined}>
        <span className="co-auto-label">{chosen.length ? t(chosen.length === 1 ? 'ui.city.overview.selectedOne' : chosen.length % 10 >= 2 && chosen.length % 10 <= 4 && (chosen.length % 100 < 12 || chosen.length % 100 > 14) ? 'ui.city.overview.selectedFew' : 'ui.city.overview.selectedMany', { n: chosen.length }) : t('ui.city.overview.selectCitiesToAutomate')}</span>
        <button type="button" className={`btn${chosen.length ? ' primary' : ''}`} disabled={readOnly || !chosen.length} onClick={() => apply('Economy')}>{t('ui.city.overview.automate')}</button>
        <button type="button" className="btn" disabled={readOnly || !chosen.length} onClick={() => apply(null)}>{t('ui.city.overview.stopAutomating')}</button>
        <p className="co-help">{t('ui.city.overview.help')}</p>
      </div>
      <div className="co-scroll" tabIndex={-1}>
        {rows.length === 0 ? <p className="co-empty">{t('ui.city.overview.empty')}</p> : (
          <table className="co-table">
            <thead>
              <tr>
                <th className="co-select"><label className="co-check"><input type="checkbox" disabled={readOnly} aria-label={t('ui.city.overview.selectAll')} checked={chosen.length === rows.length && rows.length > 0} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r.id) : [])} /></label></th>
                {visibleColumns.map((c) => {
                  const active = effectiveSort.key === c.key;
                  return (
                    <th key={c.key} scope="col" className={`co-${c.key}${active ? ' sorted' : ''}`} aria-sort={active ? (effectiveSort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="co-sort" title={c.hint} data-sort={c.key} onClick={() => sortBy(c.key)}>
                        {c.yield && <YieldIcon k={c.yield} size={14} />}
                        <span>{c.label}</span>
                        <Icon name={active ? (effectiveSort.dir === 'asc' ? 'ui-chevron-up' : 'ui-chevron-down') : 'ui-chevron-down'} size={10} className={`co-arrow${active ? ' on' : ''}`} />
                      </button>
                    </th>
                  );
                })}
                <th className="co-go" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} data-testid="city-row" data-city={row.id} className={row.idle && !tomb ? 'idle' : undefined} onClick={() => go(row)}>
                  <td className="co-select" onClick={(e) => e.stopPropagation()}><label className="co-check"><input type="checkbox" disabled={readOnly} aria-label={t('ui.city.overview.selectCity', { name: row.name })} checked={selected.includes(row.id)} onChange={(e) => setSelected((ids) => e.target.checked ? [...ids, row.id] : ids.filter((id) => id !== row.id))} /></label></td>
                  <th scope="row" className="co-name">
                    <button type="button" className="co-city" onClick={(e) => { e.stopPropagation(); go(row); }} aria-label={t('ui.city.overview.goTo', { name: row.name })}>
                      {row.isCapital && <span className="co-capital" title={t('ui.city.overview.capital')}><Star size={9} /></span>}
                      {row.name}
                    </button>
                    {row.focus && <span className="co-auto-badge">{t('ui.city.overview.automated')}</span>}
                  </th>
                  <td className="co-pop" data-label={t('ui.city.overview.col.population')}><b>{row.population}</b><span className={`co-sub${row.growthBad ? ' bad' : ''}`}>{row.growthText}</span></td>
                  <td className="co-num" data-label={t('ui.city.overview.col.food')}><span className={row.foodNet < 0 ? 'bad' : undefined}>{signed(row.foodNet)}</span><span className="co-sub" title={t('ui.city.overview.foodTooltip', { food: row.food, eaten: row.food - row.foodNet })}>{t('ui.city.overview.foodGrown', { food: row.food })}</span></td>
                  <td className="co-num" data-label={t('ui.city.overview.col.production')}>{row.production}</td>
                  {!noGold && <td className="co-num" data-label={t('ui.city.overview.col.gold')}>{row.gold}</td>}
                  <td className="co-num" data-label={t('ui.city.overview.col.science')}>{row.science}</td>
                  <td className="co-def" data-label={t('ui.city.overview.col.defence')}><Tip content={row.hp < row.maxHp ? t('ui.city.overview.strengthTip', { rule: row.strengthRule, hp: row.hp, max: row.maxHp }) : row.strengthRule}><span><b>{row.strength}</b><span className="co-sub">{row.fort ?? t('ui.city.overview.noWalls')}{row.hp < row.maxHp && <span className="co-hurt">{t('ui.city.overview.healthTail')} <CityMeter kind="health" value={row.hp} max={row.maxHp} className="co-hp" /></span>}</span></span></Tip></td>
                  <td className="co-buildcell"><BuildCell row={row} faction={faction} tomb={tomb} /></td>
                  <td className="co-go" aria-hidden="true"><span className="co-chevron">›</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      </>}
    </dialog>
  );
}

/** The top bar's entry: opens the overview. The shortcut is C. */
export function CitiesButton() {
  useLanguage();
  const open = useGame((s) => s.citiesOpen);
  const set = useGame((s) => s.set);
  return (
    <button className="tb-nav tb-nav-cities" data-testid="cities-button" aria-haspopup="dialog" aria-expanded={open} aria-keyshortcuts="C" aria-label={t('ui.city.overview.citiesButton')}
      title={t('ui.city.overview.citiesButtonTip')} onClick={() => set({ citiesOpen: !open })}>
      <Icon name="city" size={15} /><span className="tb-label">{t('ui.city.overview.citiesButton')}</span>
    </button>
  );
}
