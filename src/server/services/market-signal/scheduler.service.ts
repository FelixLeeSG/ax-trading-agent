import cron, { type ScheduledTask } from 'node-cron'
import { EventEmitter } from 'events'
import { SignalDetectorService } from './signal-detector.service'
import { SignalRepository, SnapshotRepository } from '../../db/signal-repository'

/**
 * 市场信号定时任务调度器
 */
export class MarketSignalScheduler extends EventEmitter {
  private detector: SignalDetectorService
  private scanTask?: ScheduledTask
  private cleanupTask?: ScheduledTask
  private isRunning = false
  private scanInterval: string // cron expression
  private monitoredSymbols: string[]

  constructor(config?: {
    coinGeckoApiKey?: string
    scanInterval?: string
    monitoredSymbols?: string[]
  }) {
    super()
    this.detector = new SignalDetectorService(undefined, config?.coinGeckoApiKey)
    this.scanInterval = config?.scanInterval || '* * * * *' // 默认每分钟
    this.monitoredSymbols = config?.monitoredSymbols || ['bitcoin', 'ethereum', 'solana']

    console.log('[Scheduler] Initialized with symbols:', this.monitoredSymbols)
    console.log('[Scheduler] Scan interval:', this.scanInterval)
  }

  /**
   * 启动定时任务
   */
  start(): void {
    if (this.isRunning) {
      console.log('[Scheduler] Already running')
      return
    }

    // 市场扫描任务
    this.scanTask = cron.schedule(this.scanInterval, async () => {
      await this.runMarketScan()
    })

    // 清理任务（每小时）
    this.cleanupTask = cron.schedule('0 * * * *', async () => {
      await this.runCleanup()
    })

    this.isRunning = true
    console.log('[Scheduler] Started')

    // 立即执行一次扫描
    this.runMarketScan().catch(error => {
      console.error('[Scheduler] Initial scan failed:', error)
    })
  }

  /**
   * 停止定时任务
   */
  stop(): void {
    if (!this.isRunning) {
      return
    }

    this.scanTask?.stop()
    this.cleanupTask?.stop()
    this.isRunning = false
    console.log('[Scheduler] Stopped')
  }

  /**
   * 获取运行状态
   */
  getStatus(): {
    isRunning: boolean
    scanInterval: string
    monitoredSymbols: string[]
  } {
    return {
      isRunning: this.isRunning,
      scanInterval: this.scanInterval,
      monitoredSymbols: this.monitoredSymbols,
    }
  }

  /**
   * 执行市场扫描
   */
  private async runMarketScan(): Promise<void> {
    try {
      console.log('[Scheduler] Running market scan...')
      const startTime = Date.now()

      // 1. 扫描市场
      const { signals, snapshots } = await this.detector.scanMarket(this.monitoredSymbols)

      // 2. 保存到数据库
      if (signals.length > 0) {
        await SignalRepository.createSignals(signals)
        console.log(`[Scheduler] Saved ${signals.length} signals to database`)

        // 3. 发出信号事件
        for (const signal of signals) {
          this.emit('signal:detected', signal)
        }
      }

      // 4. 保存市场快照
      await SnapshotRepository.createSnapshots(snapshots)
      console.log(`[Scheduler] Saved ${snapshots.length} snapshots to database`)

      const duration = Date.now() - startTime
      console.log(`[Scheduler] Scan completed in ${duration}ms`)

      // 5. 发出扫描完成事件
      this.emit('scan:completed', {
        signalCount: signals.length,
        snapshotCount: snapshots.length,
        duration,
      })
    } catch (error) {
      console.error('[Scheduler] Market scan failed:', error)
      this.emit('scan:failed', error)
    }
  }

  /**
   * 清理任务
   */
  private async runCleanup(): Promise<void> {
    try {
      console.log('[Scheduler] Running cleanup...')

      // 清理过期信号
      const deletedSignals = await SignalRepository.deleteExpiredSignals()
      console.log(`[Scheduler] Deleted ${deletedSignals} expired signals`)

      // 清理旧快照（保留7天）
      const deletedSnapshots = await SnapshotRepository.deleteOldSnapshots()
      console.log(`[Scheduler] Deleted ${deletedSnapshots} old snapshots`)

      // 清理内存中的信号记录
      this.detector.cleanupOldSignals()
    } catch (error) {
      console.error('[Scheduler] Cleanup failed:', error)
    }
  }

  /**
   * 手动触发扫描
   */
  async triggerScan(): Promise<{
    signals: number
    snapshots: number
  }> {
    console.log('[Scheduler] Manual scan triggered')
    const { signals, snapshots } = await this.detector.scanMarket(this.monitoredSymbols)

    if (signals.length > 0) {
      await SignalRepository.createSignals(signals)
    }
    await SnapshotRepository.createSnapshots(snapshots)

    return {
      signals: signals.length,
      snapshots: snapshots.length,
    }
  }
}

// 单例实例
let schedulerInstance: MarketSignalScheduler | null = null

/**
 * 获取调度器单例
 */
export function getScheduler(config?: {
  coinGeckoApiKey?: string
  scanInterval?: string
  monitoredSymbols?: string[]
}): MarketSignalScheduler {
  if (!schedulerInstance) {
    schedulerInstance = new MarketSignalScheduler(config)
  }
  return schedulerInstance
}
