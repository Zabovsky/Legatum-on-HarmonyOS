// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { openExternal, installExternalLinks } from './externalLinks';

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

it('hands an outside URL to the shell and reports that it went through', () => {
  const open = vi.fn();
  vi.stubGlobal('window', { legatumHarmony: { openExternal: open } });
  expect(openExternal('https://example.com/')).toBe(true);
  expect(open).toHaveBeenCalledWith('https://example.com/');
});

it('refuses when the shell cannot open links', () => {
  vi.stubGlobal('window', { legatumHarmony: {} });
  expect(openExternal('https://example.com/')).toBe(false);
  vi.stubGlobal('window', {});
  expect(openExternal('https://example.com/')).toBe(false);
});

it('counts a shell error as a refusal', () => {
  vi.stubGlobal('window', { legatumHarmony: { openExternal: () => { throw new Error('shell refused'); } } });
  expect(openExternal('https://example.com/')).toBe(false);
});

it('intercepts clicks on outside links in the HarmonyOS app and calls the bridge', () => {
  const open = vi.fn();
  vi.stubGlobal('window', { legatumHarmony: { openExternal: open } });
  document.body.innerHTML = '<a id="out" href="https://example.com/p" target="_blank">x</a><a id="in" href="/guide">y</a>';
  installExternalLinks();
  document.getElementById('out')!.click();
  document.getElementById('in')!.click();
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith('https://example.com/p');
  // Same-origin links stay inside the shell; the click listener leaves their default behavior alone.
});

it('does nothing where there is no document to listen on', () => {
  expect(() => installExternalLinks()).not.toThrow();
});
