'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { trpc } from '@/trpc/react'
import {
  VercelChatContainer,
  VercelChatHeader,
  VercelMessageContainer,
  VercelMessageBubble,
  VercelChatInput,
  VercelEmptyState,
  ChatMessage,
} from '@/components/chat'
import { MessageSquare } from 'lucide-react'

// 独立的订阅组件
function StreamSubscriber({
  input,
  messageId,
  onChunk,
  onDone,
  onError,
}: {
  input: { message: string; sessionId: string }
  messageId: string
  onChunk: (messageId: string, content: string) => void
  onDone: (messageId: string) => void
  onError: (messageId: string, error: unknown) => void
}) {
  trpc.chat.streamMessage.useSubscription(input, {
    onStarted: () => {
      console.log('🚀 Subscription started for message:', messageId)
    },
    onData: data => {
      console.log('📥 Received data:', data)

      if (data.type === 'chunk') {
        onChunk(messageId, data.content)
      } else if (data.type === 'done') {
        onDone(messageId)
      }
    },
    onError: error => {
      console.error('❌ Subscription error:', error)
      onError(messageId, error)
    },
  })

  return null
}

function ChatStreamPageContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [sessionId, setSessionId] = useState<string>('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [activeSubscription, setActiveSubscription] = useState<{
    input: { message: string; sessionId: string }
    messageId: string
  } | null>(null)

  // 初始化 sessionId
  useEffect(() => {
    const urlSessionId = searchParams.get('sessionId')
    let activeSessionId = urlSessionId || ''

    if (!activeSessionId) {
      activeSessionId = crypto.randomUUID()
      router.push(`/chat-stream?sessionId=${activeSessionId}`)
    }

    setSessionId(activeSessionId)
  }, [searchParams, router])

  const handleChunk = (messageId: string, content: string) => {
    console.log('📝 Handling chunk for:', messageId, content)
    setMessages(prev =>
      prev.map(msg => (msg.id === messageId ? { ...msg, content: msg.content + content } : msg))
    )
  }

  const handleDone = (messageId: string) => {
    console.log('✅ Stream done for:', messageId)
    setMessages(prev =>
      prev.map(msg => (msg.id === messageId ? { ...msg, isStreaming: false } : msg))
    )
    setIsStreaming(false)
    setActiveSubscription(null)
  }

  const handleError = (messageId: string, error: unknown) => {
    console.error('❌ Error for:', messageId, error)
    setMessages(prev =>
      prev.map(msg =>
        msg.id === messageId
          ? {
              ...msg,
              content: '抱歉，发生了错误，请重试。',
              isStreaming: false,
            }
          : msg
      )
    )
    setIsStreaming(false)
    setActiveSubscription(null)
  }

  const handleSubmit = async () => {
    if (!inputValue.trim() || isStreaming) return

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: inputValue,
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMessage])
    const currentInput = inputValue
    setInputValue('')
    setIsStreaming(true)

    const assistantMessageId = crypto.randomUUID()

    const assistantMessage: ChatMessage = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isStreaming: true,
    }

    setMessages(prev => [...prev, assistantMessage])

    setActiveSubscription({
      input: {
        message: currentInput,
        sessionId,
      },
      messageId: assistantMessageId,
    })
  }

  return (
    <>
      {activeSubscription && (
        <StreamSubscriber
          key={activeSubscription.messageId}
          input={activeSubscription.input}
          messageId={activeSubscription.messageId}
          onChunk={handleChunk}
          onDone={handleDone}
          onError={handleError}
        />
      )}

      <VercelChatContainer>
        <VercelChatHeader
          title="流式聊天助手"
          subtitle="实时流式响应 · 由 Mastra AI Agent 驱动"
          actions={
            <Link
              href="/chat"
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
            >
              普通版本
            </Link>
          }
        />

        <VercelMessageContainer
          isEmpty={messages.length === 0}
          messageCount={messages.length}
          emptyState={
            <VercelEmptyState
              icon={<MessageSquare className="mx-auto h-12 w-12 text-gray-400" />}
              title="开始对话"
              description="向 AI 助手发送消息，体验实时流式响应"
            />
          }
        >
          {messages.map(message => (
            <VercelMessageBubble
              key={message.id}
              role={message.role}
              content={message.content}
              timestamp={message.timestamp}
              isStreaming={message.isStreaming}
            />
          ))}
        </VercelMessageContainer>

        <VercelChatInput
          value={inputValue}
          onChange={setInputValue}
          onSubmit={handleSubmit}
          placeholder="发送消息..."
          disabled={isStreaming}
          isLoading={isStreaming}
          hint={sessionId ? `会话 ID: ${sessionId.substring(0, 8)}...` : undefined}
        />
      </VercelChatContainer>
    </>
  )
}

export default function ChatStreamPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-gray-50">
          <div className="text-center">
            <MessageSquare className="mx-auto mb-4 h-16 w-16 text-gray-400" />
            <p className="text-gray-500">加载中...</p>
          </div>
        </div>
      }
    >
      <ChatStreamPageContent />
    </Suspense>
  )
}
