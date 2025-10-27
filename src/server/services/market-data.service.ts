import { InfoClient } from '@nktkas/hyperliquid'
import { HyperliquidUtils } from './hyperliquid-utils'

export interface MarketData {
  symbol: string
  markPrice: number
  indexPrice: number | null
  funding: number | null
  fundingRate: number | null
  openInterest: number | null
  volume24h: number | null
  dayChange: number | null
  maxChangePercent: number | null
}

/**
 * 市场数据服务
 * 提供市场价格、资金费率等信息
 */
export class MarketDataService {
  private info: InfoClient
  private utils: HyperliquidUtils

  constructor(info: InfoClient) {
    this.info = info
    this.utils = new HyperliquidUtils(info)
  }

  /**
   * 获取单个或所有资产的市场数据
   */
  async getMarketData(symbol?: string): Promise<MarketData | MarketData[]> {
    try {
      // 获取所有标记价格和元数据
      const [mids, meta] = await Promise.all([this.info.allMids(), this.utils.getMeta()])

      if (symbol) {
        // 查询单个资产
        const assetInfo = await this.utils.getAssetInfo(symbol)

        // 访问价格
        const midPrice = (mids as Record<string, string>)[assetInfo.name]

        return {
          symbol: assetInfo.name,
          markPrice: midPrice ? parseFloat(midPrice) : 0,
          indexPrice: null,
          funding: null,
          fundingRate: null,
          openInterest: null,
          volume24h: null,
          dayChange: null,
          maxChangePercent: null,
        }
      }

      // 返回所有资产
      const midsRecord = mids as Record<string, string>
      return meta.universe.map(asset => ({
        symbol: asset.name,
        markPrice: midsRecord[asset.name] ? parseFloat(midsRecord[asset.name]) : 0,
        indexPrice: null,
        funding: null,
        fundingRate: null,
        openInterest: null,
        volume24h: null,
        dayChange: null,
        maxChangePercent: null,
      }))
    } catch (error) {
      console.error('Market data error:', error)
      throw new Error(
        `Failed to fetch market data: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  /**
   * 获取当前价格（简化版）
   */
  async getCurrentPrice(symbol: string): Promise<number> {
    const marketData = (await this.getMarketData(symbol)) as MarketData
    return marketData.markPrice
  }

  /**
   * 批量获取价格
   */
  async getBatchPrices(symbols: string[]): Promise<Record<string, number>> {
    const allMarketData = (await this.getMarketData()) as MarketData[]
    const priceMap: Record<string, number> = {}

    for (const symbol of symbols) {
      const data = allMarketData.find(d => d.symbol === symbol)
      if (data) {
        priceMap[symbol] = data.markPrice
      }
    }

    return priceMap
  }
}
