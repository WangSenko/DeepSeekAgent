import { registerHandler } from '../registry'
import { emitToRenderer } from '../emitter'

/**
 * 内存模拟 settings 存储（M0.4 将替换为 electron-store）
 */
const settingsStore = new Map<string, unknown>([
  ['theme', 'dark'],
  ['language', 'zh-CN']
])

/**
 * 注册 app 域和 settings 域的 IPC handlers
 */
export function registerAppHandlers(): void {
  registerHandler('app:ping', () => {
    const response = { message: 'pong from main process', timestamp: Date.now() }
    emitToRenderer('app:status', {
      status: 'ping',
      detail: response.message,
      timestamp: response.timestamp
    })
    return response
  })

  registerHandler('settings:get', (_event, payload) => {
    const value = settingsStore.get(payload.key) ?? null
    return { value }
  })

  registerHandler('settings:set', (_event, payload) => {
    settingsStore.set(payload.key, payload.value)
    return { success: true }
  })
}
