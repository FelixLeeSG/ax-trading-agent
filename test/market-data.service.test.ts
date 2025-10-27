import { describe, it, expect, beforeEach, vi } from 'vitest'
import { MarketDataService } from '../src/server/services/market-data.service'
import { InfoClient } from '@nktkas/hyperliquid'

// Mock InfoClient
const createMockInfoClient = () => {
  const mockMeta = {
    universe: [
      {
        name: 'BTC',
        szDecimals: 5,
        maxLeverage: 50,
        onlyIsolated: false,
      },
      {
        name: 'ETH',
        szDecimals: 4,
        maxLeverage: 50,
        onlyIsolated: false,
      },
      {
        name: 'SOL',
        szDecimals: 3,
        maxLeverage: 20,
        onlyIsolated: false,
      },
    ],
  }

  const mockMids = {
    BTC: '50000.5',
    ETH: '3000.25',
    SOL: '100.75',
  }

  return {
    meta: vi.fn().mockResolvedValue(mockMeta),
    allMids: vi.fn().mockResolvedValue(mockMids),
  } as unknown as InfoClient
}

describe('MarketDataService', () => {
  let service: MarketDataService
  let mockInfo: InfoClient

  beforeEach(() => {
    mockInfo = createMockInfoClient()
    service = new MarketDataService(mockInfo)
  })

  describe('getMarketData', () => {
    it('应该获取单个资产的市场数据', async () => {
      const data = await service.getMarketData('BTC')

      expect(data).toMatchObject({
        symbol: 'BTC',
        markPrice: 50000.5,
      })
    })

    it('应该支持模糊匹配资产名称', async () => {
      const data = await service.getMarketData('BTC-USDC')

      expect(data).toMatchObject({
        symbol: 'BTC',
        markPrice: 50000.5,
      })
    })

    it('应该获取所有资产的市场数据', async () => {
      const data = await service.getMarketData()

      expect(Array.isArray(data)).toBe(true)
      expect(data).toHaveLength(3)
      expect(data[0]).toMatchObject({
        symbol: 'BTC',
        markPrice: 50000.5,
      })
      expect(data[1]).toMatchObject({
        symbol: 'ETH',
        markPrice: 3000.25,
      })
    })

    it('找不到资产时应该抛出错误', async () => {
      await expect(service.getMarketData('INVALID')).rejects.toThrow()
    })
  })

  describe('getCurrentPrice', () => {
    it('应该返回当前价格', async () => {
      const price = await service.getCurrentPrice('BTC')
      expect(price).toBe(50000.5)
    })
  })

  describe('getBatchPrices', () => {
    it('应该批量获取多个资产的价格', async () => {
      const prices = await service.getBatchPrices(['BTC', 'ETH', 'SOL'])

      expect(prices).toEqual({
        BTC: 50000.5,
        ETH: 3000.25,
        SOL: 100.75,
      })
    })

    it('应该忽略不存在的资产', async () => {
      const prices = await service.getBatchPrices(['BTC', 'INVALID'])

      expect(prices).toEqual({
        BTC: 50000.5,
      })
    })
  })
})
