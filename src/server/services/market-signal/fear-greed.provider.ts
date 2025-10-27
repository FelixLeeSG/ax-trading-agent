import axios from 'axios'

export interface FearGreedData {
  value: string // "0" to "100" (API returns string)
  value_classification: 'Extreme Fear' | 'Fear' | 'Neutral' | 'Greed' | 'Extreme Greed'
  timestamp: string
  time_until_update: string
}

/**
 * Alternative.me Fear & Greed Index API 提供者
 * 完全免费，无限制
 */
export class FearGreedProvider {
  private baseUrl = 'https://api.alternative.me'

  /**
   * 获取当前 Fear & Greed Index
   */
  async getCurrentIndex(): Promise<FearGreedData> {
    try {
      const response = await axios.get<{
        name: string
        data: FearGreedData[]
        metadata: { error: string | null }
      }>(`${this.baseUrl}/fng/?limit=1`, {
        timeout: 10000,
      })

      if (response.data.metadata.error) {
        throw new Error(response.data.metadata.error)
      }

      const data = response.data.data[0]
      console.log(`[FearGreed] Current index: ${data.value} (${data.value_classification})`)
      return data
    } catch (error) {
      console.error('[FearGreed] Failed to fetch index:', error)
      throw new Error(
        `Fear & Greed API error: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  /**
   * 获取历史数据（最近 N 天）
   */
  async getHistoricalData(limit = 7): Promise<FearGreedData[]> {
    try {
      const response = await axios.get<{
        name: string
        data: FearGreedData[]
        metadata: { error: string | null }
      }>(`${this.baseUrl}/fng/?limit=${limit}`, {
        timeout: 10000,
      })

      if (response.data.metadata.error) {
        throw new Error(response.data.metadata.error)
      }

      console.log(`[FearGreed] Fetched ${response.data.data.length} historical records`)
      return response.data.data
    } catch (error) {
      console.error('[FearGreed] Failed to fetch historical data:', error)
      throw new Error(
        `Fear & Greed API error: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  /**
   * 判断情绪等级
   */
  static classifyValue(value: number): FearGreedData['value_classification'] {
    if (value <= 24) return 'Extreme Fear'
    if (value <= 44) return 'Fear'
    if (value <= 55) return 'Neutral'
    if (value <= 75) return 'Greed'
    return 'Extreme Greed'
  }

  /**
   * 判断是否极端情绪
   */
  static isExtreme(value: number): boolean {
    return value <= 24 || value >= 76
  }
}
