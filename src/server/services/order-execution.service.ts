import { ExchangeClient, InfoClient } from '@nktkas/hyperliquid'
import { HyperliquidUtils } from './hyperliquid-utils'
import { MarketDataService } from './market-data.service'

export interface OrderParams {
  symbol: string
  side: 'buy' | 'sell'
  quantity: number
  price?: number // 如果是限价单
  orderType: 'market' | 'limit'
  reduceOnly?: boolean
  postOnly?: boolean
}

export interface TriggerOrderParams {
  symbol: string
  side: 'buy' | 'sell'
  quantity: number
  triggerPrice: number
  triggerType: 'tp' | 'sl' // take-profit or stop-loss
}

export interface OrderResult {
  orderId: string | undefined
  status: 'resting' | 'filled' | 'error'
  filledQuantity?: number
  averagePrice?: number
  error?: string
}

interface OrderLogger {
  debug: (message: string, data?: unknown) => void
  info: (message: string, data?: unknown) => void
  error: (message: string, error?: unknown) => void
}

/**
 * 订单执行服务
 * 负责执行市价单、限价单、止盈止损单等
 */
export class OrderExecutionService {
  private exchange: ExchangeClient
  private info: InfoClient
  private utils: HyperliquidUtils
  private marketData: MarketDataService
  private logger: OrderLogger

  constructor(exchange: ExchangeClient, info: InfoClient, logger?: OrderLogger) {
    this.exchange = exchange
    this.info = info
    this.utils = new HyperliquidUtils(info)
    this.marketData = new MarketDataService(info)
    this.logger = logger || this.createDefaultLogger()
  }

  private createDefaultLogger(): OrderLogger {
    return {
      debug: (message: string, data?: unknown) => {
        console.log(`[OrderExecution] ${message}`, data ? JSON.stringify(data, null, 2) : '')
      },
      info: (message: string, data?: unknown) => {
        console.log(`[OrderExecution] ${message}`, data ? JSON.stringify(data, null, 2) : '')
      },
      error: (message: string, error?: unknown) => {
        console.error(`[OrderExecution] ${message}`, error)
      },
    }
  }

  /**
   * 下市价单或限价单
   */
  async placeOrder(params: OrderParams): Promise<OrderResult> {
    try {
      this.logger.info('开始下单', params)

      // 1. 获取资产索引
      const assetIndex = await this.utils.getAssetIndex(params.symbol)
      this.logger.debug('资产索引', { symbol: params.symbol, index: assetIndex })

      // 2. 格式化数量精度
      const formattedQty = await this.utils.formatQuantity(params.symbol, params.quantity)
      this.logger.debug('格式化数量', {
        original: params.quantity,
        formatted: formattedQty,
      })

      // 3. 处理价格
      let orderPrice: number

      if (params.orderType === 'limit') {
        if (!params.price) {
          throw new Error('限价单必须提供价格')
        }
        orderPrice = await this.utils.formatPrice(params.symbol, params.price)
        this.logger.debug('格式化价格', {
          original: params.price,
          formatted: orderPrice,
        })
      } else {
        // 市价单：使用当前价格 + 滑点作为限价单（模拟市价单）
        // 这样可以避免 Hyperliquid 的 "invalid price" 错误
        const currentPrice = await this.marketData.getCurrentPrice(params.symbol)
        const slippage = HyperliquidUtils.PRICE_SLIPPAGE_MARKET_ORDER
        const priceWithSlippage =
          params.side === 'buy' ? currentPrice * (1 + slippage) : currentPrice * (1 - slippage)

        orderPrice = await this.utils.formatPrice(params.symbol, priceWithSlippage)

        this.logger.debug('市价单转换为限价单', {
          currentPrice,
          slippage: `${(slippage * 100).toFixed(1)}%`,
          priceWithSlippage: orderPrice,
        })
      }

      // 4. 验证订单参数
      const validation = await this.utils.validateOrder({
        symbol: params.symbol,
        price: orderPrice,
        quantity: formattedQty,
      })

      if (!validation.valid) {
        this.logger.error('订单验证失败', { error: validation.error })
        return {
          orderId: undefined,
          status: 'error',
          error: validation.error,
        }
      }

      // 4. 构建订单参数
      const isBuy = params.side === 'buy'
      const tif: 'Ioc' | 'Gtc' = params.orderType === 'market' ? 'Ioc' : 'Gtc'
      const orderRequest = {
        orders: [
          {
            a: assetIndex,
            b: isBuy,
            p: orderPrice,
            s: formattedQty,
            r: params.reduceOnly || false,
            t: {
              limit: {
                tif,
              },
            },
          },
        ],
        grouping: 'na' as const,
      }

      this.logger.info('发送订单请求', orderRequest)

      // 6. 执行订单
      const result = await this.exchange.order(orderRequest)
      this.logger.debug('订单响应', result)

      // 7. 解析结果
      const orderStatus = result.response?.data?.statuses?.[0]

      if (!orderStatus) {
        this.logger.error('订单状态为空', result)
        return {
          orderId: undefined,
          status: 'error',
          error: 'Empty order status',
        }
      }

      // 处理订单状态
      if ('filled' in orderStatus) {
        this.logger.info('订单已成交', orderStatus.filled)
        return {
          orderId: orderStatus.filled.oid.toString(),
          status: 'filled',
          filledQuantity: formattedQty,
        }
      } else if ('resting' in orderStatus) {
        this.logger.info('订单挂单中', orderStatus.resting)
        return {
          orderId: orderStatus.resting.oid.toString(),
          status: 'resting',
        }
      } else {
        const errorMsg = (orderStatus as any).error || 'Unknown error'
        this.logger.error('订单失败', errorMsg)
        return {
          orderId: undefined,
          status: 'error',
          error: typeof errorMsg === 'string' ? errorMsg : 'Unknown error',
        }
      }

      return {
        orderId: undefined,
        status: 'error',
        error: 'Unknown order status',
      }
    } catch (error) {
      this.logger.error('下单异常', error)
      throw error
    }
  }

  /**
   * 下触发单（止盈/止损）
   */
  async placeTriggerOrder(params: TriggerOrderParams): Promise<OrderResult> {
    try {
      this.logger.info('开始下触发单', params)

      // 1. 获取资产索引
      const assetIndex = await this.utils.getAssetIndex(params.symbol)

      // 2. 格式化数量和价格
      const formattedQty = await this.utils.formatQuantity(params.symbol, params.quantity)
      const formattedTriggerPrice = await this.utils.formatPrice(params.symbol, params.triggerPrice)

      this.logger.debug('格式化参数', {
        quantity: { original: params.quantity, formatted: formattedQty },
        triggerPrice: { original: params.triggerPrice, formatted: formattedTriggerPrice },
      })

      // 3. 构建触发单参数
      const isBuy = params.side === 'buy'
      const orderRequest = {
        orders: [
          {
            a: assetIndex,
            b: isBuy,
            p: formattedTriggerPrice,
            s: formattedQty,
            r: true, // 触发单通常是 reduce-only
            t: {
              trigger: {
                isMarket: true,
                triggerPx: formattedTriggerPrice,
                tpsl: params.triggerType,
              },
            },
          },
        ],
        grouping: 'na' as const,
      }

      this.logger.info('发送触发单请求', orderRequest)

      // 4. 执行订单
      const result = await this.exchange.order(orderRequest)
      this.logger.debug('触发单响应', result)

      // 5. 解析结果
      const orderStatus = result.response?.data?.statuses?.[0]

      if (!orderStatus) {
        return {
          orderId: undefined,
          status: 'error',
          error: 'Empty order status',
        }
      }

      if ('resting' in orderStatus) {
        this.logger.info('触发单已挂单', orderStatus.resting)
        return {
          orderId: orderStatus.resting.oid.toString(),
          status: 'resting',
        }
      } else {
        const errorMsg = (orderStatus as any).error || 'Unknown error'
        this.logger.error('触发单失败', errorMsg)
        return {
          orderId: undefined,
          status: 'error',
          error: typeof errorMsg === 'string' ? errorMsg : 'Unknown error',
        }
      }

      return {
        orderId: undefined,
        status: 'error',
        error: 'Unknown trigger order status',
      }
    } catch (error) {
      this.logger.error('下触发单异常', error)
      throw error
    }
  }

  /**
   * 取消订单
   */
  async cancelOrder(symbol: string, orderId: number): Promise<boolean> {
    try {
      this.logger.info('取消订单', { symbol, orderId })

      const assetIndex = await this.utils.getAssetIndex(symbol)

      await this.exchange.cancel({
        cancels: [
          {
            a: assetIndex,
            o: orderId,
          },
        ],
      })

      this.logger.info('订单已取消', { symbol, orderId })
      return true
    } catch (error) {
      this.logger.error('取消订单失败', error)
      return false
    }
  }

  /**
   * 批量取消订单
   */
  async cancelOrders(orders: Array<{ symbol: string; orderId: number }>): Promise<boolean[]> {
    const results = await Promise.allSettled(
      orders.map(order => this.cancelOrder(order.symbol, order.orderId))
    )

    return results.map(result => (result.status === 'fulfilled' ? result.value : false))
  }

  /**
   * 查询仓位信息
   */
  async getPosition(symbol: string, walletAddress: string) {
    try {
      this.logger.debug('查询仓位', { symbol, walletAddress })

      const clearinghouse = await this.info.clearinghouseState({ user: walletAddress })
      const position = clearinghouse.assetPositions.find(p => p.position.coin === symbol)

      if (!position) {
        this.logger.debug('未找到仓位', { symbol })
        return null
      }

      this.logger.debug('仓位信息', position)

      return {
        symbol,
        size: parseFloat(position.position.szi),
        entryPrice: parseFloat(position.position.entryPx),
        unrealizedPnl: parseFloat(position.position.unrealizedPnl),
        leverage: position.position.leverage,
      }
    } catch (error) {
      this.logger.error('查询仓位失败', error)
      return null
    }
  }
}
