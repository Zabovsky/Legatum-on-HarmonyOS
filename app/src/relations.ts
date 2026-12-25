import type { PlayerView, Relation, TeamId } from './types';
import { empireTitle } from './empires';
import { t } from './l10n';

export interface RelationsEmpire {
  team: TeamId;
  name: string;
  known: boolean;
}

export interface RelationsCell {
  a: TeamId;
  b: TeamId;
  state: Relation['state'] | 'Unknown' | 'Self';
  title: string;
  effectiveTurn?: number;
}

/** Public relations, masked until the viewer has met both empires. */
export function publicRelationsModel(view: PlayerView): { empires: RelationsEmpire[]; cells: RelationsCell[][] } {
  const known = new Set([view.team, ...(view.diplomacy?.met ?? [])]);
  const unknownNumbers = new Map(view.standings.filter((s) => !known.has(s.team)).map((s, i) => [s.team, i + 1]));
  const label = (team: TeamId) => known.has(team) ? (team === view.team ? t('ui.diplo.panel.yourEmpire') : empireTitle(view, team))
    : t('ui.diplo.panel.unknownEmpireN', { n: unknownNumbers.get(team) ?? '' }).trim();
  const empires = view.standings
    .filter((standing) => standing.team === view.team || view.players.some((p) => p.team === standing.team && p.alive))
    .map((standing) => {
      const met = known.has(standing.team);
      return { team: standing.team, name: label(standing.team), known: met };
    });
  const relations = view.diplomacy?.relations ?? [];
  const cell = (a: RelationsEmpire, b: RelationsEmpire): RelationsCell => {
    if (a.team === b.team) return { a: a.team, b: b.team, state: 'Self', title: `${a.name}` };
    if (!a.known || !b.known) return { a: a.team, b: b.team, state: 'Unknown', title: t('ui.diplo.panel.unknownRelation') };
    const relation = relations.find((r) => (r.a === a.team && r.b === b.team) || (r.a === b.team && r.b === a.team));
    if (!relation) return { a: a.team, b: b.team, state: 'Unknown', title: t('ui.diplo.panel.unknownRelation') };
    const title = t('ui.diplo.panel.relTitle', { a: a.name, b: b.name, state: relation.state === 'War' ? t('ui.diplo.panel.atWar') : relation.state === 'Alliance' ? t('ui.diplo.panel.allied') : t('ui.diplo.panel.atPeace'), turn: relation.effective_turn });
    return { a: a.team, b: b.team, state: relation.state, title, effectiveTurn: relation.effective_turn };
  };
  return { empires, cells: empires.map((a) => empires.map((b) => cell(a, b))) };
}
