/**
 * 技术分析工具
 * 供 Agent 使用的 K线数据和技术指标工具
 */
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { CoinGeckoProvider } from './coingecko.provider'
import { TechnicalAnalysisService } from './technical-analysis.service'

// 币种 ID 映射
const SYMBOL_TO_COINGECKO_ID: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
}

/**
 * 获取 K线数据工具
 */
export const getKlineDataTool = createTool({
  id: 'get_kline_data',
  description: `获取加密货币的 K线（蜡烛图）数据，用于技术分析。

返回包含开盘价、最高价、最低价、收盘价的 OHLC 数据。

使用场景：
- 查看历史价格走势
- 分析价格波动
- 技术分析准备`,
  inputSchema: z.object({
    symbol: z
      .string()
      .describe('交易对符号，如 BTC、ETH、SOL')
      .transform(s => s.toUpperCase()),
    days: z.number().optional().default(7).describe('获取多少天的数据 (1/7/14/30)，默认 7 天'),
  }),
  execute: async ({ context }) => {
    try {
      const { symbol, days } = context

      // 转换为 CoinGecko ID
      const coinId = SYMBOL_TO_COINGECKO_ID[symbol]
      if (!coinId) {
        return {
          success: false,
          error: `不支持的币种: ${symbol}。支持的币种: BTC, ETH, SOL`,
        }
      }

      const provider = new CoinGeckoProvider(process.env.COINGECKO_API_KEY)
      const ohlcData = await provider.getOHLC(coinId, days)

      if (!ohlcData || ohlcData.length === 0) {
        return {
          success: false,
          error: `无法获取 ${symbol} 的 K线数据`,
        }
      }

      // 格式化数据
      const formattedData = ohlcData.slice(-50).map(candle => ({
        time: new Date(candle.timestamp).toISOString(),
        open: candle.open.toFixed(2),
        high: candle.high.toFixed(2),
        low: candle.low.toFixed(2),
        close: candle.close.toFixed(2),
      }))

      const currentPrice = ohlcData[ohlcData.length - 1].close
      const firstPrice = ohlcData[0].close
      const priceChange = ((currentPrice - firstPrice) / firstPrice) * 100

      return {
        success: true,
        data: {
          symbol,
          period: `${days} 天`,
          candleCount: ohlcData.length,
          currentPrice: currentPrice.toFixed(2),
          priceChange: priceChange.toFixed(2) + '%',
          candles: formattedData,
          summary: `${symbol} 过去 ${days} 天共 ${ohlcData.length} 根K线，当前价格 $${currentPrice.toFixed(2)}，期间涨跌 ${priceChange > 0 ? '+' : ''}${priceChange.toFixed(2)}%`,
        },
      }
    } catch (error) {
      console.error('[get_kline_data] Error:', error)
      return {
        success: false,
        error: `获取 K线数据失败: ${error instanceof Error ? error.message : '未知错误'}`,
      }
    }
  },
})

/**
 * 获取技术指标工具
 */
export const getTechnicalIndicatorsTool = createTool({
  id: 'get_technical_indicators',
  description: `计算加密货币的技术指标，包括：
- SMA (简单移动平均线)
- EMA (指数移动平均线)
- RSI (相对强弱指标)
- MACD (指数平滑异同移动平均线)
- Bollinger Bands (布林带)

这些指标用于判断买卖时机和市场趋势。

使用场景：
- 判断超买超卖
- 识别趋势反转
- 确定支撑阻力位`,
  inputSchema: z.object({
    symbol: z
      .string()
      .describe('交易对符号，如 BTC、ETH、SOL')
      .transform(s => s.toUpperCase()),
    days: z.number().optional().default(30).describe('计算所需的历史数据天数，默认 30 天'),
  }),
  execute: async ({ context }) => {
    try {
      const { symbol, days } = context

      // 转换为 CoinGecko ID
      const coinId = SYMBOL_TO_COINGECKO_ID[symbol]
      if (!coinId) {
        return {
          success: false,
          error: `不支持的币种: ${symbol}。支持的币种: BTC, ETH, SOL`,
        }
      }

      const provider = new CoinGeckoProvider(process.env.COINGECKO_API_KEY)
      const ohlcData = await provider.getOHLC(coinId, days)

      if (!ohlcData || ohlcData.length < 20) {
        return {
          success: false,
          error: `数据不足，无法计算技术指标 (需要至少 20 根K线)`,
        }
      }

      const technicalService = new TechnicalAnalysisService()
      const indicators = technicalService.calculateIndicators(ohlcData)

      const currentPrice = ohlcData[ohlcData.length - 1].close

      // 格式化指标
      const formattedIndicators: Record<string, string> = {}

      if (indicators.sma20) formattedIndicators.SMA20 = `$${indicators.sma20.toFixed(2)}`
      if (indicators.sma50) formattedIndicators.SMA50 = `$${indicators.sma50.toFixed(2)}`
      if (indicators.ema12) formattedIndicators.EMA12 = `$${indicators.ema12.toFixed(2)}`
      if (indicators.ema26) formattedIndicators.EMA26 = `$${indicators.ema26.toFixed(2)}`
      if (indicators.rsi14) formattedIndicators.RSI14 = indicators.rsi14.toFixed(1)

      if (indicators.macd) {
        formattedIndicators.MACD = indicators.macd.MACD.toFixed(2)
        formattedIndicators.MACD_Signal = indicators.macd.signal.toFixed(2)
        formattedIndicators.MACD_Histogram = indicators.macd.histogram.toFixed(2)
      }

      if (indicators.bollingerBands) {
        formattedIndicators.BB_Upper = `$${indicators.bollingerBands.upper.toFixed(2)}`
        formattedIndicators.BB_Middle = `$${indicators.bollingerBands.middle.toFixed(2)}`
        formattedIndicators.BB_Lower = `$${indicators.bollingerBands.lower.toFixed(2)}`
      }

      // 生成分析
      const analysis: string[] = []

      if (indicators.rsi14) {
        if (indicators.rsi14 < 30) analysis.push('RSI 显示超卖，可能是买入机会')
        else if (indicators.rsi14 > 70) analysis.push('RSI 显示超买，注意回调风险')
        else if (indicators.rsi14 > 50) analysis.push('RSI 偏多头')
        else analysis.push('RSI 偏空头')
      }

      if (indicators.sma20 && indicators.sma50) {
        if (currentPrice > indicators.sma20 && indicators.sma20 > indicators.sma50) {
          analysis.push('价格位于均线上方，上升趋势')
        } else if (currentPrice < indicators.sma20 && indicators.sma20 < indicators.sma50) {
          analysis.push('价格位于均线下方，下降趋势')
        }
      }

      if (indicators.macd && indicators.macd.histogram > 0) {
        analysis.push('MACD 金叉，买入信号')
      } else if (indicators.macd && indicators.macd.histogram < 0) {
        analysis.push('MACD 死叉，卖出信号')
      }

      return {
        success: true,
        data: {
          symbol,
          currentPrice: `$${currentPrice.toFixed(2)}`,
          indicators: formattedIndicators,
          analysis,
          summary: `${symbol} 技术指标分析: ${analysis.join('; ')}`,
        },
      }
    } catch (error) {
      console.error('[get_technical_indicators] Error:', error)
      return {
        success: false,
        error: `获取技术指标失败: ${error instanceof Error ? error.message : '未知错误'}`,
      }
    }
  },
})

/**
 * 完整技术分析工具（包含价格行为分析和交易建议）
 */
export const analyzeTechnicalsTool = createTool({
  id: 'analyze_technicals',
  description: `对加密货币进行完整的技术分析，返回：
- 当前趋势（上升/下降/中性）
- 趋势强度（强/中/弱）
- 支撑位和阻力位
- 交易建议（买入/卖出/持有）
- 置信度（0-100）

这是最全面的技术分析工具，直接给出交易建议。

使用场景：
- 决定是否开仓
- 评估交易信号可信度
- 综合判断市场状态`,
  inputSchema: z.object({
    symbol: z
      .string()
      .describe('交易对符号，如 BTC、ETH、SOL')
      .transform(s => s.toUpperCase()),
  }),
  execute: async ({ context }) => {
    try {
      const { symbol } = context

      // 转换为 CoinGecko ID
      const coinId = SYMBOL_TO_COINGECKO_ID[symbol]
      if (!coinId) {
        return {
          success: false,
          error: `不支持的币种: ${symbol}。支持的币种: BTC, ETH, SOL`,
        }
      }

      const provider = new CoinGeckoProvider(process.env.COINGECKO_API_KEY)
      const ohlcData = await provider.getOHLC(coinId, 30) // 30天数据

      if (!ohlcData || ohlcData.length < 20) {
        return {
          success: false,
          error: `数据不足，无法进行技术分析`,
        }
      }

      const technicalService = new TechnicalAnalysisService()
      const analysis = technicalService.fullAnalysis(ohlcData)

      const { currentPrice, priceChange24h, priceChangePercent24h, indicators, priceAction } =
        analysis

      // 格式化结果
      const result = {
        symbol,
        currentPrice: `$${currentPrice.toFixed(2)}`,
        change24h: `${priceChange24h > 0 ? '+' : ''}$${priceChange24h.toFixed(2)} (${priceChange24h > 0 ? '+' : ''}${priceChangePercent24h.toFixed(2)}%)`,

        trend:
          priceAction.trend === 'bullish'
            ? '上升'
            : priceAction.trend === 'bearish'
              ? '下降'
              : '中性',
        strength:
          priceAction.strength === 'strong'
            ? '强'
            : priceAction.strength === 'moderate'
              ? '中'
              : '弱',

        support: priceAction.support ? `$${priceAction.support.toFixed(2)}` : 'N/A',
        resistance: priceAction.resistance ? `$${priceAction.resistance.toFixed(2)}` : 'N/A',

        recommendation:
          priceAction.recommendation === 'buy'
            ? '买入'
            : priceAction.recommendation === 'sell'
              ? '卖出'
              : '持有',
        confidence: `${priceAction.confidence}%`,

        reasons: priceAction.reasons,

        indicators: {
          RSI: indicators.rsi14?.toFixed(1),
          SMA20: indicators.sma20 ? `$${indicators.sma20.toFixed(2)}` : undefined,
          SMA50: indicators.sma50 ? `$${indicators.sma50.toFixed(2)}` : undefined,
          MACD_Histogram: indicators.macd?.histogram.toFixed(2),
        },

        summary: `${symbol} 技术分析: ${priceAction.trend === 'bullish' ? '上升' : priceAction.trend === 'bearish' ? '下降' : '中性'}趋势 (${priceAction.strength === 'strong' ? '强' : priceAction.strength === 'moderate' ? '中' : '弱'}), 建议${priceAction.recommendation === 'buy' ? '买入' : priceAction.recommendation === 'sell' ? '卖出' : '持有'}, 置信度 ${priceAction.confidence}%`,
      }

      return {
        success: true,
        data: result,
      }
    } catch (error) {
      console.error('[analyze_technicals] Error:', error)
      return {
        success: false,
        error: `技术分析失败: ${error instanceof Error ? error.message : '未知错误'}`,
      }
    }
  },
})

// 导出所有技术分析工具
export const technicalAnalysisTools = [
  getKlineDataTool,
  getTechnicalIndicatorsTool,
  analyzeTechnicalsTool,
]
