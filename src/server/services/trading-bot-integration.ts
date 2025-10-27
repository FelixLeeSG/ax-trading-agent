import TradingBot from './trading-bot'
import { persistentAgent } from './persistent-agent-service'
import type { Strategy } from './trading-bot'

/**
 * Trading Bot 集成服务
 *
 * 监听 trading-bot 的事件并将更新推送到持久化 Agent
 */
class TradingBotIntegration {
  private static instance: TradingBotIntegration
  private tradingBot: TradingBot
  private isInitialized = false

  private constructor() {
    this.tradingBot = TradingBot.getInstance()
  }

  public static getInstance(): TradingBotIntegration {
    if (!TradingBotIntegration.instance) {
      TradingBotIntegration.instance = new TradingBotIntegration()
    }
    return TradingBotIntegration.instance
  }

  /**
   * 初始化事件监听
   */
  public initialize() {
    if (this.isInitialized) {
      console.log('⚠️  Trading bot integration already initialized')
      return
    }

    // 监听策略更新事件
    this.tradingBot.on('strategy:updated', this.handleStrategyUpdated.bind(this))

    // 监听策略关闭事件
    this.tradingBot.on('strategy:closed', this.handleStrategyClosed.bind(this))

    this.isInitialized = true
    console.log('✅ Trading bot integration initialized')
  }

  /**
   * 处理策略更新事件
   */
  private async handleStrategyUpdated(data: { strategyId: string }) {
    try {
      const strategy = this.tradingBot.getStrategy(data.strategyId)
      const message = this.formatStrategyUpdateMessage(strategy)

      await persistentAgent.enqueueMessage(message, 'trading-bot', {
        strategyId: data.strategyId,
        eventType: 'strategy:updated',
        strategy: this.serializeStrategy(strategy),
      })

      console.log(`📊 Strategy update pushed to agent: ${data.strategyId}`)
    } catch (error) {
      console.error('❌ Failed to handle strategy update:', error)
    }
  }

  /**
   * 处理策略关闭事件
   */
  private async handleStrategyClosed(data: {
    strategyId: string
    reason?: string
    realizedPnl: number
  }) {
    try {
      const strategy = this.tradingBot.getStrategy(data.strategyId)
      const message = this.formatStrategyClosedMessage(strategy, data)

      await persistentAgent.enqueueMessage(message, 'trading-bot', {
        strategyId: data.strategyId,
        eventType: 'strategy:closed',
        strategy: this.serializeStrategy(strategy),
        closeReason: data.reason,
        realizedPnl: data.realizedPnl,
      })

      console.log(`🔴 Strategy closure pushed to agent: ${data.strategyId}`)
    } catch (error) {
      console.error('❌ Failed to handle strategy closure:', error)
    }
  }

  /**
   * 格式化策略更新消息
   */
  private formatStrategyUpdateMessage(strategy: Strategy): string {
    const pnlFormatted = this.formatPnl(strategy.unrealizedPnl)
    const pnlPercent = this.calculatePnlPercent(strategy)

    return `📊 交易策略更新

**策略 ID**: ${strategy.id}
**交易对**: ${strategy.symbol}
**方向**: ${strategy.strategyCode === 'open_long' ? '做多 (Long)' : '做空 (Short)'}
**状态**: ${this.translateStatus(strategy.status)}

**仓位信息**:
- 数量: ${strategy.quantity?.toFixed(4) || 'N/A'}
- 平均入场价: $${strategy.avgEntryPrice?.toFixed(2) || 'N/A'}
- 杠杆: ${strategy.leverage}x

**盈亏情况**:
- 未实现盈亏: ${pnlFormatted} (${pnlPercent})
- 已实现盈亏: ${this.formatPnl(strategy.realizedPnl)}
- 入场手续费: $${strategy.entryFee.toFixed(2)}
- 资金费率: $${strategy.fundingFee.toFixed(2)}

${strategy.takeProfitPrice ? `🎯 止盈价: $${strategy.takeProfitPrice.toFixed(2)}` : ''}
${strategy.stopLossPrice ? `🛡️ 止损价: $${strategy.stopLossPrice.toFixed(2)}` : ''}

请根据当前市场情况和策略表现，提供专业的交易建议和风险评估。`
  }

  /**
   * 格式化策略关闭消息
   */
  private formatStrategyClosedMessage(
    strategy: Strategy,
    data: { reason?: string; realizedPnl: number }
  ): string {
    const pnlFormatted = this.formatPnl(data.realizedPnl)
    const pnlPercent = this.calculatePnlPercent(strategy, data.realizedPnl)
    const isProfit = data.realizedPnl > 0

    const emoji = isProfit ? '🎉' : '😔'
    const result = isProfit ? '盈利' : '亏损'

    return `${emoji} 交易策略已关闭

**策略 ID**: ${strategy.id}
**交易对**: ${strategy.symbol}
**方向**: ${strategy.strategyCode === 'open_long' ? '做多 (Long)' : '做空 (Short)'}
**关闭原因**: ${this.translateCloseReason(data.reason || strategy.archiveReason)}

**仓位信息**:
- 数量: ${strategy.quantity?.toFixed(4) || 'N/A'}
- 平均入场价: $${strategy.avgEntryPrice?.toFixed(2) || 'N/A'}
- 杠杆: ${strategy.leverage}x

**${result}情况**:
- 已实现盈亏: ${pnlFormatted} (${pnlPercent})
- 总手续费: $${(strategy.entryFee + strategy.exitFee + strategy.fundingFee).toFixed(2)}
  - 入场: $${strategy.entryFee.toFixed(2)}
  - 出场: $${strategy.exitFee.toFixed(2)}
  - 资金费: $${strategy.fundingFee.toFixed(2)}

**持仓时长**: ${this.calculateDuration(strategy.createdAt, strategy.closedAt)}

请分析这次交易的得失，总结经验教训，并为后续交易提供优化建议。`
  }

  /**
   * 序列化策略对象（用于 metadata）
   */
  private serializeStrategy(strategy: Strategy) {
    return {
      id: strategy.id,
      symbol: strategy.symbol,
      strategyCode: strategy.strategyCode,
      status: strategy.status,
      amountUsdt: strategy.amountUsdt,
      leverage: strategy.leverage,
      quantity: strategy.quantity,
      avgEntryPrice: strategy.avgEntryPrice,
      unrealizedPnl: strategy.unrealizedPnl,
      realizedPnl: strategy.realizedPnl,
    }
  }

  /**
   * 格式化盈亏金额
   */
  private formatPnl(pnl: number): string {
    const sign = pnl >= 0 ? '+' : ''
    return `${sign}$${pnl.toFixed(2)}`
  }

  /**
   * 计算盈亏百分比
   */
  private calculatePnlPercent(strategy: Strategy, pnl?: number): string {
    const actualPnl = pnl !== undefined ? pnl : strategy.unrealizedPnl
    const investedAmount = strategy.amountUsdt
    const percent = (actualPnl / investedAmount) * 100
    const sign = percent >= 0 ? '+' : ''
    return `${sign}${percent.toFixed(2)}%`
  }

  /**
   * 翻译策略状态
   */
  private translateStatus(status: string): string {
    const statusMap: Record<string, string> = {
      pending: '待成交',
      active: '活跃中',
      closed: '已关闭',
      failed: '失败',
    }
    return statusMap[status] || status
  }

  /**
   * 翻译关闭原因
   */
  private translateCloseReason(reason?: string): string {
    const reasonMap: Record<string, string> = {
      take_profit: '止盈',
      stop_loss: '止损',
      expired: '过期',
      manual: '手动关闭',
    }
    return reasonMap[reason || 'manual'] || reason || '手动关闭'
  }

  /**
   * 计算持仓时长
   */
  private calculateDuration(start: Date, end?: Date): string {
    const endTime = end || new Date()
    const durationMs = endTime.getTime() - start.getTime()
    const hours = Math.floor(durationMs / (1000 * 60 * 60))
    const minutes = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60))

    if (hours > 24) {
      const days = Math.floor(hours / 24)
      const remainingHours = hours % 24
      return `${days}天 ${remainingHours}小时`
    } else if (hours > 0) {
      return `${hours}小时 ${minutes}分钟`
    } else {
      return `${minutes}分钟`
    }
  }

  /**
   * 停止集成（清理）
   */
  public shutdown() {
    if (!this.isInitialized) return

    this.tradingBot.removeAllListeners('strategy:updated')
    this.tradingBot.removeAllListeners('strategy:closed')

    this.isInitialized = false
    console.log('🔌 Trading bot integration stopped')
  }
}

// 导出单例实例
export const tradingBotIntegration = TradingBotIntegration.getInstance()

// 自动初始化
tradingBotIntegration.initialize()
