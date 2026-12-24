#!/usr/bin/env node
// One-shot: copy engine display names into l10n/en/names.json and a matching ru table.
// Russian values in this run are the reviewed names below, not a machine dump of English.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const rules = JSON.parse(readFileSync(join(root, 'app/src/rules.generated.json'), 'utf8'));

function englishPlural(name) {
  if (/(Infantry|Cavalry|Artillery|Armour)$/.test(name)) return name;
  if (/man$/.test(name)) return `${name.slice(0, -3)}men`;
  if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`;
  return name.endsWith('s') ? name : `${name}s`;
}

const TERRAIN = {
  Ocean: 'Ocean', Coast: 'Coast', Grassland: 'Grassland', Plains: 'Plains', Forest: 'Forest',
  Hills: 'Hills', Desert: 'Desert', Tundra: 'Tundra', Mountains: 'Mountains',
};

const RU_TERRAIN = {
  Ocean: 'Океан', Coast: 'Побережье', Grassland: 'Луга', Plains: 'Равнина', Forest: 'Лес',
  Hills: 'Холмы', Desert: 'Пустыня', Tundra: 'Тундра', Mountains: 'Горы',
};

const RU_BUILDING = {
  Agoge: 'Агогэ', AirDefence: 'ПВО', Bank: 'Банк', BletchleyPark: 'Блетчли-парк', Fab18: 'Fab 18',
  Factory: 'Завод', Forge: 'Кузница', Granary: 'Амбар', GrandCanal: 'Великий канал',
  GreatLibrary: 'Александрийская библиотека', HighlandParkFordPlant: 'Завод Форда в Хайленд-Парке',
  ImperialDiwan: 'Имперский диван', KennedySpaceCenter: 'Космический центр Кеннеди', Library: 'Библиотека',
  MaribDam: 'Марибская плотина', Market: 'Рынок', Mill: 'Мельница', ResearchLab: 'Исследовательская лаборатория',
  RiceStorehouse: 'Рисовое хранилище', Roadworks: 'Дороги', StockExchange: 'Биржа', SuezCanal: 'Суэцкий канал',
  Supermarket: 'Супермаркет', University: 'Университет', UpgradeWalls: 'Улучшить стены',
  VenetianArsenal: 'Венецианский арсенал', Walls: 'Стены', WallsOfConstantinople: 'Стены Константинополя',
  Workshop: 'Мастерская', YamRelayStation: 'Ямская станция',
};

const RU_BUILDING_PLURAL = {
  Forge: 'Кузницы',
};

const RU_UNIT = {
  Archer: 'Лучник', Arquebusier: 'Аркебузир', Artillery: 'Артиллерия', AutonomousArmour: 'Автономная бронетехника',
  Biplane: 'Биплан', Bomber: 'Бомбардировщик', Cataphract: 'Катафрактарий', Cavalry: 'Кавалерия',
  CombatDrone: 'Боевой дрон', CompositeArcher: 'Композитный лучник', Crossbowman: 'Арбалетчик',
  Cuirassier: 'Кирасир', EarlyTank: 'Ранний танк', FieldCannon: 'Полевая пушка', Fighter: 'Истребитель',
  Horseman: 'Всадник', Howitzer: 'Гаубица', HunterKiller: 'Истребитель танков', Infantry: 'Пехота',
  JetBomber: 'Реактивный бомбардировщик', JetFighter: 'Реактивный истребитель', Knight: 'Рыцарь',
  MainBattleTank: 'Основной боевой танк', MechanisedInfantry: 'Механизированная пехота', Musketman: 'Мушкетёр',
  Phalangite: 'Фалангит', Pikeman: 'Пикинёр', Rifleman: 'Стрелок', RocketArtillery: 'Реактивная артиллерия',
  Scout: 'Разведчик', Settler: 'Поселенец', Spearman: 'Копейщик', StealthBomber: 'Малозаметный бомбардировщик',
  StealthFighter: 'Малозаметный истребитель', Tank: 'Танк', TrenchInfantry: 'Окопная пехота',
};

const RU_UNIT_PLURAL = {
  Archer: 'Лучники', Arquebusier: 'Аркебузиры', Artillery: 'Артиллерия', AutonomousArmour: 'Автономная бронетехника',
  Biplane: 'Бипланы', Bomber: 'Бомбардировщики', Cataphract: 'Катафрактарии', Cavalry: 'Кавалерия',
  CombatDrone: 'Боевые дроны', CompositeArcher: 'Композитные лучники', Crossbowman: 'Арбалетчики',
  Cuirassier: 'Кирасиры', EarlyTank: 'Ранние танки', FieldCannon: 'Полевые пушки', Fighter: 'Истребители',
  Horseman: 'Всадники', Howitzer: 'Гаубицы', HunterKiller: 'Истребители танков', Infantry: 'Пехота',
  JetBomber: 'Реактивные бомбардировщики', JetFighter: 'Реактивные истребители', Knight: 'Рыцари',
  MainBattleTank: 'Основные боевые танки', MechanisedInfantry: 'Механизированная пехота', Musketman: 'Мушкетёры',
  Phalangite: 'Фалангиты', Pikeman: 'Пикинёры', Rifleman: 'Стрелки', RocketArtillery: 'Реактивная артиллерия',
  Scout: 'Разведчики', Settler: 'Поселенцы', Spearman: 'Копейщики', StealthBomber: 'Малозаметные бомбардировщики',
  StealthFighter: 'Малозаметные истребители', Tank: 'Танки', TrenchInfantry: 'Окопная пехота',
};

const RU_TECH = {
  AirPower: 'Воздушная мощь', ArmouredWarfare: 'Бронетанковая война', AssemblyLine: 'Конвейер',
  AutonomousSystems: 'Автономные системы', Banking: 'Банковское дело', BronzeWorking: 'Обработка бронзы',
  Cannonry: 'Баллистика', Chivalry: 'Рыцарство', CodeOfLaws: 'Свод законов', Combustion: 'Двигатель внутреннего сгорания',
  CompositeArmour: 'Композитная броня', CropRotation: 'Севооборот', Currency: 'Деньги', Education: 'Образование',
  Electricity: 'Электричество', Electronics: 'Электроника', Engineering: 'Инженерное дело', Feudalism: 'Феодализм',
  Flight: 'Авиация', FusionPower: 'Ядерный синтез', GreenRevolution: 'Зелёная революция', GuidedMissiles: 'Управляемые ракеты',
  Guilds: 'Гильдии', Gunpowder: 'Порох', Horsemanship: 'Верховая езда', Industrialization: 'Индустриализация',
  IronWorking: 'Обработка железа', Irrigation: 'Орошение', JetEngines: 'Реактивные двигатели', Machinery: 'Машиностроение',
  Masonry: 'Каменная кладка', MassMobilisation: 'Массовая мобилизация', Mathematics: 'Математика',
  MechanisedWarfare: 'Механизированная война', Metallurgy: 'Металлургия', MilitaryEngineering: 'Военная инженерия',
  MilitaryScience: 'Военная наука', Philosophy: 'Философия', PrintingPress: 'Книгопечатание', Railways: 'Железные дороги',
  RecursiveAi: 'Рекурсивный ИИ', ReplaceableParts: 'Взаимозаменяемые части', Rifling: 'Нарезные стволы',
  Robotics: 'Робототехника', Rocketry: 'Тяжёлое вооружение', Sailing: 'Мореходство', StealthTechnology: 'Технология скрытности',
  SteamPower: 'Паровой двигатель', Steel: 'Сталеварение', Writing: 'Письменность',
};

const RU_ERA = ['Древний мир', 'Античность', 'Средневековье', 'Возрождение', 'Индустриальная эпоха', 'Машинный век', 'Мировая война', 'Современность', 'Будущее'];
const RU_ERA_WORDS = ['Древний мир', 'Античность', 'Средневековье', 'Возрождение', 'Индустриальная эпоха', 'Машинный век', 'Мировая война', 'Современность', 'Будущее'];
const RU_ERA_AGE = ['Древний век', 'Век Античности', 'Средневековый век', 'Век Возрождения', 'Индустриальный век', 'Машинный век', 'Век мировой войны', 'Современный век', 'Век будущего'];

const RU_IMPROVEMENT = {
  Aquaculture: 'Аквакультура', Farm: 'Ферма', FishingBoats: 'Рыбацкие лодки', LumberMill: 'Лесопилка',
  Mine: 'Рудник', OilWell: 'Нефтяная скважина', Pasture: 'Пастбище', Quarry: 'Каменоломня',
  QuartzMine: 'Кварцевый рудник', SaltpetreWorks: 'Селитроварня',
};
const RU_IMPROVEMENT_UP = {
  Aquaculture: 'Аквакультура', Farm: 'Орошаемая ферма', FishingBoats: 'Аквакультура', LumberMill: 'Лесопилка',
  Mine: 'Глубокий рудник', OilWell: 'Нефтяная скважина', Pasture: 'Ранчо', Quarry: 'Глубокая каменоломня',
  QuartzMine: 'Кварцевый рудник', SaltpetreWorks: 'Селитроварня',
};

const RU_FACTION_ITEM = {
  Athens: { CompositeArcher: 'Пельтаст', Library: 'Ликей' },
  Aztecs: { Spearman: 'Воин-орёл' },
  Byzantium: { Pikeman: 'Тагматик' },
  Celts: { Phalangite: 'Гезат' },
  Egypt: { Archer: 'Колесничный лучник', Granary: 'Царская житница' },
  Germany: { Forge: 'Рурская литейная', Tank: 'Панцер' },
  Inca: { Archer: "Варак'ак", Roadworks: 'Тамбо' },
  India: { Knight: 'Боевой слон', Market: 'Налоговая палата' },
  Mongols: { Cataphract: 'Кешик' },
  Rome: { Phalangite: 'Легионер', Walls: 'Каструм' },
  Russia: { Cavalry: 'Казак', Mill: 'Земство' },
  Sparta: { Spearman: 'Спартанский гоплит' },
  Switzerland: { Pikeman: 'Райслёйфер', Walls: 'Альпийский редут' },
};

const RU_FACTION_ITEM_PLURAL = {
  Athens: { CompositeArcher: 'Пельтасты', Library: 'Ликеи' },
  Aztecs: { Spearman: 'Воины-орлы' },
  Byzantium: { Pikeman: 'Тагматики' },
  Celts: { Phalangite: 'Гезаты' },
  Egypt: { Archer: 'Колесничные лучники', Granary: 'Царские житницы' },
  Germany: { Forge: 'Рурские литейные', Tank: 'Панцеры' },
  Inca: { Archer: "Варак'ак", Roadworks: 'Тамбо' },
  India: { Knight: 'Боевые слоны', Market: 'Налоговые палаты' },
  Mongols: { Cataphract: 'Кешики' },
  Rome: { Phalangite: 'Легионеры', Walls: 'Каструмы' },
  Russia: { Cavalry: 'Казаки', Mill: 'Земства' },
  Sparta: { Spearman: 'Спартанские гоплиты' },
  Switzerland: { Pikeman: 'Райслёйферы', Walls: 'Альпийские редуты' },
};

function eraBlock(names, words, ages) {
  const era = {}, eraWords = {}, eraAge = {};
  names.forEach((name, i) => { era[String(i)] = name; });
  words.forEach((name, i) => { eraWords[String(i)] = name; });
  ages.forEach((name, i) => { eraAge[String(i)] = name; });
  return { era, eraWords, eraAge };
}

function englishTables() {
  const building = { ...rules.buildingNames };
  const unit = { ...rules.unitNames };
  const unitPlural = Object.fromEntries(Object.entries(unit).map(([id, name]) => [id, englishPlural(name)]));
  const tech = Object.fromEntries(Object.entries(rules.techs).map(([id, row]) => [id, row.name]));
  const improvement = {};
  const improvementUpgraded = {};
  for (const [id, row] of Object.entries(rules.improvements.kinds)) {
    improvement[id] = row.name;
    improvementUpgraded[id] = row.upgradedName;
  }
  const factionItem = {};
  const factionItemPlural = {};
  for (const [faction, items] of Object.entries(rules.factionNames)) {
    factionItem[faction] = { ...items };
    factionItemPlural[faction] = {};
    for (const [kind, name] of Object.entries(items)) {
      factionItemPlural[faction][kind] = englishPlural(name);
    }
  }
  const enEras = rules.eraNames;
  const enWords = enEras.map((name) => (/\bAge$/.test(name) ? name : `${name} era`));
  const enAges = enEras.map((name) => (/\bAge$/.test(name) ? name : `${name} Age`));
  return {
    terrain: TERRAIN,
    building,
    buildingPlural: { Forge: 'Forges' },
    unit,
    unitPlural,
    tech,
    ...eraBlock(enEras, enWords, enAges),
    improvement,
    improvementUpgraded,
    factionItem,
    factionItemPlural,
  };
}

function russianTables() {
  const en = englishTables();
  const missing = [];
  const need = (map, keys, label) => {
    for (const key of keys) if (!map[key]) missing.push(`${label}.${key}`);
  };
  need(RU_BUILDING, Object.keys(en.building), 'building');
  need(RU_UNIT, Object.keys(en.unit), 'unit');
  need(RU_UNIT_PLURAL, Object.keys(en.unit), 'unitPlural');
  need(RU_TECH, Object.keys(en.tech), 'tech');
  need(RU_IMPROVEMENT, Object.keys(en.improvement), 'improvement');
  need(RU_IMPROVEMENT_UP, Object.keys(en.improvementUpgraded), 'improvementUpgraded');
  for (const [faction, items] of Object.entries(en.factionItem)) {
    for (const kind of Object.keys(items)) {
      if (!RU_FACTION_ITEM[faction]?.[kind]) missing.push(`factionItem.${faction}.${kind}`);
      if (!RU_FACTION_ITEM_PLURAL[faction]?.[kind]) missing.push(`factionItemPlural.${faction}.${kind}`);
    }
  }
  if (missing.length) throw new Error(`missing ru names: ${missing.join(', ')}`);
  return {
    terrain: RU_TERRAIN,
    building: RU_BUILDING,
    buildingPlural: RU_BUILDING_PLURAL,
    unit: RU_UNIT,
    unitPlural: RU_UNIT_PLURAL,
    tech: RU_TECH,
    ...eraBlock(RU_ERA, RU_ERA_WORDS, RU_ERA_AGE),
    improvement: RU_IMPROVEMENT,
    improvementUpgraded: RU_IMPROVEMENT_UP,
    factionItem: RU_FACTION_ITEM,
    factionItemPlural: RU_FACTION_ITEM_PLURAL,
  };
}

function writeLang(lang, tables) {
  const path = join(root, `l10n/${lang}/names.json`);
  const current = JSON.parse(readFileSync(path, 'utf8'));
  const next = { ...current, ...tables };
  writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);
}

writeLang('en', englishTables());
writeLang('ru', russianTables());
console.log('seed-display-names: wrote en and ru names.json');
