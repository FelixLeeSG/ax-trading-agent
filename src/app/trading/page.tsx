'use client'

import { useState, useRef, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { trpc } from '@/trpc/react'
import Link from 'next/link'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

function TradingPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [sessionId, setSessionId] = useState<string>('')
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // 初始化 sessionId：从 URL 获取或自动生成
  useEffect(() => {
    const urlSessionId = searchParams.get('sessionId')
    let activeSessionId = urlSessionId || ''

    if (!activeSessionId) {
      // 生成新的 sessionId 并更新 URL
      activeSessionId = crypto.randomUUID()
      router.push(`/trading?sessionId=${activeSessionId}`)
    }

    setSessionId(activeSessionId)
  }, [searchParams, router])

  const sendMessageMutation = trpc.tradingChat.sendMessage.useMutation({
    onSuccess: data => {
      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.message,
          timestamp: new Date(data.timestamp),
        },
      ])
    },
    onError: error => {
      console.error('发送消息失败:', error)
      alert('发送消息失败，请重试')
    },
  })

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!inputValue.trim()) return

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: inputValue,
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMessage])
    setInputValue('')

    sendMessageMutation.mutate({
      message: inputValue,
      sessionId,
    })
  }

  return (
    <div className="flex h-screen flex-col bg-gradient-to-br from-orange-50 to-amber-50">
      {/* Header */}
      <header className="border-b border-orange-200 bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-orange-800">交易助手 💰</h1>
            <p className="text-sm text-orange-600">通过自然语言与 AI Trading Agent 交互</p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/trading-stream"
              className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-600"
            >
              ⚡ 流式版本
            </Link>
            <Link
              href="/chat"
              className="rounded-lg bg-gray-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-600"
            >
              💬 聊天助手
            </Link>
          </div>
        </div>
      </header>

      {/* Info Bar */}
      <div className="border-b border-orange-200 bg-orange-100 px-6 py-3">
        <p className="text-sm text-orange-700">
          💡 提示：你可以说诸如 "开一个 BTC 的 5 倍杠杆多头，金额 100 USDT" 或 "查看我的投资组合"
          这样的命令
        </p>
        <p className="mt-1 text-xs text-orange-600">
          🔐 会话 ID: <code className="rounded bg-white px-2 py-1">{sessionId}</code>
        </p>
      </div>

      {/* Messages Container */}
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="mb-4 text-6xl">📊</div>
              <h2 className="mb-2 text-xl font-semibold text-orange-700">开始交易对话</h2>
              <p className="max-w-md text-orange-600">
                向 AI 交易助手发送自然语言指令，它会帮你执行交易操作、查询账户信息等
              </p>
            </div>
          </div>
        ) : (
          messages.map(message => (
            <div
              key={message.id}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[70%] rounded-lg px-4 py-3 ${
                  message.role === 'user'
                    ? 'bg-orange-500 text-white'
                    : 'border border-orange-200 bg-white text-gray-800'
                }`}
              >
                <div className="flex items-start gap-2">
                  <div className="text-sm">{message.role === 'user' ? '👤' : '🤖'}</div>
                  <div className="flex-1">
                    <p className="wrap-break-word whitespace-pre-wrap">{message.content}</p>
                    <p
                      className={`mt-1 text-xs ${
                        message.role === 'user' ? 'text-orange-100' : 'text-gray-400'
                      }`}
                    >
                      {new Date(message.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}

        {sendMessageMutation.isPending && (
          <div className="flex justify-start">
            <div className="max-w-[70%] rounded-lg border border-orange-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="text-sm">🤖</div>
                <div className="flex gap-1">
                  <div className="h-2 w-2 animate-bounce rounded-full bg-orange-400"></div>
                  <div
                    className="h-2 w-2 animate-bounce rounded-full bg-orange-400"
                    style={{ animationDelay: '0.1s' }}
                  ></div>
                  <div
                    className="h-2 w-2 animate-bounce rounded-full bg-orange-400"
                    style={{ animationDelay: '0.2s' }}
                  ></div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <div className="border-t border-orange-200 bg-white px-6 py-4 shadow-lg">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            placeholder="输入交易命令或查询..."
            disabled={sendMessageMutation.isPending}
            className="flex-1 rounded-lg border border-orange-300 px-4 py-3 focus:border-transparent focus:ring-2 focus:ring-orange-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || sendMessageMutation.isPending}
            className="rounded-lg bg-orange-500 px-6 py-3 font-medium text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            {sendMessageMutation.isPending ? '处理中...' : '发送'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default function TradingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-gray-50">
          <div className="text-center">
            <div className="mb-4 text-6xl">📊</div>
            <p className="text-gray-500">加载中...</p>
          </div>
        </div>
      }
    >
      <TradingPageContent />
    </Suspense>
  )
}
