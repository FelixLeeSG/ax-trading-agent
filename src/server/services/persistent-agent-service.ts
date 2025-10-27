import { EventEmitter } from 'events'
import { mastra } from '../mastra'
import type { Agent } from '@mastra/core/agent'
import { v4 as uuidv4 } from 'uuid'
import type { TradingAgentWorkingMemory } from '../mastra/schemas/working-memory.schema'
import { getWorkingMemory, updateWorkingMemory } from '../mastra/utils/working-memory-simple'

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
  metadata?: {
    summary?: string // 执行摘要
    strategyId?: string // 相关策略 ID
    symbol?: string // 交易对
    amount?: number // 金额
    price?: number // 价格
    status?: string // 状态
    [key: string]: unknown // 其他自定义字段
  }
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
  private lastSummaryTimestamp: Date | null = null
  private messagesSinceLastSummary = 0
  private isHistoryLoaded = false // 🔥 新增：跟踪历史是否加载完成
  private historyLoadPromise: Promise<void> | null = null // 🔥 新增：加载Promise

  // 自动调起相关
  private lastActivityTime: Date = new Date()
  private autoTriggerInterval?: NodeJS.Timeout
  private readonly autoTriggerCheckInterval = 60000 // 每 1 分钟检查一次
  private readonly inactivityThreshold = 600000 // 10 分钟无活动则自动调起

  private constructor(maxHistorySize = 20) {
    super()
    this.maxHistorySize = maxHistorySize
    this.initializeAgent()
    this.historyLoadPromise = this.loadHistoryFromStorage() // 🔥 保存 Promise
    this.startAutoTriggerMonitor()
  }

  public static getInstance(maxHistorySize = 20): PersistentAgentService {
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
   * 从 Mastra Storage 加载历史消息
   */
  private async loadHistoryFromStorage(): Promise<void> {
    try {
      const storage = mastra.getStorage()
      if (!storage) {
        console.warn('⚠️ No storage available')
        this.isHistoryLoaded = true
        return
      }

      const messages = await storage.getMessages({
        threadId: this.sessionId,
        resourceId: 'shared-agent',
        format: 'v2',
      })

      this.messageHistory = messages.map(msg => {
        let textContent = ''
        if (msg.content.content) {
          textContent = msg.content.content
        } else if (msg.content.parts && msg.content.parts.length > 0) {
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

      console.log(`✅ Loaded ${this.messageHistory.length} messages`)
      this.isHistoryLoaded = true
    } catch (error) {
      console.error('❌ Failed to load history:', error)
      this.messageHistory = []
      this.isHistoryLoaded = true
    }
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
   * 合并队列中的消息
   * @param maxLength 合并后的最大内容长度
   * @returns 合并后的消息数组
   */
  private mergePendingMessages(maxLength = 4000): QueuedMessage[] {
    if (this.messageQueue.length === 0) {
      return []
    }

    const messagesToMerge: QueuedMessage[] = []
    let totalLength = 0

    // 从队列中取出消息，直到达到长度限制
    while (this.messageQueue.length > 0) {
      const nextMessage = this.messageQueue[0]
      const nextLength = nextMessage.content.length

      // 如果这是第一条消息，或者加上它不会超过限制，就取出来
      if (messagesToMerge.length === 0 || totalLength + nextLength <= maxLength) {
        this.messageQueue.shift()
        messagesToMerge.push(nextMessage)
        totalLength += nextLength
      } else {
        // 超过限制，停止合并
        break
      }
    }

    console.log(`📦 Merged ${messagesToMerge.length} messages (total length: ${totalLength} chars)`)
    return messagesToMerge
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
      // 合并多条消息
      const messagesToProcess = this.mergePendingMessages()
      if (messagesToProcess.length === 0) break

      try {
        if (messagesToProcess.length === 1) {
          // 单条消息，直接处理
          console.log(`🔄 Processing single message: ${messagesToProcess[0].id}`)
          await this.processMessage(messagesToProcess[0])
        } else {
          // 多条消息，合并处理
          console.log(`🔄 Processing ${messagesToProcess.length} merged messages`)
          await this.processMergedMessages(messagesToProcess)
        }
      } catch (error) {
        console.error(`❌ Error processing messages:`, error)
        this.emit('error', {
          error: error instanceof Error ? error.message : 'Unknown error',
        })
      }
    }

    this.isProcessing = false
  }

  /**
   * 处理合并的多条消息
   */
  private async processMergedMessages(messages: QueuedMessage[]) {
    if (!this.agent) {
      throw new Error('Agent not initialized')
    }

    if (messages.length === 0) {
      return
    }

    // 更新最后活动时间
    this.lastActivityTime = new Date()

    // 构建合并后的消息内容
    const mergedContent = messages
      .map((msg, index) => {
        const timestamp = msg.timestamp.toLocaleTimeString('zh-CN')
        const sourceLabel =
          msg.source === 'user' ? '用户' : msg.source === 'trading-bot' ? '交易机器人' : '系统'
        return `【消息 ${index + 1}】来自 ${sourceLabel} (${timestamp})\n${msg.content}`
      })
      .join('\n\n---\n\n')

    const mergedMessage: QueuedMessage = {
      id: uuidv4(),
      content: `以下是 ${messages.length} 条累积的消息，请综合处理：\n\n${mergedContent}`,
      source: 'system',
      metadata: {
        merged: true,
        originalMessageIds: messages.map(m => m.id),
        originalSources: messages.map(m => m.source),
        messageCount: messages.length,
      },
      timestamp: new Date(),
    }

    // 添加所有原始消息到历史
    for (const msg of messages) {
      const userMessage: AgentMessage = {
        id: msg.id,
        role: msg.source === 'user' ? 'user' : 'system',
        content: msg.content,
        timestamp: msg.timestamp,
        metadata: {
          source: msg.source,
          mergedInto: mergedMessage.id,
          ...msg.metadata,
        },
      }
      this.addToHistory(userMessage)
      this.emit('message', userMessage)
    }

    console.log(
      `🔄 Processing merged message (${messages.length} original messages): ${mergedMessage.id}`
    )

    // 生成 assistant message ID
    const assistantMessageId = uuidv4()

    // 发送开始处理事件
    this.emit('processing-start', {
      messageId: assistantMessageId,
      userMessageId: mergedMessage.id,
      timestamp: new Date(),
      merged: true,
      messageCount: messages.length,
    })

    // 调用 Agent，使用流式响应
    const startTime = Date.now()
    const toolCalls: ToolCall[] = []
    let stepCount = 0
    let consecutiveToolFailures = 0 // 连续工具失败计数
    const maxConsecutiveFailures = 3 // 最大连续失败次数

    try {
      const stream = await this.agent.stream(mergedMessage.content, {
        memory: {
          thread: this.sessionId,
          resource: 'shared-agent',
        },
        maxSteps: 5,
        onStepFinish: (step: any) => {
          try {
            stepCount++
            this.emit('step-progress', {
              messageId: assistantMessageId,
              stepNumber: stepCount,
              stepType: step.toolCalls && step.toolCalls.length > 0 ? 'tool-call' : 'reasoning',
              timestamp: new Date(),
            })

            // 捕获工具调用
            if (step.toolCalls && step.toolCalls.length > 0) {
              for (const toolCallItem of step.toolCalls as any[]) {
                try {
                  const toolCallId = uuidv4()
                  const toolName =
                    toolCallItem.toolName ||
                    toolCallItem.name ||
                    toolCallItem.tool ||
                    toolCallItem.type ||
                    'unknown'

                  const input = (toolCallItem.args || toolCallItem.arguments || {}) as Record<
                    string,
                    unknown
                  >
                  let output = (toolCallItem.result || toolCallItem.output || undefined) as
                    | Record<string, unknown>
                    | undefined

                  // 🔥 检查工具是否存在或执行失败
                  let error: string | undefined

                  // 检查 Mastra 框架级别的错误（工具不存在等）
                  if (toolCallItem.error) {
                    error = typeof toolCallItem.error === 'string'
                      ? toolCallItem.error
                      : toolCallItem.error.message || 'Unknown tool error'

                    // 特殊处理工具不存在错误
                    if (error && (error.includes('not found') || (error.includes('Tool') && error.includes('not found')))) {
                      console.error(`❌ Tool not found: ${toolName}`)
                      error = `工具 "${toolName}" 不存在或未注册。请检查工具配置。`
                      output = { success: false, error }
                    }
                  } else if (output && typeof output === 'object') {
                    // 检查工具执行返回的错误
                    if ('success' in output && output.success === false) {
                      error = (output as { error?: string }).error || 'Tool execution failed'
                    }
                  }

                  // 🔥 更新连续失败计数
                  if (error) {
                    consecutiveToolFailures++
                    console.warn(
                      `⚠️ Tool failure ${consecutiveToolFailures}/${maxConsecutiveFailures}: ${toolName} - ${error}`
                    )
                  } else {
                    consecutiveToolFailures = 0 // 重置计数
                  }

                  const metadata = this.extractToolMetadata(toolName, input, output, error)

                  const call: ToolCall = {
                    id: toolCallId,
                    toolId: toolName,
                    input,
                    output,
                    error,
                    duration:
                      step.finishTime && step.startTime ? step.finishTime - step.startTime : undefined,
                    timestamp: new Date(),
                    metadata,
                  }

                  toolCalls.push(call)

                  this.emit('tool-call', {
                    messageId: assistantMessageId,
                    toolCall: call,
                  })

                  console.log(`🔧 Tool called: ${call.toolId}`, {
                    assistantMessageId,
                    input: call.input,
                    output: call.output,
                    error: call.error,
                    duration: call.duration,
                    metadata: call.metadata,
                  })
                } catch (toolError) {
                  // 🔥 捕获单个工具处理错误，不影响其他工具
                  console.error('❌ Error processing tool call:', toolError)
                  const errorToolCall: ToolCall = {
                    id: uuidv4(),
                    toolId: 'unknown',
                    input: {},
                    error: toolError instanceof Error ? toolError.message : 'Unknown error processing tool call',
                    timestamp: new Date(),
                  }
                  toolCalls.push(errorToolCall)
                  this.emit('tool-call', {
                    messageId: assistantMessageId,
                    toolCall: errorToolCall,
                  })
                  consecutiveToolFailures++
                }
              }

              // 🔥 检查连续失败是否超过阈值
              if (consecutiveToolFailures >= maxConsecutiveFailures) {
                console.error(
                  `🚨 Too many consecutive tool failures (${consecutiveToolFailures}), Agent may need intervention`
                )
              }
            }
          } catch (stepError) {
            // 🔥 捕获整个 step 处理错误，确保不影响 Agent stream
            console.error('❌ Error in onStepFinish callback:', stepError)
            this.emit('error', {
              messageId: assistantMessageId,
              error: `Step processing error: ${stepError instanceof Error ? stepError.message : 'Unknown error'}`,
            })
          }
        },
      })

      let fullText = ''

      // 流式发送响应
      for await (const chunk of stream.textStream) {
        fullText += chunk
        this.emit('chunk', {
          messageId: assistantMessageId,
          chunk,
          timestamp: new Date(),
        })
      }

      const duration = Date.now() - startTime

      // 构建增强的 metadata
      const successCount = toolCalls.filter(tc => !tc.error).length
      const failureCount = toolCalls.filter(tc => tc.error).length
      const strategyIds = new Set(
        toolCalls.map(tc => tc.metadata?.strategyId).filter((id): id is string => !!id)
      )
      const symbols = new Set(
        toolCalls.map(tc => tc.metadata?.symbol).filter((s): s is string => !!s)
      )

      const summaries = toolCalls.map(tc => tc.metadata?.summary).filter(Boolean)

      // 🔥 增强响应内容，处理工具失败情况
      let finalContent = fullText

      // 如果有工具失败，添加错误总结
      if (failureCount > 0) {
        const failedTools = toolCalls.filter(tc => tc.error)
        const errorSummary = failedTools
          .map(tc => `- **${tc.toolId}**: ${tc.error}`)
          .join('\n')

        // 如果 Agent 没有输出任何内容，或内容很短，添加错误总结
        if (!fullText || fullText.trim().length < 50) {
          finalContent = `⚠️ **部分操作执行失败**\n\n执行过程中遇到了 ${failureCount} 个工具错误：\n\n${errorSummary}\n\n${fullText || '请检查错误详情或重试。'}`
        } else {
          // 如果 Agent 有输出，在末尾添加警告
          finalContent = `${fullText}\n\n---\n\n⚠️ **注意**: 执行过程中有 ${failureCount} 个工具调用失败，请查看工具调用详情。`
        }
      } else if (toolCalls.length === 0 && (!fullText || fullText.trim().length < 20)) {
        // 🔥 如果没有工具调用且没有有意义的输出，给出提示
        finalContent = fullText || '⚠️ 无法处理该请求，请检查输入或稍后重试。'
      }

      const assistantMessage: AgentMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: finalContent,
        timestamp: new Date(),
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        metadata: {
          duration,
          toolCallCount: toolCalls.length,
          successCount,
          failureCount,
          strategyIds: Array.from(strategyIds),
          symbols: Array.from(symbols),
          summaries,
          merged: true,
          originalMessageCount: messages.length,
          originalMessageIds: messages.map(m => m.id),
          hasError: failureCount > 0,
        },
      }
      this.addToHistory(assistantMessage)
      this.emit('message', assistantMessage)
      this.emit('complete', {
        messageId: assistantMessageId,
        response: assistantMessage,
      })

      console.log(
        `✅ Merged messages processed: ${mergedMessage.id} (${duration}ms, ${toolCalls.length} tool calls, ${successCount} success, ${failureCount} failed)`
      )

      // 增加消息计数
      this.messagesSinceLastSummary += messages.length + 1 // 原始消息 + assistant
    } catch (error) {
      console.error(`❌ Agent error:`, error)

      let errorMessage = '处理消息时发生错误'

      if (error instanceof Error) {
        if (error.message.includes('Key limit exceeded') || error.message.includes('quota')) {
          errorMessage = '⚠️ API 额度已用尽，请检查 OpenRouter API key 配置或充值额度'
        } else if (error.message.includes('API')) {
          errorMessage = `API 调用失败: ${error.message}`
        } else {
          errorMessage = error.message
        }
      }

      const errorMessageObj: AgentMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: `❌ **错误**: ${errorMessage}\n\n请检查服务配置或联系管理员。`,
        timestamp: new Date(),
        metadata: {
          error: true,
          errorType: error instanceof Error ? error.constructor.name : 'UnknownError',
          errorMessage,
          merged: true,
          originalMessageCount: messages.length,
        },
      }

      this.addToHistory(errorMessageObj)
      this.emit('message', errorMessageObj)
      this.emit('error', {
        messageId: assistantMessageId,
        error: errorMessage,
      })
      this.emit('complete', {
        messageId: assistantMessageId,
        response: errorMessageObj,
      })

      console.log('❌ Error handled and sent to frontend')
    }
  }

  /**
   * 从工具调用中提取业务元数据
   */
  private extractToolMetadata(
    toolId: string,
    input: Record<string, unknown>,
    output?: Record<string, unknown>,
    error?: string
  ): ToolCall['metadata'] {
    const metadata: ToolCall['metadata'] = {}

    // 根据不同工具提取关键信息
    switch (toolId) {
      case 'open_position':
        metadata.symbol = input.symbol as string
        metadata.amount = input.amountUsdt as number
        const side = (input.side as string) === 'long' ? '多' : '空'
        metadata.summary = error
          ? `❌ 开${side}失败: ${input.symbol} (${input.amountUsdt} USDT)`
          : `✅ 开${side}成功: ${input.symbol} (${input.amountUsdt} USDT)`
        break

      case 'close_position':
        metadata.symbol = input.symbol as string
        metadata.summary = error ? `❌ 平仓失败: ${input.symbol}` : `✅ 平仓成功: ${input.symbol}`
        break

      case 'get_position':
        metadata.symbol = input.symbol as string
        metadata.summary = `📊 查询仓位: ${input.symbol}`
        break

      case 'get_portfolio_summary':
        const totalPnl = output?.data
          ? ((output.data as any).totalRealizedPnl || 0) +
            ((output.data as any).totalUnrealizedPnl || 0)
          : 0
        metadata.summary = `💼 投资组合摘要 (总PnL: ${totalPnl.toFixed(2)} USDT)`
        break

      case 'get_market_data':
        metadata.symbol = input.symbol as string
        const price = output?.data
          ? Array.isArray(output.data)
            ? (output.data[0] as any)?.markPrice
            : (output.data as any)?.markPrice
          : undefined
        metadata.price = price
        metadata.summary = input.symbol
          ? `📈 ${input.symbol} 市场数据 (价格: ${price || 'N/A'})`
          : `📈 市场数据 (${output?.count || 0} 个币种)`
        break

      // 市场信号工具
      case 'get_market_signals':
        const signalCount = output?.count || 0
        metadata.summary = `🔔 获取市场信号: ${signalCount} 个信号`
        break

      case 'get_current_prices':
        const pricesCount = output?.count || 0
        metadata.summary = `💹 获取实时价格: ${pricesCount} 个币种`
        break

      case 'analyze_market_signal':
        const analyzeSymbol = input.symbol as string
        metadata.symbol = analyzeSymbol
        metadata.summary = `🔍 分析市场信号: ${analyzeSymbol}`
        break

      case 'mark_signal_processed':
        const signalId = input.signalId as string
        const action = input.action as string
        metadata.summary = `✓ 标记信号已处理 (${action})`
        break

      // 技术分析工具
      case 'get_kline_data':
        const klineSymbol = input.symbol as string
        const days = input.days || 7
        metadata.symbol = klineSymbol
        metadata.summary = `📊 获取K线数据: ${klineSymbol} (${days}天)`
        break

      case 'get_technical_indicators':
        const indicatorSymbol = input.symbol as string
        metadata.symbol = indicatorSymbol
        metadata.summary = `📉 计算技术指标: ${indicatorSymbol}`
        break

      case 'analyze_technicals':
        const techSymbol = input.symbol as string
        metadata.symbol = techSymbol
        // 尝试从输出中获取趋势和置信度
        const trend = output?.data ? (output.data as any).trend : undefined
        const confidence = output?.data ? (output.data as any).confidence : undefined
        metadata.summary = confidence
          ? `🎯 技术分析: ${techSymbol} (${trend}, ${confidence}%)`
          : `🎯 技术分析: ${techSymbol}`
        break

      default:
        metadata.summary = `🔧 ${toolId}`
    }

    return metadata
  }

  /**
   * 处理单个消息
   */
  private async processMessage(queuedMessage: QueuedMessage) {
    if (!this.agent) {
      throw new Error('Agent not initialized')
    }

    // 更新最后活动时间
    this.lastActivityTime = new Date()

    // 添加用户消息到历史
    const userMessage: AgentMessage = {
      id: queuedMessage.id,
      role: queuedMessage.source === 'user' ? 'user' : 'system',
      content: queuedMessage.content,
      timestamp: queuedMessage.timestamp,
      metadata: {
        source: queuedMessage.source,
        ...queuedMessage.metadata,
      },
    }
    this.addToHistory(userMessage)
    this.emit('message', userMessage)

    // 🔥 关键修复：提前生成 assistant message ID，确保所有事件使用同一个 ID
    const assistantMessageId = uuidv4()

    // 🔥 新增：发送开始处理事件
    this.emit('processing-start', {
      messageId: assistantMessageId,
      userMessageId: queuedMessage.id,
      timestamp: new Date(),
    })

    // 调用 Agent，使用流式响应
    const startTime = Date.now()
    const toolCalls: ToolCall[] = []
    let stepCount = 0
    let consecutiveToolFailures = 0 // 连续工具失败计数
    const maxConsecutiveFailures = 3 // 最大连续失败次数

    try {
      const stream = await this.agent.stream(queuedMessage.content, {
        memory: {
          thread: this.sessionId,
          resource: 'shared-agent',
        },
        maxSteps: 5, // 减少最大步数以降低费用
        onStepFinish: (step: any) => {
          try {
            stepCount++
            // 🔥 新增：发送步骤进度事件
            this.emit('step-progress', {
              messageId: assistantMessageId,
              stepNumber: stepCount,
              stepType: step.toolCalls && step.toolCalls.length > 0 ? 'tool-call' : 'reasoning',
              timestamp: new Date(),
            })
            // 捕获工具调用
            if (step.toolCalls && step.toolCalls.length > 0) {
              for (const toolCallItem of step.toolCalls as any[]) {
                try {
                  const toolCallId = uuidv4()

                  // 🔥 修复：尝试多个可能的字段名来获取工具名称
                  const toolName =
                    toolCallItem.toolName ||
                    toolCallItem.name ||
                    toolCallItem.tool ||
                    toolCallItem.type ||
                    'unknown'

                  const input = (toolCallItem.args || toolCallItem.arguments || {}) as Record<
                    string,
                    unknown
                  >
                  let output = (toolCallItem.result || toolCallItem.output || undefined) as
                    | Record<string, unknown>
                    | undefined

                  // 🔥 检查工具是否存在或执行失败
                  let error: string | undefined

                  // 检查 Mastra 框架级别的错误（工具不存在等）
                  if (toolCallItem.error) {
                    error = typeof toolCallItem.error === 'string'
                      ? toolCallItem.error
                      : toolCallItem.error.message || 'Unknown tool error'

                    // 特殊处理工具不存在错误
                    if (error && (error.includes('not found') || (error.includes('Tool') && error.includes('not found')))) {
                      console.error(`❌ Tool not found: ${toolName}`)
                      error = `工具 "${toolName}" 不存在或未注册。请检查工具配置。`
                      output = { success: false, error }
                    }
                  } else if (output && typeof output === 'object') {
                    // 检查工具执行返回的错误
                    if ('success' in output && output.success === false) {
                      error = (output as { error?: string }).error || 'Tool execution failed'
                    }
                  }

                  // 🔥 更新连续失败计数
                  if (error) {
                    consecutiveToolFailures++
                    console.warn(
                      `⚠️ Tool failure ${consecutiveToolFailures}/${maxConsecutiveFailures}: ${toolName} - ${error}`
                    )
                  } else {
                    consecutiveToolFailures = 0 // 重置计数
                  }

                  // 提取业务元数据
                  const metadata = this.extractToolMetadata(toolName, input, output, error)

                  const call: ToolCall = {
                    id: toolCallId,
                    toolId: toolName,
                    input,
                    output,
                    error,
                    duration:
                      step.finishTime && step.startTime ? step.finishTime - step.startTime : undefined,
                    timestamp: new Date(),
                    metadata,
                  }

                  toolCalls.push(call)

                  // 🔥 修复：使用 assistant message ID 而不是用户消息 ID
                  this.emit('tool-call', {
                    messageId: assistantMessageId,
                    toolCall: call,
                  })
                  console.log(`🔧 Tool called: ${call.toolId}`, {
                    assistantMessageId,
                    input: call.input,
                    output: call.output,
                    error: call.error,
                    duration: call.duration,
                    metadata: call.metadata,
                  })
                } catch (toolError) {
                  // 🔥 捕获单个工具处理错误，不影响其他工具
                  console.error('❌ Error processing tool call:', toolError)
                  const errorToolCall: ToolCall = {
                    id: uuidv4(),
                    toolId: 'unknown',
                    input: {},
                    error: toolError instanceof Error ? toolError.message : 'Unknown error processing tool call',
                    timestamp: new Date(),
                  }
                  toolCalls.push(errorToolCall)
                  this.emit('tool-call', {
                    messageId: assistantMessageId,
                    toolCall: errorToolCall,
                  })
                  consecutiveToolFailures++
                }
              }

              // 🔥 检查连续失败是否超过阈值
              if (consecutiveToolFailures >= maxConsecutiveFailures) {
                console.error(
                  `🚨 Too many consecutive tool failures (${consecutiveToolFailures}), Agent may need intervention`
                )
              }
            }
          } catch (stepError) {
            // 🔥 捕获整个 step 处理错误，确保不影响 Agent stream
            console.error('❌ Error in onStepFinish callback:', stepError)
            this.emit('error', {
              messageId: assistantMessageId,
              error: `Step processing error: ${stepError instanceof Error ? stepError.message : 'Unknown error'}`,
            })
          }
        },
      })

      let fullText = ''

      // 流式发送响应
      for await (const chunk of stream.textStream) {
        fullText += chunk
        // 🔥 修复：使用 assistant message ID
        this.emit('chunk', {
          messageId: assistantMessageId,
          chunk,
          timestamp: new Date(),
        })
      }

      const duration = Date.now() - startTime

      // 构建增强的 metadata
      const successCount = toolCalls.filter(tc => !tc.error).length
      const failureCount = toolCalls.filter(tc => tc.error).length
      const strategyIds = new Set(
        toolCalls.map(tc => tc.metadata?.strategyId).filter((id): id is string => !!id)
      )
      const symbols = new Set(
        toolCalls.map(tc => tc.metadata?.symbol).filter((s): s is string => !!s)
      )

      // 生成执行摘要
      const summaries = toolCalls.map(tc => tc.metadata?.summary).filter(Boolean)

      // 🔥 增强响应内容，处理工具失败情况
      let finalContent = fullText

      // 如果有工具失败，添加错误总结
      if (failureCount > 0) {
        const failedTools = toolCalls.filter(tc => tc.error)
        const errorSummary = failedTools
          .map(tc => `- **${tc.toolId}**: ${tc.error}`)
          .join('\n')

        // 如果 Agent 没有输出任何内容，或内容很短，添加错误总结
        if (!fullText || fullText.trim().length < 50) {
          finalContent = `⚠️ **部分操作执行失败**\n\n执行过程中遇到了 ${failureCount} 个工具错误：\n\n${errorSummary}\n\n${fullText || '请检查错误详情或重试。'}`
        } else {
          // 如果 Agent 有输出，在末尾添加警告
          finalContent = `${fullText}\n\n---\n\n⚠️ **注意**: 执行过程中有 ${failureCount} 个工具调用失败，请查看工具调用详情。`
        }
      } else if (toolCalls.length === 0 && (!fullText || fullText.trim().length < 20)) {
        // 🔥 如果没有工具调用且没有有意义的输出，给出提示
        finalContent = fullText || '⚠️ 无法处理该请求，请检查输入或稍后重试。'
      }

      // 🔥 修复：使用提前生成的 assistant message ID
      const assistantMessage: AgentMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: finalContent,
        timestamp: new Date(),
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        metadata: {
          duration,
          toolCallCount: toolCalls.length,
          successCount,
          failureCount,
          strategyIds: Array.from(strategyIds),
          symbols: Array.from(symbols),
          summaries,
          userIntent: queuedMessage.content.substring(0, 100), // 用户意图简述
          hasError: failureCount > 0,
        },
      }
      this.addToHistory(assistantMessage)
      this.emit('message', assistantMessage)
      this.emit('complete', {
        messageId: assistantMessageId, // 🔥 修复：使用 assistant message ID
        response: assistantMessage,
      })

      console.log(
        `✅ Message processed: ${queuedMessage.id} (${duration}ms, ${toolCalls.length} tool calls, ${successCount} success, ${failureCount} failed)`
      )

      // 增加消息计数
      this.messagesSinceLastSummary += 2 // user + assistant

      // 🔥 禁用自动对话摘要以降低费用
      // await this.summarizeConversation(queuedMessage.source === 'user' ? 'user_question' : 'signal')
    } catch (error) {
      console.error(`❌ Agent error:`, error)

      // 🔥 改进：将错误信息发送给前端
      let errorMessage = '处理消息时发生错误'

      if (error instanceof Error) {
        // 检查是否是 API 额度错误
        if (error.message.includes('Key limit exceeded') || error.message.includes('quota')) {
          errorMessage = '⚠️ API 额度已用尽，请检查 OpenRouter API key 配置或充值额度'
        } else if (error.message.includes('API')) {
          errorMessage = `API 调用失败: ${error.message}`
        } else {
          errorMessage = error.message
        }
      }

      // 发送错误消息给前端
      const errorMessageObj: AgentMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: `❌ **错误**: ${errorMessage}\n\n请检查服务配置或联系管理员。`,
        timestamp: new Date(),
        metadata: {
          error: true,
          errorType: error instanceof Error ? error.constructor.name : 'UnknownError',
          errorMessage,
        },
      }

      this.addToHistory(errorMessageObj)
      this.emit('message', errorMessageObj)
      this.emit('error', {
        messageId: assistantMessageId,
        error: errorMessage,
      })
      this.emit('complete', {
        messageId: assistantMessageId,
        response: errorMessageObj,
      })

      // 不再抛出错误，避免中断队列处理
      console.log('❌ Error handled and sent to frontend')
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
   * 获取最近的消息历史（支持分页）
   * @param limit 返回的消息数量
   * @param offset 从倒数第几条开始（0 表示最新的消息）
   * @returns 消息数组，按时间顺序排列
   *
   * 示例：
   * - offset=0, limit=50: 返回最后50条消息
   * - offset=50, limit=50: 返回倒数第50-100条消息
   */
  public async getRecentMessages(limit = 10, offset = 0): Promise<AgentMessage[]> {
    // 等待历史加载完成
    if (this.historyLoadPromise && !this.isHistoryLoaded) {
      await this.historyLoadPromise
    }

    // 计算切片的起始和结束位置
    const start = -(offset + limit)
    const end = offset === 0 ? undefined : -offset

    return this.messageHistory.slice(start, end)
  }

  /**
   * 获取消息总数
   */
  public async getTotalMessageCount(): Promise<number> {
    // 等待历史加载完成
    if (this.historyLoadPromise && !this.isHistoryLoaded) {
      await this.historyLoadPromise
    }
    return this.messageHistory.length
  }

  /**
   * 获取所有消息历史
   */
  public async getAllMessages(): Promise<AgentMessage[]> {
    if (this.historyLoadPromise && !this.isHistoryLoaded) {
      await this.historyLoadPromise
    }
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

  /**
   * 总结对话内容并更新到 Working Memory
   * 在每次外部输入（用户提问或信号）后触发
   */
  private async summarizeConversation(triggerType: 'signal' | 'user_question' | 'periodic') {
    try {
      if (!this.agent) {
        console.warn('⚠️ Agent not initialized, skipping conversation summary')
        return
      }

      // 获取最近的消息（用于生成摘要）
      const recentMessages = await this.getRecentMessages(10)
      if (recentMessages.length === 0) {
        return
      }

      console.log(`📝 Generating conversation summary (trigger: ${triggerType})`)

      // 获取当前 Working Memory
      const currentMemory = (await getWorkingMemory(
        this.sessionId,
        'shared-agent'
      )) as TradingAgentWorkingMemory
      const previousSummaries = currentMemory.conversationSummaries || []

      // 获取最近的一次总结作为累积上下文
      const lastSummary = previousSummaries[previousSummaries.length - 1]

      // 构建总结提示词
      const summaryPrompt = `总结对话，返回JSON：
{
  "currentRoundSummary": "本轮摘要（1-2句）",
  "cumulativeContext": "累积上下文（2-3句）",
  "keyDecisions": ["决策1","决策2"],
  "keyActions": ["行动1","行动2"],
  "importantInfo": ["重要信息1","重要信息2"]
}

上次：${lastSummary?.cumulativeContext || '首次'}

本轮：
${recentMessages.map(msg => `[${msg.role}]:${msg.content.substring(0, 100)}`).join('\n')}

工具：${recentMessages
        .filter(m => m.toolCalls?.length)
        .flatMap(m => m.toolCalls?.map(tc => tc.metadata?.summary || tc.toolId))
        .join(',')}`

      // 使用 Agent 生成总结（不使用 stream，直接获取结果）
      const summaryResponse = await this.agent.generate(summaryPrompt.trim(), {
        memory: {
          thread: this.sessionId,
          resource: 'shared-agent',
        },
        maxSteps: 1,
      })

      // 解析 JSON 响应
      let summaryData: {
        currentRoundSummary: string
        cumulativeContext: string
        keyDecisions: string[]
        keyActions: string[]
        importantInfo: string[]
      }

      try {
        // 尝试从响应中提取 JSON
        const responseText = summaryResponse.text || ''
        const jsonMatch = responseText.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          summaryData = JSON.parse(jsonMatch[0])
        } else {
          throw new Error('No JSON found in response')
        }
      } catch (parseError) {
        console.error('❌ Failed to parse summary JSON:', parseError)
        // 使用默认值
        summaryData = {
          currentRoundSummary: recentMessages.map(m => m.content.substring(0, 50)).join('; '),
          cumulativeContext: lastSummary?.cumulativeContext || '对话刚开始',
          keyDecisions: [],
          keyActions: recentMessages
            .filter(m => m.toolCalls && m.toolCalls.length > 0)
            .flatMap(m => m.toolCalls?.map(tc => tc.metadata?.summary || tc.toolId) || []),
          importantInfo: [],
        }
      }

      // 创建新的对话总结
      const newSummary = {
        timestamp: new Date().toISOString(),
        triggerType,
        currentRoundSummary: summaryData.currentRoundSummary,
        cumulativeContext: summaryData.cumulativeContext,
        keyDecisions: summaryData.keyDecisions,
        keyActions: summaryData.keyActions,
        importantInfo: summaryData.importantInfo,
        messageCount: this.messagesSinceLastSummary,
      }

      // 更新 Working Memory
      const updatedSummaries = [...previousSummaries, newSummary]
      // 保持最多 10 条总结
      const trimmedSummaries = updatedSummaries.slice(-10)

      await updateWorkingMemory(this.sessionId, 'shared-agent', {
        ...currentMemory,
        conversationSummaries: trimmedSummaries,
      })

      // 重置计数器
      this.lastSummaryTimestamp = new Date()
      this.messagesSinceLastSummary = 0

      console.log('✅ Conversation summary saved to Working Memory')
      console.log('📊 Summary:', {
        triggerType,
        messageCount: newSummary.messageCount,
        keyDecisions: newSummary.keyDecisions.length,
        keyActions: newSummary.keyActions.length,
        importantInfo: newSummary.importantInfo.length,
      })

      // 发射总结完成事件
      this.emit('summary-generated', newSummary)
    } catch (error) {
      console.error('❌ Failed to generate conversation summary:', error)
      // 不抛出错误，避免影响主流程
    }
  }

  /**
   * 启动自动调起监控器
   */
  private startAutoTriggerMonitor() {
    this.autoTriggerInterval = setInterval(() => {
      this.checkAndAutoTrigger()
    }, this.autoTriggerCheckInterval)

    console.log('✅ Auto-trigger monitor started')
    console.log(`   Check interval: ${this.autoTriggerCheckInterval / 1000}s`)
    console.log(`   Inactivity threshold: ${this.inactivityThreshold / 1000}s`)
  }

  /**
   * 停止自动调起监控器
   */
  public stopAutoTriggerMonitor() {
    if (this.autoTriggerInterval) {
      clearInterval(this.autoTriggerInterval)
      this.autoTriggerInterval = undefined
      console.log('🛑 Auto-trigger monitor stopped')
    }
  }

  /**
   * 检查是否需要自动调起
   */
  private async checkAndAutoTrigger() {
    try {
      const now = new Date()
      const timeSinceLastActivity = now.getTime() - this.lastActivityTime.getTime()

      // 如果正在处理消息，不自动调起
      if (this.isProcessing) {
        return
      }

      // 如果距离上次活动超过阈值，自动调起
      if (timeSinceLastActivity >= this.inactivityThreshold) {
        console.log(`⏰ Auto-trigger: ${timeSinceLastActivity / 1000}s since last activity`)
        await this.autoTriggerWithMarketData()
      }
    } catch (error) {
      console.error('❌ Auto-trigger check failed:', error)
    }
  }

  /**
   * 自动调起：获取最新行情并发送给 Agent
   */
  private async autoTriggerWithMarketData() {
    try {
      // 获取最新市场摘要
      const marketSummary = await this.getLatestMarketSummary()

      // 获取市场信号摘要
      const signalsSummary = await this.getMarketSignalsSummary()

      // 构建自动调起消息
      const message = `【自动市场更新】

${marketSummary}

${signalsSummary}

💡 建议操作：
1. 如果有高强度信号，使用 analyze_technicals 进行技术分析
2. 检查当前仓位风险，使用 get_portfolio_summary
3. 评估是否有合适的交易机会

请根据当前市场情况，评估是否需要调整现有策略或开启新的交易机会。`

      console.log('🤖 Auto-triggering agent with market data...')

      // 发送消息到队列（标记为 system 来源）
      await this.enqueueMessage(message, 'system', {
        autoTriggered: true,
        triggerReason: 'inactivity',
      })
    } catch (error) {
      console.error('❌ Auto-trigger with market data failed:', error)
    }
  }

  /**
   * 获取最新市场摘要
   */
  private async getLatestMarketSummary(): Promise<string> {
    try {
      // 动态导入 TradingBot 以避免循环依赖
      const { TradingBot } = await import('./trading-bot')
      const tradingBot = TradingBot.getInstance()

      // 获取主要币种的市场数据
      const symbols = ['BTC', 'ETH', 'SOL']
      const marketDataPromises = symbols.map(symbol =>
        tradingBot.getMarketData(symbol).catch(err => {
          console.error(`Failed to get market data for ${symbol}:`, err)
          return null
        })
      )

      const marketDataResults = await Promise.all(marketDataPromises)

      // 构建市场摘要
      const lines: string[] = ['📊 当前市场行情：']

      marketDataResults.forEach((data, index) => {
        if (data && !Array.isArray(data)) {
          lines.push(`- ${data.symbol}: $${data.markPrice.toFixed(2)}`)
        } else {
          lines.push(`- ${symbols[index]}: 数据获取失败`)
        }
      })

      // 获取当前持仓情况
      const positions = await tradingBot.getRealPositions()
      if (positions.totalPositions > 0) {
        lines.push('')
        lines.push('💼 当前持仓：')
        positions.positions.forEach(pos => {
          const pnlEmoji = pos.unrealizedPnl > 0 ? '📈' : '📉'
          lines.push(
            `${pnlEmoji} ${pos.symbol} ${pos.side === 'long' ? '做多' : '做空'}: ` +
              `${pos.size} (${pos.leverage}x), ` +
              `入场价: $${pos.entryPrice.toFixed(2)}, ` +
              `未实现盈亏: $${pos.unrealizedPnl.toFixed(2)}`
          )
        })
      } else {
        lines.push('')
        lines.push('💼 当前无持仓')
      }

      return lines.join('\n')
    } catch (error) {
      console.error('❌ Failed to get market summary:', error)
      return '市场数据获取失败，请检查交易服务状态。'
    }
  }

  /**
   * 获取市场信号摘要
   */
  private async getMarketSignalsSummary(): Promise<string> {
    try {
      // 动态导入信号检测器以避免循环依赖
      const { SignalDetectorService } = await import('./market-signal/signal-detector.service')

      const detector = new SignalDetectorService(
        {
          priceBreakoutThreshold: 5,
          priceBreakout1hThreshold: 2,
          fearThreshold: 25,
          greedThreshold: 75,
          btcDominanceHigh: 60,
          btcDominanceLow: 50,
          signalCooldown: 60,
        },
        process.env.COINGECKO_API_KEY
      )

      // 扫描市场
      const { signals } = await detector.scanMarket(['bitcoin', 'ethereum', 'solana'])

      if (signals.length === 0) {
        return '\n🔔 市场信号：\n当前无重要信号'
      }

      // 按强度分类
      const highSignals = signals.filter(s => s.strength === 'high')
      const mediumSignals = signals.filter(s => s.strength === 'medium')
      const lowSignals = signals.filter(s => s.strength === 'low')

      const lines: string[] = ['\n🔔 市场信号：']

      if (highSignals.length > 0) {
        lines.push(`\n🔥 高强度信号 (${highSignals.length}个)：`)
        highSignals.slice(0, 3).forEach(signal => {
          const actionEmoji =
            signal.action === 'buy' ? '🟢' : signal.action === 'sell' ? '🔴' : '⚪️'
          lines.push(`${actionEmoji} ${signal.symbol} - ${signal.reason}`)
        })
      }

      if (mediumSignals.length > 0) {
        lines.push(`\n⚡️ 中等强度信号 (${mediumSignals.length}个)`)
      }

      if (lowSignals.length > 0) {
        lines.push(`\n💡 低强度信号 (${lowSignals.length}个)`)
      }

      return lines.join('\n')
    } catch (error) {
      console.error('❌ Failed to get market signals:', error)
      return '\n🔔 市场信号：\n信号检测失败'
    }
  }

  /**
   * 获取自动调起状态
   */
  public getAutoTriggerStatus() {
    const now = new Date()
    const timeSinceLastActivity = now.getTime() - this.lastActivityTime.getTime()

    return {
      enabled: !!this.autoTriggerInterval,
      lastActivityTime: this.lastActivityTime,
      timeSinceLastActivity: timeSinceLastActivity,
      inactivityThreshold: this.inactivityThreshold,
      willTriggerIn: Math.max(0, this.inactivityThreshold - timeSinceLastActivity),
    }
  }
}

// 导出单例实例
export const persistentAgent = PersistentAgentService.getInstance()
