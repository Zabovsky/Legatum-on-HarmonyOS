import { useEffect, useRef, useState } from 'react';
import { listedRoomName } from '../net/roomName';
import { inviteLink } from '../net/invite';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

export { inviteLink };

type Copy = 'idle' | 'copied' | 'failed';

/**
 * The host's invitation, a band under the game room's title: the game's name as the game list shows it, the private code
 * when there is one, and a button that copies a link that joins this game. The link never carries the code.
 */
export function InviteCard({ room, code }: { room: string; code: string | null }) {
  useLanguage();
  const [copy, setCopy] = useState<Copy>('idle');
  const link = inviteLink(room);
  const shown = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (copy !== 'copied') return;
    const t = setTimeout(() => setCopy('idle'), 4000);
    return () => clearTimeout(t);
  }, [copy]);
  useEffect(() => {
    if (copy === 'failed') shown.current?.select();
  }, [copy]);
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  };
  return (
    <section className="invite-card" aria-labelledby="invite-name">
      <div className="invite-id">
        <div id="invite-name" className="invite-name">{listedRoomName(room)}</div>
      </div>
      <div className="invite-how">
        <p>{t('ui.lobby.inviteFind')}</p>
        {code && <p className="invite-row">{t('ui.lobby.privateCode')} <b className="invite-code">{code}</b></p>}
      </div>
      <div className="invite-act">
        <button className="btn invite-copy" onClick={copyLink}>
          {copy === 'copied' ? t('ui.lobby.linkCopied') : t('ui.lobby.copyInvite')}
        </button>
        {copy === 'failed' ? (
          <label className="invite-fallback">
            <span>{t('ui.lobby.copyThisLink')}</span>
            <input ref={shown} className="lobby-input" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          </label>
        ) : (
          <p className="invite-status" role="status">
            {copy === 'copied' ? (code ? t('ui.lobby.sendWithCode') : t('ui.lobby.sendToFriends')) : ''}
          </p>
        )}
      </div>
    </section>
  );
}
