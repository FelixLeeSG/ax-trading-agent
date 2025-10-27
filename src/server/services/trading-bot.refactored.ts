import { EventEmitter } from 'events'
import { v4 as uuidv4 } from 'uuid'
import { HttpTransport, ExchangeClient, InfoClient } from '@nktkas/hyperliquid'
import { HyperliquidUtils } from './hyperliquid-utils'
import { MarketDataService, MarketData } from './market-data.service'
import { OrderExecutionService } from './order-execution.service'
import { PositionMonitorService } from './position-monitor.service'
import { Strategy, Order } from './types'

export interface OpenLongParams {
  symbol: string
  amountUsdt: number
  leverage?: number
  entryType: 'market' | 'limit'
  entryPrice?: number
  takeProfitPrice?: number
  stopLossPrice?: number
  expireAt?: string
  idempotencyKey: string
}

export type OpenShortParams = OpenLongParams

export interface ClosePositionParams {
  strategyId: string
  closeType: 'market' | 'limit'
  closePrice?: number
  closeRatio?: number
  reason?: string
  idempotencyKey: string
}

// 导出 Strategy 和 Order 类型以保持向后兼容
export type { Strategy, Order }

/**
 * 重构版交易机器人
 * 使用模块化服务代替单一类
 */
export class TradingBot extends EventEmitter {
  private static instance: TradingBot
  private exchange: ExchangeClient
  private info: InfoClient
  private walletAddress: string

  // 服务模块
  private utils: HyperliquidUtils
  private marketDataService: MarketDataService
  private orderExecutionService: OrderExecutionService
  private positionMonitor: PositionMonitorService

  // 内存存储
  private strategies: Map<string, Strategy> = new Map()
  private orders: Map<string, Order[]> = new Map()

  private constructor() {
    super()

    const privateKey = process.env.HYPERLIQUID_PRIVATE_KEY || ''
    this.walletAddress = process.env.HYPERLIQUID_WALLET_ADDRESS || ''
    const isTestnet = process.env.HYPERLIQUID_TESTNET === 'true'

    if (!privateKey) {
      console.error('HYPERLIQUID_PRIVATE_KEY is not set')
    }
    if (!this.walletAddress) {
      console.error('HYPERLIQUID_WALLET_ADDRESS is not set')
    }

    try {
      const transport = new HttpTransport({
        isTestnet,
        fetchOptions: {
          keepalive: false,
        },
      })

      this.exchange = new ExchangeClient({
        wallet: privateKey,
        transport,
      })

      this.info = new InfoClient({
        transport,
      })

      // 初始化服务模块
      this.utils = new HyperliquidUtils(this.info)
      this.marketDataService = new MarketDataService(this.info)
      this.orderExecutionService = new OrderExecutionService(this.exchange, this.info)
      this.positionMonitor = new PositionMonitorService(this.info, this.walletAddress)

      // 监听仓位监控事件
      this.setupMonitorListeners()

      console.log('[TradingBot] Initialized successfully', {
        isTestnet,
        walletAddress: this.walletAddress,
      })
    } catch (error) {
      console.error('[TradingBot] Failed to initialize:', error)
      // 初始化失败，创建占位符以防止崩溃
      this.exchange = {} as ExchangeClient
      this.info = {} as InfoClient
      this.utils = {} as HyperliquidUtils
      this.marketDataService = {} as MarketDataService
      this.orderExecutionService = {} as OrderExecutionService
      this.positionMonitor = {} as PositionMonitorService
    }
  }

  static getInstance(): TradingBot {
    if (!TradingBot.instance) {
      TradingBot.instance = new TradingBot()
      TradingBot.instance.startMonitoring()
    }
    return TradingBot.instance
  }

  private setupMonitorListeners() {
    // 监听监控 tick
    this.positionMonitor.on('monitor:tick', () => {
      this.checkExpiredStrategies()
      this.updatePnl()
    })

    // 监听策略过期事件
    this.positionMonitor.on('strategy:expired', ({ strategyId }: { strategyId: string }) => {
      console.log(`[TradingBot] Strategy ${strategyId} expired, closing position`)
      this.closePosition({
        strategyId,
        closeType: 'market',
        reason: 'expired',
        idempotencyKey: uuidv4(),
      }).catch(err => console.error(`[TradingBot] Close expired strategy failed:`, err))
    })
  }

  // ===== Tool 1: Open Long Position =====
  async openLong(params: OpenLongParams) {
    // 幂等性检查
    const existing = Array.from(this.strategies.values()).find(
      s => s.idempotencyKey === params.idempotencyKey
    )
    if (existing) return this.toResponse(existing)

    // 创建策略
    const strategy: Strategy = {
      id: uuidv4(),
      strategyCode: 'open_long',
      symbol: params.symbol,
      status: 'pending',
      amountUsdt: params.amountUsdt,
      leverage: params.leverage || 1,
      entryType: params.entryType,
      entryPrice: params.entryPrice,
      takeProfitPrice: params.takeProfitPrice,
      stopLossPrice: params.stopLossPrice,
      expireAt: params.expireAt ? new Date(params.expireAt) : undefined,
      unrealizedPnl: 0,
      realizedPnl: 0,
      entryFee: 0,
      exitFee: 0,
      fundingFee: 0,
      idempotencyKey: params.idempotencyKey,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    this.strategies.set(strategy.id, strategy)
    this.orders.set(strategy.id, [])

    // 异步执行开仓
    this.executeOpenPosition(strategy, 'long').catch(err => {
      console.error(`[TradingBot] Strategy ${strategy.id} failed:`, err)
      strategy.status = 'failed'
      strategy.updatedAt = new Date()
    })

    return this.toResponse(strategy)
  }

  // ===== Tool 2: Open Short Position =====
  async openShort(params: OpenShortParams) {
    const existing = Array.from(this.strategies.values()).find(
      s => s.idempotencyKey === params.idempotencyKey
    )
    if (existing) return this.toResponse(existing)

    const strategy: Strategy = {
      id: uuidv4(),
      strategyCode: 'open_short',
      symbol: params.symbol,
      status: 'pending',
      amountUsdt: params.amountUsdt,
      leverage: params.leverage || 1,
      entryType: params.entryType,
      entryPrice: params.entryPrice,
      takeProfitPrice: params.takeProfitPrice,
      stopLossPrice: params.stopLossPrice,
      expireAt: params.expireAt ? new Date(params.expireAt) : undefined,
      unrealizedPnl: 0,
      realizedPnl: 0,
      entryFee: 0,
      exitFee: 0,
      fundingFee: 0,
      idempotencyKey: params.idempotencyKey,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    this.strategies.set(strategy.id, strategy)
    this.orders.set(strategy.id, [])

    this.executeOpenPosition(strategy, 'short').catch(err => {
      console.error(`[TradingBot] Strategy ${strategy.id} failed:`, err)
      strategy.status = 'failed'
      strategy.updatedAt = new Date()
    })

    return this.toResponse(strategy)
  }

  // ===== 统一的开仓逻辑（消除重复代码）=====
  private async executeOpenPosition(strategy: Strategy, direction: 'long' | 'short') {
    console.log(`[TradingBot] Executing ${direction} position for ${strategy.symbol}`)

    try {
      // 1. 获取当前价格
      const currentPrice = await this.marketDataService.getCurrentPrice(strategy.symbol)
      console.log(`[TradingBot] Current price for ${strategy.symbol}: ${currentPrice}`)

      // 2. 计算数量
      const quantity = (strategy.amountUsdt * strategy.leverage) / currentPrice

      // 3. 下入场单
      const entryOrder = await this.orderExecutionService.placeOrder({
        symbol: strategy.symbol,
        side: direction === 'long' ? 'buy' : 'sell',
        quantity,
        price: strategy.entryType === 'limit' ? strategy.entryPrice : undefined,
        orderType: strategy.entryType,
      })

      // 记录订单
      this.recordOrder(strategy.id, {
        id: uuidv4(),
        strategyId: strategy.id,
        hyperliquidOrderId: entryOrder.orderId,
        orderType: 'entry',
        side: direction === 'long' ? 'buy' : 'sell',
        price: strategy.entryPrice || currentPrice,
        quantity,
        filledQuantity: 0,
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      })

      // 4. 等待成交
      await new Promise(resolve => setTimeout(resolve, 2000))

      // 5. 查询仓位
      const position = await this.orderExecutionService.getPosition(
        strategy.symbol,
        this.walletAddress
      )

      if (!position) {
        throw new Error('Position not found after order')
      }

      // 6. 更新策略状态
      strategy.quantity = Math.abs(position.size)
      strategy.avgEntryPrice = position.entryPrice
      strategy.entryFee = strategy.quantity * strategy.avgEntryPrice * 0.0005
      strategy.status = 'active'
      strategy.updatedAt = new Date()

      // 更新订单状态
      const entryOrderRecord = this.orders.get(strategy.id)?.find(o => o.orderType === 'entry')
      if (entryOrderRecord) {
        entryOrderRecord.status = 'filled'
        entryOrderRecord.filledQuantity = strategy.quantity
        entryOrderRecord.updatedAt = new Date()
      }

      // 7. 设置止盈
      if (strategy.takeProfitPrice && strategy.quantity) {
        const tpOrder = await this.orderExecutionService.placeTriggerOrder({
          symbol: strategy.symbol,
          side: direction === 'long' ? 'sell' : 'buy',
          quantity: strategy.quantity,
          triggerPrice: strategy.takeProfitPrice,
          triggerType: 'tp',
        })

        this.recordOrder(strategy.id, {
          id: uuidv4(),
          strategyId: strategy.id,
          hyperliquidOrderId: tpOrder.orderId,
          orderType: 'take_profit',
          side: direction === 'long' ? 'sell' : 'buy',
          price: strategy.takeProfitPrice,
          quantity: strategy.quantity,
          filledQuantity: 0,
          status: 'pending',
          createdAt: new Date(),
          updatedAt: new Date(),
        })
      }

      // 8. 设置止损
      if (strategy.stopLossPrice && strategy.quantity) {
        const slOrder = await this.orderExecutionService.placeTriggerOrder({
          symbol: strategy.symbol,
          side: direction === 'long' ? 'sell' : 'buy',
          quantity: strategy.quantity,
          triggerPrice: strategy.stopLossPrice,
          triggerType: 'sl',
        })

        this.recordOrder(strategy.id, {
          id: uuidv4(),
          strategyId: strategy.id,
          hyperliquidOrderId: slOrder.orderId,
          orderType: 'stop_loss',
          side: direction === 'long' ? 'sell' : 'buy',
          price: strategy.stopLossPrice,
          quantity: strategy.quantity,
          filledQuantity: 0,
          status: 'pending',
          createdAt: new Date(),
          updatedAt: new Date(),
        })
      }

      console.log(`[TradingBot] Position opened successfully for ${strategy.symbol}`)
      this.emit('strategy:updated', { strategyId: strategy.id })
    } catch (error) {
      console.error(`[TradingBot] Failed to execute position:`, error)
      throw error
    }
  }

  // ===== Tool 3: Close Position =====
  async closePosition(params: ClosePositionParams) {
    const strategy = this.strategies.get(params.strategyId)
    if (!strategy) throw new Error('Strategy not found')
    if (strategy.status === 'closed') {
      return {
        strategyId: params.strategyId,
        status: 'closed',
        message: 'Already closed',
      }
    }

    // 取消止盈止损单
    const orders = this.orders.get(params.strategyId) || []
    const ordersToCancel = orders
      .filter(
        order =>
          (order.orderType === 'take_profit' || order.orderType === 'stop_loss') &&
          order.hyperliquidOrderId &&
          order.status === 'pending'
      )
      .map(order => ({
        symbol: strategy.symbol,
        orderId: parseInt(order.hyperliquidOrderId!),
      }))

    if (ordersToCancel.length > 0) {
      await this.orderExecutionService.cancelOrders(ordersToCancel)
    }

    if (!strategy.quantity) throw new Error('No position to close')

    const closeQty = strategy.quantity * (params.closeRatio || 1.0)

    // 下平仓单
    const closeOrder = await this.orderExecutionService.placeOrder({
      symbol: strategy.symbol,
      side: strategy.strategyCode === 'open_long' ? 'sell' : 'buy',
      quantity: closeQty,
      price: params.closeType === 'limit' ? params.closePrice : undefined,
      orderType: params.closeType,
      reduceOnly: true,
    })

    // 记录平仓订单
    this.recordOrder(params.strategyId, {
      id: uuidv4(),
      strategyId: params.strategyId,
      hyperliquidOrderId: closeOrder.orderId,
      orderType: 'close',
      side: strategy.strategyCode === 'open_long' ? 'sell' : 'buy',
      price: params.closePrice || 0,
      quantity: closeQty,
      filledQuantity: closeQty,
      status: 'filled',
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    // 更新策略状态
    strategy.status = 'closed'
    strategy.archiveReason =
      (params.reason as 'take_profit' | 'stop_loss' | 'expired' | 'manual') || 'manual'
    strategy.closedAt = new Date()
    strategy.updatedAt = new Date()

    this.emit('strategy:closed', {
      strategyId: strategy.id,
      reason: params.reason,
    })

    return {
      strategyId: strategy.id,
      status: 'closed',
      message: 'Position closed',
    }
  }

  // ===== Query Methods =====
  getStrategy(strategyId: string) {
    const strategy = this.strategies.get(strategyId)
    if (!strategy) throw new Error('Strategy not found')
    return {
      ...strategy,
      orders: this.orders.get(strategyId) || [],
    }
  }

  listStrategies(filters?: { status?: string; symbol?: string }) {
    let list = Array.from(this.strategies.values())
    if (filters?.status) {
      list = list.filter(s => s.status === filters.status)
    }
    if (filters?.symbol) {
      list = list.filter(s => s.symbol === filters.symbol)
    }
    return list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }

  // ===== Market Data Query =====
  async getMarketData(symbol?: string): Promise<MarketData | MarketData[]> {
    return this.marketDataService.getMarketData(symbol)
  }

  // ===== Background Monitoring =====
  private startMonitoring() {
    this.positionMonitor.start()
  }

  private checkExpiredStrategies() {
    const activeStrategies = Array.from(this.strategies.values()).filter(
      s => s.status === 'active'
    )
    this.positionMonitor.checkExpiredStrategies(activeStrategies)
  }

  private async updatePnl() {
    const activeStrategies = Array.from(this.strategies.values()).filter(
      s => s.status === 'active'
    )

    for (const strategy of activeStrategies) {
      try {
        const updated = await this.positionMonitor.updateStrategyPnl(strategy)
        if (updated) {
          // 更新内存中的策略
          this.strategies.set(strategy.id, updated)
        }
      } catch (err) {
        console.error(`[TradingBot] Update PnL failed for ${strategy.id}:`, err)
      }
    }
  }

  private toResponse(strategy: Strategy) {
    return {
      strategyId: strategy.id,
      status: strategy.status,
      estimatedEntryPrice: strategy.avgEntryPrice,
      estimatedQuantity: strategy.quantity,
      message:
        strategy.status === 'pending' ? 'Strategy created, executing entry...' : 'Entry executed',
      createdAt: strategy.createdAt,
    }
  }

  private recordOrder(strategyId: string, order: Order) {
    const orders = this.orders.get(strategyId) || []
    orders.push(order)
    this.orders.set(strategyId, orders)
  }

  destroy() {
    this.positionMonitor.stop()
  }
}

export default TradingBot
