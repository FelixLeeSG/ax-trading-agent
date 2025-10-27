/**
 * 市场信号工具 - 供 Trading Agent 使用
 */
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { SignalRepository, SnapshotRepository } from '../../db/signal-repository'

/**
 * 工具 1: 获取最新市场信号
 */
export const getMarketSignalsTool = createTool({
  id: 'get_market_signals',
  description: `获取最新的市场交易信号，包括：
- 价格突破信号（24h涨跌幅>5%）
- 极端情绪信号（Fear & Greed指数极值）
- 市场结构变化（山寨币季节等）

使用场景：
- 用户询问"有什么交易机会"时
- 需要分析市场趋势时
- 制定交易策略时`,
  inputSchema: z.object({
    limit: z.number().optional().default(10).describe('返回信号数量，默认10条'),
    symbol: z
      .string()
      .optional()
      .describe('过滤特定币种（BTC/ETH/SOL），不填则返回所有'),
    onlyUnprocessed: z
      .boolean()
      .optional()
      .default(true)
      .describe('是否只返回未处理的信号，默认true'),
  }),
  execute: async ({ context }) => {
    try {
      const { limit, symbol, onlyUnprocessed } = context

      let signals
      if (onlyUnprocessed) {
        signals = await SignalRepository.findUnprocessedSignals(limit)
      } else {
        signals = await SignalRepository.findSignals({ symbol, limit })
      }

      // 格式化输出
      const formattedSignals = signals.map(s => ({
        id: s.id, // 添加 ID，用于标记信号已处理
        symbol: s.symbol,
        action: s.action, // buy/sell/watch
        type: s.type,
        strength: s.strength, // high/medium/low
        score: s.score,
        reason: s.reason,
        created_at: s.created_at.toISOString(),
        expires_at: s.expires_at?.toISOString(),
        metadata: s.metadata,
      }))

      return {
        success: true,
        count: formattedSignals.length,
        signals: formattedSignals,
        message:
          formattedSignals.length === 0
            ? '当前没有检测到交易信号'
            : `检测到 ${formattedSignals.length} 个交易信号`,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

/**
 * 工具 2: 获取当前市场价格快照
 */
export const getCurrentPricesTool = createTool({
  id: 'get_current_prices',
  description: `获取实时市场价格和指标，包括：
- 当前价格和涨跌幅（1h/24h/7d）
- 交易量和市值
- Fear & Greed 指数（仅BTC）
- BTC市场占比（仅BTC）
- 距离历史高点的距离

使用场景：
- 用户询问当前价格时
- 需要分析市场整体情况时
- 评估交易时机时`,
  inputSchema: z.object({
    symbols: z
      .array(z.string())
      .optional()
      .default(['BTC', 'ETH', 'SOL'])
      .describe('查询的币种列表'),
  }),
  execute: async ({ context }) => {
    try {
      const { symbols } = context
      const snapshots = await SnapshotRepository.findLatestSnapshots(symbols)

      const formattedSnapshots = snapshots.map(s => ({
        symbol: s.symbol,
        price: s.price,
        price_change_24h: s.price_change_percentage_24h,
        price_change_1h: s.price_change_percentage_1h,
        price_change_7d: s.price_change_percentage_7d,
        volume_24h: s.volume_24h,
        market_cap: s.market_cap,
        ath_distance: s.ath_change_percentage,
        fear_greed_index: s.fear_greed_index,
        btc_dominance: s.btc_dominance,
        last_update: s.created_at.toISOString(),
      }))

      return {
        success: true,
        count: formattedSnapshots.length,
        data: formattedSnapshots,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

/**
 * 工具 3: 分析特定市场信号
 */
export const analyzeMarketSignalTool = createTool({
  id: 'analyze_market_signal',
  description: `深入分析某个市场信号，提供更详细的市场背景信息。

使用场景：
- 需要决策是否执行交易时
- 用户要求分析某个具体信号时`,
  inputSchema: z.object({
    symbol: z.string().describe('要分析的币种（BTC/ETH/SOL）'),
  }),
  execute: async ({ context }) => {
    try {
      const { symbol } = context

      // 获取该币种的最新信号
      const signals = await SignalRepository.findSignals({
        symbol: symbol.toUpperCase(),
        limit: 5,
      })

      // 获取当前价格快照
      const snapshots = await SnapshotRepository.findLatestSnapshots([symbol.toUpperCase()])
      const currentSnapshot = snapshots[0]

      if (!currentSnapshot) {
        return {
          success: false,
          error: `没有找到 ${symbol} 的市场数据`,
        }
      }

      // 获取历史快照用于趋势分析
      const historicalSnapshots = await SnapshotRepository.findSnapshots(
        symbol.toUpperCase(),
        20
      )

      // 计算趋势
      const priceChanges = historicalSnapshots
        .slice(0, 5)
        .map(s => s.price_change_percentage_24h)
      const avgChange = priceChanges.reduce((a, b) => a + b, 0) / priceChanges.length

      return {
        success: true,
        symbol: symbol.toUpperCase(),
        current_state: {
          price: currentSnapshot.price,
          change_24h: currentSnapshot.price_change_percentage_24h,
          volume_24h: currentSnapshot.volume_24h,
          market_cap: currentSnapshot.market_cap,
          fear_greed_index: currentSnapshot.fear_greed_index,
          btc_dominance: currentSnapshot.btc_dominance,
        },
        recent_signals: signals.map(s => ({
          action: s.action,
          reason: s.reason,
          strength: s.strength,
          created_at: s.created_at.toISOString(),
        })),
        trend_analysis: {
          avg_24h_change_last_5_periods: avgChange,
          trend: avgChange > 2 ? 'bullish' : avgChange < -2 ? 'bearish' : 'neutral',
        },
        recommendation:
          signals.length > 0
            ? `检测到 ${signals.length} 个信号，最新：${signals[0].reason}`
            : '当前没有活跃信号',
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

/**
 * 工具 4: 标记信号为已处理
 */
export const markSignalProcessedTool = createTool({
  id: 'mark_signal_processed',
  description: '标记某个信号为已处理，避免重复分析相同信号',
  inputSchema: z.object({
    signalId: z.string().describe('信号ID'),
    action: z
      .enum(['traded', 'ignored'])
      .optional()
      .describe('处理动作：traded（已交易）或 ignored（已忽略）'),
  }),
  execute: async ({ context }) => {
    try {
      const { signalId, action } = context
      await SignalRepository.markAsProcessed(signalId)
      return {
        success: true,
        message: `信号 ${signalId} 已标记为已处理${action ? ` (${action})` : ''}`,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

/**
 * 导出所有市场信号工具
 */
export const marketSignalTools = [
  getMarketSignalsTool,
  getCurrentPricesTool,
  analyzeMarketSignalTool,
  markSignalProcessedTool,
]
