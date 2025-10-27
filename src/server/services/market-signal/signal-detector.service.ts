import { v4 as uuidv4 } from 'uuid'
import { CoinGeckoProvider, type CoinMarketData, type GlobalMarketData } from './coingecko.provider'
import { FearGreedProvider, type FearGreedData } from './fear-greed.provider'
import { HyperliquidSignalProvider } from './hyperliquid-signal.provider'
import { InfoClient, HttpTransport } from '@nktkas/hyperliquid'
import type { MarketSignal, SignalDetectionConfig, MarketSnapshot } from './types'

/**
 * 市场信号检测服务
 * 负责从 API 数据中检测交易信号
 */
export class SignalDetectorService {
  private coinGecko: CoinGeckoProvider
  private fearGreed: FearGreedProvider
  private hyperliquid: HyperliquidSignalProvider | null = null
  private config: SignalDetectionConfig
  private recentSignals: Map<string, Date> = new Map() // 信号去重

  constructor(config?: Partial<SignalDetectionConfig>, coinGeckoApiKey?: string) {
    this.coinGecko = new CoinGeckoProvider(coinGeckoApiKey)
    this.fearGreed = new FearGreedProvider()
    this.config = {
      priceBreakoutThreshold: 5,
      priceBreakout1hThreshold: 2,
      fearThreshold: 25,
      greedThreshold: 75,
      btcDominanceHigh: 60,
      btcDominanceLow: 50,
      signalCooldown: 60,
      ...config,
    }

    // 初始化 Hyperliquid 信号提供器
    try {
      const transport = new HttpTransport({
        isTestnet: process.env.HYPERLIQUID_TESTNET === 'true',
      })
      const info = new InfoClient({ transport })
      this.hyperliquid = new HyperliquidSignalProvider(info)
      console.log('[SignalDetector] Hyperliquid signal provider initialized')
    } catch (error) {
      console.error('[SignalDetector] Failed to initialize Hyperliquid provider:', error)
    }
  }

  /**
   * 扫描市场并检测信号
   */
  async scanMarket(symbols: string[] = ['bitcoin', 'ethereum', 'solana']): Promise<{
    signals: MarketSignal[]
    snapshots: MarketSnapshot[]
  }> {
    console.log(`[SignalDetector] Scanning market for ${symbols.join(', ')}...`)

    try {
      // 1. 获取市场数据
      const [marketsData, globalData, fearGreedData] = await Promise.all([
        this.coinGecko.getMarketsData(symbols),
        this.coinGecko.getGlobalData(),
        this.fearGreed.getCurrentIndex(),
      ])

      // 2. 创建市场快照
      const snapshots = this.createSnapshots(marketsData, globalData, fearGreedData)

      // 3. 检测信号
      const signals: MarketSignal[] = []

      for (const data of marketsData) {
        // 价格突破信号
        const breakoutSignal = this.detectPriceBreakout(data)
        if (breakoutSignal && this.shouldEmitSignal(breakoutSignal)) {
          signals.push(breakoutSignal)
        }
      }

      // 极端情绪信号（仅 BTC）
      const btcData = marketsData.find(d => d.id === 'bitcoin')
      if (btcData) {
        const sentimentSignal = this.detectSentimentExtreme(
          btcData,
          fearGreedData,
          globalData.market_cap_percentage.btc
        )
        if (sentimentSignal && this.shouldEmitSignal(sentimentSignal)) {
          signals.push(sentimentSignal)
        }
      }

      // 市场结构信号
      const structureSignal = this.detectMarketStructure(globalData)
      if (structureSignal && this.shouldEmitSignal(structureSignal)) {
        signals.push(structureSignal)
      }

      // 从 Hyperliquid 获取实时信号（如果可用）
      if (this.hyperliquid) {
        try {
          const hlSymbols = symbols.map(s => this.mapCoinGeckoToHL(s))
          const hlSignals = await this.hyperliquid.scanMarket(hlSymbols)

          for (const signal of hlSignals) {
            if (this.shouldEmitSignal(signal)) {
              signals.push(signal)
            }
          }

          console.log(`[SignalDetector] Added ${hlSignals.length} Hyperliquid signals`)
        } catch (error) {
          console.error('[SignalDetector] Hyperliquid scan failed:', error)
        }
      }

      console.log(`[SignalDetector] Detected ${signals.length} total signals`)
      return { signals, snapshots }
    } catch (error) {
      console.error('[SignalDetector] Market scan failed:', error)
      throw error
    }
  }

  /**
   * 检测价格突破信号
   */
  private detectPriceBreakout(data: CoinMarketData): MarketSignal | null {
    const change24h = data.price_change_percentage_24h
    const change1h = data.price_change_percentage_1h_in_currency || 0

    // 24h 涨幅突破
    if (Math.abs(change24h) > this.config.priceBreakoutThreshold) {
      const action = change24h > 0 ? 'buy' : 'sell'
      const strength = Math.abs(change24h) > 10 ? 'high' : 'medium'
      const score = Math.min(Math.abs(change24h) * 10, 100) * (change24h > 0 ? 1 : -1)

      return {
        id: uuidv4(),
        type: 'price_breakout',
        symbol: data.symbol.toUpperCase(),
        action,
        strength,
        score,
        reason: `24h${change24h > 0 ? '涨幅' : '跌幅'} ${Math.abs(change24h).toFixed(2)}%，当前价格 $${data.current_price.toFixed(2)}`,
        metadata: {
          current_price: data.current_price,
          price_change_24h: change24h,
          price_change_1h: change1h,
          volume_24h: data.total_volume,
          high_24h: data.high_24h,
          low_24h: data.low_24h,
        },
        created_at: new Date(),
        expires_at: new Date(Date.now() + this.config.signalCooldown * 60 * 1000),
      }
    }

    // 1h 快速波动
    if (Math.abs(change1h) > this.config.priceBreakout1hThreshold) {
      return {
        id: uuidv4(),
        type: 'price_breakout',
        symbol: data.symbol.toUpperCase(),
        action: change1h > 0 ? 'buy' : 'sell',
        strength: 'low',
        score: change1h * 20,
        reason: `1h快速${change1h > 0 ? '上涨' : '下跌'} ${Math.abs(change1h).toFixed(2)}%`,
        metadata: {
          current_price: data.current_price,
          price_change_1h: change1h,
          price_change_24h: change24h,
        },
        created_at: new Date(),
        expires_at: new Date(Date.now() + 30 * 60 * 1000), // 30分钟过期
      }
    }

    return null
  }

  /**
   * 检测极端情绪信号
   */
  private detectSentimentExtreme(
    btcData: CoinMarketData,
    fearGreed: FearGreedData,
    btcDominance: number
  ): MarketSignal | null {
    const index = parseInt(fearGreed.value)

    // 极度恐慌 + BTC 占比高 → 抄底机会
    if (index < this.config.fearThreshold && btcDominance > this.config.btcDominanceHigh) {
      return {
        id: uuidv4(),
        type: 'sentiment_extreme',
        symbol: 'BTC',
        action: 'buy',
        strength: 'high',
        score: (this.config.fearThreshold - index) * 3,
        reason: `极度恐慌指数 ${index}（${fearGreed.value_classification}），BTC 占比 ${btcDominance.toFixed(2)}%，市场避险情绪浓厚，可能是抄底机会`,
        metadata: {
          fear_greed_index: index,
          fear_greed_classification: fearGreed.value_classification,
          btc_dominance: btcDominance,
          btc_price: btcData.current_price,
          ath_distance: btcData.ath_change_percentage,
        },
        created_at: new Date(),
        expires_at: new Date(Date.now() + 4 * 60 * 60 * 1000), // 4小时过期
      }
    }

    // 极度贪婪 → 警惕回调
    if (index > this.config.greedThreshold) {
      return {
        id: uuidv4(),
        type: 'sentiment_extreme',
        symbol: 'BTC',
        action: 'sell',
        strength: index > 85 ? 'high' : 'medium',
        score: -(index - this.config.greedThreshold) * 2,
        reason: `贪婪指数 ${index}（${fearGreed.value_classification}），市场过热，警惕回调风险`,
        metadata: {
          fear_greed_index: index,
          fear_greed_classification: fearGreed.value_classification,
          btc_dominance: btcDominance,
          btc_price: btcData.current_price,
        },
        created_at: new Date(),
        expires_at: new Date(Date.now() + 4 * 60 * 60 * 1000),
      }
    }

    return null
  }

  /**
   * 检测市场结构变化
   */
  private detectMarketStructure(globalData: GlobalMarketData): MarketSignal | null {
    const btcDominance = globalData.market_cap_percentage.btc
    const marketCapChange = globalData.market_cap_change_percentage_24h_usd

    // BTC 占比持续下降 → 山寨币季节
    if (btcDominance < this.config.btcDominanceLow && marketCapChange > 2) {
      return {
        id: uuidv4(),
        type: 'market_structure',
        symbol: 'MARKET',
        action: 'watch',
        strength: 'medium',
        score: 0,
        reason: `BTC 占比 ${btcDominance.toFixed(2)}%，总市值24h增长 ${marketCapChange.toFixed(2)}%，资金流向山寨币`,
        metadata: {
          btc_dominance: btcDominance,
          market_cap_change_24h: marketCapChange,
          eth_dominance: globalData.market_cap_percentage.eth,
        },
        created_at: new Date(),
        expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
      }
    }

    return null
  }

  /**
   * 创建市场快照
   */
  private createSnapshots(
    marketsData: CoinMarketData[],
    globalData: GlobalMarketData,
    fearGreed: FearGreedData
  ): MarketSnapshot[] {
    return marketsData.map(data => ({
      id: uuidv4(),
      symbol: data.symbol.toUpperCase(),
      price: data.current_price,
      price_change_24h: data.price_change_24h,
      price_change_percentage_24h: data.price_change_percentage_24h,
      price_change_percentage_1h: data.price_change_percentage_1h_in_currency,
      price_change_percentage_7d: data.price_change_percentage_7d_in_currency,
      volume_24h: data.total_volume,
      market_cap: data.market_cap,
      market_cap_rank: data.market_cap_rank,
      ath: data.ath,
      ath_change_percentage: data.ath_change_percentage,
      fear_greed_index: data.id === 'bitcoin' ? parseInt(fearGreed.value) : undefined,
      btc_dominance: data.id === 'bitcoin' ? globalData.market_cap_percentage.btc : undefined,
      created_at: new Date(),
    }))
  }

  /**
   * 判断是否应该发出信号（去重）
   */
  private shouldEmitSignal(signal: MarketSignal): boolean {
    const key = `${signal.type}_${signal.symbol}_${signal.action}`
    const lastSignalTime = this.recentSignals.get(key)

    if (lastSignalTime) {
      const minutesAgo = (Date.now() - lastSignalTime.getTime()) / 1000 / 60
      if (minutesAgo < this.config.signalCooldown) {
        console.log(
          `[SignalDetector] Signal ${key} still in cooldown (${minutesAgo.toFixed(1)}min ago)`
        )
        return false
      }
    }

    this.recentSignals.set(key, new Date())
    return true
  }

  /**
   * 清理过期的信号记录
   */
  cleanupOldSignals() {
    const now = Date.now()
    for (const [key, time] of this.recentSignals.entries()) {
      if (now - time.getTime() > this.config.signalCooldown * 60 * 1000) {
        this.recentSignals.delete(key)
      }
    }

    // 清理 Hyperliquid 历史数据
    if (this.hyperliquid) {
      this.hyperliquid.clearHistory()
    }
  }

  /**
   * 映射 CoinGecko ID 到 Hyperliquid 符号
   */
  private mapCoinGeckoToHL(coinGeckoId: string): string {
    const mapping: Record<string, string> = {
      bitcoin: 'BTC',
      ethereum: 'ETH',
      solana: 'SOL',
    }
    return mapping[coinGeckoId] || coinGeckoId.toUpperCase()
  }
}
