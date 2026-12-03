# Changelog

## 1.0.0

First public release, on npm (`npm install @gohighlevel/highrise-remote`). The code is the same as `0.1.0-next.5`.
This is the first stable version: from here on, a breaking change needs a new major version.

- Published to public npm instead of GitHub Packages. Earlier versions were pre-releases, published to GitHub Packages only.
- `npm publish` runs lint, typecheck and the tests first (`prepublishOnly`).

## 0.1.0-next.5

Security finding F1 (the sandbox accepted the start message from any parent page): the sandbox now fails closed.
Built against `@gohighlevel/highrise-remote-contract` 0.5.0 (contract 1.2.0, unchanged).

**Breaking:** `highriseRemote()` without `hostOrigins` now fails `vite build`. Add your CRM origins:
`highriseRemote({ hostOrigins: ['https://app.gohighlevel.com'] })`.

- The relay refuses every parent origin it does not list. A sandbox page built without origins refuses every page
  (it used to accept any page).
- `hostOrigins` accepts `https://*.example.com` (any subdomain over https, never the apex) and `'launch-token'`
  (`LAUNCH_TOKEN`): also accept the parent named in the launch token the CRM loads the sandbox with, for hosting that
  verifies the token and sends `frame-ancestors` for it (App Studio). Without a token the sandbox then refuses every
  parent that is not listed.
- With fixed origins, `vite build` writes `dist/_headers` with `Content-Security-Policy: frame-ancestors <origins>` on
  `/__sdk/sandbox` under Vite's `base` (Netlify, Cloudflare Pages and Workers static assets). An app that ships its own
  `_headers`, or builds with a relative `base`, gets no file and the build prints the header to add. The README shows the
  `vercel.json` equivalent, and warns against wildcards over shared hosting domains.
- The dev server warns, instead of failing, when `hostOrigins` is not set.

## 0.1.0-next.4

Built against `@gohighlevel/highrise-remote-contract` 0.5.0 (contract 1.2.0, unchanged). Security fixes from the
pre-launch review, plus licensing.

- Sign-in race (finding F2): a sign-in that finishes after the host bridge changed (`resetSession()`, or a new sign-in
  started) is dropped instead of keeping its session token, and never overwrites or cancels a newer sign-in.
- Sandbox framing (finding F1): `vite build` warns when the plugin's `hostOrigins` is unset, because the sandbox then
  accepts any parent page. The README's hosting requirements describe the `frame-ancestors` header that limits which
  pages can embed the sandbox.
- The package is licensed under MIT (`LICENSE`), and the README documents the layout tokens.

## 0.1.0-next.3

Built against `@gohighlevel/highrise-remote-contract` 0.5.0 (contract 1.2.0, unchanged).

- `reselling.getPlans({ productCode?, productCodes? })` and `reselling.openCheckout({ productCode, planCode?, planId? })`
  from the core and `/vue` entries: the CRM's plans and checkout. Both resolve to the CRM's payload or reject with
  `ResellingError` (`name`, `code`, `message` only). Requests are checked with the contract parsers before they cross
  (only the declared fields are sent) and replies with `parseResellingReply`.
- Hosts without the reselling bridge (before `@gohighlevel/highrise-remote-host` 0.1.0-next.4, or a CRM surface that
  does not sell plans) reject with code `failed`, "Not available here.". No contract version gate: availability is
  the host's answer.
- `HostBridge.reselling?: ResellingHostApi`; types `ResellingPlansRequest`, `ResellingCheckoutRequest`,
  `ResellingReply`, `ResellingErrorCode`, `ResellingHostApi` re-exported from the contract.

## 0.1.0-next.2

First published release since next.0 (next.1 was never published); includes everything below.

- Contract 1.2 (`@gohighlevel/highrise-remote-contract` 0.4.0): layout token props on `hl-stack`, `hl-grid`, `hl-card`,
  `hl-section` and `hl-text` (spacing, surface, border, radius, elevation, text tone, width), breakpoints on the app's
  own area (`hideOn`, responsive grid `columns`) and the `dir` token.
- `style` and `class` cross as reserved attributes so a host can use them later without a new SDK.
- `publishConfig.registry` pins GitHub Packages: a plain `npm publish` never reaches public npm.

## 0.1.0-next.1

- `auth.getUserData()` returns an opaque handle that prints and serializes as `[redacted]`; only `auth.signIn()` and
  `auth.fetch()` send the real payload.
- Contract 1.1: the rest of HighRise 4.8.5, the look kit, icons by
  name, `actions` slot on `hl-page-header`.
- Global props on every tag: `ariaLabel`, `ariaLabelledby`, `ariaDescribedby`, `elementId`, `testId`; `alt` on
  `hl-avatar`; `@move` on `hl-draggable-element` for keyboard reordering.
- `v-show`, `:style` and `:class` no longer stop the app from mounting. Elements have a working `style`; `style` and
  `class` cross as reserved attributes, and the host applies only `display: none`.
- `auth` is frozen, and sign-in and backend calls use the `fetch` the SDK found at load, so app code that replaces
  `globalThis.fetch` never receives the sign-in payload or the session token.
- Context: `timezone`, `currency`, `direction`. `host.isAtLeast(version)` for props added in a contract minor.
- Gallery and kitchen-sink example pages, including the remote-dom #742 check (`await modal.value.open()` returns
  `opened`).

## 0.1.0-next.0

- First preview: Vue 3.5 in a Web Worker on remote-dom, sandbox page, Vite plugin, auth, appUtils, ui services,
  router and i18n entries.
