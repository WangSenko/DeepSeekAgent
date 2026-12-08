import { useState } from 'react'

interface ApiKeySetupProps {
  /** 保存成功后回调，用于切换到主界面 */
  onSaved: () => void
}

/**
 * 首启 API Key 引导页
 * - 输入框 type="password" 不回显
 * - 保存后由主进程 safeStorage 加密落盘，渲染进程不持有明文持久副本
 * - 加密不可用（success:false）时提示无法安全存储，而非静默失败
 */
export function ApiKeySetup({ onSaved }: ApiKeySetupProps): React.JSX.Element {
  const [apiKey, setApiKey] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async (): Promise<void> => {
    const trimmed = apiKey.trim()
    if (!trimmed) {
      setError('请输入 API Key')
      return
    }
    setSaving(true)
    setError('')
    try {
      const res = await window.api.invoke('secret:set-key', { apiKey: trimmed })
      if (res.success) {
        setApiKey('')
        onSaved()
      } else {
        setError('当前系统不支持安全存储密钥，无法保存 API Key')
      }
    } catch (err) {
      setError(`保存失败: ${err}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="api-key-setup">
      <div className="setup-card">
        <h2>配置 DeepSeek API Key</h2>
        <p className="setup-hint">
          首次使用需要配置 DeepSeek API Key。密钥将通过系统级加密（macOS Keychain / Windows
          DPAPI）安全存储，仅本地保存、不回显。
        </p>
        <input
          type="password"
          placeholder="sk-..."
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          disabled={saving}
          autoComplete="off"
          spellCheck={false}
        />
        {error && <p className="setup-error">{error}</p>}
        <button onClick={handleSave} disabled={saving}>
          {saving ? '保存中...' : '保存并继续'}
        </button>
      </div>
    </div>
  )
}
