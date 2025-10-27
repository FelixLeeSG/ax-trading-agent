/**
 * Hyperliquid 实时市场数据信号提供器
 * 基于 Hyperliquid 的实时价格和市场数据生成交易信号
 */
import { v4 as uuidv4 } from 'uuid'
import { InfoClient } from '@nktkas/hyperliquid'
import type { MarketSignal } from './types'

export interface HyperliquidSignalConfig {
  // 价格突变检测
  priceSpikethreshold: number // 短时间价格突变阈值（%）
  volumeSpikeThreshold: number // 成交量突增阈值（倍数）

  // OI（持仓量）变化
  oiChangeThreshold: number // 持仓量变化阈值（%）

  // 资金费率
  fundingRateHighThreshold: number // 高资金费率阈值
  fundingRateLowThreshold: number // 低资金费率阈值
}

/**
 * Hyperliquid 信号提供器
 */
export class HyperliquidSignalProvider {
  private info: InfoClient
  private config: HyperliquidSignalConfig

  // 缓存历史数据用于比较
  private priceHistory: Map<string, { price: number; timestamp: Date }[]> = new Map()
  private volumeHistory: Map<string, { volume: number; timestamp: Date }[]> = new Map()
  private oiHistory: Map<string, { oi: number; timestamp: Date }[]> = new Map()

  private readonly HISTORY_SIZE = 10 // 保留最近10条记录

  constructor(info: InfoClient, config?: Partial<HyperliquidSignalConfig>) {
    this.info = info
    this.config = {
      priceSpikethreshold: 3, // 3% 快速变化
      volumeSpikeThreshold: 2, // 成交量翻倍
      oiChangeThreshold: 10, // 持仓量变化 10%
      fundingRateHighThreshold: 0.01, // 1% 资金费率
      fundingRateLowThreshold: -0.01,
      ...config,
    }
  }

  /**
   * 扫描 Hyperliquid 市场数据并生成信号
   */
  async scanMarket(symbols: string[] = ['BTC', 'ETH', 'SOL']): Promise<MarketSignal[]> {
    const signals: MarketSignal[] = []

    try {
      // 获取所有市场数据
      const allMids = await this.info.allMids()

      for (const symbol of symbols) {
        // 价格突变信号
        const priceSignal = await this.detectPriceSpike(symbol, allMids)
        if (priceSignal) signals.push(priceSignal)

        // 资金费率信号（暂时跳过，需要更多 API 支持）
        // const fundingSignal = await this.detectFundingRateExtreme(symbol)
        // if (fundingSignal) signals.push(fundingSignal)

        // 持仓量变化信号（暂时跳过，需要更多 API 支持）
        // const oiSignal = await this.detectOIChange(symbol)
        // if (oiSignal) signals.push(oiSignal)
      }

      return signals
    } catch (error) {
      console.error('[HyperliquidSignal] Scan failed:', error)
      return []
    }
  }

  /**
   * 检测价格突变
   */
  private async detectPriceSpike(symbol: string, allMids: Record<string, string>): Promise<MarketSignal | null> {
    try {
      const priceStr = allMids[symbol]
      if (!priceStr) return null

      const currentPrice = parseFloat(priceStr)
      if (!currentPrice || isNaN(currentPrice)) return null

      // 记录价格历史
      this.addToHistory(this.priceHistory, symbol, { price: currentPrice, timestamp: new Date() })

      // 获取历史价格
      const history = this.priceHistory.get(symbol) || []
      if (history.length < 3) return null // 需要至少3条记录

      // 计算最近的价格变化
      const recentPrices = history.slice(-3)
      const oldestPrice = recentPrices[0].price
      const priceChange = ((currentPrice - oldestPrice) / oldestPrice) * 100

      // 检测突变
      if (Math.abs(priceChange) > this.config.priceSpikethreshold) {
        const action = priceChange > 0 ? 'buy' : 'sell'
        const strength = Math.abs(priceChange) > 5 ? 'high' : 'medium'

        return {
          id: uuidv4(),
          type: 'price_breakout',
          symbol,
          action,
          strength,
          score: priceChange * 10,
          reason: `Hyperliquid 检测到价格${priceChange > 0 ? '快速上涨' : '快速下跌'} ${Math.abs(priceChange).toFixed(2)}%，当前价格 $${currentPrice.toFixed(2)}`,
          metadata: {
            source: 'hyperliquid',
            current_price: currentPrice,
            price_change: priceChange,
            time_window: '短期（约3分钟）',
          },
          created_at: new Date(),
          expires_at: new Date(Date.now() + 30 * 60 * 1000), // 30分钟
        }
      }

      return null
    } catch (error) {
      console.error(`[HyperliquidSignal] Price spike detection failed for ${symbol}:`, error)
      return null
    }
  }

  /**
   * 检测资金费率极端值
   */
  private async detectFundingRateExtreme(symbol: string): Promise<MarketSignal | null> {
    try {
      // 获取资金费率数据
      const meta = await this.info.meta()
      const assetInfo = meta.universe.find(asset => asset.name === symbol)
      if (!assetInfo) return null

      // 注意：Hyperliquid SDK 可能没有直接提供资金费率
      // 这里需要根据实际 API 结构调整
      // 暂时返回 null，后续可以添加

      return null
    } catch (error) {
      console.error(`[HyperliquidSignal] Funding rate detection failed for ${symbol}:`, error)
      return null
    }
  }

  /**
   * 检测持仓量（OI）变化
   */
  private async detectOIChange(symbol: string): Promise<MarketSignal | null> {
    try {
      // 获取市场数据
      const meta = await this.info.meta()
      const assetInfo = meta.universe.find(asset => asset.name === symbol)
      if (!assetInfo) return null

      // 注意：需要根据实际 API 获取 OI 数据
      // 这里是示例框架，实际实现需要调整

      return null
    } catch (error) {
      console.error(`[HyperliquidSignal] OI change detection failed for ${symbol}:`, error)
      return null
    }
  }

  /**
   * 添加到历史记录
   */
  private addToHistory<T>(
    historyMap: Map<string, T[]>,
    symbol: string,
    data: T
  ) {
    if (!historyMap.has(symbol)) {
      historyMap.set(symbol, [])
    }

    const history = historyMap.get(symbol)!
    history.push(data)

    // 保持历史记录大小
    if (history.length > this.HISTORY_SIZE) {
      history.shift()
    }
  }

  /**
   * 清理历史数据
   */
  clearHistory() {
    this.priceHistory.clear()
    this.volumeHistory.clear()
    this.oiHistory.clear()
  }
}
