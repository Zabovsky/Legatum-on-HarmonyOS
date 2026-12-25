import type { KeyboardEvent, MouseEvent } from 'react';
import type { Resource } from '../types';
import { Amounts } from './Amounts';
import { resourceGen, resourceName } from '../resources';
import { t } from '../l10n';

/** Open the matching top-bar breakdown from a resource refusal. */
export function openResourceChip(resource: Resource) {
  const chip = document.querySelector<HTMLElement>(`.topbar .supply-${resource.toLowerCase()}`);
  chip?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  chip?.focus();
  chip?.click();
}

/** A refusal's resource word leads to its supply breakdown. `inButton` keeps build cards valid HTML. */
export function ResourceReason({ text, resource, inButton = false }: { text: string; resource: Resource; inButton?: boolean }) {
  // Link a bare mention of the resource, never the unit of an amount ("1 Copper" keeps its icon).
  // `\b` does not see Cyrillic, so the display name is matched as a whole token between non-letters.
  const names = [...new Set([resource, resourceName(resource), resourceGen(resource)])];
  const hit = names.map((name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const at = [...text.matchAll(new RegExp(`(^|[^\\p{L}])(${escaped})(?=[^\\p{L}]|$)`, 'gu'))]
      .map((m) => (m.index ?? 0) + (m[1]?.length ?? 0))
      .find((i) => !/\d\s$/.test(text.slice(0, i)));
    return at === undefined ? null : { at, name };
  }).find(Boolean);
  if (!hit) return <Amounts text={text} />;
  const open = (event: MouseEvent) => { event.stopPropagation(); openResourceChip(resource); };
  const shown = hit.name;
  const word = inButton
    ? <span className="resource-reason-link" onClick={open}>{shown}</span>
    : <span role="button" tabIndex={0} className="resource-reason-link" onClick={open}
        onKeyDown={(event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); openResourceChip(resource); } }}
        aria-label={t('ui.map.resource.openSupply', { name: resourceName(resource) })}>{shown}</span>;
  return <><Amounts text={text.slice(0, hit.at)} />{word}<Amounts text={text.slice(hit.at + shown.length)} /></>;
}
