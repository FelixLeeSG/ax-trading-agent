import { EventEmitter } from 'events'
import { InfoClient } from '@nktkas/hyperliquid'
import { Strategy } from './types'

/**
 * 仓位监控服务
 * 负责监控策略的仓位状态、PnL、过期检查等
 */
export class PositionMonitorService extends EventEmitter {
  private info: InfoClient
  private walletAddress: string
  private monitorInterval?: NodeJS.Timeout
  private readonly checkIntervalMs: number

  constructor(info: InfoClient, walletAddress: string, checkIntervalMs = 30000) {
    super()
    this.info = info
    this.walletAddress = walletAddress
    this.checkIntervalMs = checkIntervalMs
  }

  /**
   * 启动监控
   */
  start() {
    if (this.monitorInterval) {
      return // 已经在运行
    }

    this.monitorInterval = setInterval(() => {
      this.emit('monitor:tick')
    }, this.checkIntervalMs)

    console.log(`[PositionMonitor] Started with interval ${this.checkIntervalMs}ms`)
  }

  /**
   * 停止监控
   */
  stop() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval)
      this.monitorInterval = undefined
      console.log('[PositionMonitor] Stopped')
    }
  }

  /**
   * 检查策略是否过期
   */
  checkExpiredStrategies(strategies: Strategy[]): Strategy[] {
    const now = new Date()
    const expiredStrategies: Strategy[] = []

    for (const strategy of strategies) {
      if (strategy.status === 'active' && strategy.expireAt && strategy.expireAt <= now) {
        expiredStrategies.push(strategy)
        this.emit('strategy:expired', { strategyId: strategy.id })
      }
    }

    return expiredStrategies
  }

  /**
   * 更新单个策略的 PnL
   */
  async updateStrategyPnl(strategy: Strategy): Promise<Strategy | null> {
    if (strategy.status !== 'active') {
      return null
    }

    try {
      const clearinghouse = await this.info.clearinghouseState({ user: this.walletAddress })
      const position = clearinghouse.assetPositions.find(p => p.position.coin === strategy.symbol)

      if (position) {
        const updatedStrategy = {
          ...strategy,
          unrealizedPnl: parseFloat(position.position.unrealizedPnl),
          updatedAt: new Date(),
        }

        this.emit('pnl:updated', {
          strategyId: strategy.id,
          unrealizedPnl: updatedStrategy.unrealizedPnl,
        })

        return updatedStrategy
      }

      return null
    } catch (error) {
      console.error(`[PositionMonitor] Failed to update PnL for ${strategy.id}:`, error)
      return null
    }
  }

  /**
   * 批量更新策略的 PnL
   */
  async updateAllPnl(strategies: Strategy[]): Promise<Map<string, number>> {
    const pnlMap = new Map<string, number>()

    for (const strategy of strategies) {
      if (strategy.status === 'active') {
        const updated = await this.updateStrategyPnl(strategy)
        if (updated) {
          pnlMap.set(strategy.id, updated.unrealizedPnl)
        }
      }
    }

    return pnlMap
  }

  /**
   * 检查止盈止损触发条件（简化版）
   * 在实际使用中，应该由交易所的触发单自动执行
   */
  checkTriggerConditions(
    strategy: Strategy,
    currentPrice: number
  ): {
    shouldTakeProfit: boolean
    shouldStopLoss: boolean
  } {
    let shouldTakeProfit = false
    let shouldStopLoss = false

    if (!strategy.quantity || !strategy.avgEntryPrice) {
      return { shouldTakeProfit, shouldStopLoss }
    }

    if (strategy.strategyCode === 'open_long') {
      // 做多：价格上涨到止盈价或下跌到止损价
      if (strategy.takeProfitPrice && currentPrice >= strategy.takeProfitPrice) {
        shouldTakeProfit = true
      }
      if (strategy.stopLossPrice && currentPrice <= strategy.stopLossPrice) {
        shouldStopLoss = true
      }
    } else if (strategy.strategyCode === 'open_short') {
      // 做空：价格下跌到止盈价或上涨到止损价
      if (strategy.takeProfitPrice && currentPrice <= strategy.takeProfitPrice) {
        shouldTakeProfit = true
      }
      if (strategy.stopLossPrice && currentPrice >= strategy.stopLossPrice) {
        shouldStopLoss = true
      }
    }

    return { shouldTakeProfit, shouldStopLoss }
  }

  /**
   * 获取监控统计信息
   */
  getStats(strategies: Strategy[]) {
    const activeStrategies = strategies.filter(s => s.status === 'active')
    const totalUnrealizedPnl = activeStrategies.reduce((sum, s) => sum + s.unrealizedPnl, 0)
    const totalRealizedPnl = strategies.reduce((sum, s) => sum + s.realizedPnl, 0)

    return {
      activeCount: activeStrategies.length,
      totalCount: strategies.length,
      totalUnrealizedPnl,
      totalRealizedPnl,
      totalPnl: totalUnrealizedPnl + totalRealizedPnl,
    }
  }

  /**
   * 获取运行状态
   */
  isRunning(): boolean {
    return !!this.monitorInterval
  }
}
