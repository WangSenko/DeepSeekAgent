import { describe, it, expect, vi, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import type { Migration } from './migration'

// mock getDb，让 runMigrations 使用内存数据库
let testDb: Database.Database
vi.mock('./db', () => ({
  getDb: () => testDb
}))

// mock migrations 列表，注入受控迁移脚本
let testMigrations: Migration[]
vi.mock('./migrations', () => ({
  get migrations() {
    return testMigrations
  }
}))

import { runMigrations } from './migration'

describe('runMigrations', () => {
  beforeEach(() => {
    testDb = new Database(':memory:')
    testMigrations = []
  })

  it('首次运行时自动创建 schema_version 表', () => {
    runMigrations()
    const tables = testDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {
      name: string
    }[]
    expect(tables.map((t) => t.name)).toContain('schema_version')
  })

  it('执行迁移后将版本号写入 schema_version', () => {
    testMigrations = [
      { version: 1, up: (db) => db.exec('CREATE TABLE t1 (id INTEGER PRIMARY KEY)') }
    ]
    runMigrations()
    const rows = testDb.prepare('SELECT version FROM schema_version').all() as {
      version: number
    }[]
    expect(rows).toHaveLength(1)
    expect(rows[0].version).toBe(1)
  })

  it('二次运行不重复执行已完成迁移（幂等）', () => {
    const upFn = vi.fn((db: Database.Database) => {
      db.exec('CREATE TABLE IF NOT EXISTS t2 (id INTEGER PRIMARY KEY)')
    })
    testMigrations = [{ version: 1, up: upFn }]
    runMigrations()
    expect(upFn).toHaveBeenCalledTimes(1)
    // 第二次运行
    runMigrations()
    expect(upFn).toHaveBeenCalledTimes(1) // 未再次调用
  })

  it('按 version 升序执行多条迁移', () => {
    const order: number[] = []
    testMigrations = [
      { version: 2, up: () => order.push(2) },
      { version: 1, up: () => order.push(1) }
    ]
    runMigrations()
    expect(order).toEqual([1, 2])
  })

  it('迁移失败时数据库状态不变（事务回滚）', () => {
    testMigrations = [
      {
        version: 1,
        up: (db) => {
          db.exec('CREATE TABLE ok (id INTEGER PRIMARY KEY)')
          // 故意抛出异常
          throw new Error('migration boom')
        }
      }
    ]
    expect(() => runMigrations()).toThrow('migration boom')
    // 回滚后 ok 表不应存在
    const tables = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='ok'")
      .all()
    expect(tables).toHaveLength(0)
    // schema_version 不应记录 v1
    const rows = testDb.prepare('SELECT version FROM schema_version').all()
    expect(rows).toHaveLength(0)
  })
})
