<template>
  <!-- Every contract tag once, for the integration suite: each renders as HighRise, or the host drops and reports it. -->
  <hl-stack direction="vertical" :gap="12">
    <hl-section title="Kitchen sink" description="Every remote tag once">
      <hl-text>Unsupported here: {{ unsupported.join(', ') || 'none' }}</hl-text>
      <hl-stack direction="horizontal" :gap="8">
        <hl-button variant="primary" @click="notify">Notify</hl-button>
        <hl-button @click="loadingBar">Loading bar</hl-button>
      </hl-stack>
      <hl-text>Services: {{ serviceLog.join(' | ') || 'none yet' }}</hl-text>
    </hl-section>

    <hl-grid :minColumnWidth="280" :gap="12">
      <hl-card title="Card"><hl-text>Card body</hl-text></hl-card>
      <hl-page-header title="Page header" description="Description" />
      <hl-tag color="success">Tag</hl-tag>
      <hl-alert type="info" title="Alert" />
      <hl-skeleton :rows="2" />
      <hl-empty description="Empty" />
      <hl-spin size="small" />
      <hl-link href="https://example.com" label="Link" />
      <hl-divider />
      <hl-avatar name="Ada Lovelace" />
      <hl-modal :show="false" title="Modal"><hl-text>Modal body</hl-text></hl-modal>
      <hl-data-table :columns="columns" :data="rows" :striped="true" />

      <hl-form-item label="Input"><hl-input :value="text" type="text" :clearable="true" @update-value="text = $event.detail" /></hl-form-item>
      <hl-select :value="selectValue" :options="options" @update-value="selectValue = $event.detail" />
      <hl-date-picker type="daterange" :value="['2026-11-01', '2026-11-07']" />
      <hl-input-phone value="+15555550100" countryCode="US" />
      <hl-tabs value="a" :items="[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]" />
      <hl-checkbox :checked="checked" label="Checkbox" @update-checked="checked = $event.detail" />
      <hl-checkbox-group :value="['a']" :options="options" label="Checkbox group" />
      <hl-checkbox-card title="Checkbox card" description="Card" value="card" :checked="true" />
      <hl-radio-group value="a" :options="options" label="Radio group" />
      <hl-toggle :value="true" label="Toggle" />
      <hl-toggle-group><hl-toggle :value="false" label="In group" /></hl-toggle-group>
      <hl-input-number :value="3" :min="0" :max="10" />
      <hl-slider :value="[20, 60]" :range="true" />
      <hl-input-tag :value="['one', 'two']" />
      <hl-input-otp :fields="4" />
      <hl-time-picker value="09:30" />
      <hl-date-time-picker value="2026-11-04T09:30" />
      <hl-advanced-select value="a" :options="options" placeholder="Advanced select" />
      <hl-tree-select :options="[{ label: 'Root', key: 'r', children: [{ label: 'Leaf', key: 'l' }] }]" placeholder="Tree select" />
      <hl-color-picker value="#1d4ed8" type="swatch" />

      <hl-badge :value="5" />
      <hl-statistic title="Statistic" :value="1200" />
      <hl-progress :percentage="40" label="Progress" />
      <hl-progress-inline :percentage="60" type="donut" />
      <hl-progress-steps :steps="[{ title: 'One', status: 'complete' }, { title: 'Two', status: 'current' }]" />
      <hl-timeline><hl-timeline-item header="Timeline item" content="Content" /></hl-timeline>
      <hl-tooltip content="Tooltip text"><hl-button>Tooltip trigger</hl-button></hl-tooltip>
      <hl-popover trigger="click"><hl-button>Popover trigger</hl-button><hl-text slot="content">Popover content</hl-text></hl-popover>
      <hl-ellipsis :lineClamp="1"><hl-text>Ellipsis text that is long enough to be cut</hl-text></hl-ellipsis>
      <hl-breadcrumb :items="[{ label: 'Home' }, { label: 'Kitchen sink' }]" />
      <hl-pagination :page="1" :pageCount="5" />
      <hl-accordion :expandedNames="['one']"><hl-accordion-item title="Accordion item" name="one"><hl-text>Accordion body</hl-text></hl-accordion-item></hl-accordion>
      <hl-drawer :show="false" title="Drawer"><hl-text>Drawer body</hl-text></hl-drawer>
      <hl-dropdown :options="[{ key: 'edit', label: 'Edit' }]"><hl-button>Dropdown trigger</hl-button></hl-dropdown>
      <hl-menu value="a" :options="[{ key: 'a', label: 'Menu A' }, { key: 'b', label: 'Menu B' }]" />
      <hl-avatar-group :options="[{ name: 'Ada' }, { name: 'Grace' }]" />
      <hl-button-group><hl-button>One</hl-button><hl-button>Two</hl-button></hl-button-group>
      <hl-tile label="Tile" />
      <hl-swatch-tile value="#16a34a" />
      <hl-input-group><hl-input-group-label>https://</hl-input-group-label><hl-input value="example.com" /></hl-input-group>
      <hl-section-footer><hl-section-footer-item justify="end"><hl-button>Footer action</hl-button></hl-section-footer-item></hl-section-footer>
      <!-- Contract 1.1. -->
      <hl-icon name="check" />
      <hl-content-switcher value="a" :options="options" />
      <hl-tag-group :value="tagValues" />
      <hl-carousel :items="slides" />
      <hl-advance-filter :data="filterData" :columns="filterColumns" />
      <hl-code-editor value="{}" language="json" />
      <hl-builder-space :margin="spacing" :padding="spacing" />
      <hl-draggable-element itemId="one" group="sink"><hl-text>Draggable</hl-text></hl-draggable-element>
      <hl-sidebar-container><hl-text slot="sidebar">Sidebar</hl-text><hl-text>Sidebar main</hl-text></hl-sidebar-container>
      <hl-header-lite title="Header lite" />
      <hl-header-lite-item justify="end"><hl-text>Header item</hl-text></hl-header-lite-item>
      <hl-form><hl-form-item label="Form field"><hl-input value="Form" /></hl-form-item></hl-form>
      <hl-menu-layout><hl-menu slot="sider" value="a" :options="[{ key: 'a', label: 'Layout menu' }]" /><hl-text>Layout content</hl-text></hl-menu-layout>
      <hl-icon-picker :types="['emojis']" />
      <hl-table-drag-group :options="columnOptions" />
      <hl-status-tag status="paid" />
      <hl-empty-state title="Empty state" />
      <hl-error-state title="Error state" />
      <hl-loading-skeleton variant="list" :rows="2" />
      <hl-save-bar :dirty="true" />
      <hl-setup-checklist title="Setup" :steps="[{ id: 's1', title: 'Step one' }]" />
      <hl-filter-tabs value="all" :options="[{ value: 'all', label: 'All' }]" />
      <hl-stat-tile label="Stat tile" :value="3" />
    </hl-grid>
  </hl-stack>
</template>

<script setup lang="ts">
import { REMOTE_TAGS, host, ui } from '@gohighlevel/highrise-remote/vue'
import { ref } from 'vue'

// Constants, not inline literals: an inline array is a new value on every render, which re-renders the HighRise
// component (HighRise 0.15.5's HLDataTable throws when its data changes while it is still mounting).
const columns = [{ key: 'name', title: 'Name' }]
const rows = [{ id: 'r1', name: 'Row' }]
const options = [
  { label: 'Option A', value: 'a' },
  { label: 'Option B', value: 'b' },
]
const tagValues = ['vip', 'renewal']
const slides = [{ key: 'one', src: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=400', alt: 'Office' }]
const filterData = { condition: 'AND', rules: [{ condition: 'AND', rules: [{ field: 'name', operator: 'contains', value: 'Row' }] }] }
const filterColumns = [{ value: 'name', label: 'Name', columnType: 'string' }]
const spacing = { top: '8px' }
const columnOptions = [{ value: 'name', label: 'Name', checked: true }]
const text = ref('Text')
const selectValue = ref('a')
const checked = ref(true)
const unsupported = REMOTE_TAGS.filter((tag) => !host.supports(tag))
const serviceLog = ref<string[]>([])

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

async function notify() {
  try {
    const shown = await ui.notify({ type: 'success', title: 'Kitchen sink notification', description: 'From the guest' })
    serviceLog.value.push(`notify ${shown}`)
  } catch (error) {
    serviceLog.value.push(`notify failed: ${messageOf(error)}`)
  }
}

async function loadingBar() {
  try {
    const started = await ui.loadingBar.start()
    const finished = await ui.loadingBar.finish()
    serviceLog.value.push(`loading bar ${started && finished}`)
  } catch (error) {
    serviceLog.value.push(`loading bar failed: ${messageOf(error)}`)
  }
}
</script>
