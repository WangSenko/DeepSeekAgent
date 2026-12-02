import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock electron modules
vi.mock('electron', () => ({
  ipcMain: {
    handle: vi.fn()
  },
  BrowserWindow: {
    getAllWindows: vi.fn(() => [])
  }
}))

import { ipcMain, BrowserWindow } from 'electron'
import { registerHandler } from '../main/ipc/registry'
import { emitToRenderer } from '../main/ipc/emitter'

describe('registerHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('应调用 ipcMain.handle 注册通道', () => {
    const handler = vi.fn(() => ({ message: 'pong', timestamp: 0 }))
    registerHandler('app:ping', handler)

    expect(ipcMain.handle).toHaveBeenCalledTimes(1)
    expect(ipcMain.handle).toHaveBeenCalledWith('app:ping', expect.any(Function))
  })

  it('注册的 handler 被调用时执行用户逻辑', async () => {
    const handler = vi.fn(() => ({ message: 'pong', timestamp: 123 }))
    registerHandler('app:ping', handler)

    // 获取 ipcMain.handle 注册的回调
    const registeredCallback = vi.mocked(ipcMain.handle).mock.calls[0][1]
    const mockEvent = {} as Electron.IpcMainInvokeEvent
    const result = await registeredCallback(mockEvent, undefined)

    expect(handler).toHaveBeenCalledWith(mockEvent, undefined)
    expect(result).toEqual({ message: 'pong', timestamp: 123 })
  })

  it('settings:get handler 接收 payload 参数', () => {
    const handler = vi.fn((_e, _payload: { key: string }) => ({ value: 'dark' }))
    registerHandler('settings:get', handler)

    const registeredCallback = vi.mocked(ipcMain.handle).mock.calls[0][1]
    const mockEvent = {} as Electron.IpcMainInvokeEvent
    registeredCallback(mockEvent, { key: 'theme' })

    expect(handler).toHaveBeenCalledWith(mockEvent, { key: 'theme' })
  })
})

describe('emitToRenderer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('无窗口时不报错', () => {
    vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([])
    expect(() => {
      emitToRenderer('app:status', { status: 'test', timestamp: Date.now() })
    }).not.toThrow()
  })

  it('向所有窗口推送事件', () => {
    const mockSend = vi.fn()
    const mockWindow = {
      isDestroyed: () => false,
      webContents: { send: mockSend }
    } as unknown as Electron.BrowserWindow

    vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow])

    const payload = { status: 'ready', detail: 'ok', timestamp: 1000 }
    emitToRenderer('app:status', payload)

    expect(mockSend).toHaveBeenCalledWith('app:status', payload)
  })

  it('跳过已销毁的窗口', () => {
    const mockSend = vi.fn()
    const destroyedWindow = {
      isDestroyed: () => true,
      webContents: { send: mockSend }
    } as unknown as Electron.BrowserWindow

    const activeWindow = {
      isDestroyed: () => false,
      webContents: { send: mockSend }
    } as unknown as Electron.BrowserWindow

    vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([destroyedWindow, activeWindow])

    emitToRenderer('app:status', { status: 'test', timestamp: 0 })

    // 只有 activeWindow 收到
    expect(mockSend).toHaveBeenCalledTimes(1)
  })
})
