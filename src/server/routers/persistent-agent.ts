import { z } from 'zod'
import { router, publicProcedure } from '../../trpc/trpc'
import { persistentAgent } from '../services/persistent-agent-service'
import { observable } from '@trpc/server/observable'
import type { AgentMessage, ToolCall } from '../services/persistent-agent-service'

/**
 * 持久化 Agent 路由
 *
 * 提供共享 Agent 实例的接口：
 * - 消息快照获取
 * - 消息发送（入队）
 * - 实时消息订阅
 * - 服务状态查询
 */
export const persistentAgentRouter = router({
  /**
   * 获取消息历史快照
   * 支持分页加载：offset 表示从倒数第几条开始，limit 表示返回多少条
   */
  getSnapshot: publicProcedure
    .input(
      z.object({
        limit: z.number().min(1).max(100).optional().default(50), // 增加初始加载量和最大限制
        offset: z.number().min(0).optional().default(0), // 新增：偏移量（从倒数第几条开始）
      })
    )
    .query(async ({ input }) => {
      const messages = await persistentAgent.getRecentMessages(input.limit, input.offset)
      const totalMessages = await persistentAgent.getTotalMessageCount()
      return {
        messages,
        count: messages.length,
        totalCount: totalMessages, // 总消息数
        hasMore: input.offset + input.limit < totalMessages, // 是否还有更多消息
        timestamp: new Date(),
      }
    }),

  /**
   * 发送消息到队列
   * 消息会被加入队列并异步处理
   */
  sendMessage: publicProcedure
    .input(
      z.object({
        message: z.string().min(1, '消息不能为空'),
        source: z.enum(['user', 'system']).optional().default('user'),
        metadata: z.record(z.string(), z.unknown()).optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        const messageId = await persistentAgent.enqueueMessage(
          input.message,
          input.source,
          input.metadata
        )

        return {
          success: true,
          messageId,
          timestamp: new Date(),
        }
      } catch (error) {
        console.error('❌ Failed to enqueue message:', error)
        throw error
      }
    }),

  /**
   * 订阅实时消息流
   * 客户端可以订阅以接收：
   * - 新消息（用户和 assistant）
   * - 流式响应片段
   * - 工具调用信息
   * - 处理完成通知
   * - 处理进度事件
   */
  subscribe: publicProcedure.subscription(() => {
    return observable<{
      type:
        | 'message'
        | 'chunk'
        | 'tool-call'
        | 'complete'
        | 'error'
        | 'message-enqueued'
        | 'heartbeat'
        | 'processing-start'
        | 'step-progress'
      data: unknown
      timestamp: Date
    }>(emit => {
      console.log('📡 Client subscribed to persistent agent')

      // 心跳机制：每15秒发送一次心跳以保持连接活跃
      const heartbeatInterval = setInterval(() => {
        emit.next({
          type: 'heartbeat',
          data: { status: 'alive' },
          timestamp: new Date().toISOString() as any,
        })
      }, 15000) // 15秒

      // 消息入队事件
      const onMessageEnqueued = (message: unknown) => {
        emit.next({
          type: 'message-enqueued',
          data: message,
          timestamp: new Date().toISOString() as any,
        })
      }

      // 🔥 新增：处理开始事件
      const onProcessingStart = (data: {
        messageId: string
        userMessageId: string
        timestamp: Date
      }) => {
        emit.next({
          type: 'processing-start',
          data: {
            messageId: data.messageId,
            userMessageId: data.userMessageId,
            timestamp: data.timestamp.toISOString(),
          },
          timestamp: new Date().toISOString() as any,
        })
      }

      // 🔥 新增：步骤进度事件
      const onStepProgress = (data: {
        messageId: string
        stepNumber: number
        stepType: string
        timestamp: Date
      }) => {
        emit.next({
          type: 'step-progress',
          data: {
            messageId: data.messageId,
            stepNumber: data.stepNumber,
            stepType: data.stepType,
            timestamp: data.timestamp.toISOString(),
          },
          timestamp: new Date().toISOString() as any,
        })
      }

      // 新消息事件
      const onMessage = (message: AgentMessage) => {
        // 序列化消息中的 Date 对象
        const serializedMessage = {
          ...message,
          timestamp: message.timestamp.toISOString(),
          toolCalls: message.toolCalls?.map(tc => ({
            ...tc,
            timestamp: tc.timestamp.toISOString(),
          })),
        }
        emit.next({
          type: 'message',
          data: serializedMessage,
          timestamp: new Date().toISOString() as any,
        })
      }

      // 流式响应片段
      const onChunk = (data: { messageId: string; chunk: string; timestamp: Date }) => {
        emit.next({
          type: 'chunk',
          data: {
            messageId: data.messageId,
            chunk: data.chunk,
            timestamp: data.timestamp.toISOString(),
          },
          timestamp: new Date().toISOString() as any,
        })
      }

      // 工具调用事件
      const onToolCall = (data: { messageId: string; toolCall: ToolCall }) => {
        // 序列化 Date 对象
        const serializedToolCall = {
          ...data.toolCall,
          timestamp: data.toolCall.timestamp.toISOString(),
        }
        emit.next({
          type: 'tool-call',
          data: {
            messageId: data.messageId,
            toolCall: serializedToolCall,
          },
          timestamp: new Date().toISOString() as any,
        })
      }

      // 处理完成事件
      const onComplete = (data: { messageId: string; response: AgentMessage }) => {
        // 序列化响应消息中的 Date 对象
        const serializedResponse = {
          ...data.response,
          timestamp: data.response.timestamp.toISOString(),
          toolCalls: data.response.toolCalls?.map(tc => ({
            ...tc,
            timestamp: tc.timestamp.toISOString(),
          })),
        }
        emit.next({
          type: 'complete',
          data: {
            messageId: data.messageId,
            response: serializedResponse,
          },
          timestamp: new Date().toISOString() as any,
        })
      }

      // 错误事件
      const onError = (error: { messageId: string; error: string }) => {
        emit.next({
          type: 'error',
          data: error,
          timestamp: new Date().toISOString() as any,
        })
      }

      // 注册事件监听器
      persistentAgent.on('message-enqueued', onMessageEnqueued)
      persistentAgent.on('processing-start', onProcessingStart)
      persistentAgent.on('step-progress', onStepProgress)
      persistentAgent.on('message', onMessage)
      persistentAgent.on('chunk', onChunk)
      persistentAgent.on('tool-call', onToolCall)
      persistentAgent.on('complete', onComplete)
      persistentAgent.on('error', onError)

      // 清理函数
      return () => {
        console.log('🔌 Client unsubscribed from persistent agent')
        clearInterval(heartbeatInterval)
        persistentAgent.off('message-enqueued', onMessageEnqueued)
        persistentAgent.off('processing-start', onProcessingStart)
        persistentAgent.off('step-progress', onStepProgress)
        persistentAgent.off('message', onMessage)
        persistentAgent.off('chunk', onChunk)
        persistentAgent.off('tool-call', onToolCall)
        persistentAgent.off('complete', onComplete)
        persistentAgent.off('error', onError)
      }
    })
  }),

  /**
   * 获取服务状态
   */
  getStatus: publicProcedure.query(() => {
    return persistentAgent.getQueueStatus()
  }),

  /**
   * 获取所有消息（管理用途）
   */
  getAllMessages: publicProcedure.query(async () => {
    const messages = await persistentAgent.getAllMessages()
    return {
      messages,
      count: messages.length,
    }
  }),

  /**
   * 清空历史记录（管理用途，谨慎使用）
   */
  clearHistory: publicProcedure.mutation(() => {
    persistentAgent.clearHistory()
    return {
      success: true,
      message: 'History cleared',
      timestamp: new Date(),
    }
  }),

  /**
   * 订阅实时资产和市场行情
   * 每隔一段时间推送最新的资产状态和市场价格
   */
  subscribeMarketData: publicProcedure.subscription(() => {
    return observable<{
      type: 'portfolio' | 'market-prices' | 'error'
      data: unknown
      timestamp: string
    }>(emit => {
      console.log('📊 Client subscribed to market data')

      let intervalId: NodeJS.Timeout
      let isActive = true

      const fetchAndEmitData = async () => {
        // 检查订阅是否仍然活跃
        if (!isActive) {
          return
        }

        try {
          // 动态导入以避免循环依赖
          const { TradingBot } = await import('../services/trading-bot')
          const tradingBot = TradingBot.getInstance()

          // 直接从 Hyperliquid 获取实时持仓数据
          const info = (tradingBot as any).info
          const walletAddress = (tradingBot as any).walletAddress

          if (!info || !walletAddress) {
            throw new Error('Trading bot not properly initialized')
          }

          // 获取清算所状态（包含所有持仓和余额）
          const clearinghouseState = await info.clearinghouseState({ user: walletAddress })

          // 解析持仓数据
          const positions = clearinghouseState.assetPositions
            .filter((p: any) => parseFloat(p.position.szi) !== 0)
            .map((p: any) => {
              const size = parseFloat(p.position.szi)
              const isLong = size > 0
              const entryPrice = parseFloat(p.position.entryPx)
              const unrealizedPnl = parseFloat(p.position.unrealizedPnl)
              const leverage = parseFloat(p.position.leverage.value)
              const positionValue = Math.abs(size) * entryPrice

              return {
                symbol: p.position.coin,
                side: isLong ? 'long' : 'short',
                size: Math.abs(size),
                entryPrice,
                leverage,
                unrealizedPnl,
                positionValue,
                marginUsed: positionValue / leverage,
              }
            })

          // 解析余额数据
          const accountValue = parseFloat(clearinghouseState.marginSummary.accountValue)
          const totalMarginUsed = parseFloat(clearinghouseState.marginSummary.totalMarginUsed)
          const availableBalance = accountValue - totalMarginUsed

          // 计算总盈亏
          const totalUnrealizedPnl = positions.reduce(
            (sum: number, p: any) => sum + p.unrealizedPnl,
            0
          )

          const portfolioSummary = {
            // 账户信息
            accountValue,
            availableBalance,
            totalMarginUsed,
            // 持仓统计
            totalPositions: positions.length,
            activePositions: positions.length,
            totalUnrealizedPnl,
            // 持仓列表
            positions,
          }

          if (isActive) {
            emit.next({
              type: 'portfolio',
              data: portfolioSummary,
              timestamp: new Date().toISOString(),
            })
          }

          // 获取市场价格（BTC, ETH, SOL）
          const symbols = ['BTC', 'ETH', 'SOL']
          const pricesPromises = symbols.map(async symbol => {
            try {
              const marketData = await tradingBot.getMarketData(symbol)
              if (!Array.isArray(marketData)) {
                return {
                  symbol: marketData.symbol,
                  price: marketData.markPrice,
                  change24h: marketData.dayChange,
                }
              }
              return null
            } catch (error) {
              console.error(`Failed to fetch ${symbol} price:`, error)
              return null
            }
          })

          const prices = (await Promise.all(pricesPromises)).filter(p => p !== null)

          if (isActive) {
            emit.next({
              type: 'market-prices',
              data: prices,
              timestamp: new Date().toISOString(),
            })
          }
        } catch (error) {
          // 对于 429 rate limiting 错误，静默处理（不发送到客户端）
          if (error instanceof Error && error.message.includes('429')) {
            console.warn('⚠️  Hyperliquid API rate limit reached, will retry later')
            return
          }

          console.error('❌ Error fetching market data:', error)
          // 只在订阅仍活跃时发送错误
          if (isActive) {
            emit.next({
              type: 'error',
              data: { error: error instanceof Error ? error.message : 'Unknown error' },
              timestamp: new Date().toISOString(),
            })
          }
        }
      }

      // 延迟1秒后执行第一次（避免初始化时的API高峰）
      setTimeout(fetchAndEmitData, 1000)

      // 每20秒更新一次（避免API速率限制）
      intervalId = setInterval(fetchAndEmitData, 20000)

      // 清理函数
      return () => {
        console.log('🔌 Client unsubscribed from market data')
        isActive = false
        if (intervalId) {
          clearInterval(intervalId)
        }
      }
    })
  }),
})
