'use client'

import { useState, useCallback } from 'react'

export type ConnectionStatus = 'connected' | 'disconnected' | 'error'

export function useAgentConnection() {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connected')

  const handleConnectionChange = useCallback((status: ConnectionStatus) => {
    console.log('🔌 Connection status changed:', status)
    setConnectionStatus(status)
  }, [])

  return {
    connectionStatus,
    handleConnectionChange,
  }
}
