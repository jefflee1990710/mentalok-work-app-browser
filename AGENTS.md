# Mentalok Browser

Desktop browser controls and a separate offline HTML file preview. Vite dev shows UI only; native navigation and downloads require Desktop. Built with React, strict TypeScript, Vite and the Mentalok App SDK.

## Commands (Node 22.13+, npm 10 and Bun 1.3)

- Install `npm ci` from this root; retain the lockfile's SDK tarball in `vendor/`. Start Vite with `npm run dev`.
- Check `npm run typecheck`; build and pack with `npm run build`. Check the package with `npm run validate`.
- Suite: `npm test`. Single file: `bun test tests/history.test.ts`.

## Source and conventions

- Start at `src/main.tsx`. Follow existing `@module` headers and `.js` suffixes on relative imports in `src/`. Keep `mentalok.json` capabilities aligned with `public/automation.json` and `public/automation.js`; edit sources, never `dist/`.
- `src/browser-panel.tsx` contains browser controls. Scope `src/history.ts` suggestions to the current project. Keep native selections single-use in `src/selection.ts`.
- `src/main.tsx` routes SDK file opens to `src/html-preview.tsx`. `src/static-html.ts` rebuilds a display-only tree. Never mount source nodes or copy arbitrary CSS. `src/preview-tools.ts` may read only the mounted sanitized document.
- Follow `package-lock.json` for SDK resolution; the README's public SDK pin is stale. `npm test` runs Node tests, rebuilds via `scripts/pack.mjs`, then runs Bun tests. Browser fixtures need Chrome.
