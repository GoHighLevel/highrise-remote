import { readFileSync } from 'node:fs'
import { CONTRACT_VERSION, REMOTE_CONTRACT } from '@gohighlevel/highrise-remote-contract'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- plain JavaScript script without type declarations
import * as catalogueScript from './docs-catalogue.mjs'

interface CatalogueScript {
  START: string
  END: string
  renderCatalogue(contract: unknown, version: string): string
  replaceCatalogue(readme: string, catalogue: string): string
  loadContract(): Promise<{ contract: unknown; version: string }>
}
const { START, END, renderCatalogue, replaceCatalogue, loadContract } = catalogueScript as CatalogueScript

describe('tag catalogue', () => {
  it('lists every tag with its props, events, slots and methods', () => {
    const catalogue = renderCatalogue(REMOTE_CONTRACT, CONTRACT_VERSION)
    for (const tag of Object.keys(REMOTE_CONTRACT)) expect(catalogue).toContain(`\`<${tag}>\``)
    expect(catalogue).toContain('| `<hl-modal>` | 0.15.5 | `show` boolean, `title` string, `width` number | `@update-show`, `@close` | `footer` | `open`, `close` |')
    expect(catalogue).toContain('| `<hl-divider>` | 0.15.5 | - | - | - | - |')
  })

  it('shows props that accept several types and the first HighRise version', () => {
    const catalogue = renderCatalogue(REMOTE_CONTRACT, CONTRACT_VERSION)
    expect(catalogue).toContain('`value` number \\| array')
    expect(catalogue).toMatch(/\| `<hl-date-time-picker>` \| 4\.8\.5 \|/)
  })

  it('replaces only the marked section', () => {
    expect(replaceCatalogue(`before\n${START}\nold\n${END}\nafter`, 'NEW')).toBe('before\nNEW\nafter')
    expect(() => replaceCatalogue('no markers', 'NEW')).toThrow(/markers/)
  })

  it('reads the installed contract', async () => {
    const { contract, version } = await loadContract()
    expect(version).toBe(CONTRACT_VERSION)
    expect(Object.keys(contract as object)).toEqual(Object.keys(REMOTE_CONTRACT))
  })

  it('is up to date in README.md (run npm run docs:catalogue)', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
    expect(readme).toContain(renderCatalogue(REMOTE_CONTRACT, CONTRACT_VERSION))
  })
})
