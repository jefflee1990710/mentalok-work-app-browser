# Mentalok Browser

Standalone source for `mentalok.browser`. Use Node 22.13+, npm 10 and Bun 1.3 for tests. Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run validate`. Tests rebuild the archive; `npm run build` alone produces `dist/app.mentalokapp`. Chrome smoke tests use an installed Chrome/Chromium or `MENTALOK_BROWSER_EXECUTABLE` and skip when missing.

`npm run dev` is an offline UI preview, not a native browser. Native tabs, downloads and automation require the Desktop browser host and permissions. Tests use a local client fixture, not Desktop's launcher or preload.

Keep both versioned SDK tarballs with the lockfile. Semver dependencies resolve to these local npm packs via SHA-512-pinned lock entries until registry publication. Do not regenerate the lock without the archives. MIT license; third-party packages retain their own terms.
