import { mastra } from '../index'
import { defaultTradingAgentWorkingMemory } from '../schemas/working-memory.schema'

/**
 * Working Memory 初始化工具
 *
 * 用于为新用户或新会话初始化 Working Memory
 */

/**
 * 初始化用户的 Working Memory（如果不存在）
 *
 * @param resourceId - 用户 ID（用于 resource-scoped memory）
 * @param threadId - 可选的会话 ID
 */
export async function initializeWorkingMemory(
  resourceId: string,
  threadId?: string
): Promise<void> {
  try {
    const storage = mastra.getStorage()
    if (!storage) {
      console.warn('⚠️ No storage available, skipping Working Memory initialization')
      return
    }

    // 检查是否已经有 Working Memory
    // 注意：Mastra 会在首次使用时自动创建，但我们可以预先设置默认值

    // 尝试创建或更新 thread，带有初始的 Working Memory
    const thread = await (storage as any).saveThread({
      id: threadId || `thread-${resourceId}-${Date.now()}`,
      resourceId,
      metadata: {
        workingMemory: JSON.stringify(defaultTradingAgentWorkingMemory),
      },
    })

    console.log(`✅ Working Memory initialized for resource: ${resourceId}`)
    return
  } catch (error: any) {
    // 如果 thread 已存在，这是正常的
    if (error.message?.includes('already exists')) {
      console.log(`Working Memory already exists for resource: ${resourceId}`)
      return
    }

    console.error('❌ Failed to initialize Working Memory:', error)
    throw error
  }
}

/**
 * 获取用户的 Working Memory
 *
 * @param threadId - 会话 ID
 * @param resourceId - 用户 ID
 */
export async function getWorkingMemory(
  threadId: string,
  resourceId: string
): Promise<any> {
  try {
    console.log('📥 getWorkingMemory called with:', { threadId, resourceId })
    const storage = mastra.getStorage()
    if (!storage) {
      throw new Error('Storage not available')
    }

    // getThreadById 接收 threadId 字符串作为参数
    const thread = await (storage as any).getThreadById(threadId)
    if (!thread || !thread.metadata?.workingMemory) {
      // 如果没有找到，返回默认值
      return defaultTradingAgentWorkingMemory
    }

    // 解析 Working Memory
    const workingMemory =
      typeof thread.metadata.workingMemory === 'string'
        ? JSON.parse(thread.metadata.workingMemory)
        : thread.metadata.workingMemory

    return workingMemory
  } catch (error) {
    console.error('❌ Failed to get Working Memory:', error)
    return defaultTradingAgentWorkingMemory
  }
}

/**
 * 更新用户的 Working Memory
 *
 * @param threadId - 会话 ID
 * @param resourceId - 用户 ID
 * @param updates - Working Memory 更新（部分更新）
 */
export async function updateWorkingMemory(
  threadId: string,
  resourceId: string,
  updates: Partial<any>
): Promise<void> {
  try {
    const storage = mastra.getStorage()
    if (!storage) {
      throw new Error('Storage not available')
    }

    // 获取当前 Working Memory
    const current = await getWorkingMemory(threadId, resourceId)

    // 合并更新
    const updated = {
      ...current,
      ...updates,
      metadata: {
        ...current.metadata,
        lastUpdated: new Date().toISOString(),
        updateCount: (current.metadata?.updateCount || 0) + 1,
      },
    }

    // 尝试获取现有线程，如果不存在则创建
    let thread
    try {
      thread = await (storage as any).getThreadById(threadId)
    } catch (err) {
      // 线程不存在，创建新线程
      thread = await (storage as any).saveThread({
        id: threadId,
        resourceId,
        metadata: {
          workingMemory: JSON.stringify(updated),
        },
      })
      console.log(`✅ Working Memory created for thread: ${threadId}`)
      return
    }

    // 线程存在，更新它
    await (storage as any).updateThread({
      id: threadId,
      metadata: {
        ...thread.metadata,
        workingMemory: JSON.stringify(updated),
      },
    })

    console.log(`✅ Working Memory updated for thread: ${threadId}`)
  } catch (error) {
    console.error('❌ Failed to update Working Memory:', error)
    throw error
  }
}

/**
 * 重置用户的 Working Memory
 *
 * @param threadId - 会话 ID
 */
export async function resetWorkingMemory(threadId: string): Promise<void> {
  try {
    const storage = mastra.getStorage()
    if (!storage) {
      throw new Error('Storage not available')
    }

    await (storage as any).updateThread({
      id: threadId,
      metadata: {
        workingMemory: JSON.stringify(defaultTradingAgentWorkingMemory),
      },
    })

    console.log(`✅ Working Memory reset for thread: ${threadId}`)
  } catch (error) {
    console.error('❌ Failed to reset Working Memory:', error)
    throw error
  }
}
