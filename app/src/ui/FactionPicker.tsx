// A TI4-style faction picker: a full-screen gallery of crests plus a detail sheet for the chosen
// faction (lore, playstyle pips, strengths paired with their price, the painted cards of its special
// unit and buildings, its goal in one block, and its counter). The click is the selection: clicking a tile (or arrowing to it) makes
// it the seat's faction at once and shows its sheet. There is no hover preview and no confirm
// button; Close (or Return, or Esc) just closes the dialog and the choice stays.
import { useEffect, useId, useRef, useState } from 'react';
import { RULES, FACTIONS, FACTION_GOAL, FACTION_INFO, factionGoalTerms, factionGoalVp, type FactionGoal } from '../data';
import { FACTION_SHEETS, sheetCards } from '../factionSheets';
import type { FactionChoice } from '../lobby';
import type { Faction } from '../types';
import { Icon, Kbd } from './bits';
import { Amounts } from './Amounts';
import { MedallionRow, PieceCard, PortraitFrame, PortraitRoundel, StarDivider } from './premium';
import { RANDOM_PORTRAIT_URL } from '../brand/ornaments';
import { useCoarsePointer } from './useCoarsePointer';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import './FactionPicker.css';

function Pips({ label, value, max = 5 }: { label: string; value: number; max?: number }) {
  return (
    <span className="fs-pips" aria-label={t('ui.setup.pipsAria', { label, value, max })}>
      <span className="fs-pips-label">{label}</span>
      <span className="fs-pips-dots" aria-hidden="true">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={`fs-pip ${i < value ? 'on' : ''}`} />
        ))}
      </span>
    </span>
  );
}

export function FactionPicker({
  value,
  onChange,
  label,
  disabled,
  locked,
}: {
  value: FactionChoice;
  onChange: (f: FactionChoice) => void;
  label: string;
  disabled?: boolean;
  /** A human seat when paid factions are switched on (`purchases.ts`): factions this seat may not start with are dimmed,
   *  say "Paid" in place of their tagline, and open their sheet to read without becoming the seat's choice. */
  locked?: (f: Faction) => boolean;
}) {
  useLanguage();
  const [open, setOpen] = useState(false);
  /** A paid faction this seat can't start with, opened to read its sheet: shown, never chosen. */
  const [preview, setPreview] = useState<Faction | null>(null);
  const touch = useCoarsePointer();
  const choices: FactionChoice[] = ['Random', ...FACTIONS];
  const titleId = useId();
  const sheetId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const tiles = useRef<(HTMLButtonElement | null)[]>([]);
  const current = choices.indexOf(value);
  const isLocked = (f: FactionChoice | undefined) => f !== undefined && f !== 'Random' && locked?.(f) === true;
  /** A locked tile's tagline: it says the faction is paid, on every layout, in place of its identity. */
  const paidLine = <span className="fs-paid" data-testid="fs-paid"><Icon name="mark-lock" size={10} className="ui-mark" /> {t('ui.setup.paid')}</span>;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      tiles.current[current]?.focus({ preventScroll: true });
      tiles.current[current]?.scrollIntoView({ block: 'nearest' });
    } else if (!open && el.open) el.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const close = () => {
    setOpen(false);
    setPreview(null);
    trigger.current?.focus();
  };
  // Arrow keys move the selection: the next faction becomes the seat's choice, same as a click.
  // `step` is the way to look for a choosable tile when the target is locked (End looks back from the end).
  const move = (to: number, step: 1 | -1) => {
    setPreview(null);
    let next = (to + choices.length) % choices.length;
    // A paid faction a human seat does not own can't be chosen: skip over it.
    for (let tries = 0; isLocked(choices[next]) && tries < choices.length; tries++) next = (next + step + choices.length) % choices.length;
    const choice = choices[next];
    if (!choice) return;
    onChange(choice);
    tiles.current[next]?.focus({ preventScroll: true });
    tiles.current[next]?.scrollIntoView({ block: 'nearest' });
  };

  const shown: FactionChoice = preview ?? value;
  const shownLocked = isLocked(shown);

  return (
    <div className="faction-picker">
      <button
        ref={trigger}
        className="lobby-select faction-current"
        aria-haspopup="dialog"
        aria-label={`${label}: ${value === 'Random' ? t('ui.setup.random') : FACTION_INFO[value].name}`}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {/* Eager: a lazy image in a button that is on screen from the first frame can stay blank in iOS WebKit. */}
        <PortraitRoundel faction={value} size={48} eager />
        <span className="faction-current-text">
          <span className="faction-current-name">{value === 'Random' ? t('ui.setup.random') : FACTION_INFO[value].name}</span>
          <span className="faction-current-identity">{value === 'Random' ? t('ui.setup.randomMotto') : isLocked(value) ? paidLine : FACTION_SHEETS[value].identity}</span>
        </span>
      </button>
      <dialog
        ref={dialog}
        className="faction-stage"
        aria-labelledby={titleId}
        data-testid="faction-stage"
        onCancel={(e) => { e.preventDefault(); close(); }}
        onClose={close}
        // A click on the dimmed backdrop lands on the dialog element itself: it closes, keeping the choice.
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Tab') {
            const stops = e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"])');
            const first = stops[0], last = stops[stops.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
          } else if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
            e.preventDefault();
            if (e.key === 'Home') move(0, 1);
            else if (e.key === 'End') move(choices.length - 1, -1);
            else { const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1; move(current + step, step); }
          } else if (e.key === 'Enter') {
            e.preventDefault();
            close();
          }
        }}
      >
        <header className="fs-head">
          <h1 id={titleId}>{t('ui.setup.chooseYourEmpire')}</h1>
          <span className="fs-chosen" role="status" data-testid="faction-chosen">
            <Icon name="ui-check" size={14} className="ui-mark" />
            <span>{t('ui.setup.chosen')}<strong>{value === 'Random' ? t('ui.setup.random') : FACTION_INFO[value].name}</strong></span>
          </span>
          <button className="btn primary fs-close" onClick={close} aria-label={t('ui.setup.closePicker')}>
            {t('ui.common.close')} {!touch && <Kbd>Return</Kbd>}
          </button>
        </header>
        <div className="fs-body">
          <div className="fs-gallery" role="listbox" aria-label={label}>
            {choices.map((f, i) => (
              <button
                key={f}
                ref={(el) => { tiles.current[i] = el; }}
                role="option"
                data-faction={f}
                tabIndex={current === i ? 0 : -1}
                aria-selected={current === i}
                aria-disabled={isLocked(f) || undefined}
                aria-describedby={current === i ? sheetId : undefined}
                className={`fs-tile ${current === i ? 'on' : ''} ${isLocked(f) ? 'locked' : ''} ${preview === f ? 'previewing' : ''}`}
                // The click is the selection. Focus is set by hand because Safari does not focus a
                // button on click, and the arrow keys need to start from the clicked tile.
                onClick={(e) => {
                  if (isLocked(f)) {
                    // Read it, don't choose it: the seat keeps its faction.
                    setPreview(f as Faction);
                    e.currentTarget.focus({ preventScroll: true });
                    return;
                  }
                  setPreview(null);
                  onChange(f);
                  e.currentTarget.focus({ preventScroll: true });
                }}
              >
                <PortraitRoundel faction={f} size={36} className="fs-thumb" />
                <span className="fs-tile-text">
                  <span className="fs-tile-name">{f === 'Random' ? t('ui.setup.random') : FACTION_INFO[f].name}{f !== 'Random' && FACTION_SHEETS[f].early && <span className="fs-early-tag">{t('ui.setup.earlyDesign')}</span>}{f !== 'Random' && FACTION_SHEETS[f].beta && <span className="fs-early-tag" data-testid="fs-beta" title={t('ui.setup.betaExcluded')}>{t('ui.setup.beta')}</span>}</span>
                  <span className="fs-tile-identity">{f === 'Random' ? t('ui.setup.randomMotto') : isLocked(f) ? paidLine : FACTION_SHEETS[f].identity}</span>
                </span>
                {current === i && <Icon name="ui-check" size={14} className="ui-mark fs-tile-check" />}
              </button>
            ))}
          </div>
          {shown === 'Random' ? (
            <div className="fs-sheet paper-grain" id={sheetId} data-testid="faction-sheet">
              <div className="fs-hero">
                <PortraitFrame faction={null} className="fs-portrait fs-portrait-random">
                  {RANDOM_PORTRAIT_URL ? <img src={RANDOM_PORTRAIT_URL} alt="" draggable={false} /> : <Icon name="ui-random" size={72} className="random-mark" />}
                </PortraitFrame>
                <div className="fs-hero-text">
                  <div className="fs-sheet-name">{t('ui.setup.random')}</div>
                  <div className="fs-sheet-motto">{t('ui.setup.randomMotto')}</div>
                  <StarDivider />
                  <p className="fs-lore">{t('ui.setup.randomLore')}</p>
                </div>
              </div>
              <section className="fs-random-candidates" aria-label={t('ui.setup.possibleFactions')}>
                <div className="fs-random-label">{t('ui.setup.couldBeAny')}</div>
                <div className="fs-random-seals">
                  {FACTIONS.filter((f) => !FACTION_SHEETS[f].beta && !isLocked(f)).map((f) => <span key={f} className="fs-random-seal">
                    <PortraitRoundel faction={f} size={52} />
                    <span className="fs-random-seal-text">
                      <b>{FACTION_INFO[f].name}</b>
                      <small>{FACTION_SHEETS[f].identity}</small>
                    </span>
                  </span>)}
                </div>
                <p>{t('ui.setup.seedChooses')}</p>
              </section>
            </div>
          ) : (
            <FactionSheetView faction={shown} sheetId={sheetId} noKeys={touch} paid={shownLocked} />
          )}
        </div>
      </dialog>
    </div>
  );
}


const FACT_ICONS = { lose: 'ui-trend-down', counter: 'unit-spearman' } as const;

/** Where in the game a goal is acted on (only goals with an action of their own). */
const goalWhere = (faction: Exclude<FactionChoice, 'Random'>, goal: FactionGoal, noKeys = false): string | null => {
  const key = noKeys ? '' : ' (G)';
  if (faction === 'Sparta') return t('ui.setup.goalWhereSparta', { key });
  if (faction === 'Rome') return t('ui.setup.goalWhereRome', { level: RULES.coloniaLevel });
  return goal.action ? t('ui.setup.goalWhereAction', { action: goal.action, key }) : null;
};

export function FactionSheetView({
  faction,
  sheetId,
  noKeys = false,
  paid = false,
}: {
  faction: Exclude<FactionChoice, 'Random'>;
  sheetId: string;
  /** A touch screen has no keys: the goal line drops "(G)". */
  noKeys?: boolean;
  /** A paid faction this seat can't start with: one line under the name says so. */
  paid?: boolean;
}) {
  useLanguage();
  const info = FACTION_INFO[faction];
  const sheet = FACTION_SHEETS[faction];
  const cards = sheetCards(faction);
  // A faction with no goal yet (an early design) says so in the goal block's place.
  const goal: FactionGoal | undefined = factionGoalVp(faction) > 0 ? FACTION_GOAL[faction] : undefined;
  const where = goal && goalWhere(faction, goal, noKeys);
  return (
    <div className="fs-sheet paper-grain" id={sheetId} data-testid="faction-sheet" data-faction={faction}>
      <div className="fs-hero">
        <PortraitFrame faction={faction} className="fs-portrait" />
        <div className="fs-hero-text">
          <div className="fs-sheet-name">{info.name}{sheet.early && <span className="fs-early-tag" data-testid="fs-early">{t('ui.setup.earlyDesign')}</span>}{sheet.beta && <span className="fs-early-tag" data-testid="fs-beta" title={t('ui.setup.betaExcluded')}>{t('ui.setup.beta')}</span>}</div>
          <div className="fs-sheet-motto">{sheet.identity}</div>
          {paid && <p className="fs-paid fs-paid-note" data-testid="fs-paid-note"><Icon name="mark-lock" size={12} className="ui-mark" /> {t('ui.setup.paidLine')}</p>}
          <p className="fs-lore">{sheet.lore}</p>
          <div className="fs-ratings">
            <Pips label={t('ui.setup.aggression')} value={sheet.ratings.aggression} />
            <Pips label={t('ui.setup.economy')} value={sheet.ratings.economy} />
            <Pips label={t('ui.setup.complexity')} value={sheet.ratings.complexity} />
          </div>
        </div>
      </div>
      <div className="fs-pairs">
        <div className="fs-col fs-col-good" data-testid="fs-strengths">
          <span className="fs-col-lbl good">{t('ui.setup.strengths')}</span>
          {sheet.pairs.filter((p) => !p.onCard).map((p, i) => p.strength && p.strengthIcon && <MedallionRow key={i} icon={p.strengthIcon} tone="good" sign={t('ui.setup.signStrength')} className="fs-trait">{p.strength}</MedallionRow>)}
        </div>
        <div className="fs-col fs-col-bad" data-testid="fs-prices">
          <span className="fs-col-lbl bad">{t('ui.setup.drawbacks')}</span>
          {sheet.pairs.filter((p) => !p.onCard).map((p, i) => p.price && p.priceIcon && <MedallionRow key={i} icon={p.priceIcon} tone="bad" sign={t('ui.setup.signPrice')} className="fs-trait">{p.price}</MedallionRow>)}
        </div>
      </div>
      <div className="fs-lower">
        <div className="fs-pieces-band">
          <span className="fs-col-lbl">{cards.length === 1 ? t('ui.setup.uniqueUnit') : t('ui.setup.uniquePieces')}</span>
          <div className="fs-cards" data-count={cards.length}>
            {cards.map((card) => <PieceCard
              key={card.name}
              faction={faction}
              piece={card.item}
              name={card.name}
              factionName={info.name}
              replaces={card.replaces}
              text={card.text}
            />)}
          </div>
        </div>
        <div className="fs-facts">
          {goal && (
            <div className="fs-fact fs-goal">
              <span className="lbl"><Icon name={goal.icon} size={13} />{t('ui.setup.goal')}</span>
              <div className="fs-goal-head"><b>{goal.name}</b><span><Amounts text={factionGoalTerms(faction)} /></span></div>
              <p><Amounts text={`${(goal.sheet ?? goal.detail)()}.`} /></p>
              {where && <p className="fs-goal-location">{where}</p>}
            </div>
          )}
          {!goal && sheet.early && (
            <div className="fs-fact fs-goal fs-goal-early" data-testid="fs-goal-early">
              <span className="lbl"><Icon name="ui-alert" size={13} />{t('ui.setup.goal')}</span>
              <p>{t('ui.setup.earlyNoGoal')}</p>
            </div>
          )}
          {(sheet.counteredBy || sheet.lose) && (
            <div className="fs-facts-col">
              {sheet.lose && (
                <div className="fs-fact">
                  <span className="lbl"><Icon name={FACT_ICONS.lose} size={13} />{t('ui.setup.howLose')}</span>
                  <p><Amounts text={sheet.lose} /></p>
                </div>
              )}
              {sheet.counteredBy && (
                <div className="fs-fact">
                  <span className="lbl"><Icon name={FACT_ICONS.counter} size={13} />{t('ui.setup.counteredBy')}</span>
                  <p><Amounts text={sheet.counteredBy} /></p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
