# 2026-12-24: happy-dom tests cannot `fileURLToPath(import.meta.url)`

- Cause: under `// @vitest-environment happy-dom`, `import.meta.url` is not a `file:` URL, so `fileURLToPath` throws `The URL must be of scheme file` before any test runs. Node-environment tests in this repo use that pattern safely.
- Evidence: `app/src/l10n/index.test.ts` failed on first run after the runtime landed; resolving `tools/l10n/check-missing.mjs` from `process.cwd()` (`app/` during `npm test`) passed.
- Change: happy-dom tests that need a repo path should resolve from `process.cwd()`, not from `import.meta.url`.
