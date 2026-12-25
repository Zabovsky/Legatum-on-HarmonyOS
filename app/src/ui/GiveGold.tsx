// Co-op Gold gifts (core `Order::GiveGold`, rules 50): a "Give Gold" control on each living teammate's
// row in the diplomacy panel, with the forecast of both treasuries (pillar 5). The core moves the Gold
// after this turn's purchases, capped at what the giver has left then, so the teammate spends it next turn.
import { useState } from 'react';
import { useGame } from '../store';
import { empireOfPlayer } from '../empires';
import { peopleInSentence } from '../diploL10n';
import { playerColor } from '../theme';
import type { Order, PlayerId, PlayerView } from '../types';
import { Amount, Amounts } from './Amounts';
import { PortraitRoundel } from './premium';
import { GoldStepper } from './GoldStepper';
import { isNoGoldPlayer } from '../data';
import { GIFT_ARRIVES, freeGold, giftArrivesText, giftForecast, giftShort, queuedGift } from '../deals';
import { QueuedDiplomacyLine, useJustQueued } from './QueuedDiplomacyLine';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

/** The short rule, shown under the control. English constant kept for the Guide and tests. */
export const GIVE_GOLD_RULE = `Give Gold to a teammate. ${GIFT_ARRIVES}`;
/** Deals: the same rule for another empire, in the Guide's words. */
export const GIFT_RIVAL_RULE = GIFT_ARRIVES;

/** Moved to `deals.ts` (shared with the phone's empire page). */
export { giftForecast };

export function TeamGifts({ view }: { view: PlayerView }) {
  useLanguage();
  const orders = useGame((s) => s.orders[s.seat] ?? []);
  if (isNoGoldPlayer(view) || view.finished) return null;
  const mates = view.players.filter((p) => p.team === view.team && p.id !== view.me && p.alive && !isNoGoldPlayer(view, p.id));
  if (!mates.length) return null;
  return <section className="team-gifts" aria-label={t('ui.diplo.gift.yourTeam')} data-testid="team-gifts">
    <h4 className="diplomacy-section">{t('ui.diplo.gift.yourTeam')}</h4>
    <ul className="empire-list">
      {mates.map((p) => <GiftRow key={p.id} view={view} to={p.id} orders={orders} />)}
    </ul>
    <p className="muted">{t('ui.diplo.gift.rule', { arrives: giftArrivesText() })}</p>
  </section>;
}

function GiftRow({ view, to, orders }: { view: PlayerView; to: PlayerId; orders: Order[] }) {
  const mate = view.players.find((p) => p.id === to);
  if (!mate) return null;
  return <li className="gift-row" data-testid="gift-row" style={{ ['--empire' as string]: playerColor(to) }}>
    <div className="gift-who">
      <PortraitRoundel faction={mate.faction} size={24} />
      <strong className="empire-pick-name">{empireOfPlayer(view, to)}</strong>
    </div>
    <GiftControl view={view} to={to} orders={orders} />
  </li>;
}

/**
 * The amount field, Give Gold button and forecast for one recipient: a teammate's row, or (deals,
 * rules 61) a met empire not at War in its empire detail. Queued, it shows a ready line.
 */
export function GiftControl({ view, to, orders, defaultAmount = 50 }: { view: PlayerView; to: PlayerId; orders: Order[]; defaultAmount?: number }) {
  useLanguage();
  // Named as the empire rows and the report name it: "Aztecs" on the row, "the Aztecs" in a sentence.
  const empire = empireOfPlayer(view, to), inSentence = peopleInSentence(empire);
  const Cap = inSentence.charAt(0).toUpperCase() + inSentence.slice(1);
  const queued = orders.some((o) => o.type === 'GiveGold' && o.to === to);
  const justQueued = useJustQueued(queued);
  const gift = queuedGift(view, to, orders);
  const free = freeGold(view, orders);
  // Text, so clearing the field leaves it empty instead of snapping to 0.
  const [text, setText] = useState(() => String(Math.min(defaultAmount, Math.max(0, free))));
  const amount = text.trim() === '' ? NaN : Number(text);
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= free;
  const f = giftForecast(view, to, valid ? amount : 0, orders);
  const give = () => { if (valid) useGame.getState().editOrders((os) => [...os, { type: 'GiveGold', to, amount }]); };
  const cancel = () => useGame.getState().editOrders((os) => os.filter((o) => !(o.type === 'GiveGold' && o.to === to)));
  return queued
    ? <QueuedDiplomacyLine name={t('ui.diplo.gift.gift')} onCancel={cancel} testId="gift-queued" focus={justQueued}>{t('ui.diplo.gift.queuedBefore')}<Amount n={gift.arrives} unit="Gold" />{t('ui.diplo.gift.queuedAfter', { who: inSentence })}{gift.arrives < gift.promised && <> <Amounts text={giftShort(gift)} /></>}</QueuedDiplomacyLine>
    : <div className="gift-control">
        <GoldStepper value={text} onChange={setText} max={Math.max(1, free)} label={t('ui.diplo.gift.goldTo', { who: inSentence })} />
        <button className="btn" disabled={!valid} onClick={give} data-testid="give-gold">{t('ui.diplo.gift.give')}</button>
        {valid
          ? <p className="gift-forecast" data-testid="gift-forecast">{t('ui.diplo.gift.keepBefore')}<Amount n={f.keep} unit="Gold" />.{f.theirs !== null && <>{t('ui.diplo.gift.willHave', { who: Cap })}<Amount n={f.theirs} unit="Gold" />.</>}</p>
          : <p className="order-error gift-forecast" role="alert" data-testid="gift-forecast">
              {free < 1 ? t('ui.diplo.gift.none') : <>{t('ui.diplo.gift.betweenBefore')}<Amount n={free} unit="Gold" />{t('ui.diplo.gift.betweenAfter')}</>}
            </p>}
      </div>;
}
