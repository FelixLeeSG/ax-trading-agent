'use client'

import { useEffect, useState } from 'react'
import { trpc } from '@/trpc/react'
import { ChatMessage } from '@/components/chat'

interface AgentEventHandlers {
  onMessage: (message: ChatMessage) => void
  onChunk: (data: { messageId: string; chunk: string }) => void
  onToolCall: (data: { messageId: string; toolCall: any }) => void
  onComplete: (data: { messageId: string; response: ChatMessage }) => void
  onError: (error: { messageId: string; error: string }) => void
  onMessageEnqueued: (message: unknown) => void
  onConnectionChange: (status: 'connected' | 'disconnected' | 'error') => void
}

export function useAgentSubscription(handlers: AgentEventHandlers) {
  const [lastEventTime, setLastEventTime] = useState(Date.now())

  trpc.persistentAgent.subscribe.useSubscription(undefined, {
    onStarted: () => {
      console.log('📡 Agent subscription started')
      handlers.onConnectionChange('connected')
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
          handlers.onMessageEnqueued(event.data)
          break
        case 'message':
          handlers.onMessage(event.data as ChatMessage)
          break
        case 'chunk':
          handlers.onChunk(event.data as { messageId: string; chunk: string; timestamp: Date })
          break
        case 'tool-call':
          handlers.onToolCall(event.data as { messageId: string; toolCall: any })
          break
        case 'complete':
          handlers.onComplete(event.data as { messageId: string; response: ChatMessage })
          break
        case 'error':
          handlers.onError(event.data as { messageId: string; error: string })
          break
      }
    },
    onError: error => {
      console.error('❌ Subscription error:', error)
      handlers.onConnectionChange('error')
    },
  })

  // 心跳检测
  useEffect(() => {
    const heartbeatInterval = setInterval(() => {
      const timeSinceLastEvent = Date.now() - lastEventTime
      if (timeSinceLastEvent > 30000) {
        console.warn('⚠️ No events received for 30s, connection may be lost')
        handlers.onConnectionChange('disconnected')
      }
    }, 10000)

    return () => clearInterval(heartbeatInterval)
  }, [lastEventTime, handlers])
}
