// The race panel's chips and hold strips: the public facts a rivals-table row carries beside its name
// (a closed country, Egypt's tomb work, lead and decadence, a fallen capital) and the countdown strips of
// a team holding its VP target. Every way to score, token by token, lives in the Score ledger.
import { useGame } from '../store';
import type { PlayerView } from '../types';
import { holdBreakdown, lossToReset } from '../holdSources';
import { Star } from '../brand/ornaments';
import { DECADENCE_FOOD_RULE, POWER_RULE, decadenceCurveText, decadenceRules, type DecadenceRules } from '../data';
import { Icon } from './bits';
import { Tip } from './Tip';
import { sakokuChip, sakokuLine } from '../sakoku';
import { tombChip, tombPublicLine, tombShort } from '../goalCities';
import { possessiveName } from '../plural';
import { empireVars } from './vpParts';
import type { VpEmpire, VpModel, VpRow } from '../vpModel';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import './vpHoldings.css';
import './ageCard/ageCard.css';

/** Whether a team still holds an original capital of its own: a star and the word, never colour alone. Public, like every row's VP. */
export function CapitalChip({ row, nameOf }: { row: VpRow; nameOf: (e: VpEmpire) => string }) {
  useLanguage();
  const who = row.isMine ? (row.members.length > 1 ? t('ui.race.capitalChip.yourTeam') : t('ui.race.capitalChip.you')) : row.label;
  const detail = row.members.length > 1 ? t('ui.race.capitalChip.detail', { list: row.members.map((m) => t('ui.race.capitalChip.member', { who: nameOf(m), state: m.capitalStands ? t('ui.race.capitalChip.standing') : t('ui.race.capitalChip.fallen') })).join('; ') }) : '';
  const title = row.capitalStands
    ? t('ui.race.capitalChip.standsTitle', { who, detail })
    : t('ui.race.capitalChip.fallenTitle', { who });
  return <Tip hoverOnly content={title}><span className={`vhc-capital${row.capitalStands ? '' : ' fallen'}`} data-testid="capital-chip" data-team={row.team} data-stands={row.capitalStands ? 'true' : 'false'}
    aria-label={t('ui.race.capitalChip.aria', { who, state: row.capitalStands ? t('ui.race.capitalChip.standing') : t('ui.race.capitalChip.fallen') })}>
    <Star size={9} />{row.capitalStands ? t('ui.race.capitalChip.capital') : t('ui.race.capitalChip.capitalFallen')}
  </span></Tip>;
}

/** A legacy Sakoku scenario's public vow, with its countdown and full rule. */
export function ClosedChip({ members }: { members: VpEmpire[] }) {
  const closed = members.filter((m) => m.sakoku);
  if (!closed.length) return null;
  return <>{closed.map((m) => {
    const st = m.sakoku!;
    const title = `${m.isMe ? 'You have' : `${m.name} has`} closed the country (Sakoku): ${(() => { const l = sakokuLine(st); return l.charAt(0).toLowerCase() + l.slice(1); })()}. While closed it can't declare war or ally, learns nothing from abroad, and nobody may cross its land at Peace.`;
    return <Tip key={m.id} hoverOnly content={title}><span className={`vhc-closed${st.holding ? ' holding' : st.left === 0 ? ' blocked' : ''}`} data-testid="closed-chip" data-owner={m.id}
      aria-label={`${m.isMe ? 'Your country is' : `${m.name} is`} closed: ${sakokuLine(st)}`}>
      <Icon name="ui-sakoku" size={11} />{sakokuChip(st)}
    </span></Tip>;
  })}</>;
}

/** A Levy an empire is under after paying an Age card (public): a plain label, with the resource and the last turn in the tooltip. */
export function AgeEffectChips({ members }: { members: VpEmpire[] }) {
  return <>{members.flatMap((m) => (m.effects ?? []).filter((e) => e.kind === 'levy').map((e) =>
    <Tip key={`${m.id}-${e.kind}`} hoverOnly content={e.title}><span className={`vhc-age-effect is-${e.kind}`} data-testid="age-effect-chip" data-owner={m.id} data-kind={e.kind}
      aria-label={`${m.isMe ? 'You' : m.name}: ${e.title}`}>{e.label}</span></Tip>))}</>;
}

/** Egypt's public Royal Tomb work on its race row: the count toward the tomb, and whether the work is on (its cities stopped) or paused. */
export function TombChip({ members }: { members: VpEmpire[] }) {
  const working = members.filter((m) => m.tomb);
  if (!working.length) return null;
  return <>{working.map((m) => {
    const st = m.tomb!;
    const title = m.isMe
      ? `${tombShort(st)}. ${st.working ? 'None of your cities builds or grows while the work is on.' : 'Paused: your cities build and grow; the count is kept.'}`
      : `${m.name}: ${tombPublicLine(st)}`;
    return <Tip key={m.id} hoverOnly content={title}><span className={`vhc-closed vhc-tomb${st.working ? ' working' : ''}`} data-testid="tomb-chip" data-owner={m.id}
      aria-label={`${m.isMe ? 'Your' : possessiveName(m.name)} ${tombShort(st)}${st.working ? '' : ', paused'}`}>
      <Icon name="goal-royal-tomb" size={11} />{tombChip(st)}
    </span></Tip>;
  })}</>;
}

/** How far ahead of the average empire a row's empire is ("+60%", neutral: the cost is the red chip beside it), with the one rate it causes in the tooltip. */
export function LeadChip({ members, rules = decadenceRules() }: { members: VpEmpire[]; rules?: DecadenceRules }) {
  if (rules.decadenceSlope === 0) return null;
  const ahead = members.filter((m) => m.lead > 0);
  if (!ahead.length) return null;
  const top = ahead.reduce((a, b) => (b.lead > a.lead ? b : a));
  const says = (m: VpEmpire) => {
    const who = m.isMe ? 'Your' : possessiveName(m.name), its = m.isMe ? 'your' : 'its';
    return `${who} Power is ${m.lead}% above the average empire's. ${m.decadence > 0
      ? `The further ahead an empire is, the more its people grow complacent, so ${its} cities grow ${m.decadence}% slower and lose ${m.decadence}% of their Production, Gold and Science.`
      : `That is too little to cut any yield yet.`}`;
  };
  const title = ahead.map(says).join(' ') + ` ${POWER_RULE} ${decadenceCurveText(rules)}`;
  return <Tip hoverOnly content={title}><span className="vhc-lead" data-testid="lead-chip" aria-label={`Power ${top.lead}% above the average empire`}>
    +{top.lead}%
  </span></Tip>;
}

/** The rate that lead costs: every yield of the row's empire cut by this percent (a red chip with a down arrow, since colour is never alone). */
export function DecadenceChip({ members, rules = decadenceRules() }: { members: VpEmpire[]; rules?: DecadenceRules }) {
  if (rules.decadenceSlope === 0) return null;
  const cut = members.filter((m) => m.decadence > 0);
  if (!cut.length) return null;
  const top = cut.reduce((a, b) => (b.decadence > a.decadence ? b : a));
  const title = cut.map((m) => `${m.isMe ? 'Your' : possessiveName(m.name)} cities grow ${m.decadence}% slower (smaller families) and lose ${m.decadence}% of their Production (sloth), Gold (luxury) and Science (complacency).`).join(' ')
    + ` ${DECADENCE_FOOD_RULE}`;
  return <Tip hoverOnly content={title}><span className="vhc-decadence" data-testid="decadence-chip" aria-label={`Decadence: growth ${top.decadence}% slower, Production, Gold and Science cut by ${top.decadence}%`}>
    <Icon name="ui-trend-down" size={9} className="ui-mark" />{top.decadence}%
  </span></Tip>;
}

export { holdHeadline, holdWords, rowRelation, type RowRelation } from '../raceView';
import { holdHeadline, holdWords } from '../raceView';

/** One pip per turn of the hold: filled for turns held, empty for turns still to hold. */
function HoldMeter({ row }: { row: VpRow }) {
  const h = row.hold!;
  return <span className="vhc-hold-meter" role="progressbar" aria-label={t('ui.race.holdStrip.meter', { who: row.label, held: h.turnsHeld, needed: h.turnsNeeded })} aria-valuemin={0} aria-valuemax={h.turnsNeeded} aria-valuenow={Math.min(h.turnsHeld, h.turnsNeeded)}>
    {Array.from({ length: h.turnsNeeded }, (_, i) => <i key={i} className={i < h.turnsHeld ? 'on' : ''} />)}
  </span>;
}

function holdSummary(view: PlayerView, row: VpRow) {
  const { sources, known, permanent } = holdBreakdown(view, row);
  if (!known || !sources) return t('ui.race.holdStrip.below', { target: row.target });
  return permanent ? t('ui.race.holdStrip.kept', { n: sources.secured }) : t('ui.race.holdStrip.loss', { n: lossToReset(row) });
}

/**
 * Teams holding their VP target are counting down to the win: the race says so above its rows,
 * in the empire's own colour, a red-ringed alarm when it is a rival's and gilt when it is yours.
 * Two strips at most in the race; the sheet shows them all.
 */
/** `named`: the headline carries the empire's name (a wide strip), instead of leaving it to the line under it. */
export function HoldStrips({ view, model, limit = 2, named = false }: { view: PlayerView; model: VpModel; limit?: number; named?: boolean }) {
  useLanguage();
  if (!model.holds.length) return null;
  const shown = model.holds.slice(0, limit);
  return <div className="vhc-holds-list" role="group" aria-label={t('ui.race.holdStrip.group')}>
    {shown.map((row) => (
      <div key={row.team} className={`vhc-hold ${row.isMine ? 'mine' : 'rival'}${row.hold!.left <= 2 ? ' last' : ''}`} role="status" aria-label={t('ui.race.holdStrip.aria', { words: holdWords(row), vp: row.vp, target: row.target })} style={empireVars(row.members[0])}>
        <span className="vhc-hold-icon">{row.isMine ? <Star size={9} /> : <Icon name="ui-alert" size={12} className="ui-mark" />}</span>
        <span className="vhc-hold-text">
          <b>{named ? holdWords(row) : holdHeadline(row)}</b>
          <small>{row.isMine || named ? t('ui.race.holdStrip.holding', { vp: row.vp, target: row.target }) : t('ui.race.holdStrip.holdingNamed', { who: row.label, vp: row.vp, target: row.target })}</small>
        </span>
        <HoldMeter row={row} />
        <button type="button" className="link vhc-reset" onClick={() => useGame.getState().set({ vpExpanded: true })}>
          {t('ui.race.holdStrip.seePoints', { summary: holdSummary(view, row) })}
        </button>
      </div>
    ))}
    {model.holds.length > shown.length && <div className="vhc-hold-more">{t('ui.race.holdStrip.more', { n: model.holds.length - shown.length })}</div>}
  </div>;
}
