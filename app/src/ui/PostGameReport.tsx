// The post-game report, Civ-style: the VP race over the whole game (the headline), each empire's cities,
// population, Science, Gold and military over time, a timeline of the landmark events, and a statistics table.
// Everything comes from the core's recorded history (`PlayerView.history`, only once the game is over).
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useCoarsePointer } from './useCoarsePointer';
import { keepNameTogether } from './nameWrap';
import { Star } from '../brand/ornaments';
import { METRICS, drawnLength, growthMetrics, seriesOf, timelineByEra, type Metric, type PostGame, type ReportEmpire, type StatRow } from '../postgame';
import { playerColor } from '../theme';
import type { PlayerId, PlayerPublic, PlayerView } from '../types';
import { Amounts } from './Amounts';
import { Glyph, RingMedallion } from './ringMedallion';
import { HistoryChart, fmtInt, type ChartLine } from './HistoryChart';
import { PortraitFrame, PortraitRoundel, Ribbon } from './premium';
import type { RevealTone } from './GameReveal';
import { useGame } from '../store';
import { playTimeReportLine, playTimeSummary } from '../playTime';
import { hasMapReplay } from '../mapReplay';
import { MapReplay } from './MapReplay';
import { t } from '../l10n';

type Tab = 'race' | 'map' | 'growth' | 'timeline' | 'stats';
export const POSTGAME_ARMY_TEXT = 'highest army points reached';
const TABS: { id: Tab; labelKey: string; icon: string }[] = [
  { id: 'race', labelKey: 'endgame.tabs.race', icon: 'vp' },
  { id: 'map', labelKey: 'endgame.tabs.map', icon: 'emblem-founded' },
  { id: 'growth', labelKey: 'endgame.tabs.growth', icon: 'emblem-growth' },
  { id: 'timeline', labelKey: 'endgame.tabs.timeline', icon: 'emblem-milestone' },
  { id: 'stats', labelKey: 'endgame.tabs.stats', icon: 'title-most-advanced' },
];
const tabLabel = (tab: { labelKey: string }) => t(tab.labelKey);

/** The chart's height from the space its panel actually has (so 1000x600 and 1440x900 both fill without scrolling). */
function useHeight(min = 200) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setH(Math.max(min, Math.floor(el.clientHeight)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [min]);
  return [ref, h] as const;
}

function Legend({ empires, values, focus, onFocus, unit }: { empires: ReportEmpire[]; values: (id: PlayerId) => number; focus: PlayerId | null; onFocus(id: PlayerId | null): void; unit: string }) {
  return (
    <div className="pg-legend" role="list" aria-label={t('endgame.legend.empires')}>
      {empires.map((e) => (
        <button key={e.id} type="button" role="listitem" className={`pg-key ${e.mine ? 'mine' : ''} ${focus === e.id ? 'on' : ''} ${focus !== null && focus !== e.id ? 'dim' : ''}`}
          aria-pressed={focus === e.id} onClick={() => onFocus(focus === e.id ? null : e.id)} title={t('endgame.legend.atEnd', { name: e.name, n: fmtInt(values(e.id)), unit })}>
          <i style={{ background: e.ink }} />
          <PortraitRoundel faction={e.faction} size={20} color={playerColor(e.id)} fallen={!e.alive} />
          <span className="pg-key-name">{keepNameTogether(e.label)}{e.winner && <Star size={8} className="pg-key-star" />}</span>
          <b>{fmtInt(values(e.id))}</b>
        </button>
      ))}
    </div>
  );
}

function lines(pg: PostGame, view: PlayerView, metric: Metric): ChartLine[] {
  const h = view.history!;
  return pg.empires.map((empire) => ({ empire, values: seriesOf(h, metric, empire.id), drawn: drawnLength(pg, h, empire.id) }));
}

function RaceTab({ pg, view, focus, onFocus }: { pg: PostGame; view: PlayerView; focus: PlayerId | null; onFocus(id: PlayerId | null): void }) {
  const [box, height] = useHeight(180);
  const touch = useCoarsePointer();
  const data = useMemo(() => lines(pg, view, 'vp'), [pg, view]);
  const finalVp = (id: PlayerId) => seriesOf(view.history!, 'vp', id).at(-1) ?? 0;
  const finalScores = useMemo(() => new Map(pg.stats.map((r) => [r.empire.id, r.score])), [pg.stats]);
  return (
    <div className="pg-tab pg-race" role="tabpanel" aria-label={t('endgame.race.aria')}>
      <div className="pg-plot">
        <div className="pg-chart" ref={box}>
          <HistoryChart first={pg.firstTurn} last={pg.lastTurn} lines={data} eras={pg.eras} target={pg.target} step height={height}
            label={t('endgame.race.chartLabel')} unit={pg.scored ? t('endgame.race.unitScore') : t('endgame.race.unitVp')} markers={pg.markers} focus={focus} onFocus={onFocus} />
        </div>
        <Legend empires={pg.empires} values={pg.scored ? (id) => finalScores.get(id) ?? 0 : finalVp} focus={focus} onFocus={onFocus} unit={pg.scored ? t('endgame.race.unitScore') : t('endgame.race.unitVp')} />
      </div>
      <p className="pg-note">
        {pg.decidedOnScore ? t('endgame.race.noteScored')
          : pg.scored ? t('endgame.race.noteScore') : t('endgame.race.notePlain')} {t('endgame.race.noteBands')} {touch ? t('endgame.race.noteTouch') : t('endgame.race.notePointer')}
      </p>
    </div>
  );
}

function GrowthTab({ pg, view, focus, onFocus }: { pg: PostGame; view: PlayerView; focus: PlayerId | null; onFocus(id: PlayerId | null): void }) {
  const choices = useMemo(() => growthMetrics(view.history!), [view.history]);
  const [metric, setMetric] = useState<Metric>('cities');
  const [box, height] = useHeight(160);
  const touch = useCoarsePointer();
  const data = useMemo(() => lines(pg, view, metric), [pg, view, metric]);
  const final = (id: PlayerId) => seriesOf(view.history!, metric, id).at(-1) ?? 0;
  const m = METRICS[metric];
  return (
    <div className="pg-tab pg-growth" role="tabpanel" aria-label={t('endgame.growth.aria')}>
      <div className="pg-switch" role="radiogroup" aria-label={t('endgame.growth.measure')}>
        {choices.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={metric === k} className={`pg-seg ${metric === k ? 'on' : ''}`} onClick={() => setMetric(k)}>
            <Glyph name={METRICS[k].icon} size={15} /> {METRICS[k].label}
          </button>
        ))}
      </div>
      <div className="pg-plot">
        <div className="pg-chart" ref={box}>
          <HistoryChart first={pg.firstTurn} last={pg.lastTurn} lines={data} eras={pg.eras} height={height}
            label={t('endgame.growth.chartLabel', { metric: m.label })} unit={m.short} focus={focus} onFocus={onFocus} />
        </div>
        <Legend empires={pg.empires} values={final} focus={focus} onFocus={onFocus} unit={m.short} />
      </div>
      <p className="pg-note">{m.note}. {touch ? t('endgame.growth.noteTouch') : t('endgame.growth.notePointer')}</p>
    </div>
  );
}

function TimelineTab({ pg, view }: { pg: PostGame; view: PlayerView }) {
  const [mineOnly, setMineOnly] = useState(true);
  const entries = pg.timeline.filter((t) => !mineOnly || t.yours || t.major);
  const groups = timelineByEra(pg, entries);
  const faction = (id: PlayerId) => view.players.find((p) => p.id === id)?.faction;
  return (
    <div className="pg-tab pg-timeline" role="tabpanel" aria-label={t('endgame.timeline.aria')}>
      <div className="pg-switch" role="radiogroup" aria-label={t('endgame.timeline.whichEvents')}>
        <button type="button" role="radio" aria-checked={mineOnly} className={`pg-seg ${mineOnly ? 'on' : ''}`} onClick={() => setMineOnly(true)}>{pg.neutral ? t('endgame.timeline.keyEvents') : t('endgame.timeline.yourStory')}</button>
        <button type="button" role="radio" aria-checked={!mineOnly} className={`pg-seg ${!mineOnly ? 'on' : ''}`} onClick={() => setMineOnly(false)}>{t('endgame.timeline.everyEmpire')}</button>
        <span className="pg-count">{t('endgame.timeline.eventsCount', { n: entries.length })}</span>
      </div>
      <div className="pg-scroll" tabIndex={0} aria-label={t('endgame.timeline.orderAria')}>
        {groups.map((g) => (
          <section key={g.era} className="pg-era">
            <h3><span>{t('endgame.timeline.era', { name: g.name })}</span><small>{t('endgame.timeline.turnsRange', { from: g.from, to: g.to })}</small></h3>
            <ol>
              {g.entries.map((ev, i) => (
                <li key={`${ev.turn}-${i}`} className={`pg-event ${ev.tone}`}>
                  <span className="pg-turn">{ev.turn}</span>
                  <RingMedallion icon={ev.icon} tone={ev.tone === 'mine' ? 'gilt' : ev.tone === 'against' ? 'bad' : 'neutral'} size={24} sign={ev.tone === 'against' ? t('endgame.timeline.againstYou') : undefined} />
                  <span className="pg-faces">
                    {ev.who.slice(0, 2).map((id) => { const f = faction(id); return f ? <PortraitRoundel key={id} faction={f} size={20} color={playerColor(id)} /> : null; })}
                  </span>
                  <span className="pg-ev-text"><Amounts text={ev.text} /></span>
                </li>
              ))}
            </ol>
          </section>
        ))}
        {!entries.length && <p className="pg-empty">{t('endgame.timeline.none')}</p>}
      </div>
    </div>
  );
}

const COLS: { key: keyof Omit<StatRow, 'empire'>; labelKey: string; icon?: string; titleKey: string }[] = [
  { key: 'score', labelKey: 'endgame.stats.colScore', titleKey: 'endgame.stats.titleScore' },
  { key: 'vp', labelKey: 'endgame.stats.colVp', icon: 'vp', titleKey: 'endgame.stats.titleVp' },
  { key: 'peakVp', labelKey: 'endgame.stats.colPeakVp', icon: 'vp', titleKey: 'endgame.stats.titlePeakVp' },
  { key: 'cities', labelKey: 'endgame.stats.colCities', icon: 'city', titleKey: 'endgame.stats.titleCities' },
  { key: 'population', labelKey: 'endgame.stats.colPopulation', icon: 'title-most-populous', titleKey: 'endgame.stats.titlePopulation' },
  { key: 'production', labelKey: 'endgame.stats.colProduction', icon: 'yield-production', titleKey: 'endgame.stats.titleProduction' },
  { key: 'science', labelKey: 'endgame.stats.colScience', icon: 'yield-science', titleKey: 'endgame.stats.titleScience' },
  { key: 'techs', labelKey: 'endgame.stats.colTechs', icon: METRICS.techs.icon, titleKey: 'endgame.stats.titleTechs' },
  { key: 'peakArmy', labelKey: 'endgame.stats.colArmy', icon: METRICS.army.icon, titleKey: 'endgame.stats.titleArmy' },
  { key: 'founded', labelKey: 'endgame.stats.colFounded', icon: 'mark-found', titleKey: 'endgame.stats.titleFounded' },
  { key: 'captured', labelKey: 'endgame.stats.colTaken', icon: 'emblem-captured', titleKey: 'endgame.stats.titleTaken' },
  { key: 'lost', labelKey: 'endgame.stats.colLost', icon: 'ui-alert', titleKey: 'endgame.stats.titleLost' },
  { key: 'wars', labelKey: 'endgame.stats.colWars', icon: 'ui-tally-battle', titleKey: 'endgame.stats.titleWars' },
];
const colTitle = (c: (typeof COLS)[number]) => t(c.titleKey, c.key === 'peakArmy' ? { note: t('endgame.stats.armyNote') } : undefined);

function StatsTab({ pg, playTime }: { pg: PostGame; playTime: ReturnType<typeof playTimeSummary> }) {
  // A game recorded before Production was kept has no Production column.
  // A score game shows the score that decided it in place of Peak VP.
  const production = pg.stats.some((r) => r.production > 0);
  const cols = COLS.filter((c) => (c.key !== 'production' || production) && c.key !== (pg.scored ? 'peakVp' : 'score'));
  const best = Object.fromEntries(cols.map((c) => [c.key, Math.max(...pg.stats.map((r) => r[c.key]))]));
  return (
    <div className="pg-tab pg-stats" role="tabpanel" aria-label={t('endgame.stats.aria')}>
      {playTime && <p className="pg-play-time">{playTimeReportLine(playTime)}</p>}
      <div className="pg-scroll" tabIndex={0}>
        <table className="pg-table">
          <thead>
            <tr>
              <th scope="col" className="pg-th-name">{t('endgame.stats.headerEmpire')}</th>
              {cols.map((c) => <th key={c.key} scope="col" title={colTitle(c)}>{c.icon && <Glyph name={c.icon} size={14} />}<span>{t(c.labelKey)}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {pg.stats.map((r) => (
              <tr key={r.empire.id} className={`${r.empire.mine ? 'mine' : ''} ${r.empire.winner ? 'win' : ''} ${r.empire.alive ? '' : 'out'}`}>
                <th scope="row">
                  <span className="pg-row-who">
                    <PortraitRoundel faction={r.empire.faction} size={24} color={playerColor(r.empire.id)} fallen={!r.empire.alive} />
                    <span>{keepNameTogether(r.empire.label)}{r.empire.winner && <Star size={8} className="pg-key-star" />}{r.empire.fell !== undefined && <small>{t('endgame.stats.fellOnTurn', { turn: r.empire.fell })}</small>}</span>
                  </span>
                </th>
                {cols.map((c) => (
                  <td key={c.key} className={r[c.key] === best[c.key] && r[c.key] > 0 ? 'best' : ''}>
                    {fmtInt(r[c.key])}{c.key === 'cities' && <small>/{r.peakCities}</small>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pg-note">{t('endgame.stats.noteCities')} {pg.scored ? '' : `${t('endgame.stats.notePeakVp')} `}{production ? t('endgame.stats.noteProdSci') : t('endgame.stats.noteSci')} {t('endgame.stats.noteArmy', { note: t('endgame.stats.armyNote') })} {t('endgame.stats.noteTakenLost')} {t('endgame.stats.noteBold')}</p>
    </div>
  );
}

export function PostGameReport({
  view, pg, titleId, title, ribbon, reason, kicker, hero, tone, onTitle, onMap, onReplay, onContinue,
}: {
  view: PlayerView;
  pg: PostGame;
  titleId: string;
  title: string;
  ribbon: string;
  reason: string | null;
  kicker: string;
  hero: PlayerPublic[];
  tone: RevealTone;
  onTitle(): void;
  onMap(): void;
  onReplay(): void;
  onContinue?(): void;
}) {
  const client = useGame((s) => s.client);
  const playTime = playTimeSummary(client?.archive?.());
  const tabs = useMemo(() => (hasMapReplay(view) ? TABS : TABS.filter((t) => t.id !== 'map')), [view]);
  const [tab, setTab] = useState<Tab>('race');
  const activeTab: Tab = tabs.some((t) => t.id === tab) ? tab : 'race';
  const [focus, setFocus] = useState<PlayerId | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onTabKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const j = (i + d + tabs.length) % tabs.length;
    const nextTab = tabs[j];
    if (!nextTab) return;
    setTab(nextTab.id);
    tabRefs.current[j]?.focus();
  };
  let body: ReactNode;
  if (activeTab === 'race') body = <RaceTab pg={pg} view={view} focus={focus} onFocus={setFocus} />;
  else if (activeTab === 'map') body = <MapReplay pg={pg} view={view} focus={focus} onFocus={setFocus} />;
  else if (activeTab === 'growth') body = <GrowthTab pg={pg} view={view} focus={focus} onFocus={setFocus} />;
  else if (activeTab === 'timeline') body = <TimelineTab pg={pg} view={view} />;
  else body = <StatsTab pg={pg} playTime={playTime} />;
  const lead: ReportEmpire | undefined = pg.empires.find((e) => e.id === hero[0]?.id);
  const more = <>
    {onContinue && <button className="btn" onClick={onContinue}>{t('endgame.actions.oneMore')}</button>}
    <button className="btn" onClick={onMap}>{t('endgame.actions.keepMap')}</button>
    <button className="btn quiet" onClick={onReplay}>{t('endgame.actions.replayReveal')}</button>
  </>;
  return (
    <div className={`pg pg-${tone}`} data-testid="postgame-report">
      <header className="pg-head">
        <div className="pg-hero">
          {hero.slice(0, 2).map((m) => <PortraitFrame key={m.id} faction={m.faction} fallen={tone === 'fallen'} crestSize={26} />)}
        </div>
        <div className="pg-title">
          <div className="go-kicker"><Star size={7} /> {kicker} · {t('endgame.head.kicker')} <Star size={7} /></div>
          <div className="pg-title-line">
            <h1 id={titleId}>{title}</h1>
            <Ribbon tone={tone === 'fallen' ? 'red' : tone === 'draw' ? 'gilt' : 'ink'}>{ribbon}</Ribbon>
          </div>
          {reason && <p className="pg-reason"><Amounts text={reason} /></p>}
          {pg.partial && <p className="pg-partial">{t('endgame.head.partial', { turn: pg.firstTurn })}</p>}
        </div>
        <div className="pg-tabs" role="tablist" aria-label={t('endgame.head.reportAria')}>
          {tabs.map((t, i) => (
            <button key={t.id} ref={(el) => { tabRefs.current[i] = el; }} role="tab" type="button" aria-selected={activeTab === t.id} tabIndex={activeTab === t.id ? 0 : -1}
              className={`pg-tab-btn ${activeTab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)} onKeyDown={(e) => onTabKey(e, i)} data-tab={t.id}>
              <Glyph name={t.icon} size={15} /> {tabLabel(t)}
            </button>
          ))}
        </div>
      </header>
      <div className="pg-body">{body}</div>
      <footer className="go-actions pg-actions">
        <button className="btn primary" onClick={onTitle}>{t('endgame.actions.toTitle')}</button>
        {more}
        {lead && <span className="pg-sign" aria-hidden="true"><Star size={7} /> {t('endgame.head.turnsRecorded', { n: pg.lastTurn - pg.firstTurn + 1 })}</span>}
      </footer>
    </div>
  );
}
