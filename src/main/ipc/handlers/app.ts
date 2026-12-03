import { registerHandler } from '../registry'
import { emitToRenderer } from '../emitter'
import { isValidKey, getSetting, setSetting, type AppSettings } from '../../storage/settings'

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
    const value = isValidKey(payload.key) ? getSetting(payload.key) : null
    return { value }
  })

  registerHandler('settings:set', (_event, payload) => {
    if (!isValidKey(payload.key)) return { success: false }
    setSetting(payload.key, payload.value as AppSettings[typeof payload.key])
    return { success: true }
  })
}
