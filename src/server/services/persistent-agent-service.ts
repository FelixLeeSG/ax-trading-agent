import { EventEmitter } from 'events'
import { mastra } from '../mastra'
import type { Agent } from '@mastra/core/agent'
import { v4 as uuidv4 } from 'uuid'

/**
 * 消息类型定义
 */
export interface AgentMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  toolCalls?: ToolCall[]
  metadata?: Record<string, unknown>
}

export interface ToolCall {
  id: string
  toolId: string
  input: Record<string, unknown>
  output?: Record<string, unknown>
  error?: string
  duration?: number
  timestamp: Date
}

export interface QueuedMessage {
  id: string
  content: string
  source: 'user' | 'system' | 'trading-bot'
  metadata?: Record<string, unknown>
  timestamp: Date
}

/**
 * 持久化 Agent 服务
 *
 * 特点：
 * - 所有用户共享一个 Agent 实例
 * - 保留最新的消息历史（可配置）
 * - 消息队列处理
 * - 实时事件订阅
 * - 工具调用跟踪
 */
export class PersistentAgentService extends EventEmitter {
  private static instance: PersistentAgentService
  private agent: Agent | null = null
  private messageHistory: AgentMessage[] = []
  private messageQueue: QueuedMessage[] = []
  private isProcessing = false
  private readonly maxHistorySize: number
  private readonly agentId = 'persistent-trading-agent'
  private readonly sessionId = 'shared-session' // 共享会话 ID

  private constructor(maxHistorySize = 50) {
    super()
    this.maxHistorySize = maxHistorySize
    this.initializeAgent()
    this.loadHistoryFromStorage()
  }

  public static getInstance(maxHistorySize = 50): PersistentAgentService {
    if (!PersistentAgentService.instance) {
      PersistentAgentService.instance = new PersistentAgentService(maxHistorySize)
    }
    return PersistentAgentService.instance
  }

  /**
   * 初始化 Agent 实例
   */
  private initializeAgent() {
    this.agent = mastra.getAgent('tradingAgent')
    if (!this.agent) {
      console.error('❌ Trading agent not found')
      throw new Error('Trading agent not found')
    }
    console.log('✅ Persistent agent initialized')
  }

  /**
   * 从 Mastra Storage 加载历史消息（异步，不阻塞构造函数）
   */
  private loadHistoryFromStorage() {
    // 异步加载，不阻塞构造函数
    ;(async () => {
      try {
        const storage = mastra.getStorage()
        if (!storage) {
          console.warn('⚠️ No storage available, starting with empty history')
          return
        }

        // 从 Mastra storage 获取消息历史
        const messages = await storage.getMessages({
          threadId: this.sessionId,
          resourceId: 'shared-agent',
          format: 'v2',
        })

        // 转换为 AgentMessage 格式
        this.messageHistory = messages.map(msg => {
          // 提取文本内容
          let textContent = ''
          if (msg.content.content) {
            textContent = msg.content.content
          } else if (msg.content.parts && msg.content.parts.length > 0) {
            // 从 parts 中提取文本
            textContent = msg.content.parts
              .filter((part: any) => part.type === 'text')
              .map((part: any) => part.text)
              .join(' ')
          }

          return {
            id: msg.id,
            role: msg.role,
            content: textContent,
            timestamp: new Date(msg.createdAt),
            toolCalls: msg.content.toolInvocations
              ? msg.content.toolInvocations.map((inv: any) => ({
                  id: inv.toolCallId || uuidv4(),
                  toolId: inv.toolName,
                  input: inv.args || {},
                  output: inv.result,
                  error: undefined,
                  duration: undefined,
                  timestamp: new Date(msg.createdAt),
                }))
              : undefined,
            metadata: msg.content.metadata,
          }
        })

        console.log(`✅ Loaded ${this.messageHistory.length} messages from Mastra storage`)
      } catch (error) {
        console.error('❌ Failed to load message history from storage:', error)
        this.messageHistory = []
      }
    })()
  }

  /**
   * 添加消息到队列
   */
  public async enqueueMessage(
    content: string,
    source: 'user' | 'system' | 'trading-bot' = 'user',
    metadata?: Record<string, unknown>
  ): Promise<string> {
    const message: QueuedMessage = {
      id: uuidv4(),
      content,
      source,
      metadata,
      timestamp: new Date(),
    }

    this.messageQueue.push(message)
    console.log(`📥 Message enqueued from ${source}: ${message.id}`)

    // 触发消息入队事件
    this.emit('message-enqueued', message)

    // 开始处理队列
    this.processQueue()

    return message.id
  }

  /**
   * 处理消息队列
   */
  private async processQueue() {
    if (this.isProcessing || this.messageQueue.length === 0) {
      return
    }

    this.isProcessing = true

    while (this.messageQueue.length > 0) {
      const queuedMessage = this.messageQueue.shift()
      if (!queuedMessage) break

      try {
        console.log(`🔄 Processing message: ${queuedMessage.id}`)
        await this.processMessage(queuedMessage)
      } catch (error) {
        console.error(`❌ Error processing message ${queuedMessage.id}:`, error)
        this.emit('error', {
          messageId: queuedMessage.id,
          error: error instanceof Error ? error.message : 'Unknown error',
        })
      }
    }

    this.isProcessing = false
  }

  /**
   * 处理单个消息
   */
  private async processMessage(queuedMessage: QueuedMessage) {
    if (!this.agent) {
      throw new Error('Agent not initialized')
    }

    // 添加用户消息到历史
    const userMessage: AgentMessage = {
      id: queuedMessage.id,
      role: queuedMessage.source === 'user' ? 'user' : 'system',
      content: queuedMessage.content,
      timestamp: queuedMessage.timestamp,
      metadata: queuedMessage.metadata,
    }
    this.addToHistory(userMessage)
    this.emit('message', userMessage)

    // 调用 Agent，使用流式响应
    const startTime = Date.now()
    const toolCalls: ToolCall[] = []

    try {
      const stream = await this.agent.stream(queuedMessage.content, {
        memory: {
          thread: this.sessionId,
          resource: 'shared-agent',
        },
        maxSteps: 10,
        onStepFinish: (step: any) => {
          // 捕获工具调用
          if (step.toolCalls && step.toolCalls.length > 0) {
            for (const toolCallItem of step.toolCalls as any[]) {
              const call: ToolCall = {
                id: uuidv4(),
                toolId: toolCallItem.toolName || 'unknown',
                input: (toolCallItem.args || {}) as Record<string, unknown>,
                output: (toolCallItem.result || undefined) as Record<string, unknown> | undefined,
                error: undefined,
                duration: undefined,
                timestamp: new Date(),
              }

              // Check if the result indicates an error
              if (call.output && typeof call.output === 'object') {
                if ('success' in call.output && call.output.success === false) {
                  call.error = (call.output as { error?: string }).error || 'Tool execution failed'
                }
              }

              toolCalls.push(call)

              // 发射工具调用事件
              this.emit('tool-call', call)
              console.log(`🔧 Tool called: ${call.toolId}`, {
                input: call.input,
                output: call.output,
                error: call.error,
              })
            }
          }
        },
      })

      let fullText = ''

      // 流式发送响应
      for await (const chunk of stream.textStream) {
        fullText += chunk
        this.emit('chunk', {
          messageId: queuedMessage.id,
          chunk,
          timestamp: new Date(),
        })
      }

      const duration = Date.now() - startTime

      // 添加 Assistant 消息到历史
      const assistantMessage: AgentMessage = {
        id: uuidv4(),
        role: 'assistant',
        content: fullText,
        timestamp: new Date(),
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        metadata: {
          duration,
          toolCallCount: toolCalls.length,
        },
      }
      this.addToHistory(assistantMessage)
      this.emit('message', assistantMessage)
      this.emit('complete', {
        messageId: queuedMessage.id,
        response: assistantMessage,
      })

      console.log(
        `✅ Message processed: ${queuedMessage.id} (${duration}ms, ${toolCalls.length} tool calls)`
      )
    } catch (error) {
      console.error(`❌ Agent error:`, error)
      throw error
    }
  }

  /**
   * 添加消息到历史并维护大小限制
   */
  private addToHistory(message: AgentMessage) {
    this.messageHistory.push(message)

    // 保持历史记录在限制范围内
    if (this.messageHistory.length > this.maxHistorySize) {
      this.messageHistory = this.messageHistory.slice(-this.maxHistorySize)
    }
  }

  /**
   * 获取最近的消息历史
   */
  public getRecentMessages(limit = 10): AgentMessage[] {
    return this.messageHistory.slice(-limit)
  }

  /**
   * 获取所有消息历史
   */
  public getAllMessages(): AgentMessage[] {
    return [...this.messageHistory]
  }

  /**
   * 清空历史记录（谨慎使用）
   */
  public clearHistory() {
    this.messageHistory = []
    console.log('🗑️ Message history cleared')
  }

  /**
   * 获取队列状态
   */
  public getQueueStatus() {
    return {
      queueLength: this.messageQueue.length,
      isProcessing: this.isProcessing,
      historySize: this.messageHistory.length,
      maxHistorySize: this.maxHistorySize,
    }
  }
}

// 导出单例实例
export const persistentAgent = PersistentAgentService.getInstance()
