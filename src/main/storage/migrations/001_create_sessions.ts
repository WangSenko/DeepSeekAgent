import type { Migration } from '../migration'

export const migration: Migration = {
  version: 1,
  up(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id        TEXT    PRIMARY KEY,
        title     TEXT    NOT NULL DEFAULT '新对话',
        model     TEXT    NOT NULL DEFAULT 'deepseek-chat',
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL
      )
    `)
  }
}
