'use client'

import { useState, useRef, useEffect } from 'react'
import { trpc } from '@/trpc/react'
import Link from 'next/link'

interface AgentMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  toolCalls?: ToolCall[]
  metadata?: Record<string, unknown>
}

interface ToolCall {
  id: string
  toolId: string
  input: Record<string, unknown>
  output?: Record<string, unknown>
  error?: string
  duration?: number
  timestamp: Date
}

interface QueueStatus {
  queueLength: number
  isProcessing: boolean
  historySize: number
  maxHistorySize: number
}

// 订阅组件
function AgentSubscriber({
  onMessage,
  onChunk,
  onToolCall,
  onComplete,
  onError,
  onMessageEnqueued,
}: {
  onMessage: (message: AgentMessage) => void
  onChunk: (data: { messageId: string; chunk: string }) => void
  onToolCall: (toolCall: ToolCall) => void
  onComplete: (data: { messageId: string; response: AgentMessage }) => void
  onError: (error: { messageId: string; error: string }) => void
  onMessageEnqueued: (message: unknown) => void
}) {
  trpc.persistentAgent.subscribe.useSubscription(undefined, {
    onStarted: () => {
      console.log('📡 Agent subscription started')
    },
    onData: event => {
      console.log('📥 Event received:', event.type)

      switch (event.type) {
        case 'message-enqueued':
          onMessageEnqueued(event.data)
          break
        case 'message':
          onMessage(event.data as AgentMessage)
          break
        case 'chunk':
          onChunk(event.data as { messageId: string; chunk: string; timestamp: Date })
          break
        case 'tool-call':
          onToolCall(event.data as ToolCall)
          break
        case 'complete':
          onComplete(event.data as { messageId: string; response: AgentMessage })
          break
        case 'error':
          onError(event.data as { messageId: string; error: string })
          break
      }
    },
    onError: error => {
      console.error('❌ Subscription error:', error)
    },
  })

  return null
}

export default function PersistentAgentPage() {
  const [messages, setMessages] = useState<AgentMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null)
  const [streamingContent, setStreamingContent] = useState('')
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // 获取初始快照
  const { data: snapshot } = trpc.persistentAgent.getSnapshot.useQuery(
    { limit: 10 },
    { refetchOnWindowFocus: false }
  )

  // 获取状态（定时刷新）
  const { data: status } = trpc.persistentAgent.getStatus.useQuery(undefined, {
    refetchInterval: 2000, // 每 2 秒刷新一次
  })

  // 发送消息 mutation
  const sendMessage = trpc.persistentAgent.sendMessage.useMutation({
    onSuccess: data => {
      console.log('✅ Message enqueued:', data.messageId)
    },
    onError: error => {
      console.error('❌ Failed to send message:', error)
      alert('发送消息失败，请重试')
    },
  })

  // 加载初始快照（只在第一次加载时执行）
  useEffect(() => {
    if (!isInitialized && snapshot?.messages) {
      const convertedMessages = snapshot.messages.map(msg => ({
        ...msg,
        timestamp: new Date(msg.timestamp),
        toolCalls: msg.toolCalls?.map(tc => ({
          ...tc,
          timestamp: new Date(tc.timestamp),
        })),
      }))
      setMessages(convertedMessages)
      setIsInitialized(true)
    }
  }, [snapshot, isInitialized])

  // 更新队列状态
  useEffect(() => {
    if (status) {
      setQueueStatus(status)
    }
  }, [status])

  const handleMessage = (message: AgentMessage) => {
    console.log('📨 New message:', message.role, message.id)
    setMessages(prev => {
      // 检查是否已存在
      const exists = prev.find(m => m.id === message.id)
      if (exists) return prev
      return [...prev, message]
    })

    // 如果是 assistant 消息，清除流式状态
    if (message.role === 'assistant') {
      setStreamingMessageId(null)
      setStreamingContent('')
    }
  }

  const handleChunk = (data: { messageId: string; chunk: string }) => {
    console.log('📝 Chunk:', data.chunk)
    setStreamingMessageId(data.messageId)
    setStreamingContent(prev => prev + data.chunk)
  }

  const handleToolCall = (toolCall: ToolCall) => {
    console.log('🔧 Tool call:', toolCall.toolId)
    // 工具调用会附加到完整消息中，这里只是日志
  }

  const handleComplete = (data: { messageId: string; response: AgentMessage }) => {
    console.log('✅ Complete:', data.messageId)
    // 消息已经通过 message 事件添加了
  }

  const handleError = (error: { messageId: string; error: string }) => {
    console.error('❌ Error:', error)
  }

  const handleMessageEnqueued = (message: unknown) => {
    console.log('📥 Message enqueued:', message)
  }

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, streamingContent])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!inputValue.trim() || sendMessage.isPending) return

    const messageText = inputValue
    setInputValue('')

    await sendMessage.mutateAsync({
      message: messageText,
      source: 'user',
    })
  }

  return (
    <div className="flex h-screen flex-col bg-gradient-to-br from-slate-50 to-slate-100">
      {/* 订阅组件 */}
      <AgentSubscriber
        onMessage={handleMessage}
        onChunk={handleChunk}
        onToolCall={handleToolCall}
        onComplete={handleComplete}
        onError={handleError}
        onMessageEnqueued={handleMessageEnqueued}
      />

      {/* Header */}
      <header className="border-b border-slate-200 bg-white shadow-sm">
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-800">持久化交易助手 🤖</h1>
              <p className="text-sm text-slate-500">全局共享 AI Agent · 长期记忆 · 实时交易监控</p>
            </div>
            <div className="flex gap-2">
              <Link
                href="/trading-stream"
                className="rounded-lg bg-slate-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-600"
              >
                交易对话
              </Link>
              <Link
                href="/"
                className="rounded-lg bg-slate-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-600"
              >
                首页
              </Link>
            </div>
          </div>

          {/* 队列状态栏 */}
          {queueStatus && (
            <div className="mt-3 flex items-center gap-4 rounded-lg bg-slate-50 px-4 py-2 text-xs">
              <div className="flex items-center gap-1">
                <div
                  className={`h-2 w-2 rounded-full ${
                    queueStatus.isProcessing ? 'animate-pulse bg-green-500' : 'bg-slate-300'
                  }`}
                />
                <span className="text-slate-600">
                  {queueStatus.isProcessing ? '处理中' : '空闲'}
                </span>
              </div>
              <div className="text-slate-600">
                队列: <span className="font-semibold">{queueStatus.queueLength}</span>
              </div>
              <div className="text-slate-600">
                历史: <span className="font-semibold">{queueStatus.historySize}</span> /{' '}
                {queueStatus.maxHistorySize}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Messages Container */}
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="mb-4 text-6xl">🤖</div>
              <h2 className="mb-2 text-xl font-semibold text-slate-700">持久化交易助手</h2>
              <p className="max-w-md text-slate-500">
                这是一个全局共享的 AI 助手，具有长期记忆功能。
                <br />
                它会自动接收交易系统的状态更新并提供智能分析。
              </p>
            </div>
          </div>
        ) : (
          <>
            {messages.map(message => (
              <MessageBubble key={message.id} message={message} />
            ))}

            {/* 流式响应中的消息 */}
            {streamingMessageId && streamingContent && (
              <div className="flex justify-start">
                <div className="max-w-[80%] rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
                  <div className="flex items-start gap-3">
                    <div className="text-2xl">🤖</div>
                    <div className="flex-1">
                      <div className="mb-1 text-xs font-semibold text-slate-500">
                        AI Assistant · 生成中
                      </div>
                      <p className="whitespace-pre-wrap text-slate-800">
                        {streamingContent}
                        <span className="ml-1 inline-block h-4 w-2 animate-pulse bg-blue-400"></span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <div className="border-t border-slate-200 bg-white px-6 py-4 shadow-lg">
        <form onSubmit={handleSubmit} className="flex gap-3">
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            placeholder="输入消息... (例如: 帮我查看当前持仓)"
            disabled={sendMessage.isPending}
            className="flex-1 rounded-lg border border-slate-300 px-4 py-3 focus:border-transparent focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || sendMessage.isPending}
            className="rounded-lg bg-blue-500 px-8 py-3 font-medium text-white transition-all hover:bg-blue-600 hover:shadow-md disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            {sendMessage.isPending ? '发送中...' : '发送'}
          </button>
        </form>
        <p className="mt-2 text-xs text-slate-400">
          💡 提示：此助手会自动接收交易状态更新并提供分析建议
        </p>
      </div>
    </div>
  )
}

// 消息气泡组件
function MessageBubble({ message }: { message: AgentMessage }) {
  const isUser = message.role === 'user'
  const isSystem = message.role === 'system'

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[80%] rounded-lg px-4 py-3 shadow-sm ${
          isUser
            ? 'bg-blue-500 text-white'
            : isSystem
              ? 'border border-amber-300 bg-amber-50 text-amber-900'
              : 'border border-slate-200 bg-white text-slate-800'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="text-2xl">{isUser ? '👤' : isSystem ? '⚙️' : '🤖'}</div>
          <div className="flex-1">
            <div
              className={`mb-1 text-xs font-semibold ${
                isUser ? 'text-blue-100' : isSystem ? 'text-amber-700' : 'text-slate-500'
              }`}
            >
              {isUser ? 'You' : isSystem ? 'System' : 'AI Assistant'} ·{' '}
              {new Date(message.timestamp).toLocaleTimeString()}
            </div>
            <p className="whitespace-pre-wrap">{message.content}</p>

            {/* 工具调用 */}
            {message.toolCalls && message.toolCalls.length > 0 && (
              <div className="mt-3 space-y-2">
                {message.toolCalls.map(tool => (
                  <ToolCallCard key={tool.id} toolCall={tool} />
                ))}
              </div>
            )}

            {/* Metadata */}
            {message.metadata && Object.keys(message.metadata).length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs text-slate-400 hover:text-slate-600">
                  查看元数据
                </summary>
                <pre className="mt-1 overflow-x-auto rounded bg-slate-100 p-2 text-xs">
                  {JSON.stringify(message.metadata, null, 2)}
                </pre>
              </details>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// 工具调用卡片组件
function ToolCallCard({ toolCall }: { toolCall: ToolCall }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const hasError = !!toolCall.error
  const hasOutput = !!toolCall.output

  return (
    <div
      className={`rounded-lg border p-3 ${
        hasError
          ? 'border-red-300 bg-red-50'
          : hasOutput
            ? 'border-green-300 bg-green-50'
            : 'border-slate-200 bg-slate-50'
      }`}
    >
      <div
        className="flex cursor-pointer items-center justify-between"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-2">
          <span className="text-lg">{hasError ? '⚠️' : '🔧'}</span>
          <span className={`font-semibold ${hasError ? 'text-red-700' : 'text-slate-700'}`}>
            {toolCall.toolId}
          </span>
          {hasError && <span className="text-xs text-red-600">(执行失败)</span>}
          {!hasError && hasOutput && <span className="text-xs text-green-600">(已完成)</span>}
          {toolCall.duration && (
            <span className="text-xs text-slate-500">({toolCall.duration}ms)</span>
          )}
        </div>
        <svg
          className={`h-5 w-5 text-slate-400 transition-transform ${
            isExpanded ? 'rotate-180' : ''
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {isExpanded && (
        <div className="mt-3 space-y-2">
          {/* Input */}
          <div>
            <div className="mb-1 text-xs font-semibold text-slate-600">📥 输入参数:</div>
            <pre className="max-h-60 overflow-auto rounded bg-white p-2 text-xs text-slate-700">
              {JSON.stringify(toolCall.input, null, 2)}
            </pre>
          </div>

          {/* Output */}
          {toolCall.output && (
            <div>
              <div className="mb-1 text-xs font-semibold text-green-600">✅ 输出结果:</div>
              <pre className="max-h-60 overflow-auto rounded bg-white p-2 text-xs text-slate-700">
                {JSON.stringify(toolCall.output, null, 2)}
              </pre>
            </div>
          )}

          {/* Error */}
          {toolCall.error && (
            <div>
              <div className="mb-1 text-xs font-semibold text-red-600">❌ 错误:</div>
              <pre className="max-h-60 overflow-auto rounded bg-red-50 p-2 text-xs text-red-700">
                {toolCall.error}
              </pre>
            </div>
          )}

          {/* Timestamp */}
          <div className="pt-1 text-xs text-slate-400">
            执行时间: {new Date(toolCall.timestamp).toLocaleString()}
          </div>
        </div>
      )}
    </div>
  )
}
