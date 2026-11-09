import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'

interface Manifest {
  types?: string
  typesVersions?: Record<string, Record<string, string[]>>
  exports: Record<string, { types?: string }>
}

// Tests run from the package root (vitest's working directory).
const root = process.cwd()
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Manifest

describe('package.json types for moduleResolution node (TypeScript 4.9 consumers)', () => {
  it('declares the main entry types at the top level', () => {
    expect(manifest.types).toBe(manifest.exports['.']?.types)
  })

  it('maps every subpath entry through typesVersions', () => {
    for (const [entry, target] of Object.entries(manifest.exports)) {
      if (entry === '.' || !target.types) continue
      expect(manifest.typesVersions?.['*']?.[entry.slice(2)], entry).toEqual([target.types])
    }
  })

  it('points only at files the build emits', () => {
    const paths = [manifest.types, ...Object.values(manifest.typesVersions?.['*'] ?? {}).flat()].filter((path): path is string => !!path)
    for (const path of paths) expect(path).toMatch(/^\.\/dist\/.+\.d\.ts$/)
    if (existsSync(join(root, 'dist'))) for (const path of paths) expect(existsSync(join(root, path)), path).toBe(true)
  })
})
