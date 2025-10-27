'use client'

import { useState, useEffect, useCallback } from 'react'
import { trpc } from '@/trpc/react'
import Link from 'next/link'
import {
  VercelChatContainer,
  VercelChatHeader,
  VercelMessageContainer,
  VercelMessageBubble,
  VercelChatInput,
  VercelStatusBadge,
  VercelEmptyState,
  WorkflowVisualization,
} from '@/components/chat'
import { ThemeToggle } from '@/components/chat/ThemeToggle'
import { Bot } from 'lucide-react'
import { useAgentSubscription } from '@/hooks/useAgentSubscription'
import { useAgentMessages } from '@/hooks/useAgentMessages'
import { useAgentConnection } from '@/hooks/useAgentConnection'
import { useMarketData } from '@/hooks/useMarketData'
import { MarketDataPanel } from '@/components/MarketDataPanel'
import { TradeHistoryPanel } from '@/components/TradeHistoryPanel'

interface QueueStatus {
  queueLength: number
  isProcessing: boolean
  historySize: number
  maxHistorySize: number
}

export default function PersistentAgentPage() {
  const [inputValue, setInputValue] = useState('')
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [rightPanelTab, setRightPanelTab] = useState<'market' | 'trades'>('market')
  const [loadedMessagesCount, setLoadedMessagesCount] = useState(0) // 已加载的消息数
  const [isLoadingMore, setIsLoadingMore] = useState(false) // 是否正在加载更多
  const [hasMoreMessages, setHasMoreMessages] = useState(true) // 是否还有更多消息

  // 自定义 hooks
  const { connectionStatus, handleConnectionChange } = useAgentConnection()
  const {
    messages: allMessages,
    setMessages,
    handleMessage,
    handleChunk,
    handleToolCall,
    handleComplete,
    handleMessageEnqueued,
    handleProcessingStart,
    handleStepProgress,
    processingState,
  } = useAgentMessages()
  const { marketPrices, portfolio, isLoading: marketDataLoading } = useMarketData()

  // tRPC queries - 增加初始加载量到50条
  const { data: snapshot } = trpc.persistentAgent.getSnapshot.useQuery(
    { limit: 50 }, // 从10条增加到50条
    { refetchOnWindowFocus: false }
  )

  const { data: status } = trpc.persistentAgent.getStatus.useQuery(undefined, {
    refetchInterval: 2000,
  })
  const sendMessage = trpc.persistentAgent.sendMessage.useMutation({
    onSuccess: data => console.log('✅ Message enqueued:', data.messageId),
    onError: error => {
      console.error('❌ Failed to send message:', error)
      alert('发送消息失败，请重试')
    },
  })

  // tRPC utils - 用于手动获取数据
  const utils = trpc.useUtils()

  // 加载更多历史消息的函数
  const handleLoadMore = useCallback(async () => {
    if (isLoadingMore || !hasMoreMessages) return

    setIsLoadingMore(true)
    try {
      // 从当前已加载的数量开始，再加载30条
      const result = await utils.client.persistentAgent.getSnapshot.query({
        limit: 30,
        offset: loadedMessagesCount,
      })

      if (result.messages.length > 0) {
        // 将新消息转换格式并添加到列表前面
        const convertedMessages = result.messages.map((msg: any) => ({
          ...msg,
          timestamp: new Date(msg.timestamp),
          toolCalls: msg.toolCalls?.map((tc: any) => ({
            ...tc,
            timestamp: new Date(tc.timestamp),
          })),
        }))

        // 添加到消息列表前面（因为是历史消息）
        setMessages(prev => [...convertedMessages, ...prev])
        setLoadedMessagesCount(prev => prev + result.messages.length)
        setHasMoreMessages(result.hasMore ?? false)

        console.log(`📜 加载了 ${result.messages.length} 条历史消息，还有更多: ${result.hasMore}`)
      } else {
        setHasMoreMessages(false)
      }
    } catch (error) {
      console.error('❌ 加载历史消息失败:', error)
    } finally {
      setIsLoadingMore(false)
    }
  }, [isLoadingMore, hasMoreMessages, loadedMessagesCount, utils, setMessages])

  // 订阅 Agent 事件 - 使用 useCallback 避免每次渲染创建新的 handlers 对象
  const handleError = useCallback((error: { messageId: string; error: string }) => {
    console.error('❌ Error:', error)
  }, [])

  useAgentSubscription({
    onMessage: handleMessage,
    onChunk: handleChunk,
    onToolCall: handleToolCall,
    onComplete: handleComplete,
    onError: handleError,
    onMessageEnqueued: handleMessageEnqueued,
    onProcessingStart: handleProcessingStart,
    onStepProgress: handleStepProgress,
    onConnectionChange: handleConnectionChange,
  })

  // 加载初始快照
  useEffect(() => {
    if (!isInitialized && snapshot?.messages) {
      const convertedMessages = snapshot.messages.map((msg: any) => ({
        ...msg,
        timestamp: new Date(msg.timestamp),
        toolCalls: msg.toolCalls?.map((tc: any) => ({
          ...tc,
          timestamp: new Date(tc.timestamp),
        })),
      }))
      setMessages(convertedMessages)
      setLoadedMessagesCount(snapshot.messages.length) // 记录已加载的消息数
      setHasMoreMessages(snapshot.hasMore ?? false) // 是否还有更多消息
      setIsInitialized(true)

      console.log(
        `📜 初始加载了 ${snapshot.messages.length} 条消息，总共 ${snapshot.totalCount} 条，还有更多: ${snapshot.hasMore}`
      )
    }
  }, [snapshot, isInitialized, setMessages])

  // 更新队列状态
  useEffect(() => {
    if (status) setQueueStatus(status)
  }, [status])

  const handleSubmit = async () => {
    if (!inputValue.trim() || sendMessage.isPending) return
    const messageText = inputValue
    setInputValue('')
    await sendMessage.mutateAsync({ message: messageText, source: 'user' })
  }

  return (
    <div className="flex h-screen w-full">
      {/* 主聊天区域 */}
      <div className="flex flex-1 flex-col">
        <VercelChatContainer>
          <VercelChatHeader
            title="持久化交易助手"
            subtitle="全局共享 AI 助手 · 长期记忆 · 实时交易监控"
            actions={
              <>
                <ThemeToggle />
                <Link
                  href="/trading-stream"
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  交易对话
                </Link>
                <Link
                  href="/"
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  首页
                </Link>
              </>
            }
            statusBar={
              <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-800 dark:bg-gray-900">
                <VercelStatusBadge
                  label="连接"
                  value={
                    connectionStatus === 'connected'
                      ? '已连接'
                      : connectionStatus === 'error'
                        ? '错误'
                        : '断开'
                  }
                  variant={
                    connectionStatus === 'connected'
                      ? 'success'
                      : connectionStatus === 'error'
                        ? 'warning'
                        : 'default'
                  }
                  isAnimated={connectionStatus === 'connected'}
                />
                {queueStatus && (
                  <>
                    <VercelStatusBadge
                      label="状态"
                      value={queueStatus.isProcessing ? '处理中' : '空闲'}
                      variant={queueStatus.isProcessing ? 'success' : 'default'}
                      isAnimated={queueStatus.isProcessing}
                    />
                    <VercelStatusBadge label="队列" value={queueStatus.queueLength} />
                    <VercelStatusBadge
                      label="历史"
                      value={`${queueStatus.historySize}/${queueStatus.maxHistorySize}`}
                    />
                  </>
                )}
                {processingState.isProcessing && (
                  <VercelStatusBadge
                    label="工作流步骤"
                    value={`${processingState.stepCount}/5`}
                    variant="success"
                    isAnimated={true}
                  />
                )}
              </div>
            }
          />

          <VercelMessageContainer
            isEmpty={allMessages.length === 0}
            messageCount={allMessages.length}
            emptyState={
              <VercelEmptyState
                icon={<Bot className="mx-auto h-12 w-12 text-gray-400" />}
                title="持久化交易助手"
                description="全局共享的 AI 助手，具有长期记忆功能，自动接收交易系统状态更新并提供智能分析建议。"
              />
            }
          >
            {/* 加载更多按钮 */}
            {hasMoreMessages && allMessages.length > 0 && (
              <div className="flex justify-center py-4">
                <button
                  onClick={handleLoadMore}
                  disabled={isLoadingMore}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm transition-all hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  {isLoadingMore ? (
                    <span className="flex items-center gap-2">
                      <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                          fill="none"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                      </svg>
                      加载中...
                    </span>
                  ) : (
                    `加载更多历史消息 (已加载 ${loadedMessagesCount} 条)`
                  )}
                </button>
              </div>
            )}

            {allMessages.map(message => (
              <VercelMessageBubble
                key={message.id}
                role={message.role}
                content={message.content}
                timestamp={message.timestamp}
                isStreaming={message.isStreaming}
              >
                {message.toolCalls && message.toolCalls.length > 0 && (
                  <WorkflowVisualization
                    toolCalls={message.toolCalls}
                    isStreaming={message.isStreaming}
                  />
                )}

                {message.metadata && Object.keys(message.metadata).length > 0 && (
                  <div className="mt-3 space-y-1 border-t border-gray-200 pt-3 text-xs text-gray-600 dark:border-gray-700 dark:text-gray-400">
                    {typeof message.metadata.duration === 'number' && (
                      <div>⏱️ 耗时: {message.metadata.duration}ms</div>
                    )}
                    {typeof message.metadata.toolCallCount === 'number' &&
                      message.metadata.toolCallCount > 0 && (
                        <div>
                          🔧 工具调用: {(message.metadata.successCount as number) || 0} 成功 /{' '}
                          {(message.metadata.failureCount as number) || 0} 失败
                        </div>
                      )}
                    <details>
                      <summary className="cursor-pointer text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300">
                        查看详细元数据
                      </summary>
                      <pre className="mt-2 overflow-auto rounded bg-gray-100 p-2 text-xs dark:bg-gray-800 dark:text-gray-300">
                        {JSON.stringify(message.metadata, null, 2)}
                      </pre>
                    </details>
                  </div>
                )}
              </VercelMessageBubble>
            ))}
          </VercelMessageContainer>

          <VercelChatInput
            value={inputValue}
            onChange={setInputValue}
            onSubmit={handleSubmit}
            placeholder="发送消息... (例如: 帮我查看当前持仓)"
            disabled={sendMessage.isPending}
            isLoading={sendMessage.isPending}
            hint="此助手会自动接收交易状态更新并提供分析建议"
          />
        </VercelChatContainer>
      </div>

      {/* 右侧面板 */}
      <div className="flex w-96 flex-col border-l border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
        {/* 标签切换器 */}
        <div className="flex border-b border-gray-200 dark:border-gray-800">
          <button
            onClick={() => setRightPanelTab('market')}
            className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
              rightPanelTab === 'market'
                ? 'border-b-2 border-blue-500 text-blue-600 dark:text-blue-400'
                : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
            }`}
          >
            市场数据
          </button>
          <button
            onClick={() => setRightPanelTab('trades')}
            className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
              rightPanelTab === 'trades'
                ? 'border-b-2 border-blue-500 text-blue-600 dark:text-blue-400'
                : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
            }`}
          >
            交易记录
          </button>
        </div>

        {/* 面板内容 */}
        <div className="flex-1 overflow-hidden">
          {rightPanelTab === 'market' ? (
            <div className="h-full overflow-y-auto px-6 py-8">
              <MarketDataPanel
                marketPrices={marketPrices}
                portfolio={portfolio || undefined}
                isLoading={marketDataLoading}
              />
            </div>
          ) : (
            <TradeHistoryPanel />
          )}
        </div>
      </div>
    </div>
  )
}
