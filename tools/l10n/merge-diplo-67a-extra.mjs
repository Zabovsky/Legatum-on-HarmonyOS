import fs from 'node:fs';

const extraEn = {
  deal: {
    freeHave: 'You have {gold} Gold free · +{gpt} a turn',
    theyGiveName: '{name} {verb}',
    gptUnit: 'Gold a turn, {turns} turns',
    spareParen: '({n} spare)',
    propose: 'Propose deal',
    cancel: 'Cancel',
    sentWindow: 'Sent when you end the turn; {name} {verb} up to 3 turns to answer. If they accept, it can start on turn {turn}.',
    hasVerb: 'has',
    haveVerb: 'have',
  },
  gift: {
    keepBefore: 'You keep ',
    willHave: ' {who} will have ',
    queuedBefore: 'you give ',
    queuedAfter: ' to {who} when you end the turn.',
    give: 'Give Gold',
    betweenBefore: 'Give between 1 and ',
    betweenAfter: '.',
  },
  chip: {
    and: ' and ',
    costSr: 'Cost: ',
    gainSr: 'Gain: ',
  },
  panel: {
    unmetWordOne: 'empire',
    unmetWordMany: 'empires',
    unmetWordFew: 'empires',
  },
  trade: {
    empireWordOne: 'empire',
    empireWordMany: 'empires',
    empireWordFew: 'empires',
    atWarHead: 'At War',
  },
};

const extraRu = {
  deal: {
    freeHave: 'У вас свободно {gold} Золото · +{gpt} за ход',
    theyGiveName: '{name} {verb}',
    gptUnit: 'Золото за ход, {turns} ходов',
    spareParen: '({n} свободно)',
    propose: 'Предложить сделку',
    cancel: 'Отмена',
    sentWindow: 'Уйдёт, когда вы закончите ход; {name} {verb} до 3 ходов на ответ. Если согласятся, может начаться на ходу {turn}.',
    hasVerb: 'имеет',
    haveVerb: 'имеют',
  },
  gift: {
    keepBefore: 'У вас остаётся ',
    willHave: ' У {who} будет ',
    queuedBefore: 'вы даёте ',
    queuedAfter: ' {who}, когда закончите ход.',
    give: 'Дать золото',
    betweenBefore: 'Дайте от 1 до ',
    betweenAfter: '.',
  },
  chip: {
    and: ' и ',
    costSr: 'Цена: ',
    gainSr: 'Выгода: ',
  },
  panel: {
    unmetWordOne: 'держава',
    unmetWordMany: 'держав',
    unmetWordFew: 'державы',
  },
  trade: {
    empireWordOne: 'держава',
    empireWordMany: 'держав',
    empireWordFew: 'державы',
    atWarHead: 'Война',
  },
};

function merge(lang, extra) {
  const path = `l10n/${lang}/ui.json`;
  const data = JSON.parse(fs.readFileSync(path, 'utf8'));
  for (const [group, keys] of Object.entries(extra)) {
    data.diplo[group] = { ...data.diplo[group], ...keys };
  }
  fs.writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

merge('en', extraEn);
merge('ru', extraRu);
console.log('merged extra diplo keys');
