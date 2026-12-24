// The map tools on the right edge above the Next plaque (02-spec.md, section 5, "Map tools"): the world map medallion,
// and Ping beside it only when a human teammate shares the game. The Lens medallion stands above them (the map's own
// LensSwitcher, styled in shared.css). The world map opens as a sheet the width of the screen; a tap on it moves the
// map there and puts the sheet away. Its drawing is the minimap's own (map/Minimap.tsx::MinimapCanvas).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { feel } from '../../feel';
import { centerOnWorld } from '../../map/camera';
import { MinimapCanvas, MinimapLegend } from '../../map/Minimap';
import { useGame } from '../../store';
import { alarmSummary } from '../../siege';
import type { PlayerView } from '../../types';
import { Icon } from '../../ui/index';
import { useCityAlarms } from '../../ui/useCityAlarms';
import { LineIcon } from '../kit/lineIcons';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';

function WorldMap({ view, onClose }: { view: PlayerView; onClose: () => void }) {
  // Edge to edge, and no taller than leaves the top row and a strip of the map above the sheet.
  const [size, setSize] = useState({ w: 390, h: 300 });
  const later = useRef(0);
  useEffect(() => () => clearTimeout(later.current), []);
  useLayoutEffect(() => {
    const fit = () => setSize({ w: innerWidth, h: Math.max(160, innerHeight - 260) });
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', close, true);
    return () => window.removeEventListener('keydown', close, true);
  }, [onClose]);
  return <>
    <div className="m-dim" aria-hidden="true" onClick={onClose} />
    <section className="m-fl m-sheet m-world" role="dialog" aria-label={t('ui.game.maptools.worldMap')} data-testid="world-map" data-game-overlay="">
      <header className="m-sh">
        <h2>{t('ui.game.maptools.worldMap')}</h2>
        <span className="m-mut">{t('ui.game.maptools.tapToGo')}</span>
        <span className="m-grow" />
        <button type="button" className="m-x" aria-label={t('ui.common.close')} data-testid="world-map-close" onClick={() => { feel.select(); onClose(); }}><Icon name="ui-cross" size={16} /></button>
      </header>
      {/* The sheet goes on the tap's click, not its pointerup: gone any earlier, the click lands on whatever was under
          it (the world map medallion, which would open it again). A drag sends no click, so it goes a moment after. */}
      <div className="m-world-map" onClick={() => { if (later.current) { clearTimeout(later.current); later.current = 0; onClose(); } }}>
        <MinimapCanvas view={view} maxW={size.w} maxH={size.h} label={t('ui.game.maptools.mapAria')}
          onPick={(x, y, done, smooth) => {
            centerOnWorld(x, y, smooth);
            if (!done) return;
            feel.select();
            clearTimeout(later.current);
            later.current = window.setTimeout(() => { later.current = 0; onClose(); }, 400);
          }} />
      </div>
      <MinimapLegend label={t('ui.game.maptools.legend')} />
    </section>
  </>;
}

/** A teammate's ping comes as a notice with a Go button (shell/Notices.tsx). */
function Ping() {
  const available = useGame((s) => s.canPing());
  const mode = useGame((s) => s.pingMode);
  if (!available) return null;
  return (
    <button type="button" className={`m-fl m-med m-ping${mode ? ' on' : ''}`} aria-pressed={mode} data-testid="ping-button"
      aria-label={mode ? t('ui.game.maptools.pingCancel') : t('ui.game.maptools.pingAria')} onClick={() => { feel.select(); useGame.getState().setPingMode(!mode); }}>
      <LineIcon name="ping" size={20} />
    </button>
  );
}

export function MapTools({ view }: { view: PlayerView }) {
  useLanguage();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const alarms = useCityAlarms();
  return <>
    <div className="m-tools" data-testid="map-tools">
      <button type="button" className="m-fl m-med m-map" aria-label={alarms.length ? t('ui.game.maptools.worldMapAlarm', { summary: alarmSummary(alarms) }) : t('ui.game.maptools.worldMap')} aria-haspopup="dialog" aria-expanded={open} data-overlay-slot="map-overview" data-testid="world-map-button"
        onClick={() => { feel.select(); setOpen(true); }}>
        <LineIcon name="map" size={20} />
        {alarms.length > 0 && <i className={`m-map-dot${alarms.some((a) => a.kind === 'attack') ? '' : ' approach'}`} aria-hidden="true" data-testid="world-map-alarm" />}
      </button>
      <Ping />
    </div>
    {open && <WorldMap view={view} onClose={close} />}
  </>;
}
