'use client'

import { trpc } from '@/trpc/react'
import { useState } from 'react'
import { TrendingUp, TrendingDown, Clock, DollarSign, Activity } from 'lucide-react'

interface TradeHistoryPanelProps {
  className?: string
}

export function TradeHistoryPanel({ className = '' }: TradeHistoryPanelProps) {
  const [selectedTab, setSelectedTab] = useState<'trades' | 'statistics'>('trades')
  const [limit, setLimit] = useState(20)

  // 查询交易记录
  const { data: tradesData, isLoading: tradesLoading } = trpc.tradeHistory.getAllTrades.useQuery(
    { limit },
    { refetchInterval: 5000 } // 每5秒刷新一次
  )

  // 查询统计数据
  const { data: statistics, isLoading: statsLoading } = trpc.tradeHistory.getStatistics.useQuery(
    undefined,
    { refetchInterval: 5000 }
  )

  const trades = tradesData?.trades || []

  // 格式化金额
  const formatMoney = (value: number) => {
    const sign = value >= 0 ? '+' : ''
    return `${sign}$${value.toFixed(2)}`
  }

  // 格式化时间
  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  // 格式化持续时间
  const formatDuration = (minutes: number | null) => {
    if (minutes === null) return '-'
    if (minutes < 60) return `${minutes}分钟`
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return `${hours}小时${mins}分钟`
  }

  return (
    <div className={`flex h-full flex-col bg-white dark:bg-gray-900 ${className}`}>
      {/* 标题栏 */}
      <div className="flex items-center justify-between border-b border-gray-200 p-4 dark:border-gray-700">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">交易记录</h2>
        <div className="flex gap-2">
          <button
            onClick={() => setSelectedTab('trades')}
            className={`rounded-md px-3 py-1 text-sm transition-colors ${
              selectedTab === 'trades'
                ? 'bg-blue-500 text-white'
                : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
            }`}
          >
            交易列表
          </button>
          <button
            onClick={() => setSelectedTab('statistics')}
            className={`rounded-md px-3 py-1 text-sm transition-colors ${
              selectedTab === 'statistics'
                ? 'bg-blue-500 text-white'
                : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
            }`}
          >
            统计数据
          </button>
        </div>
      </div>

      {/* 内容区域 */}
      <div className="flex-1 overflow-y-auto">
        {selectedTab === 'trades' && (
          <div className="space-y-2 p-4">
            {tradesLoading ? (
              <div className="py-8 text-center text-gray-500 dark:text-gray-400">加载中...</div>
            ) : trades.length === 0 ? (
              <div className="py-8 text-center text-gray-500 dark:text-gray-400">暂无交易记录</div>
            ) : (
              trades.map(trade => (
                <div
                  key={trade.id}
                  className="rounded-lg border border-gray-200 bg-gray-50 p-3 transition-colors hover:border-blue-300 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-blue-600"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      {/* 第一行：币种和方向 */}
                      <div className="mb-1 flex items-center gap-2">
                        <span className="font-semibold text-gray-900 dark:text-gray-100">
                          {trade.symbol}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-medium ${
                            trade.side === 'long'
                              ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                              : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                          }`}
                        >
                          {trade.side === 'long' ? '做多' : '做空'}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-xs ${
                            trade.status === 'active'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                              : trade.status === 'closed'
                                ? 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300'
                                : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200'
                          }`}
                        >
                          {trade.status === 'active'
                            ? '持仓中'
                            : trade.status === 'closed'
                              ? '已平仓'
                              : trade.status}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {trade.leverage}x
                        </span>
                      </div>

                      {/* 第二行：价格信息 */}
                      <div className="mb-1 flex items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
                        <span>开仓: ${trade.entryPrice?.toFixed(2) || '-'}</span>
                        {trade.closePrice && <span>平仓: ${trade.closePrice.toFixed(2)}</span>}
                        <span>数量: {trade.quantity?.toFixed(4) || '-'}</span>
                      </div>

                      {/* 第三行：PnL和时间 */}
                      <div className="flex items-center gap-4 text-xs">
                        <span
                          className={`font-medium ${
                            (trade.realizedPnl || trade.unrealizedPnl) >= 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {trade.status === 'closed'
                            ? formatMoney(trade.realizedPnl)
                            : formatMoney(trade.unrealizedPnl)}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400">
                          {formatTime(trade.createdAt)}
                        </span>
                        {trade.duration && (
                          <span className="text-gray-500 dark:text-gray-400">
                            <Clock className="mr-1 inline h-3 w-3" />
                            {formatDuration(trade.duration)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}

            {/* 加载更多按钮 */}
            {trades.length >= limit && (
              <button
                onClick={() => setLimit(limit + 20)}
                className="w-full rounded-lg py-2 text-sm text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/20"
              >
                加载更多
              </button>
            )}
          </div>
        )}

        {selectedTab === 'statistics' && (
          <div className="space-y-4 p-4">
            {statsLoading ? (
              <div className="py-8 text-center text-gray-500 dark:text-gray-400">加载中...</div>
            ) : statistics ? (
              <>
                {/* 概览卡片 */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100 p-4 dark:border-blue-700 dark:from-blue-900/20 dark:to-blue-800/20">
                    <div className="mb-2 flex items-center gap-2">
                      <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span className="text-sm text-gray-600 dark:text-gray-400">总交易</span>
                    </div>
                    <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                      {statistics.totalTrades}
                    </div>
                    <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      持仓中: {statistics.activeTrades} | 已平仓: {statistics.closedTrades}
                    </div>
                  </div>

                  <div
                    className={`rounded-lg border p-4 ${
                      statistics.totalRealizedPnl >= 0
                        ? 'border-green-200 bg-gradient-to-br from-green-50 to-green-100 dark:border-green-700 dark:from-green-900/20 dark:to-green-800/20'
                        : 'border-red-200 bg-gradient-to-br from-red-50 to-red-100 dark:border-red-700 dark:from-red-900/20 dark:to-red-800/20'
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <DollarSign
                        className={`h-4 w-4 ${
                          statistics.totalRealizedPnl >= 0
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      />
                      <span className="text-sm text-gray-600 dark:text-gray-400">总盈亏</span>
                    </div>
                    <div
                      className={`text-2xl font-bold ${
                        statistics.totalRealizedPnl >= 0
                          ? 'text-green-700 dark:text-green-300'
                          : 'text-red-700 dark:text-red-300'
                      }`}
                    >
                      {formatMoney(statistics.totalRealizedPnl)}
                    </div>
                    <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      未实现: {formatMoney(statistics.totalUnrealizedPnl)}
                    </div>
                  </div>

                  <div className="rounded-lg border border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100 p-4 dark:border-purple-700 dark:from-purple-900/20 dark:to-purple-800/20">
                    <div className="mb-2 flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                      <span className="text-sm text-gray-600 dark:text-gray-400">胜率</span>
                    </div>
                    <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                      {statistics.winRate.toFixed(1)}%
                    </div>
                    <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      盈利: {statistics.profitableTrades} | 亏损: {statistics.losingTrades}
                    </div>
                  </div>

                  <div className="rounded-lg border border-orange-200 bg-gradient-to-br from-orange-50 to-orange-100 p-4 dark:border-orange-700 dark:from-orange-900/20 dark:to-orange-800/20">
                    <div className="mb-2 flex items-center gap-2">
                      <TrendingDown className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                      <span className="text-sm text-gray-600 dark:text-gray-400">平均盈亏</span>
                    </div>
                    <div
                      className={`text-2xl font-bold ${
                        statistics.averagePnl >= 0
                          ? 'text-green-700 dark:text-green-300'
                          : 'text-red-700 dark:text-red-300'
                      }`}
                    >
                      {formatMoney(statistics.averagePnl)}
                    </div>
                    <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      手续费: {formatMoney(statistics.totalFees)}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-gray-500 dark:text-gray-400">暂无数据</div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
