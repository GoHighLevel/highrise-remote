import { describe, expect, it } from 'vitest'
import * as entry from './index'

describe('vite entry', () => {
  it('exposes the plugin and the tag helper', () => {
    expect(Object.keys(entry).sort()).toEqual(['LAUNCH_TOKEN', 'SANDBOX_DIR', 'highriseRemote', 'isRemoteElementTag'])
  })
})
