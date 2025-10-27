'use client'

import { useState, useEffect } from 'react'
import { trpc } from '@/trpc/react'

interface MarketPrice {
  symbol: string
  price: number
  change24h: number | null
}

interface PositionInfo {
  symbol: string
  side: 'long' | 'short'
  size: number
  entryPrice: number
  leverage: number
  unrealizedPnl: number
  positionValue: number
  marginUsed: number
}

interface PortfolioData {
  accountValue: number
  availableBalance: number
  totalMarginUsed: number
  totalPositions: number
  activePositions: number
  totalUnrealizedPnl: number
  positions: PositionInfo[]
}

export function useMarketData() {
  const [marketPrices, setMarketPrices] = useState<MarketPrice[]>([])
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  trpc.persistentAgent.subscribeMarketData.useSubscription(undefined, {
    onStarted: () => {
      console.log('📊 Market data subscription started')
      setIsLoading(true)
    },
    onData: event => {
      if (event.type === 'market-prices') {
        const prices = event.data as MarketPrice[]
        setMarketPrices(prices)
        setIsLoading(false)
      } else if (event.type === 'portfolio') {
        const portfolioData = event.data as PortfolioData
        setPortfolio(portfolioData)
        setIsLoading(false)
      } else if (event.type === 'error') {
        // console.error('❌ Market data error:', event?.data)
        setIsLoading(false)
      }
    },
    onError: error => {
      console.error('❌ Market data subscription error:', error)
      setIsLoading(false)
    },
  })

  return {
    marketPrices,
    portfolio,
    isLoading,
  }
}
