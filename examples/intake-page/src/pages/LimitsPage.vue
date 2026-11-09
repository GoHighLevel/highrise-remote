<template>
  <hl-section title="Scenario: limits">
    <hl-stack direction="horizontal" :gap="8">
      <hl-button @click="flood">Flood nodes</hl-button>
      <hl-button @click="oversize">Send an oversize message</hl-button>
    </hl-stack>
    <hl-stack v-if="count" direction="vertical" :gap="0">
      <hl-text v-for="n in count" :key="n">Row {{ n }}</hl-text>
    </hl-stack>
    <hl-text v-if="big">{{ big }}</hl-text>
  </hl-section>
</template>

<script setup lang="ts">
import { ref } from 'vue'

/** Above the host's default tree cap (2,500 nodes): each row is an element plus a text node. */
const FLOOD_ROWS = 3_000
/** Above the host's default message cap (512 KB). */
const OVERSIZE_CHARACTERS = 600_000

const count = ref(0)
const big = ref('')

function flood() {
  count.value = FLOOD_ROWS
}

function oversize() {
  big.value = 'x'.repeat(OVERSIZE_CHARACTERS)
}
</script>
