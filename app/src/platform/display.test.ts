import { beforeEach, describe, expect, it, vi } from 'vitest';
import { restoreFullscreen, setFullscreen, useDisplay } from './display';

// The Fullscreen API and the Keyboard Lock API, enough for setFullscreen and restoreFullscreen.
let fullscreenElement: Element | null = null;
const documentElement = {
  requestFullscreen: vi.fn(async () => { fullscreenElement = documentElement as unknown as Element; }),
};
const documentStub = {
  fullscreenEnabled: true,
  get fullscreenElement() { return fullscreenElement; },
  documentElement,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  exitFullscreen: vi.fn(async () => { fullscreenElement = null; }),
};
const keyboardStub = { lock: vi.fn(async () => {}), unlock: vi.fn() };

vi.stubGlobal('document', documentStub);
vi.stubGlobal('navigator', { keyboard: keyboardStub });
vi.stubGlobal('localStorage', (() => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
})());

describe('remembered full screen', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_LEGATUM_PACKAGED', '1');
    fullscreenElement = null;
    documentElement.requestFullscreen.mockClear();
    keyboardStub.lock.mockClear();
    localStorage.removeItem('legatum.display.fullscreen.v1');
    useDisplay.setState({ fullscreen: false });
  });

  it('offers no browser full screen in the HarmonyOS app, whose shell owns the display (Ч-Р2)', async () => {
    vi.resetModules();
    const { fullscreenSupported } = await import('./display');
    vi.stubGlobal('window', { legatumHarmony: {} });
    expect(fullscreenSupported()).toBe(false);
    vi.stubGlobal('window', {});
    vi.resetModules();
  });

  it('setFullscreen keeps the choice for the next launch', async () => {
    await setFullscreen(true);
    expect(localStorage.getItem('legatum.display.fullscreen.v1')).toBe('on');
    expect(documentElement.requestFullscreen).toHaveBeenCalled();
    expect(keyboardStub.lock).toHaveBeenCalledWith(['Escape']);
    await setFullscreen(false);
    expect(localStorage.getItem('legatum.display.fullscreen.v1')).toBe('off');
  });

  it('restoreFullscreen enters full screen at once when the last session left it on', async () => {
    localStorage.setItem('legatum.display.fullscreen.v1', 'on');
    restoreFullscreen();
    await Promise.resolve();
    await Promise.resolve();
    expect(documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(keyboardStub.lock).toHaveBeenCalledWith(['Escape']);
  });

  it('restoreFullscreen waits for the first gesture when the browser refuses without one', async () => {
    localStorage.setItem('legatum.display.fullscreen.v1', 'on');
    documentElement.requestFullscreen.mockRejectedValueOnce(new Error('needs a gesture'));
    let gesture: (() => void) | null = null;
    documentStub.addEventListener.mockImplementation((type: string, fn: () => void) => { if (type === 'pointerdown') gesture = fn; });
    restoreFullscreen();
    await Promise.resolve();
    await Promise.resolve();
    expect(documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
    // The first tap enters full screen; the stored promise settles the listeners away.
    (gesture as (() => void) | null)?.();
    await Promise.resolve();
    expect(documentElement.requestFullscreen).toHaveBeenCalledTimes(2);
    expect(documentStub.removeEventListener).toHaveBeenCalledWith('pointerdown', expect.any(Function));
    documentStub.addEventListener.mockReset();
  });

  it('restoreFullscreen does nothing when the last session left it off', () => {
    localStorage.setItem('legatum.display.fullscreen.v1', 'off');
    restoreFullscreen();
    expect(documentElement.requestFullscreen).not.toHaveBeenCalled();
  });

  it('restoreFullscreen does nothing outside the packaged apps (the website)', () => {
    vi.stubEnv('VITE_LEGATUM_PACKAGED', '');
    localStorage.setItem('legatum.display.fullscreen.v1', 'on');
    restoreFullscreen();
    expect(documentElement.requestFullscreen).not.toHaveBeenCalled();
  });
});
