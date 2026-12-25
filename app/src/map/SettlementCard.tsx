import type { SettlementSite } from '../types';
import { WONDER_INFO, WONDER_PERCENT, wonderYieldWord } from '../wonders';
import { useState } from 'react';
import type { Yields } from '../types';
import { Icon, YieldIcon, signed } from '../ui/bits';
import { Amounts } from '../ui/Amounts';
import { coloniaSiteLead } from '../goalCities';
import { usePlacedCard, type CardAnchor } from '../ui/usePlacedCard';
import { bandRange, bandTitle, qualityLines, qualityParts, settleBreakdownLabel, settleSummary, siteVerdict, SETTLE_BANDS } from './settleAdvice';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { tilesWord } from '../resources';
import { counted } from '../plural';

/** Unclaimed natural wonders a city here could own: each with its bonus, as a block of its own under the quality lines. */
function NearbyWonders({ site }: { site: SettlementSite }) {
  const near = site.wonders;
  if (!near.length) return null;
  return <ul className="settlement-wonders" data-testid="settle-wonders">{near.map((n, i) => (
    <li key={i}><b>{WONDER_INFO[n.wonder].name}</b> {n.distance === 0 ? t('ui.map.settle.onSite') : t('ui.map.settle.away', { tiles: tilesWord(n.distance) })}{t('ui.map.settle.ownsGets')}<b>+{WONDER_PERCENT}% {wonderYieldWord(n.wonder)}</b> <YieldIcon k={WONDER_INFO[n.wonder].yield} size={13} /></li>
  ))}</ul>;
}

/** The hover: one plain sentence, the key numbers, then the relative half (top-three marker, travel). */
function SettlementSummary({ site, faction }: { site: SettlementSite; faction?: string }) {
  const verdict = siteVerdict(site, faction);
  return <>
    {/* Rome's goal leads the card: a city founded here is the Colonia Victrix. */}
    {site.colonia && <p className="settlement-colonia" data-testid="settle-colonia"><Icon name="goal-colonia" size={16} /><span><Amounts text={coloniaSiteLead()} /></span></p>}
    <p className="settlement-summary" data-settle-band={site.band} title={bandTitle(site)}><i className={`settle-swatch band-${site.band.toLowerCase()}`} aria-hidden="true" /><span><b>{verdict.head}:</b> {verdict.rest}</span></p>
    <ul className="settlement-reasons" aria-label={t('ui.map.settle.keyNumbers')}>{qualityLines(site).map((line) => <li key={line.id} data-settle-line={line.id}><Amounts text={line.text} /></li>)}</ul>
    <NearbyWonders site={site} />
    <p className="settlement-route" data-settle-route>{settleSummary(site)}</p>
  </>;
}

const YieldLine = ({ yields }: { yields: Yields }) => <span className="settlement-yields">{(['food', 'production', 'gold', 'science'] as const).filter((k) => yields[k] !== 0).map((k) => <span key={k}><YieldIcon k={k} /> {yields[k]}</span>)}</span>;
export function SettlementDetails({ site, faction }: { site: SettlementSite; faction?: string }) {
  useLanguage();
  const [expanded, setExpanded] = useState(false);
  return <>
    <SettlementSummary site={site} faction={faction} />
    <details className="settlement-breakdown" open={expanded} onToggle={(e) => setExpanded(e.currentTarget.open)}>
    <summary>{t('ui.map.settle.details')}</summary>
    <div className="settlement-score"><b>{t('ui.map.settle.quality', { quality: site.quality, band: t(`ui.map.band.${site.band}`), range: bandRange(site.band) })}</b></div>
    <p className="muted">{t('ui.map.settle.scale', { bands: SETTLE_BANDS.map((b) => `${t(`ui.map.band.${b}`)} ${bandRange(b)}`).join(', ') })}</p>
    <dl className="settlement-math" aria-label={t('ui.map.settle.calc')}>{qualityParts(site, faction).map((part) => <div key={part.id + part.label}><dt>{part.label}</dt><dd>{signed(part.points)}</dd></div>)}</dl>
    <p className="muted">{t('ui.map.settle.scoreNote', { score: site.score })}</p>
    <dl className="settlement-math" aria-label={t('ui.map.settle.suitCalc')}>{site.breakdown.filter((part) => part.value !== 0 || part.label.startsWith('India local network') || part.label.startsWith('Corruption:')).map((part, i) => <div key={i}><dt>{settleBreakdownLabel(part.label, faction)}</dt><dd>{signed(part.value)}</dd></div>)}</dl>
    <p>{t('ui.map.settle.center')}<YieldLine yields={site.center_yields} /></p>
    <p>{t('ui.map.settle.border')}{site.ring_one.length ? <>{t('ui.map.settle.worked', { tiles: tilesWord(site.ring_one.length) })}<YieldLine yields={site.ring_one.reduce((sum, tile) => ({ food: sum.food + tile.yields.food, production: sum.production + tile.yields.production, gold: sum.gold + tile.yields.gold, science: sum.science + tile.yields.science }), { food: 0, production: 0, gold: 0, science: 0 })} /></> : t('ui.map.settle.noRing')}</p>
    <p className="muted">{t('ui.map.settle.workRule')}</p>
    <p>{t('ui.map.settle.land3')}<YieldLine yields={site.potential_yields} /></p>
    {Object.values(site.terrain_bonus).some(Boolean) && <p>{t('ui.map.settle.factionBonus')}<YieldLine yields={site.terrain_bonus} /></p>}
    <p>{site.nearest_city === null ? t('ui.map.settle.firstCity') : t('ui.map.settle.nearest', { hexes: counted(site.nearest_city, t('ui.map.hexes.one'), t('ui.map.hexes.many'), t('ui.map.hexes.few')) })} · {site.travel_turns === null ? t('ui.map.settle.noRoute') : t('ui.map.settle.travel', { turns: counted(site.travel_turns, t('ui.map.turns.one'), t('ui.map.turns.many'), t('ui.map.turns.few')) })}</p>
    <p>{t('ui.map.settle.overlap', { own: site.own_border_tiles, foreign: site.foreign_tiles })}</p>
    <p>{site.threats ? t('ui.map.settle.threats', { n: site.threats }) : t('ui.map.settle.safe')}</p>
    <p className="muted">{t('ui.map.settle.unknown', { n: site.unknown_tiles })}</p>
    </details>
  </>;
}
export function SettlementCard({ site, anchor, faction }: { site: SettlementSite; anchor: CardAnchor; faction?: string }) {
  useLanguage();
  const placed = usePlacedCard<HTMLDivElement>(anchor);
  return <div className="tilecard settlement-card" ref={placed.ref} style={placed.style} aria-label={t('ui.map.cards.suitability')}>
    <SettlementSummary site={site} faction={faction} />
    <p className="muted">{t('ui.map.settle.clickDetails')}</p>
  </div>;
}
