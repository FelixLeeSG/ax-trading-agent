'use client'

import { useEffect, useState, useRef } from 'react'
import { trpc } from '@/trpc/react'
import { ChatMessage } from '@/components/chat'

interface AgentEventHandlers {
  onMessage: (message: ChatMessage) => void
  onChunk: (data: { messageId: string; chunk: string }) => void
  onToolCall: (data: { messageId: string; toolCall: any }) => void
  onComplete: (data: { messageId: string; response: ChatMessage }) => void
  onError: (error: { messageId: string; error: string }) => void
  onMessageEnqueued: (data: {
    id: string
    content: string
    source: 'user' | 'system' | 'trading-bot'
    metadata?: Record<string, unknown>
    timestamp: Date
  }) => void
  onProcessingStart?: (data: { messageId: string; userMessageId: string }) => void
  onStepProgress?: (data: { messageId: string; stepNumber: number; stepType: string }) => void
  onConnectionChange: (status: 'connected' | 'disconnected' | 'error') => void
}

export function useAgentSubscription(handlers: AgentEventHandlers) {
  const [lastEventTime, setLastEventTime] = useState(Date.now())
  // 使用 ref 存储 handlers，避免在订阅配置中引用导致重复订阅
  const handlersRef = useRef(handlers)

  // 始终更新 ref 以获取最新的 handlers
  useEffect(() => {
    handlersRef.current = handlers
  }, [handlers])

  trpc.persistentAgent.subscribe.useSubscription(undefined, {
    onStarted: () => {
      console.log('📡 Agent subscription started')
      handlersRef.current.onConnectionChange('connected')
      setLastEventTime(Date.now())
    },
    onData: event => {
      setLastEventTime(Date.now())

      if (event.type !== 'heartbeat') {
        console.log('📥 Event received:', event.type)
      }

      switch (event.type) {
        case 'heartbeat':
          break
        case 'message-enqueued':
          handlersRef.current.onMessageEnqueued(
            event.data as {
              id: string
              content: string
              source: 'user' | 'system' | 'trading-bot'
              metadata?: Record<string, unknown>
              timestamp: Date
            }
          )
          break
        case 'processing-start':
          handlersRef.current.onProcessingStart?.(
            event.data as { messageId: string; userMessageId: string }
          )
          break
        case 'step-progress':
          handlersRef.current.onStepProgress?.(
            event.data as { messageId: string; stepNumber: number; stepType: string }
          )
          break
        case 'message':
          handlersRef.current.onMessage(event.data as ChatMessage)
          break
        case 'chunk':
          handlersRef.current.onChunk(
            event.data as { messageId: string; chunk: string; timestamp: Date }
          )
          break
        case 'tool-call':
          handlersRef.current.onToolCall(event.data as { messageId: string; toolCall: any })
          break
        case 'complete':
          handlersRef.current.onComplete(event.data as { messageId: string; response: ChatMessage })
          break
        case 'error':
          handlersRef.current.onError(event.data as { messageId: string; error: string })
          break
      }
    },
    onError: error => {
      console.error('❌ Subscription error:', error)
      handlersRef.current.onConnectionChange('error')
    },
  })

  // 心跳检测 - 移除 handlers 依赖，使用 handlersRef
  useEffect(() => {
    const heartbeatInterval = setInterval(() => {
      const timeSinceLastEvent = Date.now() - lastEventTime
      if (timeSinceLastEvent > 30000) {
        console.warn('⚠️ No events received for 30s, connection may be lost')
        handlersRef.current.onConnectionChange('disconnected')
      }
    }, 10000)

    return () => clearInterval(heartbeatInterval)
  }, [lastEventTime]) // 移除 handlers 依赖
}
