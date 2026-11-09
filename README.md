# @gohighlevel/highrise-remote

Build a HighLevel custom page as a Vue 3 app that the CRM draws with its own HighRise components.

Your app runs in a sandboxed Web Worker. It has no DOM and no CSS. It describes the screen with `hl-*` tags such as `<hl-button>` and `<hl-data-table>`. The CRM receives that tree and renders real HighRise components with the CRM's theme, fonts, locale and whitelabel. Your app still calls its own backend, same-origin, with a session from the CRM's SSO payload.

## Install

```bash
npm install @gohighlevel/highrise-remote vue vue-router
npm install -D vite @vitejs/plugin-vue
```

`vue` is needed for the `/vue` entry, `vue-router` for pages with routes, `vue-i18n` only for `/vue/i18n`.

## Set up

`vite.config.ts`: add the plugin after `vue()`.

```ts
import vue from '@vitejs/plugin-vue'
import { highriseRemote } from '@gohighlevel/highrise-remote/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue(), highriseRemote()],
})
```

The plugin:

- tells Vue that `hl-*` tags are remote elements, not components;
- builds `src/main.ts` (or `src/main.js`, or `highriseRemote({ entry })`) into `dist/__sdk/worker.js`;
- writes `dist/__sdk/sandbox.html` and `dist/__sdk/relay.js`, the page the CRM loads in a hidden iframe;
- serves the same files from `vite` dev at `/__sdk/sandbox`, `/__sdk/relay.js` and `/__sdk/worker.js`.

`index.html` is built as usual. Do not load `src/main.ts` from it: the app only runs inside the CRM.

## A full custom page

`src/main.ts`:

```ts
import { createRemoteApp } from '@gohighlevel/highrise-remote/vue'
import App from './App.vue'
import ContactsPage from './pages/ContactsPage.vue'
import ContactPage from './pages/ContactPage.vue'

createRemoteApp(App, {
  routes: [
    { path: '/', component: ContactsPage },
    { path: '/contacts/:id', component: ContactPage },
  ],
})
```

`src/App.vue`:

```vue
<template>
  <hl-stack direction="vertical" :gap="16">
    <hl-page-header title="Contacts" description="People synced from your CRM" />
    <hl-tabs :value="activeTab" :items="tabs" @update-value="openTab" />
    <RouterView />
  </hl-stack>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const tabs = [{ value: '/', label: 'All contacts' }]
const route = useRoute()
const router = useRouter()
const activeTab = computed(() => (route.path.startsWith('/contacts') ? '' : '/'))

function openTab(event: CustomEvent<string>) {
  void router.push(event.detail)
}
</script>
```

`src/pages/ContactsPage.vue`:

```vue
<template>
  <hl-section title="All contacts">
    <hl-alert v-if="error" type="error" :title="error" />
    <hl-skeleton v-else-if="loading" :rows="4" />
    <hl-empty v-else-if="rows.length === 0" description="No contacts yet" />
    <hl-data-table v-else :columns="columns" :data="rows" @row-click="openContact" />

    <hl-stack slot="footer" direction="horizontal" :gap="8">
      <hl-form-item label="Name" :required="true">
        <hl-input :value="name" placeholder="Ada Lovelace" @update-value="name = $event.detail" />
      </hl-form-item>
      <hl-button variant="primary" :loading="saving" :disabled="!name" @click="addContact">Add contact</hl-button>
    </hl-stack>
  </hl-section>
</template>

<script setup lang="ts">
import { auth, navigation } from '@gohighlevel/highrise-remote/vue'
import { onMounted, ref } from 'vue'

interface Contact {
  id: string
  name: string
  status: string
}

const columns = [
  { key: 'name', title: 'Name' },
  { key: 'status', title: 'Status', type: 'tag' },
]
const rows = ref<Contact[]>([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const name = ref('')

async function load() {
  const response = await auth.fetch('/api/contacts')
  if (!response.ok) throw new Error(`Could not load contacts (${response.status})`)
  rows.value = (await response.json()) as Contact[]
}

onMounted(async () => {
  try {
    await auth.signIn()
    await load()
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason)
  } finally {
    loading.value = false
  }
})

async function addContact() {
  saving.value = true
  try {
    const response = await auth.fetch('/api/contacts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.value }),
    })
    if (!response.ok) throw new Error(`Could not add the contact (${response.status})`)
    name.value = ''
    await load()
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason)
  } finally {
    saving.value = false
  }
}

function openContact(event: CustomEvent<Contact>) {
  void navigation.push(`/contacts/${event.detail.id}`)
}
</script>
```

`src/pages/ContactPage.vue` reads `useRoute().params.id` and calls ``auth.fetch(`/api/contacts/${id}`)`` the same way.

## Rules for remote UI

- Use only the tags in the [tag catalogue](#tag-catalogue), plus your own Vue components built from them. Other `hl-*` tags are dropped by the CRM and reported. Check new tags first with `host.supports('hl-…')`.
- No CSS, no `class` or `style` styling, no `<style>` blocks: the CRM styles everything. Use `hl-stack`, `hl-grid`, `hl-section` and `hl-card` for layout.
- No DOM APIs (`document`, `window.parent`, `localStorage`, `v-html`). The app runs in a worker.
- Event payloads arrive in `event.detail`. `v-model` does not work on `hl-*` tags; bind `:value` and listen to `@update-value`, for example `@update-value="name = $event.detail"`.
- Props carry plain data only (strings, numbers, booleans, arrays, plain objects). Functions, VNodes and DOM nodes are dropped and reported; Dates are sent as ISO strings.
- Value shapes: `hl-select` `options` is `[{ label, value }]`; `hl-data-table` `columns` is `[{ key, title, type? }]` with `type` one of `text`, `tag`, `date`, `currency`; `hl-tabs` `items` is `[{ value, label }]`; `hl-date-picker` `value` is a local date `'YYYY-MM-DD'`.
- Children of a tag go in its default slot; named slots use the `slot` attribute (`<hl-stack slot="footer">`).
- Call a tag's methods through a template ref: `const modal = ref()` with `<hl-modal ref="modal">`, then `await modal.value.open()`.

## API

Everything is imported from `@gohighlevel/highrise-remote/vue`.

| Export | What it does |
| --- | --- |
| `createRemoteApp(App, { routes?, plugins?, setup? })` | Starts the app in the worker. Call once in `src/main.ts`. With `routes`, vue-router (memory history) is installed and the CRM URL follows the app's route. |
| `context` | Read-only ref with the CRM context: `locationId`, `userId`, `locale` (`en_US`), `colorScheme`, and `contactId` on record surfaces. Null until the CRM renders the app. |
| `formatLocale` | The CRM locale for `Intl` (`en-US`). |
| `auth.getUserData()` | The CRM SSO payload for your app. |
| `auth.signIn()` | Posts `{ ssoPayload }` to your backend's `POST /auth/sso` (same origin) and keeps the returned `{ token, expiresIn }` session. |
| `auth.fetch(path, init?)` | `fetch` to your own backend with `Authorization: Bearer <session>`. Signs in first when needed. Other origins are refused. |
| `appUtils.getCurrentUser()`, `getCurrentLocation()`, `getCompany()`, `getCurrentRoute()` | CRM facts, as promises. |
| `appUtils.onRouteChange(callback)` | Called with the CRM route now and after each CRM navigation. Resolves to a stop function. |
| `appUtils.openCrmPage({ name, params?, query? })` | Opens a CRM page by route name (only names the CRM allows). |
| `appUtils.storage` | `getData`, `setData`, `remove`, `keys`, `clear`, `getCookie`, `setCookie`: small storage kept by the CRM per app, location and user. |
| `navigation.push(path)`, `navigation.current` | Moves between your app's own routes. |
| `host.supports(tag)`, `host.contractVersion` | Whether the CRM that renders the app renders a tag (it must announce the tag and accept this app's contract version). |
| `getContext()`, `onContextChange(listener)`, `toWireValue(value)` | Framework-neutral helpers, also in the core entry `@gohighlevel/highrise-remote`. |

Errors from CRM calls arrive as plain `Error`s with only `name` and `message`.

Translations: `@gohighlevel/highrise-remote/vue/i18n`.

```ts
import { createRemoteApp } from '@gohighlevel/highrise-remote/vue'
import { createRemoteI18n } from '@gohighlevel/highrise-remote/vue/i18n'
import App from './App.vue'

const i18n = createRemoteI18n({ en: { title: 'Orders' }, de: { title: 'Bestellungen' } })
createRemoteApp(App, { plugins: [i18n] })
```

## Hosting requirements

The CRM loads `https://<your app>/__sdk/sandbox` in a hidden iframe with `sandbox="allow-scripts allow-same-origin"`. Serve `__sdk/sandbox.html` for that path (most static hosts do this for `.html` files).

The page carries a meta CSP (`default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'none'`), but two headers can only be sent by your hosting:

- on `/__sdk/sandbox`: `Content-Security-Policy: frame-ancestors <CRM origins>`, so only the CRM can embed it;
- on `/__sdk/worker.js`: `Content-Security-Policy: connect-src 'self'`, so the app can only call its own backend.

App Studio adds both headers for apps it hosts (task P5.6). Optionally, `highriseRemote({ hostOrigins: ['https://app.gohighlevel.com'] })` makes the sandbox ignore init messages from any other parent origin.

This package sends nothing to third parties. Telemetry is collected by the CRM host.

## Protocol

For host implementers (`@gohighlevel/highrise-remote-host`).

1. The host posts `{ type: 'highrise-remote:init' }` (`INIT_MESSAGE`) with one `MessagePort` to the sandbox frame, addressed to the app origin. The relay accepts it only from `window.parent` (and, when set, from `hostOrigins`), validates it with `parseSandboxInitMessage`, refuses a `guestUrl`, and starts `./worker.js` as a module worker. Failures go to the parent as `{ type: 'highrise-remote:error', message }` (`ERROR_MESSAGE`), addressed to the init message's origin.
2. The relay copies messages between the port and the worker. Over that port, `@quilted/threads` connects the host to the worker's exports:
   - `render(connection, api)` resolves to `{ rootId, contractVersion }` (`RenderResult`; `contractVersion` is the guest's `CONTRACT_VERSION`, and the host decides compatibility). `api` is `HostRenderApi`: `context` (checked with `parseRemoteContext`), `host: { contractVersion, supportedTags }` (`HostAnnouncement`, used by `host.supports`), `bridge?: { getUserData?(), appUtils? }` (`HostBridge`, `AppUtilsHostApi`), `route?` (checked with `parseRoutePath`), `onRouteChange?(path)` and `reportError?(message)`.
   - `unmount(rootId)`, `updateContext(patch)` (checked with `parseContextPatch`), `navigate(rootId, path)` (checked with `parseRoutePath`).
3. Element tree mutations are batched once per tick; remote method calls go straight through.
4. The guest sends the host only render results, the element tree, route paths and error text: render errors, and values the wire guard dropped (once per path). Framework warnings stay in the worker console.

## Tag catalogue

<!-- tag-catalogue:start -->

Generated from contract `1.0.0` by `npm run docs:catalogue`. Do not edit by hand.

| Tag | Props (type) | Events | Named slots | Methods |
| --- | --- | --- | --- | --- |
| `<hl-stack>` | `direction` string, `gap` number, `align` string, `justify` string | - | - | - |
| `<hl-card>` | `title` string, `bordered` boolean | - | `header`, `footer` | - |
| `<hl-text>` | `size` string, `weight` string, `color` string | - | - | - |
| `<hl-button>` | `variant` string, `size` string, `color` string, `disabled` boolean, `loading` boolean, `fullWidth` boolean | `@click` | - | - |
| `<hl-tag>` | `color` string, `size` string, `round` boolean | - | - | - |
| `<hl-alert>` | `type` string, `title` string | - | - | - |
| `<hl-skeleton>` | `rows` number | - | - | - |
| `<hl-empty>` | `description` string | - | - | - |
| `<hl-spin>` | `size` string | - | - | - |
| `<hl-link>` | `href` string, `label` string | - | - | - |
| `<hl-input>` | `value` string, `placeholder` string, `disabled` boolean, `size` string | `@update-value`, `@blur` | - | - |
| `<hl-select>` | `value` string, `options` array, `placeholder` string, `size` string | `@update-value` | - | - |
| `<hl-modal>` | `show` boolean, `title` string, `width` number | `@update-show`, `@close` | `footer` | `open`, `close` |
| `<hl-data-table>` | `columns` array, `data` array | `@row-click` | - | - |
| `<hl-grid>` | `columns` number, `gap` number, `minColumnWidth` number | - | - | - |
| `<hl-page-header>` | `title` string, `description` string | - | - | - |
| `<hl-section>` | `title` string, `description` string | - | `footer` | - |
| `<hl-form-item>` | `label` string, `required` boolean, `feedback` string, `status` string | - | - | - |
| `<hl-date-picker>` | `value` string, `placeholder` string, `clearable` boolean, `disabled` boolean | `@update-value` | - | - |
| `<hl-input-phone>` | `value` string, `countryCode` string, `disabled` boolean | `@update-value`, `@update-country-code` | - | - |
| `<hl-tabs>` | `value` string, `items` array | `@update-value` | - | - |
| `<hl-divider>` | - | - | - | - |
| `<hl-avatar>` | `name` string, `src` string, `size` string | - | - | - |

<!-- tag-catalogue:end -->

## Example

`examples/intake-page` is a full custom page: an intake form (`/`) with `hl-section`, `hl-grid`, `hl-form-item`, `hl-input`, `hl-select`, `hl-date-picker`, `hl-input-phone` and `hl-button`, and a list (`/today`) with `hl-data-table`, `hl-tabs` and `hl-avatar`. A small stand-in backend in `server/` answers `POST /auth/sso` and `/api/*` from the Vite dev and preview servers, so `auth.signIn()` and `auth.fetch()` run same-origin exactly as against a deployed app. Routes under `/scenarios/` break the rules on purpose for the host's integration suite (unknown tag and unsafe URLs; node flood and oversize message), and `HIGHRISE_FAKE_CONTRACT_VERSION=9.0.0 vite build` builds a worker that announces an unsupported contract.

```bash
npm run example:install                  # npm pack this repo and install the tarball into the example
cd examples/intake-page
npm run dev                              # http://localhost:5173/__sdk/sandbox, for a host to load
npm run typecheck && npm test            # vue-tsc, and node --test for the stand-in backend
```

The example installs the SDK from the packed tarball, not from source, so it runs what would be published. The host repo's integration suite (`highrise-remote-host`, `playground/e2e`) renders it with real HighRise. Publishing a `-next` pre-release to GitHub Packages (task P3.1) waits for the GitHub repos; until then the tarball stands in.

Verified there: the dev-server module worker path (`/__sdk/worker.js` served through Vite's transform pipeline, with HMR client code inside the worker) works in Chromium, and the built `worker.js` (58.7 KB gzip for this example) works from `vite preview`.

## Sessions

The sign-in session lives in the worker's memory. The host starts a new worker for every mount and for Retry after a can't-load, so the first `auth.fetch()` after that signs in again by itself (one more `POST /auth/sso`). Nothing breaks for the user; the integration suite checks that a page loads its data after Retry. A second `render` on the same worker with a different host bridge also starts without a session, so one host's session never serves another.

## Develop

```bash
npm ci
npm run lint
npm run typecheck
npm test               # or npm run test:coverage
npm run build
npm run build:relay    # after changing src/sandbox/relay.ts
npm run docs:catalogue # after updating the contract
npm run example:install # after changing src/, before running the example or the host's integration suite
```
