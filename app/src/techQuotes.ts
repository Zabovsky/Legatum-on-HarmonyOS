import type { TechId } from './types';
import { liveNames } from './l10n/display';
import { t } from './l10n';

/** Technology ids in research order; quotes follow the UI language on every read. */
const TECH_QUOTE_IDS = [
  'Irrigation', 'BronzeWorking', 'Masonry', 'Sailing', 'Currency', 'Writing', 'Mathematics', 'Engineering',
  'IronWorking', 'Horsemanship', 'CodeOfLaws', 'Philosophy', 'Feudalism', 'Machinery', 'Guilds', 'Chivalry',
  'Education', 'CropRotation', 'Gunpowder', 'Metallurgy', 'MilitaryEngineering', 'Banking', 'PrintingPress',
  'Rifling', 'MilitaryScience', 'Cannonry', 'Industrialization', 'SteamPower', 'Railways', 'ReplaceableParts',
  'Combustion', 'Steel', 'AssemblyLine', 'Flight', 'Electricity', 'MassMobilisation', 'Rocketry',
  'ArmouredWarfare', 'AirPower', 'MechanisedWarfare', 'CompositeArmour', 'GuidedMissiles', 'JetEngines',
  'GreenRevolution', 'Electronics', 'AutonomousSystems', 'Robotics', 'FusionPower', 'StealthTechnology',
  'RecursiveAi',
] as const satisfies readonly TechId[];

/**
 * One line for each technology, shown on its unlock card. The voice is historical and ceremonial, never a boast or attributed to anyone.
 */
export const TECH_QUOTE: Record<TechId, string> = liveNames(TECH_QUOTE_IDS, (tech) => t(`ui.tech.quote.${tech}`));
