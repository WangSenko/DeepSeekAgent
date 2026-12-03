import Database from 'better-sqlite3'
import { app } from 'electron'
import { join } from 'path'

let db: Database.Database | null = null

/**
 * 初始化 SQLite 连接（应用启动时调用一次）
 * - 启用 WAL 模式提升并发读性能
 * - 启用外键约束（级联删除）
 */
export function initDatabase(): void {
  const dbPath = join(app.getPath('userData'), 'deepseek-agent.db')
  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
}

/**
 * 获取已初始化的数据库连接单例
 * @throws 若 initDatabase() 尚未调用
 */
export function getDb(): Database.Database {
  if (!db) {
    throw new Error('[storage] 数据库未初始化，请先调用 initDatabase()')
  }
  return db
}

/**
 * 关闭数据库连接（应用退出前调用）
 */
export function closeDatabase(): void {
  if (db) {
    db.close()
    db = null
  }
}
