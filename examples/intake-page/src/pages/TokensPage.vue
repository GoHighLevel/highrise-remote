<template>
  <!-- Layout tokens (contract 1.2): every token once, for visual checks. No CSS: the host maps each name to theme variables. -->
  <hl-stack direction="vertical" gap="lg">
    <hl-page-header title="Layout tokens" description="Spacing, surfaces, borders, widths and text tones from the CRM theme" />

    <hl-section title="Spacing" description="padding: none xs sm md lg xl">
      <hl-stack direction="horizontal" gap="sm">
        <hl-stack v-for="size in spaces" :key="size" padding="none" background="muted" radius="sm">
          <hl-stack :padding="size" background="brand" radius="sm"><hl-text size="sm">{{ size }}</hl-text></hl-stack>
        </hl-stack>
      </hl-stack>
    </hl-section>

    <hl-section title="Surfaces and tones" description="background with its readable ink; text tones on the default surface">
      <hl-grid :columns="{ mobile: 1, desktop: 4 }" gap="md">
        <hl-stack v-for="surface in surfaces" :key="surface" :background="surface" padding="md" radius="md" border="default">
          <hl-text weight="semibold">{{ surface }}</hl-text>
          <hl-text tone="muted">muted text falls back when unreadable</hl-text>
        </hl-stack>
      </hl-grid>
      <hl-stack direction="horizontal" gap="md" padding="md">
        <hl-text v-for="tone in tones" :key="tone" :tone="tone">{{ tone }}</hl-text>
      </hl-stack>
    </hl-section>

    <hl-section title="Borders, radius and elevation">
      <hl-stack direction="horizontal" gap="md" align="center">
        <hl-stack padding="md" border="default" radius="sm"><hl-text>border default, radius sm</hl-text></hl-stack>
        <hl-stack padding="md" border="strong" radius="lg"><hl-text>border strong, radius lg</hl-text></hl-stack>
        <hl-stack padding="md" elevation="sm" radius="md" background="default"><hl-text>elevation sm</hl-text></hl-stack>
        <hl-stack padding="md" elevation="md" radius="md" background="default"><hl-text>elevation md</hl-text></hl-stack>
        <hl-stack padding="md" background="brand" radius="full"><hl-text>radius full</hl-text></hl-stack>
      </hl-stack>
    </hl-section>

    <hl-section title="Width and alignment">
      <hl-stack direction="vertical" gap="sm">
        <hl-stack v-for="width in widths" :key="width" :width="width" background="subdued" padding="sm" border="default" radius="sm">
          <hl-text size="sm">width {{ width }}</hl-text>
        </hl-stack>
        <hl-stack maxWidth="narrow" background="subdued" padding="sm" border="default" radius="sm"><hl-text size="sm">maxWidth narrow (480 px)</hl-text></hl-stack>
        <hl-stack direction="horizontal" justify="between" padding="sm" border="default" radius="sm">
          <hl-text>justify between: start</hl-text>
          <hl-text>end</hl-text>
        </hl-stack>
      </hl-stack>
    </hl-section>

    <hl-grid :columns="2" gap="md">
      <hl-card padding="sm" title="Card, padding sm"><hl-text>Inset 8 px</hl-text></hl-card>
      <hl-card padding="xl" background="subdued" elevation="sm" title="Card, padding xl, subdued"><hl-text>Inset 24 px</hl-text></hl-card>
    </hl-grid>

    <hl-section title="Responsive" description="Breakpoints measured on the app area: mobile, tablet, desktop, wide">
      <hl-grid :columns="{ mobile: 1, tablet: 2, desktop: 3, wide: 4 }" gap="sm">
        <hl-stack v-for="n in 4" :key="n" padding="sm" border="default" radius="sm"><hl-text size="sm">Column {{ n }}</hl-text></hl-stack>
      </hl-grid>
      <hl-text hideOn="mobile">Hidden on mobile</hl-text>
      <hl-text hideOn="wide">Hidden on wide</hl-text>
    </hl-section>

    <hl-section title="Direction" description="dir on one block; arrows and chevrons mirror in right-to-left">
      <hl-stack dir="rtl" direction="horizontal" gap="sm" padding="sm" border="default" radius="sm">
        <hl-icon name="chevron-right" />
        <hl-text>Right-to-left block</hl-text>
        <hl-icon name="check" />
      </hl-stack>
    </hl-section>

    <hl-section title="Reserved names" description="style and class are dropped by the host today; v-show still works">
      <hl-text v-show="visible" style="color: red; position: fixed" class="danger">Visible, but never red or fixed</hl-text>
      <hl-button size="sm" @click="visible = !visible">Toggle with v-show</hl-button>
      <hl-text>v-show state: {{ visible ? "shown" : "hidden" }}</hl-text>
    </hl-section>
  </hl-stack>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const spaces = ['none', 'xs', 'sm', 'md', 'lg', 'xl'] as const
const surfaces = ['default', 'subdued', 'muted', 'brand', 'success', 'warning', 'critical'] as const
const tones = ['default', 'subdued', 'muted', 'brand', 'success', 'warning', 'critical'] as const
const widths = ['full', 'half', 'third', 'quarter'] as const
const visible = ref(true)
</script>
