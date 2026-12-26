// Whether the game runs as an installed app rather than the website: the iPhone app (Capacitor, mobile/), the
// desktop app (Electron, desktop/) or the HarmonyOS app (ArkWeb shell, harmony/). Both ship the same web build with
// every file the game plays packed inside, films included (tools/release/app-dist.sh), so an installed app plays
// with no connection.
import { inNativeApp } from './phone';

interface DesktopBridge { platform?: string }

/** The desktop app's bridge (desktop/preload.cjs); absent in every browser and in the iPhone app. */
function desktopBridge(): DesktopBridge | null {
  try {
    return typeof window !== 'undefined' ? ((window as Window & { legatumDesktop?: DesktopBridge }).legatumDesktop ?? null) : null;
  } catch {
    return null;
  }
}

/** Running in the desktop app (Windows, macOS, Linux). */
export function inDesktopApp(): boolean {
  return desktopBridge() !== null;
}

/** The HarmonyOS shell's bridge (harmony/entry/src/main/ets, a javaScriptProxy register); absent in every browser. */
export interface HarmonyBridge {
  /** The shell hands an outside http(s) URL to the system browser; the WebView itself never navigates there. */
  openExternal?(url: string): void;
  /** The shell closes the app (UIAbilityContext.terminateSelf); the autosave is already in IndexedDB when this runs. */
  exit?(): void;
  /** A one-shot JSON blob of device facts (deviceInfo + the primary display), collected by the shell at start. */
  device?(): string;
}

/** The device facts the HarmonyOS shell reports through `legatumHarmony.device()`, or null outside the HarmonyOS app. */
export interface HarmonyDeviceInfo {
  productModel: string;
  marketName: string;
  deviceType: string;
  sdkApiVersion: number;
  screenWidth: number;
  screenHeight: number;
  densityDPI: number;
}

let harmonyDeviceCache: HarmonyDeviceInfo | null | undefined;

/** The device the HarmonyOS app runs on (QXS-W00 and friends); null in every browser and the other shells. */
export function harmonyDevice(): HarmonyDeviceInfo | null {
  if (harmonyDeviceCache === undefined) {
    harmonyDeviceCache = null;
    try {
      const raw = harmonyBridge()?.device?.();
      if (raw) {
        const parsed = JSON.parse(raw) as HarmonyDeviceInfo;
        if (typeof parsed.productModel === 'string' && typeof parsed.deviceType === 'string') {
          harmonyDeviceCache = parsed;
        }
      }
    } catch {
      // Not the HarmonyOS shell, or a shape we don't know: stay null, no adaptation.
    }
  }
  return harmonyDeviceCache;
}

/** The HarmonyOS app's bridge; absent in every browser and in the other packaged shells. */
export function harmonyBridge(): HarmonyBridge | null {
  try {
    return typeof window !== 'undefined' ? ((window as Window & { legatumHarmony?: HarmonyBridge }).legatumHarmony ?? null) : null;
  } catch {
    return null;
  }
}

/** Running in the HarmonyOS app (HAP with the ArkWeb shell). */
export function inHarmonyApp(): boolean {
  return harmonyBridge() !== null;
}

/** A build that ships its files, films included, to a shell of its own (the Windows portable release, build-release.bat). */
function offlineBuild(): boolean {
  return import.meta.env.VITE_LEGATUM_PACKAGED === '1';
}

/** Running as an installed app (iPhone, desktop or HarmonyOS): the game's files, films included, are on the device. */
export function inPackagedApp(): boolean {
  return inNativeApp() || inDesktopApp() || inHarmonyApp() || offlineBuild();
}
