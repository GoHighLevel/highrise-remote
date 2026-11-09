<template>
  <hl-section title="New patient" description="Saved to the clinic's own backend">
    <hl-grid :columns="2" :gap="16">
      <hl-form-item label="Full name" :required="true">
        <hl-input :value="name" placeholder="Ada Lovelace" @update-value="name = $event.detail" />
      </hl-form-item>
      <hl-form-item label="Visit type">
        <hl-select :value="visitType" :options="visitTypes" @update-value="visitType = $event.detail" />
      </hl-form-item>
      <hl-form-item label="Date of birth">
        <hl-date-picker :value="birthDate" :clearable="true" @update-value="birthDate = $event.detail ?? ''" />
      </hl-form-item>
      <hl-form-item label="Phone">
        <hl-input-phone :value="phone" country-code="US" @update-value="phone = $event.detail" />
      </hl-form-item>
    </hl-grid>
    <hl-alert v-if="error" type="error" :title="error" />

    <hl-stack slot="footer" direction="horizontal" :gap="8">
      <hl-button variant="primary" :loading="saving" :disabled="!name" @click="save">Save intake</hl-button>
      <hl-button @click="openToday">See today</hl-button>
      <hl-text v-if="savedId">Saved as {{ savedId }}</hl-text>
    </hl-stack>
  </hl-section>
</template>

<script setup lang="ts">
import { auth, navigation } from '@gohighlevel/highrise-remote/vue'
import { ref } from 'vue'

const visitTypes = [
  { label: 'First visit', value: 'first' },
  { label: 'Follow-up', value: 'follow-up' },
]
const name = ref('')
const visitType = ref('first')
const birthDate = ref('')
const phone = ref('')
const saving = ref(false)
const savedId = ref('')
const error = ref('')

async function save() {
  saving.value = true
  error.value = ''
  try {
    const response = await auth.fetch('/api/intake', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.value, visitType: visitType.value, birthDate: birthDate.value, phone: phone.value }),
    })
    if (!response.ok) throw new Error(`Could not save the intake (${response.status})`)
    savedId.value = ((await response.json()) as { id: string }).id
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : String(reason)
  } finally {
    saving.value = false
  }
}

function openToday() {
  void navigation.push('/today')
}
</script>
