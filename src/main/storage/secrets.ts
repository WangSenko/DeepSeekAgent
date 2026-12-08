import Store from 'electron-store'
import { safeStorage } from 'electron'

/**
 * 密钥存储 schema
 * apiKey 存放 safeStorage 加密后的密文（base64），绝不存明文
 */
interface SecretsSchema {
  apiKey?: string
}

// 独立的 secrets store，与普通设置隔离，避免密钥混入 config.json
const store = new Store<SecretsSchema>({ name: 'secrets' })

/**
 * 加密能力是否可用（依赖系统 keyring，须在 app ready 之后调用）
 */
export function isEncryptionAvailable(): boolean {
  return safeStorage.isEncryptionAvailable()
}

/**
 * 是否已保存 API Key（仅判断存在性，不返回内容）
 */
export function hasApiKey(): boolean {
  const cipher = store.get('apiKey')
  return typeof cipher === 'string' && cipher.length > 0
}

/**
 * 加密并保存 API Key。
 * 加密不可用时直接返回 false 且不落任何数据，MUST NOT 降级存明文。
 */
export function setApiKey(plain: string): boolean {
  if (!safeStorage.isEncryptionAvailable()) {
    console.error('[secrets] safeStorage 加密不可用，拒绝存储 API Key（不落明文）')
    return false
  }
  const encrypted = safeStorage.encryptString(plain)
  store.set('apiKey', encrypted.toString('base64'))
  return true
}

/**
 * 读取并解密 API Key。
 * ⚠️ 仅限主进程内部调用（预留给 M1.1 DeepSeek Client），
 * MUST NOT 经任何 IPC 通道暴露给渲染进程。
 */
export function getApiKey(): string | null {
  const cipher = store.get('apiKey')
  if (!cipher) return null
  if (!safeStorage.isEncryptionAvailable()) {
    console.error('[secrets] 加密不可用，无法解密已存 API Key')
    return null
  }
  return safeStorage.decryptString(Buffer.from(cipher, 'base64'))
}

/**
 * 删除已保存的 API Key
 */
export function clearApiKey(): void {
  store.delete('apiKey')
}
