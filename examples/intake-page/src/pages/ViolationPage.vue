<template>
  <hl-section title="Scenario: violation">
    <hl-text>Before the violations</hl-text>
    <!-- Not in the contract: the host drops it and reports a tag violation. -->
    <hl-marquee>Not in the contract</hl-marquee>
    <!-- Unsafe URLs: the host never puts them in an href or src. -->
    <hl-link href="javascript:alert(document.domain)" label="Unsafe link" />
    <hl-avatar name="Unsafe avatar" src="javascript:alert(1)" />
    <hl-text>After the violations</hl-text>
  </hl-section>
</template>
