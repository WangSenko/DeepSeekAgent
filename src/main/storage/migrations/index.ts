import type { Migration } from '../migration'
import { migration as m001 } from './001_create_sessions'
import { migration as m002 } from './002_create_messages'

/** 所有已注册迁移，按 version 升序排列 */
export const migrations: Migration[] = [m001, m002].sort((a, b) => a.version - b.version)
