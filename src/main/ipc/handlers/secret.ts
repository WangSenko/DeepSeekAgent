import { registerHandler } from '../registry'
import { hasApiKey, setApiKey, clearApiKey } from '../../storage/secrets'

/**
 * 注册 secret 域 IPC handlers（API Key 只写不回显）
 * 注意：不提供任何返回密钥明文的通道，明文仅在主进程内部按需解密
 */
export function registerSecretHandlers(): void {
  registerHandler('secret:has-key', () => {
    return { hasKey: hasApiKey() }
  })

  registerHandler('secret:set-key', (_event, payload) => {
    return { success: setApiKey(payload.apiKey) }
  })

  registerHandler('secret:clear-key', () => {
    clearApiKey()
    return { success: true }
  })
}
