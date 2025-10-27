import axios from 'axios'

export interface CoinMarketData {
  id: string
  symbol: string
  name: string
  current_price: number
  market_cap: number
  market_cap_rank: number
  total_volume: number
  high_24h: number
  low_24h: number
  price_change_24h: number
  price_change_percentage_24h: number
  price_change_percentage_1h_in_currency?: number
  price_change_percentage_7d_in_currency?: number
  ath: number
  ath_change_percentage: number
  ath_date: string
  circulating_supply: number
  total_supply: number
  max_supply: number | null
  last_updated: string
}

export interface GlobalMarketData {
  active_cryptocurrencies: number
  total_market_cap: Record<string, number>
  total_volume: Record<string, number>
  market_cap_percentage: Record<string, number>
  market_cap_change_percentage_24h_usd: number
  updated_at: number
}

export interface OHLCData {
  timestamp: number // Unix timestamp in milliseconds
  open: number
  high: number
  low: number
  close: number
}

/**
 * CoinGecko API 数据提供者
 * 免费层限制：30次/分钟，10000次/月
 */
export class CoinGeckoProvider {
  private baseUrl = 'https://api.coingecko.com/api/v3'
  private apiKey?: string

  constructor(apiKey?: string) {
    this.apiKey = apiKey
  }

  /**
   * 获取指定币种的市场数据
   */
  async getMarketsData(symbols: string[]): Promise<CoinMarketData[]> {
    try {
      const ids = symbols.map(s => s.toLowerCase()).join(',')
      const params: Record<string, string> = {
        vs_currency: 'usd',
        ids,
        order: 'market_cap_desc',
        sparkline: 'false',
        price_change_percentage: '1h,24h,7d',
      }

      if (this.apiKey) {
        params['x_cg_demo_api_key'] = this.apiKey
      }

      const response = await axios.get<CoinMarketData[]>(`${this.baseUrl}/coins/markets`, {
        params,
        timeout: 10000,
      })

      console.log(`[CoinGecko] Fetched market data for ${response.data.length} coins`)
      return response.data
    } catch (error) {
      console.error('[CoinGecko] Failed to fetch markets data:', error)
      throw new Error(
        `CoinGecko API error: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  /**
   * 获取全局市场数据
   */
  async getGlobalData(): Promise<GlobalMarketData> {
    try {
      const params: Record<string, string> = {}
      if (this.apiKey) {
        params['x_cg_demo_api_key'] = this.apiKey
      }

      const response = await axios.get<{ data: GlobalMarketData }>(
        `${this.baseUrl}/global`,
        { params, timeout: 10000 }
      )

      console.log('[CoinGecko] Fetched global market data')
      return response.data.data
    } catch (error) {
      console.error('[CoinGecko] Failed to fetch global data:', error)
      throw new Error(
        `CoinGecko API error: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  /**
   * 获取单个币种的详细数据（包含社区情绪）
   */
  async getCoinDetail(id: string): Promise<{
    sentiment_votes_up_percentage: number
    sentiment_votes_down_percentage: number
  }> {
    try {
      const params: Record<string, string> = {
        localization: 'false',
        tickers: 'false',
        community_data: 'true',
        developer_data: 'false',
        sparkline: 'false',
      }

      if (this.apiKey) {
        params['x_cg_demo_api_key'] = this.apiKey
      }

      const response = await axios.get(`${this.baseUrl}/coins/${id}`, {
        params,
        timeout: 10000,
      })

      return {
        sentiment_votes_up_percentage: response.data.sentiment_votes_up_percentage || 0,
        sentiment_votes_down_percentage: response.data.sentiment_votes_down_percentage || 0,
      }
    } catch (error) {
      console.error(`[CoinGecko] Failed to fetch coin detail for ${id}:`, error)
      return {
        sentiment_votes_up_percentage: 0,
        sentiment_votes_down_percentage: 0,
      }
    }
  }

  /**
   * 获取 OHLC K线数据
   * @param coinId - 币种 ID (如 'bitcoin', 'ethereum')
   * @param days - 天数 (1/7/14/30/90/180/365/max)
   * @returns OHLC 数据数组
   */
  async getOHLC(coinId: string, days: number = 7): Promise<OHLCData[]> {
    try {
      const params: Record<string, string> = {
        vs_currency: 'usd',
        days: days.toString(),
      }

      if (this.apiKey) {
        params['x_cg_demo_api_key'] = this.apiKey
      }

      const response = await axios.get<number[][]>(`${this.baseUrl}/coins/${coinId}/ohlc`, {
        params,
        timeout: 10000,
      })

      // CoinGecko OHLC 返回格式: [[timestamp, open, high, low, close], ...]
      const ohlcData: OHLCData[] = response.data.map(candle => ({
        timestamp: candle[0],
        open: candle[1],
        high: candle[2],
        low: candle[3],
        close: candle[4],
      }))

      console.log(`[CoinGecko] Fetched ${ohlcData.length} OHLC candles for ${coinId}`)
      return ohlcData
    } catch (error) {
      console.error(`[CoinGecko] Failed to fetch OHLC for ${coinId}:`, error)
      throw new Error(
        `CoinGecko API error: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }
}
