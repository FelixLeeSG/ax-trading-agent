import { describe, it, expect, beforeEach, vi } from 'vitest'
import { HyperliquidUtils } from '../src/server/services/hyperliquid-utils'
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
      {
        name: 'ARB',
        szDecimals: 2,
        maxLeverage: 10,
        onlyIsolated: false,
      },
    ],
  }

  return {
    meta: vi.fn().mockResolvedValue(mockMeta),
  } as unknown as InfoClient
}

describe('HyperliquidUtils', () => {
  let utils: HyperliquidUtils
  let mockInfo: InfoClient

  beforeEach(() => {
    mockInfo = createMockInfoClient()
    utils = new HyperliquidUtils(mockInfo)
    utils.clearCache()
  })

  describe('getAssetInfo', () => {
    it('应该通过精确匹配找到资产', async () => {
      const assetInfo = await utils.getAssetInfo('BTC')
      expect(assetInfo.name).toBe('BTC')
      expect(assetInfo.szDecimals).toBe(5)
    })

    it('应该通过模糊匹配找到资产（去除后缀）', async () => {
      const assetInfo = await utils.getAssetInfo('BTC-USDC')
      expect(assetInfo.name).toBe('BTC')
    })

    it('找不到资产时应该抛出错误', async () => {
      await expect(utils.getAssetInfo('INVALID')).rejects.toThrow('Symbol INVALID not found')
    })
  })

  describe('getAssetIndex', () => {
    it('应该返回正确的资产索引', async () => {
      expect(await utils.getAssetIndex('BTC')).toBe(0)
      expect(await utils.getAssetIndex('ETH')).toBe(1)
      expect(await utils.getAssetIndex('SOL')).toBe(2)
      expect(await utils.getAssetIndex('ARB')).toBe(3)
    })

    it('应该支持带后缀的资产名称', async () => {
      expect(await utils.getAssetIndex('BTC-USDC')).toBe(0)
    })
  })

  describe('formatPrice', () => {
    it('应该根据价格大小格式化价格精度', async () => {
      // 价格 >= 1000: 整数
      expect(await utils.formatPrice('BTC', 50000.123456)).toBe(50000)
      // 价格 >= 10: 1位小数
      expect(await utils.formatPrice('SOL', 100.1234)).toBe(100.1)
      // 价格 >= 0.1: 2位小数
      expect(await utils.formatPrice('DOGE', 0.12345)).toBe(0.12)
      // 价格 < 0.1: 4位小数
      expect(await utils.formatPrice('SHIB', 0.000123456)).toBe(0.0001)
    })
  })

  describe('formatQuantity', () => {
    it('应该根据资产精度格式化数量', async () => {
      // BTC: 5位小数
      expect(await utils.formatQuantity('BTC', 0.123456789)).toBe(0.12346)
      // ETH: 4位小数
      expect(await utils.formatQuantity('ETH', 1.23456)).toBe(1.2346)
      // ARB: 2位小数
      expect(await utils.formatQuantity('ARB', 100.999)).toBe(101.0)
    })
  })

  describe('validatePrice', () => {
    it('应该验证价格是否符合精度要求', async () => {
      // 符合精度（高价币种使用整数）
      expect(await utils.validatePrice('BTC', 50000)).toBe(true)
      // 不符合精度（高价币种有小数）
      expect(await utils.validatePrice('BTC', 50000.123456789)).toBe(false)
      // 中等价格（1位小数）
      expect(await utils.validatePrice('SOL', 100.1)).toBe(true)
    })
  })

  describe('validateQuantity', () => {
    it('应该验证数量是否符合精度要求', async () => {
      // 符合精度
      expect(await utils.validateQuantity('SOL', 100.123)).toBe(true)
      // 超出精度
      expect(await utils.validateQuantity('SOL', 100.1234)).toBe(false)
    })
  })

  describe('getAssetConfig', () => {
    it('应该返回完整的资产配置', async () => {
      const config = await utils.getAssetConfig('BTC')
      expect(config).toEqual({
        name: 'BTC',
        szDecimals: 5,
        maxLeverage: 50,
        onlyIsolated: false,
      })
    })
  })

  describe('缓存机制', () => {
    it('应该缓存 meta 信息', async () => {
      await utils.getMeta()
      await utils.getMeta()
      await utils.getMeta()

      // meta 应该只被调用一次（因为使用了缓存）
      expect(mockInfo.meta).toHaveBeenCalledTimes(1)
    })

    it('清除缓存后应该重新获取', async () => {
      await utils.getMeta()
      utils.clearCache()
      await utils.getMeta()

      // meta 应该被调用两次
      expect(mockInfo.meta).toHaveBeenCalledTimes(2)
    })
  })
})
