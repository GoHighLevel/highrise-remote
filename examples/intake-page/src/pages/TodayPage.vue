<template>
  <hl-section title="Today's appointments">
    <hl-tabs :value="filter" :items="filters" @update-value="filter = $event.detail" />
    <hl-alert v-if="error" type="error" :title="error" />
    <hl-skeleton v-else-if="loading" :rows="3" />
    <hl-data-table v-else :columns="columns" :data="visibleRows" />
    <hl-stack direction="horizontal" :gap="8">
      <hl-avatar v-for="row in visibleRows" :key="row.id" :name="row.name" size="sm" />
    </hl-stack>
  </hl-section>
  <hl-section title="From the CRM">
    <hl-stack direction="horizontal" :gap="8" align="center">
      <hl-button @click="whoAmI">Who am I?</hl-button>
      <hl-text v-if="me">Signed in as {{ me }}</hl-text>
    </hl-stack>
  </hl-section>
</template>

<script setup lang="ts">
import { appUtils, auth } from '@gohighlevel/highrise-remote/vue'
import { computed, onMounted, ref } from 'vue'

interface Appointment {
  id: string
  name: string
  time: string
  status: string
}

const columns = [
  { key: 'name', title: 'Patient' },
  { key: 'time', title: 'Time' },
  { key: 'status', title: 'Status', type: 'tag' },
]
const filters = [
  { value: 'all', label: 'All' },
  { value: 'checked-in', label: 'Checked in' },
]
const filter = ref('all')
const rows = ref<Appointment[]>([])
const loading = ref(true)
const error = ref('')
const me = ref('')
const visibleRows = computed(() => (filter.value === 'all' ? rows.value : rows.value.filter((row) => row.status === 'Checked in')))

onMounted(async () => {
  try {
    await auth.signIn()
    const response = await auth.fetch('/api/appointments')
    if (!response.ok) throw new Error(`Could not load appointments (${response.status})`)
    rows.value = (await response.json()) as Appointment[]
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason)
  } finally {
    loading.value = false
  }
})

async function whoAmI() {
  try {
    const [user, company] = await Promise.all([appUtils.getCurrentUser(), appUtils.getCompany()])
    me.value = `${user?.name ?? 'unknown'} at ${company?.name ?? 'unknown'}`
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason)
  }
}
</script>
