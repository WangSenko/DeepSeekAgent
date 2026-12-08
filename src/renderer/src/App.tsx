import { useState, useEffect } from 'react'
import { useAppStore } from './stores/appStore'
import { useIpcEvent } from './hooks/useIpcEvent'
import { ApiKeySetup } from './components/ApiKeySetup'
import type { EventPayload } from '@shared/ipc-contract'

function App(): React.JSX.Element {
  const [pingResult, setPingResult] = useState<string>('未测试')
  const [theme, setTheme] = useState<string>('加载中...')
  const [statusEvents, setStatusEvents] = useState<EventPayload<'app:status'>[]>([])
  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const appName = useAppStore((s) => s.appName)

  // 订阅主进程推送的 app:status 事件
  useIpcEvent('app:status', (payload) => {
    setStatusEvents((prev) => [...prev.slice(-4), payload])
  })

  const handlePing = async (): Promise<void> => {
    try {
      const result = await window.api.ping()
      setPingResult(result.message)
    } catch (err) {
      setPingResult(`错误: ${err}`)
    }
  }

  const loadSettings = async (): Promise<void> => {
    try {
      const result = await window.api.invoke('settings:get', { key: 'theme' })
      setTheme(String(result.value))
    } catch (err) {
      setTheme(`错误: ${err}`)
    }
  }

  const toggleTheme = async (): Promise<void> => {
    const newTheme = theme === 'dark' ? 'light' : 'dark'
    await window.api.invoke('settings:set', { key: 'theme', value: newTheme })
    setTheme(newTheme)
  }

  const checkKey = async (): Promise<void> => {
    try {
      const result = await window.api.invoke('secret:has-key')
      setHasKey(result.hasKey)
    } catch (err) {
      console.error('检查 API Key 状态失败:', err)
      setHasKey(false)
    }
  }

  useEffect(() => {
    checkKey()
    handlePing()
    loadSettings()
  }, [])

  if (hasKey === null) {
    return (
      <div className="container">
        <p className="subtitle">加载中...</p>
      </div>
    )
  }

  if (hasKey === false) {
    return <ApiKeySetup onSaved={() => setHasKey(true)} />
  }

  return (
    <div className="container">
      <h1>{appName}</h1>
      <p className="subtitle">桌面 AI Agent 应用 — IPC 契约层已就绪</p>

      <div className="card">
        <h3>IPC Invoke（请求-响应）</h3>
        <p>
          <code>window.api.ping()</code> 返回：
          <strong>{pingResult}</strong>
        </p>
        <button onClick={handlePing}>重新 Ping</button>
      </div>

      <div className="card">
        <h3>Typed Invoke（settings 通道）</h3>
        <p>
          当前主题：<strong>{theme}</strong>
        </p>
        <button onClick={toggleTheme}>切换主题</button>
        <button onClick={loadSettings}>重新加载</button>
      </div>

      <div className="card">
        <h3>IPC Event（主进程推送）</h3>
        <p>
          收到 <strong>{statusEvents.length}</strong> 条 app:status 事件：
        </p>
        <ul>
          {statusEvents.map((evt, i) => (
            <li key={i}>
              [{evt.status}] {evt.detail ?? ''} @ {new Date(evt.timestamp).toLocaleTimeString()}
            </li>
          ))}
          {statusEvents.length === 0 && <li>暂无事件（点击 Ping 触发）</li>}
        </ul>
      </div>

      <div className="card">
        <h3>安全配置</h3>
        <ul>
          <li>contextIsolation: ✅ true</li>
          <li>nodeIntegration: ✅ false</li>
          <li>sandbox: ✅ true</li>
        </ul>
      </div>
    </div>
  )
}

export default App
