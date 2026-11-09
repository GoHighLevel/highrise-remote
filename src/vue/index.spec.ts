import { describe, expect, it } from 'vitest'
import * as core from '../index'
import * as vueEntry from './index'

describe('vue entry', () => {
  it('exposes everything the core entry exposes', () => {
    for (const name of Object.keys(core)) expect(vueEntry, name).toHaveProperty(name)
  })
})
