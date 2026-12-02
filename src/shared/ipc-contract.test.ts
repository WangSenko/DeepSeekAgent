import { describe, it, expect } from 'vitest'
import { IPC_CHANNELS } from './ipc-contract'
import type {
  IpcInvokeMap,
  IpcEventMap,
  InvokeChannel,
  EventChannel,
  InvokeRequest,
  InvokeResponse,
  EventPayload
} from './ipc-contract'

describe('ipc-contract 类型系统', () => {
  it('IPC_CHANNELS.PING 向后兼容', () => {
    expect(IPC_CHANNELS.PING).toBe('app:ping')
  })

  it('InvokeChannel 包含所有已注册 invoke 通道', () => {
    // 编译期验证：以下赋值若通道名不存在则 typecheck 报错
    const channels: InvokeChannel[] = ['app:ping', 'settings:get', 'settings:set']
    expect(channels).toHaveLength(3)
  })

  it('EventChannel 包含所有已注册 event 通道', () => {
    const channels: EventChannel[] = ['app:status']
    expect(channels).toHaveLength(1)
  })

  it('InvokeRequest / InvokeResponse 类型可正确实例化', () => {
    // app:ping 的 request 是 void，response 是 { message, timestamp }
    const pingResponse: InvokeResponse<'app:ping'> = {
      message: 'pong',
      timestamp: Date.now()
    }
    expect(pingResponse.message).toBe('pong')

    // settings:get 的 request 是 { key }，response 是 { value }
    const settingsRequest: InvokeRequest<'settings:get'> = { key: 'theme' }
    const settingsResponse: InvokeResponse<'settings:get'> = { value: 'dark' }
    expect(settingsRequest.key).toBe('theme')
    expect(settingsResponse.value).toBe('dark')

    // settings:set
    const setRequest: InvokeRequest<'settings:set'> = { key: 'theme', value: 'light' }
    const setResponse: InvokeResponse<'settings:set'> = { success: true }
    expect(setRequest.key).toBe('theme')
    expect(setResponse.success).toBe(true)
  })

  it('EventPayload 类型可正确实例化', () => {
    const statusEvent: EventPayload<'app:status'> = {
      status: 'ready',
      timestamp: Date.now()
    }
    expect(statusEvent.status).toBe('ready')
    expect(statusEvent.detail).toBeUndefined()
  })

  it('IpcInvokeMap 和 IpcEventMap interface 可被引用', () => {
    // 编译期验证：类型存在且结构正确
    type PingDef = IpcInvokeMap['app:ping']
    type StatusDef = IpcEventMap['app:status']

    const ping: PingDef = { request: undefined as void, response: { message: '', timestamp: 0 } }
    const status: StatusDef = { payload: { status: '', timestamp: 0 } }

    expect(ping.response.message).toBe('')
    expect(status.payload.status).toBe('')
  })
})
