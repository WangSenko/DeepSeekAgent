import { describe, it, expect, beforeEach, vi } from 'vitest'

// 可控假 safeStorage：切换可用性 + 可逆的简单加解密变换
// storeSpy 记录 secrets.ts 实际写入 electron-store 的值，用于断言「存的是密文」
const { safeStorageMock, storeSpy } = vi.hoisted(() => {
  const safeStorageMock = {
    available: true,
    isEncryptionAvailable() {
      return safeStorageMock.available
    },
    encryptString(value: string) {
      return Buffer.from('enc::' + value, 'utf-8')
    },
    decryptString(buf: Buffer) {
      return buf.toString('utf-8').replace(/^enc::/, '')
    }
  }
  const storeSpy = { lastSet: undefined as unknown }
  return { safeStorageMock, storeSpy }
})

// secrets.ts 直接 import 的 safeStorage
vi.mock('electron', () => ({ safeStorage: safeStorageMock }))

// electron-store 内部 require('electron') 不受 vi.mock 影响，会绕过测试环境的 userData 定位，
// 故直接 mock electron-store 为内存实现，聚焦验证「写入的是密文而非明文」这一安全契约；
// 真实磁盘落盘由冒烟（Task 5.2）覆盖。
vi.mock('electron-store', () => {
  class FakeStore {
    private data: Record<string, unknown> = {}
    get(key: string): unknown {
      return this.data[key]
    }
    set(key: string, value: unknown): void {
      this.data[key] = value
      if (key === 'apiKey') storeSpy.lastSet = value
    }
    delete(key: string): void {
      delete this.data[key]
    }
  }
  return { default: FakeStore }
})

import { hasApiKey, setApiKey, getApiKey, clearApiKey } from './secrets'

describe('secrets 密钥存储', () => {
  beforeEach(() => {
    clearApiKey()
    safeStorageMock.available = true
    storeSpy.lastSet = undefined
  })

  it('加密往返：保存后解密取回原文一致', () => {
    expect(setApiKey('sk-test-123456')).toBe(true)
    expect(hasApiKey()).toBe(true)
    expect(getApiKey()).toBe('sk-test-123456')
  })

  it('写入存储的是密文而非明文', () => {
    setApiKey('sk-secret-value')
    const stored = storeSpy.lastSet
    expect(typeof stored).toBe('string')
    // 存储值不得包含明文 Key
    expect(stored as string).not.toContain('sk-secret-value')
    // base64 解码回假加密结构，证明其为可解密的密文而非裸明文
    const decoded = Buffer.from(stored as string, 'base64').toString('utf-8')
    expect(decoded).toBe('enc::sk-secret-value')
  })

  it('加密不可用时拒绝存储且不写任何数据', () => {
    safeStorageMock.available = false
    expect(setApiKey('sk-should-not-save')).toBe(false)
    expect(storeSpy.lastSet).toBeUndefined()
    expect(hasApiKey()).toBe(false)
  })

  it('clearApiKey 后存在性复位为 false', () => {
    setApiKey('sk-clear-me')
    expect(hasApiKey()).toBe(true)
    clearApiKey()
    expect(hasApiKey()).toBe(false)
    expect(getApiKey()).toBeNull()
  })
})
