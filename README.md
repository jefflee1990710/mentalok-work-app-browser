# Mentalok Browser

Standalone source for `mentalok.browser`. Use Node 22.13+, npm 10 and Bun 1.3 for tests. Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run validate`. Tests rebuild the archive; `npm run build` alone produces `dist/app.mentalokapp`. Chrome smoke tests use an installed Chrome/Chromium or `MENTALOK_BROWSER_EXECUTABLE` and skip when missing.

`npm run dev` is an offline UI preview, not a native browser. Native tabs, downloads and automation require the Desktop browser host and permissions. Tests use a local client fixture, not Desktop's launcher or preload.

The lockfile pins `@mentalok.io/app-sdk@0.5.0` and `@mentalok.io/react@0.7.0` to public npm releases with SHA-512 integrity checks. No local `.tgz` files are needed. MIT license; third-party packages retain their own terms.

On Linux CI, install Chrome or Chromium and its system libraries. `playwright-core` does not install a browser automatically. Run `export MENTALOK_BROWSER_EXECUTABLE="$(command -v google-chrome || command -v chromium)"` and `test -x "$MENTALOK_BROWSER_EXECUTABLE" && npm test` to fail rather than skip when the browser is missing.
