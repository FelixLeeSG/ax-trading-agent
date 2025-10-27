/**
 * Hyperliquid 实时监控服务
 * 定期轮询监控仓位变化、价格变动等
 */
import { EventEmitter } from 'events'
import { InfoClient } from '@nktkas/hyperliquid'

export interface PositionUpdate {
  symbol: string
  size: number
  entryPrice: number
  unrealizedPnl: number
  leverage: number
  marginUsed: number
  liquidationPrice: number | null
  timestamp: Date
}

export interface PriceUpdate {
  symbol: string
  price: number
  timestamp: Date
}

export interface RealtimeMonitorConfig {
  walletAddress: string
  isTestnet?: boolean
  pollInterval?: number // 轮询间隔（毫秒）
}

/**
 * 实时监控服务
 * 定期轮询监控仓位和价格更新
 */
export class RealtimeMonitorService extends EventEmitter {
  private info: InfoClient
  private walletAddress: string
  private isRunning = false
  private pollTimer?: NodeJS.Timeout
  private config: Required<RealtimeMonitorConfig>

  // 缓存最新数据
  private latestPositions: Map<string, PositionUpdate> = new Map()
  private latestPrices: Map<string, PriceUpdate> = new Map()

  constructor(config: RealtimeMonitorConfig, info: InfoClient) {
    super()
    this.walletAddress = config.walletAddress
    this.info = info
    this.config = {
      walletAddress: config.walletAddress,
      isTestnet: config.isTestnet || false,
      pollInterval: config.pollInterval || 5000, // 默认 5 秒轮询一次
    }
  }

  /**
   * 启动实时监控
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('[RealtimeMonitor] Already running')
      return
    }

    try {
      console.log('[RealtimeMonitor] Starting polling-based monitoring...')
      this.isRunning = true

      // 立即执行一次
      await this.poll()

      // 设置定时轮询
      this.pollTimer = setInterval(() => {
        this.poll().catch(error => {
          console.error('[RealtimeMonitor] Poll error:', error)
        })
      }, this.config.pollInterval)

      console.log(`✅ [RealtimeMonitor] Monitoring started (polling every ${this.config.pollInterval}ms)`)
      this.emit('started')
    } catch (error) {
      this.isRunning = false
      console.error('❌ [RealtimeMonitor] Failed to start:', error)
      throw error
    }
  }

  /**
   * 执行一次轮询
   */
  private async poll(): Promise<void> {
    try {
      // 并行获取仓位和价格数据
      await Promise.all([
        this.pollPositions(),
        this.pollPrices(['BTC', 'ETH', 'SOL'])
      ])
    } catch (error) {
      console.error('[RealtimeMonitor] Poll failed:', error)
    }
  }

  /**
   * 轮询仓位更新
   */
  private async pollPositions(): Promise<void> {
    try {
      const state = await this.info.clearinghouseState({ user: this.walletAddress })
      this.handleClearinghouseUpdate(state)
    } catch (error) {
      console.error('[RealtimeMonitor] Position poll error:', error)
    }
  }

  /**
   * 轮询价格更新
   */
  private async pollPrices(symbols: string[]): Promise<void> {
    try {
      const mids = await this.info.allMids()
      this.handlePriceUpdate(mids, symbols)
    } catch (error) {
      console.error('[RealtimeMonitor] Price poll error:', error)
    }
  }

  /**
   * 处理清算所状态更新（仓位）
   */
  private handleClearinghouseUpdate(update: any) {
    try {
      if (!update.assetPositions) return

      const positions: PositionUpdate[] = []

      for (const assetPos of update.assetPositions) {
        const pos = assetPos.position
        const symbol = pos.coin

        const positionUpdate: PositionUpdate = {
          symbol,
          size: parseFloat(pos.szi),
          entryPrice: parseFloat(pos.entryPx),
          unrealizedPnl: parseFloat(pos.unrealizedPnl),
          leverage: typeof pos.leverage.value === 'number'
            ? pos.leverage.value
            : parseFloat(String(pos.leverage.value)),
          marginUsed: parseFloat(pos.marginUsed),
          liquidationPrice: pos.liquidationPx ? parseFloat(pos.liquidationPx) : null,
          timestamp: new Date(),
        }

        // 检查是否有变化
        const lastPosition = this.latestPositions.get(symbol)
        if (this.hasPositionChanged(lastPosition, positionUpdate)) {
          this.latestPositions.set(symbol, positionUpdate)
          positions.push(positionUpdate)

          // 发出单个仓位更新事件
          this.emit('position:update', positionUpdate)

          // 检查是否触发止盈止损警告
          this.checkPositionAlerts(positionUpdate)
        }
      }

      // 发出批量更新事件
      if (positions.length > 0) {
        this.emit('positions:update', positions)
      }
    } catch (error) {
      console.error('[RealtimeMonitor] Error handling clearinghouse update:', error)
    }
  }

  /**
   * 处理价格更新
   */
  private handlePriceUpdate(mids: Record<string, string>, watchSymbols: string[]) {
    try {
      for (const [symbol, price] of Object.entries(mids)) {
        if (!watchSymbols.includes(symbol)) continue

        const priceUpdate: PriceUpdate = {
          symbol,
          price: parseFloat(price),
          timestamp: new Date(),
        }

        const lastPrice = this.latestPrices.get(symbol)
        if (!lastPrice || Math.abs(lastPrice.price - priceUpdate.price) > 0.01) {
          this.latestPrices.set(symbol, priceUpdate)
          this.emit('price:update', priceUpdate)
        }
      }
    } catch (error) {
      console.error('[RealtimeMonitor] Error handling price update:', error)
    }
  }

  /**
   * 检查仓位是否变化
   */
  private hasPositionChanged(
    last: PositionUpdate | undefined,
    current: PositionUpdate
  ): boolean {
    if (!last) return true

    return (
      Math.abs(last.size - current.size) > 0.0001 ||
      Math.abs(last.unrealizedPnl - current.unrealizedPnl) > 0.01 ||
      last.leverage !== current.leverage
    )
  }

  /**
   * 检查仓位警告（接近止损/止盈）
   */
  private checkPositionAlerts(position: PositionUpdate) {
    // 计算盈亏百分比
    const pnlPercent = (position.unrealizedPnl / position.marginUsed) * 100

    // 大幅盈利警告（>20%）
    if (pnlPercent > 20) {
      this.emit('position:alert', {
        type: 'high_profit',
        symbol: position.symbol,
        pnlPercent,
        unrealizedPnl: position.unrealizedPnl,
        message: `${position.symbol} 盈利 ${pnlPercent.toFixed(2)}%，建议考虑止盈`,
      })
    }

    // 大幅亏损警告（<-15%）
    if (pnlPercent < -15) {
      this.emit('position:alert', {
        type: 'high_loss',
        symbol: position.symbol,
        pnlPercent,
        unrealizedPnl: position.unrealizedPnl,
        message: `${position.symbol} 亏损 ${Math.abs(pnlPercent).toFixed(2)}%，建议检查止损`,
      })
    }

    // 接近爆仓警告（如果有清算价格）
    if (position.liquidationPrice) {
      const currentPrice = this.latestPrices.get(position.symbol)?.price
      if (currentPrice) {
        const distanceToLiquidation =
          Math.abs(currentPrice - position.liquidationPrice) / currentPrice * 100

        if (distanceToLiquidation < 10) {
          this.emit('position:alert', {
            type: 'near_liquidation',
            symbol: position.symbol,
            distance: distanceToLiquidation,
            liquidationPrice: position.liquidationPrice,
            currentPrice,
            message: `${position.symbol} 距离清算价格仅 ${distanceToLiquidation.toFixed(2)}%，高度危险！`,
          })
        }
      }
    }
  }

  /**
   * 停止监控
   */
  async stop(): Promise<void> {
    try {
      if (this.pollTimer) {
        clearInterval(this.pollTimer)
        this.pollTimer = undefined
      }

      this.isRunning = false
      this.emit('stopped')
      console.log('[RealtimeMonitor] Stopped')
    } catch (error) {
      console.error('[RealtimeMonitor] Error stopping:', error)
    }
  }

  /**
   * 获取最新仓位
   */
  getLatestPosition(symbol: string): PositionUpdate | undefined {
    return this.latestPositions.get(symbol)
  }

  /**
   * 获取所有最新仓位
   */
  getAllLatestPositions(): PositionUpdate[] {
    return Array.from(this.latestPositions.values())
  }

  /**
   * 获取最新价格
   */
  getLatestPrice(symbol: string): PriceUpdate | undefined {
    return this.latestPrices.get(symbol)
  }

  /**
   * 获取运行状态
   */
  isMonitoring(): boolean {
    return this.isRunning
  }

  /**
   * 获取监控统计
   */
  getStats() {
    return {
      isRunning: this.isRunning,
      pollInterval: this.config.pollInterval,
      positionsTracked: this.latestPositions.size,
      pricesTracked: this.latestPrices.size,
      positions: Array.from(this.latestPositions.values()),
      prices: Array.from(this.latestPrices.values()),
    }
  }
}
