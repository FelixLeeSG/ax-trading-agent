/**
 * 技术分析服务
 * 提供 K线数据和技术指标计算
 */
import { SMA, EMA, RSI, MACD, BollingerBands } from 'technicalindicators'
import type { OHLCData } from './coingecko.provider'

export interface TechnicalIndicators {
  sma20?: number
  sma50?: number
  ema12?: number
  ema26?: number
  rsi14?: number
  macd?: {
    MACD: number
    signal: number
    histogram: number
  }
  bollingerBands?: {
    upper: number
    middle: number
    lower: number
  }
}

export interface PriceAction {
  trend: 'bullish' | 'bearish' | 'neutral'
  strength: 'strong' | 'moderate' | 'weak'
  support?: number
  resistance?: number
  recommendation: 'buy' | 'sell' | 'hold'
  confidence: number // 0-100
  reasons: string[]
}

/**
 * 技术分析服务
 */
export class TechnicalAnalysisService {
  /**
   * 计算技术指标
   */
  calculateIndicators(ohlcData: OHLCData[]): TechnicalIndicators {
    if (ohlcData.length < 50) {
      console.warn('[TechnicalAnalysis] Not enough data for full analysis')
    }

    const closes = ohlcData.map(d => d.close)
    const highs = ohlcData.map(d => d.high)
    const lows = ohlcData.map(d => d.low)

    const indicators: TechnicalIndicators = {}

    // SMA (Simple Moving Average)
    if (closes.length >= 20) {
      const sma20Values = SMA.calculate({ period: 20, values: closes })
      indicators.sma20 = sma20Values[sma20Values.length - 1]
    }

    if (closes.length >= 50) {
      const sma50Values = SMA.calculate({ period: 50, values: closes })
      indicators.sma50 = sma50Values[sma50Values.length - 1]
    }

    // EMA (Exponential Moving Average)
    if (closes.length >= 12) {
      const ema12Values = EMA.calculate({ period: 12, values: closes })
      indicators.ema12 = ema12Values[ema12Values.length - 1]
    }

    if (closes.length >= 26) {
      const ema26Values = EMA.calculate({ period: 26, values: closes })
      indicators.ema26 = ema26Values[ema26Values.length - 1]
    }

    // RSI (Relative Strength Index)
    if (closes.length >= 14) {
      const rsiValues = RSI.calculate({ period: 14, values: closes })
      indicators.rsi14 = rsiValues[rsiValues.length - 1]
    }

    // MACD
    if (closes.length >= 26) {
      const macdValues = MACD.calculate({
        values: closes,
        fastPeriod: 12,
        slowPeriod: 26,
        signalPeriod: 9,
        SimpleMAOscillator: false,
        SimpleMASignal: false,
      })
      const lastMacd = macdValues[macdValues.length - 1]
      if (lastMacd) {
        indicators.macd = {
          MACD: lastMacd.MACD || 0,
          signal: lastMacd.signal || 0,
          histogram: lastMacd.histogram || 0,
        }
      }
    }

    // Bollinger Bands
    if (closes.length >= 20) {
      const bbValues = BollingerBands.calculate({
        period: 20,
        values: closes,
        stdDev: 2,
      })
      const lastBB = bbValues[bbValues.length - 1]
      if (lastBB) {
        indicators.bollingerBands = {
          upper: lastBB.upper,
          middle: lastBB.middle,
          lower: lastBB.lower,
        }
      }
    }

    return indicators
  }

  /**
   * 价格行为分析
   */
  analyzePriceAction(ohlcData: OHLCData[], indicators: TechnicalIndicators): PriceAction {
    const currentPrice = ohlcData[ohlcData.length - 1].close
    const reasons: string[] = []
    let bullishSignals = 0
    let bearishSignals = 0

    // 1. 趋势分析 (SMA)
    if (indicators.sma20 && indicators.sma50) {
      if (currentPrice > indicators.sma20 && indicators.sma20 > indicators.sma50) {
        bullishSignals += 2
        reasons.push('价格位于 SMA20 和 SMA50 上方，上升趋势')
      } else if (currentPrice < indicators.sma20 && indicators.sma20 < indicators.sma50) {
        bearishSignals += 2
        reasons.push('价格位于 SMA20 和 SMA50 下方，下降趋势')
      }
    }

    // 2. RSI 分析
    if (indicators.rsi14) {
      if (indicators.rsi14 < 30) {
        bullishSignals += 2
        reasons.push(`RSI ${indicators.rsi14.toFixed(1)} 超卖区域，潜在买入机会`)
      } else if (indicators.rsi14 > 70) {
        bearishSignals += 2
        reasons.push(`RSI ${indicators.rsi14.toFixed(1)} 超买区域，潜在卖出信号`)
      } else if (indicators.rsi14 > 50) {
        bullishSignals += 1
        reasons.push(`RSI ${indicators.rsi14.toFixed(1)} 多头区域`)
      } else {
        bearishSignals += 1
        reasons.push(`RSI ${indicators.rsi14.toFixed(1)} 空头区域`)
      }
    }

    // 3. MACD 分析
    if (indicators.macd) {
      if (indicators.macd.histogram > 0 && indicators.macd.MACD > indicators.macd.signal) {
        bullishSignals += 1
        reasons.push('MACD 金叉，买入信号')
      } else if (
        indicators.macd.histogram < 0 &&
        indicators.macd.MACD < indicators.macd.signal
      ) {
        bearishSignals += 1
        reasons.push('MACD 死叉，卖出信号')
      }
    }

    // 4. 布林带分析
    if (indicators.bollingerBands) {
      const { upper, middle, lower } = indicators.bollingerBands
      if (currentPrice < lower) {
        bullishSignals += 1
        reasons.push('价格触及布林带下轨，超卖')
      } else if (currentPrice > upper) {
        bearishSignals += 1
        reasons.push('价格触及布林带上轨，超买')
      }
    }

    // 5. 支撑和阻力位
    const recentLows = ohlcData.slice(-20).map(d => d.low)
    const recentHighs = ohlcData.slice(-20).map(d => d.high)
    const support = Math.min(...recentLows)
    const resistance = Math.max(...recentHighs)

    // 判断趋势
    let trend: PriceAction['trend'] = 'neutral'
    if (bullishSignals > bearishSignals + 1) trend = 'bullish'
    else if (bearishSignals > bullishSignals + 1) trend = 'bearish'

    // 判断强度
    const totalSignals = bullishSignals + bearishSignals
    const signalDiff = Math.abs(bullishSignals - bearishSignals)
    let strength: PriceAction['strength'] = 'weak'
    if (totalSignals > 0) {
      const strengthRatio = signalDiff / totalSignals
      if (strengthRatio > 0.6) strength = 'strong'
      else if (strengthRatio > 0.3) strength = 'moderate'
    }

    // 生成建议
    let recommendation: PriceAction['recommendation'] = 'hold'
    let confidence = 50

    if (trend === 'bullish' && strength !== 'weak') {
      recommendation = 'buy'
      confidence = 60 + signalDiff * 5
    } else if (trend === 'bearish' && strength !== 'weak') {
      recommendation = 'sell'
      confidence = 60 + signalDiff * 5
    } else {
      confidence = 40 + totalSignals * 2
    }

    // 限制置信度范围
    confidence = Math.min(95, Math.max(30, confidence))

    return {
      trend,
      strength,
      support,
      resistance,
      recommendation,
      confidence,
      reasons,
    }
  }

  /**
   * 完整的技术分析（包含 K线数据、指标、价格行为）
   */
  fullAnalysis(ohlcData: OHLCData[]): {
    currentPrice: number
    priceChange24h: number
    priceChangePercent24h: number
    indicators: TechnicalIndicators
    priceAction: PriceAction
  } {
    const currentPrice = ohlcData[ohlcData.length - 1].close
    const price24hAgo = ohlcData.length >= 24 ? ohlcData[ohlcData.length - 24].close : currentPrice
    const priceChange24h = currentPrice - price24hAgo
    const priceChangePercent24h = ((priceChange24h / price24hAgo) * 100)

    const indicators = this.calculateIndicators(ohlcData)
    const priceAction = this.analyzePriceAction(ohlcData, indicators)

    return {
      currentPrice,
      priceChange24h,
      priceChangePercent24h,
      indicators,
      priceAction,
    }
  }
}
