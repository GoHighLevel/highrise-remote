<template>
  <hl-stack direction="vertical" :gap="16">
    <hl-page-header title="Clinic intake" :description="description" />
    <hl-tabs :value="activeTab" :items="tabs" @update-value="openTab" />
    <RouterView />
  </hl-stack>
</template>

<script setup lang="ts">
import { context } from '@gohighlevel/highrise-remote/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const tabs = [
  { value: '/', label: 'Intake' },
  { value: '/today', label: 'Today' },
]
const route = useRoute()
const router = useRouter()
const activeTab = computed(() => (tabs.some((tab) => tab.value === route.path) ? route.path : ''))
// Shows the live CRM context: the suite patches contactId from the host and expects this text to follow.
const description = computed(() => `Contact: ${context.value?.contactId ?? 'none'}`)

function openTab(event: CustomEvent<string>) {
  void router.push(event.detail)
}
</script>
