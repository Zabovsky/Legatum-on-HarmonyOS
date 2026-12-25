// The score ledger (round 3 of "Every Way to Score", design mockup): one table answers the four
// questions a player opens this screen with. Who's winning: the empires are the columns, in rank
// order, with their VP. How close am I: your column is gilt wherever it falls. What's my next point:
// every way to score is a row, and your cell says held, open or not reached, with your progress
// where only you can see it. What can I take: the world wonder rows show who builds and holds each. A row expands in place for its rule and the public facts behind it; nothing here
// recommends a route (user, 2026-10-06).
import { GREAT_WORK_VP, RULES, ageName } from '../data';
import { isScoreGame, ledgerName } from '../score';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { holdBreakdown, lossToReset } from '../holdSources';
import { useGame } from '../store';
import { Icon } from './bits';
import { Tip } from './Tip';
import { Amount } from './Amounts';
import { Glyph } from './ringMedallion';
import { CrestMedallion, Star, roman } from '../brand/ornaments';
import { PortraitRoundel } from './premium';
import { EmpireCrest, EraObjectives, FAMILY_ICON, Meter, VpPips, VpSeal, empireVars } from './vpParts';
import { holdWords } from '../raceView';
import { keepNameTogether } from './nameWrap';
import { TWO_VP_AGE } from '../ageCards';
import { type Source, type VpEmpire, type VpModel, type VpRow } from '../vpModel';
import { pluralName, possessiveName } from '../plural';
import type { ObjectiveFamily, PlayerView } from '../types';
import './scoreLedger.css';
import { formatNumber } from '../l10n/numbers';
import { getLanguage, t } from '../l10n';
import { notMetExplore } from '../raceCopy';
import { peopleCase } from '../l10n/people';
import { useLanguage } from '../l10n/useLanguage';


const fmt = (n: number) => formatNumber(n);

const whoOf = (e: VpEmpire) => (e.isMe ? t('ui.race.you') : e.name);
const goalWho = (e: VpEmpire) => (e.isMe ? t('ui.race.ledger.yourGoal') : possessiveName(e.name));

/** A point marker: the empire's ink and the source's icon. */
function Token({ e, icon, of, title, dim }: { e: VpEmpire; icon: string; of?: VpEmpire; title?: string; dim?: boolean }) {
  const token = <span className={`sl-token${e.isMe ? ' mine' : ''}${dim ? ' dim' : ''}`} style={empireVars(e)} role="img" aria-label={title}>
    <Glyph name={icon} size={13} />
    {of && of.id !== e.id && <span className="sl-token-of"><EmpireCrest e={of} size={11} /></span>}
  </span>;
  return title ? <Tip hoverOnly content={title}>{token}</Tip> : token;
}

function Socket({ title, faint }: { title?: string; faint?: boolean }) {
  const socket = <span className={`sl-socket${faint ? ' faint' : ''}`} role="img" aria-label={title} />;
  return title ? <Tip hoverOnly content={title}>{socket}</Tip> : socket;
}

function WorkCell({ s, e }: { s: Source; e: VpEmpire }) {
  const f = s.facts.find((x) => x.id === e.id);
  if (s.owners.includes(e.id)) return <div className="sl-cell"><Token e={e} icon={s.icon} title={t('ui.race.ledger.token', { who: whoOf(e), what: f?.label ?? t('ui.race.ledger.worldWonder'), vp: s.vp })} /><small className="sl-under">{f?.label}</small></div>;
  if (f?.label) {
    const [name, prog] = f.label.split(/ (?=\d)/);
    const builder = e.isMe ? t('ui.race.ledger.youAre') : t(pluralName(e.name) ? 'ui.race.ledger.theyAre' : 'ui.race.ledger.itIs', { who: e.name });
    return <div className="sl-cell"><Socket title={t('ui.race.ledger.building', { who: builder, what: f.label })} /><small className="sl-under">{name}<span className="sl-building"> {prog}</span></small></div>;
  }
  const owner = e.isMe ? t('ui.race.ledger.youHave') : t(pluralName(e.name) ? 'ui.race.ledger.theyHave' : 'ui.race.ledger.itHas', { who: getLanguage() === 'ru' ? peopleCase(e.name, 'gen') : e.name });
  return <div className="sl-cell"><Socket title={t('ui.race.ledger.noWonder', { who: owner })} /></div>;
}

/** The faction goal row: each empire's own goal (and any held goal its colours score for). */
function GoalCell({ model, e, held }: { model: VpModel; e: VpEmpire; held: boolean }) {
  const scoring = e.held.filter((s) => s.kind === 'goal' && Boolean(s.live || s.held) === held);
  const g = e.goal;
  const ownGoalHere = Boolean(g.live || g.held) === held;
  if (!ownGoalHere && !scoring.length) return <div className="sl-cell"><span className="sl-empty">—</span></div>;
  const of = (s: Source) => model.empires.find((x) => x.id === s.only);
  if (scoring.length) {
    const ownScored = scoring.some((s) => s.id === g.id);
    return <div className="sl-cell">
      <span className="sl-tokens">{scoring.map((s) => <Token key={s.id} e={e} icon={s.icon} of={of(s)} title={t(s.live || s.held ? 'ui.race.ledger.tokenHeld' : 'ui.race.ledger.token', { who: whoOf(e), what: s.name, vp: s.vp })} />)}{ownGoalHere && !ownScored && <Socket title={t('ui.race.ledger.goalSocket', { who: goalWho(e), name: g.name, rule: g.rule, note: g.holdNote ?? t('ui.race.ledger.notYetScored') })} />}</span>
      <small className="sl-under">{scoring.map((s) => s.name).join(', ')}</small>
      {e.isMe && ownGoalHere && !ownScored && g.progress && <span className="sl-mini-meter" role="progressbar" aria-valuemin={0} aria-valuemax={g.progress.target} aria-valuenow={Math.min(g.progress.value, g.progress.target)} aria-label={g.progress.label}><i style={{ width: `${Math.min(100, (g.progress.value / Math.max(1, g.progress.target)) * 100)}%` }} /><b>{fmt(Math.min(g.progress.value, g.progress.target))}/{fmt(g.progress.target)}</b></span>}
    </div>;
  }
  const publicLine = g.facts[0]?.label;
  return <div className="sl-cell" title={t('ui.race.ledger.goalTitle', { who: e.isMe ? t('ui.race.ledger.yourGoalTitle') : t('ui.race.ledger.theirGoalTitle', { who: possessiveName(e.name) }), name: g.name, rule: g.rule })}>
    <Socket title={t('ui.race.ledger.goalSocket', { who: goalWho(e), name: g.name, rule: g.rule, note: g.holdNote ?? t('ui.race.ledger.notYetScored') })} />
    <small className="sl-under">{g.name}</small>
    {e.isMe && g.progress && <span className="sl-mini-meter" role="progressbar" aria-valuemin={0} aria-valuemax={g.progress.target} aria-valuenow={Math.min(g.progress.value, g.progress.target)} aria-label={g.progress.label}><i style={{ width: `${Math.min(100, (g.progress.value / Math.max(1, g.progress.target)) * 100)}%` }} /><b>{fmt(Math.min(g.progress.value, g.progress.target))}/{fmt(g.progress.target)}</b></span>}
    {!e.isMe && publicLine && <small className="sl-public">{publicLine.replace(/ \(public count\)$/, '')}</small>}
  </div>;
}

/** The capitals row: one token per rival first capital this empire holds now, in its ink. */
function CapitalCell({ model, e }: { model: VpModel; e: VpEmpire }) {
  const names = model.capitals.find((c) => c.owner === e.id)?.names ?? [];
  const who = whoOf(e);
  const holds = e.isMe ? t('ui.race.ledger.holdYou') : pluralName(e.name) ? t('ui.race.ledger.hold') : t('ui.race.ledger.holds');
  if (!names.length) return <div className="sl-cell"><Socket title={t('ui.race.ledger.noCapital', { who, verb: holds })} /><small className="sl-under">{t('ui.race.ledger.noneHeld')}</small></div>;
  return <div className="sl-cell">
    <span className="sl-tokens">{names.map((n) => <Token key={n} e={e} icon="city" title={t('ui.race.ledger.capitalToken', { who, verb: holds, city: n, holder: e.isMe ? t('ui.race.ledger.youHold') : pluralName(e.name) ? t('ui.race.ledger.theyHold') : t('ui.race.ledger.itHolds') })} />)}</span>
    <small className="sl-under">{names.join(', ')}</small>
  </div>;
}

function EraCell({ s, e }: { s: Source; e: VpEmpire }) {
  const info = s.era!;
  const who = whoOf(e);
  // One check for the token and the row's status word: has this empire scored the Age (`info.scored`)?
  // The card it used names the token; a save whose card is no longer drawn gets the Age's own mark.
  if (!info.scored.includes(e.id)) return <div className="sl-cell"><Socket title={t('ui.race.ledger.ageUnscored', { who, verb: e.isMe || pluralName(e.name) ? t('ui.race.ledger.have') : t('ui.race.ledger.has'), age: ageName(info.eraName) })} /></div>;
  const scoredWith = info.objectives.find((o) => o.scorers.includes(e.id));
  if (!scoredWith) return <div className="sl-cell"><Token e={e} icon={s.icon} title={t(e.isMe || pluralName(e.name) ? 'ui.race.ledger.ageScored' : 'ui.race.ledger.ageScoredIt', { who, age: ageName(info.eraName) })} /></div>;
  return <div className="sl-cell"><Token e={e} icon={FAMILY_ICON[scoredWith.family as ObjectiveFamily]} title={t(e.isMe || pluralName(e.name) ? 'ui.race.ledger.ageScoredWith' : 'ui.race.ledger.ageScoredWithIt', { who, age: ageName(info.eraName), what: scoredWith.text })} /></div>;
}

/** An Age's status for the viewer, in one line. */
function eraLine(s: Source): string {
  return s.era!.myScored ? t('ui.race.ledger.eraYou') : t('ui.race.ledger.eraPay');
}

/** One line for the empires a detail list leaves out because you haven't met them. */
function UnmetNote({ model }: { model: VpModel }) {
  const n = model.empires.filter((e) => e.unmet).length;
  return n ? <p className="sl-detail-note">{notMetExplore(n)}</p> : null;
}

function RowDetail({ model, s, kind }: { model: VpModel; s?: Source; kind: 'work' | 'goal' | 'heldGoal' | 'capital' | 'era' }) {
  if (kind === 'goal' || kind === 'heldGoal') {
    return <div className="sl-detail">
      <p className="sl-detail-rule">{kind === 'heldGoal' ? t('ui.race.ledger.heldGoalRule') : t('ui.race.ledger.keptGoalRule')}</p>
      <ul className="sl-goals">
        {model.empires.filter((e) => !e.unmet && Boolean(e.goal.live || e.goal.held) === (kind === 'heldGoal')).map((e) => {
          const g = e.goal;
          const done = g.owners.length > 0;
          return <li key={e.id} className={e.isMe ? 'me' : ''} style={empireVars(e)}>
            <CrestMedallion faction={e.faction} color={e.ink} size={18} />
            <div>
              <span className="sl-goal-title"><b>{e.isMe ? t('ui.race.ledger.yourGoalTitle') : e.name}: {g.name}</b><VpSeal vp={g.vp} className="inline sl-seal" /></span>
              <span className="sl-goal-rule">{g.rule}.{g.live && !g.held ? t('ui.race.ledger.lostTurn') : ''}</span>
              {g.held && g.holdNote && <span className="sl-goal-note">{g.holdNote}</span>}
              {g.heldAt && <button type="button" className="btn quiet sl-locate" onClick={() => { useGame.getState().set({ vpExpanded: false }); useGame.getState().jumpTo(g.heldAt!); }}>{t('ui.race.ledger.showOnMap')}</button>}
              {e.isMe && g.progress && !done && <Meter p={g.progress} color={e.ink} />}
            </div>
            <span className={`sl-goal-state${done ? ' done' : ''}`}>{done ? (g.held ? t('ui.race.ledger.heldBy', { who: model.empires.find((x) => x.id === g.owners[0])?.name ?? t('ui.race.ledger.anotherEmpire') }) : t('ui.race.ledger.done')) : t('ui.race.ledger.notYet')}</span>
          </li>;
        })}
      </ul>
      <UnmetNote model={model} />
    </div>;
  }
  if (kind === 'capital') {
    return <div className="sl-detail">
      <p className="sl-detail-rule">{t('ui.race.ledger.capitalRule')}</p>
      <ul className="sl-goals">
        {model.empires.filter((e) => !e.unmet).map((e) => {
          const names = model.capitals.find((c) => c.owner === e.id)?.names ?? [];
          return <li key={e.id} className={e.isMe ? 'me' : ''} style={empireVars(e)}>
            <CrestMedallion faction={e.faction} color={e.ink} size={18} />
            <div><span className="sl-goal-title"><b>{e.isMe ? t('ui.race.you') : e.name}</b></span><span className="sl-goal-rule">{names.length ? names.join(', ') : t('ui.race.ledger.noRivalCapital')}</span></div>
            <span className={`sl-goal-state${names.length ? ' done' : ''}`}>{t('ui.race.ledger.vpN', { n: names.length })}</span>
          </li>;
        })}
      </ul>
      <UnmetNote model={model} />
    </div>;
  }
  if (!s) return null;
  if (kind === 'work') {
    const building = s.facts.filter((f) => f.label && !s.owners.includes(f.id));
    return <div className="sl-detail">
      <p className="sl-detail-rule">{s.rule}</p>
      <p className="sl-detail-note">{t('ui.race.ledger.wonderNote', { vp: GREAT_WORK_VP, builders: building.length ? t('ui.race.ledger.knownBuilders', { list: building.map((f) => `${model.empires.find((e) => e.id === f.id)?.name} (${f.label})`).join(', ') }) : t('ui.race.ledger.noWonderBuilding') })}</p>
    </div>;
  }
  const info = s.era!;
  // The capital and wonder exception belongs only to the two capture cards.
  const captureCard = info.objectives.some((o) => o.kind === 'HumbleTheMighty' || o.kind === 'Breach');
  return <div className={`sl-detail sl-era${info.myScored ? ' scored' : ''}`}>
    <p className="sl-detail-rule">{eraLine(s)} <span className="sl-detail-fine">{`${info.myScored ? '' : t('ui.race.ledger.everyPayment')}${captureCard ? t('ui.race.ledger.captureCards') : ''}`}</span></p>
    <EraObjectives model={model} s={s} />
  </div>;
}

type Row = { id: string; kind: 'work' | 'goal' | 'heldGoal' | 'capital' | 'era'; name: ReactNode; rule: string; vp: number; s?: Source; numeral?: string; dim?: boolean; status?: string };

/** The viewer's standing in an Age, as one or two words beside its name. */
function eraStatusWord(s: Source): string {
  return s.era!.myScored ? t('ui.race.ledger.scored') : t('ui.race.ledger.openAll');
}

function rowsOf(model: VpModel): { kept: Row[]; held: Row[]; eras: Row[] } {
  const kept: Row[] = [
    ...model.works.filter((s) => !s.live && !s.held).map((s): Row => ({ id: s.id, kind: 'work', name: s.name, rule: t('ui.race.ledger.completeWonder'), vp: s.vp, s })),
    { id: 'goal', kind: 'goal', name: t('ui.race.ledger.factionGoals'), rule: t('ui.race.ledger.keptOnce'), vp: 2 },
  ];
  const held: Row[] = [
    ...model.works.filter((s) => s.live || s.held).map((s): Row => ({ id: s.id, kind: 'work', name: s.name, rule: s.rule, vp: s.vp, s })),
    { id: 'held-goal', kind: 'heldGoal', name: t('ui.race.ledger.factionGoals'), rule: t('ui.race.ledger.lostCondition'), vp: 2 },
    { id: 'capitals-held', kind: 'capital', name: t('ui.race.ledger.rivalCapitals'), rule: t('ui.race.ledger.capitalShort'), vp: 1 },
  ];
  const eras: Row[] = model.eras.map((s): Row => ({
    id: s.id, kind: 'era', name: s.era!.eraName, numeral: roman(s.era!.era), rule: '', vp: s.vp, s,
    dim: s.era!.entered.length === 0 && s.owners.length === 0, status: eraStatusWord(s),
  }));
  return { kept, held, eras };
}

/** The column head: the empire, its VP, a 10-pip track, the hold countdown and decadence when they apply. */
function ColumnHead({ row, e, span, showDecadence }: { row: VpRow; e: VpEmpire; span: number; showDecadence: boolean }) {
  const first = row.members[0]?.id === e.id;
  // An empire you haven't met shows only its rank and VP, as in the rivals table: no portrait, name, AI level, Gold or decadence.
  const hide = e.unmet;
  return <th scope="col" className={`sl-col${e.isMe ? ' mine' : ''}${first ? ' first' : ''}${span > 1 ? ' team' : ''}${row.isMine && span > 1 ? ' own-team' : ''}${hide ? ' unmet' : ''}`} style={hide ? undefined : empireVars(e)}>
    <span className="sl-rank" aria-label={t('ui.race.ledger.rank', { n: row.rank })}>{first ? roman(row.rank) : ''}</span>
    {hide ? <EmpireCrest e={e} size={30} /> : <PortraitRoundel faction={e.faction} size={30} color={e.ink} />}
    <span className="sl-col-name" title={hide ? t('ui.race.ledger.unknownTitle') : e.name}>{e.isMe ? t('ui.race.you') : hide ? t('ui.race.unknown') : keepNameTogether(e.name)}</span>
    {hide ? <small className="sl-ai-level sl-not-met">{t('ui.race.notMet')}</small> : e.aiLevel && <small className="sl-ai-level">{t('ui.race.ledger.aiLevel', { level: e.aiLevel })}</small>}
    <span className="sl-col-vp"><b>{row.vp}</b><small>/{row.target} VP</small></span>
    {!hide && <span className="sl-gold" title={e.isMe ? t('ui.race.ledger.treasuryYou') : t('ui.race.ledger.treasuryIts')}><Amount n={e.gold} unit="Gold" /></span>}
    {first && <VpPips className="sl-pips" vp={row.vp} target={row.target} mine={e.isMe} />}
    {first && row.hold && <span className={`sl-hold${row.isMine ? ' mine' : ''}`} title={holdWords(row)}>{row.hold.left === 0 ? (row.isMine ? (span > 1 ? t('ui.race.ledger.teamWinNow') : t('ui.race.ledger.youWinNow')) : t('ui.race.ledger.winsNow')) : <>{row.isMine ? (span > 1 ? t('ui.race.ledger.teamWinIn') : t('ui.race.ledger.youWinIn')) : t('ui.race.ledger.winsIn')} {row.hold.left}</>}</span>}
    {showDecadence && !hide && e.decadence > 0 && <span className="sl-decadence" title={t('ui.race.ledger.decadenceTitle', { power: e.power, lead: e.lead, n: e.decadence })}>{t('ui.race.ledger.decadence', { n: e.decadence })}</span>}
  </th>;
}

function HoldDetails({ view, row, close }: { view: PlayerView; row: VpRow; close: () => void }) {
  const { sources, exposed, known, permanent } = holdBreakdown(view, row);
  const needed = lossToReset(row);
  return <section className={`sl-countdown${row.isMine ? ' mine' : ''}`} aria-label={holdWords(row)}>
    <h3>{holdWords(row)} <small>{row.vp}/{row.target} VP</small></h3>
    <p>{permanent
      ? t('ui.race.ledger.permanent')
      : t('ui.race.ledger.resetLoss', { n: needed })}
      {known && sources && <> <b>{t('ui.race.ledger.permRisk', { secured: sources.secured, exposed })}</b></>}
    </p>
    {sources && sources.stakes.length > 0 && <div className="sl-stakes">
      {sources.stakes.map(({ name, vp, at }, i) => at
        ? <button type="button" key={i} onClick={() => { close(); useGame.getState().jumpTo(at, true); }}>
          {name} · {vp} VP <span>{t('ui.race.ledger.showOnMap')}</span>
        </button>
        : <span key={i}>{name} · {vp} VP</span>)}
    </div>}
  </section>;
}

export function ScoreLedger({ model, turn, close, closeRef }: { model: VpModel; turn: number; close: () => void; closeRef: React.RefObject<HTMLButtonElement | null> }) {
  useLanguage();
  // The Age in focus is the newest one you have not scored: every empire can score it from the turn it begins. It opens
  // with the ledger, so its card is in view.
  const current = [...model.eras].reverse().find((s) => !s.era!.myScored);
  const [open, setOpen] = useState<string | null>(() => current?.id ?? null);
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));
  const body = useRef<HTMLDivElement>(null);
  const view = useGame((s) => s.views?.[s.seat]);
  const live = view && !view.finished && !view.continued_after_victory;
  const countdowns = live && model.holds.map((row) => <HoldDetails key={row.team} view={view} row={row} close={close} />);
  // The ledger opens on the open Age, so its cards and claims are in view, not below the held rows.
  useEffect(() => {
    if (!current || (live && model.holds.length)) return;
    // The sheet's dialog opens in its own effect, which runs after this one: until then the body has no layout, so wait a frame.
    const frame = requestAnimationFrame(() => {
      const box = body.current;
      const row = box?.querySelector<HTMLElement>(`[data-row="${current.id}"]`);
      if (!box || !row) return;
      // Scroll so the Ages heading is the first thing under the column heads.
      const sections = [...box.querySelectorAll<HTMLElement>('tr.sl-section')].filter((t) => t.offsetTop <= row.offsetTop);
      const lastSection = sections[sections.length - 1];
      const top = lastSection ? lastSection.offsetTop : row.offsetTop;
      box.scrollTop = Math.max(0, top - (box.querySelector('thead')?.getBoundingClientRect().height ?? 0));
    });
    return () => cancelAnimationFrame(frame);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const columns = model.rows.flatMap((row) => row.members.map((e) => ({ row, e })));
  const n = columns.length;
  const { kept, held, eras } = rowsOf(model);
  const target = model.rows[0]?.target ?? 10;

  const renderRow = (r: Row) => {
    const isOpen = open === r.id;
    const cells = columns.map(({ e }) => {
      let cell: ReactNode;
      if (e.unmet) cell = <div className="sl-cell" title={t('ui.race.ledger.notMetTitle')}><span className="sl-unknown-cell"><EmpireCrest e={e} size={18} /></span></div>;
      else if (r.kind === 'work') cell = <WorkCell s={r.s!} e={e} />;
      else if (r.kind === 'capital') cell = <CapitalCell model={model} e={e} />;
      else if (r.kind === 'goal' || r.kind === 'heldGoal') cell = <GoalCell model={model} e={e} held={r.kind === 'heldGoal'} />;
      else cell = <EraCell s={r.s!} e={e} />;
      return <td key={e.id} className={`${e.isMe ? 'mine' : ''}${e.id === columns[0]?.e.id ? ' first' : ''}${e.unmet ? ' unmet' : ''}`} style={e.unmet ? undefined : empireVars(e)}>{cell}</td>;
    });
    return <Fragment key={r.id}>
      <tr key={r.id} className={`sl-row k-${r.kind}${isOpen ? ' open' : ''}${r.dim ? ' dim' : ''}`} data-row={r.id}>
        <th scope="row" className="sl-label">
          <button type="button" className="sl-row-btn" aria-expanded={isOpen} aria-controls={`sl-detail-${r.id}`} onClick={() => toggle(r.id)} title={r.rule || undefined}>
            <span className="sl-chev" aria-hidden="true"><i className="sl-chev-fallback" /></span>
            {r.numeral && <span className="sl-numeral">{r.numeral}</span>}
            <span className="sl-label-text">
              <span className="sl-name">{r.name} <VpSeal vp={r.vp} className="inline sl-seal" />{r.status && <span className="sl-status">{r.status}</span>}</span>
              {r.rule && <span className="sl-rule">{r.rule}</span>}
            </span>
          </button>
        </th>
        {cells}
      </tr>
      {isOpen && <tr key={`${r.id}-detail`} className="sl-row-detail" id={`sl-detail-${r.id}`}><td colSpan={n + 1}><RowDetail model={model} s={r.s} kind={r.kind} /></td></tr>}
    </Fragment>;
  };

  const subs = {
    kept: t('ui.race.ledger.subKept'),
    held: t('ui.race.ledger.subHeld'),
    eras: t('ui.race.ledger.subAges', { age: TWO_VP_AGE }),
  };
  const head = <header className="sl-head">
    <div>
      <span className="sl-kick"><Star size={8} /> {t('ui.race.ledger.kick', { turn })}</span>
      <h2 id="vh-sheet-title">{view ? ledgerName(view) : t('ui.race.ledger.scoreLedger')}</h2>
    </div>
    {view && isScoreGame(view)
      ? <p className="sl-win">{t('ui.race.ledger.blitzWin', { n: RULES.blitz.score.Vp })}</p>
      : <p className="sl-win">{t('ui.race.ledger.holdWin', { target })}</p>}
    <button ref={closeRef} type="button" className="btn quiet vh-close" onClick={close} aria-label={view && isScoreGame(view) ? t('ui.race.ledger.closeVp') : t('ui.race.ledger.closeScore')}>{t('ui.common.close')} <kbd className="kbd">Esc</kbd></button>
  </header>;


  const section = (title: string, sub: string, icon: string) => <tr className="sl-section"><th scope="colgroup" colSpan={n + 1}><span className="sl-sec"><Icon name={icon} size={11} />{title}<span className="sl-sec-sub">{sub}</span></span><span className="sl-sec-rule" /></th></tr>;

  return <>
    {head}
    <div className="sl-body" ref={body}>
      {countdowns}
      <table className="sl-table">
        <thead>
          <tr className="sl-cols">
            <th scope="col" className="sl-corner"><span className="sl-corner-text">{t('ui.race.ledger.howToScore')}</span><span className="sl-corner-sub">{columns.some(({ e }) => e.isMe) ? t('ui.race.ledger.raceYours') : t('ui.race.ledger.raceBest')}</span></th>
            {columns.map(({ row, e }) => <ColumnHead key={e.id} row={row} e={e} span={row.members.length} showDecadence={model.raceRules.rules.decadenceSlope > 0} />)}
          </tr>
        </thead>
        <tbody>
          {section(t('ui.race.ledger.keptForGood'), subs.kept, 'vp')}
          {kept.map(renderRow)}
          {section(t('ui.race.ledger.held'), subs.held, 'vp')}
          {held.map(renderRow)}
          {section(t('ui.race.ledger.ages'), subs.eras, 'milestone-six-techs')}
          {eras.map(renderRow)}
        </tbody>
      </table>
    </div>
  </>;
}
