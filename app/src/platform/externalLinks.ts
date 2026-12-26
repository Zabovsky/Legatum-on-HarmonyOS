// Outside links (the privacy policy, Guide credits, the sources of moments and wonders) open a browser tab on the
// website. Inside the HarmonyOS shell there is no browser tab to open: navigation would either 404 on the local
// origin's interceptor or try to leave `https://legatum.local`. So the shell's bridge hands the URL to the system
// browser (window.legatumHarmony.openExternal); where the bridge cannot open it, the click is refused — the
// WebView itself never navigates to an outside address.
import { harmonyBridge, inHarmonyApp } from './app';

/** True when the bridge took the URL (or there is nothing to do). The WebView keeps its own origin either way. */
export function openExternal(url: string): boolean {
  const open = harmonyBridge()?.openExternal;
  if (typeof open !== 'function') return false;
  try {
    open(url);
    return true;
  } catch {
    return false;
  }
}

/** Routes clicks on outside http(s) links through the shell's bridge; call once, at start, in the HarmonyOS app. */
export function installExternalLinks(): void {
  if (!inHarmonyApp() || typeof document === 'undefined') return;
  document.addEventListener('click', (event) => {
    const anchor = (event.target instanceof Element ? event.target : null)?.closest('a[href]');
    if (!anchor) return;
    const href = anchor.getAttribute('href') ?? '';
    if (!/^https?:/i.test(href)) return; // relative and hash links stay inside the shell
    event.preventDefault();
    openExternal(href);
  }, true);
}
