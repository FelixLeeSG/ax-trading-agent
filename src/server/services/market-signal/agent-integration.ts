/**
 * 市场信号与 Agent 集成服务
 * 负责将信号推送和摘要发送给 Persistent Agent
 */
import { getScheduler } from './scheduler.service'
import { getNotifier } from './signal-notifier.service'
import { persistentAgent } from '../persistent-agent-service'

export interface AgentIntegrationConfig {
  // 推送配置
  enableSignalPush: boolean // 是否启用信号推送
  minStrength: 'high' | 'medium' | 'low' // 推送最低强度
  minScore: number // 推送最低评分
  pushCooldown: number // 推送冷却时间（分钟）

  // 摘要配置
  enableSummary: boolean // 是否启用定期摘要
  summaryInterval: number // 摘要间隔（分钟）
}

/**
 * 市场信号与 Agent 集成类
 */
export class MarketSignalAgentIntegration {
  private static instance: MarketSignalAgentIntegration
  private scheduler: ReturnType<typeof getScheduler>
  private notifier: ReturnType<typeof getNotifier>
  private config: AgentIntegrationConfig
  private isInitialized = false

  private constructor(config?: Partial<AgentIntegrationConfig>) {
    this.config = {
      enableSignalPush: true,
      minStrength: 'high', // 默认只推送高强度信号
      minScore: 60,
      pushCooldown: 60,
      enableSummary: true,
      summaryInterval: 120, // 默认2小时
      ...config,
    }

    // 获取调度器和通知器
    this.scheduler = getScheduler()
    this.notifier = getNotifier({
      enablePush: this.config.enableSignalPush,
      minStrength: this.config.minStrength,
      minScore: this.config.minScore,
      cooldownMinutes: this.config.pushCooldown,
      enableSummary: this.config.enableSummary,
      summaryInterval: this.config.summaryInterval,
    })
  }

  public static getInstance(
    config?: Partial<AgentIntegrationConfig>
  ): MarketSignalAgentIntegration {
    if (!MarketSignalAgentIntegration.instance) {
      MarketSignalAgentIntegration.instance = new MarketSignalAgentIntegration(config)
    }
    return MarketSignalAgentIntegration.instance
  }

  /**
   * 初始化集成
   */
  public initialize() {
    if (this.isInitialized) {
      console.log('⚠️  Market signal agent integration already initialized')
      return
    }

    // 连接通知器到调度器
    this.notifier.connectToScheduler(this.scheduler)

    // 监听通知事件
    this.notifier.on('notify:agent', async (notification: { type: string; message: string }) => {
      await this.sendToAgent(notification.message, notification.type)
    })

    this.isInitialized = true
    console.log('✅ Market signal agent integration initialized with config:', this.config)
  }

  /**
   * 发送消息到 Agent
   */
  private async sendToAgent(message: string, type: string) {
    try {
      // 使用 persistent agent 的消息队列
      await persistentAgent.enqueueMessage(message, 'system', {
        type,
        timestamp: new Date().toISOString(),
      })

      console.log(`📊 [AgentIntegration] Sent ${type} to agent`)
    } catch (error) {
      console.error('❌ [AgentIntegration] Failed to send message to agent:', error)
    }
  }

  /**
   * 更新配置
   */
  updateConfig(config: Partial<AgentIntegrationConfig>) {
    this.config = { ...this.config, ...config }

    // 更新通知器配置
    this.notifier.updateConfig({
      enablePush: this.config.enableSignalPush,
      minStrength: this.config.minStrength,
      minScore: this.config.minScore,
      cooldownMinutes: this.config.pushCooldown,
      enableSummary: this.config.enableSummary,
      summaryInterval: this.config.summaryInterval,
    })

    console.log('[AgentIntegration] Config updated:', this.config)
  }

  /**
   * 获取当前配置
   */
  getConfig(): AgentIntegrationConfig {
    return { ...this.config }
  }

  /**
   * 手动触发摘要
   */
  triggerSummary() {
    this.notifier.triggerSummary()
  }

  /**
   * 停止集成
   */
  public shutdown() {
    if (!this.isInitialized) return

    this.notifier.stop()
    this.isInitialized = false
    console.log('🔌 Market signal agent integration stopped')
  }
}

// 从环境变量读取配置
const getConfigFromEnv = (): Partial<AgentIntegrationConfig> => {
  return {
    enableSignalPush: process.env.SIGNAL_PUSH_ENABLED !== 'false',
    minStrength: (process.env.SIGNAL_MIN_STRENGTH as 'high' | 'medium' | 'low') || 'high',
    minScore: process.env.SIGNAL_MIN_SCORE ? parseInt(process.env.SIGNAL_MIN_SCORE) : 60,
    pushCooldown: process.env.SIGNAL_PUSH_COOLDOWN
      ? parseInt(process.env.SIGNAL_PUSH_COOLDOWN)
      : 60,
    enableSummary: process.env.SIGNAL_SUMMARY_ENABLED !== 'false',
    summaryInterval: process.env.SIGNAL_SUMMARY_INTERVAL
      ? parseInt(process.env.SIGNAL_SUMMARY_INTERVAL)
      : 120,
  }
}

// 导出单例实例
export const marketSignalAgentIntegration =
  MarketSignalAgentIntegration.getInstance(getConfigFromEnv())

// 自动初始化
marketSignalAgentIntegration.initialize()
