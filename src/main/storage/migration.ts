import type Database from 'better-sqlite3'
import { getDb } from './db'
import { migrations } from './migrations'

export interface Migration {
  version: number
  up(db: Database.Database): void
}

/**
 * 执行所有待处理的数据库迁移
 * - 自动创建 schema_version 表（若不存在）
 * - 按版本号升序逐条在事务内执行
 * - 失败时回滚当前事务并抛出异常
 */
export function runMigrations(): void {
  const db = getDb()

  // 确保 schema_version 表存在
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version    INTEGER PRIMARY KEY,
      applied_at INTEGER NOT NULL
    )
  `)

  // 读取当前最高版本号
  const row = db.prepare('SELECT MAX(version) AS ver FROM schema_version').get() as {
    ver: number | null
  }
  const currentVersion = row.ver ?? 0

  // 筛选待执行迁移
  const pending = migrations
    .filter((m) => m.version > currentVersion)
    .sort((a, b) => a.version - b.version)

  if (pending.length === 0) return

  for (const migration of pending) {
    try {
      db.transaction(() => {
        migration.up(db)
        db.prepare('INSERT INTO schema_version (version, applied_at) VALUES (?, ?)').run(
          migration.version,
          Date.now()
        )
      })()
    } catch (err) {
      console.error(`[storage] 迁移 v${migration.version} 失败，已回滚:`, err)
      throw err
    }
  }
}
