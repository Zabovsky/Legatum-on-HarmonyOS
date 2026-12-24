import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = readFileSync(resolve(process.cwd(), 'src/brand/fonts.css'), 'utf8');
const ts = readFileSync(resolve(process.cwd(), 'src/brand/fonts.ts'), 'utf8');

it('loads latin, latin-ext and cyrillic faces with unicode-range', () => {
  expect(css).toContain("cormorant-cyrillic-400-normal.woff2");
  expect(css).toContain("cormorant-latin-ext-400-normal.woff2");
  expect(css).toContain("libre-franklin-cyrillic-700-normal.woff2");
  expect(css).toContain('unicode-range:');
  expect(css).toContain('unicode-range: U+1-FF');
  expect(css).not.toContain('U+0000');
  expect(css).not.toContain('vietnamese');
});

it('asks Canvas to load faces with a Cyrillic and latin-ext sample', () => {
  expect(ts).toContain('document.fonts.load');
  expect(ts).toContain('Рим');
  expect(ts).toContain('Zürich');
});
