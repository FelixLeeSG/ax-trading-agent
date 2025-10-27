'use client'

import { useState, useCallback, useEffect } from 'react'
import { ChatMessage } from '@/components/chat'

export function useAgentMessages(initialMessages: ChatMessage[] = []) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages)
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null)
  const [streamingContent, setStreamingContent] = useState('')
  const [pendingToolCalls, setPendingToolCalls] = useState<Map<string, any[]>>(new Map())

  const handleMessage = useCallback((message: ChatMessage) => {
    console.log('📨 New message:', message.role, message.id)
    setMessages(prev => {
      const exists = prev.find(m => m.id === message.id)
      if (exists) return prev
      return [...prev, message]
    })

    if (message.role === 'assistant') {
      setStreamingMessageId(null)
      setStreamingContent('')
    }
  }, [])

  const handleChunk = useCallback((data: { messageId: string; chunk: string }) => {
    console.log('📝 Chunk:', data.chunk)
    setStreamingMessageId(prevId => {
      if (prevId !== data.messageId) {
        setStreamingContent(data.chunk)
      } else {
        setStreamingContent(prev => prev + data.chunk)
      }
      return data.messageId
    })
  }, [])

  const handleToolCall = useCallback((data: { messageId: string; toolCall: any }) => {
    console.log('🔧 Tool call:', data.toolCall)
    setPendingToolCalls(prev => {
      const newMap = new Map(prev)
      const existing = newMap.get(data.messageId) || []
      newMap.set(data.messageId, [...existing, data.toolCall])
      return newMap
    })
  }, [])

  const handleComplete = useCallback((data: { messageId: string; response: ChatMessage }) => {
    console.log('✅ Complete:', data.messageId)
    const toolCalls = pendingToolCalls.get(data.messageId) || []

    setMessages(prev => {
      return prev.map(msg => {
        if (msg.id === data.response.id) {
          return {
            ...msg,
            toolCalls: toolCalls.length > 0 ? toolCalls : msg.toolCalls,
          }
        }
        return msg
      })
    })

    setPendingToolCalls(prev => {
      const newMap = new Map(prev)
      newMap.delete(data.messageId)
      return newMap
    })
  }, [pendingToolCalls])

  // 合并流式消息
  const allMessages = [...messages]
  if (streamingMessageId && streamingContent) {
    const existsInMessages = messages.some(m => m.id === streamingMessageId)
    if (!existsInMessages) {
      const currentToolCalls = pendingToolCalls.get(streamingMessageId) || []
      allMessages.push({
        id: streamingMessageId,
        role: 'assistant' as const,
        content: streamingContent,
        timestamp: new Date(),
        isStreaming: true,
        toolCalls: currentToolCalls.length > 0 ? currentToolCalls : undefined,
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
  }
}
