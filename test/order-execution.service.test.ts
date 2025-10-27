import { describe, it, expect, beforeEach, vi } from 'vitest'
import { OrderExecutionService } from '../src/server/services/order-execution.service'
import { ExchangeClient, InfoClient } from '@nktkas/hyperliquid'

// Mock clients
const createMockClients = () => {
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
    ],
  }

  const mockMids = {
    BTC: '50000.0',
    ETH: '3000.0',
  }

  const mockInfo = {
    meta: vi.fn().mockResolvedValue(mockMeta),
    allMids: vi.fn().mockResolvedValue(mockMids),
    clearinghouseState: vi.fn().mockResolvedValue({
      assetPositions: [
        {
          position: {
            coin: 'BTC',
            szi: '0.1',
            entryPx: '49000.0',
            unrealizedPnl: '100.0',
            leverage: { type: 'cross', value: 2 },
          },
        },
      ],
    }),
  } as unknown as InfoClient

  const mockExchange = {
    order: vi.fn(),
    cancel: vi.fn().mockResolvedValue({ status: 'success' }),
  } as unknown as ExchangeClient

  return { mockInfo, mockExchange }
}

describe('OrderExecutionService', () => {
  let service: OrderExecutionService
  let mockInfo: InfoClient
  let mockExchange: ExchangeClient

  beforeEach(() => {
    const mocks = createMockClients()
    mockInfo = mocks.mockInfo
    mockExchange = mocks.mockExchange
    service = new OrderExecutionService(mockExchange, mockInfo)
  })

  describe('placeOrder', () => {
    it('应该成功下市价买单（转换为限价单）', async () => {
      // Mock filled order response
      ;(mockExchange.order as ReturnType<typeof vi.fn>).mockResolvedValue({
        response: {
          data: {
            statuses: [
              {
                filled: {
                  oid: 12345,
                  totalSz: '0.1',
                  avgPx: '50000.0',
                },
              },
            ],
          },
        },
      })

      const result = await service.placeOrder({
        symbol: 'BTC',
        side: 'buy',
        quantity: 0.1,
        orderType: 'market',
      })

      expect(result).toMatchObject({
        orderId: '12345',
        status: 'filled',
        filledQuantity: 0.1,
      })

      // 验证调用参数 - 市价单会被转换为带滑点的限价单
      const callArgs = (mockExchange.order as ReturnType<typeof vi.fn>).mock.calls[0][0]
      expect(callArgs.orders[0].a).toBe(0) // BTC index
      expect(callArgs.orders[0].b).toBe(true) // buy
      expect(callArgs.orders[0].s).toBe(0.1)
      expect(callArgs.orders[0].r).toBe(false)
      // 价格应该是当前价 + 5% 滑点（50000 * 1.05 = 52500）
      expect(callArgs.orders[0].p).toBe(52500)
      expect(callArgs.orders[0].t.limit.tif).toBe('Ioc')
    })

    it('应该成功下限价卖单', async () => {
      ;(mockExchange.order as ReturnType<typeof vi.fn>).mockResolvedValue({
        response: {
          data: {
            statuses: [
              {
                resting: {
                  oid: 67890,
                },
              },
            ],
          },
        },
      })

      const result = await service.placeOrder({
        symbol: 'ETH',
        side: 'sell',
        quantity: 1.5,
        price: 3100.0,
        orderType: 'limit',
      })

      expect(result).toMatchObject({
        orderId: '67890',
        status: 'resting',
      })

      // 验证价格被格式化为 4 位小数
      expect(mockExchange.order).toHaveBeenCalledWith({
        orders: [
          {
            a: 1, // ETH index
            b: false, // sell
            p: 3100.0,
            s: 1.5,
            r: false,
            t: {
              limit: { tif: 'Gtc' },
            },
          },
        ],
        grouping: 'na',
      })
    })

    it('限价单缺少价格时应该抛出错误', async () => {
      await expect(
        service.placeOrder({
          symbol: 'BTC',
          side: 'buy',
          quantity: 0.1,
          orderType: 'limit',
          // 缺少 price
        })
      ).rejects.toThrow('限价单必须提供价格')
    })

    it('应该处理订单错误响应', async () => {
      ;(mockExchange.order as ReturnType<typeof vi.fn>).mockResolvedValue({
        response: {
          data: {
            statuses: [
              {
                error: 'Insufficient balance',
              },
            ],
          },
        },
      })

      const result = await service.placeOrder({
        symbol: 'BTC',
        side: 'buy',
        quantity: 0.1,
        orderType: 'market',
      })

      expect(result).toMatchObject({
        status: 'error',
        error: 'Insufficient balance',
      })
    })
  })

  describe('placeTriggerOrder', () => {
    it('应该成功下止盈单', async () => {
      ;(mockExchange.order as ReturnType<typeof vi.fn>).mockResolvedValue({
        response: {
          data: {
            statuses: [
              {
                resting: {
                  oid: 11111,
                },
              },
            ],
          },
        },
      })

      const result = await service.placeTriggerOrder({
        symbol: 'BTC',
        side: 'sell',
        quantity: 0.1,
        triggerPrice: 55000.0,
        triggerType: 'tp',
      })

      expect(result).toMatchObject({
        orderId: '11111',
        status: 'resting',
      })

      expect(mockExchange.order).toHaveBeenCalledWith({
        orders: [
          {
            a: 0,
            b: false,
            p: 55000.0,
            s: 0.1,
            r: true, // reduce-only
            t: {
              trigger: {
                isMarket: true,
                triggerPx: 55000.0,
                tpsl: 'tp',
              },
            },
          },
        ],
        grouping: 'na',
      })
    })

    it('应该成功下止损单', async () => {
      ;(mockExchange.order as ReturnType<typeof vi.fn>).mockResolvedValue({
        response: {
          data: {
            statuses: [
              {
                resting: {
                  oid: 22222,
                },
              },
            ],
          },
        },
      })

      const result = await service.placeTriggerOrder({
        symbol: 'BTC',
        side: 'sell',
        quantity: 0.1,
        triggerPrice: 45000.0,
        triggerType: 'sl',
      })

      expect(result).toMatchObject({
        orderId: '22222',
        status: 'resting',
      })
    })
  })

  describe('cancelOrder', () => {
    it('应该成功取消订单', async () => {
      const result = await service.cancelOrder('BTC', 12345)

      expect(result).toBe(true)
      expect(mockExchange.cancel).toHaveBeenCalledWith({
        cancels: [
          {
            a: 0,
            o: 12345,
          },
        ],
      })
    })

    it('取消失败时应该返回 false', async () => {
      ;(mockExchange.cancel as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error('Cancel failed')
      )

      const result = await service.cancelOrder('BTC', 12345)

      expect(result).toBe(false)
    })
  })

  describe('cancelOrders', () => {
    it('应该批量取消多个订单', async () => {
      const results = await service.cancelOrders([
        { symbol: 'BTC', orderId: 111 },
        { symbol: 'ETH', orderId: 222 },
      ])

      expect(results).toEqual([true, true])
      expect(mockExchange.cancel).toHaveBeenCalledTimes(2)
    })
  })

  describe('getPosition', () => {
    it('应该获取仓位信息', async () => {
      const position = await service.getPosition('BTC', '0x123')

      expect(position).toMatchObject({
        symbol: 'BTC',
        size: 0.1,
        entryPrice: 49000.0,
        unrealizedPnl: 100.0,
      })
    })

    it('未找到仓位时应该返回 null', async () => {
      const position = await service.getPosition('SOL', '0x123')

      expect(position).toBeNull()
    })
  })
})
