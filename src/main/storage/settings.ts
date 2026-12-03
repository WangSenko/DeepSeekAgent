import Store from 'electron-store'

/**
 * 应用设置 schema
 * 所有可持久化的设置项必须在此接口中声明
 */
export interface AppSettings {
  theme: 'dark' | 'light'
  language: string
  model: string
  temperature: number
  maxTokens: number
  workspacePath: string
}

const defaults: AppSettings = {
  theme: 'dark',
  language: 'zh-CN',
  model: 'deepseek-chat',
  temperature: 0.7,
  maxTokens: 4096,
  workspacePath: ''
}

const store = new Store<AppSettings>({ defaults })

const VALID_KEYS: readonly (keyof AppSettings)[] = [
  'theme',
  'language',
  'model',
  'temperature',
  'maxTokens',
  'workspacePath'
] as const

/**
 * 运行时类型守卫：判断字符串是否为合法的设置键
 */
export function isValidKey(key: string): key is keyof AppSettings {
  return (VALID_KEYS as readonly string[]).includes(key)
}

/**
 * 读取指定设置项（仅接受合法键）
 */
export function getSetting<K extends keyof AppSettings>(key: K): AppSettings[K] {
  return store.get(key)
}

/**
 * 写入指定设置项（仅接受合法键）
 */
export function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void {
  store.set(key, value)
}
