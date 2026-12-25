// The free-technology choice (docs/design/phone-native/02-spec.md, section 10, "Free technologies"): a rival's Share the
// Learning, or a captured Athenian city's spoils, left free technologies to choose, a decision the turn waits for. In
// the Research page's language: a banner under the nav names who gave them and how many; the cards that can be taken
// are raised and ringed, each with its painting, its crossed-out cost and its headline unlock; tapping one opens it
// in place with every benefit and `Take it free` as the one filled button; once the choice is full the rest lose their
// ring and their `+` (the Research page's marks: `+` can be taken, ✓ is known). The dock counts `1 of 2 chosen`; its `Done`
// is filled, and orders them, once all are chosen (before that it reads `Later` and the offer stays). Nothing is chosen
// for a human. The picking rules are the desktop picker's (`goalActions.ts`); the order resolves when the turn ends.
import { useLayoutEffect, useRef, useState } from 'react';
import { leaderPortraitUrl } from '../../../brand/ornaments';
import { TECH_NAME } from '../../../data';
import { empireTitle, unmetPlayer } from '../../../empires';
import { feel } from '../../../feel';
import { chooseFreeTechs, freeTechAllowed, freeTechGrant, freeTechTarget, pickState, techCount, togglePick } from '../../../goalActions';
import { answerDecision } from '../../../notice';
import { isReadOnlyObserver, useGame } from '../../../store';
import type { PlayerView, TechId } from '../../../types';
import { Amounts } from '../../../ui/Amounts';
import { eraName, eraNumeral, researchCatalog } from '../../../ui/eraResearch';
import { YieldIcon } from '../../../ui/index';
import { techCardUnlocks, unlockCardLine, unlockLabel } from '../../../ui/techCardUnlocks';
import { t } from '../../../l10n';
import { Art, BACK, Benefit, lead, PLUS } from './ResearchPage';
import './research.css';

/** The page for the seat in play, while it has a grant to spend and `freeTechsOpen` is set (Next, This turn, the medallion). */
export function FreeTechLayer({ view }: { view: PlayerView }) {
  const open = useGame((s) => s.freeTechsOpen);
  const orders = useGame((s) => s.orders[s.seat]) ?? [];
  const readOnly = useGame(isReadOnlyObserver);
  const { free } = freeTechGrant(view, orders);
  if (!open || !free || view.finished || readOnly) return null;
  return <FreeTechPage view={view} />;
}

function FreeTechPage({ view }: { view: PlayerView }) {
  const set = useGame((s) => s.set);
  const [chosen, setChosen] = useState<TechId[]>([]);
  const [openTech, setOpenTech] = useState<TechId | null>(null);
  const page = useRef<HTMLElement>(null);
  const r = view.research;
  const free = view.actions!.free_techs!;
  const faction = view.players.find((p) => p.id === view.me)?.faction ?? 'India';
  const target = freeTechTarget(view);
  const allowed = freeTechAllowed(view);
  const from = free.from !== null ? view.players.find((p) => p.id === free.from) : undefined;
  const hidden = !!from && unmetPlayer(view, from.id);
  const portrait = from && !hidden ? leaderPortraitUrl(from.faction, true) : null;
  const complete = chosen.length === target;
  useLayoutEffect(() => { page.current?.focus({ preventScroll: true }); }, []);

  const close = () => { feel.select(); set({ freeTechsOpen: false }); };
  const take = () => {
    if (!complete) return;
    const techs = chosen;
    feel.commit();
    set({ freeTechsOpen: false });
    answerDecision(t('ui.tech.free.orderedShort', { count: techCount(techs.length), names: techs.map((tech) => TECH_NAME[tech]).join(', ') }), (o) => chooseFreeTechs(o, techs), undefined, 'queue');
  };
  const pick = (tech: TechId) => {
    setChosen((c) => togglePick(r, c, tech, target, allowed));
    setOpenTech(null);
    feel.select();
  };
  const toggle = (tech: TechId) => { setOpenTech((t) => (t === tech ? null : tech)); feel.select(); };

  // Only what can be taken (and what is chosen), era by era: the desktop picker's eras, without the locked rows.
  const catalog = researchCatalog(r);
  const takeable = catalog.filter((o) => { const s = pickState(r, chosen, o.tech, allowed); return s === 'open' || s === 'chosen'; });
  const eras = [...new Set(takeable.map((o) => o.era))].sort((a, b) => a - b);
  const who = allowed ? t('ui.tech.free.spoilsPhone', { city: view.cities.find((c) => c.id === free.captured)?.name ?? t('ui.tech.free.capturedCity') })
    : from ? t('ui.tech.free.sharedPhone', { who: hidden ? t('ui.tech.free.unknown') : empireTitle(view, from.team) })
    : t('ui.tech.free.noScience');

  return <section ref={page} tabIndex={-1} data-keys-pass="" className="m-rp m-ft" role="dialog" aria-modal="true" aria-label={t('ui.tech.free.pageAria', { count: techCount(target) })}
    data-testid="free-tech-page" data-game-overlay="" data-dismissible="research">
    <header className="m-rp-nav">
      <button type="button" className="m-rp-back" aria-label={t('ui.tech.free.chooseLater')} onClick={close}>{BACK}</button>
      <h1>{t('ui.tech.free.chooseFree', { count: target })}</h1>
    </header>
    <div className="m-ft-banner" data-testid="free-tech-banner">
      {portrait ? <img src={portrait} alt="" width={40} height={40} draggable={false} /> : <span className="m-ft-seal"><YieldIcon k="science" size={20} /></span>}
      <p>{who}</p>
    </div>
    <div className="m-rp-body">
      {eras.map((era) => <section key={era} className="m-rp-era" aria-label={t('ui.tech.page.eraTechs', { era: eraName(era) })}>
        <h2>{eraNumeral(era)} · {eraName(era)}</h2>
        {takeable.filter((o) => o.era === era).map(({ tech, cost }) => {
          const state = pickState(r, chosen, tech, allowed);
          const isChosen = state === 'chosen';
          const isOpen = openTech === tech;
          const entries = techCardUnlocks(r, tech, faction);
          const head = entries[0] ? (entries[0].kind === 'Effect' ? unlockCardLine(entries[0], faction) : t('ui.tech.page.unlocks', { name: unlockLabel(entries[0], faction) })) : '';
          const full = !isChosen && complete;
          return <div key={tech} className={`m-tc m-ft-card${isChosen ? ' chosen' : full ? ' spare' : ' takeable'}${isOpen ? ' open' : ''}`} data-tech={tech} data-state={state}>
            <button type="button" className="m-tc-hd" aria-expanded={isOpen} aria-label={`${TECH_NAME[tech]}. ${isChosen ? t('ui.tech.free.chosenN', { n: chosen.indexOf(tech) + 1, total: target }) : t('ui.tech.free.freeTake')}.`} onClick={() => toggle(tech)}>
              <Art entry={lead(entries, faction)} faction={faction} size={44} />
              <span className="m-tc-text">
                <b>{TECH_NAME[tech]}</b>
                {!isOpen && <small><YieldIcon k="science" size={12} /> <s className="m-num">{cost.total}</s>{t('ui.tech.free.free')}{head ? ' · ' : ''}<Amounts text={head} /></small>}
              </span>
              {isChosen ? <i className="m-tc-qn m-ft-n" aria-hidden="true">{chosen.indexOf(tech) + 1}</i> : !full && !isOpen && <span className="m-tc-mark">{PLUS}</span>}
            </button>
            {isOpen && <div className="m-tc-body">
              {entries.length ? entries.map((e, i) => <Benefit key={i} entry={e} faction={faction} />) : <p className="m-tc-facts">{t('ui.tech.noUnlocks')}</p>}
              <div className="m-tc-acts">
                {isChosen ? <button type="button" className="m-btn grow" data-testid="free-tech-remove" onClick={() => pick(tech)}>{t('ui.tech.page.remove')}</button>
                  : <button type="button" className={`m-btn grow${full ? '' : ' pri'}`} data-testid="free-tech-take" disabled={full} onClick={() => pick(tech)}>{full ? t('ui.tech.free.nChosen', { n: target }) : t('ui.tech.free.takeFree')}</button>}
              </div>
            </div>}
          </div>;
        })}
      </section>)}
      {eras.length === 0 && <p className="m-rp-note">{t('ui.tech.free.noneNow')}</p>}
    </div>
    <footer className="m-rp-dock">
      <span className="m-rp-q" role="status" aria-live="polite"><b>{t('ui.tech.free.nOfChosen', { n: chosen.length, total: target })}</b><small>{chosen.length ? chosen.map((tech) => TECH_NAME[tech]).join(', ') : t('ui.tech.free.arriveShort')}</small></span>
      {complete ? <button type="button" className="m-btn pri" data-testid="free-tech-done" onClick={take}>{t('ui.tech.page.done')}</button>
        : <button type="button" className="m-btn" data-testid="free-tech-later" onClick={close}>{t('ui.tech.free.laterBtn')}</button>}
    </footer>
  </section>;
}
