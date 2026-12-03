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
  plugins: [vue(), highriseRemote({ hostOrigins: ['https://app.gohighlevel.com'] })],
})
```

`hostOrigins` is required: `vite build` fails without it, and the sandbox refuses every page it does not list (see [Hosting requirements](#hosting-requirements)).

The plugin:

- tells Vue that `hl-*` tags are remote elements, not components;
- builds `src/main.ts` (or `src/main.js`, or `highriseRemote({ entry })`) into `dist/__sdk/worker.js`;
- writes `dist/__sdk/sandbox.html` and `dist/__sdk/relay.js`, the page the CRM loads in a hidden iframe;
- writes `dist/_headers` with `frame-ancestors` for your `hostOrigins` on the sandbox page (Netlify, Cloudflare Pages and Workers static assets read it), unless your app ships its own `_headers`, in which case it prints the block to add;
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
- No CSS, no `class` or `style` styling, no `<style>` blocks: the CRM styles everything. Use `hl-stack`, `hl-grid`, `hl-section` and `hl-card` for layout, and layout tokens to adjust it: `padding`, `gap`, `align`, `justify`, `width`, `maxWidth`, `background`, `border`, `radius`, `elevation`, `hideOn`, `dir`, grid `columns` (`{ mobile, tablet, desktop, wide }`) and text `tone`, each a named value such as `padding="md"` (see [Layout tokens](#layout-tokens) for every value). Breakpoints follow the width of your app's area in the CRM, not the browser window. Right-to-left is handled by the CRM; set `dir` only on a block that needs a different direction.
- `style` and `class` are reserved names. Writing them does not break the app (`v-show` and `:style` work): the host applies `display: none` from `v-show` and ignores other values today.
- No DOM APIs (`document`, `window.parent`, `localStorage`, `v-html`). The app runs in a worker.
- Event payloads arrive in `event.detail`. `v-model` does not work on `hl-*` tags; bind `:value` and listen to `@update-value`, for example `@update-value="name = $event.detail"`.
- Props carry plain data only (strings, numbers, booleans, arrays, plain objects). Functions, VNodes and DOM nodes are dropped and reported; Dates are sent as ISO strings.
- Value shapes: `hl-select`, `hl-advanced-select`, `hl-checkbox-group` and `hl-radio-group` `options` are `[{ label, value, description?, disabled? }]`; `hl-tree-select`, `hl-dropdown` and `hl-menu` options use `key` instead of `value` and may have `children`; `hl-data-table` `columns` is `[{ key, title, type? }]` with `type` one of `text`, `tag`, `date`, `currency`; `hl-tabs` `items` is `[{ value, label, disabled? }]` (render the panel for `value` yourself); `hl-breadcrumb` `items` is `[{ label, href? }]`; `hl-progress-steps` `steps` is `[{ title, subtitle?, status? }]`.
- Dates and times are local strings: `hl-date-picker` `'YYYY-MM-DD'` (`type="daterange"`: `['YYYY-MM-DD', 'YYYY-MM-DD']`), `hl-time-picker` `'HH:mm'`, `hl-date-time-picker` `'YYYY-MM-DDTHH:mm'`. `hl-slider` with `range` takes and sends `[from, to]`. Colours are hex, `rgb()` or `hsl()` strings.
- `hl-tooltip`, `hl-popover` and `hl-dropdown`: the children are the trigger; tooltip text goes in `content` (or `slot="content"`), popover content in `slot="content"`.
- Icons are names, never SVG: `<hl-icon name="check" />`, and the `icon` field of `hl-content-switcher` options and of the look kit tags, take a name from `REMOTE_ICON_NAMES` (exported here). Other names render nothing.
- Prefer the look kit for page states: `hl-status-tag` for statuses, `hl-empty-state` / `hl-error-state` / `hl-loading-skeleton` for the empty, error and loading states of a data view, `hl-stat-tile` for numbers, `hl-filter-tabs` for list filters, `hl-save-bar` for unsaved changes and `hl-setup-checklist` for onboarding. Buttons beside a page title go in `<hl-page-header>` with `slot="actions"`.
- `hl-draggable-element`: give each item an `itemId` and the same `group`; `@drop` carries `{ itemId, targetId }`, reorder your array there. Keyboard users press Alt + an arrow key on a focused item: handle `@move` (`{ itemId, direction }`) the same way.
- Accessibility: give every icon-only button, icon, image and table an `ariaLabel`; give `hl-avatar` with a `src` an `alt`. To point at a visible label or hint, set `elementId` on it and `ariaLabelledby` / `ariaDescribedby` on the control (space-separated ids). Use `hl-page-header` for the page title and `hl-section` titles for sections: the CRM marks them as headings, moves focus to the page heading after `navigation.push`, and reads notifications aloud. Never show status by colour alone; `hl-status-tag` always has text.
- Tests: `testId="save-quote"` renders `data-testid="app-save-quote"`.
- Languages: format numbers, currencies and dates with `Intl` using `context.locale` (`formatLocale`), `context.timezone` and `context.currency`. The CRM sets the text direction (`context.direction`) and translates HighRise's own strings and date pickers.
- Newer tags need a newer CRM HighRise (the catalogue's Since column). Use `host.supports(tag)` before relying on a tag above 0.15.5, and offer a fallback.
- Notifications and the loading bar are calls, not tags: `ui.notify(...)`, `ui.loadingBar.start()`.
- Plans and checkout are the CRM's: `reselling.getPlans(...)` and `reselling.openCheckout(...)` send codes only; the CRM shows its own checkout. A host that does not offer it rejects with `ResellingError` code `failed`, "Not available here.".
- Booleans work either way: a bare `disabled` attribute means `true`, and `:disabled="false"` means `false`.
- Children of a tag go in its default slot; named slots use the `slot` attribute (`<hl-stack slot="footer">`).
- Call a tag's methods through a template ref: `const modal = ref()` with `<hl-modal ref="modal">`, then `await modal.value.open()`.

## Layout tokens

Adjust layout with named values, never CSS. The CRM turns each value into CSS from its HighRise theme, so an agency's theme overrides (for example `--primary-600`) apply to your page too.

| Prop | Values | Tags |
|---|---|---|
| `padding`, `paddingInline`, `paddingBlock` | `none` `xs` `sm` `md` `lg` `xl` (0 / 4 / 8 / 12 / 16 / 24 px) | containers |
| `gap` | same scale, or pixels | `hl-stack`, `hl-grid` |
| `align` | `start` `center` `end` `stretch` | `hl-stack`, `hl-grid` |
| `justify` | `start` `center` `end` `between` | `hl-stack`, `hl-grid` |
| `columns` | a number, or `{ mobile, tablet, desktop, wide }` (a missing breakpoint uses the nearest smaller one, else the nearest larger) | `hl-grid` |
| `width` | `auto` `full` `half` `third` `quarter` | containers |
| `maxWidth` | `none` `form` (768 px) `narrow` (480 px) | containers |
| `background` | `default` `subdued` `muted` `brand` `success` `warning` `critical` | containers |
| `border` | `none` `default` `strong` | containers |
| `radius` | `none` `sm` `md` `lg` `full` | containers |
| `elevation` | `none` `sm` `md` | containers |
| `tone` | `default` `subdued` `muted` `brand` `success` `warning` `critical` | `hl-text` |
| `hideOn` | `mobile` `tablet` `desktop` `wide` | containers, `hl-text` |
| `dir` | `ltr` `rtl` `auto` | containers, `hl-text` |

Containers: `hl-stack`, `hl-grid`, `hl-card`, `hl-section`, `hl-page-header`, `hl-form` and the look kit tags (`hl-status-tag`, `hl-empty-state`, `hl-error-state`, `hl-loading-skeleton`, `hl-save-bar`, `hl-setup-checklist`, `hl-filter-tabs`, `hl-stat-tile`).

- **Breakpoints** follow the width of your app's area, not the browser window: `mobile` below 768 px, `tablet` 768-1023, `desktop` 1024-1439, `wide` from 1440. A card in a narrow sidebar is `mobile` even on a large screen.
- **Right-to-left.** Spacing is logical (inline means start and end), so it mirrors. The CRM sets the direction; `dir` overrides it for one element and its children (`auto` follows the content). Direction-sensitive icons such as arrows are mirrored for you.
- **Readable text.** `background` sets a text colour that reads on it. `tone` on text inside applies only where it stays readable on that background.
- **Stable names.** A value never changes meaning and is never removed; newer CRM versions may add props or values. A CRM that does not know a value ignores it and the element keeps its default look.
- **Reserved names.** `style` and `class` are reserved on every tag and ignored today. Even if styling is opened later, `position: fixed | absolute | sticky`, `z-index`, negative margins, `url()`, `@import`, `content` and `pointer-events` stay blocked, so an app can never cover or reach outside its area.

## API

Everything is imported from `@gohighlevel/highrise-remote/vue`.

| Export | What it does |
| --- | --- |
| `createRemoteApp(App, { routes?, plugins?, setup? })` | Starts the app in the worker. Call once in `src/main.ts`. With `routes`, vue-router (memory history) is installed and the CRM URL follows the app's route. |
| `context` | Read-only ref with the CRM context: `locationId`, `userId`, `locale` (`en_US`), `colorScheme`, `contactId` on record surfaces, and (contract 1.1) `timezone`, `currency`, `direction` when the CRM knows them. Null until the CRM renders the app. |
| `formatLocale` | The CRM locale for `Intl` (`en-US`). |
| `auth.getUserData()` | An opaque handle to the CRM SSO payload: it prints and serializes as `[redacted]`. Only `auth.signIn()` / `auth.fetch()` send it, to your backend. Never render it; read the user and location from your backend after sign-in. |
| `auth.signIn()` | Posts `{ ssoPayload }` to your backend's `POST /auth/sso` and keeps the returned `{ token, expiresIn }` session. Paths resolve under the app base: the folder that holds `__sdk/` (`https://app.example/` normally, `https://host/prefix/` behind a path-prefixed proxy such as the App Studio preview). |
| `auth.fetch(path, init?)` | `fetch` to your own backend with `Authorization: Bearer <session>`, `path` resolved under the app base. Signs in first when needed. Other origins, and paths outside the app base, are refused. |
| `appUtils.getCurrentUser()`, `getCurrentLocation()`, `getCompany()`, `getCurrentRoute()` | CRM facts, as promises. |
| `appUtils.onRouteChange(callback)` | Called with the CRM route now and after each CRM navigation. Resolves to a stop function. |
| `appUtils.openCrmPage({ name, params?, query? })` | Opens a CRM page by route name (only names the CRM allows). |
| `appUtils.storage` | `getData`, `setData`, `remove`, `keys`, `clear`, `getCookie`, `setCookie`: small storage kept by the CRM per app, location and user. |
| `ui.notify({ type?, title, description?, duration? })` | Shows a CRM notification (text only). Resolves `true` when shown, `false` when the CRM dropped it (more than 10 per 10 s). |
| `ui.loadingBar.start()`, `finish()`, `error()` | Drives the CRM page's loading bar (more than 30 calls per 10 s are dropped). |
| `reselling.getPlans({ productCode?, productCodes? })` | The plans the CRM sells for one product, several (at most 20 codes), or by default (no codes). Resolves to the CRM's payload. |
| `reselling.openCheckout({ productCode, planCode?, planId? })` | Opens the CRM's own checkout (AI Employee plans need `planCode`). Resolves to the CRM's payload. Both reject with `ResellingError` (`name`, `code`, `message`): `not_allowed`, `not_offered`, `unknown_plan`, `already_subscribed`, `checkout_open`, or `failed` (not available here, invalid request, more than 10 calls per 10 s). |
| `navigation.push(path)`, `navigation.current` | Moves between your app's own routes. |
| `host.supports(tag)`, `host.contractVersion`, `host.isAtLeast(version)` | Whether the CRM that renders the app renders a tag (it must announce the tag and accept this app's contract version), and whether its contract is at least a version (global props such as `ariaLabel` need `1.1.0`). |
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

**Restrict who can start your app.** Without both of the following, any web page can frame your sandbox and act as the CRM toward your app: it receives what your app renders and can hand it its own sign-in payload and context.

- `highriseRemote({ hostOrigins: ['https://app.gohighlevel.com'] })`: the sandbox refuses start messages from every parent origin it does not list. It fails closed: `vite build` stops when `hostOrigins` is missing or empty, and a sandbox page built without origins refuses every page.
- A `frame-ancestors` header on `/__sdk/sandbox` listing the same origins: the browser refuses to load the sandbox anywhere else. The build writes it to `dist/_headers`, under Vite's `base` (with a relative `base` it cannot know the path and prints the header to add instead). On Vercel, add it to `vercel.json`:

```json
{
  "headers": [
    {
      "source": "/__sdk/sandbox(.html)?",
      "headers": [{ "key": "Content-Security-Policy", "value": "frame-ancestors https://app.gohighlevel.com" }]
    }
  ]
}
```

If your app is opened from agency whitelabel domains, a fixed list cannot name them all; do not rely on cookies for your backend's session in that case (use `auth.signIn()`, whose session lives only in the worker), so a page that frames your sandbox gets nothing it could not already see with its own sign-in.

A wildcard (`https://*.example.com`) admits every subdomain. Use one only for a domain you control: `https://*.vercel.app` or `https://*.github.io` would admit any site anyone can host there.

**Launch tokens.** For whitelabel domains, the CRM loads the sandbox as `/__sdk/sandbox?launch=<token>`. The token is a short-lived (two minutes) EdDSA-signed JWT from HighLevel that names your app (`app`) and the origin of the CRM page that opened it (`parent`), which is either a HighLevel domain or the agency's own whitelabel domain. A host that checks the signature, the audience `highrise-remote-sandbox`, the app id and the expiry can answer with `frame-ancestors <parent>`, which is exact even on whitelabel domains.

Add `'launch-token'` to `hostOrigins` (`highriseRemote({ hostOrigins: ['launch-token'] })`, exported as `LAUNCH_TOKEN`) and the sandbox also accepts the parent named in the token it was loaded with, and refuses every page when it was loaded without one. The sandbox reads the token but cannot check its signature, so add `'launch-token'` only when your hosting verifies the token and answers with `frame-ancestors <parent>`. With `'launch-token'`, the build writes no `_headers`: the header depends on the token.

App Studio does this for the apps it hosts: its apps list `'launch-token'`, and it sends `connect-src 'self'` on `/__sdk/worker.js` and, for a valid launch token, `frame-ancestors <parent>` and `Cache-Control: no-store` on `/__sdk/sandbox`. Refusing a live app's sandbox without a valid token (403) is on in staging and is switched on in production at launch; draft previews, which the App Studio builder frames without a token, rely on the sandbox's own `hostOrigins` check. In the dev server nothing verifies launch tokens, so `'launch-token'` there only trusts the token's claim. Verifying launch tokens on your own hosting (public keys and a helper) is not available yet; until it is, use fixed `hostOrigins` and the `_headers` file.

This package sends nothing to third parties. Telemetry is collected by the CRM host.

## Protocol

For host implementers (`@gohighlevel/highrise-remote-host`).

1. The host posts `{ type: 'highrise-remote:init' }` (`INIT_MESSAGE`) with one `MessagePort` to the sandbox frame, addressed to the app origin. The relay accepts it only from `window.parent` (and, when set, from `hostOrigins`), validates it with `parseSandboxInitMessage`, refuses a `guestUrl`, and starts `./worker.js` as a module worker. Failures go to the parent as `{ type: 'highrise-remote:error', message }` (`ERROR_MESSAGE`), addressed to the init message's origin.
2. The relay copies messages between the port and the worker. Over that port, `@quilted/threads` connects the host to the worker's exports:
   - `render(connection, api)` resolves to `{ rootId, contractVersion }` (`RenderResult`; `contractVersion` is the guest's `CONTRACT_VERSION`, and the host decides compatibility). `api` is `HostRenderApi`: `context` (checked with `parseRemoteContext`), `host: { contractVersion, supportedTags }` (`HostAnnouncement`, used by `host.supports`), `bridge?: { getUserData?(), appUtils?, ui?, reselling? }` (`HostBridge`, `AppUtilsHostApi`, `UiHostApi`: `notify(options)`, `loadingBarStart()`, `loadingBarFinish()`, `loadingBarError()`, each resolving `true` or `false`; `ResellingHostApi` from the contract: `getPlans(request)`, `openCheckout(request)`, each resolving `{ payload }` or `{ error: { code, message } }`), `route?` (checked with `parseRoutePath`), `onRouteChange?(path)` and `reportError?(message)`.
   - `unmount(rootId)`, `updateContext(patch)` (checked with `parseContextPatch`), `navigate(rootId, path)` (checked with `parseRoutePath`).
3. Element tree mutations are batched once per tick; remote method calls go straight through.
4. The guest sends the host only render results, the element tree, route paths and error text: render errors, and values the wire guard dropped (once per path). Framework warnings stay in the worker console.

## Tag catalogue

<!-- tag-catalogue:start -->

Generated from contract `1.2.0` by `npm run docs:catalogue`. Do not edit by hand.

Since: the first HighRise version that renders the tag. A host on an older HighRise drops it; check `host.supports(tag)`.

Every tag also accepts `ariaLabel`, `ariaLabelledby`, `ariaDescribedby`, `elementId`, `testId` (strings): accessible name, references to other elements by `elementId`, and `data-testid="app-<testId>"`. Hosts before contract 1.1 drop them; check `host.isAtLeast('1.1.0')`.

| Tag | Since | Props (type) | Events | Named slots | Methods |
| --- | --- | --- | --- | --- | --- |
| `<hl-stack>` | 0.15.5 | `direction` string, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string, `gap` number \| string, `align` string, `justify` string | - | - | - |
| `<hl-card>` | 0.15.5 | `title` string, `bordered` boolean, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | - | `header`, `footer` | - |
| `<hl-text>` | 0.15.5 | `size` string, `weight` string, `color` string, `tone` string, `hideOn` string, `dir` string | - | - | - |
| `<hl-button>` | 0.15.5 | `variant` string, `size` string, `color` string, `disabled` boolean, `loading` boolean, `fullWidth` boolean | `@click` | - | - |
| `<hl-tag>` | 0.15.5 | `color` string, `size` string, `round` boolean | - | - | - |
| `<hl-alert>` | 0.15.5 | `type` string, `title` string | - | - | - |
| `<hl-skeleton>` | 0.15.5 | `rows` number | - | - | - |
| `<hl-empty>` | 0.15.5 | `description` string | - | - | - |
| `<hl-spin>` | 0.15.5 | `size` string | - | - | - |
| `<hl-link>` | 0.15.5 | `href` string, `label` string | - | - | - |
| `<hl-input>` | 0.15.5 | `value` string, `placeholder` string, `disabled` boolean, `size` string, `type` string, `rows` number, `maxlength` number, `clearable` boolean, `readonly` boolean, `showCount` boolean | `@update-value`, `@blur` | - | - |
| `<hl-select>` | 0.15.5 | `value` string \| number \| array, `options` array, `placeholder` string, `size` string, `multiple` boolean, `filterable` boolean, `disabled` boolean, `loading` boolean | `@update-value` | - | - |
| `<hl-modal>` | 0.15.5 | `show` boolean, `title` string, `width` number | `@update-show`, `@close` | `footer` | `open`, `close` |
| `<hl-data-table>` | 0.15.5 | `columns` array, `data` array, `loading` boolean, `striped` boolean | `@row-click` | - | - |
| `<hl-grid>` | 0.15.5 | `minColumnWidth` number, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string, `gap` number \| string, `align` string, `justify` string, `columns` number \| object | - | - | - |
| `<hl-page-header>` | 0.15.5 | `title` string, `description` string, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | - | `actions` | - |
| `<hl-section>` | 0.15.5 | `title` string, `description` string, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | - | `footer` | - |
| `<hl-form-item>` | 0.15.5 | `label` string, `required` boolean, `feedback` string, `status` string | - | - | - |
| `<hl-date-picker>` | 0.15.5 | `value` string \| array, `placeholder` string, `clearable` boolean, `disabled` boolean, `type` string, `minDate` string, `maxDate` string | `@update-value` | - | - |
| `<hl-input-phone>` | 0.15.5 | `value` string, `countryCode` string, `disabled` boolean | `@update-value`, `@update-country-code` | - | - |
| `<hl-tabs>` | 0.15.5 | `value` string, `items` array, `type` string, `size` string | `@update-value` | - | - |
| `<hl-divider>` | 0.15.5 | - | - | - | - |
| `<hl-avatar>` | 0.15.5 | `name` string, `src` string, `size` string, `alt` string | - | - | - |
| `<hl-checkbox>` | 0.15.5 | `checked` boolean, `label` string, `indeterminate` boolean, `disabled` boolean, `size` string | `@update-checked` | - | - |
| `<hl-checkbox-group>` | 0.15.5 | `value` array, `options` array, `label` string, `direction` string, `disabled` boolean, `size` string | `@update-value` | - | - |
| `<hl-checkbox-card>` | 0.15.5 | `checked` boolean, `title` string, `description` string, `value` string \| number, `disabled` boolean, `compact` boolean, `width` number | `@update-checked` | - | - |
| `<hl-radio-group>` | 0.15.5 | `value` string \| number \| boolean, `options` array, `variant` string, `label` string, `hintText` string, `disabled` boolean, `size` string | `@update-value` | - | - |
| `<hl-toggle>` | 0.15.5 | `value` boolean, `label` string, `disabled` boolean, `loading` boolean, `size` string, `variant` string | `@update-value` | - | - |
| `<hl-toggle-group>` | 0.15.5 | `size` string | - | - | - |
| `<hl-input-number>` | 0.15.5 | `value` number, `min` number, `max` number, `step` number, `precision` number, `placeholder` string, `disabled` boolean, `readonly` boolean, `clearable` boolean, `showButton` boolean, `size` string | `@update-value`, `@blur` | - | - |
| `<hl-slider>` | 0.15.5 | `value` number \| array, `min` number, `max` number, `step` number, `range` boolean, `disabled` boolean, `tooltip` boolean, `showInput` boolean, `showMinMax` boolean | `@update-value` | - | - |
| `<hl-input-tag>` | 0.15.5 | `value` array, `placeholder` string, `disabled` boolean, `readonly` boolean, `size` string, `maxTagCount` number, `allowSpaces` boolean | `@update-value` | - | - |
| `<hl-input-otp>` | 0.15.5 | `fields` number, `placeholder` string, `status` string, `disabled` boolean, `size` string | `@update-value`, `@complete` | - | - |
| `<hl-time-picker>` | 0.15.5 | `value` string, `use12Hours` boolean, `disabled` boolean, `size` string, `status` string | `@update-value` | - | - |
| `<hl-date-time-picker>` | 4.8.5 | `value` string, `clearable` boolean, `disabled` boolean, `size` string | `@update-value` | - | - |
| `<hl-advanced-select>` | 4.8.5 | `value` string \| number \| array, `options` array, `multiple` boolean, `placeholder` string, `showSearch` boolean, `searchPlaceholder` string, `disabled` boolean, `loading` boolean, `maxTagCount` number | `@update-value`, `@search` | - | - |
| `<hl-tree-select>` | 3.4.1 | `value` string \| number \| array, `options` array, `multiple` boolean, `checkable` boolean, `cascade` boolean, `clearable` boolean, `filterable` boolean, `defaultExpandAll` boolean, `placeholder` string, `disabled` boolean, `size` string | `@update-value` | - | - |
| `<hl-color-picker>` | 0.15.5 | `value` string, `type` string | `@update-value` | - | - |
| `<hl-badge>` | 0.15.5 | `value` string \| number, `max` number, `dot` boolean, `color` string, `show` boolean, `showZero` boolean, `processing` boolean, `size` string | - | - | - |
| `<hl-statistic>` | 0.15.5 | `title` string, `value` string \| number, `type` string, `trendTitle` string | - | - | - |
| `<hl-progress>` | 0.15.5 | `percentage` number, `type` string, `status` string, `label` string, `helperText` string, `indeterminate` boolean, `processing` boolean, `showIndicator` boolean | - | - | - |
| `<hl-progress-inline>` | 3.4.1 | `percentage` number, `type` string, `status` string | - | - | - |
| `<hl-progress-steps>` | 0.15.5 | `steps` array, `vertical` boolean, `centered` boolean | `@update-step` | - | - |
| `<hl-timeline>` | 3.4.1 | - | - | - | - |
| `<hl-timeline-item>` | 3.4.1 | `header` string, `content` string, `footer` string, `iconColor` string, `iconBgColor` string | - | - | - |
| `<hl-tooltip>` | 0.15.5 | `content` string, `placement` string, `trigger` string, `variant` string, `disabled` boolean | - | `content` | - |
| `<hl-popover>` | 0.15.5 | `show` boolean, `trigger` string, `placement` string | `@update-show` | `content`, `header`, `footer` | - |
| `<hl-ellipsis>` | 0.15.5 | `lineClamp` number, `tooltip` boolean | - | - | - |
| `<hl-breadcrumb>` | 0.15.5 | `items` array, `separator` string, `size` string | `@item-click` | - | - |
| `<hl-pagination>` | 0.15.5 | `page` number, `pageCount` number, `itemCount` number, `perPage` number, `pagesToDisplay` number, `showPerPage` boolean, `size` string | `@update-page`, `@update-per-page` | - | - |
| `<hl-accordion>` | 0.15.5 | `expandedNames` string \| number \| array, `accordion` boolean, `size` string, `border` boolean | `@item-header-click` | - | - |
| `<hl-accordion-item>` | 0.15.5 | `title` string, `name` string \| number, `disabled` boolean | - | `header-extra` | - |
| `<hl-drawer>` | 0.15.5 | `show` boolean, `title` string, `description` string, `placement` string, `width` number, `closable` boolean, `maskClosable` boolean | `@update-show` | `footer` | - |
| `<hl-dropdown>` | 0.15.5 | `options` array, `trigger` string, `placement` string, `disabled` boolean, `showSearch` boolean, `width` number | `@select`, `@update-show` | - | - |
| `<hl-menu>` | 0.15.5 | `value` string \| number, `options` array, `collapsed` boolean, `expandedKeys` array | `@update-value`, `@update-expanded-keys` | - | - |
| `<hl-avatar-group>` | 0.15.5 | `options` array, `max` number, `size` string, `stacked` boolean, `tooltip` boolean | - | - | - |
| `<hl-button-group>` | 0.15.5 | - | - | - | - |
| `<hl-tile>` | 0.15.5 | `label` string, `selected` boolean, `disabled` boolean | `@click` | - | - |
| `<hl-swatch-tile>` | 0.15.5 | `value` string, `selected` boolean, `size` string, `shape` string, `transparent` boolean | `@select` | - | - |
| `<hl-input-group>` | 0.15.5 | `size` string | - | - | - |
| `<hl-input-group-label>` | 0.15.5 | `size` string | - | - | - |
| `<hl-section-footer>` | 0.15.5 | `divider` boolean, `size` string | - | - | - |
| `<hl-section-footer-item>` | 0.15.5 | `justify` string | - | - | - |
| `<hl-icon>` | 0.15.5 | `name` string, `size` number \| string, `color` string | - | - | - |
| `<hl-content-switcher>` | 0.15.5 | `value` string \| number \| boolean, `options` array, `size` string, `disabled` boolean, `onlyIcon` boolean | `@update-value` | - | - |
| `<hl-tag-group>` | 0.15.5 | `value` array, `closable` boolean, `canAddTag` boolean, `max` number, `size` string, `round` boolean, `color` string, `bordered` boolean, `truncate` boolean, `disabled` boolean | `@update-value`, `@tag-click` | - | - |
| `<hl-carousel>` | 0.15.5 | `items` array, `index` number, `autoPlay` boolean, `interval` number, `loop` boolean, `showArrow` boolean, `showDots` boolean, `dotType` string, `effect` string, `itemsPerView` number, `spaceBetweenItems` number, `size` string, `color` string | `@update-index` | - | - |
| `<hl-advance-filter>` | 4.2.9 | `data` object, `columns` array | `@update-data` | - | - |
| `<hl-code-editor>` | 0.15.5 | `value` string, `language` string, `readOnly` boolean, `hideGutters` boolean, `lineWrapping` boolean, `prettify` boolean, `resize` boolean, `size` string, `errors` array | `@update-value` | - | - |
| `<hl-builder-space>` | 0.15.5 | `margin` object, `padding` object, `marginReadonly` boolean, `paddingReadonly` boolean, `errorMessage` string | `@update-value` | - | - |
| `<hl-draggable-element>` | 0.15.5 | `itemId` string \| number, `group` string, `disabled` boolean, `bordered` boolean, `showHandler` boolean, `handlerPosition` string | `@drag-start`, `@drag-end`, `@drop`, `@move` | - | - |
| `<hl-sidebar-container>` | 3.4.1 | `collapsed` boolean, `position` string, `sidebarWidth` number, `overlay` boolean | `@update-collapsed` | `sidebar` | - |
| `<hl-header-lite>` | 0.15.5 | `title` string, `subtitle` string, `closable` boolean, `size` string | `@close` | `icons`, `extra`, `right` | - |
| `<hl-header-lite-item>` | 0.15.5 | `justify` string, `align` string, `size` string, `disabled` boolean | - | - | - |
| `<hl-form>` | 0.15.5 | `size` string, `inline` boolean, `disabled` boolean, `labelPlacement` string, `showFeedback` boolean, `showRequireMark` boolean, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | `@submit` | - | - |
| `<hl-menu-layout>` | 3.4.1 | `collapsed` boolean, `width` number, `collapsedWidth` number, `bordered` boolean, `showTrigger` boolean | `@update-collapsed` | `sider` | - |
| `<hl-icon-picker>` | 3.4.1 | `types` array, `defaultTab` string | `@select` | - | - |
| `<hl-table-drag-group>` | 3.4.1 | `options` array, `search` string, `disabled` boolean | `@reorder`, `@update-column-checked` | - | - |
| `<hl-status-tag>` | 0.15.5 | `status` string, `label` string, `tones` object, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | - | - | - |
| `<hl-empty-state>` | 0.15.5 | `icon` string, `title` string, `description` string, `actionLabel` string, `secondaryLabel` string, `tone` string, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | `@action`, `@secondary` | - | - |
| `<hl-error-state>` | 0.15.5 | `title` string, `description` string, `variant` string, `retryLabel` string, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | `@retry` | - | - |
| `<hl-loading-skeleton>` | 0.15.5 | `variant` string, `rows` number, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | - | - | - |
| `<hl-save-bar>` | 0.15.5 | `dirty` boolean, `saving` boolean, `message` string, `saveLabel` string, `discardLabel` string, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | `@save`, `@discard` | - | - |
| `<hl-setup-checklist>` | 0.15.5 | `title` string, `description` string, `steps` array, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | `@action` | - | - |
| `<hl-filter-tabs>` | 0.15.5 | `value` string \| number, `options` array, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | `@update-value` | - | - |
| `<hl-stat-tile>` | 0.15.5 | `label` string, `value` string \| number, `icon` string, `tone` string, `hint` string, `delta` string, `trend` string, `loading` boolean, `padding` string, `paddingInline` string, `paddingBlock` string, `width` string, `maxWidth` string, `background` string, `border` string, `radius` string, `elevation` string, `hideOn` string, `dir` string | - | - | - |

<!-- tag-catalogue:end -->

## Example

`examples/intake-page` is a full custom page: an intake form (`/`) with `hl-section`, `hl-grid`, `hl-form-item`, `hl-input`, `hl-select`, `hl-date-picker`, `hl-input-phone` and `hl-button`, and a list (`/today`) with `hl-data-table`, `hl-tabs` and `hl-avatar`. A small stand-in backend in `server/` answers `POST /auth/sso` and `/api/*` from the Vite dev and preview servers, so `auth.signIn()` and `auth.fetch()` run same-origin exactly as against a deployed app. Routes under `/scenarios/` break the rules on purpose for the host's integration suite (unknown tag and unsafe URLs; node flood and oversize message), and `HIGHRISE_FAKE_CONTRACT_VERSION=9.0.0 vite build` builds a worker that announces an unsupported contract.

```bash
npm run example:install                  # npm pack this repo and install the tarball into the example
cd examples/intake-page
npm run dev                              # http://localhost:5173/__sdk/sandbox, for a host to load
npm run typecheck && npm test            # vue-tsc, and node --test for the stand-in backend
```

The example installs the SDK from the packed tarball, not from source, so it runs what would be published. The host repo's integration suite (`highrise-remote-host`, `playground/e2e`) renders it with real HighRise. Releases are published to public npm (`publishConfig` pins `https://registry.npmjs.org/` with public access), the same way as `@gohighlevel/marketplace-cli`: plain semver versions on the `latest` tag, a `vX.Y.Z` git tag and a GitHub Release for each. `prepublishOnly` runs lint, typecheck and the tests, and `prepack` builds, so `npm publish` always ships a fresh, checked build. Versions up to `0.1.0-next.5` were pre-releases on GitHub Packages only.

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
