import type { Migration } from '../migration'

export const migration: Migration = {
  version: 2,
  up(db) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id        TEXT    PRIMARY KEY,
        sessionId TEXT    NOT NULL,
        role      TEXT    NOT NULL,
        content   TEXT    NOT NULL DEFAULT '',
        reasoning TEXT,
        createdAt INTEGER NOT NULL,
        FOREIGN KEY (sessionId) REFERENCES sessions(id) ON DELETE CASCADE
      )
    `)
    db.exec(`CREATE INDEX IF NOT EXISTS idx_messages_sessionId ON messages(sessionId)`)
  }
}
