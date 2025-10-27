/**
 * 市场信号通知服务
 * 负责将重要信号推送给 Agent
 */
import { EventEmitter } from 'events'
import type { MarketSignal } from './types'
import type { MarketSignalScheduler } from './scheduler.service'

export interface NotificationConfig {
  // 推送阈值
  minStrength: 'high' | 'medium' | 'low' // 最低强度
  minScore: number // 最低评分
  enablePush: boolean // 是否启用推送

  // 摘要配置
  summaryInterval: number // 摘要间隔（分钟）
  enableSummary: boolean // 是否启用摘要

  // 防重复
  cooldownMinutes: number // 同类型信号推送间隔（分钟）
}

/**
 * 信号通知器
 */
export class SignalNotifier extends EventEmitter {
  private config: NotificationConfig
  private lastNotifications: Map<string, Date> = new Map()
  private summaryTimer?: NodeJS.Timeout
  private recentSignals: MarketSignal[] = []

  constructor(config?: Partial<NotificationConfig>) {
    super()
    this.config = {
      minStrength: 'low', // 接受所有强度信号
      minScore: 50, // 适中的评分阈值
      enablePush: true,
      summaryInterval: 120, // 默认2小时
      enableSummary: true,
      cooldownMinutes: 30, // 30 分钟冷却，每小时可推送2次
      ...config,
    }
  }

  /**
   * 连接到调度器，开始监听信号
   */
  connectToScheduler(scheduler: MarketSignalScheduler) {
    // 监听信号检测事件
    scheduler.on('signal:detected', (signal: MarketSignal) => {
      this.handleSignal(signal)
    })

    // 启动定期摘要
    if (this.config.enableSummary) {
      this.startSummaryTimer()
    }

    console.log('[SignalNotifier] Connected to scheduler')
  }

  /**
   * 处理新信号
   */
  private handleSignal(signal: MarketSignal) {
    // 添加到最近信号列表
    this.recentSignals.push(signal)
    if (this.recentSignals.length > 50) {
      this.recentSignals.shift() // 只保留最近50个
    }

    // 判断是否需要推送
    if (this.config.enablePush && this.shouldPush(signal)) {
      this.pushSignalToAgent(signal)
    }
  }

  /**
   * 判断是否应该推送信号
   */
  private shouldPush(signal: MarketSignal): boolean {
    // 1. 检查强度
    const strengthOrder = { low: 1, medium: 2, high: 3 }
    const minStrengthLevel = strengthOrder[this.config.minStrength]
    const signalStrengthLevel = strengthOrder[signal.strength]

    if (signalStrengthLevel < minStrengthLevel) {
      return false
    }

    // 2. 检查评分
    if (Math.abs(signal.score) < this.config.minScore) {
      return false
    }

    // 3. 检查冷却时间（避免重复推送）
    const key = `${signal.type}_${signal.symbol}_${signal.action}`
    const lastTime = this.lastNotifications.get(key)
    if (lastTime) {
      const minutesAgo = (Date.now() - lastTime.getTime()) / 1000 / 60
      if (minutesAgo < this.config.cooldownMinutes) {
        console.log(
          `[SignalNotifier] Signal ${key} in cooldown (${minutesAgo.toFixed(1)}min ago)`
        )
        return false
      }
    }

    // 记录推送时间
    this.lastNotifications.set(key, new Date())
    return true
  }

  /**
   * 推送信号给 Agent
   */
  private pushSignalToAgent(signal: MarketSignal) {
    const strengthEmoji = signal.strength === 'high' ? '🔥' : '⚡️'
    const actionEmoji = signal.action === 'buy' ? '🟢' : signal.action === 'sell' ? '🔴' : '⚪️'

    const message = `
🚨 自动交易信号 - 需要立即决策

${strengthEmoji} ${actionEmoji} 【${signal.symbol}】${signal.action.toUpperCase()} 信号

信号ID：${signal.id}
类型：${signal.type}
强度：${signal.strength}
评分：${signal.score.toFixed(1)}/100
时间：${signal.created_at.toISOString()}

${signal.reason}

⚠️ 你必须立即做出决策：

1. 分析信号：
   - 调用 analyze_technicals('${signal.symbol}') 获取技术分析
   - 调用 get_portfolio_summary() 检查当前仓位
   - 调用 list_strategies({symbol: '${signal.symbol}'}) 检查是否已有持仓

2. 评估风险：
   - 检查技术分析置信度是否 >= 70%
   - 检查信号强度是否为 'high' 或 'medium'
   - 检查总仓位是否 < $1000 USDT
   - 检查该币种是否已有持仓

3. 做出决策（必须二选一）：

   选项 A: 执行交易
   - 如果满足所有风险条件，调用 open_${signal.action === 'buy' ? 'long' : signal.action === 'sell' ? 'short' : 'position'}
   - 金额: $50-100 USDT
   - 杠杆: 1x
   - 必须设置止损和止盈
   - 调用 mark_signal_processed 标记为 'traded'

   选项 B: 拒绝信号
   - 如果不满足条件，不要交易
   - 调用 mark_signal_processed 标记为 'ignored'
   - 在 note 中说明拒绝原因

⏰ 这是自动化系统，不要询问用户，立即分析并决策！
    `.trim()

    // 发出通知事件
    this.emit('notify:agent', {
      type: 'signal_alert',
      signal,
      message,
      metadata: {
        signalId: signal.id,
        requiresAction: true,
        deadline: new Date(Date.now() + 5 * 60 * 1000).toISOString(), // 5分钟内处理
      },
    })

    console.log(`[SignalNotifier] Pushed signal to agent: ${signal.symbol} ${signal.action} - REQUIRES ACTION`)
  }


  /**
   * 启动定期摘要定时器
   */
  private startSummaryTimer() {
    const intervalMs = this.config.summaryInterval * 60 * 1000

    this.summaryTimer = setInterval(() => {
      this.generateSummary()
    }, intervalMs)

    console.log(
      `[SignalNotifier] Summary timer started (every ${this.config.summaryInterval} minutes)`
    )
  }

  /**
   * 生成市场摘要
   */
  private generateSummary() {
    // 获取最近时间段的信号
    const cutoffTime = new Date(Date.now() - this.config.summaryInterval * 60 * 1000)
    const periodSignals = this.recentSignals.filter(s => s.created_at >= cutoffTime)

    if (periodSignals.length === 0) {
      console.log('[SignalNotifier] No signals in period, skipping summary')
      return
    }

    // 统计
    const bySymbol: Record<string, { buy: number; sell: number; watch: number; close: number }> = {}
    const highStrengthCount = periodSignals.filter(s => s.strength === 'high').length

    for (const signal of periodSignals) {
      if (!bySymbol[signal.symbol]) {
        bySymbol[signal.symbol] = { buy: 0, sell: 0, watch: 0, close: 0 }
      }
      bySymbol[signal.symbol][signal.action]++
    }

    // 生成摘要消息
    const summary = this.formatSummary(periodSignals, bySymbol, highStrengthCount)

    // 发出摘要事件
    this.emit('notify:agent', {
      type: 'market_summary',
      message: summary,
    })

    console.log(`[SignalNotifier] Generated market summary (${periodSignals.length} signals)`)
  }

  /**
   * 格式化摘要消息
   */
  private formatSummary(
    signals: MarketSignal[],
    bySymbol: Record<string, { buy: number; sell: number; watch: number; close: number }>,
    highStrengthCount: number
  ): string {
    const hours = this.config.summaryInterval / 60

    let message = `
📊 过去${hours}小时市场摘要

总计：检测到 ${signals.length} 个信号${highStrengthCount > 0 ? `，其中 ${highStrengthCount} 个高强度信号` : ''}

各币种信号统计：
    `.trim()

    for (const [symbol, counts] of Object.entries(bySymbol)) {
      const total = counts.buy + counts.sell + counts.watch
      message += `\n- ${symbol}: ${total}个信号 (🟢${counts.buy} 🔴${counts.sell} ⚪️${counts.watch})`
    }

    // 添加建议
    if (highStrengthCount > 0) {
      message += `\n\n💡 提示：有 ${highStrengthCount} 个高强度信号值得关注，建议使用 get_market_signals 工具查看详情。`
    } else {
      message += '\n\n💡 当前市场较为平稳，没有特别突出的信号。'
    }

    return message
  }

  /**
   * 停止通知服务
   */
  stop() {
    if (this.summaryTimer) {
      clearInterval(this.summaryTimer)
      this.summaryTimer = undefined
    }
    this.removeAllListeners()
    console.log('[SignalNotifier] Stopped')
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<NotificationConfig>) {
    this.config = { ...this.config, ...config }

    // 如果摘要间隔改变，重启定时器
    if (config.summaryInterval !== undefined && this.config.enableSummary) {
      if (this.summaryTimer) {
        clearInterval(this.summaryTimer)
      }
      this.startSummaryTimer()
    }

    console.log('[SignalNotifier] Config updated:', this.config)
  }

  /**
   * 获取当前配置
   */
  getConfig(): NotificationConfig {
    return { ...this.config }
  }

  /**
   * 手动触发摘要
   */
  triggerSummary() {
    this.generateSummary()
  }
}

// 单例实例
let notifierInstance: SignalNotifier | null = null

/**
 * 获取通知器单例
 */
export function getNotifier(config?: Partial<NotificationConfig>): SignalNotifier {
  if (!notifierInstance) {
    notifierInstance = new SignalNotifier(config)
  }
  return notifierInstance
}
