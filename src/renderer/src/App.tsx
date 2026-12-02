import { useState, useEffect } from 'react'
import { useAppStore } from './stores/appStore'

function App(): React.JSX.Element {
  const [pingResult, setPingResult] = useState<string>('未测试')
  const appName = useAppStore((s) => s.appName)

  const handlePing = async (): Promise<void> => {
    try {
      const result = await window.api.ping()
      setPingResult(result)
    } catch (err) {
      setPingResult(`错误: ${err}`)
    }
  }

  useEffect(() => {
    handlePing()
  }, [])

  return (
    <div className="container">
      <h1>{appName}</h1>
      <p className="subtitle">桌面 AI Agent 应用 — 脚手架已就绪</p>
      <div className="card">
        <h3>IPC 桥接状态</h3>
        <p>
          <code>window.api.ping()</code> 返回：
          <strong>{pingResult}</strong>
        </p>
        <button onClick={handlePing}>重新测试</button>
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
