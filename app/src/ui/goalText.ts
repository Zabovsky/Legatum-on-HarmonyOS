import { factionGoalVp } from '../data';
import { getLanguage, t } from '../l10n';

/** The Yam Relay Station's build card in plain words: what it scores, what it opens, and the one-per-empire rule. */
export const hallCardText = () => t('ui.city.panel.hallCardText', { vp: factionGoalVp('Mongols') });

/** The core's reason for a Station that already stands (here or in another of your cities): the card reads as Built, not as a wait. */
export const hallStands = (reason: string) => reason.startsWith('The Yam Relay Station already stands in');

/** Every goal measure caps at the scoring target, the Ruhr Foundry count included ("5 of 5", never "7 of 5"; 8.9.23 review). */
export const cappedGoalLabel = (label: string): string => label.replace(/^([\d,]+) (?:of|из) ([\d,]+)\b/, (whole, held: string, target: string) =>
  Number(held.replace(/,/g, '')) > Number(target.replace(/,/g, ''))
    ? `${target} ${getLanguage() === 'ru' && / из /.test(whole) ? 'из' : 'of'} ${target}`
    : whole);
