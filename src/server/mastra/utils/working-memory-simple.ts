import { db } from '../../db'
import {
  defaultTradingAgentWorkingMemory,
  type TradingAgentWorkingMemory,
} from '../schemas/working-memory.schema'

/**
 * 简化的 Working Memory 管理
 *
 * 直接使用数据库存储交易参数和 Working Memory，避免 Mastra Storage API 的复杂性。
 *
 * 优势：
 * - 简单可靠：直接数据库操作，避免 Mastra API 的版本兼容问题
 * - 高性能：减少中间层，提升读写速度
 * - 易于调试：可以直接查看数据库内容
 * - 独立管理：不依赖 Mastra 的 thread 管理机制
 */

/**
 * 获取 Working Memory
 */
export async function getWorkingMemory(
  threadId: string,
  resourceId: string
): Promise<TradingAgentWorkingMemory> {
  try {
    const result = await db.execute({
      sql: `SELECT working_memory FROM agent_working_memory WHERE thread_id = ? AND resource_id = ?`,
      args: [threadId, resourceId],
    })

    if (result.rows.length === 0) {
      return defaultTradingAgentWorkingMemory
    }

    const row = result.rows[0] as any
    return JSON.parse(row.working_memory as string)
  } catch (error) {
    console.error('❌ Failed to get working memory:', error)
    return defaultTradingAgentWorkingMemory
  }
}

/**
 * 更新 Working Memory
 */
export async function updateWorkingMemory(
  threadId: string,
  resourceId: string,
  updates: Partial<TradingAgentWorkingMemory>
): Promise<void> {
  try {
    // 获取当前 memory
    const current = await getWorkingMemory(threadId, resourceId)

    // 合并更新
    const updated: TradingAgentWorkingMemory = {
      ...current,
      ...updates,
      metadata: {
        ...current.metadata,
        lastUpdated: new Date().toISOString(),
        updateCount: (current.metadata?.updateCount || 0) + 1,
      },
    }

    // 保存到数据库 (upsert)
    await db.execute({
      sql: `
        INSERT INTO agent_working_memory (thread_id, resource_id, working_memory, updated_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(thread_id, resource_id)
        DO UPDATE SET
          working_memory = excluded.working_memory,
          updated_at = datetime('now')
      `,
      args: [threadId, resourceId, JSON.stringify(updated)],
    })

    console.log(`✅ Working Memory updated for thread: ${threadId}`)
  } catch (error) {
    console.error('❌ Failed to update working memory:', error)
    throw error
  }
}

/**
 * 初始化数据库表（如果不存在）
 */
export async function initWorkingMemoryTable() {
  try {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS agent_working_memory (
        thread_id TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        working_memory TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        PRIMARY KEY (thread_id, resource_id)
      )
    `)
    console.log('✅ Working memory table initialized')
  } catch (error) {
    console.error('❌ Failed to init working memory table:', error)
  }
}
