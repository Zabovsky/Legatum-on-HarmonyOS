import { RULES, unitClass, unitEraTier } from '../data';
import { t } from '../l10n';
import type { UnitClass, UnitKind } from '../types';

const className = (cls: UnitClass) => t(`ui.city.cards.class.${cls.toLowerCase()}`);

/** The unit's class word ("Ranged"), or null for Scouts and civilians. */
export const classWord = (kind: UnitKind): string | null => {
  const cls = unitClass(kind);
  return cls ? className(cls) : null;
};

/** The triangle in card words: what each class beats and is weak to. Bonus numbers live in How to Play. */
const LINE: Partial<Record<UnitClass, string>> = {
  Melee: 'ui.city.classSentence.melee',
  Ranged: 'ui.city.classSentence.ranged',
  Mounted: 'ui.city.classSentence.mounted',
};

/** The class and its matchup, one short line for a build card's tooltip: "Ranged. Beats the melee line; weak to mounted units." */
export function classSentence(kind: UnitKind): string | null {
  const cls = unitClass(kind);
  if (!cls || cls === 'Air') return null;
  // The triangle ends at the World War era (core `combat::TRIANGLE_END_ERA_TIER`).
  if (unitEraTier(kind) >= RULES.triangleEndsAtEraTier) return t('ui.city.classSentence.noBonus', { cls: className(cls) });
  return LINE[cls] ? t(LINE[cls], { cls: className(cls) }) : null;
}

/** The class as a small tracked label on a unit's production card, so a list of units reads by role (Melee line, Ranged, Mounted). */
export function ClassLabel({ kind }: { kind: UnitKind }) {
  const cls = unitClass(kind);
  if (!cls) return null;
  return <span className="class-label" data-class={cls.toLowerCase()} data-testid="class-label">{className(cls)}</span>;
}
