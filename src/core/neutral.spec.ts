// The core entry must stay framework-neutral (D3a) so a React entry can share it. This walks every module the core
// entry reaches through relative imports and fails on any import of a framework package.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g
const FRAMEWORK = /^(vue|vue-router|vue-i18n|react|react-dom|@vue\/)/

function reachableModules(entry: string): Map<string, string[]> {
  const graph = new Map<string, string[]>()
  const visit = (file: string) => {
    if (graph.has(file)) return
    const specifiers = [...readFileSync(file, 'utf8').matchAll(IMPORT)].map((match) => match[1] ?? match[2] ?? match[3] ?? '')
    graph.set(file, specifiers)
    for (const specifier of specifiers) {
      if (specifier.startsWith('.')) visit(`${join(dirname(file), specifier)}.ts`)
    }
  }
  visit(entry)
  return graph
}

describe('core entry', () => {
  it('imports nothing from vue or any other UI framework', () => {
    const graph = reachableModules(join(SRC, 'index.ts'))
    expect(graph.size).toBeGreaterThan(3)
    const offenders = [...graph].flatMap(([file, specifiers]) =>
      specifiers.filter((specifier) => FRAMEWORK.test(specifier)).map((specifier) => `${file}: ${specifier}`),
    )
    expect(offenders).toEqual([])
  })

  it('would catch a framework import', () => {
    expect(FRAMEWORK.test('vue')).toBe(true)
    expect(FRAMEWORK.test('vue-router')).toBe(true)
    expect(FRAMEWORK.test('@remote-dom/core')).toBe(false)
  })
})
