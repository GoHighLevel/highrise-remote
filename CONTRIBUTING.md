# Contributing

HighLevel maintains this repository. It does not accept external pull requests or contributions. Pull requests from outside HighLevel are closed without review.

To build an app with the SDK, see [README.md](README.md).

The rest of this file is for HighLevel maintainers: building this package, running the example app and the protocol between the SDK and a host.

## Develop

```bash
npm ci
npm run lint
npm run typecheck
npm test               # or npm run test:coverage
npm run build
npm run build:relay    # after changing src/sandbox/relay.ts
npm run docs:catalogue # after updating the contract
npm run example:install # after changing src/, before running the example
```

## Example

`examples/intake-page` is a full custom page: an intake form (`/`) with `hl-section`, `hl-grid`, `hl-form-item`, `hl-input`, `hl-select`, `hl-date-picker`, `hl-input-phone` and `hl-button`, and a list (`/today`) with `hl-data-table`, `hl-tabs` and `hl-avatar`. A small stand-in backend in `server/` answers `POST /auth/sso` and `/api/*` from the Vite dev and preview servers, so `auth.signIn()` and `auth.fetch()` run same-origin exactly as against a deployed app. Routes under `/scenarios/` break the rules on purpose, for host integration tests (unknown tag and unsafe URLs; node flood and oversize message), and `HIGHRISE_FAKE_CONTRACT_VERSION=9.0.0 vite build` builds a worker that announces an unsupported contract.

```bash
npm run example:install                  # npm pack this repo and install the tarball into the example
cd examples/intake-page
npm run dev                              # http://localhost:5173/__sdk/sandbox, for a host to load
npm run typecheck && npm test            # vue-tsc, and node --test for the stand-in backend
```

The example installs the SDK from the packed tarball, not from source, so it runs what would be published. Releases are published to public npm (`publishConfig` pins `https://registry.npmjs.org/` with public access), the same way as `@gohighlevel/marketplace-cli`: plain semver versions on the `latest` tag, a `vX.Y.Z` git tag and a GitHub Release for each. `prepublishOnly` runs lint, typecheck and the tests, and `prepack` builds, so `npm publish` always ships a fresh, checked build. Versions up to `0.1.0-next.5` were pre-releases on GitHub Packages only.

The dev-server module worker path (`/__sdk/worker.js` served through Vite's transform pipeline, with HMR client code inside the worker) works in Chromium, and the built `worker.js` (58.7 KB gzip for this example) works from `vite preview`.

## Protocol

For host implementers.

1. The host posts `{ type: 'highrise-remote:init' }` (`INIT_MESSAGE`) with one `MessagePort` to the sandbox frame, addressed to the app origin. The relay accepts it only from `window.parent` (and, when set, from `hostOrigins`), validates it with `parseSandboxInitMessage`, refuses a `guestUrl`, and starts `./worker.js` as a module worker. Failures go to the parent as `{ type: 'highrise-remote:error', message }` (`ERROR_MESSAGE`), addressed to the init message's origin.
2. The relay copies messages between the port and the worker. Over that port, `@quilted/threads` connects the host to the worker's exports:
   - `render(connection, api)` resolves to `{ rootId, contractVersion }` (`RenderResult`; `contractVersion` is the guest's `CONTRACT_VERSION`, and the host decides compatibility). `api` is `HostRenderApi`: `context` (checked with `parseRemoteContext`), `host: { contractVersion, supportedTags }` (`HostAnnouncement`, used by `host.supports`), `bridge?: { getUserData?(), appUtils?, ui?, reselling? }` (`HostBridge`, `AppUtilsHostApi`, `UiHostApi`: `notify(options)`, `loadingBarStart()`, `loadingBarFinish()`, `loadingBarError()`, each resolving `true` or `false`; `ResellingHostApi` from the contract: `getPlans(request)`, `openCheckout(request)`, each resolving `{ payload }` or `{ error: { code, message } }`), `route?` (checked with `parseRoutePath`), `onRouteChange?(path)` and `reportError?(message)`.
   - `unmount(rootId)`, `updateContext(patch)` (checked with `parseContextPatch`), `navigate(rootId, path)` (checked with `parseRoutePath`).
3. Element tree mutations are batched once per tick; remote method calls go straight through.
4. The guest sends the host only render results, the element tree, route paths and error text: render errors, and values the wire guard dropped (once per path). Framework warnings stay in the worker console.
