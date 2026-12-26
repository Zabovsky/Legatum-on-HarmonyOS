import { afterEach, expect, it, vi } from 'vitest';
import { inDesktopApp, inHarmonyApp, inPackagedApp } from './app';
import { speechRecognitionSupported } from '../liveFeedback';
import { filmUrl } from '../celebrate/filmManifest';

afterEach(() => vi.unstubAllGlobals());

it('is the website in a plain browser', () => {
  vi.stubGlobal('window', {});
  expect(inDesktopApp()).toBe(false);
  expect(inHarmonyApp()).toBe(false);
  expect(inPackagedApp()).toBe(false);
  expect(filmUrl('opening')).toMatch(/^https:\/\/cinematics\.playlegatum\.com\//);
});

it('knows the desktop app by its bridge, and plays the films packed inside it', () => {
  vi.stubGlobal('window', { legatumDesktop: { platform: 'win32' } });
  expect(inDesktopApp()).toBe(true);
  expect(inPackagedApp()).toBe(true);
  expect(filmUrl('opening')).toMatch(/^\/cinematics\/opening\/[a-f0-9]{64}\.mp4$/);
});

it('counts the iPhone app as packaged, but not as the desktop app', () => {
  vi.stubGlobal('window', { Capacitor: { isNativePlatform: () => true } });
  expect(inDesktopApp()).toBe(false);
  expect(inPackagedApp()).toBe(true);
});

it('knows the HarmonyOS app by its bridge: packaged, films local, no desktop bridge', () => {
  vi.stubGlobal('window', { legatumHarmony: {} });
  expect(inHarmonyApp()).toBe(true);
  expect(inDesktopApp()).toBe(false);
  expect(inPackagedApp()).toBe(true);
  expect(filmUrl('opening')).toMatch(/^\/cinematics\/opening\/[a-f0-9]{64}\.mp4$/);
});

it('offers no voice feedback in the desktop app, whose Chromium has no speech service', () => {
  const Ctor = function SpeechRecognition() {};
  vi.stubGlobal('window', { webkitSpeechRecognition: Ctor });
  expect(speechRecognitionSupported()).toBe(true);
  vi.stubGlobal('window', { webkitSpeechRecognition: Ctor, legatumDesktop: { platform: 'linux' } });
  expect(speechRecognitionSupported()).toBe(false);
});

it('offers no voice feedback in the HarmonyOS app, whose speech would be a network call', () => {
  const Ctor = function SpeechRecognition() {};
  vi.stubGlobal('window', { webkitSpeechRecognition: Ctor, legatumHarmony: {} });
  expect(speechRecognitionSupported()).toBe(false);
});

it('reads the device facts the HarmonyOS shell reports, and stays with them (Ч-Р2)', async () => {
  vi.resetModules();
  const { harmonyDevice } = await import('./app');
  vi.stubGlobal('window', {
    legatumHarmony: {
      device: () => JSON.stringify({
        productModel: 'QXS-W00', marketName: 'HUAWEI MatePad Edge', deviceType: 'tablet',
        sdkApiVersion: 26, screenWidth: 3120, screenHeight: 2080, densityDPI: 480
      })
    }
  });
  expect(harmonyDevice()?.deviceType).toBe('tablet');
  expect(harmonyDevice()?.productModel).toBe('QXS-W00');
});

it('has no device facts outside the HarmonyOS shell, and survives a broken blob', async () => {
  vi.resetModules();
  const { harmonyDevice } = await import('./app');
  vi.stubGlobal('window', {});
  expect(harmonyDevice()).toBe(null);
  vi.stubGlobal('window', { legatumHarmony: { device: () => 'not json' } });
  expect(harmonyDevice()).toBe(null);
  vi.stubGlobal('window', { legatumHarmony: {} });
  expect(harmonyDevice()).toBe(null);
});
