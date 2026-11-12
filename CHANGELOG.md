# Changelog

## 0.1.0-next.1

- `auth.getUserData()` returns an opaque handle that prints and serializes as `[redacted]`; only `auth.signIn()` and
  `auth.fetch()` send the real payload.
- Contract 1.1 (`@gohighlevel/highrise-remote-contract` 0.3.0): the rest of HighRise 4.8.5, the look kit, icons by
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
