/**
 * 信号类型定义
 */
export type SignalType =
  | 'price_breakout' // 价格突破
  | 'sentiment_extreme' // 极端情绪
  | 'market_structure' // 市场结构变化

export type SignalAction = 'buy' | 'sell' | 'close' | 'watch'

export type SignalStrength = 'high' | 'medium' | 'low'

/**
 * 市场信号
 */
export interface MarketSignal {
  id: string
  type: SignalType
  symbol: string // BTC, ETH, SOL
  action: SignalAction
  strength: SignalStrength
  score: number // -100 to 100
  reason: string
  metadata: Record<string, unknown>
  created_at: Date
  expires_at?: Date // 信号过期时间
}

/**
 * 市场快照（用于存储当前市场状态）
 */
export interface MarketSnapshot {
  id: string
  symbol: string
  price: number
  price_change_24h: number
  price_change_percentage_24h: number
  price_change_percentage_1h?: number
  price_change_percentage_7d?: number
  volume_24h: number
  market_cap: number
  market_cap_rank: number
  ath: number
  ath_change_percentage: number
  fear_greed_index?: number
  btc_dominance?: number
  created_at: Date
}

/**
 * 信号检测配置
 */
export interface SignalDetectionConfig {
  // 价格突破阈值
  priceBreakoutThreshold: number // 默认 5%
  priceBreakout1hThreshold: number // 默认 2%

  // 情绪极端阈值
  fearThreshold: number // 默认 25
  greedThreshold: number // 默认 75

  // BTC 占比阈值
  btcDominanceHigh: number // 默认 60%
  btcDominanceLow: number // 默认 50%

  // 信号去重时间（分钟）
  signalCooldown: number // 默认 60 分钟
}
