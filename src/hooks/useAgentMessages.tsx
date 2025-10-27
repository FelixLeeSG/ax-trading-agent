'use client'

import { useState, useCallback, useRef } from 'react'
import { ChatMessage } from '@/components/chat'

export function useAgentMessages(initialMessages: ChatMessage[] = []) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages)
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null)
  const [streamingContent, setStreamingContent] = useState('')
  const [streamingToolCalls, setStreamingToolCalls] = useState<any[]>([])
  const [processingState, setProcessingState] = useState<{
    isProcessing: boolean
    messageId: string | null
    stepCount: number
  }>({
    isProcessing: false,
    messageId: null,
    stepCount: 0,
  })
  // 使用 ref 跟踪当前流式传输的消息 ID，避免状态更新时序问题
  const currentStreamingIdRef = useRef<string | null>(null)

  const handleMessage = useCallback((message: ChatMessage) => {
    console.log('📨 New message:', message.role, message.id)
    setMessages(prev => {
      const exists = prev.find(m => m.id === message.id)
      if (exists) return prev
      return [...prev, message]
    })

    // 如果收到的是用户/系统消息，不影响流式状态
    // 如果收到的是 assistant 消息（来自 complete 事件），清理流式状态
    if (message.role === 'assistant') {
      currentStreamingIdRef.current = null
      setStreamingMessageId(null)
      setStreamingContent('')
      setStreamingToolCalls([])
    }
  }, [])

  const handleChunk = useCallback((data: { messageId: string; chunk: string }) => {
    console.log('📝 Chunk for message:', data.messageId, 'chunk:', data.chunk.substring(0, 20))

    // 🔥 修复：messageId 现在是 assistant message ID
    const isNewMessage = currentStreamingIdRef.current !== data.messageId

    if (isNewMessage) {
      console.log('🆕 New streaming message:', data.messageId)
      // 重置内容并设置新的消息 ID
      currentStreamingIdRef.current = data.messageId
      setStreamingMessageId(data.messageId)
      setStreamingContent(data.chunk)
      setStreamingToolCalls([]) // 重置工具调用
    } else {
      // 追加内容到当前消息
      setStreamingContent(prev => prev + data.chunk)
    }
  }, [])

  const handleToolCall = useCallback((data: { messageId: string; toolCall: any }) => {
    console.log('🔧 Tool call for message:', data.messageId, 'tool:', data.toolCall.toolId)

    // 🔥 修复：messageId 现在是 assistant message ID
    // 只有当这个工具调用属于当前流式消息时，才添加到流式工具调用列表
    if (currentStreamingIdRef.current === data.messageId) {
      setStreamingToolCalls(prev => [...prev, data.toolCall])
    }
  }, [])

  const handleComplete = useCallback((data: { messageId: string; response: ChatMessage }) => {
    console.log('✅ Complete for message:', data.messageId)

    // 🔥 关键修复：直接使用服务端发来的完整消息
    // response 已经包含了所有数据（content + toolCalls + metadata）
    setMessages(prev => {
      // 检查消息是否已存在
      const exists = prev.find(m => m.id === data.response.id)
      if (exists) {
        // 如果存在（可能是流式传输时临时添加的），替换它
        return prev.map(m => (m.id === data.response.id ? data.response : m))
      } else {
        // 如果不存在，添加到列表
        return [...prev, data.response]
      }
    })

    // 清理流式传输状态
    if (currentStreamingIdRef.current === data.messageId) {
      currentStreamingIdRef.current = null
      setStreamingMessageId(null)
      setStreamingContent('')
      setStreamingToolCalls([])
    }

    // 🔥 新增：清理处理状态
    setProcessingState(prev => {
      if (prev.messageId === data.messageId) {
        return {
          isProcessing: false,
          messageId: null,
          stepCount: 0,
        }
      }
      return prev
    })
  }, [])

  const handleMessageEnqueued = useCallback(
    (data: {
      id: string
      content: string
      source: 'user' | 'system' | 'trading-bot'
      metadata?: Record<string, unknown>
      timestamp: Date
    }) => {
      console.log('📥 Message enqueued:', data.id)
      // 立即显示队列中的消息
      const enqueuedMessage: ChatMessage = {
        id: data.id,
        role: data.source === 'user' ? 'user' : 'system',
        content: data.content,
        timestamp: new Date(data.timestamp),
        metadata: {
          source: data.source,
          ...data.metadata,
        },
      }

      setMessages(prev => {
        const exists = prev.find(m => m.id === data.id)
        if (exists) return prev
        return [...prev, enqueuedMessage]
      })
    },
    []
  )

  const handleProcessingStart = useCallback(
    (data: { messageId: string; userMessageId: string }) => {
      console.log('🚀 Processing started for message:', data.messageId)
      setProcessingState({
        isProcessing: true,
        messageId: data.messageId,
        stepCount: 0,
      })
    },
    []
  )

  const handleStepProgress = useCallback(
    (data: { messageId: string; stepNumber: number; stepType: string }) => {
      console.log('📊 Step progress:', data.stepNumber, data.stepType)
      setProcessingState(prev => {
        if (prev.messageId === data.messageId) {
          return {
            ...prev,
            stepCount: data.stepNumber,
          }
        }
        return prev
      })
    },
    []
  )

  // 🔥 修复：合并流式消息逻辑
  const allMessages = [...messages]
  if (streamingMessageId && streamingContent) {
    const existsInMessages = messages.some(m => m.id === streamingMessageId)
    if (!existsInMessages) {
      // 创建临时流式消息
      allMessages.push({
        id: streamingMessageId,
        role: 'assistant' as const,
        content: streamingContent,
        timestamp: new Date(),
        isStreaming: true,
        toolCalls: streamingToolCalls.length > 0 ? streamingToolCalls : undefined,
      })
    }
  }

  return {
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
  }
}
