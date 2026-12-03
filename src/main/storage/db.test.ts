import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { tmpdir } from 'os'
import { join } from 'path'
import { existsSync, mkdirSync, rmSync } from 'fs'

// mock electron.app.getPath 指向临时目录
const tmpUserData = join(tmpdir(), `dsagent-test-${Date.now()}`)
vi.mock('electron', () => ({
  app: {
    getPath: (name: string) => (name === 'userData' ? tmpUserData : tmpdir())
  }
}))

import { initDatabase, getDb, closeDatabase } from './db'

describe('db 连接管理', () => {
  beforeEach(() => {
    // 确保临时目录存在
    mkdirSync(tmpUserData, { recursive: true })
    // 清理上次测试的数据库文件
    const dbPath = join(tmpUserData, 'deepseek-agent.db')
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        rmSync(dbPath + suffix)
      } catch {
        // 文件不存在时忽略
      }
    }
  })

  afterEach(() => {
    closeDatabase()
  })

  it('initDatabase 后 getDb 可正常返回连接', () => {
    initDatabase()
    const db = getDb()
    expect(db).toBeDefined()
    expect(db.open).toBe(true)
  })

  it('closeDatabase 后 getDb 抛出错误', () => {
    initDatabase()
    closeDatabase()
    expect(() => getDb()).toThrow('[storage]')
  })

  it('WAL 模式已启用', () => {
    initDatabase()
    const db = getDb()
    // simple: true 返回纯值，而非行对象
    const mode = db.pragma('journal_mode', { simple: true }) as string
    expect(mode).toBe('wal')
  })

  it('数据库文件在 userData 目录创建', () => {
    initDatabase()
    const dbPath = join(tmpUserData, 'deepseek-agent.db')
    expect(existsSync(dbPath)).toBe(true)
  })
})
