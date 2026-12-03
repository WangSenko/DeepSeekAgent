import { describe, it, expect, vi } from 'vitest'
import { tmpdir } from 'os'

// mock electron 路径（electron-store 初始化时需要）
vi.mock('electron', () => ({
  app: { getPath: () => tmpdir() }
}))

import { isValidKey } from './settings'

describe('settings 类型守卫', () => {
  it('合法键返回 true', () => {
    expect(isValidKey('theme')).toBe(true)
    expect(isValidKey('language')).toBe(true)
    expect(isValidKey('model')).toBe(true)
    expect(isValidKey('temperature')).toBe(true)
    expect(isValidKey('maxTokens')).toBe(true)
    expect(isValidKey('workspacePath')).toBe(true)
  })

  it('未知键返回 false', () => {
    expect(isValidKey('unknown')).toBe(false)
    expect(isValidKey('')).toBe(false)
    expect(isValidKey('THEME')).toBe(false)
    expect(isValidKey('api_key')).toBe(false)
  })
})
