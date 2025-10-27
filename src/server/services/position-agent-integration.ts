/**
 * 仓位监控与 Agent 集成服务
 * 将实时仓位变化推送给 Agent 进行决策
 */
import { RealtimeMonitorService, PositionUpdate } from './realtime-monitor.service'
import { persistentAgent } from './persistent-agent-service'

export interface PositionAlertConfig {
  enableAlerts: boolean // 是否启用警告
  highProfitThreshold: number // 高盈利阈值（%）
  highLossThreshold: number // 高亏损阈值（%）
  liquidationDistanceThreshold: number // 清算距离阈值（%）
  enableAutoSuggestions: boolean // 是否自动建议
}

/**
 * 仓位 Agent 集成类
 */
export class PositionAgentIntegration {
  private static instance: PositionAgentIntegration
  private monitor: RealtimeMonitorService
  private config: PositionAlertConfig
  private isInitialized = false

  // 跟踪已发送的警告，避免重复
  private sentAlerts: Map<string, Date> = new Map()
  private readonly ALERT_COOLDOWN_MS = 10 * 60 * 1000 // 10分钟冷却

  // 跟踪仓位更新推送，避免过于频繁
  private lastPositionUpdate: Map<string, Date> = new Map()
  private readonly POSITION_UPDATE_COOLDOWN_MS = 10 * 60 * 1000 // 10分钟冷却

  private constructor(monitor: RealtimeMonitorService, config?: Partial<PositionAlertConfig>) {
    this.monitor = monitor
    this.config = {
      enableAlerts: true,
      highProfitThreshold: 20,
      highLossThreshold: -15,
      liquidationDistanceThreshold: 10,
      enableAutoSuggestions: true,
      ...config,
    }
  }

  public static getInstance(
    monitor: RealtimeMonitorService,
    config?: Partial<PositionAlertConfig>
  ): PositionAgentIntegration {
    if (!PositionAgentIntegration.instance) {
      PositionAgentIntegration.instance = new PositionAgentIntegration(monitor, config)
    }
    return PositionAgentIntegration.instance
  }

  /**
   * 初始化集成
   */
  public initialize() {
    if (this.isInitialized) {
      console.log('⚠️  Position agent integration already initialized')
      return
    }

    // 监听连接事件（重要状态推送给 Agent）
    this.monitor.on('connected', () => {
      console.log('✅ [PositionAgent] Realtime monitoring connected')
      this.sendToAgent('✅ 实时仓位监控已连接', 'system_info')
    })

    this.monitor.on('disconnected', () => {
      console.log('⚠️ [PositionAgent] Realtime monitoring disconnected')
      this.sendToAgent('⚠️ 实时仓位监控断开，正在重连...', 'system_warning')
    })

    // 监听仓位更新
    this.monitor.on('position:update', (position: PositionUpdate) => {
      this.handlePositionUpdate(position)
    })

    // 监听仓位警告
    this.monitor.on('position:alert', (alert: any) => {
      this.handlePositionAlert(alert)
    })

    // 监听价格更新（重要变化）
    this.monitor.on('price:update', (priceUpdate: any) => {
      // 只处理大幅价格变动
      // 可以在这里添加价格突变检测
    })

    this.isInitialized = true
    console.log('✅ Position agent integration initialized with config:', this.config)
  }

  /**
   * 处理仓位更新
   */
  private async handlePositionUpdate(position: PositionUpdate) {
    try {
      // 计算盈亏百分比
      const pnlPercent = (position.unrealizedPnl / position.marginUsed) * 100

      console.log(
        `📊 [PositionAgent] Position update: ${position.symbol} PnL: ${pnlPercent.toFixed(2)}%`
      )

      // 检查冷却时间（避免过于频繁）
      const updateKey = `position_${position.symbol}`
      const lastUpdate = this.lastPositionUpdate.get(updateKey)

      if (lastUpdate) {
        const timeSince = Date.now() - lastUpdate.getTime()
        if (timeSince < this.POSITION_UPDATE_COOLDOWN_MS) {
          console.log(
            `[PositionAgent] Position update ${updateKey} in cooldown (${(timeSince / 1000 / 60).toFixed(1)}min ago)`
          )
          return
        }
      }

      // 只在显著变化时通知
      if (this.isSignificantChange(position, pnlPercent)) {
        const summary = this.formatPositionSummary(position, pnlPercent)
        await this.sendToAgent(summary, 'position_update')

        // 记录更新时间
        this.lastPositionUpdate.set(updateKey, new Date())
      }
    } catch (error) {
      console.error('[PositionAgent] Error handling position update:', error)
    }
  }

  /**
   * 处理仓位警告
   */
  private async handlePositionAlert(alert: any) {
    if (!this.config.enableAlerts) return

    try {
      // 检查是否在冷却期内
      const alertKey = `${alert.type}_${alert.symbol}`
      const lastAlertTime = this.sentAlerts.get(alertKey)

      if (lastAlertTime) {
        const timeSince = Date.now() - lastAlertTime.getTime()
        if (timeSince < this.ALERT_COOLDOWN_MS) {
          console.log(`[PositionAgent] Alert ${alertKey} in cooldown`)
          return
        }
      }

      // 格式化警告消息
      const message = this.formatAlert(alert)
      await this.sendToAgent(message, 'position_alert')

      // 记录警告时间
      this.sentAlerts.set(alertKey, new Date())

      console.log(`⚠️ [PositionAgent] Alert sent: ${alert.type} for ${alert.symbol}`)
    } catch (error) {
      console.error('[PositionAgent] Error handling position alert:', error)
    }
  }

  /**
   * 格式化仓位摘要
   */
  private formatPositionSummary(position: PositionUpdate, pnlPercent: number): string {
    const direction = position.size > 0 ? '做多' : '做空'
    const pnlEmoji = pnlPercent > 0 ? '📈' : '📉'

    return `
${pnlEmoji} 仓位更新 - ${position.symbol}

方向：${direction}
仓位大小：${Math.abs(position.size)}
入场价格：$${position.entryPrice.toFixed(2)}
杠杆：${position.leverage.toFixed(1)}x
未实现盈亏：$${position.unrealizedPnl.toFixed(2)} (${pnlPercent > 0 ? '+' : ''}${pnlPercent.toFixed(2)}%)
已用保证金：$${position.marginUsed.toFixed(2)}
${position.liquidationPrice ? `清算价格：$${position.liquidationPrice.toFixed(2)}` : ''}
    `.trim()
  }

  /**
   * 格式化警告消息
   */
  private formatAlert(alert: any): string {
    const { type, symbol, message } = alert

    let emoji = '⚠️'
    let title = '仓位警告'
    let suggestion = ''

    switch (type) {
      case 'high_profit':
        emoji = '🎉'
        title = '盈利警告'
        if (this.config.enableAutoSuggestions) {
          suggestion =
            '\n\n💡 建议：\n- 调用 get_position 查看详细信息\n- 考虑部分止盈，锁定利润\n- 或调整止盈价格到更高位置'
        }
        break

      case 'high_loss':
        emoji = '🚨'
        title = '亏损警告'
        if (this.config.enableAutoSuggestions) {
          suggestion =
            '\n\n💡 建议：\n- 立即调用 get_position 和 analyze_technicals 评估形势\n- 检查止损设置是否合理\n- 考虑是否需要止损离场'
        }
        break

      case 'near_liquidation':
        emoji = '🔴'
        title = '清算风险警告'
        if (this.config.enableAutoSuggestions) {
          suggestion =
            '\n\n⚠️ 紧急建议：\n- 立即调用 close_position 平仓\n- 或追加保证金降低杠杆\n- 不要犹豫，避免爆仓！'
        }
        break
    }

    return `
${emoji} ${title}

${message}
${suggestion}

时间：${new Date().toLocaleString('zh-CN')}
    `.trim()
  }

  /**
   * 判断是否为显著变化
   */
  private isSignificantChange(position: PositionUpdate, pnlPercent: number): boolean {
    // 显著的盈亏变化（降到 5%）
    if (Math.abs(pnlPercent) > 5) {
      return true
    }

    // 杠杆变化（降到 1x）
    const lastPosition = this.monitor.getLatestPosition(position.symbol)
    if (lastPosition && Math.abs(lastPosition.leverage - position.leverage) > 1) {
      return true
    }

    return false
  }

  /**
   * 发送消息到 Agent
   */
  private async sendToAgent(message: string, type: string) {
    try {
      await persistentAgent.enqueueMessage(message, 'system', {
        type,
        source: 'position_monitor',
        timestamp: new Date().toISOString(),
      })

      console.log(`📤 [PositionAgent] Sent ${type} to agent`)
    } catch (error) {
      console.error('[PositionAgent] Failed to send message to agent:', error)
    }
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<PositionAlertConfig>) {
    this.config = { ...this.config, ...config }
    console.log('[PositionAgent] Config updated:', this.config)
  }

  /**
   * 获取当前配置
   */
  getConfig(): PositionAlertConfig {
    return { ...this.config }
  }

  /**
   * 获取监控统计
   */
  getStats() {
    return {
      isInitialized: this.isInitialized,
      monitorStats: this.monitor.getStats(),
      alertsSent: this.sentAlerts.size,
      config: this.config,
    }
  }

  /**
   * 清理过期警告记录
   */
  cleanupOldAlerts() {
    const now = Date.now()

    // 清理过期警告
    for (const [key, time] of this.sentAlerts.entries()) {
      if (now - time.getTime() > this.ALERT_COOLDOWN_MS * 2) {
        this.sentAlerts.delete(key)
      }
    }

    // 清理过期仓位更新记录
    for (const [key, time] of this.lastPositionUpdate.entries()) {
      if (now - time.getTime() > this.POSITION_UPDATE_COOLDOWN_MS * 2) {
        this.lastPositionUpdate.delete(key)
      }
    }
  }

  /**
   * 停止集成
   */
  public shutdown() {
    if (!this.isInitialized) return

    this.monitor.removeAllListeners('position:update')
    this.monitor.removeAllListeners('position:alert')
    this.monitor.removeAllListeners('connected')
    this.monitor.removeAllListeners('disconnected')

    this.isInitialized = false
    console.log('🔌 Position agent integration stopped')
  }
}

// 从环境变量读取配置
const getConfigFromEnv = (): Partial<PositionAlertConfig> => {
  return {
    enableAlerts: process.env.POSITION_ALERTS_ENABLED !== 'false',
    highProfitThreshold: process.env.POSITION_HIGH_PROFIT_THRESHOLD
      ? parseFloat(process.env.POSITION_HIGH_PROFIT_THRESHOLD)
      : 20,
    highLossThreshold: process.env.POSITION_HIGH_LOSS_THRESHOLD
      ? parseFloat(process.env.POSITION_HIGH_LOSS_THRESHOLD)
      : -15,
    liquidationDistanceThreshold: process.env.POSITION_LIQUIDATION_DISTANCE
      ? parseFloat(process.env.POSITION_LIQUIDATION_DISTANCE)
      : 10,
    enableAutoSuggestions: process.env.POSITION_AUTO_SUGGESTIONS !== 'false',
  }
}

export { getConfigFromEnv as getPositionAlertConfigFromEnv }
