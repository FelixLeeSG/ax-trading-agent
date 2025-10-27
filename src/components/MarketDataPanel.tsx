'use client'

import { TrendingUp, TrendingDown, DollarSign, Activity } from 'lucide-react'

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

interface MarketDataPanelProps {
  marketPrices?: MarketPrice[]
  portfolio?: PortfolioData
  isLoading?: boolean
}

export function MarketDataPanel({
  marketPrices = [],
  portfolio,
  isLoading = false,
}: MarketDataPanelProps) {
  const formatPrice = (price: number) => {
    return price.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }

  const formatPnL = (pnl: number) => {
    const formatted = formatPrice(Math.abs(pnl))
    return pnl >= 0 ? `+${formatted}` : `-${formatted}`
  }

  return (
    <div className="space-y-8">
      {/* 市场价格 */}
      <div>
        <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
          <Activity className="h-4 w-4" />
          市场行情
        </h3>
        <div className="grid grid-cols-3 gap-3">
          {isLoading && marketPrices.length === 0 ? (
            <div className="col-span-3 py-4 text-center text-sm text-gray-500">加载中...</div>
          ) : marketPrices.length === 0 ? (
            <div className="col-span-3 py-4 text-center text-sm text-gray-500">暂无数据</div>
          ) : (
            marketPrices.map(market => (
              <div
                key={market.symbol}
                className="rounded-lg bg-gray-100/50 p-3 transition-all hover:bg-gray-100 dark:bg-gray-800/30 dark:hover:bg-gray-800/50"
              >
                <div className="text-xs font-medium text-gray-600 dark:text-gray-400">
                  {market.symbol}
                </div>
                <div className="mt-1.5 text-base font-bold text-gray-900 dark:text-gray-100">
                  {formatPrice(market.price)}
                </div>
                {market.change24h !== null && (
                  <div
                    className={`mt-1 flex items-center gap-1 text-xs font-medium ${
                      market.change24h >= 0
                        ? 'text-green-600 dark:text-green-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {market.change24h >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {market.change24h >= 0 ? '+' : ''}
                    {market.change24h?.toFixed(2)}%
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* 资产概览 */}
      {portfolio && (
        <div>
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
            <DollarSign className="h-4 w-4" />
            资产概览
          </h3>
          <div>
            {/* 账户余额信息 */}
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-blue-50/50 p-3.5 transition-all hover:bg-blue-50 dark:bg-blue-900/10 dark:hover:bg-blue-900/20">
                <div className="text-xs font-medium text-blue-600 dark:text-blue-400">账户总值</div>
                <div className="mt-1.5 text-lg font-bold text-blue-700 dark:text-blue-300">
                  {formatPrice(portfolio.accountValue)}
                </div>
              </div>
              <div className="rounded-lg bg-green-50/50 p-3.5 transition-all hover:bg-green-50 dark:bg-green-900/10 dark:hover:bg-green-900/20">
                <div className="text-xs font-medium text-green-600 dark:text-green-400">
                  可用余额
                </div>
                <div className="mt-1.5 text-lg font-bold text-green-700 dark:text-green-300">
                  {formatPrice(portfolio.availableBalance)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-gray-100/50 p-3.5 transition-all hover:bg-gray-100 dark:bg-gray-800/30 dark:hover:bg-gray-800/50">
                <div className="text-xs font-medium text-gray-600 dark:text-gray-400">活跃持仓</div>
                <div className="mt-1.5 text-xl font-bold text-gray-900 dark:text-gray-100">
                  {portfolio.activePositions}
                </div>
              </div>
              <div className="rounded-lg bg-gray-100/50 p-3.5 transition-all hover:bg-gray-100 dark:bg-gray-800/30 dark:hover:bg-gray-800/50">
                <div className="text-xs font-medium text-gray-600 dark:text-gray-400">
                  未实现盈亏
                </div>
                <div
                  className={`mt-1.5 text-xl font-bold ${
                    portfolio.totalUnrealizedPnl >= 0
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {formatPnL(portfolio.totalUnrealizedPnl)}
                </div>
              </div>
            </div>

            {/* 持仓列表 */}
            {portfolio.positions.length > 0 && (
              <div className="mt-6">
                <div className="mb-3 text-xs font-medium text-gray-600 dark:text-gray-400">
                  当前持仓
                </div>
                <div className="space-y-2">
                  {portfolio.positions.map((position, index) => (
                    <div
                      key={`${position.symbol}-${index}`}
                      className="flex items-center justify-between rounded-lg bg-gray-100/50 p-3.5 transition-all hover:bg-gray-100 dark:bg-gray-800/30 dark:hover:bg-gray-800/50"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                            {position.symbol}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                              position.side === 'long'
                                ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                            }`}
                          >
                            {position.side === 'long' ? '做多' : '做空'}
                          </span>
                          <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                            {position.leverage.toFixed(1)}x
                          </span>
                        </div>
                        <div className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                          数量: {position.size.toFixed(4)} | 入场:{' '}
                          {formatPrice(position.entryPrice)}
                        </div>
                        <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                          保证金: {formatPrice(position.marginUsed)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`text-base font-semibold ${
                            position.unrealizedPnl >= 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatPnL(position.unrealizedPnl)}
                        </div>
                        <div className="mt-1 text-xs font-medium text-gray-500 dark:text-gray-400">
                          {((position.unrealizedPnl / position.marginUsed) * 100).toFixed(2)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
