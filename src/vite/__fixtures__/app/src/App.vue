<template>
  <hl-stack direction="vertical" :gap="8">
    <hl-button variant="primary" @click="count++">Clicked {{ count }}</hl-button>
    <hl-future-tag />
  </hl-stack>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
</script>

<style>
.ignored {
  color: red;
}
</style>
