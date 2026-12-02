import { describe, it, expect } from 'vitest'
import { IPC_CHANNELS } from './ipc-contract'

describe('ipc-contract', () => {
  it('should define PING channel', () => {
    expect(IPC_CHANNELS.PING).toBe('app:ping')
  })

  it('should have all channel values as non-empty strings', () => {
    const channels = Object.values(IPC_CHANNELS)
    expect(channels.length).toBeGreaterThan(0)
    channels.forEach((ch) => {
      expect(typeof ch).toBe('string')
      expect(ch.length).toBeGreaterThan(0)
    })
  })

  it('should have unique channel values', () => {
    const values = Object.values(IPC_CHANNELS)
    const unique = new Set(values)
    expect(unique.size).toBe(values.length)
  })
})
