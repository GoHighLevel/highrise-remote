<template>
  <!-- Mirrors the App Studio "Component gallery" app: how an LLM-written page uses each tag, for visual checks. -->
  <hl-stack direction="vertical" :gap="16">
    <hl-page-header title="Component gallery" description="Every component with sample data">
      <hl-button slot="actions" variant="secondary">Export</hl-button>
      <hl-button slot="actions" variant="primary">New quote</hl-button>
    </hl-page-header>

    <hl-section title="Layout" description="Cards, accordion, breadcrumb">
      <hl-stack direction="vertical" :gap="16">
        <hl-card>
          <hl-text slot="header" weight="semibold">Card header</hl-text>
          <hl-text>Card body content.</hl-text>
          <hl-button slot="footer" variant="secondary">Cancel</hl-button>
          <hl-button slot="footer" variant="primary">Save</hl-button>
        </hl-card>
        <hl-breadcrumb :items="crumbs" @item-click="crumb = $event.detail.label" />
        <hl-text data-testid="crumb">Breadcrumb clicked: {{ crumb }}</hl-text>
        <hl-accordion :expandedNames="['one']">
          <hl-accordion-item title="First" name="one"><hl-text>First body</hl-text></hl-accordion-item>
          <hl-accordion-item title="Second" name="two"><hl-text>Second body</hl-text></hl-accordion-item>
        </hl-accordion>
      </hl-stack>
    </hl-section>

    <hl-section title="Text and actions" description="Menu, tooltip, popover, ellipsis">
      <hl-stack direction="vertical" :gap="16">
        <hl-menu :value="menuValue" :options="menuOptions" @update-value="menuValue = $event.detail" />
        <hl-text>Menu selected: {{ menuValue }}</hl-text>
        <hl-tooltip content="Tooltip text"><hl-button>Hover for a tooltip</hl-button></hl-tooltip>
        <hl-popover trigger="click"><hl-button>Open popover</hl-button><hl-text slot="content">Popover content</hl-text></hl-popover>
        <hl-ellipsis :lineClamp="1">
          <hl-text>{{ longText }}</hl-text>
        </hl-ellipsis>
      </hl-stack>
    </hl-section>

    <hl-section title="Display" description="Statistics, tags, badges, avatars, timeline">
      <hl-stack direction="vertical" :gap="16">
        <hl-grid :columns="4" :gap="16">
          <hl-statistic title="Quotes created" :value="34" trendTitle="Last 30 days" />
          <hl-statistic title="Awaiting reply" :value="9" trendTitle="Last 30 days" />
          <hl-statistic title="Accepted" :value="12" trendTitle="Last 30 days" />
          <hl-statistic title="Accepted value" value="$48,200" trendTitle="Last 30 days" />
        </hl-grid>
        <hl-stack direction="horizontal" :gap="8">
          <hl-tag>default</hl-tag><hl-tag color="success">success</hl-tag><hl-tag color="warning">warning</hl-tag><hl-tag color="error">error</hl-tag>
        </hl-stack>
        <hl-stack direction="horizontal" :gap="16">
          <hl-badge :value="12"><hl-button>Inbox</hl-button></hl-badge>
          <hl-badge :dot="true"><hl-button>Dot</hl-button></hl-badge>
        </hl-stack>
        <hl-stack direction="horizontal" :gap="8">
          <hl-avatar name="Dana Whitfield" /><hl-avatar name="Marcus Lee" />
          <hl-avatar-group :options="[{ name: 'Dana Whitfield' }, { name: 'Marcus Lee' }, { name: 'Priya Raman' }]" />
        </hl-stack>
        <hl-timeline>
          <hl-timeline-item header="Quote created" content="Draft saved for Dana Whitfield" footer="12 Nov, 9:14" />
          <hl-timeline-item header="Sent to client" content="Shared by email" footer="12 Nov, 10:02" />
          <hl-timeline-item header="Accepted" content="Client approved the quotation" footer="13 Nov, 8:40" />
        </hl-timeline>
        <hl-empty description="No quotes yet. Create the first one." />
        <hl-stack direction="horizontal" :gap="16"><hl-spin size="small" /><hl-spin size="medium" /><hl-spin size="large" /></hl-stack>
      </hl-stack>
    </hl-section>

    <hl-section title="Forms" description="Each field in an hl-form-item">
      <hl-grid :columns="4" :gap="16">
        <hl-form-item label="Client name"><hl-input :value="name" ariaLabel="Client name" ariaDescribedby="client-hint" testId="client-name" @update-value="name = $event.detail" /></hl-form-item>
        <hl-text elementId="client-hint" size="sm">As it appears on the quote.</hl-text>
        <hl-form-item label="Verification code"><hl-input-otp :fields="6" /></hl-form-item>
        <hl-form-item label="Advanced select"><hl-advanced-select :value="'a'" :options="options" placeholder="Pick one" /></hl-form-item>
        <hl-form-item label="Tree select"><hl-tree-select :options="tree" placeholder="Pick a node" /></hl-form-item>
        <hl-form-item label="Billing"><hl-radio-group :value="'a'" :options="options" /></hl-form-item>
        <hl-form-item label="Channels">
          <hl-toggle-group>
            <hl-toggle :value="true" label="Email" /><hl-toggle :value="false" label="SMS" /><hl-toggle :value="false" label="Phone" />
          </hl-toggle-group>
        </hl-form-item>
        <hl-form-item label="Add-ons"><hl-checkbox-group :value="['a']" :options="options" /></hl-form-item>
        <hl-form-item label="Discount"><hl-slider :value="20" :min="0" :max="50" /></hl-form-item>
      </hl-grid>
      <hl-grid :columns="3" :gap="16">
        <hl-checkbox-card title="Starter" description="One service" value="s" :checked="false" />
        <hl-checkbox-card title="Growth" description="Three services" value="g" :checked="true" />
        <hl-checkbox-card title="Scale" description="Priority delivery" value="x" :checked="false" />
      </hl-grid>
    </hl-section>

    <hl-section title="Data" description="Table with status tags and pagination">
      <hl-stack direction="vertical" :gap="12">
        <hl-text data-testid="row">Selected row: {{ selected }}</hl-text>
        <hl-data-table ariaLabel="Quotes" :columns="columns" :data="pageRows" @row-click="selected = JSON.stringify($event.detail)" />
        <hl-pagination :page="page" :pageCount="3" :itemCount="25" :perPage="10" :showPerPage="true" @update-page="page = $event.detail" />
      </hl-stack>
    </hl-section>

    <hl-section title="Look kit" description="Host-drawn CRM blocks">
      <hl-stack direction="vertical" :gap="16">
        <hl-filter-tabs :value="filter" :options="filterOptions" @update-value="filter = $event.detail" />
        <hl-stack direction="horizontal" :gap="8">
          <hl-status-tag status="accepted" /><hl-status-tag status="in_progress" /><hl-status-tag status="rejected" /><hl-status-tag status="sent" />
          <hl-status-tag status="qualified" label="Hot lead" :tones="{ qualified: 'warning' }" />
        </hl-stack>
        <hl-grid :columns="3" :gap="12">
          <hl-stat-tile label="Quotes sent" :value="34" icon="send" delta="+12%" trend="up" hint="vs last month" />
          <hl-stat-tile label="Accepted value" value="$48,200" icon="chart" tone="success" delta="-3%" trend="down" hint="vs last month" />
          <hl-stat-tile label="Awaiting reply" :loading="true" />
        </hl-grid>
        <hl-empty-state icon="file" title="No quotes yet" description="Create a quote to send it to a client." actionLabel="New quote" secondaryLabel="Import" @action="kitEvent = 'empty action'" />
        <hl-error-state title="Could not load quotes" description="Check your connection and try again." @retry="kitEvent = 'retry'" />
        <hl-error-state variant="banner" title="Sync paused" description="Reconnect your calendar to keep slots up to date." retryLabel="Reconnect" />
        <hl-loading-skeleton variant="table" :rows="3" />
        <hl-loading-skeleton variant="cards" :rows="3" />
        <hl-setup-checklist title="Get set up" description="Three steps before you send your first quote." :steps="setupSteps" @action="kitEvent = `step ${$event.detail.id}`" />
        <hl-text data-testid="kit-event">Last kit event: {{ kitEvent }}</hl-text>
        <hl-save-bar :dirty="true" saveLabel="Save changes" @save="kitEvent = 'save'" @discard="kitEvent = 'discard'" />
      </hl-stack>
    </hl-section>

    <hl-section title="More HighRise" description="Contract 1.1 components">
      <hl-stack direction="vertical" :gap="16">
        <hl-stack direction="horizontal" :gap="8"><hl-icon name="check" ariaLabel="Done" :size="20" /><hl-icon name="calendar" ariaLabel="Scheduled" :size="20" /><hl-icon name="trash" ariaLabel="Deleted" :size="20" color="#d92d20" /></hl-stack>
        <hl-content-switcher :value="period" :options="periodOptions" @update-value="period = $event.detail" />
        <hl-text>Period: {{ period }}</hl-text>
        <hl-tag-group :value="tags" :closable="true" @update-value="tags = $event.detail" />
        <hl-header-lite title="Quote Q-104" subtitle="Dana Whitfield" :closable="true" />
        <hl-form :inline="true" @submit="kitEvent = 'form submit'">
          <hl-form-item label="Search"><hl-input ariaLabel="Search quotes" :value="search" placeholder="Client or quote number" @update-value="search = $event.detail" /></hl-form-item>
        </hl-form>
        <hl-code-editor :value="code" language="json" @update-value="code = $event.detail" />
        <hl-carousel :items="slides" :showDots="true" />
        <hl-stack direction="horizontal" :gap="8">
          <hl-draggable-element v-for="card in cards" :key="card" :itemId="card" group="cards" @drop="moveCard($event.detail)"><hl-text>{{ card }}</hl-text></hl-draggable-element>
        </hl-stack>
        <hl-table-drag-group :options="columnOptions" search="" />
        <hl-icon-picker :types="['icons', 'emojis']" @select="picked = $event.detail.value" />
        <hl-text>Picked: {{ picked }}</hl-text>
        <hl-builder-space :margin="{ top: '8px', bottom: '8px' }" :padding="{ left: '12px', right: '12px' }" />
        <hl-advance-filter :data="filterData" :columns="filterColumns" @update-data="filterData = $event.detail" />
      </hl-stack>
    </hl-section>

    <hl-section title="Sizes and links" description="Size words, links, section footer">
      <hl-stack direction="vertical" :gap="12">
        <hl-stack direction="horizontal" :gap="12">
          <hl-text size="small" data-testid="text-small">Small text</hl-text>
          <hl-text size="medium" data-testid="text-medium">Medium text</hl-text>
          <hl-text size="large" data-testid="text-large">Large text</hl-text>
        </hl-stack>
        <hl-stack direction="horizontal" :gap="12">
          <hl-button size="small">Small button</hl-button>
          <hl-button size="medium">Medium button</hl-button>
          <hl-button size="large">Large button</hl-button>
        </hl-stack>
        <hl-link href="https://example.com/help" label="Read the help article" />
      </hl-stack>
      <hl-stack slot="footer" direction="horizontal" :gap="8">
        <hl-button variant="secondary">Cancel</hl-button>
        <hl-button variant="primary">Save section</hl-button>
      </hl-stack>
    </hl-section>

    <hl-section title="Overlays" description="Modal and drawer">
      <hl-stack direction="horizontal" :gap="8">
        <hl-button variant="primary" @click="modalOpen = true">Open modal</hl-button>
        <hl-text data-testid="modal-state">Modal open: {{ modalOpen }}</hl-text>
        <hl-button data-testid="open-ref-modal" @click="openRefModal">Open ref modal</hl-button>
        <!-- remote-dom #742: modal.value.open() must resolve to the host's return value, not undefined. -->
        <hl-text data-testid="ref-modal-result">open() returned: {{ refModalResult }}</hl-text>
      </hl-stack>
      <!-- v-show writes style.display in the worker; it must not stop the app mounting, and the host hides the element. -->
      <hl-stack direction="horizontal" :gap="8">
        <hl-button @click="detailsShown = !detailsShown">Toggle details</hl-button>
        <hl-text v-show="detailsShown" :style="{ color: 'red' }" class="ignored">Details are visible</hl-text>
      </hl-stack>
      <hl-modal :show="modalOpen" title="Confirm quote" @update-show="modalOpen = $event.detail">
        <hl-text>Send this quote to the client?</hl-text>
        <hl-button slot="footer" @click="modalOpen = false">Cancel</hl-button>
        <hl-button slot="footer" variant="primary" @click="modalOpen = false">Confirm</hl-button>
      </hl-modal>
      <hl-modal ref="refModal" title="Ref modal"><hl-text>Opened through modal.value.open()</hl-text></hl-modal>
    </hl-section>
  </hl-stack>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

const crumbs = [{ label: 'Home' }, { label: 'Quotes' }, { label: 'Gallery' }]
const crumb = ref('none')
const menuOptions = [
  { key: 'overview', label: 'Overview' },
  { key: 'quotes', label: 'Quotes' },
  { key: 'settings', label: 'Settings' },
]
const menuValue = ref('overview')
const longText =
  'This is deliberately long sample text used to show how the ellipsis component trims a paragraph to a fixed number of lines so a row or a tile keeps a predictable height in a dense CRM screen. It keeps going so that two lines are not enough for it on any normal screen width, which proves the clamp is applied.'
const options = [
  { label: 'Monthly', value: 'a' },
  { label: 'Quarterly', value: 'b' },
  { label: 'Yearly', value: 'c' },
]
const tree = [{ label: 'Sales', key: 's', children: [{ label: 'Quotes', key: 'q' }] }]
const name = ref('Dana Whitfield')
const columns = [
  { key: 'client', title: 'Client' },
  { key: 'owner', title: 'Owner' },
  { key: 'total', title: 'Total', type: 'currency' },
  { key: 'status', title: 'Status', type: 'tag' },
]
const statuses = ['Draft', 'Sent', 'Accepted', 'Rejected']
const rows = Array.from({ length: 25 }, (_, i) => ({ number: `Q-${100 + i}`, client: `Client ${i + 1}`, owner: 'Priya Raman', total: 4000 + i * 25, status: statuses[i % 4] }))
const page = ref(1)
const pageRows = computed(() => rows.slice((page.value - 1) * 10, page.value * 10))
const selected = ref('none')
const modalOpen = ref(false)
const detailsShown = ref(false)
const refModal = ref<{ open(): Promise<unknown> } | null>(null)
const refModalResult = ref('not called')
async function openRefModal() {
  refModalResult.value = String(await refModal.value?.open())
}
const filter = ref('all')
const filterOptions = [
  { value: 'all', label: 'All', count: 25 },
  { value: 'draft', label: 'Draft', count: 7 },
  { value: 'sent', label: 'Sent', count: 9 },
]
const setupSteps = [
  { id: 'brand', title: 'Add your logo', description: 'Shown on every quote.', done: true },
  { id: 'services', title: 'Add your services', description: 'Pick from them when you build a quote.', actionLabel: 'Add services' },
  { id: 'send', title: 'Send your first quote', actionLabel: 'New quote' },
]
const kitEvent = ref('none')
const period = ref('week')
const periodOptions = [
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
]
const tags = ref(['vip', 'renewal'])
const search = ref('')
const code = ref('{\n  "currency": "USD"\n}')
const slides = [
  { key: 'one', src: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=800', alt: 'Office' },
  { key: 'two', src: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=800', alt: 'Meeting room' },
]
const cards = ref(['Draft', 'Sent', 'Accepted'])
function moveCard({ itemId, targetId }: { itemId: string; targetId: string }) {
  const list = cards.value.filter(card => card !== itemId)
  list.splice(list.indexOf(targetId), 0, itemId)
  cards.value = list
}
const columnOptions = [
  { value: 'client', label: 'Client', checked: true, frozen: true },
  { value: 'owner', label: 'Owner', checked: true },
  { value: 'total', label: 'Total', checked: false },
]
const picked = ref('nothing')
const filterData = ref({ condition: 'AND', rules: [{ condition: 'AND', rules: [{ field: 'client', operator: 'contains', value: 'Dana' }] }] })
const filterColumns = [
  { value: 'client', label: 'Client', columnType: 'string' },
  { value: 'total', label: 'Total', columnType: 'number' },
]
</script>
